// 凑企鹅的站法和走法，这一组动作共用。
// 企鹅味靠这几样：两腿并拢、外八脚、胳膊贴着身子伸直只有手往外翘、整个身子当一块板左右晃。
// 动作按秒写，在 dance/score.js 的舞谱上走：一拍算三分之一秒，这样舞谱里“胯先动、手后到”的先后差正好是一两帧。
import * as THREE from 'three';
import { score, STAND } from '../dance/score.js';

const { sin, cos, min, max, PI } = Math;
export const clamp = (x, a = 0, b = 1) => max(a, min(b, x));
export const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const ramp = (t, a, b) => clamp((t - a) / (b - a));
const TICKS = 3;

// 力度，in 的单位是秒。SNAP 两三帧到位就钉死；WHIP 甩过头一点再收住；PRESS 慢慢压
export const SNAP = { in: 0.09, hit: 1.1, back: 0.03, wind: 0 };
export const WHIP = { in: 0.12, hit: 1.6, back: 0.06, wind: 0 };
export const PRESS = { in: 0.6, hit: 0, back: 0, wind: 0 };
export const EASE = { in: 0.25, hit: 0, back: 0, wind: 0 };

export const WIDE = 0.078, OUT = 0.6;         // 脚离中线多远、脚尖撇多开
export const wing = { f: 'c', p: [0.27, -0.93, 0.06], e: [0.4, 0, -1], d: [0.76, -0.62, 0.2], n: [-0.64, -0.77, 0], g: 'flat' };
// 翅膀的几种摆法，左右手通用：往外、往上、往前，单位是臂长
const arm = (p, d, n, o) => ({ f: 'c', p, d, n, e: [0.6, -0.5, -0.6], g: 'flat', ...o });
export const ARM = {
  high: arm([0.52, 0.7, 0.12], [0.2, 1, 0.1], [-0.3, 0, 1]),                  // 举在头边
  out: arm([0.8, 0.52, 0.05], [0.75, 0.65, 0], [0.4, -0.5, 0.75]),            // 斜着往上甩开
  level: arm([0.97, 0.02, 0.08], [1, 0.12, 0], [0, -1, 0.2]),                 // 平着伸出去
  low: arm([0.7, -0.68, 0.02], [0.85, -0.45, 0], [-0.45, -0.9, 0]),           // 斜着往下撑
  flick: arm([0.5, -0.32, 0.3], [0.45, 0.85, 0.2], [0.2, -0.2, 1], { e: [0.3, -1, -0.5] }),       // 肘贴着身子，手往上翘
  belly: arm([-0.24, -0.56, 0.52], [-0.9, -0.3, 0.1], [0, -0.2, -1], { e: [1, -0.3, -0.3] }),     // 横在肚子前
  chest: arm([-0.26, -0.16, 0.56], [-1, 0.1, 0.1], [0, -0.2, -1], { e: [1, -0.25, -0.2] }),       // 横在胸前
  chin: arm([-0.1, 0.16, 0.56], [-0.75, 0.65, 0.1], [0, -0.1, -1], { e: [0.9, -0.5, -0.2] }),     // 一路刷到下巴
  hip: arm([0.3, -0.72, -0.26], [-0.3, -0.85, -0.2], [-0.3, 0, -1], { e: [1, 0.1, -0.5] }),       // 背到胯后面
  akimbo: arm([0.42, -0.62, 0.05], [-0.3, -0.9, 0.1], [-1, 0.2, 0], { e: [1, 0.35, -0.35] }),
};
export const PENG = {
  ...STAND, y: -0.012, cp: -0.04, np: 0.02, kneeL: 0, kneeR: 0, smile: 0, eyes: 1, L: wing, R: wing,
};
export const both = (h) => ({ L: h, R: h });
export const footing = (x = WIDE, z = 0, yaw = OUT) => ({ x, z, yaw, y: 0, pitch: 0, air: 0 });
// 整块板倒过去：往她左边 side、往前 fore（弧度），头不留在后面
export const plank = (side, fore = 0) => ({ bx: side, bz: fore, nr: -side * 0.5, np: PENG.np + fore * 0.5 });

// 一个动作。keys：[第几秒, 姿势, 力度]；steps：[第几秒, 脚, 往外, 往前, 脚尖往外, {d 迈几秒…}]；
// face(秒) 给表情；cues 是宿主要对齐声音、灯光的时刻
export function act({ dur, keys, steps = [], groove, flow = [], face, cues = {}, ...rest }) {
  const s = score({
    beats: dur * TICKS,
    keys: keys.map(([t, p, f = SNAP]) => [t * TICKS, p, { ...f, in: f.in * TICKS }]),
    steps: [[0, 'L', WIDE, 0, OUT, { d: 0.01, h: 0 }], [0, 'R', WIDE, 0, OUT, { d: 0.01, h: 0 }], ...steps]
      .map(([t, side, x, z, yaw = OUT, o = {}]) => [t * TICKS, side, x, z, yaw, { ...o, d: (o.d ?? 0.14) * TICKS }]),
    flow: flow.map(([a, b, fade, at]) => [a * TICKS, b * TICKS, fade * TICKS, (t) => at(t / TICKS)]),
    groove: groove && ((t, p) => groove(t / TICKS, p)),
  });
  return { dur, cues, face: face || (() => ({})), sample: (t) => s.sample(clamp(t, 0, dur - 1e-4) * TICKS, dur * TICKS), ...rest };
}

