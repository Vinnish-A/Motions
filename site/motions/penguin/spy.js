// 拷打隐形女特务。先举着两只翅膀眯眼左右晃三下，突然侧过身，一只手捂嘴、一只手背在后面，
// 肚子一下一下往前顶，每下两帧到位；顶到第三下忽然定住一秒，再接着顶。
import { act, ARM, both, EASE, PENG, plank, ramp, smooth, SNAP, WHIP } from './stance.js';

const SWAY = 0.3, TURN = 1.45, BEAT = 0.25, STOP = TURN + 3 * BEAT, GO = STOP + 1.0, MORE = 6, END = GO + MORE * BEAT + 0.1;
const cheer = (s) => ({ ...PENG, ...plank(s * 0.1), x: s * 0.04, hr: s * 0.1, hy: s * 0.1, cr: -s * 0.05, nr: s * 0.12, y: -0.02, np: -0.04, ...both({ ...ARM.out, p: [0.78, 0.56, 0] }), upL: 0.12, upR: 0.12 });
const hush = { f: 'h', p: [0.05, -0.03, 0.15], e: [0.5, -1, 0], d: [-0.45, 0.85, -0.1], n: [-0.3, 0, -1], g: 'loose' };
const SIDE = { ...PENG, hy: -1.0, cy: -0.95, ny: -0.78, R: hush, L: ARM.hip };
const thrust = { ...SIDE, z: 0.09, x: -0.12, y: -0.07, hp: -0.52, cp: -0.26, np: 0.06, kneeL: 0.1, kneeR: 0.1 };
const cock = { ...SIDE, z: -0.05, x: 0.08, y: -0.045, hp: 0.44, cp: 0.22, np: 0.12 };
const FAST = { ...SNAP, in: 0.07, back: 0.02 };
const beats = (t0, n) => Array.from({ length: n }, (_, i) => [[t0 + i * BEAT - 0.11, cock, FAST], [t0 + i * BEAT, thrust, FAST]]).flat();

export default act({
  code: 'P06', id: 'penguin_spy', zh: '拷打隐形女特务', dur: END + 0.4, cues: { cheer: SWAY, turn: TURN, freeze: STOP, go: GO },
  keys: [
    [0, PENG], [SWAY, cheer(-1), WHIP], ...[1, -1, 1, -1, 1].map((s, i) => [SWAY + 0.2 * (i + 1), cheer(s), { ...SNAP, in: 0.12 }]),
    ...beats(TURN, 4), ...beats(GO, MORE), [END + 0.25, PENG, EASE],
  ],
  groove: (t) => (t < TURN - 0.2 && t > SWAY ? { y: 0.02 * Math.cos((t - SWAY) / 0.2 * 2 * Math.PI) } : null),
  face(t) { const joy = smooth(ramp(t, SWAY - 0.1, SWAY)) * (1 - smooth(ramp(t, END, END + 0.2))); return { Fcl_EYE_Joy: joy, Fcl_MTH_Fun: 0.35 * joy }; },
});
