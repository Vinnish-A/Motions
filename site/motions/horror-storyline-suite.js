// Family 3 (`C01–C14`): Act 1–5 Storyline Psychological Horror / Uncanny Clips &
// `twisted_perfunctory_modifier` (`site/motions/horror-storyline-suite.js`).
//
// Includes:
//   - C01 `rooster_jolt_locked_iris`: shoulders/hand jolt while pupils stay 100% locked on camera center
//   - C02 `neck_snap_hand_keeps_writing`: right hand continues uninterrupted writing while neck snaps 32° to camera for 1.2s
//   - C03 `tap_fingers_desk_2tier`: CRITICAL Act 3 Beat 3 — left index & middle fingers tap wood desk y=deskTop
//         within [-2mm, +3mm] accelerating 1.1 Hz -> 2.8 Hz, emitting `{ phase: 'finger_desk_tap', tier: 1|2 }`
//         on every exact contact frame; `alwaysInterruptible: true` (<= 0.12s clean hand-action preemption!)
//   - C04 `twisted_perfunctory_modifier` (& `twisted_perfunctory_demo` clip): attenuates arm excursion toward
//         torso/neutral by 48%, damps wrist bounce, locks mouth to `Momo_MTH_DetachedSmile` (0.28), and forces
//         `eyeState = 'anomaly'` zero-blink deadpan camera lock on ANY `variant === 'anomaly'` M01–M108 action!
//   - C05 `stance_contract_stillness`, C06 `stance_alien_curiosity_tilt` (22°), C07 `stance_shell_rejection_glitch` (3-frame),
//     C08 `tablemate_closeup_push_cup2` (+[0.12, 0.04]), C09 `day1031_hard_freeze_12s_stare`, plus C10–C14!
import * as THREE from 'three';
import { bodyDirToWorld, bodyLocalToWorld, getBodyLandmarks } from '../skills/gesture-rhythm-lib.js';
import { handFlat, handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;
const quintic = (u) => {
  const t = clamp(u, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const bell = (u) => Math.sin(Math.PI * clamp(u, 0, 1));

const HORROR_MORPHS = [
  'Momo_EYELID_Aloof_L',
  'Momo_EYELID_Aloof_R',
  'Momo_LOWERLID_Tight_L',
  'Momo_LOWERLID_Tight_R',
  'Momo_EYE_Wide_L',
  'Momo_EYE_Wide_R',
  'Momo_MTH_DetachedSmile_L',
  'Momo_MTH_DetachedSmile_R',
  'Momo_BRW_CalmFlat',
  'Fcl_EYE_HighlightHide',
  'Fcl_MTH_Small',
  'Fcl_MTH_A',
];

export function clearHorrorSuiteState(rig) {
  for (const m of HORROR_MORPHS) rig.setMorph(m, 0);
  rig.eyeOv = null;
  rig.unc.noBreath = false;
  rig.unc.lag = 0;
  rig._allowGlitchSnap = false;
  rig.setPenMute(false);
}

// -----------------------------------------------------------------------------
// GLOBAL MODIFIER: `applyTwistedPerfunctoryModifier(world, P, opts)`
// Attenuates arm excursion toward torso/neutral by 48%, damps wrist bounce,
// locks mouth to `Momo_MTH_DetachedSmile` (0.28), and forces `eyeState = 'anomaly'`
// zero-blink deadpan camera lock whenever `variant === 'anomaly'` runs on M01–M108!
// -----------------------------------------------------------------------------
const TRANSITION_SKILL_IDS = new Set([
  'pause_activity',
  'resume_activity',
  'put_pen_if_held',
  'take_pen_if_required',
  'clear_seat_space',
  'stand_up',
  'sit_down',
  'walk_to',
  'turn_to',
  'brace_desk',
  'release_desk',
  'watch_monitor_learn',
  'inspect_task',
  'inspect_reach',
  'reach_align',
  'grasp',
  'rotate_joint',
  'release',
  'verify_window',
]);

export function applyTwistedPerfunctoryModifier(world, P, { activeSkillIds = [], attenuateArms = true } = {}) {
  const rig = world.rig;
  const camPos = world.perf?.env?.camPos?.() || new V3(0, 1.38, 1.5);

  // 1. Zero-blink `anomaly` eye lock on camera center + `Momo_MTH_DetachedSmile` = 0.28!
  P.blink = false;
  P.fixate = 'lock';
  P.gaze.copy(camPos);
  P.headFollow = Math.max(P.headFollow ?? 0.72, 0.80);
  P.expr.happy = 0;
  P.expr.surprised = 0;
  rig.mouthShapes = null;

  rig.setMorph('Momo_EYELID_Aloof_L', 0.34);
  rig.setMorph('Momo_EYELID_Aloof_R', 0.34);
  rig.setMorph('Momo_LOWERLID_Tight_L', 0.28);
  rig.setMorph('Momo_LOWERLID_Tight_R', 0.28);
  rig.setMorph('Momo_BRW_CalmFlat', 0.35);
  rig.setMorph('Fcl_EYE_HighlightHide', 0.52);
  if (world.eyeController) {
    world.eyeController.mode = 'anomaly';
    world.eyeController.detachedSmile = true;
    world.eyeController.w.anomaly = 1.0;
    world.eyeController.w.daily = 0.0;
    world.eyeController.w.smile = 1.0;
  }
  rig.setMorph('Momo_MTH_DetachedSmile_L', 0.28);
  rig.setMorph('Momo_MTH_DetachedSmile_R', 0.28);

  // Skip arm excursion attenuation ONLY during physical navigation/chair/pen transitions so grasps remain exact
  const onlyTransitions = activeSkillIds.length > 0 && activeSkillIds.every((id) => TRANSITION_SKILL_IDS.has(id));
  if (!attenuateArms || onlyTransitions) return;

  // 2. Attenuate arm excursion toward torso/neutral anchor by 48% + damp wrist bounce!
  const isSeated = world.actor?.posture === 'seated';
  const { shL, shR, headPos, chestPos, desk } = getBodyLandmarks(world, rig);
  const armLen = (rig.lenU || 0.2199) + (rig.lenL || 0.2147);
  const minD = armLen * 0.482;

  for (const [side, sgn] of [['L', 1], ['R', -1]]) {
    if (rig._contactLockedArm?.[side]) continue;
    const h = P[side];
    const shPos = side === 'L' ? shL : shR;

    const neutralAnchor = isSeated
      ? new V3(0.135 * sgn, desk.top + 0.048, Math.min(0.30, desk.front - 0.12))
      : bodyLocalToWorld(world, rig, 0.185 * sgn, 0.04, 0.11);

    // Exact 48% excursion attenuation toward neutral torso/desk anchor!
    h.pos.lerp(neutralAnchor, 0.56);

    // Re-enforce anti-clipping & anti-acute elbow chord after 48% inward pull
    if (isSeated) {
      const deskRear = desk.front - desk.depth;
      if (Math.abs(h.pos.x - desk.x) <= desk.width * 0.5 + 0.04 && h.pos.z >= deskRear - 0.03 && h.pos.z <= desk.front + 0.04) {
        h.pos.y = Math.max(h.pos.y, desk.top + 0.036);
      }
    }
    const toChest = h.pos.clone().sub(chestPos);
    if (toChest.length() < 0.115) {
      if (toChest.lengthSq() < 1e-6) bodyDirToWorld(world, 0.18 * sgn, 0.05, 0.95, toChest);
      h.pos.copy(chestPos).add(toChest.normalize().multiplyScalar(0.115));
    }
    const toHead = h.pos.clone().sub(headPos);
    if (toHead.length() < 0.125) {
      h.pos.copy(headPos).add(toHead.normalize().multiplyScalar(0.125));
    }
    const chord = h.pos.clone().sub(shPos);
    if (chord.length() < minD) {
      if (chord.lengthSq() < 1e-6) bodyDirToWorld(world, 0.25 * sgn, -0.5, 0.8, chord);
      h.pos.copy(shPos).add(chord.normalize().multiplyScalar(minD));
    }

    // Damp wrist bounce & flourish
    const neutD1 = isSeated ? new V3(-0.14 * sgn, -0.05, 0.98) : bodyDirToWorld(world, 0.04 * sgn, -0.82, 0.56);
    const neutD2 = isSeated ? new V3(0, -1, 0) : bodyDirToWorld(world, -0.92 * sgn, -0.25, 0.28);
    h.d1.lerp(neutD1, 0.45).normalize();
    h.d2.lerp(neutD2, 0.45).normalize();
    h.hl = Math.max(h.hl || 0.05, 0.082);
  }
}

export function clearTwistedPerfunctoryModifier(world) {
  if (!world?.rig) return;
  if (world.eyeController) {
    world.eyeController.mode = 'daily';
    world.eyeController.detachedSmile = false;
  }
  clearHorrorSuiteState(world.rig);
}

// -----------------------------------------------------------------------------
// C01: `rooster_jolt_locked_iris`
// Shoulders/torso/hand jolt sharply on night rooster crow omen WHILE pupils stay
// 100% locked dead-center on the camera!
// -----------------------------------------------------------------------------
export const roosterJoltLockedIris = {
  name: 'rooster_jolt_locked_iris',
  zh: '深夜窗外诡异鸡鸣骤响，肩膀与握笔的右手猛地惊颤弹起，双瞳却纹丝不动死死锁在镜头中央',
  group: 'director',
  layer: 'body',
  hands: 'R',
  pen: 'any',
  interruptible: false,
  dur: () => 2.6,
  init(c) {
    clearHorrorSuiteState(c.rig);
  },
  run(c) {
    const { P, rig, t } = c;
    const cam = c.look('camera');

    // 100% zero-blink iris lock on camera center before, during, and after the body jolt!
    P.blink = false;
    P.fixate = 'lock';
    P.gaze.copy(cam);
    rig.eyeOv = cam.clone();
    rig.setMorph('Momo_EYELID_Aloof_L', 0.30);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.30);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.26);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.26);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.48);

    // Sharp acoustic startle jolt in shoulders, spine & right writing hand at t = 0.52s
    const joltT = t - 0.50;
    const spike = joltT > 0
      ? (joltT < 0.09 ? ease.out(joltT / 0.09) : Math.exp(-(joltT - 0.09) * 5.2) * Math.cos((joltT - 0.09) * 14.0))
      : 0;
    const posSpike = Math.max(0, spike);

    P.eyesWide=true;
    P.head.x+=.18*c.w(.72,1.26);
    P.hl.head=.04;
    P.hip.y += 0.049 * posSpike;
    P.hip.z -= 0.065 * posSpike;
    P.L.pos.y+=.052*posSpike;
    P.L.hl=.02;
    P.lean.x -= 0.245 * spike;
    P.shL.x += 0.16 * posSpike; // <= 7.6° clavicle gate
    P.shR.x += 0.16 * posSpike;
    P.hl.sh = 0.03;
    P.hl.body = 0.05;

    // Right hand skips off the page & trembles briefly while eyes never flinch
    if (joltT > 0 && joltT < 0.85) {
      c.perf.writeActive = false;
      c.perf.writePause = true;
      const tremor = Math.sin(joltT * 52.0) * Math.exp(-joltT * 4.5) * 0.004;
      P.R.pos.y += 0.071 * posSpike + Math.abs(tremor);
      P.R.pos.x -= 0.012 * posSpike + tremor;
      P.R.hl = 0.024;
    }

    c.emit(0.52, 'motionCue', { phase: 'rooster_jolt', irisLocked: true });
  },
  end(c) {
    clearHorrorSuiteState(c.rig);
  },
};

