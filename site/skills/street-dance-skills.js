// Coupled 3D Floorwork & Street-Dance Breaking Power Moves (`site/skills/street-dance-skills.js`):
//   - M71 `bboy_thomas_flare_core` & `bboy_thomas_flare` (托马斯大回旋 / 托马斯全旋：真·双手交替撑地分腿圆周大回旋！)
//   - M72 `bboy_windmill_freeze_core` (街舞大风车扫腿衔接单手撑地空中斜踢 Nike Freeze 定格！)
//   - M73 `bboy_toprock_6step_core` (街舞摇滚步 Toprock + 下蹲撑地地板六步 Footwork！)
//
// Architectural Note for Parallel Breakdown Execution:
//   Each `*_core` skill claims ONLY body & limb resources `['root', 'support', 'pelvis', 'torso',
//   'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R']`, leaving `['head', 'gaze']`
//   100% free so `chan_head_gaze` executes concurrently in parallel (`type: 'parallel'`) inside every breakdown!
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

// Yaw-invariant floorwork local-to-world helper (`+lx` = actor left, `+wy` = world Y, `+lz` = actor forward)
// Clamps safely outside `desk_01` (`x in [-0.59, 0.59], z in [0.05, 0.67]`) and room walls (`x >= -1.24`).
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
}

// Shared kinematic drivers for M71 Thomas Flare phases B1 / B2 / B3
function driveThomasFlareB1(ctx, u, baseRoot, baseYaw, standY) {
  const { world, rig, legIk, P } = ctx;
  if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: true };
  const k = quintic(u);
  legIk.unlockFoot('L');
  legIk.unlockFoot('R');

  // Wind-up Toprock twist -> lower CoM smoothly toward left-hand floor plant (`pelvisHeight: 0.89 -> 0.49m`)
  const hipPt = yawFloorWorld(baseRoot, baseYaw, 0.04 * k, 0, 0);
  legIk.rootPos.set(hipPt.x, 0, hipPt.z);
  legIk.rootYaw = baseYaw + 0.26 * bell(u * 0.8);
  legIk.pelvisHeight = mix(standY, 0.49, k);
  P.lean.set(0.24 * k, -0.18 * k, -0.16 * k);

  // Left leg bends as entry support while right leg kicks wide out to initiate the V-straddle orbit!
  const kickK = u > 0.35 ? quintic((u - 0.35) / 0.65) : 0;
  legIk.feet.L.solePos.copy(yawFloorWorld(baseRoot, baseYaw, mix(0.11, 0.18, k), 0.08 * kickK, 0.08 * k));
  legIk.feet.R.solePos.copy(yawFloorWorld(baseRoot, baseYaw, mix(-0.11, -0.46, kickK), 0.25 * kickK, 0.26 * kickK));

  // Left palm reaches smoothly down to plant on the floor (`y = 0.048m`); right arm prepares wide counterbalance
  const plantL = yawFloorWorld(baseRoot, baseYaw, 0.165, 0.048, 0.05);
  const standL = bodyLocalToWorld(world, rig, 0.20, 0.18, 0.16);
  setSafeHandTarget(world, rig, P, 'L', standL.lerp(plantL, k), {
    d1: yawDir(baseYaw, 0.15, -0.10, 0.98), d2: [0, -1, 0], preset: 'splay_wide', elbowSpread: 0.74, deskClearance: 0.0, hl: 0.028,
  });
  const guardR = yawFloorWorld(baseRoot, baseYaw, -0.24, mix(standY - 0.05, 0.26, k), 0.10);
  setSafeHandTarget(world, rig, P, 'R', guardR, {
    d1: yawDir(baseYaw, -0.25, -0.25, 0.92), d2: [0, -1, 0], preset: 'open_palm', elbowSpread: 0.76, deskClearance: 0.0, hl: 0.030,
  });
}

