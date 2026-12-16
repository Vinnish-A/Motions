export default {
  name: 'focus_corridor_back',
  zh: '专注力测试3D：走廊尽头背对玩家垂首站立并伴随极轻慢呼吸起伏',
  group: 'game',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  posture: 'standing',
  dur: () => 3.6,
  run(c) {
    const { P, rig, cfg, t } = c;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
    const sy = (cfg.desk.top + 0.04) - hipBaseY;
    c.env?.setChairOffset?.(0, 0, -0.28, 0);
    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    for (const { u, l } of legs) { u.rotation.x = 0.02; l.rotation.x = 0.04; }

    const breath = Math.sin(t * 1.9);
    P.hip.set(0, sy, -0.14);
    P.lean.y = Math.PI;
    P.footTurn = Math.PI;
    P.lean.x = 0.06 + 0.016 * breath;
    P.head.x = 0.34 + 0.012 * breath;
    P.breath = 0.65;
    P.gaze.set(0, 1.02, -2.0);
    P.headFollow = 0.5;
    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p';
      h.pos.set(-s * 0.21, 0.91 + 0.008 * breath, -0.14);
      h.d1.set(0, -0.88, -0.46).normalize();
      h.d2.set(s * 0.90, -0.18, 0.38).normalize();
      h.pole.set(-s * 0.45, -0.75, 0.48);
      h.grip = 'relaxed';
    }
    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
