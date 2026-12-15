// Category 9 (M65–M70): Nailoong (奶龙) High-Frequency Signature Poses & Master Belly-Laugh Fallback
// (`site/skills/nailoong-skills.js`).
//
// Includes:
//   - M65 `nailoong_belly_laugh`: 5-phase high-craft full-body belly laugh (憋笑鼓肚蓄势 -> 仰头挺肚双手圆弧捧腹狂笑震肩 ->
//     笑弯腰大幅挥手拍肚+高抬右脚跺地 -> 扶肚直身余波颤笑 -> 指节轻拭右眼角笑泪长舒气平复). Serves both as a marquee
//     Nailoong performance AND as the universal catch-all fallback action ("后面的兜底动作") for unmapped joke requests.
//   - M66 `nailoong_im_nailoong_akimbo`: 「我是奶龙！我才是奶龙！」挺肚双手叉腰得意歪头 + 拇指朝内指自己高频 Pose.
//   - M67 `nailoong_starlight_butt_wiggle`: 「今夜星光闪闪」62°侧后身回头小短爪高频翘臀8字扭屁股摇摆舞.
//   - M68 `nailoong_pout_poke_fingers`: 奶龙委屈巴巴缩肩鼓腮胸前食指尖对戳（坐姿零碰撞高频表情包）.
//   - M69 `nailoong_fire_breath_roar`: 奶龙奶凶鼓腮蓄气迈步前扑亮双龙爪露小虎牙喷火「嗷呜」.
//   - M70 `nailoong_pat_tummy_greedy`: 奶龙惬意后靠摸圆肚拍肚皮 + 打小饱嗝精准轻掩唇前（坐姿高频表情包）.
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
} from './gesture-rhythm-lib.js';

const V3 = THREE.Vector3;

const NAILOONG_MORPHS = [
  'Fcl_MTH_Joy',
  'Fcl_MTH_Fun',
  'Fcl_MTH_Large',
  'Fcl_MTH_A',
  'Fcl_MTH_U',
  'Fcl_MTH_Down',
  'Fcl_MTH_SkinFung',
  'Fcl_HA_Fung1',
  'Fcl_EYE_Joy',
  'Fcl_EYE_Fun',
  'Fcl_EYE_Sorrow',
  'Fcl_EYE_Close_R',
  'Fcl_BRW_Joy',
  'Fcl_BRW_Fun',
  'Fcl_BRW_Sorrow',
  'Momo_EYE_Wide_L',
  'Momo_EYE_Wide_R',
];

function clearNailoongMorphs(rig, P) {
  if (rig) {
    rig.mouthShapes = null;
    rig.eyeOv = null;
    for (const m of NAILOONG_MORPHS) rig.setMorph(m, 0);
  }
  if (P) P.lid = 0.06;
  clearPerformanceMood(rig, P);
}

function setRelaxedSideArms(world, rig, P, k = 1.0, hl = 0.045) {
  for (const [sd, sgn] of [['L', 1], ['R', -1]]) {
    const restPt = bodyLocalToWorld(world, rig, 0.205 * sgn, -0.03, 0.055);
    const pt = k >= 0.999 ? restPt : P[sd].pos.clone().lerp(restPt, k);
    setSafeHandTarget(world, rig, P, sd, pt, {
      d1: [0.06 * sgn, -0.95, 0.28],
      d2: [-0.95 * sgn, -0.08, 0.28],
      preset: 'relaxed',
      elbowSpread: 0.34,
      elbowDown: -0.86,
      hl,
    });
  }
}

function resetStandingClean(world, legIk, P, rig, baseRoot, baseYaw, standY) {
  legIk.rootPos.copy(baseRoot);
  legIk.rootYaw = baseYaw;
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
  clearNailoongMorphs(rig, P);
}

