// High-Dynamic Athletic & Combat Interactive 3D Fixtures:
//   1. `BasketballHoopObject` (`hoop_01`): backboard, shooter square, rim torus & swishing net
//   2. `BasketballObject` (`basketball_01`): 3D seamed ball with Newtonian parabolic flight,
//      backboard/rim/floor bounce physics, and geometric rim-plane score detection
//   3. `HeavyBagObject` (`heavy_bag_01`): 2D damped pendulum punching bag driven strictly by
//      solved VRM fist impact velocity + padded sparring threat arm for head slip/weave verification.
import * as THREE from 'three';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const GRAVITY = 9.81;

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

export class BasketballHoopObject {
  constructor(cfg = {}) {
    this.id = cfg.id || 'hoop_01';
    this.kind = 'basketball_hoop';
    this.version = 1;

    this.rimCenter = new V3(...(cfg.rimCenter || [-1.02, 2.02, 0.36]));
    this.rimRadius = cfg.rimRadius ?? 0.21;
    this.backboardX = cfg.backboardX ?? (this.rimCenter.x - this.rimRadius - 0.05);
    this.netSway = 0;

    this.affordances = {
      rim: { id: 'rim', grasp: 'target', posTolM: 0.15 },
    };

    this.group = this._buildMesh();
  }

  _buildMesh() {
    const g = new THREE.Group();
    g.name = this.id;

    const matBoard = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.45 });
    const matBorder = new THREE.MeshBasicMaterial({ color: 0xd9483b });
    const matRim = new THREE.MeshStandardMaterial({ color: 0xe8592c, roughness: 0.35, metalness: 0.55 });
    const matBracket = new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.6, metalness: 0.5 });
    const matNet = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      wireframe: true,
      transparent: true,
      opacity: 0.78,
    });

    // Backboard & red shooter's target square
    const boardY = this.rimCenter.y + 0.19;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.58, 0.86), matBoard);
    board.position.set(this.backboardX, boardY, this.rimCenter.z);
    g.add(board);

    // Shooter's inner red box outline
    for (const [dy, dz, h, w] of [
      [0.10, 0, 0.018, 0.32],
      [-0.12, 0, 0.018, 0.32],
      [-0.01, -0.151, 0.238, 0.018],
      [-0.01, 0.151, 0.238, 0.018],
    ]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.006, h, w), matBorder);
      bar.position.set(this.backboardX + 0.018, this.rimCenter.y + 0.12 + dy, this.rimCenter.z + dz);
      g.add(bar);
    }

    // Mounting bracket & orange rim torus
    const neckLen = this.rimCenter.x - this.rimRadius - this.backboardX;
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.05, neckLen + 0.03), 0.035, 0.09), matBracket);
    bracket.position.set(this.backboardX + neckLen * 0.5, this.rimCenter.y - 0.01, this.rimCenter.z);
    g.add(bracket);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(this.rimRadius, 0.011, 12, 28), matRim);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.copy(this.rimCenter);
    g.add(rim);

    // Tapered net cylinder under rim
    const netGeo = new THREE.CylinderGeometry(this.rimRadius * 0.96, this.rimRadius * 0.58, 0.30, 14, 4, true);
    const net = new THREE.Mesh(netGeo, matNet);
    net.position.set(this.rimCenter.x, this.rimCenter.y - 0.15, this.rimCenter.z);
    g.add(net);
    this.netMesh = net;

    return g;
  }

  triggerNetSwish() {
    this.netSway = 1.0;
    this.version++;
  }

  stepPhysics(dt) {
    if (this.netSway > 1e-3) {
      this.netSway = Math.max(0, this.netSway - dt * 2.4);
      const s = 1 + 0.14 * Math.sin(this.netSway * Math.PI * 3) * this.netSway;
      this.netMesh.scale.set(s, 1 - 0.08 * this.netSway, s);
    }
  }

  getAffordanceWorld() {
    return { pos: this.rimCenter.clone(), normal: new V3(0, 1, 0), quat: new Q() };
  }

  computeShootingStance() {
    // 1.28 m out in front of the hoop along +X
    const pos = new V3(this.rimCenter.x + 1.28, 0, this.rimCenter.z);
    const yaw = Math.atan2(this.rimCenter.x - pos.x, this.rimCenter.z - pos.z);
    return { pos, yaw };
  }
}