function driveThomasFlareB2(ctx, u, baseRoot, baseYaw) {
  const { world, rig, legIk, P, state } = ctx;
  if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: true };
  // 2 full 360° high-momentum Thomas Flare revolutions (`theta: 0 -> 4π`) with eased start/finish acceleration!
  const orbitU = u < 0.12 ? 0.5 * (u / 0.12) * u : u > 0.88 ? 1 - 0.5 * ((1 - u) / 0.12) * (1 - u) : u;
  const theta = orbitU * Math.PI * 4.0;
  legIk.unlockFoot('L');
  legIk.unlockFoot('R');

  // Counter-orbiting pelvis in actor-yaw frame (`radius = 0.072m`, `pelvisHeight = 0.39..0.44m`)
  const hipR = 0.072;
  const hLx = -hipR * Math.cos(theta);
  const hLz = -hipR * Math.sin(theta) * 0.72;
  const hipWorld = yawFloorWorld(baseRoot, baseYaw, hLx, 0, hLz);
  legIk.rootPos.set(hipWorld.x, 0, hipWorld.z);
  legIk.rootYaw = baseYaw + 0.18 * Math.sin(theta);
  legIk.pelvisHeight = 0.485 + 0.025 * Math.sin(theta * 2.0);

  // Torso tilts dynamically around the flare cone so shoulders stay directly over the planting palms!
  P.lean.set(
    0.26 * Math.cos(theta),
    0.16 * Math.sin(theta),
    -0.24 * Math.sin(theta),
  );

  // Wide V-straddle legs (`~106°` phase separation, radial reach `0.52m` -> sleek extended ~62° knee flex, zero acute bend!)
  // Inclined flare plane keeps low sweeping front pass at `y >= 0.14m` (0.0m floor penetration!) and high back flare at `y = 0.55m`!
  const straddleHalf = 0.92;
  const legRadius = 0.52;
  for (const [sd, phaseOff] of [['L', straddleHalf], ['R', -straddleHalf]]) {
    const phi = theta + phaseOff;
    const fLx = hLx + legRadius * Math.cos(phi);
    const fLz = hLz + legRadius * Math.sin(phi) * 0.80;
    const fy = 0.345 - 0.205 * Math.sin(phi); // Sweeps smoothly between 0.14m (low front) and 0.55m (high back flare!)
    const fWorld = yawFloorWorld(baseRoot, baseYaw, fLx, fy, fLz);
    legIk.feet[sd].solePos.copy(fWorld);
    legIk.feet[sd].yaw = baseYaw + Math.atan2(fLx - hLx, fLz - hLz) * 0.35;
    legIk.feet[sd].pitch = -0.28; // Pointed gymnast/B-girl toes during flare!
    state.maxFlareFootY = Math.max(state.maxFlareFootY || 0, fy);
  }
  state.flareRevs = Math.max(state.flareRevs || 0, theta / (Math.PI * 2));

  // Alternating L/R floor hand-plant (`y = 0.045m` when bearing weight, lifting smoothly to `y = 0.24m` as legs pass!)
  const wPlantL = 0.5 + 0.5 * Math.cos(theta);
  const wPlantR = 1.0 - wPlantL;
  const pL = yawFloorWorld(baseRoot, baseYaw, 0.16, mix(0.245, 0.045, wPlantL), 0.04 + 0.04 * (1 - wPlantL));
  const pR = yawFloorWorld(baseRoot, baseYaw, -0.16, mix(0.245, 0.045, wPlantR), 0.04 + 0.04 * (1 - wPlantR));

  setSafeHandTarget(world, rig, P, 'L', pL, {
    d1: yawDir(baseYaw, 0.12, -0.10, 0.98),
    d2: [0, -1, 0],
    preset: wPlantL > 0.5 ? 'splay_wide' : 'open_palm',
    elbowSpread: 0.78,
    deskClearance: 0.0,
    hl: 0.022,
  });
  setSafeHandTarget(world, rig, P, 'R', pR, {
    d1: yawDir(baseYaw, -0.12, -0.10, 0.98),
    d2: [0, -1, 0],
    preset: wPlantR > 0.5 ? 'splay_wide' : 'open_palm',
    elbowSpread: 0.78,
    deskClearance: 0.0,
    hl: 0.022,
  });
  enforceTwoHandSeparation(P, 0.14);
}

