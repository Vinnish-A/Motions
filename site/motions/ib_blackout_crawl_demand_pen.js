import * as THREE from 'three';
import { ensurePenHolderProp } from '../fixtures/pen-holder-prop.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;

const IB_MORPHS = [
  'Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R',
  'Momo_LOWERLID_Tight_L', 'Momo_LOWERLID_Tight_R',
  'Momo_EYE_Wide_L', 'Momo_EYE_Wide_R',
  'Momo_BRW_CalmFlat', 'Fcl_EYE_HighlightHide',
];

function estimateMovedLandmarks(rig, P) {
  const hipBase = rig.hipRest || new V3(0, 0.908, 0);
  const hipW = hipBase.clone().add(P.hip);
  const pitch = P.lean.x, yaw = P.lean.y, roll = P.lean.z || 0;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const fwdZ = Math.sin(pitch) * 0.37, upY = Math.cos(pitch) * 0.37;
  const latRollX = -Math.sin(roll) * 0.18;
  const chestW = new V3(
    hipW.x + fwdZ * sy + latRollX * 0.65 * cy,
    hipW.y + upY * 0.74,
    hipW.z + fwdZ * cy - latRollX * 0.65 * sy,
  );
  const shCenter = new V3(
    hipW.x + fwdZ * sy + latRollX * cy,
    hipW.y + upY + 0.032,
    hipW.z + fwdZ * cy - latRollX * sy,
  );
  const protL = (P.shL?.y || 0) * 0.10, protR = (P.shR?.y || 0) * 0.10;
  const shL = new V3(shCenter.x + 0.108 * cy + protL * sy, shCenter.y, shCenter.z - 0.108 * sy + protL * cy);
  const shR = new V3(shCenter.x - 0.108 * cy + protR * sy, shCenter.y, shCenter.z + 0.108 * sy + protR * cy);
  const headW = new V3(shCenter.x + Math.sin(pitch) * 0.10 * sy, shCenter.y + 0.075, shCenter.z + Math.sin(pitch) * 0.10 * cy + 0.02);
  return { chestW, shL, shR, headW };
}

function guardCrawlWristTarget(rig, P, cfg, side, rawTarget, {
  minChordRatio = 0.58,
  maxChordRatio = 0.94,
  minDeskClear = 0.025,
  minHeadClear = 0.115,
  minChestClear = 0.102,
} = {}) {
  const sgn = side === 'L' ? 1 : -1;
  const { chestW, shL, shR, headW } = estimateMovedLandmarks(rig, P);
  const sh = side === 'L' ? shL : shR;
  const armLen = (rig.lenU || 0.2199) + (rig.lenL || 0.2147);
  const pos = rawTarget.clone();
  const desk = cfg.desk;
  const rear = desk.front - desk.depth;
  if (Math.abs(pos.x - desk.x) < desk.width * 0.5 && pos.z > rear - 0.01 && pos.z < desk.front + 0.02) {
    pos.y = Math.max(pos.y, desk.top + minDeskClear);
  }
  const vCh = pos.clone().sub(chestW);
  if (vCh.length() < minChestClear) {
    if (vCh.lengthSq() < 1e-6) vCh.set(0.16 * sgn, 0.05, 0.95);
    pos.copy(chestW).add(vCh.normalize().multiplyScalar(minChestClear));
  }
  const vHd = pos.clone().sub(headW);
  if (vHd.length() < minHeadClear) {
    if (vHd.lengthSq() < 1e-6) vHd.set(0.18 * sgn, -0.15, 0.95);
    pos.copy(headW).add(vHd.normalize().multiplyScalar(minHeadClear));
  }
  const chord = pos.clone().sub(sh);
  const d = chord.length();
  const minD = armLen * minChordRatio, maxD = armLen * maxChordRatio;
  if (d < minD) {
    if (d < 1e-5) chord.set(0.22 * sgn, -0.45, 0.85).normalize();
    else chord.divideScalar(d);
    pos.copy(sh).addScaledVector(chord, minD);
  } else if (d > maxD) {
    chord.divideScalar(d);
    pos.copy(sh).addScaledVector(chord, maxD);
  }
  if (Math.abs(pos.x - desk.x) < desk.width * 0.5 && pos.z > rear - 0.01 && pos.z < desk.front + 0.02) {
    pos.y = Math.max(pos.y, desk.top + minDeskClear);
  }
  return pos;
}