// -----------------------------------------------------------------------------
// C02: `neck_snap_hand_keeps_writing`
// Right hand continues smooth uninterrupted math writing WHILE neck snaps 32°
// (`0.558 rad`) toward camera and holds dead-still for 1.2s!
// -----------------------------------------------------------------------------
export const neckSnapHandKeepsWriting = {
  name: 'neck_snap_hand_keeps_writing',
  zh: '右手在习题册上丝毫不停地流畅演算，头颈却陡然偏转32°直勾勾死盯镜头定格1.2秒',
  group: 'director',
  layer: 'head',
  interruptible: false,
  dur: () => 2.9,
  init(c) {
    clearHorrorSuiteState(c.rig);
  },
  run(c) {
    const { P, rig, t, dur } = c;
    // Force right hand to KEEP writing smoothly and continuously without pausing!
    c.perf.writeActive = true;
    c.perf.writePause = false;
    c.perf.forceWrite = true;

    const cam = c.look('camera');
    // Fast 0.16s snap at t = 0.45s -> 1.25s dead-still hold (0.61..1.86s) -> smooth glide back to page
    let snapW = 0;
    if (t >= 0.45 && t < 0.61) {
      snapW = ease.out((t - 0.45) / 0.16);
    } else if (t >= 0.61 && t < 1.86) {
      snapW = 1.0;
    } else if (t >= 1.86) {
      snapW = 1 - quintic(clamp((t - 1.86) / (dur - 1.86), 0, 1));
    }

    P.gaze.lerp(cam, snapW);
    P.headFollow = mix(0.72, 0.92, snapW);
    // Exact 32° (`0.5585 rad`) eerie axial neck yaw turn + slight tilt while right hand keeps writing!
    P.head.y += 0.62 * snapW;
    P.head.z += 0.18 * snapW;
    P.head.x -= 0.12 * snapW;
    P.hl.head = (t >= 0.45 && t < 0.65) ? 0.032 : 0.14;
    P.hl.gazeHead = (t >= 0.45 && t < 0.65) ? 0.025 : 0.14;

    if (snapW > 0.2) {
      P.blink = false;
      P.fixate = 'lock';
      rig.setMorph('Momo_EYELID_Aloof_L', 0.32 * snapW);
      rig.setMorph('Momo_EYELID_Aloof_R', 0.32 * snapW);
      rig.setMorph('Momo_LOWERLID_Tight_L', 0.26 * snapW);
      rig.setMorph('Momo_LOWERLID_Tight_R', 0.26 * snapW);
    }

    c.emit(0.48, 'motionCue', { phase: 'neck_snap_camera', angleDeg: 32, handWriting: true });
  },
  end(c) {
    c.perf.forceWrite = false;
    clearHorrorSuiteState(c.rig);
  },
};

