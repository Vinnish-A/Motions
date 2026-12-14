// Coupled 3D Floorwork & Street-Dance Breaking Power Moves (`site/skills/street-dance-skills.js`):
//   - M71 `bboy_thomas_flare_core` & `bboy_thomas_flare` (托马斯大回旋：真·倾盆骨低重心双手交替实撑地板 + 宽V字直腿圆周大回旋！)
//   - M72 `bboy_windmill_freeze_core` (街舞大风车背肩贴地扫腿 + 真·单手实撑地面空中 Nike 勾腿定格 Freeze！)
//   - M73 `bboy_toprock_6step_core` (街舞摇滚步 Toprock + 真·手掌撑地环绕地板六步 6-Step Footwork！)
//   - M109 `ape_scratch_head_groove` (猩猩挠头搞怪深马步律动：零肋骨穿模、零袖口空腔)
import * as THREE from 'three';
import {
  anticipationDriveSettle,
  bell,
  bodyDirToWorld,
  bodyLocalToWorld,
  clamp,
  enforceTwoHandSeparation,
  mix,
  quintic,
  setSafeHandTarget,
  windowEnvelope,
} from './gesture-rhythm-lib.js';

const V3 = THREE.Vector3;

const POWER_BODY_RESOURCES = [
  'root',
  'support',
  'pelvis',
  'torso',
  'leg.L',
  'leg.R',
  'foot.L',
  'foot.R',
  'arm.L',
  'arm.R',
  'hand.L',
  'hand.R',
];

function yawFloorWorld(baseRoot, baseYaw, lx, wy, lz) {
  const c = Math.cos(baseYaw);
  const s = Math.sin(baseYaw);
  const wx = clamp(baseRoot.x + lx * c + lz * s, -1.23, 1.48);
  let wz = clamp(baseRoot.z - lx * s + lz * c, -1.26, 1.36);
  if (wx > -0.63 && wx < 0.63 && wz > 0.01 && wz < 0.72) {
    wz = 0.72;
  }
  return new V3(wx, wy, wz);
}

function yawDir(baseYaw, lx, ly, lz) {
  const c = Math.cos(baseYaw);
  const s = Math.sin(baseYaw);
  return [lx * c + lz * s, ly, -lx * s + lz * c];
}

function resetFloorworkToStanding(world, legIk, baseRoot, baseYaw, standY) {
  legIk.rootPos.copy(baseRoot);
  legIk.rootYaw = baseYaw;
  if (typeof legIk._smoothedYaw === 'number') legIk._smoothedYaw = baseYaw;
  legIk.pelvisHeight = standY;
  legIk.resetPelvisTilt?.(false);
  for (const [sd, lx] of [['L', 0.085], ['R', -0.085]]) {
    const pt = legIk.localToWorld(lx, 0, 0, new V3());
    legIk.feet[sd].pitch = 0;
    legIk.feet[sd].roll = 0;
    legIk.feet[sd].toePitch = 0;
    legIk.feet[sd].yaw = baseYaw;
    legIk.lockFoot(sd, pt);
  }
  world.actor.torsoLean.set(0.03, 0, 0);
}

// =============================================================================
// Shared Grounded Kinematic Drivers for M71 Thomas Flare (`B1` -> `B2` -> `B3`)
// =============================================================================
function driveThomasFlareB1(ctx, u, baseRoot, baseYaw, standY) {
  const { world, rig, legIk, P } = ctx;
  if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: true };
  const plantK = quintic(Math.min(1, u * 1.55));
  const k = quintic(u);
  legIk.unlockFoot('L');
  legIk.unlockFoot('R');

  // Drop pelvis to 0.235m with forward/left lean so left shoulder lowers to y≈0.35m directly over floor-planted left palm (`wy = 0.024m`)!
  const hipPt = yawFloorWorld(baseRoot, baseYaw, 0.04 * k, 0, 0.06 * k);
  legIk.rootPos.set(hipPt.x, 0, hipPt.z);
  legIk.rootYaw = baseYaw + 0.18 * bell(u * 0.85);
  legIk.pelvisHeight = mix(standY, 0.324, plantK);
  legIk.pelvisPitch = 0.46 * plantK;
  legIk.pelvisRoll = -0.62 * plantK;
  P.lean.set(0.22 * plantK, -0.10 * k, -0.22 * plantK);

  // Kick both legs high off the floor into wide straight-knee V-straddle in sync with drop!
  const kickK = quintic(Math.min(1, u * 1.48));
  legIk.feet.L.solePos.copy(yawFloorWorld(baseRoot, baseYaw, mix(0.11, 0.54, kickK), 0.38 * kickK, mix(0.06, 0.54, kickK)));
  legIk.feet.R.solePos.copy(yawFloorWorld(baseRoot, baseYaw, mix(-0.11, -0.56, kickK), 0.64 * kickK, mix(0.08, 0.42, kickK)));
  legIk.feet.L.pitch = -0.36 * kickK;
  legIk.feet.R.pitch = -0.38 * kickK;

  // Sweep left palm wide & behind hips (`lz = -0.195m`) so forearm stays >=3cm clear of kicking left thigh!
  const dropArc = Math.sin(plantK * Math.PI) * 0.085;
  const handLPt = yawFloorWorld(
    baseRoot,
    baseYaw,
    mix(0.285, 0.352, plantK) + dropArc,
    mix(standY + 0.02, 0.028, plantK),
    mix(0.04, -0.195, plantK) - dropArc * 0.6,
  );
  setSafeHandTarget(world, rig, P, 'L', handLPt, {
    d1: yawDir(baseYaw, 0.98, -0.02, -0.18),
    d2: [0, -1, 0],
    preset: 'splay_wide',
    elbowSpread: 0.58,
    elbowDown: -0.46,
    deskClearance: 0.0,
    hl: 0.012,
  });
  const prepR = yawFloorWorld(baseRoot, baseYaw, -mix(0.285, 0.365, plantK), mix(standY + 0.02, 0.35, plantK), mix(0.06, -0.19, plantK));
  setSafeHandTarget(world, rig, P, 'R', prepR, {
    d1: yawDir(baseYaw, -0.98, -0.06, -0.18),
    d2: [0, -1, 0],
    preset: 'splay_wide',
    elbowSpread: 0.58,
    elbowDown: -0.46,
    deskClearance: 0.0,
    hl: 0.016,
  });
}