export function makeStandingIbTableaux(rig, cfg, baseCam) {
  const deskTop = cfg.desk.top;
  const hipBaseY = rig.hipRest?.y ?? 0.9081;
  const evalTab = (spec) => {
    const tmpP = { hip: spec.hip.clone(), lean: spec.lean.clone(), shL: spec.shL.clone(), shR: spec.shR.clone() };
    return {
      ...spec,
      L: { ...spec.L, pos: guardCrawlWristTarget(rig, tmpP, cfg, 'L', spec.L.raw, spec.L.guard) },
      R: { ...spec.R, pos: guardCrawlWristTarget(rig, tmpP, cfg, 'R', spec.R.raw, spec.R.guard) },
    };
  };

  const T1 = evalTab({
    chairZ: -0.16,
    camDeltaZ: 0.0,
    hairFront: 0.24,
    hip: new V3(0.0, (deskTop + 0.036) - hipBaseY, -0.042),
    lean: new V3(0.46, 0.0, 0.0),
    shL: new THREE.Vector2(0.0, 0.07),
    shR: new THREE.Vector2(0.0, 0.07),
    head: new V3(-0.32, 0.0, 0.0),
    headFollow: 0.0,
    gaze: baseCam.clone(),
    eyeTarget: baseCam.clone(),
    legPitchU: 0.14,
    legPitchL: 0.15,
    L: {
      raw: new V3(0.15, deskTop + 0.025, 0.35),
      d1: new V3(-0.10, -0.06, 0.99).normalize(),
      d2: new V3(0, -1, 0),
      pole: new V3(0.24, -0.78, -0.58),
      grip: 'flat',
      guard: { minChordRatio: 0.58, maxChordRatio: 0.93, minDeskClear: 0.025 },
    },
    R: {
      raw: new V3(-0.15, deskTop + 0.025, 0.35),
      d1: new V3(0.10, -0.06, 0.99).normalize(),
      d2: new V3(0, -1, 0),
      pole: new V3(-0.24, -0.78, -0.58),
      grip: 'flat',
      guard: { minChordRatio: 0.58, maxChordRatio: 0.93, minDeskClear: 0.025 },
    },
  });

  const camT2 = new V3(baseCam.x, baseCam.y - 0.026, baseCam.z - 0.14);
  const T2 = evalTab({
    chairZ: -0.16,
    camDeltaZ: -0.14,
    hairFront: 0.44,
    hip: new V3(0.0, (deskTop + 0.056) - hipBaseY, -0.012),
    lean: new V3(0.76, -0.03, -0.02),
    shL: new THREE.Vector2(0.0, 0.10),
    shR: new THREE.Vector2(0.0, 0.15),
    head: new V3(-0.50, 0.02, 0.02),
    headFollow: 0.0,
    gaze: camT2.clone(),
    eyeTarget: camT2.clone(),
    legPitchU: 0.21,
    legPitchL: 0.17,
    L: {
      raw: new V3(0.18, deskTop + 0.026, 0.42),
      d1: new V3(-0.10, -0.06, 0.99).normalize(),
      d2: new V3(0, -1, 0),
      pole: new V3(0.32, -0.80, -0.50),
      grip: 'flat',
      guard: { minChordRatio: 0.58, maxChordRatio: 0.93, minDeskClear: 0.026 },
    },
    R: {
      raw: new V3(-0.04, deskTop + 0.11, 0.66),
      d1: new V3(0.08, 0.12, 0.989).normalize(),
      d2: new V3(0.06, 0.98, -0.18).normalize(),
      pole: new V3(-0.34, -0.78, -0.50),
      grip: 'demand_palm',
      guard: { minChordRatio: 0.58, maxChordRatio: 0.935, minDeskClear: 0.028 },
    },
  });

  const camT3 = new V3(baseCam.x, baseCam.y - 0.042, baseCam.z - 0.28);
  const T3 = evalTab({
    chairZ: -0.16,
    camDeltaZ: -0.28,
    hairFront: 0.56,
    hip: new V3(0.0, (deskTop + 0.044) - hipBaseY, 0.012),
    lean: new V3(0.90, -0.03, -0.02),
    shL: new THREE.Vector2(0.0, 0.14),
    shR: new THREE.Vector2(0.0, 0.18),
    head: new V3(-0.64, 0.02, 0.06),
    headFollow: 0.0,
    gaze: camT3.clone(),
    eyeTarget: camT3.clone(),
    legPitchU: 0.25,
    legPitchL: 0.18,
    L: {
      raw: new V3(0.17, deskTop + 0.028, 0.64),
      d1: new V3(-0.08, -0.22, 0.97).normalize(),
      d2: new V3(-0.10, -0.95, -0.29).normalize(),
      pole: new V3(0.38, -0.76, -0.52),
      grip: 'hook',
      guard: { minChordRatio: 0.58, maxChordRatio: 0.94, minDeskClear: 0.026 },
    },
    R: {
      raw: new V3(-0.02, deskTop + 0.14, 0.76),
      d1: new V3(0.08, 0.12, 0.989).normalize(),
      d2: new V3(0.06, 0.98, -0.18).normalize(),
      pole: new V3(-0.38, -0.76, -0.52),
      grip: 'demand_palm',
      guard: { minChordRatio: 0.58, maxChordRatio: 0.95, minDeskClear: 0.030 },
    },
  });

  // 要不到笔以后一步一个姿势（ib_blackout_close_in）：都从探出窗外这一格改
  const from3 = (o) => evalTab({ ...T3, ...o, L: { ...T3.L, ...o.L }, R: { ...T3.R, ...o.R } });
  return { T1, T2, T3, from3 };
}

