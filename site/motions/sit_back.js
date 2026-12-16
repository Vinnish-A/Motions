import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

export default {
  name: 'sit_back',
  zh: '搁下笔视线离纸，髋与胸背实实在在往后靠上椅背歇口气，再前倾回桌',
  group: 'body',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  dur: (r) => r.range(4.8, 6.4),
  run(c) {
    const { P, t, dur } = c;
    c.perf.writeActive = false;
    const k = c.env4(0.20, 1.15, dur - 1.20, dur - 0.18, ease.io, ease.io);
    P.lean.x -= 0.44 * k;
    P.hip.z -= 0.13 * k;
    P.hip.y -= 0.018 * k;
    P.shL.x -= 0.04 * k;
    P.shR.x -= 0.04 * k;
    P.R.pos.add(new V3(0.01 * k, -0.015 * k, -0.13 * k));
    P.L.pos.add(new V3(-0.01 * k, -0.015 * k, -0.13 * k));
    P.R.pole.set(-0.44, -0.82, -0.45);
    P.L.pole.set(0.44, -0.82, -0.45);
    const look = c.env?.points?.monitor || new V3(0.1, 1.65, 1.2);
    P.gaze.lerp(look, c.env4(0.7, 1.3, dur - 1.5, dur - 0.7));
    P.headFollow = 0.55;
    P.lid = 0.22 * k;
    if (t > 1.2 && t < 1.8) P.breath = 1.8;
    c.emit(0.30, 'chair', { kind: 'lean_back' });
    c.emit(dur - 1.0, 'chair', { kind: 'lean_in' });
  },
};
