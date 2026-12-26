// 直播间全身点播：放笔，转身离开椅子，表演完从侧面绕回桌前坐下。
// 从坐着写字进入，占两只手和全身，做完还是坐着。中途不能打断；被切掉时 end() 直接放回椅子上。
// 椅子、台灯、摆着的书画在房间图里：她走到椅子后面那段要靠宿主挡住（env.behindFurniture，舞台上的 figs.occ）。
import * as THREE from 'three';
import { seatReturn as sit, turnChair } from './seat-return.js';
import { Body } from './dance/body.js';
import { vrmBone } from './dance/dancer.js';
import { act, ARM, both, footing, Gait, hipsAt, PENG, place, ramp, smooth, wing } from './penguin/stance.js';
import { carryHair, lookUp, tame, wear } from './penguin/index.js';

const V = THREE.Vector3;
// 直播间的桌面按一米画，她站直了照这个高度抬起来，看着才是从椅子上站起来的
const FLOOR = 0.13, PALM_X = .219, BEND = .046;
const SEAT = { x: 0, z: -.13, yaw: 0 }, SPOT = { x: -.62, z: -.74, yaw: .26 };
const BEAT = .226, BACK = .244, PUT = .41, RISE = .61;
const curve = (t, a, b) => smooth(ramp(t, a, b));
const relaxed = { f: 's', p: [.145, -.928, .14], e: [.36, -.7, -.78], d: [-.05, -.96, .24], n: [-1, -.08, .1], g: 'loose' };
// 离开桌面时手先收在身前，转过桌角才放松垂下。
const tuck = { f:'g', p:[.132, 1.16 - FLOOR, .135], e:[.42,-.77,-.44], d:[-.84,-.33,.44], n:[-.1,.12,-1], g:'loose' };
const edgeHand = { f:'g', p:[.193, 1.05 - FLOOR, .123], e:[.6,-.65,-.53], d:[-.32,-.11,.94], n:[0,-1,0], g:'rest' };
const skim = { f:'g', p:[.235, 1.105 - FLOOR, -.055], e:[.53,-.66,-.6], d:[.02,.12,1], n:[0,-1,.12], g:'loose' };
const hair = { f:'h', p:[.15, -.053, .078], e:[.54, -1, .24], d:[-.19, .94, -.25], n:[-.95, -.15, -.2], g:'loose' };
const LEGS = ['hips', ...['left', 'right'].flatMap((s) => ['UpperLeg', 'LowerLeg', 'Foot', 'Toes'].map((b) => s + b))];
const mix = (a, b, k) => a + (b - a) * k;

// 第一次休息没人点播。她挪到椅子旁边伸个懒腰，落座后等碰桌动作把椅子带回来。
// 两只手先从身侧打开，肩膀抬起后手肘往外撑。呼气时右手先落。
const overhead = { ...ARM.high, p:[.16,.44,-.14], e:[1,.04,-.18], d:[-.86,.38,-.2], n:[0,-.05,1], g:'loose' };
const openArm = { ...ARM.level, p:[.86,.06,.16], g:'loose' };
const reach = { ...ARM.high, p:[.52,.33,.08], d:[-.22,.89,.08], g:'loose' };
export const selfStretch = leaveSeatClip('self_stretch', act({
  id:'self_stretch', zh:'起身伸懒腰', dur:4.4,
  keys:[
    [0, { ...PENG, ...both(relaxed) }],
    [.58, { ...both(openArm), np:.12 }, { in:.56, wind:0 }],
    [1.14, { L:overhead, R:reach, np:-.12, cp:-.085 }, { in:.56, wind:0 }],
    [1.65, { ...both(overhead), cp:-.12, np:-.18, lid:.9, mouth:.12 }, { in:.51, wind:0 }],
    [2.38, { cr:.1, nr:.09, lid:1 }, { in:.68, wind:0 }],
    [2.93, { cr:0, nr:0, R:reach, lid:.65 }, { in:.55, wind:0 }],
    [3.49, { ...both(openArm), cp:.02, np:.16, lid:0, mouth:0 }, { in:.56, wind:0 }],
    [4.18, { ...both(relaxed), cp:.035, np:.12 }, { in:.69, wind:0 }],
  ],
  cues:{ arms_up:1.65 },
}), { spot:{x:-.58,z:-1.09,yaw:.21} });

