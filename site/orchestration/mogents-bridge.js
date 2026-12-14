// First-Class Mogents Embodied Turn, Proprioceptive Telemetry & Literalized-Omen Bridge
// (`site/orchestration/mogents-bridge.js`).
// Connects `Vinnish-A/Mogents` (`motions_v2_plan` + `proprioception` + 16-effector `scheduled_effectors`)
// directly to Motions Phase 3 continuous flow executor, EyeStateController, HorrorController, and 3D room props.

import { compilePlanInput } from './dsl.js';
import { compileParallelBreakdownPlan } from './parallel-decomposer.js';
import { buildRequestedActionPlan, getRequestedActionSpecOrFallback } from '../plans/requested-actions-catalog.js';

export const MOGENTS_3D_EFFECTORS = Object.freeze([
  'lamp_cold_out',
  'lamp_tungsten_red',
  'curtain_cloth_press',
  'curtain_peek_hand',
  'monitor_flash_text',
  'mic_ghost_meter',
  'cocoa_steam_stop',
  'momo_smile_eye_desync',
  'momo_pen_hard_freeze',
  'momo_face_scan_tear',
  'qbox_pencil_inscribe',
]);

export const MOGENTS_BROWSER_EFFECTORS = Object.freeze([
  'ui_coin_josspaper',
  'ui_board_memorial',
  'audio_delayed_knock',
  'chat_sync_parrot_retract',
  'input_ghost_echo',
  'yinqi_page_burn',
  'yinqi_talisman_copy',
]);

const DANMAKU_MOOD_TO_TONE = {
  warm: 'warm',
  shy: 'warm',
  amused: 'warm',
  curious: 'curious',
  startle: 'surprised',
  surprised: 'surprised',
  calm: 'aloof',
  focus: 'aloof',
  concerned: 'aloof',
  ignore: 'aloof',
  aloof: 'aloof',
};

const CLIP_ALIAS_MAP = {
  sip_cocoa: 'sip',
  sip_cup: 'sip',
  tip_pen_holder: 'tease_tip_pen_holder',
  knock_pen_holder: 'act1_return_knock_holder_spill',
  wait_catch_pen: 'hold_hands_out_wait_and_catch',
  pick_pens_one_by_one: 'upright_holder_pick_one_by_one',
  uncaught_pen_blackout: 'uncaught_pen_fade_to_blackout',
  startle_knock_holder: 'startle_knock_holder_scramble',
  cold_snatch_pen: 'reconnect_cold_snatch_insert',
  fake_drop_pen: 'provoke_fake_drop_pen_refuse',
  tap_fingers_2tier: 'tap_fingers_desk_2tier',
  push_cup2: 'tablemate_closeup_push_cup2',
  day1031_freeze: 'day1031_hard_freeze_12s_stare',
  taunt_chuckle: 'taunt_lonely_chuckle',
  smirk_iris_lock: 'smirk_freeze_iris_lock',
  patronizing_pen: 'patronizing_retrieve_pen',
  qbox_brush_off: 'qbox_casual_brush_off',
  qbox_lean_bite: 'qbox_boundary_lean_bite',
  vod_dm_erase: 'vod_dm_intercept_erase',
  call_out_regular: 'soft_call_out_regular',
  tablemate_evasion: 'tablemate_evasion_3tier',
  ib_crawl_demand_pen: 'ib_blackout_crawl_demand_pen',
  ib_crawl_lunge_snatch: 'ib_crawl_lunge_snatch_blackout',
  ib_brace_frame_exit: 'ib_spot_escape_brace_frame_exit',
  wraith_stalk: 'horror_wraith_stalk',
  w01_horror_wraith_stalk_4beat: 'horror_wraith_stalk',
};

const CURTAIN_LAYER_MAP = {
  layer_1: { mode: 'cloth_press', intensity: 0.88, duration: 1.05 },
  layer_2: { mode: 'slit_peek', intensity: 0.96, duration: 1.15 },
  layer_3: { mode: 'both', intensity: 1.05, duration: 1.3 },
};

