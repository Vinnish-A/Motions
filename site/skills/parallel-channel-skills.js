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
    'mengnan_tornado_spin_360',
    'fn_floss_hip_swing',
    'fn_orange_knee_twist',
    'fn_take_l_kick_hop',
    'fn_griddy_heel_tap',
    'fn_hype_shoot_hop',
    'fn_best_mates_kick_step',
    'fn_carlton_step_sway',
    'fn_squat_cossack_kick',
    'fn_tpose_rigid_stand',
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
    'mengnan_qinwang_sweep_twist',
    'fn_floss_counter_torso',
    'fn_orange_torso_pump',
    'fn_griddy_lean_drop',
    'fn_laugh_throw_back',
    'fn_tpose_statue_spine',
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
    'mengnan_xianren_sky_point',
    'mengnan_baboon_head_scratch',
    'mengnan_qinwang_aoe_sweep',
    'mengnan_tornado_windmill_arm',
    'mengnan_thankyou_heart',
    'fn_default_barrel_roll',
    'fn_default_cross_arms',
    'fn_floss_arm_sweep',
    'fn_orange_alternating_whip',
    'fn_take_l_forehead',
    'fn_griddy_swing_back',
    'fn_griddy_eye_goggles',
    'fn_hype_hammer_pump',
    'fn_best_mates_rainbow',
    'fn_carlton_swing',
    'fn_pony_lasso_whirl',
    'fn_pony_rein_hold',
    'fn_crown_pillow_present',
    'fn_crown_one_finger',
    'fn_laugh_point_mock',
    'fn_laugh_belly_hold',
    'fn_tpose_horizontal_arm',
    'fn_make_rain_stack',
    'fn_make_rain_flick',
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

            switch (state.move) {
              case 'akimbo': {
                target = bodyLocalToWorld(world, rig, 0.202 * sgn, 0.085, 0.095);
                opts = { d1: [-0.45 * sgn, -0.55, 0.70], d2: [0, -0.95, 0.20], preset: 'fist', elbowSpread: 0.94, minChordRatio: 0.45, deskClearance: deskClr, hl: 0.030 };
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
                // True unmistakable Dab: bent front forearm sweeping horizontally across brow/upper chest (`interior elbow >= 66°`)!
                target = bodyLocalToWorld(world, rig, -0.055 * sgn, 0.465, 0.215);
                opts = {
                  d1: [-0.96 * sgn, 0.16, 0.14],
                  d2: [0, -0.16, -0.98],
                  preset: 'martial_palm',
                  elbowSpread: 0.94,
                  elbowDown: 0.08,
                  minChordRatio: 0.56,
                  deskClearance: deskClr,
                  hl: 0.022,
                };
                break;
              }
              case 'dab_sky_shoot': {
                // True unmistakable Dab: OTHER arm shooting ruler-straight diagonally up-outward (`minChordRatio: 0.93`)!
                target = bodyLocalToWorld(world, rig, 0.445 * sgn, 0.655, -0.035);
                opts = {
                  d1: [0.84 * sgn, 0.54, -0.06],
                  d2: [0, -0.54, 0.84],
                  preset: 'martial_palm',
                  elbowSpread: 0.76,
                  minChordRatio: 0.93,
                  maxChordRatio: 0.980,
                  deskClearance: deskClr,
                  hl: 0.020,
                };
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
                // True Dunhuang Reverse Pipa (`反弹琵琶`): BOTH hands raised to LEFT-HIGH (+X) diagonal behind/beside neck & left shoulder!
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
                // True Dunhuang Reverse Pipa (`反弹琵琶`): right hand crosses UP-LEFT (+X) beside upper shoulder plucking pipa strings!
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
              case 'dorm_overhead_churn_pump': {
                // Video #01..#07 (0.00s-1.50s): Towering crown-clearing vertical fist churn (42cm travel: 0.33m <-> 0.75m!) + brief #04 paw hook!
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
                // Video #08..#14 (1.75s-3.25s): Brisk mid-chest alternating fist roll (0..58%) -> deep hip-level downward wind-up swing (#12..#14)!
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
                // Video #15..#26 (3.50s-6.25s): Both arms soaring high above crown height (`y = 0.72..0.77m`) waving joyfully!
                const ph = u * Math.PI * 2 * state.cycles;
                const pump = Math.sin(ph + (side === 'R' ? 0.18 : -0.18));
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.185 + 0.030 * Math.cos(ph)) * sgn,
                  0.705 + 0.065 * pump,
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
                // Video #27..#30 (6.50s-7.25s): Staggered chest guard (#27-#28) -> crisp double-hand gather in front of nose/chin (#30)!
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
                // Video #31..#34 (7.50s-8.25s) back/left arm: towering sky-punching cheer fist well above hair crown while grinning at camera!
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
                // Video #31..#34 (7.50s-8.25s) foreground/right arm: wide horizontal forearm sweep across belly/waist!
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
                // Video #35..#38 (8.50s-9.25s): Drops arms straight down (#35, u<0.22) -> clasps crown/sides of head in deep crouched ball (#38)!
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
                // Original Sakanaction MV crisp wide straight-arm high cheerleader diagonal (`\` or `/`)!
                const pulse = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, 0.305 * sgn, 0.655 + 0.035 * pulse, 0.185);
                opts = { d1: [0.52 * sgn, 0.82, 0.22], d2: [0, -0.25, 0.96], preset: 'soft_fist', elbowSpread: 0.54, deskClearance: deskClr, hl: 0.022 };
                break;
              }
              case 'takarajima_diag_cheer_low': {
                // Original Sakanaction MV crisp wide straight-arm low counter-diagonal!
                const pulse = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, 0.295 * sgn, 0.055 - 0.025 * pulse, 0.185);
                opts = { d1: [0.55 * sgn, -0.78, 0.28], d2: [0, -1, 0], preset: 'soft_fist', elbowSpread: 0.48, deskClearance: deskClr, hl: 0.022 };
                break;
              }
              case 'mengnan_belly_pump_elbows': {
                // Mengnan C-position B1: flared elbows & fists pumping rhythmically at rib/waist level with every belly thrust!
                const ph = u * Math.PI * 2 * state.cycles;
                const thrust = Math.sin(ph);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.235 + 0.045 * Math.abs(thrust)) * sgn,
                  0.225 + 0.055 * thrust,
                  0.195 + 0.045 * Math.max(0, -thrust),
                );
                opts = { d1: [-0.35 * sgn, 0.15, 0.92], d2: [0, -1, 0], preset: 'soft_fist', elbowSpread: 0.85, deskClearance: deskClr, hl: 0.022 };
                break;
              }
              case 'mengnan_row_chest_punch': {
                // Mengnan C-position B2: SYNCHRONIZED parallel cross-body double-oar rowing pull (both arms sweep L <-> R together against hip counter-sway!)
                const row = Math.sin(u * Math.PI * 2 * state.cycles);
                const lx = 0.135 * sgn + 0.165 * row;
                target = bodyLocalToWorld(
                  world,
                  rig,
                  lx,
                  0.305 + 0.055 * Math.cos(u * Math.PI * 4 * state.cycles),
                  0.275 + 0.045 * (1 - Math.abs(row)),
                );
                opts = { d1: [0.38 * row, 0.28, 0.88], d2: [0, -1, 0], preset: 'soft_fist', elbowSpread: 0.72, deskClearance: deskClr, hl: 0.020 };
                break;
              }
              case 'mengnan_xianren_sky_point': {
                // 猛男新宝岛「仙人指路」: towering heaven-piercing index finger 12cm above crown swaying in the wind!
                const sway = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  (0.215 + 0.075 * sway * sgn) * sgn,
                  0.765 + 0.025 * Math.abs(sway),
                  0.115,
                );
                opts = { d1: [0.22 * sway, 0.96, 0.16], d2: [0, 0, 1], preset: 'num_1', elbowSpread: 0.50, deskClearance: deskClr, hl: 0.020 };
                break;
              }
              case 'mengnan_baboon_head_scratch': {
                // 猛男新宝岛「狒狒挠头」: iconic rounded diamond ape-arms arched HIGH above the crown (`y = 0.72..0.77m`) scratching wildly!
                const windSway = Math.sin(u * Math.PI * 2 * state.cycles);
                const scratch = Math.sin(u * Math.PI * 8 * state.cycles + (side === 'L' ? 0 : Math.PI));
                target = bodyLocalToWorld(
                  world,
                  rig,
                  0.185 * sgn - 0.055 * windSway,
                  0.745 + 0.030 * scratch,
                  0.115,
                );
                opts = {
                  d1: [-0.55 * sgn, 0.76, 0.32],
                  d2: [-0.82 * sgn, -0.45, 0.35],
                  preset: 'cat_paw',
                  elbowSpread: 0.92,
                  elbowDown: 0.22,
                  minChordRatio: 0.52,
                  deskClearance: deskClr,
                  hl: 0.022,
                };
                break;
              }
              case 'mengnan_qinwang_aoe_sweep': {
                // 猛男新宝岛 C位 Solo「秦王扫六合」: massive synchronized 72cm horizontal chest-level AOE cleave!
                const sweep = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  0.195 * sgn + 0.185 * sweep,
                  0.375 + 0.035 * Math.abs(sweep),
                  0.295 - 0.045 * Math.abs(sweep),
                );
                opts = {
                  d1: [0.58 * sweep, 0.14, 0.80],
                  d2: [0, -1, 0],
                  preset: 'splay_wide',
                  elbowSpread: 0.72,
                  deskClearance: deskClr,
                  hl: 0.020,
                };
                break;
              }
              case 'mengnan_tornado_windmill_arm': {
                // 猛男新宝岛「龙卷风摧毁停车场」: asymmetric hurricane blades (L arm arched high overhead, R arm flung wide horizontally + vertical wave)!
                const om = u * Math.PI * 4;
                if (side === 'L') {
                  target = bodyLocalToWorld(world, rig, 0.245, 0.655 + 0.045 * Math.sin(om), 0.205);
                  opts = { d1: [0.35, 0.90, 0.25], d2: [0, -0.25, 0.96], preset: 'splay_wide', elbowSpread: 0.62, deskClearance: deskClr, hl: 0.020 };
                } else {
                  target = bodyLocalToWorld(world, rig, -0.355, 0.395 + 0.075 * Math.cos(om), 0.225);
                  opts = { d1: [-0.86, 0.15, 0.48], d2: [0, -1, 0], preset: 'splay_wide', elbowSpread: 0.72, deskClearance: deskClr, hl: 0.020 };
                }
                break;
              }
              case 'mengnan_thankyou_heart': {
                // 破亿猛男致谢双比心 Thank You!
                const pulse = Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                target = bodyLocalToWorld(world, rig, 0.145 * sgn, 0.375 + 0.035 * pulse, 0.275);
                opts = { d1: [-0.12 * sgn, 0.88, 0.45], d2: [-0.75 * sgn, 0, 0.65], preset: 'finger_heart', elbowSpread: 0.58, deskClearance: deskClr, hl: 0.024 };
                break;
              }
              case 'fn_default_barrel_roll': {
                // Fortnite Default Dance (Dance Moves): opening clap (u<0.22) -> chest-level forearm barrel roll!
                if (u < 0.22) {
                  const clapK = bell(u / 0.22);
                  target = bodyLocalToWorld(world, rig, mix(0.18, 0.045, clapK) * sgn, 0.365, 0.275);
                  opts = { d1: [-0.25 * sgn, 0.85, 0.45], d2: [-0.92 * sgn, 0, 0.38], preset: 'open_palm', elbowSpread: 0.62, deskClearance: deskClr, hl: 0.018 };
                } else {
                  const subU = (u - 0.22) / 0.78;
                  const om = subU * Math.PI * 4 * state.cycles + (side === 'L' ? 0 : Math.PI);
                  target = bodyLocalToWorld(world, rig, 0.115 * sgn, 0.345 + 0.068 * Math.cos(om), 0.265 + 0.068 * Math.sin(om));
                  opts = { d1: [-0.75 * sgn, 0.20, 0.62], d2: [0, -1, 0], preset: 'fist', elbowSpread: 0.70, deskClearance: deskClr, hl: 0.018 };
                }
                break;
              }
              case 'fn_default_cross_arms': {
                // Fortnite Default Dance signature sharp crossed-arm chest lock!
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.8), { ant: 0.10, over: 0.07 }), 0, 1.07);
                const cx = side === 'L' ? -0.075 : 0.075;
                const cy = side === 'L' ? 0.315 : 0.265;
                const cz = side === 'L' ? 0.235 : 0.275;
                target = bodyLocalToWorld(world, rig, mix(0.18 * sgn, cx, snap), cy, cz);
                opts = { d1: [-0.82 * sgn, 0.28, 0.48], d2: [0, -0.35, 0.93], preset: 'open_palm', elbowSpread: 0.68, minChordRatio: 0.45, deskClearance: deskClr, hl: 0.020 };
                break;
              }
              case 'fn_floss_arm_sweep': {
                // Fortnite Floss: crisp straight-arm parallel fists (`minChordRatio: 0.76`) sweeping wide ±0.32m strictly 180-deg anti-phase against pelvis!
                const ph = u * Math.PI * 2 * state.cycles;
                const sweep = -Math.sin(ph);
                const frontBack = Math.cos(ph * 0.5);
                const lx = 0.115 * sgn + 0.315 * sweep;
                const lz = frontBack >= 0 ? 0.205 : (Math.abs(lx) > 0.20 ? -0.065 : 0.165);
                target = bodyLocalToWorld(world, rig, lx, 0.055 + 0.065 * Math.abs(sweep), lz);
                opts = { d1: [0.42 * sweep, -0.88, 0.20], d2: [0, -0.25, 0.96], preset: 'fist', elbowSpread: 0.42, minChordRatio: 0.76, deskClearance: deskClr, hl: 0.015 };
                break;
              }
              case 'fn_orange_alternating_whip': {
                // Fortnite Orange Justice: huge anti-phase diagonal whip (sky-high wide y=0.74m <-> cross-knee low y=0.03m)!
                const ph = u * Math.PI * 2 * state.cycles + (side === 'R' ? 0 : Math.PI);
                const w01 = 0.5 + 0.5 * Math.sin(ph);
                target = bodyLocalToWorld(
                  world,
                  rig,
                  mix(-0.045, 0.285, w01) * sgn,
                  mix(0.035, 0.745, w01),
                  mix(0.245, 0.145, w01),
                );
                opts = {
                  d1: [0.22 * sgn, mix(-0.75, 0.92, w01), 0.45],
                  d2: [0, -0.35, 0.93],
                  preset: w01 > 0.5 ? 'splay_wide' : 'open_palm',
                  elbowSpread: 0.58,
                  minChordRatio: 0.45,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'fn_take_l_forehead': {
                // Fortnite Take the L: right-hand 'L' thumb-index gesture held DIRECTLY in front of the center of her forehead!
                const bob = Math.sin(u * Math.PI * 4 * state.cycles);
                target = rig.headWorld(new V3(-0.015, 0.022 + 0.008 * bob, 0.138));
                opts = {
                  d1: [0.0, 0.98, 0.14],
                  d2: [0.0, -0.14, 0.99],
                  preset: 'l_loser',
                  elbowSpread: 0.72,
                  minChordRatio: 0.48,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'fn_griddy_swing_back': {
                // Fortnite Get Griddy B1: arms swing loosely way back behind hips then whip forward!
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, 0.225 * sgn, 0.045 + 0.145 * Math.max(0, sw), mix(-0.085, 0.285, 0.5 + 0.5 * sw));
                opts = { d1: [0.10 * sgn, sw > 0 ? 0.45 : -0.82, sw > 0 ? 0.88 : -0.35], d2: [0, -1, 0], preset: 'open_palm', elbowSpread: 0.52, minChordRatio: 0.45, deskClearance: deskClr, hl: 0.020 };
                break;
              }
              case 'fn_griddy_eye_goggles': {
                // Fortnite Get Griddy B2: iconic OK-sign 'goggles' held right in front of both eyes while bouncing!
                const bob = Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                target = bodyLocalToWorld(world, rig, 0.098 * sgn, 0.495 + 0.022 * bob, 0.195);
                opts = {
                  d1: [-0.25 * sgn, 0.88, 0.38],
                  d2: [0.0, -0.18, 0.98],
                  preset: 'ok_sign',
                  elbowSpread: 0.82,
                  minChordRatio: 0.46,
                  deskClearance: deskClr,
                  hl: 0.020,
                };
                break;
              }
              case 'fn_hype_hammer_pump': {
                // Fortnite Hype / Shoot Dance: huge overhead-to-knee sledgehammer fist slam synced with high forward leg kick!
                const slam = 0.5 - 0.5 * Math.cos(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, 0.165 * sgn, mix(0.655, 0.085, slam), mix(0.185, 0.325, slam));
                opts = { d1: [0, mix(0.88, -0.68, slam), 0.72], d2: [-0.85 * sgn, 0, 0.50], preset: 'fist', elbowSpread: 0.54, minChordRatio: 0.46, deskClearance: deskClr, hl: 0.016 };
                break;
              }
              case 'fn_best_mates_rainbow': {
                // Fortnite Best Mates: rhythmic side-to-side parallel arm swings across torso/hip height (y ≈ chest - 0.08), NOT stuck overhead!
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, 0.095 * sgn + 0.24 * sw, 0.215 + 0.055 * Math.abs(sw), 0.245);
                opts = {
                  d1: [0.68 * sw, -0.38, 0.62],
                  d2: [0, -0.62, -0.78],
                  preset: 'soft_fist',
                  elbowSpread: 0.52,
                  minChordRatio: 0.50,
                  deskClearance: deskClr,
                  hl: 0.020,
                };
                break;
              }
              case 'fn_carlton_swing': {
                // Fortnite Fresh (The Carlton): classy parallel shoulder-height finger-snap swing Left <-> Right!
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                target = bodyLocalToWorld(world, rig, 0.145 * sgn + 0.195 * sw, 0.385 + 0.075 * Math.abs(sw), 0.255);
                opts = { d1: [0.35 * sw, 0.78, 0.50], d2: [0, -0.35, 0.93], preset: 'ok_sign', elbowSpread: 0.64, minChordRatio: 0.45, deskClearance: deskClr, hl: 0.020 };
                break;
              }
              case 'fn_pony_lasso_whirl': {
                // Fortnite Ride the Pony: cowboy overhead circular lasso spin!
                const om = u * Math.PI * 4 * state.cycles;
                target = bodyLocalToWorld(world, rig, (0.185 + 0.095 * Math.cos(om)) * sgn, 0.725 + 0.030 * Math.sin(om), 0.135 + 0.085 * Math.sin(om));
                opts = { d1: [0.25 * Math.cos(om), 0.92, 0.25 * Math.sin(om)], d2: [0, 0, 1], preset: 'fist', elbowSpread: 0.64, minChordRatio: 0.46, deskClearance: deskClr, hl: 0.018 };
                break;
              }
              case 'fn_pony_rein_hold': {
                // Fortnite Ride the Pony: front hand holding invisible pony reins bouncing on the saddle!
                const bob = Math.abs(Math.sin(u * Math.PI * 4 * state.cycles));
                target = bodyLocalToWorld(world, rig, 0.065 * sgn, 0.285 + 0.045 * bob, 0.285);
                opts = { d1: [-0.35 * sgn, 0.15, 0.92], d2: [0, -1, 0], preset: 'fist', elbowSpread: 0.52, minChordRatio: 0.45, deskClearance: deskClr, hl: 0.022 };
                break;
              }
              case 'fn_crown_pillow_present': {
                // Fortnite Crowning Achievement: two upturned palms side-by-side presenting the royal Victory Crown pillow forward!
                const liftK = quintic(Math.min(1, u * 1.45));
                target = bodyLocalToWorld(world, rig, 0.088 * sgn, mix(0.24, 0.415, liftK), mix(0.22, 0.335, liftK));
                opts = { d1: [0, 0.20, 0.98], d2: [0, 0.98, -0.20], preset: 'open_palm', elbowSpread: 0.50, minChordRatio: 0.45, deskClearance: deskClr, hl: 0.024 };
                break;
              }
              case 'fn_crown_one_finger': {
                // Fortnite Crowning Achievement B2: proud #1 Victory Royale boast finger!
                target = bodyLocalToWorld(world, rig, 0.165 * sgn, 0.525, 0.275);
                opts = { d1: [0, 0.96, 0.25], d2: [0, -0.25, 0.96], preset: 'num_1', elbowSpread: 0.60, minChordRatio: 0.46, deskClearance: deskClr, hl: 0.022 };
                break;
              }
              case 'fn_laugh_point_mock': {
                // Fortnite Laugh It Up: lean forward pointing right index finger STRAIGHT at the camera while shaking!
                const shake = Math.sin(u * Math.PI * 8);
                target = bodyLocalToWorld(world, rig, -0.06, 0.275 + 0.026 * shake, 0.365);
                opts = {
                  d1: [0, 0.02, 1.0],
                  d2: [-0.85 * sgn, -0.52, 0],
                  preset: 'num_1',
                  elbowSpread: 0.48,
                  minChordRatio: 0.54,
                  deskClearance: deskClr,
                  hl: 0.018,
                };
                break;
              }
              case 'fn_laugh_belly_hold': {
                // Fortnite Laugh It Up: left hand clutching belly while shoulders shake with mocking laughter!
                const shake = Math.abs(Math.sin(u * Math.PI * 6));
                target = bodyLocalToWorld(world, rig, 0.095 * sgn, 0.145 + 0.028 * shake, 0.215);
                opts = {
                  d1: [-0.68 * sgn, -0.15, 0.72],
                  d2: [0, 0.22, -0.97],
                  preset: 'open_palm',
                  elbowSpread: 0.58,
                  minChordRatio: 0.48,
                  deskClearance: deskClr,
                  hl: 0.022,
                };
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
                // Fortnite Make It Rain (left hand): upturned flat palm holding the fat stack of V-Bucks/cash!
                target = bodyLocalToWorld(world, rig, 0.065 * sgn, 0.305, 0.265);
                opts = { d1: [-0.35 * sgn, 0.12, 0.92], d2: [0, 0.98, -0.15], preset: 'open_palm', elbowSpread: 0.52, minChordRatio: 0.45, deskClearance: deskClr, hl: 0.022 };
                break;
              }
              case 'fn_make_rain_flick': {
                // Fortnite Make It Rain (right hand): rapid 4-Hz forward bill-swiping flick off the left palm!
                const cyc = (u * 4) % 1;
                const flick = quintic(Math.min(1, cyc * 1.4));
                target = bodyLocalToWorld(world, rig, mix(-0.02, 0.14 * sgn, flick), mix(0.335, 0.425, flick), mix(0.245, 0.385, flick));
                opts = { d1: [0.15 * sgn, 0.35, 0.92], d2: [0, -0.92, 0.35], preset: cyc > 0.45 ? 'splay_wide' : 'open_palm', elbowSpread: 0.62, minChordRatio: 0.45, deskClearance: deskClr, hl: 0.014 };
                break;
              }
              case 'fn_slow_clap_hand': {
                // Fortnite Slow Clap: deliberate, sarcastic slow 3-beat clap (`open wide -> sharp meet -> hold -> open`)!
                const cyc = (u * 3) % 1;
                const meet = cyc < 0.38 ? quintic(cyc / 0.38) : (cyc < 0.62 ? 1.0 : 1.0 - quintic((cyc - 0.62) / 0.38));
                target = bodyLocalToWorld(world, rig, mix(0.215, 0.038, meet) * sgn, 0.345, 0.275);
                opts = { d1: [-0.22 * sgn, 0.85, 0.48], d2: [-0.94 * sgn, 0, 0.34], preset: 'open_palm', elbowSpread: 0.60, minChordRatio: 0.45, deskClearance: deskClr, hl: 0.016 };
                break;
              }
              case 'fn_tactical_salute': {
                // Fortnite Salute: crisp military/tactical brow salute (`martial_palm` at temple)!
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.9), { ant: 0.06, over: 0.05 }), 0, 1.05);
                target = bodyLocalToWorld(world, rig, mix(0.19, 0.145, snap) * sgn, mix(0.10, 0.545, snap), 0.175);
                opts = { d1: [-0.65 * sgn, 0.55, 0.52], d2: [0, -0.55, 0.83], preset: 'martial_palm', elbowSpread: 0.90, minChordRatio: 0.46, deskClearance: deskClr, hl: 0.020 };
                break;
              }
              case 'fn_waterworks_wipe_tears': {
                // Fortnite Waterworks: alternating dramatic fake eye-wiping fists under cheekbones!
                const wipe = Math.sin(u * Math.PI * 4 * state.cycles + (side === 'L' ? 0 : Math.PI));
                target = bodyLocalToWorld(world, rig, (0.115 + 0.025 * wipe) * sgn, 0.465 + 0.020 * Math.abs(wipe), 0.185);
                opts = { d1: [-0.35 * sgn, 0.86, 0.35], d2: [0, -0.25, -0.96], preset: 'fist', elbowSpread: 0.66, minChordRatio: 0.46, deskClearance: deskClr, hl: 0.020 };
                break;
              }
              case 'fn_jubilation_sky_fists': {
                // Fortnite Jubilation: both arms thrust sky-high shaking in pure unhinged celebration!
                const shake = Math.sin(u * Math.PI * 8);
                target = bodyLocalToWorld(world, rig, (0.215 + 0.025 * shake) * sgn, 0.745 + 0.032 * Math.abs(shake), 0.135);
                opts = { d1: [0.22 * sgn, 0.95, 0.18], d2: [-0.85 * sgn, 0, 0.50], preset: 'fist', elbowSpread: 0.56, minChordRatio: 0.46, deskClearance: deskClr, hl: 0.018 };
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
              case 'dorm_half_squat_bounce': {
                // Video #01..#30 (0.00s-7.25s): 45-deg screen-right 3/4 profile open horse-squat with continuous elastic 2.2Hz knee bounce!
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
                // Video #31..#34 (7.50s-8.25s): Opens stance slightly toward camera while keeping energetic happy knee bounce!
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
                // Video #35..#38 (8.50s-9.25s): Drops arms upright (#35) -> spins away from camera (#36..#37) -> shy deep squat hide (#38) -> recovers!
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
                // Original Sakanaction MV iconic 4-beat Diamond Step (Jazz Square)!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const seg = u * 4;
                let rPos, lPos, swX = 0, sgZ = 0;
                if (seg < 1) {
                  // Beat 1: Right foot crosses in front of Left
                  const k = quintic(seg);
                  rPos = [mix(-0.11, 0.06, k), bell(seg) * 0.055, mix(0, 0.14, k)];
                  lPos = [0.11, 0, 0];
                  swX = 0.04 * k; sgZ = 0.05 * k;
                } else if (seg < 2) {
                  // Beat 2: Left foot steps out wide left-back
                  const t = seg - 1, k = quintic(t);
                  rPos = [0.06, 0, 0.14];
                  lPos = [mix(0.11, 0.17, k), bell(t) * 0.05, mix(0, -0.08, k)];
                  swX = mix(0.04, 0.08, k); sgZ = mix(0.05, -0.02, k);
                } else if (seg < 3) {
                  // Beat 3: Right foot steps back-right to form diamond base
                  const t = seg - 2, k = quintic(t);
                  rPos = [mix(0.06, -0.15, k), bell(t) * 0.055, mix(0.14, -0.08, k)];
                  lPos = [0.17, 0, -0.08];
                  swX = mix(0.08, -0.06, k); sgZ = -0.05 * k;
                } else {
                  // Beat 4: Left foot steps forward-together completing the diamond!
                  const t = seg - 3, k = quintic(t);
                  rPos = [mix(-0.15, -0.11, k), 0, mix(-0.08, 0, k)];
                  lPos = [mix(0.17, 0.11, k), bell(t) * 0.05, mix(-0.08, 0.04 * (1 - k), k)];
                  swX = mix(-0.06, 0, k); sgZ = mix(-0.05, 0, k);
                }
                const pulse = Math.abs(Math.sin(u * Math.PI * 4));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: swX,
                  surgeZ: sgZ,
                  bobY: -0.042 - 0.032 * pulse,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(lPos[0], lPos[1], lPos[2], new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(rPos[0], rPos[1], rPos[2], new V3()));
                legIk.feet.L.yaw = state.baseYaw;
                legIk.feet.R.yaw = state.baseYaw;
                break;
              }
              case 'mengnan_wide_horse_sway': {
                // 猛男新宝岛标志性双腿大岔开深马步 + 高饱和度左右摆胯与鼓点顶肚!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const sway = Math.sin(u * Math.PI * 2 * state.cycles);
                const thrust = Math.pow(Math.sin(u * Math.PI * 2 * state.cycles), 2);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: -0.118 * sway * intensity,
                  surgeZ: 0.072 * thrust + 0.04 * kIn,
                  bobY: -0.112 * kIn - 0.045 * thrust,
                  yawOffset: -0.14 * sway,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.10, 0.208, kIn), 0, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.10, -0.208, kIn), 0, 0, new V3()));
                legIk.feet.L.yaw = state.baseYaw + 0.18;
                legIk.feet.R.yaw = state.baseYaw - 0.18;
                break;
              }
              case 'mengnan_tornado_spin_360': {
                // 猛男新宝岛「龙卷风摧毁停车场」: wide-stance 360° hurricane pivot spin + power stomp settle!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const spinK = u < 0.78 ? quintic(u / 0.78) : 1;
                const stomp = u >= 0.78 ? bell((u - 0.78) / 0.22) : 0;
                legIk.rootPos.copy(state.baseRoot);
                legIk.rootYaw = state.baseYaw + Math.PI * 2.0 * spinK;
                legIk.pelvisHeight = state.standY - 0.065 - 0.035 * stomp;
                const stepLift = u < 0.78 ? Math.abs(Math.sin(u * Math.PI * 4)) * 0.045 : 0;
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.145, stepLift, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.145, stomp * 0.045, 0, new V3()));
                legIk.feet.L.yaw = legIk.rootYaw + 0.10;
                legIk.feet.R.yaw = legIk.rootYaw - 0.10;
                break;
              }
              case 'fn_floss_hip_swing': {
                // Fortnite Floss: rapid high-amplitude lateral hip thrust strictly anti-phase to arms!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const ph = u * Math.PI * 2 * state.cycles;
                const hip = Math.sin(ph);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.156 * hip * intensity,
                  bobY: -0.058 - 0.022 * Math.abs(hip),
                  yawOffset: -0.10 * hip,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.148, 0, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.148, 0, 0, new V3()));
                legIk.feet.L.yaw = state.baseYaw + 0.08;
                legIk.feet.R.yaw = state.baseYaw - 0.08;
                break;
              }
              case 'fn_orange_knee_twist': {
                // Fortnite Orange Justice: deep rubber-leg knee bounce + alternating pigeon-toe/out-toe twist!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const ph = u * Math.PI * 2 * state.cycles;
                const twist = Math.sin(ph);
                const bounce = Math.abs(Math.sin(ph * 2));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.075 * twist,
                  bobY: -0.085 - 0.075 * bounce,
                  yawOffset: 0.14 * twist,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.155, 0, 0.02 * twist, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.155, 0, -0.02 * twist, new V3()));
                legIk.feet.L.yaw = state.baseYaw + 0.26 * twist;
                legIk.feet.R.yaw = state.baseYaw - 0.26 * twist;
                break;
              }
              case 'fn_take_l_kick_hop': {
                // Fortnite Take the L: alternating side-forward calf kick hop Left <-> Right!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const cyc = (u * state.cycles) % 1;
                const isLeftKick = cyc < 0.5;
                const sub = isLeftKick ? cyc * 2 : (cyc - 0.5) * 2;
                const kickW = bell(sub, 0.78);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: (isLeftKick ? -0.055 : 0.055) * kickW,
                  bobY: -0.048 - 0.038 * (1 - kickW),
                  yawOffset: (isLeftKick ? -0.10 : 0.10) * kickW,
                });
                if (isLeftKick) {
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.13 + 0.11 * kickW, 0.145 * kickW, 0.135 * kickW, new V3()));
                  legIk.feet.L.pitch = -0.26 * kickW;
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.11, 0, 0, new V3()));
                  legIk.feet.R.pitch = 0;
                } else {
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.13 - 0.11 * kickW, 0.145 * kickW, 0.135 * kickW, new V3()));
                  legIk.feet.R.pitch = -0.26 * kickW;
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.11, 0, 0, new V3()));
                  legIk.feet.L.pitch = 0;
                }
                break;
              }
              case 'fn_griddy_heel_tap': {
                // Fortnite Get Griddy: bouncy forward heel-tap trot in place!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const cyc = (u * state.cycles) % 1;
                const isL = cyc < 0.5;
                const sub = isL ? cyc * 2 : (cyc - 0.5) * 2;
                const tapW = bell(sub, 0.75);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  surgeZ: 0.045 * kIn,
                  bobY: -0.055 - 0.042 * tapW,
                });
                if (isL) {
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.105, 0.035 * tapW, 0.175 * tapW, new V3()));
                  legIk.feet.L.pitch = -0.32 * tapW;
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.105, 0, -0.04 * tapW, new V3()));
                  legIk.feet.R.pitch = 0;
                } else {
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.105, 0.035 * tapW, 0.175 * tapW, new V3()));
                  legIk.feet.R.pitch = -0.32 * tapW;
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.105, 0, -0.04 * tapW, new V3()));
                  legIk.feet.L.pitch = 0;
                }
                break;
              }
              case 'fn_hype_shoot_hop': {
                // Fortnite Hype / Shoot Dance: left-leg continuous hop while right leg kicks forward on every hammer slam!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const slam = 0.5 - 0.5 * Math.cos(u * Math.PI * 2 * state.cycles);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.045,
                  bobY: -0.052 - 0.048 * slam,
                  yawOffset: 0.14,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.095, (1 - slam) * 0.025, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.125, 0.04 + 0.215 * slam, 0.05 + 0.285 * slam, new V3()));
                legIk.feet.R.pitch = -0.25 * slam;
                break;
              }
              case 'fn_best_mates_kick_step': {
                // Fortnite Best Mates: energetic high-knee march synced with torso-height side-to-side arm swings!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                const liftL = Math.max(0, -sw);
                const liftR = Math.max(0, sw);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.078 * sw,
                  bobY: -0.045 - 0.035 * Math.abs(sw),
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.115 + 0.05 * liftL, 0.165 * liftL, 0.145 * liftL, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.115 - 0.05 * liftR, 0.165 * liftR, 0.145 * liftR, new V3()));
                break;
              }
              case 'fn_carlton_step_sway': {
                // Fortnite Fresh (The Carlton): wide step-touch with bouncy hip pop Left <-> Right!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const sw = Math.sin(u * Math.PI * 2 * state.cycles);
                const pop = Math.abs(Math.sin(u * Math.PI * 4 * state.cycles));
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.108 * sw,
                  bobY: -0.062 - 0.038 * pop,
                  yawOffset: -0.12 * sw,
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.14 + 0.05 * Math.max(0, sw), 0, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.14 - 0.05 * Math.max(0, -sw), 0, 0, new V3()));
                break;
              }
              case 'fn_squat_cossack_kick': {
                // Fortnite Squat Kick: deep athletic squat (`bobY = -0.22m`, safe kneeFlex ~104°) + alternating forward heel kicks!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const cyc = (u * state.cycles) % 1;
                const isL = cyc < 0.5;
                const sub = isL ? cyc * 2 : (cyc - 0.5) * 2;
                const kickW = bell(sub, 0.76);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: (isL ? -0.055 : 0.055) * kickW,
                  bobY: -0.355 * kIn - 0.025 * (1 - kickW),
                });
                if (isL) {
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.115, 0.135 * kickW, 0.335 * kickW, new V3()));
                  legIk.feet.L.pitch = -0.44 * kickW;
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.135, 0, 0, new V3()));
                  legIk.feet.R.pitch = 0;
                } else {
                  legIk.feet.R.solePos.copy(legIk.localToWorld(-0.115, 0.135 * kickW, 0.335 * kickW, new V3()));
                  legIk.feet.R.pitch = -0.44 * kickW;
                  legIk.feet.L.solePos.copy(legIk.localToWorld(0.135, 0, 0, new V3()));
                  legIk.feet.L.pitch = 0;
                }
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
              case 'fn_jubilation_tippy_taps': {
                // Fortnite Jubilation: rapid 6-Hz celebratory tippy-tap feet + joyful bounce!
                legIk.unlockFoot('L');
                legIk.unlockFoot('R');
                const osc = Math.sin(u * Math.PI * 10);
                setRootPelvisOnly(legIk, state.baseRoot, state.baseYaw, state.standY, {
                  swayX: 0.032 * Math.sin(u * Math.PI * 4),
                  bobY: -0.042 - 0.038 * Math.abs(osc),
                });
                legIk.feet.L.solePos.copy(legIk.localToWorld(0.118, Math.max(0, osc) * 0.055, 0, new V3()));
                legIk.feet.R.solePos.copy(legIk.localToWorld(-0.118, Math.max(0, -osc) * 0.055, 0, new V3()));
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
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.65), { ant: 0.08, over: 0.06 }), 0, 1.06);
                P.lean.set(0.22 * snap, -0.14 * snap, -0.16 * snap);
                break;
              }
              case 'dab_lean_R': {
                const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.65), { ant: 0.08, over: 0.06 }), 0, 1.06);
                P.lean.set(0.22 * snap, 0.14 * snap, 0.16 * snap);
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
              case 'dorm_forward_groove': {
                // Video #01..#26: Engaged forward-leaning hoodie groove pulsing with every knee bounce!
                const pulse = Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                P.lean.set(0.125 + 0.048 * pulse * intensity, 0.045 * Math.sin(u * Math.PI * 2 * state.cycles), -0.035 * beat);
                P.shL.x += 0.045 * pulse;
                P.shR.x += 0.045 * pulse;
                break;
              }
              case 'dorm_coil_dip_surge': {
                // Video #12..#15: Coils torso forward on low waist arm drop, then surges up into overhead wave!
                const coil = u < 0.62 ? 0.11 : mix(0.11, 0.21, bell((u - 0.62) / 0.38));
                P.lean.set(coil, 0.05 * beat, -0.04 * beat);
                break;
              }
              case 'dorm_crouch_curl': {
                // Video #35..#38: Straightens briefly at #35 then curls forward in shy embarrassment squat #38!
                const curlW = u > 0.30 ? bell((u - 0.30) / 0.70, 0.68) : 0;
                P.lean.set(0.04 + 0.54 * curlW, 0, 0);
                P.shL.x += 0.10 * curlW;
                P.shR.x += 0.10 * curlW;
                break;
              }
              case 'mengnan_belly_wave_thrust': {
                // C位猛男灵魂鼓点甩肚皮: pronounced S-wave chest-back/belly-forward whip + rhythmic shoulder bounce!
                const ph = u * Math.PI * 2 * state.cycles;
                const thrust = Math.sin(ph);
                const wave = Math.cos(ph * 2);
                P.lean.set((-0.185 * Math.abs(thrust) + 0.06 * wave) * intensity, 0.12 * thrust, -0.13 * thrust);
                P.shL.x += 0.09 * Math.abs(thrust);
                P.shR.x += 0.09 * Math.abs(thrust);
                break;
              }
              case 'mengnan_wind_sway_torso': {
                // 仙人指路 / 狒狒挠头「随风摇摆」: wide, unmistakable wind-blown side-to-side torso sway!
                const sway = Math.sin(u * Math.PI * 2 * state.cycles);
                P.lean.set(-0.06 * kIn, 0.12 * sway, -0.235 * sway * intensity);
                break;
              }
              case 'mengnan_qinwang_sweep_twist': {
                // 秦王扫六合: commanding horizontal torso twist driving massive 72cm AOE sweeps!
                const sweep = Math.sin(u * Math.PI * 2 * state.cycles);
                P.lean.set(0.08 * kIn, 0.30 * sweep * intensity, -0.10 * sweep);
                break;
              }
              case 'fn_floss_counter_torso': {
                const ph = u * Math.PI * 2 * state.cycles;
                P.lean.set(0.03, -0.08 * Math.sin(ph), 0.15 * Math.sin(ph) * intensity);
                break;
              }
              case 'fn_orange_torso_pump': {
                const ph = u * Math.PI * 2 * state.cycles;
                P.lean.set(0.07 + 0.16 * Math.sin(ph * 2), 0.12 * Math.cos(ph), -0.13 * Math.sin(ph));
                break;
              }
              case 'fn_griddy_lean_drop': {
                const bob = Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                P.lean.set(0.19 * kIn + 0.05 * bob, 0, 0);
                P.shL.x += 0.08 * kIn;
                P.shR.x += 0.08 * kIn;
                break;
              }
              case 'fn_laugh_throw_back': {
                // Mocking taunt forward lean + rhythmic shoulder shake (<= 7.4° clavicle gate!)
                const rock = Math.sin(u * Math.PI * 6);
                P.lean.set(0.18 * kIn + 0.05 * Math.abs(rock), -0.04 * kIn, 0.05 * rock);
                P.shL.x += 0.062 * Math.abs(rock);
                P.shR.x += 0.062 * Math.abs(rock);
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
                // Bow head & pitch nose (+24°) into bent front right arm (-28° yaw)!
                const snap = quintic(Math.min(1, u * 1.75));
                P.headFollow = 0.25;
                P.head.x += 0.42 * snap;
                P.head.y += -0.48 * snap;
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.24 });
                break;
              }
              case 'dab_tuck_look_L': {
                // Bow head & pitch nose (+24°) into bent front left arm (+28° yaw)!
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
              case 'dorm_focus_side_screen': {
                // Video #01..#30 (0.00s-7.25s): Eyes & head locked sideways onto right screen, serious slightly-open mouth focus!
                const sideScreenTarget = new V3(0.55, 1.18, 0.35);
                P.gaze.copy(sideScreenTarget);
                P.headFollow = 0.82;
                P.head.x += 0.055 * Math.abs(Math.sin(u * Math.PI * 2 * state.cycles));
                rig.setMorph('Fcl_MTH_A', 0.16);
                rig.setMorph('Fcl_BRW_Fun', 0.20);
                break;
              }
              case 'dorm_snap_camera_big_grin': {
                // Video #31..#34 (7.50s-8.25s): Sudden head-turn straight to camera with beaming ear-to-ear open grin!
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
                // Video #35..#38 (8.50s-9.25s): Bursts out laughing and tucks chin down shyly while squatting away!
                const duckK = u > 0.25 ? quintic(Math.min(1, (u - 0.25) / 0.45)) : 0;
                P.head.x += 0.24 * duckK;
                rig.setMorph('Fcl_MTH_Joy', 0.75 * (1 - 0.5 * quintic(u)));
                rig.setMorph('Fcl_EYE_Joy', 0.72 * (1 - 0.5 * quintic(u)));
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.60, shy: 0.55 });
                break;
              }
              case 'mengnan_soul_deadpan_stare': {
                // 猛男新宝岛C位精髓：身体越妖娆狂野，脸上越面无表情死盯镜头直击灵魂深处!
                clearChannelFaceMorphs(rig, P);
                P.gaze.copy(cam);
                P.headFollow = 0.94;
                P.blink = false;
                P.lid = 0.04;
                P.expr.happy = 0;
                break;
              }
              case 'fn_smug_taunt_grin': {
                P.gaze.copy(cam);
                P.headFollow = 0.85;
                P.head.z += 0.11 * Math.sin(u * Math.PI * 2 * state.cycles);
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
                P.head.x += 0.04 + 0.05 * Math.abs(shake);
                P.head.z += 0.09 * shake;
                rig.setMorph('Fcl_MTH_Joy', 0.88);
                rig.setMorph('Fcl_MTH_A', 0.42);
                rig.setMorph('Fcl_EYE_Joy', 0.82);
                applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.85 });
                break;
              }
              case 'fn_fake_cry_sob': {
                const sob = Math.sin(u * Math.PI * 6);
                P.head.x += 0.20 + 0.04 * Math.abs(sob);
                P.head.y += 0.08 * sob;
                P.lid = 0.65;
                rig.setMorph('Fcl_BRW_Angry', 0.15);
                rig.setMorph('Fcl_MTH_U', 0.38);
                break;
              }
              case 'fn_sarcastic_half_lid': {
                P.gaze.copy(cam);
                P.headFollow = 0.88;
                P.head.z += 0.13;
                P.lid = 0.38;
                rig.setMorph('Fcl_MTH_Fun', 0.18);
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
