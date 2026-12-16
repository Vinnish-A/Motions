import * as THREE from 'three';
import { ease } from '../stage/rig.js';
import { handPen } from '../stage/actions.js';

const V3 = THREE.Vector3;
const mix = (a, b, k) => a + (b - a) * k;

export default {
  name: 'write_fast',
  zh: '突然有思路，埋头飞快疾书',
  group: 'write',
  layer: 'body',
  hands: 'R',
  pen: 'need',
  dur: (r, o) => (o?.ms ? o.ms / 1000 : r.range(5.5, 8.5)),
  run(c) {
    const P = c.P, d = c.dur;
    const inK = c.w(0, 0.35, ease.reach);
    const endK = c.w(d - 0.65, d, ease.io);
    const rush = inK * (1 - 0.65 * endK);

    c.perf.writeActive = !c.perf.writePause;
    c.W.speed = mix(1.0, 2.0, rush) * c.r('spd', 0.92, 1.08) * c.perf.energyK;
    handPen(P.R, c.W.toWorld(c.W.cur));
    P.R.hl = mix(0.026, 0.012, rush);

    P.gaze.copy(c.perf.penFix);
    P.headFollow = 0.78;
    P.lean.x += mix(0.16, 0.27, rush) + 0.012 * Math.sin(c.t * 5.2) * rush;
    P.shR.y += 0.18 * inK;
    P.shR.x += 0.045 * Math.sin(c.t * 5.4) * rush;
    P.head.x += 0.08 * rush;
    P.head.z += -0.05 * rush + c.r('roll', -0.03, 0.03);
    P.L.pos.add(new V3(0, 0, 0.016 * inK));
  },
};
