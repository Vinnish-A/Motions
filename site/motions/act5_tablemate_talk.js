import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

export default {
  name: 'act5_tablemate_talk',
  zh: '同桌聊天开口微手势：叠在上方右手轻抬小幅比划并轻点桌沿配合点头说话，做完回同桌叠臂',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: true,
  dur: () => 3.2,
  run(c) {
    const { P, cfg, t, dur } = c;
    const top = cfg.desk.top;
    const edgeZ = Math.min(0.285, cfg.desk.front - 0.10);
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    P.penHeld = 0;

    const env = c.env4(0.12, 0.62, dur - 0.62, dur - 0.10, ease.io, ease.io);
    const gesture = env * (0.55 + 0.45 * Math.sin(t * 4.2));
    const nod = env * Math.max(0, Math.sin(t * 3.4)) * 0.055;

    P.hip.set(0, 0, 0.026);
    P.lean.set(0.21 + 0.02 * env, 0, 0);
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.84;
    P.head.set(nod, 0, 0.03 * Math.sin(t * 2.1) * env);
    P.expr.relaxed = 0.18;
    c.perf.mouthShape = 'aa';
    c.perf.mouthW = Math.max(0, Math.sin(t * 9.2) * Math.cos(t * 3.7)) * 0.26 * env;

    P.L.pos.set(0.058, top + 0.030, edgeZ);
    P.L.eff = 'wrist'; P.L.a1 = 'f'; P.L.d1.set(-0.78, -0.05, 0.62).normalize();
    P.L.a2 = 'p'; P.L.d2.set(0, -1, 0.08).normalize();
    P.L.pole.set(0.44, -0.74, -0.50); P.L.grip = 'relaxed'; P.L.hl = 0.05;

    const foldR = new V3(-0.045, top + 0.054, edgeZ + 0.024);
    const talkR = new V3(-0.072, top + 0.095, edgeZ + 0.052);
    P.R.pos.lerpVectors(foldR, talkR, gesture);
    P.R.eff = 'wrist'; P.R.a1 = 'f'; P.R.a2 = 'p';
    P.R.d1.set(0.76 - 0.25 * gesture, 0.08 * gesture, 0.64 + 0.20 * gesture).normalize();
    P.R.d2.set(-0.14 * gesture, -1, 0.10 + 0.24 * gesture).normalize();
    P.R.pole.set(-0.44, -0.74, -0.50);
    P.R.grip = gesture > 0.35 ? 'open_palm' : 'relaxed';
    P.R.hl = 0.038;
  },
  end(c) {
    c.perf.mouthW = 0;
  },
};
