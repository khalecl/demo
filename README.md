<!-- Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE. -->
# Flotation Digital Twin — Demo by Dr. Khaled Diab

**SIMULATED DATA. Proprietary. Licensed to run only at https://khalecl.github.io/demo/.**

A plant engineer opens the page, sees a line of three self-aerating flotation cells in 3D, clicks one, and sees its
live readings against the values the physics expects. When a fault grows, the cell turns amber, then red.

## Second demo: diamond growing plant
`diamond-plant/` is a separate demo: https://khalecl.github.io/demo/diamond-plant/ . Walk through the plant, guided tour, HAZOP nodes, people at work.
Plain files, no build. It loads the 3D parts, the guide and the workers from https://khalecl.github.io/patent2glb/ . It has its own `LICENSE`.

## What is in the repo
| Path | What it is |
|---|---|
| `index.html` | The page: 3D view, Live / Documents / Work history / Energy tabs, replay controls |
| `assets/model.bin` | 3D model of the line (GLB), encrypted |
| `assets/run.bin` | Seven recorded 4-hour situations (healthy + each fault) with the detector's alerts, encrypted |
| `sim/config.py` | Generic set of assumed numbers, each marked ASSUMED. The site's recorded situations were made with a private config (`TWIN_CONFIG=...`) that is not in this repo |
| `sim/simulator.py` | Python plant + SCADA simulator, one reading per second, five faults |
| `backend/detector.py` | Detector: physics expected values, 10-minute persistence, cause from the pattern, confidence, energy |
| `backend/app.py`, `backend/db.py` | FastAPI + SQLite back end (assets, readings, documents, work_orders, alerts; spares). Read-only towards the plant |
| `GUIDE.md` | One-page guide: what each part stands for in a real plant, and what changes with real Oracle, DocuWare, ArcGIS and SCADA |
| `backend/test_detector.py`, `TEST_REPORT.md` | Step 3 test: each fault 20 times + healthy 20 times; true results |
| `tools/` | Build scripts: scene generator, GLB export (need Patent2GLB), run recorder, asset encryption |

## Protection
1. **Site lock.** The page runs only at `https://khalecl.github.io/demo/` and refuses to run inside another site's frame.
2. **Encrypted assets.** The model and the data are AES-256-GCM encrypted. The key is derived from the page's own address,
   so a copy hosted anywhere else cannot decrypt them, even if the lock check is removed.
3. **Branding.** "Demo by Dr. Khaled Diab" in the header, a watermark over the 3D view, copyright in the footer and in every file.
4. **Licence.** `LICENSE`: all rights reserved, viewing only, only at the address above.

This is strong deterrence, not absolute protection: anything a browser can show, a determined person can capture
(for example by reading the decrypted model from the browser's memory on the real site). For stronger control, the data
must come from a server that checks who is asking.

## What you see in 3D
- Tank colour: green healthy, amber "watch" (twin not sure yet), red fault. A label over each cell names the problem.
- Rotor speed follows the measured speed (belt slip shown 3x larger). Salt crust grows on the rotor; a worn rotor
  shrinks and turns rust-coloured; a damaged bearing glows hot; high vibration shakes the drive; a suspect sensor blinks.
- Part labels (switch them off in the legend) show live values on the motor, rotor, bearing, sensor and level transmitter.

## Trainer panel (hidden)
Press **T** (or triple-tap the clock on a phone, or open the page with `#trainer`). It has:
- the recorded situations (healthy and each fault), the time speed (1× to 600×), and jumps to the fault start or the first alert;
- **live mode**: enter the HTTPS address of the back end, connect, then start or clear faults in the simulated plant
  and watch the twin find them. Live mode needs the back end on HTTPS that allows `https://khalecl.github.io`.

## Run the back end (optional; the page does not need it)
```
cd backend && pip install -r requirements.txt && uvicorn app:app --port 8000
```
Endpoints: `/api/assets`, `/api/assets/{tag}`, `/api/readings/{tag}`, `/api/alerts`, `/api/work_requests/draft` (returns a draft, sends nothing),
`/api/trainer/fault`, `/api/trainer/reset`, `/api/trainer/state`, `/api/trainer/speed/{x}` (simulator only).
To run it on the line model used by the site, point `TWIN_CONFIG` at the matching private config.

## Rebuild the assets
```
python3 tools/record_run.py /tmp/run.json.gz
python3 tools/encrypt_assets.py path/to/flotation_line.glb /tmp/run.json.gz
python3 tools/stamp_version.py     # new asset version, so browsers fetch the new files
python3 backend/test_detector.py; MISMATCH=1 python3 backend/test_detector.py
```

## Status
Steps 1–4 done: 3D model, simulator, detector + back end + test report, and the page (3D health colours, four tabs,
alert card, draft work request, hidden trainer panel, live mode, recorded situations). Step 5 (guide) done: see `GUIDE.md`.
