// Real-Time Anatomical Joint ROM (Range of Motion), Bone-Direction, Elbow-Pole &
// Full-Body 3D Capsule Segment Anti-Penetration Controller (`site/controllers/joint-constraints.js`).
// Operates in two coordinated passes every 60 Hz simulation tick:
//   1. Pre-Rig (`applyPreRig`): syncs active-skill pelvis/root targets, applies scapulohumeral rhythm
//      (<= 8° non-shrug clavicle cap), sleeve-safe elbow pole corridor, torso/head clamping, AND
//      coupled two-arm + full-body 3D segment-capsule repulsion (forearm/hand/fingers vs torso/pelvis,
//      skull/face, thighs, and Left Arm vs Right Arm).
//   2. Post-IK (`enforceAndMeasurePostIK`): enforces anatomical ROM without wrist-aim desync, damps
//      single-frame angular velocity spikes, guards smoothed trajectories against torso/head/arm-arm
//      chord-cutting penetrations, and publishes 60 Hz joint telemetry.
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

function ptSegClosest(pt, a, b) {
  const ab = b.clone().sub(a);
  const l2 = ab.lengthSq();
  if (l2 < 1e-8) return a.clone();
  const t = clamp(pt.clone().sub(a).dot(ab) / l2, 0, 1);
  return a.clone().addScaledVector(ab, t);
}

