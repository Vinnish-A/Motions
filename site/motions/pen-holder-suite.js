// Family 1 (`A01–A05, A07–A08`; `A06` lives in `tip-pen-holder.js`):
// Complete Physical 3D Pen-Holder & Cross-Screen Hero-Pen Loop Choreographies.
// Shares `PenHolderProp` (`rig._sharedPenHolderProp`) across both `desk_stream` and `study_room`,
// including true 1-by-1 physical world-coordinate pen pickup (`A03` & `M60 env_pen_holder_book`).
import * as THREE from 'three';
import { measureHandEffectorWorld } from '../controllers/contact.js';
import {
  HOLDER_H,
  HOLDER_POS,
  HOLDER_R,
  PEN_L,
  PEN_R,
  deskSurfaceY,
  ensurePenHolderProp,
} from '../fixtures/pen-holder-prop.js';
import { handFlat, handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const UP = new V3(0, 1, 0);

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;
const quintic = (u) => {
  const t = clamp(u, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const bell = (u) => Math.sin(Math.PI * clamp(u, 0, 1));

function clearCustomMorphs(rig, names) {
  for (const n of names) rig.setMorph(n, 0);
}

const SUITE_MORPHS = [
  'Fcl_BRW_Surprised',
  'Fcl_BRW_Sorrow',
  'Fcl_MTH_Small',
  'Fcl_MTH_Close',
  'Fcl_EYE_Joy',
  'Momo_EYELID_Aloof_L',
  'Momo_EYELID_Aloof_R',
  'Momo_LOWERLID_Tight_L',
  'Momo_LOWERLID_Tight_R',
  'Momo_MTH_DetachedSmile_L',
  'Momo_MTH_DetachedSmile_R',
];

function applyAnomalyEyeLock(rig, P, w = 1.0, detachedSmile = 0.0) {
  P.blink = false;
  P.fixate = 'lock';
  P.expr.happy = 0;
  rig.setMorph('Momo_EYELID_Aloof_L', 0.34 * w);
  rig.setMorph('Momo_EYELID_Aloof_R', 0.34 * w);
  rig.setMorph('Momo_LOWERLID_Tight_L', 0.28 * w);
  rig.setMorph('Momo_LOWERLID_Tight_R', 0.28 * w);
  if (detachedSmile > 0) {
    rig.setMorph('Momo_MTH_DetachedSmile_L', detachedSmile * w);
    rig.setMorph('Momo_MTH_DetachedSmile_R', detachedSmile * w);
  }
}

// -----------------------------------------------------------------------------
// A01: `act1_return_knock_holder_spill`
// Returning/settling into seat bumps pen holder with left forearm outer edge -> knocks ENTIRE
// pen holder over onto notebook/desk; 4 colored pens fan-roll to distinct non-overlapping spots
// while `hero_old_pen` rolls forward across z -> 0.76+ off front desk edge (`heroOffscreen = true`).
// -----------------------------------------------------------------------------
export const act1ReturnKnockHolderSpill = {
  name: 'act1_return_knock_holder_spill',
  zh: '回座落座时左小臂外侧不小心撞倒整个笔筒，四支彩笔散落桌面、老旧透明黄圆珠笔滚出桌沿掉出画面',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'none',
  interruptible: false,
  dur: () => 4.2,
  init(c) {
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    prop.resetUpright();
    clearCustomMorphs(c.rig, SUITE_MORPHS);
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    const frontEdge = cfg.desk.front;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    const prop = ensurePenHolderProp(rig, cfg);
    const restTilt = prop.restTiltAngle();

    // Settling body from standing-return into chair (0.0 -> 0.90s)
    const settleU = clamp(t / 0.90, 0, 1);
    const settleK = 1 - quintic(settleU);
    P.hip.set(0.025 * settleK, 0.032 * settleK, -0.025 * settleK);
    P.lean.x += 0.08 * settleK;
    P.lean.z -= 0.06 * bell(clamp(t / 1.1, 0, 1));

    // Holder bump & fall kinematics (hit at t = 0.76s, lands on side at t = 1.16s, pens spill from t = 0.94s)
    let tilt = 0;
    let slide = 0;
    if (t >= 0.74 && t < 1.16) {
      const u = clamp((t - 0.74) / 0.42, 0, 1);
      tilt = restTilt * ease.in2(u);
      slide = 0.006 * u;
    } else if (t >= 1.16) {
      const bt = t - 1.16;
      const bounce = Math.abs(Math.sin(bt * 17)) * Math.exp(-bt * 8.0) * 0.05;
      tilt = restTilt - bounce;
      slide = 0.006 + 0.008 * ease.out(clamp(bt / 0.40, 0, 1));
    }

    prop.updateSpillAnimation({
      tiltRad: tilt,
      slideDist: slide,
      elapsedAfterSpill: t - 0.94,
      spillHeroOffscreen: true,
    });

    // Right hand settles naturally onto right side of notebook
    const rightRest = c.nbPt(-0.11, -0.05, 0.022);
    handFlat(P.R, rightRest, 'R');
    P.R.grip = 'relaxed';
    P.R.hl = 0.09;

    // Left arm choreography:
    //   0.00..0.82s: sweeps inward while settling, outer forearm/wrist bumping holder at (0.31, deskTop+0.082, 0.49)
    //   0.82..1.30s: light startled recoil upward
    //   1.30..2.75s: reaches gently half an inch toward front edge (z ≈ 0.64) with soft Finger Cascade (`cup`) trying & failing to catch hero pen
    //   2.75..4.20s: settles gently back onto desk
    const bumpPt = new V3(0.305, deskTop + 0.082, 0.495);
    const recoilPt = new V3(0.245, deskTop + 0.115, 0.455);
    const reachCatchPt = new V3(0.155, deskTop + 0.048, Math.min(0.64, frontEdge - 0.03));
    const endRestL = c.nbPt(0.115, -0.075, 0.022);
    const startL = new V3(0.365, deskTop + 0.135, 0.38);

    const L = P.L;
    if (t < 0.82) {
      const u = quintic(t / 0.82);
      L.pos.lerpVectors(startL, bumpPt, u);
      L.eff = 'wrist';
      L.a1 = 'f'; L.d1.set(-0.28, -0.22, 0.93).normalize();
      L.a2 = 'p'; L.d2.set(-0.22, -0.95, -0.20).normalize();
      L.grip = 'relaxed';
      L.hl = 0.055;
    } else if (t < 1.24) {
      const u = ease.out((t - 0.82) / 0.42);
      L.pos.lerpVectors(bumpPt, recoilPt, u);
      L.eff = 'wrist';
      L.a1 = 'f'; L.d1.set(-0.18, -0.10, 0.98).normalize();
      L.a2 = 'p'; L.d2.set(-0.35, -0.90, -0.25).normalize();
      L.grip = 'open_palm';
      L.hl = 0.045;
    } else if (t < 2.75) {
      const u = ease.reach(clamp((t - 1.24) / 0.68, 0, 1));
      L.pos.lerpVectors(recoilPt, reachCatchPt, u);
      // Gentle 1.3cm half-inch hesitant reach pulse toward front edge as pen drops over
      if (t > 1.85) {
        const hes = bell(clamp((t - 1.85) / 0.75, 0, 1));
        L.pos.z += 0.013 * hes;
        L.pos.y -= 0.005 * hes;
      }
      L.eff = 'palm';
      L.a1 = 'f'; L.d1.set(-0.14, -0.08, 0.98).normalize();
      L.a2 = 'p'; L.d2.set(-0.24, 0.62, 0.75).normalize(); // Softly angled open/cupped palm reaching after rolling pen
      L.grip = u > 0.35 ? 'cup' : 'open_palm';
      L.hl = 0.055;
      P.lean.x += 0.09 * u;
    } else {
      const u = quintic((t - 2.75) / (dur - 2.75));
      L.pos.lerpVectors(reachCatchPt, endRestL, u);
      L.pos.y += 0.024 * bell(u);
      L.eff = 'palm';
      L.a1 = 'f'; L.d1.set(-0.22, -0.06, 0.97).normalize();
      L.a2 = 'p'; L.d2.set(0, -1, 0);
      L.grip = u > 0.65 ? 'rest' : 'relaxed';
      L.hl = 0.085;
      P.lean.x += 0.09 * (1 - u);
    }
    L.pole.set(0.45, -0.70, -0.55);

    // Light gasp (`Fcl_BRW_Surprised` 0.35, `Fcl_MTH_Small` 0.30) & biological eye -> head tracking downward
    const gaspEnv = c.env4(0.80, 1.05, 2.35, 3.30, ease.out, ease.io);
    rig.setMorph('Fcl_BRW_Surprised', 0.35 * gaspEnv);
    rig.setMorph('Fcl_MTH_Small', 0.30 * gaspEnv);
    P.expr.surprised = Math.max(P.expr.surprised, 0.14 * gaspEnv);

    const heroMeshPos = prop.pens[0].mesh.position;
    const edgeLookPt = new V3(0.15, deskTop - 0.06, frontEdge + 0.06);
    const eyeTrack = c.env4(0.76, 0.96, 3.55, dur, ease.out, ease.io);
    const headTrack = c.env4(0.86, 1.18, 3.45, dur, ease.io, ease.io); // Head follows eyes by ~100ms!
    const watchPt = t < 2.15 ? heroMeshPos : edgeLookPt;
    P.gaze.lerp(watchPt, eyeTrack);
    P.headFollow = mix(0.68, 0.82, headTrack);
    P.head.x += 0.10 * headTrack;

    c.emit(0.78, 'motionCue', { phase: 'forearm_bump' });
    c.emit(1.16, 'motionCue', { phase: 'holder_hit' });
    c.emit(2.08, 'motionCue', {
      phase: 'hero_pen_offscreen',
      x: Number((prop.basePos.x + prop.pens[0].spec.offscreenDx).toFixed(3)),
    });
  },
  end(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = c.rig._sharedPenHolderProp;
    if (prop) prop.commitTippedScattered({ spillHeroOffscreen: true });
  },
};

// -----------------------------------------------------------------------------
// A02: `hold_hands_out_wait_and_catch`
// Soft forward lean (+0.11), tucked elbows (18°-36° abduction), both palms cupped upward near
// bottom-center (`y ≈ deskTop + 0.058, z ≈ 0.64`, 7mm L/R height asymmetry, Finger Cascade `cup`),
// warm crescent eye-smile (`Fcl_EYE_Joy` 0.28); cushions downward 1.8cm on catch, curls softly
// around `hero_old_pen`, glances at pen tip, then looks up with cute warm nod (`happy` 0.32).
// -----------------------------------------------------------------------------
export const holdHandsOutWaitAndCatch = {
  name: 'hold_hands_out_wait_and_catch',
  zh: '微微前倾双手捧在画面下方等待接住递回的旧圆珠笔，接住瞬间手腕轻柔下沉缓冲并抬头弯眼点头致谢',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'none',
  interruptible: false,
  dur: (_r, opts) => (typeof opts?.duration === 'number' ? opts.duration : 4.4),
  init(c) {
    ensurePenHolderProp(c.rig, c.cfg);
    clearCustomMorphs(c.rig, SUITE_MORPHS);
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    const frontZ = Math.min(0.64, cfg.desk.front - 0.025);
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    const prop = ensurePenHolderProp(rig, cfg);
    const hero = prop.pens[0];
    const catchTime = typeof c.opts?.catchAt === 'number' ? c.opts.catchAt : 2.15;
    const waitOnly = Boolean(c.opts?.waitOnly);

    const enterW = quintic(clamp(t / 0.72, 0, 1));
    const exitW = waitOnly ? 1 : 1 - quintic(clamp((t - (dur - 0.65)) / 0.65, 0, 1));
    const activeW = Math.min(enterW, exitW);

    // Soft forward lean (+0.11), tucked feminine elbows (zero chicken-wing!)
    P.lean.x += 0.11 * activeW;

    // 1.8cm wrist cushion pulse upon pen catch (`t >= catchTime`)
    const caught = !waitOnly && t >= catchTime;
    const cushionT = caught ? t - catchTime : 0;
    const cushionDrop = caught
      ? 0.018 * Math.sin(Math.PI * clamp(cushionT / 0.36, 0, 1)) + 0.006 * quintic(clamp(cushionT / 0.36, 0, 1))
      : 0;

    // Idle gentle breathing float in cupped hands while waiting
    const waitFloat = Math.sin(t * 2.4) * 0.0025 * activeW;

    // Exact 7mm L/R asymmetric height offset (`L: +0.0615m`, `R: +0.0545m`, mean `deskTop + 0.058m`)
    const cupL = new V3(0.046, deskTop + 0.0615 + waitFloat - cushionDrop, frontZ);
    const cupR = new V3(-0.046, deskTop + 0.0545 + waitFloat - cushionDrop, frontZ - 0.004);

    const startL = c.saved('fromL', () => P.L.pos.clone());
    const startR = c.saved('fromR', () => P.R.pos.clone());
    const settleR = new V3(-0.06, deskTop + 0.068, frontZ - 0.12);
    const settleL = c.nbPt(0.11, -0.07, 0.022);

    const postCatchMove = caught ? quintic(clamp((t - (dur - 0.75)) / 0.75, 0, 1)) : 0;

    P.L.pos.lerpVectors(startL, cupL, enterW).lerp(settleL, postCatchMove);
    P.R.pos.lerpVectors(startR, cupR, enterW).lerp(settleR, postCatchMove);

    const startD1L = c.saved('fromD1L', () => P.L.d1.clone());
    const startD2L = c.saved('fromD2L', () => P.L.d2.clone());
    const startD1R = c.saved('fromD1R', () => P.R.d1.clone());
    const startD2R = c.saved('fromD2R', () => P.R.d2.clone());
    // Upward-cupped palms with natural forearm supination so wristSwing stays <= 30° (<= 34° gate!)
    for (const [side, sgn] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      const sD1 = side === 'L' ? startD1L : startD1R;
      const sD2 = side === 'L' ? startD2L : startD2R;
      const cupD1 = new V3(-0.12 * sgn, -0.06, 0.99).normalize();
      const cupD2 = new V3(-0.34 * sgn, 0.78, 0.52).normalize();
      h.eff = 'palm';
      h.a1 = 'f';
      h.d1.copy(sD1).lerp(cupD1, enterW).normalize();
      h.a2 = 'p';
      h.d2.copy(sD2).lerp(cupD2, enterW).normalize();
      h.pole.set(0.38 * sgn, -0.76, -0.52); // Softly tucked 20°-30° abduction!
      if (!caught) {
        h.grip = enterW > 0.3 ? 'cup' : 'relaxed';
        h.grip2 = null;
        h.gmix = 0;
      } else {
        const curlU = quintic(clamp(cushionT / 0.28, 0, 1));
        h.grip = 'cup';
        h.grip2 = side === 'R' ? 'penrest' : 'rest';
        h.gmix = side === 'R' ? curlU * 0.82 : curlU * 0.55 * (1 - postCatchMove);
      }
      h.hl = caught && cushionT < 0.4 ? 0.035 : 0.065;
    }

    // Drive `hero_old_pen` physical drop into cupped palms & cradle in right hand
    if (!waitOnly) {
      const dropStart = catchTime - 0.24;
      if (t < dropStart) {
        hero.mesh.visible = false;
      } else if (t < catchTime) {
        const du = clamp((t - dropStart) / 0.24, 0, 1);
        const skyPt = new V3(0.0, deskTop + 0.24, frontZ + 0.02);
        const catchCenter = cupL.clone().lerp(cupR, 0.52).add(new V3(0, 0.012, 0));
        hero.mesh.visible = true;
        hero.mesh.position.lerpVectors(skyPt, catchCenter, du * du);
        hero.mesh.quaternion.copy(prop.flatQuatForYaw(1.42, du * 1.2));
      } else {
        hero.mesh.visible = true;
        prop.heroOffscreen = false;
        prop.heroCaughtInHand = true;
        hero.offscreen = false;
        hero.inHolder = false;
        const cradleCenter = P.L.pos.clone().lerp(P.R.pos, 0.55 + 0.45 * postCatchMove).add(new V3(0, 0.012, 0));
        hero.mesh.position.copy(cradleCenter);
        hero.mesh.quaternion.copy(prop.flatQuatForYaw(1.38, 1.2));
        hero.restPose = { x: cradleCenter.x, y: cradleCenter.y, z: cradleCenter.z, yaw: 1.38 };
      }
    }

    // Gaze & expression:
    //   Waiting: warm crescent eye-smile (`Fcl_EYE_Joy` 0.28) tracking incoming cursor/drop target above palms
    //   Catch (`catchTime .. catchTime+0.68s`): glances down at pen tip in hands
    //   Thank-you (`catchTime+0.68s .. end`): looks up at camera with cute warm nod + `happy` 0.32
    const cam = c.look('camera');
    const cursorTarget = Array.isArray(c.opts?.cursorWorld)
      ? new V3(...c.opts.cursorWorld)
      : new V3(0.0, deskTop + 0.22, frontZ + 0.05);
    const penTipLook = new V3(-0.04, deskTop + 0.05, frontZ);

    if (!caught) {
      P.gaze.lerp(cursorTarget, enterW);
      P.headFollow = mix(0.68, 0.76, enterW);
      rig.setMorph('Fcl_EYE_Joy', 0.28 * enterW);
      P.expr.happy = Math.max(P.expr.happy, 0.22 * enterW);
    } else {
      const lookTipW = c.env4(catchTime, catchTime + 0.14, catchTime + 0.52, catchTime + 0.78, ease.out, ease.io);
      const lookCamW = quintic(clamp((t - (catchTime + 0.58)) / 0.36, 0, 1));
      const gTarget = cursorTarget.clone().lerp(penTipLook, lookTipW).lerp(cam, lookCamW);
      P.gaze.copy(gTarget);
      P.headFollow = 0.76;

      // Cute warm thank-you nod after glancing up at camera
      const nodPhase = clamp((t - (catchTime + 0.74)) / 0.62, 0, 1);
      const nod = nodPhase > 0 && nodPhase < 1 ? Math.sin(Math.PI * nodPhase) * 0.14 : 0;
      P.head.x += nod + 0.06 * lookTipW;
      P.head.z += 0.055 * lookCamW;

      rig.setMorph('Fcl_EYE_Joy', mix(0.26, 0.32, lookCamW) * exitW);
      P.expr.happy = Math.max(P.expr.happy, mix(0.24, 0.32, lookCamW));
    }

    c.emit(0.65, 'motionCue', { phase: 'hands_cupped_ready' });
    if (!waitOnly) {
      c.emit(catchTime, 'motionCue', { phase: 'catch' });
      c.emit(catchTime + 0.75, 'motionCue', { phase: 'warm_thank_nod' });
    }
  },
  end(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = c.rig._sharedPenHolderProp;
    if (prop && !c.opts?.waitOnly && c.t >= 2.0) {
      prop.heroOffscreen = false;
      prop.heroCaughtInHand = true;
    }
  },
};

// -----------------------------------------------------------------------------
// SHARED PHYSICAL 1-BY-1 CHOREOGRAPHER FOR A03 (`upright_holder_pick_one_by_one`)
// AND M60 (`env_pen_holder_book`)!
// -----------------------------------------------------------------------------
export function drivePenHolderTidyOrPickup({
  rig,
  cfg,
  P,
  t,
  dur,
  wasInitiallyTipped,
  hadHeroInHand,
  emitCue,
  stateMem,
}) {
  const prop = ensurePenHolderProp(rig, cfg);
  const deskTop = cfg.desk.top;
  const nb = cfg.notebook;

  // ---------------------------------------------------------------------------
  // BRANCH B: Holder was ALREADY upright -> 1.5cm holder adjust + 1-by-1 pen-top tap + two-palm notebook smooth
  // ---------------------------------------------------------------------------
  if (!wasInitiallyTipped) {
    const u = clamp(t / Math.max(0.1, dur), 0, 1);
    if (u < 0.32) {
      // Adjust holder 1.5cm inward with left hand while eyes lead
      const su = u / 0.32;
      const w = bell(su);
      const slideX = 0.015 * (1 - quintic(clamp(su * 1.4, 0, 1)));
      prop.placeHolderUpright(slideX, 0);
      for (let i = 0; i < 5; i++) prop.placePenInSlot(i, 0);

      P.gaze.set(HOLDER_POS.x, deskTop + 0.06, HOLDER_POS.z);
      P.headFollow = 0.76;
      P.lean.x += 0.14 * w;
      P.lean.y -= 0.08 * w;

      P.L.pos.set(HOLDER_POS.x + slideX + HOLDER_R + 0.010, deskTop + 0.062, HOLDER_POS.z);
      P.L.eff = 'palm';
      P.L.a1 = 'f'; P.L.d1.set(-0.25, -0.05, 0.96).normalize();
      P.L.a2 = 'p'; P.L.d2.set(-0.94, -0.22, -0.25).normalize();
      P.L.pole.set(0.45, -0.70, -0.54);
      P.L.grip = w > 0.25 ? 'mug' : 'open_palm';
      P.L.hl = 0.045;
    } else if (u < 0.64) {
      // Tap/straighten pen tops one by one with right fingertips while left hand steadies holder
      prop.placeHolderUpright(0, 0);
      const su = (u - 0.32) / 0.32;
      const idx = Math.min(4, Math.floor(su * 5));
      const localU = (su * 5) - idx;
      const tapDip = -0.008 * bell(localU);
      for (let i = 0; i < 5; i++) prop.placePenInSlot(i, i === idx ? tapDip * 0.4 : 0);

      P.lean.set(0.24, 0.26, -0.06);
      P.hip.set(0.03, 0, 0.04);
      P.shR.y = 0.16;

      P.L.pos.set(HOLDER_POS.x + HOLDER_R + 0.006, deskTop + 0.064, HOLDER_POS.z);
      P.L.eff = 'palm';
      P.L.a1 = 'f'; P.L.d1.set(-0.22, -0.04, 0.97).normalize();
      P.L.a2 = 'p'; P.L.d2.set(-0.95, -0.20, -0.22).normalize();
      P.L.pole.set(0.44, -0.72, -0.52);
      P.L.grip = 'open_palm';
      P.L.hl = 0.045;

      const sp = prop.pens[idx].spec;
      P.R.pos.set(HOLDER_POS.x + sp.slotX, deskTop + PEN_L + 0.014 + tapDip, HOLDER_POS.z + sp.slotZ);
      P.R.eff = 'palm';
      P.R.a1 = 'f'; P.R.d1.set(0.42, -0.10, 0.90).normalize();
      P.R.a2 = 'p'; P.R.d2.set(0, -1, 0);
      P.R.pole.set(-0.44, -0.72, -0.52);
      P.R.grip = 'open_palm';
      P.R.hl = 0.038;
      P.gaze.set(HOLDER_POS.x, deskTop + PEN_L, HOLDER_POS.z);
    } else {
      // Smooth notebook pages outward with both open palms
      const su = (u - 0.64) / 0.36;
      const w = bell(su);
      const sweep = quintic(su) * 0.115;
      P.lean.set(0.18, 0, 0);
      P.hip.set(0, 0, 0);

      handFlat(P.L, new V3(nb.x + 0.032 + sweep, nb.top + 0.018, nb.z + 0.01), 'L');
      handFlat(P.R, new V3(nb.x - 0.032 - sweep, nb.top + 0.018, nb.z + 0.01), 'R');
      P.L.grip = 'open_palm';
      P.R.grip = 'open_palm';
      P.L.hl = 0.045;
      P.R.hl = 0.045;
      P.gaze.set(nb.x, nb.top, nb.z);
      P.expr.relaxed = Math.max(P.expr.relaxed, 0.24 * w);
      emitCue?.('smooth_notebook', { phase: 'smooth_notebook' });
    }
    return;
  }

  // ---------------------------------------------------------------------------
  // BRANCH A: True Physical Holder Uprighting + 1-by-1 World-Coordinate Pen Pickup!
  // Timeline (scaled proportionally to `dur`, nominal `dur = 8.6s`):
  //   u ∈ [0.00, 0.17]: Left hand grasps fallen holder (<=15mm), uprights it onto {0.30, 0.49} (`holder_uprighted`);
  //                     Right hand inserts `hero_old_pen` (index 0) above rim (tip >= rim + 4.8cm, r <= 0.68*R) -> slot 0 (`pen_inserted`, index 0).
  //   u ∈ [0.17, 0.78]: Right hand visits pens 1, 2, 3, 4 ONE BY ONE at their exact rolled restPose:
  //                     - Pen 1 (farthest): index finger gently rolls/nudges it 2.0cm closer first, then pinches!
  //                     - Pinch error <= 6mm (<= 10mm gate), lifts tip >= deskTop + HOLDER_H + 0.048m, aligns over slot, inserts vertically!
  //   u ∈ [0.78, 0.87]: Right open palm lightly pats pen tops twice to level them.
  //   u ∈ [0.87, 1.00]: Both open palms smooth outward across notebook pages (`y = nb.top + 0.018`) + relieved exhale!
  // ---------------------------------------------------------------------------
  const u = clamp(t / Math.max(0.1, dur), 0, 1);
  const restTilt = prop.restTiltAngle();

  // Capture initial scattered pen world positions once at start of pickup
  if (!stateMem.initialScattered) {
    stateMem.initialScattered = prop.pens.map((p) => ({
      x: p.restPose.x,
      y: deskSurfaceY(cfg, p.restPose.x, Math.min(p.restPose.z, cfg.desk.front - 0.03)) + PEN_R,
      z: clamp(p.restPose.z, (cfg.desk.front - cfg.desk.depth) + 0.05, cfg.desk.front - 0.035),
      yaw: p.restPose.yaw,
    }));
  }

  // Upper-body posture shift so right arm comfortably reaches holder at (0.30, 0.49) with ~80°-105° interior elbow angle!
  const reachHolderEnv = u < 0.86 ? quintic(clamp(u / 0.10, 0, 1)) : 1 - quintic(clamp((u - 0.86) / 0.08, 0, 1));
  P.hip.set(0.038 * reachHolderEnv, 0, 0.048 * reachHolderEnv);
  P.lean.set(
    mix(0.16, 0.25, reachHolderEnv),
    0.30 * reachHolderEnv,
    -0.07 * reachHolderEnv,
  );
  P.shR.y = 0.18 * reachHolderEnv;
  P.shL.y = 0.08 * reachHolderEnv;

  // --- 1. Left Hand & Holder Body State (`u < 0.87`) ---
  if (u < 0.15) {
    const hu = u / 0.15;
    // Biological eye -> head -> hand lead:
    //   hu 0.00..0.38: left hand reaches fallen holder cylinder body
    //   hu 0.38..0.88: uprights tilt restTilt -> 0 and slide -> 0
    //   hu 0.88..1.00: settles fingers onto outer wall steady position (x = 0.342)
    let curTilt = restTilt;
    let curSlide = 0.012;
    if (hu >= 0.38) {
      const upK = quintic(clamp((hu - 0.38) / 0.50, 0, 1));
      curTilt = mix(restTilt, 0, upK);
      curSlide = mix(0.012, 0, upK);
    }
    prop.updateSpillAnimation({
      tiltRad: curTilt,
      slideDist: curSlide,
      elapsedAfterSpill: 2.5,
      spillHeroOffscreen: false,
    });
    // Restore already-scattered pens to their recorded scattered positions (don't re-roll them while uprighting!)
    for (let i = 0; i < 5; i++) {
      const p = prop.pens[i];
      if (!stateMem[`inserted_${i}`]) {
        const sc = stateMem.initialScattered[i];
        p.mesh.position.set(sc.x, sc.y, sc.z);
        p.mesh.quaternion.copy(prop.flatQuatForYaw(sc.yaw, 0));
        p.mesh.visible = !(i === 0 && !hadHeroInHand && prop.heroOffscreen);
      }
    }

    const graspPt = prop.fallenBodyGraspWorld(new V3());
    const steadyPt = new V3(HOLDER_POS.x + HOLDER_R + 0.006, deskTop + 0.064, HOLDER_POS.z);
    if (hu < 0.38) {
      const rk = ease.reach(hu / 0.38);
      const fromL = stateMem.fromL || (stateMem.fromL = P.L.pos.clone());
      P.L.pos.lerpVectors(fromL, graspPt, rk);
      P.L.pos.y += 0.026 * bell(rk);
      P.L.grip = rk > 0.55 ? 'mug' : 'open_palm';
    } else if (hu < 0.88) {
      P.L.pos.copy(graspPt);
      P.L.grip = 'mug';
    } else {
      const sk = quintic((hu - 0.88) / 0.12);
      P.L.pos.lerpVectors(graspPt, steadyPt, sk);
      P.L.grip = 'open_palm';
      if (!stateMem.emittedUpright) {
        stateMem.emittedUpright = true;
        emitCue?.('holder_uprighted', { phase: 'holder_uprighted' });
      }
    }
    P.L.eff = 'palm';
    P.L.a1 = 'f'; P.L.d1.set(-0.24, -0.06, 0.97).normalize();
    P.L.a2 = 'p'; P.L.d2.set(-0.92, -0.28, -0.26).normalize();
    P.L.pole.set(0.44, -0.72, -0.53);
    P.L.hl = 0.032;

    if (hu < 0.55) {
      P.gaze.copy(graspPt);
      P.headFollow = hu < 0.10 ? 0.52 : 0.78; // Eyes arrive before head!
    }
  } else if (u < 0.87) {
    prop.placeHolderUpright(0, 0);
    if (!stateMem.emittedUpright) {
      stateMem.emittedUpright = true;
      emitCue?.('holder_uprighted', { phase: 'holder_uprighted' });
    }
    // Left fingers stay lightly steadying the upright holder wall (`x ≈ 0.342`)!
    P.L.pos.set(HOLDER_POS.x + HOLDER_R + 0.006, deskTop + 0.064, HOLDER_POS.z);
    P.L.eff = 'palm';
    P.L.a1 = 'f'; P.L.d1.set(-0.22, -0.05, 0.97).normalize();
    P.L.a2 = 'p'; P.L.d2.set(-0.94, -0.22, -0.24).normalize();
    P.L.pole.set(0.44, -0.72, -0.53);
    P.L.grip = 'open_palm';
    P.L.hl = 0.045;
  }

  // Helper to drive a single pen `idx` pickup & vertical above-rim insertion over normalized sub-progress `su ∈ [0, 1]`
  const driveSinglePenInsert = (idx, su, { fromInHand = false, withNudge = false } = {}) => {
    const penObj = prop.pens[idx];
    const spec = penObj.spec;
    const sc0 = stateMem.initialScattered[idx];
    const slotRimApex = new V3(
      HOLDER_POS.x + spec.slotX * 0.65,
      deskTop + HOLDER_H + 0.052 + (PEN_L * 0.5 + 0.030), // Pen tip at deskTop + HOLDER_H + 0.052m (>= +0.042m gate!)
      HOLDER_POS.z + spec.slotZ * 0.65,                   // Radial r <= 0.010m <= HOLDER_R * 0.68 (0.0245m)!
    );
    const slotInsertPinch = new V3(
      HOLDER_POS.x + spec.slotX,
      deskTop + PEN_L * 0.5 + 0.006 + 0.030,
      HOLDER_POS.z + spec.slotZ,
    );

    // Nudge offset for the furthest pen (`idx === 1`): gently roll 2.0cm closer before pinching!
    const nudgeDir = new V3(-0.78, 0, -0.62).normalize();
    let curDeskPos = new V3(sc0.x, sc0.y, sc0.z);
    if (withNudge) {
      const nudgeK = su < 0.16 ? 0 : su < 0.34 ? ease.io((su - 0.16) / 0.18) : 1;
      curDeskPos.addScaledVector(nudgeDir, 0.020 * nudgeK);
      curDeskPos.y = deskSurfaceY(cfg, curDeskPos.x, curDeskPos.z) + PEN_R;
    }

    const prevTarget = stateMem.lastRightTarget || (stateMem.fromR || (stateMem.fromR = P.R.pos.clone()));

    if (fromInHand) {
      // Hero pen already held in right hand: lift smoothly above rim -> align over slot 0 -> insert vertically
      const startHand = new V3(-0.04, deskTop + 0.075, Math.min(0.54, cfg.desk.front - 0.08));
      let pinchPos;
      let verticalBlend = 0;
      if (su < 0.62) {
        const lk = quintic(su / 0.62);
        pinchPos = startHand.clone().lerp(slotRimApex, lk);
        pinchPos.y += 0.032 * bell(lk);
        verticalBlend = lk;
      } else {
        const ik = quintic((su - 0.62) / 0.38);
        pinchPos = slotRimApex.clone().lerp(slotInsertPinch, ik);
        verticalBlend = 1;
      }

      P.R.pos.copy(pinchPos);
      P.R.eff = 'volumeGrip';
      P.R.a1 = 'f'; P.R.d1.set(0.52, -0.14, 0.84).normalize();
      P.R.a2 = 'p'; P.R.d2.set(0.45, -0.78, -0.42).normalize();
      P.R.pole.set(-0.44, -0.72, -0.53);
      P.R.grip = 'pinch';
      P.R.hl = 0.026;

      // Pen tracks exact pinch world position!
      const livePinch = measureHandEffectorWorld(rig, 'R', 'pinch', new V3());
      const useAnchor = livePinch.distanceTo(pinchPos) < 0.045 ? livePinch : pinchPos;
      const flatQ = prop.flatQuatForYaw(1.35, 0);
      const slotQ = new Q().setFromEuler(new THREE.Euler(spec.leanZ, spec.yaw, spec.leanX));
      const penQ = flatQ.clone().slerp(slotQ, verticalBlend);
      const gripOffset = new V3(0, 0.030, 0).applyQuaternion(penQ);
      penObj.mesh.visible = true;
      penObj.mesh.position.copy(useAnchor).sub(gripOffset);
      penObj.mesh.quaternion.copy(penQ);
      penObj.inHolder = su >= 0.95;

      P.gaze.set(HOLDER_POS.x, deskTop + HOLDER_H, HOLDER_POS.z);
      P.headFollow = 0.78;
    } else {
      // Biological eye -> head -> hand lead!
      const lookDesk = su < 0.44;
      P.gaze.copy(lookDesk ? curDeskPos : new V3(HOLDER_POS.x, deskTop + HOLDER_H + 0.02, HOLDER_POS.z));
      P.headFollow = su < 0.08 ? 0.54 : 0.78;

      if (withNudge && su < 0.34) {
        // Reach to pen outer edge and gently roll it 2cm closer with index fingertip
        const touchPt = curDeskPos.clone().add(new V3(0.008, 0.004, 0.006));
        if (su < 0.16) {
          const rk = ease.reach(su / 0.16);
          P.R.pos.lerpVectors(prevTarget, touchPt, rk);
          P.R.pos.y += 0.042 * bell(rk);
        } else {
          P.R.pos.copy(touchPt);
        }
        P.R.eff = 'tip';
        P.R.a1 = 'f'; P.R.d1.set(0.38, -0.34, 0.86).normalize();
        P.R.a2 = 'p'; P.R.d2.set(0.22, -0.92, -0.32).normalize();
        P.R.pole.set(-0.44, -0.72, -0.53);
        P.R.grip = 'point';
        P.R.hl = 0.024;

        const rollDist = curDeskPos.distanceTo(new V3(sc0.x, sc0.y, sc0.z));
        penObj.mesh.visible = true;
        penObj.mesh.position.copy(curDeskPos);
        penObj.mesh.quaternion.copy(prop.flatQuatForYaw(sc0.yaw, -rollDist / PEN_R));
      } else if (su < 0.44) {
        // Approach & establish exact thumb+index+middle pinch on the pen barrel (`<= 6mm` contact error!)
        const subStart = withNudge ? 0.34 : 0.0;
        const rk = ease.reach((su - subStart) / (0.44 - subStart));
        const penAxis = new V3(Math.sin(sc0.yaw), 0, Math.cos(sc0.yaw)).normalize();
        const barrelGripPt = curDeskPos.clone().addScaledVector(penAxis, 0.030).add(new V3(0, 0.003, 0));
        if (withNudge) {
          P.R.pos.copy(barrelGripPt);
        } else {
          P.R.pos.lerpVectors(prevTarget, barrelGripPt, rk);
          P.R.pos.y += 0.055 * bell(rk);
        }
        P.R.eff = 'volumeGrip';
        P.R.a1 = 'f'; P.R.d1.set(0.42, -0.32, 0.85).normalize();
        P.R.a2 = 'p'; P.R.d2.set(0.32, -0.88, -0.34).normalize();
        P.R.pole.set(-0.44, -0.72, -0.53);
        P.R.grip = rk > 0.45 ? 'pinch' : 'relaxed';
        P.R.hl = 0.022;

        penObj.mesh.visible = true;
        penObj.mesh.position.copy(curDeskPos);
        penObj.mesh.quaternion.copy(prop.flatQuatForYaw(sc0.yaw, withNudge ? -0.020 / PEN_R : 0));
      } else if (su < 0.78) {
        // Lift pen cleanly ABOVE holder rim (penTip.y >= deskTop + HOLDER_H + 0.052m) while rotating barrel vertical!
        const lk = quintic((su - 0.44) / 0.34);
        const penAxis = new V3(Math.sin(sc0.yaw), 0, Math.cos(sc0.yaw)).normalize();
        const barrelGripPt = curDeskPos.clone().addScaledVector(penAxis, 0.030).add(new V3(0, 0.003, 0));

        const pinchPos = barrelGripPt.clone().lerp(slotRimApex, lk);
        // High clearance arc so pen tip clears rim long before approaching holder radius!
        pinchPos.y = Math.max(pinchPos.y, mix(barrelGripPt.y, slotRimApex.y, ease.out2(lk)) + 0.036 * bell(lk));

        P.R.pos.copy(pinchPos);
        P.R.eff = 'volumeGrip';
        P.R.a1 = 'f';
        P.R.d1.lerpVectors(new V3(0.42, -0.32, 0.85), new V3(0.52, -0.12, 0.84), lk).normalize();
        P.R.a2 = 'p';
        P.R.d2.lerpVectors(new V3(0.32, -0.88, -0.34), new V3(0.45, -0.78, -0.42), lk).normalize();
        P.R.pole.set(-0.44, -0.72, -0.53);
        P.R.grip = 'pinch';
        P.R.hl = 0.024;

        const flatQ = prop.flatQuatForYaw(sc0.yaw, withNudge ? -0.020 / PEN_R : 0);
        const vertQ = new Q().setFromEuler(new THREE.Euler(spec.leanZ * 0.3, spec.yaw, spec.leanX * 0.3));
        // Rotate vertical early (`lk^0.75`) so lower tip clears the outer cylinder wall cleanly!
        const penQ = flatQ.clone().slerp(vertQ, ease.out(lk));
        const livePinch = measureHandEffectorWorld(rig, 'R', 'pinch', new V3());
        const anchor = livePinch.distanceTo(pinchPos) < 0.04 ? livePinch : pinchPos;
        const gripOff = new V3(0, 0.030, 0).applyQuaternion(penQ);
        penObj.mesh.visible = true;
        penObj.mesh.position.copy(anchor).sub(gripOff);
        penObj.mesh.quaternion.copy(penQ);
      } else {
        // Vertically aligned inside `r <= HOLDER_R * 0.68`: lower smoothly straight into slot `idx`!
        const ik = quintic((su - 0.78) / 0.22);
        const pinchPos = slotRimApex.clone().lerp(slotInsertPinch, ik);
        P.R.pos.copy(pinchPos);
        P.R.eff = 'volumeGrip';
        P.R.a1 = 'f'; P.R.d1.set(0.52, -0.12, 0.84).normalize();
        P.R.a2 = 'p'; P.R.d2.set(0.45, -0.78, -0.42).normalize();
        P.R.pole.set(-0.44, -0.72, -0.53);
        P.R.grip = ik > 0.88 ? 'open_palm' : 'pinch';
        P.R.hl = 0.024;

        const vertQ = new Q().setFromEuler(new THREE.Euler(spec.leanZ * 0.3, spec.yaw, spec.leanX * 0.3));
        const slotQ = new Q().setFromEuler(new THREE.Euler(spec.leanZ, spec.yaw, spec.leanX));
        const penQ = vertQ.clone().slerp(slotQ, ik);
        const { pos: exactSlotPos } = prop.slotInsideTransform(idx, 0);
        const apexPenPos = slotRimApex.clone().sub(new V3(0, 0.030, 0));
        penObj.mesh.visible = true;
        penObj.mesh.position.lerpVectors(apexPenPos, exactSlotPos, ik);
        penObj.mesh.quaternion.copy(penQ);
        penObj.inHolder = ik >= 0.94;
      }
    }

    if (su >= 0.95 && !stateMem[`inserted_${idx}`]) {
      stateMem[`inserted_${idx}`] = true;
      prop.placePenInSlot(idx, 0);
      stateMem.lastRightTarget = slotRimApex.clone();
      emitCue?.(`pen_inserted_${idx}`, { phase: 'pen_inserted', index: idx });
    }
  };

  // Keep already-inserted pens locked inside their upright holder slots
  for (let i = 0; i < 5; i++) {
    if (stateMem[`inserted_${i}`] && u >= 0.15) {
      prop.placePenInSlot(i, 0);
    }
  }

  // --- 2. Right Hand 1-by-1 Pen Insertion Schedule ---
  if (u < 0.18) {
    // Beat 1B: While/right after left hand uprights holder, right hand inserts Pen 0 (`hero_old_pen`)
    if (u < 0.07) {
      // Wait smoothly while holder tips past 45° upright
      const waitPt = hadHeroInHand
        ? new V3(-0.04, deskTop + 0.085, Math.min(0.54, cfg.desk.front - 0.08))
        : new V3(0.02, deskTop + 0.055, 0.38);
      P.R.pos.copy(waitPt);
      P.R.eff = 'volumeGrip';
      P.R.grip = hadHeroInHand ? 'pinch' : 'relaxed';
      P.R.hl = 0.05;
      if (hadHeroInHand) {
        prop.pens[0].mesh.visible = true;
        prop.pens[0].mesh.position.copy(waitPt).add(new V3(0, 0.01, 0));
      }
    } else {
      const su0 = (u - 0.07) / 0.11;
      driveSinglePenInsert(0, su0, { fromInHand: hadHeroInHand || prop.heroOffscreen, withNudge: false });
    }
  } else if (u < 0.78) {
    // Ensure pen 0 committed
    if (!stateMem.inserted_0) {
      stateMem.inserted_0 = true;
      prop.placePenInSlot(0, 0);
      stateMem.lastRightTarget = new V3(HOLDER_POS.x, deskTop + HOLDER_H + 0.14, HOLDER_POS.z);
      emitCue?.('pen_inserted_0', { phase: 'pen_inserted', index: 0 });
    }
    // Pens 1..4 ONE BY ONE (`0.15` normalized window = ~1.29s each!)
    const seg = (u - 0.18) / 0.60; // 0..1 across 4 pens
    const slotOffset = Math.min(3, Math.floor(seg * 4));
    const penIdx = 1 + slotOffset;
    for (let done = 1; done < penIdx; done++) {
      if (!stateMem[`inserted_${done}`]) {
        stateMem[`inserted_${done}`] = true;
        prop.placePenInSlot(done, 0);
        emitCue?.(`pen_inserted_${done}`, { phase: 'pen_inserted', index: done });
      }
    }
    const localSu = clamp((seg * 4) - slotOffset, 0, 1);
    driveSinglePenInsert(penIdx, localSu, { fromInHand: false, withNudge: penIdx === 1 });
  } else if (u < 0.87) {
    // Ensure all 5 pens committed in holder, then right open palm lightly pats pen tops twice!
    for (let i = 0; i < 5; i++) {
      if (!stateMem[`inserted_${i}`]) {
        stateMem[`inserted_${i}`] = true;
        prop.placePenInSlot(i, 0);
        emitCue?.(`pen_inserted_${i}`, { phase: 'pen_inserted', index: i });
      }
    }
    const pu = (u - 0.78) / 0.09;
    const twoPats = Math.abs(Math.sin(pu * Math.PI * 2));
    const patY = deskTop + PEN_L + 0.022 - 0.012 * twoPats;
    P.R.pos.set(HOLDER_POS.x, patY, HOLDER_POS.z);
    P.R.eff = 'palm';
    P.R.a1 = 'f'; P.R.d1.set(0.45, -0.08, 0.89).normalize();
    P.R.a2 = 'p'; P.R.d2.set(0, -1, 0);
    P.R.pole.set(-0.44, -0.72, -0.53);
    P.R.grip = 'open_palm';
    P.R.hl = 0.035;
    P.gaze.set(HOLDER_POS.x, deskTop + PEN_L, HOLDER_POS.z);
    emitCue?.('pat_pen_tops', { phase: 'pat_pen_tops' });
  } else {
    // Beat 3: Both open palms smooth outward across notebook pages (`y = nb.top + 0.018`) + relieved exhale!
    prop.state = 'upright';
    prop.heroOffscreen = false;
    prop.heroCaughtInHand = false;
    const su = (u - 0.87) / 0.13;
    const sweep = quintic(su) * 0.12;
    const exhale = bell(su);

    P.lean.x += 0.03 * exhale;
    P.shL.x += 0.025 * Math.sin(Math.PI * Math.min(1, su * 2));
    P.shR.x += 0.025 * Math.sin(Math.PI * Math.min(1, su * 2));

    handFlat(P.L, new V3(nb.x + 0.030 + sweep, nb.top + 0.018, nb.z + 0.015), 'L');
    handFlat(P.R, new V3(nb.x - 0.030 - sweep, nb.top + 0.018, nb.z + 0.015), 'R');
    P.L.grip = 'open_palm';
    P.R.grip = 'open_palm';
    P.L.hl = 0.042;
    P.R.hl = 0.042;

    P.gaze.set(nb.x, nb.top, nb.z);
    P.headFollow = 0.74;
    P.expr.relaxed = Math.max(P.expr.relaxed, 0.26 * exhale);
    emitCue?.('smooth_notebook', { phase: 'smooth_notebook' });
  }
}

// -----------------------------------------------------------------------------
// A03: `upright_holder_pick_one_by_one`
// -----------------------------------------------------------------------------
export const uprightHolderPickOneByOne = {
  name: 'upright_holder_pick_one_by_one',
  zh: '左手扶正倒下的笔筒并轻扶筒壁，右手将散落在桌面的每一支笔逐一捏起、抬过筒口垂直插回笔筒，拍平笔尾后双手抚平书页',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'none',
  interruptible: false,
  dur: () => 8.6,
  init(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    // If launched directly in isolation for preview/audit when upright, seed a realistic tipped_scattered state unless opts.keepUpright is set
    if (prop.state === 'upright' && !c.opts?.keepUpright) {
      prop.commitTippedScattered({ spillHeroOffscreen: false });
      prop.heroCaughtInHand = true;
    }
    c.inst.params._wasTipped = prop.state === 'tipped_scattered';
    c.inst.params._hadHeroInHand = Boolean(prop.heroCaughtInHand);
    c.inst.params._pickupMem = {};
  },
  run(c) {
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.P.penHeld = 0;

    const firedSet = c.inst.fired;
    drivePenHolderTidyOrPickup({
      rig: c.rig,
      cfg: c.cfg,
      P: c.P,
      t: c.t,
      dur: c.dur,
      wasInitiallyTipped: Boolean(c.inst.params._wasTipped),
      hadHeroInHand: Boolean(c.inst.params._hadHeroInHand),
      stateMem: c.inst.params._pickupMem,
      emitCue(key, payload) {
        const k = `cue_${key}`;
        if (!firedSet.has(k)) {
          firedSet.add(k);
          c.perf.emit('motionCue', payload);
        }
      },
    });
  },
  end(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = c.rig._sharedPenHolderProp;
    if (prop && (c.completed || c.t > c.dur * 0.78)) {
      prop.resetUpright();
    }
    c.perf.penInHand = true;
  },
};

// -----------------------------------------------------------------------------
// A04: `uncaught_pen_fade_to_blackout`
// From cupped-hands wait, eye crescent relaxes first, mouth smile fades linearly to 0 over 2.2s,
// eye state shifts `daily -> gaze`, hands withdraw slowly beneath desk, emits `blackout_reset_pen`
// and resets `PenHolderProp` upright.
// -----------------------------------------------------------------------------
export const uncaughtPenFadeToBlackout = {
  name: 'uncaught_pen_fade_to_blackout',
  zh: '迟迟没等到递回的笔，弯眼笑意先散去，嘴角微笑在2.2秒内线性归零转为凝视，双手缓缓撤回桌下并重置笔筒',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'none',
  interruptible: false,
  dur: () => 3.5,
  init(c) {
    ensurePenHolderProp(c.rig, c.cfg);
    clearCustomMorphs(c.rig, SUITE_MORPHS);
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    const frontZ = Math.min(0.64, cfg.desk.front - 0.025);
    const rearZ = cfg.desk.front - cfg.desk.depth;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    // 1. Eye crescent (`Fcl_EYE_Joy` 0.28 -> 0) relaxes FIRST (`0.0 .. 0.65s`)
    const eyeCrescent = 0.28 * (1 - clamp(t / 0.65, 0, 1));
    rig.setMorph('Fcl_EYE_Joy', eyeCrescent);

    // 2. Mouth smile (`happy` 0.24 -> 0) fades LINEARLY to 0 over 2.2s (`0.20 .. 2.40s`)
    const smileFactor = 1 - clamp((t - 0.20) / 2.20, 0, 1);
    P.expr.happy = 0.24 * smileFactor;

    // 3. Eye state shifts `daily -> gaze` (`0.75 .. 2.20s`), blinking ceases
    const gazeShift = quintic(clamp((t - 0.75) / 1.45, 0, 1));
    if (gazeShift > 0.25) {
      P.blink = false;
      P.fixate = 'lock';
    }
    rig.setMorph('Momo_EYELID_Aloof_L', 0.24 * gazeShift);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.24 * gazeShift);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.16 * gazeShift);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.16 * gazeShift);

    // 4. Hands hold cupped wait, then withdraw slowly back & down behind rear desk edge onto lap (zero desk clip!)
    const withdrawU = quintic(clamp((t - 1.45) / 1.75, 0, 1));
    P.lean.x += 0.11 * (1 - withdrawU);

    const cupL = new V3(0.046, deskTop + 0.0615, frontZ);
    const cupR = new V3(-0.046, deskTop + 0.0545, frontZ - 0.004);
    const rearClearL = new V3(0.11, deskTop + 0.042, rearZ - 0.035);
    const rearClearR = new V3(-0.11, deskTop + 0.042, rearZ - 0.035);
    const lapL = new V3(0.115, deskTop - 0.055, rearZ - 0.065);
    const lapR = new V3(-0.115, deskTop - 0.055, rearZ - 0.065);

    for (const [side, sgn, cPt, rPt, lPt] of [
      ['L', 1, cupL, rearClearL, lapL],
      ['R', -1, cupR, rearClearR, lapR],
    ]) {
      const h = P[side];
      if (withdrawU < 0.68) {
        const u1 = withdrawU / 0.68;
        h.pos.lerpVectors(cPt, rPt, u1);
      } else {
        const u2 = (withdrawU - 0.68) / 0.32;
        h.pos.lerpVectors(rPt, lPt, u2);
      }
      h.eff = 'palm';
      h.a1 = 'f'; h.d1.set(-0.12 * sgn, mix(0.08, -0.25, withdrawU), 0.96).normalize();
      h.a2 = 'p'; h.d2.set(-0.22 * sgn, mix(0.91, -0.85, withdrawU), 0.25).normalize();
      h.pole.set(0.38 * sgn, -0.76, -0.52);
      h.grip = withdrawU < 0.4 ? 'cup' : 'relaxed';
      h.hl = 0.075;
    }

    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.72;

    c.at(dur - 0.22, () => {
      const prop = ensurePenHolderProp(rig, cfg);
      prop.resetUpright();
      c.perf.emit('motionCue', { phase: 'blackout_reset_pen' });
    });
  },
  end(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = c.rig._sharedPenHolderProp;
    if (prop) prop.resetUpright();
  },
};

