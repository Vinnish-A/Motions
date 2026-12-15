// Persistent Shared 3D Pen Holder & 5-Pen Physical State Machine (`site/fixtures/pen-holder-prop.js`).
// Attached to `rig._sharedPenHolderProp` at `{ x: 0.30, z: 0.49 }` on `cfg.desk.top` (works seamlessly
// across both `desk_stream` y=1.00m and `study_room` y=0.72m), with dynamic working-position sliding
// (`WORK_HOLDER_POS = { x: 0.20, z: 0.39 }`) for comfortable single-arm angled pen drop tidying.
//
// Contains:
//   - Pen 0 (`hero_old_pen`): translucent-yellow old ballpoint pen (`0xd8a62e` barrel + dark ink core + worn white clip)
//   - Pens 1..4: 4 distinct colored pens (navy, crimson, teal, warm ivory)
//
// Persistent States:
//   - `state`: `'upright' | 'tipped_scattered'`
//   - `heroOffscreen`: boolean (`true` when `hero_old_pen` has rolled across front desk edge z -> 0.76+ out of frame)
//   - `heroCaughtInHand`: boolean (`true` when caught in cupped palms during A02)
//   - `pens[i].restPose`: `{ x, y, z, yaw }` exact rolled world resting coordinates for true 1-by-1 physical pickup!
import * as THREE from 'three';
import { ease, toon } from '../stage/rig.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const UP = new V3(0, 1, 0);

export const HOLDER_POS = { x: 0.30, z: 0.49 };
export const WORK_HOLDER_POS = { x: 0.165, z: 0.315 };
export const HOLDER_R = 0.036;
export const HOLDER_H = 0.105;
export const PEN_L = 0.138;
export const PEN_R = 0.0046;

export const TIP_DIR = new V3(-0.92, 0, -0.39).normalize();
export const TIP_AXIS = new V3().crossVectors(UP, TIP_DIR).normalize();

// Slot 0 is `hero_old_pen` (translucent-yellow old ballpoint pen); Slots 1..4 are 4 distinct colored pens.
// Scattered offsets (`scatterDx`, `scatterDz`) relative to HOLDER_POS fan out naturally across the open notebook
// along TIP_DIR with >= 7.5cm pairwise separation and comfortable single-arm right-hand reach!
export const SHARED_PEN_SPECS = [
  {
    index: 0,
    id: 'hero_old_pen',
    isHero: true,
    color: 0xd8a62e,
    clipColor: 0xebe6d8,
    slotX: 0.000,
    slotZ: 0.011,
    leanX: -0.04,
    leanZ: 0.12,
    delay: 0.00,
    scatterDx: -0.10,
    scatterDz: 0.04,
    offscreenDx: -0.15,
    yaw: 0.14,
  },
  {
    index: 1,
    id: 'pen_navy',
    isHero: false,
    color: 0x29487d,
    clipColor: 0xe6e4de,
    slotX: -0.011,
    slotZ: -0.007,
    leanX: -0.12,
    leanZ: 0.06,
    delay: 0.035,
    scatterDx: -0.25,
    scatterDz: -0.18, // (0.11, z=0.31)
    yaw: 0.18,
  },
  {
    index: 2,
    id: 'pen_crimson',
    isHero: false,
    color: 0xb84646,
    clipColor: 0xe6e4de,
    slotX: 0.010,
    slotZ: -0.009,
    leanX: 0.11,
    leanZ: -0.09,
    delay: 0.070,
    scatterDx: -0.30,
    scatterDz: -0.23, // (0.06, z=0.27)
    yaw: -0.14,
  },
  {
    index: 3,
    id: 'pen_teal',
    isHero: false,
    color: 0x3b7a6c,
    clipColor: 0xe6e4de,
    slotX: -0.012,
    slotZ: 0.008,
    leanX: -0.13,
    leanZ: -0.05,
    delay: 0.105,
    scatterDx: -0.35,
    scatterDz: -0.17, // (0.00, z=0.32)
    yaw: 0.22,
  },
  {
    index: 4,
    id: 'pen_ivory',
    isHero: false,
    color: 0xdedad0,
    clipColor: 0xc8c4ba,
    slotX: 0.012,
    slotZ: 0.008,
    leanX: 0.12,
    leanZ: 0.08,
    delay: 0.140,
    scatterDx: -0.40,
    scatterDz: -0.22, // (-0.06, z=0.28)
    yaw: -0.16,
  },
];

