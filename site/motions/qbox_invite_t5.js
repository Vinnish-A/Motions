// QBox minigame invite level 5: every time thereafter.
// Sequence: stop writing & lay pen flat on notebook -> slide chair slightly back (keeping
// deskEdge wardrobe clipping active in the seated zone) while bracing palms beside notebook
// -> push off palms to half-stand naturally BEHIND the desk (pelvis & legs stay 100% behind
// rear = 0.030 m with sneakers planted on the floor, never climbing onto the tabletop) while
// hinging hips forward and arching chest into a graceful feminine line (ucPitch ~ 0.29 rad,
// collarline & button placket visible, elbows propped solidly on the desk, ten slender
// fingers layered beneath her chin without mesh intersection, closed mouth visible) as
// scene.js's built-in _ibCameraDeltaZ (-0.36 m) smoothly draws into the half-screen eerie
// close-up (~2.5 s) -> emit invite_ready at 2.5 s -> infinite hold until control.release ->
// unclasp to brace palms on desk, sit smoothly back into chair behind desk while camera &
// seated deskEdge restore, pick up pen with right hand, resume writing (~2.05 s).
import { Euler, Quaternion, Vector3 } from 'three';
import { handFlat, handPen } from '../stage/actions.js';
import { ease, S1 } from '../stage/rig.js';

const ENTER_DUR = 2.5;
const TAIL_DUR = 2.05;
const DEFAULT_HOLD = 5.0;
const PUT_PEN_DUR = 0.36;
const BODY_HL = 0.055;
const CAM_DOLLY_Z = -0.36;

// Haunting, cool, eerie female-ghost close-up expression matching the approved Fig. 2
// temperament while staying solemn and uncanny for the final horror tier (zero goofy smile
// and zero upward eyeball sclera roll).
const FACE_MORPHS = [
  ['Momo_BRW_CalmFlat', 0.30],
  ['Fcl_BRW_Sorrow', 0.22],
  ['Momo_EYELID_Aloof_L', 0.32],
  ['Momo_EYELID_Aloof_R', 0.32],
  ['Fcl_EYE_Sorrow', 0.15],
  ['Momo_LOWERLID_Tight_L', 0.31],
  ['Momo_LOWERLID_Tight_R', 0.31],
  ['Fcl_EYE_HighlightHide', 0.99],
  ['Fcl_MTH_Small', 0.16],
  ['Fcl_MTH_Fun', 0.07],
  ['Fcl_MTH_Up', 0.03],
];

// Layered slender ten-finger cradle right beneath her chin tip (right hand cleanly layered
// in front of left hand with zero mesh intersection, keeping her closed lips visible).
const WRIST_L_LOCAL = new Vector3(0.054, -0.097, 0.076);
const WRIST_R_LOCAL = new Vector3(-0.054, -0.106, 0.124);

const CLASP_D1_L_LOC = new Vector3(-0.80, 0.44, -0.41).normalize();
const CLASP_D2_L_LOC = new Vector3(-0.35, -0.30, -0.887).normalize();
const CLASP_POLE_L = new Vector3(0.32, -0.96, 0.44);
const CLASP_FINGERS_L = [0.35, 0.14, 0.18, 0.22, 0.26];

const CLASP_D1_R_LOC = new Vector3(0.80, 0.42, -0.43).normalize();
const CLASP_D2_R_LOC = new Vector3(0.36, -0.40, -0.84).normalize();
const CLASP_POLE_R = new Vector3(-0.32, -0.96, 0.44);
const CLASP_FINGERS_R = [0.35, 0.18, 0.22, 0.26, 0.30];

const BRACE_POS_L = new Vector3(0.195, 1.036, 0.35);
const BRACE_POS_R = new Vector3(-0.185, 1.036, 0.35);
const BRACE_D1_L = new Vector3(-0.12, 0.02, 0.99).normalize();
const BRACE_D1_R = new Vector3(0.12, 0.02, 0.99).normalize();
const BRACE_D2 = new Vector3(0, -1, 0);
const BRACE_POLE_L = new Vector3(0.32, -0.62, -0.68);
const BRACE_POLE_R = new Vector3(-0.32, -0.62, -0.68);

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;
const arc = (k) => Math.sin(Math.PI * clamp(k, 0, 1));

function fallbackHold(opts) {
  if (opts?.hold == null) return DEFAULT_HOLD;
  const ms = Number(opts.hold);
  return Math.max(0.2, Number.isFinite(ms) ? ms / 1000 : DEFAULT_HOLD);
}

function applyFaceMorphs(rig, w) {
  const k = clamp(w, 0, 1);
  for (const [name, peak] of FACE_MORPHS) {
    rig.setMorph(name, peak * k);
  }
}

