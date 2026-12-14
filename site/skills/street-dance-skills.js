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
  legIk.pelvisHeight = standY;
  legIk.pelvisPitch = 0;
  legIk.pelvisRoll = 0;
  for (const [sd, lx] of [['L', 0.085], ['R', -0.085]]) {
    const pt = legIk.localToWorld(lx, 0, 0, new V3());
    legIk.feet[sd].pitch = 0;
    legIk.feet[sd].roll = 0;
    legIk.feet[sd].toePitch = 0;
    legIk.feet[sd].yaw = baseYaw;
    legIk.feet[sd].shinAligned = false;
    legIk.feet[sd].kneePole = null;
    legIk.lockFoot(sd, pt);
  }
  world.actor.torsoLean.set(0.03, 0, 0);
}

// =============================================================================
// Shared Grounded Kinematic Drivers for M71 Thomas Flare (`B1` -> `B2` -> `B3`)
// True Full-360° Gymnastic/B-Boy Thomas Flare Orbit:
//   - Front pass (`theta ≈ 0`): low V-sit pike (`hips y=0.38m`) as wide V-legs whip across the front
//   - Side pass (`theta ≈ ±π/2`): single-arm lateral planche (`hips y=0.52m`, `pelvisRoll = ±0.78 rad`)
//   - Back pass (`theta ≈ π`): true inverted/arched front-planche (`hips HIGH y=0.66m > shoulders y=0.41m`,
//     `pelvisPitch = +1.08 rad`, wide straddled legs sweeping high behind the back at `y = 0.86m`)!
// =============================================================================
function driveThomasFlareB1(ctx, u, baseRoot, baseYaw, standY) {
  const { world, rig, legIk, P } = ctx;
  if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: true };
  const plantK = quintic(Math.min(1, u * 1.45));
  const k = quintic(u);
  legIk.unlockFoot('L');
  legIk.unlockFoot('R');

  const hipPt = yawFloorWorld(baseRoot, baseYaw, 0.05 * k, 0, 0.04 * k);
  legIk.rootPos.set(hipPt.x, 0, hipPt.z);
  legIk.rootYaw = baseYaw + 0.22 * bell(u * 0.85);
  legIk.pelvisHeight = mix(standY, 0.575, plantK);
  legIk.pelvisPitch = 0.42 * plantK;
  legIk.pelvisRoll = -0.58 * plantK;
  P.lean.set(0.20 * plantK, -0.08 * k, -0.18 * plantK);

  const kickK = quintic(Math.min(1, u * 1.45));
  legIk.feet.L.solePos.copy(yawFloorWorld(baseRoot, baseYaw, mix(0.11, 0.52, kickK), 0.64 * kickK, mix(0.04, 0.56, kickK)));
  legIk.feet.R.solePos.copy(yawFloorWorld(baseRoot, baseYaw, mix(-0.11, -0.58, kickK), 0.74 * kickK, mix(0.06, 0.16, kickK)));
  legIk.feet.L.shinAligned = kickK > 0.48;
  legIk.feet.R.shinAligned = kickK > 0.48;
  legIk.feet.L.pitch = 0.26 * kickK;
  legIk.feet.R.pitch = 0.28 * kickK;

  const dropArc = Math.sin(plantK * Math.PI) * 0.065;
  const handLPt = yawFloorWorld(
    baseRoot,
    baseYaw,
    mix(0.24, 0.21, plantK) + dropArc,
    mix(standY + 0.02, 0.026, plantK),
    mix(0.05, 0.02, plantK),
  );
  setSafeHandTarget(world, rig, P, 'L', handLPt, {
    d1: yawDir(baseYaw, 0.86, -0.02, 0.50),
    d2: [0, -1, 0],
    preset: 'splay_wide',
    elbowSpread: 0.48,
    elbowDown: -0.46,
    minChordRatio: mix(0.55, 0.86, plantK),
    deskClearance: 0.0,
    hl: 0.014,
  });
  const prepR = yawFloorWorld(baseRoot, baseYaw, -mix(0.26, 0.32, plantK), mix(standY + 0.02, 0.36, plantK), mix(0.06, -0.10, plantK));
  setSafeHandTarget(world, rig, P, 'R', prepR, {
    d1: yawDir(baseYaw, -0.88, -0.08, 0.46),
    d2: [0, -1, 0],
    preset: 'splay_wide',
    elbowSpread: 0.52,
    elbowDown: -0.46,
    deskClearance: 0.0,
    hl: 0.018,
  });
}