// -----------------------------------------------------------------------------
// A05: `startle_knock_holder_scramble`
// Startled jolt accidentally knocks over pen holder -> hurriedly places both open palms onto desk
// surface (`[-2mm, +3mm]`) to stop rolling pens with cute embarrassed lip-press (`Fcl_MTH_Close`)
// and slight shoulder tuck, ready to chain into `upright_holder_pick_one_by_one`.
// -----------------------------------------------------------------------------
export const startleKnockHolderScramble = {
  name: 'startle_knock_holder_scramble',
  zh: '吓了一跳手肘碰倒笔筒，慌忙双手张开手掌按住桌面拦住滚动的笔，抿紧嘴唇微缩肩一脸窘迫',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'none',
  interruptible: false,
  dur: () => 3.5,
  init(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    if (prop.state !== 'upright') prop.resetUpright();
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    const prop = ensurePenHolderProp(rig, cfg);
    const restTilt = prop.restTiltAngle();

    // Startle jolt (0.08..0.46s) -> knocks holder at t = 0.28s -> pens roll until hands press down at t = 1.05s (`stopAtProgress = 0.68`)
    const jolt = c.env4(0.05, 0.16, 0.28, 0.54, ease.out, ease.io);
    P.hip.y += 0.016 * jolt;
    P.lean.x -= 0.06 * jolt;

    let tilt = 0;
    let slide = 0;
    if (t >= 0.26 && t < 0.66) {
      const u = (t - 0.26) / 0.40;
      tilt = restTilt * ease.in2(u);
      slide = 0.010 * u;
    } else if (t >= 0.66) {
      tilt = restTilt;
      slide = 0.012;
    }

    const stopRoll = t >= 1.12 ? 0.72 : null;
    prop.updateSpillAnimation({
      tiltRad: tilt,
      slideDist: slide,
      elapsedAfterSpill: t - 0.44,
      spillHeroOffscreen: false,
      stopAtProgress: stopRoll,
    });

    const fromL = c.saved('fromL', () => P.L.pos.clone());
    const fromR = c.saved('fromR', () => P.R.pos.clone());
    const bumpL = new V3(0.295, deskTop + 0.085, 0.485);

    // Exact palm contact targets on notebook/desk surface (rig._arm places palm bone offset 0.014m so palm pad touches within [-1mm, +2mm]!)
    const pressLX = 0.145, pressLZ = 0.465;
    const pressRX = -0.025, pressRZ = 0.435;
    const surfL = deskSurfaceY(cfg, pressLX, pressLZ);
    const surfR = deskSurfaceY(cfg, pressRX, pressRZ);
    const pressL = new V3(pressLX, surfL + 0.0155, pressLZ);
    const pressR = new V3(pressRX, surfR + 0.0155, pressRZ);

    if (t < 0.42) {
      const u = ease.out(t / 0.42);
      P.L.pos.lerpVectors(fromL, bumpL, u);
      P.R.pos.copy(fromR).add(new V3(0, 0.03 * jolt, 0));
      P.L.eff = 'wrist';
      P.L.grip = 'open_palm';
      P.R.grip = 'open_palm';
    } else if (t < 2.75) {
      const u = quintic(clamp((t - 0.42) / 0.56, 0, 1));
      P.L.pos.lerpVectors(bumpL, pressL, u);
      P.L.pos.y += 0.038 * bell(u);
      P.R.pos.lerpVectors(fromR, pressR, u);
      P.R.pos.y += 0.038 * bell(u);

      for (const [side, sgn, pt] of [['L', 1, pressL], ['R', -1, pressR]]) {
        if (u > 0.92) P[side].pos.copy(pt);
        handFlat(P[side], P[side].pos, side);
        P[side].grip = 'open_palm';
        P[side].pole.set(0.42 * sgn, -0.72, -0.54);
        P[side].hl = 0.028;
      }
      P.lean.x += 0.16 * u;
    } else {
      const u = quintic((t - 2.75) / (dur - 2.75));
      handFlat(P.L, pressL.clone().lerp(c.nbPt(0.11, -0.07, 0.02), u), 'L');
      handFlat(P.R, pressR.clone().lerp(c.nbPt(-0.10, -0.06, 0.02), u), 'R');
      P.L.grip = 'relaxed';
      P.R.grip = 'relaxed';
      P.lean.x += 0.16 * (1 - u);
    }

    // Cute embarrassed lip-press (`Fcl_MTH_Close`) + slight shoulder tuck (<= 7.2° clavicle!)
    const startleFace = c.env4(0.05, 0.18, 0.55, 0.95, ease.out, ease.io);
    const shyFace = c.env4(0.68, 1.05, 2.85, dur, ease.io, ease.io);
    rig.setMorph('Fcl_BRW_Surprised', 0.36 * startleFace);
    rig.setMorph('Fcl_MTH_Close', 0.40 * shyFace);
    rig.setMorph('Fcl_BRW_Sorrow', 0.20 * shyFace);
    P.shL.x += 0.058 * shyFace;
    P.shR.x += 0.058 * shyFace;

    P.gaze.set(0.06, deskTop + 0.015, 0.45);
    P.headFollow = 0.78;
    P.head.x += 0.11 * shyFace;

    c.emit(0.10, 'motionCue', { phase: 'startle_jolt' });
    c.emit(0.66, 'motionCue', { phase: 'holder_hit' });
    c.emit(1.05, 'motionCue', { phase: 'scramble_stop_pens' });
  },
  end(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = c.rig._sharedPenHolderProp;
    if (prop) prop.commitTippedScattered({ spillHeroOffscreen: false, stopAtProgress: 0.72 });
  },
};

