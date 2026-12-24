// page.js: the leaf of her exercise book while it turns, and the hand that turns it.
// The leaf is a bent sheet of fixed length: every row of it, from the spine to the outer edge, is one curve given by the
// angle of the paper along it. A turn runs those angles through LEAF (edge curls up -> the whole leaf is carried over ->
// it falls and unrolls on the other side); rows further from her fingers run a little behind. While she holds it, the
// curve is bent so that the paper is exactly between her finger and thumb, wherever the arm really took them.
import * as THREE from 'three';
import { GRIPS, toon } from './rig.js';

const V3 = THREE.Vector3;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const DEG = Math.PI / 180;

// thumb pad against the side of the bent index finger, reaching down from above: the sheet stands between them, its edge up
GRIPS.page = { th: [0.43, 0.70, 0.61], op: 1.03, f: [[1.00, 0.60, 0.60], [1.12, 0.92, 0.55], [1.20, 1.00, 0.55], [1.24, 1.02, 0.55]] };
GRIPS.page_open = { th: [0.22, 0.42, 0.40], op: 0.95, f: [[0.80, 0.50, 0.42], [0.98, 0.84, 0.50], [1.08, 0.92, 0.52], [1.14, 0.96, 0.52]] };
// where the two pads touch the paper, in the frames of the last thumb and index bones (right hand; the left is its mirror)
const PAD = { Thumb: new V3(-0.0166, -0.0011, 0.0062), Index: new V3(-0.0170, -0.0011, 0.0067) };
export const PINCH = new V3(-0.0705, -0.0545, 0.0262); // the same spot in the hand's frame when GRIPS.page is closed

