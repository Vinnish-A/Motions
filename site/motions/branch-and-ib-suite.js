// Family 5 (`D01–D10` + `D09b`): Act 2–5 Narrative Branch Motions & Flagship 《Ib》 Fourth-Wall
// Blackout Screen-Crawl + Frame-Brace Walk-Out Set-Piece (`site/motions/branch-and-ib-suite.js`).
//
// Camera Frustum Coordinate Invariant (`scene.js` streamCamera `[0, 1.52, 1.55] -> [0, 1.27, 0]`):
//   `forward × up = (0, 0, -1) × (0, 1, 0) = (+1, 0, 0)`:
//   - World `+X` (`x > 0`, desk-lamp / pen-holder / secondary-monitor side) is the **RIGHT** edge
//     of the livestream `FRONT` screen (where the online viewer list & green dots live!).
//   - World `-X` (`x < 0`, rainy-window / white-mug side) is the **LEFT** edge of the `FRONT` screen.
import * as THREE from 'three';
import {
  HOLDER_H,
  HOLDER_POS,
  PEN_L,
  ensurePenHolderProp,
} from '../fixtures/pen-holder-prop.js';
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

const BRANCH_MORPHS = [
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
  'Fcl_EYE_Joy',
  'Fcl_MTH_Small',
  'Fcl_MTH_Close',
  'Fcl_MTH_A',
];

export function clearBranchAndIbState(
  rig,
  env = null,
  { keepIbDarkness = false, stayOffscreen = false, keepCameraCreep = false } = {},
) {
  for (const m of BRANCH_MORPHS) rig.setMorph(m, 0);
  rig.eyeOv = null;
  rig.mouthShapes = null;
  rig.unc.noBreath = false;
  rig.unc.lag = 0;
  rig._allowNearFaceFlex = false;
  rig._allowFloorWrist = false;
  rig._allowWideSeatedArm = false;
  rig._clipDetachedSmileL = 0;
  rig._clipDetachedSmileR = 0;
  rig._tempWristCapDeg = null;
  if (!stayOffscreen) {
    rig._overrideStandingPosture = false;
    if (!keepCameraCreep) {
      rig._ibCrawlClipMode = false;
      rig._ibCameraCreep = null;
    }
    // Restore seated thigh rest adduction if D09/D10 animated legs
    rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0, -0.035, -0.068, 'YXZ'));
    rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0, 0.035, 0.068, 'YXZ'));
    rig.nb('leftLowerLeg')?.quaternion.identity();
    rig.nb('rightLowerLeg')?.quaternion.identity();
    rig.nb('leftFoot')?.quaternion.identity();
    rig.nb('rightFoot')?.quaternion.identity();
  }
  if (!keepIbDarkness) {
    rig._ibBlackoutProgress = 0;
    rig._ibCameraCreep = null;
    rig._ibCrawlClipMode = false;
    rig._ibHardBlackout = false;
    env?.setBlackout?.(false);
    env?.setLampOmen?.('normal');
  }
}

function applyDeadpanAnomalyEyes(rig, P, w = 1.0, { highlightHide = 0.56, wide = 0.0 } = {}) {
  P.blink = false;
  P.fixate = 'lock';
  P.expr.happy = 0;
  rig.setMorph('Momo_EYELID_Aloof_L', 0.30 * w);
  rig.setMorph('Momo_EYELID_Aloof_R', 0.30 * w);
  rig.setMorph('Momo_LOWERLID_Tight_L', 0.28 * w);
  rig.setMorph('Momo_LOWERLID_Tight_R', 0.28 * w);
  rig.setMorph('Momo_BRW_CalmFlat', 0.32 * w);
  rig.setMorph('Fcl_EYE_HighlightHide', highlightHide * w);
  if (wide > 0) {
    rig.setMorph('Momo_EYE_Wide_L', wide * w);
    rig.setMorph('Momo_EYE_Wide_R', wide * w);
  }
}

// Predict approximate shoulder, head, and chest world positions for a given `(P.hip, P.lean)` offset
// so chord-length & anti-clipping guards guarantee interior elbow >= 66° even during deep crawls/walks!
function estimateMovedLandmarks(rig, P) {
  const hipBase = rig.hipRest || new V3(0, 0.908, 0);
  const hipW = hipBase.clone().add(P.hip);
  const pitch = P.lean.x;
  const yaw = P.lean.y;
  const roll = P.lean.z || 0;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const fwdZ = Math.sin(pitch) * 0.37;
  const upY = Math.cos(pitch) * 0.37;
  const latRollX = -Math.sin(roll) * 0.18;
  const chestW = new V3(
    hipW.x + fwdZ * sy + latRollX * 0.65 * cy,
    hipW.y + upY * 0.74,
    hipW.z + fwdZ * cy - latRollX * 0.65 * sy,
  );
  const shCenter = new V3(
    hipW.x + fwdZ * sy + latRollX * cy,
    hipW.y + upY + 0.032,
    hipW.z + fwdZ * cy - latRollX * sy,
  );
  const protL = (P.shL?.y || 0) * 0.10;
  const protR = (P.shR?.y || 0) * 0.10;
  const shL = new V3(
    shCenter.x + 0.108 * cy + protL * sy,
    shCenter.y,
    shCenter.z - 0.108 * sy + protL * cy,
  );
  const shR = new V3(
    shCenter.x - 0.108 * cy + protR * sy,
    shCenter.y,
    shCenter.z + 0.108 * sy + protR * cy,
  );
  const headW = new V3(
    shCenter.x + Math.sin(pitch) * 0.10 * sy,
    shCenter.y + 0.075,
    shCenter.z + Math.sin(pitch) * 0.10 * cy + 0.02,
  );
  return { hipW, chestW, shL, shR, headW };
}

function guardCrawlWristTarget(rig, P, cfg, side, rawTarget, {
  minChordRatio = 0.575, // 0.575 -> interior elbow >= 70° (>= 65° spec!)
  maxChordRatio = 0.938,
  minDeskClear = 0.022,
  minHeadClear = 0.115,
  minChestClear = 0.102,
} = {}) {
  const sgn = side === 'L' ? 1 : -1;
  const { chestW, shL, shR, headW } = estimateMovedLandmarks(rig, P);
  const sh = side === 'L' ? shL : shR;
  const armLen = (rig.lenU || 0.2199) + (rig.lenL || 0.2147);
  const pos = rawTarget.clone();

  const desk = cfg.desk;
  const rear = desk.front - desk.depth;
  if (Math.abs(pos.x - desk.x) < desk.width * 0.5 && pos.z > rear - 0.01 && pos.z < desk.front + 0.02) {
    pos.y = Math.max(pos.y, desk.top + minDeskClear);
  }

  const vCh = pos.clone().sub(chestW);
  if (vCh.length() < minChestClear) {
    if (vCh.lengthSq() < 1e-6) vCh.set(0.16 * sgn, 0.05, 0.95);
    pos.copy(chestW).add(vCh.normalize().multiplyScalar(minChestClear));
  }

  const vHd = pos.clone().sub(headW);
  if (vHd.length() < minHeadClear) {
    if (vHd.lengthSq() < 1e-6) vHd.set(0.18 * sgn, -0.15, 0.95);
    pos.copy(headW).add(vHd.normalize().multiplyScalar(minHeadClear));
  }

  const chord = pos.clone().sub(sh);
  const d = chord.length();
  const minD = armLen * minChordRatio;
  const maxD = armLen * maxChordRatio;
  if (d < minD) {
    if (d < 1e-5) chord.set(0.22 * sgn, -0.45, 0.85).normalize();
    else chord.divideScalar(d);
    pos.copy(sh).addScaledVector(chord, minD);
  } else if (d > maxD) {
    chord.divideScalar(d);
    pos.copy(sh).addScaledVector(chord, maxD);
  }

  if (Math.abs(pos.x - desk.x) < desk.width * 0.5 && pos.z > rear - 0.01 && pos.z < desk.front + 0.02) {
    pos.y = Math.max(pos.y, desk.top + minDeskClear);
  }
  return pos;
}

// =============================================================================
// D01: `taunt_lonely_chuckle`
// Aloof, chilling college-girl mockery when player cries "救我" in public chat and nobody answers:
// left hand props lower left jawline (tucked elbow <= 36°), head tilts 11° with slightly raised chin,
// asymmetric cold smirk + half-lidded condescending gaze, right index lazily taps pen barrel twice.
// =============================================================================
export const tauntLonelyChuckle = {
  name: 'taunt_lonely_chuckle',
  zh: '孤立嘲讽轻笑：公屏空喊救我无人响应时，托腮微偏头半垂眼睑冷笑轻点笔杆（没人理你呀）',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  dur: () => 3.6,
  init(c) {
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
  run(c) {
    const { P, rig, t, dur } = c;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    rig._allowNearFaceFlex = true;
    rig._tempWristCapDeg = 33.0;

    const envW = c.env4(0.0, 0.72, dur - 0.72, dur, quintic, quintic);
    const chucklePulse = (t > 1.22 && t < 1.82)
      ? Math.max(0, Math.sin((t - 1.22) * Math.PI * 5.0)) * Math.exp(-(t - 1.22) * 2.4)
      : 0;

    P.lean.x += 0.07 * envW;
    P.lean.z += 0.045 * envW;
    P.head.z += 0.192 * envW; // 11.0° tilted mockery
    P.head.x = -0.07 * envW + 0.015 * chucklePulse; // Chin slightly raised condescendingly
    P.shL.x += 0.032 * chucklePulse;
    P.shR.x += 0.032 * chucklePulse;

    // Proven zero-clip jawline prop geometry (tucked elbow <= 36°, wristSwing <= 33°!)
    const jawProp = rig.headWorld(new V3(0.084, -0.106, 0.136));
    const fromL = c.saved('fromL', () => rig.wristFor('L', P.L));
    const fromLD1 = c.saved('fromLD1', () => P.L.d1.clone());
    const fromLD2 = c.saved('fromLD2', () => P.L.d2.clone());

    P.L.pos.lerpVectors(fromL, jawProp, envW);
    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    P.L.d1.copy(fromLD1).lerp(new V3(-0.22, 0.92, 0.32).normalize(), envW).normalize();
    P.L.a2 = 'p';
    P.L.d2.copy(fromLD2).lerp(new V3(-0.92, -0.22, -0.32).normalize(), envW).normalize();
    P.L.pole.set(0.34, -0.80, -0.48);
    P.L.grip = envW > 0.35 ? 'cup' : 'relaxed';
    P.L.hl = 0.068;

    // Right hand holds/poises over pen & lazily taps index finger twice on pen barrel (t=1.45s, 2.05s)
    const tap1 = (t > 1.42 && t < 1.66) ? bell((t - 1.42) / 0.24) : 0;
    const tap2 = (t > 1.98 && t < 2.22) ? bell((t - 1.98) / 0.24) : 0;
    const tap = Math.max(tap1, tap2);

    const fromR = c.saved('fromR', () => rig.wristFor('R', P.R));
    const fromRD1 = c.saved('fromRD1', () => P.R.d1.clone());
    const fromRD2 = c.saved('fromRD2', () => P.R.d2.clone());
    const penHover = c.nbPt(-0.075, 0.015, 0.044 - 0.008 * tap);

    P.R.pos.lerpVectors(fromR, penHover, envW);
    P.R.eff = 'wrist';
    P.R.a1 = 'f';
    P.R.d1.copy(fromRD1).lerp(new V3(0.20, -0.24, 0.95).normalize(), envW).normalize();
    P.R.a2 = 'p';
    P.R.d2.copy(fromRD2).lerp(new V3(0.50, -0.82, -0.26).normalize(), envW).normalize();
    P.R.pole.set(-0.38, -0.76, -0.52);
    P.R.grip = c.perf.penInHand ? 'penrest' : 'relaxed';
    P.R.fingers = envW > 0.4 ? [0, -0.32 * (1 - tap), 0, 0, 0] : null;
    P.R.hl = 0.055;

    // Asymmetric cold smirk + half-lidded condescending gaze locked on player
    P.blink = false;
    P.fixate = 'lock';
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.80;
    P.expr.happy = 0;
    rig._clipDetachedSmileL = 0.42 * envW;
    rig._clipDetachedSmileR = 0.14 * envW;
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.42 * envW);
    rig.setMorph('Momo_MTH_DetachedSmile_R', 0.14 * envW);
    rig.setMorph('Momo_EYELID_Aloof_L', 0.30 * envW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.30 * envW);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.22 * envW);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.22 * envW);

    c.emit(1.30, 'motionCue', { phase: 'taunt_lonely_chuckle', sfx: 'taunt_cold_chuckle_breath' });
  },
  end(c) {
    c.P.R.fingers = null;
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
};

