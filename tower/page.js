// Building in 3D, (c) 2026 Dr. Khaled Diab. All rights reserved. See LICENSE.
// Every floor is a .glb, packed (gzip) and encrypted (AES-256-GCM, key from the password). Only encrypted files are on the site.
// Inside a floor: inside.js (walk, systems, readings, demo alarms).
// Owner panel: Alt+Shift+U, or five quick taps on the title.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { makeInside } from './inside.js';
import { makeSkin } from './skin.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const REPO = 'khalecl/demo', BRANCH = 'main', DIR = 'tower', ITER = 600000, MINPW = 14;
const $ = (s) => document.getElementById(s), say = (t, bad) => { $('say').textContent = t; $('say').hidden = !t; $('say').className = bad ? 'bad' : ''; };
/* ---------- encryption ---------- */
const enc = new TextEncoder(), dec = new TextDecoder(), hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(''), rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, unb64 = (s) => Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0));
const pipe = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
async function makeKey(pw, salt, iter) { const k = await crypto.subtle.importKey('raw', enc.encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function lock(u) { const iv = rnd(12), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await pipe(u, new CompressionStream('gzip')))), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }
async function unlock(u) { return pipe(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12))), new DecompressionStream('gzip')); }
async function get(f, fresh) { const r = await fetch(f + (fresh ? '?t=' + Date.now() : '')); if (r.status === 404) return null; if (!r.ok) throw new Error('The site did not answer (' + r.status + '). Please try again.'); return new Uint8Array(await r.arrayBuffer()); }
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
if (location.hostname === 'localhost') window.dbg = { cam, ctl };
const clean = (n) => (n || '').replace(/_/g, ' ');
const inside = makeInside({ THREE, scene, cam, ctl, dom: R.domElement, $, say, clean, idx: () => idx, owner: () => owner });
const skin = makeSkin(THREE, R), plain = scene.background; let fixed = null, skyMap = null;
const clock = new THREE.Clock(); let mixer = null; R.setAnimationLoop(() => { const d = clock.getDelta(); if (mixer) mixer.update(Math.min(d, 0.1)); if (!inside.step(Math.min(d, 0.1))) ctl.update(); R.render(scene, cam); });
const parse = (u) => new GLTFLoader().parseAsync(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength), '');
function look(o) { const skinOn = o === tower && !!fixed && fixed.visible; scene.background = skinOn ? skyMap : plain; const b = new THREE.Box3(); o.updateMatrixWorld(true); o.traverse((q) => { if (q.isMesh && (clean(q.name) === 'Floor slab' || (q.parent && clean(q.parent.name) === 'Floor slab'))) b.expandByObject(q); }); if (b.isEmpty() || o === tower) { b.makeEmpty(); o.updateMatrixWorld(true); o.traverse((q) => { if (q.isMesh && !q.userData.ground && (q.parent.visible || !fixed)) b.expandByObject(q); }); } if (b.isEmpty()) return; const c = b.getCenter(new THREE.Vector3()), s = b.getBoundingSphere(new THREE.Sphere()).radius, d = (s / Math.sin(Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.min(1, cam.aspect)))) * (o === tower ? (skinOn ? 0.97 : 1.08) : 0.95); ctl.target.copy(c); cam.position.copy(c).add((skinOn ? new THREE.Vector3(0.62, 0.13, 0.78) : new THREE.Vector3(0.45, 0.5, 0.85)).normalize().multiplyScalar(d)); cam.near = d / 500; cam.far = d * 10; cam.updateProjectionMatrix(); ctl.update(); }
function free(g) { g.traverse((o) => { if (o.geometry) o.geometry.dispose(); [].concat(o.material || []).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); }); g.clear(); }

