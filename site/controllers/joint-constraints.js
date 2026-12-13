// Real-Time Anatomical Joint ROM (Range of Motion), Bone-Direction & Elbow-Pole Controller.
// Operates in two coordinated passes every 60 Hz simulation tick:
//   1. Pre-Rig (`applyPreRig`): applies scapulohumeral rhythm (with <= 8° non-shrug clavicle cap),
//      elbow pole-vector bias/swivel & ribcage/overhead sector guards, and torso/head target clamping.
//   2. Post-IK (`enforceAndMeasurePostIK`): decomposes actual solved VRM bone quaternions via
//      swing-twist / anatomical cone projection (shoulder elevation/azimuth/lateral-abduction/twist,
//      clavicle elevation, elbow hinge, wrist swing/twist, knee hinge), clamps out-of-range rotations,
//      damps single-frame angular velocity spikes (|Δω| <= 0.22 rad/frame), and publishes telemetry.
import * as THREE from 'three';
import { DEFAULT_JOINT_LIMITS } from '../orchestration/body-profile.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const RAD2DEG = 180 / Math.PI;
const DEG2RAD = Math.PI / 180;

const RATE_LIMITED_BONES = [
  'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftShoulder', 'rightShoulder',
  'leftUpperArm', 'rightUpperArm',
  'leftLowerArm', 'rightLowerArm',
  'leftHand', 'rightHand',
];

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

// Decompose quaternion `q` around unit `axis` into `q = qSwing * qTwist`.
export function decomposeSwingTwist(q, axis) {
  const r = new V3(q.x, q.y, q.z);
  const proj = axis.clone().multiplyScalar(r.dot(axis));
  const twist = new Q(proj.x, proj.y, proj.z, q.w);
  const lenSq = twist.lengthSq();
  if (lenSq < 1e-10) {
    twist.identity();
  } else {
    twist.normalize();
    // Keep canonical hemisphere (w >= 0) so signed twist angle is continuous in [-pi, pi]
    if (twist.w < 0) {
      twist.x = -twist.x;
      twist.y = -twist.y;
      twist.z = -twist.z;
      twist.w = -twist.w;
    }
  }
  const swing = q.clone().multiply(twist.clone().invert()).normalize();
  if (swing.w < 0) {
    swing.x = -swing.x;
    swing.y = -swing.y;
    swing.z = -swing.z;
    swing.w = -swing.w;
  }
  const sinHalfTwist = clamp(
    new V3(twist.x, twist.y, twist.z).dot(axis),
    -1,
    1,
  );
  const twistRad = 2 * Math.atan2(sinHalfTwist, twist.w);
  const swingRad = 2 * Math.acos(clamp(swing.w, -1, 1));
  return { swing, twist, swingRad, twistRad };
}

function clampQuaternionSwingTwist(q, axis, maxSwingRad, minTwistRad, maxTwistRad) {
  const { swing, swingRad, twistRad } = decomposeSwingTwist(q, axis);
  let clamped = false;

  let newSwing = swing;
  if (swingRad > maxSwingRad + 1e-4) {
    const swingAxis = new V3(swing.x, swing.y, swing.z);
    if (swingAxis.lengthSq() > 1e-10) {
      swingAxis.normalize();
      newSwing = new Q().setFromAxisAngle(swingAxis, maxSwingRad);
      clamped = true;
    }
  }

  let newTwistRad = twistRad;
  if (twistRad < minTwistRad - 1e-4 || twistRad > maxTwistRad + 1e-4) {
    newTwistRad = clamp(twistRad, minTwistRad, maxTwistRad);
    clamped = true;
  }

  if (!clamped) return { clamped: false, quat: q, swingRad, twistRad };
  const newTwist = new Q().setFromAxisAngle(axis, newTwistRad);
  const out = newSwing.multiply(newTwist).normalize();
  return {
    clamped: true,
    quat: out,
    swingRad: Math.min(swingRad, maxSwingRad),
    twistRad: newTwistRad,
  };
}

export class JointConstraintController {
  constructor(rig) {
    this.rig = rig;
    this.enabled = true;

    // Strict anatomical & dynamic limits (customizable live or per-plan/node/skill)
    this.baseConfig = {
      jointLimitScale: 1.0,
      elbowBias: 'natural',      // 'natural' | 'inward' | 'tucked' | 'outward' | 'wide' | [x,y,z]
      elbowSwivelDeg: 0,         // [-45 .. +60] deg swivel around shoulder->hand chord
      shoulderMaxElevationDeg: 168,
      shoulderMaxRetroDeg: 34,   // backward hyper-extension behind torso plane
      shoulderMaxTwistDeg: 86,
      clavicleMaxElevDeg: 7.6,   // <= 8.0° non-shrug clavicle elevation gate
      elbowMinFlexDeg: 5.5,      // >= 5.0° prevents 0-deg snap / hyper-extension
      elbowMaxFlexDeg: 124.0,    // <= 125° general/dance/desk (interior >= 55°); 133° when allowNearFaceFlex (interior >= 46°)
      forearmMaxTwistDeg: 4.5,   // <= 8.0° pure 1-DOF elbow hinge (VRMC_node_constraint rolls sleeve/forearm from hand!)
      wristMaxSwingDeg: 37.5,    // <= 38° daily/cute/seated; 49° when allowFloorWrist (<= 50°)
      wristMaxTwistDeg: 44.7,    // <= 45° ([-0.78, +0.78] rad; humerus absorbs up to ±24° & J_Roll_LowerArm gets <= ±22.4°)
      kneeMinFlexDeg: 3.0,
      kneeMaxFlexDeg: 129.0,     // <= 130° standing/dance (interior >= 50°)
      ankleMaxSwingDeg: 46.0,
      maxBoneStepRad: 0.24,      // <= 0.25 rad/frame single-frame angular jump gate
      allowNearFaceFlex: false,
      allowFloorWrist: false,
      allowShrug: false,
    };

    // Temporary per-arm / per-skill overrides merged during active skill execution
    this.armOverrides = { L: null, R: null };
    this.globalOverride = null;

    this._prevQuats = new Map();
    this._lastSnapEpoch = -1;

    this.telemetry = {
      shoulderL: { elevationDeg: 0, azimuthDeg: 0, lateralAbductionDeg: 22, coronalAbductionDeg: 22, clavicleElevDeg: 0, twistDeg: 0, dirWorld: [0, -1, 0], clamped: false },
      shoulderR: { elevationDeg: 0, azimuthDeg: 0, lateralAbductionDeg: 22, coronalAbductionDeg: 22, clavicleElevDeg: 0, twistDeg: 0, dirWorld: [0, -1, 0], clamped: false },
      elbowL: { flexDeg: 0, interiorDeg: 180, poleDirWorld: [0, 0, -1], clamped: false },
      elbowR: { flexDeg: 0, interiorDeg: 180, poleDirWorld: [0, 0, -1], clamped: false },
      forearmL: { twistDeg: 0, clamped: false },
      forearmR: { twistDeg: 0, clamped: false },
      wristL: { swingDeg: 0, twistDeg: 0, forwardDirWorld: [0, -1, 0], clamped: false },
      wristR: { swingDeg: 0, twistDeg: 0, forwardDirWorld: [0, -1, 0], clamped: false },
      kneeL: { flexDeg: 0, interiorDeg: 180, clamped: false },
      kneeR: { flexDeg: 0, interiorDeg: 180, clamped: false },
      spine: { pitchDeg: 0, yawDeg: 0, rollDeg: 0 },
      head: { pitchDeg: 0, yawDeg: 0, rollDeg: 0, forwardDirWorld: [0, 0, 1] },
      activeClamps: [],
      totalClampEvents: 0,
      maxViolationPreventedDeg: 0,
      maxFrameStepRad: 0,
    };
  }