// =============================================================================
// D02: `smirk_freeze_iris_lock`
// Relaxed tilted smirk for 0.45s -> in exact 3 frames (0.05s) drops all smile morphs to 0.0,
// straightens head pitch downward (+0.06 rad Kubrick stare), freezes breathing (P.still = 0.96),
// and locks pupils dead-center on camera!
// =============================================================================
export const smirkFreezeIrisLock = {
  name: 'smirk_freeze_iris_lock',
  zh: '冷笑骤敛锁死：挑逗碰笔后见公屏跳出真暗号，笑意3帧归零双瞳死锁镜头',
  group: 'director',
  layer: 'body',
  hands: 'none',
  pen: 'any',
  interruptible: false,
  dur: () => 2.8,
  init(c) {
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
  run(c) {
    const { P, rig, t, dur } = c;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const cam = c.look('camera');
    P.gaze.copy(cam);
    P.blink = false;
    P.fixate = 'lock';
    rig.eyeOv = cam.clone();

    // Smirk weight: ramps in fast 0..0.14s, holds at 1.0 until 0.45s, then drops 1 -> 0 in EXACT 3 frames (0.05s)!
    let smirkW = 0;
    if (t < 0.14) smirkW = ease.out(t / 0.14);
    else if (t < 0.45) smirkW = 1.0;
    else if (t < 0.50) smirkW = 1.0 - (t - 0.45) / 0.05;
    else smirkW = 0.0;

    const lockW = t < 0.45 ? 0 : t < 0.62 ? quintic((t - 0.45) / 0.17) : (1 - quintic(clamp((t - (dur - 0.35)) / 0.35, 0, 1)));

    P.expr.happy = 0;
    rig._clipDetachedSmileL = 0.38 * smirkW;
    rig._clipDetachedSmileR = 0.34 * smirkW;
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.38 * smirkW);
    rig.setMorph('Momo_MTH_DetachedSmile_R', 0.34 * smirkW);
    rig.setMorph('Fcl_EYE_Joy', 0.18 * smirkW);

    // Tilted playful head -> snaps upright & pitches downward +0.06 rad into dead-still Kubrick stare
    P.head.z += 0.13 * smirkW;
    P.head.x += -0.04 * smirkW + 0.06 * lockW;
    P.headFollow = mix(0.76, 0.94, lockW);
    P.hl.head = (t >= 0.45 && t < 0.68) ? 0.035 : 0.12;

    if (t >= 0.45) {
      P.still = 0.96 * lockW;
      rig.unc.noBreath = lockW > 0.25;
      rig.setMorph('Momo_EYELID_Aloof_L', 0.26 * lockW);
      rig.setMorph('Momo_EYELID_Aloof_R', 0.26 * lockW);
      rig.setMorph('Momo_LOWERLID_Tight_L', 0.30 * lockW);
      rig.setMorph('Momo_LOWERLID_Tight_R', 0.30 * lockW);
      rig.setMorph('Fcl_EYE_HighlightHide', 0.58 * lockW);
    }

    c.emit(0.46, 'motionCue', { phase: 'smirk_zeroed_3frame', irisLocked: true });
  },
  end(c) {
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
};

// =============================================================================
// D03: `patronizing_retrieve_pen`
// Deliberate slow right-hand pinch retrieve -> pauses mid-air, extends left index finger in a tiny
// patronizing 2cm "good pet (乖)" tap toward camera with cold faint smile -> smoothly lifts pen
// >= 5.5cm above holder rim and drops into upright `PenHolderProp`.
// =============================================================================
export const patronizingRetrievePen = {
  name: 'patronizing_retrieve_pen',
  zh: '反悔还笔轻蔑安抚：活人灭灯后玩家反悔递回旧笔，从容拈笔朝镜头虚点安抚（乖）再插回笔筒',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  interruptible: false,
  dur: () => 3.8,
  init(c) {
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    if (prop.state !== 'upright') {
      prop.resetUpright();
    }
    prop.pens[0].mesh.visible = false;
    prop.pens[0].inHolder = false;
    prop.heroOffscreen = true;
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    const frontZ = Math.min(0.62, cfg.desk.front - 0.05);
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    const prop = ensurePenHolderProp(rig, cfg);
    const hero = prop.pens[0];
    const spec = hero.spec;

    const envW = c.env4(0.0, 0.45, dur - 0.45, dur, quintic, quintic);
    P.blink = false;
    P.fixate = 'lock';
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.84;
    P.head.z += 0.08 * c.env4(0.85, 1.25, 1.85, 2.25, quintic, quintic);
    rig._clipDetachedSmileL = 0.28 * envW;
    rig._clipDetachedSmileR = 0.22 * envW;
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.28 * envW);
    rig.setMorph('Momo_MTH_DetachedSmile_R', 0.22 * envW);
    rig.setMorph('Momo_EYELID_Aloof_L', 0.28 * envW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.28 * envW);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.20 * envW);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.20 * envW);

    const fromR = c.saved('fromR', () => rig.wristFor('R', P.R));
    const fromRD1 = c.saved('fromRD1', () => P.R.d1.clone());
    const fromRD2 = c.saved('fromRD2', () => P.R.d2.clone());
    const fromL = c.saved('fromL', () => rig.wristFor('L', P.L));
    const fromLD1 = c.saved('fromLD1', () => P.L.d1.clone());
    const fromLD2 = c.saved('fromLD2', () => P.L.d2.clone());

    const retrievePt = new V3(-0.02, deskTop + 0.12, frontZ);
    const holdMidPt = new V3(-0.05, deskTop + 0.16, 0.48);
    // >= 5.6cm clearance above holder rim (`deskTop + HOLDER_H`)!
    const rimApex = new V3(
      HOLDER_POS.x + spec.slotX * 0.5,
      deskTop + HOLDER_H + 0.056 + (PEN_L * 0.5 + 0.030),
      HOLDER_POS.z + spec.slotZ * 0.5,
    );
    const slotPinch = new V3(
      HOLDER_POS.x + spec.slotX,
      deskTop + PEN_L * 0.5 + 0.008 + 0.030,
      HOLDER_POS.z + spec.slotZ,
    );
    const endR = c.nbPt(-0.10, -0.06, 0.030);
    const restL = c.nbPt(0.105, -0.085, 0.030);

    const turnW = c.env4(1.90, 2.35, 3.05, 3.55, quintic, quintic);
    P.hip.set(0.035 * turnW, 0.030 * turnW, -0.012 * turnW);
    P.lean.x += 0.12 * turnW;
    P.lean.y += 0.26 * turnW;
    P.shR.y += 0.14 * turnW;

    // Right hand trajectory: slow pinch retrieve -> mid-air poise -> lift >= 5.6cm above rim -> drop into holder
    P.R.eff = 'wrist';
    P.R.a1 = 'f';
    P.R.a2 = 'p';
    P.R.pole.set(-0.42, -0.74, -0.52);

    if (t < 0.90) {
      const u = quintic(t / 0.90);
      P.R.pos.lerpVectors(fromR, retrievePt, u);
      P.R.d1.copy(fromRD1).lerp(new V3(0.16, -0.08, 0.98).normalize(), u).normalize();
      P.R.d2.copy(fromRD2).lerp(new V3(0.62, -0.70, -0.34).normalize(), u).normalize();
      P.R.grip = u > 0.65 ? 'pinch' : 'open_palm';
      P.R.hl = 0.045;
      hero.mesh.visible = t > 0.32;
      hero.mesh.position.copy(P.R.pos).add(new V3(0.015, -0.032, 0.055));
      hero.mesh.quaternion.identity();
    } else if (t < 1.95) {
      const u = quintic(clamp((t - 0.90) / 0.42, 0, 1));
      P.R.pos.lerpVectors(retrievePt, holdMidPt, u);
      P.R.d1.set(0.18, -0.04, 0.98).normalize();
      P.R.d2.set(0.58, -0.74, -0.34).normalize();
      P.R.grip = 'pinch';
      P.R.hl = 0.045;
      hero.mesh.visible = true;
      hero.mesh.position.copy(P.R.pos).add(new V3(0.015, -0.032, 0.055));
      hero.mesh.quaternion.identity();
    } else if (t < 2.75) {
      const u = quintic((t - 1.95) / 0.80);
      const pos = holdMidPt.clone().lerp(rimApex, u);
      pos.y += 0.025 * bell(u);
      P.R.pos.copy(pos);
      P.R.d1.set(0.46, -0.10, 0.88).normalize();
      P.R.d2.set(0.45, -0.78, -0.42).normalize();
      P.R.grip = 'pinch';
      P.R.hl = 0.032;
      hero.mesh.visible = true;
      hero.mesh.position.copy(pos).add(new V3(0.025, -0.038, 0.042));
      hero.mesh.quaternion.identity();
    } else if (t < 3.20) {
      const u = ease.in2((t - 2.75) / 0.45);
      const pos = rimApex.clone().lerp(slotPinch, u);
      P.R.pos.copy(pos);
      P.R.d1.set(0.48, -0.12, 0.87).normalize();
      P.R.d2.set(0.45, -0.78, -0.42).normalize();
      P.R.grip = u > 0.88 ? 'open_palm' : 'pinch';
      P.R.hl = 0.026;
      const { pos: exactSlot, quat: exactQ } = prop.slotInsideTransform(0, 0);
      hero.mesh.visible = true;
      hero.mesh.position.lerpVectors(rimApex.clone().add(new V3(0.025, -0.038, 0.042)), exactSlot, u);
      hero.mesh.quaternion.copy(exactQ);
    } else {
      prop.placePenInSlot(0, 0);
      prop.heroOffscreen = false;
      const u = quintic((t - 3.20) / (dur - 3.20));
      P.R.pos.lerpVectors(rimApex, endR, u);
      P.R.d1.set(0.48, -0.12, 0.87).lerp(fromRD1, u).normalize();
      P.R.d2.set(0.45, -0.78, -0.42).lerp(fromRD2, u).normalize();
      P.R.grip = 'relaxed';
      P.R.hl = 0.06;
    }

    // Left index finger extends in a tiny patronizing 2cm "good pet (乖)" air-tap toward camera during 0.85..2.10s!
    const patEnv = c.env4(0.82, 1.18, 1.82, 2.22, quintic, quintic);
    const patTap = (t > 1.22 && t < 1.80) ? Math.abs(Math.sin((t - 1.22) * Math.PI * 3.4)) * 0.020 : 0;
    const patPt = new V3(0.085, deskTop + 0.215 - patTap, 0.50 + patTap * 0.5);

    P.L.pos.lerpVectors(t < 2.22 ? fromL : restL, patPt, patEnv);
    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    P.L.d1.copy(fromLD1).lerp(new V3(-0.08, 0.52, 0.85).normalize(), patEnv).normalize();
    P.L.a2 = 'p';
    P.L.d2.copy(fromLD2).lerp(new V3(-0.22, -0.84, 0.50).normalize(), patEnv).normalize();
    P.L.pole.set(0.38, -0.76, -0.50);
    P.L.grip = patEnv > 0.4 ? 'point' : 'relaxed';
    P.L.hl = 0.048;

    c.emit(0.86, 'motionCue', { phase: 'patronizing_pinch_retrieve' });
    c.emit(1.36, 'motionCue', { phase: 'patronizing_good_pet_tap' });
    c.emit(3.15, 'motionCue', { phase: 'pen_inserted', index: 0, patronizing: true });
  },
  end(c) {
    const prop = c.rig._sharedPenHolderProp;
    if (prop) prop.resetUpright();
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
};

