// 凑企鹅飞踢。一摇一摆小跑过来，一蹬腾空，身子横斜，脚底朝着镜头，胳膊甩在身后，空中停住将近半秒，
// 两腿一蹬，脚底正好踹在镜头上；落地屈膝卸力，弹起来，脸停在镜头跟前，面无表情看着人，再倒退着一摇一摆回去。
// 她每一帧都朝着镜头此刻的位置去：跑的时候每迈一步重新对一次，腾空以后一直对到踹中为止，所以一定踹得着。
// 跑几步起跑那一刻就定了，后面每一下在第几秒都在 cues 里：contact 是脚碰到镜头的那一帧。
import * as THREE from 'three';
import { blend, both, clamp, faceTo, footing, Gait, hipsAt, OUT, PENG, plank, ramp, smooth, WIDE, wing } from './stance.js';

const V = THREE.Vector3;
const { sin, cos, exp, max, min, PI, hypot, atan2, ceil } = Math;
const READY = 0.3, BEAT = 0.13, STRIDE = 0.36, SQUAT = 0.13, HANG = 0.44, KICK = 0.09, HOLD = 0.05, LOW = 0.14, POP = 0.12, STARE = 1.4;
const LAUNCH = 1.75, HOVER = 1.32;            // 离镜头多远起跳、停在多远的空中
const SIDEWAYS = 0.85;                       // 空中胯侧过去多少，脚底还是正对镜头
const out = (u) => 1 - (1 - u) * (1 - u), into = (u) => u * u;
const flap = { f: 'c', p: [0.6, -0.74, -0.3], e: [0.2, -0.3, -1], d: [0.85, -0.4, -0.2], n: [-0.42, -0.9, 0], g: 'flat' };
const thrown = { f: 'c', p: [0.76, 0.2, -0.56], e: [0.2, -1, -0.4], d: [0.8, 0.3, -0.5], n: [0, -1, 0.2], g: 'splay' };
const swept = { f: 'c', p: [0.7, -0.3, -0.6], e: [0.2, -0.6, -0.8], d: [0.75, -0.3, -0.6], n: [0, -1, 0.2], g: 'splay' };
const full = (o, hands) => ({ ...PENG, L: footing(), R: footing(), legs: [], ...o, hands: [[both(hands), 1]] });

