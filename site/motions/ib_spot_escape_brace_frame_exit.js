import * as THREE from 'three';
import { clearBranchAndIbState } from './branch-and-ib-suite.js';
import { applyAnomalyEyes, applyStaticTableau, makeStandingIbTableaux } from './ib_blackout_crawl_demand_pen.js';
import { ease } from '../stage/rig.js';

// She is called away while she waits for the pen: hand on the video's right border, one look back at you, gone.
// Two ways in, one way out:
//   from: 'seat'   she is still sitting with her palm out. She gets up, walks round to the border, takes hold of it. No cut.
//   otherwise      she already leans out of the window (the held end of ib_blackout_crawl_demand_pen). A black cut covers the way back.
// G is the moment her hand closes on the border; everything after it is shared.
const V3 = THREE.Vector3, Q = THREE.Quaternion;
const G = { seat: 3.5, crawl: 0.74 };
const LOOK = 0.86, GONE = 2.6, TAIL = 0.3;   // after G: lets go, out of the picture, the empty room
const EDGE = new V3(0.755, 1.385, -0.10);     // her palm on the border, a hand's width behind the desk
const STAND = { x: 0.43, y: 0.155, z: -0.2 }, OUT = { x: 1.42, z: -0.26 };
const smooth = (a, b, t) => ease.io(Math.min(1, Math.max(0, (t - a) / (b - a))));
const dir = (x, y, z) => new V3(x, y, z).normalize();

// one arm target between two: the wrist travels in a line, the hand turns the short way
function between(rig, side, a, b, k, dst, lift = 0) {
  const s = side === 'L' ? 1 : -1, frame = (h) => rig._handFrameQuat(side, { a1: 'f', d1: h.f, a2: 'p', d2: h.p }, new Q());
  const q = frame(a).slerp(frame(b), k);
  dst.a1 = 'f'; dst.d1.set(s, 0, 0).applyQuaternion(q); dst.a2 = 'p'; dst.d2.set(0, -1, 0).applyQuaternion(q);
  dst.pos.lerpVectors(a.pos, b.pos, k); dst.pos.y += lift * Math.sin(Math.PI * k);
  dst.pole.lerpVectors(a.pole, b.pole, k); dst.eff = 'wrist'; dst.grip2 = null; dst.gmix = 0; dst.fingers = null;
}
// where her hand is now
function held(rig, side) {
  const s = side === 'L' ? 1 : -1, n = rig.nb(side === 'L' ? 'leftHand' : 'rightHand'), q = n.getWorldQuaternion(new Q());
  return { pos: n.getWorldPosition(new V3()), f: new V3(s, 0, 0).applyQuaternion(q), p: new V3(0, -1, 0).applyQuaternion(q), pole: rig.s[side].pole.x.clone() };
}

