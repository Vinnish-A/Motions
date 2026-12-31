import { turnChair } from './seat-return.js';
// 休息时趴着、瘫着的一组动作。全组共用一套摆法：每个姿势写明头放在哪里、朝哪边，两只手腕和手肘搁在哪里；
// 腰往前弯多少由头的位置反推，所以头始终压在胳膊上，呼吸只让背和肩起伏。
// 从坐着写字进来，从另一个姿势换过来，都从身体此刻真实的样子接着走；被打断时什么都不用收，rig 的弹簧会带她坐起来。
// opts.duration：总秒数（含进出）；不给就一直停着，直到被换掉、被打断，或者调用 leaveDeskRest(perf)。
import * as THREE from 'three';
import { S1, ease, makeRng, quatFromPairs } from '../stage/rig.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;
const v = (a) => new V3(...a);
const E = (x, y, z) => new Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const SIDES = ['L', 'R'], sgn = (s) => (s === 'L' ? 1 : -1), bone = (s) => (s === 'L' ? 'left' : 'right');

// ---------- 身体：和 rig._setTorso / _setHead 同一套分配 ----------
const torso = (l, b, hinge) => {
  const a = hinge.clone().multiply(E(l.x * 0.38 + b * 0.004, l.y * 0.30, l.z * 0.40)), c = a.clone().multiply(E(l.x * 0.32 - b * 0.010, l.y * 0.35, l.z * 0.32));
  return [a, c, c.clone().multiply(E(l.x * 0.30 - b * 0.016, l.y * 0.35, l.z * 0.28)), hinge];
};
const neckQ = (h) => E(h.x * 0.36, h.y * 0.38, h.z * 0.4), headQ = (h) => E(h.x * 0.64, h.y * 0.62, h.z * 0.6);
// 头骨到胯的向量：腰这么弯、脖子这么转时，头在胯的哪里
function headFromHip(rig, T, h) {
  const at = (n) => rig.nb(n).position;
  return at('spine').clone().applyQuaternion(T[3]).add(at('chest').clone().applyQuaternion(T[0])).add(at('upperChest').clone().applyQuaternion(T[1]))
    .add(at('neck').clone().applyQuaternion(T[2])).add(at('head').clone().applyQuaternion(T[2].clone().multiply(neckQ(h))));
}
// 脖子转多少，脸才朝着 want（世界方向）。h 从上一帧的答案开始算
function neckFor(top, want, h) {
  const err = (x) => { const d = top.clone().multiply(neckQ(x)).multiply(headQ(x)).invert().premultiply(want); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); return new V3(d.x, d.y, d.z).multiplyScalar(2); };
  for (let i = 0; i < 6; i++) {
    const e = err(h); if (e.lengthSq() < 1e-10) break;
    const J = ['x', 'y', 'z'].map((k) => { const y = h.clone(); y[k] += 1e-3; return err(y).sub(e).multiplyScalar(1e3); });
    const M = new THREE.Matrix3().set(J[0].x, J[1].x, J[2].x, J[0].y, J[1].y, J[2].y, J[0].z, J[1].z, J[2].z).invert();
    const d = e.applyMatrix3(M); if (d.length() > 0.5) d.setLength(0.5);
    h.sub(d);
  }
  return h;
}

// ---------- 胳膊：手肘搁在 y 这么高的地方，朝外 ----------
export function elbowPole(rig, s, W, y, out) {
  const S = rig.nb(bone(s) + 'UpperArm').getWorldPosition(new V3()), D = W.clone().sub(S), a = rig.lenU, b = rig.lenL;
  const d = clamp(D.length(), Math.abs(a - b) + 0.02, a + b - 0.002), dir = D.normalize();
  const cos = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), r = a * Math.sqrt(Math.max(1e-4, 1 - cos * cos));
  const up = new V3(0, 1, 0).addScaledVector(dir, -dir.y).normalize(), side = new V3().crossVectors(dir, up);
  if (side.dot(out) < 0) side.negate();
  const k = clamp((y - S.y - a * cos * dir.y) / (r * Math.max(0.05, up.y)), -0.995, 0.995);
  return up.multiplyScalar(k).addScaledVector(side, Math.sqrt(1 - k * k));
}

// ---------- 动作结束以后还要收尾的几样，每帧跟着 performer 走一步，收完自己撤掉 ----------
// 长发披在背上的程度、小臂能拧多少、手肘能张多开都慢慢放回去；手垂在桌下的先从桌沿外面抬上来，不从桌面里钻出来
function after(perf) {
  if (perf._restAfter) return perf._restAfter;
  const H = perf.hooks, prev = H.hairBack, g = perf._restAfter = { yaw: new S1(), travel: new S1(), hair: 0, hairTo: 0, twist: 45, twistTo: 45, on: true, off: 0, via: {}, t: perf.time };
  const hook = H.hairBack = (lc) => {
    if (g.over) { if (H.hairBack === hook) { if (prev) H.hairBack = prev; else delete H.hairBack; } return prev ? prev(lc) : lc; } // 别的动作可能还套在外面，等它还回来再撤
    const dt = Math.max(0, perf.time - g.t), rig = perf.rig; g.t = perf.time;
    const hip = rig.s.hip.x, lean = rig.s.lean.x;
    if (g.on || g.off < 0.85) {
      const travel = g.travel.to(g.on ? Math.max(0, -hip.z) : 0, 0.065, dt);
      const back = Math.min(0.18, travel);
      const target = clamp(-3.0 * hip.x + 0.4 * lean.y, -0.46, 0.20);
      const yaw = g.yaw.to(g.on ? target : 0, 0.105, dt);
      turnChair(perf.env, yaw * ease.sine((travel - 0.18) / 0.07), back);
    } else turnChair(perf.env, 0);
    const go = (x, to, most) => x + clamp(to - x, -most, most);
    g.hair = go(g.hair, g.hairTo, dt / 0.9); g.twist = go(g.twist, g.twistTo, dt * 90);
    if (!rig._allowCupSupination || rig._allowCupSupination === g.was) rig._allowCupSupination = g.was = g.twist > 45.5 ? g.twist : false;
    if (!g.on) {
      g.off += dt; if (g.off < 0.7) rig._allowWideSeatedArm = true;
      for (const s of SIDES) {
        const E = rig._elbow?.[s]; // 人一下子坐直时，手肘还在桌面上方：架着退到桌沿外面，不沉进桌子
        if (E && E.z > 0 && g.off < 0.7) perf.P[s].pole.normalize().lerp(elbowPole(rig, s, rig.s[s].wrist.x, 1.055, new V3(sgn(s), 0, -0.3)).normalize(), 1 - ease.sine((g.off - 0.35) / 0.35)).normalize();
        const w = g.via[s]; if (!w) continue;
        if (g.off > 0.9 || w.done(rig.s[s].wrist.x)) { delete g.via[s]; continue; }
        const h = perf.P[s]; h.eff = 'wrist'; h.pos.copy(w.at); h.hl = 0.075;
      }
      if (g.mug) {
        const h = perf.P.R, far = handQ('R', v([0.1, 0, 0.99]), v([0.99, 0, -0.1])), k = g.off / 0.7;
        if (perf.layers.body) perf.layers.body.t = 0; // 接下来的动作等杯子放回去再开始
        h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p'; h.d1.set(-1, 0, 0).applyQuaternion(far); h.d2.set(0, -1, 0).applyQuaternion(far);
        h.hl = 0.035; h.fingers = null; g.twist = 80;
        if (k < 1) { h.pos.copy(g.mug.from).lerp(v(FAR), ease.smoother(k)); h.grip = 'mug'; mugGo(g.mug.c); }
        else { rig.mugRest.pos.copy(mugHome(g.mug.c)); h.pos.copy(v(OFF)); h.grip = 'relaxed'; if (rig.s.R.wrist.x.z < 0.235 || k > 1.5) g.mug = null; }
      }
      if (g.off > 0.9 && !g.mug && !g.hair && g.twist <= 45) { g.over = true; perf._restAfter = null; }
    }
    return Math.max(prev ? prev(lc) : lc, ease.sine(g.hair));
  };
  return g;
}