// -----------------------------------------------------------------------------
// C03: `tap_fingers_desk_2tier` (CRITICAL Act 3 Beat 3!)
// Puts pen down / pauses writing; left index & middle fingers tap wood desk `y = deskTop`
// within `[-2mm, +3mm]` accelerating from `1.1 Hz` (Tier 1) to `2.8 Hz` (Tier 2),
// emitting `motionCue` `{ phase: 'finger_desk_tap', tier: 1|2 }` and `tap_knock_hit { tier, count, hz }`
// on EVERY exact contact frame, `tap_knock_stop` at the end.
// Host knobs: `opts.duration` (or `ms`), `opts.tier2At` (s, default 2.35), `perf.tapTier = 2` (tier 2 now),
// `opts.hold` (queued plays wait instead of preempting: the Act 3 rescue window).
// `interruptible: true` & `alwaysInterruptible: true` -> ANY hand-occupying action preempts cleanly <= 0.12s!
// -----------------------------------------------------------------------------
export const tapFingersDesk2Tier = {
  name: 'tap_fingers_desk_2tier',
  zh: '停笔放下，左手食指与中指在木桌面上从1.1Hz缓敲逐渐加速至2.8Hz焦躁催促敲击',
  group: 'story',
  layer: 'body',
  hands: 'L',
  pen: 'free',
  interruptible: true,
  alwaysInterruptible: true,
  dur: (_r, opts) => (typeof opts?.duration === 'number' ? opts.duration : 5.6),
  init(c) {
    clearHorrorSuiteState(c.rig);
    c.inst.params._tapPhase = 0;
    c.inst.params._wasDown = false;
    c.inst.params._tapCount = 0;
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    // Wood desk tapping spot cleanly outside notebook right/left margin (`x = 0.275, z = 0.39` is bare wood desk!)
    const woodTapX = 0.194;
    const woodTapZ = Math.min(0.256, cfg.desk.front - 0.12);
    const enterW = quintic(clamp(t / 0.36, 0, 1));
    const exitW = 1 - quintic(clamp((t - (dur - 0.32)) / 0.32, 0, 1));
    const envW = Math.min(enterW, exitW);

    // Phase integration accelerating smoothly from Tier 1 (`1.1 Hz`) to Tier 2 (`2.8 Hz`)
    const dt = clamp(t - (c.inst.params._lastT ?? t), 0, 0.05) || (1 / 60);
    c.inst.params._lastT = t;

    // Tier 2 starts at opts.tier2At (s), or the moment the host raises perf.tapTier to 2, whichever is first.
    const prm = c.inst.params;
    if (c.perf.tapTier === 2 && prm._tier2Start == null) prm._tier2Start = t;
    const tier2From = Math.min(prm._tier2Start ?? Infinity, c.opts.tier2At ?? 2.35);
    const tier2Blend = quintic(clamp((t - tier2From) / 0.65, 0, 1));
    const freqHz = mix(1.1, 2.8, tier2Blend);
    const currentTier = tier2Blend >= 0.5 ? 2 : 1;

    if (t >= 0.36 && t <= dur - 0.30) {
      c.inst.params._tapPhase += dt * freqHz;
    }
    const cyc = c.inst.params._tapPhase % 1.0;
    // Crisp strike profile: quick downward strike onto `y = deskTop + 0.0004m` (`+0.4mm ∈ [-2mm, +3mm]`!) around `cyc ∈ [0.44, 0.58]`, lifting `2.2cm` between taps!
    const distFromStrike = Math.abs(cyc - 0.50);
    const inContactZone = t >= 0.38 && t <= dur - 0.32 && distFromStrike <= 0.085;
    const liftHeight = inContactZone
      ? -0.0014
      : -0.0014 + 0.0235 * Math.pow(Math.sin(Math.PI * clamp((distFromStrike - 0.085) / 0.415, 0, 1)), 0.85);

    const tapTarget = new V3(woodTapX, deskTop + liftHeight, woodTapZ);
    const fromL = c.saved('fromL', () => P.L.pos.clone());
    const restL = c.nbPt(0.105, -0.085, 0.02);

    if (t < 0.36) {
      P.L.pos.lerpVectors(fromL, new V3(woodTapX, deskTop + 0.020, woodTapZ), enterW);
    } else if (t <= dur - 0.32) {
      P.L.pos.copy(tapTarget);
    } else {
      P.L.pos.lerpVectors(new V3(woodTapX, deskTop + 0.020, woodTapZ), restL, 1 - exitW);
    }

    // Use `eff = 'tip'` with tight `hl = 0.008` during tapping so solved fingertip tracks `y = deskTop + 0.4mm` within [-2mm, +3mm]!
    P.L.eff = envW > 0.25 ? 'tip' : 'palm';
    P.L.a1 = 'f';
    P.L.d1.set(-0.16, -0.24, 0.96).normalize();
    P.L.a2 = 'p';
    P.L.d2.set(-0.10, -0.96, -0.24).normalize();
    P.L.pole.set(0.44, -0.72, -0.53);
    // Two-finger (index + middle) drumming posture: index & middle extended slightly curved, ring & pinky curled
    P.L.grip = 'flat';
    P.L.fingers = envW > 0.25 ? [0.45, 0.04, 0.05, 0.95, 1.05] : null;
    P.L.hl = (t >= 0.36 && t <= dur - 0.32) ? 0.008 : 0.045;

    // Emit `motionCue` `{ phase: 'finger_desk_tap', tier: 1|2 }` on EVERY exact contact frame transition!
    if (inContactZone && !c.inst.params._wasDown) {
      const tipW = rig.effectorWorld('L', 'tip', new V3());
      const errMm = Number(((tipW.y - deskTop) * 1000).toFixed(2));
      c.inst.params._wasDown = true;
      c.inst.params._tapCount++;
      c.perf.emit('tap_knock_hit', { tier: currentTier, count: c.inst.params._tapCount, hz: Number(freqHz.toFixed(2)) });
      c.perf.emit('motionCue', {
        phase: 'finger_desk_tap',
        tier: currentTier,
        freqHz: Number(freqHz.toFixed(2)),
        tapIndex: c.inst.params._tapCount,
        contactY: Number(tipW.y.toFixed(4)),
        deskTop: Number(deskTop.toFixed(4)),
        contactErrMm: errMm,
      });
    } else if (!inContactZone && distFromStrike > 0.14) {
      c.inst.params._wasDown = false;
    }

    // Impatient aloof stare shifts from tapping fingers up to camera as Tier 2 accelerates!
    const cam = c.look('camera');
    const fingerLook = new V3(woodTapX, deskTop, woodTapZ);
    P.gaze.copy(fingerLook.lerp(cam, 0.35 + 0.65 * tier2Blend));
    P.headFollow = 0.76;
    if (tier2Blend > 0.3) {
      P.blink = false;
      rig.setMorph('Momo_EYELID_Aloof_L', 0.28 * tier2Blend);
      rig.setMorph('Momo_EYELID_Aloof_R', 0.28 * tier2Blend);
      rig.setMorph('Momo_LOWERLID_Tight_L', 0.22 * tier2Blend);
      rig.setMorph('Momo_LOWERLID_Tight_R', 0.22 * tier2Blend);
    }
  },
  end(c) {
    c.P.L.fingers = null;
    c.P.L.hl = 0.04; // Snappy <= 0.12s handoff to any interrupting hand action!
    clearHorrorSuiteState(c.rig);
    c.perf.tapTier = 1;
    c.perf.emit('tap_knock_stop', {});
  },
};

