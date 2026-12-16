import { ease } from '../stage/rig.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;

export default {
  name: 'neck_snap_hand_keeps_writing',
  zh: '右手丝毫不停继续写字，头颈陡然偏转逾32度阴冷死盯镜头定格后平滑回落',
  group: 'director',
  layer: 'head',
  hands: 'none',
  pen: 'any',
  interruptible: false,
  dur: () => 2.5,
  run(c) {
    const { P, rig, t, dur } = c;
    c.perf.writeActive = true;
    c.perf.writePause = false;
    c.perf.forceWrite = true;

    let snapW = 0;
    if (t >= 0.32 && t < 0.46) snapW = ease.out((t - 0.32) / 0.14);
    else if (t >= 0.46 && t < 1.75) snapW = 1.0;
    else if (t >= 1.75) snapW = 1 - ease.io(clamp((t - 1.75) / (dur - 1.75), 0, 1));

    const cam = c.look('camera');
    P.gaze.lerp(cam, snapW);
    P.headFollow = mix(0.72, 0.94, snapW);
    // Clear >= 34 deg (0.60 rad) eerie neck tilt + cold deadpan eyes (zero cute smile)
    P.head.z += 0.60 * snapW;
    P.head.y += 0.18 * snapW;
    P.head.x -= 0.14 * snapW;
    P.hl.head = (t >= 0.32 && t < 0.52) ? 0.022 : 0.12;
    P.expr.happy = 0;

    if (snapW > 0.15) {
      P.blink = false;
      P.fixate = 'lock';
      rig.eyeOv = cam.clone();
      rig.setMorph('Momo_EYELID_Aloof_L', 0.32 * snapW);
      rig.setMorph('Momo_EYELID_Aloof_R', 0.32 * snapW);
      rig.setMorph('Momo_LOWERLID_Tight_L', 0.30 * snapW);
      rig.setMorph('Momo_LOWERLID_Tight_R', 0.30 * snapW);
      rig.setMorph('Momo_BRW_CalmFlat', 0.38 * snapW);
      rig.setMorph('Fcl_EYE_HighlightHide', 0.78 * snapW);
    } else {
      rig.eyeOv = null;
    }
  },
  end(c) {
    c.perf.forceWrite = false;
    c.rig.eyeOv = null;
    for (const m of ['Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R', 'Momo_LOWERLID_Tight_L', 'Momo_LOWERLID_Tight_R', 'Momo_BRW_CalmFlat', 'Fcl_EYE_HighlightHide']) {
      c.rig.setMorph(m, 0);
    }
  },
};
