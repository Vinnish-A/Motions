// Shared Biomechanical Rhythm, 30-Finger Hand Mudra/Gesture Presets, Dual-Mode Gaze/Anomaly,
// and Euclidean 3D Capsule Anti-Clipping / Anti-Cavity Solver Guards (`site/skills/gesture-rhythm-lib.js`).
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

function ptSegClosest(pt, a, b) {
  const ab = b.clone().sub(a);
  const l2 = ab.lengthSq();
  if (l2 < 1e-8) return a.clone();
  const t = clamp(pt.clone().sub(a).dot(ab) / l2, 0, 1);
  return a.clone().addScaledVector(ab, t);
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
export function anticipationDriveSettle(u, { ant = 0.12, antEnd = 0.20, peakAt = 0.72, over = 0.06 } = {}) {
  const t = clamp(u, 0, 1);
  if (t < antEnd) {
    const w = t / Math.max(0.01, antEnd);
    return -ant * Math.sin(Math.PI * w);
  }
  if (t < peakAt) {
    const w = (t - antEnd) / Math.max(0.01, peakAt - antEnd);
    return mix(0, 1 + over, quintic(w));
  }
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
  relaxed:      { grip: 'relaxed',   fingers: null },
  open_palm:    { grip: 'open_palm', fingers: null },
  cup:          { grip: 'cup',       fingers: null },
  wave:         { grip: 'wave',      fingers: null },
  splay_wide:   { grip: 'splay',     fingers: [-0.02, -0.02, 0.04, 0.10, 0.16] },
  fist:         { grip: 'fist',    fingers: [0.04, 0.04, 0.04, 0.04, 0.04] },
  soft_fist:    { grip: 'fist',    fingers: [-0.10, -0.14, -0.12, -0.10, -0.10] },
  vogue_blade:  { grip: 'blade',   fingers: [0.0, 0.0, 0.0, 0.0, 0.0] }, // Vogue刀锋掌：四指笔直并拢，拇指平贴掌缘绝不90°下撇！
  wave_fluid:   { grip: 'flat',    fingers: [0.02, 0.10, 0.18, 0.26, 0.34] },    // Popping电流阶梯自然柔指（不鸭蹼僵张）
  martial_palm: { grip: 'blade',   fingers: [-0.04, 0.0, 0.0, 0.0, 0.0] }, // 柳叶掌：四指并拢伸直，拇指平贴
  dragon_claw:  { grip: 'splay',   fingers: [0.18, 0.52, 0.56, 0.60, 0.62] },   // 奶凶龙爪/僵尸爪：五指张开微勾不竖拇指
  crab_pincer:  { grip: 'flat',    fingers: [0.32, 0.22, 0.24, 1.38, 1.42] },   // 螃蟹钳：拇指与食中指对钳开合

  // Stream / Idol gestures
  finger_heart: { grip: 'heart',   fingers: [0.05, 0.02, 0.08, 0.08, 0.06] },   // 单手拇食指比心
  cheek_heart:  { grip: 'flat',    fingers: [0.35, 0.72, 0.76, 0.80, 0.82] },   // 半弯C字贴脸颊比心/头顶比心
  v_peace:      { grip: 'flat',    fingers: [0.85, -0.04, -0.04, 1.38, 1.38] }, // 剪刀手 V：食指中指笔直，拇无小指收拢
  thumbs_up:    { grip: 'thumb',   fingers: [-0.12, 0.05, 0.05, 0.05, 0.05] },  // 竖大拇指点赞
  call_666:     { grip: 'flat',    fingers: [-0.14, 1.40, 1.44, 1.42, -0.08] }, // 666：大拇指+小拇指翘起，中间三指握拢
  ok_sign:      { grip: 'goggle',  fingers: [0.0, 0.0, -0.04, -0.02, 0.0] },    // OK：拇食指尖闭合真圆环，中无小指舒展翘起
  goggle_ok:    { grip: 'goggle',  fingers: [0.02, 0.04, 0.04, 0.08, 0.12] },   // Get Griddy 眼镜真圆环：拇食指闭合O圈正对瞳孔
  cat_paw:      { grip: 'flat',    fingers: [0.66, 0.92, 0.96, 0.96, 0.92] },   // 招财猫软萌半卷猫爪（拇指收拢不横翘）
  rabbit_ear:   { grip: 'flat',    fingers: [0.82, -0.03, -0.03, 1.35, 1.35] }, // 兔耳双指
  sword_finger: { grip: 'flat',    fingers: [0.78, -0.04, -0.04, 1.36, 1.36] }, // 剑指（科目三/太极/结印/仙人指路）
  knuckle_knock:{ grip: 'fist',    fingers: [0.10, -0.35, 0.08, 0.08, 0.08] },  // 屈起食指中节敲玻璃

  // Turing finger-counting 1..5
  num_1:        { grip: 'point',   fingers: [0.12, -0.03, 0.05, 0.05, 0.05] },  // 数字 1（食指）
  l_loser:      { grip: 'flat',    fingers: [-0.34, -0.06, 1.44, 1.46, 1.44] }, // Take the L：拇指水平横张+食指笔直竖立成标准 L 字！
  num_2:        { grip: 'flat',    fingers: [0.85, -0.04, -0.04, 1.38, 1.38] }, // 数字 2
  num_3:        { grip: 'flat',    fingers: [0.85, -0.04, -0.04, -0.03, 1.38] },// 数字 3
  num_4:        { grip: 'flat',    fingers: [0.92, -0.04, -0.04, -0.03, -0.03] },// 数字 4
  num_5:        { grip: 'splay',   fingers: [-0.06, -0.05, -0.05, -0.04, -0.03] },// 数字 5

  // 6 Distinct Ninja Hand Seals (火影结印：子 -> 丑 -> 寅 -> 巳 -> 午 -> 未)
  seal_ne:      { grip: 'flat',    fingers: [0.35, -0.05, 1.15, 1.25, 1.25] },
  seal_ushi:    { grip: 'flat',    fingers: [0.42, -0.04, -0.04, 1.30, 1.30] },
  seal_tora:    { grip: 'flat',    fingers: [-0.05, -0.05, -0.04, 1.25, 1.28] },
  seal_mi:      { grip: 'fist',    fingers: [-0.10, -0.15, -0.12, -0.10, -0.10] },
  seal_uma:     { grip: 'flat',    fingers: [0.30, -0.06, 0.85, 1.20, 1.22] },
  seal_hitsuji: { grip: 'flat',    fingers: [0.45, -0.04, -0.04, 1.32, 1.34] },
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

export function getBodyLandmarks(world, rig) {
  const headPos = rig.nb('head')?.getWorldPosition(new V3()) || new V3(0, 1.38, 0);
  const chestPos = rig.nb('upperChest')?.getWorldPosition(new V3())
    || rig.nb('chest')?.getWorldPosition(new V3())
    || headPos.clone().add(new V3(0, -0.18, 0));
  const spinePos = rig.nb('spine')?.getWorldPosition(new V3()) || chestPos.clone().add(new V3(0, -0.14, 0));
  const shL = rig.nb('leftUpperArm')?.getWorldPosition(new V3()) || chestPos.clone().add(new V3(0.11, 0.05, 0));
  const shR = rig.nb('rightUpperArm')?.getWorldPosition(new V3()) || chestPos.clone().add(new V3(-0.11, 0.05, 0));
  const hips = rig.nb('hips')?.getWorldPosition(new V3()) || chestPos.clone().add(new V3(0, -0.32, 0));
  const desk = world?.perf?.env?.cfg?.desk || { top: 1.0, front: 0.75, depth: 0.72, width: 2.4, x: 0 };
  return { headPos, chestPos, spinePos, shL, shR, hips, desk };
}

// -----------------------------------------------------------------------------
// 4. EUCLIDEAN 3D CAPSULE ANTI-CLIPPING & SLEEVE-SAFE POLE GUARD (`setSafeHandTarget`)
//    Fixes:
//      1. Runs chord clamp BEFORE body/head/desk repulsion so chord extension never
//         pushes a forehead/chest-safe hand back into the skull or ribcage!
//      2. Repels against FULL torso-pelvis capsule (`hips -> upperChest`), skull sphere,
//         and standing thigh capsules (`upperLeg -> lowerLeg`).
//      3. Computes forearm-aligned natural default `d1` & `d2` when omitted (eliminating
//         86° upward-hooked dog-paw wrist twists on low/hip/hanging hands!).
//      4. Moderates high-elbow `elbowSpread` & `elbowDown` to prevent loose T-shirt
//         sleeve cuff bell cavities (`空腔`).
// -----------------------------------------------------------------------------
export function setSafeHandTarget(world, rig, P, side, desiredPos, {
  d1 = null,          // Finger/forearm primary direction (actor-local [dx,dy,dz] or THREE.Vector3 in world)
  d2 = null,          // Palm normal direction (actor-local [dx,dy,dz] or THREE.Vector3 in world)
  preset = 'relaxed', // Finger preset from HAND_GESTURE_PRESETS
  eff = 'wrist',
  elbowSpread = 0.50, // Outward elbow pole spread (0.26 tucked .. 0.78 wide)
  elbowDown = -0.68,
  poleZ = -0.56,
  hl = 0.045,
  allowFaceSurface = false,
  allowVogueFrame = false,
  deskClearance = 0.036,
  minChordRatio = null,
  maxChordRatio = 0.965,
} = {}) {
  const sgn = side === 'L' ? 1 : -1;
  const h = P[side];
  const { headPos, chestPos, hips, shL, shR, desk } = getBodyLandmarks(world, rig);
  const shPos = side === 'L' ? shL : shR;
  const armLen = (rig.lenU || 0.2199) + (rig.lenL || 0.2147);

  const pos = desiredPos.clone();

  // Step 1: Law-of-Cosines shoulder-to-wrist chord floor FIRST (before skull/torso repulsion!)
  const effRatio = minChordRatio != null
    ? (allowFaceSurface ? Math.max(0.412, minChordRatio) : Math.max(0.476, minChordRatio))
    : (allowFaceSurface ? 0.412 : 0.478);
  const minD = armLen * effRatio;
  const maxD = armLen * maxChordRatio;
  {
    const chord0 = pos.clone().sub(shPos);
    const d0 = chord0.length();
    if (d0 < minD) {
      if (d0 < 1e-5) bodyDirToWorld(world, 0.25 * sgn, -0.4, 0.85, chord0);
      else chord0.divideScalar(d0);
      pos.copy(shPos).addScaledVector(chord0, minD);
    } else if (d0 > maxD) {
      chord0.divideScalar(d0);
      pos.copy(shPos).addScaledVector(chord0, maxD);
    }
  }

  // Step 2: Full Torso-Pelvis Capsule (`hips -> chestPos`) + Oversized White T-Shirt Front Cloth Guard
  {
    const onTorso = ptSegClosest(pos, hips, chestPos);
    const toTorso = pos.clone().sub(onTorso);
    const torsoRad = allowFaceSurface ? 0.125 : 0.142;
    if (toTorso.length() < torsoRad) {
      if (toTorso.lengthSq() < 1e-6) bodyDirToWorld(world, 0.25 * sgn, 0.05, 0.95, toTorso);
      else toTorso.normalize();
      pos.copy(onTorso).addScaledVector(toTorso, torsoRad);
    }
    // Prevent cross-chest wrists/forearms from slicing through the loose front drape of the white T-shirt
    if (!allowFaceSurface && world?.legIk?.enabled) {
      const legIk = world.legIk;
      const yaw = legIk.effectiveYaw ?? legIk.rootYaw ?? 0;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const rx = legIk.sRootPos?.x?.x ?? legIk.rootPos.x;
      const rz = legIk.sRootPos?.x?.z ?? legIk.rootPos.z;
      const hipY = legIk.sPelvisY?.x ?? legIk.pelvisHeight ?? 0.89;
      const dx = pos.x - rx, dz = pos.z - rz;
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const ly = pos.y - hipY;
      const onFloorSupport = Boolean(world?.joints?.globalOverride?.allowFloorWrist);
      if (!onFloorSupport && ly > -0.04 && ly < 0.44 && lz > -0.05) {
        // Guard low hip-level cross-body straight arms (`ly < 0.18`, e.g. Floss) without collapsing layered chest-crossed forearms (`M91` `ly >= 0.22`)!
        const crossDepth = (ly < 0.18 && lx * sgn < 0.04) ? clamp((0.04 - lx * sgn) * 0.52, 0, 0.175) : 0;
        const reqLz = (ly > 0.06 && Math.abs(lx) < 0.145 ? 0.215 : 0.195) + crossDepth;
        if (lz < reqLz && ((ly > 0.06 && Math.abs(lx) < 0.145) || crossDepth > 0.01)) {
          const pushZ = reqLz - lz;
          pos.x += pushZ * s;
          pos.z += pushZ * c;
        }
      }
    }
  }

  // Step 3: Cranial / facial sphere (`skullCenter`) anti-penetration
  {
    const skullCenter = headPos.clone().add(new V3(0, 0.048, 0.012));
    const toSkull = pos.clone().sub(skullCenter);
    const minSkullRad = allowFaceSurface ? 0.132 : 0.156;
    if (toSkull.length() < minSkullRad) {
      if (toSkull.lengthSq() < 1e-6) bodyDirToWorld(world, 0.22 * sgn, -0.05, 0.96, toSkull);
      else toSkull.normalize();
      pos.copy(skullCenter).addScaledVector(toSkull, minSkullRad);
    }
  }

  // Step 4: Standing Thigh Capsules (`upperLeg -> lowerLeg`) anti-penetration
  const isSeated = !world || world.actor.posture === 'seated';
  if (!isSeated) {
    for (const lPre of ['left', 'right']) {
      const thP = rig.nb(lPre + 'UpperLeg')?.getWorldPosition(new V3());
      const knP = rig.nb(lPre + 'LowerLeg')?.getWorldPosition(new V3());
      if (!thP || !knP) continue;
      const onThigh = ptSegClosest(pos, thP, knP);
      const toThigh = pos.clone().sub(onThigh);
      if (toThigh.length() < 0.098) {
        if (toThigh.lengthSq() < 1e-6) bodyDirToWorld(world, 0.45 * sgn, 0.15, 0.88, toThigh);
        else toThigh.normalize();
        pos.copy(onThigh).addScaledVector(toThigh, 0.098);
      }
    }
  }

  // Step 5: Desk surface & monitor AABB anti-penetration when seated or close to desk
  const deskRear = desk.front - desk.depth;
  const overDeskX = Math.abs(pos.x - desk.x) <= desk.width * 0.5 + 0.04;
  const overDeskZ = pos.z >= deskRear - 0.04 && pos.z <= desk.front + 0.05;
  if (isSeated && overDeskX && overDeskZ) {
    const minY = desk.top + deskClearance;
    if (pos.y < minY) pos.y = minY;
    // Keep seated dance hands completely clear of study_room 3D desk props:
    //   1) Left-side articulated desk lamp & shade: x in [0.15, 0.40], z in [-0.02, 0.25], y < desk.top + 0.47
    //   2) Left-front cyan pen holder & pencils: center (0.35, z=0.37), r=0.115, y < desk.top + 0.24
    //   3) Right-front hot-cocoa mug: center (-0.36, z=0.36), r=0.110, y < desk.top + 0.17
    //   4) Secondary monitor: x > 0.24, z < 0.34, y < desk.top + 0.31
    if (world?.fixtureId === 'study_room') {
      if (pos.x > 0.135 && pos.y < desk.top + 0.475) {
        // Guard BOTH the left wrist AND the left forearm segment (`shL -> elL -> wrL`) from the conical lamp shade (0.22, z=0.17) & stem (0.25..0.33, z=0.08..0.14)!
        const minLampZ = side === 'L' ? (0.275 + clamp(pos.x - 0.135, 0, 0.22) * 0.68) : 0.265;
        if (pos.z < minLampZ) {
          if (minLampZ - pos.z < pos.x - 0.135 + 0.06) pos.z = minLampZ;
          else pos.x = 0.135;
        }
      }
      if (pos.x > 0.225 && pos.z < 0.34 && pos.y < desk.top + 0.31) {
        pos.x = Math.min(pos.x, 0.225);
      }
      // Cyan pen holder + pencils at (+0.345, z=0.365), y < desk.top + 0.245
      if (pos.y < desk.top + 0.245) {
        const dxP = pos.x - 0.345, dzP = pos.z - 0.365;
        const dP = Math.hypot(dxP, dzP);
        if (dP < 0.122) {
          if (pos.y > desk.top + 0.13) pos.y = desk.top + 0.245;
          else if (dP > 1e-4) { pos.x = 0.345 + (dxP / dP) * 0.122; pos.z = 0.365 + (dzP / dP) * 0.122; }
          else pos.x = 0.223;
        }
      }
      // White cocoa mug at (-0.36, z=0.36), y < desk.top + 0.175
      if (pos.y < desk.top + 0.175) {
        const dxM = pos.x - (-0.36), dzM = pos.z - 0.36;
        const dM = Math.hypot(dxM, dzM);
        if (dM < 0.115) {
          if (pos.y > desk.top + 0.08) pos.y = desk.top + 0.175;
          else if (dM > 1e-4) { pos.x = -0.36 + (dxM / dM) * 0.115; pos.z = 0.36 + (dzM / dM) * 0.115; }
          else pos.x = -0.245;
        }
      }
    }
  }

  // Step 6: Outer reach cap (never pushes inward into skull/torso!)
  {
    const chord1 = pos.clone().sub(shPos);
    const d1Len = chord1.length();
    if (d1Len > maxD) {
      chord1.divideScalar(d1Len);
      pos.copy(shPos).addScaledVector(chord1, maxD);
    }
  }

  if (world?.joints && allowFaceSurface) {
    world.joints.armOverrides[side] = {
      ...(world.joints.armOverrides[side] || {}),
      allowNearFaceFlex: true,
    };
  }

  h.pos.copy(pos);
  h.eff = eff;
  h.hl = hl;

  // Compute natural forearm-aligned fallback axes when `d1` or `d2` is omitted (zero dog-paw broken wrist!)
  const dyFromSh = pos.y - shPos.y;
  h.a1 = 'f';
  if (d1 instanceof V3) {
    h.d1.copy(d1).normalize();
  } else if (Array.isArray(d1)) {
    bodyDirToWorld(world, d1[0], d1[1], d1[2], h.d1);
  } else {
    // Natural continuation of shoulder->wrist vector with gentle forward bias
    const natDir = pos.clone().sub(shPos);
    if (natDir.lengthSq() < 1e-5) bodyDirToWorld(world, 0.05 * sgn, -0.80, 0.55, h.d1);
    else {
      natDir.normalize();
      const fwdBias = bodyDirToWorld(world, -0.06 * sgn, 0.12, 0.45, new V3());
      h.d1.copy(natDir).addScaledVector(fwdBias, dyFromSh > -0.08 ? 0.55 : 0.22).normalize();
    }
  }

  h.a2 = 'p';
  if (d2 instanceof V3) {
    h.d2.copy(d2).normalize();
  } else if (Array.isArray(d2)) {
    bodyDirToWorld(world, d2[0], d2[1], d2[2], h.d2);
  } else if (dyFromSh < -0.10) {
    // Low/hip hand: palm faces naturally inward toward body midline (zero 86° pronation twist!)
    bodyDirToWorld(world, -0.92 * sgn, -0.12, 0.36, h.d2);
  } else {
    bodyDirToWorld(world, -0.45 * sgn, -0.18, 0.87, h.d2);
  }

  // Sleeve-safe elbow pole vector: prevent extreme high-elbow outward flare that opens sleeve cuff cavities (`空腔`)
  let safeSpread = clamp(elbowSpread, 0.24, allowVogueFrame ? 0.92 : 0.66);
  let safeDown = elbowDown;
  if (!allowVogueFrame && dyFromSh > 0.04) {
    safeSpread = Math.min(safeSpread, 0.54);
    safeDown = Math.min(safeDown, -0.48);
  }
  if (isSeated && world?.fixtureId === 'study_room' && side === 'L' && pos.x > 0.13 && pos.y < desk.top + 0.47) {
    // Tuck left elbow slightly inward/downward so forearm passes cleanly IN FRONT of the desk lamp cone & pole!
    safeSpread = Math.min(safeSpread, 0.28);
    safeDown = Math.min(safeDown, -0.62);
  }
  bodyDirToWorld(world, safeSpread * sgn, safeDown, poleZ, h.pole);
  applyFingerPreset(h, preset);
}

// Prevents left & right palms/fingers from intersecting each other during claps, prayers, or flower hands
export function enforceTwoHandSeparation(P, minSepM = 0.064) {
  // Check both wrist centers and projected palm/finger midpoints (`pos + d1 * 0.065`)
  const palmL = P.L.pos.clone().addScaledVector(P.L.d1, 0.062);
  const palmR = P.R.pos.clone().addScaledVector(P.R.d1, 0.062);
  const diffW = P.L.pos.clone().sub(P.R.pos);
  const distW = diffW.length();
  const diffP = palmL.sub(palmR);
  const distP = diffP.length();
  const usePalm = distP < distW;
  const dist = usePalm ? distP : distW;
  const diff = usePalm ? diffP : diffW;
  if (dist < minSepM) {
    if (dist < 1e-5) diff.set(1, 0, 0);
    else diff.divideScalar(dist);
    const push = (minSepM - dist) * 0.54;
    P.L.pos.addScaledVector(diff, push);
    P.R.pos.addScaledVector(diff, -push);
  }
}

// -----------------------------------------------------------------------------
// 5. STANDING WEIGHT-SHIFT & PELVIS-SPINE COUPLING (`applyStandingGroove`)
// -----------------------------------------------------------------------------
export function applyStandingGroove(legIk, P, baseRoot, standY, {
  swayX = 0,       // Actor-local lateral pelvis shift (+left / -right, meters)
  bobY = 0,        // Vertical hip bounce (clamped <= +0.010m and >= -0.34m for safe knee flex)
  surgeZ = 0,      // Actor-local forward/back pelvis shift (meters)
  yawOffset = 0,   // Temporary body yaw twist around baseYaw (radians)
  baseYaw = 0,
  pelvisPitch = 0, // Whole-pelvis tilt for grounded floorwork (0 for normal standing dances)
  pelvisRoll = 0,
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
  legIk.pelvisHeight = clamp(standY + Math.min(0.010, bobY), Math.min(0.22, standY - 0.34), standY + 0.010);
  legIk.pelvisPitch = pelvisPitch;
  legIk.pelvisRoll = pelvisRoll;

  P.lean.x = clamp(torsoPitch, -0.32, 0.58);
  P.lean.y = clamp(torsoYaw, -0.52, 0.52);
  P.lean.z = clamp(torsoRoll, -0.38, 0.38);
}

// -----------------------------------------------------------------------------
// 6. DUAL-MODE GAZE & UNCANNY EXPRESSION DRIVER (`applyPerformanceMood`)
// -----------------------------------------------------------------------------
export function applyPerformanceMood(ctx, u, {
  variant = 'normal',
  normalSmile = 0.22,
  shy = 0.0,
  focusTarget = null,
} = {}) {
  const { rig, P, perf } = ctx;
  const camPt = perf?.env?.camPos?.() || new V3(0, 1.45, 1.55);
  const envW = windowEnvelope(u, 0.12, 0.15);

  if (variant === 'anomaly') {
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
