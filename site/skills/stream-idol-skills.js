// Category 4 (M29–M39): Streamer Idol, Traditional Live-Room & Study-Desk Signature Skills (`site/skills/stream-idol-skills.js`)
//   M29 `heart_gestures` (手指比心 + 脸颊比心 / 头顶大比心)
//   M30 `peace_v_sign` (剪刀手 / 耶)
//   M31 `flying_kiss_wink` (飞吻 + 单眼 Wink)
//   M32 `thumbs_ok_666` (点赞 + 666 + OK 三合一精准手势)
//   M33 `applause_clap` (鼓掌拍手：日常轻快拍 vs 异变等距慢拍)
//   M34 `cat_paw_beckon` (招财猫爪 + 兔耳手势)
//   M35 `cheek_prop_head_tilt` (托腮歪头杀)
//   M36 `grateful_bow` (双手合十/交叠致谢鞠躬)
//   M37 `pen_spin_trick` (自习室招牌转笔)
//   M38 `hello_goodbye_wave` (挥手问好 & 「从不说再见」告别抬手僵住拦截)
//   M39 `pat_chest_wipe_brow` (擦额头汗 + 抚胸口顺气)
import * as THREE from 'three';
import {
  anticipationDriveSettle,
  applyPerformanceMood,
  bell,
  bodyLocalToWorld,
  clamp,
  clearPerformanceMood,
  enforceTwoHandSeparation,
  getBodyLandmarks,
  mix,
  quintic,
  setSafeHandTarget,
} from './gesture-rhythm-lib.js';

const V3 = THREE.Vector3;

