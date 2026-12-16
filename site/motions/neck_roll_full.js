import { ease, TAU } from '../stage/rig.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;

export default {
  name: 'neck_roll_full',
  zh: '全程闭眼，低头经左肩、仰头半圈、右肩缓慢把脖子完整转一整圈后回中',
  group: 'body',
  layer: 'body',
  hands: 'none',
  pen: 'any',
  dur: (r) => r.range(4.4, 5.2),
  run(c) {
    const { P, t, dur } = c;
    c.perf.writeActive = false;
    const env = c.env4(0.10, 0.55, dur - 0.65, dur - 0.08, ease.io, ease.io);
    const u = clamp((t - 0.35) / (dur - 0.90), 0, 1);
    const a = ease.io(u) * TAU; // Full 360 deg circle: 0=down, PI/2=side, PI=clear upward tilt, 3PI/2=other side!
    P.head.z += Math.sin(a) * 0.34 * env;
    P.head.x += Math.cos(a) * 0.38 * env - 0.04 * env;
    P.lean.z += Math.sin(a) * 0.06 * env;
    P.lean.x += Math.cos(a) * 0.06 * env;
    P.shL.x += 0.04 * env * Math.max(0, -Math.sin(a));
    P.shR.x += 0.04 * env * Math.max(0, Math.sin(a));
    P.lid = env > 0.18 ? 1.0 : P.lid;
    P.blink = false;
    P.headFollow = mix(P.headFollow, 0.0, env);
    P.breath = 1.3;
  },
};
