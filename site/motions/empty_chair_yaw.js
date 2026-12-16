// Act 4 empty-chair period: she is out of frame; only the empty study chair
// rotates around its own vertical shaft toward `deg` (positive = screen-right,
// clamped to [-25, 25], 0 = centered) over `ms` (default 3000 ms), pausing
// twice in the middle like someone seated scooting little by little with their
// feet (`chair_stop` emitted at each pause), holding the final angle with zero
// bounce-back, and chaining seamlessly with `act4_empty_turn` and subsequent
// `empty_chair_yaw` calls.
import { handPen } from '../stage/actions.js';

const DEG2RAD = Math.PI / 180;
const CHAIR_PIVOT_Z = -0.13; // vertical gas-lift shaft z in room.js study_chair_group

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// Smooth quick foot-push followed by long bearing-friction creep to dead stop:
// p(0)=0, p(1)=1, p'(0)=0, p'(1)=0, strictly monotonic (zero overshoot/bounce-back).
function pushStop(s) {
  const u = clamp(s, 0, 1);
  const a = 1 - Math.pow(1 - u, 2.2);
  return a * a * (3 - 2 * a);
}

// 3 scoots separated by 2 dead-still pauses ("中间顿两下，像有人坐在上面用脚一点一点蹭着转"):
// - Scoot 1: u in [0.00, 0.25] -> 0.00 .. 0.36
// - Pause 1: u in [0.25, 0.42] -> holds 0.36 (emits chair_stop #1 at u = 0.25)
// - Scoot 2: u in [0.42, 0.67] -> 0.36 .. 0.74
// - Pause 2: u in [0.67, 0.82] -> holds 0.74 (emits chair_stop #2 at u = 0.67)
// - Scoot 3: u in [0.82, 1.00] -> 0.74 .. 1.00
const STOP_1_U = 0.25;
const RESUME_1_U = 0.42;
const STOP_2_U = 0.67;
const RESUME_2_U = 0.82;

function scootProgress(u) {
  const k = clamp(u, 0, 1);
  if (k <= STOP_1_U) return 0.36 * pushStop(k / STOP_1_U);
  if (k <= RESUME_1_U) return 0.36;
  if (k <= STOP_2_U) return 0.36 + 0.38 * pushStop((k - RESUME_1_U) / (STOP_2_U - RESUME_1_U));
  if (k <= RESUME_2_U) return 0.74;
  return 0.74 + 0.26 * pushStop((k - RESUME_2_U) / (1 - RESUME_2_U));
}

function durationSeconds(opts) {
  const ms = opts?.ms == null ? 3000 : Number(opts.ms);
  const sec = (Number.isFinite(ms) ? ms : 3000) / 1000;
  return clamp(sec, 0.5, 10);
}

function oval(g, x, y, w, h, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  g.fill();
}

// Pixel-identical 2D room-chair renderer matching `chair(c)` in `slow-room.js`
// (`act4_empty_turn` ends at `a = 0, dent = 1`), so `act4_empty_turn` ->
// `empty_chair_yaw` -> `WW.stage.rig.releaseEmptyChair()` connects with zero seam.
function ensure2DChairOverlay(c) {
  const stg = globalThis.WW?.stage;
  const bg = stg?.host?.querySelector?.('img');
  const gl = stg?.renderer?.domElement;
  if (!bg || !gl || !gl.parentNode) return null;

  if (c.rig._emptyChair2D && c.rig._emptyChair2D.el.isConnected) {
    return c.rig._emptyChair2D;
  }

  // Seamlessly take over any static canvas left behind by `act4_empty_turn` (`holdChair: true`).
  if (typeof c.rig.releaseEmptyChair === 'function') {
    c.rig.releaseEmptyChair();
  }

  const el = document.createElement('canvas');
  el.width = 1024;
  el.height = 576;
  Object.assign(el.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
  });
  gl.before(el);
  const g = el.getContext('2d');
  g.scale(2, 2);

  const overlay = {
    el,
    g,
    bg,
    dent: 1,
    draw(a) {
      const x = 253 - 14 * Math.sin(a);
      const w = 75 * Math.cos(a);
      const dent = overlay.dent;
      g.clearRect(0, 0, 512, 288);
      const wall = g.createLinearGradient(176, 0, 329, 0);
      wall.addColorStop(0, '#22222d');
      wall.addColorStop(1, '#514850');
      g.fillStyle = wall;
      g.fillRect(177, 77, 151, 158);
      g.save();
      g.beginPath();
      g.rect(140, 68, 205, 167);
      g.clip();
      g.translate(x, 0);
      g.transform(1, 0.075 * Math.sin(a), 0, 1, 0, 0);
      g.fillStyle = '#101321';
      g.beginPath();
      g.roundRect(-w - 17 * Math.sin(a), 78, 2 * w + 17 * Math.sin(a), 159, 12);
      g.fill();
      g.drawImage(bg, 671, 294, 557, 577, -w, 78, w * 2, 155);
      const seat = g.createLinearGradient(0, 207, 0, 238);
      seat.addColorStop(0, '#121423');
      seat.addColorStop(0.65, '#343448');
      seat.addColorStop(1, '#10111c');
      oval(g, 10 * Math.sin(a), 227, 75, 19, seat);
      g.shadowColor = '#070811';
      g.shadowBlur = 12;
      const crease = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      crease.addColorStop(0, `rgba(4,5,11,${0.83 * dent})`);
      crease.addColorStop(0.8, `rgba(10,11,21,${0.45 * dent})`);
      crease.addColorStop(1, 'transparent');
      g.translate(0, 219 + 7 * dent);
      g.scale(51, 13);
      oval(g, 0, 0, 1, 1, crease);
      g.restore();
    },
  };

  c.rig._emptyChair2D = overlay;
  c.rig.releaseEmptyChair = () => {
    overlay.el.remove();
    delete c.rig._emptyChair2D;
    c.rig._emptyChairYaw = 0;
    c.env?.resetChairAndDesk?.();
    delete c.rig.releaseEmptyChair;
  };
  return overlay;
}

