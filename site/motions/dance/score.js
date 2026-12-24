// 舞谱：一支舞是一串落在拍点上的关键姿势，加一串落脚。这里把“第几拍”变成身体各处的目标，不管骨骼。
// 每个关键姿势 [拍, 姿势, 力度]。没写的部位沿用上一个姿势。力度：
//   in   从发力到到位用几拍（到位正好在拍点上）
//   hit  到位那一刻还有多快：0 是滑进去停住，2 是砸上去
//   back 过头再弹回来多少，wind 发力前先往反方向收多少
// 手用 p 写位置；脚一般由落脚表管，要悬空（提膝、踢腿、扫腿）就在姿势里写 legL/legR: { p: [外, 上, 前], a: 脚尖往下压, yaw: 脚尖往外 }，
// 从胯关节量，单位米，方向跟着胯的朝向，f: 'b' 就跟着骨盆转；写 toe 脚面就顺着小腿，绷这么多；写 null 放回落脚表。
// 发力有先后：胯先到，胸、头跟上，手最后，正好砸在拍点上（LEAD，单位是拍）。
const { sin, cos, exp, max, min, abs, PI } = Math;
const clamp = (x, a = 0, b = 1) => max(a, min(b, x));
export const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const LEAD = { hips: 0.09, chest: 0.05, head: 0.03, arms: 0, legs: 0.03 };
const STRETCH = { hips: 1.25, chest: 1.12, head: 1, arms: 1, legs: 1.1 };
export const HIT = { in: 0.36, hit: 1.3, back: 0.09, wind: 0.05 };
export const SOFT = { in: 0.9, hit: 0, back: 0, wind: 0 };

// 从 0 到 1 的一下：先收，再加速，拍点上到位，过头，弹回来
function stroke(t, f, stretch) {
  const d = f.in * stretch;
  if (t >= 0) {
    if (!f.back) return 1;
    const w = f.hit > 0.05 ? f.hit / d / f.back * 0.62 : 9;
    return 1 + f.back * 1.6 * exp(-t * 5.5) * sin(min(w, 26) * t) * exp(-t * min(w, 26) * 0.18);
  }
  const u = 1 + t / d, m = f.back ? f.hit : 0;
  if (u <= 0) {
    if (!f.wind) return 0;
    const k = -t - d, r = d * 0.9;          // 预备：越靠近发力越深
    return k > r ? 0 : -f.wind * sin(PI * (1 - k / r) / 2) ** 2;
  }
  const s = (3 - m) * u * u + (m - 2) * u * u * u;
  return -f.wind * (1 - smooth(u / 0.45)) + s;
}

const HAND = { f: 'c', p: [0.16, -0.82, 0.2], e: [0.5, -0.6, -0.7], d: null, n: null, g: 'loose' };
export const STAND = {
  w: 0, x: 0, z: 0, y: -0.03, hp: 0, hy: 0, hr: 0, cp: 0, cy: 0, cr: 0, np: 0, ny: 0, nr: 0, turn: 0, tw: 0,
  bx: 0, bz: 0, prop: 0, on: 0,          // 手撑地：身子往哪倒、是不是挂在手上、重心在哪只手（body.js 的 hang）
  upL: 0, fwL: 0, upR: 0, fwR: 0, heelL: 0, heelR: 0, kneeL: 0, kneeR: 0,
  smile: 0.35, mouth: 0, lid: 0, brow: 0, eyes: 1,
  L: HAND, R: HAND, legL: null, legR: null,
};
const PART = {
  hips: ['w', 'x', 'z', 'y', 'hp', 'hy', 'hr', 'turn', 'heelL', 'heelR', 'kneeL', 'kneeR', 'bx', 'bz', 'prop', 'on'],
  chest: ['cp', 'cy', 'cr', 'upL', 'fwL', 'upR', 'fwR'],
  head: ['np', 'ny', 'nr', 'smile', 'mouth', 'lid', 'brow', 'eyes'],
};
const FLIP = new Set(['w', 'x', 'bx', 'on', 'hy', 'hr', 'turn', 'cy', 'cr', 'ny', 'nr']);
// 左右对调。手的坐标本来就按“往外、往上、往前”写，换只手就行
export function mirror(pose) {
  const out = {};
  for (const [k, v] of Object.entries(pose)) {
    const side = /[LR]$/.test(k) ? k.slice(0, -1) + (k.endsWith('L') ? 'R' : 'L') : k;
    out[side] = FLIP.has(k) ? -v : v;
  }
  return out;
}
export const mirrorSteps = (steps) => steps.map(([t, side, x, z, yaw, o]) => [t, side === 'L' ? 'R' : 'L', x, z, yaw, o]);
export const shift = (list, by) => list.map(([t, ...rest]) => [t + by, ...rest]);

// 转到 turn（弧度）、两脚离中线 wide、脚尖外撇 out 时，这只脚落在哪
export function stand(t, side, turn, wide, out = 0.16, fore = 0, o) {
  const s = side === 'L' ? 1 : -1, x = wide * s, c = cos(turn), n = sin(turn);
  return [t, side, (x * c + fore * n) * s, fore * c - x * n, turn * s + out, o];
}