// ---------- 停着时的零星小动静：每一路自己挑时候、挑幅度，慢慢过去，从不照着周期走 ----------
class Life {
  constructor(rng) { this.r = makeRng(Math.floor(rng() * 1e9)); this.ch = {}; this.t = 0; this.dt = 0; }
  step(dt) { this.dt = dt; this.t += dt; }
  // 这一路平时停在 0，隔 every 秒换一个 -1..1 之间的数，停 stay 秒后回来
  at(k, every, stay, hl) {
    const c = this.ch[k] || (this.ch[k] = { s: new S1(0), g: 0, next: this.t + this.r.range(every[0] * 0.4, every[1]) });
    if (this.t >= c.next) { c.g = c.g ? 0 : this.r.sign() * this.r.range(0.4, 1); c.next = this.t + (c.g ? this.r.range(...stay) : this.r.range(...every)); }
    return c.s.to(c.g, hl, this.dt);
  }
  // 一直在走的极慢漂移，-1..1
  drift(k, f) { const c = this.ch[k] || (this.ch[k] = [1, 1.618, 2.414].map((m) => [f * m * this.r.range(0.85, 1.15), this.r() * 6.283])); return c.reduce((a, [w, p]) => a + Math.sin(this.t * w * 6.283 + p), 0) / 3; }
  // 一串小事轮着来，每一件的长短现挑：[[名字, [最短, 最长]], ...]
  turn(k, list) {
    const c = this.ch[k] || (this.ch[k] = { i: 0, t: this.t, d: this.r.range(...list[0][1]), n: 0 });
    if (this.t - c.t >= c.d) { c.t = this.t; c.i = (c.i + 1) % list.length; c.d = this.r.range(...list[c.i][1]); c.n++; c.k = this.r(); }
    return { name: list[c.i][0], t: this.t - c.t, d: c.d, u: clamp((this.t - c.t) / c.d, 0, 1), k: c.k ?? 0.5, n: c.n };
  }
}

