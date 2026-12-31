// Building in 3D, (c) 2026 Dr. Khaled Diab. All rights reserved. See LICENSE.
// Every floor is a .glb, packed (gzip) and encrypted (AES-256-GCM, key from the password). Only encrypted files are on the site.
// Inside a floor: inside.js (walk, systems, readings, demo alarms).
// Owner panel: Alt+Shift+U, or five quick taps on the title.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { makeInside } from './inside.js?v=2';
import { makeSkin } from './skin.js?v=2';
import { findings, toCsv, fromCsv, EXAMPLE } from './checks.js?v=2';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const REPO = 'khalecl/demo', BRANCH = 'main', // one page for all clients: ?c=code opens the folder c/code/ with its own password
  CODE = (/^[a-z0-9-]{3,30}$/.exec(new URLSearchParams(location.search).get('c') || '') || [''])[0], PRE = CODE ? 'c/' + CODE + '/' : '', DIR = 'tower' + (CODE ? '/c/' + CODE : ''), ITER = 600000, MINPW = 14;
const $ = (s) => document.getElementById(s), say = (t, bad) => { $('say').textContent = t; $('say').hidden = !t; $('say').className = bad ? 'bad' : ''; };
/* ---------- encryption ---------- */
const enc = new TextEncoder(), dec = new TextDecoder(), hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(''), rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, unb64 = (s) => Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0));
const pipe = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
async function makeKey(pw, salt, iter) { const k = await crypto.subtle.importKey('raw', enc.encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function lock(u) { const iv = rnd(12), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await pipe(u, new CompressionStream('gzip')))), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }
async function unlock(u) { return pipe(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12))), new DecompressionStream('gzip')); }
async function get(f, fresh) { const r = await fetch(PRE + f + (fresh ? '?t=' + Date.now() : '')); if (r.status === 404) return null; if (!r.ok) throw new Error('The site did not answer (' + r.status + '). Please try again.'); return new Uint8Array(await r.arrayBuffer()); }
/* ---------- state ---------- */
let key, keyFile, idx = { floors: [], total: 0, pitch: 4.2 }, idxRaw = null, owner = false, cur = null, seq = 0;
const live = new Map();                      // floor number -> { shell, full bytes when just added }
const gone = [];                             // encrypted files that a new version replaces
/* ---------- 3D ---------- */
const R = new THREE.WebGLRenderer({ antialias: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 1, 0.1, 3000), tower = new THREE.Group(), room = new THREE.Group();
R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.toneMapping = THREE.ACESFilmicToneMapping; $('stage').prepend(R.domElement); scene.background = new THREE.Color('#d3dde1');
scene.environment = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture; const sun = new THREE.DirectionalLight('#fff', 1.6); sun.position.set(60, 120, 80); scene.add(sun, tower, room);
const ctl = new OrbitControls(cam, R.domElement); ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI * 0.52;
const size = () => { const w = $('stage').clientWidth, h = $('stage').clientHeight; R.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();
if (location.hostname === 'localhost') window.dbg = { cam, ctl, get idx() { return idx; }, live, lineUp: (f, s) => lineUp(f, s), found: () => found };
const clean = (n) => (n || '').replace(/_/g, ' ');
const inside = makeInside({ THREE, scene, cam, ctl, dom: R.domElement, $, say, clean, idx: () => idx, owner: () => owner });
const skin = makeSkin(THREE, R), plain = scene.background; let fixed = null, skyMap = null;
const clock = new THREE.Clock(); let mixer = null; R.setAnimationLoop(() => { const d = clock.getDelta(); if (mixer) mixer.update(Math.min(d, 0.1)); if (!inside.step(Math.min(d, 0.1))) ctl.update(); R.render(scene, cam); });
const parse = (u) => new GLTFLoader().parseAsync(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength), '');
function look(o) { const skinOn = o === tower && !!fixed && fixed.visible; scene.background = skinOn ? skyMap : plain; const b = new THREE.Box3(); o.updateMatrixWorld(true); o.traverse((q) => { if (q.isMesh && (clean(q.name) === 'Floor slab' || (q.parent && clean(q.parent.name) === 'Floor slab'))) b.expandByObject(q); }); if (b.isEmpty() || o === tower) { b.makeEmpty(); o.updateMatrixWorld(true); o.traverse((q) => { if (q.isMesh && !q.userData.ground && (q.parent.visible || !fixed)) b.expandByObject(q); }); } if (b.isEmpty()) return; const c = b.getCenter(new THREE.Vector3()), s = b.getBoundingSphere(new THREE.Sphere()).radius, d = (s / Math.sin(Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.min(1, cam.aspect)))) * (o === tower ? (skinOn ? 0.97 : 1.08) : 0.95); ctl.target.copy(c); cam.position.copy(c).add((skinOn ? new THREE.Vector3(0.62, 0.13, 0.78) : new THREE.Vector3(0.45, 0.5, 0.85)).normalize().multiplyScalar(d)); cam.near = d / 500; cam.far = d * 10; cam.updateProjectionMatrix(); ctl.update(); }
function free(g) { g.traverse((o) => { if (o.geometry) o.geometry.dispose(); [].concat(o.material || []).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); }); g.clear(); }