export const SHARED_PROP_KEY = '_sharedPenHolderProp';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;

export function deskSurfaceY(cfg, x, z) {
  const deskTop = cfg.desk.top;
  const nb = cfg.notebook;
  if (!nb) return deskTop;
  const dx = x - nb.x;
  const dz = z - nb.z;
  const c = Math.cos(nb.rotY);
  const s = Math.sin(nb.rotY);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const mx = nb.w * 0.5 - Math.abs(lx);
  const mz = nb.d * 0.5 - Math.abs(lz);
  const margin = Math.min(mx, mz);
  if (margin <= -0.012) return deskTop;
  const k = clamp((margin + 0.012) / 0.022, 0, 1);
  return mix(deskTop, nb.top, ease.sine(k));
}

function addOutline(parent, mesh, width = 0.001) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x1c1418, side: THREE.BackSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.ow = { value: width };
    sh.vertexShader = 'uniform float ow;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      'vec3 transformed = position + normal * ow;',
    );
  };
  const out = new THREE.Mesh(mesh.geometry, mat);
  out.position.copy(mesh.position);
  out.quaternion.copy(mesh.quaternion);
  out.scale.copy(mesh.scale);
  parent.add(out);
}

function buildPenMesh(spec) {
  const pen = new THREE.Group();
  pen.name = spec.id;

  if (spec.isHero) {
    // Translucent-yellow old ballpoint pen (`0xd8a62e`) with visible dark ink refill core & worn white clip!
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(PEN_R * 0.36, PEN_R * 0.36, PEN_L * 0.72, 8),
      new THREE.MeshBasicMaterial({ color: 0x2c2218 }),
    );
    core.position.y = PEN_L * 0.02;
    pen.add(core);

    const barrelMat = new THREE.MeshPhysicalMaterial({
      color: spec.color,
      roughness: 0.28,
      metalness: 0.02,
      transparent: true,
      opacity: 0.82,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(PEN_R, PEN_R, PEN_L * 0.76, 12), barrelMat);
    body.position.y = PEN_L * 0.04;
    pen.add(body);

    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(PEN_R * 1.05, PEN_R * 0.96, PEN_L * 0.16, 10),
      toon(0xb88922),
    );
    grip.position.y = -PEN_L * 0.36;
    pen.add(grip);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(PEN_R * 0.94, PEN_L * 0.08, 10), toon(0xc8c2b4));
    tip.rotation.x = Math.PI;
    tip.position.y = -PEN_L * 0.48;
    pen.add(tip);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(PEN_R * 0.92, PEN_R, PEN_L * 0.065, 10), toon(0xeae4d3));
    cap.position.y = PEN_L * 0.45;
    pen.add(cap);

    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.0020, PEN_L * 0.29, 0.0028), toon(spec.clipColor));
    clip.position.set(0, PEN_L * 0.28, PEN_R + 0.0011);
    pen.add(clip);

    addOutline(pen, body, 0.0008);
  } else {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(PEN_R, PEN_R, PEN_L * 0.76, 10), toon(spec.color));
    body.position.y = PEN_L * 0.04;
    pen.add(body);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(PEN_R * 1.06, PEN_R * 0.96, PEN_L * 0.16, 10), toon(0x23262e));
    grip.position.y = -PEN_L * 0.36;
    pen.add(grip);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(PEN_R * 0.96, PEN_L * 0.08, 10), toon(0xd0d2d8));
    tip.rotation.x = Math.PI;
    tip.position.y = -PEN_L * 0.48;
    pen.add(tip);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(PEN_R * 0.92, PEN_R, PEN_L * 0.06, 10), toon(0xdcdad4));
    cap.position.y = PEN_L * 0.45;
    pen.add(cap);

    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.0018, PEN_L * 0.28, 0.0026), toon(spec.clipColor));
    clip.position.set(0, PEN_L * 0.28, PEN_R + 0.001);
    pen.add(clip);

    addOutline(pen, body, 0.0008);
  }
  return pen;
}

