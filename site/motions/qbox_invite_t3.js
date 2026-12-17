// QBox minigame invite level 3: unlocked 2+ hidden VODs or learned about Xiaolin.
// Sequence: stop writing & lay pen on notebook, left elbow on desk with open left palm
// cradling her tilted left cheek & slender fingers softly framing her outer cheekbone
// (Koharu Hidaka diner-style boneless cheek-in-palm allure + dark sultry-eerie upward
// gaze and parted teasing smile -> 1.2 s emit invite_ready) -> right hand reaches
// languidly over mouse to drape fingers around the hot cocoa mug handle and slides the
// mug flat along the desk 15.0 cm toward the camera over 1.5 s (1.2..2.7 s, echoing
// Koharu's fingertips toying with the diner water glass) -> at 2.7 s emit cup_forward
// and call c.opts.onCupForward(), keeping fingers wrapped on handle throughout infinite
// hold with calm vertical hair -> on control.release, pull mug flat back to coaster,
// release handle, lower left hand, pick up pen, resume writing (~2.0 s).
import { Matrix4, Quaternion, Vector3 } from 'three';
import { handFlat, handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const CHIN_READY_AT = 1.2;
const PUSH_DUR = 1.5;
const CUP_READY_AT = CHIN_READY_AT + PUSH_DUR; // 2.7 s
const TAIL_DUR = 2.0;
const DEFAULT_HOLD = 5.0;
const PUT_PEN_DUR = 0.36;

const CUP_DELTA = new Vector3(0.020, 0, 0.1487);
const CUP_YAW_DELTA = -0.22;

const FACE_MORPHS = [
  ['Fcl_BRW_Sorrow', 0.34],
  ['Fcl_BRW_Fun', 0.24],
  ['Momo_EYELID_Aloof_L', 0.32],
  ['Momo_EYELID_Aloof_R', 0.32],
  ['Fcl_EYE_Sorrow', 0.22],
  ['Momo_LOWERLID_Tight_L', 0.24],
  ['Momo_LOWERLID_Tight_R', 0.24],
  ['Fcl_EYE_HighlightHide', 0.62],
  ['Fcl_MTH_Fun', 0.32],
  ['Fcl_MTH_Up', 0.14],
  ['Fcl_MTH_Small', 0.14],
  ['Fcl_MTH_O', 0.065],
];

const HANDLE_FINGERS = [0.16, 0.10, 0.12, 0.14, 0.16];
const Y_AXIS = new Vector3(0, 1, 0);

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

function solveHandleGrip(rig, cupPos, cupYawOffset) {
  const baseYaw = (rig.cfg?.mug?.handleYaw ?? 2.4) + cupYawOffset;
  const hDir = new Vector3(Math.cos(baseYaw), 0, -Math.sin(baseYaw)).normalize();
  const handleBar = cupPos.clone().addScaledVector(hDir, 0.056).add(new Vector3(0, 0.050, 0));

  const d2 = hDir.clone().negate().add(new Vector3(0.28, -0.06, -0.18)).normalize();
  const up = new Vector3(0.06, 0.98, 0.16).normalize();
  const d1 = new Vector3().crossVectors(d2, up).normalize();
  const pole = new Vector3(-0.52, -0.80, -0.30);

  const wrist = rig.wristFor('R', {
    pos: handleBar,
    eff: 'volumeGrip',
    a1: 'f',
    d1,
    a2: 'p',
    d2,
    pole,
  });
  return { wrist, d1, d2, pole, handleBar };
}

function syncMugOnDesk(rig, P, cupStart, cupStartQ, slideK, held) {
  if (!held) {
    P.mugHeld = 0;
    P.cupPath = null;
    return cupStart.clone();
  }
  const k = clamp(slideK, 0, 1);
  const curPos = cupStart.clone().addScaledVector(CUP_DELTA, k);
  curPos.y = rig.cfg.desk.top;
  const qRot = new Quaternion().setFromAxisAngle(Y_AXIS, CUP_YAW_DELTA * k);
  const curQuat = qRot.multiply(cupStartQ.clone());

  P.mugHeld = 1;
  P.cupPath = {
    base: curPos,
    orientation: curQuat,
    lip: curPos.clone(),
    contact: 0,
  };
  return curPos;
}

export default {
  name: 'qbox_invite_t3',
  zh: '托着下巴，把热可可推到镜头前',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'need',
  mug: true,
  interruptible: true,
  dur: (_r, opts) => (opts?.control ? 1e6 : CUP_READY_AT + fallbackHold(opts) + TAIL_DUR),

  init(c) {
    const { rig } = c;
    if (c.perf.layers?.head) c.perf._stop('head', false);
    const handL = rig.nb('leftHand');
    const qL = handL ? handL.getWorldQuaternion(new Quaternion()) : new Quaternion();
    const prevHairBack = c.perf.hooks?.hairBack;
    const prevRigUpdate = c.perf.hooks?.rigUpdate;

    let steamObj = null;
    rig.scene?.traverse?.((o) => {
      if (o.name === 'cocoa_steam_wisps') steamObj = o;
    });

    const st = {
      prevHairBack,
      prevRigUpdate,
      hairBackW: 0,
      cheekArmW: 0,
      startRTip: c.W.toWorld(c.W.cur),
      startLWrist: rig.effectorWorld('L', 'wrist'),
      startLD1: new Vector3(1, 0, 0).applyQuaternion(qL).normalize(),
      startLD2: new Vector3(0, -1, 0).applyQuaternion(qL).normalize(),
      startLPole: c.P.L.pole.clone(),
      cupStart: rig.mugRest.pos.clone(),
      cupStartQ: rig.mugRest.q.clone(),
      steamObj,
      steamStart: steamObj ? steamObj.position.clone() : null,
      autoReleaseAt: c.opts?.control ? Infinity : CUP_READY_AT + fallbackHold(c.opts),
      inviteEmitted: false,
      cupEmitted: false,
      curSlideK: 0,
      curBodyK: 0,
      curSettleK: 0,
      curFaceK: 0,
      releasing: false,
      releaseAt: null,
      relSlideK: 0,
      relBodyK: 0,
      relSettleK: 0,
      relFaceK: 0,
      relCheekW: 0,
      relLWrist: null,
      relLD1: null,
      relLD2: null,
      relLPole: null,
      relRWrist: null,
      relRD1: null,
      relRD2: null,
      relRPole: null,
      relPenHeld: 0,
      unhookRWrist: null,
      unhookRD1: null,
      unhookRD2: null,
      unhookRPole: null,
    };
    if (c.perf.hooks) {
      c.perf.hooks.hairBack = (lc) => Math.max(prevHairBack ? prevHairBack(lc) : lc, st.hairBackW);
      c.perf.hooks.rigUpdate = (P, dt) => {
        const handled = prevRigUpdate ? prevRigUpdate(P, dt) : false;
        if (!handled) rig.update(P, dt);
        if (st.cheekArmW > 0.001) {
          const ct = solveCheekTarget(rig);
          applyCheekArmHingeL(rig, ct.wrist, CHEEK_POLE, ct.qHand, st.cheekArmW);
        }
        return true;
      };
    }
    c.inst.params.qbi3 = st;
  },

  run(c) {
    const { P, rig, perf, t } = c;
    const st = c.inst.params.qbi3;
    const penRest = rig.penRest.pos;
    const camPos = c.look('camera');

    rig._allowNearFaceFlex = true;
    rig._allowCupSupination = 120;
    rig.hairFall = 0;
    P.expr.happy = 0;
    P.expr.relaxed = 0;

    const updateSteam = (cupPos) => {
      if (st.steamObj && st.steamStart) {
        st.steamObj.position.x = st.steamStart.x + (cupPos.x - st.cupStart.x);
        st.steamObj.position.z = st.steamStart.z + (cupPos.z - st.cupStart.z);
      }
    };

    if (!st.releasing) {
      if (c.opts?.control) {
        c.inst.dur = t + TAIL_DUR + 60;
      }
      if (c.inst.cancelAfterLanding || c.opts?.control?.release || t >= st.autoReleaseAt) {
        const handL = rig.nb('leftHand');
        const handR = rig.nb('rightHand');
        const qL = handL ? handL.getWorldQuaternion(new Quaternion()) : new Quaternion();
        const qR = handR ? handR.getWorldQuaternion(new Quaternion()) : new Quaternion();
        st.releasing = true;
        st.releaseAt = t;
        st.relSlideK = st.curSlideK;
        st.relBodyK = st.curBodyK;
        st.relSettleK = st.curSettleK;
        st.relFaceK = st.curFaceK;
        st.relCheekW = st.cheekArmW;
        st.relLWrist = handL ? handL.getWorldPosition(new Vector3()) : rig.effectorWorld('L', 'wrist');
        st.relLD1 = new Vector3(1, 0, 0).applyQuaternion(qL).normalize();
        st.relLD2 = new Vector3(0, -1, 0).applyQuaternion(qL).normalize();
        st.relLPole = P.L.pole.clone();
        st.relRWrist = rig.effectorWorld('R', 'wrist');
        st.relRD1 = new Vector3(-1, 0, 0).applyQuaternion(qR).normalize();
        st.relRD2 = new Vector3(0, -1, 0).applyQuaternion(qR).normalize();
        st.relRPole = P.R.pole.clone();
        st.relPenHeld = P.penHeld;
        c.inst.dur = t + TAIL_DUR;
      }
    }

    if (st.releasing) {
      const dt = Math.max(0, t - st.releaseAt);
      const pullBackK = ease.io(clamp(dt / 0.96, 0, 1));
      const slideK = st.relSlideK * (1 - pullBackK);
      st.curSlideK = slideK;
      const holdingMug = st.relSlideK > 0.001 && dt < 1.02;
      const cupPos = syncMugOnDesk(rig, P, st.cupStart, st.cupStartQ, slideK, holdingMug);
      updateSteam(cupPos);

      const backBodyK = ease.io(clamp((dt - 0.72) / 0.88, 0, 1));
      const bodyK = st.relBodyK * (1 - backBodyK);
      const settleK = st.relSettleK * (1 - ease.io(clamp((dt - 0.68) / 0.62, 0, 1)));
      const faceK = st.relFaceK * (1 - ease.sine(clamp((dt - 0.55) / 0.62, 0, 1)));
      const lDownK = ease.io(clamp((dt - 0.74) / 0.76, 0, 1));

      st.curBodyK = bodyK;
      st.curSettleK = settleK;
      st.curFaceK = faceK;
      st.hairBackW = (0.86 + 0.12 * slideK) * bodyK;
      st.cheekArmW = st.relCheekW * (1 - ease.io(clamp((dt - 0.72) / 0.58, 0, 1)));

      applyFaceMorphs(rig, faceK);
      rig.hairAirK = 1 - 0.92 * bodyK;
      rig.eyeOv = bodyK > 0.45 ? camPos.clone() : null;

      P.hip.set(
        0.012 * bodyK - 0.016 * slideK,
        -0.034 * bodyK - 0.006 * slideK,
        0.044 * bodyK + 0.006 * slideK,
      );
      P.lean.x += 0.195 * bodyK + 0.018 * slideK;
      P.lean.y += -0.022 * bodyK + 0.075 * slideK;
      P.lean.z += -0.055 * bodyK + 0.005 * slideK;
      P.shL.set(0.045 * bodyK, 0.02 * bodyK);
      P.shR.x += -0.065 * bodyK;
      P.shR.y += 0.02 * bodyK - 0.02 * slideK;

      const paperGaze = c.W.toWorld({ s: c.W.cur.s, t: c.W.cur.t, h: 0 });
      const eyeBackK = ease.sine(clamp((dt - 0.76) / 0.40, 0, 1));
      const gazeGoal = dt < 1.62 ? penRest : paperGaze;
      P.gaze.copy(camPos.clone().lerp(gazeGoal, eyeBackK));
      P.headFollow = 0.78 - 0.08 * backBodyK;
      P.head.set(0.058 * bodyK, -0.025 * settleK, -0.215 * settleK);
      P.lid = 0.045 * bodyK;
      P.hl.body = 0.10;
      P.hl.head = 0.09;
      P.hl.gazeHead = 0.09;
      P.still = 0.92 * bodyK;
      P.breath = 0.34 + 0.66 * (1 - bodyK);
      P.noise = 0.12 + 0.88 * (1 - bodyK);

      const baseLPt = c.nbPt(0.105, -0.085, 0.02);
      handFlat(P.L, baseLPt, 'L');
      P.L.grip = 'rest';
      const baseLWrist = rig.wristFor('L', P.L);
      const baseLD1 = P.L.d1.clone();
      const baseLD2 = P.L.d2.clone();
      const baseLPole = P.L.pole.clone();

      const liveCt = solveCheekTarget(rig);
      const fromLWrist = dt < 0.74 ? liveCt.wrist : st.relLWrist;
      const fromLD1 = dt < 0.74 ? liveCt.d1 : st.relLD1;
      const fromLD2 = dt < 0.74 ? liveCt.d2 : st.relLD2;

      P.L.eff = 'wrist';
      P.L.a1 = 'f';
      P.L.a2 = 'p';
      P.L.pos.lerpVectors(fromLWrist, baseLWrist, lDownK);
      P.L.pos.z += 0.022 * arc(lDownK);
      P.L.d1.copy(fromLD1).lerp(baseLD1, lDownK).normalize();
      P.L.d2.copy(fromLD2).lerp(baseLD2, lDownK).normalize();
      P.L.pole.copy(dt < 0.74 ? CHEEK_POLE : st.relLPole).lerp(baseLPole, lDownK);
      P.L.grip = lDownK > 0.55 ? 'rest' : 'flat';
      P.L.fingers = lDownK < 0.96
        ? CHEEK_FINGERS.map((v) => v * (1 - lDownK))
        : null;
      P.L.hl = 0.028;

      if (st.relPenHeld > 0.5) {
        const writing = dt >= 1.25;
        perf.writePause = !writing;
        perf.writeActive = writing;
        if (writing) c.W.speed = 0.95 * perf.energyK;
        handPen(P.R, c.W.toWorld(c.W.cur));
        P.penHeld = 1;
        perf.penInHand = true;
        P.R.hl = 0.028;
      } else if (holdingMug) {
        perf.writePause = true;
        perf.writeActive = false;
        const g = solveHandleGrip(rig, cupPos, CUP_YAW_DELTA * slideK);
        P.R.eff = 'wrist';
        P.R.a1 = 'f';
        P.R.a2 = 'p';
        P.R.pos.copy(g.wrist);
        P.R.d1.copy(g.d1);
        P.R.d2.copy(g.d2);
        P.R.pole.copy(g.pole);
        P.R.grip = 'mug';
        P.R.fingers = HANDLE_FINGERS.slice();
        P.R.hl = 0.020;
        P.penHeld = 0;
        perf.penInHand = false;
      } else if (dt < 1.48) {
        perf.writePause = true;
        perf.writeActive = false;
        if (!st.unhookRWrist) {
          const handR = rig.nb('rightHand');
          const qR = handR ? handR.getWorldQuaternion(new Quaternion()) : new Quaternion();
          st.unhookRWrist = rig.effectorWorld('R', 'wrist');
          st.unhookRD1 = new Vector3(-1, 0, 0).applyQuaternion(qR).normalize();
          st.unhookRD2 = new Vector3(0, -1, 0).applyQuaternion(qR).normalize();
          st.unhookRPole = P.R.pole.clone();
        }
        const startT = st.relSlideK > 0.001 ? 1.02 : 0.18;
        const reachPenK = ease.io(clamp((dt - startT) / (1.46 - startT), 0, 1));
        const abovePen = penRest.clone().add(new Vector3(-0.004, 0.024, -0.008));
        handFlat(P.R, abovePen, 'R');
        P.R.grip = reachPenK > 0.72 ? 'pinch' : 'rest';
        const aboveWrist = rig.wristFor('R', P.R);
        const aboveD1 = P.R.d1.clone();
        const aboveD2 = P.R.d2.clone();
        const abovePole = P.R.pole.clone();

        P.R.eff = 'wrist';
        P.R.pos.lerpVectors(st.unhookRWrist, aboveWrist, reachPenK);
        P.R.pos.y += 0.030 * arc(reachPenK);
        P.R.d1.copy(st.unhookRD1).lerp(aboveD1, reachPenK).normalize();
        P.R.d2.copy(st.unhookRD2).lerp(aboveD2, reachPenK).normalize();
        P.R.pole.copy(st.unhookRPole).lerp(abovePole, reachPenK);
        P.R.fingers = null;
        P.penHeld = 0;
        perf.penInHand = false;
        P.R.hl = 0.028;
      } else {
        P.R.fingers = null;
        const pickK = ease.io(clamp((dt - 1.48) / 0.30, 0, 1));
        const writing = dt >= 1.80;
        perf.writePause = !writing;
        perf.writeActive = writing;
        if (writing) c.W.speed = 0.95 * perf.energyK;
        const above = penRest.clone().add(new Vector3(0, 0.014, 0));
        const tip = c.W.toWorld(c.W.cur);
        if (!writing) tip.y += 0.006 * (1 - pickK);
        handPen(P.R, above.clone().lerp(tip, pickK));
        P.penHeld = ease.sine(clamp((dt - 1.48) / 0.16, 0, 1));
        perf.penInHand = P.penHeld >= 0.5;
        P.R.hl = 0.026;
      }
      return;
    }

    perf.writePause = true;
    perf.writeActive = false;

    const eyeK = ease.sine(clamp((t - 0.16) / 0.32, 0, 1));
    const bodyK = ease.io(clamp((t - 0.22) / 0.86, 0, 1));
    const armLK = ease.io(clamp((t - 0.30) / 0.86, 0, 1));
    const settleK = ease.io(clamp((t - 0.62) / 0.54, 0, 1));
    const faceK = ease.sine(clamp((t - 0.58) / 0.58, 0, 1));
    const slideK = ease.io(clamp((t - 1.60) / (CUP_READY_AT - 1.60), 0, 1));

    st.curBodyK = bodyK;
    st.curSettleK = settleK;
    st.curFaceK = faceK;
    st.curSlideK = slideK;
    st.hairBackW = (0.86 + 0.12 * slideK) * bodyK;
    st.cheekArmW = ease.io(clamp((armLK - 0.18) / 0.82, 0, 1));

    applyFaceMorphs(rig, faceK);
    rig.hairAirK = 1 - 0.92 * bodyK;
    if (eyeK > 0.72) rig.eyeOv = camPos.clone();

    P.hip.set(
      0.012 * bodyK - 0.016 * slideK,
      -0.034 * bodyK - 0.006 * slideK,
      0.044 * bodyK + 0.006 * slideK,
    );
    P.lean.x += 0.195 * bodyK + 0.018 * slideK;
    P.lean.y += -0.022 * bodyK + 0.075 * slideK;
    P.lean.z += -0.055 * bodyK + 0.005 * slideK;
    P.shL.set(0.045 * bodyK, 0.02 * bodyK);
    P.shR.x += -0.065 * bodyK;
    P.shR.y += 0.02 * bodyK - 0.02 * slideK;

    const paperGaze = c.W.toWorld({ s: c.W.cur.s, t: c.W.cur.t, h: 0 });
    P.gaze.copy(paperGaze.clone().lerp(camPos, eyeK));
    P.headFollow = 0.70 + 0.08 * bodyK;
    P.head.set(0.058 * bodyK, -0.025 * settleK, -0.215 * settleK);
    const entryBlink = t >= 0.72 && t <= 1.08 ? Math.sin(Math.PI * ((t - 0.72) / 0.36)) * 0.55 : 0;
    P.lid = 0.045 * settleK + entryBlink;
    P.hl.body = 0.105;
    P.hl.head = 0.095;
    P.hl.gazeHead = 0.095;
    P.still = 0.92 * settleK;
    P.breath = 1 - 0.66 * settleK;
    P.noise = 1 - 0.88 * settleK;
    P.fixate = settleK > 0.6 ? 'lock' : 'auto';
    if (t > 0.68 && t < 1.50) P.blink = false;

    const ct = solveCheekTarget(rig);
    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    P.L.a2 = 'p';
    P.L.pos.lerpVectors(st.startLWrist, ct.wrist, armLK);
    P.L.pos.z += 0.020 * arc(armLK);
    P.L.d1.copy(st.startLD1).lerp(ct.d1, armLK).normalize();
    P.L.d2.copy(st.startLD2).lerp(ct.d2, armLK).normalize();
    P.L.pole.copy(st.startLPole).lerp(CHEEK_POLE, armLK);
    P.L.grip = armLK > 0.35 ? 'flat' : 'rest';
    P.L.fingers = armLK > 0.18 ? CHEEK_FINGERS.map((v) => v * armLK) : null;
    P.L.hl = t >= CHIN_READY_AT ? 0.022 : 0.032;

    if (!st.inviteEmitted && t >= CHIN_READY_AT) {
      st.inviteEmitted = true;
      c.emit(t, 'invite_ready');
    }

    if (t < PUT_PEN_DUR) {
      syncMugOnDesk(rig, P, st.cupStart, st.cupStartQ, 0, false);
      updateSteam(st.cupStart);
      const putK = ease.io(clamp(t / 0.28, 0, 1));
      const putPt = penRest.clone().add(new Vector3(0, 0.004, 0));
      handPen(P.R, st.startRTip.clone().lerp(putPt, putK));
      P.penHeld = 1 - ease.sine(clamp((t - 0.24) / 0.12, 0, 1));
      perf.penInHand = P.penHeld >= 0.5;
      P.R.hl = 0.026;
    } else if (t < CHIN_READY_AT) {
      syncMugOnDesk(rig, P, st.cupStart, st.cupStartQ, 0, false);
      updateSteam(st.cupStart);
      const restRK = ease.io(clamp((t - PUT_PEN_DUR) / 0.52, 0, 1));
      const releasePt = penRest.clone().add(new Vector3(-0.014, 0.018, -0.008));
      const calmRPt = c.nbPt(-0.135, -0.045, 0.014);
      const curR = releasePt.clone().lerp(calmRPt, restRK);
      curR.y += 0.012 * arc(restRK);
      handFlat(P.R, curR, 'R');
      P.R.d1.set(0.24, -0.05, 0.97).normalize();
      P.R.d2.set(0.05, -1, 0.04).normalize();
      P.R.pole.set(-0.36, -0.78, -0.42);
      P.R.grip = 'rest';
      P.R.hl = 0.032;
      P.penHeld = 0;
      perf.penInHand = false;
    } else if (t < 1.60) {
      const reachCupK = ease.io(clamp((t - CHIN_READY_AT) / 0.40, 0, 1));
      const cupPos = syncMugOnDesk(rig, P, st.cupStart, st.cupStartQ, 0, t >= 1.52);
      updateSteam(cupPos);

      const calmRPt = c.nbPt(-0.135, -0.045, 0.014);
      handFlat(P.R, calmRPt, 'R');
      P.R.d1.set(0.24, -0.05, 0.97).normalize();
      P.R.d2.set(0.05, -1, 0.04).normalize();
      P.R.pole.set(-0.36, -0.78, -0.42);
      const fromWrist = rig.wristFor('R', P.R);
      const fromD1 = P.R.d1.clone();
      const fromD2 = P.R.d2.clone();
      const fromPole = P.R.pole.clone();

      const g0 = solveHandleGrip(rig, st.cupStart, 0);
      P.R.eff = 'wrist';
      P.R.a1 = 'f';
      P.R.a2 = 'p';
      P.R.pos.lerpVectors(fromWrist, g0.wrist, reachCupK);
      P.R.pos.y += 0.036 * arc(reachCupK);
      P.R.pos.z += 0.018 * arc(reachCupK);
      P.R.d1.copy(fromD1).lerp(g0.d1, reachCupK).normalize();
      P.R.d2.copy(fromD2).lerp(g0.d2, reachCupK).normalize();
      P.R.pole.copy(fromPole).lerp(g0.pole, reachCupK);
      P.R.grip = reachCupK > 0.55 ? 'mug' : 'loose';
      P.R.fingers = reachCupK > 0.35
        ? HANDLE_FINGERS.map((v) => v * clamp((reachCupK - 0.35) / 0.65, 0, 1))
        : null;
      P.R.hl = 0.024;
      P.penHeld = 0;
      perf.penInHand = false;
    } else {
      const cupPos = syncMugOnDesk(rig, P, st.cupStart, st.cupStartQ, slideK, true);
      updateSteam(cupPos);
      const g = solveHandleGrip(rig, cupPos, CUP_YAW_DELTA * slideK);
      P.R.eff = 'wrist';
      P.R.a1 = 'f';
      P.R.a2 = 'p';
      P.R.pos.copy(g.wrist);
      P.R.d1.copy(g.d1);
      P.R.d2.copy(g.d2);
      P.R.pole.copy(g.pole);
      P.R.grip = 'mug';
      P.R.fingers = HANDLE_FINGERS.slice();
      P.R.hl = 0.018;
      P.penHeld = 0;
      perf.penInHand = false;
    }

    if (!st.cupEmitted && t >= CUP_READY_AT) {
      st.cupEmitted = true;
      c.emit(t, 'cup_forward');
      if (typeof c.opts?.onCupForward === 'function') {
        c.opts.onCupForward();
      }
    }
  },

  end(c) {
    const st = c.inst.params.qbi3;
    if (st) st.cheekArmW = 0;
    if (c.perf.hooks) {
      if (st?.prevHairBack) c.perf.hooks.hairBack = st.prevHairBack;
      else delete c.perf.hooks.hairBack;
      if (st?.prevRigUpdate) c.perf.hooks.rigUpdate = st.prevRigUpdate;
      else delete c.perf.hooks.rigUpdate;
    }
    if (st?.steamObj && st?.steamStart) {
      st.steamObj.position.copy(st.steamStart);
    }
    c.P.mugHeld = 0;
    c.P.cupPath = null;
    c.rig.mug.position.copy(c.rig.mugRest.pos);
    c.rig.mug.quaternion.copy(c.rig.mugRest.q);
    if (!c.rig.mugOnDesk) {
      c.rig.mugOnDesk = true;
      c.rig.emit('cupdown', {});
    }
    c.rig._snapEpoch = (c.rig._snapEpoch || 0) + 1;
    c.rig.hairBack = 0;
    c.rig.hairFall = 0;
    c.rig.hairAirK = 1;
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
