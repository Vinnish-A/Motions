import { ease, TAU } from '../stage/rig.js';

export default {
  name: 'shoulder_roll',
  zh: '停笔松颈，双肩清晰上提后绕再沉肩吐气放松',
  group: 'body',
  layer: 'body',
  hands: 'none',
  pen: 'any',
  dur: (r) => r.range(2.8, 3.4),
  run(c) {
    const { P, t, dur } = c;
    c.perf.writeActive = false;
    const env = c.env4(0.10, 0.45, dur - 0.55, dur - 0.08, ease.io, ease.io);
    const ph = (t / dur) * TAU * 2;
    P.hl.sh = 0.038;
    P.hl.body = 0.055;
    P.hip.y += 0.024 * env * Math.sin(ph);
    P.lean.x += -0.10 * env * Math.cos(ph);
    P.shL.x += env * (0.11 + 0.11 * Math.sin(ph));
    P.shR.x += env * (0.11 + 0.11 * Math.sin(ph + 0.28));
    P.shL.y += env * (-0.24 * Math.cos(ph));
    P.shR.y += env * (-0.24 * Math.cos(ph + 0.28));
    P.head.x -= 0.08 * env;
    P.lid = 0.35 * env;
    P.R.pos.y += 0.012 * env;
  },
};
