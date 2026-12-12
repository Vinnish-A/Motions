// Real-Time Anatomical Joint ROM (Range of Motion), Bone-Direction & Elbow-Pole Controller.
// Operates in two coordinated passes every 60 Hz simulation tick:
//   1. Pre-Rig (`applyPreRig`): applies scapulohumeral rhythm, elbow pole-vector bias/swivel &
//      ribcage/overhead sector guards, and torso/head target clamping.
//   2. Post-IK (`enforceAndMeasurePostIK`): decomposes actual solved VRM bone quaternions via
//      swing-twist / anatomical cone projection (shoulder elevation/azimuth/twist, elbow hinge,
//      wrist swing/twist, knee hinge, ankle swing), clamps out-of-range rotations in place,
//      and publishes observed bone directions & joint angles in degrees.
import * as THREE from 'three';
import { DEFAULT_JOINT_LIMITS } from '../orchestration/body-profile.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const RAD2DEG = 180 / Math.PI;
const DEG2RAD = Math.PI / 180;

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

    // Default anatomical & dynamic limits (customizable live or per-plan/node/skill)
    this.baseConfig = {
      jointLimitScale: 1.0,
      elbowBias: 'natural',      // 'natural' | 'inward' | 'tucked' | 'outward' | 'wide' | [x,y,z]
      elbowSwivelDeg: 0,         // [-45 .. +60] deg swivel around shoulder->hand chord
      shoulderMaxElevationDeg: 168,
      shoulderMaxRetroDeg: 34,   // backward hyper-extension behind torso plane
      shoulderMaxTwistDeg: 86,
      elbowMinFlexDeg: 3.0,      // prevents 0-deg snap / hyper-extension
      elbowMaxFlexDeg: 146.0,
      wristMaxSwingDeg: 68.0,
      wristMaxTwistDeg: 88.0,
      kneeMinFlexDeg: 2.0,
      kneeMaxFlexDeg: 142.0,
      ankleMaxSwingDeg: 48.0,
    };

    // Temporary per-arm / per-skill overrides merged during active skill execution
    this.armOverrides = { L: null, R: null };
    this.globalOverride = null;

    this.telemetry = {
      shoulderL: { elevationDeg: 0, azimuthDeg: 0, twistDeg: 0, dirWorld: [0, -1, 0], clamped: false },
      shoulderR: { elevationDeg: 0, azimuthDeg: 0, twistDeg: 0, dirWorld: [0, -1, 0], clamped: false },
      elbowL: { flexDeg: 0, poleDirWorld: [0, 0, -1], clamped: false },
      elbowR: { flexDeg: 0, poleDirWorld: [0, 0, -1], clamped: false },
      wristL: { swingDeg: 0, twistDeg: 0, forwardDirWorld: [0, -1, 0], clamped: false },
      wristR: { swingDeg: 0, twistDeg: 0, forwardDirWorld: [0, -1, 0], clamped: false },
      kneeL: { flexDeg: 0, clamped: false },
      kneeR: { flexDeg: 0, clamped: false },
      spine: { pitchDeg: 0, yawDeg: 0, rollDeg: 0 },
      head: { pitchDeg: 0, yawDeg: 0, rollDeg: 0, forwardDirWorld: [0, 0, 1] },
      activeClamps: [],
      totalClampEvents: 0,
      maxViolationPreventedDeg: 0,
    };
  }

  resetStats() {
    this.armOverrides.L = null;
    this.armOverrides.R = null;
    this.globalOverride = null;
    this.telemetry.activeClamps = [];
    this.telemetry.totalClampEvents = 0;
    this.telemetry.maxViolationPreventedDeg = 0;
  }

  effectiveConfig(side = null, extra = null) {
    const cfg = { ...this.baseConfig };
    if (this.globalOverride) Object.assign(cfg, this.globalOverride);
    if (side && this.armOverrides[side]) Object.assign(cfg, this.armOverrides[side]);
    if (extra) Object.assign(cfg, extra);
    return cfg;
  }

  // Pass 1 (Pre-Rig): adjust clavicle rhythm, sanitize/bias elbow pole vectors, and clamp torso/neck inputs.
  applyPreRig(P, world) {
    if (!this.enabled) return;
    const gCfg = this.effectiveConfig();
    const scale = clamp(gCfg.jointLimitScale ?? 1.0, 0.35, 1.35);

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
      const armCfg = this.effectiveConfig(side);
      const armScale = clamp(armCfg.jointLimitScale ?? scale, 0.35, 1.35);
      const h = P[side];
      if (world.fixtureId !== 'desk_stream' && world.staticObstacles?.some((o) => o.id === 'desk_01')) {
        const d = world.perf.env.cfg.desk;
        const dRear = d.front - d.depth;
        const curW = this.rig.s?.[side]?.wrist?.x;
        const overTarget = Math.abs(h.pos.x - d.x) < d.width * 0.5 + 0.03 && h.pos.z > dRear - 0.03 && h.pos.z < d.front + 0.03;
        const crossingRear = curW && ((curW.z <= dRear + 0.02 && h.pos.z > dRear) || (curW.z > dRear && h.pos.z <= dRear + 0.02))
          && Math.abs(curW.x - d.x) < d.width * 0.5 + 0.04;
        if ((overTarget && h.pos.y > d.top - 0.18 && h.pos.y < d.top + 0.032) || (crossingRear && h.pos.y < d.top + 0.055)) {
          h.pos.y = d.top + 0.052;
          if (!h.hl || h.hl > 0.045) h.hl = 0.04;
        }
      }
      const shBone = this.rig.nb((side === 'L' ? 'left' : 'right') + 'UpperArm');
      const shPos = shBone ? shBone.getWorldPosition(new V3()) : new V3(0.11 * sgn, 1.25, 0);

      // Scapulohumeral rhythm: gently elevate clavicle when target rises toward/above shoulder height,
      // but cap shrug when shoulderMaxElevationDeg is restricted (< 100 deg).
      const elevCapFactor = clamp((armCfg.shoulderMaxElevationDeg ?? 168) / 140, 0.25, 1.15);
      const dy = h.pos.y - shPos.y;
      if (dy > -0.04) {
        const rhythm = clamp((dy + 0.04) / 0.32, 0, 1) * 0.16 * elevCapFactor;
        if (side === 'L') P.shL.x = Math.max(P.shL.x, rhythm);
        else P.shR.x = Math.max(P.shR.x, rhythm);
      }

      const sl = DEFAULT_JOINT_LIMITS.shoulder;
      const shVec = side === 'L' ? P.shL : P.shR;
      shVec.x = clamp(shVec.x, sl.elevate[0] * armScale, sl.elevate[1] * armScale * elevCapFactor);
      shVec.y = clamp(shVec.y, sl.protract[0] * armScale, sl.protract[1] * armScale);

      // Elbow pole vector direction bias + anatomical sector clamp!
      let lp = worldToLocalDir(h.pole.clone().normalize());
      const bias = armCfg.elbowBias || 'natural';
      if (Array.isArray(bias) && bias.length === 3) {
        lp.set(bias[0], bias[1], bias[2]).normalize();
      } else if (bias === 'inward' || bias === 'tucked') {
        lp.lerp(new V3(0.24 * sgn, -0.78, -0.58), 0.72).normalize();
      } else if (bias === 'outward' || bias === 'wide') {
        lp.lerp(new V3(0.92 * sgn, -0.14, -0.35), 0.78).normalize();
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
      // Left elbow (`sgn = +1`) must stay on `+X` lateral side (`>= 0.14`), right elbow on `-X` (`<= -0.14`),
      // and never flip inverted above `y = +0.42`.
      if (lp.x * sgn < 0.14) lp.x = 0.14 * sgn;
      lp.y = clamp(lp.y, -0.96, 0.42);
      if (lp.z > 0.35) lp.z = 0.35; // Elbows point back/out/down, not straight ahead through forearm
      lp.normalize();

      localToWorldDir(lp.x, lp.y, lp.z, h.pole);
    }
  }

  // Pass 2 (Post-IK inside rig.poseHook): enforce bone-level ROM limits & record telemetry!
  enforceAndMeasurePostIK() {
    const rig = this.rig;
    const clampsNow = [];
    let anyModified = false;

    const uc = rig.nb('upperChest') || rig.nb('chest');
    uc?.updateWorldMatrix(true, false);
    const qUcWorld = uc ? uc.getWorldQuaternion(new Q()) : new Q();
    const qUcInv = qUcWorld.clone().invert();

    // --- 1. Upper Limbs: Shoulder Cone/Twist, Elbow Hinge & Pole Direction, Wrist Swing/Twist ---
    for (const side of ['L', 'R']) {
      const pre = side === 'L' ? 'left' : 'right';
      const sgn = side === 'L' ? 1 : -1;
      const cfg = this.effectiveConfig(side);
      const scale = clamp(cfg.jointLimitScale ?? 1.0, 0.35, 1.35);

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

      // Elevation angle from straight down (0° = hanging at side, 90° = horizontal, 180° = straight up)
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
      // Max shoulder elevation cap (supports restricted-shoulder actions like shoulderMaxElevationDeg: 85!)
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
      let flexRad = Math.acos(clamp(vUpper.dot(vFore), -1, 1));
      let flexDeg = flexRad * RAD2DEG;

      const minFlexRad = clamp(cfg.elbowMinFlexDeg ?? 3.0, 0, 45) * DEG2RAD;
      const maxFlexRad = clamp((cfg.elbowMaxFlexDeg ?? 146.0) * Math.min(1.05, scale), 30, 156) * DEG2RAD;
      let elbowClamped = false;

      if (this.enabled && (flexRad < minFlexRad - 1e-3 || flexRad > maxFlexRad + 1e-3)) {
        const targetFlex = clamp(flexRad, minFlexRad, maxFlexRad);
        const violation = Math.abs(flexRad - targetFlex) * RAD2DEG;
        this.telemetry.maxViolationPreventedDeg = Math.max(this.telemetry.maxViolationPreventedDeg, violation);
        const bendAxis = new V3().crossVectors(restAxis, new V3(0, 0, 1)).normalize(); // T-pose hinge axis
        const { swing } = decomposeSwingTwist(lower.quaternion, restAxis);
        const curSwingAxis = new V3(swing.x, swing.y, swing.z);
        const hingeAxis = curSwingAxis.lengthSq() > 1e-8 ? curSwingAxis.normalize() : bendAxis;
        const { twistRad } = decomposeSwingTwist(lower.quaternion, restAxis);
        lower.quaternion
          .setFromAxisAngle(hingeAxis, targetFlex)
          .multiply(new Q().setFromAxisAngle(restAxis, clamp(twistRad, -1.35, 1.35)))
          .normalize();
        lower.updateWorldMatrix(false, true);
        flexDeg = targetFlex * RAD2DEG;
        elbowClamped = true;
        anyModified = true;
        clampsNow.push(`elbow.${side}`);
      }

      // Measure true 3D elbow pointing direction (perpendicular from shoulder->wrist chord through elbow!)
      const pWr3 = hand.getWorldPosition(new V3());
      const pEl3 = lower.getWorldPosition(new V3());
      const chord = pWr3.clone().sub(pSh2);
      const chordLenSq = chord.lengthSq();
      let poleDirWorld = new V3(0.5 * sgn, -0.5, -0.7).normalize();
      if (chordLenSq > 1e-5) {
        const tProj = clamp(pEl3.clone().sub(pSh2).dot(chord) / chordLenSq, 0, 1);
        const onChord = pSh2.clone().addScaledVector(chord, tProj);
        const apexVec = pEl3.clone().sub(onChord);
        if (apexVec.lengthSq() > 1e-6) poleDirWorld = apexVec.normalize();
      }

      // 1C. Wrist Swing-Twist ROM
      const maxWrSwingRad = clamp((cfg.wristMaxSwingDeg ?? 68.0) * scale, 15, 95) * DEG2RAD;
      const maxWrTwistRad = clamp((cfg.wristMaxTwistDeg ?? 88.0) * scale, 20, 120) * DEG2RAD;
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
      const handFwdWorld = restAxis.clone().applyQuaternion(hand.getWorldQuaternion(new Q())).normalize();

      const finalUpperDir = lower.getWorldPosition(new V3()).sub(upper.getWorldPosition(new V3())).normalize();
      this.telemetry[`shoulder${side}`] = {
        elevationDeg: Number(elevDeg.toFixed(1)),
        azimuthDeg: Number(azimDeg.toFixed(1)),
        twistDeg: Number((shTwistRes.twistRad * RAD2DEG).toFixed(1)),
        dirWorld: finalUpperDir.toArray().map((v) => Number(v.toFixed(3))),
        clamped: shoulderClamped,
      };
      this.telemetry[`elbow${side}`] = {
        flexDeg: Number(flexDeg.toFixed(1)),
        poleDirWorld: poleDirWorld.toArray().map((v) => Number(v.toFixed(3))),
        clamped: elbowClamped,
      };
      this.telemetry[`wrist${side}`] = {
        swingDeg: Number((wrRes.swingRad * RAD2DEG).toFixed(1)),
        twistDeg: Number((wrRes.twistRad * RAD2DEG).toFixed(1)),
        forwardDirWorld: handFwdWorld.toArray().map((v) => Number(v.toFixed(3))),
        clamped: wrRes.clamped,
      };
    }

    // --- 2. Lower Limbs: Knee Hinge & Ankle ROM Telemetry / Guard ---
    const downAxis = new V3(0, -1, 0);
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

      let kneeClamped = false;
      const gCfg = this.effectiveConfig();
      if (this.enabled && kFlexDeg > (gCfg.kneeMaxFlexDeg ?? 142) + 0.5) {
        const res = clampQuaternionSwingTwist(lLeg.quaternion, downAxis, (gCfg.kneeMaxFlexDeg ?? 142) * DEG2RAD, -0.35, 0.35);
        if (res.clamped) {
          lLeg.quaternion.copy(res.quat);
          lLeg.updateWorldMatrix(false, true);
          kneeClamped = true;
          anyModified = true;
          clampsNow.push(`knee.${side}`);
        }
      }
      this.telemetry[`knee${side}`] = {
        flexDeg: Number(Math.min(kFlexDeg, gCfg.kneeMaxFlexDeg ?? 142).toFixed(1)),
        clamped: kneeClamped,
      };
    }

    // --- 3. Axial Skeleton Telemetry (Spine & Head Orientation) ---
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
    if (anyModified) rig.root.updateMatrixWorld(true);
  }

  snapshot() {
    return JSON.parse(JSON.stringify(this.telemetry));
  }
}
