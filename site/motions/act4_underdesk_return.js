import * as THREE from 'three';
import { CLIPS, handFlat } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const SLAM = 2.0, LEAVE = 3.9, SEATED = 6.4, TAKE = 6.7;

export default {
  name: 'act4_underdesk_return',
  zh: '空椅静两秒，双掌和整张脸一帧拍上屏幕，盯住不动，再太顺滑地退回座位，取笔，对镜头笑',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  interruptible: false,
  dur: () => 10.4,
  init(c) {
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    c.P.penHeld = 0;
  },
  run(c) {
    const { P, rig, cfg, t } = c;
    const stage = typeof WW !== 'undefined' ? WW.stage : null;
    const camera = stage?.camera || window.reviewCamera;
    const canvas = (stage?.renderer || window.reviewRenderer)?.domElement;

    c.perf.writeActive = false;
    c.perf.writePause = true;
    Object.assign(P, { still: 1, blink: false, noise: 0, breath: 0, headFollow: 0 });

    // 1 = 贴在屏幕上，0 = 坐在椅子上。拍上来没有过程，只有退回去有。
    const k = 1 - c.w(LEAVE, SEATED, ease.io);
    P.hip.set(0, 0.036 * k, 0.026 * k);
    P.lean.set(0.15 + 0.46 * k, 0, 0);
    P.head.set(-0.44 * k, 0, 0);
    P.gaze.copy(camera ? camera.position : c.look('camera'));
    P.hl.body = 0.024;
    P.eyesWide = t < SEATED;
    // 只有嘴在笑，眼睛不动。
    rig.setMorph('Fcl_MTH_Fun', 0.8 * c.w(SEATED - 0.4, SEATED + 0.8) * (1 - c.w(9.7, 10.4)));
    rig.hairFront = 0.34 * k;

    for (const side of ['L', 'R']) {
      const h = P[side], s = side === 'L' ? 1 : -1;
      const rest = new V3(0.11 * s, cfg.notebook.top + 0.018, cfg.notebook.z - 0.12);
      if (k > 0.35) {
        h.pos.lerpVectors(rest, new V3(0.112 * s, 1.335, 0.425), k);
        h.eff = 'palm';
        h.a1 = 'f'; h.d1.set(0.08 * s, 1, 0).normalize();
        h.a2 = 'p'; h.d2.set(0, 0, 1);
        h.pole.set(0.42 * s, -0.76, -0.48);
        h.grip = 'flat';
        h.hl = 0.022;
      } else {
        const p = rest.clone().lerp(new V3(0.112 * s, 1.335, 0.425), k);
        handFlat(h, p, side, 0);
        h.hl = 0.04;
      }
    }

    c.at(0, () => { rig.vrm.scene.visible = false; });
    c.emit(0, 'desk_silent');
    c.at(SLAM, () => {
      rig.snapAll(P);
      rig.resetPhysics();
      rig.vrm.scene.visible = true;
    });
    if (camera && canvas) {
      const scale = 1 + 2.7 * k;
      const face = c.head(0, 0.025, 0.08).project(camera);
      const offset = -face.y * 0.5 * k;
      if (t >= SLAM) canvas.style.transform = 'scale(' + scale + ') translateY(' + offset * -100 + '%)';
      if (t >= SLAM) canvas.style.filter = k > 0 ? 'contrast(' + (1 + 0.55 * k) + ') brightness(' + (1 + 0.3 * k) + ')' : '';
    }
    c.emit(SLAM, 'glass_slam');
    c.emit(LEAVE, 'glass_release');

    if (t >= TAKE) {
      const local = Object.create(c);
      Object.defineProperty(local, 't', { value: t - TAKE });
      CLIPS.pen_take.run(local);
      c.at(TAKE + 0.57, () => { c.perf.penInHand = true; });
      P.gaze.copy(c.look('camera'));
    }
  },
  end(c) {
    c.rig.vrm.scene.visible = true;
    c.rig.hairFront = 0;
    c.rig.setMorph('Fcl_MTH_Fun', 0);
    c.P.eyesWide = false;
    const stage = typeof WW !== 'undefined' ? WW.stage : null;
    const canvas = (stage?.renderer || window.reviewRenderer)?.domElement;
    if (canvas) canvas.style.transform = canvas.style.filter = '';
    if (!c.completed) c.perf.emit('glass_release');
  },
};
