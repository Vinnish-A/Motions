import * as THREE from 'three';
import { ensurePenHolderProp } from '../fixtures/pen-holder-prop.js';
import { handFlat } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;
const quintic = (u) => {
  const t = clamp(u, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export default {
  name: 'uncaught_pen_fade_to_blackout',
  zh: '迟迟没等到递回的笔，从双掌捧等姿势开始，期盼笑意在2秒内线性淡到零变冷凝，再缓慢收手',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'none',
  interruptible: false,
  dur: () => 3.8,
  init(c) {
    ensurePenHolderProp(c.rig, c.cfg);
    c.rig.setMorph('Fcl_EYE_Joy', 0);
    c.rig.setMorph('Fcl_MTH_Joy', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_L', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_R', 0);
    c.rig.setMorph('Momo_LOWERLID_Tight_L', 0);
    c.rig.setMorph('Momo_LOWERLID_Tight_R', 0);
    c.rig.setMorph('Fcl_EYE_HighlightHide', 0);
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    const frontZ = Math.min(0.355, cfg.desk.front - 0.035);
    const rearZ = cfg.desk.front - cfg.desk.depth;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    const smileFactor = 1 - clamp((t - 0.30) / 2.00, 0, 1);
    const eyeCrescent = 0.35 * clamp(smileFactor * 1.25, 0, 1);
    rig.setMorph('Fcl_EYE_Joy', eyeCrescent);
    P.expr.happy = 0.45 * smileFactor;
    rig.setMorph('Fcl_MTH_Joy', 0.45 * smileFactor);

    const coldShift = quintic(clamp((t - 0.80) / 1.50, 0, 1));
    if (coldShift > 0.25) {
      P.blink = false;
      P.fixate = 'lock';
    }
    rig.setMorph('Momo_EYELID_Aloof_L', 0.30 * coldShift);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.30 * coldShift);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.22 * coldShift);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.22 * coldShift);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.45 * coldShift);

    const withdrawU = quintic(clamp((t - 2.20) / 1.30, 0, 1));
    P.lean.x += 0.10 * (1 - withdrawU);

    const cupL = new V3(0.048, deskTop + 0.115, frontZ);
    const cupR = new V3(-0.048, deskTop + 0.110, frontZ - 0.004);
    const rearClearL = new V3(0.115, deskTop + 0.042, rearZ - 0.035);
    const rearClearR = new V3(-0.115, deskTop + 0.042, rearZ - 0.035);
    const lapL = new V3(0.12, deskTop - 0.045, rearZ - 0.06);
    const lapR = new V3(-0.12, deskTop - 0.045, rearZ - 0.06);

    for (const [side, sgn, cPt, rPt, lPt] of [
      ['L', 1, cupL, rearClearL, lapL],
      ['R', -1, cupR, rearClearR, lapR],
    ]) {
      const h = P[side];
      if (withdrawU < 0.68) {
        h.pos.lerpVectors(cPt, rPt, withdrawU / 0.68);
      } else {
        h.pos.lerpVectors(rPt, lPt, (withdrawU - 0.68) / 0.32);
      }
      h.eff = 'palm';
      h.a1 = 'f';
      h.d1.set(-0.14 * sgn, mix(0.08, -0.25, withdrawU), 0.96).normalize();
      h.a2 = 'p';
      h.d2.set(-0.22 * sgn, mix(0.91, -0.85, withdrawU), 0.25).normalize();
      h.pole.set(0.42 * sgn, -0.76, -0.52);
      h.grip = withdrawU < 0.3 ? 'cup' : 'relaxed';
      h.hl = 0.07;
    }

    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.76;

    c.at(dur - 0.26, () => {
      rig._ibBlackoutCut = 1;
      c.env.setBlackout?.(true);
    });
    c.at(dur - 0.12, () => {
      const prop = ensurePenHolderProp(rig, cfg);
      prop.resetUpright();
      c.perf.emit('motionCue', { phase: 'blackout_reset_pen' });
    });
  },
  end(c) {
    c.rig.setMorph('Fcl_EYE_Joy', 0);
    c.rig.setMorph('Fcl_MTH_Joy', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_L', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_R', 0);
    c.rig.setMorph('Momo_LOWERLID_Tight_L', 0);
    c.rig.setMorph('Momo_LOWERLID_Tight_R', 0);
    c.rig.setMorph('Fcl_EYE_HighlightHide', 0);
    c.rig._ibBlackoutCut = 0;
    c.env.setBlackout?.(false);
  },
};