// ---------- 姿势 ----------
// 趴着：head.at 头骨位置，turn 朝左转、nod 低头、tilt 头顶往右倒（弧度，世界方向），pivot 压着的那一点（头自己的方向），头动时绕着它转。
// 坐着：直接给胯、腰、脖子。
// 手：at 手腕，f 手指朝哪，p 掌心朝哪，elbow 手肘高度，out 手肘往哪边张；没写的那只手搁在本子上。单位米，桌面高 1.0，键盘顶 1.0145
const FAR = [-0.425, 1.057, 0.33], OFF = [-0.425, 1.075, 0.19], NEAR = [-0.165, 1.045, 0.25]; // 右手端着杯子时的手腕：杯子在老地方、拉到跟前
const CHEEK_R = [-0.065, 0.03, 0.045], CHEEK_L = [0.065, 0.03, 0.045], CHIN = [0, -0.008, 0.07];
const POSES = {
  fold: {
    lean: [1.29, 0, 0.12], head: { at: [-0.02, 1.172, 0.13], turn: 0, nod: 0, tilt: 1.35, pivot: CHEEK_R }, hair: 0,
    L: { at: [-0.03, 1.059, 0.136], f: [-0.97, 0, 0.1], p: [0, -1, 0], elbow: 1.029, grip: 'rest' },
    R: { at: [-0.02, 1.109, 0.211], f: [0.99, -0.04, 0.02], p: [0, -1, 0], elbow: 1.025, grip: 'flat' },
    lid: 0.74, look: [0.02, 0.22],
  },
  chin: {
    lean: [1.22, 0, -0.04], head: { at: [0, 1.146, 0.142], turn: 0, nod: 0.09, tilt: 0, pivot: CHIN }, hair: 1, shrug: true, shL: [0.3, 0], shR: [0.19, 0.23],
    L: { at: [0.02, 1.047, 0.194], f: [-0.98, 0, 0.06], p: [0, -1, 0], elbow: 1.030, grip: 'flat' },
    R: { at: [-0.02, 1.096, 0.23], f: [0.98, -0.05, 0.06], p: [0, -1, 0], elbow: 1.025, grip: 'flat' },
    lid: 0.12, gaze: 'camera',
  },
  reach: {
    lean: [1.23, -0.03, -0.17], head: { at: [0.105, 1.159, 0.143], turn: -0.10, nod: 0, tilt: 1.40, pivot: CHEEK_R }, hair: 0, shrug: true, shL: [0.3, 0], shR: [0.19, 0.23],
    L: { at: [0.087, 1.061, 0.161], f: [-0.98, 0, 0], p: [0, -1, 0], elbow: 1.028, grip: 'rest' },
    R: { at: [-0.10, 1.040, 0.250], f: [-0.50, -0.10, 0.86], p: [0, -1, 0], elbow: 1.028, grip: 'tap', fingers: [0, -0.12, -0.14, -0.28, -0.34] },
    lid: 0.55, look: [0, 0.06],
  },
  down: { // 小臂围在头两边，头发从胳膊里面垂下去
    lean: [1.24, 0, 0.03], head: { at: [0.005, 1.123, 0.103], turn: 0.05, nod: 1.5, tilt: 0, pivot: [0, 0.115, 0.085] },
    L: { at: [0.157, 1.061, 0.265], f: [-0.95, 0.02, 0.30], p: [0, -1, 0], elbow: 1.028, grip: 'rest' },
    R: { at: [-0.158, 1.061, 0.260], f: [0.95, 0.02, 0.30], p: [0, -1, 0], elbow: 1.028, grip: 'rest' },
    lid: 0.8, look: [0, 0.1],
  },
  peek: {
    lean: [1.28, 0, 0.08], head: { at: [0.03, 1.17, 0.12], turn: 0, nod: -0.05, tilt: 1.43, pivot: CHEEK_R }, hair: 0, shrug: true, shL: [0.3, 0], shR: [0.19, 0.23],
    L: { at: [0.07, 1.092, 0.205], f: [-0.97, -0.06, 0.1], p: [0, -1, 0], elbow: 1.026, grip: 'flat' },
    R: { at: [-0.087, 1.06, 0.26], f: [0.97, 0, 0.1], p: [0, -1, 0], elbow: 1.028, grip: 'rest' },
    lid: 0.3, gaze: 'camera',
  },
  cup: {
    lean: [1.24, 0, -0.10], head: { at: [0.08, 1.177, 0.12], turn: 0, nod: 0, tilt: -1.19, pivot: CHEEK_L }, hair: 1, shrug: true, shL: [0.3, 0], shR: [0.19, 0.23], twist: 80,
    L: { at: [0.031, 1.054, 0.326], f: [-0.70, 0, 0.72], p: [-0.3, 0, -0.95], elbow: 1.028, grip: 'mug' },
    R: { at: NEAR, f: [0.25, 0, 0.97], p: [0.97, 0, -0.25], elbow: 1.028, grip: 'mug' },
    lid: 0.42, look: [0.1, 0.22],
  },
  mugFar: {
    lean: [0.66, -0.05, 0], head: { at: [-0.05, 1.27, 0.07], turn: -0.25, nod: 0.15, tilt: -0.05 }, hair: 0, twist: 80,
    L: { at: [0.03, 1.058, 0.19], f: [-0.98, 0, -0.05], p: [0, -1, 0], elbow: 1.046, grip: 'rest' },
    R: { at: FAR, f: [0.1, 0, 0.99], p: [0.99, 0, -0.1], elbow: 1.05, grip: 'mug' },
    lid: 0.2, gaze: [-0.36, 1.05, 0.36],
  },
  lift: { // 换姿势：先把头抬起来，头发自己垂好，再往另一边趴
    lean: [0.64, 0, 0], head: { at: [0, 1.27, 0.08], turn: 0, nod: 0.22, tilt: 0.03 },
    L: { at: [0.10, 1.046, 0.21], f: [-0.90, 0, 0.42], p: [0, -1, 0], elbow: 1.046, grip: 'rest' },
    R: { at: [-0.11, 1.046, 0.24], f: [0.88, 0, 0.46], p: [0, -1, 0], elbow: 1.046, grip: 'rest' },
    lid: 0.45, gaze: [0, 1.0, 0.5],
  },
  mugOff: { // 手退到杯子后面，让开杯子再走
    lean: [0.62, -0.05, 0], head: { at: [-0.04, 1.29, 0.05], turn: -0.25, nod: 0.15, tilt: -0.05 }, hair: 0, twist: 80,
    L: { at: [0.05, 1.058, 0.20], f: [-0.98, 0, -0.05], p: [0, -1, 0], elbow: 1.046, grip: 'rest' },
    R: { at: OFF, f: [0.1, 0, 0.99], p: [0.99, 0, -0.1], elbow: 1.06, grip: 'relaxed' },
    lid: 0.3, gaze: [-0.36, 1.05, 0.36],
  },
  phone: {
    // 右肘朝外落桌，手背托住下巴，给上臂和袖口留出空间。
    lean: [1.17, .12, .14], head: { at: [-.015, 1.117, .165], turn: .42, nod: .09, tilt: .39, pivot: CHIN },
    hair: 1, shrug: true, shL: [.25, .07], shR: [.22, .06],
    R: { at: [-.087, 1.064, .25], f: [.97, 0, .18], p: [0,-1,0], elbow: 1.030, grip: 'flat' },
    L: { at: [.216, 1.085, .235], f: [-.6, .3, .74], p: [-.7, .18, -.64], elbow: 1.028, grip: 'phone' },
    lid: .24, gaze: [.127, 1.13, .365],
  },
  pen: {
    lean: [1.15, -0.16, -0.25], head: { at: [0.03, 1.109, 0.145], turn: -0.10, nod: 0.12, tilt: -0.12, pivot: CHIN }, hair: 1, shrug: true, shL: [0.3, 0], shR: [0.19, 0.23],
    L: { at: [0.02, 1.05, 0.205], f: [-0.98, 0, 0.06], p: [0, -1, 0], elbow: 1.028, grip: 'flat' },
    R: { at: [-0.16, 1.045, 0.21], f: [0.45, -0.12, 0.88], p: [0, -1, 0], elbow: 1.027, grip: 'tap', fingers: [0, -0.12, -0.14, -0.28, -0.34] },
    lid: 0.25, gaze: [-0.03, 1.016, 0.35],
  },
  flop: {
    lean: [1.28, -0.09, -0.06], head: { at: [0.09, 1.105, 0.114], turn: -0.05, nod: 0.05, tilt: 1.42, pivot: CHEEK_R }, hair: 0, shrug: true, shL: [0.3, 0], shR: [0.19, 0.23],
    L: { at: [0.07, 1.061, 0.235], f: [-0.70, 0.02, 0.70], p: [0, -1, 0], elbow: 1.027, grip: 'rest' },
    R: { at: [-0.12, 1.061, 0.26], f: [-0.35, 0.02, 0.93], p: [0, -1, 0], elbow: 1.027, grip: 'rest' },
    lid: 0.72, look: [0, 0.2],
  },
  back: {
    hip: [0, -0.035, -0.085], lean: [-0.31, 0, 0], neck: [-0.62, 0, 0.05],
    L: { at: [0.265, 0.82, -0.16], f: [0.05, -1, 0.1], p: [-1, 0, 0], pole: [0.25, 0.1, -1], grip: 'loose' },
    R: { at: [-0.265, 0.82, -0.16], f: [-0.05, -1, 0.1], p: [1, 0, 0], pole: [-0.25, 0.1, -1], grip: 'loose' },
    lid: 0.3, gaze: [0, 2.6, 0.2],
  },
  edge: { // 手掌在桌沿借力，肘自然垂在肩下
    hip: [0, -0.012, -0.075], lean: [0.14, 0, 0], neck: [0.13, 0, 0],
    L: { at: [0.184, 1.042, 0.072], f: [-0.28, 0, 0.96], p: [0, -1, 0], pole: [0.15, -1, -0.25], grip: 'flat' },
    R: { at: [-0.193, 1.042, 0.082], f: [0.24, 0, 0.97], p: [0, -1, 0], pole: [-0.15, -1, -0.25], grip: 'flat' },
    lid: 0.2, gaze: [0, 1.15, 0.8],
  },
  clearEdge: { // 重心已经后移，指尖离开桌沿才让手垂下
    hip: [0, -0.02, -0.11], lean: [-0.1, 0, 0], neck: [0.04, 0, 0],
    L: { at: [0.235, 1.075, -0.105], f: [-0.04, -0.23, 0.97], p: [0, -1, 0], pole: [0.08, -1, -0.2], grip: 'relaxed' },
    R: { at: [-0.225, 1.075, -0.105], f: [0.04, -0.23, 0.97], p: [0, -1, 0], pole: [-0.08, -1, -0.2], grip: 'relaxed' },
    lid: 0.2, gaze: [0, 1.32, 0.8],
  },
  push: { // 起来：头先抬，手掌撑着桌子
    hip: [0, -0.012, -0.13], lean: [0.39, 0, 0], hinge: 0.22, neck: [-0.04, 0, 0],
    L: { at: [0.17, 1.040, 0.21], f: [-0.35, 0, 0.94], p: [0, -1, 0], pole: [0.72, -0.4, -0.5], grip: 'flat' },
    R: { at: [-0.17, 1.040, 0.21], f: [0.35, 0, 0.94], p: [0, -1, 0], pole: [-0.72, -0.4, -0.5], grip: 'flat' },
    lid: 0.3, gaze: [0, 1.0, 0.6],
  },
  nod1: { hip: [0, -0.005, 0], lean: [0.24, 0, 0.02], neck: [0.62, 0.02, 0.06], lid: 0.8, gaze: [0, 1.0, 0.35] },
  nod1up: { hip: [0, 0, 0], lean: [0.17, 0, 0], neck: [0.34, 0, 0.02], lid: 0.5, gaze: [0, 1.0, 0.42] },
  nod2: { hip: [0, -0.012, 0], lean: [0.38, 0, 0.04], neck: [0.74, 0.03, 0.12], lid: 0.8, gaze: [0, 1.0, 0.35] },
  nod3: { hip: [0, -0.03, -0.04], lean: [0.86, 0, 0.05], neck: [0.62, 0.03, 0.10], lid: 0.8, gaze: [0, 1.0, 0.35] },
  jolt: { hip: [0, 0.004, -0.02], lean: [0.05, 0, 0], neck: [-0.06, 0, 0], shL: [0.10, 0], shR: [0.10, 0], lid: 0, gaze: [0.02, 1.32, 1.4] },
  daze: { hip: [0, -0.004, -0.01], lean: [0.13, 0, 0], neck: [0.12, 0.05, 0.03], lid: 0.25, gaze: [0.05, 1.12, 0.9] },
  up: {
    hip: [0, 0.012, -0.03], lean: [-0.13, 0, 0], neck: [-0.30, 0, 0], shL: [0.28, 0], shR: [0.28, 0], shrug: true, mouth: 0.42,
    L: { at: [0.065, 1.63, -0.02], f: [-0.55, 0.80, 0], p: [0, 0.3, 1], pole: [1, 0.1, -0.1], grip: 'relaxed' },
    R: { at: [-0.065, 1.61, -0.01], f: [0.55, 0.80, 0], p: [0, 0.3, 1], pole: [-1, 0.1, -0.1], grip: 'relaxed' },
    lid: 0.8, gaze: [0, 1.9, 0.9],
  },
  melt: { // 懒腰伸完，胳膊往前掉，人跟着软下去
    hip: [0, -0.02, -0.05], lean: [0.45, -0.1, 0.02], neck: [0.10, 0, 0.12],
    L: { at: [0.15, 1.16, 0.27], f: [-0.1, -0.35, 0.93], p: [0, -1, 0], pole: [0.8, -0.5, -0.3], grip: 'relaxed' },
    R: { at: [-0.13, 1.13, 0.26], f: [-0.1, -0.35, 0.93], p: [0, -1, 0], pole: [-0.8, -0.5, -0.3], grip: 'relaxed' },
    lid: 0.7, gaze: [0, 1.0, 0.5],
  },
};

