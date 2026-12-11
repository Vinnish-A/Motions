// `danmaku_read_reply`: Priority #1 gap in `docs/momo-motion-gaps.md` ("读到实际弹幕后的动作").
// Continuous 4-beat flow: writing -> eyes-first sweep to right secondary monitor -> brief aloof smile & reading nod
// -> hands glide to keyboard to tap a quick reply -> seamless gaze-led return to the exact notebook page.
// Cleanly withdraws temporary expressions & typing state if interrupted/cancelled mid-clip!
import * as THREE from 'three';
import { handFlat, handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export default {
  name: 'danmaku_read_reply',
  zh: '读到副屏弹幕连续互动（视线先行扫副屏→停笔微表情点头→键盘回敲打字→无缝回页续写）',
  group: 'study',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  dur: () => 4.2,
  run(c) {
    const { P, t, dur, env, rig } = c;
    const st = c.saved('dm', () => ({
      mon: env.points?.monitor?.clone() || new V3(0.56, 1.23, 0.14),
      kb: env.points?.keyboard?.clone() || new V3(0.03, 1.025, 0.36),
      baseL: P.L.pos.clone(),
      baseR: P.R.pos.clone(),
      phase: '',
    }));

    const cue = (ph) => {
      if (st.phase !== ph) {
        st.phase = ph;
        c.perf.emit('motionCue', { clip: 'danmaku_read_reply', phase: ph });
      }
    };

    const clearTempMorphs = () => {
      rig.setMorph('Momo_MTH_DetachedSmile_L', 0);
      rig.setMorph('Momo_MTH_DetachedSmile_R', 0);
      rig.setMorph('Momo_EYELID_Aloof_L', 0);
      rig.setMorph('Momo_EYELID_Aloof_R', 0);
    };

    if (t < 0.85) {
      // Beat 1: Gaze-lead sweep to secondary monitor while pen finishes stroke & rises into gentle hover
      cue('scan_monitor');
      const u = t / 0.85;
      const e = ease.io(u);
      c.perf.writeActive = u < 0.45;
      c.perf.writePause = u >= 0.45;
      P.gaze.lerp(st.mon, clamp(u * 1.4, 0, 1));
      P.headFollow = 0.52 + 0.26 * e;
      P.lean.y -= 0.055 * e;
      P.lean.x += 0.022 * e;
      if (u >= 0.45) {
        const hu = (u - 0.45) / 0.55;
        P.R.pos.y += 0.018 * ease.io(hu);
        P.R.pos.x += 0.014 * ease.io(hu);
      }
    } else if (t < 1.85) {
      // Beat 2: Reading chat lines on monitor + soft aloof smile & subtle double micro-nod
      cue('micro_expression');
      c.perf.writeActive = false;
      c.perf.writePause = true;
      const u = (t - 0.85) / 1.0;
      const bell = Math.sin(u * Math.PI);
      const scanY = Math.sin(u * Math.PI * 2.0) * 0.024;
      P.gaze.set(st.mon.x, st.mon.y + scanY, st.mon.z);
      P.headFollow = 0.78;
      P.head.x += Math.sin(u * Math.PI * 3.0) * 0.036 * bell;
      P.head.z += 0.045 * bell;
      P.lean.y -= 0.058;
      P.R.pos.set(st.baseR.x + 0.018, st.baseR.y + 0.020 + Math.sin(t * 3.2) * 0.003, st.baseR.z - 0.010);

      rig.setMorph('Momo_MTH_DetachedSmile_L', 0.46 * bell);
      rig.setMorph('Momo_MTH_DetachedSmile_R', 0.54 * bell);
      rig.setMorph('Momo_EYELID_Aloof_L', 0.24 * bell);
      rig.setMorph('Momo_EYELID_Aloof_R', 0.24 * bell);
    } else if (t < 3.35) {
      // Beat 3: Hands arc smoothly to keyboard to tap a concise reply while glancing between keys & monitor
      cue('type_reply');
      c.perf.writeActive = false;
      c.perf.writePause = true;
      const u = (t - 1.85) / 1.5;
      const envW = Math.sin(Math.PI * Math.pow(u, 0.82));
      const tapL = Math.abs(Math.sin(t * 17.5)) * 0.011;
      const tapR = Math.abs(Math.cos(t * 19.2)) * 0.012;
      const driftX = Math.sin(u * Math.PI * 3.0) * 0.020;

      const lookMon = u > 0.48 ? ease.io((u - 0.48) / 0.42) : 0.25;
      P.gaze.lerpVectors(st.kb, st.mon, lookMon);
      P.headFollow = 0.70;
      P.lean.x += 0.036 * envW;
      P.lean.y -= 0.042;

      const kL = new V3(st.kb.x - 0.066 + driftX * 0.5, st.kb.y + 0.022 + tapL, st.kb.z + 0.012);
      const kR = new V3(st.kb.x + 0.054 + driftX * 0.6, st.kb.y + 0.026 + tapR, st.kb.z + 0.016);
      P.L.pos.lerpVectors(st.baseL, kL, clamp(envW * 1.45, 0, 1));
      P.R.pos.lerpVectors(st.baseR, kR, clamp(envW * 1.45, 0, 1));
      P.L.grip = 'relaxed'; P.L.eff = 'palm';

      rig.setMorph('Momo_MTH_DetachedSmile_L', 0.25 * (1 - u));
      rig.setMorph('Momo_MTH_DetachedSmile_R', 0.30 * (1 - u));
      if (Math.sin(t * 18.0) > 0.85) c.perf.emit('key', {});
    } else {
      // Beat 4: Gaze leads back to notebook page while hands glide back into continuous writing
      cue('resume_page');
      clearTempMorphs();
      const u = clamp((t - 3.35) / Math.max(0.2, dur - 3.35), 0, 1);
      const e = ease.io(u);
      c.perf.writePause = u < 0.55;
      c.perf.writeActive = u >= 0.55;
      P.gaze.lerpVectors(st.mon, new V3(0.04, 1.015, 0.42), clamp(u * 1.35, 0, 1));
      P.L.pos.lerp(st.baseL, e);
      P.R.pos.lerp(st.baseR, e);
      P.L.grip = 'flat'; P.L.eff = 'palm';
      P.R.grip = 'pen'; P.R.eff = 'pen';
    }
  },
  end(c) {
    c.perf.writePause = false;
    c.rig.setMorph('Momo_MTH_DetachedSmile_L', 0);
    c.rig.setMorph('Momo_MTH_DetachedSmile_R', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_L', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_R', 0);
  },
};
