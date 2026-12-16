import * as THREE from 'three';
import { ease, TAU } from '../stage/rig.js';

const V3 = THREE.Vector3;

export default {
  name: 'hair_fiddle',
  zh: '视线微移，左手指尖贴住左胸前垂落的发梢轻轻绕捻把玩，不与台灯重叠，随后放手回桌',
  group: 'body',
  layer: 'body',
  hands: 'L',
  pen: 'any',
  dur: (r) => r.range(4.4, 5.6),
  run(c) {
    const { P, rig, t, dur } = c;
    rig._allowNearFaceFlex = true;
    const k = c.env4(0.15, 0.95, dur - 0.95, dur - 0.10, ease.io, ease.io);
    const ph = t * TAU * 1.35;
    // Touch actual front-left chest hair strand (`x = +0.088`, well inside body silhouette away from right-side lamp!)
    const strand = rig.headWorld(new V3(0.086 + Math.cos(ph) * 0.010, -0.145 + Math.sin(ph) * 0.010, 0.095));
    const fromL = c.saved('fromL', () => rig.wristFor('L', P.L));
    const fromD1 = c.saved('ld1', () => P.L.d1.clone());
    const fromD2 = c.saved('ld2', () => P.L.d2.clone());

    P.L.pos.lerpVectors(fromL, strand, k);
    P.L.eff = 'tip';
    P.L.a1 = 'f'; P.L.d1.copy(fromD1).lerp(new V3(-0.26, 0.84, -0.46).normalize(), k).normalize();
    P.L.a2 = 'p'; P.L.d2.copy(fromD2).lerp(new V3(-0.88, -0.20, -0.42).normalize(), k).normalize();
    P.L.pole.set(0.36, -0.82, -0.46);
    P.L.grip = k > 0.35 ? 'pinch' : 'relaxed';
    P.L.hl = 0.055;

    P.head.z += 0.08 * k;
    P.lean.z -= 0.03 * k;
    P.gaze.lerp(new V3(0.18, 1.32, 1.15), 0.55 * k);
    P.headFollow = 0.45;
  },
  end(c) {
    c.rig._allowNearFaceFlex = false;
  },
};
