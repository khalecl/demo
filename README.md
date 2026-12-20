<!-- Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE. -->
# Flotation Digital Twin — Demo by Dr. Khaled Diab

**SIMULATED DATA. Proprietary. Licensed to run only at https://khalecl.github.io/demo/.**

A plant engineer opens the page, sees three flotation cells (DEMO-FC-01…03) in 3D, clicks one, and sees its
live readings against the values the physics expects. When a fault grows, the cell turns amber, then red.

## What is in the repo
| Path | What it is |
|---|---|
| `index.html` | The page: 3D view, Live / Documents / Work history / Energy tabs, replay controls |
| `assets/model.bin` | 3D model (GLB), encrypted |
| `assets/run.bin` | Recorded 4-hour simulated run (salt build-up on DEMO-FC-02), encrypted |
| `sim/config.py` | Every assumed number, each marked ASSUMED |
| `sim/simulator.py` | Python plant + SCADA simulator, one reading per second, five faults |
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

## Rebuild the assets
```
python3 tools/record_run.py /tmp/run.json
python3 tools/encrypt_assets.py path/to/flotation_line.glb /tmp/run.json
```

## Status
Step 1 (3D model) and Step 2 (simulator) done. The health colours use a simple preview rule.
Next: Step 3 detector and test report, Step 4 full page (alert card, "Draft work request", trainer panel), Step 5 guide.
