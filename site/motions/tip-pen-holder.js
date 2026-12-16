import * as THREE from 'three';
import {
  HOLDER_H,
  HOLDER_R,
  TIP_DIR,
  computeHolderTransform,
  ensurePenHolderProp,
} from '../fixtures/pen-holder-prop.js';
import { handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;

function holderKinematics(t, restTilt) {
  let tilt = 0, slide = 0;
  if (t >= 0.95 && t < 2.02) {
    tilt = 0.42 * ease.io((t - 0.95) / 1.07);
  } else if (t >= 2.02) {
    const u = clamp((t - 2.02) / 0.42, 0, 1);
    tilt = mix(0.42, restTilt, ease.in2(u));
    if (t > 2.44) {
      const bt = t - 2.44;
      const bounce = Math.abs(Math.sin(bt * 15)) * Math.exp(-bt * 7.5) * 0.048;
      tilt = restTilt - bounce;
      slide = 0.012 * ease.out(clamp(bt / 0.45, 0, 1));
    }
  }
  return { tilt, slide };
}

export default {
  name: 'tease_tip_pen_holder',
  zh: '抬头死盯玩家，慢伸一根食指抵住笔筒推过平衡点任旧笔滚出画面，收回左手自然落桌盯人',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 4.4,
  init(c) {
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    if (prop.state !== 'upright') prop.resetUpright();
  },
  run(c) {
    const { P, t, dur, cfg } = c;
    const L = P.L, R = P.R;
    const top = cfg.desk.top;
    const spillHero = c.opts?.spillHeroOffscreen !== false;

    c.perf.writeActive = false;
    c.perf.writePause = true;

    // Right hand pauses writing, sets pen down gently on notebook at 0.0..0.65s, then rests relaxed
    const putW = c.w(0.0, 0.65, ease.io);
    P.penHeld = 1 - putW;
    const penPage = c.nbPt(-0.08, -0.06, 0.012);
    const restR = c.nbPt(-0.115, -0.095, 0.018);
    if (putW < 0.6) {
      handPen(R, penPage);
    } else {
      R.pos.lerpVectors(penPage, restR, (putW - 0.6) / 0.4);
      R.eff = 'palm'; R.a1 = 'f'; R.a2 = 'p';
      R.d1.set(0.22, -0.06, 0.97).normalize();
      R.d2.set(0, -1, 0);
      R.pole.set(-0.46, -0.72, -0.52);
      R.grip = 'relaxed';
    }
    R.hl = 0.04;

    const prop = ensurePenHolderProp(c.rig, cfg);
    const restTilt = prop.restTiltAngle();
    const { tilt, slide } = holderKinematics(t, restTilt);
    prop.updateSpillAnimation({
      tiltRad: tilt,
      slideDist: slide,
      elapsedAfterSpill: t - 2.12,
      spillHeroOffscreen: spillHero,
    });

    // Single left index fingertip pushes upper outer wall of cup past tipping point
    const hPos = prop.holder.position, hQuat = prop.holder.quaternion;
    const rimContact = new V3(-TIP_DIR.x * (HOLDER_R + 0.006), HOLDER_H - 0.014, -TIP_DIR.z * (HOLDER_R + 0.006))
      .applyQuaternion(hQuat).add(hPos);
    const pushEnd = c.saved('pushEnd', () => {
      const p = new V3(), q = new Q();
      const kEnd = holderKinematics(2.02, restTilt);
      computeHolderTransform(cfg, prop.basePos, kEnd.tilt, kEnd.slide, p, q, TIP_DIR);
      return new V3(-TIP_DIR.x * (HOLDER_R + 0.006), HOLDER_H - 0.014, -TIP_DIR.z * (HOLDER_R + 0.006))
        .applyQuaternion(q).add(p);
    });

    const fromL = c.saved('fromL', () => L.pos.clone());
    const restL = c.nbPt(0.125, -0.095, 0.018);
    const hoverPre = new V3(prop.basePos.x - 0.055, top + HOLDER_H * 0.86, prop.basePos.z - 0.045);

    L.a1 = 'f'; L.a2 = 'p';
    L.pole.set(0.46, -0.72, -0.52);
    if (t < 0.95) {
      const k1 = c.w(0.18, 0.62, ease.io);
      const k2 = c.w(0.58, 0.95, ease.io);
      L.pos.copy(fromL).lerp(hoverPre, k1).lerp(rimContact, k2);
      L.pos.y += 0.024 * Math.sin(Math.PI * k1);
      L.eff = k1 > 0.45 ? 'tip' : 'wrist';
      L.d1.set(-0.22, -0.06, 0.97).lerp(new V3(0.42, -0.14, 0.89), k1).normalize();
      L.d2.set(0, -1, 0).lerp(new V3(-0.22, -0.95, -0.18), k1).normalize();
      L.grip = k1 > 0.35 ? 'point' : 'relaxed';
      L.fingers = null;
      L.hl = 0.036;
    } else if (t < 2.06) {
      L.pos.copy(rimContact);
      L.eff = 'tip';
      L.d1.set(0.48, -0.18, 0.86).normalize();
      L.d2.set(-0.22, -0.95, -0.18).normalize();
      L.grip = 'point';
      L.fingers = null;
      L.hl = 0.024;
    } else {
      // Softly relax index finger into natural resting hand (never splaying stiffly!) and withdraw onto desk
      const backW = c.w(2.18, 3.35, ease.io);
      const curlRelax = c.w(2.06, 2.52, ease.io);
      L.pos.lerpVectors(pushEnd, restL, backW);
      L.pos.y += 0.032 * Math.sin(Math.PI * backW);
      L.eff = backW > 0.35 ? 'palm' : 'tip';
      L.d1.set(0.48, -0.18, 0.86).lerp(new V3(-0.22, -0.06, 0.97), backW).normalize();
      L.d2.set(-0.22, -0.95, -0.18).lerp(new V3(0, -1, 0), backW).normalize();
      L.grip = curlRelax > 0.4 ? 'relaxed' : 'point';
      L.fingers = null;
      L.hl = 0.042;
    }

    const headUp = c.w(0.05, 0.62, ease.io);
    const reachLean = c.env4(0.22, 0.92, 2.15, 3.25, ease.io, ease.io);
    P.hip.set(0, 0, 0.022 * headUp);
    P.lean.set(0.15 + 0.09 * reachLean, 0.12 * reachLean, -0.04 * reachLean);
    P.shL.y = 0.10 * reachLean;

    const cam = c.look('camera');
    const spillSpot = new V3(0.08, top + 0.02, 0.44);
    const trackPens = c.env4(2.22, 2.48, 2.86, 3.22, ease.io, ease.io);
    P.gaze.copy(c.nbPt(0, -0.04, 0)).lerp(cam, headUp).lerp(spillSpot, trackPens * 0.78);
    P.headFollow = mix(0.70, 0.84 - 0.14 * trackPens, headUp);
    P.head.z = 0.09 * headUp * (1 - 0.4 * trackPens);
    P.blink = false;
    c.rig.setMorph('Momo_MTH_DetachedSmile_L', 0.22 * headUp);
    c.rig.setMorph('Momo_MTH_DetachedSmile_R', 0.16 * headUp);
    c.rig.setMorph('Momo_EYELID_Aloof_L', 0.22 * headUp);
    c.rig.setMorph('Momo_EYELID_Aloof_R', 0.22 * headUp);

    c.emit(0.20, 'motionCue', { phase: 'tease_reach' });
    c.emit(0.96, 'motionCue', { phase: 'tease_index_touch' });
    c.emit(2.02, 'motionCue', { phase: 'knock_over' });
    c.emit(2.44, 'motionCue', { phase: 'holder_hit' });
    c.emit(2.48, 'motionCue', { phase: 'pens_roll' });
    c.emit(2.44, 'foley', { sfx: 'pen_holder_tip' });
    c.emit(2.48, 'foley', { sfx: 'pen_roll_desk' });
    if (spillHero) {
      c.emit(3.10, 'motionCue', { phase: 'hero_pen_offscreen', x: Number((prop.basePos.x - 0.15).toFixed(3)) });
      c.emit(3.10, 'hero_pen_offscreen', { x: Number((prop.basePos.x - 0.15).toFixed(3)) });
    }
    void dur;
  },
  end(c) {
    if (c.perf) c.perf.penInHand = false;
    for (const m of ['Momo_MTH_DetachedSmile_L', 'Momo_MTH_DetachedSmile_R', 'Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R']) {
      c.rig.setMorph(m, 0);
    }
    const prop = c.rig._sharedPenHolderProp;
    if (!prop) return;
    const spillHero = c.opts?.spillHeroOffscreen !== false;
    if (c.t < 1.95 && !c.completed) prop.resetUpright();
    else prop.commitTippedScattered({ spillHeroOffscreen: spillHero });
  },
};
