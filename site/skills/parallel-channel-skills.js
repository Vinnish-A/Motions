// 5-Channel Pairwise-Disjoint Parallel Breakdown Primitives (`site/skills/parallel-channel-skills.js`)
// Designed for Small-Model (SLM) Action Segmentation & True 60 Hz Multi-Channel Parallel Execution!
//
// Disjoint Resource Partition (Zero Conflict Guarantee under `schema.js` `checkConcurrentResources`):
//   1. `chan_lower_body` : ['root', 'support', 'pelvis', 'leg.L', 'leg.R', 'foot.L', 'foot.R']
//   2. `chan_torso_core` : ['torso']
//   3. `chan_arm_left`   : ['arm.L', 'hand.L']
//   4. `chan_arm_right`  : ['arm.R', 'hand.R']
//   5. `chan_head_gaze`  : ['head', 'gaze']
//
// Every arm primitive routes through `setSafeHandTarget` (Law-of-Cosines chord guard + skull/chest/desk
// repulsion), guaranteeing zero clipping and zero `< 38°` weird acute angles for ANY combination of parallel channels!
import * as THREE from 'three';
import {
  anticipationDriveSettle,
  applyPerformanceMood,
  beatSnapWave,
  bell,
  bodyLocalToWorld,
  clamp,
  clearPerformanceMood,
  mix,
  quintic,
  setSafeHandTarget,
} from './gesture-rhythm-lib.js';

const V3 = THREE.Vector3;

function clearChannelFaceMorphs(rig, P) {
  if (rig) {
    rig.mouthShapes = null;
    rig.eyeOv = null;
    for (const m of [
      'Fcl_MTH_Joy',
      'Fcl_MTH_Fun',
      'Fcl_MTH_A',
      'Fcl_MTH_U',
      'Fcl_EYE_Joy',
      'Fcl_EYE_Fun',
      'Fcl_EYE_Close_R',
      'Fcl_BRW_Fun',
      'Fcl_BRW_Angry',
    ]) {
      rig.setMorph(m, 0);
    }
  }
  if (P) P.lid = 0.06;
  clearPerformanceMood(rig, P);
}

function setRootPelvisOnly(legIk, baseRoot, baseYaw, standY, {
  swayX = 0,
  surgeZ = 0,
  bobY = 0,
  yawOffset = 0,
} = {}) {
  const c = Math.cos(baseYaw);
  const s = Math.sin(baseYaw);
  legIk.rootPos.set(
    baseRoot.x + swayX * c + surgeZ * s,
    0,
    baseRoot.z - swayX * s + surgeZ * c,
  );
  legIk.rootYaw = baseYaw + yawOffset;
  legIk.pelvisHeight = clamp(standY + Math.min(0.010, bobY), standY - 0.30, standY + 0.010);
}

function snapStandingFeetNeutral(legIk, baseRoot, baseYaw, standY) {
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
}

export const PARALLEL_CHANNEL_VOCAB = {
  lower_body: [
    'neutral_stand',
    'bounce_groove',
    'cross_toprock',
    'wide_funk_step',
    'hip_sway_8',
    'deep_dab_lunge',
    'demi_pointe_bourree',
    'pirouette_360',
    'tango_corte_lunge',
    'tribhanga_dunhuang_stand',
    'butterfly_cross_tap',
    'zombie_stiff_lurch',
    'seated_keep',
  ],
  torso_core: [
    'neutral_torso',
    'upright_groove',
    'funk_lock_freeze',
    'body_wave_s',
    'waack_twist',
    'dab_lean',
    'swan_poise',
    'tango_arch',
    'level_shoulders_iso',
    'dunhuang_s_curve',
    'zombie_hunch',
  ],
  arm: [
    'relaxed',
    'akimbo',
    'twirl_roll',
    'lock_elbow_up',
    'point_camera',
    'waack_whip_circle',
    'vogue_frame_top',
    'vogue_frame_chin',
    'dab_brow_guard',
    'dab_sky_shoot',
    'body_wave_trace',
    'swan_crown_high',
    'swan_wing_flutter',
    'tango_rose_arch',
    'tango_waist_wrap',
    'xinjiang_wrist_tray',
    'dunhuang_pipa_back',
    'dunhuang_pipa_pluck',
    'laser_rain_pendulum',
    'butterfly_fan_flutter',
    'zombie_thriller_claw',
    'flower_spin',
    'peace_v',
  ],
  head_gaze: [
    'neutral_head',
    'spot_camera',
    'neck_slide_iso',
    'tango_head_snap',
    'dab_tuck_look',
    'fierce_vogue_chin',
    'swan_grace_tilt',
    'zombie_head_jerk',
    'joy_groove_nod',
    'flare_whip_spot',
  ],
};