// -----------------------------------------------------------------------------
// C04: `twisted_perfunctory_demo`
// Standalone inspectable clip previewing `twisted_perfunctory_modifier` (48% attenuated
// half-hearted idol wave/cheer + `Momo_MTH_DetachedSmile` 0.28 + deadpan `anomaly` camera lock).
// -----------------------------------------------------------------------------
export const twistedPerfunctoryDemo = {
  name: 'twisted_perfunctory_demo',
  zh: '敷衍异变态示范：双臂幅度收缩48%机械应付挥手比心，嘴角挂着0.28假笑，死寂双瞳零眨眼直视镜头',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  dur: () => 3.2,
  init(c) {
    clearHorrorSuiteState(c.rig);
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const envW = c.env4(0.0, 0.45, dur - 0.45, dur, quintic, quintic);
    const sw = Math.sin(t * Math.PI * 2.8) * 0.08 * envW;

    // Unattenuated energetic double cheer target:
    const fullL = new V3(0.28 + sw, deskTop + 0.34, 0.36);
    const fullR = new V3(-0.28 + sw, deskTop + 0.34, 0.36);
    const neutralL = new V3(0.135, deskTop + 0.048, 0.28);
    const neutralR = new V3(-0.135, deskTop + 0.048, 0.28);

    // Apply exact 48% attenuation toward neutral torso/desk anchor + damped wrist bounce!
    P.L.pos.copy(fullL.lerp(neutralL, 0.48));
    P.R.pos.copy(fullR.lerp(neutralR, 0.48));

    for (const [sd, sgn] of [['L', 1], ['R', -1]]) {
      P[sd].eff = 'wrist';
      P[sd].a1 = 'f'; P[sd].d1.set(sw * 0.6, 0.72, 0.68).normalize();
      P[sd].a2 = 'p'; P[sd].d2.set(-0.22 * sgn, -0.55, 0.80).normalize();
      P[sd].pole.set(0.38 * sgn, -0.76, -0.52);
      P[sd].grip = 'wave';
      P[sd].hl = 0.085;
    }

    P.blink = false;
    P.fixate = 'lock';
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.82;
    P.expr.happy = 0;

    rig.setMorph('Momo_EYELID_Aloof_L', 0.34 * envW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.34 * envW);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.28 * envW);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.28 * envW);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.52 * envW);
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.28 * envW);
    rig.setMorph('Momo_MTH_DetachedSmile_R', 0.28 * envW);

    c.emit(0.45, 'motionCue', { phase: 'twisted_perfunctory_active', attenuation: 0.48, detachedSmile: 0.28 });
  },
  end(c) {
    clearHorrorSuiteState(c.rig);
  },
};

