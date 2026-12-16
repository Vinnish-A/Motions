import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function phoneHoldPose(rig, t) {
  const ch = rig.nb('upperChest') || rig.nb('chest');
  const C = ch.localToWorld(new V3(0.065, 0.045, 0.245));
  const E = rig.headWorld(new V3(0, 0.062, 0.075));
  const n = E.clone().sub(C).normalize();
  const fwd = new V3(0, 0, 1).applyQuaternion(ch.getWorldQuaternion(new Q()));
  fwd.y = 0;
  fwd.normalize();
  const ref = fwd.add(new V3(0, 0.8, 0)).normalize();
  const upIn = () => ref.clone().sub(n.clone().multiplyScalar(n.dot(ref))).normalize();
  let u = upIn();
  n.applyAxisAngle(new V3().crossVectors(u, n).normalize(), -0.12);
  u = upIn();
  u.applyAxisAngle(n, -0.12);
  const x = new V3().crossVectors(u, n);
  const qPhone = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, u, n));
  const qHand = qPhone.multiply(rig.phoneGrip.q.clone().invert());
  return { pos: C, q: qHand };
}

export default {
  name: 'act1_phone_drop_stare',
  zh: '第一幕：鸡叫惊吓手一松手机落桌，随后抬头冰冷无眨眼死死盯住镜头保持',
  group: 'story',
  layer: 'body',
  hands: 'L',
  pen: 'free',
  interruptible: false,
  dur: (_r, opts) => opts?.duration ?? (opts?.ms ? opts.ms / 1000 : 5.5),
  init(c) {
    if (c.rig.phone) c.rig.phone.visible = true;
    c.inst.params._dropped = false;
  },
  run(c) {
    const { P, rig, cfg, t } = c;
    if (rig.phone) rig.phone.visible = true;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const hand = rig.nb('leftHand');
    const startHold = c.saved('startHold', () => {
      const hp = phoneHoldPose(rig, 0);
      return { pos: hp.pos, q: hp.q, fromPos: rig.effectorWorld('L', 'phone'), fromQ: hand.getWorldQuaternion(new Q()) };
    });

    const tDrop = 0.05;
    const tDeskSettle = 1.25;

    if (!c.inst.params._dropped && t >= tDrop) {
      c.inst.params._dropped = true;
      const land = cfg.phone?.land || { x: 0.375, z: 0.335, yaw: 0.38 };
      rig.dropPhone(land);
      c.emit(tDrop, 'phoneRelease', {});
    }

    P.phoneHeld = t < tDrop ? 1 : 0;
    P.phoneMix = 1;

    const jerk = t < 0.09 ? ease.out2(t / 0.09) : 1;
    const joltPos = startHold.pos.clone().add(new V3(0.015, 0.055, -0.035).multiplyScalar(jerk));
    if (t > 0.09 && t < 0.8) {
      const tr = Math.exp(-(t - 0.09) * 3.0) * 0.0025;
      joltPos.x += Math.sin(t * 61) * tr;
      joltPos.y += Math.sin(t * 47 + 1) * tr;
    }
    const joltQ = startHold.q.clone().multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), -0.35 * jerk));
    const deskNear = new V3(0.24, cfg.desk.top + 0.028, 0.34);

    if (t < 0.32) {
      P.L.pos.copy(joltPos);
      P.L.eff = 'phone';
      P.L.a1 = 'f';
      P.L.d1.set(1, 0, 0).applyQuaternion(joltQ);
      P.L.a2 = 'p';
      P.L.d2.set(0, -1, 0).applyQuaternion(joltQ);
      P.L.pole.set(0.75, -0.55, -0.25);
      P.L.grip = t >= 0.03 ? 'splay' : 'phone';
      P.L.hl = 0.03;
    } else if (t < tDeskSettle) {
      const k = ease.io((t - 0.32) / (tDeskSettle - 0.32));
      P.L.pos.lerpVectors(joltPos, deskNear, k);
      P.L.eff = 'palm';
      P.L.a1 = 'f';
      P.L.d1.set(-0.15, -0.1, 0.98).normalize();
      P.L.a2 = 'p';
      P.L.d2.set(0, -1, 0);
      P.L.pole.set(0.42, -0.76, -0.48);
      P.L.grip = k > 0.6 ? 'rest' : 'relaxed';
      P.L.hl = 0.09;
    } else {
      P.L.pos.copy(deskNear);
      P.L.eff = 'palm';
      P.L.a1 = 'f';
      P.L.d1.set(-0.15, -0.1, 0.98).normalize();
      P.L.a2 = 'p';
      P.L.d2.set(0, -1, 0);
      P.L.pole.set(0.42, -0.76, -0.48);
      P.L.grip = 'rest';
      P.L.hl = 0.12;
    }

    const s = t < 0.07 ? ease.out(t / 0.07) : Math.max(0, 1 - ease.sine(clamp((t - 0.07) / 0.85, 0, 1)));
    P.shL.x += 0.14 * s;
    P.shR.x += 0.10 * s;
    P.hl.sh = t < 0.5 ? 0.035 : 0.10;
    P.hl.body = t < 0.5 ? 0.06 : 0.12;

    const lockW = ease.io(clamp((t - 0.25) / 0.55, 0, 1));
    P.blink = false;
    P.fixate = 'lock';
    P.still = 0.95 * lockW;
    P.breath = 0.15;
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.86;
    P.head.x += 0.04 * (1 - lockW);
    P.expr.happy = 0;
    P.expr.surprised = 0;

    rig.setMorph('Momo_EYELID_Aloof_L', 0.34 * lockW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.34 * lockW);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.28 * lockW);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.28 * lockW);
    rig.setMorph('Momo_BRW_CalmFlat', 0.35 * lockW);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.52 * lockW);
  },
  end(c) {
    c.rig.setMorph('Momo_EYELID_Aloof_L', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_R', 0);
    c.rig.setMorph('Momo_LOWERLID_Tight_L', 0);
    c.rig.setMorph('Momo_LOWERLID_Tight_R', 0);
    c.rig.setMorph('Momo_BRW_CalmFlat', 0);
    c.rig.setMorph('Fcl_EYE_HighlightHide', 0);
  },
};
