// Invasion level 6: she lays the pen flat on the notebook, turns her upper
// body and head ~60 deg toward the side monitor (eyes first, then torso/head,
// then hand), presses her left index finger pad onto the lower-middle of the
// screen for `hold` ms, slides down ~1 cm, releases, and picks up the pen to
// resume writing.
import { Euler, Quaternion, Vector3 } from 'three';
import { handFlat, handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const TURN_DUR = 1.0;
const REACH_DUR = 0.6;
const SLIDE_DUR = 0.5;
const RETURN_DUR = 1.2;
const TOUCH_AT = TURN_DUR + REACH_DUR; // 1.6 s
const PAD_RADIUS = 0.0095; // index tip centreline to its skin (finger points into the glass)

const DEFAULT_MON_CENTER = new Vector3(0.6, 1.29, -0.12);
const DEFAULT_HER_HEAD = new Vector3(0.05, 1.42, 0.2);
const DEFAULT_MON_SCALE = 0.85;
const DEFAULT_MON_W = 0.5 * DEFAULT_MON_SCALE;
const DEFAULT_MON_H = 0.29 * DEFAULT_MON_SCALE;
const DEFAULT_MON_YAW = -0.7;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const arc = (k) => Math.sin(Math.PI * clamp(k, 0, 1));

function resolveMonitor(optMon) {
  if (optMon && Array.isArray(optMon.center) && optMon.center.length >= 3) {
    const center = new Vector3(Number(optMon.center[0]), Number(optMon.center[1]), Number(optMon.center[2]));
    let normal;
    if (Array.isArray(optMon.normal) && optMon.normal.length >= 3) {
      normal = new Vector3(Number(optMon.normal[0]), Number(optMon.normal[1]), Number(optMon.normal[2])).normalize();
    } else {
      const toHer = DEFAULT_HER_HEAD.clone().sub(center);
      const pitch = -Math.atan2(toHer.y, Math.hypot(toHer.x, toHer.z));
      const q = new Quaternion().setFromEuler(new Euler(pitch, DEFAULT_MON_YAW, 0, 'YXZ'));
      normal = new Vector3(0, 0, 1).applyQuaternion(q).normalize();
    }
    let uAxis = new Vector3(0, 1, 0).cross(normal);
    if (uAxis.lengthSq() < 1e-6) uAxis.set(1, 0, 0);
    else uAxis.normalize();
    const vAxis = normal.clone().cross(uAxis).normalize();
    const w = typeof optMon.w === 'number' ? optMon.w : DEFAULT_MON_W;
    const h = typeof optMon.h === 'number' ? optMon.h : DEFAULT_MON_H;
    return { center, normal, uAxis, vAxis, w, h };
  }

  const center = DEFAULT_MON_CENTER.clone();
  const toHer = DEFAULT_HER_HEAD.clone().sub(center);
  const pitch = -Math.atan2(toHer.y, Math.hypot(toHer.x, toHer.z));
  const q = new Quaternion().setFromEuler(new Euler(pitch, DEFAULT_MON_YAW, 0, 'YXZ'));
  const uAxis = new Vector3(1, 0, 0).applyQuaternion(q).normalize();
  const vAxis = new Vector3(0, 1, 0).applyQuaternion(q).normalize();
  const normal = new Vector3(0, 0, 1).applyQuaternion(q).normalize();
  return { center, normal, uAxis, vAxis, w: DEFAULT_MON_W, h: DEFAULT_MON_H };
}

function holdSeconds(opts) {
  const ms = opts?.hold == null ? 3000 : Number(opts.hold);
  return Math.max(0, Number.isFinite(ms) ? ms : 3000) / 1000;
}

export default {
  name: 'touch_side_monitor',
  zh: '按侧屏',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'need',
  dur: (_, opts) => TOUCH_AT + holdSeconds(opts) + SLIDE_DUR + RETURN_DUR,

  init(c) {
    const mon = resolveMonitor(c.opts?.monitor);
    // Lower-middle of the screen face ("屏面中间偏下的位置").
    const touchPt = mon.center.clone().addScaledVector(mon.vAxis, -0.16 * mon.h);
    const slideEndPt = touchPt.clone().addScaledVector(mon.vAxis, -0.01); // 1 cm downward
    const startL = c.rig.effectorWorld('L', 'tip');
    const startLWrist = c.rig.effectorWorld('L', 'wrist');
    const startRTip = c.W.toWorld(c.W.cur);
    const holdSec = holdSeconds(c.opts);
    c.inst.params.tsm = {
      mon,
      touchPt,
      slideEndPt,
      startL,
      startLWrist,
      startRTip,
      holdSec,
      slideAt: TOUCH_AT + holdSec,
      releaseAt: TOUCH_AT + holdSec + SLIDE_DUR,
      corr: new Vector3(),
      departWrist: null,
      touched: false,
      slid: false,
      released: false,
      aborting: false,
      abortAt: null,
      abortLWrist: startLWrist.clone(),
      abortTurnK: 0,
      abortPenHeld: 0,
    };
  },

  run(c) {
    const { P, rig, perf, t } = c;
    const st = c.inst.params.tsm;
    const { mon } = st;
    rig._allowWideSeatedArm = true;

    P.expr.happy = 0;
    P.expr.relaxed = 0;

    // Early abort via control.release ("control（这里只用来打断）").
    if (!st.aborting && c.opts?.control?.release && t < st.releaseAt) {
      st.aborting = true;
      st.abortAt = t;
      st.abortLWrist.copy(rig.effectorWorld('L', 'wrist'));
      st.abortTurnK = st.curTurnK ?? 0;
      st.abortPenHeld = P.penHeld;
      c.inst.dur = t + RETURN_DUR;
      if (st.touched && !st.released) {
        st.released = true;
        c.emit(t, 'monitor_release');
      }
    }

    const penRest = rig.penRest.pos;
    const rightSupport = c.nbPt(-0.075, -0.02, 0.019);
    const leftRest = c.nbPt(0.105, -0.085, 0.02);

    // Target hand orientation at the screen: finger pointing up-and-across the
    // glass, index finger pad ('p') facing straight into `-mon.normal`.
    // A touch-screen tap: the index points into the glass at ~50 deg (slightly up),
    // the palm faces down and only partly toward the screen, so the curled fingers
    // stay below and behind the index instead of hitting the glass first.
    const reachDir = mon.normal.clone().multiplyScalar(-0.72)
      .addScaledVector(mon.vAxis, 0.30)
      .addScaledVector(mon.uAxis, 0.18)
      .normalize();
    const reachPalm = mon.vAxis.clone().multiplyScalar(-0.80)
      .addScaledVector(mon.normal, -0.45)
      .addScaledVector(mon.uAxis, -0.12)
      .normalize();

    if (st.aborting) {
      const dt = Math.max(0, t - st.abortAt);
      const retK = ease.io(clamp(dt / 0.85, 0, 1));
      const turnK = st.abortTurnK * (1 - retK);
      st.curTurnK = turnK;

      P.lean.x += 0.16;
      P.lean.y += 0.64 * turnK; // ~36.7 deg torso + ~25 deg neck = ~62 deg total turn
      P.lean.z += 0.06 * turnK;
      P.hip.x += 0.10 * turnK;
      P.hip.y -= 0.024 * turnK;
      P.hip.z += 0.022 * turnK;
      P.shL.y += 0.14 * turnK;
      P.shR.y += 0.14 * (1 - 0.35 * turnK);

      const paperGaze = c.W.toWorld({ s: c.W.cur.s, t: c.W.cur.t, h: 0 });
      const lookK = ease.sine(clamp(dt / 0.42, 0, 1));
      P.gaze.copy(st.touchPt.clone().lerp(paperGaze, lookK));
      P.headFollow = 0.72 - 0.30 * turnK;
      P.hl.body = 0.085;
      P.hl.head = 0.078;
      P.hl.gazeHead = 0.078;

      // Left hand retracts cleanly off screen along +normal and settles onto left page.
      const lBack = ease.io(clamp(dt / 0.78, 0, 1));
      handFlat(P.L, leftRest, 'L');
      P.L.grip = 'rest';
      const restWrist = rig.wristFor('L', P.L);
      P.L.eff = 'wrist';
      P.L.pos.lerpVectors(st.abortLWrist, restWrist, lBack);
      P.L.pos.addScaledVector(mon.normal, 0.05 * arc(lBack));
      P.L.pos.y += 0.02 * arc(lBack);
      P.L.d1.lerp(reachDir, 1 - lBack).normalize();
      P.L.d2.lerp(reachPalm, 1 - lBack).normalize();
      P.L.hl = 0.032;

      // Right hand picks up pen and resumes writing.
      if (st.abortPenHeld > 0.5) {
        P.penHeld = 1;
        perf.penInHand = true;
        const writing = dt >= 0.9;
        perf.writePause = !writing;
        perf.writeActive = writing;
        handPen(P.R, c.W.toWorld(c.W.cur));
        P.R.hl = 0.03;
      } else if (dt < 0.48) {
        perf.writePause = true;
        perf.writeActive = false;
        const toPen = ease.io(clamp((dt - 0.12) / 0.36, 0, 1));
        const above = penRest.clone().add(new Vector3(0, 0.025, -0.01));
        handFlat(P.R, rightSupport.clone().lerp(above, toPen), 'R');
        P.R.grip = toPen > 0.5 ? 'pinch' : 'rest';
        P.penHeld = 0;
        perf.penInHand = false;
        P.R.hl = 0.03;
      } else {
        const pickK = ease.io(clamp((dt - 0.48) / 0.44, 0, 1));
        const writing = dt >= 0.96;
        perf.writePause = !writing;
        perf.writeActive = writing;
        if (writing) c.W.speed = 0.95 * perf.energyK;
        const above = penRest.clone().add(new Vector3(0, 0.018, 0));
        const tip = c.W.toWorld(c.W.cur);
        if (!writing) tip.y += 0.008 * (1 - pickK);
        handPen(P.R, above.clone().lerp(tip, pickK));
        P.penHeld = ease.sine(clamp((dt - 0.48) / 0.18, 0, 1));
        perf.penInHand = P.penHeld >= 0.5;
        P.R.hl = 0.028;
      }
      return;
    }

    const tSlide = st.slideAt;
    const tRel = st.releaseAt;

    // 1) Torso & head ~60 deg turn envelope: eyes lead at 0..0.28 s, torso/head turn 0.16..1.00 s
    //    to ~62 deg total three-quarter profile (torso ~37 deg + neck ~25 deg, eyes doing the rest),
    //    hold steadily through press + slide, and turn back during tRel+0.10 .. tRel+0.96 s.
    const turnIn = ease.io(clamp((t - 0.16) / (TURN_DUR - 0.16), 0, 1));
    const turnOut = ease.io(clamp((t - (tRel + 0.10)) / 0.86, 0, 1));
    const turnK = turnIn * (1 - turnOut);
    st.curTurnK = turnK;

    P.lean.x += 0.16;
    P.lean.y += 0.64 * turnK;
    P.lean.z += 0.06 * turnK;
    P.hip.x += 0.10 * turnK;
    P.hip.y -= 0.024 * turnK;
    P.hip.z += 0.022 * turnK;
    P.shL.y += 0.16 * ease.io(clamp((t - 0.80) / 0.72, 0, 1)) * (1 - ease.io(clamp((t - tRel) / 0.68, 0, 1)));
    P.shR.y += 0.14 * (1 - 0.35 * turnK);

    // Gaze leads: eyes move to screen touch target first (0..0.26 s), head follows smoothly to ~62 deg
    // (headFollow blends 0.72 -> 0.41 as she turns toward the z=-0.12 side monitor so her neck never over-twists),
    // and eyes return to pen/paper first during return (tRel..tRel+0.34 s).
    const eyeIn = ease.sine(clamp(t / 0.26, 0, 1));
    const headTurnGate = ease.io(clamp((t - 0.14) / 0.78, 0, 1)) * (1 - ease.io(clamp((t - (tRel + 0.08)) / 0.78, 0, 1)));
    const eyeOut = ease.sine(clamp((t - tRel) / 0.34, 0, 1));
    const paperGaze = c.W.toWorld({ s: c.W.cur.s, t: c.W.cur.t, h: 0 });
    const screenFocus = t >= tSlide && t <= tRel
      ? st.touchPt.clone().lerp(st.slideEndPt, ease.io(clamp((t - tSlide) / SLIDE_DUR, 0, 1)))
      : st.touchPt;
    const returnGaze = t < tRel + 0.65 ? penRest : paperGaze;
    if (t < tRel) {
      P.gaze.copy(paperGaze.clone().lerp(screenFocus, eyeIn));
    } else {
      P.gaze.copy(screenFocus.clone().lerp(returnGaze, eyeOut));
    }
    // Keep head quiet during initial 0..0.14 s eye lead, then follow to ~61-63 deg world head yaw.
    const leadHold = 1 - ease.io(clamp(t / 0.24, 0, 1)) * (1 - headTurnGate);
    P.headFollow = (0.72 - 0.31 * eyeIn * (1 - eyeOut)) * (0.45 + 0.55 * leadHold);
    P.hl.body = 0.085;
    P.hl.head = 0.075;
    P.hl.gazeHead = 0.075;
    P.still = 0.68 * ease.sine(clamp((t - 1.3) / 0.35, 0, 1)) * (1 - ease.sine(clamp((t - tRel) / 0.35, 0, 1)));
    P.noise = 1 - 0.65 * P.still;
    if (t < 2.0) P.blink = false;

    // 2) Right hand: puts pen flat on notebook (0..0.46 s), rests quietly on page while turned,
    //    then picks up pen (tRel+0.36 .. tRel+0.98 s) and resumes writing.
    if (t < 0.46) {
      perf.writePause = true;
      perf.writeActive = false;
      const putK = ease.io(clamp(t / 0.38, 0, 1));
      const putTarget = penRest.clone().add(new Vector3(0, 0.005, 0));
      handPen(P.R, st.startRTip.clone().lerp(putTarget, putK));
      P.penHeld = 1 - ease.sine(clamp((t - 0.32) / 0.14, 0, 1));
      perf.penInHand = P.penHeld >= 0.5;
      P.R.hl = 0.028;
    } else if (t < tRel + 0.36) {
      perf.writePause = true;
      perf.writeActive = false;
      const settleR = ease.io(clamp((t - 0.46) / 0.38, 0, 1));
      const releasePos = penRest.clone().add(new Vector3(-0.018, 0.024, -0.022));
      handFlat(P.R, releasePos.lerp(rightSupport, settleR), 'R');
      P.R.grip = 'rest';
      P.penHeld = 0;
      perf.penInHand = false;
      P.R.hl = 0.035;
    } else if (t < tRel + 0.62) {
      perf.writePause = true;
      perf.writeActive = false;
      const reachPen = ease.io(clamp((t - (tRel + 0.36)) / 0.26, 0, 1));
      const above = penRest.clone().add(new Vector3(0, 0.022, -0.008));
      handFlat(P.R, rightSupport.clone().lerp(above, reachPen), 'R');
      P.R.grip = reachPen > 0.55 ? 'pinch' : 'rest';
      P.penHeld = 0;
      perf.penInHand = false;
      P.R.hl = 0.028;
    } else {
      const toPage = ease.io(clamp((t - (tRel + 0.62)) / 0.36, 0, 1));
      const writing = t >= tRel + 0.98;
      perf.writePause = !writing;
      perf.writeActive = writing;
      if (writing) c.W.speed = 0.95 * perf.energyK;
      const above = penRest.clone().add(new Vector3(0, 0.014, 0));
      const tip = c.W.toWorld(c.W.cur);
      if (!writing) tip.y += 0.008 * (1 - toPage);
      handPen(P.R, above.clone().lerp(tip, toPage));
      P.penHeld = ease.sine(clamp((t - (tRel + 0.62)) / 0.16, 0, 1));
      perf.penInHand = P.penHeld >= 0.5;
      P.R.hl = 0.026;
    }

    // 3) Left hand: stays on page until she looks at screen, lifts gently near end of turn (0.76..1.00 s),
    //    reaches index finger pad onto screen over 1.00..1.60 s ("伸指 0.6 秒"), holds `hold`,
    //    slides down 1 cm over tSlide..tRel ("下滑 0.5 秒"), detaches at tRel, and returns to page.
    if (t < 0.76) {
      handFlat(P.L, leftRest, 'L');
      P.L.grip = 'rest';
      P.L.hl = 0.035;
      st.corr.set(0, 0, 0);
    } else if (t < tRel) {
      // Closed-loop correction from solved leftIndexDistal pad center to target point.
      const prepK = ease.io(clamp((t - 0.76) / 0.24, 0, 1));
      const reachK = ease.io(clamp((t - TURN_DUR) / REACH_DUR, 0, 1));

      const prepPt = leftRest.clone()
        .add(new Vector3(0.11, 0.08, -0.05))
        .lerp(st.touchPt.clone().addScaledVector(mon.normal, 0.11), 0.32);

      let glassTarget;
      if (t < TOUCH_AT) {
        glassTarget = st.touchPt.clone().addScaledVector(mon.normal, 0.095 * (1 - reachK));
      } else if (t < tSlide) {
        glassTarget = st.touchPt.clone();
      } else {
        // Slide downward 1 cm along -vAxis over 0.42 s, then ease off glass in the final 0.08 s to release cleanly at tRel.
        const slideMoveK = ease.io(clamp((t - tSlide) / 0.42, 0, 1));
        const detachK = ease.in ? ease.in(clamp((t - (tRel - 0.07)) / 0.07, 0, 1)) : clamp((t - (tRel - 0.07)) / 0.07, 0, 1) ** 2;
        glassTarget = st.touchPt.clone()
          .addScaledVector(mon.vAxis, -0.01 * slideMoveK)
          .addScaledVector(mon.normal, 0.012 * detachK);
      }

      const desiredPadCenter = glassTarget.clone().addScaledVector(mon.normal, PAD_RADIUS);

      const tipPos = t < TURN_DUR
        ? leftRest.clone().lerp(prepPt, prepK)
        : prepPt.clone().lerp(desiredPadCenter, reachK);
      if (t >= TURN_DUR && t < TOUCH_AT) {
        tipPos.y += 0.02 * arc(reachK);
      }

      // Pad correction: compare the solved pad with what was commanded last frame
      // (not with the final glass target, or the remaining approach winds up into
      // a push through the screen), smoothed and small.
      if (reachK > 0.55 && st.lastCmd) {
        const idxMid = rig.nb('leftIndexIntermediate').getWorldPosition(new Vector3());
        const idxDist = rig.nb('leftIndexDistal').getWorldPosition(new Vector3());
        const solvedPadCenter = idxDist.clone().addScaledVector(idxDist.clone().sub(idxMid), 0.72);
        const err = st.lastCmd.clone().sub(solvedPadCenter);
        st.corr.lerp(st.corr.clone().add(err), 0.2);
        st.corr.clampLength(0, 0.03);
      } else {
        st.corr.multiplyScalar(0.8);
      }
      st.lastCmd = tipPos.clone();
      tipPos.add(st.corr);
      // never command the pad behind the glass
      const depth = tipPos.clone().sub(mon.center).dot(mon.normal);
      if (depth < PAD_RADIUS) tipPos.addScaledVector(mon.normal, PAD_RADIUS - depth);

      const orientK = ease.io(clamp((t - 0.78) / 0.70, 0, 1));
      const h = P.L;
      h.eff = 'tip';
      h.a1 = 'f';
      h.a2 = 'p';
      h.pos.copy(tipPos);
      h.d1.set(-0.25, -0.05, 1).lerp(reachDir, orientK).normalize();
      h.d2.set(0, -1, 0).lerp(reachPalm, orientK).normalize();
      h.pole.set(0.46, -0.7, -0.54).lerp(new Vector3(0.3, -0.93, -0.2), orientK);
      h.grip = 'rest';
      h.grip2 = 'point';
      h.gmix = orientK;
      // Soft natural finger offsets: index gently extended (pad flat, not hyper-locked),
      // thumb & middle/ring/little naturally curled into palm ("掌心和其他手指自然收着").
      h.fingers = [-0.10 * orientK, 0.05 * orientK, -0.16 * orientK, -0.14 * orientK, -0.12 * orientK];
      h.hl = t >= TOUCH_AT - 0.08 ? 0.012 : 0.024;

      if (!st.touched && t >= TOUCH_AT) {
        st.touched = true;
        c.emit(TOUCH_AT, 'monitor_touch');
        c.opts?.onTouch?.();
      }
      if (!st.slid && t >= tSlide) {
        st.slid = true;
        c.emit(tSlide, 'monitor_slide');
        c.opts?.onSlide?.();
      }
    } else {
      if (!st.released) {
        st.released = true;
        c.emit(tRel, 'monitor_release');
      }
      if (!st.departWrist) {
        st.departWrist = rig.effectorWorld('L', 'wrist');
      }
      const backK = ease.io(clamp((t - tRel) / 0.82, 0, 1));
      handFlat(P.L, leftRest, 'L');
      P.L.grip = 'rest';
      const restWrist = rig.wristFor('L', P.L);

      const h = P.L;
      h.eff = 'wrist';
      h.pos.lerpVectors(st.departWrist, restWrist, backK);
      h.pos.addScaledVector(mon.normal, 0.055 * arc(backK));
      h.pos.y += 0.022 * arc(backK);
      h.d1.set(-0.25, -0.05, 1).lerp(reachDir, 1 - backK).normalize();
      h.d2.set(0, -1, 0).lerp(reachPalm, 1 - backK).normalize();
      h.pole.set(0.46, -0.7, -0.54).lerp(new Vector3(0.3, -0.93, -0.2), 1 - backK);
      h.grip = 'rest';
      h.grip2 = backK < 0.98 ? 'point' : null;
      h.gmix = 1 - backK;
      h.fingers = backK < 0.98
        ? [-0.10 * (1 - backK), 0.05 * (1 - backK), -0.16 * (1 - backK), -0.14 * (1 - backK), -0.12 * (1 - backK)]
        : null;
      h.hl = 0.028;
    }
  },

  end(c) {
    c.rig._allowWideSeatedArm = false;
    c.rig.eyeOv = null;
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
      Promise.resolve().then(() => {
        if (!perf.penInHand && !perf.layers.body && !perf.queue.length) {
          perf._start('body', { name: 'pen_take', opts: {} }, true);
        }
      });
    }
  },
};
