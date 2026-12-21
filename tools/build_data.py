"""The Build: turn a MacroFactor export (.xlsx) into the dashboard's data files.

Usage:  python build_data.py <MacroFactor export .xlsx> <output data folder>
Needs:  pip install openpyxl
"""
import sys, os, re, json, math, collections, statistics as st, datetime as dt
import openpyxl
_md = lambda d: f"{d:%b} {d.day}"   # 'Oct 5': portable (strftime %-d is glibc-only and fails in the browser)


SRC, OUT = sys.argv[1], sys.argv[2]
wb = openpyxl.load_workbook(SRC, data_only=True)

def rows(tab):
    r = list(wb[tab].iter_rows(values_only=True)); return r[0], r[1:]

def todate(x):
    if isinstance(x, dt.datetime): return x.date()
    if isinstance(x, dt.date): return x
    m, d, y = str(x).split('/'); return dt.date(int(y), int(m), int(d))

CORE = {
    'Squat': 'Smith Machine Back Squat', 'RDL': 'Smith Machine Deficit Romanian Deadlift',
    'Incline': '45° Incline Smith Machine Press', 'Row': 'Overhand Grip Plate-Loaded Machine Row',
    'Chest press': 'Lying Neutral Grip Plate-Loaded Machine Chest Press',
    'Rear delt': 'Neutral Grip Machine Rear Delt Fly', 'Leg ext': 'Leg Extension',
    'Ham curl': 'Seated Single Leg Hamstring Curl', 'Lat pulldown': 'Wide Grip Plate-Loaded Machine Lat Pulldown',
    'Hammer curl': 'Standing Dumbbell Hammer Curl',
}
# Programmed lifts that were outside the score (Friday's Squat & Back day, plus the lateral raises). Scored by the Build's own estimator only.
EXTRA = {'Face pull': 'Cable Face Pull', 'Shrug': 'T-Bar Kelso Shrug', 'Crossover': 'Horizontal Cable Crossover',
         'Straight-arm': 'Cable Rope Straight Arm Lat Pulldown',
         'Lateral raise (cable)': 'Single Arm High Cable Lateral Raise', 'Lateral raise (DB)': 'Seated Dumbbell Lateral Raise',
         # Oct 31 audit: every loaded exercise you log is listed, so it joins the score once it reaches 8 sessions
         'Walking lunge': 'Dumbbell Walking Lunge', 'Ham curl (lying)': 'Lying Hamstring Curl',
         'Lateral raise (machine)': 'Standing Machine Lateral Raise', 'Lateral raise (dual cable)': 'Dual Cable Lateral Raise',
         'Triceps pushdown': 'Cable Rope Triceps Pushdown', 'Incline (machine)': 'Seated Plate-Loaded Machine Incline Press',
         'Bayesian curl': 'Single Arm Bayesian Curl', 'Pec deck': 'Pec Deck Fly',
         'EZ curl': 'EZ Bar Biceps Curl', 'Preacher curl': 'Pin-Loaded Machine Preacher Curl', 'Wrist curl': 'Behind-The-Back Barbell Wrist Curl',
         'Reverse curl': 'Cable Reverse Curl', 'Shoulder press': 'Neutral Grip Pin-Loaded Machine Shoulder Press', 'Cheat row': 'Barbell Cheat Row',
         'Back extension': 'Weighted Roman Chair Back Extension', 'Calf raise': 'Seated Plate-Loaded Machine Calf Raise'}
# Not scored on purpose: running, walking, sled push and sled drag (distance, not reps), and bodyweight-only moves (push-ups, crunches, knee raises, planks)
PRIORS = json.loads(os.environ.get('PRIORS','{}') or '{}')
EXTRA_MIN_SESSIONS = 5     # Nov 5: gate lowered 8 to 5 (backtest: Index moves 0.1 pts); a lift needs 5 logged sessions before it counts; its first 3 sessions are a learning curve and never count
if os.environ.get('ESTIMATOR', 'own') != 'mf' and len(sys.argv) > 3: CORE.update(EXTRA)
# --- classifier switch (CLASSIFIER=1): every loaded exercise in the set log that the curated tables don't know is classified by name
# and added as a new lift (same rules as EXTRA: learning curve, joins the score at 8 sessions). Off by default, so the live build is unchanged.
CLS = {}
if os.environ.get('CLASSIFIER') == '1' and len(sys.argv) > 3:
    import classifier as _cl
    _wb = openpyxl.load_workbook(sys.argv[3], read_only=True, data_only=True); _names = set()
    for _r in _wb[_wb.sheetnames[0]].iter_rows(min_row=2, values_only=True):
        _r = list(_r) + [None] * 12
        if _r[3] and 'Warm' not in str(_r[5] or '') and (_r[6] or 0) > 0 and (_r[7] or 0) >= 1: _names.add(_r[3])
    for _n in sorted(_names - set(CORE.values())):
        _p = _cl.classify(_n)
        if _p['kind'] == 'lift' and _p['confidence'] in ('curated', 'high', 'medium') and _p['key'] not in CORE:
            CLS[_p['key']] = _p; EXTRA[_p['key']] = _n; CORE[_p['key']] = _n
BW_CREDIT = {'Squat': 0.758, 'RDL': 0.633}   # share of trend bodyweight MF adds to each lift's load: squat 260 bar -> 409.5 system at 197.3 BW; deficit RDL 290 bar -> 415.1 system at 197.6 BW (Oct 28 workout screen, +125 lb BW credit)
PROFILE = os.environ.get('BUILD_PROFILE', 'public')   # 'public' ships to everyone; 'personal' adds the owner's own tier standards and setup history (never bundled publicly)
PP = None
# <personal>
if PROFILE == 'personal':
    import personal_profile as PP
# </personal>
if os.environ.get('BW_CREDIT_OFF', '1') != '0': BW_CREDIT = {}   # one scale for every source: no bodyweight credit, so the score cannot depend on bodyweight (BW_CREDIT_OFF=0 restores the old MacroFactor-credit scale)
WINDOW = 20
SPIKE = 0.05

TODAY = dt.date.fromisoformat(os.environ['AUDIT_TODAY']) if os.environ.get('AUDIT_TODAY') else dt.date.today()   # the device clock
FUTURE = []   # rows dated after today: a typo in the year, left out and reported
TW = {}   # trend weight by day: built from raw weigh-ins and logged food below (native trend), before anything reads it
def tw_at(day):
    for k in range(0, 30):
        x = day - dt.timedelta(days=k)
        if x in TW: return TW[x]
    return None

# e1RM + heaviest
def series(tab):
    h, rs = rows(tab); out = {}
    for short, name in CORE.items():
        col = next((i for i, c in enumerate(h) if c and c.startswith(name + ' (')), None)
        if col is None: continue
        out[short] = {todate(r[0]): float(r[col]) for r in rs if r[0] and col < len(r) and r[col] not in (None, '')}
    return out
RAW1 = series('Exercises - 1-RM'); HW = series('Exercises - Heaviest Weight')
BW_LIFTS = ['Squat', 'RDL']

# --- per-set workout log (second export). Gives real session dates, working-set counts and top-set reps.
SETLOG = sys.argv[3] if len(sys.argv) > 3 else None
NSET = {}; RATED = {}; TOPREPS = {}; REAL = {k: set() for k in CORE}; HARD = {}; HARDK = {}
ACCS = {}; TOPRIR = {}; WSETS = {}; LOGDATES = set(); _top = {}   # _top stays empty without a set log
ACC = {'Ab wheel': ('Ab Wheel Rollout', 'reps')}   # lateral raises moved into the score (EXTRA)
ACC_EX = {v[0] for v in ACC.values()}
NAMEDAYS = {}; NAMEHARD = {}; NSETW = {}   # NSETW: working sets per (lift, date, workout name)
ODDSETS = []   # Dec 13: (date, lift, weight, reps) left out as no one lifts them; same rule as adapters/names.odd_set and MoveCount.oddSet
def _odd(name, w, reps):
    w = w or 0; reps = reps or 0
    return (0 < w < 15 and reps > 100) or w > (3000 if re.search(r'leg press|sled', str(name or ''), re.I) else 1500)
EACHK = set()   # (lift, date) sessions the log itself marks as one side at a time ((L)/(R) set types): the weight shown is per side
if SETLOG:
    _sw = openpyxl.load_workbook(SETLOG, read_only=True, data_only=True); _ws = _sw[_sw.sheetnames[0]]
    _hd = None
    for _r in _ws.iter_rows(values_only=True):
        if _hd is None: _hd = list(_r); continue
        _r = list(_r) + [None] * 12
        if not isinstance(_r[0], (dt.datetime, dt.date)): continue
        _d = todate(_r[0])
        if _d > TODAY + dt.timedelta(days=1): FUTURE.append((_d.isoformat(), _r[3])); continue
        _ty = str(_r[5] or '')
        if _r[3] and 'Warm' not in _ty and ((_r[7] or 0) > 0 or (_r[10] or 0) >= 400 or (_r[9] or 0) >= 600):   # audit: a workout day needs a rep-based set or 10+ min / 400+ yd of cardio
            LOGDATES.add(_d)
            NAMEDAYS.setdefault(_r[3], set()).add(_d)
            _rr = _r[8]
            if (_r[7] or 0) >= 1 and _rr is not None and _rr <= 3: NAMEHARD[(_r[3], _d)] = NAMEHARD.get((_r[3], _d), 0) + (0.5 if '(L)' in _ty or '(R)' in _ty else 1)   # hard sets on every exercise, scored or not
            if _r[3] in ACC_EX: ACCS.setdefault((_r[3], _d), []).append((_r[6] or 0, _r[7] or 0, _r[8]))
        for k, n in CORE.items():
            if _r[3] != n: continue
            REAL[k].add(_d)
            typ = str(_r[5] or ''); reps = _r[7] or 0; rir = _r[8]; wt = _r[6] or 0
            if 'Warm' in typ or reps < 2: continue                          # warm-ups, singles
            if _odd(n, wt, reps): ODDSETS.append((_d.isoformat(), n, wt, reps)); continue   # Dec 13: a set no one lifts (2,347 lb, or 6 lb x 182 with weight and reps swapped) is never a strength reading
            if not wt or wt<0: continue                                             # an unloaded set (bodyweight pull-up, weight left blank) has no load to estimate from, on any lift
            blank = rir is None
            if blank: rir = 0                                                 # blank reps-in-reserve: a working set with no extra credit (cautious, never overstates), but never a hard set
            drop = 'Drop' in typ                                              # Nov 30: a drop set counts as a set (sets, hard sets) but never as a strength reading: it is done tired, straight after the set before it
            if not drop: TOPRIR[(k, _d)] = rir if (k, _d) not in TOPRIR else min(TOPRIR[(k, _d)], rir)
            if not drop: WSETS.setdefault((k, _d), []).append((wt, int(reps) if float(reps).is_integer() else float(reps), float(rir)))   # Nov 22 audit (MATH-11): a left/right average (7.5) keeps its half rep, as the logger's estimate does
            if '(L)' in typ or '(R)' in typ: EACHK.add((k, _d))
            NSET[(k, _d)] = NSET.get((k, _d), 0) + (0.5 if '(L)' in typ or '(R)' in typ else 1)
            NSETW[(k, _d, _r[2])] = NSETW.get((k, _d, _r[2]), 0) + (0.5 if '(L)' in typ or '(R)' in typ else 1)
            if not blank: RATED[(k, _d)] = RATED.get((k, _d), 0) + (0.5 if '(L)' in typ or '(R)' in typ else 1)
            if not blank and rir <= 3: HARD[_d] = HARD.get(_d, 0) + (0.5 if '(L)' in typ or '(R)' in typ else 1)   # hard set: 0-3 RIR on a core lift
            if not blank and rir <= 3: HARDK[(k, _d)] = HARDK.get((k, _d), 0) + (0.5 if '(L)' in typ or '(R)' in typ else 1)
            cur = _top.get((k, _d))
            if not drop and (cur is None or wt > cur[0] or (wt == cur[0] and reps > cur[1])): _top[(k, _d)] = (wt, reps)
# Dec 8: trend weight comes before the set log is read to the end, so weighted pull-ups, chin-ups and dips (classifier bw_load) can be scored
# at bodyweight + added load. The block below is unchanged; it only moved up from after the set log.
# calories
h, rs = rows('Calories & Macros')
CAL = {todate(r[0]): (float(r[1] or 0), float(r[4] or 0)) for r in rs if r[0]}
# partial logging: the export's own flags, plus its rule (a day under 50% of the surrounding week's logged days is partial).
# 'Logged Days' (written by the app from the Fuel tab) is Fuel's own verdict for each day it holds; it wins on those days, so both tabs count the same days.
PL={}
if 'Partial Logging' in wb.sheetnames:
    for r in list(wb['Partial Logging'].iter_rows(values_only=True))[1:]:
        if r and r[0] and len(r)>1 and r[1]=='Yes': PL[todate(r[0])]=True
LOGD={}
if 'Logged Days' in wb.sheetnames:
    for r in list(wb['Logged Days'].iter_rows(values_only=True))[1:]:
        if r and r[0] and len(r)>1: LOGD[todate(r[0])]=(r[1]=='Yes')
def is_logged(d):
    if d in LOGD: return LOGD[d] and CAL.get(d,(0,0))[0]>0
    k=CAL.get(d,(0,0))[0]
    if k<=0 or PL.get(d): return False
    nb=[CAL[x][0] for x in (d+dt.timedelta(days=i) for i in range(-3,4)) if x!=d and CAL.get(x,(0,0))[0]>0 and not PL.get(x)]
    return (not nb) or k>=0.5*st.median(nb)
FUEL_TD=dict(LB=3500.0, QE=100.0, QM_LOG=(100/3500)**2, QM_GAP=(600/3500)**2, E0=2500.0, E0_SD=600.0, MIN_LOGGED=14, MIN_WEIGHINS=3)
def fuel_model(kc, weights, to=None):
    """Mirror of site/food.js model(): two-state Kalman filter (true weight, expenditure), day by day. kc {date: kcal} on fully logged days, weights {date: lb}. Returns {date: (kcal, sd, true weight)}."""
    T=FUEL_TD; wd=sorted(d for d,w in weights.items() if w is not None)
    if not wd: return {}
    ds=sorted(weights); df=[abs(weights[b]-weights[a]) for a,b in zip(ds,ds[1:]) if (b-a).days==1]
    if len(df)<10: sn=1.3
    else: df.sort(); sn=min(2.5,max(0.6,df[len(df)>>1]*1.4826/math.sqrt(2)))
    R=sn*sn; first=sorted(kc)[:14]
    M=weights[wd[0]]; E=sum(kc[d] for d in first)/len(first) if len(first)>=7 else T['E0']; P00,P01,P11=R,0.0,T['E0_SD']**2
    out={}; end=to if to and to>wd[-1] else wd[-1]; d=wd[0]
    while d<=end:
        if d!=wd[0]:
            I=kc.get(d); a=0.0 if I is None else -1/T['LB']
            if I is not None: M+=(I-E)/T['LB']
            P00,P01,P11=P00+2*a*P01+a*a*P11+(T['QM_GAP'] if I is None else T['QM_LOG']), P01+a*P11, P11+T['QE']
        w=weights.get(d)
        if w is not None and d!=wd[0]:
            y=w-M; S=P00+R; k0=P00/S; k1=P01/S; M+=k0*y; E+=k1*y
            P00,P01,P11=(1-k0)*P00,(1-k0)*P01,P11-k1*P01
        out[d]=(E,math.sqrt(max(0.0,P11)),M); d+=dt.timedelta(days=1)
    return out
# Nov 26 (owner: "all of our data should be native, not someone else's"): trend weight is the Fuel tab's own, the true-weight state of its filter
# (site/food.js model().w, mirrored in fuel_model above) on raw scale weigh-ins and fully logged days, for every source. A MacroFactor import gives
# weigh-ins and food only; its Weight Trend sheet is not read. Before, an import used MacroFactor's trend and everyone else a 0.1 EMA, while the Fuel tab showed the filter.
def _swt():
    try: h_, rs_ = rows('Scale Weight')
    except Exception: return {}
    k_ = 2.20462262 if 'kg' in str((h_ or [None, None])[1] or '').lower() else 1.0   # a kg export: pounds inside the engine, as Fuel's import does
    return {todate(r[0]): float(r[1]) * k_ for r in rs_ if r and r[0] and isinstance(r[1], (int, float)) and r[1] > 0 and todate(r[0]) <= TODAY + dt.timedelta(days=1)}
SWT = _swt()
_KCL = {x: CAL[x][0] for x in CAL if is_logged(x)}
_hs, _rs = rows('Exercises - Total Sets')
_TWEND = max([todate(r[0]) for r in _rs if r[0] and todate(r[0]) <= TODAY + dt.timedelta(days=1)] + sorted(LOGDATES)[-1:] + sorted(SWT)[-1:])
_FM = fuel_model(_KCL, SWT, _TWEND)
TW = {x: round(v[2], 2) for x, v in _FM.items()}
# Nov 30 (owner: phases came back wrong after a restore): phases follow the scale. The same filter run on weigh-ins alone (no food), so a stretch of
# sparse weigh-ins and high logged days no longer reads as a surplus the scale never showed (owner's Aug to Oct 2026 maintenance read as a surplus from Aug 21).
# Backtest on the owner's year: phases within about a week of the ones he knows (cuts Apr 20 to Aug 30 2025 and Mar 13 to Jun 12 2026, surplus from Oct 3),
# where the food-driven trend gave ten phases with three that never happened; Index 118.05 and pace 1.17 unchanged. Fuel's trend and expenditure are untouched.
TWP = ({x: round(v[2], 2) for x, v in fuel_model({}, SWT, _TWEND).items()} if SWT else {}) or TW
# Dec 8 (IDEAS Dec 6): a pull-up, chin-up or dip moves the whole body, so its load is the lifter's own trend weight on that day (TW, the Fuel
# filter on their weigh-ins, never an imported trend; before the first weigh-in, the first trend value) plus the added weight logged. A lifter who
# never weighs in still has one weigh-in, the setup weight (app_flow.run always sends the plan's), held flat back to the first session, so these sets
# read at that weight; the engine does not run with no weigh-in at all. A set with no added weight stays out as before (blank = not logged).
BWL = {_k for _k, _p in CLS.items() if _p.get('bw_load') and _k in CORE}
_TWD = sorted(TW)
def bw_near(day):
    """the lifter's trend weight on `day`: the latest within 30 days before it, else the first one after it; None with no weigh-in"""
    w = tw_at(day)
    if w is not None or not _TWD: return w
    nx = next((x for x in _TWD if x > day), None)
    return TW[nx] if nx else TW[_TWD[-1]]
BWADD = {}   # (lift, day) -> the trend weight added to that session's sets, so pages can show the plate as logged
for _key in [x for x in WSETS if x[0] in BWL and TW]:   # TW is never empty in the app; without it the engine stops below (max(TW)), as before
    _b = bw_near(_key[1]); BWADD[_key] = _b
    WSETS[_key] = [(round(_b + w, 2), r, i) for w, r, i in WSETS[_key]]
    if _key in _top: _top[_key] = (round(_b + _top[_key][0], 2), _top[_key][1])
if SETLOG:
    # Dumbbell lifts: the log sometimes holds one dumbbell's weight and sometimes both. Strength never doubles or halves between
    # sessions, so a ~2x step between consecutive sessions is a unit switch: rescale everything to match your most recent entries.
    # Nov 22 audit (ASM-03): weight alone is not enough. (1) The two top weights must differ by more than 10 lb: at light dumbbells one rack step is ~2x
    # (5 -> 10 lb), which is progress, not a unit change. (2) A switch that lasts one session (or is the latest, so unconfirmed) is taken as a unit
    # change only when its reps match a neighbour's (within 2): a hotel day of 35s x 15 between 70s x 8 is a real light session, never doubled into a best.
    UNIT_FIX = {}; UNIT_STEP = 10; UNIT_REPS = 2
    for k, n in CORE.items():
        if 'Dumbbell' not in n: continue
        ds = sorted({d for (kk, d) in WSETS if kk == k})
        if len(ds) < 2: continue
        tops = [max(w for w, r, i in WSETS[(k, d)]) for d in ds]; f = [1.0] * len(ds)
        treps = [max(r for w, r, i in WSETS[(k, d)] if w == t) for d, t in zip(ds, tops)]
        cand = {i for i in range(len(ds) - 1) if tops[i] and (1.6 <= tops[i + 1] / tops[i] <= 2.4 or 0.42 <= tops[i + 1] / tops[i] <= 0.63) and abs(tops[i + 1] - tops[i]) > UNIT_STEP}
        for j in range(len(ds)):   # a one-session unit run: keep it only if its reps match a neighbour across the switch
            lft = j > 0 and (j - 1) in cand; rgt = j < len(ds) - 1 and j in cand
            if not (lft or rgt) or (j > 0 and not lft) or (j < len(ds) - 1 and not rgt): continue
            nb = ([treps[j - 1]] if lft else []) + ([treps[j + 1]] if rgt else [])
            if not any(abs(treps[j] - x) <= UNIT_REPS for x in nb): cand -= {j - 1, j}
        for i in range(len(ds) - 2, -1, -1):
            r = tops[i + 1] / tops[i] if tops[i] else 1
            f[i] = f[i + 1] * ((2 if r >= 1.6 else 0.5) if i in cand else 1)
        for d, fi in zip(ds, f):
            if fi != 1:
                WSETS[(k, d)] = [(w * fi, r, i) for w, r, i in WSETS[(k, d)]]
                if (k, d) in _top: _top[(k, d)] = (_top[(k, d)][0] * fi, _top[(k, d)][1])
                UNIT_FIX.setdefault(k, []).append(d.isoformat())
    # Nov 22 audit (CONS-02, Gemini/ChatGPT REAL vs REALG; owner: a session is date + workout name): a lift's sessions for joining, quarter membership and
    # auto-resume are its workouts with 2+ working sets, the way the unlock gate counts them, so two workouts in a day are two sessions everywhere
    _GATE = {_k: [d_ for (k_, d_, w_), n_ in NSETW.items() if k_ == _k and n_ >= 2] for _k in REAL}   # audit #38: only days with 2+ working sets (MIN_SETS, as the estimate uses) count toward the 8-session gate; measured before exclusions
    # Sessions you've said don't reflect real strength (form broke down) are left out of the score; the dates still show as trained.
    EXCLUDE = dict(PP.EXCLUDE) if PP else {}
    for _k, (_a, _b, _why) in EXCLUDE.items():
        for _key in [key for key in WSETS if key[0] == _k and _a <= key[1] <= _b]:
            WSETS.pop(_key, None); NSET.pop(_key, None); _top.pop(_key, None); HARDK.pop(_key, None)
    # Nov 22 audit (MATH-01): an easy session is not a strength test. When every working set of a lift's session was rated 4+ reps from failure
    # (a deload: lighter, far from failure) while at least half of that lift's rated sets in the 4 weeks before were within 3, the estimate cannot
    # see the reps left in reserve (credit stops at 2), so the session read as a 6 to 12% loss and then as a record on the way back. It is left out
    # of the score like a session you excluded; its date still counts as trained.
    EASY = set()
    for (_k, _d), _n in list(NSET.items()):
        if (_k, _d) not in WSETS or RATED.get((_k, _d), 0) < _n or HARDK.get((_k, _d), 0) > 0: continue
        _pr = [(HARDK.get(key, 0), RATED.get(key, 0)) for key in NSET if key[0] == _k and _d - dt.timedelta(days=28) <= key[1] < _d]
        if sum(r_ for _, r_ in _pr) and sum(h_ for h_, _ in _pr) >= 0.5 * sum(r_ for _, r_ in _pr): EASY.add((_k, _d))
    for _key in EASY: WSETS.pop(_key, None); NSET.pop(_key, None); _top.pop(_key, None)
    TOPREPS = {key: v[1] for key, v in _top.items()}
REAL = {k: sorted(v) for k, v in REAL.items()}
REALG = {k: sorted(v) for k, v in _GATE.items()} if SETLOG else REAL   # gate sessions: one date per qualifying workout (a date repeats when you trained the lift twice that day)

for _k in list(EXTRA):
    if _k in CORE and len(REALG[_k]) < EXTRA_MIN_SESSIONS: del CORE[_k]; PENDING_LIFTS = globals().get('PENDING_LIFTS', []) + [(_k, len(REALG[_k]))]
# --- realign: the export files each session's e1RM under the NEXT session's date for that exercise.
SETUP_EVENTS = {}
if PP: PP.setup_events_pre(SETUP_EVENTS, dt)
for _k in EXTRA:
    if _k in CORE and REAL.get(_k): SETUP_EVENTS[_k] = (REAL[_k][0], 'new lift: learning curve')
