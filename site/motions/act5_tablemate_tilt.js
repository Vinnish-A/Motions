import { ease } from '../stage/rig.js';
import { tablemateFold } from './act5_tablemate_settle.js';

export default {
  name: 'act5_tablemate_tilt',
  zh: '同桌聊天歪头：双臂保持叠放，头向一侧歪过去，停住看着玩家，再平顺回正',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: true,
  dur: () => 3.6,
  run(c) {
    const { P, dur } = c;
    tablemateFold(c);
    const k = c.env4(0.10, 0.95, dur - 1.0, dur - 0.08, ease.io, ease.io) * (c.ch('side', 0.6) ? 1 : -1);
    P.lean.x += 0.02 * Math.abs(k);
    P.lean.z += 0.04 * k;
    P.head.x -= 0.02 * Math.abs(k);
    P.head.y += 0.03 * k;
    P.head.z += 0.24 * k;
  },
};
