/* Diamond growing plant demo, (c) 2026 Dr. Khaled Diab. All rights reserved. See LICENSE. */
/* The factory in 3D, from plant.js (metres). Needs three.js r147 and src/model.js. window.CVD.build(THREE, PLANT) */
(function () {
  const H = { wall: 1.5, rack: 3.6 };
  const COL = { h2: 0x17a673, ch4: 0xe08a1e, o2: 0x2f7fe0, mix: 0x8a5bd6, chws: 0x1593b8, chwr: 0xd06a5a, power: 0xe2b400 };
  const ZC = [0x2f7fe0, 0x17a673, 0xe08a1e, 0xc9487a, 0x8a5bd6, 0x1593b8];
  function build(T, P) {
    const M = {}, mat = (n, c, me, ro, x) => (M[n] = M[n] || Object.assign(new T.MeshStandardMaterial({ color: c, metalness: me, roughness: ro }), x || {}, { name: n }));
    mat('ground', 0x9aa59f, 0, 1); mat('floor', 0xc9ced0, 0, 0.9); mat('wall', 0xe9e7e0, 0, 0.9); mat('cap', 0x4a545d, 0, 0.8); mat('white', 0xe9ecee, 0.15, 0.5); mat('grey', 0x9ba4ab, 0.3, 0.5); mat('dark', 0x343b42, 0.3, 0.5); mat('steel', 0xc3c9ce, 0.8, 0.28); mat('green', 0x4c7f69, 0.2, 0.5); mat('blue', 0x2e5f94, 0.2, 0.5); mat('fence', 0x848e89, 0, 1); mat('pad', 0x87928c, 0, 1);
    mat('glow', 0xd06bff, 0, 0.4, { emissive: new T.Color(0xb03cff), emissiveIntensity: 1.2 }); mat('screen', 0x9fd6ff, 0, 0.4, { emissive: new T.Color(0x2f80c0), emissiveIntensity: 0.6 }); mat('seed', 0xffffff, 0, 0.1, { emissive: new T.Color(0xffd9a0), emissiveIntensity: 0.9 });
    for (const k in COL) mat(k, COL[k], 0.2, 0.45);
    // collects simple shapes and joins them, one mesh for each material
    function Kit() {
      const by = {}, add = (m, g, x) => { if (x) g.applyMatrix4(x); (by[m] = by[m] || []).push(g.index ? g.toNonIndexed() : g); };
      const k = {
        box(m, w, h, d, x, y, z, ry) { const g = new T.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); add(m, g); return k; },
        cyl(m, r, h, x, y, z, ax, n, r2) { const g = new T.CylinderGeometry(r2 === undefined ? r : r2, r, h, n || 16); if (ax === 'x') g.rotateZ(Math.PI / 2); if (ax === 'z') g.rotateX(Math.PI / 2); g.translate(x, y, z); add(m, g); return k; },
        geo(m, g) { add(m, g); return k; },
        line(m, r, pts, n) { for (let i = 1; i < pts.length; i++) { const a = new T.Vector3(...pts[i - 1]), b = new T.Vector3(...pts[i]), L = a.distanceTo(b); if (L < 1e-4) continue; const g = new T.CylinderGeometry(r, r, L, n || 8); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); add(m, g); if (i < pts.length - 1) { const s = new T.SphereGeometry(r, n || 8, 6); s.translate(b.x, b.y, b.z); add(m, s); } } return k; },
        parts() { return Object.keys(by).map((m) => { const L = by[m], N = L.reduce((a, g) => a + g.attributes.position.count, 0), p = new Float32Array(N * 3), n = new Float32Array(N * 3); let o = 0; for (const g of L) { p.set(g.attributes.position.array, o); n.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(n, 3)); return [M[m], g]; }); },
        group(name) { const G = new T.Group(); G.name = name; for (const [m, g] of k.parts()) { const q = new T.Mesh(g, m); q.name = name + ' ' + m.name; q.castShadow = q.receiveShadow = true; G.add(q); } return G; } };
      return k;
    }
    // many copies of [[material, geometry]...]
    const copies = (name, parts, at) => { const G = new T.Group(); G.name = name; const m4 = new T.Matrix4(), e = new T.Euler(), q = new T.Quaternion(), s = new T.Vector3(1, 1, 1); for (const [m, g] of parts) { const I = new T.InstancedMesh(g, m, at.length); I.name = name + ' ' + m.name; at.forEach((a, i) => I.setMatrixAt(i, m4.compose(new T.Vector3(a[0], a[1], a[2]), q.setFromEuler(e.set(0, a[3] || 0, 0)), s))); I.castShadow = I.receiveShadow = true; I.frustumCulled = false; G.add(I); } return G; };
    // a detailed part of Patent2GLB, joined by material: light enough to be copied. The moving drops and arrows are left out
    const p2g = (type, size, params, drop) => { const b = P2G.build(T, { title: '', parts: [{ id: 'a', ref: '', label: type, type, size, pos: [0, 0, 0], params, connections: [] }], flows: [] }, {}), by = new Map(), box = new T.Box3(); b.root.updateMatrixWorld(true);
      b.root.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.normal) return; const m = o.material; if (Array.isArray(m) || (m.transparent && m.opacity < 0.95) || /arrow|flow|particle|fluid/i.test(m.name + o.name)) return; let v = true; o.traverseAncestors((p) => { if (!p.visible || p.scale.x < 0.01) v = false; }); if (!v || !o.visible || o.scale.x < 0.01) return; let g = o.geometry.clone(); g = g.index ? g.toNonIndexed() : g; for (const k in g.attributes) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); g.applyMatrix4(o.matrixWorld); if (!by.has(m)) by.set(m, []); by.get(m).push(g); });
      const out = []; for (const [m, L] of by) { const N = L.reduce((a, g) => a + g.attributes.position.count, 0), p = new Float32Array(N * 3), n = new Float32Array(N * 3); let o = 0; for (const g of L) { p.set(g.attributes.position.array, o); n.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(n, 3)); g.computeBoundingBox(); box.union(g.boundingBox); out.push([m, g]); }
      for (const [, g] of out) g.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2); out.size = box.getSize(new T.Vector3()); return out; };
    const root = new T.Group(); root.name = 'plant'; const G = {}, put = (k, g) => { g.name = k; G[k] = g; root.add(g); return g; };

    // ---- building
    const [sx0, sz0, sx1, sz1] = P.site, B = Kit(); B.box('ground', sx1 - sx0, 0.2, sz1 - sz0, (sx0 + sx1) / 2, -0.17, (sz0 + sz1) / 2);
    for (const [a, b, c, d] of [P.hall, P.mid]) B.box('floor', c - a, 0.06, d - b, (a + c) / 2, -0.03, (b + d) / 2);
    const wall = (W, h, m) => { for (const [a, b, c, d] of W) { const w = Math.abs(c - a), l = Math.abs(d - b); B.box(m, w + 0.2, h, l + 0.2, (a + c) / 2, h / 2, (b + d) / 2); if (m === 'wall') B.box('cap', w + 0.21, 0.04, l + 0.21, (a + c) / 2, h + 0.02, (b + d) / 2); } };
    wall(P.walls, H.wall, 'wall'); wall(P.fence, 0.9, 'fence'); for (const [a, b, , d] of P.louvre) for (let i = 0; i < 5; i++) B.box('grey', 0.08, 0.12, d - b, a, 0.2 + i * 0.28, (b + d) / 2);
    for (const [x, z, w, d] of P.pads) B.box('pad', w, 0.12, d, x + w / 2, 0, z + d / 2); for (const x of P.beams) for (const z of [5.65, 20.4]) B.box('pad', 0.5, 0.25, 12.4, x, 0.05, z);
    put('building', B.group('building'));

    // ---- the growing machines: 53 columns x 14. The number of a machine counts from the right end of the hall (assumption)
    const mk = Kit(); mk.box('white', 0.72, 0.85, 1.36, 0, 0.49, 0).box('dark', 0.66, 0.08, 1.3, 0, 0.04, 0).box('grey', 0.7, 1.0, 0.55, 0, 1.4, -0.38).box('steel', 0.5, 0.08, 0.6, 0, 0.95, 0.3)
      .cyl('steel', 0.23, 0.42, 0, 1.2, 0.3, 'y', 18).cyl('steel', 0.27, 0.05, 0, 1.43, 0.3, 'y', 18).box('steel', 0.2, 0.12, 0.5, 0, 1.54, 0.12).cyl('dark', 0.09, 0.05, 0, 1.2, 0.54, 'z', 12).cyl('glow', 0.065, 0.06, 0, 1.2, 0.545, 'z', 12).box('screen', 0.2, 0.13, 0.02, 0.18, 0.72, 0.69);
    const at = [], info = []; let c = 0; const N = P.cols.length, zoneOf = []; P.zones.forEach(([n, k], i) => { for (let j = 0; j < k; j++) zoneOf.push(i); }); const OPEN = [17, 13];
    for (let i = N - 1; i >= 0; i--) for (let r = 0; r < 14; r++) { c++; const z = zoneOf[N - 1 - i]; info.push({ no: c, col: i, row: r, zone: z }); at.push([P.cols[i], 0, P.rows[r], i % 2 ? -Math.PI / 2 : Math.PI / 2]); }
    const oi = info.findIndex((q) => q.col === OPEN[0] && q.row === OPEN[1]), rest = at.filter((q, i) => i !== oi), ri = info.filter((q, i) => i !== oi);
    const ms = put('machines', copies('machines', mk.parts(), rest)); const stripe = new T.InstancedMesh(new T.BoxGeometry(0.73, 0.1, 0.57), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }), rest.length), m4 = new T.Matrix4(), col = new T.Color();
    rest.forEach((a, i) => { m4.makeRotationY(a[3]).setPosition(a[0] - Math.sin(a[3]) * 0.38, 1.94, a[2]); stripe.setMatrixAt(i, m4); stripe.setColorAt(i, col.setHex(ZC[ri[i].zone])); }); stripe.frustumCulled = false; stripe.name = 'zone colour'; ms.add(stripe);
    // the open machine
    const O = Kit(); O.box('white', 0.72, 0.85, 1.36, 0, 0.49, 0).box('dark', 0.66, 0.08, 1.3, 0, 0.04, 0).box('grey', 0.7, 1.0, 0.55, 0, 1.4, -0.38).box('steel', 0.5, 0.08, 0.6, 0, 0.95, 0.3).box('screen', 0.2, 0.13, 0.02, 0.18, 0.72, 0.69).box('steel', 0.2, 0.12, 0.5, 0, 1.6, 0.12);
    const lathe = (m, pts, a0, a1) => { const g = new T.LatheGeometry(pts.map((p) => new T.Vector2(...p)), 40, a0, a1); g.translate(0, 0, 0.3); O.geo(m, g); };
    const cut = [Math.PI * 0.32, Math.PI * 1.36]; lathe('steel', [[0.2, 0.99], [0.235, 0.99], [0.235, 1.42], [0.2, 1.42], [0.2, 0.99]], ...cut); lathe('steel', [[0, 1.42], [0.27, 1.42], [0.27, 1.47], [0, 1.47]], ...cut); O.cyl('steel', 0.05, 0.12, 0, 1.51, 0.3);
    O.cyl('dark', 0.12, 0.06, 0, 1.03, 0.3, 'y', 24).cyl('steel', 0.1, 0.03, 0, 1.075, 0.3, 'y', 24); for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (i * i + j * j < 11) O.box('seed', 0.016, 0.01, 0.016, i * 0.025, 1.095, 0.3 + j * 0.025);
    [['h2', -0.1], ['ch4', -0.033], ['o2', 0.033], ['mix', 0.1]].forEach(([m, x]) => O.line(m, 0.012, [[x, 1.95, -0.2], [x, 1.7, -0.2], [x, 1.7, 0.22], [x, 1.47, 0.22]])); O.line('chws', 0.016, [[0.28, 0.6, -0.5], [0.28, 0.93, -0.05], [0.24, 1.03, 0.25]]).line('chwr', 0.016, [[-0.28, 0.6, -0.5], [-0.28, 0.93, -0.05], [-0.24, 1.03, 0.25]]);
    O.box('grey', 0.72, 0.1, 0.56, 0, 1.94, -0.38);
    const om = put('openMachine', O.group('openMachine')); om.position.set(P.cols[OPEN[0]], 0, P.rows[OPEN[1]]); om.rotation.y = -Math.PI / 2; const plasma = new T.Mesh(new T.SphereGeometry(0.1, 24, 16), M.glow.clone()); plasma.scale.set(1, 0.62, 1); plasma.position.set(0, 1.16, 0.3); plasma.name = 'plasma'; plasma.material.transparent = true; plasma.material.opacity = 0.8; om.add(plasma);

    // ---- hydrogen: generator room, tanks
    const hg = Kit(); for (const [x, z] of P.skids) { hg.box('white', 1.34, 2.3, 3.6, x, 1.15, z + 1.0).box('blue', 1.34, 2.3, 1.9, x, 1.15, z - 1.85).box('dark', 1.36, 0.12, 5.6, x, 0.06, z); for (let i = 0; i < 9; i++) hg.box('steel', 0.9, 1.1, 0.07, x, 1.3, z - 0.3 + i * 0.3); hg.cyl('steel', 0.16, 0.9, x - 0.35, 2.7, z + 1.6).cyl('steel', 0.16, 0.9, x + 0.35, 2.7, z + 1.6); }
    for (const [x, z] of P.smdb) hg.box('grey', 1.5, 1.9, 0.4, x, 0.95, z - 0.3); hg.box('blue', 1.6, 1.4, 0.8, -15.8, 0.75, 21).cyl('blue', 0.3, 1.6, -14.2, 0.85, 21).cyl('blue', 0.3, 1.6, -13.4, 0.85, 21);
    const ggen = put('h2gen', hg.group('h2gen')), ups = p2g('ups', [], { batteries: 40 }); ggen.add(copies('ups h2', ups, P.ups.map(([x, z]) => [x, 0, z, 0])));
    const tk = Kit(); tk.cyl('white', 0.8, 4.4, 0, 2.9, 0, 'y', 28).cyl('white', 0.4, 0.35, 0, 5.26, 0, 'y', 28).cyl('dark', 0.7, 0.7, 0, 0.36, 0, 'y', 20); { const s = new T.SphereGeometry(0.8, 28, 14); s.scale(1, 0.5, 1); s.translate(0, 5.1, 0); tk.geo('white', s); } tk.cyl('h2', 0.81, 0.35, 0, 3.6, 0, 'y', 28).cyl('steel', 0.05, 0.5, 0, 5.7, 0).box('steel', 0.3, 0.16, 0.16, 0.1, 5.95, 0);
    put('h2tanks', copies('h2tanks', tk.parts(), P.h2tanks.map(([x, z]) => [x, 0, z, 0])));
    const W2 = Kit(); W2.cyl('blue', 1.85, 3, P.water[0], 1.5, P.water[1], 'y', 36); put('water', W2.group('water'));

    // ---- gas rooms: a panel with four lines, each with regulator and gauge
    const gp = Kit(); gp.box('grey', 2.6, 1.7, 0.08, 0, 1.15, -1.9); ['h2', 'ch4', 'o2', 'mix'].forEach((m, i) => { const x = -0.9 + i * 0.6; gp.line(m, 0.035, [[x, 0.15, -1.76], [x, 3.9, -1.76]]).box('dark', 0.16, 0.2, 0.16, x, 1.0, -1.74).cyl('steel', 0.08, 0.04, x, 1.32, -1.66, 'z').cyl('white', 0.068, 0.05, x, 1.32, -1.655, 'z').box(m, 0.2, 0.05, 0.05, x + 0.05, 1.62, -1.68).box('steel', 0.13, 0.16, 0.13, x, 0.6, -1.75); });
    put('gasrooms', copies('gasrooms', gp.parts(), P.gas.map(([x, z]) => [x, 0, z, 0])));

    // ---- chilled water
    const ck = Kit(); ck.box('dark', 2.3, 0.2, 12, 0, 0.35, 0); for (const s of [-1, 1]) { const g = new T.BoxGeometry(0.16, 1.7, 11.8); g.rotateZ(s * -0.32); g.translate(s * 0.78, 1.45, 0); ck.geo('grey', g); } ck.box('white', 2.35, 0.14, 12, 0, 2.35, 0).box('white', 2.1, 1.9, 0.12, 0, 1.4, 5.95).box('white', 2.1, 1.9, 0.12, 0, 1.4, -5.95).cyl('steel', 0.32, 4.2, 0, 0.85, 2, 'z', 18).cyl('steel', 0.24, 1.6, 0, 0.8, -3, 'z', 14); for (let i = 0; i < 9; i++) for (const s of [-0.58, 0.58]) ck.cyl('dark', 0.46, 0.18, s, 2.5, -5.2 + i * 1.3, 'y', 18);
    const run = P.chillers.slice(0, 9); put('chillers', copies('chillers', ck.parts(), run.map(([x, z]) => [x, 0, z, 0])));
    const pu = p2g('pump', [], { kind: 'split_case', motor: true, kw: 75 }), ps = pu.size, k = 2.0 / Math.max(ps.x, ps.z); for (const [, g] of pu) g.scale(k, k, k);
    const pr = [], se = []; for (let i = 0; i < 9; i++) pr.push([15.6 - i * 2.75, 0.1, 12.0, Math.PI / 2]); for (let s = 0; s < 6; s++) for (let j = 0; j < 3; j++) se.push([16.6 - s * 4.55 - j * 1.35, 0.1, 17.2, Math.PI / 2]);
    put('pumps1', copies('pumps1', pu, pr)); put('pumps2', copies('pumps2', pu, se)); { const q = Kit(); for (const [x, , z] of pr.concat(se)) q.box('pad', 0.95, 0.12, 2.3, x, 0.06, z); root.add(q.group('plinths')); }

    // ---- power
    const tr = p2g('transformer', [2.0, 1.7, 1.2], { kva: 2000 }), sg = p2g('switchgear', [7.2, 2.2, 0.9], { panels: 9, kind: 'lv' });
    put('transformers', copies('transformers', tr, P.trafos.map(([x, z]) => [x, 0.05, z, 0]))); put('lv', copies('lv', sg, P.lv.map(([x, z], i) => [x, 0, z, i === 2 ? -Math.PI / 2 : Math.PI / 2])));

    // ---- finishing
    const la = Kit(); la.box('green', 0.75, 0.95, 1.2, 0, 0.48, 0).box('white', 0.7, 0.55, 0.75, 0, 1.22, -0.15).box('screen', 0.36, 0.24, 0.03, 0, 1.25, 0.24).cyl('dark', 0.05, 0.25, 0.25, 1.6, -0.2); const lb = Kit(); lb.box('white', 0.72, 0.9, 0.6, 0, 0.45, 0).box('dark', 0.5, 0.4, 0.42, 0, 1.1, 0).box('screen', 0.3, 0.2, 0.03, 0, 1.12, 0.22);
    const po = Kit(); po.box('grey', 0.68, 0.74, 0.68, 0, 0.37, 0).cyl('dark', 0.24, 0.05, 0, 0.77, 0, 'y', 24).cyl('steel', 0.04, 0.1, 0, 0.83, 0);
    const fin = new T.Group(); fin.add(copies('laser green', la.parts(), P.green.map(([x, z]) => [x, 0, z, 0])), copies('laser fibre', lb.parts(), P.fiber.concat(P.other).map(([x, z]) => [x, 0, z, 0]))); put('laser', fin); put('polishing', copies('polishing', po.parts(), P.polish.map(([x, z]) => [x, 0, z, 0])));

    // ---- lines. Routes between the rooms are a proposal: the drawing does not show them
    const routes = [], K = { h2: Kit(), gas: Kit(), chw: Kit(), power: Kit() }, way = (sys, m, r, pts, flow) => { K[sys].line(m, r, pts); if (flow !== false) routes.push({ sys, m, pts, r }); }, zN = -28.9, yT = 4.6;
    { const [t0, t5] = [P.h2tanks[0], P.h2tanks[5]], y = 5.95; way('h2', 'h2', 0.05, [[P.skids[1][0] - 0.35, 3.1, P.skids[1][1] + 1.6], [P.skids[1][0] - 0.35, 3.5, P.skids[1][1] + 1.6], [P.skids[0][0] - 0.35, 3.5, P.skids[0][1] + 1.6], [P.skids[0][0] - 0.35, 3.5, 28.75], [-21.0, 3.5, 28.75], [-21.0, y + 0.3, 28.75], [t0[0], y + 0.3, 28.75]]); for (const [x] of P.h2tanks) way('h2', 'h2', 0.035, [[x, y + 0.3, 28.75], [x, y, 28.75]], false); way('h2', 'h2', 0.05, [[t0[0], 1.2, 28.75], [-37.3, 1.2, 28.75], [-37.3, 3.9, 28.75], [-37.3, 3.9, 9.6]]); }
    const lines = ['h2', 'ch4', 'o2', 'mix']; let end = N;
    P.zones.forEach(([n, w], i) => { const cs = P.cols.slice(end - w, end), x0 = Math.min(...cs), x1 = Math.max(...cs); end -= w; const S = P.strips.filter((s) => s >= x0 - 1.3 && s <= x1 + 0.6), [gx, gz] = P.gas[i];
      lines.forEach((m, j) => { const sys = m === 'h2' ? 'h2' : 'gas', o = j * 0.16, y = yT + i * 0.22, xr = -36.3 + i * 0.75 + o, far = i > 1 ? x1 : x1; way(sys, m, 0.035, [[gx - 0.9 + j * 0.6, 3.9, gz - 1.76], [gx - 0.9 + j * 0.6, y, gz - 1.76], [xr, y, gz - 1.76], [xr, y, zN + o], [S[xr < x0 ? S.length - 1 : 0] + o - 0.24, y, zN + o]]); for (const s of S) way(sys, m, 0.022, [[s + o - 0.24, y, zN + o], [s + o - 0.24, H.rack, zN + o], [s + o - 0.24, H.rack, -11.4]], (j + Math.round(s)) % 2 === 0); }); });
    { const z = 13.0, xs = run.map((q) => q[0]); for (const [m, d, y] of [['chws', 0, 3.4], ['chwr', 0.7, 3.8]]) { const f = (p) => (m === 'chws' ? p : p.slice().reverse()); way('chw', m, 0.24, f([[Math.max(...xs), y, z + d], [18.2, y, z + d], [18.2, y, 14.2 + d], [-9.5, y, 14.2 + d]])); for (const [x, q] of run) K.chw.line(m, 0.1, [[x + d - 0.35, y, z + d], [x + d - 0.35, y, q < 13 ? 12.3 : 14.0], [x + d - 0.35, 1.0, q < 13 ? 12.3 : 14.0], [x + d - 0.35, 1.0, q < 13 ? 11.8 : 14.5]]); for (const [x] of pr) K.chw.line(m, 0.09, [[x + d - 0.35, y, 14.2 + d], [x + d - 0.35, y, 12.0], [x + d - 0.35, 0.85, 12.0], [x, 0.85, 12.0]]); for (const [x] of se) K.chw.line(m, 0.07, [[x + d * 0.8 - 0.28, y, 14.2 + d], [x + d * 0.8 - 0.28, y, 17.2], [x + d * 0.8 - 0.28, 0.85, 17.2], [x, 0.85, 17.2]]);
        way('chw', m, 0.2, f([[-9.5, y, 14.2 + d], [-10.5 - d, y, 14.2 + d], [-10.5 - d, y, -10.9 + d * 0.9]])); way('chw', m, 0.18, f([[-10.5 - d, y, -10.9 + d * 0.9 - 0.3], [65, y, -11.2 + d * 0.9]])); way('chw', m, 0.18, f([[-10.5 - d, y, -10.9 + d * 0.9 - 0.3], [-66, y, -11.2 + d * 0.9]])); P.strips.forEach((s, i) => way('chw', m, 0.045, f([[s + (d ? 0.22 : -0.22) * 1.9, y, -11.2 + d * 0.9], [s + (d ? 0.42 : -0.42), 3.2, -11.6], [s + (d ? 0.42 : -0.42), 3.2, -28]]), i % 2 === (d ? 1 : 0))); } }
    { const tray = (pts) => { for (let i = 1; i < pts.length; i++) { const [a, b, c1] = pts[i - 1], [d, e, f] = pts[i], v = Math.abs(e - b) > 0.1; K.power.box('grey', Math.abs(d - a) + 0.45, v ? Math.abs(e - b) : 0.08, Math.abs(f - c1) + 0.45, (a + d) / 2, (b + e) / 2 - (v ? 0 : 0.08), (c1 + f) / 2); } way('power', 'power', 0.05, pts); }, y = 6.3; P.trafos.forEach(([x, z], i) => { const s = P.lv[Math.floor(i / 3)]; way('power', 'power', 0.06, [[x, 1.9, z], [x, 2.8, z], [s[0], 2.8, z], [s[0], 2.2, z]]); }); tray([[P.lv[1][0], 2.2, 18], [P.lv[1][0], y, 18], [55.6, y, 18], [55.6, y, -12.8], [24, y, -12.8]]); tray([[P.lv[0][0], 2.2, 2], [P.lv[0][0], y + 0.5, 2], [57.2, y + 0.5, 2], [57.2, y + 0.5, -13.6], [66, y + 0.5, -13.6]]); tray([[P.lv[2][0], 2.2, 20], [P.lv[2][0], y, 20], [P.lv[2][0], y, -12.8], [-10, y, -12.8]]); }
    for (const s in K) put('line_' + s, K[s].group('line_' + s));

    // ---- moving dots
    const R = routes.map((r) => { const q = r.pts.map((p) => new T.Vector3(...p)), l = [0]; for (let i = 1; i < q.length; i++) l.push(l[i - 1] + q[i].distanceTo(q[i - 1])); return { ...r, q, l, L: l[l.length - 1] }; }), flow = {}, t4 = new T.Matrix4(), v = new T.Vector3(), sc = new T.Vector3(), id = new T.Quaternion();
    for (const m of Object.keys(COL)) { const L = R.filter((r) => r.m === m), dots = []; for (const r of L) { const n = Math.max(1, Math.round(r.L / 3)); for (let i = 0; i < n; i++) dots.push([r, i / n]); } if (!dots.length) continue; const I = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), new T.MeshBasicMaterial({ color: new T.Color(COL[m]).lerp(new T.Color(0xffffff), 0.45), toneMapped: false }), dots.length); I.frustumCulled = false; I.name = 'flow ' + m; I.userData.guideIgnore = true; flow[m] = { I, dots, sys: L[0].sys }; G['line_' + L[0].sys].add(I); }
    const pump = M.glow; let t = 0; const step = (dt) => { t += dt; pump.emissiveIntensity = 1.1 + 0.25 * Math.sin(t * 3); plasma.material.emissiveIntensity = 1.5 + 0.4 * Math.sin(t * 5); plasma.scale.y = 0.62 + 0.03 * Math.sin(t * 7); for (const m in flow) { const { I, dots, sys } = flow[m]; if (!G['line_' + sys].visible) continue; dots.forEach(([r, o], i) => { const s = ((t * 2.2) / r.L + o) % 1 * r.L; let j = 1; while (j < r.l.length - 1 && r.l[j] < s) j++; v.lerpVectors(r.q[j - 1], r.q[j], (s - r.l[j - 1]) / (r.l[j] - r.l[j - 1] || 1)); const k = r.r * 1.35 + 0.03; I.setMatrixAt(i, t4.compose(v, id, sc.set(k, k, k))); }); I.instanceMatrix.needsUpdate = true; } }; step(0);
    return { root, G, info, stripe, step, COL, ZC, open: info[oi] };
  }
  window.CVD = { build };
})();
