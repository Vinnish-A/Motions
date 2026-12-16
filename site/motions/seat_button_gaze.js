import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export default {
  name: 'seat_button_gaze',
  zh: '回座首帧头眼已直锁玩家刚点过的关闭按钮，停顿0.3秒后极慢低头回到笔尖继续写字',
  group: 'story',
  layer: 'head',
  hands: 'none',
  pen: 'any',
  interruptible: true,
  dur: () => 8.0,
  run(c) {
    const { P, rig, t, dur, opts } = c;
    const btn = opts?.target
      ? new V3(opts.target.x ?? 0.38, opts.target.y ?? 1.48, opts.target.z ?? 1.20)
      : new V3(0.42, 1.48, 1.18);

    const dropW = ease.io(clamp((t - 0.35) / (dur - 0.55), 0, 1));
    c.perf.writeActive = dropW > 0.55;
    c.perf.writePause = dropW <= 0.55;

    const penPt = c.W.toWorld(c.W.cur);
    P.gaze.lerpVectors(btn, penPt, dropW);
    P.headFollow = 0.88 - 0.14 * dropW;
    P.hl.head = t < 0.08 ? 0.004 : 0.16;
    P.hl.gazeHead = t < 0.08 ? 0.004 : 0.14;
    P.blink = dropW > 0.45;
    rig.setMorph('Momo_EYELID_Aloof_L', 0.26 * (1 - dropW));
    rig.setMorph('Momo_EYELID_Aloof_R', 0.26 * (1 - dropW));
    rig.setMorph('Fcl_EYE_HighlightHide', 0.55 * (1 - dropW));

    if (t < 0.04) rig.snapAll?.(P);
  },
  end(c) {
    c.rig.setMorph('Momo_EYELID_Aloof_L', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_R', 0);
    c.rig.setMorph('Fcl_EYE_HighlightHide', 0);
  },
};
