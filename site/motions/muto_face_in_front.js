import { Vector3 as V3 } from 'three';

const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

export default {
  name: 'muto_face_in_front',
  zh: '木头人第三轮：双脚踩实，弯腰折躯干前倾把脸直直送到玩家眼前死盯',
  group: 'game',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  posture: 'standing',
  dur: () => 2.8,
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
    const sy = (cfg.desk.top + 0.04) - hipBaseY;
    c.env?.setChairOffset?.(0, 0, -0.28, 0);
    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    const k = smooth((t - 0.15) / 0.65) * (1 - smooth((t - (dur - 0.65)) / 0.55));
    for (const { u, l } of legs) { u.rotation.x = 0.10 * k; l.rotation.x = 0.12 * k; }

    P.hip.set(0, sy - 0.05 * k, -0.12 + 0.06 * k);
    P.lean.x = 0.54 * k;
    P.head.x = -0.38 * k;
    rig.hairFront = 0.36 * k;
    P.eyesWide = k > 0.25;
    P.blink = false;
    P.lid = 0;
    P.gaze.set(0, 1.48, 2.2);
    P.headFollow = 0.88;
    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p';
      h.pos.set(s * 0.185, cfg.desk.top - 0.03 - 0.07 * k, -0.10);
      h.d1.set(0, -0.94, 0.34).normalize();
      h.d2.set(-s * 0.92, -0.20, -0.34).normalize();
      h.pole.set(s * 0.24, -0.82, -0.52);
      h.grip = 'relaxed';
    }
    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    c.rig.hairFront = 0; c.rig._hairKey = null; // the hair cache key rounds to 3 decimals: force the rest values back
    c.P.eyesWide = false;
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