if PP: PP.setup_events_post(SETUP_EVENTS, CORE, REAL, SETLOG, dt)
SETUP_CANDIDATES = []   # abrupt steps of 20% or more in a lift's own estimate: suggestions only, nothing changes until the lifter confirms
if SETLOG:
    import setup_detect as _sd
    for _k in CORE:
        if (_k in SETUP_EVENTS and not str(SETUP_EVENTS[_k][1]).startswith('new lift')) or _k in UNIT_FIX: continue   # already flagged (the lifter's profile, a new lift) or already unit-corrected by the engine: no need to ask
        _ds = sorted({d for (kk, d) in WSETS if kk == _k})
        _ser = {d: max(w * (1 + r / 30) for w, r, i in WSETS[(_k, d)]) for d in _ds}
        _r = _sd.detect(_ser) if len(_ds) >= 12 else None
        if _r and ((_r[0] - _ds[0]).days < 28 or (_r[1] > 1 and _ds.index(_r[0]) < 8)): _r = None   # a step UP inside the learning-curve window is the new-lift ramp, not a setup change; a step DOWN is never a ramp   # a step in a lift's first four weeks is the learning curve, not a setup change
        if _r: SETUP_CANDIDATES.append(dict(lift=_k, name=CORE[_k], date=_r[0].isoformat(), step=round(_r[1], 2), sessions=len(_ds), at=_ds.index(_r[0]) - max(0, len(_ds) - 60), gap=((_ds[_ds.index(_r[0])]-_ds[_ds.index(_r[0])-1]).days if _ds.index(_r[0])>0 else 0), pts=[round(_ser[d]) for d in _ds[-60:]]))
# Dec 11 (owner: "what if I'm mid-exercise and I want to change my form? How do I make note of that so it doesn't negatively impact my strength number?"):
# a lift can hold several confirmed setup changes (an answered step from the review sheet, and any the lifter flags in the logger, sent by the name as logged).
# SETUP_DATES keeps every date, oldest first; SETUP_EVENTS keeps the latest (what the notes and the still-settling checks read). Before, a second one for a
# lift replaced the first, whose step was then counted as strength again. With one change per lift every reading is the same as before.
SETUP_DATES = {_k: [_v[0]] for _k, _v in SETUP_EVENTS.items()}; _cf = {}
for _c_ in json.loads(os.environ.get('SETUP_CONFIRMED', '[]')):   # the lifter said "my setup changed" for this lift on this date
    _l = _c_.get('lift') or next((_k for _k, _v in CORE.items() if _v == _c_.get('name')), None)
    if _l in CORE: _cf.setdefault(_l, set()).add(dt.date.fromisoformat(_c_['date']))
for _l, _ds in _cf.items(): SETUP_DATES[_l] = sorted(_ds); SETUP_EVENTS[_l] = (SETUP_DATES[_l][-1], 'setup changed (confirmed)')
SETTLE = 3            # sessions after a setup change that don't count
REBUILD_MAX = 6       # after a 3+ week break: getting back to the old level doesn't count; if still below after 6 sessions the loss is accepted
LEARN = {'Squat': 4, 'RDL': 4}
for _k, _p in CLS.items():
    if _p['learn'] != 3: LEARN[_k] = _p['learn']
LEARN = LEARN   # a new lift's learning curve: squat-type lifts take longer to stabilize (Nascimento 2017: squat >=3, bench/curl ~2; Motriz 2011: squat 4 sessions in men)
MIN_SETS = 2; REP_BAND = 2; HOLD_SIGMA = float(os.environ.get("BT_HOLD", "inf")); STALE_DAYS = 21; STALL_DAYS = 21; STALL_GAIN = 1.0   # Nov 6: jump hold off (backtest on the owner's history: steadier Index, no downward bias); a drop next session simply counts
E1SYS = {}            # lift -> {session date: system e1RM}   (what the session was)
AVAIL = {}            # lift -> {availability date: session date}
for k in CORE:
    sess = REAL[k] if SETLOG else sorted(RAW1.get(k, {}))
    E1SYS[k] = {}; AVAIL[k] = {}
    for d, v in sorted(RAW1.get(k, {}).items()):
        prev = [x for x in sess if x < d] if SETLOG else [x for x in sorted(RAW1[k]) if x < d]
        if not prev: continue
        src = prev[-1]
        if SETLOG and NSET.get((k, src), 0) < MIN_SETS: continue
        E1SYS[k][src] = v; AVAIL[k][d] = src
# --- The Build's own estimator (default). Rep-range neutral: best set per session, Epley on (reps + RIR) with the total capped at EFF_CAP,
# then an exponential average across sessions. MacroFactor's value is kept (E1MF) as a cross-check. ESTIMATOR=mf restores the old behavior.
ESTIMATOR = os.environ.get('ESTIMATOR', 'own'); EFF_CAP = 10; EW_A = 0.4; TYPO_X = 1.6; SUSPECT = []
def EFFN(n): return n if n<=EFF_CAP else EFF_CAP+0.5*(min(n,16)-EFF_CAP)   # Nov 4: reps past 10 earn half credit (up to 16), so a 12-rep set counts above a 10-rep one without trusting the equation at full weight. Backtest: noise down about 10%, Index 119.47 to 119.71  # 10 = published validity limit for rep-based 1RM equations (Reynolds 2006; Mayhew 2008)
E1MF = {k: dict(v) for k, v in E1SYS.items()}
RAWBEST = {}          # lift -> {session date: unsmoothed best-set estimate}, used for new bests
if ESTIMATOR == 'own' and SETLOG:
    REP_BAND = 99          # the cap handles rep range; no rebase needed
    for k in CORE:
        E1SYS[k] = {}; AVAIL[k] = {}; ew = None; sds = SETUP_DATES.get(k, [])
        jd = REALG[k][EXTRA_MIN_SESSIONS - 1] if len(REALG[k]) >= EXTRA_MIN_SESSIONS else None; seeded = False   # the smoothing restarts at the 8th session so learning-curve gains can't drift into the score afterwards
        _q = [s_ for s_ in REAL[k] if NSET.get((k, s_), 0) >= MIN_SETS and WSETS.get((k, s_))]
        _e = lambda s_: sorted(((w + BW_CREDIT.get(k, 0) * (tw_at(s_) or 195)) * (1 + EFFN(max(0, r + min(max(i, 0), 2))) / 30) for w, r, i in WSETS[(k, s_)] if w > 0), reverse=True)
        for _j, src in enumerate(_q):
            ss = WSETS.get((k, src)); cand = _e(src)
            if not cand: continue
            raw = cand[0]; _pb = max(RAWBEST.get(k, {}).values(), default=None)
            if _pb and len(RAWBEST[k]) >= 3 and raw > TYPO_X * _pb:   # audit: a set far past every earlier best is a typo until the next session backs it up
                _nx = _e(_q[_j + 1])[0] if _j + 1 < len(_q) and _e(_q[_j + 1]) else None
                if _nx is None or _nx < 0.8 * raw:
                    SUSPECT.append(dict(lift=k, date=src.isoformat(), e1rm=round(raw, 1), prior_best=round(_pb, 1)))
                    raw = next((c for c in cand[1:] if c <= TYPO_X * _pb), None)
                    if raw is None: continue
            if any(src >= sd and not any(x >= sd for x in E1SYS[k]) for sd in sds): ew = None   # the first session on or after each setup change restarts the smoothing
            if jd and not seeded and src >= jd: ew = None; seeded = True
            ew = raw if ew is None else EW_A * raw + (1 - EW_A) * ew
            E1SYS[k][src] = ew; AVAIL[k][src] = src; RAWBEST.setdefault(k, {})[src] = raw
# external-load view for display and tier ranking (matches the app's History screen)
MISSING_LIFTS = sorted(k for k in CORE if not E1SYS.get(k))   # programmed but no usable sessions in the export: left out and reported, never guessed
for _k in MISSING_LIFTS:
    del CORE[_k]; E1SYS.pop(_k, None); AVAIL.pop(_k, None)
if MISSING_LIFTS: print('WARNING: no usable sessions for', ', '.join(MISSING_LIFTS), '- left out of the score')
E1 = {k: {d: v - BW_CREDIT.get(k, 0) * (tw_at(d) or 195) for d, v in ser.items()} for k, ser in E1SYS.items()}
FLAGS = []
# sessions
h, rs = rows('Exercises - Total Sets')
SESS = sorted({todate(r[0]) for r in rs if r[0] and todate(r[0]) <= TODAY + dt.timedelta(days=1) and any(v not in (None, '', 0) for v in r[1:])} | LOGDATES)   # the set log is newer than the granular export, so its dates count too


def val_at(ser, day):
    v = None
    for d in sorted(ser):
        if d <= day: v = ser[d]
        else: break
    return v


def window_stats(end, days=WINDOW):
    start = end - dt.timedelta(days=days); days = max(days, 1); wk = days / 7; per = {}   # Nov 22 audit (CONS-02): a log on a single date has a zero-day window
    for k, ser in E1.items():
        if not any(start < d <= end for d in ser): continue
        a, b = val_at(ser, start), val_at(ser, end)
        if a and b: per[k] = (b / a - 1) * 100 / wk
    n = sum(1 for s in SESS if start < s <= end)
    gaps, prev = [], start
    for s in [s for s in SESS if start < s <= end] + [end]:
        gaps.append((s - prev).days); prev = s
    logged = [CAL[d] for d in CAL if start < d <= end and is_logged(d)]
    t0, t1 = tw_at(start), tw_at(end)
    return dict(
        end=end.isoformat(),
        rsi=round(st.median(per.values()), 2) if len(per) >= 4 else None,
        rsi_mean=round(st.mean(per.values()), 2) if len(per) >= 4 else None,
        nlifts=len(per), per_lift={k: round(v, 2) for k, v in per.items()},
        sess_wk=round(n / wk, 2), max_gap=max(gaps),
        tw_pct_wk=round((t1 / t0 - 1) * 100 / wk, 2) if t0 and t1 else None,
        tw=t1, logged_pct=round(len(logged) / days * 100),
        kcal=round(st.mean(c[0] for c in logged)) if logged else None,
        protein=round(st.mean(c[1] for c in logged)) if logged else None)

last_day = max(max(SESS), max(TW))
first = min(dt.date(2026, 2, 15), last_day)   # never start after the data ends
daily = []
d = first
while d <= last_day:
    daily.append(window_stats(d)); d += dt.timedelta(days=1)

def phase(a, b):
    a, b = dt.date.fromisoformat(a), dt.date.fromisoformat(b)
    days = (b - a).days; s = window_stats(b, days)
    vals = [x['rsi'] for x in daily if a + dt.timedelta(days=WINDOW) <= dt.date.fromisoformat(x['end']) <= b and x['rsi'] is not None]
    s['rsi_rolling_avg'] = round(st.mean(vals), 2) if vals else None
    return s

by_end = {x['end']: x for x in daily}
now = daily[-1]

# per-lift latest vs 20d ago in lb
lifts = []
for k, ser in E1.items():
    end = dt.date.fromisoformat(now['end']); start = end - dt.timedelta(days=WINDOW)
    a, b = val_at(ser, start), val_at(ser, end)
    last = max(ser) if ser else None
    lifts.append(dict(lift=k, start=round(a, 1) if a else None, latest=round(b, 1) if b else None,
                      last_session=last.isoformat() if last else None,
                      pct20=round((b / a - 1) * 100, 1) if a and b else None))


ns = globals()
D=dt.timedelta; P=dt.date.fromisoformat
def td(x): return x.date() if isinstance(x,dt.datetime) else x
KCAL={td(r[0]):float(r[1] or 0) for r in list(wb['Calories & Macros'].iter_rows(values_only=True))[1:] if r[0]}
END=max(max(SESS), max(TW))
# Nov 26: expenditure is Fuel's own filter (site/food.js model, mirrored here; tests/fuel_model_parity_test.js holds them together), not MacroFactor's Expenditure sheet.
# MacroFactor's sheet ran low on the owner's year (tools/backtest_expenditure.js: it over-predicts 4-week weight change by 1.95 lb, Fuel's filter by 0.59),
# users without an import had no expenditure at all, and the Fuel tab already shows the filter's number, so the two tabs disagreed. Same inputs as the Fuel tab: fully logged
# days and scale weigh-ins; shown from the 14th logged day, as Fuel does. The Expenditure sheet is not read at all (the bulk water test moved to EF too, see _bulk).
_FWARM=sorted(_KCL)[FUEL_TD['MIN_LOGGED']-1] if len(_KCL)>=FUEL_TD['MIN_LOGGED'] else None
_FME=(_FM if END<=_TWEND else fuel_model(_KCL,SWT,END)) if _FWARM and len(SWT)>=FUEL_TD['MIN_WEIGHINS'] and (max(SWT)-min(SWT)).days>=7 else {}
EF={x:v[0] for x,v in _FME.items() if x>=_FWARM}   # Fuel's expenditure by day: what every surplus below is measured against
def _dsum(tab):
    out={}
    for r in list(wb[tab].iter_rows(values_only=True))[1:]:
        if r[0]: out[td(r[0])]=sum(float(v) for v in r[1:] if isinstance(v,(int,float)))
    return out
SETSD=_dsum('Exercises - Total Sets'); VOLD=_dsum('Exercises - Total Volume')
def work(s,e):
    sets=sum(v for d,v in SETSD.items() if s<d<=e); vol=sum(v for d,v in VOLD.items() if s<d<=e)
    n=sum(1 for d in SESS if s<d<=e); return sets,vol,n
def _joined(k,d): return bool(JOIN.get(k)) and d>JOIN[k]   # Nov 22 audit (ChatGPT): a lift with no join date is not in the score (it used to pass every 'not before its join' test)
def hard(s,e): return sum(v for (k,d),v in HARDK.items() if k in CORE and s<d<=e and _joined(k,d)) if SETLOG else work(s,e)[0]   # audit #18: a lift's hard sets count from its join date, like its gains   # only lifts in the score (pending lifts excluded)
EFF_MIN_WK=3    # only guards against dividing by almost nothing
EFF_LIGHT_WK=10 # under 10 hard sets a week is a light stretch: shown, and marked
def eff(g,sets,n,days=42):
    return (round(g/(sets/10),3) if sets and sets/(days/7)>=EFF_MIN_WK else None, round(g/n,3) if n else None)
BASE=min(min(E1SYS[k]) for k in CORE if E1SYS[k])   # the Index starts at your first logged session (was hard-coded Mar 1)
# --- Strength Level v3: pattern-balanced, chain-linked, RIR-adjusted MacroFactor e1RM (system load), BASE=100
PATTERN={'Squat':'Squat','Leg ext':'Squat','RDL':'Hinge','Ham curl':'Hinge','Incline':'Push','Chest press':'Push',
         'Row':'Pull','Lat pulldown':'Pull','Rear delt':'Pull','Hammer curl':'Pull'}
CREDIT={'Squat':2.6,'Leg ext':1.0,'RDL':2.0,'Ham curl':1.4,'Incline':2.5,'Chest press':2.3,'Row':2.6,'Lat pulldown':2.3,'Rear delt':1.5,'Hammer curl':1.8}
PATTERN.update({'Face pull':'Pull','Shrug':'Pull','Straight-arm':'Pull','Crossover':'Push','Lateral raise (cable)':'Push','Lateral raise (DB)':'Push','Ab wheel':'Squat'})
CREDIT.update({'Face pull':2.2,'Shrug':1.5,'Straight-arm':1.3,'Crossover':1.6,'Lateral raise (cable)':1.9,'Lateral raise (DB)':1.9,'Ab wheel':1.3})   # muscle credits from the project's weight table (shrug, straight-arm: estimated)
PATTERN.update({'Walking lunge':'Squat', 'Ham curl (lying)':'Hinge', 'Lateral raise (machine)':'Push', 'Lateral raise (dual cable)':'Push', 'Triceps pushdown':'Push', 'Incline (machine)':'Push', 'Bayesian curl':'Pull', 'Pec deck':'Push', 'EZ curl':'Pull', 'Preacher curl':'Pull', 'Wrist curl':'Pull', 'Reverse curl':'Pull', 'Shoulder press':'Push', 'Cheat row':'Pull', 'Back extension':'Hinge', 'Calf raise':'Squat'})
CREDIT.update({'Walking lunge':2.3, 'Ham curl (lying)':1, 'Lateral raise (machine)':1.9, 'Lateral raise (dual cable)':1.9, 'Triceps pushdown':1, 'Incline (machine)':2.5, 'Bayesian curl':1.3, 'Pec deck':1.5, 'EZ curl':1.4, 'Preacher curl':1, 'Wrist curl':1, 'Reverse curl':1.5, 'Shoulder press':1.9, 'Cheat row':3.0, 'Back extension':2.1, 'Calf raise':1})   # credit = sum of each lift's muscle coefficients below
for _k, _p in CLS.items(): PATTERN[_k] = _p['movement']; CREDIT[_k] = _p['credit']
# One table for everything: each lift's muscles on a three-level scale (1 primary, 0.5 secondary; half credit for indirect work
# is the counting that best fits strength and growth outcomes, Pelland et al. 2026). A lift's weight inside its pattern = the sum.
import classifier as _clp
MUSCLE_TABLE = {v['key']: dict(v['muscles']) for v in _clp.LIB.values()}
for _k, _p in CLS.items(): MUSCLE_TABLE.setdefault(_k, dict(_p['muscles']))
for _k in list(CREDIT):
    if _k in MUSCLE_TABLE: CREDIT[_k] = round(sum(MUSCLE_TABLE[_k].values()), 2)
PATS=['Squat','Hinge','Push','Pull']
def _sigma(k,upto=None):
    ser=E1SYS[k] if upto is None else {x:v for x,v in E1SYS[k].items() if x<=upto}; ds=sorted(x for x in ser if x>=BASE-D(days=60))[LEARN.get(k,SETTLE):]; r=[]
    segs=[ds]
    if k in SETUP_EVENTS:      # measure noise on both sides of a setup change, never across it, and skip the settle sessions after it
        _cs=SETUP_DATES[k]; _all=sorted(ser); segs=[[x for x in ds if x<_cs[0]]]
        for _i,_c in enumerate(_cs):   # one stretch per setup, ending at the next change
            _post=[x for x in _all if x>=_c and (_i+1==len(_cs) or x<_cs[_i+1])][SETTLE+1:]
            segs.append([x for x in ds if x in _post])
    for sg in segs:
        for i in range(1,len(sg)-1):
            r.append(math.log(ser[sg[i]])-(math.log(ser[sg[i-1]])+math.log(ser[sg[i+1]]))/2)
    if len(r)<4: return None, len(r)
    m_=st.median(r); return 1.4826*st.median([abs(x-m_) for x in r])/math.sqrt(1.5), len(r)   # robust (MAD): an odd session, a gap or a weight swap can't inflate a lift's noise
NOISE_FLOOR = math.log(1.005)/(math.sqrt(2)*1.75)   # guard 1: a lift's 6-week band never narrower than about +-1.2% after calibration, so repeated identical sessions can't make every change look real
NOISE_PRIOR_N = 8                                   # guard 2: a lift with little history leans on your typical noise across lifts, worth 8 sessions
def _blend(v,n,prior):
    if v is None: return max(prior,NOISE_FLOOR)
    return max(NOISE_FLOOR, math.sqrt((n*v*v+NOISE_PRIOR_N*prior**2)/(n+NOISE_PRIOR_N)))