const handQ = (s, f, p) => quatFromPairs(new V3(sgn(s), 0, 0), f, new V3(0, -1, 0), p);
const clone = (d) => JSON.parse(JSON.stringify(d));
const faceQ = (h) => E(h.nod, h.turn, 0).multiply(E(0, 0, h.tilt));

// 姿势表 → 这一帧的样子。b 是这一刻的吸气量
function build(rig, def, mem, b, home) {
  if (def === 'home') return home;
  const lean = v(def.lean), q = { lean, lid: def.lid ?? 0.1, gaze: def.gaze === 'camera' ? null : def.look ? new V3() : v(def.gaze), shL: def.shL || [0, 0], shR: def.shR || [0, 0], mouth: def.mouth || 0 };
  if (def.head) { // 趴着：头搁在那里不动，吸气时背拱起来一点
    // 坐骨高度固定，先从髋折身，再由三段脊柱弯出背部的弧度。
    const h = def.head, want = faceQ(h);
    lean.x *= 0.46;
    lean.x -= b * 0.032;
    q.hinge = mem.hinge ?? 0.72;
    q.neck = mem.neck || new V3();
    for (let i = 0; i < 5; i++) {
      const T = torso(lean, b, E(q.hinge, 0, 0));
      neckFor(T[2], want, q.neck);
      const offset = headFromHip(rig, T, q.neck);
      q.hip = v(h.at).sub(rig.hipRest).sub(offset);
      const error = q.hip.y + 0.012;
      if (Math.abs(error) < 0.0001 || i === 4) break;
      q.hinge = clamp(q.hinge - error / Math.max(0.14, offset.z), 0, 1.12);
    }
    mem.hinge = q.hinge; mem.neck = q.neck.clone();
    if (def.look) q.gaze = v(h.at).add(new V3(def.look[0], 0.06 - def.look[1], 1).applyQuaternion(want).multiplyScalar(0.6)); // look：眼睛相对脸的朝向 [往她左边, 往下]
    q.hip.y -= b * 0.0018;
  } else { q.hinge = def.hinge || 0; q.hip = v(def.hip); q.neck = v(def.neck); }
  for (const s of SIDES) {
    const d = def[s]; if (!d) { q[s] = home[s]; continue; }
    q[s] = { at: v(d.at), q: handQ(s, v(d.f), v(d.p)), elbow: d.elbow, out: v(d.out || [sgn(s), 0, -0.3]), pole: d.pole ? v(d.pole) : null, grip: d.grip, fingers: d.fingers || null };
  }
  return q;
}
// 她此刻真实的样子
function capture(rig) {
  const s = rig.s, q = { hinge: s.hinge.x, lean: s.lean.x.clone(), neck: new V3(s.hp.x, s.hy.x, s.hr.x), hip: s.hip.x.clone(), gaze: s.gazeHead.x.clone(), lid: s.lid.x, shL: [s.shL.x.x, s.shL.x.y], shR: [s.shR.x.x, s.shR.x.y], mouth: s.mouth.x };
  for (const k of SIDES) { const b = rig.nb(bone(k) + 'Hand'); q[k] = { at: b.getWorldPosition(new V3()), q: b.getWorldQuaternion(new Q()), pole: s[k].pole.x.clone(), grip: 'relaxed', fingers: null }; }
  return q;
}
// 坐好、手搁回本子上的样子：performer 每帧先摆好的那一套
function homeOf(c) {
  const { P, rig } = c, a = rig._headAngles(P.gaze, P.headFollow), q = { hip: P.hip.clone(), lean: P.lean.clone(), neck: new V3(a.x, a.y, 0), gaze: P.gaze.clone(), lid: P.lid, shL: [0, 0], shR: [0, 0], mouth: 0 };
  for (const s of SIDES) { const h = P[s]; q[s] = { at: rig.wristFor(s, h), q: rig._handFrameQuat(s, h, new Q()), pole: h.pole.clone(), grip: h.grip, fingers: h.fingers?.slice() || null }; }
  return q;
}
// 从 A 走到 B。w：每一路走到几成
function blend(A, B, w, cam) {
  const q = { hinge: mix(A.hinge || 0, B.hinge || 0, w.body), hip: A.hip.clone().lerp(B.hip, w.body), lean: A.lean.clone().lerp(B.lean, w.body), neck: A.neck.clone().lerp(B.neck, w.head),
    gaze: A.gaze.clone().lerp(B.gaze || cam, w.eyes), lid: mix(A.lid, B.lid, w.eyes) + 0.35 * Math.sin(Math.PI * w.eyes), mouth: mix(A.mouth, B.mouth, w.eyes) };
  for (const s of SIDES) {
    const a = A[s], b = B[s], k = w[s], at = a.at.clone().lerp(b.at, k); at.y += (w['up' + s] || 0) * Math.sin(Math.PI * k); at.x += sgn(s) * (w.wide || 0) * Math.sin(Math.PI * k);
    q['sh' + s] = [0, 1].map((i) => mix(A['sh' + s][i], B['sh' + s][i], w.body));
    q[s] = { at, q: a.q.clone().slerp(b.q, k), a, b, k, grip: k > 0.35 ? b.grip : a.grip, fingers: [0, 1, 2, 3, 4].map((i) => mix(a.fingers?.[i] || 0, b.fingers?.[i] || 0, k)) };
  }
  return q;
}
function put(c, q) {
  const { P, rig } = c;
  P.hinge = q.hinge; P.hip.copy(q.hip); P.lean.copy(q.lean); P.head.copy(q.neck); P.headFollow = 0; P.noise = 0; P.breath = 1;
  P.gaze.copy(q.gaze); P.lid = Math.min(0.8, q.lid); P.mouth = q.mouth;
  const poleOf = (s, h, at) => (h.elbow == null ? h.pole : elbowPole(rig, s, at, h.elbow, h.out)).clone().normalize();
  for (const s of SIDES) {
    const h = P[s], g = q[s], b = g.b;
    h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p'; h.straight = true; h.pos.copy(g.at);
    h.d1.set(sgn(s), 0, 0).applyQuaternion(g.q); h.d2.set(0, -1, 0).applyQuaternion(g.q);
    h.pole.copy(poleOf(s, g.a, g.at)).lerp(poleOf(s, b, g.at), g.k); g.pole = h.pole.clone();
    h.elbowY = g.elbowY = mix(g.a.elbowY ?? b.elbow ?? 0, b.elbow ?? g.a.elbowY ?? 0, g.k);
    h.elbowSupport = mix(g.a.support || 0, b.elbow == null ? 0 : 1, g.k); g.support = h.elbowSupport;
    h.grip = g.grip; h.grip2 = null; h.fingers = g.fingers; h.hl = 0.03;
    P['sh' + s].set(...q['sh' + s]);
  }
  Object.assign(P.hl, { body: 0.05, head: 0.04, sh: 0.08, finger: 0.12, gazeHead: 0.1 });
  rig._allowWideSeatedArm = true;
  c.perf.writeActive = false; c.perf.writePause = true; P.penHeld = 0;
}
// 走到一半的样子，拿来当下一步的起点
function settle(q) {
  const o = { ...q };
  for (const s of SIDES) o[s] = { at: q[s].at, q: q[s].q, pole: q[s].pole, support: q[s].support, elbowY: q[s].elbowY, grip: q[s].grip, fingers: q[s].fingers };
  return o;
}

