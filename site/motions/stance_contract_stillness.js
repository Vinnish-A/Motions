import { handFlat, handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

export default {
  name: 'stance_contract_stillness',
  zh: '契约寒意定格：笔猛地僵住写字声抽空，胸背绷直收肩屏息，高光隐去阴冷审视玩家',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 3.6,
  run(c) {
    const { P, rig, dur } = c;
    const w = c.env4(0.0, 0.36, dur - 0.45, dur, ease.out, ease.io);
    c.perf.writeActive = false;
    c.perf.writePause = true;
    rig.setPenMute(w > 0.2);

    P.still = 0.99 * w;
    P.noise = 1 - 0.99 * w;
    P.blink = false;
    P.fixate = 'lock';
    P.expr.happy = 0;
    rig.unc.noBreath = w > 0.25;

    P.lean.set(0.11 - 0.04 * w, 0, 0);
    P.shL.set(0.025 * w, -0.03 * w);
    P.shR.set(0.025 * w, -0.03 * w);
    const cam = c.look('camera');
    P.gaze.copy(cam);
    P.headFollow = 0.88;
    P.head.x = 0.08 * w;
    if (w > 0.3) rig.eyeOv = cam.clone();

    const frozenR = c.saved('frozenR', () => c.W.toWorld(c.W.cur));
    if (c.perf.penInHand) handPen(P.R, frozenR);
    else handFlat(P.R, c.nbPt(-0.115, -0.07, 0.018), 'R');
    handFlat(P.L, c.nbPt(0.115, -0.07, 0.018), 'L');
    P.L.hl = 0.02; P.R.hl = 0.02;

    rig.setMorph('Momo_EYELID_Aloof_L', 0.34 * w);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.34 * w);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.30 * w);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.30 * w);
    rig.setMorph('Momo_BRW_CalmFlat', 0.42 * w);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.92 * w);

    c.emit(0.38, 'motionCue', { phase: 'contract_stillness' });
  },
  end(c) {
    c.rig.setPenMute(false);
    c.rig.unc.noBreath = false;
    c.rig.eyeOv = null;
    for (const m of ['Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R', 'Momo_LOWERLID_Tight_L', 'Momo_LOWERLID_Tight_R', 'Momo_BRW_CalmFlat', 'Fcl_EYE_HighlightHide']) {
      c.rig.setMorph(m, 0);
    }
  },
};
