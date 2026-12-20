// Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE.
// Build the flotation scene with Patent2GLB and export one GLB: nodes named by tag (DEMO-FC-01, DEMO-FC-01/rotor ...), one clip "RotorTurn".
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.argv[2], NM = path.join(ROOT, 'node_modules') + '/';
const ctx = { console, Blob, TextEncoder, TextDecoder, Uint8Array, ArrayBuffer, DataView, Float32Array, Uint16Array, Uint32Array, Math, JSON, Promise,
  FileReader: class { readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend && this.onloadend(); }); } } };
ctx.globalThis = ctx; ctx.self = ctx; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['three/build/three.min.js', 'three/examples/js/exporters/GLTFExporter.js']) vm.runInContext(fs.readFileSync(NM + f, 'utf8'), ctx);
vm.runInContext('THREE.ColorManagement.legacyMode=false', ctx); vm.runInContext(fs.readFileSync(ROOT + '/src/model.js', 'utf8'), ctx);
ctx.__data = JSON.parse(fs.readFileSync(ROOT + '/examples/flotation-twin.json', 'utf8'));
vm.runInContext(`
const r = P2G.build(THREE, __data), names = [];
r.root.traverse((o) => { const u = o.userData || {}; if (u.id && u.type) { o.name = u.id; names.push(u.id);
  o.traverse((c) => { if (c !== o && c.userData && c.userData.role) { c.name = u.id + '/' + c.userData.role; names.push(c.name); } }); } });
const run = r.clips.find((c) => c.name === 'FlueGas'); if (run) run.name = 'RotorTurn';
__r = { root: r.root, clips: r.clips.filter((c) => c.name === 'RotorTurn'), names };`, ctx);
console.log(ctx.__r.names.join('\n'));
vm.runInContext(`new THREE.GLTFExporter().parse(__r.root, (b) => __done(b), (e) => __err(e), { binary: true, animations: __r.clips })`,
  Object.assign(ctx, { __done: (b) => { fs.writeFileSync(process.argv[3], Buffer.from(b)); console.log('wrote', process.argv[3], (b.byteLength / 1e6).toFixed(2), 'MB'); }, __err: (e) => { console.error(e); process.exit(1); } }));
