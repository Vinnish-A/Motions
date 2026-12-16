import { Vector3 as V3 } from 'three';
import { ease } from '../stage/rig.js';

export default {
  name: 'muto_turn_to_window',
  zh: '木头人：头颈先引导、两步交替迈脚转身背对玩家面朝窗户，避免整体平转',
  group: 'game',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  posture: 'standing',
  dur: () => 1.8,
  run(c) {
    const { P, rig, cfg, t } = c;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
    const sy = (cfg.desk.top + 0.04) - hipBaseY;
    c.env?.setChairOffset?.(0, 0, -0.28, 0);

    const headLead = c.w(0.05, 0.85, ease.io);
    const bodyTurn = c.w(0.18, 1.35, ease.io);
    const step1 = Math.sin(Math.PI * c.w(0.18, 0.78));
    const step2 = Math.sin(Math.PI * c.w(0.75, 1.35));

    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    legs[0].u.rotation.x = -0.24 * step1;
    legs[0].l.rotation.x = 0.36 * step1;
    legs[1].u.rotation.x = -0.24 * step2;
    legs[1].l.rotation.x = 0.36 * step2;

    const yaw = Math.PI * bodyTurn;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    P.hip.set(0.032 * (step1 - step2), sy + 0.022 * (step1 + step2), -0.14);
    P.lean.set(0.05, yaw, 0);
    P.footTurn = yaw;
    P.head.set(0.16 * bodyTurn, 0.35 * (headLead - bodyTurn), 0);
    P.gaze.set(Math.sin(Math.PI * headLead) * 0.8, 1.35, Math.cos(Math.PI * headLead) * 1.5);
    P.headFollow = 0.55;

    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p';
      h.pos.set(s * 0.21 * cosY, 0.92 + 0.018 * (side === 'L' ? step1 : step2), -0.14 - s * 0.21 * sinY);
      h.d1.set(0.28 * sinY, -0.94, 0.28 * cosY).normalize();
      h.d2.set(-s * 0.90 * cosY, -0.18, s * 0.90 * sinY).normalize();
      h.pole.set(s * 0.42 * cosY - 0.45 * sinY, -0.78, -0.45 * cosY - s * 0.42 * sinY);
      h.grip = 'relaxed';
      h.hl = 0.04;
    }
    c.perf.writePause = true;
    c.perf.writeActive = false;
    void t;
  },
  end(c) {
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
