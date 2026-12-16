import { ease } from '../stage/rig.js';
import { handPen } from '../stage/actions.js';

export default {
  name: 'tap_pen',
  zh: '停下看题，抬起右腕拿笔清晰点叩三下再续写',
  group: 'write',
  layer: 'body',
  hands: 'R',
  pen: 'need',
  dur: () => 2.8,
  run(c) {
    const P = c.P, W = c.W, t = c.t;
    c.perf.writeActive = false;

    const liftK = c.env4(0, 0.4, 2.15, 2.75, ease.reach, ease.io);
    const taps = [0.68, 1.18, 1.68];
    let h = 0.056 * liftK;
    let pitch = 0;

    for (const tt of taps) {
      const d = t - tt;
      if (d > -0.14 && d < 0.18) {
        const u = d < 0 ? 1 + d / 0.14 : 1 - d / 0.18;
        const strike = Math.pow(Math.max(0, u), 1.6);
        h = Math.min(h, 0.056 * (1 - strike) - 0.001 * strike);
        pitch = Math.max(pitch, strike);
      }
      c.emit(tt, 'tap', {});
    }

    const base = W.toWorld({ s: W.cur.s, t: W.cur.t + 0.008, h });
    handPen(P.R, base);
    P.R.d1.y -= 0.18 * pitch;
    P.R.d1.normalize();
    P.R.hl = 0.012;

    P.gaze.lerp(c.nbPt(-0.08, -0.05, 0), liftK);
    P.headFollow = 0.58;
    P.lean.x += 0.11 * (1 - 0.35 * liftK);
    P.head.x -= 0.035 * liftK;
  },
};