export function computeHolderTransform(cfg, basePos, tiltRad, slideDist, outPos = new V3(), outQuat = new Q(), tipDir = TIP_DIR) {
  const deskTop = cfg.desk.top;
  const tipAxis = new V3().crossVectors(UP, tipDir).normalize();
  const pivot = new V3(basePos.x + tipDir.x * HOLDER_R, deskTop, basePos.z + tipDir.z * HOLDER_R);
  outQuat.setFromAxisAngle(tipAxis, tiltRad);
  const relBase = new V3(-tipDir.x * HOLDER_R, 0, -tipDir.z * HOLDER_R).applyQuaternion(outQuat);
  outPos.copy(pivot).add(relBase).addScaledVector(tipDir, slideDist);

  const mouth = new V3(0, HOLDER_H, 0).applyQuaternion(outQuat).add(outPos);
  const mouthFloor = deskSurfaceY(cfg, mouth.x, mouth.z) + HOLDER_R * Math.sin(Math.max(0, tiltRad));
  if (mouth.y < mouthFloor) {
    outPos.y += mouthFloor - mouth.y;
  }
  if (outPos.y < deskTop) outPos.y = deskTop;
  return { pos: outPos, quat: outQuat };
}

export class PenHolderProp {
  constructor(rig, cfg) {
    this.rig = rig;
    this.cfg = cfg;
    this.basePos = { x: HOLDER_POS.x, z: HOLDER_POS.z };
    this.uprightOff = { x: 0, z: 0 };
    this.state = 'upright'; // 'upright' | 'tipped_scattered'
    this.heroOffscreen = false;
    this.heroCaughtInHand = false;
    this.hidden = false; // host-driven (e.g. lights out): stays hidden until setHidden(false), whatever clips run
    this._offscreenFired = false;
    this.tiltRad = 0;
    this.slideDist = 0;
    this.deskShake = { active: false, elapsed: 0, intensity: 1.0, dz: 0, pitch: 0, peakDz: 0 };

    this.root = new THREE.Group();
    this.root.name = 'shared_pen_holder_prop';

    this.holder = new THREE.Group();
    this.holder.name = 'pen_holder_body';
    const outerMat = toon(0x4f6d75);
    const innerMat = toon(0x2c3f45, { side: THREE.BackSide });
    const rimMat = toon(0xd8cfc0);

    const wall = new THREE.Mesh(new THREE.CylinderGeometry(HOLDER_R, HOLDER_R * 0.94, HOLDER_H, 24, 1, true), outerMat);
    wall.position.y = HOLDER_H * 0.5;
    this.holder.add(wall);

    const inner = new THREE.Mesh(new THREE.CylinderGeometry(HOLDER_R * 0.89, HOLDER_R * 0.84, HOLDER_H * 0.95, 24, 1, true), innerMat);
    inner.position.y = HOLDER_H * 0.5 + 0.002;
    this.holder.add(inner);

    const bottom = new THREE.Mesh(new THREE.CircleGeometry(HOLDER_R * 0.94, 24), toon(0x3a5258));
    bottom.rotation.x = Math.PI / 2;
    bottom.position.y = 0.001;
    this.holder.add(bottom);

    const innerFloor = new THREE.Mesh(new THREE.CircleGeometry(HOLDER_R * 0.84, 24), toon(0x25353a));
    innerFloor.rotation.x = -Math.PI / 2;
    innerFloor.position.y = 0.004;
    this.holder.add(innerFloor);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(HOLDER_R * 0.95, 0.0024, 8, 24), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = HOLDER_H;
    this.holder.add(rim);

    addOutline(this.holder, wall, 0.0011);
    this.root.add(this.holder);

    // soft contact shadow under the cup (follows the holder; hidden with the root)
    {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64;
      const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 3, 32, 32, 30);
      gr.addColorStop(0, 'rgba(0,0,0,0.48)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.24)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(HOLDER_R * 3.1, HOLDER_R * 2.8),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
      this.shadow.name = 'pen_holder_shadow';
      this.shadow.rotation.x = -Math.PI / 2; this.shadow.renderOrder = -1;
      this.root.add(this.shadow);
    }

    this.pens = SHARED_PEN_SPECS.map((spec) => {
      const mesh = buildPenMesh(spec);
      this.root.add(mesh);
      return {
        index: spec.index,
        id: spec.id,
        isHero: spec.isHero,
        spec,
        mesh,
        inHolder: true,
        offscreen: false,
        restPose: { x: HOLDER_POS.x + spec.slotX, y: cfg.desk.top + PEN_L * 0.5 + 0.006, z: HOLDER_POS.z + spec.slotZ, yaw: spec.yaw },
      };
    });

    rig.scene.add(this.root);
    this.resetUpright();
  }

