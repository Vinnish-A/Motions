// Phase 2 Continuous Motion Bridge (`ContinuityBridge`):
// Eliminates inter-skill & reactive-interrupt "定格" (zero-velocity static freezes & position snaps)
// via C1 cubic Hermite / quintic minimum-jerk residual blending, and continuously measures
// end-effector + head angular velocity to verify non-frozen fluid motion.
import * as THREE from 'three';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

// Quintic minimum-jerk decay: f(0)=1, f'(0)=0, f''(0)=0, f(1)=0, f'(1)=0, f''(1)=0
function quinticDecay(u) {
  const t = clamp(u, 0, 1);
  return 1 - (10 * t * t * t - 15 * t * t * t * t + 6 * t * t * t * t * t);
}

export class ContinuityBridge {
  constructor(rig) {
    this.rig = rig;
    this._activeBlend = null;

    // Velocity & continuity telemetry
    this._prevHandL = null;
    this._prevHandR = null;
    this._prevHeadQ = null;
    this._prevGaze = null;

    this.telemetry = {
      handSpeedL: 0,
      handSpeedR: 0,
      headAngSpeed: 0,
      maxBodySpeed: 0,
      activeHandoffBlend: 0,
      handoffCount: 0,
      consecutiveDeadFreezeFrames: 0,
      maxDeadFreezeStreak: 0,
    };
  }

  resetTelemetry() {
    this._prevHandL = null;
    this._prevHandR = null;
    this._prevHeadQ = null;
    this._prevGaze = null;
    this.telemetry.handSpeedL = 0;
    this.telemetry.handSpeedR = 0;
    this.telemetry.headAngSpeed = 0;
    this.telemetry.maxBodySpeed = 0;
    this.telemetry.activeHandoffBlend = 0;
    this.telemetry.handoffCount = 0;
    this.telemetry.consecutiveDeadFreezeFrames = 0;
    this.telemetry.maxDeadFreezeStreak = 0;
  }

  // Captures current desired Pose + instantaneous end-effector velocities right before a skill handoff or interrupt,
  // then smoothly decays the residual difference into the incoming skill's moving target (`C1` velocity-preserving blend).
  captureHandoff(P, duration = 0.24) {
    if (!P) return;
    this.telemetry.handoffCount++;
    this._activeBlend = {
      elapsed: 0,
      duration: clamp(duration, 0.08, 0.65),
      posL: P.L.pos.clone(),
      posR: P.R.pos.clone(),
      velL: this._velL ? this._velL.clone() : new V3(),
      velR: this._velR ? this._velR.clone() : new V3(),
      lean: P.lean.clone(),
      head: P.head.clone(),
      hip: P.hip.clone(),
      gaze: P.gaze.clone(),
    };
  }

  // Applied at the end of Pre-Rig step so incoming targets receive smooth C1 Hermite transition + subtle living micro-breath
  applyPreRig(P, dt, { ensureMicroLife = true, simTime = 0 } = {}) {
    if (!P) return;

    if (this._activeBlend) {
      const B = this._activeBlend;
      B.elapsed += dt;
      const u = B.elapsed / B.duration;
      if (u >= 1) {
        this._activeBlend = null;
        this.telemetry.activeHandoffBlend = 0;
      } else {
        const w = quinticDecay(u);
        const vScale = B.elapsed * w * 0.55;
        this.telemetry.activeHandoffBlend = Number(w.toFixed(3));

        // C1 Hermite position + momentum carry-over blend
        const predL = B.posL.clone().addScaledVector(B.velL, vScale);
        const predR = B.posR.clone().addScaledVector(B.velR, vScale);
        P.L.pos.lerp(predL, w * 0.72);
        P.R.pos.lerp(predR, w * 0.72);
        P.lean.lerp(B.lean, w * 0.65);
        P.head.lerp(B.head, w * 0.60);
        P.hip.lerp(B.hip, w * 0.65);
        P.gaze.lerp(B.gaze, w * 0.45); // Gaze leads faster than limbs!
      }
    }

    // Never allow `P.still = 1` to completely kill living thoracic respiration & micro-postural sway!
    if (ensureMicroLife) {
      if (P.still > 0.88) P.still = 0.88;
      const breath = Math.sin(simTime * 2.15) * 0.0045 + Math.sin(simTime * 0.92) * 0.0022;
      const microSway = Math.cos(simTime * 1.37) * 0.0032;
      P.lean.x += breath;
      P.lean.z += microSway;
      P.shL.x += breath * 0.35;
      P.shR.x += breath * 0.35;
    }
  }

  // Measured AFTER `rig.update()` + `updateMatrixWorld(true)` to record true bone kinematics
  samplePostRig(dt, isActivelyPerforming = false) {
    if (!this.rig || dt <= 1e-5) return;
    const hL = this.rig.nb('leftHand')?.getWorldPosition(new V3());
    const hR = this.rig.nb('rightHand')?.getWorldPosition(new V3());
    const headQ = this.rig.nb('head')?.getWorldQuaternion(new Q());

    if (hL && this._prevHandL) {
      this._velL = hL.clone().sub(this._prevHandL).divideScalar(dt);
      this.telemetry.handSpeedL = Number(this._velL.length().toFixed(4));
    } else {
      this._velL = new V3();
    }

    if (hR && this._prevHandR) {
      this._velR = hR.clone().sub(this._prevHandR).divideScalar(dt);
      this.telemetry.handSpeedR = Number(this._velR.length().toFixed(4));
    } else {
      this._velR = new V3();
    }

    if (headQ && this._prevHeadQ) {
      const dot = clamp(Math.abs(headQ.dot(this._prevHeadQ)), 0, 1);
      const ang = 2 * Math.acos(dot);
      this.telemetry.headAngSpeed = Number((ang / dt).toFixed(4));
    }

    if (hL) this._prevHandL = hL;
    if (hR) this._prevHandR = hR;
    if (headQ) this._prevHeadQ = headQ;

    const peak = Math.max(
      this.telemetry.handSpeedL,
      this.telemetry.handSpeedR,
      this.telemetry.headAngSpeed * 0.25,
    );
    this.telemetry.maxBodySpeed = Number(peak.toFixed(4));

    if (isActivelyPerforming) {
      if (peak < 0.0004) {
        this.telemetry.consecutiveDeadFreezeFrames++;
        if (this.telemetry.consecutiveDeadFreezeFrames > this.telemetry.maxDeadFreezeStreak) {
          this.telemetry.maxDeadFreezeStreak = this.telemetry.consecutiveDeadFreezeFrames;
        }
      } else {
        this.telemetry.consecutiveDeadFreezeFrames = 0;
      }
    } else {
      this.telemetry.consecutiveDeadFreezeFrames = 0;
    }
  }
}
