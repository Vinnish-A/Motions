import { ease, TAU } from '../stage/rig.js';

export default {
  name: 'dance_back_to_door',
  zh: '314安全屋第三次进门：一拍内迈步平滑转身背对门口接着跳，全程不再回头',
  group: 'dance',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  posture: 'standing',
  dur: () => 3.2,
  run(c) {
    const { P, rig, cfg, t } = c;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
    const sy = (cfg.desk.top + 0.04) - hipBaseY;
    c.env?.setChairOffset?.(0, 0, -0.28, 0);

    // 1-beat (~0.52s) smooth stepping turn from facing room/door (0) to full back-to-door (Math.PI), continuing dance unbroken!
    const turnW = c.w(0.10, 0.62, ease.io);
    const yaw = Math.PI * turnW;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);

    const ph = (t / 0.5) * Math.PI;
    const pulse = Math.abs(Math.sin(ph));
    const groove = Math.sin(ph * 0.5);

    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    legs[0].u.rotation.x = -0.20 * pulse - 0.12 * Math.sin(Math.PI * turnW);
    legs[0].l.rotation.x = 0.34 * pulse + 0.20 * Math.sin(Math.PI * turnW);
    legs[1].u.rotation.x = -0.20 * pulse;
    legs[1].l.rotation.x = 0.34 * pulse;

    P.hip.set(0.055 * groove * cosY, sy - 0.036 * pulse, -0.14);
    P.lean.set(0.04, yaw + 0.08 * groove, -0.06 * groove);
    P.footTurn = yaw;
    P.head.set(0.06, 0, 0.06 * groove);
    P.gaze.set(Math.sin(yaw) * 1.5, 1.36, Math.cos(yaw) * 1.5);
    P.headFollow = 0.65;

    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p';
      const bob = Math.sin(t * TAU + s * 0.8) * 0.08;
      const lx = s * 0.22 + 0.05 * groove, lz = 0.14;
      h.pos.set(lx * cosY + lz * sinY, 1.06 + bob, -0.14 - lx * sinY + lz * cosY);
      h.d1.set(0.35 * sinY, 0.38, 0.35 * cosY).normalize();
      h.d2.set(s * 0.50 * cosY, 0, -s * 0.50 * sinY).normalize();
      h.pole.set(s * 0.48 * cosY - 0.45 * sinY, -0.68, -0.45 * cosY - s * 0.48 * sinY);
      h.grip = 'fist';
      h.hl = 0.035;
    }
    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
