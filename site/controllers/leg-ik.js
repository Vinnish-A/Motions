// Full-Body World Root & Lower-Limb Analytic 2-Bone IK Controller (Spec §3.1, §4.1, §8).
// Solves left/right UpperLeg, LowerLeg, Foot, and Toes in world space with exact rest-offset
// compensation, gentle feminine seated knee adduction (3°-5°, zero manspreading), standing anti-acute
// knee chord floor (interior knee >= 50°), pelvis pitch/roll support for grounded B-boy floorwork,
// 3D shin-vs-shin anti-penetration, foot support locks, and actual foot slip & ground penetration.
import * as THREE from 'three';
import { S1, S3 } from '../stage/rig.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const M4 = THREE.Matrix4;

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

function shortestAngleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function segSegClosestPoints(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1);
  const d2 = q2.clone().sub(p2);
  const r = p1.clone().sub(p2);
  const a = d1.dot(d1);
  const e = d2.dot(d2);
  const f = d2.dot(r);
  let s = 0;
  let t = 0;
  if (a <= 1e-8 && e <= 1e-8) {
    return { c1: p1.clone(), c2: p2.clone(), dist: p1.distanceTo(p2) };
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
  return { c1, c2, dist: c1.distanceTo(c2) };
}

export class LegIKController {
  constructor(rig) {
    this.rig = rig;
    this.enabled = false; // False in legacy desk_stream mode unless full-body skill activates it
    this.isSeatedPosture = true;

    // Measure exact rest bone vectors from normalized VRM humanoid
    const ulL = rig.nb('leftUpperLeg');
    const llL = rig.nb('leftLowerLeg');
    const ftL = rig.nb('leftFoot');
    const toL = rig.nb('leftToes');

    this.thighLocalVec = llL.position.clone();
    this.shinLocalVec = ftL.position.clone();
    this.lenThigh = this.thighLocalVec.length(); // ~0.3530 m
    this.lenShin = this.shinLocalVec.length();   // ~0.4154 m
    this.ankleHeight = rig.rest.leftFoot ? rig.rest.leftFoot.y : 0.1007;
    this.hipJointOffsetL = ulL.position.clone(); // (+0.0772, -0.0398, -0.0037)
    this.toeOffsetZ = toL ? toL.position.z : 0.1107;

    // Rest rotation compensation: maps straight -Y onto actual local child direction
    const down = new V3(0, -1, 0);
    this.qRestThighInv = new Q().setFromUnitVectors(down, this.thighLocalVec.clone().normalize()).invert();
    this.qRestShinInv = new Q().setFromUnitVectors(down, this.shinLocalVec.clone().normalize()).invert();

    // Persistent world root state (actor ground projection & facing yaw; 0 rad = facing +Z)
    this.rootPos = new V3(0, 0, 0);
    this.rootYaw = 0;
    this.pelvisHeight = rig.hipRest.y - 0.018; // ~0.890 m standing
    this.pelvisLocalOffset = new V3(0, 0, 0);
    this.pelvisPitch = 0; // +pitch leans whole pelvis/torso forward for grounded floorwork (6-Step/Windmill)
    this.pelvisRoll = 0;  // +roll tilts whole pelvis/torso sideways for grounded Nike Freeze / Thomas Flare

    // Smoothed root springs
    this.sRootPos = new S3(new V3(0, 0, 0));
    this.sPelvisY = new S1(this.pelvisHeight);
    this.sPelvisPitch = new S1(0);
    this.sPelvisRoll = new S1(0);
    this._smoothedYaw = 0;
    this.rootHl = 0.06;

    // Desired foot targets in world space (sole ground projection; ankle is at sole.y + ankleHeight)
    this.feet = {
      L: {
        solePos: new V3(0.078, 0, 0),
        yaw: 0,
        pitch: 0, // +pitch = heel strike (toes up), -pitch = plantarflexion
        roll: 0,
        toePitch: 0,
        locked: true,
        lockAnchor: new V3(0.078, 0, 0),
      },
      R: {
        solePos: new V3(-0.078, 0, 0),
        yaw: 0,
        pitch: 0,
        roll: 0,
        toePitch: 0,
        locked: true,
        lockAnchor: new V3(-0.078, 0, 0),
      },
    };

    // Observed post-IK measurements
    this.observed = {
      L: { ankleWorld: new V3(), soleWorld: new V3(), kneeWorld: new V3(), slipM: 0, penetrationM: 0 },
      R: { ankleWorld: new V3(), soleWorld: new V3(), kneeWorld: new V3(), slipM: 0, penetrationM: 0 },
      rootSpeedMps: 0,
      prevRootPos: new V3(),
    };
  }

