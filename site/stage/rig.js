// rig.js: the 3D girl. Model loading, pose application (IK arms, gaze, eyes, fingers),
// blink, breathing, micro-motion, the pen / mug props and contact events.
// Higher-level behaviour (what she does) lives in actions.js; stage.js owns the camera and page.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, VRMSpringBoneCollider, VRMSpringBoneColliderShapeCapsule } from '@pixiv/three-vrm';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion;
const LN2x2 = 1.3862944;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const TAU = Math.PI * 2;

// ---------- seeded randomness ----------
export function makeRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  const r = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p) => r() < p;
  r.sign = () => (r() < 0.5 ? -1 : 1);
  // log-normal-ish interval: mostly near m, sometimes much longer
  r.interval = (a, b) => a + (b - a) * Math.pow(r(), 1.6);
  return r;
}

// ---------- critically damped springs (exact, any dt) ----------
export class S1 {
  constructor(x = 0) { this.x = x; this.v = 0; }
  to(g, hl, dt) {
    if (!(hl > 1e-4)) { this.x = g; this.v = 0; return this.x; }
    const y = LN2x2 / hl, j0 = this.x - g, j1 = this.v + j0 * y, e = Math.exp(-y * dt);
    this.x = e * (j0 + j1 * dt) + g; this.v = e * (this.v - j1 * y * dt); return this.x;
  }
  snap(g) { this.x = g; this.v = 0; }
}
export class S3 {
  constructor(v) { this.x = v ? v.clone() : new V3(); this.v = new V3(); }
  to(g, hl, dt) {
    if (!(hl > 1e-4)) { this.x.copy(g); this.v.set(0, 0, 0); return this.x; }
    const y = LN2x2 / hl, e = Math.exp(-y * dt);
    for (const k of ['x', 'y', 'z']) {
      const j0 = this.x[k] - g[k], j1 = this.v[k] + j0 * y;
      this.x[k] = e * (j0 + j1 * dt) + g[k]; this.v[k] = e * (this.v[k] - j1 * y * dt);
    }
    return this.x;
  }
  snap(g) { this.x.copy(g); this.v.set(0, 0, 0); }
}

// ---------- easing ----------
export const ease = {
  lin: (t) => t,
  sine: (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1)),
  out: (t) => { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t) * (1 - t); },
  in: (t) => { t = clamp(t, 0, 1); return t * t * t; },
  in2: (t) => { t = clamp(t, 0, 1); return t * t; },
  out2: (t) => { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); },
  io: (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
  smoother: (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); },
  // asymmetric: quick departure, long settle (how hands actually reach)
  reach: (t) => { t = clamp(t, 0, 1); const a = 1 - Math.pow(1 - t, 2.6); return a * a * (3 - 2 * a) * 0.35 + a * 0.65; },
};

// ---------- pose description (targets) ----------
const AX = { f: 0, p: 1, t: 2, pen: 3 };
function makeHand(side) {
  const s = side === 'L' ? 1 : -1;
  return {
    pos: new V3(0.1 * s, 1.03, 0.3), eff: 'wrist',
    a1: 'f', d1: new V3(0, 0, 1), a2: 'p', d2: new V3(0, -1, 0),
    pole: new V3(0.55 * s, -0.55, -0.6),
    grip: 'relaxed', grip2: null, gmix: 0, fingers: null, // fingers: optional per-finger curl offsets [5]
    hl: 0, // per-frame half-life override for the wrist spring (0 = default)
  };
}
export function makePose() {
  return {
    hip: new V3(), lean: new V3(), head: new V3(),
    gaze: new V3(0.0, 1.02, 0.34), headFollow: 0.72, eyesFree: true, fixate: 'auto',
    shL: new THREE.Vector2(), shR: new THREE.Vector2(),
    R: makeHand('R'), L: makeHand('L'),
    expr: { happy: 0, relaxed: 0, sad: 0, surprised: 0, angry: 0 }, lid: 0, mouth: 0,
    breath: 1, noise: 1, blink: true,
    penHeld: 1, mugHeld: 0, page: -1, pageDir: 1,
    phoneHeld: 0, phoneMix: 0, // phone: 0 on the desk .. 1 in the left hand; mix: 0 pinched by the edges .. 1 lying in the palm
    hl: { body: 0.32, head: 0.2, hand: 0.13, finger: 0.07, sh: 0.2, expr: 0.25, pole: 0.3 },
    still: 0, // 0..1, kills micro-noise and secondary motion (stare)
  };
}
export function copyPose(d, s) {
  d.hip.copy(s.hip); d.lean.copy(s.lean); d.head.copy(s.head); d.gaze.copy(s.gaze);
  d.headFollow = s.headFollow; d.eyesFree = s.eyesFree; d.fixate = s.fixate;
  d.shL.copy(s.shL); d.shR.copy(s.shR);
  for (const k of ['R', 'L']) {
    const a = d[k], b = s[k];
    a.pos.copy(b.pos); a.eff = b.eff; a.a1 = b.a1; a.d1.copy(b.d1); a.a2 = b.a2; a.d2.copy(b.d2); a.pole.copy(b.pole);
    a.grip = b.grip; a.grip2 = b.grip2; a.gmix = b.gmix; a.fingers = b.fingers ? b.fingers.slice() : null; a.hl = b.hl;
  }
  for (const k in s.expr) d.expr[k] = s.expr[k];
  d.lid = s.lid; d.mouth = s.mouth; d.breath = s.breath; d.noise = s.noise; d.blink = s.blink;
  d.penHeld = s.penHeld; d.mugHeld = s.mugHeld; d.page = s.page; d.pageDir = s.pageDir; d.phoneHeld = s.phoneHeld; d.phoneMix = s.phoneMix;
  Object.assign(d.hl, s.hl); d.still = s.still;
  return d;
}

// finger curl presets: [thumb, index, middle, ring, little] x [proximal, intermediate, distal]; thumb also gets opposition.
export const GRIPS = {
  relaxed:   { th: [0.28, 0.24, 0.15], op: 0.28, f: [[0.18, 0.26, 0.14], [0.33, 0.41, 0.22], [0.48, 0.56, 0.30], [0.64, 0.70, 0.38]] },
  open_palm: { th: [0.14, 0.10, 0.06], op: 0.18, f: [[0.08, 0.10, 0.05], [0.22, 0.24, 0.11], [0.37, 0.38, 0.18], [0.53, 0.52, 0.25]] },
  cup:       { th: [0.26, 0.24, 0.16], op: 0.46, f: [[0.32, 0.38, 0.22], [0.47, 0.53, 0.29], [0.63, 0.68, 0.36], [0.79, 0.82, 0.44]] },
  pen:       { th: [0.45, 0.40, 0.35], op: 0.65, f: [[0.72, 0.85, 0.45], [1.15, 1.15, 0.60], [1.45, 1.35, 0.80], [1.50, 1.40, 0.80]] },
  penrest:   { th: [0.35, 0.30, 0.25], op: 0.45, f: [[0.50, 0.65, 0.35], [0.80, 0.85, 0.40], [1.00, 0.95, 0.50], [1.10, 1.00, 0.50]] },
  mug:       { th: [0.25, 0.15, 0.10], op: 0.70, f: [[0.85, 0.75, 0.45], [0.95, 0.85, 0.50], [1.00, 0.85, 0.50], [1.05, 0.85, 0.50]] },
  hook:      { th: [0.55, 0.45, 0.30], op: 0.35, f: [[0.25, 1.45, 1.05], [0.22, 1.50, 1.05], [0.28, 1.45, 1.00], [0.34, 1.35, 0.95]] }, // fingers hooked over an edge (breakout)
  flat:      { th: [0.12, 0.08, 0.05], op: 0.10, f: [[0.06, 0.08, 0.04], [0.15, 0.16, 0.08], [0.25, 0.25, 0.12], [0.35, 0.34, 0.16]] },
  blade:     { th: [0.52, 0.10, 0.04], op: 0.48, tight: 1, f: [[0.02, 0.02, 0.01], [0.02, 0.02, 0.01], [0.03, 0.03, 0.01], [0.04, 0.04, 0.02]] },
  rest:      { th: [0.28, 0.24, 0.16], op: 0.42, f: [[0.14, 0.18, 0.10], [0.17, 0.21, 0.12], [0.20, 0.25, 0.14], [0.23, 0.29, 0.16]] },
  bezel_hold: { th: [0.80, 0.50, 0.28], op: 0.88, f: [[0.24, 1.42, 1.02], [0.21, 1.48, 1.04], [0.27, 1.44, 0.98], [0.33, 1.34, 0.94]] }, // natural tucked-thumb right-border grip (no 90-deg hitchhiker thumb)
  tap:     { th: [0.34, 0.28, 0.20], op: 0.42, f: [[0.22, 0.30, 0.16], [0.26, 0.34, 0.18], [0.52, 0.62, 0.36], [0.62, 0.70, 0.40]] },
  type:    { th: [0.30, 0.20, 0.15], op: 0.20, f: [[0.45, 0.55, 0.30], [0.50, 0.60, 0.32], [0.52, 0.60, 0.32], [0.55, 0.60, 0.32]] },
  fist:    { th: [0.55, 0.55, 0.50], op: 0.85, wrap: 1, f: [[1.45, 1.55, 0.95], [1.50, 1.60, 0.95], [1.50, 1.60, 0.95], [1.45, 1.55, 0.90]] },
  goggle:  { th: [0.68, 0.56, 0.44], op: 1.06, ok: 1.25, f: [[1.08, 1.18, 0.72], [0.04, 0.06, 0.03], [0.08, 0.10, 0.05], [0.12, 0.14, 0.06]] },
  loose:   { th: [0.30, 0.30, 0.20], op: 0.20, f: [[0.35, 0.45, 0.25], [0.42, 0.52, 0.30], [0.50, 0.58, 0.32], [0.56, 0.60, 0.34]] },
  point:   { th: [0.50, 0.50, 0.40], op: 0.70, f: [[0.05, 0.05, 0.02], [1.40, 1.50, 0.90], [1.45, 1.55, 0.90], [1.40, 1.50, 0.85]] },
  heart:   { th: [0.15, 0.35, 0.40], op: 0.95, f: [[0.95, 0.80, 0.45], [1.45, 1.55, 0.90], [1.45, 1.55, 0.90], [1.40, 1.50, 0.85]] },
  wave:      { th: [0.16, 0.12, 0.06], op: 0.16, f: [[0.07, 0.09, 0.04], [0.22, 0.23, 0.10], [0.37, 0.37, 0.17], [0.53, 0.51, 0.24]] },
  thumb:   { th: [-0.10, -0.05, 0.0], op: 0.05, f: [[1.45, 1.55, 0.95], [1.50, 1.60, 0.95], [1.50, 1.60, 0.95], [1.45, 1.55, 0.90]] },
  pinch:   { th: [0.35, 0.40, 0.35], op: 0.80, f: [[0.70, 0.80, 0.45], [0.75, 0.80, 0.40], [0.90, 0.85, 0.45], [1.00, 0.90, 0.45]] },
  phone:   { th: [0.12, 0.10, 0.06], op: 0.62, f: [[0.42, 1.20, 0.62], [0.48, 1.26, 0.64], [0.56, 1.26, 0.62], [0.66, 1.20, 0.58]] }, // phone in the palm, fingers round the far edge, thumb over the screen
  splay:   { th: [-0.05, -0.05, 0.0], op: 0.0, f: [[-0.08, 0.0, 0.0], [-0.06, 0.0, 0.0], [-0.04, 0.0, 0.0], [0.0, 0.02, 0.0]] }, // let go, fingers flung open
  claw_reach: { th: [0.34, 0.56, 0.64], op: 0.36, spread: 0.22, f: [[-0.09, 0.74, 0.88], [-0.12, 0.68, 0.85], [-0.06, 0.80, 0.92], [0.04, 0.90, 0.96]] },
  frame_clutch: { th: [0.48, 0.52, 0.38], op: 0.54, spread: 0.14, f: [[0.18, 1.28, 0.98], [0.14, 1.34, 1.02], [0.22, 1.32, 0.98], [0.30, 1.24, 0.92]] },
  desk_brace: { th: [0.30, 0.22, 0.12], op: 0.04, spread: 0.025, f: [[0.08, 0.11, 0.06], [0.12, 0.16, 0.08], [0.17, 0.22, 0.12], [0.23, 0.28, 0.15]] }, // natural narrow-thumb desk press
  demand_palm: { th: [0.24, 0.18, 0.10], op: 0.34, spread: 0.075, f: [[0.20, 0.26, 0.14], [0.26, 0.34, 0.18], [0.33, 0.42, 0.22], [0.40, 0.48, 0.26]] }, // natural quiet cupped palm-up waiting for pen
  frame_touch: { th: [0.26, 0.20, 0.12], op: 0.22, spread: 0.045, f: [[0.18, 0.30, 0.18], [0.22, 0.36, 0.22], [0.28, 0.42, 0.25], [0.34, 0.46, 0.27]] }, // light natural fingers resting on inner vertical frame
};
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'];
const SEGS = ['Proximal', 'Intermediate', 'Distal'];
const THUMB = ['ThumbMetacarpal', 'ThumbProximal', 'ThumbDistal'];

// ---------- toon prop materials ----------
let _grad = null;
function gradientMap() {
  if (_grad) return _grad;
  const d = new Uint8Array([90, 90, 90, 255, 200, 200, 200, 255, 255, 255, 255, 255]);
  _grad = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat); _grad.minFilter = _grad.magFilter = THREE.NearestFilter; _grad.needsUpdate = true;
  return _grad;
}
export function toon(color, extra = {}) { return new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), ...extra }); }
function outlineOf(mesh, w = 0.0012) {
  const m = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color: 0x1c1418, side: THREE.BackSide }));
  m.position.copy(mesh.position); m.quaternion.copy(mesh.quaternion); m.scale.copy(mesh.scale); m.userData.outline = w; // same placement as its mesh
  // inflate along normals in the vertex shader
  m.material.onBeforeCompile = (sh) => {
    sh.uniforms.ow = { value: w };
    sh.vertexShader = 'uniform float ow;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * ow;');
  };
  return m;
}

// ---------- the rig ----------
export async function loadRig(url, scene, cfg, rng) {
  const loader = new GLTFLoader(); loader.register((p) => new VRMLoaderPlugin(p));
  const gltf = await loader.loadAsync(url);
  const vrm = gltf.userData.vrm;
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  vrm.scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  scene.add(vrm.scene);
  return new Rig(vrm, scene, cfg, rng);
}

