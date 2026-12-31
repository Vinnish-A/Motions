// Renders site/room.js from the live-room camera, one light at a time, into linear float buffers.
// bake.py mixes those buffers into every picture the live room uses, so all of them are the same room.
import * as THREE from 'three';
import { buildRoom } from '/site/room.js';
import { addDesk, cfg } from '/site/scene.js';

const V = (...a) => new THREE.Vector3(...a);
const W = 1920, H = 1080;
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setSize(8, 8, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0);
const room = buildRoom(cfg.desk); scene.add(room);
const book = addDesk(scene);
await new Promise((r) => THREE.DefaultLoadingManager.onLoad = r);
const find = (n) => scene.getObjectByName(n);
find('cocoa_steam_wisps').visible = false;

// matte materials: the picture sits behind a toon-shaded girl
const glass = find('window_glass'), screen = find('monitor_glass');
const seen = new Map(), basics = [];
scene.traverse((o) => {
  if (!o.isMesh) return;
  const conv = (m) => {
    if (seen.has(m)) return seen.get(m);
    let n = m;
    if (m.isMeshStandardMaterial) n = new THREE.MeshLambertMaterial({ color: m.color, map: m.map, vertexColors: m.vertexColors, side: m.side });
    else basics.push({ m, c: m.color.clone() });
    n.shadowSide = THREE.DoubleSide; seen.set(m, n); return n;
  };
  o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  o.castShadow = o.receiveShadow = !o.material.transparent;
});
const bulb = basics.find((b) => b.m.color.getHex() === 0xffe6ba);
glass.material = new THREE.MeshBasicMaterial({ color: 0 }); glass.castShadow = false;
screen.material = new THREE.MeshBasicMaterial({ color: 0x000000 });

