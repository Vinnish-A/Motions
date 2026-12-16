export default {
  name: 'stance_shell_rejection_glitch',
  zh: '躯壳排异错位：写字途中头部与肩臂爆发三段高频抗拒回摆抽搐与手指绷张，旋即瞬间复位如常',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 2.4,
  run(c) {
    const { P, rig, t } = c;
    // Span 0.72..1.38s with three sharp discrete rejection jerks so every contact-sheet sampling catches it clearly!
    const inGlitch = (t >= 0.72 && t < 0.88) || (t >= 0.96 && t < 1.12) || (t >= 1.18 && t < 1.34);
    if (inGlitch) {
      const sgn = (Math.floor(t * 24) % 2 === 0) ? 1 : -1;
      rig._allowGlitchSnap = true;
      c.perf.writeActive = false;
      c.perf.writePause = true;

      P.head.z += 0.32 * sgn;
      P.head.y -= 0.26 * sgn;
      P.head.x -= 0.12 * sgn;
      P.lean.z -= 0.10 * sgn;
      P.shL.x += 0.08;
      P.shR.x += 0.08;
      P.hl.head = 0.003;
      P.hl.body = 0.005;

      P.L.pos.y += 0.032;
      P.L.pos.x += 0.022 * sgn;
      P.L.grip = 'splay';
      P.L.hl = 0.004;
      P.blink = false;
      rig.setMorph('Momo_EYE_Wide_L', 0.42);
      rig.setMorph('Momo_EYE_Wide_R', 0.42);
      rig.setMorph('Fcl_EYE_HighlightHide', 0.88);
      c.emit(0.73, 'motionCue', { phase: 'shell_rejection_3frame', frames: 3 });
    } else {
      rig._allowGlitchSnap = false;
      c.perf.writeActive = true;
      c.perf.writePause = false;
      rig.setMorph('Momo_EYE_Wide_L', 0);
      rig.setMorph('Momo_EYE_Wide_R', 0);
      rig.setMorph('Fcl_EYE_HighlightHide', 0);
    }
  },
  end(c) {
    c.rig._allowGlitchSnap = false;
    c.rig.setMorph('Momo_EYE_Wide_L', 0);
    c.rig.setMorph('Momo_EYE_Wide_R', 0);
    c.rig.setMorph('Fcl_EYE_HighlightHide', 0);
  },
};