// =============================================================================
// D04: `qbox_casual_brush_off`
// Keeps gaze down on notebook (eyelids never lift), left hand casually flips/pats page corner
// while right hand gives a small dismissive 4cm backhand wave without looking up.
// =============================================================================
export const qboxCasualBrushOff = {
  name: 'qbox_casual_brush_off',
  zh: '提问箱画外随手岔开：低头写题眼皮不抬，左手随手拨页右手轻摆敷衍（外面的事我哪知道）',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  dur: () => 2.7,
  init(c) {
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
  run(c) {
    const { P, rig, t, dur } = c;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const envW = c.env4(0.0, 0.42, dur - 0.45, dur, quintic, quintic);

    // Keep head & eyelids strictly down on the notebook — never looking up at camera!
    const pageLook = c.nbPt(-0.02, 0.02, 0);
    P.gaze.copy(pageLook);
    P.headFollow = 0.72;
    P.head.x += 0.06 * envW;
    P.lid = Math.max(P.lid, 0.24 * envW);
    rig.setMorph('Momo_EYELID_Aloof_L', 0.22 * envW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.22 * envW);

    // Left hand casually flips/pats upper-left page corner (0.15..1.45s)
    const fromL = c.saved('fromL', () => rig.wristFor('L', P.L));
    const fromLD1 = c.saved('fromLD1', () => P.L.d1.clone());
    const fromLD2 = c.saved('fromLD2', () => P.L.d2.clone());
    const lEnv = c.env4(0.08, 0.46, 1.25, 1.75, quintic, quintic);
    const flick = (t > 0.46 && t < 1.25) ? Math.sin(((t - 0.46) / 0.79) * Math.PI * 2) * 0.016 : 0;
    const cornerL = c.nbPt(0.135 + flick * 0.4, 0.035, 0.032 + Math.abs(flick));

    P.L.pos.lerpVectors(fromL, cornerL, lEnv);
    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    P.L.d1.copy(fromLD1).lerp(new V3(-0.24, -0.14 + flick * 4, 0.96).normalize(), lEnv).normalize();
    P.L.a2 = 'p';
    P.L.d2.copy(fromLD2).lerp(new V3(0, -0.98, -0.16).normalize(), lEnv).normalize();
    P.L.pole.set(0.42, -0.74, -0.52);
    P.L.grip = lEnv > 0.35 ? 'open_palm' : 'rest';
    P.L.hl = 0.052;

    // Right hand lifts 6cm over notebook and gives a small dismissive 4.2cm backhand wave (0.85..2.20s)
    const fromR = c.saved('fromR', () => rig.wristFor('R', P.R));
    const fromRD1 = c.saved('fromRD1', () => P.R.d1.clone());
    const fromRD2 = c.saved('fromRD2', () => P.R.d2.clone());
    const rEnv = c.env4(0.75, 1.12, 1.95, 2.45, quintic, quintic);
    const waveX = (t > 1.05 && t < 2.02) ? Math.sin((t - 1.05) * Math.PI * 4.2) * 0.022 : 0;
    const brushR = c.nbPt(-0.085 + waveX, 0.01, 0.075);

    P.R.pos.lerpVectors(fromR, brushR, rEnv);
    P.R.eff = 'wrist';
    P.R.a1 = 'f';
    P.R.d1.copy(fromRD1).lerp(new V3(0.22 + waveX * 5.0, 0.26, 0.94).normalize(), rEnv).normalize();
    P.R.a2 = 'p';
    P.R.d2.copy(fromRD2).lerp(new V3(0.35, -0.88, 0.30).normalize(), rEnv).normalize();
    P.R.pole.set(-0.40, -0.76, -0.50);
    P.R.grip = c.perf.penInHand ? 'penrest' : 'wave';
    P.R.hl = 0.052;

    c.emit(1.15, 'motionCue', { phase: 'qbox_casual_brush_off' });
  },
  end(c) {
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
};

// =============================================================================
// D05: `qbox_boundary_lean_bite`
// Hard pen stop -> plants left palm on notebook margin, leans torso forward 0.24 rad,
// tilts head -10° with `anomaly` unblinking eyes staring straight through the player.
// =============================================================================
export const qboxBoundaryLeanBite = {
  name: 'qbox_boundary_lean_bite',
  zh: '提问箱结界弹回与反咬：硬问一楼门禁或后期越界时停笔撑桌前倾冷审（纸上没有的写不出来）',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 3.5,
  init(c) {
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const envW = c.env4(0.14, 0.72, dur - 0.68, dur, quintic, quintic);
    applyDeadpanAnomalyEyes(rig, P, Math.max(0.35, envW), { highlightHide: 0.60 });
    P.still = 0.92 * envW;
    rig.unc.noBreath = envW > 0.5;

    P.lean.x += 0.35 * envW;
    P.hip.y += 0.028 * envW;
    P.hip.z -= 0.010 * envW;
    P.head.z -= 0.175 * envW; // Exact -10.0° cold examining head tilt
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.90;

    // Left palm plants firmly on notebook/desk front-left margin
    const fromL = c.saved('fromL', () => rig.wristFor('L', P.L));
    const fromLD1 = c.saved('fromLD1', () => P.L.d1.clone());
    const fromLD2 = c.saved('fromLD2', () => P.L.d2.clone());
    const braceL = new V3(0.155, deskTop + 0.032, Math.min(0.52, cfg.desk.front - 0.10));

    P.L.pos.lerpVectors(fromL, braceL, envW);
    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    P.L.d1.copy(fromLD1).lerp(new V3(-0.18, -0.06, 0.98).normalize(), envW).normalize();
    P.L.a2 = 'p';
    P.L.d2.copy(fromLD2).lerp(new V3(0, -1, 0), envW).normalize();
    P.L.pole.set(0.42, -0.74, -0.52);
    P.L.grip = envW > 0.35 ? 'open_palm' : 'rest';
    P.L.hl = 0.055;

    // Right hand freezes dead-still holding pen at exact stop point
    const frozenR = c.saved('frozenR', () => rig.wristFor('R', P.R));
    const frozenRD1 = c.saved('frozenRD1', () => P.R.d1.clone());
    const frozenRD2 = c.saved('frozenRD2', () => P.R.d2.clone());
    P.R.pos.copy(frozenR);
    P.R.eff = 'wrist';
    P.R.a1 = 'f';
    P.R.d1.copy(frozenRD1);
    P.R.a2 = 'p';
    P.R.d2.copy(frozenRD2);
    P.R.pole.set(-0.42, -0.74, -0.52);
    P.R.hl = 0.045;

    c.emit(0.22, 'motionCue', { phase: 'qbox_pen_hard_stop' });
    c.emit(0.76, 'motionCue', { phase: 'qbox_boundary_lean_bite' });
  },
  end(c) {
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
};

// =============================================================================
// D06: `vod_dm_intercept_erase`
// Sharp stop from writing -> neck snaps toward camera (`headFollow = 0.92`, `anomaly` iris lock) ->
// left index/middle fingers press desk front edge and swipe sharply 14cm horizontally erasing DM!
// =============================================================================
export const vodDmInterceptErase = {
  name: 'vod_dm_intercept_erase',
  zh: '回放私聊死人暗渠抓包抹除：偷聊满4.5秒瞬间停笔猛偏头盯镜头，左手在桌沿干脆横抹删消息',
  group: 'director',
  layer: 'body',
  hands: 'L',
  pen: 'any',
  interruptible: false,
  dur: () => 2.9,
  init(c) {
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    const edgeZ = Math.min(0.58, cfg.desk.front - 0.08);
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const lockW = c.env4(0.0, 0.24, dur - 0.42, dur, ease.out, quintic);
    applyDeadpanAnomalyEyes(rig, P, lockW, { highlightHide: 0.62 });
    P.gaze.copy(c.look('camera'));
    P.headFollow = mix(0.72, 0.92, lockW);
    P.head.z += 0.13 * lockW;
    P.lean.x += 0.14 * lockW;
    P.hl.head = t < 0.35 ? 0.038 : 0.12;

    const fromL = c.saved('fromL', () => rig.wristFor('L', P.L));
    const fromLD1 = c.saved('fromLD1', () => P.L.d1.clone());
    const fromLD2 = c.saved('fromLD2', () => P.L.d2.clone());
    const restL = c.nbPt(0.105, -0.085, 0.030);

    // 14cm horizontal swipe across front desk edge: x = -0.01 -> +0.13
    const swipeStart = new V3(-0.01, deskTop + 0.032, edgeZ);
    const swipeEnd = new V3(0.13, deskTop + 0.032, edgeZ);
    const handW = c.env4(0.24, 0.68, 2.15, dur, quintic, quintic);

    if (t < 0.88) {
      const u = quintic(clamp((t - 0.24) / 0.64, 0, 1));
      P.L.pos.lerpVectors(fromL, swipeStart, u);
      P.L.pos.y += 0.024 * bell(u);
    } else if (t < 1.36) {
      // Decisive 14cm horizontal erase swipe!
      const u = quintic((t - 0.88) / 0.48);
      P.L.pos.lerpVectors(swipeStart, swipeEnd, u);
    } else if (t < 2.15) {
      P.L.pos.copy(swipeEnd);
    } else {
      const u = quintic((t - 2.15) / (dur - 2.15));
      P.L.pos.lerpVectors(swipeEnd, restL, u);
    }

    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    P.L.d1.copy(fromLD1).lerp(new V3(-0.14, -0.18, 0.97).normalize(), handW).normalize();
    P.L.a2 = 'p';
    P.L.d2.copy(fromLD2).lerp(new V3(0, -0.98, -0.18).normalize(), handW).normalize();
    P.L.pole.set(0.42, -0.74, -0.52);
    P.L.grip = 'flat';
    P.L.fingers = handW > 0.4 ? [0.42, 0.02, 0.03, 0.98, 1.05] : null;
    P.L.hl = (t >= 0.85 && t <= 1.45) ? 0.028 : 0.055;

    c.emit(1.05, 'motionCue', { phase: 'vod_dm_erase', sfx: 'dm_tape_snap_erase' });
  },
  end(c) {
    c.P.L.fingers = null;
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
};

// =============================================================================
// D07: `soft_call_out_regular`
// Pen pauses 4mm above paper -> eyes & head drift smoothly toward screen-right viewer list
// (`+X = +0.58` in `FRONT` camera!) for 0.85s -> glides back to camera center with curved-eye smile.
// =============================================================================
export const softCallOutRegular = {
  name: 'soft_call_out_regular',
  zh: '公屏借刀温柔点名：视线斜飘向右侧在线列表停顿半秒，再回眸弯眼轻笑顺水推舟',
  group: 'story',
  layer: 'body',
  hands: 'R',
  pen: 'any',
  dur: () => 3.2,
  init(c) {
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
  run(c) {
    const { P, rig, t, dur } = c;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    // Right hand pauses with pen hovering 4mm above current notebook line
    if (c.perf.penInHand) {
      const hoverTip = c.W.toWorld({ ...c.W.cur, h: 0.004 });
      handPen(P.R, hoverTip);
      P.R.hl = 0.045;
    }

    const cam = c.look('camera');
    // Verified in `FRONT` render: `+X` (`+0.58`) is the RIGHT side of the livestream canvas (online viewer list)!
    const viewerListRight = new V3(0.58, 1.38, 1.12);
    const pageLook = c.perf.penFix.clone();

    if (t < 1.35) {
      const u = quintic(clamp(t / 0.50, 0, 1));
      P.gaze.lerpVectors(pageLook, viewerListRight, u);
      P.headFollow = mix(0.68, 0.82, u);
      P.head.y += 0.14 * u;
    } else if (t < 2.68) {
      const u = quintic(clamp((t - 1.35) / 0.48, 0, 1));
      P.gaze.lerpVectors(viewerListRight, cam, u);
      P.headFollow = 0.80;
      P.head.y += 0.14 * (1 - u);
      P.head.z += 0.095 * u;
    } else {
      const u = quintic((t - 2.68) / (dur - 2.68));
      P.gaze.lerpVectors(cam, pageLook, u);
      P.headFollow = mix(0.80, 0.68, u);
      P.head.z += 0.095 * (1 - u);
    }

    const smileW = c.env4(1.30, 1.78, 2.58, dur, quintic, quintic);
    rig.setMorph('Fcl_EYE_Joy', 0.28 * smileW);
    rig._clipDetachedSmileL = 0.28 * smileW;
    rig._clipDetachedSmileR = 0.26 * smileW;
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.28 * smileW);
    rig.setMorph('Momo_MTH_DetachedSmile_R', 0.26 * smileW);
    P.expr.happy = 0.16 * smileW;

    c.emit(0.55, 'motionCue', { phase: 'glance_viewer_list_right', lookSide: 'screen_right' });
    c.emit(1.80, 'motionCue', { phase: 'soft_call_out_smile' });
  },
  end(c) {
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
};

// =============================================================================
// D08: `tablemate_evasion_3tier`
// Supports `opts.tier` (`1`, `2`, `3`, or full 3-tier progression when omitted):
//   Tier 1: Soft head-tilt expectant wait
//   Tier 2: Both forearms/hands cross-rest forward on desk (`z = 0.56`), leaning close into camera
//   Tier 3: Right index finger reaches forward to `z = 0.70, y = desk.top + 0.03` and taps downward
//           firmly to press the player's `[发送]` button (`{ phase: 'forced_composer_send' }`)!
// =============================================================================
export const tablemateEvasion3Tier = {
  name: 'tablemate_evasion_3tier',
  zh: '同桌装傻三轮步步紧逼：歪头凝视 -> 双手交叠撑桌压近呼吸 -> 伸指替你按下发送键',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  interruptible: false,
  dur: (_r, opts) => (opts?.tier ? 2.6 : 4.8),
  init(c) {
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
  run(c) {
    const { P, rig, cfg, t, dur, opts } = c;
    const deskTop = cfg.desk.top;
    const singleTier = opts?.tier ? Number(opts.tier) : 0;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    const fromL = c.saved('fromL', () => rig.wristFor('L', P.L));
    const fromLD1 = c.saved('fromLD1', () => P.L.d1.clone());
    const fromLD2 = c.saved('fromLD2', () => P.L.d2.clone());
    const fromR = c.saved('fromR', () => rig.wristFor('R', P.R));
    const fromRD1 = c.saved('fromRD1', () => P.R.d1.clone());
    const fromRD2 = c.saved('fromRD2', () => P.R.d2.clone());

    const crossL = new V3(0.055, deskTop + 0.030, Math.min(0.55, cfg.desk.front - 0.10));
    const crossR = new V3(-0.042, deskTop + 0.056, Math.min(0.57, cfg.desk.front - 0.08));
    const sendHoverR = new V3(-0.025, deskTop + 0.056, Math.min(0.70, cfg.desk.front - 0.03));

    let w1 = 0, w2 = 0, w3 = 0, tapPress = 0;
    if (singleTier === 1) {
      w1 = c.env4(0.0, 0.55, dur - 0.55, dur, quintic, quintic);
      c.emit(0.45, 'motionCue', { phase: 'tablemate_evasion_tier1', tier: 1 });
    } else if (singleTier === 2) {
      w2 = c.env4(0.0, 0.65, dur - 0.55, dur, quintic, quintic);
      c.emit(0.55, 'motionCue', { phase: 'tablemate_evasion_tier2', tier: 2 });
    } else if (singleTier === 3) {
      w2 = c.env4(0.0, 0.45, dur - 0.45, dur, quintic, quintic);
      w3 = c.env4(0.35, 0.85, dur - 0.45, dur, quintic, quintic);
      tapPress = (t > 1.05 && t < 1.55) ? bell((t - 1.05) / 0.50) : 0;
      c.emit(1.25, 'motionCue', { phase: 'forced_composer_send', tier: 3 });
    } else {
      // Full 3-tier progression (0..1.45s Tier 1 -> 1.45..3.10s Tier 2 -> 3.10..4.80s Tier 3)
      w1 = c.env4(0.0, 0.50, 1.35, 1.85, quintic, quintic);
      w2 = c.env4(1.35, 2.05, dur - 0.45, dur, quintic, quintic);
      w3 = c.env4(3.05, 3.55, 4.25, dur - 0.25, quintic, quintic);
      tapPress = (t > 3.68 && t < 4.12) ? bell((t - 3.68) / 0.44) : 0;
      c.emit(0.45, 'motionCue', { phase: 'tablemate_evasion_tier1', tier: 1 });
      c.emit(1.95, 'motionCue', { phase: 'tablemate_evasion_tier2', tier: 2 });
      c.emit(3.85, 'motionCue', { phase: 'forced_composer_send', tier: 3 });
    }

    const totalW = Math.max(w1, w2, w3);
    applyDeadpanAnomalyEyes(rig, P, totalW, { highlightHide: 0.48 + 0.16 * w2 });
    rig.setMorph('Momo_MTH_DetachedSmile_L', (0.24 * w1 + 0.18 * w2) * (1 - 0.5 * w3));
    rig.setMorph('Momo_MTH_DetachedSmile_R', (0.24 * w1 + 0.18 * w2) * (1 - 0.5 * w3));

    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.88;
    P.head.z += 0.16 * w1 + 0.06 * w2;
    P.lean.x += 0.08 * w1 + 0.44 * w2 + 0.08 * w3;
    P.hip.y += 0.055 * w2 + 0.025 * w3;
    P.hip.z -= 0.012 * Math.max(w2, w3);

    // Left forearm/hand rests forward across desk in Tier 2 & Tier 3
    P.L.pos.lerpVectors(fromL, crossL, w2);
    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    P.L.d1.copy(fromLD1).lerp(new V3(-0.78, -0.06, 0.62).normalize(), w2).normalize();
    P.L.a2 = 'p';
    P.L.d2.copy(fromLD2).lerp(new V3(0, -1, 0), w2).normalize();
    P.L.pole.set(0.42, -0.74, -0.52);
    P.L.grip = w2 > 0.35 ? 'open_palm' : 'rest';
    P.L.hl = 0.06;

    // Right hand cross-rests in Tier 2, then extends index forward to tap `[发送]` in Tier 3!
    const rTier2 = fromR.clone().lerp(crossR, w2);
    const sendTarget = sendHoverR.clone();
    sendTarget.y -= 0.022 * tapPress;
    P.R.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'R', rTier2.lerp(sendTarget, w3), { minChordRatio: 0.52 }));
    P.R.eff = 'wrist';
    P.R.a1 = 'f';
    const rD1Tier2 = new V3(0.76, -0.08, 0.64).normalize();
    const rD1Tier3 = new V3(0.04, -0.22 - 0.14 * tapPress, 0.97).normalize();
    P.R.d1.copy(fromRD1).lerp(rD1Tier2, w2).lerp(rD1Tier3, w3).normalize();
    P.R.a2 = 'p';
    P.R.d2.copy(fromRD2).lerp(new V3(0, -1, 0), Math.max(w2, w3)).normalize();
    P.R.pole.set(-0.42, -0.74, -0.52);
    P.R.grip = w3 > 0.45 ? 'point' : (w2 > 0.35 ? 'open_palm' : 'relaxed');
    P.R.hl = w3 > 0.3 ? 0.042 : 0.06;
  },
  end(c) {
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
  },
};

// =============================================================================
// D09: `ib_blackout_crawl_demand_pen` (FLAGSHIP THEATRICAL FOURTH-WALL SET-PIECE!)
// Plunges the room into 《Ib》 abyssal darkness with cold under-chin/glass rim light.
// Physical Anti-Penetration Architecture:
//   - Lower body (`hips`, `thighs`, `knees`, `shins`, `spine`) stays physically BEHIND
//     the desk's rear edge (`rear = 0.03m`: `P.hip.z` in `[-0.08, -0.025]`, `P.hip.y -> +0.13m`),
//     with ZERO desk solid AABB penetration frames!
//   - Upper body performs fluid hand-over-hand crawling weight transfer OVER `desk.top = 1.00m`:
//     1) Left palm plants on desk `(0.16, deskTop + 0.028, 0.34)`, shoulders shift left loading weight;
//     2) Spine & chest hinge deeply over desk (`P.lean.x -> 0.56 rad`, `chest.y >= 1.16m`), left hand
//        advances to hook front desk/frame edge `(0.18, deskTop + 0.035, 0.71)` while right palm presses
//        flat on virtual glass `(-0.08, 1.24, 0.68)`, slides slowly down with breath-condensation drag,
//        and turns palm-up `(-0.05, 1.13, 0.69)` with beckoning Finger Cascade demanding the dropped pen!
//   - Syncs `rig._ibCameraCreep` (`0 -> 1.0`, `-0.22m` Z dolly creep on `front` stream camera).
// =============================================================================
export const ibBlackoutCrawlDemandPen = {
  name: 'ib_blackout_crawl_demand_pen',
  zh: '《Ib》黑屏破框迫近：灯光骤沉深黑，从桌后撑起身体手递手俯跨桌面贴近玻璃伸掌索笔',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  interruptible: false,
  dur: () => 5.2,
  init(c) {
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env), { keepIbDarkness: true });
    c.rig._ibCrawlClipMode = true;
    c.rig._allowFloorWrist = true;
    c.rig._ibBlackoutProgress = 0.12;
    c.rig._ibCameraCreep = 0.0;
    (c.env || c.perf?.env)?.setLampOmen?.('ib_crawl_rim');
  },
  run(c) {
    const { P, rig, cfg, t } = c;
    const deskTop = cfg.desk.top;
    const deskFront = cfg.desk.front;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    rig._ibCrawlClipMode = true;
    rig._allowFloorWrist = true;
    rig._allowWideSeatedArm = true;
    rig._ibBlackoutProgress = clamp(0.15 + 0.85 * ease.out(clamp(t / 0.85, 0, 1)), 0, 1);
    rig._ibCameraCreep = quintic(clamp(t / 3.35, 0, 1));

    applyDeadpanAnomalyEyes(rig, P, 1.0, { highlightHide: 0.68, wide: 0.16 });
    rig.unc.noBreath = true;

    const fromL = c.saved('fromL', () => rig.wristFor('L', P.L));
    const fromLD1 = c.saved('fromLD1', () => P.L.d1.clone());
    const fromLD2 = c.saved('fromLD2', () => P.L.d2.clone());
    const fromR = c.saved('fromR', () => rig.wristFor('R', P.R));
    const fromRD1 = c.saved('fromRD1', () => P.R.d1.clone());
    const fromRD2 = c.saved('fromRD2', () => P.R.d2.clone());

    // 3 fluid overlapping phases of hand-over-hand crawling weight transfer OVER desk.top!
    const p1 = quintic(clamp(t / 1.15, 0, 1));              // Beat 1: rise behind desk & load left palm
    const p2 = quintic(clamp((t - 1.10) / 1.80, 0, 1));     // Beat 2: deep torso hinge over desk, advance L & press R on glass
    const p3 = quintic(clamp((t - 2.90) / 1.05, 0, 1));     // Beat 3: slow condensation slide down glass -> palm-up beckon

    // Lower body stays strictly BEHIND desk rear edge (`rear = 0.03m`: world hip.z in [-0.075, -0.025] < 0.03m!)
    // while pelvis coils smoothly +0.13m up off the chair seat (`world hip.y: 0.908 -> 1.038m > deskTop`)!
    const loadLeftW = bell(clamp((t - 0.25) / 1.65, 0, 1));
    const hipX = 0.036 * loadLeftW - 0.018 * p2 + 0.008 * p3;
    const hipY = 0.088 * p1 + 0.068 * p2; // -> +0.156m
    const hipZ = -0.052 * p1 + 0.032 * p2; // 0 -> -0.052 -> -0.020m (strictly behind rear=0.03m!)
    P.hip.set(hipX, hipY, Math.min(-0.020 * p1, hipZ));

    // Gently angle thighs & knees backward toward the chair so lower limbs stay <= -0.04m well clear of desk solid AABB!
    const legCoil = p1;
    rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0.08 * legCoil, -0.03, -0.05, 'YXZ'));
    rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0.08 * legCoil, 0.03, 0.05, 'YXZ'));
    rig.nb('leftLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(0.18 * legCoil, 0, 0, 'YXZ'));
    rig.nb('rightLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(0.18 * legCoil, 0, 0, 'YXZ'));

    // Spine & chest hinge deeply forward OVER desk.top (`P.lean.x -> 0.56 rad`, keeping chest.y >= 1.18m > deskTop!)
    // with organic lateral weight shift onto left arm (`loadLeftW`) then right reach (`p2`)!
    const leanX = mix(0.14, 0.38, p1) + 0.25 * p2; // -> 0.63 rad
    const leanY = -0.06 * loadLeftW + 0.07 * p2 - 0.02 * p3;
    const leanZ = -0.075 * loadLeftW + 0.045 * p2 - 0.025 * p3;
    P.lean.set(leanX, leanY, leanZ);
    P.shL.y = 0.14 * p1 + 0.05 * p2;
    P.shR.y = 0.06 * p1 + 0.19 * p2;
    P.hl.body = 0.072;

    // Gaze & head: deadpan lock on camera -> looming downward gaze over glass & dropped pen
    const cam = c.look('camera');
    const bezelPenLook = new V3(-0.04, deskTop + 0.14, deskFront + 0.36);
    P.gaze.copy(cam.clone().lerp(bezelPenLook, p3 * 0.72));
    P.headFollow = 0.90;
    P.head.x += 0.05 * p1 - 0.06 * p2 + 0.05 * p3;
    P.head.z += -0.05 * loadLeftW + 0.07 * p3;

    // Hand crawling anchors over desk.top = 1.00m
    const deskPlantL = new V3(0.16, deskTop + 0.028, 0.34);
    const edgeHookL = new V3(0.18, deskTop + 0.035, 0.71);
    const deskPoiseR = new V3(-0.12, deskTop + 0.042, 0.32);
    const glassPressR = new V3(-0.08, 1.24, 0.68);
    const demandPenR = new V3(-0.05, 1.13, 0.69);

    // ---- Left Hand: Plant on Desk (0.16, 1.028, 0.34) -> Crawl Step Forward to Hook Front Edge (0.18, 1.035, 0.71) ----
    const lAdvanceK = quintic(clamp((t - 1.35) / 1.15, 0, 1));
    let rawL;
    if (t < 1.35) {
      rawL = fromL.clone().lerp(deskPlantL, p1);
      rawL.y += 0.026 * bell(p1);
    } else {
      rawL = deskPlantL.clone().lerp(edgeHookL, lAdvanceK);
      rawL.y += 0.038 * bell(lAdvanceK);
    }
    P.L.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'L', rawL, {
      minChordRatio: 0.585,
      maxChordRatio: 0.925,
      minDeskClear: 0.026,
    }));
    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    const plantLD1 = new V3(-0.12, -0.10, 0.99).normalize();
    const hookLD1 = new V3(-0.10, -0.26, 0.96).normalize();
    P.L.d1.copy(fromLD1).lerp(plantLD1, p1).lerp(hookLD1, lAdvanceK).normalize();
    P.L.a2 = 'p';
    const plantLD2 = new V3(0, -1, 0);
    const hookLD2 = new V3(-0.14, -0.94, -0.31).normalize();
    P.L.d2.copy(fromLD2).lerp(plantLD2, p1).lerp(hookLD2, lAdvanceK).normalize();
    P.L.pole.set(0.42, -0.72, -0.54);
    P.L.grip = lAdvanceK > 0.55 ? 'hook' : (p1 > 0.3 ? 'open_palm' : 'rest');
    P.L.hl = 0.056;

    // ---- Right Hand: Poise -> Press Flat on Virtual Glass (-0.08, 1.24, 0.68) -> Slide Down & Turn Palm-Up (-0.05, 1.13, 0.69) ----
    const rGlassK = quintic(clamp((t - 1.58) / 1.08, 0, 1));
    const rSlideTurnK = quintic(clamp((t - 2.88) / 1.12, 0, 1));
    let rawR;
    if (t < 1.58) {
      rawR = fromR.clone().lerp(deskPoiseR, quintic(clamp(t / 1.20, 0, 1)));
    } else if (t < 2.88) {
      rawR = deskPoiseR.clone().lerp(glassPressR, rGlassK);
      rawR.y += 0.032 * bell(rGlassK);
    } else {
      rawR = glassPressR.clone().lerp(demandPenR, rSlideTurnK);
    }
    P.R.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'R', rawR, {
      minChordRatio: 0.585,
      maxChordRatio: 0.935,
      minDeskClear: 0.028,
    }));
    P.R.eff = 'wrist';
    P.R.a1 = 'f';
    const waitRD1 = new V3(0.14, -0.08, 0.98).normalize();
    const glassRD1 = new V3(0.06, 0.86, 0.50).normalize();    // Fingers splayed upward against glass!
    const demandRD1 = new V3(0.05, 0.10, 0.99).normalize();   // Reaching forward demanding pen!
    P.R.d1.copy(fromRD1).lerp(waitRD1, p1).lerp(glassRD1, rGlassK).lerp(demandRD1, rSlideTurnK).normalize();

    P.R.a2 = 'p';
    const waitRD2 = new V3(0, -1, 0);
    const glassRD2 = new V3(0.08, -0.48, 0.87).normalize();   // Palm pressed toward +Z glass!
    const demandRD2 = new V3(0.12, 0.96, 0.24).normalize();   // Upturned palm demanding the dropped pen!
    P.R.d2.copy(fromRD2).lerp(waitRD2, p1).lerp(glassRD2, rGlassK).lerp(demandRD2, rSlideTurnK).normalize();
    P.R.pole.set(-0.42, -0.74, -0.52);

    if (rSlideTurnK > 0.48) {
      // Subtle eerie beckoning progressive Finger Cascade while demanding the pen!
      const beckon = t > 3.55 ? 0.5 - 0.5 * Math.cos((t - 3.55) * Math.PI * 2.4) : 0;
      P.R.grip = 'cup';
      P.R.fingers = [0.06 * beckon, 0.16 * beckon, 0.22 * beckon, 0.28 * beckon, 0.34 * beckon];
    } else if (rGlassK > 0.40) {
      P.R.grip = 'open_palm';
      P.R.fingers = null;
    } else {
      P.R.grip = 'relaxed';
      P.R.fingers = null;
    }
    P.R.hl = 0.056;

    c.emit(0.02, 'motionCue', { phase: 'ib_blackout_start', rimLight: true });
    c.emit(1.25, 'motionCue', { phase: 'ib_desk_brace' });
    c.emit(2.35, 'motionCue', { phase: 'ib_glass_press', sfx: 'ib_glass_palm_press' });
    c.emit(3.35, 'motionCue', { phase: 'ib_demand_pen_hold' });
  },
  end(c) {
    c.P.R.fingers = null;
    const keepDark = Boolean(c.opts?.keepIbDarkness || c.opts?.holdBlackoutOnEnd || c.opts?.chainToD10);
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env), { keepIbDarkness: keepDark, keepCameraCreep: keepDark });
  },
};