// ---------- 一摇一摆地走 ----------
// 落脚点一个一个定下来，踩下去就不动；身子在两脚中间匀速往前，每一步整块板倒向踩着的那只脚。
export class Gait {
  constructor(at, beat = 0.14, first = 'L') { this.beat = beat; this.feet = []; this.first = first === 'L' ? 1 : -1; this.fall(at, -this.first); this.fall(at, this.first); }
  fall({ x, z, yaw }, s) { this.feet.push({ x: x + s * WIDE * cos(yaw), z: z - s * WIDE * sin(yaw), yaw, s, cx: x, cz: z }); }
  // 下一只脚迈到身子在 at 的时候该在的位置
  step(at) { this.fall(at, -this.feet.at(-1).s); }
  get steps() { return this.feet.length - 2; }
  // t 秒：第 i 步从 i*beat 到 (i+1)*beat；roll 倒多少，lift 脚抬多高
  sample(t, { roll = 0.17, lift = 0.05 } = {}) {
    const n = this.steps, i = clamp(Math.floor(t / this.beat), 0, max(0, n - 1)), u = n ? clamp(t / this.beat - i) : 1;
    const from = this.feet[i], stay = this.feet[i + 1], to = this.feet[i + 2] || from;
    const v = smooth(ramp(u, 0.14, 0.92)), air = sin(PI * u), mix = (a, b, k) => a + (b - a) * k;
    // 脚先离地再往前送，踩下之前先到位，不蹭地
    // 身子的位置：两脚中点匀速走，头尾两步缓一缓
    const w = n < 2 ? v : i === 0 ? u * u * (1.5 - 0.5 * u) : i === n - 1 ? 1 - (1 - u) * (1 - u) * (1.5 - 0.5 * (1 - u)) : u;
    const x = mix((from.cx + stay.cx) / 2, (stay.cx + to.cx) / 2, w), z = mix((from.cz + stay.cz) / 2, (stay.cz + to.cz) / 2, w), yaw = mix((from.yaw + stay.yaw) / 2, (stay.yaw + to.yaw) / 2, w);
    const swing = { x: mix(from.x, to.x, v), z: mix(from.z, to.z, v), yaw: mix(from.yaw, to.yaw, v), y: lift * air, air };
    const foot = (f, s) => ({ x: f.x * s, z: f.z, yaw: f.yaw * s + OUT, y: f.y || 0, pitch: -0.12 * (f.air || 0), air: f.air || 0 });
    const p = { ...PENG, turn: yaw, ...plank(stay.s * roll * air) };
    p[stay.s > 0 ? 'L' : 'R'] = foot(stay, stay.s); p[from.s > 0 ? 'L' : 'R'] = foot(swing, from.s);
    p.hy = p.cy = -stay.s * 0.12 * air;       // 抬脚那边的胯带着往前拧
    p.y = PENG.y - 0.01 + 0.018 * air;
    const side = stay.s * 0.055 * air;
    return { p, at: { x: x + side * cos(yaw), z: z - side * sin(yaw), yaw } };
  }
}
// 胯挪到 (x, z)，脚留在原处
export function hipsAt(body, p, x, z) {
  const mx = (p.L.x - p.R.x) / 2, mz = (p.L.z + p.R.z) / 2, c = cos(p.turn), s = sin(p.turn), dx = x - mx, dz = z - mz;
  p.w = 0; p.x = dx * c - dz * s; p.z = dx * s + dz * c;
  return p;
}
// 整段动作搬到 (x, z)、转过 yaw 去做
export function place(p, { x, z, yaw }) {
  const c = cos(yaw), s = sin(yaw), out = { ...p, turn: p.turn + yaw };
  for (const [side, k] of [['L', 1], ['R', -1]]) {
    const f = p[side], fx = f.x * k;
    out[side] = { ...f, x: (x + fx * c + f.z * s) * k, z: z - fx * s + f.z * c, yaw: f.yaw + yaw * k };
  }
  return out;
}
// 几个姿势按权重合起来
const NUM = Object.keys(STAND).filter((k) => typeof STAND[k] === 'number');
export function blend(list) {
  const out = {}, live = list.filter(([, w]) => w > 1e-5);
  for (const k of NUM) out[k] = live.reduce((s, [p, w]) => s + p[k] * w, 0);
  for (const side of ['L', 'R']) { out[side] = {}; for (const k of ['x', 'z', 'yaw', 'y', 'pitch', 'air']) out[side][k] = live.reduce((s, [p, w]) => s + p[side][k] * w, 0); }
  for (const k of ['hands', 'legs']) out[k] = live.flatMap(([p, w]) => p[k].map(([o, v]) => [o, v * w]));
  return out;
}
// 脸对准一点。q0：胸口和躯干倒过去以后头自己会跟一半，这里把差的补上
export function faceTo(p, head, eye, { roll = 0, k = 1 } = {}) {
  const dx = eye.x - head.x, dy = eye.y - head.y, dz = eye.z - head.z;
  const want = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), roll, 'YXZ'));
  const a = Math.hypot(p.bx, p.bz);
  if (a > 1e-5) {
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.turn);
    want.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(p.bz / a, 0, -p.bx / a).applyQuaternion(yaw), -a / 2));
  }
  const e = new THREE.Euler().setFromQuaternion(want, 'YXZ'), wrap = (x) => Math.atan2(sin(x), cos(x));
  p.np += (e.x - p.np) * k; p.ny += wrap(e.y - p.turn - p.ny) * k; p.nr += (e.z - p.nr) * k;
  return p;
}
