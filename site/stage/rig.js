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
    elbowY: 0, elbowSupport: 0, // 1 = the elbow bears weight, wrist twist must not lift it off the support
    straight: false, // hold the hand within WRIST_SIDE of the forearm although the clip drives the wrist itself
    hl: 0, // per-frame half-life override for the wrist spring (0 = default)
  };
}
// how far the eyes go when they move alone and the head stays put (rad)
export const EYES_ALONE = 0.11;
export function makePose() {
  return {
    hinge: 0, hip: new V3(), lean: new V3(), head: new V3(),
    gaze: new V3(0.0, 1.02, 0.34), headFollow: 0.72, eyeSoft: 0, eyesFree: true, fixate: 'auto',
    shL: new THREE.Vector2(), shR: new THREE.Vector2(),
    R: makeHand('R'), L: makeHand('L'),
    expr: { happy: 0, relaxed: 0, sad: 0, surprised: 0, angry: 0 }, lid: 0, mouth: 0,
    breath: 1, noise: 1, blink: true,
    penHeld: 1, mugHeld: 0, mugTip: 0,
    phoneHeld: 0, phoneMix: 0, // phone: 0 on the desk .. 1 in the left hand; mix: 0 pinched by the edges .. 1 lying in the palm
    hl: { body: 0.32, head: 0.2, hand: 0.13, finger: 0.07, sh: 0.2, expr: 0.25, pole: 0.3 },
    still: 0, // 0..1, kills micro-noise and secondary motion (stare)
  };
}
export function copyPose(d, s) {
  d.hinge = s.hinge; d.hip.copy(s.hip); d.lean.copy(s.lean); d.head.copy(s.head); d.gaze.copy(s.gaze);
  d.headFollow = s.headFollow; d.eyeSoft = s.eyeSoft; d.eyesFree = s.eyesFree; d.fixate = s.fixate;
  d.shL.copy(s.shL); d.shR.copy(s.shR);
  for (const k of ['R', 'L']) {
    const a = d[k], b = s[k];
    a.pos.copy(b.pos); a.eff = b.eff; a.a1 = b.a1; a.d1.copy(b.d1); a.a2 = b.a2; a.d2.copy(b.d2); a.pole.copy(b.pole);
    a.grip = b.grip; a.grip2 = b.grip2; a.gmix = b.gmix; a.fingers = b.fingers ? b.fingers.slice() : null; a.hl = b.hl; a.straight = b.straight; a.elbowSupport = b.elbowSupport; a.elbowY = b.elbowY;
  }
  for (const k in s.expr) d.expr[k] = s.expr[k];
  d.lid = s.lid; d.mouth = s.mouth; d.breath = s.breath; d.noise = s.noise; d.blink = s.blink;
  d.penMotion=s.penMotion; d.penHeld = s.penHeld; d.mugHeld = s.mugHeld; d.mugTip = s.mugTip; d.cupPath=s.cupPath; d.phoneHeld = s.phoneHeld; d.phoneMix = s.phoneMix;
  Object.assign(d.hl, s.hl); d.still = s.still;
  return d;
}

const WRIST_SIDE = { thumb: 0.12, little: 0.26 }; // rad

