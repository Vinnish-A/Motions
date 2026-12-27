// 追逐中三种不同的走法。位移由游戏给，手、脚和躯干按已经走过的路程取姿势。
import { Vector3 } from 'three';

const v = (x, y, z) => new Vector3(x, y, z);
const { sin, cos, floor, PI } = Math;
const cycle = PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const frac = x => x - floor(x);
const mix = (a, b, k) => a + (b - a) * k;
function ease(x, lo, hi) {
  const k = clamp((x - lo) / (hi - lo), 0, 1);
  return k * k * (3 - 2 * k);
}
const pulse = (x, a, b, c) => ease(x, a, b) * (1 - ease(x, b, c));

// 步长随速度变，支撑脚从落地到离地锁在同一点。右脚落地可以故意晚一点。
function gait(p, id, stride, rightAt) {
  const { dist } = p.S;
  let w = p.S.walk;
  if (!w || w.id !== id || p.t < w.t || dist < w.dist || dist - w.dist > 2) {
    w = p.S.walk = { id, stride, phase: dist / stride, dist, step: 0, side: '', feet: {} };
  }
  const travel = dist - w.dist;
  w.stride = mix(w.stride, stride, 1 - Math.exp(-travel * 3.6));
  w.phase += travel / w.stride;
  w.t = p.t;
  w.dist = dist;
  for (const side of ['L', 'R']) {
    const clock = w.phase - (side === 'L' ? 0 : rightAt);
    const k = floor(clock);
    const f = frac(clock);
    let foot = w.feet[side];
    if (!foot || k !== foot.k) {
      if (foot) { w.step++; w.side = side; }
      foot = w.feet[side] = { k, start: dist - f * w.stride, span: w.stride };
    }
    foot.f = f;
  }
  return w;
}

// 过踝前后各有一小段向后掠过的速度，接地前就开始收脚。脚尖下压时相应抬高脚踝。
function step(p, side, support, lateral, bias, lift, toe, yaw, knee) {
  const w = p.S.walk, foot = w.feet[side], f = foot.f;
  const u = clamp((f - support) / (1 - support), 0, 1);
  const push = pulse(u, 0, .3, .91);
  const flight = sin(PI * u) ** 2;
  const pitch = toe * push;
  const from = foot.start + support * foot.span / 2;
  const to = w.dist + (1 - f + support / 2) * w.stride;
  const release = u * u * (3 - 2 * u);
  let z = mix(from, to, release) - w.dist + bias;
  if (p.m.travel != null) {
    // 过弯时身体先转，着地的脚仍踩着原来的点。急转时允许脚掌绕脚跟转，膝盖不交叉。
    const pivot = p.b.ch.modelPivot;
    if (!foot.anchor) {
      foot.anchor = pivot.localToWorld(v(lateral, 0, from - w.dist + bias));
      foot.yaw = p.m.yaw;
    }
    const planted = p.b.local(foot.anchor);
    lateral += (1 - release) * clamp(planted.x - lateral, -.064, .064);
    z += (1 - release) * clamp(planted.z - (from - w.dist + bias), -.063, .063);
    const turn = foot.yaw - p.m.yaw;
    yaw += (1 - release) * clamp(Math.atan2(sin(turn), cos(turn)), -.59, .59);
  }
  const y = .087 + .127 * pitch - .04 * pitch * pitch + lift * flight;
  p.foot(side, lateral, y, z, pitch, yaw, v(knee, 0, 1));
}

function rotated(yaw, x, y, z) {
  return v(x * cos(yaw) + z * sin(yaw), y, z * cos(yaw) - x * sin(yaw));
}

