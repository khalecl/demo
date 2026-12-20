# Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE.
"""Digital Twin demo: three flotation cells in a row with a feed box and a discharge box (all tags invented, DEMO-...).
Numbers come from the twin config file (path in TWIN_CONFIG, default /home/claude/twin/config.py)."""
import importlib.util, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from gen_common import part, pipe, save

spec = importlib.util.spec_from_file_location('cfg', os.environ.get('TWIN_CONFIG', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sim', 'config.py')))
C = importlib.util.module_from_spec(spec); spec.loader.exec_module(C)

W, H, yb = C.CELL_WIDTH, C.CELL_HEIGHT, 0.25
pitch = W + C.CELL_GAP
xs = [(i - 1) * pitch for i in range(len(C.TAGS))]
y1 = yb + H; yTop = y1 + 0.45
MOTOR_STAND, MOTOR_POST = 0.52, 0.19
ratio = C.DRIVEN_PULLEY_D / C.DRIVER_PULLEY_D

for tag, x in zip(C.TAGS, xs):
    part(tag, 'flotation_cell', 'Flotation cell', tag, [W, H], (x, 0, 0),
         {'kind': 'cell', 'rotor': C.ROTOR_DIAMETER, 'vanes': C.ROTOR_VANES, 'level': C.PULP_LEVEL, 'turns': 1, 'motorX': -C.BELT_CENTRES, 'motorStand': MOTOR_STAND, 'motorPost': MOTOR_POST})
    bx = x - C.BELT_CENTRES / 2; by = yTop + 0.55
    part(tag + '/belt', 'belt', 'V-belt drive', '', [C.BELT_CENTRES, C.DRIVER_PULLEY_D, C.DRIVEN_PULLEY_D], (bx, by, 0),
         {'kind': 'v_belt', 'grooves': 4}, rot=[90, 0, 0])
    part(tag + '/motor', 'motor', 'Motor %d kW' % C.MOTOR_KW, '', [], (x - C.BELT_CENTRES, by + 0.05, 0),
         {'kw': C.MOTOR_KW, 'mount': 'vertical', 'turns': round(ratio)})
    part(tag + '/level', 'transmitter', 'Level transmitter', '', [], (x + W / 2 + 0.25, yb + 0.5, W / 2 - 0.4),
         {'kind': 'pressure', 'stand': False}, rot=[0, 180, 0])
    part(tag + '/bearing_sensor', 'sensor', 'Bearing temperature + vibration sensor', '', [0.25, 0.03],
         (x + 0.22, yTop + 0.15, 0), {'axis': 'x', 'head': True})

xf, xd = xs[0] - W / 2 - 0.6 - C.BOX_WIDTH / 2, xs[-1] + W / 2 + 0.6 + C.BOX_WIDTH / 2
part('DEMO-FEED', 'flotation_cell', 'Feed box', 'DEMO-FEED', [C.BOX_WIDTH, C.BOX_HEIGHT], (xf, 0, 0), {'kind': 'feed_box'})
part('DEMO-DISCH', 'flotation_cell', 'Discharge box', 'DEMO-DISCH', [C.BOX_WIDTH, C.BOX_HEIGHT], (xd, 0, 0), {'kind': 'discharge_box'})
part('DEMO-PLC-01', 'plc_panel', 'PLC panel', 'DEMO-PLC-01', [0.8, 2.0, 0.4], (xs[1], 0, W / 2 + 2.2), {'io': 8}, rot=[0, 180, 0])

# pulp connections box -> cell -> cell -> box (between walls, at 35 % of the wall height)
yc = yb + H * 0.35
ends = [xf + C.BOX_WIDTH / 2] + [v for x in xs for v in (x - W / 2, x + W / 2)] + [xd - C.BOX_WIDTH / 2]
for i in range(0, len(ends), 2):
    pipe('DEMO-PULP-%d' % (i // 2 + 1), 'Pulp connection', '', 0.3, [(ends[i], yc, 0), (ends[i + 1], yc, 0)])

save('flotation-twin.json', {'title': 'Digital Twin demo: flotation line DEMO-FC-01..03 (SIMULATED)', 'note': 'Invented demo, not a real plant.'})
