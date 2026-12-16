import { Vector3 as V, Quaternion as Q } from 'three';
import { ensurePenHolderProp } from '../fixtures/pen-holder-prop.js';
import { shortSip } from '../stage/actions.js';
import { tapDesk, seatLegs, restoreLegs } from './tap-rescue.js';

const arc = (k) => Math.sin(Math.PI * k);
const down = new V(0, -1, 0);
const HAIR_START = 1.23;

function reach(c, side, eff, to, k, dir, normal, arch = 0.05) {
  const h = c.P[side], s = side === 'L' ? 1 : -1;
  const start = c.saved('start' + side + eff, () => c.rig.effectorWorld(side, eff));
  h.eff = eff; h.a1 = 'f'; h.a2 = 'p';
  h.pos.lerpVectors(start, to, k); h.pos.y += arch * arc(k);
  h.d1.set(-0.16 * s, -0.24, 0.96).lerp(dir, k).normalize();
  h.d2.set(-0.1 * s, -0.96, -0.24).lerp(normal, k).normalize();
  h.pole.set(0.57 * s, -0.72, -0.55); h.hl = 0.014; h.grip = 'rest';
  if (side === 'L') h.fingers = [0.45, 0.04, 0.05, 0.95 - 0.66 * k, 1.05 - 0.7 * k];
  return h;
}
function drink(c, start) {
  const { P, rig } = c;
  const local = Object.create(c, { t: { value: c.t - start } });
  const t = local.t;
  const from = c.saved('join', () => Object.fromEntries(['L', 'R'].map((s) => [s, {
    pos: rig.effectorWorld(s, 'wrist'),
    d1: rig.effectorWorld(s, s === 'L' ? 'tip' : 'volumeGrip').sub(rig.effectorWorld(s, 'wrist')).normalize(),
    d2: new V(0, -1, 0).applyQuaternion(rig.nb(s === 'L' ? 'leftHand' : 'rightHand').getWorldQuaternion(new Q())),
  }])));
  if (!('origin' in c.inst.params)) {
    c.inst.params.origin = from.R.pos.clone();
    from.R.d1.set(0, 0, 1).applyQuaternion(rig.nb('rightHand').getWorldQuaternion(new Q()));
  }
  if (t >= 3.88) c.inst.params.origin.set(-0.133, c.cfg.desk.top + 0.048, 0.136);
  shortSip(local);
  const k = local.w(0, 0.18);
  P.R.d1.lerp(from.R.d1, 1 - k).normalize(); P.R.d2.lerp(from.R.d2, 1 - k).normalize();
  const assist = local.env4(1.19, 1.89, 2.99, 3.64);
  const side = new V(0.059, 0.016, 0.018).add(P.cupPath.base);
  const h = P.L;
  h.eff = 'palm'; h.a1 = 'f'; h.a2 = 'p'; h.hl = 0.018;
  h.pos.lerpVectors(c.nbPt(0.102, -0.142, 0.027), side, assist); h.pos.y += 0.068 * arc(assist);
  h.d1.set(-0.42, -0.06, 0.92).lerp(new V(-0.42, 0.06, 0.9), assist);
  h.d2.set(0, -1, 0).lerp(new V(-1, 0, -0.1), assist);
  h.grip = 'rest'; h.grip2 = 'mug'; h.gmix = 0.47 * assist;
  const settle = local.w(0, 0.67);
  const wrist = rig.wristFor('L', h); wrist.x -= 0.001 * assist; wrist.y -= 0.006 * assist;
  h.eff = 'wrist'; h.pos.lerpVectors(from.L.pos, wrist, settle);
  h.d1.lerp(from.L.d1, 1 - settle); h.d2.lerp(from.L.d2, 1 - settle);
  P.headFollow = 0.34; P.gaze.lerp(c.look('camera'), 1 - 0.70 * local.env4(0.06, 0.49, 3.74, 4.22));
  if (t >= 4.22) P.gaze.copy(c.look('camera'));
}
export default {
  name: 'act3_tap_hair', zh: '碰到鬓发', group: 'story', layer: 'body', hands: 'both', pen: 'free', mug: true,
  dur: () => HAIR_START + 4.92,
  init(c) {
    const pen = ensurePenHolderProp(c.rig, c.cfg); c.inst.params.props = { ...tapDesk(c.rig, c.cfg), pen };
    seatLegs(c); c.rig._allowNearFaceFlex = true; c.rig._allowWideSeatedArm = true;
  },
  run(c) {
    const { P, perf, cfg } = c;
    perf.writePause = true; perf.writeActive = false;
    P.gaze.copy(c.look('camera')); P.headFollow = 0.36;
    P.hl.body = 0.064; P.hl.head = 0.064; P.hl.gazeHead = 0.145;
    P.lid = 0.105; P.fixate = 'lock'; P.blink = false; P.expr.happy = 0; P.expr.relaxed = 0;
    if (c.t < HAIR_START) {
      const top = cfg.desk.top;
      const still = c.saved('tapTip', () => c.rig.effectorWorld('L', 'tip'));
      const rest = still.clone(); rest.y = top + 0.003;
      reach(c, 'L', 'tip', rest, c.w(0, 0.14), new V(-0.16, -0.24, 0.96), down, 0);
      P.L.fingers = [0.45, 0.04, 0.05, 0.95, 1.05];
      const dest = c.head(0.078, 0.068, 0.036);
      c.inst.params.contact = dest;
      const k = c.w(0.12, 0.78);
      const h = reach(c, 'L', 'tip', dest, k, new V(-0.45, 0.45, -0.77), new V(-0.90, -0.25, 0.35), 0.022);
      h.pos.x += 0.032 * arc(k); h.pos.z += 0.036 * arc(k);
      h.pole.set(0.78, -0.58, 0.30); h.hl = 0.010; h.fingers = [0.28, 0.02, 0.05, 0.28, 0.38];
      P.hip.x += 0.036 * k; P.gaze.lerp(dest, c.env4(0, 0.23, 0.84, 1.14) * 0.22);
    } else drink(c, HAIR_START);
  },
  end(c) { restoreLegs(c); c.rig._allowNearFaceFlex = false; c.rig._allowWideSeatedArm = false; if (c.inst.params.props) c.inst.params.props.pen.shadow.visible = true; },
};
