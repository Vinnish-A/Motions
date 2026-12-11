// Contact & Local Closed-Loop Residual Controller (Spec §7.2 & §12.1).
// Measures ACTUAL post-IK bone effector positions & orientations against object local anchors,
// enforces 4-tick establishment hysteresis and 5-tick loss detection, and computes bounded residual IK corrections.
import * as THREE from 'three';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;

export const CONTACT_DEFAULTS = {
  pinchTolM: 0.015,       // Fine fingertip pinch tolerance <= 15 mm
  graspTolM: 0.025,       // Cylindrical grasp / palm contact tolerance <= 25 mm
  angleTolRad: (15 * Math.PI) / 180, // <= 15 deg
  establishTicks: 4,      // >= 4 consecutive ticks within tolerance to commit grasp
  hysteresisMult: 1.55,   // Release hysteresis multiplier during active manipulation
  lossTicks: 5,           // 5 consecutive ticks outside hysteresis -> contact_lost
  maxCorrectionM: 0.068,  // Bounded local IK correction magnitude
  correctionGain: 0.24,   // Damped proportional residual feedback per tick
};

export function measureHandEffectorWorld(rig, side, kind = 'grasp', outPos = new V3(), outAxis = new V3()) {
  const pre = side === 'L' ? 'left' : 'right';
  const hand = rig.nb(pre + 'Hand');
  hand.updateWorldMatrix(true, false);

  if (kind === 'pinch') {
    const idxDist = rig.nb(pre + 'IndexDistal');
    const idxMid = rig.nb(pre + 'IndexIntermediate');
    const thDist = rig.nb(pre + 'ThumbDistal');
    const thProx = rig.nb(pre + 'ThumbProximal');
    if (idxDist && idxMid && thDist && thProx) {
      const pIdx = idxDist.getWorldPosition(new V3());
      const pIdxMid = idxMid.getWorldPosition(new V3());
      pIdx.addScaledVector(pIdx.clone().sub(pIdxMid), 0.46);

      const pTh = thDist.getWorldPosition(new V3());
      const pThProx = thProx.getWorldPosition(new V3());
      pTh.addScaledVector(pTh.clone().sub(pThProx), 0.42);

      outPos.copy(pIdx).lerp(pTh, 0.5);
    } else {
      rig.effectorWorld(side, 'volumeGrip', outPos);
    }
  } else if (kind === 'palm_contact' || kind === 'palm') {
    rig.effectorWorld(side, 'palm', outPos);
  } else if (kind === 'tip') {
    rig.effectorWorld(side, 'tip', outPos);
  } else {
    // Cylindrical grasp center: palm/proximal finger pocket (~5.8 cm along finger axis, ~2.2 cm off palm)
    const s = side === 'L' ? 1 : -1;
    outPos.set(0.058 * s, -0.022, 0.010);
    hand.localToWorld(outPos);
  }

  // Palm inward normal in world space (local -Y of VRM normalized hand)
  const q = hand.getWorldQuaternion(new Q());
  outAxis.set(0, -1, 0).applyQuaternion(q).normalize();
  return outPos;
}

export class ContactManager {
  constructor(rig) {
    this.rig = rig;
    // key (`${hand}:${objectId}:${affordanceId}`) -> contact record
    this.active = new Map();
    // Bounded residual correction per hand ('L' | 'R')
    this.corrections = { L: new V3(), R: new V3() };
    this.maxObservedErrorM = 0;
    // Fault injection hook for testing (e.g. force contact drop at specific tick)
    this.faultDropHands = new Set();
  }

  reset() {
    this.active.clear();
    this.corrections.L.set(0, 0, 0);
    this.corrections.R.set(0, 0, 0);
    this.maxObservedErrorM = 0;
    this.faultDropHands.clear();
  }

  key(hand, objectId, affordanceId = 'default') {
    return `${hand}:${objectId}:${affordanceId}`;
  }

  injectContactLoss(hand) {
    this.faultDropHands.add(hand);
  }

  clearFaults() {
    this.faultDropHands.clear();
  }

  // Computes bounded closed-loop IK correction from previous frame's solved effector error.
  updateCorrection(side, targetWorld, kind = 'grasp', enabled = true) {
    const corr = this.corrections[side];
    if (!enabled || !targetWorld) {
      corr.multiplyScalar(0.75);
      if (corr.lengthSq() < 1e-8) corr.set(0, 0, 0);
      return corr;
    }
    if (this.faultDropHands.has(side)) {
      // Fault injection: displace hand away so actual geometric contact genuinely breaks!
      corr.set(0, 0.14, 0.14);
      return corr;
    }
    const actual = measureHandEffectorWorld(this.rig, side, kind);
    const err = targetWorld.clone().sub(actual);
    // Deadband of 1.5 mm to prevent micro-oscillation
    if (err.length() > 0.0015) {
      corr.addScaledVector(err, CONTACT_DEFAULTS.correctionGain);
      corr.clampLength(0, CONTACT_DEFAULTS.maxCorrectionM);
    }
    return corr;
  }

