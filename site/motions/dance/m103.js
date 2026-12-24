// M103 捧腹大笑。先拿手捂着嘴憋住，一下折下去：左手捂肚子，右手直直指着人笑；笑到拍大腿，跺脚，
// 仰头笑出来，再指过来，最后喘匀了。动得少，看的是定住以后肩膀那一抖一抖。
import { score } from './score.js';

const FOLD = { in: 0.36, hit: 1.6, back: 0.06, wind: 0.09 }, SLAP = { in: 0.36, hit: 1.6, back: 0.05, wind: 0 }, UP = { in: 0.4, hit: 0, back: 0, wind: 0 }, SLOW = { in: 0.85, hit: 0.2, back: 0.02, wind: 0 };
const belly = { f: 'b', p: [0.03, 0.13, 0.2], e: [1, -0.4, 0.1], d: [-1, 0.05, 0], n: [0, 0, -1], g: 'flat' };
const you = { f: 's', p: [0.12, -0.02, 0.96], e: [0.7, -1, 0], d: [-0.08, 0.06, 1], n: [-0.3, -1, 0], g: 'point' };
const breath = { w: 0.1, x: 0, z: 0, y: -0.02, hp: 0, hr: 0, hy: 0, cp: -0.14, cr: 0, cy: 0, np: -0.12, ny: 0, nr: 0, upL: 0.24, upR: 0.24, fwL: 0, fwR: 0, kneeL: 0, kneeR: 0, heelL: 0, heelR: 0, smile: 0.5, mouth: 0, lid: 0, L: { ...belly, p: [0.06, 0.26, 0.2] }, R: { f: 'h', p: [0.1, -0.06, 0.16], e: [1, -0.7, 0], d: [-0.85, 0.5, 0.05], n: [-0.15, 0, -1], g: 'flat' } };
const point = { w: 0.45, y: -0.14, z: -0.05, hp: 0.3, hr: 0.04, cp: 0.56, cy: 0.22, cr: 0.08, np: 0.02, nr: 0.12, ny: 0, upL: 0.1, upR: 0.1, fwR: 0.2, kneeL: 0.05, kneeR: 0.08, smile: 1, mouth: 1, L: belly, R: you };
// 弯到底拍右大腿
const raise = { y: -0.17, w: -0.3, z: -0.07, hp: 0.4, cp: 0.72, cy: -0.05, cr: 0.03, np: 0.28, nr: 0.05, lid: 0.8, fwR: 0, R: { f: 's', p: [0.36, -0.5, 0.62], e: [0.9, 0, -0.6], d: [-0.2, -0.1, 1], n: [-0.2, -1, 0], g: 'flat' } };
const slap = { y: -0.21, cp: 0.76, R: { f: 'b', p: [0.16, -0.05, 0.31], e: [1, 0.3, -0.7], d: [-0.25, -0.35, 0.9], n: [-0.2, -1, -0.3], g: 'flat' } };
const roar = { w: 0.2, y: -0.09, z: 0.03, hp: -0.12, cp: -0.3, cy: 0, cr: 0.05, np: -0.44, nr: -0.1, lid: 0.85, upL: 0.16, upR: 0.16, kneeL: 0.1, kneeR: 0.1, L: { ...belly, p: [0.01, 0.18, 0.2] }, R: { ...belly, p: [0.03, 0.08, 0.205] } };
export default score({
  code: 'M103', beats: 16,
  keys: [
    [0, breath, SLOW], [1, point, FOLD], [3, { y: -0.17, cp: 0.64, nr: -0.08 }, SLOW],
    [3.5, raise, UP], [4, slap, SLAP], [4.5, raise, UP], [5, slap, SLAP], [5.5, raise, UP], [6, { ...slap, y: -0.23 }, SLAP], [7, { np: 0.4 }, SLOW],
    [8, roar, FOLD], [10, { cr: -0.07, nr: 0.12, w: -0.2, cp: -0.2 }, SLOW],
    [12, { ...point, lid: 0, cp: 0.48, nr: -0.1 }, FOLD], [13.6, { ...point, y: -0.12, cp: 0.3, nr: 0.08, mouth: 0.8 }, SLOW], [15, { ...breath, cp: 0.05, np: 0.12, y: -0.06, upL: 0.05, upR: 0.05, mouth: 0.1, smile: 0.9, lid: 0.5 }, SLOW],
  ],
  steps: [[0, 'L', 0.14, 0, 0.2, { h: 0.02 }], [0.95, 'R', 0.2, -0.05, 0.3, { d: 0.4 }], [5, 'L', 0.17, 0, 0.2, { d: 0.42, h: 0.1 }], [6, 'L', 0.18, 0, 0.2, { d: 0.42, h: 0.1 }], [11.95, 'L', 0.15, 0.06, 0.15, { d: 0.4 }], [15, 'R', 0.14, 0, 0.2]],
  groove(t, p) {                       // 哈、哈、哈：一拍两抖，前重后轻
    const on = Math.min(1, Math.max(0, p.mouth * 1.3 - 0.15)), u = (t * 2) % 1, ha = on * Math.sin(Math.PI * u ** 0.6) * (t % 2 < 1.5 ? 1 : 0.45);
    return { cp: ha * 0.07, np: -ha * 0.06, y: -ha * 0.014, upL: ha * 0.13, upR: ha * 0.13 };
  },
});
