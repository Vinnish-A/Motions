// Playfully/teasingly nudges and knocks over a pen holder on the desk with a fluid left-hand wrist flick,
// maintaining eye contact with the camera while 5 pens spill and roll out cleanly across the notebook.
import * as THREE from 'three';
import { ease, toon } from '../stage/rig.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const UP = new V3(0, 1, 0);

// Desk placement: clear of notebook (x <= 0.26) and phone (z <= 0.43), comfortably within bent-elbow reach.
const HOLDER_POS = { x: 0.30, z: 0.49 };
const HOLDER_R = 0.036;
const HOLDER_H = 0.105;
const PEN_L = 0.138;
const PEN_R = 0.0046;

// Tip inward toward the center-left of the notebook so fallen holder and all 5 pens stay in frame
// and well clear of the right hand (x <= -0.08).
const TIP_DIR = new V3(-0.92, 0, -0.39).normalize();
const TIP_AXIS = new V3().crossVectors(UP, TIP_DIR).normalize();

// Five distinct pens with non-overlapping fanned landing & rolling tracks across the notebook.
const PEN_SPECS = [
  { color: 0x29487d, slotX: -0.011, slotZ: -0.007, leanX: -0.13, leanZ: 0.07, delay: 0.00, fan: -0.40, dist: 0.16, yaw: 0.10 },
  { color: 0xb84646, slotX: 0.010, slotZ: -0.009, leanX: 0.12, leanZ: -0.10, delay: 0.05, fan: -0.12, dist: 0.20, yaw: -0.08 },
  { color: 0xd49b38, slotX: 0.000, slotZ: 0.011, leanX: -0.05, leanZ: 0.14, delay: 0.09, fan: 0.16, dist: 0.14, yaw: 0.14 },
  { color: 0x3b7a6c, slotX: -0.012, slotZ: 0.008, leanX: -0.15, leanZ: -0.06, delay: 0.13, fan: -0.28, dist: 0.08, yaw: -0.10 },
  { color: 0xe2dfd7, slotX: 0.012, slotZ: 0.009, leanX: 0.14, leanZ: 0.09, delay: 0.17, fan: 0.42, dist: 0.09, yaw: 0.06 },
];

const PROP_KEY = '_teasePenHolderProp';

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

function mix(a, b, k) {
  return a + (b - a) * k;
}

function surfaceY(cfg, x, z) {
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

function buildPenMesh(color) {
  const pen = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(PEN_R, PEN_R, PEN_L * 0.76, 10), toon(color));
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

  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.0018, PEN_L * 0.28, 0.0026), toon(0xe6e4de));
  clip.position.set(0, PEN_L * 0.28, PEN_R + 0.001);
  pen.add(clip);

  addOutline(pen, body, 0.0008);
  return pen;
}

function ensureProp(rig, cfg) {
  if (rig[PROP_KEY]) {
    rig[PROP_KEY].root.visible = true;
    return rig[PROP_KEY];
  }

  const root = new THREE.Group();
  root.name = 'tease_pen_holder_props';

  const holder = new THREE.Group();
  holder.name = 'pen_holder';
  const outerMat = toon(0x4f6d75);
  const innerMat = toon(0x2c3f45, { side: THREE.BackSide });
  const rimMat = toon(0xd8cfc0);

  const wall = new THREE.Mesh(new THREE.CylinderGeometry(HOLDER_R, HOLDER_R * 0.94, HOLDER_H, 24, 1, true), outerMat);
  wall.position.y = HOLDER_H * 0.5;
  holder.add(wall);

  const inner = new THREE.Mesh(new THREE.CylinderGeometry(HOLDER_R * 0.89, HOLDER_R * 0.84, HOLDER_H * 0.95, 24, 1, true), innerMat);
  inner.position.y = HOLDER_H * 0.5 + 0.002;
  holder.add(inner);

  const bottom = new THREE.Mesh(new THREE.CircleGeometry(HOLDER_R * 0.94, 24), toon(0x3a5258));
  bottom.rotation.x = Math.PI / 2;
  bottom.position.y = 0.001;
  holder.add(bottom);

  const innerFloor = new THREE.Mesh(new THREE.CircleGeometry(HOLDER_R * 0.84, 24), toon(0x25353a));
  innerFloor.rotation.x = -Math.PI / 2;
  innerFloor.position.y = 0.004;
  holder.add(innerFloor);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(HOLDER_R * 0.95, 0.0024, 8, 24), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = HOLDER_H;
  holder.add(rim);

  addOutline(holder, wall, 0.0011);
  root.add(holder);

  const pens = PEN_SPECS.map((spec) => {
    const mesh = buildPenMesh(spec.color);
    root.add(mesh);
    return { spec, mesh };
  });

  rig.scene.add(root);
  const prop = { root, holder, pens, cfg };
  rig[PROP_KEY] = prop;
  return prop;
}