  syncCfg(cfg) {
    if (cfg) this.cfg = cfg;
    if (this.state === 'upright') {
      this.placeHolderUpright(this.uprightOff.x, this.uprightOff.z);
      for (const p of this.pens) {
        if (p.inHolder) this.placePenInSlot(p.index, 0);
      }
    }
  }

  restTiltAngle() {
    const deskTop = this.cfg.desk.top;
    const nbStep = Math.max(0, (this.cfg.notebook?.top ?? deskTop) - deskTop);
    return Math.PI * 0.5 - Math.atan2(nbStep, HOLDER_H);
  }

  // Real physical inverted-pendulum cup topple triggered by sharp under-desk knee impact:
  //   0.00..0.15s: slow teeter climbing toward 0.32 rad base-edge balance threshold
  //   0.15..0.33s: quadratic/cubic gravitational acceleration slamming "啪!" onto desktop restTilt
  //   >= 0.33s: crisp wood-on-wood 0.062 rad damped rebound bounce
  computePendulumTopple(dtSinceImpact) {
    if (dtSinceImpact < 0) {
      return { tiltRad: 0, slideDist: 0, elapsedAfterSpill: -1 };
    }
    const restTilt = this.restTiltAngle();
    if (dtSinceImpact < 0.15) {
      const u1 = dtSinceImpact / 0.15;
      const tiltRad = 0.32 * (0.72 * ease.out(u1) + 0.28 * u1) + 0.026 * Math.sin(u1 * Math.PI * 2.0);
      return { tiltRad, slideDist: 0.002 * u1, elapsedAfterSpill: -1 };
    }
    if (dtSinceImpact < 0.33) {
      const u2 = (dtSinceImpact - 0.15) / 0.18;
      const gravAccel = 0.55 * (u2 * u2) + 0.45 * (u2 * u2 * u2);
      const tiltRad = mix(0.32, restTilt, gravAccel);
      const slideDist = 0.002 + 0.008 * gravAccel;
      return { tiltRad, slideDist, elapsedAfterSpill: dtSinceImpact - 0.21 };
    }
    const bt = dtSinceImpact - 0.33;
    const bounce = Math.abs(Math.sin(bt * 22.0)) * Math.exp(-bt * 10.5) * 0.062;
    return {
      tiltRad: restTilt - bounce,
      slideDist: 0.010 + 0.004 * ease.out(clamp(bt / 0.28, 0, 1)),
      elapsedAfterSpill: dtSinceImpact - 0.21,
    };
  }

  placeHolderUpright(offsetX = 0, offsetZ = 0) {
    const deskTop = this.cfg.desk.top;
    this.tiltRad = 0;
    this.slideDist = 0;
    this.uprightOff = { x: offsetX, z: offsetZ };
    this.holder.position.set(this.basePos.x + offsetX, deskTop, this.basePos.z + offsetZ);
    this.holder.quaternion.identity();
    this.holder.updateMatrixWorld(true);
    this._syncShadow();
  }

