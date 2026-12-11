// `horror_juon_curtain_gaze`: 100% Continuous Whole-Body Horror Choreography (ZERO static `P.still = 1` freezes!).
// Trajectory:
//   0.0–1.2s: Normal writing decelerates organically as the shortened 3D cloth curtain slowly creeps apart behind her
//   1.2–2.6s: Sensing a presence behind her left shoulder — shoulders tense, breath quickens, head & spine creep 22°
//             toward the curtain before freezing mid-turn and slowly rotating back to lock coldly onto the viewer's lens
//   2.6–4.8s: Curtain swells (`both` slit + face bulge) while Momo leans slowly forward across the desk (+6.5 cm),
//             fingers trembling on the pen & notebook edge, shifting into blood-veined `juon_blood_tears` glare
//   4.8–5.8s: Visceral recoil tremor + localized `black_face` abyssal collapse while chest heaves in shallow panic
//   5.8–6.8s: Sharp gasp & blink recovery — shoulders drop, hand settles smoothly back onto the active line to resume writing
import * as THREE from 'three';
import { handFlat } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

export default {
  name: 'horror_juon_curtain_gaze',
  zh: '《咒怨》窗帘黑缝藏脸 + 察觉缓拧颈·躯干逼近与黑脸异变（全程连续运动零定格）',
  group: 'director',
  layer: 'body',
  hands: 'none',
  pen: 'any',
  dur: () => 6.8,
  run(c) {
    const { P, t, dur, env } = c;
    const saved = c.saved('state', () => ({ phase: '' }));
    const setPhase = (ph, fn) => {
      if (saved.phase !== ph) {
        saved.phase = ph;
        fn?.();
        c.perf.emit('motionCue', { clip: 'horror_juon_curtain_gaze', phase: ph });
      }
    };

    // Continuous living curtain creep curve (parts smoothly, subtly pulses while open, closes cleanly on recovery)
    const openK =
      t < 5.85
        ? ease.io(Math.min(1, Math.max(0, (t - 0.25) / 1.35))) * (0.94 + 0.06 * Math.sin(t * 2.8))
        : Math.max(0, 1 - (t - 5.85) / 0.45);
    env.setCurtainHorror?.(openK > 0.02 ? (t >= 3.4 && t < 5.8 ? 'both' : 'slit_peek') : 'none', openK);

    // Continuous shallow tension breathing & subtle finger tremor throughout the eerie encounter
    const panicFreq = t < 1.2 ? 2.2 : 5.4;
    const breath = Math.sin(t * panicFreq) * (t < 1.2 ? 0.005 : 0.013);
    const tremorX = Math.sin(t * 37.0) * 0.0018;
    const tremorZ = Math.cos(t * 43.0) * 0.0016;

    if (t < 1.25) {
      setPhase('curtain_part');
      const slow = ease.io(t / 1.25);
      P.lean.x += breath;
      P.shL.x += 0.015 * slow;
    } else if (t < 2.65) {
      // 1.25–2.65s: Pen slows into a hovering tremor; she senses something toward the left curtain,
      // begins turning her head slightly left (-X), then slowly drags her gaze straight into the camera!
      setPhase('sense_and_creep', () =>
        env.setHorrorMode?.('subtle_mismatch', { intensity: 0.88, lockCamera: false }),
      );
      c.perf.writeActive = false;
      c.perf.writePause = true;

      const u = (t - 1.25) / 1.4;
      const e = ease.io(u);
      const curtainPeekTarget = new V3(-0.42, 1.48, 0.35);
      const gazeTarget = u < 0.48
        ? new V3(0.02, 1.04, 0.42).lerp(curtainPeekTarget, ease.io(u / 0.48))
        : curtainPeekTarget.clone().lerp(env.camPos(), ease.io((u - 0.48) / 0.52));

      P.gaze.copy(gazeTarget);
      P.headFollow = 0.48 + 0.24 * e;
      P.head.z -= 0.12 * Math.sin(u * Math.PI * 0.85);
      P.lean.x += 0.028 * e + breath;
      P.lean.y += 0.035 * Math.sin(u * Math.PI);
      P.shL.x += 0.022 * e + breath * 0.4;
      P.shR.x += 0.018 * e;
      P.R.pos.y += 0.016 * e + breath * 0.3;
      P.R.pos.x += tremorX;
      P.L.pos.z += tremorZ;
      P.still = 0.45 * e;
      P.blink = false;
    } else if (t < 4.75) {
      // 2.65–4.75s: Continuous creeping forward lean across the desk toward the viewer while blood-veined eyes bore in!
      setPhase('juon_creeping_stare', () => {
        env.setHorrorMode?.('juon_blood_tears', { intensity: 0.96 });
      });
      c.perf.writeActive = false;
      c.perf.writePause = true;

      const u = (t - 2.65) / 2.1;
      const creep = ease.io(u);
      P.gaze.copy(env.camPos());
      P.headFollow = 0.72;
      P.head.z -= 0.14 + 0.07 * Math.sin(u * Math.PI);
      P.lean.x += 0.03 + 0.068 * creep + breath;
      P.lean.z -= 0.025 * creep;
      P.shL.x += 0.025 + breath * 0.5;
      P.shR.x += 0.025 - breath * 0.5;
      // Left hand slowly slides 3.5 cm forward gripping the notebook edge while right hand trembles with the pen
      P.L.pos.z += 0.035 * creep + tremorZ;
      P.R.pos.y += 0.020 + Math.sin(t * 7.5) * 0.003;
      P.R.pos.x += tremorX * 1.4;
      P.L.grip = 'flat'; P.L.eff = 'palm';
      P.still = 0.55;
      P.blink = false;
      P.fixate = 'lock';
    } else if (t < 5.80) {
      // 4.75–5.80s: Uncanny cervical sway + localized `black_face` abyssal occlusion with involuntary shoulder shudder
      setPhase('black_face_shudder', () => env.setHorrorMode?.('black_face', { intensity: 0.98 }));
      c.perf.writeActive = false;
      c.perf.writePause = true;

      const u = (t - 4.75) / 1.05;
      const sway = Math.sin(u * Math.PI * 2.5) * 0.045;
      P.gaze.copy(env.camPos());
      P.lean.x += 0.095 - 0.03 * u + breath * 1.3;
      P.lean.z += sway;
      P.head.z -= 0.16 - sway * 1.5;
      P.shL.x += 0.032 * Math.abs(Math.sin(t * 14.0));
      P.shR.x += 0.030 * Math.abs(Math.cos(t * 14.0));
      P.R.pos.x += tremorX * 1.8;
      P.still = 0.5;
      P.blink = false;
    } else {
      // 5.80–6.80s: Sudden exhale recovery — shoulders drop, head dips with natural blink back onto the notebook line
      setPhase('recover', () => env.resetHorror?.());
      c.perf.writePause = false;
      const u = Math.min(1, (t - 5.80) / Math.max(0.1, dur - 5.80));
      const e = ease.io(u);
      P.lean.x += 0.065 * (1 - e) - 0.015 * Math.sin(u * Math.PI);
      P.shL.x += 0.025 * (1 - e);
      P.shR.x += 0.025 * (1 - e);
      P.gaze.lerp(new V3(0.03, 1.015, 0.42), e);
      P.still = 0;
      P.blink = true;
    }
  },
  end(c) {
    c.perf.writePause = false;
    c.env.resetHorror?.();
  },
};
