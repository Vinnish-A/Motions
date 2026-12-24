// 把舞谱给的目标解成骨骼：脚踩在哪就钉在哪，胯压在脚上，胸、头叠在胯上，手从肩膀伸出去。
// 坐标用她自己的：x 往她左边，y 往上，z 往前，地面是 0，单位米。
import * as THREE from 'three';
import { smooth } from './score.js';

const V = THREE.Vector3, Q = THREE.Quaternion, M = THREE.Matrix4, E = THREE.Euler;
const { max, min, abs, sin, cos, sqrt, acos, atan2, exp } = Math;
const clamp = (x, a = 0, b = 1) => max(a, min(b, x));
const euler = (p, y, r) => new Q().setFromEuler(new E(p, y, r, 'YXZ'));
const part = (q, k) => new Q().slerp(q, k);
const SIDES = [['L', 1], ['R', -1]];
const BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', ...['L', 'R'].flatMap((s) => ['shoulder', 'upperArm', 'lowerArm', 'hand', 'upperLeg', 'lowerLeg', 'foot', 'toes'].map((b) => b + s))];
const SWING = 1.05, SIDE = 0.35, TWIST = 1.15;   // 手腕能弯、能侧、能拧多少（弧度）
const PRESS = 1.55;                              // 手掌撑地时手腕最多往后折多少

function basis(x, y, z) { return new Q().setFromRotationMatrix(new M().makeBasis(x, y, z)); }
function perp(v, dir, fallback) {
  const n = v.clone().addScaledVector(dir, -v.dot(dir));
  if (n.lengthSq() < 1e-5) n.copy(fallback).addScaledVector(dir, -fallback.dot(dir));
  return n.normalize();
}
// 从 a 转到 b；两头快要正相反时从 via 那边绕过去，不从中间翻
function arc(a, b, k, via) {
  const la = a.length(), lb = b.length(), away = la > 1e-4 && lb > 1e-4 ? smooth(-a.dot(b) / (la * lb)) : 0;
  return a.clone().multiplyScalar(1 - k).addScaledVector(b, k).addScaledVector(via, away * 2 * k * (1 - k) * min(la, lb));
}
function twistOf(q, axis) {             // 绕 axis 拧了多少（弧度）
  const s = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  return 2 * atan2(q.w < 0 ? -s : s, abs(q.w));
}

export class Body {
  // rest(name) 给骨头静止时的位置；write(bones, hipsPos) 把结果写到她身上
  constructor(rest, write) {
    this.write = write;
    this.at = Object.fromEntries(BONES.map((b) => [b, rest(b)]));
    const d = (a, b) => this.at[a].distanceTo(this.at[b]);
    this.arm = [d('upperArmL', 'lowerArmL'), d('lowerArmL', 'handL')];
    this.leg = [d('upperLegL', 'lowerLegL'), d('lowerLegL', 'footL')];
    this.shown = null; this.from = null;
  }
  // 从现在这个姿势接到下一支舞；接的进度由 pose 的 mix 给。返回她这会儿有几成挂在手上（地板动作）
  carry() { this.from = this.shown; return this.shown.prop; }
  off(b, parent) { return this.at[b].clone().sub(this.at[parent]); }