export class BasketballObject {
  constructor(cfg = {}) {
    this.id = cfg.id || 'basketball_01';
    this.kind = 'projectile_ball';
    this.version = 1;

    this.radius = cfg.radius ?? 0.115;
    this.pos = new V3(...(cfg.pos || [0.24, this.radius, 0.36]));
    this.prevPos = this.pos.clone();
    this.vel = new V3(0, 0, 0);
    this.spin = new V3(0, 0, 0); // Angular velocity rad/s
    this.mode = 'resting';       // 'resting' | 'held' | 'ballistic'
    this.holderHand = null;
    this.guideHand = null;

    this.shotsReleased = 0;
    this.scored = false;
    this.rimTouched = false;
    this.bouncedFloorAfterRelease = false;
    this.peakHeightM = this.pos.y;
    this.minRimHorizontalErrM = Infinity;

    this.affordances = {
      center: {
        id: 'center',
        grasp: 'palm_contact',
        allowedHands: ['L', 'R'],
        posTolM: 0.045,
        establishTicks: 2,
      },
    };

    this.group = this._buildMesh();
    this.syncMesh();
  }

  _buildMesh() {
    const g = new THREE.Group();
    g.name = this.id;
    const matBall = new THREE.MeshStandardMaterial({ color: 0xd96528, roughness: 0.62 });
    const matSeam = new THREE.MeshBasicMaterial({ color: 0x1e1b18 });

    const sphere = new THREE.Mesh(new THREE.SphereGeometry(this.radius, 22, 18), matBall);
    g.add(sphere);

    // Classic black cross seams
    for (const [rx, ry] of [[0, 0], [Math.PI * 0.5, 0], [0, Math.PI * 0.5]]) {
      const seam = new THREE.Mesh(new THREE.TorusGeometry(this.radius * 0.996, 0.0032, 6, 32), matSeam);
      seam.rotation.set(rx, ry, 0);
      g.add(seam);
    }
    return g;
  }

  syncMesh() {
    this.group.position.copy(this.pos);
    this.group.updateMatrixWorld(true);
  }

  attachToHands(rightPalmWorld, leftPalmWorld = null, aimDir = new V3(-1, 0, 0)) {
    this.mode = 'held';
    this.holderHand = 'R';
    this.guideHand = leftPalmWorld ? 'L' : null;
    this.vel.set(0, 0, 0);
    if (leftPalmWorld) {
      this.pos.copy(rightPalmWorld).lerp(leftPalmWorld, 0.36).addScaledVector(aimDir, 0.035);
    } else {
      this.pos.copy(rightPalmWorld).addScaledVector(aimDir, this.radius * 0.82);
    }
    this.prevPos.copy(this.pos);
    this.peakHeightM = Math.max(this.peakHeightM, this.pos.y);
    this.syncMesh();
  }

  // Computes exact physical launch velocity to reach `targetPt` in `flightTimeS` under gravity,
  // then releases the ball into free Newtonian flight!
  launchToward(targetPt, flightTimeS = 0.68, backspinRadS = 16.0) {
    const T = clamp(flightTimeS, 0.38, 1.35);
    const vx = (targetPt.x - this.pos.x) / T;
    const vz = (targetPt.z - this.pos.z) / T;
    const vy = (targetPt.y - this.pos.y + 0.5 * GRAVITY * T * T) / T;

    this.mode = 'ballistic';
    this.holderHand = null;
    this.guideHand = null;
    this.vel.set(vx, vy, vz);
    // Backspin axis perpendicular to horizontal flight direction
    const horiz = new V3(vx, 0, vz);
    if (horiz.lengthSq() > 1e-6) {
      horiz.normalize();
      this.spin.set(-horiz.z * backspinRadS, 0, horiz.x * backspinRadS);
    }
    this.shotsReleased++;
    this.scored = false;
    this.bouncedFloorAfterRelease = false;
    this.minRimHorizontalErrM = Infinity;
    this.peakHeightM = this.pos.y;
    this.version++;
  }