export default {
  name: 'ib_spot_escape_brace_frame_exit',
  zh: '坐着就起身绕过去，探在窗外就黑一下切过去：手扣住直播画面右边框，回头看玩家一眼，松手走出画面',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: (_r, o) => (o?.from === 'seat' ? G.seat : G.crawl) + GONE + TAIL,
  init(c) {
    c.perf.softUntil = 0;
    c.perf.penInHand = false;
    c.inst.params.seat = c.opts?.from === 'seat';
    if (!c.inst.params.seat) {
      c.rig._ibCrawlClipMode = c.rig._allowFloorWrist = c.rig._allowWideSeatedArm = true;
      c.rig._ibBlackoutProgress = 1;
    }
  },
  run(c) {
    const { P, rig, cfg, t } = c, { seat } = c.inst.params, env = c.env || c.perf.env, top = cfg.desk.top;
    const g = seat ? G.seat : G.crawl, u = t - g;
    c.perf.writeActive = false; c.perf.writePause = true;
    P.penHeld = 0; P.noise = 0.4; P.expr.happy = 0; P.expr.relaxed = 0;
    const cam = c.saved('cam', () => new V3(...cfg.camera.pos));

    // ---- still out of the window: only the eyes go, to the list on the right
    if (!seat && t < 0.2) {
      const T3 = c.saved('T3', () => makeStandingIbTableaux(rig, cfg, cam).T3);
      applyAnomalyEyes(rig, P); applyStaticTableau(rig, env, P, T3, 0.003);
      rig.eyeOv = T3.eyeTarget.clone().lerp(new V3(0.46, T3.eyeTarget.y, 0.94), smooth(0.02, 0.085, t));
      c.emit(0, 'ib_blackout_state', { on: true, phase: 'escape_spotted', dollyK: 0.9, mix: 1, pageBlackout: true, glassPressed: true, frameOverflow: true });
      return;
    }
    if (!seat && !c.inst.params.cut) {
      c.inst.params.cut = true;
      clearBranchAndIbState(rig, env, { keepIbDarkness: true, stayOffscreen: true });
      rig._ibCrawlClipMode = true; rig._ibCameraDeltaZ = 0; rig._allowCupSupination = false;
      c.perf.emit('ib_blackout_state', { phase: 'blackout_cut_a', blackoutFlash: true, dollyK: 0, occDrop: 0, sillReach: false, pageBlackout: true, glassPressed: false, frameOverflow: false, gripSide: 'right' });
      c.perf.emit('foley', { sfx: 'cloth_linen_rustle' });
    }

    // ---- her body: up (seat only), across, waiting at the border, out
    const from = c.saved('from', () => ({ hip: rig.s.hip.x.clone(), lean: rig.s.lean.x.clone(), head: rig.s.head.x.clone(), L: held(rig, 'L'), R: held(rig, 'R') }));
    const brace = seat ? smooth(0.12, 0.95, t) : 1, up = seat ? smooth(0.8, 1.85, t) : 1, across = seat ? smooth(1.75, g - 0.15, t) : 1;
    const press = seat ? smooth(0.65, 1.1, t) * (1 - smooth(1.35, 1.9, t)) : 0;
    const out = smooth(LOOK, GONE, u), let_go = smooth(LOOK - 0.06, LOOK + 0.34, u);
    const steps = seat ? 3 : 0, pace = Math.sin(across * steps * Math.PI) * (across < 1 ? 1 : 0) + Math.sin(out * 2 * Math.PI) * (out < 1 ? 1 : 0);
    const bob = pace * pace * 0.008;
    const look = u < 0 ? 0 : smooth(0.1, 0.42, u) * (1 - smooth(LOOK - 0.14, LOOK + 0.2, u));
    P.hip.set(
      THREE.MathUtils.lerp(from.hip.x * (1 - brace), STAND.x, across) + (OUT.x - STAND.x) * out,
      THREE.MathUtils.lerp(from.hip.y * (1 - up), STAND.y, up) - bob,
      THREE.MathUtils.lerp(from.hip.z * (1 - brace) - 0.07 * brace, STAND.z, Math.max(across, 0.35 * up)) + (OUT.z - STAND.z) * out,
    );
    const turn = 0.42 * across + 0.34 * out;   // towards the border
    P.lean.set(
      THREE.MathUtils.lerp(from.lean.x, 0.2, brace) + 0.24 * press - 0.14 * up,
      THREE.MathUtils.lerp(from.lean.y * (1 - brace), turn, across) - 0.1 * look,
      from.lean.z * (1 - brace) - 0.05 * across * (1 - let_go) + 0.02 * pace,
    );
    P.shL.set(0, 0.05 * across * (1 - let_go)); P.shR.set(0, 0);
    // she keeps her eyes on you until she turns away, and turns back once
    const away = seat ? smooth(1.55, 2.2, t) : 1, w = Math.max(1 - away, look), aside = new V3(P.hip.x + 1.3, 1.38, 0.5);
    P.gaze.lerpVectors(aside, cam, w); P.fixate = 'lock'; P.blink = false; P.still = 0.7; P.breath = 0.5;
    P.headFollow = 0.62 + 0.2 * w;
    P.head.set(from.head.x * (1 - brace) + 0.02, -0.12 * look, from.head.z * (1 - brace) - 0.03 * look);

    // ---- hands: off her chin and off the table, both on the desk edge to push up, then one ahead to the border
    const desk = (s) => ({ pos: new V3(0.17 * s, top + 0.024, 0.075), f: dir(0, -0.06, 1), p: dir(0, -1, 0), pole: new V3(0.4 * s, -0.7, -0.5) });
    const hang = (s) => ({ pos: new V3(P.hip.x + 0.17 * s, 1.0, P.hip.z + 0.05 + 0.06 * s * pace), f: dir(0.05 * s, -0.98, 0.18), p: dir(-s, -0.1, 0.05), pole: new V3(0.35 * s, -0.6, -0.7) });
    const border = { pos: EDGE, f: dir(0.22, 0.86, 0.46), p: dir(0.94, -0.3, 0.12), pole: new V3(0.35, -0.85, -0.35) };
    if (seat && brace < 1) { between(rig, 'L', from.L, desk(1), brace, P.L, 0.03); between(rig, 'R', from.R, desk(-1), brace, P.R, 0.03); }
    else {
      const free = seat ? smooth(1.5, 2.25, t) : 1, reach = seat ? smooth(g - 0.95, g - 0.05, t) : 1;
      const l = {}, mid = { pos: new V3(), d1: new V3(), d2: new V3(), pole: new V3() };
      between(rig, 'L', desk(1), hang(1), free, mid); Object.assign(l, { pos: mid.pos, f: mid.d1, p: mid.d2, pole: mid.pole });
      const mid2 = { pos: new V3(), d1: new V3(), d2: new V3(), pole: new V3() };
      between(rig, 'L', l, border, reach, mid2, 0.02);
      between(rig, 'L', { pos: mid2.pos, f: mid2.d1, p: mid2.d2, pole: mid2.pole }, hang(1), let_go, P.L);
      between(rig, 'R', desk(-1), hang(-1), free, P.R);
    }
    P.L.grip = u > -0.25 && let_go < 0.35 ? 'bezel_hold' : press > 0.2 ? 'desk_brace' : 'relaxed';
    P.R.grip = press > 0.2 ? 'desk_brace' : 'relaxed';
    const hl = !seat && u < 0 ? 0.008 : 0.034;   // nobody sees her get there in the dark
    P.L.hl = P.R.hl = P.hl.hand = P.hl.sh = P.hl.body = hl; P.hl.head = P.hl.gazeHead = seat ? 0.06 : u < 0 ? 0.01 : 0.05;

    // legs: under the desk edge, so only the straightening matters
    const legs = c.saved('legs', () => ['leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg'].map((n) => ({ n: rig.nb(n), q: rig.nb(n).quaternion.clone() })));
    const swing = 0.22 * pace, stand = [0.02 + swing, 0.02 - swing, Math.max(0, -swing), Math.max(0, swing)];
    legs.forEach((l, i) => l.n.quaternion.copy(l.q).slerp(new Q().setFromEuler(new THREE.Euler(stand[i], 0, 0)), up));
    env?.setChairOffset?.(0, 0, -0.2 * (seat ? smooth(0.8, 1.35, t) : 1), 0);

    // ---- page and sound
    if (seat) {
      c.emit(0.82, 'chair', { kind: 'stand' });
      c.emit(1.0, 'foley', { sfx: 'cloth_linen_rustle' });
      for (const [at, pan, gain] of [[2.0, 0.1, -4], [2.5, 0.28, -3], [3.0, 0.45, -2.5]]) c.emit(at, 'foley', { sfx: 'step_real', opts: { pan, gain } });
    }
    if (u < 0) return;
    if (!c.inst.params.grip) {
      c.inst.params.grip = true;
      const page = { blackoutFlash: false, pageBlackout: false, occDrop: 0, dollyK: 0, glassPressed: false, sillReach: false, frameOverflow: false };
      c.perf.emit('ib_blackout_state', { ...page, lit: seat, phase: 'looking_back_player', bezelGripped: true, gripSide: 'right' });
      c.perf.emit('ib_bezel_grip', { on: true, side: 'right', anchor: rig.effectorWorld('L', 'palm', new V3()) });
      c.perf.emit('foley', { sfx: 'ib_frame_grip_creak', opts: { gain: -4 } });
    }
    c.emit(g + LOOK + 0.1, 'ib_blackout_state', { phase: 'walking_out', bezelGripped: false });
    for (const [at, pan, gain] of [[0.45, 0.6, -2], [1.15, 0.9, -5]]) c.emit(g + LOOK + at, 'foley', { sfx: 'step_real', opts: { pan, gain } });
  },
  end(c) {
    const { rig, perf } = c, gone = c.completed !== false;
    for (const { n, q } of c.inst.params.legs || []) n.quaternion.copy(q);
    clearBranchAndIbState(rig, c.env || perf.env, { keepIbDarkness: gone, stayOffscreen: gone });
    if (!gone) return;
    perf.ibHold = 'offscreen';                 // she has left the room: the host keeps her out until it releases her
    rig.vrm.scene.visible = false;
    perf.emit('ib_walkout_complete', { stayOffscreen: true });
  },
};