// 一支舞：beats 一遍几拍；keys 关键姿势；steps 落脚 [拍, 脚, 往外, 往前, 脚尖往外, {d 迈几拍, h 抬多高, toe 空中脚尖往下压多少, reach 空中往前踢多远, ball 踩着前掌转不离地}]；
// flow：不停顿的连续动作，[起拍, 止拍, 进出各化几拍, 拍 => 姿势]，盖在关键姿势上面。
// 转着身子站的时候用 stand() 算两只脚；laps：一遍下来往她左边净转几整圈（最后一个姿势和最后的落脚要写到转完的角度）；
// groove(拍) 返回叠在上面的律动（同名字段相加）。
const TAU = PI * 2, BALL = 0.11;          // 脚踝到前掌
export function score({ beats, keys, steps, groove, flow = [], laps = 0, ...rest }) {
  keys = [...keys].sort((a, b) => a[0] - b[0]);
  let pose = STAND;
  const full = [];
  for (let pass = 0; pass < 2; pass++) {          // 走两遍，第一个姿势没写的部位接上一遍的最后一个
    full.length = 0;
    for (const [t, p, force] of keys) {
      const next = { ...pose, ...p };
      for (const s of ['L', 'R']) if (p[s]) next[s] = { ...HAND, ...p[s] };
      pose = next;
      full.push({ t, pose, force: { ...HIT, ...force } });
    }
  }
  const line = [-1, 0, 1].flatMap((n) => full.map((k) => ({ ...k, t: k.t + n * beats, pose: laps ? { ...k.pose, turn: k.pose.turn + n * laps * TAU } : k.pose })));
  const feet = {};
  for (const side of ['L', 'R']) {
    const own = steps.filter((s) => s[1] === side).sort((a, b) => a[0] - b[0]);
    feet[side] = [-1, 0, 1].flatMap((n) => own.map(([t, , x, z, yaw = 0.12, o = {}]) => ({ t: t + n * beats, x, z, yaw: yaw + n * laps * TAU * (side === 'L' ? 1 : -1), d: 0.45, h: 0.07, toe: 0.35, reach: 0, ...o })));
  }
  const lifts = flow.length > 0 || full.some((k) => k.pose.legL || k.pose.legR);
  // end：跳到第几拍就完，那一拍和以后的姿势、落脚不提前发力，停在最后一个姿势上
  function weights(t, part, end) {
    const out = [], s = line.map((k) => {
      if (k.t > end - 0.01) return 0;
      const at = t - k.t + (k.force.lead?.[part] ?? LEAD[part]);
      return at > 5 ? 1 : at < -k.force.in * 2.6 ? 0 : stroke(at, k.force, STRETCH[part]);
    });
    s[0] = 1;
    for (let i = 0; i < line.length; i++) {
      const w = s[i] - (s[i + 1] ?? 0);
      if (abs(w) > 1e-5) out.push([line[i].pose, w]);
    }
    return out;
  }
  function foot(side, t, end) {
    const list = feet[side];
    let i = list.length - 1;
    while (i > 0 && (list[i].t - list[i].d > t || list[i].t > end - 0.01)) i--;
    const b = list[i], a = list[i - 1] || b, u = clamp(1 - (b.t - t) / b.d);
    const k = u * u * u * (u * (u * 6 - 15) + 10), mix = (p, q) => p + (q - p) * k;
    if (b.ball) {                       // 前掌钉着，脚跟绕它转
      const yaw = mix(a.yaw, b.yaw), at = (s) => [s.x + BALL * sin(s.yaw), s.z + BALL * cos(s.yaw)], p = at(a), q = at(b);
      return { x: mix(p[0], q[0]) - BALL * sin(yaw), z: mix(p[1], q[1]) - BALL * cos(yaw), yaw, y: 0, pitch: 0, air: 0 };
    }
    const air = u > 0 && u < 1 ? sin(PI * u ** 0.85) : 0;
    return { x: mix(a.x, b.x), z: mix(a.z, b.z) + b.reach * air ** 1.5, yaw: mix(a.yaw, b.yaw), y: b.h * air, pitch: air * b.toe * (b.toe > 0 ? 1 - u * 0.75 : 1), air };
  }
  function sample(t, end = Infinity) {
    const lap = Math.floor(t / beats) * beats;
    t -= lap; end -= lap;
    const p = { hands: weights(t, 'arms', end), legs: lifts ? weights(t, 'legs', end) : [], L: foot('L', t, end), R: foot('R', t, end) };
    for (const part in PART) {
      const ws = weights(t, part, end);
      for (const k of PART[part]) p[k] = ws.reduce((s, [pose, w]) => s + pose[k] * w, 0);
    }
    for (const [a, b, fade, at] of flow) {
      const k = smooth((t - a) / fade) * (1 - smooth((t - b + fade) / fade));
      if (k <= 0) continue;
      const q = { ...STAND, ...at(t) };
      for (const part in PART) for (const f of PART[part]) p[f] += (q[f] - p[f]) * k;
      for (const l of ['hands', 'legs']) p[l] = [...p[l].map(([o, w]) => [o, w * (1 - k)]), [q, k]];
    }
    const g = groove?.(t, p);
    if (g) for (const k in g) p[k] += g[k];
    return p;
  }
  return { beats, sample, keys: full, steps, ...rest };
}

// 离地。hold：t0 拍抬起、t1 拍落回，中间停在上面；hop：t0 到 t1 一个抛物线。都返回 0 到 1，在 groove 里用
export const hold = (t, t0, t1, up = 0.35, down = 0.3) => smooth((t - t0) / up) * smooth((t1 - t) / down);
export const hop = (t, t0, t1) => { const u = clamp((t - t0) / (t1 - t0)); return 4 * u * (1 - u); };
// 把一只脚（sample 里的 p.L / p.R）抬离地面 k 成，x 往外、y 往上、z 往前，pitch 脚尖往下压
export function lift(foot, k, { x = 0, y = 0, z = 0, yaw = 0, pitch = 0 }) {
  if (k <= 0) return;
  foot.x += x * k; foot.y += y * k; foot.z += z * k; foot.yaw += yaw * k; foot.pitch += pitch * k;
  foot.air = max(foot.air, min(1, k * 4));
}
