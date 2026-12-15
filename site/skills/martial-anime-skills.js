// Category 2 (M12–M21): Martial Arts, Combat & Anime Chuunibyou Segmented Skills (`site/skills/martial-anime-skills.js`)
//   M12 `shadow_boxing_combo` (空气打拳 / 组合拳)
//   M13 `tai_chi_cloud_hands` (太极推手 / 云手)
//   M14 `lightning_five_whips` (闪电五连鞭)
//   M15 `wing_chun_chain_punch` (咏春寸拳 / 日字冲拳)
//   M16 `kamehameha_beam` (龟派气功 / 蓄力发波)
//   M17 `ultraman_spacium_ray` (奥特曼十字光线)
//   M18 `naruto_hand_seals` (火影六印连结)
//   M19 `iaido_draw_slash` (拔刀斩 / 居合)
//   M20 `jojo_pose` (JoJo立 / 遮面中二定格)
//   M21 `martial_salute` (抱拳拱手礼)
import * as THREE from 'three';
import {
  anticipationDriveSettle,
  applyPerformanceMood,
  applyStandingGroove,
  bell,
  bodyLocalToWorld,
  getBodyLandmarks,
  clamp,
  clearPerformanceMood,
  enforceTwoHandSeparation,
  mix,
  quintic,
  setSafeHandTarget,
} from './gesture-rhythm-lib.js';

const V3 = THREE.Vector3;

