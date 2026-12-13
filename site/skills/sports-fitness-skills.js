// Category 3 (M22–M28): Sports, Athletics & Fitness Segmented Skills (`site/skills/sports-fitness-skills.js`)
//   M22 `air_jump_shot` (空气投篮 / 无球后仰跳投)
//   M23 `bodyweight_squats` (原地标准深蹲 x3)
//   M24 `jumping_jacks_leap` (开合跳 + 原地摸高跳)
//   M25 `radio_calisthenics` (广播体操：扩胸+体侧八拍)
//   M26 `high_knees_jianzi` (高抬腿 / 空气盘踢毽子)
//   M27 `golden_rooster_stand` (单脚站立 / 金鸡独立)
//   M28 `desk_plank_pushup_try` (撑桌沿俯卧撑尝试 1.5 个)
import * as THREE from 'three';
import {
  applyPerformanceMood,
  applyStandingGroove,
  bell,
  bodyLocalToWorld,
  clamp,
  clearPerformanceMood,
  mix,
  quintic,
  setSafeHandTarget,
} from './gesture-rhythm-lib.js';

const V3 = THREE.Vector3;

function restoreStanding(world, legIk, P, rig, baseRoot, baseYaw, standY) {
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

export function registerSportsFitnessSkills(registry) {
  // ===========================================================================
  // M22: `air_jump_shot` (空气投篮 / 后仰跳投)
  // ===========================================================================
  registry.register({
    id: 'air_jump_shot',
    category: 'sports_fitness',
    zh: 'M22 空气后仰跳投（三威胁试探沉球 → 三关节爆发蹬地腾空 → 最高点鹅颈压腕出手 → 前掌屈膝缓冲落地）',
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
      state.maxAirborneM = 0;
    },
    breakdowns: [
      {
        id: 'B1_triple_threat_dip',
        label: '中割1：三威胁虚晃沉球屈膝蓄力',
        nominalDur: 0.56,
        minDur: 0.46,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const dip = bell(u * 0.65 + 0.35 * quintic(u));
          legIk.lockFoot('L', legIk.localToWorld(0.095, 0, 0.03, new V3()));
          legIk.lockFoot('R', legIk.localToWorld(-0.095, 0, -0.02, new V3()));
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.145 * quintic(u),
            baseYaw: state.baseYaw,
            torsoPitch: 0.22 * quintic(u),
          });
          // Hands gather imaginary basketball at right shooting pocket
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.10, 0.22, 0.24), {
            d1: [0, 0.72, 0.68], d2: [0.15, 0.4, 0.9], preset: 'splay_wide', elbowSpread: 0.42, hl: 0.035,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.04, 0.24, 0.26), {
            d1: [0, 0.65, 0.75], d2: [-1, 0, 0.1], preset: 'splay_wide', elbowSpread: 0.48, hl: 0.035,
          });
          void dip;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.14 });
        },
      },
      {
        id: 'B2_airborne_fadeaway_flick',
        label: '中割2：双足真实腾空离地 + 微后仰最高点鹅颈压腕拨指投射',
        safeInterrupt: false,
        nominalDur: 0.68,
        minDur: 0.58,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          // Parabolic ballistic flight curve: 4 * u * (1 - u)
          const flight = 4 * u * (1 - u);
          const airY = 0.205 * flight * clamp(intensity, 0.75, 1.15);
          state.maxAirborneM = Math.max(state.maxAirborneM, airY);

          const fadeZ = -0.055 * quintic(u);
          const c = Math.cos(state.baseYaw);
          const s = Math.sin(state.baseYaw);
          legIk.rootPos.set(state.baseRoot.x + fadeZ * s, 0, state.baseRoot.z + fadeZ * c);
          // Pelvis rises by airY while feet rise by airY + 0.015 so knees stay softly flexed (~20°) in mid-air!
          const crouchRelease = u < 0.25 ? mix(-0.145, -0.02, quintic(u / 0.25)) : -0.02;
          legIk.pelvisHeight = state.standY + crouchRelease + airY;

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(0.092, airY, 0.03, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.092, airY, -0.01, new V3()));
          legIk.feet.L.pitch = -0.22 * flight;
          legIk.feet.R.pitch = -0.22 * flight;

          P.lean.x = mix(0.20, -0.06, quintic(Math.min(1, u * 1.4)));
          const shootUp = quintic(Math.min(1, u / 0.55));
          const wristSnap = u > 0.45 ? quintic(Math.min(1, (u - 0.45) / 0.30)) : 0;

          // Shooting right arm elevates high & snaps wrist downward into classic gooseneck!
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.09, mix(0.24, 0.58, shootUp), mix(0.24, 0.25, shootUp)), {
            d1: [0, mix(0.88, -0.32, wristSnap), mix(0.45, 0.94, wristSnap)],
            d2: [0, mix(0.2, -0.85, wristSnap), mix(0.95, 0.45, wristSnap)],
            preset: wristSnap > 0.5 ? 'relaxed' : 'splay_wide',
            elbowSpread: 0.36,
            hl: 0.026,
          });
          // Guide left hand holds off at temple height
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.09, mix(0.24, 0.48, shootUp), 0.23), {
            d1: [0, 0.92, 0.3], d2: [-1, 0, 0.1], preset: 'open_palm', elbowSpread: 0.48, hl: 0.032,
          });
          const hoopAim = legIk.localToWorld(0, 2.05, 1.8, new V3());
          applyPerformanceMood(ctx, u, {
            variant: state.variant,
            normalSmile: 0.22,
            focusTarget: state.variant === 'anomaly' ? null : hoopAim,
          });
        },
      },
      {
        id: 'B3_cushion_landing_and_gooseneck',
        label: '中割3：前掌着地屈膝缓冲卸力，目送弧线后收手站稳',
        nominalDur: 0.62,
        minDur: 0.52,
        onEnter({ legIk, state }) {
          state.landedRoot = legIk.rootPos.clone();
          legIk.feet.L.pitch = 0;
          legIk.feet.R.pitch = 0;
          legIk.lockFoot('L', legIk.localToWorld(0.092, 0, 0.02, new V3()));
          legIk.lockFoot('R', legIk.localToWorld(-0.092, 0, -0.01, new V3()));
        },
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const absorb = bell(Math.min(1, u * 1.8));
          const rk = u > 0.45 ? quintic((u - 0.45) / 0.55) : 0;
          applyStandingGroove(legIk, P, state.landedRoot.clone().lerp(state.baseRoot, rk), state.standY, {
            bobY: -0.115 * absorb * (1 - rk * 0.8),
            baseYaw: state.baseYaw,
            torsoPitch: 0.03 + 0.12 * absorb,
          });
          if (rk > 0) {
            legIk.unlockFoot('L');
            legIk.unlockFoot('R');
            legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), rk);
            legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), rk);
          }
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.09, -0.195, rk), mix(0.56, -0.03, rk), mix(0.25, 0.04, rk)), {
            d1: [0, mix(-0.32, -0.95, rk), mix(0.94, 0.25, rk)], preset: 'relaxed', hl: 0.045,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.09, 0.195, rk), mix(0.46, -0.03, rk), mix(0.22, 0.04, rk)), {
            preset: 'relaxed', hl: 0.045,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.26 });
        },
        onExit({ world, legIk, P, rig, state }) {
          restoreStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.maxAirborneM >= 0.14,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_air_jump_shot');
        emitFact('air_jump_shot_completed', { airborneM: Number(state.maxAirborneM.toFixed(3)) });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) restoreStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M23: `bodyweight_squats` (深蹲 / 原地标准蹲起 x3)
  // ===========================================================================
  registry.register({
    id: 'bodyweight_squats',
    category: 'sports_fitness',
    zh: 'M23 原地标准深蹲（肩宽锁足站位 → 三次屈髋屈膝前平举平衡深蹲 → 收步站立）',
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
      state.maxSquatDrop = 0;
    },
    breakdowns: [
      {
        id: 'B1_widen_squat_stance',
        label: '中割1：迈开肩宽深蹲站距并锁定双足',
        nominalDur: 0.38,
        minDur: 0.32,
        drive(ctx, u) {
          const { legIk, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.145, k), bell(u) * 0.02, 0, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.145, k), 0, 0, new V3()));
          legIk.feet.L.yaw = state.baseYaw + 0.14 * k;
          legIk.feet.R.yaw = state.baseYaw - 0.14 * k;
        },
        onExit({ legIk }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_three_controlled_squats',
        label: '中割2：连续三次慢下快起标准深蹲 + 双臂前平举配重平衡',
        nominalDur: 2.05,
        minDur: 1.75,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          const cyc = (u * 3.0) % 1.0;
          // Asymmetric squat cadence: controlled 58% eccentric descent, brisk 42% concentric drive!
          const depth = cyc < 0.58 ? quintic(cyc / 0.58) : 1 - quintic((cyc - 0.58) / 0.42);
          const drop = 0.225 * depth * clamp(intensity, 0.7, 1.15);
          state.maxSquatDrop = Math.max(state.maxSquatDrop, drop);

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.015 - drop,
            surgeZ: -0.03 * depth,
            baseYaw: state.baseYaw,
            torsoPitch: 0.04 + 0.28 * depth,
          });
          P.head.x -= 0.18 * depth; // Keep gaze level forward during hip hinge

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.18, 0.12, depth), mix(-0.02, 0.34, depth), mix(0.05, 0.32, depth)), {
            d1: [0, 0.1, 0.98], d2: [0, -1, 0], preset: 'open_palm', elbowSpread: 0.45, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.18, -0.12, depth), mix(-0.02, 0.34, depth), mix(0.05, 0.32, depth)), {
            d1: [0, 0.1, 0.98], d2: [0, -1, 0], preset: 'open_palm', elbowSpread: 0.45, hl: 0.04,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.18 });
        },
      },
      {
        id: 'B3_close_squat_stance',
        label: '中割3：收脚并拢恢复标准站姿',
        nominalDur: 0.38,
        minDur: 0.32,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), k);
          legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), k);
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.195, -0.03, 0.04), { preset: 'relaxed', hl: 0.05 });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.195, -0.03, 0.04), { preset: 'relaxed', hl: 0.05 });
        },
        onExit({ world, legIk, P, rig, state }) {
          restoreStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.maxSquatDrop >= 0.16,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_bodyweight_squats');
        emitFact('bodyweight_squats_completed', { maxDropM: Number(state.maxSquatDrop.toFixed(3)) });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) restoreStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M24: `jumping_jacks_leap` (原地起跳 / 摸高跳 / 开合跳)
  // ===========================================================================
  registry.register({
    id: 'jumping_jacks_leap',
    category: 'sports_fitness',
    zh: 'M24 开合跳与摸高跳（两次弹性开合跳热身 → 屈膝蓄力垂直腾空单手摸高跳 → 缓冲落地）',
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
      state.peakLeapM = 0;
    },
    breakdowns: [
      {
        id: 'B1_two_jumping_jacks',
        label: '中割1：两次轻快开合跳（分腿侧挥臂上扬 ↔ 并腿落臂缓冲）',
        nominalDur: 1.28,
        minDur: 1.10,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const cyc = (u * 2.0) % 1.0;
          const openW = bell(cyc);
          const hop = Math.max(0, Math.sin(cyc * Math.PI * 2)) * 0.048;

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          const spreadX = mix(0.085, 0.185, openW);
          legIk.feet.L.solePos.copy(legIk.localToWorld(spreadX, hop, 0, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-spreadX, hop, 0, new V3()));
          legIk.pelvisHeight = state.standY - 0.045 * (1 - hop / 0.05) + hop;
          P.lean.x = 0.03;

          const armX = mix(0.19, 0.24, openW) + 0.20 * Math.sin(Math.PI * openW);
          const armY = mix(-0.02, 0.56, openW);
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, armX, armY, 0.14), {
            d1: [0.35, 0.90, 0.15], preset: 'open_palm', elbowSpread: 0.78, hl: 0.03,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -armX, armY, 0.14), {
            d1: [-0.35, 0.90, 0.15], preset: 'open_palm', elbowSpread: 0.78, hl: 0.03,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.26 });
        },
      },
      {
        id: 'B2_vertical_reach_leap',
        label: '中割2：下蹲摆臂蓄力 → 爆发腾空右手向上摸高 → 屈膝落地站稳',
        nominalDur: 1.05,
        minDur: 0.90,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          let airY = 0;
          let crouch = 0;
          if (u < 0.26) {
            crouch = -0.145 * bell(u / 0.26 + 0.5 * (u / 0.26));
          } else if (u < 0.74) {
            const fu = (u - 0.26) / 0.48;
            airY = 0.235 * 4 * fu * (1 - fu);
            crouch = -0.02;
          } else {
            const lu = (u - 0.74) / 0.26;
            crouch = -0.105 * bell(lu);
          }
          state.peakLeapM = Math.max(state.peakLeapM, airY);

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(0.088, airY, 0, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.088, airY, 0, new V3()));
          legIk.feet.L.pitch = airY > 0.02 ? -0.22 : 0;
          legIk.feet.R.pitch = airY > 0.02 ? -0.22 : 0;
          legIk.pelvisHeight = state.standY + crouch + airY;
          P.lean.x = crouch < -0.05 ? 0.18 : 0.02;

          const reachW = u >= 0.22 && u <= 0.78 ? bell((u - 0.22) / 0.56) : 0;
          const reachArcZ = mix(0.06, 0.18, reachW) + 0.12 * Math.sin(Math.PI * reachW);
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.19, -0.14, reachW) - 0.10 * Math.sin(Math.PI * reachW), mix(-0.03, 0.61, reachW), reachArcZ), {
            d1: [0, 0.98, 0.15], preset: reachW > 0.3 ? 'splay_wide' : 'relaxed', elbowSpread: 0.55, hl: 0.028,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.19, mix(-0.03, 0.18, reachW), 0.08), {
            preset: 'relaxed', hl: 0.04,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.28 });
        },
        onExit({ world, legIk, P, rig, state }) {
          restoreStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.peakLeapM >= 0.16,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_jumping_leap');
        emitFact('jumping_leap_completed', { peakAirborneM: Number(state.peakLeapM.toFixed(3)) });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) restoreStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M25: `radio_calisthenics` (广播体操：扩胸运动 + 体侧运动)
  // ===========================================================================
  registry.register({
    id: 'radio_calisthenics',
    category: 'sports_fitness',
    zh: 'M25 广播体操（一二三四扩胸振臂弹动 → 五六七八左右体侧伸展 → 立正收势）',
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
      state.sideBendRad = 0;
    },
    breakdowns: [
      {
        id: 'B1_chest_expansion_4beats',
        label: '中割1：扩胸运动四拍（曲臂胸前二振 → 直臂平展扩胸二振 + 膝盖节拍微弹）',
        nominalDur: 1.15,
        minDur: 0.98,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const stepK = quintic(Math.min(1, u * 4));
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.14, stepK), 0, 0, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.085, 0, 0, new V3()));

          const pulse = Math.abs(Math.sin(u * Math.PI * 4));
          const widePhase = u >= 0.5;
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.025 - 0.032 * pulse,
            baseYaw: state.baseYaw,
            torsoPitch: 0.03 - 0.05 * pulse,
          });
          const lx = widePhase ? 0.35 : 0.22 + 0.04 * pulse;
          const lz = widePhase ? 0.14 - 0.06 * pulse : 0.20 - 0.04 * pulse;
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, lx, 0.36, lz), {
            preset: widePhase ? 'open_palm' : 'fist', elbowSpread: 0.84, elbowDown: -0.25, hl: 0.032,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -lx, 0.36, lz), {
            preset: widePhase ? 'open_palm' : 'fist', elbowSpread: 0.84, elbowDown: -0.25, hl: 0.032,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.22 });
        },
        onExit({ legIk }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_side_stretch_and_attention',
        label: '中割2：体侧运动左右单臂弧线拉伸腰侧 → 立正还原',
        nominalDur: 1.35,
        minDur: 1.15,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const leftStretch = u < 0.44 ? bell(u / 0.44) : 0;
          const rightStretch = u >= 0.44 && u < 0.86 ? bell((u - 0.44) / 0.42) : 0;
          const rk = u >= 0.84 ? quintic((u - 0.84) / 0.16) : 0;

          const roll = -0.21 * leftStretch + 0.21 * rightStretch;
          state.sideBendRad = Math.max(state.sideBendRad, Math.abs(roll));
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: 0.06 * leftStretch - 0.06 * rightStretch,
            bobY: -0.04 * (1 - rk),
            baseYaw: state.baseYaw,
            torsoRoll: roll,
          });
          if (rk > 0) {
            legIk.unlockFoot('L');
            legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), rk);
          }

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(
            world, rig,
            leftStretch > 0.05 ? mix(0.22, 0.06, leftStretch) : 0.19,
            leftStretch > 0.05 ? mix(0.20, 0.57, leftStretch) : mix(0.10, -0.03, rk),
            0.14,
          ), {
            d1: [-0.25 * leftStretch, 0.95, 0.15], preset: leftStretch > 0.1 ? 'martial_palm' : 'relaxed', elbowSpread: 0.72, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(
            world, rig,
            rightStretch > 0.05 ? mix(-0.22, -0.06, rightStretch) : -0.19,
            rightStretch > 0.05 ? mix(0.20, 0.57, rightStretch) : mix(0.10, -0.03, rk),
            0.14,
          ), {
            d1: [0.25 * rightStretch, 0.95, 0.15], preset: rightStretch > 0.1 ? 'martial_palm' : 'relaxed', elbowSpread: 0.72, hl: 0.04,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.22 });
        },
        onExit({ world, legIk, P, rig, state }) {
          restoreStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.sideBendRad >= 0.14,
      commit({ addEffect, emitFact }) {
        addEffect('performed_radio_calisthenics');
        emitFact('radio_calisthenics_completed');
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) restoreStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M26: `high_knees_jianzi` (高抬腿 / 空气踢毽子)
  // ===========================================================================
  registry.register({
    id: 'high_knees_jianzi',
    category: 'sports_fitness',
    zh: 'M26 空气踢毽子/高抬腿（左右单腿交替支撑 + 足内侧翻踝盘踢三连击 + 视线追毽）',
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
      state.kicksDone = 0;
    },
    breakdowns: [
      {
        id: 'B1_three_inner_ankle_jianzi_kicks',
        label: '中割1：右盘踢 → 左盘踢 → 右高盘踢三次轻巧翻踝踢毽',
        nominalDur: 2.15,
        minDur: 1.85,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const scaled = clamp(u * 3.0, 0, 2.999);
          const idx = Math.floor(scaled);
          const su = scaled - idx;
          state.kicksDone = idx + 1;
          const kickR = idx % 2 === 0; // R, L, R
          const w = bell(su, 0.85);

          // Shift COM cleanly onto stance leg!
          const stanceSgn = kickR ? 1 : -1;
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: 0.068 * stanceSgn * w,
            bobY: -0.04 * w,
            baseYaw: state.baseYaw,
            torsoPitch: 0.06 * w,
            torsoRoll: -0.08 * stanceSgn * w,
          });

          if (kickR) {
            legIk.lockFoot('L', legIk.localToWorld(0.088, 0, 0, new V3()));
            legIk.feet.L.roll = 0;
            legIk.unlockFoot('R');
            // Right foot lifts across midline with inward ankle roll (`盘踢`)
            legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.088, 0.03, w), 0.245 * w, 0.18 * w, new V3()));
            legIk.feet.R.roll = 0.34 * w;
          } else {
            legIk.lockFoot('R', legIk.localToWorld(-0.088, 0, 0, new V3()));
            legIk.feet.R.roll = 0;
            legIk.unlockFoot('L');
            legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.088, -0.03, w), 0.245 * w, 0.18 * w, new V3()));
            legIk.feet.L.roll = -0.34 * w;
          }

          // Light playful balance hands + eyes tracking imaginary shuttlecock arc
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.24, 0.20 + 0.06 * w, 0.16), {
            preset: 'open_palm', elbowSpread: 0.65, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.24, 0.20 + 0.06 * w, 0.16), {
            preset: 'open_palm', elbowSpread: 0.65, hl: 0.04,
          });
          const jianziPt = legIk.localToWorld(0, 0.95 + 0.55 * (1 - w), 0.34, new V3());
          applyPerformanceMood(ctx, u, {
            variant: state.variant,
            normalSmile: 0.26,
            focusTarget: state.variant === 'anomaly' ? null : jianziPt,
          });
        },
        onExit({ world, legIk, P, rig, state }) {
          restoreStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.kicksDone >= 3,
      commit({ addEffect, emitFact }) {
        addEffect('performed_jianzi_kicks');
        emitFact('jianzi_kicks_completed');
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) restoreStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M27: `golden_rooster_stand` (单脚站立 / 金鸡独立)
  // ===========================================================================
  registry.register({
    id: 'golden_rooster_stand',
    category: 'sports_fitness',
    zh: 'M27 金鸡独立单脚站立（重心移左足锁稳 → 右膝高提双臂展翼平衡微调 → 稳落回位）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'spineAndPelvis', 'gazeAndEyes'],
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
      state.maxLiftY = 0;
    },
    breakdowns: [
      {
        id: 'B1_shift_and_raise_knee',
        label: '中割1：重心平稳压入左脚，提右膝展双臂成金鸡独立',
        nominalDur: 0.62,
        minDur: 0.52,
        onEnter({ legIk }) {
          legIk.lockFoot('L', legIk.localToWorld(0.085, 0, 0, new V3()));
          legIk.unlockFoot('R');
        },
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: 0.078 * k,
            bobY: -0.025 * k,
            baseYaw: state.baseYaw,
          });
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.08, 0.255 * k, 0.15 * k, new V3()));
          legIk.feet.R.pitch = -0.28 * k;
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.19, 0.34, k), mix(-0.03, 0.33, k), 0.14), {
            preset: 'martial_palm', elbowSpread: 0.72, hl: 0.045,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.19, -0.34, k), mix(-0.03, 0.33, k), 0.14), {
            preset: 'martial_palm', elbowSpread: 0.72, hl: 0.045,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.18 });
        },
      },
      {
        id: 'B2_single_leg_balance_hold',
        label: '中割2：单足悬停保持平衡（正常态带真实本体感觉微晃，异变态绝对静止）',
        nominalDur: 1.20,
        minDur: 1.00,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          // Anomaly mode freezes unnaturally dead-still; normal mode has subtle human balance wobble!
          const wob = state.variant === 'anomaly' ? 0 : Math.sin(u * Math.PI * 3.0) * 0.042;
          state.maxLiftY = Math.max(state.maxLiftY, 0.255);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: 0.078 + wob * 0.25,
            bobY: -0.025,
            baseYaw: state.baseYaw,
            torsoRoll: wob,
          });
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.08, 0.255 + wob * 0.15, 0.15, new V3()));
          legIk.feet.R.pitch = -0.28;
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.34, 0.33 - wob * 0.5, 0.14), {
            preset: 'martial_palm', elbowSpread: 0.75, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.34, 0.33 + wob * 0.5, 0.14), {
            preset: 'martial_palm', elbowSpread: 0.75, hl: 0.04,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.20 });
        },
      },
      {
        id: 'B3_lower_leg_recover',
        label: '中割3：平稳放下右脚恢复双足支撑',
        nominalDur: 0.46,
        minDur: 0.38,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: mix(0.078, 0, k), bobY: mix(-0.025, 0, k), baseYaw: state.baseYaw,
          });
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.08, -0.085, k), mix(0.255, 0, k), mix(0.15, 0, k), new V3()));
          legIk.feet.R.pitch = mix(-0.28, 0, k);
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.34, 0.195, k), mix(0.33, -0.03, k), mix(0.14, 0.04, k)), { preset: 'relaxed', hl: 0.05 });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.34, -0.195, k), mix(0.33, -0.03, k), mix(0.14, 0.04, k)), { preset: 'relaxed', hl: 0.05 });
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.22 });
        },
        onExit({ world, legIk, P, rig, state }) {
          restoreStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.maxLiftY >= 0.20,
      commit({ addEffect, emitFact }) {
        addEffect('performed_golden_rooster');
        emitFact('golden_rooster_completed');
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) restoreStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M28: `desk_plank_pushup_try` (撑桌沿俯卧撑尝试 1.5 个)
  // ===========================================================================
  registry.register({
    id: 'desk_plank_pushup_try',
    category: 'sports_fitness',
    zh: 'M28 撑桌沿俯卧撑尝试（双掌按稳书桌前沿退步斜撑 → 屈肘完成1个+半个吃力微颤放弃 → 起身甩腕）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 7.0,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ world, legIk, bodyProfile, args, state }) {
      if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: true };
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.deskTop = world.perf.env.cfg.desk.top; // 0.72m in study_room
      state.variant = args?.variant || 'normal';
      state.pushupDepth = 0;
    },
    breakdowns: [
      {
        id: 'B1_brace_palms_on_desk_edge',
        label: '中割1：双掌按稳书桌前沿、双脚微退半步形成斜板俯卧撑姿态',
        nominalDur: 0.62,
        minDur: 0.52,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(0.105, 0, -0.10 * k, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.105, 0, -0.10 * k, new V3()));
          legIk.feet.L.pitch = -0.16 * k;
          legIk.feet.R.pitch = -0.16 * k;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.04 * k,
            surgeZ: -0.04 * k,
            baseYaw: state.baseYaw,
            torsoPitch: mix(0.03, 0.34, k),
          });
          // Palms rest on desk edge ~0.35m in front of actor in actor-local space, height = deskTop + 0.025m!
          const edgeL = legIk.localToWorld(0.20, state.deskTop + 0.028, 0.35, new V3());
          const edgeR = legIk.localToWorld(-0.20, state.deskTop + 0.028, 0.35, new V3());
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.19, -0.02, 0.05).lerp(edgeL, k), {
            d1: [0, 0.05, 0.98], d2: [0, -1, 0], preset: 'open_palm', elbowSpread: 0.58, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.19, -0.02, 0.05).lerp(edgeR, k), {
            d1: [0, 0.05, 0.98], d2: [0, -1, 0], preset: 'open_palm', elbowSpread: 0.58, hl: 0.04,
          });
        },
        onExit({ legIk }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_one_and_half_incline_pushups',
        label: '中割2：认真完成第1个撑桌俯卧撑，第2个下压一半手臂发颤放弃推起',
        nominalDur: 1.68,
        minDur: 1.44,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          let depth = 0;
          let tremor = 0;
          if (u < 0.48) {
            depth = bell(u / 0.48);
          } else {
            const u2 = (u - 0.48) / 0.52;
            depth = 0.62 * bell(u2);
            if (u2 > 0.25 && u2 < 0.75) tremor = Math.sin(u2 * Math.PI * 14) * 0.008;
          }
          state.pushupDepth = Math.max(state.pushupDepth, depth);

          // Body inclines closer to anchored palms while elbows flex cleanly outward!
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: tremor,
            bobY: -0.04 - 0.085 * depth,
            surgeZ: -0.04 + 0.095 * depth,
            baseYaw: state.baseYaw,
            torsoPitch: 0.34 + 0.13 * depth,
          });
          P.head.x -= 0.16 * depth;

          // Keep palms anchored at exact world desk edge coordinates!
          const c = Math.cos(state.baseYaw);
          const s = Math.sin(state.baseYaw);
          const anchorL = new V3(state.baseRoot.x + 0.20 * c + 0.35 * s, state.deskTop + 0.028, state.baseRoot.z - 0.20 * s + 0.35 * c);
          const anchorR = new V3(state.baseRoot.x - 0.20 * c + 0.35 * s, state.deskTop + 0.028, state.baseRoot.z + 0.20 * s + 0.35 * c);
          setSafeHandTarget(world, rig, P, 'L', anchorL, {
            d1: [0, 0.05, 0.98], d2: [0, -1, 0], preset: 'open_palm', elbowSpread: 0.68, hl: 0.028,
          });
          setSafeHandTarget(world, rig, P, 'R', anchorR, {
            d1: [0, 0.05, 0.98], d2: [0, -1, 0], preset: 'open_palm', elbowSpread: 0.68, hl: 0.028,
          });
        },
      },
      {
        id: 'B3_push_off_shake_wrist',
        label: '中割3：收步站直，轻轻甩一甩发酸的右手腕',
        nominalDur: 0.62,
        minDur: 0.52,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(Math.min(1, u * 1.6));
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.pitch = mix(-0.16, 0, k);
          legIk.feet.R.pitch = mix(-0.16, 0, k);
          legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), k);
          legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), k);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: mix(-0.04, 0, k), surgeZ: mix(-0.04, 0, k), baseYaw: state.baseYaw, torsoPitch: mix(0.34, 0.03, k),
          });
          const shake = u > 0.35 && u < 0.85 ? Math.sin(u * Math.PI * 10) * 0.03 : 0;
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.17 + shake, u < 0.8 ? 0.24 : -0.03, 0.16), {
            preset: 'relaxed', hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.195, -0.03, 0.04), {
            preset: 'relaxed', hl: 0.05,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.18, shy: 0.4 });
        },
        onExit({ world, legIk, P, rig, state }) {
          restoreStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.pushupDepth >= 0.85,
      commit({ addEffect, emitFact }) {
        addEffect('performed_desk_pushup_try');
        emitFact('desk_pushup_try_completed');
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) restoreStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });
}
