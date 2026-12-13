// Authoritative Interactive Object Profiles & 3D Fixtures (Spec §3.3, §9.1, §10, §11).
// Scene meshes and semantic state share a single authoritative source of truth—zero drift.
import * as THREE from 'three';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

// 1. Revolute Hinged Casement Window (`window_01`)
export class HingedWindowObject {
  constructor(cfg = {}) {
    this.id = cfg.id || 'window_01';
    this.kind = 'hinged_panel';
    this.version = 1;

    // Hinge world anchor at the +Z post on the left wall (x = -1.30).
    // Sash extends along -Z in [0, -sashWidth]; rotating by -q around +Y swings the sash INWARD (+X) into the room
    // with its indoor (+X) handle facing directly toward the approaching actor!
    this.hingePos = new V3(...(cfg.hingePos || [-1.30, 0.86, 0.82]));
    this.sashWidth = cfg.sashWidth ?? 0.48;
    this.sashHeight = cfg.sashHeight ?? 0.74;
    this.handleRadius = cfg.handleRadius ?? 0.42;
    this.handleHeightLocal = cfg.handleHeightLocal ?? 0.29; // y = 0.86 + 0.29 = 1.15 m

    this.joint = {
      type: 'revolute',
      axis: [0, -1, 0],
      limitsRad: cfg.limitsRad || [0.0, 1.20],
      qInitial: cfg.qInitial ?? 0.90,
      q: cfg.qInitial ?? 0.90,
      qClosed: cfg.qClosed ?? 0.0,
      jamAngleRad: cfg.jamAngleRad ?? null, // Fault injection B06 (e.g. 0.35)
      locked: Boolean(cfg.locked),
    };

    this.holderHand = null;
    this.interactions = ['inspect', 'approach', 'grasp', 'rotate_joint', 'release'];
    this.affordances = {
      handle: {
        id: 'handle',
        grasp: 'cylindrical',
        allowedHands: cfg.allowedHands || ['L', 'R'],
        posTolM: 0.025,
        establishTicks: 4,
        checkOrientation: false,
      },
      frame: {
        id: 'frame',
        grasp: 'palm_contact',
        allowedHands: ['L', 'R'],
        posTolM: 0.025,
      },
    };

    this.group = this._buildMesh();
    this.syncMesh();
  }

