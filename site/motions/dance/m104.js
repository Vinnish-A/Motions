// M104 统治级 T-Pose。两臂唰地撑平，人就钉死了，直勾勾盯着你。中间只有头歪一下、再歪回来；
// 最后胳膊直挺挺落下，隔一拍又撑平。没有任何律动，不眨眼。
import { score } from './score.js';

const SNAP = { in: 0.24, hit: 2, back: 0.025, wind: 0.02, lead: { hips: 0, chest: 0, head: 0 } }, TILT = { in: 0.16, hit: 1, back: 0.04, wind: 0 }, FALL = { in: 0.5, hit: 1.6, back: 0.03, wind: 0 };
const flat = { f: 'c', p: [1, 0, 0], e: [0, 0, -1], d: [1, 0, 0], n: [0, -1, 0], g: 'blade' }, down = { f: 'c', p: [0.27, -0.96, 0.04], e: [0.3, 0, -1], d: [0.12, -1, 0.03], n: [-1, 0, 0], g: 'blade' };
const stiff = { w: 0, x: 0, z: 0, y: -0.008, hp: 0, hr: 0, hy: 0, cp: 0, cr: 0, cy: 0, np: 0.03, ny: 0, nr: 0, upL: 0, upR: 0, smile: 0, mouth: 0, lid: 0, brow: 0, eyes: 2 };
export default score({
  code: 'M104', beats: 16,
  keys: [
    [0, { ...stiff, L: flat, R: flat }, SNAP], [8, { nr: 0.3, np: 0.06 }, TILT], [12, { nr: 0, np: 0.03 }, TILT],
    [14, { L: down, R: down }, FALL],
  ],
  steps: [[0, 'L', 0.084, 0, 0.05, { h: 0, d: 0.01 }], [0, 'R', 0.084, 0, 0.05, { h: 0, d: 0.01 }]],
});
