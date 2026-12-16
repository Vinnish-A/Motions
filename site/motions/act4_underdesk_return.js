import * as THREE from 'three';
import { CLIPS, handFlat } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

export default {
  name: 'act4_underdesk_return',
  zh: '桌下安静探出，双手先后实实在在扣住近侧桌沿发力升回座位，取笔恢复写字',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  interruptible: false,
  dur: () => 10.4,
  init(c) {
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.P.penHeld = 0;
  },
  run(c) {
    const { P, rig, cfg, t } = c;
    const top = cfg.desk.top;
    const edge = cfg.desk.front - cfg.desk.depth;

    c.perf.writeActive = false;
    c.perf.writePause = true;
    Object.assign(P, { still: 1, blink: false, noise: 0, breath: 0, headFollow: 0 });

    const peek = c.w(2.0, 5.95, ease.io);
    const rise = c.w(6.65, 8.45, ease.io);
    P.hl.body = 0.024;
    P.hip.set(-0.038 * (1 - rise), (-0.704 + 0.282 * peek) * (1 - rise), -0.182 * (1 - rise));
    P.lean.set(0.04 + 0.11 * rise, 0, -0.055 * (1 - rise));
    P.head.x = 0.09 * (1 - rise);
    P.gaze.copy(c.look('camera'));
    P.gaze.y += 0.48 * c.env4(4.7, 6.0, 6.9, 8.2);
    P.eyesWide = true;

    const restL = new V3(0.115, cfg.notebook.top + 0.018, cfg.notebook.z - 0.12);
    const restR = new V3(-0.105, cfg.notebook.top + 0.018, cfg.notebook.z - 0.12);

    for (const side of ['L', 'R']) {
      const h = P[side], left = side === 'L', s = left ? 1 : -1;
      const onEdge = left ? c.w(0.35, 1.45, ease.io) : c.w(5.95, 6.60, ease.io);
      const curl = left ? c.w(1.25, 1.85, ease.io) : c.w(6.15, 6.65, ease.io);
      const release = c.w(8.35, 9.05, ease.io);

      const under = new V3(0.16 * s, top - 0.18, edge - 0.06);
      const gripEdge = new V3(0.16 * s, top + 0.016, edge + 0.045);
      const restPt = left ? restL : restR;

      const p = new V3().lerpVectors(under, gripEdge, onEdge).lerp(restPt, release);
      if (release > 0.01 && release < 0.99) p.y += 0.04 * Math.sin(Math.PI * release);
      handFlat(h, p, side, 0);
      h.hl = 0.018;
      h.d1.set(0, (1 - curl) * 0.85 * (1 - release), 0.55 + curl * 0.45).normalize();
      h.fingers = [0.82, 0.52, 0.58, 0.62, 0.65].map(x => x * curl * (1 - release));
    }

    c.at(0, () => { rig.snapAll(P); rig.resetPhysics(); rig.vrm.scene.visible = false; });
    c.at(0.46, () => { rig.vrm.scene.visible = true; });
    c.emit(0, 'desk_silent');
    c.emit(1.72, 'desk_grip');

    if (t >= 8.74) {
      const local = Object.create(c);
      Object.defineProperty(local, 't', { value: t - 8.74 });
      CLIPS.pen_take.run(local);
      c.at(9.31, () => { c.perf.penInHand = true; });
    }
    P.expr.happy = 0.28 * c.w(9.25, 10.0);
  },
  end(c) {
    c.rig.vrm.scene.visible = true;
    c.P.eyesWide = false;
    c.P.L.fingers = null;
    c.P.R.fingers = null;
  },
};