// ---------- 右手食指尖按到 goal：手腕跟着指尖此刻离手腕多远来放 ----------
function indexTo(c, p, d, goal, hold) {
  const { rig } = c, hand = rig.nb('rightHand'), tip = rig.nb('rightIndexDistal').localToWorld(new V3(-0.022, -0.003, 0)), now = hand.getWorldPosition(new V3()).sub(tip);
  const off = p.tipOff || (p.tipOff = v(d.R.at).sub(goal)); if (!hold) off.lerp(now, 1 - Math.exp(-p.life.dt / 0.12));
  if (off.length() > 0.2) off.setLength(0.2);
  d.R.at = goal.clone().add(off).toArray();
}

// ---------- 热可可 ----------
const MUG = [0.065, 0, 0.03]; // 杯底中心比手腕往右、往前多少
const mugHome = (c) => new V3(c.cfg.mug.x, c.cfg.desk.top, c.cfg.mug.z);
const mugAway = (c) => c.rig.mugRest.pos.distanceTo(mugHome(c)) > 0.004;
const holding = (c) => { const w = c.rig.s.R.wrist.x, m = c.rig.mugRest.pos; return mugAway(c) && Math.hypot(w.x + MUG[0] - m.x, w.z + MUG[2] - m.z) < 0.05; };
const mugGo = (c) => { const w = c.rig.nb('rightHand').getWorldPosition(new V3()); c.rig.mugRest.pos.set(w.x + MUG[0], c.cfg.desk.top, w.z + MUG[2]); };

// 每一步各路什么时候动 [起, 止]（秒）。drop：头先悬在 h 高处，手到位以后才落下来
const DOWN = { body: [0, 1.7], head: [0.5, 2.0], eyes: [0.5, 1.9], L: [0.1, 1.25], R: [0.3, 1.45], upL: 0.068, upR: 0.085, drop: [1.3, 2.3, 0.06], len: 2.4 };
const SWAP = { body: [0, 1.6], head: [0.15, 1.9], eyes: [0.1, 1.2], L: [0.45, 1.6], R: [0.6, 1.8], upL: 0.02, upR: 0.04, drop: [1.5, 2.7, 0.085], len: 2.8 };
const EDGE = { body: [0, 0.8], head: [0, 0.8], eyes: [0, 0.6], L: [0, 0.75], R: [0.08, 0.85], upL: 0.02, upR: 0.02, len: 0.85 };
const CLEAR_EDGE = { ...EDGE, L: [0, 0.66], R: [0.1, 0.77], len: 0.8 };
const CLEAR = { def: 'clearEdge', tm: CLEAR_EDGE };
const EDGE_SLOW = { ...EDGE, body: [0.1, 1.2], head: [0, 1.0], L: [0, 1.15], R: [0.1, 1.25], len: 1.3 };
const PUSH = { body: [0.2, 1.5], head: [0.15, 1.48], eyes: [0, 0.9], L: [0, 1.0], R: [0.1, 1.1], upL: 0.055, upR: 0.06, len: 1.4 };
// 读到弹幕后先抬脸，肩膀跟上来，枕在脸下的手晚一点抽出，再撑住桌面。
const READ = { ...PUSH, head: [0, 1.12], body: [0.14, 1.48], eyes: [0, .66],
  L: [.26, 1.34], R: [.39, 1.46], upL: .039, upR: .036, len: 1.5 };
