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
  rig.hairAirK = 1;
  if (!keepIbDarkness) {
    rig.hairFront = 0;
  }
  if (!stayOffscreen) {
    rig._overrideStandingPosture = false;
    if (!keepCameraCreep) {
      rig._ibCrawlClipMode = false;
      rig._ibCameraCreep = null;
      rig._ibCameraDeltaZ = null;
      env?.resetChairAndDesk?.();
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
    rig._ibBlackoutCut = 0;
    rig._ibBlackoutProgress = 0;
    rig._ibCameraCreep = null;
    rig._ibCameraDeltaZ = null;
    rig._ibCrawlClipMode = false;
    rig._ibDynamicMotion = false;
    rig._ibHardBlackout = false;
    env?.setHorrorMode?.('normal', { lockCamera: false });
    env?.setBlackout?.(false);
    env?.setLampOmen?.('normal');
  }
}

// -----------------------------------------------------------------------------
// Page-side contract of the Ib set piece. A live-room host (Momo) draws the blackout, the dropped desk
// occluder, the frame overflow, the glass press and the bezel grip on the page from these events; the
// lab stage maps the blackout/dolly fields onto its own render flags (scene.js). One full state per phase.
// -----------------------------------------------------------------------------
const IB_PAGE_OFF = {
  on: true, blackoutFlash: false, fullBlackoutCut: false, dollyK: 0, mix: 1, occDrop: 1, sillReach: false,
  pageBlackout: false, glassPressed: false, frameOverflow: false, bezelGripped: false, offscreen: false,
};
function ibPagePhase(c, phase, fields = {}, extra = null) {
  const k = `_ibPage_${phase}`;
  if (c.inst.params[k]) return;
  c.inst.params[k] = true;
  c.perf.emit('ib_blackout_state', { ...IB_PAGE_OFF, ...fields, phase });
  if (extra) extra();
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
    c.emit(1.30, 'foley', { sfx: 'taunt_cold_chuckle_breath' });
    c.emit(1.54, 'foley', { sfx: 'pen_tap' });
    c.emit(2.10, 'foley', { sfx: 'pen_tap' });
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
    c.emit(1.36, 'foley', { sfx: 'pat' });
    c.emit(3.15, 'motionCue', { phase: 'pen_inserted', index: 0, patronizing: true });
    c.emit(3.15, 'foley', { sfx: 'pen_insert_cup' });
  },
  end(c) {
    const prop = c.rig._sharedPenHolderProp;
    if (prop) prop.resetUpright();
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env));
    c.perf.penInHand = true;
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
    c.emit(1.15, 'foley', { sfx: 'cloth_linen_rustle' });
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
    c.emit(0.22, 'foley', { sfx: 'paper_taut_snap_kick' });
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
    c.emit(1.05, 'foley', { sfx: 'dm_tape_snap_erase' });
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
//   Tier 2: Both forearms/hands cross-rest forward on desk (`z ≈ 0.30`), leaning close into camera
//   Tier 3: Right index finger reaches forward to `z ≈ 0.60, y = desk.top` and taps downward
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

    const crossL = new V3(0.055, deskTop + 0.030, Math.min(0.285, cfg.desk.front - 0.10));
    const crossR = new V3(-0.042, deskTop + 0.056, Math.min(0.313, cfg.desk.front - 0.08));
    const sendHoverR = new V3(-0.025, deskTop + 0.056, Math.min(0.475, cfg.desk.front - 0.03));

    let w1 = 0, w2 = 0, w3 = 0, tapPress = 0;
    if (singleTier === 1) {
      w1 = c.env4(0.0, 0.55, dur - 0.55, dur, quintic, quintic);
      c.emit(0.45, 'motionCue', { phase: 'tablemate_evasion_tier1', tier: 1 });
    } else if (singleTier === 2) {
      w2 = c.env4(0.0, 0.65, dur - 0.55, dur, quintic, quintic);
      c.emit(0.55, 'motionCue', { phase: 'tablemate_evasion_tier2', tier: 2 });
      c.emit(0.18, 'foley', { sfx: 'leak_near_mic_breath' });
    } else if (singleTier === 3) {
      w2 = c.env4(0.0, 0.45, dur - 0.45, dur, quintic, quintic);
      w3 = c.env4(0.35, 0.85, dur - 0.45, dur, quintic, quintic);
      tapPress = (t > 1.05 && t < 1.55) ? bell((t - 1.05) / 0.50) : 0;
      c.emit(1.25, 'motionCue', { phase: 'forced_composer_send', tier: 3 });
      c.emit(0.15, 'foley', { sfx: 'leak_near_mic_breath' });
      c.emit(1.25, 'foley', { sfx: 'finger_desk_tap' });
      c.emit(1.25, 'tablemate_forced_send', { tier: 3 });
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
    const brace = singleTier===1 ? 0 : c.env4(singleTier ? 0 : 1.22,
      singleTier ? 0.38 : 1.83, dur-0.32,dur,quintic,quintic);
    P.lean.x += 0.08 * w1 + 0.44 * w2 + 0.08 * w3;
    P.hip.z += 0.035 * w2;
    P.lean.z -= 0.045*w3;
    P.gaze.lerp(sendHoverR,0.6*w3*(1-tapPress));

    // Left forearm/hand rests forward across desk in Tier 2 & Tier 3
    P.L.pos.lerpVectors(fromL, crossL, brace);
    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    P.L.d1.copy(fromLD1).lerp(new V3(-0.78, -0.06, 0.62).normalize(), w2).normalize();
    P.L.a2 = 'p';
    P.L.d2.copy(fromLD2).lerp(new V3(0, -1, 0), w2).normalize();
    P.L.pole.set(0.42, -0.74, -0.52);
    P.L.grip = brace > 0.35 ? 'relaxed' : 'rest';
    P.L.hl = 0.06;

    // Right hand cross-rests in Tier 2, then extends index forward to tap `[发送]` in Tier 3!
    const rTier2 = fromR.clone().lerp(crossR, w2);
    rTier2.y += 0.035*Math.sin(Math.PI*w2);
    const sendTarget = sendHoverR.clone();
    sendTarget.y += 0.045*Math.sin(Math.PI*w3) - 0.012*tapPress;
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
// Shared Wave 6 Natural Biomechanics + 4-Stage Psychological Horror Definitions
// =============================================================================
function makeIbTableaux(rig, cfg, baseCam) {
  const deskTop = cfg.desk.top;
  const hipBaseY = rig.hipRest?.y ?? 0.9081;

  const evalGuardedTableau = (spec) => {
    const tmpP = {
      hip: spec.hip.clone(),
      lean: spec.lean.clone(),
      shL: spec.shL.clone(),
      shR: spec.shR.clone(),
    };
    const posL = guardCrawlWristTarget(rig, tmpP, cfg, 'L', spec.L.raw, spec.L.guard);
    const posR = guardCrawlWristTarget(rig, tmpP, cfg, 'R', spec.R.raw, spec.R.guard);
    return {
      ...spec,
      L: { ...spec.L, pos: posL },
      R: { ...spec.R, pos: posR },
    };
  };

  // Stage 1b Hold ("先手撑桌子站起来"): Narrower-than-shoulder palm brace (`x = ±0.15m`),
  // elbows tucked naturally back-in, stood up out of chair behind 3D desk (`world hip.y = 1.035m > desk.top`)!
  const T1 = evalGuardedTableau({
    chairZ: -0.16,
    camDeltaZ: 0.0,
    standingBehindDesk: false,
    hairFront: 0.24,
    hip: new V3(0.0, (deskTop + 0.036) - hipBaseY, -0.042),
    lean: new V3(0.46, 0.0, 0.0),
    shL: new THREE.Vector2(0.0, 0.07),
    shR: new THREE.Vector2(0.0, 0.07),
    head: new V3(-0.32, 0.0, 0.0),
    headFollow: 0.0,
    gaze: baseCam.clone(),
    eyeTarget: baseCam.clone(),
    legPitchU: 0.14,
    legPitchL: 0.15,
    L: {
      raw: new V3(0.15, deskTop + 0.025, 0.35),
      d1: new V3(-0.10, -0.06, 0.99).normalize(),
      d2: new V3(0, -1, 0),
      pole: new V3(0.24, -0.78, -0.58),
      grip: 'flat',
      fingers: null,
      guard: { minChordRatio: 0.58, maxChordRatio: 0.93, minDeskClear: 0.025 },
    },
    R: {
      raw: new V3(-0.15, deskTop + 0.025, 0.35),
      d1: new V3(0.10, -0.06, 0.99).normalize(),
      d2: new V3(0, -1, 0),
      pole: new V3(-0.24, -0.78, -0.58),
      grip: 'flat',
      fingers: null,
      guard: { minChordRatio: 0.58, maxChordRatio: 0.93, minDeskClear: 0.025 },
    },
  });

  // Stage 2 ("手伸出直播间窗口"): Left palm planted solidly on inner desktop bearing weight,
  // ONLY her right forearm & gently curved waiting hand reach forward across the window sill (`z >= 0.64m`)!
  const camT2 = new V3(baseCam.x, baseCam.y - 0.026, baseCam.z - 0.14);
  const T2 = evalGuardedTableau({
    chairZ: -0.16,
    camDeltaZ: -0.14,
    standingBehindDesk: false,
    hairFront: 0.44,
    hip: new V3(0.0, (deskTop + 0.056) - hipBaseY, -0.012),
    lean: new V3(0.76, -0.03, -0.02),
    shL: new THREE.Vector2(0.0, 0.10),
    shR: new THREE.Vector2(0.0, 0.15),
    head: new V3(-0.50, 0.02, 0.02),
    headFollow: 0.0,
    gaze: camT2.clone(),
    eyeTarget: camT2.clone(),
    legPitchU: 0.21,
    legPitchL: 0.17,
    L: {
      raw: new V3(0.18, deskTop + 0.026, 0.42),
      d1: new V3(-0.10, -0.06, 0.99).normalize(),
      d2: new V3(0, -1, 0),
      pole: new V3(0.32, -0.80, -0.50),
      grip: 'flat',
      fingers: null,
      guard: { minChordRatio: 0.58, maxChordRatio: 0.93, minDeskClear: 0.026 },
    },
    R: {
      raw: new V3(-0.04, deskTop + 0.11, 0.66),
      d1: new V3(0.06, -0.22, 0.97).normalize(),
      d2: new V3(0.16, -0.94, -0.29).normalize(),
      pole: new V3(-0.34, -0.78, -0.50),
      grip: 'cup',
      fingers: [0.22, 0.24, 0.30, 0.36, 0.42],
      guard: { minChordRatio: 0.58, maxChordRatio: 0.935, minDeskClear: 0.028 },
    },
  });

  // Stage 3 ("直接探出窗口，背后整个网页都变黑"): Upper body leans far forward out of window (`Δz = -0.28m`),
  // closed calm mouth + bloodshot `juon_blood_tears` stare, right waiting hand extended (`z = 0.76m`) toward pen!
  const camT3 = new V3(baseCam.x, baseCam.y - 0.042, baseCam.z - 0.28);
  const T3 = evalGuardedTableau({
    chairZ: -0.16,
    camDeltaZ: -0.28,
    standingBehindDesk: false,
    hairFront: 0.56,
    hip: new V3(0.0, (deskTop + 0.066) - hipBaseY, 0.012),
    lean: new V3(0.90, -0.03, -0.02),
    shL: new THREE.Vector2(0.0, 0.14),
    shR: new THREE.Vector2(0.0, 0.18),
    head: new V3(-0.64, 0.02, 0.06),
    headFollow: 0.0,
    gaze: camT3.clone(),
    eyeTarget: camT3.clone(),
    legPitchU: 0.25,
    legPitchL: 0.18,
    L: {
      raw: new V3(0.17, deskTop + 0.028, 0.64),
      d1: new V3(-0.08, -0.22, 0.97).normalize(),
      d2: new V3(-0.10, -0.95, -0.29).normalize(),
      pole: new V3(0.38, -0.76, -0.52),
      grip: 'hook',
      fingers: null,
      guard: { minChordRatio: 0.58, maxChordRatio: 0.94, minDeskClear: 0.026 },
    },
    R: {
      raw: new V3(-0.02, deskTop + 0.14, 0.76),
      d1: new V3(0.06, -0.22, 0.97).normalize(),
      d2: new V3(0.14, -0.95, -0.27).normalize(),
      pole: new V3(-0.38, -0.76, -0.52),
      grip: 'cup',
      fingers: [0.20, 0.24, 0.30, 0.36, 0.42],
      guard: { minChordRatio: 0.58, maxChordRatio: 0.95, minDeskClear: 0.030 },
    },
  });

  // Stage 4a ("表情恢复常态 + 自然垂肘手搭右边框"):
  // Standing behind/beside right frame (`x = +0.62m, z = -0.52m` clear of 3D L-desk), calm normal expression,
  // 3/4 profile facing right exit (`lean.y = +0.58 rad`), relaxed downward upper arm + ~70° bent elbow!
  const T4 = evalGuardedTableau({
    chairZ: -0.16,
    camDeltaZ: 0.0,
    standingBehindDesk: true,
    hairFront: 0.06,
    hip: new V3(0.62, 0.025, -0.52),
    lean: new V3(0.05, 0.58, -0.02),
    shL: new THREE.Vector2(0.0, 0.03),
    shR: new THREE.Vector2(0.0, 0.02),
    head: new V3(0.03, -0.18, 0.0),
    headFollow: 0.0,
    gaze: new V3(1.18, 1.38, 0.42),
    eyeTarget: new V3(1.18, 1.38, 0.42),
    legPitchU: 0.02,
    legPitchL: 0.04,
    L: {
      raw: new V3(0.77, deskTop + 0.16, -0.32),
      d1: new V3(0.24, 0.92, 0.30).normalize(),
      d2: new V3(-0.92, 0.22, 0.32).normalize(),
      pole: new V3(0.42, -0.78, -0.46),
      grip: 'flat',
      fingers: [0.22, 0.22, 0.28, 0.34, 0.40],
      guard: { minChordRatio: 0.64, maxChordRatio: 0.78, minDeskClear: 0.024 },
    },
    R: {
      raw: new V3(0.49, deskTop + 0.03, -0.45),
      d1: new V3(0.14, -0.86, 0.49).normalize(),
      d2: new V3(0.92, 0.14, 0.36).normalize(),
      pole: new V3(-0.40, -0.76, -0.50),
      grip: 'relaxed',
      fingers: null,
      guard: { minChordRatio: 0.62, maxChordRatio: 0.84, minDeskClear: 0.024 },
    },
  });

  // Stage 4c ("走出去后空室"): completely outside right frustum (`x = +1.60m, z = -0.54m`)
  const T5 = evalGuardedTableau({
    chairZ: -0.16,
    camDeltaZ: 0.0,
    standingBehindDesk: true,
    hairFront: 0.0,
    hip: new V3(1.60, 0.025, -0.54),
    lean: new V3(0.06, 0.78, 0.0),
    shL: new THREE.Vector2(0.0, 0.0),
    shR: new THREE.Vector2(0.0, 0.0),
    head: new V3(0.02, 0.0, 0.0),
    headFollow: 0.0,
    gaze: new V3(2.2, 1.35, -0.2),
    eyeTarget: new V3(2.2, 1.35, -0.2),
    legPitchU: 0.0,
    legPitchL: 0.0,
    L: {
      raw: new V3(1.74, deskTop + 0.03, -0.49),
      d1: new V3(0.12, -0.90, 0.42).normalize(),
      d2: new V3(-0.92, -0.12, 0.36).normalize(),
      pole: new V3(0.44, -0.74, -0.50),
      grip: 'relaxed',
      fingers: null,
      guard: { minChordRatio: 0.62, maxChordRatio: 0.86, minDeskClear: 0.024 },
    },
    R: {
      raw: new V3(1.46, deskTop + 0.03, -0.49),
      d1: new V3(0.12, -0.90, 0.42).normalize(),
      d2: new V3(0.92, -0.12, 0.36).normalize(),
      pole: new V3(-0.44, -0.74, -0.50),
      grip: 'relaxed',
      fingers: null,
      guard: { minChordRatio: 0.62, maxChordRatio: 0.86, minDeskClear: 0.024 },
    },
  });

  return { T1, T2, T3, T4, T5 };
}

function applyStaticIbTableau(rig, env, P, tab, { hl = 0.004, eyeOverride = null } = {}) {
  rig._ibDynamicMotion = false;
  P.still = 1.0;
  P.noise = 0.0;
  P.breath = 0.0;
  P.blink = false;
  P.fixate = 'lock';
  rig._nAmp = 0.0;
  rig.unc.noBreath = true;
  rig.hairAirK = 0.0;
  rig.hairFront = tab.hairFront;
  rig._overrideStandingPosture = Boolean(tab.standingBehindDesk);
  rig._ibCameraDeltaZ = tab.camDeltaZ;
  env?.setChairOffset?.(0, 0, tab.chairZ, 0);

  P.hip.copy(tab.hip);
  P.lean.copy(tab.lean);
  P.shL.copy(tab.shL);
  P.shR.copy(tab.shR);
  P.head.copy(tab.head);
  P.headFollow = tab.headFollow;
  P.gaze.copy(tab.gaze);
  rig.eyeOv = (eyeOverride || tab.eyeTarget).clone();

  rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(tab.legPitchU, -0.03, -0.05, 'YXZ'));
  rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(tab.legPitchU, 0.03, 0.05, 'YXZ'));
  rig.nb('leftLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(tab.legPitchL, 0, 0, 'YXZ'));
  rig.nb('rightLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(tab.legPitchL, 0, 0, 'YXZ'));

  for (const side of ['L', 'R']) {
    const src = tab[side];
    const dst = P[side];
    dst.pos.copy(src.pos);
    dst.eff = 'wrist';
    dst.a1 = 'f';
    dst.d1.copy(src.d1);
    dst.a2 = 'p';
    dst.d2.copy(src.d2);
    dst.pole.copy(src.pole);
    dst.grip = src.grip;
    dst.grip2 = null;
    dst.gmix = 0;
    dst.fingers = src.fingers ? src.fingers.slice() : null;
    dst.hl = hl;
  }

  P.hl.body = hl;
  P.hl.head = Math.max(hl, 0.024);
  P.hl.gazeHead = Math.max(hl, 0.024);
  P.hl.hand = hl;
  P.hl.sh = hl;
  P.hl.pole = hl;
  P.hl.finger = Math.max(0.005, hl);
}

function applyDarkBlackoutTransition(rig, env, cfg, P, tabA, tabB, tInCut, cutDur, {
  settleSec = 0.10,
  routeBehindDesk = false,
  isVisibleDynamic = false,
  walkCycle = false,
} = {}) {
  rig._ibDynamicMotion = Boolean(isVisibleDynamic);
  const moveDur = Math.max(0.12, cutDur - settleSec);
  if (tInCut >= moveDur) {
    const su = clamp((tInCut - moveDur) / Math.max(0.02, settleSec), 0, 1);
    const settleHl = mix(isVisibleDynamic ? 0.026 : 0.014, 0.0025, ease.io(su));
    applyStaticIbTableau(rig, env, P, tabB, { hl: settleHl });
    rig._ibDynamicMotion = Boolean(isVisibleDynamic);
    return;
  }
  const u = clamp(tInCut / moveDur, 0, 1);
  const k = ease.io(u);
  const hl = isVisibleDynamic ? 0.028 : 0.014;

  P.still = 1.0;
  P.noise = 0.0;
  P.breath = 0.0;
  P.blink = false;
  P.fixate = 'lock';
  rig._nAmp = 0.0;
  rig.unc.noBreath = true;
  rig.hairAirK = isVisibleDynamic ? 0.18 : 0.25;
  rig.hairFront = mix(tabA.hairFront, tabB.hairFront, k);
  rig._overrideStandingPosture = Boolean(tabA.standingBehindDesk || tabB.standingBehindDesk);
  rig._ibCameraDeltaZ = mix(tabA.camDeltaZ, tabB.camDeltaZ, k);
  env?.setChairOffset?.(0, 0, mix(tabA.chairZ, tabB.chairZ, k), 0);

  const bobY = walkCycle ? -0.016 * Math.sin(u * Math.PI * 4) : 0;
  const comDip = (isVisibleDynamic && !walkCycle) ? Math.sin(u * Math.PI) * 0.10 : 0;

  if (routeBehindDesk) {
    const kz = quintic(Math.min(1, u * 1.45));
    P.hip.set(
      mix(tabA.hip.x, tabB.hip.x, k),
      mix(tabA.hip.y, tabB.hip.y, k) + bobY,
      mix(tabA.hip.z, tabB.hip.z, kz),
    );
  } else {
    P.hip.lerpVectors(tabA.hip, tabB.hip, k);
    P.hip.y += bobY;
  }
  P.lean.lerpVectors(tabA.lean, tabB.lean, k);
  P.lean.x += comDip;
  P.shL.lerpVectors(tabA.shL, tabB.shL, k);
  P.shR.lerpVectors(tabA.shR, tabB.shR, k);
  P.head.lerpVectors(tabA.head, tabB.head, k);
  P.headFollow = mix(tabA.headFollow, tabB.headFollow, k);
  P.gaze.lerpVectors(tabA.gaze, tabB.gaze, k);
  rig.eyeOv = tabA.eyeTarget.clone().lerp(tabB.eyeTarget, k);

  const strideWave = walkCycle ? 0.24 * Math.sin(u * Math.PI * 2) : 0;
  const lpu = mix(tabA.legPitchU, tabB.legPitchU, k);
  const lpl = mix(tabA.legPitchL, tabB.legPitchL, k);
  rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(lpu + strideWave, -0.03, -0.05, 'YXZ'));
  rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(lpu - strideWave, 0.03, 0.05, 'YXZ'));
  rig.nb('leftLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(lpl + Math.max(0, -strideWave * 0.7), 0, 0, 'YXZ'));
  rig.nb('rightLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(lpl + Math.max(0, strideWave * 0.7), 0, 0, 'YXZ'));

  for (const side of ['L', 'R']) {
    const a = tabA[side];
    const b = tabB[side];
    const dst = P[side];
    // In Stage 1 stand-up, hands plant onto desk early (`kPlant = ease.io(min(1, u * 1.55))`) before pelvis finishes extending!
    const kHand = (isVisibleDynamic && !walkCycle)
      ? ease.io(clamp(u * 1.55, 0, 1))
      : walkCycle
        ? ease.io(clamp((u - 0.06) / 0.88, 0, 1))
        : k;
    const rawInterp = a.pos.clone().lerp(b.pos, kHand);
    if (routeBehindDesk) {
      rawInterp.y += 0.08 * Math.sin(Math.PI * kHand);
    } else if (!walkCycle) {
      rawInterp.y += 0.022 * Math.sin(Math.PI * kHand);
    }
    dst.pos.copy(guardCrawlWristTarget(rig, P, cfg, side, rawInterp, {
      minChordRatio: Math.min(a.guard?.minChordRatio ?? 0.58, b.guard?.minChordRatio ?? 0.58),
      maxChordRatio: Math.max(a.guard?.maxChordRatio ?? 0.94, b.guard?.maxChordRatio ?? 0.94),
      minDeskClear: 0.025,
    }));
    dst.eff = 'wrist';
    const qA = rig._handFrameQuat(side, { a1: 'f', d1: a.d1, a2: 'p', d2: a.d2 }, new THREE.Quaternion());
    const qB = rig._handFrameQuat(side, { a1: 'f', d1: b.d1, a2: 'p', d2: b.d2 }, new THREE.Quaternion());
    const qM = qA.slerp(qB, kHand);
    const sgn = side === 'L' ? 1 : -1;
    dst.a1 = 'f';
    dst.d1.set(sgn, 0, 0).applyQuaternion(qM).normalize();
    dst.a2 = 'p';
    dst.d2.set(0, -1, 0).applyQuaternion(qM).normalize();
    dst.pole.copy(a.pole).lerp(b.pole, kHand).normalize();
    dst.grip = kHand > 0.55 ? b.grip : a.grip;
    dst.grip2 = null;
    dst.gmix = 0;
    dst.fingers = kHand > 0.65 && b.fingers ? b.fingers.slice() : null;
    dst.hl = hl;
  }

  P.hl.body = hl;
  P.hl.head = hl;
  P.hl.gazeHead = hl;
  P.hl.hand = hl;
  P.hl.sh = hl;
  P.hl.pole = hl;
  P.hl.finger = hl;
}

// =============================================================================
// D09: `ib_blackout_crawl_demand_pen` (Wave 7 Tightened Escalating Pacing, `3.85s`)
//   - 0.00–0.08s: Lamp blowout flash (`_ibBlackoutCut = 1`)
//   - 0.08–0.98s: Continuous 60Hz natural weight-forward desk-brace stand-up ("先手撑桌子站起来")
//   - 0.98–1.50s: Taut Motionless Standing Desk-Brace Stare (`T1`)
//   - 1.50–1.76s: Flicker Blackout Cut 2 -> Single-Hand Sill Reach (`T2`, "手伸出直播间窗口")
//   - 1.76–2.62s: Single-Hand Sill Reach + subtle upward finger-curl micro-beckon (`T2`)
//   - 2.62–2.92s: Power-Death Blackout Cut 3 -> Full-Window Breakout (`T3`, "直接探出窗口，背后整个网页都变黑")
//   - 2.92–3.85s: Window Breakout Hold (`T3`, closed mouth + 3D open-socket `juon_blood_tears` real-eye stare)
// =============================================================================
export const ibBlackoutCrawlDemandPen = {
  name: 'ib_blackout_crawl_demand_pen',
  zh: '台灯断电自然重心前移手撑桌子站起冷盯 → 快切单手伸出窗口微勾手指讨笔 → 超时全网页熄灭半身探窗3D充血针尖写实人眼逼视',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 4.20,
  init(c) {
    const env = c.env || c.perf?.env;
    clearBranchAndIbState(c.rig, env, { keepIbDarkness: true });
    c.rig._ibCrawlClipMode = true;
    c.rig._allowFloorWrist = true;
    c.rig._allowWideSeatedArm = true;
    c.rig._ibBlackoutProgress = 1.0;
    c.rig._ibBlackoutCut = 1.0;
    c.rig._ibDynamicMotion = false;
    c.rig._ibCameraDeltaZ = 0.0;
    if (c.perf) { c.perf.softUntil = 0; c.perf.penInHand = false; }
    c.P.penHeld = 0;
    const phProp = ensurePenHolderProp(c.rig, c.cfg);
    if (phProp?.group) phProp.group.visible = false;
    env?.setLampOmen?.('ib_crawl_rim');
    env?.setHorrorMode?.('subtle_mismatch', { intensity: 0.92, lockCamera: false });
  },
  run(c) {
    const { P, rig, cfg, t } = c;
    const env = c.env || c.perf?.env;
    if (c.perf) c.perf.softUntil = 0;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    rig._ibCrawlClipMode = true;
    rig._allowFloorWrist = true;
    rig._allowWideSeatedArm = true;
    rig._ibBlackoutProgress = 1.0;

    applyDeadpanAnomalyEyes(rig, P, 1.0, { highlightHide: 0.85, wide: 0.08 });

    const baseCam = c.saved('baseCam', () => new V3(...(cfg.camera?.pos || [0, 1.52, 1.55])));
    const tabs = c.saved('tabs', () => makeIbTableaux(rig, cfg, baseCam));
    const T0 = c.saved('T0', () => ({
      chairZ: 0.0,
      camDeltaZ: 0.0,
      standingBehindDesk: false,
      hairFront: 0.0,
      hip: rig.s.hip.x.clone(),
      lean: rig.s.lean.x.clone(),
      shL: new THREE.Vector2(rig.s.shL.x.x, rig.s.shL.x.y),
      shR: new THREE.Vector2(rig.s.shR.x.x, rig.s.shR.x.y),
      head: new V3(0, 0, 0),
      headFollow: 0.72,
      gaze: baseCam.clone(),
      eyeTarget: baseCam.clone(),
      legPitchU: 0.0,
      legPitchL: 0.0,
      L: {
        pos: rig.wristFor('L', P.L),
        d1: P.L.d1.clone(),
        d2: P.L.d2.clone(),
        pole: P.L.pole.clone(),
        grip: P.L.grip || 'relaxed',
        fingers: null,
        guard: { minChordRatio: 0.56, maxChordRatio: 0.94 },
      },
      R: {
        pos: rig.wristFor('R', P.R),
        d1: P.R.d1.clone(),
        d2: P.R.d2.clone(),
        pole: P.R.pole.clone(),
        grip: P.R.grip || 'relaxed',
        fingers: null,
        guard: { minChordRatio: 0.56, maxChordRatio: 0.94 },
      },
    }));

    const wantHM = t < 2.82 ? 'subtle_mismatch' : 'juon_blood_tears';
    if (c.inst.params._hm !== wantHM) {
      c.inst.params._hm = wantHM;
      env?.setHorrorMode?.(wantHM, { intensity: 0.96, lockCamera: false });
    }

    if (t < 0.09) {
      rig._ibBlackoutCut = 1.0;
      rig._ibDynamicMotion = true;
      applyDarkBlackoutTransition(rig, env, cfg, P, T0, tabs.T1, t, 1.04, { settleSec: 0.09, isVisibleDynamic: true });
    } else if (t < 1.04) {
      rig._ibBlackoutCut = 0.0;
      applyDarkBlackoutTransition(rig, env, cfg, P, T0, tabs.T1, t, 1.04, { settleSec: 0.09, isVisibleDynamic: true });
    } else if (t < 1.56) {
      rig._ibBlackoutCut = 0.0;
      applyStaticIbTableau(rig, env, P, tabs.T1, { hl: 0.003 });
    } else if (t < 1.94) {
      rig._ibBlackoutCut = 1.0;
      applyDarkBlackoutTransition(rig, env, cfg, P, tabs.T1, tabs.T2, t - 1.56, 0.38, { settleSec: 0.09 });
    } else if (t < 2.82) {
      rig._ibBlackoutCut = 0.0;
      applyStaticIbTableau(rig, env, P, tabs.T2, { hl: 0.0025 });
      const beckonK = ease.io(clamp((t - 2.02) / 0.54, 0, 1));
      if (beckonK > 0.001) {
        P.R.fingers = [0.08 * beckonK, 0.22 * beckonK, 0.24 * beckonK, 0.22 * beckonK, 0.18 * beckonK];
      }
    } else if (t < 3.30) {
      rig._ibBlackoutCut = 1.0;
      applyDarkBlackoutTransition(rig, env, cfg, P, tabs.T2, tabs.T3, t - 2.82, 0.48, { settleSec: 0.10 });
    } else {
      rig._ibBlackoutCut = 0.0;
      applyStaticIbTableau(rig, env, P, tabs.T3, { hl: 0.003 });
    }

    // page contract (see ibPagePhase)
    if (t < 0.09) {
      ibPagePhase(c, 'blackout_1', { blackoutFlash: true, occDrop: 0 }, () => {
        c.perf.emit('ib_crawl_mode', { on: true, phase: 'crawl_start' });
        c.perf.emit('foley', { sfx: 'lamp_tungsten_sizzle' });
      });
    } else if (t < 1.04) {
      const occDrop = ease.io(clamp((t - 0.09) / 0.95, 0, 1));
      c.perf.emit('ib_occ_drop', { k: occDrop });
      ibPagePhase(c, 'rising_stand_brace', { occDrop });
      if (t >= 0.40 && !c.inst.params._chairScraped) {
        c.inst.params._chairScraped = true;
        c.perf.emit('chair', { kind: 'stand' });
        c.perf.emit('foley', { sfx: 'cloth_linen_rustle' });
      }
    } else if (t < 1.56) {
      ibPagePhase(c, 'tableau_1_stand_brace');
    } else if (t < 1.94) {
      ibPagePhase(c, 'blackout_2', { blackoutFlash: true, dollyK: 0.38, sillReach: true, frameOverflow: true }, () => {
        c.perf.emit('foley', { sfx: 'ib_frame_grip_creak', opts: { gain: -2 } });
        c.perf.emit('foley', { sfx: 'cloth_linen_rustle' });
      });
    } else if (t < 2.82) {
      ibPagePhase(c, 'tableau_2_sill_reach', { dollyK: 0.38, sillReach: true, frameOverflow: true },
        () => c.perf.emit('ib_frame_overflow', { on: true }));
    } else if (t < 3.30) {
      ibPagePhase(c, 'blackout_3', { blackoutFlash: true, dollyK: 0.90, pageBlackout: true, glassPressed: true, frameOverflow: true },
        () => c.perf.emit('foley', { sfx: 'ib_glass_palm_press' }));
    } else {
      ibPagePhase(c, 'crawl_demand', { dollyK: 0.90, pageBlackout: true, glassPressed: true, frameOverflow: true },
        () => c.perf.emit('ib_glass_press', { on: true, slide: false }));
    }

    c.emit(0.02, 'motionCue', { phase: 'ib_blackout_start', blackoutCut: 1, rimLight: true });
    c.emit(1.06, 'motionCue', { phase: 'ib_desk_brace', tableau: 1 });
    c.emit(1.57, 'motionCue', { phase: 'ib_blackout_cut_2', blackoutCut: 2 });
    c.emit(1.96, 'motionCue', { phase: 'ib_glass_press', tableau: 2, sfx: 'ib_glass_palm_press' });
    c.emit(2.83, 'motionCue', { phase: 'ib_blackout_cut_3', blackoutCut: 3 });
    c.emit(3.32, 'motionCue', { phase: 'ib_demand_pen_hold', tableau: 3 });
  },
  end(c) {
    c.P.R.fingers = null;
    c.rig._ibBlackoutCut = 0;
    c.rig._ibDynamicMotion = false;
    c.perf.emit('ib_blackout_state', { blackoutFlash: false });
    // opts.holdEnd: she stays in the demand tableau (T3) after the clip until the host releases her
    // (installIbHoldHooks replays perf._ibHoldPose every frame while perf.ibHold === 'crawl_demand')
    const hold = Boolean(c.opts?.holdEnd) && c.completed !== false;
    const keepDark = hold || Boolean(c.opts?.keepIbDarkness || c.opts?.holdBlackoutOnEnd || c.opts?.chainToD10);
    clearBranchAndIbState(c.rig, (c.env || c.perf?.env), { keepIbDarkness: keepDark, keepCameraCreep: keepDark, stayOffscreen: hold });
    if (hold) {
      const tabs = c.inst.params.tabs;
      const rig = c.rig, env = c.env || c.perf?.env;
      c.perf.ibHold = 'crawl_demand';
      c.perf._ibHoldPose = tabs ? (P) => {
        rig._ibCrawlClipMode = true; rig._allowFloorWrist = true; rig._allowWideSeatedArm = true;
        applyDeadpanAnomalyEyes(rig, P, 1.0, { highlightHide: 0.85, wide: 0.08 });
        applyStaticIbTableau(rig, env, P, tabs.T3, { hl: 0.003 });
      } : null;
    }
  },
};

// =============================================================================
// D10: `ib_spot_escape_brace_frame_exit` (Wave 7 Over-the-Shoulder Glance + Sequential Finger Peel, `dur = 2.85s`)
//   - 0.00–0.20s: Frozen in `T3` — ONLY her eyeballs snap purely horizontally right (`+X`, `dy = 0`)!
//   - 0.20–0.56s: Crisp Blackout Cut A (`_ibBlackoutCut = 1`) — restores calm normal face (`表情恢复`), routes behind desk to right border!
//   - 0.56–1.28s: Arrival settle + Over-the-Shoulder Backward Glance straight at player (`先回头看一下玩家`)!
//   - 1.28–2.36s: Head turns back toward right exit, palm pushes off border, sequential finger release & 2.5-step walk-out (`x: 0.62 -> 1.60m`)!
//   - 2.36–2.85s: Empty Dark Study Room (`T5`)
// =============================================================================
export const ibSpotEscapeBraceFrameExit = {
  name: 'ib_spot_escape_brace_frame_exit',
  zh: '发救命后瞳孔水平急瞥右侧公屏 → 干脆黑切恢复常态扶右框 → 越过右肩回眸看玩家一眼 → 转回推框逐指松开自然走出直播间',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 3.05,
  init(c) {
    const env = c.env || c.perf?.env;
    clearBranchAndIbState(c.rig, env, { keepIbDarkness: true, keepCameraCreep: true });
    c.rig._ibCrawlClipMode = true;
    c.rig._allowFloorWrist = true;
    c.rig._allowWideSeatedArm = true;
    c.rig._ibBlackoutProgress = 1.0;
    c.rig._ibBlackoutCut = 0.0;
    c.rig._ibDynamicMotion = false;
    if (c.perf) { c.perf.softUntil = 0; c.perf.penInHand = false; }
    c.P.penHeld = 0;
    const phProp = ensurePenHolderProp(c.rig, c.cfg);
    if (phProp?.group) phProp.group.visible = false;
    env?.setLampOmen?.('ib_crawl_rim');
    env?.setHorrorMode?.('juon_blood_tears', { intensity: 0.96, lockCamera: false });

    const baseCam = new V3(...(c.cfg.camera?.pos || [0, 1.52, 1.55]));
    const tabs = makeIbTableaux(c.rig, c.cfg, baseCam);
    c.inst.params.baseCam = baseCam;
    c.inst.params.tabs = tabs;
    applyStaticIbTableau(c.rig, env, c.P, tabs.T3, { hl: 0.001 });
    c.rig.snapAll(c.P);
    for (let k = 0; k < 6; k++) c.rig.update(c.P, 1 / 60);
  },
  run(c) {
    const { P, rig, cfg, t, opts } = c;
    const env = c.env || c.perf?.env;
    if (c.perf) c.perf.softUntil = 0;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    rig._ibCrawlClipMode = true;
    rig._allowFloorWrist = true;
    rig._allowWideSeatedArm = true;
    rig._ibBlackoutProgress = 1.0;

    const wantD10HM = t < 0.20 ? 'juon_blood_tears' : 'normal';
    if (c.inst.params._hm !== wantD10HM) {
      c.inst.params._hm = wantD10HM;
      env?.setHorrorMode?.(wantD10HM, { intensity: 0.96, lockCamera: false });
    }
    if (t < 0.20) {
      applyDeadpanAnomalyEyes(rig, P, 1.0, { highlightHide: 0.85, wide: 0.10 });
    } else {
      applyDeadpanAnomalyEyes(rig, P, 0.0, { highlightHide: 0.0, wide: 0.0 });
    }

    const baseCam = c.saved('baseCam', () => new V3(...(cfg.camera?.pos || [0, 1.52, 1.55])));
    const tabs = c.saved('tabs', () => makeIbTableaux(rig, cfg, baseCam));
    const viewerListRight = new V3(0.46, tabs.T3.eyeTarget.y, 0.94);

    if (t < 0.20) {
      // 0.00 - 0.20s: Frozen in T3 — ONLY eyeballs snap purely horizontally right (+X)!
      rig._ibBlackoutCut = 0.0;
      const eyeSnapK = ease.out(clamp((t - 0.02) / 0.065, 0, 1));
      const eyeTarget = tabs.T3.eyeTarget.clone().lerp(viewerListRight, eyeSnapK);
      applyStaticIbTableau(rig, env, P, tabs.T3, { hl: 0.0025, eyeOverride: eyeTarget });
    } else if (t < 0.74) {
      // 0.20 - 0.74s: Blackout Cut A — restores normal face & smoothly routes behind desk to right border (maxAngJump <= 0.15 rad)!
      rig._ibBlackoutCut = 1.0;
      applyDarkBlackoutTransition(rig, env, cfg, P, tabs.T3, tabs.T4, t - 0.20, 0.54, {
        settleSec: 0.10,
        routeBehindDesk: true,
      });
    } else if (t < 1.50) {
      // 0.74 - 1.50s: Arrival settle + Over-the-Shoulder Backward Glance at Player (`先回头看一下玩家`)!
      rig._ibBlackoutCut = 0.0;
      applyStaticIbTableau(rig, env, P, tabs.T4, { hl: 0.0025 });
      rig._ibDynamicMotion = true;
      const turnIn = ease.io(clamp((t - 0.80) / 0.25, 0, 1));
      const turnOut = 1 - ease.io(clamp((t - 1.32) / 0.18, 0, 1));
      const lookK = turnIn * turnOut;
      P.still = 0.78;
      P.breath = 0.14;
      rig.unc.noBreath = false;
      P.gaze.copy(tabs.T4.gaze).lerp(baseCam, lookK);
      P.head.set(mix(0.03, 0.04, lookK), mix(-0.18, -0.52, lookK), -0.03 * lookK);
      P.headFollow = mix(0.0, 0.82, lookK);
      rig.eyeOv = tabs.T4.eyeTarget.clone().lerp(baseCam, lookK);
      P.hl.head = 0.032;
      P.hl.gazeHead = 0.028;
    } else if (t < 2.58) {
      // 1.50 - 2.58s: Turn back toward right exit, sequential finger release & 2.5-step physical walk-out!
      rig._ibBlackoutCut = 0.0;
      applyDarkBlackoutTransition(rig, env, cfg, P, tabs.T4, tabs.T5, t - 1.50, 1.08, {
        settleSec: 0.10,
        routeBehindDesk: false,
        isVisibleDynamic: true,
        walkCycle: true,
      });
    } else {
      // 2.58 - 3.05s: Empty Dark Study Room (`T5`)
      rig._ibBlackoutCut = 0.0;
      applyStaticIbTableau(rig, env, P, tabs.T5, { hl: 0.0025 });
    }

    // page contract (see ibPagePhase); the bezel anchor is her bracing right palm, projected by the host
    const ibStay = { dollyK: 0.90, pageBlackout: true, glassPressed: true, frameOverflow: true };
    const gripAnchor = () => c.inst.params._gripAnchor ||= rig.effectorWorld('R', 'palm', new V3());
    if (t < 0.20) {
      ibPagePhase(c, 'escape_spotted', ibStay, () => c.perf.emit('ib_crawl_mode', { on: true, phase: 'escape_spotted' }));
    } else if (t < 0.74) {
      ibPagePhase(c, 'blackout_cut_a', { blackoutFlash: true, fullBlackoutCut: true, pageBlackout: true, gripSide: 'right' },
        () => c.perf.emit('foley', { sfx: 'cloth_linen_rustle' }));
    } else if (t < 1.50) {
      ibPagePhase(c, 'looking_back_player', { bezelGripped: true, gripSide: 'right', anchor: gripAnchor().clone() }, () => {
        c.perf.emit('foley', { sfx: 'ib_frame_grip_creak', opts: { gain: -4 } });
        c.perf.emit('ib_bezel_grip', { on: true, side: 'right', anchor: gripAnchor().clone() });
      });
    } else if (t < 2.58) {
      ibPagePhase(c, 'walking_out', {}, () => {
        c.perf.emit('ib_bezel_grip', { on: false, side: 'right' });
        c.perf.emit('foley', { sfx: 'ib_walkout_pan_steps' });
      });
    } else {
      ibPagePhase(c, 'offscreen_aftermath', { offscreen: true });
    }

    c.emit(0.04, 'motionCue', { phase: 'ib_spot_escape', lookSide: 'screen_right' });
    c.emit(0.22, 'motionCue', { phase: 'ib_blackout_cut_frame', blackoutCut: 1 });
    c.emit(0.76, 'motionCue', { phase: 'ib_brace_frame', frameSide: 'right', sfx: 'ib_frame_grip_creak' });
    c.emit(1.06, 'motionCue', { phase: 'ib_look_back_player', gaze: 'camera' });
    c.emit(1.52, 'motionCue', { phase: 'ib_walk_out_edge', blackoutCut: 2, sfx: 'ib_walkout_pan_steps' });
    c.emit(2.60, 'motionCue', { phase: 'ib_screen_empty', stayOffscreen: Boolean(opts?.stayOffscreen) });
  },
  end(c) {
    c.P.R.fingers = null;
    c.rig._ibBlackoutCut = 0;
    c.rig._ibDynamicMotion = false;
    const stay = c.opts?.stayOffscreen !== false;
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
    c.perf.emit('ib_bezel_grip', { on: false });
    c.perf.emit('ib_blackout_state', { blackoutFlash: false, fullBlackoutCut: false, sillReach: false, pageBlackout: false });
    c.perf.ibHold = null; c.perf._ibHoldPose = null;
    // stayOffscreen: she has left the room; the host keeps her out until it releases her
    if (stay && c.completed !== false) {
      c.perf.ibHold = 'offscreen';
      if (c.rig?.vrm?.scene) c.rig.vrm.scene.visible = false;
      c.perf.emit('ib_walkout_complete', { stayOffscreen: true });
    }
  },
};

// =============================================================================
// D09b: `ib_crawl_lunge_snatch_blackout`
// Seamless continuation when 0 regulars escape and player refuses to hand over the pen:
// standing/sprawled over desk from Tableau 3 (`world hip.y > desk.top`, ZERO desk penetration!),
// she lunges her snatching right hand straight into the close-up lens before cutting pitch-black!
// =============================================================================
export const ibCrawlLungeSnatchBlackout = {
  name: 'ib_crawl_lunge_snatch_blackout',
  zh: '《Ib》黑屏索笔超时：无人掩护且拒不交笔，从桌面俯趴定格猛然扑向镜头抓走旧笔切入死黑',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 2.6,
  init(c) {
    const env = c.env || c.perf?.env;
    clearBranchAndIbState(c.rig, env, { keepIbDarkness: true, keepCameraCreep: true });
    c.rig._ibCrawlClipMode = true;
    c.rig._allowFloorWrist = true;
    c.rig._ibBlackoutProgress = 1.0;
    c.rig._ibBlackoutCut = 0.0;
    c.rig._ibCameraDeltaZ = -0.28;
    env?.setLampOmen?.('ib_crawl_rim');
  },
  run(c) {
    const { P, rig, cfg, t, opts } = c;
    const deskTop = cfg.desk.top;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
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
    rig._ibCameraDeltaZ = mix(-0.28, -0.34, surgeK);

    applyDeadpanAnomalyEyes(rig, P, 1.0, { highlightHide: 0.72, wide: 0.22 + 0.24 * surgeK });
    rig.unc.noBreath = true;

    const targetHipY = (deskTop + 0.075) - hipBaseY;
    const baseY = Math.max(startHip.y, targetHipY * entryW);
    P.hip.set(
      -0.01 * surgeK,
      mix(baseY, targetHipY + 0.015, surgeK) - 0.012 * coilDip,
      clamp(mix(startHip.z, 0.012, surgeK), -0.04, 0.016),
    );
    rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0.24, -0.03, -0.05, 'YXZ'));
    rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0.24, 0.03, 0.05, 'YXZ'));
    rig.nb('leftLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(0.20, 0, 0, 'YXZ'));
    rig.nb('rightLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(0.20, 0, 0, 'YXZ'));

    P.lean.set(
      mix(0.60, 0.88, Math.max(entryW * 0.85, surgeK)) - 0.04 * coilDip,
      0.06 * surgeK,
      -0.03 * surgeK,
    );
    P.shL.y = 0.16;
    P.shR.y = 0.18 + 0.11 * surgeK;
    P.hl.body = t > 0.48 ? 0.046 : 0.068;

    const cam = c.look('camera');
    P.gaze.copy(cam);
    P.headFollow = 0.92;
    P.head.x += -0.08 * surgeK;

    const braceL = fromL.clone().lerp(new V3(0.17, deskTop + 0.034, 0.56), entryW);
    P.L.pos.copy(guardCrawlWristTarget(rig, P, cfg, 'L', braceL, { minChordRatio: 0.58, maxChordRatio: 0.92 }));
    P.L.eff = 'wrist';
    P.L.a1 = 'f'; P.L.d1.set(-0.12, -0.24, 0.96).normalize();
    P.L.a2 = 'p'; P.L.d2.set(-0.12, -0.95, -0.28).normalize();
    P.L.pole.set(0.42, -0.72, -0.54);
    P.L.grip = 'hook';
    P.L.hl = 0.05;

    const startDemandR = fromR.clone().lerp(new V3(-0.04, deskTop + 0.12, 0.66), entryW);
    const lensSnatchR = new V3(-0.015, deskTop + 0.27, 0.75);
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
      rig._ibBlackoutCut = 1.0;
      (c.env || c.perf?.env)?.setBlackout?.(true);
    }

    c.emit(0.54, 'motionCue', { phase: 'ib_lunge_surge' });
    c.emit(1.85, 'motionCue', { phase: 'ib_lunge_blackout', keepBlackout: Boolean(opts?.keepBlackout) });
  },
  end(c) {
    const keepBlk = Boolean(c.opts?.keepBlackout);
    if (!keepBlk) c.rig._ibBlackoutCut = 0;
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
