// 她的左手先扣住玩家右肩，右手再从下方掐住另一边。距离、转向、碰撞仍由筒子楼控制。
import { Vector3 } from 'three';

const v = (x, y, z) => new Vector3(x, y, z);
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (x, a, b) => {
  const f = clamp((x - a) / (b - a), 0, 1);
  return f * f * (3 - 2 * f);
};
const pulse = (x, a, b, c) => ease(x, a, b) * (1 - ease(x, b, c));

// 楼里的脚步声是左脚砸下，0.7 米后右脚跟上，再过 1.05 米左脚砸下。
// 截住步幅，拖着的脚尖擦地，膝盖都朝行进方向，长衣不会被双腿从中间撕开。
function stride(distance) {
  const f = distance / 1.75 % 1;
  const hit = 1 - ease(f, .035, .22);
  const load = 1 - ease(f, .26, .50) + ease(f, .82, 1);
  const swing = ease(f, .54, .94);
  const lift = pulse(f, .51, .74, .98);
  const liftR = pulse(f, 0, .22, .40);
  return {
    hit, load, sway: 2 * load - 1,
    left: f < .54 ? mix(.25, -.205, f / .54) : mix(-.205, .25, swing),
    right: f < .40 ? mix(-.24, .12, ease(f, .02, .39)) : mix(.12, -.24, (f - .40) / .60),
    lift, liftR,
  };
}

// 手腕沿小臂向前，手指才往里扣。她扑过来时，拇指和食指最后合拢。
function reachAt(p, side, target, direction, palm, curl, spread, pole) {
  const { b } = p, s = side === 'L' ? 1 : -1;
  b.limb('upperArm' + side, 'lowerArm' + side, 'hand' + side, target, pole);
  const axis = b.at('hand' + side).sub(b.at('lowerArm' + side)).normalize();
  const turn = axis.angleTo(direction);
  const bend = Math.min(turn, .46);
  const normal = v(0, 0, 0).crossVectors(axis, direction).normalize();
  b.hand(side, axis.applyAxisAngle(normal, bend), palm);
  b.fingers(side, curl, spread);
  b.turn('thumb1' + side, .06, s * (.09 + .44 * curl), -s * (.44 + .13 * curl));
  b.turn('thumb2' + side, 0, s * (.09 + .28 * curl), s * .13);
}

function legs(p, r, strike) {
  const tip = .48 * r.lift;
  p.foot('L', .092, .089 + .113 * r.lift, r.left + strike, tip, .035);
  p.foot('R', -.106, .11 + .055 * r.liftR, r.right + strike, .21 + .43 * r.liftR, -.22);
}

// 远处只有一边肩膀抬得起来，手一直垂到膝边。她离你只剩几步，左手才慢慢够过来。
export function drag(p) {
  const { b, S } = p;
  const r = stride(S.qDist);
  const close = 1 - ease(p.dist3D, 3.25, 7.6);
  const recoil = pulse(S.qDist % 1.75, .02, .18, .47);
  p.hip(.034 * r.sway, .855 - .053 * r.hit - .01 * r.lift, -.022);
  b.turn('hips', .055, .075 * r.sway, -.05);
  b.turn('spine', .175 + .095 * r.hit, .076 * r.sway, -.113);
  b.turn('chest', .21 + .156 * close + .05 * recoil, -.23 * r.sway, .094 * r.sway);
  b.turn('shoulderL', 0, -.22 * close, -.15);
  b.turn('shoulderR', 0, .14, -.19);
  legs(p, r, 0);
  p.look(.24 - .21 * close - .13 * recoil, -.30 + .075 * r.sway + .25 * recoil);
  const left = b.at('upperArmL').add(v(.14 + .055 * recoil, -.39 + .34 * close, .09 + .27 * close - .10 * r.sway));
  reachAt(p, 'L', left, v(-.16, -.94 + .83 * close, .13 + .92 * close), v(-1, -.34, 0),
    .45 - .24 * close + .17 * recoil, .09 + .07 * close, v(.74, -.54, -.6));
  const right = b.at('upperArmR');
  right.x = Math.min(-.21 + p.hips.position.x, right.x - .078);
  right.y -= .36;
  right.z += .035 + .10 * r.sway;
  reachAt(p, 'R', right,
    v(.09, -.95, .17 + .15 * r.sway), v(.94, .12, .35), .49, .077, v(-.8, -.25, -.76));
  S.want.jaw = .08 + close * .27 + recoil * .07;
  S.want.whisper = .34 + .10 * r.load;
}

