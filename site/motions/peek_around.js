import * as THREE from 'three';
import { handFlat, handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export default {
  name: 'peek_around',
  zh: '从遮挡面板侧边探出上半身与头死盯玩家并追踪鼠标，后段愈发抽帧一格一格移动，结束硬切回写字',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: true,
  dur: () => 2.2,
  run(c) {
    const { P, rig, t, dur, opts } = c;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const side = opts?.side === 'right' ? 1 : -1;
    // Quantize time progressively toward 8fps stop-motion in the second half!
    const rawU = clamp(t / Math.max(0.1, dur - 0.35), 0, 1);
    const fps = rawU < 0.35 ? 60 : (rawU < 0.7 ? 14 : 7);
    const qt = Math.floor(t * fps) / fps;
    const k = ease.out(clamp(qt / 1.45, 0, 1));

    P.hip.x += side * 0.24 * k;
    P.hip.z += 0.035 * k;
    P.lean.z -= side * 0.34 * k;
    P.lean.x += 0.14 * k;
    P.head.z -= side * 0.18 * k;
    P.hl.body = rawU > 0.35 ? 0.010 : 0.05;
    P.hl.head = rawU > 0.35 ? 0.008 : 0.04;

    const ptr = opts?.pointer
      ? new V3(opts.pointer.x ?? 0, opts.pointer.y ?? 1.42, 1.52)
      : new V3(Math.sin(qt * 1.8) * 0.16, 1.44, 1.52);
    P.gaze.copy(ptr);
    P.headFollow = 0.86;
    P.blink = false;
    P.eyesWide = k > 0.35;
    rig.setMorph('Fcl_EYE_HighlightHide', 0.65 * k);

    handFlat(P.L, c.nbPt(0.13 + side * 0.06 * k, -0.08, 0.018), 'L');
    if (c.perf.penInHand) handPen(P.R, c.nbPt(-0.08 + side * 0.05 * k, -0.07, 0.014));
    else handFlat(P.R, c.nbPt(-0.11 + side * 0.05 * k, -0.08, 0.018), 'R');
  },
  end(c) {
    c.P.eyesWide = false;
    c.rig.setMorph('Fcl_EYE_HighlightHide', 0);
  },
};