function driveThomasFlareB3(ctx, u, baseRoot, baseYaw, standY) {
  const { world, rig, legIk, P } = ctx;
  const k = quintic(u);
  const poseW = u > 0.35 ? bell((u - 0.35) / 0.65, 0.7) : 0;
  legIk.unlockFoot('L');
  legIk.unlockFoot('R');

  // Push off floor -> tuck feet onto `[±0.11, 0, 0]` -> spring upright into crisp B-girl cross-arm stance -> neutral!
  legIk.rootPos.lerpVectors(new V3(baseRoot.x, 0, baseRoot.z), baseRoot, k);
  legIk.rootYaw = mix(legIk.rootYaw, baseYaw, k);
  if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: true };
  legIk.pelvisHeight = mix(0.49, standY, k) - 0.03 * poseW;
  P.lean.set(mix(0.22, 0.03 - 0.06 * poseW, k), 0, 0);

  legIk.feet.L.solePos.lerp(legIk.localToWorld(mix(0.14, 0.085, k), 0, 0, new V3()), Math.min(1, k * 1.35));
  legIk.feet.R.solePos.lerp(legIk.localToWorld(mix(-0.14, -0.085, k), 0, 0, new V3()), Math.min(1, k * 1.35));
  legIk.feet.L.pitch = 0;
  legIk.feet.R.pitch = 0;

  // Brief confident B-girl layered chest-cross flourish (`poseW`) before settling cleanly to relaxed side hang!
  const neutralL = bodyLocalToWorld(world, rig, 0.195, -0.03, 0.04);
  const neutralR = bodyLocalToWorld(world, rig, -0.195, -0.03, 0.04);
  const crossL = bodyLocalToWorld(world, rig, -0.07, 0.27, 0.23);
  const crossR = bodyLocalToWorld(world, rig, 0.07, 0.22, 0.19);

  setSafeHandTarget(world, rig, P, 'L', neutralL.clone().lerp(crossL, poseW), {
    preset: poseW > 0.25 ? 'open_palm' : 'relaxed', elbowSpread: 0.62, deskClearance: 0.0, hl: 0.035,
  });
  setSafeHandTarget(world, rig, P, 'R', neutralR.clone().lerp(crossR, poseW), {
    preset: poseW > 0.25 ? 'open_palm' : 'relaxed', elbowSpread: 0.58, deskClearance: 0.0, hl: 0.035,
  });
  enforceTwoHandSeparation(P, 0.052);
}

