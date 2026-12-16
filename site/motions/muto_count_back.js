import { Vector3 as V3 } from 'three';

export default {
  name: 'muto_count_back',
  zh: '木头人：背对玩家数“一、二、三，木头人”，随每拍节拍肩背与头部自然微幅起伏点头',
  group: 'game',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  posture: 'standing',
  dur: () => 3.0,
  run(c) {
    const { P, rig, cfg, t } = c;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
    const sy = (cfg.desk.top + 0.04) - hipBaseY;
    c.env?.setChairOffset?.(0, 0, -0.28, 0);
    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    for (const { u, l } of legs) { u.rotation.x = 0.02; l.rotation.x = 0.04; }

    // 4 distinct counting beats ("一 / 二 / 三 / 木头人")
    const beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2.7)), 2);
    P.hip.set(0.012 * Math.sin(t * 2.1), sy - 0.010 * beat, -0.14);
    P.lean.set(0.06 + 0.025 * beat, Math.PI, 0);
    P.footTurn = Math.PI;
    P.shL.x = 0.035 * beat;
    P.shR.x = 0.035 * beat;
    P.head.set(0.22 + 0.065 * beat, 0.03 * Math.sin(t * 3.1), 0);
    P.gaze.set(0, 1.15, -2.0);
    P.headFollow = 0.45;

    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p';
      h.pos.set(-s * 0.21, 0.92 + 0.012 * beat, -0.14);
      h.d1.set(0, -0.92, -0.38).normalize();
      h.d2.set(s * 0.90, -0.18, 0.38).normalize();
      h.pole.set(-s * 0.42, -0.78, 0.48);
      h.grip = 'relaxed';
      h.hl = 0.045;
    }
    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