// =============================================================================
// D10: `ib_spot_escape_brace_frame_exit` (FLAGSHIP THEATRICAL FOURTH-WALL WALK-OUT!)
// Seamless continuation from `D09` (`keepState: true`) OR standalone — ZERO desk intersection:
//   - Phase 1 (`0.00–0.95s`): Freezes mid-demand behind desk; eyes lead head by 80ms in a sharp
//     snap toward `+X` (screen-right viewer list).
//   - Phase 2 (`0.95–2.35s`): Left hand pushes off desk top (anticipation dip + smooth torso uncoil
//     `P.lean.x: 0.54 -> 0.08`) while taking 2 natural lateral-turn steps behind the desk
//     (`world hip.z <= -0.05m` clear of `rear = 0.03m`!), moving `P.hip.x: 0.0 -> +0.58m` with
//     genuine hip bob, pelvis sway, and knee flexion!
//   - Phase 3 (`2.35–3.65s`): Standing cleanly in the right corridor behind desk (`x ≈ +0.58..0.62m`),
//     reaches outer LEFT hand (`L`) forward-and-right above `desk.top` (`y = 1.33m > desk.top`,
//     natural `86°–106°` interior elbow angle — NEVER locked straight!) to grip the right vertical
//     border of the `FRONT` camera frustum (`NDC_X ≈ +0.94`)!
//   - Phase 4 (`3.65–5.60s`): Pivots gently on gripped frame border, casts one cold backward glance
//     at camera, releases frame border with soft trailing wrist/finger uncurl (overlapping action!),
//     and takes 3 smooth weight-transferring footsteps (`x: +0.62 -> +1.56m`, `z <= -0.05m`)
//     completely off the right edge of the screen!
// =============================================================================
export const ibSpotEscapeBraceFrameExit = {
  name: 'ib_spot_escape_brace_frame_exit',
  zh: '察觉有人逃跑：索笔中途双瞳先行猛盯右侧在线列表，撑桌退步绕过桌后单手扶住直播画框缓步跨出屏幕追杀',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  interruptible: false,
  dur: () => 5.6,
  init(c) {
    const prevCreep = c.rig._ibCameraCreep;
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env), { keepIbDarkness: true, keepCameraCreep: true });
    c.rig._ibCrawlClipMode = true;
    c.rig._allowFloorWrist = true;
    c.rig._ibBlackoutProgress = Math.max(c.rig._ibBlackoutProgress || 0, 0.92);
    c.rig._ibCameraCreep = prevCreep != null ? prevCreep : 0.85;
    (c.env || c.perf?.env)?.setLampOmen?.('ib_crawl_rim');
  },
  run(c) {
    const { P, rig, cfg, t, opts } = c;
    const deskTop = cfg.desk.top;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    rig._ibCrawlClipMode = true;
    rig._allowFloorWrist = true;
    rig._allowWideSeatedArm = true;
    rig._overrideStandingPosture = t >= 0.95;
    rig._ibBlackoutProgress = t < 4.50 ? 0.94 : mix(0.94, 0.72, quintic(clamp((t - 4.50) / 0.90, 0, 1)));

    applyDeadpanAnomalyEyes(rig, P, 1.0, { highlightHide: 0.66, wide: 0.20 });

    const startHip = c.saved('startHip', () => rig.s.hip.x.clone());
    const startCreep = c.saved('startCreep', () => Number(rig._ibCameraCreep ?? 0.85));
    const fromL = c.saved('fromL', () => rig.wristFor('L', P.L));
    const fromLD1 = c.saved('fromLD1', () => P.L.d1.clone());
    const fromLD2 = c.saved('fromLD2', () => P.L.d2.clone());
    const fromR = c.saved('fromR', () => rig.wristFor('R', P.R));
    const fromRD1 = c.saved('fromRD1', () => P.R.d1.clone());
    const fromRD2 = c.saved('fromRD2', () => P.R.d2.clone());

    // Ensure starting lower-body pose is strictly behind desk rear edge (`z <= -0.03m`)
    const safeStartHip = new V3(
      clamp(startHip.x, -0.05, 0.12),
      Math.max(startHip.y, 0.0),
      Math.min(startHip.z, -0.03),
    );
    const coiledBehindDeskHip = new V3(0.0, 0.13, -0.035);
    const entrySettle = quintic(clamp(t / 0.26, 0, 1));
    const baseCoilHip = safeStartHip.y > 0.08
      ? safeStartHip
      : safeStartHip.clone().lerp(coiledBehindDeskHip, entrySettle);

    const cam = c.look('camera');
    const viewerSidebarRight = new V3(0.76, 1.38, 0.98);
    const exitWalkDir = new V3(1.95, 1.34, 0.35);

    // Right vertical border of FRONT camera frustum (`NDC_X ≈ +0.93`, `y = 1.335m > desk.top`, clear behind L-return & right of monitor!)
    const bezelGripPt = new V3(0.805, 1.335, -0.245);

    if (t < 0.95) {
      // ---- PHASE 1 (0.00 - 0.95s): Freeze Mid-Demand; Eyes Lead Head by 80ms Toward +X Viewer List ----
      P.still = 0.90;
      rig.unc.noBreath = true;
      rig._ibCameraCreep = mix(startCreep, 0.92, entrySettle);

      P.hip.copy(baseCoilHip);
      P.hip.z = Math.min(P.hip.z, -0.03);
      P.lean.set(mix(0.32, 0.54, entrySettle), 0.07 * quintic(clamp((t - 0.14) / 0.26, 0, 1)), 0);

      rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0.08, -0.03, -0.05, 'YXZ'));
      rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0.08, 0.03, 0.05, 'YXZ'));
      rig.nb('leftLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(0.18, 0, 0, 'YXZ'));
      rig.nb('rightLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(0.18, 0, 0, 'YXZ'));

      // Eyes snap at t=0.06s; head follows 80ms later at t=0.14s!
      const eyeSnapK = ease.out(clamp((t - 0.06) / 0.14, 0, 1));
      const headSnapK = quintic(clamp((t - 0.14) / 0.26, 0, 1));
      rig.eyeOv = cam.clone().lerp(viewerSidebarRight, eyeSnapK);
      P.gaze.copy(cam.clone().lerp(viewerSidebarRight, headSnapK));
      P.headFollow = 0.92;
      P.head.y += 0.25 * headSnapK;
      P.head.x += 0.04;
      P.hl.head = 0.034;

      const freezeL = fromL.clone().lerp(new V3(0.18, deskTop + 0.036, 0.54), entrySettle);
      const freezeR = fromR.clone().lerp(new V3(-0.05, 1.14, 0.60), entrySettle);
      P.L.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'L', freezeL, { minChordRatio: 0.58, maxChordRatio: 0.92 }));
      P.R.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'R', freezeR, { minChordRatio: 0.58, maxChordRatio: 0.93 }));
      P.L.eff = 'wrist';
      P.L.a1 = 'f'; P.L.d1.copy(fromLD1).lerp(new V3(-0.10, -0.26, 0.96).normalize(), entrySettle).normalize();
      P.L.a2 = 'p'; P.L.d2.copy(fromLD2).lerp(new V3(-0.14, -0.94, -0.31).normalize(), entrySettle).normalize();
      P.L.pole.set(0.42, -0.72, -0.54);
      P.L.grip = 'hook';
      P.L.hl = 0.05;

      P.R.eff = 'wrist';
      P.R.a1 = 'f'; P.R.d1.copy(fromRD1).lerp(new V3(0.05, 0.10, 0.99).normalize(), entrySettle).normalize();
      P.R.a2 = 'p'; P.R.d2.copy(fromRD2).lerp(new V3(0.12, 0.96, 0.24).normalize(), entrySettle).normalize();
      P.R.pole.set(-0.42, -0.74, -0.52);
      P.R.grip = 'cup';
      P.R.hl = 0.05;
    } else if (t < 2.35) {
      // ---- PHASE 2 (0.95 - 2.35s): Left Hand Push-Off Desk & 2 Lateral-Turn Steps Behind Desk ----
      rig.eyeOv = null;
      rig.unc.noBreath = false;
      const u = (t - 0.95) / 1.40;
      const uSmooth = quintic(u);
      rig._ibCameraCreep = mix(0.92, 0.12, uSmooth);

      // Push-off anticipation dip (0.95..1.25s) + 2 distinct weight-shifting lateral-turn steps behind desk!
      const pushAnt = t < 1.25 ? bell((t - 0.95) / 0.30) : 0;
      const stepIdx = u < 0.5 ? 0 : 1;
      const subU = u < 0.5 ? u * 2 : (u - 0.5) * 2;
      const stepTravel = (stepIdx + quintic(subU)) * 0.5;
      const stepArc = Math.sin(subU * Math.PI);

      const curHipX = mix(baseCoilHip.x, 0.56, stepTravel); // Stays <= 0.56m (< 0.72m L-return inner edge) while stepping back!
      const curHipZ = mix(Math.min(baseCoilHip.z, -0.05), -0.52, uSmooth); // Steps cleanly behind z = -0.45m L-return rear edge!
      const curHipY = mix(0.14, 0.025, uSmooth) - 0.018 * pushAnt + 0.022 * stepArc;
      P.hip.set(curHipX, curHipY, curHipZ);

      // Torso smoothly uncoils from crawl pitch (0.54 + pushAnt -> 0.08) with natural lateral step sway
      const swayRoll = (stepIdx === 0 ? -1 : 1) * 0.045 * stepArc;
      P.lean.set(
        mix(0.54, 0.08, quintic(clamp((u - 0.08) / 0.85, 0, 1))) + 0.03 * pushAnt,
        mix(0.07, 0.26, uSmooth),
        swayRoll,
      );
      P.hl.body = 0.058;

      // Natural alternating knee/thigh flexion for the 2 lateral-turn steps (knees stay well behind z <= -0.08m!)
      const liftL = stepIdx === 0 ? stepArc : 0;
      const liftR = stepIdx === 1 ? stepArc : 0;
      rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0.04 - 0.14 * liftL, -0.05, -0.05 - 0.08 * liftL, 'YXZ'));
      rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0.04 - 0.14 * liftR, 0.05, 0.05 + 0.08 * liftR, 'YXZ'));
      rig.nb('leftLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(0.10 + 0.30 * liftL, 0, 0, 'YXZ'));
      rig.nb('rightLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(0.10 + 0.30 * liftR, 0, 0, 'YXZ'));

      P.gaze.copy(viewerSidebarRight);
      P.headFollow = 0.88;
      P.head.y += mix(0.25, 0.18, uSmooth);

      // Left hand presses desk to push off (u < 0.25), then arcs up toward right frame border!
      const deskPushPt = new V3(0.20, deskTop + 0.032, 0.44);
      const approachFramePt = new V3(0.75, 1.28, -0.25);
      let curL;
      if (u < 0.24) {
        curL = new V3(0.18, deskTop + 0.036, 0.52).lerp(deskPushPt, quintic(u / 0.24));
      } else {
        const ru = quintic((u - 0.24) / 0.76);
        curL = deskPushPt.clone().lerp(approachFramePt, ru);
        curL.y += 0.045 * bell(ru);
      }
      P.L.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'L', curL, { minChordRatio: 0.60, maxChordRatio: 0.86 }));
      P.L.eff = 'wrist';
      P.L.a1 = 'f';
      P.L.d1.set(-0.10, -0.20, 0.97).normalize().lerp(new V3(0.24, 0.93, 0.26).normalize(), uSmooth).normalize();
      P.L.a2 = 'p';
      P.L.d2.set(0, -1, 0).lerp(new V3(-0.90, 0.24, 0.36).normalize(), uSmooth).normalize();
      P.L.pole.set(0.46, -0.72, -0.50);
      P.L.grip = u < 0.26 ? 'open_palm' : 'relaxed';
      P.L.hl = 0.052;

      // Right hand withdraws smoothly over desk into natural low side counterbalance behind desk
      const withdrawMidR = new V3(0.16, deskTop + 0.12, 0.22);
      const sideReadyR = new V3(0.40, 1.06, -0.44);
      const curR = u < 0.5
        ? new V3(-0.05, 1.14, 0.60).lerp(withdrawMidR, quintic(u * 2))
        : withdrawMidR.lerp(sideReadyR, quintic((u - 0.5) * 2));
      P.R.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'R', curR, { minChordRatio: 0.58, maxChordRatio: 0.88 }));
      P.R.eff = 'wrist';
      P.R.a1 = 'f';
      P.R.d1.set(0.05, 0.10, 0.99).normalize().lerp(new V3(0.12, -0.84, 0.53).normalize(), uSmooth).normalize();
      P.R.a2 = 'p';
      P.R.d2.set(0.12, 0.96, 0.24).normalize().lerp(new V3(0.92, 0.14, 0.36).normalize(), uSmooth).normalize();
      P.R.pole.set(-0.42, -0.74, -0.52);
      P.R.grip = 'relaxed';
      P.R.hl = 0.056;
    } else if (t < 3.65) {
      // ---- PHASE 3 (2.35 - 3.65s): Brace the Right Livestream Frame Border (NDC_X ≈ +0.94, 86°-106° Elbow!) ----
      const u = (t - 2.35) / 1.30;
      const gripK = quintic(clamp(u / 0.45, 0, 1));
      const leanIntoFrame = bell(clamp((u - 0.20) / 0.80, 0, 1));
      rig._ibCameraCreep = mix(0.12, 0.06, quintic(u));

      P.hip.set(
        mix(0.56, 0.63, quintic(u)),
        0.025 + 0.008 * leanIntoFrame,
        -0.52, // Cleanly in open corridor behind both main desk & right L-return (`z = -0.52 < -0.45m`)!
      );
      P.lean.set(0.08 + 0.03 * leanIntoFrame, mix(0.26, 0.34, quintic(u)), -0.04 * gripK);
      P.hl.body = 0.055;

      rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0.02, -0.04, -0.05, 'YXZ'));
      rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0.05, 0.04, 0.06, 'YXZ'));
      rig.nb('leftLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(0.08, 0, 0, 'YXZ'));
      rig.nb('rightLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(0.12, 0, 0, 'YXZ'));

      P.gaze.copy(viewerSidebarRight);
      P.headFollow = 0.88;
      P.head.y += 0.18;

      // Outer LEFT hand (`L`) grips right vertical border of FRONT camera frustum (`NDC_X ≈ +0.94`)
      // Chord ratio [0.68, 0.79] guarantees interior elbow angle strictly in [86°, 104°] (inside 85°-112°)!
      const targetGripL = new V3(0.75, 1.28, -0.25).lerp(bezelGripPt, gripK);
      targetGripL.y -= 0.012 * clamp((u - 0.50) / 0.50, 0, 1); // Subtle tactile downward settle on bezel
      P.L.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'L', targetGripL, {
        minChordRatio: 0.68,
        maxChordRatio: 0.79,
      }));
      P.L.eff = 'wrist';
      P.L.a1 = 'f'; P.L.d1.set(0.22, 0.94, 0.25).normalize();
      P.L.a2 = 'p'; P.L.d2.set(-0.92, 0.22, 0.32).normalize();
      P.L.pole.set(0.50, -0.68, -0.52);
      P.L.grip = gripK > 0.45 ? 'mug' : 'open_palm';
      P.L.hl = 0.042;

      const readyR = new V3(0.46, 1.06, -0.44);
      P.R.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'R', readyR, { minChordRatio: 0.62, maxChordRatio: 0.85 }));
      P.R.eff = 'wrist';
      P.R.a1 = 'f'; P.R.d1.set(0.14, -0.84, 0.52).normalize();
      P.R.a2 = 'p'; P.R.d2.set(0.92, 0.14, 0.36).normalize();
      P.R.pole.set(-0.42, -0.74, -0.52);
      P.R.grip = 'relaxed';
      P.R.hl = 0.052;
    } else if (t < 5.10) {
      // ---- PHASE 4A (3.65 - 5.10s): Cold Backward Glance, Trailing Bezel Release & 3 Fluid Footsteps Off Screen ----
      const u = (t - 3.65) / 1.45;
      rig._ibCameraCreep = mix(0.06, 0.0, quintic(u));

      const stepIdx = Math.min(2, Math.floor(u * 3));
      const subU = clamp(u * 3 - stepIdx, 0, 1);
      const smoothProgress = (stepIdx + quintic(subU)) / 3;
      const stepArc = Math.sin(subU * Math.PI);

      const curHipX = mix(0.63, 1.58, smoothProgress);
      // Walks smoothly behind right L-return wing (`z: -0.52 -> -0.56 < -0.45m`) with ZERO furniture intersection in all views!
      const curHipZ = mix(-0.52, -0.56, quintic(clamp(u * 1.15, 0, 1)));
      const verticalBob = 0.025 * stepArc - 0.008;
      P.hip.set(curHipX, 0.025 + verticalBob, curHipZ);

      const turnYaw = mix(0.34, 0.72, quintic(clamp(u * 1.2, 0, 1)));
      const weightRoll = (stepIdx % 2 === 0 ? 1 : -1) * 0.042 * stepArc;
      P.lean.set(0.08, turnYaw, weightRoll);
      P.hl.body = 0.052;

      // Fluid alternating 3-step thigh, knee & ankle gait
      const phaseSign = stepIdx % 2 === 0 ? 1 : -1;
      const swing = phaseSign * stepArc * 0.24;
      rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(-swing, -0.03, -0.05, 'YXZ'));
      rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(swing, 0.03, 0.05, 'YXZ'));
      rig.nb('leftLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(0.08 + Math.max(0, swing) * 1.1, 0, 0, 'YXZ'));
      rig.nb('rightLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(0.08 + Math.max(0, -swing) * 1.1, 0, 0, 'YXZ'));

      // One cold backward glance at the camera (`3.66..4.15s`) before turning eyes out past the right edge!
      const glanceBack = c.env4(3.66, 3.80, 4.02, 4.24, quintic, quintic);
      P.gaze.copy(exitWalkDir.clone().lerp(cam, glanceBack));
      P.headFollow = 0.90;
      P.head.y += mix(0.16, -0.34, glanceBack);

      // Overlapping action: left hand holds pivot briefly (`3.65..3.92s`), then trails & uncurls fingers smoothly!
      if (t < 3.92) {
        const slideK = quintic((t - 3.65) / 0.27);
        const pivotPt = bezelGripPt.clone().add(new V3(0.015 * slideK, -0.022 * slideK, -0.02 * slideK));
        P.L.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'L', pivotPt, { minChordRatio: 0.66, maxChordRatio: 0.88 }));
        P.L.eff = 'wrist';
        P.L.a1 = 'f'; P.L.d1.set(0.22, 0.94, 0.25).normalize();
        P.L.a2 = 'p'; P.L.d2.set(-0.92, 0.22, 0.32).normalize();
        P.L.pole.set(0.50, -0.68, -0.52);
        P.L.grip = slideK > 0.5 ? 'hook' : 'mug';
        P.L.hl = 0.045;
      } else {
        const relU = quintic((t - 3.92) / (5.10 - 3.92));
        const lagU = quintic(clamp((t - 3.98) / (5.10 - 3.98), 0, 1)); // Wrist trails body by 60ms!
        const releaseFrom = bezelGripPt.clone().add(new V3(0.015, -0.022, -0.02));
        const trailL = new V3(curHipX + 0.14, 1.04 + verticalBob, curHipZ + 0.06 - 0.05 * Math.sin(u * Math.PI * 3));
        P.L.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'L', releaseFrom.lerp(trailL, lagU), { minChordRatio: 0.60, maxChordRatio: 0.88 }));
        P.L.eff = 'wrist';
        P.L.a1 = 'f';
        P.L.d1.set(0.22, 0.94, 0.25).normalize().lerp(new V3(0.16, -0.90, 0.40).normalize(), relU).normalize();
        P.L.a2 = 'p';
        P.L.d2.set(-0.92, 0.22, 0.32).normalize().lerp(new V3(-0.92, -0.16, 0.36).normalize(), relU).normalize();
        P.L.pole.set(0.44, -0.74, -0.50);
        P.L.grip = relU < 0.28 ? 'hook' : (relU < 0.58 ? 'cup' : 'relaxed');
        P.L.hl = 0.062;
      }

      const walkR = new V3(curHipX - 0.14, 1.05 + verticalBob, curHipZ + 0.08 + 0.06 * Math.sin(u * Math.PI * 3));
      P.R.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'R', walkR, { minChordRatio: 0.60, maxChordRatio: 0.88 }));
      P.R.eff = 'wrist';
      P.R.a1 = 'f'; P.R.d1.set(0.18, -0.86, 0.48).normalize();
      P.R.a2 = 'p'; P.R.d2.set(0.92, 0.14, 0.36).normalize();
      P.R.pole.set(-0.42, -0.74, -0.52);
      P.R.grip = 'relaxed';
      P.R.hl = 0.056;
    } else {
      // ---- PHASE 4B (5.10 - 5.60s): Empty Stage Aftermath (Momo held cleanly off-screen at x = +1.56m, z = -0.56m!) ----
      rig._ibCameraCreep = 0.0;
      P.hip.set(1.56, 0.025, -0.56);
      P.lean.set(0.06, 0.72, 0);
      P.gaze.copy(exitWalkDir);
      P.L.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'L', new V3(1.70, 1.04, -0.50), { minChordRatio: 0.62 }));
      P.R.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'R', new V3(1.42, 1.04, -0.48), { minChordRatio: 0.62 }));
      P.L.eff = 'wrist';
      P.R.eff = 'wrist';
      P.L.grip = 'relaxed';
      P.R.grip = 'relaxed';
      rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0, -0.03, -0.05, 'YXZ'));
      rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0, 0.03, 0.05, 'YXZ'));
      rig.nb('leftLowerLeg')?.quaternion.identity();
      rig.nb('rightLowerLeg')?.quaternion.identity();
    }

    c.emit(0.16, 'motionCue', { phase: 'ib_spot_escape', lookSide: 'screen_right' });
    c.emit(2.48, 'motionCue', { phase: 'ib_brace_frame', frameSide: 'right', sfx: 'ib_frame_grip_creak' });
    c.emit(3.75, 'motionCue', { phase: 'ib_walk_out_edge', sfx: 'ib_walkout_pan_steps' });
    c.emit(5.12, 'motionCue', { phase: 'ib_screen_empty', stayOffscreen: Boolean(opts?.stayOffscreen) });
  },
  end(c) {
    const stay = Boolean(c.opts?.stayOffscreen);
    if (!stay) {
      c.P.hip.set(0, 0, 0);
      c.P.lean.set(0.12, 0, 0);
      c.rig.s.hip.snap(new V3(0, 0, 0));
      c.rig.s.lean.snap(new V3(0.12, 0, 0));
    }
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env), {
      keepIbDarkness: stay,
      stayOffscreen: stay,
    });
  },
};

