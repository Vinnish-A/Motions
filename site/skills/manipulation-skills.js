// Segmented Manipulation, Observation, Study & Expressive Skills (Spec §4.2, §4.3, §9.2, §9.3, §11):
//   inspect_task, report_already_satisfied, inspect_reach, verify_window,
//   pause_activity, resume_activity, put_pen, put_pen_if_held, take_pen, take_pen_if_required, write, sip,
//   look_at, track, hold_gaze, release_gaze, face_set, nod, wave, point,
//   brace_desk, release_brace, prepare_reach, reach, grasp, release, push, pull,
//   drag_slider, rotate_joint, close_hinged_panel
import * as THREE from 'three';
import { measureHandEffectorWorld } from '../controllers/contact.js';
import { handFlat, handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

function mix(a, b, k) {
  return a + (b - a) * k;
}

function chooseBestHandForTarget(world, obj, requested = 'auto') {
  const affKey = Object.keys(obj.affordances || {})[0];
  const aff = obj.affordances?.handle || obj.affordances?.knob || obj.affordances?.[affKey] || { allowedHands: ['L', 'R'] };
  const allowed = aff.allowedHands || ['L', 'R'];
  if (requested === 'L' || requested === 'R') {
    if (!allowed.includes(requested)) return { ok: false, reason: 'hand_not_allowed_by_object' };
    if (!world.isHandFree(requested)) return { ok: false, reason: `hand_${requested}_occupied` };
    return { ok: true, hand: requested };
  }
  const targetPos = obj.getAffordanceWorld(aff.id).pos;
  const candidates = allowed.filter((h) => world.isHandFree(h));
  if (candidates.length === 0) return { ok: false, reason: 'no_free_hand' };
  const stance = typeof obj.computeOptimalStance === 'function' ? obj.computeOptimalStance() : null;
  let best = candidates[0];
  let bestDist = Infinity;
  for (const h of candidates) {
    let sh;
    if (stance && world.legIk.enabled) {
      const sgn = h === 'L' ? 1 : -1;
      const c = Math.cos(stance.yaw);
      const s = Math.sin(stance.yaw);
      sh = new V3(stance.pos.x + 0.1086 * sgn * c, 1.256, stance.pos.z - 0.1086 * sgn * s);
    } else {
      sh = world.rig.nb((h === 'L' ? 'left' : 'right') + 'UpperArm').getWorldPosition(new V3());
    }
    const d = sh.distanceTo(targetPos);
    if (d < bestDist) {
      bestDist = d;
      best = h;
    }
  }
  return { ok: true, hand: best };
}

function orientHandForGrasp(h, side, world, targetPos, graspKind = 'cylindrical', approachNormal = null) {
  const sgn = side === 'L' ? 1 : -1;
  const sh = world.rig.nb((side === 'L' ? 'left' : 'right') + 'UpperArm').getWorldPosition(new V3());
  if (world?.joints && sh.distanceTo(targetPos) < 0.235) {
    world.joints.armOverrides[side] = { ...(world.joints.armOverrides[side] || {}), allowNearFaceFlex: true };
  }
  const reachDir = targetPos.clone().sub(sh).normalize();

  if (graspKind === 'pinch') {
    h.eff = 'volumeGrip';
    h.a1 = 'f';
    h.d1.set(reachDir.x * 0.7 - 0.25 * sgn, -0.58, reachDir.z * 0.7 + 0.35).normalize();
    h.a2 = 'p';
    h.d2.set(-0.15 * sgn, -0.75, -0.62).normalize();
  } else if (graspKind === 'palm_contact') {
    h.eff = 'palm';
    h.a1 = 'f';
    h.d1.copy(reachDir).add(new V3(0, 0.2, 0)).normalize();
    h.a2 = 'p';
    h.d2.copy(approachNormal ? approachNormal.clone().negate() : reachDir).normalize();
  } else {
    // Cylindrical handle grasp (window lever / chair backrest)
    h.eff = 'palm';
    h.a1 = 'f';
    h.d1.copy(reachDir).add(new V3(0, 0.15, 0)).normalize();
    h.a2 = 'p';
    const palmDir = approachNormal ? approachNormal.clone().negate() : reachDir;
    h.d2.copy(palmDir).lerp(new V3(0, -0.42, 0), 0.32).normalize();
  }

  if (world.legIk.enabled) {
    world.legIk.localDirToWorld(0.62 * sgn, -0.48, -0.55, h.pole);
  } else {
    h.pole.set(0.66 * sgn, -0.45, -0.45);
  }
}

export function registerManipulationSkills(registry) {
  // ---------- Inspection & Verification Nodes (C01, C09, C14) ----------
  registry.register({
    id: 'inspect_task',
    category: 'inspection',
    zh: 'C01：检查目标物体、初始姿态、书写上下文与关闭角',
    resources: [],
    cancelPolicy: 'immediate_safe',
    timeout: 1.0,
    preconditions({ world, args }) {
      const targetId = args.target || 'window_01';
      const obj = world.getObject(targetId);
      if (!obj) return { ok: false, reason: `target_not_found:${targetId}` };
      return { ok: true };
    },
    onEntry({ world, args, state }) {
      const obj = world.getObject(args.target || 'window_01');
      state.obj = obj;
      world.actor.savedWriter = {
        activity: world.actor.activity,
        penWasHeld: world.isHolding('R', 'pen_01') || world.perf.penInHand,
        line: world.perf.writer.line,
        col: world.perf.writer.col,
      };
    },
    breakdowns: [],
    terminal: {
      stabilityTicks: 1,
      commit({ world, state, emitFact }) {
        emitFact('task_inspected', {
          target: state.obj.id,
          posture: world.actor.posture,
          initialAngleRad: state.obj.joint ? Number(state.obj.joint.q.toFixed(4)) : null,
          closedAngleRad: state.obj.joint ? state.obj.joint.qClosed : null,
          savedActivity: world.actor.savedWriter,
        });
      },
    },
  });

  registry.register({
    id: 'report_already_satisfied',
    category: 'inspection',
    zh: '报告目标初始已成立（保留既有状态与书写活动）',
    resources: [],
    preconditions: () => ({ ok: true }),
    breakdowns: [],
    terminal: {
      stabilityTicks: 1,
      commit({ emitFact, world }) {
        emitFact('goal_already_satisfied', world.observeSummary());
      },
    },
  });

  registry.register({
    id: 'inspect_reach',
    category: 'inspection',
    zh: 'C09：检查可用空闲手、把手机械状态与当前肩臂可达域',
    resources: [],
    preconditions({ world, args, bodyProfile, state }) {
      const obj = world.getObject(args.object || 'window_01');
      if (!obj) return { ok: false, reason: 'object_not_found' };
      if (obj.joint?.locked) return { ok: false, reason: 'joint_locked' };
      const pick = chooseBestHandForTarget(world, obj, args.hand || 'auto');
      if (!pick.ok) return pick;
      const affId = args.affordance || Object.keys(obj.affordances)[0];
      const anchorPos = obj.getAffordanceWorld(affId).pos;
      const sh = world.rig.nb((pick.hand === 'L' ? 'left' : 'right') + 'UpperArm').getWorldPosition(new V3());
      const dist = sh.distanceTo(anchorPos);
      const maxReach = bodyProfile.dimensions.maxFunctionalArmReachM + 0.185;
      if (dist > maxReach) {
        return { ok: false, reason: 'unreachable' };
      }
      state.selectedHand = pick.hand;
      state.distM = dist;
      world.actor.selectedManipulationHand = pick.hand;
      return { ok: true };
    },
    breakdowns: [],
    terminal: {
      stabilityTicks: 1,
      commit({ state, emitFact }) {
        emitFact('reach_inspected', {
          selectedHand: state.selectedHand,
          shoulderDistanceM: Number(state.distM.toFixed(4)),
        });
      },
    },
  });

  registry.register({
    id: 'verify_window',
    category: 'inspection',
    zh: 'C14：实测核验窗扇铰链角在容差内连续稳定关闭',
    resources: [],
    timeout: 2.0,
    preconditions({ world, args }) {
      const obj = world.getObject(args.object || 'window_01');
      return obj ? { ok: true } : { ok: false, reason: 'window_not_found' };
    },
    breakdowns: [],
    terminal: {
      stabilityTicks: 6,
      failReason: 'window_not_closed',
      timeout: 0.6,
      predicate({ world, args }) {
        const win = world.getObject(args.object || 'window_01');
        return Boolean(win && win.isClosed((2 * Math.PI) / 180));
      },
      commit({ world, args, addEffect, emitFact }) {
        const win = world.getObject(args.object || 'window_01');
        addEffect('window_closed');
        emitFact('window_closed', {
          windowAngleRad: Number(win.joint.q.toFixed(4)),
          handleWorld: win.getAffordanceWorld('handle').pos.toArray().map((v) => Number(v.toFixed(3))),
        });
      },
    },
  });

  // ---------- Study & Daily Activity Skills (C02, C03, C18, C19, write, sip) ----------
  registry.register({
    id: 'pause_activity',
    category: 'study',
    zh: 'C02：结束当前笔画并暂停书写（保留页码与持笔）',
    resources: ['activity'],
    cancelPolicy: 'immediate_safe',
    timeout: 1.5,
    onEntry({ world }) {
      world.actor.activityPaused = true;
      world.perf.writeActive = false;
      world.perf.writePause = true;
    },
    breakdowns: [
      {
        id: 'B1_lift_pen_tip',
        label: '中割1：笔尖轻抬离纸停止笔迹',
        nominalDur: 0.22,
        minDur: 0.18,
        drive({ world, P }) {
          world.perf.writeActive = false;
          world.perf.writePause = true;
          if (P.penHeld > 0.5) {
            const hov = world.perf.writer.toWorld({ ...world.perf.writer.cur, h: 0.016 });
            handPen(P.R, hov);
          }
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate: ({ world }) => world.actor.activityPaused && !world.perf.writer.down,
      commit({ addEffect, emitFact, world }) {
        addEffect('activity_paused');
        emitFact('activity_paused', { penStillHeld: Boolean(world.perf.penInHand) });
      },
    },
  });

  registry.register({
    id: 'resume_activity',
    category: 'study',
    zh: 'C19：恢复原有书写上下文（不重置页码与既有笔迹）',
    resources: ['activity', 'arm.R', 'hand.R'],
    cancelPolicy: 'immediate_safe',
    timeout: 2.0,
    preconditions({ world }) {
      if (world.actor.posture !== 'seated') return { ok: false, reason: 'must_be_seated_to_write' };
      if (!world.isHolding('R', 'pen_01') && !world.perf.penInHand) {
        return { ok: false, reason: 'pen_required_to_resume_writing' };
      }
      return { ok: true };
    },
    breakdowns: [
      {
        id: 'B1_lower_to_line',
        label: '中割1：笔尖回到断点行位恢复书写',
        nominalDur: 0.36,
        minDur: 0.30,
        drive({ world, P }, u) {
          world.actor.activity = 'writing';
          world.actor.activityPaused = u < 0.5;
          world.perf.writePause = u < 0.5;
          world.perf.writeActive = u >= 0.5;
          const tip = world.perf.writer.toWorld(world.perf.writer.cur);
          handPen(P.R, tip);
          P.gaze.copy(tip);
        },
      },
    ],
    terminal: {
      stabilityTicks: 3,
      predicate: ({ world }) => !world.actor.activityPaused && world.actor.posture === 'seated',
      commit({ world, addEffect, emitFact }) {
        world.actor.activity = 'writing';
        world.actor.activityPaused = false;
        world.actor.gazeTarget = null;
        addEffect('activity_resumed');
        emitFact('activity_resumed', {
          line: world.perf.writer.line,
          col: Number(world.perf.writer.col.toFixed(4)),
        });
      },
    },
  });

  function makePutPenSkill(id, skipIfFree) {
    return {
      id,
      category: 'study',
      zh: 'C03：右手放笔至桌面支撑位（提笔→弧线移送→触面松指）',
      capabilities: ['armsAndWrists', 'handsAndFingers'],
      resources: ['arm.R', 'hand.R', 'object.pen_01'],
      cancelPolicy: 'recover_before_stop',
      timeout: 2.5,
      preconditions({ world }) {
        const held = world.isHolding('R', 'pen_01') || world.perf.penInHand;
        if (!held) {
          return skipIfFree ? { ok: true, alreadySatisfied: true } : { ok: false, reason: 'pen_not_held' };
        }
        return { ok: true };
      },
      onEntry({ P, rig, state }) {
        state.fromPos = P.R.pos.clone();
        state.restPos = rig.penRest.pos.clone();
      },
      breakdowns: [
        {
          id: 'B1_lift_from_page',
          label: '中割1：提笔脱离纸面',
          nominalDur: 0.20,
          minDur: 0.16,
          drive({ P, state }, u) {
            const p = state.fromPos.clone();
            p.y += 0.025 * ease.out(u);
            handPen(P.R, p);
            P.penHeld = 1;
          },
        },
        {
          id: 'B2_carry_to_rest',
          label: '中割2：弧线移送至桌面笔位',
          safeInterrupt: false,
          nominalDur: 0.30,
          minDur: 0.26,
          drive({ P, state }, u) {
            const k = ease.io(u);
            const start = state.fromPos.clone().add(new V3(0, 0.025, 0));
            const target = state.restPos.clone().add(new V3(0, 0.006, 0));
            const p = start.lerp(target, k);
            p.y += Math.sin(Math.PI * k) * 0.02;
            handPen(P.R, p);
            P.penHeld = 1;
            P.gaze.copy(state.restPos);
          },
        },
        {
          id: 'B3_release_fingers',
          label: '中割3：笔落稳支撑面，手指松开退离',
          nominalDur: 0.24,
          minDur: 0.20,
          drive({ world, P, state }, u) {
            const k = ease.io(u);
            handFlat(P.R, state.restPos.clone().add(new V3(-0.02, 0.028 * k + 0.006, -0.03 * k)), 'R');
            P.R.grip = 'relaxed';
            P.penHeld = 1 - k;
            if (u > 0.6) {
              world.perf.penInHand = false;
              world.actor.held.R = null;
            }
          },
        },
      ],
      terminal: {
        stabilityTicks: 2,
        predicate({ rig, state }) {
          return rig.pen.position.distanceTo(state.restPos) <= 0.015;
        },
        commit({ world, addEffect, emitFact, rig }) {
          world.perf.penInHand = false;
          world.actor.held.R = null;
          world.perf.P.penHeld = 0;
          addEffect('pen_placed');
          emitFact('pen_placed', {
            penPos: rig.pen.position.toArray().map((v) => Number(v.toFixed(3))),
          });
        },
      },
    };
  }
  registry.register(makePutPenSkill('put_pen', false));
  registry.register(makePutPenSkill('put_pen_if_held', true));

  function makeTakePenSkill(id, conditionalOnSaved) {
    return {
      id,
      category: 'study',
      zh: 'C18：从真实笔支撑位重新拾取握笔',
      capabilities: ['armsAndWrists', 'handsAndFingers'],
      resources: ['arm.R', 'hand.R', 'object.pen_01'],
      cancelPolicy: 'recover_before_stop',
      timeout: 2.5,
      preconditions({ world }) {
        if (world.actor.posture !== 'seated') return { ok: false, reason: 'must_be_seated' };
        if (conditionalOnSaved && world.actor.savedWriter && !world.actor.savedWriter.penWasHeld) {
          return { ok: true, alreadySatisfied: true };
        }
        if (world.isHolding('R', 'pen_01') || world.perf.penInHand) {
          return { ok: true, alreadySatisfied: true };
        }
        return { ok: true };
      },
      onEntry({ P, rig, state }) {
        state.fromPos = P.R.pos.clone();
        state.penPos = rig.pen.position.clone();
      },
      breakdowns: [
        {
          id: 'B1_reach_above_pen',
          label: '中割1：伸手对齐真实笔身位置上方',
          nominalDur: 0.30,
          minDur: 0.26,
          drive({ P, state }, u) {
            const k = ease.reach(u);
            const above = state.penPos.clone().add(new V3(0, 0.028, -0.01));
            handFlat(P.R, state.fromPos.clone().lerp(above, k), 'R');
            P.R.grip = u > 0.5 ? 'pinch' : 'relaxed';
            P.penHeld = 0;
            P.gaze.copy(state.penPos);
          },
        },
        {
          id: 'B2_pinch_lift_pen',
          label: '中割2：三指捏握建立持笔连接并抬至书写准备位',
          safeInterrupt: false,
          nominalDur: 0.36,
          minDur: 0.32,
          drive({ world, P, state }, u) {
            const k = ease.io(u);
            const above = state.penPos.clone().add(new V3(0, 0.022, -0.01));
            const writeReady = world.perf.writer.toWorld({ ...world.perf.writer.cur, h: 0.015 });
            handPen(P.R, above.lerp(writeReady, k));
            P.penHeld = clamp(u * 1.4, 0, 1);
            if (u > 0.55) {
              world.perf.penInHand = true;
              world.actor.held.R = 'pen_01';
            }
          },
        },
      ],
      terminal: {
        stabilityTicks: 2,
        predicate: ({ world }) => world.perf.penInHand && world.isHolding('R', 'pen_01'),
        commit({ world, addEffect, emitFact }) {
          world.perf.penInHand = true;
          world.actor.held.R = 'pen_01';
          world.perf.P.penHeld = 1;
          addEffect('pen_taken');
          emitFact('pen_taken');
        },
      },
    };
  }
  registry.register(makeTakePenSkill('take_pen', false));
  registry.register(makeTakePenSkill('take_pen_if_required', true));

  registry.register({
    id: 'write',
    category: 'study',
    zh: '持续书写指定时长（保持笔尖对纸约束）',
    capabilities: ['armsAndWrists', 'handsAndFingers'],
    resources: ['activity', 'arm.R', 'hand.R', 'object.pen_01', { id: 'torso', mode: 'shared' }],
    cancelPolicy: 'immediate_safe',
    timeout: 25.0,
    preconditions({ world }) {
      if (world.actor.posture !== 'seated') return { ok: false, reason: 'must_be_seated' };
      if (!world.perf.penInHand && !world.isHolding('R', 'pen_01')) return { ok: false, reason: 'pen_required' };
      return { ok: true };
    },
    breakdowns({ args }) {
      const dur = clamp(args.duration ?? 1.8, 0.3, 20.0);
      return [
        {
          id: 'B1_writing_strokes',
          label: '中割1：笔迹生成与笔尖闭环落纸',
          nominalDur: dur,
          minDur: dur,
          drive({ world, P }) {
            world.actor.activity = 'writing';
            world.actor.activityPaused = false;
            world.perf.writePause = false;
            world.perf.writeActive = true;
            handPen(P.R, world.perf.writer.toWorld(world.perf.writer.cur));
            P.R.hl = 0.028;
            P.penHeld = 1;
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      commit({ emitFact, world }) {
        emitFact('write_segment_done', { col: Number(world.perf.writer.col.toFixed(4)) });
      },
    },
  });

  // Reused `sip` skill adapted to segmented contract
  registry.register({
    id: 'sip',
    category: 'study',
    zh: '端杯饮水（伸手握杯 → 端至唇边 → 放回桌面）',
    capabilities: ['armsAndWrists', 'handsAndFingers'],
    resources: ['arm.R', 'hand.R', 'object.mug_01', { id: 'head', mode: 'shared' }],
    cancelPolicy: 'recover_before_stop',
    timeout: 6.0,
    preconditions({ world }) {
      if (world.actor.posture !== 'seated') return { ok: false, reason: 'must_be_seated' };
      if (!world.isHandFree('R')) return { ok: false, reason: 'hand_R_occupied_put_pen_first' };
      return { ok: true };
    },
    onEntry({ rig, P, state }) {
      state.from = P.R.pos.clone();
      state.mugBase = rig.mugRest.pos.clone().add(new V3(0, 0.048, 0));
    },
    breakdowns: [
      {
        id: 'B1_reach_mug',
        label: '中割1：右手伸向杯身并合拢',
        nominalDur: 0.65,
        minDur: 0.58,
        drive({ P, state }, u) {
          const k = ease.reach(u);
          P.R.pos.lerpVectors(state.from, state.mugBase, k);
          P.R.eff = 'mug';
          P.R.grip = k > 0.6 ? 'mug' : 'relaxed';
          P.mugHeld = clamp((u - 0.7) / 0.3, 0, 1);
          P.gaze.copy(state.mugBase);
        },
      },
      {
        id: 'B2_lift_and_sip',
        label: '中割2：端杯至嘴边小口饮用',
        safeInterrupt: false,
        nominalDur: 1.4,
        minDur: 1.3,
        drive({ rig, P, state }, u) {
          const mouth = rig.headWorld(new V3(0, -0.025, 0.11));
          const k = Math.sin(Math.PI * u);
          P.R.pos.lerpVectors(state.mugBase, mouth, ease.io(Math.min(1, k * 1.3)));
          P.R.eff = 'mug';
          P.R.grip = 'mug';
          P.mugHeld = 1;
          P.head.x -= 0.08 * k;
        },
      },
      {
        id: 'B3_set_mug_down',
        label: '中割3：平稳放回桌面并松手',
        nominalDur: 0.65,
        minDur: 0.58,
        drive({ P, state }, u) {
          P.R.pos.lerpVectors(state.mugBase, state.from, ease.io(u));
          P.mugHeld = clamp(1 - u * 3, 0, 1);
          P.R.grip = u > 0.3 ? 'relaxed' : 'mug';
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      commit({ P, addEffect, emitFact }) {
        P.mugHeld = 0;
        addEffect('sipped_mug');
        emitFact('sip_completed');
      },
    },
    cleanup({ P }) {
      P.mugHeld = 0;
    },
  });

  // ---------- Observation & Expressive Skills ----------
  for (const gazeId of ['look_at', 'track', 'hold_gaze']) {
    registry.register({
      id: gazeId,
      category: 'observation',
      zh: gazeId === 'look_at' ? 'C08：眼睛与头颈协同转向目标' : '持续追踪/锁定注视目标',
      capabilities: ['gazeAndEyes', 'headAndNeck'],
      resources: ['gaze', { id: 'head', mode: 'shared' }],
      cancelPolicy: 'immediate_safe',
      timeout: 5.0,
      preconditions({ world, args }) {
        return world.resolveTargetPoint(args.target) ? { ok: true } : { ok: false, reason: 'invalid_gaze_target' };
      },
      onEntry({ P, world, args, state }) {
        state.from = P.gaze.clone();
        state.targetSpec = args.target;
        state.follow = clamp(args.headFollow ?? 0.68, 0.15, 0.92);
      },
      breakdowns({ args }) {
        const dur = clamp(args.duration ?? (gazeId === 'look_at' ? 0.42 : 0.9), 0.15, 4.5);
        return [
          {
            id: 'B1_saccade_and_turn',
            label: '中割1：眼球扫视与头颈限位跟随',
            nominalDur: dur,
            minDur: dur * 0.9,
            drive({ world, P, state }, u) {
              const pt = world.resolveTargetPoint(state.targetSpec);
              if (!pt) return;
              P.gaze.lerpVectors(state.from, pt, ease.io(u));
              P.headFollow = state.follow;
              if (args.persist !== false) {
                world.actor.gazeTarget = pt.clone();
                world.actor.gazeFollow = state.follow;
              }
            },
          },
        ];
      },
      terminal: {
        stabilityTicks: 1,
        commit({ world, state, emitFact }) {
          const pt = world.resolveTargetPoint(state.targetSpec);
          if (pt) emitFact('gaze_aligned', { target: pt.toArray().map((v) => Number(v.toFixed(3))) });
        },
      },
    });
  }

  registry.register({
    id: 'release_gaze',
    category: 'observation',
    zh: '释放固定视线恢复自然前方/活动注视',
    resources: ['gaze'],
    breakdowns: [],
    terminal: {
      stabilityTicks: 1,
      commit({ world, emitFact }) {
        world.actor.gazeTarget = null;
        world.actor.gazeFollow = 0.72;
        emitFact('gaze_released');
      },
    },
  });

  registry.register({
    id: 'face_set',
    category: 'expression',
    zh: '设置 FACS AU 或预设表情包络（不抢占移动与手部控制）',
    resources: (args) => [`face.${args.channel || 'preset'}`],
    cancelPolicy: 'immediate_safe',
    timeout: 4.5,
    validateArgs(args, { bodyProfile }) {
      const errs = [];
      if (!args.channel) errs.push('必须指定表情或 AU channel');
      if (bodyProfile && args.channel && bodyProfile.faceChannels?.[args.channel]?.status === 'unsupported') {
        errs.push(`当前 VRM 模型不支持面部通道 ${args.channel}`);
      }
      return errs;
    },
    preconditions({ world, args, state, intensity = 1 }) {
      const res = world.face.set(args.channel, {
        side: args.side || 'both',
        weight: clamp((args.weight ?? 0.30) * intensity, 0, 1),
        attack: args.attack ?? 0.20,
        hold: args.hold ?? 1.20,
        release: args.release ?? 0.35,
      });
      if (!res.ok) return { ok: false, reason: res.error };
      state.faceStatus = res.status;
      return { ok: true };
    },
    breakdowns({ args }) {
      if (!args.wait) return [];
      const waitDur = (args.attack ?? 0.2) + (args.hold ?? 1.2);
      return [{ id: 'B1_hold_expression', label: '中割1：维持面部表情包络', nominalDur: waitDur, minDur: waitDur }];
    },
    terminal: {
      stabilityTicks: 1,
      commit({ args, state, emitFact }) {
        emitFact('face_channel_set', { channel: args.channel, side: args.side || 'both', status: state.faceStatus });
      },
    },
  });

  registry.register({
    id: 'nod',
    category: 'expression',
    zh: '头部点头确认（可与写字、行走并行叠加）',
    capabilities: ['headAndNeck'],
    resources: [{ id: 'head', mode: 'exclusive' }],
    cancelPolicy: 'immediate_safe',
    timeout: 2.0,
    breakdowns({ args }) {
      const dur = args.double ? 1.15 : 0.82;
      return [
        {
          id: 'B1_nod_cycle',
          label: '中割1：俯仰点头弧线',
          nominalDur: dur,
          minDur: dur,
          drive({ P, intensity = 1 }, u) {
            const waves = args.double ? 2 : 1;
            const amp = (args.amplitude ?? 0.14) * intensity;
            P.head.x += amp * Math.max(0, Math.sin(u * Math.PI * waves));
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      commit({ emitFact }) {
        emitFact('nod_completed');
      },
    },
  });

  registry.register({
    id: 'wave',
    category: 'expression',
    zh: '单手挥手致意（严格受手部与支撑锁约束）',
    capabilities: ['armsAndWrists', 'handsAndFingers'],
    resources: (args) => {
      const side = args.hand || 'L';
      return [`arm.${side}`, `hand.${side}`];
    },
    cancelPolicy: 'immediate_safe',
    timeout: 3.5,
    preconditions({ world, args }) {
      const side = args.hand || 'L';
      if (world.hasSupport(`desk_brace_${side}`)) {
        return { ok: false, reason: `hand_${side}_is_active_support` };
      }
      if (!world.isHandFree(side)) {
        return { ok: false, reason: `hand_${side}_holding_object` };
      }
      return { ok: true };
    },
    onEntry({ P, args, state }) {
      const side = args.hand || 'L';
      state.side = side;
      state.from = P[side].pos.clone();
    },
    breakdowns: [
      {
        id: 'B1_raise_hand',
        label: '中割1：抬手至胸前挥手位',
        nominalDur: 0.36,
        minDur: 0.32,
        drive({ world, P, state, intensity = 1 }, u) {
          const sgn = state.side === 'L' ? 1 : -1;
          const liftBonus = (intensity - 1) * 0.065;
          const latBonus = (intensity - 1) * 0.04;
          const base = world.legIk.enabled
            ? world.legIk.localToWorld((0.18 + latBonus) * sgn, world.legIk.sPelvisY.x + 0.34 + liftBonus, 0.24)
            : new V3((0.18 + latBonus) * sgn, 1.26 + liftBonus, 0.22);
          const h = P[state.side];
          h.pos.lerpVectors(state.from, base, ease.reach(u));
          h.eff = 'wrist';
          h.a1 = 'f';
          h.d1.set(0, 1, -0.12).normalize();
          h.a2 = 'p';
          h.d2.set(0, 0, 1);
          h.grip = 'wave';
        },
      },
      {
        id: 'B2_oscillate_wave',
        label: '中割2：手腕轻柔摆动挥手',
        nominalDur: 0.95,
        minDur: 0.88,
        drive({ world, P, state, intensity = 1 }, u) {
          const sgn = state.side === 'L' ? 1 : -1;
          const liftBonus = (intensity - 1) * 0.065;
          const latBonus = (intensity - 1) * 0.04;
          const wav = Math.sin(u * Math.PI * 4) * 0.26 * intensity;
          const base = world.legIk.enabled
            ? world.legIk.localToWorld((0.18 + latBonus) * sgn + wav * 0.075, world.legIk.sPelvisY.x + 0.34 + liftBonus, 0.24)
            : new V3((0.18 + latBonus) * sgn + wav * 0.075, 1.26 + liftBonus, 0.22);
          const h = P[state.side];
          h.pos.copy(base);
          h.eff = 'wrist';
          h.a1 = 'f';
          h.d1.set(wav, 1, -0.12).normalize();
          h.a2 = 'p';
          h.d2.set(0.1 * wav, 0, 1).normalize();
          h.grip = 'wave';
        },
      },
      {
        id: 'B3_lower_hand',
        label: '中割3：放松手腕回落',
        nominalDur: 0.36,
        minDur: 0.30,
        drive({ P, state }, u) {
          const h = P[state.side];
          h.pos.lerp(state.from, ease.io(u));
          h.grip = 'relaxed';
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      commit({ state, emitFact }) {
        emitFact('wave_completed', { hand: state.side });
      },
    },
  });

  registry.register({
    id: 'point',
    category: 'expression',
    zh: '伸指指向目标对象',
    capabilities: ['armsAndWrists', 'handsAndFingers'],
    resources: (args) => [`arm.${args.hand || 'L'}`, `hand.${args.hand || 'L'}`],
    cancelPolicy: 'immediate_safe',
    timeout: 2.5,
    preconditions({ world, args }) {
      const side = args.hand || 'L';
      if (!world.isHandFree(side)) return { ok: false, reason: `hand_${side}_busy` };
      if (!world.resolveTargetPoint(args.target)) return { ok: false, reason: 'invalid_point_target' };
      return { ok: true };
    },
    onEntry({ P, world, args, state }) {
      state.side = args.hand || 'L';
      state.from = P[state.side].pos.clone();
      state.target = world.resolveTargetPoint(args.target);
    },
    breakdowns: [
      {
        id: 'B1_extend_point',
        label: '中割1：抬臂伸食指指向目标',
        nominalDur: 0.80,
        minDur: 0.72,
        drive({ world, P, state, intensity = 1 }, u) {
          const env = Math.sin(Math.PI * clamp(u, 0, 1));
          const sgn = state.side === 'L' ? 1 : -1;
          const sh = world.rig.nb((state.side === 'L' ? 'left' : 'right') + 'UpperArm').getWorldPosition(new V3());
          const dir = state.target.clone().sub(sh).normalize();
          const ext = clamp(0.32 * (0.75 + 0.25 * intensity), 0.20, 0.40);
          const pt = sh.clone().addScaledVector(dir, ext);
          const h = P[state.side];
          h.pos.lerpVectors(state.from, pt, env);
          h.eff = 'wrist';
          h.a1 = 'f';
          h.d1.copy(dir);
          h.a2 = 'p';
          h.d2.set(-0.2 * sgn, -1, 0.1).normalize();
          h.grip = env > 0.3 ? 'point' : 'relaxed';
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      commit({ emitFact }) {
        emitFact('point_completed');
      },
    },
  });

  // ---------- Desk Support Brace (Case D1 & D2) ----------
  registry.register({
    id: 'brace_desk',
    category: 'manipulation',
    zh: '建立单手桌面支撑（保持支撑关系直至显式释放）',
    capabilities: ['armsAndWrists', 'handsAndFingers'],
    resources: (args) => [`arm.${args.hand || 'L'}`, `hand.${args.hand || 'L'}`, { id: 'support', mode: 'shared' }],
    cancelPolicy: 'immediate_safe',
    timeout: 2.0,
    preconditions({ world, args }) {
      if (world.actor.posture !== 'seated') return { ok: false, reason: 'must_be_seated' };
      const side = args.hand || 'L';
      if (!world.isHandFree(side) && !world.hasSupport(`desk_brace_${side}`)) {
        return { ok: false, reason: `hand_${side}_occupied` };
      }
      return { ok: true };
    },
    onEntry({ world, P, args, state }) {
      const side = args.hand || 'L';
      const desk = world.perf.env.cfg.desk;
      const nb = world.perf.env.cfg.notebook;
      state.side = side;
      state.from = P[side].pos.clone();
      state.braceSpot = new V3(side === 'L' ? 0.20 : -0.20, (nb?.top ?? desk.top) + 0.018, 0.31);
    },
    breakdowns: [
      {
        id: 'B1_plant_palm',
        label: '中割1：手掌落桌建立支撑面接触',
        nominalDur: 0.42,
        minDur: 0.36,
        drive({ P, state }, u) {
          const k = ease.io(u);
          const p = state.from.clone().lerp(state.braceSpot, k);
          p.y += Math.sin(Math.PI * k) * 0.022;
          handFlat(P[state.side], p, state.side);
          P[state.side].grip = 'flat';
        },
      },
    ],
    terminal: {
      stabilityTicks: 3,
      predicate({ rig, state }) {
        const palm = measureHandEffectorWorld(rig, state.side, 'palm');
        return palm.distanceTo(state.braceSpot) <= 0.028;
      },
      commit({ world, state, addEffect, emitFact }) {
        const spot = state.braceSpot.clone();
        const side = state.side;
        world.actor.supports.add(`desk_brace_${side}`);
        world.actor.handOverrides[side] = (h) => {
          handFlat(h, spot, side);
          h.grip = 'flat';
          h.hl = 0.07;
        };
        addEffect(`desk_braced_${side}`);
        emitFact('support_established', { support: `desk_brace_${side}` });
      },
    },
  });

  registry.register({
    id: 'release_brace',
    category: 'manipulation',
    zh: '解除桌面手掌支撑并恢复自然坐姿手位',
    resources: (args) => [`arm.${args.hand || 'L'}`, `hand.${args.hand || 'L'}`],
    cancelPolicy: 'immediate_safe',
    timeout: 2.0,
    onEntry({ world, P, args, state }) {
      const side = args.hand || 'L';
      state.side = side;
      state.from = P[side].pos.clone();
      world.actor.supports.delete(`desk_brace_${side}`);
      world.actor.handOverrides[side] = null;
    },
    breakdowns: [
      {
        id: 'B1_unweight_return',
        label: '中割1：卸除支撑力并平滑回位',
        nominalDur: 0.38,
        minDur: 0.32,
        drive({ P, state }, u) {
          P[state.side].pos.lerpVectors(state.from, P[state.side].pos.clone(), ease.io(u));
          P[state.side].grip = 'relaxed';
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      commit({ state, emitFact }) {
        emitFact('support_released', { support: `desk_brace_${state.side}` });
      },
    },
  });

  // ---------- Co-Articulated Pre-Reach, Reach, Grasp, Push/Pull, Slider, Revolute Joint, Release ----------

  // `prepare_reach`: Co-articulated arm-raising while walking toward an object ("一边走一边举手准备关窗")!
  registry.register({
    id: 'prepare_reach',
    category: 'manipulation',
    zh: '行进中协同抬手预备抓握（一边走一边举手对向把手并预张手型）',
    capabilities: ['armsAndWrists', 'handsAndFingers'],
    resources: (args) => {
      const h = args.hand && args.hand !== 'auto' ? args.hand : 'R';
      return [`arm.${h}`, `hand.${h}`];
    },
    cancelPolicy: 'immediate_safe',
    timeout: 4.0,
    preconditions({ world, args, state }) {
      const obj = world.getObject(args.object || 'window_01');
      if (!obj) return { ok: false, reason: 'object_not_found' };
      const pick = chooseBestHandForTarget(world, obj, args.hand || 'R');
      if (!pick.ok) return pick;
      state.hand = pick.hand;
      state.obj = obj;
      state.affId = args.affordance || Object.keys(obj.affordances)[0];
      return { ok: true };
    },
    onEntry({ P, state }) {
      state.from = P[state.hand].pos.clone();
    },
    breakdowns({ args }) {
      const dur = clamp(args.duration ?? 0.68, 0.32, 2.5);
      return [
        {
          id: 'B1_walk_raise_arm',
          label: '中割1：行进中停止摆臂，抬起前臂朝向目标',
          nominalDur: dur * 0.55,
          minDur: dur * 0.50,
          drive({ world, P, state }, u) {
            const k = ease.io(u);
            const sh = world.rig.nb((state.hand === 'L' ? 'left' : 'right') + 'UpperArm').getWorldPosition(new V3());
            const anchor = state.obj.getAffordanceWorld(state.affId);
            const toAnchor = anchor.pos.clone().sub(sh);
            const dist = toAnchor.length();
            const dir = dist > 1e-4 ? toAnchor.divideScalar(dist) : new V3(0, 0, 1);
            const prePt = sh.clone().addScaledVector(dir, Math.min(0.28, dist * 0.82));
            prePt.y = Math.max(prePt.y, sh.y - 0.14);

            const h = P[state.hand];
            h.pos.lerpVectors(state.from, prePt, k);
            orientHandForGrasp(h, state.hand, world, anchor.pos, 'cylindrical', anchor.normal);
            h.grip = k > 0.4 ? 'loose' : 'relaxed';
            h.hl = 0.09;
          },
        },
        {
          id: 'B2_track_pre_grasp',
          label: '中割2：维持预抓握姿态随步态接近实时对准把手',
          nominalDur: dur * 0.45,
          minDur: dur * 0.40,
          drive({ world, P, state }) {
            const sh = world.rig.nb((state.hand === 'L' ? 'left' : 'right') + 'UpperArm').getWorldPosition(new V3());
            const anchor = state.obj.getAffordanceWorld(state.affId);
            const toAnchor = anchor.pos.clone().sub(sh);
            const dist = toAnchor.length();
            const dir = dist > 1e-4 ? toAnchor.divideScalar(dist) : new V3(0, 0, 1);
            const hover = dist <= 0.38
              ? anchor.pos.clone().addScaledVector(anchor.normal, 0.052)
              : sh.clone().addScaledVector(dir, 0.30);

            const h = P[state.hand];
            h.pos.copy(hover);
            orientHandForGrasp(h, state.hand, world, anchor.pos, 'cylindrical', anchor.normal);
            h.grip = 'loose';
            h.hl = 0.08;
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      commit({ world, state, addEffect, emitFact }) {
        const obj = state.obj;
        const affId = state.affId;
        const side = state.hand;
        world.actor.selectedManipulationHand = side;
        world.actor.handOverrides[side] = (h, _P, w) => {
          const sh = w.rig.nb((side === 'L' ? 'left' : 'right') + 'UpperArm').getWorldPosition(new V3());
          const anchor = obj.getAffordanceWorld(affId);
          const toA = anchor.pos.clone().sub(sh);
          const d = toA.length();
          const pt = d <= 0.39
            ? anchor.pos.clone().addScaledVector(anchor.normal, 0.052)
            : sh.clone().addScaledVector(toA.normalize(), 0.30);
          h.pos.copy(pt);
          orientHandForGrasp(h, side, w, anchor.pos, 'cylindrical', anchor.normal);
          h.grip = 'loose';
          h.hl = 0.08;
        };
        addEffect('hand_pre_raised');
        emitFact('pre_reach_ready', { hand: side, object: obj.id });
      },
    },
  });

  // C10: `reach`
  registry.register({
    id: 'reach',
    category: 'manipulation',
    zh: 'C10：肩躯协同伸手接近（高弧绕障 → 法向预抓握对齐）',
    capabilities: ['armsAndWrists', 'handsAndFingers'],
    resources: (args, { world }) => {
      const h = (args.hand && args.hand !== 'auto') ? args.hand : (world.actor.selectedManipulationHand || 'R');
      return [`arm.${h}`, `hand.${h}`, { id: 'torso', mode: 'shared' }];
    },
    cancelPolicy: 'immediate_safe',
    timeout: 3.0,
    preconditions({ world, bodyProfile, args, state }) {
      const obj = world.getObject(args.object || 'window_01');
      if (!obj) return { ok: false, reason: 'object_not_found' };
      const reqHand = (args.hand && args.hand !== 'auto') ? args.hand : (world.actor.selectedManipulationHand || 'auto');
      const pick = chooseBestHandForTarget(world, obj, reqHand);
      if (!pick.ok) return pick;

      const affId = args.affordance || Object.keys(obj.affordances)[0];
      const aff = obj.affordances[affId];
      if (!aff) return { ok: false, reason: `unknown_affordance:${affId}` };

      const anchor = obj.getAffordanceWorld(affId);
      const sh = world.rig.nb((pick.hand === 'L' ? 'left' : 'right') + 'UpperArm').getWorldPosition(new V3());
      const maxReach = bodyProfile.dimensions.maxFunctionalArmReachM + 0.185;
      if (sh.distanceTo(anchor.pos) > maxReach) {
        return { ok: false, reason: 'unreachable' };
      }

      state.hand = pick.hand;
      state.obj = obj;
      state.aff = aff;
      world.actor.selectedManipulationHand = pick.hand;
      if (obj.kind === 'linear_slider') obj.group.visible = true;
      return { ok: true };
    },
    onEntry({ world, P, state }) {
      world.actor.handOverrides[state.hand] = null;
      state.from = P[state.hand].pos.clone();
      const anchor = state.obj.getAffordanceWorld(state.aff.id);
      world.debug.setTargetAnchor(anchor.pos);
    },
    breakdowns: [
      {
        id: 'B1_clearance_arc',
        label: '中割1：高净空绕障抬臂（避开桌面杯具/窗框）',
        nominalDur: 0.32,
        minDur: 0.26,
        drive({ world, P, state }, u) {
          const k = ease.io(u);
          const anchor = state.obj.getAffordanceWorld(state.aff.id);
          const pre = anchor.pos.clone().addScaledVector(anchor.normal, 0.052);
          const mid = state.from.clone().lerp(pre, 0.55);
          mid.y = Math.max(state.from.y, pre.y) + (state.obj.kind === 'linear_slider' ? 0.11 : 0.04);

          const h = P[state.hand];
          h.pos.lerpVectors(state.from, mid, k);
          orientHandForGrasp(h, state.hand, world, anchor.pos, state.aff.grasp, anchor.normal);
          h.grip = 'relaxed';
          h.hl = 0.08;
        },
      },
      {
        id: 'B2_pre_grasp_align',
        label: '中割2：法向预抓握悬停与手型预成形',
        nominalDur: 0.30,
        minDur: 0.24,
        maxDur: 0.95,
        timeoutReason: 'unreachable',
        drive({ world, P, state }, u) {
          const k = ease.reach(u);
          const anchor = state.obj.getAffordanceWorld(state.aff.id);
          const pre = anchor.pos.clone().addScaledVector(anchor.normal, 0.028);
          const mid = state.from.clone().lerp(pre, 0.55);
          mid.y = Math.max(state.from.y, pre.y) + (state.obj.kind === 'linear_slider' ? 0.11 : 0.04);

          const h = P[state.hand];
          h.pos.lerpVectors(mid, pre, k);
          orientHandForGrasp(h, state.hand, world, anchor.pos, state.aff.grasp, anchor.normal);
          h.grip = state.aff.grasp === 'pinch' ? 'pinch' : 'loose';
          h.hl = 0.065;

          const sgn = state.hand === 'L' ? 1 : -1;
          const pelvis = world.rig.nb('hips').getWorldPosition(new V3());
          const dPelvis = Math.hypot(anchor.pos.x - pelvis.x, anchor.pos.z - pelvis.z);
          if (dPelvis > 0.34) {
            const assist = clamp((dPelvis - 0.34) / 0.22, 0, 1) * k;
            P.lean.x += 0.36 * assist;
            P.lean.y += 0.12 * sgn * assist;
            P.lean.z += -0.15 * sgn * assist;
            if (!world.legIk.enabled) P.hip.y += 0.05 * assist;
            if (state.hand === 'R') P.shR.y += 0.22 * assist;
            else P.shL.y += 0.22 * assist;
          }
        },
        guard({ rig, state }) {
          const anchor = state.obj.getAffordanceWorld(state.aff.id);
          const kind = state.aff.grasp === 'pinch' ? 'pinch' : 'grasp';
          const effW = measureHandEffectorWorld(rig, state.hand, kind);
          return effW.distanceTo(anchor.pos) <= 0.068;
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      commit({ world, state, emitFact }) {
        const obj = state.obj;
        const aff = state.aff;
        const side = state.hand;
        world.actor.handOverrides[side] = (h, _P, w) => {
          const anchor = obj.getAffordanceWorld(aff.id);
          h.pos.copy(anchor.pos).addScaledVector(anchor.normal, 0.026);
          orientHandForGrasp(h, side, w, anchor.pos, aff.grasp, anchor.normal);
          h.grip = aff.grasp === 'pinch' ? 'pinch' : 'loose';
          h.hl = 0.065;
        };
        emitFact('reach_aligned', { hand: side, object: obj.id, affordance: aff.id });
      },
    },
  });

  // C11: `grasp`
  registry.register({
    id: 'grasp',
    category: 'manipulation',
    zh: 'C11：闭环贴合抓握（残差修正 → 手型闭合 → 连续4帧实测接触确认）',
    capabilities: ['armsAndWrists', 'handsAndFingers'],
    resources: (args, { world }) => {
      const h = (args.hand && args.hand !== 'auto') ? args.hand : (world.actor.selectedManipulationHand || 'R');
      return [`arm.${h}`, `hand.${h}`, `object.${args.object || 'window_01'}`, { id: 'torso', mode: 'shared' }];
    },
    cancelPolicy: 'recover_before_stop',
    timeout: 3.2,
    preconditions({ world, bodyProfile, args, state }) {
      const obj = world.getObject(args.object || 'window_01');
      if (!obj) return { ok: false, reason: 'object_not_found' };
      if (obj.holderHand) return { ok: false, reason: 'object_already_held' };
      const reqHand = (args.hand && args.hand !== 'auto') ? args.hand : (world.actor.selectedManipulationHand || 'auto');
      const pick = chooseBestHandForTarget(world, obj, reqHand);
      if (!pick.ok) return pick;

      const affId = args.affordance || Object.keys(obj.affordances)[0];
      const aff = obj.affordances[affId];
      if (!aff) return { ok: false, reason: `unknown_affordance:${affId}` };

      const anchor = obj.getAffordanceWorld(affId);
      const sh = world.rig.nb((pick.hand === 'L' ? 'left' : 'right') + 'UpperArm').getWorldPosition(new V3());
      if (sh.distanceTo(anchor.pos) > bodyProfile.dimensions.maxFunctionalArmReachM + 0.185) {
        return { ok: false, reason: 'unreachable' };
      }

      state.hand = pick.hand;
      state.obj = obj;
      state.aff = aff;
      world.actor.selectedManipulationHand = pick.hand;
      if (obj.kind === 'linear_slider') obj.group.visible = true;
      return { ok: true };
    },
    onEntry({ world, P, state }) {
      world.actor.handOverrides[state.hand] = null;
      state.from = P[state.hand].pos.clone();
      world.contacts.releaseContact(state.hand, state.obj.id, world.simTime);
    },
    breakdowns: [
      {
        id: 'B1_contact_close_and_latch',
        label: '中割1：闭环残差逼近接触锚点并闭合手指（等待实测连续4帧达标）',
        nominalDur: 0.34,
        minDur: 0.20,
        maxDur: 1.45,
        timeoutReason: 'contact_timeout',
        drive({ world, P, contacts, state }, u) {
          const anchor = state.obj.getAffordanceWorld(state.aff.id);
          world.debug.setTargetAnchor(anchor.pos);

          const kind = state.aff.grasp === 'pinch' ? 'pinch' : state.aff.grasp === 'palm_contact' ? 'palm_contact' : 'grasp';
          const corr = contacts.updateCorrection(state.hand, anchor.pos, kind, u > 0.22);

          const h = P[state.hand];
          const k = ease.io(clamp(u * 1.35, 0, 1));
          h.pos.copy(state.from.clone().lerp(anchor.pos, k).add(corr));
          orientHandForGrasp(h, state.hand, world, anchor.pos, state.aff.grasp, anchor.normal);
          h.grip = state.aff.grasp === 'pinch' ? 'pinch' : state.aff.grasp === 'palm_contact' ? 'flat' : 'mug';
          h.hl = 0.045;

          const sgn = state.hand === 'L' ? 1 : -1;
          const pelvis = world.rig.nb('hips').getWorldPosition(new V3());
          const dPelvis = Math.hypot(anchor.pos.x - pelvis.x, anchor.pos.z - pelvis.z);
          if (dPelvis > 0.34) {
            const assist = clamp((dPelvis - 0.34) / 0.22, 0, 1);
            P.lean.x += 0.36 * assist;
            P.lean.y += 0.12 * sgn * assist;
            P.lean.z += -0.15 * sgn * assist;
            if (!world.legIk.enabled) P.hip.y += 0.05 * assist;
            if (state.hand === 'R') P.shR.y += 0.22 * assist;
            else P.shL.y += 0.22 * assist;
          }
          P.gaze.copy(anchor.pos);
        },
        guard({ world, contacts, state }) {
          const rec = contacts.evaluateContact({
            hand: state.hand,
            object: state.obj,
            affordance: state.aff,
            tick: world.tick,
            simTime: world.simTime,
          });
          state.lastContactRec = rec;
          return rec.established;
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: ({ state }) => Boolean(state.lastContactRec?.established),
      commit({ world, contacts, state, addEffect, emitFact, emitCue }) {
        const { hand, obj, aff } = state;
        obj.holderHand = hand;
        world.actor.held[hand] = obj.id;

        const kind = aff.grasp === 'pinch' ? 'pinch' : aff.grasp === 'palm_contact' ? 'palm_contact' : 'grasp';
        world.actor.handOverrides[hand] = (h, P, w) => {
          const anchor = obj.getAffordanceWorld(aff.id);
          const corr = contacts.updateCorrection(hand, anchor.pos, kind, true);
          h.pos.copy(anchor.pos).add(corr);
          orientHandForGrasp(h, hand, w, anchor.pos, aff.grasp, anchor.normal);
          h.grip = aff.grasp === 'pinch' ? 'pinch' : aff.grasp === 'palm_contact' ? 'flat' : 'mug';
          h.hl = 0.045;
          const sgn = hand === 'L' ? 1 : -1;
          const pelvis = w.rig.nb('hips').getWorldPosition(new V3());
          const dPelvis = Math.hypot(anchor.pos.x - pelvis.x, anchor.pos.z - pelvis.z);
          if (dPelvis > 0.34) {
            const assist = clamp((dPelvis - 0.34) / 0.22, 0, 1);
            P.lean.x += 0.36 * assist;
            P.lean.y += 0.12 * sgn * assist;
            P.lean.z += -0.15 * sgn * assist;
            if (!w.legIk.enabled) P.hip.y += 0.05 * assist;
            if (hand === 'R') P.shR.y += 0.22 * assist;
            else P.shL.y += 0.22 * assist;
          }
        };

        addEffect(`grasped_${obj.id}`);
        emitCue('grip', { object: obj.id, hand });
        emitFact('grasp_established', {
          hand,
          object: obj.id,
          affordance: aff.id,
          posErrorM: Number(state.lastContactRec.posErrorM.toFixed(4)),
        });
      },
    },
    cleanup({ world, contacts, state }, { completed }) {
      if (!completed && state.hand) {
        contacts.releaseContact(state.hand, state.obj?.id, world.simTime);
        world.actor.handOverrides[state.hand] = null;
      }
    },
  });

  // Generic `push` and `pull` aliases delegating to chair/object linear translation while maintaining contact
  for (const dirId of ['push', 'pull']) {
    registry.register({
      id: dirId,
      category: 'manipulation',
      zh: dirId === 'push' ? '保持接触向前推动物体' : '保持接触向后拉动物体',
      capabilities: ['armsAndWrists'],
      resources: (args) => [`arm.${args.hand || 'R'}`, `hand.${args.hand || 'R'}`, `object.${args.object || 'chair_01'}`],
      cancelPolicy: 'recover_before_stop',
      timeout: 5.0,
      preconditions({ world, args }) {
        const obj = world.getObject(args.object || 'chair_01');
        if (!obj || typeof obj.tryTranslate !== 'function') return { ok: false, reason: 'object_not_translatable' };
        const hand = args.hand || obj.holderHand || 'R';
        if (!world.contacts.isContactEstablished(hand, obj.id, '*')) return { ok: false, reason: 'contact_required' };
        return { ok: true };
      },
      onEntry({ world, args, state }) {
        state.obj = world.getObject(args.object || 'chair_01');
        state.hand = args.hand || state.obj.holderHand || 'R';
        state.startPos = state.obj.pos.clone();
        const d = args.distance ?? 0.20;
        const sgn = dirId === 'push' ? 1 : -1;
        const delta = args.delta || [0, sgn * d];
        state.goalPos = new V3(state.startPos.x + delta[0], 0, state.startPos.z + (delta[2] ?? delta[1]));
      },
      breakdowns: [
        {
          id: 'B1_linear_drive',
          label: '中割1：保持手部接触线性推拉物体',
          nominalDur: 0.7,
          minDur: 0.65,
          drive({ world, P, contacts, state }, u) {
            const nx = mix(state.startPos.x, state.goalPos.x, ease.io(u));
            const nz = mix(state.startPos.z, state.goalPos.z, ease.io(u));
            const res = state.obj.tryTranslate(nx - state.obj.pos.x, nz - state.obj.pos.z, world.getNavigationObstacles([state.obj.id]));
            if (!res.ok) state.err = res.reason;
            const anchor = state.obj.getAffordanceWorld('back_grip').pos;
            const corr = contacts.updateCorrection(state.hand, anchor, 'grasp', true);
            P[state.hand].pos.copy(anchor).add(corr);
          },
          checkError: ({ state }) => state.err || null,
        },
      ],
      terminal: {
        stabilityTicks: 2,
        commit({ state, addEffect, emitFact }) {
          addEffect(`${dirId}_${state.obj.id}`);
          emitFact(`${dirId}_completed`, { pos: state.obj.pos.toArray().map((v) => Number(v.toFixed(3))) });
        },
      },
    });
  }

  // C12: `rotate_joint`
  registry.register({
    id: 'rotate_joint',
    category: 'manipulation',
    zh: 'C12：铰链—抓握—手部闭环操控（接触有效才推进关节，遇阻或失联立即停止）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis'],
    resources: (args, { world }) => {
      const obj = world.getObject(args.object || 'window_01');
      const h = args.hand && args.hand !== 'auto' ? args.hand : (obj?.holderHand || world.actor.selectedManipulationHand || 'R');
      return [`arm.${h}`, `hand.${h}`, `object.${args.object || 'window_01'}`, { id: 'torso', mode: 'shared' }];
    },
    cancelPolicy: 'immediate_safe',
    timeout: 8.0,
    preconditions({ world, args, state }) {
      const obj = world.getObject(args.object || 'window_01');
      if (!obj || !obj.joint) return { ok: false, reason: 'joint_object_not_found' };
      const hand = (args.hand && args.hand !== 'auto') ? args.hand : (obj.holderHand || 'R');
      const affId = args.affordance || 'handle';
      if (!world.contacts.isContactEstablished(hand, obj.id, affId)) {
        return { ok: false, reason: 'grasp_not_established' };
      }
      state.obj = obj;
      state.hand = hand;
      state.aff = obj.affordances[affId];
      state.targetQ = args.targetQ ?? obj.joint.qClosed ?? 0.0;
      state.angularSpeed = clamp(args.angularSpeed ?? 1.15, 0.25, 2.2);
      state.movedAny = false;
      return { ok: true };
    },
    breakdowns: [
      {
        id: 'B1_closed_loop_joint_sweep',
        label: '中割1：小步推进铰链角 → 刷新把手世界变换 → 臂躯跟随与接触校验',
        nominalDur: 1.1,
        minDur: 0.1,
        maxDur: 6.5,
        timeoutReason: 'joint_timeout',
        drive({ world, P, contacts, state, addEffect, emitFact }, _u, dt) {
          if (!contacts.isContactEstablished(state.hand, state.obj.id, state.aff.id)) {
            state.loopError = 'contact_lost';
            return;
          }

          const stepRes = state.obj.stepJointToward(state.targetQ, state.angularSpeed * dt);
          if (stepRes.moved && !state.movedAny) {
            state.movedAny = true;
            addEffect('window_partially_rotated');
            emitFact('joint_moving', { object: state.obj.id, q: Number(stepRes.q.toFixed(4)) });
          }
          if (stepRes.blocked) {
            state.loopError = stepRes.reason || 'joint_blocked';
          }

          const anchor = state.obj.getAffordanceWorld(state.aff.id);
          world.debug.setTargetAnchor(anchor.pos);
          const corr = contacts.updateCorrection(state.hand, anchor.pos, 'grasp', true);
          const h = P[state.hand];
          h.pos.copy(anchor.pos).add(corr);
          orientHandForGrasp(h, state.hand, world, anchor.pos, state.aff.grasp, anchor.normal);
          h.grip = 'mug';
          h.hl = 0.04;

          const sh = world.rig.nb((state.hand === 'L' ? 'left' : 'right') + 'UpperArm').getWorldPosition(new V3());
          const d = sh.distanceTo(anchor.pos);
          if (d > 0.26) {
            const assist = clamp((d - 0.26) / 0.15, 0, 1);
            const sgn = state.hand === 'L' ? 1 : -1;
            P.lean.x += 0.28 * assist;
            P.lean.y += 0.14 * sgn * assist;
            if (state.hand === 'R') P.shR.y += 0.22 * assist;
            else P.shL.y += 0.22 * assist;
          }
          P.gaze.copy(anchor.pos);
        },
        checkError({ world, contacts, state }) {
          const rec = contacts.evaluateContact({
            hand: state.hand,
            object: state.obj,
            affordance: state.aff,
            tick: world.tick,
            simTime: world.simTime,
          });
          if (rec.lost) return 'contact_lost';
          if (state.loopError) return state.loopError;
          return null;
        },
        guard({ state }) {
          return Math.abs(state.obj.joint.q - state.targetQ) <= (1.8 * Math.PI) / 180;
        },
      },
    ],
    terminal: {
      stabilityTicks: 4,
      predicate({ state }) {
        return Math.abs(state.obj.joint.q - state.targetQ) <= (2.0 * Math.PI) / 180;
      },
      commit({ state, addEffect, emitFact }) {
        addEffect(`joint_rotated_${state.obj.id}`);
        emitFact('joint_target_reached', {
          object: state.obj.id,
          q: Number(state.obj.joint.q.toFixed(4)),
        });
      },
    },
  });

  // Case D1: `drag_slider`
  registry.register({
    id: 'drag_slider',
    category: 'manipulation',
    zh: '沿滑轨闭环拖动滑块（仅当实测捏握接触有效时才由真实指尖投影更新滑块值）',
    capabilities: ['armsAndWrists', 'handsAndFingers'],
    resources: (args, { world }) => {
      const obj = world.getObject(args.object || 'slider_01');
      const h = args.hand || obj?.holderHand || 'R';
      return [`arm.${h}`, `hand.${h}`, `object.${args.object || 'slider_01'}`, { id: 'torso', mode: 'shared' }];
    },
    cancelPolicy: 'immediate_safe',
    timeout: 6.0,
    validateArgs(args) {
      const errs = [];
      if (typeof args.targetValue !== 'number' || Number.isNaN(args.targetValue)) {
        errs.push('targetValue 必须是数值');
      } else if (args.strict !== false && (args.targetValue < 0 || args.targetValue > 1)) {
        errs.push(`targetValue (${args.targetValue}) 超出合法范围 [0, 1]`);
      }
      return errs;
    },
    preconditions({ world, args, state }) {
      const obj = world.getObject(args.object || 'slider_01');
      if (!obj) return { ok: false, reason: 'slider_not_found' };
      if (args.targetValue < 0 || args.targetValue > 1) {
        if (args.clampOutOfRange) {
          state.goalVal = clamp(args.targetValue, 0, 1);
        } else {
          return { ok: false, reason: 'slider_value_out_of_bounds' };
        }
      } else {
        state.goalVal = args.targetValue;
      }
      const hand = args.hand || obj.holderHand || 'R';
      if (!world.contacts.isContactEstablished(hand, obj.id, 'knob')) {
        return { ok: false, reason: 'slider_not_grasped' };
      }
      state.obj = obj;
      state.hand = hand;
      state.aff = obj.affordances.knob;
      state.startVal = obj.value;
      obj.group.visible = true;
      return { ok: true };
    },
    breakdowns: [
      {
        id: 'B1_closed_loop_drag',
        label: '中割1：指尖引导沿轨道平移，实测捏握投影实时驱动滑块数值',
        nominalDur: 1.05,
        minDur: 0.35,
        maxDur: 3.5,
        timeoutReason: 'slider_drag_timeout',
        onEnter({ emitCue, state }) {
          emitCue('drag', { from: Number(state.startVal.toFixed(3)), to: state.goalVal });
        },
        drive({ world, P, contacts, state }, u) {
          const desiredVal = mix(state.startVal, state.goalVal, ease.io(u));
          const railPt = state.obj.pointAt(desiredVal);
          world.debug.setTargetAnchor(railPt);

          const corr = contacts.updateCorrection(state.hand, railPt, 'pinch', true);
          const h = P[state.hand];
          h.pos.copy(railPt).add(corr);
          orientHandForGrasp(h, state.hand, world, railPt, 'pinch');
          h.grip = 'pinch';
          h.hl = 0.042;
          const sgn = state.hand === 'L' ? 1 : -1;
          const pelvis = world.rig.nb('hips').getWorldPosition(new V3());
          const dPelvis = Math.hypot(railPt.x - pelvis.x, railPt.z - pelvis.z);
          if (dPelvis > 0.34) {
            const assist = clamp((dPelvis - 0.34) / 0.22, 0, 1);
            P.lean.x += 0.36 * assist;
            P.lean.y += 0.12 * sgn * assist;
            P.lean.z += -0.15 * sgn * assist;
            if (!world.legIk.enabled) P.hip.y += 0.05 * assist;
            if (state.hand === 'R') P.shR.y += 0.22 * assist;
            else P.shL.y += 0.22 * assist;
          } else {
            P.lean.x += 0.14;
          }
          P.gaze.copy(railPt);
        },
        checkError({ world, rig, contacts, state, addEffect }) {
          const rec = contacts.evaluateContact({
            hand: state.hand,
            object: state.obj,
            affordance: state.aff,
            tick: world.tick,
            simTime: world.simTime,
          });
          if (rec.lost || !rec.established) {
            return 'contact_lost';
          }
          const actualPinch = measureHandEffectorWorld(rig, state.hand, 'pinch');
          const prev = state.obj.value;
          const next = state.obj.driveFromWorldPoint(actualPinch);
          if (Math.abs(next - prev) > 1e-3) addEffect('slider_adjusted');
          return null;
        },
        guard({ state }) {
          return Math.abs(state.obj.value - state.goalVal) <= 0.018;
        },
      },
    ],
    terminal: {
      stabilityTicks: 3,
      predicate: ({ state }) => Math.abs(state.obj.value - state.goalVal) <= 0.02,
      commit({ state, addEffect, emitFact }) {
        addEffect('slider_target_reached');
        emitFact('slider_committed', {
          value: Number(state.obj.value.toFixed(3)),
          target: state.goalVal,
        });
      },
    },
  });

  // C13: `release`
  registry.register({
    id: 'release',
    category: 'manipulation',
    zh: 'C13：松手释放（手指张开卸力 → 法向安全退离 → 回归姿态基态）',
    capabilities: ['armsAndWrists', 'handsAndFingers'],
    resources: (args, { world }) => {
      const obj = args.object ? world.getObject(args.object) : null;
      const h = (args.hand && args.hand !== 'auto') ? args.hand : (obj?.holderHand || world.actor.selectedManipulationHand || 'R');
      const res = [`arm.${h}`, `hand.${h}`];
      if (args.object) res.push(`object.${args.object}`);
      return res;
    },
    cancelPolicy: 'immediate_safe',
    timeout: 2.5,
    onEntry({ world, P, args, state, emitCue }) {
      const obj = args.object ? world.getObject(args.object) : null;
      const hand = (args.hand && args.hand !== 'auto')
        ? args.hand
        : (obj?.holderHand || (world.actor.held.R && world.actor.held.R !== 'pen_01' ? 'R' : 'L'));
      state.hand = hand;
      state.obj = obj || (world.actor.held[hand] ? world.getObject(world.actor.held[hand]) : null);
      state.from = P[hand].pos.clone();
      const affId = args.affordance || (state.obj ? Object.keys(state.obj.affordances)[0] : null);
      const anchor = (state.obj && affId) ? state.obj.getAffordanceWorld(affId) : { pos: state.from, normal: new V3(0, 1, 0) };
      state.retractPt = state.from.clone().addScaledVector(anchor.normal, 0.065).add(new V3(0, 0.025, 0));

      if (state.obj && state.obj.holderHand === hand) state.obj.holderHand = null;
      if (world.actor.held[hand] && world.actor.held[hand] !== 'pen_01') world.actor.held[hand] = null;
      world.contacts.releaseContact(hand, state.obj?.id || null, world.simTime);
      world.actor.handOverrides[hand] = null;
      world.debug.setTargetAnchor(null);
      emitCue('release', { hand, object: state.obj?.id || null });
    },
    breakdowns: [
      {
        id: 'B1_open_and_retract',
        label: '中割1：手指张开脱离接触并沿法向后撤防刮擦',
        nominalDur: 0.26,
        minDur: 0.22,
        drive({ P, state }, u) {
          const h = P[state.hand];
          h.pos.lerpVectors(state.from, state.retractPt, ease.out(u));
          h.grip = 'relaxed';
          h.grip2 = null;
          h.gmix = 0;
          h.hl = 0.08;
        },
      },
      {
        id: 'B2_blend_to_rest',
        label: '中割2：平滑回落至当前身体姿态的自然手臂位',
        nominalDur: 0.34,
        minDur: 0.28,
        drive({ P, state }, u) {
          const h = P[state.hand];
          const restPos = h.pos.clone();
          h.pos.lerpVectors(state.retractPt, restPos, ease.io(u));
          h.grip = 'relaxed';
          h.hl = 0.11;
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      predicate({ state }) {
        return !state.obj || state.obj.holderHand !== state.hand;
      },
      commit({ state, emitFact }) {
        emitFact('released', { hand: state.hand, object: state.obj?.id || null });
      },
    },
  });

  // Composite C09–C14 `close_hinged_panel` with bounded re-grasp recovery
  registry.register({
    id: 'close_hinged_panel',
    category: 'manipulation',
    zh: 'C09–C14：铰链窗完整闭环关闭（检查→接近→抓握→旋转→松手→核验，支持有界重抓）',
    capabilities: ['armsAndWrists', 'handsAndFingers', 'spineAndPelvis'],
    resources: (args) => [`object.${args.object || 'window_01'}`, 'arm.L', 'arm.R', 'hand.L', 'hand.R', { id: 'torso', mode: 'shared' }],
    cancelPolicy: 'immediate_safe',
    timeout: 14.0,
    preconditions({ world, bodyProfile, args, state }) {
      const win = world.getObject(args.object || 'window_01');
      if (!win || !win.joint) return { ok: false, reason: 'window_not_found' };
      if (win.isClosed()) return { ok: true, alreadySatisfied: true };
      if (win.joint.locked) return { ok: false, reason: 'joint_locked' };

      const pick = chooseBestHandForTarget(world, win, args.hand || 'auto');
      if (!pick.ok) return pick;

      const anchor = win.getAffordanceWorld('handle');
      const sh = world.rig.nb((pick.hand === 'L' ? 'left' : 'right') + 'UpperArm').getWorldPosition(new V3());
      if (sh.distanceTo(anchor.pos) > bodyProfile.dimensions.maxFunctionalArmReachM + 0.185) {
        return { ok: false, reason: 'unreachable' };
      }

      state.win = win;
      state.hand = pick.hand;
      state.maxRetries = clamp(args.max_retries ?? 1, 0, 2);
      state.retriesUsed = 0;
      state.stage = 'C09_inspect';
      state.stageT = 0;
      state.movedAny = false;
      return { ok: true };
    },
    onEntry({ world, P, state, emitFact }) {
      world.actor.handOverrides[state.hand] = null;
      state.fromPos = P[state.hand].pos.clone();
      emitFact('C09_reach_inspected', { hand: state.hand, initialQ: Number(state.win.joint.q.toFixed(4)) });
      state.stage = 'C10_reach';
    },
    breakdowns: [
      {
        id: 'C10_to_C14_closed_loop',
        label: 'C10接近 → C11抓握 → C12闭环关窗 → C13松手 → C14核验',
        nominalDur: 2.6,
        minDur: 0.4,
        maxDur: 12.0,
        timeoutReason: 'close_panel_timeout',
        drive({ world, P, contacts, state, addEffect, emitFact, emitCue }, _u, dt) {
          state.stageT += dt;
          const win = state.win;
          const anchor = win.getAffordanceWorld('handle');
          const h = P[state.hand];

          const applyTorsoAssist = (dist) => {
            if (dist > 0.27) {
              const assist = clamp((dist - 0.27) / 0.14, 0, 1);
              P.lean.x += 0.21 * assist + (state.retriesUsed > 0 ? 0.04 : 0);
              if (state.hand === 'R') P.shR.y += 0.20 * assist;
              else P.shL.y += 0.20 * assist;
            }
          };
          const sh = world.rig.nb((state.hand === 'L' ? 'left' : 'right') + 'UpperArm').getWorldPosition(new V3());
          const shDist = sh.distanceTo(anchor.pos);

          if (state.stage === 'C10_reach') {
            world.debug.setTargetAnchor(anchor.pos);
            const pre = anchor.pos.clone().addScaledVector(anchor.normal, 0.030);
            const k = ease.reach(clamp(state.stageT / 0.36, 0, 1));
            h.pos.lerpVectors(state.fromPos, pre, k);
            h.pos.y += Math.sin(Math.PI * k) * 0.028;
            orientHandForGrasp(h, state.hand, world, anchor.pos, 'cylindrical', anchor.normal);
            h.grip = 'loose';
            h.hl = 0.065;
            applyTorsoAssist(shDist);
            P.gaze.copy(anchor.pos);
          } else if (state.stage === 'C11_grasp') {
            world.debug.setTargetAnchor(anchor.pos);
            const corr = contacts.updateCorrection(state.hand, anchor.pos, 'grasp', state.stageT > 0.06);
            const k = ease.io(clamp(state.stageT / 0.24, 0, 1));
            const pre = anchor.pos.clone().addScaledVector(anchor.normal, 0.025);
            h.pos.lerpVectors(pre, anchor.pos, k).add(corr);
            orientHandForGrasp(h, state.hand, world, anchor.pos, 'cylindrical', anchor.normal);
            h.grip = 'mug';
            h.hl = 0.045;
            applyTorsoAssist(shDist);
            P.gaze.copy(anchor.pos);
          } else if (state.stage === 'C12_rotate') {
            if (contacts.isContactEstablished(state.hand, win.id, 'handle')) {
              const stepRes = win.stepJointToward(win.joint.qClosed, 1.15 * dt);
              if (stepRes.moved && !state.movedAny) {
                state.movedAny = true;
                addEffect('window_partially_rotated');
                emitFact('C12_joint_moving', { q: Number(stepRes.q.toFixed(4)) });
              }
              if (stepRes.blocked) {
                state.pendingFailure = stepRes.reason || 'joint_blocked';
                state.retractFrom = h.pos.clone();
                state.retractTo = h.pos.clone().addScaledVector(anchor.normal, 0.065);
                win.holderHand = null;
                world.actor.held[state.hand] = null;
                contacts.releaseContact(state.hand, win.id, world.simTime);
                emitCue('release', { hand: state.hand, object: win.id });
                emitFact('C13_released_on_block', { q: Number(win.joint.q.toFixed(4)), reason: state.pendingFailure });
                state.stage = 'C13_release';
                state.stageT = 0;
                return;
              }
            }
            const newAnchor = win.getAffordanceWorld('handle');
            world.debug.setTargetAnchor(newAnchor.pos);
            const corr = contacts.updateCorrection(state.hand, newAnchor.pos, 'grasp', true);
            h.pos.copy(newAnchor.pos).add(corr);
            orientHandForGrasp(h, state.hand, world, newAnchor.pos, 'cylindrical', newAnchor.normal);
            h.grip = 'mug';
            h.hl = 0.04;
            applyTorsoAssist(sh.distanceTo(newAnchor.pos));
            P.gaze.copy(newAnchor.pos);
          } else if (state.stage === 'C13_release') {
            world.debug.setTargetAnchor(null);
            const k = ease.io(clamp(state.stageT / 0.42, 0, 1));
            const baseRest = h.pos.clone();
            if (k < 0.45) {
              h.pos.lerpVectors(state.retractFrom, state.retractTo, ease.out(k / 0.45));
            } else {
              h.pos.lerpVectors(state.retractTo, baseRest, ease.io((k - 0.45) / 0.55));
            }
            h.grip = 'relaxed';
            h.hl = 0.09;
          }
        },
        checkError({ world, rig, contacts, state, args, emitFact, emitCue }) {
          const win = state.win;
          const aff = win.affordances.handle;
          const anchor = win.getAffordanceWorld('handle');

          if (state.stage === 'C10_reach') {
            const eff = measureHandEffectorWorld(rig, state.hand, 'grasp');
            if (eff.distanceTo(anchor.pos) <= 0.065 || state.stageT >= 0.40) {
              if (eff.distanceTo(anchor.pos) > 0.14) return 'unreachable';
              emitFact('C10_reach_aligned', { hand: state.hand });
              state.stage = 'C11_grasp';
              state.stageT = 0;
            }
            return null;
          }

          if (state.stage === 'C11_grasp') {
            const rec = contacts.evaluateContact({
              hand: state.hand,
              object: win,
              affordance: aff,
              tick: world.tick,
              simTime: world.simTime,
            });
            if (rec.established) {
              win.holderHand = state.hand;
              world.actor.held[state.hand] = win.id;
              emitCue('grip', { hand: state.hand, object: win.id });
              emitFact('C11_grasp_established', { hand: state.hand, posErrorM: Number(rec.posErrorM.toFixed(4)) });
              state.stage = 'C12_rotate';
              state.stageT = 0;
              return null;
            }
            if (state.stageT > 1.25) return 'contact_timeout';
            return null;
          }

          if (state.stage === 'C12_rotate') {
            const rec = contacts.evaluateContact({
              hand: state.hand,
              object: win,
              affordance: aff,
              tick: world.tick,
              simTime: world.simTime,
            });
            if (rec.lost) {
              win.holderHand = null;
              world.actor.held[state.hand] = null;
              contacts.releaseContact(state.hand, win.id, world.simTime);
              emitFact('contact_lost_mid_rotation', { qAtLoss: Number(win.joint.q.toFixed(4)), retriesUsed: state.retriesUsed });

              if (state.retriesUsed < state.maxRetries) {
                state.retriesUsed++;
                if (args.recoverTransientLoss) contacts.clearFaults();
                state.fromPos = rig.nb((state.hand === 'L' ? 'left' : 'right') + 'Hand').getWorldPosition(new V3());
                state.stage = 'C10_reach';
                state.stageT = 0;
                emitFact('bounded_regrasp_retry', { attempt: state.retriesUsed });
                return null;
              }
              return 'contact_lost';
            }

            if (win.isClosed((1.8 * Math.PI) / 180)) {
              state.retractFrom = anchor.pos.clone();
              state.retractTo = anchor.pos.clone().addScaledVector(anchor.normal, 0.065);
              win.holderHand = null;
              world.actor.held[state.hand] = null;
              contacts.releaseContact(state.hand, win.id, world.simTime);
              emitCue('release', { hand: state.hand, object: win.id });
              emitFact('C13_released', { hand: state.hand });
              state.stage = 'C13_release';
              state.stageT = 0;
            }
            return null;
          }

          if (state.stage === 'C13_release') {
            if (state.stageT >= 0.44) {
              if (state.pendingFailure) return state.pendingFailure;
              state.stage = 'C14_verify';
            }
            return null;
          }

          return null;
        },
        guard({ state }) {
          return state.stage === 'C14_verify';
        },
      },
    ],
    terminal: {
      stabilityTicks: 6,
      predicate({ state }) {
        return state.win.isClosed((2.0 * Math.PI) / 180) && state.win.holderHand == null;
      },
      commit({ state, addEffect, emitFact }) {
        addEffect('window_closed');
        emitFact('C14_window_verified_closed', {
          windowAngleRad: Number(state.win.joint.q.toFixed(4)),
          retriesUsed: state.retriesUsed,
        });
      },
    },
    cleanup({ world, contacts, state }) {
      if (state.win && state.win.holderHand === state.hand) state.win.holderHand = null;
      if (state.hand) {
        if (world.actor.held[state.hand] === state.win?.id) world.actor.held[state.hand] = null;
        contacts.releaseContact(state.hand, state.win?.id, world.simTime);
        world.actor.handOverrides[state.hand] = null;
      }
      world.debug.setTargetAnchor(null);
    },
  });
}
