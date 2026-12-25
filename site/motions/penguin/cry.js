// 糖哭。仰头憋着，猛地往前一折，两只翅膀收在下巴底下，一抽一抽地哭：第一下抽得最深，后面越来越碎。
import { act, both, EASE, PENG, PRESS, ramp, smooth, SNAP, WHIP } from './stance.js';

const BACK = 0.4, FOLD = 1.14, DEEP = 2.0, END = 4.9, SOB = 0.24;
const { sin, PI, max } = Math;
const SIDE = -0.75;       // 侧过去哭，脸看得见
const drop = { f: 'c', p: [0.36, -0.86, -0.2], e: [0.2, -0.4, -1], d: [0.6, -0.7, -0.3], n: [-0.5, -0.85, 0], g: 'flat' };
// 两只翅膀尖收到下巴底下
const veil = { f: 'h', p: [0.06, -0.075, 0.15], e: [0.7, -1, 0.1], d: [-0.4, 0.88, 0.25], n: [-0.2, 0.2, -1], g: 'loose' };
const reared = { ...PENG, bz: -0.08, z: 0.03, hy: SIDE * 0.8, cy: SIDE, ny: SIDE * 0.8, hp: -0.12, cp: -0.38, np: -0.95, nr: 0.22, ...both(drop) };
const folded = { ...PENG, y: -0.12, z: -0.1, hy: SIDE * 0.8, cy: SIDE, ny: SIDE * 1.05, nr: 0, hp: 0.55, cp: 1.05, np: 1.2, kneeL: -0.2, kneeR: -0.1, fwL: 0.3, fwR: 0.3, ...both(veil) };

export default act({
  code: 'P07', id: 'penguin_cry', zh: '糖哭', dur: END + 0.45, cues: { rear: BACK, fold: FOLD, deep: DEEP },
  keys: [[0, PENG], [BACK, reared, WHIP], [FOLD, folded, { ...WHIP, in: 0.2 }], [DEEP, { y: -0.2, cp: 1.25, np: 1.4, hp: 0.65 }, { ...PRESS, in: 0.16 }], [DEEP + 0.5, { y: -0.12, cp: 1.0, np: 1.12, hp: 0.52 }, { ...PRESS, in: 0.4 }], [END + 0.3, PENG, EASE]],
  groove(t) {
    if (t < FOLD + 0.1 || t > END - 0.1) return null;
    // 抽：上得快，落得慢
    const u = ((t - FOLD - 0.1) / SOB) % 1, k = (u < 0.3 ? smooth(u / 0.3) : 1 - smooth((u - 0.3) / 0.7)) * max(0.45, 1 - 0.13 * (t - FOLD)) * smooth((END - 0.1 - t) / 0.2);
    return { cp: -0.1 * k, np: -0.14 * k, y: 0.025 * k, upL: 0.16 * k, upR: 0.16 * k, cr: 0.03 * sin(PI * t / SOB) * k };
  },
  face(t) {
    const hold = smooth(ramp(t, 0.25, BACK)) * (1 - smooth(ramp(t, END, END + 0.25)));
    return { Fcl_EYE_Sorrow: 0.5 * hold, Fcl_BRW_Sorrow: hold, Fcl_MTH_Sorrow: hold, Fcl_EYE_Close: hold * smooth(ramp(t, FOLD - 0.1, FOLD)) };
  },
});