  _buildMesh() {
    const root = new THREE.Group();
    root.name = this.id;
    const matFrame = new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.85 });
    const matSash = new THREE.MeshStandardMaterial({ color: 0xf2ece1, roughness: 0.75 });
    const matGlass = new THREE.MeshStandardMaterial({
      color: 0x6996c2,
      roughness: 0.2,
      transparent: true,
      opacity: 0.42,
    });
    const matMetal = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.4, metalness: 0.6 });
    const matNight = new THREE.MeshBasicMaterial({ color: 0x1c2a3f });

    const W = this.sashWidth + 0.06;
    const H = this.sashHeight + 0.06;
    const midZ = -this.sashWidth * 0.5;

    // Fixed outer wall frame & dark night backdrop along the left wall
    const backdrop = new THREE.Mesh(new THREE.BoxGeometry(0.02, H - 0.02, W - 0.02), matNight);
    backdrop.position.set(-0.025, this.sashHeight * 0.5, midZ);
    root.add(backdrop);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, W + 0.08), matFrame);
    sill.position.set(0.02, -0.025, midZ);
    root.add(sill);

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, W), matFrame);
    topBar.position.set(0, this.sashHeight + 0.02, midZ);
    root.add(topBar);

    const hingePost = new THREE.Mesh(new THREE.BoxGeometry(0.06, H, 0.04), matFrame);
    hingePost.position.set(0, this.sashHeight * 0.5, 0.02);
    root.add(hingePost);

    const latchPost = new THREE.Mesh(new THREE.BoxGeometry(0.06, H, 0.04), matFrame);
    latchPost.position.set(0, this.sashHeight * 0.5, -this.sashWidth - 0.02);
    root.add(latchPost);

    // Pivoting casement sash hinged at local (0, 0, 0), extending along -Z in [0, -sashWidth]
    const sashPivot = new THREE.Group();
    sashPivot.name = `${this.id}_sash_pivot`;

    const railB = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.04, this.sashWidth), matSash);
    railB.position.set(0, 0.02, midZ);
    const railT = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.04, this.sashWidth), matSash);
    railT.position.set(0, this.sashHeight - 0.02, midZ);
    const stileHinge = new THREE.Mesh(new THREE.BoxGeometry(0.036, this.sashHeight, 0.04), matSash);
    stileHinge.position.set(0, this.sashHeight * 0.5, -0.02);
    const stileLatch = new THREE.Mesh(new THREE.BoxGeometry(0.036, this.sashHeight, 0.045), matSash);
    stileLatch.position.set(0, this.sashHeight * 0.5, -this.sashWidth + 0.022);

    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.01, this.sashHeight - 0.08, this.sashWidth - 0.08),
      matGlass,
    );
    glass.position.set(0, this.sashHeight * 0.5, midZ);
    sashPivot.add(railB, railT, stileHinge, stileLatch, glass);

    // Handle node attached on indoor (+X) face in sash-local space! Moves automatically with hinge rotation q.
    const handleAnchor = new THREE.Group();
    handleAnchor.name = 'window_handle';
    handleAnchor.position.set(0.042, this.handleHeightLocal, -this.handleRadius);

    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.022, 0.022), matMetal);
    stem.position.set(-0.016, 0, 0);
    const gripBar = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.105, 12), matMetal);
    gripBar.position.set(0.004, -0.02, 0);
    handleAnchor.add(stem, gripBar);
    sashPivot.add(handleAnchor);

    root.add(sashPivot);
    this.sashPivot = sashPivot;
    this.handleNode = handleAnchor;
    return root;
  }

  syncMesh() {
    this.group.position.copy(this.hingePos);
    // Rotate around -Y: maps local (0, 0, -handleRadius) -> (+sin(q)*R, 0, -cos(q)*R) inward into +X room!
    this.sashPivot.rotation.set(0, -this.joint.q, 0);
    this.group.updateMatrixWorld(true);
  }

  // Candidate kinematic step driven ONLY when grasp contact is established!
  stepJointToward(targetQ, maxStepRad) {
    if (this.joint.locked) {
      return { moved: false, blocked: true, reason: 'joint_locked', q: this.joint.q };
    }
    const cur = this.joint.q;
    const clampedGoal = clamp(targetQ, this.joint.limitsRad[0], this.joint.limitsRad[1]);
    const delta = clamp(clampedGoal - cur, -maxStepRad, maxStepRad);
    const nextQ = cur + delta;

    // Check mechanical jam / obstruction fault (B06)
    if (this.joint.jamAngleRad != null) {
      if (cur >= this.joint.jamAngleRad && nextQ < this.joint.jamAngleRad) {
        this.joint.q = this.joint.jamAngleRad;
        this.version++;
        this.syncMesh();
        return { moved: Math.abs(this.joint.q - cur) > 1e-5, blocked: true, reason: 'joint_blocked', q: this.joint.q };
      }
    }

    this.joint.q = nextQ;
    this.version++;
    this.syncMesh();
    return { moved: Math.abs(nextQ - cur) > 1e-6, blocked: false, reason: null, q: this.joint.q };
  }

  getAffordanceWorld(id = 'handle') {
    this.group.updateMatrixWorld(true);
    if (id === 'handle') {
      const pos = this.handleNode.getWorldPosition(new V3());
      const q = this.sashPivot.getWorldQuaternion(new Q());
      // Indoor face normal (+X, slightly +Z toward stance) rotated with sash
      const normal = new V3(1, 0, 0.22).normalize().applyQuaternion(q);
      return { pos, normal, quat: q };
    }
    const pos = this.hingePos.clone().add(new V3(0.04, this.handleHeightLocal, -this.sashWidth * 0.5));
    return { pos, normal: new V3(1, 0, 0), quat: new Q() };
  }

  // Optimal stance point in front of the indoor sash face based on actual wall placement (adapts in B04!).
  computeOptimalStance() {
    const wideExtra = Math.max(0, (this.joint?.q || 0) - 0.92);
    const x = this.hingePos.x + 0.35 + wideExtra * 0.25;
    const z = this.hingePos.z - 0.01 + wideExtra * 0.30;
    const openHandleW = this.getAffordanceWorld('handle').pos;
    const closedHandleW = new V3(
      this.hingePos.x + 0.042,
      this.hingePos.y + this.handleHeightLocal,
      this.hingePos.z - this.handleRadius,
    );
    const aimPt = openHandleW.clone().lerp(closedHandleW, 0.45);
    const yaw = Math.atan2(aimPt.x - x, aimPt.z - z);
    return { pos: new V3(x, 0, z), yaw };
  }

  isClosed(tolRad = (2 * Math.PI) / 180) {
    return Math.abs(this.joint.q - this.joint.qClosed) <= tolRad;
  }

  getObstacleAABB() {
    const tipX = this.hingePos.x + Math.sin(this.joint.q) * this.sashWidth;
    const tipZ = this.hingePos.z - Math.cos(this.joint.q) * this.sashWidth;
    return {
      id: `${this.id}_sash`,
      minX: Math.min(this.hingePos.x, tipX) - 0.03,
      maxX: Math.max(this.hingePos.x, tipX) + 0.03,
      minZ: Math.min(this.hingePos.z, tipZ) - 0.03,
      maxZ: Math.max(this.hingePos.z, tipZ) + 0.03,
    };
  }
}

