// Invasion level 1: while the player types in DM or QBox, she pauses her pen
// ~1 cm above the page, shifts her eyes to the typing spot first (~0.3 s), and
// lets her head follow only halfway after 0.7-1.0 s with shoulders still.
import { Quaternion, Vector3 } from 'three';
import { handPen } from '../stage/actions.js';
import { EYES_ALONE, ease } from '../stage/rig.js';

const MAX_DUR = 60;
const TAIL_DUR = 1.6;
const EYE_DUR = 0.3;
const HEAD_DELAY = 0.8;
const HEAD_DUR = 0.88;
const JUMP_PAUSE = 0.5;
const DEFAULT_TARGET = new Vector3(1.85, 1.15, 1.55);
const HEAD_REF = new Vector3(0, 1.41, 0.04);
const PAGE_CENTER = new Vector3(0.02, 1.012, 0.42);

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function readTarget(raw, out) {
  if (!raw) return false;
  if (typeof raw.x === 'number' && typeof raw.y === 'number' && typeof raw.z === 'number') {
    out.set(raw.x, raw.y, raw.z);
    return true;
  }
  if (Array.isArray(raw) && raw.length >= 3) {
    out.set(Number(raw[0]), Number(raw[1]), Number(raw[2]));
    return true;
  }
  return false;
}

function halfwayHeadPoint(targetPt, out = new Vector3()) {
  const vp = PAGE_CENTER.clone().sub(HEAD_REF).normalize();
  const vt = targetPt.clone().sub(HEAD_REF).normalize();
  const y0 = Math.atan2(vp.x, vp.z);
  const p0 = Math.atan2(-vp.y, Math.hypot(vp.x, vp.z));
  const y1 = Math.atan2(vt.x, vt.z);
  const p1 = Math.atan2(-vt.y, Math.hypot(vt.x, vt.z));
  let dy = y1 - y0;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  const yh = clamp(y0 + dy * 0.56, -0.56, 0.56);
  const ph = clamp(p0 + (p1 - p0) * 0.54, -0.1, 0.86);
  const cp = Math.cos(ph);
  return out.set(
    HEAD_REF.x + Math.sin(yh) * cp * 1.45,
    HEAD_REF.y - Math.sin(ph) * 1.45,
    HEAD_REF.z + Math.cos(yh) * cp * 1.45,
  );
}

function clampedEyeWorld(rig, worldTarget) {
  const head = rig.nb('head');
  const lEye = rig.nb('leftEye');
  const rEye = rig.nb('rightEye');
  if (!head || !lEye || !rEye) return worldTarget.clone();
  const eyeMid = lEye.getWorldPosition(new Vector3())
    .add(rEye.getWorldPosition(new Vector3()))
    .multiplyScalar(0.5);
  const hq = head.getWorldQuaternion(new Quaternion());
  const localDir = worldTarget.clone().sub(eyeMid).applyQuaternion(hq.clone().invert());
  const dist = Math.max(0.35, localDir.length());
  const yaw = clamp(Math.atan2(localDir.x, localDir.z), -0.235, 0.235);
  const pit = clamp(Math.atan2(localDir.y, Math.hypot(localDir.x, localDir.z)), -0.16, 0.14);
  const cp = Math.cos(pit);
  const clampedLocal = new Vector3(Math.sin(yaw) * cp * dist, Math.sin(pit) * dist, Math.cos(yaw) * cp * dist);
  return clampedLocal.applyQuaternion(hq).add(eyeMid);
}