// 绕过椅子的外缘，出门时右脚先迈，回来时左脚先落到椅旁。最后一步收脚。
function walk(spot, returning) {
  const a = returning ? spot : SEAT, b = returning ? SEAT : spot;
  const path = new Gait(a, returning ? BACK : BEAT, returning ? 'R' : 'L');
  const corner = spot.x - .075;
  const via = returning
    ? [[corner, mix(spot.z, -.34, .46), .27], [corner, -.39, .61], [-.44, -.234, .95], [-.19, -.152, .61]]
    : [[-.19, -.16, -1.39], [-.41, -.235, -1.97], [corner, -.42, -2.61],
       [corner, mix(-.42, spot.z, .51), -3.12], [spot.x, spot.z, -3.31],
       // 走到表演位再换脚转向镜头，转身时两脚围绕同一个中心落地。
       [spot.x, spot.z, -2.61], [spot.x, spot.z, -1.56], [spot.x, spot.z, -.57]];
  for (const [x,z,yaw] of via) path.step({x,z,yaw});
  path.step(b); path.step(b);
  return path;
}

// 上身沿弧线走，脚落地后留在地上。肩和胯反向摆，眼睛比脚早半步转向。
function stride(body, path, t, returning) {
  const u = t / path.beat, left = path.steps - u;
  const {p, at} = path.sample(t, { roll: 0, lift: .042 });
  const near = returning ? curve(u, 1.65, 4.6) : 1 - curve(u, .3, 3.3);
  const atSpot = returning ? 1 - curve(u, 0, 1.6) : 1 - curve(left, 0, 1.55);
  const swing = Math.sin(Math.PI * u) * (returning ? -1 : 1);
  const flow = Math.sin(Math.PI * u / path.steps);
  const side = returning ? 0 : 1 - curve(u, 0, 1.7);
  const mid = (p.L.x - p.R.x) / 2;
  hipsAt(body, p, mix(mid, at.x, .3), at.z);
  for (const side of ['L','R']) p[side].yaw -= .49 * (1 - atSpot);
  p.y = -.022 + .011 * swing * swing - BEND * near + .01 * atSpot;
  p.hy = -.081 * swing - .32 * side; p.hr = .032 * swing;
  p.cy = -.66 * side + .108 * swing + (returning ? -.18 : .14) * flow;
  p.cp = -.04 * atSpot + .105 * near + .048 * flow;
  p.hp = .09 * near;
  p.cr = -.047 * swing + (returning ? -.06 : .045) * flow;
  p.ny = returning ? -.57 * flow : -.87 * (1 - curve(u, 0, 2)) - .39 * curve(u, 1, 2) * (1 - curve(u, 3, 4.7))
    + .56 * curve(u, 4.7, 6.2) * (1 - curve(u, 7.4, 9.65));
  p.np = .02 + .18 * near + .08 * flow;
  p.nr = (returning ? -.14 : .09) * flow;
  p.smile = .45 * (1 - atSpot);
  const arm = sign => ({ ...relaxed, p:[.146, -.918, .105 + sign * .19 * swing] });
  const comb = returning ? curve(u, .85, 3.95) : 0;
  const folded = returning ? 0 : 1 - curve(u, 1.5, 2.9);
  const byDesk = returning ? curve(u, 2.25, 3.68) : 1 - curve(u, .1, 1.63);
  const crossing = { ...edgeHand, p:[at.x+.193, edgeHand.p[1] + .054*curve(u,0,1.4), at.z+.253 - .22*curve(u,0,1.9)] };
  const low = { ...skim, p:[-at.x+.235, skim.p[1], at.z+.075] };
  const brush = curve(comb, .45, 1), bend = curve(comb, 0, .45);
  const chest = { ...tuck, p:[at.x+.21, 1.195 - FLOOR, at.z+.25], d:[-.34,.50,.80] };
  const leftKeys = [[arm(1),1-folded-bend],[crossing,folded],[chest,bend-brush],[hair,brush]];
  p.hands = [[{L:wing,R:wing},atSpot]];
  for (const [L,w] of leftKeys) if (w>0) {
    p.hands.push([{L,R:arm(-1)},w*(1-atSpot)*(1-byDesk)], [{L,R:low},w*(1-atSpot)*byDesk]);
  }
  return p;
}