const RISE = { body: [0, 1.0], head: [0, 0.95], eyes: [0, 0.7], L: [0.15, 1.0], R: [0.05, 0.95], upL: 0.015, upR: 0.02, len: 1.1 };
const GRAB = { ...DOWN, drop: null, body: [0, 1.4], head: [0.1, 1.4], L: [0.1, 1.2], R: [0.35, 1.6], upR: 0.05, len: 1.65 };
const LIFT = { body: [0, 1.0], head: [0, 1.0], eyes: [0, 0.6], L: [0.1, 1.0], R: [0.05, 0.95], upL: 0.02, upR: 0.03, len: 1.05 };
const OFFTM = { body: [0, 0.4], head: [0, 0.4], eyes: [0, 0.3], L: [0, 0.4], R: [0, 0.4], upL: 0, upR: 0, len: 0.42 };
const BACKUP = { body: [0, 1.2], head: [0, 1.1], eyes: [0, 0.8], L: [0, 1.0], R: [0.15, 1.35], upL: 0.02, upR: 0, len: 1.45 };
const putBack = [{ def: 'mugFar', tm: BACKUP, mug: true }, { def: 'mugOff', tm: OFFTM }];
const fast = (len, e) => ({ body: [0, len], head: [0, len], eyes: [0, len], L: [0, len], R: [0, len], len, ease: e });

// x.enter 躺下之前先演的几步；x.always 从别的姿势换过来也要演；x.live(d, t, L, c, p) 停着时每帧改一份姿势；x.sit 起来时不用撑桌子
function clip(name, zh, pose, x = {}) {
  const leaving = (c) => [...(mugAway(c) ? putBack : []), ...(x.sit ? [CLEAR] : []), { def: x.sit ? 'edge' : 'push', tm: x.sit ? EDGE : (x.push || (c.perf.replyDepth || c.perf.typingOn ? READ : PUSH)) }, { def: 'home', tm: RISE }];
  const total = (steps) => steps.reduce((a, q) => a + q.tm.len, 0);
  const run = (c) => {
    const p = c.inst.params, { rig, perf } = c, b = rig.br.val || 0, home = homeOf(c), G = after(perf);
    const dt = Math.max(0, c.t - p.last); p.last = c.t; p.life.step(dt);
    if (!p.leaving && (p.leave || (c.dur < 9e4 && c.t > c.dur - total(leaving(c))))) { p.leaving = true; p.A = p.cur; p.from = c.t; p.i = 0; p.steps = leaving(c); p.end = c.t + total(p.steps); }
    while (p.steps[p.i + 1] && c.t - p.from >= p.steps[p.i].tm.len) { p.A = p.cur; p.from = c.t; p.i++; }
    const st = p.steps[p.i], t = c.t - p.from, tm = st.tm, e = tm.ease || ease.smoother, k = (a) => e(clamp((t - a[0]) / Math.max(1e-3, a[1] - a[0]), 0, 1)), w = { upL: tm.upL, upR: tm.upR, wide: tm.wide }, L = p.life;
    for (const n of ['body', 'head', 'eyes', 'L', 'R']) w[n] = k(tm[n]);
    let d = st.def === 'home' ? st.def : clone(POSES[st.def]);
    if (d !== 'home') {
      if (tm === READ) d.gaze = c.env.points.monitor.toArray();
      if (d.head) {
        const h = d.head, was = faceQ(h);
        h.turn += 0.035 * L.at('turn', [7, 19], [4, 11], 0.8) + 0.008 * L.drift('dt', 0.05); h.tilt += 0.035 * L.at('tilt', [9, 24], [5, 14], 0.9) + 0.010 * L.drift('di', 0.04); h.nod += 0.03 * L.at('nod', [11, 26], [3, 9], 0.8);
        if (st.hold && x.live) x.live(d, Math.max(0, t - tm.len), L, c, p);
        if (h.pivot) h.at = v(h.at).add(v(h.pivot).applyQuaternion(was)).sub(v(h.pivot).applyQuaternion(faceQ(h))).toArray();
        h.at[1] += 0.0015 * b + (tm.drop ? tm.drop[2] * (1 - k(tm.drop)) : 0);
      } else if (st.hold && x.live) x.live(d, Math.max(0, t - tm.len), L, c, p);
      if (st.hold) d.lid = clamp(d.lid + 0.12 * L.at('lid', [5, 13], [2, 7], 0.35), 0, 0.8);
      for (const s of SIDES) if (d[s]) { // 手指偶尔自己动一下
        const g = L.at('f' + s, [6, 17], [0.3, 1.1], 0.12), j = 1 + Math.floor(Math.abs(L.drift('w' + s, 0.03)) * 3.99);
        d[s].fingers = (d[s].fingers || [0, 0, 0, 0, 0]).map((y, i) => y + 0.12 * g * Math.max(0, 1 - 0.6 * Math.abs(i - j)) + 0.012 * L.drift('q' + s + i, 0.08));
      }
    }
    if (st.mug) {
      mugGo(c);
      // 松手前把杯底送到原位，消掉手臂缓动余下的几毫米。
      if (st.def === 'mugFar') rig.mugRest.pos.lerp(mugHome(c), k([tm.len - 0.35, tm.len]));
    }
    const q = blend(p.A, build(rig, d, p.mem, b, home), w, c.env.camPos());
    const follow = c.P.headFollow;
    put(c, q); p.cur = settle(q);
    if (st.def === 'home') {
      const release = k([0.25, 0.89]);
      c.P.head.multiplyScalar(1 - release);
      c.P.headFollow = follow * release;
    }
    G.on = true; G.off = 0; if (d.hair || st.hold || q.lean.x + q.hinge < 0.76) G.hairTo = d.hair || 0; /* 头还低着就先不放头发 */ G.twistTo = d.twist || 45; rig._allowShrug = !!d.shrug || (rig._allowShrug && w.body < 0.95);
    // 别处叫她看镜头时，只动眼睛，头还枕着
    const g = perf.gazeOv; if (g && p.gz?.g !== g) { ungaze(p); p.gz = { g, follow: g.follow }; g.follow = 0; }
    if (p.leaving && c.t >= p.end) c.inst.done = true;
  };
  return {
    name, zh, group: 'body', layer: 'body', hands: 'both', pen: 'free', alwaysInterruptible: true,
    dur: (_r, o) => (typeof o?.duration === 'number' ? o.duration : 1e5),
    init(c) {
      const p = c.inst.params, A = capture(c.rig), lying = A.lean.x + A.hinge > 0.6, low = SIDES.some((s) => A[s].at.y < 0.99), steps = [];
      if (low) steps.push(CLEAR, { def: 'edge', tm: EDGE });
      if (mugAway(c) && !x.mug) steps.push(...(holding(c) ? [] : [{ def: 'cup', tm: { ...GRAB, len: 1.8 } }]), ...putBack); // 杯子还在跟前：先推回去
      const near = x.mug && mugAway(c), G = after(c.perf), to = POSES[x.enter && x.always ? x.enter[0].def : pose];
      const lift = lying && !steps.length && to.head && +(G.hair > 0.5) !== (to.hair || 0);
      if (lift) steps.push({ def: 'lift', tm: LIFT }); // 头发的垂法要变：抬起头再换
      if (x.enter && !near && (!lying || x.always)) steps.push(...(lying && x.sit ? [{ def: 'edge', tm: EDGE_SLOW }, CLEAR] : x.enter));
      steps.push({ def: pose, hold: true, mug: x.mug && !near, tm: { ...(lying && !x.enter && !lift ? SWAP : DOWN), ...(x.tm || {}) } });
      Object.assign(p, { mem: { neck: null }, life: new Life(c.perf.rng), A, cur: A, from: 0, i: 0, last: c.t, steps });
      c.rig.s.head.snap(A.neck); Object.assign(G, { via: {}, mug: null, hairTo: +(G.hair > 0.5) });
    },
    run,
    end(c) {
      const p = c.inst.params, G = after(c.perf), { rig } = c; ungaze(p); x.end?.(c, p);
      G.on = false; G.off = 0; G.hairTo = 0; G.twistTo = 45; rig._allowShrug = false;
      rig.s.head.snap(new V3()); // 低头抬头交还给目光；脖子从现在的角度弹回去
      for (const s of SIDES) if (rig.s[s].wrist.x.y < 0.99) G.via[s] = { at: new V3(0.24 * sgn(s), 1.09, -0.16), done: (at) => at.y > 1.035 };
      if (holding(c)) G.mug = { c, from: rig.s.R.wrist.x.clone() }; // 手里还捂着杯子：起身的同时顺手推回老地方
      c.perf.penInHand = false; c.P.penHeld = 0;
    },
  };
}
function ungaze(p) { if (p.gz) { p.gz.g.follow = p.gz.follow; p.gz = null; } }

