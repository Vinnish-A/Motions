// 5-Channel Pairwise-Disjoint Parallel Breakdown Primitives (`site/skills/parallel-channel-skills.js`)
// Designed for Small-Model (SLM) Action Segmentation & True 60 Hz Multi-Channel Parallel Execution!
//
// Disjoint Resource Partition (Zero Conflict Guarantee under `schema.js` `checkConcurrentResources`):
//   1. `chan_lower_body` : ['root', 'support', 'pelvis', 'leg.L', 'leg.R', 'foot.L', 'foot.R']
//   2. `chan_torso_core` : ['torso']
//   3. `chan_arm_left`   : ['arm.L', 'hand.L']
//   4. `chan_arm_right`  : ['arm.R', 'hand.R']
//   5. `chan_head_gaze`  : ['head', 'gaze']
import * as THREE from 'three';
import {
  anticipationDriveSettle,
  applyPerformanceMood,
  beatSnapWave,
  bell,
  bodyDirToWorld,
  bodyLocalToWorld,
  clamp,
  clearPerformanceMood,
  mix,
  quintic,
  setSafeHandTarget,
  shortestAngle,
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
      'Momo_EYELID_Aloof_L',
      'Momo_EYELID_Aloof_R',
    ]) {
      rig.setMorph(m, 0);
    }
  }
  if (P) P.lid = 0.06;
  clearPerformanceMood(rig, P);
}

// Convert a world-space point into actor-local coordinates `(lx, dyFromHip, lz)` so arm breakdown transitions
// rotate seamlessly with the character's pelvis/yaw instead of slicing across the chest after 360° spins!
function worldToBodyLocal(world, rig, worldPt) {
  if (world?.legIk?.enabled) {
    const legIk = world.legIk;
    const yaw = legIk.effectiveYaw ?? legIk.rootYaw ?? 0;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const rx = legIk.sRootPos?.x?.x ?? legIk.rootPos.x;
    const rz = legIk.sRootPos?.x?.z ?? legIk.rootPos.z;
    const hipY = legIk.sPelvisY?.x ?? legIk.pelvisHeight ?? 0.89;
    const dx = worldPt.x - rx;
    const dz = worldPt.z - rz;
    return new V3(dx * c - dz * s, worldPt.y - hipY, dx * s + dz * c);
  }
  const hipBaseY = rig?.hipRest?.y ?? 0.9081;
  return new V3(worldPt.x, worldPt.y - hipBaseY, worldPt.z);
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
  legIk.pelvisHeight = clamp(standY + Math.min(0.068, bobY), standY - 0.42, standY + 0.068);
  legIk.pelvisPitch = 0;
  legIk.pelvisRoll = 0;
}

function normalizeSpinYaw(legIk, baseYaw) {
  if (!legIk) return;
  const wrapped = baseYaw + shortestAngle(baseYaw, legIk.rootYaw);
  const shift = wrapped - legIk.rootYaw;
  legIk.rootYaw = wrapped;
  if (typeof legIk._smoothedYaw === 'number') {
    legIk._smoothedYaw += shift;
  }
}

function snapStandingFeetNeutral(legIk, baseRoot, baseYaw, standY) {
  legIk.rootPos.copy(baseRoot);
  normalizeSpinYaw(legIk, baseYaw);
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
    legIk.lockFoot(sd, pt);
  }
}

