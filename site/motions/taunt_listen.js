// 第四幕「救我」喊早了（E11）。
// taunt_listen_for_you：停笔，把左手拢到耳边，偏着头替他听一听有没有人应；安静两秒，笑了，「没人理你呀」，低头接着写。
// heard_it：约二十秒后远处一声惨叫，笔停一下，头朝刚才听的那一侧偏一点，接着写。
// 右手一直拿着笔停在纸上。从写字进来，从身体此刻的样子接着走；被打断时只清脸，身体由 rig 自己带回去。
import * as THREE from 'three';
import { TAU, ease, GRIPS } from '../stage/rig.js';
import { handPen } from '../stage/actions.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;
const v = (a) => new V3(...a);
const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(Math.PI * (t - a) / (b - a)));

const FACE = ['Momo_MTH_DetachedSmile_L', 'Momo_MTH_DetachedSmile_R', 'Momo_LOWERLID_Tight_L', 'Momo_LOWERLID_Tight_R', 'Fcl_EYE_Joy', 'Fcl_BRW_Joy', 'Fcl_BRW_Surprised', 'Fcl_MTH_A', 'Fcl_MTH_I', 'Fcl_MTH_E', 'Fcl_MTH_U'];
const face = (rig, o = {}) => { for (const m of FACE) rig.setMorph(m, o[m] || 0); };

// 被打断时脸上的笑用 0.2 秒退掉；这期间别的动作自己动了哪一样，就让给它
function fadeFace(perf, rig) {
  const last = {}; for (const m of FACE) if (rig.morphX[m]) last[m] = rig.morphX[m];
  const from = { ...last }, H = perf.hooks, prev = H.hairBack, t0 = perf.time, mine = (lc) => {
    const k = 1 - clamp((perf.time - t0) / 0.2, 0, 1);
    for (const m in last) { if (rig.morphX[m] !== last[m]) delete last[m]; else rig.setMorph(m, last[m] = from[m] * ease.sine(k)); }
    const out = prev ? prev(lc) : lc;
    if (k <= 0 && H.hairBack === mine) { if (prev) H.hairBack = prev; else delete H.hairBack; }
    return out;
  };
  H.hairBack = mine;
}

export const SAY = 3.2; // 「没人理你呀」开口
// 没 / 人 / 理 / 你 / 呀，各自的口型：[从, 到, 口型, 多大]，秒从开口算起
const LINE = [
  [0.02, 0.25, 'Fcl_MTH_E', 0.95], [0.04, 0.25, 'Fcl_MTH_A', 0.22], [0.22, 0.46, 'Fcl_MTH_E', 0.80], [0.22, 0.46, 'Fcl_MTH_A', 0.30],
  [0.43, 0.65, 'Fcl_MTH_I', 0.95], [0.45, 0.65, 'Fcl_MTH_A', 0.30], [0.62, 0.85, 'Fcl_MTH_I', 0.90], [0.64, 0.85, 'Fcl_MTH_A', 0.32], [0.80, 1.22, 'Fcl_MTH_A', 0.58],
];

// 拢耳朵的手：四指并拢，微微弯成一片瓦，拇指收在食指根上
GRIPS.ear_tile = { th: [0.30, 0.10, 0.04], op: 0.95, tight: 1, fan: [-0.17, 0, 0.12, 0.26], f: [[0.10, 0.10, 0.06], [0.10, 0.10, 0.06], [0.11, 0.11, 0.06], [0.12, 0.12, 0.07]] };

// 两个姿势。ear、earF、earP（手腕、指向、掌心）用头的坐标，手跟着头走；out 一组是世界坐标
const TUNE = {
  lean: [1.06, -0.05, -0.10], hip: [-0.02, 0.04, 0.055], neck: [-0.90, -0.55, -0.20], away: [-0.5, 1.45, 1.1],
  ear: [0.180, 0.130, -0.077], earF: [-0.708, 0.392, 0.324], earP: [0.160, 0.431, 0.91], earPole: [0.6, 0.18, 0.75],
  out: [0.24, 1.17, 0.235], outF: [0.66, 0.28, 0.70], outP: [-0.25, 0.70, 0.55], outPole: [0.45, -0.85, -0.25],
};

