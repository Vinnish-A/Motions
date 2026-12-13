// Category 1 (M01–M11): Viral, Meme & Expressive Dance Segmented Skills (`site/skills/viral-dance-skills.js`)
//   M01 `dodge_step` (闪身步 / 蝴蝶步)
//   M02 `ronin_kick` (浪子踢球 / 空气抽射)
//   M03 `shoulder_barge_dance` (铁山靠 / 唱跳运球)
//   M04 `flower_hands` (摇花手)
//   M05 `subject_three` (科目三)
//   M06 `moonwalk_slide` (太空步 / 滑步)
//   M07 `shuffle_dance` (鬼步舞 / 曳步舞)
//   M08 `wipe_glass_dance` (擦玻璃 / 扭秧歌)
//   M09 `leek_cheer_call` (甩葱 / 拿笔打Call)
//   M10 `popping_wave` (机械舞 / 电流波浪)
//   M11 `penguin_crab_walk` (企鹅摇 / 螃蟹步)
import * as THREE from 'three';
import {
  anticipationDriveSettle,
  applyPerformanceMood,
  applyStandingGroove,
  beatSnapWave,
  bell,
  bodyLocalToWorld,
  clamp,
  clearPerformanceMood,
  enforceTwoHandSeparation,
  mix,
  quintic,
  setSafeHandTarget,
  windowEnvelope,
} from './gesture-rhythm-lib.js';

const V3 = THREE.Vector3;

function snapBackToNeutralStanding(world, legIk, P, rig, baseRoot, baseYaw, standY) {
  legIk.rootPos.copy(baseRoot);
  legIk.rootYaw = baseYaw;
  legIk.pelvisHeight = standY;
  const fL = legIk.localToWorld(0.085, 0, 0, new V3());
  const fR = legIk.localToWorld(-0.085, 0, 0, new V3());
  for (const [sd, pt] of [['L', fL], ['R', fR]]) {
    legIk.feet[sd].pitch = 0;
    legIk.feet[sd].roll = 0;
    legIk.feet[sd].toePitch = 0;
    legIk.feet[sd].yaw = baseYaw;
    legIk.lockFoot(sd, pt);
  }
  world.actor.torsoLean.set(0.03, 0, 0);
  clearPerformanceMood(rig, P);
}

