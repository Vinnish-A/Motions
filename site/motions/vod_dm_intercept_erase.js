import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export default {
  name: 'vod_dm_intercept_erase',
  zh: '回放私聊死人满4.5秒瞬间停笔猛偏头死盯镜头，左手柔屈手肘在近侧桌沿干脆横抹擦除消息',
  group: 'director',
  layer: 'body',
  hands: 'L',
  pen: 'any',
  interruptible: false,
  dur: () => 2.9,
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const top = cfg.desk.top;
    const edgeZ = Math.min(0.285, cfg.desk.front - 0.10);
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const lockW = c.env4(0.0, 0.22, dur - 0.42, dur, ease.out, ease.io);
    P.blink = false;
    P.fixate = 'lock';
    P.expr.happy = 0;
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.72 + 0.20 * lockW;
    P.head.z += 0.16 * lockW;
    P.lean.x += 0.15 * lockW;
    P.hl.head = t < 0.32 ? 0.032 : 0.12;
    rig.setMorph('Momo_EYELID_Aloof_L', 0.30 * lockW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.30 * lockW);
    rig.setMorph('Fcl_EYE_HighlightHide', 0.68 * lockW);

    const fromL = c.saved('fromL', () => rig.wristFor('L', P.L));
    const restL = c.nbPt(0.115, -0.085, 0.022);
    // Keep swipe comfortably within soft-bent elbow zone (z = 0.285, x: -0.04 -> +0.20 -> 24cm clean horizontal wipe!)
    const swipeA = new V3(-0.04, top + 0.028, edgeZ);
    const swipeB = new V3(0.20, top + 0.028, edgeZ);

    if (t < 0.76) {
      const u = ease.io(clamp((t - 0.18) / 0.58, 0, 1));
      P.L.pos.lerpVectors(fromL, swipeA, u);
      P.L.pos.y += 0.028 * Math.sin(Math.PI * u);
    } else if (t < 1.28) {
      const u = ease.inOut ? ease.io((t - 0.76) / 0.52) : ease.io((t - 0.76) / 0.52);
      P.L.pos.lerpVectors(swipeA, swipeB, u);
    } else if (t < 2.05) {
      P.L.pos.copy(swipeB);
    } else {
      const u = ease.io(clamp((t - 2.05) / (dur - 2.05), 0, 1));
      P.L.pos.lerpVectors(swipeB, restL, u);
      P.L.pos.y += 0.022 * Math.sin(Math.PI * u);
    }

    const handW = c.env4(0.18, 0.65, 2.08, dur, ease.io, ease.io);
    P.L.eff = 'palm';
    P.L.a1 = 'f'; P.L.d1.set(-0.20, -0.10, 0.97).normalize();
    P.L.a2 = 'p'; P.L.d2.set(0, -0.98, -0.18).normalize();
    P.L.pole.set(0.48, -0.74, -0.52);
    P.L.grip = handW > 0.3 ? 'flat' : 'rest';
    P.L.hl = (t >= 0.76 && t < 1.32) ? 0.022 : 0.045;

    c.emit(0.78, 'motionCue', { phase: 'vod_dm_erase_swipe' });
    c.emit(0.80, 'foley', { sfx: 'cloth_linen_rustle' });
  },
  end(c) {
    c.rig.setMorph('Momo_EYELID_Aloof_L', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_R', 0);
    c.rig.setMorph('Fcl_EYE_HighlightHide', 0);
  },
};