// 手肘先过，手腕和手指跟在后面。吊着的手也保留臂弯，袖管才会自然垂下。
function arm(p, side, yaw, outward, drop, advance, flex, claw, elbow) {
  const { b } = p;
  const s = side === 'L' ? 1 : -1;
  const target = b.at('upperArm' + side).add(rotated(yaw, s * outward, -drop, advance));
  // 手擦过胯骨时沿裙面外侧走，离开腰部后可以自然摆回身前。
  const hip = p.hips.position;
  const low = 1 - ease(target.y - hip.y, .112, .26);
  const edge = .207 * low * (1 - ease(Math.abs(target.z - hip.z), .1, .27));
  const lateral = s * (target.x - hip.x);
  if (lateral < edge) target.x += s * (edge - lateral);
  const pole = rotated(yaw, s * elbow, -.43, -1);
  b.limb('upperArm' + side, 'lowerArm' + side, 'hand' + side, target, pole);
  const dir = b.at('hand' + side).sub(b.at('lowerArm' + side)).normalize();
  const palm = rotated(yaw, -s, -.21, .31);
  dir.applyAxisAngle(rotated(yaw, 1, 0, 0), flex);
  b.hand(side, dir, palm);
  b.fingers(side, claw, .07 + .053 * (1 - claw));
  b.turn('thumb1' + side, .08, s * (.21 + .38 * claw), -s * .45);
}

// 掠地碎步。裆下急，头顶稳。身体慢了一拍才横摆，只有右手的几根手指攥了又放。
export function glide(p) {
  const { b, m, t, S } = p;
  const w = gait(p, 'glide', clamp(.44 + .215 * m.speed, .50, 1.06), .49);
  const a = cycle * w.phase;
  const wave = sin(1.82 * t + .7) + .38 * sin(3.03 * t);
  const turn = sin(.98 * t + .13 * cos(a - .37));
  const flick = pulse(frac(.31 * t + .37), .67, .73, .95);
  const listen = pulse(frac(.205 * t + .74), .12, .26, .55);
  const shift = .016 * sin(a - .17);
  p.hip(shift + .011 * wave, .832 - .008 * cos(2 * a - .36), -.012);
  b.turn('hips', .076, -.111 * cos(a), .039 * sin(a - .18));
  b.turn('spine', .111 + .062 * turn, .14 * cos(a - .34) + .14 * turn, .067 * wave);
  b.turn('chest', .117 + .042 * wave, -.135 * turn, -.108 * sin(a - .84) - .034 * wave);
  b.turn('shoulderL', 0, -.08 + .07 * sin(a - 1), -.187 + .074 * turn);
  b.turn('shoulderR', 0, .17, -.045);
  step(p, 'L', .51, .074, .002, .023, .13, .042, .078);
  step(p, 'R', .53, -.08, -.012, .012, .096, -.078, -.09);
  const sway = .17 * turn;
  arm(p, 'L', sway, .119 + .016 * wave, .397, -.058 + .055 * cos(a - 1.03),
    .148 + .106 * sin(2.17 * t), .25 + .086 * sin(t * 2.42), .68);
  arm(p, 'R', sway, .097, .381 - .055 * flick, .094 - .061 * cos(a - .79),
    .232 - .069 * wave, .28 + .51 * flick, .66);
  p.look(.115 + .073 * sin(1.13 * t) - .18 * flick, -.243 + .12 * turn + .065 * flick + .42 * listen);
  S.want.jaw = .09 + .07 * turn + .19 * flick;
  S.want.whisper = .28 + .15 * wave;
}