  // ---------- 目标：胯、胸、头、脚、手腕 ----------
  goal(p) {
    const g = { feet: {}, hands: {}, shoulders: {}, grip: {} };
    for (const [side, s] of SIDES) {
      const f = p[side], yaw = f.yaw * s, heel = p['heel' + side] + f.pitch;
      const flat = euler(0, yaw, 0), foot = this.at['foot' + side], toes = this.at['toes' + side];
      const root = new V(f.x * s, f.y, f.z);         // 脚踝正下方
      const ankle = new V(0, foot.y, 0), ball = new V(0, toes.y, toes.z - foot.z), back = new V(0, 0, -0.045);
      const tilt = euler(heel, 0, 0), pivot = heel > 0 ? ball : back;   // 抬脚跟绕前掌转，抬脚尖绕脚跟转
      const pos = ankle.sub(pivot).applyQuaternion(tilt).add(pivot).applyQuaternion(flat).add(root);
      g.feet[side] = { pos, quat: flat.clone().multiply(tilt), toe: max(0, heel) * (1 - f.air), ground: 1 - f.air, yaw };
    }
    const L = p.L, R = p.R, k = clamp((1 + p.w) / 2, -0.15, 1.15), turn = p.turn;
    const lean = new V(p.x, 0, p.z).applyQuaternion(euler(0, turn, 0));
    g.hips = new V(-R.x + (L.x + R.x) * k + lean.x, this.at.hips.y + p.y, R.z + (L.z - R.z) * k + this.at.hips.z + lean.z);
    g.hipsQ = euler(p.hp, turn + p.hy, p.hr);
    g.chestQ = euler(p.cp, turn + p.cy, p.cr);
    g.headQ = euler(p.np, turn + p.ny, p.nr);
    g.turn = turn; g.face = turn + p.hy;
    // 整个身子倒过去：bx 往她左边，bz 往前，弧度；头只跟一半
    if (p.bx || p.bz) {
      const a = sqrt(p.bx * p.bx + p.bz * p.bz), T = new Q().setFromAxisAngle(new V(p.bz / a, 0, -p.bx / a).applyQuaternion(euler(0, turn, 0)), a);
      g.hipsQ.premultiply(T); g.chestQ.premultiply(T); g.headQ.premultiply(part(T, 0.5));
    }
    g.prop = p.prop; g.on = p.on;
    for (const [side, s] of SIDES) g.shoulders[side] = [p['up' + side], p['fw' + side]];
    g.knee = { L: p.kneeL, R: p.kneeR };
    g.handKeys = p.hands;
    g.slide = p.slide || 0;        // 肩膀不动，头平着往旁边错（弧度，正数往她右边）
    // 悬空的脚：从胯关节量出去的目标，按权重合；f 是 'b' 就跟着骨盆转，不然只跟着朝向
    g.lift = {};
    for (const [side, s] of SIDES) {
      let k = 0; const v = new V(); let a = 0, yaw = 0, free = 0, toe = 0;
      for (const [pose, w] of p.legs || []) { const h = pose['leg' + side]; if (h) { k += w; v.addScaledVector(new V(h.p[0] * s, h.p[1], h.p[2]).applyQuaternion(h.f === 'b' ? g.hipsQ : euler(0, g.face, 0)), w); a += (h.a || 0) * w; yaw += (h.yaw || 0) * w; if (h.toe != null) { free += w; toe += h.toe * w; } } }
      if (k < 1e-4) continue;              // 踩回去以后就不再管
      g.lift[side] = { k, v, a, yaw, free, toe }; g.feet[side].ground *= 1 - clamp(k);
    }
    g.own = {};                    // 膝盖有多跟着骨盆走
    for (const [side] of SIDES) g.own[side] = max(g.lift[side]?.k || 0, g.prop || 0);
    return g;
  }

  // ---------- 躯干 ----------
  trunk(g, out) {
    const rel = g.hipsQ.clone().invert().multiply(g.chestQ);
    out.hips = g.hipsQ.clone();
    out.spine = part(rel, 0.3); out.chest = part(rel, 0.35); out.upperChest = part(rel, 0.35);
    // 头最多转离胸口七十来度
    const h = new E().setFromQuaternion(g.chestQ.clone().invert().multiply(g.headQ), 'YXZ');
    const head = euler(clamp(h.x, -0.7, 0.75), clamp(h.y, -1.25, 1.25), clamp(h.z, -0.6, 0.6));
    out.neck = part(head, 0.42); out.head = part(head, 0.58);
    if (g.slide) { out.neck.premultiply(euler(0, 0, g.slide)); out.head.multiply(euler(0, 0, -g.slide)); }
  }
  chain(g, out) {                      // 躯干各节在空间里的位置和朝向
    const w = { hips: [g.hips.clone(), g.hipsQ.clone()] };
    const add = (b, parent) => { const [p, q] = w[parent]; w[b] = [this.off(b, parent).applyQuaternion(q).add(p), q.clone().multiply(out[b])]; };
    add('spine', 'hips'); add('chest', 'spine'); add('upperChest', 'chest'); add('neck', 'upperChest'); add('head', 'neck');
    return w;
  }

