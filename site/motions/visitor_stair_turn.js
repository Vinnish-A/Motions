import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export default {
  name: 'visitor_stair_turn',
  zh: '右手照常流畅写字，头分三段一顿一顿抽帧偏向公屏弹幕行并死锁跟随滚动，释放后0.35秒低头回写',
  group: 'story',
  layer: 'head',
  hands: 'none',
  pen: 'any',
  interruptible: true,
  dur: (_r, opts) => (opts?.control ? 1e5 : 8.8),
  run(c) {
    const { P, rig, t, dur, opts } = c;
    c.perf.writeActive = true;
    c.perf.writePause = false;
    c.perf.forceWrite = true;

    if (opts?.control?.release && !c.inst.params._relAt) {
      c.inst.params._relAt = t;
      c.inst.dur = t + 0.36;
    }
    const relAt = c.inst.params._relAt;
    const outW = relAt ? ease.io(clamp((t - relAt) / 0.35, 0, 1)) : ease.io(clamp((t - (dur - 0.38)) / 0.36, 0, 1));

    // 3 stepped staircase turns with 0.40s pauses between steps
    const s1 = ease.out(clamp((t - 0.15) / 0.11, 0, 1));
    const s2 = ease.out(clamp((t - 0.66) / 0.11, 0, 1));
    const s3 = ease.out(clamp((t - 1.18) / 0.11, 0, 1));
    const stepW = ((s1 + s2 + s3) / 3) * (1 - outW);

    const chatPt = opts?.target
      ? new V3(opts.target.x ?? 0.42, opts.target.y ?? 1.34, opts.target.z ?? 1.10)
      : new V3(0.46, 1.32 + Math.min(0.10, Math.max(0, t - 1.35) * 0.014), 1.08);

    P.gaze.lerp(chatPt, stepW);
    P.headFollow = 0.86;
    P.head.y += 0.36 * stepW;
    P.head.z += 0.12 * stepW;
    P.head.x -= 0.10 * stepW;
    P.hl.head = t < 1.35 ? 0.018 : (relAt ? 0.06 : 0.09);
    P.blink = stepW < 0.3;

    rig.setMorph('Momo_EYELID_Aloof_L', 0.28 * stepW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.28 * stepW);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.52 * stepW);
  },
  end(c) {
    c.perf.forceWrite = false;
    c.rig.setMorph('Momo_EYELID_Aloof_L', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_R', 0);
    c.rig.setMorph('Fcl_EYE_HighlightHide', 0);
  },
};
