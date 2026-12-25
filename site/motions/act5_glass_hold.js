import * as THREE from 'three';
import { ease } from '../stage/rig.js';
import { tablemateFold } from './act5_tablemate_settle.js';

const V3 = THREE.Vector3;
// 竖着拿的手机窄：两只手收到下巴两侧，画面少放大一点，脸和手都在屏幕里
const WIDE = { x: 0.136, y: 1.35, zoom: 1.45 }, TALL = { x: 0.08, y: 1.32, zoom: 0.56 };
const FINGERS = { index: 'Index', middle: 'Middle', ring: 'Ring', little: 'Little' };

export default {
  name: 'act5_glass_hold',
  zh: '从同桌叠臂姿势探身凑近屏幕，双掌贴平按在玻璃内侧、手指微微张开，凝视十秒后平顺坐回叠臂姿势',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 21.5,
  run(c) {
    const { P, rig } = c;
    const stage = typeof WW !== 'undefined' ? WW.stage : null;
    const camera = stage?.camera || window.reviewCamera;
    const renderer = stage?.renderer || window.reviewRenderer;
    const cv = renderer.domElement, G = cv.clientWidth < cv.clientHeight ? TALL : WIDE;

    tablemateFold(c);
    const k = c.env4(0.35, 5.70, 16.15, 21.0, ease.io, ease.io);
    Object.assign(P, { still: k, noise: 1 - k, breath: 1 - k });
    if (k > 0) P.blink = false;
    P.hip.y += 0.036 * k;
    P.lean.x += 0.40 * k;
    P.head.x -= 0.44 * k;
    P.gaze.copy(camera.position);
    P.headFollow = 0.82 * (1 - k);
    P.hl.body = 0.055;
    rig.hairFront = 0.34 * k;

    for (const side of ['L', 'R']) {
      const h = P[side], s = side === 'L' ? 1 : -1;
      const a = c.env4(side === 'L' ? 2.4 : 3.0, 5.85, 16.0, 19.6, ease.io, ease.io);
      h.pos.lerp(new V3(G.x * s, G.y, 0.435), a);
      h.pos.y += 0.052 * Math.sin(a * Math.PI);
      h.eff = a > 0.35 ? 'palm' : 'wrist';
      h.d1.lerp(new V3(0.08 * s, 1, 0).normalize(), a).normalize();
      h.d2.set(0, -Math.cos(a * Math.PI / 2), Math.sin(a * Math.PI / 2)).normalize();
      h.pole.set(0.42 * s, -0.76, -0.48);
      h.grip2 = 'press'; h.gmix = ease.io(Math.min(1, a * 1.6));
      h.hl = 0.038;
    }

    const scale = 1 + G.zoom * k;
    const face = c.head(0, 0.025, 0.08).project(camera);
    const offset = -face.y * 0.5 * k;
    if (stage) cv.style.transform = 'scale(' + scale + ') translateY(' + offset * -100 + '%)';
    // 贴上去的那一刻：掌心和每根手指的关节落在屏幕的哪里（0–1），网页按它画被压平的肉和油印
    c.at(6.0, () => {
      const on = (v) => { const p = v.project(camera); return [0.5 + p.x * scale / 2, 0.5 - (p.y / 2 + offset) * scale]; };
      const palms = {}, hands = {};
      for (const side of ['L', 'R']) {
        const pre = side === 'L' ? 'left' : 'right', at = (n) => rig.nb(pre + n).getWorldPosition(new V3());
        palms[side] = on(rig.effectorWorld(side, 'palm'));
        const chain = (names) => { const p = names.map(at), n = p.length; p.push(p[n - 1].clone().addScaledVector(p[n - 1].clone().sub(p[n - 2]), 0.8)); return p.map(on); };
        hands[side] = { wrist: on(at('Hand')), thumb: chain(['ThumbMetacarpal', 'ThumbProximal', 'ThumbDistal']) };
        for (const [f, n] of Object.entries(FINGERS)) hands[side][f] = chain([n + 'Proximal', n + 'Intermediate', n + 'Distal']);
      }
      c.perf.emit('glass_contact', { palms, hands });
    });
    c.emit(16.0, 'glass_release');
  },
  end(c) {
    c.rig.hairFront = 0;
    const stage = typeof WW !== 'undefined' ? WW.stage : null;
    if (stage) stage.renderer.domElement.style.transform = '';
    if (!c.completed) c.perf.emit('glass_release');
  },
};
