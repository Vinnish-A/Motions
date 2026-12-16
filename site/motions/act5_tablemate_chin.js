import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

export default {
  name: 'act5_tablemate_chin',
  zh: '同桌聊天单手托腮：下侧左手从叠臂中抽出支肘托住下颌倾听，随后平顺放回叠臂同桌姿势',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: true,
  dur: () => 4.6,
  run(c) {
    const { P, cfg, dur } = c;
    const top = cfg.desk.top;
    const edgeZ = Math.min(0.285, cfg.desk.front - 0.10);
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    P.penHeld = 0;

    const cupW = c.env4(0.15, 1.05, dur - 1.05, dur - 0.12, ease.io, ease.io);
    P.hip.set(0.014 * cupW, 0, 0.026);
    P.lean.set(0.21 + 0.05 * cupW, 0, -0.045 * cupW);
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.84;
    P.head.set(0.02 * cupW, 0, -0.08 * cupW);
    P.expr.relaxed = 0.18;

    const foldL = new V3(0.058, top + 0.030, edgeZ);
    const chinSpot = c.head(0.035, -0.034, 0.068);
    const L = P.L;
    L.pos.lerpVectors(foldL, chinSpot, cupW);
    L.eff = cupW > 0.4 ? 'knuckle' : 'wrist';
    L.a1 = 'f'; L.a2 = 'p';
    L.d1.set(-0.78, -0.05, 0.62).normalize().lerp(new V3(-0.36, 0.84, -0.40).normalize(), cupW).normalize();
    L.d2.set(0, -1, 0.08).normalize().lerp(new V3(-0.34, 0.54, -0.77).normalize(), cupW).normalize();
    L.pole.set(0.44, -0.74, -0.50).lerp(new V3(0.42, -0.96, 0.56), cupW);
    L.grip = cupW > 0.4 ? 'loose' : 'relaxed';
    L.fingers = cupW > 0.4 ? [0.25, 0.52, 0.62, 0.68, 0.72].map(v => v * cupW) : null;
    L.hl = 0.042;

    const R = P.R;
    R.pos.set(-0.045, top + 0.054 - 0.020 * cupW, edgeZ + 0.024);
    R.eff = 'wrist'; R.a1 = 'f'; R.a2 = 'p';
    R.d1.set(0.76, -0.06, 0.64).normalize();
    R.d2.set(0, -1, 0.10).normalize();
    R.pole.set(-0.44, -0.74, -0.50);
    R.grip = 'relaxed';
    R.hl = 0.048;
  },
  end(c) {
    c.P.L.fingers = null;
  },
};
