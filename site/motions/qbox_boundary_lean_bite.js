import * as THREE from 'three';
import { handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

export default {
  name: 'qbox_boundary_lean_bite',
  zh: '提问箱越界拒答：笔尖猛顿，左肘微屈撑桌俯身前压，高光隐去阴冷死盯镜头',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 3.5,
  run(c) {
    const { P, rig, cfg, dur } = c;
    const top = cfg.desk.top;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const envW = c.env4(0.12, 0.68, dur - 0.68, dur, ease.out, ease.io);
    P.blink = false;
    P.fixate = 'lock';
    P.expr.happy = 0;
    P.still = 0.94 * envW;
    rig.unc.noBreath = envW > 0.45;

    P.hip.set(0, 0.012 * envW, 0.032 * envW);
    P.lean.set(0.15 + 0.28 * envW, 0, -0.03 * envW);
    P.head.set(-0.14 * envW, 0, -0.15 * envW);
    const cam = c.look('camera');
    P.gaze.copy(cam);
    P.headFollow = 0.90;
    if (envW > 0.35) rig.eyeOv = cam.clone();

    rig.setMorph('Momo_EYELID_Aloof_L', 0.32 * envW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.32 * envW);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.28 * envW);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.28 * envW);
    rig.setMorph('Momo_BRW_CalmFlat', 0.36 * envW);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.85 * envW);

    // Left hand plants on desk with a soft bent elbow (z = 0.26, pole tucked low-outward -> never locked straight!)
    const fromL = c.saved('fromL', () => rig.wristFor('L', P.L));
    const braceL = new V3(0.175, top + 0.028, 0.255);
    P.L.pos.lerpVectors(fromL, braceL, envW);
    P.L.eff = 'palm'; P.L.a1 = 'f'; P.L.a2 = 'p';
    P.L.d1.set(-0.18, -0.06, 0.98).normalize();
    P.L.d2.set(0, -1, 0);
    P.L.pole.set(0.52, -0.76, -0.48);
    P.L.grip = envW > 0.35 ? 'flat' : 'rest';
    P.L.hl = 0.042;

    const stopPt = c.saved('stopPt', () => c.W.toWorld(c.W.cur));
    handPen(P.R, stopPt);
    P.R.hl = 0.025;

    c.emit(0.20, 'motionCue', { phase: 'qbox_boundary_stop' });
  },
  end(c) {
    c.rig.unc.noBreath = false;
    c.rig.eyeOv = null;
    for (const m of ['Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R', 'Momo_LOWERLID_Tight_L', 'Momo_LOWERLID_Tight_R', 'Momo_BRW_CalmFlat', 'Fcl_EYE_HighlightHide']) {
      c.rig.setMorph(m, 0);
    }
  },
};