export function registerStreetDanceSkills(registry) {
  // ===========================================================================
  // M71-CORE: `bboy_thomas_flare_core` (Per-breakdown parallel body track for M71)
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

  // Standalone full M71 skill (in case invoked directly by skillId `bboy_thomas_flare`)
  registry.register({
    id: 'bboy_thomas_flare',
    category: 'street_dance',
    zh: 'M71 街舞托马斯大回旋（摇滚步下潜撑地 → 双手交替撑地分腿圆周大回旋两周 → 推地收腿抱臂站起）',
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
  // M72-CORE: `bboy_windmill_freeze_core` (街舞大风车扫腿衔接单手定格 Nike Freeze)
  // ===========================================================================
  registry.register({
    id: 'bboy_windmill_freeze_core',
    category: 'street_dance',
    zh: 'M72 街舞风车接单手定格 Freeze 肢体中割通道',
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
            if (state.phase === 'B1_windmill_helical_sweep') {
              // Drop into low helical scissoring Windmill sweep (`pelvisHeight: 0.89 -> 0.48m`)
              const dropK = u < 0.32 ? quintic(u / 0.32) : 1;
              const om = u * Math.PI * 2.2;
              const hipPt = yawFloorWorld(state.baseRoot, state.baseYaw, 0.05 * Math.sin(om), 0, 0);
              legIk.rootPos.set(hipPt.x, 0, hipPt.z);
              legIk.rootYaw = state.baseYaw + om * 0.82;
              legIk.pelvisHeight = mix(state.standY, 0.48, dropK);
              P.lean.set(-0.22 * dropK, 0.20 * Math.cos(om), 0.25 * Math.sin(om));

              legIk.feet.L.solePos.copy(
                yawFloorWorld(state.baseRoot, state.baseYaw, 0.46 * Math.cos(om), mix(0, 0.34 + 0.20 * Math.sin(om), dropK), 0.40 * Math.sin(om)),
              );
              legIk.feet.R.solePos.copy(
                yawFloorWorld(state.baseRoot, state.baseYaw, -0.46 * Math.cos(om), mix(0, 0.34 - 0.20 * Math.sin(om), dropK), -0.40 * Math.sin(om)),
              );
              setSafeHandTarget(world, rig, P, 'L', yawFloorWorld(state.baseRoot, legIk.rootYaw, 0.16, mix(0.65, 0.055, dropK), 0.06), {
                d1: yawDir(legIk.rootYaw, 0, 0, 1), d2: [0, -1, 0], preset: 'open_palm', elbowSpread: 0.74, deskClearance: 0.0, hl: 0.025,
              });
              setSafeHandTarget(world, rig, P, 'R', yawFloorWorld(state.baseRoot, legIk.rootYaw, -0.18, mix(0.65, 0.14, dropK), 0.08), {
                d1: yawDir(legIk.rootYaw, 0, 0, 1), d2: [0, -1, 0], preset: 'open_palm', elbowSpread: 0.74, deskClearance: 0.0, hl: 0.025,
              });
            } else if (state.phase === 'B2_nike_freeze_lock') {
              // Iconic B-girl Nike / Baby Freeze facing the camera: right palm planted on floor, left hand flashes high V-peace, asymmetric cocked air-legs!
              const snap = clamp(anticipationDriveSettle(Math.min(1, u * 2.0), { ant: 0.06, over: 0.07 }), 0, 1.07);
              const hipPt = yawFloorWorld(state.baseRoot, state.baseYaw, -0.04, 0, 0.02);
              legIk.rootPos.set(hipPt.x, 0, hipPt.z);
              legIk.rootYaw = state.baseYaw + 0.10;
              legIk.pelvisHeight = 0.495;
              P.lean.set(0.10, -0.14 * snap, 0.28 * snap);

              // High diagonal left leg kick (`y = 0.62m`) + stylish cocked right leg (`y = 0.22m`, knee interior >= 56°)!
              legIk.feet.L.solePos.copy(yawFloorWorld(state.baseRoot, state.baseYaw, 0.44 * snap, 0.54 * snap + 0.08, 0.08));
              legIk.feet.L.pitch = -0.30;
              legIk.feet.R.solePos.copy(yawFloorWorld(state.baseRoot, state.baseYaw, -0.30, 0.22, 0.28));
              legIk.feet.R.pitch = -0.22;

              // Right palm planted solidly on floor (`y = 0.045m`), left hand raised high in crisp V-peace salute!
              setSafeHandTarget(world, rig, P, 'R', yawFloorWorld(state.baseRoot, state.baseYaw, -0.16, 0.045, 0.05), {
                d1: yawDir(state.baseYaw, -0.15, -0.08, 0.98), d2: [0, -1, 0], preset: 'splay_wide', elbowSpread: 0.80, deskClearance: 0.0, hl: 0.020,
              });
              setSafeHandTarget(world, rig, P, 'L', yawFloorWorld(state.baseRoot, state.baseYaw, 0.24, 0.72, 0.16), {
                d1: yawDir(state.baseYaw, 0.25, 0.94, 0.20), d2: yawDir(state.baseYaw, 0, 0, 1), preset: 'v_peace', elbowSpread: 0.78, deskClearance: 0.0, hl: 0.022,
              });
            } else {
              // B3_spring_stand: crisp push-up back to upright standing
              const k = quintic(u);
              legIk.rootPos.lerp(state.baseRoot, k);
              legIk.rootYaw = mix(legIk.rootYaw, state.baseYaw, k);
              legIk.pelvisHeight = mix(0.495, state.standY, k);
              P.lean.set(mix(0.10, 0.03, k), 0, mix(0.26, 0, k));
              legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), Math.min(1, k * 1.3));
              legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), Math.min(1, k * 1.3));
              legIk.feet.L.pitch = 0;
              legIk.feet.R.pitch = 0;
              setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.195, -0.03, 0.04), { preset: 'relaxed', hl: 0.045 });
              setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.195, -0.03, 0.04), { preset: 'relaxed', hl: 0.045 });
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
  // M73-CORE: `bboy_toprock_6step_core` (街舞摇滚步 Toprock + 下蹲地板六步 Footwork)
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
              // Two big Indian-step Toprock cross-outs (L cross -> wide open -> R cross -> wide open) with wide chest spread!
              const cyc = u < 0.5 ? u * 2 : (u - 0.5) * 2;
              const sideSgn = u < 0.5 ? 1 : -1;
              const crossW = bell(cyc, 0.76);
              const hipPt = yawFloorWorld(state.baseRoot, state.baseYaw, -0.11 * sideSgn * crossW, 0, 0.07 * crossW);
              legIk.rootPos.set(hipPt.x, 0, hipPt.z);
              legIk.rootYaw = state.baseYaw - 0.26 * sideSgn * crossW;
              legIk.pelvisHeight = state.standY - 0.095 * crossW;
              P.lean.set(-0.12 * crossW, 0.18 * sideSgn * crossW, 0);

              if (sideSgn > 0) {
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.16, -0.09, crossW), 0.10 * crossW, 0.22 * crossW, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.16, 0, -0.03 * crossW, new V3()));
              } else {
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.16, 0.09, crossW), 0.10 * crossW, 0.22 * crossW, new V3()));
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.16, 0, -0.03 * crossW, new V3()));
              }
              setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, mix(0.06, 0.36, crossW), mix(0.24, 0.44, crossW), 0.24), {
                preset: 'open_palm', elbowSpread: 0.82, hl: 0.022,
              });
              setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, mix(-0.06, -0.36, crossW), mix(0.24, 0.44, crossW), 0.24), {
                preset: 'open_palm', elbowSpread: 0.82, hl: 0.022,
              });
            } else if (state.phase === 'B2_floor_six_step') {
              if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: true };
              // Crouched 6-Step floor footwork (`pelvisHeight = 0.52m`, knee interior >= 58°!)
              const om = u * Math.PI * 2.0;
              const dropK = u < 0.18 ? quintic(u / 0.18) : 1;
              const hipPt = yawFloorWorld(state.baseRoot, state.baseYaw, 0.06 * Math.cos(om), 0, 0.04 * Math.sin(om));
              legIk.rootPos.set(hipPt.x, 0, hipPt.z);
              legIk.rootYaw = state.baseYaw + 0.20 * Math.sin(om);
              legIk.pelvisHeight = mix(state.standY - 0.05, 0.52, dropK);
              P.lean.set(0.25 * dropK, -0.15 * Math.sin(om), -0.16 * Math.cos(om));

              legIk.feet.L.solePos.copy(
                yawFloorWorld(state.baseRoot, state.baseYaw, 0.18 + 0.14 * Math.cos(om), Math.max(0, 0.07 * Math.sin(om * 2)), 0.14 * Math.sin(om)),
              );
              legIk.feet.R.solePos.copy(
                yawFloorWorld(state.baseRoot, state.baseYaw, -0.18 + 0.14 * Math.cos(om + Math.PI), Math.max(0, -0.07 * Math.sin(om * 2)), 0.14 * Math.sin(om + Math.PI)),
              );

              const tapL = 0.5 + 0.5 * Math.cos(om);
              setSafeHandTarget(world, rig, P, 'L', yawFloorWorld(state.baseRoot, state.baseYaw, 0.18, mix(0.24, 0.048, tapL * dropK), 0.08), {
                d1: yawDir(state.baseYaw, 0, 0, 1), d2: [0, -1, 0], preset: 'splay_wide', elbowSpread: 0.76, deskClearance: 0.0, hl: 0.025,
              });
              setSafeHandTarget(world, rig, P, 'R', yawFloorWorld(state.baseRoot, state.baseYaw, -0.18, mix(0.24, 0.048, (1 - tapL) * dropK), 0.08), {
                d1: yawDir(state.baseYaw, 0, 0, 1), d2: [0, -1, 0], preset: 'splay_wide', elbowSpread: 0.76, deskClearance: 0.0, hl: 0.025,
              });
            } else {
              // B3_pop_up_battle_point: pop up & point left index at camera before neutral settle
              const k = quintic(u);
              const pointW = u < 0.68 ? bell(u / 0.68, 0.75) : 0;
              legIk.rootPos.lerp(state.baseRoot, k);
              legIk.rootYaw = mix(legIk.rootYaw, state.baseYaw, k);
              legIk.pelvisHeight = mix(0.52, state.standY, Math.min(1, k * 1.4));
              P.lean.set(mix(0.22, 0.03, k), 0, 0);
              legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), k);
              legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), k);

              const pointPt = bodyLocalToWorld(world, rig, 0.10, 0.39, 0.37);
              const neutL = bodyLocalToWorld(world, rig, 0.195, -0.03, 0.04);
              setSafeHandTarget(world, rig, P, 'L', neutL.lerp(pointPt, pointW), {
                d1: yawDir(legIk.rootYaw, 0, 0.15, 0.98), d2: yawDir(legIk.rootYaw, -0.85, -0.45, 0), preset: pointW > 0.25 ? 'num_1' : 'relaxed', hl: 0.028,
              });
              setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.195, -0.03, 0.04), { preset: 'relaxed', hl: 0.040 });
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
  // M109: `ape_scratch_head_groove` ("猩猩挠头" — High-Excursion Deep Horse-Stance Monkey Groove!)
  //   - Wide Deep Horse-Stance Squat Bounce: feet planted wide (±0.22m = 44cm, toes turned out 0.24 rad)
  //     with alternating unweighted foot stomps, deep rhythmic knee bend (`standY - 0.12m - 0.055m * bounce`),
  //     big ±0.14m lateral pelvis pump & 1.8x counter-tilting ribcage, deadpan soul-stare!
  //   - Arms: one arm arches HIGH and WIDE over the crown in a rounded monkey O-arc (hovering 3.5-4.5cm
  //     above top of skull/hairpin: `minHeadDist >= 0.14m >= 0.118m`, `minHairpinDist >= 0.04m >= 0.028m`)
  //     performing vigorous 3.5Hz raking scratch strokes across the crown (`±5.5cm` arc + claw curl
  //     oscillation + head tilting into the scratching paw!), while the other curved claw actively
  //     scratches her lower side-ribs / under-armpit (`±5.2cm` vertical/fore-aft strokes), then cleanly
  //     swaps arms in Phase 2 (`B2`) so both sides scratch!
  // ===========================================================================
  registry.register({
    id: 'ape_scratch_head_groove',
    category: 'street_popular_dance',
    zh: 'M109 猩猩挠头搞怪律动（44cm宽马步深蹲弹跳大幅顶胯 + 高拱圆弧手过顶3.5Hz挠头顶另一爪挠肋下 + 换手对称狂挠）',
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
      state.baseYaw = 0.0; // Face front camera dead-on (+Z)
      state.standY = world.bodyProfile?.dimensions?.standingHipY ?? 0.890;
      state.prevRootHl = legIk.rootHl;
      legIk.rootHl = 0.024; // Crisp beat-accurate pelvis pump!
      state.variant = args?.variant || 'normal';
      state.grooved = false;
    },
    breakdowns: [
      {
        id: 'B1_ape_groove_left_crown',
        label: '中割1：44cm深马步大幅摆胯弹跳 + 左臂高拱圆弧过顶高频挠头、右爪狂挠右侧肋下',
        nominalDur: 1.38,
        minDur: 1.15,
        drive(ctx, u) {
          const { world, rig, legIk, P, perf, state } = ctx;
          const kIn = u < 0.16 ? quintic(u / 0.16) : 1.0;
          if (u > 0.50) state.grooved = true;
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');

          const ph = u * Math.PI * 4.0;
          const sway = Math.sin(ph);
          const beatBounce = Math.pow(Math.sin(ph), 2);
          // 3.5 Hz vigorous raking scratch frequency (~5 full cycles over 1.38s)!
          const scratchPh = u * Math.PI * 2 * 5.0;
          const rakeS = Math.sin(scratchPh);
          const rakeC = Math.cos(scratchPh);

          // Wide ±0.22m (44cm) horse-stance with toes turned out 0.24 rad, deep squat (-0.12 - 0.055*bounce), ±0.14m pelvis pump!
          legIk.rootPos.set(state.baseRoot.x + 0.140 * sway * kIn, 0, state.baseRoot.z + 0.035 * beatBounce * kIn);
          legIk.rootYaw = state.baseYaw - 0.12 * sway * kIn;
          legIk.pelvisHeight = mix(state.standY, state.standY - 0.120 - 0.055 * beatBounce, kIn);

          const stompL = Math.max(0, -sway) * 0.052 * kIn;
          const stompR = Math.max(0, sway) * 0.052 * kIn;
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.10, 0.22, kIn), stompL, 0.02 * stompL, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.10, -0.22, kIn), stompR, 0.02 * stompR, new V3()));
          legIk.feet.L.yaw = legIk.rootYaw + 0.24 * kIn;
          legIk.feet.R.yaw = legIk.rootYaw - 0.24 * kIn;

          // Boosted 1.8x counter-tilting ribcage + monkey forward crouch
          P.lean.set(0.12 * kIn + 0.045 * beatBounce, 0.12 * sway * kIn, -0.30 * sway * kIn);
          P.shL.x += 0.062 * kIn;
          P.shR.x += 0.045 * beatBounce * kIn;

          const headPos = rig.nb('head')?.getWorldPosition(new V3()) || new V3(legIk.rootPos.x, 1.28, legIk.rootPos.z);
          // Left arm arches HIGH and WIDE over top-front crown in rounded frontal-plane monkey O-arc!
          const crownL = headPos.clone().add(new V3(
            0.048 + 0.058 * rakeS,
            0.228 + 0.022 * Math.abs(rakeC),
            0.038 + 0.024 * rakeC,
          ));
          const standL = bodyLocalToWorld(world, rig, 0.23, -0.02, 0.05);
          setSafeHandTarget(world, rig, P, 'L', standL.lerp(crownL, kIn), {
            d1: [-0.78, -0.46 + 0.16 * rakeC, 0.22],
            d2: [-0.34, -0.88, -0.24],
            preset: 'cat_paw',
            elbowSpread: 1.15,
            elbowDown: 0.24,
            minChordRatio: 0.55,
            hl: 0.016,
          });
          bodyDirToWorld(world, 0.96, 0.22, 0.12, P.L.pole);
          const clawL = 0.28 * rakeS;
          P.L.fingers = [0.46, 0.88 + clawL, 0.94 + clawL, 0.96 + clawL, 0.90 + clawL];

          // Right curved claw actively scratches outer right side-ribs / flank with bowed lateral monkey elbow!
          const ribR = bodyLocalToWorld(
            world,
            rig,
            -0.246,
            0.105 + 0.056 * rakeC,
            0.042 + 0.036 * rakeS,
          );
          const standR = bodyLocalToWorld(world, rig, -0.23, -0.02, 0.05);
          setSafeHandTarget(world, rig, P, 'R', standR.lerp(ribR, kIn), {
            d1: [0.52, 0.58, 0.54],
            d2: [0.84, -0.38, -0.26],
            preset: 'cat_paw',
            elbowSpread: 1.08,
            elbowDown: -0.12,
            minChordRatio: 0.52,
            hl: 0.016,
          });
          bodyDirToWorld(world, -0.96, -0.10, 0.08, P.R.pole);
          const clawR = -0.28 * rakeC;
          P.R.fingers = [0.46, 0.88 + clawR, 0.94 + clawR, 0.96 + clawR, 0.90 + clawR];

          // Deadpan soul-stare locked on camera while head tilts rhythmically INTO the scratching left paw!
          const cam = perf?.env?.camPos?.() || new V3(legIk.rootPos.x, 1.12, legIk.rootPos.z + 2.18);
          P.gaze.copy(cam);
          P.fixate = 'lock';
          P.blink = false;
          P.headFollow = 0.88;
          P.head.z += (0.18 + 0.045 * rakeS) * kIn;
          P.head.x -= 0.03 * kIn;
          if (state.variant !== 'anomaly') {
            rig.mouthShapes = { ou: 0.36 * kIn, aa: 0 };
            rig.setMorph('Momo_EYELID_Aloof_L', 0.24 * kIn);
            rig.setMorph('Momo_EYELID_Aloof_R', 0.24 * kIn);
          }
        },
      },
      {
        id: 'B2_ape_groove_swap_right_crown',
        label: '中割2：换手对称狂挠！右臂高拱过顶3.5Hz挠头顶、左爪狂挠左侧肋下+深马步大幅顶胯',
        nominalDur: 1.36,
        minDur: 1.12,
        drive(ctx, u) {
          const { world, rig, legIk, P, perf, state } = ctx;
          const swapK = quintic(Math.min(1, u * 3.2));
          const ph = u * Math.PI * 4.0;
          const sway = -Math.sin(ph);
          const beatBounce = Math.pow(Math.sin(ph), 2);
          const scratchPh = u * Math.PI * 2 * 5.0;
          const rakeS = Math.sin(scratchPh);
          const rakeC = Math.cos(scratchPh);

          legIk.rootPos.set(state.baseRoot.x + 0.140 * sway, 0, state.baseRoot.z + 0.035 * beatBounce);
          legIk.rootYaw = state.baseYaw - 0.12 * sway;
          legIk.pelvisHeight = state.standY - 0.120 - 0.055 * beatBounce;

          const stompL = Math.max(0, -sway) * 0.052;
          const stompR = Math.max(0, sway) * 0.052;
          legIk.feet.L.solePos.copy(legIk.localToWorld(0.22, stompL, 0.02 * stompL, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.22, stompR, 0.02 * stompR, new V3()));
          legIk.feet.L.yaw = legIk.rootYaw + 0.24;
          legIk.feet.R.yaw = legIk.rootYaw - 0.24;

          P.lean.set(0.12 + 0.045 * beatBounce, 0.12 * sway, -0.30 * sway);
          P.shR.x += 0.062;
          P.shL.x += 0.045 * beatBounce;

          const headPos = rig.nb('head')?.getWorldPosition(new V3()) || new V3(legIk.rootPos.x, 1.28, legIk.rootPos.z);

          // Left curved claw drops in a wide outer arc to actively scratch left outer lower side-ribs / flank!
          const ribL = bodyLocalToWorld(
            world,
            rig,
            0.246,
            0.105 + 0.056 * rakeC,
            0.042 + 0.036 * rakeS,
          );
          const prevCrownL = headPos.clone().add(new V3(0.08, 0.228, 0.04));
          const curL = prevCrownL.lerp(ribL, swapK);
          curL.x += 0.10 * Math.sin(Math.PI * swapK);
          setSafeHandTarget(world, rig, P, 'L', curL, {
            d1: [-0.52, 0.58, 0.54],
            d2: [-0.84, -0.38, -0.26],
            preset: 'cat_paw',
            elbowSpread: 1.08,
            elbowDown: -0.12,
            minChordRatio: 0.52,
            hl: 0.016,
          });
          bodyDirToWorld(world, 0.96, -0.10, 0.08, P.L.pole);
          const clawL = -0.28 * rakeC;
          P.L.fingers = [0.46, 0.88 + clawL, 0.94 + clawL, 0.96 + clawL, 0.90 + clawL];

          // Right arm arches HIGH and WIDE over top-front crown in rounded frontal-plane monkey O-arc!
          const crownR = headPos.clone().add(new V3(
            -0.048 + 0.058 * rakeS,
            0.228 + 0.022 * Math.abs(rakeC),
            0.038 + 0.024 * rakeC,
          ));
          const prevRibR = bodyLocalToWorld(world, rig, -0.246, 0.105, 0.042);
          const curR = prevRibR.lerp(crownR, swapK);
          curR.x -= 0.11 * Math.sin(Math.PI * swapK);
          setSafeHandTarget(world, rig, P, 'R', curR, {
            d1: [0.78, -0.46 + 0.16 * rakeC, 0.22],
            d2: [0.34, -0.88, -0.24],
            preset: 'cat_paw',
            elbowSpread: 1.15,
            elbowDown: 0.24,
            minChordRatio: 0.55,
            hl: 0.016,
          });
          bodyDirToWorld(world, -0.96, 0.22, 0.12, P.R.pole);
          const clawR = 0.28 * rakeS;
          P.R.fingers = [0.46, 0.88 + clawR, 0.94 + clawR, 0.96 + clawR, 0.90 + clawR];

          // Head tilts INTO the scratching right paw while locking deadpan soul-stare on camera!
          const cam = perf?.env?.camPos?.() || new V3(legIk.rootPos.x, 1.12, legIk.rootPos.z + 2.18);
          P.gaze.copy(cam);
          P.fixate = 'lock';
          P.blink = false;
          P.headFollow = 0.88;
          P.head.z += -0.18 + 0.045 * rakeS;
          P.head.x -= 0.03;
          if (state.variant !== 'anomaly') {
            rig.mouthShapes = { ou: 0.36, aa: 0 };
            rig.setMorph('Momo_EYELID_Aloof_L', 0.24);
            rig.setMorph('Momo_EYELID_Aloof_R', 0.24);
          }
        },
      },
      {
        id: 'B3_ape_settle_stand',
        label: '中割3：收爪并步立正平顺归位',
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
          P.lean.set(mix(0.12, 0.03, k), 0, 0);
          P.L.fingers = null;
          P.R.fingers = null;
          setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(bodyLocalToWorld(world, rig, 0.195, -0.02, 0.06), k), { preset: 'relaxed', hl: 0.042 });
          setSafeHandTarget(world, rig, P, 'R', P.R.pos.clone().lerp(bodyLocalToWorld(world, rig, -0.195, -0.02, 0.06), k), { preset: 'relaxed', hl: 0.042 });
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