// the view out of the window (night city from room.js; the same skyline by day and at dusk)
const roofs = [];   // the night view's buildings; sunset and twilight fade into it, so they stand on the same ones
function sky(kind) {
  const same = (kind === 'sunset' || kind === 'twilight') && roofs.slice();
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1100; const c = cv.getContext('2d');
  let s = 77; const R = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const g = c.createLinearGradient(0, 0, 0, 1100);
  const P = { night: ['#0c121f', '#18243a', '#2b3850'], dusk: ['#5a6884', '#8c94a8', '#b9a9a6'], sunset: ['#66789c', '#c3a0b4', '#ffa866'], twilight: ['#2f3a63', '#7a6399', '#e08c9c'], day: ['#97a9bd', '#b7c4d1', '#cfd6da'] }[kind];
  P.forEach((col, i) => g.addColorStop(i * 0.42, col)); c.fillStyle = g; c.fillRect(0, 0, 1024, 1100);
  // rain clouds breaking up over the sunset: grey-violet on top, burning underneath, a bright gap over the roofs
  if (kind === 'sunset') {
    const q = c.createRadialGradient(330, 560, 0, 330, 560, 620);
    q.addColorStop(0, 'rgba(255,236,176,.95)'); q.addColorStop(0.16, 'rgba(255,190,110,.75)'); q.addColorStop(0.5, 'rgba(255,140,110,.3)'); q.addColorStop(1, 'rgba(255,140,110,0)');
    c.fillStyle = q; c.fillRect(0, 0, 1024, 1100);
    c.filter = 'blur(7px)';
    for (let i = 0; i < 70; i++) {
      const y = 30 + R() * 500, x = R() * 1100 - 40, w = 90 + R() * 230, h = (8 + R() * 24) * (1.25 - y / 700), low = y / 530;
      c.fillStyle = `rgba(${Math.round(255)},${Math.round(150 + 40 * low)},${Math.round(150 - 50 * low)},${0.2 + 0.3 * low})`; c.beginPath(); c.ellipse(x, y + h * 0.7, w, h * 0.8, 0.03, 0, 7); c.fill();
      c.fillStyle = `rgba(${Math.round(104 + 60 * low)},${Math.round(112 - 4 * low)},${Math.round(150 - 14 * low)},${0.42 - 0.12 * low})`; c.beginPath(); c.ellipse(x, y, w, h, 0.03, 0, 7); c.fill();
    }
    c.filter = 'none';
  } else if (kind === 'twilight') {   // the sun is down: pink low over the roofs, violet cloud, blue above
    c.filter = 'blur(9px)';
    for (let i = 0; i < 60; i++) {
      const y = 20 + R() * 520, low = y / 540; c.beginPath(); c.ellipse(R() * 1100 - 40, y, 100 + R() * 240, (10 + R() * 26) * (1.25 - low * 0.7), 0.03, 0, 7);
      c.fillStyle = i % 3 ? `rgba(${Math.round(52 + 70 * low)},${Math.round(54 + 22 * low)},${Math.round(98 + 26 * low)},.4)` : `rgba(236,${Math.round(120 + 30 * low)},${Math.round(160 - 10 * low)},${0.08 + 0.26 * low})`; c.fill();
    }
    c.filter = 'none';
  } else
  // low rain cloud
  for (let i = 0; i < 90; i++) { const x = R() * 1024, y = R() * 620, r = 60 + R() * 170, a = kind === 'night' ? 0.05 : 0.07; const q = c.createRadialGradient(x, y, 0, x, y, r); const col = kind === 'night' ? '52,66,92' : R() > 0.5 ? '232,238,244' : '110,124,144'; q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); c.fillStyle = q; c.fillRect(x - r, y - r * 0.6, r * 2, r * 1.2); }
  const layer = (y0, dy, wmin, wmax, col, lit) => {
    for (let x = -20; x < 1024;) {
      const b = same && same.shift(), w = b ? b.w : wmin + R() * (wmax - wmin), y = b ? b.y : y0 - R() * dy, top = b ? b.top : R() > 0.6; c.fillStyle = col; c.fillRect(x, y, w, 1100 - y);
      if (top) c.fillRect(x + w * 0.3, y - 14, w * 0.25, 16);
      for (let wy = y + 16; wy < 1090; wy += 22) for (let wx = x + 9; wx < x + w - 12; wx += 18) {
        if (R() < lit) { c.fillStyle = ['rgba(255,206,140,.62)', 'rgba(255,226,178,.5)', 'rgba(170,200,255,.4)'][Math.floor(R() * 3)]; c.fillRect(wx, wy, 8, 11); }
        else if (kind === 'sunset') { c.fillStyle = R() < 0.03 ? 'rgba(255,178,98,.85)' : 'rgba(44,32,62,.3)'; c.fillRect(wx, wy, 8, 11); }
        else if (kind !== 'night') { c.fillStyle = 'rgba(60,72,90,.22)'; c.fillRect(wx, wy, 8, 11); }
      }
      const gap = b ? b.gap : R() * 10; if (kind === 'night') roofs.push({ w, y, top, gap }); x += w + gap;
    }
  };
  const C = { night: ['#1a2436', '#111827', '#0a0f1a'], dusk: ['#7d8496', '#5f677b', '#434a5c'], sunset: ['#93708e', '#64506f', '#40344f'], twilight: ['#5a4a74', '#3b3358', '#241f3b'], day: ['#a3afbb', '#8795a4', '#6d7b8b'] }[kind];
  const lit = { night: [0.05, 0.1, 0.13], dusk: [0.04, 0.09, 0.14], sunset: [0, 0.008, 0.02], twilight: [0.03, 0.06, 0.09], day: [0, 0, 0.01] }[kind];
  layer(700, 190, 60, 130, C[0], lit[0]); layer(800, 170, 80, 170, C[1], lit[1]); layer(950, 130, 110, 230, C[2], lit[2]);
  // drops on the glass
  for (let i = 0; i < 260; i++) { const x = R() * 1024, y = R() * 1100, r = 0.8 + R() * 2.6; c.fillStyle = `rgba(214,228,246,${0.05 + R() * 0.13})`; c.beginPath(); c.ellipse(x, y, r, r * 1.35, 0, 0, 7); c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const skies = { night: sky('night'), dusk: sky('dusk'), sunset: sky('sunset'), twilight: sky('twilight'), day: sky('day') };

const stream = new THREE.PerspectiveCamera(30, 16 / 9, 0.03, 30);
stream.position.set(...cfg.camera.pos); stream.lookAt(...cfg.camera.look); stream.updateMatrixWorld();

// lights
const dir = new THREE.DirectionalLight(0xffffff, 1), spot = new THREE.SpotLight(0xffffff, 1, 0, 1.4, 0.35, 2);
for (const l of [dir, spot]) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.006; scene.add(l, l.target); }
Object.assign(dir.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 0.1, far: 9 });
spot.shadow.camera.near = 0.02; spot.shadow.camera.far = 6; spot.shadow.bias = -0.002;
const halton = (i, b) => { let f = 1, r = 0; i++; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const shade = find('lamp_shade'), head = find('monitor_head');
scene.updateMatrixWorld(true);
const lampPos = shade.localToWorld(V(0, -0.03, 0)), lampAxis = V(0, -1, 0).applyQuaternion(shade.getWorldQuaternion(new THREE.Quaternion()));
const LIGHTS = {
  // soft light from everywhere the room is open to (above and in front): this is where the contact shadows come from
  amb: (a, b, c) => { const y = -0.15 + 1.15 * a, ph = b * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - y * y)); const d = V(Math.cos(ph) * r, y, Math.sin(ph) * r); if (d.z < -0.2) d.z *= -1; dir.target.position.set(0, 1, -0.3); dir.position.copy(dir.target.position).addScaledVector(d.normalize(), 4.5); dir.intensity = 1; return dir; },
  front: (a, b) => { dir.target.position.set(0, 1.1, -0.5); dir.position.set(0.35 + (a - 0.5) * 1.6, 2.7 + (b - 0.5) * 0.8, 2.6); dir.intensity = 1; return dir; },
  lamp: (a, b, c) => { spot.position.copy(lampPos).add(V((a - 0.5) * 0.03, (b - 0.5) * 0.03, (c - 0.5) * 0.03)); spot.target.position.copy(spot.position).add(lampAxis); spot.angle = 1.45; spot.penumbra = 0.3; spot.intensity = 1; return spot; },
  // the lamp's pool on the desk throws light back up at the wall
  bounce: (a, b) => { spot.position.set(0.3 + (a - 0.5) * 0.5, 1.12, 0.02 + (b - 0.5) * 0.3); spot.target.position.copy(spot.position).add(V(0, 0.75, -0.66)); spot.angle = 1.5; spot.penumbra = 1; spot.intensity = 1; return spot; },
  mon: (a, b) => { spot.position.copy(head.localToWorld(V((a - 0.5) * 0.36, (b - 0.5) * 0.21, 0.02))); spot.target.position.copy(head.localToWorld(V((a - 0.5) * 0.36, (b - 0.5) * 0.21, 1))); spot.angle = 1.5; spot.penumbra = 0.6; spot.intensity = 1; return spot; },
  // cold spill behind the monitor, on the wall
  spill: (a, b) => { spot.position.set(0.86 + (a - 0.5) * 0.3, 1.3 + (b - 0.5) * 0.22, -0.55); spot.target.position.copy(spot.position).add(V(0.05, 0.05, -1)); spot.angle = 1.4; spot.penumbra = 1; spot.intensity = 1; return spot; },
  win: (a, b) => { spot.position.set(-0.98 + (a - 0.5) * 0.7, 1.54 + (b - 0.5) * 0.76, -1.34); spot.target.position.copy(spot.position).add(V(0.22, -0.2, 1)); spot.angle = 1.5; spot.penumbra = 0.5; spot.intensity = 1; return spot; },
};

