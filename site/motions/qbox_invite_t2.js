// QBox minigame invite level 2: unlocked first hidden VOD.
// Frame 0 is ALREADY in the finished Koharu-style boneless cheek-in-open-palm posture
// watching the camera with pen lying flat on the notebook (as if she stopped writing and
// melted onto the desk waiting for you while you were in the QBox) ->
// emit invite_ready at Frame 0 -> completely motionless (0.000 mm: no breathing, no eye
// drift, no hair sway) for the first 1.5 s -> subtle languid breathing gently wakes across
// infinite hold -> on control.release, lower hand, pick up pen, resume writing (~1.2 s).
import { Matrix4, Quaternion, Vector3 } from 'three';
import { handFlat, handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const FREEZE_DUR = 1.5;
const TAIL_DUR = 1.2;
const DEFAULT_HOLD = 5.0;

const FACE_MORPHS = [
  ['Fcl_BRW_Sorrow', 0.34],
  ['Fcl_BRW_Fun', 0.24],
  ['Momo_EYELID_Aloof_L', 0.31],
  ['Momo_EYELID_Aloof_R', 0.31],
  ['Fcl_EYE_Sorrow', 0.22],
  ['Momo_LOWERLID_Tight_L', 0.24],
  ['Momo_LOWERLID_Tight_R', 0.24],
  ['Fcl_EYE_HighlightHide', 0.52],
  ['Fcl_MTH_Fun', 0.30],
  ['Fcl_MTH_Up', 0.14],
  ['Fcl_MTH_Small', 0.14],
  ['Fcl_MTH_O', 0.065],
];

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const arc = (k) => Math.sin(Math.PI * clamp(k, 0, 1));

const PALM_CHEEK_LOC = new Vector3(0.062, -0.032, 0.030);
const CHEEK_D1_LOC = new Vector3(0.20, 0.84, -0.50).normalize();
const CHEEK_D2_LOC = new Vector3(-0.88, 0.36, -0.30).normalize();
const CHEEK_POLE = new Vector3(0.14, -0.96, 0.34);
const CHEEK_FINGERS = [0.20, -0.02, -0.05, -0.10, -0.15];

function solveCheekTarget(rig) {
  const head = rig.nb('head');
  const qHead = head ? head.getWorldQuaternion(new Quaternion()) : new Quaternion();
  const palmSpot = rig.headWorld(PALM_CHEEK_LOC.clone());
  const d1 = CHEEK_D1_LOC.clone().applyQuaternion(qHead).normalize();
  const d2 = CHEEK_D2_LOC.clone().applyQuaternion(qHead).normalize();
  const spec = { pos: palmSpot, eff: 'palm', a1: 'f', d1, a2: 'p', d2, pole: CHEEK_POLE };
  const wrist = rig.wristFor('L', spec);
  const qHand = rig._handFrameQuat('L', spec, new Quaternion());
  return { wrist, d1, d2, qHand };
}

function applyCheekArmHingeL(rig, W, pole, qHand, weight) {
  const w = clamp(weight, 0, 1);
  if (w <= 0.001) return;
  const upper = rig.nb('leftUpperArm');
  const lower = rig.nb('leftLowerArm');
  const hand = rig.nb('leftHand');
  if (!upper || !lower || !hand) return;

  const qU0 = upper.quaternion.clone();
  const qL0 = lower.quaternion.clone();
  const qH0 = hand.quaternion.clone();

  const S = upper.getWorldPosition(new Vector3());
  const a = rig.lenU;
  const b = rig.lenL;
  const D = W.clone().sub(S);
  let d = D.length();
  const dir = d > 1e-6 ? D.clone().divideScalar(d) : new Vector3(0, -1, 0);
  const minC = Math.max(Math.abs(a - b) + 0.015, (a + b) * 0.22);
  d = clamp(d, minC, (a + b) * 0.995);
  const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const n = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir)));
  if (n.lengthSq() < 1e-8) n.set(0, -1, 0);
  n.normalize();

  const uD = dir.clone().multiplyScalar(cosA).add(n.clone().multiplyScalar(sinA)).normalize();
  const Ept = S.clone().add(uD.clone().multiplyScalar(a));
  const WcPt = S.clone().add(dir.clone().multiplyScalar(d));
  const lD = WcPt.clone().sub(Ept).normalize();
  let bnd = lD.clone().sub(uD.clone().multiplyScalar(lD.dot(uD)));
  if (bnd.lengthSq() < 1e-6) bnd = n.clone().negate();
  bnd.normalize();

  const exV = uD.clone();
  const eyV = new Vector3().crossVectors(bnd, exV).normalize();
  const ezV = new Vector3().crossVectors(exV, eyV);
  const Qu = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(exV, eyV, ezV));

  const lxV = lD.clone();
  const lzV = new Vector3().crossVectors(lxV, eyV).normalize();
  const lyV = new Vector3().crossVectors(lzV, lxV);
  const Ql = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(lxV, lyV, lzV));

  const parentQ = upper.parent.getWorldQuaternion(new Quaternion());
  const qUpLocal = parentQ.invert().multiply(Qu).normalize();
  const qLoLocal = Qu.clone().invert().multiply(Ql).normalize();
  const qHaLocal = Ql.clone().invert().multiply(qHand).normalize();

  upper.quaternion.copy(qU0).slerp(qUpLocal, w);
  lower.quaternion.copy(qL0).slerp(qLoLocal, w);
  hand.quaternion.copy(qH0).slerp(qHaLocal, w);
  upper.updateMatrixWorld(true);
  rig.vrm?.humanoid?.update?.();
  rig.vrm?.nodeConstraintManager?.update?.();
  rig.root.updateMatrixWorld(true);
}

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