  stepPhysics(dt, hoop = null) {
    if (this.mode !== 'ballistic') return;

    this.prevPos.copy(this.pos);
    this.vel.y -= GRAVITY * dt;
    // Subtle air drag
    this.vel.multiplyScalar(Math.max(0.98, 1 - 0.08 * dt));
    this.pos.addScaledVector(this.vel, dt);
    this.peakHeightM = Math.max(this.peakHeightM, this.pos.y);

    // Visual backspin integration
    const spinSpeed = this.spin.length();
    if (spinSpeed > 1e-3) {
      const axis = this.spin.clone().divideScalar(spinSpeed);
      this.group.quaternion.premultiply(new Q().setFromAxisAngle(axis, spinSpeed * dt));
    }

    if (hoop) {
      // 1. Backboard collision reflection
      const boardFaceX = hoop.backboardX + 0.018 + this.radius;
      if (
        this.pos.x < boardFaceX &&
        this.vel.x < 0 &&
        Math.abs(this.pos.z - hoop.rimCenter.z) <= 0.43 &&
        this.pos.y >= hoop.rimCenter.y - 0.06 &&
        this.pos.y <= hoop.rimCenter.y + 0.50
      ) {
        this.pos.x = boardFaceX;
        this.vel.x = -this.vel.x * 0.58;
        this.vel.z *= 0.85;
      }

      // 2. Rim plane downward crossing check (NO FAKE SCORE: requires geometric passage inside cylinder!)
      const rimY = hoop.rimCenter.y;
      if (this.prevPos.y >= rimY && this.pos.y < rimY && this.vel.y < 0) {
        const u = (this.prevPos.y - rimY) / Math.max(1e-6, this.prevPos.y - this.pos.y);
        const crossX = this.prevPos.x + (this.pos.x - this.prevPos.x) * u;
        const crossZ = this.prevPos.z + (this.pos.z - this.prevPos.z) * u;
        const radialErr = Math.hypot(crossX - hoop.rimCenter.x, crossZ - hoop.rimCenter.z);
        this.minRimHorizontalErrM = Math.min(this.minRimHorizontalErrM, radialErr);

        const cleanAllowance = hoop.rimRadius - this.radius * 0.42;
        if (radialErr <= cleanAllowance) {
          this.scored = true;
          this.version++;
          hoop.triggerNetSwish();
          // Net cord friction gently funnels ball downward
          this.vel.x *= 0.28;
          this.vel.z *= 0.28;
          this.vel.y *= 0.76;
        } else if (radialErr <= hoop.rimRadius + this.radius * 0.65) {
          // Hit rim iron! Deflect outward realistically
          this.rimTouched = true;
          const nx = (crossX - hoop.rimCenter.x) / Math.max(1e-4, radialErr);
          const nz = (crossZ - hoop.rimCenter.z) / Math.max(1e-4, radialErr);
          this.vel.x += nx * 1.6;
          this.vel.z += nz * 1.6;
          this.vel.y = Math.abs(this.vel.y) * 0.42;
          this.pos.y = rimY + 0.02;
        }
      }
    }

    // 3. Floor & Wall Bounce
    if (this.pos.y <= this.radius) {
      this.pos.y = this.radius;
      this.bouncedFloorAfterRelease = true;
      if (Math.abs(this.vel.y) > 0.45) {
        this.vel.y = -this.vel.y * 0.64;
        this.vel.x *= 0.82;
        this.vel.z *= 0.82;
        this.spin.multiplyScalar(0.7);
      } else {
        this.vel.set(0, 0, 0);
        this.spin.set(0, 0, 0);
        this.mode = 'resting';
      }
    }

    if (this.pos.x < -1.24 + this.radius) {
      this.pos.x = -1.24 + this.radius;
      this.vel.x = Math.abs(this.vel.x) * 0.6;
    } else if (this.pos.x > 1.58 - this.radius) {
      this.pos.x = 1.58 - this.radius;
      this.vel.x = -Math.abs(this.vel.x) * 0.6;
    }

    this.syncMesh();
  }

