const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

export default {
  name: 'muto_stop_motion_step',
  zh: '木头人：趁玩家背身一截一截抽帧前挪步并左右歪头急停定住直视',
  group: 'game',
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

    const s1 = smooth(t / 0.55), s2 = smooth((t - 1.05) / 0.55), s3 = smooth((t - 2.10) / 0.55);
    const arc1 = Math.sin(Math.PI * clamp(t / 0.55));
    const arc2 = Math.sin(Math.PI * clamp((t - 1.05) / 0.55));
    const arc3 = Math.sin(Math.PI * clamp((t - 2.10) / 0.55));
    const tilt = s1 * 0.24 - s2 * 0.48 + s3 * 0.46;

    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    legs[0].u.rotation.x = -0.26 * (arc1 + arc3);
    legs[0].l.rotation.x = 0.36 * (arc1 + arc3);
    legs[1].u.rotation.x = -0.26 * arc2;
    legs[1].l.rotation.x = 0.36 * arc2;

    const advZ = -0.24 + 0.08 * (s1 + s2 + s3);
    P.hip.set(0.03 * (arc1 - arc2 + arc3), sy + 0.022 * (arc1 + arc2 + arc3), advZ);
    P.lean.x = 0.12;
    P.head.x = 0.14;
    P.head.z = tilt;
    P.eyesWide = t > 2.65;
    P.blink = false;
    P.gaze.set(0, 1.44, 2.2);
    P.headFollow = 0.78;

    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p';
      h.pos.set(s * 0.22, 0.91 + 0.02 * (arc1 + arc2 + arc3), advZ + 0.04);
      h.d1.set(0, -0.88, 0.46).normalize();
      h.d2.set(-s * 0.88, -0.22, -0.42).normalize();
      h.pole.set(s * 0.45, -0.75, -0.48);
      h.grip = 'relaxed';
    }
    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    c.P.eyesWide = false;
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
