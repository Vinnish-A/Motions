import { Euler, Vector3 as V3 } from 'three';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const quintic = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const env4 = (t, a, b, c, d) => {
  if (t <= a || t >= d) return 0;
  if (t < b) return quintic((t - a) / (b - a));
  if (t > c) return 1 - quintic((t - c) / (d - c));
  return 1;
};

function evalCatmullRom2D(pts, u) {
  const n = pts.length - 1;
  const s = clamp(u, 0, 1) * n;
  const i = Math.min(n - 1, Math.floor(s));
  const f = s - i;
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[Math.min(n, i + 1)];
  const p3 = pts[Math.min(n, i + 2)];
  const f2 = f * f;
  const f3 = f2 * f;
  const x = 0.5 * (
    (2 * p1[0]) +
    (-p0[0] + p2[0]) * f +
    (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * f2 +
    (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * f3
  );
  const z = 0.5 * (
    (2 * p1[1]) +
    (-p0[1] + p2[1]) * f +
    (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * f2 +
    (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * f3
  );
  const dx = 0.5 * (
    (-p0[0] + p2[0]) +
    2 * (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * f +
    3 * (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * f2
  );
  const dz = 0.5 * (
    (-p0[1] + p2[1]) +
    2 * (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * f +
    3 * (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * f2
  );
  return { x, z, yaw: Math.atan2(dx, dz) };
}

function shortestAngle(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const WALK_WAYPOINTS = [
  [0.04, -0.14],
  [0.40, -0.52],
  [0.82, -0.82],
  [1.38, -0.78],
  [1.68, -0.42],
];

const WALK_STEPS = [
  { t0: 1.80, t1: 2.48, side: 'R' },
  { t0: 2.48, t1: 3.16, side: 'L' },
  { t0: 3.16, t1: 3.84, side: 'R' },
  { t0: 3.84, t1: 4.38, side: 'L' },
];

const LEG_BONE_NAMES = [
  'leftUpperLeg', 'rightUpperLeg',
  'leftLowerLeg', 'rightLowerLeg',
  'leftFoot', 'rightFoot',
];

export default {
  name: 'leave_frame',
  zh: '专注力测试期间放笔退椅，双掌撑桌沿站稳，眼先看右侧过道再转髋迈步走出右画框',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 4.80,

  init(c) {
    const p = c.inst.params;
    p._hadPen = Boolean(c.perf.penInHand);
    p._scenePos = c.rig.vrm.scene.position.clone();
    p._sceneRotY = c.rig.vrm.scene.rotation.y;
    p._hairAirK = c.rig.hairAirK;
    p._seatedDeskGuard = c.rig._seatedDeskGuard;
    p._legQuats = LEG_BONE_NAMES.map((name) => {
      const b = c.rig.nb(name);
      return [b, b ? b.quaternion.clone() : null];
    });
  },

  run(c) {
    const { P, rig, cfg, t } = c;
    const top = cfg.desk.top;
    const rear = cfg.desk.front - cfg.desk.depth; // 0.03m
    const braceZ = rear + 0.066; // 0.096m solid walnut desktop rear zone
    const hadPen = c.inst.params._hadPen;

    c.perf.writeActive = false;
    c.perf.writePause = true;

    // 1. Beat 1 (0.00 - 0.40s): Set pen cleanly onto notebook rest
    const putK = quintic(clamp(t / 0.40, 0, 1));
    if (!hadPen || t >= 0.32) {
      c.perf.penInHand = false;
      P.penHeld = 0;
    } else {
      P.penHeld = 1 - putK;
    }

    // 2. Beat 2 (0.36 - 0.98s): Push chair back (-0.36m) with subtle natural caster swivel (-0.06 rad)
    const pushK = quintic(clamp((t - 0.36) / 0.62, 0, 1));
    c.env.setChairOffset?.(-0.02 * pushK, 0, -0.36 * pushK, -0.06 * pushK);
    c.emit(0.40, 'chair', { kind: 'shift' });

    // 3. Beat 3 (0.88 - 1.74s): Weight-bearing forward lean onto palms, extend knees/hips to stand upright
    const pressW = env4(t, 0.48, 0.86, 1.60, 2.04);
    const standK = quintic(clamp((t - 0.90) / 0.84, 0, 1));
    const braceLean = env4(t, 0.64, 1.08, 1.44, 1.90);

    rig._seatedDeskGuard = standK < 0.42;
    rig.hairAirK = 0.08;

    // 4. Position-locked step progression uWalk in [0, 1] across the 4 physical footsteps
    const walkStart = WALK_STEPS[0].t0;
    const walkEnd = WALK_STEPS[WALK_STEPS.length - 1].t1;
    let uWalk = 0;
    let activeStep = null;
    let stepU = 0;

    if (t >= walkEnd) {
      uWalk = 1;
    } else if (t > walkStart) {
      for (let i = 0; i < WALK_STEPS.length; i++) {
        const st = WALK_STEPS[i];
        if (t >= st.t0 && t <= st.t1) {
          activeStep = st;
          stepU = clamp((t - st.t0) / (st.t1 - st.t0), 0, 1);
          const stepProg = i === 0
            ? (0.14 * stepU + 0.86 * smooth(stepU))
            : i === WALK_STEPS.length - 1
              ? (0.36 * stepU + 0.64 * smooth(stepU))
              : (0.44 * stepU + 0.56 * smooth(stepU));
          uWalk = (i + stepProg) / WALK_STEPS.length;
          break;
        }
      }
    }

    const preWalkX = WALK_WAYPOINTS[0][0] * standK;
    const preWalkZ = -0.090 * pushK * (1 - standK) + WALK_WAYPOINTS[0][1] * standK;
    const pathSample = evalCatmullRom2D(WALK_WAYPOINTS, uWalk);
    const walkBlend = smooth(clamp((t - (walkStart - 0.04)) / 0.16, 0, 1));

    const worldX = mix(preWalkX, pathSample.x, walkBlend);
    const worldZ = mix(preWalkZ, pathSample.z, walkBlend);

    const turnPelvisK = smooth(clamp((t - 1.62) / 0.88, 0, 1));
    const visibleProfileYaw = clamp(pathSample.yaw, 0, Math.PI * 0.55);
    const offscreenForwardK = smooth(clamp((t - 3.72) / 0.66, 0, 1));
    const targetYaw = visibleProfileYaw + shortestAngle(visibleProfileYaw, Math.PI * 0.18) * offscreenForwardK;
    const yaw = targetYaw * turnPelvisK;

    let gaitBobY = 0;
    let latShiftLocalX = 0;
    let pelvicRoll = 0;
    let torsoCounterYaw = 0;
    let armSwingR = 0;

    if (activeStep) {
      const sinStep = Math.sin(Math.PI * stepU);
      const envW = smooth(clamp((t - walkStart) / 0.20, 0, 1)) * (1 - smooth(clamp((t - (walkEnd - 0.26)) / 0.26, 0, 1)));
      gaitBobY = (0.014 * sinStep - 0.005 * (1 - sinStep)) * envW;
      const stanceIsLeft = activeStep.side === 'R';
      const stanceSign = stanceIsLeft ? 1 : -1;
      latShiftLocalX = stanceSign * 0.014 * sinStep * envW;
      pelvicRoll = -stanceSign * 0.020 * sinStep * envW;
      const swingSign = activeStep.side === 'R' ? 1 : -1;
      const signedPhase = swingSign * sinStep;
      armSwingR = -signedPhase * envW;
      torsoCounterYaw = -0.050 * signedPhase * envW;
    }

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    const standRiseY = 0.126 * standK + gaitBobY;

    rig.vrm.scene.position.set(
      c.inst.params._scenePos.x + worldX + latShiftLocalX * cosY,
      c.inst.params._scenePos.y,
      c.inst.params._scenePos.z + worldZ - latShiftLocalX * sinY,
    );
    rig.vrm.scene.rotation.y = c.inst.params._sceneRotY + yaw;

    const chestLeadYaw = -0.15 * env4(t, 1.38, 1.68, 1.92, 2.34) + torsoCounterYaw;
    P.hip.set(0, standRiseY, 0);
    P.lean.set(
      mix(0.15, 0.032, standK) + 0.26 * braceLean,
      chestLeadYaw,
      pelvicRoll,
    );
    P.hl.body = 0.066;
    P.hl.head = 0.082;
    P.hl.gazeHead = 0.115;

    // 5. Lower-body kinematics
    const lThigh = rig.nb('leftUpperLeg');
    const rThigh = rig.nb('rightUpperLeg');
    const lShin = rig.nb('leftLowerLeg');
    const rShin = rig.nb('rightLowerLeg');
    const lFoot = rig.nb('leftFoot');
    const rFoot = rig.nb('rightFoot');

    const seatFold = 1 - standK;
    let lThighRx = -1.46 * seatFold;
    let rThighRx = -1.46 * seatFold;
    let lShinRx = (1.52 - 0.16 * pushK) * seatFold;
    let rShinRx = (1.52 - 0.16 * pushK) * seatFold;
    let lFootRx = 0;
    let rFootRx = 0;
    let lThighRz = -0.042 * standK;
    const rThighRz = 0.042 * standK;

    if (activeStep) {
      const envLeg = smooth(clamp((t - walkStart) / 0.15, 0, 1)) * (1 - smooth(clamp((t - (walkEnd - 0.18)) / 0.18, 0, 1)));
      const swingHip = mix(0.20, -0.28, smooth(stepU)) * envLeg;
      const stanceHip = mix(-0.22, 0.22, smooth(stepU)) * envLeg;
      const swingKnee = 0.46 * Math.sin(Math.PI * stepU) * envLeg;
      const stanceKnee = 0.07 * Math.sin(Math.PI * stepU) * envLeg;
      const swingAnkle = -0.13 * Math.sin(Math.PI * Math.pow(stepU, 0.8)) * envLeg;
      const stanceAnkle = 0.15 * Math.sin(Math.PI * stepU) * envLeg;
      const diagAbd = (t >= 2.48 && t <= 3.16) ? 0.050 * Math.sin(Math.PI * stepU) : 0;

      if (activeStep.side === 'R') {
        rThighRx += swingHip;
        rShinRx += swingKnee;
        rFootRx += swingAnkle;
        lThighRx += stanceHip;
        lShinRx += stanceKnee;
        lFootRx += stanceAnkle;
      } else {
        lThighRx += swingHip;
        lShinRx += swingKnee;
        lFootRx += swingAnkle;
        lThighRz += diagAbd;
        rThighRx += stanceHip;
        rShinRx += stanceKnee;
        rFootRx += stanceAnkle;
      }
    }

    const tmpE = new Euler(0, 0, 0, 'YXZ');
    if (lThigh) lThigh.quaternion.setFromEuler(tmpE.set(lThighRx, -0.025, lThighRz, 'YXZ'));
    if (rThigh) rThigh.quaternion.setFromEuler(tmpE.set(rThighRx, 0.025, rThighRz, 'YXZ'));
    if (lShin) lShin.quaternion.setFromEuler(tmpE.set(lShinRx, 0, 0, 'YXZ'));
    if (rShin) rShin.quaternion.setFromEuler(tmpE.set(rShinRx, 0, 0, 'YXZ'));
    if (lFoot) lFoot.quaternion.setFromEuler(tmpE.set(lFootRx, 0, 0, 'YXZ'));
    if (rFoot) rFoot.quaternion.setFromEuler(tmpE.set(rFootRx, 0, 0, 'YXZ'));

    // 6. Gaze & Head Sequencing ("眼睛先选右侧通道，转髋绕开桌角")
    const lookDeskK = smooth(clamp((t - 0.36) / 0.38, 0, 1));
    const lookCorridorK = quintic(clamp((t - 1.22) / 0.54, 0, 1));
    const nbLook = new V3(cfg.notebook.x, top + 0.02, cfg.notebook.z - 0.04);
    const braceLook = new V3(0.04, top + 0.05, braceZ + 0.08);
    const forwardDirX = Math.sin(yaw);
    const forwardDirZ = Math.cos(yaw);
    const corridorLook = new V3(
      t < 2.20 ? 1.45 : worldX + forwardDirX * 1.10,
      1.31,
      t < 2.20 ? -0.48 : worldZ + forwardDirZ * 1.10,
    );

    const preGaze = new V3().lerpVectors(nbLook, braceLook, lookDeskK);
    P.gaze.lerpVectors(preGaze, corridorLook, lookCorridorK);
    P.headFollow = mix(0.62, 0.78, lookCorridorK);
    P.head.set(0.04 * (1 - standK), 0, 0);

    // 7. Arms & Hands (with velocity-lead compensation on left wrist during initial pivot so minHandLocalAbsX > 0.205m!)
    const shoulderWorldY = 1.281 + standRiseY;

    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      const h = P[side];

      const swingNorm = side === 'R' ? armSwingR : -armSwingR;
      const sideSwing = swingNorm * 0.066;
      const pivotLeadL = side === 'L' ? 0.026 * env4(t, 1.62, 1.98, 2.50, 2.95) : 0;
      const lx = s * (0.218 + 0.012 * Math.max(0, -swingNorm) + pivotLeadL);
      const ly = shoulderWorldY - 0.404 + 0.008 * Math.abs(swingNorm);
      const lz = 0.018 + sideSwing;

      const hangPos = new V3(
        worldX + latShiftLocalX * cosY + lx * cosY + lz * sinY,
        ly,
        worldZ - latShiftLocalX * sinY - lx * sinY + lz * cosY,
      );

      const setHangFrame = (blend = 1) => {
        const d1Local = new V3(0.055 * s, -0.975, 0.18 + 1.5 * sideSwing).normalize();
        const d2Local = new V3(-0.975 * s, -0.055, -0.17).normalize();
        const d1World = new V3(
          d1Local.x * cosY + d1Local.z * sinY,
          d1Local.y,
          -d1Local.x * sinY + d1Local.z * cosY,
        ).normalize();
        const d2World = new V3(
          d2Local.x * cosY + d2Local.z * sinY,
          d2Local.y,
          -d2Local.x * sinY + d2Local.z * cosY,
        ).normalize();
        const poleWorld = new V3(
          0.28 * s * cosY - 0.91 * sinY,
          -0.25,
          -0.28 * s * sinY - 0.91 * cosY,
        );
        if (blend >= 0.999) {
          h.d1.copy(d1World);
          h.d2.copy(d2World);
          h.pole.copy(poleWorld);
        } else {
          h.d1.lerp(d1World, blend).normalize();
          h.d2.lerp(d2World, blend).normalize();
          h.pole.lerp(poleWorld, blend);
        }
      };

      if (t < 0.44) {
        const restPos = (side === 'R' && hadPen)
          ? rig.penRest.pos.clone().add(new V3(-0.018, 0.024, -0.024))
          : c.nbPt(0.105 * s, -0.082, 0.020);
        const startPos = c.saved('start' + side, () => rig.effectorWorld(side, 'palm'));
        h.pos.lerpVectors(startPos, restPos, putK);
        h.eff = 'palm';
        h.grip = 'relaxed';
        h.hl = 0.034;
      } else if (t < 2.10) {
        const palmEdge = new V3(0.214 * s, top + 0.018, braceZ);
        const fromPos = c.saved('prePress' + side, () => rig.effectorWorld(side, 'palm'));

        h.a1 = 'f';
        h.a2 = 'p';
        h.d1.set(0.08 * s, -0.22 * (1 - pressW), 1).normalize();
        h.d2.set(0, -1, 0);
        h.pole.set(0.46 * s, -0.58, -0.68);

        if (t < 0.86) {
          const kTo = quintic((t - 0.44) / 0.42);
          h.eff = 'palm';
          h.pos.lerpVectors(fromPos, palmEdge, kTo);
          h.pos.y += 0.026 * Math.sin(Math.PI * kTo);
          h.grip = kTo > 0.55 ? 'flat' : 'rest';
          h.fingers = null;
          h.hl = 0.022;
        } else if (t < 1.60) {
          h.eff = 'palm';
          h.pos.copy(palmEdge);
          h.grip = 'flat';
          h.fingers = null;
          h.hl = 0.020;
        } else {
          const kRel = quintic((t - 1.60) / 0.50);
          const braceWrist = c.saved('relWrist' + side, () => rig.effectorWorld(side, 'wrist'));
          h.eff = 'wrist';
          h.pos.lerpVectors(braceWrist, hangPos, kRel);
          const arcBell = Math.sin(Math.PI * kRel);
          h.pos.y += 0.030 * arcBell;
          h.pos.x += 0.036 * s * cosY * arcBell;
          h.pos.z += -0.036 * s * sinY * arcBell;
          setHangFrame(kRel);
          h.grip = kRel > 0.35 ? 'relaxed' : 'rest';
          h.fingers = null;
          h.hl = 0.014;
        }
      } else {
        h.eff = 'wrist';
        h.a1 = 'f';
        h.a2 = 'p';
        h.pos.copy(hangPos);
        setHangFrame(1);
        h.grip = 'relaxed';
        h.fingers = null;
        h.hl = 0.014;
      }
    }
  },

  end(c) {
    const p = c.inst.params;
    c.P.L.fingers = null;
    c.P.R.fingers = null;
    c.rig.hairAirK = p._hairAirK ?? 0.25;
    c.rig._seatedDeskGuard = p._seatedDeskGuard ?? true;
    // 走出去以后人就不画了，身子放回椅子的位置：下一个动作（从桌下起来、坐着写字）都从椅子算起。
    // 不放回来，后面整幕都演在画面右边一米多的地方，椅子一直空着。
    for (const [b, q] of p._legQuats) if (b) b.quaternion.copy(q);
    c.env.setChairOffset?.(0, 0, 0, 0);
    c.rig.vrm.scene.position.copy(p._scenePos);
    c.rig.vrm.scene.rotation.y = p._sceneRotY;
    if (c.completed) c.rig.vrm.scene.visible = false;
    else if (p._hadPen) c.perf.penInHand = true;
  },
};
