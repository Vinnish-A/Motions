import { ease } from '../stage/rig.js';
import { handPen, handFlat } from '../stage/actions.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;

export default {
  name: 'day1031_hard_freeze_12s_stare',
  zh: '第1031天终局定格：笔尖骤停纸面，极慢抬头零眨眼死盯12秒，恢复呼吸后缓缓低头写回原处',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'need',
  interruptible: false,
  dur: (_r, opts) => (typeof opts?.duration === 'number' ? opts.duration : 16.5),
  init(c) {
    c.perf.writeActive = true;
    c.perf.writePause = false;
  },
  run(c) {
    const { P, rig, t, dur } = c;
    const freezeAt = 0.42;

    if (t < freezeAt) {
      c.perf.writeActive = true;
      c.perf.writePause = false;
      return;
    }

    c.perf.writeActive = false;
    c.perf.writePause = true;
    rig.setPenMute(true);

    const frozenPenPt = c.saved('frozenPenPt', () => c.perf.writer.toWorld({ ...c.perf.writer.cur, h: 0.0002 }));
    handPen(P.R, frozenPenPt);
    P.R.hl = 0.02;

    handFlat(P.L, c.nbPt(0.105, -0.085, 0.018), 'L');
    P.L.grip = 'rest';
    P.L.hl = 0.02;

    const raiseU = ease.io(clamp((t - 0.60) / 1.80, 0, 1));
    const returnU = ease.io(clamp((t - (dur - 2.10)) / 1.90, 0, 1));
    const stareW = raiseU * (1 - returnU);
    const lookU = clamp((t - 0.52) / 1.25, 0, 1) * (1 - returnU);

    const resuming = t >= dur - 2.10;
    P.still = 1.0 - 0.85 * returnU;
    P.noise = 0.0;
    P.blink = resuming && t >= dur - 1.80;
    P.fixate = resuming ? 'none' : 'lock';
    rig.unc.noBreath = !resuming;

    const cam = c.look('camera');
    P.gaze.lerpVectors(frozenPenPt, cam, lookU);
    P.headFollow = mix(0.68, 0.90, stareW);
    P.hl.head = resuming ? 0.16 : 0.28;
    P.hl.gazeHead = resuming ? 0.14 : 0.26;

    rig.setMorph('Momo_EYELID_Aloof_L', 0.34 * stareW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.34 * stareW);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.28 * stareW);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.28 * stareW);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.62 * stareW);
    rig.setMorph('Momo_BRW_CalmFlat', 0.40 * stareW);

    c.emit(freezeAt, 'motionCue', { phase: 'pen_hard_freeze' });
    c.emit(2.40, 'motionCue', { phase: 'stare_12s_lock' });
    c.emit(dur - 2.05, 'motionCue', { phase: 'stare_resume_breath' });
  },
  end(c) {
    c.rig.setPenMute(false);
    c.rig.unc.noBreath = false;
    c.P.blink = true;
    for (const m of ['Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R', 'Momo_LOWERLID_Tight_L', 'Momo_LOWERLID_Tight_R', 'Fcl_EYE_HighlightHide', 'Momo_BRW_CalmFlat']) {
      c.rig.setMorph(m, 0);
    }
    c.perf.penInHand = true;
  },
};
