import {straightenChair} from './slow-room.js';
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
    straightenChair(c,c.w(SLAM,SEATED));
    const stage = typeof WW !== 'undefined' ? WW.stage : null;
    const camera = stage?.camera || window.reviewCamera;
    const canvas = (stage?.renderer || window.reviewRenderer)?.domElement;

    c.perf.writeActive = false;
    c.perf.writePause = true;
    Object.assign(P, { still: 1, blink: false, noise: 0, breath: 0, headFollow: 0 });

    // 1 = 贴在屏幕上，0 = 坐在椅子上。拍上来没有过程，只有退回去有。
    // 空椅静止两秒时让关节就位，拍屏那帧只切可见性。撤掌时肩先松，
    // 右手先够到桌沿，骨盆落座时胸口跟着压低一点。
    const brace = c.w(.04,1.16);
    const k = brace * (1 - c.w(LEAVE, SEATED, ease.io));
    const land = c.env4(5.66,6.00,6.03,6.54);
    P.hip.set(.014*land, .079*k-.017*land, .067*k);
    P.lean.set(.15+.39*k+.089*land, -.032*land, .041*land);
    P.head.set(-.41*k+.045*c.env4(5.95,6.19,6.21,6.64), 0, 0);
    P.gaze.copy(camera ? camera.position : c.look('camera'));
    P.hl.body = 0.024;
    P.eyesWide = t < SEATED;
    // 只有嘴在笑，眼睛不动。
    rig.setMorph('Fcl_MTH_Fun', 0.8 * c.w(SEATED - 0.4, SEATED + 0.8) * (1 - c.w(9.7, 10.4)));
    rig.hairFront = 0.34 * k;

    for (const side of ['L', 'R']) {
      const h = P[side], s = side === 'L' ? 1 : -1;
      const rest = new V3(0.11 * s, cfg.notebook.top + 0.018, cfg.notebook.z - 0.12);
      const late = side==='L' ? .15 : 0;
      const arm=brace*(1-c.w(LEAVE+late,5.89+late));
      const angle=1.52*c.w(.08,1.14)*(1-c.w(LEAVE+.14+late,5.48+late));
      const ct=Math.cos(angle),st=Math.sin(angle);
      handFlat(h,rest.lerp(new V3(.116*s,1.363,.445),arm),side,0);
      h.straight=true;
      h.pos.x+=s*.043*Math.sin(arm*Math.PI);
      h.pos.z-=.046*Math.sin(arm*Math.PI);
      h.d1.set(.08*s*arm,st-.05*ct,ct+.05*st).normalize();
      h.d2.set(0,-ct,st);
      h.pole.set(.46*s,-.70,-.54);
      h.hl=.034;
    }

    c.at(0, () => { rig.vrm.scene.visible = false; });
    c.emit(0, 'desk_silent');
    c.at(SLAM, () => {
      rig.resetPhysics();
      rig.vrm.scene.visible = true;
    });
    if (camera && canvas) {
      const scale = 1 + 2.1 * k;
      const face = c.head(0, 0.025, 0.08).project(camera);
      const offset = -face.y * 0.5 * k;
      if (t >= SLAM) canvas.style.transform = 'scale(' + scale + ') translateY(' + offset * -100 + '%)';
      if (t >= SLAM) canvas.style.filter = k > 0 ? 'contrast(' + (1 + 0.27 * k) + ') brightness(' + (1 + 0.14 * k) + ')' : '';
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
    c.rig.releaseEmptyChair?.();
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