// smooth monotone curve through the points (t[i], v[i])
function curve(t, v) {
  const n = t.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((v[i + 1] - v[i]) / (t[i + 1] - t[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? 0 : i === n - 1 ? 0 : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return (x) => {
    if (x <= t[0]) return v[0]; if (x >= t[n - 1]) return v[n - 1];
    let i = 0; while (x > t[i + 1]) i++;
    const h = t[i + 1] - t[i], u = (x - t[i]) / h, u2 = u * u, u3 = u2 * u;
    return v[i] * (2 * u3 - 3 * u2 + 1) + h * m[i] * (u3 - 2 * u2 + u) + v[i + 1] * (3 * u2 - 2 * u3) + h * m[i + 1] * (u3 - u2);
  };
}
export { curve };

// stage of the turn -> the paper's angle at the spine, at the outer edge (0 = flat where it lay, 180 = flat on the other
// side), and how far out from the spine it still lies flat
const LEAF = [
  [0, 0, 0, 0.80],
  [1, 0, 70, 0.74],    // the edge stands up between her fingers
  [2, 8, 98, 0.36],
  [3, 32, 115, 0.04],
  [4, 64, 125, 0],     // she lets go about here
  [5, 118, 142, 0],
  [6, 168, 162, 0],    // the inner half is down, the air still under the edge
  [7, 180, 180, 0],
];
const at = LEAF.map((k) => k[0]), leafA = curve(at, LEAF.map((k) => k[1] * DEG)), leafB = curve(at, LEAF.map((k) => k[2] * DEG)), leafC = curve(at, LEAF.map((k) => k[3]));
export const LEAF_END = 7;
const LAG = 0.55; // how far the far end of the leaf runs behind, in stages
export const HOLD = { z: -0.086, in: 0.007 }; // where she takes it: along the outer edge towards her side, and how far in from the edge

// the drawn book in the room picture is not evenly lit (her shadow on one page, the lamp on the other): how bright the leaf
// is where it lies on her right page, on her left page, and up in the air. Measured against the picture for each light
const ROOM = {
  night: [[0.30, 0.32, 0.30], [0.89, 0.68, 0.45], [0.72, 0.68, 0.60]],
  dusk: [[0.65, 0.58, 0.46], [1.06, 0.79, 0.50], [0.88, 0.78, 0.62]],
  afternoon: [[1.31, 0.94, 0.67], [0.79, 0.70, 0.63], [1.00, 0.84, 0.68]],
  twilight: [[0.60, 0.49, 0.54], [0.63, 0.64, 0.54], [0.78, 0.70, 0.60]],
  day: [[1.07, 1.00, 0.87], [1.03, 0.95, 0.82], [1.05, 0.98, 0.85]],
};
const NX = 32, NZ = 12, SX = 16;

export class Leaf {
  constructor(rig, nb) {
    this.rig = rig; this.nb = nb; this.L = nb.w / 2; this.D = nb.d;
    this.turn = null; // {dir, k, hold}: which way, stage 0..LEAF_END + LAG, how far the paper is hers (0..1)
    this.group = new THREE.Group(); this.group.position.set(nb.x, nb.top, nb.z); this.group.rotation.y = nb.rotY; this.group.visible = false; rig.scene.add(this.group);
    const n = (NX + 1) * (NZ + 1), idx = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    // front: her right page (what is written on it). back: what is seen of the leaf once it lies on the left
    const face = (back) => {
      const g = new THREE.BufferGeometry(), uv = [];
      for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) uv.push(back ? 1 - i / NX : i / NX, 1 - j / NZ);
      g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const col = new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3); g.setAttribute('color', col); g.setIndex(idx);
      const cv = document.createElement('canvas'); cv.width = 768; cv.height = Math.round(768 * this.D / this.L);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const o = { map: tex, side: back ? THREE.BackSide : THREE.FrontSide, vertexColors: true };
      const mesh = new THREE.Mesh(g, toon(0xffffff, o)); mesh.frustumCulled = false; this.group.add(mesh);
      return { mesh, col, cv, tex, room: mesh.material, flat: new THREE.MeshBasicMaterial(o) };
    };
    this.front = face(false); this.back = face(true);
    this.light = 'night'; // the room's light (ROOM)
    this.lit = false; // the hand cam's book is drawn already lit: there the leaf only darkens and brightens as it tilts
    // its shadow on the pages under it
    const sc = document.createElement('canvas'); sc.width = 64; sc.height = 4; const sx = sc.getContext('2d'), sg = sx.createLinearGradient(0, 0, 64, 0);
    sg.addColorStop(0, 'rgba(18,12,8,0.75)'); sg.addColorStop(0.55, 'rgba(18,12,8,0.5)'); sg.addColorStop(1, 'rgba(18,12,8,0)'); sx.fillStyle = sg; sx.fillRect(0, 0, 64, 4);
    const g = new THREE.BufferGeometry(); this.shPos = new THREE.BufferAttribute(new Float32Array((NZ + 1) * (SX + 1) * 3), 3); const suv = [], si = [];
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= SX; i++) { suv.push(Math.pow(i / SX, 1.5), 0.5); if (j < NZ && i < SX) { const a = j * (SX + 1) + i, c = a + SX + 1; si.push(a, a + 1, c, a + 1, c + 1, c); } }
    g.setAttribute('position', this.shPos); g.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2)); g.setIndex(si);
    this.shade = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.shade.frustumCulled = false; this.shade.renderOrder = 1; this.group.add(this.shade);
    this.blank();
  }

  // ---- what is on it. Both canvases read upright: x from her left to her right, y from the far edge to her side ----
  blank() {
    for (const f of [this.front, this.back]) {
      const c = f.cv.getContext('2d'), w = f.cv.width, h = f.cv.height; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
      c.fillStyle = '#f3eee4'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(120,140,170,0.35)'; c.lineWidth = 2;
      const gap = 0.0078 / this.D * h; for (let y = gap * 4; y < h - gap; y += gap) { c.beginPath(); c.moveTo(w * 0.05, y); c.lineTo(w * 0.95, y); c.stroke(); }
      f.tex.needsUpdate = true;
    }
  }
  // her ink goes over with the leaf; from behind it shows through a little, mirrored
  takeInk(ink) {
    this.blank();
    const w = this.front.cv.width, h = this.front.cv.height, a = document.createElement('canvas'); a.width = w; a.height = h;
    ink.stampOnto(a.getContext('2d'), w, h, this.L, this.D); // (laid out from the outer edge and her side: half a turn)
    const f = this.front.cv.getContext('2d'), b = this.back.cv.getContext('2d');
    f.setTransform(-1, 0, 0, -1, w, h); f.drawImage(a, 0, 0);
    b.globalAlpha = 0.09; b.setTransform(1, 0, 0, -1, 0, h); b.drawImage(a, 0, 0);
    this.front.tex.needsUpdate = this.back.tex.needsUpdate = true;
  }
  // the two halves of whole-book pictures (the hand cam's): the right half of one, the left half of the other
  takeBook(right, left) {
    for (const [f, src, x] of [[this.front, right, 0.5], [this.back, left, 0]]) {
      const w = src.width / 2, h = src.height; if (f.cv.width !== w || f.cv.height !== h) { f.cv.width = w; f.cv.height = h; f.tex.dispose(); }
      const c = f.cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.drawImage(src, src.width * x, 0, w, h, 0, 0, w, h); f.tex.needsUpdate = true;
    }
  }

  // ---- the curve ----
  // angle of the paper at s (0 spine .. 1 edge) at stage k, with the bend (da, db) her fingers add
  _angle(s, a, b, c, da, db) { const g = clamp((s - c) / (1 - c)); return clamp(a + (b - a) * Math.pow(g, 1.12) + da * (1 - s) + db * s, 0, Math.PI); }
  _end(k, s1, da = 0, db = 0) { // [out from the spine on the side it came from, up] of the point s1 along the row she holds
    const a = leafA(k), b = leafB(k), c = leafC(k), N = 24, ds = s1 / N; let x = 0, y = 0;
    for (let i = 0; i < N; i++) { const q = this._angle((i + 0.5) * ds, a, b, c, da, db); x += Math.cos(q); y += Math.sin(q); }
    return [x * ds * this.L, y * ds * this.L];
  }
  // where her fingers belong at stage k: book frame (x her left, z the far edge), and the paper's angle there
  holdAt(k, dir) {
    const s = 1 - HOLD.in / this.L, [x, y] = this._end(k, s);
    return { x: -dir * x, y: y + 0.0006, z: HOLD.z, angle: this._angle(s, leafA(k), leafB(k), leafC(k), 0, 0) };
  }
  // the paper between finger and thumb as the bones stand now, in the book's frame
  pads(side, out = new V3()) {
    const r = this.rig, m = side === 'L' ? -1 : 1, pre = side === 'L' ? 'left' : 'right';
    const p = (n) => { const b = r.nb(pre + n + 'Distal'); b.updateWorldMatrix(true, false); const q = PAD[n]; return b.localToWorld(new V3(q.x * m, q.y, q.z)); };
    const T = p('Thumb'), I = p('Index'); this.gap = T.distanceTo(I);
    out.copy(T).add(I).multiplyScalar(0.5); return this.group.worldToLocal(out);
  }
  // the pages it lies on: the spine sinks, the paper bows a little (the same shape as the hand cam's book)
  _bed(x) { const u = 0.5 - x / (2 * this.L); return 0.0006 - 0.0035 * Math.exp(-Math.pow((u - 0.5) / 0.05, 2)) + 0.0012 * Math.sin(Math.PI * clamp((u * 2) % 1)); }

  // after the rig has put the bones where they go this frame
  follow() {
    const T = this.turn; this.group.visible = !!T && T.k > 0.001; if (!this.group.visible) return;
    const { dir, k, hold } = T, L = this.L, D = this.D; this.group.updateMatrixWorld(true);
    let da = 0, db = 0;
    if (hold > 0) {
      const s1 = 1 - HOLD.in / L, m = this.pads(dir > 0 ? 'R' : 'L'), e0 = this._end(k, s1);
      const gx = e0[0] + (-dir * m.x - e0[0]) * hold, gy = e0[1] + (Math.max(0, m.y - 0.0006) - e0[1]) * hold;
      for (let it = 0; it < 8; it++) {
        const e = this._end(k, s1, da, db), rx = gx - e[0], ry = gy - e[1]; if (rx * rx + ry * ry < 1e-10) break;
        const h = 1e-3, p = this._end(k, s1, da + h, db), q = this._end(k, s1, da, db + h);
        const j = [(p[0] - e[0]) / h, (q[0] - e[0]) / h, (p[1] - e[1]) / h, (q[1] - e[1]) / h], lm = 2e-6;
        const A = j[0] * j[0] + j[2] * j[2] + lm, B = j[0] * j[1] + j[2] * j[3], C = j[1] * j[1] + j[3] * j[3] + lm, u = j[0] * rx + j[2] * ry, v = j[1] * rx + j[3] * ry, det = A * C - B * B;
        da = clamp(da + clamp((C * u - B * v) / det, -0.4, 0.4), -1.2, 1.2); db = clamp(db + clamp((A * v - B * u) / det, -0.4, 0.4), -1.2, 1.2);
      }
      this.miss = Math.hypot(gx - this._end(k, s1, da, db)[0], gy - this._end(k, s1, da, db)[1]);
    }
    const P = this.pos, N = this.nor, H = [], ds = 1 / NX, sp = this.shPos;
    for (let j = 0; j <= NZ; j++) {
      const z = D / 2 - j / NZ * D, far = clamp((z - HOLD.z) / (D / 2 - HOLD.z)), kk = clamp(k - LAG * Math.pow(far, 1.2) * clamp(k), 0, LEAF_END);
      const a = leafA(kk), b = leafB(kk), c = leafC(kk), mine = 1 - far * 0.8; let x = 0, y = 0, out = 0, last = 0;
      for (let i = 0; i <= NX; i++) {
        const v = j * (NX + 1) + i;
        if (i) { const q = this._angle((i - 0.5) * ds, a, b, c, da * mine, db * mine); x += Math.cos(q) * ds * L; y += Math.sin(q) * ds * L; }
        const lx = -dir * x; P.setXYZ(v, lx, y + this._bed(clamp(lx, -L, L)), z); H[v] = y;
        if (x > out) out = x; last = Math.min(last, x);
      }
      // the shadow: from the spine to just past whatever hangs over that page (the lamp stands at her left, far side)
      const right = (dir > 0 ? out : -last) + 0.012 + 0.10 * Math.max(...H.slice(-NX));
      for (let i = 0; i <= SX; i++) { const x = -Math.min(right, L) * Math.pow(i / SX, 1.5); sp.setXYZ(j * (SX + 1) + i, x, this._bed(x) - 0.0002, z); }
    }
    this.front.mesh.geometry.computeVertexNormals(); P.needsUpdate = N.needsUpdate = sp.needsUpdate = true;
    const up = clamp(Math.max(...H) / 0.05); this.shade.visible = up > 0.02; this.shade.material.opacity = 0.42 * up;
    const room = ROOM[this.light];
    for (const [f, sgn] of [[this.front, 1], [this.back, -1]]) {
      f.mesh.material = this.lit ? f.flat : f.room;
      const C = f.col;
      for (let i = 0; i < P.count; i++) {
        if (this.lit) { // light from the lamp: far, her left, above
          const d = (N.getX(i) * 0.42 + N.getY(i) * 0.78 + N.getZ(i) * 0.46) * sgn / 0.78, s = clamp(1 + (d - 1) * 0.5, 0.42, 1.12);
          C.setXYZ(i, s, s * (0.985 + 0.015 * Math.min(1, s)), s * (0.95 + 0.05 * Math.min(1, s)));
        } else {
          const e = 1 - Math.pow(1 - clamp(H[i] / 0.07), 2), r = clamp(0.5 - P.getX(i) / (0.6 * L)), of = (c) => { const p = room[1][c] + (room[0][c] - room[1][c]) * r; return p + (room[2][c] - p) * e; };
          C.setXYZ(i, of(0), of(1), of(2));
        }
      }
      C.needsUpdate = true;
    }
  }
}