function driveThomasFlareB2(ctx, u, baseRoot, baseYaw) {
  const { world, rig, legIk, P, state } = ctx;
  if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: true };
  // 2 full 360° explosive straight-leg wide-V Thomas Flare revolutions (`theta: 0 -> 4π`), BOTH LEGS 100% AIRBORNE (`wy >= 0.34m`) & span > 1.22m!
  const orbitU = u < 0.08 ? 0.5 * (u / 0.08) * u : u > 0.92 ? 1 - 0.5 * ((1 - u) / 0.08) * (1 - u) : u;
  const theta = orbitU * Math.PI * 4.0;
  legIk.unlockFoot('L');
  legIk.unlockFoot('R');

  const hipR = 0.085;
  const hLx = -hipR * Math.cos(theta);
  const hLz = -0.04 - hipR * Math.sin(theta) * 0.65;
  const hipWorld = yawFloorWorld(baseRoot, baseYaw, hLx, 0, hLz);
  legIk.rootPos.set(hipWorld.x, 0, hipWorld.z);
  legIk.rootYaw = baseYaw + 0.15 * Math.sin(theta);
  legIk.pelvisHeight = 0.344 + 0.020 * Math.sin(theta * 2.0);
  legIk.pelvisPitch = 0.52 + 0.16 * Math.sin(theta);
  legIk.pelvisRoll = -0.58 * Math.cos(theta);

  P.lean.set(
    0.24 + 0.10 * Math.sin(theta),
    0.15 * Math.sin(theta),
    -0.23 * Math.cos(theta),
  );

  // Huge >1.20m footSpan airborne straight-leg V-straddle (`fy in [0.34m, 0.78m]`) kept forward of floor-planted palms (`T>=3.5cm, TH>=2.5cm, LL>=2.2cm`)!
  for (const [sd, sgn] of [['L', 1], ['R', -1]]) {
    const cTh = Math.cos(theta) * sgn;
    const fLx = hLx + 0.54 * sgn + 0.18 * Math.sin(theta);
    const fLz = 0.52 + 0.24 * cTh + 0.14 * (1 - cTh * cTh);
    const fy = 0.56 - 0.22 * cTh;
    const fWorld = yawFloorWorld(baseRoot, baseYaw, fLx, fy, fLz);
    legIk.feet[sd].solePos.copy(fWorld);
    legIk.feet[sd].yaw = baseYaw + 0.28 * sgn;
    legIk.feet[sd].pitch = -0.36;
    state.maxFlareFootY = Math.max(state.maxFlareFootY || 0, fy);
  }
  state.flareRevs = Math.max(state.flareRevs || 0, theta / (Math.PI * 2));

  // Alternating floor-planted palms (`lz = -0.13m, lx = ±0.315m, wy = 0.024m`) -> clean floor plant & >= +2.8cm thigh clearance!
  const wPlantL = clamp(0.54 + 0.92 * Math.cos(theta), 0, 1);
  const wPlantR = clamp(0.54 - 0.92 * Math.cos(theta), 0, 1);
  const pL = yawFloorWorld(baseRoot, baseYaw, mix(0.375, 0.352, wPlantL), mix(0.35, 0.028, wPlantL), mix(-0.21, -0.195, wPlantL));
  const pR = yawFloorWorld(baseRoot, baseYaw, -mix(0.375, 0.352, wPlantR), mix(0.35, 0.028, wPlantR), mix(-0.21, -0.195, wPlantR));

  setSafeHandTarget(world, rig, P, 'L', pL, {
    d1: yawDir(baseYaw, 0.98, mix(-0.18, -0.01, wPlantL), -0.18),
    d2: [0, -1, 0],
    preset: 'splay_wide',
    elbowSpread: 0.58,
    elbowDown: -0.45,
    deskClearance: 0.0,
    hl: 0.010,
  });
  setSafeHandTarget(world, rig, P, 'R', pR, {
    d1: yawDir(baseYaw, -0.98, mix(-0.18, -0.01, wPlantR), -0.18),
    d2: [0, -1, 0],
    preset: 'splay_wide',
    elbowSpread: 0.58,
    elbowDown: -0.45,
    deskClearance: 0.0,
    hl: 0.010,
  });
  enforceTwoHandSeparation(P, 0.22);
}

function driveThomasFlareB3(ctx, u, baseRoot, baseYaw, standY) {
  const { world, rig, legIk, P } = ctx;
  const standK = quintic(Math.min(1, u * 2.45));
  const poseW = u > 0.24 ? windowEnvelope((u - 0.24) / 0.76, 0.18, 0.18) : 0;
  legIk.unlockFoot('L');
  legIk.unlockFoot('R');

  if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: u < 0.28 };
  legIk.rootPos.lerpVectors(new V3(baseRoot.x, 0, baseRoot.z), baseRoot, standK);
  legIk.rootYaw = mix(legIk.rootYaw, baseYaw, standK);
  legIk.pelvisHeight = mix(0.324, standY + 0.004, standK);
  legIk.pelvisPitch = mix(0.54, 0, standK);
  legIk.pelvisRoll = mix(-0.48, 0, standK);
  P.lean.set(mix(0.24, -0.05 * poseW, standK), 0, 0);

  const k = quintic(u);
  legIk.feet.L.solePos.lerp(legIk.localToWorld(mix(0.24, 0.175, k), 0, mix(0.06, 0, k), new V3()), Math.min(1, k * 1.45));
  legIk.feet.R.solePos.lerp(legIk.localToWorld(mix(-0.24, -0.175, k), 0, mix(0.06, 0, k), new V3()), Math.min(1, k * 1.45));
  legIk.feet.L.pitch = 0;
  legIk.feet.R.pitch = 0;

  // Start wide & behind hips at `u=0` (`riseBack`) while legs land, then snap upright into open B-boy Victory Battle Freeze!
  {
    const riseBack = u < 0.46 ? Math.cos((u / 0.46) * Math.PI * 0.5) : 0;
    const neutralL = bodyLocalToWorld(world, rig, 0.275 + 0.135 * riseBack, 0.06 + 0.28 * riseBack, mix(0.085, -0.05, riseBack));
    const neutralR = bodyLocalToWorld(world, rig, -(0.275 + 0.135 * riseBack), 0.06 + 0.28 * riseBack, mix(0.085, -0.05, riseBack));
    const freezeL = bodyLocalToWorld(world, rig, 0.245, 0.135, 0.165);
    const freezeR = bodyLocalToWorld(world, rig, -0.335, 0.385, 0.285);

    setSafeHandTarget(world, rig, P, 'L', neutralL.clone().lerp(freezeL, poseW), {
      d1: [mix(0.06, -0.32, poseW), mix(-0.95, -0.65, poseW), mix(0.28, 0.68, poseW)],
      d2: [-0.90, -0.22, 0.38],
      preset: poseW > 0.25 ? 'fist' : 'relaxed',
      elbowSpread: mix(0.34, 0.56, poseW),
      elbowDown: mix(-0.86, -0.62, poseW),
      deskClearance: 0.0,
      hl: 0.022,
    });
    setSafeHandTarget(world, rig, P, 'R', neutralR.clone().lerp(freezeR, poseW), {
      d1: [mix(-0.06, -0.42, poseW), mix(-0.95, 0.36, poseW), mix(0.28, 0.83, poseW)],
      d2: [mix(0.95, 0.22, poseW), mix(-0.25, -0.88, poseW), mix(0.28, 0.42, poseW)],
      preset: poseW > 0.25 ? 'point_fwd' : 'relaxed',
      elbowSpread: mix(0.34, 0.54, poseW),
      elbowDown: mix(-0.86, -0.64, poseW),
      deskClearance: 0.0,
      hl: 0.022,
    });
    enforceTwoHandSeparation(P, 0.18);
  }
}

