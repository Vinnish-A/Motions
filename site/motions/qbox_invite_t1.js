// QBox minigame invite level 1: nothing uncovered yet.
// Sequence: stop writing & lay pen gently on notebook -> eyes lift up through half-lidded
// lashes to lock onto camera -> left elbow rests on desk, open left palm cradles her
// tilted left jaw & cheek with slender fingers softly framing her outer left cheekbone
// (Koharu Hidaka diner-style boneless cheek-in-palm allure + eerie female-ghost stillness,
// asymmetric languid shoulders, curved yearning brows, softly parted teasing smile) ->
// emit invite_ready at 1.2 s -> infinite hold with subtle breathing & calm vertical hair
// until control.release -> lower hand, pick up pen, resume writing (~1.2 s).
import { Matrix4, Quaternion, Vector3 } from 'three';
import { handFlat, handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const ENTER_DUR = 1.2;
const TAIL_DUR = 1.2;
const DEFAULT_HOLD = 5.0;
const PUT_PEN_DUR = 0.36;

const FACE_MORPHS = [
  ['Fcl_BRW_Sorrow', 0.34],
  ['Fcl_BRW_Fun', 0.24],
  ['Momo_EYELID_Aloof_L', 0.30],
  ['Momo_EYELID_Aloof_R', 0.30],
  ['Fcl_EYE_Sorrow', 0.22],
  ['Momo_LOWERLID_Tight_L', 0.22],
  ['Momo_LOWERLID_Tight_R', 0.22],
  ['Fcl_EYE_HighlightHide', 0.38],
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

export default {
  name: 'qbox_invite_t1',
  zh: '托着下巴，嘴角带笑',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'need',
  interruptible: true,
  dur: (_r, opts) => (opts?.control ? 1e6 : ENTER_DUR + fallbackHold(opts) + TAIL_DUR),

  init(c) {
    if (c.perf.layers?.head) c.perf._stop('head', false);
    const handL = c.rig.nb('leftHand');
    const qL = handL ? handL.getWorldQuaternion(new Quaternion()) : new Quaternion();
    const prevHairBack = c.perf.hooks?.hairBack;
    const prevRigUpdate = c.perf.hooks?.rigUpdate;

    const st = {
      prevHairBack,
      prevRigUpdate,
      hairBackW: 0,
      cheekArmW: 0,
      startRTip: c.W.toWorld(c.W.cur),
      startLWrist: c.rig.effectorWorld('L', 'wrist'),
      startLD1: new Vector3(1, 0, 0).applyQuaternion(qL).normalize(),
      startLD2: new Vector3(0, -1, 0).applyQuaternion(qL).normalize(),
      startLPole: c.P.L.pole.clone(),
      autoReleaseAt: c.opts?.control ? Infinity : ENTER_DUR + fallbackHold(c.opts),
      readyEmitted: false,
      releasing: false,
      releaseAt: null,
      relLWrist: null,
      relLD1: null,
      relLD2: null,
      relLPole: null,
      relRWrist: null,
      relBodyK: 0,
      relSettleK: 0,
      relFaceK: 0,
      relCheekW: 0,
      relPenHeld: 0,
      curBodyK: 0,
      curSettleK: 0,
      curFaceK: 0,
    };
    if (c.perf.hooks) {
      c.perf.hooks.hairBack = (lc) => Math.max(prevHairBack ? prevHairBack(lc) : lc, st.hairBackW);
      c.perf.hooks.rigUpdate = (P, dt) => {
        const handled = prevRigUpdate ? prevRigUpdate(P, dt) : false;
        if (!handled) c.rig.update(P, dt);
        if (st.cheekArmW > 0.001) {
          const ct = solveCheekTarget(c.rig);
          applyCheekArmHingeL(c.rig, ct.wrist, CHEEK_POLE, ct.qHand, st.cheekArmW);
        }
        return true;
      };
    }
    c.inst.params.qbi1 = st;
  },

  run(c) {
    const { P, rig, perf, t } = c;
    const st = c.inst.params.qbi1;
    const penRest = rig.penRest.pos;
    const camPos = c.look('camera');

    rig._allowNearFaceFlex = true;
    rig._allowCupSupination = 120;
    rig.hairFall = 0;
    P.expr.happy = 0;
    P.expr.relaxed = 0;

    if (!st.releasing) {
      if (c.opts?.control) {
        c.inst.dur = t + TAIL_DUR + 60;
      }
      if (c.opts?.control?.release || t >= st.autoReleaseAt) {
        const handL = rig.nb('leftHand');
        const qL = handL ? handL.getWorldQuaternion(new Quaternion()) : new Quaternion();
        st.releasing = true;
        st.releaseAt = t;
        st.relLWrist = handL ? handL.getWorldPosition(new Vector3()) : rig.effectorWorld('L', 'wrist');
        st.relLD1 = new Vector3(1, 0, 0).applyQuaternion(qL).normalize();
        st.relLD2 = new Vector3(0, -1, 0).applyQuaternion(qL).normalize();
        st.relLPole = P.L.pole.clone();
        st.relRWrist = rig.effectorWorld('R', 'wrist');
        st.relBodyK = st.curBodyK;
        st.relSettleK = st.curSettleK;
        st.relFaceK = st.curFaceK;
        st.relCheekW = st.cheekArmW;
        st.relPenHeld = P.penHeld;
        c.inst.dur = t + TAIL_DUR;
      }
    }

    if (st.releasing) {
      const dt = Math.max(0, t - st.releaseAt);
      const backBodyK = ease.io(clamp((dt - 0.04) / 0.80, 0, 1));
      const bodyK = st.relBodyK * (1 - backBodyK);
      const settleK = st.relSettleK * (1 - ease.io(clamp(dt / 0.58, 0, 1)));
      const faceK = st.relFaceK * (1 - ease.sine(clamp(dt / 0.54, 0, 1)));
      const lDownK = ease.io(clamp((dt - 0.02) / 0.72, 0, 1));

      st.curBodyK = bodyK;
      st.curSettleK = settleK;
      st.curFaceK = faceK;
      st.hairBackW = 0.86 * bodyK;
      st.cheekArmW = st.relCheekW * (1 - ease.io(clamp(dt / 0.56, 0, 1)));

      applyFaceMorphs(rig, faceK);
      rig.hairAirK = 1 - 0.90 * bodyK;
      rig.eyeOv = bodyK > 0.45 ? camPos.clone() : null;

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

      if (st.relPenHeld > 0.5) {
        const writing = dt >= 0.65;
        perf.writePause = !writing;
        perf.writeActive = writing;
        if (writing) c.W.speed = 0.95 * perf.energyK;
        handPen(P.R, c.W.toWorld(c.W.cur));
        P.penHeld = 1;
        perf.penInHand = true;
        P.R.hl = 0.028;
      } else if (dt < 0.58) {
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

    perf.writePause = true;
    perf.writeActive = false;

    if (t < PUT_PEN_DUR) {
      const putK = ease.io(clamp(t / 0.28, 0, 1));
      const putPt = penRest.clone().add(new Vector3(0, 0.004, 0));
      handPen(P.R, st.startRTip.clone().lerp(putPt, putK));
      P.penHeld = 1 - ease.sine(clamp((t - 0.24) / 0.12, 0, 1));
      perf.penInHand = P.penHeld >= 0.5;
      P.R.hl = 0.026;
    } else {
      const restRK = ease.io(clamp((t - PUT_PEN_DUR) / 0.56, 0, 1));
      const releasePt = penRest.clone().add(new Vector3(-0.014, 0.018, -0.008));
      const calmRPt = c.nbPt(-0.135, -0.045, 0.014);
      const curR = releasePt.clone().lerp(calmRPt, restRK);
      curR.y += 0.012 * arc(restRK);
      handFlat(P.R, curR, 'R');
      P.R.d1.set(0.24, -0.05, 0.97).normalize();
      P.R.d2.set(0.05, -1, 0.04).normalize();
      P.R.pole.set(-0.36, -0.78, -0.42);
      P.R.grip = 'rest';
      P.R.hl = 0.034;
      P.penHeld = 0;
      perf.penInHand = false;
    }

    const eyeK = ease.sine(clamp((t - 0.16) / 0.32, 0, 1));
    const bodyK = ease.io(clamp((t - 0.22) / 0.86, 0, 1));
    const armK = ease.io(clamp((t - 0.30) / 0.86, 0, 1));
    const settleK = ease.io(clamp((t - 0.62) / 0.54, 0, 1));
    const faceK = ease.sine(clamp((t - 0.58) / 0.58, 0, 1));

    st.curBodyK = bodyK;
    st.curSettleK = settleK;
    st.curFaceK = faceK;
    st.hairBackW = 0.86 * bodyK;
    st.cheekArmW = ease.io(clamp((armK - 0.18) / 0.82, 0, 1));

    applyFaceMorphs(rig, faceK);
    rig.hairAirK = 1 - 0.90 * bodyK;
    if (eyeK > 0.72) rig.eyeOv = camPos.clone();

    P.hip.set(0.012 * bodyK, -0.034 * bodyK, 0.044 * bodyK);
    P.lean.x += 0.195 * bodyK;
    P.lean.y += -0.022 * bodyK;
    P.lean.z += -0.055 * bodyK;
    P.shL.set(0.045 * bodyK, 0.02 * bodyK);
    P.shR.x += -0.065 * bodyK;
    P.shR.y += 0.02 * bodyK;

    const paperGaze = c.W.toWorld({ s: c.W.cur.s, t: c.W.cur.t, h: 0 });
    P.gaze.copy(paperGaze.clone().lerp(camPos, eyeK));
    P.headFollow = 0.70 + 0.08 * bodyK;
    P.head.set(0.058 * bodyK, -0.025 * settleK, -0.215 * settleK);

    // One slow, languid sultry blink (0.72..1.08s) settling into half-lidded upward gaze
    const entryBlink = t >= 0.72 && t <= 1.08 ? Math.sin(Math.PI * ((t - 0.72) / 0.36)) * 0.55 : 0;
    P.lid = 0.045 * settleK + entryBlink;
    P.hl.body = 0.11;
    P.hl.head = 0.095;
    P.hl.gazeHead = 0.095;

    P.still = 0.90 * settleK;
    P.breath = 1 - 0.64 * settleK;
    P.noise = 1 - 0.86 * settleK;
    P.fixate = settleK > 0.6 ? 'lock' : 'auto';
    if (t > 0.68 && t < 1.50) P.blink = false;

    const ct = solveCheekTarget(rig);
    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    P.L.a2 = 'p';
    P.L.pos.lerpVectors(st.startLWrist, ct.wrist, armK);
    P.L.pos.z += 0.020 * arc(armK);
    P.L.d1.copy(st.startLD1).lerp(ct.d1, armK).normalize();
    P.L.d2.copy(st.startLD2).lerp(ct.d2, armK).normalize();
    P.L.pole.copy(st.startLPole).lerp(CHEEK_POLE, armK);
    P.L.grip = armK > 0.35 ? 'flat' : 'rest';
    P.L.fingers = armK > 0.18 ? CHEEK_FINGERS.map((v) => v * armK) : null;
    P.L.hl = t >= ENTER_DUR ? 0.024 : 0.032;

    if (!st.readyEmitted && t >= ENTER_DUR) {
      st.readyEmitted = true;
      c.emit(t, 'invite_ready');
    }
  },

  end(c) {
    const st = c.inst.params.qbi1;
    if (st) st.cheekArmW = 0;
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
