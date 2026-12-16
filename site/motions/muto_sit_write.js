import { Vector3 as V3 } from 'three';
import { handPen, handFlat } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

export default {
  name: 'muto_sit_write',
  zh: '木头人第四轮：从站姿屈膝落座桌前并无缝拿起笔低头流畅写字',
  group: 'game',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  dur: () => 3.2,
  run(c) {
    const { P, rig, t, cfg } = c;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
    const standHipY = (cfg.desk.top + 0.04) - hipBaseY;
    const sitW = c.w(0.0, 1.15, ease.io);
    c.env?.setChairOffset?.(0, 0, -0.22 * (1 - sitW), 0);

    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    for (const { u, l } of legs) {
      u.rotation.x = -1.54 * sitW;
      l.rotation.x = 1.61 * sitW;
    }

    P.hip.set(0, standHipY * (1 - sitW), -0.14 * (1 - sitW));
    P.lean.x = 0.08 + 0.08 * sitW;
    P.head.x = 0.26 * sitW;

    const nb = new V3(-0.04, cfg.desk.top + 0.014, 0.24);
    const stroke = Math.sin(t * 9.5) * 0.008 * sitW;
    P.gaze.set(nb.x + stroke, nb.y, nb.z);
    P.headFollow = 0.82;
    P.penHeld = sitW;
    handPen(P.R, new V3(nb.x - 0.02 + stroke, nb.y + 0.015, nb.z));
    handFlat(P.L, new V3(nb.x + 0.14, nb.y + 0.012, nb.z + 0.02), 'L');
    c.perf.writeActive = sitW > 0.85;
    c.perf.writePause = sitW <= 0.85;
  },
  end(c) {
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
    c.perf.penInHand = true;
  },
};
