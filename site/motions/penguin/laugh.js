// 唐笑接 hey?。人站着不动，眯着眼抿嘴笑，脑袋一下一下地点；忽然整个人拧到一边，钉住，再一下拧回来，头歪到另一边。
// 笑到一半脸一收，直挺挺站住，张着嘴愣在那儿，脑袋一格一格地往两边歪：hey?
import { act, EASE, PENG, plank, ramp, smooth, SNAP } from './stance.js';

const NOD = 0.7, TURN = 1.35, BACK = 1.95, HEY = 2.75, END = 4.55;
const FAST = { ...SNAP, in: 0.08 };
const grin = { ...PENG, np: 0.1, nr: 0.1, cp: 0.02, upL: 0.06, upR: 0.06 };

export default act({
  code: 'P08', id: 'penguin_laugh', zh: '唐笑，接 hey?', dur: END + 0.4, cues: { grin: 0.3, turn: TURN, back: BACK, hey: HEY },
  keys: [
    [0, PENG], [0.3, grin, FAST], [NOD, { np: 0.26, nr: -0.14 }, FAST], [NOD + 0.17, { np: 0.06, nr: -0.1 }, FAST], [NOD + 0.34, { np: 0.26, nr: 0.16 }, FAST],
    [TURN, { ...grin, ...plank(-0.08), hy: -0.5, cy: -0.85, ny: -0.55, nr: -0.26, np: 0.02, heelL: 0.3 }, FAST],
    [BACK, { ...grin, ...plank(0.05), hy: 0.04, cy: 0.1, ny: 0.06, nr: 0.32, np: 0.05 }, FAST], [BACK + 0.4, { nr: 0.24, np: 0.18 }, FAST], [BACK + 0.55, { nr: 0.32, np: 0.05 }, FAST],
    [HEY, { ...PENG, y: 0, cp: -0.1, np: -0.1, eyes: 2 }, { ...SNAP, in: 0.12 }],
    [HEY + 0.6, { ny: -0.14, nr: 0.12 }, FAST], [HEY + 1.05, { ny: 0.16, nr: -0.2 }, FAST], [END + 0.25, PENG, EASE],
  ],
  groove: (t) => { const k = smooth(ramp(t, 0.3, 0.4)) * (1 - smooth(ramp(t, HEY - 0.15, HEY - 0.05))), u = Math.max(0, Math.sin(2 * Math.PI * t / 0.17)); return { upL: 0.05 * u * k, upR: 0.05 * u * k, y: 0.004 * u * k }; },
  face(t) {
    const joy = smooth(ramp(t, 0.2, 0.3)) * (1 - smooth(ramp(t, HEY - 0.12, HEY - 0.04))), hey = smooth(ramp(t, HEY - 0.06, HEY)) * (1 - smooth(ramp(t, END, END + 0.2)));
    return { Fcl_EYE_Joy: joy, Fcl_MTH_Fun: 0.9 * joy, Fcl_MTH_O: 0.6 * hey, Fcl_EYE_Surprised: 0.6 * hey, Fcl_BRW_Surprised: 0.5 * hey };
  },
});
