<!-- Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE. -->
# Flotation Digital Twin — one-page guide

**All data in this demo is simulated. The demo only reads; it never controls a machine.**

## What the demo is
A Digital Twin is a live copy of a machine on a screen. It knows how the machine *should* behave (from physics),
compares that with what the sensors say, and warns you early when the two drift apart. It also puts the machine's
documents, repair history and energy use in one place, linked by the same tag.

## What each part stands for in a real plant

| In the demo | In a real plant |
|---|---|
| The 3D model of the three cells | The real flotation line, built from the plant's drawings, with the real tags |
| The simulator (`sim/simulator.py`) | The plant itself and its SCADA / PLC system, which measure power, speed, temperature, vibration, level and feed |
| The recorded situations on the page | Readings stored in the plant historian |
| The physics model ("expected" dashed line) | The same: how the cell should run at today's feed, if nothing were wrong |
| The detector (`backend/detector.py`) | The twin's "brain": it watches the gap between reading and model and names the likely cause |
| Green / amber / red on the 3D cells | Health status for the control room and the maintenance team |
| Documents tab (invented list) | The document system, e.g. DocuWare: datasheets, manuals, P&IDs for that tag |
| Work history and spares (invented) | The maintenance / ERP system, e.g. Oracle: past work orders, spare parts and stock |
| "Draft work request" | A work request in the maintenance system, waiting for a person to approve it |
| Energy tab | kWh per tonne of feed and the cost of a fault, from the plant's energy meters |
| Trainer panel and fault buttons | Only for training. A real twin has no way to create faults |

## What would change when it is connected to real systems
- **SCADA / historian:** the simulator is removed. The twin reads the real tags through a read-only link
  (for example OPC UA, or the historian's interface), usually through a separate network zone, so the twin can never
  write to the control system. Sensor names, units and update rates must be mapped once, tag by tag.
- **Oracle (maintenance / ERP):** the Work history and Spares tabs read real work orders and stock for each tag.
  "Draft work request" creates a *draft* in Oracle; a planner still reviews and approves it there.
- **DocuWare (documents):** the Documents tab lists the real documents filed under the tag and opens them in DocuWare,
  with the user's own login and rights.
- **ArcGIS (maps):** each asset gets a location on the site map. The twin can show where the cell is, the route to it
  and nearby equipment, and ArcGIS can show the twin's health colours on the plant map.
- **The model and limits:** the physics numbers marked ASSUMED (power number, efficiencies, alarm limits) are tuned
  on a few weeks of real, healthy data before the twin is trusted. The test report shows why: when the plant and the
  model differ, naming the cause gets harder.
- **People and security:** logins come from the company directory; who may see, draft and approve is set by role.
  All data stays on the company's own servers.

## How to use the page
1. Open the page. Each cell shows its status; click a cell to select it.
2. **Live** tab: each reading (dark line) against what the physics expects (dashed line).
3. When a cell turns amber or red, read the alert: what is wrong, the evidence, how sure the twin is, what to do.
4. Press **Draft work request** to prepare the request for a person to approve. Nothing is sent.
5. Trainers: press **T** for the trainer panel to pick a situation, change the speed, or use live mode.

*Demo by Dr. Khaled Diab · © 2026 · All rights reserved.*
