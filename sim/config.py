# Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE.
"""Digital Twin demo: ONE place for every assumed number.
Everything here is ASSUMED for a teaching demo. It is not taken from any real plant, supplier or drawing.
Tags are invented: DEMO-FC-01 .. DEMO-FC-03."""

TAGS = ["DEMO-FC-01", "DEMO-FC-02", "DEMO-FC-03"]      # invented demo tags
CELLS = TAGS
BANNER = "SIMULATED DATA"

# ---- geometry of one cell (metres) ----
CELL_WIDTH = 3.0          # ASSUMED square tank inside width, m (about 28 m3 working volume)
CELL_HEIGHT = 3.2         # ASSUMED tank wall height, m
CELL_GAP = 1.2            # ASSUMED clear gap between neighbouring cells, m
ROTOR_DIAMETER = 0.78     # ASSUMED rotor diameter, m (about 0.26 x tank width, textbook proportion)
ROTOR_VANES = 8           # ASSUMED number of rotor vanes
PULP_LEVEL = 0.85         # ASSUMED normal pulp level, fraction of wall height

# ---- drive ----
MOTOR_KW = 45             # ASSUMED installed motor power, kW
MOTOR_RPM = 985           # ASSUMED 6-pole motor full-load speed, rpm (50 Hz)
DRIVER_PULLEY_D = 0.224   # ASSUMED motor pulley pitch diameter, m
DRIVEN_PULLEY_D = 1.12    # ASSUMED rotor-shaft pulley pitch diameter, m (ratio 5 : 1)
BELT_CENTRES = 1.0        # ASSUMED belt centre distance, m

# ---- feed and discharge boxes ----
BOX_WIDTH = 1.2           # ASSUMED, m
BOX_HEIGHT = 2.6          # ASSUMED, m

# names the simulator uses
CELL_LENGTH = CELL_WIDTH
TANK_WIDTH = CELL_WIDTH
TANK_DEPTH = CELL_HEIGHT

# =====================  STEP 2: PROCESS AND SIMULATOR  =====================
# Everything below is ASSUMED unless marked otherwise. Replace with client data when it comes.
PULP_DENSITY = 1400.0      # ASSUMED pulp density, kg/m3 (salt slurry in saturated brine)
POWER_NUMBER = 2.6         # ASSUMED aerated rotor power number Np (P = Np * rho * N^3 * D^5)
BELT_EFF = 0.95            # ASSUMED V-belt drive efficiency
MOTOR_EFF = 0.93           # ASSUMED motor efficiency (motor power reading = electrical input)
SYNC_RPM = 1000.0          # 6-pole, 50 Hz synchronous speed (physics, not assumed)
MOTOR_SLIP_RATED = 0.015   # ASSUMED motor slip at rated load
BELT_SLIP = 0.02           # ASSUMED normal belt slip (healthy)
AMBIENT_C = 30.0           # ASSUMED mean ambient temperature, degC
AMBIENT_SWING = 6.0        # ASSUMED day/night swing, +/- degC
BEARING_TAU_S = 1800.0     # ASSUMED bearing thermal time constant, s
BEARING_RISE_C = 25.0      # ASSUMED healthy bearing rise above ambient at normal speed, degC
VIB_BASE = 1.8             # ASSUMED healthy bearing vibration, mm/s RMS (ISO 10816 zone A/B)
FEED_TPH = 180.0           # ASSUMED solids feed rate to the bank, t/h
FEED_SOLIDS = 0.30         # ASSUMED solids mass fraction in the feed
FEED_WANDER = 10.0         # ASSUMED slow random wander of the feed, t/h
LEVEL_SET = 85.0           # ASSUMED level set point, % of tank depth (dart valve PI control)
LEVEL_KP, LEVEL_TI = 0.02, 120.0   # ASSUMED level controller tuning (valve fraction per %, s)
NOISE = {                  # ASSUMED sensor noise, one standard deviation
    'motor_kw': 0.3, 'rotor_rpm': 0.4, 'bearing_c': 0.15, 'vib_mm_s': 0.08, 'level_pct': 0.4, 'feed_tph': 1.5}
FAULT_RAMP_S = 3 * 3600    # ASSUMED time for a fault to grow from zero to full size, s
FAULT_FULL = {             # ASSUMED size of each fault when fully grown
    'salt': 0.06,          # salt layer adds 6 % to the effective rotor diameter and makes it uneven
    'wear': 0.08,          # rotor diameter worn down by 8 %
    'belt': 0.10,          # belt slip rises from 2 % to 12 %
    'bearing': 1.0,        # bearing damage index 0..1 (adds friction heat and vibration)
    'sensor_drift': 0.15,  # drifting sensor: +15 % of reading at full size
}

# =====================  STEP 3: DETECTOR AND ENERGY  =====================
EWMA_S = 300.0             # ASSUMED smoothing time of the residuals, s (5 min)
HOLD_S = 600.0             # ASSUMED a difference must stay high this long before an alert, s (10 min)
CLEAR_S = 900.0            # ASSUMED an alert clears after the difference stays low this long, s
LIMITS = {                 # ASSUMED alarm limits on the smoothed difference (reading - expected)
    'motor_kw_frac': 0.04,  # 4 % of expected power
    'rotor_rpm': -2.0,      # 2 rpm below expected speed
    'bearing_c': 4.0,       # 4 degC above expected bearing temperature
    'vib_mm_s': 0.6}        # 0.6 mm/s above expected vibration
EVIDENCE = {'vib_mm_s': 0.30, 'rotor_rpm': 0.8, 'bearing_c': 3.0}   # ASSUMED smaller differences used only to name the cause
# (v2, after the first test: vibration 0.15 -> 0.30 mm/s and temperature 1.5 -> 3.0 degC, to stay above normal model error)
FROZEN_WINDOW_S = 120      # ASSUMED window for the frozen-sensor check, s
FROZEN_STD = 0.25          # ASSUMED a sensor is frozen if its spread falls below this share of its normal noise
FROZEN_HOLD_S = 300        # ASSUMED
TARIFF = 0.10              # ASSUMED electricity price, USD per kWh