// =============================================================================
// D09b: `ib_crawl_lunge_snatch_blackout`
// Seamless continuation when 0 regulars escape and player refuses to hand over the pen:
// keeping her lower body (`hips` & `thighs`) physically behind the desk (`z <= -0.025m`,
// ZERO desk penetration!), she coils and lunges her upper body & snatching right hand
// straight across the desk into the creeping camera lens before cutting hard to black!
// =============================================================================
export const ibCrawlLungeSnatchBlackout = {
  name: 'ib_crawl_lunge_snatch_blackout',
  zh: '《Ib》黑屏索笔超时：无人掩护且拒不交笔，从桌后猛然俯冲扑向镜头抓走旧笔黑屏',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  interruptible: false,
  dur: () => 2.6,
  init(c) {
    const prevCreep = c.rig._ibCameraCreep;
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env), { keepIbDarkness: true, keepCameraCreep: true });
    c.rig._ibCrawlClipMode = true;
    c.rig._allowFloorWrist = true;
    c.rig._ibBlackoutProgress = Math.max(c.rig._ibBlackoutProgress || 0, 0.94);
    c.rig._ibCameraCreep = prevCreep != null ? prevCreep : 0.95;
    (c.env || c.perf?.env)?.setLampOmen?.('ib_crawl_rim');
  },
  run(c) {
    const { P, rig, cfg, t, opts } = c;
    const deskTop = cfg.desk.top;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    rig._ibCrawlClipMode = true;
    rig._allowFloorWrist = true;
    rig._allowWideSeatedArm = true;
    rig._ibBlackoutProgress = 1.0;

    const startHip = c.saved('startHip', () => rig.s.hip.x.clone());
    const fromL = c.saved('fromL', () => rig.wristFor('L', P.L));
    const fromR = c.saved('fromR', () => rig.wristFor('R', P.R));

    const entryW = quintic(clamp(t / 0.28, 0, 1));
    const coilDip = t < 0.52 ? bell(t / 0.52) : 0;
    const surgeK = quintic(clamp((t - 0.50) / 0.84, 0, 1));
    rig._ibCameraCreep = mix(0.95, 1.42, surgeK);

    applyDeadpanAnomalyEyes(rig, P, 1.0, { highlightHide: 0.72, wide: 0.22 + 0.24 * surgeK });
    rig.unc.noBreath = true;

    // Lower body stays strictly behind desk rear edge (`z <= -0.025m < 0.03m` — ZERO desk AABB penetration!)
    const baseY = Math.max(startHip.y, 0.125 * entryW);
    P.hip.set(
      -0.01 * surgeK,
      mix(baseY, 0.175, surgeK) - 0.016 * coilDip,
      Math.min(-0.020, mix(Math.min(startHip.z, -0.03), -0.020, surgeK)),
    );
    rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0.10, -0.03, -0.05, 'YXZ'));
    rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0.10, 0.03, 0.05, 'YXZ'));
    rig.nb('leftLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(0.20, 0, 0, 'YXZ'));
    rig.nb('rightLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(0.20, 0, 0, 'YXZ'));

    P.lean.set(
      mix(0.52, 0.72, Math.max(entryW * 0.8, surgeK)) - 0.05 * coilDip,
      0.08 * surgeK,
      -0.04 * surgeK,
    );
    P.shL.y = 0.16;
    P.shR.y = 0.18 + 0.11 * surgeK;
    P.hl.body = t > 0.48 ? 0.046 : 0.068;

    const cam = c.look('camera');
    P.gaze.copy(cam);
    P.headFollow = 0.94;
    P.head.x += -0.08 * surgeK;

    // Left hand braces desk surface firmly to propel the lunge
    const braceL = fromL.clone().lerp(new V3(0.18, deskTop + 0.036, 0.52), entryW);
    P.L.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'L', braceL, { minChordRatio: 0.58, maxChordRatio: 0.92 }));
    P.L.eff = 'wrist';
    P.L.a1 = 'f'; P.L.d1.set(-0.12, -0.24, 0.96).normalize();
    P.L.a2 = 'p'; P.L.d2.set(-0.12, -0.95, -0.28).normalize();
    P.L.pole.set(0.42, -0.72, -0.54);
    P.L.grip = 'hook';
    P.L.hl = 0.05;

    // Right hand surges straight forward toward the creeping camera lens to snatch the pen!
    const startDemandR = fromR.clone().lerp(new V3(-0.05, 1.14, 0.60), entryW);
    const lensSnatchR = new V3(-0.015, 1.29, 0.74);
    P.R.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'R', startDemandR.lerp(lensSnatchR, surgeK), {
      minChordRatio: 0.58,
      maxChordRatio: 0.962,
    }));
    P.R.eff = 'wrist';
    P.R.a1 = 'f';
    P.R.d1.set(0.05, 0.14, 0.99).normalize().lerp(new V3(0.03, 0.28, 0.96).normalize(), surgeK).normalize();
    P.R.a2 = 'p';
    P.R.d2.set(0.10, 0.96, 0.22).normalize().lerp(new V3(0.10, -0.32, 0.94).normalize(), surgeK).normalize();
    P.R.pole.set(-0.42, -0.72, -0.54);
    P.R.grip = surgeK > 0.78 ? 'pinch' : (surgeK > 0.22 ? 'splay' : 'cup');
    P.R.hl = 0.044;

    if (t >= 1.85) {
      rig._ibHardBlackout = true;
      (c.env || c.perf?.env)?.setBlackout?.(true);
    }

    c.emit(0.54, 'motionCue', { phase: 'ib_lunge_surge' });
    c.emit(1.85, 'motionCue', { phase: 'ib_lunge_blackout', keepBlackout: Boolean(opts?.keepBlackout) });
  },
  end(c) {
    const keepBlk = Boolean(c.opts?.keepBlackout);
    c.P.hip.set(0, 0, 0);
    c.P.lean.set(0.12, 0, 0);
    c.rig.s.hip.snap(new V3(0, 0, 0));
    c.rig.s.lean.snap(new V3(0.12, 0, 0));
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env), { keepIbDarkness: keepBlk });
  },
};

export const BRANCH_AND_IB_SUITE_CLIPS = [
  tauntLonelyChuckle,
  smirkFreezeIrisLock,
  patronizingRetrievePen,
  qboxCasualBrushOff,
  qboxBoundaryLeanBite,
  vodDmInterceptErase,
  softCallOutRegular,
  tablemateEvasion3Tier,
  ibBlackoutCrawlDemandPen,
  ibCrawlLungeSnatchBlackout,
  ibSpotEscapeBraceFrameExit,
];
