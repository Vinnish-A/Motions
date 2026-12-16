import * as THREE from 'three';
const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const quintic = (u) => { const t = clamp(u, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

export default {
  name: 'adjust_collar_focus_settle',
  zh: '左手轻捏领口微调坐姿，深吸一口气收敛心神重新投入演算',
  group: 'body', layer: 'body', hands: 'L', pen: 'any', dur: () => 2.6,
  init(c) { c.rig.setMorph('Fcl_MTH_Close', 0); c.rig._allowNearFaceFlex = true; },
  run(c) {
    const { P, rig, t, dur } = c;
    rig._allowNearFaceFlex = true;
    const envW = c.env4(0.0, 0.55, dur - 0.55, dur, quintic, quintic);
    const neckW = rig.nb('neck').getWorldPosition(new V3());
    const tug = t > 0.65 && t < 1.75 ? Math.sin((t - 0.65) * Math.PI * 2.8) * 0.008 : 0;
    const wristPt = neckW.clone().add(new V3(0.065, -0.105 - Math.max(0, tug) * 0.5, 0.135 + Math.max(0, tug)));
    const fromL = c.saved('fromL', () => rig.effectorWorld('L', 'wrist'));
    P.L.pos.lerpVectors(fromL, wristPt, envW);
    P.L.eff = 'wrist'; P.L.a1 = 'f'; P.L.d1.set(-0.32, 0.62, -0.71).normalize();
    P.L.a2 = 'p'; P.L.d2.set(-0.68, -0.45, -0.58).normalize();
    P.L.pole.set(0.55, -0.68, -0.45); P.L.grip = envW > 0.35 ? 'pinch' : 'relaxed'; P.L.hl = 0.045;
    P.lean.x -= 0.03 * envW; P.head.x += 0.05 * envW;
    P.gaze.copy(neckW.clone().add(new V3(0.03, -0.05, 0.07))); P.headFollow = 0.40;
    if (t > 1.2 && t < 1.9) P.breath = 1.6;
    rig.setMorph('Fcl_MTH_Close', 0.22 * envW);
  },
  end(c) { c.rig._allowNearFaceFlex = false; c.rig.setMorph('Fcl_MTH_Close', 0); },
};
