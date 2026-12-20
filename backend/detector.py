# Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE.
"""Fault detector. Expected values come from the same physics as the simulator with no fault. An alert is raised only when
the smoothed difference stays above its limit for HOLD_S. The likely cause is named from the pattern of differences."""
import os, sys, math
from collections import deque
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sim'))
import simulator as S
C = S.C
CAUSES = {
    'salt': ('Salt build-up on the rotor', 'Power and vibration are both above the model: the rotor is heavier and out of balance.',
             'Plan a rotor wash or descaling at the next stop; check the reagent and brine temperature.'),
    'wear': ('Rotor wear', 'Power is below the model at normal speed: the rotor is smaller than it should be.',
             'Inspect the rotor and disperser at the next stop; order a rotor if wear is confirmed.'),
    'belt': ('Belt slip', 'Rotor speed is below what the motor speed and pulley ratio give, and power has fallen with it.',
             'Check belt tension and wear; re-tension or replace the belt set.'),
    'bearing': ('Bearing damage', 'Bearing temperature and vibration are rising while power is normal.',
                'Grease and check the bearing now; plan a bearing change; watch the temperature trend every shift.'),
    'sensor_frozen': ('Frozen sensor', 'One reading has stopped changing; the other readings agree with a healthy machine.',
                      'Check the instrument and its signal path. Do not act on that reading until it is fixed.'),
    'sensor_drift': ('Power sensor drift', 'Power is off the model but speed, temperature and vibration all match a healthy machine.',
                     'Check the power transducer calibration against a clamp meter.'),
}


class CellDetector:
    def __init__(self, tag, dt=1.0):
        self.tag, self.dt = tag, dt
        self.a = dt / C.EWMA_S
        self.r = {'motor_kw': 0.0, 'rotor_rpm': 0.0, 'bearing_c': 0.0, 'vib_mm_s': 0.0}
        self.Texp = None
        self.high_s = 0.0; self.low_s = 0.0; self.active = None
        self.win = {k: deque(maxlen=int(C.FROZEN_WINDOW_S / dt)) for k in S.SENSORS}
        self.frozen_s = {k: 0.0 for k in S.SENSORS}
        self.kwh = 0.0; self.extra_kwh = 0.0; self.t_feed = 0.0

    def expected(self, r):
        e = S.physics(r['feed_tph'])
        Tss = S.ambient(r['t']) + e['bearing_rise']
        self.Texp = Tss if self.Texp is None else self.Texp + (Tss - self.Texp) * self.dt / C.BEARING_TAU_S
        return {'motor_kw': e['motor_kw'], 'rotor_rpm': e['rotor_rpm'], 'bearing_c': self.Texp, 'vib_mm_s': e['vib_mm_s']}

    def update(self, r):
        e = self.expected(r)
        for k in self.r: self.r[k] += self.a * ((r[k] - e[k]) - self.r[k])
        # energy
        self.kwh += r['motor_kw'] * self.dt / 3600; self.t_feed += r['feed_tph'] * self.dt / 3600
        if not (self.active and self.active['cause'].startswith('sensor')):   # a bad sensor is not lost energy
            self.extra_kwh += max(0.0, r['motor_kw'] - e['motor_kw']) * self.dt / 3600
        # frozen sensors
        frozen = None
        for k in S.SENSORS:
            w = self.win[k]; w.append(r[k])
            if len(w) == w.maxlen:
                m = sum(w) / len(w); sd = math.sqrt(sum((x - m) ** 2 for x in w) / len(w))
                self.frozen_s[k] = self.frozen_s[k] + self.dt if sd < C.FROZEN_STD * C.NOISE[k] else 0.0
                if self.frozen_s[k] >= C.FROZEN_HOLD_S: frozen = k
        dP = self.r['motor_kw'] / e['motor_kw']
        L = C.LIMITS
        over = (abs(dP) > L['motor_kw_frac'] or self.r['rotor_rpm'] < L['rotor_rpm'] or self.r['bearing_c'] > L['bearing_c'] or self.r['vib_mm_s'] > L['vib_mm_s'])
        if over: self.high_s += self.dt; self.low_s = 0.0
        else: self.low_s += self.dt; self.high_s = 0.0
        cause, conf = None, 0.0
        if frozen: cause, conf = 'sensor_frozen', 0.9
        elif self.high_s >= C.HOLD_S or (self.active and self.low_s < C.CLEAR_S): cause, conf = self.classify(dP)
        new = cause and (not self.active or self.active['cause'] != cause)
        if cause:
            self.active = {'tag': self.tag, 'cause': cause, 'confidence': round(conf, 2), 'since': r['t'] if new else self.active['since'],
                           'evidence': self.evidence(dP), 'sensor': frozen, 'title': CAUSES[cause][0], 'why': CAUSES[cause][1], 'action': CAUSES[cause][2]}
        else: self.active = None
        return self.active, e

    def classify(self, dP):
        E, r = C.EVIDENCE, self.r
        speed_low, vib_up, temp_up = r['rotor_rpm'] < -E['rotor_rpm'], r['vib_mm_s'] > E['vib_mm_s'], r['bearing_c'] > E['bearing_c']
        p_up, p_dn = dP > C.LIMITS['motor_kw_frac'] / 2, dP < -C.LIMITS['motor_kw_frac'] / 2
        # order matters: bearing temperature first, then speed, then power + vibration (v2 rules, see the test report)
        if temp_up and dP < 0.08: return 'bearing', min(0.95, 0.65 + 0.15 * vib_up + 0.1 * (r['bearing_c'] > 8))
        if speed_low and not p_up: return 'belt', min(0.95, 0.7 + 0.1 * p_dn + 0.1 * (r['rotor_rpm'] < -4))
        if p_up and vib_up: return 'salt', min(0.95, 0.7 + 0.1 * (r['vib_mm_s'] > 0.6) + 0.1 * (dP > 0.1))
        if p_dn: return 'wear', 0.75 if vib_up else 0.55
        if vib_up and not p_up: return 'bearing', 0.55
        return 'sensor_drift', 0.7 if abs(dP) > 0.06 else 0.55

    def evidence(self, dP):
        r = self.r
        return 'power %+.0f %% vs model, speed %+.1f rpm, bearing %+.1f °C, vibration %+.2f mm/s (10-min smoothed differences)' % (
            dP * 100, r['rotor_rpm'], r['bearing_c'], r['vib_mm_s'])

    def energy(self):
        return {'kwh': round(self.kwh, 2), 'kwh_per_t': round(self.kwh / self.t_feed, 3) if self.t_feed else None,
                'extra_kwh': round(self.extra_kwh, 2), 'extra_cost_usd': round(self.extra_kwh * C.TARIFF, 2)}