// 收肩约 70 毫秒，左手先到，右手晚 80 毫秒。扑到后手指扣紧，脸再往前顶一次。
// 奔跑中也能接入。被踢出后的近景没有水平移动，改由前脚踏出、后脚蹬地。
export function lunge(p) {
  const { t, b, S, eye } = p;
  const brace = pulse(t, 0, .065, .155);
  const thrust = ease(t, .055, .204);
  const rebound = pulse(t, .185, .229, .32);
  const wrench = ease(t, .28, .42);
  const crush = ease(t, .42, .63);
  const wrenchBack = pulse(t, .563, .615, .79);
  const hold = Math.sin(27 * t) * Math.sin(19 * t) * .015 * wrench;
  const r = stride(S.dist);
  const drop = p.still ? 0 : .033 * r.hit;
  p.hip(.035 * brace - .023 * thrust + .028 * wrench,
    .85 - .093 * brace + .012 * thrust - .012 * wrench - drop,
    -.046 - .031 * brace + .257 * thrust - .028 * rebound + .039 * crush);
  b.turn('hips', .054 + .018 * thrust, -.08 * thrust, -.05 + .074 * wrench);
  b.turn('spine', .142 + .024 * thrust + .176 * brace, .2 * brace - .247 * thrust + .273 * wrench, -.095 + .19 * thrust);
  b.turn('chest', .144 + .025 * thrust - .075 * rebound + .064 * crush, .203 * wrench, -.14 * wrench + .11 * wrenchBack);
  b.turn('shoulderL', 0, -.48 * thrust, .355 * thrust - .22 * wrench);
  b.turn('shoulderR', 0, .38 * ease(t, .145, .28), .05);
  if (p.still) {
    const step = ease(t, .025, .184);
    p.foot('L', .118, .089 + .082 * pulse(step, 0, .51, 1), .06 + .342 * step, .03, .08);
    p.foot('R', -.117, .116 + .046 * thrust, -.055 + .061 * wrench, .25 + .48 * thrust, -.24);
  } else {
    legs(p, r, thrust * .19);
  }
  p.look(.19 * brace + .022 * thrust + .048 * wrench - .082 * wrenchBack,
    -.33 + .42 * thrust - .23 * wrench + .194 * wrenchBack + hold);
  for (const side of ['L', 'R']) {
    const lead = side === 'L', s = lead ? 1 : -1;
    const reach = ease(t, lead ? .043 : .125, lead ? .194 : .273);
    const grip = ease(t, lead ? .207 : .285, lead ? .33 : .414);
    const sh = b.at('upperArm' + side);
    const ready = sh.clone().add(v(s * (.181 + brace * .047), -.27 + .05 * brace, .095 - .18 * brace));
    const aim = eye.clone().add(v(s * (.232 - .117 * grip), lead ? -.129 : -.286, -.209 - .037 * grip));
    // 拐弯追人时目标可能还在背后。双手先随躯干过弯，不能穿过胸口。
    aim.z = Math.max(sh.z + .27, aim.z);
    aim.x = sh.x + clamp(aim.x - sh.x, -.095, .095) + s * .035;
    aim.y = clamp(aim.y, sh.y - .125, sh.y + (lead ? .25 : .144) - .023 * grip - .056 * wrenchBack);
    const goal = aim.sub(sh).clampLength(.368, .42).add(sh);
    const target = ready.lerp(goal, reach);
    const dir = v(-s * (.14 + .33 * grip), mix(-.82, .07 - .19 * grip, reach), .5 + .52 * reach);
    const palm = v(-s * .85, lead ? -.83 : -.31, -.06);
    reachAt(p, side, target, dir, palm, .56 - .36 * reach + .79 * grip,
      .066 + .17 * reach - .15 * grip, v(s * .79, -.75, -.41));
  }
  S.want.jaw = .13 + .87 * ease(t, .046, .158) - .115 * wrench + .11 * crush;
  S.want.whisper = .16 + .55 * brace + .31 * wrench;
}

// 在坡面坐标里交替按手，支撑时手掌相对楼梯不动，另一边靠脚尖蹬地。
// 长衣里的膝盖贴着台阶向前，不让双腿从两侧绕到肩膀上。
export function crawl(p) {
  const { b, S } = p;
  const angle = Math.atan(S.slope);
  const sn = Math.sin(angle), cs = Math.cos(angle);
  const slope = (x, h, u) => v(x, h * cs + u * sn, u * cs - h * sn);
  // 梯段交界处坡度一直在变，只有这一步新走的距离参与换算。
  // 用累计路程乘坡度会在转角突然跨过好几轮，双手从一级台阶跳到另一级。
  const arc = S.crawlArc;
  const phase = arc && arc.t <= p.t && arc.d <= S.dist
    ? arc.phase + (S.dist - arc.d) / cs / .76
    : S.dist / .76;
  S.crawlArc = { phase, t: p.t, d: S.dist };
  const sweep = Math.sin(phase * 2 * Math.PI);
  const impact = 1 - ease(phase * 2 % 1, .01, .3);
  const high = .415 + .024 * Math.abs(sweep) - .017 * impact;
  const pelvis = slope(.022 * sweep, high, -.088);
  p.hip(pelvis.x, pelvis.y, pelvis.z);
  b.turn('hips', Math.PI / 2 - angle - .064, .075 * sweep, .04 * sweep);
  b.turn('spine', .227, -.105 * sweep, -.055 * sweep);
  b.turn('chest', .136 + .1 * impact, .165 * sweep, -.089 * sweep);
  p.look(.035, .127 + .085 * sweep - .19 * impact);
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? 1 : -1;
    const f = (phase + (s < 0 ? .5 : 0)) % 1;
    const swing = ease(f, .50, 1);
    const lift = pulse(f, .50, .76, 1);
    const u = f < .50 ? .49 - f * .76 : mix(.11, .49, swing);
    // 换手前先抬掌根，指尖继续抵住地面，等另一只手撑稳再收指。
    const peel = pulse(f, .36, .49, .68);
    const palm = slope(s * (.246 + .055 * lift), .044 + .104 * lift + .021 * peel, u);
    p.arm(side, palm, slope(s * .17, -.22 - .39 * lift - .19 * peel, 1), slope(0, -1, 0),
      .074 + .4 * lift, .137 + .04 * swing, slope(s * .74, .29, -1.12));
    const toe = (f + .5) % 1;
    const push = pulse(toe, .50, .8, 1);
    const foot = slope(s * .103, .166 + .037 * push, -.773 - .066 * Math.sin(toe * 2 * Math.PI));
    b.limb('upperLeg'+side, 'lowerLeg'+side, 'foot'+side, foot, slope(s * .065, -1, .45));
    b.face('foot'+side, 1.47 - angle + .13 * push, .083 * s, 0);
  }
  S.want.jaw = .49 + .22 * impact;
  S.want.whisper = .27;
}
