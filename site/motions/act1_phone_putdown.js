import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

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
  name: 'act1_phone_putdown',
  zh: '第一幕：视线垂向桌角手机，伸手将落桌的手机摆正放回原位，再拿起笔回到低头写字姿势',
  group: 'story',
  layer: 'body',
  hands: 'L',
  pen: 'free',
  dur: () => 2.6,
  init(c) {
    if (c.rig.phone) c.rig.phone.visible = true;
  },
  run(c) {
    const { P, rig, t, dur } = c;
    if (rig.phone) rig.phone.visible = true;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const hand = rig.nb('leftHand');
    const fromPos = c.saved('fromPos', () => rig.effectorWorld('L', 'phone'));
    const fromQ = c.saved('fromQ', () => hand.getWorldQuaternion(new Q()));
    const deskStartPos = c.saved('deskStartPos', () => rig.phoneDesk.pos.clone());
    const deskStartQ = c.saved('deskStartQ', () => rig.phoneDesk.q.clone());
    const restPos = rig.phoneRest.pos.clone();
    const restQ = rig.phoneRest.q.clone();

    const grabQ = deskStartQ.clone().multiply(rig.pinchFor().q.clone().invert());
    const placeQ = restQ.clone().multiply(rig.phonePinch.q.clone().invert());
    const aboveStart = deskStartPos.clone().add(new V3(-0.01, 0.04, -0.02));
    const aboveRest = restPos.clone().add(new V3(-0.01, 0.045, -0.02));

    const tReach = 0.60;
    const tGrab = 0.82;
    const tMove = 1.48;
    const tPlace = 1.75;
    const tRel = 1.92;

    if (t < tReach) {
      const k = ease.reach(t / tReach);
      setLHand(P.L, fromPos.clone().lerp(aboveStart, k), fromQ.clone().slerp(grabQ, ease.io(t / tReach)), 'phone', 'relaxed');
      P.L.hl = 0.07;
      P.phoneHeld = 0;
    } else if (t < tGrab) {
      const k = ease.io((t - tReach) / (tGrab - tReach));
      setLHand(P.L, aboveStart.clone().lerp(deskStartPos, k), grabQ, 'phone', k > 0.5 ? 'pinch' : 'loose');
      P.L.hl = 0.05;
      P.phoneHeld = 0;
    } else if (t < tMove) {
      const k = ease.io((t - tGrab) / (tMove - tGrab));
      const p = deskStartPos.clone().lerp(aboveRest, k);
      p.y += Math.sin(Math.PI * k) * 0.03;
      setLHand(P.L, p, grabQ.clone().slerp(placeQ, k), 'phone', 'pinch');
      P.L.hl = 0.06;
      P.phoneHeld = 1;
      P.phoneMix = 0;
    } else if (t < tPlace) {
      const k = ease.io((t - tMove) / (tPlace - tMove));
      setLHand(P.L, aboveRest.clone().lerp(restPos, k), placeQ, 'phone', 'pinch');
      P.L.hl = 0.05;
      P.phoneHeld = 1;
      P.phoneMix = 0;
    } else if (t < tRel) {
      setLHand(P.L, restPos, placeQ, 'phone', 'loose');
      P.L.hl = 0.05;
      P.phoneHeld = 0;
      rig.resetPhone?.();
    } else {
      const k = ease.io(clamp((t - tRel) / (dur - tRel), 0, 1));
      const endPos = c.nbPt(0.11, -0.05, 0.015);
      const midPos = restPos.clone().add(new V3(-0.04, 0.04, -0.04));
      P.L.pos.copy(k < 0.4 ? restPos.clone().lerp(midPos, k / 0.4) : midPos.lerp(endPos, (k - 0.4) / 0.6));
      P.L.eff = 'palm';
      P.L.a1 = 'f';
      P.L.d1.set(-0.14, -0.08, 0.98).normalize();
      P.L.a2 = 'p';
      P.L.d2.set(0, -1, 0);
      P.L.pole.set(0.42, -0.76, -0.48);
      P.L.grip = 'rest';
      P.L.hl = 0.08;
      P.phoneHeld = 0;
      if (k > 0.45) {
        c.perf.penInHand = true;
        P.penHeld = ease.io((k - 0.45) / 0.55);
      }
    }

    const lk = ease.sine(clamp(t / tReach, 0, 1)) * (1 - ease.io(clamp((t - tRel) / (dur - tRel), 0, 1)));
    P.lean.x += 0.06 * lk;
    P.lean.y += 0.10 * lk;
    P.lean.z -= 0.06 * lk;
    P.shL.y += 0.05 * lk;

    if (t < tRel) {
      P.gaze.copy(rig.phone.position);
      P.headFollow = 0.62;
    } else {
      P.gaze.copy(c.nbPt(0, -0.02, 0));
      P.headFollow = 0.55;
    }

    c.emit(tRel, 'phoneDown', {});
  },
  end(c) {
    if (c.completed) {
      c.rig.resetPhone?.();
      c.perf.penInHand = true;
    }
  },
};