// Anatomically natural behind-the-desk forward lean over u in [0, 1]:
//   - Pelvis & legs NEVER climb onto or pass through the desk: worldHipZ stays at
//     -0.032 .. -0.014 m (strictly behind rear = 0.030 m), sneakers stay on the floor
//     with gentle natural ankle tiptoe as she rises ~7.5 cm from the chair to prop both
//     elbows on the desk.
//   - Hips hinge forward (+1.44 rad) while spine arches upward (netChestPitch = +0.29 rad)
//     so upperChest stays upright & feminine (collarline & placket visible, zero hunched
//     shoulders) and head glides smoothly along a level sightline (~1.38 -> 1.34 m).
function evalBehindDeskLean(u, deskTop, hipBase) {
  const kSlide = ease.io(clamp(u / 0.26, 0, 1));
  const kLean = ease.io(clamp((u - 0.18) / 0.82, 0, 1));
  const kCam = ease.io(clamp((u - 0.22) / 0.78, 0, 1));

  const chairZ = -0.20 * ease.io(clamp(u / 0.46, 0, 1));
  const worldHipX = 0.008 * kLean;
  const worldHipY = mix(hipBase.y, deskTop - 0.016, kLean);
  const worldHipZ = mix(hipBase.z, -0.032, kSlide) + (-0.014 - (-0.032)) * kLean;

  const hipPitch = 1.44 * kLean;
  const netChestPitch = 0.29 * kLean;
  const leanX = netChestPitch - hipPitch;
  const leanY = -0.018 * kLean;
  const leanZ = -0.032 * kLean;

  // Note: rest legs in rig.js are straight vertical standing legs (worldThigh = 0, worldShin = 0).
  const worldThigh = -0.05 * kLean;
  const worldShin = 0.09 * kLean;
  const footPitch = 0.40 * kLean;
  const camDeltaZ = CAM_DOLLY_Z * kCam;

  return {
    chairZ,
    hipOff: new Vector3(worldHipX - hipBase.x, worldHipY - hipBase.y, worldHipZ - hipBase.z),
    hipPitch,
    netChestPitch,
    lean: new Vector3(leanX, leanY, leanZ),
    worldThigh,
    worldShin,
    footPitch,
    camDeltaZ,
    kSlide,
    kLean,
    kCam,
  };
}

function applyHipsAndLegs(rig, savedHipsQ, savedLegs, smoothHipPitch, arcState, blendW = 1) {
  const w = clamp(blendW, 0, 1);
  const hips = rig.nb('hips');
  const hp = smoothHipPitch * w;
  if (hips && savedHipsQ) {
    const qHip = new Quaternion().setFromEuler(new Euler(hp, 0, 0, 'YXZ'));
    hips.quaternion.copy(savedHipsQ).slerp(qHip, w);
    hips.updateMatrixWorld(true);
  }
  if (!savedLegs) return;
  const ul = rig.nb('leftUpperLeg');
  const ur = rig.nb('rightUpperLeg');
  const ll = rig.nb('leftLowerLeg');
  const lr = rig.nb('rightLowerLeg');
  const fl = rig.nb('leftFoot');
  const fr = rig.nb('rightFoot');

  const legULocal = arcState.worldThigh * w - hp;
  const legLLocal = (arcState.worldShin - arcState.worldThigh) * w;
  const qUL = new Quaternion().setFromEuler(new Euler(legULocal, -0.035, -0.068, 'YXZ'));
  const qUR = new Quaternion().setFromEuler(new Euler(legULocal, 0.035, 0.068, 'YXZ'));
  const qLL = new Quaternion().setFromEuler(new Euler(legLLocal, 0, 0, 'YXZ'));
  const qLR = new Quaternion().setFromEuler(new Euler(legLLocal, 0, 0, 'YXZ'));
  const qFoot = new Quaternion().setFromEuler(new Euler(arcState.footPitch * w, 0, 0, 'YXZ'));

  const legBlend = clamp(arcState.kSlide * 1.2, 0, 1) * w;
  if (ul && savedLegs.ul) ul.quaternion.copy(savedLegs.ul).slerp(qUL, legBlend);
  if (ur && savedLegs.ur) ur.quaternion.copy(savedLegs.ur).slerp(qUR, legBlend);
  if (ll && savedLegs.ll) ll.quaternion.copy(savedLegs.ll).slerp(qLL, legBlend);
  if (lr && savedLegs.lr) lr.quaternion.copy(savedLegs.lr).slerp(qLR, legBlend);
  if (fl && savedLegs.fl) fl.quaternion.copy(savedLegs.fl).slerp(qFoot, legBlend);
  if (fr && savedLegs.fr) fr.quaternion.copy(savedLegs.fr).slerp(qFoot, legBlend);
}