function holderKinematics(t, restTilt) {
  let tilt = 0;
  let slide = 0;
  if (t >= 0.95 && t < 1.80) {
    if (t < 1.32) {
      tilt = 0.32 * ease.io((t - 0.95) / 0.37);
    } else if (t < 1.44) {
      tilt = 0.32;
    } else {
      tilt = mix(0.32, 0.06, ease.io((t - 1.44) / 0.36));
    }
  } else if (t >= 1.80) {
    const u = clamp((t - 1.80) / 0.44, 0, 1);
    tilt = mix(0.06, restTilt, ease.in2(u));
    if (t > 2.24) {
      const bt = t - 2.24;
      const bounce = Math.abs(Math.sin(bt * 16)) * Math.exp(-bt * 7.5) * 0.06;
      tilt = restTilt - bounce;
      slide = 0.012 * ease.out(clamp(bt / 0.45, 0, 1));
    }
  }
  return { tilt, slide };
}

function holderTransform(cfg, tiltRad, slideDist, outPos, outQuat) {
  const deskTop = cfg.desk.top;
  const pivot = new V3(HOLDER_POS.x + TIP_DIR.x * HOLDER_R, deskTop, HOLDER_POS.z + TIP_DIR.z * HOLDER_R);
  outQuat.setFromAxisAngle(TIP_AXIS, tiltRad);
  const relBase = new V3(-TIP_DIR.x * HOLDER_R, 0, -TIP_DIR.z * HOLDER_R).applyQuaternion(outQuat);
  outPos.copy(pivot).add(relBase).addScaledVector(TIP_DIR, slideDist);
  // Ensure the lowest rim point never clips into the desk or notebook edge.
  const mouth = new V3(0, HOLDER_H, 0).applyQuaternion(outQuat).add(outPos);
  const mouthFloor = surfaceY(cfg, mouth.x, mouth.z) + HOLDER_R * Math.sin(tiltRad);
  if (mouth.y < mouthFloor) {
    outPos.y += mouthFloor - mouth.y;
  }
  if (outPos.y < deskTop) outPos.y = deskTop;
}

