# Pace Index: how strong, how fast

**Hevy Labs entry, category: Best Insight.** Live at **https://paceindex.app**.

Hevy tells you what to lift. Pace Index tells you if it's working: connect Hevy to see how strong you are getting, and how fast. Pace Index reads a lifter's sets and answers what a log cannot answer on its own: **is the training working, how fast, and which movement is holding it back?**

It needs about four to six weeks of logged workouts for someone training three or four times a week (the arithmetic is under "How much data it needs"). With less, it stays locked instead of reading noise as progress.

It is a reader, not a tracker. Logging stays in Hevy. Pace Index asks Hevy for read access to workouts and body measurements, reads body measurements only if the lifter turns on phases, and keeps everything on the lifter's phone. It has no account, no backup and nothing to share.

Pace Index is independent. It is not made, sponsored or endorsed by Hevy.

## Try it (about a minute, no account)

1. Open **https://paceindex.app** on a phone (on a computer it opens in a phone-sized view).
2. Tap **Connect with Hevy** and allow access in Hevy.
3. Enter body weight, age and sex (they set strength levels). Your workouts come in and are scored under one ring, then the Index opens.
4. **Progress**: the Index and pace on the dial. Under it, Strength by movement: one shape of four cells, each sized by its movement's pace against the other three, so a cell grows as that movement gets stronger faster than the others and shrinks as it slows or gets weaker (the slowest is marked). Replay walks the shape week by week; drag the line under it back to any week and the shape and the pace chart move together. Tap a cell: it says whether the change is inside normal noise and which lifts moved it.
5. **Lifts** for each lift's estimate and records. **Trophies** for milestones. "How it's calculated" sits at the bottom of Progress.
6. Log a workout in Hevy and reopen Pace Index: it comes in on its own (checked on open, at most every 10 minutes) and the Index re-scores.
7. To leave: the Hevy menu, **Disconnect and clear this phone**. Removing Pace Index inside Hevy also works: the next open clears the phone.

With too little history the Index stays locked and shows what each movement still needs.

## The Insight brief, and where Pace Index answers it

"Sound reasoning that is honest about what the data can and cannot say. A strong entry should lead to an actionable decision, such as adjusting the next session, planning meals or planning the next training block."

- **Honest about the data:** a change inside a lift's normal swing is called noise, in those words. The Index stays locked until there is enough training behind it. Pace is ranked only against the lifter's own earlier stretches.
- **Planning the next block:** pace for each of squat, hinge, push and pull, the one holding the lifter back named, and the lifts behind it.
- **Planning meals:** not covered. Pace Index reads workouts only, so it says nothing about diet phases.

## What it tells a lifter

| | What it is | Why it is worth trusting |
|---|---|---|
| **Strength Index** | One number for the main lifts. Starts at 100; 110 means 10 points of progress on the lifts it counts. A progress measure, not a strength level or a rank. | Built from the best working set of each session (weight, reps, reps in reserve; Hevy RPE becomes reps in reserve). Only raw sets are read. |
| **Pace** | The slope of the Index over the last six weeks, in percent a week. | Called up or down only past the lifter's own noise band. Shown as early pace until twelve weeks of history exist. |
| **What to work on** | Pace for squat, hinge, push and pull, the slowest named, each lift's trend and records. | A new best is a record only when it beats the last record by more than that lift's normal swing. |
| **Whole-body unlock** | The Index opens once two of the four movements each have a lift with five sessions. The others join when they get there. | No penalty for a movement you do not train. The unlock shows what is missing instead of marking the lifter down. |

## How much data it needs, and why

The short version: a strength trend is a slope through noisy points. Too few points per lift and the slope and the noise are both poorly determined, so the method waits rather than report a trend it cannot tell apart from noise.