function fillHoldPose(c, liveK) {
  const { P, rig, perf } = c;
  const camPos = c.look('camera');

  perf.writePause = true;
  perf.writeActive = false;
  perf.penInHand = false;
  P.penHeld = 0;

  rig._allowNearFaceFlex = true;
  rig._allowCupSupination = 120;
  rig.hairFall = 0;
  rig.hairAirK = 0.10 * liveK;
  rig.unc.noBreath = liveK < 0.02;
  rig.eyeOv = camPos.clone();

  P.expr.happy = 0;
  P.expr.relaxed = 0;
  applyFaceMorphs(rig, 1);

  P.hip.set(0.012, -0.034, 0.044);
  P.lean.x += 0.195;
  P.lean.y += -0.022;
  P.lean.z += -0.055;
  P.shL.set(0.045, 0.02);
  P.shR.x += -0.065;
  P.shR.y += 0.02;

  P.gaze.copy(camPos);
  P.headFollow = 0.78;
  P.head.set(0.058, -0.025, -0.215);
  P.lid = 0.045;
  P.fixate = 'lock';
  P.still = 1 - 0.10 * liveK;
  P.breath = 0.36 * liveK;
  P.noise = 0.14 * liveK;
  P.blink = liveK > 0.65;

  const calmRPt = c.nbPt(-0.135, -0.045, 0.014);
  handFlat(P.R, calmRPt, 'R');
  P.R.d1.set(0.24, -0.05, 0.97).normalize();
  P.R.d2.set(0.05, -1, 0.04).normalize();
  P.R.pole.set(-0.36, -0.78, -0.42);
  P.R.grip = 'rest';
  P.R.hl = 0.012;
}

