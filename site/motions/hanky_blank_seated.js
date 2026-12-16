import { Vector3 as V3 } from 'three';

const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

export default {
  name: 'hanky_blank_seated',
  zh: '丢手绢第三轮：坐进空位四阶段嘎吱转正猛抬头直盯玩家',
  group: 'game',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  dur: () => 4.2,
  run(c) {
    const { P, t, cfg } = c;
    const top = cfg.desk.top;
    const dRear = cfg.desk.front - cfg.desk.depth;
    const p2 = smooth((t - 0.8) / 0.8);
    const p3 = smooth((t - 1.9) / 0.8);
    const p4 = smooth((t - 3.0) / 0.8);

    P.lean.y = 0.48 * p3 * (1 - p4);
    P.lean.x = 0.14 * (1 - p4) - 0.04 * p4;
    P.head.x = 0.42 * (1 - p4) - 0.06 * p4;
    P.head.z = -0.34 * p2 * (1 - p4);
    P.eyesWide = p4 > 0.35;
    P.blink = false;
    P.lid = p4 > 0.35 ? 0 : 0.35 * (1 - p4);
    P.gaze.lerpVectors(new V3(0, 0.9, 0.5), new V3(0, 1.48, 2.2), p4);
    P.headFollow = 0.85;

    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      h.eff = 'palm'; h.a1 = 'f'; h.a2 = 'p';
      h.pos.set(s * (0.16 + 0.06 * p2), top - 0.16 - 0.05 * p2, dRear - 0.12 - 0.04 * p2);
      h.d1.set(-s * 0.2, -0.45 - 0.4 * p2, 0.85 - 0.4 * p2).normalize();
      h.d2.set(0, -1, 0);
      h.pole.set(s * 0.45, -0.85, -0.35);
      h.grip = 'relaxed';
    }
    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    c.P.eyesWide = false;
  },
};