function resetStandingClean(world, legIk, P, rig, baseRoot, baseYaw, standY) {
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

export function registerMartialAnimeSkills(registry) {
  // ===========================================================================
  // M12: `shadow_boxing_combo` (空气打拳 / 四连击组合拳)
  // ===========================================================================
  registry.register({
    id: 'shadow_boxing_combo',
    category: 'martial_anime',
    zh: 'M12 空气组合拳（正架抱架 → 刺拳+转髋后手直拳 → 下潜摇闪接平勾拳+上勾拳 → 收架）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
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
      state.maxPunchExtM = 0;
    },
    breakdowns: [
      {
        id: 'B1_orthodox_stance',
        label: '中割1：前后分腿进入拳击护腮正架',
        nominalDur: 0.44,
        minDur: 0.36,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.11, k), bell(u) * 0.02, 0.13 * k, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.11, k), 0, -0.12 * k, new V3()));
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.048 * k, yawOffset: -0.32 * k, baseYaw: state.baseYaw, torsoPitch: 0.09 * k,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.11, 0.39, 0.24), { preset: 'fist', elbowSpread: 0.28, hl: 0.032 });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.11, 0.37, 0.17), { preset: 'fist', elbowSpread: 0.28, hl: 0.032 });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.12 });
        },
        onExit({ legIk }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_jab_cross_one_two',
        label: '中割2：前手刺拳破防 + 拧跟转髋后手重直拳（1-2连击）',
        nominalDur: 0.84,
        minDur: 0.72,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const jabW = u < 0.48 ? bell(u / 0.48, 0.8) : 0;
          const crossW = u >= 0.42 ? bell((u - 0.42) / 0.58, 0.8) : 0;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.052,
            surgeZ: 0.04 * jabW + 0.06 * crossW,
            yawOffset: -0.32 - 0.10 * jabW + 0.44 * crossW,
            baseYaw: state.baseYaw,
            torsoPitch: 0.10 + 0.05 * crossW,
            torsoYaw: -0.14 * jabW + 0.24 * crossW,
          });
          legIk.feet.R.pitch = -0.22 * crossW;

          const zL = 0.24 + 0.175 * jabW;
          const zR = 0.17 + 0.235 * crossW;
          state.maxPunchExtM = Math.max(state.maxPunchExtM, zL, zR);

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.11, 0.03, jabW), 0.39 + 0.02 * jabW, zL), {
            d1: [0, 0.15, 0.98], d2: [0, -1, 0], preset: 'fist', elbowSpread: 0.32 + 0.22 * jabW, hl: 0.024,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.11, -0.02, crossW), 0.37 + 0.03 * crossW, zR), {
            d1: [0, 0.15, 0.98], d2: [0, -1, 0], preset: 'fist', elbowSpread: 0.32 + 0.24 * crossW, hl: 0.024,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.10 });
        },
      },
      {
        id: 'B3_weave_hook_uppercut_exit',
        label: '中割3：潜闪蓄力 → 平抬肘左勾拳 + 蹬腿右上勾拳 → 收步站直',
        nominalDur: 1.15,
        minDur: 0.98,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const dipW = u < 0.32 ? bell(u / 0.32) : 0;
          const hookW = u >= 0.24 && u < 0.62 ? bell((u - 0.24) / 0.38, 0.85) : 0;
          const upperW = u >= 0.54 && u < 0.86 ? bell((u - 0.54) / 0.32, 0.85) : 0;
          const rk = u >= 0.80 ? quintic((u - 0.80) / 0.20) : 0;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: 0.07 * dipW - 0.05 * hookW,
            bobY: (-0.05 - 0.10 * dipW + 0.035 * upperW) * (1 - rk),
            yawOffset: mix(-0.32 - 0.25 * dipW + 0.38 * hookW + 0.24 * upperW, 0, rk),
            baseYaw: state.baseYaw,
            torsoPitch: mix(0.10 + 0.14 * dipW - 0.06 * upperW, 0.03, rk),
          });
          legIk.feet.R.pitch = 0;
          if (rk > 0) {
            legIk.unlockFoot('L');
            legIk.unlockFoot('R');
            legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), rk);
            legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), rk);
          }

          // Lead hook arcs horizontally with elevated outer elbow
          const lPos = rk > 0
            ? bodyLocalToWorld(world, rig, mix(0.11, 0.195, rk), mix(0.38, -0.03, rk), mix(0.22, 0.04, rk))
            : bodyLocalToWorld(world, rig, mix(0.14, -0.05, hookW), 0.39, 0.24 + 0.12 * hookW);
          // Rear uppercut drives upward from waist to chin height
          const rPos = rk > 0
            ? bodyLocalToWorld(world, rig, mix(-0.11, -0.195, rk), mix(0.37, -0.03, rk), mix(0.18, 0.04, rk))
            : bodyLocalToWorld(world, rig, mix(-0.11, -0.03, upperW), 0.35 - 0.10 * dipW + 0.12 * upperW, 0.18 + 0.16 * upperW);

          setSafeHandTarget(world, rig, P, 'L', lPos, {
            d1: [-0.7 * hookW, 0.9 - 0.6 * hookW, 0.35],
            preset: rk > 0.3 ? 'relaxed' : 'fist',
            elbowSpread: 0.32 + 0.55 * hookW,
            elbowDown: -0.68 + 0.52 * hookW,
            hl: 0.026,
          });
          setSafeHandTarget(world, rig, P, 'R', rPos, {
            d1: [0, 0.96, 0.20],
            d2: [0, 0.1, -0.98],
            preset: rk > 0.3 ? 'relaxed' : 'fist',
            elbowSpread: 0.32,
            hl: 0.026,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.14 });
        },
        onExit({ world, legIk, P, rig, state }) {
          resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.maxPunchExtM >= 0.36,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_shadow_boxing');
        emitFact('shadow_boxing_completed', { maxReachZ: Number(state.maxPunchExtM.toFixed(3)) });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M13: `tai_chi_cloud_hands` (太极推手 / 云手)
  // ===========================================================================
  registry.register({
    id: 'tai_chi_cloud_hands',
    category: 'martial_anime',
    zh: 'M13 太极云手推手（起势沉气开步 → 左右缠丝重心平移阴阳云手 → 双按收势）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 7.5,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.variant = args?.variant || 'normal';
      state.cloudArcSpan = 0;
    },
    breakdowns: [
      {
        id: 'B1_qishi_sink_breath',
        label: '中割1：开步起势双掌平举沉肩坠肘屈膝落胯',
        nominalDur: 0.78,
        minDur: 0.65,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.165, k), u < 0.45 ? bell(u / 0.45) * 0.025 : 0, 0, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.165, k), 0, 0, new V3()));

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.095 * quintic(Math.max(0, (u - 0.25) / 0.75)),
            baseYaw: state.baseYaw,
            torsoPitch: 0.03,
          });
          const liftY = u < 0.5 ? mix(-0.02, 0.36, quintic(u * 2)) : mix(0.36, 0.26, quintic((u - 0.5) * 2));
          const fwdZ = mix(0.05, 0.28, bell(u, 0.6));
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.16, liftY, fwdZ), {
            d1: [0, 0.15, 0.98], d2: [0, -1, 0], preset: 'martial_palm', elbowSpread: 0.46, hl: 0.06,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.16, liftY, fwdZ), {
            d1: [0, 0.15, 0.98], d2: [0, -1, 0], preset: 'martial_palm', elbowSpread: 0.46, hl: 0.06,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.12 });
        },
        onExit({ legIk }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_silk_reeling_cloud_circles',
        label: '中割2：太极云手虚实转换，视线随上掤掌绵延划圆',
        nominalDur: 2.05,
        minDur: 1.75,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          const th = u * Math.PI * 2.0; // Full smooth left -> right -> center Yin-Yang cycle
          const shiftX = Math.sin(th) * 0.115 * intensity;
          state.cloudArcSpan = Math.max(state.cloudArcSpan, Math.abs(shiftX) * 2);

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: shiftX,
            bobY: -0.105 - 0.02 * Math.cos(th * 2),
            yawOffset: -0.24 * Math.sin(th),
            baseYaw: state.baseYaw,
            torsoPitch: 0.04,
            torsoYaw: -0.16 * Math.sin(th),
          });

          const pL = bodyLocalToWorld(
            world, rig,
            0.08 + 0.15 * Math.sin(th),
            0.28 + 0.11 * Math.cos(th),
            0.27 + 0.04 * Math.sin(th + 0.8),
          );
          const pR = bodyLocalToWorld(
            world, rig,
            -0.08 + 0.15 * Math.sin(th),
            0.28 - 0.11 * Math.cos(th),
            0.25 - 0.04 * Math.sin(th + 0.8),
          );
          setSafeHandTarget(world, rig, P, 'L', pL, {
            d1: [-0.3, 0.7, 0.6],
            d2: [0, Math.cos(th) > 0 ? 0.2 : -0.85, Math.cos(th) > 0 ? 0.95 : 0.3],
            preset: 'martial_palm',
            elbowSpread: 0.56,
            hl: 0.065,
          });
          setSafeHandTarget(world, rig, P, 'R', pR, {
            d1: [0.3, 0.7, 0.6],
            d2: [0, -Math.cos(th) > 0 ? 0.2 : -0.85, -Math.cos(th) > 0 ? 0.95 : 0.3],
            preset: 'martial_palm',
            elbowSpread: 0.56,
            hl: 0.065,
          });
          enforceTwoHandSeparation(P, 0.055);
          const leadHand = Math.cos(th) >= 0 ? P.L.pos : P.R.pos;
          applyPerformanceMood(ctx, u, {
            variant: state.variant,
            normalSmile: 0.14,
            focusTarget: state.variant === 'anomaly' ? null : leadHand,
          });
        },
      },
      {
        id: 'B3_double_push_and_close',
        label: '中割3：双按蓄发前推，并步收势回正',
        nominalDur: 0.92,
        minDur: 0.78,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const pushW = u < 0.62 ? bell(u / 0.62, 0.85) : 0;
          const rk = u >= 0.60 ? quintic((u - 0.60) / 0.40) : 0;
          if (rk > 0) {
            legIk.unlockFoot('L');
            legIk.unlockFoot('R');
            legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), rk);
            legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), rk);
          }
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.095 * (1 - rk),
            surgeZ: 0.045 * pushW,
            baseYaw: state.baseYaw,
            torsoPitch: 0.04 + 0.04 * pushW,
          });
          const zPush = rk > 0 ? mix(0.24, 0.04, rk) : 0.22 + 0.15 * pushW;
          const yPush = rk > 0 ? mix(0.28, -0.03, rk) : 0.30;
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.13, 0.195, rk), yPush, zPush), {
            d1: [0, 0.92, 0.3], d2: [0, 0, 1], preset: rk > 0.4 ? 'relaxed' : 'martial_palm', hl: 0.055,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.13, -0.195, rk), yPush, zPush), {
            d1: [0, 0.92, 0.3], d2: [0, 0, 1], preset: rk > 0.4 ? 'relaxed' : 'martial_palm', hl: 0.055,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.18 });
        },
        onExit({ world, legIk, P, rig, state }) {
          resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.cloudArcSpan >= 0.16,
      commit({ addEffect, emitFact }) {
        addEffect('performed_tai_chi');
        emitFact('tai_chi_completed');
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M14: `lightning_five_whips` (闪电五连鞭)
  // ===========================================================================
  registry.register({
    id: 'lightning_five_whips',
    category: 'martial_anime',
    zh: 'M14 闪电五连鞭（接化发圆弧起手 → 五记松活弹抖拧腰甩鞭连击 → 亮掌点到为止收势）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 7.0,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.variant = args?.variant || 'normal';
      state.whipCount = 0;
    },
    breakdowns: [
      {
        id: 'B1_jie_hua_fa_parry',
        label: '中割1：开步接化发圆弧捋带蓄势',
        nominalDur: 0.62,
        minDur: 0.52,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.155, k), bell(u) * 0.025, 0.06 * k, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.155, k), 0, -0.06 * k, new V3()));
          const arc = Math.sin(u * Math.PI);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.08 * k, yawOffset: -0.28 * arc, baseYaw: state.baseYaw, torsoPitch: 0.08 * k,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.18 - 0.12 * arc, 0.34, 0.24), {
            preset: 'martial_palm', elbowSpread: 0.62, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.22 + 0.08 * arc, 0.28, 0.20), {
            preset: 'martial_palm', elbowSpread: 0.62, hl: 0.04,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.16 });
        },
        onExit({ legIk }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_five_elastic_whips',
        label: '中割2：连续五记拧腰抖肩松活弹抖闪电甩鞭（五连鞭）',
        nominalDur: 1.85,
        minDur: 1.60,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          const scaled = clamp(u * 5.0, 0, 4.999);
          const idx = Math.floor(scaled);
          const su = scaled - idx;
          state.whipCount = idx + 1;

          const dir = idx % 2 === 0 ? 1 : -1;
          const whip = anticipationDriveSettle(su, { ant: 0.18, antEnd: 0.22, peakAt: 0.68, over: 0.12 });
          // Elastic tremor ("松活弹抖") right after whip peak
          const tremor = su > 0.55 ? Math.sin((su - 0.55) * Math.PI * 6) * 0.028 * (1 - su) : 0;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: 0.095 * dir * whip * intensity,
            bobY: -0.075 - 0.055 * Math.abs(whip),
            yawOffset: (0.42 * dir * whip + tremor * 2.5) * intensity,
            baseYaw: state.baseYaw,
            torsoPitch: 0.08 + 0.05 * Math.abs(whip),
            torsoRoll: -0.14 * dir * whip,
            torsoYaw: 0.22 * dir * whip,
          });
          legIk.feet.L.pitch = dir < 0 ? -0.18 * Math.max(0, whip) : 0;
          legIk.feet.R.pitch = dir > 0 ? -0.18 * Math.max(0, whip) : 0;

          if (dir > 0) {
            // Right whip lashes out wide & forward while left guards rib
            setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(0.05, -0.34, clamp(whip, 0, 1)) + tremor, 0.36 + 0.05 * whip, 0.22 + 0.14 * bell(su)), {
              d1: [-0.75, 0.35, 0.5], preset: 'splay_wide', elbowSpread: 0.78, hl: 0.022,
            });
            setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.18, 0.25, 0.18), {
              preset: 'martial_palm', elbowSpread: 0.45, hl: 0.03,
            });
          } else {
            // Left whip lashes out wide & forward
            setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(-0.05, 0.34, clamp(whip, 0, 1)) + tremor, 0.36 + 0.05 * whip, 0.22 + 0.14 * bell(su)), {
              d1: [0.75, 0.35, 0.5], preset: 'splay_wide', elbowSpread: 0.78, hl: 0.022,
            });
            setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.18, 0.25, 0.18), {
              preset: 'martial_palm', elbowSpread: 0.45, hl: 0.03,
            });
          }
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.18 });
        },
      },
      {
        id: 'B3_point_stop_pose',
        label: '中割3：竖食指「点到为止」亮架收步还原',
        nominalDur: 0.68,
        minDur: 0.56,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const rk = u > 0.55 ? quintic((u - 0.55) / 0.45) : 0;
          legIk.feet.L.pitch = 0;
          legIk.feet.R.pitch = 0;
          if (rk > 0) {
            legIk.unlockFoot('L');
            legIk.unlockFoot('R');
            legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), rk);
            legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), rk);
          }
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.05 * (1 - rk), baseYaw: state.baseYaw,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.10, -0.195, rk), mix(0.40, -0.03, rk), mix(0.28, 0.04, rk)), {
            d1: [0, 0.96, 0.2], preset: rk > 0.4 ? 'relaxed' : 'num_1', hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.16, 0.195, rk), mix(0.20, -0.03, rk), mix(0.14, 0.04, rk)), {
            preset: rk > 0.4 ? 'relaxed' : 'martial_palm', hl: 0.045,
          });
          P.head.x += 0.06 * bell(u);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.22 });
        },
        onExit({ world, legIk, P, rig, state }) {
          resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.whipCount >= 5,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_lightning_five_whips');
        emitFact('lightning_five_whips_completed', { whips: state.whipCount });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M15: `wing_chun_chain_punch` (咏春寸拳 / 日字冲拳 — Seated L1 two-handed)
  // ===========================================================================
  registry.register({
    id: 'wing_chun_chain_punch',
    category: 'martial_anime',
    zh: 'M15 咏春连环日字冲拳（问手护手中线起桥 → 内收肘六连发滚轮交替立拳 → 收拳）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.5,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.punches = 0;
    },
    breakdowns: [
      {
        id: 'B1_man_sao_wu_sao',
        label: '中割1：咏春问手与护手夹肘守中线起势',
        nominalDur: 0.45,
        minDur: 0.36,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(u);
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(bodyLocalToWorld(world, rig, 0.035, 0.33, 0.32), k), {
            d1: [0, 0.42, 0.90], d2: [-1, 0, 0], preset: 'martial_palm', elbowSpread: 0.24, deskClearance: 0.08, hl: 0.035,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(bodyLocalToWorld(world, rig, -0.04, 0.30, 0.21), k), {
            d1: [0, 0.55, 0.82], d2: [1, 0, 0], preset: 'martial_palm', elbowSpread: 0.24, deskClearance: 0.08, hl: 0.035,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.08 });
        },
      },
      {
        id: 'B2_six_vertical_chain_punches',
        label: '中割2：中线滚轮交替六连环日字冲拳 + 寸劲定格',
        nominalDur: 1.38,
        minDur: 1.18,
        drive(ctx, u) {
          const { world, rig, P, state, intensity = 1 } = ctx;
          const ph = u * Math.PI * 6.0; // 6 crisp rolling punches!
          state.punches = Math.ceil(u * 6);
          const s = Math.sin(ph);
          const c = Math.cos(ph);

          // Rolling wheel trajectory in Y-Z sagittal plane along centerline (separated by 5.5cm laterally so zero collision!)
          const zL = 0.28 + 0.105 * s * intensity;
          const yL = 0.34 + 0.035 * c;
          const zR = 0.28 - 0.105 * s * intensity;
          const yR = 0.34 - 0.035 * c;

          // Vertical fist (`日字立拳`): fingers curled, palm facing inward (`d2 = [-1,0,0]` for L, `[+1,0,0]` for R)
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.034, yL, zL), {
            d1: [0, 0.12, 0.99], d2: [-1, 0, 0], preset: 'fist', elbowSpread: 0.25, deskClearance: 0.09, hl: 0.020,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.034, yR, zR), {
            d1: [0, 0.12, 0.99], d2: [1, 0, 0], preset: 'fist', elbowSpread: 0.25, deskClearance: 0.09, hl: 0.020,
          });
          enforceTwoHandSeparation(P, 0.052);
          P.lean.y = state.startLean.y + 0.045 * s;
          P.lean.x = state.startLean.x + 0.03;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.06 });
        },
      },
      {
        id: 'B3_retract_to_desk',
        label: '中割3：收拳吐气落回桌面',
        nominalDur: 0.42,
        minDur: 0.34,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(u);
          P.lean.lerp(state.startLean, k);
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, k), { preset: 'relaxed', hl: 0.05 });
          setSafeHandTarget(world, rig, P, 'R', P.R.pos.clone().lerp(state.startR, k), { preset: 'relaxed', hl: 0.05 });
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.18 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.punches >= 5,
      commit({ addEffect, emitFact }) {
        addEffect('performed_wing_chun');
        emitFact('wing_chun_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M16: `kamehameha_beam` (龟派气功 / 蓄力发波)
  // ===========================================================================
  registry.register({
    id: 'kamehameha_beam',
    category: 'martial_anime',
    zh: 'M16 龟派气功（开步侧身双手收右腰花萼合掌蓄气震颤 → 拧身弓步双掌向前爆发推出气波）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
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
      state.beamThrustZ = 0;
    },
    breakdowns: [
      {
        id: 'B1_calyx_charge_right_hip',
        label: '中割1：侧身沉马步，双掌花萼状收于右腰侧蓄力微颤',
        nominalDur: 0.96,
        minDur: 0.80,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(Math.min(1, u * 1.4));
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.24, k), u < 0.35 ? bell(u / 0.35) * 0.025 : 0, 0.11 * k, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.24, k), 0, -0.11 * k, new V3()));

          const tremor = u > 0.45 ? Math.sin(u * Math.PI * 16) * 0.008 : 0;
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: -0.06 * k,
            bobY: -0.211 * k,
            yawOffset: -0.26 * k,
            baseYaw: state.baseYaw,
            torsoPitch: 0.11 * k,
            torsoYaw: -0.14 * k,
          });
          // Cupped calyx hands at right waist (safely clear of hip/ribs!)
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, -0.14 + tremor, 0.158, 0.202), {
            d1: [-0.2, 0.35, 0.90], d2: [0, -1, 0.15], preset: 'cup', elbowSpread: 0.55, hl: 0.032,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.20 - tremor, 0.070, 0.195), {
            d1: [-0.2, 0.35, 0.90], d2: [0, 1, 0.15], preset: 'cup', elbowSpread: 0.55, hl: 0.032,
          });
          enforceTwoHandSeparation(P, 0.048);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.08 });
        },
        onExit({ legIk }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_beam_blast_forward',
        label: '中割2：猛拧腰胯正对镜头，双掌根合并向前爆发推射气波',
        nominalDur: 0.90,
        minDur: 0.76,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          const blast = clamp(anticipationDriveSettle(u, { ant: 0.08, antEnd: 0.14, peakAt: 0.48, over: 0.05 }), -0.1, 1.06);
          const recoil = u > 0.48 ? Math.sin(u * Math.PI * 14) * 0.007 * (1 - u) : 0;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: mix(-0.06, 0.03, blast),
            bobY: -0.211,
            surgeZ: 0.075 * blast,
            yawOffset: mix(-0.26, 0.04, blast),
            baseYaw: state.baseYaw,
            torsoPitch: 0.14,
          });
          const zExt = mix(0.18, 0.445 * clamp(intensity, 0.8, 1.08), blast) + recoil;
          state.beamThrustZ = Math.max(state.beamThrustZ, zExt);

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(-0.14, 0.052, blast), mix(0.158, 0.29, blast), zExt), {
            d1: [0.35, 0.88, 0.25], d2: [0, 0, 1], preset: 'splay_wide', elbowSpread: 0.62, hl: 0.024,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.20, -0.052, blast), mix(0.07, 0.25, blast), zExt), {
            d1: [-0.35, 0.88, 0.25], d2: [0, 0, 1], preset: 'splay_wide', elbowSpread: 0.62, hl: 0.024,
          });
          enforceTwoHandSeparation(P, 0.050);
          if (state.variant !== 'anomaly') P.mouth = 0.32 * bell(u);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.10 });
        },
      },
      {
        id: 'B3_recover_stand',
        label: '中割3：收气落手并步恢复自然站立',
        nominalDur: 1.04,
        minDur: 0.90,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          P.mouth = 0;
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), k);
          legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), k);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, { swayX: 0.06 * bell(u), bobY: -0.211 * (1 - k), baseYaw: state.baseYaw });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.04, 0.195, k), mix(0.34, -0.03, k), mix(0.35, 0.04, k)), {
            preset: 'relaxed', hl: 0.05,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.04, -0.195, k), mix(0.33, -0.03, k), mix(0.35, 0.04, k)), {
            preset: 'relaxed', hl: 0.05,
          });
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.22, shy: 0.3 });
        },
        onExit({ world, legIk, P, rig, state }) {
          P.mouth = 0;
          resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.beamThrustZ >= 0.34,
      commit({ addEffect, emitFact }) {
        addEffect('performed_kamehameha');
        emitFact('kamehameha_completed');
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      P.mouth = 0;
      if (state.baseRoot) resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M17: `ultraman_spacium_ray` (奥特曼斯派修姆十字光线 — Seated L1 two-handed)
  // ===========================================================================
  registry.register({
    id: 'ultraman_spacium_ray',
    category: 'martial_anime',
    zh: 'M17 奥特曼十字光线（双掌外展扩胸聚能 → 胸前右竖左横精准无穿模十字交叉定格 → 收手）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.0,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.crossFormed = false;
    },
    breakdowns: [
      {
        id: 'B1_wide_gather_arc',
        label: '中割1：双掌手刀向两侧大弧度展开蓄能',
        nominalDur: 0.36,
        minDur: 0.30,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          rig._allowWideSeatedArm = true;
          const k = quintic(u);
          P.lean.x = state.startLean.x - 0.05 * k;
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(bodyLocalToWorld(world, rig, 0.32, 0.36, 0.19), k), {
            d1: [0.35, 0.90, 0.2], d2: [-1, 0, 0.2], preset: 'martial_palm', elbowSpread: 0.72, deskClearance: 0.10, hl: 0.036,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(bodyLocalToWorld(world, rig, -0.32, 0.36, 0.19), k), {
            d1: [-0.35, 0.90, 0.2], d2: [1, 0, 0.2], preset: 'martial_palm', elbowSpread: 0.72, deskClearance: 0.10, hl: 0.036,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.12 });
        },
      },
      {
        id: 'B2_spacium_cross_hold',
        label: '中割2：右臂竖直手刀 + 左臂水平横搭右小臂成标准斯派修姆「+」十字定格',
        nominalDur: 1.25,
        minDur: 1.05,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          rig._allowWideSeatedArm = true;
          const { chestPos } = getBodyLandmarks(world, rig);
          const k = quintic(Math.min(1, u * 3.2));
          if (k > 0.82) state.crossFormed = true;
          P.lean.x = state.startLean.x - 0.03;

          // True Ultraman '+' Spacium Cross anchored to chestPos:
          // Right forearm vertical (elbow down-inward -> wrist at chestY + 0.07, fingers straight UP [0, 1, 0])
          // Left forearm horizontal (left elbow raised level with chestY - 0.02 -> left wrist across midline touching right inner wrist, fingers pointing RIGHT [-1, 0, 0])!
          const gatherR = bodyLocalToWorld(world, rig, -0.32, 0.36, 0.19);
          const gatherL = bodyLocalToWorld(world, rig, 0.32, 0.36, 0.19);
          const crossR = chestPos.clone().add(new V3(-0.055, 0.065, 0.225));
          const crossL = chestPos.clone().add(new V3(-0.015, -0.022, 0.205));

          setSafeHandTarget(world, rig, P, 'R', gatherR.lerp(crossR, k), {
            d1: [0, 1, 0],
            d2: [1, 0, 0],
            preset: 'martial_palm',
            elbowSpread: 0.18,
            elbowDown: -0.92,
            deskClearance: 0.10,
            hl: 0.022,
          });
          setSafeHandTarget(world, rig, P, 'L', gatherL.lerp(crossL, k), {
            d1: [-1, 0, 0],
            d2: [0, -1, 0],
            preset: 'martial_palm',
            elbowSpread: 0.95,
            elbowDown: -0.04,
            deskClearance: 0.09,
            hl: 0.022,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.10 });
        },
      },
      {
        id: 'B3_lower_to_desk',
        label: '中割3：收掉十字手势平顺回落',
        nominalDur: 0.44,
        minDur: 0.36,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(u);
          P.lean.lerp(state.startLean, k);
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, k), { preset: 'relaxed', hl: 0.05 });
          setSafeHandTarget(world, rig, P, 'R', P.R.pos.clone().lerp(state.startR, k), { preset: 'relaxed', hl: 0.05 });
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.20, shy: 0.25 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.crossFormed,
      commit({ addEffect, emitFact }) {
        addEffect('performed_ultraman_ray');
        emitFact('ultraman_ray_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M18: `naruto_hand_seals` (火影结印 · 六印连结 — Seated L1 two-handed)
  // ===========================================================================
  registry.register({
    id: 'naruto_hand_seals',
    category: 'martial_anime',
    zh: 'M18 火影结印（30指关节驱动子→丑→寅→巳→午→未六组手印高速拍合顿点 + 立印定格）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 6.0,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.sealsVisited = new Set();
    },
    breakdowns: [
      {
        id: 'B1_clap_into_seal_position',
        label: '中割1：双手在胸前拍合起印',
        nominalDur: 0.36,
        minDur: 0.30,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(u);
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(bodyLocalToWorld(world, rig, 0.025, 0.34, 0.26), k), {
            d1: [0, 0.94, 0.25], d2: [-1, 0, 0.1], preset: 'open_palm', elbowSpread: 0.65, deskClearance: 0.09, hl: 0.032,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(bodyLocalToWorld(world, rig, -0.025, 0.34, 0.26), k), {
            d1: [0, 0.94, 0.25], d2: [1, 0, 0.1], preset: 'open_palm', elbowSpread: 0.65, deskClearance: 0.09, hl: 0.032,
          });
          enforceTwoHandSeparation(P, 0.040);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.05 });
        },
      },
      {
        id: 'B2_six_shinobi_seals_chain',
        label: '中割2：子→丑→寅→巳→午→未六组忍者手印高速切换顿点',
        nominalDur: 1.68,
        minDur: 1.44,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const SEALS = [
            { name: 'seal_ne',      d1L: [0, 0.96, 0.2],  d1R: [0, 0.85, 0.4],  dy: 0.0 },
            { name: 'seal_ushi',    d1L: [-0.8, 0.3, 0.4],d1R: [0, 0.96, 0.2],  dy: -0.012 },
            { name: 'seal_tora',    d1L: [0, 0.98, 0.15], d1R: [0, 0.98, 0.15], dy: 0.014 },
            { name: 'seal_mi',      d1L: [-0.2, 0.8, 0.5],d1R: [0.2, 0.8, 0.5], dy: -0.008 },
            { name: 'seal_uma',     d1L: [-0.35, 0.9, 0.2],d1R:[0.35, 0.9, 0.2],dy: 0.010 },
            { name: 'seal_hitsuji', d1L: [0, 0.98, 0.15], d1R: [0, 0.98, 0.15], dy: 0.018 },
          ];
          const scaled = clamp(u * SEALS.length, 0, SEALS.length - 0.001);
          const idx = Math.floor(scaled);
          const su = scaled - idx;
          const seal = SEALS[idx];
          state.sealsVisited.add(seal.name);

          // Crisp micro-separation pop (`+2.2cm` at seal transition `su < 0.22`, snapping tight for `su >= 0.22`)!
          const pop = su < 0.25 ? Math.sin((su / 0.25) * Math.PI) * 0.024 : 0;
          const sep = 0.022 + pop;

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, sep, 0.34 + seal.dy, 0.26), {
            d1: seal.d1L, d2: [-0.95, 0, 0.25], preset: seal.name, elbowSpread: 0.68, deskClearance: 0.09, hl: 0.020,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -sep, 0.34 + seal.dy, 0.255), {
            d1: seal.d1R, d2: [0.95, 0, 0.25], preset: seal.name, elbowSpread: 0.68, deskClearance: 0.09, hl: 0.020,
          });
          enforceTwoHandSeparation(P, 0.038);
          P.head.x += 0.05; // Focused ninja chin tuck
          P.expr.angry = 0.08;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.04 });
        },
      },
      {
        id: 'B3_final_jutsu_hold_and_release',
        label: '中割3：剑指结印定格半秒后平顺落回桌面',
        nominalDur: 0.56,
        minDur: 0.46,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = u < 0.35 ? 0 : quintic((u - 0.35) / 0.65);
          P.expr.angry = 0;
          P.lean.lerp(state.startLean, k);
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, k), {
            preset: k > 0.3 ? 'relaxed' : 'seal_hitsuji', hl: 0.045,
          });
          setSafeHandTarget(world, rig, P, 'R', P.R.pos.clone().lerp(state.startR, k), {
            preset: k > 0.3 ? 'relaxed' : 'seal_hitsuji', hl: 0.045,
          });
          if (k < 0.2) enforceTwoHandSeparation(P, 0.038);
          applyPerformanceMood(ctx, 1 - k, { variant: state.variant, normalSmile: 0.20, shy: 0.25 });
        },
        onExit({ rig, P }) {
          P.expr.angry = 0;
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.sealsVisited.size >= 5,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_naruto_seals');
        emitFact('naruto_seals_completed', { distinctSeals: state.sealsVisited.size });
      },
    },
    cleanup({ rig, P }) {
      P.expr.angry = 0;
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M19: `iaido_draw_slash` (拔刀斩 / 居合)
  // ===========================================================================
  registry.register({
    id: 'iaido_draw_slash',
    category: 'martial_anime',
    zh: 'M19 居合拔刀斩（沉胯侧身左手按鞘右手握柄屏息 → 闪电跨步斜上拔刀一闪 → 血振纳刀归鞘）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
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
      state.slashSpanM = 0;
      state.drawStartR = null;
    },
    breakdowns: [
      {
        id: 'B1_coil_at_scabbard',
        label: '中割1：沉身屏息，左手按左腰刀锷、右手跨胸握刀柄蓄势',
        nominalDur: 0.78,
        minDur: 0.65,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.14, k), 0, -0.06 * k, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.14, k), u < 0.4 ? bell(u / 0.4) * 0.02 : 0, 0.10 * k, new V3()));

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.125 * k,
            yawOffset: 0.36 * k,
            baseYaw: state.baseYaw,
            torsoPitch: 0.15 * k,
            torsoYaw: -0.18 * k,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.17, 0.12, 0.13), {
            preset: 'fist', elbowSpread: 0.42, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, 0.10, 0.16, 0.20), {
            preset: 'fist', elbowSpread: 0.48, hl: 0.04,
          });
          enforceTwoHandSeparation(P, 0.055);
          state.drawStartR = P.R.pos.clone();
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.04 });
        },
        onExit({ legIk }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_battou_flash_slash',
        label: '中割2：拧髋怒斩！右手沿斜上大圆弧疾速拔刀破空一闪',
        nominalDur: 0.54,
        minDur: 0.44,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const slash = clamp(anticipationDriveSettle(u, { ant: 0.05, antEnd: 0.12, peakAt: 0.62, over: 0.07 }), 0, 1.08);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.115,
            surgeZ: 0.075 * slash,
            yawOffset: mix(0.36, -0.34, slash),
            baseYaw: state.baseYaw,
            torsoPitch: mix(0.15, 0.06, slash),
            torsoYaw: mix(-0.18, 0.24, slash),
          });
          // Curved sweeping arc across front (`z = +0.36` at mid-stroke!) out to high right `(-0.33, +0.43, +0.18)`
          const midBulgeZ = 0.18 * Math.sin(Math.PI * clamp(u, 0, 1));
          const rPos = bodyLocalToWorld(
            world, rig,
            mix(0.10, -0.33, slash),
            mix(0.16, 0.43, slash),
            0.20 + midBulgeZ,
          );
          setSafeHandTarget(world, rig, P, 'R', rPos, {
            d1: [-0.75, 0.45, 0.45], d2: [0, -1, 0.1], preset: 'fist', elbowSpread: 0.76, hl: 0.020,
          });
          // Left hand pulls scabbard hip back (`鲤口切`)
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.17, 0.23, slash), 0.12, mix(0.13, -0.02, slash)), {
            preset: 'fist', elbowSpread: 0.48, hl: 0.03,
          });
          if (state.drawStartR) {
            state.slashSpanM = Math.max(state.slashSpanM, P.R.pos.distanceTo(state.drawStartR));
          }
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.04 });
        },
      },
      {
        id: 'B3_chiburi_noto_sheath',
        label: '中割3：手腕轻振甩血、缓推纳刀归鞘并收步站正',
        nominalDur: 0.88,
        minDur: 0.74,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const sheathK = u < 0.65 ? quintic(u / 0.65) : 1;
          const rk = u >= 0.62 ? quintic((u - 0.62) / 0.38) : 0;
          if (rk > 0) {
            legIk.unlockFoot('L');
            legIk.unlockFoot('R');
            legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), rk);
            legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), rk);
          }
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.115 * (1 - rk),
            yawOffset: mix(-0.34, 0, quintic(u)),
            baseYaw: state.baseYaw,
          });
          const rSheath = bodyLocalToWorld(world, rig, mix(-0.33, 0.08, sheathK), mix(0.43, 0.16, sheathK), 0.20);
          const rEnd = bodyLocalToWorld(world, rig, -0.195, -0.03, 0.04);
          setSafeHandTarget(world, rig, P, 'R', rSheath.lerp(rEnd, rk), {
            preset: rk > 0.3 ? 'relaxed' : 'fist', hl: 0.045,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.20, 0.195, rk), mix(0.12, -0.03, rk), mix(0.12, 0.04, rk)), {
            preset: rk > 0.3 ? 'relaxed' : 'fist', hl: 0.045,
          });
          enforceTwoHandSeparation(P, 0.05);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.16 });
        },
        onExit({ world, legIk, P, rig, state }) {
          resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.slashSpanM >= 0.35,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_iaido_slash');
        emitFact('iaido_slash_completed', { slashSpanM: Number(state.slashSpanM.toFixed(3)) });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M20: `jojo_pose` (JoJo立 / 遮面指缝露眼定格)
  // ===========================================================================
  registry.register({
    id: 'jojo_pose',
    category: 'martial_anime',
    zh: 'M20 JoJo立（旋身大步开架 → 顶胯侧倾反弓+左掌遮面指缝露眼+右臂斜伸张力定格 → 收势）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.0,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.variant = args?.variant || 'normal';
      state.maxTorsoRoll = 0;
    },
    breakdowns: [
      {
        id: 'B1_dramatic_flourish',
        label: '中割1：斜跨开步挥臂转身蓄势',
        nominalDur: 0.54,
        minDur: 0.45,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.165, k), bell(u) * 0.025, 0.09 * k, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.155, k), 0, -0.08 * k, new V3()));
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: -0.08 * k, bobY: -0.07 * k, yawOffset: -0.25 * k, baseYaw: state.baseYaw,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.25, 0.38, 0.22), {
            preset: 'splay_wide', elbowSpread: 0.80, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.26, 0.20, 0.16), {
            preset: 'splay_wide', elbowSpread: 0.72, hl: 0.04,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.10 });
        },
        onExit({ legIk }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_jojo_statue_lock',
        label: '中割2：经典顶胯反弓 JoJo 立定格（左掌遮面露眼、右臂斜张）',
        nominalDur: 1.25,
        minDur: 1.05,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          const snap = clamp(anticipationDriveSettle(Math.min(1, u * 2.2), { ant: 0.08, over: 0.06 }), 0, 1.06);
          const roll = 0.22 * snap * intensity;
          state.maxTorsoRoll = Math.max(state.maxTorsoRoll, Math.abs(roll));

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: -0.105 * snap,
            bobY: -0.08,
            yawOffset: -0.28,
            baseYaw: state.baseYaw,
            torsoPitch: -0.12 * snap,
            torsoRoll: roll,
            torsoYaw: 0.22 * snap,
          });

          // Frame the outer temple with spread fingers.
          const headPos = rig.nb('head').getWorldPosition(new V3());
          const faceMaskPt = headPos.clone().add(legIk.localDirToWorld(0.87, 0.37, 0.69, new V3()).multiplyScalar(0.255));
          setSafeHandTarget(world, rig, P, 'L', faceMaskPt, {
            d1: [-0.55, 0.80, 0.15],
            d2: [0, 0, -1], // Back of hand toward viewer, palm toward her face
            preset: 'splay_wide',
            elbowSpread: 0.88,
            elbowDown: -0.25,
            hl: 0.025,
          });
          // Right arm extended diagonally down-outward in dramatic line
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.34, 0.08, 0.22), {
            d1: [-0.72, -0.58, 0.35],
            d2: [0, 0, 1],
            preset: 'splay_wide',
            elbowSpread: 0.72,
            hl: 0.025,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.12 });
        },
      },
      {
        id: 'B3_uncoil_recover',
        label: '中割3：解除定格收步恢复平实站姿',
        nominalDur: 1.12,
        minDur: 0.96,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), k);
          legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), k);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: mix(-0.105, 0, k) + .077*bell(u), bobY: -0.08 * (1 - k), yawOffset: mix(-0.28, 0, k), baseYaw: state.baseYaw,
          });
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(bodyLocalToWorld(world, rig, 0.195, -0.03, 0.04), k), { preset: 'relaxed', hl: 0.05 });
          setSafeHandTarget(world, rig, P, 'R', P.R.pos.clone().lerp(bodyLocalToWorld(world, rig, -0.195, -0.03, 0.04), k), { preset: 'relaxed', hl: 0.05 });
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.22, shy: 0.35 });
        },
        onExit({ world, legIk, P, rig, state }) {
          resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.maxTorsoRoll >= 0.14,
      commit({ addEffect, emitFact }) {
        addEffect('performed_jojo_pose');
        emitFact('jojo_pose_completed');
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M21: `martial_salute` (抱拳拱手礼 — Seated L1 two-handed)
  // ===========================================================================
  registry.register({
    id: 'martial_salute',
    category: 'martial_anime',
    zh: 'M21 抱拳拱手礼（左掌包右拳胸前圆撑拱手 + 端正颔首致意）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 4.5,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.saluted = false;
    },
    breakdowns: [
      {
        id: 'B1_form_fist_palm_salute',
        label: '中割1：双臂环抱胸前左掌覆右拳拱手并微欠身颔首',
        nominalDur: 1.15,
        minDur: 0.96,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(Math.min(1, u * 2.2));
          const bow = bell(u);
          if (k > 0.82) state.saluted = true;

          // Left open martial palm wraps outside (+Z/right) of Right closed fist
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(bodyLocalToWorld(world, rig, 0.022, 0.34, 0.285), k), {
            d1: [-0.25, 0.95, 0.15], d2: [-0.85, 0, -0.45], preset: 'martial_palm', elbowSpread: 0.72, deskClearance: 0.09, hl: 0.035,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(bodyLocalToWorld(world, rig, -0.024, 0.335, 0.265), k), {
            d1: [0.35, 0.90, 0.2], d2: [0, 0, -1], preset: 'fist', elbowSpread: 0.72, deskClearance: 0.09, hl: 0.035,
          });
          enforceTwoHandSeparation(P, 0.044);
          P.lean.x = state.startLean.x + 0.11 * bow;
          P.head.x += 0.12 * bow;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.22 });
        },
      },
      {
        id: 'B2_release_salute',
        label: '中割2：松手回落桌面',
        nominalDur: 0.42,
        minDur: 0.34,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(u);
          P.lean.lerp(state.startLean, k);
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, k), { preset: 'relaxed', hl: 0.05 });
          setSafeHandTarget(world, rig, P, 'R', P.R.pos.clone().lerp(state.startR, k), { preset: 'relaxed', hl: 0.05 });
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.18 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.saluted,
      commit({ addEffect, emitFact }) {
        addEffect('performed_martial_salute');
        emitFact('martial_salute_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });
}