function applyChairYaw(c, yawRad, overlay) {
  c.rig._emptyChairYaw = yawRad;
  // Rotate 3D study_chair_group purely around its vertical shaft (0, y, -0.13).
  const dx = -CHAIR_PIVOT_Z * Math.sin(yawRad);
  const dz = CHAIR_PIVOT_Z * (1 - Math.cos(yawRad));
  c.env?.setChairOffset?.(dx, 0, dz, yawRad);
  overlay?.draw(yawRad);
}

function restoreSeatedWriting(c) {
  if (typeof c.rig.releaseEmptyChair === 'function') {
    c.rig.releaseEmptyChair();
  } else {
    if (c.rig._emptyChair2D) {
      c.rig._emptyChair2D.el.remove();
      delete c.rig._emptyChair2D;
    }
    c.env?.resetChairAndDesk?.();
  }
  c.rig._emptyChairYaw = 0;
  c.rig.vrm.scene.visible = true;
  if (c.rig.pen) c.rig.pen.visible = true;
  c.rig._penW = 1;
  c.rig.penFall = null;
  c.P.penHeld = 1;
  c.perf.penInHand = true;
  c.perf.writePause = false;
}

export default {
  name: 'empty_chair_yaw',
  zh: '空椅转向',
  group: 'story',
  layer: 'body',
  hands: 'none',
  pen: 'any',
  dur: (_, opts) => durationSeconds(opts),

  init(c) {
    const startYaw = typeof c.rig._emptyChairYaw === 'number' ? c.rig._emptyChairYaw : 0;
    let targetDeg;
    if (c.opts?.deg != null && Number.isFinite(Number(c.opts.deg))) {
      targetDeg = clamp(Number(c.opts.deg), -25, 25);
    } else {
      targetDeg = Math.abs(startYaw) > 0.02 ? 0 : 15;
    }
    const targetYaw = targetDeg * DEG2RAD;
    const totalDur = durationSeconds(c.opts);

    // Hide character, keep pen lying quietly on the notebook (matching act4_empty_turn).
    c.rig.vrm.scene.visible = false;
    c.rig._penW = 0;
    c.rig.penFall = null;
    c.P.penHeld = 0;
    c.perf.penInHand = false;
    c.perf.writePause = true;
    c.perf.writeActive = false;
    if (c.rig.pen && c.rig.penRest) {
      c.rig.pen.visible = true;
      c.rig.pen.position.copy(c.rig.penRest.pos);
      c.rig.pen.quaternion.copy(c.rig.penRest.q);
    }

    const overlay = ensure2DChairOverlay(c);
    applyChairYaw(c, startYaw, overlay);

    c.inst.params.ecy = {
      startYaw,
      targetYaw,
      totalDur,
      stop1At: STOP_1_U * totalDur,
      stop2At: STOP_2_U * totalDur,
      stop1Fired: false,
      stop2Fired: false,
      aborted: false,
      overlay,
    };
  },

  run(c) {
    const st = c.inst.params.ecy;
    const { P, perf, t } = c;

    // Interruption via control.release: immediately restore seated writing posture with pen in right hand.
    if (!st.aborted && c.opts?.control?.release) {
      st.aborted = true;
      restoreSeatedWriting(c);
      c.inst.dur = t + 0.04;
    }

    if (st.aborted) {
      P.lean.x += 0.16;
      P.shR.y += 0.14;
      P.penHeld = 1;
      perf.penInHand = true;
      perf.writePause = false;
      perf.writeActive = true;
      handPen(P.R, c.W.toWorld(c.W.cur));
      P.gaze.copy(perf.penFix);
      return;
    }

    c.rig.vrm.scene.visible = false;
    c.rig._penW = 0;
    c.rig.penFall = null;
    P.lean.x += 0.16;
    P.shR.y += 0.14;
    handPen(P.R, c.W.toWorld(c.W.cur));
    P.gaze.copy(perf.penFix);
    P.penHeld = 0;
    perf.penInHand = false;
    perf.writePause = true;
    perf.writeActive = false;

    const u = clamp(t / Math.max(0.001, st.totalDur), 0, 1);
    const k = scootProgress(u);
    const curYaw = st.startYaw + (st.targetYaw - st.startYaw) * k;
    applyChairYaw(c, curYaw, st.overlay);

    if (!st.stop1Fired && u >= STOP_1_U) {
      st.stop1Fired = true;
      c.emit(st.stop1At, 'chair_stop');
    }
    if (!st.stop2Fired && u >= STOP_2_U) {
      st.stop2Fired = true;
      c.emit(st.stop2At, 'chair_stop');
    }
  },

  end(c) {
    const st = c.inst.params.ecy;
    if (c.completed && !st?.aborted) {
      // Hold empty chair at exact target angle without bounce-back so next call continues seamlessly.
      if (st) applyChairYaw(c, st.targetYaw, st.overlay);
      c.rig.vrm.scene.visible = false;
      c.rig._penW = 0;
      c.rig.penFall = null;
      c.P.penHeld = 0;
      c.perf.penInHand = false;
      c.perf.writePause = false;
      return;
    }

    // Interrupted (`!c.completed` or `control.release`): return to seated writing posture with pen in right hand.
    restoreSeatedWriting(c);
    const perf = c.perf;
    Promise.resolve().then(() => {
      if (!perf.layers.body && !perf.queue.length) {
        perf.play('write', { now: true, force: true });
      }
    });
  },
};