export function applyStaticTableau(rig, env, P, tab, hl = 0.003) {
  rig._ibDynamicMotion = false;
  P.still = 1.0; P.noise = 0.0; P.breath = 0.0; P.blink = false; P.fixate = 'lock';
  rig._nAmp = 0.0;
  rig.unc.noBreath = true;
  rig.hairAirK = 0.0;
  rig.hairFront = tab.hairFront;
  rig._ibCameraDeltaZ = tab.camDeltaZ;
  env?.setChairOffset?.(0, 0, tab.chairZ, 0);

  P.hip.copy(tab.hip);
  P.lean.copy(tab.lean);
  P.shL.copy(tab.shL);
  P.shR.copy(tab.shR);
  P.head.copy(tab.head);
  P.headFollow = tab.headFollow;
  P.gaze.copy(tab.gaze);
  rig.eyeOv = tab.eyeTarget.clone();

  rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(tab.legPitchU, -0.03, -0.05, 'YXZ'));
  rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(tab.legPitchU, 0.03, 0.05, 'YXZ'));
  rig.nb('leftLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(tab.legPitchL, 0, 0, 'YXZ'));
  rig.nb('rightLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(tab.legPitchL, 0, 0, 'YXZ'));

  for (const side of ['L', 'R']) {
    const src = tab[side], dst = P[side];
    dst.pos.copy(src.pos);
    dst.eff = 'wrist';
    dst.a1 = 'f'; dst.d1.copy(src.d1);
    dst.a2 = 'p'; dst.d2.copy(src.d2);
    dst.pole.copy(src.pole);
    dst.grip = src.grip;
    dst.grip2 = null; dst.gmix = 0; dst.fingers = null;
    dst.hl = hl;
  }
  P.hl.body = hl; P.hl.head = Math.max(hl, 0.024); P.hl.gazeHead = Math.max(hl, 0.024);
  P.hl.hand = hl; P.hl.sh = hl; P.hl.pole = hl; P.hl.finger = Math.max(0.005, hl);
}

export function applyBlackoutGlide(rig, env, cfg, P, tabA, tabB, tInCut, cutDur, settleSec = 0.11) {
  const moveDur = Math.max(0.12, cutDur - settleSec);
  if (tInCut >= moveDur) {
    const su = clamp((tInCut - moveDur) / Math.max(0.02, settleSec), 0, 1);
    applyStaticTableau(rig, env, P, tabB, mix(0.014, 0.0025, ease.io(su)));
    return;
  }
  const u = clamp(tInCut / moveDur, 0, 1);
  const k = ease.io(u);
  const hl = 0.014;

  P.still = 1.0; P.noise = 0.0; P.breath = 0.0; P.blink = false; P.fixate = 'lock';
  rig._nAmp = 0.0;
  rig.unc.noBreath = true;
  rig.hairAirK = 0.15;
  rig.hairFront = mix(tabA.hairFront, tabB.hairFront, k);
  rig._ibCameraDeltaZ = mix(tabA.camDeltaZ, tabB.camDeltaZ, k);
  env?.setChairOffset?.(0, 0, mix(tabA.chairZ, tabB.chairZ, k), 0);

  P.hip.lerpVectors(tabA.hip, tabB.hip, k);
  P.lean.lerpVectors(tabA.lean, tabB.lean, k);
  P.shL.lerpVectors(tabA.shL, tabB.shL, k);
  P.shR.lerpVectors(tabA.shR, tabB.shR, k);
  P.head.lerpVectors(tabA.head, tabB.head, k);
  P.headFollow = mix(tabA.headFollow, tabB.headFollow, k);
  P.gaze.lerpVectors(tabA.gaze, tabB.gaze, k);
  rig.eyeOv = tabA.eyeTarget.clone().lerp(tabB.eyeTarget, k);

  const lpu = mix(tabA.legPitchU, tabB.legPitchU, k);
  const lpl = mix(tabA.legPitchL, tabB.legPitchL, k);
  rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(lpu, -0.03, -0.05, 'YXZ'));
  rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(lpu, 0.03, 0.05, 'YXZ'));
  rig.nb('leftLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(lpl, 0, 0, 'YXZ'));
  rig.nb('rightLowerLeg')?.quaternion.setFromEuler(new THREE.Euler(lpl, 0, 0, 'YXZ'));

  for (const side of ['L', 'R']) {
    const a = tabA[side], b = tabB[side], dst = P[side];
    const rawInterp = a.pos.clone().lerp(b.pos, k);
    rawInterp.y += 0.022 * Math.sin(Math.PI * k);
    dst.pos.copy(guardCrawlWristTarget(rig, P, cfg, side, rawInterp, {
      minChordRatio: 0.58, maxChordRatio: 0.95, minDeskClear: 0.025,
    }));
    dst.eff = 'wrist';
    const qA = rig._handFrameQuat(side, { a1: 'f', d1: a.d1, a2: 'p', d2: a.d2 }, new THREE.Quaternion());
    const qB = rig._handFrameQuat(side, { a1: 'f', d1: b.d1, a2: 'p', d2: b.d2 }, new THREE.Quaternion());
    const qM = qA.slerp(qB, k);
    const sgn = side === 'L' ? 1 : -1;
    dst.a1 = 'f'; dst.d1.set(sgn, 0, 0).applyQuaternion(qM).normalize();
    dst.a2 = 'p'; dst.d2.set(0, -1, 0).applyQuaternion(qM).normalize();
    dst.pole.copy(a.pole).lerp(b.pole, k).normalize();
    dst.grip = k > 0.55 ? b.grip : a.grip;
    dst.grip2 = null; dst.gmix = 0; dst.fingers = null;
    dst.hl = hl;
  }
  P.hl.body = hl; P.hl.head = hl; P.hl.gazeHead = hl; P.hl.hand = hl; P.hl.sh = hl; P.hl.pole = hl; P.hl.finger = hl;
}

