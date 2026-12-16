import { ease } from '../stage/rig.js';
import { handPen } from '../stage/actions.js';

const mix = (a, b, k) => a + (b - a) * k;

export default {
  name: 'write_burst',
  zh: '一阵猛写后骤然停笔凝视检查，再猛写一串',
  group: 'write',
  layer: 'body',
  hands: 'R',
  pen: 'need',
  dur: (r, o) => (o?.ms ? o.ms / 1000 : r.range(6.8, 8.6)),
  run(c) {
    const P = c.P, W = c.W, d = c.dur, t = c.t;
    const tHold0 = d * 0.34, tHold1 = d * 0.60;
    const inFreeze = t >= tHold0 && t < tHold1;

    if (!inFreeze) {
      c.perf.writeActive = !c.perf.writePause;
      W.speed = 2.15 * c.r('spd', 0.94, 1.06) * c.perf.energyK;
      handPen(P.R, W.toWorld(W.cur));
      P.R.hl = 0.012;
      P.gaze.copy(c.perf.penFix);
      P.headFollow = 0.76;
      P.lean.x += 0.24 + 0.015 * Math.sin(t * 6.0);
      P.shR.y += 0.17;
      P.shR.x += 0.035 * Math.sin(t * 5.8);
      P.head.x += 0.06;
      return;
    }

    const k = c.env4(tHold0, tHold0 + 0.22, tHold1 - 0.18, tHold1, ease.io, ease.io);
    c.perf.writeActive = false;
    handPen(P.R, W.toWorld({ s: W.cur.s, t: W.cur.t + 0.002, h: 0.008 * k }));
    P.R.hl = 0.02;

    const scanS = Math.max(0, W.col - 0.055 * k);
    P.gaze.copy(W.linePoint(scanS, W.line, 0));
    P.headFollow = 0.65;
    P.lean.x += mix(0.24, 0.12, k);
    P.head.x += mix(0.06, -0.02, k);
    P.still = 0.7 * k;
    P.lid = Math.max(P.lid, 0.06 * k);
  },
};