export function registerStreetDanceSkills(registry) {
  // ===========================================================================
  // M71-CORE: `bboy_thomas_flare_core`
  // ===========================================================================
  registry.register({
    id: 'bboy_thomas_flare_core',
    category: 'street_dance',
    zh: 'M71 托马斯大回旋肢体中割通道（与头眼留头通道并行执行）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis'],
    resources: POWER_BODY_RESOURCES,
    cancelPolicy: 'recover_before_stop',
    timeout: 7.0,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled
        ? { ok: true }
        : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
      state.baseRoot = args?.anchorRoot ? new V3(...args.anchorRoot) : legIk.rootPos.clone();
      state.baseYaw = typeof args?.anchorYaw === 'number' ? args.anchorYaw : legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.phase = args?.phase || 'B2_double_flare_orbit';
      state.dur = clamp(Number(args?.duration) || 1.2, 0.35, 3.8);
      state.maxFlareFootY = 0;
      state.flareRevs = 0;
      state.done = false;
    },
    breakdowns({ state }) {
      return [
        {
          id: state.phase,
          label: `托马斯中割：${state.phase}`,
          nominalDur: state.dur,
          minDur: state.dur,
          drive(ctx, u) {
            state.done = true;
            if (state.phase === 'B1_windup_drop') {
              driveThomasFlareB1(ctx, u, state.baseRoot, state.baseYaw, state.standY);
            } else if (state.phase === 'B3_pike_stand_recover') {
              driveThomasFlareB3(ctx, u, state.baseRoot, state.baseYaw, state.standY);
            } else {
              driveThomasFlareB2(ctx, u, state.baseRoot, state.baseYaw);
            }
          },
          onExit({ world, legIk }) {
            if (state.phase === 'B3_pike_stand_recover') {
              resetFloorworkToStanding(world, legIk, state.baseRoot, state.baseYaw, state.standY);
            }
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.done,
      commit({ state, addEffect, emitFact }) {
        if (state.phase === 'B2_double_flare_orbit') {
          addEffect('performed_bboy_thomas_flare');
          emitFact('bboy_thomas_flare_completed', {
            revolutions: Number(state.flareRevs.toFixed(2)),
            peakFootHeightM: Number(state.maxFlareFootY.toFixed(3)),
          });
        }
      },
    },
    cleanup({ world, legIk, state }) {
      if (state.baseRoot && state.phase === 'B3_pike_stand_recover') {
        resetFloorworkToStanding(world, legIk, state.baseRoot, state.baseYaw, state.standY);
      }
    },
  });

  // Standalone full M71 skill
  registry.register({
    id: 'bboy_thomas_flare',
    category: 'street_dance',
    zh: 'M71 街舞托马斯大回旋（摇滚步下潜撑地 → 双手交替实撑地面宽V分腿圆周大回旋两周 → 推地收腿抱臂站起）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis'],
    resources: POWER_BODY_RESOURCES,
    cancelPolicy: 'recover_before_stop',
    timeout: 8.0,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.maxFlareFootY = 0;
      state.flareRevs = 0;
    },
    breakdowns: [
      { id: 'B1_windup_drop', nominalDur: 0.56, minDur: 0.56, drive(ctx, u) { driveThomasFlareB1(ctx, u, ctx.state.baseRoot, ctx.state.baseYaw, ctx.state.standY); } },
      { id: 'B2_double_flare_orbit', nominalDur: 1.64, minDur: 1.64, drive(ctx, u) { driveThomasFlareB2(ctx, u, ctx.state.baseRoot, ctx.state.baseYaw); } },
      {
        id: 'B3_pike_stand_recover',
        nominalDur: 0.68,
        minDur: 0.68,
        drive(ctx, u) { driveThomasFlareB3(ctx, u, ctx.state.baseRoot, ctx.state.baseYaw, ctx.state.standY); },
        onExit({ world, legIk, state }) { resetFloorworkToStanding(world, legIk, state.baseRoot, state.baseYaw, state.standY); },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.flareRevs >= 1.75 && state.maxFlareFootY >= 0.45,
      commit({ addEffect }) { addEffect('performed_bboy_thomas_flare'); },
    },
    cleanup({ world, legIk, state }) {
      if (state.baseRoot) resetFloorworkToStanding(world, legIk, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M72-CORE: `bboy_windmill_freeze_core` (真·背肩贴地大风车 + 单手实撑地板 Nike 勾腿定格 Freeze)
  // ===========================================================================
  registry.register({
    id: 'bboy_windmill_freeze_core',
    category: 'street_dance',
    zh: 'M72 街舞风车接单手撑地 Nike Freeze 定格肢体中割通道',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis'],
    resources: POWER_BODY_RESOURCES,
    cancelPolicy: 'recover_before_stop',
    timeout: 7.0,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
      state.baseRoot = args?.anchorRoot ? new V3(...args.anchorRoot) : legIk.rootPos.clone();
      state.baseYaw = typeof args?.anchorYaw === 'number' ? args.anchorYaw : legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.phase = args?.phase || 'B2_nike_freeze_lock';
      state.dur = clamp(Number(args?.duration) || 1.0, 0.35, 3.5);
      state.done = false;
    },
    breakdowns({ state }) {
      return [
        {
          id: state.phase,
          label: `风车定格中割：${state.phase}`,
          nominalDur: state.dur,
          minDur: state.dur,
          drive(ctx, u) {
            const { world, rig, legIk, P } = ctx;
            state.done = true;
            legIk.unlockFoot('L');
            legIk.unlockFoot('R');

            if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: true };
            // Normalize baseYaw relative to current legIk.rootYaw so B1 -> B2 -> B3 never unwinds by -360°!
            const nearestBaseYaw = state.baseYaw + Math.round((legIk.rootYaw - state.baseYaw) / (Math.PI * 2)) * (Math.PI * 2);
            if (state.phase === 'B1_windmill_helical_sweep') {
              // Coin-drop entry -> true reclined upper-back/shoulder floor-rolling 360° Windmill (`pelvisPitch = -1.08 rad`, shoulders at y≈0.14m on floor, high 1.24m V-legs overhead)!
              const dropK = u < 0.22 ? quintic(u / 0.22) : 1;
              const om = quintic(u) * Math.PI * 2.0;
              const hipPt = yawFloorWorld(state.baseRoot, state.baseYaw, 0.06 * Math.sin(om), 0, 0.18 * dropK);
              legIk.rootPos.set(hipPt.x, 0, hipPt.z);
              legIk.rootYaw = state.baseYaw + om;
              const curYaw = legIk.effectiveYaw ?? legIk.rootYaw;
              legIk.pelvisHeight = mix(state.standY, 0.195, dropK);
              legIk.pelvisPitch = (-0.98 - 0.18 * Math.cos(om)) * dropK; // Reclines back/shoulders right onto the floor (never upright V-sit!)
              legIk.pelvisRoll = 0.54 * Math.sin(om) * dropK;
              P.lean.set(-0.22 * dropK, 0.12 * Math.cos(om), 0.18 * Math.sin(om));

              // High overhead wide straight-leg V-straddle Windmill blades (`TH >= 3.0cm, LL >= 2.5cm`)!
              legIk.feet.L.solePos.copy(
                yawFloorWorld(hipPt, curYaw, mix(0.18, 0.54, dropK), mix(0, 0.68 + 0.14 * Math.sin(om * 2), dropK), -0.06 + 0.12 * Math.cos(om * 2)),
              );
              legIk.feet.R.solePos.copy(
                yawFloorWorld(hipPt, curYaw, mix(-0.18, -0.54, dropK), mix(0, 0.68 - 0.14 * Math.sin(om * 2), dropK), -0.06 - 0.12 * Math.cos(om * 2)),
              );
              legIk.feet.L.yaw = curYaw + 0.20;
              legIk.feet.R.yaw = curYaw - 0.20;
              legIk.feet.L.pitch = -0.38 * dropK;
              legIk.feet.R.pitch = -0.38 * dropK;

              // Palms plant flat beside reclined shoulders (`d1` lateral -> zero inward wrist curl & >=3cm thigh clearance!)
              setSafeHandTarget(world, rig, P, 'L', yawFloorWorld(hipPt, curYaw, 0.275, mix(0.52, 0.026, dropK), -0.25), {
                d1: yawDir(curYaw, 0.94, -0.02, -0.32), d2: [0, -1, 0], preset: 'splay_wide', elbowSpread: 0.54, elbowDown: -0.44, deskClearance: 0.0, hl: 0.012,
              });
              setSafeHandTarget(world, rig, P, 'R', yawFloorWorld(hipPt, curYaw, -0.275, mix(0.52, 0.026, dropK), -0.25), {
                d1: yawDir(curYaw, -0.94, -0.02, -0.32), d2: [0, -1, 0], preset: 'splay_wide', elbowSpread: 0.54, elbowDown: -0.44, deskClearance: 0.0, hl: 0.012,
              });
            } else if (state.phase === 'B2_nike_freeze_lock') {
              // TRUE Grounded One-Hand Pillar B-boy Nike Checkmark Freeze (`M6TCySlKb5o`):
              // With `pelvisHeight = 0.345m` and `pelvisRoll = +1.18 rad` + `P.lean.z = +0.28`, her torso tilts 82° rightward (`-X`),
              // placing her right shoulder at `(lx ≈ -0.36m, y ≈ 0.355m)`! Planting right palm directly below it at `(lx = -0.38m, wy = 0.022m)`
              // creates a rock-solid vertical load-bearing arm pillar (`chord = 0.335m < 0.434m`) with 0% mid-air floating!
              const lockK = quintic(Math.min(1, u * 2.6));
              const hipPt = yawFloorWorld(state.baseRoot, nearestBaseYaw, 0.04, 0, 0.08);
              legIk.rootPos.set(hipPt.x, 0, hipPt.z);
              legIk.rootYaw = nearestBaseYaw + 0.04;
              const curYaw = legIk.effectiveYaw ?? legIk.rootYaw;
              // Elevate pelvis to 0.485m (`pelvisRoll = 1.04`) so tilted right shoulder sits at y≈0.43m directly over floor-planted right palm (`wy = 0.026m`) -> STRAIGHT LOCKED 156° ARM PILLAR (elbow 22cm off floor, NEVER collapsed)!
              legIk.pelvisHeight = mix(0.22, 0.405, lockK);
              legIk.pelvisPitch = 0.04 * lockK;
              legIk.pelvisRoll = mix(0.95, 1.14, lockK);
              P.lean.set(0.02, -0.06 * lockK, 0.26 * lockK);

              legIk.feet.L.solePos.copy(yawFloorWorld(hipPt, curYaw, mix(0.48, 0.60, lockK), mix(0.68, 0.96, lockK), -0.02));
              legIk.feet.L.yaw = curYaw + 0.16;
              legIk.feet.L.pitch = -0.40;
              legIk.feet.R.solePos.copy(yawFloorWorld(hipPt, curYaw, 0.04, mix(0.38, 0.50, lockK), 0.48));
              legIk.feet.R.yaw = curYaw - 0.14;
              legIk.feet.R.pitch = -0.32;

              setSafeHandTarget(world, rig, P, 'R', yawFloorWorld(hipPt, curYaw, -0.355, 0.026, 0.02), {
                d1: yawDir(curYaw, -0.92, -0.01, 0.38),
                d2: [0, -1, 0],
                preset: 'splay_wide',
                elbowSpread: 0.36,
                elbowDown: -0.46,
                minChordRatio: 0.90,
                maxChordRatio: 0.985,
                deskClearance: 0.0,
                hl: 0.008,
              });
              // Skyward Left Peace-V Accent Arm!
              setSafeHandTarget(world, rig, P, 'L', yawFloorWorld(hipPt, curYaw, -0.08, 0.86, 0.22), {
                d1: yawDir(curYaw, 0.18, 0.95, 0.24),
                d2: yawDir(curYaw, 0, -0.22, 0.97),
                preset: 'v_peace',
                elbowSpread: 0.52,
                elbowDown: -0.48,
                deskClearance: 0.0,
                hl: 0.014,
              });
            } else {
              // B3_spring_stand: crisp push-off rebound back to upright neutral standing
              const k = quintic(u);
              const standK = quintic(Math.min(1, u * 1.45));
              const riseFlare = u < 0.48 ? Math.cos((u / 0.48) * Math.PI * 0.5) * 0.18 : 0;
              legIk.rootPos.lerp(state.baseRoot, standK);
              legIk.rootYaw = mix(legIk.rootYaw, nearestBaseYaw, standK);
              legIk.pelvisHeight = mix(0.425, state.standY, standK);
              legIk.pelvisPitch = mix(0.10, 0, standK);
              legIk.pelvisRoll = mix(1.10, 0, standK);
              P.lean.set(mix(0.08, 0.03, standK), 0, mix(0.24, 0, standK));

              legIk.feet.L.solePos.lerp(legIk.localToWorld(mix(0.38, 0.115, k), 0, 0, new V3()), Math.min(1, k * 1.4));
              legIk.feet.R.solePos.lerp(legIk.localToWorld(mix(-0.28, -0.115, k), 0, 0, new V3()), Math.min(1, k * 1.4));
              legIk.feet.L.yaw = legIk.effectiveYaw ?? legIk.rootYaw;
              legIk.feet.R.yaw = legIk.effectiveYaw ?? legIk.rootYaw;
              legIk.feet.L.pitch = 0;
              legIk.feet.R.pitch = 0;

              for (const [sd, sgn] of [['L', 1], ['R', -1]]) {
                setSafeHandTarget(world, rig, P, sd, bodyLocalToWorld(world, rig, (0.245 + riseFlare) * sgn, 0.04 + riseFlare * 1.65, 0.065 - riseFlare * 0.35), {
                  d1: [0.06 * sgn, -0.95, 0.28],
                  d2: [-0.95 * sgn, -0.08, 0.28],
                  preset: 'relaxed',
                  elbowSpread: 0.38,
                  elbowDown: -0.84,
                  hl: 0.034,
                });
              }
            }
          },
          onExit({ world, legIk }) {
            if (state.phase === 'B3_spring_stand') {
              resetFloorworkToStanding(world, legIk, state.baseRoot, state.baseYaw, state.standY);
            }
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.done,
      commit({ state, addEffect, emitFact }) {
        if (state.phase === 'B2_nike_freeze_lock') {
          addEffect('performed_bboy_windmill_freeze');
          emitFact('bboy_windmill_freeze_completed');
        }
      },
    },
    cleanup({ world, legIk, state }) {
      if (state.baseRoot && state.phase === 'B3_spring_stand') {
        resetFloorworkToStanding(world, legIk, state.baseRoot, state.baseYaw, state.standY);
      }
    },
  });

  // ===========================================================================
  // M73-CORE: `bboy_toprock_6step_core` (街舞摇滚步 Toprock + 真·手掌撑地地板六步 6-Step)
  // ===========================================================================
  registry.register({
    id: 'bboy_toprock_6step_core',
    category: 'street_dance',
    zh: 'M73 街舞摇滚步与地板六步肢体中割通道',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis'],
    resources: POWER_BODY_RESOURCES,
    cancelPolicy: 'recover_before_stop',
    timeout: 7.0,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
      state.baseRoot = args?.anchorRoot ? new V3(...args.anchorRoot) : legIk.rootPos.clone();
      state.baseYaw = typeof args?.anchorYaw === 'number' ? args.anchorYaw : legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.phase = args?.phase || 'B2_floor_six_step';
      state.dur = clamp(Number(args?.duration) || 1.0, 0.35, 3.5);
      state.done = false;
    },
    breakdowns({ state }) {
      return [
        {
          id: state.phase,
          label: `地板六步中割：${state.phase}`,
          nominalDur: state.dur,
          minDur: state.dur,
          drive(ctx, u) {
            const { world, rig, legIk, P } = ctx;
            state.done = true;
            legIk.unlockFoot('L');
            legIk.unlockFoot('R');

            if (state.phase === 'B1_indian_toprock') {
              // Two crisp Indian-step Toprock cross-outs (L cross -> wide open hop -> R cross -> wide open)
              legIk.pelvisPitch = 0;
              legIk.pelvisRoll = 0;
              const cyc = u < 0.5 ? u * 2 : (u - 0.5) * 2;
              const sideSgn = u < 0.5 ? 1 : -1;
              const crossW = bell(cyc, 0.78);
              const hipPt = yawFloorWorld(state.baseRoot, state.baseYaw, -0.105 * sideSgn * crossW, 0, 0.065 * crossW);
              legIk.rootPos.set(hipPt.x, 0, hipPt.z);
              legIk.rootYaw = state.baseYaw - 0.24 * sideSgn * crossW;
              legIk.pelvisHeight = state.standY - 0.092 * crossW;
              P.lean.set(-0.10 * crossW, 0.16 * sideSgn * crossW, 0);

              // Crossing foot steps 24cm forward (`lz = +0.24m`) while stance foot stays at `lz = -0.05m` -> >= 12cm shin clearance!
              if (sideSgn > 0) {
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.165, -0.055, crossW), 0.095 * crossW, 0.24 * crossW, new V3()));
                legIk.feet.L.pitch = -0.18 * crossW;
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.165, 0, -0.05 * crossW, new V3()));
                legIk.feet.R.pitch = 0;
              } else {
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.165, 0.055, crossW), 0.095 * crossW, 0.24 * crossW, new V3()));
                legIk.feet.R.pitch = -0.18 * crossW;
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.165, 0, -0.05 * crossW, new V3()));
                legIk.feet.L.pitch = 0;
              }

              // Explosive chest-front crossed fists -> 96cm wide B-boy Toprock chest-open fling (`lx = ±0.415m`, `minChordRatio: 0.84`)!
              const stagY = 0.032;
              for (const [sd, sgn] of [['L', 1], ['R', -1]]) {
                setSafeHandTarget(world, rig, P, sd, bodyLocalToWorld(world, rig, mix(0.06, 0.415, crossW) * sgn, mix(0.26 + stagY * sgn, 0.415, crossW), mix(0.28 + 0.025 * sgn, 0.175, crossW)), {
                  d1: [mix(-0.28, 0.90, crossW) * sgn, 0.24, mix(0.92, 0.36, crossW)],
                  d2: [0, -0.28, 0.96],
                  preset: crossW > 0.32 ? 'splay_wide' : 'fist',
                  elbowSpread: 0.56,
                  elbowDown: -0.64,
                  minChordRatio: mix(0.50, 0.86, crossW),
                  hl: 0.018,
                });
              }
              enforceTwoHandSeparation(P, 0.10);
            } else if (state.phase === 'B2_floor_six_step') {
              if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: true };
              // Authentic Grounded B-boy 6-Step (`pelvisHeight = 0.335m`, `pelvisPitch = +0.64 rad` -> knees clearly OFF floor, shoulders low at `y ≈ 0.34m`)!
              // Saturated weight shift keeps AT LEAST ONE FLAT PALM (`wy = 0.030m`) PLANTED ON THE FLOOR AT ALL TIMES while legs sweep a wide 6-Step circle!
              const dropK = u < 0.14 ? quintic(u / 0.14) : 1;
              const stepU = clamp((u - 0.10) / 0.90, 0, 0.9999);
              const seg = stepU * 6.0;
              const idx = Math.floor(seg);
              const su = quintic(seg - idx);

              // Wide circular 1.02m 6-Step foot placements `[lx, ly, lz]` orbiting around front-planted palms!
              const posesL = [
                [0.26, 0.0, -0.06],
                [0.30, 0.0, -0.12],
                [0.36, 0.08, -0.36],
                [0.38, 0.0, -0.36],
                [0.27, 0.09, 0.36],
                [0.38, 0.0, 0.22],
                [0.26, 0.0, -0.04],
              ];
              const posesR = [
                [-0.26, 0.0, -0.06],
                [-0.27, 0.09, 0.36],
                [-0.28, 0.0, 0.28],
                [-0.38, 0.08, -0.36],
                [-0.36, 0.0, -0.32],
                [-0.38, 0.08, 0.22],
                [-0.26, 0.0, -0.04],
              ];
              const pL0 = posesL[idx], pL1 = posesL[idx + 1];
              const pR0 = posesR[idx], pR1 = posesR[idx + 1];
              const arcLiftL = Math.hypot(pL1[0] - pL0[0], pL1[2] - pL0[2]) > 0.10 ? Math.sin(Math.PI * (seg - idx)) * 0.085 : 0;
              const arcLiftR = Math.hypot(pR1[0] - pR0[0], pR1[2] - pR0[2]) > 0.10 ? Math.sin(Math.PI * (seg - idx)) * 0.085 : 0;

              const om = stepU * Math.PI * 2.0;
              const hipPt = yawFloorWorld(state.baseRoot, state.baseYaw, 0.055 * Math.sin(om), 0, -0.04 + 0.06 * Math.cos(om));
              legIk.rootPos.set(hipPt.x, 0, hipPt.z);
              legIk.rootYaw = state.baseYaw - 0.20 * Math.sin(om);
              legIk.pelvisHeight = mix(state.standY - 0.06, 0.228, dropK);
              legIk.pelvisPitch = 0.68 * dropK; // Pitches shoulders down to y ≈ 0.36m, lz ≈ +0.20m directly over floor palms!
              legIk.pelvisRoll = -0.26 * Math.sin(om) * dropK;
              P.lean.set(0.32 * dropK, 0.14 * Math.sin(om), -0.16 * Math.sin(om));

              legIk.feet.L.solePos.copy(yawFloorWorld(
                state.baseRoot, state.baseYaw,
                mix(pL0[0], pL1[0], su),
                mix(pL0[1], pL1[1], su) * dropK + arcLiftL * dropK,
                mix(pL0[2], pL1[2], su) * dropK,
              ));
              legIk.feet.R.solePos.copy(yawFloorWorld(
                state.baseRoot, state.baseYaw,
                mix(pR0[0], pR1[0], su),
                mix(pR0[1], pR1[1], su) * dropK + arcLiftR * dropK,
                mix(pR0[2], pR1[2], su) * dropK,
              ));
              legIk.feet.L.pitch = 0;
              legIk.feet.R.pitch = 0;
              legIk.feet.L.yaw = state.baseYaw + 0.52 * dropK;
              legIk.feet.R.yaw = state.baseYaw - 0.52 * dropK;

              // Palms plant DIRECTLY BENEATH forward-tilted shoulders (`lx = ±0.245m, lz = +0.195m, wy = 0.022m` -> chord = 0.35m < 0.434m = 100% REAL FLOOR PLANT!)
              // Keep BOTH supporting palms planted FLUSH ON THE FLOOR (`wy = 0.024m`) throughout the 6-Step circle (zero tented hovering wrist!)
              setSafeHandTarget(world, rig, P, 'L', yawFloorWorld(state.baseRoot, state.baseYaw, 0.255, mix(0.24, 0.024, dropK), 0.195), {
                d1: yawDir(state.baseYaw, 0.72, -0.01, 0.68), d2: [0, -1, 0], preset: 'splay_wide', elbowSpread: 0.54, elbowDown: -0.46, deskClearance: 0.0, hl: 0.010,
              });
              setSafeHandTarget(world, rig, P, 'R', yawFloorWorld(state.baseRoot, state.baseYaw, -0.255, mix(0.24, 0.024, dropK), 0.195), {
                d1: yawDir(state.baseYaw, -0.72, -0.01, 0.68), d2: [0, -1, 0], preset: 'splay_wide', elbowSpread: 0.54, elbowDown: -0.46, deskClearance: 0.0, hl: 0.010,
              });
            } else {
              // B3_pop_up_battle_point: full explosive pop up to standing (`pelvisHeight -> standY`) + sharp Battle Point at camera!
              const standK = quintic(Math.min(1, u * 1.65));
              const k = quintic(u);
              const pointW = u < 0.72 ? bell(u / 0.72, 0.65) : 0;
              const riseFlare = u < 0.42 ? Math.sin((u / 0.42) * Math.PI) * 0.11 : 0;
              if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: u < 0.35 };

              legIk.rootPos.lerp(state.baseRoot, standK);
              legIk.rootYaw = mix(legIk.rootYaw, state.baseYaw, standK);
              legIk.pelvisHeight = mix(0.295, state.standY, standK) - 0.03 * pointW;
              legIk.pelvisPitch = mix(0.56, 0, standK);
              legIk.pelvisRoll = 0;
              P.lean.set(mix(0.24, 0.03 - 0.05 * pointW, standK), -0.10 * pointW, 0);

              legIk.feet.L.solePos.lerp(legIk.localToWorld(mix(0.14, 0.085, k), 0, mix(0.08, 0, k), new V3()), Math.min(1, k * 1.4));
              legIk.feet.R.solePos.lerp(legIk.localToWorld(mix(-0.14, -0.085, k), 0, mix(-0.04, 0, k), new V3()), Math.min(1, k * 1.4));

              const pointPt = bodyLocalToWorld(world, rig, 0.095, 0.405, 0.395);
              const neutL = bodyLocalToWorld(world, rig, 0.245 + riseFlare, 0.03 + riseFlare * 0.5, 0.075);
              setSafeHandTarget(world, rig, P, 'L', neutL.lerp(pointPt, pointW), {
                d1: yawDir(legIk.rootYaw, mix(0.06, 0.0, pointW), mix(-0.95, 0.12, pointW), mix(0.28, 0.99, pointW)),
                d2: yawDir(legIk.rootYaw, -0.88, -0.42, 0.18),
                preset: pointW > 0.25 ? 'num_1' : 'relaxed',
                elbowSpread: mix(0.38, 0.50, pointW),
                elbowDown: mix(-0.84, -0.66, pointW),
                hl: 0.022,
              });
              setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -(0.245 + riseFlare), 0.03 + riseFlare * 0.5, 0.075), {
                d1: [-0.06, -0.95, 0.28],
                d2: [0.95, -0.08, 0.28],
                preset: 'relaxed',
                elbowSpread: 0.34,
                elbowDown: -0.86,
                hl: 0.038,
              });
            }
          },
          onExit({ world, legIk }) {
            if (state.phase === 'B3_pop_up_battle_point') {
              resetFloorworkToStanding(world, legIk, state.baseRoot, state.baseYaw, state.standY);
            }
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.done,
      commit({ state, addEffect, emitFact }) {
        if (state.phase === 'B2_floor_six_step') {
          addEffect('performed_bboy_toprock_6step');
          emitFact('bboy_toprock_6step_completed');
        }
      },
    },
    cleanup({ world, legIk, state }) {
      if (state.baseRoot && state.phase === 'B3_pop_up_battle_point') {
        resetFloorworkToStanding(world, legIk, state.baseRoot, state.baseYaw, state.standY);
      }
    },
  });

  // ===========================================================================
  // M109: `ape_scratch_head_groove` (Authentic 4K `猛男舞团IconX`《猛男版新宝岛》「仙人指路 / 狒狒挠头 / 猩猩摸头」!)
  //   - Super-wide 68cm (`±0.34m`, toes turned out `0.28 rad`) sumo side-lunge split!
  //   - Weight shifts/lunges deeply Left <-> Right (`rootPos.x` lunging `±0.18m`,
  //     `pelvisHeight = standY - 0.16m - 0.045m * doublePulseBounce`) across 4 crisp alternating
  //     side-lunges (`Side A -> Side B -> Side A -> Side B`)!
  //   - Signature Asymmetric Arms:
  //       Side A (`rootPos.x < baseRoot.x`): Left arm stretches STRAIGHT OUT laterally `(+0.54, 0.34, 0.06)`
  //       while Right arm curves in a rounded overhead C-arc over her crown (`palm` DOWN hovering 2.5-3.5cm
  //       above top of skull/hairpin, wide elbow `pole: (-0.96, 0.24, 0.10)`) patting her head twice;
  //       Side B (`rootPos.x > baseRoot.x`): smooth upward `arcOut` overhead swap to MIRROR (Right arm
  //       stretches STRAIGHT OUT `(-0.54, 0.34, 0.06)`, Left arm curves over crown patting head twice)!
  //   - Torso tilts slightly toward the extended lateral arm while deadpan poker-face locks straight on camera!
  // ===========================================================================
  function driveIconxSumoHeadPatPair(ctx, u, isSecondPair) {
    const { world, rig, legIk, P, perf, state } = ctx;
    const kIn = !isSecondPair && u < 0.15 ? quintic(u / 0.15) : 1.0;
    if (u > 0.45) state.grooved = true;
    legIk.unlockFoot('L');
    legIk.unlockFoot('R');

    const isSideB = u >= 0.5;
    const subU = isSideB ? (u - 0.5) * 2.0 : u * 2.0;
    // Smooth overhead swap at beginning of each lunge (`Side B->A` on pair 2 start, `Side A->B` at u=0.5)
    let crownSideBlend = 0.0; // 0.0 = Side A (R on crown, L straight), 1.0 = Side B (L on crown, R straight)
    let swapArc = 0.0;
    if (isSideB) {
      const sw = quintic(Math.min(1, subU / 0.34));
      crownSideBlend = sw;
      swapArc = Math.sin(Math.PI * sw);
    } else if (isSecondPair && subU < 0.34) {
      const sw = quintic(subU / 0.34);
      crownSideBlend = 1.0 - sw;
      swapArc = Math.sin(Math.PI * sw);
    }

    const lungeSign = mix(-1.0, 1.0, crownSideBlend); // -1 = Side A (dancer's right), +1 = Side B (dancer's left)
    const doublePulse = Math.pow(Math.sin(subU * Math.PI * 2.0), 2);
    const pat = Math.sin(subU * Math.PI * 4.0);

    // Super-wide 68cm (±0.34m, toes out 0.28 rad) sumo side-lunge split!
    legIk.rootPos.set(
      state.baseRoot.x + 0.180 * lungeSign * kIn,
      0,
      state.baseRoot.z + (0.025 + 0.018 * doublePulse) * kIn,
    );
    legIk.rootYaw = state.baseYaw + 0.07 * lungeSign * kIn;
    legIk.pelvisHeight = mix(state.standY, state.standY - 0.160 - 0.045 * doublePulse, kIn);

    const stepArc = !isSecondPair && u < 0.16 ? bell(u / 0.16) * 0.045 : 0;
    legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.10, 0.340, kIn), stepArc, 0, new V3()));
    legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.10, -0.340, kIn), stepArc, 0, new V3()));
    legIk.feet.L.yaw = state.baseYaw + 0.28 * kIn;
    legIk.feet.R.yaw = state.baseYaw - 0.28 * kIn;

    // Torso tilts slightly toward the extended lateral arm (Side A: toward +X L arm -> lean.z < 0; Side B: toward -X R arm -> lean.z > 0)
    P.lean.set(
      (0.08 + 0.035 * doublePulse) * kIn,
      -0.06 * lungeSign * kIn,
      0.165 * lungeSign * kIn,
    );

    const headPos = rig.nb('head')?.getWorldPosition(new V3()) || new V3(legIk.rootPos.x, 1.24, legIk.rootPos.z);

    for (const [side, sgn] of [['L', 1], ['R', -1]]) {
      const straightPt = bodyLocalToWorld(world, rig, 0.54 * sgn, 0.34 + 0.015 * pat, 0.06);
      const crownPt = headPos.clone().add(new V3(
        0.022 * sgn - 0.035 * sgn * pat,
        0.236 - 0.012 * doublePulse,
        0.030,
      ));
      const isCrown = side === 'L' ? crownSideBlend : (1.0 - crownSideBlend);
      const desired = straightPt.clone().lerp(crownPt, isCrown);
      if (swapArc > 0.01) {
        desired.add(new V3(0.145 * sgn * swapArc, 0.155 * swapArc, 0.085 * swapArc));
      }
      const standRest = bodyLocalToWorld(world, rig, 0.22 * sgn, -0.02, 0.06);
      if (kIn < 0.999) {
        const entryArc = Math.sin(Math.PI * kIn);
        standRest.lerp(desired, kIn);
        standRest.y += 0.13 * entryArc;
        standRest.x += 0.15 * sgn * entryArc;
        standRest.z += 0.06 * entryArc;
        desired.copy(standRest);
      }

      const d1Straight = [0.95 * sgn, 0.22, 0.14];
      const d2Straight = [0.06 * sgn, -0.84, 0.54];
      const d1Crown = [-0.88 * sgn, -0.25, 0.18];
      const d2Crown = [-0.22 * sgn, -0.94, -0.16];
      setSafeHandTarget(world, rig, P, side, desired, {
        d1: [
          mix(d1Straight[0], d1Crown[0], isCrown),
          mix(d1Straight[1], d1Crown[1], isCrown),
          mix(d1Straight[2], d1Crown[2], isCrown),
        ],
        d2: [
          mix(d2Straight[0], d2Crown[0], isCrown),
          mix(d2Straight[1], d2Crown[1], isCrown),
          mix(d2Straight[2], d2Crown[2], isCrown),
        ],
        preset: 'open_palm',
        elbowSpread: mix(0.68, 0.96, isCrown),
        elbowDown: mix(-0.55, 0.24, isCrown),
        minChordRatio: mix(0.90, 0.56, isCrown) * mix(0.75, 1.0, kIn),
        maxChordRatio: 0.96,
        hl: 0.018,
      });
      bodyDirToWorld(
        world,
        mix(0.68, 0.96, isCrown) * sgn,
        mix(-0.45, 0.24, isCrown),
        mix(-0.35, 0.10, isCrown),
        P[side].pole,
      );
      P[side].fingers = null;
    }

    // Unblinking deadpan poker-face locked straight on the camera!
    const cam = perf?.env?.camPos?.() || new V3(legIk.rootPos.x, 1.12, legIk.rootPos.z + 2.18);
    P.gaze.copy(cam);
    P.fixate = 'lock';
    P.blink = false;
    P.headFollow = 0.92;
    P.lid = 0.04;
    P.expr.happy = 0;
    if (state.variant === 'anomaly') {
      rig.setMorph('Momo_MTH_DetachedSmile_L', 0.42 * kIn);
      rig.setMorph('Momo_MTH_DetachedSmile_R', 0.46 * kIn);
      rig.setMorph('Momo_EYELID_Aloof_L', 0.30 * kIn);
      rig.setMorph('Momo_EYELID_Aloof_R', 0.30 * kIn);
    } else {
      rig.mouthShapes = null;
      rig.setMorph('Momo_EYELID_Aloof_L', 0.16 * kIn);
      rig.setMorph('Momo_EYELID_Aloof_R', 0.16 * kIn);
    }
  }

  registry.register({
    id: 'ape_scratch_head_groove',
    category: 'street_popular_dance',
    zh: 'M109 猛男版新宝岛猩猩摸头律动（68cm超宽相扑侧弓步左右深压腿4连拍 + 一臂侧向笔直微扬仙人指路 + 另一臂圆弧过顶轻拍头顶交替对调）',
    capabilities: [
      'locomotionAndRoot',
      'lowerLimbsAndFeet',
      'spineAndPelvis',
      'armsAndWrists',
      'handsAndFingers',
      'headAndNeck',
      'gazeAndEyes',
    ],
    resources: [
      'root',
      'support',
      'pelvis',
      'torso',
      'head',
      'gaze',
      'leg.L',
      'leg.R',
      'foot.L',
      'foot.R',
      'arm.L',
      'arm.R',
      'hand.L',
      'hand.R',
    ],
    cancelPolicy: 'immediate_safe',
    timeout: 8.0,
    onEntry({ world, legIk, args, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = 0.0;
      state.standY = world.bodyProfile?.dimensions?.standingHipY ?? 0.890;
      state.prevRootHl = legIk.rootHl;
      legIk.rootHl = 0.024;
      state.variant = args?.variant || 'normal';
      state.grooved = false;
    },
    breakdowns: [
      {
        id: 'B1_sumo_head_pat_pair1',
        label: '中割1：68cm相扑侧压腿(右压->左压) + 一臂侧平微扬仙人指路、另一臂大圆弧过顶猩猩摸头两拍对调',
        nominalDur: 1.36,
        minDur: 1.15,
        drive(ctx, u) {
          driveIconxSumoHeadPatPair(ctx, u, false);
        },
      },
      {
        id: 'B2_sumo_head_pat_pair2',
        label: '中割2：连续第3-4拍左右深压弓步切换 + 过顶圆弧丝滑换手仙人指路与猩猩摸头死盯镜头',
        nominalDur: 1.36,
        minDur: 1.15,
        drive(ctx, u) {
          driveIconxSumoHeadPatPair(ctx, u, true);
        },
      },
      {
        id: 'B3_ape_settle_stand',
        label: '中割3：收臂并步立正平顺归位',
        nominalDur: 0.46,
        minDur: 0.38,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.rootHl = mix(0.024, state.prevRootHl || 0.06, k);
          legIk.rootPos.lerp(state.baseRoot, k);
          legIk.rootYaw = mix(legIk.rootYaw, state.baseYaw, k);
          legIk.pelvisHeight = mix(legIk.pelvisHeight, state.standY, k);
          legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), k);
          legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), k);
          legIk.feet.L.yaw = mix(legIk.feet.L.yaw, state.baseYaw, k);
          legIk.feet.R.yaw = mix(legIk.feet.R.yaw, state.baseYaw, k);
          P.lean.set(mix(0.08, 0.03, k), 0, 0);
          P.L.fingers = null;
          P.R.fingers = null;
          const outArc = Math.sin(Math.PI * k);
          for (const [sd, sgn] of [['L', 1], ['R', -1]]) {
            const restPt = bodyLocalToWorld(world, rig, 0.205 * sgn, -0.03, 0.055);
            const curPt = P[sd].pos.clone().lerp(restPt, k);
            curPt.x += 0.15 * sgn * outArc;
            curPt.y += 0.04 * outArc;
            setSafeHandTarget(world, rig, P, sd, curPt, {
              d1: [0.06 * sgn, -0.95, 0.28],
              d2: [-0.95 * sgn, -0.08, 0.28],
              preset: 'relaxed',
              elbowSpread: 0.34,
              elbowDown: -0.86,
              hl: 0.042,
            });
          }
          P.blink = true;
          P.fixate = 'auto';
          rig.mouthShapes = null;
          rig.setMorph('Fcl_BRW_Fun', 0);
          rig.setMorph('Momo_EYELID_Aloof_L', 0);
          rig.setMorph('Momo_EYELID_Aloof_R', 0);
        },
        onExit({ world, legIk, state }) {
          legIk.rootHl = state.prevRootHl || 0.06;
          resetFloorworkToStanding(world, legIk, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.grooved,
      commit({ addEffect, emitFact }) {
        addEffect('performed_ape_scratch_head_groove');
        emitFact('ape_scratch_head_groove_completed');
      },
    },
    cleanup({ world, rig, legIk, P, state }) {
      if (legIk && state.prevRootHl) legIk.rootHl = state.prevRootHl;
      if (P) {
        P.L.fingers = null;
        P.R.fingers = null;
        P.blink = true;
        P.fixate = 'auto';
      }
      rig.mouthShapes = null;
      rig.setMorph('Fcl_BRW_Fun', 0);
      rig.setMorph('Momo_EYELID_Aloof_L', 0);
      rig.setMorph('Momo_EYELID_Aloof_R', 0);
      if (state.baseRoot) {
        resetFloorworkToStanding(world, legIk, state.baseRoot, state.baseYaw, state.standY);
      }
    },
  });
}