function driveThomasFlareB2(ctx, u, baseRoot, baseYaw) {
  const { world, rig, legIk, P, state } = ctx;
  if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: true };
  // 2 full 360° gymnastic Thomas Flare revolutions (`theta: 0 -> 4π`) orbiting ALL THE WAY AROUND planted palms!
  const orbitU = u < 0.07 ? 0.5 * (u / 0.07) * u : u > 0.93 ? 1 - 0.5 * ((1 - u) / 0.07) * (1 - u) : u;
  const theta = orbitU * Math.PI * 4.0;
  legIk.unlockFoot('L');
  legIk.unlockFoot('R');

  const cT = Math.cos(theta); // +1 = legs front (V-pike), -1 = legs behind (high-hip front-planche!)
  const sT = Math.sin(theta); // +1 = weight on Right arm, -1 = weight on Left arm
  const backPhase = clamp((0.25 - cT) / 1.25, 0, 1); // 1 when legs sweep behind the back!

  // Pelvis counter-orbits opposite to the legs and elevates to y=0.66m on the back front-planche arc!
  const hLx = 0.095 * sT;
  const hLz = -0.10 * cT;
  const hipWorld = yawFloorWorld(baseRoot, baseYaw, hLx, 0, hLz);
  legIk.rootPos.set(hipWorld.x, 0, hipWorld.z);
  legIk.rootYaw = baseYaw - 0.16 * sT;
  legIk.pelvisHeight = mix(0.60, 0.72, backPhase);
  legIk.pelvisPitch = mix(0.28, 1.08, backPhase);
  legIk.pelvisRoll = -0.58 * sT;

  P.lean.set(
    mix(0.16, 0.28, backPhase),
    -0.10 * sT,
    -0.18 * sT,
  );

  // True 360° circular straddle-V leg orbit (`124°` straddle separation, sweeping front +Z -> side ±X -> back -Z ABOVE central pillar arms!)
  const straddle = 1.08;
  const radiusXZ = 0.66;
  for (const [sd, sgn] of [['L', 1], ['R', -1]]) {
    const phi = theta + sgn * straddle;
    const fLx = hLx - radiusXZ * Math.sin(phi);
    const fLz = hLz + radiusXZ * Math.cos(phi);
    const legBack01 = 0.5 * (1 - Math.cos(phi));
    const fy = mix(0.61, 0.96, legBack01);
    const fWorld = yawFloorWorld(baseRoot, baseYaw, fLx, fy, fLz);
    legIk.feet[sd].solePos.copy(fWorld);
    legIk.feet[sd].yaw = baseYaw + 0.25 * sgn;
    legIk.feet[sd].shinAligned = true;
    legIk.feet[sd].pitch = 0.28;
    legIk.feet[sd].kneePole = new V3(...yawDir(baseYaw, 0.35 * sgn, 0.75, 0.52));
    state.maxFlareFootY = Math.max(state.maxFlareFootY || 0, fy);
  }
  state.flareRevs = Math.max(state.flareRevs || 0, theta / (Math.PI * 2));

  // Central pommel-axis floor support (`lx = ±0.185m, wy = 0.025..0.13m` rhythmic alternating push):
  // Arms stay inside & below the high orbiting thigh cone (`pelvisHeight >= 0.55m, fy >= 0.52m`) -> 100% zero thigh collision!
  const wPlantL = clamp(0.50 + 0.95 * sT, 0, 1);
  const wPlantR = clamp(0.50 - 0.95 * sT, 0, 1);
  const pL = yawFloorWorld(baseRoot, baseYaw, mix(0.24, 0.205, wPlantL), mix(0.10, 0.025, wPlantL), 0.02);
  const pR = yawFloorWorld(baseRoot, baseYaw, -mix(0.24, 0.205, wPlantR), mix(0.10, 0.025, wPlantR), 0.02);

  setSafeHandTarget(world, rig, P, 'L', pL, {
    d1: yawDir(baseYaw, 0.82, mix(-0.16, -0.01, wPlantL), 0.56),
    d2: [0, -1, 0],
    preset: 'splay_wide',
    elbowSpread: 0.46,
    elbowDown: -0.45,
    minChordRatio: mix(0.68, 0.88, wPlantL),
    deskClearance: 0.0,
    hl: 0.010,
  });
  setSafeHandTarget(world, rig, P, 'R', pR, {
    d1: yawDir(baseYaw, -0.82, mix(-0.16, -0.01, wPlantR), 0.56),
    d2: [0, -1, 0],
    preset: 'splay_wide',
    elbowSpread: 0.46,
    elbowDown: -0.45,
    minChordRatio: mix(0.68, 0.88, wPlantR),
    deskClearance: 0.0,
    hl: 0.010,
  });
  enforceTwoHandSeparation(P, 0.22);
}

