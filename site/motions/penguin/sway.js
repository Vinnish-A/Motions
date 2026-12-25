// 左右摇摆（你是凑企鹅）。先张着嘴愣一下，然后一边一下地晃：两帧甩到一边，钉三帧，过中间那一下往下一蹲。
// 晃到哪边，那边的翅膀就甩出去，另一边的翅膀兜在肚子前。最后一蹦，歪着身子眯眼笑，抬一只手一翘一翘。
import { hop, lift } from '../dance/score.js';
import { act, ARM, both, EASE, OUT, PENG, plank, ramp, smooth, SNAP, WIDE, wing } from './stance.js';

const T0 = 0.8, HALF = 0.19, N = 13, WAVE = T0 + N * HALF + 0.12, FLICK = 0.17, END = WAVE + 2.5;
const { sin, PI, exp } = Math;
const to = (s) => ({   // s 是 1：甩到她左边
  ...PENG, ...plank(s * 0.12), x: s * 0.03, hy: s * 0.1, cy: -s * 0.34, cr: -s * 0.1, ny: -s * 0.16, nr: -s * 0.2, np: 0.03, eyes: 2,
  [s > 0 ? 'L' : 'R']: ARM.belly, [s > 0 ? 'R' : 'L']: ARM.low, [s > 0 ? 'heelR' : 'heelL']: 0.45,
});
const cheer = { ...PENG, ...plank(-0.1), hy: -0.3, cy: -0.42, cr: -0.12, x: 0.03, ny: -0.08, nr: -0.24, np: -0.05, upR: 0.12, heelL: 0.3, R: { ...ARM.flick, p: [0.6, 0.12, 0.28] }, L: wing };
const flap = { ...ARM.flick, p: [0.6, 0.12, 0.28] }, flick = { ...flap, d: [0.95, 0.1, 0.25], n: [0.1, -0.9, 0.5] };

export default act({
  code: 'P03', id: 'penguin_sway', zh: '左右摇摆（你是凑企鹅）', dur: END + 0.4, cues: { sway: T0, cheer: WAVE },
  keys: [
    [0, { ...PENG, eyes: 2 }], [0.12, { ...PENG, eyes: 2, np: -0.06, cp: -0.08 }],
    ...Array.from({ length: N }, (_, i) => [T0 + i * HALF, to(i % 2 ? 1 : -1), { ...SNAP, in: 0.075, back: 0.02 }]),
    [WAVE, cheer, { ...SNAP, in: 0.12 }],
    ...Array.from({ length: 7 }, (_, i) => [WAVE + 0.2 + i * FLICK, { R: i % 2 ? flap : flick }, { ...SNAP, in: 0.07, back: 0 }]),
    [WAVE + 1.9, { R: flick }, { ...SNAP, in: 0.07, back: 0 }], [WAVE + 2.07, { R: flap }, { ...SNAP, in: 0.07, back: 0 }],
    [END + 0.25, { ...PENG, ...both(wing) }, EASE],
  ],
  groove(t, p) {
    const i = Math.round((t - T0) / HALF + 0.5), mid = T0 + (i - 0.5) * HALF - 0.02, duck = i >= 0 && i <= N ? exp(-(((t - mid) / 0.045) ** 2)) : 0;
    const up = hop(t, WAVE - 0.2, WAVE + 0.02);
    for (const side of ['L', 'R']) lift(p[side], up, { y: 0.05, pitch: 0.4 });
    return { y: -0.075 * duck + 0.06 * up - 0.05 * exp(-(((t - WAVE - 0.05) / 0.05) ** 2)), np: 0.2 * duck, hp: 0.05 * duck };
  },
  face(t) {
    const ask = t < T0 ? smooth(ramp(t, 0.05, 0.12)) * (1 - smooth(ramp(t, T0 - 0.12, T0))) : 0, joy = smooth(ramp(t, WAVE - 0.1, WAVE)) * (1 - smooth(ramp(t, END, END + 0.2)));
    return { Fcl_MTH_O: 0.55 * ask, Fcl_EYE_Joy: joy, Fcl_MTH_Fun: 0.5 * joy };
  },
});
