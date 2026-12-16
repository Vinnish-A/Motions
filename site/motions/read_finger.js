import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

function blendHandLocal(h, k, pos, f, p, grip, eff, pole) {
  h.pos.lerp(pos, k);
  if (eff && k > 0.5) h.eff = eff;
  h.a1 = 'f'; h.d1.lerp(f, k).normalize();
  h.a2 = 'p'; h.d2.lerp(p, k).normalize();
  if (pole) h.pole.lerp(pole, k);
  if (grip && k > 0.45) h.grip = grip;
}

export default {
  name: 'read_finger',
  zh: '左手食指指在有字的页行上逐行往下引读，嘴唇微动默背',
  group: 'write',
  layer: 'body',
  hands: 'L',
  pen: 'any',
  dur: (r, o) => (o?.ms ? o.ms / 1000 : r.range(8.5, 11.5)),
  run(c) {
    const P = c.P, W = c.W;
    c.perf.writeActive = false;

    const lineDur = c.r('ld', 1.7, 2.3);
    const n = Math.floor(c.t / lineDur);
    const u = (c.t % lineDur) / lineDur;
    const k = c.env4(0, 0.55, c.dur - 0.6, c.dur);

    P.R.pos.x -= 0.095 * k;
    P.R.pos.z -= 0.085 * k;
    P.R.pos.y += 0.038 * k;

    const maxLine = Math.max(0, Math.min(W.maxLines - 1, W.line));
    const lineIdx = n % (maxLine + 1);
    const lineEnd = lineIdx === W.line ? Math.max(0.075, W.col) : W.lineLen * 0.85;
    const sAlong = 0.012 + ease.sine(u) * (lineEnd - 0.012);
    const p = W.linePoint(sAlong, lineIdx, 0.003);

    blendHandLocal(
      P.L,
      k,
      p,
      new V3(0.35, -0.45, 0.82),
      new V3(0.1, -0.95, -0.2),
      'point',
      'tip',
      new V3(0.75, -0.3, -0.55),
    );

    P.gaze.copy(p);
    P.headFollow = 0.65;
    P.lean.x += 0.08 * k;
    c.perf.mouthW = Math.max(0, Math.sin(c.t * 9.3) * Math.sin(c.t * 3.1)) * 0.14;
    c.perf.mouthShape = 'aa';
  },
  end(c) {
    c.perf.mouthW = 0;
  },
};
