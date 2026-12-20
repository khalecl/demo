# Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE.
"""Step 3 test: each fault 20 times and the healthy case 20 times, each with different noise (seed).
A fault starts at 30 min at size zero and grows to full size over 3 h; each run lasts 5 h.
Found = an alert on the faulty cell after the fault started. Delay = alert time minus fault start.
False alarm = any alert on a cell without a fault (healthy runs, and the two healthy cells in fault runs)."""
import json, sys, os
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import detector as D
S = D.S
CASES = ['salt', 'wear', 'belt', 'bearing', 'sensor_frozen', 'sensor_drift', 'healthy']
START, HOURS, N = 1800, 5, 20
MISMATCH = os.environ.get('MISMATCH') == '1'


def one(job):
    kind, i = job
    seed = 1000 + i * 17 + CASES.index(kind) * 1009
    p = S.Plant(seed)
    if MISMATCH: import random; p.mismatch(random.Random(seed + 5))
    cell = S.C.CELLS[i % 3]; sensor = S.SENSORS[i % 6] if kind == 'sensor_frozen' else 'motor_kw'
    if kind != 'healthy': p.add_fault(cell, kind, START, sensor)
    ds = {t: D.CellDetector(t) for t in S.C.CELLS}; hit = None; false = 0; fa_seen = set(); causes = set()
    for _ in range(int(HOURS * 3600)):
        for r in p.step():
            a, _ = ds[r['tag']].update(r)
            if not a: continue
            faulty = kind != 'healthy' and r['tag'] == cell
            if faulty and r['t'] >= START:
                if hit is None: hit = (r['t'] - START, a['cause'], a['confidence'])
                causes.add(a['cause'])
            elif (r['tag'], a['since']) not in fa_seen:
                fa_seen.add((r['tag'], a['since'])); false += 1
    return {'kind': kind, 'seed': seed, 'cell': cell, 'sensor': sensor if kind == 'sensor_frozen' else None,
            'found': hit is not None, 'delay_min': round(hit[0] / 60, 1) if hit else None, 'first_cause': hit[1] if hit else None,
            'confidence': hit[2] if hit else None, 'causes_shown': sorted(causes), 'false_alarms': false}


if __name__ == '__main__':
    jobs = [(k, i) for k in CASES for i in range(N)]
    with Pool(2) as pool: res = pool.map(one, jobs, chunksize=4)
    json.dump(res, open('test_results_mismatch.json' if MISMATCH else 'test_results.json', 'w'), indent=1)
    rows = []
    for k in CASES:
        R = [r for r in res if r['kind'] == k]; F = [r for r in R if r['found']]
        d = sorted(r['delay_min'] for r in F)
        right = sum(1 for r in F if r['first_cause'] == k)
        rows.append((k, len(R), len(F), right, (d[len(d) // 2] if d else None), (min(d) if d else None), (max(d) if d else None), sum(r['false_alarms'] for r in R)))
    print('case            runs found right-cause delay-median min max (min)  false-alarms')
    for r in rows: print('%-15s %4d %5d %11d %8s %5s %5s %10d' % r)
