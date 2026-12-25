// 直播间里做凑企鹅：放笔，两手撑住桌沿站起来，一摇一摆挪到椅子旁边的空地上，做完挪回来坐下，手回到桌上。
// 从坐着写字进入，占两只手和全身，做完还是坐着。中途不能打断；被切掉时 end() 直接放回椅子上。
// 椅子、台灯、摆着的书画在房间图里：她走到椅子后面那段要靠宿主挡住（env.behindFurniture，舞台上的 figs.occ）。
import * as THREE from 'three';
import { Body } from '../dance/body.js';
import { vrmBone } from '../dance/dancer.js';
import { blend, both, faceTo, footing, Gait, hipsAt, PENG, place, ramp, smooth, wing } from './stance.js';
import { carryHair, lookUp, PENGUINS, tame, wear } from './index.js';

const V = THREE.Vector3, Q = THREE.Quaternion;
// 直播间的桌面按一米画，她站直了照这个高度抬起来，看着才是从椅子上站起来的
const FLOOR = 0.13;
const SEAT = { x: 0, z: -0.13, yaw: 0 }, AISLE = { x: -0.42, z: -0.2, yaw: 0.1 }, SPOT = { x: -0.62, z: -0.74, yaw: 0.26 };
const BEAT = 0.15, PUT = 0.32, RISE = 0.36, LIFT = 0.3;
const LEGS = ['hips', ...['left', 'right'].flatMap((s) => ['UpperLeg', 'LowerLeg', 'Foot', 'Toes'].map((b) => s + b))];
const mix = (a, b, k) => a + (b - a) * k;

// 沿着几个落点走过去：[落点, 几步]
function walk(points) {
  const g = new Gait(points[0][0], BEAT, 'L');
  for (let i = 1; i < points.length; i++) { const a = points[i - 1][0], [b, n] = points[i]; for (let k = 1; k <= n; k++) g.step({ x: mix(a.x, b.x, k / n), z: mix(a.z, b.z, k / n), yaw: mix(a.yaw, b.yaw, k / n) }); }
  g.step(points.at(-1)[0]);
  return g;
}

