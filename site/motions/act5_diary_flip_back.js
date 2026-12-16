import * as THREE from 'three';
import { ease } from '../stage/rig.js';
import { handPen, handFlat } from '../stage/actions.js';

const V3 = THREE.Vector3;

export default {
  name: 'act5_diary_flip_back',
  zh: '右手略抬笔避开纸面，左手探向本子边沿连翻三页回退并按住页边，右手落笔回纸面',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'need',
  interruptible: false,
  dur: () => 4.6,
  init(c) {
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.P.penHeld = 1;
  },
  run(c) {
    const { P, cfg, t } = c;
    const nb = cfg.notebook;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 1;

    const rLift = c.env4(0.10, 0.55, 3.55, 4.15, ease.io, ease.io);
    const rPos = new V3(nb.x - 0.05, nb.top + 0.04 + 0.065 * rLift, nb.z + 0.02);
    handPen(P.R, rPos);
    P.R.hl = 0.035;

    const reachW = c.w(0.15, 0.70, ease.io);
    const flipPhase = (t >= 0.75 && t < 3.25) ? ((t - 0.75) / 2.50) * 3 : 0;
    const flipFrac = flipPhase - Math.floor(flipPhase);
    const flipArc = (t >= 0.75 && t < 3.25) ? Math.sin(Math.PI * flipFrac) : 0;
    const steadyW = c.w(3.25, 3.85, ease.io);

    const restL = new V3(nb.x + 0.14, nb.top + 0.016, nb.z - 0.05);
    const hookL = new V3(nb.x - 0.12 + 0.26 * flipFrac, nb.top + 0.02 + 0.075 * flipArc, nb.z + 0.04);
    const holdL = new V3(nb.x + 0.13, nb.top + 0.016, nb.z - 0.02);

    const lPos = new V3().copy(restL).lerp(hookL, reachW * (1 - steadyW)).lerp(holdL, steadyW);
    handFlat(P.L, lPos, 'L');
    P.L.hl = 0.035;

    P.lean.set(0.24, 0, 0);
    P.gaze.set(nb.x, nb.top + 0.02, nb.z);
    P.headFollow = 0.72;
    P.pageDir = -1;
    P.page = flipArc;

    c.emit(0.95, 'page_turn', { dir: -1, page: 1 });
    c.emit(1.78, 'page_turn', { dir: -1, page: 2 });
    c.emit(2.60, 'page_turn', { dir: -1, page: 3 });
    c.emit(4.05, 'motionCue', { phase: 'diary_flip_land' });
  },
  end(c) {
    c.P.page = 0;
    c.P.pageDir = 0;
    c.perf.penInHand = true;
  },
};