function registerSingleArmChannel(registry, side) {
  const sgn = side === 'L' ? 1 : -1;
  const id = side === 'L' ? 'chan_arm_left' : 'chan_arm_right';

  registry.register({
    id,
    category: 'parallel_channel',
    zh: `并行通道(${side === 'L' ? '左臂手' : '右臂手'})：原子中割驱动`,
    capabilities: ['armsAndWrists', 'handsAndFingers'],
    resources: [`arm.${side}`, `hand.${side}`],
    cancelPolicy: 'immediate_safe',
    timeout: 8.0,
    onEntry({ P, args, state }) {
      state.startPos = P[side].pos.clone();
      state.move = args?.move || 'relaxed';
      state.dur = clamp(Number(args?.duration) || 0.85, 0.22, 4.5);
      state.cycles = Math.max(1, Number(args?.cycles) || 2);
      state.resetOnExit = Boolean(args?.resetOnExit);
      state.driven = false;
    },
    breakdowns({ state }) {
      return [
        {
          id: `arm_${side}_${state.move}`,
          label: `${side}臂中割：${state.move}`,
          nominalDur: state.dur,
          minDur: state.dur,
          drive(ctx, u) {
            const { world, rig, P, intensity = 1 } = ctx;
            state.driven = true;
            const isSeated = world.actor.posture === 'seated';
            const deskClr = isSeated ? 0.08 : 0.02;
            const kIn = u < 0.24 ? quintic(u / 0.24) : 1;
            const beat = beatSnapWave(u * Math.PI * 2 * state.cycles, 1.65);

            let target;
            let opts = { preset: 'open_palm', elbowSpread: 0.60, deskClearance: deskClr, hl: 0.030 };

            switch (state.move) {
              case 'akimbo': {
                target = bodyLocalToWorld(world, rig, 0.192 * sgn, 0.105, 0.092);
                opts = { d1: [-0.45 * sgn, -0.55, 0.70], d2: [0, -0.95, 0.20], preset: 'fist', elbowSpread: 0.94, deskClearance: deskClr, hl: 0.030 };
                break;
              }
              case 'twirl_roll': {
                // Locking wrist twirl high beside outer shoulder (>= 21cm clear of skull!)
                const om = u * Math.PI * 4 * state.cycles;
                target = bodyLocalToWorld(
                  world, rig,
                  (0.245 + 0.042 * Math.cos(om)) * sgn,
                  0.445 + 0.045 * Math.sin(om),
                  0.215 + 0.038 * Math.sin(om),
                );
                opts = {
                  d1: [0.20 * Math.cos(om) * sgn, 0.92, 0.30],
                  d2: [Math.sin(om) * 0.75 * sgn, 0.15, Math.cos(om) * 0.65],
                  preset: 'open_palm',
                  elbowSpread: 0.84,
                  deskClearance: deskClr,
                  hl: 0.024,
                };
                break;
              }
              case 'lock_elbow_up': {
                // Locking winged-elbow sharp freeze
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.8), { ant: 0.10, over: 0.08 }), 0, 1.08);
                target = bodyLocalToWorld(world, rig, 0.185 * sgn, 0.275 * snap, 0.225);
                opts = { d1: [-0.25 * sgn, 0.85, 0.45], d2: [-sgn, 0, 0.2], preset: 'fist', elbowSpread: 0.96, elbowDown: -0.25, deskClearance: deskClr, hl: 0.022 };
                break;
              }
              case 'point_camera': {
                // Classic Locking Uncle-Sam point straight at camera with overshoot snap!
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.75), { ant: 0.12, antEnd: 0.18, peakAt: 0.60, over: 0.08 }), -0.1, 1.08);
                const coil = bodyLocalToWorld(world, rig, 0.17 * sgn, 0.33, 0.18);
                const shoot = bodyLocalToWorld(world, rig, 0.095 * sgn, 0.395, 0.385);
                target = coil.lerp(shoot, Math.max(0, snap));
                opts = { d1: [0, 0.12, 0.99], d2: [-sgn * 0.85, -0.45, 0], preset: 'num_1', elbowSpread: 0.56, deskClearance: deskClr, hl: 0.020 };
                break;
              }
              case 'waack_whip_circle': {
                // Waacking overhead-to-back-shoulder fast circular arm whip (>= 21cm clear of head!)
                const om = u * Math.PI * 2 * state.cycles;
                target = bodyLocalToWorld(
                  world, rig,
                  (0.255 + 0.075 * Math.cos(om)) * sgn,
                  0.455 + 0.085 * Math.sin(om),
                  0.195 - 0.045 * Math.sin(om),
                );
                opts = { d1: [0.35 * sgn, 0.88, 0.25], d2: [0, 0.2, 0.95], preset: 'martial_palm', elbowSpread: 0.88, deskClearance: deskClr, hl: 0.022 };
                break;
              }
              case 'vogue_frame_top': {
                // Vogue horizontal frame above brow (y = +0.535, z = +0.195 -> >= 18cm clear of head!)
                target = bodyLocalToWorld(world, rig, 0.075 * sgn, 0.535, 0.195);
                opts = { d1: [-0.96 * sgn, 0.05, 0.15], d2: [0, -0.95, 0.22], preset: 'martial_palm', elbowSpread: 0.92, elbowDown: -0.25, deskClearance: deskClr, hl: 0.026 };
                break;
              }
              case 'vogue_frame_chin': {
                // Vogue horizontal frame below chin/collarbone (y = +0.325, z = +0.235 -> layered cleanly below top frame!)
                target = bodyLocalToWorld(world, rig, 0.075 * sgn, 0.325, 0.235);
                opts = { d1: [-0.96 * sgn, 0.04, 0.15], d2: [0, 0.95, 0.22], preset: 'martial_palm', elbowSpread: 0.84, deskClearance: deskClr, hl: 0.026 };
                break;
              }
              case 'dab_brow_guard': {
                // Angled Dab forearm across front of brow at safe 21.5cm forward depth (zero skull clipping!)
                target = bodyLocalToWorld(world, rig, -0.045 * sgn, 0.435, 0.225);
                opts = { d1: [-0.92 * sgn, 0.28, 0.22], d2: [0, -0.20, -0.96], preset: 'martial_palm', elbowSpread: 0.88, deskClearance: deskClr, hl: 0.025 };
                break;
              }
              case 'dab_sky_shoot': {
                // Straight diagonal skyward Dab extension arm!
                target = bodyLocalToWorld(world, rig, 0.355 * sgn, 0.505, 0.155);
                opts = { d1: [0.76 * sgn, 0.58, 0.24], d2: [0, -0.35, 0.92], preset: 'martial_palm', elbowSpread: 0.85, deskClearance: deskClr, hl: 0.024 };
                break;
              }
              case 'body_wave_trace': {
                // K-pop Body Wave: soft fingertips tracing smoothly down outer ribcage/waist line
                const waveY = mix(0.37, 0.13, 0.5 - 0.5 * Math.cos(u * Math.PI * 2));
                target = bodyLocalToWorld(world, rig, 0.168 * sgn, waveY, 0.235);
                opts = { d1: [-0.35 * sgn, -0.85, 0.35], d2: [-0.65 * sgn, 0.15, -0.72], preset: 'open_palm', elbowSpread: 0.68, deskClearance: deskClr, hl: 0.030 };
                break;
              }
              case 'swan_crown_high': {
                // Ballet Fifth-Position (En Couronne) rounded swan arc above head (>= 21cm clear of skull!)
                target = bodyLocalToWorld(world, rig, 0.145 * sgn, 0.555, 0.165);
                opts = { d1: [-0.68 * sgn, 0.68, 0.22], d2: [-0.35 * sgn, -0.88, 0.25], preset: 'martial_palm', elbowSpread: 0.94, elbowDown: -0.22, deskClearance: deskClr, hl: 0.032 };
                break;
              }
              case 'swan_wing_flutter': {
                // Delicate side swan-wing flutter
                const fl = Math.sin(u * Math.PI * 6) * 0.038 * intensity;
                target = bodyLocalToWorld(world, rig, 0.315 * sgn, 0.265 + fl, 0.185);
                opts = { d1: [0.88 * sgn, 0.25 + fl * 4, 0.35], d2: [0, -0.94, 0.25], preset: 'open_palm', elbowSpread: 0.76, deskClearance: deskClr, hl: 0.028 };
                break;
              }
              case 'tango_rose_arch': {
                target = bodyLocalToWorld(world, rig, 0.215 * sgn, 0.525, 0.185);
                opts = { d1: [-0.45 * sgn, 0.85, 0.25], d2: [0, -0.85, 0.45], preset: 'splay_wide', elbowSpread: 0.90, deskClearance: deskClr, hl: 0.028 };
                break;
              }
              case 'tango_waist_wrap': {
                target = bodyLocalToWorld(world, rig, -0.045 * sgn, 0.215, 0.228);
                opts = { d1: [-0.94 * sgn, 0.10, -0.25], d2: [0, 0.15, -0.96], preset: 'martial_palm', elbowSpread: 0.72, deskClearance: deskClr, hl: 0.030 };
                break;
              }
              case 'xinjiang_wrist_tray': {
                // Xinjiang dance flat palm tray beside temple/crown with rhythmic wrist flip
                const flip = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, 0.255 * sgn, 0.455 + 0.022 * flip, 0.195);
                opts = {
                  d1: [0.35 * sgn * flip, 0.45, 0.82],
                  d2: [0.22 * flip * sgn, 0.94, 0.20],
                  preset: 'splay_wide',
                  elbowSpread: 0.88,
                  deskClearance: deskClr,
                  hl: 0.026,
                };
                break;
              }
              case 'dunhuang_pipa_back': {
                // Dunhuang 反弹琵琶 high diagonal pipa-neck hand behind/above shoulder with 兰花指 (`ok_sign`)
                target = bodyLocalToWorld(world, rig, 0.235 * sgn, 0.495, 0.085);
                opts = { d1: [0.35 * sgn, 0.90, -0.22], d2: [-0.65 * sgn, 0.20, 0.72], preset: 'ok_sign', elbowSpread: 0.88, deskClearance: deskClr, hl: 0.032 };
                break;
              }
              case 'dunhuang_pipa_pluck': {
                // Dunhuang 反弹琵琶 plucking 兰花指 across high upper-chest/shoulder
                const pluck = Math.sin(u * Math.PI * 6) * 0.026;
                target = bodyLocalToWorld(world, rig, 0.145 * sgn + pluck, 0.395 + pluck * 0.8, 0.215);
                opts = { d1: [0.45 * sgn, 0.82, 0.30], d2: [0, 0.25, 0.95], preset: 'ok_sign', elbowSpread: 0.78, deskClearance: deskClr, hl: 0.025 };
                break;
              }
              case 'laser_rain_pendulum': {
                // Social-shake / Laser-Rain crisp beat-snapped diagonal up-down forearm pendulum!
                const sw = beat * (side === 'L' ? 1 : -1);
                target = bodyLocalToWorld(world, rig, (0.185 + 0.075 * sw) * sgn, 0.315 + 0.135 * sw, 0.255);
                opts = { d1: [0.25 * sw * sgn, 0.88, 0.38], d2: [-sgn * 0.85, 0.2, 0.4], preset: 'sword_finger', elbowSpread: 0.68, deskClearance: deskClr, hl: 0.020 };
                break;
              }
              case 'butterfly_fan_flutter': {
                // Jile Jingtu (极乐净土) oiran butterfly inward-outward wrist fan flutter!
                const flip = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, (0.195 + 0.045 * Math.abs(flip)) * sgn, 0.365 + 0.035 * flip, 0.255);
                opts = {
                  d1: [0.28 * flip * sgn, 0.92, 0.24],
                  d2: [0.35 * flip * sgn, 0.15, flip >= 0 ? 0.92 : -0.92],
                  preset: 'splay_wide',
                  elbowSpread: 0.74,
                  deskClearance: deskClr,
                  hl: 0.024,
                };
                break;
              }
              case 'zombie_thriller_claw': {
                // Thriller asymmetric raised zombie claw lurching with beat!
                const jerk = beatSnapWave(u * Math.PI * 2 * state.cycles, 2.1);
                target = bodyLocalToWorld(world, rig, (0.175 + 0.045 * jerk) * sgn, 0.375 + (side === 'L' ? 0.04 : -0.03) + 0.025 * Math.abs(jerk), 0.325);
                opts = { d1: [0.08 * sgn, -0.22, 0.97], d2: [0, -0.96, -0.22], preset: 'cat_paw', elbowSpread: 0.65, deskClearance: deskClr, hl: 0.024 };
                break;
              }
              case 'flower_spin': {
                const om = u * Math.PI * 6;
                target = bodyLocalToWorld(world, rig, (0.13 + 0.045 * Math.cos(om)) * sgn, 0.35 + 0.035 * Math.sin(2 * om), 0.265);
                opts = { d1: [-0.2 * Math.cos(om) * sgn, 0.94, 0.2], d2: [Math.sin(om) * 0.7 * sgn, 0.15, Math.cos(om) * 0.7], preset: 'splay_wide', elbowSpread: 0.56, deskClearance: deskClr, hl: 0.025 };
                break;
              }
              case 'peace_v': {
                target = bodyLocalToWorld(world, rig, 0.175 * sgn, 0.405, 0.275);
                opts = { d1: [0, 0.96, 0.22], d2: [0, 0, 1], preset: 'v_peace', elbowSpread: 0.60, deskClearance: deskClr, hl: 0.028 };
                break;
              }
              case 'relaxed':
              default: {
                target = isSeated
                  ? state.startPos.clone()
                  : bodyLocalToWorld(world, rig, 0.195 * sgn, -0.03, 0.04);
                opts = { preset: 'relaxed', elbowSpread: 0.45, deskClearance: 0.025, hl: 0.045 };
                break;
              }
            }

            const blended = state.move === 'relaxed'
              ? state.startPos.clone().lerp(target, quintic(u))
              : state.startPos.clone().lerp(target, kIn);
            setSafeHandTarget(world, rig, P, side, blended, opts);
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.driven,
      commit({ state, emitFact }) {
        emitFact(`${id}_done`, { move: state.move });
      },
    },
  });
}