  _syncShadow() {
    if (!this.shadow) return;
    // a tipped cup lies on its side: the shadow follows its footprint, centred under the body
    const c = this.fallenBodyGraspWorld(new V3());
    const k = Math.min(1, Math.abs(this.tiltRad) / (Math.PI / 2));
    this.shadow.position.set(mix(this.holder.position.x, c.x, k) + 0.006, this.cfg.desk.top + 0.0008, mix(this.holder.position.z, c.z, k) + 0.005);
  }

  // Host signal: the hero pen has left the desk over the front edge (once per spill, until resetUpright).
  _announceHeroOffscreen(worldX, worldZ) {
    if (this._offscreenFired) return;
    this._offscreenFired = true;
    this.rig?.emit?.('hero_pen_offscreen', { worldX, worldZ });
  }

  // Persistent hide (lights out / Ib blackout). Clips that touch the cup do not undo it.
  setHidden(on) {
    this.hidden = !!on;
    this.root.visible = !this.hidden;
  }

  // Host-side bookkeeping for the hero pen being off the desk (e.g. dragged across the page).
  // Silent: this is the host saying where the pen is, not the pen falling, so no hero_pen_offscreen.
  setHeroOffscreen(off) {
    const hero = this.pens.find((p) => p.isHero);
    if (!hero) return;
    if (off) {
      this.heroOffscreen = true;
      this._offscreenFired = true;
      hero.inHolder = false; hero.offscreen = true; hero.mesh.visible = false;
    } else {
      this.heroOffscreen = false;
      hero.offscreen = false;
      if (this.state === 'upright') this.placePenInSlot(hero.index, 0);
      else hero.mesh.visible = true;
    }
  }

  slotInsideTransform(index, liftOffset = 0, outPos = new V3(), outQuat = new Q()) {
    const p = this.pens[index];
    const spec = p.spec;
    const localPos = new V3(spec.slotX, PEN_L * 0.5 + 0.006 + liftOffset, spec.slotZ);
    const localQuat = new Q().setFromEuler(new THREE.Euler(spec.leanZ, spec.yaw, spec.leanX));
    outPos.copy(localPos).applyQuaternion(this.holder.quaternion).add(this.holder.position);
    outQuat.copy(this.holder.quaternion).multiply(localQuat);
    return { pos: outPos, quat: outQuat };
  }

  placePenInSlot(index, liftOffset = 0) {
    const p = this.pens[index];
    if (!p) return;
    const { pos, quat } = this.slotInsideTransform(index, liftOffset);
    p.mesh.visible = true;
    p.mesh.position.copy(pos);
    p.mesh.quaternion.copy(quat);
    p.mesh.updateMatrixWorld(true);
    p.inHolder = true;
    p.offscreen = false;
    p.restPose = { x: pos.x, y: pos.y, z: pos.z, yaw: p.spec.yaw };
  }

  // Natural upper-third barrel pinch at an angled tilt (`dirDown` points from upper cap toward lower writing tip,
  // e.g. ~46° diagonal tilt toward cup opening; `gripUpOffset = +0.020m` above pen center toward cap).
  setPenHeldByHand(index, pinchWorld, dirDown, gripUpOffset = 0.020) {
    const p = this.pens[index];
    if (!p) return null;
    const downDir = dirDown.clone().normalize();
    const upAxis = downDir.clone().negate();
    const penQuat = new Q().setFromUnitVectors(UP, upAxis);
    const centerWorld = pinchWorld.clone().addScaledVector(downDir, gripUpOffset);
    p.mesh.visible = true;
    p.mesh.position.copy(centerWorld);
    p.mesh.quaternion.copy(penQuat);
    p.mesh.updateMatrixWorld(true);
    p.inHolder = false;
    p.offscreen = false;
    return { centerWorld, penQuat };
  }