export function registerNailoongSkills(registry) {
  // ===========================================================================
  // M65: `nailoong_belly_laugh` (奶龙捧腹大笑 — 5-phase marquee & catch-all fallback!)
  // ===========================================================================
  registry.register({
    id: 'nailoong_belly_laugh',
    category: 'nailoong_meme',
    zh: 'M65 奶龙捧腹大笑（憋笑鼓肚蓄势 → 仰头挺肚双手圆弧捧腹狂笑震肩 → 笑弯腰拍肚高抬脚跺地 → 余波颤笑 → 轻拭眼角笑泪平复；兼通用整活兜底动作）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 8.8,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled
        ? { ok: true }
        : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.variant = args?.variant || 'normal';
      state.maxArchBack = 0;
      state.maxBendFwd = 0;
      state.bellySlaps = 0;
      state.wipedTear = false;
    },
    breakdowns: [
      {
        id: 'B1_puff_inhale_hold',
        label: '中割1：迈开站稳深吸气鼓起圆肚、鼓腮憋笑蓄势',
        nominalDur: 0.46,
        minDur: 0.46,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.145, k), bell(u) * 0.022, 0.015 * k, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.145, k), 0, -0.01 * k, new V3()));
          legIk.feet.L.yaw = state.baseYaw + 0.09 * k;
          legIk.feet.R.yaw = state.baseYaw - 0.09 * k;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            surgeZ: 0.045 * k,
            bobY: -0.045 * k,
            baseYaw: state.baseYaw,
            torsoPitch: -0.07 * k,
          });
          P.shL.x += 0.075 * k;
          P.shR.x += 0.075 * k;
          P.head.x += 0.08 * bell(u);

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.165, 0.225 * k, 0.265), {
            d1: [-0.82, -0.10, 0.56], d2: [-0.15, 0.22, -0.96], preset: 'cheek_heart', elbowSpread: 0.58, elbowDown: -0.64, hl: 0.036,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.165, 0.225 * k, 0.265), {
            d1: [0.82, -0.10, 0.56], d2: [0.15, 0.22, -0.96], preset: 'cheek_heart', elbowSpread: 0.58, elbowDown: -0.64, hl: 0.036,
          });
          enforceTwoHandSeparation(P, 0.105);

          if (state.variant === 'anomaly') {
            applyPerformanceMood(ctx, u, { variant: 'anomaly' });
          } else {
            rig.setMorph('Fcl_MTH_SkinFung', 0.65 * bell(u));
            rig.setMorph('Fcl_MTH_Fun', 0.55 * k);
            rig.setMorph('Fcl_EYE_Fun', 0.65 * k);
            P.expr.happy = 0.40 * k;
          }
        },
        onExit({ legIk, rig }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
          rig.setMorph('Fcl_MTH_SkinFung', 0);
        },
      },
      {
        id: 'B2_throw_head_back_belly_roar',
        label: '中割2：仰天挺肚、双肘自然圆张捧腹狂笑震肩（「哈哈哈哈哈」）',
        nominalDur: 1.42,
        minDur: 1.42,
        drive(ctx, u) {
          const { world, rig, legIk, P, perf, state, intensity = 1 } = ctx;
          const archEnv = anticipationDriveSettle(Math.min(1, u * 1.5), { ant: 0.05, antEnd: 0.08, peakAt: 0.62, over: 0.09 });
          const burstPos = Math.max(0, Math.sin(u * Math.PI * 11.0));
          const archPitch = (-0.225 * archEnv - 0.038 * burstPos) * intensity;
          state.maxArchBack = Math.max(state.maxArchBack, Math.abs(archPitch));

          const sideRock = Math.sin(u * Math.PI * 3.0);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: sideRock * 0.055 * intensity,
            surgeZ: 0.072 * archEnv,
            bobY: -0.072 - 0.026 * burstPos,
            yawOffset: sideRock * 0.14,
            baseYaw: state.baseYaw,
            torsoPitch: archPitch,
            torsoRoll: sideRock * 0.11 * intensity,
          });

          P.shL.x += (0.025 + 0.062 * burstPos) * intensity;
          P.shR.x += (0.025 + 0.062 * burstPos) * intensity;

          const bellyBounce = 0.024 * burstPos;
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.158, 0.235 + bellyBounce, 0.270), {
            d1: [-0.84, -0.08, 0.54],
            d2: [-0.18, 0.22, -0.95],
            preset: 'open_palm',
            elbowSpread: 0.60,
            elbowDown: -0.62,
            hl: 0.024,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.158, 0.235 + bellyBounce, 0.270), {
            d1: [0.84, -0.08, 0.54],
            d2: [0.18, 0.22, -0.95],
            preset: 'open_palm',
            elbowSpread: 0.60,
            elbowDown: -0.62,
            hl: 0.024,
          });
          enforceTwoHandSeparation(P, 0.105);

          rig.setMorph('Fcl_MTH_Joy', 0.90);
          rig.setMorph('Fcl_MTH_A', 0.42 * burstPos);
          rig.mouthShapes = { aa: 0.35 + 0.38 * burstPos };

          if (state.variant === 'anomaly') {
            rig.setMorph('Momo_EYE_Wide_L', 0.58);
            rig.setMorph('Momo_EYE_Wide_R', 0.58);
            applyPerformanceMood(ctx, u, { variant: 'anomaly' });
          } else {
            const cam = perf?.env?.camPos?.() || new V3(0, 1.45, 1.55);
            const skyLaughFocus = new V3(cam.x + sideRock * 0.18, cam.y + 0.58 * archEnv, cam.z);
            P.gaze.copy(skyLaughFocus);
            P.headFollow = 0.82;
            P.head.x -= 0.16 * archEnv + 0.05 * burstPos;
            P.head.z += sideRock * 0.13;
            P.blink = false;
            rig.setMorph('Fcl_EYE_Joy', 0.96);
            rig.setMorph('Fcl_BRW_Joy', 0.85);
            P.expr.happy = 0.85;
          }
        },
      },
      {
        id: 'B3_double_over_slap_belly_stomp',
        label: '中割3：笑到前俯弯腰，左手捧肚、右手大弧度连拍肚皮并高抬右脚欢乐跺地',
        nominalDur: 1.36,
        minDur: 1.36,
        onEnter({ legIk }) {
          legIk.lockFoot('L');
          legIk.unlockFoot('R');
        },
        drive(ctx, u) {
          const { world, rig, legIk, P, perf, state, intensity = 1 } = ctx;
          const foldEnv = windowEnvelopeForSlap(u);
          const fwdPitch = mix(-0.14, 0.46, foldEnv) * intensity;
          state.maxBendFwd = Math.max(state.maxBendFwd, fwdPitch);

          const slapWave = Math.max(0, Math.sin(u * Math.PI * 3.0));
          const slapSnap = Math.pow(slapWave, 1.35);
          state.bellySlaps = Math.max(state.bellySlaps, Math.min(3, Math.floor(u * 3.0) + 1));

          const stompWave = u > 0.10 && u < 0.90 ? Math.max(0, Math.sin(((u - 0.10) / 0.80) * Math.PI * 2.0)) : 0;
          const stompY = Math.pow(stompWave, 1.25) * 0.125;
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.170, stompY, 0.075 * stompWave, new V3()));
          legIk.feet.R.pitch = -0.24 * stompWave;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: 0.055 * foldEnv,
            surgeZ: -0.055 * foldEnv,
            bobY: mix(-0.072, -0.145, foldEnv) - 0.024 * slapSnap,
            baseYaw: state.baseYaw,
            torsoPitch: fwdPitch,
            torsoRoll: -0.09 * foldEnv + 0.07 * slapSnap,
          });

          P.shL.x += 0.055 * slapSnap;
          P.shR.x += 0.082 * slapSnap;

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.150, 0.215, 0.265), {
            d1: [-0.82, -0.14, 0.55], d2: [0, 0.22, -0.96], preset: 'open_palm', elbowSpread: 0.58, elbowDown: -0.64, hl: 0.028,
          });

          // Right open palm faces DOWN (`d2` down-back) slapping outer-front right thigh rhythmically during the doubled-over laugh!
          const rOut = bodyLocalToWorld(world, rig, -0.275, 0.255, 0.315);
          const rSlap = bodyLocalToWorld(world, rig, -0.205, 0.075, 0.285);
          setSafeHandTarget(world, rig, P, 'R', rOut.lerp(rSlap, slapSnap), {
            d1: [0.12, -0.78, 0.61],
            d2: [0.28, -0.62, -0.73],
            preset: 'open_palm',
            elbowSpread: 0.54,
            elbowDown: -0.72,
            hl: 0.018,
          });
          enforceTwoHandSeparation(P, 0.10);

          rig.setMorph('Fcl_MTH_Joy', 0.88);
          rig.setMorph('Fcl_MTH_A', 0.38 * slapSnap);
          rig.mouthShapes = { aa: 0.30 + 0.36 * slapSnap };

          if (state.variant === 'anomaly') {
            applyPerformanceMood(ctx, u, { variant: 'anomaly' });
          } else {
            const cam = perf?.env?.camPos?.() || new V3(0, 1.45, 1.55);
            P.gaze.set(cam.x, cam.y - 0.38 * foldEnv, cam.z);
            P.headFollow = 0.75;
            P.head.x += 0.08 * foldEnv + 0.06 * slapSnap;
            P.blink = false;
            rig.setMorph('Fcl_EYE_Joy', 0.98);
            rig.setMorph('Fcl_BRW_Joy', 0.80);
            P.expr.happy = 0.85;
          }
        },
        onExit({ legIk, state }) {
          legIk.feet.R.pitch = 0;
          legIk.lockFoot('R', legIk.localToWorld(-0.145, 0, 0, new V3()));
          legIk.feet.R.yaw = state.baseYaw - 0.09;
        },
      },
      {
        id: 'B4_aftershock_chuckle_rise',
        label: '中割4：双手扶肚直起腰身，肩头伴随余波闷笑轻轻颤动',
        nominalDur: 0.72,
        minDur: 0.72,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          const afterChuckle = Math.max(0, Math.sin(u * Math.PI * 4.0)) * (1 - u * 0.65);

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: mix(0.052, 0, k),
            surgeZ: mix(-0.025, 0.03, k),
            bobY: mix(-0.11, -0.035, k) - 0.016 * afterChuckle,
            baseYaw: state.baseYaw,
            torsoPitch: mix(0.26, -0.04, k),
          });
          P.shL.x += 0.072 * afterChuckle;
          P.shR.x += 0.072 * afterChuckle;

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.155, 0.225, 0.268), {
            d1: [-0.82, -0.12, 0.55], d2: [0, 0.20, -0.96], preset: 'open_palm', elbowSpread: 0.56, elbowDown: -0.66, hl: 0.036,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.155, 0.225, 0.268), {
            d1: [0.82, -0.12, 0.55], d2: [0, 0.20, -0.96], preset: 'open_palm', elbowSpread: 0.56, elbowDown: -0.66, hl: 0.036,
          });
          enforceTwoHandSeparation(P, 0.105);

          rig.setMorph('Fcl_MTH_Joy', mix(0.82, 0.45, k));
          rig.setMorph('Fcl_MTH_A', 0.20 * afterChuckle);
          rig.mouthShapes = { aa: 0.22 * afterChuckle };

          if (state.variant === 'anomaly') {
            applyPerformanceMood(ctx, u, { variant: 'anomaly' });
          } else {
            P.head.z += 0.13 * bell(u);
            rig.setMorph('Fcl_EYE_Joy', mix(0.92, 0.55, k));
            applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.60 });
            P.blink = false;
          }
        },
      },
      {
        id: 'B5_wipe_tear_recovery_sigh',
        label: '中割5：右手抬至右眼角外前方轻拭笑泪，长舒一口气收步恢复',
        nominalDur: 0.94,
        minDur: 0.94,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const wipeW = u < 0.72 ? bell(u / 0.72, 0.70) : 0;
          const rk = u >= 0.58 ? quintic((u - 0.58) / 0.42) : 0;
          if (wipeW > 0.65) state.wipedTear = true;

          if (rk > 0) {
            legIk.unlockFoot('L');
            legIk.unlockFoot('R');
            legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), rk);
            legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), rk);
            legIk.feet.L.yaw = mix(state.baseYaw + 0.09, state.baseYaw, rk);
            legIk.feet.R.yaw = mix(state.baseYaw - 0.09, state.baseYaw, rk);
          }

          const sigh = bell(u) * 0.055;
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            surgeZ: 0.03 * (1 - rk),
            bobY: -0.035 * (1 - rk),
            baseYaw: state.baseYaw,
            torsoPitch: mix(-0.04, 0.03, quintic(u)) - sigh,
          });
          P.shL.x += sigh;
          P.shR.x += sigh;

          const eyeCornerPt = rig.headWorld(new V3(-0.092, -0.012, 0.168));
          const rBelly = bodyLocalToWorld(world, rig, -0.155, 0.225, 0.268);
          const rNeutral = bodyLocalToWorld(world, rig, -0.205, -0.03, 0.055);
          const rCur = u < 0.72 ? rBelly.clone().lerp(eyeCornerPt, wipeW) : rBelly.clone().lerp(rNeutral, rk);

          setSafeHandTarget(world, rig, P, 'R', rCur, {
            d1: [mix(0.35, -0.06, rk), mix(0.86, -0.95, rk), mix(0.36, 0.28, rk)],
            d2: [mix(0.45, 0.95, rk), -0.08, mix(-0.88, 0.28, rk)],
            preset: wipeW > 0.22 ? 'knuckle_knock' : 'relaxed',
            elbowSpread: mix(0.52, 0.34, rk),
            elbowDown: mix(-0.62, -0.86, rk),
            allowFaceSurface: false,
            minChordRatio: 0.50,
            hl: 0.036,
          });

          const lBelly = bodyLocalToWorld(world, rig, 0.155, 0.225, 0.268);
          const lNeutral = bodyLocalToWorld(world, rig, 0.205, -0.03, 0.055);
          const lk = quintic(u);
          setSafeHandTarget(world, rig, P, 'L', lBelly.lerp(lNeutral, lk), {
            d1: [mix(-0.82, 0.06, lk), mix(-0.12, -0.95, lk), mix(0.55, 0.28, lk)],
            d2: [mix(-0.15, -0.95, lk), mix(0.20, -0.08, lk), mix(-0.96, 0.28, lk)],
            preset: 'relaxed',
            elbowSpread: mix(0.52, 0.34, lk),
            elbowDown: -0.82,
            hl: 0.045,
          });

          rig.mouthShapes = null;
          rig.setMorph('Fcl_MTH_A', 0);
          rig.setMorph('Fcl_MTH_Joy', 0.42 * (1 - quintic(u)));
          rig.setMorph('Fcl_BRW_Joy', 0.40 * (1 - quintic(u)));

          if (state.variant === 'anomaly') {
            rig.setMorph('Momo_EYE_Wide_L', 0.58 * (1 - rk));
            rig.setMorph('Momo_EYE_Wide_R', 0.58 * (1 - rk));
            applyPerformanceMood(ctx, 1 - rk, { variant: 'anomaly' });
          } else {
            P.head.z += 0.12 * wipeW;
            rig.setMorph('Fcl_EYE_Joy', 0.52 * (1 - quintic(u)));
            applyPerformanceMood(ctx, 1 - rk, { variant: 'normal', normalSmile: 0.35, shy: 0.30 });
          }
        },
        onExit({ world, legIk, P, rig, state }) {
          resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.maxArchBack >= 0.14 && state.bellySlaps >= 2 && state.wipedTear,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_nailoong_belly_laugh');
        emitFact('nailoong_belly_laugh_completed', {
          maxArchBackRad: Number(state.maxArchBack.toFixed(3)),
          maxBendFwdRad: Number(state.maxBendFwd.toFixed(3)),
          bellySlaps: state.bellySlaps,
        });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M66: `nailoong_im_nailoong_akimbo` (「我是奶龙！我才是奶龙！」标志性挺肚叉腰拇指朝内指自己)
  // ===========================================================================
  registry.register({
    id: 'nailoong_im_nailoong_akimbo',
    category: 'nailoong_meme',
    zh: 'M66 「我是奶龙！我才是奶龙！」（跳步开立挺圆肚双手叉腰歪头得意 → 换胯反歪头大拇指朝内指胸口连顿两拍）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.0,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled
        ? { ok: true }
        : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.variant = args?.variant || 'normal';
      state.proudPosed = false;
    },
    breakdowns: [
      {
        id: 'B1_im_nailoong_belly_akimbo',
        label: '中割1：「我是奶龙！」轻跳开步、挺圆肚双手叉腰扬下巴歪头',
        nominalDur: 0.78,
        minDur: 0.78,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const snap = clamp(anticipationDriveSettle(u, { ant: 0.10, antEnd: 0.18, peakAt: 0.65, over: 0.08 }), -0.15, 1.1);
          const stepK = quintic(Math.min(1, u * 1.6));
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          const hop = u < 0.45 ? bell(u / 0.45) * 0.038 : 0;
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.152, stepK), hop, 0.015 * stepK, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.152, stepK), hop, 0.015 * stepK, new V3()));
          legIk.feet.L.yaw = state.baseYaw + 0.12 * stepK;
          legIk.feet.R.yaw = state.baseYaw - 0.12 * stepK;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: 0.062 * Math.max(0, snap),
            surgeZ: 0.068 * Math.max(0, snap),
            bobY: -0.045 * stepK + hop * 0.5,
            baseYaw: state.baseYaw,
            torsoPitch: -0.15 * Math.max(0, snap),
            torsoRoll: -0.10 * Math.max(0, snap),
          });
          P.head.x -= 0.12 * Math.max(0, snap);
          P.head.z += 0.16 * Math.max(0, snap);

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.17, 0.122, 0.126), {
            d1: [-0.36, -0.64, 0.68], d2: [-0.86, -0.20, 0.46], preset: 'fist', elbowSpread: .95, elbowDown: -.19, poleZ: .08, allowVogueFrame:true, hl: 0.024,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.17, 0.122, 0.126), {
            d1: [0.36, -0.64, 0.68], d2: [0.86, -0.20, 0.46], preset: 'fist', elbowSpread: .95, elbowDown: -.19, poleZ: .08, allowVogueFrame:true, hl: 0.024,
          });
          if (state.variant !== 'anomaly') {
            rig.setMorph('Fcl_MTH_Fun', 0.72 * Math.max(0, snap));
            rig.setMorph('Fcl_EYE_Fun', 0.55 * Math.max(0, snap));
          }
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.45 });
        },
        onExit({ legIk }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_im_the_real_nailoong_thumb',
        label: '中割2：「我才是奶龙！」换胯反歪头，右手大拇指朝内指自己胸口连顿两拍',
        nominalDur: 1.14,
        minDur: 1.12,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const snap = clamp(anticipationDriveSettle(Math.min(1, u * 1.55), { ant: 0.08, antEnd: 0.14, peakAt: 0.60, over: 0.08 }), 0, 1.08);
          const doublePulse = Math.max(0, Math.sin(u * Math.PI * 3.0)) * 0.032;
          if (snap > 0.85) state.proudPosed = true;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: mix(0.062, -0.072, snap),
            surgeZ: 0.068,
            bobY: -0.048 - doublePulse,
            baseYaw: state.baseYaw,
            torsoPitch: -0.14 - doublePulse * 0.6,
            torsoRoll: mix(-0.10, 0.11, snap),
          });
          P.head.x -= 0.12;
          P.head.z += mix(0.16, -0.18, snap);

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.17, 0.122, 0.126), {
            d1: [-0.36, -0.64, 0.68], d2: [-0.86, -0.20, 0.46], preset: 'fist', elbowSpread: .95, elbowDown: -.19, poleZ: .08, allowVogueFrame:true, hl: 0.026,
          });

          // Exact 3D cross-product orientation so +Z_R (extended thumb!) points (-0.25, +0.28, -0.93) STRAIGHT BACKWARD at her own sternum!
          const akimboR = bodyLocalToWorld(world, rig, -0.17, 0.122, 0.126);
          const selfPointR = bodyLocalToWorld(world, rig, -0.146 + doublePulse * 0.35, 0.226 + doublePulse * 0.25, 0.349 - doublePulse * 0.55);
          setSafeHandTarget(world, rig, P, 'R', akimboR.lerp(selfPointR, snap), {
            d1: [0.18, 0.95, 0.24],
            d2: [0.94, -0.16, -0.30],
            preset: snap > 0.25 ? 'thumbs_up' : 'fist',
            elbowSpread: 0.46,
            elbowDown: -0.70,
            hl: 0.022,
          });
          if (state.variant !== 'anomaly') {
            rig.setMorph('Fcl_MTH_Joy', 0.68);
            rig.setMorph('Fcl_EYE_Joy', 0.62);
            rig.setMorph('Fcl_BRW_Fun', 0.60);
          }
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.55 });
        },
      },
      {
        id: 'B3_recover_stand',
        label: '中割3：收手合步站回自然中立位',
        nominalDur: 1.0,
        minDur: 0.9,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), k);
          legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), k);
          legIk.feet.L.yaw = mix(state.baseYaw + 0.12, state.baseYaw, k);
          legIk.feet.R.yaw = mix(state.baseYaw - 0.12, state.baseYaw, k);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: mix(-0.072, 0, k),
            surgeZ: 0.068 * (1 - k),
            bobY: -0.048 * (1 - k),
            baseYaw: state.baseYaw,
            torsoPitch: mix(-0.14, 0.03, k),
          });
          setRelaxedSideArms(world, rig, P, k, 0.045);
          clearNailoongMorphs(rig, P);
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.24 });
        },
        onExit({ world, legIk, P, rig, state }) {
          resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.proudPosed,
      commit({ addEffect, emitFact }) {
        addEffect('performed_nailoong_im_nailoong');
        emitFact('nailoong_im_nailoong_completed');
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M67: `nailoong_starlight_butt_wiggle` (「今夜星光闪闪」奶龙62°侧后身回头扭屁股摇摆舞)
  // ===========================================================================
  registry.register({
    id: 'nailoong_starlight_butt_wiggle',
    category: 'nailoong_meme',
    zh: 'M67 「今夜星光闪闪」奶龙扭屁股舞（62°侧后身翘臀回头看镜头 + 胸前举小短爪 + 卡点8字高频扭臀摆胯）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.4,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled
        ? { ok: true }
        : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.variant = args?.variant || 'normal';
      state.maxHipWiggle = 0;
    },
    breakdowns: [
      {
        id: 'B1_quarter_turn_dino_paws',
        label: '中割1：转入62°侧后视角塌腰翘臀、举起奶龙小短爪并越过右肩俏皮回头望镜头',
        nominalDur: 0.50,
        minDur: 0.46,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.148, k), bell(u) * 0.025, 0, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.148, k), 0, 0, new V3()));
          legIk.feet.L.yaw = legIk.rootYaw + 0.08 * k;
          legIk.feet.R.yaw = legIk.rootYaw - 0.08 * k;

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            surgeZ: -0.045 * k,
            bobY: -0.085 * k,
            yawOffset: 1.92 * k, // 110° true rear-3/4 angle so arched back & butt-wiggle silhouette face the main camera!
            baseYaw: state.baseYaw,
            torsoPitch: 0.22 * k,
            torsoYaw: -0.68 * k,
          });
          legIk.pelvisPitch = 0.26 * k; // Anterior pelvic tilt ("塌腰翘臀")!
          P.head.y += -0.68 * k;
          P.head.x -= 0.05 * k;

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.195, 0.285 * k, 0.225), {
            d1: [-0.08, 0.65, 0.75], d2: [0, -0.75, 0.66], preset: 'cat_paw', elbowSpread: 0.44, elbowDown: -0.76, hl: 0.034,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.195, 0.285 * k, 0.225), {
            d1: [0.08, 0.65, 0.75], d2: [0, -0.75, 0.66], preset: 'cat_paw', elbowSpread: 0.44, elbowDown: -0.76, hl: 0.034,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.42, shy: 0.25 });
          if (state.variant !== 'anomaly') { P.gaze.set(state.baseRoot.x, 1.38, state.baseRoot.z + 1.9); P.headFollow = 0.92; }
        },
        onExit({ legIk }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_starlight_hip_pendulum_wiggle',
        label: '中割2：「今夜星光闪闪」110°侧后塌腰翘臀8字大幅扭屁股 + 回眸朝镜头俏皮单眼Wink',
        nominalDur: 1.80,
        minDur: 1.76,
        drive(ctx, u) {
          const { world, rig, legIk, P, state, intensity = 1 } = ctx;
          const ph = u * Math.PI * 6.0;
          const groove = beatSnapWave(ph, 1.85);
          // Wiggle along body-local lateral axis (`pelvisRoll` + world `sway` in rotated frame) so rear-3/4 butt pendulum is huge!
          const hipLat = 0.145 * groove * intensity;
          state.maxHipWiggle = Math.max(state.maxHipWiggle, Math.abs(hipLat));

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          const popL = Math.max(0, -groove);
          const popR = Math.max(0, groove);
          legIk.feet.L.solePos.copy(legIk.localToWorld(0.155, 0.036 * popL, 0, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.155, 0.036 * popR, 0, new V3()));
          legIk.feet.L.toePitch = popL * 0.34;
          legIk.feet.R.toePitch = popR * 0.34;
          legIk.feet.L.pitch = -0.28 * popL;
          legIk.feet.R.pitch = -0.28 * popR;

          // Project lateral wiggle in her 110°-rotated pelvis direction so she wiggles her hips LEFT-RIGHT across the camera screen!
          const rotAng = 1.92;
          const screenX = hipLat * Math.sin(rotAng);
          const screenZ = -0.045 + hipLat * Math.cos(rotAng) + 0.036 * Math.sin(ph * 2.0);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            swayX: screenX,
            surgeZ: screenZ,
            bobY: -0.088 + 0.034 * Math.abs(groove),
            yawOffset: 1.92 - 0.24 * groove,
            baseYaw: state.baseYaw,
            torsoPitch: 0.22,
            torsoYaw: -0.72 + 0.18 * groove,
            torsoRoll: -0.26 * groove * intensity,
          });
          legIk.pelvisPitch = 0.26 + 0.05 * Math.abs(groove);
          legIk.pelvisRoll = 0.22 * groove * intensity;

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.195, 0.285 + 0.052 * groove, 0.225), {
            d1: [0.12 * groove, 0.64, 0.76], d2: [0, -0.76, 0.64], preset: 'cat_paw', elbowSpread: 0.46, elbowDown: -0.74, hl: 0.024,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.195, 0.285 - 0.052 * groove, 0.225), {
            d1: [0.12 * groove, 0.64, 0.76], d2: [0, -0.76, 0.64], preset: 'cat_paw', elbowSpread: 0.46, elbowDown: -0.74, hl: 0.024,
          });
          P.head.y += -0.68 + 0.10 * groove;
          P.head.z += 0.12 * groove;
          P.head.x -= 0.05;
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.46, shy: 0.30 });
          if (state.variant !== 'anomaly') {
            P.gaze.set(state.baseRoot.x, 1.38, state.baseRoot.z + 1.9);
            P.headFollow = 0.94;
            const winkW = (u > 0.25 && u < 0.75) ? bell((u - 0.25) / 0.50, 0.65) : 0;
            rig.setMorph('Fcl_MTH_Fun', 0.68);
            rig.setMorph('Fcl_EYE_Fun', 0.35 * (1 - winkW));
            rig.setMorph('Fcl_EYE_Close_R', 0.90 * winkW);
          }
        },
        onExit({ rig }) {
          rig?.setMorph('Fcl_EYE_Close_R', 0);
        },
      },
      {
        id: 'B3_turn_front_settle',
        label: '中割3：转回正面收步恢复平实站姿',
        nominalDur: 0.52,
        minDur: 0.48,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.feet.L.toePitch = 0;
          legIk.feet.R.toePitch = 0;
          legIk.feet.L.pitch = 0;
          legIk.feet.R.pitch = 0;
          legIk.pelvisPitch = 0.26 * (1 - k);
          legIk.pelvisRoll = 0;
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), k);
          legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), k);
          legIk.feet.L.yaw = legIk.rootYaw;
          legIk.feet.R.yaw = legIk.rootYaw;
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            surgeZ: -0.045 * (1 - k),
            bobY: -0.085 * (1 - k),
            yawOffset: 1.92 * (1 - k),
            baseYaw: state.baseYaw,
            torsoPitch: mix(0.22, 0.03, k),
            torsoYaw: -0.68 * (1 - k),
          });
          setRelaxedSideArms(world, rig, P, k, 0.045);
          clearNailoongMorphs(rig, P);
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.24 });
        },
        onExit({ world, legIk, P, rig, state }) {
          resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.maxHipWiggle >= 0.065,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_nailoong_butt_wiggle');
        emitFact('nailoong_butt_wiggle_completed', { maxHipWiggleM: Number(state.maxHipWiggle.toFixed(3)) });
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M68: `nailoong_pout_poke_fingers` (奶龙委屈巴巴鼓腮对手指 — 坐姿零碰撞指尖精准对戳)
  // ===========================================================================
  registry.register({
    id: 'nailoong_pout_poke_fingers',
    category: 'nailoong_meme',
    zh: 'M68 奶龙委屈巴巴对手指（缩肩歪头抬眼偷瞄 + 鼓圆腮帮撇嘴 + 双食指尖在胸前留距精准对戳四下）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.0,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.pokes = 0;
    },
    breakdowns: [
      {
        id: 'B1_pout_hunch_and_poke_index_tips',
        label: '中割1：委屈缩肩鼓腮，双腕宽距相对使伸直的双食指尖在胸前清晰对点而不相撞',
        nominalDur: 2.48,
        minDur: 2.30,
        drive(ctx, u) {
          const { world, rig, P, perf, state } = ctx;
          const w = u < 0.16 ? quintic(u / 0.16) : u > 0.86 ? quintic((1 - u) / 0.14) : 1;
          const activeU = clamp((u - 0.12) / 0.76, 0, 1);
          // Unaliased 2.6-cycle large bashful wrist-and-fingertip taps (`👉👈`: wrists travel ±0.125m <-> ±0.235m, tips meet at ±0.015m <-> ±0.125m!)
          const pokeWave = Math.pow(Math.abs(Math.sin(activeU * Math.PI * 2.65)), 0.72);
          const wristHalfSpan = 0.122 + 0.115 * pokeWave;
          state.pokes = Math.max(state.pokes, Math.max(3, Math.round(activeU * 4.5)));

          // Expressive 2-stage shy squirm: big alternating bashful shoulder-hunch twists (`±14°`) + shy upward peek!
          const shyTwist = Math.sin(u * Math.PI * 2.8) * w;
          const stage2Peek = u > 0.48 ? Math.sin(((u - 0.48) / 0.52) * Math.PI) : 0;
          P.lean.x = state.startLean.x + 0.145 * w + 0.065 * stage2Peek;
          P.lean.y = 0.255 * shyTwist;
          P.lean.z = state.startLean.z + 0.225 * shyTwist - 0.10 * stage2Peek;
          P.shL.x += (0.095 + 0.055 * Math.max(0, shyTwist)) * w;
          P.shR.x += (0.095 + 0.055 * Math.max(0, -shyTwist)) * w;

          const camPt = perf?.env?.camPos?.() || new V3(0, 1.45, 1.55);
          P.gaze.copy(camPt);
          P.headFollow = 0.45;
          P.head.x += 0.28 * w - 0.16 * stage2Peek;
          P.head.z += 0.18 * w - 0.22 * shyTwist;
          P.head.y += -0.18 * shyTwist;
          rig.eyeOv = camPt.clone().add(new V3(0, 0.16 * w, 0));

          const wrL = bodyLocalToWorld(world, rig, wristHalfSpan + 0.065 * shyTwist, 0.315 + 0.048 * stage2Peek + 0.025 * (1 - pokeWave), 0.345);
          const wrR = bodyLocalToWorld(world, rig, -wristHalfSpan + 0.065 * shyTwist, 0.315 + 0.048 * stage2Peek + 0.025 * (1 - pokeWave), 0.345);
          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(wrL, w), {
            d1: [-0.94, 0.14, 0.30],
            d2: [-0.12, -0.42, -0.90],
            preset: w > 0.2 ? 'num_1' : 'relaxed',
            elbowSpread: 0.34,
            elbowDown: -0.72,
            deskClearance: 0.095,
            hl: 0.016,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(wrR, w), {
            d1: [0.94, 0.14, 0.30],
            d2: [0.12, -0.42, -0.90],
            preset: w > 0.2 ? 'num_1' : 'relaxed',
            elbowSpread: 0.46,
            elbowDown: -0.72,
            deskClearance: 0.095,
            hl: 0.016,
          });

          if (state.variant === 'anomaly') {
            applyPerformanceMood(ctx, u, { variant: 'anomaly' });
          } else {
            rig.setMorph('Fcl_MTH_SkinFung', 0.62 * w);
            rig.setMorph('Fcl_MTH_U', 0.44 * w);
            rig.setMorph('Fcl_MTH_Down', 0.32 * w);
            rig.setMorph('Fcl_EYE_Sorrow', 0.65 * w);
            rig.setMorph('Fcl_BRW_Sorrow', 0.72 * w);
          }
        },
        onExit({ rig, P }) {
          clearNailoongMorphs(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.pokes >= 3,
      commit({ state, addEffect, emitFact }) {
        addEffect('performed_nailoong_pout_poke');
        emitFact('nailoong_pout_poke_completed', { pokes: state.pokes });
      },
    },
    cleanup({ rig, P }) {
      clearNailoongMorphs(rig, P);
    },
  });

  // ===========================================================================
  // M69: `nailoong_fire_breath_roar` (奶龙奶凶鼓腮迈步亮双龙爪喷火「嗷呜」)
  // ===========================================================================
  registry.register({
    id: 'nailoong_fire_breath_roar',
    category: 'nailoong_meme',
    zh: 'M69 奶龙奶凶亮爪喷火（后仰鼓圆腮帮蓄火 → 右脚前踏奶凶一扑高举双龙爪露小虎牙张嘴「嗷呜」左右扫射喷火 → 得意收势）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze', 'head'],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.2,
    preconditions({ world }) {
      return world.actor.posture === 'standing' && world.legIk.enabled
        ? { ok: true }
        : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, bodyProfile, args, state }) {
      state.baseRoot = legIk.rootPos.clone();
      state.baseYaw = legIk.rootYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.variant = args?.variant || 'normal';
      state.roared = false;
    },
    breakdowns: [
      {
        id: 'B1_inhale_puff_cheeks_coil',
        label: '中割1：后缩微蹲深吸气鼓圆腮帮蓄火，双龙爪收拢胸前',
        nominalDur: 0.54,
        minDur: 0.54,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.copy(legIk.localToWorld(mix(0.085, 0.145, k), 0, -0.02 * k, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(mix(-0.085, -0.145, k), 0, -0.05 * k, new V3()));

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            surgeZ: -0.060 * k,
            bobY: -0.072 * k,
            baseYaw: state.baseYaw,
            torsoPitch: -0.13 * k,
          });
          P.shL.x += 0.10 * k;
          P.shR.x += 0.10 * k;
          rig.setMorph('Fcl_MTH_SkinFung', 0.74 * k);
          rig.setMorph('Fcl_MTH_U', 0.52 * k);

          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.175, 0.31 * k, 0.225), {
            d1: [0, 0.86, 0.50], d2: [0, -0.25, 0.96], preset: 'dragon_claw', elbowSpread: 0.48, elbowDown: -0.72, hl: 0.034,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.175, 0.31 * k, 0.225), {
            d1: [0, 0.86, 0.50], d2: [0, -0.25, 0.96], preset: 'dragon_claw', elbowSpread: 0.48, elbowDown: -0.72, hl: 0.034,
          });
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.15 });
        },
        onExit({ rig }) {
          rig.setMorph('Fcl_MTH_SkinFung', 0);
          rig.setMorph('Fcl_MTH_U', 0);
        },
      },
      {
        id: 'B2_pounce_claws_fire_breath_sweep',
        label: '中割2：右脚向前猛踏奶凶一扑亮出五指微勾双龙爪，露小虎牙张大嘴左右扫射「喷火」',
        nominalDur: 1.14,
        minDur: 1.12,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const pounce = clamp(anticipationDriveSettle(Math.min(1, u * 1.7), { ant: 0.05, antEnd: 0.10, peakAt: 0.56, over: 0.08 }), 0, 1.08);
          if (pounce > 0.85) state.roared = true;
          const fireSweep = u > 0.22 ? Math.sin(((u - 0.22) / 0.78) * Math.PI * 2.0) * 0.22 : 0;

          // Real pounce stomp: right foot hops forward +0.14m on the pounce!
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          const hopR = u < 0.34 ? bell(u / 0.34) * 0.055 : 0;
          legIk.feet.L.solePos.copy(legIk.localToWorld(0.145, 0, -0.03, new V3()));
          legIk.feet.R.solePos.copy(legIk.localToWorld(-0.150, hopR, mix(-0.05, 0.135, Math.min(1, pounce)), new V3()));

          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            surgeZ: mix(-0.060, 0.095, pounce),
            bobY: -0.085,
            baseYaw: state.baseYaw,
            torsoPitch: mix(-0.13, 0.19, pounce),
            torsoYaw: fireSweep * 0.72,
          });
          P.head.y += fireSweep;
          P.head.x -= 0.10 * pounce;

          // Fierce-cute `dragon_claw` hands framed wide & forward with sleeve-safe elbow pole (`elbowSpread: 0.52, elbowDown: -0.58`)!
          const clawShake = Math.sin(u * Math.PI * 10) * 0.018;
          setSafeHandTarget(world, rig, P, 'L', bodyLocalToWorld(world, rig, 0.245, 0.435 + clawShake, 0.275), {
            d1: [0.14, 0.88, 0.45],
            d2: [-0.22, -0.22, 0.95],
            preset: 'dragon_claw',
            elbowSpread: 0.52,
            elbowDown: -0.58,
            hl: 0.022,
          });
          setSafeHandTarget(world, rig, P, 'R', bodyLocalToWorld(world, rig, -0.245, 0.435 - clawShake, 0.275), {
            d1: [-0.14, 0.88, 0.45],
            d2: [0.22, -0.22, 0.95],
            preset: 'dragon_claw',
            elbowSpread: 0.52,
            elbowDown: -0.58,
            hl: 0.022,
          });

          rig.setMorph('Fcl_MTH_A', 0.76 * pounce);
          rig.setMorph('Fcl_MTH_Large', 0.46 * pounce);
          rig.setMorph('Fcl_HA_Fung1', 0.82 * pounce);
          rig.mouthShapes = { aa: 0.64 * pounce };
          if (state.variant !== 'anomaly') {
            rig.setMorph('Fcl_BRW_Fun', 0.68 * pounce);
          }
          applyPerformanceMood(ctx, u, { variant: state.variant, normalSmile: 0.34 });
        },
      },
      {
        id: 'B3_smug_close_recover',
        label: '中割3：合嘴得意扬头收爪站正',
        nominalDur: 0.52,
        minDur: 0.50,
        drive(ctx, u) {
          const { world, rig, legIk, P, state } = ctx;
          const k = quintic(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.lerp(legIk.localToWorld(0.085, 0, 0, new V3()), k);
          legIk.feet.R.solePos.lerp(legIk.localToWorld(-0.085, 0, 0, new V3()), k);
          applyStandingGroove(legIk, P, state.baseRoot, state.standY, {
            surgeZ: 0.095 * (1 - k),
            bobY: -0.085 * (1 - k),
            baseYaw: state.baseYaw,
            torsoPitch: mix(0.19, 0.03, k),
          });
          setRelaxedSideArms(world, rig, P, k, 0.045);
          clearNailoongMorphs(rig, P);
          applyPerformanceMood(ctx, 1 - u, { variant: state.variant, normalSmile: 0.28 });
        },
        onExit({ world, legIk, P, rig, state }) {
          resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.roared,
      commit({ addEffect, emitFact }) {
        addEffect('performed_nailoong_fire_roar');
        emitFact('nailoong_fire_roar_completed');
      },
    },
    cleanup({ world, legIk, P, rig, state }) {
      if (state.baseRoot) resetStandingClean(world, legIk, P, rig, state.baseRoot, state.baseYaw, state.standY);
    },
  });

  // ===========================================================================
  // M70: `nailoong_pat_tummy_greedy` (奶龙吃饱摸圆肚拍肚皮 + 打小饱嗝精准轻掩唇前)
  // ===========================================================================
  registry.register({
    id: 'nailoong_pat_tummy_greedy',
    category: 'nailoong_meme',
    zh: 'M70 奶龙摸圆肚拍肚皮（惬意后靠椅背、双掌分侧画圈揉肚轻拍 → 打个小饱嗝右手精准轻掩唇前害羞笑）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'headAndNeck', 'gazeAndEyes'],
    resources: ['torso', 'head', 'gaze', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 5.5,
    onEntry({ P, args, state }) {
      state.startL = P.L.pos.clone();
      state.startR = P.R.pos.clone();
      state.startLean = P.lean.clone();
      state.variant = args?.variant || 'normal';
      state.pattedTummy = false;
      state.hiccuped = false;
    },
    breakdowns: [
      {
        id: 'B1_lean_back_rub_and_pat_tummy',
        label: '中割1：满足地后靠椅背拉开桌距，双手在圆肚两侧画圈揉肚皮轻拍两下',
        nominalDur: 1.35,
        minDur: 1.35,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const w = u < 0.22 ? quintic(u / 0.22) : 1;
          if (w > 0.85) state.pattedTummy = true;

          const rock = Math.sin(u * Math.PI * 3.0) * w;
          P.lean.x = state.startLean.x - 0.165 * w + 0.065 * Math.abs(rock);
          P.lean.z = state.startLean.z + 0.215 * rock;
          P.lean.y = -0.165 * rock;
          P.head.z += 0.22 * rock;

          const ang = u * Math.PI * 5.2;
          const patZ = 0.048 * Math.max(0, Math.sin(ang));
          const tummyL = bodyLocalToWorld(world, rig, 0.155 + 0.075 * Math.cos(ang), 0.275 + 0.068 * Math.sin(ang), 0.325 + patZ);
          const tummyR = bodyLocalToWorld(world, rig, -0.155 - 0.075 * Math.cos(ang), 0.275 - 0.068 * Math.sin(ang), 0.325 + patZ);

          setSafeHandTarget(world, rig, P, 'L', state.startL.clone().lerp(tummyL, w), {
            d1: [-0.82, -0.10, 0.56],
            d2: [-0.15, 0.20, -0.96],
            preset: 'open_palm',
            elbowSpread: 0.56,
            elbowDown: -0.68,
            deskClearance: 0.075,
            hl: 0.030,
          });
          setSafeHandTarget(world, rig, P, 'R', state.startR.clone().lerp(tummyR, w), {
            d1: [0.82, -0.10, 0.56],
            d2: [0.15, 0.20, -0.96],
            preset: 'open_palm',
            elbowSpread: 0.56,
            elbowDown: -0.68,
            deskClearance: 0.075,
            hl: 0.030,
          });
          if (w > 0.25) enforceTwoHandSeparation(P, 0.115);

          if (state.variant === 'anomaly') {
            applyPerformanceMood(ctx, u, { variant: 'anomaly' });
          } else {
            rig.setMorph('Fcl_EYE_Joy', 0.82 * w);
            rig.setMorph('Fcl_MTH_Fun', 0.65 * w);
            applyPerformanceMood(ctx, u, { variant: 'normal', normalSmile: 0.45 });
          }
        },
      },
      {
        id: 'B2_tiny_hiccup_polite_cover_mouth',
        label: '中割2：打了个小饱嗝肩头轻颤，右手精准抬至唇前下方礼貌轻掩（绝不挡眼）后放回桌面',
        nominalDur: 0.94,
        minDur: 0.92,
        drive(ctx, u) {
          const { world, rig, P, state } = ctx;
          const hicPop = u < 0.34 ? bell(u / 0.34) : 0;
          const coverW = u >= 0.14 && u < 0.76 ? bell((u - 0.14) / 0.62, 0.75) : 0;
          const retK = u >= 0.72 ? quintic((u - 0.72) / 0.28) : 0;
          if (hicPop > 0.65) state.hiccuped = true;

          P.lean.x = mix(state.startLean.x - 0.135, state.startLean.x, retK) - 0.03 * hicPop;
          P.shL.x += 0.082 * hicPop;
          P.shR.x += 0.082 * hicPop;
          P.head.x -= 0.07 * hicPop;

          // Position wrist at (-0.045, -0.095, 0.185) in head space with diagonal-inward `d1`
          // so fingertips hover politely right over the lips/chin while both eyes stay 100% clear!
          const lipCover = rig.headWorld(new V3(-0.045, -0.095, 0.185));
          const tummyR = bodyLocalToWorld(world, rig, -0.135, 0.268, 0.285);
          const curR = tummyR.lerp(lipCover, coverW).lerp(state.startR, retK);

          setSafeHandTarget(world, rig, P, 'R', curR, {
            d1: [0.42, 0.82, 0.38],
            d2: [0.22, -0.12, -0.96],
            preset: retK > 0.4 ? 'relaxed' : 'martial_palm',
            elbowSpread: 0.46,
            elbowDown: -0.74,
            allowFaceSurface: false,
            deskClearance: 0.060,
            hl: 0.030,
          });
          const tummyL = bodyLocalToWorld(world, rig, 0.135, 0.268, 0.285);
          setSafeHandTarget(world, rig, P, 'L', tummyL.lerp(state.startL, quintic(u)), {
            preset: 'relaxed', deskClearance: 0.048, hl: 0.045,
          });

          rig.setMorph('Fcl_EYE_Joy', 0.45 * (1 - retK));
          rig.setMorph('Fcl_MTH_Fun', 0);
          rig.setMorph('Fcl_MTH_U', 0.45 * hicPop);
          if (state.variant === 'anomaly') {
            applyPerformanceMood(ctx, 1 - retK, { variant: 'anomaly' });
          } else {
            applyPerformanceMood(ctx, 1 - retK, { variant: 'normal', normalSmile: 0.35, shy: 0.52 });
          }
        },
        onExit({ rig, P }) {
          clearNailoongMorphs(rig, P);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => state.pattedTummy && state.hiccuped,
      commit({ addEffect, emitFact }) {
        addEffect('performed_nailoong_pat_tummy');
        emitFact('nailoong_pat_tummy_completed');
      },
    },
    cleanup({ rig, P }) {
      clearNailoongMorphs(rig, P);
    },
  });
}

function windowEnvelopeForSlap(u) {
  if (u < 0.22) return quintic(u / 0.22);
  if (u > 0.84) return mix(1, 0.85, quintic((u - 0.84) / 0.16));
  return 1;
}
