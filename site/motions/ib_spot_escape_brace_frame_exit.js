import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

export default {
  name: 'ib_spot_escape_brace_frame_exit',
  zh: '水平瞥视右侧公屏后落肘撑住右边框，越过右肩回眸看玩家一眼再松手两步走出右画框',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 3.0,
  init(c) {
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.P.penHeld = 0;
  },
  run(c) {
    const { P, rig, cfg } = c;
    const top = cfg.desk.top;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
    const standHipY = (top + 0.04) - hipBaseY;

    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;
    P.blink = false;

    c.env?.setChairOffset?.(0, 0, -0.25, 0);
    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));

    const walkW = c.w(1.55, 2.85, ease.io);
    const lookBack = c.env4(0.75, 1.02, 1.32, 1.55, ease.io, ease.io);
    const releaseW = c.w(1.42, 1.78, ease.io);
    const stride = Math.sin(walkW * Math.PI * 2.5);
    legs[0].u.rotation.x = 0.25 * stride * (1 - c.w(2.6, 2.9));
    legs[1].u.rotation.x = -0.25 * stride * (1 - c.w(2.6, 2.9));
    legs[0].l.rotation.x = 0.15 * Math.max(0, -stride);
    legs[1].l.rotation.x = 0.15 * Math.max(0, stride);

    const hipX = 0.28 + 1.05 * walkW;
    const hipZ = -0.15 - 0.05 * walkW;
    P.hip.set(hipX, standHipY + 0.04 + Math.abs(stride) * 0.015 * (1 - c.w(2.6, 2.9)), hipZ);
    P.lean.set(0.14 * (1 - walkW), -0.45 - 0.35 * walkW, 0.05 * (1 - releaseW));

    const cam = c.look('camera');
    const rightOut = new V3(1.6, 1.35, 0.3);
    P.gaze.copy(rightOut).lerp(cam, lookBack);
    P.head.set(0.04 * lookBack, -0.48 * lookBack, -0.04 * lookBack);
    P.headFollow = 0.75 * lookBack;

    const L = P.L;
    L.eff = 'palm'; L.a1 = 'f'; L.a2 = 'p';
    const bracePos = new V3(0.58, 1.28, 0.08);
    const swingL = new V3(hipX + 0.18, 0.96, hipZ + 0.08 * stride);
    L.pos.lerpVectors(bracePos, swingL, releaseW);
    L.d1.set(0.12, 0.92, 0.36).normalize().lerp(new V3(0.15, -0.95, 0.25).normalize(), releaseW).normalize();
    L.d2.set(0.96, -0.15, 0.22).normalize().lerp(new V3(-0.95, -0.20, 0).normalize(), releaseW).normalize();
    L.pole.set(0.42, -0.88, -0.25);
    L.grip = releaseW < 0.5 ? 'flat' : 'relaxed';
    L.hl = 0.03;

    const R = P.R;
    R.eff = 'wrist'; R.a1 = 'f'; R.a2 = 'p';
    R.pos.set(hipX - 0.16, 0.96, hipZ - 0.08 * stride);
    R.d1.set(-0.15, -0.95, -0.25).normalize();
    R.d2.set(0.95, -0.20, 0).normalize();
    R.pole.set(-0.35, -0.85, -0.35);
    R.grip = 'relaxed';
    R.hl = 0.03;

    c.emit(0.15, 'motionCue', { phase: 'escape_spotted' });
    c.emit(0.75, 'ib_bezel_grip', { on: true, side: 'right' });
    c.emit(1.50, 'ib_bezel_grip', { on: false, side: 'right' });
    c.emit(2.60, 'motionCue', { phase: 'frame_exit_complete' });
  },
  end(c) {
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
    c.perf.penInHand = false;
  },
};
