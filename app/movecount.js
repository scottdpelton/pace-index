/* Client-side mirror of the engine's calibration gate (app_flow._readiness and build_data's REALG):
   a session is one workout (date + workout name) of one lift; it counts when it has 2+ qualifying sets. A qualifying set is not a warm-up and has
   weight > 0 and reps >= 2 (singles do not count); a set typed (L) or (R) counts as half, as in the engine. Names go through the engine's own
   spelling table (CANON, a copy of adapters/names.py ALIASES) so two spellings of one lift are one history, and lifts the engine holds for review
   (classifier confidence 'medium': wrist curls, hip abduction and kickbacks, pull-throughs) do not count, because the run leaves them out of the score.
   A movement joins when one of its lifts has 5 such sessions of its own (Nov 22); the Index opens at 2 joined movements. moves.json is generated
   from the engine classifier; names outside it go through guess(), which mirrors the classifier's rules.
   Nov 16: isolation lifts (curls, raises, flyes, leg extensions, leg curls...) now count toward the gate, as they already count in the score.
   Kettlebell lifts do not. Keep NOGATE equal to _NOGATE in the engine's app_flow.py. tests/gate_test.js holds CANON and the review rules to the engine. */
(function () {
  var NOGATE = /kettlebell|\bkb\b/i;
  var GATE = 5, NEED_MOVES = 2, MV = ['Squat', 'Hinge', 'Push', 'Pull'];   /* keep equal to the engine's GATE_SESSIONS and GATE_MOVES (app_flow.py) */
  var CANON = {"Incline Bench Press (Smith Machine)": "45\u00b0 Incline Smith Machine Press", "Hammer Curl (Dumbbell)": "Standing Dumbbell Hammer Curl", "Walking Lunge (Dumbbell)": "Dumbbell Walking Lunge", "Face Pull": "Cable Face Pull",
    "Lying Leg Curl (Machine)": "Lying Hamstring Curl", "Single Leg Curl (Machine)": "Seated Single Leg Hamstring Curl", "Lateral Raise (Dumbbell)": "Seated Dumbbell Lateral Raise", "Ab Wheel": "Ab Wheel Rollout",
    "EZ Bar Biceps Curl": "EZ Bar Biceps Curl", "Leg Extension": "Leg Extension", "Seated Row (Cable)": "Seated Cable Row", "Leg Press": "Leg Press (Machine)", "Hack Squat": "Hack Squat (Machine)",
    "Skull Crusher (Barbell)": "Skullcrusher (Barbell)", "Triceps Pushdown (Cable)": "Triceps Pushdown", "Face Pull (Cable)": "Cable Face Pull", "Bent Over One Arm Row (Dumbbell)": "One Arm Dumbbell Row",
    "Cable Crossover": "Cable Fly Crossovers", "Iso-Lateral Chest Press (Machine)": "Lying Neutral Grip Plate-Loaded Machine Chest Press", "Iso-Lateral Incline Press (Machine)": "Seated Plate-Loaded Machine Incline Press",
    "Iso-Lateral Lying Chest Press (Plate Loaded)": "Lying Neutral Grip Plate-Loaded Machine Chest Press",
    "Joe Daniels Squat (Kettlebell)": "Somersault Squat (Kettlebell)", "Joe Daniels Squat (Smith Machine)": "Somersault Squat (Smith Machine)", "Joe Daniels Squat": "Somersault Squat (Smith Machine)", "Joe Daniels": "Somersault Squat (Smith Machine)", "Somersault Squat": "Somersault Squat (Smith Machine)",
    "Smith Sissy": "Somersault Squat (Smith Machine)",
    "Smith Sissy Squat": "Somersault Squat (Smith Machine)", "Smithy": "Somersault Squat (Smith Machine)", "Smithy Squat": "Somersault Squat (Smith Machine)", "Somersault Squat (Smith)": "Somersault Squat (Smith Machine)",
    "Barbell Bench Press": "Bench Press (Barbell)", "Bench Press": "Bench Press (Barbell)", "Dumbbell Bench Press": "Bench Press (Dumbbell)", "Smith Machine Bench Press": "Bench Press (Smith Machine)", "Barbell Incline Bench Press": "Incline Bench Press (Barbell)", "Incline Barbell Bench Press": "Incline Bench Press (Barbell)", "Dumbbell Incline Bench Press": "Incline Bench Press (Dumbbell)", "Incline Dumbbell Bench Press": "Incline Bench Press (Dumbbell)", "Close Grip Bench Press": "Close Grip Bench Press (Barbell)", "Bench Press Close Grip": "Close Grip Bench Press (Barbell)", "Barbell Close Grip Bench Press": "Close Grip Bench Press (Barbell)", "Barbell Back Squat": "Squat (Barbell)", "Back Squat": "Squat (Barbell)", "Squat": "Squat (Barbell)", "Barbell Front Squat": "Front Squat (Barbell)", "Front Squat": "Front Squat (Barbell)", "Smith Machine Squat": "Squat (Smith Machine)", "Conventional Deadlift": "Deadlift (Barbell)", "Barbell Conventional Deadlift": "Deadlift (Barbell)", "Barbell Deadlift": "Deadlift (Barbell)", "Deadlift": "Deadlift (Barbell)", "Barbell Sumo Deadlift": "Sumo Deadlift (Barbell)", "Sumo Deadlift": "Sumo Deadlift (Barbell)", "Deadlift (Trap Bar)": "Trap Bar Deadlift", "Barbell Romanian Deadlift": "Romanian Deadlift (Barbell)", "Romanian Deadlift": "Romanian Deadlift (Barbell)", "Dumbbell Romanian Deadlift": "Romanian Deadlift (Dumbbell)", "Barbell Overhead Press": "Overhead Press (Barbell)", "Standing Barbell Overhead Press": "Overhead Press (Barbell)", "Overhead Press": "Overhead Press (Barbell)", "Barbell Hip Thrust": "Hip Thrust (Barbell)", "Barbell Bent Over Row": "Bent Over Row (Barbell)", "Bent Over Barbell Row": "Bent Over Row (Barbell)", "Barbell Row": "Bent Over Row (Barbell)", "Barbell Shrug": "Shrug (Barbell)", "Dumbbell Shrug": "Shrug (Dumbbell)", "Smith Machine Shrug": "Shrug (Smith Machine)", "Barbell Curl": "Bicep Curl (Barbell)", "Barbell Biceps Curl": "Bicep Curl (Barbell)", "Barbell Skullcrusher": "Skullcrusher (Barbell)", "Barbell Good Morning": "Good Morning (Barbell)", "Barbell Upright Row": "Upright Row (Barbell)", "Crunch (Machine)": "Ab Crunch (Machine)", "Neutral Grip Cable Triceps Kickback": "Triceps Kickback (Cable)"};   /* Dec 13: MacroFactor names (docs/MF_NAMES.md) */
  var CURATED = { 'Behind-The-Back Barbell Wrist Curl': 1 };   /* engine library entries a medium rule would otherwise catch (curated, so scored) */
  /* Dec 13: MacroFactor writes superset and circuit groups into the name ("Cable Fly \u2208 SS1") and newer exports say "Romanian Deadlift, Barbell".
     base() takes the group off and writes the equipment the catalog's way, so one lift is one history; tag() is the group. Same rule as the engine's
     adapters/names.py base() (tests/mf_names_test.js). Stored rows keep the name they were saved with; this runs where names are read. */
  var TAG = /\s*\u2208\s*([A-Za-z]{1,3}\s?\d{1,3})\s*$/, MF_EQ = { 'barbell': 'Barbell', 'dumbbell': 'Dumbbell', 'dumbbells': 'Dumbbell', 'cable': 'Cable', 'smith machine': 'Smith Machine', 'leverage machine': 'Machine',
    'machine': 'Machine', 'kettlebell': 'Kettlebell', 'ez bar': 'EZ Bar', 'ez-bar': 'EZ Bar', 'trap bar': 'Trap Bar', 'hex bar': 'Trap Bar', 'band': 'Band', 'resistance band': 'Band', 'plate loaded': 'Plate Loaded', 'bodyweight': '' };
  function tag(n) { var m = TAG.exec(String(n == null ? '' : n)); return m ? m[1].replace(/\s/g, '').toUpperCase() : null; }
  function base(n) {
    var raw = String(n == null ? '' : n), s = raw.replace(TAG, '').trim(), m = /^(.+),\s*([A-Za-z][A-Za-z -]*)$/.exec(s), q = m ? m[2].trim().toLowerCase() : null;
    if (m && Object.prototype.hasOwnProperty.call(MF_EQ, q)) s = m[1].trim() + (MF_EQ[q] ? ' (' + MF_EQ[q] + ')' : '');
    return s || raw;
  }
  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  function canon(n) { var b = base(n); return own(CANON, b) ? CANON[b] : own(USER, b) ? (own(CANON, USER[b]) ? CANON[USER[b]] : USER[b]) : b; }
  /* Dec 13 (owner: "make reasonable assumptions that minimize or eliminate any sort of manual work"): an imported name is linked to a catalog lift when the
     match is certain: the same movement words and the same equipment ("Cable Lat Pulldown" is Lat Pulldown (Cable)), or, with no equipment named, the
     same words as a catalog lift that names none ("Pull-Ups" is Pull Up). Anything less certain ("Neutral Grip Cable Triceps Kickback": extra words; "Hip Thrust": no equipment and several in
     the catalog) keeps its own name. Nothing stored changes: USER is a name table built where names are read, and a link the person undoes ('sp:nolink',
     this phone) is never made again. The engine applies the same table (adapters/names.USER, passed in by index.html). tests/auto_names_test.js. */
  var USER = {}, CAT = null, AUTO_EQ = { barbell: 'barbell', bb: 'barbell', dumbbell: 'dumbbell', dumbbells: 'dumbbell', db: 'dumbbell', cable: 'cable', cables: 'cable', machine: 'machine', kettlebell: 'kettlebell', kb: 'kettlebell' };
  function anorm(s) {
    s = String(s || '').toLowerCase().replace(/[\u2010-\u2015\u2212-]/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\b(pull|chin|push|sit) ?ups?\b/g, '$1 up').replace(/\bez ?bar\b/g, 'ezbar').replace(/\btrap ?bar\b/g, 'trapbar').replace(/\bsmith machine\b|\bsmith\b/g, 'smithmachine').replace(/\bplate ?loaded\b/g, 'plateloaded');
    return s.split(/\s+/).filter(Boolean).map(function (w) { return /(ss|eps|us)$/.test(w) || w.length <= 3 ? w : /(ches|shes|sses)$/.test(w) ? w.slice(0, -2) : /s$/.test(w) ? w.slice(0, -1) : w; });
  }
  var EQX = { ezbar: 'ez bar', trapbar: 'trap bar', smithmachine: 'smith machine', plateloaded: 'plate loaded' };
  function asplit(n) {   /* a name -> { b: movement words, e: equipment or '' } */
    var m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(String(n || '')), e = m ? anorm(m[2]).map(function (w) { return EQX[w] || w; }).join(' ') : '', ws = anorm(m ? m[1] : n), out = [];
    ws.forEach(function (w) { var q = EQX[w] || AUTO_EQ[w]; if (q && !m && !e) { e = q; return; } if (q && !m && e) return; out.push(w); });
    return { b: out.join(' '), e: e };
  }
  function autoOne(n, idx) {
    var b = base(n), lo = b.toLowerCase(); if (idx.exact[lo]) return idx.exact[lo] === b ? null : idx.exact[lo];
    var sp = asplit(b), cs = idx.by[sp.b] || []; if (!sp.b || !cs.length) return null;
    if (sp.e) { var hit = cs.filter(function (c) { return c.e === sp.e; }); return hit.length === 1 ? hit[0].n : null; }
    var bare = cs.filter(function (c) { return !c.e; }); return bare.length === 1 ? bare[0].n : null;   /* no equipment named: only a catalog lift with none either (Leg Curl is not Leg Curl (Cable)) */
  }
  /* cat: catalog names, or catalog rows (Dec 13: a row's index 10 lists the other names that lift goes by; those are certain links too) */
  function autoIdx(cat) { var idx = { by: {}, exact: {}, also: {} }; (cat || []).forEach(function (x) { var n = typeof x === 'string' ? x : x[0]; idx.exact[n.toLowerCase()] = n; if (typeof x !== 'string' && x[10]) x[10].forEach(function (a) { idx.also[base(a).toLowerCase()] = n; }); var sp = asplit(n); (idx.by[sp.b] = idx.by[sp.b] || []).push({ n: n, e: sp.e }); }); return idx; }
  function noLink() { try { return JSON.parse(localStorage.getItem('sp:nolink') || '[]') || []; } catch (e) { return []; } }
  /* names: raw names from a log; cat: catalog names; al: the app's alias table (aliases.json). Returns { raw name: catalog name } for certain matches only. */
  var IDX = null, IDXC = null;
  function auto(names, cat, al, no) {
    var idx = IDXC === cat && IDX ? IDX : (IDX = autoIdx(cat), IDXC = cat, IDX), out = {}, skip = {}; (no || []).forEach(function (n) { skip[n] = 1; }); al = al || {};
    (names || []).forEach(function (n) { var b = base(n), a = idx.also[b.toLowerCase()]; if (!n || skip[n] || skip[b] || own(out, b) || own(CANON, b)) return; if (a) { if (a !== b) out[b] = a; return; } if (own(al, n) || own(al, b)) return; var m = autoOne(n, idx); if (m && m !== b) out[b] = m; });   /* a catalog also-name first (the engine needs it too), then the shipped table, then the matcher */
    return out;
  }
  function setUser(m) { USER = m || {}; return USER; }
  /* the catalog once per page, then the table for these rows; the logger and index.html call this before reading names */
  function loadAuto(rows, al) {
    var names = {}; (rows || []).forEach(function (r) { if (r && r.exercise) names[r.exercise] = 1; });
    var go = function () { return setUser(auto(Object.keys(names), CAT, al, noLink())); };
    if (CAT) return Promise.resolve(go());
    return fetch('catalog.json').then(function (r) { return r.json(); }).then(function (c) { CAT = c; return go(); }, function () { return setUser({}); });
  }
  function unlink(n, on) { var L = noLink().filter(function (x) { return x !== n; }); if (on !== false) L.push(n); try { localStorage.setItem('sp:nolink', JSON.stringify(L)); } catch (e) {} if (on !== false) delete USER[base(n)]; return L; }
  /* the app's name table (aliases.json) learns each name in the log that base() rewrites, so every "alias[name] || name" lookup merges it with its lift */
  function alias(map, rows) { map = map || {}; (rows || []).forEach(function (r) { var n = r && r.exercise; if (!n || Object.prototype.hasOwnProperty.call(map, n)) return; var b = base(n), u = own(USER, b) ? USER[b] : null; if (own(map, b)) map[n] = map[b]; else if (u) { map[n] = u; if (b !== n) map[b] = u; } else if (b !== n) map[n] = b; }); return map; }
  /* Dec 13: a set no one lifts: over 1,500 lb (3,000 on a leg press or sled), or under 15 lb for over 100 reps (weight and reps swapped). The log keeps it as
     entered; it is never a strength reading, a best or a trophy. Same rule as the engine's build_data._odd. 'swap' or 'heavy', else null. */
  function oddSet(r) { var w = (r && +r.weight_lb) || 0, reps = (r && +r.reps) || 0; if (w > 0 && w < 15 && reps > 100) return 'swap'; if (w > (/leg press|sled/i.test((r && r.exercise) || '') ? 3000 : 1500)) return 'heavy'; return null; }
  function compute(rows, moves) {
    var days = {}, anyDay = {}, disp = {}, mvOf = {}, own = function (k) { return moves && Object.prototype.hasOwnProperty.call(moves, k); };
    (rows || []).forEach(function (r) {
      var raw = r.exercise, n = canon(raw), mv = own(n) ? moves[n] : own(raw) ? moves[raw] : own(base(raw)) ? moves[base(raw)] : null; if (!mv || NOGATE.test(raw) || NOGATE.test(n) || review(n) || out_(n)) return;   /* out_: assisted and bodyweight lifts, left out of the engine's score and gate */
      var ty = String(r.set_type || ''); if (ty.toLowerCase().indexOf('warm') === 0) return;
      if (!(r.weight_lb > 0 && r.reps >= 2) || oddSet(r)) return;   /* the engine's qualifying set: loaded, 2+ reps (singles do not count), and one someone could lift (Dec 13) */
      var k = n + '\u0001' + r.date + '\u0002' + (r.workout || ''); days[k] = (days[k] || 0) + (/\((L|R)\)/.test(ty) ? 0.5 : 1); mvOf[n] = mv;   /* Nov 21 (owner): a workout counts, even a second one the same day; same key as the engine (date + workout name) */
      if (!disp[n] || r.date >= disp[n][0]) disp[n] = [r.date, base(raw)];   /* show the name as the lifter logged it, latest wins (the engine's ORIGN) */
    });
    var by = {}; MV.forEach(function (m) { by[m] = {}; });
    Object.keys(days).forEach(function (k) {
      if (days[k] < 2) return; var p = k.split('\u0001'), mv = mvOf[p[0]]; by[mv][p[0]] = (by[mv][p[0]] || 0) + 1; anyDay[p[1].split('\u0002')[0]] = 1;
    });
    /* Nov 22 (owner, docs/BACKTEST_MOVEMENT_UNLOCK_NOV22.md): counted the engine's way. A movement JOINS when one of its lifts has 5 counted
       workouts of its own (variations no longer pool: the score only counts a lift after its own 5). The Index opens at NEED_MOVES (2) joined
       movements; the rest join as they qualify. 'sessions' is the best single lift's count; 'pooled' keeps the old pooled day count for reference. */
    var out = { need: GATE, need_moves: NEED_MOVES, session_days: Object.keys(anyDay).length, patterns: {}, ready: false, joined: 0 };
    MV.forEach(function (m) {
      var best = null, top = 0, pool = {}, dn = function (l) { return disp[l] ? disp[l][1] : l; }; Object.keys(by[m]).forEach(function (l) { if (by[m][l] > top || (by[m][l] === top && best && dn(l) < dn(best))) { top = by[m][l]; best = l; } });   /* a tie shows the lift named first as you logged it */
      Object.keys(days).forEach(function (k) { var p = k.split('\u0001'); if (days[k] >= 2 && mvOf[p[0]] === m) pool[p[1].split('\u0002')[0]] = 1; });
      var j = top >= GATE; out.patterns[m] = { sessions: top, need: GATE, lift: best && disp[best] ? disp[best][1] : best, joined: j, pooled: Object.keys(pool).length }; if (j) out.joined++;
    });
    out.ready = out.joined >= NEED_MOVES;
    /* Dec 7 (owner: say how close the Index is): each gated lift's own count, so the finish screen can name the sessions a workout added. Same rule as above, no second one. */
    out.lifts = {}; Object.keys(disp).forEach(function (l) { var mv = mvOf[l]; out.lifts[l] = { mv: mv, sessions: (by[mv] && by[mv][l]) || 0, name: disp[l][1] }; });
    return out;
  }
  /* moves.json only knows names the engine has seen; any other name goes through the same ordered rules as the engine's classifier.py
     (first match wins; cardio and bodyweight names have no movement). tests/gate_test.js checks this list against the engine. */
  var CARDIO = /\b(run|running|jog|walk(?:ing)?\b(?!\s+lunge)|treadmill|bike|cycling|cycle|spin|elliptical|stair|stepmill|rowing machine|rower|ski erg|swim|hike|jump rope|sled (push|drag|pull)|sled\b|carry|farmer|suitcase|battle rope|burpee)/;
  var BODYW = /\b(plank|crunch|sit[- ]?up|knee raise|leg raise|toes to bar|dead bug|bird dog|hollow|v[- ]?up|russian twist|pallof|wood ?chop|cable twist|stir the pot|ab wheel|rollout|mountain climber|superman|bridge hold|l[- ]?sit|side plank|ab ?roll|jackknife|flutter|scissor|bicycle crunch)/;
  var RULES = [
    [/\bhammer curl/, 'Pull'], [/\b(wrist curl|wrist extension|forearm|pronation|supination|wrist roller|pinch)/, 'Pull'],
    [/\b(leg curl|hamstring curl|nordic|glute[- ]ham raise|ghr)\b/, 'Hinge'], [/\b(curl)\b/, 'Pull'],
    [/\b(leg extension)/, 'Squat'], [/\b(calf|calves|tibialis)/, 'Squat'], [/\b(leg press|hack squat|pendulum squat|belt squat)/, 'Squat'], [/\b(lunge|split squat|bulgarian|step[- ]?up|lunges)/, 'Squat'], [/\b(squat)/, 'Squat'],
    [/\b(adduct|adductor|hip adduction|copenhagen)/, 'Squat'], [/\b(abduct|abductor|hip abduction|glute kickback|kickback.*glute|glute.*kickback|cable kickback)/, 'Hinge'],
    [/\b(romanian|rdl|stiff[- ]?leg|good ?morning|single[- ]leg deadlift)/, 'Hinge'], [/^(?!.*\bshrug).*\b(deadlift|rack pull|block pull|trap bar)/, 'Hinge'], [/\b(hip thrust|glute bridge|hip bridge)/, 'Hinge'],
    [/\b(back extension|hyperextension|reverse hyper|roman chair)/, 'Hinge'], [/\b(kettlebell swing|pull[- ]?through)/, 'Hinge'],
    [/\b(clean|snatch)\b/, 'Hinge'], [/\b(thrusters?)\b/, 'Squat'],
    [/\b(face pull)/, 'Pull'], [/\b(external rotation|internal rotation|cuban press|cuban rotation)/, 'Pull'], [/\b(rear delt|reverse fly|reverse pec deck|reverse flye)/, 'Pull'], [/\b(shrug)/, 'Pull'], [/\b(pullover|straight[- ]arm)/, 'Pull'],
    [/\b(pulldown|pull[- ]?down|pull[- ]?around)/, 'Pull'], [/\b(pull[- ]?up|chin[- ]?up|muscle[- ]?up)/, 'Pull'], [/\b(row)\b/, 'Pull'],
    [/\b(lateral raise|side raise|lu raise|lateral)/, 'Push'], [/\b[ytw][- ]raises?\b/, 'Pull'], [/\b(front raise)/, 'Push'], [/\b(skull ?crusher|triceps?|tricep|close[- ]grip bench|jm press|french press|tate press)/, 'Push'], [/\b(dip)s?\b/, 'Push'],
    [/\b(fly|flye|flyes|crossover|pec deck|chest fly)/, 'Push'], [/\b(overhead press|shoulder press|military|arnold|push press|landmine press|z press|seated press|viking press|log press|jerk)/, 'Push'], [/\b(incline)/, 'Push'], [/\b(serratus|scap(ular)? push)/, 'Push'],
    [/\b(bench|chest press|floor press|decline press|squeeze press|svend press|spoto|push[- ]?up|press up)/, 'Push'],
    [/(?!)/, 'Squat']   /* CORE_I: weighted trunk flexion (coreRule), Squat as Ab wheel */
  ];
  var CORE_I = RULES.length - 1;
  /* Dec 13: weighted core, mirror of classifier.py core_rule: crunches, sit-ups, leg raises and side bends that name a load are scored under Squat;
     holds, rotation and anti-rotation (Pallof, woodchop, twists) never are. */
  var LOADED_CORE = /\b(crunch|sit[- ]?ups?|leg raises?|knee raises?|toes to bar|v[- ]?ups?|side bend)/, NO_LOAD_CORE = /\b(plank|pallof|wood ?chop|twist|rotation|stir the pot|hold|bicycle)/,
    CORE_LOAD = /weighted|cable|machine|dumbbell|\bdb\b|barbell|plate|kettlebell|smith|ez[- ]?bar|landmine|med(icine)? ball/;
  function coreRule(t) { return LOADED_CORE.test(t) && !NO_LOAD_CORE.test(t) && CORE_LOAD.test(t); }
  /* Dec 13: catalog lifts no rule places, scored on the catalog row's own movement (engine catalog_moves.json). Written by tools/sync_catalog_moves.py; do not edit by hand. */
  var CATM = /*catm*/{}/*catm-end*/;
  /* Nov 22 audit (ASM-01, ASM-05): the engine's classifier leaves assisted lifts (the number is the help) and bodyweight-equipment lifts (push-up, bench dip:
     they move only part of the body) out of the score and the gate; pull-ups, chin-ups and dips count since Dec 8 (below). Same equipment table and order as classifier.py EQUIP. */
  var EQUIP = [['smith', /smith/], ['barbell', /barbell|\bbb\b|ez[- ]?bar|trap bar|landmine/], ['dumbbell', /dumbbell|\bdb\b|goblet/], ['kettlebell', /kettlebell|\bkb\b/], ['cable', /cable|rope/],
    ['machine', /machine|plate[- ]loaded|pin[- ]loaded|lever|hammer strength|iso[- ]lateral|pec deck/], ['band', /\bband/], ['bodyweight', /bodyweight|push[- ]?up|pull[- ]?up|chin[- ]?up|\bdips?\b/]];
  function equip(t) { for (var i = 0; i < EQUIP.length; i++) if (EQUIP[i][1].test(t)) return EQUIP[i][0]; return 'other'; }
  /* Dec 8: pull-ups, chin-ups and dips move the whole body, so the engine scores them at the lifter's trend weight plus the added weight (classifier.py BW_LOAD).
     Push-ups, bench dips and muscle-ups stay out. A set with no added weight is not a qualifying set here or in the engine (weight_lb > 0). */
  var BW_LOAD = /\b(pull[- ]?ups?|chin[- ]?ups?|dips?)\b/, BW_PART = /assist|muscle[- ]?up|push[- ]?up|press up|(bench|chair|box) dip/;
  function bwWhy(t) { return /assist/.test(t) ? 'assisted' : equip(t) === 'bodyweight' && !(BW_LOAD.test(t) && !BW_PART.test(t)) ? 'bodyweight' : null; }   /* only once a rule has placed the name, as in the classifier */
  var REVIEW = [1, 10, 15];   /* indexes of the classifier's 'medium' rules (wrist, abduction, swing / pull-through): held for review, not scored */
  function rule(n) {
    var t = String(n || '').replace(/\s+/g, ' ').trim().toLowerCase(); if (CARDIO.test(t)) return -1; if (coreRule(t)) return CORE_I; if (BODYW.test(t) && !/weighted/.test(t)) return -1;
    for (var i = 0; i < RULES.length; i++) if (RULES[i][0].test(t)) return (RULES[i][1] === 'Push' && /push[- ]?up/.test(t) && !/weighted/.test(t) && i === RULES.length - 1) ? -1 : bwWhy(t) ? -1 : i;   /* an unweighted push-up is bodyweight, as in the engine; so are assisted and bodyweight-equipment lifts */
    return own(CATM, String(n || '').replace(/\s+/g, ' ').trim()) ? -2 : -1;
  }
  function out_(n) { var t = String(n || '').replace(/\s+/g, ' ').trim().toLowerCase(); if (CURATED[n] || CARDIO.test(t) || coreRule(t) || (BODYW.test(t) && !/weighted/.test(t))) return null; for (var i = 0; i < RULES.length; i++) if (RULES[i][0].test(t)) return bwWhy(t); return null; }
  function guess(n) { var i = rule(n); return i === -2 ? CATM[String(n || '').replace(/\s+/g, ' ').trim()] : i < 0 ? null : RULES[i][1]; }
  function review(n) { return !CURATED[n] && REVIEW.indexOf(rule(n)) >= 0; }
  /* Why an exercise is not part of the Index (Nov 16), by the same ordered rules the engine's classifier uses: kettlebell lifts are left out by decision, cardio and carries are never scored,
     bodyweight and core work is reps only with no bodyweight credit, and anything else the rules do not place is not classified yet. Returns null when the exercise does map to a movement. */
  function why(n) {
    var t = String(n || '').replace(/\s+/g, ' ').trim().toLowerCase(); if (NOGATE.test(t)) return 'kettlebell'; if (CARDIO.test(t)) return 'cardio'; if (coreRule(t)) return null;
    if ((BODYW.test(t) || /push[- ]?up|press up/.test(t)) && !/weighted/.test(t)) return 'bodyweight';
    var bw = out_(n); if (bw) return bw;   /* assisted, or a bodyweight lift (weighted or not): not scored, as in the engine */
    return guess(n) ? null : 'unclassified';
  }
  function fill(rows, moves) { if (!moves) return moves; (rows || []).forEach(function (r) { var n = r.exercise; if (n && !(n in moves)) { var g = guess(n); if (g) moves[n] = g; } }); return moves; }
  window.MoveCount = { notScored: out_, why: why, review: review, canon: canon, auto: auto, loadAuto: loadAuto, setUser: setUser, user: function () { return USER; }, unlink: unlink, noLink: noLink, base: base, tag: tag, alias: alias, oddSet: oddSet, noGate: function (n) { return NOGATE.test(n || ''); }, guess: guess, fill: fill, compute: compute, load: function () { return fetch('moves.json').then(function (r) { return r.json(); }); } };
})();
