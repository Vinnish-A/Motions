import { ease } from '../stage/rig.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;

export default {
  name: 'smirk_freeze_iris_lock',
  zh: '残留笑意三帧归零，低头约八度、瞳孔上翻死锁镜头（只驱动头颈与表情）',
  group: 'story',
  layer: 'head',
  hands: 'none',
  pen: 'any',
  interruptible: false,
  dur: () => 2.6,
  init(c) {
    c.perf.writeActive = false;
    c.perf.writePause = true;
  },
  run(c) {
    const { P, rig, t, dur } = c;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const cam = c.look('camera');
    P.gaze.copy(cam);
    P.blink = false;
    P.fixate = 'lock';
    rig.eyeOv = cam.clone();

    const smirkW = t < 0.35 ? 1.0 : (t < 0.40 ? 1.0 - (t - 0.35) / 0.05 : 0.0);
    const lockW = t < 0.35 ? 0 : ease.io(clamp((t - 0.35) / 0.45, 0, 1)) * (1 - ease.io(clamp((t - (dur - 0.30)) / 0.30, 0, 1)));

    P.expr.happy = 0;
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.36 * smirkW);
    rig.setMorph('Momo_MTH_DetachedSmile_R', 0.32 * smirkW);
    rig.setMorph('Fcl_EYE_Joy', 0.16 * smirkW);

    P.head.set(-0.04 * smirkW + 0.14 * lockW, 0, 0.10 * smirkW);
    P.headFollow = mix(0.76, 0.25, lockW);
    P.hl.head = (t >= 0.35 && t < 0.65) ? 0.04 : 0.10;

    if (t >= 0.35) {
      P.still = 0.95 * lockW;
      P.eyesWide = lockW > 0.2;
      P.lid = -0.06 * lockW;
      rig.setMorph('Momo_EYELID_Aloof_L', 0.22 * lockW);
      rig.setMorph('Momo_EYELID_Aloof_R', 0.22 * lockW);
      rig.setMorph('Momo_LOWERLID_Tight_L', 0.32 * lockW);
      rig.setMorph('Momo_LOWERLID_Tight_R', 0.32 * lockW);
      rig.setMorph('Fcl_EYE_HighlightHide', 0.62 * lockW);
    }
    c.emit(0.36, 'motionCue', { phase: 'smirk_zeroed_3frame', irisLocked: true });
  },
  end(c) {
    c.P.eyesWide = false;
    c.rig.eyeOv = null;
    for (const m of ['Momo_MTH_DetachedSmile_L', 'Momo_MTH_DetachedSmile_R', 'Fcl_EYE_Joy', 'Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R', 'Momo_LOWERLID_Tight_L', 'Momo_LOWERLID_Tight_R', 'Fcl_EYE_HighlightHide']) {
      c.rig.setMorph(m, 0);
    }
  },
};