// finger curl presets: [thumb, index, middle, ring, little] x [proximal, intermediate, distal]; thumb also gets opposition.
export const GRIPS = {
  relaxed:   { th: [0.28, 0.24, 0.15], op: 0.28, f: [[0.18, 0.26, 0.14], [0.33, 0.41, 0.22], [0.48, 0.56, 0.30], [0.64, 0.70, 0.38]] },
  open_palm: { th: [0.14, 0.10, 0.06], op: 0.18, f: [[0.08, 0.10, 0.05], [0.22, 0.24, 0.11], [0.37, 0.38, 0.18], [0.53, 0.52, 0.25]] },
  cup:       { th: [0.26, 0.24, 0.16], op: 0.46, f: [[0.32, 0.38, 0.22], [0.47, 0.53, 0.29], [0.63, 0.68, 0.36], [0.79, 0.82, 0.44]] },
  pen:       { th: [0.45, 0.40, 0.35], op: 0.65, f: [[0.72, 0.85, 0.45], [0.85, 1.05, 0.55], [1.12, 1.20, 0.65], [1.28, 1.25, 0.70]] },
  penrest:   { th: [0.35, 0.30, 0.25], op: 0.45, f: [[0.50, 0.65, 0.35], [0.80, 0.85, 0.40], [1.00, 0.95, 0.50], [1.10, 1.00, 0.50]] },
  mug:       { th: [0.25, 0.15, 0.10], op: 0.70, f: [[0.85, 0.75, 0.45], [0.95, 0.85, 0.50], [1.00, 0.85, 0.50], [1.05, 0.85, 0.50]] },
  hook:      { th: [0.55, 0.45, 0.30], op: 0.35, f: [[0.25, 1.45, 1.05], [0.22, 1.50, 1.05], [0.28, 1.45, 1.00], [0.34, 1.35, 0.95]] }, // fingers hooked over an edge (breakout)
  flat:      { th: [0.12, 0.08, 0.05], op: 0.10, f: [[0.06, 0.08, 0.04], [0.15, 0.16, 0.08], [0.25, 0.25, 0.12], [0.35, 0.34, 0.16]] },
  press:     { th: [0.02, 0.0, -0.04], op: 0.02, spread: 0.085, f: [[0.02, 0.0, -0.05], [0.02, 0.0, -0.05], [0.02, 0.0, -0.05], [0.02, 0.0, -0.05]] }, // 整只手贴平在玻璃上：四指一样直，微微张开，指尖往后压
  blade:     { th: [0.52, 0.10, 0.04], op: 0.48, tight: 1, f: [[0.02, 0.02, 0.01], [0.02, 0.02, 0.01], [0.03, 0.03, 0.01], [0.04, 0.04, 0.02]] },
  rest:      { th: [0.46, 0.34, 0.22], op: 0.45, spread: 0.045, f: [[0.16, 0.34, 0.22], [0.22, 0.42, 0.26], [0.30, 0.50, 0.30], [0.38, 0.58, 0.34]] },
  bezel_hold: { th: [0.80, 0.50, 0.28], op: 0.88, f: [[0.24, 1.42, 1.02], [0.21, 1.48, 1.04], [0.27, 1.44, 0.98], [0.33, 1.34, 0.94]] }, // natural tucked-thumb right-border grip (no 90-deg hitchhiker thumb)
  tap:     { th: [0.34, 0.28, 0.20], op: 0.42, f: [[0.22, 0.30, 0.16], [0.26, 0.34, 0.18], [0.52, 0.62, 0.36], [0.62, 0.70, 0.40]] },
  type:    { th: [0.42, 0.30, 0.20], op: 0.45, spread: 0.05, f: [[0.32, 0.64, 0.32], [0.22, 0.68, 0.32], [0.16, 0.66, 0.30], [0.08, 0.54, 0.26]] },
  fist:    { th: [0.55, 0.55, 0.50], op: 0.85, wrap: 1, f: [[1.45, 1.55, 0.95], [1.50, 1.60, 0.95], [1.50, 1.60, 0.95], [1.45, 1.55, 0.90]] },
  goggle:  { th: [0.68, 0.56, 0.44], op: 1.06, ok: 1.25, f: [[1.08, 1.18, 0.72], [0.04, 0.06, 0.03], [0.08, 0.10, 0.05], [0.12, 0.14, 0.06]] },
  loose:   { th: [0.30, 0.30, 0.20], op: 0.20, f: [[0.35, 0.45, 0.25], [0.42, 0.52, 0.30], [0.50, 0.58, 0.32], [0.56, 0.60, 0.34]] },
  point:   { th: [0.50, 0.50, 0.40], op: 0.70, f: [[0.05, 0.05, 0.02], [1.40, 1.50, 0.90], [1.45, 1.55, 0.90], [1.40, 1.50, 0.85]] },
  sword:   { th: [0.60, 0.62, 0.55], op: 0.95, tight: 1, f: [[0.02, 0.03, 0.02], [0.02, 0.03, 0.02], [1.42, 1.55, 0.90], [1.40, 1.50, 0.85]] }, // 剑指：食指中指并拢伸直
  peace:   { th: [0.60, 0.62, 0.55], op: 0.95, spread: 0.2, f: [[0.0, 0.02, 0.01], [0.0, 0.02, 0.01], [1.42, 1.55, 0.90], [1.40, 1.50, 0.85]] }, // 比耶
  heart:   { th: [0.12, 0.26, 0.28], op: 0.85, f: [[0.42, 0.54, 0.22], [1.45, 1.55, 0.90], [1.45, 1.55, 0.90], [1.40, 1.50, 0.85]] },
  wave:      { th: [0.16, 0.12, 0.06], op: 0.16, f: [[0.07, 0.09, 0.04], [0.22, 0.23, 0.10], [0.37, 0.37, 0.17], [0.53, 0.51, 0.24]] },
  thumb:   { th: [-0.10, -0.05, 0.0], op: 0.05, f: [[1.45, 1.55, 0.95], [1.50, 1.60, 0.95], [1.50, 1.60, 0.95], [1.45, 1.55, 0.90]] },
  pinch:   { th: [0.35, 0.40, 0.35], op: 0.80, f: [[0.70, 0.80, 0.45], [0.75, 0.80, 0.40], [0.90, 0.85, 0.45], [1.00, 0.90, 0.45]] },
  // 四指在背后托着，拇指从左边绕上来落在屏幕上。角度按她的骨长解出来的，和 phoneGrip 是一套，改一个就要一起重解
  phone:   { th: [0.12, 0.10, 0.06], op: 0.62, f: [[0.41, 0.46, 0.09], [0.6, 0.59, 0.38], [0.68, 0.72, 0.42], [0.89, 0.27, 0.2]],
    thumb: [[0.3213, -0.2485, 0.2877, 0.8673], [0.2073, 0.2175, -0.4292, 0.8518], [0.0, 0.2474, 0.0, 0.9689]],
    thumbUp: [[0.3479, -0.2406, 0.2565, 0.8691], [0.0867, 0.2421, -0.1794, 0.9496], [0.0, 0.0641, 0.0, 0.9979]] }, // thumbUp：往上划到头
  splay:   { th: [-0.05, -0.05, 0.0], op: 0.0, f: [[-0.08, 0.0, 0.0], [-0.06, 0.0, 0.0], [-0.04, 0.0, 0.0], [0.0, 0.02, 0.0]] }, // let go, fingers flung open
  claw_reach: { th: [0.34, 0.56, 0.64], op: 0.36, spread: 0.22, f: [[-0.09, 0.74, 0.88], [-0.12, 0.68, 0.85], [-0.06, 0.80, 0.92], [0.04, 0.90, 0.96]] },
  frame_clutch: { th: [0.48, 0.52, 0.38], op: 0.54, spread: 0.14, f: [[0.18, 1.28, 0.98], [0.14, 1.34, 1.02], [0.22, 1.32, 0.98], [0.30, 1.24, 0.92]] },
  desk_brace: { th: [0.30, 0.22, 0.12], op: 0.04, spread: 0.025, f: [[0.08, 0.11, 0.06], [0.12, 0.16, 0.08], [0.17, 0.22, 0.12], [0.23, 0.28, 0.15]] }, // natural narrow-thumb desk press
  demand_palm: { th: [0.24, 0.18, 0.10], op: 0.34, spread: 0.075, f: [[0.20, 0.26, 0.14], [0.26, 0.34, 0.18], [0.33, 0.42, 0.22], [0.40, 0.48, 0.26]] }, // natural quiet cupped palm-up waiting for pen
  frame_touch: { th: [0.26, 0.20, 0.12], op: 0.22, spread: 0.045, f: [[0.18, 0.30, 0.18], [0.22, 0.36, 0.22], [0.28, 0.42, 0.25], [0.34, 0.46, 0.27]] }, // light natural fingers resting on inner vertical frame
  // 两手比取景框：食指伸直，拇指在掌面里往外张开，另外三指收进掌心。fan：指根往拇指那边张多少（弧度）。按骨长解的，和 motions/finger_camera.js 是一套
  finder_top:    { th: [-0.175, -0.30, -0.15], op: -1.371, fan: [-0.007, -0.03, 0, 0.03], f: [[0, 0, 0], [1.28, 1.42, 0.80], [1.36, 1.46, 0.82], [1.38, 1.44, 0.80]] },
  finder_bottom: { th: [-0.35, -0.30, -0.15], op: -1.312, fan: [-0.142, -0.03, 0, 0.03], f: [[0.111, 0.156, 0.089], [1.28, 1.42, 0.80], [1.36, 1.46, 0.82], [1.38, 1.44, 0.80]] },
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

// 睫毛是一条很细的实心带子，低头时撑不住眼形：同一条线往下错开一点再画一遍，等于描粗。网格、骨骼、表情都共用原来那条
const LASH = 0.0009; // m
function thickLash(scene) {
  const lines = []; scene.traverse((o) => { if (o.isSkinnedMesh && /Eyeline/.test([].concat(o.material)[0].name)) lines.push(o); });
  for (const o of lines) {
    const m = new THREE.MeshBasicMaterial({ color: 0x1a100e, side: THREE.DoubleSide }); m.name = 'FaceEyeline_thick';
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', `transformed.y -= ${LASH};\n#include <skinning_vertex>`); };
    const c = new THREE.SkinnedMesh(o.geometry, m); c.bind(o.skeleton, o.bindMatrix);
    c.morphTargetInfluences = o.morphTargetInfluences; c.morphTargetDictionary = o.morphTargetDictionary;
    c.frustumCulled = false; c.renderOrder = o.renderOrder; c.layers.mask = o.layers.mask; o.add(c);
  }
}

// ---------- the rig ----------
export async function loadRig(url, scene, cfg, rng) {
  const loader = new GLTFLoader(); loader.register((p) => new VRMLoaderPlugin(p));
  const gltf = await loader.loadAsync(url);
  const vrm = gltf.userData.vrm;
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  vrm.scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  thickLash(vrm.scene);
  scene.add(vrm.scene);
  return new Rig(vrm, scene, cfg, rng);
}

// ---------- her long hair ----------
// The stock springs only push joint after joint out of whatever it touches: a lock that met her shoulder bent in an S, and
// where it ended up depended on what she had done before. Here every long lock has its place, the shape it was modelled
// with: two lie on the front of her shirt, the rest go down her back. Each frame the whole curve is laid out from her pose
// alone (the same pose always gives the same hair), eased round her body as one line, and the lock follows it with a
// little weight, the tip last. The staged ways of hanging (over the face, limp, upside down, light bangs) stay with the
// springs; _w() fades between the two.
class LongHair {
  constructor(rig, chains) {
    this.rig = rig; this.L = []; this.fresh = true;
    this.head = rig.vrm.humanoid.getRawBoneNode('head');
    const hq = this.head.getWorldQuaternion(new Q()), root = rig.root.getWorldQuaternion(new Q()).invert();
    for (const js of chains.values()) {
      if (js.length < 4 || js.some((j) => !j.child)) continue;
      js.sort((a, b) => (a.bone.name < b.bone.name ? -1 : 1));
      // the modelled curve, as directions in the head's own frame
      const dir = [], q = new Q(), len = [];
      for (const j of js) { q.multiply(j._initialLocalRotation); dir.push(j._boneAxis.clone().applyQuaternion(q)); len.push(j._initialLocalChildPosition.length()); }
      const n = js.length + 1, vs = () => Array.from({ length: n }, () => new V3()), up = dir.map((d) => d.clone().applyQuaternion(hq).applyQuaternion(root));
      this.L.push({ js, n, dir, up, len, bend: up.map((d, i) => (i ? up[i - 1].angleTo(d) : 0)), front: js.length === 4 ? 1 : -1, t: vs(), x: vs(), v: vs(), p: vs(), d: vs(),
        cols: [...new Set(js.flatMap((j) => j.colliderGroups).flatMap((g) => g.colliders))].filter((c) => !/Leg|_Head|_Neck/.test(c.parent.name)).map((c) => ({ c, arm: /LowerArm|Hand/.test(c.parent.name), r: /UpperArm|Shoulder/.test(c.parent.name) ? 0.016 : 0 })) });
    }
  }
  snap() { this.fresh = true; }
  _w() {
    const r = this.rig; if (r.hairLight || r.ibWalkout) return 0;
    return 1 - clamp(Math.max(r.hairBack || 0, r.hairFront || 0, r.hairFall || 0), 0, 1);
  }
  // out of her body, along her front or her back (never sideways); the whole line moves over with it, so nothing kinks
  _clear(l, P, rad, rounds) {
    const T = LongHair.T, desk = this.rig.cfg.desk, near = desk.front - desk.depth;
    for (let k = 0; k < rounds; k++) {
      for (let i = 1; i < l.n; i++) {
        const d = l.d[i].set(0, 0, 0), q = T.q;
        for (const { c, arm, r } of l.cols) {
          q.copy(P[i]).add(d);
          const dist = c.shape.calculateCollision(c.colliderMatrix, q, rad + r, T.n); if (!(dist < 0)) continue;
          if (arm) d.addScaledVector(T.n, -dist);
          else d.addScaledVector(T.e.copy(T.f).multiplyScalar(l.front), Math.min(0.05, -dist / Math.max(0.4, T.n.dot(T.e))));
        }
        const y = P[i].y + d.y; if (P[i].z + d.z > near && y < desk.top + 0.012 && y > desk.top - 0.12) d.y += desk.top + 0.012 - y;
      }
      for (let m = 0; m < 2; m++) {
        for (let i = 1; i < l.n; i++) l.p[i].copy(l.d[i]).multiplyScalar(0.5).addScaledVector(l.d[i - 1], 0.25).addScaledVector(l.d[Math.min(l.n - 1, i + 1)], 0.25);
        for (let i = 1; i < l.n; i++) l.d[i].copy(l.p[i]);
      }
      for (let i = 1; i < l.n; i++) P[i].add(l.d[i]);
      this._len(l, P);
    }
  }
  // every piece keeps its length, and no joint bends much more than it was modelled to
  _len(l, P) {
    const { q: d, a: u, e } = LongHair.T;
    for (let i = 1; i < l.n; i++) {
      d.subVectors(P[i], P[i - 1]).normalize();
      if (i > 1) {
        const an = u.angleTo(d), lim = l.bend[i - 1] + 0.32;
        if (an > lim) { e.copy(d).addScaledVector(u, -d.dot(u)).normalize(); d.copy(u).multiplyScalar(Math.cos(lim)).addScaledVector(e, Math.sin(lim)); }
      }
      u.copy(d); P[i].copy(P[i - 1]).addScaledVector(d, l.len[i - 1]);
    }
  }
  update(dt) {
    const T = LongHair.T || (LongHair.T = { f: new V3(), e: new V3(), n: new V3(), q: new V3(), a: new V3(), hq: new Q(), yq: new Q(), wq: new Q(), tq: new Q(), sq: new Q(), m: new THREE.Matrix4() });
    const r = this.rig, w = this._w(), t = r._hairT || 0, air = r.hairAirK ?? 1;
    if (w <= 0) { this.fresh = true; return; }
    r.nb('upperChest').getWorldQuaternion(T.wq); T.f.set(0, 0, 1).applyQuaternion(T.wq).setY(0).normalize();
    T.yq.setFromUnitVectors(T.a.set(0, 0, 1), T.f); this.head.getWorldQuaternion(T.hq);
    for (const l of this.L) {
      const P = l.t; l.js[0].bone.getWorldPosition(P[0]);
      // near the scalp it goes with the head; further down it hangs in the shape it was modelled with, whichever way she looks
      for (let i = 1; i < l.n; i++) {
        const k = 0.55 * Math.max(0, 1 - (i - 1) / 2.5);
        T.q.copy(l.up[i - 1]).applyQuaternion(T.yq).multiplyScalar(1 - k).addScaledVector(T.a.copy(l.dir[i - 1]).applyQuaternion(T.hq), k).normalize();
        const s = 0.012 * air * i / l.n * (Math.sin(t * 0.61 - i * 0.35 + l.up[0].x * 9) + 0.5 * Math.sin(t * 1.37 - i * 0.5 + 1.1));
        T.q.x += s; T.q.normalize(); P[i].copy(P[i - 1]).addScaledVector(T.q, l.len[i - 1]);
      }
      this._clear(l, P, l.front > 0 ? 0.013 : 0.018, 3);
      const X = l.x, jump = X[0].distanceTo(P[0]) > 0.15;
      if (this.fresh || jump) for (let i = 0; i < l.n; i++) { X[i].copy(P[i]); l.v[i].set(0, 0, 0); }
      else {
        X[0].copy(P[0]); const n = Math.min(6, Math.max(1, Math.ceil(dt * 90))), h = dt / n;
        for (let i = 1; i < l.n; i++) {
          const o = 15 - 8 * i / (l.n - 1), v = l.v[i];
          for (let m = 0; m < n; m++) { v.addScaledVector(T.a.subVectors(P[i], X[i]), o * o * h).multiplyScalar(Math.exp(-1.5 * o * h)); X[i].addScaledVector(v, h); }
        }
        this._len(l, X); this._clear(l, X, l.front > 0 ? 0.009 : 0.013, 1);
      }
      let parent = l.js[0].bone.parent;
      for (let i = 0; i < l.js.length; i++) {
        const j = l.js[i], b = j.bone; T.tq.setFromRotationMatrix(T.m.extractRotation(parent.matrixWorld)).multiply(j._initialLocalRotation).invert();
        T.sq.setFromUnitVectors(j._boneAxis, T.a.subVectors(X[i + 1], X[i]).normalize().applyQuaternion(T.tq)).premultiply(j._initialLocalRotation);
        if (w < 1) b.quaternion.slerp(T.sq, w); else b.quaternion.copy(T.sq);
        b.updateMatrix(); b.matrixWorld.multiplyMatrices(parent.matrixWorld, b.matrix); parent = b;
        // the springs start from here when a staged way of hanging takes over
        const c = T.q.copy(j._initialLocalChildPosition).applyMatrix4(b.matrixWorld); j._prevTail.copy(j._currentTail); j._currentTail.copy(c);
      }
      for (const ch of parent.children) ch.updateWorldMatrix(false, true);
    }
    this.fresh = false;
  }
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
    this._buildDesk();

    // smoothed state
    const p = makePose();
    this.target = makePose();
    this.s = {
      hinge: new S1(), hip: new S3(), lean: new S3(), head: new S3(), shL: new S3(), shR: new S3(),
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
    // 初始坐姿和 leave_frame 起身前一致，大腿沿座面向前，小腿垂下。
    for (const side of ['left', 'right']) {
      this.nb(side + 'UpperLeg').quaternion.setFromEuler(new THREE.Euler(-1.46, side === 'left' ? -0.025 : 0.025, 0, 'YXZ'));
      this.nb(side + 'LowerLeg').rotation.x = 1.52;
    }
    this._buildProps();
    copyPose(this.target, p);
  }

  on(evt, fn) { (this.listeners[evt] ||= new Set()).add(fn); return () => this.listeners[evt].delete(fn); }
  emit(evt, payload) { for (const fn of [...(this.listeners[evt] || [])]) { try { fn(payload); } catch (e) { console.error('[rig]', evt, e); } } }

  _handState(side) {
    const h = makeHand(side);
    return { wrist: new S3(h.pos), q: new Q(), pole: new S3(h.pole), curls: new Float32Array(16), cs: Array.from({ length: 17 }, () => new S1()) };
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
    this.vrm.scene.traverse((o) => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) { if (/EyeIris/.test(m.name) && !/Outline/.test(m.name)) this.mats.iris = m; if (/EyeHighlight/.test(m.name)) { this.mats.highlight = m; this.highlightMesh = o; } }
    });
    this.irisTex0 = this.mats.iris ? { map: this.mats.iris.map, shade: this.mats.iris.shadeMultiplyTexture } : null;
    // toon terminator on the nose: with the default hard ramp a few nose triangles flip to "lit" while the
    // rest of the face is in shade, which reads as a white smear in the close shot. A softer, lit-biased
    // ramp on the skin keeps the face one tone, and keeps the lamp's warm cheek apart from the cool shadow.
    this.vrm.scene.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (/^(Face|Body)_\d+_SKIN$/.test(m.name) && m.uniforms) { m.uniforms.shadeColorFactor.value.setRGB(0.46, 0.35, 0.40); m.uniforms.shadingShiftFactor.value = -0.16; m.uniforms.shadingToonyFactor.value = 0.46; }
        // the paper-white T-shirt outshone the dim room: a washed grey-white instead
        if (/^Tops/.test(m.name) && m.uniforms && !/Outline/.test(m.name)) { m.uniforms.litFactor.value.multiplyScalar(0.8); m.uniforms.shadeColorFactor.value.multiplyScalar(0.72); }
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
    if (!sb || dt <= 1 / 50) { v.update(dt); this._locks?.update(dt); return; }
    v.humanoid.update(); v.lookAt?.update(dt); v.expressionManager?.update(); v.nodeConstraintManager?.update();
    const n = Math.min(6, Math.ceil(dt * 60)); for (let i = 0; i < n; i++) sb.update(dt / n);
    v.materials?.forEach((m) => m.update?.(dt));
    this._locks?.update(dt);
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

  // ---------- the desk in front of her ----------
  // One object, shared by every page that shows her at the desk: deskMask is the depth-only desk (hides what is under
  // the top), and while it is visible her clothes and torso are also cut along the line of sight over the desk's rear
  // edge. She sits closer than the rear edge, so without that cut her belly stands in the desk top. Hiding deskMask
  // (full-body rooms, breakout) turns the cut off with it. Arms, hands and hair are never cut.
  // The cut only reaches a hand's breadth above the top (low): leaning far over the desk, her chest and shoulders are
  // above that and stay whole.
  _buildDesk() {
    const d = this.cfg.desk;
    const mask = this.deskMask = new THREE.Mesh(new THREE.BoxGeometry(d.width, 1.2, d.depth), new THREE.MeshBasicMaterial({ colorWrite: false }));
    mask.name = 'desk_mask'; mask.renderOrder = -10;
    mask.position.set(d.x, d.top - 0.6, d.front - d.depth / 2);
    this.scene.add(mask);
    this._splitTorsoSkin();
    const plane = this.deskPlane = new THREE.Plane(), low = new THREE.Plane(new V3(0, 1, 0), -(d.top + 0.045)), cam = new V3(), a = new V3(), b = new V3(), hip = new V3();
    const aim = (renderer, scene, camera) => {
      renderer.localClippingEnabled = true;
      const rear = mask.position.z - d.depth / 2;
      cam.setFromMatrixPosition(camera.matrixWorld);
      // climbing over the desk: the line drops to the floor as her hips pass the edge (a chair pulled in is still sitting)
      const over = clamp((this.nb('hips').getWorldPosition(hip).z - (this.bodyOff?.z || 0) - rear - 0.03) / 0.09, 0, 1);
      const top = mask.position.y + 0.6 - over;
      if (!mask.visible || !mask.layers.test(camera.layers) || cam.z <= rear || cam.y <= top) { plane.normal.set(0, 1, 0); plane.constant = 1000; return; }
      a.set(d.x - 1, top, rear); b.set(d.x + 1, top, rear);
      plane.setFromCoplanarPoints(cam, a, b);
      if (plane.normal.y < 0) plane.negate();
    };
    this.vrm.scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      let cutHere = false;
      for (const m of [].concat(o.material)) {
        if (!/^(Tops|Bottoms|Gown)_/.test(m.name) && !m.userData.isTorsoSkin) continue;
        m.clipping = true; m.clippingPlanes = [plane, low]; m.clipIntersection = true; cutHere = true;
      }
      if (cutHere) o.onBeforeRender = aim;
    });
  }
  _splitTorsoSkin() {
    this.vrm.scene.traverse((node) => {
      if (!node.isSkinnedMesh || !node.geometry?.index || node.geometry.userData?._torsoSkinSplit) return;
      const mats = Array.isArray(node.material) ? [...node.material] : (node.material ? [node.material] : []);
      if (!mats.length || !mats.some((m) => /^Body_.*_SKIN/.test(m?.name || ''))) return;

      const idx = node.geometry.index;
      const pos = node.geometry.attributes.position;
      const si = node.geometry.attributes.skinIndex;
      const sw = node.geometry.attributes.skinWeight;
      if (!pos) return;

      const bones = node.skeleton?.bones || [];
      const nonTorsoBones = new Set();
      bones.forEach((b, bi) => {
        if (/Shoulder|Arm|Hand|Finger|Thumb|Index|Middle|Ring|Little|Neck|Head|LowerLeg|Foot|Toe/i.test(b?.name || '')) {
          nonTorsoBones.add(bi);
        }
      });

      const isTorsoVert = (vi) => {
        const x = pos.getX(vi), y = pos.getY(vi);
        if (y < 0.72 || y > 1.20 || Math.abs(x) > 0.175) return false;
        if (si && sw) {
          for (let c = 0; c < 4; c++) {
            const w = sw.getComponent(vi, c);
            if (w > 0.02 && nonTorsoBones.has(si.getComponent(vi, c))) return false;
          }
        }
        return true;
      };

      const skinMatIndices = [];
      mats.forEach((m, mi) => {
        if (/^Body_.*_SKIN/.test(m?.name || '') && !m?.userData?.isTorsoSkin) skinMatIndices.push(mi);
      });
      if (!skinMatIndices.length) return;

      const origGroups = node.geometry.groups.length
        ? node.geometry.groups.map((g) => ({ ...g }))
        : [{ start: 0, count: idx.count, materialIndex: 0 }];

      const targetRanges = new Map();
      for (const g of origGroups) {
        if (!skinMatIndices.includes(g.materialIndex)) continue;
        const key = `${g.start}:${g.count}`;
        if (!targetRanges.has(key)) targetRanges.set(key, { start: g.start, count: g.count, groups: [] });
        targetRanges.get(key).groups.push(g);
      }
      if (!targetRanges.size) return;

      const newGroups = [];
      const handledGroups = new Set();
      let splitAny = false;

      for (const range of targetRanges.values()) {
        const kept = [];
        const torso = [];
        for (let k = range.start; k < range.start + range.count; k += 3) {
          const a = idx.getX(k), b = idx.getX(k + 1), c = idx.getX(k + 2);
          if (isTorsoVert(a) && isTorsoVert(b) && isTorsoVert(c)) {
            torso.push(a, b, c);
          } else {
            kept.push(a, b, c);
          }
        }
        if (!torso.length) continue;
        splitAny = true;

        let ptr = range.start;
        for (let i = 0; i < kept.length; i++) idx.setX(ptr++, kept[i]);
        const torsoStart = ptr;
        for (let i = 0; i < torso.length; i++) idx.setX(ptr++, torso[i]);

        for (const g of range.groups) {
          handledGroups.add(g);
          const baseMat = mats[g.materialIndex];
          const torsoMat = baseMat.clone();
          torsoMat.name = baseMat.name;
          torsoMat.userData = { ...(baseMat.userData || {}), isTorsoSkin: true };
          if (Array.isArray(this.vrm.materials)) {
            this.vrm.materials.push(torsoMat);
          } else if (this.vrm.materials?.add) {
            this.vrm.materials.add(torsoMat);
          }
          const torsoMatIdx = mats.length;
          mats.push(torsoMat);

          newGroups.push({ start: range.start, count: kept.length, materialIndex: g.materialIndex });
          newGroups.push({ start: torsoStart, count: torso.length, materialIndex: torsoMatIdx });
        }
      }

      if (!splitAny) return;
      for (const g of origGroups) {
        if (!handledGroups.has(g)) newGroups.push(g);
      }
      idx.needsUpdate = true;
      node.geometry.clearGroups();
      for (const g of newGroups) node.geometry.addGroup(g.start, g.count, g.materialIndex);
      node.material = mats;
      node.geometry.userData._torsoSkinSplit = true;
    });
  }

  // ---------- extra hair colliders: the stock ones are thinner than the loose T-shirt ----------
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
      mk('spine', [-0.06, 0.02, 0.03], [0.06, 0.02, 0.03], 0.1),
      mk('chest', [-0.065, 0.0, 0.02], [0.065, 0.0, 0.02], 0.102),
      mk('upperChest', [-0.075, 0.0, 0.02], [0.075, 0.0, 0.02], 0.1),
    ].filter(Boolean);
    const wp = (n) => this.vrm.humanoid.getRawBoneNode(n)?.getWorldPosition(new V3());
    for (const sd of ['left', 'right']) {
      const s0 = wp(sd + 'Shoulder'), u0 = wp(sd + 'UpperArm'), l0 = wp(sd + 'LowerArm'), h0 = wp(sd + 'Hand'); if (!s0 || !u0 || !l0 || !h0) continue;
      const su = u0.clone().sub(s0), ul = l0.clone().sub(u0), lh = h0.clone().sub(l0);
      const a = mk(sd + 'Shoulder', [su.x * 0.3, su.y * 0.3 + 0.014, su.z * 0.3], [su.x, su.y + 0.014, su.z], 0.042);
      const b = mk(sd + 'UpperArm', [0, 0.008, 0], [ul.x * 0.45, ul.y * 0.45 + 0.008, ul.z * 0.45], 0.047);
      // Elbow and forearm: with her arms on the desk the long side locks used to pass through the bare arm (a jagged pale seam)
      const e = mk(sd + 'LowerArm', [0, 0, 0], [lh.x * 0.75, lh.y * 0.75, lh.z * 0.75], 0.048);
      if (a) cols.push(a); if (b) cols.push(b); if (e) cols.push(e);
    }
    const group = { name: 'shirt', colliders: cols };
    for (const j of sm.joints) if (/Hair/i.test(j.bone.name) && !j.colliderGroups.includes(group)) j.colliderGroups.push(group);
    sm._isSortedJointsDirty = true; // three-vrm must re-read the groups, or the new colliders never follow her and the hair goes through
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
    this.hairSoft = { st: 0.4, df: 0.72, gp: 0.32 };
    for (const v of all.values()) {
      v.st0 = v.st; v.df0 = v.df; v.gp0 = v.gp;
      v.st = v.st * this.hairSoft.st; v.df = clamp(Math.max(this.hairSoft.df, v.df), 0, 0.86); v.gp = Math.max(v.gp, this.hairSoft.gp);
      if (!(v.g.lengthSq() > 0.5)) v.g.set(0, -1, 0);
      v.s.stiffness = v.st; v.s.dragForce = v.df; v.s.gravityPower = v.gp; v.s.gravityDir.copy(v.g);
    }
    this._hairAll = [...all.values()]; this.hairFront = 0; this.hairFrontDir = null;
    this._locks = new LongHair(this, chains);
  }
  _applyHairBack() {
    const k = clamp(this.hairBack || 0, 0, 1), kf = clamp(this.hairFront || 0, 0, 1);
    if (!this._hairBack?.length) return;
    const kd = clamp(this.hairFall || 0, 0, 1), fd = this.hairFrontDir, hl = this.hairLight ? 'L' : '', key = `${hl}${k}|${kf}|${kd}|${fd ? fd.x + ',' + fd.z : ''}`;
    // exact values, no rounding: a rounded key skips the last step of an ease back to rest (0.0004 -> 0 reads as
    // the same key) and the spring settings keep that last step for good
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
    const springs = [...this.vrm.springBoneManager.joints].map(j =>
      [j, j.bone.quaternion.clone(), j._currentTail.clone(), j._prevTail.clone()]);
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
    this.nb('hips').position.copy(hip); H.update();
    for (const [j, q, tail, prev] of springs) {
      j.bone.quaternion.copy(q); j.bone.updateMatrix();
      j._currentTail.copy(tail); j._prevTail.copy(prev);
    }
    this.vrm.scene.updateMatrixWorld(true);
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
    // A low-profile keyboard between the near edge and the notebook.
    // Key tops and the typing IK share a single world-space reference.
    const kb=this.keyboard=new THREE.Group();
    kb.name='desk_keyboard';
    const base=new THREE.Mesh(new THREE.BoxGeometry(.31,.009,.094),toon(0x343947));
    kb.add(base);
    const key=new THREE.BoxGeometry(.016,.006,.015);
    const caps=new THREE.InstancedMesh(key,toon(0x939ba9),16*5);
    for(let i=0;i<80;i++) {
      const x=i%16, row=Math.floor(i/16);
      caps.setMatrixAt(i,new THREE.Matrix4().makeTranslation((x-7.5)*.0185,.007,(row-2)*.017));
      caps.setColorAt(i,new THREE.Color(i===32?0xe9a066:row===4?0x9cabbf:0xffffff));
    }
    kb.add(caps);
    kb.position.set(0,c.desk.top+.0045,.185);
    this.scene.add(kb);
    const paper=document.createElement('canvas');
    paper.width=510;paper.height=290;
    const ink=paper.getContext('2d');
    const map=new THREE.CanvasTexture(paper);
    map.colorSpace=THREE.SRGBColorSpace;
    const card=new THREE.Mesh(new THREE.PlaneGeometry(.154,.089),new THREE.MeshBasicMaterial({map}));
    card.rotation.order='YXZ';card.rotation.x=-Math.PI/2;
    card.userData.clear=()=>{
      ink.fillStyle='#f6c668'; ink.fillRect(0,0,paper.width,paper.height);
      ink.strokeStyle='#df9b47';ink.lineWidth=5; ink.strokeRect(10,10,490,270);
      ink.strokeStyle='#33293b';ink.lineWidth=4;ink.lineCap='round';ink.beginPath();
      map.needsUpdate=true;
    };
    card.userData.trace=point=>{
      const p=card.worldToLocal(point.clone());
      const x=(.5+p.x/.154)*510,y=(.5-p.y/.089)*290;
      if(Math.abs(p.z)<.0025){ink.lineTo(x,y);ink.stroke();map.needsUpdate=true;}
      else ink.beginPath();
    };
    card.name='note-card';card.visible=false;
    this.scene.add(card);this.card=card;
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
    // tripod grip: held by the pads ~2.5 cm above the tip, in front of the index and middle fingers so neither has to
    // reach sideways for it; past the index knuckle it lies in the web of the thumb. The fingers are solved onto it.
    const tip = new V3(-0.092, -0.067, 0.020), back = new V3(-0.033, 0.056, 0.039);
    const axis = back.clone().sub(tip).normalize();
    this.penGrip = { pos: back.clone().add(tip).multiplyScalar(0.5), q: new Q().setFromUnitVectors(new V3(0, 1, 0), axis) };
    this.penTipLocal = new V3(0, -L / 2, 0); this.penCapLocal = new V3(0, L / 2, 0);
    this.penAxisHand = axis.clone().negate(); // tip direction in the hand frame
    this._initPenHold(tip, back);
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
    // grip: 斜躺在四根手指上，屏幕朝她；斜着握，手腕才不用往后折
    this.phoneGrip = { pos: new V3(0.0739, -0.0223, 0.0439), q: new Q(0.6292, 0.0823, -0.2368, 0.7357) };
    // pinch: picked up off the desk from above (palm down, fingers along it towards its bottom edge), screen up
    this.phonePinch = { pos: new V3(0.075, -0.026, 0.0), q: new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(0, 0, -1), new V3(-1, 0, 0), new V3(0, 1, 0))) };
    // lying face down (after a drop): same hold from above, the screen against the palm
    this.phonePinchDown = { pos: this.phonePinch.pos, q: new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(0, 0, 1), new V3(-1, 0, 0), new V3(0, -1, 0))) };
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
      case 'pen': out.lerpVectors(this.penHold.pinch, this.penHold.tip, ease.sine(this._penW)); if (side !== 'R') out.x = -out.x; return out; // left hand: mirrored grip
      case 'pinch': out.copy(this.penHold.pinch); if (side !== 'R') out.x = -out.x; return out;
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
    s.hinge.to(pose.hinge, H.body, bdt); s.hip.to(pose.hip, H.body, bdt); s.lean.to(pose.lean, H.body, bdt);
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
    // 骨盆绕髋关节前倾，大腿留在座面方向。只施加这帧比上一帧多出来的转角。
    const hinge = Math.abs(s.hinge.x) < 1e-6 ? 0 : s.hinge.x;
    const delta = hinge - (this._hipHinge || 0);
    if (delta) {
      hips.rotateX(delta);
      const undo = this._tmp.q.setFromEuler(this._tmp.e.set(-delta, 0, 0));
      for (const side of ['left', 'right']) this.nb(side + 'UpperLeg').quaternion.premultiply(undo);
      this._hipHinge = hinge;
    }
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
    // 平时看副屏、手机时让头多转一点，眼睛只补最后一小段。特意只动眼球的动作保留原姿。
    const natural = !pose.eyesWide && !this.eyeOv && !pose.eyeSoft && !this.ibWalkout && pose.blink;
    const follow = natural ? pose.headFollow + 0.38 * pose.headFollow * (1 - pose.headFollow) : pose.headFollow;
    const a = this._headAngles(s.gazeHead.x, follow);
    const hy = a.y + s.head.x.y + N('hy') * 0.02 * na, hp = a.x + s.head.x.x + N('hp') * 0.016 * na - b * 0.010;
    const hr = (a.r || 0) + s.head.x.z + N('hr') * 0.014 * na;
    s.hy.to(hy, H.head, hdt); s.hp.to(hp, H.head, hdt); s.hr.to(hr, H.head, hdt);
    const ct = this.corrTurn; // corrupt('overturn'): past what a neck allows; the eyes are solved after, so they stay on you
    this._setHead(s.hp.x + (ct?.p || 0), s.hy.x + (ct?.y || 0), s.hr.x + this.unc.neck + (this.scareTilt || 0) + (ct?.r || 0));
    this.root.updateMatrixWorld(true);

    // ---- eyes
    this._updateEyes(pose, dt);

    // ---- arms
    this._stepPenHold(pose, bdt);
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
    const to = this.eyeOv || this.fix.p;
    this.gazeDrop = Math.atan2(eyeW.y - to.y, Math.hypot(to.x - eyeW.x, to.z - eyeW.z)); // how far below her own eyes the thing is
    const dir = T.v3.copy(this.eyeOv || this.fix.p).add(this.fix.micro).sub(eyeW).applyQuaternion(headQ);
    let yaw = Math.atan2(dir.x, dir.z), pit = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
    if (this.ibWalkout) {
      yaw = clamp(yaw, -0.085, 0.085);
      pit = clamp(pit, -0.075, 0.075);
    }
    else if (pose.eyeSoft) { // only the eyes move, the head holds: ease into a small limit, the iris never sits in the corner
      const m = pose.eyeSoft, n = m * 0.7; yaw = m * Math.tanh(yaw / m); pit = n * Math.tanh(pit / n);
    }
    else if (pose.eyesWide || this.eyeOv) { yaw = clamp(yaw, -0.34, 0.34); pit = clamp(pit, -0.22, 0.17); }
    else if (!pose.blink && pose.fixate === 'lock') { yaw = clamp(yaw, -0.26, 0.26); pit = clamp(pit, -0.2, 0.16); }
    else {
      yaw = 0.105 * Math.tanh(yaw / 0.105);
      pit = 0.096 * Math.tanh(pit / 0.096);
    }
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
    const wmax = h.grip === 'desk_brace' ? 1.30 : (h.grip === 'pen' && h.eff === 'pen')
      ? 0.42
      : (h.eff === 'palm' && (h.grip === 'flat' || h.grip === 'rest'))
        ? 0.54
        : (h.eff && h.eff !== 'wrist')
          ? (this._allowFloorWrist ? 0.80 : 0.59)
          : 0;
    if (side === (this.penSide || 'R') && h.eff === 'pen' && this._penW < 1) { // over a lying pen the palm is down
      const over = this._handFrameQuat(side, { a1: 'f', d1: new V3(side === 'R' ? 0.12 : -0.12, -0.5, 0.86).normalize(), a2: 'p', d2: new V3(0, -0.86, -0.5) }, new Q());
      if (over.dot(qT) < 0) over.set(-over.x, -over.y, -over.z, -over.w);
      qT.slerp(over, 1 - ease.sine(this._penW));
    }
    qT = this._limitWrist(lower, qT, wmax, side === 'L' ? 1 : -1, h.eff === 'palm' || h.eff === 'pen' || h.eff === 'tip' || h.grip === 'phone' || h.straight);
    const eff = this._effLocal(side, h.eff, new V3()).applyQuaternion(qT);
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
    const penHand = side === (this.penSide || 'R'), penTip = penHand && h.eff === 'pen';
    const hl = h.hl || H.hand;
    if (st.q.dot(qT) < 0) qT.set(-qT.x, -qT.y, -qT.z, -qT.w);
    if (penTip) this._penReach(side, h, st, qT, hl, dt, upper, lower, hand);
    else {
      st.pen = null;
      // 换了动作，或者换成掌心、指尖、笔来够东西，手先缓一下再跟紧，不在一帧里跳过去
      if (st.eff !== h.eff || st.key !== h.key) { st.ease = 0.16; st.eff = h.eff; st.key = h.key; }
      const soft = this._inSnapAll || this._allowGlitchSnap ? hl : Math.max(hl, 0.05 * Math.max(0, st.ease || 0) / 0.16);
      st.ease = Math.max(0, (st.ease || 0) - dt);
      st.wrist.to(new V3().copy(target).sub(eff), soft, dt);
      st.q.slerp(qT, 1 - Math.exp(-0.693 * dt / Math.max(0.01, soft * 0.9)));
      st.pole.to(h.pole, Math.min(H.pole || 0.08, 0.065), dt);
      this._solveArm(side, upper, lower, hand, st.wrist.x, st.pole.x, st.q, dt, h.elbowSupport, h.elbowY, h.straight);
      if (penHand) this.penShift.multiplyScalar(Math.exp(-dt / 0.06)); // the fingers come back to the middle of their reach
    }
    // fingers
    this._fingers(side, h, dt, H.finger);
    if (penHand) this._penFingers(side, h, dt);
  }

  // ---------- the pen in her hand ----------
  // One chain, solved top down in the same frame: the clip says where the tip is -> the arm carries the hand there ->
  // the fingers make up the last millimetres -> the pen is placed from the hand and the fingers, never from the page.
  // Nothing may move the pen without the fingers that hold it.
  _initPenHold(tip, back) {
    const axis = back.clone().sub(tip).normalize(), out = new V3(0, 0, 1).cross(axis).normalize(), up = axis.clone().cross(out); // out: over the index, up: the thumb side
    // a spot on the barrel: d metres above the tip, deg round from the thumb side towards the index
    const at = (d, deg, r = 0.0043) => { const a = deg * Math.PI / 180; return { d, r, dir: up.clone().multiplyScalar(Math.cos(a)).addScaledVector(out, Math.sin(a)) }; };
    const off = (j) => this.nb('right' + j).position.clone();
    this.penHold = {
      tip: tip.clone(), web: tip.clone().addScaledVector(axis, 0.088), pinch: tip.clone().addScaledVector(axis, 0.026),
      // pad: the spot of skin (last bone's frame) that rests on the barrel; touch: how far up the pen and which side of it
      fingers: [
        { i: -1, roll: -0.9, pad: new V3(-0.0164, -0.0027, 0.0067), touch: at(0.031, -20), off: THUMB.map(off), x0: [0.28, 0.64, 0.16] },
        { i: 0, pad: new V3(-0.0174, -0.0066, -0.0005), touch: at(0.026, 72, 0.0052), off: SEGS.map((g) => off('Index' + g)), x0: [0.42, 1.04, 0.22] },
        { i: 1, pad: new V3(-0.0185, -0.0030, 0.0046), touch: at(0.019, 170), off: SEGS.map((g) => off('Middle' + g)), x0: [0.57, 1.02, 0.30] },
      ],
    };
    this.penShift = new V3(); // the tip's offset in the hand frame that the fingers make (right-hand frame)
    this.penWeight = new S1(1);
    this._penW = 1; // how far the pen really is in her grip: 0 lying where it lies, 1 in the writing grip
    this._penWas = 1; // the same, one frame ago
    this.penSpot = new V3(); this.penWait = 0; this.penMotion = null;
  }
  // penHeld is what the clip wants. She takes a lying pen in three steps, whatever the clip's timing: the fingers go to
  // it, close on it, and only then does it leave the page and swivel into the writing grip. Down again the same way.
  _stepPenHold(pose, dt) {
    const want = clamp(pose.penHeld, 0, 1), was = this._penWas = this._penW, L = this.penSide === 'L', aims = pose[L ? 'L' : 'R'].eff === 'pen';
    this.penMotion = pose.penMotion;
    // 从写字的握姿到躺平要转小半圈，别几帧甩完；整个撒手时照旧掉下去
    if (this._inSnapAll || want <= was || !aims) { this._penW = this._inSnapAll ? want : aims || was < 0.98 ? Math.max(want, was - dt / (aims ? 0.26 : 0.14)) : want; this.penWait = 0; if (want < 1) this.penSpot.copy(PEN_GRIP_AT).applyQuaternion(this.penRest.q).add(this.penRest.pos); return; }
    if (was <= 0.001) {
      this.penSpot.copy(PEN_GRIP_AT).applyQuaternion(this.pen.quaternion).add(this.pen.position);
      this.penWait += dt;
      if (this.penWait < 0.5 && (this.penWait <= dt || this.effectorWorld(L ? 'L' : 'R', 'pinch').distanceTo(this.penSpot) > 0.006)) return;
    }
    this.penWait = 0; this._penW = Math.min(want, was + dt / 0.18);
  }
  // the arm for a hand whose pen tip has to be on a given point. The tip follows its target exactly; only a jump of the
  // target (another clip takes over) is eased, as an offset that dies away and that hand and pen share.
  _penReach(side, h, st, qT, hl, dt, upper, lower, hand) {
    const to = this._penW < 1 ? this.penSpot.clone().lerp(h.pos, ease.sine(this._penW)) : h.pos, key = `${h.key}${this.penWait > 0}`;
    const local = this._effLocal(side, 'pen', new V3()), mirror = side === 'L' ? -1 : 1;
    const snap = this._inSnapAll || hl <= 0.002;
    if (!st.pen || snap) {
      const off = snap ? new V3() : local.clone().applyQuaternion(st.q).add(st.wrist.x).sub(to);
      st.pen = { off: new S3(off), key: key, last: to.clone(), glide: new S3(to.clone().add(off)), hl: clamp(off.length() * 1.4, 0.05, 0.14) };
      if (!snap) st.pen.off.v.copy(st.wrist.v);
    }
    // 换动作的标记比新目标早到一帧，所以多认一帧；同一个动作里，目标突然比上一帧快出一截也算跳
    const pen = st.pen, step = to.clone().sub(pen.last), pace = step.length(), most = Math.min(1.6, (pen.pace || 0) + 0.3) * dt;
    const swap = key !== pen.key || pen.swap;
    const jump = swap ? step : pace > most ? step.clone().setLength(pace - most) : null;
    pen.swap = key !== pen.key; pen.pace = jump ? 0 : pace / dt;
    if (jump) { pen.off.x.sub(jump); pen.hl = clamp(pen.off.x.length() * 1.4, 0.05, 0.14); }
    pen.key = key; pen.last.copy(to);
    pen.off.to(new V3(), pen.hl, dt);
    const tip = to.clone().add(pen.off.x);
    // the hand glides along the line behind the strokes; what it has not covered yet is the fingers' share
    const base = pen.glide.to(tip, 0.13, dt), share = tip.clone().sub(base);
    if (share.length() > 0.0032) base.copy(tip).sub(share.setLength(0.0032));
    st.q.slerp(qT, 1 - Math.exp(-0.693 * dt / Math.max(0.01, (hl + (Math.max(hl, 0.12) - hl) * clamp(pen.off.x.length() / 0.03, 0, 1)) * 0.9)));
    st.pole.to(h.pole, 0.065, dt);
    // joint limits and the rate damper can turn the hand away from st.q: put the wrist where the hand as it really is needs it
    const W = base.clone().sub(local.clone().applyQuaternion(st.q)), rate = this._armRateState?.[side], before = st.wrist.x.clone();
    for (let i = 0; i < 4; i++) {
      if (i) this._armRateState[side] = rate;
      this._solveArm(side, upper, lower, hand, W, st.pole.x, st.q, dt);
      const miss = base.clone().sub(hand.localToWorld(local.clone()));
      if (miss.length() < 0.0002) break;
      if (i < 3) W.add(miss);
    }
    hand.getWorldPosition(st.wrist.x);
    if (dt > 0) st.wrist.v.copy(st.wrist.x).sub(before).divideScalar(dt);
    this.penShift.copy(hand.worldToLocal(tip.clone())).sub(local); this.penShift.x *= mirror;
    if (this.penShift.length() > 0.0048) this.penShift.setLength(0.0048);
  }
  // the pen in the hand frame (right hand): the back end stays in the web of the thumb, the tip is where the fingers put it
  _penInHand(pos, q) {
    const K = this.penHold, tip = K.tip.clone().add(this.penShift), axis = K.web.clone().sub(tip).normalize();
    const turn = new Q().setFromUnitVectors(this.penAxisHand.clone().negate(), axis);
    q.copy(turn).multiply(this.penGrip.q); pos.copy(tip).addScaledVector(axis, this.pen.userData.half);
    return turn;
  }
  // thumb, index and middle finger: solved every frame so their pads stay on the same spots of the barrel
  _penFingers(side, h, dt) {
    const w = this.penWeight.to(this._penW * (1 - (this.penMotion?.cradle || 0)), this._inSnapAll ? 0 : 0.03, dt);
    if (w < 0.002) return;
    const K = this.penHold, pre = side === 'L' ? 'left' : 'right', flip = side === 'L' ? -1 : 1;
    const pos = new V3(), q = new Q(), turn = this._penInHand(pos, q), tip = K.tip.clone().add(this.penShift), axis = K.web.clone().sub(tip).normalize();
    const p = new V3(), jq = [new Q(), new Q(), new Q()];
    for (const F of K.fingers) {
      const lift = Math.abs(h.fingers?.[F.i + 1] || 0) * 0.012 + (this.penMotion ? Math.abs(Math.sin(this.penMotion.angle)) * 0.007 : 0), T = F.touch;
      const goal = tip.clone().addScaledVector(axis, T.d).add(T.dir.clone().applyQuaternion(turn).multiplyScalar(T.r + lift));
      const at = (x) => { penJoints(F, x, jq); p.copy(F.pad).applyQuaternion(jq[2]).add(F.off[2]).applyQuaternion(jq[1]).add(F.off[1]).applyQuaternion(jq[0]).add(F.off[0]); return p; };
      const x = F.x0.slice(), J = [new V3(), new V3(), new V3()], e = new V3(), M = new THREE.Matrix3(), g = new V3();
      for (let it = 0; it < 6; it++) {
        e.copy(goal).sub(at(x)); if (e.lengthSq() < 1e-9) break;
        for (let k = 0; k < 3; k++) { const y = x.slice(); y[k] += 1e-3; J[k].copy(at(y)).sub(goal).add(e).multiplyScalar(1e3); }
        // damped least squares: (JtJ + d) dx = Jt e
        const d = 2e-6, a = (i, k) => J[i].dot(J[k]) + (i === k ? d : 0);
        M.set(a(0, 0), a(0, 1), a(0, 2), a(1, 0), a(1, 1), a(1, 2), a(2, 0), a(2, 1), a(2, 2)).invert();
        g.set(J[0].dot(e), J[1].dot(e), J[2].dot(e)).applyMatrix3(M);
        x[0] += clamp(g.x, -0.4, 0.4); x[1] += clamp(g.y, -0.4, 0.4); x[2] += clamp(g.z, -0.4, 0.4);
      }
      penJoints(F, x, jq);
      (F.i < 0 ? THUMB : SEGS.map((s) => FINGERS[F.i] + s)).forEach((n, k) => {
        const t = jq[k]; if (flip < 0) t.set(t.x, -t.y, -t.z, t.w);
        this.nb(pre + n).quaternion.slerp(t, w);
      });
    }
  }

  // 小臂能拧多少（弧度）。平时 45°；手心朝上托手机要拧到 95°，随手机入掌一点点放开
  twistMax(side) {
    const a = this._allowCupSupination, base = typeof a === 'number' ? a * Math.PI / 180 : a ? 1.326 : 0.78;
    return side === 'L' ? base + (Math.max(base, 1.66) - base) * ease.io(this._pm || 0) : base;
  }

  // A wrist hardly turns sideways: past WRIST_SIDE the forearm and the hand meet in a visible corner. A hand on the desk keeps
  // within it and the elbow brings the rest. Up and down it is freer (max).
  _limitWrist(lower, qT, max, sgn = 1, side = false) {
    const Ql = lower.getWorldQuaternion(new Q());
    const rel = Ql.clone().invert().multiply(qT);
    const tw = new Q(rel.x, 0, 0, rel.w);
    if (tw.lengthSq() < 1e-9) tw.set(0, 0, 0, 1);
    tw.normalize();
    if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    const sw = rel.clone().multiply(tw.clone().invert()).normalize();
    if (sw.w < 0) sw.set(-sw.x, -sw.y, -sw.z, -sw.w);
    const maxTw = this.twistMax(sgn > 0 ? 'L' : 'R');
    const twistRad = 2 * Math.atan2(clamp(tw.x * sgn, -1, 1), tw.w);
    const twLim = Math.abs(twistRad) > maxTw
      ? new Q().setFromAxisAngle(new V3(sgn, 0, 0), clamp(twistRad, -maxTw, maxTw))
      : tw;
    const ang = 2 * Math.acos(clamp(sw.w, 0, 1));
    const swLim = (max > 0 && ang > max)
      ? new Q().slerpQuaternions(new Q(), sw, max / ang)
      : sw;
    const out = swLim.clone().multiply(twLim);
    if (side) this._limitWristSide(out,sgn);
    return Ql.multiply(out).normalize();
  }

  _limitWristSide(local,sgn) {
    const f = new V3(sgn,0,0).applyQuaternion(local.clone().invert());
    const angle = -Math.atan2(f.z,f.x*sgn);
    const delta = angle-clamp(angle,-WRIST_SIDE.little,WRIST_SIDE.thumb);
    local.multiply(new Q().setFromAxisAngle(new V3(0,1,0),sgn*delta));
  }

  _solveArm(side, upper, lower, hand, W, pole, qHand, dt = 1 / 60, elbowSupport = 0, elbowY = 0, straight = false) {
    const sgn = side === 'L' ? 1 : -1;
    const S = upper.getWorldPosition(new V3());
    const a = this.lenU, b = this.lenL;
    const D = new V3().copy(W).sub(S); let d = D.length();
    const dir = d > 1e-6 ? D.clone().divideScalar(d) : new V3(0, -1, 0);
    const head=this.nb('head').getWorldPosition(new V3());
    // 越靠近脸，胳膊越能弯。这个限度要慢慢放开：一下子切换，手腕会在一帧里挪三厘米
    const nearFace = this._allowNearFaceFlex || this._armAllowNearFace?.[side] ? 1 : clamp((0.30 - W.distanceTo(head)) / 0.08, 0, 1);
    const flexWas = this._armRateState?.[side]?.near;
    const near = flexWas == null || this._inSnapAll ? nearFace : flexWas + (nearFace - flexWas) * (1 - Math.exp(-dt / 0.06));
    const minChord = Math.max(Math.abs(a - b) + 0.01, (a + b) * (0.468 - 0.066 * near));
    // 胳膊快伸直、快缩到头时提前放慢。硬停的话，手肘会以最快速度甩直再突然定住，手就弹一下
    const maxChord = (a + b) * (this._seatedDeskGuard ? 0.978 : 0.9968), soft = 0.022;
    if (d > maxChord - soft) d = maxChord - soft * Math.exp((maxChord - soft - d) / soft);
    else if (d < minChord + soft) d = minChord + soft * Math.exp((d - minChord - soft) / soft);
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
        const humSwivel = clamp(twistRadInit * 0.45, -0.42, 0.42) * (1 - elbowSupport);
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
        // 低手位和近脸两套限度之间渐变。硬切会让手肘在分界上来回抽
        const low = clamp((0.10 - dT.y) / 0.08, 0, 1) * clamp((S.y + 0.11 - W.y) / 0.08, 0, 1);
        const mix = (face, desk) => face + (desk - face) * low;
        if (W.y < S.y + 0.34) {
          const n1T = n.clone().applyQuaternion(qUcInv);
          const n2T = new V3().crossVectors(dT, n1T).normalize();
          const latMin = mix(-0.12, 0.258);
          const tanMax = 0.860;
          const latSinMax = mix(0.658, 0.652); // sin(41.15°) < 43°
          const C = sgn * dT.x * cosA;
          const A = sgn * sinA * n1T.x;
          const B = sgn * sinA * n2T.x;
          const uy0 = dT.y * cosA + sinA * n1T.y;
          const lat0 = C + A;
          const maxAllowed0 = mix(latSinMax, Math.min(latSinMax, Math.max(0.27, -uy0) * tanMax));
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
              const uyLim = mix(0.30, -0.10);
              const ok1 = uy1 < uyLim;
              const ok2 = uy2 < uyLim;
              if (ok1 && ok2) {
                const held = this._armRateState?.[side]?.n, turned = (r) => n.clone().applyAxisAngle(dir, r).dot(held);
                chosen = held ? (turned(r1) >= turned(r2) ? r1 : r2) // stay on the side the elbow is already on
                  : low > 0.5 ? (Math.abs(r1) <= Math.abs(r2) ? r1 : r2)
                  : (uy1 <= uy2 ? r1 : r2);
              } else if (ok1) chosen = r1;
              else if (ok2) chosen = r2;
              else chosen = uy1 <= uy2 ? r1 : r2;
            }
            if (low > 0.5) chosen = clamp(chosen, -1.78, 1.78);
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
    let way = 0;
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
        // 角度要连续地解。只从几个固定角度里挑一个，相邻两帧会挑到不同的，手肘就来回跳，手和手机跟着抖
        const twist = (phi) => Math.abs(measureHumTwist(n.clone().applyAxisAngle(dir, phi).normalize()));
        const clear = (phi) => {
          const nCand = n.clone().applyAxisAngle(dir, phi).normalize();
          if (qUcInv) {
            const nT = nCand.clone().applyQuaternion(qUcInv);
            // Never swivel elbow pole across torso midline into chest or flip upside-down above shoulder!
            if (nT.x * sgn < -0.05 || nT.y > 0.34) return false;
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
            ) return false;
          }
          return true;
        };
        // each way round: walk out until the twist is allowed, or as far as the elbow may go, then close in on that angle
        const ways = [-1, 1].map((way) => {
          let phi = 0, tw = Math.abs(curTw);
          for (let k = 1; k <= 12; k++) {
            const next = way * k * 0.12;
            const fits = clear(next), t = twist(next);
            if (fits && t > maxHumTw && t < tw) { phi = next; tw = t; continue; }
            if (fits && t >= tw) break;
            let lo = phi, hi = next;
            for (let q = 0; q < 8; q++) { const mid = (lo + hi) / 2; if (fits ? twist(mid) > maxHumTw : clear(mid)) lo = mid; else hi = mid; }
            phi = lo; tw = twist(lo); break;
          }
          return { phi, cost: Math.max(tw, maxHumTw) + Math.abs(phi) * 0.06 };
        });
        const prevWay = this._armRateState?.[side]?.way || 0;
        let pick = ways[0].cost < ways[1].cost ? 0 : 1;
        if (prevWay && ways[prevWay < 0 ? 0 : 1].cost < ways[pick].cost + 0.08) pick = prevWay < 0 ? 0 : 1; // no flipping sides over a hair
        way = pick ? 1 : -1;
        n.applyAxisAngle(dir, ways[pick].phi * (1 - elbowSupport)).normalize();
      }
    }

    // Pure 1-DOF elbow hinge (`Ql` shares exact `ey` hinge axis with `Qu`, 0.0 rad axial X-twist on lowerArm!).
    // VRMC_node_constraint (`J_Roll_LowerArm` weight=0.5, `J_Roll_Hand` weight=1.0) distributes forearm roll
    // automatically from `hand`, so clamping local hand X-twist to [-0.78, +0.78] rad (±44.7°) eliminates
    // sleeve clipping and candy-wrapper deformation completely.
    // 手肘绕着肩和手腕的连线慢慢转过去。上面几条限制一开一关时它不会跳，手腕也不受影响
    const elbowWas = this._armRateState?.[side]?.n; let elbowV = 0;
    if (elbowWas && !this._inSnapAll && !this._allowGlitchSnap && (this._snapEpoch || 0) === this._armRateState.epoch) {
      const from = elbowWas.clone().addScaledVector(dir, -elbowWas.dot(dir));
      if (from.lengthSq() > 0.02) {
        from.normalize();
        const turn = Math.atan2(dir.dot(from.clone().cross(n)), from.dot(n));
        // critically damped: starts and stops without a kick
        const om = 24, v = this._armRateState[side].nv || 0, k = (v - om * turn) * dt, fall = Math.exp(-om * dt);
        elbowV = (v - om * k) * fall;
        n.copy(from.applyAxisAngle(dir, turn + (k - turn) * fall)).normalize();
      }
    }
    // 承重的肘部从桌外移入时，阻尼会让它落后于目标。沿肩腕轴转到桌面上方，手腕不动。
    if (elbowSupport > 0 && sinA > 0.04) {
      const desk = this.cfg.desk, radius = a * sinA;
      const centre = S.clone().addScaledVector(dir, a * cosA);
      const edge = centre.z + radius * n.z - (desk.front - desk.depth);
      const up = new V3(0, 1, 0).addScaledVector(dir, -dir.y).normalize();
      const height = (Math.max(desk.top + 0.02, elbowY) - centre.y) / (radius * Math.max(0.05, up.y));
      const y = n.dot(up);
      if (edge > -0.09 || elbowSupport > 0.9) {
        const floor = y < height ? ease.sine((edge + 0.09) / 0.10) * ease.sine(elbowSupport / 0.65) : 0;
        const weight = Math.max(floor, ease.sine((elbowSupport - 0.9) / 0.1));
        const angle = Math.acos(clamp(y, -1, 1)) - Math.acos(clamp(height, -1, 1));
        const axis = n.clone().cross(up);
        if (axis.lengthSq() > 1e-8) n.applyAxisAngle(axis.normalize(), weight * clamp(angle, -dt * 5, dt * 5));
      }
    }
    const { E, Qu, Ql } = buildHingeBasis(n);

    let wristTw = 0, qHandLocal = Ql.clone().invert().multiply(qHand).normalize();
    const twQ = new Q(qHandLocal.x, 0, 0, qHandLocal.w);
    if (twQ.lengthSq() > 1e-10) {
      twQ.normalize();
      if (twQ.w < 0) twQ.set(-twQ.x, -twQ.y, -twQ.z, -twQ.w);
      const swQ = qHandLocal.clone().multiply(twQ.clone().invert()).normalize();
      if (swQ.w < 0) swQ.set(-swQ.x, -swQ.y, -swQ.z, -swQ.w);
      const maxTw2 = this.twistMax(side);
      let twistRad = 2 * Math.atan2(clamp(twQ.x * sgn, -1, 1), twQ.w);
      // 想拧过头时，±180° 两边是同一个姿势：停在原来那一头，不要一帧翻到另一头
      const twWas = this._inSnapAll ? 0 : this._armRateState?.[side]?.tw || 0;
      if (Math.abs(twistRad) > 2 && twistRad * twWas < 0) twistRad = -twistRad;
      wristTw = twistRad;
      if (Math.abs(twistRad) > maxTw2) {
        const clampedTwQ = new Q().setFromAxisAngle(new V3(sgn, 0, 0), clamp(twistRad, -maxTw2, maxTw2));
        qHandLocal = swQ.multiply(clampedTwQ).normalize();
      }
    }

    const parentQ = upper.parent.getWorldQuaternion(new Q());
    const qUpLocal = parentQ.invert().multiply(Qu).normalize();
    const qLoLocal = Qu.clone().invert().multiply(Ql).normalize();
    const qHaLocal = qHandLocal;

    // angular-rate damper (<= 14 rad/s at any frame rate) on upper, lower, and hand quaternions to prevent pole-flip snaps
    this._armRateState = this._armRateState || { epoch: -1, L: null, R: null };
    const snapEpoch = this._snapEpoch || 0;
    if (this._inSnapAll || snapEpoch !== this._armRateState.epoch) {
      this._armRateState.L = null;
      this._armRateState.R = null;
      this._armRateState.epoch = snapEpoch;
    }
    const dampQuat = (prevQ, nextQ, maxStep = (this._ibBlackoutCut > 0.5 ? 0.125 : 0.236) * Math.max(1, dt * 60)) => {
      if (!prevQ || this._inSnapAll || this._allowGlitchSnap || this._contactLockedArm?.[side]) return nextQ;
      if (prevQ.dot(nextQ) < 0) nextQ.set(-nextQ.x, -nextQ.y, -nextQ.z, -nextQ.w);
      const ang = 2 * Math.acos(clamp(Math.abs(prevQ.dot(nextQ)), 0, 1));
      if (ang > maxStep) return prevQ.clone().slerp(nextQ, maxStep / ang).normalize();
      return nextQ;
    };
    const prevArm = this._armRateState[side];
    upper.quaternion.copy(dampQuat(prevArm?.u, qUpLocal));
    lower.quaternion.copy(dampQuat(prevArm?.l, qLoLocal));
    const cap = (this._ibBlackoutCut > 0.5 ? 0.125 : 0.236) * Math.max(1, dt * 60); // 手腕转动要有起步，不许第一帧就到最快
    hand.quaternion.copy(dampQuat(prevArm?.h, qHaLocal, Math.min(cap, (prevArm?.hv ?? cap) + 0.04 * Math.max(1, dt * 60))));
    // The elbow has moved since the target was limited. A braced hand
    // must also satisfy the side limit in the new forearm frame.
    if (straight) this._limitWristSide(hand.quaternion,sgn);
    const hv = prevArm ? 2 * Math.acos(clamp(Math.abs(prevArm.h.dot(hand.quaternion)), 0, 1)) : 0;
    if (!this._inSnapAll) {
      this._armRateState[side] = {
        u: upper.quaternion.clone(),
        l: lower.quaternion.clone(),
        h: hand.quaternion.clone(),
        n: n.clone(), nv: elbowV, way, near, hv, tw: wristTw,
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
      const f = new V3(sgn, 0, 0).applyQuaternion(rel.clone().invert()); // the forearm seen from the hand: sideways in the palm's plane, and up or down out of it
      out[side] = {
        elbowFlexDeg: +flexDeg.toFixed(2),
        wristSideDeg: +(-Math.atan2(f.z, f.x * sgn) * 180 / Math.PI).toFixed(2), // + towards the thumb, - towards the little finger
        wristBendDeg: +(Math.asin(clamp(f.y, -1, 1)) * 180 / Math.PI).toFixed(2), // - bent back, + bent down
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
      const off = (h.fingers ? h.fingers[fi + 1] || 0 : 0);
      for (let si = 0; si < 3; si++) {
        const c = A.f[fi][si] * (1 - m) + B.f[fi][si] * m + off * (si === 0 ? 1 : 0.6);
        const v = st.cs[i].to(c, hl, dt); i++;
        const tightW = (A.tight || 0) * (1 - m) + (B.tight || 0) * m;
        const spBase = A.spread ?? 0.06; // Momo grips may carry their own spread
        let spread = (fi - 1.2) * spBase * (A.spread ? 1 : (1 - Math.min(1, v))) * (1 - clamp(tightW, 0, 1));
        if (B.fan) spread += (B.fan[fi] + (fi ? 0 : h.fingers?.[5] || 0) - spread) * m; // fingers[5]：食指再往拇指那边摆多少
        this.nb(pre + FINGERS[fi] + SEGS[si]).quaternion.setFromEuler(T.e.set(0, si === 0 ? -spread * s : 0, -v * s, 'YXZ'));
      }
    }
    const op = st.cs[15].to(A.op * (1 - m) + B.op * m, hl, dt);
    const thOff = (h.fingers ? h.fingers[0] || 0 : 0);
    const wrapW = (A.wrap || 0) * (1 - m) + (B.wrap || 0) * m;
    const onGlass = st.cs[16].to((h.grip === 'phone' ? 1 - m : 0) + (h.grip2 === 'phone' ? m : 0), hl, dt);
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
      if (onGlass > 0.001) { // 拇指贴着玻璃：fingers[0] 是往上划了多少（0 到 1）
        const qg = T.q2.fromArray(GRIPS.phone.thumb[si]).slerp(T.q.fromArray(GRIPS.phone.thumbUp[si]), clamp(thOff, 0, 1));
        q.slerp(qg, onGlass);
      }
      this.nb(pre + THUMB[si]).quaternion.copy(q);
    }
    if (side==='L' && h.grip2==='heart') {
      const rotations = [
        ['ThumbMetacarpal',0.21,0.36,-0.24],
        ['ThumbProximal',0.18,0.35,0.06],
        ['ThumbDistal',0.17,0.16,0.02],
        ['IndexProximal',0,-0.12,-1.14],
        ['IndexIntermediate',0,0,-0.48],
        ['IndexDistal',0,0,-0.25],
      ];
      for(const [joint,x,y,z] of rotations) {
        this.nb(pre+joint).quaternion.slerp(T.q.setFromEuler(T.e.set(x,y,z,'YXZ')),m);
      }
    }
  }

  _afterPose(dt, pose, frozen) {
    const em = this.vrm.expressionManager; const s = this.s;
    if (!frozen) {
      // blink
      this._updateBlink(dt, pose);
      for (const k in s.expr) em.setValue(k, s.expr[k].x);
      // the upper lid follows the eyes down (looking at the page the lids drop; otherwise she stares, all white)
      // only for a thing that lies low: chin up at the lens the eyes also turn down in the head, and they stay open
      const down = clamp(-s.ep.x / 0.2, 0, 1) * (this.ibWalkout ? 1 : clamp((this.gazeDrop - 0.16) / 0.2, 0, 1));
      // (用户 2026-12-22 定合到八成：合得少，低头时上面露一条眼白、瞳孔压成黑扁条。只靠睫毛线撑住眼形，所以睫毛线描粗了，见 thickLash)
      const lid = clamp(Math.max(s.lid.x, down * 0.8), 0, 0.8);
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
    // A cut from the page to the lens can rotate the head without translating the roots.
    // Lay the locks on the new pose before that first frame can be held.
    if (pose.hl.head <= 0.002 || pose.hl.body <= 0.002) this._locks?.snap();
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
    const w = this._penW, was = this._penWas;
    // let go all at once (a scare pose, the pound): the pen drops out of the fingers onto the page, never pops
    if (was >= 0.98 && w <= 0.02 && !this.penFall && dt > 0) this.penFall = { t: 0, p0: this.pen.position.clone(), q0: this.pen.quaternion.clone(), landed: false };
    if (this.penFall && w > 0.02) this.penFall = null;
    if (this.penFall) {
      const f = this.penFall; f.t += dt; const u = clamp(f.t / 0.3, 0, 1), k = u * u;
      this.pen.position.lerpVectors(f.p0, this.penRest.pos, k); this.pen.quaternion.slerpQuaternions(f.q0, this.penRest.q, Math.min(1, u * 1.3));
      if (u >= 1 && !f.landed) { f.landed = true; this.emit('pendrop', {}); }
      if (u >= 1) this.penFall = null;
      return;
    }
    if (w <= 0.001) { this.pen.position.copy(this.penRest.pos); this.pen.quaternion.copy(this.penRest.q); return; }
    const p = new V3(), q = new Q(); this._penInHand(p, q);
    const motion = this.penMotion;
    if (motion) {
      // turned end over end between the fingers: the spot they hold runs along the barrel, so after half a turn the
      // other end is exactly where the tip was, and halfway round she holds it by the middle
      const axis = new V3(0, 1, 0).applyQuaternion(q), n = new V3(0, 0, 1).cross(axis).normalize(), across = new V3().crossVectors(axis, n);
      const at = p.clone().add(PEN_GRIP_AT.clone().applyQuaternion(q)); // the spot between her fingers
      n.multiplyScalar(0.44).addScaledVector(across, -0.9).normalize(); // through the gap between thumb and index
      const spin = new Q().setFromAxisAngle(new V3().crossVectors(axis, n), motion.angle);
      q.premultiply(spin); p.copy(at).sub(PEN_GRIP_AT.clone().multiplyScalar(Math.cos(motion.angle)).applyQuaternion(q));
    }
    if (left) { p.x = -p.x; q.set(q.x, -q.y, -q.z, q.w); } // the same grip, mirrored into the left hand
    hand.updateWorldMatrix(true, false);
    if (w < 0.999) { // between the page and the grip it swivels about the spot her fingers have
      const k = ease.sine(w), spot = this.penSpot.clone().lerp(hand.localToWorld(p.clone().add(PEN_GRIP_AT.clone().applyQuaternion(q))), Math.min(1, k * 4));
      this.pen.quaternion.slerpQuaternions(this.penRest.q, hand.getWorldQuaternion(new Q()).multiply(q), k);
      this.pen.position.copy(spot).sub(PEN_GRIP_AT.clone().applyQuaternion(this.pen.quaternion));
    } else { this.pen.position.copy(hand.localToWorld(p)); this.pen.quaternion.copy(hand.getWorldQuaternion(new Q()).multiply(q)); }
    if (motion?.cradle) { // a fumble: a gravity arc, then across the two moving palms
      const pt = this.effectorWorld('R', 'palm').lerp(this.effectorWorld('L', 'palm'), .5); pt.y += .014;
      this.pen.position.lerp(pt, motion.cradle); this.pen.position.y += motion.height;
    }
    this.pen.updateMatrixWorld(true);
  }
  _updateProps(pose, dt = 0) {
    this.keyboard.visible = Math.abs(this.cfg.desk.top-this.keyboard.position.y)<.02;
    const T = this._tmp;
    const hand = this.nb('rightHand');
    this._lastPose = pose; this._placePen(pose, dt);
    if(this.card.visible)this.card.userData.trace(this.penTipWorld());
    // mug
    const mw = clamp(pose.mugHeld, 0, 1);
    if (mw <= 0.001) { this.mug.position.copy(this.mugRest.pos); this.mug.quaternion.copy(this.mugRest.q); }
    else {
      // mugTip: how far her hand tips up round the mug (rad); the mug itself stays level
      const tip = new Q().setFromAxisAngle(new V3(0, -1, 0), pose.mugTip || 0), C = this.mugCenterHand;
      const mpos = hand.localToWorld(this.mugGrip.pos.clone().sub(C).applyQuaternion(tip).add(C)); const mq = hand.getWorldQuaternion(new Q()).multiply(tip).multiply(this.mugGrip.q);
      const e = ease.sine(mw);
      this.mug.position.lerpVectors(this.mugRest.pos, mpos, e); this.mug.quaternion.slerpQuaternions(this.mugRest.q, mq, e);
    }
    if (pose.cupPath && mw>0) {
      const path=pose.cupPath;
      const delta=this.headWorld(new V3(0,0.009,0.100)).sub(path.lip);
      this.mug.position.copy(path.base).addScaledVector(delta,path.contact);
      this.mug.quaternion.copy(path.orientation);
    }
    const onDesk = mw < 0.02;
    if (onDesk !== this.mugOnDesk) { this.mugOnDesk = onDesk; this.emit(onDesk ? 'cupdown' : 'cupup', {}); }
    this._updatePhone(pose, dt);
    // page flap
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
    const k=clamp(Math.max(flare,this.phoneGlow*(.86+flare*.14)),0,1);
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

  _contacts(pose) {
    // pen contact from the pen tip's real height: the sound follows what you see
    if (this._penW >= 0.999) {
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
    s.hinge.snap(pose.hinge); s.hip.snap(pose.hip); s.lean.snap(pose.lean); s.head.snap(pose.head);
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
  resetPhysics() {
    this.vrm.springBoneManager?.reset();
    // reset() puts every lock back in its bind pose. A render can precede the next tick.
    this._locks?.snap();
    this._locks?.update(0);
  }
}

// the spot of the pen her fingers hold, in the pen's own frame (2.6 cm above the tip)
const PEN_GRIP_AT = new V3(0, -0.043, 0);
// joint rotations of a pen finger (right hand). Fingers: x = [knuckle bend, middle bend, sideways]; the last joint follows the
// middle one. Thumb: x = [root bend, joint bend, swing across the palm].
const THUMB_AXIS = new V3(0.64, 0, 0.76).normalize(), THUMB_OUT = new V3(0, 1, 0), THUMB_LINE = new V3(-0.76, 0, 0.64).normalize();
function penJoints(F, x, out) {
  if (F.i < 0) {
    out[0].setFromAxisAngle(THUMB_OUT, -x[2] * 0.55).multiply(new Q().setFromAxisAngle(THUMB_AXIS, x[0] * 0.7)).multiply(new Q().setFromAxisAngle(THUMB_LINE, F.roll));
    out[1].setFromAxisAngle(THUMB_AXIS, x[1]); out[2].setFromAxisAngle(THUMB_AXIS, x[1] * 0.85);
  } else {
    out[0].setFromEuler(new THREE.Euler(0, x[2], x[0], 'ZXY')); // sideways within the bent finger's own plane, as a knuckle does it
    out[1].setFromEuler(new THREE.Euler(0, 0, x[1])); out[2].setFromEuler(new THREE.Euler(0, 0, x[1] * 0.5));
  }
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