function normalizeMogentsStep(step) {
  if (!step) return [];
  if (typeof step === 'string') {
    const trimmed = step.trim();
    const m = trimmed.match(/^([a-zA-Z0-9_]+)(?:\((.*)\))?$/);
    if (!m) return [step];
    const [, fn, rawArgs = ''] = m;
    const parts = rawArgs.split(',').map((s) => s.trim()).filter(Boolean);

    if (fn === 'horror_state' || fn === 'horror') {
      const mode = parts[0] || 'subtle_mismatch';
      const numSecond = Number(parts[1]);
      const dur = Number.isFinite(numSecond) ? Math.max(0.2, Math.min(5.0, numSecond)) : 0.65;
      if (mode === 'freeze_pen' || mode === 'pen_stop') {
        return [
          { do: 'pause_activity' },
          { do: 'look_at', target: 'camera' },
          { do: 'horror_state', mode: 'subtle_mismatch', duration: dur },
        ];
      }
      return [{ do: 'horror_state', mode, duration: dur }];
    }

    if (fn === 'react_danmaku' || fn === 'danmaku') {
      const mood = parts[0] || 'calm';
      if (mood === 'ignore') {
        return [{ do: 'write', duration: 0.55 }];
      }
      const tone = DANMAKU_MOOD_TO_TONE[mood] || 'aloof';
      return [{ do: 'react_danmaku', tone }];
    }

    if (fn === 'curtain_anomaly' || fn === 'curtain') {
      const arg0 = parts[0] || 'slit_peek';
      if (CURTAIN_LAYER_MAP[arg0]) {
        return [{ do: 'curtain_anomaly', ...CURTAIN_LAYER_MAP[arg0] }];
      }
      return [step];
    }

    if (fn === 'play_clip' || fn === 'clip') {
      const rawClip = parts[0] || 'write_listen_briefly';
      const mapped = CLIP_ALIAS_MAP[rawClip] || rawClip;
      return [{ do: 'play_clip', clip: mapped }];
    }
  }
  return [step];
}

function attachModulatedMeta(compiled, mogentsPlan) {
  if (!compiled || typeof compiled !== 'object') return compiled;
  if (mogentsPlan.dynamics && typeof mogentsPlan.dynamics === 'object') {
    compiled.dynamics = { ...(compiled.dynamics || {}), ...mogentsPlan.dynamics };
  }
  if (mogentsPlan.twisted_perfunctory) {
    compiled.twistedPerfunctory = true;
    compiled.variant = 'anomaly';
  }
  return compiled;
}

export function translateMogentsPlan(mogentsPlan = {}) {
  if (!mogentsPlan || typeof mogentsPlan !== 'object') return null;
  const skipLearn = Boolean(mogentsPlan.skip_monitor_learn);

  // Priority 1: Small-Model Breakdown Decomposition (`decomposed_action`: watch decomposed steps -> 5-channel parallel execution!)
  if (mogentsPlan.decomposed_action && Array.isArray(mogentsPlan.decomposed_action.breakdowns)) {
    const da = { ...mogentsPlan.decomposed_action };
    if (skipLearn || da.learn_first === false) {
      da.learnFirst = false;
      da.learn_first = false;
    }
    const rawPlan = compileParallelBreakdownPlan(da, {
      variant: da.variant || (mogentsPlan.eye_state === 'anomaly' ? 'anomaly' : 'normal'),
    });
    return attachModulatedMeta(compilePlanInput(rawPlan), mogentsPlan);
  }
  if (mogentsPlan.requested_action) {
    const req = typeof mogentsPlan.requested_action === 'string'
      ? { id: mogentsPlan.requested_action }
      : mogentsPlan.requested_action;
    const spec = getRequestedActionSpecOrFallback(req.id || req.code || req.skillId || req.skill_id);
    if (spec) {
      const reqSkip = skipLearn || Boolean(req.skip_monitor_learn) || req.learn_first === false;
      const rawPlan = buildRequestedActionPlan(spec, {
        variant: req.variant || (mogentsPlan.eye_state === 'anomaly' ? 'anomaly' : 'normal'),
        extraArgs: req.args || {},
        skipLearn: reqSkip,
      });
      if (!spec.leaveChair && mogentsPlan.fixture === 'desk_stream') {
        rawPlan.fixture = 'desk_stream';
      }
      return attachModulatedMeta(compilePlanInput(rawPlan), mogentsPlan);
    }
  }
  if (mogentsPlan.root) return attachModulatedMeta(compilePlanInput(mogentsPlan), mogentsPlan);

  const rawSteps = Array.isArray(mogentsPlan.steps) ? mogentsPlan.steps : ['write(0.8)'];
  const normalizedSteps = rawSteps.flatMap(normalizeMogentsStep);
  if (normalizedSteps.length === 0) normalizedSteps.push({ do: 'write', duration: 0.8 });

  return attachModulatedMeta(
    compilePlanInput({
      id: mogentsPlan.id || 'mogents_turn_flow',
      version: 2,
      fixture: mogentsPlan.fixture || 'desk_stream',
      flow: mogentsPlan.flow !== false,
      overlap: typeof mogentsPlan.overlap === 'number' ? mogentsPlan.overlap : 0.22,
      dynamics: mogentsPlan.dynamics ? { ...mogentsPlan.dynamics } : undefined,
      steps: normalizedSteps,
    }),
    mogentsPlan,
  );
}