export default {
  name: 'attention_glance',
  zh: '视线跟随',
  group: 'story',
  layer: 'body',
  hands: 'R',
  pen: 'need',
  dur: () => MAX_DUR,

  init(c) {
    const startTip = c.W.toWorld(c.W.cur);
    const paperPt = c.W.toWorld({ s: c.W.cur.s, t: c.W.cur.t, h: 0 });
    const hoverPt = paperPt.clone().add(new Vector3(0, 0.01, 0));
    const initHead = c.perf.penFix.lengthSq() > 1e-4 ? c.perf.penFix.clone() : paperPt.clone();
    c.inst.params.ag = {
      startTip,
      paperPt,
      hoverPt,
      initHead,
      lastValid: DEFAULT_TARGET.clone(),
      hasTarget: false,
      activeTarget: DEFAULT_TARGET.clone(),
      eyeFrom: paperPt.clone(),
      eyeStart: 0,
      curEye: paperPt.clone(),
      headFrom: initHead.clone(),
      headTo: halfwayHeadPoint(DEFAULT_TARGET),
      headStart: HEAD_DELAY,
      curHead: initHead.clone(),
      pendingJump: false,
      pendingTarget: DEFAULT_TARGET.clone(),
      jumpAt: -1,
      glanceOnAt: null,
      releasing: false,
      releaseAt: null,
      relEyeFrom: paperPt.clone(),
      relHeadFrom: initHead.clone(),
    };
  },

  run(c) {
    const { P, rig, perf, t } = c;
    const st = c.inst.params.ag;

    // Preserve seated writing torso and shoulder posture: shoulders never rotate.
    P.lean.x += 0.16;
    P.shR.y += 0.14;
    P.penHeld = 1;
    perf.penInHand = true;
    P.headFollow = 0.72;
    P.eyeSoft = EYES_ALONE;
    P.expr.happy = 0;
    P.expr.relaxed = 0;

    if (!st.releasing) {
      const sample = new Vector3();
      const raw = typeof c.opts?.target === 'function' ? c.opts.target() : c.opts?.target;
      if (readTarget(raw, sample)) {
        st.lastValid.copy(sample);
        if (!st.hasTarget) {
          st.hasTarget = true;
          st.activeTarget.copy(sample);
          st.headTo.copy(halfwayHeadPoint(sample));
        }
      } else if (!st.hasTarget) {
        st.hasTarget = true;
        st.activeTarget.copy(st.lastValid);
        st.headTo.copy(halfwayHeadPoint(st.lastValid));
      }

      // Target jumped to another region -> hold still for 0.5 s first, then follow.
      if (t > 0.04) {
        const ref = st.pendingJump ? st.pendingTarget : st.activeTarget;
        const da = ref.clone().sub(HEAD_REF).normalize();
        const db = st.lastValid.clone().sub(HEAD_REF).normalize();
        const ang = Math.acos(clamp(da.dot(db), -1, 1));
        const dist = ref.distanceTo(st.lastValid);
        if (ang > 0.14 || dist > 0.28) {
          st.pendingJump = true;
          st.pendingTarget.copy(st.lastValid);
          st.jumpAt = t;
        } else if (!st.pendingJump) {
          st.activeTarget.lerp(st.lastValid, 0.25);
          st.headTo.copy(halfwayHeadPoint(st.activeTarget));
        }
      }

      if (st.pendingJump && t >= st.jumpAt + JUMP_PAUSE) {
        st.pendingJump = false;
        st.eyeFrom.copy(st.curEye);
        st.eyeStart = t;
        st.headFrom.copy(st.curHead);
        st.activeTarget.copy(st.pendingTarget);
        st.headTo.copy(halfwayHeadPoint(st.activeTarget));
        st.headStart = t + 0.75;
      }

      if (c.opts?.control?.release || t >= MAX_DUR - TAIL_DUR) {
        st.releasing = true;
        st.releaseAt = t;
        st.relEyeFrom.copy(st.curEye);
        st.relHeadFrom.copy(st.curHead);
        c.inst.dur = t + TAIL_DUR;
      }
    }

    if (!st.releasing) {
      perf.writePause = true;
      perf.writeActive = false;

      // Pen tip stops ~1 cm above paper; pen stays in right hand.
      const liftK = ease.sine(clamp(t / 0.22, 0, 1));
      const penPos = st.startTip.clone().lerp(st.hoverPt, liftK);
      handPen(P.R, penPos);
      P.R.hl = 0.03;

      const eyeK = ease.sine(clamp((t - st.eyeStart) / EYE_DUR, 0, 1));
      st.curEye.lerpVectors(st.eyeFrom, st.activeTarget, eyeK);

      if (st.glanceOnAt == null && t >= EYE_DUR) {
        st.glanceOnAt = t;
      }
      if (st.glanceOnAt != null) {
        c.emit(st.glanceOnAt, 'glance_on');
      }

      const headK = t < st.headStart ? 0 : ease.io(clamp((t - st.headStart) / HEAD_DUR, 0, 1));
      st.curHead.lerpVectors(st.headFrom, st.headTo, headK);

      P.gaze.copy(st.curHead);
      rig.eyeOv = clampedEyeWorld(rig, st.curEye);
      P.hl.gazeHead = 0.068;
      P.hl.head = 0.068;
      P.lid = 0.08 * (1 - 0.85 * eyeK);
      P.still = 0.65 * eyeK;
      P.noise = 1 - 0.6 * eyeK;
      if (t < 1.9) P.blink = false;
    } else {
      c.emit(st.releaseAt, 'glance_back');
      const dt = Math.max(0, t - st.releaseAt);

      // 1) Eyes return to the paper first (~0.28 s).
      const eyeBackK = ease.sine(clamp(dt / 0.28, 0, 1));
      const livePaper = c.W.toWorld({ s: c.W.cur.s, t: c.W.cur.t, h: 0 });
      st.curEye.lerpVectors(st.relEyeFrom, livePaper, eyeBackK);

      // 2) 0.8 s after release, head returns straight to the page (starts moving at 0.24 s, arrives by 0.82 s).
      const headBackK = ease.io(clamp((dt - 0.24) / 0.58, 0, 1));
      st.curHead.lerpVectors(st.relHeadFrom, livePaper, headBackK);

      // 3) Another 0.5 s later (~1.30 s after release), drop pen onto paper and resume writing.
      const dropK = ease.io(clamp((dt - 1.18) / 0.18, 0, 1));
      const writing = dt >= 1.32;
      perf.writePause = !writing;
      perf.writeActive = writing;
      if (writing) {
        c.W.speed = 0.95 * perf.energyK;
      }
      const writePt = c.W.toWorld(c.W.cur);
      const penPos = st.hoverPt.clone().lerp(writePt, dropK);
      handPen(P.R, penPos);
      P.R.hl = 0.028;

      P.gaze.copy(st.curHead);
      rig.eyeOv = dt < 0.95 ? clampedEyeWorld(rig, st.curEye) : null;
      P.hl.gazeHead = 0.068;
      P.hl.head = 0.068;
      P.lid = 0.012 + 0.068 * headBackK;
      P.still = 0.65 * (1 - headBackK);
      P.noise = 0.4 + 0.6 * headBackK;
    }
  },

  end(c) {
    c.rig.eyeOv = null;
    c.perf.writePause = false;
    c.perf.penInHand = true;
    c.P.penHeld = 1;
  },
};
