// Prerequisite Base Transition Skills & Macro Plan Builders (`site/skills/base-transition-skills.js`):
//   1. `watch_monitor_learn`: "先看一会旁边的屏幕假装学一会" before complex dances / martial arts / tricks.
//   2. `buildSeatedActionPlan`: clean pen-down / two-hand / single-hand seated performance & resume-writing wrapper.
//   3. `buildFullBodyStagePlan`: complete chair-clearance -> stand-up -> obstacle-free walk to stage -> perform ->
//      walk back -> sit down -> pick up pen -> resume writing wrapper.
import * as THREE from 'three';
import { ease } from '../stage/rig.js';
import {
  bell,
  bodyLocalToWorld,
  clamp,
  clearPerformanceMood,
  quintic,
  setSafeHandTarget,
} from './gesture-rhythm-lib.js';

const V3 = THREE.Vector3;

export function registerBaseTransitionSkills(registry) {
  registry.register({
    id: 'watch_monitor_learn',
    category: 'studio',
    zh: '看副屏假装学习复杂动作（视线扫向副屏亮起示范 → 数拍微点头 → 小幅抬手比划试学 → 点头准备开演）',
    capabilities: ['gazeAndEyes', 'headAndNeck', 'armsAndWrists', 'handsAndFingers'],
    resources: ['gaze', 'head', 'torso', 'arm.L', 'hand.L'],
    cancelPolicy: 'immediate_safe',
    timeout: 6.0,
    preconditions({ world }) {
      if (world.actor.posture !== 'seated') {
        return { ok: false, reason: 'watch_monitor_requires_seated' };
      }
      return { ok: true };
    },
    onEntry({ world, P, args, state }) {
      state.label = args?.topic || args?.label || '动作分解示范';
      state.breakdownSteps = Array.isArray(args?.breakdownSteps) && args.breakdownSteps.length > 0
        ? args.breakdownSteps
        : ['① 预备蓄势中割', '② 多通道并发核心中割', '③ 缓冲定格收势中割'];
      state.monPt = world.resolveTargetPoint('monitor') || new V3(0.50, 1.10, 0.18);
      state.startGaze = P.gaze.clone();
      state.startL = P.L.pos.clone();
      state.startLean = P.lean.clone();
      world.setMonitorTutorial?.(true, state.label, state.breakdownSteps);
    },
    breakdowns({ args }) {
      const style = args?.rehearseStyle || 'rhythm'; // 'rhythm' | 'martial' | 'finger'
      return [
        {
          id: 'L1_eyes_sweep_monitor',
          label: '中割1：视线先行扫向右侧副屏，身体微倾查看教程画面',
          nominalDur: 0.46,
          minDur: 0.38,
          drive({ P, state, intensity = 1 }, u) {
            const k = quintic(u);
            P.gaze.lerpVectors(state.startGaze, state.monPt, clamp(u * 1.35, 0, 1));
            P.headFollow = 0.62 + 0.18 * k;
            P.lean.y = state.startLean.y - 0.085 * k * intensity;
            P.lean.x = state.startLean.x + 0.035 * k;
          },
        },
        {
          id: 'L2_observe_and_count_beat',
          label: '中割2：眼睛跟随副屏示范轨迹扫视，歪头默数节拍微点头',
          nominalDur: 0.78,
          minDur: 0.65,
          onEnter({ emitCue, state }) {
            emitCue('monitor_learn_observe', { topic: state.label });
          },
          drive({ rig, P, state, intensity = 1 }, u) {
            const scanX = Math.sin(u * Math.PI * 2.0) * 0.025;
            const scanY = Math.cos(u * Math.PI * 2.0) * 0.018;
            P.gaze.set(state.monPt.x + scanX, state.monPt.y + scanY, state.monPt.z);
            P.headFollow = 0.78;
            // Curious tilt + two rhythm-counting micro-nods ("一、二…")
            P.head.z += 0.065 * bell(u) * intensity;
            P.head.x += 0.045 * Math.max(0, Math.sin(u * Math.PI * 3.0)) * intensity;
            P.lean.y = state.startLean.y - 0.09 * intensity;
            P.lean.x = state.startLean.x + 0.04;
            rig.setMorph('Fcl_BRW_Surprised', 0.22 * bell(u));
          },
        },
        {
          id: 'L3_tentative_mini_rehearsal',
          label: '中割3：盯着副屏左手轻轻抬起做25%幅度假装试学比划',
          nominalDur: 0.84,
          minDur: 0.70,
          onEnter({ emitCue, state }) {
            emitCue('monitor_learn_rehearse', { topic: state.label, style });
          },
          drive({ world, rig, P, state, intensity = 1 }, u) {
            const w = bell(u, 0.85);
            P.gaze.set(state.monPt.x, state.monPt.y - 0.01 * Math.sin(u * Math.PI * 2), state.monPt.z);
            P.headFollow = 0.76;
            P.lean.y = state.startLean.y - 0.075 * intensity;

            // Subtle 25%-scale tentative hand rehearsal above desk (strictly clear of desk!)
            const sw = Math.sin(u * Math.PI * 3.0);
            const rehearsePt = bodyLocalToWorld(
              world,
              rig,
              0.16 + 0.038 * sw,
              0.22 + 0.032 * Math.abs(sw),
              0.27 + (style === 'martial' ? 0.03 * Math.max(0, sw) : 0),
            );
            const targetL = state.startL.clone().lerp(rehearsePt, w);
            const preset = style === 'finger'
              ? (u < 0.5 ? 'sword_finger' : 'open_palm')
              : style === 'martial'
                ? 'martial_palm'
                : 'open_palm';
            setSafeHandTarget(world, rig, P, 'L', targetL, {
              d1: [0.15 * sw, 0.78, 0.58],
              d2: [-0.35, -0.25, 0.88],
              preset,
              deskClearance: 0.048,
              hl: 0.05,
            });
            P.head.x += 0.035 * Math.sin(u * Math.PI * 2.0);
          },
        },
        {
          id: 'L4_got_it_return',
          label: '中割4：轻轻点头表示学会，关闭示范画面回正准备开演',
          nominalDur: 0.42,
          minDur: 0.34,
          onEnter({ world }) {
            world.setMonitorTutorial?.(false, '');
          },
          drive({ world, rig, P, perf, state }, u) {
            const k = quintic(u);
            const cam = perf?.env?.camPos?.() || new V3(0, 1.38, 1.55);
            P.gaze.lerpVectors(state.monPt, cam, k);
            P.headFollow = 0.70;
            P.head.x += 0.065 * bell(u); // Confident single "学会了" nod
            P.lean.lerp(state.startLean, k);
            setSafeHandTarget(world, rig, P, 'L', P.L.pos.clone().lerp(state.startL, k), {
              preset: 'relaxed',
              deskClearance: 0.032,
              hl: 0.06,
            });
            rig.setMorph('Fcl_BRW_Surprised', 0);
            P.expr.happy = 0.16 * bell(u);
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      predicate: () => true,
      commit({ world, rig, P, state, addEffect, emitFact }) {
        world.setMonitorTutorial?.(false, '');
        clearPerformanceMood(rig, P);
        addEffect('watched_monitor_tutorial');
        emitFact('monitor_tutorial_learned', {
          topic: state.label,
          breakdownSteps: state.breakdownSteps,
        });
      },
    },
    cleanup({ world, rig, P }) {
      world.setMonitorTutorial?.(false, '');
      clearPerformanceMood(rig, P);
    },
  });
}

// -----------------------------------------------------------------------------
// END-TO-END PLAN BUILDERS FOR SEATED (L1) & LEAVING-CHAIR (L2 / L3) ACTIONS
// -----------------------------------------------------------------------------

export function buildSeatedActionPlan({
  id,
  title,
  skillId,
  skillArgs = {},
  fixture = 'study_room',
  learnFirst = false,
  learnTopic = '',
  learnStyle = 'rhythm',
  putPenDown = true,
  overlap = 0.18,
}) {
  const steps = [{ do: 'pause_activity' }];
  if (learnFirst) {
    steps.push({
      do: 'watch_monitor_learn',
      topic: learnTopic || title || id,
      rehearseStyle: learnStyle,
      breakdownSteps: skillArgs?.breakdownSteps || undefined,
    });
  }
  if (putPenDown) {
    steps.push({ do: 'put_pen_if_held' });
  }
  steps.push({ do: skillId, ...skillArgs });
  if (putPenDown) {
    steps.push({ do: 'take_pen_if_required' });
  }
  steps.push({ do: 'resume_activity' });

  return {
    id,
    title,
    version: 2,
    fixture,
    flow: false,
    steps,
    postconditions: [
      { op: 'actor_posture_is', posture: 'seated' },
      { op: 'not', arg: { op: 'activity_paused' } },
    ],
  };
}

export function buildFullBodyStagePlan({
  id,
  title,
  skillId,
  skillArgs = {},
  stageTarget = 'stage_center',
  stageFacing = 'camera',
  learnFirst = false,
  learnTopic = '',
  learnStyle = 'rhythm',
  walkSpeed = 0.86,
}) {
  const children = [{ type: 'skill', id: 'pause_activity' }];
  if (learnFirst) {
    children.push({
      type: 'skill',
      id: 'watch_monitor_learn',
      args: {
        topic: learnTopic || title || id,
        rehearseStyle: learnStyle,
        breakdownSteps: skillArgs?.breakdownSteps || undefined,
      },
    });
  }
  children.push(
    { type: 'skill', id: 'put_pen_if_held' },
    { type: 'skill', id: 'clear_seat_space', args: { chair: 'chair_01' } },
    { type: 'skill', id: 'stand_up' },
    { type: 'skill', id: 'turn_to', args: { target: stageTarget } },
    {
      type: 'synchronize',
      join: 'all',
      children: [
        { trackId: 'walk_out', type: 'skill', id: 'walk_to', args: { target: stageTarget, speed: walkSpeed } },
        { trackId: 'look_cam', type: 'skill', id: 'look_at', startWhen: { delay: 0.25 }, args: { target: 'camera' } },
      ],
    },
  );
  if (stageFacing) {
    children.push({ type: 'skill', id: 'turn_to', args: { target: stageFacing } });
  }
  children.push(
    { type: 'skill', id: skillId, args: skillArgs },
    { type: 'skill', id: 'turn_to', args: { target: 'seat_approach' } },
    {
      type: 'synchronize',
      join: 'all',
      children: [
        { trackId: 'walk_in', type: 'skill', id: 'walk_to', args: { target: 'seat_approach', speed: walkSpeed } },
        { trackId: 'rel_gaze', type: 'skill', id: 'release_gaze', startWhen: { delay: 0.18 } },
      ],
    },
    { type: 'skill', id: 'sit_down', args: { chair: 'chair_01' } },
    { type: 'skill', id: 'take_pen_if_required' },
    { type: 'skill', id: 'resume_activity' },
  );

  return {
    id,
    title,
    version: 2,
    fixture: 'study_room',
    root: {
      type: 'sequence',
      children,
    },
    postconditions: [
      { op: 'actor_posture_is', posture: 'seated' },
      { op: 'not', arg: { op: 'activity_paused' } },
    ],
  };
}