const IB_PAGE_OFF = {
  on: true, blackoutFlash: false, fullBlackoutCut: false, dollyK: 0, mix: 1, occDrop: 1, sillReach: false,
  pageBlackout: false, glassPressed: false, frameOverflow: false, bezelGripped: false, offscreen: false, near: null,
};
// 竖着拿的手机：直播框只有窄窄一条，她一探出来就按整个屏幕取景，脸一直看得见（stage.js ibNearCam）
const REACH = { tall: true, span: 0.78, y: 0.34, fov: 34, roll: 0 }, DEMAND = { tall: true, span: 0.64, y: 0.35, fov: 36, roll: 0.05 };
export function ibPagePhase(c, phase, fields = {}, extra = null) {
  const k = `_ibPage_${phase}`;
  if (c.inst.params[k]) return;
  c.inst.params[k] = true;
  c.perf.emit('ib_blackout_state', { ...IB_PAGE_OFF, ...fields, phase });
  if (extra) extra();
}

export function applyAnomalyEyes(rig, P) {
  P.blink = false; P.fixate = 'lock'; P.expr.happy = 0; P.expr.relaxed = 0;
  P.eyesWide = true; P.lid = 0; P.noise = 0;
  rig.setMorph('Momo_EYELID_Aloof_L', 0.30);
  rig.setMorph('Momo_EYELID_Aloof_R', 0.30);
  rig.setMorph('Momo_LOWERLID_Tight_L', 0.28);
  rig.setMorph('Momo_LOWERLID_Tight_R', 0.28);
  rig.setMorph('Momo_BRW_CalmFlat', 0.32);
  rig.setMorph('Fcl_EYE_HighlightHide', 1.0);
  rig.setMorph('Momo_EYE_Wide_L', 0.08);
  rig.setMorph('Momo_EYE_Wide_R', 0.08);
}

