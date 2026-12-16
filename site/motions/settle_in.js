import { ease } from '../stage/rig.js';

export default {
  name: 'settle_in',
  zh: '左右挪髋调整坐姿重心、挺背坐直并轻耸放平双肩，重新投入学习',
  group: 'body',
  layer: 'body',
  hands: 'none',
  pen: 'any',
  dur: (r) => r.range(2.1, 2.6),
  run(c) {
    const { P, dur } = c;
    const rock1 = c.env4(0.05, 0.30, 0.38, 0.65, ease.out, ease.io);
    const rock2 = c.env4(0.55, 0.80, 0.88, 1.15, ease.out, ease.io);
    const up = c.env4(0.15, 0.65, 1.15, 1.75, ease.out, ease.io);
    const sh = c.env4(0.85, 1.12, 1.28, 1.78, ease.out, ease.io);

    P.hl.body = 0.055;
    P.hip.x += 0.036 * (rock1 - rock2);
    P.hip.y += 0.034 * up;
    P.hip.z += 0.015 * c.w(0.4, dur, ease.io);
    P.lean.x -= 0.18 * up;
    P.lean.z += 0.10 * (rock1 - rock2);
    P.shL.x += 0.12 * sh;
    P.shR.x += 0.12 * sh;
    P.head.x -= 0.05 * up;
    c.emit(0.15, 'chair', { kind: 'shift' });
  },
};