// 2. Movable Study Chair (`chair_01`)
export class MovableChairObject {
  constructor(cfg = {}) {
    this.id = cfg.id || 'chair_01';
    this.kind = 'movable_chair';
    this.version = 1;

    this.pos = new V3(...(cfg.pos || [0, 0, -0.16]));
    this.yaw = cfg.yaw ?? 0;
    this.seatHeight = cfg.seatHeight ?? 0.48;
    this.seatWidth = cfg.seatWidth ?? 0.44;
    this.seatDepth = cfg.seatDepth ?? 0.42;
    this.backHeight = cfg.backHeight ?? 0.88;
    this.occupiedBy = cfg.occupiedBy ?? 'actor';
    this.holderHand = null;

    this.limits = cfg.limits || { minX: -0.95, maxX: 0.95, minZ: -1.05, maxZ: -0.10 };
    this.affordances = {
      seat: { id: 'seat', grasp: 'support', posTolM: 0.03 },
      back_grip: {
        id: 'back_grip',
        grasp: 'cylindrical',
        allowedHands: ['L', 'R'],
        posTolM: 0.025,
        establishTicks: 4,
      },
    };

    this.group = this._buildMesh();
    this.syncMesh();
  }

  _buildMesh() {
    const g = new THREE.Group();
    g.name = this.id;
    const matCushion = new THREE.MeshStandardMaterial({ color: 0x4b5362, roughness: 0.85 });
    const matFrame = new THREE.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.6 });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(this.seatWidth, 0.045, this.seatDepth), matCushion);
    seat.position.set(0, this.seatHeight - 0.022, 0);
    g.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(this.seatWidth * 0.94, 0.28, 0.04), matCushion);
    back.position.set(0, this.backHeight - 0.14, -this.seatDepth * 0.5 + 0.02);
    g.add(back);

    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, this.backHeight - this.seatHeight, 0.03), matFrame);
      post.position.set(sx * (this.seatWidth * 0.36), (this.seatHeight + this.backHeight) * 0.5 - 0.04, -this.seatDepth * 0.5 + 0.02);
      g.add(post);
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, this.seatHeight - 0.04, 10), matFrame);
        leg.position.set(sx * (this.seatWidth * 0.42), (this.seatHeight - 0.04) * 0.5, sz * (this.seatDepth * 0.42));
        g.add(leg);
      }
    }

    const backGrip = new THREE.Object3D();
    backGrip.name = 'chair_back_grip';
    backGrip.position.set(0, this.backHeight, -this.seatDepth * 0.5 + 0.02);
    g.add(backGrip);

    const seatAnchor = new THREE.Object3D();
    seatAnchor.name = 'chair_seat_anchor';
    seatAnchor.position.set(0, this.seatHeight + 0.045, 0.02);
    g.add(seatAnchor);

    this.backGripNode = backGrip;
    this.seatAnchorNode = seatAnchor;
    return g;
  }

  syncMesh() {
    this.group.position.copy(this.pos);
    this.group.rotation.set(0, this.yaw, 0);
    this.group.updateMatrixWorld(true);
  }

  tryTranslate(dx, dz, obstacles = []) {
    const nx = this.pos.x + dx;
    const nz = this.pos.z + dz;
    if (nx < this.limits.minX || nx > this.limits.maxX || nz < this.limits.minZ || nz > this.limits.maxZ) {
      return { ok: false, reason: 'chair_out_of_bounds' };
    }
    const hw = this.seatWidth * 0.5;
    const hd = this.seatDepth * 0.5;
    for (const ob of obstacles) {
      if (ob.disabled || ob.id === this.id || ob.allowChairUnder) continue;
      if (nx + hw > ob.minX && nx - hw < ob.maxX && nz + hd > ob.minZ && nz - hd < ob.maxZ) {
        return { ok: false, reason: 'collision_blocked', blocker: ob.id };
      }
    }
    this.pos.x = nx;
    this.pos.z = nz;
    this.version++;
    this.syncMesh();
    return { ok: true };
  }

  getAffordanceWorld(id = 'seat') {
    this.group.updateMatrixWorld(true);
    const q = this.group.getWorldQuaternion(new Q());
    if (id === 'back_grip') {
      const pos = this.backGripNode.getWorldPosition(new V3());
      const normal = new V3(0, 0, -1).applyQuaternion(q);
      return { pos, normal, quat: q };
    }
    const pos = this.seatAnchorNode.getWorldPosition(new V3());
    return { pos, normal: new V3(0, 1, 0), quat: q };
  }

  computeSitApproachStance() {
    this.group.updateMatrixWorld(true);
    // Stand 12 cm in front of the seat cushion front edge (+0.33 m from chair center), clear of desk rear (+0.05)
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    const fz = 0.33;
    return {
      pos: new V3(this.pos.x + fz * s, 0, this.pos.z + fz * c),
      yaw: this.yaw,
    };
  }

  computePushGripStance() {
    this.group.updateMatrixWorld(true);
    // Stand behind the backrest (-0.46 m along chair forward) facing the backrest (yaw = chair.yaw)
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    const bz = -0.46;
    return {
      pos: new V3(this.pos.x + bz * s, 0, this.pos.z + bz * c),
      yaw: this.yaw,
    };
  }

  getObstacleAABB() {
    return {
      id: this.id,
      disabled: this.occupiedBy === 'actor',
      minX: this.pos.x - this.seatWidth * 0.52,
      maxX: this.pos.x + this.seatWidth * 0.52,
      minZ: this.pos.z - this.seatDepth * 0.52,
      maxZ: this.pos.z + this.seatDepth * 0.52,
    };
  }
}

