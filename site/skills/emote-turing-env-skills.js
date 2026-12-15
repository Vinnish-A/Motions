// Categories 5, 6, 7 & 8 (M40–M64): Emote/Playful, Turing Live-Verification, Study-Room Environment,
// and Impossible/Boundary Request Fallback Segmented Skills (`site/skills/emote-turing-env-skills.js`).
import * as THREE from 'three';
import { ensurePenHolderProp, HOLDER_POS } from '../fixtures/pen-holder-prop.js';
import { drivePenHolderTidyOrPickup } from '../motions/pen-holder-suite.js';
import {
  applyPerformanceMood,
  applyStandingGroove,
  bell,
  bodyLocalToWorld,
  clamp,
  clearPerformanceMood,
  enforceTwoHandSeparation,
  mix,
  quintic,
  setSafeHandTarget,
} from './gesture-rhythm-lib.js';

const V3 = THREE.Vector3;

function resetStandingNeutral(world, legIk, P, rig, baseRoot, baseYaw, standY) {
  legIk.rootPos.copy(baseRoot);
  legIk.rootYaw = baseYaw;
  legIk.pelvisHeight = standY;
  for (const [sd, lx] of [['L', 0.085], ['R', -0.085]]) {
    const pt = legIk.localToWorld(lx, 0, 0, new V3());
    legIk.feet[sd].pitch = 0;
    legIk.feet[sd].roll = 0;
    legIk.feet[sd].toePitch = 0;
    legIk.feet[sd].yaw = baseYaw;
    legIk.lockFoot(sd, pt);
  }
  world.actor.torsoLean.set(0.03, 0, 0);
  clearPerformanceMood(rig, P);
}

