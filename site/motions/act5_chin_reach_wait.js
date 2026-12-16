import * as THREE from 'three';
import { ensurePenHolderProp } from '../fixtures/pen-holder-prop.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

export default {
  name: 'act5_chin_reach_wait',
  zh: '左肘撑桌托腮、右手掌心朝上伸向镜头要笔，死盯镜头静止等待',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: true,
  dur: (_r, opts) => (opts?.waitOnly || opts?.loop || opts?.control ? 1e5 : 5.0),
  init(c) {
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    c.P.penHeld = 0;
    c.rig._allowCupSupination = false;
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    if (prop.state !== 'tipped_scattered') {
      prop.commitTippedScattered({ spillHeroOffscreen: true });
    }
  },
  run(c) {
    const { P, t, cfg, rig, opts } = c;
    const top = cfg.desk.top;

    if ((opts?.control?.release || opts?.control?.released) && !c.inst.done) {
      c.inst.done = true;
    }

    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    P.penHeld = 0;
    rig._allowCupSupination = 92;

    const inW = c.w(0.0, 0.76, ease.io);
    const breath = Math.sin(t * 1.45) * 0.0022;
    const fingerDrift = Math.sin(t * 1.15) * 0.032 * inW;

    P.hip.set(0.014 * inW, 0, 0.028 * inW);
    P.lean.set(0.15 + 0.12 * inW, -0.02 * inW, -0.05 * inW);
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.84;
    P.head.set(0.03 * inW, 0, -0.085 * inW);
    P.blink = true;
    P.still = 0.90;
    rig.setMorph('Momo_EYELID_Aloof_L', 0.24 * inW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.24 * inW);

    const fromL = c.saved('fromL', () => rig.wristFor('L', P.L));
    const fromD1L = c.saved('fromD1L', () => P.L.d1.clone());
    const fromD2L = c.saved('fromD2L', () => P.L.d2.clone());
    const fromR = c.saved('fromR', () => rig.wristFor('R', P.R));
    const fromD1R = c.saved('fromD1R', () => P.R.d1.clone());
    const fromD2R = c.saved('fromD2R', () => P.R.d2.clone());

    const chinSpot = c.head(0.035, -0.034, 0.068);
    const L = P.L;
    L.eff = inW > 0.35 ? 'knuckle' : 'wrist';
    L.a1 = 'f'; L.a2 = 'p';
    L.pos.lerpVectors(fromL, chinSpot, inW);
    L.d1.copy(fromD1L).lerp(new V3(-0.36, 0.84, -0.40).normalize(), inW).normalize();
    L.d2.copy(fromD2L).lerp(new V3(-0.34, 0.54, -0.77).normalize(), inW).normalize();
    L.pole.set(0.42, -0.96, 0.56);
    L.grip = inW > 0.40 ? 'loose' : 'relaxed';
    L.fingers = inW > 0.40 ? [0.25, 0.52, 0.62, 0.68, 0.72].map(v => v * inW) : null;
    L.hl = 0.038;

    const reachR = new V3(-0.058, top + 0.116 + breath, 0.415);
    const R = P.R;
    R.eff = 'palm';
    R.a1 = 'f'; R.a2 = 'p';
    R.pos.lerpVectors(fromR, reachR, inW);
    R.pos.y += 0.026 * Math.sin(Math.PI * inW);
    R.d1.copy(fromD1R).lerp(new V3(0.10, 0.12, 0.988).normalize(), inW).normalize();
    R.d2.copy(fromD2R).lerp(new V3(0.06, 0.98, -0.18).normalize(), inW).normalize();
    R.pole.set(-0.32, -0.84, -0.44);
    R.grip = inW > 0.35 ? 'demand_palm' : 'relaxed';
    R.fingers = inW > 0.55 ? [0, fingerDrift, fingerDrift * 1.15, fingerDrift * 0.95, fingerDrift * 0.75] : null;
    R.hl = 0.042;
  },
  end(c) {
    c.rig._allowCupSupination = false;
    c.rig.setMorph('Momo_EYELID_Aloof_L', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_R', 0);
    c.P.L.fingers = null;
    c.P.R.fingers = null;
    c.perf.penInHand = false;
  },
};