  // ---------- 手撑地 ----------
  // 身子挂在撑地的胳膊上：挪胯，让吃重的那边肩膀正好压在手掌根的正上方。on 是 1 全压左手，-1 全压右手
  hang(g, out) {
    const len = (this.arm[0] + this.arm[1]) * 0.985;
    for (let i = 0; i < 2; i++) {
      const world = this.chain(g, out), move = new V(); let sum = 1e-6;
      for (const [side, s] of SIDES) { const h = this.handGoal(side, s, g, world), k = clamp((1 + s * g.on) / 2) * clamp(h.press); sum += k; move.addScaledVector(h.wrist.clone().addScaledVector(h.d, -0.045).setY(h.wrist.y + len).sub(h.socket), k); }
      g.hips.addScaledVector(move, clamp(g.prop) / sum);
    }
  }

  // ---------- 腿 ----------
  // 两只踩着地的脚都够得着，胯最高能到哪
  settle(g) {
    const reach = (this.leg[0] + this.leg[1]) * 0.992;
    let drop = 0;
    for (const [side] of SIDES) {
      const f = g.feet[side], hip = this.off('upperLeg' + side, 'hips').applyQuaternion(g.hipsQ).add(g.hips);
      const flat = (hip.x - f.pos.x) ** 2 + (hip.z - f.pos.z) ** 2, need = hip.y - f.pos.y - sqrt(max(0.01, reach * reach - flat));
      drop = max(drop, need * smooth((f.ground - 0.35) / 0.5));
    }
    g.hips.y -= drop; g.drop = drop;
  }
  raise(g) {                           // 悬空的脚跟着胯走
    for (const [side, s] of SIDES) {
      const l = g.lift[side]; if (!l) continue;
      const f = g.feet[side], k = l.k, hip = this.off('upperLeg' + side, 'hips').applyQuaternion(g.hipsQ).add(g.hips);
      const to = l.v.clone().addScaledVector(hip, k), yaw = g.face + l.yaw / k * s;
      f.pos.multiplyScalar(1 - k).add(to); f.quat.slerp(euler(l.a / k, yaw, 0), clamp(k)); f.yaw += (yaw - f.yaw) * clamp(k); f.toe *= 1 - clamp(k);
    }
  }
  legs(g, out) {
    const [a, b] = this.leg;
    for (const [side, s] of SIDES) {
      const f = g.feet[side], S = this.off('upperLeg' + side, 'hips').applyQuaternion(g.hipsQ).add(g.hips);
      const D = f.pos.clone().sub(S), d = clamp(D.length(), abs(a - b) + 0.09, (a + b) * 0.998), dir = D.normalize();
      // 膝盖朝脚尖的方向，knee 往外掰
      const face = f.yaw * 0.75 + g.face * 0.25 + s * (0.06 + g.knee[side]);
      const ahead = new V(sin(face), 0.25, cos(face)), l0 = g.lift[side], own = g.own[side];
      if (own > 0) {                   // 悬空的腿、手撑地时的腿，膝盖跟着骨盆，抬多高都不翻面
        const q = g.hipsQ, d0 = dir.clone().applyQuaternion(q.clone().invert());
        ahead.normalize().lerp(new V(s * g.knee[side] * 0.5, d0.z, 0.35 - d0.y).applyQuaternion(q).normalize(), clamp(own));
      }
      const n = perp(ahead, dir, new V(0, 0, 1));
      const ca = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sa = sqrt(1 - ca * ca);
      const u = dir.clone().multiplyScalar(ca).addScaledVector(n, sa), l = dir.clone().multiplyScalar(d).addScaledVector(u, -a).normalize();
      const x = new V().crossVectors(n, dir).normalize();      // 腿折过九十度也不翻面
      const up = basis(x, u.clone().negate(), new V().crossVectors(x, u.clone().negate())), lo = basis(x, l.clone().negate(), new V().crossVectors(x, l.clone().negate()));
      out['upperLeg' + side] = g.hipsQ.clone().invert().multiply(up);
      out['lowerLeg' + side] = up.clone().invert().multiply(lo);
      out['foot' + side] = lo.clone().invert().multiply(f.quat);
      if (l0?.free > 0) out['foot' + side].slerp(euler(l0.toe / l0.free, 0, 0), clamp(l0.free));   // 脚面顺着小腿绷直
      f.real = lo.multiply(out['foot' + side]);
      out['toes' + side] = euler(-f.toe, 0, 0);
    }
  }