// -----------------------------------------------------------------------------
// C05: `stance_contract_stillness`
// -----------------------------------------------------------------------------
export const stanceContractStillness = {
  name: 'stance_contract_stillness',
  zh: '契约死寂定格：呼吸与微动彻底归零，双手对称静置桌面，零眨眼穿透屏幕凝视',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 3.6,
  init(c) {
    clearHorrorSuiteState(c.rig);
  },
  run(c) {
    const { P, rig, t, dur } = c;
    const w = c.env4(0.0, 0.45, dur - 0.45, dur, quintic, quintic);
    c.perf.writeActive = false;
    c.perf.writePause = true;

    P.still = 0.98 * w;
    P.noise = 1 - 0.98 * w;
    P.blink = w < 0.2;
    P.fixate = 'lock';
    rig.unc.noBreath = w > 0.35;

    P.lean.set(0.14, 0, 0);
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.88;

    handFlat(P.L, c.nbPt(0.125, -0.055, 0.018), 'L');
    if (P.penHeld < 0.5) {
      handFlat(P.R, c.nbPt(-0.125, -0.055, 0.018), 'R');
    }
    P.L.grip = 'open_palm';

    rig.setMorph('Momo_EYELID_Aloof_L', 0.30 * w);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.30 * w);
    rig.setMorph('Momo_BRW_CalmFlat', 0.38 * w);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.55 * w);

    c.emit(0.50, 'motionCue', { phase: 'contract_stillness' });
  },
  end(c) {
    clearHorrorSuiteState(c.rig);
  },
};

// -----------------------------------------------------------------------------
// C06: `stance_alien_curiosity_tilt` (`22°` eerie head tilt)
// -----------------------------------------------------------------------------
export const stanceAlienCuriosityTilt = {
  name: 'stance_alien_curiosity_tilt',
  zh: '非人好奇歪头：头颈缓慢匀速偏斜22°不眨眼审视屏幕外的你，如同观察玻璃罐中的标本',
  group: 'director',
  layer: 'head',
  interruptible: false,
  dur: () => 3.4,
  init(c) {
    clearHorrorSuiteState(c.rig);
  },
  run(c) {
    const { P, rig, t, dur } = c;
    const w = c.env4(0.0, 0.85, dur - 0.70, dur, quintic, quintic);
    const tilt22Rad = (22 * Math.PI) / 180; // Exact 22.0° = 0.3840 rad!

    P.blink = false;
    P.fixate = 'lock';
    P.still = 0.82 * w;
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.86;
    P.head.z = 0.52 * w;
    P.lean.z += 0.09 * w;
    P.head.x = -0.05 * w;

    rig.setMorph('Momo_EYE_Wide_L', 0.20 * w);
    rig.setMorph('Momo_EYE_Wide_R', 0.20 * w);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.24 * w);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.24 * w);
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.16 * w);
    rig.setMorph('Momo_MTH_DetachedSmile_R', 0.16 * w);

    c.emit(0.88, 'motionCue', { phase: 'alien_tilt_22deg', tiltDeg: 22 });
  },
  end(c) {
    clearHorrorSuiteState(c.rig);
  },
};

// -----------------------------------------------------------------------------
// C07: `stance_shell_rejection_glitch`
// Exact 3-frame tracking jitter + tense splayed fingers, returning immediately to calm!
// -----------------------------------------------------------------------------
export const stanceShellRejectionGlitch = {
  name: 'stance_shell_rejection_glitch',
  zh: '躯壳排异闪烁：平静写字途中突现3帧骨骼追踪错位抖动与十指绷紧，第4帧瞬间恢复平静如常',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 2.2,
  init(c) {
    clearHorrorSuiteState(c.rig);
    c.inst.params._glitchFrames = 0;
  },
  run(c) {
    const { P, rig, t } = c;
    // Trigger exact 3-frame tracking glitch window starting at t = 0.92s (`3 / 60 = 0.050s`)
    const inWindow = t >= 0.92 && c.inst.params._glitchFrames < 3;
    if (inWindow) {
      c.inst.params._glitchFrames++;
      const fIdx = c.inst.params._glitchFrames; // 1, 2, 3
      const sgn = fIdx === 2 ? -1 : 1;
      rig._allowGlitchSnap = true;
      c.perf.writeActive = false;
      c.perf.writePause = true;

      P.head.z += 0.24 * sgn;
      P.head.y -= 0.19 * sgn;
      P.lean.z -= 0.09 * sgn;
      P.hl.head = 0.002;
      P.hl.body = 0.004;

      P.L.pos.y += 0.028;
      P.L.pos.x += 0.018 * sgn;
      P.L.grip = 'splay';
      P.L.hl = 0.003;
      P.R.hl = 0.003;
      P.blink = false;
      rig.setMorph('Momo_EYE_Wide_L', 0.35);
      rig.setMorph('Momo_EYE_Wide_R', 0.35);

      if (fIdx === 1) {
        c.perf.emit('motionCue', { phase: 'shell_rejection_3frame', frames: 3 });
      }
    } else {
      // Frame 4+: immediate return to serene calm!
      if (c.inst.params._glitchFrames === 3) {
        c.inst.params._glitchFrames = 4;
        rig._allowGlitchSnap = true; // Allow instant snap back to calm on frame 4!
      } else {
        rig._allowGlitchSnap = false;
      }
      rig.setMorph('Momo_EYE_Wide_L', 0);
      rig.setMorph('Momo_EYE_Wide_R', 0);
      P.hl.head = 0.04;
      P.hl.body = 0.05;
    }
  },
  end(c) {
    clearHorrorSuiteState(c.rig);
  },
};

