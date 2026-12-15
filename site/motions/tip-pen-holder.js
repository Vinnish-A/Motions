// A06 `tease_tip_pen_holder`: Playfully/teasingly nudges and knocks over the shared 3D PenHolderProp
// on the desk with a fluid left-hand wrist flick, maintaining eye contact with the camera while the pens
// spill and roll persistently across the notebook/desk (`state = 'tipped_scattered'`, optionally rolling
// `hero_old_pen` off the front desk edge when `opts.spillHeroOffscreen` is enabled for Act 5.2.1 reconnect!).
import * as THREE from 'three';
import {
  HOLDER_H,
  HOLDER_R,
  TIP_DIR,
  computeHolderTransform,
  ensurePenHolderProp,
} from '../fixtures/pen-holder-prop.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;

function holderKinematics(t, restTilt) {
  let tilt = 0;
  let slide = 0;
  if (t >= 0.95 && t < 1.80) {
    if (t < 1.32) {
      tilt = 0.32 * ease.io((t - 0.95) / 0.37);
    } else if (t < 1.44) {
      tilt = 0.32;
    } else {
      tilt = mix(0.32, 0.06, ease.io((t - 1.44) / 0.36));
    }
  } else if (t >= 1.80) {
    const u = clamp((t - 1.80) / 0.44, 0, 1);
    tilt = mix(0.06, restTilt, ease.in2(u));
    if (t > 2.24) {
      const bt = t - 2.24;
      const bounce = Math.abs(Math.sin(bt * 16)) * Math.exp(-bt * 7.5) * 0.055;
      tilt = restTilt - bounce;
      slide = 0.012 * ease.out(clamp(bt / 0.45, 0, 1));
    }
  }
  return { tilt, slide };
}

