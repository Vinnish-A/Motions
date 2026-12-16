import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

export default {
  name: 'act5_glass_hold',
  zh: '从同桌叠臂姿势探身凑近屏幕，双掌贴按在玻璃内侧凝视十秒后平顺坐回同桌叠臂姿势',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 21.5,
  init(c) {
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    c.P.penHeld = 0;
  },
  run(c) {
    const { P, rig, cfg } = c;
    const top = cfg.desk.top;
    const edgeZ = Math.min(0.285, cfg.desk.front - 0.10);
    const stage = typeof WW !== 'undefined' ? WW.stage : null;
    const camera = stage?.camera || window.reviewCamera;
    const renderer = stage?.renderer || window.reviewRenderer;

    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    P.penHeld = 0;
    Object.assign(P, { still: 1, blink: false, noise: 0, breath: 0 });

    const k = c.env4(0.35, 5.70, 16.15, 21.0, ease.io, ease.io);
    P.hip.set(0, 0.036 * k, 0.026);
    P.lean.set(0.21 + 0.40 * k, 0, 0);
    P.head.set(-0.44 * k, 0, 0);
    P.gaze.copy(camera ? camera.position : c.look('camera'));
    P.headFollow = 0.82 * (1 - k);
    P.hl.body = 0.055;
    rig.hairFront = 0.34 * k;

    const foldL = new V3(0.058, top + 0.030, edgeZ);
    const foldR = new V3(-0.045, top + 0.054, edgeZ + 0.024);

    for (const side of ['L', 'R']) {
      const h = P[side], s = side === 'L' ? 1 : -1;
      const baseFold = side === 'L' ? foldL : foldR;
      const baseD1 = side === 'L' ? new V3(-0.78, -0.05, 0.62).normalize() : new V3(0.76, -0.06, 0.64).normalize();
      const a = c.env4(side === 'L' ? 2.4 : 3.0, 5.85, 16.0, 19.6, ease.io, ease.io);
      const glassPt = new V3(0.148 * s, 1.365, 0.435);
      h.pos.lerpVectors(baseFold, glassPt, a);
      h.pos.y += 0.052 * Math.sin(a * Math.PI);
      h.eff = a > 0.35 ? 'palm' : 'wrist';
      h.a1 = 'f'; h.d1.copy(baseD1).lerp(new V3(0.08 * s, 1, 0).normalize(), a).normalize();
      h.a2 = 'p'; h.d2.set(0, -Math.cos(a * Math.PI / 2), Math.sin(a * Math.PI / 2)).normalize();
      h.pole.set(0.42 * s, -0.76, -0.48);
      h.grip = a > 0.4 ? 'flat' : 'relaxed';
      h.hl = 0.038;
    }

    if (camera && renderer?.domElement?.style) {
      const scale = 1 + 1.65 * k;
      const face = c.head(0, 0.025, 0.08).project(camera);
      const offset = -face.y * 0.5 * k;
      if (stage) {
        renderer.domElement.style.transform = 'scale(' + scale + ') translateY(' + offset * -100 + '%)';
      }
      c.at(6.0, () => {
        const palms = {};
        for (const side of ['L', 'R']) {
          const p = rig.effectorWorld(side, 'palm').project(camera);
          palms[side] = [0.5 + p.x * scale / 2, 0.5 - (p.y / 2 + offset) * scale];
        }
        c.perf.emit('glass_contact', { palms });
      });
    }
    c.emit(16.0, 'glass_release');
  },
  end(c) {
    c.rig.hairFront = 0; c.rig._hairKey = null; // the hair cache key rounds to 3 decimals: force the rest values back
    const stage = typeof WW !== 'undefined' ? WW.stage : null;
    if (stage?.renderer?.domElement?.style) stage.renderer.domElement.style.transform = '';
    if (!c.completed) c.perf.emit('glass_release');
  },
};