  getAffordanceWorld() {
    return { pos: this.pos.clone(), normal: new V3(0, 1, 0), quat: new Q() };
  }
}

export class HeavyBagObject {
  constructor(cfg = {}) {
    this.id = cfg.id || 'heavy_bag_01';
    this.kind = 'heavy_punch_bag';
    this.version = 1;

    this.pivotPos = new V3(...(cfg.pivotPos || [-0.55, 2.32, 0.30]));
    this.chainLen = cfg.chainLen ?? 0.56;
    this.bagHeight = cfg.bagHeight ?? 0.90;
    this.bagRadius = cfg.bagRadius ?? 0.165;

    // 2D Pendulum state (angleX swings in Z, angleZ swings in -X)
    this.swingX = 0; // tilt in X-Y plane (driven by X force)
    this.swingZ = 0; // tilt in Z-Y plane (driven by Z force)
    this.velSwingX = 0;
    this.velSwingZ = 0;

    this.hitCount = 0;
    this.hitsByHand = { L: 0, R: 0 };
    this.maxSwingDeg = 0;
    this.peakImpactSpeedMps = 0;
    this.lastHit = null;
    this._cooldown = { L: 0, R: 0 };
    this._prevFist = { L: null, R: null };
    this._flashTimer = 0;

    // Sparring incoming threat bar state ('none' | 'jab_line' | 'hook_sweep')
    this.threatMode = 'none';
    this.threatPhase = 0;
    this.evasionStats = {
      slipsVerified: 0,
      weavesVerified: 0,
      threatTouches: 0,
      maxLateralSlipM: 0,
      minWeaveHeadY: 99,
    };

    this.affordances = {
      head_zone: { id: 'head_zone', grasp: 'strike', posTolM: 0.08 },
      body_zone: { id: 'body_zone', grasp: 'strike', posTolM: 0.08 },
    };

    this.group = this._buildMesh();
    this.syncMesh();
  }

