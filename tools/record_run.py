# Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE.
"""Record one simulated run for the static page: salt build-up on DEMO-FC-02 from minute 10, 4 h, one point every 10 s,
with the healthy expected value (same physics, no fault) beside each reading."""
import json, sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'sim'))
import simulator as S
p = S.Plant(seed=7); p.add_fault('DEMO-FC-02', 'salt', 600)
out = {'banner': 'SIMULATED DATA', 'step_s': 10, 'fault': {'tag': 'DEMO-FC-02', 'kind': 'salt', 'start_s': 600}, 'tags': S.C.CELLS, 'rows': []}
for k in range(4 * 3600):
    rows = p.step()
    if k % 10: continue
    for r in rows:
        e = S.physics(r['feed_tph'])
        r['exp'] = {'motor_kw': round(e['motor_kw'], 2), 'rotor_rpm': round(e['rotor_rpm'], 2), 'vib_mm_s': round(e['vib_mm_s'], 2),
                    'bearing_c': round(S.ambient(r['t']) + e['bearing_rise'], 2)}
        out['rows'].append(r)
json.dump(out, open(sys.argv[1], 'w'), separators=(',', ':')); print('rows', len(out['rows']))