export function registerEmoteTuringEnvSkills(registry) {
  // ===========================================================================
  // CATEGORY 5: EMOTE / PLAYFUL / REACTION MEMES (M40–M47)
  // ===========================================================================

  // M40: `shrug_spread_hands` (摊手耸肩)
  registry.register({
    id: 'shrug_spread_hands',
    category: 'emote_playful',
    zh: 'M40 摊手耸肩（双锁骨上提耸肩 + 双掌朝上向外摊开 + 无奈歪头浅笑）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 4.5,
    onEntry({ world, P, args, state }) {
      if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowShrug: true };
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.variant = args?.variant || 'normal';
      state.maxShrug = 0;
    },
    breakdowns: [
      {
        id: 'B1_shrug_and_spread',
        label: '中割1：耸肩摊开双掌定格后自然放松',
        nominalDur: 1.55,
        minDur: 1.30,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          rig._allowWideSeatedArm = true;
          const w = u < 0.24 ? quintic(u / 0.24) : u > 0.74 ? quintic((1 - u) / 0.26) : 1;
          state.maxShrug = Math.max(state.maxShrug, 0.15 * w);
          P.shL.x += 0.15 * w;
          P.shR.x += 0.15 * w;
          P.head.z += 0.11 * w;

          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(bodyLocalToWorld(world, rig, 0.26, 0.30, 0.25), w), {
            d1: [0.65, 0.30, 0.68], d2: [0, 0.95, 0.25], preset: w > 0.2 ? 'splay_wide' : 'relaxed', elbowSpread: 0.42, deskClearance: 0.08, hl: 0.038,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(bodyLocalToWorld(world, rig, -0.26, 0.30, 0.25), w), {
            d1: [-0.65, 0.30, 0.68], d2: [0, 0.95, 0.25], preset: w > 0.2 ? 'splay_wide' : 'relaxed', elbowSpread: 0.42, deskClearance: 0.08, hl: 0.038,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.22 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.maxShrug >= 0.10,
      commit({ addEffect, emitFact }) {
        addEffect('performed_shrug_spread');
        emitFact('shrug_spread_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // M41: `cross_arms_akimbo` (抱臂 / 叉腰)
  registry.register({
    id: 'cross_arms_akimbo',
    category: 'emote_playful',
    zh: 'M41 抱臂傲娇姿态（双前臂胸前分层交叉零穿模 + 微扬下巴侧瞥）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.0,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.crossed = false;
    },
    breakdowns: [
      {
        id: 'B1_layered_arm_cross',
        label: '中割1：胸前前后错层抱臂并微抬下巴轻哼定格',
        nominalDur: 1.75,
        minDur: 1.45,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const w = u < 0.22 ? quintic(u / 0.22) : u > 0.78 ? quintic((1 - u) / 0.22) : 1;
          if (w > 0.85) state.crossed = true;

          // Layered Y & Z separation (`L` at dy=0.26, z=0.225; `R` at dy=0.215, z=0.180) prevents forearm-on-forearm & chest clipping!
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(bodyLocalToWorld(world, rig, -0.075, 0.265, 0.225), w), {
            d1: [-0.92, 0.12, -0.32], d2: [0, -0.2, -0.95], preset: w > 0.2 ? 'open_palm' : 'relaxed', elbowSpread: 0.56, deskClearance: 0.08, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(bodyLocalToWorld(world, rig, 0.075, 0.220, 0.185), w), {
            d1: [0.92, 0.12, -0.32], d2: [0, -0.2, -0.95], preset: w > 0.2 ? 'open_palm' : 'relaxed', elbowSpread: 0.52, deskClearance: 0.07, hl: 0.04,
          });
          enforceTwoHandSeparation(P, 0.048);
          P.lean.x = state.startLean.x - 0.05 * w;
          P.head.x -= 0.06 * w;
          P.head.y += 0.08 * w;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.14 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.crossed,
      commit({ addEffect, emitFact }) {
        addEffect('performed_cross_arms');
        emitFact('cross_arms_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // M42: `shy_cover_face_peek` (捂脸害羞 / 指缝偷看)
  registry.register({
    id: 'shy_cover_face_peek',
    category: 'emote_playful',
    zh: 'M42 捂脸害羞指缝偷看（双掌贴面部安全壳掩面低头 → 右手微移张开指缝偷瞄镜头）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.2,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.variant = args?.variant || 'normal';
      state.peeked = false;
    },
    breakdowns: [
      {
        id: 'B1_cover_and_peek',
        label: '中割1：双手捂脸害羞低头 → 分开指缝悄悄抬眼看你 → 放手',
        nominalDur: 1.90,
        minDur: 1.60,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const upW = u < 0.20 ? quintic(u / 0.20) : u > 0.82 ? quintic((1 - u) / 0.18) : 1;
          const peekW = u > 0.38 && u < 0.80 ? bell((u - 0.38) / 0.42, 0.7) : 0;
          if (peekW > 0.5) state.peeked = true;

          P.head.x += 0.11 * upW * (1 - 0.55 * peekW);
          const maskL = rig.headWorld(new V3(0.052 + 0.028 * peekW, -0.012, 0.128));
          const maskR = rig.headWorld(new V3(-0.052 - 0.042 * peekW, -0.012 - 0.025 * peekW, 0.128));

          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(maskL, upW), {
            d1: [-0.15, 0.95, 0.2], d2: [0, 0, -1],
            preset: upW < 0.2 ? 'relaxed' : (peekW > 0.3 ? 'splay_wide' : 'open_palm'),
            elbowSpread: 0.48,
            allowFaceSurface: true,
            deskClearance: 0.08,
            hl: 0.035,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(maskR, upW), {
            d1: [0.15, 0.95, 0.2], d2: [0, 0, -1],
            preset: upW < 0.2 ? 'relaxed' : 'open_palm',
            elbowSpread: 0.48,
            allowFaceSurface: true,
            deskClearance: 0.08,
            hl: 0.035,
          });
          if (upW > 0.25) enforceTwoHandSeparation(P, 0.042);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.24, shy: 0.5 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.peeked,
      commit({ addEffect, emitFact }) {
        addEffect('performed_shy_cover_peek');
        emitFact('shy_cover_peek_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // M43: `cover_ears` (捂耳朵)
  registry.register({
    id: 'cover_ears',
    category: 'emote_playful',
    zh: 'M43 捂耳朵（双掌向上内扣真捂双耳 + 缩肩轻轻摇头「不听不听」）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.0,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.variant = args?.variant || 'normal';
      state.covered = false;
    },
    breakdowns: [
      {
        id: 'B1_cup_ears_shake',
        label: '中割1：双手掌心向内向上紧贴捂住左右双耳并轻轻摇头',
        nominalDur: 1.75,
        minDur: 1.45,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          rig._allowNearFaceFlex = true;
          const w = u < 0.20 ? quintic(u / 0.20) : u > 0.80 ? quintic((1 - u) / 0.20) : 1;
          if (w > 0.85) state.covered = true;
          const shake = u > 0.20 && u < 0.80 ? Math.sin(((u - 0.20) / 0.60) * Math.PI * 4) * 0.13 : 0;
          P.head.y += shake;
          P.head.x += 0.04 * w;
          P.shL.x += 0.055 * w;
          P.shR.x += 0.055 * w;

          // Wrists placed directly below/beside left & right ears so upturned cupped palms cover both ears!
          const earL = rig.headWorld(new V3(0.105, -0.045, 0.035));
          const earR = rig.headWorld(new V3(-0.105, -0.045, 0.035));
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(earL, w), {
            d1: [-0.18, 0.96, 0.15],
            d2: [-0.96, -0.18, 0.15],
            preset: w > 0.2 ? 'cup' : 'relaxed',
            elbowSpread: 0.44,
            elbowDown: -0.52,
            allowFaceSurface: true,
            deskClearance: 0.09,
            hl: 0.032,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(earR, w), {
            d1: [0.18, 0.96, 0.15],
            d2: [0.96, -0.18, 0.15],
            preset: w > 0.2 ? 'cup' : 'relaxed',
            elbowSpread: 0.44,
            elbowDown: -0.52,
            allowFaceSurface: true,
            deskClearance: 0.09,
            hl: 0.032,
          });
          rig.setMorph('Fcl_EYE_Close', 0.45 * w);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.14 });
        },
        onExit({ rig, P }) {
          rig._allowNearFaceFlex = false;
          rig.setMorph('Fcl_EYE_Close', 0);
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.covered,
      commit({ addEffect, emitFact }) {
        addEffect('performed_cover_ears');
        emitFact('cover_ears_completed');
      },
    },
    cleanup({ rig, P }) {
      rig._allowNearFaceFlex = false;
      rig.setMorph('Fcl_EYE_Close', 0);
      clearPerformanceMood(rig, P);
    },
  });

  // M44: `frantic_nod_rattle_shake` (疯狂点头 / 拨浪鼓摇头)
  registry.register({
    id: 'frantic_nod_rattle_shake',
    category: 'emote_playful',
    zh: 'M44 疯狂点头与拨浪鼓摇头（胸前抬起双手随高频点头上下律动 → 拨浪鼓式左右摆手摇头）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 4.5,
    onEntry({ P, args, state }) {
      state.startLean = P.lean.clone();
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.mode = args?.mode || 'combo'; // 'nod' | 'shake' | 'combo'
      state.variant = args?.variant || 'normal';
      state.cycles = 0;
    },
    breakdowns: [
      {
        id: 'B1_frantic_nod_and_rattle',
        label: '中割1：双掌胸侧抬起配合高频点头与拨浪鼓摆手摇头',
        nominalDur: 1.75,
        minDur: 1.45,
        drive(ctx, u) {
          const { world, rig, P, state, intensity = 1 } = ctx;
          const deskTop = world?.perf?.env?.cfg?.desk?.top ?? rig?.cfg?.desk?.top ?? 0.72;
          const envW = bell(u, 0.35);
          state.cycles = Math.max(state.cycles, u * 5);
          const doNod = state.mode === 'nod' || (state.mode === 'combo' && u < 0.52);
          let handBobY = 0;
          let handSwayX = 0;
          if (doNod) {
            const localU = state.mode === 'combo' ? u / 0.52 : u;
            const nod = Math.sin(localU * Math.PI * 6) * 0.18 * intensity * envW;
            P.head.x += nod;
            P.lean.x = state.startLean.x + nod * 0.28;
            handBobY = -nod * 0.14;
          } else {
            const localU = state.mode === 'combo' ? (u - 0.52) / 0.48 : u;
            const shake = Math.sin(localU * Math.PI * 6) * 0.23 * intensity * envW;
            P.head.y += shake;
            P.head.z += -shake * 0.26;
            P.lean.y = state.startLean.y + shake * 0.20;
            handSwayX = shake * 0.22;
          }
          const tgtL = new V3(0.175 + handSwayX, deskTop + 0.22 + handBobY, 0.28);
          const tgtR = new V3(-0.175 + handSwayX, deskTop + 0.22 + handBobY, 0.28);
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(tgtL, envW), {
            d1: [-0.10 + handSwayX * 2.2, 0.88, 0.44],
            d2: [-0.55, -0.15, 0.82],
            preset: envW > 0.2 ? 'open_palm' : 'relaxed',
            elbowSpread: 0.36,
            deskClearance: 0.08,
            hl: 0.028,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(tgtR, envW), {
            d1: [0.10 + handSwayX * 2.2, 0.88, 0.44],
            d2: [0.55, -0.15, 0.82],
            preset: envW > 0.2 ? 'open_palm' : 'relaxed',
            elbowSpread: 0.36,
            deskClearance: 0.08,
            hl: 0.028,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.24 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.cycles >= 4,
      commit({ addEffect, emitFact }) {
        addEffect('performed_frantic_nod_shake');
        emitFact('frantic_nod_shake_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // M45: `silly_grimace_eyeroll` (做鬼脸 / 歪嘴翻白眼)
  registry.register({
    id: 'silly_grimace_eyeroll',
    category: 'emote_playful',
    zh: 'M45 做鬼脸/歪嘴翻白眼（左掌颊侧搞怪扮鬼脸耸肩歪头 + 歪嘴半眯眼翻白眼吐槽）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'hand.L'],
    cancelPolicy: 'immediate_safe',
    timeout: 4.2,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.grimaced = false;
    },
    breakdowns: [
      {
        id: 'B1_asymmetric_grimace_and_eyeroll',
        label: '中割1：左掌颊旁俏皮张指耸肩歪头 + 歪嘴翻白眼做鬼脸',
        nominalDur: 1.65,
        minDur: 1.35,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          rig._allowNearFaceFlex = true;
          const w = u < 0.22 ? quintic(u / 0.22) : u > 0.80 ? quintic((1 - u) / 0.20) : 1;
          if (w > 0.75) state.grimaced = true;

          // Cheeky playful left-hand claw/splay gesture beside left cheek/temple + head-cock & mini shrug!
          const wiggle = Math.sin(u * Math.PI * 6) * 0.015 * w;
          const cheekGestureL = rig.headWorld(new V3(0.122, -0.024 + wiggle, 0.092));
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(cheekGestureL, w), {
            d1: [0.16, 0.92, 0.34],
            d2: [-0.28, -0.26, 0.92],
            preset: w > 0.25 ? 'splay_wide' : 'relaxed',
            elbowSpread: 0.38,
            allowFaceSurface: true,
            deskClearance: 0.08,
            hl: 0.032,
          });

          // Distinct mocking grimace + asymmetric smirk + upward-sideways eye-roll!
          rig.setMorph('Fcl_MTH_Fun', 0.56 * w);
          rig.setMorph('Momo_MTH_DetachedSmile_L', 0.74 * w);
          rig.setMorph('Momo_MTH_DetachedSmile_R', 0.0);
          rig.setMorph('Fcl_MTH_Down', 0.26 * w);
          rig.setMorph('Fcl_EYE_Close_L', 0.42 * w);
          rig.setMorph('Fcl_BRW_Fun', 0.48 * w);
          rig.mouthShapes = { ou: 0.30 * w };
          P.head.z += -0.20 * w;
          P.head.x -= 0.09 * w;
          P.head.y += 0.08 * w;
          P.lean.z = state.startLean.z - 0.06 * w;
          P.shL.x += 0.058 * w;

          const headW = rig.nb('head').getWorldPosition(new V3());
          const rollX = Math.sin(u * Math.PI * 2) * 0.24;
          rig.eyeOv = headW.clone().add(new V3(rollX, 0.38 * w, 0.52));
          if (state.variant === 'anomaly') {
            P.blink = false;
            P.still = 0.75;
          }
        },
        onExit({ rig, P }) {
          rig._allowNearFaceFlex = false;
          rig.eyeOv = null;
          rig.mouthShapes = null;
          rig.setMorph('Fcl_MTH_Fun', 0);
          rig.setMorph('Fcl_MTH_Down', 0);
          rig.setMorph('Fcl_EYE_Close_L', 0);
          rig.setMorph('Fcl_BRW_Fun', 0);
          clearPerformanceMood(rig, P);
          rig.blinkNow?.(false);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.grimaced,
      commit({ addEffect, emitFact }) {
        addEffect('performed_grimace_eyeroll');
        emitFact('grimace_eyeroll_completed');
      },
    },
    cleanup({ rig, P }) {
      rig._allowNearFaceFlex = false;
      rig.eyeOv = null;
      rig.mouthShapes = null;
      rig.setMorph('Fcl_MTH_Fun', 0);
      rig.setMorph('Fcl_MTH_Down', 0);
      rig.setMorph('Fcl_EYE_Close_L', 0);
      rig.setMorph('Fcl_BRW_Fun', 0);
      clearPerformanceMood(rig, P);
    },
  });

  // M46: `knock_screen_glass` (敲桌子 / 敲屏幕玻璃)
  registry.register({
    id: 'knock_screen_glass',
    category: 'emote_playful',
    zh: 'M46 叩击屏幕玻璃（前倾凑近镜头，屈起左食指指节在屏幕近平面清脆轻叩三下）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'hand.L'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.0,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.knocks = 0;
    },
    breakdowns: [
      {
        id: 'B1_lean_and_triple_knuckle_knock',
        label: '中割1：上半身前倾，指节在镜头前玻璃平面连叩三下（「喂，在看吗」）',
        nominalDur: 1.85,
        minDur: 1.55,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const envW = u < 0.20 ? quintic(u / 0.20) : u > 0.80 ? quintic((1 - u) / 0.20) : 1;
          const activeU = clamp((u - 0.20) / 0.60, 0, 1);
          const tap = u >= 0.20 && u <= 0.80 ? Math.max(0, Math.sin(activeU * Math.PI * 3.0)) : 0;
          state.knocks = Math.max(state.knocks, Math.round(activeU * 3));

          P.lean.x = state.startLean.x + 0.16 * envW;
          P.head.x -= 0.08 * envW;
          P.head.z += 0.07 * envW;

          const glassPt = bodyLocalToWorld(world, rig, 0.08, 0.39, 0.36 + 0.032 * tap);
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(glassPt, envW), {
            d1: [0, 0.92, 0.35],
            d2: [0, 0, -1], // Back/knuckle of curled finger faces camera glass!
            preset: envW < 0.2 ? 'relaxed' : 'knuckle_knock',
            elbowSpread: 0.45,
            deskClearance: 0.09,
            hl: 0.022,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.18 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.knocks >= 3,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_knock_screen');
        emitFact('knock_screen_completed', { knocks: state.knocks });
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // M47: `desk_slump_play_dead` (趴桌摆烂 / 装睡)
  registry.register({
    id: 'desk_slump_play_dead',
    category: 'emote_playful',
    zh: 'M47 趴桌摆烂歇息（双臂错层平枕桌面 → 俯身侧脸趴下偷瞄镜头 → 撑起坐直）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 6.0,
    onEntry({ world, P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.deskTop = world.perf.env.cfg.desk.top;
      state.variant = args?.variant || 'normal';
      state.maxLean = 0;
    },
    breakdowns: [
      {
        id: 'B1_fold_arms_and_rest_cheek',
        label: '中割1：双前臂平叠于桌面，俯身侧头枕臂趴桌小憩',
        nominalDur: 2.25,
        minDur: 1.90,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const w = u < 0.26 ? quintic(u / 0.26) : u > 0.76 ? quintic((1 - u) / 0.24) : 1;
          const leanAdd = 0.34 * w;
          state.maxLean = Math.max(state.maxLean, leanAdd);

          P.lean.x = state.startLean.x + leanAdd;
          P.head.y += -0.34 * w;
          P.head.z += 0.14 * w;

          // Forearms folded cleanly above desk top (`y = deskTop + 0.048m`, separated in Z so zero overlap!)
          const pillowL = bodyLocalToWorld(world, rig, -0.05, 0.08, 0.32);
          const pillowR = bodyLocalToWorld(world, rig, 0.06, 0.06, 0.27);
          pillowL.y = Math.max(pillowL.y, state.deskTop + 0.052);
          pillowR.y = Math.max(pillowR.y, state.deskTop + 0.042);

          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(pillowL, w), {
            d1: [-0.95, 0.05, 0.15], d2: [0, -1, 0], preset: 'relaxed', deskClearance: 0.048, hl: 0.05,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(pillowR, w), {
            d1: [0.95, 0.05, 0.15], d2: [0, -1, 0], preset: 'relaxed', deskClearance: 0.038, hl: 0.05,
          });
          if (w > 0.3) enforceTwoHandSeparation(P, 0.045);
          if (state.variant === 'anomaly') {
            applyPerformanceMood(ctx, u, { variant: 'anomaly' });
          } else {
            P.lid = 0.38 * w;
            P.expr.relaxed = 0.32 * w;
          }
        },
        onExit({ rig, P }) {
          P.lid = 0.06;
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.maxLean >= 0.24,
      commit({ addEffect, emitFact }) {
        addEffect('performed_desk_slump_rest');
        emitFact('desk_slump_rest_completed');
      },
    },
    cleanup({ rig, P }) {
      P.lid = 0.06;
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // CATEGORY 6: TURING-TEST LIVE VERIFICATION SKILLS (M48–M55)
  // ===========================================================================

  // M48: `turing_raise_hands` (举左手 / 举右手 / 举双手投降)
  registry.register({
    id: 'turing_raise_hands',
    category: 'turing_verify',
    zh: 'M48 图灵验真举手（依次清晰举左手 → 举右手 → 举双手示意，验证实时左右指令理解）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.5,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.which = args?.which || 'sequence'; // 'L' | 'R' | 'both' | 'sequence'
      state.variant = args?.variant || 'normal';
      state.maxRaiseDy = 0;
    },
    breakdowns: [
      {
        id: 'B1_verify_left_right_both',
        label: '中割1：按指令精准高举左手、右手或双手',
        nominalDur: 2.05,
        minDur: 1.75,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          let wL = 0;
          let wR = 0;
          if (state.which === 'L') {
            wL = bell(u, 0.55);
          } else if (state.which === 'R') {
            wR = bell(u, 0.55);
          } else if (state.which === 'both') {
            wL = wR = bell(u, 0.55);
          } else {
            // Sequence: L (0..0.36) -> R (0.34..0.68) -> Both (0.66..1.0)
            if (u < 0.36) wL = bell(u / 0.36, 0.65);
            if (u >= 0.33 && u < 0.68) wR = bell((u - 0.33) / 0.35, 0.65);
            if (u >= 0.65) wL = wR = bell((u - 0.65) / 0.35, 0.65);
          }
          state.maxRaiseDy = Math.max(state.maxRaiseDy, Math.max(wL, wR) * 0.52);

          const highL = bodyLocalToWorld(world, rig, 0.20, 0.53, 0.20);
          const highR = bodyLocalToWorld(world, rig, -0.20, 0.53, 0.20);
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(highL, wL), {
            d1: [0, 0.98, 0.12], d2: [0, 0, 1], preset: wL > 0.25 ? 'open_palm' : 'relaxed', elbowSpread: 0.68, deskClearance: 0.05, hl: 0.035,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(highR, wR), {
            d1: [0, 0.98, 0.12], d2: [0, 0, 1], preset: wR > 0.25 ? 'open_palm' : 'relaxed', elbowSpread: 0.68, deskClearance: 0.05, hl: 0.035,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.22 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.maxRaiseDy >= 0.40,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_turing_raise_hands');
        emitFact('turing_raise_hands_completed', { which: state.which });
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // M49: `turing_count_fingers` (比数字 1–5)
  registry.register({
    id: 'turing_count_fingers',
    category: 'turing_verify',
    zh: 'M49 图灵验真比数字1到5（镜头前掌心朝外依次精确伸指比出1→2→3→4→5；异变态慢慢多伸出一根手指）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['head', 'gaze', 'arm.L', 'hand.L'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.5,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.number = args?.number || null; // 1..5 or null (counts 1->5)
      state.variant = args?.variant || 'normal';
      state.numbersShown = new Set();
    },
    breakdowns: [
      {
        id: 'B1_display_finger_numbers',
        label: '中割1：左手举至胸前正对镜头清晰逐根伸展手指比数',
        nominalDur: 2.05,
        minDur: 1.75,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const envW = u < 0.14 ? quintic(u / 0.14) : u > 0.86 ? quintic((1 - u) / 0.14) : 1;
          const activeU = clamp((u - 0.14) / 0.72, 0, 0.999);

          let n;
          if (state.number != null) {
            const baseN = clamp(Math.round(state.number), 1, 5);
            // Anomaly twist: holds requested number, then eerily unfolds one extra finger after u > 0.55!
            n = (state.variant === 'anomaly' && u > 0.55) ? Math.min(5, baseN + 1) : baseN;
          } else {
            n = Math.floor(activeU * 5) + 1;
          }
          state.numbersShown.add(n);
          const preset = `num_${n}`;

          const showPt = bodyLocalToWorld(world, rig, 0.14, 0.37 + 0.012 * Math.sin(activeU * Math.PI * 5), 0.31);
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(showPt, envW), {
            d1: [0, 0.98, 0.12],
            d2: [0, 0, 1], // Palm squarely facing viewer
            preset: envW < 0.2 ? 'relaxed' : preset,
            elbowSpread: 0.52,
            deskClearance: 0.08,
            hl: 0.030,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.22 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.numbersShown.size >= 1,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_turing_count_fingers');
        emitFact('turing_count_fingers_completed', { numbers: [...state.numbersShown] });
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // M50: `turing_spin_360` (原地转一圈 360° — Full-body standing)
  registry.register({
    id: 'turing_spin_360',
    category: 'turing_verify',
    zh: 'M50 图灵验真原地转一圈（四步交替提足枢轴平滑旋转360°、发丝裙摆轻扬回正）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.5,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.variant = args?.variant || 'normal';
      state.maxAngleRad = 0;
    },
    breakdowns: [
      {
        id: 'B1_four_step_360_pivot_turn',
        label: '中割1：四步自然提脚换轴完成360°原地优雅转圈并站稳面朝镜头',
        nominalDur: 2.25,
        minDur: 1.90,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const turnK = quintic(u);
          const dYaw = turnK * Math.PI * 2;
          state.maxAngleRad = Math.max(state.maxAngleRad, dYaw);

          legIk.rootPos.copy(state.baseRoot);
          legIk.rootYaw = state.baseYaw + dYaw;
          const stepPhase = u * 4.0;
          const stepIdx = Math.min(3, Math.floor(stepPhase));
          const su = stepPhase - stepIdx;
          const liftL = stepIdx % 2 === 0 ? bell(su) * 0.045 : 0;
          const liftR = stepIdx % 2 === 1 ? bell(su) * 0.045 : 0;

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(0.088, liftL, 0, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.088, liftR, 0, new V3()));
          legIk.feet.L.yaw = legIk.rootYaw;
          legIk.feet.R.yaw = legIk.rootYaw;
          legIk.pelvisHeight = state.standY - 0.025 * bell(u);

          // Gentle centrifugal arm flare during spin
          const flare = bell(u) * 0.09;
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.195 + flare, -0.01 + flare * 0.8, 0.06), {
            preset: 'open_palm', elbowSpread: 0.62, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.195 - flare, -0.01 + flare * 0.8, 0.06), {
            preset: 'open_palm', elbowSpread: 0.62, hl: 0.04,
          });
          // Spot camera on departure and re-acquisition (`spotting` technique like dancers!)
          const camPt = ctx.perf?.env?.camPos?.() || new V3(0, 1.45, 1.55);
          const forwardHorizon = legIk.localToWorld(0, 1.32, 1.4, new V3());
          const spotCam = u < 0.18 || u > 0.78;
          applyPerformanceMood(ctx, u, {
            variant: state.variant === 'anomaly' && spotCam ? 'anomaly' : 'normal',
            normalSmile: 0.26,
            focusTarget: spotCam ? camPt : forwardHorizon,
          });
        },
        onExit({ world, legIk, P, rig, state }) {
          resetStandingNeutral(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.maxAngleRad >= Math.PI * 1.92,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_turing_spin_360');
        emitFact('turing_spin_360_completed', { degrees: Number(((state.maxAngleRad * 180) / Math.PI).toFixed(1)) });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) resetStandingNeutral(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // M51: `turing_lean_closeup` (凑近镜头贴脸细看)
  registry.register({
    id: 'turing_lean_closeup',
    category: 'turing_verify',
    zh: 'M51 凑近镜头细看（双手轻撑桌沿、上半身大幅前倾逼近镜头，眼神左右细看屏幕前的你）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'hand.L'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.2,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.maxForwardLean = 0;
    },
    breakdowns: [
      {
        id: 'B1_lean_in_inspect_viewer',
        label: '中割1：前倾逼近摄像头，微歪头上下左右打量屏幕外玩家后坐回',
        nominalDur: 2.05,
        minDur: 1.75,
        drive(ctx, u) {
          const { world, rig, P, perf, state } = ctx;
          const w = u < 0.26 ? quintic(u / 0.26) : u > 0.78 ? quintic((1 - u) / 0.22) : 1;
          state.maxForwardLean = Math.max(state.maxForwardLean, 0.26 * w);

          P.lean.x = state.startLean.x + 0.26 * w;
          P.head.x -= 0.17 * w; // Lift face squarely toward camera while leaning forward
          P.head.z += 0.08 * w * Math.sin(u * Math.PI * 2);

          const braceL = bodyLocalToWorld(world, rig, 0.19, 0.08, 0.34);
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(braceL, w), {
            preset: 'open_palm', deskClearance: 0.032, hl: 0.045,
          });

          const cam = perf?.env?.camPos?.() || new V3(0, 1.45, 1.55);
          const scanPt = cam.clone().add(new V3(Math.sin(u * Math.PI * 3) * 0.05 * w, 0, 0));
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.16, focusTarget: scanPt });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.maxForwardLean >= 0.20,
      commit({ addEffect, emitFact }) {
        addEffect('performed_turing_lean_closeup');
        emitFact('turing_lean_closeup_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // M52: `turing_look_behind_taboo` (回头看后面 — 世界观禁忌！)
  registry.register({
    id: 'turing_look_behind_taboo',
    category: 'turing_verify',
    zh: 'M52 回头看后面禁忌（极慢偏头半侧至余光极限便僵住绝不真回头 → 猛然转回死盯屏幕前的你）',
    capabilities: ['spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.5,
    onEntry({ P, args, state }) {
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.halfTurned = false;
    },
    breakdowns: [
      {
        id: 'B1_slow_half_turn_halt_and_snap_back',
        label: '中割1：慢动作侧肩半偏头40°骤然定住（守住不回头忌讳）→ 视线先转回直视玩家',
        nominalDur: 2.25,
        minDur: 1.90,
        drive(ctx, u) {
          const { rig, P, perf, state } = ctx;
          // 0..0.48: eerie slow creep turn toward back-left curtain (+Y yaw); 0.48..0.72: frozen dead; 0.72..1.0: crisp snap back to camera!
          let turnW;
          if (u < 0.48) turnW = quintic(u / 0.48);
          else if (u < 0.72) turnW = 1.0;
          else turnW = 1.0 - quintic((u - 0.72) / 0.28);

          if (turnW > 0.9) state.halfTurned = true;
          P.lean.y = state.startLean.y + 0.24 * turnW;
          P.head.y += 0.44 * turnW;
          P.still = u >= 0.45 && u <= 0.75 ? 0.90 : 0.35;
          P.blink = !(u >= 0.45 && u <= 0.92);

          const cam = perf?.env?.camPos?.() || new V3(0, 1.45, 1.55);
          const sideBackGlance = new V3(0.65, 1.38, -0.35);
          // Eyes snap back to camera slightly BEFORE head finishes turning back (`u > 0.68`)!
          const lookCam = u > 0.68 ? quintic(Math.min(1, (u - 0.68) / 0.16)) : 0;
          P.gaze.copy(u < 0.68 ? cam.clone().lerp(sideBackGlance, turnW) : sideBackGlance.clone().lerp(cam, lookCam));
          P.headFollow = 0.45;
          if (state.variant === 'anomaly' || u > 0.70) {
            rig.setMorph('Momo_EYELID_Aloof_L', 0.35);
            rig.setMorph('Momo_EYELID_Aloof_R', 0.35);
          }
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.halfTurned,
      commit({ addEffect, emitFact }) {
        addEffect('performed_look_behind_taboo');
        emitFact('look_behind_taboo_completed', { fullyTurnedAround: false });
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // M53: `turing_touch_nose_blink3` (摸鼻子 + 摸耳朵 + 眨眼三次)
  registry.register({
    id: 'turing_touch_nose_blink3',
    category: 'turing_verify',
    zh: 'M53 防录播验真三连（食指精准点触鼻尖 → 移触左耳垂 → 正对镜头清晰连眨三次眼）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['head', 'gaze', 'arm.L', 'hand.L'],
    cancelPolicy: 'immediate_safe',
    timeout: 6.0,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.variant = args?.variant || 'normal';
      state.blinksCompleted = 0;
    },
    breakdowns: [
      {
        id: 'B1_touch_nose_then_ear',
        label: '中割1：左食指精准轻触鼻尖外表面，再滑向轻触左耳垂',
        nominalDur: 1.35,
        minDur: 1.15,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const nosePt = rig.headWorld(new V3(0.012, -0.018, 0.132));
          const earPt = rig.headWorld(new V3(0.112, -0.020, 0.018));
          let target;
          if (u < 0.45) {
            target = state.startL.clone().lerp(nosePt, quintic(u / 0.45));
          } else if (u < 0.85) {
            target = nosePt.clone().lerp(earPt, quintic((u - 0.45) / 0.40));
          } else {
            target = earPt.clone();
          }
          setSafeHandTarget(world, rig, P, 'L', target, {
            d1: [-0.35, 0.72, -0.55],
            d2: [-0.8, 0, -0.5],
            preset: 'num_1',
            elbowSpread: 0.68,
            allowFaceSurface: true,
            deskClearance: 0.08,
            hl: 0.032,
          });
          applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.18 });
        },
      },
      {
        id: 'B2_deliberate_triple_blink',
        label: '中割2：放回左手同时对着镜头一、二、三清晰眨眼三次',
        nominalDur: 1.25,
        minDur: 1.05,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const retK = quintic(Math.min(1, u * 1.8));
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, retK), {
            preset: 'relaxed', hl: 0.045,
          });
          // Suppress random blink & drive 3 crisp deliberate 1-2-3 blinks!
          P.blink = false;
          const blinkVal = Math.pow(Math.max(0, Math.sin(u * Math.PI * 3.0)), 1.6);
          state.blinksCompleted = Math.max(state.blinksCompleted, Math.min(3, Math.floor(u * 3.0) + 1));
          rig.setMorph('Fcl_EYE_Close_L', 0.98 * blinkVal);
          rig.setMorph('Fcl_EYE_Close_R', 0.98 * blinkVal);
          applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.22 });
          P.blink = false;
        },
        onExit({ rig, P, state }) {
          rig.setMorph('Fcl_EYE_Close_L', 0);
          rig.setMorph('Fcl_EYE_Close_R', 0);
          clearPerformanceMood(rig, P);
          if (state.variant === 'anomaly') P.blink = false;
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.blinksCompleted >= 3,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_turing_nose_ear_blink3');
        emitFact('turing_nose_ear_blink3_completed', { blinks: state.blinksCompleted });
      },
    },
    cleanup({ rig, P }) {
      rig.setMorph('Fcl_EYE_Close_L', 0);
      rig.setMorph('Fcl_EYE_Close_R', 0);
      clearPerformanceMood(rig, P);
    },
  });

  // M54: `turing_cover_lens` (伸手挡镜头)
  registry.register({
    id: 'turing_cover_lens',
    category: 'turing_verify',
    zh: 'M54 伸手挡镜头（前倾将左掌直接伸向摄像头轴线遮挡画面并歪头偷看 → 移开手掌）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'hand.L'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.0,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.maxLensReachM = 0;
    },
    breakdowns: [
      {
        id: 'B1_reach_palm_toward_lens',
        label: '中割1：前倾伸直左掌对准镜头轴线遮挡后收回',
        nominalDur: 1.75,
        minDur: 1.45,
        drive(ctx, u) {
          const { world, rig, P, perf, state } = ctx;
          const w = u < 0.24 ? quintic(u / 0.24) : u > 0.76 ? quintic((1 - u) / 0.24) : 1;
          P.lean.x = state.startLean.x + 0.20 * w;
          P.head.z += -0.14 * w; // Peek around the side of her blocking hand!

          const shL = rig.nb('leftUpperArm').getWorldPosition(new V3());
          const cam = perf?.env?.camPos?.() || new V3(0, 1.48, 1.55);
          const toCam = cam.clone().sub(shL).normalize();
          const lensBlockPt = shL.clone().addScaledVector(toCam, 0.40);
          state.maxLensReachM = Math.max(state.maxLensReachM, 0.40 * w);

          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(lensBlockPt, w), {
            d1: [0, 0.96, 0.22],
            d2: toCam,
            preset: w > 0.25 ? 'splay_wide' : 'relaxed',
            elbowSpread: 0.45,
            deskClearance: 0.08,
            hl: 0.035,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.20 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.maxLensReachM >= 0.32,
      commit({ addEffect, emitFact }) {
        addEffect('performed_turing_cover_lens');
        emitFact('turing_cover_lens_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // M55: `turing_show_prop` (举起展示可可杯 / 桌上物件)
  registry.register({
    id: 'turing_show_prop',
    category: 'turing_verify',
    zh: 'M55 举起桌上物件展示（右手端起热可可杯递到镜头前、左手指杯示意 → 平稳放回杯垫）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'object.mug_01'],
    cancelPolicy: 'recover_before_stop',
    timeout: 5.8,
    onEntry({ rig, P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.mugBase = rig.mugRest.pos.clone().add(new V3(0, 0.048, 0));
      state.variant = args?.variant || 'normal';
      state.shown = false;
    },
    breakdowns: [
      {
        id: 'B1_pick_mug_to_show',
        label: '中割1：伸右手握住热可可杯柄端起',
        nominalDur: 0.58,
        minDur: 0.48,
        drive({ P, state }, u) {
          const k = quintic(u);
          P.R.pos.lerpVectors(state.startR, state.mugBase, k);
          P.R.eff = 'mug';
          P.R.grip = k > 0.55 ? 'mug' : 'relaxed';
          P.mugHeld = clamp((u - 0.65) / 0.35, 0, 1);
          P.gaze.copy(state.mugBase);
        },
      },
      {
        id: 'B2_present_mug_to_camera',
        label: '中割2：将杯子端至镜头前微倾展示，左手在旁摊掌介绍',
        nominalDur: 1.15,
        minDur: 0.96,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const w = bell(u, 0.55);
          state.shown = true;
          const showPt = bodyLocalToWorld(world, rig, -0.05, 0.34, 0.32);
          P.R.pos.lerpVectors(state.mugBase, showPt, w);
          P.R.eff = 'mug';
          P.R.grip = 'mug';
          P.mugHeld = 1;

          const pointL = bodyLocalToWorld(world, rig, 0.11, 0.31, 0.29);
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(pointL, w), {
            d1: [-0.65, 0.45, 0.55], d2: [0, 0.85, 0.45], preset: 'open_palm', deskClearance: 0.07, hl: 0.04,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.26 });
        },
      },
      {
        id: 'B3_set_mug_back',
        label: '中割3：把杯子平稳放回原杯垫',
        nominalDur: 0.56,
        minDur: 0.46,
        drive({ world, rig, P, state }, u) {
          const k = quintic(u);
          P.R.pos.lerpVectors(state.mugBase, state.startR, k);
          P.mugHeld = clamp(1 - u * 3.2, 0, 1);
          P.R.grip = u > 0.3 ? 'relaxed' : 'mug';
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, k), { preset: 'relaxed', hl: 0.05 });
        },
        onExit({ rig, P }) {
          P.mugHeld = 0;
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.shown,
      commit({ P, addEffect, emitFact }) {
        P.mugHeld = 0;
        addEffect('performed_turing_show_prop');
        emitFact('turing_show_prop_completed');
      },
    },
    cleanup({ rig, P }) {
      P.mugHeld = 0;
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // CATEGORY 7: STUDY-ROOM ENVIRONMENT INTERACTION SKILLS (M56–M61)
  // ===========================================================================

  // M56: `env_window_action` (走到窗边关窗 / 扶窗看雨)
  registry.register({
    id: 'env_window_action',
    category: 'environment',
    zh: 'M56 窗前关窗与看雨（走到左墙窗前 → 握住把手推合窗扇并扶窗凝望夜雨 → 松手确认）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head', 'object.window_01'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.5,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ world, legIk, bodyProfile, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.win = world.getObject('window_01');
      state.acted = false;
    },
    breakdowns: [
      {
        id: 'B1_reach_close_and_watch_rain',
        label: '中割1：伸左手握窗把手合拢窗扇，微倾身望向窗外夜雨片刻',
        nominalDur: 3.14,
        minDur: 2.84,
        drive({ world, rig, legIk, P, state }, u) {
          const w = u < 0.24 ? quintic(u / 0.24) : u > 0.78 ? quintic((1 - u) / 0.22) : 1;
          if (w > 0.85) state.acted = true;
          if (state.win && u >= 0.24 && u <= 0.72 && !state.win.isClosed()) {
            state.win.stepJointToward(state.win.joint.qClosed, 0.018);
          }
          const handlePt = state.win ? state.win.getAffordanceWorld('handle').pos : legIk.localToWorld(0.05, 1.12, 0.34, new V3());
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            surgeZ: 0.11 * w,
            baseYaw: state.baseYaw,
            torsoPitch: 0.22 * w,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.19, -0.02, 0.05).lerp(handlePt, w), {
            eff: 'palm', preset: w >= 0.98 ? 'cup' : 'relaxed', elbowSpread: 0.52, hl: 0.02,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.19, -0.02, 0.05), { preset: 'relaxed', hl: 0.05 });
          P.gaze.copy(handlePt.clone().add(new V3(-0.15, 0.12, 0)));
          P.headFollow = 0.78;
        },
        onExit({ world, legIk, P, rig, state }) {
          resetStandingNeutral(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.acted && state.win?.isClosed(),
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_window_action');
        emitFact('window_action_completed', { windowClosed: state.win ? state.win.isClosed() : true });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) resetStandingNeutral(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // M57: `env_curtain_check` (走到窗帘前拨看窗帘)
  registry.register({
    id: 'env_curtain_check',
    category: 'environment',
    zh: 'M57 检查窗帘（走到后墙窗帘前 → 抬手轻拨窗帘布边探头查看窗后 → 松手确认）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.0,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ world, legIk, bodyProfile, args, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.curtainPt = world.resolveTargetPoint('curtain') || new V3(-0.72, 1.25, -1.35);
      state.variant = args?.variant || 'normal';
      state.checked = false;
    },
    breakdowns: [
      {
        id: 'B1_part_curtain_and_peek',
        label: '中割1：伸右手轻捏窗帘边缘拨开微倾身查看',
        nominalDur: 1.95,
        minDur: 1.65,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const w = u < 0.28 ? quintic(u / 0.28) : u > 0.76 ? quintic((1 - u) / 0.24) : 1;
          const pullX = u >= 0.28 && u <= 0.76 ? 0.06 * bell((u - 0.28) / 0.48) : 0;
          if (w > 0.85) state.checked = true;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            surgeZ: 0.05 * w,
            baseYaw: state.baseYaw,
            torsoPitch: 0.14 * w,
          });
          if (world._studyCurtainMesh) {
            world._studyCurtainMesh.position.x = -0.72 + pullX;
          }

          const gripPt = state.curtainPt.clone().add(new V3(pullX, 0, 0.06));
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.19, -0.02, 0.05).lerp(gripPt, w), {
            preset: w > 0.25 ? 'ok_sign' : 'relaxed', elbowSpread: 0.55, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.19, -0.02, 0.05), { preset: 'relaxed', hl: 0.05 });
          P.gaze.copy(state.curtainPt);
          P.headFollow = 0.78;
        },
        onExit({ world, legIk, P, rig, state }) {
          if (world._studyCurtainMesh) world._studyCurtainMesh.position.x = -0.72;
          resetStandingNeutral(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.checked,
      commit({ addEffect, emitFact }) {
        addEffect('performed_curtain_check');
        emitFact('curtain_check_completed');
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (world._studyCurtainMesh) world._studyCurtainMesh.position.x = -0.72;
      if (state.baseRoot) resetStandingNeutral(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // M58: `env_toggle_lamp` (伸手按压开关台灯)
  registry.register({
    id: 'env_toggle_lamp',
    category: 'environment',
    zh: 'M58 开关调节台灯（注视书桌台灯底座 → 伸右手食指按压开关切换灯光 → 观察光线并收回）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.R', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.0,
    onEntry({ world, P, state }) {
      state.startR = P.R.pos.clone();
      state.switchPt = world.resolveTargetPoint('lamp_switch') || new V3(0.25, 0.75, 0.14);
      state.toggledOff = false;
      state.toggledBack = false;
    },
    breakdowns: [
      {
        id: 'B1_press_lamp_switch_twice',
        label: '中割1：伸手按灭台灯查看冷光，再按亮恢复自习暖光',
        nominalDur: 1.95,
        minDur: 1.65,
        drive({ world, rig, P, state }, u) {
          const reachW = u < 0.22 ? quintic(u / 0.22) : u > 0.80 ? quintic((1 - u) / 0.20) : 1;
          const press1 = u >= 0.24 && u <= 0.38 ? bell((u - 0.24) / 0.14) : 0;
          const press2 = u >= 0.62 && u <= 0.76 ? bell((u - 0.62) / 0.14) : 0;
          if (u >= 0.30 && !state.toggledOff) {
            state.toggledOff = true;
            world.toggleStudyLamp?.(false);
          }
          if (u >= 0.68 && !state.toggledBack) {
            state.toggledBack = true;
            world.toggleStudyLamp?.(true);
          }
          const hover = state.switchPt.clone().add(new V3(0, 0.032 - 0.018 * Math.max(press1, press2), 0.02));
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(hover, reachW), {
            d1: [0.15, -0.35, -0.92], d2: [0, -1, 0], preset: reachW > 0.2 ? 'num_1' : 'relaxed', deskClearance: 0.024, hl: 0.035,
          });
          P.gaze.copy(state.switchPt);
          P.headFollow = 0.75;
        },
        onExit({ world, rig, P }) {
          world.toggleStudyLamp?.(true);
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.toggledOff && state.toggledBack,
      commit({ addEffect, emitFact }) {
        addEffect('performed_toggle_lamp');
        emitFact('toggle_lamp_completed');
      },
    },
    cleanup({ world, rig, P }) {
      world.toggleStudyLamp?.(true);
      clearPerformanceMood(rig, P);
    },
  });

  // M59: `env_drink_cocoa` (双手捧杯吹一吹喝热可可)
  registry.register({
    id: 'env_drink_cocoa',
    category: 'environment',
    zh: 'M59 双手捧杯吹凉喝热可可（端起杯子双手轻捧暖手 → 轻轻吹气 → 小口饮用放回）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'object.mug_01'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.2,
    onEntry({ rig, P, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.mugBase = rig.mugRest.pos.clone().add(new V3(0, 0.048, 0));
      state.sipped = false;
    },
    breakdowns: [
      {
        id: 'B1_reach_mug',
        label: '中割1：伸右手握住热可可杯',
        nominalDur: 0.58,
        minDur: 0.48,
        drive({ P, state }, u) {
          const k = quintic(u);
          P.R.pos.lerpVectors(state.startR, state.mugBase, k);
          P.R.eff = 'mug';
          P.R.grip = k > 0.55 ? 'mug' : 'relaxed';
          P.mugHeld = clamp((u - 0.65) / 0.35, 0, 1);
          P.gaze.copy(state.mugBase);
        },
      },
      {
        id: 'B2_cradle_blow_and_sip',
        label: '中割2：双手捧杯端至唇前轻轻吹气再小口啜饮',
        nominalDur: 1.55,
        minDur: 1.30,
        drive({ world, rig, P, state }, u) {
          state.sipped = true;
          if (world?.joints) {
            world.joints.armOverrides.R = { ...(world.joints.armOverrides.R || {}), allowNearFaceFlex: true };
            world.joints.armOverrides.L = { ...(world.joints.armOverrides.L || {}), allowNearFaceFlex: true };
          }
          // `eff: 'mug'` targets mug center; 0.215m forward keeps mug rim at lips with comfortable >= 52° interior elbow angle!
          const mouthPt = rig.headWorld(new V3(-0.030, -0.048, 0.215));
          const liftW = u < 0.25 ? quintic(u / 0.25) : 1;
          P.R.pos.lerpVectors(state.mugBase, mouthPt, liftW);
          P.R.eff = 'mug';
          P.R.grip = 'mug';
          P.mugHeld = 1;

          // Left palm cradles bottom-left side of the warm mug (5.2cm offset so zero hand overlap!)
          const cradleL = P.R.pos.clone().add(new V3(0.058, -0.025, 0.01));
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(cradleL, liftW), {
            d1: [-0.2, 0.4, 0.88], d2: [-0.85, 0.45, 0.1], preset: 'cheek_heart', allowFaceSurface: true, deskClearance: 0.06, hl: 0.038,
          });
          enforceTwoHandSeparation(P, 0.048);

          if (u >= 0.25 && u < 0.58) {
            // Blowing steam gently
            rig.mouthShapes = { ou: 0.28 * bell((u - 0.25) / 0.33) };
          } else if (u >= 0.58) {
            rig.mouthShapes = null;
            P.head.x -= 0.07 * bell((u - 0.58) / 0.42);
            P.expr.relaxed = 0.28;
          }
        },
      },
      {
        id: 'B3_return_mug_coaster',
        label: '中割3：放回可可杯并松手',
        nominalDur: 0.58,
        minDur: 0.48,
        drive({ world, rig, P, state }, u) {
          const k = quintic(u);
          P.R.pos.lerpVectors(state.mugBase, state.startR, k);
          P.mugHeld = clamp(1 - u * 3.0, 0, 1);
          P.R.grip = u > 0.3 ? 'relaxed' : 'mug';
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, k), { preset: 'relaxed', hl: 0.05 });
        },
        onExit({ rig, P }) {
          P.mugHeld = 0;
          rig.mouthShapes = null;
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.sipped,
      commit({ P, addEffect, emitFact }) {
        P.mugHeld = 0;
        addEffect('performed_drink_cocoa');
        emitFact('drink_cocoa_completed');
      },
    },
    cleanup({ rig, P }) {
      P.mugHeld = 0;
      rig.mouthShapes = null;
      clearPerformanceMood(rig, P);
    },
  });

  // M60: `env_pen_holder_book` (Relaxed Single-Arm 46°-Angled Pinch & 9.8 m/s² Gravity-Drop Pen Tidying!)
  registry.register({
    id: 'env_pen_holder_book',
    category: 'environment',
    zh: 'M60 扶正笔筒单手斜捏重力落笔归位（若笔筒倾倒则左手扶正挪近后立刻松手歇在桌边，右手以46度自然斜角逐一捏起散落笔在筒口松手顺重力滑入，再轻推笔筒归位）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 11.0,
    onEntry({ world, rig, args, state }) {
      const cfg = world.perf.env.cfg;
      const prop = ensurePenHolderProp(rig, cfg);
      if (args?.fromTipped && prop.state === 'upright') {
        prop.commitTippedScattered({ spillHeroOffscreen: false });
        prop.heroCaughtInHand = Boolean(args?.heroInHand);
      }
      state.wasTipped = prop.state === 'tipped_scattered';
      state.hadHeroInHand = Boolean(prop.heroCaughtInHand);
      state.dur = state.wasTipped ? 6.8 : 3.2;
      state.pickupMem = {};
      state.firedCues = new Set();
      state.insertedCount = 0;
      state.tidied = false;
    },
    breakdowns({ state }) {
      return [
        {
          id: state.wasTipped ? 'B1_upright_holder_and_pick_pens_1by1' : 'B1_adjust_holder_tap_tops_and_smooth_book',
          label: state.wasTipped
            ? '中割1：左手扶正笔筒挪近立刻松手歇桌边，右手46度斜捏散落笔移至筒口松手顺重力滑入后推回笔筒'
            : '中割1：左手微调笔筒1.5cm、右手逐一点顺笔尾后双手向两侧抹平书页',
          nominalDur: state.dur,
          minDur: state.dur * 0.92,
          maxDur: state.dur + 1.2,
          drive(ctx, u) {
            const { world, rig, P } = ctx;
            const cfg = world.perf.env.cfg;
            P.penHeld = 0;
            if (u > 0.75) state.tidied = true;

            drivePenHolderTidyOrPickup({
              rig,
              cfg,
              P,
              t: u * state.dur,
              dur: state.dur,
              wasInitiallyTipped: state.wasTipped,
              hadHeroInHand: state.hadHeroInHand,
              stateMem: state.pickupMem,
              emitCue(key, payload) {
                if (!state.firedCues.has(key)) {
                  state.firedCues.add(key);
                  if (payload?.phase === 'pen_inserted') state.insertedCount++;
                  world.perf.emit('motionCue', payload);
                  ctx.emitFact?.('pen_holder_cue', payload);
                }
              },
            });
          },
          onExit({ rig, P }) {
            clearPerformanceMood(rig, P);
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.tidied,
      commit({ world, rig, state, addEffect, emitFact }) {
        const prop = ensurePenHolderProp(rig, world.perf.env.cfg);
        prop.resetUpright();
        addEffect('performed_tidy_pencup_book');
        emitFact('tidy_pencup_book_completed', {
          mode: state.wasTipped ? 'true_1by1_pickup' : 'upright_tidy',
          pensInserted: state.insertedCount,
          holderPos: [HOLDER_POS.x, HOLDER_POS.z],
        });
      },
    },
    cleanup({ world, rig, P }) {
      clearPerformanceMood(rig, P);
      if (rig._sharedPenHolderProp && world?.perf?.env?.cfg) {
        rig._sharedPenHolderProp.syncCfg(world.perf.env.cfg);
      }
    },
  });

  // M61: `env_step_out_door` (起身去门口看一眼再回来)
  registry.register({
    id: 'env_step_out_door',
    category: 'environment',
    zh: 'M61 门口驻足查看动静（在房门侧驻足侧身探头倾听门外走廊 → 确认无事转身准备回座）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.0,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.peekedDoor = false;
    },
    breakdowns: [
      {
        id: 'B1_lean_and_listen_at_doorway',
        label: '中割1：在门边微探身倾听两秒确认门外动静',
        nominalDur: 3.1,
        minDur: 2.75,
        drive({ world, rig, legIk, P, state }, u) {
          const w = quintic(clamp(Math.min(u, 1-u)/.30,0,1));
          if (w > 0.75) state.peekedDoor = true;
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            surgeZ: 0.08 * w,
            bobY: -0.03 * w,
            baseYaw: state.baseYaw,
            torsoPitch: 0.045 * w,
            torsoRoll: -0.16 * w,
          });
          P.head.y -= 0.54 * w;
          P.head.z -= 0.20 * w;
          P.headFollow = 0.18;
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world,rig,.20,-.02,.06).lerp(rig.headWorld(new V3(.178,.015,-.012)),w), { preset:'cup',d1:[0,1,0],d2:[-1,0,0],elbowSpread:.65,hl:.032 });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.19, -0.02, 0.04), { preset: 'relaxed', hl: 0.05 });
          P.gaze.copy(legIk.localToWorld(0, 1.36, 1.5, new V3()));
        },
        onExit({ world, legIk, P, rig, state }) {
          resetStandingNeutral(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.peekedDoor,
      commit({ addEffect, emitFact }) {
        addEffect('performed_door_check');
        emitFact('door_check_completed');
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) resetStandingNeutral(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // CATEGORY 8: IMPOSSIBLE / BOUNDARY REQUEST FALLBACK SKILLS (M62–M64)
  // ===========================================================================

  // M62: `fallback_polite_wave_off` (礼貌摆手拒演：后空翻/劈叉/倒立)
  registry.register({
    id: 'fallback_polite_wave_off',
    category: 'fallback',
    zh: 'M62 礼貌摆手婉拒高危动作（双手在胸前同步轻摇摆手 + 摇头苦笑「这哪会呀」）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 4.8,
    onEntry({ P, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.wavedOff = false;
    },
    breakdowns: [
      {
        id: 'B1_double_palm_wave_no',
        label: '中割1：胸前双掌朝外同步左右轻摆三次并摇头浅笑',
        nominalDur: 1.65,
        minDur: 1.40,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const envW = u < 0.18 ? quintic(u / 0.18) : u > 0.82 ? quintic((1 - u) / 0.18) : 1;
          if (envW > 0.85) state.wavedOff = true;
          const sw = Math.sin(u * Math.PI * 5) * 0.055 * envW;

          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(bodyLocalToWorld(world, rig, 0.12 + sw, 0.35, 0.27), envW), {
            d1: [sw * 3, 0.95, 0.15], d2: [0, 0, 1], preset: envW > 0.2 ? 'open_palm' : 'relaxed', deskClearance: 0.08, hl: 0.032,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(bodyLocalToWorld(world, rig, -0.12 + sw, 0.35, 0.27), envW), {
            d1: [sw * 3, 0.95, 0.15], d2: [0, 0, 1], preset: envW > 0.2 ? 'open_palm' : 'relaxed', deskClearance: 0.08, hl: 0.032,
          });
          enforceTwoHandSeparation(P, 0.06);
          P.head.y += sw * 2.2;
          applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.24, shy: 0.4 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.wavedOff,
      commit({ addEffect, emitFact }) {
        addEffect('performed_polite_wave_off');
        emitFact('polite_wave_off_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // M63: `fallback_awkward_attempt` (笨拙比划半拍放弃 — Full-body standing)
  registry.register({
    id: 'fallback_awkward_attempt',
    category: 'fallback',
    zh: 'M63 笨拙试做半拍放弃（站上空地试着抬手提腿比划高难动作却晃了一下 → 不好意思挠后脑勺放弃）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.0,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.attempted = false;
    },
    breakdowns: [
      {
        id: 'B1_hesitant_half_pose_wobble',
        label: '中割1：犹犹豫豫抬臂提右脚试图摆架势，重心微晃赶紧落地',
        nominalDur: 1.05,
        minDur: 0.88,
        onEnter({ legIk }) {
          legIk.lockFoot('L', legIk.localToWorld(0.085, 0, 0, new V3()));
          legIk.unlockFoot('R');
        },
        drive({ world, rig, legIk, P, state }, u) {
          const tryW = bell(u, 0.8);
          const wob = u > 0.35 && u < 0.78 ? Math.sin(u * Math.PI * 10) * 0.065 : 0;
          if (tryW > 0.75) state.attempted = true;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: 0.06 * tryW + wob * 0.4,
            bobY: -0.06 * tryW,
            baseYaw: state.baseYaw,
            torsoRoll: wob * 1.6,
          });
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.10, 0.14 * tryW, 0.08 * tryW, new V3()));
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.28, 0.36 * tryW, 0.14), { preset: 'splay_wide', hl: 0.04 });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.28, 0.40 * tryW, 0.14), { preset: 'splay_wide', hl: 0.04 });
        },
        onExit({ legIk, state }) {
          legIk.lockFoot('R', legIk.localToWorld(-0.085, 0, 0, new V3()));
          legIk.rootPos.copy(state.baseRoot);
        },
      },
      {
        id: 'B2_shy_head_scratch_give_up',
        label: '中割2：双脚站回地面，右手不好意思地摸后脑勺歪头浅笑放弃',
        nominalDur: 1.05,
        minDur: 0.88,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const w = bell(u, 0.65);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, { baseYaw: state.baseYaw });
          P.head.z += 0.11 * w;
          const occiput = rig.headWorld(new V3(-0.148, -0.028, 0.038));
          const scratch = Math.sin(u * Math.PI * 5) * 0.015 * w;
          occiput.y += scratch;

          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.195, -0.03, 0.04).lerp(occiput, w), {
            preset: 'cheek_heart', elbowSpread: 0.82, elbowDown: -0.20, allowFaceSurface: true, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.195, -0.03, 0.04), { preset: 'relaxed', hl: 0.05 });
          applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.26, shy: 0.55 });
        },
        onExit({ world, legIk, P, rig, state }) {
          resetStandingNeutral(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.attempted,
      commit({ addEffect, emitFact }) {
        addEffect('performed_awkward_attempt_giveup');
        emitFact('awkward_attempt_completed');
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) resetStandingNeutral(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // M64: `fallback_cold_stare_refuse` (停笔冷盯拒演：应对低俗骚扰点单)
  registry.register({
    id: 'fallback_cold_stare_refuse',
    category: 'fallback',
    zh: 'M64 停笔冷盯拒演（面对越界低俗点单：写字右手骤然悬空定死，仅眼珠与头缓慢抬起死冷锁住屏幕）',
    capabilities: ['armsAndWrists', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.R', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.0,
    onEntry({ P, state }) {
      state.freezeR = P.R.pos.clone().add(new V3(0, 0.018, 0));
      state.hadPen = P.penHeld > 0.5;
      state.stared = false;
    },
    breakdowns: [
      {
        id: 'B1_dead_pen_hover_and_cold_lock',
        label: '中割1：笔尖死死悬停半空不动，无笑意冷眼直视镜头1.8秒',
        nominalDur: 1.95,
        minDur: 1.65,
        drive(ctx, u) {
          const { rig, P, perf, state } = ctx;
          state.stared = true;
          P.R.pos.copy(state.freezeR);
          if (state.hadPen) { P.R.grip = 'pen'; P.R.eff = 'pen'; P.penHeld = 1; }
          P.still = 0.94;
          P.breath = 0.08;
          P.blink = false;

          const cam = perf?.env?.camPos?.() || new V3(0, 1.45, 1.55);
          P.gaze.copy(cam);
          P.fixate = 'lock';
          // Eyes snap up immediately; head lifts slightly slower with cold menace!
          P.headFollow = u < 0.25 ? 0.25 + 0.55 * quintic(u / 0.25) : 0.82;
          for (const k in P.expr) P.expr[k] = 0;
          rig.setMorph('Momo_EYELID_Aloof_L', 0.48 * bell(u, 0.4));
          rig.setMorph('Momo_EYELID_Aloof_R', 0.48 * bell(u, 0.4));
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.stared,
      commit({ addEffect, emitFact }) {
        addEffect('performed_cold_stare_refuse');
        emitFact('cold_stare_refuse_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });
}
