# Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE.
"""Plays the role of the plant and SCADA for the flotation twin. One reading per cell per second.
All numbers come from config.py. Run:  python3 simulator.py --hours 4 --fault salt --cell DEMO-FC-02 --start 1800
Faults: salt | wear | belt | bearing | sensor_frozen | sensor_drift  (sensor faults also take --sensor)."""
import argparse, json, math, random, importlib.util, os
H = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('cfg', os.environ.get('TWIN_CONFIG', os.path.join(H, 'config.py'))); C = importlib.util.module_from_spec(spec); spec.loader.exec_module(C)
SENSORS = ['motor_kw', 'rotor_rpm', 'bearing_c', 'vib_mm_s', 'level_pct', 'feed_tph']
RATIO = C.DRIVER_PULLEY_D / C.DRIVEN_PULLEY_D


def ambient(t):
    return C.AMBIENT_C + C.AMBIENT_SWING * math.sin(2 * math.pi * (t / 86400.0 - 0.25))


def physics(feed_tph, faults=None):
    """Steady healthy (or faulty) drive values. Shared with the detector: the 'expected' model is physics(feed, None)."""
    f = faults or {}
    D = C.ROTOR_DIAMETER * (1 + f.get('salt', 0) - f.get('wear', 0))
    Np = C.POWER_NUMBER * (1 + 0.04 * f.get('salt', 0) / C.FAULT_FULL['salt']) * (1 + f.get('np_err', 0))   # np_err: plant differs from the model   # rough salt crust adds about 4 % drag
    belt_slip = C.BELT_SLIP + f.get('belt', 0)
    fric_kw = 0.6 * f.get('bearing', 0)                                               # extra bearing friction, kW
    # solve motor slip and power together (slip grows with load); a few fixed-point steps are enough
    s = C.MOTOR_SLIP_RATED * 0.7
    for _ in range(6):
        n_motor = C.SYNC_RPM * (1 - s)
        n_rotor = n_motor * RATIO * (1 - belt_slip)
        N = n_rotor / 60.0
        p_shaft = Np * C.PULP_DENSITY * N ** 3 * D ** 5 / 1000.0 + fric_kw
        p_motor_out = p_shaft / C.BELT_EFF + (f.get('belt', 0) * 0.5 * p_shaft)          # slipping belt wastes power as heat
        s = C.MOTOR_SLIP_RATED * p_motor_out / C.MOTOR_KW
    p_elec = p_motor_out / C.MOTOR_EFF
    n_ref = C.SYNC_RPM * (1 - C.MOTOR_SLIP_RATED * 0.7) * RATIO * (1 - C.BELT_SLIP)
    t_rise = C.BEARING_RISE_C * (n_rotor / n_ref) + 30.0 * f.get('bearing', 0) + f.get('t_err', 0)
    imbalance = f.get('salt', 0) / C.FAULT_FULL['salt'] * 1.6 + f.get('wear', 0) / C.FAULT_FULL['wear'] * 0.5
    vib = C.VIB_BASE * (n_rotor / n_ref) ** 2 * (1 + imbalance) + 5.0 * f.get('bearing', 0) ** 1.5 + 0.6 * f.get('belt', 0) / C.FAULT_FULL['belt']
    vib *= 1 + f.get('vib_err', 0)
    return {'motor_kw': p_elec, 'rotor_rpm': n_rotor, 'bearing_rise': t_rise, 'vib_mm_s': vib}


class Cell:
    def __init__(self, tag, rng):
        self.tag, self.rng = tag, rng
        self.T = ambient(0) + C.BEARING_RISE_C
        self.faults = {}
        self.frozen = {}      # sensor -> frozen value
        self.drift = {}       # sensor -> drift fraction now

    def read(self, t, feed, level, dt=1.0):
        ph = physics(feed, self.faults)
        Tss = ambient(t) + ph['bearing_rise']
        self.T += (Tss - self.T) * dt / C.BEARING_TAU_S                  # first-order heating / cooling
        true = {'motor_kw': ph['motor_kw'], 'rotor_rpm': ph['rotor_rpm'], 'bearing_c': self.T, 'vib_mm_s': ph['vib_mm_s'],
                'level_pct': level, 'feed_tph': feed}
        out = {}
        for k in SENSORS:
            v = true[k] * (1 + self.drift.get(k, 0)) + self.rng.gauss(0, C.NOISE[k])
            if k in self.frozen:
                if self.frozen[k] is None: self.frozen[k] = round(v, 2)
                v = self.frozen[k]
            out[k] = round(max(0.0, v), 2)
        return out, true