export const PARALLEL_CHANNEL_VOCAB = {
  lower_body: [
    'neutral_stand',
    'bounce_groove',
    'cross_toprock',
    'wide_funk_step',
    'locking_scooby_kick',
    'locking_point_lunge',
    'hip_sway_8',
    'kpop_s_wave_glide',
    'deep_dab_lunge',
    'demi_pointe_bourree',
    'pirouette_360',
    'tango_corte_lunge',
    'tribhanga_dunhuang_stand',
    'butterfly_cross_tap',
    'zombie_stiff_lurch',
    'dorm_half_squat_bounce',
    'dorm_camera_turn_bounce',
    'dorm_turn_back_squat_hide',
    'takarajima_diamond_step',
    'mengnan_wide_horse_sway',
    'mengnan_wind_sway_stance',
    'mengnan_sumo_side_lunge',
    'mengnan_xianren_side_lunge',
    'mengnan_tornado_spin_360',
    'fn_default_slide_step',
    'fn_floss_hip_swing',
    'fn_orange_knee_twist',
    'fn_take_l_kick_hop',
    'fn_griddy_heel_tap',
    'fn_hype_shoot_hop',
    'fn_best_mates_kick_step',
    'fn_carlton_step_sway',
    'fn_billy_bounce_step',
    'fn_boogie_disco_step',
    'fn_squat_cossack_kick',
    'fn_crown_royal_bow_step',
    'fn_laugh_stomp_rock',
    'fn_tpose_rigid_stand',
    'fn_slow_clap_weight_shift',
    'fn_waterworks_crouch_sob',
    'fn_jubilation_tippy_taps',
    'seated_keep',
  ],
  torso_core: [
    'neutral_torso',
    'upright_groove',
    'funk_lock_freeze',
    'body_wave_s',
    'waack_twist',
    'dab_lean',
    'dab_lean_R',
    'swan_poise',
    'tango_arch',
    'level_shoulders_iso',
    'dunhuang_s_curve',
    'zombie_hunch',
    'dorm_forward_groove',
    'dorm_coil_dip_surge',
    'dorm_crouch_curl',
    'mengnan_belly_wave_thrust',
    'mengnan_wind_sway_torso',
    'mengnan_sumo_lunge_torso',
    'mengnan_qinwang_sweep_twist',
    'fn_floss_counter_torso',
    'fn_orange_torso_pump',
    'fn_griddy_lean_drop',
    'fn_crown_bow_rise',
    'fn_laugh_throw_back',
    'fn_laugh_wheeze_fold',
    'fn_waterworks_hunch_sob',
    'fn_tpose_statue_spine',
    'fn_sarcastic_hip_lean',
  ],
  arm: [
    'relaxed',
    'akimbo',
    'toprock_open_spread',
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
    'dorm_overhead_churn_pump',
    'dorm_chest_speedbag_drop',
    'dorm_sky_double_wave',
    'dorm_face_clap_gather',
    'dorm_laugh_high_pump',
    'dorm_laugh_waist_sweep',
    'dorm_shy_head_cover',
    'takarajima_diag_cheer_high',
    'takarajima_diag_cheer_low',
    'takarajima_parallel_slash_L',
    'takarajima_parallel_slash_R',
    'mengnan_c_debut_v_reveal',
    'mengnan_belly_pump_elbows',
    'mengnan_row_chest_punch',
    'mengnan_overhead_wind_sway',
    'mengnan_sumo_alt_arm',
    'mengnan_xianren_sky_point',
    'mengnan_xianren_side_point',
    'mengnan_baboon_head_scratch',
    'mengnan_baboon_rib_scratch',
    'mengnan_qinwang_aoe_sweep',
    'mengnan_tornado_windmill_arm',
    'mengnan_thankyou_heart',
    'fn_default_barrel_roll',
    'fn_default_cross_arms',
    'fn_default_point_clap',
    'fn_floss_arm_sweep',
    'fn_orange_clap_flick',
    'fn_orange_alternating_whip',
    'fn_take_l_forehead',
    'fn_griddy_swing_back',
    'fn_griddy_eye_goggles',
    'fn_hype_hammer_pump',
    'fn_hype_counter_pump',
    'fn_best_mates_rainbow',
    'fn_carlton_swing',
    'fn_billy_loose_swing',
    'fn_boogie_disco_point',
    'boogie_open_groove_arm',
    'fn_pony_lasso_whirl',
    'fn_pony_rein_hold',
    'fn_cossack_folded_arms',
    'fn_crown_pillow_present',
    'fn_crown_place_overhead',
    'fn_crown_one_finger',
    'fn_laugh_point_mock',
    'fn_laugh_belly_hold',
    'fn_laugh_knee_slap_wipe',
    'fn_tpose_horizontal_arm',
    'fn_make_rain_stack',
    'fn_make_rain_flick',
    'fn_make_rain_sky_toss',
    'fn_slow_clap_hand',
    'fn_tactical_salute',
    'fn_waterworks_wipe_tears',
    'fn_jubilation_sky_fists',
  ],
  head_gaze: [
    'neutral_head',
    'spot_camera',
    'neck_slide_iso',
    'tango_head_snap',
    'dab_tuck_look',
    'dab_tuck_look_L',
    'fierce_vogue_chin',
    'swan_grace_tilt',
    'zombie_head_jerk',
    'joy_groove_nod',
    'flare_whip_spot',
    'dorm_focus_side_screen',
    'dorm_snap_camera_big_grin',
    'dorm_break_laugh_duck',
    'mengnan_soul_deadpan_stare',
    'fn_smug_taunt_grin',
    'fn_donkey_laugh_head',
    'fn_fake_cry_sob',
    'fn_sarcastic_half_lid',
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
    onEntry({ world, rig, P, args, state }) {
      const handNode = rig?.nb?.(side === 'L' ? 'leftHand' : 'rightHand');
      const startW = handNode ? handNode.getWorldPosition(new V3()) : P[side].pos.clone();
      state.startPos = startW;
      state.startLocal = worldToBodyLocal(world, rig, startW);
      state.move = args?.move || 'relaxed';
      state.dir = args?.dir || null;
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
            const fastMove = state.move === 'dab_brow_guard' || state.move === 'dab_sky_shoot' || state.move === 'fn_tactical_salute';
            const kIn = fastMove ? (u < 0.11 ? quintic(u / 0.11) : 1) : (u < 0.22 ? quintic(u / 0.22) : 1);
            const beat = beatSnapWave(u * Math.PI * 2 * state.cycles, 1.65);

            let target;
            let opts = { preset: 'open_palm', elbowSpread: 0.50, elbowDown: -0.68, deskClearance: deskClr, hl: 0.028 };
            let postFingers = null;

            switch (state.move) {
              case 'akimbo': {
                target = bodyLocalToWorld(world, rig, 0.157 * sgn, 0.115, 0.072);
                opts = {
                  d1: [-0.36 * sgn, -0.64, 0.68],
                  d2: [-0.86 * sgn, -0.20, 0.46],
                  preset: 'fist',
                  elbowSpread: 0.70,
                  elbowDown: -0.44,
                  minChordRatio: 0.48,
                  deskClearance: deskClr,
                  hl: 0.024,
                };
                break;
              }
              case 'toprock_open_spread': {
                // Explosive B-boy Toprock chest-opening fling (layered chest cross -> wide 90cm spread!)
                const openK = bell(u, 0.76);
                const stagY = side === 'L' ? 0.032 : -0.032;
                const stagZ = side === 'L' ? 0.030 : -0.030;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(0.06, 0.405, openK) * sgn,
                  mix(0.26 + stagY, 0.405, openK),
                  mix(0.28 + stagZ, 0.180, openK),
                );
                opts = {
                  d1: [mix(-0.25, 0.88, openK) * sgn, 0.28, mix(0.90, 0.38, openK)],
                  d2: [0, -0.28, 0.96],
                  preset: openK > 0.35 ? 'splay_wide' : 'fist',
                  elbowSpread: 0.58,
                  elbowDown: -0.62,
                  minChordRatio: mix(0.50, 0.84, openK),
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'twirl_roll': {
                // Authentic Campbellocking ear-side Wrist Twirl: continuous 360° palm-normal roll beside outer temple/shoulder!
                const om = u * Math.PI * 4 * state.cycles;
                const riseK = u < 0.24 ? quintic(u / 0.24) : 1;
                target = bodyLocalToWorld(
                  world, rig,
                  (0.245 + 0.062 * Math.cos(om)) * sgn,
                  mix(0.18, 0.495 + 0.068 * Math.sin(om), riseK),
                  0.225 + 0.055 * Math.sin(om),
                );
                opts = {
                  d1: [0.22 * Math.cos(om) * sgn, 0.92, 0.32],
                  d2: [Math.sin(om) * 0.78 * sgn, -0.16, Math.cos(om) * 0.60],
                  preset: 'open_palm',
                  elbowSpread: 0.56,
                  elbowDown: -0.52,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'lock_elbow_up': {
                // Classic Campbellocking 90° Goalpost Up-Lock -> sharp Muscle-Man Funk Lock freeze!
                const isUp = u < 0.46;
                const snap = isUp
                  ? quintic(Math.min(1, u / 0.24))
                  : clamp(anticipationDriveSettle((u - 0.46) / 0.54, { ant: 0.06, over: 0.08 }), 0, 1.08);
                target = isUp
                  ? bodyLocalToWorld(world, rig, 0.285 * sgn, mix(0.36, 0.585, snap), 0.215)
                  : bodyLocalToWorld(world, rig, mix(0.285, 0.225, Math.min(1, snap)) * sgn, mix(0.585, 0.265, Math.min(1, snap)), 0.255);
                opts = {
                  d1: [isUp ? 0.04 * sgn : -0.18 * sgn, isUp ? 0.98 : 0.84, isUp ? 0.18 : 0.50],
                  d2: [-0.90 * sgn, -0.10, 0.42],
                  preset: 'fist',
                  elbowSpread: 0.72,
                  elbowDown: isUp ? -0.34 : -0.50,
                  allowVogueFrame: true,
                  deskClearance: deskClr,
                  hl: 0.014,
                };
                break;
              }
              case 'point_camera': {
                // Classic Locking Uncle-Sam Point: high-elbow shoulder coil -> laser-straight (`minChordRatio: 0.93`) arm locked dead-on into camera lens!
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 2.1), { ant: 0.12, antEnd: 0.16, peakAt: 0.50, over: 0.07 }), -0.10, 1.07);
                const coil = bodyLocalToWorld(world, rig, 0.22 * sgn, 0.34, 0.18);
                const shoot = bodyLocalToWorld(world, rig, 0.055 * sgn, 0.430, 0.430);
                target = coil.lerp(shoot, Math.max(0, snap));
                opts = {
                  d1: [0, 0.04, 0.999],
                  d2: [-sgn * 0.86, -0.50, 0.04],
                  preset: 'num_1',
                  elbowSpread: 0.46,
                  elbowDown: -0.62,
                  minChordRatio: mix(0.52, 0.93, Math.min(1, Math.max(0, snap))),
                  deskClearance: deskClr,
                  hl: 0.014,
                };
                break;
              }
              case 'waack_whip_circle': {
                // Wide 1.08m Runway Waacking overhead-to-shoulder circular arm wheels!
                const om = u * Math.PI * 2 * state.cycles + (side === 'L' ? 0 : Math.PI * 0.65);
                target = bodyLocalToWorld(
                  world, rig,
                  (0.275 + 0.145 * Math.cos(om)) * sgn,
                  0.465 + 0.195 * Math.sin(om),
                  0.205 + 0.085 * Math.cos(om),
                );
                opts = {
                  d1: [(0.42 + 0.28 * Math.cos(om)) * sgn, Math.sin(om) >= -0.25 ? 0.86 : -0.48, 0.40],
                  d2: [-0.25 * sgn, -0.22, 0.94],
                  preset: 'vogue_blade',
                  elbowSpread: 0.60,
                  elbowDown: -0.50,
                  minChordRatio: 0.62,
                  deskClearance: deskClr,
                  hl: 0.016,
                };
                break;
              }
              case 'vogue_frame_top': {
                // Vogue horizontal 90° parallel brow bar raised cleanly above forehead (`dy = 0.642m` -> 100% open eyes & brows!)
                target = bodyLocalToWorld(world, rig, 0.068 * sgn, 0.642, 0.228);
                opts = {
                  d1: [-0.98 * sgn, 0.02, 0.16],
                  d2: [0, -0.97, 0.22],
                  preset: 'vogue_blade',
                  elbowSpread: 0.86,
                  elbowDown: -0.22,
                  allowVogueFrame: true,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'vogue_frame_chin': {
                // Vogue horizontal 90° parallel chin bar with flat thumb-tucked `vogue_blade`!
                target = bodyLocalToWorld(world, rig, 0.068 * sgn, 0.372, 0.255);
                opts = {
                  d1: [-0.98 * sgn, 0.02, 0.16],
                  d2: [0, 0.97, 0.22],
                  preset: 'vogue_blade',
                  elbowSpread: 0.80,
                  elbowDown: -0.34,
                  allowVogueFrame: true,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'dab_brow_guard': {
                const swapArc = u < 0.22 ? Math.sin((u / 0.22) * Math.PI) * 0.068 : 0;
                target = bodyLocalToWorld(world, rig, (0.088 + swapArc) * sgn, 0.295, 0.32 + swapArc);
                opts = {
                  d1: [-0.84 * sgn, 0.51, 0.18],
                  d2: [0, -0.52, 0.85],
                  preset: 'vogue_blade',
                  elbowSpread: 0.36,
                  elbowDown: -0.22,
                  allowVogueFrame: true,
                  minChordRatio: 0.68,
                  deskClearance: deskClr,
                  hl: 0.012,
                };
                break;
              }
              case 'dab_sky_shoot': {
                const swapArc = u < 0.18 ? Math.sin((u / 0.18) * Math.PI) * 0.040 : 0;
                target = bodyLocalToWorld(world, rig, (0.478 + swapArc * 0.4) * sgn, 0.688 - 0.02 * swapArc, 0.105 + swapArc * 0.5);
                opts = {
                  d1: [0.82 * sgn, 0.55, 0.14],
                  d2: [0, -0.55, 0.83],
                  preset: 'vogue_blade',
                  elbowSpread: 0.46,
                  elbowDown: -0.40,
                  minChordRatio: 0.94,
                  maxChordRatio: 0.984,
                  deskClearance: deskClr,
                  hl: 0.012,
                };
                break;
              }
              case 'body_wave_trace': {
                // K-pop Body Wave: sleek palms gliding close along the outer ribcage-to-hip silhouette (`lx = ±0.215m`)
                const waveY = mix(0.385, 0.105, 0.5 - 0.5 * Math.cos(u * Math.PI * 2 * Math.max(1, state.cycles * 0.5)));
                target = bodyLocalToWorld(world, rig, 0.215 * sgn, waveY, 0.215);
                opts = {
                  d1: [-0.18 * sgn, -0.90, 0.38],
                  d2: [-0.85 * sgn, 0.10, -0.50],
                  preset: 'martial_palm',
                  elbowSpread: 0.52,
                  elbowDown: -0.68,
                  deskClearance: deskClr,
                  hl: 0.025,
                };
                break;
              }
              case 'swan_crown_high': {
                // Ballet Fifth-Position (En Couronne) graceful oval arc above head with sleeve-safe elbow pole!
                target = bodyLocalToWorld(world, rig, 0.178 * sgn, 0.755, 0.075);
                opts = {
                  d1: [-0.92 * sgn, 0.31, 0.12],
                  d2: [-0.35 * sgn, -0.86, 0.36],
                  preset: 'martial_palm',
                  elbowSpread: 0.54,
                  elbowDown: -0.48,
                  deskClearance: deskClr,
                  hl: 0.028,
                };
                break;
              }
              case 'swan_wing_flutter': {
                const fl = Math.sin(u * Math.PI * 3 + sgn * 0.45) * 0.106 * intensity;
                target = bodyLocalToWorld(world, rig, (0.41 + fl * .48) * sgn, 0.23 + fl, 0.15);
                opts = {
                  d1: [0.88 * sgn, -0.31 + fl * 2.5, 0.38],
                  d2: [0, -0.94, 0.28],
                  preset: 'martial_palm',
                  elbowSpread: 0.54,
                  elbowDown: -0.66,
                  minChordRatio: 0.72,
                  deskClearance: deskClr,
                  hl: 0.026,
                };
                break;
              }
              case 'tango_rose_arch': {
                const sweep = quintic(Math.min(1, u * 1.8));
                const breathe = Math.sin(u * Math.PI * 3) * 0.045;
                target = bodyLocalToWorld(world, rig, mix(0.34, 0.185, sweep) * sgn, mix(0.26, 0.625, sweep) + breathe, mix(0.28, 0.155, sweep));
                opts = {
                  d1: [-0.38 * sgn, 0.88, 0.24],
                  d2: [0, -0.82, 0.56],
                  preset: 'vogue_blade',
                  elbowSpread: 0.56,
                  elbowDown: -0.48,
                  deskClearance: deskClr,
                  hl: 0.022,
                };
                break;
              }
              case 'tango_waist_wrap': {
                const wrapK = quintic(Math.min(1, u * 1.8));
                target = bodyLocalToWorld(world, rig, mix(0.28, -0.065, wrapK) * sgn, mix(0.32, 0.245, wrapK), 0.275);
                opts = {
                  d1: [-0.90 * sgn, 0.14, 0.40],
                  d2: [0, 0.18, -0.98],
                  preset: 'martial_palm',
                  elbowSpread: 0.52,
                  elbowDown: -0.70,
                  deskClearance: deskClr,
                  hl: 0.022,
                };
                break;
              }
              case 'xinjiang_wrist_tray': {
                // Traditional Uyghur/Xinjiang wrist-flip (`翻腕托帽手`) with graceful alternating L/R height & palm roll!
                const ph = u * Math.PI * 2 * state.cycles + (side === 'L' ? 0 : Math.PI * 0.5);
                const flip = Math.sin(ph);
                const baseY = side === 'L' ? 0.525 : 0.375;
                target = bodyLocalToWorld(world, rig, (0.318 + 0.048 * Math.cos(ph)) * sgn, baseY + 0.055 * flip, 0.195);
                opts = {
                  d1: [0.42 * sgn * flip, 0.56, 0.72],
                  d2: [0.40 * flip * sgn, 0.86, 0.28],
                  preset: 'splay_wide',
                  elbowSpread: 0.56,
                  elbowDown: -0.54,
                  deskClearance: deskClr,
                  hl: 0.022,
                };
                break;
              }
              case 'dunhuang_pipa_back': {
                // Authentic Dunhuang Flying Apsara Behind-Neck Rebound Pipa (`反弹琵琶`):
                if (world?.joints) world.joints.armOverrides[side] = { ...(world.joints.armOverrides[side] || {}), shoulderMaxRetroDeg: 64 };
                const breathe = Math.sin(u * Math.PI * 3.2) * 0.045;
                target = bodyLocalToWorld(world, rig, (0.175 + 0.03 * Math.cos(u * Math.PI * 3.2)) * sgn, 0.635 + breathe, -0.155);
                opts = {
                  d1: [-0.34 * sgn, 0.88, -0.32],
                  d2: [-0.55 * sgn, -0.22, -0.80],
                  preset: 'ok_sign',
                  elbowSpread: 0.82,
                  elbowDown: -0.16,
                  allowVogueFrame: true,
                  minChordRatio: 0.52,
                  deskClearance: deskClr,
                  hl: 0.020,
                };
                break;
              }
              case 'dunhuang_pipa_pluck': {
                // Right hand arches genuinely BEHIND right shoulder/nape (`lz = -0.168m`) with dynamic 16cm rebound strumming sweeps!
                if (world?.joints) world.joints.armOverrides[side] = { ...(world.joints.armOverrides[side] || {}), shoulderMaxRetroDeg: 64 };
                const pluck = Math.sin(u * Math.PI * 5.3);
                target = bodyLocalToWorld(world, rig, (0.225 + 0.075 * pluck) * sgn, 0.505 + 0.075 * pluck, -0.168);
                opts = {
                  d1: [-0.36 * sgn, 0.82, -0.44],
                  d2: [-0.45 * sgn, -0.25, -0.85],
                  preset: 'ok_sign',
                  elbowSpread: 0.82,
                  elbowDown: -0.24,
                  allowVogueFrame: true,
                  minChordRatio: 0.52,
                  deskClearance: deskClr,
                  hl: 0.016,
                };
                break;
              }
              case 'laser_rain_pendulum': {
                // High-energy Laser-Rain 86cm overhead-to-hip diagonal twin sword-finger slashes (`Δz = 7cm` layered)!
                const sw = beat;
                const layerZ = side === 'L' ? 0.322 : 0.248;
                const layerY = side === 'L' ? 0.395 : 0.285;
                target = bodyLocalToWorld(world, rig, 0.095 * sgn + 0.315 * sw, layerY + 0.255 * sw * sgn, layerZ);
                opts = {
                  d1: [0.62 * sw, 0.74, 0.24],
                  d2: [-sgn * 0.78, -0.20, 0.58],
                  preset: 'sword_finger',
                  elbowSpread: 0.54,
                  elbowDown: -0.62,
                  minChordRatio: 0.62,
                  deskClearance: deskClr,
                  hl: 0.014,
                };
                break;
              }
              case 'butterfly_fan_flutter': {
                // Jile Jingtu (极乐净土) Oiran wide figure-8 wrist-fan flip (`palm front <-> palm back` continuous 8-loop!)
                const ph = u * Math.PI * 2 * state.cycles;
                const flip = Math.sin(ph);
                const fig8 = Math.cos(ph);
                target = bodyLocalToWorld(world, rig, (0.255 + 0.095 * Math.abs(fig8)) * sgn, 0.375 + 0.085 * Math.sin(2 * ph), 0.245 + 0.045 * fig8);
                opts = {
                  d1: [0.46 * fig8 * sgn, 0.84, 0.28],
                  d2: [0.32 * flip * sgn, -0.16, 0.92 * flip],
                  preset: 'splay_wide',
                  elbowSpread: 0.58,
                  elbowDown: -0.60,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'zombie_thriller_claw': {
                // MJ Thriller Zombie Claws: wide 64cm Left <-> Right monster sweep with `dragon_claw`!
                const jerk = beatSnapWave(u * Math.PI * 2 * state.cycles, 2.0);
                const baseY = side === 'L' ? 0.415 : 0.315;
                const baseZ = side === 'L' ? 0.352 : 0.292;
                target = bodyLocalToWorld(world, rig, 0.115 * sgn + 0.285 * jerk, baseY + 0.055 * Math.abs(jerk), baseZ);
                opts = {
                  d1: [0.18 * jerk, -0.24, 0.95],
                  d2: [0, -0.95, -0.24],
                  preset: 'dragon_claw',
                  elbowSpread: 0.50,
                  elbowDown: -0.70,
                  deskClearance: deskClr,
                  hl: 0.020,
                };
                break;
              }
              case 'flower_spin': {
                const om = u * Math.PI * 6;
                const layerZ = side === 'L' ? 0.305 : 0.245;
                target = bodyLocalToWorld(world, rig, (0.255 + 0.055 * Math.cos(om)) * sgn, 0.335 + 0.048 * Math.sin(2 * om), layerZ);
                opts = {
                  d1: [-0.20 * Math.cos(om) * sgn, 0.94, 0.24],
                  d2: [Math.sin(om) * 0.70 * sgn, 0.15, Math.cos(om) * 0.70],
                  preset: 'splay_wide',
                  elbowSpread: 0.48,
                  elbowDown: -0.70,
                  deskClearance: deskClr,
                  hl: 0.024,
                };
                break;
              }
              case 'dorm_overhead_churn_pump': {
                const ph = u * Math.PI * 2 * state.cycles + (side === 'R' ? 0 : Math.PI);
                const lift01 = 0.5 + 0.5 * Math.sin(ph);
                const flareHook = (side === 'R' && u > 0.38 && u < 0.56) ? bell((u - 0.38) / 0.18) : 0;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.175 + 0.085 * flareHook) * sgn,
                  mix(0.33, 0.725, lift01) - 0.11 * flareHook,
                  mix(0.25, 0.175, lift01) + 0.05 * flareHook,
                );
                opts = {
                  d1: [0.06 * sgn, flareHook > 0.45 ? -0.35 : 0.95, flareHook > 0.45 ? 0.90 : 0.28],
                  d2: [0, flareHook > 0.45 ? -0.98 : -0.22, flareHook > 0.45 ? -0.18 : 0.96],
                  preset: flareHook > 0.45 ? 'cat_paw' : 'fist',
                  elbowSpread: 0.42 + 0.12 * flareHook,
                  elbowDown: -0.58,
                  deskClearance: deskClr,
                  hl: 0.020,
                };
                break;
              }
              case 'dorm_chest_speedbag_drop': {
                if (u < 0.58) {
                  const subU = u / 0.58;
                  const ph = subU * Math.PI * 6 + (side === 'R' ? 0 : Math.PI);
                  target = bodyLocalToWorld(
                    world,
                    rig,
                    0.145 * sgn,
                    0.285 + 0.060 * Math.sin(ph),
                    0.265 + 0.042 * Math.cos(ph),
                  );
                  opts = { d1: [0, 0.65, 0.75], d2: [-0.5 * sgn, -0.15, 0.85], preset: 'soft_fist', elbowSpread: 0.46, elbowDown: -0.74, deskClearance: deskClr, hl: 0.020 };
                } else {
                  const dipU = (u - 0.58) / 0.42;
                  const downK = quintic(Math.min(1, dipU * 1.45));
                  const crossSweep = dipU > 0.58 ? quintic((dipU - 0.58) / 0.42) : 0;
                  target = bodyLocalToWorld(
                    world,
                    rig,
                    mix(0.195, 0.105, crossSweep) * sgn,
                    mix(0.26, 0.02 + 0.09 * crossSweep, downK),
                    mix(0.25, 0.21 + 0.07 * crossSweep, downK),
                  );
                  opts = { d1: [-0.18 * sgn, -0.70, 0.68], d2: [-0.75 * sgn, -0.55, 0.35], preset: 'soft_fist', elbowSpread: 0.44, elbowDown: -0.78, deskClearance: deskClr, hl: 0.022 };
                }
                break;
              }
              case 'dorm_sky_double_wave': {
                const ph = u * Math.PI * 2 * state.cycles;
                const pump = Math.sin(ph + (side === 'R' ? 0.18 : -0.18));
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.205 + 0.045 * Math.cos(ph)) * sgn,
                  0.685 + 0.068 * pump,
                  0.185 + 0.045 * Math.max(0, -pump),
                );
                opts = {
                  d1: [0.10 * sgn, 0.88, 0.46],
                  d2: [-0.30 * sgn, -0.35, 0.88],
                  preset: pump > -0.1 ? 'open_palm' : 'soft_fist',
                  elbowSpread: 0.44,
                  elbowDown: -0.56,
                  deskClearance: deskClr,
                  hl: 0.022,
                };
                break;
              }
              case 'dorm_face_clap_gather': {
                const gatherK = u > 0.38 ? quintic((u - 0.38) / 0.62) : 0;
                const stagY = side === 'R' ? 0.335 : 0.255;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(0.160, 0.072, gatherK) * sgn,
                  mix(stagY, 0.385, gatherK),
                  mix(0.255, 0.290, gatherK),
                );
                opts = {
                  d1: [-0.18 * sgn, 0.86, 0.46],
                  d2: [-0.85 * sgn, -0.15, 0.50],
                  preset: gatherK > 0.45 ? 'open_palm' : 'soft_fist',
                  elbowSpread: 0.46,
                  elbowDown: -0.72,
                  deskClearance: deskClr,
                  hl: 0.022,
                };
                break;
              }
              case 'dorm_laugh_high_pump': {
                const ph = u * Math.PI * 2 * state.cycles;
                target = bodyLocalToWorld(world, rig, 0.185 * sgn, 0.705 + 0.045 * Math.sin(ph), 0.175);
                opts = { d1: [0.10 * sgn, 0.95, 0.28], d2: [0, -0.28, 0.96], preset: 'fist', elbowSpread: 0.44, elbowDown: -0.56, deskClearance: deskClr, hl: 0.020 };
                break;
              }
              case 'dorm_laugh_waist_sweep': {
                const ph = u * Math.PI * 2 * state.cycles;
                const sw = Math.sin(ph);
                target = bodyLocalToWorld(world, rig, (0.125 + 0.125 * sw) * sgn, 0.205 + 0.030 * Math.abs(sw), 0.275);
                opts = { d1: [-0.68 * sgn, 0.16, 0.71], d2: [0, -0.96, 0.24], preset: 'open_palm', elbowSpread: 0.48, elbowDown: -0.74, deskClearance: deskClr, hl: 0.022 };
                break;
              }
              case 'dorm_shy_head_cover': {
                if (u < 0.22) {
                  target = bodyLocalToWorld(world, rig, 0.205 * sgn, -0.03, 0.055);
                  opts = { d1: [0.06 * sgn, -0.95, 0.28], d2: [-0.95 * sgn, -0.08, 0.28], preset: 'relaxed', elbowSpread: 0.36, elbowDown: -0.84, deskClearance: deskClr, hl: 0.028 };
                } else {
                  const hideK = bell((u - 0.22) / 0.78, 0.65);
                  const downPt = bodyLocalToWorld(world, rig, 0.205 * sgn, -0.03, 0.055);
                  const headCrownPt = bodyLocalToWorld(world, rig, 0.185 * sgn, 0.595, 0.115);
                  target = downPt.lerp(headCrownPt, hideK);
                  target.add(bodyDirToWorld(world, 0.08 * sgn, 0, 1.0).multiplyScalar(0.14 * Math.sin(Math.PI * hideK)));
                  opts = { d1: [-0.45 * sgn, 0.82, 0.35], d2: [-0.85 * sgn, -0.35, 0.35], preset: 'open_palm', elbowSpread: 0.56, elbowDown: -0.48, minChordRatio: 0.48, deskClearance: deskClr, hl: 0.024 };
                }
                break;
              }
              case 'takarajima_diag_cheer_high': {
                const pulse = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, (0.325 + 0.030 * pulse) * sgn, 0.675 + 0.042 * pulse, 0.195);
                opts = { d1: [0.54 * sgn, 0.82, 0.18], d2: [0, -0.25, 0.96], preset: 'soft_fist', elbowSpread: 0.46, elbowDown: -0.54, minChordRatio: 0.80, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'takarajima_diag_cheer_low': {
                const pulse = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, (0.305 - 0.025 * pulse) * sgn, 0.045 - 0.030 * pulse, 0.195);
                opts = { d1: [0.52 * sgn, -0.78, 0.32], d2: [-0.65 * sgn, -0.65, 0.38], preset: 'soft_fist', elbowSpread: 0.44, elbowDown: -0.78, minChordRatio: 0.76, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'takarajima_parallel_slash_L': {
                // Authentic Sakanaction 《新宝岛》 MV: BOTH STRAIGHT arms pump TOGETHER along parallel 45° up-left cheerleader diagonal!
                const pump = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * state.cycles);
                if (side === 'L') {
                  target = bodyLocalToWorld(world, rig, mix(0.26, 0.435, pump), mix(0.50, 0.725, pump), 0.175);
                  opts = { d1: [0.60, 0.78, 0.18], d2: [0, -0.25, 0.96], preset: 'fist', elbowSpread: 0.44, elbowDown: -0.48, minChordRatio: 0.92, deskClearance: deskClr, hl: 0.015 };
                } else {
                  target = bodyLocalToWorld(world, rig, mix(0.02, 0.205, pump), mix(0.32, 0.515, pump), 0.265);
                  opts = { d1: [0.60, 0.78, 0.18], d2: [0, -0.25, 0.96], preset: 'fist', elbowSpread: 0.28, elbowDown: -0.68, minChordRatio: 0.86, deskClearance: deskClr, hl: 0.015 };
                }
                break;
              }
              case 'takarajima_parallel_slash_R': {
                const pump = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * state.cycles);
                if (side === 'R') {
                  target = bodyLocalToWorld(world, rig, mix(-0.26, -0.435, pump), mix(0.50, 0.725, pump), 0.175);
                  opts = { d1: [-0.60, 0.78, 0.18], d2: [0, -0.25, 0.96], preset: 'fist', elbowSpread: 0.44, elbowDown: -0.48, minChordRatio: 0.92, deskClearance: deskClr, hl: 0.015 };
                } else {
                  target = bodyLocalToWorld(world, rig, mix(-0.02, -0.205, pump), mix(0.32, 0.515, pump), 0.265);
                  opts = { d1: [-0.60, 0.78, 0.18], d2: [0, -0.25, 0.96], preset: 'fist', elbowSpread: 0.28, elbowDown: -0.68, minChordRatio: 0.86, deskClearance: deskClr, hl: 0.015 };
                }
                break;
              }
              case 'mengnan_c_debut_v_reveal': {
                // IconX 猛男版《新宝岛》C位经典出场 (`00:26–00:29`): Double-V framed/crossed in front of face -> sharp drum-beat whip wide open revealing deadpan stare!
                const openK = u < 0.44 ? 0 : quintic((u - 0.44) / 0.56);
                const layerZ = side === 'L' ? 0.338 : 0.228;
                const layerY = side === 'L' ? 0.512 : 0.432;
                target = bodyLocalToWorld(
                  world, rig,
                  mix(0.022, 0.345, openK) * sgn,
                  mix(layerY, 0.395, openK),
                  mix(layerZ, 0.215, openK),
                );
                opts = {
                  d1: [mix(-0.28, 0.62, openK) * sgn, 0.82, 0.34],
                  d2: [0, -0.22, 0.97],
                  preset: 'v_peace',
                  elbowSpread: 0.52,
                  elbowDown: -0.60,
                  deskClearance: deskClr,
                  hl: 0.016,
                };
                break;
              }
              case 'mengnan_belly_pump_elbows': {
                const ph = u * Math.PI * 2 * state.cycles;
                const thrust = Math.sin(ph);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.245 + 0.070 * Math.abs(thrust)) * sgn,
                  0.225 + 0.105 * thrust,
                  0.215 + 0.075 * Math.max(0, -thrust),
                );
                opts = { d1: [-0.32 * sgn, 0.22, 0.92], d2: [-0.65 * sgn, -0.72, 0.22], preset: 'soft_fist', elbowSpread: 0.62, elbowDown: -0.58, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'mengnan_row_chest_punch': {
                // Synchronized diagonal rowing punches with 6cm vertical & 5.5cm depth layering so L & R forearms never collide!
                const om = u * Math.PI * 2 * state.cycles;
                const row = Math.sin(om);
                const pull = Math.cos(om);
                const lx = 0.115 * sgn + 0.245 * row;
                const stagY = side === 'L' ? 0.032 : -0.032;
                const stagZ = side === 'L' ? 0.030 : -0.030;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  lx,
                  0.325 + stagY + 0.095 * pull,
                  0.275 + stagZ + 0.075 * Math.max(0, pull),
                );
                opts = { d1: [0.40 * row, 0.32, 0.86], d2: [0, -0.94, 0.34], preset: 'soft_fist', elbowSpread: 0.56, elbowDown: -0.66, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'mengnan_overhead_wind_sway': {
                // 猛男版《新宝岛》00:35.5–00:38.0 (M88 B1): BOTH arms raised high overhead in parallel soft curves
                // swaying left-and-right in unison (`双臂举过头顶随风左右摇摆`, soft wrists)!
                const riseK = u < 0.20 ? quintic(u / 0.20) : 1;
                const om = u * Math.PI * 2 * state.cycles;
                const sway = Math.sin(om);
                const softBob = Math.cos(om * 2);
                const prepPt = bodyLocalToWorld(world, rig, 0.20 * sgn, 0.24, 0.18);
                const skySwayPt = bodyLocalToWorld(
                  world,
                  rig,
                  0.195 * sgn + 0.135 * sway,
                  0.715 + 0.024 * softBob,
                  0.125,
                );
                target = prepPt.lerp(skySwayPt, riseK);
                opts = {
                  d1: [-0.26 * sway, 0.93, 0.22],
                  d2: [-0.18 * sgn, -0.22, 0.95],
                  preset: 'open_palm',
                  elbowSpread: 0.72,
                  elbowDown: -0.18,
                  minChordRatio: mix(0.54, 0.74, riseK),
                  maxChordRatio: 0.91,
                  deskClearance: deskClr,
                  hl: 0.020,
                };
                break;
              }
              case 'mengnan_xianren_side_point': {
                // Authentic IconX 《新宝岛》「仙人指路」 (`00:57`): horizontal/slight-upward straight lateral sword-finger point during deep side lunge!
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.85), { ant: 0.08, over: 0.06 }), 0, 1.06);
                const pulse = Math.sin(u * Math.PI * 2 * state.cycles) * 0.022;
                const coilPt = bodyLocalToWorld(world, rig, 0.12 * sgn, 0.32, 0.25);
                const extPt = bodyLocalToWorld(world, rig, (0.435 + pulse) * sgn, 0.445 + pulse, 0.155);
                target = coilPt.lerp(extPt, Math.min(1, snap));
                opts = {
                  d1: [0.95 * sgn, 0.16, 0.24],
                  d2: [0, -0.25, 0.96],
                  preset: 'sword_finger',
                  elbowSpread: 0.42,
                  elbowDown: -0.56,
                  minChordRatio: mix(0.54, 0.90, Math.min(1, snap)),
                  deskClearance: deskClr,
                  hl: 0.020,
                };
                break;
              }
              case 'mengnan_sumo_alt_arm': {
                // 猛男版《新宝岛》00:38.5–00:41.0「仙人指路 / 狒狒挠头 / 猩猩摸头」:
                //   u in [0.0, 0.5): Side A (pelvis lunges right `rootPos.x < 0`):
                //     - Left arm (L) stretches STRAIGHT OUT laterally (+0.54, 0.34, 0.06), ~12° above horizontal, open_palm
                //     - Right arm (R) curves in rounded overhead C-arc over crown, palm DOWN patting head twice!
                //   u in [0.5, 1.0]: Side B (pelvis lunges left `rootPos.x > 0`):
                //     - Both arms sweep through upward overhead arc (`arcOut`) to MIRROR:
                //     - Right arm (R) stretches STRAIGHT OUT laterally (-0.54, 0.34, 0.06)
                //     - Left arm (L) curves in rounded overhead C-arc over crown, palm DOWN patting head twice!
                const isSideB = u >= 0.5;
                const subU = isSideB ? (u - 0.5) * 2 : u * 2;
                const swapW = isSideB ? quintic(Math.min(1, subU / 0.34)) : 0; // 0 = Side A, 1 = Side B
                const pat = Math.sin(subU * Math.PI * 4);
                const doublePulse = Math.pow(Math.sin(subU * Math.PI * 2), 2);

                const headNode = rig.nb('head');
                const headPos = headNode
                  ? headNode.getWorldPosition(new V3())
                  : bodyLocalToWorld(world, rig, 0, 0.54, 0.02);

                const straightPt = bodyLocalToWorld(world, rig, 0.54 * sgn, 0.34 + 0.015 * pat, 0.06);
                const crownPt = headPos.clone().add(
                  bodyDirToWorld(
                    world,
                    0.022 * sgn - 0.035 * sgn * pat,
                    0.218 - 0.012 * doublePulse,
                    0.030,
                  ),
                );

                // For L (`sgn = +1`): Side A (swapW=0) -> straightPt; Side B (swapW=1) -> crownPt
                // For R (`sgn = -1`): Side A (swapW=0) -> crownPt; Side B (swapW=1) -> straightPt
                const crownBlend = side === 'L' ? swapW : (1 - swapW);
                target = straightPt.clone().lerp(crownPt, crownBlend);
                // Smooth overhead arc during swap so arms never fold acutely or clip skull/hairpin!
                const swapArc = Math.sin(Math.PI * swapW);
                if (swapArc > 0.01) {
                  target.add(bodyDirToWorld(world, 0.065 * sgn, 0.145, 0.065).multiplyScalar(swapArc));
                }

                const d1Straight = [0.95 * sgn, 0.22, 0.14];
                const d2Straight = [0.06 * sgn, -0.84, 0.54];
                const d1Crown = [-0.88 * sgn, -0.25, 0.18];
                const d2Crown = [-0.22 * sgn, -0.94, -0.16];
                opts = {
                  d1: [
                    mix(d1Straight[0], d1Crown[0], crownBlend),
                    mix(d1Straight[1], d1Crown[1], crownBlend),
                    mix(d1Straight[2], d1Crown[2], crownBlend),
                  ],
                  d2: [
                    mix(d2Straight[0], d2Crown[0], crownBlend),
                    mix(d2Straight[1], d2Crown[1], crownBlend),
                    mix(d2Straight[2], d2Crown[2], crownBlend),
                  ],
                  preset: 'open_palm',
                  elbowSpread: mix(0.68, 0.96, crownBlend),
                  elbowDown: mix(-0.55, 0.24, crownBlend),
                  minChordRatio: mix(0.90, 0.56, crownBlend),
                  maxChordRatio: 0.96,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                state._crownBlend = crownBlend;
                break;
              }
              case 'mengnan_xianren_sky_point':
              case 'mengnan_baboon_rib_scratch': {
                // Authentic IconX《猛男版新宝岛》「仙人指路」侧向微扬笔直伸展臂 (~12° above horizontal, open_palm)!
                const pat = Math.sin(u * Math.PI * 2 * state.cycles * 2);
                target = bodyLocalToWorld(world, rig, 0.54 * sgn, 0.34 + 0.015 * pat, 0.06);
                opts = {
                  d1: [0.95 * sgn, 0.22, 0.14],
                  d2: [0.06 * sgn, -0.84, 0.54],
                  preset: 'open_palm',
                  elbowSpread: 0.68,
                  elbowDown: -0.55,
                  minChordRatio: 0.90,
                  maxChordRatio: 0.96,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'mengnan_baboon_head_scratch': {
                // Authentic IconX《猛男版新宝岛》「猩猩摸头 / 狒狒挠头」头顶大圆弧 C 字摸头顶!
                const subPh = u * Math.PI * 2 * state.cycles * 2;
                const pat = Math.sin(subPh);
                const doublePulse = Math.pow(Math.sin(subPh * 0.5), 2);
                const headNode = rig.nb('head');
                const headPos = headNode
                  ? headNode.getWorldPosition(new V3())
                  : bodyLocalToWorld(world, rig, 0, 0.54, 0.02);
                target = headPos.clone().add(
                  bodyDirToWorld(
                    world,
                    0.022 * sgn - 0.035 * sgn * pat,
                    0.218 - 0.012 * doublePulse,
                    0.030,
                  ),
                );
                opts = {
                  d1: [-0.88 * sgn, -0.25, 0.18],
                  d2: [-0.22 * sgn, -0.94, -0.16],
                  preset: 'open_palm',
                  elbowSpread: 0.96,
                  elbowDown: 0.24,
                  minChordRatio: 0.56,
                  maxChordRatio: 0.92,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'mengnan_qinwang_aoe_sweep': {
                // Authentic IconX 《新宝岛》「秦王扫六合」: crossed-chest wind-up -> massive shoulder-level (`dy = 0.432m`) 180° horizontal outward double-arm cleave!
                const cyc = (u * state.cycles) % 1;
                const cleave = cyc < 0.26 ? -quintic(cyc / 0.26) * 0.35 : quintic((cyc - 0.26) / 0.74);
                const open01 = Math.max(0, cleave);
                const stagY = side === 'L' ? 0.036 : -0.036;
                const stagZ = side === 'L' ? 0.034 : -0.034;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(0.05, 0.435, open01) * sgn + (cleave < 0 ? 0.12 * cleave * sgn : 0),
                  mix(0.355 + stagY, 0.432, open01),
                  mix(0.295 + stagZ, 0.145, open01),
                );
                opts = {
                  d1: [mix(-0.42, 0.94, open01) * sgn, 0.04, mix(0.90, 0.32, open01)],
                  d2: [0, -0.98, 0.18],
                  preset: open01 > 0.20 ? 'vogue_blade' : 'fist',
                  elbowSpread: 0.58,
                  elbowDown: -0.52,
                  minChordRatio: mix(0.52, 0.88, open01),
                  deskClearance: deskClr,
                  hl: 0.015,
                };
                break;
              }
              case 'mengnan_tornado_windmill_arm': {
                // 龙卷风摧毁停车场: wide symmetric/asymmetric hurricane blades during high-knee 360° whip spin!
                const om = u * Math.PI * 4;
                if (side === 'L') {
                  target = bodyLocalToWorld(world, rig, 0.295 + 0.055 * Math.cos(om), 0.645 + 0.075 * Math.sin(om), 0.205);
                  opts = { d1: [0.40, 0.86, 0.28], d2: [0, -0.28, 0.96], preset: 'splay_wide', elbowSpread: 0.50, elbowDown: -0.52, minChordRatio: 0.76, deskClearance: deskClr, hl: 0.018 };
                } else {
                  target = bodyLocalToWorld(world, rig, -0.365, 0.365 + 0.125 * Math.cos(om), 0.225 + 0.055 * Math.sin(om));
                  opts = { d1: [-0.86, 0.18, 0.46], d2: [0, -0.96, 0.24], preset: 'splay_wide', elbowSpread: 0.56, elbowDown: -0.60, minChordRatio: 0.76, deskClearance: deskClr, hl: 0.018 };
                }
                break;
              }
              case 'mengnan_thankyou_heart': {
                // 破亿猛男正面致谢双手合拢比心 (`🫶` connected two-hand heart dead-center in front of chest `lx = ±0.042m`!)
                const gatherK = u < 0.28 ? quintic(u / 0.28) : 1;
                const pulse = Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(0.32, 0.042, gatherK) * sgn,
                  mix(0.20, 0.345 + 0.028 * pulse, gatherK),
                  mix(0.20, 0.305, gatherK),
                );
                opts = { d1: [-0.42 * sgn, 0.84, 0.34], d2: [-0.88 * sgn, -0.36, 0.30], preset: 'cheek_heart', elbowSpread: 0.54, elbowDown: -0.66, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'fn_default_barrel_roll': {
                // Fortnite Default Dance B1 (`KCMUKUzDdSs`): true centered palm-to-palm clap (`lx = ±0.024m`) -> rapid chest-front forearm barrel roll!
                if (u < 0.28) {
                  const clapK = bell(u / 0.28, 0.75);
                  target = bodyLocalToWorld(world, rig, mix(0.245, 0.024, clapK) * sgn, mix(0.30, 0.345, clapK), 0.305);
                  opts = { d1: [-0.08 * sgn, 0.90, 0.42], d2: [-0.96 * sgn, 0, 0.26], preset: 'vogue_blade', elbowSpread: 0.52, elbowDown: -0.68, deskClearance: deskClr, hl: 0.012 };
                } else {
                  const subU = (u - 0.28) / 0.72;
                  const om = subU * Math.PI * 4 * state.cycles + (side === 'L' ? 0 : Math.PI);
                  target = bodyLocalToWorld(
                    world,
                    rig,
                    (0.135 + 0.035 * Math.cos(om)) * sgn,
                    0.335 + 0.115 * Math.cos(om),
                    0.285 + 0.105 * Math.sin(om),
                  );
                  opts = { d1: [-0.82 * sgn, 0.16, 0.55], d2: [0, -0.96, 0.24], preset: 'fist', elbowSpread: 0.58, elbowDown: -0.62, deskClearance: deskClr, hl: 0.015 };
                }
                break;
              }
              case 'fn_default_cross_arms': {
                // Fortnite Default Dance B2: authentic crossed-forearm B-boy shoulder/chest lock (`cx = ∓0.102m` with layered `cy/cz` for >=2.5cm forearm clearance!)
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 2.1), { ant: 0.08, over: 0.06 }), -0.05, 1.06);
                const cx = side === 'L' ? -0.102 : 0.102;
                const cy = side === 'L' ? 0.370 : 0.240;
                const cz = side === 'L' ? 0.328 : 0.224;
                target = bodyLocalToWorld(world, rig, mix(0.27 * sgn, cx, Math.max(0, snap)), cy, cz);
                opts = {
                  d1: [-0.78 * sgn, 0.52, 0.34],
                  d2: [0, -0.25, -0.96],
                  preset: 'soft_fist',
                  elbowSpread: 0.58,
                  elbowDown: -0.64,
                  minChordRatio: 0.48,
                  deskClearance: deskClr,
                  hl: 0.016,
                };
                break;
              }
              case 'fn_default_point_clap': {
                // Fortnite Default Dance B3: crisp chest-height finger-gun point (`dy = 0.345m` well below face!) -> centered chest clap!
                if (u < 0.62) {
                  const pU = u / 0.62;
                  const snap = quintic(Math.min(1, pU * 1.95));
                  if (side === 'R') {
                    target = bodyLocalToWorld(world, rig, mix(-0.14, -0.105, snap), mix(0.24, 0.345, snap), mix(0.24, 0.425, snap));
                    opts = { d1: [0.02, 0.06, 0.998], d2: [0.88, -0.46, 0.10], preset: 'num_1', elbowSpread: 0.48, elbowDown: -0.68, minChordRatio: mix(0.52, 0.88, snap), deskClearance: deskClr, hl: 0.015 };
                  } else {
                    target = bodyLocalToWorld(world, rig, 0.225, 0.125, 0.145);
                    opts = { d1: [-0.28, -0.78, 0.55], d2: [-0.88, -0.25, 0.36], preset: 'fist', elbowSpread: 0.54, elbowDown: -0.66, deskClearance: deskClr, hl: 0.018 };
                  }
                } else {
                  const clapU = (u - 0.62) / 0.38;
                  const clapK = quintic(Math.min(1, clapU * 1.85));
                  target = bodyLocalToWorld(world, rig, mix(0.24, 0.024, clapK) * sgn, 0.315, 0.305);
                  opts = { d1: [-0.08 * sgn, 0.90, 0.42], d2: [-0.96 * sgn, 0, 0.26], preset: 'vogue_blade', elbowSpread: 0.52, elbowDown: -0.70, deskClearance: deskClr, hl: 0.014 };
                }
                break;
              }
              case 'fn_floss_arm_sweep': {
                // TRUE Parallel In-Phase Straight-Arm Backpack-Kid / Fortnite Floss (`PCEfOLHZ8-g`):
                // BOTH straight arms (`minChordRatio: 0.93`, `ly = 0.018m` low at hip/upper-thigh height -> `intElb >= 146°`!)
                // whip TOGETHER in parallel across the entire 68cm hip width (`frontLx = sweep * 0.285 + 0.088 * sgn`),
                // with the outer trailing arm tucking behind its own glute (`lz = -0.195m`) while the leading arm straddles across the front (`lz = +0.228m`)!
                const ph = u * Math.PI * 2 * state.cycles;
                const sweep = -Math.sin(ph);
                const ownSide = sweep * sgn; // +1 when BOTH parallel arms arrive at this arm's outer hip!
                const cycIdx = Math.floor((ph + Math.PI * 0.5) / Math.PI);
                const allowBehind = (cycIdx % 3) !== 2 ? 1.0 : 0.0;
                const rawBehind = clamp((ownSide - 0.22) / 0.65, 0, 1);
                const backW = rawBehind * rawBehind * (3 - 2 * rawBehind) * allowBehind;
                const wrapArc = 4.0 * backW * (1.0 - backW);

                // Parallel twin-rope pair (`frontLx` keeps inner crossing hand >= -0.045*sgn while hips thrust ±0.16m opposite -> 70cm visual Floss crossover with ZERO ribcage penetration!)
                const frontLx = sweep * 0.215 + 0.155 * sgn;
                const crossK = clamp((0.15 - frontLx * sgn) / 0.24, 0, 1);
                const frontLz = 0.245 + 0.095 * crossK;
                const behindLx = (0.235 + 0.085 * ownSide) * sgn;
                const lx = mix(frontLx, behindLx, backW) + 0.085 * wrapArc * sgn;
                const lz = mix(frontLz, -0.215, backW);
                const ly = 0.072 + 0.028 * Math.abs(sweep) + 0.024 * wrapArc;

                P[side === 'L' ? 'shL' : 'shR'].y += 0.065 * crossK * (1 - backW);
                target = bodyLocalToWorld(world, rig, lx, ly, lz);
                opts = {
                  d1: [0.30 * sweep, -0.92, mix(0.20, -0.20, backW)],
                  d2: [-0.65 * sgn, -0.18, mix(0.74, -0.58, backW)],
                  preset: 'fist',
                  elbowSpread: mix(0.42, 0.46, backW),
                  elbowDown: mix(-0.52, -0.82, backW),
                  poleZ: mix(0.48, -0.58, backW),
                  minChordRatio: 0.84,
                  maxChordRatio: 0.965,
                  deskClearance: deskClr,
                  hl: 0.009,
                };
                break;
              }
              case 'fn_orange_clap_flick': {
                // Fortnite Orange Justice B1 (`5_aPjSGRfnY`): rapid alternating cross-chest / low-side forearm chops (`Δz = 7cm` layered)!
                const ph = u * Math.PI * 2 * state.cycles;
                const chop = Math.sin(ph);
                const cross01 = side === 'L' ? (0.5 + 0.5 * chop) : (0.5 - 0.5 * chop);
                const layerZ = side === 'L' ? 0.305 : 0.238;
                const layerY = side === 'L' ? 0.355 : 0.285;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(0.325, -0.045, cross01) * sgn,
                  mix(0.155, layerY, cross01),
                  mix(0.195, layerZ, cross01),
                );
                opts = {
                  d1: [mix(0.55, -0.68, cross01) * sgn, mix(-0.62, 0.48, cross01), 0.52],
                  d2: [-0.78 * sgn, -0.22, 0.58],
                  preset: cross01 < 0.35 ? 'splay_wide' : 'open_palm',
                  elbowSpread: 0.52,
                  elbowDown: -0.68,
                  deskClearance: deskClr,
                  hl: 0.015,
                };
                break;
              }
              case 'fn_orange_alternating_whip': {
                // Fortnite Orange Justice B2 (`5_aPjSGRfnY`): low wide open sweep -> double overhead open-palm bounce -> crisp overhead clap!
                const cyc = (u * state.cycles) % 1;
                let lx, ly, lz;
                if (cyc < 0.36) {
                  // Wide low-to-high outer sweep
                  const k = quintic(cyc / 0.36);
                  lx = mix(0.335, 0.215, k) * sgn;
                  ly = mix(0.065, 0.695, k);
                  lz = mix(0.225, 0.195, k);
                } else if (cyc < 0.72) {
                  // Double overhead open-palm groove pump
                  const pump = Math.sin(((cyc - 0.36) / 0.36) * Math.PI * 2);
                  lx = (0.215 + 0.045 * pump) * sgn;
                  ly = 0.685 + 0.045 * Math.abs(pump);
                  lz = 0.195;
                } else {
                  // True centered overhead palm-meeting clap (`lx = ±0.024m, ly = 0.735m`)!
                  const sub = (cyc - 0.72) / 0.28;
                  const clap = Math.pow(Math.sin(sub * Math.PI), 0.45);
                  lx = mix(0.215, 0.024, clap) * sgn;
                  ly = mix(0.665, 0.735, clap);
                  lz = 0.215;
                }
                target = bodyLocalToWorld(world, rig, lx, ly, lz);
                opts = {
                  d1: [0.16 * sgn, 0.94, 0.28],
                  d2: [-0.82 * sgn, -0.18, 0.54],
                  preset: 'splay_wide',
                  elbowSpread: 0.44,
                  elbowDown: -0.54,
                  minChordRatio: 0.56,
                  deskClearance: deskClr,
                  hl: 0.015,
                };
                break;
              }
              case 'fn_take_l_forehead': {
                // Fortnite Take the L (`PCEfOLHZ8-g`): RAZOR-VERTICAL UPRIGHT "L" (`l_loser`) centered above forehead (`y = +0.128m, z = +0.182m`)!
                // Right elbow drops naturally outward-downward (`elbowSpread: 0.46, elbowDown: -0.66`) so the forearm points upward (+68°),
                // letting the index finger stand 100% VERTICAL (90° upright "L", never tilted sideways!) with BOTH eyes & eyebrows 100% clear below!
                if (world?.joints) {
                  world.joints.armOverrides[side] = { ...(world.joints.armOverrides[side] || {}), wristMaxSwingDeg: 70 };
                }
                const riseK = (state.cycles >= 3 && u < 0.14) ? quintic(u / 0.14) : (u > 0.90 ? 1 - quintic((u - 0.90) / 0.10) : 1);
                const bob = Math.sin(u * Math.PI * 4 * state.cycles);
                const sway = Math.sin(u * Math.PI * 2 * state.cycles);
                const lowPrep = bodyLocalToWorld(world, rig, -0.315, 0.32, 0.225);
                const foreheadPt = rig.headWorld(new V3(-0.107 + 0.006 * sway, 0.138 + 0.006 * bob, 0.176));
                target = lowPrep.lerp(foreheadPt, riseK);
                opts = {
                  d1: new V3(0.0, 1.0, 0.04),
                  d2: rig.nb('head') ? new V3(0, 0, 1).applyQuaternion(rig.nb('head').getWorldQuaternion(new THREE.Quaternion())) : [0, 0, 1],
                  preset: 'l_loser',
                  elbowSpread: 0.74,
                  elbowDown: -0.36,
                  allowVogueFrame: true,
                  minChordRatio: 0.48,
                  deskClearance: deskClr,
                  hl: 0.014,
                };
                break;
              }
              case 'fn_griddy_swing_back': {
                // Fortnite Get Griddy B1 (`BRGvhN7ndrw`): loose synchronized backward ski-swing (`lz = -0.165m, lx = ±0.255m` outside hips) -> forward whip!
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                const t01 = 0.5 + 0.5 * sw;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.255 - 0.035 * t01) * sgn,
                  mix(0.010, 0.325, t01),
                  mix(-0.165, 0.355, t01),
                );
                opts = {
                  d1: [0.10 * sgn, mix(-0.84, 0.52, t01), mix(-0.42, 0.84, t01)],
                  d2: [-0.78 * sgn, -0.52, 0.32],
                  preset: 'open_palm',
                  elbowSpread: 0.44,
                  elbowDown: -0.76,
                  minChordRatio: 0.62,
                  deskClearance: deskClr,
                  hl: 0.016,
                };
                break;
              }
              case 'fn_griddy_eye_goggles': {
                // Fortnite Get Griddy B2 (`BRGvhN7ndrw`): symmetrical outer-temple `goggle_ok` hands (`x = ±0.132m, y = +0.038m, z = +0.168m` in `headWorld`)
                // with 3 extended fingers fanning UP-AND-OUTWARD (`d1 = [+0.42*sgn, +0.89, +0.14]`) and `O`-rings projecting medially around her WIDE-OPEN PUPILS!
                if (world?.joints) {
                  world.joints.armOverrides[side] = { ...(world.joints.armOverrides[side] || {}), wristMaxSwingDeg: 64 };
                }
                const bob = Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                const flickOut = u > 0.82 ? quintic((u - 0.82) / 0.18) : 0;
                const headNode = rig.nb('head');
                const headQ = headNode ? headNode.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
                // `rig.headWorld` places wrists symmetrically outside each temple at exact eye level (`y = 0.034m, x = ±0.126m, z = 0.168m`) so both closed O-rings frame her wide-open pupils!
                const gogglePt = rig.headWorld(new V3(0.128 * sgn, 0.045 + 0.005 * bob, 0.158));
                const throwPt = bodyLocalToWorld(world, rig, 0.345 * sgn, 0.225, 0.265);
                target = gogglePt.lerp(throwPt, flickOut);
                const gD1 = new V3(0.32 * sgn, 0.93, 0.14).normalize().applyQuaternion(headQ);
                const gD2 = new V3(-0.93 * sgn, 0.32, 0.16).normalize().applyQuaternion(headQ);
                opts = {
                  d1: flickOut > 0.4 ? [0.55 * sgn, -0.35, 0.38] : gD1,
                  d2: flickOut > 0.4 ? [0, -0.18, 0.98] : gD2,
                  preset: flickOut > 0.45 ? 'splay_wide' : 'goggle_ok',
                  elbowSpread: 0.56,
                  elbowDown: -0.58,
                  allowFaceSurface: true,
                  allowVogueFrame: true,
                  minChordRatio: 0.48,
                  deskClearance: deskClr,
                  hl: 0.014,
                };
                break;
              }
              case 'fn_hype_hammer_pump': {
                // Fortnite Hype / Shoot Dance: full 67cm overhead-to-knee hammer fist slam routed cleanly outside kicking right knee (`lx = -0.238m`)!
                const slam = 0.5 - 0.5 * Math.cos(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, mix(0.215, 0.238, slam) * sgn, mix(0.695, 0.032, slam), mix(0.185, 0.305, slam));
                opts = {
                  d1: [0.08 * sgn, mix(0.92, -0.82, slam), 0.56],
                  d2: [-0.85 * sgn, -0.15, 0.50],
                  preset: 'fist',
                  elbowSpread: 0.46,
                  elbowDown: -0.68,
                  minChordRatio: mix(0.54, 0.80, slam),
                  deskClearance: deskClr,
                  hl: 0.014,
                };
                break;
              }
              case 'fn_hype_counter_pump': {
                // Fortnite Hype left waist/rib guard fist pumping rhythmically in counter-phase
                const slam = 0.5 - 0.5 * Math.cos(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, (0.215 + 0.035 * slam) * sgn, mix(0.195, 0.345, slam), mix(0.195, 0.255, slam));
                opts = { d1: [-0.30 * sgn, 0.52, 0.80], d2: [-0.75 * sgn, -0.55, 0.35], preset: 'fist', elbowSpread: 0.56, elbowDown: -0.66, minChordRatio: 0.48, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'fn_best_mates_rainbow': {
                // Best Mates (M97 spec): both arms as a parallel pair at chest-shoulder height, wiping wide left-right
                // with the elbows leading and the fingers pointing down
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                const arch = 1.0 - sw * sw;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  0.205 * sgn + 0.165 * sw,
                  0.255 + 0.056 * arch,
                  0.255,
                );
                opts = {
                  d1: [0.42 * sw, -0.82, 0.4],
                  d2: [0, -0.25, 0.96],
                  preset: 'soft_fist',
                  elbowSpread: 0.84,
                  elbowDown: 0.14,
                  minChordRatio: 0.72,
                  deskClearance: deskClr,
                  hl: 0.015,
                };
                break;
              }
              case 'fn_carlton_swing': {
                // Fresh / The Carlton (M98 spec): loose fists swung together as a pair at shoulder height, side to side
                // with the weight shift (both hands the same height, `dy = 0.40..0.45m`; a light stagger keeps them apart)
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                const stagY = side === 'L' ? 0.012 : -0.012;
                const stagZ = side === 'L' ? 0.034 : -0.034;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  0.125 * sgn + 0.335 * sw,
                  0.272 + stagY + 0.046 * Math.abs(sw),
                  0.265 + stagZ,
                );
                opts = {
                  d1: [0.48 * sw, 0.76, 0.44],
                  d2: [-0.45 * sgn, -0.36, 0.81],
                  preset: Math.abs(sw) > 0.72 ? 'ok_sign' : 'soft_fist',
                  elbowSpread: 0.52,
                  elbowDown: -0.68,
                  minChordRatio: 0.62,
                  deskClearance: deskClr,
                  hl: 0.015,
                };
                break;
              }
              case 'fn_billy_loose_swing': {
                // Authentic Billy Bounce (`mW3k1zpUj0E`): big 88cm loose rubbery alternating front-to-side forearm whips!
                const ph = u * Math.PI * 2 * state.cycles + (side === 'L' ? 0 : Math.PI);
                const s = Math.sin(ph);
                const c = Math.cos(ph);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.175 + 0.185 * c) * sgn,
                  0.245 + 0.255 * s,
                  0.225 + 0.145 * Math.max(0, s),
                );
                opts = {
                  d1: [0.24 * c * sgn, 0.68 * s, 0.68],
                  d2: [-0.65 * sgn, -0.68, 0.32],
                  preset: s > 0.1 ? 'open_palm' : 'soft_fist',
                  elbowSpread: 0.54,
                  elbowDown: -0.68,
                  minChordRatio: 0.50,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'fn_boogie_disco_point': {
                // Authentic Populotus Boogie Down (`LVmVxI3ql-c`): crisp ipsilateral hip-side coil -> high vertical disco sky-point (NEVER crossing chest midline -> zero chest clip!)
                const cyc = (u * state.cycles) % 1;
                const slash = cyc < 0.52 ? quintic(cyc / 0.52) : 1.0 - 0.16 * Math.sin(((cyc - 0.52) / 0.48) * Math.PI);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(0.165, 0.315, slash) * sgn,
                  mix(0.125, 0.725, slash),
                  mix(0.265, 0.195, slash),
                );
                opts = {
                  d1: [mix(0.15, 0.36, slash) * sgn, mix(-0.55, 0.90, slash), 0.36],
                  d2: [0, -0.26, 0.96],
                  preset: 'num_1',
                  elbowSpread: 0.46,
                  elbowDown: -0.56,
                  minChordRatio: mix(0.52, 0.86, slash),
                  deskClearance: deskClr,
                  hl: 0.016,
                };
                break;
              }
              case 'boogie_open_groove_arm': {
                // Populotus Boogie Down B3 finale: upbeat double-bounce open-arm disco celebration facing front!
                const pump = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, (0.295 + 0.055 * Math.abs(pump)) * sgn, 0.415 + 0.105 * pump, 0.245);
                opts = {
                  d1: [0.62 * sgn, 0.62 + 0.20 * pump, 0.46],
                  d2: [0, -0.28, 0.96],
                  preset: 'splay_wide',
                  elbowSpread: 0.54,
                  elbowDown: -0.62,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'fn_pony_lasso_whirl': {
                // Fortnite Ride the Pony: forward-shifted overhead cowboy lasso (`lz = 0.20 + 0.10*sin`, sleeve-safe pole, `humTw <= 48°`!)
                const om = u * Math.PI * 4 * state.cycles;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.215 + 0.115 * Math.cos(om)) * sgn,
                  0.685 + 0.042 * Math.sin(om),
                  0.205 + 0.105 * Math.sin(om),
                );
                opts = {
                  d1: [0.28 * Math.cos(om), 0.92, 0.28 + 0.22 * Math.sin(om)],
                  d2: [0, -0.25, 0.96],
                  preset: 'fist',
                  elbowSpread: 0.48,
                  elbowDown: -0.54,
                  minChordRatio: 0.54,
                  deskClearance: deskClr,
                  hl: 0.016,
                };
                break;
              }
              case 'fn_pony_rein_hold': {
                const bob = Math.abs(Math.sin(u * Math.PI * 4 * state.cycles));
                target = bodyLocalToWorld(world, rig, 0.085 * sgn, 0.265 + 0.105 * bob, 0.295 + 0.030 * bob);
                opts = { d1: [-0.32 * sgn, 0.20, 0.92], d2: [0, -0.96, 0.24], preset: 'fist', elbowSpread: 0.48, elbowDown: -0.72, minChordRatio: 0.48, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'fn_cossack_folded_arms': {
                // Russian Cossack Squat Kick tight horizontal chest-folded arms (`fist` tucked neatly to opposite elbow!)
                const snap = quintic(Math.min(1, u * 2.5));
                const cx = side === 'L' ? -0.088 : 0.088;
                const cy = side === 'L' ? 0.388 : 0.228;
                const cz = side === 'L' ? 0.352 : 0.214;
                target = bodyLocalToWorld(world, rig, mix(0.24 * sgn, cx, snap), cy, cz);
                opts = {
                  d1: [-0.98 * sgn, 0.04, 0.16],
                  d2: [0, -0.25, -0.96],
                  preset: 'fist',
                  elbowSpread: 0.68,
                  elbowDown: -0.52,
                  minChordRatio: 0.48,
                  deskClearance: deskClr,
                  hl: 0.014,
                };
                break;
              }
              case 'fn_crown_pillow_present': {
                const bow = bell(u, 0.72);
                target = bodyLocalToWorld(world, rig, 0.105 * sgn, 0.245 - 0.15 * bow, 0.38 + 0.10 * bow);
                opts = { d1: [-0.12 * sgn, 0.12, 0.98], d2: [0, 1, -0.12],
                  preset: 'open_palm', elbowSpread: 0.48, elbowDown: -0.76, hl: 0.025 };
                break;
              }
              case 'fn_crown_place_overhead': {
                // Fortnite Crowning Achievement B2: lifts Victory Crown WIDE around outer temples (`lx = ±0.165 -> ±0.125m`, NEVER blocking face!)
                // up above head crown (`dy = 0.715m`) and gently lowers it onto her head (`dy = 0.618m`)!
                let lx, ly, lz;
                if (u < 0.58) {
                  const k = quintic(u / 0.58);
                  const wideArc = Math.sin(Math.PI * k) * 0.055;
                  lx = (mix(0.115, 0.145, k) + wideArc) * sgn;
                  ly = mix(0.245, 0.755, k);
                  lz = mix(0.355, 0.165, k);
                } else {
                  const k = quintic((u - 0.58) / 0.42);
                  lx = mix(0.145, 0.128, k) * sgn;
                  ly = mix(0.755, 0.687, k);
                  lz = mix(0.165, 0.125, k);
                }
                target = bodyLocalToWorld(world, rig, lx, ly, lz);
                opts = {
                  d1: [-0.28 * sgn, 0.86, 0.42],
                  d2: [-0.88 * sgn, -0.32, 0.34],
                  preset: 'cup',
                  elbowSpread: 0.70,
                  elbowDown: -0.38,
                  allowVogueFrame: true,
                  minChordRatio: 0.52,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'fn_crown_one_finger': {
                const liftK = quintic(Math.min(1, u * 1.85));
                target = bodyLocalToWorld(world, rig, mix(0.22, 0.215, liftK) * sgn, mix(0.28, 0.675, liftK), 0.245);
                opts = {
                  d1: [0.04 * sgn, 0.98, 0.18],
                  d2: [0, -0.18, 0.98],
                  preset: 'num_1',
                  elbowSpread: 0.48,
                  elbowDown: -0.56,
                  minChordRatio: 0.74,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'fn_laugh_point_mock': {
                // Fortnite Laugh It Up B1: brief mouth chuckle (`u < 0.22`) -> points straight forward shaking violently at 7Hz!
                if (u < 0.22) {
                  const k = bell(u / 0.22, 0.7);
                  target = bodyLocalToWorld(world, rig, mix(-0.18, -0.065, k), mix(0.24, 0.445, k), mix(0.24, 0.265, k));
                  opts = { d1: [0.25, 0.88, 0.38], d2: [0.25, -0.15, -0.95], preset: 'open_palm', elbowSpread: 0.48, elbowDown: -0.68, deskClearance: deskClr, hl: 0.018 };
                } else {
                  const subU = (u - 0.22) / 0.78;
                  const sweepK = quintic(Math.min(1, subU * 2.2));
                  const shake = Math.sin(subU * Math.PI * 11);
                  target = bodyLocalToWorld(
                    world,
                    rig,
                    mix(-0.12, -0.075, sweepK),
                    mix(0.445, 0.275, sweepK) + 0.038 * shake,
                    mix(0.265, 0.415, sweepK),
                  );
                  opts = {
                    d1: [0, 0.05, 0.998],
                    d2: [-0.85 * sgn, -0.52, 0.05],
                    preset: 'num_1',
                    elbowSpread: 0.48,
                    elbowDown: -0.68,
                    minChordRatio: 0.64,
                    deskClearance: deskClr,
                    hl: 0.015,
                  };
                }
                break;
              }
              case 'fn_laugh_belly_hold': {
                // Fortnite Laugh It Up: left hand clutching belly at safe anterior margin (`lz = 0.278m`)
                const shake = Math.sin(u * Math.PI * 6);
                target = bodyLocalToWorld(world, rig, (0.148 + 0.025 * Math.abs(shake)) * sgn, 0.215 + 0.048 * shake, 0.278);
                opts = {
                  d1: [-0.76 * sgn, -0.12, 0.64],
                  d2: [0, 0.22, -0.97],
                  preset: 'open_palm',
                  elbowSpread: 0.56,
                  elbowDown: -0.66,
                  minChordRatio: 0.50,
                  deskClearance: deskClr,
                  hl: 0.020,
                };
                break;
              }
              case 'fn_laugh_knee_slap_wipe': {
                // Fortnite Laugh It Up B2: bends forward 32° slapping right knee (`dy: 0.24 -> 0.045m, lz = 0.295m`) twice, then wipes outer eye tear!
                if (u < 0.72) {
                  const slap = Math.pow(Math.abs(Math.sin((u / 0.72) * Math.PI * 2)), 0.58);
                  target = bodyLocalToWorld(world, rig, -0.175, mix(0.225, -0.145, slap), mix(0.265, 0.295, slap));
                  opts = { d1: [0.12, -0.88, 0.46], d2: [0.22, -0.52, -0.82], preset: 'open_palm', elbowSpread: 0.48, elbowDown: -0.76, minChordRatio: mix(0.54, 0.88, slap), deskClearance: deskClr, hl: 0.012 };
                } else {
                  const wipeU = (u - 0.62) / 0.38;
                  const liftK = quintic(Math.min(1, wipeU * 1.8));
                  const wipe = Math.sin(wipeU * Math.PI * 4);
                  target = bodyLocalToWorld(world, rig, -0.145 + 0.024 * wipe, mix(0.14, 0.485, liftK), 0.238);
                  opts = { d1: [0.32, 0.86, 0.38], d2: [0.25, -0.22, -0.94], preset: 'knuckle_knock', elbowSpread: 0.54, elbowDown: -0.60, minChordRatio: 0.48, deskClearance: deskClr, hl: 0.018 };
                }
                break;
              }
              case 'fn_tpose_horizontal_arm': {
                // Ruler-straight 180° Horizontal Orthographic T-Pose (`vogue_blade` unified flat fingers, 0° colinear flat wrists, palms strictly DOWN)!
                if (world?.joints) {
                  world.joints.armOverrides[side] = { ...(world.joints.armOverrides[side] || {}), wristMaxSwingDeg: 6.0 };
                }
                const shNode = rig.nb(side === 'L' ? 'leftUpperArm' : 'rightUpperArm');
                const shW = shNode ? shNode.getWorldPosition(new V3()) : bodyLocalToWorld(world, rig, 0.11 * sgn, 0.45, 0.0);
                const armSpan = ((rig.lenU || 0.2199) + (rig.lenL || 0.2147)) * 0.996;
                target = shW.clone().add(bodyDirToWorld(world, 1.0 * sgn, 0.012, 0.012).multiplyScalar(armSpan));
                opts = {
                  d1: [1.0 * sgn, 0.0, 0.015],
                  d2: [0, -1, 0],
                  preset: 'vogue_blade',
                  elbowSpread: 0.20,
                  elbowDown: -0.02,
                  minChordRatio: 0.992,
                  maxChordRatio: 0.997,
                  deskClearance: deskClr,
                  hl: 0.010,
                };
                break;
              }
              case 'fn_make_rain_stack': {
                // Fortnite Make It Rain (left hand): steady upturned palm holding fat cash stack at `(lx = +0.110, dy = 0.250, lz = 0.295)`
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, 0.110 * sgn + 0.028 * sw, 0.250 + 0.018 * Math.abs(sw), 0.295);
                opts = { d1: [-0.28 * sgn, 0.14, 0.95], d2: [0, 0.98, -0.18], preset: 'open_palm', elbowSpread: 0.48, elbowDown: -0.74, minChordRatio: 0.48, deskClearance: deskClr, hl: 0.020 };
                break;
              }
              case 'fn_make_rain_flick': {
                // Fortnite Make It Rain (right hand): starts 8cm ABOVE left cash stack (`dy = 0.332, lz = 0.320`), swipes outward-upward to
                // `(-0.315, 0.635, 0.385)`, and loops back via an outer-right return arc (`lx <= -0.045m` on return -> ZERO palm collision!)
                const cyc = (u * 2.65) % 1;
                const isSwipe = cyc < 0.56;
                const flick = isSwipe ? quintic(cyc / 0.56) : 1.0 - quintic((cyc - 0.56) / 0.44);
                const returnArcX = !isSwipe ? -0.13 * Math.sin(((cyc - 0.56) / 0.44) * Math.PI) : 0;
                const returnArcY = !isSwipe ? 0.07 * Math.sin(((cyc - 0.56) / 0.44) * Math.PI) : 0;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(0.065, 0.385 * sgn, flick) + returnArcX,
                  mix(0.328, 0.585, flick) + returnArcY,
                  mix(0.310, 0.485, flick),
                );
                opts = {
                  d1: [mix(-0.22, 0.38 * sgn, flick), mix(0.24, 0.78, flick), 0.64],
                  d2: [0, -0.88, 0.45],
                  preset: flick > 0.38 ? 'splay_wide' : 'open_palm',
                  elbowSpread: 0.54,
                  elbowDown: -0.62,
                  minChordRatio: mix(0.48, 0.78, flick),
                  deskClearance: deskClr,
                  hl: 0.013,
                };
                break;
              }
              case 'fn_make_rain_sky_toss': {
                if (u < 0.55) {
                  const tossK = quintic(u / 0.55);
                  target = bodyLocalToWorld(world, rig, mix(0.11, 0.275, tossK) * sgn, mix(0.28, 0.715, tossK), mix(0.28, 0.215, tossK));
                  opts = { d1: [0.28 * sgn, 0.92, 0.26], d2: [0, -0.26, 0.96], preset: 'splay_wide', elbowSpread: 0.48, elbowDown: -0.54, minChordRatio: 0.54, deskClearance: deskClr, hl: 0.016 };
                } else {
                  const settleK = quintic((u - 0.55) / 0.45);
                  const endPt = side === 'L'
                    ? bodyLocalToWorld(world, rig, 0.218, 0.112, 0.125)
                    : bodyLocalToWorld(world, rig, -0.195, 0.425, 0.295);
                  const highPt = bodyLocalToWorld(world, rig, 0.275 * sgn, 0.715, 0.215);
                  target = highPt.lerp(endPt, settleK);
                  opts = side === 'L'
                    ? { d1: [-0.34, -0.70, 0.62], d2: [-0.88, -0.18, 0.44], preset: 'fist', elbowSpread: 0.60, elbowDown: -0.58, minChordRatio: 0.48, deskClearance: deskClr, hl: 0.020 }
                    : { d1: [0, 0.95, 0.28], d2: [0, -0.25, 0.96], preset: 'v_peace', elbowSpread: 0.50, elbowDown: -0.64, deskClearance: deskClr, hl: 0.020 };
                }
                break;
              }
              case 'fn_slow_clap_hand': {
                // Dead-center sternum-aligned Slow Clap (compensated for sarcastic hip lean so palms meet 100% centered on chest midline!)
                const cyc = (u * 3.15) % 1;
                const meet = cyc < 0.28 ? quintic(cyc / 0.28) : (cyc < 0.66 ? 1.0 : 1.0 - quintic((cyc - 0.66) / 0.34));
                const chestW = rig.nb('upperChest')?.getWorldPosition(new V3()) || bodyLocalToWorld(world, rig, 0, 0.38, 0.02);
                const bRight = bodyDirToWorld(world, 1, 0, 0, new V3());
                const bFwd = bodyDirToWorld(world, 0, 0, 1, new V3());
                target = chestW.clone()
                  .addScaledVector(bRight, mix(0.285, 0.024, meet) * sgn)
                  .add(new V3(0, -0.045, 0))
                  .addScaledVector(bFwd, mix(0.245, 0.315, meet));
                opts = { d1: [0, 0.86, 0.50], d2: [-1.0 * sgn, 0, 0.04], preset: 'vogue_blade', elbowSpread: 0.52, elbowDown: -0.68, minChordRatio: 0.48, deskClearance: deskClr, hl: 0.012 };
                break;
              }
              case 'fn_tactical_salute': {
                // Textbook 180° Collinear Flat-Wrist Military Tactical Salute in pure wrist coordinates:
                // Wrist sits laterally outside the right temple (`x = -0.198m` in head frame, `z = +0.088m` at temple plane!)
                // while `vogue_blade` (`blade` grip, 0° thumb abduction!) extends medially-upward so the fingertips terminate
                // crisply at the OUTER RIGHT EYEBROW TIP (`x = -0.096m`), leaving BOTH EYES 100% open & unobstructed from all cameras!
                if (world?.joints) {
                  world.joints.armOverrides[side] = { ...(world.joints.armOverrides[side] || {}), wristMaxSwingDeg: 8.0 };
                }
                const snap = quintic(Math.min(1, u * 4.2));
                const downPt = bodyLocalToWorld(world, rig, 0.215 * sgn, 0.16, 0.14);
                const headNode = rig.nb('head');
                const headQ = headNode ? headNode.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
                const salWristPt = rig.headWorld(new V3(0.173 * sgn, 0.055, 0.128));
                const salD1 = new V3(-0.84 * sgn, 0.52, 0.14).normalize().applyQuaternion(headQ);
                const salD2 = new V3(0.14 * sgn, -0.42, 0.89).normalize().applyQuaternion(headQ);
                target = downPt.lerp(salWristPt, snap);
                opts = {
                  d1: salD1,
                  d2: salD2,
                  preset: 'vogue_blade',
                  elbowSpread: 0.86,
                  elbowDown: -0.18,
                  allowVogueFrame: true,
                  minChordRatio: 0.48,
                  deskClearance: deskClr,
                  hl: 0.010,
                };
                break;
              }
              case 'fn_waterworks_wipe_tears': {
                // Fortnite Waterworks: alternating fists rubbing safely in front of cheekbones (`lz = 0.238m` -> `minHandHead >= +3.2cm`)
                const riseK = u < 0.22 ? quintic(u / 0.22) : 1;
                const wipe = Math.sin(u * Math.PI * 4 * state.cycles + (side === 'L' ? 0 : Math.PI));
                const lowPt = bodyLocalToWorld(world, rig, 0.195 * sgn, 0.085, 0.175);
                const eyePt = bodyLocalToWorld(world, rig, (0.125 + 0.038 * wipe) * sgn, 0.462 + 0.030 * Math.abs(wipe), 0.238);
                target = lowPt.lerp(eyePt, riseK);
                opts = { d1: [-0.32 * sgn, 0.86, 0.38], d2: [0, -0.25, -0.96], preset: 'fist', elbowSpread: 0.52, elbowDown: -0.62, minChordRatio: 0.48, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'fn_jubilation_sky_fists': {
                // Authentic Fortnite Jubilation (`PCEfOLHZ8-g` `00:12–00:15`): high wide V-arms (`lx = ±0.285m, dy = 0.755m`) with `splay_wide` open palms shaking wildly!
                const shootK = u < 0.18 ? quintic(u / 0.18) : 1;
                const shake = Math.sin(u * Math.PI * 10);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (mix(0.15, 0.285, shootK) + 0.038 * shake) * sgn,
                  mix(0.22, 0.755, shootK) + 0.038 * Math.abs(shake),
                  0.175,
                );
                opts = {
                  d1: [0.34 * sgn, 0.92, 0.20],
                  d2: [-0.45 * sgn, -0.22, 0.86],
                  preset: 'splay_wide',
                  elbowSpread: 0.48,
                  elbowDown: -0.52,
                  minChordRatio: mix(0.50, 0.86, shootK),
                  deskClearance: deskClr,
                  hl: 0.015,
                };
                break;
              }
              case 'peace_v': {
                target = bodyLocalToWorld(world, rig, 0.195 * sgn, 0.425, 0.295);
                opts = { d1: [0, 0.95, 0.28], d2: [0, -0.25, 0.96], preset: 'v_peace', elbowSpread: 0.50, elbowDown: -0.64, deskClearance: deskClr, hl: 0.024 };
                break;
              }
              case 'relaxed':
              default: {
                target = isSeated
                  ? state.startPos.clone()
                  : bodyLocalToWorld(world, rig, 0.205 * sgn, -0.03, 0.055);
                opts = isSeated
                  ? { preset: 'relaxed', elbowSpread: 0.46, minChordRatio: 0.48, deskClearance: 0.03, hl: 0.026 }
                  : {
                      d1: [0.06 * sgn, -0.95, 0.28],
                      d2: [-0.95 * sgn, -0.08, 0.28],
                      preset: 'relaxed',
                      elbowSpread: 0.34,
                      elbowDown: -0.86,
                      minChordRatio: 0.48,
                      deskClearance: 0.025,
                      hl: 0.026,
                    };
                break;
              }
            }

            // Reconstruct `startWorld` in the actor's live rotating body frame so post-spin transitions NEVER slice through chest!
            const startWorld = isSeated
              ? state.startPos
              : bodyLocalToWorld(world, rig, state.startLocal.x, state.startLocal.y, state.startLocal.z);
            const targetLocal = isSeated ? null : worldToBodyLocal(world, rig, target);

            const kB = state.move === 'relaxed' ? quintic(u) : kIn;
            const blended = startWorld.clone().lerp(target, kB);

            if (!isSeated && state.move === 'relaxed' && targetLocal && kB > 0.01 && kB < 0.99) {
              // Graceful outer wing-lowering arc when returning from face/overhead height so hands NEVER sweep across the eyes on the final beat!
              if (state.startLocal.y > 0.40 || state.startLocal.x * sgn < 0.12) {
                const wingScale = Math.sin(Math.PI * kB) * clamp((state.startLocal.y - 0.22) / 0.55, 0.45, 1.0);
                const outVec = bodyDirToWorld(world, 0.90 * sgn, 0, 0.14);
                blended.addScaledVector(outVec, wingScale * 0.20);
              }
            } else if (!isSeated && state.move !== 'relaxed' && targetLocal && kB > 0.01 && kB < 0.99) {
              const dySpan = Math.abs(targetLocal.y - state.startLocal.y);
              const crossesMidline = state.startLocal.x * targetLocal.x < -0.001 || Math.min(state.startLocal.z, targetLocal.z) < 0.14;
              if (dySpan > 0.22 || crossesMidline) {
                const arcScale = Math.sin(Math.PI * kB) * clamp(Math.max(dySpan / 0.45, crossesMidline ? 0.65 : 0.0), 0.35, 1.05);
                const outVec = bodyDirToWorld(world, 0.16 * sgn, 0, 0.20);
                blended.addScaledVector(outVec, arcScale * 0.22);
              }
            }

            setSafeHandTarget(world, rig, P, side, blended, opts);
            if (state.move === 'mengnan_baboon_head_scratch') {
              bodyDirToWorld(world, 0.96 * sgn, 0.24, 0.10, P[side].pole);
            } else if (state.move === 'mengnan_sumo_alt_arm' && (state._crownBlend || 0) > 0.15) {
              const cb = state._crownBlend;
              bodyDirToWorld(world, mix(0.68, 0.96, cb) * sgn, mix(-0.45, 0.24, cb), mix(-0.35, 0.10, cb), P[side].pole);
            }
            if (postFingers) {
              P[side].fingers = postFingers;
            }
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
      state.entryRoot = state.isStanding ? legIk.rootPos.clone() : new V3();
      state.entryYaw = state.isStanding ? legIk.rootYaw : 0;
      if (args?.transfer && state.isStanding) {
        state.landing = { L: legIk.feet.L.solePos.clone(), R: legIk.feet.R.solePos.clone() };
      }
      state.entryPelvisY = state.isStanding ? legIk.pelvisHeight : 0.89;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.move = args?.move || 'bounce_groove';
      state.lungeSide = args?.side || 'L';
      state.entrySmooth = args?.entrySmooth;
      state.dur = clamp(Number(args?.duration) || 0.85, 0.22, 4.5);
      state.cycles = Math.max(1, Number(args?.cycles) || 2);
      state.driven = false;
      if (state.isStanding && state.move !== 'neutral_stand' && state.move !== 'seated_keep') {
        legIk.rootHl = 0.024;
      }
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
                legIk.rootHl = mix(0.024, 0.06, k);
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                legIk.rootPos.lerpVectors(state.entryRoot, state.baseRoot, k);
                // Load the left foot first, then transfer onto the closed right foot.
                if (state.landing) {
                  const load = 0.065 * Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * u);
                  legIk.rootPos.x += load;
                }
                // Shortest-angle yaw settle: NEVER unwinds -360° after a full spin!
                legIk.rootYaw = state.entryYaw + shortestAngle(state.entryYaw, state.baseYaw) * k;
                legIk.pelvisHeight = mix(state.entryPelvisY, state.standY, k);
                legIk.pelvisPitch = 0;
                legIk.pelvisRoll = 0;
                for (const [sd, lx] of [['L', 0.085], ['R', -0.085]]) {
                  if (state.landing) {
                    const step = quintic(clamp((u - (sd === 'R' ? 0 : 0.43)) / 0.51, 0, 1));
                    const landing = state.baseRoot.clone().add(new V3(lx, 0, 0));
                    legIk.feet[sd].solePos.lerpVectors(state.landing[sd], landing, step);
                    legIk.feet[sd].solePos.y += 0.04 * Math.sin(Math.PI * step);
                  } else {
                    legIk.feet[sd].solePos.lerp(legIk.localToWorld(lx, 0, 0, new V3()), k);
                  }
                  legIk.feet[sd].pitch = 0;
                  legIk.feet[sd].roll = 0;
                  legIk.feet[sd].toePitch = 0;
                  legIk.feet[sd].yaw = state.baseYaw;
                }
                if (u > 0.92) snapStandingFeetNeutral(legIk, state.baseRoot, state.baseYaw, state.standY);
                break;
              }
              case 'cross_toprock': {
                // Indian Toprock wide diagonal cross-out (`lz = +0.235m` front vs `-0.055m` rear -> >= 12cm shin clearance!)
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const crossK = bell(u, 0.76);
                const liftL = u < 0.46 ? bell(u / 0.46) * 0.095 : (u > 0.64 ? bell((u - 0.64) / 0.36) * 0.065 : 0);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: -0.098 * crossK * intensity,
                  surgeZ: 0.070 * crossK,
                  bobY: -0.085 * crossK - 0.032 * Math.abs(Math.sin(u * Math.PI * 2)),
                  yawOffset: -0.22 * crossK,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.175, -0.055, crossK), liftL, 0.235 * crossK, new V3()));
                legIk.feet.L.pitch = -0.18 * crossK;
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.160, 0, -0.055 * crossK, new V3()));
                legIk.feet.R.pitch = 0;
                break;
              }
              case 'wide_funk_step': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const stepLiftL = u < 0.28 ? bell(u / 0.28) * 0.065 : 0;
                const stepLiftR = (u >= 0.14 && u < 0.42) ? bell((u - 0.14) / 0.28) * 0.055 : 0;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.106 * beat * intensity,
                  bobY: -0.088 * kIn - 0.038 * Math.abs(beat),
                  yawOffset: -0.08 * beat,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.195, kIn), stepLiftL, 0.025 * kIn, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.195, kIn), stepLiftR, -0.025 * kIn, new V3()));
                legIk.feet.L.yaw = state.baseYaw + 0.14 * kIn;
                legIk.feet.R.yaw = state.baseYaw - 0.14 * kIn;
                break;
              }
              case 'locking_scooby_kick': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const cyc = (u * state.cycles) % 1;
                const isR = cyc < 0.5;
                const sub = isR ? cyc * 2 : (cyc - 0.5) * 2;
                const kickW = bell(sub, 0.78);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: (isR ? 0.065 : -0.065) * kickW,
                  surgeZ: 0.04 * kickW,
                  bobY: -0.045 - 0.065 * (1 - kickW),
                });
                if (isR) {
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.125, 0.195 * kickW, 0.245 * kickW, new V3()));
                  legIk.feet.R.pitch = -0.30 * kickW;
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.115, 0, -0.02 * kickW, new V3()));
                  legIk.feet.L.pitch = 0;
                } else {
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.125, 0.195 * kickW, 0.245 * kickW, new V3()));
                  legIk.feet.L.pitch = -0.30 * kickW;
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.115, 0, -0.02 * kickW, new V3()));
                  legIk.feet.R.pitch = 0;
                }
                break;
              }
              case 'locking_point_lunge': {
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.65), { ant: 0.08, over: 0.07 }), 0, 1.07);
                const liftR = u < 0.36 ? bell(u / 0.36) * 0.085 : 0;
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: -0.115 * snap,
                  surgeZ: 0.165 * snap,
                  bobY: -0.185 * snap,
                  yawOffset: 0.22 * snap,
                });
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.14, -0.225, snap), liftR, 0.345 * snap, new V3()));
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.14, 0.215, snap), 0, -0.225 * snap, new V3()));
                legIk.feet.R.yaw = state.baseYaw - 0.12;
                legIk.feet.L.yaw = state.baseYaw + 0.18;
                break;
              }
              case 'hip_sway_8': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.124 * beat * intensity,
                  surgeZ: 0.038 * Math.sin(u * Math.PI * 4 * state.cycles),
                  bobY: -0.064 - 0.032 * Math.abs(beat),
                  yawOffset: -0.14 * beat,
                });
                const popL = Math.max(0, -beat);
                const popR = Math.max(0, beat);
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.168 + 0.095 * popL, 0.065 * popL, 0.06 * popL, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.168 - 0.095 * popR, 0.065 * popR, 0.06 * popR, new V3()));
                legIk.feet.L.toePitch = popL * 0.26;
                legIk.feet.R.toePitch = popR * 0.26;
                break;
              }
              case 'kpop_s_wave_glide': {
                // K-Pop 3/4-angle S-curve Body Wave lower-body ripple (phase-delayed behind chest `body_wave_s`!)
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const ph = u * Math.PI * 2 * state.cycles - 1.15; // Phase-delayed pelvis wave!
                const waveZ = 0.135 * Math.sin(ph);
                const dipY = -0.045 - 0.105 * Math.max(0, -Math.cos(ph));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.055 * Math.sin(u * Math.PI * 2),
                  surgeZ: waveZ,
                  bobY: dipY,
                  yawOffset: 0.52 * kIn, // Semi-profile 30° angle so S-curve spinal ripple reads unmistakably!
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.125, 0, 0.075 * kIn, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.125, 0, -0.065 * kIn, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw;
                legIk.feet.R.yaw = legIk.rootYaw;
                break;
              }
              case 'deep_dab_lunge': {
                const dir = state.lungeSide === 'R' ? 1 : -1;
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.85), { ant: 0.06, over: 0.06 }), 0, 1.06);
                const springArc = u < 0.30 ? bell(u / 0.30) : 0;
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.140 * dir * snap,
                  surgeZ: 0.035 * snap,
                  bobY: -0.140 * snap + 0.070 * springArc,
                  yawOffset: 0.16 * dir * snap,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.11, 0.225, snap), dir > 0 ? springArc * 0.068 : 0, -0.055 * dir * snap, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.11, -0.225, snap), dir < 0 ? springArc * 0.068 : 0, 0.055 * dir * snap, new V3()));
                legIk.feet.L.yaw = state.baseYaw + 0.14;
                legIk.feet.R.yaw = state.baseYaw - 0.14;
                break;
              }
              case 'demi_pointe_bourree': {
                // Ballet high relevé (straight knees `bobY = +0.006`) + crisp petite allegro / Four Little Swans footwork
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const stepOsc = Math.sin(u * Math.PI * 8);
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.068 + 0.025 * Math.max(0, stepOsc), 0.028 * kIn + Math.max(0, stepOsc) * 0.028, 0.035, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.068 - 0.025 * Math.max(0, -stepOsc), 0.028 * kIn + Math.max(0, -stepOsc) * 0.028, -0.025, new V3()));
                legIk.feet.L.toePitch = 0.36 * kIn;
                legIk.feet.R.toePitch = 0.36 * kIn;
                legIk.feet.L.pitch = -0.34 * kIn;
                legIk.feet.R.pitch = -0.34 * kIn;
                legIk.feet.L.yaw = state.baseYaw + 0.20;
                legIk.feet.R.yaw = state.baseYaw - 0.20;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: Math.sin(u * Math.PI * 2) * 0.042,
                  bobY: 0.048 * kIn,
                });
                break;
              }
              case 'pirouette_360': {
                // Ballet upright straight-leg relevé Coupé/Passé 360° pirouette (`minLegLeg >= +4.5cm`)
                const turnK = quintic(u);
                const coupeW = bell(u, 0.78);
                legIk.rootPos.copy(state.baseRoot);
                legIk.rootYaw = state.baseYaw + turnK * Math.PI * 2;
                legIk.pelvisHeight = state.standY + 0.042 * coupeW;
                legIk.pelvisPitch = 0;
                legIk.pelvisRoll = 0;
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.060, 0.025 * coupeW, 0, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw;
                legIk.feet.L.pitch = -0.28 * coupeW;
                legIk.feet.L.toePitch = 0.28 * coupeW;
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.085, 0.175 * coupeW, 0.075 * coupeW, new V3()));
                legIk.feet.R.yaw = legIk.rootYaw - 0.28 * coupeW;
                legIk.feet.R.pitch = -0.36 * coupeW;
                break;
              }
              case 'tango_corte_lunge': {
                const lunge = clamp(anticipationDriveSettle(Math.min(1, u * 1.6), { ant: 0.06, over: 0.06 }), 0, 1.06);
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.225, lunge), u < 0.35 ? bell(u / 0.35) * 0.065 : 0, 0.275 * lunge, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.225, lunge), 0, -0.285 * lunge, new V3()));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.088 * lunge,
                  surgeZ: 0.075 * lunge,
                  bobY: -0.135 * lunge,
                  yawOffset: -0.28 * lunge,
                });
                break;
              }
              case 'tribhanga_dunhuang_stand': {
                // Dynamic celestial `三道弯` Tribhanga rebound pulse (`16cm` floating vertical wave + back-hooked attitude leg + gentle yaw float!)
                const w = bell(u, 0.42);
                const pulse = Math.sin(u * Math.PI * 3.2) * w;
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.072, 0, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, 0.045 + 0.055 * pulse, w), (0.335 + 0.065 * Math.abs(pulse)) * w, (-0.235 - 0.045 * Math.abs(pulse)) * w, new V3()));
                legIk.feet.R.pitch = -0.46 * w;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: (0.125 + 0.048 * pulse) * w,
                  bobY: -0.095 * w + 0.055 * pulse,
                  yawOffset: (-0.22 + 0.14 * pulse) * w,
                });
                break;
              }
              case 'butterfly_cross_tap': {
                // Authentic Jile Jingtu (极乐净土) Butterfly Step: single-leg bounce while free leg swings INWARD knee-knock -> OUTWARD open flare!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const halfU = u < 0.5 ? u * 2 : (u - 0.5) * 2;
                const inPhase = halfU < 0.5 ? bell(halfU * 2, 0.8) : 0;
                const outPhase = halfU >= 0.5 ? bell((halfU - 0.5) * 2, 0.8) : 0;
                const bounce = Math.abs(Math.sin(halfU * Math.PI * 2));
                if (u < 0.5) {
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.115, 0, 0, new V3()));
                  legIk.feet.L.yaw = state.baseYaw;
                  const rx = -0.135 + 0.075 * inPhase - 0.125 * outPhase;
                  const ry = 0.145 * inPhase + 0.155 * outPhase;
                  const rz = 0.125 * inPhase + 0.065 * outPhase;
                  legIk.feet.R.solePos.copy(legIk.localToWorld(rx, ry, rz, new V3()));
                  legIk.feet.R.yaw = state.baseYaw + 0.34 * inPhase - 0.36 * outPhase;
                  legIk.feet.R.pitch = -0.28 * (inPhase + outPhase);
                } else {
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.115, 0, 0, new V3()));
                  legIk.feet.R.yaw = state.baseYaw;
                  legIk.feet.R.pitch = 0;
                  const lx = 0.135 - 0.075 * inPhase + 0.125 * outPhase;
                  const ly = 0.145 * inPhase + 0.155 * outPhase;
                  const lz = 0.125 * inPhase + 0.065 * outPhase;
                  legIk.feet.L.solePos.copy(legIk.localToWorld(lx, ly, lz, new V3()));
                  legIk.feet.L.yaw = state.baseYaw - 0.34 * inPhase + 0.36 * outPhase;
                  legIk.feet.L.pitch = -0.28 * (inPhase + outPhase);
                }
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: (u < 0.5 ? 0.055 : -0.055) * (inPhase + outPhase),
                  bobY: -0.055 - 0.048 * bounce,
                });
                break;
              }
              case 'dorm_half_squat_bounce': {
                const pulse = Math.pow(Math.sin(u * Math.PI * state.cycles * 2), 2);
                const profK = state.cycles >= 3 ? 1 : kIn;
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.028 * Math.sin(u * Math.PI * 2 * state.cycles),
                  surgeZ: 0.022 * pulse,
                  bobY: (-0.058 - 0.042 * pulse) * intensity,
                  yawOffset: 0.64 * profK,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.142, 0, -0.045, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.142, 0, 0.065, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw + 0.10;
                legIk.feet.R.yaw = legIk.rootYaw - 0.12;
                break;
              }
              case 'dorm_camera_turn_bounce': {
                const pulse = Math.pow(Math.sin(u * Math.PI * state.cycles * 2), 2);
                const openK = quintic(Math.min(1, u * 1.6));
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.036 * Math.sin(u * Math.PI * 2 * state.cycles),
                  bobY: (-0.055 - 0.040 * pulse) * intensity,
                  yawOffset: mix(0.64, 0.14, openK),
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.140, 0, -0.03, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.140, 0, 0.05, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw + 0.08;
                legIk.feet.R.yaw = legIk.rootYaw - 0.08;
                break;
              }
              case 'dorm_turn_back_squat_hide': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const spinK = u < 0.16 ? 0 : (u < 0.84 ? quintic(Math.min(1, (u - 0.16) / 0.30)) : 1 - quintic((u - 0.84) / 0.16));
                const squatK = u > 0.30 ? bell((u - 0.30) / 0.70, 0.58) : 0;
                const stepOsc = (u > 0.16 && u < 0.48) ? Math.sin(((u - 0.16) / 0.32) * Math.PI * 2) : 0;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  surgeZ: -0.08 * spinK,
                  bobY: -0.395 * squatK,
                  yawOffset: mix(0.14 * (1 - quintic(u)), 0.48, spinK),
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.135, Math.max(0, stepOsc) * 0.045, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.135, Math.max(0, -stepOsc) * 0.045, 0, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw + 0.08;
                legIk.feet.R.yaw = legIk.rootYaw - 0.08;
                break;
              }
              case 'takarajima_diamond_step': {
                // Sakanaction / IconX 4-beat Diamond Step (Jazz Square) with >= 14cm shin clearance on front cross!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const seg = u * 4;
                let rPos, lPos, swX = 0, sgZ = 0;
                if (seg < 1) {
                  // Beat 1: Right foot crosses 23cm in front (`+0.04, +0.23`) while Left anchors at `(+0.14, 0, -0.03)`
                  const k = quintic(seg);
                  rPos = [mix(-0.13, 0.04, k), bell(seg) * 0.085, mix(0, 0.23, k)];
                  lPos = [0.14, 0, -0.03 * k];
                  swX = 0.065 * k; sgZ = 0.085 * k;
                } else if (seg < 2) {
                  // Beat 2: Left foot steps out wide left-back (`+0.23, -0.14`)
                  const t = seg - 1, k = quintic(t);
                  rPos = [0.04, 0, 0.23];
                  lPos = [mix(0.14, 0.23, k), bell(t) * 0.080, mix(-0.03, -0.14, k)];
                  swX = mix(0.065, 0.115, k); sgZ = mix(0.085, -0.035, k);
                } else if (seg < 3) {
                  // Beat 3: Right foot steps wide back-right (`-0.22, -0.14`)
                  const t = seg - 2, k = quintic(t);
                  rPos = [mix(0.04, -0.22, k), bell(t) * 0.085, mix(0.23, -0.14, k)];
                  lPos = [0.23, 0, -0.14];
                  swX = mix(0.115, -0.095, k); sgZ = mix(-0.035, -0.085, k);
                } else {
                  // Beat 4: Left foot steps forward-together completing the crisp 4-corner diamond
                  const t = seg - 3, k = quintic(t);
                  rPos = [mix(-0.22, -0.13, k), 0, mix(-0.14, 0, k)];
                  lPos = [mix(0.23, 0.13, k), bell(t) * 0.080, mix(-0.14, 0.04 * (1 - k), k)];
                  swX = mix(-0.095, 0, k); sgZ = mix(-0.085, 0, k);
                }
                const pulse = Math.abs(Math.sin(u * Math.PI * 4));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: swX,
                  surgeZ: sgZ,
                  bobY: -0.052 - 0.045 * pulse,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(lPos[0], lPos[1], lPos[2], new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(rPos[0], rPos[1], rPos[2], new V3()));
                legIk.feet.L.yaw = state.baseYaw;
                legIk.feet.R.yaw = state.baseYaw;
                break;
              }
              case 'mengnan_wind_sway_stance': {
                // 猛男版《新宝岛》00:35.5–00:38.0: Wide bouncy ±0.20m stance while overhead arms sway in unison!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const om = u * Math.PI * 2 * state.cycles;
                const sway = Math.sin(om);
                const bounce = Math.pow(Math.sin(om), 2);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: -0.115 * sway * intensity,
                  surgeZ: 0.030 * bounce,
                  bobY: -0.072 * kIn - 0.044 * bounce,
                  yawOffset: -0.08 * sway,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.09, 0.200, kIn), 0, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.09, -0.200, kIn), 0, 0, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw + 0.20 * kIn;
                legIk.feet.R.yaw = legIk.rootYaw - 0.20 * kIn;
                break;
              }
              case 'mengnan_sumo_side_lunge': {
                // 猛男版《新宝岛》00:38.5–00:41.0「仙人指路 / 猩猩摸头」:
                // Super-wide 68cm (±0.34m, toes out 0.28 rad) sumo side-lunge split!
                // u in [0, 0.5): Side A (lunges right `swayX = -0.18m`), u in [0.5, 1.0]: Side B (lunges left `swayX = +0.18m`)
                // with rhythmic double-pulse bounce (`pelvisHeight = standY - 0.16m - 0.045m * doublePulse`)!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const isSideB = u >= 0.5;
                const subU = isSideB ? (u - 0.5) * 2 : u * 2;
                const swapW = isSideB ? quintic(Math.min(1, subU / 0.34)) : 0;
                const lungeSign = mix(-1.0, 1.0, swapW); // -1 = Side A (dancer's right), +1 = Side B (dancer's left)
                const doublePulse = Math.pow(Math.sin(subU * Math.PI * 2), 2);
                const entryOpen = state.entrySmooth === false ? 1 : (u < 0.16 ? quintic(u / 0.16) : 1);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.180 * lungeSign * entryOpen * intensity,
                  surgeZ: 0.025 * entryOpen + 0.018 * doublePulse,
                  bobY: (-0.160 - 0.045 * doublePulse) * entryOpen,
                  yawOffset: 0.07 * lungeSign * entryOpen,
                });
                const stepArcL = u < 0.16 && state.entrySmooth !== false ? bell(u / 0.16) * 0.045 : 0;
                const stepArcR = u < 0.16 && state.entrySmooth !== false ? bell(u / 0.16) * 0.045 : 0;
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.20, 0.340, entryOpen), stepArcL, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.20, -0.340, entryOpen), stepArcR, 0, new V3()));
                legIk.feet.L.yaw = state.baseYaw + 0.28 * entryOpen;
                legIk.feet.R.yaw = state.baseYaw - 0.28 * entryOpen;
                break;
              }
              case 'mengnan_wide_horse_sway': {
                // 猛男新宝岛 C位 44cm 大岔腿深马步蹲跳 + ±14.2cm 高饱和度左右摆胯与交替踏脚点拍!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const sway = Math.sin(u * Math.PI * 2 * state.cycles);
                const thrust = Math.pow(Math.sin(u * Math.PI * 2 * state.cycles), 2);
                const stompL = Math.max(0, -sway) * 0.052 * kIn;
                const stompR = Math.max(0, sway) * 0.052 * kIn;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: -0.142 * sway * intensity,
                  surgeZ: 0.085 * thrust + 0.045 * kIn,
                  bobY: -0.125 * kIn - 0.055 * thrust,
                  yawOffset: -0.12 * sway,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.10, 0.225, kIn), stompL, 0.02 * stompL, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.10, -0.225, kIn), stompR, 0.02 * stompR, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw + 0.24 * kIn;
                legIk.feet.R.yaw = legIk.rootYaw - 0.24 * kIn;
                break;
              }
              case 'mengnan_xianren_side_lunge': {
                // IconX 《新宝岛》「仙人指路」 deep wide lateral side-lunge (`side: 'R'` or `'L'`)
                const dir = state.lungeSide === 'L' ? 1 : -1;
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.75), { ant: 0.06, over: 0.06 }), 0, 1.06);
                const bounce = Math.abs(Math.sin(u * Math.PI * 2 * state.cycles)) * 0.032;
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.165 * dir * snap,
                  surgeZ: 0.035 * snap,
                  bobY: -0.145 * snap - bounce,
                  yawOffset: -0.10 * dir * snap,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.10, 0.245, snap), dir > 0 && u < 0.32 ? bell(u / 0.32) * 0.065 : 0, 0.02, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.10, -0.245, snap), dir < 0 && u < 0.32 ? bell(u / 0.32) * 0.065 : 0, 0.02, new V3()));
                legIk.feet.L.yaw = state.baseYaw + 0.18;
                legIk.feet.R.yaw = state.baseYaw - 0.18;
                break;
              }
              case 'mengnan_tornado_spin_360': {
                // IconX 「龙卷风摧毁停车场」: single-leg pivot high-knee whip 360° tornado spin + wide horse-stance stomp settle!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const spinK = u < 0.76 ? quintic(u / 0.76) : 1;
                const whipW = u < 0.76 ? bell(u / 0.76, 0.75) : 0;
                const stomp = u >= 0.76 ? bell((u - 0.76) / 0.24) : 0;
                const ang = Math.PI * 2.0 * spinK;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.055 * Math.sin(ang),
                  surgeZ: 0.045 * (1 - Math.cos(ang)),
                  bobY: -0.055 - 0.075 * stomp,
                  yawOffset: ang,
                });
                // Left pivot foot anchors turn while Right knee whips high (`ly = 0.21m`) around outside (`lx = -0.21m`) then stomps wide!
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.095, 0.195, u >= 0.76 ? quintic((u - 0.76) / 0.24) : 0), 0, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.215, 0.195 * whipW + 0.065 * stomp, 0.145 * whipW, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw + 0.12;
                legIk.feet.R.yaw = legIk.rootYaw - 0.18;
                legIk.feet.R.pitch = -0.28 * whipW;
                break;
              }
              case 'fn_default_slide_step': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const slideK = u < 0.62 ? quintic(u / 0.62) : 1.0 - 0.35 * quintic((u - 0.62) / 0.38);
                const liftL = u < 0.45 ? bell(u / 0.45) * 0.085 : 0;
                const liftR = (u >= 0.32 && u < 0.72) ? bell((u - 0.32) / 0.40) * 0.065 : 0;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.165 * slideK,
                  surgeZ: 0.045 * slideK,
                  bobY: -0.095 * bell(u, 0.65) - 0.035,
                  yawOffset: -0.16 * slideK,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.165, liftL, 0.04 * slideK, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.18, -0.105, Math.min(1, u * 1.4)), liftR, -0.03 * slideK, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw + 0.10;
                legIk.feet.R.yaw = legIk.rootYaw - 0.10;
                break;
              }
              case 'fn_floss_hip_swing': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const ph = u * Math.PI * 2 * state.cycles;
                const hip = Math.sin(ph);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.175 * hip * intensity,
                  bobY: -0.065 - 0.030 * Math.abs(hip),
                  yawOffset: -0.11 * hip,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.165, 0, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.165, 0, 0, new V3()));
                legIk.feet.L.roll = -0.12 * hip;
                legIk.feet.R.roll = -0.12 * hip;
                legIk.feet.L.yaw = state.baseYaw + 0.10;
                legIk.feet.R.yaw = state.baseYaw - 0.10;
                break;
              }
              case 'fn_orange_knee_twist': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const ph = u * Math.PI * 2 * state.cycles;
                const twist = Math.sin(ph);
                const bounce = Math.abs(Math.sin(ph * 2));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.116 * twist,
                  bobY: -0.055 - 0.155 * bounce,
                  yawOffset: 0.18 * twist,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.165 + 0.035 * twist, Math.max(0, twist) * 0.035, 0.045 * twist, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.165 + 0.035 * twist, Math.max(0, -twist) * 0.035, -0.045 * twist, new V3()));
                legIk.feet.L.yaw = state.baseYaw + 0.34 * twist;
                legIk.feet.R.yaw = state.baseYaw - 0.34 * twist;
                break;
              }
              case 'fn_take_l_kick_hop': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const cyc = (u * state.cycles) % 1;
                const isLeftKick = cyc < 0.5;
                const sub = isLeftKick ? cyc * 2 : (cyc - 0.5) * 2;
                const kickW = bell(sub, 0.78);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: (isLeftKick ? -0.095 : 0.095) * kickW,
                  bobY: -0.022 - 0.105 * (1 - kickW),
                  yawOffset: (isLeftKick ? -0.14 : 0.14) * kickW,
                });
                if (isLeftKick) {
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.14 + 0.255 * kickW, 0.245 * kickW, 0.145 * kickW, new V3()));
                  legIk.feet.L.pitch = -0.32 * kickW;
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.10, kickW * 0.025, 0, new V3()));
                  legIk.feet.R.pitch = 0;
                } else {
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.14 - 0.255 * kickW, 0.245 * kickW, 0.145 * kickW, new V3()));
                  legIk.feet.R.pitch = -0.32 * kickW;
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.10, kickW * 0.025, 0, new V3()));
                  legIk.feet.L.pitch = 0;
                }
                break;
              }
              case 'fn_griddy_heel_tap': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const cyc = (u * state.cycles) % 1;
                const isL = cyc < 0.5;
                const sub = isL ? cyc * 2 : (cyc - 0.5) * 2;
                const tapW = bell(sub, 0.76);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: (isL ? -0.045 : 0.045) * tapW,
                  surgeZ: 0.065 * kIn + 0.035 * tapW,
                  bobY: -0.040 - 0.108 * tapW,
                });
                if (isL) {
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.112, 0.075 * tapW, 0.235 * tapW, new V3()));
                  legIk.feet.L.pitch = -0.42 * tapW;
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.112, 0, -0.075 * tapW, new V3()));
                  legIk.feet.R.pitch = 0;
                } else {
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.112, 0.075 * tapW, 0.235 * tapW, new V3()));
                  legIk.feet.R.pitch = -0.42 * tapW;
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.112, 0, -0.075 * tapW, new V3()));
                  legIk.feet.L.pitch = 0;
                }
                break;
              }
              case 'fn_hype_shoot_hop': {
                // Left-leg hop + forward right kick kept slightly toward center (`rx = -0.095m`) so outer right hammer fist (`-0.238m`) has >= 5.5cm thigh clearance!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const slam = 0.5 - 0.5 * Math.cos(u * Math.PI * 2 * state.cycles);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.062 + 0.030 * slam,
                  surgeZ: 0.055 * slam,
                  bobY: -0.025 - 0.112 * slam,
                  yawOffset: 0.16,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.105, (1 - slam) * 0.052, -0.02 * slam, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.095, 0.03 + 0.255 * slam, -0.03 + 0.355 * slam, new V3()));
                legIk.feet.R.pitch = -0.34 * slam;
                break;
              }
              case 'fn_best_mates_kick_step': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                const liftL = Math.max(0, -sw);
                const liftR = Math.max(0, sw);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.115 * sw,
                  bobY: -0.038 - 0.072 * Math.abs(sw),
                  yawOffset: -0.10 * sw,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.125 + 0.165 * liftL, 0.225 * liftL, 0.215 * liftL, new V3()));
                legIk.feet.L.pitch = -0.32 * liftL;
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.125 - 0.165 * liftR, 0.225 * liftR, 0.215 * liftR, new V3()));
                legIk.feet.R.pitch = -0.26 * liftR;
                break;
              }
              case 'fn_carlton_step_sway': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                const pop = Math.abs(Math.sin(u * Math.PI * 4 * state.cycles));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.172 * sw,
                  bobY: -0.052 - 0.078 * pop,
                  yawOffset: -0.16 * sw,
                });
                const stepL = Math.max(0, sw);
                const stepR = Math.max(0, -sw);
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.145 + 0.105 * stepL, 0.048 * Math.sin(stepL * Math.PI), 0.03 * stepL, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.145 - 0.105 * stepR, 0.048 * Math.sin(stepR * Math.PI), 0.03 * stepR, new V3()));
                break;
              }
              case 'fn_billy_bounce_step': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const ph = u * Math.PI * 2 * state.cycles;
                const s = Math.sin(ph);
                const liftL = Math.max(0, s);
                const liftR = Math.max(0, -s);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: -0.105 * s,
                  surgeZ: 0.045 * Math.abs(s),
                  bobY: -0.055 - 0.095 * Math.abs(Math.sin(ph * 2)),
                  yawOffset: 0.18 * s,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.145 + 0.055 * liftL, 0.195 * liftL, 0.145 * liftL, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.145 - 0.055 * liftR, 0.195 * liftR, 0.145 * liftR, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw + 0.30 * s;
                legIk.feet.R.yaw = legIk.rootYaw + 0.30 * s;
                legIk.feet.L.pitch = -0.24 * liftL;
                legIk.feet.R.pitch = -0.24 * liftR;
                break;
              }
              case 'fn_boogie_disco_step': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const cyc = (u * state.cycles) % 1;
                const pop = bell(cyc, 0.72);
                const dir = state.lungeSide === 'L' ? 1 : -1;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.148 * dir * pop,
                  bobY: -0.040 - 0.115 * (1 - pop),
                  yawOffset: -0.16 * dir * pop,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.185 + (dir > 0 ? 0.055 * pop : 0), dir < 0 ? 0.045 * pop : 0, 0.03 * dir * pop, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.185 - (dir < 0 ? 0.055 * pop : 0), dir > 0 ? 0.045 * pop : 0, -0.03 * dir * pop, new V3()));
                legIk.feet.L.toePitch = dir < 0 ? 0.28 * pop : 0;
                legIk.feet.R.toePitch = dir > 0 ? 0.28 * pop : 0;
                break;
              }
              case 'fn_squat_cossack_kick': {
                // Fortnite Squat Kick: deep Cossack squat (`bobY = -0.398m`) + RAZOR-STRAIGHT (`164°–172°`) 64cm forward toes-up heel kicks!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const cyc = (u * state.cycles) % 1;
                const isL = cyc < 0.5;
                const sub = isL ? cyc * 2 : (cyc - 0.5) * 2;
                const kickW = Math.pow(Math.sin(sub * Math.PI), 0.48);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: (isL ? -0.085 : 0.085) * kickW,
                  bobY: -0.398 * kIn - 0.018 * (1 - kickW),
                  surgeZ: -0.12 * kIn,
                });
                if (isL) {
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.115, 0.088 * kickW, 0.655 * kickW, new V3()));
                  legIk.feet.L.pitch = 0.52 * kickW; // +pitch = toes-up razor-straight Cossack heel strike!
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.135, 0, 0, new V3()));
                  legIk.feet.R.pitch = 0;
                } else {
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.115, 0.088 * kickW, 0.655 * kickW, new V3()));
                  legIk.feet.R.pitch = 0.48 * kickW;
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.135, 0, 0, new V3()));
                  legIk.feet.L.pitch = 0;
                }
                break;
              }
              case 'fn_crown_royal_bow_step': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const bowW = bell(u, 0.72);
                const riseW = u >= 0.56 ? quintic((u - 0.56) / 0.44) : 0;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.055 * riseW,
                  surgeZ: -0.085 * bowW + 0.045 * riseW,
                  bobY: -0.13 * bowW - 0.035 * riseW,
                  yawOffset: -0.12 * bowW,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.11, 0.165, riseW), 0, 0.06 * bowW, new V3()));
                legIk.feet.R.solePos.copy(
                  legIk.localToWorld(
                    mix(-0.11, -0.165, riseW),
                    u < 0.28 ? bell(u / 0.28) * 0.065 : 0,
                    -0.235 * bowW,
                    new V3(),
                  ),
                );
                legIk.feet.R.toePitch = 0.28 * bowW;
                break;
              }
              case 'fn_laugh_stomp_rock': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const ph = u * Math.PI * 2 * state.cycles;
                const s = Math.sin(ph);
                const stompL = Math.max(0, s);
                const stompR = Math.max(0, -s);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: -0.115 * s,
                  surgeZ: -0.045 * kIn,
                  bobY: -0.055 - 0.085 * Math.abs(Math.sin(ph * 2)),
                  yawOffset: -0.12 * s,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.165, 0.145 * stompL, 0.085 * stompL, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.165, 0.145 * stompR, 0.085 * stompR, new V3()));
                legIk.feet.L.pitch = -0.22 * stompL;
                legIk.feet.R.pitch = -0.22 * stompR;
                break;
              }
              case 'fn_tpose_rigid_stand': {
                legIk.rootHl = 0.018; // Snap immediately to 179° locked military attention knees!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  bobY: 0.030, // 179° locked ruler-straight military/T-Pose knees!
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.055, 0, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.055, 0, 0, new V3()));
                legIk.feet.L.yaw = state.baseYaw;
                legIk.feet.R.yaw = state.baseYaw;
                break;
              }
              case 'fn_slow_clap_weight_shift': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const stepOut = u < 0.30 ? quintic(u / 0.30) : 1;
                const sway = Math.sin(u * Math.PI * 2);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.135 * stepOut + 0.045 * sway,
                  bobY: -0.068 * stepOut,
                  yawOffset: -0.14 * stepOut,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.225, stepOut), u < 0.30 ? bell(u / 0.30) * 0.065 : 0, 0.03 * stepOut, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.135, 0, -0.02 * stepOut, new V3()));
                legIk.feet.R.toePitch = 0.22 * stepOut;
                legIk.feet.L.yaw = state.baseYaw + 0.14 * stepOut;
                legIk.feet.R.yaw = state.baseYaw - 0.10 * stepOut;
                break;
              }
              case 'fn_waterworks_crouch_sob': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const sob = Math.abs(Math.sin(u * Math.PI * 6));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.048 * Math.sin(u * Math.PI * 3),
                  surgeZ: -0.035 * kIn,
                  bobY: -0.148 * kIn - 0.032 * sob,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.115, 0, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.115, 0, 0, new V3()));
                legIk.feet.L.yaw = state.baseYaw - 0.10 * kIn;
                legIk.feet.R.yaw = state.baseYaw + 0.10 * kIn;
                break;
              }
              case 'fn_jubilation_tippy_taps': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const osc = Math.sin(u * Math.PI * 10);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.082 * Math.sin(u * Math.PI * 4),
                  surgeZ: 0.035 * Math.sin(u * Math.PI * 2),
                  bobY: -0.015 - 0.068 * Math.abs(osc),
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.145, Math.max(0, osc) * 0.125, 0.04 * Math.max(0, osc), new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.145, Math.max(0, -osc) * 0.125, 0.04 * Math.max(0, -osc), new V3()));
                break;
              }
              case 'zombie_stiff_lurch': {
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const dir = state.cycles % 2 === 1 ? -1 : 1;
                const stomp = u < 0.48 ? bell(u / 0.48) : 0;
                const shift = quintic(Math.min(1, u * 1.4)) * 0.225 * dir;
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.185 + Math.max(0, shift) * 0.45, dir > 0 ? stomp * 0.135 : 0, 0.08 * stomp, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.185 + Math.min(0, shift) * 0.45, dir < 0 ? stomp * 0.135 : 0, 0.08 * stomp, new V3()));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: shift,
                  bobY: -0.072 - 0.032 * stomp,
                  yawOffset: 0.20 * dir,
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
                  swayX: 0.052 * Math.sin(u * Math.PI * 2) * intensity,
                  bobY: -0.042 - 0.042 * pulse * intensity,
                });
                break;
              }
            }
          },
          onExit({ legIk }) {
            if (state.isStanding && (state.move === 'pirouette_360' || state.move === 'mengnan_tornado_spin_360')) {
              normalizeSpinYaw(legIk, state.baseYaw);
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
      if (legIk) legIk.rootHl = 0.06;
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
            const { world, P, intensity = 1 } = ctx;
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
                P.lean.set(-0.10 * snap * intensity, 0.10 * snap, 0.15 * snap * intensity);
                P.shL.x += 0.075 * Math.max(0, snap);
                P.shR.x += 0.075 * Math.max(0, snap);
                break;
              }
              case 'body_wave_s': {
                // True K-Pop Chest-Lead S-Curve Wave: chest arches back/pops out (-lean.x) then rolls down into spine (+lean.x)!
                const ph = u * Math.PI * 2 * state.cycles;
                P.lean.set(
                  0.04 - 0.36 * Math.sin(ph) * intensity,
                  0.08 * Math.cos(ph),
                  -0.12 * Math.cos(ph) * intensity,
                );
                P.shL.y += 0.075 * Math.max(0, Math.sin(ph));
                P.shR.y += 0.075 * Math.max(0, Math.sin(ph));
                break;
              }
              case 'waack_twist': {
                P.lean.set(-0.06 * kIn, 0.24 * beat * intensity, -0.11 * beat);
                break;
              }
              case 'dab_lean': {
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.85), { ant: 0.06, over: 0.05 }), 0, 1.05);
                P.lean.set(0.24 * snap, -0.16 * snap, -0.20 * snap);
                break;
              }
              case 'dab_lean_R': {
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.85), { ant: 0.06, over: 0.05 }), 0, 1.05);
                P.lean.set(0.24 * snap, 0.16 * snap, 0.20 * snap);
                break;
              }
              case 'swan_poise': {
                P.lean.set(-0.06 * kIn, 0.06 * Math.sin(u * Math.PI * 2), 0.08 * Math.sin(u * Math.PI * 2));
                break;
              }
              case 'tango_arch': {
                const w = quintic(Math.min(1, u * 1.6));
                P.lean.set(-0.28 * w, 0.28 * w, 0.18 * w);
                break;
              }
              case 'level_shoulders_iso': {
                P.lean.set(state.defaultPitch, 0, 0);
                break;
              }
              case 'dunhuang_s_curve': {
                const w = bell(u, 0.42);
                P.lean.set(-0.14 * w, 0.22 * w, -0.32 * w * intensity);
                break;
              }
              case 'dorm_forward_groove': {
                const pulse = Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                P.lean.set(0.08 + 0.225 * pulse * intensity, 0.055 * Math.sin(u * Math.PI * 2 * state.cycles), -0.055 * beat);
                P.shL.x += 0.045 * pulse;
                P.shR.x += 0.045 * pulse;
                break;
              }
              case 'dorm_coil_dip_surge': {
                const coil = u < 0.62 ? 0.11 : mix(0.11, 0.21, bell((u - 0.62) / 0.38));
                P.lean.set(coil, 0.05 * beat, -0.04 * beat);
                break;
              }
              case 'dorm_crouch_curl': {
                const curlW = u > 0.30 ? bell((u - 0.30) / 0.70, 0.62) : 0;
                P.lean.set(0.04 + 0.52 * curlW, 0, 0);
                P.shL.x += 0.082 * curlW;
                P.shR.x += 0.082 * curlW;
                break;
              }
              case 'mengnan_belly_wave_thrust': {
                const ph = u * Math.PI * 2 * state.cycles;
                const thrust = Math.sin(ph);
                const wave = Math.cos(ph * 2);
                P.lean.set((-0.235 * Math.abs(thrust) + 0.075 * wave) * intensity, 0.15 * thrust, -0.18 * thrust);
                P.shL.x += 0.072 * Math.abs(thrust);
                P.shR.x += 0.072 * Math.abs(thrust);
                break;
              }
              case 'mengnan_wind_sway_torso': {
                // 猛男版《新宝岛》00:35.5–00:38.0 双臂高举随风摇摆: rhythmic wind-blown ribcage sway!
                const sway = Math.sin(u * Math.PI * 2 * state.cycles);
                const bounce = Math.pow(sway, 2);
                P.lean.set((0.06 + 0.035 * bounce) * kIn, 0.11 * sway, -0.24 * sway * intensity);
                break;
              }
              case 'mengnan_sumo_lunge_torso': {
                // 猛男版《新宝岛》00:38.5–00:41.0「仙人指路 / 猩猩摸头」:
                // Torso tilts slightly toward the extended lateral arm (Side A: toward +X Left arm -> lean.z < 0;
                // Side B: toward -X Right arm -> lean.z > 0) with double-bounce groove!
                const isSideB = u >= 0.5;
                const subU = isSideB ? (u - 0.5) * 2 : u * 2;
                const swapW = isSideB ? quintic(Math.min(1, subU / 0.34)) : 0;
                const sideDir = mix(-1.0, 1.0, swapW); // -1 = Side A (tilt toward +X L arm), +1 = Side B (tilt toward -X R arm)
                const doublePulse = Math.pow(Math.sin(subU * Math.PI * 2), 2);
                P.lean.set(0.08 + 0.035 * doublePulse, -0.06 * sideDir, 0.165 * sideDir * intensity);
                break;
              }
              case 'mengnan_qinwang_sweep_twist': {
                const sweep = Math.sin(u * Math.PI * 2 * state.cycles);
                P.lean.set(0.09 * kIn, 0.36 * sweep * intensity, -0.13 * sweep);
                break;
              }
              case 'fn_floss_counter_torso': {
                const ph = u * Math.PI * 2 * state.cycles;
                P.lean.set(0.04, -0.10 * Math.sin(ph), 0.19 * Math.sin(ph) * intensity);
                break;
              }
              case 'fn_orange_torso_pump': {
                const ph = u * Math.PI * 2 * state.cycles;
                P.lean.set(0.10 + 0.28 * Math.sin(ph * 2), 0.18 * Math.cos(ph), -0.20 * Math.sin(ph));
                break;
              }
              case 'fn_griddy_lean_drop': {
                const bob = Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                P.lean.set(0.24 * kIn + 0.06 * bob, 0.05 * Math.sin(u * Math.PI * 2 * state.cycles), 0);
                P.shL.x += 0.068 * kIn;
                P.shR.x += 0.068 * kIn;
                break;
              }
              case 'fn_crown_bow_rise': {
                const bowW = bell(u, 0.72);
                P.lean.set(0.56 * bowW, 0.05 * bowW, 0.04 * bowW);
                break;
              }
              case 'fn_laugh_throw_back': {
                const rock = Math.sin(u * Math.PI * 6);
                P.lean.set(-0.245 * kIn + 0.045 * rock, -0.05 * kIn, 0.08 * rock);
                P.shL.x += 0.064 * Math.abs(rock);
                P.shR.x += 0.064 * Math.abs(rock);
                break;
              }
              case 'fn_laugh_wheeze_fold': {
                const foldW = u < 0.65 ? quintic(Math.min(1, u * 2.6)) : 1.0 - 0.55 * quintic((u - 0.65) / 0.35);
                const shake = Math.abs(Math.sin(u * Math.PI * 8));
                P.lean.set(0.52 * foldW + 0.05 * shake, 0.05 * Math.sin(u * Math.PI * 4), 0.06 * Math.sin(u * Math.PI * 4));
                P.shL.x += 0.065 * shake;
                P.shR.x += 0.065 * shake;
                break;
              }
              case 'fn_waterworks_hunch_sob': {
                const sob = Math.abs(Math.sin(u * Math.PI * 8));
                P.lean.set(0.32 * kIn + 0.045 * sob, 0.05 * Math.sin(u * Math.PI * 3), 0.06 * Math.sin(u * Math.PI * 3));
                P.shL.x += 0.065 * sob;
                P.shR.x += 0.065 * sob;
                break;
              }
              case 'fn_tpose_statue_spine': {
                P.lean.set(0.0, 0.0, 0.0);
                break;
              }
              case 'fn_sarcastic_hip_lean': {
                P.lean.set(-0.07 * kIn, 0.09 * kIn, -0.19 * kIn);
                break;
              }
              case 'zombie_hunch': {
                const jerk = beatSnapWave(u * Math.PI * 2 * state.cycles, 2.0);
                P.lean.set(0.32 * kIn, -0.16 * jerk, 0.22 * kIn + 0.08 * jerk);
                P.shL.x += 0.085 * kIn;
                P.shR.x += 0.045 * kIn;
                break;
              }
              case 'upright_groove':
              default: {
                const pulse = Math.sin(u * Math.PI * 2 * state.cycles);
                P.lean.set(state.defaultPitch + 0.07 * Math.abs(pulse) * intensity, 0.06 * pulse, -0.09 * beat * intensity);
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
      state.tiltSide = args?.tiltSide || null;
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
            const beat = beatSnapWave(u * Math.PI * 2 * state.cycles, 1.85);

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
                // Authentic Xinjiang Uyghur horizontal cervical slide (`移颈动脖子`):
                // Counter-opposing neck shear & crisp horizontal chin/eye isolation (`beatSnapWave` sharp stops!)
                const slide = beatSnapWave(u * Math.PI * 2 * state.cycles, 2.25) * intensity;
                P.gaze.set(cam.x + 0.16 * slide, cam.y, cam.z);
                P.headFollow = 0.85;
                // Keep skull vertical (`head.z` slight horizontal shear without pendulum ear-flop!)
                P.head.z += -0.24 * slide;
                P.head.y += 0.22 * slide;
                P.head.x -= 0.03 * Math.abs(slide);
                rig.setMorph('Fcl_MTH_Fun', 0.58);
                rig.setMorph('Fcl_EYE_Fun', 0.45);
                rig.setMorph('Fcl_BRW_Fun', 0.50 * Math.abs(slide));
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.38 });
                break;
              }
              case 'tango_head_snap': {
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.9), { ant: 0.10, antEnd: 0.14, peakAt: 0.50, over: 0.08 }), -0.15, 1.08);
                P.gaze.copy(cam.clone().add(new V3(-0.65 * snap, 0.08, 0)));
                P.headFollow = 0.88;
                P.head.y += -0.48 * snap;
                P.head.x -= 0.10 * snap;
                rig.setMorph('Fcl_BRW_Angry', 0.28 * Math.max(0, snap));
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.14 });
                break;
              }
              case 'dab_tuck_look': {
                // Aim gaze downward into right inner elbow crook + deep head bow with >=2.4cm hand-head clearance!
                const snap = quintic(Math.min(1, u * 2.4));
                P.gaze.set(cam.x - 0.35 * snap, 0.55, 0.45);
                P.headFollow = 0.85;
                P.head.x += 0.41 * snap;
                P.head.y += -0.34 * snap;
                P.head.z += -0.16 * snap;
                P.lid = 0.45 * snap;
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.18 });
                break;
              }
              case 'dab_tuck_look_L': {
                const snap = quintic(Math.min(1, u * 2.4));
                P.gaze.set(cam.x + 0.35 * snap, 0.55, 0.45);
                P.headFollow = 0.85;
                P.head.x += 0.41 * snap;
                P.head.y += 0.34 * snap;
                P.head.z += 0.16 * snap;
                P.lid = 0.45 * snap;
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.18 });
                break;
              }
              case 'fierce_vogue_chin': {
                P.gaze.copy(cam);
                P.headFollow = 0.82;
                P.head.x -= 0.10;
                P.head.z += 0.12 * Math.sin(u * Math.PI * 2);
                rig.setMorph('Fcl_MTH_Fun', 0.35);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.25 });
                break;
              }
              case 'swan_grace_tilt': {
                P.gaze.copy(cam);
                P.headFollow = 0.74;
                P.head.x -= 0.08;
                P.head.z += 0.13 * Math.sin(u * Math.PI * 2);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.30, shy: 0.2 });
                break;
              }
              case 'zombie_head_jerk': {
                const jerk = beatSnapWave(u * Math.PI * 2 * state.cycles, 2.4);
                P.gaze.copy(cam);
                P.headFollow = 0.85;
                P.head.z += -0.24 * jerk;
                P.head.y += 0.18 * jerk;
                P.head.x += 0.09;
                P.blink = false;
                rig.setMorph('Fcl_MTH_A', 0.28);
                break;
              }
              case 'joy_groove_nod': {
                P.gaze.copy(cam);
                P.headFollow = 0.76;
                P.head.x += 0.07 * Math.abs(beat);
                P.head.z += 0.09 * beat;
                rig.setMorph('Fcl_MTH_Fun', 0.58);
                rig.setMorph('Fcl_EYE_Fun', 0.50);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.44 });
                break;
              }
              case 'dorm_focus_side_screen': {
                const sideScreenTarget = new V3(0.55, 1.18, 0.35);
                P.gaze.copy(sideScreenTarget);
                P.headFollow = 0.82;
                P.head.x += 0.055 * Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                rig.setMorph('Fcl_MTH_A', 0.16);
                rig.setMorph('Fcl_BRW_Fun', 0.20);
                break;
              }
              case 'dorm_snap_camera_big_grin': {
                const snapK = quintic(Math.min(1, u * 2.2));
                P.gaze.copy(cam);
                P.headFollow = 0.90;
                P.head.x -= 0.10 * snapK; //Joyful chin-up celebration!
                P.head.z += 0.07 * Math.sin(u * Math.PI * 4);
                rig.setMorph('Fcl_MTH_Joy', 0.86 * snapK);
                rig.setMorph('Fcl_MTH_Fun', 0.48 * snapK);
                rig.setMorph('Fcl_EYE_Joy', 0.72 * snapK);
                rig.setMorph('Fcl_BRW_Fun', 0.58 * snapK);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.80 });
                break;
              }
              case 'dorm_break_laugh_duck': {
                const duckK = u > 0.25 ? quintic(Math.min(1, (u - 0.25) / 0.45)) : 0;
                P.head.x += 0.22 * duckK;
                rig.setMorph('Fcl_MTH_Joy', 0.75 * (1 - 0.5 * quintic(u)));
                rig.setMorph('Fcl_EYE_Joy', 0.72 * (1 - 0.5 * quintic(u)));
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.60, shy: 0.55 });
                break;
              }
              case 'mengnan_soul_deadpan_stare': {
                clearChannelFaceMorphs(rig, P);
                rig?.s?.lid?.snap?.(0.02);
                if (rig?.morphPrims) {
                  for (const k of ['Fcl_ALL_Joy', 'Fcl_ALL_Fun', 'Fcl_EYE_Joy', 'Fcl_EYE_Fun', 'Fcl_EYE_Close', 'Fcl_EYE_Close_L', 'Fcl_EYE_Close_R']) {
                    const mi = rig.morphIdx?.[k];
                    if (mi != null) for (const mp of rig.morphPrims) mp.morphTargetInfluences[mi] = 0;
                  }
                }
                P.gaze.copy(cam);
                P.headFollow = 0.95;
                P.fixate = 'lock';
                P.blink = false;
                if (rig?.blink) { rig.blink.t = -1; rig.blink.wL = 0; rig.blink.wR = 0; }
                P.lid = 0.02;
                P.expr.happy = 0;
                rig?.s?.expr?.happy?.snap?.(0);
                if (state.tiltSide === 'L' || state.tiltSide === 'R') {
                  const tSgn = state.tiltSide === 'L' ? 1 : -1;
                  const rake = Math.sin(u * Math.PI * 2 * (state.cycles * 1.75));
                  P.head.z += 0.14 * tSgn + 0.038 * rake;
                  P.head.x -= 0.04;
                }
                break;
              }
              case 'fn_smug_taunt_grin': {
                P.gaze.copy(cam);
                P.headFollow = 0.85;
                P.head.z += 0.12 * Math.sin(u * Math.PI * 2 * state.cycles);
                P.head.x -= 0.06;
                rig.setMorph('Fcl_MTH_Fun', 0.74);
                rig.setMorph('Fcl_EYE_Fun', 0.55);
                rig.setMorph('Fcl_BRW_Fun', 0.55);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.56 });
                break;
              }
              case 'fn_donkey_laugh_head': {
                const shake = Math.sin(u * Math.PI * 8);
                P.gaze.copy(cam);
                P.headFollow = 0.82;
                P.blink = false;
                if (rig?.blink) { rig.blink.t = -1; rig.blink.wL = 0; rig.blink.wR = 0; }
                P.head.x += -0.14 + 0.07 * Math.abs(shake);
                P.head.z += 0.11 * shake;
                rig.setMorph('Fcl_MTH_Joy', 0.88);
                rig.setMorph('Fcl_MTH_A', 0.44);
                rig.setMorph('Fcl_EYE_Joy', 0.74);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.65 });
                break;
              }
              case 'fn_fake_cry_sob': {
                const sob = Math.sin(u * Math.PI * 6);
                P.head.x += 0.22 + 0.05 * Math.abs(sob);
                P.head.y += 0.09 * sob;
                P.lid = 0.65;
                rig.setMorph('Fcl_BRW_Angry', 0.15);
                rig.setMorph('Fcl_MTH_U', 0.38);
                break;
              }
              case 'fn_sarcastic_half_lid': {
                P.gaze.copy(cam);
                P.headFollow = 0.88;
                P.head.z += 0.15;
                P.lid = 0.38;
                rig.setMorph('Fcl_MTH_Fun', 0.18);
                break;
              }
              case 'flare_whip_spot': {
                const rootP = ctx.legIk?.rootPos || new V3(0, 0, 1.0);
                P.gaze.set(rootP.x, 0.78, rootP.z + 2.25);
                P.headFollow = 0.68;
                P.head.z += 0.08 * Math.sin(u * Math.PI * 4);
                rig.setMorph('Fcl_BRW_Fun', 0.45);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.24 });
                break;
              }
              case 'griddy_open_eyes_grin': {
                // Face straight forward toward the front audience camera (`0°` head yaw at stage_flare!) so BOTH wide-open irises shine symmetrically inside Get Griddy's O-ring goggles!
                clearChannelFaceMorphs(rig, P);
                P.gaze.copy(bodyLocalToWorld(ctx.world, rig, 0, 0.56, 1.85));
                P.headFollow = 0.88;
                P.fixate = 'lock';
                P.blink = false;
                if (rig?.blink) { rig.blink.t = -1; rig.blink.wL = 0; rig.blink.wR = 0; }
                P.lid = 0.0;
                P.expr.happy = 0;
                rig?.s?.expr?.happy?.snap?.(0);
                rig.setMorph('Fcl_MTH_Fun', 0.72);
                rig.setMorph('Fcl_BRW_Fun', 0.45);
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
