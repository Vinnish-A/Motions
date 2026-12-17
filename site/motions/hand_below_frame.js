// Invasion level 7: she lays the pen flat on the paper, leans slightly forward
// in her seat looking straight below the camera lens, and slowly lowers her
// right hand past the bottom border of the live-stream frame until release or
// `hold` expires, then lifts her hand back up and picks up the pen to write.
import { PerspectiveCamera, Vector3 } from 'three';
import { handFlat, handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const PUT_PEN_DUR = 0.42;
const LOWER_DUR = 1.5;
const RETURN_DUR = 1.8;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const arc = (k) => Math.sin(Math.PI * clamp(k, 0, 1));

function holdSeconds(opts) {
  const ms = opts?.hold == null ? 25000 : Number(opts.hold);
  return Math.max(0, Number.isFinite(ms) ? ms : 25000) / 1000;
}

function makeStreamCamera(cfg) {
  const camCfg = cfg?.camera || { pos: [0, 1.52, 1.55], look: [0, 1.27, 0], fov: 30 };
  const cam = new PerspectiveCamera(camCfg.fov || 30, 16 / 9, 0.03, 30);
  cam.position.set(...(camCfg.pos || [0, 1.52, 1.55]));
  cam.lookAt(...(camCfg.look || [0, 1.27, 0]));
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

function leadingFingertipNdcY(rig, streamCam) {
  let minNdcY = Infinity;
  for (const [midName, distName] of [
    ['rightIndexIntermediate', 'rightIndexDistal'],
    ['rightMiddleIntermediate', 'rightMiddleDistal'],
    ['rightRingIntermediate', 'rightRingDistal'],
  ]) {
    const mid = rig.nb(midName);
    const dist = rig.nb(distName);
    if (!mid || !dist) continue;
    const pMid = mid.getWorldPosition(new Vector3());
    const pDist = dist.getWorldPosition(new Vector3());
    const tip = pDist.clone().addScaledVector(pDist.clone().sub(pMid), 0.85);
    const ndc = tip.project(streamCam);
    if (ndc.y < minNdcY) minNdcY = ndc.y;
  }
  return minNdcY;
}

export default {
  name: 'hand_below_frame',
  zh: '手伸出画外',
  group: 'story',
  layer: 'body',
  hands: 'R',
  pen: 'need',
  dur: (_, opts) => LOWER_DUR + holdSeconds(opts) + RETURN_DUR,

  init(c) {
    const holdSec = holdSeconds(c.opts);
    const streamCam = makeStreamCamera(c.cfg);
    const camPos = c.cfg?.camera?.pos || [0, 1.52, 1.55];
    // Straight below the camera lens ("眼睛看向画面下方，也就是镜头的正下方").
    const belowLensTarget = new Vector3(camPos[0], 0.82, camPos[2] - 0.06);
    c.inst.params.hbf = {
      streamCam,
      belowLensTarget,
      startRTip: c.W.toWorld(c.W.cur),
      holdLimit: LOWER_DUR + holdSec,
      offframeFired: false,
      returning: false,
      returnAt: null,
      returnFromWrist: null,
      returnFromLeanK: 0,
      returnPenHeld: 0,
    };
  },

  run(c) {
    const { P, rig, perf, t } = c;
    const st = c.inst.params.hbf;
    const penRest = rig.penRest.pos;
    const deskTop = c.cfg?.desk?.top ?? 1.0;
    rig._allowWideSeatedArm = true;

    P.expr.happy = 0;
    P.expr.relaxed = 0;

    // Trigger 1.8 s return tail once control.release becomes true or hold expires.
    if (!st.returning && (c.opts?.control?.release || t >= st.holdLimit)) {
      st.returning = true;
      st.returnAt = t;
      st.returnFromWrist = rig.effectorWorld('R', 'wrist');
      st.returnFromLeanK = st.curLeanK ?? 0;
      st.returnPenHeld = P.penHeld;
      c.inst.dur = t + RETURN_DUR;
      c.emit(t, 'hand_return_start');
    }

    // Out-of-frame target pose: the stream frame's bottom edge meets the desk top
    // at z ~ 0.40 (wrist height: z ~ 0.49), so with the forward lean below the whole
    // hand slides past it toward the lens and only the forearm stays in frame.
    // The tip target is past her reach on purpose: the arm ends extended, not locked.
    const outTip = new Vector3(-0.018, deskTop + 0.024, 0.72);
    const outDir = new Vector3(0.05, -0.10, 0.994).normalize();
    const outPalm = new Vector3(0.0, -0.995, -0.10).normalize();
    const outPole = new Vector3(-0.42, -0.76, -0.46);

    if (st.returning) {
      const dt = Math.max(0, t - st.returnAt);
      const bodyBackK = ease.io(clamp((dt - 0.08) / 1.08, 0, 1));
      const leanK = st.returnFromLeanK * (1 - bodyBackK);
      st.curLeanK = leanK;

      P.lean.x += 0.16 + 0.30 * leanK;
      P.lean.y += -0.18 * leanK;
      P.hip.y -= 0.024 * leanK;
      P.hip.z += 0.045 * leanK;
      P.shR.y += 0.14 + 0.22 * leanK;

      // Eyes return from below-frame back to pen first, then follow writing cursor.
      const paperGaze = c.W.toWorld({ s: c.W.cur.s, t: c.W.cur.t, h: 0 });
      const eyeBackK = ease.sine(clamp((dt - 0.18) / 0.58, 0, 1));
      const returnFocus = dt < 1.15 ? penRest : paperGaze;
      P.gaze.copy(st.belowLensTarget.clone().lerp(returnFocus, eyeBackK));
      P.headFollow = 0.56 + 0.16 * eyeBackK;
      P.hl.body = 0.09;
      P.hl.head = 0.085;
      P.hl.gazeHead = 0.085;
      P.still = 0.72 * (1 - ease.sine(clamp(dt / 0.5, 0, 1)));
      P.noise = 1 - 0.68 * P.still;

      if (st.returnPenHeld > 0.5) {
        // Early abort while pen was still in hand during first 0.35 s.
        const writing = dt >= 0.7;
        perf.writePause = !writing;
        perf.writeActive = writing;
        if (writing) c.W.speed = 0.95 * perf.energyK;
        handPen(P.R, c.W.toWorld(c.W.cur));
        P.penHeld = 1;
        perf.penInHand = true;
        P.R.hl = 0.03;
      } else if (dt < 1.02) {
        // 0.00..1.02 s: lift hand smoothly back into frame above penRest.
        perf.writePause = true;
        perf.writeActive = false;
        const liftK = ease.io(clamp(dt / 1.02, 0, 1));
        const abovePen = penRest.clone().add(new Vector3(-0.005, 0.024, -0.01));
        handFlat(P.R, abovePen, 'R');
        P.R.grip = liftK > 0.72 ? 'pinch' : 'rest';
        const targetWrist = rig.wristFor('R', P.R);

        P.R.eff = 'wrist';
        P.R.pos.lerpVectors(st.returnFromWrist, targetWrist, liftK);
        P.R.pos.y += 0.028 * arc(liftK);
        P.R.d1.lerp(outDir, 1 - liftK).normalize();
        P.R.d2.lerp(outPalm, 1 - liftK).normalize();
        P.R.pole.lerp(outPole, 1 - liftK);
        P.R.grip2 = liftK < 0.85 ? 'frame_touch' : null;
        P.R.gmix = liftK < 0.85 ? (1 - liftK / 0.85) : 0;
        P.penHeld = 0;
        perf.penInHand = false;
        P.R.hl = 0.032;
      } else {
        // 1.02..1.80 s: pick up pen and settle back into writing.
        const pickK = ease.io(clamp((dt - 1.02) / 0.44, 0, 1));
        const writing = dt >= 1.48;
        perf.writePause = !writing;
        perf.writeActive = writing;
        if (writing) c.W.speed = 0.95 * perf.energyK;
        const above = penRest.clone().add(new Vector3(0, 0.016, 0));
        const tip = c.W.toWorld(c.W.cur);
        if (!writing) tip.y += 0.008 * (1 - pickK);
        handPen(P.R, above.clone().lerp(tip, pickK));
        P.penHeld = ease.sine(clamp((dt - 1.02) / 0.18, 0, 1));
        perf.penInHand = P.penHeld >= 0.5;
        P.R.hl = 0.028;
      }
      return;
    }

    // 1) Forward lean & gaze straight below camera lens:
    //    Eyes shift first (0..0.32 s), head & slight seated forward lean follow (0.18..1.32 s).
    const eyeIn = ease.sine(clamp(t / 0.32, 0, 1));
    const leanK = ease.io(clamp((t - 0.18) / 1.14, 0, 1));
    st.curLeanK = leanK;

    P.lean.x += 0.16 + 0.30 * leanK;
    P.lean.y += -0.18 * leanK;
    P.hip.y -= 0.024 * leanK;
    P.hip.z += 0.045 * leanK;
    P.shR.y += 0.14 + 0.22 * leanK;

    const paperGaze = c.W.toWorld({ s: c.W.cur.s, t: c.W.cur.t, h: 0 });
    P.gaze.copy(paperGaze.clone().lerp(st.belowLensTarget, eyeIn));
    P.headFollow = 0.72 - 0.16 * leanK;
    P.hl.body = 0.095;
    P.hl.head = 0.088;
    P.hl.gazeHead = 0.088;
    P.still = 0.72 * ease.sine(clamp((t - 1.15) / 0.4, 0, 1));
    P.noise = 1 - 0.68 * P.still;
    if (t < 2.2) P.blink = false;

    // 2) Right hand: places pen on paper (0..0.42 s), then slowly glides/lowers across the
    //    bottom border of the live-stream frame (0.42..1.50 s) and holds out of frame.
    perf.writePause = true;
    perf.writeActive = false;

    if (t < PUT_PEN_DUR) {
      const putK = ease.io(clamp(t / 0.34, 0, 1));
      const putTarget = penRest.clone().add(new Vector3(0, 0.005, 0));
      handPen(P.R, st.startRTip.clone().lerp(putTarget, putK));
      P.penHeld = 1 - ease.sine(clamp((t - 0.28) / 0.14, 0, 1));
      perf.penInHand = P.penHeld >= 0.5;
      P.R.hl = 0.028;
    } else {
      const lowerK = ease.io(clamp((t - PUT_PEN_DUR) / (LOWER_DUR - PUT_PEN_DUR), 0, 1));
      const releaseStart = penRest.clone().add(new Vector3(-0.012, 0.020, -0.008));

      handFlat(P.R, releaseStart, 'R');
      const baseD1 = P.R.d1.clone();
      const baseD2 = P.R.d2.clone();
      const basePole = P.R.pole.clone();

      const curTip = releaseStart.clone().lerp(outTip, lowerK);
      // Slight gentle lift as hand clears the laid pen, then low smooth glide past bottom frame edge.
      curTip.y += 0.014 * Math.sin(Math.PI * Math.pow(lowerK, 0.75)) * (1 - 0.55 * lowerK);

      const h = P.R;
      h.eff = 'tip';
      h.a1 = 'f';
      h.a2 = 'p';
      h.pos.copy(curTip);
      h.d1.copy(baseD1).lerp(outDir, lowerK).normalize();
      h.d2.copy(baseD2).lerp(outPalm, lowerK).normalize();
      h.pole.copy(basePole).lerp(outPole, lowerK);
      h.grip = 'rest';
      h.grip2 = 'frame_touch';
      h.gmix = lowerK;
      h.hl = 0.028;
      P.penHeld = 0;
      perf.penInHand = false;

      if (!st.offframeFired) {
        const ndcY = leadingFingertipNdcY(rig, st.streamCam);
        if (ndcY <= -1.0) {
          st.offframeFired = true;
          c.emit(t, 'hand_offframe');
          c.opts?.onOffframe?.();
        }
      }
    }
  },

  end(c) {
    c.rig._allowWideSeatedArm = false;
    c.rig.eyeOv = null;
    c.P.R.fingers = null;
    c.P.R.grip2 = null;
    c.P.R.gmix = 0;
    c.perf.writePause = false;
    if (c.completed) {
      c.perf.penInHand = true;
      c.P.penHeld = 1;
    } else if (!c.perf.penInHand) {
      const perf = c.perf;
      // Cut off with the pen lying on the paper: whatever cut in plays first, but the idle picker's next
      // choice is the base loop (pen_take, write), not one more pen-less interlude (blow_cocoa, stretch...)
      perf.brain.prev = null;
      Promise.resolve().then(() => {
        if (!perf.penInHand && !perf.layers.body && !perf.queue.length) {
          perf._start('body', { name: 'pen_take', opts: {} }, true);
        }
      });
    }
  },
};