export default {
  name: 'qbox_invite_t5',
  zh: '凑到镜头前',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'need',
  interruptible: true,
  dur: (_r, opts) => (opts?.control ? 1e6 : ENTER_DUR + fallbackHold(opts) + TAIL_DUR),

  init(c) {
    if (c.perf.layers?.head) c.perf._stop('head', false);
    const { rig } = c;
    const handL = rig.nb('leftHand');
    const handR = rig.nb('rightHand');
    const qL = handL ? handL.getWorldQuaternion(new Quaternion()) : new Quaternion();
    const qR = handR ? handR.getWorldQuaternion(new Quaternion()) : new Quaternion();
    const prevHairBack = c.perf.hooks?._qbi5OrigHairBack !== undefined
      ? c.perf.hooks._qbi5OrigHairBack
      : c.perf.hooks?.hairBack;
    const prevPoseHook = rig.poseHook;

    const savedHipsQ = rig.nb('hips')?.quaternion.clone() || new Quaternion();
    const savedLegs = {
      ul: rig.nb('leftUpperLeg')?.quaternion.clone() || null,
      ur: rig.nb('rightUpperLeg')?.quaternion.clone() || null,
      ll: rig.nb('leftLowerLeg')?.quaternion.clone() || null,
      lr: rig.nb('rightLowerLeg')?.quaternion.clone() || null,
      fl: rig.nb('leftFoot')?.quaternion.clone() || null,
      fr: rig.nb('rightFoot')?.quaternion.clone() || null,
    };

    const st = {
      prevHairBack,
      prevPoseHook,
      hairBackW: 0,
      savedHipsQ,
      savedLegs,
      prevHeadWorld: null,
      hipPitchS1: new S1(0),
      smoothHipPitch: 0,
      lastT: 0,
      startRTip: c.W.toWorld(c.W.cur),
      startLWrist: rig.effectorWorld('L', 'wrist'),
      startLD1: new Vector3(1, 0, 0).applyQuaternion(qL).normalize(),
      startLD2: new Vector3(0, -1, 0).applyQuaternion(qL).normalize(),
      startLPole: c.P.L.pole.clone(),
      afterPenRWrist: null,
      afterPenRD1: new Vector3(-1, 0, 0).applyQuaternion(qR).normalize(),
      afterPenRD2: new Vector3(0, -1, 0).applyQuaternion(qR).normalize(),
      afterPenRPole: c.P.R.pole.clone(),
      autoReleaseAt: c.opts?.control ? Infinity : ENTER_DUR + fallbackHold(c.opts),
      readyEmitted: false,
      releasing: false,
      releaseAt: null,
      relLWrist: null,
      relLD1: null,
      relLD2: null,
      relLPole: null,
      relRWrist: null,
      relRD1: null,
      relRD2: null,
      relRPole: null,
      relArcU: 0,
      relHauntK: 0,
      relPenHeld: 0,
      curArcU: 0,
      curHauntK: 0,
    };

    if (c.perf.hooks) {
      delete c.perf.hooks._qbi5OrigHairBack;
      c.perf.hooks.hairBack = (lc) => Math.max(prevHairBack ? prevHairBack(lc) : lc, st.hairBackW);
    }

    rig.poseHook = (dt, pose) => {
      if (prevPoseHook) prevPoseHook(dt, pose);
      const headNode = rig.nb('head');
      if (headNode) {
        const sb = rig.vrm?.springBoneManager;
        const hw = headNode.getWorldPosition(new Vector3());
        if (sb && st.prevHeadWorld) {
          const dx = hw.x - st.prevHeadWorld.x;
          const dy = hw.y - st.prevHeadWorld.y;
          const dz = hw.z - st.prevHeadWorld.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist > 1e-5 && dist < 0.14) {
            const ax = dx * 0.88;
            const ay = dy * 0.88;
            const az = dz * 0.88;
            for (const j of sb.joints) {
              if (j._currentTail) {
                j._currentTail.x += ax;
                j._currentTail.y += ay;
                j._currentTail.z += az;
              }
              if (j._prevTail) {
                j._prevTail.x += ax;
                j._prevTail.y += ay;
                j._prevTail.z += az;
              }
            }
          }
        }
        st.prevHeadWorld = hw;
      }
    };

    c.inst.params.qbi5 = st;
  },

  run(c) {
    if (c.perf.layers?.head) c.perf._stop('head', false);
    const { P, rig, perf, t } = c;
    const st = c.inst.params.qbi5;
    const stepDt = clamp(t - st.lastT, 1 / 240, 0.05);
    st.lastT = t;
    const cfg = c.env?.cfg || rig.cfg;
    const deskTop = cfg?.desk?.top ?? 1.0;
    const hipBase = rig.hipRest;
    const penRest = rig.penRest.pos;
    const baseCamPos = cfg?.camera?.pos ? new Vector3(...cfg.camera.pos) : c.look('camera');

    rig._allowNearFaceFlex = true;
    rig._allowCupSupination = 110;
    rig.hairFall = 0;

    P.expr.happy = 0;
    P.expr.relaxed = 0;
    P.expr.sad = 0;
    perf.mouthShape = null;
    perf.mouthW = 0;

    if (!st.releasing) {
      if (c.opts?.control) {
        c.inst.dur = t + TAIL_DUR + 60;
      }
      if (c.opts?.control?.release || t >= st.autoReleaseAt) {
        const handL = rig.nb('leftHand');
        const handR = rig.nb('rightHand');
        const qL = handL ? handL.getWorldQuaternion(new Quaternion()) : new Quaternion();
        const qR = handR ? handR.getWorldQuaternion(new Quaternion()) : new Quaternion();
        st.releasing = true;
        st.releaseAt = t;
        st.relLWrist = rig.effectorWorld('L', 'wrist');
        st.relLD1 = new Vector3(1, 0, 0).applyQuaternion(qL).normalize();
        st.relLD2 = new Vector3(0, -1, 0).applyQuaternion(qL).normalize();
        st.relLPole = P.L.pole.clone();
        st.relRWrist = rig.effectorWorld('R', 'wrist');
        st.relRD1 = new Vector3(-1, 0, 0).applyQuaternion(qR).normalize();
        st.relRD2 = new Vector3(0, -1, 0).applyQuaternion(qR).normalize();
        st.relRPole = P.R.pole.clone();
        st.relArcU = st.curArcU;
        st.relHauntK = st.curHauntK;
        st.relPenHeld = P.penHeld;
        c.inst.dur = t + TAIL_DUR;
      }
    }

    if (st.releasing) {
      const dt = Math.max(0, t - st.releaseAt);
      const backProgress = clamp(dt / 1.70, 0, 1);
      const arcU = st.relArcU * (1 - backProgress);
      const hauntK = st.relHauntK * (1 - ease.sine(clamp(dt / 0.90, 0, 1)));
      st.curArcU = arcU;
      st.curHauntK = hauntK;

      const arcSt = evalBehindDeskLean(arcU, deskTop, hipBase);
      const overDeskMode = arcU >= 0.22;
      rig._ibCrawlClipMode = overDeskMode;
      rig._overrideStandingPosture = overDeskMode;
      rig._ibCameraDeltaZ = overDeskMode ? arcSt.camDeltaZ : null;

      const creepFrac = Math.min(1, Math.max(0, -arcSt.camDeltaZ / 0.22));
      const effCamPos = new Vector3(
        baseCamPos.x,
        baseCamPos.y - 0.042 * creepFrac,
        baseCamPos.z + arcSt.camDeltaZ,
      );
      const coldEyeGoal = new Vector3(effCamPos.x, effCamPos.y - 0.065, effCamPos.z);

      st.smoothHipPitch = st.hipPitchS1.to(arcSt.hipPitch, BODY_HL, stepDt);

      c.env?.setChairOffset?.(0, 0, arcSt.chairZ, 0);
      applyHipsAndLegs(rig, st.savedHipsQ, st.savedLegs, st.smoothHipPitch, arcSt, 1);
      applyFaceMorphs(rig, hauntK);

      const sitHold = ease.sine(clamp(1 - (dt - 1.45) / 0.55, 0, 1));
      st.hairBackW = Math.max(0.92 * arcSt.kLean, 0.88 * sitHold);
      rig.hairAirK = 1 - 0.98 * sitHold;
      rig.eyeOv = arcSt.kLean > 0.30 ? coldEyeGoal : null;

      P.hip.copy(arcSt.hipOff);
      const baseBlend = 1 - arcSt.kSlide;
      P.lean.set(
        P.lean.x * baseBlend + arcSt.lean.x,
        P.lean.y * baseBlend + arcSt.lean.y,
        P.lean.z * baseBlend + arcSt.lean.z,
      );
      P.shL.set(-0.08 * arcSt.kLean, 0.035 * arcSt.kLean);
      P.shR.set(
        P.shR.x * baseBlend - 0.08 * arcSt.kLean,
        P.shR.y * baseBlend - 0.105 * arcSt.kLean,
      );

      const paperGaze = c.W.toWorld({ s: c.W.cur.s, t: c.W.cur.t, h: 0 });
      const eyeBackK = ease.io(clamp((dt - 0.44) / 0.72, 0, 1));
      const gazeGoal = dt < 1.56 ? penRest : paperGaze;
      P.gaze.copy(effCamPos.clone().lerp(gazeGoal, eyeBackK));
      P.headFollow = mix(0.72, 0.82, arcSt.kLean);
      P.head.set(
        -0.02 * arcSt.kLean,
        -0.020 * hauntK,
        -0.115 * hauntK,
      );
      P.lid = 0.02 * hauntK;
      P.hl.body = BODY_HL;
      P.hl.head = BODY_HL;
      P.hl.gazeHead = BODY_HL;
      P.still = 0.95 * arcSt.kLean;
      P.breath = 0.12 + 0.88 * (1 - arcSt.kLean);
      P.noise = 0.04 + 0.96 * (1 - arcSt.kLean);
      P.blink = dt > 0.85;

      const baseLPt = c.nbPt(0.105, -0.085, 0.02);
      handFlat(P.L, baseLPt, 'L');
      P.L.grip = 'rest';
      const baseLWrist = rig.wristFor('L', P.L);
      const baseLD1 = P.L.d1.clone();
      const baseLD2 = P.L.d2.clone();
      const baseLPole = P.L.pole.clone();

      P.L.eff = 'wrist';
      P.L.a1 = 'f';
      P.L.a2 = 'p';
      if (st.relArcU > 0.45 && dt < 0.96) {
        const toBraceK = ease.io(clamp(dt / 0.42, 0, 1));
        P.L.pos.lerpVectors(st.relLWrist, BRACE_POS_L, toBraceK);
        P.L.pos.x += 0.028 * arc(toBraceK);
        P.L.pos.z += 0.032 * arc(toBraceK);
        P.L.pos.y += 0.014 * arc(toBraceK);
        P.L.d1.copy(st.relLD1).lerp(BRACE_D1_L, toBraceK).normalize();
        P.L.d2.copy(st.relLD2).lerp(BRACE_D2, toBraceK).normalize();
        P.L.pole.copy(st.relLPole).lerp(BRACE_POLE_L, toBraceK);
        P.L.grip = toBraceK > 0.55 ? 'flat' : 'open_palm';
        P.L.fingers = toBraceK < 0.85 ? CLASP_FINGERS_L.map((v) => v * (1 - toBraceK)) : null;
      } else {
        const fromPos = st.relArcU > 0.45 ? BRACE_POS_L : st.relLWrist;
        const fromD1 = st.relArcU > 0.45 ? BRACE_D1_L : st.relLD1;
        const fromD2 = st.relArcU > 0.45 ? BRACE_D2 : st.relLD2;
        const fromPole = st.relArcU > 0.45 ? BRACE_POLE_L : st.relLPole;
        const t0 = st.relArcU > 0.45 ? 0.96 : 0.10;
        const durL = st.relArcU > 0.45 ? 0.76 : 1.15;
        const toPageK = ease.io(clamp((dt - t0) / durL, 0, 1));
        P.L.pos.lerpVectors(fromPos, baseLWrist, toPageK);
        P.L.pos.y += 0.016 * arc(toPageK);
        P.L.d1.copy(fromD1).lerp(baseLD1, toPageK).normalize();
        P.L.d2.copy(fromD2).lerp(baseLD2, toPageK).normalize();
        P.L.pole.copy(fromPole).lerp(baseLPole, toPageK);
        P.L.grip = toPageK > 0.50 ? 'rest' : 'flat';
        P.L.fingers = null;
      }
      P.L.hl = 0.034;

      if (st.relPenHeld > 0.5) {
        const writing = dt >= 1.40;
        perf.writePause = !writing;
        perf.writeActive = writing;
        if (writing) c.W.speed = 0.95 * perf.energyK;
        handPen(P.R, c.W.toWorld(c.W.cur));
        P.penHeld = 1;
        perf.penInHand = true;
        P.R.hl = 0.030;
      } else if (st.relArcU > 0.45 && dt < 0.90) {
        perf.writePause = true;
        perf.writeActive = false;
        const toBraceK = ease.io(clamp(dt / 0.40, 0, 1));
        P.R.eff = 'wrist';
        P.R.a1 = 'f';
        P.R.a2 = 'p';
        P.R.pos.lerpVectors(st.relRWrist, BRACE_POS_R, toBraceK);
        P.R.pos.x -= 0.028 * arc(toBraceK);
        P.R.pos.z += 0.036 * arc(toBraceK);
        P.R.pos.y += 0.014 * arc(toBraceK);
        P.R.d1.copy(st.relRD1).lerp(BRACE_D1_R, toBraceK).normalize();
        P.R.d2.copy(st.relRD2).lerp(BRACE_D2, toBraceK).normalize();
        P.R.pole.copy(st.relRPole).lerp(BRACE_POLE_R, toBraceK);
        P.R.grip = toBraceK > 0.55 ? 'flat' : 'open_palm';
        P.R.fingers = toBraceK < 0.85 ? CLASP_FINGERS_R.map((v) => v * (1 - toBraceK)) : null;
        P.penHeld = 0;
        perf.penInHand = false;
        P.R.hl = 0.034;
      } else if (dt < 1.40) {
        perf.writePause = true;
        perf.writeActive = false;
        const fromPos = st.relArcU > 0.45 ? BRACE_POS_R : st.relRWrist;
        const fromD1 = st.relArcU > 0.45 ? BRACE_D1_R : st.relRD1;
        const fromD2 = st.relArcU > 0.45 ? BRACE_D2 : st.relRD2;
        const fromPole = st.relArcU > 0.45 ? BRACE_POLE_R : st.relRPole;
        const t0 = st.relArcU > 0.45 ? 0.90 : 0.0;
        const rBackK = ease.io(clamp((dt - t0) / (1.40 - t0), 0, 1));
        const abovePen = penRest.clone().add(new Vector3(-0.004, 0.024, -0.008));
        handFlat(P.R, abovePen, 'R');
        P.R.grip = rBackK > 0.72 ? 'pinch' : 'rest';
        const aboveWrist = rig.wristFor('R', P.R);
        const aboveD1 = P.R.d1.clone();
        const aboveD2 = P.R.d2.clone();
        const abovePole = P.R.pole.clone();

        P.R.eff = 'wrist';
        P.R.a1 = 'f';
        P.R.a2 = 'p';
        P.R.pos.lerpVectors(fromPos, aboveWrist, rBackK);
        P.R.pos.y += 0.020 * arc(rBackK);
        P.R.d1.copy(fromD1).lerp(aboveD1, rBackK).normalize();
        P.R.d2.copy(fromD2).lerp(aboveD2, rBackK).normalize();
        P.R.pole.copy(fromPole).lerp(abovePole, rBackK);
        P.R.fingers = null;
        P.penHeld = 0;
        perf.penInHand = false;
        P.R.hl = 0.034;
      } else {
        P.R.fingers = null;
        const pickK = ease.io(clamp((dt - 1.40) / 0.34, 0, 1));
        const writing = dt >= 1.76;
        perf.writePause = !writing;
        perf.writeActive = writing;
        if (writing) c.W.speed = 0.95 * perf.energyK;
        const above = penRest.clone().add(new Vector3(0, 0.015, 0));
        const tip = c.W.toWorld(c.W.cur);
        if (!writing) tip.y += 0.006 * (1 - pickK);
        handPen(P.R, above.clone().lerp(tip, pickK));
        P.penHeld = ease.sine(clamp((dt - 1.40) / 0.18, 0, 1));
        perf.penInHand = P.penHeld >= 0.5;
        P.R.hl = 0.028;
      }
      return;
    }

    // ---- ENTRY & HOLD ----
    perf.writePause = true;
    perf.writeActive = false;

    const eyeK = ease.sine(clamp((t - 0.14) / 0.36, 0, 1));
    const arcU = clamp((t - 0.22) / 2.22, 0, 1);
    const hauntK = ease.sine(clamp((t - 0.34) / 1.68, 0, 1));

    st.curArcU = arcU;
    st.curHauntK = hauntK;

    const arcSt = evalBehindDeskLean(arcU, deskTop, hipBase);
    const overDeskMode = arcU >= 0.22;
    rig._ibCrawlClipMode = overDeskMode;
    rig._overrideStandingPosture = overDeskMode;
    rig._ibCameraDeltaZ = overDeskMode ? arcSt.camDeltaZ : null;

    const creepFrac = Math.min(1, Math.max(0, -arcSt.camDeltaZ / 0.22));
    const effCamPos = new Vector3(
      baseCamPos.x,
      baseCamPos.y - 0.042 * creepFrac,
      baseCamPos.z + arcSt.camDeltaZ,
    );
    const coldEyeGoal = new Vector3(effCamPos.x, effCamPos.y - 0.065, effCamPos.z);

    st.smoothHipPitch = st.hipPitchS1.to(arcSt.hipPitch, BODY_HL, stepDt);

    c.env?.setChairOffset?.(0, 0, arcSt.chairZ, 0);
    applyHipsAndLegs(rig, st.savedHipsQ, st.savedLegs, st.smoothHipPitch, arcSt, 1);
    applyFaceMorphs(rig, hauntK);

    st.hairBackW = 0.92 * ease.sine(clamp((arcU - 0.10) / 0.65, 0, 1));
    rig.hairAirK = 0.02;

    P.hip.copy(arcSt.hipOff);
    const baseBlend = 1 - arcSt.kSlide;
    P.lean.set(
      P.lean.x * baseBlend + arcSt.lean.x,
      P.lean.y * baseBlend + arcSt.lean.y,
      P.lean.z * baseBlend + arcSt.lean.z,
    );
    P.shL.set(-0.08 * arcSt.kLean, 0.035 * arcSt.kLean);
    P.shR.set(
      P.shR.x * baseBlend - 0.08 * arcSt.kLean,
      P.shR.y * baseBlend - 0.105 * arcSt.kLean,
    );

    const paperGaze = c.W.toWorld({ s: c.W.cur.s, t: c.W.cur.t, h: 0 });
    P.gaze.copy(paperGaze.clone().lerp(effCamPos, eyeK));
    P.headFollow = mix(0.72, 0.82, arcSt.kLean);
    P.head.set(
      -0.02 * arcSt.kLean,
      -0.020 * hauntK,
      -0.115 * hauntK,
    );
    P.lid = 0.02 * hauntK;
    if (eyeK > 0.70) rig.eyeOv = coldEyeGoal;

    P.hl.body = BODY_HL;
    P.hl.head = BODY_HL;
    P.hl.gazeHead = BODY_HL;
    P.still = 0.95 * arcSt.kLean;
    P.breath = 1 - 0.88 * arcSt.kLean;
    P.noise = 1 - 0.96 * arcSt.kLean;
    if (t >= 0.45) P.blink = false;
    P.fixate = arcSt.kLean > 0.35 ? 'lock' : 'auto';

    const headNode = rig.nb('head');
    const qHead = headNode ? headNode.getWorldQuaternion(new Quaternion()) : new Quaternion();
    const claspD1L = CLASP_D1_L_LOC.clone().applyQuaternion(qHead).normalize();
    const claspD2L = CLASP_D2_L_LOC.clone().applyQuaternion(qHead).normalize();
    const claspD1R = CLASP_D1_R_LOC.clone().applyQuaternion(qHead).normalize();
    const claspD2R = CLASP_D2_R_LOC.clone().applyQuaternion(qHead).normalize();

    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    P.L.a2 = 'p';
    if (t < 1.16) {
      const toBraceK = ease.io(clamp((t - 0.20) / 0.56, 0, 1));
      P.L.pos.lerpVectors(st.startLWrist, BRACE_POS_L, toBraceK);
      P.L.pos.y += 0.016 * arc(toBraceK);
      P.L.d1.copy(st.startLD1).lerp(BRACE_D1_L, toBraceK).normalize();
      P.L.d2.copy(st.startLD2).lerp(BRACE_D2, toBraceK).normalize();
      P.L.pole.copy(st.startLPole).lerp(BRACE_POLE_L, toBraceK);
      P.L.grip = toBraceK > 0.45 ? 'flat' : 'rest';
      P.L.fingers = null;
      P.L.hl = 0.034;
    } else {
      const toClaspK = ease.io(clamp((t - 1.16) / 1.24, 0, 1));
      const targetLWrist = rig.headWorld(WRIST_L_LOCAL.clone());
      P.L.pos.lerpVectors(BRACE_POS_L, targetLWrist, toClaspK);
      P.L.pos.x += 0.026 * arc(toClaspK);
      P.L.pos.z += 0.042 * arc(toClaspK);
      P.L.pos.y += 0.024 * arc(toClaspK);
      P.L.d1.copy(BRACE_D1_L).lerp(claspD1L, toClaspK).normalize();
      P.L.d2.copy(BRACE_D2).lerp(claspD2L, toClaspK).normalize();
      P.L.pole.copy(BRACE_POLE_L).lerp(CLASP_POLE_L, toClaspK);
      P.L.grip = toClaspK > 0.30 ? 'open_palm' : 'flat';
      P.L.fingers = toClaspK > 0.18 ? CLASP_FINGERS_L.map((v) => v * toClaspK) : null;
      P.L.hl = t >= ENTER_DUR ? 0.022 : 0.034;
    }

    if (t < PUT_PEN_DUR) {
      const putK = ease.io(clamp(t / 0.27, 0, 1));
      const putPt = penRest.clone().add(new Vector3(0, 0.004, 0));
      handPen(P.R, st.startRTip.clone().lerp(putPt, putK));
      P.penHeld = 1 - ease.sine(clamp((t - 0.23) / 0.12, 0, 1));
      perf.penInHand = P.penHeld >= 0.5;
      P.R.hl = 0.026;
    } else if (t < 1.22) {
      if (!st.afterPenRWrist) {
        const handR = rig.nb('rightHand');
        const qR = handR ? handR.getWorldQuaternion(new Quaternion()) : new Quaternion();
        st.afterPenRWrist = rig.effectorWorld('R', 'wrist');
        st.afterPenRD1 = new Vector3(-1, 0, 0).applyQuaternion(qR).normalize();
        st.afterPenRD2 = new Vector3(0, -1, 0).applyQuaternion(qR).normalize();
        st.afterPenRPole = P.R.pole.clone();
      }
      const toBraceK = ease.io(clamp((t - PUT_PEN_DUR) / 0.52, 0, 1));
      P.R.eff = 'wrist';
      P.R.a1 = 'f';
      P.R.a2 = 'p';
      P.R.pos.lerpVectors(st.afterPenRWrist, BRACE_POS_R, toBraceK);
      P.R.pos.y += 0.020 * arc(toBraceK);
      P.R.d1.copy(st.afterPenRD1).lerp(BRACE_D1_R, toBraceK).normalize();
      P.R.d2.copy(st.afterPenRD2).lerp(BRACE_D2, toBraceK).normalize();
      P.R.pole.copy(st.afterPenRPole).lerp(BRACE_POLE_R, toBraceK);
      P.R.grip = toBraceK > 0.45 ? 'flat' : 'rest';
      P.R.fingers = null;
      P.R.hl = 0.034;
      P.penHeld = 0;
      perf.penInHand = false;
    } else {
      const toClaspK = ease.io(clamp((t - 1.22) / 1.20, 0, 1));
      const targetRWrist = rig.headWorld(WRIST_R_LOCAL.clone());
      P.R.eff = 'wrist';
      P.R.a1 = 'f';
      P.R.a2 = 'p';
      P.R.pos.lerpVectors(BRACE_POS_R, targetRWrist, toClaspK);
      P.R.pos.x -= 0.026 * arc(toClaspK);
      P.R.pos.z += 0.048 * arc(toClaspK);
      P.R.pos.y += 0.024 * arc(toClaspK);
      P.R.d1.copy(BRACE_D1_R).lerp(claspD1R, toClaspK).normalize();
      P.R.d2.copy(BRACE_D2).lerp(claspD2R, toClaspK).normalize();
      P.R.pole.copy(BRACE_POLE_R).lerp(CLASP_POLE_R, toClaspK);
      P.R.grip = toClaspK > 0.30 ? 'open_palm' : 'flat';
      P.R.fingers = toClaspK > 0.18 ? CLASP_FINGERS_R.map((v) => v * toClaspK) : null;
      P.R.hl = t >= ENTER_DUR ? 0.022 : 0.034;
      P.penHeld = 0;
      perf.penInHand = false;
    }

    if (!st.readyEmitted && t >= ENTER_DUR) {
      st.readyEmitted = true;
      c.emit(t, 'invite_ready');
    }
  },

  end(c) {
    const st = c.inst.params.qbi5;
    const prevHB = st?.prevHairBack;
    const cfg = c.env?.cfg || c.rig.cfg;
    const deskTop = cfg?.desk?.top ?? 1.0;

    if (st) {
      st.prevHeadWorld = null;
      if (st.prevPoseHook === undefined) delete c.rig.poseHook;
      else c.rig.poseHook = st.prevPoseHook;
    }
    applyFaceMorphs(c.rig, 0);
    c.rig._snapEpoch = (c.rig._snapEpoch || 0) + 1;
    c.rig.hairBack = 0;
    c.rig.hairFall = 0;
    c.rig.hairAirK = 1;
    c.rig._applyHairBack?.();
    c.rig._allowNearFaceFlex = false;
    c.rig._allowCupSupination = false;
    c.rig.eyeOv = null;
    c.P.L.fingers = null;
    c.P.R.fingers = null;
    c.P.L.grip2 = null;
    c.P.R.grip2 = null;
    c.P.L.gmix = 0;
    c.P.R.gmix = 0;
    c.perf.writePause = false;

    const restoreAll = () => {
      if (st?.savedHipsQ) {
        c.rig.nb('hips')?.quaternion.copy(st.savedHipsQ);
        c.rig.nb('hips')?.updateMatrixWorld(true);
      }
      if (st?.savedLegs) {
        const { ul, ur, ll, lr, fl, fr } = st.savedLegs;
        if (ul) c.rig.nb('leftUpperLeg')?.quaternion.copy(ul);
        if (ur) c.rig.nb('rightUpperLeg')?.quaternion.copy(ur);
        if (ll) c.rig.nb('leftLowerLeg')?.quaternion.copy(ll);
        if (lr) c.rig.nb('rightLowerLeg')?.quaternion.copy(lr);
        if (fl) c.rig.nb('leftFoot')?.quaternion.copy(fl);
        if (fr) c.rig.nb('rightFoot')?.quaternion.copy(fr);
      }
      c.env?.setChairOffset?.(0, 0, 0, 0);
      c.rig.hairFall = 0;
      c.rig._applyHairBack?.();
      c.rig._ibCameraDeltaZ = null;
      c.rig._ibCrawlClipMode = false;
      c.rig._overrideStandingPosture = false;
    };

    const hipDist = c.rig.s?.hip?.x ? c.rig.s.hip.x.length() : 0;
    if (!c.completed && hipDist > 0.02 && c.perf.hooks && st) {
      const rigRef = c.rig;
      const envRef = c.env;
      const hooksRef = c.perf.hooks;
      const u0 = Math.max(0.05, st.curArcU);
      const hp0 = st.smoothHipPitch;
      const d0 = Math.max(0.02, hipDist);
      hooksRef._qbi5OrigHairBack = prevHB;
      hooksRef.hairBack = (lc) => {
        const curD = rigRef.s?.hip?.x ? rigRef.s.hip.x.length() : 0;
        if (curD <= 0.012) {
          restoreAll();
          delete hooksRef._qbi5OrigHairBack;
          if (prevHB) hooksRef.hairBack = prevHB;
          else delete hooksRef.hairBack;
          return prevHB ? prevHB(lc) : lc;
        }
        const k = clamp(curD / d0, 0, 1);
        const curU = u0 * k;
        const overDesk = curU >= 0.22;
        const arcSt = evalBehindDeskLean(curU, deskTop, rigRef.hipRest);
        rigRef._ibCrawlClipMode = overDesk;
        rigRef._overrideStandingPosture = overDesk;
        rigRef._ibCameraDeltaZ = overDesk ? arcSt.camDeltaZ : null;
        envRef?.setChairOffset?.(0, 0, arcSt.chairZ, 0);
        applyHipsAndLegs(rigRef, st.savedHipsQ, st.savedLegs, hp0 * k, arcSt, k);
        return Math.max(prevHB ? prevHB(lc) : lc, 0.88 * k);
      };
    } else {
      restoreAll();
      if (c.perf.hooks) {
        delete c.perf.hooks._qbi5OrigHairBack;
        if (prevHB) c.perf.hooks.hairBack = prevHB;
        else delete c.perf.hooks.hairBack;
      }
    }

    if (c.completed) {
      c.perf.penInHand = true;
      c.P.penHeld = 1;
    } else if (!c.perf.penInHand) {
      const perf = c.perf;
      perf.brain.prev = null;
      Promise.resolve().then(() => {
        if (perf.penInHand) return;
        const cur = perf.layers.body;
        if (!cur && !perf.queue.length) {
          perf._start('body', { name: 'write', opts: { ms: 20000 } }, true);
        } else if (
          cur &&
          cur.def?.pen !== 'need' &&
          cur.name !== 'pen_take' &&
          !perf.queue.some((q) => q.name === 'write' || q.name === 'pen_take')
        ) {
          perf.queue.push({ name: 'write', opts: { ms: 20000 }, prio: -1 });
        }
      });
    }
  },
};
