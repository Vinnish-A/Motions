import { ease } from '../stage/rig.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export default {
  name: 'sleepy_sway',
  zh: '困倦眼皮渐沉，脑袋与上身两次一点一点下垂轻晃，第二次猛然惊醒睁眼坐直扶正',
  group: 'body',
  layer: 'body',
  hands: 'none',
  pen: 'any',
  dur: () => 5.8,
  run(c) {
    const { P, t } = c;
    c.perf.writeActive = false;

    // Two progressively deeper sleepy nods (0.2..2.2s and 2.3..4.25s), then a sharp startle-awake upright jolt at 4.25..4.65s!
    let nod = 0, jolt = 0, swayZ = 0;
    if (t < 2.25) {
      const u = clamp((t - 0.20) / 1.75, 0, 1);
      nod = t < 1.95 ? 0.65 * ease.in2(u) : 0.65 * (1 - ease.out((t - 1.95) / 0.30));
      swayZ = -0.07 * nod;
    } else if (t < 4.28) {
      const u = clamp((t - 2.25) / 2.03, 0, 1);
      nod = ease.in2(u);
      swayZ = 0.11 * nod;
    } else {
      const wakeU = clamp((t - 4.28) / 0.24, 0, 1);
      nod = 1 - ease.out(wakeU);
      jolt = c.env4(4.28, 4.44, 4.78, 5.45, ease.out, ease.io);
    }

    P.hl.head = (t >= 4.26 && t < 4.65) ? 0.024 : 0.06;
    P.hl.body = (t >= 4.26 && t < 4.65) ? 0.032 : 0.07;
    P.head.x += 0.62 * nod - 0.12 * jolt;
    P.head.z += swayZ;
    P.lean.x += 0.26 * nod - 0.14 * jolt;
    P.lean.z += swayZ * 0.7;
    P.shL.x += 0.08 * jolt;
    P.shR.x += 0.08 * jolt;
    P.lid = t < 4.28 ? (0.42 + 0.56 * nod) : 0.0;
    P.eyesWide = jolt > 0.35;
    P.expr.surprised = 0.22 * jolt;
    P.headFollow = 0.35 + 0.45 * jolt;
  },
  end(c) {
    c.P.eyesWide = false;
  },
};