// 一只手的手腕在哪、朝哪
const frame = (rig, h) => ({ w: rig.wristFor('L', h), q: rig._handFrameQuat('L', h, new Q()) });
const aim = (rig, w, f, p) => { const h = { a1: 'f', d1: v(f).normalize(), a2: 'p', d2: v(p).normalize() }; return { w, q: rig._handFrameQuat('L', h, new Q()) }; };
function leftHand(L, a, b, k, lift = 0) {
  const w = a.w.clone().lerp(b.w, k), q = a.q.clone().slerp(b.q, k); w.y += lift * Math.sin(Math.PI * k);
  L.eff = 'wrist'; L.pos.copy(w); L.a1 = 'f'; L.a2 = 'p'; L.d1.set(1, 0, 0).applyQuaternion(q); L.d2.set(0, -1, 0).applyQuaternion(q);
}
// 进来那一刻身体和头的样子
const now = (c) => c.saved('now', () => { const s = c.rig.s; return { lean: s.lean.x.clone(), hip: s.hip.x.clone(), head: new V3(s.hp.x, s.hy.x, s.hr.x), gaze: c.rig.fix.p.clone() }; });
// 头改由动作自己摆（headFollow 为 0）和交还给「跟着眼睛走」时，弹簧里的数一起换算，头不会点一下
const takeHead = (c, from) => c.at(0, () => c.rig.s.head.snap(from.head));
function giveHead({ rig, P }) {
  const s = rig.s, a = rig._headAngles(s.gazeHead.x, 0.72);
  if (P.headFollow < 0.71) s.head.snap(new V3(s.hp.x - a.x, s.hy.x - a.y, s.hr.x - (a.r || 0)));
}
// 笔停在写到的地方：离纸四毫米多，不出写字声
function holdPen(c, up = 0) {
  const { P, W, perf } = c; perf.writeActive = false; perf.writePause = true;
  handPen(P.R, W.toWorld({ ...W.cur, h: 0.0045 + up })); P.R.hl = 0.028; P.shR.y += 0.14;
}
const writeLean = (P) => { P.lean.x += 0.16; };

export const tauntListen = {
  name: 'taunt_listen_for_you',
  zh: '侧耳听的嘲讽：停笔，左手拢到耳边替他听有没有人应，安静两秒，笑着摇头摊手说「没人理你呀」，低头接着写',
  group: 'story', layer: 'body', hands: 'both', pen: 'need',
  dur: () => 5.2,
  run(c) {
    const { P, rig, t } = c, T = TUNE, from = now(c);
    holdPen(c); takeHead(c, from);
    writeLean(P);
    rig._allowNearFaceFlex = true; rig._allowWideSeatedArm = t > 0.5 && t < 3.72;
    const up = c.w(0.50, 1.40, ease.smoother), off = c.w(3.02, 3.72, ease.smoother), back = c.w(4.30, 5.14, ease.smoother);
    const near = c.w(0.50, 1.24, ease.smoother), come = near * (1 - back), body = up * (1 - back), to = (a, b) => v(a).lerp(v(b), off); // to：从听的姿势换到摊手的姿势

    // ---- 身子和头
    const lean = P.lean.clone(), T0 = c.w(0, 0.8);
    P.lean.lerpVectors(from.lean, lean, T0).lerp(to(T.lean, [0.36, -0.05, 0.02]), come);
    P.hip.lerpVectors(from.hip, new V3(), T0).lerp(to(T.hip, [0, 0, 0.012]), come);
    P.hl.body = 0.13; P.hl.head = 0.07;
    // 头不跟着眼睛走，自己摆；最后交还给看本子
    const turn = c.w(1.95, 2.80, ease.sine); // 听了半天，眼睛慢慢转到镜头上，头只跟过来一点
    const H = from.head.clone().lerp(to([T.neck[0] + 0.03 * turn, T.neck[1] + 0.17 * turn, T.neck[2]], [-0.16, 0, 0.07]), near);
    // 摇头：很轻，两下，越摇越小
    H.y += 0.16 * Math.sin((t - 3.36) * TAU * 1.9) * bump(t, 3.36, 4.38) ** 0.7;
    P.head.copy(H).multiplyScalar(1 - back); P.headFollow = mix(0, P.headFollow, back);
    const st = c.env4(1.35, 1.6, 2.9, 3.05); P.still = 0.85 * st; P.noise = 1 - 0.85 * st;

    // ---- 眼睛：先瞟屏幕，听的时候看着别处，中间慢慢转到镜头上
    const cam = c.look('camera'), away = v(T.away), page = c.perf.penFix;
    const g = from.gaze.clone();
    if (t >= 0.10) g.copy(c.look('monitor'));
    if (t >= 0.80) g.copy(away);
    if (turn > 0) g.lerpVectors(away, cam, turn);
    if (t >= 4.36) g.copy(page);
    P.gaze.copy(g); P.fixate = 'lock'; P.blink = false; P.eyeSoft = t < 4.36 ? mix(0.17, 0.30, c.w(1.0, 1.4)) : 0; // 头还低着时眼睛抬不高，免得翻白眼
    c.at(0.76, () => rig.blinkNow()); c.at(4.36, () => rig.blinkNow());
    P.lid = 0.10;

    // ---- 左手：本子 → 耳边 → 朝外一摊 → 本子
    const L = P.L, desk = frame(rig, L), pole = L.pole.clone();
    const ear = aim(rig, null, T.earF, T.earP);
    ear.w = rig.headWorld(v(T.ear)); ear.q.premultiply(rig.nb('head').getWorldQuaternion(new Q())); // 耳边的手跟着头走
    const out = aim(rig, v(T.out), T.outF, T.outP);
    if (t < 3.02) leftHand(L, desk, ear, up, 0.02);
    else if (t < 4.30) leftHand(L, ear, out, off);
    else leftHand(L, out, desk, back, 0.01);
    L.pos.x += 0.05 * bump(t, 0.75, 1.40); // 从外侧绕到耳后，不从头发里穿过去
    L.straight = true; L.hl = 0.04;
    L.pole.copy(pole).lerp(to(T.earPole, T.outPole), body);
    L.grip = 'rest'; L.grip2 = 'ear_tile'; L.gmix = t < 3.02 ? up : 1 - off;
    const flat = off * (1 - c.w(4.75, 5.12)); L.fingers = [-0.42, -0.10, -0.18, -0.26, -0.34].map((x) => x * flat); // 摊手和收回来时拇指并着、四指舒开，不然像竖大拇指

    // ---- 脸
    const drop = 1 - c.w(4.36, 4.46), l = ease.sine(clamp((t - 2.86) / 0.34, 0, 1)) * drop, r = ease.sine(clamp((t - 3.10) / 0.40, 0, 1)) * drop;
    const f = {
      Momo_MTH_DetachedSmile_L: 0.78 * l, Momo_MTH_DetachedSmile_R: 0.46 * r,
      Momo_LOWERLID_Tight_L: 0.40 * l, Momo_LOWERLID_Tight_R: 0.34 * r, Fcl_EYE_Joy: 0.32 * r, Fcl_BRW_Joy: 0.35 * r,
      Fcl_BRW_Surprised: 0.30 * c.env4(0.12, 0.30, 2.8, 3.1),
    };
    for (const [a, b, m, w] of LINE) f[m] = Math.max(f[m] || 0, w * bump(t - SAY, a, b));
    face(rig, f);
    P.shL.x += 0.03 * bump(t, 2.95, 3.2); P.shR.x += 0.03 * bump(t, 2.95, 3.2); // 笑出来的那一口气

    c.emit(0, 'motionCue', { phase: 'taunt_listen_pen_stop' });
    c.emit(1.40, 'motionCue', { phase: 'taunt_listen_hush' });
    c.emit(SAY, 'motionCue', { phase: 'taunt_listen_say', line: '没人理你呀' });
    c.emit(4.36, 'motionCue', { phase: 'taunt_listen_resume' });
  },
  end(c) { if (c.completed) face(c.rig); else fadeFace(c.perf, c.rig); giveHead(c); c.rig._allowNearFaceFlex = false; },
};