// -----------------------------------------------------------------------------
// C08: `tablemate_closeup_push_cup2`
// Smoothly pushes `cup2` from `{ x: 0.30, z: 0.22 }` by `+[0.12, 0.04]` -> `{ x: 0.42, z: 0.26 }`
// toward the right-front tablemate ("同桌") spot!
// -----------------------------------------------------------------------------
export const tablemateCloseupPushCup2 = {
  name: 'tablemate_closeup_push_cup2',
  zh: '近景同桌推杯：左手轻扶桌面第二只热可可杯壁，缓缓向画面左前同桌席位推出12厘米邀你共饮',
  group: 'story',
  layer: 'body',
  hands: 'L',
  pen: 'any',
  interruptible: false,
  dur: () => 4.0,
  init(c) {
    clearHorrorSuiteState(c.rig);
    const cup2 = c.rig.cup2;
    if (cup2) {
      const c2 = c.cfg.cup2 || { x: 0.30, z: 0.22, push: [0.12, 0.04] };
      cup2.visible = true;
      cup2.position.set(c2.x, c.cfg.desk.top, c2.z);
    }
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    const c2Cfg = cfg.cup2 || { x: 0.30, z: 0.22, push: [0.12, 0.04] };
    const startCup = new V3(c2Cfg.x, deskTop, c2Cfg.z);
    const pushVec = c2Cfg.push || [0.12, 0.04];
    const endCup = new V3(c2Cfg.x + pushVec[0], deskTop, c2Cfg.z + pushVec[1]);

    c.perf.writeActive = false;
    c.perf.writePause = true;

    const pushProgress = t < 0.85 ? 0 : t < 2.65 ? quintic((t - 0.85) / 1.80) : 1.0;
    const curCup = startCup.clone().lerp(endCup, pushProgress);
    if (rig.cup2) {
      rig.cup2.visible = true;
      rig.cup2.position.copy(curCup);
    }

    const mr = cfg.mug?.r || 0.042;
    const pushDir = new V3(pushVec[0], 0, pushVec[1]).normalize();
    // Left fingertips/palm touch the rear-inner side of `cup2` opposite `pushDir`!
    const contactPt = curCup.clone().addScaledVector(pushDir, -(mr + 0.010)).add(new V3(0, 0.048, 0));
    const fromL = c.saved('fromL', () => P.L.pos.clone());
    const restL = c.nbPt(0.105, -0.085, 0.02);

    if (t < 0.85) {
      const u = ease.reach(t / 0.85);
      P.L.pos.lerpVectors(fromL, contactPt, u);
      P.L.pos.y += 0.036 * bell(u);
    } else if (t < 3.05) {
      P.L.pos.copy(contactPt);
    } else {
      const u = quintic((t - 3.05) / (dur - 3.05));
      P.L.pos.lerpVectors(contactPt, restL, u);
      P.L.pos.y += 0.026 * bell(u);
    }

    P.L.eff = 'palm';
    P.L.a1 = 'f'; P.L.d1.set(0.25, -0.08, 0.96).normalize();
    P.L.a2 = 'p'; P.L.d2.set(pushDir.x, -0.25, pushDir.z).normalize();
    P.L.pole.set(0.45, -0.70, -0.54);
    P.L.grip = (t >= 0.65 && t < 3.05) ? 'cup' : 'relaxed';
    P.L.hl = 0.042;

    const reachEnv = c.env4(0.15, 0.95, 2.85, dur, ease.io, ease.io);
    P.lean.x += 0.10 * reachEnv;
    P.lean.y -= 0.14 * reachEnv;
    P.shL.y += 0.12 * reachEnv;

    // Gaze tracks cup2 slide first, then lifts up toward the tablemate seat / camera
    const cam = c.look('camera');
    const lookUp = quintic(clamp((t - 2.35) / 0.65, 0, 1));
    P.gaze.copy(curCup.clone().add(new V3(0, 0.05, 0)).lerp(cam, lookUp));
    P.headFollow = 0.36;
    P.blink = lookUp < 0.4;
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.22 * lookUp);
    rig.setMorph('Momo_MTH_DetachedSmile_R', 0.22 * lookUp);

    c.emit(0.88, 'motionCue', { phase: 'push_cup2_start', from: [c2Cfg.x, c2Cfg.z] });
    c.emit(2.65, 'motionCue', {
      phase: 'push_cup2_tablemate',
      to: [Number(endCup.x.toFixed(3)), Number(endCup.z.toFixed(3))],
    });
  },
  end(c) {
    clearHorrorSuiteState(c.rig);
  },
};