/* light copy of a floor for the whole-building view: slab, core and glass only */
const SHELL = /^(Floor slab|Core and thick walls|Solid walls and columns|Glazing|Columns)$/;
async function makeShell(root) {
  root.updateMatrixWorld(true); const g = new THREE.Group(); let slab = null;
  root.traverse((o) => { if (!o.isMesh || !SHELL.test(clean(o.name)) && !(o.parent && SHELL.test(clean(o.parent.name)))) return; const n = SHELL.test(clean(o.name)) ? clean(o.name) : clean(o.parent.name), q = o.geometry.clone().applyMatrix4(o.matrixWorld); Object.keys(q.attributes).forEach((a) => { if (a !== 'position' && a !== 'normal') q.deleteAttribute(a); }); const m = new THREE.Mesh(q, new THREE.MeshStandardMaterial(n === 'Glazing' ? { color: '#7fb4c4', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.55 } : { color: n === 'Floor slab' ? '#c9cfcd' : '#8d9896', roughness: 0.85 })); m.name = n; g.add(m); if (n === 'Floor slab') { q.computeBoundingBox(); slab = (slab || new THREE.Box3()).union(q.boundingBox); } });
  const b = slab || new THREE.Box3().setFromObject(root), glb = new Uint8Array(await new GLTFExporter().parseAsync(g.children.length ? g : root, { binary: true }));
  return { glb, box: [b.min.x, b.min.z, b.max.x, b.max.z].map((v) => +v.toFixed(3)) };
}
const lev = (n) => { const F = idx.floors, f = F.find((q) => q.n === n); if (f) return f.level; if (!F.length) return (idx.base || 0) + (n - 1) * idx.pitch; const a = F.reduce((p, q) => (Math.abs(q.n - n) < Math.abs(p.n - n) ? q : p)); return a.level + (n - a.n) * idx.pitch; };
function place() {
  const k = $('spread').checked ? (idx.total > 14 ? 1.7 : 2.6) : 1, base = Math.min(...[...idx.floors.map((f) => f.level), lev(1)]);
  if (fixed) fixed.visible = !$('spread').checked;
  tower.children.forEach((g) => { if (g.userData.still) return; const f = g.userData.f, n = g.userData.n; g.position.set(0, base + (lev(n) - base) * k, 0); if (f) { const [a, b, c, d] = f.box; g.children[0].position.set(-(a + c) / 2 + (f.dx || 0), 0, -(b + d) / 2 + (f.dz || 0)); } });
}
function drawTower() {
  found = findings(idx.bms); GHOST.opacity = idx.total > 14 ? 0.2 : 0.4; tower.clear(); idx.floors.forEach((f) => { const s = live.get(f.n); if (!s) return; const g = new THREE.Group(); g.userData = { f, n: f.n }; const i = new THREE.Group(); i.add(s.shell); g.add(i); tower.add(g); });
  const near = idx.floors[0]; if (near) for (let n = 1; n <= idx.total; n++) { if (idx.floors.some((f) => f.n === n)) continue; const src = idx.floors.reduce((p, q) => (Math.abs(q.n - n) < Math.abs(p.n - n) ? q : p), near), s = live.get(src.n), slab = []; if (s) s.shell.traverse((o) => { if (o.isMesh && clean(o.name) === 'Floor slab') slab.push(o); }); const g = new THREE.Group(), i = new THREE.Group(); g.userData = { n }; slab.forEach((o) => i.add(new THREE.Mesh(o.geometry, GHOST))); i.position.set(-(src.box[0] + src.box[2]) / 2 + (src.dx || 0), 0, -(src.box[1] + src.box[3]) / 2 + (src.dz || 0)); g.add(i); tower.add(g); }
  // the real outside, if the building has one: floors with a 3D model get clear glass
  fixed = null; if (idx.outside && $('out').checked) { tower.children.filter((g) => !g.userData.f).forEach((g) => tower.remove(g)); const B = (idx.bms || {}).floors || {}, S = skin.build(idx.outside, lev, idx.pitch, (n) => idx.floors.some((q) => q.n === n)); S.storeys.forEach((q) => { q.group.userData = { n: q.n, skin: true, go: idx.floors.some((f) => f.n === q.n) || !!B[q.n] }; tower.add(q.group); }); fixed = S.fixed; skyMap = S.sky; fixed.userData.still = true; tower.add(fixed); }
  colour(); $('outL').hidden = !idx.outside; place(); list();
}
/* colour the storeys by what the readings say */
const RAMP = ['#f3e3c3', '#f0b98a', '#e08256', '#c2482f', '#8a1f1c'], COOL = ['#2f6fb0', '#7fb0d6', '#e6e3d6', '#eaa56a', '#c8472e'];
function colour() {
  const B = (idx.bms || {}).floors || {}, any = Object.keys(B).length, mode = any ? $('colS').value : ''; $('colL').hidden = !any || cur != null; $('colK').hidden = !mode || cur != null; if (!mode) return;
  const val = {}; if (mode === 'n') { Object.keys(B).forEach((f) => (val[f] = 0)); found.forEach((g) => g.items.forEach((i) => (val[i.f] = (val[i.f] || 0) + 1))); } else Object.entries(B).forEach(([f, b]) => { const T = [...(b.vav || []), ...(b.fcu || [])].map((r) => r.t).filter((t) => t != null); if (T.length) val[f] = T.reduce((a, t) => a + t, 0) / T.length; });
  const V = Object.values(val); if (!V.length) return; const a = mode === 'n' ? 0 : Math.min(...V), z = Math.max(...V, a + 0.1), P = mode === 'n' ? RAMP : COOL, C = (v) => { const k = Math.max(0, Math.min(1, (v - a) / (z - a))) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(k)); return new THREE.Color(P[i]).lerp(new THREE.Color(P[i + 1]), k - i); }, near = idx.floors[0], o = $('out').checked && idx.outside, box = near ? [near.box[2] - near.box[0], near.box[3] - near.box[1]] : [40, 25], rect = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [(x * box[0]) / 2, (y * box[1]) / 2]);
  $('colA').textContent = mode === 'n' ? '0' : a.toFixed(1) + ' °C'; $('colZ').textContent = mode === 'n' ? z + ' points to check' : z.toFixed(1) + ' °C'; $('colBar').style.background = 'linear-gradient(90deg,' + P.join(',') + ')';
  for (let n = 1; n <= Math.max(idx.total, ...Object.keys(B).map(Number)); n++) {
    let g = tower.children.find((q) => q.userData.n === n); if (!g) { g = new THREE.Group(); g.userData = { n, skin: true, go: !!B[n] }; g.add(new THREE.Group()); tower.add(g); }
    const low = o && o.podium && n < o.from, Q = o ? (low ? o.podium.poly : o.poly) : rect, h = idx.pitch * 0.9, p = [], c = val[n] == null ? new THREE.Color('#c9cfcd') : C(val[n]); Q.forEach(([x, y], i) => { const [u, v] = Q[(i + 1) % Q.length], k = low ? 1.03 : 1.035, A = [x * k, 0, y * k], D = [u * k, 0, v * k], E = [u * k, h, v * k], F = [x * k, h, y * k]; p.push(...A, ...D, ...E, ...A, ...E, ...F); });
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.computeVertexNormals(); const m = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.9 })); m.userData.tint = true; g.add(m);
  }
}
/* points to check: a list for the whole building, each one opens its place */
let found = [];
function checks() {
  found = findings(idx.bms); const L = $('chk'), N = found.reduce((a, g) => a + g.items.length, 0); L.replaceChildren(); $('chkS').hidden = !N || cur != null; if (!N) return; $('chkT').textContent = 'Points to check (' + N + ')';
  found.forEach((g) => { const D = document.createElement('details'), S = document.createElement('summary'), c = document.createElement('b'), p = document.createElement('p'); c.textContent = g.items.length; S.append(g.title, c); p.textContent = g.why; D.append(S, p); D.addEventListener('toggle', () => { if (!D.open || D.dataset.f) return; D.dataset.f = 1; g.items.forEach((i) => { const b = document.createElement('button'), s = document.createElement('small'); b.className = 'it'; b.textContent = 'Floor ' + i.f + ' · ' + i.name; s.textContent = i.text; b.append(s); b.onclick = async () => { await openFloor(i.f); inside.show(i.name); }; D.append(b); }); }); L.append(D); });
}
const file = (name, data, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: type || 'application/octet-stream' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
$('chkD').onclick = () => file('points-to-check.csv', toCsv(found), 'text/csv'); $('colS').onchange = () => { drawTower(); }; $('exB').onclick = () => file('readings-example.csv', EXAMPLE, 'text/csv');
const GHOST = new THREE.MeshStandardMaterial({ color: '#f4f7f6', transparent: true, opacity: 0.4, roughness: 1, depthWrite: false });
function list() {
  checks(); $('colL').hidden = !Object.keys((idx.bms || {}).floors || {}).length || cur != null; $('colK').hidden = !$('colS').value || $('colL').hidden; const tt = idx.title || 'Building in 3D'; $('title').textContent = tt; document.title = tt;
  const L = $('list'); L.replaceChildren(); const B = (idx.bms || {}).floors || {}, only = Object.keys(B).map(Number).filter((n) => !idx.floors.some((q) => q.n === n)).map((n) => ({ n, level: lev(n), only: true })); idx.floors.concat(only).sort((a, b) => b.n - a.n).forEach((f) => { const al = inside.count(f.n); const b = document.createElement('button'), s = document.createElement('small'); b.className = 'fl'; b.textContent = 'Floor ' + f.n; s.textContent = (al ? al + (al > 1 ? ' alarms · ' : ' alarm · ') : '') + (f.only ? 'readings only' : (f.level >= 0 ? '+' : '') + f.level.toFixed(2) + ' m'); if (al) s.style.color = cur === f.n ? '#ffd9d3' : '#a3271b'; b.append(s); b.setAttribute('aria-current', cur === f.n); b.onclick = () => openFloor(f.n); L.append(b); });
  $('info').textContent = !idx.floors.length && idx.total ? `${idx.total} floors. No floor is in 3D yet.` : idx.floors.length ? `${idx.floors.length} ${idx.total ? 'of ' + idx.total + ' ' : ''}floor${idx.floors.length > 1 || idx.total ? 's' : ''} in 3D. Choose a floor to go inside.${idx.total > idx.floors.length ? (idx.outside && $('out').checked ? ' Floors with clear glass are ready to open.' : ' Pale plates: floors not added yet.') : ''}` : 'No floors yet.';
}
async function whole() { seq++; inside.close(); cur = null; mixer = null; free(room); tower.visible = true; $('whole').hidden = $('one').hidden = true; $('spreadL').hidden = false; $('outL').hidden = !idx.outside; list(); look(tower); say(''); }
const PARTS = [['Floor, walls and glazing', 'Walls, glass and furniture', true], ['Ducts and equipment', 'Ducts and machines', false], ['Airflow', 'Air flow', true], ['Lighting cables', 'Lighting circuits', false], ['Emergency lighting cables', 'Emergency lighting circuits', false]];
async function openFloor(n) {
  const f = idx.floors.find((q) => q.n === n), my = ++seq; if (!f) { inside.close(); mixer = null; free(room); cur = n; tower.visible = true; $('whole').hidden = $('one').hidden = false; $('spreadL').hidden = $('outL').hidden = true; $('oneT').textContent = 'Floor ' + n; $('layers').replaceChildren(); inside.open(n, null); list(); return; }
  inside.close(); say('Opening floor ' + n + '…');
  try {
    const s = live.get(n), u = s && s.full ? s.full : await unlock(await get(f.file)); const g = await parse(u); if (my !== seq) return;
    free(room); room.add(g.scene); tower.visible = false; cur = n; mixer = new THREE.AnimationMixer(g.scene); g.animations.filter((c) => c.name !== 'Exploded').forEach((c) => mixer.clipAction(c).play());
    $('whole').hidden = $('one').hidden = false; $('spreadL').hidden = $('outL').hidden = true; $('oneT').textContent = 'Floor ' + n; const L = $('layers'); L.replaceChildren();
    PARTS.forEach(([name, label, on]) => { const P = []; g.scene.traverse((o) => { if (clean(o.name).replace(/,/g, '') === name.replace(/,/g, '')) P.push(o); }); if (!P.length) return; const l = document.createElement('label'), c = document.createElement('input'); l.className = 'c'; c.type = 'checkbox'; c.checked = on; P.forEach((o) => (o.visible = on)); c.dataset.part = name; c.onchange = () => P.forEach((o) => (o.visible = c.checked)); l.append(c, label); L.append(l); });
    scene.background = plain; inside.open(n, g.scene); list(); look(room); say('');
  } catch (e) { if (my === seq) say('Floor ' + n + ' could not be opened: ' + e.message, true); }
}
$('whole').onclick = whole; $('spread').onchange = () => { place(); look(tower); }; $('out').onchange = () => { drawTower(); look(tower); };
const ray = new THREE.Raycaster(); let down = null; R.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
R.domElement.addEventListener('pointerup', (e) => { if (!down || cur != null || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; const r = R.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam); for (const h of ray.intersectObject(tower, true)) { let o = h.object; while (o && !o.userData.n) o = o.parent; if (o && (o.userData.f || o.userData.go)) return openFloor(o.userData.n); if (o && o.userData.skin) { say('Floor ' + o.userData.n + ' is not added yet.'); setTimeout(() => say(''), 2500); } if (idx.outside) return; } });
/* ---------- password ---------- */
async function start() { try { const k = await get('key.json', true); keyFile = k && JSON.parse(dec.decode(k)); if (!keyFile) $('gp').textContent = 'Nothing is published here yet.'; const w = await inbox.all(); if (!keyFile && location.hash === '#new' || w.length) { owner = true; setup(); $('ncG').hidden = false; if (w.length && keyFile) $('gp').textContent = (w.length > 1 ? 'Floors ' : 'Floor ') + w.map((q) => q.n).join(', ') + ' from Patent2GLB: enter the password to add ' + (w.length > 1 ? 'them.' : 'it.'); } } catch (e) { $('ge').textContent = e.message; } }
const ready = start();
function setup() { if (keyFile) return; $('sugB').hidden = false; $('gt').textContent = 'Set the password'; $('gp').textContent = `First time: choose the password for visitors, at least ${MINPW} characters. Four or five random words are good. It cannot be recovered.`; $('pw2L').hidden = false; $('pw2').required = true; $('pw').autocomplete = 'new-password'; $('gb').textContent = 'Set and continue'; }
$('gf').onsubmit = async (e) => {
  e.preventDefault(); $('ge').textContent = ''; $('gb').disabled = true;
  try {
    await ready; const pw = $('pw').value;
    if (!keyFile) { if (!owner) throw new Error('Nothing is published here yet.'); if (pw.length < MINPW) throw new Error(`Please use at least ${MINPW} characters.`); if (pw !== $('pw2').value) throw new Error('The two passwords are not the same.'); const s = rnd(16); key = await makeKey(pw, s, ITER); keyFile = { v: 1, iter: ITER, salt: b64(s), fresh: true }; }
    else { key = await makeKey(pw, unb64(keyFile.salt), keyFile.iter); idxRaw = await get('index.bin', true); if (!idxRaw) throw new Error('The list of floors is missing on the site.'); try { idx = JSON.parse(dec.decode(await unlock(idxRaw))); } catch (x) { throw new Error('This password is not right.'); } }
    $('pw').value = $('pw2').value = ''; $('gate').hidden = true; showOwner(); size(); await loadShells(); remember(); await takeIn();
  } catch (x) { $('ge').textContent = x.message; } $('gb').disabled = false;
};
async function loadShells() { let k = 0, miss = []; for (const f of idx.floors) { say(`Loading floor ${++k} of ${idx.floors.length}…`); try { live.set(f.n, { shell: (await parse(await unlock(await get(f.shell)))).scene }); } catch (e) { miss.push(f.n); } } drawTower(); look(tower); say(miss.length ? 'Could not load floor ' + miss.join(', ') + '. Reload the page to try again.' : idx.floors.length ? '' : 'No floors yet.', miss.length); }
/* ---------- owner ---------- */
function showOwner() {
  $('own').hidden = !owner || !key; $('nF').value = idx.total || ''; $('pitch').value = idx.pitch; $('bT').value = idx.title || ''; $('bL').value = idx.base || 0; $('bLL').hidden = idx.floors.length > 0; $('oWD').hidden = idx.floors.length > 0;
  const E = $('edF'); E.replaceChildren(new Option('Change or remove a floor…', '')); [...idx.floors].sort((a, b) => a.n - b.n).forEach((f) => E.append(new Option('Floor ' + f.n, f.n))); E.hidden = !idx.floors.length;
  const o = idx.outside, S = $('oS'); S.options[0].hidden = !(o && !o.plain); S.value = !o ? '' : !o.plain ? 'keep' : o.style; oShow(); if (o && o.plain) { $('oG').value = o.tint; $('oW').value = o.wall; $('oP').value = o.podium ? o.podium.h1 : 0; }
  const L = $('mine'); L.replaceChildren(); $('mineT').hidden = mine().length < 2; if (mine().length > 1) mine().forEach((q) => { const a = document.createElement('a'); a.href = location.pathname + (q.c ? '?c=' + q.c : ''); a.textContent = q.name + (q.c === CODE ? ' (this one)' : ''); L.append(a); });
}
/* ---------- buildings of this owner: names are kept only in this browser ---------- */
function mine() { try { const L = JSON.parse(localStorage.getItem('bld3d.list') || '[]'); return Array.isArray(L) ? L.filter((q) => q && typeof q.name === 'string' && /^[a-z0-9-]{0,30}$/.test(q.c)) : []; } catch (e) { return []; } }
function remember() { if (!owner) return; try { const L = mine().filter((q) => q.c !== CODE); L.push({ c: CODE, name: idx.title || (CODE ? 'Building ' + CODE : 'Building in 3D') }); L.sort((a, b) => (a.c > b.c ? 1 : -1)); localStorage.setItem('bld3d.list', JSON.stringify(L)); } catch (e) { /* private window */ } }
function newClient() { const A = 'abcdefghjkmnpqrstuvwxyz23456789', c = 'b-' + [...rnd(8)].map((x) => A[x % A.length]).join(''); window.open(location.pathname + '?c=' + c + '#new', '_blank'); }
$('ncB').onclick = $('ncG').onclick = newClient;
$('sugB').onclick = () => { const A = 'abcdefghjkmnpqrstuvwxyz23456789', out = []; while (out.length < 20) rnd(40).forEach((x) => { if (x < 248 && out.length < 20) out.push(A[x % 31]); }); const p = out.join('').replace(/(.{5})(?=.)/g, '$1-'); $('pw').value = $('pw2').value = p; $('sug').textContent = p; $('sugP').hidden = false; };
$('lnk').onclick = async () => { const u = location.origin + location.pathname + (CODE ? '?c=' + CODE : ''); try { await navigator.clipboard.writeText(u); say('Link copied. Send the password in another message.'); } catch (e) { say(u); } };
$('bT').onchange = () => { idx.title = $('bT').value.trim().slice(0, 80); remember(); list(); }; $('bL').onchange = () => { idx.base = +$('bL').value || 0; drawTower(); look(tower); };
/* ---------- the outside of any building ---------- */
function oShow() { const v = $('oS').value; $('oD').hidden = v !== 'glass' && v !== 'stone'; }
function outline() {   // the floor shape of the lowest floor in 3D, seen from above, as a simple outline; or a plain rectangle
  const f = [...idx.floors].sort((a, b) => a.n - b.n)[0], s = f && live.get(f.n); if (!s) { const w = Math.max(5, +$('oX').value || 40) / 2, d = Math.max(5, +$('oY').value || 25) / 2; return [[w, d], [w, -d], [-w, -d], [-w, d]]; }
  const P = [], v = new THREE.Vector3(), cx = (f.box[0] + f.box[2]) / 2, cz = (f.box[1] + f.box[3]) / 2; s.shell.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(s.shell.matrixWorld).invert(); s.shell.traverse((o) => { if (!o.isMesh || (clean(o.name) !== 'Floor slab' && clean(o.parent.name) !== 'Floor slab')) return; const M = inv.clone().multiply(o.matrixWorld), A = o.geometry.attributes.position; for (let i = 0; i < A.count; i++) { v.fromBufferAttribute(A, i).applyMatrix4(M); P.push([v.x - cx + (f.dx || 0), v.z - cz + (f.dz || 0)]); } });
  if (P.length < 3) return [[f.box[2] - cx, f.box[3] - cz], [f.box[2] - cx, f.box[1] - cz], [f.box[0] - cx, f.box[1] - cz], [f.box[0] - cx, f.box[3] - cz]];
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const X = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (Q) => { const H = []; Q.forEach((p) => { while (H.length > 1 && X(H[H.length - 2], H[H.length - 1], p) <= 1e-6) H.pop(); H.push(p); }); H.pop(); return H; }; let H = half(P).concat(half([...P].reverse()));
  for (let go = true; go && H.length > 4; ) { go = false; for (let i = 0; i < H.length; i++) { const a = H[(i + H.length - 1) % H.length], b = H[(i + 1) % H.length]; if (Math.abs(X(a, b, H[i])) / Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.3) { H.splice(i, 1); go = true; break; } } }
  if (H.reduce((t, p, i) => { const q = H[(i + 1) % H.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) > 0) H.reverse();   // the walls must look outwards
  return H.map((p) => p.map((q) => +(q * 1.004).toFixed(2)));
}
function outside() {
  const v = $('oS').value; oShow(); if (v === 'keep') return; if (!v) { delete idx.outside; drawTower(); look(tower); return; } if (!idx.total) { say('First give the number of floors.', true); $('oS').value = ''; oShow(); return; }
  const poly = outline(), g0 = lev(1), h = Math.max(0, Math.min(60, +$('oP').value || 0)); let from = 1; while (from < idx.total && lev(from) < g0 + h - 0.4) from++;
  idx.outside = { plain: true, style: v, tint: $('oG').value, wall: $('oW').value, poly, corner: 0, from, to: idx.total, top: +(lev(idx.total) + idx.pitch).toFixed(2), plant: 0, metal: [], ground: g0, ...(h ? { podium: { poly: poly.map(([x, z]) => [+(x * 1.12).toFixed(2), +(z * 1.18).toFixed(2)]), h0: Math.min(5, h * 0.4), h1: h, h2: h } } : {}) }; $('out').checked = true; drawTower(); look(tower);
}
const reOut = () => { if (idx.outside && idx.outside.plain) outside(); }; ['oS', 'oG', 'oW', 'oP', 'oX', 'oY'].forEach((i) => ($(i).onchange = outside));
function toOwner() { owner = !owner; $('ncG').hidden = !owner; ready.then(setup); showOwner(); inside.refresh(); }
addEventListener('keydown', (e) => { if (e.altKey && e.shiftKey && e.code === 'KeyU') { e.preventDefault(); toOwner(); } });
let taps = []; [$('title'), $('gt')].forEach((t) => t.addEventListener('click', () => { const n = Date.now(); taps = taps.filter((x) => n - x < 2500).concat(n); if (taps.length >= 5) { taps = []; toOwner(); } }));
$('nF').onchange = () => { idx.total = Math.max(0, Math.min(200, +$('nF').value || 0)); reOut(); drawTower(); look(tower); }; $('pitch').onchange = () => { const v = +$('pitch').value; if (v >= 2 && v <= 12) { idx.pitch = v; reOut(); drawTower(); look(tower); } };
$('bmsF').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const tx = await f.text(), d = /\.(csv|txt)$/i.test(f.name) ? fromCsv(tx) : JSON.parse(tx); if (!d.floors || typeof d.floors !== 'object') throw new Error('this is not a readings file'); idx.bms = d; const m = Math.max(0, ...Object.keys(d.floors).map(Number)); if (m > idx.total) { idx.total = m; showOwner(); } drawTower(); look(tower); say('Readings added for ' + Object.keys(d.floors).length + ' floors. Press Save to keep them.'); } catch (x) { say(f.name + ': ' + x.message, true); } e.target.value = ''; };
/* a new floor stands on the same cores and columns as its neighbour: find the shift that puts them above each other */
function bones(shell) { const P = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); shell.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(shell.matrixWorld).invert(); shell.traverse((o) => { if (!o.isMesh || !/^(Core and thick walls|Solid walls and columns|Columns)$/.test(clean(o.name)) && !/^(Core and thick walls|Solid walls and columns|Columns)$/.test(clean(o.parent.name))) return; const M = inv.clone().multiply(o.matrixWorld), A = o.geometry.attributes.position, I = o.geometry.index, m = I ? I.count : A.count; for (let i = 0; i < m; i += 3) { const T = [a, b, c].map((v, j) => v.fromBufferAttribute(A, I ? I.getX(i + j) : i + j).applyMatrix4(M)), S = []; for (let j = 0; j < 3; j++) { const p = T[j], q = T[(j + 1) % 3]; if ((p.y - 1) * (q.y - 1) < 0) { const f = (1 - p.y) / (q.y - p.y); S.push([p.x + (q.x - p.x) * f, p.z + (q.z - p.z) * f]); } } if (S.length === 2) { const L = Math.hypot(S[1][0] - S[0][0], S[1][1] - S[0][1]), k = Math.max(1, Math.ceil(L / 0.25)); for (let j = 0; j <= k; j++) P.push([S[0][0] + ((S[1][0] - S[0][0]) * j) / k, S[0][1] + ((S[1][1] - S[0][1]) * j) / k]); } } }); return P; }
function lineUp(f, shell) {
  const ref = idx.floors.filter((q) => q !== f && live.get(q.n)).sort((a, b) => Math.abs(a.n - f.n) - Math.abs(b.n - f.n))[0]; if (!ref) return null; const mid = (q) => [(q.box[0] + q.box[2]) / 2, (q.box[1] + q.box[3]) / 2], [rx, rz] = mid(ref), [fx, fz] = mid(f), A = bones(live.get(ref.n).shell).map(([x, z]) => [x - rx + (ref.dx || 0), z - rz + (ref.dz || 0)]); let B = bones(shell).map(([x, z]) => [x - fx, z - fz]); if (A.length < 60 || B.length < 60) return null;
  const step = Math.max(1, Math.floor(B.length / 1500)); B = B.filter((_, i) => i % step === 0); const cells = (c) => { const S = new Set(); A.forEach(([x, z]) => { const i = Math.round(x / c), j = Math.round(z / c); for (let u = -1; u < 2; u++) for (let w = -1; w < 2; w++) S.add((i + u) * 100003 + j + w); }); return S; }, hit = (S, c, dx, dz) => { let k = 0; B.forEach(([x, z]) => { if (S.has(Math.round((x + dx) / c) * 100003 + Math.round((z + dz) / c))) k++; }); return k / B.length; };
  let c = 0.3, S = cells(c), best = [hit(S, c, 0, 0), 0, 0]; for (let x = -9; x <= 9; x += 0.3) for (let z = -9; z <= 9; z += 0.3) { const v = hit(S, c, x, z) - 0.0005 * Math.hypot(x, z); if (v > best[0]) best = [v, x, z]; } c = 0.06; S = cells(c); const F = []; for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const x = best[1] + i * 0.04, z = best[2] + j * 0.04; F.push([hit(S, c, x, z), x, z]); } const top = Math.max(...F.map((q) => q[0])), T = F.filter((q) => q[0] >= top - 0.01), fine = [top, T.reduce((a, q) => a + q[1], 0) / T.length, T.reduce((a, q) => a + q[2], 0) / T.length];
  return { n: ref.n, share: best[0], ok: best[0] > 0.55, dx: +fine[1].toFixed(2), dz: +fine[2].toFixed(2) };
}
async function addFloor(n, full, name, level) {
  const g = await parse(full), s = await makeShell(g.scene), old = idx.floors.find((q) => q.n === n), f = { n, level: level ?? (old ? old.level : +lev(n).toFixed(2)), dx: old ? old.dx : 0, dz: old ? old.dz : 0, box: s.box, points: old ? old.points : [], file: hex(rnd(8)) + '.bin', shell: hex(rnd(8)) + '.bin' }; free(g.scene); const shell = (await parse(s.glb)).scene;
  if (old) { const l = live.get(n); if (!l || !l.full || l.sent) gone.push(old.file, old.shell); idx.floors.splice(idx.floors.indexOf(old), 1); } const m = old ? null : lineUp(f, shell); if (m && m.ok) { f.dx = m.dx; f.dz = m.dz; } idx.floors.push(f); if (n > idx.total) idx.total = n; live.set(n, { shell, full, shellGlb: s.glb }); card(f, name, m);
}
$('files').onchange = async (e) => {
  for (const file of [...e.target.files]) {
    try {
      say('Reading ' + file.name + '…'); const m = file.name.match(/(?:floor|level|fl|f|l)[ _-]*0*(\d{1,3})(?!\d)/i) || file.name.match(/0*(\d{1,3})(?=(st|nd|rd|th)\b)/i); let n = m ? +m[1] : +prompt('Which floor is ' + file.name + '? (number)'); if (!Number.isInteger(n) || n < 1 || n > 200) throw new Error('no floor number'); if (idx.floors.some((q) => q.n === n) && !confirm('Floor ' + n + ' is already there. Replace it?')) continue;
      await addFloor(n, new Uint8Array(await file.arrayBuffer()), file.name); say('');
    } catch (x) { say(file.name + ': ' + x.message, true); await new Promise((r) => setTimeout(r, 2500)); }
  }
  e.target.value = ''; await whole(); reOut(); drawTower(); showOwner(); look(tower);
};
/* ---------- floors sent by Patent2GLB (same site, same browser): they wait here until they are saved ---------- */
const inbox = {
  db: () => new Promise((res, rej) => { const q = indexedDB.open('bld3d', 1); q.onupgradeneeded = () => q.result.createObjectStore('in', { keyPath: 'id' }); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }),
  async run(mode, fn) { const d = await this.db(); try { return await new Promise((res, rej) => { const t = d.transaction('in', mode), o = fn(t.objectStore('in')); t.oncomplete = () => res(o && o.result); t.onerror = t.onabort = () => rej(t.error); }); } finally { d.close(); } },
  async all() { try { return ((await this.run('readonly', (s) => s.getAll())) || []).filter((q) => q.c === CODE && Number.isInteger(q.n) && q.n > 0 && q.n <= 200); } catch (e) { return []; } },
  async drop(id) { try { await this.run('readwrite', (s) => s.delete(id)); } catch (e) { /* nothing to remove */ } }
};
let taking = false; const took = new Map();
async function takeIn() {
  if (!key || taking) return; taking = true; let k = 0; try { for (const q of await inbox.all()) { if (took.get(q.id) === q.when) continue; say('Adding floor ' + q.n + ' from Patent2GLB…'); try { await addFloor(q.n, new Uint8Array(await q.glb.arrayBuffer()), q.name || 'from Patent2GLB', Number.isFinite(q.level) ? q.level : undefined); took.set(q.id, q.when); k++; } catch (x) { say('Floor ' + q.n + ' could not be added: ' + x.message, true); await inbox.drop(q.id); await new Promise((r) => setTimeout(r, 3000)); } } } finally { taking = false; }
  if (k) { owner = true; await whole(); reOut(); drawTower(); showOwner(); look(tower); $('own').scrollIntoView(); say((k > 1 ? k + ' floors were' : 'The floor was') + ' added from Patent2GLB. Press Save to put ' + (k > 1 ? 'them' : 'it') + ' on the site.'); }
}
try { const ch = new BroadcastChannel('bld3d'); ch.onmessage = async (e) => { if (!e.data || e.data.c !== CODE) return; if (e.data.ask) ch.postMessage({ c: CODE, here: true }); else if (e.data.sent) { if (key) takeIn(); else { owner = true; await start(); } } }; } catch (e) { /* old browser: reload the page */ }
$('edF').onchange = () => { const f = idx.floors.find((q) => q.n === +$('edF').value); $('edF').value = ''; if (f) card(f, 'on the site'); };
async function removeFloor(f) { if (!confirm('Remove floor ' + f.n + ' from the building? The site changes when you press Save.')) return; const l = live.get(f.n); if (!l || !l.full || l.sent) gone.push(f.file, f.shell); idx.floors.splice(idx.floors.indexOf(f), 1); live.delete(f.n); await inbox.drop(CODE + ':' + f.n); const c = document.getElementById('c' + f.n); if (c) c.remove(); await whole(); reOut(); drawTower(); showOwner(); look(tower); say('Floor ' + f.n + ' removed. Press Save to keep this.'); }
function card(f, name, m) {
  const old = document.getElementById('c' + f.n); if (old) old.remove(); const c = document.createElement('div'); c.className = 'card'; c.id = 'c' + f.n; const w = (f.box[2] - f.box[0]).toFixed(1), d = (f.box[3] - f.box[1]).toFixed(1), o = idx.floors.find((q) => q !== f), t = document.createElement('b'), p = document.createElement('p'), g = document.createElement('div'); t.textContent = `Floor ${f.n} · ${name}`; p.textContent = `Slab ${w} × ${d} m.`;
  if (m && m.ok) p.textContent += ` Lined up with the core and columns of floor ${m.n} (${Math.round(m.share * 100)} % match).`; else if (m) { p.textContent += ` The core does not match floor ${m.n} well: check its place, and move it if needed.`; p.className = 'bad'; }
  else if (o && (Math.abs(o.box[2] - o.box[0] - w) > 0.5 || Math.abs(o.box[3] - o.box[1] - d) > 0.5)) { p.textContent += ` Not the same size as floor ${o.n}: check that the cores stand above each other, and move it if needed.`; p.className = 'bad'; }
  g.className = 'g'; [['level', 'Floor level (m)'], ['dx', 'Move left / right (m)'], ['dz', 'Move front / back (m)']].forEach(([k, l]) => { const L = document.createElement('label'), i = document.createElement('input'); i.type = 'number'; i.step = k === 'level' ? 0.01 : 0.05; i.value = f[k]; i.oninput = () => { if (Number.isFinite(i.valueAsNumber)) { f[k] = i.valueAsNumber; place(); list(); } }; L.append(l, i); g.append(L); }); const x = document.createElement('button'); x.textContent = 'Remove this floor'; x.style.marginTop = '8px'; x.onclick = () => removeFloor(f); c.append(t, p, g, x); $('cards').append(c);
}
async function pack() { const out = []; if (!idx.floors.length && !idx.bms && !idx.total) throw new Error('Add a floor or give the number of floors first.'); for (const f of idx.floors) { const s = live.get(f.n); if (!s || !s.full || s.sent) continue; say('Encrypting floor ' + f.n + '…'); out.push([f.file, await lock(s.full)], [f.shell, await lock(s.shellGlb)]); } const { fresh, ...k } = keyFile; if (fresh) out.push(['key.json', enc.encode(JSON.stringify(k))]); out.push(['index.bin', await lock(enc.encode(JSON.stringify(idx)))]); return out; }
function done(out) { idxRaw = out.find((q) => q[0] === 'index.bin')[1]; gone.length = 0; delete keyFile.fresh; live.forEach((s) => { s.sent = true; }); took.forEach((w, id) => inbox.drop(id)); took.clear(); remember(); $('cards').replaceChildren(); }
$('save').onclick = async () => {
  const tok = $('tok').value.trim(); if (!tok) { say('Please enter the GitHub token first.', true); return; } $('save').disabled = $('dl').disabled = true;
  const api = async (p, body, method) => { const r = await fetch('https://api.github.com/repos/' + REPO + '/' + p, { method: method || (body ? 'POST' : 'GET'), cache: 'no-store', headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json' }, body: body && JSON.stringify(body) }); if (r.status === 404 && !body) return null; if (!r.ok) throw new Error(r.status === 401 ? 'GitHub does not accept this token.' : r.status === 403 || r.status === 404 ? 'This token may not write to the demo repository.' : r.status === 422 && method ? 'Somebody else saved at the same moment. Press Save again.' : 'GitHub answered ' + r.status + '.'); return r.json(); };
  try {
    const ref = await api('git/ref/heads/' + BRANCH); if (!ref) throw new Error('This token cannot see the demo repository.'); const head = ref.object.sha, now = await api(`contents/${DIR}/index.bin?ref=${head}`);
    const a = now && now.content ? now.content.replace(/\s/g, '') : null, b = idxRaw ? b64(idxRaw) : null; if (a !== b) throw new Error('The site has a newer list of floors than this page. Wait a few minutes, reload and add your floors again.');
    const out = await pack(), tree = []; let i = 0; for (const [n, u] of out) { say(`Sending file ${++i} of ${out.length}…`); tree.push({ path: DIR + '/' + n, mode: '100644', type: 'blob', sha: (await api('git/blobs', { content: b64(u), encoding: 'base64' })).sha }); }
    gone.forEach((n) => tree.push({ path: DIR + '/' + n, mode: '100644', type: 'blob', sha: null }));
    const base = await api('git/commits/' + head), T = await api('git/trees', { base_tree: base.tree.sha, tree }), C = await api('git/commits', { message: 'Update floors', tree: T.sha, parents: [head] }); await api('git/refs/heads/' + BRANCH, { sha: C.sha, force: false }, 'PATCH');
    done(out); $('tok').value = ''; if (location.hash === '#new') history.replaceState(null, '', location.pathname + location.search); showOwner(); say('Saved. Visitors see it in one or two minutes.');
  } catch (e) { say('Not saved. ' + e.message, true); } $('save').disabled = $('dl').disabled = false;
};
$('dl').onclick = async () => { try { const out = await pack(); for (const [n, u] of out) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u])); a.download = n; a.click(); await new Promise((r) => setTimeout(r, 400)); URL.revokeObjectURL(a.href); } say(`${out.length} files downloaded. Upload all of them to the folder ${DIR} of the demo repository.`); } catch (e) { say(e.message, true); } };

addEventListener('beforeunload', (e) => { if ([...live.values()].some((q) => q.full && !q.sent)) { e.preventDefault(); e.returnValue = ''; } });
