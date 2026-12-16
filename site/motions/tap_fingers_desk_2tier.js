import { Vector3 as V3 } from 'three';
import { tapDesk, seatLegs, restoreLegs } from './tap-rescue.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const quintic = (x) => { const t = clamp(x, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

export const WOOD_TAP_X = 0.194;
export const woodTapZFor = (cfg) => Math.min(0.256, cfg.desk.front - 0.12);

export default {
  name: 'tap_fingers_desk_2tier',
  zh: '停笔放下，左手食指与中指在木桌面上从1.1Hz缓敲逐渐加速至2.8Hz焦躁催促敲击',
  group: 'story', layer: 'body', hands: 'L', pen: 'free',
  interruptible: true, alwaysInterruptible: true,
  dur: (_r, opts) => (typeof opts?.duration === 'number' ? opts.duration : typeof opts?.ms === 'number' ? opts.ms / 1000 : 5.6),
  init(c) {
    c.rig.tapFallenCup = null; c.rig.cocoa.visible = true;
    if (c.rig.tapCocoaSpill) c.rig.tapCocoaSpill.visible = false;
    tapDesk(c.rig, c.cfg); seatLegs(c);
    c.inst.params._tapPhase = 0; c.inst.params._wasDown = false; c.inst.params._tapCount = 0;
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    c.perf.writeActive = false; c.perf.writePause = true;
    const woodTapX = WOOD_TAP_X, woodTapZ = woodTapZFor(cfg);
    const enterW = quintic(clamp(t / 0.36, 0, 1));
    const exitW = 1 - quintic(clamp((t - (dur - 0.32)) / 0.32, 0, 1));
    const envW = Math.min(enterW, exitW);
    const dt = clamp(t - (c.inst.params._lastT ?? t), 0, 0.05) || (1 / 60);
    c.inst.params._lastT = t;
    const prm = c.inst.params;
    if (c.perf.tapTier === 2 && prm._tier2Start == null) prm._tier2Start = t;
    const tier2From = Math.min(prm._tier2Start ?? Infinity, c.opts.tier2At ?? 2.35);
    const tier2Blend = quintic(clamp((t - tier2From) / 0.65, 0, 1));
    const freqHz = mix(1.1, 2.8, tier2Blend);
    const currentTier = tier2Blend >= 0.5 ? 2 : 1;
    if (t >= 0.36 && t <= dur - 0.30) c.inst.params._tapPhase += dt * freqHz;
    const cyc = c.inst.params._tapPhase % 1.0;
    const distFromStrike = Math.abs(cyc - 0.50);
    const inContactZone = t >= 0.38 && t <= dur - 0.32 && distFromStrike <= 0.085;
    const liftHeight = inContactZone ? -0.0014 : -0.0014 + 0.0235 * Math.pow(Math.sin(Math.PI * clamp((distFromStrike - 0.085) / 0.415, 0, 1)), 0.85);
    const tapTarget = new V3(woodTapX, deskTop + liftHeight, woodTapZ);
    const fromL = c.saved('fromL', () => rig.effectorWorld('L', 'tip'));
    const restL = c.nbPt(0.105, -0.085, 0.02);
    if (t < 0.36) P.L.pos.lerpVectors(fromL, new V3(woodTapX, deskTop + 0.020, woodTapZ), enterW);
    else if (t <= dur - 0.32) P.L.pos.copy(tapTarget);
    else P.L.pos.lerpVectors(new V3(woodTapX, deskTop + 0.020, woodTapZ), restL, 1 - exitW);
    P.L.eff = envW > 0.25 ? 'tip' : 'palm';
    P.L.a1 = 'f'; P.L.d1.set(-0.16, -0.24, 0.96).normalize();
    P.L.a2 = 'p'; P.L.d2.set(-0.10, -0.96, -0.24).normalize();
    P.L.pole.set(0.44, -0.72, -0.53); P.L.grip = 'flat';
    P.L.fingers = envW > 0.25 ? [0.45, 0.04, 0.05, 0.95, 1.05] : null;
    P.L.hl = (t >= 0.36 && t <= dur - 0.32) ? 0.008 : 0.045;
    if (inContactZone && !c.inst.params._wasDown) {
      const tipW = rig.effectorWorld('L', 'tip', new V3());
      const errMm = Number(((tipW.y - deskTop) * 1000).toFixed(2));
      c.inst.params._wasDown = true; c.inst.params._tapCount++;
      c.perf.emit('tap_knock_hit', { tier: currentTier, count: c.inst.params._tapCount, hz: Number(freqHz.toFixed(2)) });
      c.perf.emit('motionCue', { phase: 'finger_desk_tap', tier: currentTier, freqHz: Number(freqHz.toFixed(2)), tapIndex: c.inst.params._tapCount, contactY: Number(tipW.y.toFixed(4)), deskTop: Number(deskTop.toFixed(4)), contactErrMm: errMm });
    } else if (!inContactZone && distFromStrike > 0.14) c.inst.params._wasDown = false;
    P.gaze.copy(c.look('camera')); P.headFollow = 0.72; P.blink = false; P.fixate = 'lock'; P.lid = 0.105; P.expr.happy = 0; P.expr.relaxed = 0;
    if (tier2Blend > 0.3) {
      rig.setMorph('Momo_EYELID_Aloof_L', 0.28 * tier2Blend); rig.setMorph('Momo_EYELID_Aloof_R', 0.28 * tier2Blend);
      rig.setMorph('Momo_LOWERLID_Tight_L', 0.22 * tier2Blend); rig.setMorph('Momo_LOWERLID_Tight_R', 0.22 * tier2Blend);
    }
  },
  end(c) { c.P.L.fingers = null; c.P.L.hl = 0.04; restoreLegs(c); c.perf.tapTier = 1; c.perf.emit('tap_knock_stop', {}); },
};
