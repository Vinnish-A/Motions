// High-Dynamic Athletic & Combat Segmented Skills:
//   Basketball: `pickup_ball`, `jump_shot`
//   Boxing & Evasion: `boxing_stance`, `boxing_slip`, `boxing_weave`, `boxing_punch`, `exit_combat_stance`
// Every skill follows Entry -> Breakdowns (中割) -> Terminal Committed State, respects anatomical
// JointConstraintController limits, and responds smoothly to `speed` and `intensity` modulation.
import * as THREE from 'three';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

function mix(a, b, k) {
  return a + (b - a) * k;
}

function shortestAngle(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Helper: maintain orthodox high cheek guard on whichever hand(s) are not throwing a punch
function applyOrthodoxGuardHand(side, P, legIk, hipY, extraLateral = 0, extraY = 0, extraFwd = 0) {
  const sgn = side === 'L' ? 1 : -1;
  const h = P[side];
  if (side === 'L') {
    // Lead hand slightly out in front of left brow/cheek
    legIk.localToWorld(0.11 + extraLateral, hipY + 0.41 + extraY, 0.25 + extraFwd, h.pos);
  } else {
    // Rear hand tucked tightly against right jaw/chin
    legIk.localToWorld(-0.10 + extraLateral, hipY + 0.38 + extraY, 0.16 + extraFwd, h.pos);
  }
  h.eff = 'wrist';
  h.a1 = 'f';
  legIk.localDirToWorld(-0.12 * sgn, 0.96, 0.22, h.d1);
  h.a2 = 'p';
  legIk.localDirToWorld(-0.78 * sgn, -0.10, -0.60, h.d2); // Palm angled inward toward face
  legIk.localDirToWorld(0.24 * sgn, -0.86, -0.45, h.pole); // Elbow tucked tightly guarding ribs!
  h.grip = 'fist';
  h.hl = 0.028;
}

export function registerAthleticSkills(registry) {
  // ===========================================================================
  // 1. BASKETBALL SKILLS (`pickup_ball` & `jump_shot`)
  // ===========================================================================
  registry.register({
    id: 'pickup_ball',
    category: 'athletic',
    zh: '双手屈膝拾取篮球并收至三威胁持球袋（锁足下蹲 → 双掌贴合触球 → 起身收球）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis'],
    resources: (args) => [
      'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R',
      'arm.L', 'arm.R', 'hand.L', 'hand.R', `object.${args.ball || 'basketball_01'}`,
    ],
    cancelPolicy: 'recover_before_stop',
    timeout: 4.5,
    preconditions({ world, args }) {
      if (world.actor.posture !== 'standing') return { ok: false, reason: 'must_be_standing' };
      const ball = world.getObject(args.ball || 'basketball_01');
      if (!ball) return { ok: false, reason: 'basketball_not_found' };
      if (world.isHolding('R', ball.id)) return { ok: true, alreadySatisfied: true };
      const dist = Math.hypot(ball.pos.x - world.legIk.rootPos.x, ball.pos.z - world.legIk.rootPos.z);
      if (dist > 0.62) return { ok: false, reason: 'too_far_from_ball' };
      return { ok: true };
    },
    onEntry({ world, legIk, bodyProfile, args, state }) {
      const ball = world.getObject(args.ball || 'basketball_01');
      state.ball = ball;
      state.standY = bodyProfile.dimensions.standingHipY;
      const dropNeeded = clamp(0.82 - ball.pos.y, 0.12, 0.34);
      state.crouchY = state.standY - dropNeeded;
      legIk.lockFoot('L');
      legIk.lockFoot('R');
    },
    breakdowns: [
      {
        id: 'B1_squat_to_ball',
        label: '中割1：双足锁地屈膝下蹲，双掌包夹贴合篮球两侧',
        nominalDur: 0.46,
        minDur: 0.40,
        drive({ P, legIk, state }, u) {
          const k = ease.io(u);
          legIk.pelvisHeight = mix(state.standY, state.crouchY, k);
          P.lean.x = mix(0.05, 0.46, k);

          const bp = state.ball.pos;
          const r = state.ball.radius;
          const latL = legIk.localDirToWorld(1, 0, 0, new V3());
          P.L.pos.copy(bp).addScaledVector(latL, r * 0.92).add(new V3(0, 0.02 * (1 - k), 0));
          P.R.pos.copy(bp).addScaledVector(latL, -r * 0.92).add(new V3(0, 0.02 * (1 - k), 0));

          for (const [sd, sgn] of [['L', 1], ['R', -1]]) {
            P[sd].eff = 'palm';
            P[sd].a1 = 'f';
            legIk.localDirToWorld(0, -0.55, 0.82, P[sd].d1);
            P[sd].a2 = 'p';
            P[sd].d2.copy(latL).multiplyScalar(-sgn);
            P[sd].grip = 'splay';
            P[sd].grip2 = 'loose';
            P[sd].gmix = 0.45;
            P[sd].hl = 0.035;
          }
          P.gaze.copy(bp);
        },
        guard({ rig, state }) {
          const rHand = rig.nb('rightHand').getWorldPosition(new V3());
          const lHand = rig.nb('leftHand').getWorldPosition(new V3());
          return Math.min(rHand.distanceTo(state.ball.pos), lHand.distanceTo(state.ball.pos)) <= state.ball.radius + 0.095;
        },
      },
      {
        id: 'B2_gather_to_triple_threat',
        label: '中割2：双手控球起身收至右侧腰胸投篮袋（Triple-Threat Pocket）',
        safeInterrupt: false,
        nominalDur: 0.48,
        minDur: 0.42,
        onEnter({ world, state, emitCue }) {
          world.actor.held.R = state.ball.id;
          world.actor.held.L = state.ball.id;
          emitCue('grip', { object: state.ball.id, hand: 'both' });
        },
        drive({ P, legIk, rig, state }, u) {
          const k = ease.io(u);
          legIk.pelvisHeight = mix(state.crouchY, state.standY - 0.035, k);
          P.lean.x = mix(0.46, 0.10, k);

          const pocketCenter = legIk.localToWorld(-0.08, legIk.pelvisHeight + 0.16, 0.26, new V3());
          const latL = legIk.localDirToWorld(1, 0, 0, new V3());
          const fwd = legIk.localDirToWorld(0, 0, 1, new V3());
          const r = state.ball.radius;

          // Right shooting hand behind/under ball; Left guide hand on left side
          P.R.pos.copy(pocketCenter).addScaledVector(fwd, -r * 0.72).add(new V3(0, -r * 0.35, 0));
          P.L.pos.copy(pocketCenter).addScaledVector(latL, r * 0.95);
          for (const sd of ['L', 'R']) {
            P[sd].eff = 'palm';
            P[sd].grip = 'splay';
            P[sd].grip2 = 'loose';
            P[sd].gmix = 0.35;
            P[sd].hl = 0.03;
          }
          P.R.a1 = 'f'; legIk.localDirToWorld(0, 0.65, 0.75, P.R.d1);
          P.R.a2 = 'p'; legIk.localDirToWorld(0.15, 0.42, 0.89, P.R.d2);
          P.L.a1 = 'f'; legIk.localDirToWorld(0, 0.45, 0.88, P.L.d1);
          P.L.a2 = 'p'; P.L.d2.copy(latL).negate();

          const rPalm = rig.nb('rightHand').getWorldPosition(new V3());
          const lPalm = rig.nb('leftHand').getWorldPosition(new V3());
          state.ball.attachToHands(rPalm, lPalm, fwd);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ state }) => state.ball.mode === 'held',
      commit({ world, state, addEffect, emitFact }) {
        const ball = state.ball;
        // Persist triple-threat ball cradle between pickup_ball and jump_shot!
        world.actor.handOverrides.R = (h, _P, w) => {
          const hipY = w.legIk.sPelvisY.x;
          const pocket = w.legIk.localToWorld(-0.08, hipY + 0.16, 0.26, new V3());
          const fwd = w.legIk.localDirToWorld(0, 0, 1, new V3());
          h.pos.copy(pocket).addScaledVector(fwd, -ball.radius * 0.72).add(new V3(0, -ball.radius * 0.35, 0));
          h.eff = 'palm';
          h.a1 = 'f'; w.legIk.localDirToWorld(0, 0.65, 0.75, h.d1);
          h.a2 = 'p'; w.legIk.localDirToWorld(0.15, 0.42, 0.89, h.d2);
          h.grip = 'splay'; h.grip2 = 'loose'; h.gmix = 0.35; h.hl = 0.03;
        };
        world.actor.handOverrides.L = (h, _P, w) => {
          const hipY = w.legIk.sPelvisY.x;
          const pocket = w.legIk.localToWorld(-0.08, hipY + 0.16, 0.26, new V3());
          const latL = w.legIk.localDirToWorld(1, 0, 0, new V3());
          const fwd = w.legIk.localDirToWorld(0, 0, 1, new V3());
          h.pos.copy(pocket).addScaledVector(latL, ball.radius * 0.95);
          h.eff = 'palm';
          h.a1 = 'f'; w.legIk.localDirToWorld(0, 0.45, 0.88, h.d1);
          h.a2 = 'p'; h.d2.copy(latL).negate();
          h.grip = 'splay'; h.grip2 = 'loose'; h.gmix = 0.35; h.hl = 0.03;
          ball.attachToHands(
            w.rig.nb('rightHand').getWorldPosition(new V3()),
            w.rig.nb('leftHand').getWorldPosition(new V3()),
            fwd,
          );
        };
        addEffect('ball_gathered');
        emitFact('ball_gathered', { ballPos: ball.pos.toArray().map((v) => Number(v.toFixed(3))) });
      },
    },
  });

  registry.register({
    id: 'jump_shot',
    category: 'athletic',
    zh: '全身起跳滞空投篮（沉球蓄力 → 三关节蹬伸腾空 → 最高点压腕拨指投射 → 滞空鹅颈跟随 → 前掌屈膝缓冲落地）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'gazeAndEyes'],
    resources: (args) => [
      'root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R',
      'arm.L', 'arm.R', 'hand.L', 'hand.R', 'gaze',
      `object.${args.ball || 'basketball_01'}`, `object.${args.hoop || 'hoop_01'}`,
    ],
    cancelPolicy: 'non_interruptible_segment',
    timeout: 6.5,
    preconditions({ world, args }) {
      if (world.actor.posture !== 'standing') return { ok: false, reason: 'must_be_standing' };
      const ball = world.getObject(args.ball || 'basketball_01');
      const hoop = world.getObject(args.hoop || 'hoop_01');
      if (!ball) return { ok: false, reason: 'basketball_not_found' };
      if (!hoop) return { ok: false, reason: 'hoop_not_found' };
      if (ball.mode !== 'held' && !world.isHolding('R', ball.id)) {
        return { ok: false, reason: 'ball_not_held' };
      }
      return { ok: true };
    },
    onEntry({ world, legIk, bodyProfile, args, state, intensity = 1 }) {
      state.ball = world.getObject(args.ball || 'basketball_01');
      state.hoop = world.getObject(args.hoop || 'hoop_01');
      state.standY = bodyProfile.dimensions.standingHipY;
      // Jump elevation scales smoothly with `intensity` (default ~0.24 m vertical leap!)
      state.jumpApexDeltaM = clamp((args.jumpHeightM ?? 0.24) * clamp(intensity, 0.65, 1.40), 0.12, 0.36);
      state.loadPelvisY = state.standY - 0.19 * clamp(intensity, 0.7, 1.25);
      state.apexPelvisY = state.standY + state.jumpApexDeltaM;
      state.released = false;
      state.maxAirborneFootY = 0;

      // Align root yaw toward hoop rim and set staggered right-foot-lead shooter stance
      const rim = state.hoop.rimCenter;
      const aimYaw = Math.atan2(rim.x - legIk.rootPos.x, rim.z - legIk.rootPos.z);
      legIk.rootYaw = aimYaw;
      state.aimYaw = aimYaw;
      state.baseFootL = legIk.localToWorld(0.095, 0, -0.03, new V3());
      state.baseFootR = legIk.localToWorld(-0.095, 0, 0.05, new V3()); // Shooting side foot slightly ahead!
      legIk.lockFoot('L', state.baseFootL);
      legIk.lockFoot('R', state.baseFootR);
      legIk.rootHl = 0.018; // Crisp ballistic responsiveness during explosive jump

      world.actor.handOverrides.L = null;
      world.actor.handOverrides.R = null;
    },
    breakdowns: [
      {
        id: 'B1_dip_and_load',
        label: '中割1：屈髋屈膝蓄力沉球，视线锁定篮筐前沿',
        safeInterrupt: true,
        nominalDur: 0.34,
        minDur: 0.30,
        drive({ P, legIk, rig, state }, u) {
          const k = ease.io(u);
          legIk.pelvisHeight = mix(state.standY - 0.03, state.loadPelvisY, k);
          P.lean.x = mix(0.10, 0.28, k);
          P.gaze.copy(state.hoop.rimCenter);

          // Dip ball into loaded pocket then begin lifting toward chest
          const dipY = legIk.pelvisHeight + mix(0.16, 0.24, k * k);
          const ballTarget = legIk.localToWorld(-0.07, dipY, 0.25, new V3());
          const fwd = legIk.localDirToWorld(0, 0, 1, new V3());
          const latL = legIk.localDirToWorld(1, 0, 0, new V3());
          const r = state.ball.radius;

          P.R.pos.copy(ballTarget).addScaledVector(fwd, -r * 0.65).add(new V3(0, -r * 0.45, 0));
          P.L.pos.copy(ballTarget).addScaledVector(latL, r * 0.94);
          P.R.eff = 'palm'; P.R.a1 = 'f'; legIk.localDirToWorld(0, 0.85, 0.52, P.R.d1);
          P.R.a2 = 'p'; legIk.localDirToWorld(0.1, 0.55, 0.82, P.R.d2);
          P.L.eff = 'palm'; P.L.a1 = 'f'; legIk.localDirToWorld(0, 0.72, 0.68, P.L.d1);
          P.L.a2 = 'p'; P.L.d2.copy(latL).negate();
          P.R.grip = 'splay'; P.L.grip = 'splay';
          P.R.hl = 0.024; P.L.hl = 0.024;

          state.ball.attachToHands(
            rig.nb('rightHand').getWorldPosition(new V3()),
            rig.nb('leftHand').getWorldPosition(new V3()),
            fwd,
          );
        },
      },
      {
        id: 'B2_explosive_takeoff_and_rise',
        label: '中割2：踝膝髋三关节爆发蹬伸离地腾空，举球上提至额前投篮点（Set Point）',
        safeInterrupt: false,
        nominalDur: 0.28,
        minDur: 0.25,
        onEnter({ world, legIk, emitFact }) {
          // Liftoff transitions from locked push-off (u < 0.35) to full airborne flight (u >= 0.35)!
          emitFact('takeoff_initiated');
          void world; void legIk;
        },
        drive({ world, P, legIk, rig, state }, u) {
          legIk.rootHl = 0.016;
          P.gaze.copy(state.hoop.rimCenter);
          const fwd = legIk.localDirToWorld(0, 0, 1, new V3());
          const latL = legIk.localDirToWorld(1, 0, 0, new V3());
          const r = state.ball.radius;

          if (u < 0.35) {
            // Explosive ground push-off while feet stay planted
            const kp = ease.in2(u / 0.35);
            legIk.pelvisHeight = mix(state.loadPelvisY, state.standY + 0.03, kp);
            P.lean.x = mix(0.28, 0.04, kp);
          } else {
            // Airborne flight ascent! Both feet unlock and rise together with plantarflexed ankles!
            const ka = (u - 0.35) / 0.65;
            const arc = 1 - (1 - ka) * (1 - ka); // Gravity decelerated upward parabola!
            world.actor.posture = 'airborne';
            world.actor.supports.clear();
            legIk.unlockFoot('L');
            legIk.unlockFoot('R');

            const liftY = state.jumpApexDeltaM * arc;
            legIk.pelvisHeight = state.standY + 0.02 + liftY;
            legIk.feet.L.solePos.set(state.baseFootL.x, liftY * 0.94, state.baseFootL.z);
            legIk.feet.R.solePos.set(state.baseFootR.x, liftY * 0.96, state.baseFootR.z);
            // Natural mid-air plantarflexion (toes pointed slightly downward)
            legIk.feet.L.pitch = -0.26 * arc;
            legIk.feet.R.pitch = -0.28 * arc;
            state.maxAirborneFootY = Math.max(state.maxAirborneFootY, liftY * 0.95);
            P.lean.x = -0.02 * arc;
          }

          // Raise ball up the shot line to forehead set-point (R hand cocked beneath ball, elbow aligned under ball!)
          const setPt = legIk.localToWorld(-0.08, legIk.pelvisHeight + mix(0.26, 0.56, ease.out(u)), mix(0.25, 0.20, u), new V3());
          P.R.pos.copy(setPt).addScaledVector(fwd, -r * 0.45).add(new V3(0, -r * 0.72, 0));
          P.L.pos.copy(setPt).addScaledVector(latL, r * 0.96);

          P.R.eff = 'palm';
          P.R.a1 = 'f'; legIk.localDirToWorld(0, 0.42, -0.90, P.R.d1); // Wrist cocked back ready to snap!
          P.R.a2 = 'p'; legIk.localDirToWorld(0.05, 0.88, 0.46, P.R.d2); // Palm facing up/toward hoop under ball
          legIk.localDirToWorld(-0.22, -0.35, 0.91, P.R.pole); // Shooting elbow tucked in & pointing forward under ball!

          P.L.eff = 'palm';
          P.L.a1 = 'f'; legIk.localDirToWorld(0, 0.92, 0.35, P.L.d1);
          P.L.a2 = 'p'; P.L.d2.copy(latL).negate();
          P.R.grip = 'splay'; P.L.grip = 'splay';
          P.R.hl = 0.020; P.L.hl = 0.020;

          state.ball.attachToHands(
            rig.nb('rightHand').getWorldPosition(new V3()),
            rig.nb('leftHand').getWorldPosition(new V3()),
            fwd,
          );
        },
      },
      {
        id: 'B3_apex_flick_and_release',
        label: '中割3：腾空最高点右臂高举伸肘、鹅颈压腕拨指发射篮球，左辅助手干净剥离',
        safeInterrupt: false,
        nominalDur: 0.20,
        minDur: 0.18,
        drive({ world, args, P, legIk, rig, state, emitCue, emitFact, addEffect }, u) {
          P.gaze.copy(state.hoop.rimCenter);
          // Near-apex hover parabola: u in [0, 1] maps across apex [-0.4 .. +0.6]
          const parabola = 1 - Math.pow((u - 0.38) * 0.95, 2) * 0.35;
          const liftY = state.jumpApexDeltaM * parabola;
          legIk.pelvisHeight = state.standY + 0.02 + liftY;
          legIk.feet.L.solePos.set(state.baseFootL.x, liftY * 0.94, state.baseFootL.z);
          legIk.feet.R.solePos.set(state.baseFootR.x, liftY * 0.96, state.baseFootR.z);
          state.maxAirborneFootY = Math.max(state.maxAirborneFootY, liftY * 0.95);

          const k = ease.out(u);
          // High shooting arm extension (~55-60 deg up toward hoop) + crisp downward goose-neck wrist snap!
          const releasePt = legIk.localToWorld(-0.09, legIk.pelvisHeight + mix(0.56, 0.74, k), mix(0.20, 0.33, k), new V3());
          P.R.pos.copy(releasePt);
          P.R.eff = 'wrist';
          P.R.a1 = 'f';
          // Fingers snap from cocked-back (-Z/+Y) through vertical to downward goose-neck (+Z, -Y)!
          const snapPitch = mix(0.65, -0.78, ease.io(u));
          legIk.localDirToWorld(0, snapPitch, 0.88, P.R.d1);
          P.R.a2 = 'p';
          legIk.localDirToWorld(0.06, -0.68, 0.72, P.R.d2);
          legIk.localDirToWorld(-0.26, -0.25, 0.92, P.R.pole);
          P.R.grip = u > 0.55 ? 'relaxed' : 'splay';
          P.R.hl = 0.016;
          P.shR.x = 0.22;

          // Left guide hand holds steady just off the side without thumbing the ball
          legIk.localToWorld(0.11, legIk.pelvisHeight + 0.55, 0.24, P.L.pos);
          P.L.eff = 'palm';
          P.L.a1 = 'f'; legIk.localDirToWorld(0, 0.94, 0.25, P.L.d1);
          P.L.a2 = 'p'; legIk.localDirToWorld(-1, 0, 0.1, P.L.d2);
          P.L.grip = 'flat';
          P.L.hl = 0.022;

          if (!state.released && u < 0.52) {
            const fwd = legIk.localDirToWorld(0, 0.35, 0.93, new V3());
            state.ball.attachToHands(rig.nb('rightHand').getWorldPosition(new V3()), null, fwd);
          } else if (!state.released && u >= 0.52) {
            // Release ball at true jump apex along physical projectile parabola!
            state.released = true;
            world.actor.held.R = null;
            world.actor.held.L = null;
            const aimTarget = state.hoop.rimCenter.clone();
            if (Array.isArray(args.aimOffset)) {
              aimTarget.x += args.aimOffset[0] || 0;
              aimTarget.y += args.aimOffset[1] || 0;
              aimTarget.z += args.aimOffset[2] || 0;
            }
            const distH = Math.hypot(aimTarget.x - state.ball.pos.x, aimTarget.z - state.ball.pos.z);
            const flightT = clamp(0.54 + distH * 0.12, 0.52, 0.92);
            state.ball.launchToward(aimTarget, flightT, 18.0);
            addEffect('shot_released');
            emitCue('release', { object: state.ball.id, hand: 'R' });
            emitFact('jump_shot_released', {
              releasePos: state.ball.pos.toArray().map((v) => Number(v.toFixed(3))),
              launchVelMps: state.ball.vel.toArray().map((v) => Number(v.toFixed(2))),
              airborneFootHeightM: Number(state.maxAirborneFootY.toFixed(3)),
            });
          }
        },
      },
      {
        id: 'B4_descent_and_landing_absorb',
        label: '中割4：保持高举鹅颈投篮手型下落 → 前掌触地锁足 → 屈膝屈髋缓冲卸力',
        safeInterrupt: false,
        nominalDur: 0.48,
        minDur: 0.44,
        drive({ world, P, legIk, state }, u) {
          P.gaze.copy(state.hoop.rimCenter);

          if (u < 0.44) {
            // Free-fall descent to touchdown at u = 0.44
            const kd = ease.in2(u / 0.44);
            const curLift = state.jumpApexDeltaM * 0.85 * (1 - kd);
            legIk.pelvisHeight = mix(state.standY + state.jumpApexDeltaM * 0.85, state.standY - 0.02, kd);
            legIk.feet.L.solePos.set(state.baseFootL.x, Math.max(0, curLift), state.baseFootL.z);
            legIk.feet.R.solePos.set(state.baseFootR.x, Math.max(0, curLift), state.baseFootR.z);
            legIk.feet.L.pitch = -0.22 * (1 - kd);
            legIk.feet.R.pitch = -0.24 * (1 - kd);
          } else {
            // Touchdown! Lock both soles flat on y = 0 and flex knees to absorb landing impulse!
            if (world.actor.posture === 'airborne') {
              world.actor.posture = 'standing';
              world.actor.supports = new Set(['foot.L', 'foot.R']);
              legIk.feet.L.pitch = 0;
              legIk.feet.R.pitch = 0;
              legIk.lockFoot('L', state.baseFootL);
              legIk.lockFoot('R', state.baseFootR);
            }
            const ka = (u - 0.44) / 0.56;
            const absorbDip = Math.sin(Math.PI * ka) * 0.145;
            legIk.pelvisHeight = state.standY - absorbDip;
            P.lean.x = 0.04 + absorbDip * 1.1;
          }

          // Hold shooter's goose-neck follow-through in the air & fade gracefully on landing!
          const holdFade = u < 0.62 ? 1 : 1 - ease.io((u - 0.62) / 0.38);
          const followPt = legIk.localToWorld(-0.09, legIk.pelvisHeight + 0.72, 0.33, new V3());
          const restPtR = legIk.localToWorld(-0.19, legIk.pelvisHeight - 0.02, 0.06, new V3());
          P.R.pos.lerpVectors(restPtR, followPt, holdFade);
          P.R.eff = 'wrist';
          P.R.a1 = 'f'; legIk.localDirToWorld(0, mix(-0.92, -0.78, holdFade), mix(0.25, 0.86, holdFade), P.R.d1);
          P.R.a2 = 'p'; legIk.localDirToWorld(mix(1, 0.06, holdFade), -0.65, 0.72, P.R.d2);
          P.R.grip = 'relaxed';
          P.R.hl = 0.035;

          const guidePt = legIk.localToWorld(0.12, legIk.pelvisHeight + 0.46, 0.22, new V3());
          const restPtL = legIk.localToWorld(0.19, legIk.pelvisHeight - 0.02, 0.06, new V3());
          P.L.pos.lerpVectors(restPtL, guidePt, holdFade * 0.85);
          P.L.grip = 'relaxed';
          P.L.hl = 0.045;
        },
        onExit({ world, legIk, state }) {
          world.actor.posture = 'standing';
          world.actor.supports = new Set(['foot.L', 'foot.R']);
          legIk.pelvisHeight = state.standY;
          legIk.feet.L.pitch = 0;
          legIk.feet.R.pitch = 0;
          legIk.lockFoot('L', state.baseFootL);
          legIk.lockFoot('R', state.baseFootR);
          legIk.rootHl = 0.06;
        },
      },
      {
        id: 'B5_watch_flight_resolution',
        label: '中割5：站稳目送篮球抛物线空心入网',
        safeInterrupt: true,
        nominalDur: 0.42,
        minDur: 0.12,
        maxDur: 1.35,
        drive({ P, state }) {
          P.gaze.copy(state.ball.pos);
        },
        guard({ state }) {
          return state.ball.scored || state.ball.bouncedFloorAfterRelease;
        },
      },
    ],
    terminal: {
      stabilityTicks: 3,
      timeout: 1.2,
      failReason: 'shot_missed',
      predicate({ args, state, world }) {
        const landed = world.actor.posture === 'standing' && world.legIk.feet.L.locked && world.legIk.feet.R.locked;
        if (!landed) return false;
        if (args.requireScore === false) return state.released;
        return state.ball.scored;
      },
      commit({ state, addEffect, emitFact }) {
        if (state.ball.scored) addEffect('basketball_scored');
        emitFact('jump_shot_completed', {
          scored: state.ball.scored,
          peakBallHeightM: Number(state.ball.peakHeightM.toFixed(3)),
          minRimHorizontalErrM: Number(state.ball.minRimHorizontalErrM.toFixed(4)),
          maxAirborneFootY: Number(state.maxAirborneFootY.toFixed(3)),
        });
      },
    },
    cleanup({ world, legIk, state }) {
      legIk.rootHl = 0.06;
      if (world.actor.posture === 'airborne') {
        world.actor.posture = 'standing';
        world.actor.supports = new Set(['foot.L', 'foot.R']);
        legIk.pelvisHeight = state.standY || 0.89;
        legIk.feet.L.solePos.y = 0;
        legIk.feet.R.solePos.y = 0;
        legIk.feet.L.pitch = 0;
        legIk.feet.R.pitch = 0;
        legIk.lockFoot('L');
        legIk.lockFoot('R');
      }
    },
  });

  // ===========================================================================
  // 2. BOXING & HEAD-MOVEMENT EVASION SKILLS
  //    (`boxing_stance`, `boxing_slip`, `boxing_weave`, `boxing_punch`, `exit_combat_stance`)
  // ===========================================================================
  registry.register({
    id: 'boxing_stance',
    category: 'combat',
    zh: '进入正架拳击抱架（前后分腿微屈膝、侧身收下巴、双拳护腮、双肘贴肋）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'handsAndFingers', 'spineAndPelvis'],
    resources: ['root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 2.5,
    preconditions({ world }) {
      return world.actor.posture === 'standing' ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ world, legIk, bodyProfile, args, state }) {
      const targetPt = args.target ? world.resolveTargetPoint(args.target) : null;
      const faceYaw = targetPt
        ? Math.atan2(targetPt.x - legIk.rootPos.x, targetPt.z - legIk.rootPos.z)
        : legIk.rootYaw;
      state.startYaw = legIk.rootYaw;
      state.guardYaw = faceYaw;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.fightPelvisY = state.standY - 0.055; // Athletic soft knee bend

      // Orthodox split stance: left lead foot forward (+0.17m), right rear foot back (-0.16m) & lateral (-0.13m)
      const c = Math.cos(faceYaw);
      const s = Math.sin(faceYaw);
      const lx = (x, z) => new V3(legIk.rootPos.x + x * c + z * s, 0, legIk.rootPos.z - x * s + z * c);
      state.leadFootL = lx(0.09, 0.16);
      state.rearFootR = lx(-0.13, -0.15);
      state.footL0 = legIk.feet.L.solePos.clone();
      state.footR0 = legIk.feet.R.solePos.clone();
      state.targetPt = targetPt;
    },
    breakdowns: [
      {
        id: 'B1_step_into_orthodox_guard',
        label: '中割1：迈入前后正架步距、沉髋收颌、双拳提至护腮抱架',
        nominalDur: 0.40,
        minDur: 0.35,
        drive({ P, legIk, state }, u) {
          const k = ease.io(u);
          legIk.rootYaw = state.startYaw + shortestAngle(state.startYaw, state.guardYaw) * k;
          legIk.pelvisHeight = mix(legIk.pelvisHeight, state.fightPelvisY, k);

          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.lerpVectors(state.footL0, state.leadFootL, k);
          legIk.feet.L.solePos.y = Math.sin(Math.PI * k) * 0.024;
          legIk.feet.L.yaw = legIk.rootYaw - 0.12;
          legIk.feet.R.solePos.lerpVectors(state.footR0, state.rearFootR, k);
          legIk.feet.R.yaw = legIk.rootYaw - 0.52; // Rear foot turned ~30 deg outward for stable push/pivot!

          // Bladed torso (-24 deg yaw) & chin tuck
          P.lean.set(0.14 * k, -0.34 * k, 0);
          P.head.x = 0.10 * k;
          applyOrthodoxGuardHand('L', P, legIk, legIk.pelvisHeight);
          applyOrthodoxGuardHand('R', P, legIk, legIk.pelvisHeight);
          if (state.targetPt) P.gaze.copy(state.targetPt);
        },
        onExit({ legIk, state }) {
          legIk.feet.L.solePos.y = 0;
          legIk.feet.R.solePos.y = 0;
          legIk.lockFoot('L', state.leadFootL);
          legIk.lockFoot('R', state.rearFootR);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      commit({ world, legIk, state, addEffect, emitFact }) {
        world.actor.combatGuard = true;
        world.actor.fightPelvisY = state.fightPelvisY;
        world.actor.torsoLean.set(0.14, -0.34, 0);
        // Persist tight orthodox cheek guard between slips, weaves, and punches!
        for (const side of ['L', 'R']) {
          world.actor.handOverrides[side] = (_h, P, w) => {
            applyOrthodoxGuardHand(side, P, w.legIk, w.legIk.sPelvisY.x);
          };
        }
        if (state.targetPt) world.actor.gazeTarget = state.targetPt.clone();
        addEffect('boxing_guard_active');
        emitFact('boxing_guard_established', {
          leadFoot: legIk.feet.L.solePos.toArray().map((v) => Number(v.toFixed(3))),
          rearFoot: legIk.feet.R.solePos.toArray().map((v) => Number(v.toFixed(3))),
        });
      },
    },
  });

  // 2B. `boxing_slip` (侧闪摇避 — outside/inside slip off the punch centerline!)
  registry.register({
    id: 'boxing_slip',
    category: 'combat',
    zh: '拳击侧闪（屈膝拧腰偏头移出直拳中线，双手严守护腮抱架，视线紧盯对手）',
    capabilities: ['legsAndFeet', 'spineAndPelvis', 'armsAndWrists', 'headAndNeck'],
    resources: ['pelvis', 'torso', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 2.5,
    preconditions({ world }) {
      return world.actor.posture === 'standing' ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ world, rig, legIk, args, state, intensity = 1 }) {
      state.dir = args.direction === 'right' ? 'right' : 'left';
      state.latSign = state.dir === 'left' ? 1 : -1; // +1 = slip to actor's left (+X_local), -1 = slip to actor's right (-X_local)
      state.basePelvisY = world.actor.fightPelvisY || 0.835;
      state.headCenter0 = rig.nb('head').getWorldPosition(new V3());
      state.maxHeadShiftM = 0;
      state.amp = clamp(intensity, 0.55, 1.55);
      legIk.rootHl = 0.020;

      const bag = world.getObject('heavy_bag_01');
      state.bag = bag;
      if (bag) bag.setThreat('jab_line', state.headCenter0);
    },
    breakdowns({ args }) {
      const slipDur = args.slipDur ?? 0.19;
      const holdDur = args.holdDur ?? 0.12;
      const recDur = args.stayLoaded ? 0.06 : 0.18;

      const driveSlip = ({ P, legIk, rig, state }, env) => {
        legIk.rootHl = 0.018;
        const sgn = state.latSign;
        const a = state.amp;
        // Weight shifts onto target leg + crisp knee dip + waist roll/torsion moves head 16-20 cm off centerline!
        legIk.pelvisLocalOffset.x = 0.075 * sgn * a * env;
        legIk.pelvisLocalOffset.z = 0.03 * env;
        legIk.pelvisHeight = state.basePelvisY - 0.055 * a * env;

        P.lean.x = 0.16 + 0.12 * env;
        // Slip left (inside/outside): rotate right shoulder forward (-yaw) & roll torso left (+roll)
        P.lean.y = -0.34 + (-0.28 * sgn * a) * env;
        P.lean.z = -0.26 * sgn * a * env;
        P.head.z = -0.10 * sgn * env;

        // Keep guard hands tracking the slipped head/cheeks so jaw is never exposed!
        const latShift = 0.105 * sgn * a * env;
        applyOrthodoxGuardHand('L', P, legIk, legIk.pelvisHeight, latShift, -0.02 * env);
        applyOrthodoxGuardHand('R', P, legIk, legIk.pelvisHeight, latShift, -0.02 * env);

        const headNow = rig.nb('head').getWorldPosition(new V3());
        // Measure horizontal lateral displacement perpendicular to facing line!
        const latAxis = legIk.localDirToWorld(1, 0, 0, new V3());
        const latDisp = Math.abs(headNow.clone().sub(state.headCenter0).dot(latAxis));
        state.maxHeadShiftM = Math.max(state.maxHeadShiftM, latDisp);
        if (state.bag) {
          state.bag.evasionStats.maxLateralSlipM = Math.max(state.bag.evasionStats.maxLateralSlipM, latDisp);
        }
      };

      return [
        {
          id: 'B1_slip_off_centerline',
          label: '中割1：拧腰沉膝快速侧闪脱离来拳中线',
          nominalDur: slipDur,
          minDur: slipDur * 0.9,
          drive(ctx, u) { driveSlip(ctx, ease.out(u)); },
        },
        {
          id: 'B2_evasion_apex',
          label: '中割2：侧闪顶点蓄力（确认头部净空脱离直拳通道）',
          nominalDur: holdDur,
          minDur: holdDur * 0.9,
          drive(ctx) { driveSlip(ctx, 1); },
        },
        {
          id: 'B3_coil_or_recover',
          label: args.stayLoaded ? '中割3：保持蓄力弹簧态衔接反击拳' : '中割3：弹性回位正架中线',
          nominalDur: recDur,
          minDur: recDur * 0.85,
          drive(ctx, u) {
            const endEnv = args.stayLoaded ? 0.65 : 0;
            driveSlip(ctx, mix(1, endEnv, ease.io(u)));
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      failReason: 'insufficient_slip_clearance',
      predicate({ state }) {
        // Real geometric evasion guard: head must genuinely displace >= 9.5 cm off centerline!
        return state.maxHeadShiftM >= 0.095;
      },
      commit({ state, legIk, addEffect, emitFact }) {
        legIk.rootHl = 0.06;
        if (state.bag) {
          state.bag.evasionStats.slipsVerified++;
          state.bag.setThreat('none');
        }
        addEffect(`slipped_${state.dir}`);
        emitFact('boxing_slip_evaded', {
          direction: state.dir,
          maxLateralHeadShiftM: Number(state.maxHeadShiftM.toFixed(4)),
        });
      },
    },
    cleanup({ legIk, state }) {
      legIk.pelvisLocalOffset.set(0, 0, 0);
      legIk.rootHl = 0.06;
      state.bag?.setThreat('none');
    },
  });

  // 2C. `boxing_weave` (U型潜闪摇闪 — Bob-and-Weave ducking under a sweeping hook!)
  registry.register({
    id: 'boxing_weave',
    category: 'combat',
    zh: 'U型潜闪摇闪（屈膝下潜 → 沿U型轨迹低头穿出平勾拳扫掠平面 → 换腿蓄力上浮）',
    capabilities: ['legsAndFeet', 'spineAndPelvis', 'armsAndWrists', 'headAndNeck'],
    resources: ['pelvis', 'torso', 'leg.L', 'leg.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'at_safe_point',
    timeout: 3.0,
    preconditions({ world }) {
      return world.actor.posture === 'standing' ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ world, rig, legIk, args, state, intensity = 1 }) {
      state.dir = args.direction === 'right_to_left' ? 'right_to_left' : 'left_to_right';
      state.startSign = state.dir === 'left_to_right' ? 1 : -1;
      state.basePelvisY = world.actor.fightPelvisY || 0.835;
      state.amp = clamp(intensity, 0.65, 1.45);
      state.minHeadY = rig.nb('head').getWorldPosition(new V3()).y;
      state.maxHorizontalSpanM = 0;
      state.head0 = rig.nb('head').getWorldPosition(new V3());
      legIk.rootHl = 0.020;

      const bag = world.getObject('heavy_bag_01');
      state.bag = bag;
      if (bag) bag.setThreat('hook_sweep', state.head0);
    },
    breakdowns: [
      {
        id: 'B1_dip_and_u_roll',
        label: '中割1：深屈双膝下潜并划出U型重心转移弧线（头顶低于 1.18m 勾拳线）',
        safeInterrupt: false,
        nominalDur: 0.56,
        minDur: 0.50,
        drive({ P, legIk, rig, state }, u) {
          legIk.rootHl = 0.018;
          // Parametric U-curve: theta in [0, pi]
          //   x_lateral(u) = cos(pi * u) * startSign  (+1 -> 0 -> -1)
          //   y_drop(u)    = sin(pi * u)              (0 -> deep bottom 1.0 -> 0)
          const theta = Math.PI * ease.io(u);
          const latPhase = Math.cos(theta) * state.startSign * Math.sin(Math.PI * Math.min(1, u * 3.2));
          const dropPhase = Math.sin(theta);
          const a = state.amp;

          const pelvisDrop = 0.30 * Math.max(0.92, a) * dropPhase;
          legIk.pelvisHeight = state.basePelvisY - pelvisDrop;
          legIk.pelvisLocalOffset.x = 0.095 * a * latPhase;
          legIk.pelvisLocalOffset.z = 0.04 * dropPhase;

          // Deep waist hinge at the bottom of the U so head ducks cleanly below y = 1.15 m!
          P.lean.x = 0.18 + 0.44 * a * dropPhase;
          P.lean.y = -0.32 - 0.24 * latPhase;
          P.lean.z = -0.22 * a * latPhase;
          P.head.x = -0.18 * dropPhase; // Eyes stay up looking through eyebrows at opponent!

          const guardShift = 0.10 * a * latPhase;
          applyOrthodoxGuardHand('L', P, legIk, legIk.pelvisHeight, guardShift, 0.08 * dropPhase, 0.11 * dropPhase);
          applyOrthodoxGuardHand('R', P, legIk, legIk.pelvisHeight, guardShift, 0.08 * dropPhase, 0.11 * dropPhase);

          const headW = rig.nb('head').getWorldPosition(new V3());
          state.minHeadY = Math.min(state.minHeadY, headW.y);
          const latAxis = legIk.localDirToWorld(1, 0, 0, new V3());
          state.maxHorizontalSpanM = Math.max(
            state.maxHorizontalSpanM,
            Math.abs(headW.clone().sub(state.head0).dot(latAxis)),
          );
          if (state.bag) {
            state.bag.evasionStats.minWeaveHeadY = Math.min(state.bag.evasionStats.minWeaveHeadY, headW.y);
          }
        },
      },
      {
        id: 'B2_rise_coiled_guard',
        label: '中割2：重心转至出侧支撑腿蓄力回升，保持严密护腮抱架',
        nominalDur: 0.16,
        minDur: 0.14,
        drive({ P, legIk, state }, u) {
          const k = ease.out(u);
          legIk.pelvisHeight = mix(legIk.pelvisHeight, state.basePelvisY, k);
          legIk.pelvisLocalOffset.multiplyScalar(1 - k);
          P.lean.set(0.14, -0.34, 0);
          applyOrthodoxGuardHand('L', P, legIk, legIk.pelvisHeight);
          applyOrthodoxGuardHand('R', P, legIk, legIk.pelvisHeight);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      failReason: 'weave_too_high_hit_by_hook',
      predicate({ state }) {
        // Hook sweeps at y = 1.25 m; head bone center (~1.34 m neutral) must duck <= 1.185 m!
        return state.minHeadY <= 1.185;
      },
      commit({ legIk, state, addEffect, emitFact }) {
        legIk.pelvisLocalOffset.set(0, 0, 0);
        legIk.pelvisHeight = state.basePelvisY;
        legIk.rootHl = 0.06;
        if (state.bag) {
          state.bag.evasionStats.weavesVerified++;
          state.bag.setThreat('none');
        }
        addEffect('weaved_under_hook');
        emitFact('boxing_weave_evaded', {
          direction: state.dir,
          minHeadHeightM: Number(state.minHeadY.toFixed(3)),
          hookClearanceMarginM: Number((1.25 - state.minHeadY).toFixed(3)),
        });
      },
    },
    cleanup({ legIk, state }) {
      legIk.pelvisLocalOffset.set(0, 0, 0);
      legIk.pelvisHeight = state.basePelvisY || 0.835;
      legIk.rootHl = 0.06;
      state.bag?.setThreat('none');
    },
  });

  // 2D. `boxing_punch` (`jab` | `cross` | `lead_hook` | `rear_uppercut`)
  registry.register({
    id: 'boxing_punch',
    category: 'combat',
    zh: '动力链发力出拳（蹬地转髋拧肩 → 旋腕击打目标沙袋 → 极速弹回护腮抱架）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis', 'legsAndFeet'],
    resources: (args) => {
      const kind = args.punch || 'jab';
      const isLeft = kind === 'jab' || kind === 'lead_hook';
      const side = isLeft ? 'L' : 'R';
      return ['pelvis', 'torso', `arm.${side}`, `hand.${side}`];
    },
    cancelPolicy: 'immediate_safe',
    timeout: 2.2,
    validateArgs(args) {
      const valid = new Set(['jab', 'cross', 'lead_hook', 'rear_uppercut']);
      return args.punch && !valid.has(args.punch)
        ? [`未知拳法 "${args.punch}"（支持 jab / cross / lead_hook / rear_uppercut）`]
        : [];
    },
    preconditions({ world }) {
      return world.actor.posture === 'standing' ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ world, legIk, args, state, intensity = 1 }) {
      const kind = args.punch || 'jab';
      state.kind = kind;
      state.side = (kind === 'jab' || kind === 'lead_hook') ? 'L' : 'R';
      state.guardSide = state.side === 'L' ? 'R' : 'L';
      state.basePelvisY = world.actor.fightPelvisY || 0.835;
      state.power = clamp(intensity, 0.55, 1.55);

      const bag = world.getObject(args.target || 'heavy_bag_01');
      state.bag = bag;
      state.hitsBefore = bag ? bag.hitCount : 0;
      const zone = kind === 'rear_uppercut' ? 'body_zone' : 'head_zone';
      state.strikePt = bag
        ? bag.getAffordanceWorld(zone).pos.clone().add(legIk.localDirToWorld(0, 0, 0.05, new V3()))
        : legIk.localToWorld(0, state.basePelvisY + 0.44, 0.54, new V3());

      state.pelvisOff0 = legIk.pelvisLocalOffset.clone();
      // Arm heavy bag collision detector while punch is live!
      world._punchArmed = true;
      world.actor.handOverrides[state.side] = null;
    },
    breakdowns({ state }) {
      const isJab = state.kind === 'jab';
      const extDur = isJab ? 0.11 : 0.14;
      const impDur = 0.055;
      const retDur = isJab ? 0.13 : 0.16;

      const drivePunchPose = ({ P, legIk, world }, phaseMode, u) => {
        const sd = state.side;
        const sgn = sd === 'L' ? 1 : -1;
        const h = P[sd];
        const pwr = state.power;

        // Always keep the opposite hand disciplined on high jaw guard!
        applyOrthodoxGuardHand(state.guardSide, P, legIk, legIk.pelvisHeight);

        const guardHome = sd === 'L'
          ? legIk.localToWorld(0.11, legIk.pelvisHeight + 0.41, 0.25, new V3())
          : legIk.localToWorld(-0.10, legIk.pelvisHeight + 0.38, 0.16, new V3());

        // Refresh live bag surface target so combinations hit a swinging bag accurately!
        const liveTarget = state.bag
          ? state.bag.getAffordanceWorld(state.kind === 'rear_uppercut' ? 'body_zone' : 'head_zone').pos
            .clone().add(legIk.localDirToWorld(0, 0, 0.095 * pwr, new V3()))
          : state.strikePt;

        const extK = phaseMode === 'extend' ? ease.out2(u) : phaseMode === 'impact' ? 1 : (1 - ease.in2(u));
        legIk.pelvisLocalOffset.x = state.pelvisOff0.x * (1 - extK);
        legIk.pelvisLocalOffset.z = 0.055 * pwr * extK;

        if (state.kind === 'jab') {
          h.pos.lerpVectors(guardHome, liveTarget, extK);
          P.lean.set(0.16 + 0.06 * extK, -0.34 - 0.14 * pwr * extK, 0);
          P.shL.y = 0.28 * pwr * extK; // Protract lead shoulder!
          // Corkscrew pronation: palm rotates down (-Y) at full extension!
          legIk.localDirToWorld(0, 0.08, 0.99, h.d1);
          legIk.localDirToWorld(0, -1, 0.05, h.d2);
          legIk.localDirToWorld(0.32, -0.82, -0.45, h.pole);
        } else if (state.kind === 'cross') {
          h.pos.lerpVectors(guardHome, liveTarget, extK);
          // Full rear hip & shoulder whip (+yaw) + rear heel pivot!
          P.lean.set(0.18 + 0.08 * extK, mix(-0.34, 0.32 * pwr, extK), -0.05 * extK);
          P.shR.y = 0.34 * pwr * extK;
          legIk.feet.R.yaw = legIk.rootYaw - mix(0.52, 0.05, extK);
          legIk.feet.R.pitch = -0.14 * extK; // Rear heel pivots off floor!
          legIk.localDirToWorld(0, 0.06, 0.99, h.d1);
          legIk.localDirToWorld(0, -1, 0.05, h.d2);
          legIk.localDirToWorld(-0.36, -0.78, -0.48, h.pole);
        } else if (state.kind === 'lead_hook') {
          // Circular horizontal hook arc! Elbow flares wide (`outward`) at 90-deg shoulder height!
          if (world.joints) world.joints.armOverrides.L = { elbowBias: 'outward', elbowSwivelDeg: 34 };
          const wideArc = legIk.localToWorld(0.34 * pwr, legIk.pelvisHeight + 0.43, 0.32, new V3());
          const hookTarget = liveTarget.clone().add(legIk.localDirToWorld(0.06, 0.02, 0, new V3()));
          if (phaseMode === 'extend') {
            if (u < 0.42) h.pos.lerpVectors(guardHome, wideArc, ease.out(u / 0.42));
            else h.pos.lerpVectors(wideArc, hookTarget, ease.in2((u - 0.42) / 0.58));
          } else if (phaseMode === 'impact') {
            h.pos.copy(hookTarget).add(legIk.localDirToWorld(-0.05, 0, 0, new V3()));
          } else {
            h.pos.lerpVectors(hookTarget, guardHome, ease.io(u));
          }
          // Lead foot pivots & torso whips violently right (-yaw) driving the hook!
          P.lean.set(0.17, mix(-0.22, -0.62 * pwr, extK), -0.08 * extK);
          P.shL.x = 0.16 * extK;
          legIk.feet.L.yaw = legIk.rootYaw - 0.12 - 0.30 * extK;
          legIk.localDirToWorld(-0.92, 0.05, 0.38, h.d1); // Forearm sweeps horizontally across!
          legIk.localDirToWorld(0, -1, 0.1, h.d2);
          legIk.localDirToWorld(0.95, 0.18, -0.22, h.pole);
        } else if (state.kind === 'rear_uppercut') {
          // Dip rear hip then drive rising vertical uppercut with supinated palm (facing boxer)!
          const dropDip = phaseMode === 'extend' && u < 0.35 ? Math.sin((u / 0.35) * Math.PI * 0.5) : (1 - extK) * 0.3;
          legIk.pelvisHeight = state.basePelvisY - 0.06 * dropDip + 0.03 * extK;
          const lowCoil = legIk.localToWorld(-0.14, legIk.pelvisHeight + 0.20, 0.22, new V3());
          const upperTarget = liveTarget.clone().add(new V3(0, 0.05 * extK, 0));
          if (phaseMode === 'extend') {
            if (u < 0.32) h.pos.lerpVectors(guardHome, lowCoil, u / 0.32);
            else h.pos.lerpVectors(lowCoil, upperTarget, ease.out2((u - 0.32) / 0.68));
          } else if (phaseMode === 'impact') {
            h.pos.copy(upperTarget);
          } else {
            h.pos.lerpVectors(upperTarget, guardHome, ease.io(u));
          }
          P.lean.set(0.20 - 0.08 * extK, mix(-0.38, 0.26 * pwr, extK), 0.10 * extK);
          P.shR.y = 0.28 * extK;
          legIk.localDirToWorld(0.05, 0.86, 0.50, h.d1); // Forearm driving upward!
          legIk.localDirToWorld(0.05, 0.45, -0.88, h.d2); // Supinated palm facing backward toward self!
          legIk.localDirToWorld(-0.28, -0.92, -0.20, h.pole);
        }

        h.eff = 'wrist';
        h.a1 = 'f';
        h.a2 = 'p';
        h.grip = 'fist';
        h.hl = 0.012; // Ultra-snappy combat IK tracking!
        void sgn;
      };

      return [
        {
          id: 'B1_kinetic_whip_extend',
          label: `中割1：${state.kind} 蹬转髋肩动力链爆发刺出`,
          safeInterrupt: false,
          nominalDur: extDur,
          minDur: extDur * 0.9,
          drive(ctx, u) { drivePunchPose(ctx, 'extend', u); },
        },
        {
          id: 'B2_impact_through_target',
          label: '中割2：拳峰穿透击打点传递冲量',
          safeInterrupt: false,
          nominalDur: impDur,
          minDur: impDur * 0.85,
          drive(ctx, u) { drivePunchPose(ctx, 'impact', u); },
        },
        {
          id: 'B3_snap_recoil_to_guard',
          label: '中割3：快速弹性收拳归位护腮抱架',
          nominalDur: retDur,
          minDur: retDur * 0.9,
          drive(ctx, u) { drivePunchPose(ctx, 'retract', u); },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      failReason: 'punch_missed_bag',
      predicate({ args, state }) {
        if (!state.bag || args.requireHit === false) return true;
        return state.bag.hitCount > state.hitsBefore;
      },
      commit({ world, legIk, state, addEffect, emitFact }) {
        world._punchArmed = false;
        legIk.pelvisLocalOffset.set(0, 0, 0);
        if (world.joints) world.joints.armOverrides.L = null;
        legIk.feet.R.pitch = 0;
        legIk.feet.R.yaw = legIk.rootYaw - 0.52;
        legIk.feet.L.yaw = legIk.rootYaw - 0.12;
        legIk.pelvisHeight = state.basePelvisY;
        const side = state.side;
        world.actor.handOverrides[side] = (_h, P, w) => {
          applyOrthodoxGuardHand(side, P, w.legIk, w.legIk.sPelvisY.x);
        };
        addEffect(`punch_${state.kind}`);
        emitFact('punch_landed', {
          punch: state.kind,
          hand: state.side,
          bagHitCount: state.bag ? state.bag.hitCount : 0,
          lastHit: state.bag?.lastHit || null,
        });
      },
    },
    cleanup({ world, legIk, state }) {
      world._punchArmed = false;
      if (world.joints) world.joints.armOverrides.L = null;
      legIk.feet.R.pitch = 0;
      const side = state.side;
      if (side && world.actor.combatGuard) {
        world.actor.handOverrides[side] = (_h, P, w) => {
          applyOrthodoxGuardHand(side, P, w.legIk, w.legIk.sPelvisY.x);
        };
      }
    },
  });

  registry.register({
    id: 'exit_combat_stance',
    category: 'combat',
    zh: '解除拳击抱架回归自然双足站立',
    resources: ['pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', 'arm.L', 'arm.R', 'hand.L', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 2.0,
    onEntry({ world, legIk, bodyProfile, state }) {
      world.actor.combatGuard = false;
      world.actor.handOverrides.L = null;
      world.actor.handOverrides.R = null;
      state.standY = bodyProfile.dimensions.standingHipY;
      const c = Math.cos(legIk.rootYaw);
      const s = Math.sin(legIk.rootYaw);
      state.goalL = new V3(legIk.rootPos.x + 0.086 * c, 0, legIk.rootPos.z - 0.086 * s);
      state.goalR = new V3(legIk.rootPos.x - 0.086 * c, 0, legIk.rootPos.z + 0.086 * s);
      state.fL0 = legIk.feet.L.solePos.clone();
      state.fR0 = legIk.feet.R.solePos.clone();
    },
    breakdowns: [
      {
        id: 'B1_relax_to_neutral',
        label: '中割1：收步回正躯干并放松双拳垂臂',
        nominalDur: 0.38,
        minDur: 0.32,
        drive({ world, P, legIk, state }, u) {
          const k = ease.io(u);
          legIk.pelvisHeight = mix(legIk.pelvisHeight, state.standY, k);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.lerpVectors(state.fL0, state.goalL, k);
          legIk.feet.R.solePos.lerpVectors(state.fR0, state.goalR, k);
          legIk.feet.L.yaw = legIk.rootYaw;
          legIk.feet.R.yaw = legIk.rootYaw;
          P.lean.set(mix(0.14, 0.03, k), mix(-0.34, 0, k), 0);
          world.actor.torsoLean.copy(P.lean);
        },
        onExit({ legIk, state }) {
          legIk.lockFoot('L', state.goalL);
          legIk.lockFoot('R', state.goalR);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      commit({ world, emitFact }) {
        world.actor.gazeTarget = null;
        emitFact('combat_stance_exited');
      },
    },
  });
}
