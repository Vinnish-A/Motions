// `horror_gonjiam_climax`: Full 5-Stage Continuous Horror Trajectory (`docs/momo-scare-orchestration.md`)
// Sculpted with 100% continuous whole-body biomechanics (ZERO static holds / ZERO `P.still = 1` freezes!):
//   1. `subtle_mismatch` (0.0–1.8s): Writing slows continuously -> mouth corners curl into detached smile while cold eyes
//      drift smoothly past the viewer's shoulder with slow asymmetrical breathing.
//   2. `tracking_glitch` -> `black_face` (1.8–4.1s): Body sways erratically with facial scanline tearing while curtain
//      bulges behind her, then collapses into light-devouring `black_face` as she leans slowly toward the desk edge.
//   3. `blackout` (4.1–4.85s): Bounded silent pitch-black cut while her body coils closer behind the dark frame.
//   4. `jumpscare_gonjiam` -> `jumpscare_juon` (4.85–7.45s): Erupts out of black in 48°-FOV near-lens DV flashlight!
//      Continuous predatory forward lunge, 12.5 Hz trembling whisper lips, shuddering shoulders, escalating into
//      broken-neck 15° snap & unhinged gaping black Kayako death-rattle scream!
//   5. `host_pov` (7.45–9.60s): Brief blackout cut -> lights up in streamer first-person desk POV (`host_pov`) with
//      subtle breathing camera sway over the live desk props, restoring cleanly on completion or cancel.
import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

