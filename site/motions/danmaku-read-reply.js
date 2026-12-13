// `danmaku_read_reply`: Polished continuous 4-beat flow with biological eye-before-head lead,
// C2 quintic hand glides, tucked feminine elbow poles (18°-36° abduction), and progressive Finger Cascade.
import * as THREE from 'three';
import { handFlat, handPen, handType } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const quintic = (u) => {
  const t = clamp(u, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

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
      kb: env.points?.keyboard?.clone() || new V3(0.03, c.cfg.desk.top + 0.025, 0.36),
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
      rig.setMorph('Fcl_EYE_Joy', 0);
      rig.setMorph('Momo_MTH_DetachedSmile_L', 0);
      rig.setMorph('Momo_MTH_DetachedSmile_R', 0);
      rig.setMorph('Momo_EYELID_Aloof_L', 0);
      rig.setMorph('Momo_EYELID_Aloof_R', 0);
    };

    if (t < 0.85) {
      // Beat 1: Eyes lead head by ~110ms toward secondary monitor while pen finishes stroke into soft hover
      cue('scan_monitor');
      const u = t / 0.85;
      const eyeK = quintic(clamp(u * 1.45, 0, 1));
      const headK = quintic(clamp((u - 0.13) / 0.87, 0, 1));
      c.perf.writeActive = u < 0.42;
      c.perf.writePause = u >= 0.42;
      P.gaze.lerp(st.mon, eyeK);
      P.headFollow = 0.50 + 0.28 * headK;
      P.lean.y -= 0.055 * headK;
      P.lean.x += 0.024 * headK;
      if (u >= 0.42) {
        const hu = quintic((u - 0.42) / 0.58);
        P.R.pos.y += 0.020 * hu;
        P.R.pos.x += 0.014 * hu;
      }
    } else if (t < 1.85) {
      // Beat 2: Reading chat lines + aloof-cute eye crescent & subtle double micro-nod
      cue('micro_expression');
      c.perf.writeActive = false;
      c.perf.writePause = true;
      const u = (t - 0.85) / 1.0;
      const bell = Math.sin(u * Math.PI);
      const scanY = Math.sin(u * Math.PI * 2.0) * 0.022;
      P.gaze.set(st.mon.x, st.mon.y + scanY, st.mon.z);
      P.headFollow = 0.78;
      P.head.x += Math.sin(u * Math.PI * 3.0) * 0.038 * bell;
      P.head.z += 0.048 * bell;
      P.lean.y -= 0.058;
      P.R.pos.set(st.baseR.x + 0.016, st.baseR.y + 0.022 + Math.sin(t * 3.2) * 0.0025, st.baseR.z - 0.010);

      rig.setMorph('Fcl_EYE_Joy', 0.18 * bell);
      rig.setMorph('Momo_MTH_DetachedSmile_L', 0.34 * bell);
      rig.setMorph('Momo_MTH_DetachedSmile_R', 0.38 * bell);
      rig.setMorph('Momo_EYELID_Aloof_L', 0.18 * bell);
      rig.setMorph('Momo_EYELID_Aloof_R', 0.18 * bell);
    } else if (t < 3.35) {
      // Beat 3: Hands arc cleanly to keyboard with tucked feminine elbows
      cue('type_reply');
      c.perf.writeActive = false;
      c.perf.writePause = true;
      const u = (t - 1.85) / 1.5;
      const envW = Math.sin(Math.PI * Math.pow(u, 0.82));
      const tapL = Math.abs(Math.sin(t * 17.5)) * 0.010;
      const tapR = Math.abs(Math.cos(t * 19.2)) * 0.011;
      const driftX = Math.sin(u * Math.PI * 3.0) * 0.018;

      const lookMon = u > 0.48 ? quintic((u - 0.48) / 0.42) : 0.25;
      P.gaze.lerpVectors(st.kb, st.mon, lookMon);
      P.headFollow = 0.70;
      P.lean.x += 0.040 * envW;
      P.lean.y -= 0.038;

      const kL = new V3(st.kb.x + 0.068 + driftX * 0.4, st.kb.y + 0.020 + tapL, st.kb.z + 0.014);
      const kR = new V3(st.kb.x - 0.058 + driftX * 0.5, st.kb.y + 0.024 + tapR, st.kb.z + 0.016);
      const blendK = clamp(envW * 1.45, 0, 1);
      handType(P.L, st.baseL.clone().lerp(kL, blendK), 'L');
      handType(P.R, st.baseR.clone().lerp(kR, blendK), 'R');

      rig.setMorph('Fcl_EYE_Joy', 0.12 * (1 - u));
      rig.setMorph('Momo_MTH_DetachedSmile_L', 0.20 * (1 - u));
      rig.setMorph('Momo_MTH_DetachedSmile_R', 0.24 * (1 - u));
      if (Math.sin(t * 18.0) > 0.85) c.perf.emit('key', {});
    } else {
      // Beat 4: Eyes lead back to notebook page while hands settle smoothly into continuous writing
      cue('resume_page');
      clearTempMorphs();
      const u = clamp((t - 3.35) / Math.max(0.2, dur - 3.35), 0, 1);
      const e = quintic(u);
      c.perf.writePause = u < 0.55;
      c.perf.writeActive = u >= 0.55;
      const nb = c.cfg.notebook;
      P.gaze.lerpVectors(st.mon, new V3(nb.x, nb.top, nb.z), clamp(u * 1.4, 0, 1));
      handFlat(P.L, P.L.pos.clone().lerp(st.baseL, e), 'L');
      P.L.grip = 'rest';
      if (P.penHeld > 0.5) {
        handPen(P.R, P.R.pos.clone().lerp(st.baseR, e));
      } else {
        handFlat(P.R, P.R.pos.clone().lerp(st.baseR, e), 'R');
      }
    }
  },
  end(c) {
    c.perf.writePause = false;
    c.rig.setMorph('Fcl_EYE_Joy', 0);
    c.rig.setMorph('Momo_MTH_DetachedSmile_L', 0);
    c.rig.setMorph('Momo_MTH_DetachedSmile_R', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_L', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_R', 0);
  },
};
