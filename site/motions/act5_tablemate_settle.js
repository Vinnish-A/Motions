import * as THREE from 'three';
import { handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

export function applyTablemateBase(c, w = 1.0) {
  const { P, cfg } = c;
  const top = cfg.desk.top;
  const edgeZ = Math.min(0.285, cfg.desk.front - 0.10);
  const fromHip = c.saved('tmHip', () => P.hip.clone());
  const fromLean = c.saved('tmLean', () => P.lean.clone());
  P.hip.lerpVectors(fromHip, new V3(0, 0, 0.026), w);
  P.lean.lerpVectors(fromLean, new V3(0.21, 0, 0), w);
  P.gaze.copy(c.look('camera'));
  P.headFollow = 0.82;

  const restL = new V3(0.058, top + 0.030, edgeZ);
  const restR = new V3(-0.045, top + 0.054, edgeZ + 0.024);
  return { top, edgeZ, restL, restR };
}

export default {
  name: 'act5_tablemate_settle',
  zh: '停笔平放于本子上，坐直转正面对镜头，双臂自然叠放于桌沿微微前倾进入同桌模式',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 2.6,
  init(c) {
    c.perf.writeActive = false;
    c.perf.writePause = true;
  },
  run(c) {
    const { P, cfg } = c;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const putPenW = c.w(0.0, 0.72, ease.io);
    const foldW = c.w(0.65, 2.25, ease.io);
    P.penHeld = (1 - putPenW) * (c.perf.penInHand ? 1 : 0);

    const { restL, restR } = applyTablemateBase(c, foldW);
    const fromL = c.saved('fromL', () => P.L.pos.clone());
    const fromR = c.saved('fromR', () => P.R.pos.clone());
    const penSpot = new V3(cfg.notebook.x - 0.02, cfg.notebook.top + 0.012, cfg.notebook.z + 0.02);

    // Right hand lays pen flat on notebook first, then folds smoothly over left wrist on desk edge
    if (putPenW < 0.98 && c.perf.penInHand) {
      handPen(P.R, fromR.clone().lerp(penSpot, putPenW));
      P.R.hl = 0.035;
    } else {
      const rw = c.w(0.75, 2.25, ease.io);
      const laid = c.saved('laid', () => { handPen(P.R, penSpot.clone()); return c.rig.wristFor('R', P.R); }); // 从放下笔时手腕的位置接着走
      P.R.pos.lerpVectors(laid, restR, rw);
      P.R.pos.y += 0.028 * Math.sin(Math.PI * rw);
      P.R.eff = 'wrist'; P.R.a1 = 'f'; P.R.a2 = 'p';
      P.R.d1.set(0.76, -0.06, 0.64).normalize();
      P.R.d2.set(0, -1, 0.10).normalize();
      P.R.pole.set(-0.44, -0.74, -0.50);
      P.R.grip = 'relaxed';
      P.R.hl = 0.045;
    }

    const lw = c.w(0.45, 1.95, ease.io);
    P.L.pos.lerpVectors(fromL, restL, lw);
    P.L.pos.y += 0.024 * Math.sin(Math.PI * lw);
    P.L.eff = 'wrist'; P.L.a1 = 'f'; P.L.a2 = 'p';
    P.L.d1.set(-0.78, -0.05, 0.62).normalize();
    P.L.d2.set(0, -1, 0.08).normalize();
    P.L.pole.set(0.44, -0.74, -0.50);
    P.L.grip = 'relaxed';
    P.L.hl = 0.045;

    P.expr.relaxed = 0.16 * foldW;
    c.at(0.72, () => { c.perf.penInHand = false; });
    c.emit(2.10, 'motionCue', { phase: 'tablemate_settled' });
  },
  end(c) {
    c.perf.penInHand = false;
    c.P.penHeld = 0;
  },
};