/* light copy of a floor for the whole-building view: slab, core and glass only */
const SHELL = /^(Floor slab|Core and thick walls|Glazing|Columns)$/;
async function makeShell(root) {
  root.updateMatrixWorld(true); const g = new THREE.Group(); let slab = null;
  root.traverse((o) => { if (!o.isMesh || !SHELL.test(clean(o.name)) && !(o.parent && SHELL.test(clean(o.parent.name)))) return; const n = SHELL.test(clean(o.name)) ? clean(o.name) : clean(o.parent.name), q = o.geometry.clone().applyMatrix4(o.matrixWorld); Object.keys(q.attributes).forEach((a) => { if (a !== 'position' && a !== 'normal') q.deleteAttribute(a); }); const m = new THREE.Mesh(q, new THREE.MeshStandardMaterial(n === 'Glazing' ? { color: '#7fb4c4', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.55 } : { color: n === 'Floor slab' ? '#c9cfcd' : '#8d9896', roughness: 0.85 })); m.name = n; g.add(m); if (n === 'Floor slab') { q.computeBoundingBox(); slab = (slab || new THREE.Box3()).union(q.boundingBox); } });
  const b = slab || new THREE.Box3().setFromObject(root), glb = new Uint8Array(await new GLTFExporter().parseAsync(g.children.length ? g : root, { binary: true }));
  return { glb, box: [b.min.x, b.min.z, b.max.x, b.max.z].map((v) => +v.toFixed(3)) };
}
const lev = (n) => { const F = idx.floors, f = F.find((q) => q.n === n); if (f) return f.level; if (!F.length) return n * idx.pitch; const a = F.reduce((p, q) => (Math.abs(q.n - n) < Math.abs(p.n - n) ? q : p)); return a.level + (n - a.n) * idx.pitch; };
function place() {
  const k = $('spread').checked ? (idx.total > 14 ? 1.7 : 2.6) : 1, base = Math.min(...[...idx.floors.map((f) => f.level), lev(1)]);
  if (fixed) fixed.visible = !$('spread').checked;
  tower.children.forEach((g) => { if (g.userData.still) return; const f = g.userData.f, n = g.userData.n; g.position.set(0, base + (lev(n) - base) * k, 0); if (f) { const [a, b, c, d] = f.box; g.children[0].position.set(-(a + c) / 2 + (f.dx || 0), 0, -(b + d) / 2 + (f.dz || 0)); } });
}
function drawTower() {
  GHOST.opacity = idx.total > 14 ? 0.2 : 0.4; tower.clear(); idx.floors.forEach((f) => { const s = live.get(f.n); if (!s) return; const g = new THREE.Group(); g.userData = { f, n: f.n }; const i = new THREE.Group(); i.add(s.shell); g.add(i); tower.add(g); });
  const near = idx.floors[0]; if (near) for (let n = 1; n <= idx.total; n++) { if (idx.floors.some((f) => f.n === n)) continue; const src = idx.floors.reduce((p, q) => (Math.abs(q.n - n) < Math.abs(p.n - n) ? q : p), near), s = live.get(src.n), slab = []; if (s) s.shell.traverse((o) => { if (o.isMesh && clean(o.name) === 'Floor slab') slab.push(o); }); const g = new THREE.Group(), i = new THREE.Group(); g.userData = { n }; slab.forEach((o) => i.add(new THREE.Mesh(o.geometry, GHOST))); i.position.set(-(src.box[0] + src.box[2]) / 2 + (src.dx || 0), 0, -(src.box[1] + src.box[3]) / 2 + (src.dz || 0)); g.add(i); tower.add(g); }
  // the real outside, if the building has one: floors with a 3D model get clear glass
  fixed = null; if (idx.outside && $('out').checked) { tower.children.filter((g) => !g.userData.f).forEach((g) => tower.remove(g)); const B = (idx.bms || {}).floors || {}, S = skin.build(idx.outside, lev, idx.pitch, (n) => idx.floors.some((q) => q.n === n)); S.storeys.forEach((q) => { q.group.userData = { n: q.n, skin: true, go: idx.floors.some((f) => f.n === q.n) || !!B[q.n] }; tower.add(q.group); }); fixed = S.fixed; skyMap = S.sky; fixed.userData.still = true; tower.add(fixed); }
  $('outL').hidden = !idx.outside; place(); list();
}
const GHOST = new THREE.MeshStandardMaterial({ color: '#f4f7f6', transparent: true, opacity: 0.4, roughness: 1, depthWrite: false });
function list() {
  const L = $('list'); L.replaceChildren(); const B = (idx.bms || {}).floors || {}, only = Object.keys(B).map(Number).filter((n) => !idx.floors.some((q) => q.n === n)).map((n) => ({ n, level: lev(n), only: true })); idx.floors.concat(only).sort((a, b) => b.n - a.n).forEach((f) => { const al = inside.count(f.n); const b = document.createElement('button'), s = document.createElement('small'); b.className = 'fl'; b.textContent = 'Floor ' + f.n; s.textContent = (al ? al + (al > 1 ? ' alarms · ' : ' alarm · ') : '') + (f.only ? 'readings only' : (f.level >= 0 ? '+' : '') + f.level.toFixed(2) + ' m'); if (al) s.style.color = cur === f.n ? '#ffd9d3' : '#a3271b'; b.append(s); b.setAttribute('aria-current', cur === f.n); b.onclick = () => openFloor(f.n); L.append(b); });
  $('info').textContent = idx.floors.length ? `${idx.floors.length} ${idx.total ? 'of ' + idx.total + ' ' : ''}floor${idx.floors.length > 1 || idx.total ? 's' : ''} in 3D. Choose a floor to go inside.${idx.total > idx.floors.length ? (idx.outside && $('out').checked ? ' Floors with clear glass are ready to open.' : ' Pale plates: floors not added yet.') : ''}` : 'No floors yet.';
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
async function start() { try { const k = await get('key.json', true); keyFile = k && JSON.parse(dec.decode(k)); if (!keyFile) $('gp').textContent = 'Nothing is published here yet.'; } catch (e) { $('ge').textContent = e.message; } }
const ready = start();
function setup() { if (keyFile) return; $('gt').textContent = 'Set the password'; $('gp').textContent = `First time: choose the password for visitors, at least ${MINPW} characters. Four or five random words are good. It cannot be recovered.`; $('pw2L').hidden = false; $('pw2').required = true; $('pw').autocomplete = 'new-password'; $('gb').textContent = 'Set and continue'; }
$('gf').onsubmit = async (e) => {
  e.preventDefault(); $('ge').textContent = ''; $('gb').disabled = true;
  try {
    await ready; const pw = $('pw').value;
    if (!keyFile) { if (!owner) throw new Error('Nothing is published here yet.'); if (pw.length < MINPW) throw new Error(`Please use at least ${MINPW} characters.`); if (pw !== $('pw2').value) throw new Error('The two passwords are not the same.'); const s = rnd(16); key = await makeKey(pw, s, ITER); keyFile = { v: 1, iter: ITER, salt: b64(s), fresh: true }; }
    else { key = await makeKey(pw, unb64(keyFile.salt), keyFile.iter); idxRaw = await get('index.bin', true); if (!idxRaw) throw new Error('The list of floors is missing on the site.'); try { idx = JSON.parse(dec.decode(await unlock(idxRaw))); } catch (x) { throw new Error('This password is not right.'); } }
    $('pw').value = $('pw2').value = ''; $('gate').hidden = true; showOwner(); size(); await loadShells();
  } catch (x) { $('ge').textContent = x.message; } $('gb').disabled = false;
};
async function loadShells() { let k = 0, miss = []; for (const f of idx.floors) { say(`Loading floor ${++k} of ${idx.floors.length}…`); try { live.set(f.n, { shell: (await parse(await unlock(await get(f.shell)))).scene }); } catch (e) { miss.push(f.n); } } drawTower(); look(tower); say(miss.length ? 'Could not load floor ' + miss.join(', ') + '. Reload the page to try again.' : idx.floors.length ? '' : 'No floors yet.', miss.length); }
/* ---------- owner ---------- */
function showOwner() { $('own').hidden = !owner || !key; $('nF').value = idx.total || ''; $('pitch').value = idx.pitch; }
function toOwner() { owner = !owner; ready.then(setup); showOwner(); inside.refresh(); }
addEventListener('keydown', (e) => { if (e.altKey && e.shiftKey && e.code === 'KeyU') { e.preventDefault(); toOwner(); } });
let taps = []; [$('title'), $('gt')].forEach((t) => t.addEventListener('click', () => { const n = Date.now(); taps = taps.filter((x) => n - x < 2500).concat(n); if (taps.length >= 5) { taps = []; toOwner(); } }));
$('nF').onchange = () => { idx.total = Math.max(0, Math.min(200, +$('nF').value || 0)); drawTower(); look(tower); }; $('pitch').onchange = () => { const v = +$('pitch').value; if (v >= 2 && v <= 12) { idx.pitch = v; drawTower(); look(tower); } };
$('bmsF').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const d = JSON.parse(await f.text()); if (!d.floors || typeof d.floors !== 'object') throw new Error('this is not a readings file'); idx.bms = d; const m = Math.max(0, ...Object.keys(d.floors).map(Number)); if (m > idx.total) { idx.total = m; showOwner(); } drawTower(); look(tower); say('Readings added for ' + Object.keys(d.floors).length + ' floors. Press Save to keep them.'); } catch (x) { say(f.name + ': ' + x.message, true); } e.target.value = ''; };
$('files').onchange = async (e) => {
  for (const file of [...e.target.files]) {
    try {
      say('Reading ' + file.name + '…'); const m = file.name.match(/(?:floor|level|fl|f|l)[ _-]*0*(\d{1,3})(?!\d)/i) || file.name.match(/0*(\d{1,3})(?=(st|nd|rd|th)\b)/i); let n = m ? +m[1] : +prompt('Which floor is ' + file.name + '? (number)'); if (!Number.isInteger(n) || n < 1) throw new Error('no floor number'); if (idx.floors.some((q) => q.n === n) && !confirm('Floor ' + n + ' is already there. Replace it?')) continue;
      const full = new Uint8Array(await file.arrayBuffer()), g = await parse(full), s = await makeShell(g.scene), old = idx.floors.find((q) => q.n === n), f = { n, level: old ? old.level : +lev(n).toFixed(2), dx: old ? old.dx : 0, dz: old ? old.dz : 0, box: s.box, points: old ? old.points : [], file: hex(rnd(8)) + '.bin', shell: hex(rnd(8)) + '.bin' }; free(g.scene);
      if (old) { if (!live.get(n) || !live.get(n).full || live.get(n).sent) gone.push(old.file, old.shell); idx.floors.splice(idx.floors.indexOf(old), 1); } idx.floors.push(f); live.set(n, { shell: (await parse(s.glb)).scene, full, shellGlb: s.glb }); card(f, file.name); say('');
    } catch (x) { say(file.name + ': ' + x.message, true); await new Promise((r) => setTimeout(r, 2500)); }
  }
  e.target.value = ''; await whole(); drawTower(); look(tower);
};
function card(f, name) {
  const old = document.getElementById('c' + f.n); if (old) old.remove(); const c = document.createElement('div'); c.className = 'card'; c.id = 'c' + f.n; const w = (f.box[2] - f.box[0]).toFixed(1), d = (f.box[3] - f.box[1]).toFixed(1), o = idx.floors.find((q) => q !== f), t = document.createElement('b'), p = document.createElement('p'), g = document.createElement('div'); t.textContent = `Floor ${f.n} · ${name}`; p.textContent = `Slab ${w} × ${d} m.`;
  if (o && (Math.abs(o.box[2] - o.box[0] - w) > 0.5 || Math.abs(o.box[3] - o.box[1] - d) > 0.5)) { p.textContent += ` Not the same size as floor ${o.n}: check that the cores stand above each other, and move it if needed.`; p.className = 'bad'; }
  g.className = 'g'; [['level', 'Floor level (m)'], ['dx', 'Move left / right (m)'], ['dz', 'Move front / back (m)']].forEach(([k, l]) => { const L = document.createElement('label'), i = document.createElement('input'); i.type = 'number'; i.step = k === 'level' ? 0.01 : 0.05; i.value = f[k]; i.oninput = () => { if (Number.isFinite(i.valueAsNumber)) { f[k] = i.valueAsNumber; place(); list(); } }; L.append(l, i); g.append(L); }); c.append(t, p, g); $('cards').append(c);
}
async function pack() { const out = []; if (!idx.floors.length && !idx.bms) throw new Error('Add a floor or a readings file first.'); for (const f of idx.floors) { const s = live.get(f.n); if (!s || !s.full || s.sent) continue; say('Encrypting floor ' + f.n + '…'); out.push([f.file, await lock(s.full)], [f.shell, await lock(s.shellGlb)]); } const { fresh, ...k } = keyFile; if (fresh) out.push(['key.json', enc.encode(JSON.stringify(k))]); out.push(['index.bin', await lock(enc.encode(JSON.stringify(idx)))]); return out; }
function done(out) { idxRaw = out.find((q) => q[0] === 'index.bin')[1]; gone.length = 0; delete keyFile.fresh; live.forEach((s) => { s.sent = true; }); $('cards').replaceChildren(); }
$('save').onclick = async () => {
  const tok = $('tok').value.trim(); if (!tok) { say('Please enter the GitHub token first.', true); return; } $('save').disabled = $('dl').disabled = true;
  const api = async (p, body, method) => { const r = await fetch('https://api.github.com/repos/' + REPO + '/' + p, { method: method || (body ? 'POST' : 'GET'), cache: 'no-store', headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json' }, body: body && JSON.stringify(body) }); if (r.status === 404 && !body) return null; if (!r.ok) throw new Error(r.status === 401 ? 'GitHub does not accept this token.' : r.status === 403 || r.status === 404 ? 'This token may not write to the demo repository.' : r.status === 422 && method ? 'Somebody else saved at the same moment. Press Save again.' : 'GitHub answered ' + r.status + '.'); return r.json(); };
  try {
    const ref = await api('git/ref/heads/' + BRANCH); if (!ref) throw new Error('This token cannot see the demo repository.'); const head = ref.object.sha, now = await api(`contents/${DIR}/index.bin?ref=${head}`);
    const a = now && now.content ? now.content.replace(/\s/g, '') : null, b = idxRaw ? b64(idxRaw) : null; if (a !== b) throw new Error('The site has a newer list of floors than this page. Wait a few minutes, reload and add your floors again.');
    const out = await pack(), tree = []; let i = 0; for (const [n, u] of out) { say(`Sending file ${++i} of ${out.length}…`); tree.push({ path: DIR + '/' + n, mode: '100644', type: 'blob', sha: (await api('git/blobs', { content: b64(u), encoding: 'base64' })).sha }); }
    gone.forEach((n) => tree.push({ path: DIR + '/' + n, mode: '100644', type: 'blob', sha: null }));
    const base = await api('git/commits/' + head), T = await api('git/trees', { base_tree: base.tree.sha, tree }), C = await api('git/commits', { message: 'Update floors', tree: T.sha, parents: [head] }); await api('git/refs/heads/' + BRANCH, { sha: C.sha, force: false }, 'PATCH');
    done(out); $('tok').value = ''; say('Saved. Visitors see it in one or two minutes.');
  } catch (e) { say('Not saved. ' + e.message, true); } $('save').disabled = $('dl').disabled = false;
};
$('dl').onclick = async () => { try { const out = await pack(); for (const [n, u] of out) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u])); a.download = n; a.click(); await new Promise((r) => setTimeout(r, 400)); URL.revokeObjectURL(a.href); } say(`${out.length} files downloaded. Upload all of them to the folder ${DIR} of the repository.`); } catch (e) { say(e.message, true); } };
