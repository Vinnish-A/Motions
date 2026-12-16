import * as THREE from 'three';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const TAU = Math.PI * 2;

function phoneHoldPose(rig, t) {
  const ch = rig.nb('upperChest') || rig.nb('chest');
  const C = ch.localToWorld(new V3(0.065, 0.045, 0.245));
  C.x += Math.sin(t * 1.9) * 0.002 + Math.sin(t * 0.83 + 1) * 0.0015;
  C.y += Math.sin(t * 1.37 + 2) * 0.002;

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
  name: 'act1_phone_laugh',
  zh: '第一幕：刷手机忍不住笑出声，弯眼轻抖两下肩膀，回到握手机低头看屏幕姿势',
  group: 'story',
  layer: 'body',
  hands: 'L',
  pen: 'free',
  dur: () => 2.4,
  init(c) {
    if (c.rig.phone) c.rig.phone.visible = true;
    c.rig.setMorph('Fcl_EYE_Joy', 0);
    c.rig.setMorph('Fcl_MTH_Joy', 0);
  },
  run(c) {
    const { P, rig, t, dur } = c;
    if (rig.phone) rig.phone.visible = true;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const u = t / dur;
    const env = Math.sin(Math.PI * Math.min(1, u * 1.35)) * (u > 0.72 ? 1 - (u - 0.72) / 0.28 : 1);
    const sh = Math.max(0, Math.sin(t * TAU * 3.8)) * (0.65 + 0.35 * Math.sin(t * 2.4)) * env;

    const hold = phoneHoldPose(rig, t);
    P.L.pos.copy(hold.pos);
    P.L.pos.y += 0.008 * sh;
    P.L.eff = 'phone';
    P.L.a1 = 'f';
    P.L.d1.set(1, 0, 0).applyQuaternion(hold.q);
    P.L.a2 = 'p';
    P.L.d2.set(0, -1, 0).applyQuaternion(hold.q);
    P.L.pole.set(0.75, -0.55, -0.25);
    P.L.grip = 'phone';
    P.L.hl = 0.08;

    P.phoneHeld = 1;
    P.phoneMix = 1;

    P.shL.y += 0.022 * sh;
    P.shR.y += 0.022 * sh;
    P.head.x += 0.06 + 0.055 * env + 0.015 * sh;
    P.lean.x += 0.03 + 0.03 * env;
    P.breath = Math.max(P.breath, 1.45 * env);
    P.lid = Math.max(P.lid, 0.35 * env);

    P.expr.happy = Math.max(P.expr.happy, 0.65 * env);
    rig.setMorph('Fcl_EYE_Joy', 0.42 * env);
    rig.setMorph('Fcl_MTH_Joy', 0.48 * env);

    P.gaze.copy(rig.phoneScreenWorld(new V3()));
    P.headFollow = 0.58;
  },
  end(c) {
    c.rig.setMorph('Fcl_EYE_Joy', 0);
    c.rig.setMorph('Fcl_MTH_Joy', 0);
  },
};
