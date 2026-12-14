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
  bodyDirToWorld,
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
      'Momo_EYELID_Aloof_L',
      'Momo_EYELID_Aloof_R',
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
  legIk.pelvisHeight = clamp(standY + Math.min(0.010, bobY), standY - 0.42, standY + 0.010);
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
    'locking_scooby_kick',
    'locking_point_lunge',
    'hip_sway_8',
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
    'mengnan_belly_pump_elbows',
    'mengnan_row_chest_punch',
    'mengnan_overhead_wind_sway',
    'mengnan_sumo_alt_arm',
    'mengnan_xianren_sky_point',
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
    'fn_pony_lasso_whirl',
    'fn_pony_rein_hold',
    'fn_crown_pillow_present',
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
    onEntry({ rig, P, args, state }) {
      const handNode = rig?.nb?.(side === 'L' ? 'leftHand' : 'rightHand');
      state.startPos = handNode ? handNode.getWorldPosition(new V3()) : P[side].pos.clone();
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
            let postFingers = null;

            switch (state.move) {
              case 'akimbo': {
                target = bodyLocalToWorld(world, rig, 0.205 * sgn, 0.085, 0.095);
                opts = { d1: [-0.45 * sgn, -0.55, 0.70], d2: [0, -0.95, 0.20], preset: 'fist', elbowSpread: 0.94, minChordRatio: 0.45, deskClearance: deskClr, hl: 0.028 };
                break;
              }
              case 'toprock_open_spread': {
                // Wide B-boy Toprock chest-opening sweep (crosses in front of chest -> flings wide out ±0.35m!)
                const openK = bell(u, 0.78);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(-0.04, 0.355, openK) * sgn,
                  mix(0.24, 0.365, openK),
                  mix(0.26, 0.175, openK),
                );
                opts = {
                  d1: [mix(-0.5, 0.82, openK) * sgn, 0.36, 0.42],
                  d2: [0, -0.28, 0.96],
                  preset: openK > 0.45 ? 'open_palm' : 'soft_fist',
                  elbowSpread: 0.74,
                  deskClearance: deskClr,
                  hl: 0.020,
                };
                break;
              }
              case 'twirl_roll': {
                // Locking wrist twirl: sweeps up from low waist into big 16cm-dia loops high beside outer shoulder (>= 21cm clear of skull!)
                const om = u * Math.PI * 4 * state.cycles;
                const riseK = u < 0.28 ? quintic(u / 0.28) : 1;
                target = bodyLocalToWorld(
                  world, rig,
                  (0.248 + 0.075 * Math.cos(om)) * sgn,
                  mix(0.14, 0.495 + 0.082 * Math.sin(om), riseK),
                  0.215 + 0.062 * Math.sin(om),
                );
                opts = {
                  d1: [0.24 * Math.cos(om) * sgn, 0.92, 0.30],
                  d2: [Math.sin(om) * 0.75 * sgn, 0.15, Math.cos(om) * 0.65],
                  preset: 'open_palm',
                  elbowSpread: 0.86,
                  deskClearance: deskClr,
                  hl: 0.020,
                };
                break;
              }
              case 'lock_elbow_up': {
                // Locking winged-elbow 90° goalpost sharp freeze (drops crisply from overhead twirl into locked funk ribs!)
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.9), { ant: 0.10, over: 0.09 }), 0, 1.09);
                target = bodyLocalToWorld(world, rig, mix(0.27, 0.195, Math.min(1, snap)) * sgn, mix(0.56, 0.245, Math.min(1, snap)), 0.235);
                opts = { d1: [-0.22 * sgn, 0.86, 0.45], d2: [-sgn, 0, 0.2], preset: 'fist', elbowSpread: 0.98, elbowDown: -0.28, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'point_camera': {
                // Classic Locking Uncle-Sam point straight at camera with wind-up coil & hard overshoot freeze!
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.85), { ant: 0.14, antEnd: 0.20, peakAt: 0.58, over: 0.09 }), -0.12, 1.09);
                const coil = bodyLocalToWorld(world, rig, 0.22 * sgn, 0.18, 0.12);
                const shoot = bodyLocalToWorld(world, rig, 0.075 * sgn, 0.415, 0.405);
                target = coil.lerp(shoot, Math.max(0, snap));
                opts = { d1: [0, 0.10, 0.995], d2: [-sgn * 0.85, -0.45, 0], preset: 'num_1', elbowSpread: 0.56, minChordRatio: 0.78, deskClearance: deskClr, hl: 0.016 };
                break;
              }
              case 'waack_whip_circle': {
                // Waacking large 38cm-span overhead-to-shoulder circular arm whip (>= 21cm clear of head!)
                const om = u * Math.PI * 2 * state.cycles + (side === 'L' ? 0 : Math.PI * 0.5);
                target = bodyLocalToWorld(
                  world, rig,
                  (0.245 + 0.135 * Math.cos(om)) * sgn,
                  0.455 + 0.185 * Math.sin(om),
                  0.195 - 0.095 * Math.sin(om),
                );
                opts = {
                  d1: [(0.42 + 0.30 * Math.cos(om)) * sgn, 0.82 * (Math.sin(om) >= -0.2 ? 1 : -0.6), 0.30],
                  d2: [0, 0.22, 0.95],
                  preset: 'martial_palm',
                  elbowSpread: 0.90,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'vogue_frame_top': {
                // Vogue horizontal 90° frame above brow (y = +0.555, z = +0.205 -> >= 19cm clear of head!)
                target = bodyLocalToWorld(world, rig, 0.082 * sgn, 0.555, 0.205);
                opts = { d1: [-0.96 * sgn, 0.04, 0.14], d2: [0, -0.96, 0.20], preset: 'martial_palm', elbowSpread: 0.94, elbowDown: -0.26, deskClearance: deskClr, hl: 0.022 };
                break;
              }
              case 'vogue_frame_chin': {
                // Vogue horizontal 90° frame below chin/collarbone (y = +0.305, z = +0.245 -> crisp rectangular box frame!)
                target = bodyLocalToWorld(world, rig, 0.082 * sgn, 0.305, 0.245);
                opts = { d1: [-0.96 * sgn, 0.04, 0.14], d2: [0, 0.96, 0.20], preset: 'martial_palm', elbowSpread: 0.86, deskClearance: deskClr, hl: 0.022 };
                break;
              }
              case 'dab_brow_guard': {
                // True unmistakable Dab: bent front forearm sweeping horizontally across brow/upper chest (`interior elbow >= 66°`)!
                target = bodyLocalToWorld(world, rig, -0.065 * sgn, 0.468, 0.218);
                opts = {
                  d1: [-0.96 * sgn, 0.16, 0.14],
                  d2: [0, -0.16, -0.98],
                  preset: 'martial_palm',
                  elbowSpread: 0.94,
                  elbowDown: 0.08,
                  minChordRatio: 0.56,
                  deskClearance: deskClr,
                  hl: 0.020,
                };
                break;
              }
              case 'dab_sky_shoot': {
                // True unmistakable Dab: OTHER arm shooting ruler-straight diagonally up-outward (`minChordRatio: 0.93`)!
                target = bodyLocalToWorld(world, rig, 0.455 * sgn, 0.675, -0.035);
                opts = {
                  d1: [0.84 * sgn, 0.54, -0.06],
                  d2: [0, -0.54, 0.84],
                  preset: 'martial_palm',
                  elbowSpread: 0.76,
                  minChordRatio: 0.93,
                  maxChordRatio: 0.982,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'body_wave_trace': {
                // K-pop Body Wave: soft fingertips tracing smoothly down outer ribcage/waist line
                const waveY = mix(0.39, 0.11, 0.5 - 0.5 * Math.cos(u * Math.PI * 2));
                target = bodyLocalToWorld(world, rig, 0.172 * sgn, waveY, 0.235);
                opts = { d1: [-0.35 * sgn, -0.85, 0.35], d2: [-0.65 * sgn, 0.15, -0.72], preset: 'open_palm', elbowSpread: 0.68, deskClearance: deskClr, hl: 0.028 };
                break;
              }
              case 'swan_crown_high': {
                // Ballet Fifth-Position (En Couronne) rounded swan arc above head (>= 21cm clear of skull!)
                target = bodyLocalToWorld(world, rig, 0.145 * sgn, 0.555, 0.165);
                opts = { d1: [-0.68 * sgn, 0.68, 0.22], d2: [-0.35 * sgn, -0.88, 0.25], preset: 'martial_palm', elbowSpread: 0.94, elbowDown: -0.22, deskClearance: deskClr, hl: 0.032 };
                break;
              }
              case 'swan_wing_flutter': {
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
                target = bodyLocalToWorld(world, rig, 0.265, 0.505, -0.015);
                opts = {
                  d1: [0.36, 0.90, -0.22],
                  d2: [-0.65, 0.20, 0.72],
                  preset: 'ok_sign',
                  elbowSpread: 0.86,
                  minChordRatio: 0.55,
                  deskClearance: deskClr,
                  hl: 0.028,
                };
                break;
              }
              case 'dunhuang_pipa_pluck': {
                const pluck = Math.sin(u * Math.PI * 6) * 0.020;
                target = bodyLocalToWorld(world, rig, 0.125 + pluck, 0.405 + pluck * 0.5, 0.165);
                opts = {
                  d1: [0.62, 0.72, 0.28],
                  d2: [0.16, 0.24, 0.96],
                  preset: 'ok_sign',
                  elbowSpread: 0.76,
                  minChordRatio: 0.53,
                  deskClearance: deskClr,
                  hl: 0.025,
                };
                break;
              }
              case 'laser_rain_pendulum': {
                const sw = beat * (side === 'L' ? 1 : -1);
                target = bodyLocalToWorld(world, rig, (0.195 + 0.095 * sw) * sgn, 0.315 + 0.175 * sw, 0.255);
                opts = { d1: [0.25 * sw * sgn, 0.88, 0.38], d2: [-sgn * 0.85, 0.2, 0.4], preset: 'sword_finger', elbowSpread: 0.68, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'butterfly_fan_flutter': {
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
                const jerk = beatSnapWave(u * Math.PI * 2 * state.cycles, 2.1);
                target = bodyLocalToWorld(world, rig, (0.175 + 0.055 * jerk) * sgn, 0.375 + (side === 'L' ? 0.04 : -0.03) + 0.030 * Math.abs(jerk), 0.325);
                opts = { d1: [0.08 * sgn, -0.22, 0.97], d2: [0, -0.96, -0.22], preset: 'cat_paw', elbowSpread: 0.65, deskClearance: deskClr, hl: 0.022 };
                break;
              }
              case 'flower_spin': {
                const om = u * Math.PI * 6;
                target = bodyLocalToWorld(world, rig, (0.13 + 0.045 * Math.cos(om)) * sgn, 0.35 + 0.035 * Math.sin(2 * om), 0.265);
                opts = { d1: [-0.2 * Math.cos(om) * sgn, 0.94, 0.2], d2: [Math.sin(om) * 0.7 * sgn, 0.15, Math.cos(om) * 0.7], preset: 'splay_wide', elbowSpread: 0.56, deskClearance: deskClr, hl: 0.025 };
                break;
              }
              case 'dorm_overhead_churn_pump': {
                const ph = u * Math.PI * 2 * state.cycles + (side === 'R' ? 0 : Math.PI);
                const lift01 = 0.5 + 0.5 * Math.sin(ph);
                const flareHook = (side === 'R' && u > 0.38 && u < 0.56) ? bell((u - 0.38) / 0.18) : 0;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.165 + 0.095 * flareHook) * sgn,
                  mix(0.33, 0.755, lift01) - 0.12 * flareHook,
                  mix(0.24, 0.135, lift01) + 0.05 * flareHook,
                );
                opts = {
                  d1: [0.06 * sgn, flareHook > 0.45 ? -0.38 : 0.96, flareHook > 0.45 ? 0.90 : 0.26],
                  d2: [0, flareHook > 0.45 ? -1 : 0.15, flareHook > 0.45 ? -0.15 : 0.98],
                  preset: flareHook > 0.45 ? 'cat_paw' : 'fist',
                  elbowSpread: 0.42 + 0.38 * flareHook,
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
                    0.135 * sgn,
                    0.275 + 0.065 * Math.sin(ph),
                    0.255 + 0.045 * Math.cos(ph),
                  );
                  opts = { d1: [0, 0.65, 0.75], d2: [-0.5 * sgn, 0, 0.85], preset: 'soft_fist', elbowSpread: 0.52, deskClearance: deskClr, hl: 0.020 };
                } else {
                  const dipU = (u - 0.58) / 0.42;
                  const downK = quintic(Math.min(1, dipU * 1.45));
                  const crossSweep = dipU > 0.58 ? quintic((dipU - 0.58) / 0.42) : 0;
                  target = bodyLocalToWorld(
                    world,
                    rig,
                    mix(0.185, 0.085, crossSweep) * sgn,
                    mix(0.26, -0.015 + 0.10 * crossSweep, downK),
                    mix(0.24, 0.17 + 0.08 * crossSweep, downK),
                  );
                  opts = { d1: [-0.18 * sgn, -0.72, 0.66], d2: [0, -1, 0], preset: 'soft_fist', elbowSpread: 0.48, deskClearance: deskClr, hl: 0.022 };
                }
                break;
              }
              case 'dorm_sky_double_wave': {
                const ph = u * Math.PI * 2 * state.cycles;
                const pump = Math.sin(ph + (side === 'R' ? 0.18 : -0.18));
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.195 + 0.045 * Math.cos(ph)) * sgn,
                  0.705 + 0.075 * pump,
                  0.155 + 0.055 * Math.max(0, -pump),
                );
                opts = {
                  d1: [0.10 * sgn, 0.88, 0.46],
                  d2: [-0.30 * sgn, -0.35, 0.88],
                  preset: pump > -0.1 ? 'open_palm' : 'soft_fist',
                  elbowSpread: 0.46,
                  deskClearance: deskClr,
                  hl: 0.022,
                };
                break;
              }
              case 'dorm_face_clap_gather': {
                const gatherK = u > 0.38 ? quintic((u - 0.38) / 0.62) : 0;
                const stagY = side === 'R' ? 0.33 : 0.24;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(0.155, 0.070, gatherK) * sgn,
                  mix(stagY, 0.385, gatherK),
                  mix(0.245, 0.275, gatherK),
                );
                opts = {
                  d1: [-0.18 * sgn, 0.86, 0.46],
                  d2: [-0.85 * sgn, -0.15, 0.50],
                  preset: gatherK > 0.45 ? 'open_palm' : 'soft_fist',
                  elbowSpread: 0.54,
                  deskClearance: deskClr,
                  hl: 0.022,
                };
                break;
              }
              case 'dorm_laugh_high_pump': {
                const ph = u * Math.PI * 2 * state.cycles;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  0.175 * sgn,
                  0.735 + 0.045 * Math.sin(ph),
                  0.140,
                );
                opts = { d1: [0.10 * sgn, 0.96, 0.24], d2: [0, -0.25, 0.96], preset: 'fist', elbowSpread: 0.45, deskClearance: deskClr, hl: 0.020 };
                break;
              }
              case 'dorm_laugh_waist_sweep': {
                const ph = u * Math.PI * 2 * state.cycles;
                const sw = Math.sin(ph);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.105 + 0.135 * sw) * sgn,
                  0.185 + 0.030 * Math.abs(sw),
                  0.255,
                );
                opts = { d1: [-0.72 * sgn, 0.12, 0.68], d2: [0, -1, 0], preset: 'open_palm', elbowSpread: 0.58, deskClearance: deskClr, hl: 0.022 };
                break;
              }
              case 'dorm_shy_head_cover': {
                if (u < 0.22) {
                  target = bodyLocalToWorld(world, rig, 0.195 * sgn, -0.03, 0.05);
                  opts = { preset: 'relaxed', elbowSpread: 0.45, deskClearance: deskClr, hl: 0.028 };
                } else {
                  const hideK = bell((u - 0.22) / 0.78, 0.72);
                  const downPt = bodyLocalToWorld(world, rig, 0.195 * sgn, -0.03, 0.05);
                  const headCrownPt = bodyLocalToWorld(world, rig, 0.178 * sgn, 0.590, 0.075);
                  target = downPt.lerp(headCrownPt, hideK);
                  target.add(bodyDirToWorld(world, 0.06 * sgn, 0, 1.0).multiplyScalar(0.15 * Math.sin(Math.PI * hideK)));
                  opts = { d1: [-0.45 * sgn, 0.82, 0.35], d2: [-0.85 * sgn, -0.35, 0.35], preset: 'open_palm', elbowSpread: 0.82, elbowDown: 0.05, allowFaceSurface: true, minChordRatio: 0.44, deskClearance: deskClr, hl: 0.024 };
                }
                break;
              }
              case 'takarajima_diag_cheer_high': {
                // Original Sakanaction MV crisp wide straight-arm high cheerleader diagonal (`\` or `/`, y = 0.70m)!
                const pulse = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, (0.325 + 0.030 * pulse) * sgn, 0.695 + 0.045 * pulse, 0.175);
                opts = { d1: [0.54 * sgn, 0.82, 0.18], d2: [0, -0.25, 0.96], preset: 'soft_fist', elbowSpread: 0.52, minChordRatio: 0.82, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'takarajima_diag_cheer_low': {
                // Original Sakanaction MV crisp wide straight-arm low counter-diagonal (`y = 0.02m` -> 0.68m vertical span with high slash)!
                const pulse = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, (0.315 - 0.025 * pulse) * sgn, 0.020 - 0.035 * pulse, 0.175);
                opts = { d1: [0.56 * sgn, -0.78, 0.26], d2: [0, -1, 0], preset: 'soft_fist', elbowSpread: 0.46, minChordRatio: 0.76, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'mengnan_belly_pump_elbows': {
                // Mengnan C-position B1: flared elbows & fists pumping 22cm vertically/laterally with every belly thrust!
                const ph = u * Math.PI * 2 * state.cycles;
                const thrust = Math.sin(ph);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.245 + 0.075 * Math.abs(thrust)) * sgn,
                  0.215 + 0.105 * thrust,
                  0.175 + 0.085 * Math.max(0, -thrust),
                );
                opts = { d1: [-0.35 * sgn, 0.18, 0.92], d2: [0, -1, 0], preset: 'soft_fist', elbowSpread: 0.88, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'mengnan_row_chest_punch': {
                // Mengnan C-position B2: SYNCHRONIZED parallel cross-body kayak double-oar rowing pull (54cm L <-> R sweep against hip counter-sway!)
                const om = u * Math.PI * 2 * state.cycles;
                const row = Math.sin(om);
                const pull = Math.cos(om);
                const lx = 0.125 * sgn + 0.255 * row;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  lx,
                  0.315 + 0.105 * pull,
                  0.245 + 0.095 * Math.max(0, pull),
                );
                opts = { d1: [0.42 * row, 0.30, 0.86], d2: [0, -1, 0], preset: 'soft_fist', elbowSpread: 0.74, deskClearance: deskClr, hl: 0.018 };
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
                // 猛男新宝岛 C位 Solo「秦王扫六合」: massive 180° horizontal chest-level AOE cleave (`±0.29m` = 58cm sweep)!
                const sweep = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  0.165 * sgn + 0.295 * sweep,
                  0.375 + 0.055 * Math.abs(sweep),
                  0.305 - 0.075 * Math.abs(sweep),
                );
                opts = {
                  d1: [0.64 * sweep, 0.14, 0.76],
                  d2: [0, -1, 0],
                  preset: 'splay_wide',
                  elbowSpread: 0.74,
                  minChordRatio: 0.68,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'mengnan_tornado_windmill_arm': {
                // 猛男新宝岛「龙卷风摧毁停车场」: huge asymmetric hurricane blades whipping vertically & outward during 360° spin!
                const om = u * Math.PI * 4;
                if (side === 'L') {
                  target = bodyLocalToWorld(world, rig, 0.285 + 0.065 * Math.cos(om), 0.665 + 0.085 * Math.sin(om), 0.195);
                  opts = { d1: [0.38, 0.88, 0.25], d2: [0, -0.25, 0.96], preset: 'splay_wide', elbowSpread: 0.66, minChordRatio: 0.76, deskClearance: deskClr, hl: 0.018 };
                } else {
                  target = bodyLocalToWorld(world, rig, -0.375, 0.345 + 0.145 * Math.cos(om), 0.215 + 0.065 * Math.sin(om));
                  opts = { d1: [-0.88, 0.18, 0.44], d2: [0, -1, 0], preset: 'splay_wide', elbowSpread: 0.74, minChordRatio: 0.76, deskClearance: deskClr, hl: 0.018 };
                }
                break;
              }
              case 'mengnan_thankyou_heart': {
                // 破亿猛男致谢双比心 Thank You! (Sweeps wide down-out -> gathers to chest heart with beat pulses)
                const gatherK = u < 0.32 ? quintic(u / 0.32) : 1;
                const pulse = Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(0.32, 0.135, gatherK) * sgn,
                  mix(0.18, 0.385 + 0.045 * pulse, gatherK),
                  mix(0.18, 0.285, gatherK),
                );
                opts = { d1: [-0.12 * sgn, 0.88, 0.45], d2: [-0.75 * sgn, 0, 0.65], preset: 'finger_heart', elbowSpread: 0.58, deskClearance: deskClr, hl: 0.022 };
                break;
              }
              case 'fn_default_barrel_roll': {
                // Fortnite Default Dance (Dance Moves): wide open -> sharp center clap (u<0.24) -> big 30cm-diameter chest forearm barrel roll!
                if (u < 0.24) {
                  const clapK = bell(u / 0.24, 0.65);
                  target = bodyLocalToWorld(world, rig, mix(0.265, 0.038, clapK) * sgn, mix(0.30, 0.375, clapK), 0.275);
                  opts = { d1: [-0.22 * sgn, 0.86, 0.45], d2: [-0.92 * sgn, 0, 0.38], preset: 'open_palm', elbowSpread: 0.66, deskClearance: deskClr, hl: 0.016 };
                } else {
                  const subU = (u - 0.24) / 0.76;
                  const om = subU * Math.PI * 4 * state.cycles + (side === 'L' ? 0 : Math.PI);
                  target = bodyLocalToWorld(
                    world,
                    rig,
                    (0.135 + 0.045 * Math.cos(om)) * sgn,
                    0.345 + 0.145 * Math.cos(om),
                    0.255 + 0.125 * Math.sin(om),
                  );
                  opts = { d1: [-0.75 * sgn, 0.22, 0.62], d2: [0, -1, 0], preset: 'fist', elbowSpread: 0.76, deskClearance: deskClr, hl: 0.016 };
                }
                break;
              }
              case 'fn_default_cross_arms': {
                // Fortnite Default Dance signature sharp crossed-arm chest lock (flings wide -> snaps crossed)!
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.85), { ant: 0.12, over: 0.08 }), -0.10, 1.08);
                const cx = side === 'L' ? -0.085 : 0.085;
                const cy = side === 'L' ? 0.325 : 0.265;
                const cz = side === 'L' ? 0.235 : 0.280;
                target = bodyLocalToWorld(world, rig, mix(0.28 * sgn, cx, Math.max(0, snap)), cy, cz);
                opts = { d1: [-0.84 * sgn, 0.28, 0.46], d2: [0, -0.35, 0.93], preset: 'open_palm', elbowSpread: 0.70, minChordRatio: 0.46, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'fn_default_point_clap': {
                // Fortnite Default Dance B3 finale: right arm slashes skyward/forward point while left preps wide -> crisp final two-hand clap!
                if (u < 0.66) {
                  const pU = u / 0.66;
                  const snap = quintic(Math.min(1, pU * 1.8));
                  if (side === 'R') {
                    target = bodyLocalToWorld(world, rig, mix(-0.10, -0.26, snap), mix(0.14, 0.725, snap), mix(0.22, 0.245, snap));
                    opts = { d1: [-0.28, 0.92, 0.26], d2: [0, -0.26, 0.96], preset: 'num_1', elbowSpread: 0.56, minChordRatio: 0.80, deskClearance: deskClr, hl: 0.016 };
                  } else {
                    target = bodyLocalToWorld(world, rig, mix(0.14, 0.275, snap), mix(0.28, 0.125, snap), 0.165);
                    opts = { d1: [0.35, -0.75, 0.55], d2: [0, -1, 0], preset: 'open_palm', elbowSpread: 0.74, deskClearance: deskClr, hl: 0.020 };
                  }
                } else {
                  const clapU = (u - 0.66) / 0.34;
                  const clapK = quintic(Math.min(1, clapU * 1.65));
                  target = bodyLocalToWorld(world, rig, mix(0.26, 0.038, clapK) * sgn, 0.365, 0.285);
                  opts = { d1: [-0.20 * sgn, 0.86, 0.46], d2: [-0.94 * sgn, 0, 0.34], preset: 'open_palm', elbowSpread: 0.62, deskClearance: deskClr, hl: 0.015 };
                }
                break;
              }
              case 'fn_floss_arm_sweep': {
                // Fortnite Floss: crisp straight-arm parallel fists (`minChordRatio: 0.78`) sweeping wide ±0.36m (72cm span!)
                // strictly 180-deg anti-phase against pelvis, alternating cleanly IN FRONT OF pelvis (+0.235m) and BEHIND hips (-0.115m)!
                const ph = u * Math.PI * 2 * state.cycles;
                const sweep = -Math.sin(ph);
                const passBehind = Math.cos(ph * 0.5) < 0;
                const lx = 0.105 * sgn + 0.360 * sweep;
                // When passing behind hips, swing at low glute height (y = 0.02m, z = -0.115m) well below torso sphere!
                const lz = passBehind
                  ? mix(-0.118, 0.06, Math.max(0, 1 - Math.abs(lx) / 0.14) * 0.25)
                  : 0.235;
                const ly = passBehind
                  ? 0.015 + 0.085 * Math.abs(sweep)
                  : 0.045 + 0.085 * Math.abs(sweep);
                target = bodyLocalToWorld(world, rig, lx, ly, lz);
                opts = {
                  d1: [0.46 * sweep, -0.86, passBehind ? -0.18 : 0.22],
                  d2: [0, -0.25, 0.96],
                  preset: 'fist',
                  elbowSpread: 0.40,
                  minChordRatio: 0.78,
                  deskClearance: deskClr,
                  hl: 0.014,
                };
                break;
              }
              case 'fn_orange_clap_flick': {
                // Fortnite Orange Justice B1: rapid double clap-and-flick wide out to ±0.33m synced with pigeon-toe knee bounce!
                const ph = u * Math.PI * 2 * state.cycles;
                const open01 = 0.5 - 0.5 * Math.cos(ph);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(0.040, 0.335, open01) * sgn,
                  mix(0.345, 0.165, open01),
                  mix(0.285, 0.185, open01),
                );
                opts = {
                  d1: [mix(-0.22, 0.68, open01) * sgn, mix(0.86, -0.45, open01), 0.45],
                  d2: [-0.85 * sgn, 0, 0.52],
                  preset: open01 > 0.55 ? 'splay_wide' : 'open_palm',
                  elbowSpread: 0.66,
                  deskClearance: deskClr,
                  hl: 0.016,
                };
                break;
              }
              case 'fn_orange_alternating_whip': {
                // Fortnite Orange Justice B2: huge anti-phase diagonal whip (sky-high wide y=0.77m <-> cross-knee low y=0.01m = 76cm span)!
                const ph = u * Math.PI * 2 * state.cycles + (side === 'R' ? 0 : Math.PI);
                const w01 = 0.5 + 0.5 * Math.sin(ph);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(-0.065, 0.315, w01) * sgn,
                  mix(0.010, 0.770, w01),
                  mix(0.255, 0.145, w01),
                );
                opts = {
                  d1: [0.26 * sgn, mix(-0.78, 0.92, w01), 0.42],
                  d2: [0, -0.35, 0.93],
                  preset: w01 > 0.5 ? 'splay_wide' : 'open_palm',
                  elbowSpread: 0.60,
                  minChordRatio: 0.50,
                  deskClearance: deskClr,
                  hl: 0.016,
                };
                break;
              }
              case 'fn_take_l_forehead': {
                // Fortnite Take the L: sweeps dramatically up from low hip (u<0.22 when cycles>=3) to hold crisp 'L' thumb-index
                // gesture HIGH on upper forehead/crown above brow (`y = +0.068m` in head space) with bouncy taunt rhythm!
                const riseK = (state.cycles >= 3 && u < 0.22) ? quintic(u / 0.22) : 1;
                const bob = Math.sin(u * Math.PI * 4 * state.cycles);
                const sway = Math.sin(u * Math.PI * 2 * state.cycles);
                const lowPrep = bodyLocalToWorld(world, rig, -0.24, 0.04, 0.16);
                const foreheadPt = rig.headWorld(new V3(-0.012 + 0.012 * sway, 0.068 + 0.016 * bob, 0.146));
                target = lowPrep.lerp(foreheadPt, riseK);
                opts = {
                  d1: [0.0, 0.98, 0.14],
                  d2: [0.0, -0.14, 0.99],
                  preset: 'l_loser',
                  elbowSpread: 0.78,
                  minChordRatio: 0.48,
                  deskClearance: deskClr,
                  hl: 0.016,
                };
                break;
              }
              case 'fn_griddy_swing_back': {
                // Fortnite Get Griddy B1: arms swing loosely WAY back behind hips (z=-0.14m) then whip high forward (+0.34m = 54cm arc)!
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.235 + 0.045 * sw) * sgn,
                  mix(-0.015, 0.295, 0.5 + 0.5 * sw),
                  mix(-0.145, 0.345, 0.5 + 0.5 * sw),
                );
                opts = {
                  d1: [0.12 * sgn, sw > 0 ? 0.52 : -0.82, sw > 0 ? 0.84 : -0.42],
                  d2: [0, -1, 0],
                  preset: 'open_palm',
                  elbowSpread: 0.52,
                  minChordRatio: 0.58,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'fn_griddy_eye_goggles': {
                // Fortnite Get Griddy B2: sweeps up to iconic OK-sign 'goggles' in front of eyes while bouncing, then flicks out!
                const bob = Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                const flickOut = u > 0.80 ? quintic((u - 0.80) / 0.20) : 0;
                const gogglePt = bodyLocalToWorld(world, rig, 0.096 * sgn, 0.505 + 0.032 * bob, 0.205);
                const dropPt = bodyLocalToWorld(world, rig, 0.245 * sgn, 0.145, 0.265);
                target = gogglePt.lerp(dropPt, flickOut);
                opts = {
                  d1: [-0.25 * sgn, 0.88, 0.38],
                  d2: [0.0, -0.18, 0.98],
                  preset: 'ok_sign',
                  elbowSpread: 0.84,
                  minChordRatio: 0.46,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'fn_hype_hammer_pump': {
                // Fortnite Hype / Shoot Dance: huge 65cm overhead-to-knee sledgehammer fist slam (`y: 0.73m -> 0.08m`) synced with forward leg kick!
                const slam = 0.5 - 0.5 * Math.cos(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, mix(0.205, 0.145, slam) * sgn, mix(0.735, 0.075, slam), mix(0.165, 0.355, slam));
                opts = { d1: [0, mix(0.92, -0.72, slam), 0.68], d2: [-0.85 * sgn, 0, 0.50], preset: 'fist', elbowSpread: 0.56, minChordRatio: 0.48, deskClearance: deskClr, hl: 0.015 };
                break;
              }
              case 'fn_hype_counter_pump': {
                // Fortnite Hype left arm: bent-elbow counter-balance pump at rib/shoulder level opposite the hammer slam!
                const slam = 0.5 - 0.5 * Math.cos(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, (0.215 + 0.055 * slam) * sgn, mix(0.165, 0.395, slam), mix(0.145, 0.245, slam));
                opts = { d1: [-0.35 * sgn, 0.55, 0.75], d2: [0, -1, 0], preset: 'fist', elbowSpread: 0.82, minChordRatio: 0.46, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'fn_best_mates_rainbow': {
                // Fortnite Best Mates: TRUE iconic big overhead rainbow parallel arm arc (`x: -0.30 <-> +0.30m`, arcing UP to `y = +0.66m` over crown)!
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                const arch = 1.0 - sw * sw;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  0.095 * sgn + 0.295 * sw,
                  0.215 + 0.455 * arch,
                  0.215 - 0.055 * arch,
                );
                opts = {
                  d1: [0.58 * sw, 0.35 + 0.55 * arch, 0.45],
                  d2: [0, -0.35, 0.93],
                  preset: 'open_palm',
                  elbowSpread: 0.58,
                  minChordRatio: 0.56,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'fn_carlton_swing': {
                // Fortnite Fresh (The Carlton): big exuberant shoulder-to-overhead double-arm swings Left <-> Right (> 62cm span)!
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                const highSide = clamp(0.5 + 0.5 * sw * sgn, 0, 1);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  0.125 * sgn + 0.285 * sw,
                  mix(0.205, 0.625, highSide) + 0.065 * Math.abs(sw),
                  0.245,
                );
                opts = { d1: [0.42 * sw, 0.78, 0.46], d2: [0, -0.35, 0.93], preset: 'ok_sign', elbowSpread: 0.68, minChordRatio: 0.48, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'fn_billy_loose_swing': {
                // Fortnite Billy Bounce: loose, rubbery alternating forearm whips from low hip (y=0.04m) up to high chest/shoulder (y=0.52m)!
                const ph = u * Math.PI * 2 * state.cycles + (side === 'L' ? 0 : Math.PI);
                const s = Math.sin(ph);
                const c = Math.cos(ph);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.185 + 0.115 * c) * sgn,
                  0.275 + 0.245 * s,
                  0.225 + 0.115 * Math.max(0, s),
                );
                opts = {
                  d1: [0.28 * c * sgn, 0.76 * s, 0.62],
                  d2: [0, -0.92, 0.35],
                  preset: s > 0 ? 'open_palm' : 'soft_fist',
                  elbowSpread: 0.70,
                  minChordRatio: 0.48,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'fn_boogie_disco_point': {
                // Fortnite Boogie Down: classic 70s Saturday-Night-Fever cross-body hip touch -> towering diagonal sky-point (> 76cm slash)!
                const cyc = (u * state.cycles) % 1;
                const slash = cyc < 0.52 ? quintic(cyc / 0.52) : 1.0 - 0.18 * Math.sin(((cyc - 0.52) / 0.48) * Math.PI);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(-0.135, 0.335, slash) * sgn,
                  mix(0.055, 0.765, slash),
                  mix(0.245, 0.165, slash),
                );
                opts = {
                  d1: [mix(-0.45, 0.46, slash) * sgn, mix(-0.75, 0.86, slash), 0.28],
                  d2: [0, -0.25, 0.96],
                  preset: 'num_1',
                  elbowSpread: 0.54,
                  minChordRatio: mix(0.50, 0.86, slash),
                  deskClearance: deskClr,
                  hl: 0.016,
                };
                break;
              }
              case 'fn_pony_lasso_whirl': {
                // Fortnite Ride the Pony: wide 28cm-diameter cowboy overhead circular lasso spin!
                const om = u * Math.PI * 4 * state.cycles;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.205 + 0.140 * Math.cos(om)) * sgn,
                  0.725 + 0.045 * Math.sin(om),
                  0.145 + 0.135 * Math.sin(om),
                );
                opts = { d1: [0.32 * Math.cos(om), 0.90, 0.32 * Math.sin(om)], d2: [0, 0, 1], preset: 'fist', elbowSpread: 0.68, minChordRatio: 0.52, deskClearance: deskClr, hl: 0.016 };
                break;
              }
              case 'fn_pony_rein_hold': {
                // Fortnite Ride the Pony: front hand holding invisible pony reins double-bouncing 12cm on the saddle!
                const bob = Math.abs(Math.sin(u * Math.PI * 4 * state.cycles));
                target = bodyLocalToWorld(world, rig, 0.075 * sgn, 0.255 + 0.115 * bob, 0.295 + 0.035 * bob);
                opts = { d1: [-0.35 * sgn, 0.18, 0.92], d2: [0, -1, 0], preset: 'fist', elbowSpread: 0.54, minChordRatio: 0.46, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'fn_crown_pillow_present': {
                // Fortnite Crowning Achievement B1: sweeps both hands from low waist (y=0.07m) high overhead (y=0.69m) lifting the Victory Crown,
                // then settles proudly forward on the royal pillow (y=0.42m, z=0.34m -> 62cm vertical span)!
                let ly, lz, lx;
                if (u < 0.58) {
                  const k = quintic(u / 0.58);
                  lx = mix(0.22, 0.115, k) * sgn;
                  ly = mix(0.065, 0.695, k);
                  lz = mix(0.18, 0.245, k);
                } else {
                  const k = quintic((u - 0.58) / 0.42);
                  lx = mix(0.115, 0.092, k) * sgn;
                  ly = mix(0.695, 0.425, k);
                  lz = mix(0.245, 0.345, k);
                }
                target = bodyLocalToWorld(world, rig, lx, ly, lz);
                opts = { d1: [0, 0.24, 0.97], d2: [0, 0.97, -0.24], preset: 'open_palm', elbowSpread: 0.54, minChordRatio: 0.48, deskClearance: deskClr, hl: 0.020 };
                break;
              }
              case 'fn_crown_one_finger': {
                // Fortnite Crowning Achievement B2: sweeps wide and rockets #1 Victory Royale boast finger sky-high (`y = 0.725m`)!
                const liftK = quintic(Math.min(1, u * 1.8));
                target = bodyLocalToWorld(world, rig, mix(0.24, 0.185, liftK) * sgn, mix(0.28, 0.725, liftK), 0.245);
                opts = { d1: [0.10 * sgn, 0.96, 0.24], d2: [0, -0.24, 0.97], preset: 'num_1', elbowSpread: 0.60, minChordRatio: 0.72, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'fn_laugh_point_mock': {
                // Fortnite Laugh It Up B1: sweeps from high chest throw-back (`y = 0.58m`) down-forward (`y = 0.24m, z = 0.41m`) pointing & shaking at camera!
                const sweepK = quintic(Math.min(1, u * 2.1));
                const shake = Math.sin(u * Math.PI * 10);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(-0.22, -0.055, sweepK),
                  mix(0.585, 0.245, sweepK) + 0.042 * shake,
                  mix(0.205, 0.410, sweepK),
                );
                opts = {
                  d1: [0, 0.04, 0.999],
                  d2: [-0.85 * sgn, -0.52, 0],
                  preset: 'num_1',
                  elbowSpread: 0.50,
                  minChordRatio: 0.62,
                  deskClearance: deskClr,
                  hl: 0.016,
                };
                break;
              }
              case 'fn_laugh_belly_hold': {
                // Fortnite Laugh It Up: left hand clutching belly while rocking wildly (`14cm` vertical belly-laugh shake)!
                const shake = Math.sin(u * Math.PI * 6);
                target = bodyLocalToWorld(world, rig, (0.105 + 0.035 * Math.abs(shake)) * sgn, 0.155 + 0.065 * shake, 0.225);
                opts = {
                  d1: [-0.68 * sgn, -0.15, 0.72],
                  d2: [0, 0.22, -0.97],
                  preset: 'open_palm',
                  elbowSpread: 0.62,
                  minChordRatio: 0.48,
                  deskClearance: deskClr,
                  hl: 0.020,
                };
                break;
              }
              case 'fn_laugh_knee_slap_wipe': {
                // Fortnite Laugh It Up B2: slaps knee low (`y = 0.02m` x2) while doubled over wheezing -> comes up to wipe tears (`y = 0.49m`)!
                if (u < 0.56) {
                  const slap = Math.abs(Math.sin((u / 0.56) * Math.PI * 2));
                  target = bodyLocalToWorld(world, rig, -0.145, mix(0.26, 0.015, slap), mix(0.26, 0.30, slap));
                  opts = { d1: [0.10, -0.78, 0.62], d2: [0, -0.62, -0.78], preset: 'open_palm', elbowSpread: 0.56, minChordRatio: 0.52, deskClearance: deskClr, hl: 0.016 };
                } else {
                  const wipeU = (u - 0.56) / 0.44;
                  const liftK = quintic(Math.min(1, wipeU * 1.7));
                  const wipe = Math.sin(wipeU * Math.PI * 4);
                  target = bodyLocalToWorld(world, rig, (-0.115 + 0.03 * wipe), mix(0.12, 0.485, liftK), 0.195);
                  opts = { d1: [0.35, 0.86, 0.35], d2: [0, -0.25, -0.96], preset: 'fist', elbowSpread: 0.68, minChordRatio: 0.46, deskClearance: deskClr, hl: 0.018 };
                }
                break;
              }
              case 'fn_tpose_horizontal_arm': {
                // Crisp, iconic 180° Horizontal Straight-Arm T-Pose anchored directly at true shoulder world height!
                const shNode = rig.nb(side === 'L' ? 'leftUpperArm' : 'rightUpperArm');
                const shW = shNode ? shNode.getWorldPosition(new V3()) : bodyLocalToWorld(world, rig, 0.11 * sgn, 0.45, 0.0);
                const armSpan = ((rig.lenU || 0.2199) + (rig.lenL || 0.2147)) * 0.985;
                target = shW.clone().add(bodyDirToWorld(world, 1.0 * sgn, -0.008, 0.025).multiplyScalar(armSpan));
                opts = {
                  d1: [1.0 * sgn, 0.0, 0.02],
                  d2: [0, -1, 0],
                  preset: 'open_palm',
                  elbowSpread: 0.22,
                  elbowDown: -0.04,
                  minChordRatio: 0.980,
                  maxChordRatio: 0.992,
                  deskClearance: deskClr,
                  hl: 0.014,
                };
                break;
              }
              case 'fn_make_rain_stack': {
                // Fortnite Make It Rain (left hand): upturned flat palm holding the fat stack of V-Bucks/cash swaying with hip swagger!
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, 0.065 * sgn + 0.045 * sw, 0.285 + 0.025 * Math.abs(sw), 0.265);
                opts = { d1: [-0.35 * sgn, 0.12, 0.92], d2: [0, 0.98, -0.15], preset: 'open_palm', elbowSpread: 0.54, minChordRatio: 0.45, deskClearance: deskClr, hl: 0.020 };
                break;
              }
              case 'fn_make_rain_flick': {
                // Fortnite Make It Rain (right hand): 4-beat rapid cash-bill swipe across left palm `(0.04, 0.28)` -> high diagonal sky fling `(-0.30, 0.68, 0.38)` (> 54cm arc)!
                const cyc = (u * 4) % 1;
                const flick = cyc < 0.62 ? quintic(cyc / 0.62) : 1.0 - quintic((cyc - 0.62) / 0.38);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(0.045, 0.305 * sgn, flick),
                  mix(0.285, 0.685, flick),
                  mix(0.250, 0.385, flick),
                );
                opts = {
                  d1: [mix(-0.25, 0.38 * sgn, flick), mix(0.20, 0.78, flick), 0.65],
                  d2: [0, -0.88, 0.45],
                  preset: flick > 0.42 ? 'splay_wide' : 'open_palm',
                  elbowSpread: 0.66,
                  minChordRatio: mix(0.46, 0.78, flick),
                  deskClearance: deskClr,
                  hl: 0.013,
                };
                break;
              }
              case 'fn_make_rain_sky_toss': {
                // Fortnite Make It Rain B2: tosses remaining whole stack sky-high (`y = 0.74m`) then drops to smug akimbo/peace pose!
                if (u < 0.55) {
                  const tossK = quintic(u / 0.55);
                  target = bodyLocalToWorld(world, rig, mix(0.09, 0.265, tossK) * sgn, mix(0.28, 0.745, tossK), mix(0.26, 0.20, tossK));
                  opts = { d1: [0.28 * sgn, 0.92, 0.26], d2: [0, -0.26, 0.96], preset: 'splay_wide', elbowSpread: 0.60, minChordRatio: 0.52, deskClearance: deskClr, hl: 0.016 };
                } else {
                  const settleK = quintic((u - 0.55) / 0.45);
                  const endPt = side === 'L'
                    ? bodyLocalToWorld(world, rig, 0.205, 0.085, 0.095)
                    : bodyLocalToWorld(world, rig, -0.185, 0.425, 0.285);
                  const highPt = bodyLocalToWorld(world, rig, 0.265 * sgn, 0.745, 0.20);
                  target = highPt.lerp(endPt, settleK);
                  opts = side === 'L'
                    ? { d1: [-0.45, -0.55, 0.70], d2: [0, -0.95, 0.20], preset: 'fist', elbowSpread: 0.92, minChordRatio: 0.46, deskClearance: deskClr, hl: 0.020 }
                    : { d1: [0, 0.96, 0.22], d2: [0, 0, 1], preset: 'v_peace', elbowSpread: 0.60, deskClearance: deskClr, hl: 0.020 };
                }
                break;
              }
              case 'fn_slow_clap_hand': {
                // Fortnite Slow Clap: dramatic wide 58cm opening (`x = ±0.29m`) -> sharp sarcastic meet (`x = ±0.036m`) -> hold -> wide open!
                const cyc = (u * 3) % 1;
                const meet = cyc < 0.36 ? quintic(cyc / 0.36) : (cyc < 0.62 ? 1.0 : 1.0 - quintic((cyc - 0.62) / 0.38));
                target = bodyLocalToWorld(world, rig, mix(0.295, 0.036, meet) * sgn, mix(0.395, 0.340, meet), mix(0.215, 0.290, meet));
                opts = { d1: [-0.20 * sgn, 0.86, 0.46], d2: [-0.94 * sgn, 0, 0.34], preset: 'open_palm', elbowSpread: 0.68, minChordRatio: 0.46, deskClearance: deskClr, hl: 0.015 };
                break;
              }
              case 'fn_tactical_salute': {
                // Fortnite Salute: drops crisply down to straight thigh seam (`y = -0.04m`, u<0.22) then whips up in a full 59cm tactical arc to right brow (`y = 0.55m`)!
                if (u < 0.20) {
                  const prepK = quintic(u / 0.20);
                  target = bodyLocalToWorld(world, rig, mix(0.24, 0.205, prepK) * sgn, mix(0.24, -0.045, prepK), 0.06);
                  opts = { preset: 'martial_palm', elbowSpread: 0.45, minChordRatio: 0.72, deskClearance: deskClr, hl: 0.018 };
                } else {
                  const subU = (u - 0.20) / 0.80;
                  const snap = clamp(anticipationDriveSettle(Math.min(1, subU * 2.1), { ant: 0.05, over: 0.06 }), 0, 1.06);
                  target = bodyLocalToWorld(
                    world,
                    rig,
                    (mix(0.205, 0.145, Math.min(1, snap)) + 0.08 * Math.sin(Math.PI * Math.min(1, snap))) * sgn,
                    mix(-0.045, 0.548, snap),
                    mix(0.06, 0.178, Math.min(1, snap)),
                  );
                  opts = { d1: [-0.66 * sgn, 0.54, 0.52], d2: [0, -0.55, 0.83], preset: 'martial_palm', elbowSpread: 0.92, minChordRatio: 0.46, deskClearance: deskClr, hl: 0.018 };
                }
                break;
              }
              case 'fn_waterworks_wipe_tears': {
                // Fortnite Waterworks: lifts from low waist (`y = 0.06m`) into alternating dramatic fake eye-wiping fists under cheekbones!
                const riseK = u < 0.24 ? quintic(u / 0.24) : 1;
                const wipe = Math.sin(u * Math.PI * 4 * state.cycles + (side === 'L' ? 0 : Math.PI));
                const lowPt = bodyLocalToWorld(world, rig, 0.195 * sgn, 0.055, 0.145);
                const eyePt = bodyLocalToWorld(world, rig, (0.115 + 0.042 * wipe) * sgn, 0.468 + 0.035 * Math.abs(wipe), 0.195);
                target = lowPt.lerp(eyePt, riseK);
                opts = { d1: [-0.35 * sgn, 0.86, 0.35], d2: [0, -0.25, -0.96], preset: 'fist', elbowSpread: 0.68, minChordRatio: 0.46, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'fn_jubilation_sky_fists': {
                // Fortnite Jubilation: rockets from crouched waist (`y = 0.16m`) sky-high (`y = 0.78m`) shaking wildly in unhinged celebration!
                const shootK = u < 0.20 ? quintic(u / 0.20) : 1;
                const shake = Math.sin(u * Math.PI * 10);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (mix(0.14, 0.235, shootK) + 0.045 * shake) * sgn,
                  mix(0.18, 0.775, shootK) + 0.042 * Math.abs(shake),
                  0.135,
                );
                opts = { d1: [0.24 * sgn, 0.95, 0.18], d2: [-0.85 * sgn, 0, 0.50], preset: 'fist', elbowSpread: 0.58, minChordRatio: mix(0.48, 0.84, shootK), deskClearance: deskClr, hl: 0.016 };
                break;
              }
              case 'peace_v': {
                target = bodyLocalToWorld(world, rig, 0.185 * sgn, 0.425, 0.285);
                opts = { d1: [0, 0.96, 0.22], d2: [0, 0, 1], preset: 'v_peace', elbowSpread: 0.60, deskClearance: deskClr, hl: 0.026 };
                break;
              }
              case 'relaxed':
              default: {
                target = isSeated
                  ? state.startPos.clone()
                  : bodyLocalToWorld(world, rig, 0.195 * sgn, -0.03, 0.04);
                opts = { preset: 'relaxed', elbowSpread: 0.52, minChordRatio: 0.46, deskClearance: 0.025, hl: 0.024 };
                break;
              }
            }

            const kB = state.move === 'relaxed' ? quintic(u) : kIn;
            const blended = state.startPos.clone().lerp(target, kB);
            // Anatomical outward arc when swinging vertically past shoulder height (eliminates mid-transition acute elbow fold!)
            const dySpan = Math.abs(target.y - state.startPos.y);
            if (dySpan > 0.24 && kB > 0.01 && kB < 0.99) {
              const arcOut = bodyLocalToWorld(world, rig, 0.22 * sgn, 0, 0.22).sub(bodyLocalToWorld(world, rig, 0, 0, 0));
              blended.addScaledVector(arcOut, Math.sin(Math.PI * kB) * clamp(dySpan / 0.45, 0.4, 1.15));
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
                // B-boy Indian-step Toprock wide diagonal cross-out (+0.21m Z, -0.09m X) & spring bounce back (> 33cm foot excursion!)
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const crossK = bell(u, 0.76);
                const liftL = u < 0.46 ? bell(u / 0.46) * 0.095 : (u > 0.64 ? bell((u - 0.64) / 0.36) * 0.065 : 0);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: -0.098 * crossK * intensity,
                  surgeZ: 0.075 * crossK,
                  bobY: -0.085 * crossK - 0.035 * Math.abs(Math.sin(u * Math.PI * 2)),
                  yawOffset: -0.24 * crossK,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.175, -0.095, crossK), liftL, 0.215 * crossK, new V3()));
                legIk.feet.L.pitch = -0.18 * crossK;
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.155, 0, -0.045 * crossK, new V3()));
                legIk.feet.R.pitch = 0;
                break;
              }
              case 'wide_funk_step': {
                // Wide 39cm funk horse-step with crisp ±10.5cm lateral hip groove (> 21cm pelvis excursion!)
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
                // Classic Locking Scooby-Doo / Skeeter-Rabbit alternating high-knee hop & forward kick (> 30cm foot excursion!)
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
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.125, 0.185 * kickW, 0.235 * kickW, new V3()));
                  legIk.feet.R.pitch = -0.30 * kickW;
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.115, 0, -0.02 * kickW, new V3()));
                  legIk.feet.L.pitch = 0;
                } else {
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.125, 0.185 * kickW, 0.235 * kickW, new V3()));
                  legIk.feet.L.pitch = -0.30 * kickW;
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.115, 0, -0.02 * kickW, new V3()));
                  legIk.feet.R.pitch = 0;
                }
                break;
              }
              case 'locking_point_lunge': {
                // Classic Locking Uncle-Sam forward-diagonal power step lunge & freeze!
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.65), { ant: 0.08, over: 0.07 }), 0, 1.07);
                const liftR = u < 0.36 ? bell(u / 0.36) * 0.085 : 0;
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: -0.085 * snap,
                  surgeZ: 0.105 * snap,
                  bobY: -0.128 * snap,
                  yawOffset: 0.18 * snap,
                });
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.14, -0.195, snap), liftR, 0.215 * snap, new V3()));
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.14, 0.195, snap), 0, -0.105 * snap, new V3()));
                legIk.feet.R.yaw = state.baseYaw - 0.12;
                legIk.feet.L.yaw = state.baseYaw + 0.18;
                break;
              }
              case 'hip_sway_8': {
                // Figure-8 hip walk with ±12.5cm pelvis excursion & alternating heel pops!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.124 * beat * intensity,
                  surgeZ: 0.036 * Math.sin(u * Math.PI * 4 * state.cycles),
                  bobY: -0.064 - 0.032 * Math.abs(beat),
                  yawOffset: -0.14 * beat,
                });
                const popL = Math.max(0, -beat);
                const popR = Math.max(0, beat);
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.158, 0.032 * popL, 0.03 * popL, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.158, 0.032 * popR, 0.03 * popR, new V3()));
                legIk.feet.L.toePitch = popL * 0.26;
                legIk.feet.R.toePitch = popR * 0.26;
                break;
              }
              case 'deep_dab_lunge': {
                // Deep athletic Dab side-lunge (`args.side === 'R'` mirrors to right lunge for Infinite Dab rapid L <-> R swaps!)
                const dir = state.lungeSide === 'R' ? 1 : -1;
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.65), { ant: 0.08, over: 0.07 }), 0, 1.07);
                const springArc = u < 0.34 ? bell(u / 0.34) : 0;
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.135 * dir * snap,
                  surgeZ: 0.035 * snap,
                  bobY: -0.138 * snap + 0.065 * springArc,
                  yawOffset: 0.18 * dir * snap,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.10, 0.225, snap), dir > 0 ? springArc * 0.065 : 0, -0.065 * dir * snap, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.10, -0.225, snap), dir < 0 ? springArc * 0.065 : 0, 0.065 * dir * snap, new V3()));
                legIk.feet.L.yaw = state.baseYaw + 0.14;
                legIk.feet.R.yaw = state.baseYaw - 0.14;
                break;
              }
              case 'demi_pointe_bourree': {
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
                const spinK = u < 0.18 ? 0 : (u < 0.82 ? quintic(Math.min(1, (u - 0.18) / 0.34)) : 1 - quintic((u - 0.82) / 0.18));
                const squatK = u > 0.34 ? bell((u - 0.34) / 0.66, 0.65) : 0;
                const stepOsc = (u > 0.16 && u < 0.52) ? Math.sin(((u - 0.16) / 0.36) * Math.PI * 2) : 0;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  surgeZ: -0.08 * spinK,
                  bobY: -0.405 * squatK,
                  yawOffset: mix(0.14 * (1 - quintic(u)), 2.95, spinK),
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.132, Math.max(0, stepOsc) * 0.045, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.132, Math.max(0, -stepOsc) * 0.045, 0, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw + 0.08;
                legIk.feet.R.yaw = legIk.rootYaw - 0.08;
                break;
              }
              case 'takarajima_diamond_step': {
                // Original Sakanaction MV iconic wide 4-beat Diamond Step (Jazz Square: > 44cm foot span & 21cm pelvis diamond travel)!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const seg = u * 4;
                let rPos, lPos, swX = 0, sgZ = 0;
                if (seg < 1) {
                  // Beat 1: Right foot crosses boldly in front of Left (+0.09, +0.20)
                  const k = quintic(seg);
                  rPos = [mix(-0.13, 0.09, k), bell(seg) * 0.085, mix(0, 0.20, k)];
                  lPos = [0.13, 0, 0];
                  swX = 0.065 * k; sgZ = 0.085 * k;
                } else if (seg < 2) {
                  // Beat 2: Left foot steps out wide left-back (+0.23, -0.13)
                  const t = seg - 1, k = quintic(t);
                  rPos = [0.09, 0, 0.20];
                  lPos = [mix(0.13, 0.23, k), bell(t) * 0.080, mix(0, -0.13, k)];
                  swX = mix(0.065, 0.115, k); sgZ = mix(0.085, -0.035, k);
                } else if (seg < 3) {
                  // Beat 3: Right foot steps wide back-right (-0.22, -0.13) forming the wide diamond base
                  const t = seg - 2, k = quintic(t);
                  rPos = [mix(0.09, -0.22, k), bell(t) * 0.085, mix(0.20, -0.13, k)];
                  lPos = [0.23, 0, -0.13];
                  swX = mix(0.115, -0.095, k); sgZ = mix(-0.035, -0.085, k);
                } else {
                  // Beat 4: Left foot steps forward-together completing the crisp 4-corner diamond!
                  const t = seg - 3, k = quintic(t);
                  rPos = [mix(-0.22, -0.13, k), 0, mix(-0.13, 0, k)];
                  lPos = [mix(0.23, 0.13, k), bell(t) * 0.080, mix(-0.13, 0.05 * (1 - k), k)];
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
                  surgeZ: 0.072 * thrust + 0.035 * kIn,
                  bobY: -0.120 * kIn - 0.055 * thrust,
                  yawOffset: -0.14 * sway,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.10, 0.220, kIn), stompL, 0.02 * stompL, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.10, -0.220, kIn), stompR, 0.02 * stompR, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw + 0.24 * kIn;
                legIk.feet.R.yaw = legIk.rootYaw - 0.24 * kIn;
                break;
              }
              case 'mengnan_tornado_spin_360': {
                // 猛男新宝岛「龙卷风摧毁停车场」: traveling 360° hurricane pivot spin + wide power stomp settle (> 38cm foot excursion)!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const spinK = u < 0.78 ? quintic(u / 0.78) : 1;
                const stomp = u >= 0.78 ? bell((u - 0.78) / 0.22) : 0;
                const ang = Math.PI * 2.0 * spinK;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.075 * Math.sin(ang),
                  surgeZ: 0.055 * (1 - Math.cos(ang)),
                  bobY: -0.075 - 0.055 * stomp,
                  yawOffset: ang,
                });
                const stepLiftL = u < 0.78 ? Math.max(0, Math.sin(u * Math.PI * 6)) * 0.075 : 0;
                const stepLiftR = u < 0.78 ? Math.max(0, -Math.sin(u * Math.PI * 6)) * 0.075 : stomp * 0.070;
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.175, stepLiftL, 0.04 * Math.sin(ang), new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.175, stepLiftR, -0.04 * Math.sin(ang), new V3()));
                legIk.feet.L.yaw = legIk.rootYaw + 0.14;
                legIk.feet.R.yaw = legIk.rootYaw - 0.14;
                break;
              }
              case 'fn_default_slide_step': {
                // Fortnite Default Dance B3: sharp lateral Turk slide-step (+0.18m X) -> step-together clap bounce!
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
                // Fortnite Floss: rapid high-amplitude ±18cm (36cm span!) lateral hip thrust strictly 180-deg anti-phase to arms!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const ph = u * Math.PI * 2 * state.cycles;
                const hip = Math.sin(ph);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.182 * hip * intensity,
                  bobY: -0.068 - 0.032 * Math.abs(hip),
                  yawOffset: -0.12 * hip,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.168, 0, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.168, 0, 0, new V3()));
                legIk.feet.L.roll = -0.12 * hip;
                legIk.feet.R.roll = -0.12 * hip;
                legIk.feet.L.yaw = state.baseYaw + 0.10;
                legIk.feet.R.yaw = state.baseYaw - 0.10;
                break;
              }
              case 'fn_orange_knee_twist': {
                // Fortnite Orange Justice: deep 16cm rubber-leg knee bounce + ±11.5cm hip snap + pigeon-toe/out-toe foot swivel!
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
                // Fortnite Take the L: exuberant alternating lateral calf-kick hops (21cm high kick, ±27cm lateral whip, 12cm vertical hop)!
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
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.13 + 0.165 * kickW, 0.205 * kickW, 0.145 * kickW, new V3()));
                  legIk.feet.L.pitch = -0.32 * kickW;
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.10, kickW * 0.025, 0, new V3()));
                  legIk.feet.R.pitch = 0;
                } else {
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.13 - 0.165 * kickW, 0.205 * kickW, 0.145 * kickW, new V3()));
                  legIk.feet.R.pitch = -0.32 * kickW;
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.10, kickW * 0.025, 0, new V3()));
                  legIk.feet.L.pitch = 0;
                }
                break;
              }
              case 'fn_griddy_heel_tap': {
                // Fortnite Get Griddy: bouncy forward heel-dig skips (+0.23m Z heel tap, -0.08m back step, 11cm vertical skip)!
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
                // Fortnite Hype / Shoot Dance: energetic left-leg hop + 29cm-high / 36cm-forward right leg kick on every hammer slam!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const slam = 0.5 - 0.5 * Math.cos(u * Math.PI * 2 * state.cycles);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.055 + 0.035 * slam,
                  surgeZ: 0.055 * slam,
                  bobY: -0.025 - 0.115 * slam,
                  yawOffset: 0.16,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.095, (1 - slam) * 0.052, -0.02 * slam, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.125, 0.03 + 0.265 * slam, -0.03 + 0.365 * slam, new V3()));
                legIk.feet.R.pitch = -0.34 * slam;
                break;
              }
              case 'fn_best_mates_kick_step': {
                // Fortnite Best Mates: exuberant high side-forward leg kick march (±24cm X, 20cm high) synced with overhead rainbow swings!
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
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.115 + 0.135 * liftL, 0.205 * liftL, 0.175 * liftL, new V3()));
                legIk.feet.L.pitch = -0.26 * liftL;
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.115 - 0.135 * liftR, 0.205 * liftR, 0.175 * liftR, new V3()));
                legIk.feet.R.pitch = -0.26 * liftR;
                break;
              }
              case 'fn_carlton_step_sway': {
                // Fortnite Fresh (The Carlton): wide ±16.5cm lateral travel step-touch with deep bouncy hip pop Left <-> Right (> 33cm excursion)!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                const pop = Math.abs(Math.sin(u * Math.PI * 4 * state.cycles));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.165 * sw,
                  bobY: -0.052 - 0.075 * pop,
                  yawOffset: -0.15 * sw,
                });
                const stepL = Math.max(0, sw);
                const stepR = Math.max(0, -sw);
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.145 + 0.095 * stepL, 0.045 * Math.sin(stepL * Math.PI), 0.03 * stepL, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.145 - 0.095 * stepR, 0.045 * Math.sin(stepR * Math.PI), 0.03 * stepR, new V3()));
                break;
              }
              case 'fn_billy_bounce_step': {
                // Fortnite Billy Bounce: loose rubber-legged high-foot bounce march (19cm foot lift + ±0.30 rad foot swivel + ±10.5cm groove)!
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
                  yawOffset: 0.14 * s,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.145 + 0.055 * liftL, 0.190 * liftL, 0.145 * liftL, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.145 - 0.055 * liftR, 0.190 * liftR, 0.145 * liftR, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw + 0.30 * s;
                legIk.feet.R.yaw = legIk.rootYaw + 0.30 * s;
                legIk.feet.L.pitch = -0.24 * liftL;
                legIk.feet.R.pitch = -0.24 * liftR;
                break;
              }
              case 'fn_boogie_disco_step': {
                // Fortnite Boogie Down: classic 70s disco wide side-lunge & sharp hip pop (±15cm sway, -15cm disco dip)!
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
                // Fortnite Squat Kick: deep Cossack squat + alternating 35cm forward heel kicks!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const cyc = (u * state.cycles) % 1;
                const isL = cyc < 0.5;
                const sub = isL ? cyc * 2 : (cyc - 0.5) * 2;
                const kickW = bell(sub, 0.76);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: (isL ? -0.065 : 0.065) * kickW,
                  bobY: -0.355 * kIn - 0.030 * (1 - kickW),
                });
                if (isL) {
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.115, 0.145 * kickW, 0.355 * kickW, new V3()));
                  legIk.feet.L.pitch = -0.44 * kickW;
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.135, 0, 0, new V3()));
                  legIk.feet.R.pitch = 0;
                } else {
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.115, 0.145 * kickW, 0.355 * kickW, new V3()));
                  legIk.feet.R.pitch = -0.44 * kickW;
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.135, 0, 0, new V3()));
                  legIk.feet.L.pitch = 0;
                }
                break;
              }
              case 'fn_crown_royal_bow_step': {
                // Fortnite Crowning Achievement B1: ceremonial royal step-back lunge (-0.23m Z, -0.15m curtsy dip) -> rises proudly forward!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const bowW = u < 0.56 ? bell(u / 0.56, 0.80) : 0;
                const riseW = u >= 0.56 ? quintic((u - 0.56) / 0.44) : 0;
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.055 * riseW,
                  surgeZ: -0.085 * bowW + 0.045 * riseW,
                  bobY: -0.155 * bowW - 0.035 * riseW,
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
                // Fortnite Laugh It Up: wide-stance uncontrollable laughing rock + 14cm high alternating foot stomps (> 26cm excursion)!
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
                // Fortnite T-Pose: heels snapped narrowly together, dead-still statue posture!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  bobY: -0.008,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.058, 0, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.058, 0, 0, new V3()));
                legIk.feet.L.yaw = state.baseYaw;
                legIk.feet.R.yaw = state.baseYaw;
                break;
              }
              case 'fn_slow_clap_weight_shift': {
                // Fortnite Slow Clap B1: deliberate sarcastic wide side-step & cocked-hip weight shift (±13.5cm sway, 24cm foot step)!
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
                // Fortnite Waterworks B1: drops into a hunched sobbing knee-bend crouch (-0.165m pelvis drop) with sobbing knee quivers!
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
                // Fortnite Jubilation: explosive spring up + rapid 12.5cm celebratory tippy-tap feet & ±8cm joyful hip wiggle!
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
                const shift = quintic(Math.min(1, u * 1.4)) * 0.115 * dir;
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.145, dir > 0 ? stomp * 0.085 : 0, 0.03 * stomp, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.145, dir < 0 ? stomp * 0.085 : 0, 0.03 * stomp, new V3()));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: shift,
                  bobY: -0.068 - 0.030 * stomp,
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
                  swayX: 0.052 * Math.sin(u * Math.PI * 2) * intensity,
                  bobY: -0.042 - 0.042 * pulse * intensity,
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
                P.shL.x += 0.095 * Math.max(0, snap);
                P.shR.x += 0.095 * Math.max(0, snap);
                break;
              }
              case 'body_wave_s': {
                const ph = u * Math.PI * 2 * state.cycles;
                P.lean.set(
                  0.04 + 0.19 * Math.sin(ph) * intensity,
                  0.07 * Math.cos(ph),
                  -0.11 * Math.cos(ph) * intensity,
                );
                P.shL.y += 0.08 * Math.max(0, Math.sin(ph));
                P.shR.y += 0.08 * Math.max(0, Math.sin(ph));
                break;
              }
              case 'waack_twist': {
                P.lean.set(-0.06 * kIn, 0.24 * beat * intensity, -0.11 * beat);
                break;
              }
              case 'dab_lean': {
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.65), { ant: 0.08, over: 0.06 }), 0, 1.06);
                P.lean.set(0.25 * snap, -0.16 * snap, -0.19 * snap);
                break;
              }
              case 'dab_lean_R': {
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.65), { ant: 0.08, over: 0.06 }), 0, 1.06);
                P.lean.set(0.25 * snap, 0.16 * snap, 0.19 * snap);
                break;
              }
              case 'swan_poise': {
                P.lean.set(-0.06 * kIn, 0.06 * Math.sin(u * Math.PI * 2), 0.08 * Math.sin(u * Math.PI * 2));
                break;
              }
              case 'tango_arch': {
                const w = quintic(Math.min(1, u * 1.6));
                P.lean.set(-0.15 * w, 0.22 * w, 0.14 * w);
                break;
              }
              case 'level_shoulders_iso': {
                P.lean.set(state.defaultPitch, 0, 0);
                break;
              }
              case 'dunhuang_s_curve': {
                const w = bell(u, 0.45);
                P.lean.set(-0.08 * w, 0.15 * w, -0.22 * w * intensity);
                break;
              }
              case 'dorm_forward_groove': {
                const pulse = Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                P.lean.set(0.125 + 0.048 * pulse * intensity, 0.045 * Math.sin(u * Math.PI * 2 * state.cycles), -0.035 * beat);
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
                const curlW = u > 0.30 ? bell((u - 0.30) / 0.70, 0.68) : 0;
                P.lean.set(0.04 + 0.54 * curlW, 0, 0);
                P.shL.x += 0.10 * curlW;
                P.shR.x += 0.10 * curlW;
                break;
              }
              case 'mengnan_belly_wave_thrust': {
                // C位猛男灵魂鼓点甩肚皮: deep S-wave chest-back/belly-forward whip + rhythmic shoulder bounce!
                const ph = u * Math.PI * 2 * state.cycles;
                const thrust = Math.sin(ph);
                const wave = Math.cos(ph * 2);
                P.lean.set((-0.225 * Math.abs(thrust) + 0.075 * wave) * intensity, 0.15 * thrust, -0.18 * thrust);
                P.shL.x += 0.075 * Math.abs(thrust);
                P.shR.x += 0.075 * Math.abs(thrust);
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
                // 秦王扫六合: commanding horizontal torso twist driving massive AOE sweeps!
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
                P.lean.set(0.08 + 0.19 * Math.sin(ph * 2), 0.14 * Math.cos(ph), -0.16 * Math.sin(ph));
                break;
              }
              case 'fn_griddy_lean_drop': {
                const bob = Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                P.lean.set(0.23 * kIn + 0.06 * bob, 0.05 * Math.sin(u * Math.PI * 2 * state.cycles), 0);
                P.shL.x += 0.07 * kIn;
                P.shR.x += 0.07 * kIn;
                break;
              }
              case 'fn_crown_bow_rise': {
                // Fortnite Crowning Achievement B1: noble curtsy bow (+0.22 rad) -> proud upright chest arch (-0.09 rad)!
                const bowW = u < 0.52 ? bell(u / 0.52, 0.78) : 0;
                const proudW = u >= 0.52 ? quintic((u - 0.52) / 0.48) : 0;
                P.lean.set(0.22 * bowW - 0.09 * proudW, 0.06 * proudW, 0.05 * proudW);
                break;
              }
              case 'fn_laugh_throw_back': {
                // Fortnite Laugh It Up B1: exaggerated torso THROW-BACK (`P.lean.x = -0.24 rad`!) + laughing shoulder shake!
                const rock = Math.sin(u * Math.PI * 6);
                P.lean.set(-0.235 * kIn + 0.045 * rock, -0.05 * kIn, 0.08 * rock);
                P.shL.x += 0.064 * Math.abs(rock);
                P.shR.x += 0.064 * Math.abs(rock);
                break;
              }
              case 'fn_laugh_wheeze_fold': {
                // Fortnite Laugh It Up B2: doubles over forward (`+0.31 rad`) slapping knee wheezing, then rises wiping tears!
                const foldW = u < 0.62 ? quintic(Math.min(1, u * 2.5)) : 1.0 - 0.55 * quintic((u - 0.62) / 0.38);
                const shake = Math.abs(Math.sin(u * Math.PI * 8));
                P.lean.set(0.31 * foldW + 0.04 * shake, 0.05 * Math.sin(u * Math.PI * 4), 0.06 * Math.sin(u * Math.PI * 4));
                P.shL.x += 0.062 * shake;
                P.shR.x += 0.062 * shake;
                break;
              }
              case 'fn_waterworks_hunch_sob': {
                // Fortnite Waterworks B1: dramatic hunched sobbing torso (+0.34 rad) with trembling shoulders!
                const sob = Math.abs(Math.sin(u * Math.PI * 8));
                P.lean.set(0.34 * kIn + 0.045 * sob, 0.05 * Math.sin(u * Math.PI * 3), 0.06 * Math.sin(u * Math.PI * 3));
                P.shL.x += 0.065 * sob;
                P.shR.x += 0.065 * sob;
                break;
              }
              case 'fn_tpose_statue_spine': {
                P.lean.set(0.0, 0.0, 0.0);
                break;
              }
              case 'zombie_hunch': {
                if (world?.joints) world.joints.globalOverride = { ...(world.joints.globalOverride || {}), allowShrug: true };
                const jerk = beatSnapWave(u * Math.PI * 2 * state.cycles, 2.0);
                P.lean.set(0.19 * kIn, -0.08 * jerk, 0.16 * kIn + 0.05 * jerk);
                P.shL.x += 0.13 * kIn;
                P.shR.x += 0.06 * kIn;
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
                const snap = quintic(Math.min(1, u * 1.75));
                P.headFollow = 0.25;
                P.head.x += 0.42 * snap;
                P.head.y += -0.48 * snap;
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.24 });
                break;
              }
              case 'dab_tuck_look_L': {
                const snap = quintic(Math.min(1, u * 1.75));
                P.headFollow = 0.25;
                P.head.x += 0.42 * snap;
                P.head.y += 0.48 * snap;
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.24 });
                break;
              }
              case 'fierce_vogue_chin': {
                P.gaze.copy(cam);
                P.headFollow = 0.80;
                P.head.x -= 0.10;
                P.head.z += 0.13 * Math.sin(u * Math.PI * 2);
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
                P.head.x += 0.08 * Math.abs(beat);
                P.head.z += 0.09 * beat;
                rig.setMorph('Fcl_MTH_Fun', 0.58);
                rig.setMorph('Fcl_EYE_Fun', 0.50);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.42 });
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
                P.head.y += 0.0;
                P.head.z += 0.07 * Math.sin(u * Math.PI * 4);
                rig.setMorph('Fcl_MTH_Joy', 0.82 * snapK);
                rig.setMorph('Fcl_MTH_Fun', 0.45 * snapK);
                rig.setMorph('Fcl_EYE_Joy', 0.68 * snapK);
                rig.setMorph('Fcl_BRW_Fun', 0.55 * snapK);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.78 });
                break;
              }
              case 'dorm_break_laugh_duck': {
                const duckK = u > 0.25 ? quintic(Math.min(1, (u - 0.25) / 0.45)) : 0;
                P.head.x += 0.24 * duckK;
                rig.setMorph('Fcl_MTH_Joy', 0.75 * (1 - 0.5 * quintic(u)));
                rig.setMorph('Fcl_EYE_Joy', 0.72 * (1 - 0.5 * quintic(u)));
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.60, shy: 0.55 });
                break;
              }
              case 'mengnan_soul_deadpan_stare': {
                // 猛男新宝岛C位精髓：身体越妖娆狂野，脸上越面无表情死盯镜头直击灵魂深处!
                // When `tiltSide` ('L' or 'R') is set (e.g. Baboon Head-Scratch), head tilts rhythmically into the scratching paw!
                clearChannelFaceMorphs(rig, P);
                P.gaze.copy(cam);
                P.headFollow = 0.92;
                P.blink = false;
                P.lid = 0.04;
                P.expr.happy = 0;
                if (state.tiltSide === 'L' || state.tiltSide === 'R') {
                  const tSgn = state.tiltSide === 'L' ? 1 : -1;
                  const rake = Math.sin(u * Math.PI * 2 * (state.cycles * 1.75));
                  P.head.z += 0.17 * tSgn + 0.042 * rake;
                  P.head.x -= 0.03;
                }
                break;
              }
              case 'fn_smug_taunt_grin': {
                P.gaze.copy(cam);
                P.headFollow = 0.85;
                P.head.z += 0.12 * Math.sin(u * Math.PI * 2 * state.cycles);
                P.head.x -= 0.05;
                rig.setMorph('Fcl_MTH_Fun', 0.72);
                rig.setMorph('Fcl_EYE_Fun', 0.55);
                rig.setMorph('Fcl_BRW_Fun', 0.55);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.55 });
                break;
              }
              case 'fn_donkey_laugh_head': {
                const shake = Math.sin(u * Math.PI * 8);
                P.gaze.copy(cam);
                P.headFollow = 0.82;
                P.head.x += -0.14 + 0.07 * Math.abs(shake);
                P.head.z += 0.11 * shake;
                rig.setMorph('Fcl_MTH_Joy', 0.88);
                rig.setMorph('Fcl_MTH_A', 0.44);
                rig.setMorph('Fcl_EYE_Joy', 0.82);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.85 });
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
