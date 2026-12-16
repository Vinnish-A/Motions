import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;

export default {
  name: 'lean_back_ceiling',
  zh: '往椅背深仰靠住，双手滑离桌面自然垂落腿上不撑桌，仰头望向天花板发呆后回正',
  group: 'body',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  dur: (r) => r.range(6.0, 7.6),
  run(c) {
    const { P, cfg, dur } = c;
    const top = cfg.desk.top;
    c.perf.writeActive = false;

    const k = c.env4(0.20, 1.35, dur - 1.35, dur - 0.18, ease.io, ease.io);
    const hd = c.env4(0.95, 1.95, dur - 1.85, dur - 0.90, ease.io, ease.io);
    const fr = c.saved('r', () => P.R.pos.clone());
    const fl = c.saved('l', () => P.L.pos.clone());

    const edgeR = new V3(-0.14, top + 0.035, 0.015), edgeL = new V3(0.14, top + 0.035, 0.015);
    const lapR = new V3(-0.11, top - 0.155, -0.065), lapL = new V3(0.11, top - 0.155, -0.065);
    const k1 = clamp(k * 2, 0, 1), k2 = clamp(k * 2 - 1, 0, 1);

    P.R.pos.copy(fr).lerp(edgeR, ease.sine(k1)).lerp(lapR, ease.sine(k2));
    P.L.pos.copy(fl).lerp(edgeL, ease.sine(k1)).lerp(lapL, ease.sine(k2));
    for (const [h, s] of [[P.R, -1], [P.L, 1]]) {
      h.eff = 'palm';
      h.a1 = 'f'; h.d1.lerp(new V3(-s * 0.22, -0.45, 0.86).normalize(), k).normalize();
      h.a2 = 'p'; h.d2.lerp(new V3(0, -1, 0), k).normalize();
      h.grip = 'relaxed';
      h.pole.set(s * 0.44, -0.88, -0.32);
      h.hl = 0.06;
    }

    P.lean.x -= 0.36 * k;
    P.hip.z -= 0.11 * k;
    P.hip.y -= 0.016 * k;
    P.head.x -= 0.34 * hd;
    P.gaze.lerp(new V3(0.0, 2.65, 0.35), hd);
    P.headFollow = mix(P.headFollow, 0.62, hd);
    P.lid = Math.max(P.lid, 0.24 * hd);
    P.breath = 0.85;
    c.emit(0.30, 'chair', { kind: 'lean_back' });
    c.emit(dur - 1.25, 'chair', { kind: 'lean_in' });
  },
};
