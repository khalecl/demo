# Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE.
"""Twin back end (read-only towards the plant: it never sends a command to any machine).
Run:  uvicorn app:app --port 8000      (needs fastapi, uvicorn)
A background thread plays the simulator (the 'plant + SCADA') at SPEED x real time, stores readings, runs the detector."""
import os, threading, time
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import detector as D, db
S, C = D.S, D.S.C
SPEED = float(os.environ.get('TWIN_SPEED', '60'))
app = FastAPI(title='Flotation Digital Twin (SIMULATED DATA) — Demo by Dr. Khaled Diab')
app.add_middleware(CORSMiddleware, allow_origins=['https://khalecl.github.io', 'http://localhost:8000'], allow_methods=['GET', 'POST'], allow_headers=['*'])
con = db.connect(); db.seed(con, C.CELLS); lock = threading.Lock()
plant = S.Plant(seed=int(time.time()) % 10000); dets = {t: D.CellDetector(t) for t in C.CELLS}; state = {'speed': SPEED, 'running': True}


def loop():
    while True:
        if not state['running']: time.sleep(0.2); continue
        steps = max(1, int(state['speed'] / 10))
        with lock:
            for _ in range(steps):
                for r in plant.step():
                    a, e = dets[r['tag']].update(r)
                    con.execute('insert or replace into readings values (?,?,?,?,?,?,?,?,?,?,?,?)', (r['tag'], r['t'], r['motor_kw'], r['rotor_rpm'], r['bearing_c'], r['vib_mm_s'],
                                r['level_pct'], r['feed_tph'], e['motor_kw'], e['rotor_rpm'], e['bearing_c'], e['vib_mm_s']))
                    last = con.execute('select id, cause from alerts where tag=? and open=1', (r['tag'],)).fetchone()
                    if a and (not last or last['cause'] != a['cause']):
                        if last: con.execute('update alerts set open=0 where id=?', (last['id'],))
                        con.execute('insert into alerts (tag,t,cause,title,confidence,evidence,action,open) values (?,?,?,?,?,?,?,1)', (r['tag'], r['t'], a['cause'], a['title'], a['confidence'], a['evidence'], a['action']))
                    elif not a and last: con.execute('update alerts set open=0 where id=?', (last['id'],))
            con.execute('delete from readings where t < ?', (plant.t - 6 * 3600,)); con.commit()
        time.sleep(0.1)


threading.Thread(target=loop, daemon=True).start()
rows = lambda q, *a: [dict(r) for r in con.execute(q, a).fetchall()]


@app.get('/api/assets')
def assets(): return {'banner': C.BANNER, 'assets': rows('select * from assets')}


@app.get('/api/assets/{tag}')
def asset(tag: str):
    a = rows('select * from assets where tag=?', tag)
    if not a: raise HTTPException(404, 'unknown tag')
    return {'banner': C.BANNER, 'asset': a[0], 'documents': rows('select * from documents where tag=?', tag), 'spares': rows('select * from spares where tag=?', tag),
            'work_orders': rows('select * from work_orders where tag=? order by date desc', tag), 'alerts': rows('select * from alerts where tag=? order by t desc limit 20', tag),
            'energy': dets[tag].energy()}


@app.get('/api/readings/{tag}')
def readings(tag: str, minutes: int = 120):
    with lock: return {'banner': C.BANNER, 'rows': rows('select * from readings where tag=? and t >= ? order by t', tag, plant.t - minutes * 60)}


@app.get('/api/alerts')
def alerts(open_only: bool = True): return {'banner': C.BANNER, 'alerts': rows('select * from alerts' + (' where open=1' if open_only else '') + ' order by t desc')}


class WorkRequest(BaseModel):
    tag: str; title: str; detail: str; priority: str = 'normal'; requested_by: str = ''


@app.post('/api/work_requests/draft')
def draft(w: WorkRequest):
    """Fills a work request for a person to approve. Sends nothing and creates nothing in any real system."""
    return {'status': 'DRAFT - not sent', 'request': w.model_dump(), 'note': 'A person must review and submit this in the maintenance system.'}


class Fault(BaseModel):
    tag: str; kind: str; sensor: str = 'motor_kw'


@app.post('/api/trainer/fault')
def start_fault(f: Fault):
    """Trainer only: start a fault in the SIMULATOR (never in a real plant)."""
    if f.tag not in C.CELLS or f.kind not in D.CAUSES: raise HTTPException(400, 'bad tag or fault')
    with lock: plant.add_fault(f.tag, f.kind, plant.t, f.sensor)
    return {'ok': True, 'sim_time': plant.t}


@app.post('/api/trainer/speed/{x}')
def speed(x: float): state['speed'] = max(1.0, min(600.0, x)); return state
