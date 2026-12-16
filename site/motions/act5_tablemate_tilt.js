import { ease } from '../stage/rig.js';

export default {
  name: 'act5_tablemate_tilt',
  zh: '同桌聊天微歪头：双臂保持叠放不动，头向一侧轻歪停顿注视玩家后再平顺回正',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: true,
  dur: () => 2.8,
  run(c) {
    const { P, cfg } = c;
    const top = cfg.desk.top;
    const edgeZ = Math.min(0.285, cfg.desk.front - 0.10);
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    P.penHeld = 0;

    const k = c.env4(0.10, 0.72, 2.05, 2.72, ease.io, ease.io);
    P.hip.set(0, 0, 0.026);
    P.lean.set(0.21 + 0.02 * k, 0, 0.03 * k);
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.84;
    P.head.set(-0.02 * k, 0.03 * k, 0.18 * k);
    P.expr.relaxed = 0.18;

    P.L.pos.set(0.058, top + 0.030, edgeZ);
    P.L.eff = 'wrist'; P.L.a1 = 'f'; P.L.d1.set(-0.78, -0.05, 0.62).normalize();
    P.L.a2 = 'p'; P.L.d2.set(0, -1, 0.08).normalize();
    P.L.pole.set(0.44, -0.74, -0.50); P.L.grip = 'relaxed'; P.L.hl = 0.05;

    P.R.pos.set(-0.045, top + 0.054, edgeZ + 0.024);
    P.R.eff = 'wrist'; P.R.a1 = 'f'; P.R.d1.set(0.76, -0.06, 0.64).normalize();
    P.R.a2 = 'p'; P.R.d2.set(0, -1, 0.10).normalize();
    P.R.pole.set(-0.44, -0.74, -0.50); P.R.grip = 'relaxed'; P.R.hl = 0.05;
  },
};
