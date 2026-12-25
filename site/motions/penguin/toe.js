// 磕到甲沟炎了。脚尖一磕，整个人往后弹起来，一只翅膀捂着头顶，一只挡着脸，脚耷拉着，在半空定住快两秒；然后直直地往下掉，穿过地板没了。
// 原片到这儿就完了。她还得接着站在这儿，所以空一会儿，从原地一下冒出来，直挺挺站好，像什么都没发生。
import { act, clamp, EASE, footing, PENG, plank, ramp, smooth, SNAP } from './stance.js';

const HIT = 0.62, UP = HIT + 0.17, DROP = UP + 1.75, GONE = DROP + 0.62, POP = GONE + 0.55, END = POP + 1.1;
const RISE = 0.1, DEEP = 2.3;
const { sin, PI } = Math;
const top = { f: 'h', p: [0.02, 0.215, 0.03], e: [1, 0.3, 0.1], d: [-0.95, 0.1, 0.1], n: [0, -1, 0], g: 'flat' };
const eyes = { f: 'h', p: [0.05, 0.035, 0.155], e: [1, -0.25, 0.1], d: [-0.95, 0.2, 0], n: [0, 0, -1], g: 'flat' };
// 悬着的脚：耷拉着，外八
const dangle = (k) => ({ p: [0.01, -0.62 + k, 0.14 - k * 0.6], a: 0.8, yaw: 0.5 });
const air = { ...PENG, ...plank(0.08, -0.16), hy: -0.35, cy: -0.4, ny: -0.25, hp: -0.1, cp: -0.16, np: -0.12, nr: 0.2, upL: 0.2, upR: 0.35, R: top, L: eyes, legL: dangle(0.05), legR: dangle(0), eyes: 2 };

const base = act({
  code: 'P09', id: 'penguin_toe', zh: '磕到甲沟炎了', dur: END, cues: { hit: HIT, up: UP, drop: DROP, gone: GONE, pop: POP },
  keys: [[0, PENG], [HIT, { ...PENG, y: -0.1, hp: 0.16, cp: 0.2, np: 0.16 }], [UP, air, { ...SNAP, in: 0.13 }], [GONE + 0.12, { ...PENG, legL: null, legR: null, eyes: 2 }], [END - 0.1, PENG, EASE]],
  steps: [[0.4, 'R', 0.078, 0.14, 0.4, { d: 0.18, h: 0.05 }], [UP - 0.02, 'R', 0.078, 0, 0.6, { d: 0.1, h: 0 }]],
  face(t) { const ow = smooth(ramp(t, HIT, HIT + 0.05)) * (1 - smooth(ramp(t, GONE, GONE + 0.05))); return { Fcl_MTH_O: 0.8 * ow, Fcl_BRW_Sorrow: ow, Fcl_EYE_Surprised: 0.7 * ow }; },
});
// 整个人离地多高：弹起来，定住，自由落体，再冒出来
function height(t) {
  if (t < UP) return RISE * (1 - (1 - ramp(t, UP - 0.13, UP)) ** 2);
  if (t < DROP) return RISE + 0.012 * sin(PI * 2 * (t - UP) / 0.9);
  if (t < GONE) return RISE - (RISE + DEEP) * ramp(t, DROP, GONE) ** 2;
  if (t < POP - 0.12) return -DEEP;
  const u = ramp(t, POP - 0.12, POP);
  return -DEEP * (1 - u) + 0.06 * sin(PI * clamp((t - POP) / 0.14));
}
export default {
  ...base,
  sample(t) {
    const p = base.sample(t), h = height(t);
    if (t > UP - 0.13 && t < POP + 0.14) { p.y += h; for (const s of ['L', 'R']) p[s] = { ...footing(), y: h, air: 1 }; }
    return p;
  },
};
