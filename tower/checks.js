// Points to check, found by simple rules from the readings; and readings from a table (.csv). (c) 2026 Dr. Khaled Diab. All rights reserved. See LICENSE.
const n1 = (v, u) => (v == null ? 'no value' : (+v).toFixed(1) + ' ' + u);
export const RULES = [
  ['alarm', 'In alarm', 'The building system itself shows these in alarm.', (r) => r.al === 1, (r) => n1(r.t, '°C') + ', set ' + n1(r.sp, '°C')],
  ['offline', 'No communication', 'The building system gets no values from these.', (r) => !!r.off, () => 'offline'],
  ['warm', 'Fully open, but the room is too warm', 'Damper or valve at 95 % or more and the room more than 0.5 °C above its set point: too little air, warm supply air, or a set point that cannot be reached.', (r) => (r.d ?? r.v) >= 95 && r.t - r.sp > 0.5 && !/shut/i.test(r.mode || ''), (r) => n1(r.t, '°C') + ', set ' + n1(r.sp, '°C')],
  ['noair', 'Damper open, but no air', 'Damper more than 20 % open and almost no air flow: check the supply air or the flow sensor.', (r) => r.d > 20 && r.q != null && r.q < 3, (r) => n1(r.d, '%') + ' open, ' + n1(r.q, 'l/s')],
  ['cold', 'Cooled more than asked', 'The room is more than 1 °C below its set point and the damper is still more than 20 % open: wasted cooling.', (r) => r.d > 20 && r.sp - r.t > 1, (r) => n1(r.t, '°C') + ', set ' + n1(r.sp, '°C')],
  ['low', 'Very low set point', 'Set point of 18 °C or lower: more cooling energy than normal office comfort needs.', (r) => r.sp != null && r.sp <= 18, (r) => 'set ' + n1(r.sp, '°C')],
  ['hand', 'Manual override', 'Somebody set these by hand: the automatic control does not work there.', (r) => !!r.ov, (r) => 'by hand: ' + r.ov]
];
export function findings(bms) {
  const out = RULES.map(([k, title, why]) => ({ k, title, why, items: [] })), by = Object.fromEntries(out.map((g) => [g.k, g.items])), co = { k: 'co2', title: 'CO2 values to check', why: 'Outdoor air has more than 400 ppm, so a value under 300 ppm means a wrong sensor. Above 1,000 ppm more fresh air is usually needed.', items: [] };
  Object.entries((bms || {}).floors || {}).forEach(([f, b]) => {
    [['vav', 'VAV box '], ['fcu', 'Fan-coil unit ']].forEach(([k, name]) => (b[k] || []).forEach((r) => RULES.forEach(([q, , , test, text]) => { if (r.off && q !== 'offline') return; if ((q === 'offline' || q === 'alarm' || q === 'hand' || q === 'low' || (r.t != null && r.sp != null)) && test(r)) by[q].push({ f: +f, name: name + r.id, text: text(r) }); })));
    if (b.co2 === 'off') by.offline.push({ f: +f, name: 'CO2 sensor', text: 'offline' }); else if (b.co2 != null && (b.co2 < 300 || b.co2 > 1000)) co.items.push({ f: +f, name: 'CO2 sensor', text: b.co2 + ' ppm' });
  });
  out.push(co); out.forEach((g) => g.items.sort((a, b) => b.f - a.f || a.name.localeCompare(b.name, undefined, { numeric: true }))); return out.filter((g) => g.items.length);
}
const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export const toCsv = (G) => '\ufeffFloor,Unit,Point to check,Reading\r\n' + G.flatMap((g) => g.items.map((i) => [i.f, i.name, g.title, i.text].map(cell).join(','))).join('\r\n');
export const EXAMPLE = 'floor,type,id,temperature,set point,damper,flow,valve,co2,alarm\r\n1,FCU,01,22.4,22,,,40,,\r\n2,VAV,01A,23.1,22,65,180,,,\r\n2,VAV,01B,24.9,22,100,95,,,1\r\n2,CO2,,,,,,,610,\r\n';
/* a table with one row for each unit -> the same shape as the readings file */
export function fromCsv(text) {
  const t = text.replace(/^\ufeff/, ''), head = t.split(/\r?\n/)[0], sep = [';', '\t', ','].sort((a, b) => head.split(b).length - head.split(a).length)[0], rows = []; let row = [], q = false, c = '';
  for (let i = 0; i <= t.length; i++) { const x = t[i]; if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else if (x != null) c += x; else q = false; } else if (x === '"') q = true; else if (x === sep || x === '\n' || x == null) { row.push(c.trim()); c = ''; if (x !== sep) { if (row.some(Boolean)) rows.push(row); row = []; } } else if (x !== '\r') c += x; }
  const H = (rows.shift() || []).map((h) => h.toLowerCase()), at = (re) => H.findIndex((h) => re.test(h)), I = { f: at(/^(floor|level)/), k: at(/^(type|kind)/), id: at(/^(id|unit|tag|name|box)/), sp: at(/^(set|sp\b)/), t: at(/^(temp|zone temp|room temp|t$)/), d: at(/^damper/), q: at(/^(flow|air)/), v: at(/^valve/), co2: at(/^co2/), al: at(/^alarm/) };
  if (I.f < 0 || (I.t < 0 && I.co2 < 0)) throw new Error('the first row needs at least the names “floor” and “temperature”');
  const floors = {}; let n = 0; rows.forEach((r) => { const g = (k) => (I[k] < 0 ? '' : r[I[k]] || ''), num = (k) => { let s = g(k).replace(/[^\d.,-]/g, ''); if (sep !== ',' && !s.includes('.')) s = s.replace(',', '.'); s = s.replace(/,/g, ''); return s === '' || !Number.isFinite(+s) ? null : +s; }, m = /\d+/.exec(g('f')); if (!m || +m[0] < 1 || +m[0] > 200) return; const F = (floors[+m[0]] = floors[+m[0]] || {}); n++; const co = num('co2'); if (co != null) F.co2 = co; if (/co2/i.test(g('k'))) { if (co == null) F.co2 = 'off'; return; } const id = g('id'); if (!id) return; const fcu = /fcu|fan/i.test(g('k')), o = { id: id.slice(0, 40), t: num('t'), sp: num('sp') }; if (o.t == null) o.off = 1; if (fcu) { o.v = num('v'); o.mode = 'on'; } else { o.d = num('d'); o.q = num('q'); } if (/^(1|y|yes|true|alarm|on)$/i.test(g('al'))) o.al = 1; (F[fcu ? 'fcu' : 'vav'] = F[fcu ? 'fcu' : 'vav'] || []).push(o); });
  if (!n) throw new Error('no rows with a floor number were found'); return { note: 'from a table given by the owner', floors };
}