/** 让她自己慢慢起来：头先抬，手撑一下，再坐直。要马上打断，直接 play 别的动作，不用等。 */
export function leaveDeskRest(perf) { const i = perf.layers.body; if (!i || !/^rest_/.test(i.name)) return false; i.params.leave = true; return true; }

// ---------- 各个动作停着时做什么 ----------
const doze = (d, L, every = [16, 42]) => { d.lid = mix(d.lid, 0.8, Math.abs(L.at('sleep', every, [6, 22], 0.55))); }; // 眼睛慢慢合上一阵，又睁开一条缝

function chinLive(d, t, L) {
  const w = L.at('side', [6, 15], [5, 13], 0.55); d.head.tilt += 0.17 * w; d.head.turn += 0.05 * w;
  d.lid = mix(d.lid, 0.8, Math.min(1, 1.6 * Math.abs(L.at('slow', [4, 11], [0.22, 0.42], 0.09)))); // 慢慢眨一下
}
function reachLive(d, t, L, c, p) {
  const a = L.turn('draw', [['still', [1.2, 3]], ['circle', [3.2, 6.5]], ['still', [0.9, 2.2]], ['tap', [0.75, 0.75]], ['still', [4, 12]]]);
  p.ang = (p.ang ?? 2) + L.dt * mix(0.8, 1.25, a.k) * 5.2 * (a.name === 'circle' ? ease.sine(Math.min(1, a.t / 0.6, (a.d - a.t) / 0.6)) : 0);
  const r = 0.012 + 0.003 * L.drift('r', 0.06), goal = new V3(-0.132 + r * Math.cos(p.ang) + 0.006 * L.drift('cx', 0.02), 1.029, 0.389 + r * 0.8 * Math.sin(p.ang));
  const hit = a.name === 'tap' ? Math.max(0, Math.sin((a.t / 0.75) * Math.PI * 4)) * (a.t / 0.75 % 0.5 < 0.25 ? 1 : 0) : 0;
  indexTo(c, p, d, goal, hit > 0 || a.name === 'tap'); d.R.fingers[1] -= 0.30 * hit;
  if (a.name === 'still' && a.d > 4) doze(d, L, [6, 20]);
}
// 笔：食指从后面把笔头推开，笔绕着靠近笔帽的地方转过去；指尖绕到前面，再拨回来
function penLive(d, t, L, c, p) {
  const { rig } = c, H = c.perf.penHome, half = rig.pen.userData.half, axis = new V3(0, 1, 0).applyQuaternion(H.q), hub = H.pos.clone().addScaledVector(axis, half * 0.5);
  const a = L.turn('flick', [['wait', [1, 2.5]], ['push', [0.6, 0.8]], ['far', [1.2, 4]], ['pull', [0.75, 1.0]], ['wait', [5, 14]]]);
  const turn = a.name === 'push' ? ease.out2(clamp((a.u - 0.25) / 0.75, 0, 1)) : a.name === 'far' ? 1 : a.name === 'pull' ? 1 - ease.sine(clamp((a.u - 0.15) / 0.85, 0, 1)) : 0;
  const spin = new Q().setFromAxisAngle(new V3(0, 1, 0), 0.72 * turn), dir = axis.clone().applyQuaternion(spin);
  rig.penRest.q.copy(spin).multiply(H.q); rig.penRest.pos.copy(hub).addScaledVector(dir, -half * 0.5); p.penOut = turn;
  // 指尖在笔的哪一侧：推之前在后面，推完绕到前面
  const side = p.side || (p.side = new S1(-1)); side.to(a.name === 'far' && a.t > 0.45 || a.name === 'pull' ? 1 : -1, 0.10, L.dt);
  const across = new V3(dir.z, 0, -dir.x); if (across.z < 0) across.negate();
  const goal = hub.clone().addScaledVector(dir, -half * 1.28).addScaledVector(across, 0.0095 * side.x); goal.y = 1.029 + 0.020 * (1 - Math.min(1, side.x * side.x));
  if (a.name === 'wait' && a.t > 0.5) goal.add(new V3(-0.012, 0, -0.012).multiplyScalar(ease.sine((a.t - 0.5) / 1.2) * ease.sine((a.d - a.t) / 0.7)));
  goal.y += 0.024 * (1 - ease.sine((L.t - 1.55) / 0.65));
  indexTo(c, p, d, goal); d.gaze = hub.clone().addScaledVector(dir, -half).toArray();
  if (a.name === 'wait' && a.d - a.t > 1.5) doze(d, L, [6, 20]);
}