export function liveClip(name, id, { spot = SPOT, open } = {}) {
  const a = PENGUINS[id];
  return {
    name, zh: `${a.zh}：放笔起身，在椅子旁边的空地上做，做完坐回来`, group: 'story', layer: 'body', hands: 'both', pen: 'free',
    interruptible: false,
    dur: () => PUT + RISE + LIFT + 12 * BEAT + (a.dur || 5.6) + 1.5,       // 留了富余，坐回来那一刻自己结束
    init(c) {
      const { rig, perf } = c, s = c.inst.params;
      s.legs = LEGS.map((n) => [n, rig.nb(n).quaternion.clone()]);
      if (!rig.penguinBody) {                       // 量骨长要站直了量，量完放回去
        const all = Object.values(rig.vrm.humanoid.normalizedHumanBones).map((b) => [b.node, b.node.quaternion.clone()]), hip = rig.nb('hips').position.clone();
        for (const [n] of all) n.quaternion.identity();
        rig.nb('hips').position.copy(rig.hipRest); rig.root.updateMatrixWorld(true);
        rig.penguinBody = new Body((b) => rig.nb(vrmBone(b)).getWorldPosition(new V()), (bones, hips) => { rig.penguinBody.out = [bones, hips.clone()]; });
        for (const [n, q] of all) n.quaternion.copy(q);
        rig.nb('hips').position.copy(hip); rig.root.updateMatrixWorld(true);
      }
      s.body = rig.penguinBody; s.body.from = null;
      s.run = a.open ? a.open(s.body, open) : a;
      s.go = walk([[SEAT, 0], [AISLE, 2], [spot, 3]]);
      s.t1 = PUT + RISE + LIFT; s.t2 = s.t1 + s.go.steps * BEAT;      // 开始走、开始做
      s.hook = rig.poseHook; s.wear = {}; s.last = 0;
      rig.poseHook = (dt, pose) => frame(c, s, dt, pose);
      s.cue = (n) => perf.emit('motionCue', { phase: n, id });
    },
    run(c) {
      const { P, rig, cfg, t } = c, s = c.inst.params, top = cfg.desk.top, edge = cfg.desk.front - cfg.desk.depth;
      c.perf.writePause = true; c.perf.writeActive = false; P.penHeld = 0;
      // 椅子上的那份姿势：手按在桌沿上。站起来以后身子由 frame() 摆，坐回来再接上
      for (const [side, k] of [['L', 1], ['R', -1]]) {
        const h = P[side];
        h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p'; h.pos.set(0.2 * k, top + 0.032, edge + 0.04); h.d1.set(0, -0.08, 1).normalize(); h.d2.set(0, -1, 0);
        h.pole.set(0.5 * k, -0.5, -0.7); h.grip = 'flat'; h.fingers = null; h.hl = 0.05;
      }
      P.lean.set(0.3, 0, 0); P.hl.body = 0.1;
      P.gaze.copy(c.look('camera')); P.headFollow = 0.8; P.expr.happy = 0;
      if (s.eyes === 2) { P.blink = false; P.fixate = 'lock'; }
      const back = s.t4 || Infinity;                 // 又站在椅子跟前的那一刻
      c.env.setChairOffset?.(0, 0, -0.36 * smooth(ramp(t, PUT, PUT + RISE)) * (1 - smooth(ramp(t, back, back + 0.4))), 0);
      c.emit(PUT, 'chair', { kind: 'stand' });
      if (t > back) c.emit(back, 'chair', { kind: 'sit' });
      if (s.hands) for (const side of ['L', 'R']) P[side].grip = s.hands[side];
      if (s.over) c.inst.done = true;
    },
    end(c) {
      const { rig } = c, s = c.inst.params;
      rig.poseHook = s.hook;
      for (const [n, q] of s.legs) rig.nb(n).quaternion.copy(q);
      wear(rig, s.wear, {}); lookUp(rig, {});
      c.env.setChairOffset?.(0, 0, 0, 0); c.env.behindFurniture?.(false);
      if (!c.completed) rig.resetPhysics?.();
    },
  };

  function frame(c, s, dt, pose) {
    const { rig, cfg } = c, t = c.t, body = s.body, top = cfg.desk.top, edge = cfg.desk.front - cfg.desk.depth;
    if (t < PUT) return;
    const eye = c.look('camera').clone(); eye.y -= FLOOR;
    // 手按着桌沿站直；手离开、回到桌沿都先从桌子后面抬过桌面，不从桌板里穿
    const over = { f: 'g', p: [0.27, top + 0.13 - FLOOR, edge - 0.06], e: [0.8, -0.4, -0.6], d: [0.1, 0.25, 1], n: [0, -1, 0.25], g: 'flat' };
    const held = { f: 'g', p: [0.2, top + 0.032 - FLOOR, edge + 0.04], e: [0.8, -0.4, -0.6], d: [0, -0.08, 1], n: [0, -1, 0], g: 'flat' };
    const at = (o, h) => ({ ...PENG, L: footing(), R: footing(), legs: [], ...o, hands: [[both(h), 1]] });
    const stand = (o, h) => hipsAt(body, place(at(o, h), SEAT), SEAT.x, SEAT.z);
    const lean = stand({ y: -0.12, hp: 0.42, cp: 0.62, np: 0.12 }, held), tall = stand({ hp: 0.05, cp: 0.12, np: 0.05 }, held), up = stand({ hp: 0.03, cp: 0.08, np: 0.03 }, over), free = stand({}, wing);
    const chain = (k) => (k < 0 ? lean : k < 1 ? blend([[lean, 1 - smooth(k)], [tall, smooth(k)]]) : k < 1.4 ? blend([[tall, 1 - smooth((k - 1) / 0.4)], [up, smooth((k - 1) / 0.4)]]) : k < 2 ? blend([[up, 1 - smooth((k - 1.4) / 0.6)], [free, smooth((k - 1.4) / 0.6)]]) : free);
    const step = (g, u) => { const { p, at: b } = g.sample(u); p.legs = []; p.hands = [[both(wing), 1]]; hipsAt(body, p, b.x, b.z); return faceTo(p, { x: b.x, y: 1.45, z: b.z }, eye, { roll: p.nr, k: 0.8 }); };
    let p, k = 1, face = {};
    const on = (n) => { s[n] || (s[n] = true, s.cue(n)); };
    if (t < s.t1) { const u = t - PUT; k = smooth(u / 0.26); p = chain((u - 0.14) / (RISE - 0.14)); if (u > RISE) p = chain(1 + (u - RISE) / LIFT); }
    else if (t < s.t2) { p = step(s.go, t - s.t1); if (t > s.t1 + 2 * BEAT) { on('stage'); c.env.behindFurniture?.(true); } }
    else if (!s.t3) {
      const u = t - s.t2, run = s.run, home = a.open ? null : spot;
      // 动作自己的坐标：站在 spot、朝着镜头
      const near = home ? eye.clone().sub(new V(home.x, 0, home.z)).applyAxisAngle(new V(0, 1, 0), -home.yaw) : eye;
      p = run.sample(u, near); face = run.face(u); if (home) p = place(p, home);
      for (const [n, when] of Object.entries(run.cues || {})) if (when > s.last && when <= u) s.cue(n);
      s.last = u;
      if (u >= run.dur) { s.t3 = t; s.back = walk(a.open ? [[SEAT, 0]] : [[spot, 0], [AISLE, 3], [SEAT, 2]]); s.t4 = t + (a.open ? 0 : s.back.steps * BEAT); }
    } else if (t < s.t4) { p = step(s.back, t - s.t3); if (t > s.t4 - 3 * BEAT) c.env.behindFurniture?.(false); }
    else {
      c.env.behindFurniture?.(false);
      const u = t - s.t4; p = chain(u < LIFT ? 2 - u / LIFT : 1 - (u - LIFT) / 0.3); k = 1 - smooth(ramp(u, LIFT + 0.16, LIFT + 0.5)); if (u >= LIFT + 0.5) s.over = true;
    }
    s.eyes = p.eyes >= 1.5 ? 2 : 1; s.p = p;
    // 椅子上的姿势和站着的姿势按 k 合
    for (const [n, q] of s.legs) rig.nb(n).quaternion.copy(q);
    const hips = rig.nb('hips'), seat = hips.position.clone();
    const g = body.pose(p), [bones, at2] = body.out; at2.y += FLOOR; tame(bones, s, dt);
    s.hands = Object.fromEntries(['L', 'R'].map((side) => [side, k < 0.5 ? 'flat' : Object.entries(g.hands[side].grips).sort((x, y) => y[1] - x[1])[0][0]]));
    s.hips = carryHair(rig, seat.lerp(at2, k), s.hips);
    hips.position.copy(seat);
    for (const b in bones) rig.nb(vrmBone(b))?.quaternion.slerp(bones[b], k);
    wear(rig, s.wear, face); lookUp(rig, face);
    const em = rig.vrm.expressionManager;
    rig.setMorph('Fcl_MTH_Joy', Math.max(0, p.mouth) * k); rig.setMorph('Fcl_MTH_Fun', Math.max(0, p.smile) * (1 - p.mouth) * k);
    if (p.lid > 0.01) for (const e of ['blinkLeft', 'blinkRight']) em.setValue(e, Math.max(em.getValue(e) || 0, Math.min(0.94, p.lid)));
    rig.root.updateMatrixWorld(true);
    rig._updateEyes(pose, dt);
  }
}
