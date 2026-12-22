# RoundIQ

RoundIQ helps VALORANT coaches find rounds worth reviewing. Pick an opponent, map, side and weapon to see who held it, how often it decided the opening duel and which rounds support the finding.

Scouting uses a snapshot of the [SEN City Classic 2026 match logs](https://www.vlr.gg/event/matches/3265/sen-city-classic-2026/): 8 series, 20 maps and 441 rounds. Training uses a separate Ascent simulation or a file you import. Neither mode connects to a running game.

## Run locally

Use Node.js 22.12 or newer and npm. From the project root:

```sh
npm ci
npm run dev
```

Open the local URL Vite prints, usually `http://localhost:5173`. The app runs in the browser without an account, API key or backend.

| Command | Purpose |
| --- | --- |
| `npm test` | Run the Vitest suite once. |
| `npm run build` | Type-check the project and bundle the site into `dist/`. |
| `npm run preview` | Serve the production build locally after building. |

## Review an opponent in under a minute

1. In Scouting, select `100T`, `All maps`, `Defense` and `Operator`.
2. Check the player breakdown. Cryocells held the Operator in all 32 rounds where 100T had one on defense. The team played 71 defensive rounds in total.
3. In Round evidence, change `Weapon held` to `Early picks`. Seven of 100T’s 12 defensive Operator opening kills came within 20 seconds. Those seven rounds are a starting point for reviewing early duels.
4. Open grand final Corrode round 9. The log shows Cryocells eliminating kaajak with the Operator at 7 seconds. Follow [VLR log](https://www.vlr.gg/803557/100-thieves-vs-fnatic-sen-city-classic-2026-gf/?game=301733&tab=logs) to check the source.
5. Step forward once. The review shows FNATIC’s earlier plant distribution before revealing round 10. Choose `Reveal result` or press Play to advance automatically.

Opening a row starts at that recorded result. Playback then follows the map in round order, including rounds outside the filter. The filters select evidence, not the playback sequence.

See [Methodology](METHODOLOGY.md) for denominators, forecast rules and limits on what the data can show.

## Train with an Ascent replay

Training opens before round 9 of a simulated defense half. Select a round on the timeline to see what the model knew before that round. Play advances every six seconds. Accuracy scores the route calls from the active training replay, not the tournament forecasts.

To use your own data, choose `Import replay` and download the [example JSON](src/ascent.json). Edit the example, select the file and choose `Start replay`. `Restore demo` returns to the simulation. The browser reads the file locally and does not persist it after reload.

The importer accepts a JSON object with `map` set to `Ascent`, `simulated` set to `true` or `false`, and `rounds` containing exactly 12 objects in chronological order. The file limit is 100,000 bytes. Raw game recordings and the tournament snapshot use different formats and cannot be imported here.

| Round field | Accepted value |
| --- | --- |
| `credits` | Integer starting balance, 0–9,000. |
| `team` | `Pistol` on round 1 only, then `Save`, `Light` or `Full`. |
| `utility` | Integer budget for abilities, 0–1,500 credits. |
| `weapon` | Optional carried gun: `Classic`, `Ghost`, `Sheriff`, `Stinger`, `Spectre`, `Bulldog` or `Vandal`. Defaults to `Classic`. |
| `route` | First committed attack: `A`, `Mid` or `B`. This can differ from the plant site. |
| `firstUtility` | First attacking utility lane: `A`, `Mid`, `B` or `null` if unused. |
| `entry` | Integer seconds from round start to the committed push, 0–100. |
| `won` | `true` if defenders won, otherwise `false`. |

## Train the Operator and plant-site models

These offline models are separate from the browser replay. One predicts defensive Operator possession at buy-phase end. The other estimates A/B/C probabilities **if the attackers plant**. Use Python 3.12 and [uv](https://docs.astral.sh/uv/). From the project root:

```sh
uv venv --python 3.12
uv pip install -r ml/requirements.txt
# Skip the clone if you already have the official feeds.
git clone --filter=blob:none --sparse https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git ../stl-hackathon-2026-grid-starter
git -C ../stl-hackathon-2026-grid-starter sparse-checkout set val meta
.venv/bin/python -m unittest ml.test_pipeline
.venv/bin/python -m ml.extract
.venv/bin/python -m ml.train
.venv/bin/python -m ml.train_sites
```

For an existing checkout, set `STL_DATA_DIR` to its root. Extraction streams VCT Americas and Game Changers NA feeds into `../roundiq-ml/rounds.csv`. Run training again without extracting to reuse that file. The same directory holds the CatBoost model (`operator.cbm`), held-out probabilities and outcomes (`forecasts.csv`) and evaluation (`metrics.json`).

Rerun `ml.extract` once if your CSV predates opening telemetry. `ml.train_sites` writes `site.cbm` (pre-buy), `site_15s.cbm` (15 seconds after barrier drop), `site_forecasts.csv` and `site_metrics.json`. The CSV includes the browser baseline, pre-buy probabilities (`p_A` through `p_C`) and opening probabilities (`p15_A` through `p15_C`). Blank opening forecasts mean the round was ineligible. Use `legal_probabilities` from `ml/train_sites.py` on raw model probabilities to remove C on two-site maps.

The [GRID license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md) limits this workflow to eligible participants during the hackathon, including judging. Keep feeds, extracts and weights outside the public repository. Do not distribute the model outside the project or use it or the data after the license ends.

## Project layout

| Path | Responsibility |
| --- | --- |
| [src/main.tsx](src/main.tsx) | React navigation, replay controls, file import and training accuracy. |
| [src/scouting.ts](src/scouting.ts) | Tournament data validation, weapon counts and plant forecasts. |
| [src/Tournament.tsx](src/Tournament.tsx) | Scouting filters, round evidence and recorded playback. |
| [src/engine.ts](src/engine.ts) | Training schema, route calls, patterns and buy rules. |
| [src/TacticalMap.tsx](src/TacticalMap.tsx) and [src/Insights.tsx](src/Insights.tsx) | Training schematic, loadouts and coaching notes. |
| [test/](test/) | Dataset checks, forecast isolation and economy tests. |

## Cloud9 hackathon submission

RoundIQ targets [Category 1: VALORANT tactical scouting](https://cloud9.devpost.com/details/submission-specifics). The walkthrough above demonstrates the Operator profile. The [official rules](https://cloud9.devpost.com/rules) require the following before submission:

- Use a qualifying JetBrains tool to develop the project and describe the work done with it. A list of compatible IDEs is not evidence of use.
- Confirm permission to publish and submit the third-party data. Attribution alone does not grant redistribution rights. The bundled records come from VLR.gg, not GRID.
- Publish a public repository with run instructions and an open-source license at its root. Provide a working hosted demo.
- Include the project description, tooling explanation, methodology and a public YouTube demonstration under three minutes.
