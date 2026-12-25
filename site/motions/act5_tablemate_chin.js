import * as THREE from 'three';
import { ease } from '../stage/rig.js';
import { tablemateFold } from './act5_tablemate_settle.js';

const V3 = THREE.Vector3;

export default {
  name: 'act5_tablemate_chin',
  zh: '同桌聊天单手托腮：下侧左手从叠臂中抽出支肘托住下颌倾听，随后平顺放回叠臂同桌姿势',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: true,
  dur: () => 6.4,
  run(c) {
    const { P, dur } = c;
    tablemateFold(c);
    const cupW = c.env4(0.15, 1.15, dur - 1.15, dur - 0.12, ease.io, ease.io);
    P.hip.x += 0.014 * cupW;
    P.lean.x += 0.05 * cupW;
    P.lean.z -= 0.045 * cupW;
    P.head.x += 0.02 * cupW;
    P.head.z -= 0.10 * cupW;

    const L = P.L;
    L.pos.lerp(c.head(0.035, -0.034, 0.068), cupW);
    L.eff = cupW > 0.4 ? 'knuckle' : 'wrist';
    L.d1.lerp(new V3(-0.36, 0.84, -0.40).normalize(), cupW).normalize();
    L.d2.lerp(new V3(-0.34, 0.54, -0.77).normalize(), cupW).normalize();
    L.pole.lerp(new V3(0.42, -0.96, 0.56), cupW);
    L.grip = cupW > 0.4 ? 'loose' : 'relaxed';
    L.fingers = cupW > 0.4 ? [0.25, 0.52, 0.62, 0.68, 0.72].map((v) => v * cupW) : null;
    L.hl = 0.042;
    P.R.pos.y -= 0.020 * cupW;
  },
};