function updateProps(prop, t) {
  const cfg = prop.cfg;
  // Slightly less than 90 deg when resting on the notebook edge so the mouth sits cleanly on top of the pages.
  const nbStep = Math.max(0, (cfg.notebook?.top ?? cfg.desk.top) - cfg.desk.top);
  const restTilt = Math.PI * 0.5 - Math.atan2(nbStep, HOLDER_H);
  const { tilt, slide } = holderKinematics(t, restTilt);

  const hPos = new V3();
  const hQuat = new Q();
  holderTransform(cfg, tilt, slide, hPos, hQuat);
  prop.holder.position.copy(hPos);
  prop.holder.quaternion.copy(hQuat);

  // Outer pushing contact point on the rim with slight outward offset so fingerpad touches without clipping.
  const rimLocal = new V3(-TIP_DIR.x * (HOLDER_R + 0.008), HOLDER_H - 0.012, -TIP_DIR.z * (HOLDER_R + 0.008));
  const rimContact = rimLocal.applyQuaternion(hQuat).add(hPos);
  const mouthWorld = new V3(0, HOLDER_H, 0).applyQuaternion(hQuat).add(hPos);

  const spillBase = 2.02;
  const sideAxis = new V3(-TIP_DIR.z, 0, TIP_DIR.x).normalize();

  for (const { spec, mesh } of prop.pens) {
    const localPos = new V3(spec.slotX, PEN_L * 0.5 + 0.006, spec.slotZ);
    const localQuat = new Q().setFromEuler(new THREE.Euler(spec.leanZ, spec.yaw, spec.leanX));

    const insidePos = localPos.clone().applyQuaternion(hQuat).add(hPos);
    const insideQuat = hQuat.clone().multiply(localQuat);

    const tStart = spillBase + spec.delay;
    if (t < tStart) {
      mesh.position.copy(insidePos);
      mesh.quaternion.copy(insideQuat);
      continue;
    }

    const dropDur = 0.30;
    const rollDur = 0.95 + spec.dist * 1.4;
    const elapsed = t - tStart;

    const travelDir = TIP_DIR.clone().addScaledVector(sideAxis, spec.fan).normalize();
    const penAxisDir = new V3(-travelDir.z, 0, travelDir.x).normalize();
    penAxisDir.applyAxisAngle(UP, spec.yaw).normalize();

    const landPos = mouthWorld.clone()
      .addScaledVector(travelDir, 0.045 + Math.abs(spec.fan) * 0.028)
      .addScaledVector(sideAxis, spec.slotX * 1.6);
    landPos.y = surfaceY(cfg, landPos.x, landPos.z) + PEN_R;

    const flatQuat = new Q().setFromUnitVectors(UP, penAxisDir);

    if (elapsed < dropDur) {
      const u = elapsed / dropDur;
      const pos = insidePos.clone().lerp(landPos, ease.out2(u));
      const floorY = surfaceY(cfg, pos.x, pos.z) + PEN_R;
      pos.y = Math.max(floorY, pos.y + Math.sin(Math.PI * u) * 0.014);
      mesh.position.copy(pos);
      mesh.quaternion.copy(insideQuat).slerp(flatQuat, ease.io(u));
    } else {
      const rt = elapsed - dropDur;
      const ru = clamp(rt / rollDur, 0, 1);
      const rolled = spec.dist * ease.out(ru);
      const pos = landPos.clone().addScaledVector(travelDir, rolled);
      const hop = rt < 0.24 ? Math.abs(Math.sin(rt * 22)) * Math.exp(-rt * 11) * 0.006 : 0;
      pos.y = surfaceY(cfg, pos.x, pos.z) + PEN_R + hop;

      const spinAngle = -rolled / PEN_R;
      const spinQuat = new Q().setFromAxisAngle(penAxisDir, spinAngle);

      mesh.position.copy(pos);
      mesh.quaternion.copy(spinQuat).multiply(flatQuat);
    }
  }

  return { rimContact };
}

