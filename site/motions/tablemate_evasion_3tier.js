import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const bell = (u) => Math.sin(Math.PI * clamp(u, 0, 1));

export default {
  name: 'tablemate_evasion_3tier',
  zh: '同桌三轮步步紧逼（同桌叠臂起止）：歪头凝视 → 错腕撑桌压近左臂 → 伸右手食指替玩家按下发送',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: (_r, opts) => (opts?.tier ? 2.6 : 4.8),
  init(c) {
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    c.P.penHeld = 0;
  },
  run(c) {
    const { P, rig, cfg, t, dur, opts } = c;
    const top = cfg.desk.top;
    const edgeZ = Math.min(0.285, cfg.desk.front - 0.10);
    const singleTier = opts?.tier ? Number(opts.tier) : 0;

    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    P.penHeld = 0;

    const foldL = new V3(0.058, top + 0.030, edgeZ);
    const foldR = new V3(-0.045, top + 0.054, edgeZ + 0.024);
    const braceL = new V3(0.088, top + 0.030, edgeZ + 0.032);
    const sendHoverR = new V3(-0.025, top + 0.054, Math.min(0.465, cfg.desk.front - 0.035));

    let w1 = 0, w2 = 0, w3 = 0, tapPress = 0;
    if (singleTier === 1) {
      w1 = c.env4(0.0, 0.55, dur - 0.55, dur, ease.io, ease.io);
      c.emit(0.45, 'motionCue', { phase: 'tablemate_evasion_tier1', tier: 1 });
    } else if (singleTier === 2) {
      w2 = c.env4(0.0, 0.65, dur - 0.55, dur, ease.io, ease.io);
      c.emit(0.55, 'motionCue', { phase: 'tablemate_evasion_tier2', tier: 2 });
      c.emit(0.18, 'foley', { sfx: 'leak_near_mic_breath' });
    } else if (singleTier === 3) {
      w2 = c.env4(0.0, 0.45, dur - 0.45, dur, ease.io, ease.io);
      w3 = c.env4(0.35, 0.85, dur - 0.45, dur, ease.io, ease.io);
      tapPress = (t > 1.05 && t < 1.55) ? bell((t - 1.05) / 0.50) : 0;
      c.emit(1.25, 'motionCue', { phase: 'forced_composer_send', tier: 3 });
      c.emit(1.25, 'foley', { sfx: 'finger_desk_tap' });
      c.emit(1.25, 'tablemate_forced_send', { tier: 3 });
    } else {
      w1 = c.env4(0.0, 0.50, 1.35, 1.85, ease.io, ease.io);
      w2 = c.env4(1.35, 2.05, dur - 0.45, dur, ease.io, ease.io);
      w3 = c.env4(3.05, 3.55, 4.25, dur - 0.25, ease.io, ease.io);
      tapPress = (t > 3.68 && t < 4.12) ? bell((t - 3.68) / 0.44) : 0;
      c.emit(0.45, 'motionCue', { phase: 'tablemate_evasion_tier1', tier: 1 });
      c.emit(1.95, 'motionCue', { phase: 'tablemate_evasion_tier2', tier: 2 });
      c.emit(3.85, 'motionCue', { phase: 'forced_composer_send', tier: 3 });
      c.emit(3.85, 'foley', { sfx: 'finger_desk_tap' });
      c.emit(3.85, 'tablemate_forced_send', { tier: 3 });
    }

    const active = Math.max(w1, w2, w3);
    P.blink = false;
    P.fixate = 'lock';
    P.still = 0.88 * active;
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.86;
    rig.setMorph('Momo_EYELID_Aloof_L', 0.28 * active);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.28 * active);
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.18 * (w2 + w3 * 0.5));
    rig.setMorph('Momo_MTH_DetachedSmile_R', 0.14 * (w2 + w3 * 0.5));

    P.hip.set(0.022 * w2, 0, 0.026 + 0.018 * w2);
    P.lean.set(0.21 + 0.04 * w1 + 0.15 * w2, -0.05 * w2, -0.08 * w2);
    P.head.set(-0.04 * w1 - 0.12 * w2, 0.04 * w2, 0.22 * w1 - 0.10 * w2);

    P.L.pos.lerpVectors(foldL, braceL, w2);
    P.L.eff = 'wrist'; P.L.a1 = 'f'; P.L.a2 = 'p';
    P.L.d1.set(-0.78, -0.05, 0.62).normalize();
    P.L.d2.set(0, -1, 0.08).normalize();
    P.L.pole.set(0.44, -0.74, -0.50);
    P.L.grip = 'relaxed'; P.L.hl = 0.045;

    const sendTarget = sendHoverR.clone();
    sendTarget.y += 0.036 * Math.sin(Math.PI * w3) - 0.012 * tapPress;
    P.R.pos.lerpVectors(foldR, sendTarget, w3);
    P.R.eff = 'wrist'; P.R.a1 = 'f'; P.R.a2 = 'p';
    P.R.d1.set(0.76, -0.06, 0.64).normalize().lerp(new V3(0.04, -0.22 - 0.14 * tapPress, 0.97).normalize(), w3).normalize();
    P.R.d2.set(0, -1, 0.10).normalize();
    P.R.pole.set(-0.44, -0.74, -0.50);
    P.R.grip = w3 > 0.45 ? 'point' : 'relaxed';
    P.R.hl = w3 > 0.3 ? 0.036 : 0.045;
  },
  end(c) {
    for (const m of ['Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R', 'Momo_MTH_DetachedSmile_L', 'Momo_MTH_DetachedSmile_R']) {
      c.rig.setMorph(m, 0);
    }
  },
};