  // ---------- 手 ----------
  // 一只手的目标：几个关键姿势按权重合起来。方向和远近分开合，伸直的胳膊甩过去还是直的
  handGoal(side, s, g, world) {
    const [cp, cq] = world.upperChest, up = g.shoulders[side];
    const S0 = this.off('shoulder' + side, 'upperChest').applyQuaternion(cq).add(cp);
    const socket = (raise) => this.off('upperArm' + side, 'shoulder' + side).applyQuaternion(euler(0, -s * up[1], s * raise)).applyQuaternion(cq).add(S0);
    const len = this.arm[0] + this.arm[1], S = socket(up[0]), heading = euler(0, g.turn, 0);
    const frames = {
      c: [S, cq, len], s: [S, heading, len],                                  // 从肩膀量，单位是臂长：跟着胸口转 / 不跟
      h: [world.head[0], world.head[1], 1], b: [world.hips[0], world.hips[1], 1], w: [new V(), heading, 1], g: [new V(), new Q(), 1], // 从头、从胯、从地面中心量（w 跟着转，g 不转），单位米
    };
    const t = { press: 0, dir: new V(), r: 0, pole: new V(), d: new V(), n: new V(), free: 0, grips: {} };
    for (const [pose, w] of g.handKeys) {
      const h = pose[side], [o, q, unit] = frames[h.f];
      const to = (a) => new V(a[0] * s, a[1], a[2]).applyQuaternion(q);
      const v = to(h.p).multiplyScalar(unit).add(o).sub(S), r = v.length();
      t.dir.addScaledVector(v, w / max(r, 1e-4)); t.r += r * w;
      t.pole.addScaledVector(to(h.e).normalize(), w);
      if (h.d) t.d.addScaledVector(to(h.d).normalize(), w); else t.free += w;
      if (h.n) t.n.addScaledVector(to(h.n).normalize(), w);
      t.press += (h.press || 0) * w;              // 手掌压在地上
      t.grips[h.g] = (t.grips[h.g] || 0) + w;
    }
    t.dir.normalize();
    // 手举过肩，肩膀跟着抬
    const lift = clamp(up[0] + 0.3 * smooth((t.dir.y + 0.1) / 1.1), -0.12, 0.5);
    const wrist = t.dir.clone().multiplyScalar(t.r).add(S), S1 = socket(lift);
    return { ...t, wrist, socket: S1, shoulder: euler(0, -s * up[1], s * lift), cq };
  }
  clear(side, s, W, world) {           // 手腕不进身体，也不进脑袋
    const push = (c, q, r, squash) => {
      const l = W.clone().sub(c).applyQuaternion(q.clone().invert()), e = new V(l.x / squash[0], l.y / squash[1], l.z / squash[2]), d = e.length();
      if (d < r) { e.multiplyScalar((r - (r - d) * exp(-(r - d) / 0.02) * 0.2) / max(d, 1e-4)); W.copy(new V(e.x * squash[0], e.y * squash[1], e.z * squash[2]).applyQuaternion(q).add(c)); }
    };
    const [hp, hq] = world.head, [cp, cq] = world.chest, [pp, pq] = world.hips;
    push(new V(0, 0.075, 0.015).applyQuaternion(hq).add(hp), hq, 0.135, [0.95, 1.15, 1.05]);
    push(new V(0, 0.05, 0.005).applyQuaternion(cq).add(cp), cq, 0.17, [1, 1.5, 0.92]);
    push(new V(0, 0.0, 0).applyQuaternion(pq).add(pp), pq, 0.175, [1.04, 1.1, 0.9]);
  }
  arms(g, out, world) {
    const [a, b] = this.arm;
    for (const [side, s] of SIDES) {
      const t = g.hands[side], S = t.socket, W = t.wrist.clone();
      this.clear(side, s, W, world);
      const D = W.sub(S), far = (a + b) * 0.997, near = (a + b) * 0.36, soft = 0.012;
      let d = D.length(); const dir = D.normalize();
      if (d > far - soft) d = far - soft * exp((far - soft - d) / soft);
      d = max(d, near);
      let n = perp(t.pole, dir, new V(s * 0.4, -0.8, -0.4).applyQuaternion(t.cq));
      const ca = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sa = sqrt(1 - ca * ca);
      const solve = (n) => {
        const u = dir.clone().multiplyScalar(ca).addScaledVector(n, sa), l = dir.clone().multiplyScalar(d).addScaledVector(u, -a).normalize();
        const y = new V().crossVectors(n.clone().negate().addScaledVector(u, n.dot(u)).normalize(), u.clone().multiplyScalar(s)).normalize();
        const ux = u.clone().multiplyScalar(s), lx = l.clone().multiplyScalar(s);
        return { l, up: basis(ux, y, new V().crossVectors(ux, y)), lo: basis(lx, y, new V().crossVectors(lx, y)) };
      };
      const aim = ({ l, lo }) => {     // 手掌要对的方向；没写的就顺着小臂
        const f = t.d.clone().addScaledVector(l, max(0, t.free)).normalize(), rest = new V(0, -1, 0).applyQuaternion(lo);
        const c = perp(t.n.clone().addScaledVector(rest, max(0, 1 - t.n.length())), f, rest), x = f.clone().multiplyScalar(s), y = c.negate();
        return lo.clone().invert().multiply(basis(x, y, new V().crossVectors(x, y)));
      };
      const axis = new V(1, 0, 0);
      let r = solve(n), rel = aim(r);
      // 手掌要拧的，先让上臂转掉一部分
      const roll = clamp(twistOf(rel, axis) * s * 0.4, -0.5, 0.5) * smooth(sa / 0.3);
      if (abs(roll) > 1e-4) { n = n.clone().applyAxisAngle(dir, roll); r = solve(n); rel = aim(r); }
      const tw = twistOf(rel, axis), twist = new Q().setFromAxisAngle(axis, clamp(tw, -TWIST, TWIST));
      const bend = rel.multiply(new Q().setFromAxisAngle(axis, -tw)); if (bend.w < 0) bend.set(-bend.x, -bend.y, -bend.z, -bend.w);
      const e = new E().setFromQuaternion(bend, 'YZX');
      const swing = new Q().setFromEuler(new E(0, SIDE * Math.tanh(e.y / SIDE), SWING * Math.tanh(e.z / SWING), 'YZX'));
      if (t.press > 0) swing.slerp(part(bend, min(1, PRESS / max(0.01, 2 * acos(min(1, bend.w))))), clamp(t.press));   // 撑地的手掌要贴平
      const shoulderQ = t.cq.clone().multiply(t.shoulder);
      out['shoulder' + side] = t.shoulder;
      out['upperArm' + side] = shoulderQ.invert().multiply(r.up);
      out['lowerArm' + side] = r.up.clone().invert().multiply(r.lo);
      out['hand' + side] = swing.multiply(twist);
      this['look' + side] = { swing: 2 * acos(min(1, abs(swing.w))), twist: clamp(tw, -TWIST, TWIST) * s, bend: e.z, side: e.y, elbow: Math.PI - acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)) };
    }
  }

  // ---------- 换舞 ----------
  // 上一支停在哪，就从哪接：两只脚一先一后迈过去，身体和手平顺地换
  blend(g, mix) {
    const f = this.from; if (!f) return;
    const over = 2 * Math.PI * Math.round((f.turn - g.turn) / (2 * Math.PI));     // 上一支转了整圈的，不倒着转回来
    if (over) { f.turn -= over; f.face -= over; for (const [side] of SIDES) f.feet[side].yaw -= over; }
    const u = clamp(mix); if (u >= 1) { this.from = null; return; }
    const k = smooth(u), Lf = (a, b) => a + (b - a) * k;
    const first = f.hips.x > (f.feet.L.pos.x + f.feet.R.pos.x) / 2 ? 'R' : 'L';   // 先迈没压着重心的那只
    for (const [side] of SIDES) {
      const a = f.feet[side], b = g.feet[side], v = smooth((u - (side === first ? 0 : 0.4)) / 0.6), far = a.pos.distanceTo(b.pos);
      b.pos.lerpVectors(a.pos, b.pos, v); b.pos.y += min(0.07, far * 0.6) * sin(Math.PI * v);
      b.quat.copy(a.real.clone().slerp(b.quat, v)); b.toe = a.toe + (b.toe - a.toe) * v; b.yaw = a.yaw + (b.yaw - a.yaw) * v;
      b.ground = min(b.ground, 1 - sin(Math.PI * v) * min(1, far * 12), a.ground + (1 - a.ground) * v);
      const l = g.lift[side]; if (l) { l.v.multiplyScalar(v); for (const x of ['k', 'a', 'yaw', 'free', 'toe']) l[x] *= v; }
      g.own[side] = f.own[side] + (g.own[side] - f.own[side]) * v;
    }
    g.hips.lerpVectors(f.hips, g.hips, k); g.turn = Lf(f.turn, g.turn); g.face = Lf(f.face, g.face); g.slide = Lf(f.slide, g.slide);
    for (const q of ['hipsQ', 'chestQ', 'headQ']) g[q].copy(f[q].clone().slerp(g[q], k));
    g.prop *= k;
    for (const s of ['L', 'R']) { g.shoulders[s] = g.shoulders[s].map((x, i) => Lf(f.shoulders[s][i], x)); g.knee[s] = Lf(f.knee[s], g.knee[s]); }
    return k;
  }

  pose(p, mix = 1) {
    const g = this.goal(p), out = {};
    const k = this.blend(g, mix);
    this.settle(g); this.trunk(g, out);
    if (g.prop > 1e-4) this.hang(g, out);
    this.raise(g);
    const world = this.chain(g, out);
    for (const [side, s] of SIDES) {
      const h = g.hands[side] = this.handGoal(side, s, g, world);
      if (k != null) {
        const o = this.from.hands[side], back = o.wrist.clone().sub(this.from.hips).add(g.hips), r0 = back.sub(h.socket), r1 = h.wrist.clone().sub(h.socket);
        const r = r0.length() + (r1.length() - r0.length()) * k, out3 = (x, y, z) => new V(x * s, y, z).applyQuaternion(h.cq);
        h.wrist.copy(h.socket).addScaledVector(arc(r0.normalize(), r1.normalize(), k, out3(0.7, -0.2, 0.7)).normalize(), r);
        h.pole = arc(o.pole, h.pole, k, out3(0.7, -0.7, -0.3)); h.d = arc(o.d, h.d, k, out3(0.4, 0, 0.9)); h.n = arc(o.n, h.n, k, out3(-0.6, -0.5, 0.6));
        h.free = h.free * k + o.free * (1 - k);
      }
    }
    this.arms(g, out, world); this.legs(g, out);
    this.shown = g;
    this.write(out, g.hips, g);
    return g;
  }
}
