/* /api/hevy-callback: Connect with Hevy (OAuth), Dec 15. Test mode only until Hevy approves the app and the privacy pages say so.
   GET  ?code&state  Hevy sends the lifter back here after they allow access. The code is swapped for tokens at hevy.com/api/token with the client
                     secret (env HEVY_CLIENT_SECRET, set in Vercel, never in the repo or the phone), and the browser is sent to the logger with the
                     tokens in the address fragment, which never reaches a server. Nothing is stored here: the tokens live on the phone.
   POST {refresh}    the phone's refresh token for a new pair (Hevy refresh tokens work once). Only this one Hevy call; not a general proxy.
   Hevy's docs: developers.hevy.com/authentication (read Dec 15). */
export const CLIENT_ID = '61c1589abb88df1af82a1937a2d0f43d', TOKEN_URL = 'https://hevy.com/api/token';
const H = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };

export async function swap(form, deps) {
  const secret = deps.secret; if (!secret) return { status: 503, body: { error: 'not_configured' } };
  const p = new URLSearchParams(Object.assign({}, form, { client_id: CLIENT_ID, client_secret: secret }));
  let r; try { r = await deps.fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: p.toString() }); } catch (e) { return { status: 502, body: { error: 'unreachable' } }; }
  let j = null; try { j = await r.json(); } catch (e) {}
  if (!r.ok || !j || !j.access_token) return { status: r.status >= 400 && r.status < 500 ? 400 : 502, body: { error: (j && j.error) || 'refused' } };
  return { status: 200, body: { a: j.access_token, r: j.refresh_token, e: Date.now() + (Number(j.expires_in) || 3600) * 1000, u: j.username || null } };
}

/* the fragment the logger reads (hevysync.js): #hevy-oauth=<base64url JSON> or #hevy-oauth-err=<code> */
export async function callback(url, deps) {
  const q = new URL(url).searchParams, state = String(q.get('state') || '').slice(0, 80);
  const back = (frag) => ({ status: 302, headers: Object.assign({ Location: '/log.html#' + frag }, H) });
  if (q.get('error')) return back('hevy-oauth-err=' + encodeURIComponent(String(q.get('error')).slice(0, 40)));
  const code = q.get('code'); if (!code || !state) return back('hevy-oauth-err=missing');
  const s = await swap({ grant_type: 'authorization_code', code: String(code).slice(0, 400) }, deps);
  if (s.status !== 200) return back('hevy-oauth-err=' + encodeURIComponent(s.body.error));
  return back('hevy-oauth=' + Buffer.from(JSON.stringify(Object.assign({ s: state }, s.body))).toString('base64url'));
}

export async function refresh(body, deps) {
  const t = body && typeof body.refresh === 'string' ? body.refresh.slice(0, 600) : ''; if (!t) return { status: 400, body: { error: 'missing' } };
  return swap({ grant_type: 'refresh_token', refresh_token: t }, deps);
}

const deps = () => ({ fetch: globalThis.fetch, secret: process.env.HEVY_CLIENT_SECRET });
export async function GET(request) { const r = await callback(request.url, deps()); return new Response(null, { status: r.status, headers: r.headers }); }
export async function POST(request) {
  let b = null; try { b = await request.json(); } catch (e) {}
  const r = await refresh(b, deps()); return new Response(JSON.stringify(r.body), { status: r.status, headers: Object.assign({ 'Content-Type': 'application/json' }, H) });
}
