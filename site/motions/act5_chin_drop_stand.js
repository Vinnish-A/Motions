import * as THREE from 'three';
import { ensurePenHolderProp } from '../fixtures/pen-holder-prop.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

export default {
  name: 'act5_chin_drop_stand',
  zh: '等不到笔脸色转冷，放下托腮左手并收回右手，推椅双手压桌借力起身站定俯视镜头',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 5.4,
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
    const { P, rig, cfg } = c;
    const top = cfg.desk.top;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
    const standHipY = (top + 0.036) - hipBaseY;

    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    P.penHeld = 0;
    P.blink = false;
    P.still = 0.88;

    const baseCam = c.saved('baseCam', () => new V3(...(cfg.camera?.pos || [0, 1.52, 1.55])));
    P.gaze.copy(baseCam);

    const coldW = c.w(0.15, 0.85, ease.io);
    const lDropW = c.w(0.45, 1.45, ease.io);
    const rBackW = c.w(0.95, 1.95, ease.io);
    const pushW = c.w(1.95, 2.95, ease.io);
    const pressW = c.w(2.35, 3.25, ease.io);
    const standW = c.w(2.85, 4.55, ease.io);

    rig._allowCupSupination = rBackW < 0.7 ? 92 : false;

    rig.setMorph('Momo_EYELID_Aloof_L', 0.24 + 0.06 * coldW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.24 + 0.06 * coldW);
    rig.setMorph('Momo_LOWERLID_Tight_L', 0.28 * coldW);
    rig.setMorph('Momo_LOWERLID_Tight_R', 0.28 * coldW);
    rig.setMorph('Momo_BRW_CalmFlat', 0.32 * coldW);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.85 * coldW);

    rig.hairFront = 0.24 * standW;
    rig.hairAirK = 1 - 0.85 * standW;

    const env = c.env || c.perf?.env;
    env?.setChairOffset?.(0, 0, -0.16 * pushW, 0);

    const legs = c.saved('legs', () => ['left', 'right'].map((s, idx) => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, sgn: idx === 0 ? -1 : 1, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    for (const { u, l, sgn } of legs) {
      const uPitch = -1.54 * (1 - standW) + 0.14 * standW;
      const lPitch = 1.61 * (1 - standW) + 0.15 * standW - 0.16 * pushW * (1 - standW);
      u.quaternion.setFromEuler(new THREE.Euler(uPitch, 0.03 * sgn, 0.05 * sgn, 'YXZ'));
      l.quaternion.setFromEuler(new THREE.Euler(lPitch, 0, 0, 'YXZ'));
    }

    const comPress = 0.08 * Math.sin(Math.PI * standW);
    P.hip.set(
      0.014 * (1 - lDropW),
      standHipY * standW,
      0.028 * (1 - pushW) - 0.042 * standW,
    );
    P.lean.set(
      0.27 - 0.07 * lDropW + 0.26 * pressW + comPress,
      -0.02 * (1 - lDropW),
      -0.05 * (1 - lDropW),
    );
    P.shL.set(0, 0.07 * pressW);
    P.shR.set(0, 0.07 * pressW);
    P.headFollow = 0.84 * (1 - standW);
    P.head.set(
      0.03 * (1 - standW) - 0.32 * standW - comPress * 0.65,
      0,
      -0.085 * (1 - lDropW),
    );
    if (standW > 0.85) rig.eyeOv = baseCam.clone();

    const chinSpot = c.head(0.035, -0.034, 0.068);
    const lBrace = new V3(0.15, top + 0.025, 0.35);
    const L = P.L;
    L.eff = lDropW > 0.45 ? 'wrist' : 'knuckle';
    L.a1 = 'f'; L.a2 = 'p';
    L.pos.copy(chinSpot).lerp(lBrace, lDropW);
    L.d1.set(-0.36, 0.84, -0.40).normalize().lerp(new V3(-0.10, -0.06, 0.99).normalize(), lDropW).normalize();
    L.d2.set(-0.34, 0.54, -0.77).normalize().lerp(new V3(0, -1, 0), lDropW).normalize();
    L.pole.set(0.42, -0.96, 0.56).lerp(new V3(0.24, -0.78, -0.58), lDropW);
    L.grip = pressW > 0.3 ? 'flat' : (lDropW < 0.4 ? 'loose' : 'relaxed');
    L.fingers = lDropW < 0.4 ? [0.25, 0.52, 0.62, 0.68, 0.72].map(v => v * (1 - lDropW * 2.2)) : null;
    L.hl = 0.032;

    const reachR = new V3(-0.058, top + 0.116, 0.415);
    const rBrace = new V3(-0.15, top + 0.025, 0.35);
    const R = P.R;
    R.eff = rBackW > 0.45 ? 'wrist' : 'palm';
    R.a1 = 'f'; R.a2 = 'p';
    R.pos.lerpVectors(reachR, rBrace, rBackW);
    if (rBackW > 0.01 && rBackW < 0.99) R.pos.y += 0.024 * Math.sin(Math.PI * rBackW);
    R.d1.set(0.10, 0.12, 0.988).normalize().lerp(new V3(0.10, -0.06, 0.99).normalize(), rBackW).normalize();
    R.d2.set(0.06, 0.98, -0.18).normalize().lerp(new V3(0, -1, 0), rBackW).normalize();
    R.pole.set(-0.32, -0.84, -0.44).lerp(new V3(-0.24, -0.78, -0.58), rBackW);
    R.grip = pressW > 0.3 ? 'flat' : (rBackW < 0.35 ? 'demand_palm' : 'relaxed');
    R.fingers = null;
    R.hl = 0.032;

    c.emit(2.05, 'chair', { kind: 'stand' });
    c.emit(2.55, 'motionCue', { phase: 'desk_brace_stand' });
  },
  end(c) {
    c.rig._allowCupSupination = false;
    c.rig.eyeOv = null;
    c.rig.hairFront = 0;
    c.rig.hairAirK = 1;
    for (const m of [
      'Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R',
      'Momo_LOWERLID_Tight_L', 'Momo_LOWERLID_Tight_R',
      'Momo_BRW_CalmFlat', 'Fcl_EYE_HighlightHide',
    ]) c.rig.setMorph(m, 0);
    c.P.L.fingers = null;
    c.P.R.fingers = null;
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
    c.perf.penInHand = false;
  },
};