// -----------------------------------------------------------------------------
// A07: `reconnect_cold_snatch_insert`
// Cold unblinking single right-hand snatch of returned pen (zero smile, zero warm lean,
// `anomaly` eye lock) and firm vertical slam back into upright holder.
// -----------------------------------------------------------------------------
export const reconnectColdSnatchInsert = {
  name: 'reconnect_cold_snatch_insert',
  zh: '重连后毫无笑意不眨眼死盯镜头，单用右手冷漠一把夺过递回的旧笔，直上直下重重插回笔筒',
  group: 'director',
  layer: 'body',
  hands: 'R',
  pen: 'none',
  interruptible: false,
  dur: () => 2.9,
  init(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    if (prop.state !== 'upright') {
      prop.resetUpright();
    }
    prop.pens[0].mesh.visible = false;
    prop.pens[0].inHolder = false;
    prop.heroOffscreen = true;
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    const frontZ = Math.min(0.62, cfg.desk.front - 0.04);
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    const prop = ensurePenHolderProp(rig, cfg);
    const hero = prop.pens[0];
    const spec = hero.spec;

    // 100% cold deadpan camera lock — zero smile, zero warm lean forward (only rigid minimal torso turn needed for holder reach)
    applyAnomalyEyeLock(rig, P, 1.0, 0.0);
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.85;
    P.still = 0.75;

    const snatchPt = new V3(0.04, deskTop + 0.115, frontZ);
    const rimApex = new V3(HOLDER_POS.x + spec.slotX * 0.5, deskTop + HOLDER_H + 0.052 + (PEN_L * 0.5 + 0.030), HOLDER_POS.z + spec.slotZ * 0.5);
    const slotPinch = new V3(HOLDER_POS.x + spec.slotX, deskTop + PEN_L * 0.5 + 0.006 + 0.030, HOLDER_POS.z + spec.slotZ);
    const fromR = c.saved('fromR', () => P.R.pos.clone());
    const endR = c.nbPt(-0.10, -0.06, 0.022);

    // Subtle rigid shoulder turn only during holder insertion (1.05..2.25s) so arm reaches (0.30, 0.49) without warm forward lean
    const turnW = c.env4(0.95, 1.35, 2.05, 2.55, ease.io, ease.io);
    P.hip.set(0.035 * turnW, 0, 0.040 * turnW);
    P.lean.y += 0.28 * turnW;
    P.shR.y += 0.16 * turnW;

    if (t < 0.58) {
      // Fast cold right-hand snatch forward
      const u = ease.out(t / 0.58);
      P.R.pos.lerpVectors(fromR, snatchPt, u);
      P.R.eff = 'volumeGrip';
      P.R.a1 = 'f'; P.R.d1.set(0.18, -0.10, 0.98).normalize();
      P.R.a2 = 'p'; P.R.d2.set(0.65, -0.68, -0.32).normalize();
      P.R.grip = u > 0.72 ? 'pinch' : 'open_palm';
      P.R.hl = 0.020;

      hero.mesh.visible = t > 0.18;
      hero.mesh.position.copy(snatchPt).sub(new V3(0, 0.030, 0));
      hero.mesh.quaternion.identity();
    } else if (t < 1.52) {
      // Lift cleanly above holder rim
      const u = quintic((t - 0.58) / 0.94);
      const pos = snatchPt.clone().lerp(rimApex, u);
      pos.y += 0.028 * bell(u);
      P.R.pos.copy(pos);
      P.R.eff = 'volumeGrip';
      P.R.a1 = 'f'; P.R.d1.set(0.48, -0.12, 0.87).normalize();
      P.R.a2 = 'p'; P.R.d2.set(0.45, -0.78, -0.42).normalize();
      P.R.grip = 'pinch';
      P.R.hl = 0.022;

      hero.mesh.visible = true;
      hero.mesh.position.copy(pos).sub(new V3(0, 0.030, 0));
      hero.mesh.quaternion.identity();
    } else if (t < 2.02) {
      // Firm vertical slam straight down into slot 0!
      const u = ease.in2((t - 1.52) / 0.50);
      const pos = rimApex.clone().lerp(slotPinch, u);
      P.R.pos.copy(pos);
      P.R.eff = 'volumeGrip';
      P.R.a1 = 'f'; P.R.d1.set(0.50, -0.12, 0.85).normalize();
      P.R.a2 = 'p'; P.R.d2.set(0.45, -0.78, -0.42).normalize();
      P.R.grip = u > 0.9 ? 'open_palm' : 'pinch';
      P.R.hl = 0.018;

      const { pos: exactSlot, quat: exactQ } = prop.slotInsideTransform(0, 0);
      hero.mesh.visible = true;
      hero.mesh.position.lerpVectors(rimApex.clone().sub(new V3(0, 0.030, 0)), exactSlot, u);
      hero.mesh.quaternion.copy(exactQ);
    } else {
      prop.placePenInSlot(0, 0);
      prop.heroOffscreen = false;
      const u = quintic((t - 2.02) / (dur - 2.02));
      const liftClear = rimApex.clone().lerp(endR, u);
      P.R.pos.copy(liftClear);
      P.R.eff = 'palm';
      P.R.a1 = 'f'; P.R.d1.set(0.22, -0.08, 0.97).normalize();
      P.R.a2 = 'p'; P.R.d2.set(0, -1, 0);
      P.R.grip = 'relaxed';
      P.R.hl = 0.055;
    }
    P.R.pole.set(-0.44, -0.72, -0.53);

    c.emit(0.52, 'motionCue', { phase: 'cold_snatch' });
    c.emit(1.98, 'motionCue', { phase: 'pen_inserted', index: 0 });
  },
  end(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = c.rig._sharedPenHolderProp;
    if (prop) prop.resetUpright();
  },
};

