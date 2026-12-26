// Both attempts address the same world-space cap. The holder never transfers
// ownership. The black pen she puts down at the start is her ordinary writing pen.
import { Vector3 as V } from 'three';
import { handFlat, handPen } from '../stage/actions.js';
import { ensurePenHolderProp, PEN_L } from '../fixtures/pen-holder-prop.js';

export const cues = [
  [0, 'awaken'],
  [9.4, 'turn'],
  [14, 'shield'],
  [15.3, 'miss'],
  [17.5, 'reach'],
  [25, 'wry_smile'],
  [27, 'line'],
  [31, 'settle'],
  [33, 'monitor'],
  [38, 'web'],
];

export function oldPen(rig, cfg) {
  const prop = ensurePenHolderProp(rig, cfg);
  const { pos, quat } = prop.slotInsideTransform(0, 0.024);
  return pos.add(new V(0, PEN_L * 0.43, 0).applyQuaternion(quat));
}

function writingHand(c, turn, lunge) {
  const { P, rig, t } = c;
  const down = c.w(9.25, 9.94),
    up = c.w(33.2, 34.2);
  if (!down || up === 1) return;
  P.penHeld = 1 - c.w(9.51, 9.98) + c.w(33.42, 33.91);
  const rest = rig.penRest.pos;
  if (t < 10.08 || t >= 33.06) {
    const pt = P.R.pos.clone().lerp(rest, down - up);
    pt.y += 0.023 * Math.sin(Math.PI * (down - up));
    handPen(P.R, pt);
    return;
  }
  const plant = c.env4(10.08, 10.79, 32.25, 33.06);
  const palm = rest
    .clone()
    .add(new V(-0.02, 0.032, -0.035))
    .lerp(new V(-0.158 + 0.061 * turn, 1.045, 0.236 + 0.015 * lunge), plant);
  palm.y += 0.025 * Math.sin(Math.PI * plant);
  handFlat(P.R, palm, 'R', -0.12 - turn * 0.19);
  P.R.grip = 'relaxed';
  P.R.grip2 = 'desk_brace';
  P.R.gmix = plant;
  P.R.hl = 0.065;
}