export default {
  name: 'tease_tip_pen_holder',
  zh: '挑逗式地用手指推倒面前的笔筒，笔从里面滚落出来',
  group: 'chat',
  layer: 'body',
  hands: 'L',
  pen: 'any',
  dur: () => 4.6,
  init(c) {
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    if (prop.state !== 'upright') prop.resetUpright();
  },
  run(c) {
    const P = c.P;
    const L = P.L;
    const t = c.t;
    const d = c.dur;
    const deskTop = c.cfg.desk.top;
    const spillHero = Boolean(c.opts?.spillHeroOffscreen || c.opts?.dropHeroOffscreen || c.opts?.act5Reconnect);

    c.perf.writeActive = false;
    c.perf.writePause = true;

    const prop = ensurePenHolderProp(c.rig, c.cfg);
    const restTilt = prop.restTiltAngle();
    const { tilt, slide } = holderKinematics(t, restTilt);
    prop.updateSpillAnimation({
      tiltRad: tilt,
      slideDist: slide,
      elapsedAfterSpill: t - 2.02,
      spillHeroOffscreen: spillHero,
    });

    const hPos = prop.holder.position;
    const hQuat = prop.holder.quaternion;
    const rimContact = new V3(-TIP_DIR.x * (HOLDER_R + 0.008), HOLDER_H - 0.012, -TIP_DIR.z * (HOLDER_R + 0.008))
      .applyQuaternion(hQuat)
      .add(hPos);

    const fromL = c.saved('fromL', () => L.pos.clone());
    const fromD1 = c.saved('fromD1', () => L.d1.clone());
    const fromD2 = c.saved('fromD2', () => L.d2.clone());
    const restL = new V3(0.24, deskTop + 0.026, 0.29);

    const pushEnd = c.saved('pushEnd', () => {
      const p = new V3();
      const q = new Q();
      const kEnd = holderKinematics(2.06, restTilt);
      computeHolderTransform(c.cfg, prop.basePos, kEnd.tilt, kEnd.slide, p, q, TIP_DIR);
      return new V3(-TIP_DIR.x * (HOLDER_R + 0.008), HOLDER_H - 0.012, -TIP_DIR.z * (HOLDER_R + 0.008))
        .applyQuaternion(q)
        .add(p);
    });

    const approachArc = new V3(0.23, deskTop + 0.135, 0.316);
    const flickFollow = pushEnd.clone().add(new V3(-0.02, 0.052, -0.02));
    const handLift = pushEnd.clone().add(new V3(0.025, 0.088, -0.07));

    const d1Approach = new V3(-0.32, -0.52, 0.79).normalize();
    const d2Approach = new V3(-0.30, -0.90, -0.30).normalize();
    const d1Touch = new V3(-0.55, -0.26, 0.79).normalize();
    const d2Touch = new V3(-0.28, -0.94, -0.18).normalize();
    const d1Windup = new V3(-0.44, -0.12, 0.89).normalize();
    const d2Windup = new V3(-0.18, -0.96, -0.20).normalize();
    const d1Flick = new V3(-0.74, -0.36, 0.56).normalize();
    const d2Flick = new V3(-0.42, -0.89, -0.16).normalize();
    const d1Flourish = new V3(-0.22, 0.26, 0.94).normalize();
    const d2Flourish = new V3(-0.12, -0.82, 0.56).normalize();

    const targetD1 = fromD1.clone();
    const targetD2 = fromD2.clone();
    const handTarget = fromL.clone();
    let handWeight = 0;
    let grip = 'relaxed';
    let eff = 'wrist';
    let handHl = 0.11;

    if (t < 0.95) {
      const k = c.w(0.06, 0.95, ease.io);
      if (k < 0.52) {
        const u = ease.io(k / 0.52);
        handTarget.lerpVectors(fromL, approachArc, u);
        targetD1.lerpVectors(fromD1, d1Approach, u).normalize();
        targetD2.lerpVectors(fromD2, d2Approach, u).normalize();
        grip = 'relaxed';
        eff = 'wrist';
      } else {
        const u = ease.reach((k - 0.52) / 0.48);
        handTarget.lerpVectors(approachArc, rimContact, u);
        targetD1.lerpVectors(d1Approach, d1Touch, u).normalize();
        targetD2.lerpVectors(d2Approach, d2Touch, u).normalize();
        grip = u > 0.35 ? 'point' : 'relaxed';
        eff = u > 0.45 ? 'tip' : 'wrist';
      }
      handWeight = k;
      handHl = 0.10;
    } else if (t < 1.80) {
      handTarget.copy(rimContact);
      handWeight = 1;
      grip = 'point';
      eff = 'tip';
      handHl = 0.08;
      if (t < 1.44) {
        const rockW = ease.sine(clamp((t - 0.95) / 0.37, 0, 1));
        targetD1.lerpVectors(d1Touch, d1Flick, rockW * 0.36).normalize();
        targetD2.lerpVectors(d2Touch, d2Flick, rockW * 0.38).normalize();
      } else {
        const wu = ease.io(clamp((t - 1.44) / 0.36, 0, 1));
        targetD1.lerpVectors(d1Touch, d1Windup, wu).normalize();
        targetD2.lerpVectors(d2Touch, d2Windup, wu).normalize();
        handTarget.addScaledVector(TIP_DIR, -0.008 * Math.sin(Math.PI * wu));
      }
    } else if (t < 2.06) {
      const fu = ease.out(clamp((t - 1.80) / 0.26, 0, 1));
      handTarget.copy(rimContact);
      targetD1.lerpVectors(d1Windup, d1Flick, fu).normalize();
      targetD2.lerpVectors(d2Windup, d2Flick, fu).normalize();
      handWeight = 1;
      grip = 'point';
      eff = 'tip';
      handHl = 0.07;
    } else if (t < 2.68) {
      const u = ease.io(clamp((t - 2.06) / 0.62, 0, 1));
      if (u < 0.45) {
        const u1 = u / 0.45;
        handTarget.lerpVectors(pushEnd, flickFollow, ease.out(u1));
        targetD1.lerpVectors(d1Flick, d1Flourish, u1).normalize();
        targetD2.lerpVectors(d2Flick, d2Flourish, u1).normalize();
        grip = u1 > 0.35 ? 'relaxed' : 'point';
        eff = u1 > 0.35 ? 'wrist' : 'tip';
      } else {
        const u2 = (u - 0.45) / 0.55;
        handTarget.lerpVectors(flickFollow, handLift, ease.io(u2));
        targetD1.lerpVectors(d1Flourish, d1Approach, u2).normalize();
        targetD2.lerpVectors(d2Flourish, d2Approach, u2).normalize();
        grip = 'relaxed';
        eff = 'wrist';
      }
      handWeight = 1 - u * 0.2;
      handHl = 0.11;
    } else {
      const u = ease.io(clamp((t - 2.68) / 1.20, 0, 1));
      handTarget.lerpVectors(handLift, restL, u);
      handTarget.y += Math.sin(Math.PI * u) * 0.025;
      targetD1.lerpVectors(d1Approach, fromD1, u).normalize();
      targetD2.lerpVectors(d2Approach, fromD2, u).normalize();
      handWeight = (1 - u) * 0.8;
      grip = 'relaxed';
      eff = 'wrist';
      handHl = 0.13;
    }

    L.pos.copy(handTarget);
    if (handWeight > 0.05) {
      L.eff = eff;
      L.a1 = 'f';
      L.d1.copy(targetD1);
      L.a2 = 'p';
      L.d2.copy(targetD2);
      L.pole.lerp(new V3(0.46, -0.70, -0.54), handWeight);
      L.grip = grip;
      L.hl = handHl;
    }

    const reachLean = c.env4(0.06, 0.85, 2.20, 3.25, ease.io, ease.io);
    const pushKick = c.env4(1.78, 1.98, 2.08, 2.48, ease.out, ease.io);
    const smugBack = c.env4(2.85, 3.35, 3.95, d, ease.io, ease.io);
    P.lean.x += 0.13 * reachLean + 0.03 * pushKick - 0.04 * smugBack;
    P.lean.y -= 0.08 * reachLean;
    P.lean.z -= 0.07 * reachLean;
    P.shL.y += 0.12 * reachLean;

    // Subtle playful shoulder lift kept within graceful <= 7.5° non-shrug envelope
    const microLift = c.env4(3.15, 3.45, 3.72, 4.15, ease.out, ease.io);
    P.shL.x += 0.045 * microLift;
    P.shR.x += 0.040 * microLift;

    const cam = c.look('camera');
    const rollSpot = new V3(0.10, deskTop + 0.02, 0.42);
    const lookDown = c.env4(2.32, 2.58, 2.92, 3.25, ease.io, ease.io);
    // Eyes lead head (0.04s earlier phase)
    const eyeEnv = c.env4(0.04, 0.45, 4.10, d, ease.io, ease.io);
    const headEnv = c.env4(0.14, 0.62, 4.02, d, ease.io, ease.io);
    const gazeTarget = cam.clone().lerp(rollSpot, lookDown * 0.85);
    P.gaze.lerp(gazeTarget, eyeEnv);
    P.headFollow = mix(P.headFollow, 0.76 - 0.14 * lookDown, headEnv);

    const tease = c.env4(0.25, 0.85, 3.95, d, ease.io, ease.io);
    P.head.z += 0.13 * tease + 0.05 * pushKick - 0.06 * lookDown;
    P.head.x -= 0.04 * tease - 0.05 * lookDown;
    P.expr.happy = Math.max(P.expr.happy, 0.28 * tease + 0.06 * pushKick + 0.05 * smugBack);
    P.expr.relaxed = Math.max(P.expr.relaxed, 0.14 * smugBack);
    P.lid = Math.max(P.lid, 0.16 * tease * (1 - lookDown * 0.5));

    c.emit(0.15, 'motionCue', { phase: 'tease_reach' });
    c.emit(1.00, 'motionCue', { phase: 'tease_rock' });
    c.emit(1.80, 'motionCue', { phase: 'knock_over' });
    c.emit(2.24, 'motionCue', { phase: 'holder_hit' });
    c.emit(2.30, 'motionCue', { phase: 'pens_roll' });
    c.emit(2.24, 'foley', { sfx: 'pen_holder_tip' });
    c.emit(2.30, 'foley', { sfx: 'pen_roll_desk' });
    if (spillHero) {
      c.emit(3.05, 'motionCue', { phase: 'hero_pen_offscreen', x: Number((prop.basePos.x - 0.15).toFixed(3)) });
    }
    c.emit(3.15, 'motionCue', { phase: 'smirk_watch' });
  },
  end(c) {
    const prop = c.rig._sharedPenHolderProp;
    if (!prop) return;
    const spillHero = Boolean(c.opts?.spillHeroOffscreen || c.opts?.dropHeroOffscreen || c.opts?.act5Reconnect);
    if (c.t < 1.80 && !c.completed) {
      prop.resetUpright();
    } else {
      prop.commitTippedScattered({ spillHeroOffscreen: spillHero });
    }
  },
};