// home 她从哪儿起步（脸朝 +z）；land 落在哪儿，不给就落在镜头跟前；back 做完退回哪儿；behind 她身后还有多少空地；launch 离镜头多远起跳；
// over 要越过桌子（直播间）：先往上拔再往前去，up 再抬高一点；lean 最后往镜头探多少
export default {
  code: 'P01', id: 'penguin_flying_kick', zh: '凑企鹅飞踢',
  open(body, { home = { x: 0, z: 0, yaw: 0 }, land = null, back = home, behind = 0.45, steps = 0, lean = 0, launch = LAUNCH, up = 0, over = false } = {}) {
    const REST = body.at.hips, RISE = over ? 0.27 : 0.2, FALL = over ? 0.5 : 0.32, aim = new V();
    const run = new Gait(home, BEAT), toward = (p, e) => atan2(e.x - p.x, e.z - p.z);
    let n = 0, cues = null, from = null, spot = null, home2 = null, dir = new V(), yaw = 0, last = null;
    function start(eye) {
      const far = hypot(eye.x - home.x, eye.z - home.z);
      n = steps || clamp(ceil((far - launch) / STRIDE), 4, 12);
      const jump = READY + (n + 1) * BEAT + SQUAT, contact = jump + RISE + HANG + KICK, landed = contact + HOLD + FALL, stare = landed + LOW + POP;
      cues = { run: READY, jump, hang: jump + RISE, thrust: jump + RISE + HANG, contact, land: landed, stare, leave: stare + STARE };
      return cues;
    }
    // 第 i 步开始迈的时候，看镜头这会儿在哪儿，定下这一脚落在哪
    function plan(i, eye) {
      while (run.steps < min(i + 1, n + 1)) {
        const at = run.feet.at(-1), left = n - run.steps, d = hypot(eye.x - at.cx, eye.z - at.cz), a = toward({ x: at.cx, z: at.cz }, eye);
        const s = left > 0 ? clamp((d - launch) / left, 0, 0.45) : 0;
        run.step({ x: at.cx + s * sin(a), z: at.cz + s * cos(a), yaw: a });
      }
    }
    const jointOf = (g, side) => body.off('upperLeg' + side, 'hips').applyQuaternion(g.hipsQ).add(g.hips);
    // 整个人放到空中：胯在 at，两只脚踝在 feet（她自己的坐标），脚底朝前
    function fly(p, at, feet) {
      p.L = { ...footing(), air: 1 }; p.R = { ...footing(), air: 1 };
      p.turn = yaw; p.y = at.y - REST.y; hipsAt(body, p, at.x, at.z);
      const g = body.goal({ ...p, legs: [] }), leg = {};
      for (const [side, s] of [['L', 1], ['R', -1]]) {
        const v = feet[side].at.clone().sub(jointOf(g, side)).applyAxisAngle(new V(0, 1, 0), -g.face);
        leg['leg' + side] = { p: [v.x * s, v.y, v.z], a: feet[side].a, yaw: feet[side].yaw };
      }
      p.legs = [[leg, 1]];
      return p;
    }
    const headAt = (p) => { const g = body.goal({ ...p, legs: [] }), o = {}; body.trunk(g, o); return body.chain(g, o).head[0].add(new V(0, 0.06, 0)); };
    const world = (o, x, y, z) => new V(o.x + x * cos(yaw) + z * sin(yaw), y, o.z - x * sin(yaw) + z * cos(yaw));   // 往她左、往上、往前

    function sample(t, eye) {
      if (!cues) start(eye);
      const c = cues;
      if (t < c.jump - SQUAT) {                       // 站住看人一眼，撒腿就跑
        const r = t - READY;
        if (r > 0) plan(Math.floor(r / BEAT), eye);
        const { p, at } = run.sample(max(0, r), { roll: 0.2, lift: 0.07 });
        const k = smooth(ramp(t, 0.12, READY)), beat = r > 0 ? sin(PI * r / BEAT) ** 2 : 0;
        p.hands = [[both(wing), 1 - k], [both({ ...flap, p: [flap.p[0] + 0.07 * beat, flap.p[1], flap.p[2]] }), k]]; p.legs = [];
        p.z = 0; p.hp = 0.06 * k; p.cp += 0.1 * k; p.np += -0.02 * k;
        hipsAt(body, p, at.x, at.z);
        last = { p, at }; from = null;
        return p;
      }
      if (t < c.contact) aim.copy(eye);               // 踹中以前一直追着镜头
      if (!from) { plan(n + 1, eye); const e = run.sample(1e3); from = e; yaw = e.at.yaw; }
      if (t < c.contact) { const a = toward(from.at, aim), d = atan2(sin(a - yaw), cos(a - yaw)); yaw += t > c.jump ? d : d * 0.3; }
      dir.set(sin(yaw), 0, cos(yaw));
      const far = hypot(aim.x - from.at.x, aim.z - from.at.z), u0 = ramp(t, c.jump - SQUAT, c.jump);
      const base = { ...from.p, legs: [], turn: from.at.yaw };
      const crouch = hipsAt(body, full({ L: base.L, R: base.R, turn: from.at.yaw, y: -0.34, hp: 0.5, cp: 0.72, np: 0.05, kneeL: -0.4, kneeR: -0.4 }, swept), from.at.x - 0.06 * dir.x, from.at.z - 0.06 * dir.z);
      if (t < c.jump) {
        const w = smooth(u0);
        return blend([[{ ...hipsAt(body, full({ L: base.L, R: base.R, turn: from.at.yaw, hp: 0.06, cp: 0.06, y: -0.02 }, flap), from.at.x, from.at.z) }, 1 - w], [crouch, w]]);
      }
      const hover = min(HOVER, far + behind), ground = { x: from.at.x - 0.06 * dir.x, y: REST.y - 0.34, z: from.at.z - 0.06 * dir.z };
      const H = new V(aim.x - dir.x * hover, aim.y - 0.2 + up, aim.z - dir.z * hover);
      const legLen = (body.leg[0] + body.leg[1]) * 0.97;
      // 空中：身子往后、往她左边横倒；侧着胯，两腿并着，脚底一上一下冲着镜头
      const air = (tilt) => full({ ...plank(0.62 * tilt, -0.62 * tilt), hy: SIDEWAYS * tilt, cy: 0.6 * tilt, hp: -0.06, cp: 0.02, kneeL: 0, kneeR: 0, upL: 0.05, upR: 0.05, fwL: -0.25, fwR: -0.25, eyes: 2 }, thrown);
      const soles = (r, l, flat) => ({ R: { at: r, a: -1.42 - 0.15 * flat, yaw: SIDEWAYS }, L: { at: l, a: -1.36 - 0.21 * flat, yaw: -SIDEWAYS } });    // 贴上镜头那一下两只脚底一样平
      // 踹出去：两只脚底并排贴上镜头，正好一左一右。腿骨带一点内收，落点往外让三厘米。
      // 直播间的镜头窄，一只脚底就盖得满，让它正对着镜头
      const hit = new V().copy(aim).addScaledVector(dir, over ? -0.158 : -0.187), hitR = world(hit, over ? -0.046 : -0.02, aim.y - 0.07, 0), hitL = world(hit, over ? 0.048 : 0.068, aim.y - 0.07, 0);
      const C = new V(hit.x, hitR.y - 0.03, hit.z).addScaledVector(dir, -legLen * 0.97).add(world({ x: 0, z: 0 }, 0.1, 0, 0));
      const eyeline = (p, k = 1, roll = -0.35) => faceTo(p, headAt(p), aim, { roll, k });
      if (t < c.contact + HOLD) {
        const u = ramp(t, c.jump, c.hang), v = ramp(t, c.hang, c.thrust), w = into(ramp(t, c.thrust, c.contact));
        const go = over ? smooth(ramp(u, 0.3, 1)) : out(u), at = new V(ground.x + (H.x - ground.x) * go, ground.y + (H.y - ground.y) * out(u), ground.z + (H.z - ground.z) * go);
        at.y += 0.02 * sin(PI * v) - 0.02 * v; at.addScaledVector(dir, 0.05 * v - 0.05 * smooth(ramp(t, c.thrust - 0.08, c.thrust)) * (1 - w));   // 停在空中，踹之前往回收一点
        at.lerp(C, w);
        // 脚先蹬地，胯起来以后才离地，收到身前
        const tilt = smooth(u * 1.15), off = smooth(ramp(u, 0.12, 1)), toe = (side, s) => new V(base[side].x * s, body.at['foot' + side].y, base[side].z);
        const R = toe('R', -1).lerp(world(at, -0.12, at.y - 0.1, 0.52), off).lerp(hitR, w), L = toe('L', 1).lerp(world(at, -0.02, at.y - 0.32, 0.46), off).lerp(hitL, w);
        if (over && w === 0) for (const [f, side, s] of [[R, 'R', -1], [L, 'L', 1]]) {      // 越过桌子：膝盖提到胸前，脚收在胯底下过桌沿，再往前伸
          const lifted = smooth(ramp(u, 0.08, 0.62)), out2 = smooth(ramp(u, 0.45, 1)), z = side === 'R' ? world(at, -0.12, at.y - 0.1, 0.52) : world(at, -0.02, at.y - 0.32, 0.46);
          const under = world(at, s * 0.06, max(1.14, at.y - 0.3), 0.2);
          f.copy(toe(side, s)).lerp(under, lifted).lerp(z, out2);
        }
        const feet = soles(R, L, w), g = smooth(u * 1.6);
        for (const side of ['L', 'R']) { feet[side].a = feet[side].a * smooth(ramp(off, 0.3, 1)) + 0.7 * sin(PI * min(1, off * 1.4)) * (off < 0.71 ? 1 : 0); feet[side].yaw = feet[side].yaw * tilt + OUT * (1 - tilt); }
        const p = fly(g < 1 ? blend([[crouch, 1 - g], [air(tilt), g]]) : air(tilt), at, feet);
        return eyeline(p, tilt);
      }
      // 踹完落地
      const G = land || { x: aim.x - dir.x * 0.68, z: aim.z - dir.z * 0.68, yaw };
      const s = { L: { ...footing() }, R: { ...footing() } };
      for (const [side, k] of [['L', 1], ['R', -1]]) { s[side].x = (G.x + k * WIDE * 1.25 * cos(G.yaw)) * k; s[side].z = G.z - k * WIDE * 1.25 * sin(G.yaw); s[side].yaw = OUT + G.yaw * k; }
      const stand = (o, hands, fore = 0, side = 0) => hipsAt(body, full({ ...s, turn: G.yaw, ...o }, hands), G.x + fore * sin(G.yaw) + side * cos(G.yaw), G.z + fore * cos(G.yaw) - side * sin(G.yaw));
      const squat = stand({ y: -0.46, hy: -0.35, cy: -0.3, hp: 0.62, cp: 0.8, cr: -0.12, heelL: 0.3, heelR: 0.3, kneeL: -0.35, kneeR: -0.35, eyes: 2 }, over ? flap : swept, -0.12);
      eyeline(squat, 1, -0.4);
      if (t < c.land) {
        const u = ramp(t, c.contact + HOLD, c.land), k = smooth(u), low = new V(G.x, REST.y - 0.46, G.z);
        const at = C.clone().lerp(low, over ? smooth(u / 0.6) : out(u)); at.y = C.y + (over ? 0.16 * sin(PI * min(1, u / 0.7)) + (low.y - C.y) * ramp(u, 0.48, 1) ** 2 : 0.04 * sin(PI * min(1, u * 1.6)) + (low.y - C.y) * u * u);
        // 越过桌子：小腿先收到身子底下，人到了桌子后面再伸直往下落，膝盖不从桌面里穿过去
        const under = over ? smooth(ramp(u, 0.1, 0.45)) : 0, down = over ? smooth(ramp(u, 0.42, 0.66)) : 0;
        const tuck = (x, y, z) => world(at, x, at.y + y - 0.3 * down, z - 0.42 * under), w = smooth(ramp(u, 0, 0.45));
        const feet = soles(hitR.clone().lerp(tuck(-0.1, -0.42, 0.36), w), hitL.clone().lerp(tuck(0.1, -0.42, 0.34), w), 1 - w), flat = smooth(ramp(u, over ? 0.6 : 0.35, 0.95));
        feet.R.a *= 1 - flat; feet.L.a *= 1 - flat;
        const p = fly(air(1 - k * 0.7), at, feet); eyeline(p);
        const fall = smooth(ramp(u, over ? 0.76 : 0.45, 1)), q = blend([[p, 1 - fall], [squat, fall]]);
        // 胯照抛物线落，脚只在最后伸下去踩住
        q.L = s.L; q.R = s.R; q.L = { ...s.L, air: 1 - fall }; q.R = { ...s.R, air: 1 - fall }; q.turn = p.turn + (G.yaw - p.turn) * fall;
        q.y = at.y - REST.y; hipsAt(body, q, at.x, at.z);
        return q;
      }
      // 弹起来，脸停在镜头跟前
      const face = stand({ y: over ? -0.02 : 0.08, hp: 0.06 + lean * 0.75, cp: 0.16 + lean, heelL: over ? 0 : 0.8, heelR: over ? 0 : 0.8, eyes: 2 }, wing, over ? -0.02 : 0.02);
      eyeline(face, 1, 0);
      if (t < c.leave) {
        const u = t - c.land, sink = u < LOW ? -0.05 * sin(PI * min(1, u / LOW)) : 0, k = u < LOW ? 0 : 1 - (1 - ramp(u, LOW, LOW + POP)) ** 2 * cos(2 * ramp(u, LOW, LOW + POP));
        const p = blend([[squat, 1 - k], [face, k]]); p.y += sink;
        p.L = s.L; p.R = s.R;
        return p;
      }
      // 盯着人，倒退着一摇一摆回去
      if (!home2) {
        home2 = new Gait(G, 0.17);
        for (const f of home2.feet) { f.x += f.s * WIDE * 0.25 * cos(G.yaw); f.z -= f.s * WIDE * 0.25 * sin(G.yaw); }     // 从落地时站的宽度起步
        const d = hypot(back.x - G.x, back.z - G.z), m = max(2, ceil(d / 0.3));
        for (let i = 1; i <= m; i++) { const k = i / m; home2.step({ x: G.x + (back.x - G.x) * k, z: G.z + (back.z - G.z) * k, yaw: G.yaw + (back.yaw - G.yaw) * smooth(k) }); }
        home2.step(back);
        c.done = c.leave + home2.steps * 0.17 + 0.3;
      }
      const r = t - c.leave, { p, at } = home2.sample(r), k = smooth(r / 0.3);
      p.hands = [[both(wing), 1]]; p.legs = []; p.eyes = 2; hipsAt(body, p, at.x, at.z);
      const end = smooth(ramp(t, c.done - 0.3, c.done));
      eyeline(p, 1 - end, 0);
      const q = k < 1 ? blend([[face, 1 - k], [p, k]]) : p; q.L = p.L; q.R = p.R; if (k < 1) q.turn = G.yaw;
      return q;
    }
    return { sample, face: () => ({}), get cues() { return cues; }, get dur() { return cues?.done ?? Infinity; } };
  },
};
