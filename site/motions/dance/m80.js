// M80 新疆舞，三拍子。肩膀锁死不动，脖子左右平着错；一手托帽、一手横在胸前，绕着手腕换边；
// 碎步转一圈；双手在头顶合十再动一遍脖子；最后手背托着下巴定住。
import { mirror, score, smooth } from './score.js';

const POSE = { in: 1.1, hit: 0.9, back: 0.05, wind: 0.04 }, CURL = { in: 0.75, hit: 0, back: 0, wind: 0 }, SOFT = { in: 1, hit: 0.3, back: 0.03, wind: 0 };
const sweet = { smile: 0.9, mouth: 0, lid: 0, brow: 0, eyes: 1 };
// 右手托帽（掌心朝天，手指朝里），左手横在胸前
const cap = { f: 'h', p: [0.125, 0.29, 0.03], e: [1, 0, 0.1], d: [-1, 0.05, 0.1], n: [0, 1, 0], g: 'flat' };
const front = { f: 'c', p: [-0.12, -0.12, 0.68], e: [1, 0.15, 0], d: [-0.9, 0.35, 0.2], n: [0.1, 0.5, 0.85], g: 'flat' };
const hat = {
  ...sweet, w: 0.6, x: 0, z: 0, y: -0.045, hp: 0, hy: -0.12, hr: 0.09, cp: -0.07, cy: -0.1, cr: 0, np: -0.02, ny: 0.12, nr: 0, upL: 0.04, upR: 0.16, fwL: 0, fwR: 0, heelL: 0, heelR: 0.55, kneeL: 0, kneeR: -0.12, R: cap, L: front,
};
// 绕腕：手指先朝下兜进来，再翻出去
const inL = { ...front, p: [0.2, -0.2, 0.72], e: [1, -0.2, -0.2], d: [-0.25, -0.75, 0.6], n: [0.5, -0.4, -0.6] }, inR = { ...cap, f: 's', p: [0.6, 0.5, 0.35], e: [0.9, -0.5, 0], d: [-0.35, 0.1, 0.95], n: [0.6, -0.7, 0.2] };
const curl = { y: -0.09, w: 0, hr: 0, hy: 0, cy: 0, heelL: 0, heelR: 0, L: inL, R: inR };
const open = {
  ...sweet, w: 0, y: 0.03, hr: 0, hy: 0, cp: -0.1, cy: 0, np: -0.06, ny: 0, heelL: 0.6, heelR: 0.6, kneeL: 0, kneeR: 0, upL: 0.12, upR: 0.08,
  L: { f: 's', p: [0.52, 0.78, 0.1], e: [1, -0.4, 0], d: [-0.2, 0.95, 0], n: [0.7, 0.4, 0.2], g: 'flat' }, R: { f: 's', p: [0.85, 0.02, 0.28], e: [0.2, -0.9, -0.4], d: [0.8, 0.5, 0.2], n: [0.2, -0.2, 1], g: 'flat' },
};
const joined = { f: 'h', p: [0.03, 0.3, 0.045], e: [1, 0, 0], d: [0, 1, 0], n: [-1, 0, 0], g: 'blade' };
const pray = { ...sweet, smile: 1, w: -0.5, x: 0, y: -0.06, hy: 0.1, hr: -0.08, hp: 0, cp: -0.05, cy: 0.05, np: 0, ny: 0, heelL: 0.5, heelR: 0, kneeL: -0.12, kneeR: 0, upL: 0.22, upR: 0.22, L: joined, R: joined };
// 两手手背托在下巴底下，一上一下
const chin = {
  ...sweet, smile: 1, w: 0.5, y: -0.08, hy: -0.2, hr: 0.09, cy: -0.14, cp: 0.02, np: 0.03, ny: 0.1, nr: 0, heelL: 0, heelR: 0.5, kneeL: 0, kneeR: -0.12, upL: 0.05, upR: 0.05,
  L: { f: 'h', p: [0.075, -0.085, 0.14], e: [1, -0.25, 0], d: [-1, 0.12, 0.05], n: [0, -1, 0.1], g: 'flat' }, R: { f: 'h', p: [0.075, -0.125, 0.155], e: [1, -0.25, 0], d: [-1, 0.12, 0.05], n: [0, -1, 0.1], g: 'flat' },
};
// 动脖子：[拍, 往哪边]。正数是她右边
const NECK = [[1, 1], [2, -1], [3, 1], [3.75, -1], [4.5, 0], [7, -1], [8, 1], [9, -1], [9.75, 1], [10.5, 0], [19, 1], [19.75, -1], [20.5, 1], [21, 0], [22, 1], [22.6, -1], [23.2, 1], [23.8, 0]];
const slide = (t) => { let a = 0; for (const [at, to] of NECK) a += (to - a) * smooth((t - at + 0.36) / 0.4); return a; };
// 转圈：十二拍起，六拍一圈，脚下两拍三步地碎着跟
const TURN = [12, 17.4], tiny = [];
const angle = (t) => t >= TURN[1] ? 0 : 2 * Math.PI * smooth((t - TURN[0]) / (TURN[1] - TURN[0]));
for (let i = 0; i < 10; i++) {
  const t = 12.45 + i * 0.52, s = i % 2 ? 'R' : 'L';
  tiny.push([t, s, 0.075, 0, 0.14, { d: 0.44, h: 0.03, toe: 0.1 }, i > 7 ? 2 * Math.PI : angle(t + 0.3)]);
}
export default score({
  code: 'M80', beats: 24,
  keys: [
    [0, hat, POSE], [5, curl, CURL], [6, mirror(hat), POSE], [11, curl, CURL], [12, open, SOFT], [14.5, { L: open.R, R: open.L }, { in: 1.6, hit: 0, back: 0, wind: 0 }], [17, { ...curl, y: -0.05 }, CURL],
    [18, pray, POSE], [20.6, { L: { ...joined, p: [0.12, 0.24, 0.1] }, R: { ...joined, p: [0.12, 0.24, 0.1] }, y: -0.045, w: 0 }, CURL], [21.4, chin, { ...POSE, in: 0.8 }], [23.4, { ...curl, y: -0.07 }, { in: 0.6, hit: 0, back: 0, wind: 0 }],
  ],
  steps: [
    [0, 'R', 0.08, 0.13, 0.1, { d: 0.7, h: 0.05 }], [0.05, 'L', 0.08, 0, 0.2, { d: 0.5, h: 0.03 }], [5.2, 'R', 0.08, 0, 0.2, { d: 0.55, h: 0.05 }], [6, 'L', 0.08, 0.13, 0.1, { d: 0.7, h: 0.05 }], [11.6, 'L', 0.08, 0, 0.14, { d: 0.6, h: 0.04 }],
    ...tiny, [18.1, 'L', 0.08, 0.12, 0.1, { d: 0.6, h: 0.04 }], [21.1, 'L', 0.08, 0, 0.2, { d: 0.5, h: 0.04 }], [21.6, 'R', 0.08, 0.12, 0.1, { d: 0.5, h: 0.04 }],
  ],
  groove(t, p) {
    const a = angle(t), k = slide(t);
    p.slide = 0.62 * k;
    if (t > TURN[0] && t < TURN[1]) for (const [s, m] of [['L', 1], ['R', -1]]) {      // 两只脚各转各的，抬起来的时候才转
      let b = 0; for (const [at, side, , , , , to] of tiny) if (side === s) b += (to - b) * smooth((t - at + 0.42) / 0.4);
      const c = Math.cos(b), n = Math.sin(b), q = p[s], x = q.x * m;
      p[s] = { ...q, x: (x * c + q.z * n) * m, z: q.z * c - x * n, yaw: q.yaw + b * m };
    }
    return { turn: a, cr: 0.05 * k, nr: 0 };
  },
});