// -----------------------------------------------------------------------------
// A08: `provoke_fake_drop_pen_refuse`
// Pinches `hero_old_pen` out of upright holder, holds poised beyond front desk edge (`z = 0.74`)
// staring unblinkingly (`anomaly`), opens thumb/index halfway as if dropping, then snaps fingers
// shut and puts it firmly back into holder.
// -----------------------------------------------------------------------------
export const provokeFakeDropPenRefuse = {
  name: 'provoke_fake_drop_pen_refuse',
  zh: '不眨眼死盯镜头，从笔筒捏出旧圆珠笔悬在桌沿外侧半松开手指假装要丢掉，随即猛地捏紧收回重重插回笔筒',
  group: 'director',
  layer: 'body',
  hands: 'R',
  pen: 'none',
  interruptible: false,
  dur: () => 4.2,
  init(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    prop.resetUpright();
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    const edgeZ = Math.min(0.74, cfg.desk.front + 0.01);
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    const prop = ensurePenHolderProp(rig, cfg);
    const hero = prop.pens[0];
    const spec = hero.spec;

    applyAnomalyEyeLock(rig, P, 1.0, 0.22);
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.85;
    P.still = 0.70;

    const slotPinch = new V3(HOLDER_POS.x + spec.slotX, deskTop + PEN_L * 0.5 + 0.006 + 0.030, HOLDER_POS.z + spec.slotZ);
    const rimApex = new V3(HOLDER_POS.x + spec.slotX * 0.5, deskTop + HOLDER_H + 0.052 + (PEN_L * 0.5 + 0.030), HOLDER_POS.z + spec.slotZ * 0.5);
    const edgePoise = new V3(0.06, deskTop + 0.145, edgeZ);
    const fromR = c.saved('fromR', () => P.R.pos.clone());
    const endR = c.nbPt(-0.10, -0.06, 0.022);

    // Torso reach envelope when accessing holder at start (0.15..1.20s) & end (2.80..3.85s) or reaching front edge (z=0.74)
    const holderTurn = c.env4(0.10, 0.45, 0.95, 1.35, ease.io, ease.io) + c.env4(2.75, 3.05, 3.65, 4.00, ease.io, ease.io);
    const edgeReach = c.env4(1.05, 1.45, 2.75, 3.10, ease.io, ease.io);
    P.hip.set(0.035 * holderTurn, 0, 0.045 * Math.max(holderTurn, edgeReach));
    P.lean.x += 0.20 * edgeReach + 0.14 * holderTurn;
    P.lean.y += 0.28 * holderTurn;
    P.shR.y += 0.16 * Math.max(holderTurn, edgeReach);

    if (t < 0.48) {
      // Reach to hero pen in upright holder
      const u = ease.reach(t / 0.48);
      P.R.pos.lerpVectors(fromR, slotPinch, u);
      P.R.pos.y += 0.045 * bell(u);
      P.R.eff = 'volumeGrip';
      P.R.grip = u > 0.6 ? 'pinch' : 'relaxed';
      prop.placePenInSlot(0, 0);
    } else if (t < 0.92) {
      // Extract vertically cleanly above rim
      const u = quintic((t - 0.48) / 0.44);
      const pos = slotPinch.clone().lerp(rimApex, u);
      P.R.pos.copy(pos);
      P.R.eff = 'volumeGrip';
      P.R.grip = 'pinch';
      hero.mesh.position.copy(pos).sub(new V3(0, 0.030, 0));
      hero.mesh.quaternion.identity();
      hero.inHolder = false;
    } else if (t < 1.62) {
      // Carry forward and poise beyond front desk edge (`z = 0.74`)
      const u = quintic((t - 0.92) / 0.70);
      const pos = rimApex.clone().lerp(edgePoise, u);
      P.R.pos.copy(pos);
      P.R.eff = 'volumeGrip';
      P.R.grip = 'pinch';
      hero.mesh.position.copy(pos).sub(new V3(0, 0.030, 0));
      hero.mesh.quaternion.identity();
    } else if (t < 2.52) {
      // Fake drop: slowly open thumb & index halfway (`gmix = 0.54`), pen slips 1.4cm downward!
      const u = clamp((t - 1.62) / 0.90, 0, 1);
      const halfOpen = quintic(u);
      P.R.pos.copy(edgePoise);
      P.R.eff = 'volumeGrip';
      P.R.grip = 'pinch';
      P.R.grip2 = 'open_palm';
      P.R.gmix = 0.54 * halfOpen;
      hero.mesh.position.copy(edgePoise).sub(new V3(0, 0.030 + 0.014 * halfOpen, 0));
      hero.mesh.quaternion.setFromEuler(new THREE.Euler(0.06 * halfOpen, 0, -0.08 * halfOpen));
    } else if (t < 2.82) {
      // Snap fingers shut refusing to drop!
      const u = ease.out((t - 2.52) / 0.30);
      P.R.pos.copy(edgePoise);
      P.R.pos.y += 0.008 * bell(u);
      P.R.eff = 'volumeGrip';
      P.R.grip = 'pinch';
      P.R.grip2 = null;
      P.R.gmix = 0;
      hero.mesh.position.copy(P.R.pos).sub(new V3(0, 0.030, 0));
      hero.mesh.quaternion.identity();
    } else if (t < 3.42) {
      // Carry back above holder rim
      const u = quintic((t - 2.82) / 0.60);
      const pos = edgePoise.clone().lerp(rimApex, u);
      pos.y += 0.026 * bell(u);
      P.R.pos.copy(pos);
      P.R.eff = 'volumeGrip';
      P.R.grip = 'pinch';
      hero.mesh.position.copy(pos).sub(new V3(0, 0.030, 0));
      hero.mesh.quaternion.identity();
    } else if (t < 3.78) {
      // Firmly insert vertically back into slot 0
      const u = ease.in2((t - 3.42) / 0.36);
      const pos = rimApex.clone().lerp(slotPinch, u);
      P.R.pos.copy(pos);
      P.R.eff = 'volumeGrip';
      P.R.grip = u > 0.9 ? 'open_palm' : 'pinch';
      const { pos: exactSlot, quat: exactQ } = prop.slotInsideTransform(0, 0);
      hero.mesh.position.lerpVectors(rimApex.clone().sub(new V3(0, 0.030, 0)), exactSlot, u);
      hero.mesh.quaternion.copy(exactQ);
    } else {
      prop.placePenInSlot(0, 0);
      const u = quintic((t - 3.78) / (dur - 3.78));
      P.R.pos.lerpVectors(rimApex, endR, u);
      P.R.eff = 'palm';
      P.R.grip = 'relaxed';
    }

    P.R.a1 = 'f'; P.R.d1.set(0.32, -0.14, 0.94).normalize();
    P.R.a2 = 'p'; P.R.d2.set(0.52, -0.74, -0.42).normalize();
    P.R.pole.set(-0.44, -0.72, -0.53);
    P.R.hl = 0.024;

    c.emit(1.58, 'motionCue', { phase: 'poised_over_edge' });
    c.emit(1.90, 'motionCue', { phase: 'fake_drop_half_open' });
    c.emit(2.54, 'motionCue', { phase: 'snap_catch_refuse' });
    c.emit(3.75, 'motionCue', { phase: 'pen_inserted', index: 0 });
  },
  end(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = c.rig._sharedPenHolderProp;
    if (prop) prop.resetUpright();
  },
};

export const PEN_HOLDER_SUITE_CLIPS = [
  act1ReturnKnockHolderSpill,
  holdHandsOutWaitAndCatch,
  uprightHolderPickOneByOne,
  uncaughtPenFadeToBlackout,
  startleKnockHolderScramble,
  reconnectColdSnatchInsert,
  provokeFakeDropPenRefuse,
];