export default {
  name: 'tease_tip_pen_holder',
  zh: '挑逗式地用手指推倒面前的笔筒，笔从里面滚落出来',
  group: 'chat',
  layer: 'body',
  hands: 'L',
  pen: 'any',
  dur: () => 4.6,
  run(c) {
    const P = c.P;
    const L = P.L;
    const t = c.t;
    const d = c.dur;
    const deskTop = c.cfg.desk.top;

    c.perf.writeActive = false;
    c.perf.writePause = true;

    const prop = ensureProp(c.rig, c.cfg);
    const { rimContact } = updateProps(prop, t);

    const fromL = c.saved('fromL', () => L.pos.clone());
    const fromD1 = c.saved('fromD1', () => L.d1.clone());
    const fromD2 = c.saved('fromD2', () => L.d2.clone());
    // Resting return point kept well back on the desk so fingers stay clear of the fallen holder and pens.
    const restL = new V3(0.24, deskTop + 0.025, 0.29);

    const nbStep = Math.max(0, (c.cfg.notebook?.top ?? deskTop) - deskTop);
    const restTilt = Math.PI * 0.5 - Math.atan2(nbStep, HOLDER_H);
    const pushEnd = c.saved('pushEnd', () => {
      const p = new V3();
      const q = new Q();
      const { tilt, slide } = holderKinematics(2.06, restTilt);
      holderTransform(c.cfg, tilt, slide, p, q);
      return new V3(-TIP_DIR.x * (HOLDER_R + 0.008), HOLDER_H - 0.012, -TIP_DIR.z * (HOLDER_R + 0.008))
        .applyQuaternion(q)
        .add(p);
    });
    // High-clearance approach waypoint: arcs behind/outside the pen tips (y=1.18, x=0.39) so fingers never clip pens.
    const approachArc = new V3(0.39, deskTop + 0.185, 0.43);
    // Graceful follow-through flick point after releasing the rim.
    const flickFollow = pushEnd.clone().add(new V3(-0.02, 0.055, -0.02));
    const handLift = pushEnd.clone().add(new V3(0.03, 0.095, -0.08));

    // Dynamic wrist direction & palm roll vectors for organic, non-stiff wrist movement:
    //  - d1Approach: soft trailing wrist while lifting over
    //  - d1Touch: relaxed finger angle on the rim
    //  - d1Windup: subtle cock-back anticipation before the flick
    //  - d1Flick: snappy follow-through wrist flexion & pronation
    //  - d1Flourish: breezy upward-trailing wrist ("oops~") before relaxing back
    const d1Approach = new V3(-0.35, -0.58, 0.73).normalize();
    const d2Approach = new V3(-0.35, -0.88, -0.32).normalize();

    const d1Touch = new V3(-0.62, -0.26, 0.74).normalize();
    const d2Touch = new V3(-0.34, -0.92, -0.18).normalize();

    const d1Windup = new V3(-0.48, -0.10, 0.87).normalize();
    const d2Windup = new V3(-0.18, -0.96, -0.22).normalize();

    const d1Flick = new V3(-0.82, -0.38, 0.43).normalize();
    const d2Flick = new V3(-0.52, -0.84, -0.15).normalize();

    const d1Flourish = new V3(-0.25, 0.36, 0.90).normalize();
    const d2Flourish = new V3(-0.12, -0.76, 0.64).normalize();

    const targetD1 = fromD1.clone();
    const targetD2 = fromD2.clone();
    const handTarget = fromL.clone();
    let handWeight = 0;
    let grip = 'relaxed';
    let eff = 'wrist';
    let handHl = 0.12;

    if (t < 0.95) {
      // Two-stage curved approach: lift clear of the pen tips -> settle fingertip onto outer rim.
      const k = c.w(0.06, 0.95, ease.io);
      if (k < 0.52) {
        const u = ease.io(k / 0.52);
        handTarget.lerpVectors(fromL, approachArc, u);
        targetD1.lerpVectors(fromD1, d1Approach, u).normalize();
        targetD2.lerpVectors(fromD2, d2Approach, u).normalize();
        grip = 'relaxed';
        eff = 'wrist';
      } else {
        const u = ease.reach((k - 0.52) / 0.48);
        handTarget.lerpVectors(approachArc, rimContact, u);
        targetD1.lerpVectors(d1Approach, d1Touch, u).normalize();
        targetD2.lerpVectors(d2Approach, d2Touch, u).normalize();
        grip = u > 0.35 ? 'point' : 'relaxed';
        eff = u > 0.45 ? 'tip' : 'wrist';
      }
      handWeight = k;
      handHl = 0.11;
    } else if (t < 1.80) {
      // Teasing rock with subtle wrist roll, then soft wrist cock-back windup before the flick.
      handTarget.copy(rimContact);
      handWeight = 1;
      grip = 'point';
      eff = 'tip';
      handHl = 0.085;
      if (t < 1.44) {
        const rockW = ease.sine(clamp((t - 0.95) / 0.37, 0, 1));
        targetD1.lerpVectors(d1Touch, d1Flick, rockW * 0.38).normalize();
        targetD2.lerpVectors(d2Touch, d2Flick, rockW * 0.42).normalize();
      } else {
        const wu = ease.io(clamp((t - 1.44) / 0.36, 0, 1));
        targetD1.lerpVectors(d1Touch, d1Windup, wu).normalize();
        targetD2.lerpVectors(d2Touch, d2Windup, wu).normalize();
        // Pull fingertip 1 cm back slightly during cock-back windup for snappy anticipation.
        handTarget.addScaledVector(TIP_DIR, -0.008 * Math.sin(Math.PI * wu));
      }
    } else if (t < 2.06) {
      // Fluid wrist flick through the rim.
      const fu = ease.out(clamp((t - 1.80) / 0.26, 0, 1));
      handTarget.copy(rimContact);
      targetD1.lerpVectors(d1Windup, d1Flick, fu).normalize();
      targetD2.lerpVectors(d2Windup, d2Flick, fu).normalize();
      handWeight = 1;
      grip = 'point';
      eff = 'tip';
      handHl = 0.075;
    } else if (t < 2.68) {
      // Breezy follow-through: wrist lifts with soft flourish, fingers uncurl naturally.
      const u = ease.io(clamp((t - 2.06) / 0.62, 0, 1));
      if (u < 0.45) {
        const u1 = u / 0.45;
        handTarget.lerpVectors(pushEnd, flickFollow, ease.out(u1));
        targetD1.lerpVectors(d1Flick, d1Flourish, u1).normalize();
        targetD2.lerpVectors(d2Flick, d2Flourish, u1).normalize();
        grip = u1 > 0.35 ? 'wave' : 'point';
        eff = u1 > 0.35 ? 'wrist' : 'tip';
      } else {
        const u2 = (u - 0.45) / 0.55;
        handTarget.lerpVectors(flickFollow, handLift, ease.io(u2));
        targetD1.lerpVectors(d1Flourish, d1Approach, u2).normalize();
        targetD2.lerpVectors(d2Flourish, d2Approach, u2).normalize();
        grip = 'relaxed';
        eff = 'wrist';
      }
      handWeight = 1 - u * 0.2;
      handHl = 0.12;
    } else {
      // Soft return to clear desk rest position.
      const u = ease.io(clamp((t - 2.68) / 1.20, 0, 1));
      handTarget.lerpVectors(handLift, restL, u);
      handTarget.y += Math.sin(Math.PI * u) * 0.025;
      targetD1.lerpVectors(d1Approach, fromD1, u).normalize();
      targetD2.lerpVectors(d2Approach, fromD2, u).normalize();
      handWeight = (1 - u) * 0.8;
      grip = 'relaxed';
      eff = 'wrist';
      handHl = 0.14;
    }

    L.pos.copy(handTarget);
    if (handWeight > 0.05) {
      L.eff = eff;
      L.a1 = 'f';
      L.d1.copy(targetD1);
      L.a2 = 'p';
      L.d2.copy(targetD2);
      // Lower, natural elbow pole so the arm stays bent and relaxed instead of locked straight.
      L.pole.lerp(new V3(0.68, -0.62, -0.38), handWeight);
      L.grip = grip;
      L.hl = handHl;
    }

    // Body lean: leans slightly forward and toward the left side so the left elbow bends naturally.
    const reachLean = c.env4(0.06, 0.85, 2.20, 3.25, ease.io, ease.io);
    const pushKick = c.env4(1.78, 1.98, 2.08, 2.48, ease.out, ease.io);
    const smugBack = c.env4(2.85, 3.35, 3.95, d, ease.io, ease.io);
    P.lean.x += 0.13 * reachLean + 0.03 * pushKick - 0.04 * smugBack;
    P.lean.y -= 0.08 * reachLean;
    P.lean.z -= 0.08 * reachLean;
    P.shL.y += 0.14 * reachLean;

    // Playful little shrug after knocking it over.
    const shrug = c.env4(3.15, 3.45, 3.72, 4.15, ease.out, ease.io);
    P.shL.x += 0.09 * shrug;
    P.shR.x += 0.08 * shrug;

    // Gaze & teasing head choreography:
    // Lock eyes on camera while teasingly rocking and flicking it over,
    // glance briefly down at the rolling pens on the notebook, then look right back at camera with a smirk.
    const cam = c.look('camera');
    const rollSpot = new V3(0.10, deskTop + 0.02, 0.42);
    const lookDown = c.env4(2.32, 2.58, 2.92, 3.25, ease.io, ease.io);
    const gazeEnv = c.env4(0.10, 0.55, 4.05, d, ease.io, ease.io);
    const gazeTarget = cam.clone().lerp(rollSpot, lookDown * 0.85);
    P.gaze.lerp(gazeTarget, gazeEnv);
    P.headFollow = mix(P.headFollow, 0.78 - 0.14 * lookDown, gazeEnv);

    // Sly head tilt and mischievous expression.
    const tease = c.env4(0.25, 0.85, 3.95, d, ease.io, ease.io);
    P.head.z += 0.13 * tease + 0.05 * pushKick - 0.06 * lookDown;
    P.head.x -= 0.04 * tease - 0.05 * lookDown;
    P.expr.happy = Math.max(P.expr.happy, 0.30 * tease + 0.08 * pushKick + 0.06 * smugBack);
    P.expr.relaxed = Math.max(P.expr.relaxed, 0.14 * smugBack);
    P.lid = Math.max(P.lid, 0.17 * tease * (1 - lookDown * 0.5));

    c.emit(0.15, 'motionCue', { phase: 'tease_reach' });
    c.emit(1.00, 'motionCue', { phase: 'tease_rock' });
    c.emit(1.80, 'motionCue', { phase: 'knock_over' });
    c.emit(2.24, 'motionCue', { phase: 'holder_hit' });
    c.emit(2.30, 'motionCue', { phase: 'pens_roll' });
    c.emit(3.15, 'motionCue', { phase: 'smirk_watch' });
  },
  end(c) {
    const prop = c.rig[PROP_KEY];
    if (!prop) return;
    if (c.t < 1.80) {
      updateProps(prop, 0);
      prop.root.visible = false;
    } else {
      updateProps(prop, c.dur);
    }
  },
};