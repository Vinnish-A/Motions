import { Vector3 as V3 } from 'three';

const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

export default {
  name: 'bixian_hold_pen',
  zh: '笔仙：低头看纸双手虚握共扶笔悬停在纸面上方',
  group: 'game',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  dur: () => 3.6,
  run(c) {
    const { P, t, cfg } = c;
    const nb = new V3(-0.02, cfg.desk.top + 0.012, 0.24);
    const k = smooth((t - 0.15) / 0.65);
    const hover = new V3(nb.x, nb.y + 0.085, nb.z + 0.01);
    const fr = c.saved('r', () => P.R.pos.clone());
    const fl = c.saved('l', () => P.L.pos.clone());

    P.penHeld = k;
    P.lean.x = 0.18 * k;
    P.head.x = 0.34 * k;
    P.gaze.copy(hover);
    P.headFollow = 0.85;

    P.R.eff = 'palm';
    P.R.pos.lerpVectors(fr, hover, k);
    P.R.a1 = 'f'; P.R.d1.set(0.12, -0.92, 0.36).normalize();
    P.R.a2 = 'p'; P.R.d2.set(-0.92, -0.18, -0.35).normalize();
    P.R.pole.set(-0.45, -0.78, -0.45);
    P.R.grip = 'pen';

    const cupL = hover.clone().add(new V3(0.036, 0.022, 0.014));
    P.L.eff = 'palm';
    P.L.pos.lerpVectors(fl, cupL, k);
    P.L.a1 = 'f'; P.L.d1.set(-0.38, -0.25, 0.89).normalize();
    P.L.a2 = 'p'; P.L.d2.set(-0.88, -0.15, -0.45).normalize();
    P.L.pole.set(0.45, -0.78, -0.45);
    P.L.grip = 'pinch';
    P.L.fingers = [0.42, 0.45, 0.48, 0.52, 0.55];

    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    c.P.L.fingers = null;
  },
};