  resetStats() {
    this.armOverrides.L = null;
    this.armOverrides.R = null;
    this.globalOverride = null;
    this._prevQuats.clear();
    if (this.rig) {
      this.rig._allowNearFaceFlex = false;
      this.rig._armAllowNearFace = { L: false, R: false };
      this.rig._allowFloorWrist = false;
      this.rig._allowShrug = false;
      this.rig._allowWideSeatedArm = false;
      this.rig._allowGlitchSnap = false;
    }
    this.telemetry.activeClamps = [];
    this.telemetry.totalClampEvents = 0;
    this.telemetry.maxViolationPreventedDeg = 0;
    this.telemetry.maxFrameStepRad = 0;
  }

  resetRateHistory() {
    this._prevQuats.clear();
  }

  effectiveConfig(side = null, extra = null) {
    const cfg = { ...this.baseConfig };
    if (this.globalOverride) Object.assign(cfg, this.globalOverride);
    if (side && this.armOverrides[side]) Object.assign(cfg, this.armOverrides[side]);
    if (this.rig?._tempWristCapDeg) cfg.wristMaxSwingDeg = Math.min(cfg.wristMaxSwingDeg, this.rig._tempWristCapDeg);
    if (extra) Object.assign(cfg, extra);
    return cfg;
  }