export function createMogentsBridge(sceneCtrl, opts = {}) {
  let simClock = 0;
  let seqId = 1;
  let onBrowserEffector = opts.onBrowserEffector || null;
  let onEffectorTriggered = opts.onEffectorTriggered || null;

  const pendingQueue = [];
  const activeRestores = new Map();
  const history = [];
  const suppressedIdleGroups = new Set();
  const executedActionCounts = new Map();
  const recentClips = [];
  let penFreezeActive = false;
  let lastInterrupted = null;
  let currentActivityStart = 0;
  let trackedClipName = 'write';

  function recordExecutedClip(name) {
    if (!name) return;
    recentClips.push(name);
    if (recentClips.length > 6) recentClips.shift();
  }

  function scheduleRestore(key, durationSec, restoreFn) {
    activeRestores.set(key, {
      key,
      dueAt: simClock + Math.max(0.05, durationSec),
      restoreFn,
    });
  }

  function clearRestore(key) {
    activeRestores.delete(key);
  }

  function triggerEffector(effectorId, effOpts = {}) {
    const durationSec = typeof effOpts.durationSec === 'number' ? effOpts.durationSec : null;
    const record = {
      id: `eff_${seqId++}`,
      effectorId,
      atSimTime: Number(simClock.toFixed(3)),
      soundId: effOpts.sound_id || effOpts.soundId || 'none',
      layer: effOpts.layer || (MOGENTS_BROWSER_EFFECTORS.includes(effectorId) ? 'browser_ui' : 'room_3d'),
    };
    history.push(record);
    if (history.length > 40) history.shift();

    switch (effectorId) {
      case 'lamp_cold_out': {
        sceneCtrl.setLampOmen?.('cold_out');
        scheduleRestore('lamp', durationSec ?? 8.5, () => sceneCtrl.setLampOmen?.('normal'));
        break;
      }
      case 'lamp_tungsten_red': {
        sceneCtrl.setLampOmen?.('tungsten_red');
        scheduleRestore('lamp', durationSec ?? 7.5, () => sceneCtrl.setLampOmen?.('normal'));
        break;
      }
      case 'curtain_cloth_press': {
        sceneCtrl.setCurtainHorror?.('cloth_press', effOpts.intensity ?? 0.96);
        scheduleRestore('curtain', durationSec ?? 6.5, () => sceneCtrl.setCurtainHorror?.('none', 0));
        break;
      }
      case 'curtain_peek_hand': {
        sceneCtrl.setCurtainHorror?.('slit_peek', effOpts.intensity ?? 1.0);
        scheduleRestore('curtain', durationSec ?? 5.5, () => sceneCtrl.setCurtainHorror?.('none', 0));
        break;
      }
      case 'monitor_flash_text': {
        const flashText = effOpts.text || effOpts.literal_hook || '我知道你在复制什么';
        sceneCtrl.setMonitorOmen?.('flash_text', flashText);
        scheduleRestore('monitor', durationSec ?? 3.6, () => sceneCtrl.setMonitorOmen?.('normal', ''));
        break;
      }
      case 'mic_ghost_meter': {
        sceneCtrl.setMicGhostOmen?.(true);
        scheduleRestore('mic', durationSec ?? 4.8, () => sceneCtrl.setMicGhostOmen?.(false));
        break;
      }
      case 'cocoa_steam_stop': {
        sceneCtrl.setCocoaSteam?.(false);
        scheduleRestore('cocoa_steam', durationSec ?? 10.0, () => sceneCtrl.setCocoaSteam?.(true));
        break;
      }
      case 'momo_smile_eye_desync': {
        sceneCtrl.setEyeState?.({ mode: 'anomaly', intensity: 0.92, detachedSmile: true });
        sceneCtrl.setHorrorMode?.('subtle_mismatch', { intensity: 0.88, blackout: false });
        scheduleRestore('momo_face', durationSec ?? 4.5, () => {
          sceneCtrl.setHorrorMode?.('none', { intensity: 0.85, blackout: false });
          sceneCtrl.setEyeState?.({ mode: 'daily', intensity: 0.75, detachedSmile: false });
        });
        break;
      }
      case 'momo_pen_hard_freeze': {
        penFreezeActive = true;
        if (sceneCtrl.rig) sceneCtrl.rig.frozen = true;
        sceneCtrl.setEyeState?.({ mode: 'gaze', intensity: 0.9, detachedSmile: false });
        scheduleRestore('pen_freeze', durationSec ?? 4.0, () => {
          penFreezeActive = false;
          if (sceneCtrl.rig) sceneCtrl.rig.frozen = false;
          sceneCtrl.setEyeState?.({ mode: 'daily', intensity: 0.75, detachedSmile: false });
        });
        break;
      }
      case 'momo_face_scan_tear': {
        sceneCtrl.setHorrorMode?.('tracking_glitch', { intensity: 0.96, blackout: false });
        scheduleRestore('momo_tear', durationSec ?? 0.48, () => {
          sceneCtrl.setHorrorMode?.('none', { intensity: 0.85, blackout: false });
        });
        break;
      }
      case 'qbox_pencil_inscribe': {
        if (sceneCtrl.executor && sceneCtrl.world) {
          const plan = compilePlanInput({
            id: 'mogents_qbox_inscribe',
            fixture: 'desk_stream',
            flow: true,
            steps: ['write(1.25)'],
          });
          sceneCtrl.executor.startPlan(plan, { smoothEntry: true });
          sceneCtrl.setOrchestrationLoopActive?.(true);
        }
        break;
      }
      default: {
        if (typeof onBrowserEffector === 'function') {
          onBrowserEffector({ effectorId, ...effOpts, atSimTime: record.atSimTime });
        }
        break;
      }
    }

    if (typeof onEffectorTriggered === 'function') {
      onEffectorTriggered(record);
    }
    sceneCtrl.render?.();
    return record;
  }

  function queueScheduledEffectors(effectors = [], contextText = '') {
    const queued = [];
    for (const item of effectors) {
      if (!item || !item.effector_id) continue;
      const delaySec = Math.max(0, Number(item.delay_sec ?? item.delaySec ?? 0));
      if (delaySec <= 0.01) {
        queued.push(triggerEffector(item.effector_id, { ...item, text: item.text || contextText }));
      } else {
        const entry = {
          queueId: `q_${seqId++}`,
          effectorId: item.effector_id,
          dueAt: simClock + delaySec,
          opts: { ...item, text: item.text || contextText },
        };
        pendingQueue.push(entry);
        queued.push({ queued: true, effectorId: entry.effectorId, delaySec });
      }
    }
    return queued;
  }

  function applyTurn(turnPayload = {}, runOpts = {}) {
    const core = turnPayload.mogents || turnPayload;
    const v2Plan = turnPayload.motions_v2_plan || core.motions_v2_plan || null;
    const effectors = turnPayload.scheduled_effectors || core.scheduled_effectors || [];

    // Capture preempted in-flight motion before overriding it so proprioception reflects real mid-action interruption!
    const curRun = sceneCtrl.executor?.currentRun;
    if (curRun && !curRun.settled && curRun.tick > 1) {
      const activeSkills = [...(curRun.activeSkills || [])]
        .map((sk) => sk.skill?.id || sk.spec?.id)
        .filter(Boolean);
      lastInterrupted = {
        clip: activeSkills[0] || curRun.planId,
        planId: curRun.planId,
        simTimeSec: Number(curRun.simTime.toFixed(2)),
        reason: v2Plan?.trigger_signal?.signal || 'preempted_by_player',
      };
    } else {
      const bodyInst = sceneCtrl.perf?.layers?.body;
      if (bodyInst && bodyInst.name && bodyInst.name !== 'write' && bodyInst.dur > 0 && bodyInst.t < bodyInst.dur * 0.92) {
        lastInterrupted = {
          clip: bodyInst.name,
          planId: bodyInst.name,
          progressU: Number((bodyInst.t / bodyInst.dur).toFixed(2)),
          reason: v2Plan?.trigger_signal?.signal || 'preempted_by_player',
        };
      }
    }

    if (Array.isArray(v2Plan?.exclude_idle_groups)) {
      for (const g of v2Plan.exclude_idle_groups) {
        if (typeof g === 'string' && g) suppressedIdleGroups.add(g);
      }
      sceneCtrl.setExcludedIdleGroups?.([...suppressedIdleGroups]);
    }

    if (v2Plan?.dynamics && sceneCtrl.world?.setDynamics) {
      sceneCtrl.world.setDynamics(v2Plan.dynamics);
    }

    if (v2Plan?.eye_state) {
      const detachedSmile = Boolean(
        v2Plan.twisted_perfunctory ||
        (v2Plan.eye_state === 'anomaly' && /smile|amused/.test(v2Plan.face?.preset || '')),
      );
      sceneCtrl.setEyeState?.({
        mode: v2Plan.eye_state,
        intensity: Math.max(0.35, Math.min(1.0, Number(v2Plan.face?.weight ?? 0.72) + 0.3)),
        detachedSmile,
      });
    }

    let planHandle = null;
    if (v2Plan && sceneCtrl.executor && sceneCtrl.world) {
      const compiled = translateMogentsPlan(v2Plan);
      if (compiled) {
        const targetFx = compiled.fixture || 'desk_stream';
        if (sceneCtrl.world.fixtureId !== targetFx) {
          sceneCtrl.world.loadFixture(targetFx);
          if (targetFx !== 'desk_stream') sceneCtrl.setView?.('room');
          else sceneCtrl.setView?.('front');
        }
        planHandle = sceneCtrl.executor.startPlan(compiled, {
          smoothEntry: true,
          seed: runOpts.seed ?? 42,
          variant: v2Plan.twisted_perfunctory ? 'anomaly' : 'normal',
        });
        if (planHandle.validation.valid) {
          sceneCtrl.setOrchestrationLoopActive?.(true);
          const codeKey = v2Plan.requested_action?.code || v2Plan.requested_action?.id || compiled.id;
          if (codeKey) {
            executedActionCounts.set(codeKey, (executedActionCounts.get(codeKey) || 0) + 1);
            recordExecutedClip(codeKey);
          }
        }
      }
    }

    const contextText = runOpts.contextText || core.lines?.[0]?.text || '';
    const scheduled = queueScheduledEffectors(effectors, contextText);

    return {
      ok: true,
      turnId: core.turn_id ?? null,
      planRunId: planHandle?.id ?? null,
      planValid: planHandle ? planHandle.validation.valid : null,
      scheduled,
      snapshot: snapshot(),
    };
  }

  function tick(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    simClock += dt;

    const liveClip =
      sceneCtrl.executor?.currentRun && !sceneCtrl.executor.currentRun.settled
        ? sceneCtrl.executor.currentRun.planId
        : (sceneCtrl.perf?.layers?.body?.name || 'write');
    if (liveClip !== trackedClipName) {
      trackedClipName = liveClip;
      currentActivityStart = simClock;
      recordExecutedClip(liveClip);
    }

    for (let i = pendingQueue.length - 1; i >= 0; i--) {
      if (simClock + 1e-6 >= pendingQueue[i].dueAt) {
        const due = pendingQueue.splice(i, 1)[0];
        triggerEffector(due.effectorId, due.opts);
      }
    }

    for (const [key, entry] of [...activeRestores.entries()]) {
      if (simClock + 1e-6 >= entry.dueAt) {
        activeRestores.delete(key);
        entry.restoreFn();
      }
    }
  }

  function captureProprioception() {
    const world = sceneCtrl.world;
    const perf = sceneCtrl.perf;
    const curRun = sceneCtrl.executor?.currentRun;
    const roomOmens = sceneCtrl.getRoomOmenState?.() || null;
    const eyeSnap = world?.eyeController?.snapshot?.() || sceneCtrl.getEyeState?.() || null;

    const activeClip =
      curRun && !curRun.settled
        ? curRun.planId
        : (perf?.layers?.body?.name || 'write');
    const posture = world?.actor?.posture || 'seated';
    const penInHand = Boolean(
      world?.isHolding?.('R', 'pen_01') ||
      world?.isHolding?.('L', 'pen_01') ||
      perf?.penInHand,
    );
    const eyeMode = eyeSnap?.mode || 'daily';
    const handWriting = activeClip === 'write' || activeClip === 'write_think' || activeClip === 'neck_snap_hand_keeps_writing';
    const handWritingWhileLooking = Boolean(
      activeClip === 'neck_snap_hand_keeps_writing' ||
      (handWriting && (eyeMode === 'gaze' || eyeMode === 'anomaly')),
    );

    return {
      posture,
      active_clip: activeClip,
      activity_loop_sec: Number(Math.max(0, simClock - currentActivityStart).toFixed(2)),
      recent_idle_clips: [...recentClips],
      pen_in_hand: penInHand,
      notebook_line: perf?.writer?.line ?? 0,
      page_full: Boolean(perf?.writer?.pageFull),
      cocoa_cold: Boolean(roomOmens && roomOmens.cocoaSteamActive === false) || simClock >= 360,
      interrupted_clip: lastInterrupted ? lastInterrupted.clip : null,
      interrupted_at_u: lastInterrupted?.progressU ?? null,
      hand_writing_while_looking: handWritingWhileLooking,
      smile_eye_detached: Boolean(eyeSnap?.detachedSmile),
      twisted_perfunctory_active: Boolean(curRun && !curRun.settled && curRun.twistedPerfunctory),
      eye_lag_ms: eyeSnap?.eyeLagS ? Math.round(eyeSnap.eyeLagS * 1000) : 0,
      suppressed_idle_groups: [...suppressedIdleGroups],
      performed_actions_count: Object.fromEntries(executedActionCounts.entries()),
    };
  }

  function resetOmens() {
    pendingQueue.length = 0;
    activeRestores.clear();
    suppressedIdleGroups.clear();
    executedActionCounts.clear();
    recentClips.length = 0;
    lastInterrupted = null;
    penFreezeActive = false;
    if (sceneCtrl.rig) sceneCtrl.rig.frozen = false;
    sceneCtrl.setLampOmen?.('normal');
    sceneCtrl.setMonitorOmen?.('normal', '');
    sceneCtrl.setMicGhostOmen?.(false);
    sceneCtrl.setCocoaSteam?.(true);
    sceneCtrl.setCurtainHorror?.('none', 0);
    sceneCtrl.setBlackout?.(false);
    sceneCtrl.setHorrorMode?.('none', { intensity: 0.85, blackout: false });
    sceneCtrl.setEyeState?.({ mode: 'daily', intensity: 0.75, detachedSmile: false });
    sceneCtrl.world?.setDynamics?.({ speed: 1.0, intensity: 1.0, elbowBias: 'natural', elbowSwivelDeg: 0 });
    clearRestore('lamp');
    sceneCtrl.render?.();
    return snapshot();
  }

  function snapshot() {
    return {
      simClock: Number(simClock.toFixed(3)),
      penFreezeActive,
      activeEffectors: [...activeRestores.keys()],
      pendingCount: pendingQueue.length,
      pendingEffectors: pendingQueue.map((p) => ({
        effectorId: p.effectorId,
        remainingSec: Number(Math.max(0, p.dueAt - simClock).toFixed(2)),
      })),
      recentHistory: [...history.slice(-8)],
      roomOmens: sceneCtrl.getRoomOmenState?.() || null,
      proprioception: captureProprioception(),
    };
  }

  return {
    translatePlan: translateMogentsPlan,
    applyTurn,
    triggerEffector,
    queueScheduledEffectors,
    tick,
    resetOmens,
    snapshot,
    proprioception: captureProprioception,
    clearInterrupted() {
      lastInterrupted = null;
    },
    setBrowserEffectorListener(fn) {
      onBrowserEffector = fn;
    },
    setEffectorListener(fn) {
      onEffectorTriggered = fn;
    },
  };
}
