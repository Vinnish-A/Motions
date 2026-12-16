import { Vector3 as V3 } from 'three';
import { ease } from '../stage/rig.js';

export default {
  name: 'muto_head_over',
  zh: '木头人第二轮：身体保持背对朝窗不动，脖子缓慢拧过超限角度回头死盯玩家，再缓慢拧回',
  group: 'game',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  posture: 'standing',
  dur: () => 3.6,
  run(c) {
    const { P, rig, cfg, dur } = c;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
    const sy = (cfg.desk.top + 0.04) - hipBaseY;
    c.env?.setChairOffset?.(0, 0, -0.28, 0);
    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    for (const { u, l } of legs) { u.rotation.x = 0.02; l.rotation.x = 0.04; }

    const twistW = c.env4(0.10, 1.15, dur - 1.05, dur - 0.08, ease.io, ease.io);
    P.hip.set(0, sy, -0.14);
    P.lean.set(0.05, Math.PI, 0);
    P.footTurn = Math.PI;
    P.headFollow = 0.0;
    P.head.set(0, 0, 0);
    // Supernatural 168 deg slow neck overturn via rig.corrTurn (`rig.hairFall` lets hair hang straight down naturally!)
    rig.corrTurn = { p: -0.06 * twistW, y: 2.94 * twistW, r: 0.16 * twistW };
    rig.hairFall = 0.85 * twistW;
    const cam = c.look('camera');
    P.gaze.copy(cam);
    if (twistW > 0.55) rig.eyeOv = cam.clone();
    else rig.eyeOv = null;
    P.blink = false;
    rig.setMorph('Fcl_EYE_HighlightHide', 0.85 * twistW);

    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p';
      h.pos.set(-s * 0.21, 0.92, -0.14);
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
    c.rig.corrTurn = null;
    c.rig.hairFall = 0; c.rig._hairKey = null; // the hair cache key rounds to 3 decimals: force the rest values back
    c.rig.eyeOv = null;
    c.rig.setMorph('Fcl_EYE_HighlightHide', 0);
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