// the setting sun: low, straight in through the window, only where it can really reach
LIGHTS.sun = (a, b) => {
  dir.target.position.set(-0.45, 0.8, 0.1);
  dir.position.copy(dir.target.position).add(V(-0.5 + (a - 0.5) * 0.09, 0.62 + (b - 0.5) * 0.07, -1.45).normalize().multiplyScalar(4)); dir.intensity = 1; return dir;
};
// The wall behind the window is solid, so for the sun it steps aside and a sash the shape of the window casts instead.
// patch: the same light thrown back on the wall behind her, another sash.
const sash = new THREE.Group(); scene.add(sash);
function panes(w, h, bar) {
  const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }); m.shadowSide = THREE.DoubleSide;
  sash.clear();
  const add = (x, y, a, b) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(a, b), m); o.position.set(x, y, 0); o.castShadow = true; sash.add(o); };
  for (const k of [-1, 1]) { add(k * (w / 2 + 3), 0, 6, 12); add(0, k * (h / 2 + 3), 12, 6); }
  add(0, 0, bar, h); add(0, h * 0.18, w, bar);
}
const behind = [], casters = [];
{ const keep = [find('study_lamp'), find('study_chair_group')]; scene.traverse((o) => { if (o.isMesh && o.castShadow) { let q = o; while (q && !keep.includes(q)) q = q.parent; casters.push([o, !!q]); } }); }
{ const q = new THREE.Box3(); scene.traverse((o) => { if (o.isMesh && o.castShadow && q.setFromObject(o).max.z < -1.24 && o.name !== 'window_curtain_cloth') behind.push(o); }); }
function sashFor(comp) {
  for (const [o, near] of casters) o.castShadow = comp !== 'patch' || near;
  if (comp === 'sun') for (const o of behind) o.castShadow = false;
  sash.visible = comp === 'sun' || comp === 'patch';
  if (comp === 'sun') { panes(0.79, 0.856, 0.028); sash.position.set(-0.98, 1.532, -1.335); sash.rotation.set(0, 0, 0); }
  if (comp === 'patch') { panes(0.66, 0.66, 0.035); sash.position.set(0.2, 1.63, -1.35).add(V(-0.95, 0.2, 1).normalize()); sash.lookAt(0.2, 1.63, -1.35); }
  sash.updateMatrixWorld(true);
}
LIGHTS.patch = (a, b) => {
  dir.target.position.set(0.2, 1.63, -1.35);
  dir.position.copy(dir.target.position).add(V(-0.95 + (a - 0.5) * 0.05, 0.2 + (b - 0.5) * 0.05, 1).normalize().multiplyScalar(4)); dir.intensity = 1; return dir;
};

