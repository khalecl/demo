# Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE.
"""SQLite store. Every table is keyed by the same tag. Documents, spares and work history are short invented examples that
stand in for a document system (e.g. DocuWare) and an ERP / maintenance system (e.g. Oracle)."""
import sqlite3, os, json
DB = os.environ.get('TWIN_DB', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'twin.db'))
SCHEMA = """
CREATE TABLE IF NOT EXISTS assets (tag TEXT PRIMARY KEY, name TEXT, kind TEXT, location TEXT, motor_kw REAL, installed TEXT);
CREATE TABLE IF NOT EXISTS readings (tag TEXT, t INTEGER, motor_kw REAL, rotor_rpm REAL, bearing_c REAL, vib_mm_s REAL, level_pct REAL, feed_tph REAL,
  exp_motor_kw REAL, exp_rotor_rpm REAL, exp_bearing_c REAL, exp_vib_mm_s REAL, PRIMARY KEY (tag, t));
CREATE TABLE IF NOT EXISTS documents (id TEXT PRIMARY KEY, tag TEXT, title TEXT, kind TEXT, rev TEXT, note TEXT);
CREATE TABLE IF NOT EXISTS spares (id TEXT PRIMARY KEY, tag TEXT, part TEXT, stock INTEGER, lead_days INTEGER);
CREATE TABLE IF NOT EXISTS work_orders (id TEXT PRIMARY KEY, tag TEXT, date TEXT, status TEXT, title TEXT, detail TEXT);
CREATE TABLE IF NOT EXISTS alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, tag TEXT, t INTEGER, cause TEXT, title TEXT, confidence REAL, evidence TEXT, action TEXT, open INTEGER);
"""


def connect():
    c = sqlite3.connect(DB, check_same_thread=False); c.row_factory = sqlite3.Row; c.executescript(SCHEMA); return c


def seed(c, tags, MOTOR_KW=45):
    if c.execute('select count(*) from assets').fetchone()[0]: return
    for i, t in enumerate(tags):
        c.execute('insert into assets values (?,?,?,?,?,?)', (t, 'Flotation cell %d' % (i + 1), 'flotation_cell', 'Line bay %d' % (i + 1), MOTOR_KW, '2024-03-%02d' % (10 + i)))
        c.executemany('insert into documents values (?,?,?,?,?,?)', [
            ('DEMO-DS-%03d' % (i + 1), t, 'Cell datasheet', 'datasheet', 'B', 'Tank, rotor, drive data (invented)'),
            ('DEMO-OM-014-%d' % (i + 1), t, 'Mechanism O&M manual', 'manual', 'C', 'Rotor, disperser, bearing housing'),
            ('DEMO-SP-220-%d' % (i + 1), t, 'Spare parts list', 'spares', 'A', 'Rotor, stator, belt set, bearings'),
            ('DEMO-PID-07-%d' % (i + 1), t, 'P&ID sheet 7', 'drawing', '3', 'Level control, air, launder')])
        c.executemany('insert into spares values (?,?,?,?,?)', [
            ('DEMO-SPR-%d-1' % (i + 1), t, 'Rotor (rubber covered)', 1, 70), ('DEMO-SPR-%d-2' % (i + 1), t, 'V-belt set (4)', 6, 5),
            ('DEMO-SPR-%d-3' % (i + 1), t, 'Bearing set, mechanism', 2, 21)])
        c.executemany('insert into work_orders values (?,?,?,?,?,?)', [
            ('WO-DEMO-%d01' % (i + 1), t, '2026-09-14', 'closed', 'Rotor inspection', 'Light scale removed from rotor and disperser'),
            ('WO-DEMO-%d02' % (i + 1), t, '2026-06-02', 'closed', 'Belt replacement', 'V-belt set replaced, tension set'),
            ('WO-DEMO-%d03' % (i + 1), t, '2026-02-20', 'closed', 'Bearing lubrication', 'Mechanism bearings regreased')])
    c.commit()