export default {
  name: 'glory_opening',
  zh: '原主播苏醒，回身护笔，与伸来的手一同抓空',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 38,
  init(c) {
    const p = c.inst.params;
    p.cap = oldPen(c.rig, c.cfg);
    p.rest = c.rig.effectorWorld('L', 'pinch');
  },
  run(c) {
    const { P, rig, perf, t } = c;
    const { cap, rest } = c.inst.params;
    const w = (a, b) => c.w(a, b);
    const span = (a, b, d, e) => c.env4(a, b, d, e);
    for (const [at, phase] of cues) c.emit(at, 'motionCue', { phase });
    perf.writeActive = t < 9.21 || t > 35.25;
    perf.writePause = !perf.writeActive;
    if (t < 8.25) return;

    // Look up a fraction before the shoulders follow. The second turn is
    // slower and stops short of the first one's startled recoil.
    const listening = span(8.25, 9.17, 9.4, 9.92);
    const shock = span(9.3, 9.67, 10.1, 12.12);
    const alarmTurn = span(9.45, 10.27, 11.19, 13.38);
    const address = span(24.64, 26.37, 30.11, 32.57);
    const turn = alarmTurn + address;
    const lock = span(9.37, 9.92, 11.48, 12.48) + span(24.88, 25.94, 30.43, 31.68);
    const smile = span(25.82, 27.24, 29.38, 31.11);
    const sigh = span(23.51, 24.7, 25.01, 26.2);
    const words = span(27, 27.21, 29.51, 29.93);

    // The first stroke has a wide approach and a short overshoot. Never
    // return towards the cup until the player's actual hand starts moving.
    const first = span(13.86, 15.14, 15.32, 16.21);
    const close = span(14.92, 15.31, 15.79, 16.64);
    const openPalm = span(15.38, 16.53, 16.94, 18.33);
    const start = c.opts.attempt?.start;
    const react = (a, b, d, e) => (start >= 0 ? span(start + a, start + b, start + d, start + e) : 0);
    const intercept = react(0.16, 0.69, 0.91, 1.77);
    const clutch = react(0.59, 0.93, 1.14, 1.85);
    const brace = react(0.09, 0.57, 1.04, 2.03);
    const recoil = react(0.95, 1.47, 1.75, 2.68);
    const grab = first + intercept;
    const tension = span(12.93, 14.79, 15.49, 16.69) + brace;
    const waiting = span(16.43, 17.5, 22.48, 24.51) * (start >= 0 ? 1 - w(start + 0.1, start + 0.56) : 1);
    const study = openPalm * (1 - intercept) + recoil;
    const breath = Math.sin(t * 2.89) * 0.005;
    const lift = span(9.54, 10.34, 30.64, 33.65);
    const hand = new V(0.228, 1.263 + breath, 0.279);
    const safe = rest.clone().add(new V(0.077, 0.067, -0.086));
    const hover = new V(0.197, 1.199 + breath, 0.275);
    const L = P.L;
    if (t > 9.54 && t < 33.65) {
      const raised = span(12.19, 13.89, 23.21, 24.82);
      L.pos
        .copy(rest)
        .lerp(safe, lift)
        .lerp(hover, raised)
        .lerp(hand, study)
        .lerp(cap, first)
        .lerp(cap.clone().add(new V(-0.002, 0.002, -0.003)), intercept);
      L.pos.y += 0.053 * Math.sin(Math.PI * first) + 0.032 * Math.sin(Math.PI * intercept);
      L.pos.x += 0.037 * Math.sin(Math.PI * first) - 0.026 * Math.sin(Math.PI * intercept);
      L.pos.z += 0.031 * span(15.29, 15.52, 15.56, 15.99);
      L.pos.y += 0.0032 * waiting * Math.sin(t * 4.31) - 0.019 * sigh;
      L.eff = 'pinch';
      L.straight = true;
      L.a1 = 'f';
      L.a2 = 'p';
      L.d1
        .set(-0.38, -0.12, 1)
        .lerp(new V(0.31, -0.13, 0.93), grab)
        .lerp(new V(-0.19, 0.55, 0.79), study)
        .normalize();
      L.d2
        .set(-0.21, -1, -0.074)
        .lerp(new V(-0.82, -0.45, 0.02), grab)
        .lerp(new V(-0.87, 0.37, -0.39), study)
        .normalize();
      L.pole.set(0.71, -0.61, -0.34);
      L.grip = 'relaxed';
      L.grip2 = 'pinch';
      L.gmix = close + clutch;
      const curl = 0.19 * (close + clutch) - 0.08 * study;
      L.fingers = [0, 0, 0.41 * curl, 0.83 * curl, curl];
      L.hl = 0.042 - 0.021 * grab;
    }

    const weight = span(9.3, 9.98, 31.49, 33.91);
    const focus = span(9.17, 9.53, 31.8, 34.1);
    P.hl.finger = 0.058;
    P.hl.body = 0.09;
    P.hl.head = 0.058;
    P.hl.gazeHead = 0.058;
    P.hl.sh = 0.096;
    P.hip.set(
      0.046 * tension - 0.018 * turn,
      0.014 * weight + 0.032 * tension,
      0.027 * tension - 0.019 * turn,
    );
    P.lean.set(
      0.15 - 0.154 * turn + 0.137 * tension - 0.065 * study - 0.038 * waiting + 0.038 * sigh,
      1.125 * alarmTurn + 1.09 * address + 0.23 * tension + 0.075 * waiting,
      -0.066 * tension + 0.053 * turn - 0.038 * address + breath * weight,
    );
    P.shL.set(0.087 * shock + 0.046 * tension - 0.064 * sigh, 0.166 * tension - 0.062 * turn);
    P.shR.set(0.073 * shock - 0.041 * sigh, 0.086 * turn);
    writingHand(c, turn, tension);

    const page = P.gaze.clone();
    P.gaze
      .lerp(new V(0.407, 1.323, 0.204), listening * 0.49)
      .lerp(cap, w(11.3, 12.4))
      .lerp(hand, study * 0.88)
      .lerp(new V(0.39, 1.275, 0.315), 0.46 * waiting)
      .lerp(c.look('camera'), lock)
      .lerp(c.env.points.monitor, w(31.12, 32.95))
      .lerp(page, w(34.04, 35.15));
    const nod = span(28.04, 28.47, 28.54, 29.2);
    P.head.set(
      -0.062 * shock + 0.036 * grab + 0.058 * nod + 0.073 * sigh,
      0.061 * listening + 0.035 * turn,
      -0.106 * smile + 0.067 * study + 0.039 * shock,
    );
    P.headFollow = 0.72 + 0.26 * lock + 0.08 * grab;
    P.fixate = focus > 0.2 ? 'lock' : 'auto';
    P.blink = !(shock > 0.17 || grab > 0.36 || lock > 0.6);
    P.eyesWide = shock > 0.24 || brace > 0.71;
    P.lid = 0.08 - 0.07 * shock + 0.147 * smile + 0.53 * span(24.2, 24.34, 24.37, 24.59);
    P.expr.surprised = 0.56 * shock + 0.16 * grab;
    P.mouth =
      0.176 * shock +
      0.098 * grab +
      0.079 * study +
      0.052 * sigh +
      words * (0.107 + 0.063 * Math.cos(t * 16) + 0.04 * Math.cos(t * 23));
    P.still = 0.24 * weight;
    rig.setMorph('Fcl_BRW_Sorrow', 0.81 * smile);
    rig._clipDetachedSmileL = 0.61 * smile;
    rig._clipDetachedSmileR = 0.13 * smile;
    rig.setMorph('Fcl_MTH_Joy', 0.34 * smile);
    rig.setMorph('Fcl_EYE_Joy', 0.14 * smile);
  },
  end(c) {
    const { rig } = c;
    rig._clipDetachedSmileL = rig._clipDetachedSmileR = 0;
    for (const key of ['Fcl_BRW_Sorrow', 'Fcl_MTH_Joy', 'Fcl_EYE_Joy']) rig.setMorph(key, 0);
  },
};