const winFig = find('window_figure'), peek = find('curtain_hidden_face_rig'), chair = find('study_chair_group');
function setup(v = {}) {
  room.userData.setCurtainHorror('none', 0); chair.visible = true;
  room.userData.resetChairOffset(); room.userData.setDoor(0);
  if (v.curtain === 'open') { room.userData.setCurtainHorror('slit_peek', 1.15); peek.children.forEach((o, i) => { o.visible = i === 0; }); }
  if (v.curtain === 'press') room.userData.setCurtainHorror('cloth_press', 1.25);
  winFig.visible = false;
  if (v.chair === false) chair.visible = false;
  if (v.yaw != null) { const y = v.yaw, z = -0.13; room.userData.setChairOffset(-z * Math.sin(y), 0, z * (1 - Math.cos(y)) - (v.back || 0), y); }
  scene.updateMatrixWorld(true);
}
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); };
function shoot(cam, crop, jx, jy, rt, buf) {
  const [x, y, w, h] = crop; cam.setViewOffset(W, H, x + jx, y + jy, w, h); cam.updateProjectionMatrix();
  renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf);
}
window.bake = ({ comp, setup: v, crop = [0, 0, W, H], n = 48 }) => {
  setup(v); dir.visible = spot.visible = false; sashFor(comp); glass.material.map = null; glass.material.color.set(0); glass.material.needsUpdate = true;
  for (const b of basics) b.m.color.set(0);
  const [, , w, h] = crop, C = stream;
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, colorSpace: THREE.LinearSRGBColorSpace }), buf = new Float32Array(w * h * 4), acc = new Float32Array(w * h * 3);
  const em = /^sky:/.test(comp) ? comp.slice(4) : null;
  if (em) { glass.material.map = skies[em]; glass.material.color.set(0xffffff); glass.material.needsUpdate = true; }
  if (comp === 'bulb') bulb.m.color.set(0xffffff);
  const N = em || comp === 'bulb' ? 16 : n;
  for (let i = 0; i < N; i++) {
    const a = halton(i, 2), b = halton(i, 3), c = halton(i, 5);
    if (LIGHTS[comp]) { const l = LIGHTS[comp](a, b, c); l.visible = true; l.updateMatrixWorld(); l.target.updateMatrixWorld(); }
    shoot(C, crop, halton(i, 7) - 0.5, halton(i, 11) - 0.5, rt, buf);
    for (let p = 0, q = 0; q < acc.length; p += 4, q += 3) { acc[q] += buf[p]; acc[q + 1] += buf[p + 1]; acc[q + 2] += buf[p + 2]; }
  }
  for (let q = 0; q < acc.length; q++) acc[q] /= N;
  rt.dispose(); return b64(new Uint8Array(acc.buffer));
};

