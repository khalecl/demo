<!-- Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE. -->
# Step 3 — Detector test report

**SIMULATED DATA.** Date: 21 Dec 2026. Detector rules version 2.

## How the test was run
- Each fault was run **20 times**, and the healthy line **20 times**, each with a different random seed (different noise and feed).
- Every run lasts 5 hours. A fault starts at 30 min **at size zero** and grows to full size over 3 hours.
  The faulty cell rotates DEMO-FC-01, -02, -03. The frozen-sensor case rotates through all six sensors.
- **Found:** an alert on the faulty cell after the fault started. **Delay:** alert time minus fault start.
  Because faults start at zero, most of the delay is the fault growing to a detectable size, not the detector being slow.
- **False alarm:** any alert on a cell with no fault (all healthy runs, and the two healthy cells in every fault run):
  that is 420 cell-runs of 5 h, about 2,100 cell-hours.
- Alert rule: the 5-min smoothed difference from the physics must stay over its limit for **10 minutes**
  (power ±4 %, speed −2 rpm, bearing +4 °C, vibration +0.6 mm/s). A frozen sensor is flagged after 5 minutes without its normal noise.

## Test A — plant matches the model exactly
| Case | Runs | Found | Cause right first time | Cause right later | Detection delay, median (min–max), minutes | False alarms |
|---|---|---|---|---|---|---|
| 1 Salt build-up | 20 | 20 | 20 | 20 | 36.6 (36.2–36.9) | 0 |
| 2 Rotor wear | 20 | 20 | 20 | 20 | 33.9 (33.8–34.2) | 0 |
| 3 Belt slip | 20 | 20 | 20 | 20 | 33.7 (33.4–34.0) | 0 |
| 4 Bearing damage | 20 | 20 | 20 | 20 | 58.6 (58.4–58.9) | 0 |
| 5a Frozen sensor (all 6 sensors in turn) | 20 | 20 | 20 | 20 | 6.9 (6.8–7.0) | 0 |
| 5b Power sensor drift | 20 | 20 | 20 | 20 | 63.0 (62.0–63.6) | 0 |
| Healthy | 20 | — | — | — | — | 0 |

## Test B — plant differs from the model (more realistic)
Each cell differs from the model by a random amount: rotor power number ±3 %, vibration ±10 %, bearing temperature ±2 °C.

| Case | Runs | Found | Cause right first time | Cause right later | Detection delay, median (min–max), minutes | False alarms |
|---|---|---|---|---|---|---|
| 1 Salt build-up | 20 | 20 | 16 | 20 | 36.4 (23.1–52.0) | 0 |
| 2 Rotor wear | 20 | 20 | 20 | 20 | 35.6 (22.2–46.7) | 0 |
| 3 Belt slip | 20 | 20 | 20 | 20 | 33.5 (24.6–34.0) | 0 |
| 4 Bearing damage | 20 | 20 | 19 | 20 | 55.8 (47.8–66.0) | 0 |
| 5a Frozen sensor (all 6 sensors in turn) | 20 | 20 | 20 | 20 | 6.9 (6.8–7.0) | 0 |
| 5b Power sensor drift | 20 | 20 | 20 | 20 | 69.1 (32.4–93.5) | 0 |
| Healthy | 20 | — | — | — | — | 0 |

## What the numbers mean
- **No false alarms** in about 2,100 healthy cell-hours in each test.
- **Every fault was found.** Frozen sensors in about 7 minutes; growing faults in 0.5 to 1.5 hours after they start.
- **Naming the cause** is the weak point. In test B, 4 of 20 salt runs were first named **power sensor drift** and changed
  to salt once the vibration grew. In the first minutes, a little salt and a drifting power meter look the same:
  power is up and nothing else has moved yet. One bearing run was first named salt, then corrected to bearing.
- The **confidence** shown on the alert is lower (55 %) when the twin has only one signal to go on.

## Honest limits
- **Test A is optimistic.** The detector uses the same physics as the simulated plant, so a perfect score is partly built in. Test B is closer to reality.
- **Rules tuned on this test.** Version 1 of the rules was tested first (test B gave salt 18/20, bearing 17/20, drift 18/20 named right first).
  I changed two evidence limits and the order of the rules after seeing those errors. Version 2 is better on bearings and drift, slightly worse on salt.
  Because the rules were tuned on this test, a fresh test set would likely score a little lower.
- A real plant has effects not simulated here: changing pulp density, froth load, starts and stops, sensor dropouts.
  The limits would need retuning on real data before any real use.

## Energy (example run, salt build-up on one cell, 4 h)
The detector also adds up kWh per tonne of feed and the extra energy above the model. In the salt run, the faulty cell used
about 29 kWh more than a clean rotor would (about USD 2.9 at the assumed USD 0.10/kWh); its kWh per tonne went from 0.22 to 0.26.
Energy during a sensor fault is not counted as lost energy.