// 普通动作给出站位和本地舞谱；自己走回桌前的动作把 endsAtSeat 设为 true。
// 两种动作都从最后一帧接起，坐稳、双手松开以后才交还身体。
export function leaveSeatClip(name, a, { spot = SPOT, open, endsAtSeat = false } = {}) {
  const { id } = a;
  return {
    name, zh: `${a.zh}：放笔起身，在椅子旁边的空地上做，做完坐回来`, group: 'story', layer: 'body', hands: 'both', pen: 'free',
    interruptible: false,
    dur: () => PUT + RISE + walk(spot, false).steps * BEAT + (endsAtSeat ? 0 : 6 * BACK) + (a.dur || 5.6) + sit.duration + .25,       // 留了富余，坐回来那一刻自己结束
    init(c) {
      const { rig, perf } = c, s = c.inst.params;
      s.legs = LEGS.map((n) => [n, rig.nb(n).quaternion.clone()]);
      if (!rig.standingBody) {                       // 量骨长要站直了量，量完放回去
        const all = Object.values(rig.vrm.humanoid.normalizedHumanBones).map((b) => [b.node, b.node.quaternion.clone()]), hip = rig.nb('hips').position.clone();
        for (const [n] of all) n.quaternion.identity();
        rig.nb('hips').position.copy(rig.hipRest); rig.root.updateMatrixWorld(true);
        rig.standingBody = new Body((b) => rig.nb(vrmBone(b)).getWorldPosition(new V()), (bones, hips) => { rig.standingBody.out = [bones, hips.clone()]; });
        for (const [n, q] of all) n.quaternion.copy(q);
        rig.nb('hips').position.copy(hip); rig.root.updateMatrixWorld(true);
      }
      s.body = rig.standingBody; s.body.from = null;
      s.run = a.open ? a.open(s.body, open) : a;
      s.go = walk(spot, false);
      s.t1 = PUT + RISE; s.t2 = s.t1 + s.go.steps * BEAT;      // 开始走、开始做
      s.hook = rig.poseHook; s.wear = {}; s.last = 0;
      rig.poseHook = (dt, pose) => frame(c, s, dt, pose);
      s.cue = (n) => perf.emit('motionCue', { phase: n, id });
    },
    run(c) {
      const { P, rig, cfg, t } = c, s = c.inst.params, top = cfg.desk.top, edge = cfg.desk.front - cfg.desk.depth;
      c.perf.writePause = true; c.perf.writeActive = false; P.penHeld = 0;
      const u = t - (s.t4 ?? Infinity), landing = sit.settle((u - sit.contact) / sit.roll);
      const shift = curve(t, .08, PUT + .25) * (1 - landing.pull);
      const lift = curve(t, 0, PUT);
      const away = lift * (1 - landing.pull);
      const glance = curve(u, .76, 1.17) * (1 - curve(u, 1.65, 2.18));
      turnChair(c.env, 0, .18 * shift);
      P.hip.z -= .14 * shift;
      P.hip.y -= .013 * landing.dip;
      P.hip.x -= .036 * away;
      P.lean.x += .24 * away + .048 * landing.dip;
      P.lean.y -= .24 * away;
      P.lean.z += .084 * away;
      P.hl.body = .05;
      P.hl.head = .068;
      // 转头时不再用眼珠补完到镜头的角度。先看桌面，坐稳后才抬头。
      P.gaze.lerp(c.look('camera'), 1 - curve(u, -.62, .16)).lerp(c.look('monitor'), glance);
      P.head.y += .21 * glance;
      if (t < s.t2 || s.t3) P.eyeSoft = .075;
      P.hl.gazeHead = .074;
      P.headFollow = .62 + .31 * glance;
      P.head.y -= .26 * lift * (1 - curve(t, PUT, PUT + .33));
      P.head.z += -.12 * glance + .055 * away;
      P.lid += .13 * landing.dip;
      P.expr.happy = .36 * (glance + lift * (1 - curve(t, PUT, PUT + .42)));
      if (s.eyes === 2) { P.blink = false; P.fixate = 'lock'; }
      // 右手在桌边轻轻搭一下。左手早一步离开本子，回来时沿鬓边落到纸上。
      const release = sit.free((u - sit.contact - sit.roll) / sit.release);
      for (const side of ['L', 'R']) {
        const support = side === 'R', h = P[side];
        const w = support ? curve(t, .045, PUT) * (1 - release.R)
                          : curve(t, 0, PUT - .04) * (1 - curve(u, .05, .56));
        if (!w) continue;
        if (w < 1) h.pos.copy(rig.wristFor(side, h));
        h.pos.lerp(support ? new V(-PALM_X, top + .028, edge + .04) : new V(.193, top + .05, edge + .093), w);
        h.pos.y += .03 * Math.sin(Math.PI * w);
        h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p';
        h.d1.lerp(support ? new V(.03, -.08, 1) : new V(-.32, -.11, .94), w).normalize();
        h.d2.lerp(new V(0,-1,0), w).normalize();
        h.pole.lerp(support ? new V(-.45,-.55,-.72) : new V(.52,-.83,-.38), w);
        if (w > .5) { h.grip = s.hands?.[side] || (support ? 'flat' : 'rest'); h.fingers = null; }
        h.hl = .04;
      }
      c.emit(PUT, 'chair', { kind: 'stand' });
      if (s.t4) c.emit(s.t4 + sit.contact, 'chair', { kind: 'sit' });
      if (s.over || (c.opts.stayBack && u >= sit.contact + .12)) c.inst.done = true;
    },
    end(c) {
      const { rig } = c, s = c.inst.params;
      rig.poseHook = s.hook;
      for (const [n, q] of s.legs) rig.nb(n).quaternion.copy(q);
      wear(rig, s.wear, {}); lookUp(rig, {});
      if (c.completed && c.opts.stayBack) c.perf.waitAtSeat();
      else turnChair(c.env, 0);
      c.env.behindFurniture?.(false);
      if (!c.completed) rig.resetPhysics?.();
    },
  };

  function frame(c, s, dt, pose) {
    const { rig, cfg } = c, t = c.t, body = s.body, top = cfg.desk.top, edge = cfg.desk.front - cfg.desk.depth;
    if (t < PUT) return;
    const eye = c.look('camera').clone(); eye.y -= FLOOR;
    const held = { f:'g', p:[PALM_X, top + .037 - FLOOR, edge + .04], e:[.54,-.65,-.63], d:[-.03,-.08,1], n:[0,-1,0], g:'flat' };
    function beside(o, left, w) {
      const touch = smooth(w);
      const hands = [[{L:left,R:skim},1-touch],[{L:left,R:held},touch]];
      return place({ ...PENG, L:footing(), R:footing(), legs:[], hands, ...o }, SEAT);
    }
    let p, k = 1, face = {}, pageTarget;
    if (t < s.t1) {
      const u = t - PUT, rise = curve(u, .025, RISE), turn = curve(u, .1, RISE);
      k = curve(u, 0, .32);
      p = beside({ y: -.122 + .054 * rise, hp: .41 - .32 * rise, cp: .57 - .465 * rise,
        hy: -.32 * turn, cy: -.23 - .43 * turn, cr: .09 * (1-turn),
        ny: -.39 - .48 * curve(u, 0, .48), np: .2 + .13 * Math.sin(rise * Math.PI),
        nr: .065 * (1-turn), smile: .45, x: -.036 * (1-turn) }, edgeHand, 1 - curve(u, .285, RISE));
    } else if (t < s.t2) {
      const u = t - s.t1;
      p = stride(body, s.go, u, false);
      if (u > 2 * BEAT && !s.stage) {
        s.stage = true;
        s.cue('stage');
        c.env.behindFurniture?.(true);
      }
    } else if (!s.t3) {
      const u = t - s.t2, run = s.run, home = open ? null : spot;
      // 动作自己的坐标：站在 spot、朝着镜头
      const near = home ? eye.clone().sub(new V(home.x, 0, home.z)).applyAxisAngle(new V(0, 1, 0), -home.yaw) : eye;
      p = run.sample(u, near); face = run.face(u); if (home) p = place(p, home);
      for (const [n, when] of Object.entries(run.cues || {})) if (when > s.last && when <= u) s.cue(n);
      s.last = u;
      if (u >= run.dur) {
        s.t3 = t;
        // 飞踢已经退到了桌前，别再从墙边走一次。
        if (!endsAtSeat) s.back = walk(spot, true);
        s.t4 = t + (s.back ? s.back.steps * BACK : 0);
        c.inst.dur = s.t4 + sit.duration + .1;
      }
    } else if (t < s.t4) {
      const left = s.t4 - t;
      p = stride(body, s.back, t - s.t3, true);
      if (left < 3 * BACK) c.env.behindFurniture?.(false);
    } else {
      c.env.behindFurniture?.(false);
      const u = t - s.t4, reach = sit.hands(u / sit.reach);
      const { back, down } = sit.descend((u - sit.reach) / sit.lower);
      const lean = reach.lean, brush = curve(u, .04, .62);
      // 指尖离开鬓角后顺势往下，手心翻向纸面，前臂落在桌上。
      const lower = curve(u, .21, .84);
      const page = { f:'g', p:[.154, top + .055 - FLOOR, edge + .177],
        e:[.72,-.62,-.3], d:[-.43,-.16,.89], n:[-.12,-1,-.1], g:'rest' };
      // 飞踢已经退回椅前，手还垂在桌板下。先把手收上来，再往前搭。
      const clear = endsAtSeat ? 1 - curve(u, .12, .32) : 0;
      if (lower === 1) {
        const slide = sit.settle((u - sit.contact) / sit.roll).pull;
        pageTarget = new V(...page.p);
        pageTarget.y += FLOOR;
        pageTarget.lerp(rig.nb('leftHand').getWorldPosition(new V()), slide);
      }
      p = beside({ y: -.022 - BEND - .012 * lean - .052 * down,
        hp: .09 + .25 * lean + .08 * back, cp: .105 + .31 * lean + .09 * back,
        x: -.033 * lean, z: -.032 * back, hy: -.14 * lean, cy: -.29 * lean, cr: .09 * lean,
        np: .20 + .24 * lean - .11 * down, ny: -.17 * lean + .13 * down,
        nr: -.13 * Math.sin(Math.PI * brush) + .055 * down,
        smile: .45, lid: .74 * Math.exp(-(((u - .29) / .052) ** 2)) }, tuck, reach.R);
      const nearEar = clear ? { ...hair, p: [.17, -.053, .078 - .07 * clear] } : hair;
      p.hands = p.hands.flatMap(([h,w]) => {
        if (clear && h.R === skim) h.R = { ...skim, p:[.235, skim.p[1] + .055 * clear, -.055 - .09 * clear] };
        return [[{...h,L:nearEar},w*(1-brush)],[h,w*(brush-lower)],[{...h,L:page},w*lower]];
      });
      k = 1 - curve(down, .24, 1);
      if (u >= sit.duration) s.over = true;
    }
    s.eyes = p.eyes >= 1.5 ? 2 : 1;
    // 椅子上的姿势和站着的姿势按 k 合
    for (const [n, q] of s.legs) rig.nb(n).quaternion.copy(q);
    const handoff = k > 0 && k < 1;
    const hips = rig.nb('hips'), seat = hips.position.clone();
    const g = body.pose(p, s.t3 ? (t - s.t3) / .23 : 1), [bones, at2] = body.out; at2.y += FLOOR; tame(bones, s, dt);
    if (t === s.t3) body.carry();
    s.hands = Object.fromEntries(['L', 'R'].map((side) => [side, k < 0.5 ? (side === 'L' ? 'rest' : 'flat') : Object.entries(g.hands[side].grips).sort((x, y) => y[1] - x[1])[0][0]]));
    s.hips = carryHair(rig, seat.lerp(at2, k), s.hips);
    hips.position.copy(seat);
    for (const b in bones) rig.nb(vrmBone(b))?.quaternion.slerp(bones[b], k);
    // 站坐切换时右手搭着桌沿，左手沿纸面滑回原来的落点。
    if (handoff) braceArm(rig, 'right', new V(-PALM_X, top + mix(.028, .037, k), edge + .04));
    if (pageTarget) braceArm(rig, 'left', pageTarget);
    wear(rig, s.wear, face); lookUp(rig, face);
    const em = rig.vrm.expressionManager;
    rig.setMorph('Fcl_MTH_Joy', Math.max(0, p.mouth) * k); rig.setMorph('Fcl_MTH_Fun', Math.max(0, p.smile) * (1 - p.mouth) * k);
    if (p.lid > 0.01) for (const e of ['blinkLeft', 'blinkRight']) em.setValue(e, Math.max(em.getValue(e) || 0, Math.min(0.94, p.lid)));
    rig.root.updateMatrixWorld(true);
    rig._updateEyes(pose, dt);
  }
}