// 第一幕休息铃。右臂枕下巴，左手从桌角拿手机。只在剧情里用，不进随机休息池。
const phoneRest = clip('act1_rest_phone', '趴在右臂上刷手机，看到弹幕后放回桌角，撑起身', 'phone', {
  // 右臂先搭稳，头最后才落下。起身时先抬脸，再抽出枕着的手。
  tm: { ...DOWN, head:[1.02,3.65], body:[.63,3.31], R:[.77,2.29], upR:.048,
    eyes:[.14,1.23], drop:[2.76,3.91,.065], len:3.98 },
  push: { ...PUSH, R:[.67,1.35], upR:.025, head:[0,1.15] },
  live(d,t,L,c) {
    const read = c.w(10.1,11.3);
    d.R.at[2] += .03*read;
    d.head.turn += .19*read;
    d.head.nod -= .15*read;
    d.lid -= .13*read;
  },
});
export const act1RestPhone = {
  ...phoneRest, group:'story', fixedDuration:true, dur:()=>15.6,
  run(c) {
    phoneRest.run(c);
    const {P,rig,perf}=c;
    const grab=perf._phoneGrab();
    // 视线带肩膀过去。先贴住桌角的手机，再往里收肘，最后翻腕把屏幕转向脸。
    const reach=c.env4(.24,1.35,14.6,15.55,ease.smoother,ease.smoother);
    const hold=c.env4(1.4,1.58,14.38,14.55);
    const lift=c.env4(1.56,3.38,12.54,14.34,ease.smoother,ease.smoother);
    const roll=c.env4(1.94,3.21,12.8,13.97,ease.smoother,ease.smoother);
    const bend=c.env4(.1,.99,1.36,2.79);
    P.lean.y+=.19*bend; P.lean.z-=.085*bend;
    P.shL.y+=.08*bend; P.head.y+=.37*bend; P.head.x+=.19*bend;
    P.gaze.lerp(grab.pos,bend);
    let flick=0;
    for(const start of [4.32,5.95,8.16]) {
      flick+=c.env4(start,start+.14,start+.18,start+.49);
    }
    const center=new V3(.149,1.161+.009*flick,.369-.008*flick);
    const normal=new V3(-.15,.063,-.21).normalize();
    const up=new V3(.14,1,.14).applyAxisAngle(normal,.09*flick);
    const right=new V3().crossVectors(up,normal).normalize();
    up.crossVectors(normal,right);
    const grip=new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,up,normal))
      .multiply(rig.phoneGrip.q.clone().invert());
    const hand=grab.q.clone().slerp(grip,roll);
    const point=grab.pos.clone().lerp(center,lift);
    // 翻腕前掌根贴近桌沿，拇指从机身侧面合上。
    const edge=reach*(1-roll);
    point.x-=.016*edge;
    point.z+=.014*edge;
    point.y-=.007*edge*(1-c.w(3,4));
    const arc=Math.sin(Math.PI*lift);
    point.y+=.098*arc;
    point.z-=.053*arc;
    const offset=rig.phonePinch.pos.clone().lerp(rig.phoneGrip.pos,ease.io(roll));
    const h=P.L;
    h.pos.lerp(point.sub(offset.applyQuaternion(hand)),reach);
    h.pos.y+=.065*Math.sin(Math.PI*reach);
    h.pos.z-=.028*Math.sin(Math.PI*reach);
    const wrist=handQ('L',h.d1,h.d2).slerp(hand,reach);
    h.d1.set(1,0,0).applyQuaternion(wrist);
    h.d2.set(0,-1,0).applyQuaternion(wrist);
    h.elbowSupport*=lift;
    h.pole.lerp(new V3(.75,-.55,-.25),reach);
    h.grip='flat'; h.grip2='phone'; h.gmix=roll;
    h.fingers=[flick,0,0,0,0];
    P.phoneHeld=hold; P.phoneMix=roll;
    P.gaze.lerp(center,lift).lerp(c.look('monitor'),c.env4(10.04,10.8,12.35,13.6));
    P.eyeSoft=.15;
    c.emit(9.2,'motionCue',{phase:'reading_phone'});
  },
  end(c) {
    phoneRest.end(c);
    c.P.phoneHeld=c.P.phoneMix=0;
    c.rig.resetPhone();
  },
};

export const DESK_REST_CLIPS = [
  clip('rest_fold_side', '叠着胳膊趴下，侧脸枕在小臂上，眼睛半闭，背慢慢起伏', 'fold', { live: (d, t, L) => doze(d, L) }),
  clip('rest_chin_hands', '下巴搁在叠着的手背上，平视镜头，慢慢眨眼，头偶尔歪一点', 'chin', { live: chinLive }),
  clip('rest_reach_doodle', '一条胳膊往前伸，脸贴着上臂，手指在本子上慢慢画圈，停一下，敲两下', 'reach', { live: reachLive }),
  clip('rest_face_down', '额头抵着桌面趴几秒不动，再慢慢把脸偏过来，露出一只眼睛看镜头', 'peek', { always: true, enter: [{ def: 'down', tm: { ...DOWN, len: 6.4 } }], tm: { body: [0, 2.2], head: [0, 2.3], eyes: [2.3, 3.0], L: [1.2, 2.8], R: [0.9, 2.3], upL: 0, upR: 0.015, drop: [1.3, 2.9, 0.086], len: 3.0 } }),
  clip('rest_cup_close', '趴着伸手把热可可拉近，两手捂着杯子，脸靠在旁边', 'cup', { mug: true, always: true, enter: [{ def: 'mugOff', tm: GRAB }, { def: 'mugFar', tm: { ...OFFTM, R: [0, 0.45], len: 0.6 } }], tm: { body: [0.1, 1.9], head: [0.3, 2.2], eyes: [0.4, 1.8], L: [0.7, 2.0], R: [0.05, 1.5], upL: 0.05, upR: 0, drop: [1.6, 2.6, 0.05], len: 2.7 }, live: (d, t, L) => doze(d, L) }),
  clip('rest_pen_flick', '趴着用一根手指把笔拨过去，再拨回来', 'pen', { live: penLive, end: (c, p) => { if (p.penOut > 0.02) c.perf.penAside = true; } }),
  clip('rest_doze_drop', '打瞌睡：头一点一点往下掉，快碰到桌子时猛一醒，愣一下，干脆趴下去', 'fold', { live: (d, t, L) => doze(d, L, [4, 14]), enter: [
    { def: 'nod1', tm: { ...fast(1.7, ease.in2), len: 1.75 } }, { def: 'nod1up', tm: { ...fast(0.7), len: 0.95 } }, { def: 'nod2', tm: { ...fast(1.5, ease.in2), len: 1.55 } }, { def: 'nod1up', tm: { ...fast(0.6), len: 0.8 } },
    { def: 'nod3', tm: { ...fast(1.35, ease.in2), len: 1.37 } }, { def: 'jolt', tm: { ...fast(0.26, ease.out2), len: 1.15 } }, { def: 'daze', tm: { ...fast(0.9), len: 1.5 } }] }),
  clip('rest_stretch_melt', '坐着伸个大懒腰，伸到头整个人软下来，顺势滑成趴着', 'flop', { live: (d, t, L) => doze(d, L, [5, 16]), enter: [
    { def: 'up', tm: { body: [0.2, 1.7], head: [0.3, 1.6], eyes: [0.2, 1.1], L: [0, 1.5], R: [0.12, 1.65], upL: 0, upR: 0, wide: 0.17, len: 2.9 } }, { def: 'melt', tm: { body: [0.1, 1.0], head: [0, 0.9], eyes: [0.1, 0.8], L: [0, 0.95], R: [0.05, 1.0], upL: 0, upR: 0, wide: 0.17, len: 0.85 } }],
    tm: { body: [0, 1.4], head: [0, 1.5], eyes: [0, 1.0], L: [0, 0.8], R: [0, 0.75], upL: 0, upR: 0, drop: [0.6, 1.8, 0.05], len: 1.9 } }),
  clip('rest_lean_back', '往后瘫在椅背上，仰头看天花板，两手垂着', 'back', { sit: true, always: true, enter: [{ def: 'edge', tm: EDGE }, CLEAR], tm: { body: [0, 1.6], head: [0.4, 2.0], eyes: [0.3, 1.6], L: [0.05, 1.3], R: [0.15, 1.4], upL: 0, upR: 0, drop: null, len: 2.1 },
    live: (d, t, L) => { doze(d, L); d.neck[1] += 0.10 * L.at('side', [8, 20], [5, 12], 0.8); d.neck[2] += 0.05 * L.at('roll', [9, 22], [5, 12], 0.8); } }),
];