SHARE={'Squat':.25,'Hinge':.25,'Push':.25,'Pull':.25}   # four movement patterns
LIFT_CAP=0.125   # one lift's most: half a quarter
# Weights are locked per calendar quarter (method v3): each quarter's noise, reliability and weights use only data up to that quarter's end,
# so new sessions can never rewrite a closed quarter. The open quarter settles when it closes.
def _qend(d):
    m=((d.month-1)//3)*3+3; nx=dt.date(d.year+1,1,1) if m==12 else dt.date(d.year,m+1,1); return nx-D(days=1)
def _weights_upto(u):
    _rs=lambda k: REALG[k] if SETLOG else sorted(E1SYS[k])
    mem=[k for k in CORE if len([x for x in _rs(k) if x<=u])>=EXTRA_MIN_SESSIONS]   # in the score this quarter: joined (5 qualifying sessions, the JOIN count) by its end
    sr={k:_sigma(k,u) for k in CORE}
    pool=[v for v,n in sr.values() if v is not None and n>=12] or [v for v,n in sr.values() if v is not None] or [0.01]
    prior=st.median(pool); sig={k:_blend(*sr[k],prior) for k in CORE}
    sref=st.median(sig.values()); rel={k:min(1.0,(sref/max(sig[k],1e-6))**2) for k in CORE}   # a noisier lift counts less (inverse variance, capped at 1)
    pw={k:(SHARE[PATTERN[k]]*CREDIT[k]*rel[k]/sum(CREDIT[x]*rel[x] for x in mem if PATTERN[x]==PATTERN[k]) if k in mem else 0.0) for k in CORE}
    return prior,sig,rel,pw
QW={}; _q=_qend(BASE)
while True:
    QW[_q]=_weights_upto(min(_q,END))
    if _q>=END: break
    _q=_qend(_q+D(days=1))
def _qw(d): return QW[min(_qend(d),max(QW))]
NOISE_PRIOR,SIG,REL,PW=_qw(END)   # the current quarter: used for today's bands and the lift list
# v3: every lift counts only after its 8th session, so newbie gains on a new exercise never enter the score (and a lift joining can't rewrite the past)
JOIN={k:(_r[EXTRA_MIN_SESSIONS-1] if len(_r)>=EXTRA_MIN_SESSIONS else None) for k in CORE for _r in [REALG[k] if SETLOG else sorted(E1SYS[k])]}
# Pause / resume (set on the phone): a paused lift is out of the score, the watch list and the muscle view for the paused dates.
# Sessions logged while paused never count; the first session after a resume starts a comeback (climbing back to the pre-pause level doesn't count).
AUTO_RESUME_DAYS=28   # 3 qualifying sessions inside this many days resume a paused lift on its own
def _load_pauses():
    try: raw=json.load(open('/w/data/pauses.json'))
    except Exception: raw=None
    if raw is None:   # nothing set on the phone yet: the profile's defaults, paused from the day after the last session
        raw={k:[{'since':None,'until':None,'reason':r_}] for k,r_ in (dict(PP.PAUSED) if PP else {}).items()}
    out={}
    for k,iv in raw.items():
        for x in iv:
            rs=REAL.get(k) or sorted(E1SYS.get(k,{}))
            s0=dt.date.fromisoformat(x['since']) if x.get('since') else ((rs[-1]+D(days=1)) if rs else BASE)
            u0=dt.date.fromisoformat(x['until']) if x.get('until') else None
            auto=False
            if u0 is None:   # auto-resume: 3 real sessions (2+ working sets each) within 28 days after the pause began means the lift is back; resume from the first of them so no work is lost
                _ds=[d_ for d_ in (REALG.get(k) or sorted(E1SYS.get(k,{}))) if d_>=s0]
                for _i in range(len(_ds)-2):
                    if (_ds[_i+2]-_ds[_i]).days<=AUTO_RESUME_DAYS: u0=_ds[_i]; auto=True; break
            out.setdefault(k,[]).append(dict(since=s0,until=u0,reason=x.get('reason') or '',auto=auto))
    return out
PAUSES=_load_pauses()
# Dec 20 (owner: a lift taken out of his routines a month before still read "Overdue, fix first"): the exercises in the routines on the lifter's week plan, written by
# the phone to plan_lifts.json under the names the routines hold. With a plan, a lift in none of its routines is out of the current program, not overdue. Without one
# the log decides: already out of the score (21 days) with 4+ workouts across two weeks logged since. Wording and the fix-first list only: the Index, pace and bands never read it.
def _load_plan():
    try: raw=json.load(open('/w/data/plan_lifts.json'))
    except Exception: return None
    if not isinstance(raw,list): return None
    try: from adapters.names import canon as _cn
    except Exception: _cn=lambda x:x
    names=set()
    for n in raw:
        if not isinstance(n,str) or not n.strip(): continue
        names.add(n)
        try: names.add(_cn(n))
        except Exception: pass
    return names if names & (set(CORE.values()) | ACC_EX) else None   # a plan naming nothing the log has scored (all cardio, or a routine not started yet) decides nothing
PLAN_NAMES=_load_plan()
def _dropped(name,last_real,days_off):
    """stopped on purpose while training goes on (see above): True reads as out of the current program instead of overdue"""
    if last_real is None or days_off is None: return False
    if PLAN_NAMES is not None: return name not in PLAN_NAMES
    since=[d_ for d_ in SESS if d_>last_real]
    return days_off>=STALE_DAYS and len(since)>=4 and (since[-1]-since[0]).days>=14
def _paused_at(k,d): return any(x['since']<=d and (x['until'] is None or d<x['until']) for x in PAUSES.get(k,[]))
# Dec 9 (owner: "Run the backtest and ship it if it holds"): a gap is a break only when it is 21+ days AND at least 1.5 times the lift's usual gap
# (median of its last 4 gaps), or 6+ weeks whatever the cadence. A lift trained every 3 weeks is on schedule at 21 days, not back from a break.
# Same test as the logger's gapHold (site/logjs/workout.js). BREAK_REL=0 restores the flat 21-day cliff (backtests).
BREAK_REL = os.environ.get('BREAK_REL', '1') == '1'; BREAK_LONG = 42
def _usual(ds):
    iv=sorted((ds[i]-ds[i-1]).days for i in range(max(1,len(ds)-4),len(ds)))
    return iv[(len(iv)-1)//2] if iv else 0
def _events(k):
    """Decide, per availability date, how a lift's new value is scored."""
    ev=[]; last=None; lreps=None; held=None; setup=SETUP_EVENTS.get(k); pend=list(SETUP_DATES.get(k,[])); settle=0
    learn=0 if (setup and 'learning' in setup[1]) else LEARN.get(k,SETTLE)   # new-lift learning curve: 4 sessions for free-weight lower-body compounds, 3 for the rest
    prev=None; rebuild=None; pz=False; joined=False; _pv=None; _ns=0; _seen=[]
    _pr=PRIORS.get(k)   # Nov 5: the lifter said whether they have trained this lift before (new / away / recent), optionally with an old best (e1RM)
    if _pr and _pr.get('s') in ('away','long','recent'): learn=0   # new = never done it; recent = within the last month; away = 1 to 6 months ago; long = 6+ months ago
    if _pr and _pr.get('s') in ('away','long') and _pr.get('best'): rebuild=[float(_pr['best']),0,(90 if _pr['s']=='away' else 210),None]
    for d in sorted(AVAIL[k]):
        src=AVAIL[k][d]; v=E1SYS[k][src]; reps=TOPREPS.get((k,src))
        if _paused_at(k,src): ev.append((d,'paused',0.0,src,v)); pz=True; prev=src; _seen.append(src); continue
        if pz:   # first session after a resume: a comeback to the pre-pause level
            pz=False; held=None
            if last is not None: rebuild=[last,0,0,None]
        elif prev is not None and last is not None and rebuild is None and any(prev<x['since']<=src and x['until'] is not None and x['until']<=src for x in PAUSES.get(k,[])):
            held=None; rebuild=[last,0,0,None]   # Nov 22 audit (ChatGPT #11): a pause with no session logged inside it is still a pause: the first session after it starts the comeback (it was skipped)
        _gd=(src-prev).days if prev is not None else 0
        gap=prev is not None and _gd>=STALE_DAYS and (not BREAK_REL or _gd>=BREAK_LONG or _gd>=1.5*_usual(_seen)); prev=src; _seen.append(src)
        if learn>0:   # Nov 5: adaptive learning window: at least 2 sessions, then the lift graduates as soon as it moves 5% or less session to session (never more than its fixed length)
            _ns+=1
            if _pv is not None and _ns>=2 and abs(v/_pv-1)<=0.05: learn=0
            else: learn-=1
            _pv=v
            ev.append((d,'settle',0.0,src,v)); continue
        if pend and src>=pend[0]:   # each setup change: settle, then a new base
            while pend and src>=pend[0]: pend.pop(0)
            settle=SETTLE; last=None; held=None
            if 'confirmed' in setup[1] and os.environ.get('SETUP_KEEP_COMEBACK')!='1': rebuild=None   # SETUP_KEEP_COMEBACK=1 restores the old behavior (backtests). Dec 11: a comeback's target was set on the old setup; the new base replaces it (it was kept, so the sessions after the new base were scored against the old level)
        if settle>0:
            settle-=1; ev.append((d,'settle',0.0,src,v)); continue
        if last is not None and not joined and JOIN.get(k) and src>=JOIN[k]:
            joined=True
            if not gap and rebuild is None:   # the lift's 8th session: the smoothing restarts here, so re-anchor on the new value instead of counting the step
                last=v; lreps=reps; held=None; ev.append((d,'rebase',0.0,src,v)); continue
        if last is None:
            last=v; lreps=reps; ev.append((d,'base',0.0,src,v)); continue
        if gap:   # back after a break: the old level is the target
            if rebuild is None: rebuild=[last,0,_gd,src]   # Nov 22 audit (MATH-04): a second gap while a comeback is open keeps its target and its session count (it restarted at every gap, so a lift trained every 3+ weeks could never lose)
            held=None
        if rebuild is not None:
            rebuild[1]+=1; tgt=rebuild[0]
            if rebuild[3] is None: rebuild[3]=src
            # Nov 19 (owner's call, backtested): the comeback ends after 6 sessions back, or as soon as you pass the old level. The Nov 5 rule that also made it
            # last as many weeks as the break did is gone: a calendar wait is not physiology, and it dropped a summer loss into October's 6-week pace (Row)
            # Nov 22 audit (MATH-10): at the 6th session the shortfall counts only if the session itself (its best set, unsmoothed) is still below the old level.
            # When the best set is back but the smoothed value still lags, the comeback stays open until the smoothed value is back too, so a lifter who
            # came straight back is not booked a loss and then the same amount again as progress.
            _rw=RAWBEST.get(k,{}).get(src)
            if v>tgt or (rebuild[1]>=REBUILD_MAX and (_rw is None or _rw<tgt or v>=tgt*(1-1e-3))):    # past the old level (only the part above counts), or the loss is real
                ev.append((d,'count',math.log(v/tgt),src,v)); last=v; lreps=reps; rebuild=None; continue
            RB_TGT[(k,src)]=tgt   # Dec 9: the comeback target, so the session note can say when a session is already level with it (display only)
            ev.append((d,'rebuild',0.0,src,v)); continue
        if reps and lreps and abs(reps-lreps)>REP_BAND:
            last=v; lreps=reps; held=None; ev.append((d,'rebase',0.0,src,v)); continue
        if held is not None:
            hv=held; held=None
            if v>=hv*0.97:
                ev.append((d,'confirm',math.log(v/last),src,v)); last=v; lreps=reps; continue
        chg=math.log(v/last)
        if chg>max(0.04,HOLD_SIGMA*_qw(d)[1][k]*math.sqrt(2)):
            held=v; ev.append((d,'held',0.0,src,v)); continue
        ev.append((d,'count',chg,src,v)); last=v; lreps=reps
    if rebuild is not None and rebuild[3] is not None: RB_OPEN[k]=(rebuild[3], rebuild[1])   # Nov 19: an open comeback, for the card: when it started and how many sessions it has had
    return ev
RB_OPEN={}; RB_TGT={}
EV={k:_events(k) for k in CORE}
# from here on, every per-lift figure (lift list, new bests, rank) uses only sessions the score accepts
E1={k:({e[3]:E1[k][e[3]] for e in EV[k] if e[1] in ('count','confirm','base','rebase','settle','rebuild') and e[3] in E1[k]} or E1[k]) for k in CORE}
H6=42   # the app's strength window: 6 weeks
PAUSED = {k:[x for x in iv if x['until'] is None][-1]['reason'] for k,iv in PAUSES.items() if any(x['until'] is None for x in iv)}   # currently paused: lift -> reason
def _active(k,d):
    if _paused_at(k,d): return False
    rs=[x for x in REAL[k] if x<=d] if SETLOG else [x for x in E1SYS[k] if x<=d]
    return bool(rs) and (d-rs[-1]).days<=STALE_DAYS
def _capped(sh,cap):
    """water-fill: no share above cap; the excess goes to the others in proportion (if every lift is at the cap, the rest stays flat)"""
    sh=dict(sh)
    for _ in range(20):
        over=[k for k,v in sh.items() if v>cap+1e-12]
        if not over: break
        ex=sum(sh[k]-cap for k in over)
        for k in over: sh[k]=cap
        free={k:v for k,v in sh.items() if v<cap-1e-12}
        if not free: break
        fs=sum(free.values())
        for k,v in free.items(): sh[k]=v+ex*v/fs
    return sh
# --- Variant families (Nov 8 audit; CHAIN=1, off by default until the owner approves the rescore). One movement trained with different tools (three lateral raises,
# incline smith vs incline machine, the curls) is ONE slot in the Index: the family's weight is fixed, and the variants trained share it. Nothing is carried or lost:
# the Index is a running product of changes, so earlier gains stay, and a new variant still goes through its own learning sessions before it counts.
CHAIN = os.environ.get('CHAIN', '1') == '1'   # Nov 20: on (owner approved families; oracle sims and real-log backtest in the SPEC ledger)
FAMILY_MAP = {}
for _fam, _ks in {'lateral raise': ['Lateral raise (cable)', 'Lateral raise (DB)', 'Lateral raise (machine)', 'Lateral raise (dual cable)'],
                  'incline press': ['Incline', 'Incline (machine)'], 'chest press': ['Chest press', 'Chest Press (Machine)'], 'fly': ['Crossover', 'Pec deck'],
                  'row': ['Row', 'Iso-Lateral Row (Machine)', 'Iso-Lateral High Row (Machine)', 'Cheat row'], 'hamstring curl': ['Ham curl', 'Ham curl (lying)'],
                  'biceps curl': ['Hammer curl', 'EZ curl', 'Preacher curl', 'Bayesian curl', 'Reverse curl'], 'triceps': ['Triceps pushdown', 'Overhead Triceps Extension (Cable)'],
                  'squat': ['Squat', 'Somersault Squat']}.items():
    for _k in _ks: FAMILY_MAP[_k] = _fam
for _k, _p in CLS.items():
    if _p.get('family') and _k not in FAMILY_MAP: FAMILY_MAP[_k] = 'cls:' + str(_p['family'])
def _fam(k): return FAMILY_MAP.get(k, k) if CHAIN else k
def _family_shares(sh):
    """collapse variant shares into family shares (a family never counts more than its static weight), then split among the variants that are active"""
    fam = {}
    for k, v in sh.items(): fam.setdefault(_fam(k), []).append(k)
    if all(len(m) == 1 for m in fam.values()): return sh, None
    return {f: max(sh[k] for k in m) for f, m in fam.items()}, fam
# --- Probation (Nov 8 audit; ON by default at 8 sessions, half weight; PROBN=0 turns it off). A lift's first PROBN counted sessions after it joins the score
# carry PROBW of their normal weight: you always have to learn a new tool, and the climb while you do is mostly skill, not strength. Earlier strength is never removed.
PROBN = int(os.environ.get('PROBN', '8')); PROBW = float(os.environ.get('PROBW', '0.5'))
_ORD = {}
for _k in CORE:
    _n = 0
    for _e in EV[_k]:
        if _e[1] in ('count', 'confirm'): _n += 1; _ORD[(_k, _e[3])] = _n
def _prob(k, src): return PROBW if PROBN and _ORD.get((k, src), 99) <= PROBN else 1.0
def _day_shares(act,W,cap=None):
    """one day's share of each active lift in the Index (families, cap): what the day's changes are multiplied by. Nov 22: also shown as lifts[].share_now"""
    den=sum(W[k] for k in act) or 1
    sh={k:W[k]/den for k in act}
    if CHAIN:   # families count once: the family keeps its largest member's share, split among its active variants by their own weights; the cap applies per family
        fs,fam=_family_shares(sh)
        if fam:
            tot=sum(fs.values()); fs={f:v/tot for f,v in fs.items()}
            if cap: fs=_capped(fs,max(cap,1/len(fs)))
            sh={}
            for f,m in fam.items():
                # Nov 22 audit (Gemini; spec 2.2): the family's one weight is split among ALL its variants in the current rotation (active: trained in the
                # last 21 days), by their own weights. It went in full to the variant trained today, so two variants alternated week by week each brought
                # two weeks of progress at the full share: a true +1%/wk read +2%/wk. A variant dropped for good keeps its part until it goes inactive (21 days).
                wsum=sum(W[k] for k in m) or 1
                for k in m: sh[k]=fs[f]*W[k]/wsum
        elif cap: sh=_capped(sh,max(cap,1/len(act)))
    elif cap: sh=_capped(sh,max(cap,1/len(act)))   # v3 guardrail: no lift carries more than half a quarter of any day's Index; with fewer than 8 active lifts the cap relaxes to an equal split so the shares still add to 100%
    return sh
def _index(keys,weights,rec=None,cap=None):
    on={(k,e[0]):e for k in keys for e in EV[k]}
    based=set(); L=100.0; out={BASE:L}; d=BASE
    for k in keys:
        if any(e[0]<=BASE and e[1] in ('base','count','confirm','rebase','held') for e in EV[k]): based.add(k)
    while d<END:
        d+=D(days=1); chg={}; W=weights(d) if callable(weights) else weights
        for k in keys:
            e=on.get((k,d))
            if not e: continue
            if e[1] in ('count','confirm') and k in based and _joined(k,e[3]): chg[k]=(e[2],e[3])
            if e[1] in ('base','count','confirm','rebase','held'): based.add(k)
            elif e[1]=='settle': based.discard(k)   # settling after a setup change: out of the score until its new baseline, so it can't dilute the others
        act=[k for k in keys if k in based and _active(k,d) and W.get(k,0)>0 and _joined(k,d)]
        den=sum(W[k] for k in act) or 1
        if chg and act:   # Nov 22: a day with a change but no weighted active lift (a movement still in its first 5 sessions) moves nothing; was a division by zero
            sh=_day_shares(act,W,cap)
            parts=[(k,sh.get(k,0)*c*_prob(k,src),src) for k,(c,src) in chg.items() if sh.get(k,0)>0]
            if parts:
                L*=math.exp(sum(x for _,x,_ in parts))
                if rec is not None: rec[d]=parts
        out[d]=L
    return out
DAYPARTS={}
lvl=_index(list(CORE),lambda d:_qw(d)[3],DAYPARTS,cap=LIFT_CAP)
MIN_BREADTH=6   # a day moved by fewer than 6 counting lifts is too thin a base to call a best session or a big day (one lift swings the whole Index)
def _nact(d): return sum(1 for k in CORE if JOIN.get(k) and JOIN[k]<d and _active(k,d))
PAT_LVL={p:_index([k for k in CORE if PATTERN[k]==p],(lambda d,p=p:{k:v for k,v in _qw(d)[3].items() if PATTERN[k]==p})) for p in PATS}   # same weights as the Index (muscle credit x reliability)
LIVE=min((d_ for d_ in sorted(lvl) if abs(lvl[d_]-100)>1e-9), default=BASE)   # first day the Index moves; before it every lift is still in its learning curve
def slope_wk(lv,a,b):
    """% per week from the least-squares trend of log(Index) over every day in [a, b]: uses all sessions, so one day entering or leaving the window barely moves it"""
    xs=[(i,math.log(lv[a+D(days=i)])) for i in range((b-a).days+1) if (a+D(days=i)) in lv]
    if len(xs)<3: return None
    mx=sum(x for x,_ in xs)/len(xs); my=sum(y for _,y in xs)/len(xs)
    sxx=sum((x-mx)**2 for x,_ in xs)
    return (math.exp(sum((x-mx)*(y-my) for x,y in xs)/sxx*7)-1)*100 if sxx else None
def pace(lv,e,n):
    a=e-D(days=n); return slope_wk(lv,a,e) if a>=BASE and a in lv else None
AUTOCORR=1.75   # measured 20-day spread ran ~1.5-2x the independent-noise estimate (Oct 30 review)
# Calibration (Oct 31): flat-truth test built from YOUR real session noise (heavy tails kept, same-day correlation as measured), 12 runs.
# Each value widens its band until ~5% of 6-week readings show a change that isn't there. Cost: smaller real changes take longer to show.
CAL_LIFT=2.5     # single lifts: false 11% -> ~5%; a real 1%/wk shows on ~1 in 3 readings for one lift, 6 weeks is short for one lift
CAL_GROUP=3.1    # movements: false ~5% (10-run test, Oct 31, after movements switched to the Index's own lift weights); a real 1%/wk shows ~43% of the time
CAL_INDEX=3.0    # the Index: false 19% -> ~5%; a real 1%/wk shows ~83% of the time
# Same-day noise: a good or bad day lifts or sinks every lift trained that day together, so group bands can't treat lifts as independent.
# Measured from your own sessions: each session's best set vs the trend through its +-3 neighbours, then the correlation between lifts trained the same day.
def _resid(k):
    ds=sorted(RAWBEST.get(k,{}))[LEARN.get(k,SETTLE):]; y=[math.log(RAWBEST[k][d]) for d in ds]; r={}
    for i,d in enumerate(ds):
        j=[x for x in range(max(0,i-3),min(len(ds),i+4)) if x!=i]
        if len(j)<4: continue
        xs=[(ds[x]-d).days for x in j]; ys=[y[x] for x in j]; mx=st.mean(xs); my=st.mean(ys)
        b=sum((a-mx)*(c-my) for a,c in zip(xs,ys))/max(1e-9,sum((a-mx)**2 for a in xs)); r[d]=y[i]-(my-b*mx)
    if len(r)<6: return {}
    m=st.median(r.values()); s=1.4826*st.median([abs(v-m) for v in r.values()]) or 1
    return {d:max(-3,min(3,(v-m)/s)) for d,v in r.items()}   # robust z, clipped so one odd session can't drive it
_RZ={k:_resid(k) for k in CORE}
_pr=[(_RZ[a][d],_RZ[b][d]) for i,a in enumerate(CORE) for b in list(CORE)[i+1:] for d in _RZ[a] if d in _RZ[b]]
RHO_PRIOR=0.3; RHO_N=len(_pr)
try: _rh=st.correlation(*zip(*_pr)) if RHO_N>=30 else RHO_PRIOR
except Exception: _rh=RHO_PRIOR
RHO_DAY=max(0.0,min(0.6,(RHO_N*_rh+60*RHO_PRIOR)/(RHO_N+60)))
# Session-to-session correlation within a lift. The calibration assumes it is low (yours measures near 0); the noise test shows
# false changes rise to ~10% at 0.5 and ~13% at 0.8, so the build warns if this ever climbs.
_sp=[(z[a],z[b]) for z in _RZ.values() for a,b in zip(sorted(z),sorted(z)[1:])]
try: SERIAL_R=round(st.correlation(*zip(*_sp)),2) if len(_sp)>=30 else None
except Exception: SERIAL_R=None   # shrunk toward 0.3 until there are a few hundred same-day pairs
_DAYS={k:set(REAL[k]) for k in CORE}
def _share(a,b): return len(_DAYS[a]&_DAYS[b])/math.sqrt(max(1,len(_DAYS[a]))*max(1,len(_DAYS[b])))
def _band(keys,weights,n=42,cal=None):
    W=sum(weights[k] for k in keys)
    if W<=0: return 0.0   # Nov 22: no weighted lift in these keys (callers skip that case); was a division by zero
    c={k:weights[k]/W*SIG[k] for k in keys}
    v=sum(x*x for x in c.values())+RHO_DAY*sum(c[a]*c[b]*_share(a,b) for a in keys for b in keys if a!=b)
    sd=math.sqrt(2*v)*AUTOCORR
    return (math.exp(sd*(cal or CAL_GROUP))**(7/n)-1)*100
def _bandkeys(ks,d=None):
    """Nov 22 audit (Gemini, ChatGPT #4): a band describes the lifts actually in the number now: joined, trained in the last 21 days, not paused.
    Retired and paused lifts kept their weight in it and made the band look like a bigger, quieter program than the one being scored."""
    d=d or SEND; a=[k for k in ks if PW.get(k,0)>0 and _active(k,d) and _joined(k,d)]
    return a or ks
def ch(a,b):
    _k=sorted(lvl); a=min(max(a,_k[0]),_k[-1]); b=min(max(b,_k[0]),_k[-1])   # a phase that starts before your first lifting day reads from the first day
    return (lvl[b]/lvl[a]-1)*100
def g20(e): return ch(e-D(days=20),e) if e-D(days=20)>=BASE else None
def wk(g, days=20): return ((1+g/100)**(7/days)-1)*100
def mo(g, days=20): return ((1+g/100)**(30.44/days)-1)*100
# --- phases from the data: 28-day trend-weight slope (centered; trailing for the last 14 days)
def _slope(d,h=14):
    a,b=d-D(days=h),d+D(days=h)
    if a in TWP and b in TWP: return (TWP[b]-TWP[a])/(2*h)*7
    a2=d-D(days=2*h)
    if b>max(TWP) and a2 in TWP and d in TWP: return (TWP[d]-TWP[a2])/(2*h)*7
PHASE_PCT=0.125   # Nov 22 audit (ASM-08): the cut / surplus line is a share of trend weight (0.125% a week = 0.25 lb at 200 lb), as Fuel's paces are; a fixed 0.25 lb filed a 125 to 140 lb lifter on Fuel's recommended pace as Maintenance
_lab={d:('Cut' if s_<=-PHASE_PCT/100*TWP[d] else 'Surplus' if s_>=PHASE_PCT/100*TWP[d] else 'Maintenance') for d in sorted(TWP) if (s_:=_slope(d)) is not None}
# Dec 17 (owner, Dec 16: "It also says I'm in bulk which I'm not."): a rise back to the trend weight held before a recent drop is not a surplus,
# unless that drop was a cut (3+ weeks of cut pace in a row). A break, a few low days or a stomach bug drop the scale; the climb back is water,
# glycogen and gut, not a bulk. Within 0.5% of the old high still counts as back; past it, the gain is new and reads as surplus again.
_twk=sorted(TWP); _cutrun=[]
for _x in sorted(_lab):
    if _lab[_x]=='Cut' and _cutrun and _cutrun[-1][1]==_x-D(days=1): _cutrun[-1][1]=_x
    elif _lab[_x]=='Cut': _cutrun.append([_x,_x])
_cutrun=[r for r in _cutrun if (r[1]-r[0]).days>=20]
for _d in [x for x in sorted(_lab) if _lab[x]=='Surplus']:
    _w=[x for x in _twk if _d-D(days=56)<=x<_d]
    if not _w: continue
    _t=min(_w,key=lambda x:TWP[x]); _b=[x for x in _w if x<_t]   # the low of the last 8 weeks, and the high before it
    if not _b: continue
    _p=max(_b,key=lambda x:TWP[x])
    if TWP[_d]>TWP[_p]*1.005: continue
    if TWP[_p]-TWP[_t]<0.005*TWP[_p] or any(a<=_t and b>=_p for a,b in _cutrun): continue
    _lab[_d]='Maintenance'
SEG=[]
for d in sorted(_lab):
    if SEG and SEG[-1][2]==_lab[d] and (d-SEG[-1][1]).days==1: SEG[-1][1]=d
    else: SEG.append([d,d,_lab[d]])
# Dec 17 (same report): a run of short pieces (each under 3 weeks) that together last 3 weeks or more without one surplus day is maintenance,
# never folded into a neighboring surplus. The owner's Nov 16 to Dec 16 read cut, maintenance, cut, maintenance in pieces of 2 to 11 days and
# was drawn as the October bulk going on. A real cut of 3+ weeks (or the current phase once it is a week old) keeps its own segment.
_i=0
while _i<len(SEG):
    _j=_i
    while _j<len(SEG) and (SEG[_j][1]-SEG[_j][0]).days<(21 if _j<len(SEG)-1 else 7) and SEG[_j][2]!='Surplus': _j+=1   # the phase you are in now stands at a week, as in the fold below
    if _j-_i>=2 and (SEG[_j-1][1]-SEG[_i][0]).days>=20:
        SEG[_i:_j]=[[SEG[_i][0],SEG[_j-1][1],'Maintenance']]
    _i+=1
_ch=True
while _ch:
    _ch=False
    for i,sg in enumerate(SEG):
        if (sg[1]-sg[0]).days<(21 if i<len(SEG)-1 else 7) and len(SEG)>1:   # Nov 30: the phase you are in now needs a week too (one weigh-in after a gap flipped it for a day)
            j=i-1 if i>0 and (i==len(SEG)-1 or (SEG[i-1][1]-SEG[i-1][0])>=(SEG[i+1][1]-SEG[i+1][0])) else i+1
            SEG[j][0]=min(SEG[j][0],sg[0]); SEG[j][1]=max(SEG[j][1],sg[1]); SEG.pop(i); _ch=True; break
    k=0
    while k<len(SEG)-1:
        if SEG[k][2]==SEG[k+1][2]: SEG[k][1]=SEG[k+1][1]; SEG.pop(k+1); _ch=True
        else: k+=1
if not SEG: SEG=[[min(TW),max(TW),os.environ.get('PROVISIONAL_PHASE') or 'Maintenance']]   # under ~4 weeks of weight history there is no slope yet: one provisional segment
# the current surplus starts the day after the trend-weight low that precedes it
if SEG[-1][2]=='Surplus' and len(SEG)>1:
    a,b=SEG[-1][0]-D(days=14),SEG[-1][0]+D(days=14)
    low=min((d for d in TWP if a<=d<=b), key=lambda d: TWP[d]); SEG[-1][0]=low+D(days=1); SEG[-2][1]=low
SEG[-1][1]=END
if os.environ.get('PROVISIONAL_PHASE'): SEG=[[SEG[0][0],END,os.environ['PROVISIONAL_PHASE']]]   # no real weight history (Hevy only): the phase is the goal you chose, not a guess from a flat line
def seg_at(d):
    for a,b,l in SEG:
        if a<=d<=b: return l
    return 'Maintenance'
def phase_of(e): return seg_at(e-D(days=10))
def energy(s,e):
    days=[s+D(days=k) for k in range(1,(e-s).days+1)]
    lg=[x for x in days if is_logged(x) and x in EF]
    sur=[KCAL[x]-EF[x] for x in lg]
    w=(TW[e]-TW[s])*3500/len(days) if s in TW and e in TW and days else None
    return dict(surplus=round(st.mean(sur)) if sur else None, intake=round(st.mean(KCAL[x] for x in lg)) if lg else None,
                expenditure=round(st.mean(EF[x] for x in days if x in EF)) if any(x in EF for x in days) else None,
                weight_kcal=round(w) if w is not None else None, logged_days=len(lg), days=len(days),
                lb_wk=round((TW[e]-TW[s])*7/len(days),2) if s in TW and e in TW and days else None)
level_daily=[dict(day=d.isoformat(), level=round(v,2), gain20=None if g20(d) is None else round(g20(d),2)) for d,v in sorted(lvl.items())]
timeline=[]
for i in range(18):
    e=END-D(days=20*i); s=e-D(days=20)
    w=window_stats(e); g=g20(e); en=energy(s,e)
    timeline.append(dict(end=e.isoformat(), label=f"{_md(s+D(days=1))} to {_md(e)}", phase=phase_of(e),
        gain20=None if g is None else round(g,2), gain_wk=None if g is None else round(wk(g),2),
        sess_wk=round(w['sess_wk'],1), **en))
    st_,vo_,n_=work(s,e); ef=eff(g,st_,n_) if g is not None else (None,None)
    timeline[-1].update(sets=round(st_), volume=round(vo_), workouts=n_, eff_sets=ef[0], eff_workout=ef[1])
timeline.reverse()
# rolling 20-day series, one row per day, for the line charts
# strength windows end at your last workout, not the calendar: rest days and weigh-ins never move pace or efficiency (Nov 2)
import bisect as _bs
_SS=sorted(x for x in (LOGDATES or SESS) if x<=END)   # the set log is the workout record when there is one
SEND=_SS[-1] if _SS else END
def _anch(d):
    i=_bs.bisect_right(_SS,d); return _SS[i-1] if i else d
# Efficiency v2 (Nov 7 audit): the Index gain is a share-weighted AVERAGE over lifts, so the work it is divided by must be one too. Dividing by the TOTAL
# hard sets made every extra scored lift lower efficiency by arithmetic alone. Here: hard sets per lift, weighted by each lift's share in the Index,
# scaled to a 10-lift program (EFF_REF_LIFTS) so the number stays in the familiar "% stronger per 10 hard sets" range.
EFF_REF_LIFTS=10
EFF_TROPHY=False   # the Most efficient trophy is off until the efficiency metric is validated (Nov 8)
_HK={}
for (_k,_d0),_v in HARDK.items(): _HK.setdefault(_k,[]).append((_d0,_v))
def hard_eff(s,e):
    if not SETLOG: return work(s,e)[0]
    act=[k for k in CORE if JOIN.get(k) and JOIN[k]<e and _active(k,e)]
    W=_qw(e)[3]; tw=sum(W.get(k,0) for k in act)
    if not act or not tw: return hard(s,e)
    return EFF_REF_LIFTS*sum(W.get(k,0)/tw*sum(v for d,v in _HK.get(k,[]) if s<d<=e and not (JOIN.get(k) and d<=JOIN[k])) for k in act)
EFF_COVER=0.8   # audit: efficiency needs effort logged on 80%+ of working sets, or 'per hard set' just measures how often RIR was filled in
def cover(s,e):
    n=sum(v for (k,d),v in NSET.items() if k in CORE and s<d<=e); r=sum(v for (k,d),v in RATED.items() if k in CORE and s<d<=e)
    return r/n if n else 0.0
rolling=[]
_d=LIVE+D(days=H6)
while _d<=END:
    _a=max(_anch(_d),LIVE+D(days=H6)); _g=ch(_a-D(days=H6),_a); _st=hard(_a-D(days=H6),_a); _se=hard_eff(_a-D(days=H6),_a)
    rolling.append(dict(day=_d.isoformat(), phase=seg_at(_d), gain_wk=round(pace(lvl,_a,H6),3), sets=round(_st),
        eff=round((((1+pace(lvl,_a,H6)/100)**(H6/7))-1)*100/(_se/10),3) if _se/(H6/7)>=EFF_MIN_WK and cover(_a-D(days=H6),_a)>=EFF_COVER else None, light=_st/(H6/7)<EFF_LIGHT_WK, end=_a.isoformat(), gap=max([(y-x).days for x,y in zip([t for t in _SS if _a-D(days=H6)<t<=_a],[t for t in _SS if _a-D(days=H6)<t<=_a][1:])] or [0])))
    _d+=D(days=1)
def prow(name,a,b):
    A,B=P(a),P(b); n=max(1,(B-A).days); w=window_stats(B,n); g=ch(A,B); en=energy(A,B)
    lb=(TW[B]-TW[A]) if (A in TW and B in TW) else None   # trend-weight change over the phase
    per_lb=round(g/lb,2) if (lb is not None and abs(lb)>=1.0) else None   # % strength per lb gained (or lost); needs at least 1 lb of movement to mean anything
    return dict(phase=name, period=f"{_md(A+D(days=1))} to {_md(B)}", gain_total=round(g,1), lb_total=None if lb is None else round(lb,1), per_lb=per_lb, gain_wk=round(slope_wk(lvl,A,B) if n>=14 else wk(g,n),2), gain_mo=round(mo(g,n),1),
        sess_wk=round(w['sess_wk'],1), max_gap=w['max_gap'], lb_wk=en['lb_wk'], surplus=en['surplus'], weight_kcal=en['weight_kcal'],
        logged_pct=w['logged_pct'], kcal=w['kcal'], protein=w['protein'],
        **dict(zip(['sets','volume','workouts'],[round(x) for x in work(A,B)])), hard_sets=round(hard(A,B)), eff_den=round(hard_eff(A,B),1), **dict(zip(['eff_sets','eff_workout'],eff(((1+(slope_wk(lvl,A,B) if n>=14 else wk(g,n))/100)**(n/7)-1)*100,hard_eff(A,B) if cover(A,B)>=EFF_COVER else 0,work(A,B)[2],n))))
p20=END-D(days=20)
_lift=[(a,b,l) for a,b,l in SEG if b>BASE and b<END]
def _last(l): return max((x for x in _lift if x[2]==l), key=lambda x:x[1], default=None)
_c=_last('Cut'); _m=_last('Maintenance')
_extra=[x for x in _lift if x[2]=='Surplus']
phases=[]
if _c: phases.append(prow('Cut',(max(_c[0],BASE)-D(days=1)).isoformat(),_c[1].isoformat()))
if _m: phases.append(prow('Maintenance',(_m[0]-D(days=1)).isoformat(),min(_m[1],END-D(days=H6)).isoformat()))
phases+=[prow('Earlier surplus',(x[0]-D(days=1)).isoformat(),x[1].isoformat()) for x in _extra]
_cs=max(SEG[-1][0],BASE); _cn=SEG[-1][2]   # the phase you're in now, from its start
if _cs>BASE and (SEND-_cs).days>=14 and _cn in ('Surplus','Cut','Maintenance'): phases.append(prow('This '+_cn.lower(),(_cs-D(days=1)).isoformat(),SEND.isoformat()))   # ends at the last workout like the other strength windows (audit #8)
if (SEND-D(days=2*H6))>=BASE: phases+=[prow('Previous 6 weeks',(SEND-D(days=2*H6)).isoformat(),(SEND-D(days=H6)).isoformat()), prow('Last 6 weeks',(SEND-D(days=H6)).isoformat(),SEND.isoformat())]
segments=[]
for a,b,l in SEG:
    n=max(1,(b-a).days); en=energy(a-D(days=1),b) if (a-D(days=1)) in TW else dict(surplus=None)
    segments.append(dict(start=a.isoformat(), end=b.isoformat(), phase=l, days=n+1, tw_start=TWP.get(a), tw_end=TWP.get(b),
        lb_wk=round((TWP[b]-TWP[a])/n*7,2) if a in TWP and b in TWP else None, surplus=en.get('surplus'), lifts_tracked=b>=BASE))
# --- lifts: external-load e1RM as the app shows it, plus v3 status
ORDER=[k for k in ['Squat','RDL','Incline','Chest press','Row','Lat pulldown','Rear delt','Leg ext','Ham curl','Hammer curl'] if k in CORE]
ORDER+= [k for k in EXTRA if k in CORE and k!='Ab wheel']
def _due(real):
    gs=sorted((b_-a_).days for a_,b_ in zip(real[-11:],real[-10:]))
    return max(14, math.ceil(1.5*st.median(gs))) if len(gs)>=3 else 14
def _status(k):
    ev=EV[k]; real=REAL[k] if SETLOG else sorted(E1SYS[k]); last_real=real[-1] if real else None
    scored=[e for e in ev if e[1] in ('count','confirm','base','rebase')]
    as_of=scored[-1][3] if scored else None
    held=[e for e in ev if e[1]=='held' and e is ev[-1]]
    pending=None if ESTIMATOR=='own' and SETLOG else (last_real if last_real and (as_of is None or last_real>as_of) and not held and (not SETLOG or NSET.get((k,last_real),0)>=MIN_SETS) else None)
    days_off=(END-last_real).days if last_real else None
    st_='On track'; tip=''; rbi=None; stall_info=None
    _gone=days_off is not None and _due(real)<=days_off<42 and _dropped(CORE.get(k),last_real,days_off)   # Dec 20: overdue, but dropped on purpose (6+ weeks off is retired either way, below)
    _settling = bool(ev) and ev[-1][1]=='settle' or (k in SETUP_EVENTS and not scored and ev)
    if k in PAUSED:
        st_='Paused'; tip='Paused on purpose' + (f' ({PAUSED[k]})' if PAUSED[k] else '') + '. Out of the score until you resume it; climbing back to its old level after that does not count, only strength past it.'
    elif ev and ev[-1][1]=='rebuild' and not (days_off is not None and days_off>=42) and not _gone:   # a lift you have stopped doing is retired, not rebuilding
        st_='Rebuilding'; tip='Back after a break. Climbing back to your earlier level does not count as progress; anything past it does. After 6 sessions any shortfall counts as real.'
        _j=len(ev)-1
        while _j>0 and ev[_j-1][1]=='rebuild': _j-=1
        _t=next((e[4] for e in reversed(ev[:_j]) if e[1] in ('count','confirm','base','rebase')),None)
        if _t: rbi=dict(pct=round(100*ev[-1][4]/_t), n=len(ev)-_j, cap=REBUILD_MAX)
        if rbi and rbi['n']>=REBUILD_MAX: rbi['back']=True   # Nov 22 (MATH-10): past 6 sessions only when the last best set is back at the old level and the estimate is catching up
        if _t and k in RB_OPEN:   # Nov 19 (owner: "it said 6 of 6, why isn't it counting?"): the session count of this comeback, not the run of rebuild events
            _s0,_n0=RB_OPEN[k]; rbi['n']=_n0; rbi['since']=_s0.isoformat()   # n counts this comeback only: back-to-back breaks used to add up
    elif _gone:
        st_='Retired'; tip=('Not in the routines on your week plan' if PLAN_NAMES is not None else f'Not trained in {days_off} days while your other training went on')+', so it is treated as out of your current program. Its past gains still count; it rejoins if you log it again.'
    elif _settling:
        st_='Settling'; tip='New lift or new setup. The next few sessions set the starting point, so changes now are not counted.'
    elif days_off is not None and days_off>=42:
        st_='Retired'; tip='Not trained in 6+ weeks, so it is treated as out of your current program. Its past gains still count; it rejoins if you log it again.'
    elif days_off is not None and days_off>=_due(real):   # Nov 22 audit (ASM-13): overdue past 1.5x the lift's own usual gap (at least 14 days), so a lift on a two-week rotation is not flagged the day it is due
        st_='Returning'; tip='Ramp back over a session or two: start a little lighter than last time.'
    else:
        chain=[]
        for e in ev:
            if e[1] in ('base','rebase'): chain=[e]
            elif e[1] in ('count','confirm'): chain.append(e)
        if len(chain)>=4:
            prior=max(e[4] for e in chain[:-3]); recent=max(e[4] for e in chain[-3:])
            # Nov 19 (owner: hammer curl "Stalled" while climbing 122 -> 140 after a break): flat is judged on the sessions you actually did, comeback ones
            # included. The counted chain skips a comeback, so it compared November with June and called a fast climb back a stall
            _seq=[e for e in ev if e[1] in ('count','confirm','rebuild','held','base','rebase')]
            r3=[e[4] for e in _seq[-3:]]; p3=[e[4] for e in _seq[-6:-3]]
            rising=bool(p3) and sum(r3)/len(r3)>sum(p3)/len(p3)*1.005   # Nov 18 (owner): holding near your best after a climb is not a stall; flat means the last 3 sessions are no higher than the 3 before
            # Nov 20 (owner: "is it sessions or weeks?"): a stall needs both. 3 sessions without a new best AND 3 weeks since the last one, the same
            # 3 weeks after which strength starts to fade without training. A lift trained 3 times a week is not called stalled after one week.
            _prd=_pr_days(k); _lb=max(_prd) if _prd else (min(E1[k]) if E1.get(k) else None)   # Nov 22 (integration): the same record days the lift page flags (series[i][6]); no record yet = since the first session
            _since=(END-_lb).days if _lb else None; _nsince=sum(1 for e in _seq if _lb and e[3]>_lb)
            if recent<=prior*_bar(k) and not rising and (_since is None or _since>=STALL_DAYS):
                st_='Stalled'; tip='Flat for 3 sessions. Change one thing: rep range, add a set, or swap the variation.'
                if _lb: stall_info=dict(since=_lb.isoformat(), days=_since, sessions=_nsince)
    note=''
    if held: note=f"{_md(held[0][3])} jump held until your next session confirms it"
    elif pending: note=f"{_md(pending)} session posts after your next {k} session"
    if k in SETUP_EVENTS and 'learning' not in SETUP_EVENTS[k][1]: note=(note+'; ' if note else '')+f"setup changed {_md(SETUP_EVENTS[k][0])}: {SETUP_EVENTS[k][1]}"
    return dict(status=st_, rebuild=rbi, stall=stall_info, tip=tip, as_of=as_of.isoformat() if as_of else None, last_session=last_real.isoformat() if last_real else None,
                pending=pending.isoformat() if pending else None, days_off=days_off, note=note)
def _lchg(k,a,b):
    """log change of a lift over (a, b] using only the steps the score counts; None if it had none"""
    ev=[e[2] for e in EV[k] if e[1] in ('count','confirm') and a<e[0]<=b and _joined(k,e[3])]
    return sum(ev) if ev else None
def _pc(L): return None if L is None else round((math.exp(L)-1)*100,1)
def _band_lift(sig): return round((math.exp(math.sqrt(2)*sig*AUTOCORR*CAL_LIFT)-1)*100,1)
# Nov 22 audit (MATH-05, CONS-01): ONE rule for a lift's "new best" everywhere (Stalled, the stall date, Unstuck, the New bests tile, PR day, PR week):
# the smoothed estimate beats the lift's earlier best by more than the lift's own noise band. A heavier set inside the band is level with the best, not a new one.
def _bar(k): return 1+_band_lift(SIG[k])/100 if k in SIG else 1.01
_PRD={}; PR_RESET={}   # PR_RESET: lift -> the first scored session, where a learning-window bar it never got back to was dropped (exported as rec_reset)
def _pr_days(k):
    """The sessions that set a new best under that rule, on the smoothed series the lift page plots (E1). The first session is the starting point, not a record."""
    # Nov 28 (owner: "no PRs since the end of October?"): the bar is the last RECORD, not the running max. A gain inside the band is level with the best, so it
    # must not raise the bar either; before, a steady climb in sub-band steps (Smith squat 309 -> 346 lb over 5 sessions, band 4.9%) never counted.
    # Dec 12 (owner: hammer curl 110 x 10 on Jun 17 was not a record over 110 x 8 on Jun 5, both at 1 RIR): a session whose best set plainly beats the
    # last record's best set (no lighter, no fewer reps, no less in reserve, and heavier or more reps) is a record even inside the band. The band guards
    # against the estimate's noise across rep ranges and days; a set that dominates the old one needs no estimate. It must still plot above the old best.
    # Dec 12 audit (owner: "make sure there's no other ones across the board"): two more misses, fixed here.
    # (1) A learning-window high the lift is not back to by its first scored session stops holding the bar there: the bar drops to that session. A first
    #     session the score itself did not trust (Leg ext: 125 x 13, then 90 x 10 the next week) held a bar no session cleared for ten months while the
    #     lift went 90 -> 140 lb. Records set inside the learning window stay records.
    # (2) Any working set of the session may beat the last record's best set, not only the set the score read, and reps in reserve count as reps to
    #     failure (capped at 2, as the estimate caps them): 320 x 7 at 1 RIR beats 320 x 7 at 0 RIR (Row, Nov 16). A set the score set aside as a
    #     likely typo (above the session's own best estimate) never counts.
    if k in _PRD: return _PRD[k]
    ref=None; rs=None; out=set(); ser=E1.get(k,{}); _PRD[k]=out
    _st=min((e[3] for e in EV.get(k,[]) if e[1]!='settle'),default=None); _rd=None   # _rd: the session that set the bar
    for d_ in sorted(ser):
        v=ser[d_]; ts=_topset_day(k,d_)
        if _st is not None and d_>=_st and _rd is not None and _rd>=_st: _st=None   # the bar already sits on a scored session
        if ref is None: ref=v; rs=ts
        elif _st is not None and d_>=_st and _rd<_st and v<ref: ref=v; rs=ts; _st=None; PR_RESET[k]=d_
        elif v>ref*_bar(k) or (v>ref and any(_dominates(s_,rs) for s_ in _sets_day(k,d_))): out.add(d_); ref=v; rs=ts
        else: continue
        _rd=d_
    return out
def _sets_day(k,d_):
    """The session's working sets as logged (weight, reps, reps in reserve), leaving out any set whose estimate is above the one the score read (a held typo)."""
    bw=BW_CREDIT.get(k,0)*(tw_at(d_) or 195); raw=RAWBEST.get(k,{}).get(d_); ba=BWADD.get((k,d_),0)
    return [(round(w-ba,2),r,i) for w,r,i in (WSETS.get((k,d_)) or []) if w>0 and (raw is None or (w+bw)*(1+EFFN(max(0,r+min(max(i,0),2)))/30)<=raw*1.001+1e-6)]
def _topset_day(k,d_):
    """(weight as logged, reps, reps in reserve) of the set the score read for this session (the lift page's "best set"); None when there is none."""
    bw=BW_CREDIT.get(k,0)*(tw_at(d_) or 195)
    cand=[((w+bw)*(1+EFFN(max(0,r+min(max(i,0),2)))/30), w, r, i) for w,r,i in (WSETS.get((k,d_)) or []) if w>0]
    if not cand: return None
    raw=RAWBEST.get(k,{}).get(d_); t=min(cand,key=lambda c:(round(abs(c[0]-raw),6),-c[0],-c[1],-c[2])) if raw is not None else max(cand)   # Nov 22 audit (ChatGPT #13): the set the score used, never a held typo
    return (round(t[1]-BWADD.get((k,d_),0),2), t[2], t[3])
def _dominates(a,b):
    """a plainly beats b: at least as heavy, at least as many reps, at least as many reps to failure (reps + reps in reserve, capped at 2 as the estimate does),
    and heavier or more reps to failure. No estimate needed. (Dec 12 audit: reps to failure, so 320 x 7 at 1 RIR beats 320 x 7 at 0 RIR.)"""
    if not (a and b): return False
    fa=a[1]+min(max(a[2] or 0,0),2); fb=b[1]+min(max(b[2] or 0,0),2)
    return a[0]>=b[0] and a[1]>=b[1] and fa>=fb and (a[0]>b[0] or fa>fb)
def _check(k,p42):
    m=_mf42(k)
    return bool(m is not None and p42 is not None and abs(p42-m)>10)   # the two estimates disagree by more than 10 points over 6 weeks
def _mf42(k):
    m=E1MF.get(k) or {}
    if not m: return None
    a=val_at(m,SEND-D(days=H6)); b=val_at(m,SEND)
    return round((b/a-1)*100,1) if a and b else None
lifts=[]
# Nov 22 audit (MATH-02/ASM-02): weights are shown as logged. Halving three lifts by name was the owner's own habit (logging the pair); it halved every user's
# hammer curl and iso-lateral chest press. A session reads 'each' only when the log itself marks its sets as one side ((L)/(R)); the owner's personal
# profile can still name lifts it logs as a pair (PP.PER_SIDE), which are shown per side.
PER_SIDE=set(getattr(PP,'PER_SIDE',()) or ()) if PP else set()
def _each(k,d): return k in PER_SIDE or (k,d) in EACHK
def _shown(k,w,d=None): w=w-BWADD.get((k,d),0); return w/2 if k in PER_SIDE else w   # Dec 8: a pull-up, chin-up or dip shows the weight added, as logged; the score reads bodyweight + added

def _series(k):
    """Per-session points for the lift page: [day, best-set estimate, smoothed estimated max, weight, reps, counted, record, reps in reserve]. Display only; the score never reads it.
    record (Nov 22): true when the smoothed max beat the old best by more than the lift's noise band (_pr_days, the rule the stall date and New bests use)."""
    out=[]; bc=BW_CREDIT.get(k,0); _prd=_pr_days(k)
    for d_ in sorted(E1.get(k,{})):
        bw=bc*(tw_at(d_) or 195); raw=RAWBEST.get(k,{}).get(d_); top=_topset_day(k,d_)
        out.append([d_.isoformat(), None if raw is None else round(raw-bw,1), round(E1[k][d_],1), top[0] if top else None, top[1] if top else None, 1 if (JOIN.get(k) and d_>=JOIN[k]) else 0, d_ in _prd, top[2] if top else None])   # counted: from the session the score starts counting (the lift's 5th), the same start the Lifts bars use. [7] (Dec 12): the best set's reps in reserve
    return out

def _topset(k, lo, hi):
    """Heaviest weight and the most reps at it, first and last session in [lo, hi]. Context only, never scored."""
    try: ds = sorted(d_ for d_ in REAL.get(k, []) if lo <= d_ <= hi and WSETS.get((k, d_)))
    except NameError: return None
    if len(ds) < 2: return None
    def one(d_):
        ss = WSETS[(k, d_)]; w = max(t[0] for t in ss); return [round(w - BWADD.get((k, d_), 0), 2), max(t[1] for t in ss if t[0] == w), d_.isoformat()]   # Dec 8: weight added, as logged
    return dict(first=one(ds[0]), last=one(ds[-1]))

# lifts[].log_name (Nov 22): the lift's name in the set log, so the logger can find the lift's noise band (band42) for its record rule
for k in ORDER:
    _sc={e[3] for e in EV[k] if e[1] in ('count','confirm','base','rebase','settle','rebuild')}
    ser={d_:v_ for d_,v_ in E1[k].items() if d_ in _sc or d_<BASE} or E1[k]; a=val_at(ser,SEND-D(days=H6)); b=val_at(ser,SEND); first=min(ser)
    p42=_pc(_lchg(k,SEND-D(days=H6),SEND))
    stt=_status(k)
    lifts.append(dict(lift=k, log_name=CORE.get(k), bw_load=k in BWL, pattern=PATTERN[k], weight_pct=round(PW[k]*100,1), unit='lb', start_e1rm=round(a,1) if a else None, latest_e1rm=round(b,1),
        pct42=p42, pct20=_pc(_lchg(k,SEND-D(days=20),SEND)), pct_wk=None if p42 is None else round(((1+p42/100)**(7/42)-1)*100,2),
        since_start=_pc(_lchg(k,BASE,SEND)), band42=_band_lift(SIG[k]), mf_pct42=_mf42(k), check=_check(k,p42), first_day=max(first,BASE).isoformat(), topset=_topset(k,SEND-D(days=H6),SEND), series=_series(k), rec_reset=(PR_RESET[k].isoformat() if k in PR_RESET else None), each=_each(k,max((d_ for (kk,d_) in WSETS if kk==k),default=None)), **stt))
    _L=lifts[-1]   # flag only when both agree: no new best in 3 sessions AND no gain beyond noise over 6 weeks
    if _L['status']=='Stalled':
        if p42 is not None and _L['band42'] is not None and p42>_L['band42']: _L['status']='On track'; _L['tip']=''
        elif p42 is not None and p42>STALL_GAIN: _L['status']='On track'; _L['tip']=''; _L['stall']=None   # Nov 20 (owner): still gaining over 6 weeks is not a stall, even inside the noise: no new record is not evidence of no progress
        else:
            _si=_L.get('stall'); _L['tip']=(f"No new best since {_md(dt.date.fromisoformat(_si["since"]))}: {_si['sessions']} sessions over {_si['days']//7} weeks, not beyond its normal swing. " if _si else 'No new best in 3 sessions and no clear strength increase over 6 weeks. ')+'Change one thing: rep range, add a set, or swap the variation.'

# accessories: tracked from the set log, outside the strength score. lateral raises use a top-set estimate (weight x (1 + (reps+RIR)/30)); the ab wheel uses best-set reps + RIR.
def _acc_series(ex,kind):
    out={}
    for (e_,d_),sets_ in ACCS.items():
        if e_!=ex: continue
        vals=[(r_+(ri_ or 0)) if kind=='reps' else w_*(1+(r_+(ri_ or 0))/30) for w_,r_,ri_ in sets_ if r_]
        if vals: out[d_]=max(vals)
    return out
for nm,(ex,kind) in ACC.items():
    sr=_acc_series(ex,kind)
    if len(sr)<3: continue
    ds=sorted(sr); res_=[math.log(sr[ds[i]])-(math.log(sr[ds[i-1]])+math.log(sr[ds[i+1]]))/2 for i in range(1,len(ds)-1)]
    sg=st.pstdev(res_)/math.sqrt(1.5) if len(res_)>3 else (0.15 if kind=='reps' else 0.08)
    b=sr[ds[-1]]; a=val_at(sr,SEND-D(days=H6)); s0=val_at(sr,BASE) or sr[ds[0]]
    inwin=[d_ for d_ in ds if d_>SEND-D(days=H6)]
    p42=round((b/a-1)*100,1) if a and inwin and ds[0]<=SEND-D(days=H6) else None
    off=(END-ds[-1]).days
    lifts.append(dict(lift=nm, pattern='Accessory', weight_pct=0, unit='reps' if kind=='reps' else 'lb', start_e1rm=round(a,1) if a else None, latest_e1rm=round(b,1),
        pct42=p42, pct20=None, pct_wk=None if p42 is None else round(((1+p42/100)**(7/42)-1)*100,2), since_start=round((b/s0-1)*100,1), band42=_band_lift(sg),
        first_day=ds[0].isoformat(), status=('Retired' if off>=42 or _dropped(ex,ds[-1],off) else 'Returning') if off>=STALE_DAYS else 'Tracking', tip='', as_of=ds[-1].isoformat(), last_session=ds[-1].isoformat(), pending=None, days_off=off,
        note=f"{len(ds)} sessions; {'best set reps, rep-based' if kind=='reps' else 'top-set estimate'}, {'not in the score (reps only, so it cannot be compared with your loaded lifts)' if kind=='reps' else 'not in the score'}" + (f"; only {len([d_ for d_ in ds if d_>END-D(days=H6)])} in the last 6 weeks" if kind=='reps' else '')))
# Nov 22 audit (ChatGPT #7): weight_pct is the lift's static weight inside its movement; what a session actually moves the Index by is its share of the day
# (active lifts only, variant families, the cap, and an equal split under 8 lifts). share_now is that share today, so the page can show the real influence.
_actE=[k for k in CORE if PW.get(k,0)>0 and _active(k,SEND) and _joined(k,SEND) and not (EV[k] and EV[k][-1][1]=='settle')]
_shE=_day_shares(_actE,PW,LIFT_CAP) if _actE else {}
for L_ in lifts: L_['share_now']=round(_shE.get(L_['lift'],0)*100,1)
# --- muscles, two lenses. Coefficients are the ones verified against the app's Target Muscles view (Sep 26 reconciliation); anything not verified is marked.
MUSCLES=['Quads','Upper back','Adductors','Glutes','Lats','Biceps','Chest','Upper traps','Front delts','Hamstrings','Rear delts','Forearms','Triceps','Abs','Side delts','Lower back','Calves','Obliques','Serratus']
LAT={'Side delts':.9,'Upper traps':.6,'Front delts':.4}
# strength lens: which tracked lifts load a muscle (coef >= 0.5 counts as evidence)
SCOEF={'Squat':{'Quads':1,'Adductors':1,'Glutes':.5},'RDL':{'Lower back':.8,'Hamstrings':.9,'Glutes':.7,'Adductors':.2,'Forearms':.3},
 'Incline':{'Chest':1,'Front delts':1,'Triceps':.5},'Chest press':{'Chest':1,'Front delts':.8,'Triceps':.5},
 'Row':{'Upper back':1,'Biceps':.8,'Rear delts':.5,'Lats':.3},'Lat pulldown':{'Lats':1,'Upper back':.5,'Biceps':.8},
 'Rear delt':{'Rear delts':1,'Upper back':.5},'Leg ext':{'Quads':1},'Ham curl':{'Hamstrings':.9},'Hammer curl':{'Biceps':.8,'Forearms':1},
 'Lateral raise (DB)':{'Side delts':.9,'Upper traps':.6,'Front delts':.4},'Lateral raise (cable)':{'Side delts':.9,'Upper traps':.6,'Front delts':.4},
 'Face pull':{'Rear delts':.7,'Upper traps':.8,'Upper back':.5,'Side delts':.2},'Shrug':{'Upper traps':1,'Upper back':.5,'Forearms':.3},'Crossover':{'Chest':1,'Front delts':.6},'Straight-arm':{'Lats':1,'Serratus':.3},
 'Ab wheel':{'Abs':.9,'Obliques':.4},
 'Walking lunge':{'Quads': 0.8, 'Glutes': 0.8, 'Adductors': 0.5, 'Hamstrings': 0.2}, 'Ham curl (lying)':{'Hamstrings': 1}, 'Lateral raise (machine)':{'Side delts': 0.9, 'Upper traps': 0.6, 'Front delts': 0.4}, 'Lateral raise (dual cable)':{'Side delts': 0.9, 'Upper traps': 0.6, 'Front delts': 0.4}, 'Triceps pushdown':{'Triceps': 1}, 'Incline (machine)':{'Chest': 1, 'Front delts': 1, 'Triceps': 0.5}, 'Bayesian curl':{'Biceps': 1, 'Forearms': 0.3}, 'Pec deck':{'Chest': 1, 'Front delts': 0.5}, 'EZ curl':{'Biceps': 1, 'Forearms': 0.4}, 'Preacher curl':{'Biceps': 1}, 'Wrist curl':{'Forearms': 1}, 'Reverse curl':{'Forearms': 1, 'Biceps': 0.5}, 'Shoulder press':{'Front delts': 1, 'Triceps': 0.6, 'Side delts': 0.3}, 'Cheat row':{'Upper back': 1, 'Lats': 0.6, 'Biceps': 0.6, 'Rear delts': 0.5, 'Forearms': 0.3}, 'Back extension':{'Lower back': 1, 'Glutes': 0.6, 'Hamstrings': 0.5}, 'Calf raise':{'Calves': 1}}
for _k, _p in CLS.items(): SCOEF[_k] = _p['muscles']
for _k in list(SCOEF):
    if _k in MUSCLE_TABLE: SCOEF[_k] = dict(MUSCLE_TABLE[_k])   # muscle view reads the same table as the Index
def _mband(have):
    """noise band of a weighted mean of lift changes; lifts trained the same day share good and bad days (RHO_DAY)"""
    W=sum(c for _,c,_ in have)
    if not W: return None
    v=sum((c*b)**2 for _,c,b in have)+RHO_DAY*sum(c1*b1*c2*b2*_share(l1,l2) for l1,c1,b1 in have for l2,c2,b2 in have if l1!=l2)
    return math.sqrt(v)/W
PH_START=max(SEG[-1][0],BASE); PH_NAME=SEG[-1][2]   # the current phase, for 'this phase' views
# --- how far to trust the phase label: it is only as good as the weigh-ins behind it
try: WD=sorted({todate(r[0]) for r in rows('Scale Weight')[1] if r[0] and r[1] is not None})
except Exception: WD=[]
if not WD: WD=sorted(TW)
LASTW=WD[-1]; _recent_w=[d for d in WD if d>=END-D(days=28)]
if (END-LASTW).days>10: PH_STATE='stale'         # trend is held flat after the last weigh-in, which would read as Maintenance
elif (LASTW-WD[0]).days<28 or len(_recent_w)<12: PH_STATE='thin'   # under 28 days of history or under ~3 weigh-ins a week
else: PH_STATE='measured'
byl={l['lift']:l for l in lifts}; mus={}
for lift,cs in SCOEF.items():
    if lift not in byl: continue
    for m,c in cs.items(): mus.setdefault(m,[]).append((lift,c))
muscles=[]
for m in MUSCLES:
    use=[(l,c) for l,c in mus.get(m,[]) if c>=0.5]
    have=[(l,c) for l,c in use if byl[l]['pct42'] is not None and (byl[l]['band42'] or 0)<=30]   # a lift too noisy to read (band over 30%) is left out on its own instead of blanking the whole muscle
    W=sum(c for _,c in have)
    v=sum(byl[l]['pct42']*c for l,c in have)/W if W else None
    since=[(l,c) for l,c in use if byl[l]['since_start'] is not None]; WS=sum(c for _,c in since)
    sv=sum(byl[l]['since_start']*c for l,c in since)/WS if WS else None
    bd=_mband([(l,c,byl[l]['band42']) for l,c in have])
    strong=[l for l,c in use if c>=0.8]
    if bd is not None and bd>30: v=bd=sv=None   # too noisy to say anything (a handful of rep-based sessions)
    ev='none' if not use else 'partial' if not strong else 'direct' if len(strong)>=2 else 'single'
    if v is None and bd is None and have: ev='thin'
    _ph=[(l,c,_lchg(l,PH_START-D(days=1),END)) for l,c in use if l in EV]; _ph=[(l,c,x) for l,c,x in _ph if x is not None]; WP=sum(c for _,c,_ in _ph)
    pv=None if (not WP or v is None) else sum((math.exp(x)-1)*100*c for _,c,x in _ph)/WP
    muscles.append(dict(muscle=m, phase_pct=None if pv is None else round(pv,1),
        pct42=None if v is None else round(v,1), band=None if bd is None else round(bd,1), since_start=None if sv is None else round(sv,1),
        evidence=ev, paused=', '.join(l for l,c in use if byl[l].get('status')=='Paused'), minor=', '.join(f"{l} {c:g}" for l,c in sorted(mus.get(m,[]),key=lambda t:-t[1]) if c<0.5), n_lifts=len(have), lifts=', '.join(f"{l} {c:g}" for l,c in sorted(use,key=lambda t:-t[1])) or 'no tracked lift loads it'))
windows=[]
for n in [30,60,90]:
    a=SEND-D(days=n); b=a-D(days=n)
    cur=ch(a,SEND); pri=ch(b,a) if b in lvl else None
    windows.append(dict(window=f"{n} days", days=n, change=round(cur,1), per_wk=round(wk(cur,n),2),
        prior_change=None if pri is None else round(pri,1), prior_per_wk=None if pri is None else round(wk(pri,n),2)))
# --- age, sex and weight used by the standards
BDAY=dt.date(1980,1,1); SEX='M'   # neutral placeholder: only the hidden big-three reads age, and the desktop path overwrites it from the export's User Profile sheet
if 'User Profile' in wb.sheetnames:
    _up=list(wb['User Profile'].iter_rows(values_only=True))
    try:
        _b=_up[1][3]; BDAY=_b.date() if isinstance(_b,dt.datetime) else dt.date.fromisoformat(str(_b)[:10])
    except Exception: pass
    try: SEX='F' if str(_up[1][2] or '').strip().lower().startswith('f') else 'M'
    except Exception: pass
AGE_NOW=(END-BDAY).days/365.25
_BW0=tw_at(END)
TIERS = ['Beginner', 'Novice', 'Intermediate', 'Advanced', 'Elite']
E1_OWN = E1; E1_RANK = E1
sq = None; rank = []; rank_lifts = []
# <personal>
# Strength-level standards were removed Nov 2, 2026: the app measures you only against yourself. rank and rank_lifts stay empty.
# </personal>

# --- goals: bars for the tile meters, the muscle estimate, weeks to next level
import statistics as _st
_gw=[r['gain_wk'] for r in timeline if r['gain_wk'] is not None]
MEDPACE=_st.median([r['gain_wk'] for r in rolling]) if rolling else 0.0   # Nov 5: under ~13 weeks there is no rolling pace yet
def _own_pace(k):
    """% a week on a lift's own scored steps since the Index start (or since it was first based)"""
    L=_lchg(k,BASE,END)
    if L is None: return None
    b0=min((e[0] for e in EV[k] if e[1] in ('base','rebase')),default=BASE)
    days=max(42,(END-max(BASE,b0)).days)
    return (math.exp(L)**(7/days)-1)*100
def _weeks(k, you, nxt):
    """weeks to the next level at the lift's own pace, on total load (bar plus the bodyweight credit MacroFactor gives squat and RDL)"""
    p=_own_pace(k); cr=BW_CREDIT.get(k,0)*_BW0
    return (round(math.log((nxt+cr)/(you+cr))/math.log(1+p/100)), round(p,2)) if nxt and p and p>0 else (None, None if p is None else round(p,2))
for r in rank: r['weeks_to_next'],r['pace_used']=_weeks('Squat', sq, r['next_lb'])
for r in rank_lifts: r['weeks_to_next'],r['pace_used']=_weeks(r['lift'], r['you'], r['you']+r['to_next_lb']) if r.get('to_next_lb') else ((0,None) if r.get('to_next_lb')==0 and r.get('next_level') else (None,None))   # 0 lb to go: it is at the line, not unknown

# --- plan: the goal and rate set in the app (plan_export writes them as a Weight Goals sheet; an imported export's own goal and nutrition program are not used). No birthday or profile data leaves this script.
plan=[]
if 'Weight Goals' in wb.sheetnames:
    _wg=[list(r)+[None]*13 for r in wb['Weight Goals'].iter_rows(values_only=True) if r and r[0]][1:]
    if _wg:
        g_=_wg[-1]; gtype,gstat,gstart,gend,gw,_grate,sw,_gst,eta=g_[:9]
        mode_={'Weight Gain':'build','Weight Loss':'cut'}.get(gtype,'maintain')
        rate_=round((float(gw)-float(sw))/float(eta)*7,3) if mode_!='maintain' and eta and sw is not None else 0.0
        bud=expn=None; pdate=None   # Nov 26 (native data): no budget or expenditure from another app's nutrition program; the surplus goal comes from the planned rate
        plan.append(dict(mode=mode_, goal_type=gtype, status=gstat, start=todate(gstart).isoformat(), goal_weight=float(gw), start_weight=float(sw) if sw is not None else None,
            eta_days=int(eta or 0), rate_wk=rate_, budget=bud, expenditure=expn, surplus=(bud-expn) if bud is not None and expn is not None else None,
            program_date=pdate.isoformat() if pdate else None, target_from=(os.environ.get('RATE_START') or None), trend=tw_at(END), as_of=END.isoformat(), completed=(gstat=='Completed' and mode_!='maintain')))


# Nov 22 audit (ASM-11, ChatGPT #15): the weekly workout goal and the start of the weekly count were the owner's program (3 a week, Sep 1, 2026).
# The goal is the one the lifter set in their plan (WEEKLY_GOAL, passed by the app), else the personal profile's, else the lifter's own typical week
# (median workouts in the last 12 completed Mon-Sun weeks of training, 1 to 6). The count starts at the plan start or the first workout, whichever is later.
def _weekly_goal():
    global COMMIT_SRC
    try: g=int(float(os.environ.get('WEEKLY_GOAL') or 0))
    except ValueError: g=0
    COMMIT_SRC='plan'
    if g<=0 and PP: g=int(getattr(PP,'COMMIT',0) or 0); COMMIT_SRC='profile'
    if g<=0:
        COMMIT_SRC='typical'   # Nov 22 (integration): the page says when the goal is your usual week rather than one you set
        w0=END-D(days=END.weekday())-D(days=7); f0=min(SESS)
        wks=[sum(1 for x in SESS if w0-D(days=7*i)<=x<=w0-D(days=7*i-6)) for i in range(12) if w0-D(days=7*i-6)>=f0]
        g=round(st.median(wks)) if wks else 3
    return max(1,min(6,g))
COMMIT_SRC='plan'; COMMIT=_weekly_goal()
B0=max(min(SESS), P(plan[0]['start'])) if plan else min(SESS)
E1 = E1_OWN
# Muscle gained (the owner's build projection: an accrual ceiling x stimulus; not in the output). Runs only from the personal profile's MUSCLE_PLAN
# (start, end, goal lb, rate step date) and is skipped when the plan has no weeks, so a plan starting after its end can no longer divide by zero.
muscle=None
_MP=getattr(PP,'MUSCLE_PLAN',None) if PP else None
if _MP:
    B0m=P(_MP.get('start') or B0.isoformat()); B1=P(_MP['end']); MUSCLE_GOAL=float(_MP['goal']); SPLIT=P(_MP.get('split') or _MP['end'])
    _B0s=B0; B0=B0m
    def _rate(day): return (0.8,1.2) if day<SPLIT else (0.5,0.7)   # lb per month, from the project's accrual ceilings
    blocks=[]; s_=B0
    while s_<=B1:
        e_=min(B1, s_+D(days=6)); blocks.append((s_,e_)); s_=e_+D(days=1)
    past_lo=past_hi=0.0; cred_days=0.0; past_days=0; full_past=0.0
    fut=[]
    for a_,b_ in blocks:
        if a_>END:
            fut.append((a_,b_)); continue
        e_=min(b_,END); n_=(e_-a_).days+1
        ns_=sum(1 for x in SESS if a_<=x<=e_)
        cr=min(1.0, ns_/(COMMIT*n_/7))
        lo_,hi_=_rate(a_)
        past_lo+=lo_/30.44*n_*cr; past_hi+=hi_/30.44*n_*cr; full_past+=(lo_+hi_)/2/30.44*n_
        cred_days+=cr*n_; past_days+=n_
    adh=cred_days/past_days if past_days else 0.0   # Nov 22: a history ending before the program start has no past days (backtest A found the crash)
    def _future(cr):
        lo=hi=0.0
        for a_,b_ in fut:
            n_=(b_-a_).days+1; l_,h_=_rate(a_); lo+=l_/30.44*n_*cr; hi+=h_/30.44*n_*cr
        return lo,hi
    fl,fh=_future(1.0); cl,ch_=_future(adh)
    tot_days=(B1-B0).days+1
    full_tot=full_past+(fl+fh)/2   # the whole build at the weekly goal, on the same rate curve
    muscle=None if not blocks or full_tot<=0 else dict(start=B0.isoformat(), end=B1.isoformat(), goal=MUSCLE_GOAL, est_lo=round(past_lo,2), est_hi=round(past_hi,2), est_mid=round((past_lo+past_hi)/2,2),
        path_today=round(MUSCLE_GOAL*full_past/full_tot,2), adherence=round(adh,2),
        full_lo=round(past_lo+fl,1), full_hi=round(past_hi+fh,1), cur_lo=round(past_lo+cl,1), cur_hi=round(past_hi+ch_,1),
        rate_a=list(_rate(B0)), rate_b=list(_rate(SPLIT)), split=SPLIT.isoformat(), commit=COMMIT)
    B0=_B0s

# 'Your usual' everywhere = the last 12 months (method v3), so early fast progress can't set the bar forever as gains naturally slow
USUAL_FROM=END-D(days=365)
# New personal bests in the last 28 days, against your own typical. Nov 20: a best counts only when it clears the old one by more than that lift's own noise band (the bar Unstuck uses), so the tile follows the record rule. Display only: the score never reads it.
def _nbnew(k,ser,day,b,p_):
    """the lift set a new best in the 28 days: past the old best by more than the band, or (Dec 12) a record session whose best set plainly beat the last record's, above the old best"""
    return b>p_*_bar(k) or any(day-D(days=28)<d_<=day and ser[d_]>p_ for d_ in _pr_days(k))
def _nb(day):
    n=tot=0
    for k,ser in E1.items():   # Nov 22 audit: the smoothed estimate, as every other best (was the unsmoothed best set against the smoothed series' band)
        if k in SETUP_EVENTS and any(d_>=SETUP_EVENTS[k][0] for d_ in ser) and len([d_ for d_ in ser if d_>=SETUP_EVENTS[k][0]])<=SETTLE: continue   # still settling
        prior=[v for d_,v in ser.items() if d_<=day-D(days=28)]
        rec=[v for d_,v in ser.items() if day-D(days=28)<d_<=day]
        if not prior or not rec: continue   # only lifts you trained in these 4 weeks: dropped lifts no longer pad the count
        tot+=1; n+= 1 if _nbnew(k,ser,day,max(rec),max(prior)) else 0
    return n,tot
_nbs=[]; _nbd=[]; d_=SEND
while d_>=max(LIVE+D(days=28),USUAL_FROM):
    _nbs.append(_nb(d_)[0]); _nbd.append(d_); d_-=D(days=7)
_cph=seg_at(END)                                   # compare like with like: typical within the current phase (cut, maintenance or surplus)
_nbp=[n_ for n_,dd_ in zip(_nbs,_nbd) if seg_at(dd_)==_cph]
_nbuse=_nbp if len(_nbp)>=6 else _nbs               # a phase needs 6 weeks of history; otherwise fall back to all history
newbests=dict(now=_nb(SEND)[0], of=_nb(SEND)[1], typical=(round(_st.median(_nbuse),1) if _nbuse else None), weeks=len(_nbuse), phase=_cph, scope='phase' if _nbuse is _nbp else 'all')
# Dec 12 (owner: the training tiles "don't really open in complete useful information"): display only, the score never reads these.
# newbests.lifts: each lift _nb counts, its best estimate in the 28 days against its best before them and the bar it had to clear (the same test, so the rows add up to now and of);
# newbests.hist: the weekly counts the usual is the median of. training.days: workout days, last year (the gap and workouts-a-week source);
# training.hard: hard sets in each Monday-to-Sunday week, the same count as the rolling hard sets (hard()), last 26 weeks.
def _nb_rows(day):
    out=[]
    for k,ser in E1.items():
        if k in SETUP_EVENTS and any(d_>=SETUP_EVENTS[k][0] for d_ in ser) and len([d_ for d_ in ser if d_>=SETUP_EVENTS[k][0]])<=SETTLE: continue
        prior=[v for d_,v in ser.items() if d_<=day-D(days=28)]
        rec=[(v,d_) for d_,v in ser.items() if day-D(days=28)<d_<=day]
        if not prior or not rec: continue
        b,bd=max(rec); p_=max(prior)
        out.append(dict(lift=k, new=_nbnew(k,ser,day,b,p_), day=bd.isoformat(), best=round(b,1), prior=round(p_,1), pct=round((b/p_-1)*100,1), bar=round((_bar(k)-1)*100,1)))
    return sorted(out,key=lambda r:(not r['new'],-r['pct']))
newbests['lifts']=_nb_rows(SEND)
newbests['hist']=[[dd_.isoformat(),n_] for dd_,n_ in sorted(zip(_nbd,_nbs))]
_tw0=END-D(days=END.weekday()); _thw=[]
for _ti in range(26):
    _tm=_tw0-D(days=7*_ti)
    if _SS and _tm+D(days=6)<_SS[0]: break
    _thw.append([_tm.isoformat(), round(hard(_tm-D(days=1),min(_tm+D(days=6),END)),1)])
training=dict(days=[x.isoformat() for x in _SS if x>END-D(days=371)], hard=_thw[::-1], week_end=END.isoformat())

# Weekly sessions since Sep 1 (Mon to Sun, completed weeks only)
wk0=B0-D(days=B0.weekday()); wks=[]
while wk0+D(days=6)<END:
    wks.append(sum(1 for x in SESS if wk0<=x<=wk0+D(days=6))); wk0+=D(days=7)
this_wk=sum(1 for x in SESS if wk0<=x<=END)
consistency=dict(weeks=len(wks), hit=sum(1 for w in wks if w>=COMMIT), this_week=this_wk, week_start=wk0.isoformat(), commit=COMMIT, commit_src=COMMIT_SRC)

# Hard sets per week against your cut pace
_cut_days=(_c[1]-(max(_c[0],BASE)-D(days=1))).days if _c else None
_pcl=[p for p in phases if p['phase']=='Cut']; _pll=[p for p in phases if p['phase']=='Last 6 weeks']
_pc=_pcl[0] if _pcl else None; _pl=_pll[0] if _pll else None
sets=dict(now=round(_pl['hard_sets']/(H6/7)) if _pl else None, cut=round(_pc['hard_sets']/(_cut_days/7)) if _pc and _cut_days else None)
sets['pct']=round(100*sets['now']/sets['cut']) if sets.get('cut') and sets.get('now') is not None else None

# Strength efficiency bar: your median 20-day stretch
_eff_all=list({r['end']:r['eff'] for r in rolling if r.get('eff') is not None and not r['light'] and P(r['day'])>=USUAL_FROM}.values())   # one value per distinct window: a rest day repeats the window and must not count again
_cseg=max((a_ for a_,b_,l_ in SEG if l_==_cph and a_<=END), default=END)   # start of the current stretch of this phase
_eff_ph=list({r['end']:r['eff'] for r in rolling if r.get('eff') is not None and not r['light'] and r['phase']==_cph and P(r['day'])>=_cseg}.values())
_eff=_eff_ph if len(_eff_ph)>=6 else _eff_all       # 6 distinct windows in the phase
EFF_SCOPE='phase' if _eff is _eff_ph else 'all'
eff_med=round(_st.median(_eff),3) if _eff else None   # Nov 5: under ~12 weeks there is no efficiency history yet

# Muscle groups: reference line and why a muscle is behind
overall20=round(ch(SEND-D(days=H6),SEND),1)   # 6-week change, all lifts (field name kept for the page)
_mt={}
for m_ in muscles:
    if m_['pct42'] is None or m_['band'] is None or m_['evidence']=='partial': continue
    if overall20-m_['pct42']<=m_['band']: continue          # inside the noise: not a finding
    why=[]
    for l_,c_ in sorted(mus[m_['muscle']],key=lambda t:-t[1]):
        if c_<0.8: continue
        L_=byl[l_]
        if L_['status']=='Returning': why.append(f"{l_} not trained in {L_['days_off']} days")
        elif L_['status']=='Retired' and (L_['days_off'] or 99)<H6: why.append(f"{l_} is out of your program")   # Dec 20: dropped on purpose, still the reason the muscle trails
        elif (L_['pct42'] or 0)<0: why.append(f"{l_} down {abs(L_['pct42']):.1f}%")
    _mt[m_['muscle']]='; '.join(why[:2]) if why else 'Gaining slower than your overall strength'
# Window switch for the muscle card: 6 weeks / this phase / all time. Same lift-noise bands (a change's noise comes from its two
# end readings, not its length); stretches past 6 weeks get 1.2x, since small step errors add up (noise test: all-time 7.8% -> 3.4% false).
def _lvl_at(d): ks=[x for x in lvl if x<=d]; return lvl[max(ks)] if ks else 100.0
def _why_none(k,a,b,L_):
    """why a lift fed nothing to this window: the real reason, so a trained lift is never called untrained"""
    if k not in CORE: return 'not in the score'
    _pz=[x for x in PAUSES.get(k,[]) if x['since']<=b and (x['until'] is None or x['until']>a)]
    if _pz: return 'paused on purpose' + (f" ({_pz[-1]['reason']})" if _pz[-1]['reason'] else '')
    rs=[x for x in (REAL[k] if SETLOG else sorted(E1SYS[k])) if a<x<=b]
    if not rs: return 'not trained in this window'
    if not JOIN.get(k) or all(x<=JOIN[k] for x in rs): return 'still in its first %d sessions' % EXTRA_MIN_SESSIONS
    if L_.get('status')=='Rebuilding': return "back after a break: climbing back to its old level doesn't count"
    ty={e[1] for e in EV.get(k,[]) if a<e[0]<=b}
    if 'rebuild' in ty: return "back after a break: climbing back to its old level doesn't count"
    if 'held' in ty: return 'a big jump waiting for your next session to confirm it'
    if 'settle' in ty: return 'settling after a setup change'
    if 'rebase' in ty: return 'new baseline after a rep-range change'
    if 'base' in ty: return 'new starting point set; its next session can count'
    return 'trained, no scored change yet'
MUS_WIN={}
for _wk,_a in (('6w',SEND-D(days=H6)),('phase',PH_START-D(days=1)),('all',BASE-D(days=1))):
    _days=(SEND-_a).days; _sc=1.0 if _days<=H6 else 1.2
    _ref=(lvl[SEND]/_lvl_at(_a)-1)*100
    _rows=[]
    for m_ in muscles:
        use=[(l,c) for l,c in mus.get(m_['muscle'],[]) if c>=0.5 and l in EV]
        have=[(l,c,_lchg(l,_a,SEND)) for l,c in use]; have=[(l,c,x) for l,c,x in have if x is not None and byl[l]['band42'] is not None and byl[l]['band42']<=30]
        W=sum(c for _,c,_ in have)
        _ser=None
        if W:   # how the muscle's change built up inside this window: same lifts, same weights as the bar, so the last point is the bar
            _ds=sorted({e[0] for l,c,_ in have for e in EV[l] if e[1] in ('count','confirm') and _a<e[0]<=SEND and _joined(l,e[3])})
            _ser=[[(_a+D(days=1)).isoformat(),0.0]]+[[d_.isoformat(), round(sum((math.exp(_lchg(l,_a,d_) or 0)-1)*100*c for l,c,_ in have)/W,1)] for d_ in _ds]
        if not W: _rows.append(dict(muscle=m_['muscle'],v=None,band=None,lifts='')); continue
        v=sum((math.exp(x)-1)*100*c for _,c,x in have)/W; bd=_mband([(l,c,byl[l]['band42']) for l,c,_ in have])*_sc
        if bd>30: v=bd=None
        _rows.append(dict(muscle=m_['muscle'],v=None if v is None else round(v,1),band=None if bd is None else round(bd,1),series=None if bd is None else _ser,lifts=', '.join(f"{l} {c:g}" for l,c,_ in sorted(have,key=lambda t:-t[1])),ev=('partial' if not [1 for _,c,_ in have if c>=0.8] else 'single' if len([1 for _,c,_ in have if c>=0.8])==1 else 'direct')))   # only lifts with counted steps in this window feed the bar, so only they are listed
    _why={}
    for r_,m_ in zip(_rows,muscles):
        if _wk=='all': break   # all time: lifts start on different dates, so a muscle can't be fairly compared with the overall line
        if r_['v'] is None or m_['evidence']=='partial' or _ref-r_['v']<=r_['band']: continue
        why=[]
        for l_,c_ in sorted(mus[m_['muscle']],key=lambda t:-t[1]):
            if c_<0.8 or l_ not in byl: continue
            L_=byl[l_]
            if L_['status']=='Returning': why.append(f"{l_} not trained in {L_['days_off']} days")
            elif L_['status']=='Retired' and (L_['days_off'] or 99)<H6: why.append(f"{l_} is out of your program")
            elif _wk=='6w' and (L_['pct42'] or 0)<0: why.append(f"{l_} down {abs(L_['pct42']):.1f}%")
        _why[m_['muscle']]='; '.join(why[:2]) if why else 'Gaining slower than your overall strength'
    _lr=[]
    for L_ in lifts:
        k=L_['lift']; x=_lchg(k,_a,SEND) if k in EV else None
        if L_['status']=='Rebuilding' and _wk=='6w': x=None
        _lr.append(dict(lift=k, v=None if x is None else round((math.exp(x)-1)*100,1), band=None if L_['band42'] is None else round(L_['band42']*_sc,1),
                        why=_why_none(k,_a,SEND,L_) if x is None else ('too noisy to read yet' if (L_['band42'] or 0)>30 else None), topset=_topset(k,_a if _wk=='6w' else _a+D(days=1),SEND)))
    _pt=[]   # movements over the same window, from the movement's own level (the Index method on its lifts); the last point is the headline
    for p_ in PATS:
        ks_=[k for k in CORE if PATTERN[k]==p_]
        if not ks_ or not PAT_LVL.get(p_) or sum(PW.get(k,0) for k in ks_)<=0: continue   # Nov 22: a movement whose lifts have not joined yet has no window
        L_=PAT_LVL[p_]; kk=sorted(L_); at=lambda d_: L_[max([x for x in kk if x<=d_] or [kk[0]])]
        a0=at(_a); e0=at(SEND)
        if not a0: continue
        ser=[[(_a+D(days=1)).isoformat(),0.0]]; prev=a0
        for d_ in kk:
            if _a<d_<=SEND and abs(L_[d_]-prev)>1e-9: ser.append([d_.isoformat(), round((L_[d_]/a0-1)*100,1)]); prev=L_[d_]
        bd_=_band(_bandkeys(ks_),{k:PW[k] for k in ks_},n=7)*_sc
        _pt.append(dict(pattern=p_, v=round((e0/a0-1)*100,1), band=round(bd_,1), series=ser if len(ser)>1 else None))
    MUS_WIN[_wk]=dict(start=(_a+D(days=1)).isoformat(), days=_days, ref=round(_ref,1), rows=_rows, why=_why, lifts=_lr, patterns=_pt)
_p42=pace(lvl,SEND,42); _p20=pace(lvl,SEND,20)
# how this window's change compares with your own history (percent change of the Index over the last n days)
def _dctx(n):
    pts=[(x,(lvl[x]/lvl[x-D(days=n)]-1)*100) for x in sorted(lvl) if x-D(days=n)>=BASE and x>=USUAL_FROM]
    ph=[v for x,v in pts if seg_at(x)==_cph and seg_at(x-D(days=n))==_cph]
    use,scope=(ph,'phase') if len(ph)>=42 else ([v for _,v in pts],'all')
    q=lambda p_: sorted(use)[min(len(use)-1,int(len(use)*p_))]
    return dict(days=n, now=round((lvl[SEND]/lvl[SEND-D(days=n)]-1)*100,2), q1=round(q(.25),2), med=round(q(.5),2), q3=round(q(.75),2), n=len(use), scope=scope, phase=_cph)
def _dctx_safe(n):
    try: return _dctx(n)
    except (KeyError, ValueError, ZeroDivisionError, _st.StatisticsError): return None   # Nov 5: fewer than n days of history
DELTA_CTX={str(n):_dctx_safe(n) for n in (7,28)}

_hist42=[pace(lvl,x,42) for x in sorted(lvl) if x>=max(LIVE+D(days=42),USUAL_FROM) and pace(lvl,x,42) is not None]
_band_all=_band(_bandkeys(list(CORE)),PW,cal=CAL_INDEX)
def _lab(v,b): return 'up' if v is not None and v>b else ('down' if v is not None and v<-b else 'flat')
patterns=[]
for p in PATS:
    ks=[k for k in CORE if PATTERN[k]==p]
    if not ks:   # no lift for this movement in the export: shown as unavailable; the Index spreads its share over the movements you do train
        _pn=[n for k,n in globals().get('PENDING_LIFTS',[]) if PATTERN.get(k)==p]   # Nov 22: lifts still short of their 5 sessions; their best count shows how close the movement is to joining
        patterns.append(dict(pattern=p, available=False, joining=bool(_pn), best_n=min(EXTRA_MIN_SESSIONS, max(_pn)) if _pn else 0, pace42=None, band=None, label='none', total=None, lifts=[])); continue
    wts={k:PW[k] for k in ks}
    if sum(wts.values())<=0:   # Nov 22: the movement has lifts but none has its 5 sessions yet: it has not joined the Index (was a division by zero)
        patterns.append(dict(pattern=p, available=False, joining=True, best_n=min(EXTRA_MIN_SESSIONS, max(len(REALG.get(k,[])) for k in ks)), pace42=None, band=None, label='none', total=None, lifts=[])); continue
    v=pace(PAT_LVL[p],SEND,42); bd=_band(_bandkeys(ks),wts)
    patterns.append(dict(pattern=p, pace42=round(v,2) if v is not None else None, band=round(bd,2), label=_lab(v,bd),
        total=round(PAT_LVL[p][END]-100,1), lifts=[dict(lift=k, share=round(wts[k]/sum(wts.values())*100), muscles=dict(MUSCLE_TABLE.get(k) or {})) for k in ks]))   # muscles: the table the Index weights use, so the movement sheet can show where each lift's weight lands
# Dec 20 (owner): the dashboard replays how the four movements stood against each other over the last six weeks. Each row is the same 6-week pace()
# on the movement's own level, read as of a day one week apart, oldest first, the last row being today's pace42. Nothing new is estimated and no number reads it back.
PATTERN_HIST=[]
for _w in range(5,-1,-1):
    _hd=SEND-D(days=7*_w); _hp={x['pattern']:pace(PAT_LVL[x['pattern']],_hd,42) for x in patterns if x.get('available',True) and x['pace42'] is not None}
    if _hp and all(v_ is not None for v_ in _hp.values()): PATTERN_HIST.append(dict(day=_hd.isoformat(), pace={k_:round(v_,2) for k_,v_ in _hp.items()}))
if len(PATTERN_HIST)<3: PATTERN_HIST=[]   # under three weeks there is no movement to show
# Dec 20 (owner: "as we scrub, the shapes should morph to where they were"): the same reading weekly across the whole history, so the hero scrub can redraw the shape
# for any day it lands on. Walks back from today one week at a time while every movement in the shape still has a 6-week pace; oldest first. Read only by the dashboard.
PATTERN_DAYS=[]
_live=[x['pattern'] for x in patterns if x.get('available',True) and x['pace42'] is not None]
for _w in range(0,160):
    _hd=SEND-D(days=7*_w); _hp={k_:pace(PAT_LVL[k_],_hd,42) for k_ in _live}
    if not _hp or any(v_ is None for v_ in _hp.values()): break
    PATTERN_DAYS.append(dict(day=_hd.isoformat(), pace={k_:round(v_,2) for k_,v_ in _hp.items()}))
PATTERN_DAYS.reverse()
if len(PATTERN_DAYS)<3: PATTERN_DAYS=[]
# Dec 20 (owner: "pause on whatever date ... click one of the movement tiles and see all of the exercises that are ranked within that date"; "reconsider the tabs themselves
# so that you don't have to have two different user experiences"): the movement page can read any of its periods (6 weeks, this phase, all time) to any end date, not only
# today, from two compact exports. lift_steps: each lift's counted steps (the log changes _lchg sums), so a lift's change over (a, b] is exp(sum)-1 for any a, b.
# pattern_level: each movement's level at every day it moved (the Index method on its lifts), so its change and its chart over any window are a ratio of two readings.
# Today's page numbers (mus_win) are these same sums for b = SEND; tests/engine_audit_check.py rebuilds them from the exports to hold the two together.
LIFT_STEPS={k:[[e[0].isoformat(),round(e[2],6)] for e in EV[k] if e[1] in ('count','confirm') and _joined(k,e[3])] for k in sorted(CORE) if k in EV}
LIFT_STEPS={k:v for k,v in LIFT_STEPS.items() if v}
PATTERN_LEVEL={}
for _p in PATS:
    _L=PAT_LVL.get(_p)
    if not _L: continue
    _kk=sorted(_L); _o=[[_kk[0].isoformat(),round(_L[_kk[0]],5)]]; _pv=_L[_kk[0]]
    for _d in _kk[1:]:
        if abs(_L[_d]-_pv)>1e-9: _o.append([_d.isoformat(),round(_L[_d],5)]); _pv=_L[_d]
    PATTERN_LEVEL[_p]=_o
_avail=[x for x in patterns if x.get('available',True)]
if _avail:
    _lag=min(_avail,key=lambda x:x['pace42'] if x['pace42'] is not None else 99)
    _lagk=[l for l in lifts if l['pattern']==_lag['pattern']]
    _lagk=[l for l in _lagk if l['status'] not in ('Retired','Paused')] or _lagk   # never blame a lift that is retired or paused on purpose
    _lagk=min(_lagk,key=lambda l:(l['status']!='Stalled', l['status']!='Returning', l['pct_wk'] if l['pct_wk'] is not None else 0))
else:   # Nov 22: no movement has joined yet (the app does not score this case; kept safe for imports and tests)
    _lag=dict(pattern=None, pace42=None, band=None, label='none'); _lagk=dict(lift=None, status=None)
# only call a movement lagging when it is clearly behind: not rising, or trailing the others' median by more than its noise
_oth=[x['pace42'] for x in patterns if x is not _lag and x['pace42'] is not None]
_LAG_REAL = _lag['pace42'] is not None and (_lag['label']!='up' or (_oth and st.median(_oth)-_lag['pace42']>_lag['band']))
# --- north star: level, the tier ladder across the ranked lifts, and a 12-week still-climbing check
_p84=pace(lvl,SEND,84); _b84=_band(_bandkeys(list(CORE)),PW,84,cal=CAL_INDEX); _bl=(((1+_band_all/100)**(H6/7))-1)*100
_pk=max(lvl.values()); _pkd=max(d_ for d_,v_ in lvl.items() if v_>=_pk-1e-9)
_tier_i=[min(4,int(r_['pos'])) for r_ in rank_lifts]
_imin=min(_tier_i) if _tier_i else 4
if _tier_i and _imin<4:
    _below=[r_ for r_,i_ in zip(rank_lifts,_tier_i) if i_==_imin]
    _wk=[r_['weeks_to_next'] for r_ in _below]
    _bn=max(_below,key=lambda r_:((r_['weeks_to_next'] or 0), (r_['to_next_lb'] or 0)/max(r_['you'],1))) if all(w_ is not None for w_ in _wk) else max(_below,key=lambda r_:(r_['to_next_lb'] or 0)/max(r_['you'],1))   # same lift that sets the ETA; else biggest % gap
    ladder=dict(tier=TIERS[_imin+1], from_tier=TIERS[_imin], progress=round(sum(max(0,min(1,r_['pos']-_imin)) for r_ in rank_lifts)/len(rank_lifts),3),
        n_total=len(rank_lifts), n_left=len(_below), bottleneck=_bn['lift'], bottleneck_lb=_bn['to_next_lb'], bottleneck_pct=round(100*(_bn['to_next_lb'] or 0)/max(_bn['you'],1),1),
        eta=(END+D(days=7*max(_wk))).isoformat() if all(w_ is not None for w_ in _wk) else None,
        lifts=[dict(lift=r_['lift'], you=r_['you'], level=r_['level'], to_next_lb=r_['to_next_lb'], weeks=r_['weeks_to_next']) for r_ in rank_lifts])
else:
    ladder=dict(tier=None, progress=1.0, n_total=len(rank_lifts), n_left=0, lifts=[])
# --- ladder progress through time: where the dot on the hero arc sat on past days (same tier scale as today), so the gauge can show motion
def _ladder_at(day):
    bw=tw_at(day) or _BW0; age=(day-BDAY).days/365.25; out=[]
    if not rank_lifts: return None
    for r_ in rank_lifts:
        k=r_['lift']; ser={d_:v_ for d_,v_ in E1_RANK.get(k,{}).items() if d_<=day}
        if not ser: return None
        you=max(v_ for d_,v_ in sorted(ser.items())[-3:]); th=[round(x) for x in _thr(k,bw,age)]
        i=max([j for j,t in enumerate(th) if you>=t],default=-1)
        pos=4.0 if i==4 else (0.0 if i<0 else i+(you-th[i])/(th[i+1]-th[i]))
        out.append(max(0,min(1,pos-_imin)))
    return sum(out)/len(out)
LADDER_HIST={}
_d=END
while _d>=BASE:
    _v=_ladder_at(_d)
    if _v is not None: LADDER_HIST[_d]=_v
    _d-=D(days=7)
_was=_ladder_at(END-D(days=28)); _now=_ladder_at(END)
_deltas=[LADDER_HIST[x]-LADDER_HIST[x-D(days=28)] for x in LADDER_HIST if x-D(days=28) in LADDER_HIST and x>=USUAL_FROM]
_usual=_st.median(_deltas) if _deltas else None
LADDER_MOTION=dict(was=round(_was,3) if _was is not None else None, now=round(_now,3) if _now is not None else None,
    usual=round(_was+_usual,3) if (_was is not None and _usual is not None) else None, usual_delta=round(_usual,3) if _usual is not None else None,
    n=len(_deltas), window_days=28)
# best sessions: the five biggest one-day Build Index gains, and the lifts that drove each
def _bset(k,src):
    ss=(globals().get('WSETS') or {}).get((k,src))
    if not ss: return None
    _e=lambda t: t[0]*(1+EFFN(max(0,t[1]+min(max(t[2],0),2)))/30); raw=(globals().get('RAWBEST') or {}).get(k,{}).get(src)
    w,r,i=min(ss,key=lambda t:(round(abs(_e(t)-raw),6),-t[0],-t[1],t[2])) if raw is not None else max(ss,key=lambda t:(round(_e(t),6),t[0],t[1],-t[2]))   # Nov 22 audit (ChatGPT #13): the set the score used, never a held typo
    return dict(wt=_shown(k,w,src), reps=r, each=_each(k,src))
_bd=[]
for _d_,_p_ in DAYPARTS.items():
    _pv=lvl.get(_d_-D(days=1))
    if not _pv or _nact(_d_)<MIN_BREADTH: continue
    _g_=(lvl[_d_]/_pv-1)*100
    def _origin(k,d0):   # a confirmed jump belongs to the session where it first appeared (the held one)
        ev=EV[k]; i=next((j for j,e in enumerate(ev) if e[0]==d0),None)
        if i is None or ev[i][1]!='confirm': return d0
        j=i-1
        while j>=0 and ev[j][1]=='held': j-=1
        return ev[j+1][3] if j+1<i else d0
    _p2=[(k,c,src) for k,c,src in _p_ if _origin(k,_d_)>=BASE]   # gains first seen before the Index started don't count as a best session
    if not _p2: continue
    _g_=(math.exp(sum(c for _,c,_ in _p2))-1)*100
    _lifts=sorted([dict(lift=k, pct=round((math.exp(c)-1)*100,2), set=_bset(k,src)) for k,c,src in _p2 if c>0], key=lambda x:-x['pct'])[:3]
    _pos=[c for _,c,_ in _p2 if c>0]
    if len(_pos)<2 or max(_pos)>sum(_pos)*2/3: continue   # Nov 6: a best session is broad. One lift carrying 2/3+ of the day (often a bounce back from a light session) is not a best session
    _bd.append(dict(day=_d_.isoformat(), gain=round(_g_,2), phase=seg_at(_d_), lifts=_lifts))
BEST_DAYS=sorted(_bd,key=lambda x:-x['gain'])[:5]

# --- every workout day and what it did to the Index (Nov 4): feeds the Sessions page
def _orig2(k,d0):
    ev_=EV[k]; i=next((j for j,e in enumerate(ev_) if e[0]==d0),None)
    if i is None or ev_[i][1]!='confirm': return None
    j=i-1
    while j>=0 and ev_[j][1]=='held': j-=1
    return ev_[j+1][3] if j+1<i else None
def _sessions():
    out=[]
    for d_ in sorted(x for x in (LOGDATES if SETLOG else set(SESS)) if BASE<=x<=END):
        pv=lvl.get(d_-D(days=1)); cu=lvl.get(d_)
        if not cu: continue
        parts=DAYPARTS.get(d_,[]); rows=[]; seen=set()
        for k,c,src in sorted(parts,key=lambda t:-abs(t[1])):
            seen.add(k); o=_orig2(k,d_)
            _ix=next((j for j,e in enumerate(EV[k]) if e[0]==d_),None); _nt=('confirms the %s jump'%_md(o)) if o and o!=d_ else None
            if _ix and _ix>0 and EV[k][_ix][1]=='count' and EV[k][_ix-1][1]=='rebuild': _nt='comeback window over: '+('past your pre-break level' if c>0 else 'the gap to your pre-break level now counts')
            if not _nt and _prob(k,src)<1: _nt='half weight: session %d of %d while you learn the lift'%(_ORD.get((k,src),0),PROBN)
            rows.append(dict(lift=k,pct=round((math.exp(c)-1)*100,2),set=_bset(k,src),note=_nt))
        idle=[]
        for k in CORE:
            if d_ not in REAL[k] or k in seen: continue
            es=[e for e in EV[k] if e[3]==d_]; ty=es[-1][1] if es else None
            if ty is None: why='an easy session (every set 4+ reps from failure), not a strength test, so not scored' if (k,d_) in globals().get('EASY',()) else 'fewer than 2 working sets, so not scored'
            elif ty in ('count','confirm') and (not JOIN.get(k) or d_<=JOIN[k]): why='in its first %d sessions, not in the score yet' % EXTRA_MIN_SESSIONS
            elif ty=='settle': why='settling in (new lift or setup change), not counted yet'
            elif ty=='rebuild':   # Dec 9 (owner: a session level with the old mark read as a lost record): say when it is already back
                _tg=RB_TGT.get((k,d_)); why=('back after a break and level with your pre-break mark; only strength past it counts' if _tg and es[-1][4]>=_tg*0.995 else 'back after a break; climbing to its old level does not count')
            elif ty=='held': why='big jump, held until your next session confirms it'
            elif ty=='paused': why='paused on purpose'
            elif ty=='base': why='starting point set'
            elif ty=='rebase': why='new baseline set'
            else: why='no net change counted'
            idle.append(dict(lift=k,why=why,set=_bset(k,d_)))
        out.append(dict(day=d_.isoformat(),gain=round((cu/pv-1)*100,3) if pv else 0.0,level=round(cu,4),n=_nact(d_),phase=seg_at(d_),lifts=rows,idle=idle))   # Dec 7: 4 places, not 2: the finish sheet rounds again to 1, and 121.948 -> 121.95 -> "122.0" disagreed with the dial's 121.9
    return out
SESSIONS=_sessions()
# --- guardrails: speed only earns gold when it is not bought with fast weight gain, and deload weeks are recovery, not failure
def _wrate(d):
    a=d-D(days=42)
    return (TW[d]-TW[a])/6 if (d in TW and a in TW) else None
def _wcap(d):
    pl=plan[0] if plan else None
    if pl and pl.get('mode')=='build' and pl.get('rate_wk') and d>=P(pl['start']): return 2*pl['rate_wk']   # twice your plan's weekly gain
    return 0.005*TW.get(d,_BW0)   # no plan: 0.5% of bodyweight a week, the top of the usual lean-gain range
def _wok(d,ph):
    if ph!='Surplus': return True
    r=_wrate(d); return r is None or r<=_wcap(d)
def _deload(w0):
    """a Mon-Sun week that is a deload: still training (you train the week after), hard sets per workout at or under 60% of the 4 weeks before.
    Nov 22 audit (ChatGPT #11): per workout, so a week still in progress is not compared with whole weeks (an ordinary week read 'deload' on Tuesday
    and normal by Sunday), and a once-a-week lifter can have one (it needed 2 workouts in the week)."""
    n=sum(1 for x in SESS if w0<=x<=w0+D(days=6)); nxt=sum(1 for x in SESS if w0+D(days=7)<=x<=w0+D(days=13))
    pn=sum(1 for x in SESS if w0-D(days=28)<=x<w0); b=hard(w0-D(days=29),w0-D(days=1))/pn if pn else 0
    return n>=1 and (nxt>=1 or w0+D(days=13)>END) and b>0 and hard(w0-D(days=1),w0+D(days=6))/n<=0.6*b
# --- speed: this 6-week pace as a percentile of your own 6-week paces in the same phase (trailing 12 months); the hero arc. Middle = your usual.
# a 6-week window only speaks for a phase when at least two thirds of its days were in that phase (Nov 2: the June surplus windows were 65% spring cut)
PURE={}
for _r in rolling:
    _e=P(_r['day']); PURE[_r['day']]=sum(1 for _k in range(42) if seg_at(_e-D(days=_k))==_r['phase'])/42
def _pure(r_): return PURE.get(r_['day'],0)>=2/3
def _indep(rows):
    # audit #10: one row per independent 6-week window (rows 42+ days apart, newest first). Daily windows share 41 of 42 days, so counting them as separate weeks overstates the evidence.
    out=[]; last=None; ends=set()
    for r_ in sorted(rows,key=lambda r:(r.get('end') or r['day'],r['day']),reverse=True):
        d_=dt.date.fromisoformat(str(r_.get('end') or r_['day'])[:10])   # Nov 22 audit (ChatGPT #10): spaced by the window's real end (its last workout), not the display day: two display days 42 apart could hold windows ending one day apart
        if r_.get('end') in ends: continue   # audit: during a layoff every day repeats the same anchored window; count it once
        if last is None or (last-d_).days>=42: out.append(r_); last=d_; ends.add(r_.get('end'))
    return out
def _allmax(pred): return max([r_['gain_wk'] for r_ in rolling if r_['gain_wk'] is not None and pred(r_)], default=None)   # Nov 22 audit: "your best" is the best of every earlier window, not of the spaced-out sample the percentile uses (a sample can skip the best one and call a record)
def _pool(pred): return [r_['gain_wk'] for r_ in _indep([r for r in rolling if r['gain_wk'] is not None and pred(r)])]   # audit #14: the hero speed and the record-pace trophy draw their bar from this one pool
POOL_MIN=3   # independent 6-week windows needed before a percentile is shown
def _clears(v,best,band=None):
    """Nov 13: one rule for every record claim (pace, phase, comeback, unstuck, the gauge). A new best counts only when it beats the old best by more than the noise band of that measure; inside the band it is level with it, not a record, and the chase stays open until the band is cleared. A single heavier set is still a PR: that is a measured set, not a rate."""
    return v is not None and best is not None and v>best+(_band_all if band is None else band)
_dd=lambda x: P(x) if isinstance(x,str) else x
def _phase_pools(cur,cbasis,cpool,a,all12):
    """Dec 17 (owner: "the pace phasing should be better identified"): the usual of every phase, not only the current one, so the pace chart draws each stretch against its own
    phase and a scrubbed past day ranks among stretches of the phase it was in. Same rule as the gauge: independent 6-week windows at least two thirds in that phase, last 12 months,
    else that phase's whole history; 'all' is every phase, the fallback. The current phase reuses the gauge's own pool. Additive: no number the gauge shows changes."""
    out={}
    for ph_ in sorted({r_['phase'] for r_ in rolling if r_.get('phase')}):
        if ph_==cur: b_,pl=cbasis,cpool
        else:
            p12=_pool(lambda r_,q=ph_: r_['day']>=a and r_['phase']==q and _pure(r_)); pal=_pool(lambda r_,q=ph_: r_['phase']==q and _pure(r_))
            b_,pl=('phase',p12) if len(p12)>=POOL_MIN else ('phase_all',pal)
        if len(pl)>=POOL_MIN and b_!='all': out[ph_]=dict(basis=b_, n=len(pl), median=round(st.median(pl),2), pool=[round(x,3) for x in sorted(pl)])
    if len(all12)>=POOL_MIN: out['all']=dict(basis='all', n=len(all12), median=round(st.median(all12),2), pool=[round(x,3) for x in sorted(all12)])   # a phase without 3 windows of its own reads against every phase, as the gauge does
    return out
def _speed():
    ph=seg_at(END); a=max(LIVE+D(days=42),USUAL_FROM).isoformat()
    cs=(SEG[-1][0] if SEG and SEG[-1][2]==ph else END).isoformat()   # the current stretch never sets its own bar
    if len(SEG)<=1: cs=(END-D(days=42)).isoformat()   # Nov 6: one segment (no weight history, e.g. logging in the app only): compare against everything before the current 6 weeks, or speed and the gold arc never appear
    _f12=lambda r_: r_['day']<cs and r_['day']>=a and r_['phase']==ph and _pure(r_); _fall=lambda r_: r_['day']<cs and r_['phase']==ph and _pure(r_); _fa12=lambda r_: r_['day']<cs and r_['day']>=a
    same12=_pool(_f12); sameall=_pool(_fall); all12=_pool(_fa12)
    basis,pool,_fb=('phase',same12,_f12) if len(same12)>=POOL_MIN else ('phase_all',sameall,_fall) if len(sameall)>=POOL_MIN else ('all',all12,_fa12)
    if len(pool)<POOL_MIN: return None
    _best=max(max(pool),_allmax(_fb))
    p=_p42; pct=(sum(1 for x in pool if x<p)+0.5*sum(1 for x in pool if x==p))/len(pool); med=st.median(pool)
    state='above' if p-med>_band_all else 'below' if med-p>_band_all else 'usual'
    _pc=lambda v: sum(1 for x in pool if x<v)/len(pool)
    wr=_wrate(END); wf=not _wok(END,ph); w0=END-D(days=END.weekday()); dl=_deload(w0) if (END-w0).days>=2 else _deload(w0-D(days=7))
    return dict(phase=ph, basis=basis, n=len(pool), pct=round(pct,3), pace=round(p,2), median=round(med,2), band=round(_band_all,2), state=('usual' if dl and state=='below' else state), record=_clears(p,_best) and not wf and not dl, chase=(p>_best-_band_all and not _clears(p,_best)) and not wf and not dl, best=round(_best,2), need=round(_best+_band_all,2),
        wfast=wf, wrate=None if wr is None else round(wr,2), wcap=round(_wcap(END),2), deload=dl, usual_lo=round(_pc(med-_band_all),3), usual_hi=round(_pc(med+_band_all),3),
        pool=[round(x,3) for x in sorted(pool)], since=cs, phase_pools=_phase_pools(ph,basis,pool,a,all12))   # Nov 23 (owner: a gauge you can scrub): the comparison pool itself, so the dashboard can place any past day's pace on the same dial the same way (rank among these stretches). Additive: no number above changes
SPEED=_speed()
_r2=lambda v,n=2: None if v is None else round(v,n)   # Nov 5: under ~13 weeks the pace figures do not exist yet
v3=dict(rolling_from=(LIVE+D(days=H6)).isoformat(),   # Nov 22 audit (CONS-03): the first day of the Strength per week series (rolling); before it the chart has no rows although pace42 can exist
    best_days=BEST_DAYS, pace42=_r2(_p42), pace20=_r2(_p20), band42=_r2(_band_all), label=('early' if _p42 is None else _lab(_p42,_band_all)),
    median42=(round(st.median(_hist42),2) if _hist42 else None), total=round(lvl[END]-100,1), patterns=patterns,
    level=round(lvl[END],1), peak=round(_pk,1), peak_day=_pkd.isoformat(), band_level=round(_bl,1), pace84=(round(_p84,2) if _p84 is not None else None), band84=(round(_b84,2) if _b84 is not None else None), label84=('early' if _p84 is None else 'paused' if (END-SEND).days>=42 else _lab(_p84,_b84)), delta_ctx=DELTA_CTX, speed=SPEED, ladder=ladder, motion=LADDER_MOTION,   # Nov 5: label84 'paused' = no training for 6+ weeks (returning users)
    lagging=dict(pattern=_lag['pattern'], lift=_lagk['lift'], status=_lagk['status']) if _LAG_REAL else dict(pattern=None, lift=None, status=None),
    pattern_hist=PATTERN_HIST,
    pattern_days=PATTERN_DAYS, lift_steps=LIFT_STEPS, pattern_level=PATTERN_LEVEL,
    weights={k:round(v*100,1) for k,v in PW.items()},
    method=dict(version=3, changelog=['v3 (Nov 2026): one muscle table on a 1 / 0.5 scale drives the Index weights and the muscle view; weights locked per quarter so new data cannot rewrite closed quarters; every lift counts only after its 5th session (8 sessions at half weight after that); reps past 10 earn half credit (Nov 4); no lift carries more than 12.5% of a day Index; your usual = the last 12 months'], estimator=ESTIMATOR, eff_cap=EFF_CAP, smooth=EW_A, extra_min_sessions=EXTRA_MIN_SESSIONS, pending=globals().get('PENDING_LIFTS',[])), rules=dict(min_sets=MIN_SETS, rep_band=REP_BAND, stale_days=STALE_DAYS, settle=SETTLE, hold_sigma=(HOLD_SIGMA if math.isfinite(HOLD_SIGMA) else None)))   # None = no hold; Infinity is not valid JSON in the browser
if not any(p['phase']=='Last 6 weeks' for p in phases): phases+=[prow('Last 6 weeks',max(BASE,SEND-D(days=H6)).isoformat(),SEND.isoformat())]   # Nov 5: with under 12 weeks of history, use whatever exists of the last 6 weeks
_lw=[p for p in phases if p['phase']=='Last 6 weeks'][0]
_hw=_lw['hard_sets']/(H6/7)
_tot_noise=((1+_band_all/100)**(H6/7)-1)*100
_eb=round(_tot_noise/(_lw['eff_den']/10),3) if _lw.get('eff_den') else None
_ev=_lw['eff_sets']
effx=dict(idle=(END-SEND).days, now=_ev, median=eff_med, scope=EFF_SCOPE, phase=_cph, n_days=len(_eff), band=_eb, hard_wk=round(_hw,1), min_wk=EFF_MIN_WK,
    label=None if _ev is None or _eb is None or eff_med is None or (_hw<EFF_LIGHT_WK) else ('above' if _ev-eff_med>_eb else 'below' if _ev-eff_med<-_eb else 'typical'), pace_up=bool(_p42 is not None and _hist42 and _p42>st.median(_hist42)), ramp=bool(len(rolling)>7 and rolling[-1]['sets']>1.15*rolling[-8]['sets']))
# --- next up: which lifts to hit, what to beat, and what is actually worth it (all from this export)
TYP_MIN=84     # and only once it has 12 weeks of scored history, so one early spurt can't become the bar (backtest: false flags 2.3%->1.3% on fading gains, real stalls caught as often)
TYP_DAYS=112   # "usual pace" = this lift's 6-week changes over the last 16 weeks, so beginner-phase gains don't set the bar forever
def _hist_pct(k):
    out=[]; d=max(LIVE+D(days=H6),SEND-D(days=TYP_DAYS))
    while d<=SEND:
        l=_lchg(k,d-D(days=H6),d)
        if l is not None: out.append(l)
        d+=D(days=1)
    return out
def _sib_recent(k, within=14):
    """the family sibling trained most recently within `within` days (same movement, same main muscles), or None"""
    f=FAMILY_MAP.get(k)
    if not f: return None
    best=None
    for j,fj in FAMILY_MAP.items():
        if j==k or fj!=f or j not in byl or not byl[j].get('last_session'): continue
        dj=dt.date.fromisoformat(byl[j]['last_session'])
        if (END-dj).days<=within and (best is None or dj>best[1]): best=(j,dj)
    return best[0] if best else None
NEXTUP=[]
_rirs=[v for v in TOPRIR.values()]
for k in ORDER:
    L_=byl[k]; h_=_hist_pct(k); typ=(math.exp(st.median(h_))-1)*100 if len(h_)>=TYP_MIN else None; cur=L_['pct42']
    last=max((d_ for (kk,d_) in _top if kk==k),default=None); top=_top.get((k,last)) if last else None
    lever=None; tier=3
    if k in PAUSED:
        why='Paused on purpose'
    elif L_['status']=='Settling':
        why='New lift, settling in' if (k not in SETUP_EVENTS or 'new lift' in str(SETUP_EVENTS[k][1])) else 'Settling after a setup change'   # Nov 22 audit (CONS-11): a brand-new lift is not a setup change
    elif L_['status']=='Returning' and _sib_recent(k):
        # Nov 20 (owner: "what if I'm doing other movements that train the same muscle?"): a variant you swapped for one in the same family
        # (same movement, same main muscles) is not overdue; the family's slot is being trained
        why=f"Swapped for {_sib_recent(k)}"
    elif L_['status']=='Returning':
        tier=0; lever=PW[k]*(typ or 0); why=f"{L_['days_off']} days off. It drops out of the score at {STALE_DAYS} days; one hard session puts it back." if L_['days_off']<STALE_DAYS else f"{L_['days_off']} days off, so it is out of the score. One hard session puts it back."
    elif L_['status']=='Stalled':
        tier=1; lever=PW[k]*max(0,(typ or 0)-(cur or 0)); why=L_['tip']
    elif typ is not None and cur is not None and typ-cur>L_['band42'] and cur<=L_['band42']:   # behind its usual pace AND not clearly gaining
        tier=2; lever=PW[k]*(typ-cur); why=f"{typ-cur:.0f}% under its own usual 6-week gain, beyond the noise."
    elif cur is None:
        why="No scored change in the window."
    elif cur-typ>L_['band42'] if typ is not None else False:
        why=f"{cur:+.1f}% in 6 weeks, ahead of its usual pace"
    else:
        why=f"{cur:+.1f}% in 6 weeks"
    NEXTUP.append(dict(lift=k, pattern=L_['pattern'], weight_pct=L_['weight_pct'], tier=tier, why=why, lever=None if lever is None else round(lever,2), gap=round(cur-typ,2) if (cur is not None and typ is not None) else 0,
        beat_wt=_shown(k,top[0],last) if top else None, beat_reps=top[1] if top else None, each=_each(k,last), last=last.isoformat() if last else None))
# accessories (outside the score): same card, beat = last session's best set; flagged only when they have gone cold
def _acc_best(ex,kind,d_):
    best=None
    for w_,r_,ri_ in ACCS.get((ex,d_),[]):
        if not r_: continue
        v=(r_+(ri_ or 0)) if kind=='reps' else w_*(1+(r_+(ri_ or 0))/30)
        if best is None or v>best[0]: best=(v,w_,r_)
    return best
for nm,(ex,kind) in ACC.items():
    L_=byl.get(nm)
    if not L_: continue
    last=dt.date.fromisoformat(L_['last_session']); bst=_acc_best(ex,kind,last); cur=L_['pct42']
    if L_['status']=='Returning': tier=0; why=f"{L_['days_off']} days off. Not in the score, but the muscle goes untrained."
    else: tier=3; why=(f"{cur:+.1f}% in 6 weeks" if cur is not None else 'Tracking')+'; not in the score'
    NEXTUP.append(dict(lift=nm, pattern='Accessory', weight_pct=0, tier=tier, why=why, lever=None, gap=0,
        beat_wt=None if kind=='reps' or not bst else bst[1], beat_reps=bst[2] if bst else None, unit=kind, last=last.isoformat()))
NEXTUP.sort(key=lambda r:(r['tier'], -(r['lever'] or 0), r.get('gap') or 0, -r['weight_pct']))
_n01=sum(1 for v in _rirs if v<=1)
rir_note=dict(share=round(100*_n01/len(_rirs)) if _rirs else None, n=len(_rirs))
_act=[r['lift'] for r in NEXTUP if r['tier']<3]
NEXTUP=dict(items=NEXTUP, rir=rir_note, fix=_act)
# --- Bulk check (Nov 2026): one verdict for a surplus. Weight rate vs plan, logged intake vs expenditure (water check), 6-week strength vs its noise band.
# Backtest and thresholds: BACKTEST_PERLB_NOV1.md. Quiet before day 21 of a surplus. The "above plan" branch had no history to validate, so it names no calorie number.
def _bulk():
    cs=max(SEG[-1][0],BASE); ph=SEG[-1][2]; days_in=(END-cs).days
    NEED=int(os.environ.get('BULK_NEED','21'))   # test hook only; the shipped value is 21 days
    out=dict(state='idle', phase=ph, days_in=days_in, need=NEED, start=cs.isoformat(), verdict=None, rate=None, plan_rate=None, mult=None, implied=None, strength6=None, band6=None)
    if ph!='Surplus': return out
    if days_in<NEED: out['state']='wait'; return out
    a=END-D(days=21)
    if a not in TW or END not in TW: return out
    rate=(TW[END]-TW[a])/3
    lg=[x for x in (END-D(days=i) for i in range(21)) if is_logged(x) and x in EF]   # Nov 26: Fuel's expenditure, as everywhere else (was MacroFactor's sheet; on the owner's year the water verdict matched on 344 of 344 days)
    implied=st.mean(KCAL[x]-EF[x] for x in lg)*7/3500 if len(lg)>=14 else None
    pr=plan[0]['rate_wk'] if plan and plan[0].get('mode')=='build' and plan[0].get('rate_wk') else None   # lb/wk from the MacroFactor gain goal
    mult=rate/pr if pr else None
    g6=ch(END-D(days=H6),END) if END-D(days=H6)>=BASE else None
    if g6 is None: return out
    water=implied is not None and rate>0.8 and rate>2*max(implied,0.3)
    up=g6>_bl
    verdict='water' if water else 'above' if (mult is not None and mult>2) else 'ontrack' if up else 'training'
    out.update(state='ready', verdict=verdict, rate=round(rate,2), plan_rate=None if pr is None else round(pr,2), mult=None if mult is None else round(mult,1),
               implied=None if implied is None else round(implied,2), strength6=round(g6,1), band6=round(_bl,1), strength_up=bool(up))
    return out
BULK=_bulk()
# --- trophies: earned for things you control (streaks, logging) and for real, permanent milestones. Computed over the whole history, so they backfill.
LEGACY_LEVELUPS=[]
# <personal>
if PROFILE=='personal':
    LEGACY_LEVELUPS=[('2026-10-15','Smith squat','Intermediate','Squat',2),('2026-08-03','Incline press (Smith)','Intermediate','Incline',2),('2026-05-28','Hammer curl','Advanced','Hammer curl',3),
        ('2026-04-24','Romanian deadlift','Intermediate','RDL',2),('2026-04-01','Smith squat','Novice','Squat',1),('2026-02-16','Romanian deadlift','Novice','RDL',1)]
# </personal>
def _trophies():
    _pn=lambda p: 'Bulk' if p=='Surplus' else p   # Dec 13 (owner): the phase is Bulk wherever a person reads it; the data key stays Surplus, a calorie surplus keeps its word
    T=[]; add=lambda kind,title,detail,day,key: T.append(dict(kind=kind,title=title,detail=detail,date=day.isoformat(),id=kind+':'+key))
    # 1 streak: consecutive Mon-Sun weeks at or over the weekly session goal
    w0=BASE-D(days=BASE.weekday()); run=0; best=0; cur=0
    while w0+D(days=6)<=END:
        n_=sum(1 for x in SESS if w0<=x<=w0+D(days=6)); run=run+1 if n_>=COMMIT else 0
        for m_ in (4,8,12,26,52):
            if run==m_ and m_>best: add('streak',f'{m_}-week streak',f'{COMMIT}+ workouts a week, {m_} weeks running',w0+D(days=6),str(m_))
        best=max(best,run); w0+=D(days=7)
    cur=run+1 if sum(1 for x in SESS if w0<=x<=END)>=COMMIT else run   # this week counts once it already has the goal
    # 2 full logging: consecutive Mon-Sun weeks with every day's food logged
    w0=BASE-D(days=BASE.weekday()); run=0; bestl=0
    while w0+D(days=6)<=END:
        ok_=all(is_logged(w0+D(days=i)) for i in range(7)); run=run+1 if ok_ else 0
        for m_ in (4,8,12,26):
            if run==m_ and m_>bestl: add('logging',f'{m_} weeks fully logged','Food logged every day, '+str(m_)+' weeks running',w0+D(days=6),str(m_))
        bestl=max(bestl,run); w0+=D(days=7)
    # 3 comeback: after a 3+ week break, past your old best Index within 6 sessions
    ss=sorted(x for x in SESS if x>=BASE)
    for a_,b_ in zip(ss,ss[1:]):
        if (b_-a_).days>=21:
            old=max(v_ for d_,v_ in lvl.items() if d_<=a_); nxt=[x for x in ss if x>=b_][:6]
            hit=next((d_ for d_ in sorted(lvl) if b_<=d_<=(nxt[-1] if nxt else b_) and lvl[d_]>old*(1+_bl/100)),None)   # Nov 22 audit: the band is a percent of the level (was added to Index points)
            if hit: add('comeback','Comeback',f'Past your old best within {sum(1 for x in nxt if x<=hit)} sessions of a {(b_-a_).days}-day break',hit,b_.isoformat())
    # 4 Index milestones
    for m_ in (110,125,150,175,200):
        d_=next((d_ for d_ in sorted(lvl) if lvl[d_]>=m_),None)
        if d_: add('index',f'Index {m_}',f'{m_-100} points of progress since your start',d_,str(m_))
    # 5 lift milestones: one lift up 10 / 25 / 50% on scored steps since it joined (learning curve and comebacks never count); gold only for lifts carrying 5%+ of the Index
    for k_ in CORE:
        cum=0.0; got=set()
        for e in EV[k_]:
            if e[1] not in ('count','confirm') or not _joined(k_,e[3]): continue   # same rule as the score: steps from sessions before the 8th never count
            cum+=e[2]; g_=(math.exp(cum)-1)*100
            for m_ in (10,25,50):
                if g_>=m_ and m_ not in got:
                    got.add(m_); add('liftm',f'{k_} +{m_}%',f'{k_} is {m_}% stronger than when it joined',e[0],f'{k_}:{m_}')
                    T[-1]['weight']=round(PW.get(k_,0)*100,1)
    # 5b big day: one session moved the whole Index up 1% or more
    for d_,p_ in DAYPARTS.items():
        g_=(math.exp(sum(c for _,c,_ in p_))-1)*100
        if g_>=1.0 and _nact(d_)>=MIN_BREADTH:
            top=max(p_,key=lambda x:x[1])[0]; add('bigday','Big day',f'The Index moved {g_:+.2f}% in one session, led by {top}',d_,f'{g_:.2f}')
    # 5c quarter MVP: the lift that drove the most Index gain in a finished quarter
    import collections as _Cq
    qs=_Cq.defaultdict(_Cq.Counter)
    for d_,p_ in DAYPARTS.items():
        for k_,c,_ in p_: qs[(d_.year,(d_.month-1)//3+1)][k_]+=c
    for (y_,q_),cn in sorted(qs.items()):
        qend=dt.date(y_+(q_==4),(q_*3)%12+1,1)-D(days=1)
        if qend>=END or sum(cn.values())<=0: continue
        k_,v_=cn.most_common(1)[0]; add('mvp',f'Q{q_} MVP: {k_}',f'{k_} drove the most Index gain in Q{q_} {y_}',qend,f'{y_}Q{q_}')
    # 5d level-ups earned under the old strength levels (removed Nov 2, 2026), kept as history
    for d_,lab,tn,k_,i_ in LEGACY_LEVELUPS: add('levelup',f'{lab}: {tn}',f'{lab} reached {tn} (old strength levels)',P(d_),f'{k_}:{i_}')
    # 6 fastest phase: a finished phase that beat every earlier finished phase of the same kind
    done=[sg for sg in SEG[:-1] if sg[1]>=BASE+D(days=42) and sg[0]>=BASE]; seen={}
    for a_,b_,ph in done:
        if a_ not in lvl or b_ not in lvl or (b_-a_).days<21: continue
        r=((lvl[b_]/lvl[a_])**(7/(b_-a_).days)-1)*100
        wr_=(TW[b_]-TW[a_])/((b_-a_).days/7) if (a_ in TW and b_ in TW) else None
        if ph in seen and _clears(r,max(seen[ph])) and (ph!='Surplus' or wr_ is None or wr_<=_wcap(b_)): add('phase',f'Fastest {_pn(ph).lower()}',f'{r:+.2f}% a week, your best {_pn(ph).lower()} yet',b_,a_.isoformat()); T[-1].update(ph=ph,pace=round(r,2))
        seen.setdefault(ph,[]).append(r)
    # 7 unstuck: a lift that went flat for 3 sessions set a new best within 4 weeks
    for k_ in CORE:
        chain=[]; stall=None; seq=[]
        for e in EV[k_]:
            if e[1] in ('count','confirm','rebuild','held','base','rebase'): seq.append(e[4])   # every session you did, comeback ones included
            if e[1] in ('base','rebase'): chain=[e]; stall=None; continue
            if e[1] not in ('count','confirm'): continue
            chain.append(e)
            if len(chain)<4: continue
            prior=max(x[4] for x in chain[:-3]); recent=max(x[4] for x in chain[-3:])
            r3=seq[-3:]; p3=seq[-6:-3]; rising=bool(p3) and sum(r3)/len(r3)>sum(p3)/len(p3)*1.005   # Nov 19: the same flat test as the Stalled status, so a climb back after a break is never a "stall" to get unstuck from
            if stall is None and recent<=prior*_bar(k_) and not rising: stall=(e[0],prior)
            elif stall is not None and e[4]>stall[1]*_bar(k_):
                if (e[0]-stall[0]).days<=28: add('unstuck',f'Unstuck: {k_}',f'{k_} broke a 3-session stall with a new best',e[0],stall[0].isoformat())
                stall=None
    # 8 record pace: your fastest 6-week pace of a phase kind (trailing 12 months, needs 4+ weeks of that phase's history)
    for sg in SEG:
        a_,b_,ph=sg; hit=None
        for r_ in rolling:
            d_=P(r_['day']) if isinstance(r_['day'],str) else r_['day']
            if not (a_<=d_<=b_) or r_['phase']!=ph or not _pure(r_): continue
            _fl=(d_-D(days=365)).isoformat(); _bf=min(a_.isoformat(), r_['day'] if isinstance(r_['day'],str) else r_['day'].isoformat())   # the stretch never sets its own bar, same as the hero
            _fp=lambda x: x['phase']==ph and _pure(x) and _fl<=x['day']<_bf; pool=_pool(_fp)
            if len(pool)>=POOL_MIN and _clears(r_['gain_wk'],max(max(pool),_allmax(_fp))) and _wok(d_,ph): hit=(d_,r_['gain_wk'])
        if hit: add('record',f'Record {_pn(ph).lower()} pace',f'{hit[1]:+.2f}% a week, your fastest {_pn(ph).lower()} pace in 12 months',hit[0],a_.isoformat()); T[-1].update(ph=ph,pace=round(hit[1],2))
    # 8b fastest pace ever, per phase (owner, Dec 13: a bulk trophy, not any-phase). Only windows at least two thirds inside the phase (_pure) count, on both sides:
    # the old any-phase rule paid a 6-week window that was 57% spring cut and labeled it by its last day ("surplus"), against a maintenance best ("+0.45% from Mar").
    # The bar is the best same-phase window that ended 42+ days earlier (no overlap), cleared by more than the noise band. One trophy per old best, dated at the run's peak.
    _ever={}
    for ph_ in ('Surplus','Cut','Maintenance'):
        _rr=[x for x in rolling if x['gain_wk'] is not None and x['phase']==ph_ and _pure(x)]
        for r_ in sorted(_rr,key=lambda x:_dd(x['day'])):
            d_=_dd(r_['day']); cut_=d_-D(days=42); old_=[x for x in _rr if _dd(x['day'])<=cut_]
            if not old_ or len(_pool(lambda x,c=cut_,p=ph_: x['phase']==p and _pure(x) and _dd(x['day'])<=c))<POOL_MIN: continue
            top_=max(old_,key=lambda x:x['gain_wk']); k_=ph_+':'+str(top_['day'])[:10]
            if _clears(r_['gain_wk'],top_['gain_wk']) and _wok(d_,ph_) and (k_ not in _ever or r_['gain_wk']>_ever[k_][1]): _ever[k_]=(d_,r_['gain_wk'],ph_,top_)
    _everseg=set()
    for k_,(d_,g_,ph_,top_) in _ever.items():
        pn_=_pn(ph_); add('record',f'Fastest {pn_.lower()} pace ever',f"{g_:+.2f}% a week, past your {top_['gain_wk']:+.2f}% {pn_.lower()} best from {_dd(top_['day']).strftime('%b %Y')}",d_,'ever:'+k_)
        T[-1].update(ph=ph_,pace=round(g_,2),prev=round(top_['gain_wk'],2),prev_day=str(top_['day'])[:10])
        _everseg.update(a_.isoformat() for a_,b_,p_ in SEG if p_==ph_ and a_<=d_<=b_)
    T[:]=[t for t in T if not (t['kind']=='record' and t['id'][len('record:'):] in _everseg)]   # the all-time record outranks the 12-month one for the same phase run
    # 9 held in a cut: a finished cut where the Index ended within its noise of the peak it started with
    for a_,b_,ph in SEG[:-1]:
        if ph!='Cut' or a_ not in lvl or b_ not in lvl or (b_-a_).days<28: continue
        pk=max(v_ for d_,v_ in lvl.items() if d_<=a_)
        if lvl[b_]>=pk*(1-_bl/100): add('held','Held it in a cut',f'Lost weight for {(b_-a_).days//7} weeks and kept your strength',b_,a_.isoformat())
    _pband={x['pattern']:(x.get('band') or 0) for x in patterns}   # each movement's weekly noise band (%)
    # 10 all four climbing: every movement pattern up 2%+ over the same 6 weeks, once per phase
    for a_,b_,ph in SEG:
        for d_ in sorted(x for x in lvl if a_<=x<=b_):
            s_=d_-D(days=H6)
            if s_<BASE or any(s_ not in PAT_LVL[p] or d_ not in PAT_LVL[p] for p in PATS): continue
            if all(PAT_LVL[p][d_]/PAT_LVL[p][s_]>=max(1.02,(1+_pband[p]/100)**(H6/7)) for p in PATS): add('balanced','All four climbing','Squat, hinge, push and pull each up 2%+ in 6 weeks, beyond their noise',d_,a_.isoformat()); break   # audit #7: 2% alone fires inside a movement's noise band
    # 11 most efficient: your best % stronger per 10 hard sets for a phase kind (6-week blocks, light blocks excluded, 12-month history of 4+ weeks)
    for a_,b_,ph in SEG:
        hit=None
        for r_ in rolling:
            if not (a_.isoformat()<=r_['day']<=b_.isoformat()) or r_['phase']!=ph or r_['eff'] is None or r_['light'] or not _pure(r_): continue
            d_=P(r_['day'])
            pool=[x['eff'] for x in rolling if x['phase']==ph and x['eff'] is not None and not x['light'] and _pure(x) and x['day']<r_['day'] and x['day']>=(d_-D(days=365)).isoformat()]
            if len(pool)>=28 and r_['eff']>max(pool) and _wok(d_,ph): hit=(d_,r_['eff'],r_['sets'])
        if hit and EFF_TROPHY: add('efficient',f'Most efficient {_pn(ph).lower()}',f'{hit[1]:+.2f}% stronger per 10 hard sets ({hit[2]} sets in 6 weeks)',hit[0],a_.isoformat())
    # 12 recovered: a deload week followed by a new Index high within 3 weeks
    w0=BASE-D(days=BASE.weekday())+D(days=28)
    while w0+D(days=6)<=END:
        if _deload(w0):
            pk=max(v_ for d_,v_ in lvl.items() if d_<=w0+D(days=6)); hit=next((d_ for d_ in sorted(lvl) if w0+D(days=6)<d_<=w0+D(days=27) and lvl[d_]>pk*(1+_bl/100)),None)   # Nov 22 audit: a new high past the noise band (was any amount)
            if hit: add('recovered','Recovered',f'Deloaded the week of {_md(w0)}, then set a new high {(hit-w0-D(days=6)).days} days later',hit,w0.isoformat())
        w0+=D(days=7)
    # 15 bests, kept to awards that mean something: a PR day (bests on 2+ lifts in one session), a PR week (a best in all four movements within 7 days),
    #    and plate landmarks (first working set at 135/185/225/275/315/365/405/455/495 lb). Only sessions the score counts (past the learning window; half-weight sessions included) can earn them, and a best must clear the old one by more than the lift's noise band (Nov 22; was 0.5%).
    _prd={}
    _CNT={(k,e[3]) for k in CORE for e in EV.get(k,[]) if e[1] in ('count','confirm','rebuild')}   # the engine's own learning window: settle, join and re-anchor sessions never earn bests (half-weight sessions do)
    for k_ in CORE:
        for d_ in sorted(_pr_days(k_)):   # Nov 22 audit (MATH-05): past the lift's noise band, not +0.5%. Nov 28: against the last record. Dec 12: the one rule, _pr_days (a dominated best set counts too)
            if (k_,d_) in _CNT: _prd.setdefault(d_,[]).append(k_)
    for d_,L in sorted(_prd.items()):
        if len(L)>=2: add('prday','PR day',f"New bests on {len(L)} lifts: "+', '.join(L[:4])+(' and more' if len(L)>4 else ''),d_,d_.isoformat())
    _patk=lambda k: PATTERN.get(k) or ((CLS.get(k) or {}).get('movement') if 'CLS' in globals() else None)
    _lastw=None
    for d_ in sorted(_prd):
        ps={_patk(k) for dd,L in _prd.items() if d_-D(days=6)<=dd<=d_ for k in L}
        if all(p in ps for p in PATS) and (_lastw is None or (d_-_lastw).days>=28): add('prweek','PR week','A new best in squat, hinge, push and pull within 7 days',d_,d_.isoformat()); _lastw=d_
    # 16 full body (Nov 22, owner: the Index is a picture of full-body strength): the day all four movements are in it, i.e. each has a lift past its 5th session
    _mj={}
    for k_ in CORE:
        p_=_patk(k_); j_=JOIN.get(k_)
        if p_ in PATS and j_ and j_<=END: _mj[p_]=min(_mj.get(p_,j_),j_)
    if all(p in _mj for p in PATS): add('fullbody','Full body','All four movements in your Index: squat, hinge, push and pull',max(_mj.values()),'all4')
    # 17 full-body weeks: Mon-Sun weeks where squat, hinge, push and pull were each trained (any of its lifts with 2+ working sets); milestones like the streak
    _fw={}
    for k_,ds_ in REALG.items():
        p_=_patk(k_)
        if p_ not in PATS: continue
        for d_ in ds_: _fw.setdefault(d_-D(days=d_.weekday()),set()).add(p_)
    w0=BASE-D(days=BASE.weekday()); run=0; bestf=0
    while w0+D(days=6)<=END:
        run=run+1 if len(_fw.get(w0,()))==4 else 0
        for m_ in (4,8,12,26,52):
            if run==m_ and m_>bestf: add('fbstreak',f'{m_}-week full-body streak',f'Squat, hinge, push and pull every week, {m_} weeks running',w0+D(days=6),str(m_))
        bestf=max(bestf,run); w0+=D(days=7)
    fbcur=run+1 if len(_fw.get(w0,()))==4 else run   # this week counts once it already has all four
    _KGU=os.environ.get('WEIGHT_UNIT','lb')=='kg'   # Nov 25 (owner): a kilogram lifter's landmarks are round kilograms; weights stay pounds here, the landmark is compared in pounds
    _LM=[135,185,225,275,315,365,405,455,495] if not _KGU else [60,80,100,120,140,160,180,200,220]
    _LMlb=(lambda L: L*2.20462262 - 0.05) if _KGU else (lambda L: L)   # kg: a typed 100 kg is stored as 220.46 lb, so allow the rounding
    _LMu='kg' if _KGU else 'lb'
    for k_ in CORE:
        if k_ in PER_SIDE or not __import__('re').search(r'barbell|smith', str(CORE.get(k_,'')), 2): continue   # plate landmarks only mean something on a bar
        ds_=sorted(d for (kk,d) in WSETS if kk==k_); top=None
        for i_,d_ in enumerate(ds_):
            ws=[(w,r) for w,r,_i in WSETS[(k_,d_)] if r>=2]
            if not ws: continue
            w_=max(w for w,r in ws)
            if top is not None and (k_,d_) in _CNT:
                for L_ in _LM:
                    if top<_LMlb(L_)<=w_: r_=max(r for w,r in ws if w==w_); add('landmark',f'{k_} {L_}'+(' kg' if _KGU else ''),f'First working set at {L_} {_LMu} or more on {k_}: '+(f'{round(w_/2.20462262*4)/4:g}' if _KGU else f'{w_:g}')+f' × {r_:g}',d_,f'{k_}:{L_}'+('kg' if _KGU else ''))
            top=w_ if top is None else max(top,w_)
    _ids=set()   # two awards with the same id (e.g. two days at the same rounded gain) would collide: the older keeps its id, the later one gets its date
    for t in sorted(T,key=lambda x:x['date']):
        if t['id'] in _ids: t['id']+='@'+t['date']
        _ids.add(t['id'])
    def _tier(t):
        k,key=t['kind'],t['id'].split(':',1)[1]
        if k in ('phase','record','efficient'): return 3
        if k=='index': return 3 if int(key)>=150 else 2
        if k in ('streak','logging','fbstreak'): return 3 if int(key)>=26 else 2 if int(key)>=8 else 1
        if k=='fullbody': return 2
        if k=='levelup': return 3 if int(key.rsplit(':',1)[1])>=3 else 2
        if k=='liftm': m_=int(key.rsplit(':',1)[1]); return 1 if m_==10 else 2 if m_==25 else (3 if t.get('weight',0)>=5 else 2)
        if k=='bigday': return 1
        if k=='mvp': return 2
        if k in ('unstuck','balanced','recovered'): return 1
        if k=='prday': return 1
        if k in ('prweek','landmark'): return 2
        return 2
    for t in T: t['tier']=_tier(t)
    nl=None
    for k_ in CORE:
        if k_ not in PW or PW.get(k_,0)<=0: continue
        cum=sum(e[2] for e in EV[k_] if e[1] in ('count','confirm') and _joined(k_,e[3])); g_=(math.exp(cum)-1)*100
        m_=next((m for m in (10,25,50) if g_<m),None)
        if m_ is None: continue
        f_=max(0,g_)/m_
        if nl is None or f_>nl['frac']: nl=dict(lift=k_, now=round(g_,1), target=m_, frac=round(f_,3))
    T.sort(key=lambda t:t['date'],reverse=True)
    return dict(items=T, streak=cur, commit=COMMIT, next_lift=nl, fb_streak=fbcur, fb_moves=sorted(_mj))
TROPHIES=_trophies()
import hashlib as _hl
def _engine_rev():
    """hash of every .py/.json file shipped with the engine (name and text, sorted), so an adapter or classifier change re-scores phones too (audit #27). make_site.py computes the same value over the files it ships."""
    base=os.path.dirname(os.path.abspath(__file__)); h=_hl.sha1(); fl=[]
    for root,dirs,fs in os.walk(base):
        dirs[:]=[d for d in dirs if d!='__pycache__']
        fl+=[os.path.relpath(os.path.join(root,f),base).replace(os.sep,'/') for f in fs if f.endswith(('.py','.json'))]
    for rel in sorted(fl): h.update(rel.encode('utf-8')+b'\0'+open(os.path.join(base,rel),encoding='utf-8').read().encode('utf-8')+b'\0')
    return h.hexdigest()[:10] if fl else None
try: ENGINE_REV=_engine_rev()
except Exception: ENGINE_REV=None
# held jumps still waiting for the next session on that lift: the only reason a recent stretch can still move (backtest Nov 2: otherwise the last 7 days revise no more than older days)
PENDING=sorted([dict(lift=k, since=(EV[k][-1][3] or EV[k][-1][0]).isoformat()) for k in CORE if EV[k] and EV[k][-1][1]=='held' and (SEND-(EV[k][-1][3] or EV[k][-1][0])).days<=21], key=lambda x:x['since'])   # a lift not trained for 3+ weeks is out of the score, so its old held jump can't move anything
# --- your program: every exercise you logged in the last 4 weeks, what it works, and whether it is in the score yet (Nov 2)
def _program():
    import classifier as _cp
    a=SEND-D(days=28); n2k={n:k for k,n in CORE.items()}
    _pw=max(1.0,min(4.0,(SEND-max(a,min(SESS)-D(days=1))).days/7)); st_={l['lift']:l['status'] for l in lifts}; rows=[]; ms={}
    for n,ds in NAMEDAYS.items():
        rec=[x for x in ds if a<x<=SEND]
        if not rec: continue
        k=n2k.get(n); cl=_cp.classify(n)
        kind='lift' if k else cl.get('kind','other')
        mus=dict(MUSCLE_TABLE.get(k) or cl.get('muscles') or {}) if k else dict(cl.get('muscles') or {})
        n_all=len(REAL[k]) if k else len(ds); counted=bool(k and PW.get(k,0)>0)
        hw=sum(NAMEHARD.get((n,x),0) for x in rec)/_pw   # Nov 22 audit (ASM-10): per week of the weeks actually trained in the window (1 to 4), not always 4
        if counted: status=st_.get(k,'Counted')
        elif n in ACC_EX: status='Tracked by reps, not in the score'
        elif k: status='Joins the score in %d session%s'%(max(1,EXTRA_MIN_SESSIONS-n_all),'' if EXTRA_MIN_SESSIONS-n_all==1 else 's')
        elif cl.get('bw_load') and n not in globals().get('_names', set()): status='Add weight to count it: scored at bodyweight + added weight'   # Dec 8: no set with added weight
        elif cl.get('kind')=='lift': status='Joins the score in %d session%s'%(max(1,EXTRA_MIN_SESSIONS-n_all),'' if EXTRA_MIN_SESSIONS-n_all==1 else 's'); kind='lift'   # a new loaded lift: held out until its 8th session
        elif kind=='cardio': status='Cardio, not scored'
        elif cl.get('why')=='assisted': status='Assisted: the weight is the help, so not scored'   # Nov 22 audit (ASM-01)
        elif cl.get('why')=='rotation': status='Rotation core: the work depends on where you stand, not the weight, so not scored'   # Dec 13 (Pallof press, woodchop, cable twist)
        elif cl.get('why')=='loaded bodyweight': status='Bodyweight lift: not scored, only pull-ups, chin-ups and dips count your bodyweight'   # Nov 22 audit (ASM-05); Dec 8: push-ups and bench dips move only part of it
        else: status='No load to measure, not scored'
        short=k or (cl.get('key') if cl.get('confidence')=='curated' else None) or n
        rows.append(dict(name=n, short=short, lift=k, kind=kind, pattern=(PATTERN.get(k) if k else (cl.get('movement') if kind=='lift' else None)), muscles=mus, sessions=n_all, recent=len(rec), hard_wk=round(hw,1), counted=counted, status=status))
        if kind!='cardio':
            for m_,c_ in mus.items(): ms[m_]=ms.get(m_,0)+hw*c_
    rows.sort(key=lambda r:(not r['counted'], -r['recent'], r['name']))
    mrows=sorted([dict(muscle=m_, sets_wk=round(ms.get(m_,0),1), direct=any(r['muscles'].get(m_,0)>=1 for r in rows if r['kind']!='cardio')) for m_ in MUSCLES], key=lambda x:-x['sets_wk'])
    return dict(since=(a+D(days=1)).isoformat(), through=SEND.isoformat(), exercises=rows, muscles=mrows)
PROGRAM=_program()
goals=dict(v3=v3, program=PROGRAM, sessions=SESSIONS, engine_rev=ENGINE_REV, pending=PENDING, trophies=TROPHIES, effx=effx, newbests=newbests, consistency=consistency, training=training, sets=sets, eff_med=eff_med, med_pace=round(MEDPACE,2),
           overall20=overall20, muscle_why=_mt, mus_win=MUS_WIN, nextup=NEXTUP, bulk=BULK)

fuel=[]
d=END-D(days=364)
while d<=END:
    k=KCAL.get(d,0); lg=is_logged(d)
    fuel.append(dict(day=d.isoformat(), intake=round(k) if lg else None, expenditure=round(EF[d]) if d in EF else None,
        surplus=round(k-EF[d]) if lg and d in EF else None, trend=TW.get(d)))
    d+=D(days=1)
# --- what each source is good through
_fed=[x for x in sorted(CAL) if is_logged(x)]
_acc=[e for k in CORE for e in EV[k] if e[1] in ('count','confirm','base','rebase','settle','rebuild')]
THROUGH=dict(weight=max(TW).isoformat(), food=max(_fed).isoformat() if _fed else None, expenditure=max(EF).isoformat() if EF else None,
    workouts=max(SESS).isoformat(), strength_session=max(e[3] for e in _acc).isoformat(), strength_posted=max(e[0] for e in _acc).isoformat(),
    set_log=max(max(v) for v in REAL.values() if v).isoformat() if SETLOG else None)
# --- public ring and big-three levels (OpenPowerlifting standards; see standards.py)
import standards as _stds
BIGTHREE=_stds.bigthree(E1, CORE, SEX, AGE_NOW, _BW0)
RING=_stds.ring(level_daily[-1]['level'], v3.get('pace84'), v3.get('label84'))
_goal_mode=plan[0]['mode'] if plan else None
_hint={'build':'Surplus','cut':'Cut','maintain':'Maintenance'}.get(_goal_mode)
PH_SHOWN={'measured':PH_NAME,'thin':_hint or PH_NAME,'stale':seg_at(LASTW)}[PH_STATE]
meta = dict(built=dt.datetime.now().isoformat(timespec='minutes'), through=END.isoformat(), source=os.path.basename(SRC), sources=THROUGH, phase=PH_NAME, phase_start=PH_START.isoformat(), phase_provisional=bool(os.environ.get('PROVISIONAL_PHASE')), phase_state=PH_STATE, phase_shown=PH_SHOWN, last_weighin=LASTW.isoformat(), goal_hint=_goal_mode, missing_lifts=MISSING_LIFTS, serial_r=SERIAL_R, rho_day=round(RHO_DAY,2), setup_candidates=SETUP_CANDIDATES, held=SUSPECT, future_rows=len(FUTURE))
meta['pauses']={k:[dict(since=x['since'].isoformat(),until=x['until'].isoformat() if x['until'] else None,reason=x['reason'],auto=bool(x.get('auto'))) for x in iv] for k,iv in PAUSES.items()}   # the phone shows and edits these
OUTS=[('bigthree',BIGTHREE),('ring',[RING]),('segments',segments),('fuel',fuel),('level_daily',level_daily),('timeline',timeline),('rolling',rolling),('phases',phases),('lifts',lifts),('muscles',muscles),('rank',rank),('rank_lifts',rank_lifts),('goals',[goals]),('plan',plan),('meta',[meta])]
for name,data in OUTS:
    json.dump(data,open(os.path.join(OUT,f'{name}.json'),'w'),default=str)
json.dump({n:d for n,d in OUTS},open(os.path.join(OUT,'all.json'),'w'),default=str,separators=(',',':'))
json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'))
print(f"Built data through {END} into {OUT}")
