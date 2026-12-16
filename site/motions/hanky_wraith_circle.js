export default {
  name: 'hanky_wraith_circle',
  zh: '丢手绢：女鬼攥手绢11fps抽帧左脚抢步沉髋、右脚拖行一瘸一拐绕圈走',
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
    const ph = qt * 2.8;
    const s1 = Math.sin(ph + 0.51 * Math.sin(ph));
    const lurch = Math.max(0, s1), drag = Math.max(0, -s1);

    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    legs[0].u.rotation.x = -0.36 * lurch;
    legs[0].l.rotation.x = 0.52 * lurch;
    legs[1].u.rotation.x = 0.22 * drag;
    legs[1].l.rotation.x = 0.16 * drag;

    P.hip.set(-0.025 + 0.065 * lurch, sy - 0.08 * lurch, -0.14);
    P.lean.x = 0.22 + 0.14 * lurch;
    P.lean.z = -0.14 - 0.16 * lurch + 0.09 * drag;
    P.head.x = 0.24;
    P.head.z = Math.sin(qt * 1.9) > 0.5 ? 0.34 : -0.26;
    P.gaze.set(0, 1.05, 2.0);
    P.headFollow = 0.45;

    P.L.eff = 'wrist'; P.L.a1 = 'f'; P.L.a2 = 'p';
    P.L.pos.set(0.24, 0.88 - 0.06 * lurch, -0.06 + 0.08 * s1);
    P.L.d1.set(0, -0.88, 0.45).normalize();
    P.L.d2.set(-0.88, -0.20, -0.42).normalize();
    P.L.pole.set(0.45, -0.75, -0.45);
    P.L.grip = 'relaxed';

    P.R.eff = 'wrist'; P.R.a1 = 'f'; P.R.a2 = 'p';
    P.R.pos.set(-0.22, 0.86 - 0.04 * drag, -0.04 - 0.06 * s1);
    P.R.d1.set(0, -0.86, 0.48).normalize();
    P.R.d2.set(0.88, -0.20, -0.42).normalize();
    P.R.pole.set(-0.45, -0.75, -0.45);
    P.R.grip = 'pinch';
    P.R.fingers = [0.75, 0.82, 0.86, 0.88, 0.90];
    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    c.P.R.fingers = null;
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
