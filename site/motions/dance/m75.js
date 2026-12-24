// M75 Waacking 接 Vogue。胳膊从肩后面甩出去、再从肩上甩回来，左右轮着抽，胯跟着一步一扭；双臂齐甩两圈，
// 突然定住：一只手横在额头上，一只手横在下巴下面，把脸框起来。换边、换框，一拍一个，中间不拖。
import { mirror, score } from './score.js';

const WHIP = { in: 0.4, hit: 1.5, back: 0.05, wind: 0 }, COIL = { in: 0.42, hit: 0, back: 0, wind: 0 }, FREEZE = { in: 0.24, hit: 2, back: 0.06, wind: 0.05 }, TICK = { in: 0.26, hit: 1.2, back: 0.1, wind: 0 };
const cool = { smile: 0.15, mouth: 0, lid: 0.18, brow: 0, eyes: 1 };
// 甩出去的胳膊伸直在斜下方，收回来的手翻过肩膀搭到背后
const out = { f: 'c', p: [0.86, -0.3, 0.36], e: [0, -1, -0.3], n: [0, -0.4, 1], g: 'flat' };
const over = { f: 'c', p: [0.3, 0.5, -0.14], e: [0.7, 0.1, 0.7], g: 'flat' };
const front = { f: 'c', p: [0.62, 0.3, 0.6], e: [1, 0.1, 0], g: 'flat' };
// 左手甩出去，右手翻过肩；重心压左脚，胯往左顶
const waack = {
  ...cool, turn: 0, w: 0.8, x: 0.025, z: 0, y: -0.07, hp: 0, hr: 0.2, hy: 0.18, cp: -0.04, cr: -0.1, cy: 0.26, np: 0.02, ny: 0.25, nr: 0.1, heelL: 0, heelR: 0.4, kneeL: 0, kneeR: -0.16, upL: 0.02, upR: 0.2, fwL: 0, fwR: 0, L: out, R: over,
};
const lash = (flip, y) => flip({ ...waack, y });
const both = (g, more) => ({ ...waack, w: 0, hr: 0, hy: 0, cr: 0, cy: 0, ny: 0, nr: 0, heelR: 0, kneeR: 0, upL: 0.18, upR: 0.18, L: g, R: g, ...more });
const id = (p) => p;
// 相框：右手横在额头上，左手横在下巴底下，手指都平着
const frame = {
  ...cool, w: -0.85, x: -0.02, z: 0, y: -0.1, hp: 0, hr: -0.2, hy: -0.1, cp: -0.05, cr: 0.12, cy: 0.06, np: -0.03, ny: 0, nr: -0.05, heelL: 0.42, heelR: 0, kneeL: -0.12, kneeR: 0, upL: 0.04, upR: 0.2, fwL: 0.1, fwR: 0.1,
  R: { f: 'h', p: [0.13, 0.165, 0.12], e: [1, 0.1, 0], d: [-1, 0, 0.05], n: [0, 0.1, 1], g: 'blade' }, L: { f: 'h', p: [0.13, -0.05, 0.13], e: [1, -0.1, 0], d: [-1, 0, 0.05], n: [0, -1, 0], g: 'blade' },
};
// 方框：右手从头顶横过去，左小臂竖在脸边
const box = {
  ...frame, cr: 0.04, nr: 0.1, ny: 0.3, np: -0.08, cy: -0.15,
  R: { f: 'h', p: [0.05, 0.285, 0.04], e: [1, 0.3, 0], d: [-1, 0, 0.05], n: [0, 0.2, 1], g: 'blade' }, L: { f: 'h', p: [0.2, 0.09, 0.05], e: [1, -1, 0.1], d: [0, 1, 0], n: [0, 0, 1], g: 'blade' },
};
const last = { ...frame, y: -0.17, w: -0.95, hr: -0.22, cp: -0.14, np: -0.16, ny: 0.32, nr: 0.12, cy: -0.2, L: { f: 'b', p: [0.17, 0.08, 0.05], e: [1, 0, -0.5], d: [-0.6, -0.5, 0.6], g: 'flat' } };
const bent = { f: 'c', p: [0.5, 0.05, 0.4], e: [1, -0.4, -0.2], g: 'flat' };
export default score({
  code: 'M75', beats: 16,
  keys: [
    [0, lash(id, -0.07), WHIP], [0.5, lash(mirror, -0.05), WHIP], [1, { y: -0.1 }, TICK], [1.5, lash(id, -0.06), WHIP], [2, lash(mirror, -0.07), WHIP], [2.5, lash(id, -0.05), WHIP], [3, lash(mirror, -0.1), WHIP],
    [3.5, both(over, { y: -0.03 }), COIL], [4, both(out, { y: -0.14, cp: 0.08 }), WHIP], [4.5, both(over, { y: -0.03, cp: -0.08 }), COIL], [5, both(out, { y: -0.14, cp: 0.08 }), WHIP], [5.45, both(over, { y: -0.03, cp: -0.08 }), COIL],
    [6, { ...box, y: -0.12 }, FREEZE], [7, { y: -0.15, ny: -0.1, nr: -0.05 }, TICK], [7.62, both(bent, { y: -0.05 }), COIL],
    [8, frame, FREEZE], [8.62, both(bent, { y: -0.05 }), COIL], [9, mirror(frame), FREEZE], [9.62, both(bent, { y: -0.05 }), COIL], [10, box, FREEZE], [10.62, both(bent, { y: -0.05 }), COIL], [11, mirror(box), FREEZE],
    [11.5, lash(mirror, -0.05), COIL], [12, lash(id, -0.08), WHIP], [12.5, lash(mirror, -0.05), WHIP], [13, lash(id, -0.09), WHIP], [13.5, both(over, { y: -0.03, cp: -0.08, L: { ...out, p: [0.8, 0.1, 0.4] } }), COIL],
    [14, last, FREEZE], [15, { ny: -0.05, np: -0.06, nr: -0.08, y: -0.185 }, TICK], [15.5, both(out, { y: -0.05 }), COIL],
  ],
  steps: [
    [0, 'L', 0.17, 0.04, 0.2, { d: 0.42 }], [0.5, 'R', 0.15, 0, 0.2, { d: 0.4, h: 0.05 }], [1.5, 'L', 0.17, 0, 0.2, { d: 0.4, h: 0.05 }], [2, 'R', 0.17, 0.04, 0.2, { d: 0.4 }], [2.5, 'L', 0.15, 0, 0.2, { d: 0.4, h: 0.05 }], [3, 'R', 0.18, 0, 0.2, { d: 0.4 }],
    [4, 'L', 0.2, 0, 0.3, { d: 0.4 }], [6, 'L', 0.24, 0.04, 0.4, { d: 0.36, h: 0.05 }], [8, 'L', 0.2, 0.06, 0.35, { d: 0.32, h: 0.05 }], [9, 'R', 0.21, 0.06, 0.35, { d: 0.32, h: 0.06 }], [9, 'L', 0.18, 0, 0.2, { d: 0.32, h: 0.03 }], [10, 'L', 0.22, 0.05, 0.4, { d: 0.32, h: 0.05 }], [11, 'R', 0.2, 0, 0.3, { d: 0.32, h: 0.04 }],
    [12, 'L', 0.17, 0, 0.2, { d: 0.4, h: 0.06 }], [12.5, 'R', 0.17, 0.02, 0.2, { d: 0.4, h: 0.06 }], [14, 'L', 0.27, 0.05, 0.45, { d: 0.4, h: 0.06 }],
  ],
});
