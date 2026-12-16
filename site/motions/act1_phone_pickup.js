import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function phoneHoldPose(rig, t, flick = 0) {
  const ch = rig.nb('upperChest') || rig.nb('chest');
  const C = ch.localToWorld(new V3(0.065, 0.045, 0.245));
  C.x += Math.sin(t * 1.9) * 0.002 + Math.sin(t * 0.83 + 1) * 0.0015;
  C.y += Math.sin(t * 1.37 + 2) * 0.002 + 0.006 * flick;
  C.z -= 0.004 * flick;

  const E = rig.headWorld(new V3(0, 0.062, 0.075));
  const n = E.clone().sub(C).normalize();
  const fwd = new V3(0, 0, 1).applyQuaternion(ch.getWorldQuaternion(new Q()));
  fwd.y = 0;
  fwd.normalize();
  const ref = fwd.add(new V3(0, 0.8, 0)).normalize();
  const upIn = () => ref.clone().sub(n.clone().multiplyScalar(n.dot(ref))).normalize();
  let u = upIn();
  const back = 0.12 - 0.11 * flick;
  n.applyAxisAngle(new V3().crossVectors(u, n).normalize(), -back);
  u = upIn();
  u.applyAxisAngle(n, -0.12 + 0.06 * flick);
  const x = new V3().crossVectors(u, n);
  const qPhone = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, u, n));
  const qHand = qPhone.multiply(rig.phoneGrip.q.clone().invert());
  return { pos: C, q: qHand };
}

function setLHand(L, pos, q, eff, grip) {
  L.pos.copy(pos);
  L.eff = eff;
  L.a1 = 'f';
  L.d1.set(1, 0, 0).applyQuaternion(q);
  L.a2 = 'p';
  L.d2.set(0, -1, 0).applyQuaternion(q);
  L.pole.set(0.75, -0.55, -0.25);
  L.grip = grip;
  L.grip2 = null;
  L.gmix = 0;
  L.fingers = null;
}

export default {
  name: 'act1_phone_pickup',
  zh: '第一幕：把笔平放本子上，视线看向桌角手机，伸手拿起至胸前偏下低头刷手机',
  group: 'story',
  layer: 'body',
  hands: 'L',
  pen: 'free',
  dur: () => 3.6,
  init(c) {
    if (c.rig.phone) c.rig.phone.visible = true;
    c.rig.resetPhone?.();
  },
  run(c) {
    const { P, rig, t } = c;
    if (rig.phone) rig.phone.visible = true;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const hand = rig.nb('leftHand');
    const fromPos = c.saved('fromPos', () => rig.effectorWorld('L', 'phone'));
    const fromQ = c.saved('fromQ', () => hand.getWorldQuaternion(new Q()));

    const grabQ = rig.phoneDesk.q.clone().multiply(rig.pinchFor().q.clone().invert());
    const grabPos = rig.phoneDesk.pos.clone();
    const abovePos = grabPos.clone().add(new V3(-0.01, 0.038, -0.02));

    let flick = 0;
    for (const ft of [2.15, 2.85]) {
      const u = t - ft;
      if (u >= 0 && u < 0.35) {
        flick = u < 0.11 ? ease.out2(u / 0.11) : 1 - ease.sine((u - 0.11) / 0.24);
      }
    }

    const hold = phoneHoldPose(rig, t, flick);
    const tReach = 0.72;
    const tGrab = 0.94;
    const tLift = 1.85;

    if (t < tReach) {
      const k = ease.reach(t / tReach);
      setLHand(P.L, fromPos.clone().lerp(abovePos, k), fromQ.clone().slerp(grabQ, ease.io(t / tReach)), 'phone', k > 0.6 ? 'loose' : 'rest');
      P.L.hl = 0.07;
    } else if (t < tGrab) {
      const k = ease.io((t - tReach) / (tGrab - tReach));
      setLHand(P.L, abovePos.clone().lerp(grabPos, k), grabQ, 'phone', k > 0.55 ? 'pinch' : 'loose');
      P.L.hl = 0.05;
    } else if (t < tLift) {
      const k = ease.io(clamp((t - tGrab - 0.05) / (tLift - tGrab - 0.05), 0, 1));
      const p = grabPos.clone().lerp(hold.pos, k);
      p.y += Math.sin(Math.PI * k) * 0.025;
      setLHand(P.L, p, grabQ.clone().slerp(hold.q, k), 'phone', k > 0.5 ? 'phone' : 'pinch');
      P.L.hl = 0.07;
    } else {
      setLHand(P.L, hold.pos, hold.q, 'phone', 'phone');
      if (flick > 0) P.L.fingers = [0.85 * flick, 0, 0, 0, 0];
      P.L.hl = 0.08;
    }

    P.phoneHeld = clamp((t - tGrab + 0.02) / 0.12, 0, 1);
    P.phoneMix = clamp((t - tGrab - 0.08) / (tLift - tGrab - 0.22), 0, 1);

    const leanReach = ease.sine(clamp(t / tReach, 0, 1)) * (1 - ease.io(clamp((t - tGrab) / (tLift - tGrab), 0, 1)));
    const holdW = ease.io(clamp((t - tGrab) / 0.8, 0, 1));
    P.lean.x += 0.07 * leanReach + 0.03 * holdW;
    P.lean.y += 0.12 * leanReach;
    P.lean.z -= 0.08 * leanReach;
    P.shL.y += 0.06 * leanReach + 0.02 * holdW;

    if (t < tGrab + 0.12) {
      P.gaze.copy(rig.phoneDesk.pos);
      P.headFollow = 0.62;
    } else {
      P.gaze.copy(rig.phoneScreenWorld(new V3()));
      P.headFollow = 0.58;
      P.head.x += 0.06 * holdW;
    }

    c.emit(tGrab, 'phoneUp', {});
    c.emit(2.15, 'phoneFlick', { i: 1 });
    c.emit(2.85, 'phoneFlick', { i: 2 });
  },
  end(c) {
    if (c.completed) {
      c.P.phoneHeld = 1;
      c.P.phoneMix = 1;
    }
  },
};