// 只纠正两套姿势混合产生的误差，保留原来手掌的朝向和手肘所在的平面。
function braceArm(rig, side, target) {
  const upper = rig.nb(side + 'UpperArm'), lower = rig.nb(side + 'LowerArm'), hand = rig.nb(side + 'Hand');
  const world = bone => bone.getWorldPosition(new V());
  const rotation = bone => bone.getWorldQuaternion(new THREE.Quaternion());
  const palm = rotation(hand), shoulder = world(upper);
  const axis = target.clone().sub(shoulder), d = axis.length();
  axis.normalize();
  const a = lower.position.length(), b = hand.position.length();
  const x = (a * a - b * b + d * d) / (2 * d);
  const pole = world(lower).sub(shoulder);
  pole.addScaledVector(axis, -pole.dot(axis)).setLength(Math.sqrt(Math.max(0, a * a - x * x)));
  const elbow = shoulder.clone().addScaledVector(axis, x).add(pole);
  function aim(bone, child, point) {
    const origin = world(bone);
    const delta = new THREE.Quaternion().setFromUnitVectors(world(child).sub(origin).normalize(), point.clone().sub(origin).normalize());
    bone.quaternion.copy(rotation(bone.parent).invert().multiply(delta).multiply(rotation(bone)));
  }
  aim(upper, lower, elbow);
  aim(lower, hand, target);
  hand.quaternion.copy(rotation(lower).invert().multiply(palm));
}