  penLowerTipWorld(index, out = new V3()) {
    const p = this.pens[index];
    if (!p) return out.set(0, 0, 0);
    p.mesh.updateMatrixWorld(true);
    return out.set(0, -PEN_L * 0.5, 0).applyMatrix4(p.mesh.matrixWorld);
  }

  penUpperCapWorld(index, out = new V3()) {
    const p = this.pens[index];
    if (!p) return out.set(0, 0, 0);
    p.mesh.updateMatrixWorld(true);
    return out.set(0, PEN_L * 0.5, 0).applyMatrix4(p.mesh.matrixWorld);
  }

  resetUpright(offsetX = 0, offsetZ = 0) {
    this.root.visible = !this.hidden;
    this.state = 'upright';
    this.heroOffscreen = false;
    this._offscreenFired = false;
    this.heroCaughtInHand = false;
    if (this.deskShake) this.deskShake.peakDz = 0;
    this.basePos = { x: HOLDER_POS.x, z: HOLDER_POS.z };
    this.placeHolderUpright(offsetX, offsetZ);
    for (let i = 0; i < this.pens.length; i++) {
      this.placePenInSlot(i, 0);
    }
  }

  // Deterministic scattered resting coordinates for all 5 pens (non-overlapping, exact world coords on current desk/notebook)
  computeScatteredTarget(index, { spillHeroOffscreen = false } = {}) {
    const p = this.pens[index];
    const spec = p.spec;
    const frontEdge = this.cfg.desk.front;
    if (spec.isHero && spillHeroOffscreen) {
      const x = HOLDER_POS.x + spec.offscreenDx;
      const z = frontEdge + 0.025; // > 0.75 in desk_stream (0.775), > 0.66 in study_room (0.685)
      const y = this.cfg.desk.top - 0.035;
      return { x, y, z, yaw: 0.06, offscreen: true };
    }
    const x = HOLDER_POS.x + spec.scatterDx;
    const z = clamp(HOLDER_POS.z + spec.scatterDz, (this.cfg.desk.front - this.cfg.desk.depth) + 0.05, frontEdge - 0.045);
    const y = deskSurfaceY(this.cfg, x, z) + PEN_R;
    return { x, y, z, yaw: spec.yaw, offscreen: false };
  }

  flatQuatForYaw(yaw, rollSpin = 0) {
    const axisDir = new V3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
    const flatQ = new Q().setFromUnitVectors(UP, axisDir);
    if (Math.abs(rollSpin) > 1e-4) {
      const spinQ = new Q().setFromAxisAngle(axisDir, rollSpin);
      return spinQ.multiply(flatQ);
    }
    return flatQ;
  }

