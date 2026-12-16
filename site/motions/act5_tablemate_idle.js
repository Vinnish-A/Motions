import * as THREE from 'three';

const V3 = THREE.Vector3;

export default {
  name: 'act5_tablemate_idle',
  zh: '同桌聊天待机：双臂叠放桌沿微前倾正对玩家，平稳呼吸眨眼，偶尔轻柔沉肩放松',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: true,
  dur: (_r, opts) => (opts?.loop || opts?.waitOnly ? 1e5 : 6.0),
  init(c) {
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    c.P.penHeld = 0;
  },
  run(c) {
    const { P, cfg, t } = c;
    const top = cfg.desk.top;
    const edgeZ = Math.min(0.285, cfg.desk.front - 0.10);

    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    P.penHeld = 0;

    const breath = Math.sin(t * 1.55);
    const relaxPulse = Math.pow(Math.max(0, Math.sin(t * 0.72)), 4);

    P.hip.set(0, 0, 0.026);
    P.lean.set(0.21 + 0.008 * breath, 0.012 * Math.sin(t * 0.45), 0);
    P.shL.set(-0.018 * relaxPulse, 0.03);
    P.shR.set(-0.018 * relaxPulse, 0.04);
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.82;
    P.head.set(0.01 * breath, 0, 0.02 * Math.sin(t * 0.52));
    P.expr.relaxed = 0.16;

    const L = P.L;
    L.pos.set(0.058, top + 0.030, edgeZ);
    L.eff = 'wrist'; L.a1 = 'f'; L.a2 = 'p';
    L.d1.set(-0.78, -0.05, 0.62).normalize();
    L.d2.set(0, -1, 0.08).normalize();
    L.pole.set(0.44, -0.74, -0.50);
    L.grip = 'relaxed';
    L.hl = 0.05;

    const R = P.R;
    R.pos.set(-0.045, top + 0.054 + 0.0015 * breath, edgeZ + 0.024);
    R.eff = 'wrist'; R.a1 = 'f'; R.a2 = 'p';
    R.d1.set(0.76, -0.06, 0.64).normalize();
    R.d2.set(0, -1, 0.10).normalize();
    R.pole.set(-0.44, -0.74, -0.50);
    R.grip = 'relaxed';
    R.hl = 0.05;
  },
};