export function registerStreamIdolSkills(registry) {
  // ===========================================================================
  // M29: `heart_gestures` (手指比心 + 双手脸颊/头顶比心)
  // ===========================================================================
  registry.register({
    id: 'heart_gestures',
    category: 'stream_idol',
    zh: 'M29 比心合集（镜头前单手拇食指比心 → 双手脸颊比心/头顶大比心 → 柔和收手）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.5,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.style = args?.style || 'combo'; // 'finger' | 'cheek' | 'overhead' | 'combo'
      state.variant = args?.variant || 'normal';
      state.formed = false;
    },
    breakdowns: [
      {
        id: 'B1_finger_heart_present',
        label: '中割1：抬手向镜头递出精致拇食指小心心并轻轻捻动',
        nominalDur: 0.96,
        minDur: 0.80,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = clamp(anticipationDriveSettle(Math.min(1, u * 1.8), { ant: 0.08, over: 0.05 }), 0, 1.05);
          state.formed = true;
          const pulse = Math.sin(u * Math.PI * 3) * 0.008;
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(bodyLocalToWorld(world, rig, 0.12, 0.36 + pulse, 0.30), k), {
            d1: [-0.15, 0.92, 0.32], d2: [-0.25, 0, 0.95], preset: 'finger_heart', deskClearance: 0.08, hl: 0.035,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(bodyLocalToWorld(world, rig, -0.14, 0.24, 0.24), k * 0.5), {
            preset: 'relaxed', deskClearance: 0.05, hl: 0.05,
          });
          P.head.z += 0.08 * bell(u);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.30, shy: 0.3 });
        },
      },
      {
        id: 'B2_double_cheek_or_overhead_heart',
        label: '中割2：双手弧线上移贴近脸颊比心（或头顶大比心）定格',
        nominalDur: 1.15,
        minDur: 0.96,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(Math.min(1, u * 2.1));
          const isOverhead = state.style === 'overhead';
          let targetL, targetR;
          if (isOverhead) {
            targetL = rig.headWorld(new V3(0.095, 0.215, 0.05));
            targetR = rig.headWorld(new V3(-0.095, 0.215, 0.05));
          } else {
            targetL = rig.headWorld(new V3(0.118, -0.025, 0.085));
            targetR = rig.headWorld(new V3(-0.118, -0.025, 0.085));
          }
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(targetL, k), {
            d1: isOverhead ? [-0.65, 0.65, 0.2] : [-0.2, 0.92, 0.3],
            d2: [-0.5, isOverhead ? -0.7 : 0, 0.5],
            preset: 'cheek_heart',
            elbowSpread: isOverhead ? 0.88 : 0.65,
            elbowDown: isOverhead ? -0.18 : -0.62,
            allowFaceSurface: !isOverhead,
            deskClearance: 0.10,
            hl: 0.035,
          });
          setSafeHandTarget(world, rig, P, 'R', P.R.pos.clone().lerp(targetR, k), {
            d1: isOverhead ? [0.65, 0.65, 0.2] : [0.2, 0.92, 0.3],
            d2: [0.5, isOverhead ? -0.7 : 0, 0.5],
            preset: 'cheek_heart',
            elbowSpread: isOverhead ? 0.88 : 0.65,
            elbowDown: isOverhead ? -0.18 : -0.62,
            allowFaceSurface: !isOverhead,
            deskClearance: 0.10,
            hl: 0.035,
          });
          enforceTwoHandSeparation(P, 0.055);
          P.head.z += -0.07 * bell(u);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.34, shy: 0.35 });
        },
      },
      {
        id: 'B3_lower_hands',
        label: '中割3：害羞浅笑落手回桌',
        nominalDur: 0.44,
        minDur: 0.36,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(u);
          P.lean.lerp(state.startLean, k);
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, k), { preset: 'relaxed', hl: 0.05 });
          setSafeHandTarget(world, rig, P, 'R', P.R.pos.clone().lerp(state.startR, k), { preset: 'relaxed', hl: 0.05 });
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.20 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.formed,
      commit({ addEffect, emitFact }) {
        addEffect('performed_heart_gesture');
        emitFact('heart_gesture_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M30: `peace_v_sign` (剪刀手 / 耶)
  // ===========================================================================
  registry.register({
    id: 'peace_v_sign',
    category: 'stream_idol',
    zh: 'M30 剪刀手/比耶（左手弹性上扬在脸侧比出清晰V字剪刀手 + 歪头浅笑）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['head', 'gaze', 'arm.L', 'hand.L'],
    cancelPolicy: 'immediate_safe',
    timeout: 4.5,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.variant = args?.variant || 'normal';
      state.peaced = false;
    },
    breakdowns: [
      {
        id: 'B1_pop_v_sign_beside_cheek',
        label: '中割1：脸侧轻快比出剪刀手 V 并歪头定格',
        nominalDur: 1.25,
        minDur: 1.05,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.9), { ant: 0.08, over: 0.07 }), 0, 1.08);
          if (snap > 0.82) state.peaced = true;
          const vTarget = rig.headWorld(new V3(0.145, 0.005, 0.105));
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(vTarget, snap), {
            d1: [0.08, 0.98, 0.12],
            d2: [0, 0, 1],
            preset: 'v_peace',
            elbowSpread: 0.62,
            allowFaceSurface: true,
            deskClearance: 0.08,
            hl: 0.030,
          });
          P.head.z += 0.11 * bell(u, 0.7);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.32, shy: 0.25 });
        },
      },
      {
        id: 'B2_lower_v_sign',
        label: '中割2：放回左手',
        nominalDur: 0.40,
        minDur: 0.32,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, quintic(u)), {
            preset: 'relaxed', hl: 0.05,
          });
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.18 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.peaced,
      commit({ addEffect, emitFact }) {
        addEffect('performed_peace_v_sign');
        emitFact('peace_v_sign_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M31: `flying_kiss_wink` (飞吻 + 单眼 Wink)
  // ===========================================================================
  registry.register({
    id: 'flying_kiss_wink',
    category: 'stream_idol',
    zh: 'M31 飞吻与单眼Wink（指尖轻触唇前 + 右眼精准Wink → 弧线向前吹送飞吻）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['head', 'gaze', 'arm.L', 'hand.L'],
    cancelPolicy: 'immediate_safe',
    timeout: 4.8,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.variant = args?.variant || 'normal';
      state.winked = false;
    },
    breakdowns: [
      {
        id: 'B1_touch_lips_and_wink',
        label: '中割1：左手轻贴唇前、微嘟嘴并单眼Wink',
        nominalDur: 0.68,
        minDur: 0.56,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(u);
          const lipFront = rig.headWorld(new V3(0.025, -0.038, 0.128));
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(lipFront, k), {
            d1: [-0.25, 0.85, 0.45],
            d2: [-0.2, 0.1, -0.95], // Palm toward lips
            preset: 'martial_palm',
            allowFaceSurface: true,
            deskClearance: 0.08,
            hl: 0.035,
          });
          const winkW = bell(Math.min(1, u * 1.25));
          rig.setMorph('Fcl_EYE_Close_R', 0.92 * winkW);
          rig.mouthShapes = { ou: 0.34 * k };
          P.head.z += 0.08 * k;
          if (winkW > 0.65) state.winked = true;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.24, shy: 0.35 });
        },
      },
      {
        id: 'B2_blow_outward_arc',
        label: '中割2：手掌翻转沿优雅外弧向镜头送出飞吻并落回',
        nominalDur: 1.05,
        minDur: 0.88,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const sendK = u < 0.62 ? quintic(u / 0.62) : 1;
          const retK = u >= 0.62 ? quintic((u - 0.62) / 0.38) : 0;
          const lipFront = rig.headWorld(new V3(0.025, -0.038, 0.128));
          const kissOut = bodyLocalToWorld(world, rig, 0.20, 0.37, 0.35);
          const cur = lipFront.lerp(kissOut, sendK).lerp(state.startL, retK);

          setSafeHandTarget(world, rig, P, 'L', cur, {
            d1: [0.25 * sendK, 0.75, 0.6],
            d2: [0, 0.75 * sendK, 0.65], // Palm opens up-forward toward viewer
            preset: retK > 0.3 ? 'relaxed' : 'splay_wide',
            allowFaceSurface: u < 0.2,
            deskClearance: 0.06,
            hl: 0.038,
          });
          rig.setMorph('Fcl_EYE_Close_R', 0.92 * Math.max(0, 1 - u * 2.5));
          rig.mouthShapes = { ou: 0.34 * Math.max(0, 1 - u * 2.2) };
          P.head.z += 0.08 * (1 - retK);
          applyPerformanceMood(ctx, 1 - retK, { variant: state.variant, normalSmile: 0.30, shy: 0.4 });
        },
        onExit({ rig, P }) {
          rig.setMorph('Fcl_EYE_Close_R', 0);
          rig.mouthShapes = null;
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.winked,
      commit({ addEffect, emitFact }) {
        addEffect('performed_flying_kiss');
        emitFact('flying_kiss_completed');
      },
    },
    cleanup({ rig, P }) {
      rig.setMorph('Fcl_EYE_Close_R', 0);
      rig.mouthShapes = null;
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M32: `thumbs_ok_666` (点赞 / 666 / OK手势)
  // ===========================================================================
  registry.register({
    id: 'thumbs_ok_666',
    category: 'stream_idol',
    zh: 'M32 点赞/666/OK手势（竖大拇指点头肯定 → 666摇腕助威 → OK圆环手势确认）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['head', 'gaze', 'arm.L', 'hand.L'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.2,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.mode = args?.mode || 'combo'; // 'thumbs' | '666' | 'ok' | 'combo'
      state.variant = args?.variant || 'normal';
      state.shown = false;
    },
    breakdowns: [
      {
        id: 'B1_gesture_showcase',
        label: '中割1：清晰展示大拇指点赞 / 666摇晃 / OK确认手势',
        nominalDur: 1.65,
        minDur: 1.40,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const envW = u < 0.16 ? quintic(u / 0.16) : u > 0.84 ? quintic((1 - u) / 0.16) : 1;
          if (envW > 0.82) state.shown = true;

          let sub = state.mode;
          if (sub === 'combo') {
            sub = u < 0.36 ? 'thumbs' : u < 0.70 ? '666' : 'ok';
          }
          const preset = sub === 'thumbs' ? 'thumbs_up' : sub === '666' ? 'call_666' : 'ok_sign';
          const shake = sub === '666' ? Math.sin(u * Math.PI * 10) * 0.032 : 0;
          const target = bodyLocalToWorld(world, rig, 0.16 + shake, 0.36 + (sub === 'thumbs' ? 0.015 * Math.sin(u * Math.PI * 4) : 0), 0.30);

          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(target, envW), {
            d1: sub === '666' ? [-0.25 + shake * 8, 0.92, 0.25] : [0, 0.95, 0.2],
            d2: sub === 'ok' ? [0, 0, 1] : [-0.85, 0, 0.45],
            preset: envW < 0.2 ? 'relaxed' : preset,
            deskClearance: 0.08,
            hl: 0.030,
          });
          if (sub === 'thumbs' || sub === 'ok') {
            P.head.x += 0.06 * Math.max(0, Math.sin(u * Math.PI * 4));
          }
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.28 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.shown,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_thumbs_ok_666');
        emitFact('thumbs_ok_666_completed', { mode: state.mode });
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M33: `applause_clap` (鼓掌 / 拍手)
  // ===========================================================================
  registry.register({
    id: 'applause_clap',
    category: 'stream_idol',
    zh: 'M33 鼓掌拍手（双掌胸前真实弹开拍合五次；异变态为无表情等距慢拍）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.2,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.variant = args?.variant || 'normal';
      state.claps = 0;
    },
    breakdowns: [
      {
        id: 'B1_clap_sequence',
        label: '中割1：双掌胸前拍合鼓掌并自然回落',
        nominalDur: 1.85,
        minDur: 1.55,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const envW = u < 0.16 ? quintic(u / 0.16) : u > 0.84 ? quintic((1 - u) / 0.16) : 1;
          const nClaps = state.variant === 'anomaly' ? 3 : 5;
          const activeU = clamp((u - 0.14) / 0.72, 0, 1);
          const clapWave = Math.abs(Math.sin(activeU * Math.PI * nClaps));
          state.claps = Math.max(state.claps, Math.round(activeU * nClaps));

          // Separation bounces cleanly from 0.021m (touching palm pads) to 0.085m (open)!
          const halfGap = 0.021 + 0.064 * clapWave;
          const pL = bodyLocalToWorld(world, rig, halfGap, 0.34, 0.27);
          const pR = bodyLocalToWorld(world, rig, -halfGap, 0.335, 0.27);

          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(pL, envW), {
            d1: [-0.15, 0.88, 0.42], d2: [-0.95, 0, 0.22], preset: envW < 0.2 ? 'relaxed' : 'open_palm', elbowSpread: 0.56, deskClearance: 0.08, hl: 0.022,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(pR, envW), {
            d1: [0.15, 0.88, 0.42], d2: [0.95, 0, 0.22], preset: envW < 0.2 ? 'relaxed' : 'open_palm', elbowSpread: 0.56, deskClearance: 0.08, hl: 0.022,
          });
          if (envW > 0.3) enforceTwoHandSeparation(P, 0.038);
          if (state.variant !== 'anomaly') {
            P.head.z += 0.05 * Math.sin(activeU * Math.PI * 2);
          }
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.30 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.claps >= 3,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_applause_clap');
        emitFact('applause_clap_completed', { claps: state.claps });
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M34: `cat_paw_beckon` (猫耳 / 兔耳 / 招财猫)
  // ===========================================================================
  registry.register({
    id: 'cat_paw_beckon',
    category: 'stream_idol',
    zh: 'M34 猫爪招财与兔耳手势（脸侧软卷猫爪招手两下 → 头侧兔耳双指轻折 → 收手）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.5,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.variant = args?.variant || 'normal';
      state.pawed = false;
    },
    breakdowns: [
      {
        id: 'B1_beckoning_cat_paws',
        label: '中割1：双手在脸颊两侧蜷成招财猫爪上下轻抓两下',
        nominalDur: 1.05,
        minDur: 0.88,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(Math.min(1, u * 2.2));
          if (k > 0.82) state.pawed = true;
          const beckon = Math.sin(u * Math.PI * 4);
          const pawL = rig.headWorld(new V3(0.15, 0.01 + 0.022 * beckon, 0.10));
          const pawR = rig.headWorld(new V3(-0.15, 0.01 - 0.022 * beckon, 0.10));

          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(pawL, k), {
            d1: [0, 0.72 - 0.35 * Math.max(0, beckon), 0.65],
            d2: [0, -0.35, 0.92],
            preset: 'cat_paw',
            elbowSpread: 0.62,
            allowFaceSurface: true,
            deskClearance: 0.09,
            hl: 0.032,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(pawR, k), {
            d1: [0, 0.72 - 0.35 * Math.max(0, -beckon), 0.65],
            d2: [0, -0.35, 0.92],
            preset: 'cat_paw',
            elbowSpread: 0.62,
            allowFaceSurface: true,
            deskClearance: 0.09,
            hl: 0.032,
          });
          P.head.z += 0.09 * Math.sin(u * Math.PI * 2);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.30, shy: 0.35 });
        },
      },
      {
        id: 'B2_bunny_ears_and_lower',
        label: '中割2：上移至鬓角上方竖起兔耳晃动后落回桌面',
        nominalDur: 1.05,
        minDur: 0.88,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const retK = u > 0.68 ? quintic((u - 0.68) / 0.32) : 0;
          const flop = Math.sin(u * Math.PI * 4) * 0.018;
          const earL = rig.headWorld(new V3(0.135, 0.165 + flop, 0.055));
          const earR = rig.headWorld(new V3(-0.135, 0.165 - flop, 0.055));

          setSafeHandTarget(world, rig, P, 'L', earL.lerp(state.startL, retK), {
            d1: [0.1, 0.98, 0.12], d2: [0, 0, 1],
            preset: retK > 0.3 ? 'relaxed' : 'rabbit_ear',
            elbowSpread: 0.78,
            allowFaceSurface: retK < 0.2,
            deskClearance: 0.06,
            hl: 0.038,
          });
          setSafeHandTarget(world, rig, P, 'R', earR.lerp(state.startR, retK), {
            d1: [-0.1, 0.98, 0.12], d2: [0, 0, 1],
            preset: retK > 0.3 ? 'relaxed' : 'rabbit_ear',
            elbowSpread: 0.78,
            allowFaceSurface: retK < 0.2,
            deskClearance: 0.06,
            hl: 0.038,
          });
          applyPerformanceMood(ctx, 1 - retK, { variant: state.variant, normalSmile: 0.28, shy: 0.35 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.pawed,
      commit({ addEffect, emitFact }) {
        addEffect('performed_cat_paw_beckon');
        emitFact('cat_paw_beckon_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M35: `cheek_prop_head_tilt` (托腮 / 歪头杀)
  // ===========================================================================
  registry.register({
    id: 'cheek_prop_head_tilt',
    category: 'stream_idol',
    zh: 'M35 托腮歪头杀（左手轻托左腮 + 柔和歪头凝视镜头；异变态为过度歪头死凝）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'hand.L'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.2,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.maxTilt = 0;
    },
    breakdowns: [
      {
        id: 'B1_prop_cheek_and_tilt',
        label: '中割1：前倾支肘托腮并歪头注视镜头',
        nominalDur: 1.95,
        minDur: 1.65,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const envW = u < 0.22 ? quintic(u / 0.22) : u > 0.80 ? quintic((1 - u) / 0.20) : 1;
          const tiltAngle = (state.variant === 'anomaly' ? 0.30 : 0.145) * envW;
          state.maxTilt = Math.max(state.maxTilt, tiltAngle);

          P.lean.x = state.startLean.x + 0.08 * envW;
          P.lean.z = state.startLean.z + 0.05 * envW;
          P.head.z += tiltAngle;

          const jawSurface = rig.headWorld(new V3(0.106, -0.068, 0.068));
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(jawSurface, envW), {
            d1: [0.15, 0.92, 0.32],
            d2: [-0.88, 0.38, 0.2],
            preset: envW < 0.2 ? 'relaxed' : 'cheek_heart',
            elbowSpread: 0.38,
            allowFaceSurface: true,
            deskClearance: 0.08,
            hl: 0.04,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.26, shy: 0.2 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.maxTilt >= 0.10,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_cheek_prop_tilt');
        emitFact('cheek_prop_tilt_completed', { maxTiltRad: Number(state.maxTilt.toFixed(3)) });
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M36: `grateful_bow` (鞠躬 / 感谢老板 / 拜年作揖)
  // ===========================================================================
  registry.register({
    id: 'grateful_bow',
    category: 'stream_idol',
    zh: 'M36 鞠躬致谢/作揖（双手胸前合拢/相叠 + 诚恳俯身颔首致谢 → 抬头浅笑）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.0,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.maxBow = 0;
    },
    breakdowns: [
      {
        id: 'B1_fold_hands_and_bow',
        label: '中割1：双手合十于胸前并平稳前倾欠身鞠躬',
        nominalDur: 1.75,
        minDur: 1.45,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const handW = u < 0.18 ? quintic(u / 0.18) : u > 0.82 ? quintic((1 - u) / 0.18) : 1;
          const bowW = u > 0.14 && u < 0.86 ? bell((u - 0.14) / 0.72, 0.85) : 0;
          state.maxBow = Math.max(state.maxBow, bowW * 0.22);

          P.lean.x = state.startLean.x + 0.22 * bowW;
          P.head.x += 0.16 * bowW;

          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(bodyLocalToWorld(world, rig, 0.022, 0.31, 0.25), handW), {
            d1: [0, 0.92, 0.35], d2: [-0.95, 0, 0.2], preset: handW < 0.2 ? 'relaxed' : 'martial_palm', elbowSpread: 0.56, deskClearance: 0.08, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(bodyLocalToWorld(world, rig, -0.022, 0.31, 0.25), handW), {
            d1: [0, 0.92, 0.35], d2: [0.95, 0, 0.2], preset: handW < 0.2 ? 'relaxed' : 'martial_palm', elbowSpread: 0.56, deskClearance: 0.08, hl: 0.04,
          });
          if (handW > 0.25) enforceTwoHandSeparation(P, 0.040);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.26 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.maxBow >= 0.14,
      commit({ addEffect, emitFact }) {
        addEffect('performed_grateful_bow');
        emitFact('grateful_bow_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M37: `pen_spin_trick` (转笔 — 自习室招牌技)
  // ===========================================================================
  registry.register({
    id: 'pen_spin_trick',
    category: 'stream_idol',
    zh: 'M37 自习室转笔（抬右手至镜头中心 → 拇食中指波浪拨转笔杆旋花 → 稳稳接回续写；异变态中途硬控悬停）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['head', 'gaze', 'arm.R', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.5,
    onEntry({ rig, P, args, state }) {
      state.startR = P.R.pos.clone();
      state.origPenGripQ = rig.penGrip.q.clone();
      state.variant = args?.variant || 'normal';
      state.spunRad = 0;
    },
    breakdowns: [
      {
        id: 'B1_lift_and_spin_pen',
        label: '中割1：抬右手至书页上方，食中指交替拨动笔杆高速旋花3圈并接稳',
        nominalDur: 1.85,
        minDur: 1.55,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const liftW = u < 0.18 ? quintic(u / 0.18) : u > 0.84 ? quintic((1 - u) / 0.16) : 1;
          // In anomaly mode, freeze pen spin dead in mid-air during u ∈ [0.45, 0.78] while staring!
          let spinProgress;
          if (state.variant === 'anomaly' && u > 0.45 && u < 0.78) {
            spinProgress = (0.45 - 0.18) / 0.66;
          } else if (state.variant === 'anomaly' && u >= 0.78) {
            spinProgress = (0.45 - 0.18) / 0.66 + ((u - 0.78) / 0.22) * 0.4;
          } else {
            spinProgress = clamp((u - 0.18) / 0.64, 0, 1);
          }

          const angle = quintic(spinProgress) * Math.PI * 6.0; // 3 full 360° revolutions!
          state.spunRad = Math.max(state.spunRad, angle);

          const spinCenter = bodyLocalToWorld(world, rig, -0.08, 0.30, 0.30);
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(spinCenter, liftW), {
            d1: [0.12 * Math.sin(angle), 0.78, 0.60],
            d2: [0.25, 0.55, -0.78],
            preset: 'relaxed',
            deskClearance: 0.08,
            hl: 0.032,
          });
          P.R.grip = 'pen';
          P.R.eff = 'wrist';
          P.penHeld = 1;
          // Scissoring finger wave driving the spin
          const fw = Math.sin(angle);
          P.R.fingers = [-0.15 * Math.abs(fw), -0.35 * fw, 0.35 * fw, 0.1, 0.1];

          // Temporarily spin `rig.penGrip.q` around finger pivot axis and restore cleanly on exit!
          const spinQ = new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), angle);
          rig.penGrip.q.copy(state.origPenGripQ).multiply(spinQ);

          applyPerformanceMood(ctx, u, {
            variant: state.variant,
            normalSmile: 0.22,
            focusTarget: state.variant === 'anomaly' ? null : P.R.pos,
          });
        },
        onExit({ rig, P, state }) {
          rig.penGrip.q.copy(state.origPenGripQ);
          P.R.fingers = null;
          P.R.eff = 'pen';
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.spunRad >= Math.PI * 2,
      commit({ addEffect, emitFact }) {
        addEffect('performed_pen_spin');
        emitFact('pen_spin_completed');
      },
    },
    cleanup({ rig, P, state }) {
      if (state.origPenGripQ) rig.penGrip.q.copy(state.origPenGripQ);
      P.R.fingers = null;
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M38: `hello_goodbye_wave` (挥手问好 & 告别禁忌半途僵住拦截)
  // ===========================================================================
  registry.register({
    id: 'hello_goodbye_wave',
    category: 'stream_idol',
    zh: 'M38 挥手致意与告别禁忌（普通问好温柔挥手；告别语境手抬一半骤停放下并静盯屏幕）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['head', 'gaze', 'arm.L', 'hand.L'],
    cancelPolicy: 'immediate_safe',
    timeout: 4.8,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.isGoodbye = args?.context === 'goodbye' || args?.variant === 'anomaly';
      state.executed = false;
    },
    breakdowns: [
      {
        id: 'B1_wave_or_taboo_abort',
        label: '中割1：问好轻柔挥手，或遇「再见/拜拜」禁忌半途凝滞放下紧盯镜头',
        nominalDur: 1.68,
        minDur: 1.40,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          state.executed = true;
          if (state.isGoodbye) {
            // Root Lore §5 ("她从不说再见"): hand lifts halfway (`u < 0.28`), freezes dead (`0.28..0.68`), drops slowly (`0.68..1.0`)!
            let lift;
            if (u < 0.28) lift = 0.55 * quintic(u / 0.28);
            else if (u < 0.68) lift = 0.55;
            else lift = 0.55 * (1 - quintic((u - 0.68) / 0.32));

            const halfTarget = bodyLocalToWorld(world, rig, 0.16, 0.28, 0.24);
            setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(halfTarget, lift / 0.55), {
              d1: [0, 0.9, 0.3], d2: [0, 0, 1], preset: 'open_palm', deskClearance: 0.05, hl: 0.03,
            });
            applyPerformanceMood(ctx, u, { variant: 'anomaly', normalSmile: 0 });
            rig.setMorph('Momo_MTH_DetachedSmile_L', 0);
            rig.setMorph('Momo_MTH_DetachedSmile_R', 0);
          } else {
            const envW = u < 0.20 ? quintic(u / 0.20) : u > 0.80 ? quintic((1 - u) / 0.20) : 1;
            const osc = Math.sin(u * Math.PI * 5.0) * 0.065 * envW;
            const wavePt = bodyLocalToWorld(world, rig, 0.18 + osc, 0.38, 0.25);
            setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(wavePt, envW), {
              d1: [osc * 3.5, 0.96, 0.12], d2: [0, 0, 1], preset: envW < 0.2 ? 'relaxed' : 'open_palm', deskClearance: 0.08, hl: 0.032,
            });
            P.head.z += 0.06 * envW;
            applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.30 });
          }
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.executed,
      commit({ state, addEffect, emitFact }) {
        addEffect(state.isGoodbye ? 'goodbye_wave_aborted_taboo' : 'performed_hello_wave');
        emitFact('wave_interaction_completed', { tabooAborted: state.isGoodbye });
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M39: `pat_chest_wipe_brow` (擦汗 / 拍胸口顺气)
  // ===========================================================================
  registry.register({
    id: 'pat_chest_wipe_brow',
    category: 'stream_idol',
    zh: 'M39 擦汗拍胸顺气（抬左手背轻拭额角虚汗 → 掌心轻抚胸口两下长舒一口气）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'hand.L'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.0,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.patted = false;
    },
    breakdowns: [
      {
        id: 'B1_wipe_brow_sweat',
        label: '中割1：左手抬至左额角横向轻拭擦汗',
        nominalDur: 0.82,
        minDur: 0.68,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const envW = bell(u, 0.75);
          const wipeX = mix(0.02, 0.12, u);
          const browPt = rig.headWorld(new V3(wipeX, 0.068, 0.128));
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(browPt, envW), {
            d1: [-0.85, 0.35, 0.25],
            d2: [0, 0, 1], // Back of hand wipes brow!
            preset: 'open_palm',
            elbowSpread: 0.72,
            allowFaceSurface: true,
            deskClearance: 0.08,
            hl: 0.038,
          });
          P.head.x += 0.05 * envW;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.14 });
        },
      },
      {
        id: 'B2_pat_chest_relief',
        label: '中割2：掌心落于胸前轻拍顺气两下，双肩随呼气自然放松下沉',
        nominalDur: 1.05,
        minDur: 0.88,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          state.patted = true;
          const retK = u > 0.72 ? quintic((u - 0.72) / 0.28) : 0;
          const pat = Math.abs(Math.sin(u * Math.PI * 3)) * 0.018 * (1 - retK);
          const { chestPos } = getBodyLandmarks(world, rig);
          const chestFront = chestPos.clone().add(new V3(0.02, 0.02, 0.128 + pat));

          setSafeHandTarget(world, rig, P, 'L', chestFront.lerp(state.startL, retK), {
            d1: [-0.75, 0.55, 0.2],
            d2: [0, 0, -1], // Palm gently facing chest
            preset: retK > 0.3 ? 'relaxed' : 'open_palm',
            elbowSpread: 0.48,
            allowFaceSurface: true,
            deskClearance: 0.06,
            hl: 0.038,
          });
          const breathRise = u < 0.35 ? bell(u / 0.35) * 0.09 : 0;
          P.shL.x += breathRise;
          P.shR.x += breathRise;
          P.lean.x = state.startLean.x + 0.04 * (1 - retK);
          applyPerformanceMood(ctx, 1 - retK, { variant: state.variant, normalSmile: 0.22 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.patted,
      commit({ addEffect, emitFact }) {
        addEffect('performed_pat_chest_wipe_brow');
        emitFact('pat_chest_wipe_brow_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });
}
