import * as THREE from 'three';
import { clearHorrorSuiteState } from './horror-storyline-suite.js';
import { handFlat } from '../stage/actions.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const quintic = (u) => {
  const t = clamp(u, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export default {
  name: 'twisted_perfunctory_demo',
  zh: '敷衍异变态示范：单手（左手）懒散抬到胸前一半停住，嘴角挂冷淡假笑，不眨眼盯镜头后冷淡收手',
  group: 'director',
  layer: 'body',
  hands: 'L',
  pen: 'free',
  dur: () => 3.2,
  init(c) {
    clearHorrorSuiteState(c.rig);
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const envW = c.env4(0.0, 0.50, dur - 0.50, dur, quintic, quintic);
    const sw = Math.sin(t * Math.PI * 2.2) * 0.025 * envW;

    const neutralL = new V3(0.135, deskTop + 0.035, 0.272);
    const halfChestL = new V3(0.18 + sw, deskTop + 0.20, 0.34);
    P.L.pos.lerpVectors(neutralL, halfChestL, envW);
    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    P.L.d1.set(sw * 0.5, 0.35 * envW, 0.94).normalize();
    P.L.a2 = 'p';
    P.L.d2.set(-0.22, -1 + 0.85 * envW, 0.65 * envW).normalize();
    P.L.pole.set(0.45, -0.75, -0.45);
    P.L.grip = 'relaxed';
    P.L.fingers = [0.22, 0.28, 0.32, 0.38, 0.42];
    P.L.hl = 0.06;

    handFlat(P.R, c.nbPt(-0.128, -0.116, 0.022), 'R');

    P.blink = false;
    P.fixate = 'lock';
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.84;
    P.expr.happy = 0;

    rig.setMorph('Momo_EYELID_Aloof_L', 0.34 * envW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.34 * envW);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.28 * envW);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.28 * envW);
    rig.setMorph('Momo_BRW_CalmFlat', 0.35 * envW);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.52 * envW);
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.42 * envW);
    rig.setMorph('Momo_MTH_DetachedSmile_R', 0.42 * envW);

    c.emit(0.50, 'motionCue', { phase: 'twisted_perfunctory_active', attenuation: 0.48, detachedSmile: 0.42 });
  },
  end(c) {
    clearHorrorSuiteState(c.rig);
  },
};
