import { ease } from '../stage/rig.js';

export default {
  name: 'stance_alien_curiosity_tilt',
  zh: '非人冷静审视：匀速偏头22度零眨眼高光隐去，带冰冷异质玩味观察屏幕外的玩家',
  group: 'director',
  layer: 'head',
  hands: 'none',
  pen: 'any',
  interruptible: false,
  dur: () => 3.4,
  run(c) {
    const { P, rig, dur } = c;
    // Linear constant-velocity mechanical ramp in, motionless hold, smooth return
    const w = c.env4(0.0, 0.85, dur - 0.70, dur, (u) => u, ease.io);

    P.blink = false;
    P.fixate = 'lock';
    P.expr.happy = 0;
    P.still = 0.92 * w;
    const cam = c.look('camera');
    P.gaze.copy(cam);
    rig.eyeOv = w > 0.25 ? cam.clone() : null;
    P.headFollow = 0.86;
    P.head.z = 0.384 * w; // Exact 22 deg
    P.lean.z += 0.05 * w;
    P.head.x = 0.06 * w;

    rig.setMorph('Momo_EYELID_Aloof_L', 0.30 * w);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.30 * w);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.28 * w);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.28 * w);
    rig.setMorph('Momo_BRW_CalmFlat', 0.36 * w);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.85 * w);
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.14 * w);

    c.emit(0.88, 'motionCue', { phase: 'alien_tilt_22deg', tiltDeg: 22 });
  },
  end(c) {
    c.rig.eyeOv = null;
    for (const m of ['Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R', 'Momo_LOWERLID_Tight_L', 'Momo_LOWERLID_Tight_R', 'Momo_BRW_CalmFlat', 'Fcl_EYE_HighlightHide', 'Momo_MTH_DetachedSmile_L']) {
      c.rig.setMorph(m, 0);
    }
  },
};