function driveThomasFlareB3(ctx, u, baseRoot, baseYaw, standY) {
  const { world, rig, legIk, P } = ctx;
  const standK = quintic(Math.min(1, u * 2.35));
  const poseW = u > 0.24 ? (u < 0.82 ? quintic((u - 0.24) / 0.22) : 1 - quintic((u - 0.82) / 0.18)) : 0;
  legIk.unlockFoot('L');
  legIk.unlockFoot('R');

  if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: u < 0.28 };
  legIk.rootPos.lerpVectors(new V3(baseRoot.x, 0, baseRoot.z), baseRoot, standK);
  legIk.rootYaw = mix(legIk.rootYaw, baseYaw, standK);
  legIk.pelvisHeight = mix(0.44, standY - 0.02 * poseW, standK);
  legIk.pelvisPitch = mix(0.38, 0, standK);
  legIk.pelvisRoll = mix(-0.48, 0, standK);
  P.lean.set(mix(0.20, -0.04 * poseW, standK), 0, 0);

  const k = quintic(u);
  legIk.feet.L.shinAligned = false;
  legIk.feet.R.shinAligned = false;
  legIk.feet.L.kneePole = null;
  legIk.feet.R.kneePole = null;
  const stagZ = Math.sin(Math.PI * (1 - k)) * 0.16;
  legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.28, 0.165, k), 0.06 * (1 - k), stagZ, new V3()));
  legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.28, -0.165, k), 0.02 * (1 - k), -stagZ, new V3()));
  legIk.feet.L.pitch = 0;
  legIk.feet.R.pitch = 0;

  const riseBack = u < 0.42 ? Math.cos((u / 0.42) * Math.PI * 0.5) : 0;
  const neutralL = bodyLocalToWorld(world, rig, 0.30 + 0.18 * riseBack, 0.14 + 0.36 * riseBack, mix(0.10, 0.08, riseBack));
  const neutralR = bodyLocalToWorld(world, rig, -(0.30 + 0.18 * riseBack), 0.14 + 0.36 * riseBack, mix(0.10, 0.08, riseBack));
  const freezeL = bodyLocalToWorld(world, rig, 0.23, 0.13, 0.16);
  const freezeR = bodyLocalToWorld(world, rig, -0.32, 0.38, 0.28);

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