  // Always use the actual smoothed yaw currently applied to `vrm.scene` so fast 360° spins
  // never place actor-local arm targets or elbow poles behind the torso!
  get effectiveYaw() {
    return Number.isFinite(this._smoothedYaw) ? this._smoothedYaw : this.rootYaw;
  }

  // Convert actor-local offset (x=left, y=up, z=forward) to world space using current smoothed rootPos & effectiveYaw.
  localToWorld(lx, ly, lz, out = new V3()) {
    const yaw = this.effectiveYaw;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const rx = Number.isFinite(this.sRootPos?.x?.x) ? this.sRootPos.x.x : this.rootPos.x;
    const ry = Number.isFinite(this.sRootPos?.x?.y) ? this.sRootPos.x.y : this.rootPos.y;
    const rz = Number.isFinite(this.sRootPos?.x?.z) ? this.sRootPos.x.z : this.rootPos.z;
    return out.set(
      rx + lx * c + lz * s,
      ry + ly,
      rz - lx * s + lz * c,
    );
  }

  localDirToWorld(dx, dy, dz, out = new V3()) {
    const yaw = this.effectiveYaw;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return out.set(dx * c + dz * s, dy, -dx * s + dz * c).normalize();
  }

  resetPelvisTilt(snap = false) {
    this.pelvisPitch = 0;
    this.pelvisRoll = 0;
    if (snap) {
      this.sPelvisPitch.snap(0);
      this.sPelvisRoll.snap(0);
      this.rig.nb('hips')?.quaternion.identity();
    }
  }

  snapToPose({ rootX = 0, rootZ = 0, yaw = 0, pelvisY = 0.890, footL = null, footR = null, floorY = 0 } = {}) {
    this.rootPos.set(rootX, floorY, rootZ);
    this.rootYaw = yaw;
    this._smoothedYaw = yaw;
    this.pelvisHeight = pelvisY;
    this.pelvisLocalOffset.set(0, 0, 0);
    this.pelvisPitch = 0;
    this.pelvisRoll = 0;
    this.sRootPos.snap(this.rootPos);
    this.sPelvisY.snap(pelvisY);
    this.sPelvisPitch.snap(0);
    this.sPelvisRoll.snap(0);
    this.rig.nb('hips')?.quaternion.identity();
    this.observed.prevRootPos.copy(this.rootPos);
    this.observed.rootSpeedMps = 0;

    const stanceHalf = pelvisY < 0.65 ? 0.070 : 0.082;
    const defL = footL || this.localToWorld(stanceHalf, 0, 0);
    const defR = footR || this.localToWorld(-stanceHalf, 0, 0);
    this.feet.L.solePos.copy(defL);
    this.feet.L.yaw = yaw;
    this.feet.L.pitch = 0;
    this.feet.L.roll = 0;
    this.feet.L.toePitch = 0;
    this.feet.L.shinAligned = false;
    this.feet.L.kneePole = null;
    this.feet.R.shinAligned = false;
    this.feet.R.kneePole = null;
    this.feet.L.locked = true;
    this.feet.L.lockAnchor.copy(defL);

    this.feet.R.solePos.copy(defR);
    this.feet.R.yaw = yaw;
    this.feet.R.pitch = 0;
    this.feet.R.roll = 0;
    this.feet.R.toePitch = 0;
    this.feet.R.locked = true;
    this.feet.R.lockAnchor.copy(defR);

    this.applyRootToScene(0);
  }

