// Coupled 3D Floorwork & Street-Dance Breaking Power Moves (`site/skills/street-dance-skills.js`):
//   - M71 `bboy_thomas_flare_core` & `bboy_thomas_flare` (托马斯大回旋：真·倾盆骨低重心双手交替实撑地板 + 宽V字直腿圆周大回旋！)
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
// Enter from the walk mark. Keep the palms on the same two spots while
// the pelvis rocks over them; the free leg leaves only after the plant.
function flare(ctx, root, yaw, stand, theta, plant, airborne, finish = 0) {
  const { world, rig, P, legIk: legs, state } = ctx;
  if (world.joints) world.joints.globalOverride = {
    ...world.joints.globalOverride, allowFloorWrist: plant > .35,
  };
  const side = Math.sin(theta);
  const back = (1 - Math.cos(theta)) / 2;
  const load = .092 * side * airborne + .052 * Math.sin(plant * Math.PI);
  legs.rootPos.copy(yawFloorWorld(root, yaw, load, 0, -.072 * plant));
  legs.rootYaw = yaw - .12 * side;
  legs.pelvisHeight = mix(stand, .212 + .121 * back, plant);
  legs.pelvisPitch = (1.02 + .34 * back) * plant;
  legs.pelvisRoll = -.15 * side;
  P.lean.set(.17 * plant, -.11 * side, -.08 * side);
  for (const [sd, sign] of [['L', 1], ['R', -1]]) {
    legs.unlockFoot(sd);
    const foot = legs.feet[sd];
    const phase = theta + sign * 1.14;
    const high = .21 + .33 * (1 - Math.cos(phase)) / 2;
    const sweep = Math.sin(phase);
    const lift = airborne;
    foot.solePos.copy(yawFloorWorld(root, yaw,
      mix(sign * (.085 + .115 * plant), .69 * sweep, lift),
      high * lift, mix(-.13 * plant, .36 * Math.cos(phase), lift)));
    foot.pitch = .24 * lift;
    foot.yaw = yaw + .24 * sign * plant;
    foot.shinAligned = lift > .5;
    foot.kneePole = lift > .1 ? new V3(...yawDir(yaw, sign * .35, .85, .52)) : null;
    state.maxFlareFootY = Math.max(state.maxFlareFootY, foot.solePos.y);

    const peel = .115 * Math.max(0, -side * sign) ** 2;
    const pad = yawFloorWorld(root, yaw, sign * .19, .012 + peel, .20);
    const neutral = bodyLocalToWorld(world,rig,sign * .205, -.03, .055);
    neutral.lerp(bodyLocalToWorld(world,rig,-sign * .08, .28 + sign * .056, .26),finish);
    const press = quintic(clamp(plant * 1.14,0,1));
    const hand = neutral.lerp(pad,press);
    setSafeHandTarget(world,rig,P,sd,hand,{
      d1: [sign * .55,press-1,.83], d2:[0,-1,0], eff:'palm',
      elbowSpread:.58, preset:press > .2 ? 'splay_wide' : 'relaxed',hl:.012,
    });
    if (press === 1) {
      P[sd].pos.copy(pad);
      P[sd].grip='desk_brace';
    }
  }
}

function driveThomasFlareB1(ctx,u,root,yaw,stand) {
  const plant = quintic(clamp(u/.70,0,1));
  flare(ctx,root,yaw,stand,0,plant,quintic(clamp((u-.71)/.29,0,1)));
}

function driveThomasFlareB2(ctx,u,root,yaw) {
  const turns = 2*(u - Math.sin(2*Math.PI*u)*.065);
  ctx.state.flareRevs = turns;
  flare(ctx,root,yaw,ctx.state.standY,turns*2*Math.PI,1,1);
}

function driveThomasFlareB3(ctx,u,root,yaw,stand) {
  const release = quintic(clamp((u-.21)/.63,0,1));
  const landing = quintic(clamp(u/.21,0,1));
  flare(ctx,root,yaw,stand,4*Math.PI,1-release,1-landing,
    bell(clamp((u-.66)/.34,0,1)));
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
      { id: 'B1_windup_drop', nominalDur: 1.14, minDur: 1.14, drive(ctx, u) { driveThomasFlareB1(ctx, u, ctx.state.baseRoot, ctx.state.baseYaw, ctx.state.standY); } },
      { id: 'B2_double_flare_orbit', nominalDur: 2.22, minDur: 2.22, drive(ctx, u) { driveThomasFlareB2(ctx, u, ctx.state.baseRoot, ctx.state.baseYaw); } },
      {
        id: 'B3_pike_stand_recover',
        nominalDur: 1.68,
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
        nominalDur: 1.02,
        minDur: 0.90,
        onEnter({state,legIk,P}) {
          state.settle = { root:legIk.rootPos.clone(),height:legIk.pelvisHeight,
            L:P.L.pos.clone(), R:P.R.pos.clone() };
        },
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.rootHl = mix(0.024, state.prevRootHl || 0.06, k);
          legIk.rootPos.lerpVectors(state.settle.root,state.baseRoot,k);
          legIk.rootPos.x -= .068 * bell(u);
          legIk.rootYaw = mix(legIk.rootYaw, state.baseYaw, k);
          legIk.pelvisHeight = mix(state.settle.height, state.standY, k);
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
            const curPt = state.settle[sd].clone().lerp(restPt, k);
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