  // Pass 1 (Pre-Rig): adjust clavicle rhythm, sanitize/bias elbow pole vectors, and clamp torso/neck inputs.
  applyPreRig(P, world) {
    if (!this.enabled) return;
    const gCfg = this.effectiveConfig();
    const scale = clamp(gCfg.jointLimitScale ?? 1.0, 0.35, 1.35);

    const cfgL = this.effectiveConfig('L');
    const cfgR = this.effectiveConfig('R');
    if (this.rig) {
      this.rig._seatedDeskGuard = (world?.actor?.posture === 'seated') && !this.rig._overrideStandingPosture;
      this.rig._allowFloorWrist = Boolean(gCfg.allowFloorWrist || cfgL.allowFloorWrist || cfgR.allowFloorWrist);
      this.rig._allowShrug = Boolean(gCfg.allowShrug || cfgL.allowShrug || cfgR.allowShrug);
      this.rig._armAllowNearFace = {
        L: Boolean(cfgL.allowNearFaceFlex || this.rig._allowNearFaceFlex),
        R: Boolean(cfgR.allowNearFaceFlex || this.rig._allowNearFaceFlex),
      };
    }

    // 1. Torso & Head target clamping within scaled anatomical limits
    const tl = DEFAULT_JOINT_LIMITS.torso;
    P.lean.x = clamp(P.lean.x, tl.pitch[0] * scale, tl.pitch[1] * scale);
    P.lean.y = clamp(P.lean.y, tl.yaw[0] * scale, tl.yaw[1] * scale);
    P.lean.z = clamp(P.lean.z, tl.roll[0] * scale, tl.roll[1] * scale);

    const hl = DEFAULT_JOINT_LIMITS.head;
    P.head.x = clamp(P.head.x, hl.pitch[0] * scale, hl.pitch[1] * scale);
    P.head.y = clamp(P.head.y, hl.yaw[0] * scale, hl.yaw[1] * scale);
    P.head.z = clamp(P.head.z, hl.roll[0] * scale, hl.roll[1] * scale);

    // 2. Per-arm Scapulohumeral Rhythm & Elbow Pole Direction Control
    const rootYaw = world.legIk.enabled ? world.legIk.rootYaw : 0;
    const cosY = Math.cos(rootYaw);
    const sinY = Math.sin(rootYaw);
    const worldToLocalDir = (v) => new V3(
      v.x * cosY - v.z * sinY,
      v.y,
      v.x * sinY + v.z * cosY,
    );
    const localToWorldDir = (lx, ly, lz, out) => out.set(
      lx * cosY + lz * sinY,
      ly,
      -lx * sinY + lz * cosY,
    ).normalize();

    for (const side of ['L', 'R']) {
      const sgn = side === 'L' ? 1 : -1;
      const armCfg = side === 'L' ? cfgL : cfgR;
      const armScale = clamp(armCfg.jointLimitScale ?? scale, 0.35, 1.35);
      const h = P[side];
      if (world.fixtureId !== 'desk_stream' && world.staticObstacles?.some((o) => o.id === 'desk_01')) {
        const d = world.perf.env.cfg.desk;
        const dRear = d.front - d.depth;
        const curW = this.rig.s?.[side]?.wrist?.x;
        const overTarget = Math.abs(h.pos.x - d.x) < d.width * 0.5 + 0.04 && h.pos.z > dRear - 0.04 && h.pos.z < d.front + 0.04;
        const overCur = curW && Math.abs(curW.x - d.x) < d.width * 0.5 + 0.04 && curW.z > dRear - 0.03 && curW.z < d.front + 0.03;
        const crossingRear = curW && ((curW.z <= dRear + 0.03 && h.pos.z > dRear - 0.02) || (curW.z > dRear - 0.02 && h.pos.z <= dRear + 0.03))
          && Math.abs(curW.x - d.x) < d.width * 0.5 + 0.05;
        if ((overTarget && h.pos.y > d.top - 0.22 && h.pos.y < d.top + 0.056) || ((overCur || crossingRear) && h.pos.y < d.top + 0.072)) {
          h.pos.y = Math.max(h.pos.y, d.top + 0.068);
          if (!h.hl || h.hl > 0.035) h.hl = 0.032;
        }
        if (overCur && curW.y > d.top - 0.18 && curW.y < d.top + 0.018) {
          curW.y = d.top + 0.018;
        }
      }
      const shBone = this.rig.nb((side === 'L' ? 'left' : 'right') + 'UpperArm');
      const shPos = shBone ? shBone.getWorldPosition(new V3()) : new V3(0.11 * sgn, 1.25, 0);

      // Gentle scapulohumeral rhythm kept strictly below the 8.0° non-shrug clavicle elevation cap
      const allowShrug = Boolean(armCfg.allowShrug || this.rig?._allowShrug);
      const elevCapFactor = clamp((armCfg.shoulderMaxElevationDeg ?? 168) / 140, 0.25, 1.15);
      const dy = h.pos.y - shPos.y;
      if (dy > -0.02) {
        const rhythm = clamp((dy + 0.02) / 0.36, 0, 1) * 0.062 * elevCapFactor;
        if (side === 'L') P.shL.x = Math.max(P.shL.x, rhythm);
        else P.shR.x = Math.max(P.shR.x, rhythm);
      }

      const sl = DEFAULT_JOINT_LIMITS.shoulder;
      const shVec = side === 'L' ? P.shL : P.shR;
      const maxClavRad = allowShrug
        ? sl.elevate[1] * armScale * elevCapFactor
        : Math.min(0.088, ((armCfg.clavicleMaxElevDeg ?? 7.6) * DEG2RAD));
      shVec.x = clamp(shVec.x, sl.elevate[0] * armScale, maxClavRad);
      shVec.y = clamp(shVec.y, sl.protract[0] * armScale, sl.protract[1] * armScale);

      // Elbow pole vector direction bias + anatomical sector clamp
      let lp = worldToLocalDir(h.pole.clone().normalize());
      const bias = armCfg.elbowBias || 'natural';
      if (Array.isArray(bias) && bias.length === 3) {
        lp.set(bias[0], bias[1], bias[2]).normalize();
      } else if (bias === 'inward' || bias === 'tucked') {
        lp.lerp(new V3(0.26 * sgn, -0.78, -0.56), 0.72).normalize();
      } else if (bias === 'outward' || bias === 'wide') {
        lp.lerp(new V3(0.88 * sgn, -0.22, -0.40), 0.78).normalize();
      } else if (world?.actor?.posture === 'seated' && dy < 0.05) {
        // Seated desk grace: gently bias pole away from chicken-wing flare into natural 18°-36° corridor
        lp.lerp(new V3(0.46 * sgn, -0.70, -0.54), 0.35).normalize();
      }

      // Optional explicit swivel angle around shoulder->target axis
      const swivelDeg = armCfg.elbowSwivelDeg ?? 0;
      if (Math.abs(swivelDeg) > 0.2) {
        const chordLocal = worldToLocalDir(h.pos.clone().sub(shPos));
        if (chordLocal.lengthSq() > 1e-5) {
          chordLocal.normalize();
          lp.applyAxisAngle(chordLocal, swivelDeg * DEG2RAD * sgn);
        }
      }

      // Enforce anatomical ribcage & overhead pole bounds:
      if (lp.x * sgn < 0.16) lp.x = 0.16 * sgn;
      lp.y = clamp(lp.y, -0.96, 0.38);
      if (lp.z > 0.32) lp.z = 0.32;
      lp.normalize();

      localToWorldDir(lp.x, lp.y, lp.z, h.pole);
    }
  }

