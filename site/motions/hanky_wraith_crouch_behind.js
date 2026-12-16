const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

export default {
  name: 'hanky_wraith_crouch_behind',
  zh: '丢手绢第二轮：从走蹲下在玩家身后仰脸伴高频细微颤抖直视',
  group: 'game',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  posture: 'standing',
  dur: () => 3.0,
  run(c) {
    const { P, rig, cfg, t } = c;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
    const sy = (cfg.desk.top + 0.04) - hipBaseY;
    c.env?.setChairOffset?.(0, 0, -0.28, 0);

    const crouchK = smooth((t - 0.15) / 0.65);
    const tremor = Math.sin(t * 32) * 0.026 * crouchK;
    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    for (const { u, l } of legs) { u.rotation.x = -0.95 * crouchK; l.rotation.x = 1.45 * crouchK; }

    P.hip.set(0, sy - 0.245 * crouchK, -0.14 + 0.03 * crouchK);
    P.lean.x = 0.24 * crouchK;
    P.head.x = -0.18 * crouchK;
    P.head.z = -0.16 * crouchK + tremor;
    P.head.y = tremor * 0.8;
    P.eyesWide = crouchK > 0.3;
    P.blink = false;
    P.lid = 0;
    P.gaze.set(0, 1.44, 2.2);
    P.headFollow = 0.9;
    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p';
      h.pos.set(s * 0.175, cfg.desk.top - 0.04 - 0.23 * crouchK, -0.11);
      h.d1.set(0, -0.92, 0.38).normalize();
      h.d2.set(-s * 0.90, -0.20, -0.38).normalize();
      h.pole.set(s * 0.22, -0.84, -0.50);
      h.grip = 'claw';
    }
    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    c.P.eyesWide = false;
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
