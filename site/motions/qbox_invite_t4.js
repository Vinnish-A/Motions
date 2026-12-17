// QBox minigame invite level 4: asked about Day 0 or pressed her origin.
// Sequence: stop writing & lay pen flat on notebook -> lift head squarely to camera
// while her soft open left palm cradles her lower-left jaw/cheek (same feminine open-palm
// cradle as t1, contrasting uncannily with her upright smileless doll face and pitch-black
// lightless eyes) -> at 1.2 s emit invite_ready and freeze 100% motionless (0.000 mm:
// no breathing, no blink, no micro-drift, hair completely still) across infinite hold ->
// on control.release, perform ONE very slow deliberate blink (~0.6 s) while still motionless,
// then lower hand, pick up pen, and resume writing (~1.8 s total close).
import { Matrix4, Quaternion, Vector3 } from 'three';
import { handFlat, handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const ENTER_DUR = 1.2;
const BLINK_DUR = 0.60;
const TAIL_DUR = 1.8;
const DEFAULT_HOLD = 5.0;
const PUT_PEN_DUR = 0.36;

const FACE_MORPHS = [
  ['Fcl_BRW_Sorrow', 0.22],
  ['Momo_EYELID_Aloof_L', 0.28],
  ['Momo_EYELID_Aloof_R', 0.28],
  ['Fcl_EYE_Sorrow', 0.18],
  ['Momo_LOWERLID_Tight_L', 0.34],
  ['Momo_LOWERLID_Tight_R', 0.34],
  ['Fcl_EYE_HighlightHide', 0.98],
  ['Fcl_MTH_Small', 0.12],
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
  name: 'qbox_invite_t4',
  zh: '托着下巴，正脸无笑，完全不动',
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
      hardFrozen: false,
      frozenTarget: null,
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
        if (st.hardFrozen) {
          // Freeze body, head & hair springs at exact 0.000 mm while allowing slow eyelid morph on release!
          c.rig.update(P, 0);
          const ct = st.frozenTarget || solveCheekTarget(c.rig);
          applyCheekArmHingeL(c.rig, ct.wrist, CHEEK_POLE, ct.qHand, 1.0);
          return true;
        }
        const handled = prevRigUpdate ? prevRigUpdate(P, dt) : false;
        if (!handled) c.rig.update(P, dt);
        if (st.cheekArmW > 0.001) {
          const ct = st.frozenTarget && st.releasing && (c.t - st.releaseAt) < BLINK_DUR
            ? st.frozenTarget
            : solveCheekTarget(c.rig);
          applyCheekArmHingeL(c.rig, ct.wrist, CHEEK_POLE, ct.qHand, st.cheekArmW);
        }
        return true;
      };
    }
    c.inst.params.qbi4 = st;
  },

  run(c) {
    const { P, rig, perf, t } = c;
    const st = c.inst.params.qbi4;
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

      // Phase A of release (0.00..0.60 s): body & hair remain immobile while she performs ONE very slow blink!
      if (dt < BLINK_DUR && st.relPenHeld < 0.5) {
        st.hardFrozen = true;
        const u = clamp(dt / 0.58, 0, 1);
        const blinkCurve = Math.pow(Math.sin(Math.PI * u), 0.85);
        st.hairBackW = 0.86 * st.relBodyK;
        st.cheekArmW = 1.0;
        applyFaceMorphs(rig, st.relFaceK * (1 - 0.15 * u));
        rig.unc.noBreath = true;
        rig.hairAirK = 0;
        rig.eyeOv = camPos.clone();

        P.hip.set(0.010 * st.relBodyK, -0.034 * st.relBodyK, 0.044 * st.relBodyK);
        P.lean.x += 0.195 * st.relBodyK;
        P.lean.y += -0.010 * st.relBodyK;
        P.lean.z += -0.030 * st.relBodyK;
        P.shL.set(0.035 * st.relBodyK, 0.02 * st.relBodyK);
        P.shR.x += -0.045 * st.relBodyK;
        P.shR.y += 0.02 * st.relBodyK;

        P.gaze.copy(camPos);
        P.headFollow = 0.78;
        P.head.set(0.082 * st.relBodyK, 0, -0.015 * st.relSettleK);
        P.lid = 0.025 + 0.975 * blinkCurve;
        P.hl.head = 0.005;
        P.blink = false;
        P.fixate = 'lock';
        P.still = 1;
        P.breath = 0;
        P.noise = 0;

        // Advance lid spring explicitly while keeping body/hair dt = 0 via hardFrozen!
        rig.s?.lid?.to?.(P.lid, 0.018, 1 / 60);

        const ct = st.frozenTarget || solveCheekTarget(rig);
        P.L.eff = 'wrist';
        P.L.a1 = 'f';
        P.L.a2 = 'p';
        P.L.pos.copy(ct.wrist);
        P.L.d1.copy(ct.d1);
        P.L.d2.copy(ct.d2);
        P.L.pole.copy(CHEEK_POLE);
        P.L.grip = 'flat';
        P.L.fingers = CHEEK_FINGERS.slice();
        P.L.hl = 0.016;

        const calmRPt = c.nbPt(-0.135, -0.045, 0.014);
        handFlat(P.R, calmRPt, 'R');
        P.R.d1.set(0.24, -0.05, 0.97).normalize();
        P.R.d2.set(0.05, -1, 0.04).normalize();
        P.R.pole.set(-0.36, -0.78, -0.42);
        P.R.grip = 'rest';
        P.R.hl = 0.020;
        P.penHeld = 0;
        perf.penInHand = false;
        perf.writePause = true;
        perf.writeActive = false;
        return;
      }

      // Phase B of release (0.60..1.80 s): lower hand, pick up pen, resume writing.
      st.hardFrozen = false;
      rig.unc.noBreath = false;
      const mDt = st.relPenHeld > 0.5 ? dt : Math.max(0, dt - BLINK_DUR);
      const backBodyK = ease.io(clamp((mDt - 0.04) / 0.80, 0, 1));
      const bodyK = st.relBodyK * (1 - backBodyK);
      const settleK = st.relSettleK * (1 - ease.io(clamp(mDt / 0.56, 0, 1)));
      const faceK = st.relFaceK * (1 - ease.sine(clamp(mDt / 0.55, 0, 1)));
      const lDownK = ease.io(clamp((mDt - 0.02) / 0.72, 0, 1));

      st.curBodyK = bodyK;
      st.curSettleK = settleK;
      st.curFaceK = faceK;
      st.hairBackW = 0.86 * bodyK;
      st.cheekArmW = st.relCheekW * (1 - ease.io(clamp(mDt / 0.56, 0, 1)));

      applyFaceMorphs(rig, faceK);
      rig.hairAirK = 1 - 0.96 * bodyK;
      rig.eyeOv = bodyK > 0.45 ? camPos.clone() : null;

      P.hip.set(0.010 * bodyK, -0.034 * bodyK, 0.044 * bodyK);
      P.lean.x += 0.195 * bodyK;
      P.lean.y += -0.010 * bodyK;
      P.lean.z += -0.030 * bodyK;
      P.shL.set(0.035 * bodyK, 0.02 * bodyK);
      P.shR.x += -0.045 * bodyK;
      P.shR.y += 0.02 * bodyK;

      const paperGaze = c.W.toWorld({ s: c.W.cur.s, t: c.W.cur.t, h: 0 });
      const eyeBackK = ease.sine(clamp(mDt / 0.36, 0, 1));
      const gazeGoal = mDt < 0.78 ? penRest : paperGaze;
      P.gaze.copy(camPos.clone().lerp(gazeGoal, eyeBackK));
      P.headFollow = 0.78 - 0.08 * backBodyK;
      P.head.set(0.082 * bodyK, 0, -0.015 * settleK);
      P.lid = 0.025 * bodyK;
      P.hl.body = 0.10;
      P.hl.head = 0.09;
      P.hl.gazeHead = 0.09;
      P.still = 0.94 * bodyK;
      P.breath = 1 - bodyK;
      P.noise = 1 - bodyK;

      const baseLPt = c.nbPt(0.105, -0.085, 0.02);
      handFlat(P.L, baseLPt, 'L');
      P.L.grip = 'rest';
      const baseLWrist = rig.wristFor('L', P.L);
      const baseLD1 = P.L.d1.clone();
      const baseLD2 = P.L.d2.clone();
      const baseLPole = P.L.pole.clone();

      const fromWrist = st.frozenTarget ? st.frozenTarget.wrist : st.relLWrist;
      P.L.eff = 'wrist';
      P.L.pos.lerpVectors(fromWrist, baseLWrist, lDownK);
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
        const writing = mDt >= 0.65;
        perf.writePause = !writing;
        perf.writeActive = writing;
        if (writing) c.W.speed = 0.95 * perf.energyK;
        handPen(P.R, c.W.toWorld(c.W.cur));
        P.penHeld = 1;
        perf.penInHand = true;
        P.R.hl = 0.028;
      } else if (mDt < 0.58) {
        perf.writePause = true;
        perf.writeActive = false;
        const reachPenK = ease.io(clamp((mDt - 0.24) / 0.34, 0, 1));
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
        const pickK = ease.io(clamp((mDt - 0.58) / 0.34, 0, 1));
        const writing = mDt >= 0.94;
        perf.writePause = !writing;
        perf.writeActive = writing;
        if (writing) c.W.speed = 0.95 * perf.energyK;
        const above = penRest.clone().add(new Vector3(0, 0.014, 0));
        const tip = c.W.toWorld(c.W.cur);
        if (!writing) tip.y += 0.006 * (1 - pickK);
        handPen(P.R, above.clone().lerp(tip, pickK));
        P.penHeld = ease.sine(clamp((mDt - 0.58) / 0.16, 0, 1));
        perf.penInHand = P.penHeld >= 0.5;
        P.R.hl = 0.026;
      }
      return;
    }

    // === Entry (0..1.2 s) & Inhuman Dead-Frozen Hold (1.2 s..release) ===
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
      P.R.hl = 0.030;
      P.penHeld = 0;
      perf.penInHand = false;
    }

    const eyeK = ease.sine(clamp((t - 0.16) / 0.30, 0, 1));
    const bodyK = ease.io(clamp((t - 0.20) / 0.82, 0, 1));
    const armK = ease.io(clamp((t - 0.30) / 0.80, 0, 1));
    const settleK = ease.io(clamp((t - 0.62) / 0.48, 0, 1));
    const faceK = ease.sine(clamp((t - 0.36) / 0.68, 0, 1));

    st.curBodyK = bodyK;
    st.curSettleK = settleK;
    st.curFaceK = faceK;
    st.hairBackW = 0.86 * bodyK;
    st.cheekArmW = ease.io(clamp((armK - 0.18) / 0.82, 0, 1));

    applyFaceMorphs(rig, faceK);
    rig.hairAirK = 1 - settleK;
    rig.unc.noBreath = settleK > 0.85;
    if (eyeK > 0.70) rig.eyeOv = camPos.clone();

    P.hip.set(0.010 * bodyK, -0.034 * bodyK, 0.044 * bodyK);
    P.lean.x += 0.195 * bodyK;
    P.lean.y += -0.010 * bodyK;
    P.lean.z += -0.030 * bodyK;
    P.shL.set(0.035 * bodyK, 0.02 * bodyK);
    P.shR.x += -0.045 * bodyK;
    P.shR.y += 0.02 * bodyK;

    const paperGaze = c.W.toWorld({ s: c.W.cur.s, t: c.W.cur.t, h: 0 });
    P.gaze.copy(paperGaze.clone().lerp(camPos, eyeK));
    P.headFollow = 0.70 + 0.08 * bodyK;
    P.head.set(0.082 * bodyK, 0, -0.015 * settleK);
    P.lid = 0.025 * settleK;
    P.hl.body = t >= 1.05 ? 0.035 : 0.095;
    P.hl.head = t >= 1.05 ? 0.030 : 0.085;
    P.hl.gazeHead = t >= 1.05 ? 0.030 : 0.085;

    P.still = settleK;
    P.breath = 1 - settleK;
    P.noise = 1 - settleK;
    P.fixate = settleK > 0.5 ? 'lock' : 'auto';
    if (t >= 0.55) P.blink = false;

    const ct = st.frozenTarget || solveCheekTarget(rig);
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
    P.L.hl = t >= 1.05 ? 0.016 : 0.030;

    if (!st.readyEmitted && t >= ENTER_DUR) {
      st.readyEmitted = true;
      const finalCt = solveCheekTarget(rig);
      st.frozenTarget = finalCt;
      applyCheekArmHingeL(rig, finalCt.wrist, CHEEK_POLE, finalCt.qHand, 1.0);
      for (let i = 0; i < 24; i++) {
        applyCheekArmHingeL(rig, finalCt.wrist, CHEEK_POLE, finalCt.qHand, 1.0);
        rig.vrm?.springBoneManager?.update(1 / 60);
      }
      st.hardFrozen = true;
      c.emit(t, 'invite_ready');
    }
  },

  end(c) {
    const st = c.inst.params.qbi4;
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