export function registerParallelChannelSkills(registry) {
  // 1. Lower Body & Pelvis Channel (`chan_lower_body`)
  registry.register({
    id: 'chan_lower_body',
    category: 'parallel_channel',
    zh: '并行通道(下肢骨盆)：步法、重心弹动、旋转与跨步中割驱动',
    capabilities: ['legsAndFeet', 'spineAndPelvis'],
    resources: ['root', 'support', 'pelvis', 'leg.L', 'leg.R', 'foot.L', 'foot.R'],
    cancelPolicy: 'recover_before_stop',
    timeout: 8.5,
    onEntry({ world, legIk, bodyProfile, args, state }) {
      state.isStanding = world.actor.posture === 'standing' && legIk.enabled;
      state.baseRoot = args?.anchorRoot ? new V3(...args.anchorRoot) : (state.isStanding ? legIk.rootPos.clone() : new V3());
      state.baseYaw = typeof args?.anchorYaw === 'number' ? args.anchorYaw : (state.isStanding ? legIk.rootYaw : 0);
      state.standY = bodyProfile.dimensions.standingHipY;
      state.move = args?.move || 'bounce_groove';
      state.dur = clamp(Number(args?.duration) || 0.85, 0.22, 4.5);
      state.cycles = Math.max(1, Number(args?.cycles) || 2);
      state.driven = false;
    },
    breakdowns({ state }) {
      return [
        {
          id: `lower_${state.move}`,
          label: `下肢中割：${state.move}`,
          nominalDur: state.dur,
          minDur: state.dur,
          drive(ctx, u) {
            const { legIk, intensity = 1 } = ctx;
            state.driven = true;
            if (!state.isStanding || state.move === 'seated_keep') return;

            const beat = beatSnapWave(u * Math.PI * 2 * state.cycles, 1.65);
            const kIn = u < 0.22 ? quintic(u / 0.22) : 1;

            switch (state.move) {
              case 'neutral_stand': {
                const k = quintic(u);
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                legIk.rootPos.lerp(state.baseRoot, k);
                legIk.rootYaw = mix(legIk.rootYaw, state.baseYaw, k);
                legIk.pelvisHeight = mix(legIk.pelvisHeight, state.standY, k);
                for (const [sd, lx] of [['L', 0.085], ['R', -0.085]]) {
                  legIk.feet[sd].solePos.lerp(legIk.localToWorld(lx, 0, 0, new V3()), k);
                  legIk.feet[sd].pitch = 0;
                  legIk.feet[sd].roll = 0;
                  legIk.feet[sd].toePitch = 0;
                  legIk.feet[sd].yaw = state.baseYaw;
                }
                if (u > 0.92) snapStandingFeetNeutral(legIk, state.baseRoot, state.baseYaw, state.standY);
                break;
              }
              case 'cross_toprock': {
                // B-boy Indian-step Toprock diagonal cross-out & bounce back
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const crossK = bell(u, 0.75);
                const liftL = u < 0.45 ? bell(u / 0.45) * 0.065 : (u > 0.65 ? bell((u - 0.65) / 0.35) * 0.045 : 0);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: -0.055 * crossK * intensity,
                  surgeZ: 0.05 * crossK,
                  bobY: -0.065 * crossK - 0.025 * Math.abs(Math.sin(u * Math.PI * 2)),
                  yawOffset: -0.18 * crossK,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.12, -0.05, crossK), liftL, 0.16 * crossK, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.135, 0, -0.03 * crossK, new V3()));
                break;
              }
              case 'wide_funk_step': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.168, kIn), u < 0.25 ? bell(u / 0.25) * 0.03 : 0, 0.02 * kIn, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.168, kIn), 0, -0.02 * kIn, new V3()));
                legIk.feet.L.yaw = state.baseYaw + 0.10 * kIn;
                legIk.feet.R.yaw = state.baseYaw - 0.10 * kIn;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.072 * beat * intensity,
                  bobY: -0.078 * kIn - 0.028 * Math.abs(beat),
                });
                break;
              }
              case 'hip_sway_8': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.138, 0, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.138, 0, 0, new V3()));
                legIk.feet.L.toePitch = Math.max(0, -beat) * 0.22;
                legIk.feet.R.toePitch = Math.max(0, beat) * 0.22;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.088 * beat * intensity,
                  surgeZ: 0.025 * Math.sin(u * Math.PI * 4 * state.cycles),
                  bobY: -0.058 - 0.022 * Math.abs(beat),
                  yawOffset: -0.10 * beat,
                });
                break;
              }
              case 'deep_dab_lunge': {
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.5), { ant: 0.08, over: 0.07 }), 0, 1.07);
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.10, 0.185, snap), u < 0.35 ? bell(u / 0.35) * 0.035 : 0, 0.075 * snap, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.10, -0.175, snap), 0, -0.055 * snap, new V3()));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: -0.068 * snap,
                  bobY: -0.102 * snap,
                  yawOffset: -0.16 * snap,
                });
                break;
              }
              case 'demi_pointe_bourree': {
                // Ballet narrow fifth-position demi-pointe fluttering steps
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const stepOsc = Math.sin(u * Math.PI * 8);
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.052, Math.max(0, stepOsc) * 0.025, 0.035, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.052, Math.max(0, -stepOsc) * 0.025, -0.025, new V3()));
                legIk.feet.L.toePitch = 0.28 * kIn;
                legIk.feet.R.toePitch = 0.28 * kIn;
                legIk.feet.L.yaw = state.baseYaw + 0.16;
                legIk.feet.R.yaw = state.baseYaw - 0.16;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: Math.sin(u * Math.PI * 2) * 0.045,
                  bobY: -0.018,
                });
                break;
              }
              case 'pirouette_360': {
                // Smooth 360° pirouette turn with graceful coupé right-ankle lift!
                const turnK = quintic(u);
                const coupeW = bell(u, 0.8);
                legIk.rootPos.copy(state.baseRoot);
                legIk.rootYaw = state.baseYaw + turnK * Math.PI * 2;
                legIk.pelvisHeight = state.standY - 0.028 * coupeW;
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.045, 0, 0, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw;
                legIk.feet.L.toePitch = 0.24 * coupeW;
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.065, 0.145 * coupeW, 0.055 * coupeW, new V3()));
                legIk.feet.R.yaw = legIk.rootYaw - 0.25 * coupeW;
                legIk.feet.R.pitch = -0.32 * coupeW;
                break;
              }
              case 'tango_corte_lunge': {
                const lunge = clamp(anticipationDriveSettle(Math.min(1, u * 1.55), { ant: 0.06, over: 0.06 }), 0, 1.06);
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.155, lunge), u < 0.35 ? bell(u / 0.35) * 0.04 : 0, 0.125 * lunge, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.145, lunge), 0, -0.145 * lunge, new V3()));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.068 * lunge,
                  surgeZ: 0.065 * lunge,
                  bobY: -0.105 * lunge,
                  yawOffset: -0.24 * lunge,
                });
                break;
              }
              case 'tribhanga_dunhuang_stand': {
                // Dunhuang 三道弯 single-leg S-curve with right foot lifted softly behind left calf!
                const w = bell(u, 0.45);
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.055, 0, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, 0.015, w), 0.165 * w, -0.095 * w, new V3()));
                legIk.feet.R.pitch = -0.35 * w;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.082 * w,
                  bobY: -0.055 * w,
                  yawOffset: -0.14 * w,
                });
                break;
              }
              case 'butterfly_cross_tap': {
                // Jile Jingtu (极乐净土) alternating inward knee/foot cross-tap!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const halfU = u < 0.5 ? u * 2 : (u - 0.5) * 2;
                const tapW = bell(halfU, 0.85);
                if (u < 0.5) {
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.115, 0, 0, new V3()));
                  legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.125, 0.025, tapW), 0.135 * tapW, 0.115 * tapW, new V3()));
                  legIk.feet.R.pitch = -0.26 * tapW;
                } else {
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.115, 0, 0, new V3()));
                  legIk.feet.R.pitch = 0;
                  legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.125, -0.025, tapW), 0.135 * tapW, 0.115 * tapW, new V3()));
                  legIk.feet.L.pitch = -0.26 * tapW;
                }
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: (u < 0.5 ? 0.048 : -0.048) * tapW,
                  bobY: -0.048 - 0.022 * tapW,
                });
                break;
              }
              case 'zombie_stiff_lurch': {
                // Thriller stiff lateral zombie stomp & drag!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const dir = state.cycles % 2 === 1 ? -1 : 1;
                const stomp = u < 0.48 ? bell(u / 0.48) : 0;
                const shift = quintic(Math.min(1, u * 1.4)) * 0.095 * dir;
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.135, dir > 0 ? stomp * 0.075 : 0, 0.03 * stomp, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.135, dir < 0 ? stomp * 0.075 : 0, 0.03 * stomp, new V3()));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: shift,
                  bobY: -0.068 - 0.025 * stomp,
                  yawOffset: 0.16 * dir,
                });
                break;
              }
              case 'bounce_groove':
              default: {
                const pulse = Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.125, 0, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.125, 0, 0, new V3()));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.042 * Math.sin(u * Math.PI * 2) * intensity,
                  bobY: -0.042 - 0.036 * pulse * intensity,
                });
                break;
              }
            }
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.driven,
      commit({ state, emitFact }) {
        emitFact('chan_lower_body_done', { move: state.move });
      },
    },
    cleanup({ legIk, state }) {
      if (state.isStanding && state.move === 'neutral_stand') {
        snapStandingFeetNeutral(legIk, state.baseRoot, state.baseYaw, state.standY);
      }
    },
  });

  // 2. Torso & Spine Core Channel (`chan_torso_core`) — writes ONLY to `P.lean` & `P.shL/R`!
  registry.register({
    id: 'chan_torso_core',
    category: 'parallel_channel',
    zh: '并行通道(躯干脊柱)：胸腹波浪、反弓、拧腰与急停锁止中割驱动',
    capabilities: ['spineAndPelvis'],
    resources: ['torso'],
    cancelPolicy: 'immediate_safe',
    timeout: 8.0,
    onEntry({ world, P, args, state }) {
      state.startLean = P.lean.clone();
      state.defaultPitch = world.actor.posture === 'seated' ? 0.14 : 0.03;
      state.move = args?.move || 'upright_groove';
      state.dur = clamp(Number(args?.duration) || 0.85, 0.22, 4.5);
      state.cycles = Math.max(1, Number(args?.cycles) || 2);
      state.driven = false;
    },
    breakdowns({ state }) {
      return [
        {
          id: `torso_${state.move}`,
          label: `躯干中割：${state.move}`,
          nominalDur: state.dur,
          minDur: state.dur,
          drive(ctx, u) {
            const { P, intensity = 1 } = ctx;
            state.driven = true;
            const kIn = u < 0.22 ? quintic(u / 0.22) : 1;
            const beat = beatSnapWave(u * Math.PI * 2 * state.cycles, 1.65);

            switch (state.move) {
              case 'neutral_torso': {
                const k = quintic(u);
                P.lean.set(
                  mix(state.startLean.x, state.defaultPitch, k),
                  mix(state.startLean.y, 0, k),
                  mix(state.startLean.z, 0, k),
                );
                break;
              }
              case 'funk_lock_freeze': {
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.75), { ant: 0.12, over: 0.08 }), -0.15, 1.08);
                P.lean.set(-0.08 * snap * intensity, 0.08 * snap, 0.13 * snap * intensity);
                P.shL.x += 0.10 * Math.max(0, snap);
                P.shR.x += 0.10 * Math.max(0, snap);
                break;
              }
              case 'body_wave_s': {
                // Authentic K-pop S-curve chest-to-pelvis ripple wave!
                const ph = u * Math.PI * 2 * state.cycles;
                P.lean.set(
                  0.04 + 0.17 * Math.sin(ph) * intensity,
                  0.06 * Math.cos(ph),
                  -0.09 * Math.cos(ph) * intensity,
                );
                P.shL.y += 0.08 * Math.max(0, Math.sin(ph));
                P.shR.y += 0.08 * Math.max(0, Math.sin(ph));
                break;
              }
              case 'waack_twist': {
                P.lean.set(-0.05 * kIn, 0.20 * beat * intensity, -0.08 * beat);
                break;
              }
              case 'dab_lean': {
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.55), { ant: 0.08, over: 0.07 }), 0, 1.07);
                P.lean.set(0.15 * snap, 0.12 * snap, -0.14 * snap);
                break;
              }
              case 'swan_poise': {
                P.lean.set(-0.06 * kIn, 0.05 * Math.sin(u * Math.PI * 2), 0.07 * Math.sin(u * Math.PI * 2));
                break;
              }
              case 'tango_arch': {
                const w = quintic(Math.min(1, u * 1.6));
                P.lean.set(-0.15 * w, 0.22 * w, 0.14 * w);
                break;
              }
              case 'level_shoulders_iso': {
                // Rock-steady level torso so Xinjiang horizontal neck isolation pops cleanly!
                P.lean.set(state.defaultPitch, 0, 0);
                break;
              }
              case 'dunhuang_s_curve': {
                const w = bell(u, 0.45);
                P.lean.set(-0.08 * w, 0.15 * w, -0.22 * w * intensity);
                break;
              }
              case 'zombie_hunch': {
                const jerk = beatSnapWave(u * Math.PI * 2 * state.cycles, 2.0);
                P.lean.set(0.19 * kIn, -0.08 * jerk, 0.16 * kIn + 0.05 * jerk);
                P.shL.x += 0.13 * kIn;
                P.shR.x += 0.06 * kIn;
                break;
              }
              case 'upright_groove':
              default: {
                const pulse = Math.sin(u * Math.PI * 2 * state.cycles);
                P.lean.set(state.defaultPitch + 0.06 * Math.abs(pulse) * intensity, 0.05 * pulse, -0.07 * beat * intensity);
                break;
              }
            }
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.driven,
      commit({ state, emitFact }) {
        emitFact('chan_torso_core_done', { move: state.move });
      },
    },
  });

  // 3 & 4. Left and Right Independent Arm/Hand Channels (`chan_arm_left`, `chan_arm_right`)
  registerSingleArmChannel(registry, 'L');
  registerSingleArmChannel(registry, 'R');

  // 5. Head, Neck, Gaze & Facial Expression Channel (`chan_head_gaze`)
  registry.register({
    id: 'chan_head_gaze',
    category: 'parallel_channel',
    zh: '并行通道(头颈视线表情)：留头锁视、新疆移颈、探戈甩头与双态眼神中割驱动',
    capabilities: ['headAndNeck', 'gazeAndEyes'],
    resources: ['head', 'gaze'],
    cancelPolicy: 'immediate_safe',
    timeout: 8.5,
    onEntry({ args, state }) {
      state.move = args?.move || 'spot_camera';
      state.variant = args?.variant || 'normal';
      state.dur = clamp(Number(args?.duration) || 0.85, 0.22, 4.5);
      state.cycles = Math.max(1, Number(args?.cycles) || 2);
      state.driven = false;
    },
    breakdowns({ state }) {
      return [
        {
          id: `head_${state.move}`,
          label: `头眼表情中割：${state.move}`,
          nominalDur: state.dur,
          minDur: state.dur,
          drive(ctx, u) {
            const { rig, P, perf, intensity = 1 } = ctx;
            state.driven = true;
            const cam = perf?.env?.camPos?.() || new V3(0, 1.45, 1.55);
            const beat = beatSnapWave(u * Math.PI * 2 * state.cycles, 1.75);

            if (state.variant === 'anomaly') {
              applyPerformanceMood(ctx, u, { variant: 'anomaly' });
              return;
            }

            switch (state.move) {
              case 'neutral_head': {
                clearChannelFaceMorphs(rig, P);
                P.gaze.copy(cam);
                P.headFollow = 0.70;
                break;
              }
              case 'neck_slide_iso': {
                // Xinjiang dance horizontal neck translation illusion: sharp lateral cervical tilt + counter-rotation while gaze locks on camera!
                P.gaze.copy(cam);
                P.headFollow = 0.78;
                P.head.z += 0.19 * beat * intensity;
                P.head.y += -0.10 * beat * intensity;
                rig.setMorph('Fcl_MTH_Fun', 0.55);
                rig.setMorph('Fcl_EYE_Fun', 0.45);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.36 });
                break;
              }
              case 'tango_head_snap': {
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.8), { ant: 0.10, antEnd: 0.16, peakAt: 0.55, over: 0.08 }), -0.15, 1.08);
                P.gaze.copy(cam.clone().add(new V3(-0.45 * snap, 0.06, 0)));
                P.headFollow = 0.82;
                P.head.y += -0.34 * snap;
                P.head.x -= 0.08 * snap;
                rig.setMorph('Fcl_BRW_Angry', 0.25 * Math.max(0, snap));
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.14 });
                break;
              }
              case 'dab_tuck_look': {
                const snap = quintic(Math.min(1, u * 1.6));
                P.head.x += 0.14 * snap;
                P.head.y += -0.18 * snap;
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.28 });
                break;
              }
              case 'fierce_vogue_chin': {
                P.gaze.copy(cam);
                P.headFollow = 0.80;
                P.head.x -= 0.10;
                P.head.z += 0.12 * Math.sin(u * Math.PI * 2);
                rig.setMorph('Fcl_MTH_Fun', 0.35);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.25 });
                break;
              }
              case 'swan_grace_tilt': {
                P.gaze.copy(cam);
                P.headFollow = 0.72;
                P.head.x -= 0.08;
                P.head.z += 0.11 * Math.sin(u * Math.PI * 2);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.30, shy: 0.2 });
                break;
              }
              case 'zombie_head_jerk': {
                const jerk = beatSnapWave(u * Math.PI * 2 * state.cycles, 2.2);
                P.gaze.copy(cam);
                P.headFollow = 0.85;
                P.head.z += -0.20 * jerk;
                P.head.x += 0.09;
                P.blink = false;
                rig.setMorph('Fcl_MTH_A', 0.28);
                break;
              }
              case 'joy_groove_nod': {
                P.gaze.copy(cam);
                P.headFollow = 0.75;
                P.head.x += 0.07 * Math.abs(beat);
                P.head.z += 0.08 * beat;
                rig.setMorph('Fcl_MTH_Fun', 0.58);
                rig.setMorph('Fcl_EYE_Fun', 0.50);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.42 });
                break;
              }
              case 'flare_whip_spot': {
                // Dynamic centrifugal head spotting during B-boy Thomas Flare / Windmill!
                P.gaze.copy(cam);
                P.headFollow = 0.72;
                P.head.z += 0.14 * Math.sin(u * Math.PI * 4);
                rig.setMorph('Fcl_BRW_Fun', 0.45);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.28 });
                break;
              }
              case 'spot_camera':
              default: {
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.28 });
                break;
              }
            }
          },
          onExit({ rig, P, state: st }) {
            if (st.move === 'neutral_head') clearChannelFaceMorphs(rig, P);
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.driven,
      commit({ state, emitFact }) {
        emitFact('chan_head_gaze_done', { move: state.move });
      },
    },
    cleanup({ rig, P }) {
      clearChannelFaceMorphs(rig, P);
    },
  });
}
