const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

export default {
  name: 'hanky_wraith_drop',
  zh: '丢手绢：走到背后停步深弯腰松开五指丢下手绢，再直起继续前行',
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

    const qt = Math.floor(t * 11) / 11;
    const walkW = 1 - smooth((t - 0.45) / 0.35) + smooth((t - 2.35) / 0.40);
    const dropK = smooth((t - 0.75) / 0.55) * (1 - smooth((t - 1.85) / 0.50));
    const lurch = Math.max(0, Math.sin(qt * 2.8) * clamp(walkW));
    const openHand = t > 1.35 && t < 2.20;

    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    for (const { u, l } of legs) { u.rotation.x = -0.22 * dropK; l.rotation.x = 0.38 * dropK; }

    P.hip.set(0, sy - 0.14 * dropK - 0.05 * lurch, -0.14);
    P.lean.x = 0.18 * clamp(walkW) + 0.48 * dropK;
    P.lean.z = -0.10 * clamp(walkW);
    P.head.x = 0.24 + 0.16 * dropK;
    P.gaze.set(-0.08, 0.75 + 0.3 * (1 - dropK), 1.6);
    P.headFollow = 0.65;

    P.L.eff = 'wrist'; P.L.a1 = 'f'; P.L.a2 = 'p';
    P.L.pos.set(0.24, 0.88 - 0.06 * dropK, -0.06);
    P.L.d1.set(0, -0.88, 0.45).normalize();
    P.L.d2.set(-0.88, -0.20, -0.42).normalize();
    P.L.pole.set(0.45, -0.75, -0.45);
    P.L.grip = 'relaxed';

    P.R.eff = 'wrist'; P.R.a1 = 'f'; P.R.a2 = 'p';
    P.R.pos.set(-0.18, 0.88 - 0.34 * dropK, 0.02 + 0.16 * dropK);
    P.R.d1.set(0, -0.92, 0.38).normalize();
    P.R.d2.set(0.88, -0.20, -0.42).normalize();
    P.R.pole.set(-0.45, -0.75, -0.45);
    P.R.grip = openHand ? 'splay' : 'pinch';
    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
