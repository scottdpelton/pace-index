#!/usr/bin/env node
/* Pace Index, the Hevy reader (Dec 17, owner: "Let's rebuild to meet the competition guidelines").
   Hevy's ruling, Dec 17: Hevy Labs takes projects built on top of Hevy, not a logger with Hevy as an import source. "If you ever carve the Pace Index out
   into something that reads Hevy and leaves the logging in Hevy, that would be a genuinely interesting entry."
   This script cuts that reader out of the app as its own small site: the scoring engine and the Progress screens, fed only by Connect with Hevy.
   What is NOT in the output, by construction: the logger, the food log, file import, sign-in and backup, the invite, the coach, Year in review, every
   landing page of the full app. Nothing in it links to a tracker. It is meant to run at its own address, so Hevy workouts never sit in the logger's storage.
   Usage: node tools/reader_build.js <out_dir>     Source of the reader's own pages: reader/. Checked by tests/reader_test.js. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), SITE = path.join(ROOT, 'site'), SRC = path.join(ROOT, 'reader');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'dist-reader'));

/* every file the reader serves that comes from the app, unchanged unless listed in PATCH below */
const KEEP = ['index.html', 'engine-worker.js', 'engine.json', 'units.js', 'toastswipe.js', 'liftpage.js', 'buildlocal.js', 'verdict.js', 'movecount.js',
  'building.js', 'unlock.js', 'moments.js', 'spicons.js', 'gc.js', 'swheal.js', 'aliases.json', 'catalog.json', 'moves.json', 'exercises.json',
  'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'fonts', 'pyodide', 'wheels', 'dash'];
/* scripts the app's shell loads that the reader leaves out: sign-in and backup, weigh-in, invite, install prompt, nudges, the logger's resume pill, beta notes, the TDEE calculator */
const DROP_SCRIPTS = ['sync.js', 'bodysync.js', 'scale.js', 'share.js', 'install.js', 'nudge.js', 'resume.js', 'betaupdates.js', 'tdee.js', 'desktopgate.js'];   /* desktopgate: its notice sends a computer to the full app; the reader opens on a computer in a phone-sized view instead */
/* the reader's own files (reader/ -> out/) */
const OWN = { 'hevysync.js': 'hevysync.js', 'api/hevy-callback.mjs': 'api/hevy-callback.mjs', 'start.html': 'start.html', 'privacy.html': 'privacy.html', 'reader.js': 'reader.js', 'reader.css': 'reader.css', 'reader-dash.js': 'dash/reader-dash.js', 'reader-dash.css': 'dash/reader-dash.css',
  'manifest.webmanifest': 'manifest.webmanifest', 'vercel.json': 'vercel.json', 'explainer.mp4': 'explainer.mp4', 'explainer-poster.webp': 'explainer-poster.webp', 'move-shape.webp': 'move-shape.webp' };   /* reader/sw.js is the worker's template, stamped below */
/* pages of the full app that must never exist in the reader (the test fails the build on any of them) */
const NEVER = ['log.html', 'logjs', 'food.html', 'food.js', 'importers.js', 'sync.js', 'share.js', 'landing.html', 'intro.html', 'tdee.html', 'coach.js', 'y.html', 'hevy.html', 'photobak.js'];

/* the reader has its own OAuth app with Hevy (owner, Dec 17: "create its own address and its own OAuth ... It should stand on its own"). Its client id is public and is
   given at build time: PI_HEVY_CLIENT_ID=<id> node tools/reader_build.js <out>. Without it the build still runs for tests, with a placeholder that Hevy will refuse,
   and never with the full app's id. The secret lives only in the reader's own Vercel project (HEVY_CLIENT_SECRET). */
const CLIENT_ID = process.env.PI_HEVY_CLIENT_ID || 'client-id-not-set';
if (!/^[A-Za-z0-9-]{8,64}$/.test(CLIENT_ID)) { console.error('reader_build: PI_HEVY_CLIENT_ID does not look like a client id'); process.exit(1); }
const die = (m) => { console.error('reader_build: ' + m); process.exit(1); };
const cp = (a, b) => { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.cpSync(a, b, { recursive: true }); };
const rd = (p) => fs.readFileSync(p, 'utf8');
const once = (s, a, b, what) => { const n = s.split(a).length - 1; if (n !== 1) die('expected exactly one "' + what + '" in the source, found ' + n); return s.replace(a, b); };

fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
KEEP.forEach((f) => { const a = path.join(SITE, f); if (!fs.existsSync(a)) die('missing in site/: ' + f); cp(a, path.join(OUT, f)); });
Object.keys(OWN).forEach((f) => { const a = path.join(SRC, f); if (!fs.existsSync(a)) die('missing in reader/: ' + f); cp(a, path.join(OUT, OWN[f])); });

/* copy that names the full app or a feature this reader does not have. Each entry must match the app's source exactly once: when the app's wording
   changes, this build stops until the reader's wording is looked at again. */
const NAME = 'Pace Index';
const rename = (t) => t.replace(/Strength Pace Index/g, NAME).replace(/STRENGTH PACE/g, NAME.toUpperCase()).replace(/Strength Pace/g, NAME);
/* no address of the full app survives in the built files, live or dead: a stray tap can only land back in the reader */
const scrub = (t) => t.replace(/\.\.\/(log|food)\.html/g, '../').replace(/\b(log|food|tdee|intro|landing|feedback)\.html/g, './').replace(/(["'])\/get\b/g, '$1start.html').replace(/\b(health-data|terms)\.html/g, 'privacy.html').replace(/(https?:\/\/)?(www\.)?strengthpace\.com(\/[\w.\/-]*)?/g, '');
/* link-preview tags: the app's own pitch ("Log your lifts, or bring your history from Hevy, Strong or MacroFactor") and the app's address. The reader carries none of it, and one line of its own. */
const DESC = 'Reads your Hevy workouts and shows one number for how strong you are and how fast it is moving. Read-only. You keep logging in Hevy.';
const head = (rel, t) => { const n0 = t.length; t = t.replace(/<meta (property="og:|name="twitter:)[^>]*>\s*/g, '').replace(/<link rel="canonical"[^>]*>\s*/g, '');
  if (/\.html$/.test(rel) && /<meta name="description"/.test(t)) t = t.replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + DESC + '">');
  if (/index\.html$/.test(rel) && t.length === n0) die(rel + ': expected link-preview tags to remove'); return t; };
const patch = (rel, list) => { let t = rd(path.join(OUT, rel)); list.forEach(([a, b, what]) => { t = once(t, a, b, rel + ': ' + what); }); fs.writeFileSync(path.join(OUT, rel), scrub(rename(head(rel, t)))); };

/* the shell: reader flag and the reader's own script and styles first, the left-out scripts gone */
let sh = rd(path.join(OUT, 'index.html'));
DROP_SCRIPTS.forEach((f) => { const re = new RegExp('<script[^>]*\\ssrc="/?' + f.replace('.', '\\.') + '"[^>]*></script>', 'g'); const n = (sh.match(re) || []).length; if (n !== 1) die('shell: expected one <script src="' + f + '">, found ' + n); sh = sh.replace(re, ''); });
fs.writeFileSync(path.join(OUT, 'index.html'), sh);
/* Dec 17: the app's Progress no longer pulls from Connect with Hevy (removed from the app) and instead clears what it left. The reader is the one place that
   sign-in lives now, so its copy of the shell swaps that block back for the Progress pull (as it was in the app on Dec 17, with the reader's own notice). */
{ const f = path.join(OUT, 'index.html'), t = rd(f), a = t.indexOf('/* Dec 17 (owner: "Yes, build the removal"): Connect with Hevy is gone (hevysync.js).'), b = t.indexOf("document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ST && getHK() && Date.now() - QS_AT > 5 * 60 * 1000) autoSync(); });");
  if (a < 0 || b < a) die('index.html: the app\'s end-of-Connect-with-Hevy block changed; update the reader\'s Progress pull');
  let u = t.slice(0, a) + `/* Dec 17: Connect with Hevy on Progress. A lifter who connected through Hevy's sign-in (hevysync.js, tokens on this phone) got new Hevy workouts only when
   Train opened, so Progress, the app's first screen, showed the last score until then. Now Progress pulls on open and on return, through HevySync.sync():
   it asks Hevy at most every 10 minutes, tags the sets src 'hevy' (they stay on this phone, never backed up) and drops a pull that outlives a Disconnect.
   Never through quietSync below: that is the API-key path, and its rows are not tagged. A phone with a key keeps that path and nothing here runs (one sync).
   New sets re-score through rescoreIfStale, the same check as sets logged on Train; nothing new means nothing on screen and the engine stays asleep.
   A failed pull is silent here: the numbers stay the last score's and the Hevy card on Train's Import page carries the reason. One exception, once: Hevy
   ended the connection, which only the lifter can fix. */
let HP = null;
const hevyOA = () => { try { return !!window.HevySync && !getHK() && HevySync.key() === 'oauth'; } catch (e) { return false; } };
async function hevyNew() {
  try { await BuildLocal.persist(); } catch (e) {}
  if (!ST) { const c = loadCal(); if (c && !$('s-cal').hidden) { showCal.live = 0; showCal(c); } return; }   /* before the Index: the Building card recounts from the log */
  for (let i = 0; S.scoring && i < 600; i++) await wait(500);   /* one scoring run at a time: a run already going read the log before these sets landed */
  window.__rsDone = false; await rescoreIfStale();
}
function hevyPull() {
  if (HP) return HP; if (!hevyOA()) return Promise.resolve(0);
  const ek = HevySync.state().ek;
  HP = HevySync.sync().then((r) => (r && r.added ? r.added.length : 0), (e) => { try { if (e && e.kind === 'key' && (HevySync.state().ek !== ek || !HevySync.key())) (HevySync.key() ? toast('Hevy stopped syncing. Connect again.', { label: 'Open', fn: () => { SPReader.sheet(); } }) : SPReader.ended()); } catch (x) {} return 0; })
    .then(async (n) => { HP = null; if (n) { try { await hevyNew(); } catch (e) {} } return n; });
  return HP;
}
function openSync() { if (getHK()) autoSync(); else if (hevyOA()) Promise.race([hevyPull(), wait(4000)]).then(rescoreIfStale, rescoreIfStale); else rescoreIfStale(); }   /* the stale check waits up to 4 s for Hevy, so new sets and a new engine score once, not twice */
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; if (ST && getHK() && Date.now() - QS_AT > 5 * 60 * 1000) autoSync(); else if ((ST || !$('s-cal').hidden) && hevyOA()) hevyPull(); });` + t.slice(b + 168);
  const L0 = "if (ST) setTimeout(() => hevyEnd().then(openSync), 800); else setTimeout(() => hevyEnd().then((n) => { const c = n && loadCal(); if (c && !$('s-cal').hidden) { showCal.live = 0; showCal(c); } }), 800);   /* Dec 17: the end of Connect with Hevy first, then the usual check */", L1 = "if (ST) setTimeout(openSync, 800); else setTimeout(() => { if (!$('s-cal').hidden && hevyOA()) hevyPull(); }, 800);   /* the Building card pulls from Hevy too */";
  if (u.split(L0).length !== 2) die('index.html: the app\'s first Progress check changed'); fs.writeFileSync(f, u.replace(L0, L1)); }
patch('index.html', [
  /* the reader's own start and its two differences in the shell's script. Applied here, to the copy: the app's own file is never edited for the reader. */
  ["loadST(); { const tq = ", "loadST(); if (window.SP_READER) SPReader.boot(); else { { const tq = ", 'the shell start'],
  ["else showCal(loadCal()); } else doorOrCal();", "else showCal(loadCal()); } else doorOrCal(); }", 'the end of the shell start'],
  ["renderRows(host, st, { onLag: k =>", "renderRows(host, st, { onLag: window.SP_READER ? null : k =>", 'the locked screen has no "add a lift" tap'],
  ['<title>Strength Pace</title>', '<title>' + NAME + '</title><script>window.SP_READER=1</script><link rel="stylesheet" href="reader.css"><script src="reader.js"></script>', 'title'],
  ["connect-src 'self' https://strengthpace.goatcounter.com https://api.hevyapp.com https://avchmiaovruxqzyrrrul.supabase.co https://fonts.googleapis.com https://fonts.gstatic.com data: blob:", "connect-src 'self' https://strengthpace.goatcounter.com https://api.hevyapp.com data: blob:", 'connection allow-list (the reader may reach its own host, Hevy and the page counter: no backup server)'],
  ["if(!seen)location.replace('/get'+q+h)", '', 'first-visit redirect to the full app (the reader has its own first page)'],
  ['<a href="privacy.html" style="color:inherit">Privacy Policy</a> &middot; <a href="health-data.html" style="color:inherit">Health Data Notice</a> &middot; <a href="terms.html" style="color:inherit">Terms of Service</a></footer>', '<a href="privacy.html" style="color:inherit">Privacy</a></footer>', 'legal footer'],
  ['So we can rate how strong you are and follow your phase. Then your results open.', 'Body weight, age and sex set your strength levels. Then your Index opens.', 'starting point lead'],
  ["<div class=\"lbl\">Today's weigh-in</div>", '<div class="lbl">Body weight</div>', 'weigh-in label'],
  ['Your weights, lb or kg: this unit is used for your lifts and plates too. Change it any time on Account.', 'Your weights, lb or kg: used for every number here.', 'unit tip'],
  ['<p class="tip">Weigh in 4 or more times a week, ideally first thing in the morning. We smooth it into a trend.</p>', '', 'weigh-in habit tip'],
  ['Kept with your plan. Your Index and pace compare you only with your own start', 'Kept on this phone. Your Index and pace compare you only with your own start', 'kept line'],
]);

/* the dashboard inside the shell */
patch('dash/index.html', [
  /* phases only by choice (owner, Dec 19: "Yes build phases"): the app measures a phase from a weight trend. The reader has one only when the lifter turned on
     "Phases from my Hevy body weight" AND the weigh-ins pass the gate in reader.js (3 a week for 4 weeks); then reader-dash.js sets window.PI_PH and the
     dashboard runs as the app does. Otherwise every stretch is compared with all of your own past, and the words say so (the .pi-np text). */
  ["mk('div', 'bt', d.phase)", "mk('div', 'bt', window.PI_PH ? SX.phaseName(d.phase) : '')", 'best sessions name the phase (Bulk, as everywhere) only with phases'],
  ["attr('fill', muted).text(k);", "attr('fill', muted).text(SX.phaseName(k));", 'phase bands on the strength chart say Bulk, not the data key Surplus'],
  ['`Weight is outpacing your plan${', '`Weight is climbing fast${', 'the weight-gain guard names no plan: the reader has none'],
  ["['6m', '6 mo'], ['phase', 'Phases'], ['all', 'All']", "['6m', '6 mo'], ...(window.PI_PH ? [['phase', 'Phases']] : []), ['all', 'All']", 'sessions have a by-phase view only with phases'],
  ["per week over the last 6 weeks, in the color of your phase.'", "per week over the last 6 weeks' + (window.PI_PH ? ', in the color of your phase.' : '.')", 'dial explainer'],
  ["segs: () => { const g = dash.data('segments');", "segs: () => { if (!window.PI_PH) return []; const g = dash.data('segments');", 'phase bands only with phases'],
  ['phaseName: (k) => /surplus/i.test(k || \'\') ? \'Bulk\' : String(k || \'\'),', 'phaseName: (k) => !window.PI_PH ? \'\' : /surplus/i.test(k || \'\') ? \'Bulk\' : String(k || \'\'),', 'phase names only with phases'],
  ['if (!T.items.some((t) => t.kind === \'phase\')) nx.push({ kind: \'phase\', tier: 3, t: \'Fastest phase\', p: \'Finish a phase faster than the last of its kind\', f: 0 });', 'if (window.PI_PH && !T.items.some((t) => t.kind === \'phase\')) nx.push({ kind: \'phase\', tier: 3, t: \'Fastest phase\', p: \'Finish a phase faster than the last of its kind\', f: 0 });', 'the phase trophy only with phases'],
  ['${tw} of your goal of ${cm} this week', '${tw} of your usual ${cm} this week', 'the weekly count is against your usual week, not a goal nobody set'],
  ['The circle takes your phase color (cut, bulk or maintenance), the dot', "The circle takes ' + (window.PI_PH ? 'your phase color (cut, bulk or maintenance)' : 'its color') + ', the dot", 'unlock explainer'],
  ['Guardrails: in a bulk the arc turns amber, and speed records and the gold arc are withheld, while your 6-week trend weight gain runs past twice your plan&rsquo;s pace (0.5% of bodyweight a week without a plan). A deload week', '<span class="pi-ph">Guardrails: in a bulk the arc turns amber, and speed records and the gold arc are withheld, while your 6-week trend weight gain runs past 0.5% of body weight a week, the top of the usual lean-gain range. A deload week</span><span class="pi-np">Guardrails: a deload week</span>', 'method: no bulk guardrail without a weight trend'],
  ['in the same phase over the last 12 months (only windows at least two thirds in that phase, never the current stretch; if fewer than 3 independent windows, at least 6 weeks apart, qualify, the same phase further back, then all phases)', '<span class="pi-ph">in the same phase over the last 12 months (only windows at least two thirds in that phase, never the current stretch; if fewer than 3 independent windows, at least 6 weeks apart, qualify, the same phase further back, then all phases)</span><span class="pi-np">over the last 12 months (never the current stretch; if fewer than 3 independent windows, at least 6 weeks apart, qualify, further back too)</span>', 'method: headline'],
  ['in the same phase over the last 12 months, plus', '<span class="pi-ph">in the same phase over the last 12 months, plus</span><span class="pi-np">over the last 12 months, plus</span>', 'method: usual range'],
  ['Strength and muscles use 6 weeks; new bests use 4 weeks. The Food charts use 20-day blocks because calories move faster.', 'Strength and muscles use 6 weeks; new bests use 4 weeks.', 'method: no food charts'],
  ['Your phase color means on target, grey behind, amber past the plan band. New bests use your own typical, taken from the same phase (cut, maintenance or bulk) once it has 6 weeks, otherwise from all your history; a bulk uses your plan\'s daily goal, with a zone of at least 100 calories because the surplus average is noisy; weight uses a band around your plan\'s lb/wk; workouts use 3 a week.', '<span class="pi-ph">Your phase color means on target, grey behind. New bests use your own typical, taken from the same phase (cut, maintenance or bulk) once it has 6 weeks, otherwise from all your history; workouts use your usual week, or 3 a week until there is one.</span><span class="pi-np">Color means on target, grey behind. New bests use your own typical from all your history; workouts use your usual week, or 3 a week until there is one.</span>', 'method: tile meters'],
  ['</head>', '<script>window.SP_READER=1</script><link rel="stylesheet" href="reader-dash.css"><script src="reader-dash.js"></script></head>', '</head>'],
  ['        <li>Calories over maintenance: intake minus your estimated expenditure, fully logged days only. Expenditure is the same estimate as on the Fuel tab, learned from your logged intake and your weigh-ins (an imported history included).</li>\n', '', 'method line about calories'],
  ['<h3>Your app tells you what to do. <em>Strength Pace shows what your lifts are doing.</em></h3>', '<h3>Hevy records every set. <em>Strength Pace shows what your lifts are doing.</em></h3>', 'About, first slide'],
  ['<p class="k">Coach vs. scoreboard</p>\n        <h3>Your app coaches. <em>Strength Pace keeps score.</em></h3>', '<p class="k">Log and scoreboard</p>\n        <h3>Hevy records the work. <em>Strength Pace keeps score.</em></h3>', 'About, last slide'],
  ['          <div class="r h"><div>Typical workout app</div><div>Strength Pace</div></div>\n          <div class="r"><div>What should I lift today?</div><div>Am I getting stronger, and how fast?</div></div>\n          <div class="r"><div>Your plan, which keeps changing</div><div>One fixed scale that never resets</div></div>\n          <div class="r"><div>One standard for every phase</div><div>Graded phase by phase</div></div>\n',
   '          <div class="r h"><div>In Hevy</div><div>Here</div></div>\n          <div class="r"><div>Every set you lift</div><div>Am I getting stronger, and how fast?</div></div>\n          <div class="r"><div>Your routines and history</div><div>One fixed scale that never resets</div></div>\n', 'About, comparison rows (no "typical workout app" column: the log is Hevy, and nothing here is set against it)'],
  ['Scored on this phone only. Independent, not affiliated with Hevy, Strong or MacroFactor.', 'Scored on this phone only. Independent: not made, sponsored or endorsed by Hevy.', 'About, fine print'],
  ['Our own scoring method, built on the workouts you log or import. Independent, not affiliated with or endorsed by Hevy, Strong or MacroFactor.', 'Our own scoring method, built on your Hevy workouts. Independent: not made, sponsored or endorsed by Hevy.', 'attribution'],
  ['<a href="/privacy.html" target="_top" style="color:inherit">Privacy Policy</a> &middot; <a href="/health-data.html" target="_top" style="color:inherit">Health Data Notice</a> &middot; <a href="/terms.html" target="_top" style="color:inherit">Terms of Service</a> &middot; <a href="/feedback.html" target="_top" style="color:inherit">Contact</a>', '<a href="../privacy.html" target="_top" style="color:inherit">Privacy</a> &middot; <a href="mailto:strengthpace@gmail.com" style="color:inherit">Contact</a>', 'legal links'],
]);
{ let d = rd(path.join(OUT, 'dash/index.html')); const re = /        <li>Your goal: the plan you set in the app\. An imported history brings[^\n]*<\/li>\n/; if (!re.test(d)) die('dash: method line about the plan and imports not found'); fs.writeFileSync(path.join(OUT, 'dash/index.html'), d.replace(re, '')); }
{ const f = path.join(OUT, 'hevysync.js'), t = rd(f), m = t.match(/CID = '([0-9a-f]{32})'/g) || []; if (m.length !== 1) die('hevysync.js: expected one Hevy client id, found ' + m.length); fs.writeFileSync(f, t.replace(/CID = '[0-9a-f]{32}'/, "CID = '" + CLIENT_ID + "'")); }
/* swheal.js (the app's stuck-worker check): the reader's worker names its build reader-<hash>, not build-<hash> */
{ const f = path.join(OUT, 'swheal.js'), t = rd(f), n = (t.match(/build-\[0-9a-f\]\{10\}/g) || []).length; if (n !== 3) die('swheal.js: expected 3 build-version patterns, found ' + n); fs.writeFileSync(f, t.split('build-[0-9a-f]{10}').join('reader-[0-9a-f]{10}').replace('v.slice(6, 12)', 'v.slice(7, 13)')); }
/* the session page's sub line names the phase ("Maintenance · Strength Pace Index"); the reader names no phase (owner, Dec 17) */
{ const f = path.join(OUT, 'liftpage.js'), t = rd(f), a = "phName(s.phase) + (s.phase ? ' · ' : '') + 'Strength Pace Index'"; if (t.split(a).length !== 2) die('liftpage.js: the session sub line not found'); fs.writeFileSync(f, t.replace(a, "'Strength Pace Index'")); }
/* the lift page's "Not this lift? Rename in my history" link opens the logger's history, which the reader does not have (owner, Dec 19: the lift pages) */
{ const f = path.join(OUT, 'liftpage.js'), t = rd(f), re = /    if \(args\.lift && !args\.muscle[^\n]*Rename in my history[^\n]*\n/; if (!re.test(t)) die('liftpage.js: the rename link line not found'); fs.writeFileSync(f, t.replace(re, '')); }
['swheal.js', 'liftpage.js', 'unlock.js', 'hevysync.js', 'building.js', 'moments.js', 'verdict.js', 'movecount.js', 'units.js', 'toastswipe.js', 'buildlocal.js', 'spicons.js', 'engine-worker.js', 'gc.js'].forEach((f) => fs.writeFileSync(path.join(OUT, f), scrub(rename(rd(path.join(OUT, f))))));

/* Hevy's sign-in returns to the reader's own shell, not to a logger (there is none here) */
/* ---- screens and buttons of the app that the reader never shows (sign-in, file import, the logger's "workout saved", the app's About, the Train and Fuel tab bar,
   weigh-in, invite). The page's script still looks them up by id, so the elements stay; their words go. Nobody reading this page's source finds a logger in it. */
const closeOf = (t, at, tag) => { const re = new RegExp('<(/?)' + tag + '\\b[^>]*>', 'g'); re.lastIndex = at; let d = 0, m; while ((m = re.exec(t))) { if (m[1]) { if (!--d) return m.index; } else if (!/\/>$/.test(m[0])) d++; } return -1; };
const wordless = (inner) => inner.replace(/(<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>|<script[\s\S]*?<\/script>)|>[^<>]+(?=<)/g, (m, keep) => keep || '>').replace(/^[^<]+/, '').replace(/>[^<>]+$/, '>').replace(/\s(aria-label|placeholder|title|alt)="[^"]*"/g, '');
const blank = (t, sel, min) => { const re = new RegExp('<(\\w+)\\b[^>]*\\s' + sel + '[^>]*>', 'g'), hits = []; let m; while ((m = re.exec(t))) hits.push([m.index, m[0], m[1]]);
  if (hits.length < (min === undefined ? 1 : min)) die('index.html: nothing matches ' + sel + ' (a screen the reader blanks has moved)');
  hits.reverse().forEach(([at, open, tag]) => { const e = closeOf(t, at, tag); if (e < 0) die('index.html: no end for ' + sel); const open2 = open.replace(/\s(aria-label|placeholder|title|alt)="[^"]*"/g, ''); t = t.slice(0, at) + open2 + wordless(t.slice(at + open.length, e)) + t.slice(e); }); return t; };
{ let t = rd(path.join(OUT, 'index.html'));
  ['id="s-sign"', 'id="s-src"', 'id="s-key"', 'id="s-rev"', 'id="s-about"', 'id="s-intro"', 'class="tbn"', 'id="b-wi"', 'id="cal-wi"', 'id="b-lg"', 'data-share-app', 'id="cal-phase"', 'id="cal-si"', 'id="bu-cal"', 'id="bu-res"', 'id="cal-nd"', 'id="nudge"', 'id="inst"', 'id="b-up"', 'id="c-new"', 'id="sh-ios"', 'id="sh-wi"', 'id="sh-up"'].forEach((sel) => { t = blank(t, sel, /^(id="(nudge|inst|cal-nd|cal-si|cal-phase|bu-cal|bu-res|c-new|b-up)"|data-share-app)$/.test(sel) ? 0 : 1); });
  t = t.replace(/(<button id="b-acct"[^>]*>)[^<]*(<\/button>)/, '$1Hevy$2').replace(/(<button class="cta" id="cal-start"[^>]*>)[^<]*(<\/button>)/, '$1Read Hevy now$2').replace(/(<button id="cal-new"[^>]*>)[^<]*(<\/button>)/, '$1Hevy$2');
  t = t.replace(/(['"`])[^'"`\n<>]*(Strong or MacroFactor|Log here, or|Log your lifts)[^'"`\n<>]*\1/g, "''");   /* the app's invite and pitch lines, never shown here */
  fs.writeFileSync(path.join(OUT, 'index.html'), t); }
{ let t = rd(path.join(OUT, 'dash/index.html')); ['id="sxTrain"', 'id="sxFuel"', 'data-page="plan"', 'data-page="about"', 'data-fuel', 'data-dim-add', 'data-phnote'].forEach((sel) => { t = blank(t, sel, /^(id|data-page)=/.test(sel) ? 1 : 0); }); fs.writeFileSync(path.join(OUT, 'dash/index.html'), t); }

let cb = rd(path.join(SRC, 'api/hevy-callback.mjs'));   /* Dec 17: the app no longer has a Hevy sign-in; the reader owns its copy (reader/api/) */
cb = once(cb, "Location: '/log.html#' + frag", "Location: '/#' + frag", 'callback Location');
{ const m = cb.match(/CLIENT_ID = '[0-9a-f]{32}'/g) || []; if (m.length !== 1) die('hevy-callback.mjs: expected one Hevy client id, found ' + m.length); cb = scrub(rename(cb.replace(/CLIENT_ID = '[0-9a-f]{32}'/, "CLIENT_ID = '" + CLIENT_ID + "'"))); }
fs.mkdirSync(path.join(OUT, 'api'), { recursive: true }); fs.writeFileSync(path.join(OUT, 'api/hevy-callback.mjs'), cb);

/* Dec 21 (owner: "even mentioning Strength pace is a bad idea"): the entry names no other product, not even as a phrase or in code */
{ const f = path.join(OUT, 'dash/index.html'); let t = rd(f); t = once(once(t, "'Fastest strength pace yet", "'Fastest pace yet", 'dash: fastest pace'), "'6-week strength pace", "'6-week pace", 'dash: 6-week pace'); t = once(once(t, "mk('div', 'lb', 'Strength pace')", "mk('div', 'lb', 'Pace')", 'dash: finish card pace label'), 'aria-label="Strength pace"', 'aria-label="Strength and pace"', 'dash: hero label'); fs.writeFileSync(f, t); }
{ const f = path.join(OUT, 'index.html'); fs.writeFileSync(f, once(rd(f), "/^android-app:\\/\\/com\\.strengthpace\\.app/.test(document.referrer)", 'false', 'index: app-store referrer')); }

/* Hevy's logo on the Connect buttons (developer terms s.11 needs Hevy's written approval): approved by Hevy (Pavel), owner Dec 21, "Logo approved by Pavel".
   On by default; PI_HEVY_LOGO=0 builds the plain-type "Connect with Hevy" version */
if (process.env.PI_HEVY_LOGO === '0') {
  { const f = path.join(OUT, 'start.html'), t = rd(f), n = (t.match(/Connect with <svg class="hvl"[\s\S]*?<\/svg>/g) || []).length; if (n !== 2) die('start.html: expected two Connect buttons with the logo, found ' + n); fs.writeFileSync(f, t.replace(/Connect with <svg class="hvl"[\s\S]*?<\/svg>/g, 'Connect with Hevy')); }
  { const f = path.join(OUT, 'reader.js'), t = rd(f); fs.writeFileSync(f, t.replace(/^window\.PI_HEVY = '.*';$/m, () => "window.PI_HEVY = 'Hevy';")); if (!/^window\.PI_HEVY = 'Hevy';$/m.test(rd(f))) die('reader.js: logo line not found'); }
}

/* the service worker: the app's worker with the reader's own file list and stamp */
const all = []; (function walk(d, rel) { fs.readdirSync(d).forEach((f) => { const p = path.join(d, f), r = rel ? rel + '/' + f : f; if (fs.statSync(p).isDirectory()) walk(p, r); else all.push(r); }); })(OUT, '');
const skip = /^(api\/|vercel\.json$|sw\.js$)|LICENSE|\.map$|\.mp4$/;   /* the explainer video streams from the network: never precached on every phone */
const files = {}; all.filter((f) => !skip.test(f)).sort().forEach((f) => { files[f] = crypto.createHash('sha1').update(fs.readFileSync(path.join(OUT, f))).digest('hex').slice(0, 10); });
let sw = rd(path.join(SRC, 'sw.js'));
const v = 'reader-' + crypto.createHash('sha1').update(JSON.stringify(files) + sw).digest('hex').slice(0, 10);
const vd = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).replace(/-/g, '.');
sw = once(once(once(sw, '__V__', v, 'sw stamp'), '__VD__', vd, 'sw date'), '__FILES__', JSON.stringify(files), 'sw files');
fs.writeFileSync(path.join(OUT, 'sw.js'), sw);

/* refuse a build that carries any part of the full app, or a link into it */
const bad = [];
NEVER.forEach((f) => { if (fs.existsSync(path.join(OUT, f))) bad.push('present: ' + f); });
const LEAK = /(log|food|landing|intro|tdee|feedback|acct|health-data|terms|hevy)\.html|["'`]\/get\b|qr\.png|supabase\.co|[Ss]trength [Pp]ace|STRENGTH PACE|strengthpace\.(com|app)|com\.strengthpace|thebuildapp|Log here|Log your lifts|Strong or MacroFactor/;
/* and the words a visitor could be shown: markup outside scripts and styles names no tracker, sign-in, weigh-in or logging here */
const SHOWN = /MacroFactor|Sign in|Sign up|Create account|Weigh in|Log a workout|Log here|Start a workout|Back up|Use another file|Train\b|Fuel\b/;
['index.html', 'dash/index.html', 'start.html'].forEach((f) => { const v = rd(path.join(OUT, f)).replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, (tag) => ' ' + (tag.match(/\s(aria-label|placeholder|title|alt)="[^"]*"/g) || []).join(' ') + ' '), m = SHOWN.exec(v); if (m) bad.push(f + ' (markup): "' + m[0] + '" near "' + v.slice(Math.max(0, m.index - 70), m.index + 70).replace(/\s+/g, ' ') + '"'); });
all.filter((f) => /\.(html|js|mjs|json|css|webmanifest)$/.test(f) && !/^(pyodide\/|engine\.json$|aliases\.json$|catalog\.json$|exercises\.json$|moves\.json$|dash\/d3)/.test(f)).forEach((f) => { const t = rd(path.join(OUT, f)), m = LEAK.exec(t); if (m) bad.push(f + ': "' + m[0] + '" near "' + t.slice(Math.max(0, m.index - 40), m.index + 60).replace(/\s+/g, ' ') + '"'); });
if (bad.length) die('the reader build is not clean:\n  ' + bad.join('\n  '));
console.log(v + '  ' + Object.keys(files).length + ' files  ->  ' + OUT);