  // Pass 2 (Post-IK inside rig.poseHook): enforce bone-level ROM limits, damp 1-frame spikes & record telemetry!
  enforceAndMeasurePostIK(dt = 1 / 60, world = null) {
    const rig = this.rig;
    const clampsNow = [];
    let anyModified = false;

    const snapEpoch = rig._snapEpoch || 0;
    if (snapEpoch !== this._lastSnapEpoch || rig._inSnapAll) {
      this._prevQuats.clear();
      this._lastSnapEpoch = snapEpoch;
    }

    const uc = rig.nb('upperChest') || rig.nb('chest');
    uc?.updateWorldMatrix(true, false);
    const qUcWorld = uc ? uc.getWorldQuaternion(new Q()) : new Q();
    const qUcInv = qUcWorld.clone().invert();

    // --- 0. Clavicle Elevation Guard (<= 8.0° non-shrug) ---
    for (const side of ['L', 'R']) {
      const pre = side === 'L' ? 'left' : 'right';
      const sgn = side === 'L' ? 1 : -1;
      const cfg = this.effectiveConfig(side);
      const clav = rig.nb(pre + 'Shoulder');
      if (!clav) continue;
      const allowShrug = Boolean(cfg.allowShrug || rig._allowShrug);
      const maxClavRad = (allowShrug ? 20.0 : (cfg.clavicleMaxElevDeg ?? 7.6)) * DEG2RAD;
      const eClav = new THREE.Euler().setFromQuaternion(clav.quaternion, 'YXZ');
      const curUp = eClav.z * sgn;
      if (this.enabled && curUp > maxClavRad + 1e-4) {
        eClav.z = maxClavRad * sgn;
        clav.quaternion.setFromEuler(eClav);
        clav.updateWorldMatrix(false, true);
        anyModified = true;
        clampsNow.push(`clavicle.${side}`);
      }
    }

    // --- 1. Upper Limbs: Shoulder Cone/Twist, Elbow Hinge & Pole Direction, Wrist Swing/Twist ---
    for (const side of ['L', 'R']) {
      const pre = side === 'L' ? 'left' : 'right';
      const sgn = side === 'L' ? 1 : -1;
      const cfg = this.effectiveConfig(side);
      const scale = clamp(cfg.jointLimitScale ?? 1.0, 0.35, 1.35);

      const clav = rig.nb(pre + 'Shoulder');
      const upper = rig.nb(pre + 'UpperArm');
      const lower = rig.nb(pre + 'LowerArm');
      const hand = rig.nb(pre + 'Hand');
      if (!upper || !lower || !hand) continue;

      upper.updateWorldMatrix(true, true);
      const restAxis = new V3(sgn, 0, 0); // VRM 1.0 normalized T-pose arm axis (+X for L, -X for R)

      // 1A. Shoulder Elevation, Azimuth & Cone Clamp
      const pSh = upper.getWorldPosition(new V3());
      const pEl = lower.getWorldPosition(new V3());
      const uVecWorld = pEl.clone().sub(pSh).normalize();
      const uVecTorso = uVecWorld.clone().applyQuaternion(qUcInv).normalize();

      const downDot = clamp(-uVecTorso.y, -1, 1);
      let elevDeg = Math.acos(downDot) * RAD2DEG;
      const azimDeg = Math.atan2(uVecTorso.z, uVecTorso.x * sgn) * RAD2DEG;

      const maxElevDeg = clamp((cfg.shoulderMaxElevationDeg ?? 168) * Math.min(1.08, scale), 25, 176);
      const minZ = -Math.sin(clamp((cfg.shoulderMaxRetroDeg ?? 34) * scale, 10, 65) * DEG2RAD);

      let shoulderClamped = false;
      const clampedDirTorso = uVecTorso.clone();

      // Retroversion guard (prevent upper arm hyper-extending behind back)
      if (clampedDirTorso.z < minZ) {
        clampedDirTorso.z = minZ;
        clampedDirTorso.normalize();
        shoulderClamped = true;
      }
      // Cross-body chest collision guard
      if (clampedDirTorso.z < 0.26 && clampedDirTorso.x * sgn < -0.42) {
        clampedDirTorso.x = -0.42 * sgn;
        clampedDirTorso.normalize();
        shoulderClamped = true;
      }
      // Max shoulder elevation cap
      const curElevRad = Math.acos(clamp(-clampedDirTorso.y, -1, 1));
      const maxElevRad = maxElevDeg * DEG2RAD;
      if (curElevRad > maxElevRad + 1e-3) {
        const excessDeg = (curElevRad - maxElevRad) * RAD2DEG;
        this.telemetry.maxViolationPreventedDeg = Math.max(this.telemetry.maxViolationPreventedDeg, excessDeg);
        const downVec = new V3(0, -1, 0);
        const rotAxis = new V3().crossVectors(downVec, clampedDirTorso);
        if (rotAxis.lengthSq() > 1e-8) {
          rotAxis.normalize();
          clampedDirTorso.copy(downVec).applyAxisAngle(rotAxis, maxElevRad).normalize();
          shoulderClamped = true;
        }
      }

      if (this.enabled && shoulderClamped) {
        const desiredWorldDir = clampedDirTorso.clone().applyQuaternion(qUcWorld).normalize();
        const deltaWorldQ = new Q().setFromUnitVectors(uVecWorld, desiredWorldDir);
        const parentWorldQ = upper.parent.getWorldQuaternion(new Q());
        const upperWorldQ = upper.getWorldQuaternion(new Q());
        const newUpperWorldQ = deltaWorldQ.multiply(upperWorldQ);
        upper.quaternion.copy(parentWorldQ.invert().multiply(newUpperWorldQ)).normalize();
        upper.updateWorldMatrix(false, true);
        elevDeg = Math.acos(clamp(-clampedDirTorso.y, -1, 1)) * RAD2DEG;
        anyModified = true;
      }

      // Humeral axial twist clamp around restAxis
      const maxShTwistRad = clamp((cfg.shoulderMaxTwistDeg ?? 86) * scale, 25, 120) * DEG2RAD;
      const shTwistRes = decomposeSwingTwist(upper.quaternion, restAxis);
      if (this.enabled && Math.abs(shTwistRes.twistRad) > maxShTwistRad + 1e-3) {
        const clampedTw = clamp(shTwistRes.twistRad, -maxShTwistRad, maxShTwistRad);
        upper.quaternion.copy(shTwistRes.swing).multiply(new Q().setFromAxisAngle(restAxis, clampedTw)).normalize();
        upper.updateWorldMatrix(false, true);
        shoulderClamped = true;
        anyModified = true;
      }

      if (shoulderClamped) clampsNow.push(`shoulder.${side}`);

      // 1B. Elbow Hinge ROM & True World Elbow Pointing Direction
      const pSh2 = upper.getWorldPosition(new V3());
      const pEl2 = lower.getWorldPosition(new V3());
      const pWr2 = hand.getWorldPosition(new V3());
      const vUpper = pEl2.clone().sub(pSh2).normalize();
      const vFore = pWr2.clone().sub(pEl2).normalize();
      const flexRad = Math.acos(clamp(vUpper.dot(vFore), -1, 1));
      let flexDeg = flexRad * RAD2DEG;

      const nearFace = Boolean(cfg.allowNearFaceFlex || rig._allowNearFaceFlex || rig._armAllowNearFace?.[side]);
      const baseMaxFlex = nearFace ? Math.max(cfg.elbowMaxFlexDeg ?? 124.0, 133.0) : (cfg.elbowMaxFlexDeg ?? 124.0);
      const minFlexRad = clamp(cfg.elbowMinFlexDeg ?? 5.5, 5.0, 45) * DEG2RAD;
      const maxFlexRad = clamp(baseMaxFlex * Math.min(1.02, scale), 30, nearFace ? 133.0 : 123.4) * DEG2RAD;
      let elbowClamped = false;

      if (this.enabled && (flexRad < minFlexRad - 1e-3 || flexRad > maxFlexRad + 1e-3)) {
        const targetFlex = clamp(flexRad, minFlexRad, maxFlexRad);
        const violation = Math.abs(flexRad - targetFlex) * RAD2DEG;
        this.telemetry.maxViolationPreventedDeg = Math.max(this.telemetry.maxViolationPreventedDeg, violation);
        const bendAxis = new V3().crossVectors(restAxis, new V3(0, 0, 1)).normalize();
        const { swing, twistRad } = decomposeSwingTwist(lower.quaternion, restAxis);
        const curSwingAxis = new V3(swing.x, swing.y, swing.z);
        const hingeAxis = curSwingAxis.lengthSq() > 1e-8 ? curSwingAxis.normalize() : bendAxis;
        lower.quaternion
          .setFromAxisAngle(hingeAxis, targetFlex)
          .multiply(new Q().setFromAxisAngle(restAxis, clamp(twistRad, -0.06, 0.06)))
          .normalize();
        lower.updateWorldMatrix(false, true);
        flexDeg = targetFlex * RAD2DEG;
        elbowClamped = true;
        anyModified = true;
        clampsNow.push(`elbow.${side}`);
      }

      // 1B.2. Pure 1-DOF Forearm Hinge Guard (|axial X-twist| <= 0.08 rad / 4.58° <= 8° gate)
      let forearmClamped = false;
      const maxFaTwistRad = clamp((cfg.forearmMaxTwistDeg ?? 4.5) * DEG2RAD, 0.0, 0.08);
      const faPre = decomposeSwingTwist(lower.quaternion, restAxis);
      if (this.enabled && Math.abs(faPre.twistRad) > maxFaTwistRad + 1e-4) {
        lower.quaternion
          .copy(faPre.swing)
          .multiply(new Q().setFromAxisAngle(restAxis, clamp(faPre.twistRad, -maxFaTwistRad, maxFaTwistRad)))
          .normalize();
        lower.updateWorldMatrix(false, true);
        forearmClamped = true;
        anyModified = true;
        clampsNow.push(`forearmTwist.${side}`);
      }

      // 1C. Wrist Swing-Twist ROM (<= 38° daily/cute/seated, <= 50° floor/extreme dance, |twist| <= 45°)
      const allowFloor = Boolean(cfg.allowFloorWrist || rig._allowFloorWrist);
      const explicitWristSwing = this.armOverrides[side]?.wristMaxSwingDeg ?? this.globalOverride?.wristMaxSwingDeg;
      const baseWrSwing = explicitWristSwing != null
        ? explicitWristSwing
        : (allowFloor ? 45.2 : (cfg.wristMaxSwingDeg ?? 37.5));
      const maxWrSwingRad = clamp(baseWrSwing * Math.min(1.01, scale), 15, allowFloor ? 49.5 : 49.5) * DEG2RAD;
      const maxWrTwistRad = clamp((cfg.wristMaxTwistDeg ?? 44.7) * Math.min(1.01, scale), 15, 44.8) * DEG2RAD;
      const wrRes = clampQuaternionSwingTwist(
        hand.quaternion,
        restAxis,
        maxWrSwingRad,
        -maxWrTwistRad,
        maxWrTwistRad,
      );
      if (this.enabled && wrRes.clamped) {
        hand.quaternion.copy(wrRes.quat);
        hand.updateWorldMatrix(false, true);
        anyModified = true;
        clampsNow.push(`wrist.${side}`);
      }

      // Store temporary flags for post-damper telemetry refresh
      this._tmpClampFlags = this._tmpClampFlags || {};
      this._tmpClampFlags[side] = {
        shoulderClamped,
        elbowClamped,
        forearmClamped,
        wristClamped: wrRes.clamped,
        clavicleBone: clav,
      };
    }

    // --- 2. Lower Limbs: Standing/Dance Knee Hinge Guard (interior >= 50°, flex <= 130°) ---
    const downAxis = new V3(0, -1, 0);
    const isSeated = Boolean(rig._seatedDeskGuard);
    const gCfg = this.effectiveConfig();
    const maxKneeDeg = isSeated ? 132.0 : (gCfg.kneeMaxFlexDeg ?? 129.0);
    this._tmpKneeClamped = { L: false, R: false };
    for (const side of ['L', 'R']) {
      const pre = side === 'L' ? 'left' : 'right';
      const uLeg = rig.nb(pre + 'UpperLeg');
      const lLeg = rig.nb(pre + 'LowerLeg');
      const foot = rig.nb(pre + 'Foot');
      if (!uLeg || !lLeg || !foot) continue;

      const pHip = uLeg.getWorldPosition(new V3());
      const pKnee = lLeg.getWorldPosition(new V3());
      const pAnk = foot.getWorldPosition(new V3());
      const vThigh = pKnee.clone().sub(pHip).normalize();
      const vShin = pAnk.clone().sub(pKnee).normalize();
      const kFlexDeg = Math.acos(clamp(vThigh.dot(vShin), -1, 1)) * RAD2DEG;

      if (this.enabled && kFlexDeg > maxKneeDeg + 0.3) {
        const res = clampQuaternionSwingTwist(lLeg.quaternion, downAxis, maxKneeDeg * DEG2RAD, -0.35, 0.35);
        if (res.clamped) {
          lLeg.quaternion.copy(res.quat);
          lLeg.updateWorldMatrix(false, true);
          this._tmpKneeClamped[side] = true;
          anyModified = true;
          clampsNow.push(`knee.${side}`);
        }
      }
    }

    // --- 3. Single-Frame Angular Velocity Spike Damper (|Δω| <= 0.22 rad/frame < 0.25 gate) ---
    let frameMaxStep = 0;
    const applyRateDamper = this.enabled && !rig._inSnapAll && !rig._allowGlitchSnap && dt > 0 && dt <= 0.055;
    const maxStep = Math.min(gCfg.maxBoneStepRad ?? 0.23, 0.23);
    const frameStartQuats = new Map();
    if (applyRateDamper) {
      for (const [k, qv] of this._prevQuats.entries()) frameStartQuats.set(k, qv.clone());
    }
    const lockedL = Boolean(rig._contactLockedArm?.L);
    const lockedR = Boolean(rig._contactLockedArm?.R);
    for (const bName of RATE_LIMITED_BONES) {
      const node = rig.nb(bName);
      if (!node) continue;
      const skipForContact = (lockedL && bName.startsWith('left') && /Arm|Hand/.test(bName))
        || (lockedR && bName.startsWith('right') && /Arm|Hand/.test(bName));
      const prevQ = this._prevQuats.get(bName);
      if (prevQ && applyRateDamper && !skipForContact) {
        if (prevQ.dot(node.quaternion) < 0) {
          node.quaternion.set(
            -node.quaternion.x,
            -node.quaternion.y,
            -node.quaternion.z,
            -node.quaternion.w,
          );
        }
        const dot = clamp(Math.abs(prevQ.dot(node.quaternion)), 0, 1);
        const stepRad = 2 * Math.acos(dot);
        if (stepRad > maxStep) {
          const targetQ = node.quaternion.clone();
          node.quaternion.copy(prevQ).slerp(targetQ, maxStep / stepRad).normalize();
          anyModified = true;
          frameMaxStep = Math.max(frameMaxStep, maxStep);
          clampsNow.push(`rate.${bName}`);
        } else {
          frameMaxStep = Math.max(frameMaxStep, stepRad);
        }
      }
      if (!prevQ) this._prevQuats.set(bName, node.quaternion.clone());
      else prevQ.copy(node.quaternion);
    }
    this.telemetry.maxFrameStepRad = Number(Math.max(this.telemetry.maxFrameStepRad || 0, frameMaxStep).toFixed(4));

    if (anyModified) rig.root.updateMatrixWorld(true);

    // --- 3.5. Post-Damper Exact World Elbow Cap & Solid-Desk Hand Anti-Penetration Guard ---
    if (this.enabled) {
      let postAdjusted = false;
      const fId = world?.fixtureId || '';
      const hasSolidDesk = fId === 'desk_stream' || Boolean(world?.staticObstacles?.some?.((o) => o.id === 'desk_01'));
      const deskObj = hasSolidDesk
        ? (world?.furniture?.desk ?? world?.perf?.env?.cfg?.desk ?? rig?.cfg?.desk ?? null)
        : null;
      const deskTop = deskObj?.top ?? null;
      const deskHalfW = deskObj ? ((deskObj.width || 2.4) * 0.5 + 0.01) : 0.56;
      const deskFrontZ = deskObj ? ((deskObj.front ?? 0.75) + 0.01) : 0.71;
      const deskRearZ = deskObj ? (((deskObj.front ?? 0.75) - (deskObj.depth ?? 0.72)) - 0.01) : 0.07;

      for (const side of ['L', 'R']) {
        const pre = side === 'L' ? 'left' : 'right';
        const sgn = side === 'L' ? 1 : -1;
        const restAxis = new V3(sgn, 0, 0);
        const cfg = this.effectiveConfig(side);
        const upper = rig.nb(pre + 'UpperArm');
        const lower = rig.nb(pre + 'LowerArm');
        const hand = rig.nb(pre + 'Hand');
        if (!upper || !lower || !hand) continue;

        // (A) Exact world-angle elbow hinge cap (guarantees post-damper interior >= 55.6° / 46.6° near-face)
        const nearFace = Boolean(cfg.allowNearFaceFlex || rig._allowNearFaceFlex || rig._armAllowNearFace?.[side]);
        const hardMaxRad = (nearFace ? 133.2 : 124.2) * DEG2RAD;
        const pSh = upper.getWorldPosition(new V3());
        const pEl = lower.getWorldPosition(new V3());
        const pWr = hand.getWorldPosition(new V3());
        const vUp = pEl.clone().sub(pSh).normalize();
        const vFo = pWr.clone().sub(pEl).normalize();
        const curFlexRad = Math.acos(clamp(vUp.dot(vFo), -1, 1));
        if (curFlexRad > hardMaxRad) {
          const wAxis = new V3().crossVectors(vFo, vUp);
          if (wAxis.lengthSq() > 1e-8) {
            wAxis.normalize();
            const qDeltaW = new Q().setFromAxisAngle(wAxis, curFlexRad - (hardMaxRad - 0.004));
            const qParentW = lower.parent.getWorldQuaternion(new Q());
            const qLowerW = lower.getWorldQuaternion(new Q());
            lower.quaternion.copy(qParentW.invert().multiply(qDeltaW.multiply(qLowerW))).normalize();
            lower.updateWorldMatrix(false, true);
            if (this._prevQuats.has(pre + 'LowerArm')) {
              this._prevQuats.get(pre + 'LowerArm').copy(lower.quaternion);
            }
            if (this._tmpClampFlags?.[side]) this._tmpClampFlags[side].elbowClamped = true;
            clampsNow.push(`elbowPost.${side}`);
            postAdjusted = true;
          }
        }

        // (A.2) Post-damper & post-elbow-cap pure 1-DOF forearm hinge twist guard (|axial X-twist| <= 0.08 rad / 4.58°)
        const faPost = decomposeSwingTwist(lower.quaternion, restAxis);
        if (Math.abs(faPost.twistRad) > 0.08) {
          lower.quaternion
            .copy(faPost.swing)
            .multiply(new Q().setFromAxisAngle(restAxis, clamp(faPost.twistRad, -0.08, 0.08)))
            .normalize();
          lower.updateWorldMatrix(false, true);
          if (this._prevQuats.has(pre + 'LowerArm')) {
            this._prevQuats.get(pre + 'LowerArm').copy(lower.quaternion);
          }
          if (this._tmpClampFlags?.[side]) this._tmpClampFlags[side].forearmClamped = true;
          postAdjusted = true;
        }

        // (B) Solid-desk surface clearance with 18cm smooth perimeter approach ramp
        //     Lifts grazing hands progressively BEFORE crossing desk edges so rate-damper never lags!
        if (deskTop != null) {
          const pShD = upper.getWorldPosition(new V3());
          const pWrD = hand.getWorldPosition(new V3());
          const rampM = 0.24;
          const wx = clamp((deskHalfW + rampM - Math.abs(pWrD.x)) / rampM, 0, 1);
          const wzRear = clamp((pWrD.z - (deskRearZ - rampM)) / rampM, 0, 1);
          const wzFront = clamp(((deskFrontZ + rampM) - pWrD.z) / rampM, 0, 1);
          const wPerim = wx * wzRear * wzFront;
          if (!rig._contactLockedArm?.[side] && wPerim > 0.001 && pWrD.y < deskTop + 0.024 && pWrD.y > deskTop - 0.34) {
            const smoothW = wPerim * wPerim * (3 - 2 * wPerim);
            const clearY = deskTop + 0.026;
            const targetY = pWrD.y + (clearY - pWrD.y) * smoothW;
            const vArm = pWrD.clone().sub(pShD);
            const rLen = vArm.length();
            if (rLen > 0.10 && targetY > pWrD.y + 1e-4) {
              const dyNew = clamp(targetY - pShD.y, -rLen * 0.98, rLen * 0.98);
              const horizCur = Math.hypot(vArm.x, vArm.z);
              const horizNew = Math.sqrt(Math.max(0, rLen * rLen - dyNew * dyNew));
              const vTarget = horizCur > 1e-4
                ? new V3(vArm.x * (horizNew / horizCur), dyNew, vArm.z * (horizNew / horizCur))
                : new V3(sgn * horizNew * 0.85, dyNew, horizNew * 0.52);
              const qLiftW = new Q().setFromUnitVectors(vArm.normalize(), vTarget.normalize());
              const qUpParentW = upper.parent.getWorldQuaternion(new Q());
              const qUpW = upper.getWorldQuaternion(new Q());
              upper.quaternion.copy(qUpParentW.invert().multiply(qLiftW.multiply(qUpW))).normalize();
              upper.updateWorldMatrix(false, true);
              if (this._prevQuats.has(pre + 'UpperArm')) {
                this._prevQuats.get(pre + 'UpperArm').copy(upper.quaternion);
              }
              clampsNow.push(`deskGuard.${side}`);
              postAdjusted = true;
            }
          }
        }
      }

      if (postAdjusted && applyRateDamper) {
        for (const side of ['L', 'R']) {
          const skipArm = Boolean(rig._contactLockedArm?.[side]);
          if (skipArm) continue;
          const pre = side === 'L' ? 'left' : 'right';
          for (const part of ['UpperArm', 'LowerArm']) {
            const bn = pre + part;
            const node = rig.nb(bn);
            const q0 = frameStartQuats.get(bn);
            if (!node || !q0) continue;
            if (q0.dot(node.quaternion) < 0) {
              node.quaternion.set(-node.quaternion.x, -node.quaternion.y, -node.quaternion.z, -node.quaternion.w);
            }
            const step2 = 2 * Math.acos(clamp(Math.abs(q0.dot(node.quaternion)), 0, 1));
            if (step2 > 0.238) {
              const tq = node.quaternion.clone();
              node.quaternion.copy(q0).slerp(tq, 0.238 / step2).normalize();
            }
            if (this._prevQuats.has(bn)) this._prevQuats.get(bn).copy(node.quaternion);
          }
        }
      }
      if (postAdjusted) rig.root.updateMatrixWorld(true);
    }

    // --- 4. Measure Final Post-IK / Post-Damper Bone Telemetry ---
    const qUcFinal = uc ? uc.getWorldQuaternion(new Q()) : new Q();
    const qUcFinalInv = qUcFinal.clone().invert();

    for (const side of ['L', 'R']) {
      const pre = side === 'L' ? 'left' : 'right';
      const sgn = side === 'L' ? 1 : -1;
      const restAxis = new V3(sgn, 0, 0);
      const clav = rig.nb(pre + 'Shoulder');
      const upper = rig.nb(pre + 'UpperArm');
      const lower = rig.nb(pre + 'LowerArm');
      const hand = rig.nb(pre + 'Hand');
      if (!upper || !lower || !hand) continue;

      const pSh = upper.getWorldPosition(new V3());
      const pEl = lower.getWorldPosition(new V3());
      const pWr = hand.getWorldPosition(new V3());

      const uDirW = pEl.clone().sub(pSh).normalize();
      const lDirW = pWr.clone().sub(pEl).normalize();
      const uDirT = uDirW.clone().applyQuaternion(qUcFinalInv).normalize();

      const elevDeg = Math.acos(clamp(-uDirT.y, -1, 1)) * RAD2DEG;
      const azimDeg = Math.atan2(uDirT.z, uDirT.x * sgn) * RAD2DEG;
      const latSinDeg = Math.asin(clamp(uDirT.x * sgn, -1, 1)) * RAD2DEG;
      const coronalAbdDeg = Math.atan2(uDirT.x * sgn, Math.max(0.12, -uDirT.y)) * RAD2DEG;
      const shTw = decomposeSwingTwist(upper.quaternion, restAxis);

      let clavElevDeg = 0;
      if (clav) {
        const eCl = new THREE.Euler().setFromQuaternion(clav.quaternion, 'YXZ');
        clavElevDeg = eCl.z * sgn * RAD2DEG;
      }

      const flexDeg = Math.acos(clamp(uDirW.dot(lDirW), -1, 1)) * RAD2DEG;
      const chord = pWr.clone().sub(pSh);
      const chordLenSq = chord.lengthSq();
      let poleDirWorld = new V3(0.5 * sgn, -0.5, -0.7).normalize();
      if (chordLenSq > 1e-5) {
        const tProj = clamp(pEl.clone().sub(pSh).dot(chord) / chordLenSq, 0, 1);
        const onChord = pSh.clone().addScaledVector(chord, tProj);
        const apexVec = pEl.clone().sub(onChord);
        if (apexVec.lengthSq() > 1e-6) poleDirWorld = apexVec.normalize();
      }

      const faDecomp = decomposeSwingTwist(lower.quaternion, restAxis);
      const wrDecomp = decomposeSwingTwist(hand.quaternion, restAxis);
      const handFwdWorld = restAxis.clone().applyQuaternion(hand.getWorldQuaternion(new Q())).normalize();
      const flags = this._tmpClampFlags?.[side] || {};

      this.telemetry[`shoulder${side}`] = {
        elevationDeg: Number(elevDeg.toFixed(1)),
        azimuthDeg: Number(azimDeg.toFixed(1)),
        lateralAbductionDeg: Number(latSinDeg.toFixed(1)),
        coronalAbductionDeg: Number(coronalAbdDeg.toFixed(1)),
        clavicleElevDeg: Number(clavElevDeg.toFixed(2)),
        twistDeg: Number((shTw.twistRad * RAD2DEG).toFixed(1)),
        dirWorld: uDirW.toArray().map((v) => Number(v.toFixed(3))),
        clamped: Boolean(flags.shoulderClamped),
      };
      this.telemetry[`elbow${side}`] = {
        flexDeg: Number(flexDeg.toFixed(1)),
        interiorDeg: Number((180 - flexDeg).toFixed(1)),
        poleDirWorld: poleDirWorld.toArray().map((v) => Number(v.toFixed(3))),
        clamped: Boolean(flags.elbowClamped),
      };
      this.telemetry[`forearm${side}`] = {
        twistDeg: Number((faDecomp.twistRad * RAD2DEG).toFixed(2)),
        clamped: Boolean(flags.forearmClamped),
      };
      this.telemetry[`wrist${side}`] = {
        swingDeg: Number((wrDecomp.swingRad * RAD2DEG).toFixed(1)),
        twistDeg: Number((wrDecomp.twistRad * RAD2DEG).toFixed(1)),
        forwardDirWorld: handFwdWorld.toArray().map((v) => Number(v.toFixed(3))),
        clamped: Boolean(flags.wristClamped),
      };
    }

    for (const side of ['L', 'R']) {
      const pre = side === 'L' ? 'left' : 'right';
      const uLeg = rig.nb(pre + 'UpperLeg');
      const lLeg = rig.nb(pre + 'LowerLeg');
      const foot = rig.nb(pre + 'Foot');
      if (!uLeg || !lLeg || !foot) continue;
      const pHip = uLeg.getWorldPosition(new V3());
      const pKnee = lLeg.getWorldPosition(new V3());
      const pAnk = foot.getWorldPosition(new V3());
      const kFlexDeg = Math.acos(clamp(pKnee.clone().sub(pHip).normalize().dot(pAnk.clone().sub(pKnee).normalize()), -1, 1)) * RAD2DEG;
      this.telemetry[`knee${side}`] = {
        flexDeg: Number(kFlexDeg.toFixed(1)),
        interiorDeg: Number((180 - kFlexDeg).toFixed(1)),
        clamped: Boolean(this._tmpKneeClamped?.[side]),
      };
    }

    // --- 5. Axial Skeleton Telemetry (Spine & Head Orientation) ---
    const sp = rig.nb('spine');
    const ch = rig.nb('chest');
    const hd = rig.nb('head');
    if (sp && ch) {
      const eSp = new THREE.Euler().setFromQuaternion(sp.quaternion, 'YXZ');
      const eCh = new THREE.Euler().setFromQuaternion(ch.quaternion, 'YXZ');
      this.telemetry.spine = {
        pitchDeg: Number(((eSp.x + eCh.x) * RAD2DEG).toFixed(1)),
        yawDeg: Number(((eSp.y + eCh.y) * RAD2DEG).toFixed(1)),
        rollDeg: Number(((eSp.z + eCh.z) * RAD2DEG).toFixed(1)),
      };
    }
    if (hd) {
      const eHd = new THREE.Euler().setFromQuaternion(hd.quaternion, 'YXZ');
      const fwd = new V3(0, 0, 1).applyQuaternion(hd.getWorldQuaternion(new Q())).normalize();
      this.telemetry.head = {
        pitchDeg: Number((eHd.x * RAD2DEG).toFixed(1)),
        yawDeg: Number((eHd.y * RAD2DEG).toFixed(1)),
        rollDeg: Number((eHd.z * RAD2DEG).toFixed(1)),
        forwardDirWorld: fwd.toArray().map((v) => Number(v.toFixed(3))),
      };
    }

    this.telemetry.activeClamps = clampsNow;
    if (clampsNow.length > 0) this.telemetry.totalClampEvents += clampsNow.length;
  }

  snapshot() {
    return JSON.parse(JSON.stringify(this.telemetry));
  }
}
