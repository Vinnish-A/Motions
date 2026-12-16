import { handPen } from '../stage/actions.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const bell = (u) => Math.sin(Math.PI * clamp(u, 0, 1));

export default {
  name: 'thumb_cap_twice',
  zh: '平时换行小习惯：笔尖微抬离纸，大拇指按压笔帽两下后落笔续写',
  group: 'study',
  layer: 'body',
  hands: 'R',
  pen: 'need',
  dur: () => 0.68,
  init(c) {
    c.inst.params._clicked = false;
  },
  run(c) {
    const { P, t, dur } = c;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const lift = c.env4(0.0, 0.12, dur - 0.14, dur);
    const cur = c.W?.cur || { s: 0, t: 0, h: 0 };
    const p = c.W.toWorld({ s: cur.s, t: cur.t, h: 0.016 * lift });
    handPen(P.R, p);
    P.R.hl = 0.015;

    const p1 = t >= 0.14 && t <= 0.34 ? bell((t - 0.14) / 0.20) : 0;
    const p2 = t >= 0.36 && t <= 0.56 ? bell((t - 0.36) / 0.20) : 0;
    const press = Math.max(p1, p2);

    P.R.grip = 'pen';
    P.R.fingers = [0.35 + 0.55 * press, null, null, null, null];
    P.R.pos.y -= 0.003 * press;

    if (!c.inst.params._clicked && t >= 0.24) {
      c.inst.params._clicked = true;
      c.opts?.onClick?.();
    }

    P.gaze.copy(c.W.toWorld({ s: cur.s, t: cur.t, h: 0 }));
    P.headFollow = 0.52;
  },
  end(c) {
    c.P.R.fingers = null;
  },
};
