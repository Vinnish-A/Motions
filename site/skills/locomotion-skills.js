// Segmented Full-Body Locomotion Skills (Spec §8 — Case A):
//   walk_to (W1..W8), step, stop
// Built for co-articulation: locks ONLY lower-body & root locomotion resources (+ shared torso),
// leaving `arm.L/R`, `hand.L/R`, `head`, `gaze`, and `face.*` free so upper-body actions
// (e.g. raising hand to pre-grasp window handle while walking) execute synchronously and smoothly.
import * as THREE from 'three';
import { planWalkPath } from '../controllers/path-planner.js';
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

function buildFootstepsAlongPolyline(waypoints, startYaw, finalYaw, maxStepLen = 0.30) {
  const segs = [];
  let total = 0;
  for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1];
    const b = waypoints[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len > 1e-5) {
      segs.push({ a, b, len, startS: total });
      total += len;
    }
  }

  if (total < 0.03) {
    const end = waypoints[waypoints.length - 1];
    return { totalDist: total, steps: [], endPos: end.clone(), endYaw: finalYaw ?? startYaw };
  }

  const sampleAt = (s) => {
    const cs = clamp(s, 0, total);
    for (let i = segs.length - 1; i >= 0; i--) {
      const sg = segs[i];
      if (cs >= sg.startS - 1e-6) {
        const u = clamp((cs - sg.startS) / sg.len, 0, 1);
        const pos = new V3(mix(sg.a.x, sg.b.x, u), 0, mix(sg.a.z, sg.b.z, u));
        const yaw = Math.atan2(sg.b.x - sg.a.x, sg.b.z - sg.a.z);
        return { pos, yaw };
      }
    }
    return { pos: waypoints[0].clone(), yaw: startYaw };
  };

  // Adaptive step count: short walks (0.5m) take crisp 25cm steps rather than unnatural lunges.
  const nSteps = Math.max(2, Math.ceil(total / maxStepLen));
  const steps = [];
  let side = 'L';
  for (let i = 1; i <= nSteps; i++) {
    const s = (i / nSteps) * total;
    const samp = sampleAt(s);
    const isLast = i === nSteps;
    const isNearEnd = total - s <= 0.68 || i >= nSteps - 1;
    const stepYaw = (isLast && finalYaw != null) ? (samp.yaw + clamp(shortestAngle(samp.yaw, finalYaw), -0.42, 0.42)) : samp.yaw;
    const lat = (side === 'L' ? 1 : -1) * 0.086;
    const c = Math.cos(stepYaw);
    const sn = Math.sin(stepYaw);
    const footPos = new V3(samp.pos.x + lat * c, 0, samp.pos.z - lat * sn);
    steps.push({
      index: i,
      side,
      stanceSide: side === 'L' ? 'R' : 'L',
      rootTarget: samp.pos,
      footTarget: footPos,
      yawTarget: stepYaw,
      decelerating: isNearEnd,
      isLast,
    });
    side = side === 'L' ? 'R' : 'L';
  }

  const endPos = waypoints[waypoints.length - 1].clone();
  const lastTravelYaw = segs.length ? Math.atan2(
    segs[segs.length - 1].b.x - segs[segs.length - 1].a.x,
    segs[segs.length - 1].b.z - segs[segs.length - 1].a.z,
  ) : startYaw;

  return {
    totalDist: total,
    steps,
    endPos,
    endYaw: finalYaw ?? lastTravelYaw,
  };
}

