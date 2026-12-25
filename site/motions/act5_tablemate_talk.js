import * as THREE from 'three';
import { ease } from '../stage/rig.js';
import { tablemateFold } from './act5_tablemate_settle.js';

const V3 = THREE.Vector3;

export default {
  name: 'act5_tablemate_talk',
  zh: '同桌聊天开口微手势：叠在上方的右手轻抬、小幅比划，配合点头说话，做完回同桌叠臂',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: true,
  dur: () => 3.2,
  run(c) {
    const { P, t, dur } = c;
    tablemateFold(c);
    const env = c.env4(0.05, 0.62, dur - 0.7, dur - 0.05, ease.io, ease.io);
    const beat = c.r('beat', 3.0, 4.4), roll = c.r('roll', -0.06, 0.06), big = c.r('big', 0.35, 1);   // 每次的快慢、歪头、手抬多高都不一样
    const gesture = env * big * (0.6 + 0.4 * Math.sin(t * beat));
    P.lean.x += 0.02 * env;
    P.head.x += env * Math.max(0, Math.sin(t * beat * 0.8)) * 0.055;
    P.head.z += roll * env;
    const R = P.R;
    R.pos.add(new V3(-0.027, 0.041, 0.028).multiplyScalar(gesture));
    R.d1.set(0.76 - 0.25 * gesture, -0.06 + 0.14 * gesture, 0.64 + 0.20 * gesture).normalize();
    R.d2.set(-0.14 * gesture, -1, 0.10 + 0.24 * gesture).normalize();
    R.grip2 = 'open_palm'; R.gmix = gesture * 0.8;
    R.hl = 0.045;
  },
};