// 3. Parametric Linear Slider (`slider_01`) — works in both `desk_stream` and `study_room`!
export class SliderObject {
  constructor(cfg = {}) {
    this.id = cfg.id || 'slider_01';
    this.kind = 'linear_slider';
    this.version = 1;

    this.startPos = new V3(...(cfg.startPos || [-0.39, 1.055, 0.45]));
    this.endPos = new V3(...(cfg.endPos || [-0.24, 1.055, 0.45]));
    this.value = cfg.initialValue ?? 0.80;
    this.holderHand = null;
    this.onValueCommitted = cfg.onValueChanged || null;
    this.faultUnreachable = Boolean(cfg.faultUnreachable);

    this.affordances = {
      knob: {
        id: 'knob',
        grasp: 'pinch',
        allowedHands: ['L', 'R'],
        posTolM: 0.015,
        establishTicks: 4,
      },
    };

    this.group = this._buildMesh();
    this.syncMesh();
  }

  _buildMesh() {
    const g = new THREE.Group();
    g.name = this.id;
    const len = this.startPos.distanceTo(this.endPos);
    const track = new THREE.Mesh(
      new THREE.BoxGeometry(len + 0.016, 0.008, 0.014),
      new THREE.MeshStandardMaterial({ color: 0x344250, roughness: 0.7 }),
    );
    const fill = new THREE.Mesh(
      new THREE.BoxGeometry(len, 0.010, 0.008),
      new THREE.MeshBasicMaterial({ color: 0x7fd4c9 }),
    );
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.013, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xbef0e8, roughness: 0.3 }),
    );
    g.add(track, fill, knob);
    this.trackMesh = track;
    this.fillMesh = fill;
    this.knobMesh = knob;
    return g;
  }

  pointAt(val, out = new V3()) {
    return out.lerpVectors(this.startPos, this.endPos, clamp(val, 0, 1));
  }

  syncMesh() {
    const mid = this.startPos.clone().lerp(this.endPos, 0.5);
    this.trackMesh.position.copy(mid);
    const knobPos = this.pointAt(this.value);
    this.knobMesh.position.copy(knobPos);
    const fillMid = this.startPos.clone().lerp(knobPos, 0.5);
    fillMid.y += 0.001;
    this.fillMesh.position.copy(fillMid);
    this.fillMesh.scale.x = Math.max(0.02, this.value);
    this.group.updateMatrixWorld(true);
  }

  // Updates value ONLY from actual solved fingertip world position while pinch contact is valid!
  driveFromWorldPoint(worldPt) {
    const rail = this.endPos.clone().sub(this.startPos);
    const lenSq = rail.lengthSq();
    if (lenSq < 1e-8) return this.value;
    const proj = clamp(worldPt.clone().sub(this.startPos).dot(rail) / lenSq, 0, 1);
    if (Math.abs(proj - this.value) > 1e-4) {
      this.value = proj;
      this.version++;
      this.syncMesh();
      this.onValueCommitted?.(this.value);
    }
    return this.value;
  }

  setValueDirect(v) {
    this.value = clamp(v, 0, 1);
    this.version++;
    this.syncMesh();
    this.onValueCommitted?.(this.value);
  }

  getAffordanceWorld() {
    const pos = this.pointAt(this.value);
    if (this.faultUnreachable) {
      // Displace target out of arm reach (+0.85 m away) for B/D1 unreachable fault verification
      pos.x -= 0.75;
      pos.z += 0.45;
    }
    return { pos, normal: new V3(0, 1, 0), quat: new Q() };
  }
}