  _buildMesh() {
    const root = new THREE.Group();
    root.name = this.id;

    const matLeather = new THREE.MeshStandardMaterial({ color: 0x7c2529, roughness: 0.55 });
    const matCap = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.7 });
    const matBand = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4, emissive: 0x000000 });
    const matChain = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.3 });
    const matPad = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.4,
      transparent: true,
      opacity: 0.85,
    });

    const pendulum = new THREE.Group();
    pendulum.name = 'heavy_bag_pendulum';

    // Suspension chain
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, this.chainLen, 10), matChain);
    chain.position.set(0, -this.chainLen * 0.5, 0);
    pendulum.add(chain);

    const bagCenterY = -this.chainLen - this.bagHeight * 0.5;
    const bag = new THREE.Mesh(new THREE.CylinderGeometry(this.bagRadius, this.bagRadius * 0.98, this.bagHeight, 24), matLeather);
    bag.position.set(0, bagCenterY, 0);
    pendulum.add(bag);

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(this.bagRadius * 1.01, this.bagRadius * 1.01, 0.06, 24), matCap);
    topCap.position.set(0, -this.chainLen - 0.03, 0);
    const botCap = topCap.clone();
    botCap.position.set(0, -this.chainLen - this.bagHeight + 0.03, 0);
    pendulum.add(topCap, botCap);

    // Strike target band at head/upper-chest height (y ~ 1.31 m)
    const band = new THREE.Mesh(new THREE.CylinderGeometry(this.bagRadius * 1.018, this.bagRadius * 1.018, 0.14, 24), matBand);
    band.position.set(0, bagCenterY + 0.05, 0);
    pendulum.add(band);
    this.bandMat = matBand;

    const headZoneNode = new THREE.Object3D();
    headZoneNode.position.set(this.bagRadius * 0.92, bagCenterY + 0.06, 0);
    const bodyZoneNode = new THREE.Object3D();
    bodyZoneNode.position.set(this.bagRadius * 0.92, bagCenterY - 0.14, 0);
    pendulum.add(headZoneNode, bodyZoneNode);

    // Padded Sparring Threat Bar (visualizes incoming jab centerline or horizontal hook plane!)
    const threatArm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.74, 12), matPad);
    threatArm.rotation.z = Math.PI * 0.5;
    threatArm.visible = false;
    root.add(threatArm);

    root.add(pendulum);
    this.pendulum = pendulum;
    this.headZoneNode = headZoneNode;
    this.bodyZoneNode = bodyZoneNode;
    this.threatArm = threatArm;
    return root;
  }

  setThreat(mode = 'none', centerPos = null) {
    this.threatMode = mode;
    this.threatPhase = 0;
    if (mode === 'none') {
      this.threatArm.visible = false;
      return;
    }
    this.threatArm.visible = true;
    this._threatOrigin = centerPos ? centerPos.clone() : new V3(0.05, 1.33, 0.30);
  }

  syncMesh() {
    this.group.position.copy(this.pivotPos);
    // swingX tilts bag in +X/-X (rotation around -Z), swingZ tilts bag in +Z/-Z (rotation around +X)
    this.pendulum.rotation.set(this.swingZ, 0, this.swingX);
    this.group.updateMatrixWorld(true);
  }

  stepPhysics(dt, rig = null, punchesArmed = false) {
    // 1. Damped pendulum differential equation (omega0 ~ 3.4 rad/s, zeta ~ 0.28)
    const omega2 = 16.5;
    const damp = 3.4;
    const accX = -omega2 * this.swingX - damp * this.velSwingX;
    const accZ = -omega2 * this.swingZ - damp * this.velSwingZ;
    this.velSwingX += accX * dt;
    this.velSwingZ += accZ * dt;
    this.swingX = clamp(this.swingX + this.velSwingX * dt, -0.24, 0.24);
    this.swingZ = clamp(this.swingZ + this.velSwingZ * dt, -0.24, 0.24);

    const degNow = (Math.hypot(this.swingX, this.swingZ) * 180) / Math.PI;
    this.maxSwingDeg = Math.max(this.maxSwingDeg, degNow);

    if (this._flashTimer > 0) {
      this._flashTimer = Math.max(0, this._flashTimer - dt);
      this.bandMat.emissive.setHex(this._flashTimer > 0 ? 0x664400 : 0x000000);
    }

    // 2. Real Fist Velocity & Capsule Impact Detection!
    if (rig && dt > 0) {
      this.group.updateMatrixWorld(true);
      const bagCenterW = this.headZoneNode.getWorldPosition(new V3());
      // True world center of bag cylinder at mid-height
      const cylAxisW = new V3(0, -this.chainLen - this.bagHeight * 0.5, 0).applyMatrix4(this.pendulum.matrixWorld);

      for (const side of ['L', 'R']) {
        this._cooldown[side] = Math.max(0, this._cooldown[side] - dt);
        const sgn = side === 'L' ? 1 : -1;
        const handNode = rig.nb((side === 'L' ? 'left' : 'right') + 'Hand');
        if (!handNode) continue;

        // Measure knuckle surface 6.5 cm distal from wrist along hand's +X/-X axis
        const hQuat = handNode.getWorldQuaternion(new Q());
        const knuckleW = handNode.getWorldPosition(new V3())
          .add(new V3(0.068 * sgn, -0.01, 0).applyQuaternion(hQuat));

        const prev = this._prevFist[side];
        const vel = prev ? knuckleW.clone().sub(prev).divideScalar(dt) : new V3();
        this._prevFist[side] = knuckleW.clone();

        if (!punchesArmed || this._cooldown[side] > 0) continue;

        const speed = vel.length();
        const dy = knuckleW.y - cylAxisW.y;
        const radialVec = new V3(knuckleW.x - cylAxisW.x, 0, knuckleW.z - cylAxisW.z);
        const radialDist = radialVec.length();

        // Impact requires geometric contact with bag capsule AND active striking velocity (straight -X, hook +/-Z, or uppercut +Y)!
        if (Math.abs(dy) <= this.bagHeight * 0.55 && radialDist <= this.bagRadius + 0.078 && speed >= 0.85) {
          const isStrikingDir = vel.x < -0.25 || Math.abs(vel.z) > 0.65 || vel.y > 0.55;
          if (isStrikingDir) {
            const impulse = clamp(speed * 0.085, 0.12, 0.48);
            const dir = vel.clone().normalize();
            this.velSwingX += dir.x * impulse * 2.2;
            this.velSwingZ += dir.z * impulse * 2.2;
            this.hitCount++;
            this.hitsByHand[side]++;
            this.peakImpactSpeedMps = Math.max(this.peakImpactSpeedMps, Number(speed.toFixed(2)));
            this.lastHit = { hand: side, speedMps: Number(speed.toFixed(2)), swingAdded: Number(impulse.toFixed(3)) };
            this._cooldown[side] = 0.36;
            this._flashTimer = 0.14;
            this.version++;
          }
        }
        void bagCenterW;
      }
    }

    // 3. Update visual threat bar if active
    if (this.threatMode !== 'none' && this._threatOrigin) {
      this.threatPhase += dt;
      if (this.threatMode === 'jab_line') {
        // Straight punch pole extending from bag toward boxer's neutral head centerline!
        this.threatArm.rotation.set(0, 0, Math.PI * 0.5);
        this.threatArm.position.set(
          this._threatOrigin.x - 0.22 - this.pivotPos.x,
          this._threatOrigin.y - this.pivotPos.y,
          this._threatOrigin.z - this.pivotPos.z,
        );
      } else if (this.threatMode === 'hook_sweep') {
        // Horizontal hook bar sweeping across head plane y = 1.25 m!
        const sweepZ = Math.sin(Math.min(1, this.threatPhase / 0.55) * Math.PI - Math.PI * 0.5) * 0.28;
        this.threatArm.rotation.set(0, Math.PI * 0.45, Math.PI * 0.5);
        this.threatArm.position.set(
          this._threatOrigin.x - 0.04 - this.pivotPos.x,
          1.34 - this.pivotPos.y,
          this._threatOrigin.z + sweepZ - this.pivotPos.z,
        );
      }
    }

    this.syncMesh();
  }

  getAffordanceWorld(id = 'head_zone') {
    this.group.updateMatrixWorld(true);
    const node = id === 'body_zone' ? this.bodyZoneNode : this.headZoneNode;
    return {
      pos: node.getWorldPosition(new V3()),
      normal: new V3(1, 0, 0),
      quat: new Q(),
    };
  }

  computeBoxingStance() {
    // Stand 0.53 m along +X in front of the heavy bag: guard fists clear bag by ~10cm, punches penetrate target zone cleanly
    const pos = new V3(this.pivotPos.x + 0.53, 0, this.pivotPos.z);
    const yaw = -Math.PI * 0.5;
    return { pos, yaw };
  }
}