export const heardIt = {
  name: 'heard_it',
  zh: '正写着，笔停住，头朝刚才听的那一侧偏一点点，嘴角动一下，接着写',
  group: 'story', layer: 'body', hands: 'R', pen: 'need',
  dur: () => 2.5,
  run(c) {
    const { P, rig, W, t } = c;
    const k = c.env4(0.18, 0.62, 1.42, 2.05, ease.smoother, ease.smoother);
    if (t < 1.95) holdPen(c); else { c.perf.writeActive = true; handPen(P.R, W.toWorld(W.cur)); P.R.hl = 0.028; P.shR.y += 0.14; }
    writeLean(P);
    P.gaze.copy(c.perf.penFix).lerp(new V3(0.16, 1.12, 0.72), 0.32 * k); P.hl.head = 0.1; // 眼睛离开了字，没有看哪里
    P.head.z -= 0.15 * k; P.head.y += 0.04 * k; P.head.x -= 0.07 * k;
    P.still = 0.7 * k; P.noise = 1 - 0.7 * k; if (k > 0.05) P.blink = false;
    const m = c.env4(0.78, 1.02, 1.22, 1.55);
    face(rig, { Momo_MTH_DetachedSmile_L: 0.60 * m, Momo_LOWERLID_Tight_L: 0.3 * m });
    c.emit(0, 'motionCue', { phase: 'heard_it_pen_stop' });
    c.emit(1.95, 'motionCue', { phase: 'heard_it_resume' });
  },
  end(c) { if (c.completed) face(c.rig); else fadeFace(c.perf, c.rig); },
};

export const TAUNT_LISTEN_CLIPS = [tauntListen, heardIt];
