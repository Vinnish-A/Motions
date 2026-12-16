import { ease, TAU } from '../stage/rig.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export default {
  name: 'dance_glance',
  zh: '314安全屋第二次进门：脖子以下照常轻快跳舞，四拍重音处头突转盯玩家一拍再四分之一拍回正',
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

    const beatSec = 0.5; // 120 BPM
    const ph = (t / beatSec) * Math.PI;
    const pulse = Math.abs(Math.sin(ph));
    const groove = Math.sin(ph * 0.5);

    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    legs[0].u.rotation.x = -0.18 * pulse;
    legs[0].l.rotation.x = 0.30 * pulse;
    legs[1].u.rotation.x = -0.18 * pulse;
    legs[1].l.rotation.x = 0.30 * pulse;

    // Body dances angled 38 deg away toward room mirror, while at beat 3 (t=1.50..2.15s) head snaps horizontally to lock door/camera!
    P.hip.set(0.055 * groove, sy - 0.036 * pulse, -0.14);
    P.lean.set(0.04, -0.62 + 0.10 * groove, -0.06 * groove);
    P.footTurn = -0.62;

    const glanceIn = ease.out(clamp((t - 1.38) / 0.125, 0, 1));
    const glanceOut = ease.io(clamp((t - 2.02) / 0.125, 0, 1));
    const glanceW = glanceIn * (1 - glanceOut);

    const cam = c.look('camera');
    P.gaze.set(-1.1, 1.38, 1.4).lerp(cam, glanceW);
    P.headFollow = 0.88;
    P.head.set(0, 0.62 * glanceW, 0.06 * groove * (1 - glanceW));
    P.hl.head = (t >= 1.36 && t < 2.20) ? 0.024 : 0.08;
    P.blink = glanceW < 0.2;
    rig.setMorph('Fcl_EYE_HighlightHide', 0.72 * glanceW);
    P.expr.happy = 0.26 * (1 - glanceW);

    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p';
      const bob = Math.sin(t * TAU * 1.0 + s * 0.8) * 0.08;
      h.pos.set(s * 0.22 + 0.06 * groove, 1.06 + bob, 0.06);
      h.d1.set(-s * 0.25, 0.35, 0.88).normalize();
      h.d2.set(s * 0.50, 0, 0.86).normalize();
      h.pole.set(s * 0.50, -0.68, -0.45);
      h.grip = 'fist';
      h.hl = 0.035;
    }
    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    c.rig.setMorph('Fcl_EYE_HighlightHide', 0);
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
