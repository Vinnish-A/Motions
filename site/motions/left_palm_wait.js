import { Vector3 as V3 } from 'three';
import { CLIPS } from '../stage/actions.js';

const WOOD_TAP_X = 0.194;
const woodTapZFor = (cfg) => Math.min(0.256, cfg.desk.front - 0.12);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const quintic = (x) => { const t = clamp(x, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

export default {
  name: 'left_palm_wait',
  zh: '右手继续写字，左手移到空桌面五指自然分开掌根压实保持静止',
  group: 'story', layer: 'body', hands: 'L', pen: 'need',
  interruptible: true, alwaysInterruptible: true,
  dur: (_r, opts) => (opts?.control ? 65 : 4.2),
  run(c) {
    const { P, cfg, t } = c;
    if (c.opts?.control?.release === true) c.inst.dur = Math.min(c.inst.dur, t + 0.05);
    c.perf.writePause = false;
    CLIPS.write.run(c);
    const deskTop = cfg.desk.top;
    const palmTarget = new V3(WOOD_TAP_X, deskTop + 0.006, woodTapZFor(cfg));
    const fromL = c.saved('fromL', () => c.rig.effectorWorld('L', 'palm'));
    const enterW = quintic(clamp(t / 0.8, 0, 1));
    P.L.pos.lerpVectors(fromL, palmTarget, enterW);
    P.L.pos.y += 0.024 * Math.sin(Math.PI * enterW);
    P.L.eff = 'palm'; P.L.a1 = 'f'; P.L.d1.set(-0.16, -0.24, 0.96).normalize();
    P.L.a2 = 'p'; P.L.d2.set(-0.10, -0.96, -0.24).normalize();
    P.L.pole.set(0.44, -0.72, -0.53); P.L.grip = 'flat';
    P.L.fingers = [0.22, 0.08, 0.08, 0.10, 0.12]; P.L.hl = 0.012;
  },
  end(c) { c.P.L.fingers = null; c.P.L.hl = 0.04; },
};