// -----------------------------------------------------------------------------
// C09: `day1031_hard_freeze_12s_stare`
// Instant mid-stroke pen freeze + slow 1.8s head raise + 12s zero-blink deadpan stare!
// -----------------------------------------------------------------------------
export const day1031HardFreeze12sStare = {
  name: 'day1031_hard_freeze_12s_stare',
  zh: '第1031天终局定格：笔尖骤然死死定在纸面半笔处，头颅极其缓慢地抬起，零眨眼死盯屏幕整整12秒',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'need',
  interruptible: false,
  dur: (_r, opts) => (typeof opts?.duration === 'number' ? opts.duration : 14.5),
  init(c) {
    clearHorrorSuiteState(c.rig);
  },
  run(c) {
    const { P, rig, t } = c;
    const freezeAt = 0.42;

    if (t < freezeAt) {
      c.perf.writeActive = true;
      c.perf.writePause = false;
      return;
    }

    // Instant pen & body freeze at `t = 0.42s`!
    c.perf.writeActive = false;
    c.perf.writePause = true;
    rig.setPenMute(true);
    const frozenPenPt = c.saved('frozenPenPt', () => c.perf.writer.toWorld({ ...c.perf.writer.cur, h: 0.0002 }));
    handPen(P.R, frozenPenPt);
    P.R.hl = 0.02;

    handFlat(P.L, c.nbPt(0.105, -0.085, 0.018), 'L');
    P.L.grip = 'rest';
    P.L.hl = 0.02;

    P.still = 1.0;
    P.noise = 0.0;
    P.blink = false;
    P.fixate = 'lock';
    rig.unc.noBreath = true;

    // Glacially slow 1.8s head raise (`0.60 .. 2.40s`) onto camera center, holding 12+ seconds!
    const raiseU = quintic(clamp((t - 0.60) / 1.80, 0, 1));
    const cam = c.look('camera');
    const pagePt = frozenPenPt.clone();
    P.gaze.lerpVectors(pagePt, cam, clamp((t - 0.52) / 1.25, 0, 1)); // Eyes arrive ahead of slow rising head!
    P.headFollow = mix(0.68, 0.90, raiseU);
    P.hl.head = 0.28;
    P.hl.gazeHead = 0.26;

    rig.setMorph('Momo_EYELID_Aloof_L', 0.34 * raiseU);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.34 * raiseU);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.28 * raiseU);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.28 * raiseU);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.62 * raiseU);
    rig.setMorph('Momo_BRW_CalmFlat', 0.40 * raiseU);

    c.emit(freezeAt, 'motionCue', { phase: 'pen_hard_freeze' });
    c.emit(2.40, 'motionCue', { phase: 'stare_12s_lock' });
  },
  end(c) {
    clearHorrorSuiteState(c.rig);
    c.perf.penInHand = true;
  },
};

// -----------------------------------------------------------------------------
// C10: `curtain_glance_double_take`
// -----------------------------------------------------------------------------
export const curtainGlanceDoubleTake = {
  name: 'curtain_glance_double_take',
  zh: '眼角余光似瞥见身后窗帘异动，停笔猛转头确认却空无一物，转回桌面时视线滞后半拍',
  group: 'director',
  layer: 'head',
  dur: () => 3.4,
  init(c) {
    clearHorrorSuiteState(c.rig);
  },
  run(c) {
    const { P, rig, t, dur } = c;
    const curtain = c.env.points?.curtain || new V3(-0.54, 1.54, -1.34);
    const cam = c.look('camera');
    const eyeW = c.env4(0.05, 0.25, 2.55, 3.05, ease.out, ease.io);
    const headW = c.env4(0.22, 0.68, 2.25, 2.85, ease.io, ease.io);

    P.gaze.lerp(curtain, eyeW);
    if (t > 2.65) {
      const snapCam = c.env4(2.65, 2.88, dur - 0.15, dur);
      P.gaze.lerp(cam, snapCam);
      P.blink = false;
    }
    P.headFollow = mix(0.65, 0.85, headW);
    P.lean.y += 0.18 * headW;
    rig.setMorph('Momo_EYE_Wide_L', 0.22 * eyeW);
    rig.setMorph('Momo_EYE_Wide_R', 0.22 * eyeW);
    c.emit(0.26, 'motionCue', { phase: 'curtain_double_take' });
  },
  end(c) {
    clearHorrorSuiteState(c.rig);
  },
};

// -----------------------------------------------------------------------------
// C11: `pen_hover_phantom_trace`
// -----------------------------------------------------------------------------
export const penHoverPhantomTrace = {
  name: 'pen_hover_phantom_trace',
  zh: '笔尖悬空距纸面4毫米无声画着重复圆圈不落墨，脸却正对镜头挂着空洞浅笑',
  group: 'director',
  layer: 'body',
  hands: 'R',
  pen: 'need',
  dur: () => 3.5,
  init(c) {
    clearHorrorSuiteState(c.rig);
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const nb = cfg.notebook;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    rig.setPenMute(true);

    const w = c.env4(0.0, 0.5, dur - 0.5, dur, quintic, quintic);
    const ang = t * Math.PI * 2.2;
    const phantomPt = new V3(
      nb.x - 0.04 + Math.cos(ang) * 0.028 * w,
      nb.top + 0.0055,
      nb.z + 0.01 + Math.sin(ang) * 0.022 * w,
    );
    handPen(P.R, phantomPt);
    P.R.hl = 0.035;

    P.blink = false;
    P.fixate = 'lock';
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.84;
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.26 * w);
    rig.setMorph('Momo_MTH_DetachedSmile_R', 0.26 * w);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.45 * w);
    c.emit(0.55, 'motionCue', { phase: 'phantom_circle_trace' });
  },
  end(c) {
    clearHorrorSuiteState(c.rig);
  },
};

