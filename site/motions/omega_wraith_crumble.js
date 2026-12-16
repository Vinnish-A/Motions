import { ease } from '../stage/rig.js';

export default {
  name: 'omega_wraith_crumble',
  zh: 'Ω真门推开瞬间：追逐扑抓中的女鬼骤然急冻僵直，旋即仰首屈膝塌缩瓦解化灰',
  group: 'horror',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  posture: 'standing',
  dur: () => 2.6,
  run(c) {
    const { P, rig, cfg, t } = c;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
    const sy = (cfg.desk.top + 0.04) - hipBaseY;
    c.env?.setChairOffset?.(0, 0, -0.28, 0);

    // 0.0..0.32s: mid-chase reaching lunge -> 0.32..1.05s: HARD FREEZE jolt -> 1.05..2.50s: crumbling knee-buckle collapse
    const stiff = c.w(0.28, 0.40, ease.out);
    const collapse = c.w(1.08, 2.45, ease.in2);
    const tremor = (t >= 0.32 && t < 1.15) ? Math.sin(t * 75) * 0.014 : 0;

    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    legs[0].u.rotation.x = -0.35 * (1 - collapse) - 0.85 * collapse;
    legs[0].l.rotation.x = 0.45 + 0.95 * collapse;
    legs[1].u.rotation.x = 0.18 * (1 - collapse) - 0.78 * collapse;
    legs[1].l.rotation.x = 0.25 + 0.95 * collapse;

    P.hip.set(0.02 * (1 - collapse) + tremor, sy - 0.03 * stiff - 0.28 * collapse, -0.10);
    P.lean.set(0.32 - 0.24 * stiff + 0.42 * collapse, 0, -0.08 + tremor);
    P.head.set(-0.18 - 0.26 * stiff + 0.52 * collapse, tremor, -0.14 * (1 - collapse));
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.85 * (1 - collapse);
    P.blink = false;
    P.eyesWide = collapse < 0.6;
    P.still = (t >= 0.35 && t < 1.08) ? 1.0 : 0.6;

    // Right claw frozen mid-reach, then drops limp during crumble
    P.R.eff = 'wrist'; P.R.a1 = 'f'; P.R.a2 = 'p';
    P.R.pos.set(-0.13, 1.24 + 0.04 * stiff - 0.21 * collapse, 0.26 - 0.16 * collapse);
    P.R.d1.set(0.06, 0.12 - 0.85 * collapse, 0.98 * (1 - 0.6 * collapse)).normalize();
    P.R.d2.set(0.35, -0.86, 0.36).normalize();
    P.R.pole.set(-0.42, -0.78, -0.45);
    P.R.grip = collapse > 0.45 ? 'relaxed' : 'claw';
    P.R.hl = (t >= 0.28 && t < 0.45) ? 0.004 : 0.035;

    P.L.eff = 'wrist'; P.L.a1 = 'f'; P.L.a2 = 'p';
    P.L.pos.set(0.175, cfg.desk.top - 0.04 - 0.22 * collapse, -0.11);
    P.L.d1.set(0, -0.92, 0.38).normalize();
    P.L.d2.set(-0.90, -0.20, -0.38).normalize();
    P.L.pole.set(0.22, -0.84, -0.50);
    P.L.grip = 'claw';
    P.L.hl = 0.025;

    c.emit(0.32, 'motionCue', { phase: 'omega_wraith_frozen' });
    c.emit(1.10, 'motionCue', { phase: 'omega_wraith_crumble' });
    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    c.P.eyesWide = false;
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