// where everything sits in the picture (px at 1920x1080)
window.measure = () => {
  setup({}); stream.clearViewOffset(); stream.updateProjectionMatrix();
  const px = (p) => { const v = p.clone().project(stream); return [+((v.x + 1) / 2 * W).toFixed(1), +((1 - v.y) / 2 * H).toFixed(1)]; };
  const pts = (o) => { const out = [], p = V(); o.traverse((m) => { if (m.isMesh) { const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) out.push(px(p.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld))); } }); return out; };
  const hull = (P) => { P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const half = (Q) => { const r = []; for (const p of Q) { while (r.length > 1 && cr(r[r.length - 2], r[r.length - 1], p) <= 0.5) r.pop(); r.push(p); } r.pop(); return r; }; return [...half(P), ...half(P.reverse())]; };
  const box = (P) => [Math.min(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), Math.max(...P.map((p) => p[0])), Math.max(...P.map((p) => p[1]))];
  const quad = (o) => { const g = o.geometry.parameters, w = g.width / 2, h = g.height / 2; return [[-w, h], [w, h], [w, -h], [-w, -h]].map(([x, y]) => px(o.localToWorld(V(x, y, 0)))); };
  const pane = (x0, x1, y0, y1) => [[x0, y1], [x1, y1], [x1, y0], [x0, y0]].map(([x, y]) => px(V(x, y, -1.352)));
  const at = (g) => hull(pts(g)), lamp = find('study_lamp'), d = cfg.desk, nb = cfg.notebook;
  const lampArm = lamp.children.filter((o) => o !== shade).flatMap((o) => pts(o)), mon = find('secondary_monitor');
  const books = []; room.traverse((o) => { if (o.name === 'desk_book') books.push(...pts(o)); });
  const page = (s, t) => px(V(nb.x + Math.cos(nb.rotY) * s + Math.sin(nb.rotY) * t, nb.top, nb.z - Math.sin(nb.rotY) * s + Math.cos(nb.rotY) * t));
  return {
    size: [W, H], desk_far_edge_y: px(V(0, d.top, d.front - d.depth))[1],
    window: { panes_poly: [pane(-1.376, -0.994, 1.691, 1.96), pane(-0.966, -0.584, 1.691, 1.96), pane(-1.376, -0.994, 1.104, 1.669), pane(-0.966, -0.584, 1.104, 1.669)], sill: at(room.children.find((o) => o.isMesh && Math.abs(o.position.y - 1.06) < 1e-6 && Math.abs(o.position.z + 1.325) < 1e-6)) },
    curtain: box(pts(find('window_curtain_cloth'))), plant: box(pts(find('sill_plant'))),
    chair_back: box(pts(chair).filter((p) => p[1] < 900)), notebook: [page(-nb.w / 2, -nb.d / 2), page(nb.w / 2, -nb.d / 2), page(nb.w / 2, nb.d / 2), page(-nb.w / 2, nb.d / 2)],
    monitor_glass: quad(screen), monitor: box(pts(mon)), monitor_glow: [px(head.localToWorld(V(-0.1995, 0.121, 0))), px(head.localToWorld(V(0.1995, 0.121, 0)))],
    lamp_bulb: px(lampPos), lamp_shade: box(pts(shade)),
    occluders: { chair: hull(pts(chair).filter((p) => p[1] < 900)), shade: at(shade), lamp: hull(lampArm), monitor: at(head), stand: hull(mon.children.filter((o) => o !== head).flatMap((o) => pts(o))), books: hull(books),
      side_desk: [px(V(0.72, d.top, -0.45)), px(V(1.2, d.top, -0.45)), [1920, 1080], px(V(0.72, d.top, 0.03))] },
  };
};
// is any curtain vertex inside the sill, the frame or the wall?
window.curtainClear = () => {
  const mesh = find('window_curtain_cloth'), out = {}, p = V();
  for (const [mode, k] of [['none', 0], ['slit_peek', 1.35], ['cloth_press', 1.35], ['both', 1.35]]) {
    room.userData.setCurtainHorror(mode, k); room.updateMatrixWorld(true);
    const a = mesh.geometry.attributes.position; let y = 9, z0 = 9, z1 = -9;
    for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(mesh.matrixWorld); y = Math.min(y, p.y); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const parts = mode === 'none' || mode === 'cloth_press' ? null : peek.children.map((o) => { const b = new THREE.Box3().setFromObject(o); return [b.min.y, b.min.z, b.max.z].map((v) => +v.toFixed(4)); });
    out[mode] = { hem: +y.toFixed(4), back: +z0.toFixed(4), front: +z1.toFixed(4), parts };
  }
  setup({}); return out;
};
window.READY = true;

// Standalone pass. Use a dedicated bake page because this replaces materials.
window.bakeDeath = async () => {
  setup({});stream.clearViewOffset();stream.updateProjectionMatrix();
  const {decay}=await import('./decay.js');
  return decay({scene,room,book,stream,W,H});
};