class Plant:
    def __init__(self, seed=1):
        self.rng = random.Random(seed)
        self.cells = {tag: Cell(tag, self.rng) for tag in C.CELLS}
        self.t, self.feed, self.level, self.valve, self.integ = 0.0, C.FEED_TPH, C.LEVEL_SET, 0.5, 0.0
        self.plan = []        # (tag, kind, start_s, sensor)
        A = C.CELL_LENGTH * C.TANK_WIDTH * 3                              # whole bank plan area, m2
        self.area = A

    def mismatch(self, rng):
        """Make each cell differ a little from the model, as a real plant does (used in the harder test)."""
        for c in self.cells.values(): c.faults.update({'np_err': rng.uniform(-0.03, 0.03), 'vib_err': rng.uniform(-0.1, 0.1), 't_err': rng.uniform(-2, 2)})

    def add_fault(self, tag, kind, start, sensor=None):
        self.plan.append((tag, kind, start, sensor))

    def step(self, dt=1.0):
        self.t += dt
        # feed: slow random wander (Ornstein-Uhlenbeck)
        self.feed += (C.FEED_TPH - self.feed) * dt / 900 + self.rng.gauss(0, C.FEED_WANDER * math.sqrt(2 * dt / 900))
        # level: flow balance in the bank, outflow through the dart valves under PI control
        rho_s = 2000.0
        q_in = self.feed / C.FEED_SOLIDS / 3600 * (C.FEED_SOLIDS / rho_s + (1 - C.FEED_SOLIDS) / 1200.0) * 1000   # m3/s pulp
        h = self.level / 100 * C.TANK_DEPTH
        q_out = self.valve * 0.18 * math.sqrt(max(h, 0.01))              # valve flow ~ opening x sqrt(head)
        h += (q_in - q_out) * dt / self.area
        self.level = h / C.TANK_DEPTH * 100
        e = self.level - C.LEVEL_SET; self.integ += e * dt
        self.valve = min(1, max(0.02, 0.5 + C.LEVEL_KP * (e + self.integ / C.LEVEL_TI)))
        # faults grow slowly
        for tag, kind, start, sensor in self.plan:
            g = min(1.0, max(0.0, (self.t - start) / C.FAULT_RAMP_S))
            cell = self.cells[tag]
            if kind == 'sensor_frozen':
                if g > 0 and sensor not in cell.frozen: cell.frozen[sensor] = None
            elif kind == 'sensor_drift':
                cell.drift[sensor] = g * C.FAULT_FULL['sensor_drift']
            else:
                cell.faults[kind] = g * C.FAULT_FULL[kind]
        rows = []
        for i, (tag, cell) in enumerate(self.cells.items()):
            lvl = self.level + (1 - i) * 0.6                               # small hydraulic gradient along the bank
            r, true = cell.read(self.t, self.feed, lvl, dt)
            rows.append({'t': int(self.t), 'tag': tag, **r})
        return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--hours', type=float, default=4)
    ap.add_argument('--fault', default='')
    ap.add_argument('--cell', default=C.CELLS[1])
    ap.add_argument('--sensor', default='motor_kw')
    ap.add_argument('--start', type=float, default=1800)
    ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--out', default='run.jsonl')
    a = ap.parse_args()
    p = Plant(a.seed)
    if a.fault: p.add_fault(a.cell, a.fault, a.start, a.sensor)
    with open(a.out, 'w') as f:
        for _ in range(int(a.hours * 3600)):
            for r in p.step(): f.write(json.dumps(r) + '\n')
    print('wrote', a.out)


if __name__ == '__main__':
    main()
