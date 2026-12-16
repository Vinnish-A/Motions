import * as THREE from 'three';
import { ease, TAU } from '../stage/rig.js';
import { handPen } from '../stage/actions.js';

const V3 = THREE.Vector3;
const mix = (a, b, k) => a + (b - a) * k;

export default {
  name: 'write_think',
  zh: '写几笔停下后撤轻点思考，再恍然前倾落笔',
  group: 'write',
  layer: 'body',
  hands: 'R',
  pen: 'need',
  dur: (r, o) => (o?.ms ? o.ms / 1000 : r.range(7.5, 9.8)),
  run(c) {
    const P = c.P, W = c.W, d = c.dur, t = c.t;
    const tPause = Math.min(2.1, d * 0.28);
    const tAha = Math.min(4.5, d * 0.58);
    const tResume = Math.min(5.05, d * 0.65);

    if (t < tPause || t >= tResume) {
      const aha = t >= tResume ? c.env4(tResume, tResume + 0.2, tResume + 0.6, tResume + 1.1) : 0;
      c.perf.writeActive = !c.perf.writePause;
      W.speed = mix(1.0, 1.32, aha) * c.perf.energyK;
      handPen(P.R, W.toWorld(W.cur));
      P.R.hl = 0.024;
      P.gaze.copy(c.perf.penFix);
      P.lean.x += 0.16 + 0.08 * aha;
      P.shR.y += 0.14;
      P.head.x += 0.04 * aha;
      return;
    }

    c.perf.writeActive = false;
    const pull = c.env4(tPause, tPause + 0.45, tAha - 0.15, tAha + 0.1, ease.io, ease.reach);
    const ahaDrop = c.w(tAha, tResume, ease.reach);
    const base = W.toWorld({ s: W.cur.s, t: W.cur.t + 0.004, h: 0.018 * pull * (1 - ahaDrop) });
    const tapT = t - (tPause + 0.55);
    if (tapT > 0 && tapT < 1.15) {
      const tap = Math.max(0, Math.sin(tapT * TAU * 1.9));
      base.y -= tap * 0.015;
    }
    handPen(P.R, base);
    P.R.hl = 0.018;

    const upTarget = new V3(-0.20, 1.56, 0.92);
    P.gaze.copy(c.perf.penFix).lerp(upTarget, 0.55 * pull * (1 - ahaDrop));
    P.headFollow = mix(0.72, 0.42, pull * (1 - ahaDrop));
    P.lean.x += 0.16 - 0.09 * pull + 0.17 * ahaDrop;
    P.shR.y += 0.12 * (1 - 0.5 * pull);
    P.head.x += -0.06 * pull + 0.08 * ahaDrop;
    P.head.z += 0.08 * pull * (1 - ahaDrop);
    P.expr.angry = Math.max(P.expr.angry, 0.06 * pull * (1 - ahaDrop));
    P.expr.surprised = Math.max(P.expr.surprised, 0.14 * Math.sin(Math.PI * ahaDrop));
  },
};
