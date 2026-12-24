// M92 牙线舞 Floss。两条胳膊伸直握拳，一起从胯的一边甩到另一边，胯往反方向顶；
// 一手从身前过，一手绕到身后，像拿一根大牙线来回拉。每拍一下，三、三、二地数：数到最后一下两手都在身前。
import { mirror, score } from './score.js';

const FLING = { in: 0.62, hit: 1.1, back: 0.07, wind: 0.04 }, PASS = { in: 0.5, hit: 0, back: 0, wind: 0 };
// 甩到她左边：胯顶到右边，重心压右脚
const body = { w: -0.95, x: -0.02, y: -0.095, hr: -0.24, hy: 0.12, cr: -0.26, cy: 0.12, cp: 0.05, nr: -0.03, np: 0.04, heelL: 0.22, heelR: 0 };
const across = { f: 'c', p: [-0.66, -0.68, 0.3], e: [0.5, -0.1, -1], g: 'fist' };
const back = { f: 'c', p: [0.74, -0.58, -0.32], e: [0.6, 0.1, -1], g: 'fist' };
const front = { f: 'c', p: [0.8, -0.52, 0.28], e: [0.4, -0.5, -1], g: 'fist' };
const around = { f: 'c', p: [0.6, -0.78, 0.12], e: [0.6, 0, -1], g: 'fist' };
const down = { f: 'c', p: [-0.1, -0.9, 0.34], e: [0.4, -0.2, -1], g: 'fist' };
const keys = [];
for (let i = 0; i < 16; i++) {
  const flip = i % 2 ? mirror : (p) => p, open = i === 2 || i === 5 || i === 7 || i === 10 || i === 13 || i === 15;
  keys.push([i - 0.36, flip({ y: -0.035, L: open ? { ...front, p: [0.3, -0.9, 0.3] } : around, R: down }), PASS]);
  keys.push([i, flip({ ...body, L: open ? front : back, R: across, smile: 0.05, lid: 0 }), FLING]);
}
export default score({ code: 'M92', beats: 16, keys, steps: [[0, 'L', 0.165, 0, 0.16], [0, 'R', 0.165, 0, 0.16]] });