  // Called AFTER rig.update() & world matrix refresh to measure true geometric contact!
  evaluateContact({ hand, object, affordance, tick, simTime }) {
    const k = this.key(hand, object.id, affordance.id);
    let rec = this.active.get(k);
    if (!rec) {
      rec = {
        id: k,
        hand,
        objectId: object.id,
        affordanceId: affordance.id,
        graspKind: affordance.grasp || 'cylindrical',
        goodTicks: 0,
        badTicks: 0,
        established: false,
        lost: false,
        establishedAt: null,
        releasedAt: null,
        posErrorM: Infinity,
        angleErrorRad: 0,
        anchorWorld: [0, 0, 0],
        actualWorld: [0, 0, 0],
      };
      this.active.set(k, rec);
    }

    const anchor = object.getAffordanceWorld(affordance.id);
    const actualPos = new V3();
    const palmNormal = new V3();
    measureHandEffectorWorld(
      this.rig,
      hand,
      affordance.grasp === 'pinch' ? 'pinch' : affordance.grasp === 'palm_contact' ? 'palm_contact' : 'grasp',
      actualPos,
      palmNormal,
    );

    const posErr = actualPos.distanceTo(anchor.pos);
    let angErr = 0;
    if (anchor.normal && affordance.checkOrientation) {
      // Palm normal should roughly oppose the approach normal (dot product near -1)
      const desiredPalm = anchor.normal.clone().negate().normalize();
      angErr = Math.acos(THREE.MathUtils.clamp(palmNormal.dot(desiredPalm), -1, 1));
    }

    rec.posErrorM = posErr;
    rec.angleErrorRad = angErr;
    rec.anchorWorld = anchor.pos.toArray().map((v) => Number(v.toFixed(4)));
    rec.actualWorld = actualPos.toArray().map((v) => Number(v.toFixed(4)));

    const basePosTol = affordance.posTolM ?? (
      affordance.grasp === 'pinch' ? CONTACT_DEFAULTS.pinchTolM : CONTACT_DEFAULTS.graspTolM
    );
    const baseAngTol = affordance.angleTolRad ?? CONTACT_DEFAULTS.angleTolRad;

    if (!rec.established) {
      const ok = posErr <= basePosTol && angErr <= baseAngTol && !this.faultDropHands.has(hand);
      if (ok) {
        rec.goodTicks++;
        rec.badTicks = 0;
        if (rec.goodTicks >= (affordance.establishTicks ?? CONTACT_DEFAULTS.establishTicks)) {
          rec.established = true;
          rec.lost = false;
          rec.establishedAt = simTime;
          this.maxObservedErrorM = Math.max(this.maxObservedErrorM, posErr);
        }
      } else {
        rec.goodTicks = 0;
        rec.badTicks++;
      }
    } else {
      // Hysteresis check while maintaining an established grasp
      this.maxObservedErrorM = Math.max(this.maxObservedErrorM, posErr);
      const hystPosTol = basePosTol * CONTACT_DEFAULTS.hysteresisMult;
      const hystAngTol = baseAngTol * CONTACT_DEFAULTS.hysteresisMult;
      const stillValid = posErr <= hystPosTol && angErr <= hystAngTol && !this.faultDropHands.has(hand);
      if (stillValid) {
        rec.badTicks = 0;
      } else {
        rec.badTicks++;
        if (rec.badTicks >= CONTACT_DEFAULTS.lossTicks) {
          rec.established = false;
          rec.lost = true;
          rec.releasedAt = simTime;
        }
      }
    }

    return rec;
  }

  isContactEstablished(hand, objectId, affordanceId = 'default') {
    if (affordanceId === '*' || !affordanceId) {
      for (const rec of this.active.values()) {
        if (rec.hand === hand && rec.objectId === objectId && rec.established) return true;
      }
      return false;
    }
    const rec = this.active.get(this.key(hand, objectId, affordanceId));
    return Boolean(rec && rec.established && !rec.lost);
  }

  releaseContact(hand, objectId = null, simTime = 0) {
    const released = [];
    for (const [k, rec] of this.active.entries()) {
      if (rec.hand === hand && (!objectId || rec.objectId === objectId)) {
        rec.established = false;
        rec.releasedAt = simTime;
        released.push({ ...rec });
        this.active.delete(k);
      }
    }
    this.corrections[hand]?.set(0, 0, 0);
    return released;
  }

  snapshot() {
    const list = [];
    for (const rec of this.active.values()) {
      list.push({
        id: rec.id,
        hand: rec.hand,
        objectId: rec.objectId,
        affordanceId: rec.affordanceId,
        established: rec.established,
        lost: rec.lost,
        goodTicks: rec.goodTicks,
        badTicks: rec.badTicks,
        posErrorM: Number(rec.posErrorM.toFixed(4)),
        angleErrorDeg: Number(((rec.angleErrorRad * 180) / Math.PI).toFixed(2)),
        anchorWorld: rec.anchorWorld,
        actualWorld: rec.actualWorld,
      });
    }
    return list;
  }
}