  // Continuously drives a tip-and-spill trajectory (supports optional `baseOffsetX/Z` when sliding cup while uprighting)
  updateSpillAnimation({
    tiltRad = 0,
    slideDist = 0,
    elapsedAfterSpill = -1,
    spillHeroOffscreen = false,
    stopAtProgress = null,
    baseOffsetX = 0,
    baseOffsetZ = 0,
  } = {}) {
    this.root.visible = !this.hidden;
    this.tiltRad = tiltRad;
    this.slideDist = slideDist;
    const hPos = new V3();
    const hQuat = new Q();
    const activeBase = { x: this.basePos.x + baseOffsetX, z: this.basePos.z + baseOffsetZ };
    computeHolderTransform(this.cfg, activeBase, tiltRad, slideDist, hPos, hQuat, TIP_DIR);
    this.holder.position.copy(hPos);
    this.holder.quaternion.copy(hQuat);
    this.holder.updateMatrixWorld(true);
    this._syncShadow();

    const mouthWorld = new V3(0, HOLDER_H, 0).applyQuaternion(hQuat).add(hPos);

    for (const p of this.pens) {
      const { pos: insidePos, quat: insideQuat } = this.slotInsideTransform(p.index, 0);
      const tPen = elapsedAfterSpill - p.spec.delay;
      if (tPen <= 0) {
        p.mesh.visible = true;
        p.mesh.position.copy(insidePos);
        p.mesh.quaternion.copy(insideQuat);
        p.mesh.updateMatrixWorld(true);
        p.inHolder = true;
        p.offscreen = false;
        continue;
      }

      p.inHolder = false;
      const target = this.computeScatteredTarget(p.index, { spillHeroOffscreen });
      const dropDur = 0.24;
      const rollDur = p.isHero && spillHeroOffscreen ? 0.92 : 0.76;

      const landX = mix(mouthWorld.x, target.x, 0.28);
      const landZ = mix(mouthWorld.z, target.z, 0.28);
      const landPos = new V3(landX, deskSurfaceY(this.cfg, landX, landZ) + PEN_R, landZ);
      const flatQ = this.flatQuatForYaw(target.yaw, 0);

      if (tPen < dropDur) {
        const u = clamp(tPen / dropDur, 0, 1);
        const pos = insidePos.clone().lerp(landPos, ease.out2(u));
        const floorY = deskSurfaceY(this.cfg, pos.x, pos.z) + PEN_R;
        pos.y = Math.max(floorY, pos.y + Math.sin(Math.PI * u) * 0.012);
        p.mesh.visible = true;
        p.mesh.position.copy(pos);
        p.mesh.quaternion.copy(insideQuat).slerp(flatQ, ease.io(u));
      } else {
        let ru = clamp((tPen - dropDur) / rollDur, 0, 1);
        if (stopAtProgress != null) ru = Math.min(ru, stopAtProgress);
        const eased = p.isHero && spillHeroOffscreen ? ease.in2(ru) * 0.35 + ease.lin(ru) * 0.65 : ease.out(ru);
        const curX = mix(landPos.x, target.x, eased);
        const curZ = mix(landPos.z, target.z, eased);
        const rolledDist = Math.hypot(curX - landPos.x, curZ - landPos.z);
        let curY = deskSurfaceY(this.cfg, curX, Math.min(curZ, this.cfg.desk.front)) + PEN_R;

        if (target.offscreen && curZ > this.cfg.desk.front - 0.005) {
          const overU = clamp((curZ - (this.cfg.desk.front - 0.005)) / 0.030, 0, 1);
          curY -= 0.055 * overU * overU;
          p.offscreen = overU >= 0.85;
          p.mesh.visible = !p.offscreen;
          this.heroOffscreen = p.offscreen;
          if (p.offscreen) this._announceHeroOffscreen(curX, curZ);
        } else {
          p.offscreen = false;
          p.mesh.visible = true;
        }

        p.mesh.position.set(curX, curY, curZ);
        p.mesh.quaternion.copy(this.flatQuatForYaw(target.yaw, -rolledDist / PEN_R));
        p.restPose = { x: curX, y: curY, z: curZ, yaw: target.yaw };
      }
      p.mesh.updateMatrixWorld(true);
    }

    if (elapsedAfterSpill > 0.05) {
      this.state = 'tipped_scattered';
    }
  }

  knockOver(opts = {}) {
    return this.commitTippedScattered(opts);
  }

  commitTippedScattered({ spillHeroOffscreen = false, stopAtProgress = null } = {}) {
    this.basePos = { x: HOLDER_POS.x, z: HOLDER_POS.z };
    const restTilt = this.restTiltAngle();
    this.updateSpillAnimation({
      tiltRad: restTilt,
      slideDist: 0.014,
      elapsedAfterSpill: 2.0,
      spillHeroOffscreen,
      stopAtProgress,
    });
    this.state = 'tipped_scattered';
    this.heroOffscreen = Boolean(spillHeroOffscreen && stopAtProgress == null);
    if (this.heroOffscreen) {
      const hero = this.pens.find((p) => p.isHero);
      this._announceHeroOffscreen(hero?.mesh.position.x ?? HOLDER_POS.x, this.cfg.desk.front + 0.025);
    }
  }

  fallenBodyGraspWorld(out = new V3()) {
    this.holder.updateMatrixWorld(true);
    return out.set(0, HOLDER_H * 0.52, 0).applyQuaternion(this.holder.quaternion).add(this.holder.position);
  }

