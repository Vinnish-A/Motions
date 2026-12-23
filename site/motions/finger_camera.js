import * as THREE from 'three';
import { ease } from '../stage/rig.js';
import { handAsWrist } from '../stage/actions.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion;

// 取景框里两只手的位置：x 往她左手边、y 往上、z 朝镜头，原点是框的中心。右手在上、掌心朝镜头，左手在下、掌心朝自己。
// 手腕、手指的角度是按她的骨长一起解出来的（食指尖正好搭着另一只手的拇指尖），和 rig.js 的 finder_top、finder_bottom 是一套，改一个就要一起重解
const FRAME = {
  R: { at: new V3(-0.0733, 0.0858, -0.0382), f: new V3(0.987, -0.009, 0.162), p: new V3(-0.144, 0.409, 0.901), pole: new V3(-0.87, 0.15, 0.46), grip: 'finder_top', up: [0.12, 1.06], down: [2.92, 3.78] },
  L: { at: new V3(0.0629, -0.0492, 0.0192), f: new V3(-0.972, 0.202, 0.120), p: new V3(-0.174, -0.274, -0.946), pole: new V3(0.90, 0.07, 0.43), grip: 'finder_bottom', up: [0.04, 0.98], down: [2.86, 3.72] },
};
const FACE = ['Fcl_EYE_Joy_R', 'Momo_MTH_DetachedSmile_L', 'Momo_MTH_DetachedSmile_R', 'Momo_LOWERLID_Tight_L', 'Fcl_BRW_Fun'];
const CLICK = 2.24;

export default {
  name: 'finger_camera',
  zh: '放下笔抬头，两只手的拇指和食指对成一个横着的取景框举到脸前，闭上右眼从框里看着镜头，挪一挪框，食指轻轻一点像按快门，停一下，放下手接着写',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  interruptible: false,
  dur: () => 3.8,
  run(c) {
    const { P, rig } = c, cam = c.look('camera');
    c.perf.writePause = true;
    c.perf.gazeOv = null; c.perf.settleUntil = 0; // 这几秒只看镜头，别处叫她看副屏也不转头
    rig._allowNearFaceFlex = rig._allowWideSeatedArm = true;

    // 眼睛先到，头跟上，身子最后
    const look = c.env4(0.06, 0.50, 3.08, 3.72, ease.io, ease.io), head = c.env4(0.02, 0.42, 3.02, 3.78);
    const framed = c.env4(0.72, 1.24, 2.86, 3.30), wink = c.env4(1.02, 1.22, 2.80, 3.00);
    // 挪框找角度：往她右边让一点、收近一点、放平一点，再退回来停住；快门那一下框和头一起轻轻一沉
    const seek = c.env4(1.28, 1.58, 1.62, 2.02), press = c.env4(CLICK - 0.05, CLICK + 0.05, CLICK + 0.08, CLICK + 0.40, ease.out, ease.sine);
    // 快门：上面那根食指先抬起来一点，再点下去
    const lift = c.env4(CLICK - 0.26, CLICK - 0.07, CLICK - 0.05, CLICK + 0.05, ease.sine, ease.in2);
    c.at(0.24, () => rig.blinkNow(false)); // 抬眼的时候顺带眨一下
    P.gaze.lerp(cam, look);
    P.headFollow += (0.90 - P.headFollow) * head;
    P.head.z += (0.09 - 0.05 * seek) * framed;
    P.head.x += 0.045 * press;
    P.lean.x -= 0.07 * framed; P.lean.z -= 0.025 * framed;
    P.shL.x += 0.13 * framed; P.shR.x += 0.13 * framed;
    P.hl.gazeHead = 0.05; P.hl.head = 0.07; P.hl.body = 0.16; P.hl.sh = 0.09; P.hl.finger = 0.035;
    P.noise = 1 - 0.7 * framed;
    if (framed > 0.05) { P.blink = false; P.fixate = 'lock'; }

    const smile = c.env4(0.50, 1.05, 3.10, 3.76);
    rig.setMorph('Fcl_EYE_Joy_R', 0.86 * wink);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.55 * wink);
    rig.setMorph('Momo_MTH_DetachedSmile_L', (0.75 + 0.25 * press) * smile);
    rig.setMorph('Momo_MTH_DetachedSmile_R', smile);
    rig.setMorph('Fcl_BRW_Fun', 0.45 * smile);

    // 框跟着她的眼睛走，正对镜头，跟着头歪一点
    const eye = rig.eyeWorld('left').add(rig.eyeWorld('right')).multiplyScalar(0.5);
    const n = cam.clone().sub(eye).normalize(), up = new V3(0, 1, 0).addScaledVector(n, -n.y).normalize(), side = new V3().crossVectors(up, n);
    const o = eye.clone().addScaledVector(n, 0.20 - 0.02 * seek).addScaledVector(side, 0.008 - 0.004 * seek).addScaledVector(up, -0.0249 - 0.004 * press);
    const basis = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, n)).multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), 0.05 - 0.04 * seek));

    let most = 0;
    for (const sd of ['L', 'R']) {
      const h = P[sd], F = FRAME[sd], s = sd === 'L' ? 1 : -1, from = handAsWrist(rig, sd, h);
      const k = c.w(...F.up) * (1 - c.w(...F.down));
      if (k <= 0) continue;
      most = Math.max(most, k);
      const apart = 1 - c.w(0.86, 1.14, ease.io) * (1 - c.w(2.84, 3.12, ease.io)); // 两只手先各自抬到脸前，再往中间一合；放下时先分开
      const to = F.at.clone(); to.x += 0.030 * s * apart; to.y -= 0.012 * s * apart;
      to.applyQuaternion(basis).add(o);
      const arc = Math.sin(Math.PI * k);
      h.pos.lerpVectors(from.pos, to, k); h.pos.x += 0.045 * s * arc; h.pos.z += 0.030 * arc;
      const q = rig._handFrameQuat(sd, { a1: 'f', d1: from.f, a2: 'p', d2: from.p }, new Q());
      q.slerp(rig._handFrameQuat(sd, { a1: 'f', d1: F.f.clone().applyQuaternion(basis), a2: 'p', d2: F.p.clone().applyQuaternion(basis) }, new Q()), k);
      h.eff = 'wrist'; h.a1 = 'f'; h.d1.set(s, 0, 0).applyQuaternion(q); h.a2 = 'p'; h.d2.set(0, -1, 0).applyQuaternion(q);
      h.pole.lerp(F.pole, k * k); h.hl = 0.03; h.straight = true;
      h.grip2 = F.grip; h.gmix = c.w(F.up[0] + 0.20, F.up[1] - 0.06) * (1 - c.w(F.down[0] + 0.06, F.down[1] - 0.12));
      h.fingers = (h.fingers || [0, 0, 0, 0, 0]).map((x) => x * (1 - k));
      if (sd === 'R') { h.fingers[1] = 0.03 * press; h.fingers[5] = -0.24 * lift + 0.05 * press; }
    }
    rig._allowCupSupination = 44.7 + 35.3 * most; // 小臂拧到位才对得正，跟着手抬起来一点点放开
  },
  end(c) {
    const { P, rig } = c;
    P.L.straight = P.R.straight = false;
    rig._allowNearFaceFlex = rig._allowWideSeatedArm = rig._allowCupSupination = false;
    for (const m of FACE) rig.setMorph(m, 0);
  },
};
