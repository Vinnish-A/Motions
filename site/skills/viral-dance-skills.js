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

function setRelaxedSideArms(world, rig, P, blendFromCurrent = 1.0, hl = 0.048) {
  for (const [sd, sgn] of [['L', 1], ['R', -1]]) {
    const restPt = bodyLocalToWorld(world, rig, 0.205 * sgn, -0.03, 0.055);
    const cur = blendFromCurrent >= 0.999 ? restPt : P[sd].pos.clone().lerp(restPt, blendFromCurrent);
    setSafeHandTarget(world, rig, P, sd, cur, {
      d1: [0.06 * sgn, -0.95, 0.28],
      d2: [-0.95 * sgn, -0.08, 0.28],
      preset: 'relaxed',
      elbowSpread: 0.34,
      elbowDown: -0.86,
      hl,
    });
  }
}

function snapBackToNeutralStanding(world, legIk, P, rig, baseRoot, baseYaw, standY) {
  legIk.rootPos.copy(baseRoot);
  legIk.rootYaw = baseYaw;
  legIk.pelvisHeight = standY;
  legIk.resetPelvisTilt?.(false);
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
    zh: 'M01 闪身步/蝴蝶步（碎步弹簧垫步 → 内外八蝴蝶碎步+左右连续拳击摇闪 → U型下潜划弧摇闪 → 回位收架）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.2,
    preconditions({ world }) {
      if (world.actor.posture !== 'standing' || !world.legIk.enabled) return { ok: false, reason: 'must_be_standing' };
      return { ok: true };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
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
        label: '中割1：轻巧前后分腿弹性垫步进入标准紧凑拳击高抱架',
        nominalDur: 0.48,
        minDur: 0.40,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          const hop = Math.sin(Math.PI * u);
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.135, k), hop * 0.028, 0.105 * k, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.135, k), hop * 0.020, -0.095 * k, new V3()));
          legIk.feet.L.yaw = state.baseYaw + 0.12 * k;
          legIk.feet.R.yaw = state.baseYaw - 0.18 * k;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.052 * k,
            yawOffset: 0.20 * k,
            baseYaw: state.baseYaw,
            torsoPitch: 0.09 * k,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.145, 0.375, 0.275), {
            d1: [-0.10, 0.94, 0.32],
            d2: [-0.80, -0.08, 0.58],
            preset: 'fist',
            elbowSpread: 0.38,
            elbowDown: -0.78,
            hl: 0.032,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.145, 0.355, 0.235), {
            d1: [0.10, 0.94, 0.32],
            d2: [0.80, -0.08, 0.58],
            preset: 'fist',
            elbowSpread: 0.38,
            elbowDown: -0.78,
            hl: 0.032,
          });
          enforceTwoHandSeparation(P, 0.134);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.18 });
        },
      },
      {
        id: 'B2_butterfly_slip_feints',
        label: '中割2：内外八蝴蝶碎步高频弹跳 + 左右连续拳击闪身摇躲',
        nominalDur: 1.34,
        minDur: 1.15,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');

          // 6 crisp butterfly hops with wide toes-in / toes-out swivel + 3 sharp boxing slips paired with snapping counter-jabs!
          const hopPh = u * Math.PI * 6.0;
          const bfly = Math.sin(hopPh);
          const hopLift = Math.max(0, Math.abs(bfly) - 0.12) * 0.072;
          const slipPh = u * Math.PI * 3.0;
          const slipWave = beatSnapWave(slipPh, 2.05);
          const slip = slipWave * 0.178 * intensity;
          const jabL = Math.max(0, -slipWave); // Slip right -> snap left jab!
          const jabR = Math.max(0, slipWave);  // Slip left -> snap right cross!
          const bounce = -0.062 - 0.065 * (1 - Math.abs(bfly));

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: slip,
            bobY: bounce,
            surgeZ: 0.055 * Math.max(jabL, jabR),
            yawOffset: 0.22 - slip * 1.35,
            baseYaw: state.baseYaw,
            torsoPitch: 0.13 + 0.06 * Math.abs(slipWave),
            torsoRoll: -slip * 1.65,
            torsoYaw: slip * 1.25,
          });

          // Wide athletic butterfly step: feet flare out/in (`0.12..0.24m`) with unmistakable ±0.38 rad toe-in/toe-out swivel!
          const spreadX = 0.175 + 0.068 * bfly;
          legIk.feet.L.solePos.copy(legIk.localToWorld(spreadX + slip * 0.22, hopLift, 0.115 - 0.075 * bfly, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-spreadX + slip * 0.22, hopLift * 0.92, -0.105 + 0.075 * bfly, new V3()));
          legIk.feet.L.yaw = legIk.rootYaw + 0.44 * bfly;
          legIk.feet.R.yaw = legIk.rootYaw - 0.44 * bfly;
          legIk.feet.L.roll = -0.18 * bfly;
          legIk.feet.R.roll = 0.18 * bfly;
          legIk.feet.L.pitch = slip < -0.03 ? -0.20 : -0.12 * (hopLift / 0.072);
          legIk.feet.R.pitch = slip > 0.03 ? -0.20 : -0.12 * (hopLift / 0.072);

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.155, 0.085, jabL), mix(0.365, 0.425, jabL), mix(0.255, 0.435, jabL)), {
            d1: [mix(-0.10, -0.04, jabL), mix(0.92, 0.12, jabL), mix(0.36, 0.99, jabL)],
            d2: [mix(-0.80, -0.15, jabL), mix(-0.08, -0.98, jabL), mix(0.58, 0.12, jabL)],
            preset: 'fist',
            elbowSpread: mix(0.40, 0.48, jabL),
            elbowDown: mix(-0.78, -0.62, jabL),
            minChordRatio: mix(0.48, 0.88, jabL),
            hl: 0.016,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.155, -0.085, jabR), mix(0.345, 0.415, jabR), mix(0.225, 0.425, jabR)), {
            d1: [mix(0.10, 0.04, jabR), mix(0.92, 0.12, jabR), mix(0.36, 0.99, jabR)],
            d2: [mix(0.80, 0.15, jabR), mix(-0.08, -0.98, jabR), mix(0.58, 0.12, jabR)],
            preset: 'fist',
            elbowSpread: mix(0.40, 0.48, jabR),
            elbowDown: mix(-0.78, -0.62, jabR),
            minChordRatio: mix(0.48, 0.88, jabR),
            hl: 0.016,
          });
          enforceTwoHandSeparation(P, 0.105);
          P.head.z += -slip * 0.75;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.22 });
          state.maxHeadSlipM = Math.max(state.maxHeadSlipM, Math.abs(slip));
        },
      },
      {
        id: 'B3_deep_u_weave_roll',
        label: '中割3：23cm深潜U型拳击摇闪划弧 + 起身摆拳反击急停并收步回正',
        nominalDur: 1.02,
        minDur: 0.84,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          const dip = u < 0.56 ? bell(u / 0.56, 1.05) : 0;
          const hookPop = (u >= 0.46 && u < 0.76) ? bell((u - 0.46) / 0.30, 0.75) : 0;
          const rk = u >= 0.72 ? quintic((u - 0.72) / 0.28) : 0;
          const uArcX = u < 0.56
            ? Math.cos((u / 0.56) * Math.PI) * 0.185 * intensity
            : mix(-0.185 * intensity, 0, quintic((u - 0.56) / 0.44));
          const bob = (-0.235 * dip - 0.065 * hookPop) * intensity;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: uArcX,
            surgeZ: 0.065 * dip + 0.055 * hookPop,
            bobY: bob,
            yawOffset: mix(0.22 - 0.34 * hookPop, 0, rk),
            baseYaw: state.baseYaw,
            torsoPitch: 0.08 + 0.36 * dip,
            torsoRoll: -uArcX * 1.35,
            torsoYaw: -0.30 * hookPop,
          });
          state.minDipY = Math.min(state.minDipY, legIk.pelvisHeight);

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.roll = 0;
          legIk.feet.R.roll = 0;
          if (rk > 0) {
            legIk.feet.L.pitch = 0;
            legIk.feet.R.pitch = 0;
            legIk.feet.L.yaw = mix(legIk.feet.L.yaw, state.baseYaw, rk);
            legIk.feet.R.yaw = mix(legIk.feet.R.yaw, state.baseYaw, rk);
            legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), rk);
            legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), rk);
            setRelaxedSideArms(world, rig, P, rk, 0.038);
          } else {
            legIk.feet.L.solePos.copy(legIk.localToWorld(0.225, 0, 0.095, new V3()));
            legIk.feet.R.solePos.copy(legIk.localToWorld(-0.225, 0.035 * hookPop, -0.085, new V3()));
            legIk.feet.R.toePitch = 0.30 * hookPop;
            // Lead left check-hook whips across at shoulder height with forearm-collinear punching fist (zero dog-paw wrist!)
            setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.185, -0.025, hookPop), mix(0.325, 0.425, hookPop), mix(0.275, 0.375, hookPop)), {
              d1: [mix(-0.08, -0.78, hookPop), mix(0.76, 0.14, hookPop), mix(0.64, 0.60, hookPop)],
              d2: [mix(-0.82, -0.15, hookPop), mix(-0.14, -0.96, hookPop), mix(0.55, 0.22, hookPop)],
              preset: 'fist',
              elbowSpread: mix(0.42, 0.72, hookPop),
              elbowDown: mix(-0.76, -0.34, hookPop),
              allowVogueFrame: hookPop > 0.3,
              hl: 0.018,
            });
            setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.155, 0.355, 0.245), {
              d1: [0.08, 0.78, 0.62],
              d2: [0.82, -0.12, 0.56],
              preset: 'fist',
              elbowSpread: 0.40,
              elbowDown: -0.76,
              hl: 0.022,
            });
            enforceTwoHandSeparation(P, 0.105);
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
    zh: 'M02 浪子踢球/空气抽射（踩单车假动作晃身 → 左脚踏稳右腿后折叠拉弓蓄力 → 反仰平衡拧髋凌空大摆腿抽射 → 弧线回落收步）',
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
          legIk.lockFoot('L', legIk.localToWorld(0.115, 0, 0, new V3()));
          legIk.unlockFoot('R');
          // Right foot circles cleanly outside-front over imaginary ball (always >= 12cm clear of left shin!)
          const ang = u * Math.PI * 2;
          const rz = 0.19 * Math.sin(u * Math.PI);
          const rx = -0.145 + 0.085 * Math.sin(ang);
          const ry = 0.095 * bell(u);
          legIk.feet.R.solePos.copy(legIk.localToWorld(rx, ry, rz, new V3()));
          legIk.feet.R.pitch = -0.14 * bell(u);

          const feintX = -0.095 * Math.sin(ang) * intensity;
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: feintX,
            bobY: -0.050 * bell(u),
            baseYaw: state.baseYaw,
            torsoPitch: 0.11 * bell(u),
            torsoRoll: feintX * 1.45,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.24, 0.14, 0.17), {
            d1: [0.22, -0.68, 0.70],
            d2: [-0.88, -0.25, 0.40],
            preset: 'open_palm',
            elbowSpread: 0.50,
            elbowDown: -0.74,
            hl: 0.040,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.24, 0.12, 0.14), {
            d1: [-0.22, -0.68, 0.70],
            d2: [0.88, -0.25, 0.40],
            preset: 'open_palm',
            elbowSpread: 0.50,
            elbowDown: -0.74,
            hl: 0.040,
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
          const c = Math.cos(state.baseYaw);
          const s = Math.sin(state.baseYaw);
          state.plantRoot = new V3(state.baseRoot.x + 0.10 * s, 0, state.baseRoot.z + 0.10 * c);
          const plantL = new V3(state.plantRoot.x + 0.115 * c, 0, state.plantRoot.z - 0.115 * s);
          legIk.lockFoot('L', plantL);
          legIk.unlockFoot('R');
        },
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          applyStandingGroove(legIk, P, state.baseRoot.clone().lerp(state.plantRoot, k), state.standY, {
            swayX: 0.060 * k,
            bobY: -0.058 * k,
            yawOffset: -0.28 * k,
            baseYaw: state.baseYaw,
            torsoPitch: 0.15 * k,
            torsoYaw: 0.22 * k,
            torsoRoll: 0.10 * k,
          });
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.125, 0.22 * k, -0.31 * k, new V3()));
          legIk.feet.R.pitch = -0.35 * k;

          // Left arm sweeps across front chest safely at z = 0.30m; right arm opens wide-side at z = 0.02m (zero posterior twist!)
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.24, 0.04, k), mix(0.14, 0.28, k), mix(0.17, 0.31, k)), {
            d1: [-0.62, 0.25, 0.74],
            d2: [-0.30, -0.88, 0.36],
            preset: 'open_palm',
            elbowSpread: 0.52,
            elbowDown: -0.68,
            hl: 0.036,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.24, -0.30, k), mix(0.12, 0.20, k), mix(0.14, 0.02, k)), {
            d1: [-0.68, -0.58, 0.44],
            d2: [0.68, -0.52, 0.50],
            preset: 'open_palm',
            elbowSpread: 0.54,
            elbowDown: -0.68,
            hl: 0.036,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.16 });
        },
      },
      {
        id: 'B3_whip_volley_strike',
        label: '中割3：转髋反仰平衡凌空大弧线脚背抽射 + 左臂外展反拉',
        safeInterrupt: false,
        nominalDur: 0.60,
        minDur: 0.50,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          const whip = clamp(anticipationDriveSettle(u, { ant: 0.04, antEnd: 0.10, peakAt: 0.74, over: 0.06 }), -0.1, 1.06);
          // True footballer instep volley dynamic counter-lean (`torsoPitch -> -0.21, torsoRoll -> +0.23`)!
          applyStandingGroove(legIk, P, state.plantRoot, state.standY, {
            swayX: 0.068,
            bobY: -0.048,
            yawOffset: mix(-0.28, 0.30 * intensity, whip),
            baseYaw: state.baseYaw,
            torsoPitch: mix(0.15, -0.21 * intensity, whip),
            torsoRoll: mix(0.10, 0.23 * intensity, whip),
            torsoYaw: mix(0.22, -0.24, whip),
          });

          const arcSide = -0.135 * Math.sin(Math.PI * clamp(u, 0, 1));
          const kx = mix(-0.125, 0.015 * intensity, whip) + arcSide;
          const ky = mix(0.22, 0.42 * clamp(intensity, 0.78, 1.12), whip);
          const kz = mix(-0.31, 0.47 * clamp(intensity, 0.78, 1.12), whip);
          legIk.feet.R.solePos.copy(legIk.localToWorld(kx, Math.max(0.02, ky), kz, new V3()));
          legIk.feet.R.pitch = mix(-0.35, 0.22, whip);
          state.maxKickLiftM = Math.max(state.maxKickLiftM, ky);
          state.maxKickFwdM = Math.max(state.maxKickFwdM, kz);

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.04, 0.33, whip), mix(0.28, 0.31, whip), mix(0.31, 0.06, whip)), {
            d1: [0.76, 0.18, 0.62],
            d2: [-0.35, -0.82, 0.45],
            preset: 'splay_wide',
            elbowSpread: 0.58,
            elbowDown: -0.62,
            hl: 0.028,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.30, -0.10, whip), mix(0.20, 0.28, whip), mix(0.02, 0.27, whip)), {
            d1: [0.35, 0.45, 0.82],
            d2: [0.72, -0.35, 0.60],
            preset: 'fist',
            elbowSpread: 0.46,
            elbowDown: -0.72,
            hl: 0.028,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.28 });
        },
      },
      {
        id: 'B4_follow_through_land',
        label: '中割4：踢球腿外弧线回落踏稳地面，重心居中恢复自然站姿',
        nominalDur: 0.62,
        minDur: 0.52,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          applyStandingGroove(legIk, P, state.plantRoot.clone().lerp(state.baseRoot, k), state.standY, {
            swayX: mix(0.068, 0, k),
            bobY: mix(-0.048, 0, k),
            yawOffset: mix(0.30, 0, k),
            baseYaw: state.baseYaw,
            torsoPitch: mix(-0.19, 0.03, k),
            torsoRoll: mix(0.22, 0, k),
          });
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), k);
          const outerClear = -0.055 * Math.sin(Math.PI * u);
          legIk.feet.R.solePos.copy(legIk.localToWorld(
            mix(0.01, -0.085, k) + outerClear,
            mix(0.38, 0, quintic(Math.min(1, u * 1.22))),
            mix(0.44, 0, k),
            new V3(),
          ));
          legIk.feet.R.pitch = mix(0.20, 0, k);

          const startL = bodyLocalToWorld(world, rig, 0.33, 0.31, 0.06);
          const startR = bodyLocalToWorld(world, rig, -0.10, 0.28, 0.27);
          const restL = bodyLocalToWorld(world, rig, 0.205, -0.03, 0.055);
          const restR = bodyLocalToWorld(world, rig, -0.205, -0.03, 0.055);
          setSafeHandTarget(world, rig, P, 'L', startL.lerp(restL, k), {
            d1: [mix(0.76, 0.06, k), mix(0.18, -0.95, k), mix(0.62, 0.28, k)],
            d2: [mix(-0.35, -0.95, k), mix(-0.82, -0.08, k), mix(0.45, 0.28, k)],
            preset: 'relaxed',
            elbowSpread: 0.38,
            elbowDown: -0.82,
            hl: 0.045,
          });
          setSafeHandTarget(world, rig, P, 'R', startR.lerp(restR, k), {
            d1: [mix(0.35, -0.06, k), mix(0.45, -0.95, k), mix(0.82, 0.28, k)],
            d2: [mix(0.72, 0.95, k), mix(-0.35, -0.08, k), mix(0.60, 0.28, k)],
            preset: 'relaxed',
            elbowSpread: 0.38,
            elbowDown: -0.82,
            hl: 0.045,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.20, shy: 0.32 });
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
    zh: 'M03 铁山靠/唱跳运球（阔步半蹲拍球唱跳律动 → 拧髋沉肩二连寸劲铁山靠撞击 → 勾背带裤高频抖肩顶胯卡点 → 收势）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.2,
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
        label: '中割1：大幅交叉步跨下/体前换手拍球 + 单手旋球起势',
        nominalDur: 0.96,
        minDur: 0.80,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const stepK = quintic(Math.min(1, u * 2.2));
          const crossSw = Math.sin(u * Math.PI * 2.0);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          // Wide athletic crossover step (`±0.22m` + foot lift) instead of welded feet!
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.215, stepK) + 0.065 * Math.max(0, crossSw), u < 0.42 ? bell(u / 0.42) * 0.085 : 0, 0.095 * crossSw, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.215, stepK) + 0.065 * Math.min(0, crossSw), (u >= 0.42 && u < 0.84) ? bell((u - 0.42) / 0.42) * 0.085 : 0, -0.095 * crossSw, new V3()));
          legIk.feet.L.yaw = state.baseYaw + 0.18 * stepK;
          legIk.feet.R.yaw = state.baseYaw - 0.18 * stepK;

          const drib = Math.sin(u * Math.PI * 4.0);
          const downPat = Math.max(0, drib);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.105 * stepK - 0.058 * downPat,
            swayX: 0.125 * crossSw,
            yawOffset: -0.18 * crossSw,
            baseYaw: state.baseYaw,
            torsoPitch: 0.16 * stepK + 0.06 * downPat,
            torsoRoll: -0.12 * crossSw,
          });
          // Wide 42cm low-to-high crossover basketball dribble (`R` pumps low -> crosses toward center while `L` sweeps wide!)
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.285, -0.045, Math.max(0, -crossSw)), mix(0.36, 0.04, downPat), 0.305), {
            d1: [0.18 * (-crossSw), -0.24 - 0.30 * downPat, 0.92],
            d2: [0.12, -0.95, -0.24],
            preset: 'cup',
            elbowSpread: 0.54,
            elbowDown: -0.70,
            hl: 0.018,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.285, 0.115, Math.max(0, crossSw)), 0.20 + 0.12 * Math.max(0, crossSw), 0.265), {
            d1: [0.06 - 0.26 * Math.max(0, crossSw), -0.32 + 0.36 * Math.max(0, crossSw), 0.92],
            d2: [-0.76, -0.58, -0.26],
            preset: crossSw > 0.2 ? 'cup' : 'open_palm',
            elbowSpread: 0.50,
            elbowDown: -0.74,
            hl: 0.022,
          });
          enforceTwoHandSeparation(P, 0.11);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.24 });
        },
      },
      {
        id: 'B2_tieshankao_barge',
        label: '中割2：八极震脚大跨步蓄力 + 拧髋沉肩爆发二连寸劲铁山靠撞击顿点',
        nominalDur: 1.34,
        minDur: 1.14,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          // Wind-up left (`u < 0.24`) -> explosive right stomp (`u = 0.24..0.48`) & double Tieshankao shoulder slam!
          const stompLift = (u >= 0.14 && u < 0.44) ? bell((u - 0.14) / 0.30) * 0.125 : 0;
          const stompProgress = u < 0.14 ? 0 : quintic(Math.min(1, (u - 0.14) / 0.30));
          const mainSnap = anticipationDriveSettle(u, { ant: 0.26, antEnd: 0.24, peakAt: 0.56, over: 0.12 });
          const secondPop = u > 0.58 ? bell((u - 0.58) / 0.36, 1.4) * 0.30 : 0;
          const snap = mainSnap + secondPop;
          const shiftX = -0.195 * snap * intensity;

          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.20, 0.250, stompProgress), 0, -0.06 * stompProgress, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.14, -0.305, stompProgress), stompLift, 0.105 * stompProgress, new V3()));
          legIk.feet.L.yaw = state.baseYaw + 0.24;
          legIk.feet.R.yaw = state.baseYaw - 0.18;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: shiftX * 1.12,
            surgeZ: 0.145 * Math.max(0, snap),
            bobY: -0.155 - 0.055 * Math.max(0, snap),
            yawOffset: 0.92 * snap,
            baseYaw: state.baseYaw,
            torsoPitch: 0.12,
            torsoRoll: 0.31 * snap,
            torsoYaw: 0.30 * snap,
          });
          P.shR.x += 0.088 * Math.max(0, snap);
          state.maxBargeShift = Math.max(state.maxBargeShift, Math.abs(shiftX));

          // Authentic Bajiquan Tieshankao folded right strike frame + rear-chest left palm brace!
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.28, -0.185, Math.max(0, snap)), mix(0.28, 0.11, Math.max(0, snap)), 0.14), {
            d1: [0.35, -0.45, 0.82],
            d2: [0.88, -0.15, -0.45],
            preset: 'fist',
            elbowSpread: 0.52,
            elbowDown: -0.72,
            hl: 0.018,
          });
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.26, 0.095, Math.max(0, snap)), 0.225, 0.255), {
            d1: [-0.58, 0.48, 0.65],
            d2: [-0.35, -0.25, 0.90],
            preset: 'martial_palm',
            elbowSpread: 0.50,
            elbowDown: -0.68,
            hl: 0.018,
          });
          enforceTwoHandSeparation(P, 0.11);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.15 });
        },
      },
      {
        id: 'B3_shrug_pop_and_recover',
        label: '中割3：双手勾背带高频耸肩抖胯四连拍卡点并收步还原',
        nominalDur: 0.96,
        minDur: 0.80,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const grooveW = u < 0.70 ? 1 : 1 - quintic((u - 0.70) / 0.30);
          const rk = u >= 0.70 ? quintic((u - 0.70) / 0.30) : 0;
          const beat = beatSnapWave(u * Math.PI * 6.0, 1.9) * grooveW;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: 0.078 * beat,
            bobY: -0.078 * grooveW - 0.022 * Math.abs(beat),
            yawOffset: mix(0.54, 0, quintic(Math.min(1, u * 1.8))),
            baseYaw: state.baseYaw,
            torsoPitch: mix(0.06, 0.03, rk),
            torsoRoll: -0.13 * beat,
            torsoYaw: 0.09 * beat,
          });
          // Alternating crisp shoulder pops within strict <= 7.5° clavicle envelope
          P.shL.x += Math.max(0, beat) * 0.088;
          P.shR.x += Math.max(0, -beat) * 0.088;

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          if (rk > 0) {
            legIk.feet.L.toePitch = 0;
            legIk.feet.R.toePitch = 0;
            legIk.feet.L.yaw = mix(state.baseYaw + 0.18, state.baseYaw, rk);
            legIk.feet.R.yaw = mix(state.baseYaw - 0.18, state.baseYaw, rk);
            legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), rk);
            legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), rk);
          } else {
            const popL = Math.max(0, -beat);
            const popR = Math.max(0, beat);
            legIk.feet.L.solePos.copy(legIk.localToWorld(0.195, 0.035 * popL, 0.04 * popL, new V3()));
            legIk.feet.R.solePos.copy(legIk.localToWorld(-0.195, 0.035 * popR, 0.04 * popR, new V3()));
            legIk.feet.L.toePitch = 0.30 * popL;
            legIk.feet.R.toePitch = 0.30 * popR;
          }

          // Iconic suspender-strap hook (`勾背带裤` tucked right onto chest straps, thumbs pointing inward-back onto straps!) -> clean relax
          for (const [sd, sgn] of [['L', 1], ['R', -1]]) {
            const strapPt = bodyLocalToWorld(world, rig, 0.122 * sgn, 0.368 + 0.026 * beat * sgn, 0.226);
            const restPt = bodyLocalToWorld(world, rig, 0.205 * sgn, -0.03, 0.055);
            setSafeHandTarget(world, rig, P, sd, strapPt.lerp(restPt, rk), {
              d1: [mix(-0.18 * sgn, 0.06 * sgn, rk), mix(0.94, -0.95, rk), mix(0.28, 0.28, rk)],
              d2: [mix(-0.92 * sgn, -0.95 * sgn, rk), -0.12, mix(-0.34, 0.28, rk)],
              preset: rk > 0.4 ? 'relaxed' : 'thumbs_up',
              elbowSpread: mix(0.56, 0.34, rk),
              elbowDown: mix(-0.60, -0.86, rk),
              hl: 0.028,
            });
          }
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.24 });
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
  // M04: `flower_hands` (摇花手 — standing)
  // ===========================================================================
  registry.register({
    id: 'flower_hands',
    category: 'viral_dance',
    zh: 'M04 摇花手（双腕前后分层8字连续翻花绕腕 + 斜上双扇绽放律动）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'recover_before_stop',
    timeout: 5.5,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled
        ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ P, legIk, bodyProfile, args, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.rotCycles = 0;
    },
    breakdowns: [
      {
        id: 'B1_raise_wrists_center',
        label: '中割1：双手轻抬至胸前前后分层花手中心位',
        nominalDur: 0.40,
        minDur: 0.34,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(u);
          const tL = bodyLocalToWorld(world, rig, 0.036, 0.288, 0.367);
          const tR = bodyLocalToWorld(world, rig, -0.036, 0.278, 0.247);
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(tL, k), {
            d1: [-0.18, 0.94, 0.28], d2: [0, 0.12, 0.99], preset: 'open_palm', elbowSpread: 0.44, elbowDown: -0.76, deskClearance: 0.08, hl: 0.038,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(tR, k), {
            d1: [0.18, 0.94, 0.28], d2: [0, 0.12, -0.99], preset: 'open_palm', elbowSpread: 0.44, elbowDown: -0.76, deskClearance: 0.08, hl: 0.038,
          });
          enforceTwoHandSeparation(P, 0.12);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.24 });
        },
      },
      {
        id: 'B2_figure8_wrist_bloom',
        label: '中割2：锁骨下方不挡脸双腕错层8字翻花 + 45°高低斜向双扇绽放',
        nominalDur: 2.22,
        minDur: 2.22,
        drive(ctx, u) {
          const { world, rig, P, state, intensity = 1 } = ctx;
          // Keep the wrists paired in depth. The fingers sweep around
          // the pair, then the elbows open to lead the final fan.
          const om = 8*Math.PI*(u-0.065*Math.sin(2*Math.PI*u));
          state.rotCycles = Math.max(state.rotCycles, om/(2*Math.PI));
          const bloomOut = u > 0.74 ? quintic((u - 0.74) / 0.26) : 0;
          const wave=Math.sin(u*Math.PI*4)*(1-bloomOut);
          const swing=0.065*wave*intensity;
          const x=0.042*Math.cos(om)-0.012;
          const y=0.036*Math.sin(om);
          const pL=bodyLocalToWorld(world,rig,swing+mix(x,0.24,bloomOut),
            mix(0.30+y,0.44,bloomOut),mix(0.37,0.305,bloomOut));
          const pR=bodyLocalToWorld(world,rig,swing+mix(-x,-0.228,bloomOut),
            mix(0.29-y,0.242,bloomOut),mix(0.244,0.295,bloomOut));
          const fan=Math.sin(om)*0.80*(1-bloomOut);
          const nLx = -fan*0.45, nRx = fan*0.45;
          const nLz = 0.95, nRz = mix(-0.95,0.95,bloomOut);
          const preset = 'splay_wide';

          setSafeHandTarget(world, rig, P, 'L', pL, {
            d1: [fan + 0.34 * bloomOut, 0.92-0.45*fan*fan, 0.22],
            d2: [nLx, 0.14, nLz],
            preset,
            elbowSpread: 0.46,
            elbowDown: -0.74,
            deskClearance: 0.09,
            hl: 0.024,
          });
          setSafeHandTarget(world, rig, P, 'R', pR, {
            d1: [-fan - 0.38 * bloomOut, 0.88-0.45*fan*fan, 0.26],
            d2: [nRx, 0.14, nRz],
            preset,
            elbowSpread: 0.46,
            elbowDown: -0.76,
            deskClearance: 0.09,
            hl: 0.024,
          });
          enforceTwoHandSeparation(P, 0.12);

          // 两脚落地，骨盆先换重心，膝盖在每次翻腕时轻轻屈伸。
          applyStandingGroove(ctx.legIk, P, state.baseRoot, state.standY, {
            baseYaw: state.baseYaw, swayX: .037*wave,
            bobY: -.022*Math.sin(om*.5)**2, yawOffset: .065*wave,
          });
          const groove = 0.55*wave;
          P.lean.x = state.startLean.x - 0.105 * Math.abs(groove) * intensity;
          P.lean.z = state.startLean.z + 0.235 * groove * intensity - 0.10 * bloomOut;
          P.lean.y = 0.195 * groove * intensity;
          P.head.z += -0.145 * groove * intensity + 0.11 * bloomOut;
          P.head.x += -0.055 * Math.abs(groove);
          P.shL.x += 0.078 * Math.max(0, groove);
          P.shR.x += 0.078 * Math.max(0, -groove);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.30, shy: 0.25 });
        },
      },
      {
        id: 'B3_bloom_finish_lower',
        label: '中割3：45°斜向高低双扇亮相颤腕后双手落回身侧',
        nominalDur: 0.64,
        minDur: 0.52,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const holdW = u < 0.46 ? 1 : 1 - quintic((u - 0.46) / 0.54);
          const rk = u >= 0.46 ? quintic((u - 0.46) / 0.54) : 0;
          const fl = Math.sin(u * Math.PI * 6) * 0.015 * holdW;
          P.lean.set(
            mix(state.startLean.x, state.startLean.x, rk),
            0,
            mix(state.startLean.z - 0.06, state.startLean.z, rk),
          );
          P.head.z += 0.10 * holdW;
          const fanL = bodyLocalToWorld(world, rig, 0.240 + fl, 0.440 + fl, 0.305);
          const fanR = bodyLocalToWorld(world, rig, -0.228 - fl, 0.242 - fl, 0.295);
          setSafeHandTarget(world, rig, P, 'L', fanL.lerp(state.startL, rk), {
            d1: [mix(0.36, 0.05, rk), mix(0.90, -0.2, rk), mix(0.24, 0.9, rk)],
            d2: [0, mix(-0.18, -0.95, rk), mix(0.98, 0.2, rk)],
            preset: rk > 0.45 ? 'relaxed' : 'splay_wide',
            elbowSpread: 0.48,
            elbowDown: -0.70,
            deskClearance: 0.04,
            hl: 0.036,
          });
          setSafeHandTarget(world, rig, P, 'R', fanR.lerp(state.startR, rk), {
            d1: [mix(-0.42, -0.05, rk), mix(0.86, -0.2, rk), mix(0.28, 0.9, rk)],
            d2: [0, mix(-0.18, -0.95, rk), mix(0.98, 0.2, rk)],
            preset: rk > 0.45 ? 'relaxed' : 'splay_wide',
            elbowSpread: 0.48,
            elbowDown: -0.76,
            deskClearance: 0.04,
            hl: 0.036,
          });
          applyPerformanceMood(ctx, 1 - rk * 0.6, { variant: state.variant, normalSmile: 0.28 });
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
    zh: 'M05 科目三（花手起势 → 真·左右外侧折踝崴脚+大幅钟摆甩胯+上下分层剑指横扫四连拍 → 绕头亮剑收势）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.6,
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
        label: '中割1：宽分腿站位 + 胸前前后分层小花手起拍',
        nominalDur: 0.52,
        minDur: 0.44,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.160, k), bell(u) * 0.025, 0, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.160, k), 0, 0, new V3()));
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            bobY: -0.052 * k,
            baseYaw: state.baseYaw,
          });
          const sp = Math.sin(u * Math.PI * 4) * 0.045;
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.085 + sp, 0.34, 0.305), {
            d1: [-0.15, 0.88, 0.44], d2: [0, -0.25, 0.96], preset: 'sword_finger', elbowSpread: 0.44, elbowDown: -0.74, hl: 0.034,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.085 - sp, 0.27, 0.240), {
            d1: [0.15, 0.88, 0.44], d2: [0, -0.25, -0.96], preset: 'sword_finger', elbowSpread: 0.44, elbowDown: -0.74, hl: 0.034,
          });
          enforceTwoHandSeparation(P, 0.092);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.22 });
        },
      },
      {
        id: 'B2_ankle_roll_hip_pendulum',
        label: '中割2：标志性左右外缘折踝崴脚踏步 + 大幅钟摆甩胯 + 分层双剑指反相横扫四拍',
        nominalDur: 1.72,
        minDur: 1.48,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');

          const ph = u * Math.PI * 4.0; // 4 crisp Subject-3 beats
          const beat = beatSnapWave(ph, 2.05);
          const sway = 0.172 * beat * intensity;
          const bounce = -0.065 - 0.062 * Math.abs(Math.sin(ph));

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: sway,
            bobY: bounce,
            yawOffset: -0.16 * beat,
            baseYaw: state.baseYaw,
            torsoPitch: 0.05,
            torsoRoll: -0.23 * beat * intensity,
            torsoYaw: 0.17 * beat,
          });

          // True Subject-3 60° outer-edge sneaker ankle-inversion (`崴脚折踝`): outer shoe edge plants while inner sole tilts steeply upward!
          const invL = Math.max(0, -beat);
          const invR = Math.max(0, beat);
          legIk.feet.L.solePos.copy(legIk.localToWorld(0.215 + 0.185 * invL, 0.082 * invL, 0.115 * invL, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.215 - 0.185 * invR, 0.082 * invR, 0.115 * invR, new V3()));
          legIk.feet.L.roll = invL * 1.12 * intensity;
          legIk.feet.R.roll = -invR * 1.12 * intensity;
          legIk.feet.L.pitch = -0.24 * invL;
          legIk.feet.R.pitch = -0.24 * invR;
          legIk.feet.L.yaw = legIk.rootYaw - 0.48 * invL;
          legIk.feet.R.yaw = legIk.rootYaw + 0.48 * invR;

          state.maxAnkleRoll = Math.max(state.maxAnkleRoll, Math.abs(legIk.feet.L.roll), Math.abs(legIk.feet.R.roll));
          state.maxHipPendulum = Math.max(state.maxHipPendulum, Math.abs(sway));

          // Forward-cleared (`+3cm`) layered parallel sword-finger sweeps (`fa-torso >= 4.2cm`, zero white T-shirt contact!)
          const armSwingX = -0.285 * beat * intensity;
          const lift = 0.075 * Math.abs(beat);
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.085 + armSwingX, 0.315 + lift, 0.332), {
            d1: [-0.58 * beat, 0.58, 0.56],
            d2: [-0.25, -0.78, 0.56],
            preset: 'sword_finger',
            elbowSpread: 0.46,
            elbowDown: -0.74,
            hl: 0.026,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.085 + armSwingX, 0.228 + lift, 0.268), {
            d1: [-0.58 * beat, 0.58, 0.56],
            d2: [0.25, -0.78, 0.56],
            preset: 'sword_finger',
            elbowSpread: 0.46,
            elbowDown: -0.74,
            hl: 0.026,
          });
          enforceTwoHandSeparation(P, 0.092);
          P.head.z += 0.11 * beat;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.26 });
        },
      },
      {
        id: 'B3_lasso_pose_and_close',
        label: '中割3：右手剑指潇洒绕弧 → 经典江湖抱拳礼定格（「笑傲江湖」收拍） → 收步站稳',
        nominalDur: 1.02,
        minDur: 0.88,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const lassoW = u < 0.44 ? bell(u / 0.44) : 0;
          const saluteW = (u >= 0.38 && u < 0.84) ? windowEnvelope((u - 0.38) / 0.46, 0.22, 0.22) : 0;
          const rk = u > 0.78 ? quintic((u - 0.78) / 0.22) : 0;

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.roll = mix(legIk.feet.L.roll, 0, 0.35 + 0.65 * rk);
          legIk.feet.R.roll = mix(legIk.feet.R.roll, 0, 0.35 + 0.65 * rk);
          legIk.feet.L.pitch = 0;
          legIk.feet.R.pitch = 0;
          legIk.feet.L.yaw = mix(legIk.feet.L.yaw, state.baseYaw, 0.30 + 0.70 * rk);
          legIk.feet.R.yaw = mix(legIk.feet.R.yaw, state.baseYaw, 0.30 + 0.70 * rk);
          legIk.feet.L.solePos.lerp(legIk.localToWorld(mix(0.145, 0.085, rk), 0, 0, new V3()), 0.35 + 0.65 * rk);
          legIk.feet.R.solePos.lerp(legIk.localToWorld(mix(-0.145, -0.085, rk), 0, 0, new V3()), 0.35 + 0.65 * rk);

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: -0.045 * lassoW,
            bobY: (-0.055 * saluteW - 0.040 * lassoW) * (1 - rk),
            baseYaw: state.baseYaw,
            torsoPitch: 0.08 * saluteW,
            torsoRoll: 0.09 * lassoW,
          });

          if (u < 0.42) {
            const ang = (u / 0.42) * Math.PI * 2;
            const rTarget = bodyLocalToWorld(world, rig, -0.19 + 0.070 * Math.cos(ang), 0.42 + 0.040 * Math.sin(ang), 0.265);
            setSafeHandTarget(world, rig, P, 'R', rTarget, {
              d1: [0.22 * Math.cos(ang), 0.86, 0.44],
              d2: [0.35, -0.35, 0.86],
              preset: 'sword_finger',
              elbowSpread: 0.48,
              elbowDown: -0.70,
              hl: 0.026,
            });
            setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.165, 0.28, 0.255), {
              d1: [-0.25, 0.78, 0.56],
              d2: [-0.88, -0.15, 0.44],
              preset: 'martial_palm',
              elbowSpread: 0.48,
              elbowDown: -0.72,
              hl: 0.028,
            });
          } else if (u < 0.82) {
            // Iconic Subject-3 Jianghu Fist-and-Palm Salute (`江湖抱拳礼`: Left vertical martial palm framing Right wrapped fist in front of chest!)
            setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.052, 0.340, 0.305), {
              d1: [-0.16, 0.96, 0.22],
              d2: [-0.96, -0.16, 0.20],
              preset: 'martial_palm',
              elbowSpread: 0.58,
              elbowDown: -0.62,
              hl: 0.020,
            });
            setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.042, 0.328, 0.278), {
              d1: [0.76, 0.48, 0.42],
              d2: [0.15, -0.35, -0.92],
              preset: 'fist',
              elbowSpread: 0.58,
              elbowDown: -0.64,
              hl: 0.020,
            });
            enforceTwoHandSeparation(P, 0.088);
          } else {
            setRelaxedSideArms(world, rig, P, rk, 0.040);
          }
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
  // M06: `moonwalk_slide` (太空步 / 滑步 — Full-body side-profile optical illusion!)
  // ===========================================================================
  registry.register({
    id: 'moonwalk_slide',
    category: 'viral_dance',
    zh: 'M06 太空步/滑步（转身66°经典侧视机位 + 高立踵拱膝定钉承重 × 直腿平脚匀速摩擦三连后滑步 + 转身回正）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 7.2,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
      state.startRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.variant = args?.variant || 'normal';
      // Choose profile direction (+1.12 or -1.12 rad) so backward slide (-Z of glideYaw) stays comfortably inside open room floor!
      const candPlus = state.baseYaw + 1.12;
      const testEndX = state.startRoot.x - 0.66 * Math.sin(candPlus);
      state.profileOffset = testEndX < -1.02 ? -1.12 : 1.12;
      state.glideYaw = state.baseYaw + state.profileOffset;
      // Forward offset (+0.24m along glideYaw) in B1 so 3 × 0.22m = 0.66m backward glide stays dead-center in frame!
      const c = Math.cos(state.glideYaw);
      const s = Math.sin(state.glideYaw);
      state.prepRoot = new V3(
        clamp(state.startRoot.x + 0.24 * s, -1.08, 1.25),
        0,
        clamp(state.startRoot.z + 0.24 * c, 0.76, 1.32),
      );
      state.strideM = 0.22;
      state.totalSlideM = 0;
    },
    breakdowns: [
      {
        id: 'B1_pop_right_heel_prep',
        label: '中割1：优雅转入66°侧身滑步朝向、右足高立踵屈膝定锚，侧眸看向镜头',
        nominalDur: 0.50,
        minDur: 0.42,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');

          legIk.rootPos.lerpVectors(state.startRoot, state.prepRoot, k);
          legIk.rootYaw = mix(state.baseYaw, state.glideYaw, k);
          legIk.pelvisHeight = state.standY - 0.042 * k;

          const c = Math.cos(legIk.rootYaw);
          const s = Math.sin(legIk.rootYaw);
          const worldAt = (root, lx, ly, lz) => new V3(root.x + lx * c + lz * s, ly, root.z - lx * s + lz * c);

          // Right foot pops heel steeply (50°) up on ball of foot under bent knee; left foot extends flat ahead (+0.16m) with straight knee!
          legIk.feet.R.solePos.copy(worldAt(legIk.rootPos, -0.090, 0.082 * k, 0.03 * k));
          legIk.feet.R.pitch = -0.86 * k;
          legIk.feet.R.toePitch = 0.86 * k;
          legIk.feet.R.yaw = legIk.rootYaw;

          legIk.feet.L.solePos.copy(worldAt(legIk.rootPos, 0.090, bell(u) * 0.020, 0.16 * k));
          legIk.feet.L.pitch = 0;
          legIk.feet.L.toePitch = 0;
          legIk.feet.L.yaw = legIk.rootYaw;

          P.lean.set(0.09 * k, -0.22 * Math.sign(state.profileOffset) * k, 0);
          P.gaze.set(legIk.rootPos.x, 1.38, legIk.rootPos.z + 1.85);
          P.headFollow = 0.88;
          P.head.x += 0.08 * k;
          P.head.y += -0.32 * Math.sign(state.profileOffset) * k;

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.225, 0.02, -0.04 * k), {
            d1: [0.08, -0.94, 0.30], d2: [-0.95, -0.08, 0.28], preset: 'open_palm', elbowSpread: 0.36, elbowDown: -0.84, hl: 0.042,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.225, 0.04, 0.08 * k), {
            d1: [-0.08, -0.94, 0.30], d2: [0.95, -0.08, 0.28], preset: 'open_palm', elbowSpread: 0.36, elbowDown: -0.84, hl: 0.042,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.16 });
        },
      },
      {
        id: 'B2_three_backslide_cycles',
        label: '中割2：侧视清晰展现三步高立踵换脚 × 平脚匀速零打滑向后太空滑步',
        nominalDur: 2.16,
        minDur: 1.86,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const c = Math.cos(state.glideYaw);
          const s = Math.sin(state.glideYaw);
          const worldAt = (lx, ly, lz) => new V3(
            state.prepRoot.x + lx * c + lz * s,
            ly,
            state.prepRoot.z - lx * s + lz * c,
          );

          // 3 constant-velocity linear Moonwalk glides (12% crisp heel-switch snap + 88% pure linear frictionless slide!)
          const scaled = clamp(u * 3.0, 0, 2.9999);
          const stepIdx = Math.floor(scaled);
          const su = scaled - stepIdx;
          const switchK = quintic(Math.min(1, su / 0.13));
          const glideK = su < 0.11 ? 0 : (su - 0.11) / 0.89; // STRICTLY LINEAR constant-velocity slide!

          const S = state.strideM;
          const rootBack = -(stepIdx + glideK) * S;
          state.totalSlideM = Math.max(state.totalSlideM, Math.abs(rootBack));
          legIk.rootPos.copy(worldAt(0, 0, rootBack));
          legIk.rootYaw = state.glideYaw;
          legIk.pelvisHeight = state.standY - 0.042 - 0.010 * Math.sin(su * Math.PI);

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.yaw = state.glideYaw;
          legIk.feet.R.yaw = state.glideYaw;

          if (stepIdx % 2 === 0) {
            // R ball of foot pinned stationary in world space with 50° popped heel & bent knee; L leg locks straight gliding flat backward!
            const anchorZ = -stepIdx * S + 0.03;
            const glideStartZ = stepIdx === 0 ? 0.16 : -(stepIdx - 1) * S + 0.03;
            const glideEndZ = -(stepIdx + 1) * S - 0.12;

            legIk.feet.R.solePos.copy(worldAt(-0.090, 0.084 * switchK, anchorZ));
            legIk.feet.R.pitch = -0.86 * switchK;
            legIk.feet.R.toePitch = 0.86 * switchK;

            legIk.feet.L.solePos.copy(worldAt(0.090, 0, mix(glideStartZ, glideEndZ, glideK)));
            legIk.feet.L.pitch = mix(stepIdx === 0 ? 0 : -0.86, 0, switchK);
            legIk.feet.L.toePitch = 0;
          } else {
            // L ball of foot pinned stationary in world space with 50° popped heel & bent knee; R leg locks straight gliding flat backward!
            const anchorZ = -stepIdx * S - 0.12 + 0.15;
            const glideStartZ = -(stepIdx - 1) * S + 0.03;
            const glideEndZ = -(stepIdx + 1) * S - 0.12;

            legIk.feet.L.solePos.copy(worldAt(0.090, 0.084 * switchK, anchorZ));
            legIk.feet.L.pitch = -0.86 * switchK;
            legIk.feet.L.toePitch = 0.86 * switchK;

            legIk.feet.R.solePos.copy(worldAt(-0.090, 0, mix(glideStartZ, glideEndZ, glideK)));
            legIk.feet.R.pitch = mix(-0.86, 0, switchK);
            legIk.feet.R.toePitch = 0;
          }

          // Smooth MJ counter-arm swing clearly outside thighs (`lx = ±0.232m`) + continuous cool over-shoulder gaze at main camera!
          const armSwing = Math.cos((stepIdx + su) * Math.PI) * 0.145;
          P.lean.set(0.08, -0.22 * Math.sign(state.profileOffset), 0);
          P.gaze.set(legIk.rootPos.x, 1.38, legIk.rootPos.z + 1.85);
          P.headFollow = 0.90;
          P.head.x += 0.08 + 0.03 * Math.sin(su * Math.PI);
          P.head.y += -0.34 * Math.sign(state.profileOffset);

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.228, 0.03, armSwing), {
            d1: [0.08, -0.94, 0.30 + 0.35 * armSwing],
            d2: [-0.95, -0.08, 0.28],
            preset: 'open_palm',
            elbowSpread: 0.38,
            elbowDown: -0.84,
            hl: 0.036,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.228, 0.03, -armSwing), {
            d1: [-0.08, -0.94, 0.30 - 0.35 * armSwing],
            d2: [0.95, -0.08, 0.28],
            preset: 'open_palm',
            elbowSpread: 0.38,
            elbowDown: -0.84,
            hl: 0.036,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.18 });
          if (state.variant !== 'anomaly') { P.gaze.set(legIk.rootPos.x, 1.36, legIk.rootPos.z + 2.0); P.headFollow = 0.92; }
        },
      },
      {
        id: 'B3_settle_heels_flat',
        label: '中割3：落跟转回正面镜头并收拢双足潇洒站定',
        nominalDur: 0.50,
        minDur: 0.42,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.rootYaw = mix(state.glideYaw, state.baseYaw, k);
          legIk.pelvisHeight = mix(state.standY - 0.042, state.standY, k);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.pitch = mix(legIk.feet.L.pitch, 0, k);
          legIk.feet.R.pitch = mix(legIk.feet.R.pitch, 0, k);
          legIk.feet.L.toePitch = 0;
          legIk.feet.R.toePitch = 0;
          legIk.feet.L.yaw = legIk.rootYaw;
          legIk.feet.R.yaw = legIk.rootYaw;
          legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), k);
          legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), k);
          P.lean.set(mix(0.08, 0.03, k), mix(-0.16 * Math.sign(state.profileOffset), 0, k), 0);
          setRelaxedSideArms(world, rig, P, k, 0.045);
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.24 });
        },
        onExit({ world, legIk, P, rig, state }) {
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
  // M07: `shuffle_dance` (鬼步舞 / 曳步舞 Running Man + T-Step)
  // ===========================================================================
  registry.register({
    id: 'shuffle_dance',
    category: 'viral_dance',
    zh: 'M07 鬼步舞/曳步舞（微侧身四拍高提膝宽步幅 Running Man 奔跑滑踏 → 横向拧踝点踏 T-Step 侧滑 → 收步）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.8,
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
        label: '中割1：微侧35°立体视角四拍标准 Running Man 高提膝踩落与宽幅后滑交替',
        nominalDur: 1.76,
        minDur: 1.56,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const envW = windowEnvelope(u, 0.10, 0.06);
          const cyc = clamp(u * 4.0, 0, 3.999);
          const idx = Math.floor(cyc);
          const su = cyc - idx;
          const leadIsL = idx % 2 === 0;

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');

          let zL, yL, zR, yR;
          if (su < 0.5) {
            // Count 1-and: Lead knee chambers 27cm high (`y = 0.27m, z = +0.07m`) while stance foot glides back under center of mass (`z = 0`)
            const k = quintic(su / 0.5);
            const hitchY = 0.270 * k * envW;
            const hitchZ = mix(-0.225, 0.070, k) * envW;
            const slideCenterZ = mix(0.225, 0.0, k) * envW;
            if (leadIsL) { zL = hitchZ; yL = hitchY; zR = slideCenterZ; yR = 0; }
            else         { zR = hitchZ; yR = hitchY; zL = slideCenterZ; yL = 0; }
            state.maxStepLift = Math.max(state.maxStepLift, hitchY);
          } else {
            // Count 2: Lead foot stomps flat forward (`z = +0.23m, y = 0`) while stance foot shoots straight back (`z = -0.23m`) — 46cm full stride!
            const k = quintic((su - 0.5) / 0.5);
            const stampZ = mix(0.070, 0.230, k) * envW;
            const stampY = mix(0.270, 0, k) * envW;
            const slideBackZ = mix(0.0, -0.230, k) * envW;
            if (leadIsL) { zL = stampZ; yL = stampY; zR = slideBackZ; yR = 0; }
            else         { zR = stampZ; yR = stampY; zL = slideBackZ; yL = 0; }
          }

          const drop = su >= 0.5 ? bell((su - 0.5) / 0.5) : 0;
          const chamberLift = su < 0.5 ? bell(su / 0.5) : 0;
          const travelSway = 0.095 * Math.sin(u * Math.PI * 2) * envW;
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: travelSway,
            surgeZ: 0.045 * drop * envW,
            bobY: (-0.025 + 0.008 * chamberLift - 0.128 * drop) * envW,
            yawOffset: (0.46 + (leadIsL ? -0.15 : 0.15) * drop) * envW,
            baseYaw: state.baseYaw,
            torsoPitch: (0.11 + 0.06 * drop) * envW,
            torsoYaw: (leadIsL ? 0.16 : -0.16) * drop * envW,
            torsoRoll: (leadIsL ? -0.09 : 0.09) * drop * envW,
          });

          legIk.feet.L.solePos.copy(legIk.localToWorld(0.115, yL, zL, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.115, yR, zR, new V3()));
          legIk.feet.L.yaw = legIk.rootYaw;
          legIk.feet.R.yaw = legIk.rootYaw;
          legIk.feet.L.pitch = zL < -0.08 ? -0.28 : (yL > 0.08 ? -0.18 : 0);
          legIk.feet.R.pitch = zR < -0.08 ? -0.28 : (yR > 0.08 ? -0.18 : 0);

          // Energetic Melbourne Shuffler counter-pumping arms (high chest pump <-> low outer hip whip, >75cm span!)
          const pump = (leadIsL ? 1 : -1) * Math.sin(su * Math.PI) * envW;
          const lUp = Math.max(0, -pump), lBack = Math.max(0, pump);
          const rUp = Math.max(0, pump), rBack = Math.max(0, -pump);
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.215 + 0.105 * lBack, 0.22 + 0.225 * lUp - 0.135 * lBack, 0.235 + 0.135 * lUp - 0.155 * lBack), {
            d1: [-0.16 + 0.35 * lBack, mix(0.75, -0.65, lBack), mix(0.64, 0.55, lBack)],
            d2: [-0.88, -0.15, 0.45],
            preset: lUp > 0.35 ? 'soft_fist' : 'open_palm',
            elbowSpread: 0.48 + 0.10 * lBack,
            elbowDown: -0.72,
            hl: 0.018,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.215 - 0.105 * rBack, 0.22 + 0.225 * rUp - 0.135 * rBack, 0.235 + 0.135 * rUp - 0.155 * rBack), {
            d1: [0.16 - 0.35 * rBack, mix(0.75, -0.65, rBack), mix(0.64, 0.55, rBack)],
            d2: [0.88, -0.15, 0.45],
            preset: rUp > 0.35 ? 'soft_fist' : 'open_palm',
            elbowSpread: 0.48 + 0.10 * rBack,
            elbowDown: -0.72,
            hl: 0.018,
          });
          P.head.y += -0.28 * envW;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.28 });
        },
      },
      {
        id: 'B2_t_step_lateral_shuffle',
        label: '中割2：墨尔本曳步舞 32cm 横滑 T-Step 左脚跟尖拧转 + 右脚高提侧踢点踏与展臂造型',
        nominalDur: 1.06,
        minDur: 0.90,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const rk = u > 0.80 ? quintic((u - 0.80) / 0.20) : 0;
          const actW = 1 - rk;
          const tapPh = u * Math.PI * 4.0; // 2 crisp lateral T-step hitch-taps
          const tap = Math.max(0, Math.sin(tapPh)) * actW;
          // Real 32cm lateral Melbourne T-Step travel across the stage!
          const shiftX = mix(0.14, -0.18, quintic(Math.min(1, u / 0.78))) * actW;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: shiftX,
            bobY: (-0.055 - 0.068 * (1 - tap)) * actW,
            yawOffset: mix(0.46, 0, quintic(Math.min(1, u * 1.35))),
            baseYaw: state.baseYaw,
            torsoPitch: mix(0.08, 0.03, rk),
            torsoRoll: 0.16 * tap - 0.08 * (1 - tap) * actW,
            torsoYaw: -0.14 * tap,
          });

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          // Left pivot foot swivels ±0.44 rad heel-toe in T shape while right foot chambers (`0.18m`) & kicks wide-side (`-0.34m`)!
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.125, 0.085, rk), 0, 0, new V3()));
          legIk.feet.L.yaw = legIk.rootYaw + 0.44 * (tap - 0.35) * actW;
          legIk.feet.L.pitch = 0;

          const rx = mix(-0.13 - 0.215 * (1 - tap), -0.085, rk);
          const ry = 0.175 * tap;
          legIk.feet.R.solePos.copy(legIk.localToWorld(rx, ry, 0.08 * tap, new V3()));
          legIk.feet.R.yaw = legIk.rootYaw - 0.30 * (1 - tap) * actW;
          legIk.feet.R.pitch = -0.26 * tap;

          if (rk < 0.98) {
            const gL = bodyLocalToWorld(world, rig, mix(0.16, 0.345, tap), 0.26 + 0.14 * tap, 0.235);
            const gR = bodyLocalToWorld(world, rig, mix(-0.365, -0.16, tap), 0.40 - 0.14 * tap, 0.245);
            const restL = bodyLocalToWorld(world, rig, 0.205, -0.03, 0.055);
            const restR = bodyLocalToWorld(world, rig, -0.205, -0.03, 0.055);
            setSafeHandTarget(world, rig, P, 'L', gL.lerp(restL, rk), {
              d1: [mix(0.25, 0.06, rk), mix(0.35, -0.95, rk), mix(0.90, 0.28, rk)],
              d2: [-0.90, -0.15, 0.40],
              preset: rk > 0.4 ? 'relaxed' : 'soft_fist',
              elbowSpread: mix(0.50, 0.34, rk),
              elbowDown: -0.78,
              hl: 0.034,
            });
            setSafeHandTarget(world, rig, P, 'R', gR.lerp(restR, rk), {
              d1: [mix(-0.25, -0.06, rk), mix(0.35, -0.95, rk), mix(0.90, 0.28, rk)],
              d2: [0.90, -0.15, 0.40],
              preset: rk > 0.4 ? 'relaxed' : 'soft_fist',
              elbowSpread: mix(0.50, 0.34, rk),
              elbowDown: -0.78,
              hl: 0.034,
            });
          } else {
            setRelaxedSideArms(world, rig, P, 1, 0.042);
          }
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.28 });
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
    zh: 'M08 擦玻璃舞（双掌锁骨侧前不挡脸平贴虚拟玻璃：快擦两下+大画圆擦拭 × 反向扭肩晃头卡点）',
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
        label: '中割1：双掌轻收肘抬至锁骨两侧前方虚拟玻璃平面（完全露出正脸）',
        nominalDur: 0.42,
        minDur: 0.35,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(u);
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(bodyLocalToWorld(world, rig, 0.175, 0.315, 0.325), k), {
            d1: [0, 0.98, 0.18], d2: [0, -0.18, 0.98], preset: 'open_palm', elbowSpread: 0.38, elbowDown: -0.82, deskClearance: 0.08, hl: 0.038,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(bodyLocalToWorld(world, rig, -0.175, 0.315, 0.325), k), {
            d1: [0, 0.98, 0.18], d2: [0, -0.18, 0.98], preset: 'open_palm', elbowSpread: 0.38, elbowDown: -0.82, deskClearance: 0.08, hl: 0.038,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.24 });
        },
      },
      {
        id: 'B2_rhythmic_glass_wipe',
        label: '中割2：「吱嘎-吱嘎-画大圈」节拍卡点擦拭 + 反向耸肩侧倾律动',
        nominalDur: 1.80,
        minDur: 1.54,
        drive(ctx, u) {
          const { world, rig, P, state, intensity = 1 } = ctx;
          state.wipes = Math.max(state.wipes, u * 3.2);

          // Authentic viral Wipe-Glass cadence: first 38% two snappy horizontal squeak-wipes, remaining 62% two full wide circular wipes!
          let cx, cy, tiltDir;
          if (u < 0.38) {
            const sub = u / 0.38;
            const sq = beatSnapWave(sub * Math.PI * 4.0, 2.2);
            cx = sq * 0.088 * intensity;
            cy = 0.016 + 0.028 * Math.abs(sq);
            tiltDir = sq;
          } else {
            const sub = (u - 0.38) / 0.62;
            const th = sub * Math.PI * 4.0;
            cx = Math.cos(th) * 0.090 * intensity;
            cy = Math.sin(th) * 0.072 * intensity;
            tiltDir = Math.cos(th);
          }

          // Two shoulder-width circles below the chin.
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.21 + cx, 0.265 + cy, 0.326), {
            d1: [-0.24 * tiltDir, 0.95, 0.18],
            d2: [0, -0.18, 0.98],
            preset: 'vogue_blade',
            elbowSpread: 0.42,
            elbowDown: -0.78,
            deskClearance: 0.095,
            hl: 0.022,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.21 + cx, 0.265 + cy, 0.326), {
            d1: [-0.24 * tiltDir, 0.95, 0.18],
            d2: [0, -0.18, 0.98],
            preset: 'vogue_blade',
            elbowSpread: 0.42,
            elbowDown: -0.78,
            deskClearance: 0.095,
            hl: 0.022,
          });
          enforceTwoHandSeparation(P, 0.14);

          P.lean.z = state.startLean.z - tiltDir * 0.12 * intensity;
          P.lean.y = tiltDir * 0.13 * intensity;
          P.lean.x = state.startLean.x + 0.05 - 0.07 * Math.abs(tiltDir);
          P.shL.x += Math.max(0, -tiltDir) * 0.105;
          P.shR.x += Math.max(0, tiltDir) * 0.105;
          P.head.z += cx * 1.55;
          P.head.y += -tiltDir * 0.18;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.28 });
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
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, k), { preset: 'relaxed', hl: 0.048 });
          setSafeHandTarget(world, rig, P, 'R', P.R.pos.clone().lerp(state.startR, k), { preset: 'relaxed', hl: 0.048 });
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
    zh: 'M09 甩葱/拿笔打Call（右手握笔8字甩葱+左拳胸侧打拍 → 双手大幅三次Wotagei应援上举打Call）',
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
        label: '中割1：右手稳握笔杆8字欢快甩葱挥舞 + 左拳配合节拍上下顿点',
        nominalDur: 1.08,
        minDur: 0.90,
        drive(ctx, u) {
          const { world, rig, P, state, intensity = 1 } = ctx;
          const envW = windowEnvelope(u, 0.18, 0.08);
          const ph = u * Math.PI * 6.0;
          const targetR = bodyLocalToWorld(
            world, rig,
            -0.175 + 0.075 * Math.cos(ph) * intensity,
            0.345 + 0.060 * Math.sin(2 * ph) * intensity,
            0.295,
          );
          const targetL = bodyLocalToWorld(world, rig, 0.175, 0.275 + 0.045 * Math.abs(Math.sin(ph)), 0.275);

          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(targetR, envW), {
            d1: [0.32 * Math.sin(ph), 0.88, 0.34],
            d2: [0.65, -0.15, 0.74],
            preset: 'relaxed',
            elbowSpread: 0.44,
            elbowDown: -0.74,
            deskClearance: 0.08,
            hl: 0.028,
          });
          if (state.hadPen) { P.R.grip = 'pen'; P.R.fingers = null; P.R.eff = 'wrist'; P.penHeld = 1; }

          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(targetL, envW), {
            d1: [-0.15, 0.88, 0.45],
            d2: [-0.82, -0.12, 0.55],
            preset: 'fist',
            elbowSpread: 0.42,
            elbowDown: -0.76,
            deskClearance: 0.07,
            hl: 0.034,
          });
          P.lean.z = state.startLean.z + 0.055 * Math.sin(ph * 0.5) * envW;
          P.head.z += 0.085 * Math.sin(ph * 0.5) * envW;
          P.head.x += 0.045 * Math.abs(Math.sin(ph)) * envW;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.30 });
        },
      },
      {
        id: 'B2_triple_wotagei_pump',
        label: '中割2：双手同步三次Wotagei应援大上举打Call（「嗨！嗨！嗨！」）',
        nominalDur: 1.18,
        minDur: 0.98,
        drive(ctx, u) {
          const { world, rig, P, state, intensity = 1 } = ctx;
          const pump = Math.pow(Math.abs(Math.sin(u * Math.PI * 3.0)), 0.62);
          state.pumps = Math.max(state.pumps, u * 3.0);
          const lift = 0.265 + 0.390 * pump * intensity; // Thrusts 12cm ABOVE head crown (`dy = 0.655m`) in true Wotagei打Call!

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.185 + 0.045 * pump, lift, 0.265 - 0.025 * pump), {
            d1: [0.18 * pump, 0.96, 0.22],
            d2: [-0.85, -0.12, 0.51],
            preset: 'fist',
            elbowSpread: 0.48,
            elbowDown: mix(-0.70, -0.48, pump),
            minChordRatio: mix(0.50, 0.84, pump),
            deskClearance: 0.08,
            hl: 0.020,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.185 - 0.045 * pump, lift, 0.265 - 0.025 * pump), {
            d1: [-0.18 * pump, 0.96, 0.22],
            d2: [0.85, -0.12, 0.51],
            preset: 'fist',
            elbowSpread: 0.48,
            elbowDown: mix(-0.70, -0.48, pump),
            minChordRatio: mix(0.50, 0.84, pump),
            deskClearance: 0.08,
            hl: 0.020,
          });
          if (state.hadPen) { P.R.grip = 'pen'; P.R.fingers = null; P.R.eff = 'wrist'; P.penHeld = 1; }

          const callDir = Math.sin(u * Math.PI * 3.0);
          P.lean.x = state.startLean.x - 0.115 * pump;
          P.lean.z = state.startLean.z + 0.105 * callDir;
          P.lean.y = -0.085 * callDir;
          P.shL.x += 0.055 * pump;
          P.shR.x += 0.055 * pump;
          P.head.x += -0.085 * pump;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.36 });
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
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, k), { preset: 'relaxed', hl: 0.048 });
          setSafeHandTarget(world, rig, P, 'R', P.R.pos.clone().lerp(state.startR, k), { preset: 'relaxed', hl: 0.048 });
          if (state.hadPen) { P.R.grip = 'pen'; P.R.fingers = null; P.R.eff = 'pen'; P.penHeld = 1; }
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
    zh: 'M10 机械舞/电流波浪（双臂前展避开副屏，9节点左指→左腕→左肘→左肩→胸腔横移→右肩→右肘→右腕→右指往返高斯电流传导）',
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
        label: '中割1：两拍90°埃及手Tutting几何折手急停锁止 → 咔哒拉开76cm水平电流传导架势',
        nominalDur: 0.72,
        minDur: 0.60,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          rig._allowWideSeatedArm = true;
          if (u < 0.54) {
            // Crisp 90° King-Tutting geometric chest box hit!
            const hitK = quintic(Math.min(1, (u / 0.54) * 1.9));
            setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(bodyLocalToWorld(world, rig, 0.075, 0.465, 0.345), hitK), {
              d1: [-0.96, 0.04, 0.24], d2: [0, -0.96, 0.24], preset: 'martial_palm', elbowSpread: 0.76, elbowDown: -0.32, allowVogueFrame: true, deskClearance: 0.10, hl: 0.016,
            });
            setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(bodyLocalToWorld(world, rig, -0.075, 0.335, 0.295), hitK), {
              d1: [0.96, 0.04, 0.24], d2: [0, 0.96, 0.24], preset: 'martial_palm', elbowSpread: 0.76, elbowDown: -0.38, allowVogueFrame: true, deskClearance: 0.10, hl: 0.016,
            });
            P.head.z += 0.09 * hitK;
          } else {
            // Robotic dime-stop snap out to wide 76cm wave span (`z = 0.355m` completely clear of secondary monitor!)
            const spreadK = quintic(Math.min(1, ((u - 0.54) / 0.46) * 1.75));
            const tutL = bodyLocalToWorld(world, rig, 0.075, 0.465, 0.345);
            const tutR = bodyLocalToWorld(world, rig, -0.075, 0.335, 0.295);
            const wideL = bodyLocalToWorld(world, rig, 0.255, 0.415, 0.415);
            const wideR = bodyLocalToWorld(world, rig, -0.355, 0.415, 0.385);
            setSafeHandTarget(world, rig, P, 'L', tutL.lerp(wideL, spreadK), {
              d1: [mix(-0.96, 0.82, spreadK), 0.06, 0.56], d2: [0, -0.98, 0.18], preset: 'martial_palm', elbowSpread: 0.26, elbowDown: -0.64, allowVogueFrame: false, deskClearance: 0.10, hl: 0.016,
            });
            setSafeHandTarget(world, rig, P, 'R', tutR.lerp(wideR, spreadK), {
              d1: [mix(0.96, -0.88, spreadK), 0.06, 0.46], d2: [0, -0.98, 0.18], preset: 'martial_palm', elbowSpread: 0.62, elbowDown: -0.52, allowVogueFrame: true, deskClearance: 0.10, hl: 0.016,
            });
          }
          enforceTwoHandSeparation(P, 0.10);
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.05 });
        },
      },
      {
        id: 'B2_seven_joint_electric_wave',
        label: '中割2：23cm大波峰波谷9节点正弦电流波浪往返传导 + 胸腔Pop震击硬定格',
        nominalDur: 1.92,
        minDur: 1.64,
        drive(ctx, u) {
          const { world, rig, P, state, intensity = 1 } = ctx;
          rig._allowWideSeatedArm = true;
          // Strobe-popping quantized texture + bipolar crest-and-trough wave (`+16cm` crest followed by `-7cm` trough!)
          const qU = u * 0.66 + (Math.round(u * 28) / 28) * 0.34;
          const s = qU < 0.5 ? mix(-1.42, 1.42, qU * 2) : mix(1.42, -1.42, (qU - 0.5) * 2);
          const pulse = (center, width = 0.25) => Math.exp(-(((s - center) / width) ** 2));
          const deriv = (center, width = 0.26) => {
            const x = (s - center) / width;
            return -1.65 * x * Math.exp(-(x * x));
          };

          const wTipL = pulse(-1.14) * intensity;
          const wWristL = pulse(-0.86) * intensity;
          const dWristL = deriv(-0.86) * intensity;
          const wElbowL = pulse(-0.58) * intensity;
          const wShL = pulse(-0.32) * intensity;
          const wChest = pulse(0.0, 0.26) * intensity;
          const wShR = pulse(0.32) * intensity;
          const wElbowR = pulse(0.58) * intensity;
          const wWristR = pulse(0.86) * intensity;
          const dWristR = deriv(0.86) * intensity;
          const wTipR = pulse(1.14) * intensity;

          state.wavePeak = Math.max(state.wavePeak, wChest, wWristL, wWristR);

          // Dramatic chest-pop & lateral ribcage glide isolation!
          P.shL.x += 0.088 * wShL;
          P.shR.x += 0.088 * wShR;
          P.lean.z = state.startLean.z + 0.175 * (wShL - wShR);
          P.lean.x = state.startLean.x - 0.135 * wChest;
          P.lean.y = 0.115 * (wShR - wShL);
          P.head.z += -0.105 * (wShL - wShR);
          P.head.y += 0.105 * (wShR - wShL);

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(
            world, rig,
            0.245 - 0.095 * wElbowL + 0.025 * wTipL,
            0.415 + 0.215 * wWristL + 0.055 * wElbowL + 0.065 * dWristL - 0.065 * wTipL,
            0.415 + 0.055 * wChest,
          ), {
            d1: [0.84, 0.62 * (wTipL - wWristL * 0.75) + 0.35 * dWristL, 0.38],
            d2: [0, -0.96, 0.24],
            preset: wWristL > 0.42 ? 'cup' : (wTipL > 0.32 ? 'martial_palm' : 'wave_fluid'),
            elbowSpread: 0.58 + 0.26 * wElbowL,
            elbowDown: -0.56 + 0.46 * wElbowL,
            allowVogueFrame: true,
            deskClearance: 0.10,
            hl: 0.015,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(
            world, rig,
            -0.345 + 0.115 * wElbowR - 0.030 * wTipR,
            0.405 + 0.205 * wWristR + 0.055 * wElbowR - 0.065 * dWristR - 0.065 * wTipR,
            0.365 + 0.055 * wChest,
          ), {
            d1: [-0.84, 0.62 * (wTipR - wWristR * 0.75) - 0.35 * dWristR, 0.38],
            d2: [0, -0.96, 0.24],
            preset: wWristR > 0.42 ? 'cup' : (wTipR > 0.32 ? 'martial_palm' : 'wave_fluid'),
            elbowSpread: 0.58 + 0.26 * wElbowR,
            elbowDown: -0.56 + 0.46 * wElbowR,
            allowVogueFrame: true,
            deskClearance: 0.10,
            hl: 0.015,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.06 });
        },
      },
      {
        id: 'B3_robot_powerdown_return',
        label: '中割3：机械断电顿点解锁平顺回落桌面',
        nominalDur: 0.44,
        minDur: 0.36,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const k = quintic(u);
          P.lean.lerp(state.startLean, k);
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, k), { preset: 'relaxed', hl: 0.048 });
          setSafeHandTarget(world, rig, P, 'R', P.R.pos.clone().lerp(state.startR, k), { preset: 'relaxed', hl: 0.048 });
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
    zh: 'M11 企鹅摇/螃蟹步（外八并跟直臂平折企鹅鳍翅左右憨态摇摆 → 深马步举双蟹钳开合交替横移螃蟹步）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.6,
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
        label: '中割1：跟并拢大外八企鹅脚、直臂贴侧手腕外折成企鹅鳍翅左右摇摆四拍',
        nominalDur: 1.28,
        minDur: 1.08,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          const envW = windowEnvelope(u, 0.16, 0.10);
          const wad = beatSnapWave(u * Math.PI * 4.0, 1.55) * envW;
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');

          // Heels narrow (`±0.078m`), toes splayed wide outward (`±0.34 rad`), unloaded foot lifts cleanly on each waddle!
          const liftL = Math.max(0, -wad) * 0.042;
          const liftR = Math.max(0, wad) * 0.042;
          legIk.feet.L.solePos.copy(legIk.localToWorld(0.082, liftL, 0.015, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.082, liftR, 0.015, new V3()));
          legIk.feet.L.yaw = state.baseYaw + 0.34 * envW;
          legIk.feet.R.yaw = state.baseYaw - 0.34 * envW;
          legIk.feet.L.roll = liftL * 2.2;
          legIk.feet.R.roll = -liftR * 2.2;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: 0.085 * wad * intensity,
            bobY: -0.085 * envW - 0.018 * Math.abs(wad),
            baseYaw: state.baseYaw,
            torsoPitch: 0.05 * envW,
            torsoRoll: -0.21 * wad * intensity,
          });
          P.head.z += -0.10 * wad;

          // Authentic straight-arm penguin flippers (`minChordRatio: 0.80`) with outward-flared horizontal flipper palms!
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.255, 0.025 + 0.040 * wad, 0.105), {
            d1: [0.64, -0.68, 0.34],
            d2: [0.15, -0.95, -0.26],
            preset: 'martial_palm',
            elbowSpread: 0.30,
            elbowDown: -0.88,
            minChordRatio: 0.80,
            hl: 0.032,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.255, 0.025 - 0.040 * wad, 0.105), {
            d1: [-0.64, -0.68, 0.34],
            d2: [-0.15, -0.95, -0.26],
            preset: 'martial_palm',
            elbowSpread: 0.30,
            elbowDown: -0.88,
            minChordRatio: 0.80,
            hl: 0.032,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.28, shy: 0.20 });
        },
      },
      {
        id: 'B2_crab_sidestep_pincers',
        label: '中割2：深马步举起开合双蟹钳，左右交替迈腿横移螃蟹步再回中收势',
        nominalDur: 1.52,
        minDur: 1.30,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const rk = u > 0.82 ? quintic((u - 0.82) / 0.18) : 0;
          const actU = clamp(u / 0.82, 0, 1);
          const envW = windowEnvelope(actU, 0.12, 0.12) * (1 - rk);

          // Lateral crab scuttle (`0 -> +0.195m left -> -0.165m right -> 0`)
          const latShift = Math.sin(actU * Math.PI * 2.0) * 0.195 * envW;
          state.maxWaddleX = Math.max(state.maxWaddleX, Math.abs(latShift));

          // Alternating L / R crab leg lifts (never lifting both feet simultaneously!)
          const stepPh = actU * Math.PI * 6.0;
          const liftL = Math.max(0, Math.sin(stepPh)) * 0.058 * envW;
          const liftR = Math.max(0, -Math.sin(stepPh)) * 0.058 * envW;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: latShift,
            bobY: -0.152 * (1 - rk) - 0.020 * (liftL + liftR) * 10,
            baseYaw: state.baseYaw,
            torsoPitch: mix(0.06, 0.03, rk),
            torsoRoll: -latShift * 0.38,
          });

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.roll = 0;
          legIk.feet.R.roll = 0;
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.195 + 0.035 * (liftL / 0.06), 0.085, rk), liftL, 0, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.195 - 0.035 * (liftR / 0.06), -0.085, rk), liftR, 0, new V3()));
          legIk.feet.L.yaw = state.baseYaw + 0.28 * (1 - rk);
          legIk.feet.R.yaw = state.baseYaw - 0.28 * (1 - rk);

          // Chest/shoulder-front snapping crab pincers (`crab_pincer` <-> `v_peace`) with sleeve-safe elbow pole!
          const pincerOpen = Math.sin(actU * Math.PI * 10.0) > 0;
          const snapPreset = pincerOpen ? 'v_peace' : 'crab_pincer';
          const bobClaw = 0.022 * Math.sin(stepPh);
          for (const [sd, sgn] of [['L', 1], ['R', -1]]) {
            const clawPt = bodyLocalToWorld(world, rig, 0.255 * sgn, 0.365 + bobClaw * sgn, 0.245);
            const restPt = bodyLocalToWorld(world, rig, 0.205 * sgn, -0.03, 0.055);
            setSafeHandTarget(world, rig, P, sd, clawPt.lerp(restPt, rk), {
              d1: [mix(0.22 * sgn, 0.06 * sgn, rk), mix(0.92, -0.95, rk), mix(0.32, 0.28, rk)],
              d2: [mix(-0.35 * sgn, -0.95 * sgn, rk), -0.15, mix(0.92, 0.28, rk)],
              preset: rk > 0.35 ? 'relaxed' : snapPreset,
              elbowSpread: mix(0.50, 0.34, rk),
              elbowDown: mix(-0.64, -0.86, rk),
              hl: 0.034,
            });
          }
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.30, shy: 0.25 });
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
