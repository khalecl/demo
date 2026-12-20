# Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE.
"""Record the situations for the static page (no server needed). Each: 4 h, one point every 10 s per cell, with the healthy
expected value, the detector's alert, energy, and the true fault size (used only to drive the 3D animation).
Recorded faults grow over 1.5 h (not 3 h) so they are quicker to watch."""
import json, sys, os, gzip
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'backend'))
import detector as D
S = D.S; S.C.FAULT_RAMP_S = 5400
SITS = [('healthy', 'Healthy line', None, None, None), ('salt', 'Salt build-up on the rotor', 1, 'salt', None),
        ('wear', 'Rotor wear', 0, 'wear', None), ('belt', 'Belt slip', 2, 'belt', None),
        ('bearing', 'Bearing damage', 1, 'bearing', None), ('frozen', 'Frozen vibration sensor', 0, 'sensor_frozen', 'vib_mm_s'),
        ('drift', 'Power sensor drift', 2, 'sensor_drift', 'motor_kw')]
SITS = [(a, b, S.C.CELLS[c] if c is not None else None, d, e) for a, b, c, d, e in SITS]
CFG = S.C
MECH = dict(zip(CFG.CELLS, getattr(CFG, 'MECHS', [t + '' for t in CFG.CELLS])))
K = ['motor_kw', 'rotor_rpm', 'bearing_c', 'vib_mm_s', 'level_pct', 'feed_tph']
out = {'banner': 'SIMULATED DATA', 'step_s': 10, 'tags': S.C.CELLS, 'mech': MECH, 'title': getattr(CFG, 'EQUIPMENT', 'Flotation cell line') + ' — ' + ', '.join(S.C.CELLS),
       'feed_box': getattr(CFG, 'CONNECTION_BOX', 'DEMO-FEED'), 'disch_box': getattr(CFG, 'DISCHARGE_BOX', 'DEMO-DISCH'), 'nominal_kw': CFG.MOTOR_KW, 'keys': K, 'causes': {k: list(v) for k, v in D.CAUSES.items()}, 'situations': []}
for sid, name, tag, kind, sensor in SITS:
    p = S.Plant(seed=11 + len(out['situations'])); start = 600
    if kind: p.add_fault(tag, kind, start, sensor)
    ds = {t: D.CellDetector(t) for t in S.C.CELLS}; cells = {t: [] for t in S.C.CELLS}; alerts = []
    for k in range(4 * 3600):
        rows = p.step()
        for r in rows:
            a, e = ds[r['tag']].update(r)
            if k % 10: continue
            ai = None
            if a:
                key = (a['tag'], a['cause'], a['since'])
                if not alerts or (alerts[-1]['tag'], alerts[-1]['cause'], alerts[-1]['since']) != key:
                    alerts.append({k2: a[k2] for k2 in ('tag', 'cause', 'title', 'why', 'action', 'since', 'sensor')}); alerts[-1]['conf'] = a['confidence']
                ai = len(alerts) - 1; alerts[ai]['evidence'] = a['evidence']; alerts[ai]['conf'] = a['confidence']
            cell = p.cells[r['tag']]; sev = 0.0
            if kind and r['tag'] == tag: sev = round(min(1, max(0, (p.t - start) / S.C.FAULT_RAMP_S)), 3)
            en = ds[r['tag']].energy()
            cells[r['tag']].append([r[x] for x in K] + [round(e['motor_kw'], 2), round(e['rotor_rpm'], 2), round(e['bearing_c'], 2), round(e['vib_mm_s'], 2), ai, sev, en['kwh_per_t'], en['extra_kwh']])
    out['situations'].append({'id': sid, 'name': name, 'tag': tag, 'kind': kind, 'sensor': sensor, 'start_s': start, 'cells': cells, 'alerts': alerts})
    print(sid, 'alerts:', [(a['tag'], a['title'], a['since']) for a in alerts])
raw = json.dumps(out, separators=(',', ':')).encode()
open(sys.argv[1], 'wb').write(gzip.compress(raw, 9)); print('MB raw', len(raw) / 1e6)