export default {
  name: 'horror_gonjiam_climax',
  zh: '《昆池岩》×《咒怨》五段式连续高潮演出（笑眼漂移→跟踪撕裂/黑脸逼近→全黑→手电满瞳鬼语扑脸→主播第一人称）',
  group: 'director',
  layer: 'body',
  hands: 'none',
  pen: 'any',
  dur: () => 9.6,
  run(c) {
    const { P, t, env } = c;
    if(t>=7.45)P.penHeld=0;
    const st = c.saved('climaxState', () => ({
      origView: env.getView ? env.getView() : 'front',
      stage: '',
    }));

    const enterStage = (name, fn) => {
      if (st.stage !== name) {
        st.stage = name;
        fn?.();
        c.perf.emit('motionCue', { clip: 'horror_gonjiam_climax', phase: name });
      }
    };

    const panicBreath = Math.sin(t * 6.2) * 0.014;
    const fineTremor = Math.sin(t * 46.0) * 0.0022;

    if (t < 1.8) {
      // Stage 1: Continuous deceleration + cold detached smile drifting slowly past viewer's left shoulder
      enterStage('subtle_mismatch', () => {
        env.setBlackout?.(false);
        env.setHorrorMode?.('subtle_mismatch', { intensity: 0.9, lockCamera: false });
      });
      c.perf.writeActive = false;
      c.perf.writePause = true;

      const u = t / 1.8;
      const e = ease.io(Math.min(1, u * 1.3));
      const driftTarget = new V3(-0.36 * Math.sin(u * Math.PI * 0.9), 1.44 + 0.03 * u, 1.25);
      P.gaze.lerp(driftTarget, e);
      P.headFollow = 0.52 + 0.18 * u;
      P.head.z += 0.07 * ease.io(u);
      P.lean.x += 0.025 * e + Math.sin(t * 2.4) * 0.007;
      P.R.pos.y += 0.015 * e + Math.sin(t * 3.1) * 0.004;
      P.still = 0.35 * e;
      P.blink = false;
    } else if (t < 3.05) {
      // Stage 2a: Continuous erratic tracking-glitch spasms while curtain presses outward behind her
      enterStage('tracking_glitch', () => {
        env.setHorrorMode?.('tracking_glitch', { intensity: 0.96 });
      });
      const u = (t - 1.8) / 1.25;
      env.setCurtainHorror?.('cloth_press', 0.35 + 0.65 * ease.io(u));

      c.perf.writeActive = false;
      c.perf.writePause = true;
      const glitchJolt = Math.sin(t * 21.0) * 0.028;
      P.gaze.copy(env.camPos());
      P.headFollow = 0.78;
      P.head.z += 0.10 * Math.sin(u * Math.PI * 2) + glitchJolt;
      P.lean.x += 0.045 * u + panicBreath;
      P.lean.z += glitchJolt * 0.7;
      P.shL.x += 0.024 * Math.abs(Math.sin(t * 17.0));
      P.shR.x += 0.020 * Math.abs(Math.cos(t * 13.0));
      P.R.pos.x += fineTremor * 1.5;
      P.still = 0.45;
      P.blink = false;
    } else if (t < 4.1) {
      // Stage 2b: Localized Black-Face Occlusion — slow ominous forward lean toward the screen
      enterStage('black_face', () => {
        env.setHorrorMode?.('black_face', { intensity: 1.0 });
      });
      c.perf.writeActive = false;
      c.perf.writePause = true;
      const u = (t - 3.05) / 1.05;
      const creep = ease.io(u);
      P.gaze.copy(env.camPos());
      P.lean.x += 0.045 + 0.085 * creep + panicBreath;
      P.head.x += 0.06 * creep;
      P.shL.x += 0.025 * creep;
      P.shR.x += 0.025 * creep;
      P.L.pos.z += 0.04 * creep;
      P.R.pos.z += 0.03 * creep;
      P.still = 0.5;
      P.blink = false;
    } else if (t < 4.85) {
      // Stage 3: Bounded pitch-black silent cut
      enterStage('blackout', () => {
        env.setBlackout?.(true);
      });
      c.perf.writeActive = false;
      c.perf.writePause = true;
      P.gaze.copy(env.camPos());
      P.lean.x += 0.09 + panicBreath;
      P.still = 0.5;
      P.blink = false;
    } else if (t < 6.35) {
      // Stage 4a: Gonjiam Near-Lens DV Night-Vision Eruption — continuous trembling whisper & creeping forward lunge!
      enterStage('jumpscare_gonjiam', () => {
        env.setView?.('gonjiam_closeup');
        env.setHorrorMode?.('gonjiam_possessed', { intensity: 1.0, blackout: false });
        env.setBlackout?.(false);
      });
      c.perf.writeActive = false;
      c.perf.writePause = true;
      const u = (t - 4.85) / 1.5;
      // Rapid initial forward surge out of darkness + continuous trembling micro-sway
      const lunge = Math.sin(Math.min(1, u * 2.2) * Math.PI * 0.5);
      P.gaze.copy(env.camPos());
      P.lean.x += 0.06 + 0.065 * lunge + Math.sin(t * 9.5) * 0.010;
      P.lean.z += Math.sin(t * 7.2) * 0.014;
      P.shL.x += 0.028 + Math.sin(t * 18.0) * 0.010;
      P.shR.x += 0.028 - Math.sin(t * 18.0) * 0.010;
      P.R.pos.x += fineTremor * 2.0;
      P.still = 0.45;
      P.blink = false;
    } else if (t < 7.45) {
      // Stage 4b: Ju-On Broken-Neck Escalation — violent cervical snap & quivering unhinged jaw lunge!
      enterStage('jumpscare_juon', () => {
        env.setHorrorMode?.('juon_kayako', { intensity: 1.04, blackout: false });
      });
      c.perf.writeActive = false;
      c.perf.writePause = true;
      const u = (t - 6.35) / 1.1;
      const surge = ease.io(Math.min(1, u * 1.6));
      P.gaze.copy(env.camPos());
      P.lean.x += 0.125 + 0.045 * surge + Math.sin(t * 16.0) * 0.012;
      P.lean.z += 0.035 * surge + Math.cos(t * 13.0) * 0.010;
      P.shL.x += 0.042 * surge;
      P.shR.x += 0.018 * surge;
      P.still = 0.4;
      P.blink = false;
    } else if (t < 7.78) {
      enterStage('pov_cut_black', () => {
        env.setBlackout?.(true);
      });
    } else {
      // Stage 5: Streamer First-Person Desk POV (`host_pov`)
      enterStage('host_pov', () => {
        env.resetHorror?.();
        env.setBlackout?.(false);
        env.setView?.('host_pov');
      });
      c.perf.writePause = false;
    }
  },
  end(c) {
    const st = c.saved?.('climaxState', () => null);
    c.perf.writePause = false;
    c.env.resetHorror?.();
    c.env.setBlackout?.(false);
    if (st?.origView && c.env.getView?.() !== st.origView) {
      c.env.setView?.(st.origView);
    }
  },
};
