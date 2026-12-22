# RoundIQ methodology

## Coaching question

When should a team spend utility to avoid an early Operator duel? RoundIQ narrows the review to rounds where an opponent held the weapon, then identifies the opening kills and their timing. The coach can inspect those rounds before deciding which angles to review in the video.

## Evidence and scope

The [SEN City Classic 2026 snapshot](src/sen-city-2026.json) contains all eight series listed on the [event match page](https://www.vlr.gg/event/matches/3265/sen-city-classic-2026/). Each map links to its VLR.gg round log. The snapshot includes overtime. It does not update automatically.

Each map records the two teams and their ten players and agents. The first five players belong to the first team. Each round’s `gear` array follows roster order. A tuple contains the weapon, armor and remaining credits after the buy. The record also identifies the attacker, winner, opening killer, victim, kill source and elapsed seconds, plus the plant site and time when a plant occurred.

A weapon in the loadout may have been saved or dropped by a teammate. RoundIQ reports possession. It does not infer who paid for the weapon, where a player stood, or where an ability landed.

## Weapon profile

The unit of analysis is one round for the selected team. Map and side filters determine the starting sample. For each round, the model checks the selected team’s five loadouts and the recorded first elimination.

| Metric | Calculation |
| --- | --- |
| Weapon presence | Rounds with at least one holder divided by all rounds in the sample. |
| Holder share | Rounds where the player held the weapon divided by rounds with any team holder. Shares can add to more than 100% when teammates carry the same weapon. |
| Opening kills | Rounds with a team holder where the selected team scored the first kill with that weapon. The kill log determines the source, even if the shooter changed weapons. |
| Early picks | Opening kills at or before 20 seconds. |
| Win rate | Team wins in rounds with the weapon divided by all rounds with the weapon. No possession means no win-rate estimate. |

If at least half of the qualifying openers occur within 20 seconds, the preparation note suggests recon or a flash before the first duel. Otherwise, it suggests holding a smoke for later contact. With fewer than five positive observations, the note flags the small sample. With no openers, it makes no timing recommendation.

For example, 100 Thieves won 23 of 32 defensive rounds with an Operator. Seven of the 12 Operator opening kills came within 20 seconds. The second finding describes the timing of successful openers. It does **not** mean the team secured an early Operator kill in seven of every twelve rounds. The win rate also reflects economy, opponents and map selection. It cannot establish that buying an Operator caused those wins.

## Recorded plant forecast

For the round under review, count only earlier plants by the current attacking team on the same map instance. Omit no-plant rounds. Add one observation per possible site to avoid assigning zero probability to an unseen site:

```text
P(site | plant) = (prior plants at site + 1) / (all prior plants + number of sites)
```

Lotus and Haven have three sites. The other maps in the snapshot have two. The model calls a site only after three observed plants and only if one site leads outright. It estimates where a plant would occur, not whether the attackers will plant or which route they will take.

Before [grand final Corrode round 9](https://www.vlr.gg/803557/100-thieves-vs-fnatic-sen-city-classic-2026-gf/?game=301733&tab=logs), FNATIC had planted twice at A and three times at B. The model assigns B `4/7`, about 57%. Round 9 ended without a plant, so the forecast stays the same for round 10.

## Training model

The Ascent trainer uses the first committed push as its outcome. It runs independently of the tournament data. At each completed round, it multiplies previous route counts by 0.9 and adds one to the observed route. It then adds 0.7 to each route weight and normalizes the three weights to probabilities.

A call requires two completed rounds and a lead of at least five percentage points. Accuracy is correct calls divided by all calls. The report lists abstentions separately. Rewinding removes later rounds from the calculation.

The trainer flags consecutive pushes to the same lane, repeated entries within 15 seconds and repeated cases where the first utility lane differs from the committed route. A mismatch suggests a possible fake, not proof of intent.

The buy planner uses starting credits, the team plan, the utility budget and any carried gun. On light and save rounds it tries to reserve enough for a Vandal, heavy shields and the same utility budget after a loss. It assumes loss income of 1,900, 2,400 or 2,900 credits based on the prior loss streak. It drops the reserve in the final round before halftime. The estimate assumes a death on loss, no kill income, no teammate drops and fresh armor. Prices are fixed training values.

## Offline defensive Operator forecast

The GRID experiment uses one example per round, including pistol rounds and overtime. It retains finished maps from valid sessions in the final games index, excluding abandoned attempts. A map needs a full round start and buy-phase end for every round in its final score. The label is possession by any defender at the end of freeze time, not a purchase, shot or kill.

At round start the model sees the defending team ID, map, round, scores, both teams’ starting credits, highest defender balance, number of defenders with at least 4,700 credits, and presence of Jett and Chamber. Previous Operator presence and the previous round result reset when sides change. Current inventories and post-buy balances are not inputs. This is retrospective scenario analysis with telemetry, not a claim that opponents’ exact balances are available in every coaching workflow.

CatBoost fits 2025 VCT Americas and Game Changers NA. The holdout is 2026 Game Changers NA, split by actual map start in UTC without splitting a series. No 2026 VCT Americas games are in this dataset. For comparison, a frequency baseline groups training rounds by how many defenders can afford an Operator, previous Operator presence and previous result. It adds ten observations at the overall training rate and uses that rate for unseen groups. Both models are scored on the same rounds using log loss and Brier score (mean squared probability error); lower is better. Neither score measures the effect of acting on a forecast.

## Offline plant-site forecast

The site model uses the same GRID split and pre-buy snapshots. At a completed plant, match the planter’s location to a [Site callout](https://valorant-api.com/v1/maps) within 30 metres on two-site maps or 20 metres on three-site maps. The circles do not overlap. This infers a site from position, not a verified site identifier. Missing or distant positions are marked `unknown`; rounds without a recorded plant are `none`. Neither contributes a training target, a history count or an evaluation score.

CatBoost uses team IDs, map, round, scores, starting credits, defensive Jett and Chamber presence, previous defensive result and Operator presence, and the attacker’s previous plant counts and most recent site on that map instance. Each prediction precedes the current label. During backtesting earlier rounds update history but never refit the model. On two-site maps, discard C and normalize A and B. Compare against the recorded plant forecast above, including its probability distribution even when it would abstain from a call. Top-1 accuracy breaks ties in A/B/C order. Multiclass Brier score sums squared errors across sites before averaging over plants.

A second baseline pools 2025 plant counts by map across teams and adds one observation per legal site. Maps unseen in 2025 start uniform. The two-site label radius was revised after inspecting unresolved positions in both seasons, so the 2026 comparison is retrospective rather than a blind prospective trial.

The pre-buy model also sees both agent compositions, how many attackers can afford a 2,900-credit rifle, and site rates for the map, attacking team on that map and defending team on that map. Rates use maps that started at least two UTC calendar dates earlier, leaving one full day for matches to finish. Each team rate includes 12 observations weighted by the map distribution. Earlier holdout matches can update these rates, but model weights remain frozen.

The separate 15-second model adds surviving attacker count, closest and mean attacker distances to each site, and attacking ability casts grouped by the nearest site to the caster. The window starts at freeze-time end. Positions use the latest observed event at or before the cutoff; they are not exact trajectories or ability landing locations. Rounds already planted or over by the cutoff are ineligible. The paired comparison scores both forecasts on the same eligible plants. The opening model uses spectator data unavailable to defenders and is for retrospective replay review.

## Validation

[Scouting tests](test/scouting.test.ts) check event coverage, grand final scores, side changes, double-weapon rounds, opening-kill attribution and plant history. [Training tests](test/engine.test.ts) check invalid imports, abstentions, future-result isolation, repeated patterns and spending limits. These checks verify the calculations. They do not measure predictive performance on a different tournament.