export function registerViralDanceSkills(registry) {
  // ===========================================================================
  // M01: `dodge_step` (闪身步 / 蝴蝶步)
  // ===========================================================================
  registry.register({
    id: 'dodge_step',
    category: 'viral_dance',
    zh: 'M01 闪身步/蝴蝶步（碎步弹簧垫步 → 左右快速侧闪变向 → U型潜闪摇闪 → 回位收架）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.0,
    preconditions({ world }) {
      if (world.actor.posture !== 'standing' || !world.legIk.enabled) return { ok: false, reason: 'must_be_standing' };
      return { ok: true };
    },
    onEntry({ legIk, bodyProfile, P, args, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.variant = args?.variant || 'normal';
      state.maxHeadSlipM = 0;
      state.minDipY = state.standY;
    },
    breakdowns: [
      {
        id: 'B1_split_bounce_guard',
        label: '中割1：轻巧分腿垫步进入高抱架弹性预备',
        nominalDur: 0.48,
        minDur: 0.40,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          const fL = legIk.localToWorld(0.115 * k + 0.085 * (1 - k), Math.sin(Math.PI * u) * 0.025, 0.10 * k, new V3());
          const fR = legIk.localToWorld(-0.115 * k - 0.085 * (1 - k), Math.sin(Math.PI * u) * 0.018, -0.09 * k, new V3());
          legIk.feet.L.solePos.copy(fL);
          legIk.feet.R.solePos.copy(fR);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.048 * k,
            yawOffset: 0.22 * k,
            baseYaw: state.baseYaw,
            torsoPitch: 0.09 * k,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.11, 0.39, 0.24), {
            d1: [-0.1, 0.94, 0.25], d2: [-0.7, -0.1, -0.6], preset: 'fist', elbowSpread: 0.28, hl: 0.035,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.11, 0.37, 0.18), {
            d1: [0.1, 0.94, 0.22], d2: [0.7, -0.1, -0.6], preset: 'fist', elbowSpread: 0.28, hl: 0.035,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.18 });
        },
        onExit({ legIk }) {
          legIk.feet.L.solePos.y = 0;
          legIk.feet.R.solePos.y = 0;
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_butterfly_slip_feints',
        label: '中割2：蝴蝶碎步高频重心弹跳 + 左右快速连续闪身',
        nominalDur: 1.28,
        minDur: 1.10,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          // Three crisp lateral slips (+L, -R, fast +L/-R double slip) with spring foot bounce
          const ph = u * Math.PI * 3.0;
          const slip = beatSnapWave(ph, 1.8) * 0.145 * intensity;
          const bounce = -0.045 - 0.038 * Math.abs(Math.sin(ph * 2.0));
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: slip,
            bobY: bounce,
            surgeZ: 0.03 * Math.cos(ph),
            yawOffset: 0.22 - slip * 1.15,
            baseYaw: state.baseYaw,
            torsoPitch: 0.11 + 0.04 * Math.abs(slip),
            torsoRoll: -slip * 1.45,
            torsoYaw: slip * 0.95,
          });
          // Subtle heel spring on unloaded foot while keeping toes grounded
          legIk.feet.L.pitch = slip < -0.03 ? -0.16 : 0;
          legIk.feet.R.pitch = slip > 0.03 ? -0.16 : 0;

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.11 + slip * 0.25, 0.39, 0.24), {
            d1: [-0.1, 0.95, 0.22], d2: [-0.7, -0.1, -0.6], preset: 'fist', elbowSpread: 0.30, hl: 0.03,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.11 + slip * 0.25, 0.37, 0.18), {
            d1: [0.1, 0.95, 0.20], d2: [0.7, -0.1, -0.6], preset: 'fist', elbowSpread: 0.30, hl: 0.03,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.22 });
          state.maxHeadSlipM = Math.max(state.maxHeadSlipM, Math.abs(slip));
        },
      },
      {
        id: 'B3_deep_u_weave_roll',
        label: '中割3：下潜 U 型摇闪划弧起立并收步回正',
        nominalDur: 0.92,
        minDur: 0.80,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          const dip = bell(u < 0.72 ? u / 0.72 : 1, 1.1) * (u < 0.72 ? 1 : 1 - quintic((u - 0.72) / 0.28));
          const uArcX = u < 0.72 ? Math.cos((u / 0.72) * Math.PI) * 0.13 * intensity : mix(-0.13 * intensity, 0, quintic((u - 0.72) / 0.28));
          const bob = -0.165 * dip * intensity;
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: uArcX,
            bobY: bob,
            yawOffset: mix(0.22, 0, quintic(Math.max(0, (u - 0.55) / 0.45))),
            baseYaw: state.baseYaw,
            torsoPitch: 0.04 + 0.24 * dip,
            torsoRoll: -uArcX * 1.1,
          });
          state.minDipY = Math.min(state.minDipY, legIk.pelvisHeight);

          if (u > 0.68) {
            const rk = quintic((u - 0.68) / 0.32);
            legIk.unlockFoot('L');
            legIk.unlockFoot('R');
            legIk.feet.L.pitch = 0;
            legIk.feet.R.pitch = 0;
            legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), rk);
            legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), rk);
            setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.12, 0.19, rk), mix(0.36, -0.02, rk), mix(0.22, 0.05, rk)), {
              preset: 'relaxed', hl: 0.05,
            });
            setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.12, -0.19, rk), mix(0.35, -0.02, rk), mix(0.18, 0.05, rk)), {
              preset: 'relaxed', hl: 0.05,
            });
          } else {
            setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.12, 0.37, 0.23), {
              preset: 'fist', elbowSpread: 0.30, hl: 0.032,
            });
            setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.12, 0.36, 0.18), {
              preset: 'fist', elbowSpread: 0.30, hl: 0.032,
            });
          }
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.20 });
        },
        onExit({ world, legIk, P, rig, state }) {
          snapBackToNeutralStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.maxHeadSlipM >= 0.08,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_dodge_step');
        emitFact('dodge_step_completed', {
          maxSlipM: Number(state.maxHeadSlipM.toFixed(3)),
          weaveDropM: Number((state.standY - state.minDipY).toFixed(3)),
        });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) snapBackToNeutralStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M02: `ronin_kick` (浪子踢球 / 空气抽射)
  // ===========================================================================
  registry.register({
    id: 'ronin_kick',
    category: 'viral_dance',
    zh: 'M02 浪子踢球/空气抽射（假动作跨步晃身 → 支撑腿踏地右腿后摆蓄力 → 拧髋斜向凌空大摆腿抽射 → 缓冲收步）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.5,
    preconditions({ world }) {
      if (world.actor.posture !== 'standing' || !world.legIk.enabled) return { ok: false, reason: 'must_be_standing' };
      return { ok: true };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.variant = args?.variant || 'normal';
      state.maxKickLiftM = 0;
      state.maxKickFwdM = 0;
    },
    breakdowns: [
      {
        id: 'B1_stepover_feint',
        label: '中割1：浪子踩单车假动作晃肩虚晃一枪',
        nominalDur: 0.72,
        minDur: 0.60,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          legIk.lockFoot('L', legIk.localToWorld(0.095, 0, 0, new V3()));
          legIk.unlockFoot('R');
          // Right foot circles over an imaginary ball in front
          const ang = u * Math.PI * 2;
          const rx = -0.08 + 0.13 * Math.sin(ang);
          const rz = 0.16 * Math.sin(u * Math.PI);
          const ry = 0.085 * bell(u);
          legIk.feet.R.solePos.copy(legIk.localToWorld(rx, ry, rz, new V3()));
          legIk.feet.R.pitch = -0.12 * bell(u);

          // Upper-body feint sway opposite the stepover
          const feintX = -0.09 * Math.sin(ang) * intensity;
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: feintX,
            bobY: -0.045 * bell(u),
            baseYaw: state.baseYaw,
            torsoPitch: 0.12 * bell(u),
            torsoRoll: feintX * 1.4,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.24, 0.14, 0.14), {
            preset: 'open_palm', elbowSpread: 0.62, hl: 0.045,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.24, 0.12, 0.10), {
            preset: 'open_palm', elbowSpread: 0.62, hl: 0.045,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.24 });
        },
      },
      {
        id: 'B2_plant_and_backswing_coil',
        label: '中割2：左支撑脚上步扎稳，右腿大幅后拉折叠蓄力，左臂横摆平衡',
        nominalDur: 0.54,
        minDur: 0.45,
        onEnter({ legIk, state }) {
          // Plant left support foot firmly slightly ahead
          const c = Math.cos(state.baseYaw);
          const s = Math.sin(state.baseYaw);
          state.plantRoot = new V3(state.baseRoot.x + 0.10 * s, 0, state.baseRoot.z + 0.10 * c);
          const plantL = new V3(
            state.plantRoot.x + 0.105 * c,
            0,
            state.plantRoot.z - 0.105 * s,
          );
          legIk.lockFoot('L', plantL);
          legIk.unlockFoot('R');
        },
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          applyStandingGroove(legIk, P, state.baseRoot.clone().lerp(state.plantRoot, k), state.standY, {
            swayX: 0.045 * k, // shift COM over locked left support foot!
            bobY: -0.055 * k,
            yawOffset: -0.26 * k, // coil right hip backward
            baseYaw: state.baseYaw,
            torsoPitch: 0.14 * k,
            torsoYaw: 0.22 * k,
            torsoRoll: 0.10 * k,
          });
          // Right foot draws back and lifts cleanly (chord ~0.58m -> natural 75° knee bend)
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.11, 0.20 * k, -0.30 * k, new V3()));
          legIk.feet.R.pitch = -0.32 * k;
          // Left arm sweeps across front of chest with healthy elbow chord, right arm opens back
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.24, -0.02, k), mix(0.14, 0.26, k), mix(0.18, 0.32, k) + 0.08 * Math.sin(Math.PI * k)), {
            preset: 'open_palm', elbowSpread: 0.58, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.24, -0.28, k), mix(0.12, 0.22, k), mix(0.10, -0.10, k)), {
            preset: 'open_palm', elbowSpread: 0.66, hl: 0.04,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.16 });
        },
      },
      {
        id: 'B3_whip_volley_strike',
        label: '中割3：转髋拧腰凌空大弧线抽射破风 + 左臂外展平衡反拉',
        safeInterrupt: false,
        nominalDur: 0.58,
        minDur: 0.48,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          const whip = clamp(anticipationDriveSettle(u, { ant: 0.04, antEnd: 0.10, peakAt: 0.76, over: 0.05 }), -0.1, 1.08);
          // Pelvis twists into kick while torso tilts slightly back & left to counterbalance high leg
          applyStandingGroove(legIk, P, state.plantRoot, state.standY, {
            swayX: 0.055,
            bobY: -0.045,
            yawOffset: mix(-0.26, 0.28 * intensity, whip),
            baseYaw: state.baseYaw,
            torsoPitch: mix(0.14, -0.11 * intensity, whip),
            torsoRoll: mix(0.10, 0.18 * intensity, whip),
            torsoYaw: mix(0.22, -0.22, whip),
          });

          // Curved instep volley trajectory: (-0.11, 0.20, -0.30) -> (-0.16, 0.28, 0.10) -> (+0.08, 0.36, +0.44)
          // Note: distance from hip (~0.84m) to (+0.08, 0.46 ankle, +0.44) is sqrt(0.16^2 + 0.38^2 + 0.44^2) = 0.60m < 0.768m!
          // Thus knee stays smoothly flexed (~42°) — ZERO straight-leg snap!
          const arcSide = -0.14 * Math.sin(Math.PI * clamp(u, 0, 1));
          const kx = mix(-0.11, 0.08 * intensity, whip) + arcSide;
          const ky = mix(0.20, 0.36 * clamp(intensity, 0.75, 1.15), whip);
          const kz = mix(-0.30, 0.44 * clamp(intensity, 0.75, 1.15), whip);
          legIk.feet.R.solePos.copy(legIk.localToWorld(kx, Math.max(0.02, ky), kz, new V3()));
          legIk.feet.R.pitch = mix(-0.32, 0.18, whip);
          state.maxKickLiftM = Math.max(state.maxKickLiftM, ky);
          state.maxKickFwdM = Math.max(state.maxKickFwdM, kz);

          // Counter-arm whip: left arm sweeps wide left-back, right arm swings across chest
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(-0.04, 0.32, whip), 0.30, mix(0.28, -0.06, whip)), {
            preset: 'splay_wide', elbowSpread: 0.78, hl: 0.032,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.28, -0.06, whip), 0.26, mix(-0.10, 0.24, whip)), {
            preset: 'fist', elbowSpread: 0.52, hl: 0.032,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.26 });
        },
      },
      {
        id: 'B4_follow_through_land',
        label: '中割4：踢球腿弧线回落踏稳地面，重心居中恢复自然站姿',
        nominalDur: 0.62,
        minDur: 0.52,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          applyStandingGroove(legIk, P, state.plantRoot.clone().lerp(state.baseRoot, k), state.standY, {
            swayX: mix(0.055, 0, k),
            bobY: mix(-0.045, 0, k),
            yawOffset: mix(0.28, 0, k),
            baseYaw: state.baseYaw,
            torsoPitch: mix(-0.10, 0.03, k),
            torsoRoll: mix(0.16, 0, k),
          });
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), k);
          legIk.feet.R.solePos.copy(legIk.localToWorld(
            mix(0.06, -0.085, k),
            mix(0.34, 0, quintic(Math.min(1, u * 1.18))),
            mix(0.42, 0, k),
            new V3(),
          ));
          legIk.feet.R.pitch = mix(0.16, 0, k);
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.32, 0.195, k), mix(0.30, -0.03, k), 0.04), {
            preset: 'relaxed', hl: 0.05,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.08, -0.195, k), mix(0.26, -0.03, k), mix(0.22, 0.04, k)), {
            preset: 'relaxed', hl: 0.05,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.20, shy: 0.35 });
        },
        onExit({ world, legIk, P, rig, state }) {
          snapBackToNeutralStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.maxKickLiftM >= 0.25 && state.maxKickFwdM >= 0.30,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_ronin_kick');
        emitFact('ronin_kick_completed', {
          maxKickLiftM: Number(state.maxKickLiftM.toFixed(3)),
          maxKickFwdM: Number(state.maxKickFwdM.toFixed(3)),
        });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) snapBackToNeutralStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M03: `shoulder_barge_dance` (铁山靠 / 唱跳运球)
  // ===========================================================================
  registry.register({
    id: 'shoulder_barge_dance',
    category: 'viral_dance',
    zh: 'M03 铁山靠/唱跳运球（微蹲跨步运球律动 → 蓄力拧髋沉肩寸劲铁山靠 → 背带耸肩卡点 → 收势）',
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
      state.maxBargeShift = 0;
    },
    breakdowns: [
      {
        id: 'B1_wide_stance_dribble',
        label: '中割1：跨步半蹲唱跳拍球两拍律动',
        nominalDur: 0.86,
        minDur: 0.72,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const stepK = quintic(Math.min(1, u * 2.4));
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.16, stepK), u < 0.35 ? bell(u / 0.35) * 0.03 : 0, 0, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.16, stepK), 0, 0, new V3()));
          const drib = Math.sin(u * Math.PI * 4.0);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.075 * stepK - 0.032 * Math.abs(drib),
            swayX: 0.035 * Math.sin(u * Math.PI * 2),
            baseYaw: state.baseYaw,
            torsoPitch: 0.12 * stepK,
          });
          // Right hand dribbles invisible basketball with crisp wrist pat
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.18, 0.16 - 0.11 * Math.max(0, drib), 0.25), {
            d1: [0, -0.25 - 0.35 * Math.max(0, drib), 0.92],
            d2: [0, -0.95, -0.2],
            preset: 'open_palm',
            elbowSpread: 0.56,
            hl: 0.03,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.19, 0.24, 0.18), {
            preset: 'open_palm', elbowSpread: 0.52, hl: 0.04,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.20 });
        },
        onExit({ legIk }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_tieshankao_barge',
        label: '中割2：反向蓄力后拧髋转肩爆发寸劲铁山靠撞击顿点',
        nominalDur: 0.76,
        minDur: 0.64,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          const snap = anticipationDriveSettle(u, { ant: 0.22, antEnd: 0.26, peakAt: 0.66, over: 0.09 });
          const shiftX = -0.135 * snap * intensity;
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: shiftX,
            bobY: -0.105 - 0.035 * Math.max(0, snap),
            yawOffset: 0.44 * snap, // Turn right shoulder into camera-right check!
            baseYaw: state.baseYaw,
            torsoPitch: 0.09,
            torsoRoll: -0.19 * snap,
            torsoYaw: 0.16 * snap,
          });
          P.shR.x += 0.15 * Math.max(0, snap);
          state.maxBargeShift = Math.max(state.maxBargeShift, Math.abs(shiftX));

          // Classic Tieshankao arm lock: right fist down-in at hip, left palm braced near right chest
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.17, 0.12, 0.16), {
            preset: 'fist', elbowSpread: 0.35, hl: 0.028,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.05, 0.30, 0.22), {
            preset: 'martial_palm', elbowSpread: 0.48, hl: 0.028,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.14 });
        },
      },
      {
        id: 'B3_shrug_pop_and_recover',
        label: '中割3：双肩交替耸肩抖胯卡点并收步还原',
        nominalDur: 0.90,
        minDur: 0.76,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const grooveW = u < 0.66 ? 1 : 1 - quintic((u - 0.66) / 0.34);
          const beat = beatSnapWave(u * Math.PI * 4.0, 1.9) * grooveW;
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: 0.065 * beat,
            bobY: -0.07 * grooveW,
            yawOffset: mix(0.44, 0, quintic(Math.min(1, u * 1.6))),
            baseYaw: state.baseYaw,
            torsoPitch: 0.05,
            torsoRoll: -0.09 * beat,
          });
          P.shL.x += Math.max(0, beat) * 0.15;
          P.shR.x += Math.max(0, -beat) * 0.15;

          if (u > 0.66) {
            const rk = quintic((u - 0.66) / 0.34);
            legIk.unlockFoot('L');
            legIk.unlockFoot('R');
            legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), rk);
            legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), rk);
          }
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.14, 0.195, u), mix(0.28, -0.03, quintic(u)), mix(0.18, 0.04, u)), {
            preset: u < 0.65 ? 'thumbs_up' : 'relaxed', hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.14, -0.195, u), mix(0.28, -0.03, quintic(u)), mix(0.18, 0.04, u)), {
            preset: u < 0.65 ? 'thumbs_up' : 'relaxed', hl: 0.04,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.22 });
        },
        onExit({ world, legIk, P, rig, state }) {
          snapBackToNeutralStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.maxBargeShift >= 0.08,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_shoulder_barge');
        emitFact('shoulder_barge_completed', { maxBargeShiftM: Number(state.maxBargeShift.toFixed(3)) });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) snapBackToNeutralStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M04: `flower_hands` (摇花手 — Seated L1 two-handed)
  // ===========================================================================
  registry.register({
    id: 'flower_hands',
    category: 'viral_dance',
    zh: 'M04 摇花手（双腕胸前交错8字连续翻转绕花 + 五指扇面绽放律动）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.5,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.rotCycles = 0;
    },
    breakdowns: [
      {
        id: 'B1_raise_wrists_center',
        label: '中割1：双手轻抬至胸前花手中心位',
        nominalDur: 0.40,
        minDur: 0.34,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(u);
          const tL = bodyLocalToWorld(world, rig, 0.065, 0.34, 0.27);
          const tR = bodyLocalToWorld(world, rig, -0.065, 0.34, 0.25);
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(tL, k), {
            d1: [-0.2, 0.92, 0.3], d2: [0, 0, 1], preset: 'open_palm', deskClearance: 0.08, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(tR, k), {
            d1: [0.2, 0.92, 0.3], d2: [0, 0, -1], preset: 'open_palm', deskClearance: 0.08, hl: 0.04,
          });
          enforceTwoHandSeparation(P, 0.042);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.24 });
        },
      },
      {
        id: 'B2_figure8_wrist_bloom',
        label: '中割2：双腕相位交替8字翻转绕花 + 肩头轻快摆动',
        nominalDur: 1.72,
        minDur: 1.72,
        drive(ctx, u) {
          const { world, rig, P, state, intensity = 1 } = ctx;
          const om = u * Math.PI * 8.0; // 4 full crisp flower-hand rotations
          state.rotCycles = Math.max(state.rotCycles, u * 4.0);
          const rX = 0.058 * intensity;
          const rY = 0.040 * intensity;

          const pL = bodyLocalToWorld(
            world, rig,
            0.052 + rX * Math.cos(om),
            0.35 + rY * Math.sin(2 * om),
            0.275 + 0.022 * Math.sin(om),
          );
          const pR = bodyLocalToWorld(
            world, rig,
            -0.052 - rX * Math.cos(om + Math.PI * 0.5),
            0.35 - rY * Math.sin(2 * om),
            0.245 - 0.022 * Math.sin(om),
          );

          // Smoothly rotate palm normals inside anatomical wrist cone (no 90° snap!)
          const nLx = Math.sin(om) * 0.72;
          const nLz = Math.cos(om) * 0.72;
          const nRx = -Math.sin(om + 1.2) * 0.72;
          const nRz = -Math.cos(om + 1.2) * 0.72;
          const preset = Math.sin(om * 1.5) > 0 ? 'splay_wide' : 'open_palm';

          setSafeHandTarget(world, rig, P, 'L', pL, {
            d1: [-0.22 * Math.cos(om), 0.94, 0.20],
            d2: [nLx, 0.15, nLz],
            preset,
            elbowSpread: 0.50,
            deskClearance: 0.09,
            hl: 0.026,
          });
          setSafeHandTarget(world, rig, P, 'R', pR, {
            d1: [0.22 * Math.cos(om), 0.94, 0.20],
            d2: [nRx, 0.15, nRz],
            preset,
            elbowSpread: 0.50,
            deskClearance: 0.09,
            hl: 0.026,
          });
          enforceTwoHandSeparation(P, 0.044);

          const groove = Math.sin(u * Math.PI * 4.0);
          P.lean.z = state.startLean.z + 0.075 * groove * intensity;
          P.head.z += -0.065 * groove * intensity;
          P.shL.x += 0.05 * Math.max(0, groove);
          P.shR.x += 0.05 * Math.max(0, -groove);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.28, shy: 0.25 });
        },
      },
      {
        id: 'B3_bloom_finish_lower',
        label: '中割3：花手定格展开后平稳落回桌面',
        nominalDur: 0.46,
        minDur: 0.38,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(u);
          P.lean.lerp(state.startLean, k);
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, k), {
            preset: 'relaxed', deskClearance: 0.03, hl: 0.05,
          });
          setSafeHandTarget(world, rig, P, 'R', P.R.pos.clone().lerp(state.startR, k), {
            preset: 'relaxed', deskClearance: 0.03, hl: 0.05,
          });
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.20 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.rotCycles >= 3.5,
      commit({ addEffect, emitFact }) {
        addEffect('performed_flower_hands');
        emitFact('flower_hands_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M05: `subject_three` (科目三 — Full-body standing)
  // ===========================================================================
  registry.register({
    id: 'subject_three',
    category: 'viral_dance',
    zh: 'M05 科目三（花手起势 → 左右折踝崴脚+钟摆扭胯+剑指横摆四连拍 → 绕头亮剑收势）',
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
      state.maxAnkleRoll = 0;
      state.maxHipPendulum = 0;
    },
    breakdowns: [
      {
        id: 'B1_step_out_wrist_roll',
        label: '中割1：分腿站位 + 胸前小花手起拍',
        nominalDur: 0.52,
        minDur: 0.44,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.135, k), bell(u) * 0.02, 0, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.135, k), 0, 0, new V3()));
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.045 * k,
            baseYaw: state.baseYaw,
          });
          const sp = Math.sin(u * Math.PI * 4) * 0.04;
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.06 + sp, 0.33, 0.25), {
            preset: 'sword_finger', hl: 0.035,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.06 - sp, 0.33, 0.23), {
            preset: 'sword_finger', hl: 0.035,
          });
          enforceTwoHandSeparation(P, 0.04);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.22 });
        },
        onExit({ legIk }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_ankle_roll_hip_pendulum',
        label: '中割2：标志性左右折踝翻脚 + 钟摆甩胯 + 双手剑指同步横扫四拍',
        nominalDur: 1.68,
        minDur: 1.45,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          const ph = u * Math.PI * 4.0; // 4 crisp Subject-3 beats!
          const beat = beatSnapWave(ph, 1.75);
          const sway = 0.118 * beat * intensity;
          const bounce = -0.052 - 0.042 * Math.abs(Math.sin(ph));

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: sway,
            bobY: bounce,
            yawOffset: -0.14 * beat,
            baseYaw: state.baseYaw,
            torsoPitch: 0.05,
            torsoRoll: -0.19 * beat * intensity, // Upper torso counter-tilts against hip pendulum!
            torsoYaw: 0.15 * beat,
          });

          // Signature Subject-3 outer-edge ankle roll on the unloaded foot!
          const rollL = Math.max(0, -beat) * 0.28 * intensity;
          const rollR = -Math.max(0, beat) * 0.28 * intensity;
          legIk.feet.L.roll = rollL;
          legIk.feet.R.roll = rollR;
          legIk.feet.L.pitch = -0.10 * Math.max(0, -beat);
          legIk.feet.R.pitch = -0.10 * Math.max(0, beat);
          state.maxAnkleRoll = Math.max(state.maxAnkleRoll, Math.abs(rollL), Math.abs(rollR));
          state.maxHipPendulum = Math.max(state.maxHipPendulum, Math.abs(sway));

          // Sword-finger hands sweep in parallel across waist/chest opposite to hip sway
          const armSwingX = -0.175 * beat * intensity;
          const armY = 0.26 + 0.055 * Math.abs(beat);
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.08 + armSwingX, armY, 0.26), {
            d1: [0.45 * beat, 0.72, 0.50], preset: 'sword_finger', elbowSpread: 0.55, hl: 0.032,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.08 + armSwingX, armY - 0.03, 0.24), {
            d1: [0.45 * beat, 0.72, 0.50], preset: 'sword_finger', elbowSpread: 0.55, hl: 0.032,
          });
          enforceTwoHandSeparation(P, 0.045);
          P.head.z += 0.08 * beat;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.26 });
        },
      },
      {
        id: 'B3_lasso_pose_and_close',
        label: '中割3：右手剑指绕头潇洒定点并收脚站稳',
        nominalDur: 0.84,
        minDur: 0.70,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const lassoW = u < 0.65 ? bell(u / 0.65) : 0;
          const rk = u > 0.60 ? quintic((u - 0.60) / 0.40) : 0;
          legIk.feet.L.roll = mix(legIk.feet.L.roll, 0, 0.25 + 0.75 * rk);
          legIk.feet.R.roll = mix(legIk.feet.R.roll, 0, 0.25 + 0.75 * rk);
          legIk.feet.L.pitch = 0;
          legIk.feet.R.pitch = 0;
          if (rk > 0) {
            legIk.unlockFoot('L');
            legIk.unlockFoot('R');
            legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), rk);
            legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), rk);
          }
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.045 * (1 - rk),
            baseYaw: state.baseYaw,
            torsoRoll: 0.08 * lassoW,
          });

          const ang = (u / 0.65) * Math.PI * 2;
          const rTarget = u < 0.65
            ? bodyLocalToWorld(world, rig, -0.16 + 0.08 * Math.cos(ang), 0.48 + 0.05 * Math.sin(ang), 0.22)
            : bodyLocalToWorld(world, rig, mix(-0.16, -0.195, rk), mix(0.42, -0.03, rk), mix(0.22, 0.04, rk));
          setSafeHandTarget(world, rig, P, 'R', rTarget, {
            preset: u < 0.68 ? 'sword_finger' : 'relaxed', elbowSpread: 0.68, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.18, 0.195, rk), mix(0.16, -0.03, rk), mix(0.16, 0.04, rk)), {
            preset: u < 0.68 ? 'sword_finger' : 'relaxed', elbowSpread: 0.50, hl: 0.045,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.24 });
        },
        onExit({ world, legIk, P, rig, state }) {
          snapBackToNeutralStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.maxAnkleRoll >= 0.15 && state.maxHipPendulum >= 0.07,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_subject_three');
        emitFact('subject_three_completed', {
          maxAnkleRollRad: Number(state.maxAnkleRoll.toFixed(3)),
          maxHipPendulumM: Number(state.maxHipPendulum.toFixed(3)),
        });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) snapBackToNeutralStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M06: `moonwalk_slide` (太空步 / 滑步 — Full-body on `stage_runway`)
  // ===========================================================================
  registry.register({
    id: 'moonwalk_slide',
    category: 'viral_dance',
    zh: 'M06 太空步/滑步（立踵压尖重心切换 + 三步零腾空摩擦平滑后撤步）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 7.0,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
      state.startRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.variant = args?.variant || 'normal';
      // 3 crisp glides backward along actor's -Z (0.18m per glide = 0.54m total)
      state.strideM = 0.18;
      state.totalSlideM = 0;
    },
    breakdowns: [
      {
        id: 'B1_pop_right_heel_prep',
        label: '中割1：右脚立踵拱膝承重、左脚贴地准备后滑，微低头帽檐姿态',
        nominalDur: 0.45,
        minDur: 0.38,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          const c = Math.cos(state.baseYaw);
          const s = Math.sin(state.baseYaw);
          const worldAt = (lx, ly, lz) => new V3(
            state.startRoot.x + lx * c + lz * s,
            ly,
            state.startRoot.z - lx * s + lz * c,
          );
          // Right foot pops heel up (toe tip planted on y=0: ankle lifts slightly with negative pitch)
          legIk.feet.R.solePos.copy(worldAt(-0.088, 0.022 * k, -0.04 * k));
          legIk.feet.R.pitch = -0.34 * k;
          legIk.feet.R.toePitch = 0.34 * k;
          // Left foot stays flat forward
          legIk.feet.L.solePos.copy(worldAt(0.088, 0, 0.08 * k));
          legIk.feet.L.pitch = 0;

          legIk.pelvisHeight = state.standY - 0.038 * k;
          P.lean.x = 0.08 * k;
          P.head.x += 0.12 * k;
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.19, 0.02, -0.04 * k), {
            preset: 'open_palm', hl: 0.045,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.19, 0.05, 0.08 * k), {
            preset: 'open_palm', hl: 0.045,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.14 });
        },
      },
      {
        id: 'B2_three_backslide_cycles',
        label: '中割2：三拍交替立踵换脚 + 平脚贴地摩擦向后滑行',
        nominalDur: 2.10,
        minDur: 1.80,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const c = Math.cos(state.baseYaw);
          const s = Math.sin(state.baseYaw);
          const worldAt = (lx, ly, lz) => new V3(
            state.startRoot.x + lx * c + lz * s,
            ly,
            state.startRoot.z - lx * s + lz * c,
          );

          // 3 discrete glides: i = 0 (L glides back while R popped), i = 1 (R glides back while L popped), i = 2 (L glides back while R popped)
          const scaled = clamp(u * 3.0, 0, 2.9999);
          const stepIdx = Math.floor(scaled);
          const su = scaled - stepIdx;
          // Crisp snap at first 14% for foot-role switch, smooth constant-friction glide over remaining 86%!
          const switchK = quintic(Math.min(1, su / 0.15));
          const glideK = su < 0.12 ? 0 : quintic((su - 0.12) / 0.88);

          const S = state.strideM;
          const rootBack = -(stepIdx + glideK) * S;
          state.totalSlideM = Math.max(state.totalSlideM, Math.abs(rootBack));
          legIk.rootPos.copy(worldAt(0, 0, rootBack));
          legIk.pelvisHeight = state.standY - 0.042 - 0.012 * Math.sin(su * Math.PI);

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');

          if (stepIdx % 2 === 0) {
            // R is stationary popped anchor at z = -stepIdx * S - 0.04; L glides flat from +0.08 - stepIdx*S to -0.10 - (stepIdx+1)*S
            const anchorZ = -stepIdx * S - 0.04;
            const glideStartZ = -stepIdx * S + 0.10;
            const glideEndZ = -(stepIdx + 1) * S - 0.08;
            legIk.feet.R.solePos.copy(worldAt(-0.088, 0.024 * switchK, anchorZ));
            legIk.feet.R.pitch = -0.35 * switchK;
            legIk.feet.R.toePitch = 0.35 * switchK;

            legIk.feet.L.solePos.copy(worldAt(0.088, 0, mix(glideStartZ, glideEndZ, glideK)));
            legIk.feet.L.pitch = mix(-0.35, 0, switchK);
            legIk.feet.L.toePitch = 0;
          } else {
            // L is stationary popped anchor; R glides flat backward!
            const anchorZ = -stepIdx * S - 0.08;
            const glideStartZ = -(stepIdx - 1) * S - 0.04;
            const glideEndZ = -(stepIdx + 1) * S - 0.06;
            legIk.feet.L.solePos.copy(worldAt(0.088, 0.024 * switchK, anchorZ));
            legIk.feet.L.pitch = -0.35 * switchK;
            legIk.feet.L.toePitch = 0.35 * switchK;

            legIk.feet.R.solePos.copy(worldAt(-0.088, 0, mix(glideStartZ, glideEndZ, glideK)));
            legIk.feet.R.pitch = mix(-0.35, 0, switchK);
            legIk.feet.R.toePitch = 0;
          }

          // Smooth counter-swinging arms & MJ forward-tilted neck groove
          const armSwing = Math.sin((stepIdx + su) * Math.PI) * 0.11;
          P.lean.x = 0.07;
          P.head.x += 0.13;
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.19, 0.03, -armSwing), {
            preset: 'open_palm', hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.19, 0.03, armSwing), {
            preset: 'open_palm', hl: 0.04,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.16 });
        },
      },
      {
        id: 'B3_settle_heels_flat',
        label: '中割3：在滑行终点落跟收拢双足站稳',
        nominalDur: 0.44,
        minDur: 0.36,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.pelvisHeight = mix(state.standY - 0.042, state.standY, k);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.pitch = mix(legIk.feet.L.pitch, 0, k);
          legIk.feet.R.pitch = mix(legIk.feet.R.pitch, 0, k);
          legIk.feet.L.toePitch = 0;
          legIk.feet.R.toePitch = 0;
          legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), k);
          legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), k);
          P.lean.x = mix(0.07, 0.03, k);
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.195, -0.03, 0.04), { preset: 'relaxed', hl: 0.05 });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.195, -0.03, 0.04), { preset: 'relaxed', hl: 0.05 });
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.22 });
        },
        onExit({ world, legIk, P, rig, state }) {
          // Commit new slid rootPos cleanly so walk_to('seat_approach') walks smoothly from here!
          const endRoot = legIk.rootPos.clone();
          snapBackToNeutralStanding(world, legIk, P, rig, endRoot, state.baseYaw, state.standY);
          world.actor.rootPos.copy(endRoot);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.totalSlideM >= 0.42,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_moonwalk');
        emitFact('moonwalk_completed', { backwardSlideM: Number(state.totalSlideM.toFixed(3)) });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.startRoot) {
        snapBackToNeutralStanding(world, legIk, P, rig, legIk.rootPos.clone(), state.baseYaw, state.standY);
      }
    },
  });

  // ===========================================================================
  // M07: `shuffle_dance` (鬼步舞 / 曳步舞 Running Man)
  // ===========================================================================
  registry.register({
    id: 'shuffle_dance',
    category: 'viral_dance',
    zh: 'M07 鬼步舞/曳步舞（原地奔跑式提膝+支撑脚后滑二拍卡点交替四循环）',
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
      state.maxStepLift = 0;
    },
    breakdowns: [
      {
        id: 'B1_running_man_4beats',
        label: '中割1：四拍标准 Running Man 提膝踩落与后撤滑踏交替',
        nominalDur: 2.15,
        minDur: 1.85,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const envW = windowEnvelope(u, 0.10, 0.12);
          const cyc = clamp(u * 4.0, 0, 3.999);
          const idx = Math.floor(cyc);
          const su = cyc - idx;
          const leadIsL = idx % 2 === 0;

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');

          // First half (su < 0.5): lead knee hitches up (`y=0.165m, z=0.04m`) while stance foot slides to center (`z=0`)
          // Second half (su >= 0.5): lead foot stamps down-forward (`z=+0.13m, y=0`) while stance foot slides back (`z=-0.13m`)
          let zL, yL, zR, yR;
          if (su < 0.5) {
            const k = quintic(su / 0.5);
            const hitchY = 0.165 * k * envW;
            const hitchZ = mix(-0.12, 0.04, k) * envW;
            const slideCenterZ = mix(0.12, 0.0, k) * envW;
            if (leadIsL) { zL = hitchZ; yL = hitchY; zR = slideCenterZ; yR = 0; }
            else         { zR = hitchZ; yR = hitchY; zL = slideCenterZ; yL = 0; }
            state.maxStepLift = Math.max(state.maxStepLift, hitchY);
          } else {
            const k = quintic((su - 0.5) / 0.5);
            const stampZ = mix(0.04, 0.13, k) * envW;
            const stampY = mix(0.165, 0, k) * envW;
            const slideBackZ = mix(0.0, -0.13, k) * envW;
            if (leadIsL) { zL = stampZ; yL = stampY; zR = slideBackZ; yR = 0; }
            else         { zR = stampZ; yR = stampY; zL = slideBackZ; yL = 0; }
          }

          legIk.feet.L.solePos.copy(legIk.localToWorld(0.09, yL, zL, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.09, yR, zR, new V3()));
          legIk.feet.L.pitch = zL < -0.06 ? -0.18 : 0;
          legIk.feet.R.pitch = zR < -0.06 ? -0.18 : 0;

          const drop = su >= 0.5 ? bell((su - 0.5) / 0.5) : 0;
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: (-0.035 - 0.045 * drop) * envW,
            yawOffset: (leadIsL ? -0.08 : 0.08) * drop * envW,
            baseYaw: state.baseYaw,
            torsoPitch: 0.07 * envW,
          });

          // Street-dance arm pump in opposition
          const pump = (leadIsL ? 1 : -1) * Math.sin(su * Math.PI) * envW;
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.17, 0.20 - 0.08 * pump, 0.16 - 0.10 * pump), {
            preset: 'fist', elbowSpread: 0.48, hl: 0.035,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.17, 0.20 + 0.08 * pump, 0.16 + 0.10 * pump), {
            preset: 'fist', elbowSpread: 0.48, hl: 0.035,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.25 });
        },
        onExit({ world, legIk, P, rig, state }) {
          snapBackToNeutralStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.maxStepLift >= 0.11,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_shuffle_dance');
        emitFact('shuffle_dance_completed', { maxStepLiftM: Number(state.maxStepLift.toFixed(3)) });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) snapBackToNeutralStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M08: `wipe_glass_dance` (擦玻璃 / 扭秧歌 — Seated L1 two-handed)
  // ===========================================================================
  registry.register({
    id: 'wipe_glass_dance',
    category: 'viral_dance',
    zh: 'M08 擦玻璃舞（双掌正对镜头近平面同步画圆擦拭 + 肩胸节拍摇摆）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.5,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.wipes = 0;
    },
    breakdowns: [
      {
        id: 'B1_palms_on_screen_pane',
        label: '中割1：双掌抬起贴向镜头前虚拟玻璃平面',
        nominalDur: 0.42,
        minDur: 0.35,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(u);
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(bodyLocalToWorld(world, rig, 0.14, 0.36, 0.32), k), {
            d1: [0, 1, 0], d2: [0, 0, 1], preset: 'open_palm', deskClearance: 0.08, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(bodyLocalToWorld(world, rig, -0.14, 0.36, 0.32), k), {
            d1: [0, 1, 0], d2: [0, 0, 1], preset: 'open_palm', deskClearance: 0.08, hl: 0.04,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.22 });
        },
      },
      {
        id: 'B2_rhythmic_glass_wipe',
        label: '中割2：双掌同步圆弧擦拭三圈 + 侧倾扭肩卡点',
        nominalDur: 1.75,
        minDur: 1.50,
        drive(ctx, u) {
          const { world, rig, P, state, intensity = 1 } = ctx;
          // 3 rhythmic wipe circles with slight squeak-pause snap!
          const th = u * Math.PI * 6.0;
          state.wipes = Math.max(state.wipes, u * 3.0);
          const cx = Math.cos(th) * 0.068 * intensity;
          const cy = Math.sin(th) * 0.062 * intensity;

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.14 + cx, 0.36 + cy, 0.32), {
            d1: [-0.18 * Math.sin(th), 0.98, 0.05],
            d2: [0, 0, 1],
            preset: 'splay_wide',
            elbowSpread: 0.56,
            deskClearance: 0.09,
            hl: 0.03,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.14 + cx, 0.36 + cy, 0.32), {
            d1: [-0.18 * Math.sin(th), 0.98, 0.05],
            d2: [0, 0, 1],
            preset: 'splay_wide',
            elbowSpread: 0.56,
            deskClearance: 0.09,
            hl: 0.03,
          });
          enforceTwoHandSeparation(P, 0.08);

          P.lean.z = state.startLean.z - cx * 1.35;
          P.lean.x = state.startLean.x + 0.04;
          P.head.z += cx * 0.95;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.26 });
        },
      },
      {
        id: 'B3_lower_palms',
        label: '中割3：放松手腕落回桌面',
        nominalDur: 0.42,
        minDur: 0.35,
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
      predicate: ({ state }) => state.wipes >= 2.5,
      commit({ addEffect, emitFact }) {
        addEffect('performed_wipe_glass');
        emitFact('wipe_glass_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M09: `leek_cheer_call` (甩葱 / 拿笔打Call — Seated L1 holding pen!)
  // ===========================================================================
  registry.register({
    id: 'leek_cheer_call',
    category: 'viral_dance',
    zh: 'M09 甩葱/拿笔打Call（右手握笔当应援棒8字挥舞 + 双手三次打Call上举节拍）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.5,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.hadPen = P.penHeld > 0.5;
      state.variant = args?.variant || 'normal';
      state.pumps = 0;
    },
    breakdowns: [
      {
        id: 'B1_leek_twirl_swing',
        label: '中割1：右手持笔轻快8字甩葱挥舞 + 脑袋轻点打拍',
        nominalDur: 1.05,
        minDur: 0.88,
        drive(ctx, u) {
          const { world, rig, P, state, intensity = 1 } = ctx;
          const envW = windowEnvelope(u, 0.18, 0.10);
          const ph = u * Math.PI * 6.0;
          const targetR = bodyLocalToWorld(
            world, rig,
            -0.16 + 0.065 * Math.cos(ph) * intensity,
            0.35 + 0.055 * Math.sin(2 * ph) * intensity,
            0.25,
          );
          const targetL = bodyLocalToWorld(world, rig, 0.16, 0.28 + 0.025 * Math.sin(ph), 0.23);

          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(targetR, envW), {
            d1: [0.35 * Math.sin(ph), 0.85, 0.35],
            preset: 'relaxed',
            deskClearance: 0.08,
            hl: 0.032,
          });
          if (state.hadPen) { P.R.grip = 'pen'; P.R.eff = 'wrist'; P.penHeld = 1; }
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(targetL, envW), {
            preset: 'fist', deskClearance: 0.06, hl: 0.04,
          });
          P.head.z += 0.07 * Math.sin(ph * 0.5);
          P.head.x += 0.04 * Math.abs(Math.sin(ph));
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.28 });
        },
      },
      {
        id: 'B2_triple_wotagei_pump',
        label: '中割2：双手同步三次应援上举打Call（「嗨！嗨！嗨！」）',
        nominalDur: 1.15,
        minDur: 0.96,
        drive(ctx, u) {
          const { world, rig, P, state, intensity = 1 } = ctx;
          const pump = Math.max(0, Math.sin(u * Math.PI * 3.0));
          state.pumps = Math.max(state.pumps, u * 3.0);
          const lift = 0.30 + 0.145 * pump * intensity;
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.17, lift, 0.24 + 0.04 * pump), {
            d1: [0, 0.95, 0.25], preset: 'fist', elbowSpread: 0.58, deskClearance: 0.08, hl: 0.03,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.17, lift, 0.24 + 0.04 * pump), {
            d1: [0, 0.95, 0.25], preset: 'fist', elbowSpread: 0.58, deskClearance: 0.08, hl: 0.03,
          });
          if (state.hadPen) { P.R.grip = 'pen'; P.penHeld = 1; }
          P.lean.x = state.startLean.x - 0.04 * pump;
          P.head.x += -0.06 * pump;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.30 });
        },
      },
      {
        id: 'B3_return_desk',
        label: '中割3：落手恢复书页握笔姿态',
        nominalDur: 0.42,
        minDur: 0.34,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(u);
          P.lean.lerp(state.startLean, k);
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, k), { preset: 'relaxed', hl: 0.05 });
          setSafeHandTarget(world, rig, P, 'R', P.R.pos.clone().lerp(state.startR, k), { preset: 'relaxed', hl: 0.05 });
          if (state.hadPen) { P.R.grip = 'pen'; P.R.eff = 'pen'; P.penHeld = 1; }
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.18 });
        },
        onExit({ rig, P }) {
          clearPerformanceMood(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.pumps >= 2.5,
      commit({ addEffect, emitFact }) {
        addEffect('performed_leek_cheer_call');
        emitFact('leek_cheer_call_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M10: `popping_wave` (机械舞 / 电流波浪 — Seated L1 two-handed)
  // ===========================================================================
  registry.register({
    id: 'popping_wave',
    category: 'viral_dance',
    zh: 'M10 机械舞/电流波浪（双臂平展逐关节高斯电流传导 + 机械顿点震颤）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 6.0,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.wavePeak = 0;
    },
    breakdowns: [
      {
        id: 'B1_robot_frame_lock',
        label: '中割1：卡点抬臂定格进入水平电流传导架势',
        nominalDur: 0.44,
        minDur: 0.36,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          rig._allowWideSeatedArm = true;
          const k = quintic(u);
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(bodyLocalToWorld(world, rig, 0.31, 0.35, 0.21), k), {
            d1: [0.85, 0.05, 0.45], d2: [0, -1, 0.1], preset: 'open_palm', elbowSpread: 0.75, deskClearance: 0.10, hl: 0.032,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(bodyLocalToWorld(world, rig, -0.31, 0.35, 0.21), k), {
            d1: [-0.85, 0.05, 0.45], d2: [0, -1, 0.1], preset: 'open_palm', elbowSpread: 0.75, deskClearance: 0.10, hl: 0.032,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.08 });
        },
      },
      {
        id: 'B2_seven_joint_electric_wave',
        label: '中割2：左指→左腕→左肘→左肩→胸颈横移→右肩→右肘→右腕往返电流波浪与顿点',
        nominalDur: 1.80,
        minDur: 1.55,
        drive(ctx, u) {
          const { world, rig, P, state, intensity = 1 } = ctx;
          rig._allowWideSeatedArm = true;
          // Quantize time lightly (18 Hz) for authentic popping robotic dime-stop texture, smoothed by 0.025s spring!
          const qU = u * 0.65 + (Math.round(u * 28) / 28) * 0.35;
          // Wave front sweeps s ∈ [-1.2 .. +1.2] (L -> R on first half, R -> L on second half)
          const s = qU < 0.5 ? mix(-1.25, 1.25, qU * 2) : mix(1.25, -1.25, (qU - 0.5) * 2);
          const pulse = (center) => Math.exp(-(((s - center) / 0.28) ** 2));

          const wWristL = pulse(-0.90) * intensity;
          const wShL = pulse(-0.42) * intensity;
          const wChest = pulse(0.0) * intensity;
          const wShR = pulse(0.42) * intensity;
          const wWristR = pulse(0.90) * intensity;
          state.wavePeak = Math.max(state.wavePeak, wChest, wWristL);

          P.shL.x += 0.16 * wShL;
          P.shR.x += 0.16 * wShR;
          P.lean.z = state.startLean.z + 0.08 * (wShL - wShR);
          P.lean.x = state.startLean.x - 0.05 * wChest;
          P.head.y += 0.08 * (wShR - wShL);

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.31, 0.35 + 0.075 * wWristL, 0.21), {
            d1: [0.82, 0.48 * (wWristL - 0.3), 0.35],
            d2: [0, -1, 0.15],
            preset: wWristL > 0.45 ? 'splay_wide' : 'open_palm',
            elbowSpread: 0.72 + 0.15 * wShL,
            elbowDown: -0.55 + 0.35 * pulse(-0.65),
            deskClearance: 0.10,
            hl: 0.024,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.31, 0.35 + 0.075 * wWristR, 0.21), {
            d1: [-0.82, 0.48 * (wWristR - 0.3), 0.35],
            d2: [0, -1, 0.15],
            preset: wWristR > 0.45 ? 'splay_wide' : 'open_palm',
            elbowSpread: 0.72 + 0.15 * wShR,
            elbowDown: -0.55 + 0.35 * pulse(0.65),
            deskClearance: 0.10,
            hl: 0.024,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.10 });
        },
      },
      {
        id: 'B3_robot_powerdown_return',
        label: '中割3：顿点解锁平顺回落桌面',
        nominalDur: 0.44,
        minDur: 0.36,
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
      predicate: ({ state }) => state.wavePeak >= 0.7,
      commit({ addEffect, emitFact }) {
        addEffect('performed_popping_wave');
        emitFact('popping_wave_completed');
      },
    },
    cleanup({ rig, P }) {
      clearPerformanceMood(rig, P);
    },
  });

  // ===========================================================================
  // M11: `penguin_crab_walk` (企鹅摇 / 螃蟹步 — Full-body standing)
  // ===========================================================================
  registry.register({
    id: 'penguin_crab_walk',
    category: 'viral_dance',
    zh: 'M11 企鹅摇/螃蟹步（半蹲翻掌企鹅摇摆 + 横向蟹步夹钳左右平移回中）',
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
      state.maxWaddleX = 0;
    },
    breakdowns: [
      {
        id: 'B1_penguin_flippers_waddle',
        label: '中割1：半蹲外八脚、双腕平折如企鹅鳍翅左右摇摆四下',
        nominalDur: 1.25,
        minDur: 1.05,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          const envW = windowEnvelope(u, 0.16, 0.10);
          const wad = Math.sin(u * Math.PI * 4.0) * envW;
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(0.11, Math.max(0, -wad) * 0.035, 0, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.11, Math.max(0, wad) * 0.035, 0, new V3()));
          legIk.feet.L.yaw = state.baseYaw + 0.22 * envW;
          legIk.feet.R.yaw = state.baseYaw - 0.22 * envW;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: 0.075 * wad * intensity,
            bobY: -0.105 * envW,
            baseYaw: state.baseYaw,
            torsoPitch: 0.06 * envW,
            torsoRoll: -0.18 * wad * intensity,
          });
          // Penguin flipper hands splayed horizontally near hips!
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.26, 0.02 + 0.03 * wad, 0.08), {
            d1: [0.85, -0.35, 0.3], d2: [0, -1, 0], preset: 'open_palm', elbowSpread: 0.45, hl: 0.038,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.26, 0.02 - 0.03 * wad, 0.08), {
            d1: [-0.85, -0.35, 0.3], d2: [0, -1, 0], preset: 'open_palm', elbowSpread: 0.45, hl: 0.038,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.26, shy: 0.2 });
        },
      },
      {
        id: 'B2_crab_sidestep_pincers',
        label: '中割2：举起V字蟹钳横移两步再横移回原位',
        nominalDur: 1.45,
        minDur: 1.25,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          // Smooth lateral crab excursion (+0.18m left -> -0.14m right -> 0.0m center)
          const latShift = Math.sin(u * Math.PI * 2.0) * 0.175 * windowEnvelope(u, 0.12, 0.18);
          state.maxWaddleX = Math.max(state.maxWaddleX, Math.abs(latShift));
          const stepLift = Math.abs(Math.sin(u * Math.PI * 6.0)) * 0.035 * (u < 0.85 ? 1 : 0);

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: latShift,
            bobY: -0.135 * (1 - quintic(Math.max(0, (u - 0.78) / 0.22))),
            baseYaw: state.baseYaw,
            torsoPitch: 0.05,
          });
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(0.14 - 0.055 * quintic(Math.max(0, (u - 0.78) / 0.22)), stepLift, 0, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.14 + 0.055 * quintic(Math.max(0, (u - 0.78) / 0.22)), stepLift * 0.8, 0, new V3()));

          // Cute raised V-pincer hands snapping open/closed
          const rk = quintic(Math.max(0, (u - 0.80) / 0.20));
          const snapPreset = Math.sin(u * Math.PI * 8.0) > 0 ? 'v_peace' : 'pinch';
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.24, 0.195, rk), mix(0.42, -0.03, rk), mix(0.18, 0.04, rk)), {
            d1: [0.3, 0.92, 0.2], preset: rk > 0.3 ? 'relaxed' : snapPreset, elbowSpread: 0.72, hl: 0.04,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.24, -0.195, rk), mix(0.42, -0.03, rk), mix(0.18, 0.04, rk)), {
            d1: [-0.3, 0.92, 0.2], preset: rk > 0.3 ? 'relaxed' : snapPreset, elbowSpread: 0.72, hl: 0.04,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.28, shy: 0.25 });
        },
        onExit({ world, legIk, P, rig, state }) {
          snapBackToNeutralStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.maxWaddleX >= 0.10,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_penguin_crab');
        emitFact('penguin_crab_completed', { maxLateralM: Number(state.maxWaddleX.toFixed(3)) });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) snapBackToNeutralStanding(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });
}