// 4. Debug Visualization Overlay (Path, Foot Support Locks, Contact Anchors)
export class DebugOverlay {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'orchestration_debug_overlay';
    this.group.visible = false;
    scene.add(this.group);

    this.pathLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]),
      new THREE.LineBasicMaterial({ color: 0x5eead4 }),
    );
    this.footMarkers = {
      L: new THREE.Mesh(new THREE.RingGeometry(0.03, 0.048, 20), new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })),
      R: new THREE.Mesh(new THREE.RingGeometry(0.03, 0.048, 20), new THREE.MeshBasicMaterial({ color: 0xf472b6, side: THREE.DoubleSide })),
    };
    this.footMarkers.L.rotation.x = -Math.PI * 0.5;
    this.footMarkers.R.rotation.x = -Math.PI * 0.5;

    this.targetMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.016, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, wireframe: true }),
    );
    this.targetMarker.visible = false;

    this.group.add(this.pathLine, this.footMarkers.L, this.footMarkers.R, this.targetMarker);
  }

  setVisible(on) {
    this.group.visible = Boolean(on);
  }

  setPath(waypoints = []) {
    if (!waypoints || waypoints.length < 2) {
      this.pathLine.visible = false;
      return;
    }
    const pts = waypoints.map((p) => new V3(p.x, (p.y || 0) + 0.012, p.z));
    this.pathLine.geometry.dispose();
    this.pathLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    this.pathLine.visible = true;
  }

  updateFeet(legIk) {
    if (!legIk.enabled) {
      this.footMarkers.L.visible = false;
      this.footMarkers.R.visible = false;
      return;
    }
    for (const s of ['L', 'R']) {
      const m = this.footMarkers[s];
      const obs = legIk.observed[s].soleWorld;
      m.visible = true;
      m.position.set(obs.x, Math.max(0.004, obs.y + 0.004), obs.z);
      m.material.color.setHex(legIk.feet[s].locked ? 0x22c55e : 0xf97316);
    }
  }

  setTargetAnchor(pos = null) {
    if (!pos) {
      this.targetMarker.visible = false;
      return;
    }
    this.targetMarker.visible = true;
    this.targetMarker.position.copy(pos);
  }
}
