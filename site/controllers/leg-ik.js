// Full-Body World Root & Lower-Limb Analytic 2-Bone IK Controller (Spec §3.1, §4.1, §8).
// Solves left/right UpperLeg, LowerLeg, Foot, and Toes in world space with exact rest-offset
// compensation, gentle feminine seated knee adduction (3°-5°, zero manspreading), standing anti-acute
// knee chord floor (interior knee >= 50°), foot support locks, and actual foot slip & ground penetration.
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

    // Smoothed root springs
    this.sRootPos = new S3(new V3(0, 0, 0));
    this.sPelvisY = new S1(this.pelvisHeight);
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

  // Convert actor-local offset (x=left, y=up, z=forward) to world space using current rootPos & rootYaw.
  localToWorld(lx, ly, lz, out = new V3()) {
    const c = Math.cos(this.rootYaw);
    const s = Math.sin(this.rootYaw);
    return out.set(
      this.rootPos.x + lx * c + lz * s,
      this.rootPos.y + ly,
      this.rootPos.z - lx * s + lz * c,
    );
  }

  localDirToWorld(dx, dy, dz, out = new V3()) {
    const c = Math.cos(this.rootYaw);
    const s = Math.sin(this.rootYaw);
    return out.set(dx * c + dz * s, dy, -dx * s + dz * c).normalize();
  }

  snapToPose({ rootX = 0, rootZ = 0, yaw = 0, pelvisY = 0.890, footL = null, footR = null, floorY = 0 } = {}) {
    this.rootPos.set(rootX, floorY, rootZ);
    this.rootYaw = yaw;
    this._smoothedYaw = yaw;
    this.pelvisHeight = pelvisY;
    this.pelvisLocalOffset.set(0, 0, 0);
    this.sRootPos.snap(this.rootPos);
    this.sPelvisY.snap(pelvisY);
    this.observed.prevRootPos.copy(this.rootPos);
    this.observed.rootSpeedMps = 0;

    const stanceHalf = pelvisY < 0.65 ? 0.070 : 0.082;
    const defL = footL || this.localToWorld(stanceHalf, 0, 0);
    const defR = footR || this.localToWorld(-stanceHalf, 0, 0);
    this.feet.L.solePos.copy(defL);
    this.feet.L.yaw = yaw;
    this.feet.L.pitch = 0;
    this.feet.L.toePitch = 0;
    this.feet.L.locked = true;
    this.feet.L.lockAnchor.copy(defL);

    this.feet.R.solePos.copy(defR);
    this.feet.R.yaw = yaw;
    this.feet.R.pitch = 0;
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

  // Step 1 (Before rig.update): update VRM scene world root & write pelvis height into P.hip.
  applyPreRig(P, dt) {
    if (!this.enabled) return;

    if (dt > 0) {
      this.sRootPos.to(this.rootPos, this.rootHl, dt);
      this.sPelvisY.to(this.pelvisHeight, this.rootHl, dt);
      const dyaw = shortestAngleDelta(this._smoothedYaw, this.rootYaw);
      const k = 1 - Math.exp(-dt / Math.max(0.015, this.rootHl));
      this._smoothedYaw += dyaw * k;
    } else {
      this.sRootPos.snap(this.rootPos);
      this.sPelvisY.snap(this.pelvisHeight);
      this._smoothedYaw = this.rootYaw;
    }

    this.applyRootToScene(dt);

    P.hip.set(
      this.pelvisLocalOffset.x,
      (this.sPelvisY.x - this.sRootPos.x.y) - this.rig.hipRest.y + this.pelvisLocalOffset.y,
      this.pelvisLocalOffset.z,
    );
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

  // Step 2 (Inside rig.poseHook, right before _vrmUpdate): solve 2-bone analytic IK for both legs.
  solveLegs() {
    if (!this.enabled) return;
    for (const side of ['L', 'R']) {
      this._solveSingleLeg(side);
    }
    this.rig.root.updateMatrixWorld(true);
  }

  _solveSingleLeg(side) {
    const pre = side === 'L' ? 'left' : 'right';
    const sgn = side === 'L' ? 1 : -1;
    const upper = this.rig.nb(pre + 'UpperLeg');
    const lower = this.rig.nb(pre + 'LowerLeg');
    const foot = this.rig.nb(pre + 'Foot');
    const toes = this.rig.nb(pre + 'Toes');
    if (!upper || !lower || !foot) return;

    const ft = this.feet[side];
    const soleTarget = ft.locked ? ft.lockAnchor : ft.solePos;
    const ankleTarget = new V3(soleTarget.x, soleTarget.y + this.ankleHeight, soleTarget.z);

    // Knee pole vector: forward along foot yaw, with subtle 4.1° inward adduction when seated (zero manspreading!)
    const cy = Math.cos(ft.yaw);
    const sy = Math.sin(ft.yaw);
    const inward = this.isSeatedPosture ? -0.072 * sgn : 0;
    const pole = new V3(inward * cy + sy, 0.18, -inward * sy + cy).normalize();

    const H = upper.getWorldPosition(new V3());
    const a = this.lenThigh;
    const b = this.lenShin;
    const D = ankleTarget.clone().sub(H);
    const rawDist = D.length();
    const dir = rawDist > 1e-5 ? D.clone().divideScalar(rawDist) : new V3(0, -1, 0);
    // Standing/dance minChord = 0.356m guarantees interior knee angle >= 54.1° (>= 50° gate, flex <= 125.9° <= 130°)!
    const minChord = this.isSeatedPosture ? Math.abs(a - b) + 0.012 : 0.356;
    const d = clamp(rawDist, minChord, (a + b) * 0.9988);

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

    const Qf = new Q().setFromEuler(new THREE.Euler(ft.pitch, ft.yaw, ft.roll, 'YXZ'));
    foot.quaternion.copy(Ql.clone().invert().multiply(Qf));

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
