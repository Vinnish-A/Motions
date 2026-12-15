// `horror_wraith_stalk`: 中式白衣女鬼四拍非线性动作模组（《咒怨》舞踏非对称拖行 × 《昆池岩》抽帧碎念 × 借黑瞬移扑抓）
// 彻底摒弃对称正弦波匀速“僵尸体操跑”，确立筒子楼与小游戏共用的四拍非线性恐怖运动基线：
//   1. `dead_stillness` (0.0–2.4s): 死寂伫立。低头垂发，左肩微塌，双臂如死物铅直下垂，仅黑瞳隔着湿发缝隙缓慢锁定镜头。
//   2. `butoh_limp_drag` (2.4–5.4s): 舞踏非对称拖行（11 Hz 抽帧采样）。迈左步→停顿→拖右赤足，高低肩失衡，双臂滞后悬垂摆动。
//   3. `gonjiam_whisper_spasm` (5.4–7.4s): 骤停死寂 + 19 Hz 高频神经微颤与《昆池岩》碎念歪嘴抽动（`wraithWhisper`）。
//   4. `blackout_blink_lunge` (7.4–9.4s): 声控灯断电式短黑场（0.48s）→ 借黑欺近贴镜低重心非对称扑抓（`wraithRattle`）。
import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

export default {
  name: 'horror_wraith_stalk',
  zh: '中式白衣女鬼四拍非线性猎杀（死寂垂发伫立→11Hz舞踏非对称拖行→昆池岩高频碎念微颤→借黑瞬移扑抓）',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'none',
  dur: () => 9.4,
  run(c) {
    const { P, t, env } = c;
    const st = c.saved('wraithStalkState', () => ({
      origView: env.getView ? env.getView() : 'front',
      phase: '',
    }));

    const enterPhase = (name, fn) => {
      if (st.phase !== name) {
        st.phase = name;
        fn?.();
        c.perf.emit('motionCue', { clip: 'horror_wraith_stalk', phase: name });
      }
    };

    const setCustomExpr = (whisperW, rattleW) => {
      const em = c.perf?.rig?.vrm?.expressionManager;
      if (!em) return;
      try {
        em.setValue('wraithWhisper', whisperW);
        em.setValue('wraithRattle', rattleW);
      } catch (e) {
        /* fallback on non-wraith models */
      }
    };

    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.blink = false;
    P.fixate='lock';
    P.eyesWide=true;
    P.penHeld=0;
    const advance=c.w(2.45,3.16,ease.out)*0.12+c.w(3.86,4.54,ease.out)*0.15+c.w(7.63,7.88,ease.io)*0.24;
    P.hip.z+=advance*(1-c.w(8.86,9.4,ease.io));
    const release=c.w(8.85,9.38,ease.io);
    if(release>0){
      P.head.z -= .08*(1-release);
      setCustomExpr(.15*(1-release),.75*(1-release));
      P.R.pos.lerp(new V3(-.23,1.04,.28),1-release);
      if(release>.93)env.resetHorror?.();
      return;
    }

    // Dead-weight hanging hands target (below desk/hips, never raised symmetrically like a cartoon zombie)
    const hangHands = (asymSway = 0, limpDrop = 0) => {
      P.L.weight = 0.85;
      P.R.weight = 0.85;
      P.L.pos.set(0.23 + asymSway * 0.025, 0.86 - limpDrop, 0.24 + asymSway * 0.03);
      P.R.pos.set(-0.24 - asymSway * 0.018, 0.83 - limpDrop * 1.15, 0.22 - asymSway * 0.025);
    };

    if (t < 2.4) {
      // Beat 1: Dead Stillness — motionless bowed silhouette, hair curtaining face, slow cold gaze lock
      enterPhase('dead_stillness', () => {
        env.setBlackout?.(false);
        env.setHorrorMode?.('gonjiam_possessed', { intensity: 0.78, lockCamera: false });
      });
      setCustomExpr(0.18, 0.0);
      const u = t / 2.4;
      P.gaze.copy(env.camPos());
      P.headFollow = 0.25 + 0.35 * ease.io(u);
      P.head.x -= 0.16 * (1 - 0.3 * u); // Bowed head peering up from beneath wet bangs
      P.head.z -= 0.065;                // Slight eerie 4° cervical list
      P.shL.y -= 0.022;                 // Uneven dropped left shoulder
      P.shR.y += 0.008;
      P.still = 0.92;
      hangHands(0, 0.02);
    } else if (t < 5.4) {
      // Beat 2: Asymmetric Butoh Limp / Drag — quantized at 11 Hz stop-motion steps!
      enterPhase('butoh_limp_drag', () => {
        env.setHorrorMode?.('gonjiam_possessed', { intensity: 0.88, lockCamera: false });
      });
      const qt = Math.floor(t * 11.0) / 11.0; // 11 fps pose quantization!
      const u = (qt - 2.4) / 3.0;
      // Non-linear step-and-drag cycle: quick lurch (0..0.32), dead pause (0.32..0.55), slow foot drag (0.55..1.0)
      const cyc = (u * 2.2) % 1.0;
      const lurch = cyc < 0.32 ? Math.sin((cyc / 0.32) * Math.PI) : (cyc < 0.55 ? 0.0 : -0.35 * Math.sin(((cyc - 0.55) / 0.45) * Math.PI));

      setCustomExpr(0.35 + 0.15 * Math.max(0, lurch), 0.0);
      P.gaze.copy(env.camPos());
      P.headFollow = 0.65;
      P.lean.x += 0.035 * u + 0.032 * Math.max(0, lurch);
      P.lean.z += -0.09 + 0.21 * lurch; // Broken-axis lateral limp
      P.head.x -= 0.11 - 0.04 * lurch;
      P.head.z += -0.09 - 0.05 * lurch;   // Counter-tilted neck
      P.shL.y -= 0.032 + 0.015 * Math.max(0, lurch);
      P.shR.x += 0.024 * Math.max(0, -lurch);
      P.still = 0.75;
      hangHands(lurch, 0.03);
    } else if (t < 7.4) {
      // Beat 3: Sudden Freeze + 19 Hz Gonjiam High-Frequency Micro-Tremor & Rapid Whisper Twitch
      enterPhase('gonjiam_whisper_spasm', () => {
        env.setHorrorMode?.('gonjiam_possessed', { intensity: 1.0, grin: true, lockCamera: false });
      });
      const u = (t - 5.4) / 2.0;
      const burst = (Math.sin(t * 7.3) > 0.15) ? 1.0 : 0.25;
      const tremor19 = Math.sin(t * 119.3) * 0.016 * burst;
      const jawTwitch = 0.55 + 0.45 * Math.sin(t * 94.0) * burst;

      setCustomExpr(jawTwitch, 0.08 * burst);
      P.gaze.copy(env.camPos());
      P.headFollow = 0.88;
      P.lean.x += 0.055 + 0.02 * ease.io(u);
      P.head.z += (u > 0.42 ? 0.19 : -0.08) + tremor19; // Hard cervical snap at u=0.42!
      P.head.y += tremor19 * 0.65;
      P.shL.y -= 0.028;
      P.shR.x += tremor19 * 0.5;
      P.still = 0.86;
      hangHands(tremor19 * 2.0, 0.02);
    } else if (t < 7.88) {
      // Beat 4a: Corridor Voice-Light Extinction (0.48s Pitch-Black Blink)
      enterPhase('blackout_occlusion', () => {
        c.rig._ibBlackoutCut=1;
        env.setBlackout?.(true);
      });
      setCustomExpr(0.2, 0.6);
      P.still = 0.9;
    } else {
      // Beat 4b: Close-Range Low-Center Asymmetric Lunge out of the Dark (`wraithRattle`)
      enterPhase('blackout_blink_lunge', () => {
        c.rig._ibBlackoutCut=0;
        env.setHorrorMode?.('juon_kayako', { intensity: 1.02, blackout: false });
        env.setBlackout?.(false);
      });
      const qt = Math.floor(t * 14.0) / 14.0;
      const u = Math.min(1, (qt - 7.88) / 1.52);
      const surge = ease.io(Math.min(1, u * 2.1));
      const spasm = Math.sin(t * 68.0) * 0.011;

      setCustomExpr(0.25, 0.92 * surge);
      P.gaze.copy(env.camPos());
      P.headFollow = 0.95;
      P.lean.x += 0.11 + 0.065 * surge;
      P.lean.z += 0.042 * surge + spasm;
      P.head.z += -0.21 * surge + spasm;
      P.shR.x += 0.065 * surge;
      P.shL.y -= 0.035;
      // Asymmetric single-hand close-range clutch (right ink-stained hand lunges, left trails low)
      P.R.weight = 0.95;
      P.R.grip='cup';
      P.R.d2.set(.16,-1,0); P.R.d1.set(.12,-.12,1);
      P.R.pos.set(-0.12, 1.32 + 0.06 * surge + spasm, 0.62 + 0.14 * surge);
      P.L.weight = 0.85;
      P.L.pos.set(0.24, 0.98, 0.38);
      P.still = 0.55;
    }
  },
  end(c) {
    const st = c.saved?.('wraithStalkState', () => null);
    c.perf.writePause = false;
    try {
      const em = c.perf?.rig?.vrm?.expressionManager;
      em?.setValue('wraithWhisper', 0);
      em?.setValue('wraithRattle', 0);
    } catch (e) {
      /* ignore */
    }
    c.rig._ibBlackoutCut=0;
    c.env.resetHorror?.();
    c.env.setBlackout?.(false);
    if (st?.origView && c.env.getView?.() !== st.origView) {
      c.env.setView?.(st.origView);
    }
  },
};
