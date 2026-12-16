import { ease } from '../stage/rig.js';
import { handFlat, handPen } from '../stage/actions.js';

export default {
  name: 'page_back',
  zh: '看左页边，右手让位，左手勾起左页平顺往回翻',
  group: 'write',
  layer: 'body',
  hands: 'L',
  pen: 'free',
  interruptible: false,
  dur: () => 3.4,
  run(c) {
    const P = c.P, W = c.W, t = c.t, d = c.dur;
    c.perf.writeActive = false;

    const fromL = c.saved('fromL', () => P.L.pos.clone());
    const reach = c.w(0, 0.62, ease.io);
    const flip = c.w(0.72, 1.85, ease.io);
    const settle = c.w(1.92, d, ease.io);

    const leftEdge = c.nbPt(0.182, -0.084, 0.010);
    const onFlip = c.nbPt(0.182 * Math.cos(Math.PI * flip), -0.084, 0.010 + 0.165 * Math.sin(Math.PI * flip));
    const restL = c.nbPt(0.155, -0.108, 0.014);

    const ptL = fromL.clone().lerp(onFlip, reach).lerp(restL, settle);
    ptL.y += 0.036 * Math.sin(Math.PI * reach) + 0.042 * Math.sin(Math.PI * settle);
    handFlat(P.L, ptL, 'L');
    P.L.eff = 'tip';
    P.L.grip = 'relaxed';
    P.L.hl = 0.016;
    P.L.d1.set(-0.28, -0.24, 0.93).normalize();

    const clearR = c.env4(0, 0.48, 2.15, d);
    const parkR = c.nbPt(-0.215, -0.145, 0.028);
    if (c.perf.penInHand) {
      handPen(P.R, W.toWorld(W.cur).lerp(parkR, clearR));
    } else {
      P.R.pos.lerp(parkR, clearR);
    }
    P.R.pos.y += 0.028 * Math.sin(Math.PI * clearR);
    P.R.pole.set(-0.55, -0.65, -0.45);

    P.lean.y -= 0.20 * Math.sin(Math.PI * flip);
    P.lean.x += 0.12 * flip * (1 - settle) + 0.05 * c.env4(2.0, 2.6, 3.0, d);
    P.lean.z += 0.03 * c.env4(0.2, 0.8, 1.6, 2.2);

    P.page = t < 0.72 ? 1 : t > 1.85 ? 0 : 1 - flip;
    P.pageDir = -1;

    const hinge = c.nbPt(0, -0.084, 0);
    P.gaze.copy(t < 0.72 ? leftEdge : onFlip.clone().lerp(hinge, 0.4));
    P.headFollow = 0.65;

    c.emit(0.72, 'pagelift', { dir: -1 });
    c.emit(1.28, 'page', { dir: -1 });
    c.emit(1.85, 'pageland', { dir: -1 });
  },
};