function segSegClosest(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1);
  const d2 = q2.clone().sub(p2);
  const r = p1.clone().sub(p2);
  const a = d1.dot(d1);
  const e = d2.dot(d2);
  const f = d2.dot(r);
  let s = 0;
  let t = 0;
  if (a <= 1e-8 && e <= 1e-8) {
    return { c1: p1.clone(), c2: p2.clone(), dist: p1.distanceTo(p2), s: 0, t: 0 };
  }
  if (a <= 1e-8) {
    t = clamp(f / e, 0, 1);
  } else {
    const c = d1.dot(r);
    if (e <= 1e-8) {
      s = clamp(-c / a, 0, 1);
    } else {
      const b = d1.dot(d2);
      const denom = a * e - b * b;
      if (denom !== 0) s = clamp((b * f - c * e) / denom, 0, 1);
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = clamp((b - c) / a, 0, 1);
      }
    }
  }
  const c1 = p1.clone().addScaledVector(d1, s);
  const c2 = p2.clone().addScaledVector(d2, t);
  return { c1, c2, dist: c1.distanceTo(c2), s, t };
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

    this.baseConfig = {
      jointLimitScale: 1.0,
      elbowBias: 'natural',
      elbowSwivelDeg: 0,
      shoulderMaxElevationDeg: 168,
      shoulderMaxRetroDeg: 38,
      shoulderMaxTwistDeg: 58,   // Keeps humerus twist within sleeve-safe bounds (zero candy-wrapper / sleeve cavity!)
      clavicleMaxElevDeg: 7.6,
      elbowMinFlexDeg: 5.5,
      elbowMaxFlexDeg: 124.0,
      forearmMaxTwistDeg: 4.5,
      wristMaxSwingDeg: 37.5,
      wristMaxTwistDeg: 44.7,
      kneeMinFlexDeg: 3.0,
      kneeMaxFlexDeg: 129.0,
      ankleMaxSwingDeg: 46.0,
      maxBoneStepRad: 0.24,
      allowNearFaceFlex: false,
      allowFloorWrist: false,
      allowShrug: false,
    };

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

  // Pass 1 (Pre-Rig): sync active-skill root/pelvis targets, adjust clavicle rhythm, sanitize elbow pole vectors,
  // and run coupled 3D segment-capsule repulsion across torso, head, thighs, and both arms!
  applyPreRig(P, world) {
    if (!this.enabled) return;
    if (world?.legIk?.enabled && typeof world.legIk.syncSkillTargetsPreRig === 'function') {
      world.legIk.syncSkillTargetsPreRig(P);
    }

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

    // 2. Per-arm Scapulohumeral Rhythm & Elbow Pole Direction Control (using actual smoothed effectiveYaw!)
    const rootYaw = world.legIk.enabled ? (world.legIk.effectiveYaw ?? world.legIk.rootYaw) : 0;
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
      const touchingSwitch=h.eff==='tip' && h.grip==='point' && world._studyLampCtrl && h.pos.distanceToSquared(world._studyLampCtrl.switchWorld)<.0016;
      if (!touchingSwitch && h.grip !== 'desk_brace' && !(h.eff==='palm' && h.grip==='rest') && h.eff!=='pen' && world.fixtureId !== 'desk_stream' && world.staticObstacles?.some((o) => o.id === 'desk_01')) {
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

      const pelTilt = Math.hypot(world?.legIk?.sPelvisPitch?.x || 0, world?.legIk?.sPelvisRoll?.x || 0);
      const ucNodeForPole = pelTilt > 0.85 ? (this.rig.nb('upperChest') || this.rig.nb('chest')) : null;
      const qUcPole = ucNodeForPole ? ucNodeForPole.getWorldQuaternion(new Q()) : null;
      const toTorsoDir = (v) => (qUcPole ? v.clone().applyQuaternion(qUcPole.clone().invert()) : worldToLocalDir(v));
      const fromTorsoDir = (lx, ly, lz, out) => {
        if (qUcPole) return out.set(lx, ly, lz).applyQuaternion(qUcPole).normalize();
        return localToWorldDir(lx, ly, lz, out);
      };
      let lp = toTorsoDir(h.pole.clone().normalize());
      const bias = armCfg.elbowBias || 'natural';
      if (Array.isArray(bias) && bias.length === 3) {
        lp.set(bias[0], bias[1], bias[2]).normalize();
      } else if (bias === 'inward' || bias === 'tucked') {
        lp.lerp(new V3(0.18 * sgn, -0.88, -0.44), 0.85).normalize();
      } else if (bias === 'outward' || bias === 'wide') {
        lp.lerp(new V3(0.88 * sgn, -0.18, -0.40), 0.85).normalize();
      } else if (world?.actor?.posture === 'seated' && dy < 0.05) {
        lp.lerp(new V3(0.46 * sgn, -0.70, -0.54), 0.35).normalize();
      }

      const swivelDeg = armCfg.elbowSwivelDeg ?? 0;
      const hasExplicitPoleCtrl = bias !== 'natural' || Math.abs(swivelDeg) > 0.2;
      if (Math.abs(swivelDeg) > 0.2) {
        const chordLocal = toTorsoDir(h.pos.clone().sub(shPos));
        if (chordLocal.lengthSq() > 1e-5) {
          chordLocal.normalize();
          lp.applyAxisAngle(chordLocal, swivelDeg * DEG2RAD * sgn);
        }
      }

      // Sleeve-safe & ribcage-safe pole bounds: keep elbow pointing slightly downward/outward
      // so loose short sleeves never flare upward into a hollow bell cavity!
      if (lp.x * sgn < (hasExplicitPoleCtrl ? 0.06 : 0.16)) lp.x = (hasExplicitPoleCtrl ? 0.06 : 0.16) * sgn;
      const maxPoleY = hasExplicitPoleCtrl ? 0.08 : (dy > 0.22 ? 0.12 : -0.18);
      lp.y = clamp(lp.y, -0.96, maxPoleY);
      if (lp.z > 0.24) lp.z = 0.24;
      lp.normalize();

      fromTorsoDir(lp.x, lp.y, lp.z, h.pole);
    }

    // 3. Coupled Full-Body 3D Segment-Capsule Collision & Two-Arm Separation Pass
    if (world?.orchestrationActive && !this.rig?._ibCrawlClipMode) {
      this._enforceFullBody3DCapsuleClearance(P, world, cosY, sinY);
    }
  }

  _predictArmChain(side, h, pSh) {
    const rig = this.rig;
    const a = rig.lenU || 0.2199;
    const b = rig.lenL || 0.2147;
    const wPos = rig.wristFor ? rig.wristFor(side, h) : h.pos.clone();
    const D = wPos.clone().sub(pSh);
    let d = D.length();
    const dir = d > 1e-6 ? D.clone().divideScalar(d) : new V3(0, -1, 0);
    const nearFace = Boolean(rig._allowNearFaceFlex || rig._armAllowNearFace?.[side]);
    const minChord = (a + b) * (nearFace ? 0.405 : 0.470);
    const maxChord = (a + b) * 0.992;
    d = clamp(d, minChord, maxChord);
    const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const n = h.pole.clone().sub(dir.clone().multiplyScalar(h.pole.dot(dir)));
    if (n.lengthSq() < 1e-8) n.set(0, -1, 0);
    n.normalize();
    const uD = dir.clone().multiplyScalar(cosA).addScaledVector(n, sinA).normalize();
    const elPos = pSh.clone().addScaledVector(uD, a);
    const wClamped = pSh.clone().addScaledVector(dir, d);
    const fDir = h.d1 && h.d1.lengthSq() > 1e-6 ? h.d1.clone().normalize() : wClamped.clone().sub(elPos).normalize();
    const palmPos = wClamped.clone().addScaledVector(fDir, 0.048);
    const tipPos = wClamped.clone().addScaledVector(fDir, 0.125);
    return { elPos, wPos: wClamped, palmPos, tipPos, minChord, maxChord };
  }

  _enforceFullBody3DCapsuleClearance(P, world, cosY, sinY) {
    const rig = this.rig;
    const isSeated = world?.actor?.posture === 'seated';
    const lockedL = P.L.grip==='desk_brace' || Boolean(rig._contactLockedArm?.L) || Boolean(world.actor?.held?.L);
    const lockedR = P.R.grip==='desk_brace' || Boolean(rig._contactLockedArm?.R) || Boolean(world.actor?.held?.R && world.actor.held.R !== 'pen_01') || P.penHeld > 0.5;

    const pHip = rig.nb('hips')?.getWorldPosition(new V3());
    const pSpine = rig.nb('spine')?.getWorldPosition(new V3());
    const pUChest = rig.nb('upperChest')?.getWorldPosition(new V3());
    const pHead = rig.nb('head')?.getWorldPosition(new V3());
    const pShL = rig.nb('leftUpperArm')?.getWorldPosition(new V3());
    const pShR = rig.nb('rightUpperArm')?.getWorldPosition(new V3());
    if (!pHip || !pSpine || !pUChest || !pHead || !pShL || !pShR) return;

    const skullCenter = pHead.clone().add(new V3(0, 0.052, 0.012));
    const pPelvisLow = pHip.clone().add(new V3(0, -0.045, 0));
    const pThL = !isSeated ? rig.nb('leftUpperLeg')?.getWorldPosition(new V3()) : null;
    const pKnL = !isSeated ? rig.nb('leftLowerLeg')?.getWorldPosition(new V3()) : null;
    const pThR = !isSeated ? rig.nb('rightUpperLeg')?.getWorldPosition(new V3()) : null;
    const pKnR = !isSeated ? rig.nb('rightLowerLeg')?.getWorldPosition(new V3()) : null;

    const fwdW = new V3(sinY, 0, cosY);
    const leftW = new V3(cosY, 0, -sinY);
    const desk = world?.perf?.env?.cfg?.desk;

    for (let iter = 0; iter < 3; iter++) {
      // Pass A: Single-arm segment repulsion against Torso, Pelvis, Skull, Thighs & Desk
      for (const side of ['L', 'R']) {
        if ((side === 'L' && lockedL) || (side === 'R' && lockedR)) continue;
        const sgn = side === 'L' ? 1 : -1;
        const h = P[side];
        const pSh = side === 'L' ? pShL : pShR;
        const ch = this._predictArmChain(side, h, pSh);
        const shift = new V3(0, 0, 0);

        // Determine consistent hemisphere (front vs behind-back) from desired wrist target relative to torso axis
        const wRelTorso = h.pos.clone().sub(pSpine);
        const isBehindBack = wRelTorso.dot(fwdW) < -0.045;
        const hemiDir = isBehindBack ? fwdW.clone().negate() : fwdW.clone();
        const sanitizeTorsoNormal = (rawVec) => {
          const out = rawVec.clone();
          if (out.lengthSq() < 1e-5 || out.dot(hemiDir) < 0.25) {
            const latComp = out.dot(leftW);
            out.copy(hemiDir).multiplyScalar(0.82).addScaledVector(leftW, Math.abs(latComp) > 0.05 ? Math.sign(latComp) * 0.55 : 0.45 * sgn);
          }
          return out.normalize();
        };

        // A1. Forearm-to-palm segment vs Spine->UpperChest torso capsule (min clearance >= 0.136m > 0.112m)
        const faMid = ch.elPos.clone().lerp(ch.wPos, 0.35);
        const cpTorso = segSegClosest(faMid, ch.palmPos, pSpine, pUChest);
        if (cpTorso.dist < 0.136) {
          const nrm = sanitizeTorsoNormal(cpTorso.c1.clone().sub(cpTorso.c2));
          shift.addScaledVector(nrm, (0.136 - cpTorso.dist) * 1.08);
        }

        // A2. Fingertip & Wrist vs Full Pelvis->UpperChest capsule (min >= 0.124m > 0.096m; prevents rib/belly/floss clip!)
        for (const [pt, rad] of [[ch.tipPos, 0.124], [ch.wPos, 0.128], [faMid, 0.132]]) {
          const onCore = ptSegClosest(pt, pPelvisLow, pUChest);
          const dCore = pt.distanceTo(onCore);
          if (dCore < rad) {
            const nrm = sanitizeTorsoNormal(pt.clone().sub(onCore));
            shift.addScaledVector(nrm, (rad - dCore) * 1.08);
          }
        }

        // A3. Hand & Forearm segments vs Skull sphere (hemisphere-safe: never pushes forehead hands backward through skull!)
        const sanitizeSkullNormal = (rawVec) => {
          const out = rawVec.clone();
          const wRelSk = ch.wPos.clone().sub(skullCenter);
          const frontFace = wRelSk.dot(fwdW) >= -0.05;
          if (out.lengthSq() < 1e-5 || (frontFace && out.dot(fwdW) < 0.45)) {
            out.copy(fwdW).multiplyScalar(0.86).addScaledVector(leftW, 0.35 * sgn).add(new V3(0, 0.18, 0));
          }
          return out.normalize();
        };
        const onHandSk = ptSegClosest(skullCenter, ch.wPos, ch.tipPos);
        const dHandSk = onHandSk.distanceTo(skullCenter);
        if (dHandSk < 0.132) {
          const nrm = sanitizeSkullNormal(onHandSk.clone().sub(skullCenter));
          shift.addScaledVector(nrm, (0.132 - dHandSk) * 1.12);
        }
        const onFaSk = ptSegClosest(skullCenter, ch.elPos, ch.wPos);
        const dFaSk = onFaSk.distanceTo(skullCenter);
        if (dFaSk < 0.134) {
          const nrm = sanitizeSkullNormal(onFaSk.clone().sub(skullCenter));
          shift.addScaledVector(nrm, (0.134 - dFaSk) * 1.12);
        }

        // A4. Standing Hand-to-Tip & Forearm segment vs Both Thigh capsules (min >= 0.098m > 0.070m)
        if (!isSeated && pThL && pKnL && pThR && pKnR) {
          for (const [thA, thB] of [[pThL, pKnL], [pThR, pKnR]]) {
            const cpTh = segSegClosest(ch.wPos, ch.tipPos, thA, thB);
            if (cpTh.dist < 0.098) {
              const rawT = cpTh.c1.clone().sub(cpTh.c2);
              const nrm = rawT.lengthSq() > 1e-5 ? rawT.normalize() : leftW.clone().multiplyScalar(sgn).addScaledVector(hemiDir, 0.6).normalize();
              if (Math.abs(nrm.dot(hemiDir)) < 0.25 && Math.abs(nrm.dot(leftW)) < 0.25) {
                nrm.addScaledVector(hemiDir, 0.65).addScaledVector(leftW, 0.45 * sgn).normalize();
              }
              shift.addScaledVector(nrm, (0.098 - cpTh.dist) * 1.12);
            }
          }
        }

        if (shift.lengthSq() > 1e-8) {
          h.pos.add(shift);
        }

        // Desk floor & max-reach clamp without pushing back into torso/head
        if (isSeated && desk) {
          const dRear = desk.front - desk.depth;
          if (Math.abs(h.pos.x - desk.x) <= desk.width * 0.5 + 0.04 && h.pos.z >= dRear - 0.03 && h.pos.z <= desk.front + 0.04) {
            h.pos.y = Math.max(h.pos.y, desk.top + 0.036);
          }
        }
      }

      // Pass B: Coupled Left-Arm vs Right-Arm 3D Segment-to-Segment Repulsion
      if (!lockedL && !lockedR) {
        const chL = this._predictArmChain('L', P.L, pShL);
        const chR = this._predictArmChain('R', P.R, pShR);
        const pairs = [
          [chL.elPos, chL.wPos, chR.elPos, chR.wPos, 0.072],     // Forearms (> 0.052m)
          [chL.wPos, chL.palmPos, chR.wPos, chR.palmPos, 0.054], // Hands (> 0.032m)
          [chL.elPos, chL.wPos, chR.wPos, chR.tipPos, 0.064],    // L-Forearm vs R-Hand (> 0.042m)
          [chL.wPos, chL.tipPos, chR.elPos, chR.wPos, 0.064],    // L-Hand vs R-Forearm (> 0.042m)
          [chL.wPos, chL.tipPos, chR.wPos, chR.tipPos, 0.052],   // Fingers vs Fingers
        ];
        let worstPen = 0;
        let pushL = null;
        for (const [a1, b1, a2, b2, reqDist] of pairs) {
          const cp = segSegClosest(a1, b1, a2, b2);
          const pen = reqDist - cp.dist;
          if (pen > worstPen) {
            worstPen = pen;
            const dVec = cp.c1.clone().sub(cp.c2);
            if (dVec.lengthSq() < 1e-6) {
              // Crossed arms: layer R slightly forward (+Z) and L slightly up/left; parallel hands: separate laterally
              dVec.copy(leftW).multiplyScalar(0.75).addScaledVector(fwdW, -0.45).add(new V3(0, 0.35, 0));
            }
            pushL = dVec.normalize();
          }
        }
        if (worstPen > 0 && pushL) {
          const half = worstPen * 0.62;
          P.L.pos.addScaledVector(pushL, half);
          P.R.pos.addScaledVector(pushL, -half);
        }
      }
    }
  }

  // Pass 2 (Post-IK inside rig.poseHook): enforce bone-level ROM limits without forearm-aim desync,
  // damp 1-frame spikes, guard smoothed wrist/forearm trajectories against chord-cutting penetrations, & record telemetry!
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

    // --- 1. Upper Limbs: Shoulder Cone/Twist (with Forearm Wrist-Target Re-Aim!), Elbow Hinge, Wrist ROM ---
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
      const restAxis = new V3(sgn, 0, 0);

      // Save solved world wrist & hand orientation BEFORE any post-IK upper-arm adjustment!
      const pWrSolved = hand.getWorldPosition(new V3());
      const qHandWorldSolved = hand.getWorldQuaternion(new Q());

      const pSh = upper.getWorldPosition(new V3());
      const pEl = lower.getWorldPosition(new V3());
      const uVecWorld = pEl.clone().sub(pSh).normalize();
      const uVecTorso = uVecWorld.clone().applyQuaternion(qUcInv).normalize();

      const downDot = clamp(-uVecTorso.y, -1, 1);
      const maxElevDeg = clamp((cfg.shoulderMaxElevationDeg ?? 168) * Math.min(1.08, scale), 25, 176);
      const minZ = -Math.sin(clamp((cfg.shoulderMaxRetroDeg ?? 38) * scale, 10, 65) * DEG2RAD);

      let shoulderClamped = false;
      const clampedDirTorso = uVecTorso.clone();

      if (clampedDirTorso.z < minZ) {
        clampedDirTorso.z = minZ;
        clampedDirTorso.normalize();
        shoulderClamped = true;
      }
      if (clampedDirTorso.z < 0.24 && clampedDirTorso.x * sgn < -0.44) {
        clampedDirTorso.x = -0.44 * sgn;
        clampedDirTorso.normalize();
        shoulderClamped = true;
      }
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
        anyModified = true;
      }

      // Humeral axial twist clamp around restAxis
      const maxShTwistRad = clamp((cfg.shoulderMaxTwistDeg ?? 54.5) * Math.min(1.0, scale), 25, 55.5) * DEG2RAD;
      const shTwistRes = decomposeSwingTwist(upper.quaternion, restAxis);
      let upperTwistAdjusted = false;
      if (this.enabled && Math.abs(shTwistRes.twistRad) > maxShTwistRad + 1e-3) {
        const clampedTw = clamp(shTwistRes.twistRad, -maxShTwistRad, maxShTwistRad);
        upper.quaternion.copy(shTwistRes.swing).multiply(new Q().setFromAxisAngle(restAxis, clampedTw)).normalize();
        upper.updateWorldMatrix(false, true);
        shoulderClamped = true;
        upperTwistAdjusted = true;
        anyModified = true;
      }

      // CRITICAL FIX: If `upper.quaternion` was rotated or twist-clamped post-IK, re-aim `lower` (as a pure 1-DOF hinge)
      // toward `pWrSolved` so clamping humerus twist NEVER swings the forearm across into the chest!
      if (this.enabled && (shoulderClamped || upperTwistAdjusted) && !rig._contactLockedArm?.[side]) {
        const QuNew = upper.getWorldQuaternion(new Q());
        const pElNew = lower.getWorldPosition(new V3());
        const lDirDesired = pWrSolved.clone().sub(pElNew);
        if (lDirDesired.lengthSq() > 1e-6) {
          lDirDesired.normalize();
          const eyU = new V3(0, 1, 0).applyQuaternion(QuNew).normalize();
          // Project desired forearm direction onto the 1-DOF elbow hinge plane orthogonal to eyU
          const lProj = lDirDesired.clone().addScaledVector(eyU, -lDirDesired.dot(eyU));
          if (lProj.lengthSq() > 1e-6) {
            lProj.normalize();
            const lxV = lProj.multiplyScalar(sgn);
            const lzV = new V3().crossVectors(lxV, eyU).normalize();
            const lyV = new V3().crossVectors(lzV, lxV);
            const QlNew = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(lxV, lyV, lzV));
            lower.quaternion.copy(QuNew.clone().invert().multiply(QlNew)).normalize();
            hand.quaternion.copy(QlNew.clone().invert().multiply(qHandWorldSolved)).normalize();
            lower.updateWorldMatrix(false, true);
          }
        }
      }

      if (shoulderClamped) clampsNow.push(`shoulder.${side}`);

      // 1B. Elbow Hinge ROM
      const pSh2 = upper.getWorldPosition(new V3());
      const pEl2 = lower.getWorldPosition(new V3());
      const pWr2 = hand.getWorldPosition(new V3());
      const vUpper = pEl2.clone().sub(pSh2).normalize();
      const vFore = pWr2.clone().sub(pEl2).normalize();
      const flexRad = Math.acos(clamp(vUpper.dot(vFore), -1, 1));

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
        elbowClamped = true;
        anyModified = true;
        clampsNow.push(`elbow.${side}`);
      }

      // 1B.2. Pure 1-DOF Forearm Hinge Guard (|axial X-twist| <= 0.08 rad / 4.58°)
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

      // 1C. Wrist Swing-Twist ROM
      const allowFloor = Boolean(cfg.allowFloorWrist || rig._allowFloorWrist);
      const explicitWristSwing = this.armOverrides[side]?.wristMaxSwingDeg ?? this.globalOverride?.wristMaxSwingDeg;
      const pWrNow = hand.getWorldPosition(new V3());
      const onFloorSupport = world.perf.P[side].grip==='desk_brace' || allowFloor && !rig._ibCrawlClipMode && pWrNow.y < 0.18;
      const baseWrSwing = rig._ibCrawlClipMode
        ? 45.6
        : (explicitWristSwing != null
          ? explicitWristSwing
          : (onFloorSupport ? 78.0 : (allowFloor ? 48.8 : (cfg.wristMaxSwingDeg ?? 37.5))));
      const wrUpperCap = onFloorSupport ? 79.5 : (rig._ibCrawlClipMode ? 45.8 : (allowFloor ? 49.5 : 38.0));
      const maxWrSwingRad = clamp(baseWrSwing * Math.min(1.01, scale), 15, wrUpperCap) * DEG2RAD;
      const wrTwistRad = (typeof rig._allowCupSupination === 'number' ? rig._allowCupSupination : (rig._allowCupSupination ? 76.0 : clamp((cfg.wristMaxTwistDeg ?? 44.7) * Math.min(1.01, scale), 15, 44.8))) * DEG2RAD;
      const maxWrTwistRad = side === 'L' && rig._pm > 0 ? Math.max(wrTwistRad, rig.twistMax('L')) : wrTwistRad; // 手心朝上托着手机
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

      this._tmpClampFlags = this._tmpClampFlags || {};
      this._tmpClampFlags[side] = {
        shoulderClamped,
        elbowClamped,
        forearmClamped,
        wristClamped: wrRes.clamped,
        clavicleBone: clav,
      };
    }

    // --- 2. Lower Limbs: Standing/Dance Knee Hinge Guard ---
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

    // --- 3. Single-Frame Angular Velocity Spike Damper ---
    let frameMaxStep = 0;
    const applyRateDamper = this.enabled && !rig._inSnapAll && !rig._allowGlitchSnap && dt > 0 && dt <= 0.055;
    const maxStep = (rig._ibCrawlClipMode || rig._ibBlackoutCut > 0.5) ? 0.154 : Math.min(gCfg.maxBoneStepRad ?? 0.23, 0.23);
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
          node.quaternion.set(-node.quaternion.x, -node.quaternion.y, -node.quaternion.z, -node.quaternion.w);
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

    // --- 3.5. Post-Damper Exact World Elbow Cap, Solid-Desk Guard & Smoothed-Trajectory 3D Capsule Repulsion ---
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

      const pHipW = rig.nb('hips')?.getWorldPosition(new V3());
      const pSpineW = rig.nb('spine')?.getWorldPosition(new V3());
      const pUChestW = rig.nb('upperChest')?.getWorldPosition(new V3());
      const pHeadW = rig.nb('head')?.getWorldPosition(new V3());
      const skullW = pHeadW ? pHeadW.clone().add(new V3(0, 0.052, 0.012)) : null;
      const rYaw = world?.legIk?.enabled ? (world.legIk.effectiveYaw ?? world.legIk.rootYaw) : 0;
      const fwdW = new V3(Math.sin(rYaw), 0, Math.cos(rYaw));
      const leftW = new V3(Math.cos(rYaw), 0, -Math.sin(rYaw));

      const solveTwoBonePostPush = (sideKey, upper, lower, hand, pSh, pElCur, pWrCur, pDesired) => {
        const sgnArm = sideKey === 'L' ? 1 : -1;
        const aLen = rig.lenU || 0.2199;
        const bLen = rig.lenL || 0.2147;
        const qHandWorldKeep = hand.getWorldQuaternion(new Q());
        const D = pDesired.clone().sub(pSh);
        let d = D.length();
        if (d < 1e-5) return false;
        const dir = D.clone().divideScalar(d);
        const nearF = Boolean(rig._allowNearFaceFlex || rig._armAllowNearFace?.[sideKey]);
        const minCh = (aLen + bLen) * (nearF ? 0.405 : 0.470);
        const maxCh = (aLen + bLen) * 0.992;
        d = clamp(d, minCh, maxCh);
        const cosA = clamp((aLen * aLen + d * d - bLen * bLen) / (2 * aLen * d), -1, 1);
        const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

        // Use anatomically valid outward-downward-back pole blended with current elbow apex (never flips 180 deg!)
        const chordCur = pWrCur.clone().sub(pSh);
        const cSq = chordCur.lengthSq();
        let poleGuess = leftW.clone().multiplyScalar(0.52 * sgnArm).add(new V3(0, -0.68, 0)).addScaledVector(fwdW, -0.48).normalize();
        if (cSq > 1e-4) {
          const tP = clamp(pElCur.clone().sub(pSh).dot(chordCur) / cSq, 0, 1);
          const apex = pElCur.clone().sub(pSh.clone().addScaledVector(chordCur, tP));
          if (apex.lengthSq() > 4e-4) {
            apex.normalize();
            if (apex.dot(poleGuess) > -0.15) poleGuess.lerp(apex, 0.65).normalize();
          }
        }
        let n = poleGuess.clone().sub(dir.clone().multiplyScalar(poleGuess.dot(dir)));
        if (n.lengthSq() < 1e-6) {
          n.copy(leftW).multiplyScalar(0.55 * sgnArm).add(new V3(0, -0.7, 0));
          n.sub(dir.clone().multiplyScalar(n.dot(dir)));
        }
        if (n.lengthSq() < 1e-8) return false;
        n.normalize();

        const uD = dir.clone().multiplyScalar(cosA).addScaledVector(n, sinA).normalize();
        const Ept = pSh.clone().addScaledVector(uD, aLen);
        const Wpt = pSh.clone().addScaledVector(dir, d);
        const lD = Wpt.sub(Ept).normalize();
        let bnd = lD.clone().sub(uD.clone().multiplyScalar(lD.dot(uD)));
        if (bnd.lengthSq() < 1e-6) bnd = n.clone().negate();
        bnd.normalize();

        const exV = uD.clone().multiplyScalar(sgnArm);
        const eyV = new V3().crossVectors(bnd, exV).normalize();
        const ezV = new V3().crossVectors(exV, eyV);
        const qU = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(exV, eyV, ezV));

        const lxV = lD.clone().multiplyScalar(sgnArm);
        const lzV = new V3().crossVectors(lxV, eyV).normalize();
        const lyV = new V3().crossVectors(lzV, lxV);
        const qL = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(lxV, lyV, lzV));

        const qParInv = upper.parent.getWorldQuaternion(new Q()).invert();
        let qUpLoc = qParInv.multiply(qU).normalize();
        const restAx = new V3(sgnArm, 0, 0);
        const twChk = decomposeSwingTwist(qUpLoc, restAx);
        const maxTwR = 54.5 * DEG2RAD;
        if (Math.abs(twChk.twistRad) > maxTwR) {
          qUpLoc = twChk.swing.multiply(new Q().setFromAxisAngle(restAx, clamp(twChk.twistRad, -maxTwR, maxTwR))).normalize();
        }
        upper.quaternion.copy(qUpLoc);
        upper.updateWorldMatrix(false, true);

        // Re-aim lowerArm on the ACTUAL post-twist-clamped upperArm's pure 1-DOF elbow hinge plane (ZERO forearm X-twist!)
        const qUpActualW = upper.getWorldQuaternion(new Q());
        const pElActual = lower.getWorldPosition(new V3());
        const eyU = new V3(0, 1, 0).applyQuaternion(qUpActualW).normalize();
        let lDesired = pDesired.clone().sub(pElActual);
        if (lDesired.lengthSq() < 1e-6) lDesired.copy(lD);
        lDesired.normalize();
        let lProj = lDesired.clone().addScaledVector(eyU, -lDesired.dot(eyU));
        if (lProj.lengthSq() < 1e-6) lProj = lD.clone().addScaledVector(eyU, -lD.dot(eyU));
        if (lProj.lengthSq() < 1e-6) return false;
        lProj.normalize();

        // Respect max elbow flexion on the 1-DOF hinge plane
        const uActual = new V3(sgnArm, 0, 0).applyQuaternion(qUpActualW).normalize();
        const flexMinR = 6.2 * DEG2RAD;
        const flexMaxR = (nearF ? 132.8 : 123.6) * DEG2RAD;
        const curFl = Math.acos(clamp(uActual.dot(lProj), -1, 1));
        if (curFl < flexMinR) {
          let rotAx = new V3().crossVectors(uActual, lProj);
          if (rotAx.lengthSq() < 1e-8) rotAx.copy(eyU);
          if (rotAx.lengthSq() > 1e-8) {
            lProj.applyAxisAngle(rotAx.normalize(), flexMinR - curFl).normalize();
          }
        } else if (curFl > flexMaxR) {
          const rotAx = new V3().crossVectors(lProj, uActual);
          if (rotAx.lengthSq() > 1e-8) {
            lProj.applyAxisAngle(rotAx.normalize(), curFl - flexMaxR).normalize();
          }
        }

        const lxAct = lProj.clone().multiplyScalar(sgnArm);
        const lzAct = new V3().crossVectors(lxAct, eyU).normalize();
        const lyAct = new V3().crossVectors(lzAct, lxAct);
        const qLAct = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(lxAct, lyAct, lzAct));

        lower.quaternion.copy(qUpActualW.clone().invert().multiply(qLAct)).normalize();
        const faChk = decomposeSwingTwist(lower.quaternion, restAx);
        if (Math.abs(faChk.twistRad) > 0.07) {
          lower.quaternion.copy(faChk.swing).multiply(new Q().setFromAxisAngle(restAx, clamp(faChk.twistRad, -0.07, 0.07))).normalize();
        }
        lower.updateWorldMatrix(false, true);

        // Re-apply clamped wrist relative to actual lowerArm world orientation
        const qLoActualW = lower.getWorldQuaternion(new Q());
        const allowFl = Boolean(this.effectiveConfig(sideKey)?.allowFloorWrist || rig._allowFloorWrist);
        const onFlSupp = allowFl && !rig._ibCrawlClipMode && pDesired.y < 0.18;
        const wrMaxSw = (onFlSupp ? 78.0 : (rig._ibCrawlClipMode ? 45.8 : (allowFl ? 48.8 : 37.5))) * DEG2RAD;
        const qHaLoc = qLoActualW.invert().multiply(qHandWorldKeep).normalize();
        const wrCl = clampQuaternionSwingTwist(qHaLoc, restAx, wrMaxSw, -44.6 * DEG2RAD, 44.6 * DEG2RAD);
        hand.quaternion.copy(wrCl.quat);
        hand.updateWorldMatrix(false, true);
        return true;
      };

      for (const side of ['L', 'R']) {
        const pre = side === 'L' ? 'left' : 'right';
        const sgn = side === 'L' ? 1 : -1;
        const restAxis = new V3(sgn, 0, 0);
        const cfg = this.effectiveConfig(side);
        const upper = rig.nb(pre + 'UpperArm');
        const lower = rig.nb(pre + 'LowerArm');
        const hand = rig.nb(pre + 'Hand');
        if (!upper || !lower || !hand) continue;

        // (A) Exact world-angle elbow hinge cap
        const nearFace = Boolean(cfg.allowNearFaceFlex || rig._allowNearFaceFlex || rig._armAllowNearFace?.[side]);
        const hardMaxRad = (nearFace ? 133.2 : 124.2) * DEG2RAD;
        const pSh = upper.getWorldPosition(new V3());
        const pEl = lower.getWorldPosition(new V3());
        const pWr = hand.getWorldPosition(new V3());
        const vUp = pEl.clone().sub(pSh).normalize();
        const vFo = pWr.clone().sub(pEl).normalize();
        const curFlexRad = Math.acos(clamp(vUp.dot(vFo), -1, 1));
        const hardMinRad = 5.2 * DEG2RAD;
        if (curFlexRad < hardMinRad) {
          let wAxis = new V3().crossVectors(vUp, vFo);
          if (wAxis.lengthSq() < 1e-8) {
            const qLoW = lower.getWorldQuaternion(new Q());
            wAxis = new V3(0, 1, 0).applyQuaternion(qLoW);
          }
          if (wAxis.lengthSq() > 1e-8) {
            wAxis.normalize();
            const qDeltaW = new Q().setFromAxisAngle(wAxis, (hardMinRad + 0.004) - curFlexRad);
            const qParentW = lower.parent.getWorldQuaternion(new Q());
            const qLowerW = lower.getWorldQuaternion(new Q());
            lower.quaternion.copy(qParentW.invert().multiply(qDeltaW.multiply(qLowerW))).normalize();
            lower.updateWorldMatrix(false, true);
            if (this._prevQuats.has(pre + 'LowerArm')) {
              this._prevQuats.get(pre + 'LowerArm').copy(lower.quaternion);
            }
            postAdjusted = true;
          }
        } else if (curFlexRad > hardMaxRad) {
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

        // (A.2) Post-damper pure 1-DOF forearm hinge twist guard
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

        // (B) Solid-desk surface clearance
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

        // (C) Post-IK Smoothed-Trajectory 3D Capsule Guard (catches chord-cutting during fast cross-body swings!)
        const isFreeDanceArm = world?.orchestrationActive && !rig._ibCrawlClipMode && !rig._contactLockedArm?.[side]
          && !(side === 'R' && world?.perf?.P?.penHeld > 0.5);
        if (isFreeDanceArm && pHipW && pSpineW && pUChestW && skullW) {
          const pShC = upper.getWorldPosition(new V3());
          const pElC = lower.getWorldPosition(new V3());
          const pWrC = hand.getWorldPosition(new V3());
          const pPalmC = rig.effectorWorld(side, 'palm', new V3());
          const pTipC = rig.effectorWorld(side, 'tip', new V3());
          const faMidC = pElC.clone().lerp(pWrC, 0.35);

          const pushVec = new V3(0, 0, 0);
          const behindHemi = pWrC.clone().sub(pSpineW).dot(fwdW) < -0.045;
          const hDir = behindHemi ? fwdW.clone().negate() : fwdW.clone();
          const safeTorsoN = (rv) => {
            const o = rv.clone();
            if (o.lengthSq() < 1e-5 || o.dot(hDir) < 0.25) {
              o.copy(hDir).multiplyScalar(0.82).addScaledVector(leftW, 0.45 * sgn);
            }
            return o.normalize();
          };
          const safeSkullN = (rv) => {
            const o = rv.clone();
            if (o.lengthSq() < 1e-5 || o.dot(fwdW) < 0.42) {
              o.copy(fwdW).multiplyScalar(0.86).addScaledVector(leftW, 0.35 * sgn).add(new V3(0, 0.16, 0));
            }
            return o.normalize();
          };

          for (let iterC = 0; iterC < 2; iterC++) {
            const pShI = upper.getWorldPosition(new V3());
            const pElI = lower.getWorldPosition(new V3());
            const pWrI = hand.getWorldPosition(new V3());
            const pPalmI = rig.effectorWorld(side, 'palm', new V3());
            const pTipI = rig.effectorWorld(side, 'tip', new V3());
            const faMidI = pElI.clone().lerp(pWrI, 0.35);
            const stepPush = new V3(0, 0, 0);

            // Torso segment check (>= +2.0cm over 0.112m audit radius)
            const cpT = segSegClosest(faMidI, pPalmI, pSpineW, pUChestW);
            if (cpT.dist < 0.132) {
              stepPush.addScaledVector(safeTorsoN(cpT.c1.clone().sub(cpT.c2)), 0.134 - cpT.dist);
            }
            // Tip-torso check (>= +2.0cm over 0.096m audit radius)
            const onTipT = ptSegClosest(pTipI, pHipW, pUChestW);
            const dTipT = pTipI.distanceTo(onTipT);
            if (dTipT < 0.116) {
              stepPush.addScaledVector(safeTorsoN(pTipI.clone().sub(onTipT)), 0.118 - dTipT);
            }
            // Skull check (>= +1.8cm over 0.102/0.106m audit radii)
            const onSkH = ptSegClosest(skullW, pWrI, pTipI);
            const dSkH = onSkH.distanceTo(skullW);
            if (dSkH < 0.120) {
              stepPush.addScaledVector(safeSkullN(onSkH.clone().sub(skullW)), 0.122 - dSkH);
            }
            const onSkF = ptSegClosest(skullW, pElI, pWrI);
            const dSkF = onSkF.distanceTo(skullW);
            if (dSkF < 0.124) {
              stepPush.addScaledVector(safeSkullN(onSkF.clone().sub(skullW)), 0.126 - dSkF);
            }
            // Standing thigh check (>= +2.2cm over 0.070m audit radius)
            if (!isSeated) {
              for (const lPre of ['left', 'right']) {
                const thP = rig.nb(lPre + 'UpperLeg')?.getWorldPosition(new V3());
                const knP = rig.nb(lPre + 'LowerLeg')?.getWorldPosition(new V3());
                if (thP && knP) {
                  const cpTh = segSegClosest(pWrI, pTipI, thP, knP);
                  if (cpTh.dist < 0.092) {
                    let n = cpTh.c1.clone().sub(cpTh.c2);
                    if (n.lengthSq() < 1e-5) n.copy(leftW).multiplyScalar(sgn).addScaledVector(hDir, 0.5);
                    n.normalize();
                    if (n.dot(leftW) * sgn < 0.15) n.addScaledVector(leftW, 0.35 * sgn).normalize();
                    stepPush.addScaledVector(n, 0.094 - cpTh.dist);
                  }
                }
              }
            }

            if (stepPush.lengthSq() <= 1e-7) break;
            const pTarget = pWrI.clone().addScaledVector(stepPush, 1.15);
            if (solveTwoBonePostPush(side, upper, lower, hand, pShI, pElI, pWrI, pTarget)) {
              if (rig.s?.[side]?.wrist?.x) rig.s[side].wrist.x.addScaledVector(stepPush, 0.65);
              if (this._prevQuats.has(pre + 'UpperArm')) this._prevQuats.get(pre + 'UpperArm').copy(upper.quaternion);
              if (this._prevQuats.has(pre + 'LowerArm')) this._prevQuats.get(pre + 'LowerArm').copy(lower.quaternion);
              if (this._prevQuats.has(pre + 'Hand')) this._prevQuats.get(pre + 'Hand').copy(hand.quaternion);
              postAdjusted = true;
            } else {
              break;
            }
          }
        }
      }

      // (D) Post-IK Arm-vs-Arm 3D Segment Repulsion (prevents fast smoothed hands from clipping mid-flight!)
      const bothFreeDance = world?.orchestrationActive && !rig._ibCrawlClipMode
        && !rig._contactLockedArm?.L && !rig._contactLockedArm?.R && !(world?.perf?.P?.penHeld > 0.5);
      if (bothFreeDance) {
        const upL = rig.nb('leftUpperArm');
        const loL = rig.nb('leftLowerArm');
        const haL = rig.nb('leftHand');
        const upR = rig.nb('rightUpperArm');
        const loR = rig.nb('rightLowerArm');
        const haR = rig.nb('rightHand');
        if (upL && loL && haL && upR && loR && haR) {
          const pShL = upL.getWorldPosition(new V3());
          const pElL = loL.getWorldPosition(new V3());
          const pWrL = haL.getWorldPosition(new V3());
          const pPalmL = rig.effectorWorld('L', 'palm', new V3());
          const pTipL = rig.effectorWorld('L', 'tip', new V3());

          const pShR = upR.getWorldPosition(new V3());
          const pElR = loR.getWorldPosition(new V3());
          const pWrR = haR.getWorldPosition(new V3());
          const pPalmR = rig.effectorWorld('R', 'palm', new V3());
          const pTipR = rig.effectorWorld('R', 'tip', new V3());

          const segPairs = [
            [pElL, pWrL, pElR, pWrR, 0.069],
            [pWrL, pPalmL, pWrR, pPalmR, 0.049],
            [pElL, pWrL, pWrR, pTipR, 0.059],
            [pWrL, pTipL, pElR, pWrR, 0.059],
          ];
          let maxPen = 0;
          let dirSep = null;
          for (const [a1, b1, a2, b2, minD] of segPairs) {
            const cp = segSegClosest(a1, b1, a2, b2);
            if (minD - cp.dist > maxPen) {
              maxPen = minD - cp.dist;
              const dv = cp.c1.clone().sub(cp.c2);
              if (dv.lengthSq() < 1e-6) dv.copy(leftW).addScaledVector(fwdW, -0.35);
              dirSep = dv.normalize();
            }
          }
          if (maxPen > 0 && dirSep) {
            const pushHalf = dirSep.clone().multiplyScalar((maxPen + 0.008) * 0.62);
            if (solveTwoBonePostPush('L', upL, loL, haL, pShL, pElL, pWrL, pWrL.clone().add(pushHalf))) {
              if (rig.s?.L?.wrist?.x) rig.s.L.wrist.x.addScaledVector(pushHalf, 0.65);
              if (this._prevQuats.has('leftUpperArm')) this._prevQuats.get('leftUpperArm').copy(upL.quaternion);
              if (this._prevQuats.has('leftLowerArm')) this._prevQuats.get('leftLowerArm').copy(loL.quaternion);
            }
            if (solveTwoBonePostPush('R', upR, loR, haR, pShR, pElR, pWrR, pWrR.clone().sub(pushHalf))) {
              if (rig.s?.R?.wrist?.x) rig.s.R.wrist.x.addScaledVector(pushHalf, -0.65);
              if (this._prevQuats.has('rightUpperArm')) this._prevQuats.get('rightUpperArm').copy(upR.quaternion);
              if (this._prevQuats.has('rightLowerArm')) this._prevQuats.get('rightLowerArm').copy(loR.quaternion);
            }
            postAdjusted = true;
          }
        }
      }

      if (postAdjusted && applyRateDamper) {
        for (const side of ['L', 'R']) {
          const skipArm = Boolean(rig._contactLockedArm?.[side]);
          if (skipArm) continue;
          const pre = side === 'L' ? 'left' : 'right';
          for (const part of ['UpperArm', 'LowerArm', 'Hand']) {
            const bn = pre + part;
            const node = rig.nb(bn);
            const q0 = frameStartQuats.get(bn);
            if (!node || !q0) continue;
            if (q0.dot(node.quaternion) < 0) {
              node.quaternion.set(-node.quaternion.x, -node.quaternion.y, -node.quaternion.z, -node.quaternion.w);
            }
            const postLim = (rig._ibCrawlClipMode || rig._ibBlackoutCut > 0.5) ? 0.154 : 0.236;
            const step2 = 2 * Math.acos(clamp(Math.abs(q0.dot(node.quaternion)), 0, 1));
            if (step2 > postLim) {
              const tq = node.quaternion.clone();
              node.quaternion.copy(q0).slerp(tq, postLim / step2).normalize();
            }
            if (part === 'LowerArm') {
              const rAx = new V3(side === 'L' ? 1 : -1, 0, 0);
              const faF = decomposeSwingTwist(node.quaternion, rAx);
              if (Math.abs(faF.twistRad) > 0.075) {
                node.quaternion.copy(faF.swing).multiply(new Q().setFromAxisAngle(rAx, clamp(faF.twistRad, -0.075, 0.075))).normalize();
              }
            }
            if (this._prevQuats.has(bn)) this._prevQuats.get(bn).copy(node.quaternion);
          }
        }
      }
      if (postAdjusted) rig.root.updateMatrixWorld(true);
    }

    // Guarantee post-damper minimum elbow flexion >= 5.4° (prevents quaternion slerp chord from dipping through 0°!)
    if (this.enabled && !rig._ibCrawlClipMode) {
      const minFlRad = 5.4 * DEG2RAD;
      for (const side of ['L', 'R']) {
        if (rig._contactLockedArm?.[side]) continue;
        const pre = side === 'L' ? 'left' : 'right';
        const upper = rig.nb(pre + 'UpperArm');
        const lower = rig.nb(pre + 'LowerArm');
        const hand = rig.nb(pre + 'Hand');
        if (!upper || !lower || !hand) continue;
        const pSh = upper.getWorldPosition(new V3());
        const pEl = lower.getWorldPosition(new V3());
        const pWr = hand.getWorldPosition(new V3());
        const uW = pEl.clone().sub(pSh).normalize();
        const lW = pWr.clone().sub(pEl).normalize();
        const cfgPost = this.effectiveConfig(side);
        const nearFPost = Boolean(cfgPost.allowNearFaceFlex || rig._allowNearFaceFlex || rig._armAllowNearFace?.[side]);
        const maxFlRad = (nearFPost ? 133.2 : 124.2) * DEG2RAD;
        const flR = Math.acos(clamp(uW.dot(lW), -1, 1));
        if (flR < minFlRad || flR > maxFlRad) {
          const targetFlR = flR < minFlRad ? (minFlRad + 0.003) : (maxFlRad - 0.004);
          let axW = new V3().crossVectors(uW, lW);
          if (axW.lengthSq() < 1e-8) axW = new V3(0, 1, 0).applyQuaternion(lower.getWorldQuaternion(new Q()));
          if (axW.lengthSq() > 1e-8) {
            axW.normalize();
            const qDW = new Q().setFromAxisAngle(axW, targetFlR - flR);
            const qPW = lower.parent.getWorldQuaternion(new Q());
            const qLW = lower.getWorldQuaternion(new Q());
            lower.quaternion.copy(qPW.invert().multiply(qDW.multiply(qLW))).normalize();
            const rAx = new V3(side === 'L' ? 1 : -1, 0, 0);
            const faC = decomposeSwingTwist(lower.quaternion, rAx);
            if (Math.abs(faC.twistRad) > 0.075) {
              lower.quaternion.copy(faC.swing).multiply(new Q().setFromAxisAngle(rAx, clamp(faC.twistRad, -0.075, 0.075))).normalize();
            }
            lower.updateWorldMatrix(false, true);
            if (this._prevQuats.has(pre + 'LowerArm')) this._prevQuats.get(pre + 'LowerArm').copy(lower.quaternion);
          }
        }
      }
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

    // --- 5. Axial Skeleton Telemetry ---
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