  triggerDeskBump(intensity = 1.0) {
    this.deskShake.active = true;
    this.deskShake.elapsed = 0;
    this.deskShake.intensity = clamp(Number(intensity) || 1.0, 0.1, 2.5);
    return this.deskShake;
  }

  updateDeskShake(dt) {
    const ds = this.deskShake;
    if (!ds.active) return ds;
    ds.elapsed += dt;
    const t = ds.elapsed;
    const deskTop = this.cfg.desk.top;
    const pivotZ = this.cfg.desk.front - this.cfg.desk.depth * 0.5;
    if (t > 0.92) {
      ds.active = false;
      ds.dz = 0;
      ds.pitch = 0;
      this.root.position.set(0, 0, 0);
      this.root.rotation.set(0, 0, 0);
    } else {
      // Crisp 18mm peak damped impact jolt ("咚!") synced 1-to-1 with `room.js` `deskShakeGroup`
      const wave = Math.exp(-7.2 * t) * Math.sin(t * 84.0) * ds.intensity;
      const dz = 0.0205 * wave;
      const pitch = 0.011 * wave;
      ds.dz = dz;
      ds.pitch = pitch;
      ds.peakDz = Math.max(ds.peakDz, Math.abs(dz));
      const c = Math.cos(pitch);
      const s = Math.sin(pitch);
      this.root.rotation.set(pitch, 0, 0);
      this.root.position.set(
        0,
        deskTop - (deskTop * c - pivotZ * s),
        dz + pivotZ - (deskTop * s + pivotZ * c),
      );
    }
    this.root.updateMatrixWorld(true);
    return ds;
  }

  resetDeskShake({ clearPeak = false } = {}) {
    this.deskShake.active = false;
    this.deskShake.elapsed = 0;
    this.deskShake.dz = 0;
    this.deskShake.pitch = 0;
    if (clearPeak) this.deskShake.peakDz = 0;
    this.root.position.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.root.updateMatrixWorld(true);
  }

  snapshot() {
    const tmpTip = new V3();
    const tmpCap = new V3();
    return {
      state: this.state,
      deskShakePeakDz: Number((this.deskShake?.peakDz || 0).toFixed(5)),
      heroOffscreen: this.heroOffscreen,
      heroCaughtInHand: this.heroCaughtInHand,
      holderPos: this.holder.position.toArray().map((v) => Number(v.toFixed(4))),
      tiltDeg: Number(((this.tiltRad * 180) / Math.PI).toFixed(1)),
      pens: this.pens.map((p) => {
        this.penLowerTipWorld(p.index, tmpTip);
        this.penUpperCapWorld(p.index, tmpCap);
        return {
          index: p.index,
          id: p.id,
          inHolder: p.inHolder,
          offscreen: p.offscreen,
          visible: p.mesh.visible,
          restPose: {
            x: Number(p.restPose.x.toFixed(4)),
            y: Number(p.restPose.y.toFixed(4)),
            z: Number(p.restPose.z.toFixed(4)),
            yaw: Number(p.restPose.yaw.toFixed(3)),
          },
          worldPos: p.mesh.position.toArray().map((v) => Number(v.toFixed(4))),
          lowerTipPos: tmpTip.toArray().map((v) => Number(v.toFixed(4))),
          upperCapPos: tmpCap.toArray().map((v) => Number(v.toFixed(4))),
        };
      }),
    };
  }
}

export function ensurePenHolderProp(rig, cfg) {
  const activeCfg = cfg || rig.cfg;
  if (rig[SHARED_PROP_KEY]) {
    rig[SHARED_PROP_KEY].root.visible = !rig[SHARED_PROP_KEY].hidden;
    rig[SHARED_PROP_KEY].syncCfg(activeCfg);
    return rig[SHARED_PROP_KEY];
  }
  if (rig._teasePenHolderProp?.root) {
    rig._teasePenHolderProp.root.visible = false;
  }
  const prop = new PenHolderProp(rig, activeCfg);
  rig[SHARED_PROP_KEY] = prop;
  return prop;
}