export function registerStreetDanceSkills(registry) {
  // ===========================================================================
  // M71-CORE: `bboy_thomas_flare_core`
  // ===========================================================================
  registry.register({
    id: 'bboy_thomas_flare_core',
    category: 'street_dance',
    zh: 'M71 托马斯大回旋肢体中割通道（360°全圆周前后分腿交替撑地回旋）',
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
              driveThomasFlareB2(ctx, u, state.baseYaw ? state.baseRoot : state.baseRoot, state.baseYaw);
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
    zh: 'M71 街舞托马斯大回旋（摇滚步下潜撑地 → 双手交替实撑地面360°全圆周宽V分腿大回旋两周 → 推地收腿定格站起）',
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
  // M72-CORE: `bboy_windmill_freeze_core`
  //   - B1 (`B1_windmill_helical_sweep`): Supine Upper-Back Floor-Rolling 360° Helicopter Windmill
  //     (`pelvisHeight = 0.34m`, `pelvisPitch = -1.34 rad` so shoulders roll directly on the floor at `wy ≈ 0.15m`,
  //      wide straight 1.20m V-straddle legs with shin-aligned pointed sneakers spinning overhead!)
  //   - B2 (`B2_nike_freeze_lock`): TRUE ~156° Inverted One-Handed Handstand B-Boy Nike Checkmark Freeze (`✓`)!
  //     (`pelvisHeight = 0.77m` HIGH over head `wy ≈ 0.29m`, `pelvisRoll = +2.48 rad` + `P.lean.z = +0.22`,
  //      Right Palm planted flat at `(lx = +0.02m, wy = 0.024m)` directly vertically under Right Shoulder & CoM,
  //      Left Hand grabbing outer hip/waist, Left Knee hooked 90° outward + Right Leg shooting 1.34m razor-straight skyward!)
  // ===========================================================================
  registry.register({
    id: 'bboy_windmill_freeze_core',
    category: 'street_dance',
    zh: 'M72 街舞背肩风车接真单手倒立撑地 Nike Freeze 定格肢体中割通道',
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
          label: `风车倒立定格中割：${state.phase}`,
          nominalDur: state.dur,
          minDur: state.dur,
          drive(ctx, u) {
            const { world, rig, legIk, P } = ctx;
            state.done = true;
            legIk.unlockFoot('L');
            legIk.unlockFoot('R');

            if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: true };
            const nearestBaseYaw = state.baseYaw + Math.round((legIk.rootYaw - state.baseYaw) / (Math.PI * 2)) * (Math.PI * 2);

            if (state.phase === 'B1_windmill_helical_sweep') {
              const dropK = u < 0.24 ? quintic(u / 0.24) : 1;
              const om = quintic(u) * Math.PI * 2.0;
              const launchK = u > 0.80 ? quintic((u - 0.80) / 0.20) : 0;
              const hipPt = yawFloorWorld(state.baseRoot, state.baseYaw, -0.14 * dropK + 0.05 * Math.sin(om), 0, mix(0.26 * dropK, 0.16, launchK));
              legIk.rootPos.set(hipPt.x, 0, hipPt.z);
              legIk.rootYaw = state.baseYaw + om;
              const curYaw = legIk.effectiveYaw ?? legIk.rootYaw;

              // Supine upper-back Windmill (`hips y=0.345m`, `pelvisPitch=-1.34` puts shoulders on floor at y≈0.15m),
              // coiling at u>0.80 (`launchK`) up toward the right-hand inverted handstand!
              legIk.pelvisHeight = mix(mix(state.standY, 0.345, dropK), 0.56, launchK);
              legIk.pelvisPitch = mix((-1.32 - 0.12 * Math.cos(om)) * dropK, -0.18, launchK);
              legIk.pelvisRoll = mix(0.38 * Math.sin(om) * dropK, 1.48, launchK);
              P.lean.set(mix(-0.18 * dropK, 0.04, launchK), 0.10 * Math.cos(om), mix(0.16 * Math.sin(om), 0.18, launchK));

              legIk.feet.L.solePos.copy(
                yawFloorWorld(hipPt, curYaw, mix(0.20, 0.58 * (1 - 0.55 * launchK), dropK), mix(0, 0.74 + 0.12 * Math.sin(om), dropK), mix(0.14 + 0.10 * Math.cos(om), 0.16, launchK)),
              );
              legIk.feet.R.solePos.copy(
                yawFloorWorld(hipPt, curYaw, mix(-0.20, mix(-0.58, 0.36, launchK), dropK), mix(0, mix(0.74 - 0.12 * Math.sin(om), 1.05, launchK), dropK), mix(-0.10 - 0.10 * Math.cos(om), -0.08, launchK)),
              );
              legIk.feet.L.shinAligned = dropK > 0.35;
              legIk.feet.R.shinAligned = dropK > 0.35;
              legIk.feet.L.pitch = 0.28 * dropK;
              legIk.feet.R.pitch = 0.28 * dropK;
              legIk.feet.L.kneePole = new V3(...yawDir(curYaw, 0.32, 0.65, 0.68));
              legIk.feet.R.kneePole = new V3(...yawDir(curYaw, -0.32, 0.65, 0.68));

              // Wide floor-gliding Windmill palms behind shoulder line (`lz = -0.28m`) -> planting Right hand under CoM at u > 0.80!
              setSafeHandTarget(world, rig, P, 'L', yawFloorWorld(hipPt, curYaw, mix(0.34, -0.46, launchK), mix(mix(0.55, 0.05, dropK), 0.48, launchK), mix(-0.28, -0.12, launchK)), {
                d1: yawDir(curYaw, 0.88, -0.05, -0.45), d2: [0, -1, 0], preset: 'splay_wide', elbowSpread: 0.56, elbowDown: -0.44, deskClearance: 0.0, hl: 0.014,
              });
              setSafeHandTarget(world, rig, P, 'R', yawFloorWorld(hipPt, curYaw, mix(-0.34, 0.02, launchK), mix(0.55, 0.025, dropK), mix(-0.26, 0.10, launchK)), {
                d1: yawDir(curYaw, -0.88, -0.02, 0.45), d2: [0, -1, 0], preset: 'splay_wide', elbowSpread: 0.52, elbowDown: -0.44, deskClearance: 0.0, hl: 0.012,
              });
            } else if (state.phase === 'B2_nike_freeze_lock') {
              // TRUE ~156° Inverted One-Handed Handstand B-Boy Nike Checkmark Freeze (`✓`)!
              const lockK = quintic(Math.min(1, u * 2.35));
              const breatheHold = 0.008 * Math.sin(u * Math.PI * 2.0);
              const hipPt = yawFloorWorld(state.baseRoot, nearestBaseYaw, -0.11, 0, 0.16);
              legIk.rootPos.set(hipPt.x, 0, hipPt.z);
              legIk.rootYaw = nearestBaseYaw;
              const curYaw = legIk.effectiveYaw ?? legIk.rootYaw;

              // Invert torso ~156° (`hips` HIGH at y=0.77m directly above floor-planted Right Palm `lx=+0.01m, wy=0.024m`;
              // Right Shoulder at `lx≈+0.01m, wy≈0.40m`; Head clear at `lx≈-0.16m, wy≈0.29m` looking fiercely forward +Z!)
              legIk.pelvisHeight = mix(0.56, 0.77 + breatheHold, lockK);
              legIk.pelvisPitch = mix(-0.18, -0.04, lockK);
              legIk.pelvisRoll = mix(1.48, 2.48, lockK);
              P.lean.set(0.04 * lockK, -0.06 * lockK, 0.22 * lockK);

              // Right Leg = Long 174° Razor-Straight Skyward Nike Swoosh Tail (`╱`, reaching y = 1.34m!)
              legIk.feet.R.solePos.copy(yawFloorWorld(hipPt, curYaw, mix(0.32, 0.56, lockK), mix(0.98, 1.34 + breatheHold, lockK), -0.06));
              legIk.feet.R.shinAligned = true;
              legIk.feet.R.pitch = 0.32;
              legIk.feet.R.kneePole = new V3(...yawDir(curYaw, 0.48, -0.25, 0.84));

              // Left Leg = Crisp Hooked Nike Swoosh Check (`╲_`, knee angled outward to `lx ≈ -0.35m, y ≈ 1.00m`, foot hooked above hip at `lx = -0.08m, y = 1.18m, lz = +0.16m`!)
              legIk.feet.L.solePos.copy(yawFloorWorld(hipPt, curYaw, mix(-0.18, -0.08, lockK), mix(0.94, 1.18 + breatheHold, lockK), 0.16));
              legIk.feet.L.shinAligned = true;
              legIk.feet.L.pitch = 0.26;
              legIk.feet.L.kneePole = new V3(...yawDir(curYaw, -0.92, 0.16, 0.34));

              // Right Supporting Arm = Vertical Locked Load-Bearing Pillar (`lx = +0.015m, wy = 0.024m`) directly under Right Shoulder & CoM!
              setSafeHandTarget(world, rig, P, 'R', yawFloorWorld(hipPt, curYaw, 0.015, 0.024, 0.04), {
                d1: yawDir(curYaw, -0.42, -0.01, 0.91),
                d2: [0, -1, 0],
                preset: 'splay_wide',
                elbowSpread: 0.32,
                elbowDown: -0.45,
                minChordRatio: 0.88,
                maxChordRatio: 0.975,
                deskClearance: 0.0,
                hl: 0.008,
              });
              bodyDirToWorld(world, -0.35, -0.25, -0.90, P.R.pole);

              // Left Free Arm = Crisp B-Boy Lateral Counter-Balance Wing (`(-0.48m, wy = 0.50m, lz = -0.10m)`, 25cm below hooked Left Thigh!)
              setSafeHandTarget(world, rig, P, 'L', yawFloorWorld(hipPt, curYaw, -0.48, mix(0.48, 0.52, lockK), -0.10), {
                d1: yawDir(curYaw, -0.88, 0.22, 0.42),
                d2: yawDir(curYaw, 0.20, -0.88, 0.42),
                preset: 'fist',
                elbowSpread: 0.72,
                elbowDown: -0.25,
                deskClearance: 0.0,
                hl: 0.014,
              });
              P.L.pole.set(...yawDir(curYaw, -0.65, -0.55, -0.52));
            } else {
              // B3_spring_stand: crisp one-hand cartwheel push-off rebound directly to upright standing!
              const k = quintic(u);
              const standK = quintic(Math.min(1, u * 1.62));
              const cartArc = Math.sin(Math.PI * Math.min(1, u * 1.45));
              if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: u < 0.42 };
              legIk.rootPos.lerpVectors(yawFloorWorld(state.baseRoot, nearestBaseYaw, -0.11, 0, 0.16), state.baseRoot, standK);
              legIk.rootYaw = mix(legIk.rootYaw, nearestBaseYaw, standK);
              legIk.pelvisHeight = mix(0.77, state.standY, standK);
              legIk.pelvisPitch = mix(-0.04, 0, standK);
              legIk.pelvisRoll = mix(2.48, 0, standK);
              P.lean.set(mix(0.04, 0.03, standK), 0, mix(0.22, 0, standK));

              legIk.feet.L.shinAligned = u < 0.32;
              legIk.feet.R.shinAligned = u < 0.32;
              legIk.feet.L.kneePole = null;
              legIk.feet.R.kneePole = null;
              const curYawB3 = legIk.effectiveYaw ?? legIk.rootYaw;
              legIk.feet.L.solePos.copy(yawFloorWorld(
                state.baseRoot, curYawB3,
                mix(-0.05, 0.125, standK) + 0.26 * cartArc,
                mix(1.18, 0.0, quintic(Math.min(1, u * 1.72))),
                mix(0.16, 0.0, standK) + 0.18 * cartArc,
              ));
              legIk.feet.R.solePos.copy(yawFloorWorld(
                state.baseRoot, curYawB3,
                mix(0.56, -0.125, standK) - 0.12 * cartArc,
                mix(1.34, 0.0, quintic(Math.min(1, u * 1.55))),
                mix(-0.06, 0.0, standK) - 0.18 * cartArc,
              ));
              legIk.feet.L.yaw = curYawB3;
              legIk.feet.R.yaw = curYawB3;
              legIk.feet.L.pitch = 0;
              legIk.feet.R.pitch = 0;

              // Right hand stays planted pushing off floor for u < 0.28, then arcs wide out to neutral!
              const pushK = u < 0.22 ? 0 : quintic(Math.min(1, (u - 0.22) / 0.72));
              const floorR = yawFloorWorld(state.baseRoot, curYawB3, 0.04, 0.03, 0.18);
              const wideL = bodyLocalToWorld(world, rig, 0.245 + 0.30 * cartArc, 0.12 + 0.42 * cartArc, 0.08 + 0.26 * cartArc);
              const wideR = bodyLocalToWorld(world, rig, -(0.245 + 0.30 * cartArc), 0.12 + 0.42 * cartArc, 0.08 + 0.26 * cartArc);
              setSafeHandTarget(world, rig, P, 'L', wideL, {
                d1: [0.22 * cartArc, -0.92, 0.30],
                d2: [-0.95, -0.08, 0.28],
                preset: 'relaxed',
                elbowSpread: 0.62,
                elbowDown: -0.68,
                hl: 0.022,
              });
              setSafeHandTarget(world, rig, P, 'R', floorR.lerp(wideR, pushK), {
                d1: [-0.22 * cartArc, -0.92, 0.30],
                d2: [0.95, -0.08, 0.28],
                preset: pushK < 0.4 ? 'splay_wide' : 'relaxed',
                elbowSpread: 0.62,
                elbowDown: -0.68,
                deskClearance: 0.0,
                hl: 0.020,
              });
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
  // M73-CORE: `bboy_toprock_6step_core` (街舞摇滚步 Toprock + 紧凑圆周地板六步 6-Step + 站立 Battle 定格)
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
              legIk.pelvisPitch = 0;
              legIk.pelvisRoll = 0;
              legIk.feet.L.shinAligned = false;
              legIk.feet.R.shinAligned = false;
              const cyc = u < 0.5 ? u * 2 : (u - 0.5) * 2;
              const sideSgn = u < 0.5 ? 1 : -1;
              const crossW = bell(cyc, 0.78);
              const hipPt = yawFloorWorld(state.baseRoot, state.baseYaw, -0.115 * sideSgn * crossW, 0, 0.065 * crossW);
              legIk.rootPos.set(hipPt.x, 0, hipPt.z);
              legIk.rootYaw = state.baseYaw - 0.26 * sideSgn * crossW;
              legIk.pelvisHeight = state.standY - 0.095 * crossW;
              P.lean.set(-0.10 * crossW, 0.16 * sideSgn * crossW, 0);

              if (sideSgn > 0) {
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.165, 0.010, crossW), 0.095 * crossW, 0.28 * crossW, new V3()));
                legIk.feet.L.pitch = -0.18 * crossW;
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.165, 0, -0.05 * crossW, new V3()));
                legIk.feet.R.pitch = 0;
              } else {
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.165, -0.010, crossW), 0.095 * crossW, 0.28 * crossW, new V3()));
                legIk.feet.R.pitch = -0.18 * crossW;
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.165, 0, -0.05 * crossW, new V3()));
                legIk.feet.L.pitch = 0;
              }

              const stagY = 0.032;
              for (const [sd, sgn] of [['L', 1], ['R', -1]]) {
                setSafeHandTarget(world, rig, P, sd, bodyLocalToWorld(world, rig, mix(0.06, 0.42, crossW) * sgn, mix(0.26 + stagY * sgn, 0.415, crossW), mix(0.28 + 0.025 * sgn, 0.175, crossW)), {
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
              // Smooth athletic squat-down (`u < 0.24`) so hair drapes naturally instead of shooting straight up,
              // then crisp 6-Step circular footwork with compact athletic knees & alternating weight shift!
              const dropK = u < 0.24 ? quintic(u / 0.24) : 1;
              const stepU = clamp((u - 0.16) / 0.84, 0, 0.9999);
              const seg = stepU * 6.0;
              const idx = Math.floor(seg);
              const su = quintic(seg - idx);

              const posesL = [
                [0.28, 0.0, -0.06],
                [0.32, 0.0, -0.14],
                [0.38, 0.08, -0.36],
                [0.40, 0.0, -0.36],
                [0.30, 0.09, 0.36],
                [0.40, 0.0, 0.22],
                [0.28, 0.0, -0.04],
              ];
              const posesR = [
                [-0.28, 0.0, -0.06],
                [-0.30, 0.09, 0.36],
                [-0.31, 0.0, 0.28],
                [-0.40, 0.08, -0.36],
                [-0.38, 0.0, -0.32],
                [-0.40, 0.08, 0.22],
                [-0.28, 0.0, -0.04],
              ];
              const pL0 = posesL[idx], pL1 = posesL[idx + 1];
              const pR0 = posesR[idx], pR1 = posesR[idx + 1];
              const arcLiftL = Math.hypot(pL1[0] - pL0[0], pL1[2] - pL0[2]) > 0.10 ? Math.sin(Math.PI * (seg - idx)) * 0.085 : 0;
              const arcLiftR = Math.hypot(pR1[0] - pR0[0], pR1[2] - pR0[2]) > 0.10 ? Math.sin(Math.PI * (seg - idx)) * 0.085 : 0;

              const om = stepU * Math.PI * 2.0;
              const hipPt = yawFloorWorld(state.baseRoot, state.baseYaw, 0.055 * Math.sin(om), 0, -0.04 + 0.06 * Math.cos(om));
              legIk.rootPos.set(hipPt.x, 0, hipPt.z);
              legIk.rootYaw = state.baseYaw - 0.20 * Math.sin(om);
              legIk.pelvisHeight = mix(state.standY - 0.06, 0.245, dropK);
              legIk.pelvisPitch = 0.66 * dropK;
              legIk.pelvisRoll = -0.24 * Math.sin(om) * dropK;
              P.lean.set(0.30 * dropK, 0.14 * Math.sin(om), -0.15 * Math.sin(om));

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
              legIk.feet.L.yaw = state.baseYaw + 0.50 * dropK;
              legIk.feet.R.yaw = state.baseYaw - 0.50 * dropK;
              legIk.feet.L.kneePole = null;
              legIk.feet.R.kneePole = null;

              // Central floor-planted B-boy palms (`lx = ±0.235m, wy = 0.024m, lz = +0.195m`) INSIDE the wide outer 6-Step leg circle (`lx = ±0.30..0.40m`)!
              setSafeHandTarget(world, rig, P, 'L', yawFloorWorld(state.baseRoot, state.baseYaw, 0.235, mix(0.24, 0.024, dropK), 0.195), {
                d1: yawDir(state.baseYaw, 0.72, -0.01, 0.68), d2: [0, -1, 0], preset: 'splay_wide', elbowSpread: 0.48, elbowDown: -0.46, deskClearance: 0.0, hl: 0.012,
              });
              setSafeHandTarget(world, rig, P, 'R', yawFloorWorld(state.baseRoot, state.baseYaw, -0.235, mix(0.24, 0.024, dropK), 0.195), {
                d1: yawDir(state.baseYaw, -0.72, -0.01, 0.68), d2: [0, -1, 0], preset: 'splay_wide', elbowSpread: 0.48, elbowDown: -0.46, deskClearance: 0.0, hl: 0.012,
              });
            } else {
              const standK = quintic(Math.min(1, u * 1.65));
              const k = quintic(u);
              const pointW = u < 0.76 ? bell(u / 0.76, 0.65) : 0;
              const riseFlare = u < 0.42 ? Math.sin((u / 0.42) * Math.PI) * 0.11 : 0;
              if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowFloorWrist: u < 0.35 };

              legIk.rootPos.lerp(state.baseRoot, standK);
              legIk.rootYaw = mix(legIk.rootYaw, state.baseYaw, standK);
              legIk.pelvisHeight = mix(0.325, state.standY, standK) - 0.03 * pointW;
              legIk.pelvisPitch = mix(0.52, 0, standK);
              legIk.pelvisRoll = 0;
              legIk.feet.L.kneePole = null;
              legIk.feet.R.kneePole = null;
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