export default {
  name: 'ib_blackout_crawl_demand_pen',
  zh: '接站立撑桌定格，台灯闪黑分拍俯身贴近并探出直播窗口，摊开右手掌心静止索笔',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 4.2,
  init(c) {
    const env = c.env || c.perf?.env;
    c.rig._allowCupSupination = false;
    c.rig._ibCrawlClipMode = true;
    c.rig._allowFloorWrist = true;
    c.rig._allowWideSeatedArm = true;
    c.rig._ibBlackoutProgress = 1.0;
    c.rig._ibBlackoutCut = 0.0;
    c.rig._ibDynamicMotion = false;
    c.rig._ibCameraDeltaZ = 0.0;
    if (c.perf) { c.perf.softUntil = 0; c.perf.penInHand = false; }
    c.P.penHeld = 0;
    const phProp = ensurePenHolderProp(c.rig, c.cfg);
    if (phProp?.root) phProp.root.visible = false;
    env?.setLampOmen?.('ib_crawl_rim');
    env?.setHorrorMode?.('subtle_mismatch', { intensity: 0.92, lockCamera: false });
  },
  run(c) {
    const { P, rig, cfg, t } = c;
    const env = c.env || c.perf?.env;
    if (c.perf) c.perf.softUntil = 0;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;
    rig._allowCupSupination = 92;
    rig._ibCrawlClipMode = true;
    rig._allowFloorWrist = true;
    rig._allowWideSeatedArm = true;
    rig._ibBlackoutProgress = 1.0;

    applyAnomalyEyes(rig, P);

    const baseCam = c.saved('baseCam', () => new V3(...(cfg.camera?.pos || [0, 1.52, 1.55])));
    const tabs = c.saved('tabs', () => makeStandingIbTableaux(rig, cfg, baseCam));

    const wantHM = t < 2.48 ? 'subtle_mismatch' : 'juon_blood_tears';
    if (c.inst.params._hm !== wantHM) {
      c.inst.params._hm = wantHM;
      env?.setHorrorMode?.(wantHM, { intensity: 0.96, lockCamera: false });
    }

    if (t < 0.96) {
      rig._ibBlackoutCut = 0.0;
      applyStaticTableau(rig, env, P, tabs.T1, 0.003);
      ibPagePhase(c, 'tableau_1_stand_brace', { occDrop: 1 }, () => {
        c.perf.emit('ib_crawl_mode', { on: true, phase: 'crawl_start' });
        c.perf.emit('ib_occ_drop', { k: 1 });
      });
    } else if (t < 1.38) {
      rig._ibBlackoutCut = 1.0;
      applyBlackoutGlide(rig, env, cfg, P, tabs.T1, tabs.T2, t - 0.96, 0.42, 0.11);
      ibPagePhase(c, 'blackout_2', { blackoutFlash: true, dollyK: 0.38, sillReach: true, frameOverflow: true }, () => {
        c.perf.emit('foley', { sfx: 'lamp_tungsten_sizzle' });
        c.perf.emit('foley', { sfx: 'cloth_linen_rustle' });
      });
    } else if (t < 2.42) {
      rig._ibBlackoutCut = 0.0;
      applyStaticTableau(rig, env, P, tabs.T2, 0.0025);
      const beckonK = ease.io(clamp((t - 1.54) / 0.56, 0, 1));
      if (beckonK > 0.001) {
        P.R.fingers = [0.08 * beckonK, 0.22 * beckonK, 0.24 * beckonK, 0.22 * beckonK, 0.18 * beckonK];
      }
      ibPagePhase(c, 'tableau_2_sill_reach', { dollyK: 0.38, sillReach: true, frameOverflow: true, near: REACH },
        () => c.perf.emit('ib_frame_overflow', { on: true }));
    } else if (t < 2.92) {
      rig._ibBlackoutCut = 1.0;
      applyBlackoutGlide(rig, env, cfg, P, tabs.T2, tabs.T3, t - 2.42, 0.50, 0.12);
      ibPagePhase(c, 'blackout_3', { blackoutFlash: true, dollyK: 0.90, pageBlackout: true, glassPressed: true, frameOverflow: true },
        () => c.perf.emit('foley', { sfx: 'ib_glass_palm_press' }));
    } else {
      rig._ibBlackoutCut = 0.0;
      applyStaticTableau(rig, env, P, tabs.T3, 0.003);
      ibPagePhase(c, 'crawl_demand', { dollyK: 0.90, pageBlackout: true, glassPressed: true, frameOverflow: true, near: DEMAND },
        () => c.perf.emit('ib_glass_press', { on: true, slide: false }));
    }

    c.emit(0.02, 'motionCue', { phase: 'ib_desk_brace', tableau: 1 });
    c.emit(0.97, 'motionCue', { phase: 'ib_blackout_cut_2', blackoutCut: 2 });
    c.emit(1.40, 'motionCue', { phase: 'ib_glass_press', tableau: 2, sfx: 'ib_glass_palm_press' });
    c.emit(2.43, 'motionCue', { phase: 'ib_blackout_cut_3', blackoutCut: 3 });
    c.emit(2.94, 'motionCue', { phase: 'ib_demand_pen_hold', tableau: 3 });
  },
  end(c) {
    const env = c.env || c.perf?.env;
    c.P.R.fingers = null;
    c.rig._allowCupSupination = false;
    c.rig._ibBlackoutCut = 0;
    c.rig._ibDynamicMotion = false;
    c.perf.emit('ib_blackout_state', { blackoutFlash: false });
    const hold = Boolean(c.opts?.holdEnd) && c.completed !== false;
    const keepDark = hold || Boolean(c.opts?.keepIbDarkness || c.opts?.holdBlackoutOnEnd || c.opts?.chainToD10);
    for (const m of IB_MORPHS) c.rig.setMorph(m, 0);
    c.rig.eyeOv = null;
    c.rig.unc.noBreath = false;
    c.rig._allowFloorWrist = false;
    c.rig._allowWideSeatedArm = false;
    c.rig.hairAirK = 1;
    if (!keepDark) {
      const ph = ensurePenHolderProp(c.rig, c.cfg);
      if (ph?.root) ph.root.visible = !ph.hidden;
      c.rig.hairFront = 0;
      c.rig._ibBlackoutProgress = 0;
      c.rig._ibCameraDeltaZ = null;
      c.rig._ibCrawlClipMode = false;
      env?.setHorrorMode?.('normal', { lockCamera: false });
      env?.setBlackout?.(false);
      env?.setLampOmen?.('normal');
      env?.resetChairAndDesk?.();
    }
    if (!hold) {
      c.rig.nb('leftUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0, -0.035, -0.068, 'YXZ'));
      c.rig.nb('rightUpperLeg')?.quaternion.setFromEuler(new THREE.Euler(0, 0.035, 0.068, 'YXZ'));
      c.rig.nb('leftLowerLeg')?.quaternion.identity();
      c.rig.nb('rightLowerLeg')?.quaternion.identity();
    } else {
      const tabs = c.inst.params.tabs;
      const rig = c.rig;
      c.perf.ibHold = 'crawl_demand';
      c.perf._ibHoldPose = tabs ? (P) => {
        rig._allowCupSupination = 92;
        rig._ibCrawlClipMode = true; rig._allowFloorWrist = true; rig._allowWideSeatedArm = true;
        applyAnomalyEyes(rig, P);
        applyStaticTableau(rig, env, P, tabs.T3, 0.003);
      } : null;
    }
  },
};