export class Rig {
  constructor(vrm, scene, cfg, rng) {
    this.vrm = vrm; this.scene = scene; this.cfg = cfg; this.rng = rng;
    this.listeners = {};
    const H = vrm.humanoid;
    this.nb = (n) => H.getNormalizedBoneNode(n);
    this.root = H.normalizedHumanBonesRoot;
    vrm.lookAt.autoUpdate = false; // eyes are driven directly
    this.vrm.update(0); this.root.updateMatrixWorld(true);
    const wp = (n) => this.nb(n).getWorldPosition(new V3());
    this.rest = {};
    for (const n of ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftEye', 'rightEye', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'leftHand', 'rightHand']) this.rest[n] = wp(n);
    this.hipRest = this.nb('hips').position.clone();
    this.lenU = this.rest.leftLowerArm.distanceTo(this.rest.leftUpperArm);
    this.lenL = this.rest.leftHand.distanceTo(this.rest.leftLowerArm);
    this._irisOffsets();
    this._initMaterials();
    this._initMorphs();
    this._initColliders();
    this._weldMidline();
    this._tailorClothLayers();

    // smoothed state
    const p = makePose();
    this.target = makePose();
    this.s = {
      hip: new S3(), lean: new S3(), head: new S3(), shL: new S3(), shR: new S3(),
      R: this._handState('R'), L: this._handState('L'),
      expr: {}, lid: new S1(), mouth: new S1(),
      hy: new S1(), hp: new S1(), hr: new S1(), // head local yaw/pitch/roll (relative to upper chest)
      ey: new S1(), ep: new S1(), // eye yaw/pitch
      gazeHead: new S3(p.gaze),
    };
    for (const k of ['happy', 'relaxed', 'sad', 'surprised', 'angry']) this.s.expr[k] = new S1();
    this.time = 0;
    this.frozen = false; this.paused = false;
    // uncanny(): eye offsets [Lyaw, Lpitch, Ryaw, Rpitch], right-eye lag (s), no blinking, neck roll (rad),
    // breath held, left-hand claw (0..1), one finger bent the wrong way
    this.unc = { eyeOff: [0, 0, 0, 0], lag: 0, noBlink: false, neck: 0, noBreath: false, claw: 0, wrong: false, heldB: null };
    this.eyR = { y: 0, p: 0 };
    // blink
    this.blink = { next: 1.2 + rng() * 2, t: -1, dbl: false, off: 0, wL: 0, wR: 0, cooldown: 0 };
    // breath
    this.br = { ph: rng(), per: 4.2, amp: 1, val: 0, sigh: 0 };
    // micro noise
    this.noiseCh = {};
    for (const k of ['ly', 'lr', 'lp', 'hy', 'hp', 'hr', 'hx', 'sh']) {
      this.noiseCh[k] = [0, 1, 2].map(() => ({ f: 0.05 + rng() * 0.35, ph: rng() * TAU, a: 0.4 + rng() * 0.6 }));
    }
    // fixation (saccades)
    this.fix = { p: p.gaze.clone(), t: 0, next: 0.3, pending: -1, micro: new V3() };
    // contacts
    this.penOn = false; this.penMute = false;
    this.mugOnDesk = true;
    this.phoneFall = null; this.phoneGlow = 0; this.phoneState = 'rest'; // rest (the drawn one shows) | held | fall | down (3D, face down)
    this._tmp = { v: new V3(), v2: new V3(), v3: new V3(), q: new Q(), q2: new Q(), q3: new Q(), m: new THREE.Matrix4(), e: new THREE.Euler() };
    this._seatedDeskGuard = true;
    this._snapEpoch = 0;
    this.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0, -0.035, -0.068, 'YXZ'));
    this.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0, 0.035, 0.068, 'YXZ'));
    this._buildProps();
    copyPose(this.target, p);
  }

  on(evt, fn) { (this.listeners[evt] ||= new Set()).add(fn); return () => this.listeners[evt].delete(fn); }
  emit(evt, payload) { for (const fn of [...(this.listeners[evt] || [])]) { try { fn(payload); } catch (e) { console.error('[rig]', evt, e); } } }

  _handState(side) {
    const h = makeHand(side);
    return { wrist: new S3(h.pos), q: new Q(), pole: new S3(h.pole), curls: new Float32Array(16), cs: Array.from({ length: 16 }, () => new S1()) };
  }

  // centroid of each iris in its eye bone frame, so eyeScreenPos() lands on the visible iris
  _irisOffsets() {
    this.irisLocal = { left: new V3(0, 0, 0.02), right: new V3(0, 0, 0.02) };
    let iris = null;
    this.vrm.scene.traverse((o) => { if (o.isMesh && /EyeIris/.test(o.material?.name || '')) iris = o; });
    if (!iris) return;
    this.irisMesh = iris;
    const pos = iris.geometry.attributes.position, idx = iris.geometry.index;
    const used = new Set(idx ? idx.array : [...Array(pos.count).keys()]);
    const acc = { left: new V3(), right: new V3() }, n = { left: 0, right: 0 };
    for (const i of used) { const x = pos.getX(i); const k = x > 0 ? 'left' : 'right'; acc[k].x += x; acc[k].y += pos.getY(i); acc[k].z += pos.getZ(i); n[k]++; }
    for (const k of ['left', 'right']) if (n[k]) { acc[k].divideScalar(n[k]); this.irisLocal[k] = acc[k].sub(this.rest[k + 'Eye']); }
  }

  _initMaterials() {
    this.mats = {};
    // cfg.inkHair (Momo): recolour hair, brows and irises of momo-aloof.vrm to Momo's ink black
    const seenTex = new Set();
    const recolorTex = (tex, mode) => {
      if (!tex || !tex.image || seenTex.has(tex) || typeof document === 'undefined') return;
      const im = tex.image;
      const w = im.width || im.naturalWidth, h = im.height || im.naturalHeight;
      if (!w || !h) return;
      try {
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d');
        ctx.drawImage(im, 0, 0);
        const id = ctx.getImageData(0, 0, w, h);
        const d = id.data;
        for (let i = 0; i < d.length; i += 4) {
          const luma = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (mode === 'iris') {
            if (luma > 210) continue;
            const n = Math.pow(Math.min(1, luma / 145), 1.15);
            d[i] = Math.round(16 + n * 44);
            d[i + 1] = Math.round(16 + n * 42);
            d[i + 2] = Math.round(20 + n * 48);
          } else {
            const n = Math.pow(Math.min(1, luma / 138), 1.04);
            d[i] = Math.round(18 + n * 34);
            d[i + 1] = Math.round(19 + n * 36);
            d[i + 2] = Math.round(25 + n * 44);
          }
        }
        ctx.putImageData(id, 0, 0);
        tex.image = cv;
        tex.needsUpdate = true;
        seenTex.add(tex);
      } catch (e) { /* ignore cross-origin/offscreen */ }
    };
    if (this.cfg?.inkHair) this.vrm.scene.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        const nm = m?.name || '';
        if (/Hair_00_HAIR|HairBack_00_HAIR|FaceBrow_00_FACE/.test(nm)) {
          if (m.map) recolorTex(m.map, 'hair');
          if (m.shadeMultiplyTexture) recolorTex(m.shadeMultiplyTexture, 'hair');
          if (m.uniforms?.shadeColorFactor) m.uniforms.shadeColorFactor.value.setRGB(0.62, 0.64, 0.72);
          m.needsUpdate = true;
        } else if (/EyeIris_00_EYE/.test(nm)) {
          if (m.map) recolorTex(m.map, 'iris');
          m.needsUpdate = true;
        }
      }
    });
    this.vrm.scene.traverse((o) => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) { if (/EyeIris/.test(m.name) && !/Outline/.test(m.name)) this.mats.iris = m; if (/EyeHighlight/.test(m.name)) { this.mats.highlight = m; this.highlightMesh = o; } }
    });
    this.irisTex0 = this.mats.iris ? { map: this.mats.iris.map, shade: this.mats.iris.shadeMultiplyTexture } : null;
    // toon terminator on the nose: with the default hard ramp a few nose triangles flip to "lit" while the
    // rest of the face is in shade, which reads as a white smear in the close shot. A softer, lit-biased
    // ramp on the face skin keeps the face one tone.
    this.vrm.scene.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m.name === 'Face_00_SKIN' && m.uniforms) { m.uniforms.shadingToonyFactor.value = 0.45; m.uniforms.shadingShiftFactor.value = -0.32; }
        // the paper-white T-shirt outshone the dim room: a washed grey-white instead
        if (/^Tops/.test(m.name) && m.uniforms && !/Outline/.test(m.name)) { m.uniforms.litFactor.value.multiplyScalar(0.82); m.uniforms.shadeColorFactor.value.multiplyScalar(0.86); if (m.uniforms.shadingShiftFactor) m.uniforms.shadingShiftFactor.value = -0.18; }
        if (/^Tops.*Outline/.test(m.name)) {
          if (typeof m.outlineWidthFactor === 'number') m.outlineWidthFactor *= 0.16;
          if (m.uniforms?.outlineWidthFactor) m.uniforms.outlineWidthFactor.value *= 0.16;
          if (m.outlineColorFactor?.setRGB) m.outlineColorFactor.setRGB(0.60, 0.58, 0.57);
          if (m.uniforms?.outlineColorFactor?.value?.setRGB) m.uniforms.outlineColorFactor.value.setRGB(0.60, 0.58, 0.57);
        }
      }
    });
  }

  // ---------- raw blendshapes (VRoid Fcl_*) on top of the VRM expressions ----------
  _initMorphs() {
    this.morphPrims = []; this.morphIdx = {}; this.morphX = {}; this.morphBound = new Set(); this.restMouth = 0.24;
    this.vrm.scene.traverse((o) => { if (o.isMesh && o.morphTargetDictionary && o.morphTargetInfluences) this.morphPrims.push(o); });
    const d0 = this.morphPrims[0]?.morphTargetDictionary || {};
    for (const k of Object.keys(d0)) { const short = k.replace(/^.*\./, ''); this.morphIdx[short] = d0[k]; }
    // which indices the expression manager rewrites every frame (those are max-ed, the rest are set)
    const em = this.vrm.expressionManager;
    for (const ex of em?.expressions || []) for (const b of ex.binds || []) if (b.index != null) this.morphBound.add(b.index);
  }
  // setMorph('Fcl_EYE_Spread', 0.4); weight 0 removes it
  setMorph(name, w) {
    const i = this.morphIdx[name]; if (i == null) return;
    if (w > 0) this.morphX[name] = w;
    else if (name in this.morphX) { delete this.morphX[name]; if (!this.morphBound.has(i)) for (const m of this.morphPrims) m.morphTargetInfluences[i] = 0; }
  }
  // vrm.update, with the springs integrated in steps of at most 1/60 s: a long frame (a slow machine, a big head move)
  // no longer kicks the hair in one go
  _vrmUpdate(dt) {
    const v = this.vrm, sb = v.springBoneManager;
    this._hairAir(dt);
    if (sb && this.ibWalkout) {
      const hp = this.nb('hips')?.getWorldPosition(new V3());
      if (hp) {
        if (this._prevWalkHip) {
          const dx = hp.x - this._prevWalkHip.x, dz = hp.z - this._prevWalkHip.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 1e-5 && dist < 0.14) {
            const ax = dx * 0.84, az = dz * 0.84;
            for (const j of sb.joints) {
              if (j._currentTail) { j._currentTail.x += ax; j._currentTail.z += az; }
              if (j._prevTail) { j._prevTail.x += ax; j._prevTail.z += az; }
            }
          }
        }
        (this._prevWalkHip || (this._prevWalkHip = new V3())).copy(hp);
      }
    } else {
      this._prevWalkHip = null;
    }
    if (!sb || dt <= 1 / 50) { v.update(dt); return; }
    v.humanoid.update(); v.lookAt?.update(dt); v.expressionManager?.update(); v.nodeConstraintManager?.update();
    const n = Math.min(6, Math.ceil(dt * 60)); for (let i = 0; i < n; i++) sb.update(dt / n);
    v.materials?.forEach((m) => m.update?.(dt));
  }
  _applyMorphs() {
    for (const name in this.morphX) {
      const i = this.morphIdx[name];
      let w = this.morphX[name];
      if (name === 'Fcl_EYE_Joy' || name === 'Fcl_EYE_Joy_L' || name === 'Fcl_EYE_Joy_R') w = Math.min(0.86, w);
      const bound = this.morphBound.has(i);
      for (const m of this.morphPrims) m.morphTargetInfluences[i] = bound ? Math.max(m.morphTargetInfluences[i], w) : w;
    }
    // Prevent additive eyelid morph inversion: VRM 'happy' binds Fcl_ALL_Joy (which ALREADY closes eyelids!),
    // so adding Fcl_EYE_Joy + Fcl_EYE_Close on top pushed eyelids >1.5x inside the skull into blank grey orbits!
    const iAllJoy = this.morphIdx.Fcl_ALL_Joy, iAllFun = this.morphIdx.Fcl_ALL_Fun;
    const iClose = this.morphIdx.Fcl_EYE_Close, iCloseL = this.morphIdx.Fcl_EYE_Close_L, iCloseR = this.morphIdx.Fcl_EYE_Close_R;
    const iJoy = this.morphIdx.Fcl_EYE_Joy, iJoyL = this.morphIdx.Fcl_EYE_Joy_L, iJoyR = this.morphIdx.Fcl_EYE_Joy_R, iFun = this.morphIdx.Fcl_EYE_Fun;
    for (const m of this.morphPrims) {
      const inf = m.morphTargetInfluences;
      if (iAllJoy != null && inf[iAllJoy] > 0.80) inf[iAllJoy] = 0.80;
      const allJoy = (iAllJoy != null ? inf[iAllJoy] : 0) + (iAllFun != null ? inf[iAllFun] * 0.42 : 0) + (iFun != null ? inf[iFun] * 0.42 : 0);
      const maxExtraJoy = Math.max(0, 0.82 - allJoy);
      if (iJoy != null && inf[iJoy] > maxExtraJoy) inf[iJoy] = maxExtraJoy;
      const remAfterJoy = Math.max(0, 0.82 - allJoy - (iJoy != null ? inf[iJoy] : 0));
      if (iJoyL != null && inf[iJoyL] > remAfterJoy) inf[iJoyL] = remAfterJoy;
      if (iJoyR != null && inf[iJoyR] > remAfterJoy) inf[iJoyR] = remAfterJoy;
      const totalJoyL = allJoy + (iJoy != null ? inf[iJoy] : 0) + (iJoyL != null ? inf[iJoyL] : 0);
      const totalJoyR = allJoy + (iJoy != null ? inf[iJoy] : 0) + (iJoyR != null ? inf[iJoyR] : 0);
      if (totalJoyL > 0.03 || totalJoyR > 0.03) {
        const maxCl = Math.max(0, 0.86 - Math.max(totalJoyL, totalJoyR));
        if (iClose != null && inf[iClose] > maxCl) inf[iClose] = maxCl;
        if (iCloseL != null && inf[iCloseL] > Math.max(0, 0.86 - totalJoyL)) inf[iCloseL] = Math.max(0, 0.86 - totalJoyL);
        if (iCloseR != null && inf[iCloseR] > Math.max(0, 0.86 - totalJoyR)) inf[iCloseR] = Math.max(0, 0.86 - totalJoyR);
      }
    }
    // the resting mouth: VRoid's neutral mouth is a little smile, so at rest the corners are drawn level (quiet
    // concentration). It gives way to any smile, speech or mouth shape the stage asks for.
    const ri = this.morphIdx.Fcl_MTH_Angry;
    if (ri != null && (this.restMouth > 0 || this._restMouthOn)) {
      const ms = this.mouthShapes || {}, open = Math.max(this.s.mouth.x, this.mouthVoice || 0, ms.aa || 0, ms.ou || 0, this.mouthExt || 0);
      const busy = this.morphX.Fcl_MTH_A || this.morphX.Fcl_MTH_Fun || this.morphX.Fcl_MTH_E || this.morphX.Fcl_MTH_Joy;
      const k = busy ? 0 : (this.restMouth || 0) * clamp(1 - this.s.expr.happy.x * 4, 0, 1) * clamp(1 - open * 3, 0, 1);
      const bound = this.morphBound.has(ri), own = this.morphX.Fcl_MTH_Angry || 0;
      for (const m of this.morphPrims) m.morphTargetInfluences[ri] = Math.max(bound ? m.morphTargetInfluences[ri] : own, k);
      this._restMouthOn = k > 0;
    }
  }

  // ---------- the centre line: the mirrored halves meet there with split normals (face, hair). Averaged, so close-ups
  // show no light seam down the middle of the face and hair ----------
  _weldMidline() {
    let n = 0;
    this.vrm.scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const P = o.geometry.attributes.position, N = o.geometry.attributes.normal; if (!N) return;
      const groups = new Map();
      for (let i = 0; i < P.count; i++) {
        if (Math.abs(P.getX(i)) > 0.0015) continue;
        const k = `${Math.round(P.getX(i) * 2e4)},${Math.round(P.getY(i) * 2e4)},${Math.round(P.getZ(i) * 2e4)}`;
        let g = groups.get(k); if (!g) groups.set(k, (g = [])); g.push(i);
      }
      let touched = false;
      for (const ids of groups.values()) {
        if (ids.length < 2) continue;
        let x = 0, y = 0, z = 0; for (const i of ids) { x += N.getX(i); y += N.getY(i); z += N.getZ(i); }
        const l = Math.hypot(x, y, z) || 1;
        for (const i of ids) N.setXYZ(i, x / l, y / l, z / l);
        touched = true; n += ids.length;
      }
      if (touched) N.needsUpdate = true;
    });
    return n;
  }

  // Prevents hidden upper-waistband black shorts (`Bottoms_01_CLOTH`, y_rest > 0.812m) from poking through
  // the oversized white T-shirt lower hem (`Tops_01_CLOTH`, y_rest >= 0.829m) during squats, kicks & 360° spins,
  // and tapers gaping underarm short-sleeve bells so raised arms show zero dark underarm cavities.
  _tailorClothLayers() {
    const processedGeoms = new Set();
    const collectMatVerts = (mesh, regex) => {
      const pos = mesh.geometry?.attributes?.position;
      if (!pos) return null;
      const ms = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const matchMis = new Set();
      ms.forEach((m, idx) => { if (m && regex.test(m.name || '')) matchMis.add(idx); });
      if (!matchMis.size) return null;
      const vSet = new Set();
      const idxAttr = mesh.geometry.index;
      const groups = mesh.geometry.groups?.length
        ? mesh.geometry.groups
        : [{ start: 0, count: idxAttr ? idxAttr.count : pos.count, materialIndex: 0 }];
      for (const g of groups) {
        if (!matchMis.has(g.materialIndex ?? 0)) continue;
        for (let k = g.start; k < g.start + g.count; k++) vSet.add(idxAttr ? idxAttr.getX(k) : k);
      }
      return vSet;
    };
    this.vrm.scene.traverse((o) => {
      if (!o.isSkinnedMesh || !o.geometry || processedGeoms.has(o.geometry)) return;
      const pos = o.geometry.attributes.position;
      if (!pos) return;
      const skinVerts = collectMatVerts(o, /^Body_00_SKIN/);
      const botVerts = collectMatVerts(o, /^Bottoms_01_CLOTH/);
      const topVerts = collectMatVerts(o, /^Tops_01_CLOTH/);
      if (!skinVerts?.size && !botVerts?.size && !topVerts?.size) return;
      processedGeoms.add(o.geometry);
      let changed = false;

      // 1) Body_00_SKIN: tuck ONLY hidden pelvic/upper-thigh skin strictly inside black shorts (y in [0.735, 0.995])
      //    and hidden upper-arm skin under short sleeves (|x| in [0.145, 0.245], y in [1.215, 1.305]) so skin NEVER
      //    pokes through shorts on Windmills/Cossack kicks or through sleeves on high spins!
      if (skinVerts?.size) {
        for (const i of skinVerts) {
          let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          if (y > 0.732 && y < 0.995 && Math.abs(x) < 0.165) {
            const tIn = clamp((y - 0.732) / 0.030, 0, 1) * clamp((0.995 - y) / 0.030, 0, 1);
            const s = tIn * tIn * (3 - 2 * tIn);
            const legCx = x >= 0 ? Math.min(x, 0.082) : Math.max(x, -0.082);
            x += (legCx - x) * (0.28 * s);
            z *= (1 - 0.28 * s);
            pos.setXYZ(i, x, y, z);
            changed = true;
          } else if (Math.abs(x) > 0.088 && Math.abs(x) < 0.302 && y > 1.135 && y < 1.318) {
            // Tuck hidden armpit, shoulder & upper-arm skin strictly inside the white T-shirt & sleeves (sleeve cuff reaches |x|=0.3167m!)
            const tx = clamp((0.302 - Math.abs(x)) / 0.022, 0, 1) * clamp((Math.abs(x) - 0.088) / 0.025, 0, 1);
            const ty = clamp((y - 1.135) / 0.035, 0, 1) * clamp((1.318 - y) / 0.018, 0, 1);
            const k = tx * ty;
            if (Math.abs(x) > 0.142) {
              // Upper arm under short sleeve: shrink radially toward humerus bone axis (y=1.272, z=-0.014)
              y += (1.272 - y) * (0.42 * k);
              z += (-0.014 - z) * (0.42 * k);
            } else {
              // Lateral ribcage/armpit under T-shirt: shrink radially toward spine
              x *= (1 - 0.18 * k);
              z *= (1 - 0.20 * k);
            }
            pos.setXYZ(i, x, y, z);
            changed = true;
          }
        }
      }

      // 2) Bottoms_01_CLOTH: tuck ONLY hidden upper waistband/hip region (y > 0.825m, covered by T-shirt hem!)
      //    while keeping visible shorts cuffs (y <= 0.825m) 100% solid seamless black!
      if (botVerts?.size) {
        for (const i of botVerts) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          if (y <= 0.825) continue;
          const t = clamp((y - 0.825) / 0.034, 0, 1);
          const smooth = t * t * (3 - 2 * t);
          const hipCx = x >= 0 ? Math.min(x, 0.072) : Math.max(x, -0.072);
          const nx = x + (hipCx - x) * (0.52 * smooth);
          const nz = z * (1 - 0.54 * smooth);
          const ny = y - 0.012 * smooth;
          pos.setXYZ(i, nx, ny, nz);
          changed = true;
        }
      }

      // 3) Tops_01_CLOTH: smooth monotonic A-line radial flare from y=1.02m down to y=0.8297m (eliminating the
      //    pinched wall above the rolled bottom hem!) + UpperLeg skin-weight harmonization so the white T-shirt
      //    hem naturally lifts and drapes over kicking/squatting thighs with ZERO black-shorts poke-through!
      if (topVerts?.size) {
        const si = o.geometry.attributes.skinIndex;
        const sw = o.geometry.attributes.skinWeight;
        const bones = o.skeleton?.bones || [];
        let aimL = bones.findIndex((b) => b?.name === 'J_Aim_L_UpperLeg');
        let aimR = bones.findIndex((b) => b?.name === 'J_Aim_R_UpperLeg');
        if (aimL < 0) aimL = bones.findIndex((b) => b?.name === 'J_Bip_L_UpperLeg');
        if (aimR < 0) aimR = bones.findIndex((b) => b?.name === 'J_Bip_R_UpperLeg');

        // Unify sleeve-cuff inner-lining & outer-wall skinning onto `J_Aim_L/R_TopsUpperArm` so differential humerus twist
        // NEVER rotates the dark-textured inner cuff lining out through the outer white sleeve (M80/M82/M83/M98)!
        const aimArmL = bones.findIndex((b) => b?.name === 'J_Aim_L_TopsUpperArm');
        const aimArmR = bones.findIndex((b) => b?.name === 'J_Aim_R_TopsUpperArm');
        const secArmL = new Set(bones.map((b, idx) => (/^J_Sec_L_TopsUpperArm/.test(b?.name || '') ? idx : -1)).filter((idx) => idx >= 0));
        const secArmR = new Set(bones.map((b, idx) => (/^J_Sec_R_TopsUpperArm/.test(b?.name || '') ? idx : -1)).filter((idx) => idx >= 0));
        if (si && aimArmL >= 0 && aimArmR >= 0) {
          for (const vi of topVerts) {
            for (let c = 0; c < 4; c++) {
              const bi = si.getComponent(vi, c);
              if (secArmL.has(bi)) { si.setComponent(vi, c, aimArmL); si.needsUpdate = true; }
              else if (secArmR.has(bi)) { si.setComponent(vi, c, aimArmR); si.needsUpdate = true; }
            }
          }
        }

        for (const i of topVerts) {
          let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          if (y < 1.025 && Math.abs(x) < 0.215) {
            const th = clamp((1.025 - y) / 0.195, 0, 1);
            const sh = th * (0.45 + 0.55 * th); // Monotonic cone flare from waist (1.025m) to hem (0.830m)
            const r = Math.hypot(x, z) || 1;
            // Extra boost in the mid-skirt wall (y in [0.845, 0.955]) so it stays strictly outside the rolled bottom rim!
            const wallBoost = Math.sin(clamp((y - 0.832) / 0.145, 0, 1) * Math.PI) * 0.014;
            const flare = 0.038 * sh + wallBoost;
            x += (x / r) * flare;
            z += (z / r) * (flare * 1.22);
            changed = true;

            // Harmonize lower T-shirt skirt skin weights with UpperLeg flexion so high kicks/squats lift the hem!
            if (si && sw && aimL >= 0 && aimR >= 0 && y < 0.995) {
              const kt = clamp((0.995 - y) / 0.165, 0, 1);
              const targetLegTotal = 0.72 * (kt * kt * (3 - 2 * kt));
              const sideW = clamp(0.5 + x / 0.095, 0, 1); // 1 = left leg, 0 = right leg, smooth across center!
              const map = new Map();
              for (let c = 0; c < 4; c++) {
                const bIdx = si.getComponent(i, c);
                const wVal = sw.getComponent(i, c);
                if (wVal > 1e-5) map.set(bIdx, (map.get(bIdx) || 0) + wVal);
              }
              const curL = map.get(aimL) || 0;
              const curR = map.get(aimR) || 0;
              const curNonLeg = Math.max(0, 1 - curL - curR);
              if (targetLegTotal > curL + curR && curNonLeg > 1e-4) {
                const remainNonLeg = Math.max(0, 1 - targetLegTotal);
                const scaleNonLeg = remainNonLeg / curNonLeg;
                for (const [bIdx, wVal] of [...map.entries()]) {
                  if (bIdx !== aimL && bIdx !== aimR) map.set(bIdx, wVal * scaleNonLeg);
                }
                map.set(aimL, targetLegTotal * sideW);
                map.set(aimR, targetLegTotal * (1 - sideW));
                const sorted = [...map.entries()].filter((e) => e[1] > 1e-5).sort((a, b) => b[1] - a[1]).slice(0, 4);
                const wSum = sorted.reduce((acc, e) => acc + e[1], 0) || 1;
                for (let c = 0; c < 4; c++) {
                  if (c < sorted.length) {
                    si.setComponent(i, c, sorted[c][0]);
                    sw.setComponent(i, c, sorted[c][1] / wSum);
                  } else {
                    si.setComponent(i, c, 0);
                    sw.setComponent(i, c, 0);
                  }
                }
                si.needsUpdate = true;
                sw.needsUpdate = true;
              }
            }
          }
          // Gentle lower underarm sleeve taper (0.16 instead of 0.38 so sleeve triangles NEVER self-fold!)
          if (Math.abs(x) > 0.192 && y < 1.258) {
            const tx = clamp((Math.abs(x) - 0.192) / 0.090, 0, 1);
            const ty = clamp((1.258 - y) / 0.072, 0, 1);
            const ts = tx * ty;
            y += (1.262 - y) * (0.16 * ts);
            z *= (1 - 0.10 * ts);
            changed = true;
          }
          pos.setXYZ(i, x, y, z);
        }
      }
      if (changed) {
        pos.needsUpdate = true;
        o.geometry.computeVertexNormals();
      }
    });
  }
  // ---------- extra hair & garment colliders ----------
  _initColliders() {
    const sm = this.vrm.springBoneManager; if (!sm) return;
    const mk = (bone, a, b, r) => {
      const node = this.vrm.humanoid.getRawBoneNode(bone); if (!node) return null;
      node.updateWorldMatrix(true, false);
      const inv = new THREE.Matrix4().copy(node.matrixWorld).invert(), p = node.getWorldPosition(new V3());
      const off = p.clone().add(new V3(...a)).applyMatrix4(inv), tail = p.clone().add(new V3(...b)).applyMatrix4(inv);
      const c = new VRMSpringBoneCollider(new VRMSpringBoneColliderShapeCapsule({ offset: off, tail, radius: r }));
      node.add(c); return c;
    };
    const cols = [
      mk('spine', [-0.065, 0.02, 0.035], [0.065, 0.02, 0.035], 0.112),
      mk('chest', [-0.070, 0.0, 0.028], [0.070, 0.0, 0.028], 0.115),
      mk('upperChest', [-0.080, 0.0, 0.028], [0.080, 0.0, 0.028], 0.112),
      mk('neck', [0, -0.015, 0.022], [0, 0.060, 0.030], 0.078),
      // Full anterior facial shield (eyes, brows, nose bridge, cheeks & mouth) so hair chains NEVER slice across face!
      mk('head', [-0.042, 0.036, 0.056], [0.042, 0.036, 0.056], 0.098),
      mk('head', [0, 0.002, 0.050], [0, 0.100, 0.050], 0.100),
      mk('head', [-0.048, 0.018, 0.025], [0.048, 0.018, 0.025], 0.094),
    ].filter(Boolean);
    const wp = (n) => this.vrm.humanoid.getRawBoneNode(n)?.getWorldPosition(new V3());
    for (const sd of ['left', 'right']) {
      const s0 = wp(sd + 'Shoulder'), u0 = wp(sd + 'UpperArm'), l0 = wp(sd + 'LowerArm'); if (!s0 || !u0 || !l0) continue;
      const su = u0.clone().sub(s0), ul = l0.clone().sub(u0);
      const a = mk(sd + 'Shoulder', [su.x * 0.20, su.y * 0.20 + 0.010, su.z * 0.20], [su.x, su.y + 0.010, su.z], 0.074);
      // Outer T-shirt sleeve hair collider (r=0.082m covering full loose short sleeve!) so Hair_1 tips NEVER poke through sleeves!
      const b = mk(sd + 'UpperArm', [0, 0.004, -0.006], [ul.x * 0.90, ul.y * 0.90 + 0.004, ul.z * 0.90 - 0.006], 0.082);
      if (a) cols.push(a); if (b) cols.push(b);
    }
    const group = { name: 'shirt', colliders: cols };
    const legHemCols = [];
    for (const sd of ['left', 'right']) {
      const uL = wp(sd + 'UpperLeg'), lL = wp(sd + 'LowerLeg');
      if (!uL || !lL) continue;
      const ulVec = lL.clone().sub(uL);
      const cLeg = mk(sd + 'UpperLeg', [0, 0.022, 0.022], [ulVec.x * 0.80, ulVec.y * 0.80, ulVec.z * 0.80 + 0.024], 0.128);
      if (cLeg) legHemCols.push(cLeg);
    }
    const legHemGroup = legHemCols.length ? { name: 'legHem', colliders: legHemCols } : null;
    for (const j of sm.joints) {
      if (/Hair/i.test(j.bone.name)) {
        if (!j.colliderGroups.includes(group)) j.colliderGroups.push(group);
        j.settings.stiffness = Math.max(j.settings.stiffness, 1.38);
        j.settings.dragForce = Math.max(j.settings.dragForce, 0.88);
      }
      if (/TopsUpperArm/i.test(j.bone.name)) {
        // Delete inertial sleeve-lip spring joints so fast arm whips (M80/M82/M83/M98) NEVER lag & fold dark inner-cuff triangles through the outer white sleeve!
        sm.joints.delete(j);
        continue;
      }
      if (/TopsUpperLeg/i.test(j.bone.name)) {
        j.settings.stiffness = 0.85;
        j.settings.dragForce = 0.92;
        if (legHemGroup && !j.colliderGroups.includes(legHemGroup)) j.colliderGroups.push(legHemGroup);
        for (const cg of j.colliderGroups) {
          for (const col of cg.colliders || []) {
            if (col.shape && typeof col.shape.radius === 'number' && col.shape.radius < 0.112) {
              col.shape.radius = 0.112;
            }
          }
        }
      }
    }
    sm._isSortedJointsDirty = true;
    const hair = [...sm.joints].filter((j) => /Hair/i.test(j.bone.name)), inSet = new Set(hair.map((j) => j.bone));
    const head = this.nb('head').getWorldPosition(new V3()), chains = new Map();
    for (const j of hair) { let r = j.bone; while (r.parent && inSet.has(r.parent)) r = r.parent; if (!chains.has(r)) chains.set(r, []); chains.get(r).push(j); }
    const seen = new Map();
    for (const js of chains.values()) {
      let tip = js[0].bone, d = 0;
      for (const j of js) { let n = 0, b = j.bone; while (b && b !== js[0].bone && n < 20) { b = b.parent; n++; } if (n >= d) { d = n; tip = j.bone; } }
      if (tip.getWorldPosition(new V3()).z > head.z - 0.1) continue;
      for (const j of js) if (!seen.has(j.settings)) seen.set(j.settings, { s: j.settings, g: j.settings.gravityDir.clone(), gp: j.settings.gravityPower, st: j.settings.stiffness });
    }
    this._hairBack = [...seen.values()]; this.hairBack = 0; this._hairBackK = 0;
    const all = new Map(); for (const v of seen.values()) all.set(v.s, v);
    for (const j of hair) if (!all.has(j.settings)) all.set(j.settings, { s: j.settings, g: j.settings.gravityDir.clone(), gp: j.settings.gravityPower, st: j.settings.stiffness });
    for (const v of all.values()) v.df = v.s.dragForce;
    // Keep hair responsive yet controlled (`st >= 1.24, df >= 0.86`) so rapid dance spins NEVER whip hair bundles across her eyes!
    this.hairSoft = { st: 0.90, df: 0.86, gp: 0.28 };
    for (const v of all.values()) {
      v.st0 = v.st; v.df0 = v.df; v.gp0 = v.gp;
      v.st = Math.max(1.24, v.st * this.hairSoft.st); v.df = clamp(Math.max(this.hairSoft.df, v.df), 0, 0.93); v.gp = Math.max(v.gp, this.hairSoft.gp);
      if (!(v.g.lengthSq() > 0.5)) v.g.set(0, -1, 0);
      v.s.stiffness = v.st; v.s.dragForce = v.df; v.s.gravityPower = v.gp; v.s.gravityDir.copy(v.g);
    }
    this._hairAll = [...all.values()]; this.hairFront = 0; this.hairFrontDir = null;
  }
  _applyHairBack() {
    const k = clamp(this.hairBack || 0, 0, 1), kf = clamp(this.hairFront || 0, 0, 1);
    if (!this._hairBack?.length) return;
    const kd = clamp(this.hairFall || 0, 0, 1), fd = this.hairFrontDir, hh = this.hairHang, hl = this.hairLight ? 'L' : '', key = `${hl}${k.toFixed(3)}|${kf.toFixed(3)}|${kd.toFixed(3)}|${fd ? fd.x.toFixed(2) + ',' + fd.z.toFixed(2) : ''}|${hh ? hh.x.toFixed(3) + ',' + hh.z.toFixed(3) : ''}`;
    if (key === this._hairKey) return;
    this._hairKey = key; this._hairBackK = k;
    for (const h of this._hairAll || []) { h.s.gravityDir.copy(h.g); h.s.gravityPower = h.gp; h.s.stiffness = h.st; h.s.dragForce = h.df; }
    // hairLight: the earlier, lighter baseline (the replay tilt peek was approved with it: short, light bangs off the eye)
    if (this.hairLight) for (const h of this._hairAll || []) { h.s.stiffness = h.st0 * 0.55; h.s.dragForce = Math.max(0.16, h.df0 * 0.7); h.s.gravityPower = Math.max(h.gp0, 0.12); }
    if (k > 0) {
      const back = this._tmp.hb || (this._tmp.hb = new V3());
      back.set(0, -0.4, -1).normalize().applyQuaternion(this.root.getWorldQuaternion(this._tmp.hbq || (this._tmp.hbq = new Q())));
      for (const h of this._hairBack) { h.s.gravityDir.copy(h.g).lerp(back, k).normalize(); h.s.gravityPower = h.gp + 0.8 * k; h.s.stiffness = h.st * (1 + 0.8 * k); }
    }
    // hairFront: heavy, loose, falling forward (towards hairFrontDir, default her front) and down, over her face
    if (kf > 0) {
      const fr = this._tmp.hf || (this._tmp.hf = new V3());
      if (fd) fr.set(fd.x, 0, fd.z).normalize(); else fr.set(0, 0, 1).applyQuaternion(this.root.getWorldQuaternion(this._tmp.hbq || (this._tmp.hbq = new Q())));
      fr.multiplyScalar(0.55).add(this._tmp.hd || (this._tmp.hd = new V3(0, -1, 0))).normalize();
      for (const h of this._hairAll) { h.s.gravityDir.copy(h.g).lerp(fr, kf).normalize(); h.s.gravityPower = h.gp + 1.6 * kf; h.s.stiffness = h.st * (1 - 0.88 * kf); h.s.dragForce = h.df + (Math.max(0.6, h.df) - h.df) * kf; }
    }
    // hairFall: straight down, loose (a head turned past the neck: the hair hangs, it does not stick out)
    if (kd > 0) {
      const dn = this._tmp.hd2 || (this._tmp.hd2 = new V3(0, -1, 0));
      for (const h of this._hairAll) { h.s.gravityDir.lerp(dn, kd).normalize(); h.s.gravityPower = Math.max(h.s.gravityPower, (this.hairLight ? Math.max(h.gp0, 0.12) : h.gp) + 1.4 * kd); h.s.stiffness = h.s.stiffness * (1 - 0.85 * kd); h.s.dragForce = h.s.dragForce + (Math.max(0.6, h.s.dragForce) - h.s.dragForce) * kd; }
    }
    // hairHang {x, z}: she hangs upside down. Her hair has to fall the other way from its rest shape: almost no
    // stiffness, heavy, very damped (wet: it slides and hangs, no rebound); x/z: a slow drift of the pull (a sway)
    if (hh) {
      const dn = this._tmp.hd3 || (this._tmp.hd3 = new V3());
      for (const h of this._hairAll) { h.s.gravityDir.copy(dn.set(hh.x, -1, hh.z).normalize()); h.s.gravityPower = h.gp + 2.2; h.s.stiffness = h.st * 0.03; h.s.dragForce = Math.max(0.8, h.df); }
    }
    for (const h of this._hairAll) (h.dirSet || (h.dirSet = new V3())).copy(h.s.gravityDir);
  }
  // idle life in the hair: the air of the room and her breathing move it a little all the time (a slow, uneven drift of
  // its gravity, stronger on the long back chains), so it is never a still shell between head moves
  _hairAir(dt) {
    if (!this._hairAll?.length || this.frozen) return;
    const t = (this._hairT = (this._hairT || 0) + dt), br = (this.br?.ph ?? t / 4.2) * 6.2832;
    const wx = 0.055 * Math.sin(t * 0.61) + 0.03 * Math.sin(t * 1.37 + 1.1) + 0.014 * Math.sin(br);
    const wz = 0.035 * Math.sin(t * 0.47 + 2.0) + 0.02 * Math.sin(t * 1.13) + 0.02 * Math.sin(br + 0.6);
    const k = this.hairAirK ?? 1;
    for (const h of this._hairAll) {
      if (!h.dirSet) continue;
      h.s.gravityDir.copy(h.dirSet); h.s.gravityDir.x += wx * k; h.s.gravityDir.z += wz * k; h.s.gravityDir.normalize();
    }
  }

  // ---------- silhouettes: her mesh baked into a standing pose (no skinning, no IK) ----------
  // variant: { tilt, nod, armsOut } in radians. Returns one merged BufferGeometry (positions + normals), world space,
  // feet at y=0, facing +Z. Leaves her own pose untouched.
  bakeStanding(variant = {}) {
    const H = this.vrm.humanoid, names = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'leftHand', 'rightHand'];
    const saved = names.map((n) => [n, this.nb(n).quaternion.clone()]), hip = this.nb('hips').position.clone();
    const E = (x, y, z) => new Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    for (const n of names) this.nb(n).quaternion.identity();
    this.nb('hips').position.copy(this.hipRest);
    const out = variant.armsOut || 0;
    this.nb('leftUpperArm').quaternion.copy(E(0, 0, -1.28 + out)); this.nb('rightUpperArm').quaternion.copy(E(0, 0, 1.28 - out));
    this.nb('leftLowerArm').quaternion.copy(E(0, -0.12, 0)); this.nb('rightLowerArm').quaternion.copy(E(0, 0.12, 0));
    this.nb('neck').quaternion.copy(E((variant.nod || 0) * 0.4, 0, (variant.tilt || 0) * 0.4));
    this.nb('head').quaternion.copy(E((variant.nod || 0) * 0.6, 0, (variant.tilt || 0) * 0.6));
    H.update(); this.vrm.springBoneManager?.reset(); this.vrm.scene.updateMatrixWorld(true);
    const P = [], N = [], C = [], G = [], v = new V3(), n = new V3(), nm = new THREE.Matrix3();
    // per-part colour (her, not a cut-out: pale face, dark long hair, grey T-shirt) and glow (the eye catch-lights)
    const sock = !!variant.sockets;
    const tone = (name) => {
      if (sock && /Highlight|EyeWhite|EyeIris/.test(name)) return [[0.035, 0.03, 0.035], 0];
      if (sock && /Eyeline|Eyelash/.test(name)) return [[0.05, 0.04, 0.045], 0];
      if (/Highlight/.test(name)) return [[0.9, 0.92, 0.95], 1];
      if (/EyeWhite/.test(name)) return [[0.62, 0.62, 0.64], 0.12];
      if (/EyeIris/.test(name)) return [[0.12, 0.08, 0.06], 0];
      if (/Eyeline|Eyelash|Brow/.test(name)) return [[0.1, 0.07, 0.06], 0];
      if (/Mouth/.test(name)) return [[0.55, 0.4, 0.4], 0];
      if (/HAIR|Hair/.test(name)) return [[0.2, 0.12, 0.09], 0];
      if (/SKIN|Face|Body/.test(name)) return [[0.86, 0.79, 0.76], 0];
      if (/CLOTH|Tops|Bottoms|Shoes|Accessory/.test(name)) return [[0.42, 0.44, 0.47], 0];
      return [[0.3, 0.3, 0.32], 0];
    };
    const lin = (c) => c.map((x) => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4))); // the tones above are sRGB
    this.vrm.scene.traverse((o) => {
      if (!o.isSkinnedMesh || o.userData.wwFillCopy) return; // (not the dark hair under-copies of stage.js)
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (/Outline/.test(m?.name || '')) return;
      const [col0, glow] = tone(m?.name || ''), col = lin(col0);
      const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, idx = g.index;
      const verts = new Float32Array(pos.count * 3), norms = new Float32Array(pos.count * 3);
      nm.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); verts.set([v.x, v.y, v.z], i * 3);
        if (nor) { n.fromBufferAttribute(nor, i); norms.set([n.x, n.y, n.z], i * 3); }
      }
      const list = idx ? idx.array : [...Array(pos.count).keys()];
      for (let k = 0; k < list.length; k++) { const i = list[k]; P.push(verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]); N.push(norms[i * 3], norms[i * 3 + 1], norms[i * 3 + 2]); C.push(col[0], col[1], col[2]); G.push(glow); }
    });
    for (const [nme, q] of saved) this.nb(nme).quaternion.copy(q);
    this.nb('hips').position.copy(hip); H.update(); this.vrm.springBoneManager?.reset(); this.vrm.scene.updateMatrixWorld(true);
    let geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    geo.setAttribute('aGlow', new THREE.Float32BufferAttribute(G, 1));
    try { geo = mergeVertices(geo, 1e-4); } catch (e) { /* stays faceted */ } // welded: smooth shading, a body not a paper model
    geo.computeVertexNormals();
    return geo;
  }

  // scale the model's emissive (hair tips glow in the dark otherwise)
  setGlow(k) {
    this.vrm.scene.traverse((o) => { if (!o.isMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (m.uniforms?.emissiveIntensity && !m.userData.realEye) { m.userData.e0 ??= m.uniforms.emissiveIntensity.value; m.uniforms.emissiveIntensity.value = m.userData.e0 * k; } } });
  }

  setIrisTexture(tex) {
    const m = this.mats.iris; if (!m || !this.irisTex0) return;
    const t = tex || this.irisTex0.map;
    m.map = t; if ('shadeMultiplyTexture' in m) m.shadeMultiplyTexture = tex || this.irisTex0.shade;
    if (this.highlightMesh) this.highlightMesh.visible = !tex;
  }
  // irises a little too big and a little too far apart (scareFace): each disc of the current iris map redrawn scaled
  // about a centre pushed outward by spread (UV). null restores the map it replaced.
  // pupil < 1: pinpoint. The pupil (and the window caught in it) shrinks to that fraction, the iris fibres stretch in
  // to meet it and catch a little more light, so even at stream size the eye reads paler, drugged, fixed.
  // fill: what shows round a shrunken iris: default black (as before), a colour, or 'cut' (transparent + alpha cutout on the
  // iris material, so her own sclera shows through and there is no painted patch to give it away)
  // tone: iris brightness (default: pinpoint lifts the fibres, otherwise 1); < 1 darker, a dead stare
  setIrisWarp(scale = null, spread = 0, pupil = 1, fill = null, tone = null, cap = null) {
    const m = this.mats.iris; if (!m) return;
    this._irisArgs = scale ? [scale, spread, pupil, fill, tone, cap] : null; // what is on now (a cut-in saves and puts it back)
    if (!scale) { if (this._irisWarp) { m.map = this._irisWarp.map; if ('shadeMultiplyTexture' in m) m.shadeMultiplyTexture = this._irisWarp.shade; m.alphaTest = this._irisWarp.at; this._irisWarp = null; m.needsUpdate = true; } return; }
    const base = this._irisWarp ? this._irisWarp.map : m.map, img = base?.image; if (!img || !(img.width || img.naturalWidth)) return;
    const key = `${base.uuid}:${scale}:${spread}:${pupil}:${fill}:${tone}:${cap}`;
    this._warpCache = this._warpCache || new Map();
    let t = this._warpCache.get(key);
    if (!t) {
      const W = Math.min(2048, img.width || img.naturalWidth), H = Math.round(W * ((img.height || img.naturalHeight) / (img.width || img.naturalWidth)));
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
      c.drawImage(img, 0, 0, W, H);
      // EyeIris_00 layout: one disc (u .640-.857, v .264-.755) shared by both eyes, UV-mirrored, so one shift in u
      // moves the two irises apart (or together, for a negative spread)
      const IW = img.width || img.naturalWidth, IH = img.height || img.naturalHeight, uc = 0.7485, vc = 0.51, ru = 0.125, rv = 0.28;
      if (fill === 'cut') c.clearRect((uc - ru) * W, (vc - rv) * H, 2 * ru * W, 2 * rv * H);
      else { c.fillStyle = fill || '#000'; c.fillRect((uc - ru) * W, (vc - rv) * H, 2 * ru * W, 2 * rv * H); }
      const nu = uc + spread;
      c.save();
      if (fill) { c.beginPath(); c.ellipse(nu * W, vc * H, ru * scale * W * 0.975, rv * scale * H * 0.975, 0, 0, Math.PI * 2); c.clip(); } // keep the thin limbal ring, drop the black corners
      c.drawImage(img, (uc - ru) * IW, (vc - rv) * IH, 2 * ru * IW, 2 * rv * IH, (nu - ru * scale) * W, (vc - rv * scale) * H, 2 * ru * scale * W, 2 * rv * scale * H);
      c.restore();
      if (pupil !== 1 || tone != null || cap != null) {
        const dx = Math.round((nu - ru * scale) * W), dy = Math.round((vc - rv * scale) * H), dw = Math.round(2 * ru * scale * W), dh = Math.round(2 * rv * scale * H);
        const src = c.getImageData(dx, dy, dw, dh), dst = c.createImageData(dw, dh), S = src.data, D = dst.data;
        const P0 = 0.34, P1 = P0 * pupil, RI = 0.86; // pupil radius, its new radius, where the fibres end (the dark limbal ring stays)
        for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
          const nx = ((x + 0.5) / dw) * 2 - 1, ny = ((y + 0.5) / dh) * 2 - 1, r = Math.hypot(nx, ny), o = (y * dw + x) * 4;
          let sx = x, sy = y, lift = 1;
          if (r < RI) {
            const sr = r < P1 ? (r * P0) / P1 : P0 + ((r - P1) * (RI - P0)) / (RI - P1), f = r > 1e-6 ? sr / r : 0;
            sx = Math.min(dw - 1, Math.max(0, Math.round(((nx * f + 1) / 2) * dw - 0.5))); sy = Math.min(dh - 1, Math.max(0, Math.round(((ny * f + 1) / 2) * dh - 0.5)));
            lift = r < P1 ? (pupil < 1 ? 0.8 : 0.55) : tone ?? (pupil < 1 ? 1 + 0.55 * Math.min(1, (r - P1) / 0.08) : 1);
          }
          const so = (sy * dw + sx) * 4;
          if (cap != null && r < 1) { const L = (0.3 * S[so] + 0.59 * S[so + 1] + 0.11 * S[so + 2]) * lift; if (L > cap) lift *= cap / L; } // no glint anywhere in it
          D[o] = Math.min(255, S[so] * lift * 1.04); D[o + 1] = Math.min(255, S[so + 1] * lift); D[o + 2] = Math.min(255, S[so + 2] * lift * 0.94); D[o + 3] = S[so + 3];
        }
        c.putImageData(dst, dx, dy);
      }
      t = new THREE.CanvasTexture(cv); t.flipY = base.flipY; t.colorSpace = base.colorSpace; t.wrapS = base.wrapS; t.wrapT = base.wrapT;
      this._warpCache.set(key, t);
    }
    if (!this._irisWarp) this._irisWarp = { map: m.map, shade: m.shadeMultiplyTexture, at: m.alphaTest };
    m.map = t; if ('shadeMultiplyTexture' in m) m.shadeMultiplyTexture = t;
    m.alphaTest = fill === 'cut' ? 0.5 : this._irisWarp.at; m.needsUpdate = true;
  }
  // ---------- real eyes ----------
  // The photographed iris (same UV layout as EyeIris_00) goes into her eye sockets, and the rest of the eye is
  // made to match it: a sclera that is not paper white (grey, pink at the corners, veins), a wet sheen that
  // stays put while the eye turns, the catch-light kept bright in the dark, and for blood 1..3 the blood of the
  // nickname picture: the waterline reddening, a drop, then a run down the cheek. The blood is painted into the
  // face texture along the real surface of the lower lid, so it is skinned, shaded and blinks with her.
  // Same entry point for the short flash (blood 0) and the persistent mode so they never fight.
  setRealEyes(tex, blood = 0) {
    const key = tex ? `${tex.uuid}:${blood}` : '';
    if (key === this._realKey) return; this._realKey = key;
    const fp = this._faceParts();
    if (!tex) {
      this.setIrisTexture(null);
      for (const k of ['skin', 'white', 'iris']) {
        const m = fp[k + 'Mat'], o = fp.orig?.[k]; if (!m || !o) continue;
        if (k !== 'iris') { m.map = o.map; m.shadeMultiplyTexture = o.shadeMultiplyTexture; }
        m.emissiveMap = o.emissiveMap; m.matcapTexture = o.matcapTexture; m.rimLightingMixFactor = o.rim; m.emissive.copy(o.em); m.uniforms.emissiveIntensity.value = o.e;
        m.userData.realEye = false; m.needsUpdate = true;
      }
      if (this._reflText) { if (this._reflTex) { this._reflTex.dispose(); this._reflTex = null; } this._applyIrisEmissive(); }
      return;
    }
    try {
      const look = this._realEyeLook(tex, blood);
      this.setIrisTexture(tex);
      const im = fp.irisMat, wm = fp.whiteMat, sm = fp.skinMat;
      if (im) {
        if (this._reflTex) { this._reflTex.dispose(); this._reflTex = null; }
        this._applyIrisEmissive();
        if (blood >= 4) {
          // Dead abyssal pinpoint iris in Ju-On / Gonjiam mode: extinguish bright catch-light emissive completely!
          im.emissiveMap = null;
          im.emissive.setRGB(0, 0, 0);
          if (im.uniforms?.emissiveIntensity) im.uniforms.emissiveIntensity.value = 0;
          im.needsUpdate = true;
        }
      }
      if (wm) {
        wm.map = look.whiteTex; wm.shadeMultiplyTexture = look.whiteTex; wm.matcapTexture = this._wetMatcap();
        wm.matcapFactor.setRGB(blood >= 4 ? 0.46 : 0.36, blood >= 4 ? 0.50 : 0.38, blood >= 4 ? 0.58 : 0.42);
        if (blood >= 4) {
          // Cold monitor-lit gleaming sclera contrast against her dimmed shadowed skin (never dimmed to muddy grey!)
          wm.emissiveMap = look.whiteTex;
          wm.emissive.setRGB(0.86, 0.90, 0.98);
          if (wm.uniforms?.emissiveIntensity) wm.uniforms.emissiveIntensity.value = 0.28;
        }
        wm.rimLightingMixFactor = 0; wm.userData.realEye = true; wm.needsUpdate = true;
      }
      if (sm) { sm.map = look.skinTex || fp.orig.skin.map; sm.shadeMultiplyTexture = look.skinTex || fp.orig.skin.shadeMultiplyTexture; sm.needsUpdate = true; }
    } catch (e) { console.warn('realEyes', e); this.setIrisTexture(tex); }
  }
  // ---------- scareFace pieces ----------
  // void eyes: black sclera, black iris, a tiny white pupil that glows
  setVoidEyes(on) {
    const fp = this._faceParts(), im = fp.irisMat, wm = fp.whiteMat; if (!im || !wm) return;
    if (on) {
      if (!fp.voidLook) {
        const mk = (cv) => { const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; return t; };
        const ic = document.createElement('canvas'); ic.width = 1024; ic.height = 512; const c = ic.getContext('2d');
        c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 512);
        for (const u of [0.2515, 0.7485]) {
          const g = c.createRadialGradient(u * 1024, 0.5 * 512, 0, u * 1024, 0.5 * 512, 15); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = g; c.beginPath(); c.arc(u * 1024, 0.5 * 512, 15, 0, Math.PI * 2); c.fill();
        }
        const wc = document.createElement('canvas'); wc.width = 64; wc.height = 32; const w = wc.getContext('2d'); w.fillStyle = '#050506'; w.fillRect(0, 0, 64, 32);
        fp.voidLook = { iris: mk(ic), white: mk(wc) };
      }
      const L = fp.voidLook;
      im.map = L.iris; im.shadeMultiplyTexture = L.iris; im.emissiveMap = L.iris; im.emissive.setRGB(1, 1, 1); im.uniforms.emissiveIntensity.value = 1.1; im.userData.realEye = true; im.needsUpdate = true;
      wm.map = L.white; wm.shadeMultiplyTexture = L.white; wm.matcapTexture = null; wm.needsUpdate = true;
      if (this.highlightMesh) this.highlightMesh.visible = false;
      this._voidOn = true;
    } else if (this._voidOn) {
      this._voidOn = false;
      for (const k of ['white', 'iris']) {
        const m = fp[k + 'Mat'], o = fp.orig[k];
        m.map = o.map; m.shadeMultiplyTexture = o.shadeMultiplyTexture; m.emissiveMap = o.emissiveMap; m.matcapTexture = o.matcapTexture; m.rimLightingMixFactor = o.rim; m.emissive.copy(o.em); m.uniforms.emissiveIntensity.value = o.e; m.userData.realEye = false; m.needsUpdate = true;
      }
      if (this.highlightMesh) this.highlightMesh.visible = true;
      this._realKey = ''; // the caller re-applies real eyes / reflection if they are on
      if (this._reflText) this._applyIrisEmissive();
    }
  }
  // tears: black streaks from both lower lids, painted on the real surface like the blood (no gore: ink-black)
  setTears(on) {
    const fp = this._faceParts(), sm = fp.skinMat; if (!sm) return;
    if (!on) { if (this._tearsOn) { this._tearsOn = false; sm.map = this._skinUnder?.map || fp.orig.skin.map; sm.shadeMultiplyTexture = this._skinUnder?.shade || fp.orig.skin.shadeMultiplyTexture; sm.needsUpdate = true; } return; }
    if (!this._tearsOn) this._skinUnder = { map: sm.map, shade: sm.shadeMultiplyTexture };
    if (!fp.tearTex) {
      const geo = this._eyeGeometry(), R = makeRng(0x7ea5);
      const simg = fp.orig.skin.map.image, SW = 2048, SH = Math.round(2048 * (simg.height / simg.width)), scv = document.createElement('canvas'); scv.width = SW; scv.height = SH;
      const s = scv.getContext('2d'); s.drawImage(simg, 0, 0, SW, SH);
      const suv = (e, x, y) => { const h = e.skinAt(x, y); return h ? [h.u * SW, h.v * SH] : null; };
      const pxPerM = (e, x, y) => { const a = suv(e, x, y), b = suv(e, x, y - 0.002); return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.002 : 4000; };
      for (const e of Object.values(geo.eyes)) {
        // the lower lid darkened, then two or three runs of different lengths
        const wl = []; for (let x = e.xin; (x - e.xout) * e.inward > 0; x -= e.inward * e.R / 24) { const p = suv(e, x, e.lid(x) - e.R * 0.02); if (p) wl.push(p); }
        const k0 = pxPerM(e, e.cx, e.lid(e.cx));
        if (wl.length > 1) { s.lineCap = 'round'; s.lineJoin = 'round'; s.strokeStyle = 'rgba(6,6,8,0.85)'; s.lineWidth = k0 * 0.0016; s.beginPath(); wl.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); s.stroke(); }
        for (const [off, len, wid] of [[0.15, 0.055, 0.0026], [-0.35, 0.036, 0.0018], [0.55, 0.026, 0.0014]]) {
          const x0 = e.cx + e.inward * e.R * off, yTop = e.lid(x0) - e.R * 0.02, steps = Math.round(len / 0.0008);
          let xd = x0; const pts = [];
          for (let i = 0; i <= steps; i++) { const u = i / steps, y = yTop - u * len; xd += (R() - 0.5) * 0.0003; const p = suv(e, xd, y); if (!p) break; pts.push({ p, w: wid * (1 - u * 0.55) * pxPerM(e, xd, y) }); }
          s.strokeStyle = 'rgba(4,4,6,0.92)'; s.lineCap = 'round';
          for (let i = 1; i < pts.length; i++) { s.lineWidth = pts[i].w; s.beginPath(); s.moveTo(pts[i - 1].p[0], pts[i - 1].p[1]); s.lineTo(pts[i].p[0], pts[i].p[1]); s.stroke(); }
        }
      }
      const t = new THREE.CanvasTexture(scv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; fp.tearTex = t;
    }
    sm.map = fp.tearTex; sm.shadeMultiplyTexture = fp.tearTex; sm.needsUpdate = true; this._tearsOn = true;
  }
  // eyeReflect(): tiny mirrored text in the catch-light, as if her eyes reflect your screen
  setEyeReflect(text) {
    this._reflText = text || null;
    if (this._reflTex) { this._reflTex.dispose(); this._reflTex = null; }
    this._applyIrisEmissive();
  }
  _applyIrisEmissive() {
    const fp = this._faceParts(), im = fp.irisMat; if (!im) return;
    const real = !!this._realKey, base = real ? fp.looks.catch : null;
    if (this._reflText && !this._reflTex) {
      const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
      c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
      if (base?.image) c.drawImage(base.image, 0, 0, W, H);
      for (const u of [0.2515, 0.7485]) {
        c.save(); c.translate(u * W, 0.475 * H); c.scale(u < 0.5 ? 1 : -1, 1); // the two irises are UV-mirrored: both must read reversed
        let fs = 30; c.font = `600 ${fs}px "Noto Sans SC", "PingFang SC", sans-serif`;
        const w0 = c.measureText(this._reflText).width; if (w0 > 96) { fs = Math.max(9, fs * 96 / w0); c.font = `600 ${fs}px "Noto Sans SC", "PingFang SC", sans-serif`; }
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = 'rgba(30,34,44,0.9)'; c.fillRect(-52, -fs * 0.75, 104, fs * 1.5); // the little screen it is on
        c.fillStyle = '#e8eeff'; c.fillText(this._reflText, 0, 0);
        c.restore();
      }
      const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; this._reflTex = t;
    }
    const map = this._reflTex || base || null;
    if (map) { im.emissiveMap = map; im.emissive.setRGB(1, 1, 1); im.uniforms.emissiveIntensity.value = real ? 0.55 : 0.75; im.userData.realEye = true; }
    else { const o = fp.orig.iris; im.emissiveMap = o.emissiveMap; im.emissive.copy(o.em); im.uniforms.emissiveIntensity.value = o.e; im.userData.realEye = false; }
    im.needsUpdate = true;
  }
  _faceParts() {
    if (this._fp) return this._fp;
    const fp = {};
    this.vrm.scene.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        if (/Outline/.test(m.name)) continue;
        if (/^Face_00_SKIN/.test(m.name) && !fp.skin) { fp.skin = o; fp.skinMat = m; }
        if (/^EyeWhite/.test(m.name) && !fp.white) { fp.white = o; fp.whiteMat = m; }
        if (/^EyeIris/.test(m.name) && !fp.iris) { fp.iris = o; fp.irisMat = m; }
      }
    });
    const keep = (m) => m && { map: m.map, shadeMultiplyTexture: m.shadeMultiplyTexture, emissiveMap: m.emissiveMap, matcapTexture: m.matcapTexture, rim: m.rimLightingMixFactor, em: m.emissive.clone(), e: m.uniforms.emissiveIntensity.value };
    fp.orig = { skin: keep(fp.skinMat), white: keep(fp.whiteMat), iris: keep(fp.irisMat) };
    fp.looks = {};
    return (this._fp = fp);
  }
  // front-view (head space) projection of a mesh: positions as skinned now, with all morphs at rest
  _headProj(mesh) {
    const head = this.nb('head'); head.updateWorldMatrix(true, false); mesh.updateWorldMatrix(true, false);
    const toHead = head.matrixWorld.clone().invert(), M = new THREE.Matrix4().multiplyMatrices(toHead, mesh.matrixWorld);
    const g = mesh.geometry, pos = g.attributes.position, n = pos.count, P = new Float32Array(n * 3), v = new V3();
    const inf = mesh.morphTargetInfluences, keep = inf ? Array.from(inf) : null; if (inf) inf.fill(0);
    if (mesh.isSkinnedMesh) mesh.skeleton.update();
    for (let i = 0; i < n; i++) { mesh.getVertexPosition(i, v); v.applyMatrix4(M); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
    if (inf) for (let i = 0; i < inf.length; i++) inf[i] = keep[i];
    const tris = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i);
    // bounding boxes and a uniform grid for quick lookups
    const nt = tris.length / 3, bb = new Float32Array(nt * 4);
    let gx0 = Infinity, gx1 = -Infinity, gy0 = Infinity, gy1 = -Infinity;
    for (let t = 0; t < nt; t++) {
      const a = tris[t * 3] * 3, b = tris[t * 3 + 1] * 3, c = tris[t * 3 + 2] * 3;
      bb[t * 4] = Math.min(P[a], P[b], P[c]); bb[t * 4 + 1] = Math.max(P[a], P[b], P[c]); bb[t * 4 + 2] = Math.min(P[a + 1], P[b + 1], P[c + 1]); bb[t * 4 + 3] = Math.max(P[a + 1], P[b + 1], P[c + 1]);
      gx0 = Math.min(gx0, bb[t * 4]); gx1 = Math.max(gx1, bb[t * 4 + 1]); gy0 = Math.min(gy0, bb[t * 4 + 2]); gy1 = Math.max(gy1, bb[t * 4 + 3]);
    }
    const G = 64, cells = Array.from({ length: G * G }, () => []), sx = G / Math.max(1e-6, gx1 - gx0), sy = G / Math.max(1e-6, gy1 - gy0);
    for (let t = 0; t < nt; t++) {
      const i0 = clamp(Math.floor((bb[t * 4] - gx0) * sx), 0, G - 1), i1 = clamp(Math.floor((bb[t * 4 + 1] - gx0) * sx), 0, G - 1);
      const j0 = clamp(Math.floor((bb[t * 4 + 2] - gy0) * sy), 0, G - 1), j1 = clamp(Math.floor((bb[t * 4 + 3] - gy0) * sy), 0, G - 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells[j * G + i].push(t);
    }
    return { P, uv: g.attributes.uv, tris, bb, nt, grid: { G, cells, gx0, gy0, sx, sy } };
  }
  // frontmost surface point of a projected mesh at head-space (x, y): its z and uv
  _hit(pr, x, y) {
    const { P, uv, tris, bb, grid: gr } = pr; let best = null;
    const gi = Math.floor((x - gr.gx0) * gr.sx), gj = Math.floor((y - gr.gy0) * gr.sy);
    if (gi < 0 || gj < 0 || gi >= gr.G || gj >= gr.G) return null;
    for (const t of gr.cells[gj * gr.G + gi]) {
      if (x < bb[t * 4] || x > bb[t * 4 + 1] || y < bb[t * 4 + 2] || y > bb[t * 4 + 3]) continue;
      const a = tris[t * 3], b = tris[t * 3 + 1], c = tris[t * 3 + 2];
      const ax = P[a * 3], ay = P[a * 3 + 1], bx = P[b * 3], by = P[b * 3 + 1], cx = P[c * 3], cy = P[c * 3 + 1];
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-14) continue;
      const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
      const z = l1 * P[a * 3 + 2] + l2 * P[b * 3 + 2] + l3 * P[c * 3 + 2];
      if (best && z <= best.z) continue;
      best = { z, u: l1 * uv.getX(a) + l2 * uv.getX(b) + l3 * uv.getX(c), v: l1 * uv.getY(a) + l2 * uv.getY(b) + l3 * uv.getY(c) };
    }
    return best;
  }
  // where each eye is, in head space: iris centre and radius, the lower-lid edge, the two corners
  _eyeGeometry() {
    const fp = this._faceParts(); if (fp.geo) return fp.geo;
    const skin = this._headProj(fp.skin), iris = this._headProj(fp.iris), white = this._headProj(fp.white);
    const eyes = {};
    for (const side of ['L', 'R']) {
      // iris vertices of this eye (her left eye is at +x in head space)
      let n = 0, cx = 0, cy = 0, cz = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < iris.P.length; i += 3) { const x = iris.P[i]; if ((side === 'L') !== (x > 0)) continue; cx += x; cy += iris.P[i + 1]; cz += iris.P[i + 2]; n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, iris.P[i + 1]); y1 = Math.max(y1, iris.P[i + 1]); }
      if (!n) continue; cx /= n; cy /= n; cz /= n;
      const R = Math.max(x1 - x0, y1 - y0) / 2, zMin = cz - 0.03;
      const skinAt = (x, y) => { const h = this._hit(skin, x, y); return h && h.z > zMin ? h : null; };
      // the lower-lid edge under x: the eye opening is skin-free, the cheek below is skin (binary search)
      const lidCache = new Map();
      const lid = (x) => {
        const key = Math.round(x * 2e5); if (lidCache.has(key)) return lidCache.get(key);
        let y;
        if (skinAt(x, cy)) y = cy; else if (!skinAt(x, cy - 3 * R)) y = cy - R;
        else { let lo = cy, hi = cy - 3 * R; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (skinAt(x, m)) hi = m; else lo = m; } y = hi; }
        lidCache.set(key, y); return y;
      };
      const inward = side === 'L' ? -1 : 1; // towards the nose
      const corner = (dir) => { for (let x = cx; Math.abs(x - cx) < 4 * R; x += dir * R / 50) if (skinAt(x, cy - R * 0.25)) return x; return cx + dir * 2 * R; };
      eyes[side] = { cx, cy, cz, R, inward, lid, xin: corner(inward), xout: corner(-inward), skinAt, whiteAt: (x, y) => this._hit(white, x, y) };
    }
    fp.geo = { eyes, skin, white };
    return fp.geo;
  }
  _wetMatcap() {
    if (this._wetMC) return this._wetMC;
    // reflection of a dark room in a wet surface: almost nothing, a soft window of screen light up and to the
    // side, a faint broad sheen. Drawn for the sphere-uv the MToon matcap uses.
    const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, S, S);
    const g = c.createRadialGradient(S * 0.5, S * 0.42, 0, S * 0.5, S * 0.42, S * 0.5); g.addColorStop(0, 'rgba(120,130,150,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, S, S);
    c.save(); c.translate(S * 0.66, S * 0.3); c.rotate(-0.12); c.filter = 'blur(3px)'; c.fillStyle = 'rgba(205,218,255,0.95)'; c.fillRect(-S * 0.07, -S * 0.045, S * 0.14, S * 0.09); c.restore();
    c.filter = 'none';
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return (this._wetMC = t);
  }
  _realEyeLook(tex, blood) {
    const fp = this._faceParts(), k = `${tex.uuid}:${blood}`; if (fp.looks[k]) return fp.looks[k];
    const geo = this._eyeGeometry(), R = makeRng(0x5eed + blood * 77);
    const mk = (cv) => { const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    // --- catch-light: the bright reflection already in the photo, kept bright in the dark
    let catchTex = fp.looks.catch;
    if (!catchTex) {
      const img = tex.image, w = img.width || 1024, h = img.height || 512, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
      c.drawImage(img, 0, 0, w, h); const d = c.getImageData(0, 0, w, h), a = d.data;
      for (let i = 0; i < a.length; i += 4) { const l = (0.3 * a[i] + 0.55 * a[i + 1] + 0.15 * a[i + 2]) / 255, e = Math.max(0, Math.min(1, (l - 0.42) / 0.3)); a[i] = a[i + 1] = a[i + 2] = Math.round(255 * e * e); a[i + 3] = 255; }
      c.putImageData(d, 0, 0); catchTex = fp.looks.catch = mk(cv);
    }
    // --- sclera
    const isJuon4 = blood >= 4;
    const bEff = Math.min(3, blood);
    const wimg = fp.orig.white.map.image, WW = wimg.width, WH = wimg.height, wcv = document.createElement('canvas'); wcv.width = WW; wcv.height = WH;
    const w = wcv.getContext('2d'); w.drawImage(wimg, 0, 0, WW, WH);
    w.globalCompositeOperation = 'multiply'; w.fillStyle = isJuon4 ? 'rgb(236,236,242)' : 'rgb(226,220,216)'; w.fillRect(0, 0, WW, WH); w.globalCompositeOperation = 'source-over';
    const wuv = (e, x, y) => { const h = e.whiteAt(x, y); return h ? [h.u * WW, h.v * WH] : null; };
    for (const e of Object.values(geo.eyes)) {
      const C = wuv(e, e.cx, e.cy), I = wuv(e, e.xin - e.inward * e.R * 0.08, e.cy - e.R * 0.2), O = wuv(e, e.xout + e.inward * e.R * 0.1, e.cy - e.R * 0.15);
      if (!C) continue;
      const corners = [[I, 1], [O, isJuon4 ? 0.88 : 0.55]];
      for (const [P0, kk] of corners) {
        if (!P0) continue;
        const dx = C[0] - P0[0], dy = C[1] - P0[1], L = Math.hypot(dx, dy);
        const g = w.createRadialGradient(P0[0], P0[1], 0, P0[0], P0[1], L * (isJuon4 ? 0.62 : 0.55));
        g.addColorStop(0, isJuon4 ? `rgba(176,34,38,${0.74 * kk})` : `rgba(196,96,92,${0.62 * kk})`);
        g.addColorStop(0.5, isJuon4 ? `rgba(190,72,76,${0.30 * kk})` : `rgba(205,130,124,${0.25 * kk})`);
        g.addColorStop(1, 'rgba(210,150,150,0)');
        w.fillStyle = g; w.fillRect(P0[0] - L, P0[1] - L, 2 * L, 2 * L);
        // veins: crisp, branching arterial capillaries reaching toward the shrunken pinpoint iris
        const nV = Math.round((isJuon4 ? 17 : (3 + bEff * 3)) * kk + 1);
        for (let v = 0; v < nV; v++) {
          let x = P0[0] + (R() - 0.5) * L * 0.22, y = P0[1] + (R() - 0.5) * L * (isJuon4 ? 0.48 : 0.35), ang = Math.atan2(dy, dx) + (R() - 0.5) * 1.25;
          const len = L * ((isJuon4 ? 0.48 : 0.35) + R() * 0.44 + bEff * 0.05), steps = 16;
          w.lineCap = 'round';
          for (let s = 0; s < steps; s++) {
            const u = s / steps, nx = x + Math.cos(ang) * len / steps, ny = y + Math.sin(ang) * len / steps;
            const vr = isJuon4 ? 164 : (150 + bEff * 12), vg = isJuon4 ? 12 : (30 - bEff * 6), vb = isJuon4 ? 16 : (32 - bEff * 6);
            const va = ((isJuon4 ? 0.86 : 0.45 + bEff * 0.1) * (1 - u * 0.82) * kk);
            w.strokeStyle = `rgba(${vr},${vg},${vb},${va.toFixed(3)})`;
            w.lineWidth = Math.max(0.65, ((isJuon4 ? 2.4 : 1.6 + bEff * 0.3)) * (1 - u * 0.68));
            w.beginPath(); w.moveTo(x, y); w.lineTo(nx, ny); w.stroke();
            x = nx; y = ny; ang += (R() - 0.5) * 0.48;
            if (R() < (isJuon4 ? 0.24 : 0.12)) {
              const ba = ang + (R() < 0.5 ? 0.68 : -0.68);
              w.lineWidth = isJuon4 ? 0.95 : 0.6;
              w.beginPath(); w.moveTo(x, y); w.lineTo(x + Math.cos(ba) * len * 0.18, y + Math.sin(ba) * len * 0.18); w.stroke();
            }
          }
        }
      }
      if (blood > 0) {
        // the sclera reddens; blood wells along the waterline
        const rr = 1.6 * (I ? Math.hypot(C[0] - I[0], C[1] - I[1]) : 60);
        const g = w.createRadialGradient(C[0], C[1], rr * 0.3, C[0], C[1], rr);
        g.addColorStop(0, 'rgba(170,40,40,0)'); g.addColorStop(0.7, `rgba(170,40,40,${0.06 + blood * 0.05})`); g.addColorStop(1, 'rgba(170,40,40,0)'); w.fillStyle = g; w.fillRect(C[0] - rr, C[1] - rr, 2 * rr, 2 * rr);
        w.beginPath(); let first = true;
        for (let x = e.xin; (x - e.xout) * e.inward > 0; x -= e.inward * e.R / 20) {
          const p = wuv(e, x, e.lid(x) + e.R * 0.05); if (!p) continue;
          if (first) { w.moveTo(p[0], p[1]); first = false; } else w.lineTo(p[0], p[1]);
        }
        w.strokeStyle = `rgba(120,14,16,${0.5 + blood * 0.12})`; w.lineWidth = 2 + blood * 1.4; w.stroke();
      }
    }
    const whiteTex = mk(wcv);
    // --- blood on the skin, along the real lower lid
    let skinTex = null;
    if (blood > 0) {
      const simg = fp.orig.skin.map.image, SW = 2048, SH = Math.round(2048 * (simg.height / simg.width)), scv = document.createElement('canvas'); scv.width = SW; scv.height = SH;
      const s = scv.getContext('2d'); s.drawImage(simg, 0, 0, SW, SH);
      const suv = (e, x, y) => { const h = e.skinAt(x, y); return h ? [h.u * SW, h.v * SH] : null; };
      const pxPerM = (e, x, y) => { const a = suv(e, x, y), b = suv(e, x, y - 0.002); return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.002 : 4000; };
      for (const [side, e] of Object.entries(geo.eyes)) {
        const lidBelow = (x) => e.lid(x) - e.R * 0.02;
        if (blood >= 4) {
          // Sunken dark Ju-On / Gonjiam orbital hollow directly on 3D `Face_00_SKIN` around upper/lower lid & tear duct!
          const pIn = suv(e, e.xin, e.cy), pOut = suv(e, e.xout, e.cy), pBot = suv(e, e.cx, lidBelow(e.cx));
          if (pIn && pOut && pBot) {
            const ocx = (pIn[0] + pOut[0]) * 0.5, ocy = (pIn[1] + pOut[1]) * 0.5;
            const ow = Math.hypot(pOut[0] - pIn[0], pOut[1] - pIn[1]);
            s.save();
            s.translate(ocx, ocy);
            s.scale(1, 0.72);
            const og = s.createRadialGradient(0, 0, ow * 0.34, 0, 0, ow * 0.86);
            og.addColorStop(0, 'rgba(10,7,18,0.68)');
            og.addColorStop(0.55, 'rgba(16,12,26,0.38)');
            og.addColorStop(1, 'rgba(16,12,26,0)');
            s.fillStyle = og;
            s.beginPath(); s.arc(0, 0, ow * 0.88, 0, Math.PI * 2); s.fill();
            s.restore();
          }
        }
        // waterline: a thin dark-red line hugging the lower lid
        const wl = []; for (let x = e.xin + e.inward * -e.R * 0.05; (x - e.xout) * e.inward > -e.R * 0.05; x -= e.inward * e.R / 24) { const p = suv(e, x, lidBelow(x)); if (p) wl.push(p); }
        const k0 = pxPerM(e, e.cx, lidBelow(e.cx));
        if (wl.length > 1) {
          s.lineCap = 'round'; s.lineJoin = 'round';
          s.strokeStyle = 'rgba(120,14,16,0.6)'; s.lineWidth = k0 * (0.0011 + blood * 0.0004); s.beginPath(); wl.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); s.stroke();
          s.strokeStyle = 'rgba(70,5,7,0.9)'; s.lineWidth = k0 * (0.0005 + blood * 0.00025); s.stroke();
        }
        if (blood < 2) continue;
        // the drop leaves the lid a little inside the iris centre and runs straight down the cheek
        const x0 = e.cx + e.inward * e.R * 0.22, yTop = lidBelow(x0);
        const len = blood === 2 ? 0.004 : blood >= 4 ? (side === 'R' ? 0.046 : 0.028) : (side === 'R' ? 0.05 : 0.034), steps = Math.max(8, Math.round(len / 0.0008));
        const pts = []; let xd = x0;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps, y = yTop - u * len; xd += (R() - 0.5) * 0.00025 - e.inward * 0.00004;
          const p = suv(e, xd, y); if (!p) break;
          const wm = blood === 2 ? 0.0019 * (0.6 + 0.6 * u) : 0.0027 * (1 - u * 0.5) * (0.85 + 0.3 * R()) * (u < 0.08 ? 1.25 : 1);
          pts.push({ p, w: wm * pxPerM(e, xd, y) });
        }
        if (pts.length < 2) continue;
        const draw = (col, wk) => { s.strokeStyle = col; for (let i = 1; i < pts.length; i++) { s.lineWidth = pts[i].w * wk; s.beginPath(); s.moveTo(pts[i - 1].p[0], pts[i - 1].p[1]); s.lineTo(pts[i].p[0], pts[i].p[1]); s.stroke(); } };
        s.lineCap = 'round';
        draw('rgba(128,16,18,0.55)', 1.3); draw('rgba(92,8,10,0.92)', 0.95); draw('rgba(58,4,6,0.95)', 0.5);
        const end = pts[pts.length - 1]; s.fillStyle = 'rgba(70,5,7,0.97)'; s.beginPath(); s.ellipse(end.p[0], end.p[1] + end.w * 0.25, end.w * 0.75, end.w * 0.95, 0, 0, Math.PI * 2); s.fill();
        // wet streak along one edge
        s.strokeStyle = 'rgba(200,205,215,0.32)';
        for (let i = 2; i < pts.length - 1; i++) { s.lineWidth = Math.max(1, pts[i].w * 0.16); s.beginPath(); s.moveTo(pts[i - 1].p[0] + pts[i - 1].w * 0.22, pts[i - 1].p[1]); s.lineTo(pts[i].p[0] + pts[i].w * 0.22, pts[i].p[1]); s.stroke(); }
        s.fillStyle = 'rgba(220,225,235,0.5)'; s.beginPath(); s.ellipse(end.p[0] + end.w * 0.25, end.p[1], end.w * 0.16, end.w * 0.24, 0, 0, Math.PI * 2); s.fill();
      }
      skinTex = mk(scv);
    }
    return (fp.looks[k] = { catchTex, whiteTex, skinTex });
  }

  // ---------- props ----------
  _buildProps() {
    const c = this.cfg;
    // pen: local +Y = toward the back end, tip at -Y
    const pen = new THREE.Group(); pen.name = 'pen';
    const L = 0.138, r = 0.0043;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L * 0.78, 10), toon(0x2a3654));
    body.position.y = L * 0.06; pen.add(body);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.05, r * 0.95, L * 0.16, 10), toon(0x1d2233)); grip.position.y = -L * 0.36; pen.add(grip); // -0.44L..-0.28L: meets the tip cone
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 0.95, L * 0.06, 10), toon(0xc9c9cf)); cone.rotation.x = Math.PI; cone.position.y = -L * 0.47; pen.add(cone);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, L * 0.06, 10), toon(0xd8d6dc)); cap.position.y = L * 0.47; pen.add(cap);
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.0016, L * 0.3, 0.0022), toon(0xd8d6dc)); clip.position.set(0, L * 0.3, r + 0.0008); pen.add(clip);
    for (const m of [body, grip]) pen.add(outlineOf(m, 0.0009));
    pen.userData.half = L / 2;
    this.scene.add(pen); this.pen = pen;
    // where the pen sits in the right hand (normalized hand frame: fingers -X, palm -Y, thumb +Z)
    // tripod grip, fitted to the measured 'pen' grip: pinched between the thumb and index pads ~2 cm above the tip,
    // the back end resting over the web of the thumb (it used to float on the back of the hand)
    const tip = new V3(-0.095, -0.067, 0.030), back = new V3(-0.033, 0.056, 0.030);
    const axis = back.clone().sub(tip).normalize();
    this.penGrip = { pos: back.clone().add(tip).multiplyScalar(0.5), q: new Q().setFromUnitVectors(new V3(0, 1, 0), axis) };
    this.penTipLocal = new V3(0, -L / 2, 0); this.penCapLocal = new V3(0, L / 2, 0);
    this.penAxisHand = axis.clone().negate(); // tip direction in the hand frame
    // pen rest on the notebook
    const nbc = c.notebook;
    this.penRest = { pos: new V3(nbc.x - 0.035, nbc.top + r, nbc.z - 0.07), q: new Q().setFromEuler(new THREE.Euler(Math.PI / 2, 0, -1.25 + nbc.rotY)) };

    // mug: origin at base centre, +Y up
    const mug = new THREE.Group(); mug.name = 'mug';
    const mr = c.mug.r, mh = c.mug.h;
    const cupMat = toon(c.mug.color);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(mr, mr * 0.95, mh, 28, 1, true), cupMat); wall.position.y = mh / 2; mug.add(wall);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(mr * 0.9, mr * 0.88, mh * 0.96, 28, 1, true), toon(0xbdb4a6, { side: THREE.BackSide })); inner.position.y = mh / 2 + mh * 0.02; mug.add(inner);
    // the underside only ever sees the desk: fake its bounce so a tilted mug is not a black disc
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(mr * 0.95, 24), toon(0xd8cfc0, { emissive: 0x4a3c30 })); bottom.rotation.x = Math.PI / 2; bottom.position.y = 0.001; mug.add(bottom);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(mr * 0.95, mr * 0.05, 6, 28), cupMat); rim.rotation.x = Math.PI / 2; rim.position.y = mh; mug.add(rim);
    const cocoa = new THREE.Mesh(new THREE.CircleGeometry(mr * 0.89, 24), toon(0x5a3424)); cocoa.rotation.x = -Math.PI / 2; cocoa.position.y = mh * 0.8; mug.add(cocoa);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(mh * 0.27, mr * 0.17, 8, 16, Math.PI * 1.2), cupMat);
    handle.rotation.z = -Math.PI * 0.6; handle.position.set(0, mh * 0.52, 0); const hp = new THREE.Group(); hp.add(handle); handle.position.x = mr * 0.95;
    hp.rotation.y = c.mug.handleYaw; hp.position.y = 0; mug.add(hp);
    mug.add(outlineOf(wall, 0.0012));
    this.cocoa = cocoa;
    this.scene.add(mug); this.mug = mug;
    this.mugRest = { pos: new V3(c.mug.x, c.desk.top, c.mug.z), q: new Q().setFromAxisAngle(new V3(0, 1, 0), 0) };
    // cup2: the second cup (S3 hot cocoa, the one she gives you: on the empty side of the desk, the 同桌 seat). The same
    // mug in another glaze, its own soft contact shadow (the drawing has no cup there to borrow one from).
    {
      const cup2 = mug.clone(true); cup2.name = 'cup2'; const mat2 = toon(0xc4ccd6);
      cup2.traverse((o) => { if (o.material === cupMat) o.material = mat2; if (o.material === cocoa.material) this.cocoa2 = o; });
      const sc = document.createElement('canvas'); sc.width = sc.height = 64; const sg = sc.getContext('2d'), gr = sg.createRadialGradient(32, 32, 4, 32, 32, 31);
      gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.32)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 64, 64);
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(mr * 3.4, mr * 3.0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2; shadow.position.set(mr * 0.35, 0.0015, mr * 0.25); shadow.renderOrder = -1; cup2.add(shadow);
      cup2.userData.shadow = shadow; cup2.visible = false; this.scene.add(cup2); this.cup2 = cup2;
    }
    // mug in the right hand: palm faces the mug, mug up along the thumb (+Z)
    this.mugGrip = { pos: new V3(-0.052, -0.030 - mr, 0.0 - mh * 0.55), q: new Q().setFromUnitVectors(new V3(0, 1, 0), new V3(0, 0, 1)) };
    this.mugCenterHand = new V3(-0.052, -0.030 - mr, 0.0);

    // phone: origin at its centre; +X across, +Y to the top edge, +Z out of the screen
    const pc0 = c.phone || {}, [PW, PH, PD] = pc0.size || [0.074, 0.158, 0.0085];
    const phone = new THREE.Group(); phone.name = 'phone';
    const rr = (w, h, r) => { const sh = new THREE.Shape(), x = -w / 2, y = -h / 2; sh.moveTo(x + r, y); sh.lineTo(x + w - r, y); sh.quadraticCurveTo(x + w, y, x + w, y + r); sh.lineTo(x + w, y + h - r); sh.quadraticCurveTo(x + w, y + h, x + w - r, y + h); sh.lineTo(x + r, y + h); sh.quadraticCurveTo(x, y + h, x, y + h - r); sh.lineTo(x, y + r); sh.quadraticCurveTo(x, y, x + r, y); return sh; };
    const bev = 0.0016;
    const pg = new THREE.ExtrudeGeometry(rr(PW - bev * 2, PH - bev * 2, 0.009), { depth: PD - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 6 });
    pg.translate(0, 0, -(PD - bev * 2) / 2); pg.computeVertexNormals();
    const pbody = new THREE.Mesh(pg, toon(0x1d2027)); phone.add(pbody);
    // screen: cool white, a feed (status bar, a picture, text lines); dark when off
    const sc = document.createElement('canvas'); sc.width = 96; sc.height = 200; const sx = sc.getContext('2d');
    sx.fillStyle = '#eef2fb'; sx.fillRect(0, 0, 96, 200); sx.fillStyle = '#c9d2e4'; sx.fillRect(0, 0, 96, 12);
    sx.fillStyle = '#9fb0cc'; sx.fillRect(6, 22, 84, 70); sx.fillStyle = '#b8c4da'; for (let i = 0; i < 6; i++) sx.fillRect(6, 100 + i * 13, i % 3 === 2 ? 50 : 82, 6);
    sx.fillStyle = '#a7b6d0'; sx.fillRect(6, 182, 84, 18);
    const stex = new THREE.CanvasTexture(sc); stex.colorSpace = THREE.SRGBColorSpace;
    const screenMat = new THREE.MeshBasicMaterial({ map: stex, color: 0x0b0d13 });
    const sg = new THREE.ShapeGeometry(rr(PW - 0.0042, PH - 0.0062, 0.0072), 4);
    { const uv = sg.attributes.uv, pos = sg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / (PW - 0.0042) + 0.5, pos.getY(i) / (PH - 0.0062) + 0.5); }
    const screen = new THREE.Mesh(sg, screenMat); screen.position.z = PD / 2 + 0.0002; phone.add(screen);
    // back: camera bump with two lenses (the side the lens sees while she reads)
    const bump = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.027, 0.0014), toon(0x15171c)); bump.position.set(PW / 2 - 0.019, PH / 2 - 0.02, -PD / 2 - 0.0006); phone.add(bump);
    for (const [lx, ly] of [[0, 0.0055], [0, -0.0055]]) {
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0042, 14), new THREE.MeshBasicMaterial({ color: 0x07080b })); lens.rotation.y = Math.PI; lens.position.set(bump.position.x + 0.004 + lx, bump.position.y + ly, -PD / 2 - 0.0014); phone.add(lens);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.0042, 0.0051, 14), new THREE.MeshBasicMaterial({ color: 0x4a4f5a })); ring.rotation.y = Math.PI; ring.position.copy(lens.position); phone.add(ring);
    }
    phone.add(outlineOf(pbody, 0.0007));
    phone.visible = false;
    this.scene.add(phone); this.phone = phone; this.phoneScreen = screenMat; this.phoneSize = [PW, PH, PD];
    // soft contact shadow under it while the 3D phone lies on the desk
    const shc = document.createElement('canvas'); shc.width = 64; shc.height = 128; const shx = shc.getContext('2d');
    const shg = shx.createRadialGradient(32, 64, 4, 32, 64, 31); shg.addColorStop(0, 'rgba(0,0,0,1)'); shg.addColorStop(0.55, 'rgba(0,0,0,0.75)'); shg.addColorStop(1, 'rgba(0,0,0,0)');
    shx.setTransform(1, 0, 0, 2, 0, -64); shx.fillStyle = shg; shx.fillRect(0, 0, 64, 128);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(PW * 1.5, PH * 1.25), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shc), color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.visible = false; this.scene.add(shadow); this.phoneShadow = shadow;
    // rest: face up where the drawn phone lies (the drawing shows while it rests; this one only moves)
    const pr = pc0.rest || [0.371, 0.352], yaw = pc0.yaw ?? 0.03;
    this.phoneRest = { pos: new V3(pr[0], c.desk.top + PD / 2 + 0.0004, pr[1]), q: phoneQuat(yaw, true) };
    this.phoneDesk = { pos: this.phoneRest.pos.clone(), q: this.phoneRest.q.clone() };
    // in the left hand (hand frame: fingers +X, palm -Y, thumb +Z).
    // grip: lying in the palm, screen facing where the palm faces, top edge towards the thumb side
    this.phoneGrip = { pos: new V3(0.05, -0.027, 0.03), q: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) };
    // pinch: picked up off the desk from above (palm down, fingers along it towards its bottom edge), screen up
    this.phonePinch = { pos: new V3(0.075, -0.026, 0.0), q: new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(0, 0, -1), new V3(-1, 0, 0), new V3(0, 1, 0))) };
    // lying face down (after a drop): same hold from above, the screen against the palm
    this.phonePinchDown = { pos: this.phonePinch.pos, q: new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(0, 0, 1), new V3(-1, 0, 0), new V3(0, -1, 0))) };

    // page flap for page turns: hinged at the notebook spine, lies over her right page (-X)
    const pw = nbc.w / 2 - 0.006, ph = nbc.d - 0.012;
    const g = new THREE.PlaneGeometry(pw, ph, 14, 1); g.rotateX(-Math.PI / 2); g.translate(-pw / 2, 0, 0);
    this.pageBase = g.attributes.position.array.slice();
    const pc = document.createElement('canvas'); pc.width = 512; pc.height = 768;
    this.pageCanvas = pc; this.pageSize = [pw, ph]; this.pageBlank();
    const ptex = new THREE.CanvasTexture(pc); ptex.colorSpace = THREE.SRGBColorSpace; this.pageTex = ptex;
    const page = new THREE.Mesh(g, toon(0xffffff, { map: ptex, side: THREE.DoubleSide }));
    page.position.set(nbc.x, nbc.top + 0.0015, nbc.z); page.rotation.y = nbc.rotY; page.visible = false;
    this.scene.add(page); this.page = page; this.pageW = pw;

    // Momo's own pen holder (cfg.penHolder): only when the host asks for it. The Motions stage uses
    // fixtures/pen-holder-prop.js instead; Momo moves over to that too, then this goes.
    this.penHolder = null;
    if (c.penHolder) {
      // penHolder: persistent 3D pen cup at { x: 0.30, y: desk.top, z: 0.49 } with 4 colored pens + 1 hero_old_pen
      const phCfg = Object.assign({ x: 0.30, z: 0.49, r: 0.036, h: 0.105 }, c.penHolder || {});
      const phCup = new THREE.Group(); phCup.name = 'penHolderCup';
      const hr = phCfg.r, hh = phCfg.h;
      const phMat = toon(0xd8cbb8);
      const phWall = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr * 0.93, hh, 24, 1, true), phMat);
      phWall.position.y = hh / 2; phCup.add(phWall);
      const phBand = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.985, hr * 0.965, hh * 0.22, 24, 1, true), toon(0xb59e84));
      phBand.position.y = hh * 0.22; phCup.add(phBand);
      const phInner = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.88, hr * 0.85, hh * 0.95, 24, 1, true), toon(0x7c6f60, { side: THREE.BackSide }));
      phInner.position.y = hh * 0.50; phCup.add(phInner);
      const phBot = new THREE.Mesh(new THREE.CircleGeometry(hr * 0.92, 22), toon(0x9a8c7a));
      phBot.rotation.x = Math.PI / 2; phBot.position.y = 0.0015; phCup.add(phBot);
      const phRim = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.95, hr * 0.055, 6, 24), phMat);
      phRim.rotation.x = Math.PI / 2; phRim.position.y = hh; phCup.add(phRim);
      phCup.add(outlineOf(phWall, 0.0011));
      {
        const sc2 = document.createElement('canvas'); sc2.width = sc2.height = 64;
        const sg2 = sc2.getContext('2d'), gr2 = sg2.createRadialGradient(32, 32, 3, 32, 32, 30);
        gr2.addColorStop(0, 'rgba(0,0,0,0.48)'); gr2.addColorStop(0.55, 'rgba(0,0,0,0.24)'); gr2.addColorStop(1, 'rgba(0,0,0,0)');
        sg2.fillStyle = gr2; sg2.fillRect(0, 0, 64, 64);
        const phSh = new THREE.Mesh(new THREE.PlaneGeometry(hr * 3.1, hr * 2.8), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc2), transparent: true, depthWrite: false }));
        phSh.rotation.x = -Math.PI / 2; phSh.position.set(phCfg.x + 0.006, c.desk.top + 0.0008, phCfg.z + 0.005); phSh.renderOrder = -1;
        this.scene.add(phSh); this.penHolderShadow = phSh;
      }
      phCup.position.set(phCfg.x, c.desk.top, phCfg.z);
      this.scene.add(phCup);

      const PEN_L = 0.138, PEN_R = 0.0046;
      const makeHolderPen = (spec, idx) => {
        const gp = new THREE.Group(); gp.name = spec.id;
        if (spec.isHero) {
          // 1990s translucent-yellow ballpoint pen: amber translucent barrel + dark ink refill tube + brass cone + worn metal clip
          const inkTube = new THREE.Mesh(new THREE.CylinderGeometry(PEN_R * 0.36, PEN_R * 0.36, PEN_L * 0.74, 8), new THREE.MeshBasicMaterial({ color: 0x261d15 }));
          inkTube.position.y = -PEN_L * 0.03; gp.add(inkTube);
          const barrelMat = new THREE.MeshToonMaterial({ color: 0xe6be42, gradientMap: gradientMap(), transparent: true, opacity: 0.82 });
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(PEN_R, PEN_R * 0.98, PEN_L * 0.80, 6), barrelMat);
          barrel.position.y = PEN_L * 0.04; gp.add(barrel);
          const cone2 = new THREE.Mesh(new THREE.ConeGeometry(PEN_R * 0.94, PEN_L * 0.09, 10), toon(0xb89644));
          cone2.rotation.x = Math.PI; cone2.position.y = -PEN_L * 0.445; gp.add(cone2);
          const plug = new THREE.Mesh(new THREE.CylinderGeometry(PEN_R * 0.88, PEN_R * 0.96, PEN_L * 0.07, 8), toon(0xdac586));
          plug.position.y = PEN_L * 0.465; gp.add(plug);
          const clip2 = new THREE.Mesh(new THREE.BoxGeometry(0.0016, PEN_L * 0.28, 0.0022), toon(0xc2b282));
          clip2.position.set(0, PEN_L * 0.28, PEN_R + 0.0009); gp.add(clip2);
          gp.add(outlineOf(barrel, 0.0008));
        } else {
          const b2 = new THREE.Mesh(new THREE.CylinderGeometry(PEN_R, PEN_R, PEN_L * 0.78, 10), toon(spec.color));
          b2.position.y = PEN_L * 0.05; gp.add(b2);
          const g2 = new THREE.Mesh(new THREE.CylinderGeometry(PEN_R * 1.04, PEN_R * 0.95, PEN_L * 0.15, 10), toon(spec.gripColor));
          g2.position.y = -PEN_L * 0.36; gp.add(g2);
          const cn = new THREE.Mesh(new THREE.ConeGeometry(PEN_R * 0.92, PEN_L * 0.07, 10), toon(0xd0cfd6));
          cn.rotation.x = Math.PI; cn.position.y = -PEN_L * 0.465; gp.add(cn);
          const cp = new THREE.Mesh(new THREE.CylinderGeometry(PEN_R * 0.92, PEN_R, PEN_L * 0.07, 10), toon(spec.capColor || spec.color));
          cp.position.y = PEN_L * 0.465; gp.add(cp);
          const cl = new THREE.Mesh(new THREE.BoxGeometry(0.0015, PEN_L * 0.27, 0.0020), toon(spec.capColor || 0xd8d6dc));
          cl.position.set(0, PEN_L * 0.28, PEN_R + 0.0008); gp.add(cl);
          gp.add(outlineOf(b2, 0.0008));
        }
        this.scene.add(gp);
        return {
          idx,
          id: spec.id,
          isHero: !!spec.isHero,
          mesh: gp,
          slot: spec.slot,          // local offset & lean inside upright cup
          scatter: spec.scatter,    // { x, z, yaw } when spilled on desk
          mode: 'in_cup',           // 'in_cup' | 'world' | 'offscreen'
          pos: new V3(),
          quat: new Q(),
        };
      };

      const penSpecs = [
        { id: 'pen_coral',  color: 0xc8635a, gripColor: 0x8f413a, slot: { dx: -0.013, dz: -0.010, rx: -0.13, rz:  0.14 }, scatter: { x: 0.175, z: 0.525, yaw:  0.36 } },
        { id: 'pen_sage',   color: 0x628f73, gripColor: 0x41634e, slot: { dx:  0.014, dz: -0.009, rx: -0.12, rz: -0.15 }, scatter: { x: 0.222, z: 0.575, yaw: -0.28 } },
        { id: 'pen_slate',  color: 0x4f759e, gripColor: 0x334e6b, slot: { dx: -0.012, dz:  0.012, rx:  0.14, rz:  0.13 }, scatter: { x: 0.274, z: 0.606, yaw:  0.58 } },
        { id: 'pen_cocoa',  color: 0x7d5c49, gripColor: 0x523b2e, slot: { dx:  0.013, dz:  0.011, rx:  0.12, rz: -0.14 }, scatter: { x: 0.346, z: 0.566, yaw: -0.49 } },
        { id: 'hero_old_pen', isHero: true,                       slot: { dx:  0.001, dz:  0.015, rx:  0.17, rz:  0.04 }, scatter: { x: 0.145, z: 0.775, yaw:  0.18 } },
      ];
      const holderPens = penSpecs.map(makeHolderPen);
      const cupRestPos = new V3(phCfg.x, c.desk.top, phCfg.z);
      const phState = {
        cfg: phCfg,
        PEN_L,
        PEN_R,
        cup: phCup,
        pens: holderPens,
        hero: holderPens[4],
        restPos: cupRestPos,
        cupPos: cupRestPos.clone(),
        cupTilt: 0,               // 0 = upright, ~1.43 = lying on side on desk
        cupTiltDir: -0.35,        // fall direction in XZ plane (towards front-left)
        heroOffscreen: false,
        offscreenFired: false,
        hiddenInDark: false,
        slotWorld(pen, outPos = new V3(), outQuat = new Q()) {
          // local coordinates inside the cup before cup transform: center of pen at y = PEN_L/2 + 0.005
          const lp = new V3(pen.slot.dx, PEN_L * 0.5 + 0.006, pen.slot.dz);
          const lq = new Q().setFromEuler(new THREE.Euler(pen.slot.rx, 0, pen.slot.rz, 'XYZ'));
          phCup.updateMatrixWorld(true);
          outPos.copy(lp).applyMatrix4(phCup.matrixWorld);
          outQuat.copy(phCup.getWorldQuaternion(new Q())).multiply(lq);
          return { pos: outPos, quat: outQuat };
        },
        deskQuat(yaw, rollSpin = 0, out = new Q()) {
          // lying horizontally on desk: local +Y axis lies in XZ plane at angle yaw, rolled around barrel by rollSpin
          const eul = new THREE.Euler(Math.PI / 2, yaw, rollSpin, 'YXZ');
          return out.setFromEuler(eul);
        },
        setCupPose(x, z, tiltRad = 0, dirRad = -0.35) {
          this.cupPos.set(x, c.desk.top, z);
          this.cupTilt = tiltRad;
          this.cupTiltDir = dirRad;
          // pivot around bottom rim edge so tipping rests flush on desk.top without sinking below 1.0m
          const lift = Math.sin(Math.min(Math.PI / 2, Math.abs(tiltRad))) * hr;
          const slide = (1 - Math.cos(Math.min(Math.PI / 2, Math.abs(tiltRad)))) * hr;
          const ax = new V3(Math.sin(dirRad), 0, -Math.cos(dirRad)).normalize();
          const q = new Q().setFromAxisAngle(ax, tiltRad);
          phCup.position.set(x + Math.cos(dirRad) * slide, c.desk.top + lift, z + Math.sin(dirRad) * slide);
          phCup.quaternion.copy(q);
          phCup.updateMatrixWorld(true);
        },
        resetAllUpright() {
          this.setCupPose(phCfg.x, phCfg.z, 0, -0.35);
          this.heroOffscreen = false;
          this.offscreenFired = false;
          for (const p of this.pens) {
            p.mode = 'in_cup';
            p.mesh.visible = true;
            this.slotWorld(p, p.pos, p.quat);
            p.mesh.position.copy(p.pos);
            p.mesh.quaternion.copy(p.quat);
          }
        },
        setHeroOffscreen(off) {
          this.heroOffscreen = !!off;
          if (off) {
            this.hero.mode = 'offscreen';
            this.hero.mesh.visible = false;
          } else {
            this.hero.mesh.visible = true;
          }
        },
        sync() {
          if (this.hiddenInDark) {
            if (this.cup) this.cup.visible = false;
            if (this._rig?.penHolderShadow) this._rig.penHolderShadow.visible = false;
            for (const p of this.pens) p.mesh.visible = false;
            return;
          }
          if (this.cup) this.cup.visible = true;
          if (this._rig?.penHolderShadow) this._rig.penHolderShadow.visible = true;
          for (const p of this.pens) {
            if (p.mode === 'offscreen') { p.mesh.visible = false; continue; }
            p.mesh.visible = true;
            if (p.mode === 'in_cup') this.slotWorld(p, p.pos, p.quat);
            p.mesh.position.copy(p.pos);
            p.mesh.quaternion.copy(p.quat);
          }
          if (this.cup) {
            const sh = this.cupPos;
            if (sh && this._rig?.penHolderShadow) {
              this._rig.penHolderShadow.position.set(phCup.position.x + 0.006, c.desk.top + 0.0008, phCup.position.z + 0.005);
            }
          }
        },
      };
      phState._rig = this;
      phState.resetAllUpright();
      this.penHolder = phState;
    }

  }

  // the flap's paper: ruled, blank (ink is stamped on by stage/ink.js when a written page turns)
  pageBlank() {
    const pc = this.pageCanvas, x = pc.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#f3eee4'; x.fillRect(0, 0, pc.width, pc.height); x.strokeStyle = 'rgba(120,140,170,0.4)'; x.lineWidth = 2;
    for (let y = 64; y < pc.height; y += 32) { x.beginPath(); x.moveTo(24, y); x.lineTo(pc.width - 24, y); x.stroke(); }
    if (this.pageTex) this.pageTex.needsUpdate = true;
  }

  _handFrameQuat(side, h, out) {
    // build hand world rotation from two axis constraints
    const s = side === 'L' ? 1 : -1;
    const loc = (a, v) => {
      if (a === 'f') return v.set(s, 0, 0);
      if (a === 'p') return v.set(0, -1, 0);
      if (a === 't') return v.set(0, 0, 1);
      if (a === 'pen') { v.copy(this.penAxisHand); if (side !== 'R') v.x = -v.x; return v; } // the left hand: mirrored
      return v.set(s, 0, 0);
    };
    const u1 = loc(h.a1, new V3()), u2 = loc(h.a2, new V3());
    return quatFromPairs(u1, h.d1, u2, h.d2, out);
  }

  _effLocal(side, eff, out) {
    const s = side === 'L' ? 1 : -1;
    switch (eff) {
      case 'palm': return out.set(0.045 * s, -0.014, 0.004);
      case 'volumeGrip': return out.set(0.082 * s, -0.017, 0.018);
      case 'tip': return out.set(0.125 * s, 0.0, 0.002);
      case 'knuckle': return out.set(0.066 * s, 0.008, 0.012);
      case 'back': return out.set(0.05 * s, 0.022, 0.0);
      case 'pen': out.copy(this.penTipLocal).applyQuaternion(this.penGrip.q).add(this.penGrip.pos); if (side !== 'R') out.x = -out.x; return out; // left hand: mirrored grip
      case 'cap': out.copy(this.penCapLocal).applyQuaternion(this.penGrip.q).add(this.penGrip.pos); if (side !== 'R') out.x = -out.x; return out;
      case 'mug': return out.copy(this.mugCenterHand);
      case 'mugL': return out.set(-this.mugCenterHand.x, this.mugCenterHand.y, this.mugCenterHand.z); // a cup in the left hand
      case 'mugbase': return out.copy(this.mugGrip.pos);
      case 'phone': return out.lerpVectors(this.phonePinch.pos, this.phoneGrip.pos, ease.io(this._pm ?? 0)); // left hand only: the phone centre, pinched (mix 0) .. in the palm (1)
      case 'phonePinch': return out.copy(this.phonePinch.pos);
      default: return out.set(0, 0, 0);
    }
  }

  // world position of an effector for the current (smoothed) hand
  effectorWorld(side, eff, out = new V3()) {
    const hand = this.nb(side === 'L' ? 'leftHand' : 'rightHand');
    this._effLocal(side, eff, out);
    return hand.localToWorld(out);
  }
  headWorld(local, out = new V3()) { return this.nb('head').localToWorld(out.copy(local)); }

  // ---------- per-frame ----------
  update(pose, dt, opt = {}) {
    const T = this._tmp; const s = this.s; const H = pose.hl;
    this._pm = clamp(pose.phoneMix || 0, 0, 1);
    if (this.frozen) { this._frozenStep(dt); this._afterPose(dt, pose, true); return; }
    const bdt = opt.bodyDt ?? dt; // body clock (0 while the frame is paused; head and eyes still move)
    this.paused = bdt === 0 && dt > 0;
    this.time += bdt;
    const still = pose.still;
    // ---- smooth channels
    s.hip.to(pose.hip, H.body, bdt); s.lean.to(pose.lean, H.body, bdt);
    s.shL.to(T.v.set(pose.shL.x, pose.shL.y, 0), H.sh, bdt); s.shR.to(T.v.set(pose.shR.x, pose.shR.y, 0), H.sh, bdt);
    const hdt = opt.headDt ?? dt; // head clock (0 in freezeBody: only the eyes move)
    s.head.to(pose.head, H.head, hdt);
    for (const k in s.expr) s.expr[k].to(Math.min(0.5, pose.expr[k] || 0), H.expr, bdt);
    s.lid.to(pose.lid, 0.18, bdt); s.mouth.to(pose.mouth, 0.06, bdt);

    // ---- breathing: irregular periods, inhale shorter than exhale, the odd sigh
    const br = this.br;
    br.ph += bdt / br.per;
    if (br.ph >= 1) { br.ph -= 1; br.per = this.rng.range(3.4, 5.4); br.amp = this.rng.range(0.7, 1.15); br.sigh = this.rng.chance(0.08) ? 1 : 0; if (br.sigh) br.per *= 1.5; }
    const ph = br.ph, inh = 0.42;
    let b = ph < inh ? ease.sine(ph / inh) : 1 - ease.sine((ph - inh) / (1 - inh));
    b *= br.amp * (br.sigh ? 1.9 : 1);
    br.k = (br.k ?? 1) + (pose.breath - (br.k ?? 1)) * (1 - Math.exp(-bdt * 3));
    b *= br.k;
    if (this.unc.noBreath) { if (this.unc.heldB == null) this.unc.heldB = br.val ?? b; b = this.unc.heldB; } else this.unc.heldB = null; // the breath just stops
    br.val = b;

    // ---- micro-noise (never loops: incommensurate random sines)
    const nAmp = pose.noise * (1 - still);
    this._nAmp = (this._nAmp ?? nAmp) + (nAmp - (this._nAmp ?? nAmp)) * (1 - Math.exp(-dt * 6));
    const na = this._nAmp;
    const N = (k) => { let v = 0; for (const o of this.noiseCh[k]) v += o.a * Math.sin(TAU * o.f * this.time + o.ph); return v / 1.6; };

    // ---- body
    const hips = this.nb('hips');
    hips.position.copy(this.hipRest).add(s.hip.x);
    if (this.bodyOff) hips.position.add(this.bodyOff); // creepPose(): her chair pulled in towards the lens
    hips.position.y += b * 0.0018;
    hips.position.x += N('hx') * 0.004 * na;
    const lp = s.lean.x.x + N('lp') * 0.008 * na, ly = s.lean.x.y + N('ly') * 0.014 * na, lr = s.lean.x.z + N('lr') * 0.010 * na;
    this._setTorso(lp, ly, lr, b);
    const shN = N('sh') * 0.012 * na;
    this._setShoulders(s.shL.x.x + b * 0.022 + shN, s.shL.x.y, s.shR.x.x + b * 0.022 - shN * 0.6, s.shR.x.y);
    this.nb('neck').quaternion.identity(); this.nb('head').quaternion.identity();
    this.root.updateMatrixWorld(true);

    // ---- gaze / head: the head turns towards where she looks, the eyes do the rest
    this._updateFixation(pose, dt);
    s.gazeHead.to(pose.gaze, pose.hl.gazeHead || 0.16, hdt);
    const a = this._headAngles(s.gazeHead.x, pose.headFollow);
    const hy = a.y + s.head.x.y + N('hy') * 0.02 * na, hp = a.x + s.head.x.x + N('hp') * 0.016 * na - b * 0.010;
    const hr = (a.r || 0) + s.head.x.z + N('hr') * 0.014 * na;
    s.hy.to(hy, H.head, hdt); s.hp.to(hp, H.head, hdt); s.hr.to(hr, H.head, hdt);
    const ct = this.corrTurn; // corrupt('overturn'): past what a neck allows; the eyes are solved after, so they stay on you
    this._setHead(s.hp.x + (ct?.p || 0), s.hy.x + (ct?.y || 0), s.hr.x + this.unc.neck + (this.scareTilt || 0) + (ct?.r || 0));
    this.root.updateMatrixWorld(true);

    // ---- eyes
    this._updateEyes(pose, dt);

    // ---- arms
    this._arm('R', pose.R, bdt, H);
    this._arm('L', pose.L, bdt, H);
    if (this.unc.claw > 0 || this.unc.wrong) this._uncannyHands();

    this._afterPose(bdt, pose, false);
  }

  // a stiff claw on the desk (knuckles bent back, tips dug in) and a finger bent the wrong way
  _uncannyHands() {
    const T = this._tmp, U = this.unc;
    const set = (side, fi, si, v) => { const sg = side === 'L' ? 1 : -1; this.nb((side === 'L' ? 'left' : 'right') + FINGERS[fi] + SEGS[si]).quaternion.setFromEuler(T.e.set(0, 0, -v * sg, 'YXZ')); };
    if (U.claw > 0) for (let fi = 0; fi < 4; fi++) { set('L', fi, 0, -0.5 * U.claw); set('L', fi, 1, 1.35 * U.claw); set('L', fi, 2, 1.0 * U.claw); }
    if (U.wrong) { set('L', 2, 1, -0.75); set('L', 2, 2, -0.35); }
  }
  _setTorso(lp, ly, lr, b = 0) {
    const T = this._tmp, setE = (n, x, y, z) => this.nb(n).quaternion.setFromEuler(T.e.set(x, y, z, 'YXZ'));
    setE('spine', lp * 0.38 + b * 0.004, ly * 0.30, lr * 0.40);
    setE('chest', lp * 0.32 - b * 0.010, ly * 0.35, lr * 0.32);
    setE('upperChest', lp * 0.30 - b * 0.016, ly * 0.35, lr * 0.28);
  }
  _setShoulders(upL, fwdL, upR, fwdR) {
    const T = this._tmp;
    const maxUp = this._allowShrug ? 0.32 : 0.132; // 0.132 rad = 7.56 deg (<= 8.0 deg non-shrug clavicle gate)
    const cL = clamp(upL, -0.10, maxUp);
    const cR = clamp(upR, -0.10, maxUp);
    this.nb('leftShoulder').quaternion.setFromEuler(T.e.set(0, -fwdL, cL, 'YXZ'));
    this.nb('rightShoulder').quaternion.setFromEuler(T.e.set(0, fwdR, -cR, 'YXZ'));
  }
  _setHead(np, ny, nr) {
    const T = this._tmp;
    this.nb('neck').quaternion.setFromEuler(T.e.set(np * 0.36, ny * 0.38, nr * 0.4, 'YXZ'));
    this.nb('head').quaternion.setFromEuler(T.e.set(np * 0.64, ny * 0.62, nr * 0.6, 'YXZ'));
  }
  // head yaw/pitch (relative to the upper chest) that points the face at `target`, scaled by follow
  _headAngles(target, follow) {
    const T = this._tmp;
    const ucQ = this.nb('upperChest').getWorldQuaternion(new Q());
    const ucUp = new V3(0, 1, 0).applyQuaternion(ucQ);
    if (ucUp.y < 0.72) {
      const headPos = this.nb('head').getWorldPosition(new V3());
      const dirLoc = new V3().copy(target).sub(headPos).applyQuaternion(ucQ.clone().invert());
      const ly = Math.atan2(dirLoc.x, dirLoc.z);
      const lp = Math.atan2(-dirLoc.y, Math.hypot(dirLoc.x, dirLoc.z));
      return { y: clamp(ly * follow, -0.95, 0.95), x: clamp(lp * follow, -0.68, 0.85) };
    }
    const headPos = this.nb('head').getWorldPosition(new V3()).add(new V3(0, 0.06, 0.02));
    const dir = new V3().copy(target).sub(headPos);
    const wy = Math.atan2(dir.x, dir.z), wp = Math.atan2(-dir.y, Math.hypot(dir.x, dir.z));
    const local = ucQ.invert().multiply(new Q().setFromEuler(T.e.set(wp, wy, 0, 'YXZ')));
    const e = new THREE.Euler().setFromQuaternion(local, 'YXZ');
    return {
      y: clamp(e.y * follow, -1.25, 1.25),
      x: clamp(e.x * follow, -0.7, 1.0),
      r: this.ibWalkout ? clamp(e.z * follow, -0.38, 0.38) : 0,
    };
  }

  // where her eyes would be in a given pose (no smoothing, no side effects): used by the peek solver
  probeEyes(pose) {
    const names = ['spine', 'chest', 'upperChest', 'leftShoulder', 'rightShoulder', 'neck', 'head', 'leftEye', 'rightEye'];
    const saved = names.map((n) => this.nb(n).quaternion.clone()); const hip = this.nb('hips').position.clone();
    this.nb('hips').position.copy(this.hipRest).add(pose.hip);
    this._setTorso(pose.lean.x, pose.lean.y, pose.lean.z, 0);
    this._setShoulders(pose.shL.x, pose.shL.y, pose.shR.x, pose.shR.y);
    this.nb('neck').quaternion.identity(); this.nb('head').quaternion.identity();
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) { const a = this._headAngles(pose.gaze, pose.headFollow); this._setHead(a.x + pose.head.x, a.y + pose.head.y, pose.head.z); this.root.updateMatrixWorld(true); }
    this.nb('leftEye').quaternion.identity(); this.nb('rightEye').quaternion.identity(); this.root.updateMatrixWorld(true);
    const out = { left: this.eyeWorld('left'), right: this.eyeWorld('right') };
    names.forEach((n, i) => this.nb(n).quaternion.copy(saved[i])); this.nb('hips').position.copy(hip);
    this.root.updateMatrixWorld(true);
    return out;
  }
  // wrist position the IK would use for a hand pose
  wristFor(side, h) {
    const q = this._handFrameQuat(side, h, new Q());
    return new V3().copy(h.pos).sub(this._effLocal(side, h.eff, new V3()).applyQuaternion(q));
  }

  // ---------- tracking lost ----------
  freeze() { this.frozen = true; this.manual = null; if (this.penOn) { this.penOn = false; if (!this.penMute) this.emit('pen', { on: false }); } }
  unfreeze() { this.frozen = false; this.manual = null; this.penDrop = null; }
  // head drops, shoulders sag, arms fall below the desk. Dead weight: gravity-like ease-in, a small rebound, then nothing.
  slump(hadPen) {
    if (!this.frozen) this.freeze();
    const rng = this.rng, side = rng.sign();
    const bones = ['spine', 'chest', 'upperChest', 'neck', 'head', 'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'leftHand', 'rightHand'];
    const q0 = {}; for (const n of bones) q0[n] = this.nb(n).quaternion.clone();
    const hip0 = this.nb('hips').position.clone();
    const E = (x, y, z) => new Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    const q1 = {};
    q1.spine = q0.spine.clone().multiply(E(0.07, 0, 0.03 * side)); q1.chest = q0.chest.clone().multiply(E(0.08, 0, 0.03 * side)); q1.upperChest = q0.upperChest.clone().multiply(E(0.09, 0, 0.02 * side));
    q1.neck = E(0.56, 0.04 * side, 0.08 * side); q1.head = E(0.66, 0.05 * side, 0.15 * side);
    q1.leftShoulder = E(0, 0.07, -0.11); q1.rightShoulder = E(0, -0.07, 0.11);
    // arms: solve hanging arms with the torso in its final sag
    for (const n of ['spine', 'chest', 'upperChest', 'leftShoulder', 'rightShoulder']) this.nb(n).quaternion.copy(q1[n]);
    this.nb('hips').position.copy(hip0).add(new V3(0, -0.02, -0.012));
    this.root.updateMatrixWorld(true);
    for (const sd of ['L', 'R']) {
      const pre = sd === 'L' ? 'left' : 'right', sg = sd === 'L' ? 1 : -1;
      const up = this.nb(pre + 'UpperArm'), lo = this.nb(pre + 'LowerArm'), ha = this.nb(pre + 'Hand');
      const S = up.getWorldPosition(new V3());
      const W = S.clone().add(new V3(0.04 * sg, -0.42, 0.1));
      const qh = quatFromPairs(new V3(sg, 0, 0), new V3(0.03 * sg, -1, 0.2), new V3(0, -1, 0), new V3(-sg, 0, 0.1));
      this._solveArm(sd, up, lo, ha, W, new V3(0.2 * sg, 0.1, -1), qh);
      q1[pre + 'UpperArm'] = up.quaternion.clone(); q1[pre + 'LowerArm'] = lo.quaternion.clone(); q1[pre + 'Hand'] = ha.quaternion.clone();
    }
    for (const n of bones) this.nb(n).quaternion.copy(q0[n]);
    this.nb('hips').position.copy(hip0); this.root.updateMatrixWorld(true);
    const fall = (u) => { // gravity in, then a small dead rebound
      if (u < 0.72) return (u / 0.72) * (u / 0.72);
      const v = (u - 0.72) / 0.28; return 1 + 0.07 * Math.exp(-5 * v) * Math.sin(v * 9.5);
    };
    const sag = (u) => ease.io(u);
    const tr = (n, delay, dur, curve) => ({ n, q0: q0[n], q1: q1[n], delay, dur, curve });
    const tracks = [
      tr('neck', 0.0, 0.5, fall), tr('head', 0.02, 0.5, fall),
      tr('spine', 0.06, 0.62, sag), tr('chest', 0.05, 0.6, sag), tr('upperChest', 0.04, 0.58, sag),
      tr('leftShoulder', 0.08, 0.45, sag), tr('rightShoulder', 0.1, 0.45, sag),
      tr('leftUpperArm', 0.12, 0.5, fall), tr('rightUpperArm', 0.1, 0.52, fall),
      tr('leftLowerArm', 0.14, 0.5, fall), tr('rightLowerArm', 0.12, 0.5, fall),
      tr('leftHand', 0.16, 0.5, fall), tr('rightHand', 0.14, 0.5, fall),
    ];
    if (hadPen) this.penDrop = { t: 0, p0: this.pen.position.clone(), q0: this.pen.quaternion.clone(), delay: 0.16, dur: 0.26, landed: false };
    return new Promise((resolve) => { this.manual = { t: 0, tracks, hip0, hip1: hip0.clone().add(new V3(0, -0.02, -0.012)), resolve, end: 0.9 }; });
  }
  _frozenStep(dt) {
    const m = this.manual;
    if (m) {
      m.t += dt;
      for (const tk of m.tracks) {
        const u = clamp((m.t - tk.delay) / tk.dur, 0, 1);
        this.nb(tk.n).quaternion.slerpQuaternions(tk.q0, tk.q1, tk.curve(u));
      }
      this.nb('hips').position.lerpVectors(m.hip0, m.hip1, ease.io(clamp(m.t / 0.6, 0, 1)));
      // fingers go slack
      for (const sd of ['L', 'R']) this._fingers(sd, { grip: 'loose', grip2: null, gmix: 0, fingers: null }, dt, 0.12);
      if (m.t >= m.end && m.resolve) { const r = m.resolve; m.resolve = null; r(); }
    }
    const pd = this.penDrop;
    if (pd) {
      pd.t += dt; const u = clamp((pd.t - pd.delay) / pd.dur, 0, 1), k = u * u;
      this.pen.position.lerpVectors(pd.p0, this.penRest.pos, k); this.pen.quaternion.slerpQuaternions(pd.q0, this.penRest.q, k);
      if (u >= 1 && !pd.landed) { pd.landed = true; this.emit('pendrop', {}); }
    }
  }

  _updateFixation(pose, dt) {
    const fx = this.fix; const g = pose.gaze;
    fx.t += dt;
    if (pose.fixate === 'lock') { fx.p.copy(g); fx.micro.set(0, 0, 0); fx.pending = -1; return; }
    const head = this.nb('head').getWorldPosition(this._tmp.v2);
    const a = this._tmp.v.copy(fx.p).sub(head).normalize(), c = new V3().copy(g).sub(head).normalize();
    const err = Math.acos(clamp(a.dot(c), -1, 1));
    if (fx.pending >= 0) { fx.pending -= dt; if (fx.pending < 0) this._saccade(g, err); return; }
    if (err > 0.14) { fx.pending = this.rng.range(0.02, 0.07); if (err > 0.45 && pose.blink && this.rng.chance(0.4)) this._startBlink(); return; }
    if ((err > 0.022 && fx.t > 0.12) || fx.t > fx.next) this._saccade(g, err);
  }
  _saccade(g, err) {
    const fx = this.fix; fx.p.copy(g); fx.t = 0; fx.next = this.rng.range(0.35, 1.6);
    // tiny fixational offset (microsaccade)
    const m = 0.0025 * (1 + err);
    fx.micro.set(this.rng.range(-m, m), this.rng.range(-m, m) * 0.7, 0);
  }

  _updateEyes(pose, dt) {
    const T = this._tmp; const s = this.s;
    const headQ = this.nb('head').getWorldQuaternion(T.q).invert();
    const lPos = this.nb('leftEye').getWorldPosition(T.v2);
    const rPos = this.nb('rightEye').getWorldPosition(T.v3);
    if (this.ibWalkout && (this.ibLookWeight || 0) > 0.001) {
      const kw = clamp(this.ibLookWeight || 0, 0, 1);
      const camTgt = this.ibCamTarget || this.eyeOv || this.fix.p;
      const dLc = new V3().copy(camTgt).sub(lPos).applyQuaternion(headQ);
      const dRc = new V3().copy(camTgt).sub(rPos).applyQuaternion(headQ);
      const yLc = clamp(-Math.atan2(dLc.x, dLc.z) + 0.058, -0.22, 0.22);
      const yRc = clamp(-Math.atan2(dRc.x, dRc.z) - 0.058, -0.22, 0.22);
      const pLc = clamp(Math.atan2(dLc.y, Math.hypot(dLc.x, dLc.z)) + 0.012, -0.16, 0.16);
      const pRc = clamp(Math.atan2(dRc.y, Math.hypot(dRc.x, dRc.z)) + 0.012, -0.16, 0.16);
      // Smoothly blend from converged viewer lock (kw=1) to neutral exit-aligned eye center (kw->0) as she averts her gaze!
      const yL = yLc * kw, yR = yRc * kw;
      const pL = pLc * kw, pR = pRc * kw;
      s.ey.to((yL + yR) * 0.5, 0.006, dt);
      s.ep.to((pL + pR) * 0.5, 0.006, dt);
      this.eyR.y = yR; this.eyR.p = pR;
      this.nb('leftEye').quaternion.setFromEuler(T.e.set(-pL, yL, 0, 'YXZ'));
      this.nb('rightEye').quaternion.setFromEuler(T.e.set(-pR, yR, 0, 'YXZ'));
      return;
    }
    const eyeW = T.v.copy(lPos).add(rPos).multiplyScalar(0.5);
    const dir = T.v3.copy(this.eyeOv || this.fix.p).add(this.fix.micro).sub(eyeW).applyQuaternion(headQ);
    let yaw = Math.atan2(dir.x, dir.z), pit = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
    if (this.ibWalkout) {
      yaw = clamp(yaw, -0.085, 0.085);
      pit = clamp(pit, -0.075, 0.075);
    }
    else if (pose.eyesWide || this.eyeOv) { yaw = clamp(yaw, -0.34, 0.34); pit = clamp(pit, -0.22, 0.17); }
    else { yaw = clamp(yaw, -0.26, 0.26); pit = clamp(pit, -0.2, 0.16); }
    const hl = this.ibWalkout ? 0.008 : this.eyeOv ? 0.05 : pose.fixate === 'lock' ? 0.012 : 0.022;
    s.ey.to(yaw, hl, dt); s.ep.to(pit, hl, dt);
    const q = T.q2.setFromEuler(T.e.set(-s.ep.x, s.ey.x, 0, 'YXZ'));
    const U = this.unc;
    const ER = this.eyR;
    if (U.lag > 0) { const k = 1 - Math.exp(-dt / U.lag); ER.y += (s.ey.x - ER.y) * k; ER.p += (s.ep.x - ER.p) * k; } else { ER.y = s.ey.x; ER.p = s.ep.x; }
    const o = U.eyeOff;
    if (o[0] || o[1]) this.nb('leftEye').quaternion.setFromEuler(T.e.set(-(s.ep.x + o[1]), s.ey.x + o[0], 0, 'YXZ')); else this.nb('leftEye').quaternion.copy(q);
    this.nb('rightEye').quaternion.setFromEuler(T.e.set(-(ER.p + o[3]), ER.y + o[2], 0, 'YXZ'));
  }

  _arm(side, h, dt, H) {
    const T = this._tmp; const st = this.s[side];
    const pre = side === 'L' ? 'left' : 'right';
    const upper = this.nb(pre + 'UpperArm'), lower = this.nb(pre + 'LowerArm'), hand = this.nb(pre + 'Hand');
    // target orientation, then wrist from effector
    let qT = this._handFrameQuat(side, h, new Q());
    // writing / resting on the page: the wrist can't hook. Limit how far the hand bends away from the forearm
    // (twist stays free); the arm then moves so the pen tip / palm still lands where it should.
    const wmax = (h.grip === 'pen' && h.eff === 'pen')
      ? 0.42
      : (h.eff === 'palm' && (h.grip === 'flat' || h.grip === 'rest'))
        ? 0.54
        : (h.eff && h.eff !== 'wrist')
          ? (this._allowFloorWrist ? 0.80 : 0.59)
          : 0;
    qT = this._limitWrist(lower, qT, wmax, side === 'L' ? 1 : -1);
    const eff = this._effLocal(side, h.eff, new V3()).applyQuaternion(qT);
    // writing: the fingers make the strokes, the hand glides. The hand follows a smoothed tip (at most 7 mm behind);
    // _updateProps slides the pen in the grip so the tip still lands exactly on the stroke.
    let target = h.pos;
    const d = this.cfg.desk, nb = this.cfg.notebook;
    if (h.eff === 'palm' && (h.grip === 'flat' || h.grip === 'rest') &&
        target.z >= d.front - d.depth && target.z <= d.front &&
        Math.abs(target.x - d.x) <= d.width / 2 && Math.abs(target.y - d.top) < 0.09) {
      const x = target.x - nb.x, z = target.z - nb.z;
      const cos = Math.cos(nb.rotY), sin = Math.sin(nb.rotY);
      const overPage = Math.abs(x * cos - z * sin) < nb.w / 2 + 0.035 &&
        Math.abs(x * sin + z * cos) < nb.d / 2 + 0.035;
      const contactY = (overPage ? nb.top : d.top) + 0.018;
      if (target.y < contactY) { target = target.clone(); target.y = contactY; }
    }
    if (side === (this.penSide || 'R') && h.grip === 'pen' && h.eff === 'pen') {
      if (!st.glide) st.glide = new S3(h.pos);
      st.glide.to(h.pos, 0.11, dt);
      const lag = st.glide.x.clone().sub(h.pos);
      if (lag.length() > 0.0025) st.glide.x.copy(h.pos).add(lag.setLength(0.0025));
      target = st.glide.x; this.penTipTarget = h.pos.clone();
    } else if (side === (this.penSide || 'R')) { st.glide = null; this.penTipTarget = null; this.penFlex = 0; }
    const wT = new V3().copy(target).sub(eff);
    st.wrist.to(wT, h.hl || H.hand, dt);
    const k = 1 - Math.exp(-0.693 * dt / Math.max(0.01, (h.hl || H.hand) * 0.9));
    if (st.q.dot(qT) < 0) qT.set(-qT.x, -qT.y, -qT.z, -qT.w);
    st.q.slerp(qT, k);
    st.pole.to(h.pole, Math.min(H.pole || 0.08, 0.065), dt);
    this._solveArm(side, upper, lower, hand, st.wrist.x, st.pole.x, st.q, h.grip);
    // fingers
    this._fingers(side, h, dt, H.finger);
  }

  _limitWrist(lower, qT, max, sgn = 1) {
    const Ql = lower.getWorldQuaternion(new Q());
    const rel = Ql.clone().invert().multiply(qT);
    const tw = new Q(rel.x, 0, 0, rel.w);
    if (tw.lengthSq() < 1e-9) tw.set(0, 0, 0, 1);
    tw.normalize();
    if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    const sw = rel.clone().multiply(tw.clone().invert()).normalize();
    if (sw.w < 0) sw.set(-sw.x, -sw.y, -sw.z, -sw.w);
    const maxTw = typeof this._allowCupSupination === 'number' ? (this._allowCupSupination * Math.PI / 180) : (this._allowCupSupination ? 1.326 : 0.78);
    const twistRad = 2 * Math.atan2(clamp(tw.x * sgn, -1, 1), tw.w);
    const twLim = Math.abs(twistRad) > maxTw
      ? new Q().setFromAxisAngle(new V3(sgn, 0, 0), clamp(twistRad, -maxTw, maxTw))
      : tw;
    const ang = 2 * Math.acos(clamp(sw.w, 0, 1));
    const swLim = (max > 0 && ang > max)
      ? new Q().slerpQuaternions(new Q(), sw, max / ang)
      : sw;
    return Ql.multiply(swLim).multiply(twLim).normalize();
  }

  _solveArm(side, upper, lower, hand, W, pole, qHand) {
    const sgn = side === 'L' ? 1 : -1;
    const S = upper.getWorldPosition(new V3());
    const a = this.lenU, b = this.lenL;
    const D = new V3().copy(W).sub(S); let d = D.length();
    const dir = d > 1e-6 ? D.clone().divideScalar(d) : new V3(0, -1, 0);
    const nearFace = Boolean(this._allowNearFaceFlex || this._armAllowNearFace?.[side]);
    const minChord = Math.max(Math.abs(a - b) + 0.01, (a + b) * (nearFace ? 0.402 : 0.468));
    d = clamp(d, minChord, (a + b) * 0.9968);
    const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const n = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir)));
    if (n.lengthSq() < 1e-8) n.set(0, -1, 0); n.normalize();

    const buildHingeBasis = (nVec) => {
      const uD = dir.clone().multiplyScalar(cosA).add(nVec.clone().multiplyScalar(sinA)).normalize();
      const Ept = S.clone().add(uD.clone().multiplyScalar(a));
      const WcPt = S.clone().add(dir.clone().multiplyScalar(d));
      const lD = WcPt.clone().sub(Ept).normalize();
      let bnd = lD.clone().sub(uD.clone().multiplyScalar(lD.dot(uD)));
      if (bnd.lengthSq() < 1e-6) bnd = nVec.clone().negate();
      bnd.normalize();
      const exV = uD.clone().multiplyScalar(sgn);
      const eyV = new V3().crossVectors(bnd, exV).normalize();
      const ez2V = new V3().crossVectors(exV, eyV);
      const qU = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(exV, eyV, ez2V));
      const lxV = lD.clone().multiplyScalar(sgn);
      const lzV = new V3().crossVectors(lxV, eyV).normalize();
      const lyV = new V3().crossVectors(lzV, lxV);
      const qL = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(lxV, lyV, lzV));
      return { E: Ept, Qu: qU, Ql: qL };
    };

    // Absorb up to ±0.42 rad (~24°) of pronation/supination demand via natural humerus internal/external rotation
    // before computing Qu & Ql, keeping lowerArm a pure 1-DOF elbow hinge while respecting desk clearance & seated abduction.
    if (sinA > 0.04) {
      const { Ql: QlInit } = buildHingeBasis(n);
      const relInit = QlInit.clone().invert().multiply(qHand);
      const twInit = new Q(relInit.x, 0, 0, relInit.w);
      if (twInit.lengthSq() > 1e-10) {
        twInit.normalize();
        if (twInit.w < 0) twInit.set(-twInit.x, -twInit.y, -twInit.z, -twInit.w);
        const twistRadInit = 2 * Math.atan2(clamp(twInit.x * sgn, -1, 1), twInit.w);
        const humSwivel = clamp(twistRadInit * 0.45, -0.42, 0.42);
        if (Math.abs(humSwivel) > 1e-4) {
          const nCand = n.clone().applyAxisAngle(dir, humSwivel).normalize();
          let swivelW = 1.0;
          if (this._seatedDeskGuard && this.cfg?.desk) {
            const dsk = this.cfg.desk;
            const eCand = S.clone().add(
              dir.clone().multiplyScalar(cosA).add(nCand.clone().multiplyScalar(sinA)).normalize().multiplyScalar(a),
            );
            if (
              Math.abs(eCand.x - dsk.x) < 0.56 &&
              eCand.z > (dsk.front - dsk.depth) + 0.02 &&
              eCand.z < dsk.front
            ) {
              swivelW = clamp((eCand.y - (dsk.top + 0.004)) / 0.032, 0, 1);
            }
          }
          if (swivelW > 1e-4) {
            n.applyAxisAngle(dir, humSwivel * swivelW).normalize();
          }
        }
      }
    }

    // Wrist-invariant seated desk & near-face/cup upper-arm lateral abduction corridor (prevents >43° chicken-wing flare!)
    if (this._seatedDeskGuard && !this._allowWideSeatedArm && sinA > 0.04) {
      const uc = this.nb('upperChest') || this.nb('chest');
      if (uc) {
        const qUcInv = uc.getWorldQuaternion(new Q()).invert();
        const dT = dir.clone().applyQuaternion(qUcInv);
        const lowDeskZone = dT.y < 0.06 && W.y < S.y + 0.07;
        const nearFaceOrCupZone = W.y < S.y + 0.34;
        if (lowDeskZone || nearFaceOrCupZone) {
          const n1T = n.clone().applyQuaternion(qUcInv);
          const n2T = new V3().crossVectors(dT, n1T).normalize();
          const latMin = lowDeskZone ? 0.258 : -0.12;
          const tanMax = 0.860;
          const latSinMax = lowDeskZone ? 0.652 : 0.658; // sin(41.15°) < 43°
          const C = sgn * dT.x * cosA;
          const A = sgn * sinA * n1T.x;
          const B = sgn * sinA * n2T.x;
          const uy0 = dT.y * cosA + sinA * n1T.y;
          const lat0 = C + A;
          const maxAllowed0 = lowDeskZone
            ? Math.min(latSinMax, Math.max(0.27, -uy0) * tanMax)
            : latSinMax;
          const R = Math.hypot(A, B);
          if (R > 1e-5 && (lat0 < latMin || lat0 > maxAllowed0)) {
            const targetLat = clamp(lat0, latMin, maxAllowed0);
            const phi = Math.atan2(B, A);
            const wrap = (a) => {
              let x = (a + Math.PI) % (Math.PI * 2);
              if (x < 0) x += Math.PI * 2;
              return x - Math.PI;
            };
            let chosen = 0;
            if ((targetLat - C) / R <= -1) {
              chosen = wrap(phi + Math.PI);
            } else if ((targetLat - C) / R >= 1) {
              chosen = wrap(phi);
            } else {
              const delta = Math.acos(clamp((targetLat - C) / R, -1, 1));
              const r1 = wrap(phi + delta);
              const r2 = wrap(phi - delta);
              const uy1 = dT.y * cosA + sinA * (n1T.y * Math.cos(r1) + n2T.y * Math.sin(r1));
              const uy2 = dT.y * cosA + sinA * (n1T.y * Math.cos(r2) + n2T.y * Math.sin(r2));
              const uyLim = lowDeskZone ? -0.10 : 0.30;
              const ok1 = uy1 < uyLim;
              const ok2 = uy2 < uyLim;
              if (ok1 && ok2) {
                chosen = lowDeskZone
                  ? (Math.abs(r1) <= Math.abs(r2) ? r1 : r2)
                  : (uy1 <= uy2 ? r1 : r2);
              } else if (ok1) chosen = r1;
              else if (ok2) chosen = r2;
              else chosen = uy1 <= uy2 ? r1 : r2;
            }
            if (lowDeskZone) chosen = clamp(chosen, -1.78, 1.78);
            if (Math.abs(chosen) > 1e-5) {
              n.applyAxisAngle(dir, chosen).normalize();
            }
          }
        }
      }
    }

    // Pre-hinge humerus axial X-twist limiter: swivel pole `n` around `dir` BEFORE finalizing `Qu` & `Ql`
    // whenever humerus twist would exceed ±0.88 rad (~50.4° standing/dance) or ±0.98 rad (~56.1° seated).
    // Solving this pre-hinge keeps `LowerArm` aimed 100% accurately at `W` (zero post-IK forearm sweep into torso)
    // and prevents `J_Bip_UpperArm` from twisting past `J_Aim_TopsUpperArm` into sleeve cavities (`空腔`)!
    if (!this._ibCrawlClipMode && sinA > 0.03) {
      const parentQPre = upper.parent.getWorldQuaternion(new Q()).invert();
      const measureHumTwist = (nCand) => {
        const qU = buildHingeBasis(nCand).Qu;
        const qLoc = parentQPre.clone().multiply(qU).normalize();
        const px = qLoc.x * sgn;
        let twW = qLoc.w;
        let twX = px;
        if (twW < 0) { twW = -twW; twX = -twX; }
        const nrm = Math.hypot(twX, twW);
        if (nrm < 1e-8) return 0;
        return 2 * Math.atan2(clamp(twX / nrm, -1, 1), clamp(twW / nrm, -1, 1));
      };
      const maxHumTw = this._seatedDeskGuard ? 0.98 : 0.82;
      const curTw = measureHumTwist(n);
      if (Math.abs(curTw) > maxHumTw) {
        const uc = this.nb('upperChest') || this.nb('chest');
        const qUcInv = uc ? uc.getWorldQuaternion(new Q()).invert() : null;
        let bestN = n;
        let bestCost = Math.abs(curTw);
        // Coarse-to-fine search around the corrective swivel direction
        const steps = [-1.45, -1.15, -0.88, -0.64, -0.44, -0.26, -0.12, 0.12, 0.26, 0.44, 0.64, 0.88, 1.15, 1.45];
        for (const phi of steps) {
          const nCand = n.clone().applyAxisAngle(dir, phi).normalize();
          if (qUcInv) {
            const nT = nCand.clone().applyQuaternion(qUcInv);
            // Never swivel elbow pole across torso midline into chest or flip upside-down above shoulder!
            if (nT.x * sgn < -0.05 || nT.y > 0.34) continue;
          }
          if (this._seatedDeskGuard && this.cfg?.desk) {
            const dsk = this.cfg.desk;
            const eCand = S.clone().add(
              dir.clone().multiplyScalar(cosA).add(nCand.clone().multiplyScalar(sinA)).normalize().multiplyScalar(a),
            );
            if (
              Math.abs(eCand.x - dsk.x) < 0.56 &&
              eCand.z > (dsk.front - dsk.depth) + 0.02 &&
              eCand.z < dsk.front &&
              eCand.y < dsk.top + 0.016
            ) continue;
          }
          const tw = Math.abs(measureHumTwist(nCand));
          const cost = Math.max(tw, maxHumTw) + Math.abs(phi) * 0.06;
          if (cost < bestCost) {
            bestCost = cost;
            bestN = nCand;
          }
        }
        n.copy(bestN);
      }
    }

    // Pure 1-DOF elbow hinge (`Ql` shares exact `ey` hinge axis with `Qu`, 0.0 rad axial X-twist on lowerArm!).
    // VRMC_node_constraint (`J_Roll_LowerArm` weight=0.5, `J_Roll_Hand` weight=1.0) distributes forearm roll
    // automatically from `hand`, so clamping local hand X-twist to [-0.78, +0.78] rad (±44.7°) eliminates
    // sleeve clipping and candy-wrapper deformation completely.
    const { E, Qu, Ql } = buildHingeBasis(n);

    let qHandLocal = Ql.clone().invert().multiply(qHand).normalize();
    const twQ = new Q(qHandLocal.x, 0, 0, qHandLocal.w);
    if (twQ.lengthSq() > 1e-10) {
      twQ.normalize();
      if (twQ.w < 0) twQ.set(-twQ.x, -twQ.y, -twQ.z, -twQ.w);
      const swQ = qHandLocal.clone().multiply(twQ.clone().invert()).normalize();
      if (swQ.w < 0) swQ.set(-swQ.x, -swQ.y, -swQ.z, -swQ.w);
      const maxTw2 = typeof this._allowCupSupination === 'number' ? (this._allowCupSupination * Math.PI / 180) : (this._allowCupSupination ? 1.326 : 0.78);
      const twistRad = 2 * Math.atan2(clamp(twQ.x * sgn, -1, 1), twQ.w);
      if (Math.abs(twistRad) > maxTw2) {
        const clampedTwQ = new Q().setFromAxisAngle(new V3(sgn, 0, 0), clamp(twistRad, -maxTw2, maxTw2));
        qHandLocal = swQ.multiply(clampedTwQ).normalize();
      }
    }

    const parentQ = upper.parent.getWorldQuaternion(new Q());
    const qUpLocal = parentQ.invert().multiply(Qu).normalize();
    const qLoLocal = Qu.clone().invert().multiply(Ql).normalize();
    const qHaLocal = qHandLocal;

    // 60Hz angular-rate damper (<= 0.24 rad/frame) on upper, lower, and hand quaternions to prevent pole-flip snaps
    this._armRateState = this._armRateState || { epoch: -1, L: null, R: null };
    const snapEpoch = this._snapEpoch || 0;
    if (this._inSnapAll || snapEpoch !== this._armRateState.epoch) {
      this._armRateState.L = null;
      this._armRateState.R = null;
      this._armRateState.epoch = snapEpoch;
    }
    const dampQuat = (prevQ, nextQ, maxStep = (this._ibBlackoutCut > 0.5 ? 0.125 : 0.236)) => {
      if (!prevQ || this._inSnapAll || this._allowGlitchSnap || this._contactLockedArm?.[side]) return nextQ;
      if (prevQ.dot(nextQ) < 0) nextQ.set(-nextQ.x, -nextQ.y, -nextQ.z, -nextQ.w);
      const ang = 2 * Math.acos(clamp(Math.abs(prevQ.dot(nextQ)), 0, 1));
      if (ang > maxStep) return prevQ.clone().slerp(nextQ, maxStep / ang).normalize();
      return nextQ;
    };
    const prevArm = this._armRateState[side];
    upper.quaternion.copy(dampQuat(prevArm?.u, qUpLocal));
    lower.quaternion.copy(dampQuat(prevArm?.l, qLoLocal));
    hand.quaternion.copy(dampQuat(prevArm?.h, qHaLocal));
    if (!this._inSnapAll) {
      this._armRateState[side] = {
        u: upper.quaternion.clone(),
        l: lower.quaternion.clone(),
        h: hand.quaternion.clone(),
      };
    }

    upper.updateMatrixWorld(true);
    this._elbow = this._elbow || {}; this._elbow[side] = E;
  }
  // Joint angles per arm, read from the bones as they stand (Momo's telemetry and the stage tests use it).
  jointMetrics() {
    const out = {};
    for (const side of ['L', 'R']) {
      const pre = side === 'L' ? 'left' : 'right', sgn = side === 'L' ? 1 : -1;
      const up = this.nb(pre + 'UpperArm'), lo = this.nb(pre + 'LowerArm'), ha = this.nb(pre + 'Hand');
      if (!up || !lo || !ha) continue;
      const Qu = up.getWorldQuaternion(new Q()), Ql = lo.getWorldQuaternion(new Q()), Qh = ha.getWorldQuaternion(new Q());
      const ux = new V3(sgn, 0, 0).applyQuaternion(Qu).normalize(), lx = new V3(sgn, 0, 0).applyQuaternion(Ql).normalize();
      const flexDeg = Math.acos(clamp(ux.dot(lx), -1, 1)) * 180 / Math.PI;
      const abdRef = Math.max(0.24, -ux.y, Math.hypot(Math.min(0, ux.y), Math.max(0, ux.z)));
      const abdDeg = Math.atan2(Math.max(0, ux.x * sgn), abdRef) * 180 / Math.PI;
      const rel = Ql.clone().invert().multiply(Qh).normalize();
      const tw = new Q(rel.x, 0, 0, rel.w); if (tw.lengthSq() < 1e-9) tw.set(0, 0, 0, 1); else tw.normalize();
      if (tw.w < 0) tw.set(-tw.x, 0, 0, -tw.w);
      const sw = rel.clone().multiply(tw.clone().invert()); if (sw.w < 0) sw.set(-sw.x, -sw.y, -sw.z, -sw.w);
      out[side] = {
        elbowFlexDeg: +flexDeg.toFixed(2),
        wristSwingDeg: +(2 * Math.acos(clamp(sw.w, 0, 1)) * 180 / Math.PI).toFixed(2),
        wristTwistDeg: +(2 * Math.atan2(clamp(tw.x * sgn, -1, 1), tw.w) * 180 / Math.PI).toFixed(2),
        abductionDeg: +abdDeg.toFixed(2),
      };
    }
    return out;
  }

  _fingers(side, h, dt, hl) {
    const st = this.s[side]; const pre = side === 'L' ? 'left' : 'right'; const s = side === 'L' ? 1 : -1;
    const A = GRIPS[h.grip] || GRIPS.relaxed, B = h.grip2 ? GRIPS[h.grip2] || A : A, m = h.grip2 ? h.gmix : 0;
    let i = 0;
    const T = this._tmp;
    for (let fi = 0; fi < 4; fi++) {
      const off = (h.fingers ? h.fingers[fi + 1] || 0 : 0) + (side === (this.penSide || 'R') && h.grip === 'pen' && fi < 2 ? (this.penFlex || 0) * (fi === 0 ? 1 : 0.5) : 0);
      for (let si = 0; si < 3; si++) {
        const c = A.f[fi][si] * (1 - m) + B.f[fi][si] * m + off * (si === 0 ? 1 : 0.6);
        const v = st.cs[i].to(c, hl, dt); i++;
        const tightW = (A.tight || 0) * (1 - m) + (B.tight || 0) * m;
        const spBase = A.spread ?? 0.06; // Momo grips may carry their own spread
        const spread = (fi - 1.2) * spBase * (A.spread ? 1 : (1 - Math.min(1, v))) * (1 - clamp(tightW, 0, 1));
        this.nb(pre + FINGERS[fi] + SEGS[si]).quaternion.setFromEuler(T.e.set(0, si === 0 ? -spread * s : 0, -v * s, 'YXZ'));
      }
    }
    const op = st.cs[15].to(A.op * (1 - m) + B.op * m, hl, dt);
    const thOff = (h.fingers ? h.fingers[0] || 0 : 0) + (side === (this.penSide || 'R') && h.grip === 'pen' ? (this.penFlex || 0) * 0.6 : 0);
    const wrapW = (A.wrap || 0) * (1 - m) + (B.wrap || 0) * m;
    const okW = (A.ok || 0) * (1 - m) + (B.ok || 0) * m;
    const axis = side === 'L' ? new V3(0.64, 0, -0.76) : new V3(0.64, 0, 0.76);
    for (let si = 0; si < 3; si++) {
      const c = A.th[si] * (1 - m) + B.th[si] * m + thOff;
      const v = st.cs[12 + si].to(c, hl, dt);
      const q = new Q().setFromAxisAngle(axis, v * (si === 0 ? 0.7 : 1));
      if (si === 0) {
        const yOp = (op * 0.55 + okW * 0.34) * s;
        q.premultiply(T.q.setFromAxisAngle(new V3(0, 1, 0), yOp)).multiply(T.q2.setFromAxisAngle(new V3(1, 0, 0), -op * 0.35));
      }
      if (wrapW > 0.001) {
        const qWrap = si === 0
          ? new Q().setFromEuler(T.e.set(0.25, (0.22 + thOff * 0.25) * s, -0.20 * s, 'YXZ'))
          : si === 1
            ? new Q().setFromEuler(T.e.set(0.15, (1.20 + thOff * 0.65) * s, -0.10 * s, 'YXZ'))
            : new Q().setFromEuler(T.e.set(0.0, (0.32 + thOff * 0.45) * s, -0.15 * s, 'YXZ'));
        q.slerp(qWrap, clamp(wrapW, 0, 1));
      }
      this.nb(pre + THUMB[si]).quaternion.copy(q);
    }
  }

  _afterPose(dt, pose, frozen) {
    const em = this.vrm.expressionManager; const s = this.s;
    if (!frozen) {
      // blink
      this._updateBlink(dt, pose);
      for (const k in s.expr) em.setValue(k, s.expr[k].x);
      // the upper lid follows the eyes down (looking at the page the lids drop; otherwise she stares, all white)
      const down = clamp(-s.ep.x / 0.2, 0, 1);
      // (0.52 shut it to a single line: head down at the page, small in a replay, that read as a broken eye, a dash and a cross
      // with the fringe over it; at 0.3 a sliver of iris stays under the lid)
      const lid = clamp(Math.max(s.lid.x, down * 0.3 + s.lid.x * 0.3), 0, 0.75);
      const joyGuard = clamp(Math.max(this.morphX.Fcl_EYE_Joy || 0, this.morphX.Fcl_EYE_Joy_L || 0, this.morphX.Fcl_EYE_Joy_R || 0, s.expr.happy.x * 1.05) + (this.morphX.Fcl_EYE_Fun || 0) * 0.45, 0, 0.90);
      const maxBlink = joyGuard > 0.06 ? Math.max(0, 0.94 - joyGuard) : 1.0;
      em.setValue('blinkLeft', clamp(Math.max(this.blink.wL, lid), 0, maxBlink));
      em.setValue('blinkRight', clamp(Math.max(this.blink.wR, lid * 0.96), 0, maxBlink));
      const ms = this.mouthShapes || {};
      em.setValue('aa', clamp(Math.max(s.mouth.x, ms.aa || 0, this.mouthVoice || 0) + (this.mouthExt || 0), 0, 0.8));
      em.setValue('ou', clamp(ms.ou || 0, 0, 0.6));
      this._updateProps(pose, dt);
    }
    if (this.poseHook) { try { this.poseHook(dt, pose); } catch (e) { console.error('[rig] poseHook', e); } if (!frozen) this._placePen(pose, 0); } // stage-owned whole-body pose (approach, pound): before the hair sees the bones; the pen follows the hand it moved
    if (dt > 0) { this._applyHairBack(); this._vrmUpdate(dt); }
    else { const v = this.vrm; v.humanoid.update(); v.expressionManager?.update(); v.nodeConstraintManager?.update(); } // paused: hair holds still too
    this._applyMorphs();
    if (!frozen) this._contacts(pose);
  }

  _startBlink(dbl) {
    const B = this.blink; if (B.t >= 0) return;
    B.t = 0; B.dbl = dbl ?? this.rng.chance(0.13); B.off = this.rng.range(-0.022, 0.022);
    B.dur = this.rng.range(0.20, 0.30);
  }
  _updateBlink(dt, pose) {
    const B = this.blink;
    if (!pose.blink) { if (B.t >= 0) { B.t += dt; } else { B.wL = Math.max(0, B.wL - dt * 8); B.wR = Math.max(0, B.wR - dt * 8); return; } }
    else if (this.unc.noBlink && B.t < 0) { B.next = Math.max(B.next, 0.3); }
    else { B.next -= dt; if (B.next <= 0 && B.t < 0) { this._startBlink(); B.next = this.rng.interval(2.0, 6.0); } }
    if (B.t < 0) { B.wL = B.wR = 0; return; }
    B.t += dt;
    const shape = (t) => { // close 65ms, hold 35ms, open slower
      const c = 0.065, h = 0.035, o = B.dur - c - h;
      if (t < 0) return 0; if (t < c) return ease.in2(t / c); if (t < c + h) return 1; if (t < c + h + o) return 1 - ease.out2((t - c - h) / o); return 0;
    };
    const t1 = B.t - Math.max(0, B.off), t2 = B.t - Math.max(0, -B.off);
    let wL = shape(t1), wR = shape(t2);
    if (B.dbl) { const g = B.dur + 0.06; wL = Math.max(wL, shape(t1 - g) * 0.92); wR = Math.max(wR, shape(t2 - g) * 0.92); }
    B.wL = wL; B.wR = wR;
    if (B.t > (B.dbl ? 2 : 1) * B.dur + 0.12) { B.t = -1; B.wL = B.wR = 0; }
  }
  blinkNow(dbl) { this.blink.t = -1; this._startBlink(dbl); }

  // the pen goes where the right hand's grip is (bones final). Called from _updateProps, and again whenever
  // something moves the bones after it (a stage pose hook, a jerk frame), so it never floats off the fingers.
  syncPen() { if (this._lastPose) this._placePen(this._lastPose, 0); }
  _placePen(pose, dt) {
    const left = this.penSide === 'L', hand = this.nb(left ? 'leftHand' : 'rightHand');
    const w = clamp(pose.penHeld, 0, 1);
    const hp = this.penGrip.pos.clone(), hq = this.penGrip.q.clone();
    if (left) { hp.x = -hp.x; hq.set(hq.x, -hq.y, -hq.z, hq.w); } // the same grip, mirrored into the left hand
    hand.updateWorldMatrix(true, false);
    const wpos = hand.localToWorld(hp); const wq = hand.getWorldQuaternion(new Q()).multiply(hq);
    // let go all at once (a scare pose, the pound): the pen drops out of the fingers onto the page, never pops
    const pw = this._penW ?? w; this._penW = w;
    if (pw >= 0.98 && w <= 0.02 && !this.penFall && dt > 0) this.penFall = { t: 0, p0: this.pen.position.clone(), q0: this.pen.quaternion.clone(), landed: false };
    if (this.penFall && w > 0.02) this.penFall = null;
    if (this.penFall) {
      const f = this.penFall; f.t += dt; const u = clamp(f.t / 0.3, 0, 1), k = u * u;
      this.pen.position.lerpVectors(f.p0, this.penRest.pos, k); this.pen.quaternion.slerpQuaternions(f.q0, this.penRest.q, Math.min(1, u * 1.3));
      if (u >= 1 && !f.landed) { f.landed = true; this.emit('pendrop', {}); }
      if (u >= 1) this.penFall = null;
      return;
    }
    if (w >= 0.999) {
      this.pen.position.copy(wpos); this.pen.quaternion.copy(wq);
      if (this.penTipTarget) {
        this.pen.updateMatrixWorld(true);
        const n = this.penTipTarget.clone().sub(this.pen.localToWorld(this.penTipLocal.clone()));
        if (n.length() > 0.003) n.setLength(0.003);
        this.pen.position.add(n);
        // the index and thumb flex with it: pen pushed towards the tip -> fingers open a little
        const tipDir = new V3(0, -1, 0).applyQuaternion(wq);
        this.penFlex = clamp(-n.dot(tipDir) * 16, -0.15, 0.15);
      }
    }
    else { this.pen.position.lerpVectors(this.penRest.pos, wpos, ease.sine(w)); this.pen.quaternion.slerpQuaternions(this.penRest.q, wq, ease.sine(w)); }
  }
  _updateProps(pose, dt = 0) {
    const T = this._tmp;
    const hand = this.nb('rightHand');
    this._lastPose = pose; this._placePen(pose, dt);
    // mug
    const mw = clamp(pose.mugHeld, 0, 1);
    if (mw <= 0.001) { this.mug.position.copy(this.mugRest.pos); this.mug.quaternion.copy(this.mugRest.q); }
    else {
      const mpos = hand.localToWorld(this.mugGrip.pos.clone()); const mq = hand.getWorldQuaternion(new Q()).multiply(this.mugGrip.q);
      const e = ease.sine(mw);
      this.mug.position.lerpVectors(this.mugRest.pos, mpos, e); this.mug.quaternion.slerpQuaternions(this.mugRest.q, mq, e);
    }
    const onDesk = mw < 0.02;
    if (onDesk !== this.mugOnDesk) { this.mugOnDesk = onDesk; this.emit(onDesk ? 'cupdown' : 'cupup', {}); }
    this._updatePhone(pose, dt);
    if (this.penHolder) this.penHolder.sync();
    // page flap
    this._updatePage(pose.page, pose.pageDir);
    void T;
  }

  // phone: on the desk (phoneDesk), in the left hand (pinch -> palm by phoneMix), or falling (dropPhone)
  _updatePhone(pose, dt) {
    const ph = this.phone; if (!ph) return;
    const F = this.phoneFall;
    if (F) {
      F.t += dt;
      const t = F.t;
      if (t < F.T) { // airborne: ballistic, tumbling over onto its face
        const u = t / F.T;
        ph.position.lerpVectors(F.p0, F.p1, u); ph.position.y = F.p0.y + F.vy * t - 4.9 * t * t;
        ph.quaternion.slerpQuaternions(F.q0, F.q1, ease.in2(Math.min(1, u * 1.08)));
      } else {
        if (!F.landed) { F.landed = true; this.emit('phoneland', {}); }
        const b = t - F.T; // one small hop off a corner, then a rattle that dies out
        const hop = b < 0.13 ? Math.sin(b / 0.13 * Math.PI) * 0.011 : 0;
        const rat = b < 0.55 ? Math.sin(b * 46) * 0.05 * Math.exp(-b * 9) : 0;
        ph.position.copy(F.p1); ph.position.y += hop;
        ph.quaternion.copy(F.q1).multiply(this._tmp.q3.setFromAxisAngle(F.axis, hop * 9 + rat));
        if (b > 0.6) { this.phoneFall = null; this.phoneDesk.pos.copy(F.p1); this.phoneDesk.q.copy(F.q1); ph.position.copy(F.p1); ph.quaternion.copy(F.q1); this.phoneState = 'down'; this.emit('phonesettle', {}); }
      }
    } else {
      const w = clamp(pose.phoneHeld || 0, 0, 1);
      if (w <= 0.001) { ph.position.copy(this.phoneDesk.pos); ph.quaternion.copy(this.phoneDesk.q); if (this.phoneState === 'held') this.phoneState = this.phoneDesk.faceDown ? 'down' : 'rest'; }
      else {
        const hand = this.nb('leftHand'); hand.updateMatrixWorld(true);
        const m = clamp(pose.phoneMix || 0, 0, 1);
        const lp = this._tmp.v.lerpVectors(this.phonePinch.pos, this.phoneGrip.pos, ease.io(m));
        const lq = this._tmp.q.slerpQuaternions(this.pinchFor().q, this.phoneGrip.q, ease.io(m));
        const wp = hand.localToWorld(lp.clone()), wq = hand.getWorldQuaternion(new Q()).multiply(lq);
        const e = ease.sine(w);
        ph.position.lerpVectors(this.phoneDesk.pos, wp, e); ph.quaternion.slerpQuaternions(this.phoneDesk.q, wq, e);
        this.phoneState = 'held';
      }
    }
    // screen: wakes when lifted, drives the glow on her face (stage reads phoneGlow)
    const on = this.phoneState === 'held' ? clamp((pose.phoneHeld - 0.2) / 0.5, 0, 1) : 0;
    const flare = this.phoneFlare || 0;
    this.phoneGlow = this.phoneState === 'held' || (F && F.t < F.T * 0.6) ? Math.max(on, F ? 1 - F.t / (F.T * 0.6) : 0) : 0;
    const k = clamp(this.phoneGlow * (0.86 + flare * 0.14), 0, 1);
    this.phoneScreen.color.setRGB(0.043 + 0.957 * k, 0.051 + 0.949 * k, 0.075 + 0.925 * k);
    // contact shadow: full on the desk, fades as it lifts
    const sh = this.phoneShadow, hgt = ph.position.y - this.phoneRest.pos.y;
    sh.position.set(ph.position.x, this.phoneRest.pos.y - this.phoneSize[2] / 2 + 0.0006, ph.position.z);
    const tp = this._tmp.v2.set(0, 1, 0).applyQuaternion(ph.quaternion); sh.rotation.set(-Math.PI / 2, 0, Math.atan2(-tp.x, -tp.z));
    sh.material.opacity = 0.38 * clamp(1 - hgt / 0.08, 0, 1);
    sh.visible = ph.visible && sh.material.opacity > 0.01;
  }
  pinchFor() { return this.phoneDesk.faceDown ? this.phonePinchDown : this.phonePinch; }
  // world centre of the phone screen and its facing
  phoneScreenWorld(out = new V3(), nrm) {
    const ph = this.phone; out.set(0, 0, this.phoneSize[2] / 2).applyQuaternion(ph.quaternion).add(ph.position);
    if (nrm) nrm.set(0, 0, 1).applyQuaternion(ph.quaternion);
    return out;
  }
  // let go: it falls from wherever it is and lands face down on the desk at land {x, z, yaw}
  dropPhone(land = {}) {
    const ph = this.phone, PD = this.phoneSize[2];
    const p0 = ph.position.clone(), q0 = ph.quaternion.clone();
    const p1 = new V3(land.x ?? 0.335, this.cfg.desk.top + PD / 2 + 0.0004, land.z ?? 0.335);
    const q1 = phoneQuat(land.yaw ?? 0.42, false);
    const vy = land.vy ?? 0.35, h = Math.max(0.005, p0.y - p1.y);
    const T = (vy + Math.sqrt(vy * vy + 2 * 9.8 * h)) / 9.8;
    this.phoneFall = { t: 0, T, p0, p1, q0, q1, vy, landed: false, axis: new V3(1, 0, 0.3).normalize() };
    this.phoneDesk.faceDown = true; this.phoneState = 'fall';
  }
  // back to the drawn phone, face up, instantly
  resetPhone() { this.phoneFall = null; this.phoneDesk.pos.copy(this.phoneRest.pos); this.phoneDesk.q.copy(this.phoneRest.q); this.phoneDesk.faceDown = false; this.phoneState = 'rest'; }

  _updatePage(u, dir) {
    const page = this.page;
    if (!(u > 0.001 && u < 0.999)) { page.visible = false; return; }
    page.visible = true;
    const pos = page.geometry.attributes.position, base = this.pageBase, w = this.pageW;
    // u: 0 lying on her right page (-X), 1 lying on her left page. Curl lags the free edge.
    const prog = dir > 0 ? u : 1 - u;
    const lift = Math.sin(Math.PI * prog);
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3], bz = base[i * 3 + 2];
      const r = -bx / w; // 0 at spine, 1 at free edge
      const lag = (dir > 0 ? -1 : 1) * 0.55 * lift * r * r;
      const ang = Math.PI * prog + lag; // rotate about the spine (local z axis)
      const rr = -bx;
      pos.setXYZ(i, -rr * Math.cos(ang), rr * Math.sin(ang) + 0.0004 * r, bz);
    }
    pos.needsUpdate = true; page.geometry.computeVertexNormals();
  }

  _contacts(pose) {
    // pen contact from the pen tip's real height: the sound follows what you see
    if (pose.penHeld >= 0.999) {
      const tip = this.pen.localToWorld(this._tmp.v.copy(this.penTipLocal));
      const paper = this.cfg.notebook.top;
      if (!this.penOn && tip.y < paper + 0.0016) { this.penOn = true; if (!this.penMute) this.emit('pen', { on: true }); }
      else if (this.penOn && tip.y > paper + 0.0032) { this.penOn = false; if (!this.penMute) this.emit('pen', { on: false }); }
    } else if (this.penOn) { this.penOn = false; if (!this.penMute) this.emit('pen', { on: false }); }
  }
  setPenMute(m) { if (m && !this.penMute && this.penOn) this.emit('pen', { on: false }); this.penMute = m; }

  penTipWorld(out = new V3()) { return this.pen.localToWorld(out.copy(this.penTipLocal)); }
  eyeWorld(which, out = new V3()) { return this.nb(which + 'Eye').localToWorld(out.copy(this.irisLocal[which])); }

  // snap every spring to the current target (used after hard cuts and for posed renders)
  snapAll(pose) {
    const prevInSnap = this._inSnapAll;
    this._inSnapAll = true;
    const s = this.s;
    s.hip.snap(pose.hip); s.lean.snap(pose.lean); s.head.snap(pose.head);
    s.shL.snap(new V3(pose.shL.x, pose.shL.y, 0)); s.shR.snap(new V3(pose.shR.x, pose.shR.y, 0));
    for (const k in s.expr) s.expr[k].snap(Math.min(0.5, pose.expr[k] || 0));
    s.lid.snap(pose.lid); s.gazeHead.snap(pose.gaze); this.fix.p.copy(pose.gaze); this.fix.micro.set(0, 0, 0);
    for (const k of ['R', 'L']) {
      const h = pose[k]; const st = s[k];
      const qT = this._handFrameQuat(k, h, new Q()); st.q.copy(qT);
      st.wrist.snap(new V3().copy(h.pos).sub(this._effLocal(k, h.eff, new V3()).applyQuaternion(qT)));
      st.pole.snap(h.pole);
    }
    for (let i = 0; i < 3; i++) this.update(pose, 1 / 60, {});
    s.hy.v = s.hp.v = s.hr.v = 0;
    this._inSnapAll = prevInSnap;
    this._snapEpoch = (this._snapEpoch || 0) + 1;
  }
  resetPhysics() { this.vrm.springBoneManager?.reset(); }
}