  resetToLegacy() {
    this.enabled = false;
    this.isSeatedPosture = true;
    this.rootPos.set(0, 0, 0);
    this.rootYaw = 0;
    this._smoothedYaw = 0;
    this.pelvisPitch = 0;
    this.pelvisRoll = 0;
    this.sPelvisPitch.snap(0);
    this.sPelvisRoll.snap(0);
    this.rig.nb('hips')?.quaternion.identity();
    this.rig.vrm.scene.position.set(0, 0, 0);
    this.rig.vrm.scene.rotation.set(0, 0, 0);
    for (const side of ['left', 'right']) {
      for (const part of ['LowerLeg', 'Foot', 'Toes']) {
        this.rig.nb(side + part)?.quaternion.identity();
      }
    }
    // Gentle 3.9° inward thigh adduction at rest (zero manspreading!)
    this.rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0, -0.035, -0.068, 'YXZ'));
    this.rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0, 0.035, 0.068, 'YXZ'));
    this.rig.vrm.scene.updateMatrixWorld(true);
  }

  lockFoot(side, pos = null) {
    const f = this.feet[side];
    f.locked = true;
    if (pos) f.solePos.copy(pos);
    f.lockAnchor.copy(f.solePos);
  }

  unlockFoot(side) {
    this.feet[side].locked = false;
  }

  // Step 1 (Before rig.update): update VRM scene world root & write pelvis height/tilt into P.hip & hips.quaternion.
  applyPreRig(P, dt) {
    if (!this.enabled) return;
    this._lastDt = dt;

    if (dt > 0) {
      this.sRootPos.to(this.rootPos, this.rootHl, dt);
      this.sPelvisY.to(this.pelvisHeight, this.rootHl, dt);
      this.sPelvisPitch.to(clamp(this.pelvisPitch || 0, -2.95, 2.95), 0.055, dt);
      this.sPelvisRoll.to(clamp(this.pelvisRoll || 0, -2.95, 2.95), 0.055, dt);
      const dyaw = shortestAngleDelta(this._smoothedYaw, this.rootYaw);
      const k = 1 - Math.exp(-dt / Math.max(0.015, this.rootHl));
      this._smoothedYaw += dyaw * k;
    } else {
      this.sRootPos.snap(this.rootPos);
      this.sPelvisY.snap(this.pelvisHeight);
      this.sPelvisPitch.snap(clamp(this.pelvisPitch || 0, -2.95, 2.95));
      this.sPelvisRoll.snap(clamp(this.pelvisRoll || 0, -2.95, 2.95));
      this._smoothedYaw = this.rootYaw;
    }

    this.applyRootToScene(dt);
    this._writePelvisPose(P);
  }

  // Called right after active skills run in `stepPreRig` so same-frame root/pelvis updates
  // take immediate effect before `rig.update(P, dt)` solves arm IK!
  syncSkillTargetsPreRig(P) {
    if (!this.enabled) return;
    const dt = this._lastDt ?? (1 / 60);
    if (dt > 0) {
      this.sRootPos.to(this.rootPos, this.rootHl, dt);
      this.sPelvisY.to(this.pelvisHeight, this.rootHl, dt);
      this.sPelvisPitch.to(clamp(this.pelvisPitch || 0, -2.95, 2.95), 0.055, dt);
      this.sPelvisRoll.to(clamp(this.pelvisRoll || 0, -2.95, 2.95), 0.055, dt);
      const dyaw = shortestAngleDelta(this._smoothedYaw, this.rootYaw);
      const k = 1 - Math.exp(-dt / Math.max(0.015, this.rootHl));
      this._smoothedYaw += dyaw * k;
    }
    this.applyRootToScene(0);
    this._writePelvisPose(P);
  }

  _writePelvisPose(P) {
    P.hip.set(
      this.pelvisLocalOffset.x,
      (this.sPelvisY.x - this.sRootPos.x.y) - this.rig.hipRest.y + this.pelvisLocalOffset.y,
      this.pelvisLocalOffset.z,
    );
    const hips = this.rig.nb('hips');
    if (hips) {
      if (Math.abs(this.sPelvisPitch.x) > 1e-4 || Math.abs(this.sPelvisRoll.x) > 1e-4) {
        hips.quaternion.setFromEuler(new THREE.Euler(this.sPelvisPitch.x, 0, this.sPelvisRoll.x, 'YXZ'));
      } else {
        hips.quaternion.identity();
      }
      hips.updateWorldMatrix(true, true);
    }
  }

  applyRootToScene(dt) {
    const sc = this.rig.vrm.scene;
    sc.position.copy(this.sRootPos.x);
    sc.rotation.set(0, this._smoothedYaw, 0);
    sc.updateMatrixWorld(true);
    if (dt > 0) {
      this.observed.rootSpeedMps = this.sRootPos.x.distanceTo(this.observed.prevRootPos) / dt;
      this.observed.prevRootPos.copy(this.sRootPos.x);
    }
  }

  // Step 2 (Inside rig.poseHook, right before _vrmUpdate): solve 2-bone analytic IK for both legs
  // with 3D shin-vs-shin & knee-vs-shin capsule anti-penetration during crossover steps & 360° spins!
  solveLegs() {
    if (!this.enabled) return;
    this._solveSingleLeg('L', null);
    this._solveSingleLeg('R', null);

    // 3D Shin-vs-Shin & Thigh-Shin anti-penetration guard when standing/dancing (`!isSeatedPosture`)
    if (!this.isSeatedPosture) {
      const knL = this.rig.nb('leftLowerLeg')?.getWorldPosition(new V3());
      const anL = this.rig.nb('leftFoot')?.getWorldPosition(new V3());
      const knR = this.rig.nb('rightLowerLeg')?.getWorldPosition(new V3());
      const anR = this.rig.nb('rightFoot')?.getWorldPosition(new V3());
      if (knL && anL && knR && anR) {
        const minShinSep = 0.108; // >= 2.0cm safety margin above 0.074m shin-pair capsule!
        const cp = segSegClosestPoints(knL, anL, knR, anR);
        if (cp.dist < minShinSep) {
          let pushDir = cp.c1.clone().sub(cp.c2);
          pushDir.y = 0;
          if (pushDir.lengthSq() < 1e-6) {
            this.localDirToWorld(1, 0, 0.25, pushDir);
            pushDir.y = 0;
          }
          pushDir.normalize();
          const need = (minShinSep - cp.dist) + 0.008;
          const lLocked = this.feet.L.locked;
          const rLocked = this.feet.R.locked;
          const baseL = (lLocked ? this.feet.L.lockAnchor : this.feet.L.solePos).clone();
          const baseR = (rLocked ? this.feet.R.lockAnchor : this.feet.R.solePos).clone();
          if (!lLocked && !rLocked) {
            baseL.addScaledVector(pushDir, need * 0.58);
            baseR.addScaledVector(pushDir, -need * 0.58);
            this._solveSingleLeg('L', baseL);
            this._solveSingleLeg('R', baseR);
          } else if (!lLocked) {
            baseL.addScaledVector(pushDir, need * 1.12);
            this._solveSingleLeg('L', baseL);
          } else if (!rLocked) {
            baseR.addScaledVector(pushDir, -need * 1.12);
            this._solveSingleLeg('R', baseR);
          } else {
            // Both feet locked in a tight cross-stance: separate knees via outward pole bias
            this._solveSingleLeg('L', baseL, 0.22);
            this._solveSingleLeg('R', baseR, 0.22);
          }
        }
      }
    }

    this.rig.root.updateMatrixWorld(true);
  }

  _solveSingleLeg(side, overrideSolePos = null, extraOutwardPole = 0) {
    const pre = side === 'L' ? 'left' : 'right';
    const sgn = side === 'L' ? 1 : -1;
    const upper = this.rig.nb(pre + 'UpperLeg');
    const lower = this.rig.nb(pre + 'LowerLeg');
    const foot = this.rig.nb(pre + 'Foot');
    const toes = this.rig.nb(pre + 'Toes');
    if (!upper || !lower || !foot) return;

    const ft = this.feet[side];
    const soleTarget = overrideSolePos || (ft.locked ? ft.lockAnchor : ft.solePos);
    const ankleTarget = new V3(soleTarget.x, Math.max(0, soleTarget.y) + this.ankleHeight, soleTarget.z);

    // Knee pole vector: forward along foot yaw, with subtle 4.1° inward adduction when seated (zero manspreading!)
    const cy = Math.cos(ft.yaw);
    const sy = Math.sin(ft.yaw);
    const lat = this.isSeatedPosture ? -0.072 * sgn : extraOutwardPole * sgn;
    const pole = (ft.kneePole && ft.kneePole.isVector3)
      ? ft.kneePole.clone().normalize()
      : new V3(lat * cy + sy, 0.18, -lat * sy + cy).normalize();

    const H = upper.getWorldPosition(new V3());
    const a = this.lenThigh;
    const b = this.lenShin;
    const D = ankleTarget.clone().sub(H);
    const rawDist = D.length();
    const dir = rawDist > 1e-5 ? D.clone().divideScalar(rawDist) : new V3(0, -1, 0);
    // Standing/dance minChord = 0.356m guarantees interior knee angle >= 54.1° (>= 50° gate, flex <= 125.9° <= 130°)!
    const minChord = this.isSeatedPosture ? Math.abs(a - b) + 0.012 : 0.356;
    const d = clamp(rawDist, minChord, (a + b) * 0.9988);
    // Floor-surface guard: when pelvis is low (e.g. B-boy Windmill / 6-Step), extending `d` to `minChord` along a
    // steep downward `dir` must slide the foot horizontally along the floor rather than punching below y = 0!
    if (!this.isSeatedPosture && !ft.locked) {
      const pitchToeDrop = Math.max(0, Math.sin(ft.pitch || 0)) * 0.115 + Math.abs(Math.sin(ft.roll || 0)) * 0.025;
      const minAnkleY = this.ankleHeight + pitchToeDrop;
      const candAnkleY = H.y + dir.y * d;
      if (candAnkleY < minAnkleY - 1e-4) {
        const dyAllowed = clamp(minAnkleY - H.y, -d * 0.985, d * 0.985);
        const horizNeeded = Math.sqrt(Math.max(0, d * d - dyAllowed * dyAllowed));
        let hx = dir.x;
        let hz = dir.z;
        const hLen = Math.hypot(hx, hz);
        if (hLen < 1e-4) {
          const sgnLat = side === 'L' ? 0.35 : -0.35;
          hx = sy * 0.93 + cy * sgnLat;
          hz = cy * 0.93 - sy * sgnLat;
        } else {
          hx /= hLen;
          hz /= hLen;
        }
        dir.set(hx * horizNeeded, dyAllowed, hz * horizNeeded).divideScalar(d).normalize();
      }
    }

    const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    const n = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir)));
    if (n.lengthSq() < 1e-8) n.set(sy, 0, cy);
    n.normalize();

    const uDir = dir.clone().multiplyScalar(cosA).addScaledVector(n, sinA).normalize();
    const K = H.clone().addScaledVector(uDir, a);
    const Ac = H.clone().addScaledVector(dir, d);
    const lDir = Ac.clone().sub(K).normalize();

    const exU = new V3().crossVectors(n, uDir);
    if (exU.lengthSq() < 1e-8) exU.set(cy, 0, -sy);
    exU.normalize();
    const eyU = uDir.clone().negate();
    const ezU = new V3().crossVectors(exU, eyU).normalize();
    const Qu = new Q().setFromRotationMatrix(new M4().makeBasis(exU, eyU, ezU)).multiply(this.qRestThighInv);

    const eyL = lDir.clone().negate();
    const ezL = new V3().crossVectors(exU, eyL).normalize();
    const exL = new V3().crossVectors(eyL, ezL).normalize();
    const Ql = new Q().setFromRotationMatrix(new M4().makeBasis(exL, eyL, ezL)).multiply(this.qRestShinInv);

    const parentQ = upper.parent.getWorldQuaternion(new Q());
    upper.quaternion.copy(parentQ.invert().multiply(Qu));
    lower.quaternion.copy(Qu.clone().invert().multiply(Ql));

    if (ft.shinAligned) {
      // Airborne / inverted B-boy foot: align sneaker cleanly along the shin bone with natural ankle extension (`ft.pitch`), never folding 150° backward toward world -Y!
      foot.quaternion.setFromEuler(new THREE.Euler(ft.pitch || 0, 0, ft.roll || 0, 'YXZ'));
    } else {
      const Qf = new Q().setFromEuler(new THREE.Euler(ft.pitch, ft.yaw, ft.roll, 'YXZ'));
      foot.quaternion.copy(Ql.clone().invert().multiply(Qf));
    }

    if (toes) {
      toes.quaternion.setFromEuler(new THREE.Euler(ft.toePitch, 0, 0, 'XYZ'));
    }

    upper.updateMatrixWorld(true);
    this.observed[side].kneeWorld.copy(K);
  }

  // Step 3 (After _vrmUpdate & matrix refresh): measure ACTUAL solved foot/sole positions, slip, and ground penetration!
  measurePostRig(floorY = 0) {
    if (!this.enabled) return { maxSlipM: 0, maxPenetrationM: 0 };
    let maxSlip = 0;
    let maxPen = 0;
    for (const side of ['L', 'R']) {
      const pre = side === 'L' ? 'left' : 'right';
      const foot = this.rig.nb(pre + 'Foot');
      const toes = this.rig.nb(pre + 'Toes');
      foot.updateWorldMatrix(true, false);
      const ankleW = foot.getWorldPosition(new V3());
      const soleW = new V3(ankleW.x, ankleW.y - this.ankleHeight, ankleW.z);

      const obs = this.observed[side];
      obs.ankleWorld.copy(ankleW);
      obs.soleWorld.copy(soleW);

      const ft = this.feet[side];
      if (ft.locked) {
        obs.slipM = Math.hypot(soleW.x - ft.lockAnchor.x, soleW.z - ft.lockAnchor.z);
        maxSlip = Math.max(maxSlip, obs.slipM);
      } else {
        obs.slipM = 0;
      }

      let lowestY = soleW.y;
      if (toes) {
        const toeW = toes.getWorldPosition(new V3());
        lowestY = Math.min(lowestY, toeW.y - 0.036);
      }
      obs.penetrationM = Math.max(0, floorY - lowestY);
      maxPen = Math.max(maxPen, obs.penetrationM);
    }
    return { maxSlipM: maxSlip, maxPenetrationM: maxPen };
  }
}