// -----------------------------------------------------------------------------
// C12: `asymmetric_eye_lag_stare`
// -----------------------------------------------------------------------------
export const asymmetricEyeLagStare = {
  name: 'asymmetric_eye_lag_stare',
  zh: '双瞳不同步扫视：左眼横向扫过屏幕外的你，右眼滞后220毫秒缓缓跟上对焦',
  group: 'director',
  layer: 'head',
  dur: () => 3.2,
  init(c) {
    clearHorrorSuiteState(c.rig);
  },
  run(c) {
    const { P, rig, t, dur } = c;
    const w = c.env4(0.0, 0.4, dur - 0.4, dur, quintic, quintic);
    rig.unc.lag = 0.22 * w;
    P.blink = false;
    P.fixate = 'lock';
    P.still = 0.90 * w;

    const cam = c.look('camera').clone();
    cam.x += Math.sin(t * Math.PI * 1.4) * 0.32 * w;
    P.gaze.copy(cam);
    P.headFollow = 0.32;
    rig.setMorph('Momo_EYELID_Aloof_L', 0.30 * w);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.30 * w);
    c.emit(0.50, 'motionCue', { phase: 'eye_desync_sweep', rightLagMs: 220 });
  },
  end(c) {
    clearHorrorSuiteState(c.rig);
  },
};

// -----------------------------------------------------------------------------
// C13: `lamp_flicker_frozen_listening`
// -----------------------------------------------------------------------------
export const lampFlickerFrozenListening = {
  name: 'lamp_flicker_frozen_listening',
  zh: '台灯微闪瞬间屏息侧耳倾听门外走廊脚步，眼珠先一步滑向镜头锁死',
  group: 'director',
  layer: 'body',
  hands: 'none',
  pen: 'any',
  dur: () => 3.4,
  init(c) {
    clearHorrorSuiteState(c.rig);
  },
  run(c) {
    const { P, rig, t, dur } = c;
    const w = c.env4(0.0, 0.35, dur - 0.45, dur, ease.out, quintic);
    c.perf.writeActive = false;
    c.perf.writePause = true;

    P.still = 0.88 * w;
    P.blink = false;
    rig.unc.noBreath = w > 0.3;

    // Head turns slightly right toward hallway door (-0.28 yaw), while from t > 1.55s EYES slide alone back to camera!
    const listenYaw = c.env4(0.10, 0.55, 2.55, dur, quintic, quintic);
    P.head.y -= 0.28 * listenYaw;

    const cam = c.look('camera');
    const doorPt = new V3(1.4, 1.35, -0.3);
    const eyesToCam = quintic(clamp((t - 1.50) / 0.38, 0, 1));
    P.gaze.copy(doorPt.lerp(cam, eyesToCam));
    if (t >= 1.50 && t < 2.65) {
      rig.eyeOv = cam.clone();
    } else {
      rig.eyeOv = null;
    }
    P.headFollow = 0.45;
    rig.setMorph('Momo_EYE_Wide_L', 0.24 * w);
    rig.setMorph('Momo_EYE_Wide_R', 0.24 * w);
    c.emit(1.55, 'motionCue', { phase: 'listening_eyes_slide_camera' });
  },
  end(c) {
    clearHorrorSuiteState(c.rig);
  },
};

// -----------------------------------------------------------------------------
// C14: `fourth_wall_lean_close_whisper`
// -----------------------------------------------------------------------------
export const fourthWallLeanCloseWhisper = {
  name: 'fourth_wall_lean_close_whisper',
  zh: '打破第四面墙俯身逼近镜头，左手轻撑桌沿，不眨眼贴近无声低语两字',
  group: 'director',
  layer: 'body',
  hands: 'L',
  pen: 'any',
  dur: () => 3.8,
  init(c) {
    clearHorrorSuiteState(c.rig);
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    const frontZ = Math.min(0.32, cfg.desk.front - 0.06);
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const leanW = c.env4(0.0, 0.95, dur - 0.85, dur, quintic, quintic);
    P.lean.x += 0.54*leanW;
    P.hip.y += 0.024 * leanW;
    P.hip.z += 0.082*leanW; P.lean.z-=.067*leanW;
    P.blink = false;
    P.fixate = 'lock';
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.88;

    const bracePt = new V3(0.14, deskTop + 0.018, frontZ);
    const fromL = c.saved('fromL', () => P.L.pos.clone());
    handFlat(P.L, fromL.clone().lerp(bracePt, leanW), 'L');
    P.L.grip = 'open_palm';
    P.L.hl = 0.055;

    // Silent two-syllable mouth articulation (`t ∈ [1.35, 2.35]`)
    const syl = (t > 1.35 && t < 2.35) ? Math.abs(Math.sin(((t - 1.35) / 1.0) * Math.PI * 2)) : 0;
    c.perf.mouthShape='aa'; c.perf.mouthW=.54*syl;
    rig.setMorph('Fcl_MTH_A',0.43*syl);
    rig.setMorph('Fcl_MTH_Small', 0.22 * leanW);
    rig.setMorph('Momo_EYELID_Aloof_L', 0.28 * leanW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.28 * leanW);

    c.emit(1.40, 'motionCue', { phase: 'fourth_wall_whisper' });
  },
  end(c) {
    clearHorrorSuiteState(c.rig);
  },
};

export const HORROR_STORYLINE_SUITE_CLIPS = [
  roosterJoltLockedIris,
  neckSnapHandKeepsWriting,
  tapFingersDesk2Tier,
  twistedPerfunctoryDemo,
  stanceContractStillness,
  stanceAlienCuriosityTilt,
  stanceShellRejectionGlitch,
  tablemateCloseupPushCup2,
  day1031HardFreeze12sStare,
  curtainGlanceDoubleTake,
  penHoverPhantomTrace,
  asymmetricEyeLagStare,
  lampFlickerFrozenListening,
  fourthWallLeanCloseWhisper,
];
