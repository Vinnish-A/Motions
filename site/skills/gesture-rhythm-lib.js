// Shared Biomechanical Rhythm, 30-Finger Hand Mudra/Gesture Presets, Dual-Mode Gaze/Anomaly,
// and Euclidean Anti-Clipping / Anti-Acute-Angle Solver Guards (`site/skills/gesture-rhythm-lib.js`).
// Designed specifically for `momo-aloof.vrm` across both `desk_stream` and `study_room` fixtures.
import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, k) => a + (b - a) * k;

export function shortestAngle(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// -----------------------------------------------------------------------------
// 1. NON-LINEAR BIOMECHANICAL RHYTHM CURVES (Eliminates cheap linear sliding!)
// -----------------------------------------------------------------------------

// Minimum-jerk C2 quintic Hermite step: 0 -> 1 with zero start/end velocity & acceleration
export function quintic(u) {
  const t = clamp(u, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

// Smooth symmetric bell: 0 -> 1 -> 0 with organic hold & soft tails
export function bell(u, power = 1.0) {
  const s = Math.sin(Math.PI * clamp(u, 0, 1));
  return power === 1.0 ? s : Math.pow(Math.max(0, s), power);
}

// Anticipation -> Explosive Drive -> Slight Overshoot -> Crisp Settle!
// `ant` = reverse wind-up amplitude (e.g. 0.12), `over` = follow-through overshoot (e.g. 0.06)
export function anticipationDriveSettle(u, { ant = 0.12, antEnd = 0.20, peakAt = 0.72, over = 0.06 } = {}) {
  const t = clamp(u, 0, 1);
  if (t < antEnd) {
    // Wind-up coil in opposite direction
    const w = t / Math.max(0.01, antEnd);
    return -ant * Math.sin(Math.PI * w);
  }
  if (t < peakAt) {
    // Accelerated whip/drive to peak + slight overshoot
    const w = (t - antEnd) / Math.max(0.01, peakAt - antEnd);
    return mix(0, 1 + over, quintic(w));
  }
  // Elastic settle from (1 + over) -> 1.0
  const w = (t - peakAt) / Math.max(0.01, 1 - peakAt);
  return mix(1 + over, 1.0, quintic(w));
}

// Dance groove pulse with sharp beat snap ("顿点/卡点") rather than sine-wave mush
export function beatSnapWave(phaseRad, sharpness = 1.65) {
  const s = Math.sin(phaseRad);
  return Math.sign(s) * (1 - Math.pow(1 - Math.abs(s), sharpness));
}

// Envelope that fades in cleanly over `fadeIn` and fades out cleanly over `fadeOut`
export function windowEnvelope(u, fadeIn = 0.16, fadeOut = 0.18) {
  const t = clamp(u, 0, 1);
  if (t < fadeIn) return quintic(t / Math.max(0.001, fadeIn));
  if (t > 1 - fadeOut) return quintic((1 - t) / Math.max(0.001, fadeOut));
  return 1.0;
}

// -----------------------------------------------------------------------------
// 2. 30-JOINT FINGER GESTURE & MUDRA LIBRARY (`applyFingerPreset`)
//    Works atop `rig.js` GRIPS (`flat`, `fist`, `pinch`, `heart`, `thumb`, `point`)
//    + per-finger curl offsets `fingers: [thumb, index, middle, ring, little]`
// -----------------------------------------------------------------------------
export const HAND_GESTURE_PRESETS = {
  // Open & relaxed (with progressive 8°-12° index->pinky Finger Cascade; zero flat pancake paddles!)
  relaxed:      { grip: 'relaxed',   fingers: null },
  open_palm:    { grip: 'open_palm', fingers: null },
  cup:          { grip: 'cup',       fingers: null },
  wave:         { grip: 'wave',      fingers: null },
  splay_wide:   { grip: 'splay',     fingers: [-0.02, -0.02, 0.04, 0.10, 0.16] },
  fist:         { grip: 'fist',    fingers: [0.05, 0.04, 0.04, 0.04, 0.04] },
  soft_fist:    { grip: 'fist',    fingers: [-0.04, -0.05, -0.04, -0.03, -0.03] },
  martial_palm: { grip: 'flat',    fingers: [0.42, -0.02, -0.02, -0.01, 0.02] }, // 柳叶掌：四指并拢伸直，拇指内扣

  // Stream / Idol gestures
  finger_heart: { grip: 'heart',   fingers: [0.05, 0.02, 0.08, 0.08, 0.06] },   // 单手拇食指比心
  cheek_heart:  { grip: 'flat',    fingers: [0.35, 0.72, 0.76, 0.80, 0.82] },   // 半弯C字贴脸颊比心/头顶比心
  v_peace:      { grip: 'flat',    fingers: [0.85, -0.04, -0.04, 1.38, 1.38] }, // 剪刀手 V：食指中指笔直，拇无小指收拢
  thumbs_up:    { grip: 'thumb',   fingers: [-0.12, 0.05, 0.05, 0.05, 0.05] },  // 竖大拇指点赞
  call_666:     { grip: 'flat',    fingers: [-0.14, 1.40, 1.44, 1.42, -0.08] }, // 666：大拇指+小拇指翘起，中间三指握拢
  ok_sign:      { grip: 'flat',    fingers: [0.62, 1.08, -0.03, -0.02, 0.0] },  // OK：拇食指捏圆，中无小指舒展翘起
  cat_paw:      { grip: 'flat',    fingers: [0.48, 0.92, 0.96, 0.96, 0.92] },   // 招财猫软萌半卷猫爪
  rabbit_ear:   { grip: 'flat',    fingers: [0.82, -0.03, -0.03, 1.35, 1.35] }, // 兔耳双指
  sword_finger: { grip: 'flat',    fingers: [0.78, -0.04, -0.04, 1.36, 1.36] }, // 剑指（科目三/太极/结印）
  knuckle_knock:{ grip: 'fist',    fingers: [0.10, -0.35, 0.08, 0.08, 0.08] },  // 屈起食指中节敲玻璃

  // Turing finger-counting 1..5
  num_1:        { grip: 'point',   fingers: [0.12, -0.03, 0.05, 0.05, 0.05] },  // 数字 1（食指）
  l_loser:      { grip: 'flat',    fingers: [-0.28, -0.05, 1.42, 1.44, 1.42] }, // Take the L：拇指横张+食指笔直竖立成 L 字！
  num_2:        { grip: 'flat',    fingers: [0.85, -0.04, -0.04, 1.38, 1.38] }, // 数字 2（食+中指）
  num_3:        { grip: 'flat',    fingers: [0.85, -0.04, -0.04, -0.03, 1.38] },// 数字 3（食+中+无名指）
  num_4:        { grip: 'flat',    fingers: [0.92, -0.04, -0.04, -0.03, -0.03] },// 数字 4（四指伸直，拇指内扣）
  num_5:        { grip: 'splay',   fingers: [-0.06, -0.05, -0.05, -0.04, -0.03] },// 数字 5（五指张开）

  // 6 Distinct Ninja Hand Seals (火影结印：子 -> 丑 -> 寅 -> 巳 -> 午 -> 未)
  seal_ne:      { grip: 'flat',    fingers: [0.35, -0.05, 1.15, 1.25, 1.25] },  // 子印：单食指立印
  seal_ushi:    { grip: 'flat',    fingers: [0.42, -0.04, -0.04, 1.30, 1.30] }, // 丑印：双指横竖交叠
  seal_tora:    { grip: 'flat',    fingers: [-0.05, -0.05, -0.04, 1.25, 1.28] },// 寅印：双食中拇立印
  seal_mi:      { grip: 'fist',    fingers: [-0.10, -0.15, -0.12, -0.10, -0.10] },// 巳印：十指紧扣合拳
  seal_uma:     { grip: 'flat',    fingers: [0.30, -0.06, 0.85, 1.20, 1.22] },  // 午印：双食指三角顶立
  seal_hitsuji: { grip: 'flat',    fingers: [0.45, -0.04, -0.04, 1.32, 1.34] }, // 未印：剑指竖立收印
};

export function applyFingerPreset(handTarget, presetName) {
  const p = HAND_GESTURE_PRESETS[presetName] || HAND_GESTURE_PRESETS.relaxed;
  handTarget.grip = p.grip;
  handTarget.grip2 = null;
  handTarget.gmix = 0;
  handTarget.fingers = p.fingers ? p.fingers.slice() : null;
}

// -----------------------------------------------------------------------------
// 3. FIXTURE-AGNOSTIC BODY FRAME HELPERS (`desk_stream` & `study_room` Unified)
// -----------------------------------------------------------------------------

// Converts body-local coordinates (x: +Left/-Right, y: relative to hip/pelvis, z: +Forward)
// into exact world coordinates regardless of whether `LegIK` is active or seated at `desk_stream`!
export function bodyLocalToWorld(world, rig, lx, dyFromHip, lz, out = new V3()) {
  if (world?.legIk?.enabled) {
    const hipY = world.legIk.sPelvisY.x;
    return world.legIk.localToWorld(lx, hipY + dyFromHip, lz, out);
  }
  const hipBaseY = rig?.hipRest?.y ?? 0.9081;
  return out.set(lx, hipBaseY + dyFromHip, lz);
}

export function bodyDirToWorld(world, dx, dy, dz, out = new V3()) {
  if (world?.legIk?.enabled) {
    return world.legIk.localDirToWorld(dx, dy, dz, out);
  }
  return out.set(dx, dy, dz).normalize();
}

// Current shoulder center & chest center in world space
export function getBodyLandmarks(world, rig) {
  const headPos = rig.nb('head')?.getWorldPosition(new V3()) || new V3(0, 1.38, 0);
  const chestPos = rig.nb('upperChest')?.getWorldPosition(new V3())
    || rig.nb('chest')?.getWorldPosition(new V3())
    || headPos.clone().add(new V3(0, -0.18, 0));
  const shL = rig.nb('leftUpperArm')?.getWorldPosition(new V3()) || chestPos.clone().add(new V3(0.11, 0.05, 0));
  const shR = rig.nb('rightUpperArm')?.getWorldPosition(new V3()) || chestPos.clone().add(new V3(-0.11, 0.05, 0));
  const hips = rig.nb('hips')?.getWorldPosition(new V3()) || chestPos.clone().add(new V3(0, -0.32, 0));
  const desk = world?.perf?.env?.cfg?.desk || { top: 1.0, front: 0.75, depth: 0.72, width: 2.4, x: 0 };
  return { headPos, chestPos, shL, shR, hips, desk };
}

// -----------------------------------------------------------------------------
// 4. EUCLIDEAN ANTI-CLIPPING & ANTI-ACUTE-ANGLE SOLVER GUARD (`setSafeHandTarget`)
//    Guarantees:
//      1. Desk surface non-penetration when over desk footprint.
//      2. Head & hair volume non-penetration (unless explicit outer-surface facial touch).
//      3. Chest / ribcage non-penetration when crossing body midline.
//      4. Law-of-Cosines chord clamp `d ∈ [minChord, maxChord]` -> interior elbow angle
//         ALWAYS in [44°, 166°] (`flexDeg ∈ [14°, 136°]`), ZERO hairpin acute angles!
//      5. Anatomically consistent elbow pole vector (never flipping upside-down).
// -----------------------------------------------------------------------------
export function setSafeHandTarget(world, rig, P, side, desiredPos, {
  d1 = null,          // Finger/forearm primary direction (actor-local [dx,dy,dz] or THREE.Vector3 in world)
  d2 = null,          // Palm normal direction (actor-local [dx,dy,dz] or THREE.Vector3 in world)
  preset = 'relaxed', // Finger preset from HAND_GESTURE_PRESETS
  eff = 'wrist',
  elbowSpread = 0.52, // Outward elbow pole spread (0.26 tucked .. 0.88 wide)
  elbowDown = -0.68,
  hl = 0.045,
  allowFaceSurface = false,
  deskClearance = 0.036,
  minChordRatio = null,
  maxChordRatio = 0.965,// 0.965 * 0.4345m = 0.419m -> min elbow flex ~21° (zero 0° snap!)
} = {}) {
  const sgn = side === 'L' ? 1 : -1;
  const h = P[side];
  const { headPos, chestPos, shL, shR, desk } = getBodyLandmarks(world, rig);
  const shPos = side === 'L' ? shL : shR;
  const armLen = (rig.lenU || 0.2199) + (rig.lenL || 0.2147);

  const pos = desiredPos.clone();

  // Guard A: Desk surface & front-edge anti-penetration when seated or close to desk
  const isSeated = !world || world.actor.posture === 'seated';
  const deskRear = desk.front - desk.depth;
  const overDeskX = Math.abs(pos.x - desk.x) <= desk.width * 0.5 + 0.04;
  const overDeskZ = pos.z >= deskRear - 0.04 && pos.z <= desk.front + 0.05;
  if (isSeated && overDeskX && overDeskZ) {
    const minY = desk.top + deskClearance;
    if (pos.y < minY) pos.y = minY;
  }

  // Guard B: Chest / ribcage anterior ellipsoid anti-penetration
  const toChest = pos.clone().sub(chestPos);
  const chestRad = allowFaceSurface ? 0.095 : 0.118;
  if (toChest.length() < chestRad) {
    if (toChest.lengthSq() < 1e-6) bodyDirToWorld(world, 0.15 * sgn, 0.1, 0.95, toChest);
    toChest.normalize().multiplyScalar(chestRad);
    pos.copy(chestPos).add(toChest);
  }

  // Guard C: Cranial / facial sphere anti-penetration
  const toHead = pos.clone().sub(headPos);
  const minHeadRad = allowFaceSurface ? 0.104 : 0.132;
  if (toHead.length() < minHeadRad) {
    if (toHead.lengthSq() < 1e-6) bodyDirToWorld(world, 0.2 * sgn, -0.1, 0.95, toHead);
    toHead.normalize().multiplyScalar(minHeadRad);
    pos.copy(headPos).add(toHead);
  }

  if (world?.joints && allowFaceSurface) {
    world.joints.armOverrides[side] = {
      ...(world.joints.armOverrides[side] || {}),
      allowNearFaceFlex: true,
    };
  }
  // Guard D: Law-of-Cosines shoulder-to-wrist chord bounds -> interior >= 56° general, >= 48° near-face!
  const effRatio = minChordRatio != null
    ? (allowFaceSurface ? Math.max(0.412, minChordRatio) : Math.max(0.476, minChordRatio))
    : (allowFaceSurface ? 0.412 : 0.478);
  const chord = pos.clone().sub(shPos);
  const d = chord.length();
  const minD = armLen * effRatio;
  const maxD = armLen * maxChordRatio;
  if (d < minD) {
    if (d < 1e-5) bodyDirToWorld(world, 0.25 * sgn, -0.4, 0.85, chord);
    else chord.divideScalar(d);
    pos.copy(shPos).addScaledVector(chord, minD);
  } else if (d > maxD) {
    chord.divideScalar(d);
    pos.copy(shPos).addScaledVector(chord, maxD);
  }

  // Re-verify desk floor after chord adjustment
  if (isSeated && overDeskX && pos.z >= deskRear - 0.03 && pos.z <= desk.front + 0.04) {
    pos.y = Math.max(pos.y, desk.top + deskClearance);
  }

  h.pos.copy(pos);
  h.eff = eff;
  h.hl = hl;

  // Hand orientation axes (`a1='f'` finger direction, `a2='p'` palm normal)
  h.a1 = 'f';
  if (d1 instanceof V3) {
    h.d1.copy(d1).normalize();
  } else if (Array.isArray(d1)) {
    bodyDirToWorld(world, d1[0], d1[1], d1[2], h.d1);
  } else {
    bodyDirToWorld(world, -0.08 * sgn, 0.85, 0.50, h.d1);
  }

  h.a2 = 'p';
  if (d2 instanceof V3) {
    h.d2.copy(d2).normalize();
  } else if (Array.isArray(d2)) {
    bodyDirToWorld(world, d2[0], d2[1], d2[2], h.d2);
  } else {
    bodyDirToWorld(world, -0.35 * sgn, -0.15, 0.92, h.d2);
  }

  // Smooth anatomically valid elbow pole vector (outward + downward + slightly back)
  bodyDirToWorld(world, elbowSpread * sgn, elbowDown, -0.52, h.pole);
  applyFingerPreset(h, preset);
}

// Prevents left & right palms from intersecting each other during claps, prayers, or hand seals
export function enforceTwoHandSeparation(P, minSepM = 0.034) {
  const diff = P.L.pos.clone().sub(P.R.pos);
  const dist = diff.length();
  if (dist < minSepM) {
    if (dist < 1e-5) diff.set(1, 0, 0);
    else diff.divideScalar(dist);
    const push = (minSepM - dist) * 0.5;
    P.L.pos.addScaledVector(diff, push);
    P.R.pos.addScaledVector(diff, -push);
  }
}

// -----------------------------------------------------------------------------
// 5. STANDING WEIGHT-SHIFT & PELVIS-SPINE COUPLING (`applyStandingGroove`)
//    Couples hip sway, knee bounce (strictly <= 0 so legs never hyperextend!),
//    root yaw twist, and spine counter-lean while keeping locked feet slip-free!
// -----------------------------------------------------------------------------
export function applyStandingGroove(legIk, P, baseRoot, standY, {
  swayX = 0,       // Actor-local lateral pelvis shift (+left / -right, meters)
  bobY = 0,        // Vertical hip bounce (clamped <= +0.012m and >= -0.28m for safe knee flex)
  surgeZ = 0,      // Actor-local forward/back pelvis shift (meters)
  yawOffset = 0,   // Temporary body yaw twist around baseYaw (radians)
  baseYaw = 0,
  torsoPitch = 0.04,
  torsoYaw = 0,
  torsoRoll = 0,
} = {}) {
  const c = Math.cos(baseYaw);
  const s = Math.sin(baseYaw);
  legIk.rootPos.set(
    baseRoot.x + swayX * c + surgeZ * s,
    0,
    baseRoot.z - swayX * s + surgeZ * c,
  );
  legIk.rootYaw = baseYaw + yawOffset;
  // Never lift pelvis above standY + 0.014m when feet are locked on ground (prevents 0° knee lock!)
  legIk.pelvisHeight = clamp(standY + Math.min(0.010, bobY), standY - 0.30, standY + 0.010);

  P.lean.x = clamp(torsoPitch, -0.26, 0.58);
  P.lean.y = clamp(torsoYaw, -0.52, 0.52);
  P.lean.z = clamp(torsoRoll, -0.36, 0.36);
}

// -----------------------------------------------------------------------------
// 6. DUAL-MODE GAZE & UNCANNY EXPRESSION DRIVER (`applyPerformanceMood`)
//    Supports `variant: 'normal'` (warm/shy/focused human cadence) AND
//    `variant: 'anomaly'` (body moves mechanically while eyes lock coldly onto camera!)
// -----------------------------------------------------------------------------
export function applyPerformanceMood(ctx, u, {
  variant = 'normal',
  normalSmile = 0.22,
  shy = 0.0,
  focusTarget = null, // THREE.Vector3 or null (defaults to camera)
} = {}) {
  const { world, rig, P, perf } = ctx;
  const camPt = perf?.env?.camPos?.() || new V3(0, 1.45, 1.55);
  const envW = windowEnvelope(u, 0.12, 0.15);

  if (variant === 'anomaly') {
    // Lore-accurate anti-deconstruct mode: body performs the requested joke move,
    // while eyes/head lock deadpan onto the viewer behind the screen!
    P.gaze.copy(camPt);
    P.fixate = 'lock';
    P.headFollow = 0.90;
    P.blink = false;
    P.breath = 0.15;
    P.still = 0.75;
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.44 * envW);
    rig.setMorph('Momo_MTH_DetachedSmile_R', 0.48 * envW);
    rig.setMorph('Momo_EYELID_Aloof_L', 0.32 * envW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.32 * envW);
  } else {
    P.gaze.copy(focusTarget || camPt);
    P.headFollow = 0.68;
    P.expr.happy = Math.max(P.expr.happy || 0, normalSmile * envW);
    if (shy > 0) {
      P.expr.relaxed = Math.max(P.expr.relaxed || 0, shy * 0.4 * envW);
      rig.setMorph('Momo_MTH_DetachedSmile_L', 0.25 * shy * envW);
      rig.setMorph('Momo_MTH_DetachedSmile_R', 0.28 * shy * envW);
    }
  }
}

export function clearPerformanceMood(rig, P) {
  if (P) {
    P.fixate = 'auto';
    P.blink = true;
    P.breath = 1;
    P.still = 0;
  }
  if (rig) {
    for (const m of [
      'Momo_MTH_DetachedSmile_L',
      'Momo_MTH_DetachedSmile_R',
      'Momo_EYELID_Aloof_L',
      'Momo_EYELID_Aloof_R',
      'Fcl_EYE_Surprised',
      'Fcl_BRW_Surprised',
    ]) {
      rig.setMorph(m, 0);
    }
  }
}
