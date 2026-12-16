import { Vector3 as V3 } from 'three';

export default {
  name: 'muto_rules_stand',
  zh: '木头人：站在窗前面向玩家讲规则，带自然呼吸、微浅笑意与左右重心轻微交替',
  group: 'game',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  posture: 'standing',
  dur: () => 4.0,
  run(c) {
    const { P, rig, cfg, t } = c;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
    const sy = (cfg.desk.top + 0.04) - hipBaseY;
    c.env?.setChairOffset?.(0, 0, -0.28, 0);
    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    const sway = Math.sin(t * 1.35);
    const breath = Math.sin(t * 2.1);
    for (const { u, l } of legs) { u.rotation.x = 0.02; l.rotation.x = 0.04; }

    P.hip.set(0.022 * sway, sy + 0.006 * breath, -0.14);
    P.lean.set(0.03 + 0.012 * breath, 0.02 * sway, -0.025 * sway);
    P.head.set(0.01 * breath, 0, 0.04 * sway);
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.86;
    P.expr.happy = 0.20;
    P.expr.relaxed = 0.14;

    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p';
      h.pos.set(s * 0.21 + 0.015 * sway, 0.92 + 0.005 * breath, -0.11);
      h.d1.set(0, -0.94, 0.34).normalize();
      h.d2.set(-s * 0.92, -0.18, -0.34).normalize();
      h.pole.set(s * 0.42, -0.78, -0.48);
      h.grip = 'relaxed';
      h.hl = 0.05;
    }
    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