| | Rule | Where it lives |
|---|---|---|
| **Measurement** | Per lift, per session: the best working set (warm-ups out, 2+ reps, weight > 0). Estimate `e1 = weight x (1 + n / 30)`, with `n` = reps + reps in reserve capped at 2, and reps past 10 at half credit up to 16. Hevy RPE becomes reps in reserve as `10 - RPE`; a blank RPE counts as 0 in reserve. The series is then smoothed | `tools/build_data.py`; spec 1.1 |
| **Learning window** | A lift's first 3 sessions (4 for squat and RDL) are a learning curve and never count. It joins the Index at its 5th session (`EXTRA_MIN_SESSIONS = 5`) | `build_data.py` |
| **Unlock** | The Index opens once 2 of the 4 movements (squat, hinge, push, pull) each have one lift with 5 sessions (`GATE_MOVES = 2`). An untrained movement passes its quarter to the others; it is not scored as zero | `build_data.py`, `movecount.js` |
| **Aggregation** | Each movement carries a quarter. Inside a movement, a noisier lift counts less; no lift carries more than 12.5%. The Index is chain-linked and starts at 100 on the first workout, so it is progress from the lifter's own start, not a strength level | `build_data.py` |
| **Pace** | Least-squares slope of log(Index) over the last 42 days, in percent a week. It exists from 42 days after the first workout and is shown as early pace until the 84-day pace exists | `pace()`, dashboard |
| **Noise band** | Each lift's session-to-session scatter, measured robustly (median absolute deviation of each session against its neighbours, so one odd day cannot inflate it). A lift with few sessions is blended with the lifter's typical scatter across lifts (worth 8 sessions) and floored. Lifts combine by weight, with the measured same-day correlation (a good or bad day moves every lift at once), then an autocorrelation factor and a calibration factor | `_sigma`, `_band` |
| **Calibration** | The factors were set on simulated flat training built from real session noise, to a target of about 1 in 20 false "up" or "down" calls over six-week readings. The price, measured in the same simulations (one lifter's noise, Oct 31): a real 1% a week change shows on the Index about 83% of the time over six weeks, on a movement about 43%, on a single lift about 1 in 3. The method is tuned to miss rather than overshoot | spec 1.6, audit B3; `CAL_INDEX` 3.0, `CAL_GROUP` 3.1, `CAL_LIFT` 2.5 |
| **Labels** | Pace is called up or down only when it is outside its band; otherwise flat. A record must beat the last record by more than the lift's band | `_lab`, `_bar` |
| **Comparison** | Pace is ranked only against the lifter's own past six-week stretches, never against other lifters | spec 1.6 |

**In weeks.** Five sessions of a lift take two and a half weeks at twice a week and five weeks at once a week. So for someone training three or four times a week, the Index opens in about three to five weeks and pace reads from week six. A lifter whose Hevy history already covers that sees both on connect.

**What it will not claim.** No Index until there is enough training behind it. No pace label inside the noise. No comparison with other lifters. A deload week can read as a drop, and it says so.

## Phases (optional): what body weight can and can't tell

Off unless the lifter ticks the box before connecting or turns on the switch in the Hevy menu. Then Pace Index reads the date and weight of each Hevy body measurement, keeps only those two values on the phone, and lets the engine find phases from the weight trend. Without enough recent weigh-ins the history line stays neutral, and the Hevy menu says how many weigh-ins Hevy has, their dates and why phases are off. Phases are marked on the graphs and sessions. The gauge ranks pace against the same phase only once that phase has 3 independent six-week windows in the last 12 months (each at least two thirds in that phase); until then it ranks against all of the lifter's past, as it does with phases off.

| | Rule | Where it lives |
|---|---|---|
| **Trend** | A Kalman-filtered trend weight from the weigh-ins alone (no food data) | `build_data.py`, `fuel_model` |
| **Phase** | 28-day slope of trend weight (centered; trailing for the last 14 days). Cut or bulk past 0.125% of body weight a week (0.25 lb at 200 lb); otherwise maintenance. Pieces under 3 weeks fold into a neighbour; the current phase needs a week. A climb back to the weight held before a short drop is not a bulk unless the drop was a 3+ week cut | `_slope`, `PHASE_PCT`, `SEG` |
| **Gate** | The reader passes the engine only the latest unbroken run of weigh-ins: no gap over 8 days, 28+ days long, 3+ a week on average, the last within 10 days. Anything less: no phases, the whole past is one comparison set, exactly as without the box | `reader/reader.js`, `stretch()` |

**Why 3 a week.** One lifter's 365 daily weigh-ins (Nov 2025 to Nov 2026) were thinned at random to fixed weekly counts, 6 schedules each, and each run compared day by day with the phases from the daily data. The daily data is the reference, not body composition.

| Weigh-ins a week | Days in the same phase as daily (mean, worst) | Cut start found | Current bulk found |
|---|---|---|---|
| 4 | 98.9%, 98.6% | 1 to 3 days late | 6 of 6 |
| 3 | 98.1%, 96.9% | 1 to 3 days late | 6 of 6 |
| 2 | 94.7%, 89.7% | 2 to 5 days late | 5 of 6 |
| 1 | 79.4%, 67.6% | 14 to 27 days late | 2 of 6 |

**Does it change the reading?** Same lifter, the gauge's daily call (above usual, usual, below) from Jun 13 to Nov 5 2026, against the call built from the phases he knows (cut Mar 13 to Jun 12, bulk from Oct 3): 3 weigh-ins a week gave the same call on 95% of days, and so did no phases at all. In one year no phase had 3 independent six-week windows, so every reading fell back to all phases. Phases change the gauge only with a longer history; until then they label stretches, color the graphs, and switch on the bulk guardrail.

**Is food needed?** No, and the app does not use it for phases either. On Nov 30 the engine moved phases to weigh-ins alone: the food-driven trend gave ten phases on the owner's year, three that never happened; weigh-ins alone landed within about a week of the phases he knows (`build_data.py`, the `TWP` line). Against those known phases, weigh-ins put 87% of the year's days in the right phase, daily or 3 a week alike; the misses are the 4 weeks of regain after the cut (read as bulk) and a bulk start found 11 days late. A lifter who starts weighing in today gets phases from today: earlier weeks read as maintenance (72% of days right in this year, against 66% with no phases).

**Assumptions and limits.**
- The trend measures net energy balance (eating above or below what you burn), not what was eaten, protein or food quality.
- Water and glycogen shifts move phase edges: the start of a cut, creatine, salt. In the audit, the regain right after a 3-month cut read as a 4-week bulk; the 28-day slope, the 3-week minimum and the rebound rule damp this but do not remove it.
- Recomposition (fat down, muscle up, weight steady) reads as maintenance.
- Weeks before the first weigh-in count as maintenance.
- One lifter, one year. The threshold and the gate are set from that data and the app's own rules, not a population study.

## How it uses the Hevy API

| | |
|---|---|
| Scope | Workouts. Body measurements are read only for a lifter who opts in to phases (Hevy developer terms §8); a token without that permission leaves phases off and workouts unaffected |
| Calls | `GET /v1/workouts` (first read, 10 a page), then `GET /v1/workouts/events?since=`; with phases on, `GET /v1/body_measurements` (10 a page), keeping date and `weight_kg` only |
| Where the data lives | On the phone only (IndexedDB). No server copy, no account, nothing shared, no combined statistics, no AI model |
| Scoring | On the phone. The engine is Python running in the browser (Pyodide) |
| Server's role | `api/hevy-callback.mjs` swaps the OAuth code and refreshes tokens with the client secret, which stays on the server. It stores nothing |
| Disconnect | Clears the workouts and tokens from the phone. Access removed inside Hevy clears them on the next open. Workouts stay in Hevy |

## Code map

- `app/`: what the address serves, as built. `app/start.html` is the first page.
- `reader/`: Pace Index's own files (first page, privacy page, Hevy sign-in and sync `hevysync.js`, the callback, its styles and start-up).
- `tools/reader_build.js`: builds `app/` from the shared strength engine and screens plus `reader/` (the shared files are not in this copy; `app/` is the result). It refuses to finish if any logging, food, account or sharing screen or link would ship.
- `tools/build_data.py`: the strength engine source (Index, pace, records). `app/engine.json` is the copy the page loads, with the engine's helper modules.

This copy holds code only: no training data, no keys.

## Rights

Copyright the Pace Index developer, all rights reserved. This copy is shared so Hevy Labs judges can review the entry; it is not an open-source release.