export default {
  name: 'qbox_invite_t2',
  zh: '切回直播间时已经在托着下巴看镜头',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'need',
  interruptible: true,
  dur: (_r, opts) => (opts?.control ? 1e6 : fallbackHold(opts) + TAIL_DUR),

  init(c) {
    if (c.perf.layers?.head) c.perf._stop('head', false);
    const { P, rig } = c;
    const prevHairBack = c.perf.hooks?.hairBack;
    const prevRigUpdate = c.perf.hooks?.rigUpdate;

    const st = {
      prevHairBack,
      prevRigUpdate,
      hairBackW: 0.86,
      cheekArmW: 1.0,
      hardFrozen: true,
      frozenTarget: null,
      autoReleaseAt: c.opts?.control ? Infinity : fallbackHold(c.opts),
      readyEmitted: false,
      releasing: false,
      releaseAt: null,
      relLWrist: null,
      relLD1: null,
      relLD2: null,
      relLPole: null,
      relRWrist: null,
    };
    if (c.perf.hooks) {
      c.perf.hooks.hairBack = (lc) => Math.max(prevHairBack ? prevHairBack(lc) : lc, st.hairBackW);
      c.perf.hooks.rigUpdate = (P2, dt) => {
        if (st.hardFrozen) {
          rig.update(P2, 0);
          const ct = st.frozenTarget || solveCheekTarget(rig);
          applyCheekArmHingeL(rig, ct.wrist, CHEEK_POLE, ct.qHand, 1.0);
          return true;
        }
        const handled = prevRigUpdate ? prevRigUpdate(P2, dt) : false;
        if (!handled) rig.update(P2, dt);
        if (st.cheekArmW > 0.001) {
          const ct = solveCheekTarget(rig);
          applyCheekArmHingeL(rig, ct.wrist, CHEEK_POLE, ct.qHand, st.cheekArmW);
        }
        return true;
      };
    }
    c.inst.params.qbi2 = st;

    // Snap immediately on Frame 0 so zero transition from writing (and zero penFall drop) is ever visible!
    fillHoldPose(c, 0);
    rig._penW = 0;
    rig.penFall = null;
    rig.pen.position.copy(rig.penRest.pos);
    rig.pen.quaternion.copy(rig.penRest.q);
    P.hl.body = 0.001;
    P.hl.head = 0.001;
    P.hl.gazeHead = 0.001;
    rig.hairBack = 0.86;
    rig._applyHairBack?.();
    rig.snapAll(P);

    const ct = solveCheekTarget(rig);
    st.frozenTarget = ct;
    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    P.L.a2 = 'p';
    P.L.pos.copy(ct.wrist);
    P.L.d1.copy(ct.d1);
    P.L.d2.copy(ct.d2);
    P.L.pole.copy(CHEEK_POLE);
    P.L.grip = 'flat';
    P.L.fingers = CHEEK_FINGERS.slice();
    P.L.hl = 0.001;

    rig._penW = 0;
    rig.penFall = null;
    rig.snapAll(P);
    rig.penFall = null;
    rig.pen.position.copy(rig.penRest.pos);
    rig.pen.quaternion.copy(rig.penRest.q);
    applyCheekArmHingeL(rig, ct.wrist, CHEEK_POLE, ct.qHand, 1.0);
    rig._applyHairBack?.();
    rig.resetPhysics?.();
    for (let i = 0; i < 48; i++) {
      applyCheekArmHingeL(rig, ct.wrist, CHEEK_POLE, ct.qHand, 1.0);
      rig.vrm?.springBoneManager?.update(1 / 60);
    }

    st.readyEmitted = true;
    c.emit(0, 'invite_ready');
  },

  run(c) {
    const { P, rig, perf, t } = c;
    const st = c.inst.params.qbi2;
    const penRest = rig.penRest.pos;
    const camPos = c.look('camera');

    if (!st.releasing) {
      if (c.opts?.control) {
        c.inst.dur = t + TAIL_DUR + 60;
      }
      if (c.opts?.control?.release || t >= st.autoReleaseAt) {
        const handL = rig.nb('leftHand');
        const qL = handL ? handL.getWorldQuaternion(new Quaternion()) : new Quaternion();
        st.releasing = true;
        st.hardFrozen = false;
        st.releaseAt = t;
        st.relLWrist = handL ? handL.getWorldPosition(new Vector3()) : rig.effectorWorld('L', 'wrist');
        st.relLD1 = new Vector3(1, 0, 0).applyQuaternion(qL).normalize();
        st.relLD2 = new Vector3(0, -1, 0).applyQuaternion(qL).normalize();
        st.relLPole = P.L.pole.clone();
        st.relRWrist = rig.effectorWorld('R', 'wrist');
        rig.unc.noBreath = false;
        c.inst.dur = t + TAIL_DUR;
      }
    }

    if (st.releasing) {
      const dt = Math.max(0, t - st.releaseAt);
      const backBodyK = ease.io(clamp((dt - 0.04) / 0.80, 0, 1));
      const bodyK = 1 - backBodyK;
      const settleK = 1 - ease.io(clamp(dt / 0.58, 0, 1));
      const faceK = 1 - ease.sine(clamp(dt / 0.54, 0, 1));
      const lDownK = ease.io(clamp((dt - 0.02) / 0.72, 0, 1));

      st.hairBackW = 0.86 * bodyK;
      st.cheekArmW = 1 - ease.io(clamp(dt / 0.56, 0, 1));

      rig._allowNearFaceFlex = true;
      rig._allowCupSupination = 120;
      rig.hairFall = 0;
      rig.unc.noBreath = false;
      rig.hairAirK = 1 - 0.90 * bodyK;
      rig.eyeOv = bodyK > 0.45 ? camPos.clone() : null;
      P.expr.happy = 0;
      P.expr.relaxed = 0;
      applyFaceMorphs(rig, faceK);

      P.hip.set(0.012 * bodyK, -0.034 * bodyK, 0.044 * bodyK);
      P.lean.x += 0.195 * bodyK;
      P.lean.y += -0.022 * bodyK;
      P.lean.z += -0.055 * bodyK;
      P.shL.set(0.045 * bodyK, 0.02 * bodyK);
      P.shR.x += -0.065 * bodyK;
      P.shR.y += 0.02 * bodyK;

      const paperGaze = c.W.toWorld({ s: c.W.cur.s, t: c.W.cur.t, h: 0 });
      const eyeBackK = ease.sine(clamp(dt / 0.36, 0, 1));
      const gazeGoal = dt < 0.78 ? penRest : paperGaze;
      P.gaze.copy(camPos.clone().lerp(gazeGoal, eyeBackK));
      P.headFollow = 0.78 - 0.08 * backBodyK;
      P.head.set(0.058 * bodyK, -0.025 * settleK, -0.215 * settleK);
      P.lid = 0.045 * bodyK;
      P.hl.body = 0.10;
      P.hl.head = 0.09;
      P.hl.gazeHead = 0.09;
      P.still = 0.90 * bodyK;
      P.breath = 0.36 + 0.64 * (1 - bodyK);
      P.noise = 0.14 + 0.86 * (1 - bodyK);

      const baseLPt = c.nbPt(0.105, -0.085, 0.02);
      handFlat(P.L, baseLPt, 'L');
      P.L.grip = 'rest';
      const baseLWrist = rig.wristFor('L', P.L);
      const baseLD1 = P.L.d1.clone();
      const baseLD2 = P.L.d2.clone();
      const baseLPole = P.L.pole.clone();

      P.L.eff = 'wrist';
      P.L.pos.lerpVectors(st.relLWrist, baseLWrist, lDownK);
      P.L.pos.z += 0.022 * arc(lDownK);
      P.L.d1.copy(st.relLD1).lerp(baseLD1, lDownK).normalize();
      P.L.d2.copy(st.relLD2).lerp(baseLD2, lDownK).normalize();
      P.L.pole.copy(st.relLPole).lerp(baseLPole, lDownK);
      P.L.grip = lDownK > 0.55 ? 'rest' : 'flat';
      P.L.fingers = lDownK < 0.96
        ? CHEEK_FINGERS.map((v) => v * (1 - lDownK))
        : null;
      P.L.hl = 0.030;

      if (dt < 0.58) {
        perf.writePause = true;
        perf.writeActive = false;
        const reachPenK = ease.io(clamp((dt - 0.24) / 0.34, 0, 1));
        const abovePen = penRest.clone().add(new Vector3(-0.004, 0.022, -0.008));
        handFlat(P.R, abovePen, 'R');
        P.R.grip = reachPenK > 0.68 ? 'pinch' : 'rest';
        const aboveWrist = rig.wristFor('R', P.R);
        P.R.eff = 'wrist';
        P.R.pos.lerpVectors(st.relRWrist, aboveWrist, reachPenK);
        P.R.pos.y += 0.015 * arc(reachPenK);
        P.penHeld = 0;
        perf.penInHand = false;
        P.R.hl = 0.028;
      } else {
        const pickK = ease.io(clamp((dt - 0.58) / 0.34, 0, 1));
        const writing = dt >= 0.94;
        perf.writePause = !writing;
        perf.writeActive = writing;
        if (writing) c.W.speed = 0.95 * perf.energyK;
        const above = penRest.clone().add(new Vector3(0, 0.014, 0));
        const tip = c.W.toWorld(c.W.cur);
        if (!writing) tip.y += 0.006 * (1 - pickK);
        handPen(P.R, above.clone().lerp(tip, pickK));
        P.penHeld = ease.sine(clamp((dt - 0.58) / 0.16, 0, 1));
        perf.penInHand = P.penHeld >= 0.5;
        P.R.hl = 0.026;
      }
      return;
    }

    // Hold: dead-still for first 1.5 s, then subtle languid breathing wakes up.
    st.hardFrozen = t < FREEZE_DUR;
    st.cheekArmW = 1.0;
    const liveK = t < FREEZE_DUR ? 0 : ease.sine(clamp((t - FREEZE_DUR) / 0.90, 0, 1));
    st.hairBackW = 0.86;
    fillHoldPose(c, liveK);
    P.hl.body = t < 0.05 ? 0.001 : 0.12;
    P.hl.head = t < 0.05 ? 0.001 : 0.10;
    P.hl.gazeHead = t < 0.05 ? 0.001 : 0.10;

    const ct = t < FREEZE_DUR && st.frozenTarget ? st.frozenTarget : solveCheekTarget(rig);
    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    P.L.a2 = 'p';
    P.L.pos.copy(ct.wrist);
    P.L.d1.copy(ct.d1);
    P.L.d2.copy(ct.d2);
    P.L.pole.copy(CHEEK_POLE);
    P.L.grip = 'flat';
    P.L.fingers = CHEEK_FINGERS.slice();
    P.L.hl = t < 0.05 ? 0.001 : 0.022;
  },

  end(c) {
    const st = c.inst.params.qbi2;
    if (st) {
      st.hardFrozen = false;
      st.cheekArmW = 0;
    }
    if (c.perf.hooks) {
      if (st?.prevHairBack) c.perf.hooks.hairBack = st.prevHairBack;
      else delete c.perf.hooks.hairBack;
      if (st?.prevRigUpdate) c.perf.hooks.rigUpdate = st.prevRigUpdate;
      else delete c.perf.hooks.rigUpdate;
    }
    c.rig._snapEpoch = (c.rig._snapEpoch || 0) + 1;
    c.rig.hairBack = 0;
    c.rig.hairFall = 0;
    c.rig.hairAirK = 1;
    c.rig.unc.noBreath = false;
    c.rig._allowNearFaceFlex = false;
    c.rig._allowCupSupination = false;
    c.rig.eyeOv = null;
    applyFaceMorphs(c.rig, 0);
    c.P.L.fingers = null;
    c.P.R.fingers = null;
    c.P.L.grip2 = null;
    c.P.R.grip2 = null;
    c.P.L.gmix = 0;
    c.P.R.gmix = 0;
    c.perf.writePause = false;
    if (c.completed) {
      c.perf.penInHand = true;
      c.P.penHeld = 1;
    } else if (!c.perf.penInHand) {
      const perf = c.perf;
      perf.brain.prev = null;
      Promise.resolve().then(() => {
        if (!perf.penInHand && !perf.layers.body && !perf.queue.length) {
          perf._start('body', { name: 'pen_take', opts: {} }, true);
        }
      });
    }
  },
};