export function registerLocomotionSkills(registry) {
  registry.register({
    id: 'walk_to',
    category: 'locomotion',
    zh: '全身绕障步行（W1路径 → W2转向 → W3/W6支撑切换 → W4/W5抬摆落脚 → W7减速 → W8双足停稳）',
    capabilities: ['legsAndFeet', 'rootLocomotion'],
    resources: ['root', 'support', 'pelvis', 'leg.L', 'leg.R', 'foot.L', 'foot.R', { id: 'torso', mode: 'shared' }],
    cancelPolicy: 'at_safe_point',
    timeout: 25.0,
    validateArgs(args) {
      const errs = [];
      if (!args.target) errs.push('必须提供 target 坐标或站位名称');
      if (args.speed != null && (typeof args.speed !== 'number' || args.speed <= 0.1 || args.speed > 1.8)) {
        errs.push('speed 必须在 (0.1, 1.8] m/s 范围内');
      }
      return errs;
    },
    preconditions({ world, args, state }) {
      if (world.actor.posture !== 'standing') return { ok: false, reason: 'must_be_standing' };
      if (!world.legIk.enabled) return { ok: false, reason: 'full_body_fixture_required' };

      const stance = world.resolveTargetStance(args.target);
      if (!stance) return { ok: false, reason: 'unknown_walk_target' };

      const finalYaw = typeof args.facing === 'number'
        ? args.facing
        : (typeof args.facing === 'string' && world.resolveTargetPoint(args.facing))
          ? Math.atan2(
            world.resolveTargetPoint(args.facing).x - stance.pos.x,
            world.resolveTargetPoint(args.facing).z - stance.pos.z,
          )
          : stance.yaw;

      const goalObjId = (args.target === 'seat_approach' || args.target === 'chair_push_stance') ? 'chair_01' : null;
      const pathRes = planWalkPath({
        start: world.legIk.rootPos,
        goal: stance.pos,
        bounds: world.roomBounds || { minX: -1.30, maxX: 1.65, minZ: -1.38, maxZ: 1.38 },
        obstacles: world.getNavigationObstacles(),
        actorRadius: 0.17,
        goalObjectId: goalObjId,
      });
      if (!pathRes.ok) {
        return { ok: false, reason: pathRes.reason || 'path_not_found' };
      }

      const dist = Math.hypot(stance.pos.x - world.legIk.rootPos.x, stance.pos.z - world.legIk.rootPos.z);
      const yawDiff = finalYaw != null ? Math.abs(shortestAngle(world.legIk.rootYaw, finalYaw)) : 0;
      if (dist <= 0.045 && yawDiff <= 0.09) {
        return { ok: true, alreadySatisfied: true };
      }

      state.plan = pathRes;
      state.finalGoal = stance.pos.clone();
      state.finalYaw = finalYaw;
      return { ok: true };
    },
    onEntry({ world, legIk, bodyProfile, args, state, emitFact }) {
      const speedScale = clamp((args.speed ?? 0.78) / 0.78, 0.45, 1.55);
      state.speedScale = speedScale;
      state.standY = bodyProfile.dimensions.standingHipY;
      world.debug.setPath(state.plan.waypoints);

      const maxStep = clamp(0.25 * speedScale, 0.16, 0.28);
      state.gait = buildFootstepsAlongPolyline(
        state.plan.waypoints,
        legIk.rootYaw,
        state.finalYaw,
        maxStep,
      );
      state.emittedApproach = false;

      emitFact('W1_path_planned', {
        waypointsCount: state.plan.waypoints.length,
        totalLengthM: state.plan.totalLengthM,
        plannedSteps: state.gait.steps.length,
      });
    },
    breakdowns(ctx) {
      const { state } = ctx;
      const phases = [];
      const sScale = state.speedScale;

      if (state.gait.steps.length > 0) {
        const firstYaw = state.gait.steps[0].yawTarget;
        const initDelta = shortestAngle(ctx.legIk.rootYaw, firstYaw);
        if (Math.abs(initDelta) > 0.36) {
          phases.push({
            id: 'W2_align_heading',
            label: 'W2：起步迈转对齐路径朝向',
            safeInterrupt: true,
            nominalDur: 0.30 / sScale,
            minDur: 0.26 / sScale,
            onEnter({ legIk }) {
              state.w2StartYaw = legIk.rootYaw;
            },
            drive({ legIk }, u) {
              const k = ease.io(u);
              const y = state.w2StartYaw + shortestAngle(state.w2StartYaw, firstYaw) * k;
              legIk.rootYaw = y;
              const c = Math.cos(y);
              const s = Math.sin(y);
              legIk.unlockFoot('L');
              legIk.lockFoot('R');
              legIk.feet.L.solePos.set(legIk.rootPos.x + 0.086 * c, Math.sin(Math.PI * k) * 0.026, legIk.rootPos.z - 0.086 * s);
              legIk.feet.L.yaw = y;
              legIk.feet.R.yaw = mix(state.w2StartYaw, y, k * 0.7);
            },
            onExit({ legIk }) {
              const y = legIk.rootYaw;
              const c = Math.cos(y);
              const s = Math.sin(y);
              legIk.lockFoot('L', new V3(legIk.rootPos.x + 0.086 * c, 0, legIk.rootPos.z - 0.086 * s));
              legIk.lockFoot('R', new V3(legIk.rootPos.x - 0.086 * c, 0, legIk.rootPos.z + 0.086 * s));
            },
          });
        }
      }

      state.gait.steps.forEach((st, idx) => {
        const decelTag = st.decelerating ? 'W7_decelerate' : `W3_shift_weight_${idx + 1}`;
        phases.push({
          id: decelTag,
          label: st.decelerating ? `W7：接近目标减速支撑切换 (步 ${idx + 1})` : `W3/W6：重心转移至支撑脚 (${st.stanceSide})`,
          safeInterrupt: true,
          nominalDur: 0.085 / sScale,
          minDur: 0.065 / sScale,
          onEnter({ legIk, emitFact }) {
            legIk.lockFoot(st.stanceSide);
            legIk.lockFoot(st.side);
            state.curRoot0 = legIk.rootPos.clone();
            state.curYaw0 = legIk.rootYaw;
            state.swingStart = legIk.feet[st.side].solePos.clone();
            state.swingYaw0 = legIk.feet[st.side].yaw;
            if (st.decelerating && !state.emittedApproach) {
              state.emittedApproach = true;
              emitFact('approach_zone', { stepIndex: idx + 1 });
            }
          },
          drive({ legIk }, u) {
            const latSgn = st.stanceSide === 'L' ? 1 : -1;
            legIk.pelvisLocalOffset.x = 0.020 * latSgn * ease.sine(u);
          },
        });

        const swingDur = (st.decelerating ? 0.35 : 0.30) / sScale;
        phases.push({
          id: `W4_W5_swing_step_${idx + 1}`,
          label: `W4/W5：摆动脚 (${st.side}) 抬升前摆与足跟过渡着地`,
          safeInterrupt: false,
          nominalDur: swingDur,
          minDur: swingDur * 0.94,
          maxDur: swingDur + 0.35,
          onEnter({ legIk }) {
            legIk.lockFoot(st.stanceSide);
            legIk.unlockFoot(st.side);
          },
          drive({ world, P, legIk, intensity = 1 }, u) {
            const k = ease.io(u);
            const vig = clamp(intensity, 0.45, 1.50);
            legIk.rootPos.x = mix(state.curRoot0.x, st.rootTarget.x, k);
            legIk.rootPos.z = mix(state.curRoot0.z, st.rootTarget.z, k);
            legIk.rootYaw = state.curYaw0 + shortestAngle(state.curYaw0, st.yawTarget) * k;

            const latSgn = st.stanceSide === 'L' ? 1 : -1;
            legIk.pelvisLocalOffset.x = 0.022 * vig * latSgn * Math.sin(Math.PI * u);
            legIk.pelvisHeight = state.standY - 0.014 * Math.sin(Math.PI * u);

            const sw = legIk.feet[st.side];
            sw.solePos.x = mix(state.swingStart.x, st.footTarget.x, k);
            sw.solePos.z = mix(state.swingStart.z, st.footTarget.z, k);
            const liftArc = u < 0.88 ? Math.sin(Math.PI * (u / 0.88)) * 0.056 * vig : 0;
            sw.solePos.y = Math.max(0, liftArc);
            sw.yaw = state.swingYaw0 + shortestAngle(state.swingYaw0, st.yawTarget) * k;
            // Toe dorsiflexion at push-off, ankle dorsiflexion before heel-strike, flat on touchdown
            sw.pitch = u < 0.45 ? 0.08 * Math.sin(Math.PI * (u / 0.45)) : 0.14 * (1 - k);
            sw.toePitch = u < 0.35 ? -0.24 * Math.sin(Math.PI * (u / 0.35)) : 0;

            const swingSgn = st.side === 'L' ? 1 : -1;
            P.lean.x = 0.05;
            P.lean.y += -0.055 * swingSgn * Math.sin(Math.PI * u);
            P.lean.z += 0.018 * latSgn * Math.sin(Math.PI * u);

            // Organic contralateral arm swing ONLY for arms NOT claimed by concurrent upper-body skills!
            const activeLocks = world.resources.locks;
            for (const [armSide, armSgn] of [['L', 1], ['R', -1]]) {
              if (activeLocks.has(`arm.${armSide}`) || activeLocks.has(`hand.${armSide}`) || world.actor.handOverrides[armSide]) {
                continue;
              }
              const phaseDir = armSide === st.side ? -1 : 1;
              const swingFwd = 0.082 * intensity * phaseDir * Math.sin(Math.PI * u);
              legIk.localToWorld(0.195 * armSgn, legIk.pelvisHeight - 0.025 + Math.abs(swingFwd) * 0.18, 0.045 + swingFwd, P[armSide].pos);
              legIk.localDirToWorld(0.06 * armSgn, -0.94, 0.30 + swingFwd * 1.4, P[armSide].d1);
              P[armSide].hl = 0.085;
            }
          },
          guard({ legIk }, elapsed) {
            if (elapsed < swingDur * 0.94) return false;
            return legIk.observed[st.side].soleWorld.y <= 0.012;
          },
          onExit({ legIk }) {
            const sw = legIk.feet[st.side];
            sw.solePos.copy(st.footTarget);
            sw.solePos.y = 0;
            sw.pitch = 0;
            sw.toePitch = 0;
            legIk.lockFoot(st.side, st.footTarget);
          },
        });
      });

      phases.push({
        id: 'W8_double_support_stop',
        label: 'W8：双足收拢稳定站立，速度归零',
        safeInterrupt: true,
        nominalDur: 0.32 / sScale,
        minDur: 0.28 / sScale,
        onEnter({ legIk }) {
          state.w8Root0 = legIk.rootPos.clone();
          state.w8Yaw0 = legIk.rootYaw;
          const endYaw = state.gait.endYaw;
          const c = Math.cos(endYaw);
          const s = Math.sin(endYaw);
          state.goalFootL = new V3(state.finalGoal.x + 0.086 * c, 0, state.finalGoal.z - 0.086 * s);
          state.goalFootR = new V3(state.finalGoal.x - 0.086 * c, 0, state.finalGoal.z + 0.086 * s);
          const errL = legIk.feet.L.solePos.distanceTo(state.goalFootL);
          const errR = legIk.feet.R.solePos.distanceTo(state.goalFootR);
          state.closeSide = errL >= errR ? 'L' : 'R';
          state.holdSide = state.closeSide === 'L' ? 'R' : 'L';
          state.closeStart = legIk.feet[state.closeSide].solePos.clone();
          legIk.lockFoot(state.holdSide);
          if (Math.max(errL, errR) > 0.018) legIk.unlockFoot(state.closeSide);
        },
        drive({ world, P, legIk }, u) {
          const k = ease.io(u);
          legIk.rootPos.x = mix(state.w8Root0.x, state.finalGoal.x, k);
          legIk.rootPos.z = mix(state.w8Root0.z, state.finalGoal.z, k);
          legIk.rootYaw = state.w8Yaw0 + shortestAngle(state.w8Yaw0, state.gait.endYaw) * k;
          legIk.pelvisHeight = mix(legIk.pelvisHeight, state.standY, k);
          legIk.pelvisLocalOffset.set(0, 0, 0);

          const goalF = state.closeSide === 'L' ? state.goalFootL : state.goalFootR;
          if (!legIk.feet[state.closeSide].locked) {
            const f = legIk.feet[state.closeSide];
            f.solePos.x = mix(state.closeStart.x, goalF.x, k);
            f.solePos.z = mix(state.closeStart.z, goalF.z, k);
            f.solePos.y = Math.sin(Math.PI * k) * 0.03;
            f.yaw = legIk.rootYaw;
          }
          P.lean.x = 0.03;
          world.actor.torsoLean.set(0.03, 0, 0);
        },
        onExit({ legIk }) {
          const goalF = state.closeSide === 'L' ? state.goalFootL : state.goalFootR;
          legIk.feet[state.closeSide].solePos.copy(goalF);
          legIk.feet[state.closeSide].solePos.y = 0;
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      });

      return phases;
    },
    terminal: {
      stabilityTicks: 4,
      holdDrive({ legIk, state }) {
        legIk.rootPos.x = state.finalGoal.x;
        legIk.rootPos.z = state.finalGoal.z;
        legIk.rootYaw = state.gait.endYaw;
        legIk.pelvisHeight = state.standY;
      },
      predicate({ legIk, state }) {
        const distErr = Math.hypot(legIk.sRootPos.x.x - state.finalGoal.x, legIk.sRootPos.x.z - state.finalGoal.z);
        const yawErr = Math.abs(shortestAngle(legIk._smoothedYaw, state.gait.endYaw));
        const speedOk = legIk.observed.rootSpeedMps <= 0.055;
        return distErr <= 0.08 && yawErr <= (8 * Math.PI) / 180 && speedOk;
      },
      commit({ world, legIk, state, addEffect, emitFact }) {
        world.actor.posture = 'standing';
        world.actor.rootPos.copy(legIk.rootPos);
        world.actor.rootYaw = legIk.rootYaw;
        world.actor.supports = new Set(['foot.L', 'foot.R']);
        addEffect('walk_completed');
        emitFact('walk_arrived', {
          finalPos: legIk.sRootPos.x.toArray().map((v) => Number(v.toFixed(3))),
          distErrorM: Number(Math.hypot(legIk.sRootPos.x.x - state.finalGoal.x, legIk.sRootPos.x.z - state.finalGoal.z).toFixed(4)),
          yawErrorDeg: Number(((Math.abs(shortestAngle(legIk._smoothedYaw, state.gait.endYaw)) * 180) / Math.PI).toFixed(2)),
        });
      },
    },
    cleanup({ legIk }) {
      legIk.pelvisLocalOffset.set(0, 0, 0);
      legIk.feet.L.solePos.y = 0;
      legIk.feet.R.solePos.y = 0;
      legIk.feet.L.pitch = 0;
      legIk.feet.R.pitch = 0;
      legIk.lockFoot('L');
      legIk.lockFoot('R');
    },
  });

  registry.register({
    id: 'step',
    category: 'locomotion',
    zh: '单步位移微调',
    capabilities: ['legsAndFeet', 'rootLocomotion'],
    resources: ['root', 'support', 'pelvis', 'leg.L', 'leg.R', 'foot.L', 'foot.R'],
    cancelPolicy: 'at_safe_point',
    timeout: 3.0,
    preconditions({ world }) {
      return world.actor.posture === 'standing' ? { ok: true } : { ok: false, reason: 'must_be_standing' };
    },
    onEntry({ legIk, args, state }) {
      state.goal = legIk.localToWorld(args.dx ?? 0, 0, args.dz ?? 0.20);
      state.start = legIk.rootPos.clone();
    },
    breakdowns: [
      {
        id: 'B1_step_lead',
        label: '中割1：迈出引导脚',
        safeInterrupt: false,
        nominalDur: 0.28,
        minDur: 0.25,
        onEnter({ legIk, state }) {
          legIk.lockFoot('R');
          legIk.unlockFoot('L');
          state.f0 = legIk.feet.L.solePos.clone();
          const c = Math.cos(legIk.rootYaw);
          const s = Math.sin(legIk.rootYaw);
          state.f1 = new V3(state.goal.x + 0.086 * c, 0, state.goal.z - 0.086 * s);
        },
        drive({ legIk, state }, u) {
          const k = ease.io(u);
          legIk.rootPos.lerpVectors(state.start, state.goal, k * 0.5);
          legIk.feet.L.solePos.lerpVectors(state.f0, state.f1, k);
          legIk.feet.L.solePos.y = Math.sin(Math.PI * k) * 0.04;
        },
        onExit({ legIk, state }) {
          legIk.lockFoot('L', state.f1);
        },
      },
      {
        id: 'B2_step_follow',
        label: '中割2：收拢跟随脚站稳',
        safeInterrupt: false,
        nominalDur: 0.28,
        minDur: 0.25,
        onEnter({ legIk, state }) {
          legIk.unlockFoot('R');
          state.r0 = legIk.feet.R.solePos.clone();
          const c = Math.cos(legIk.rootYaw);
          const s = Math.sin(legIk.rootYaw);
          state.r1 = new V3(state.goal.x - 0.086 * c, 0, state.goal.z + 0.086 * s);
        },
        drive({ legIk, state }, u) {
          const k = ease.io(u);
          legIk.rootPos.lerpVectors(state.start.clone().lerp(state.goal, 0.5), state.goal, k);
          legIk.feet.R.solePos.lerpVectors(state.r0, state.r1, k);
          legIk.feet.R.solePos.y = Math.sin(Math.PI * k) * 0.04;
        },
        onExit({ legIk, state }) {
          legIk.lockFoot('R', state.r1);
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      commit({ world, legIk, emitFact }) {
        world.actor.rootPos.copy(legIk.rootPos);
        emitFact('step_completed');
      },
    },
  });

  registry.register({
    id: 'stop',
    category: 'locomotion',
    zh: '平稳停止移动并锁定双足支撑',
    capabilities: ['legsAndFeet'],
    resources: ['root', 'support'],
    cancelPolicy: 'immediate_safe',
    timeout: 1.5,
    breakdowns: [
      {
        id: 'B1_settle',
        label: '中割1：双足锁定与速度衰减',
        nominalDur: 0.18,
        minDur: 0.15,
        drive({ legIk }) {
          legIk.feet.L.solePos.y = 0;
          legIk.feet.R.solePos.y = 0;
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ legIk }) => legIk.observed.rootSpeedMps <= 0.055,
      commit({ emitFact }) {
        emitFact('locomotion_stopped');
      },
    },
  });
}