// 左肩先挤过转角，后脚擦地跟上。头只偏一次，低垂的手和下巴都不跟着脚步打拍子。
export function sidle(p) {
  const { b, m, t, S } = p;
  const w = gait(p, 'sidle', clamp(.48 + .193 * m.speed, .57, 1.08), .591);
  const a = cycle * w.phase;
  const lean = ease(t, .09, .47);
  const tilt = ease(t, .36, .53);
  const drift = sin(t * 1.64 + .5);
  const grip = pulse(t, .47, .76, 1.64);
  const bend = -1.12 - .11 * lean + .024 * drift;
  p.hip(.009 * sin(a - .23), .795 - .004 * cos(a) - .011 * lean, -.012);
  b.turn('hips', .062, -.708 - .036 * cos(a), .021 * sin(a - .21));
  b.turn('spine', .186, -.32 + .032 * cos(a - .24), -.105 - .069 * lean);
  b.turn('chest', .166 + .037 * drift, -.092 - .11 * lean, -.083);
  b.turn('shoulderL', 0, -.12, .072 + .053 * lean);
  b.turn('shoulderR', 0, .071, .109);
  step(p, 'L', .603, .077, .092, .025, .136, -.35, -.13);
  step(p, 'R', .441, -.095, -.105, .009, .073, -.57, -.52);
  arm(p, 'L', bend, .137, .432, .006 + .025 * sin(a - 1.29),
    .166 + .078 * drift, .23 + .29 * grip, .38);
  arm(p, 'R', bend, .114, .421, -.066 + .04 * drift,
    .133 + .06 * sin(t * 2.26), .32 + .09 * drift, .46);
  p.look(.194 - .129 * tilt + .019 * drift, .211 + .35 * tilt + .025 * drift);
  S.want.jaw = .094 + .183 * tilt + .056 * grip;
  S.want.whisper = .31 + .09 * drift;
}

// 俯冲疾行。重心先往前倒，脚在身下追。临扑前把左臂收回来，接扑抓的蓄力姿势。
export function rush(p) {
  const { b, m, t, S } = p;
  const speed = ease(m.speed, 1.5, 4.5);
  const w = gait(p, 'rush', 1.14 + .73 * speed, .468);
  const a = cycle * w.phase;
  const landL = pulse(w.feet.L.f, 0, .128, .34);
  const landR = pulse(w.feet.R.f, 0, .113, .32);
  const hit = landL + .79 * landR;
  const dive = ease(t, .08, .36);
  const brace = p.chase ? 1 - ease(p.dist3D, 2.5, 3.35) : 0;
  const drive = dive * (1 - brace);
  const swing = cos(a - .12);
  const twist = cos(a + .21) * (1 - .85 * brace);
  const cant = .064 * sin(3.7 * t + .22) - .085;
  p.hip(.018 * sin(a + .63), .808 - .045 * hit - .046 * drive, -.021);
  b.turn('hips', .196 + .069 * drive, -.116 * swing, .044 * sin(a));
  b.turn('spine', .207 + .158 * drive, .238 * twist, -.06 * sin(a - .34));
  b.turn('chest', .162 + .094 * drive - .033 * hit, .154 * twist, cant - .035 * swing);
  b.turn('shoulderL', 0, .128 * twist - .069, .069 + .08 * landR);
  b.turn('shoulderR', 0, .14 * twist + .079, -.043 - .083 * landL);
  const support = .38 - .098 * speed;
  step(p, 'L', support, .082, -.048, .11 + .039 * speed, .91, .047, .06);
  step(p, 'R', support + .016, -.085, -.053, .096 + .036 * speed, .81, -.067, -.075);

  // 腕沿肩下的弧线摆过，前摆时屈肘，后摆时伸长。两边的手指一边张开，一边蜷着。
  for (const side of ['L', 'R']) {
    const left = side === 'L';
    const forward = left ? -cos(a - .27) : cos(a - .39);
    const angle = (left ? .183 : -.109) + (left ? 1.107 : .88) * forward;
    const radius = .422 - (left ? .048 : .057) * ease(forward, -.6, 1);
    const spread = .086 + .03 * (1 - forward * forward) + (left ? .018 : 0);
    arm(p, side, .08 * twist, mix(spread, left ? .164 : .147, brace),
      mix(radius * cos(angle), left ? .247 : .327, brace), mix(radius * sin(angle), left ? .121 : .016, brace),
      .062 + .161 * forward, left ? .18 + .19 * landL : .43 + .11 * landR, .41);
  }
  p.look(.19 - .076 * dive + .033 * hit, mix(.18 + cant - .132 * dive, -.33, brace));
  S.want.jaw = .18 + .4 * drive + .092 * hit + .079 * speed;
  S.want.whisper = .285 - .22 * cant;
}