// rotation that maps local u1 -> world w1 exactly and u2 -> w2 as closely as possible
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
// a phone lying flat on the desk, its top edge pointing away from the lens (turned by yaw); faceUp: screen to the ceiling
function phoneQuat(yaw, faceUp) {
  const top = new V3(Math.sin(yaw), 0, -Math.cos(yaw)), nrm = new V3(0, faceUp ? 1 : -1, 0);
  const x = new V3().crossVectors(top, nrm);
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, top, nrm));
}
export function quatFromPairs(u1, w1, u2, w2, out = new Q()) {
  const a1 = u1.clone().normalize(), a2 = u2.clone().sub(a1.clone().multiplyScalar(u2.dot(a1))).normalize(), a3 = new V3().crossVectors(a1, a2);
  const b1 = w1.clone().normalize(); let b2 = w2.clone().sub(b1.clone().multiplyScalar(w2.dot(b1)));
  if (b2.lengthSq() < 1e-8) b2 = new V3(0, 1, 0).sub(b1.clone().multiplyScalar(b1.y)); b2.normalize();
  const b3 = new V3().crossVectors(b1, b2);
  _m1.makeBasis(a1, a2, a3); _m2.makeBasis(b1, b2, b3);
  _m1.transpose(); _m2.multiply(_m1);
  return out.setFromRotationMatrix(_m2);
}
