import { Vector3 as V3 } from 'three';
import { ease } from '../stage/rig.js';

export default {
  name: 'muto_turn_face',
  zh: '木头人第一轮：数完0.5秒迈步急转回身面向玩家，带得意浅笑定住，仅视线锁定玩家',
  group: 'game',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  posture: 'standing',
  dur: () => 2.6,
  run(c) {
    const { P, rig, cfg } = c;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
    const sy = (cfg.desk.top + 0.04) - hipBaseY;
    c.env?.setChairOffset?.(0, 0, -0.28, 0);

    const turnW = c.w(0.05, 0.56, ease.out);
    const stepArc = Math.sin(Math.PI * c.w(0.05, 0.52));
    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    legs[0].u.rotation.x = -0.28 * stepArc;
    legs[0].l.rotation.x = 0.42 * stepArc;
    legs[1].u.rotation.x = 0.03;
    legs[1].l.rotation.x = 0.05;

    const yaw = Math.PI * (1 - turnW);
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    P.hip.set(-0.035 * stepArc, sy + 0.024 * stepArc, -0.14);
    P.lean.set(0.05, yaw, 0);
    P.footTurn = yaw;
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.25 + 0.65 * turnW;
    P.head.z = 0.08 * turnW;
    P.still = 0.88 * turnW;
    P.blink = false;
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.32 * turnW);
    rig.setMorph('Momo_MTH_DetachedSmile_R', 0.26 * turnW);
    rig.setMorph('Momo_EYELID_Aloof_L', 0.22 * turnW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.22 * turnW);

    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p';
      h.pos.set(s * 0.21 * cosY, 0.92 + 0.02 * stepArc, -0.14 - s * 0.21 * sinY);
      h.d1.set(0.28 * sinY, -0.94, 0.28 * cosY).normalize();
      h.d2.set(-s * 0.90 * cosY, -0.18, s * 0.90 * sinY).normalize();
      h.pole.set(s * 0.42 * cosY - 0.45 * sinY, -0.78, -0.45 * cosY - s * 0.42 * sinY);
      h.grip = 'relaxed';
      h.hl = 0.035;
    }
    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    for (const m of ['Momo_MTH_DetachedSmile_L', 'Momo_MTH_DetachedSmile_R', 'Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R']) {
      c.rig.setMorph(m, 0);
    }
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
