// Inside one floor: walk, systems with their places, readings and demo alarms. (c) 2026 Dr. Khaled Diab. All rights reserved. See LICENSE.
export function makeInside({ THREE, scene, cam, ctl, dom, $, say, clean, idx, owner }) {
  const EYE = 1.65, R = 0.22, CELL = 0.1, marks = new THREE.Group(); scene.add(marks);
  let root = null, n = null, items = [], rooms = [], grid = null, walking = false, yaw = 0, pitch = 0, keys = {}, sys = null, pick = null, demo = null, live = false, t = 0, back = null, ceil = [], adding = null, ring = null;
  const el = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };
  const SYS = {
    air: ['HVAC', '#1f74c9', /^(Air-handling unit|VAV box|Fan-coil unit|CRAC|Chiller|Pump|Exhaust fan)/i],
    sensor: ['Sensors and meters', '#0f8a5f', /^(Thermostat|Water meter|CO2|Humidity|Energy meter|Leak|Sensor)/i],
    fire: ['Fire and safety', '#c0341f', /^(Smoke detector|Fire|Light exit|Exit sign|Sprinkler|Call point)/i],
    power: ['Electricity', '#b36b00', /^(Light switch|Socket|Data outlet|Floor box|Distribution|Main low|MV |Transformer|UPS|Capacitor|Control panel|Variable|Electrical)/i]
  };
  const sysOf = (name) => (/^(Sockets, switches|Sockets switches|Exit signs and)/.test(name) ? undefined : Object.keys(SYS).find((k) => SYS[k][2].test(name)));
  const KINDS = ['Thermostat', 'Water meter', 'CO2 sensor', 'Humidity sensor', 'Energy meter', 'Leak sensor', 'Smoke detector', 'Fire call point', 'Sprinkler', 'VAV box', 'CRAC unit', 'Exhaust fan', 'Distribution board', 'Socket', 'Sensor'];
  /* ---------- readings ---------- */
  const bms = (f) => ((idx().bms || {}).floors || {})[f] || null;
  const code = (s) => { const m = /(?:^|[^0-9])0*(\d{1,2})([A-Z])?$/i.exec(String(s).trim()); return m ? m[1] + (m[2] || '').toUpperCase() : null; };
  const isAlarm = (r) => !!r && r.al === 1;
  const count = (f) => { const b = bms(f); return (b ? [...(b.vav || []), ...(b.fcu || [])].filter(isAlarm).length : 0) + (demo && demo.f === f ? 1 : 0); };
  const num = (v, u, d = 1) => (v == null ? 'no value' : v.toFixed(d) + ' ' + u);
  const wob = (v, a, s) => (live && v != null ? v + a * Math.sin(t / 7 + s) + a * 0.5 * Math.sin(t / 2.3 + s * 3) : v);
  function lines(it) {
    const r = it.r, D = demo && demo.it === it ? demo : null, L = [], s = it.id * 1.7;
    if (r && r.off) L.push(['Status', 'no communication']);
    else if (r) {
      L.push(['Zone temperature', num(D && D.k === 'hot' ? Math.min(29, r.t + D.age / 4) : wob(r.t, 0.15, s), '°C')], ['Set point', num(r.sp, '°C')]);
      if ('d' in r) { const d = D && D.k === 'stuck' ? 100 : r.d ? Math.max(0, Math.min(100, wob(r.d, 2, s))) : r.d, q = D && D.k === 'stuck' ? 0 : r.q ? Math.max(0, wob(r.q, r.q * 0.03, s + 1)) : r.q; L.push(['Damper', num(d, '%')], ['Air flow', num(q, 'l/s', 0)]); }
      if ('v' in r) L.push(['Valve', num(r.v, '%', 0)], ['Unit', r.mode]);
      if (r.ov) L.push(['Manual override', r.ov]);
    }
    if (it.note) L.push(['Note', it.note]);
    if (D && !r) L.push(['Status', D.text]);
    if (!L.length) L.push(['Reading', 'not connected yet']);
    return L;
  }
  /* ---------- open and close ---------- */
  function open(f, g) {
    n = f; root = g; items = []; rooms = []; grid = null; ceil = []; let id = 0; const V = new THREE.Vector3(), box = new THREE.Box3();
    if (g) {
      g.updateMatrixWorld(true);
      g.traverse((o) => { const nm = o.userData.name || clean(o.name); if (/^Room: /.test(nm)) { o.getWorldPosition(V); rooms.push({ name: nm.slice(6), x: V.x, z: V.z }); return; } if (/^Suspended ceiling/.test(nm) || clean(nm) === 'Ceiling, lights and diffusers' || /^Ceiling lights and diffusers$/.test(clean(nm).replace(/,/g, ''))) { ceil.push(o); return; } const k = sysOf(nm); if (!k || !o.children.length && !o.isMesh) return; for (let p = o.parent; p; p = p.parent) if (sysOf(p.userData.name || clean(p.name))) return; box.setFromObject(o); if (box.isEmpty()) return; box.getCenter(V); items.push({ id: id++, name: nm.replace(/^Light exit/, 'Exit sign'), k, x: V.x, y: V.y, z: V.z, o }); });
      const cnt = {}; items.forEach((i) => { cnt[i.name] = (cnt[i.name] || 0) + 1; }); const seen = {}; items.forEach((i) => { if (cnt[i.name] > 1) { seen[i.name] = (seen[i.name] || 0) + 1; i.name += ' · ' + seen[i.name]; } });
      const F = idx().floors.find((q) => q.n === f); (F && F.points || []).forEach((p) => items.push({ id: id++, name: p.name, k: sysOf(p.kind) || 'sensor', x: p.x, y: p.y, z: p.z, note: p.note, own: p })); ((bms(f) || {}).points || []).forEach((p) => items.push({ id: id++, name: p.name, k: sysOf(p.kind) || 'sensor', x: p.x, y: p.y, z: p.z, note: p.note }));
      solids(g); roof(g);
    }
    const b = bms(f); if (b) {
      (b.vav || []).forEach((r) => { const it = items.find((i) => /^VAV box/.test(i.name) && !i.r && code(i.name.replace(/ · \d+$/, '')) === code(r.id)); if (it) { it.r = r; it.name = 'VAV box ' + r.id; } else items.push({ id: id++, name: 'VAV box ' + r.id, k: 'air', r, none: true }); });
      (b.fcu || []).forEach((r) => items.push({ id: id++, name: 'Fan-coil unit ' + r.id, k: 'air', r, none: true })); if (b.co2 != null) items.push({ id: id++, name: 'CO2 sensor', k: 'sensor', none: true, note: b.co2 === 'off' ? 'no communication' : b.co2 + ' ppm' + (b.co2 < 300 || b.co2 > 5000 ? ' (not believable: check the sensor)' : '') });
    }
    document.querySelector('aside').scrollTop = 0; sys = items.some((i) => i.k === 'air') ? 'air' : Object.keys(SYS).find((k) => items.some((i) => i.k === k)) || null; panel(); dots();
  }
  function close() { stopWalk(); hideCard(); marks.clear(); root = null; n = null; items = []; adding = null; demo = null; live = false; $('demo').hidden = true; $('in').replaceChildren(); }
  // a plain ceiling, seen only from inside: the floor shape once more, above the head
  let lid = null, fill = null; function roof(g) { lid = null; let slab = null; const lb = new THREE.Box3(); g.traverse((o) => { if (!o.isMesh) return; const a = clean(o.name), b = clean(o.parent && o.parent.name); if (a === 'Floor slab' || b === 'Floor slab') slab = o; if (a === 'Light fittings' || b === 'Light fittings') lb.expandByObject(o); if (o.material && /Glazing$|Glass door/.test(a + b)) { o.material.envMapIntensity = 0.25; } }); if (!slab) return; const h = lb.isEmpty() ? 2.7 : lb.max.y + 0.012, bb = new THREE.Box3().setFromObject(slab); lid = new THREE.Mesh(slab.geometry, new THREE.MeshStandardMaterial({ color: '#efece4', roughness: 0.95, emissive: '#6b6860' })); lid.applyMatrix4(slab.matrixWorld); lid.position.y += h - bb.min.y; lid.visible = false; g.add(lid); if (!fill) { fill = new THREE.HemisphereLight('#ffffff', '#cfc9bd', 1.5); scene.add(fill); } }
  /* ---------- panel ---------- */
  function panel() {
    const P = $('in'); P.replaceChildren(); if (root) { const r = el('div', null, 'row'), w = el('button', walking ? 'Look from above' : 'Walk inside', walking ? 'on' : ''); w.onclick = () => (walking ? stopWalk() : walk()); r.append(w); P.append(r);
      const named = [...new Map(rooms.filter((q) => !/^(ELEV|SHAFT|ROOM$|MECH\.?$|SERVICE$|FIREMEN)/i.test(q.name)).map((q) => [q.name + Math.round(q.x), q])).values()].sort((a, b) => a.name.localeCompare(b.name)); if (named.length) { const s = el('select'); s.setAttribute('aria-label', 'Go to a room'); s.append(new Option('Go to a room…', '')); named.forEach((q, i) => s.append(new Option(q.name, i))); s.onchange = () => { const q = named[s.value]; s.value = ''; if (q) walk(q); }; P.append(s); } }
    if (items.length) { P.append(el('h2', 'Systems')); const r = el('div', null, 'row sy'); Object.entries(SYS).forEach(([k, d]) => { const c = items.filter((i) => i.k === k).length; if (!c) return; const b = el('button', d[0] + ' (' + c + ')', sys === k ? 'on' : ''); b.onclick = () => { sys = k; panel(); dots(); }; r.append(b); }); P.append(r);
      const b = bms(n); if (b && sys === 'air') { const p = el('p', 'Readings: ' + (idx().bms.note || 'snapshot of the building system') + '.'); P.append(p); }
      const L = items.filter((i) => i.k === sys).sort((a, c) => isAlarm(c.r) - isAlarm(a.r) || !!a.none - !!c.none || a.name.localeCompare(c.name, undefined, { numeric: true })); L.forEach((i) => { const on = isAlarm(i.r) || (demo && demo.it === i), e = el('button', i.name, 'it' + (on ? ' al' : i.r && i.r.off ? ' off' : '')), s = el('small', i.r ? (i.r.off ? 'offline' : i.r.t == null ? '' : i.r.t.toFixed(1) + ' °C') + (i.none ? ' · place unknown' : '') : i.none ? i.note : ''); e.append(s); e.onclick = () => go(i); P.append(e); }); }
    if (items.some((i) => i.r) || root) { P.append(el('h2', 'Demonstration')); const r = el('div', null, 'row'), a = el('button', live ? 'Stop live demo' : 'Start live demo', live ? 'on' : ''), b = el('button', demo ? 'Clear alarm' : 'Show an alarm', demo ? 'on' : ''); a.onclick = () => { live = !live; mode(); panel(); }; b.onclick = () => (demo ? endAlarm() : alarm()); r.append(a, b); P.append(r, el('p', 'The demo moves the values a little and shows an invented alarm. It is not connected to the real building.')); }
    if (root && owner()) { P.append(el('h2', 'Owner: add a point')); const k = el('select'); KINDS.forEach((q) => k.append(new Option(q, q))); k.setAttribute('aria-label', 'Kind'); const nm = el('input'); nm.placeholder = 'Name or tag'; nm.setAttribute('aria-label', 'Name or tag'); const h = el('input'); h.type = 'number'; h.step = 0.1; h.value = 1.4; h.setAttribute('aria-label', 'Height in metres'); const l = el('label', 'Height above the floor (m)'); l.append(h); const b = el('button', 'Now click its place on the floor', 'go'); b.onclick = () => { stopWalk(); adding = { kind: k.value, name: nm.value.trim() || k.value, y: Math.max(0, Math.min(6, +h.value || 1.4)) }; say('Click the place of “' + adding.name + '” on the floor.'); }; P.append(k, nm, l, b);
      items.filter((i) => i.own).forEach((i) => { const e = el('button', 'Remove ' + i.name, 'it'); e.onclick = () => { const F = idx().floors.find((q) => q.n === n); F.points = F.points.filter((p) => p !== i.own); open(n, root); say('Removed. Press Save to keep it.'); }; P.append(e); }); }
  }
  const mode = () => { $('demo').hidden = !(live || demo); };
  /* ---------- marks ---------- */
  const tex = {}; function dotTex(c) { if (tex[c]) return tex[c]; const v = document.createElement('canvas'); v.width = v.height = 64; const g = v.getContext('2d'); g.beginPath(); g.arc(32, 32, 24, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); const q = new THREE.CanvasTexture(v); q.colorSpace = THREE.SRGBColorSpace; return (tex[c] = q); }
  function dots() { marks.clear(); ring = null; items.filter((i) => i.k === sys && !i.none).forEach((i) => { const al = isAlarm(i.r) || (demo && demo.it === i), m = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex(al ? '#d3200c' : i.r && i.r.off ? '#666666' : SYS[i.k][1]), depthTest: false, sizeAttenuation: false, transparent: true, toneMapped: false })); m.position.set(i.x, i.y, i.z); m.scale.setScalar(al ? 0.034 : 0.022); m.userData = { i, al }; m.renderOrder = 9; marks.add(m); }); }
  /* ---------- card ---------- */
  function card(it) { pick = it; const C = $('card'); C.replaceChildren(); C.hidden = false; C.className = isAlarm(it.r) || (demo && demo.it === it) ? 'al' : ''; const x = el('button', '×', 'x'); x.setAttribute('aria-label', 'Close'); x.onclick = hideCard; C.append(x, el('h3', it.name)); if (demo && demo.it === it) { const p = el('p', 'Demo alarm: ' + demo.text); p.style.cssText = 'color:#a3271b;font-weight:700;margin:0 0 6px'; C.append(p); } else if (isAlarm(it.r)) { const p = el('p', 'In alarm in the building system'); p.style.cssText = 'color:#a3271b;font-weight:700;margin:0 0 6px'; C.append(p); } const d = el('dl'); lines(it).forEach(([a, b]) => { const w = el('div'); w.append(el('dt', a), el('dd', b)); d.append(w); }); C.append(d); if (it.none) C.append(el('p', 'Its place is not known in the 3D model yet.')); }
  function hideCard() { pick = null; $('card').hidden = true; }
  function go(it) { sys = it.k; card(it); if (it.none) return; const c = document.querySelector('#layers input[data-part="Ducts and equipment"]'); if (it.k === 'air' && c && !c.checked) c.click(); if (walking) { const p = free(it.x, it.z, 2.6, true); if (p) { cam.position.set(p[0], EYE, p[1]); aim(it); } return; } const v = new THREE.Vector3(it.x, it.y, it.z), d = new THREE.Vector3(0.35, 0.95, 0.75).normalize().multiplyScalar(9); fly(v.clone().add(d), v); }
  let flight = null; function fly(p, q) { flight = { a: cam.position.clone(), b: p, c: ctl.target.clone(), d: q, t: 0 }; }
  /* ---------- walk ---------- */
  function solids(g) {
    const b = new THREE.Box3(); const W = [], a = new THREE.Vector3(), B = new THREE.Vector3(), c = new THREE.Vector3(); g.traverse((o) => { if (!o.isMesh) return; const nm = clean(o.name), pn = clean(o.parent && (o.parent.userData.name || o.parent.name)), hit = /^(Partitions|Core and thick walls|Solid walls and columns|Columns|Glazing)$/, k = hit.test(nm) || hit.test(pn) ? 1.0 : /^(Planter boxes|White table tops and cabinets)$/.test(nm) || /^(Planter boxes|White table tops and cabinets)$/.test(pn) ? 0.45 : /^(Desk|Sofa)/.test(pn) ? 'box' : null; if (k == null) return; W.push([o, k]); if (k === 1) b.expandByObject(o); });
    if (b.isEmpty()) return; const x0 = b.min.x - 1, z0 = b.min.z - 1, nx = Math.ceil((b.max.x - x0 + 1) / CELL), nz = Math.ceil((b.max.z - z0 + 1) / CELL), G = new Uint8Array(nx * nz), put = (x1, z1, x2, z2) => { const m = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / (CELL * 0.6))); for (let i = 0; i <= m; i++) { const p = Math.floor((x1 + ((x2 - x1) * i) / m - x0) / CELL), q = Math.floor((z1 + ((z2 - z1) * i) / m - z0) / CELL); if (p >= 0 && q >= 0 && p < nx && q < nz) G[q * nx + p] = 1; } };
    W.forEach(([o, h]) => { const P = o.geometry.attributes.position, I = o.geometry.index, m = I ? I.count : P.count; if (h === 'box') { o.geometry.computeBoundingBox(); const q = o.geometry.boundingBox; if (q.max.x - q.min.x < 0.5) return; const e = [[q.min.x, q.min.z], [q.max.x, q.min.z], [q.max.x, q.max.z], [q.min.x, q.max.z]].map(([x, z]) => new THREE.Vector3(x, 0, z).applyMatrix4(o.matrixWorld)); e.forEach((v, i) => { const w = e[(i + 1) % 4]; put(v.x, v.z, w.x, w.z); }); return; }
      for (let i = 0; i < m; i += 3) { const T = [a, B, c].map((v, j) => v.fromBufferAttribute(P, I ? I.getX(i + j) : i + j).applyMatrix4(o.matrixWorld)), S = []; for (let j = 0; j < 3; j++) { const p = T[j], q = T[(j + 1) % 3]; if ((p.y - h) * (q.y - h) < 0) { const f = (h - p.y) / (q.y - p.y); S.push([p.x + (q.x - p.x) * f, p.z + (q.z - p.z) * f]); } } if (S.length === 2) put(S[0][0], S[0][1], S[1][0], S[1][1]); } });
    // the floor seen from outside: cells reachable from the border are not a place to stand
    const out = new Uint8Array(nx * nz), st = [0]; out[0] = 1; while (st.length) { const k = st.pop(), i = k % nx; [i ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx].forEach((q) => { if (q >= 0 && q < G.length && !out[q] && !G[q]) { out[q] = 1; st.push(q); } }); } let inn = 0; for (let i = 0; i < out.length; i++) if (!out[i] && !G[i]) inn++;
    grid = { G, out: inn > 2000 ? out : null, x0, z0, nx, nz };
  }
  const blocked = (x, z) => { if (!grid) return false; for (let i = 0; i < 8; i++) { const p = Math.floor((x + R * Math.cos((i * Math.PI) / 4) - grid.x0) / CELL), q = Math.floor((z + R * Math.sin((i * Math.PI) / 4) - grid.z0) / CELL); if (p < 0 || q < 0 || p >= grid.nx || q >= grid.nz || grid.G[q * grid.nx + p]) return true; } return false; };
  const outer = (x, z) => { if (!grid || !grid.out) return false; const p = Math.floor((x - grid.x0) / CELL), q = Math.floor((z - grid.z0) / CELL); return p < 0 || q < 0 || p >= grid.nx || q >= grid.nz || !!grid.out[q * grid.nx + p]; };
  function free(x, z, r0 = 0, see) { for (let r = r0; r < 9; r += 0.25) for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2 + 1.2, p = x + r * Math.cos(a), q = z + r * Math.sin(a); if (!blocked(p, q) && !outer(p, q)) { if (see && grid) { let hit = false; for (let k = 1; k < 10 && !hit; k++) { const u = Math.floor((p + ((x - p) * k) / 11 - grid.x0) / CELL), v = Math.floor((q + ((z - q) * k) / 11 - grid.z0) / CELL); hit = !!grid.G[v * grid.nx + u]; } if (hit && r < 5) continue; } return [p, q]; } } return null; }
  function aim(it) { const dx = it.x - cam.position.x, dz = it.z - cam.position.z; yaw = Math.atan2(-dx, -dz); pitch = Math.max(-1.2, Math.min(1.2, Math.atan2(it.y - cam.position.y, Math.hypot(dx, dz)))); }
  function walk(to) {
    if (!root) return; const start = to || rooms.filter((q) => /WORK STATION|OPEN OFFICE/i.test(q.name)).pop() || rooms.find((q) => /OFFICE|LOBBY|CORRIDOR/i.test(q.name)) || { x: ctl.target.x, z: ctl.target.z }, p = free(start.x, start.z); if (!p) { say('No free place was found there.', true); return; }
    if (!walking) { back = { p: cam.position.clone(), t: ctl.target.clone(), near: cam.near, far: cam.far, fov: cam.fov }; yaw = 0.6; } walking = true; flight = null; ctl.enabled = false; pitch = -0.05; cam.near = 0.05; cam.far = 400; cam.fov = 62; cam.position.set(p[0], EYE, p[1]);
    let best = 0; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; let l = 0; while (l < 14 && !blocked(p[0] - Math.sin(a) * l, p[1] - Math.cos(a) * l)) l += 0.3; if (l > best) { best = l; yaw = a; } } cam.updateProjectionMatrix(); $('pad').hidden = false; say('Arrow keys or W A S D to walk, drag to look around.'); setTimeout(() => walking && say(''), 5000); panel();
  }
  function stopWalk() { if (!walking) return; walking = false; keys = {}; ctl.enabled = true; $('pad').hidden = true; cam.near = back.near; cam.far = back.far; cam.fov = back.fov; cam.position.copy(back.p); ctl.target.copy(back.t); cam.updateProjectionMatrix(); cam.rotation.set(0, 0, 0); ctl.update(); say(''); if (root) panel(); }
  const K = { KeyW: 'ArrowUp', KeyS: 'ArrowDown', KeyA: 'left', KeyD: 'right' };
  addEventListener('keydown', (e) => { if (!walking || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return; const k = K[e.code] || e.code; if (/^Arrow|left|right/.test(k)) { keys[k] = 1; e.preventDefault(); } if (e.code === 'Escape') stopWalk(); }); addEventListener('keyup', (e) => { delete keys[K[e.code] || e.code]; }); addEventListener('blur', () => (keys = {}));
  $('pad').querySelectorAll('button').forEach((b) => { b.addEventListener('pointerdown', (e) => { keys[b.dataset.k] = 1; b.setPointerCapture(e.pointerId); e.preventDefault(); }); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((q) => b.addEventListener(q, () => delete keys[b.dataset.k])); });
  let drag = null, moved = 0; dom.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; moved = 0; }); addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; moved += Math.abs(dx) + Math.abs(dy); drag = [e.clientX, e.clientY]; if (walking) { yaw += dx * 0.0045; pitch = Math.max(-1.3, Math.min(1.3, pitch + dy * 0.0045)); } });
  const ray = new THREE.Raycaster(); addEventListener('pointerup', (e) => { const d = drag; drag = null; if (!d || moved > 8 || n == null) return; const b = dom.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, nd = new THREE.Vector2((x / b.width) * 2 - 1, 1 - (y / b.height) * 2);
    if (adding && root) { ray.setFromCamera(nd, cam); const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); if (!p) return; const F = idx().floors.find((q) => q.n === n); (F.points = F.points || []).push({ kind: adding.kind, name: adding.name, x: +p.x.toFixed(2), y: adding.y, z: +p.z.toFixed(2) }); const k = sysOf(adding.kind); say('“' + adding.name + '” added. Press Save in the owner panel to keep it.'); adding = null; const g = root; open(n, g); sys = k; panel(); dots(); return; }
    let best = null; marks.children.forEach((m) => { const v = m.position.clone().project(cam); if (v.z > 1) return; const l = Math.hypot(v.x - nd.x, (v.y - nd.y) / cam.aspect) * b.width * 0.5; if (l < 20 && (!best || l < best.l)) best = { l, i: m.userData.i }; }); if (best) card(best.i); });
  /* ---------- demo alarm ---------- */
  function alarm() {
    const put = items.filter((i) => !i.none), hot = put.filter((i) => i.r && !i.r.off && i.r.t != null), C = []; hot.forEach((i) => { C.push([i, 'hot', 'zone temperature is rising']); C.push([i, 'stuck', 'damper open 100 %, no air flow']); });
    put.filter((i) => /^Air-handling/.test(i.name)).forEach((i) => C.push([i, 'x', 'supply fan stopped'])); put.filter((i) => /^Fire damper/.test(i.name)).forEach((i) => C.push([i, 'x', 'closed'])); put.filter((i) => /^Smoke detector/.test(i.name)).forEach((i) => C.push([i, 'x', 'smoke detected'])); put.filter((i) => /^Thermostat/.test(i.name)).forEach((i) => C.push([i, 'x', 'temperature above the limit'])); put.filter((i) => /^Water meter/.test(i.name)).forEach((i) => C.push([i, 'x', 'water flow at night: possible leak'])); if (!C.length) hot.length || items.filter((i) => i.r && !i.r.off).forEach((i) => C.push([i, 'hot', 'zone temperature is rising'])); if (!C.length) { say('There is nothing on this floor to show an alarm on.', true); return; }
    const kinds = [...new Set(C.map((q) => q[2]))], kd = kinds[Math.floor(Math.random() * kinds.length)], S = C.filter((q) => q[2] === kd), [it, k, text] = S[Math.floor(Math.random() * S.length)]; demo = { f: n, it, k, text, age: 0 }; sys = it.k; mode(); panel(); dots(); go(it);
  }
  function endAlarm() { demo = null; mode(); hideCard(); panel(); dots(); }
  /* ---------- every picture ---------- */
  let slow = 0; function step(d) {
    t += d; slow += d; if (demo) demo.age += d; if (slow > 1) { slow = 0; if (pick && (live || demo)) card(pick); }
    marks.children.forEach((m) => { if (m.userData.al) m.scale.setScalar(0.03 + 0.008 * Math.sin(t * 6)); else if (pick === m.userData.i) m.scale.setScalar(0.032); else m.scale.setScalar(0.022); });
    const low = cam.position.y < 2.5 && !!root; ceil.forEach((o) => (o.visible = low || document.querySelectorAll('#layers input[data-part*="ighting"]:checked').length > 0 && !/^Suspended/.test(o.userData.name || clean(o.name))));
    if (lid) { const du = document.querySelector('#layers input[data-part="Ducts and equipment"]'); lid.visible = low && !(du && du.checked); } if (fill) fill.visible = low;
    if (flight) { flight.t = Math.min(1, flight.t + d / 0.9); const k = flight.t * flight.t * (3 - 2 * flight.t); cam.position.lerpVectors(flight.a, flight.b, k); ctl.target.lerpVectors(flight.c, flight.d, k); if (flight.t >= 1) flight = null; return false; }
    if (!walking) return false;
    if (keys.ArrowLeft) yaw += 1.7 * d; if (keys.ArrowRight) yaw -= 1.7 * d; const f = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0), s = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); if (f || s) { const v = (1.9 * d) / Math.hypot(f, s), dx = (-Math.sin(yaw) * f + Math.cos(yaw) * s) * v, dz = (-Math.cos(yaw) * f - Math.sin(yaw) * s) * v, p = cam.position, stuck = blocked(p.x, p.z); if (stuck || !blocked(p.x + dx, p.z)) p.x += dx; if (stuck || !blocked(p.x, p.z + dz)) p.z += dz; }
    cam.position.y = EYE; cam.rotation.set(pitch, yaw, 0, 'YXZ'); return true;
  }
  // open the card of one unit by its name (from the list of points to check)
  const show = (name) => { const it = items.find((i) => i.name === name); if (it) { go(it); panel(); dots(); } return !!it; };
  return { open, close, step, count, show, refresh: () => n != null && panel(), _: () => ({ items, rooms, grid, walking, demo, blocked, outer }) };
}
