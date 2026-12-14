import { moduleActions } from './motions/index.js';
import { compilePlanInput, MotionDSLBuilder } from './orchestration/dsl.js';
import { loadBuiltinPlans } from './plans/index.js';
import { ALL_EXTENDED_ACTION_SPECS, BRANCH_AND_IB_ACTION_SPECS, CUTE_DAILY_ACTION_SPECS, HORROR_STORYLINE_ACTION_SPECS, PEN_HOLDER_ACTION_SPECS, REQUESTED_ACTION_SPECS } from './plans/requested-actions-catalog.js';
import { createPlayer } from './player.js';
import { createPreview, MODEL_VARIANTS } from './scene.js';
import { ACTIONS, CLIPS } from './stage/actions.js';

const modelSelect = document.querySelector('#model');
const action = document.querySelector('#action');
const description = document.querySelector('#description');
const play = document.querySelector('#play');
const pause = document.querySelector('#pause');
const step = document.querySelector('#step');
const time = document.querySelector('#time');
const status = document.querySelector('#status');
const eventList = document.querySelector('#events');
const view = document.querySelector('#view');
const speed = document.querySelector('#speed');
const lighting = document.querySelector('#lighting');
const eyeState = document.querySelector('#eye-state');
const horrorModeSelect = document.querySelector('#horror-mode');
const curtainHorrorSelect = document.querySelector('#curtain-horror');
const eyeIntensity = document.querySelector('#eye-intensity');
const eyeIntensityOut = document.querySelector('#eye-intensity-out');
const detachedSmile = document.querySelector('#detached-smile');

// Orchestration UI elements
const tabLegacy = document.querySelector('#tab-legacy');
const tabOrch = document.querySelector('#tab-orch');
const panelLegacy = document.querySelector('#panel-legacy');
const panelOrch = document.querySelector('#panel-orch');
const fixtureSelect = document.querySelector('#fixture-select');
const fixtureReset = document.querySelector('#fixture-reset');
const planSelect = document.querySelector('#plan-select');
const planJson = document.querySelector('#plan-json');
const planRunBtn = document.querySelector('#plan-run');
const planValidateBtn = document.querySelector('#plan-validate');
const planExpandDslBtn = document.querySelector('#plan-expand-dsl');
const planCancelBtn = document.querySelector('#plan-cancel');
const planTraceBtn = document.querySelector('#plan-trace');
const debugToggle = document.querySelector('#debug-toggle');
const dynSpeed = document.querySelector('#dyn-speed');
const dynSpeedVal = document.querySelector('#dyn-speed-val');
const dynIntensity = document.querySelector('#dyn-intensity');
const dynIntensityVal = document.querySelector('#dyn-intensity-val');
const dynElbow = document.querySelector('#dyn-elbow');
const dynShoulderMax = document.querySelector('#dyn-shoulder-max');
const observedSection = document.querySelector('#observed-section');
const observedReadout = document.querySelector('#observed-readout');
const nodesSection = document.querySelector('#nodes-section');
const nodeTree = document.querySelector('#node-tree');
const reactiveButtons = document.querySelectorAll('[data-signal]');

const metadata = new Map();
for (const [label, actions] of [['动作模组', moduleActions], ['Wu 内置片段', ACTIONS]]) {
  const group = document.createElement('optgroup');
  group.label = label;
  for (const item of actions) {
    if (!Object.hasOwn(CLIPS, item.name)) continue;
    metadata.set(item.name, item);
    group.append(new Option(item.name, item.name));
  }
  action.append(group);
}

const options = new URLSearchParams(location.search);
const requested = options.get('clip');
const requestedModel = ['baseline', 'wraith'].includes(options.get('model')) ? options.get('model') : 'momo';
const requestedView = options.get('view');
const requestedLight = options.get('light');
const requestedEye = options.get('eye');
const requestedHorror = options.get('horror');
const requestedCurtain = options.get('curtain');
const explicitPausedParam = options.get('paused') === '1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

modelSelect.value = requestedModel;
if (metadata.has(requested)) action.value = requested;
description.textContent = metadata.get(action.value).zh;

const frame = 1 / 60;
let uiMode = 'legacy'; // 'legacy' | 'orchestration'
let active = null;      // Legacy clip run
let activePlanRun = null; // Orchestration plan run
let paused = true;
// Phase 2 Always-Alive Micro-Motion Loop: keeps idle Momo breathing, blinking, swaying hair & animating
// live horror/curtain micro-motion at 60 Hz unless deterministic `?paused=1` mode was explicitly requested!
let idleAlive = !explicitPausedParam && !reducedMotion;
let elapsed = 0;
let events = [];
let accumulator = 0;
let idleAcc = 0;
let previousFrame = 0;
let settleFrames = 0;

function log(name, detail = '', payload = null) {
  events.push({ t: elapsed, name, detail, payload });
  const item = document.createElement('li');
  item.textContent = `${elapsed.toFixed(2)} s  ${name}${detail ? ' · ' + detail : ''}`;
  eventList.prepend(item);
  if (eventList.children.length > 10) eventList.lastElementChild.remove();
}

function formatPlanForEditor(p) {
  if (!p) return '';
  if (p._compactSource) return JSON.stringify(p._compactSource, null, 2);
  const copy = { ...p };
  delete copy._compactSource;
  return JSON.stringify(copy, null, 2);
}

try {
  const viewport = document.querySelector('#viewport');
  const player = createPlayer(viewport);
  const preview = await createPreview(
    viewport,
    player,
    (name, on) => {
      if (active) log(on ? '开始' : '结束', name);
    },
    requestedModel,
  );
  const builtinPlans = await loadBuiltinPlans();
  const builtinPlanMap = new Map(builtinPlans.map((p) => [p.id, p]));

  for (const fx of Object.values(preview.fixtures)) {
    fixtureSelect.append(new Option(fx.label, fx.id));
  }
  for (const pl of builtinPlans) {
    planSelect.append(new Option(pl.title || pl.id, pl.id));
  }
  if (builtinPlans.length > 0) {
    planJson.value = formatPlanForEditor(builtinPlans[0]);
  }

  for (const event of ['motionCue', 'pagelift', 'pageland', 'sip', 'cupup', 'cupdown', 'key', 'penclick']) {
    preview.onPerf(event, (payload) => {
      if (active || activePlanRun) log(event, payload?.phase || (payload?.enter ? 'Enter' : ''), payload || null);
    });
  }

  preview.setOrchestrationEventListener((rec) => {
    log(`[${rec.type}] ${rec.eventId}`, rec.skillId || rec.nodeId || '');
  });

  function isAnyRunning() {
    const { executor } = preview;
    return Boolean(active || (executor.currentRun && !executor.currentRun.settled));
  }

  function refreshOrchestrationPanels() {
    if (uiMode !== 'orchestration') return;
    const { world, executor } = preview;
    const obs = world.observeSummary();
    const lines = [
      `场景: ${obs.fixture}  姿态: ${obs.actorPosture}`,
      `根位置: (${obs.rootPos[0].toFixed(2)}, ${obs.rootPos[2].toFixed(2)}) m  朝向: ${obs.rootYawDeg}°`,
      `持有: L=${obs.held.L || '空闲'}  R=${obs.held.R || '空闲'}`,
    ];
    if (obs.continuity) {
      lines.push(
        `连续速率: 手L=${obs.continuity.handSpeedL.toFixed(2)}m/s 手R=${obs.continuity.handSpeedR.toFixed(2)}m/s 头=${obs.continuity.headAngSpeed.toFixed(2)}rad/s | C1交接=${obs.continuity.handoffCount}`,
      );
    }
    if (obs.windowAngleRad != null) {
      lines.push(`窗户: ${obs.windowAngleRad.toFixed(3)} rad (${obs.windowClosed ? '已关闭' : '开启'})`);
    }
    if (obs.sliderValue != null && !obs.basketball && !obs.heavyBag) {
      lines.push(`滑块: ${(obs.sliderValue * 100).toFixed(0)}%`);
    }
    if (obs.basketball) {
      lines.push(`篮球: ${obs.basketball.mode} | 最高点=${obs.basketball.peakHeightM.toFixed(2)}m | 进球=${obs.basketball.scored ? '空心命中' : '飞行/未进'}`);
    }
    if (obs.heavyBag) {
      lines.push(`重沙袋: 命中=${obs.heavyBag.hitCount}拳 (摆角 ${obs.heavyBag.maxSwingDeg}°) | 侧闪=${obs.heavyBag.evasion.slipsVerified} 潜闪=${obs.heavyBag.evasion.weavesVerified}`);
    }
    if (obs.feet) {
      lines.push(`足底滑移: L=${(obs.feet.L.slipM * 1000).toFixed(1)}mm R=${(obs.feet.R.slipM * 1000).toFixed(1)}mm`);
    }
    if (obs.joints) {
      const j = obs.joints;
      lines.push(`肩仰角: L=${j.shoulderL.elevationDeg}° R=${j.shoulderR.elevationDeg}° | 肘屈: L=${j.elbowL.flexDeg}° R=${j.elbowR.flexDeg}°`);
      lines.push(`腕摆角: L=${j.wristL.swingDeg}° R=${j.wristR.swingDeg}° | 限位修正: ${j.activeClamps.length ? j.activeClamps.join(',') : '正常'} (累计 ${j.totalClampEvents})`);
    }
    observedReadout.textContent = lines.join('\n');

    const run = executor.currentRun || [...executor.history.values()].pop();
    nodeTree.replaceChildren();
    if (run) {
      for (const n of run.nodeStates.values()) {
        if (n.type !== 'skill' && n.type !== 'checkpoint') continue;
        const li = document.createElement('li');
        if (n.state === 'running') li.className = 'node-running';
        else if (n.state === 'succeeded') li.className = 'node-succeeded';
        else if (n.state === 'failed') li.className = 'node-failed';
        const phaseTxt = n.phase ? ` [${n.phase}]` : '';
        const errTxt = n.reason ? ` (${n.reason})` : '';
        li.textContent = `${n.nodeId}: ${n.state}${phaseTxt}${errTxt}`;
        nodeTree.append(li);
      }
    }
  }

  function refreshControls() {
    const { executor } = preview;
    const running = isAnyRunning();
    pause.disabled = !running;
    step.disabled = !running;
    planCancelBtn.disabled = !(executor.currentRun && !executor.currentRun.settled);
    pause.textContent = paused ? '继续' : '暂停';
    player.setPlaying(Boolean(running && !paused));
  }

  function switchMode(mode) {
    uiMode = mode;
    const isOrch = mode === 'orchestration';
    tabLegacy.classList.toggle('tab-active', !isOrch);
    tabLegacy.setAttribute('aria-selected', String(!isOrch));
    tabOrch.classList.toggle('tab-active', isOrch);
    tabOrch.setAttribute('aria-selected', String(isOrch));
    panelLegacy.hidden = isOrch;
    panelOrch.hidden = !isOrch;
    observedSection.hidden = !isOrch;
    nodesSection.hidden = !isOrch;
    refreshOrchestrationPanels();
  }

  tabLegacy.addEventListener('click', () => {
    const { world, executor } = preview;
    if (executor.currentRun && !executor.currentRun.settled) executor.cancel();
    world.loadFixture('desk_stream');
    view.value = 'front';
    preview.setView('front');
    switchMode('legacy');
    preview.render();
  });

  tabOrch.addEventListener('click', () => {
    const { world } = preview;
    switchMode('orchestration');
    const selectedPlan = builtinPlanMap.get(planSelect.value);
    const fx = selectedPlan?.fixture || 'study_room';
    if (world.fixtureId !== fx) {
      fixtureSelect.value = fx;
      world.loadFixture(fx);
      if (fx !== 'desk_stream') {
        view.value = fx === 'study_room_court' || fx === 'study_room_boxing' ? 'court' : 'room';
        preview.setView(view.value);
      } else {
        view.value = 'front';
        preview.setView('front');
      }
    }
    refreshOrchestrationPanels();
    preview.render();
  });

  function syncHorrorSelectorsFromState() {
    const h = preview.horrorController?.snapshot();
    if (h && horrorModeSelect && [...horrorModeSelect.options].some((o) => o.value === h.mode)) {
      horrorModeSelect.value = h.mode;
    }
    const c = preview.getCurtainHorror();
    if (c && curtainHorrorSelect && [...curtainHorrorSelect.options].some((o) => o.value === c.mode)) {
      curtainHorrorSelect.value = c.mode;
    }
    if ([...view.options].some((o) => o.value === preview.view)) {
      view.value = preview.view;
    }
  }

  function startLegacy(name, startPaused = false, playOpts = {}) {
    if (!metadata.has(name)) throw new Error(`未知动作：${name}`);
    const { perf, world, executor } = preview;
    if (executor.currentRun && !executor.currentRun.settled) executor.cancel();
    preview.setOrchestrationLoopActive(false);
    if (world.fixtureId !== 'desk_stream') {
      world.loadFixture('desk_stream');
    } else {
      perf.basePoseHook = null;
    }

    active = null;
    activePlanRun = null;
    if (!playOpts?.keepState) {
      perf.penInHand = true;
      perf.recover();
    }
    eventList.replaceChildren();
    events = [];
    elapsed = 0;
    accumulator = 0;
    time.value = '0.00 s';
    settleFrames = 0;
    const run = { name };
    active = run;
    paused = startPaused;
    action.value = name;
    description.textContent = metadata.get(name).zh;
    if (metadata.get(name).layer === 'head') perf.play('write', { ms: 60000 });
    run.finished = perf.play(name, { force: true, ...playOpts }).then((result) => {
      if (run === active) {
        active = null;
        settleFrames = paused ? 0 : 36;
        status.textContent = result.done ? '动作完成' : '动作中止';
        syncHorrorSelectorsFromState();
        refreshControls();
      }
      return result;
    });
    status.textContent = paused ? '已暂停' : '播放中';
    refreshControls();
    preview.render();
    return run.finished;
  }

  function startOrchestratedPlan(planInput, opts = {}) {
    const rawPlan = typeof planInput === 'string'
      ? (builtinPlanMap.get(planInput) || compilePlanInput(planInput))
      : compilePlanInput(planInput);
    if (!rawPlan) throw new Error(`未知计划：${planInput}`);
    const { world, executor } = preview;

    active = null;
    if (opts.autoLoadFixture && rawPlan.fixture && world.fixtureId !== rawPlan.fixture) {
      fixtureSelect.value = rawPlan.fixture;
      world.loadFixture(rawPlan.fixture, { seed: opts.seed ?? 42 });
    }

    eventList.replaceChildren();
    events = [];
    elapsed = 0;
    accumulator = 0;
    time.value = '0.00 s';
    settleFrames = 0;

    const handle = executor.startPlan(rawPlan, {
      seed: opts.seed ?? 42,
      runId: opts.runId,
      smoothEntry: opts.smoothEntry !== false,
    });
    activePlanRun = handle;
    paused = opts.startPaused ?? true;

    if (!handle.validation.valid) {
      status.textContent = `计划被拒绝：${handle.validation.errors[0]}`;
      refreshControls();
      refreshOrchestrationPanels();
      return handle;
    }

    preview.setOrchestrationLoopActive(true);
    handle.result.then((report) => {
      if (activePlanRun === handle) {
        status.textContent = `计划结束：${report.status}${report.reason ? ' (' + report.reason + ')' : ''}`;
        syncHorrorSelectorsFromState();
        refreshControls();
        refreshOrchestrationPanels();
      }
    });

    status.textContent = paused ? `已就绪 (暂停)：${handle.id}` : `执行计划中：${handle.id}`;
    refreshControls();
    refreshOrchestrationPanels();
    preview.render();
    return handle;
  }

  // Phase 3 Reactive Live Signal Preemption (`triggerSignal`):
  // Seamlessly preempts any running clip/plan via ContinuityBridge C1 velocity handoff (zero cut/freeze!)
  function triggerReactiveSignal(signal, opts = {}) {
    const autoPlay = opts.autoPlay !== false && !explicitPausedParam;
    const startPaused = !autoPlay;

    if (signal === 'recover') {
      if (preview.executor.currentRun && !preview.executor.currentRun.settled) {
        preview.executor.cancel();
      }
      active = null;
      preview.setBlackout(false);
      preview.setCurtainHorror('none', 0.9);
      preview.setHorrorMode('none', { intensity: 0.9, blackout: false });
      preview.setView('front');
      syncHorrorSelectorsFromState();
      status.textContent = '已平滑恢复日常直播状态';
      refreshControls();
      preview.render();
      return { signal, status: 'recovered' };
    }

    const signalPlans = {
      danmaku: {
        id: 'reactive_danmaku',
        fixture: 'desk_stream',
        flow: true,
        overlap: 0.24,
        steps: [
          { do: 'react_danmaku', tone: opts.tone || 'warm' },
          'resume_activity',
          'write(0.6)',
        ],
      },
      thunder: {
        id: 'reactive_thunder',
        fixture: 'desk_stream',
        flow: true,
        overlap: 0.24,
        steps: [
          { do: 'react_sound', source: opts.source || 'window', tier: opts.tier || 'startle' },
          'resume_activity',
          'write(0.6)',
        ],
      },
      phone: {
        id: 'reactive_phone',
        fixture: 'desk_stream',
        flow: true,
        overlap: 0.22,
        steps: [
          { do: 'touch_phone', gestures: opts.gestures || 2 },
          'resume_activity',
          'write(0.5)',
        ],
      },
      curtain_peek: {
        id: 'reactive_curtain_peek',
        fixture: 'desk_stream',
        flow: true,
        overlap: 0.22,
        steps: [
          { do: 'curtain_anomaly', mode: 'slit_peek', intensity: 1.0, duration: 0.85 },
          { do: 'react_sound', source: 'curtain', tier: 'light' },
          { do: 'horror_state', mode: 'juon_blood_tears', duration: 1.25 },
          { do: 'horror_state', mode: 'black_face', duration: 0.75 },
          'recover',
        ],
      },
      gonjiam_climax: builtinPlanMap.get('curtain_juon_gonjiam_director'),
    };

    const targetPlan = signalPlans[signal];
    if (!targetPlan) throw new Error(`未知实时信号：${signal}`);
    return startOrchestratedPlan(targetPlan, {
      startPaused,
      autoLoadFixture: true,
      smoothEntry: true,
    });
  }

  for (const btn of reactiveButtons) {
    btn.addEventListener('click', () => {
      triggerReactiveSignal(btn.dataset.signal, { autoPlay: true });
    });
  }

  function advance(frames, shouldRender = true) {
    const { perf, executor } = preview;
    for (let i = 0; i < frames; i++) {
      if (!isAnyRunning() && active === null && !executor.currentRun) {
        elapsed += frame;
        preview.update(frame);
        continue;
      }
      if (!isAnyRunning()) break;
      elapsed += frame;
      preview.update(frame);
      if (active) {
        if (!perf.layers.head && !perf.layers.body) break;
        if (metadata.get(active.name).layer === 'head' && !perf.layers.head) break;
      } else if (!executor.currentRun || executor.currentRun.settled) {
        break;
      }
    }
    time.value = `${elapsed.toFixed(2)} s`;
    if (shouldRender) {
      syncHorrorSelectorsFromState();
      refreshOrchestrationPanels();
      preview.render();
    }
  }

  play.addEventListener('click', () => {
    if (uiMode === 'orchestration') {
      try {
        const parsed = JSON.parse(planJson.value);
        startOrchestratedPlan(parsed, { startPaused: false, autoLoadFixture: false });
      } catch (err) {
        status.textContent = `JSON 解析错误：${err.message}`;
      }
    } else {
      startLegacy(action.value, false);
    }
  });

  function togglePause() {
    paused = !paused;
    accumulator = 0;
    status.textContent = paused ? '已暂停' : '播放中';
    refreshControls();
  }
  pause.addEventListener('click', togglePause);
  player.play.addEventListener('click', () => {
    if (isAnyRunning()) togglePause();
    else if (uiMode === 'orchestration') play.click();
    else startLegacy(action.value, false);
  });
  step.addEventListener('click', () => {
    paused = true;
    idleAlive = false;
    accumulator = 0;
    status.textContent = '已暂停';
    refreshControls();
    advance(1);
  });
  action.addEventListener('change', () => {
    description.textContent = metadata.get(action.value).zh;
  });
  view.addEventListener('change', () => preview.setView(view.value));
  lighting.addEventListener('change', () => preview.setLighting(lighting.value));

  function syncEyeFromUI() {
    const val = Number(eyeIntensity.value);
    eyeIntensityOut.textContent = val.toFixed(2);
    preview.setEyeState({
      mode: eyeState.value,
      intensity: val,
      detachedSmile: detachedSmile.checked,
    });
    if (horrorModeSelect && horrorModeSelect.value !== 'none') {
      preview.setHorrorMode(horrorModeSelect.value, { intensity: Math.max(0.25, val) });
    }
    if (curtainHorrorSelect && curtainHorrorSelect.value !== 'none') {
      preview.setCurtainHorror(curtainHorrorSelect.value, Math.max(0.25, val));
    }
  }
  eyeState.addEventListener('change', syncEyeFromUI);
  eyeIntensity.addEventListener('input', syncEyeFromUI);
  detachedSmile.addEventListener('change', syncEyeFromUI);

  if (horrorModeSelect) {
    horrorModeSelect.addEventListener('change', () => {
      const val = Math.max(0.35, Number(eyeIntensity.value) || 0.9);
      preview.setHorrorMode(horrorModeSelect.value, { intensity: val, blackout: false });
    });
  }
  if (curtainHorrorSelect) {
    curtainHorrorSelect.addEventListener('change', () => {
      const val = Math.max(0.35, Number(eyeIntensity.value) || 0.95);
      preview.setCurtainHorror(curtainHorrorSelect.value, val);
    });
  }

  modelSelect.addEventListener('change', async () => {
    const targetId = modelSelect.value;
    modelSelect.disabled = true;
    status.textContent = '正在切换角色模型…';
    try {
      const wasActiveName = active?.name || null;
      active = null;
      activePlanRun = null;
      await preview.setModel(targetId);
      status.textContent = `已加载：${MODEL_VARIANTS[targetId]?.label || targetId}`;
      if (wasActiveName) startLegacy(wasActiveName, true);
      else {
        refreshControls();
        refreshOrchestrationPanels();
      }
    } catch (err) {
      status.textContent = `模型切换失败：${err.message}`;
      console.error(err);
    } finally {
      modelSelect.disabled = false;
    }
  });

  // Orchestration Panel UI events
  fixtureSelect.addEventListener('change', () => {
    const { world, executor } = preview;
    if (executor.currentRun && !executor.currentRun.settled) executor.cancel();
    world.loadFixture(fixtureSelect.value);
    if (fixtureSelect.value === 'desk_stream') {
      view.value = 'front';
      preview.setView('front');
    } else if (view.value === 'front' || view.value === 'desk') {
      view.value = fixtureSelect.value === 'study_room_court' || fixtureSelect.value === 'study_room_boxing' ? 'court' : 'room';
      preview.setView(view.value);
    }
    status.textContent = `已加载场景：${fixtureSelect.value}`;
    refreshOrchestrationPanels();
    preview.render();
  });

  fixtureReset.addEventListener('click', () => {
    const { world, executor } = preview;
    if (executor.currentRun && !executor.currentRun.settled) executor.cancel();
    world.loadFixture(fixtureSelect.value);
    status.textContent = `已重置场景：${fixtureSelect.value}`;
    refreshOrchestrationPanels();
    preview.render();
  });

  planSelect.addEventListener('change', () => {
    const { world } = preview;
    const p = builtinPlanMap.get(planSelect.value);
    if (!p) return;
    planJson.value = formatPlanForEditor(p);
    if (p.fixture && p.fixture !== world.fixtureId) {
      fixtureSelect.value = p.fixture;
      world.loadFixture(p.fixture);
      view.value =
        p.fixture === 'desk_stream'
          ? 'front'
          : p.fixture === 'study_room_court' || p.fixture === 'study_room_boxing'
            ? 'court'
            : 'room';
      preview.setView(view.value);
    }
    refreshOrchestrationPanels();
    preview.render();
  });

  planValidateBtn.addEventListener('click', () => {
    try {
      const parsed = compilePlanInput(JSON.parse(planJson.value));
      const res = preview.executor.validate(parsed);
      status.textContent = res.valid
        ? `校验通过 (${parsed.root?.type === 'flow' ? 'Phase 2/3 连续流' : '标准树'} · ${res.warnings.length ? '警告: ' + res.warnings.length : '无冲突'})`
        : `校验失败：${res.errors.join(' | ')}`;
    } catch (err) {
      status.textContent = `JSON / DSL 语法错误：${err.message}`;
    }
  });

  if (planExpandDslBtn) {
    planExpandDslBtn.addEventListener('click', () => {
      try {
        const compiled = compilePlanInput(JSON.parse(planJson.value));
        delete compiled._compactSource;
        planJson.value = JSON.stringify(compiled, null, 2);
        status.textContent = `已将 DSL 展开为 ${compiled.root?.type || 'sequence'} 计划树`;
      } catch (err) {
        status.textContent = `DSL 展开失败：${err.message}`;
      }
    });
  }

  planRunBtn.addEventListener('click', () => {
    try {
      const parsed = compilePlanInput(JSON.parse(planJson.value));
      startOrchestratedPlan(parsed, { startPaused: false, autoLoadFixture: false });
    } catch (err) {
      status.textContent = `JSON / DSL 语法错误：${err.message}`;
    }
  });

  planCancelBtn.addEventListener('click', () => {
    if (preview.executor.cancel()) {
      if (paused) advance(36);
      status.textContent = '已请求安全取消';
      refreshControls();
      refreshOrchestrationPanels();
    }
  });

  planTraceBtn.addEventListener('click', () => {
    const tr = preview.executor.getTrace();
    if (!tr) {
      status.textContent = '尚无执行记录可导出';
      return;
    }
    const blob = new Blob([JSON.stringify(tr, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${tr.runId}-trace.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    status.textContent = `已导出记录：${tr.runId}-trace.json`;
  });

  function syncDynamicsFromUI() {
    const spd = Number(dynSpeed.value);
    const inten = Number(dynIntensity.value);
    dynSpeedVal.textContent = `${spd.toFixed(1)}×`;
    dynIntensityVal.textContent = `${inten.toFixed(1)}×`;
    preview.world.setDynamics({
      speed: spd,
      intensity: inten,
      elbowBias: dynElbow.value,
      shoulderMaxElevationDeg: Number(dynShoulderMax.value),
    });
    refreshOrchestrationPanels();
  }
  function syncUIFromDynamics() {
    const d = preview.world.getDynamics();
    dynSpeed.value = String(d.speed);
    dynSpeedVal.textContent = `${d.speed.toFixed(1)}×`;
    dynIntensity.value = String(d.intensity);
    dynIntensityVal.textContent = `${d.intensity.toFixed(1)}×`;
    if ([...dynElbow.options].some((o) => o.value === d.elbowBias)) dynElbow.value = d.elbowBias;
    if ([...dynShoulderMax.options].some((o) => Number(o.value) === d.shoulderMaxElevationDeg)) {
      dynShoulderMax.value = String(d.shoulderMaxElevationDeg);
    }
  }
  dynSpeed.addEventListener('input', syncDynamicsFromUI);
  dynIntensity.addEventListener('input', syncDynamicsFromUI);
  dynElbow.addEventListener('change', syncDynamicsFromUI);
  dynShoulderMax.addEventListener('change', syncDynamicsFromUI);

  debugToggle.addEventListener('change', () => {
    preview.world.debug.setVisible(debugToggle.checked);
    preview.render();
  });

  if (requestedView && [...view.options].some((o) => o.value === requestedView)) {
    view.value = requestedView;
    preview.setView(requestedView);
  }
  if (requestedLight && [...lighting.options].some((o) => o.value === requestedLight)) {
    lighting.value = requestedLight;
    preview.setLighting(requestedLight);
  }
  if (requestedEye && [...eyeState.options].some((o) => o.value === requestedEye)) {
    eyeState.value = requestedEye;
    syncEyeFromUI();
  }
  if (requestedHorror && horrorModeSelect && [...horrorModeSelect.options].some((o) => o.value === requestedHorror)) {
    horrorModeSelect.value = requestedHorror;
    preview.setHorrorMode(requestedHorror, { intensity: 0.95 });
  }
  if (requestedCurtain && curtainHorrorSelect && [...curtainHorrorSelect.options].some((o) => o.value === requestedCurtain)) {
    curtainHorrorSelect.value = requestedCurtain;
    preview.setCurtainHorror(requestedCurtain, 0.95);
  }

  function tick(now) {
    const dtReal = Math.min(0.1, (now - previousFrame) / 1000);
    if (!paused && (isAnyRunning() || settleFrames > 0)) {
      accumulator += dtReal * Number(speed.value);
      const count = Math.floor(accumulator / frame);
      if (count > 0) {
        accumulator -= count * frame;
        if (isAnyRunning()) advance(count);
        else {
          const tail = Math.min(count, settleFrames);
          for (let i = 0; i < tail; i++) preview.update(frame);
          settleFrames -= tail;
          preview.render();
        }
      }
    } else if (idleAlive && !isAnyRunning()) {
      // Phase 2 Always-Alive Micro-Motion Loop: idle Momo breathes, blinks, sways hair & runs
      // live horror/curtain micro-motion at 60 Hz (without mutating `elapsed` clock)!
      idleAcc += dtReal;
      const count = Math.min(4, Math.floor(idleAcc / frame));
      if (count > 0) {
        idleAcc -= count * frame;
        for (let i = 0; i < count; i++) preview.update(frame);
        preview.render();
      }
    }
    previousFrame = now;
    requestAnimationFrame(tick);
  }

  // Unified `window.motionLab` API (Phase 1 Core + Phase 2 Continuous Flow + Phase 3 DSL & Reactive Preemption)
  window.motionLab = {
    enginePhase: 3,
    _preview: preview,
    clips: [...metadata.keys()],
    models: Object.keys(MODEL_VARIANTS),
    plans: [...builtinPlanMap.keys()],
    horrorModes: Object.keys(preview.horrorModes || {}),
    curtainHorrorModes: ['none', 'slit_peek', 'cloth_press', 'window_figure', 'both'],
    signals: ['danmaku', 'thunder', 'phone', 'curtain_peek', 'gonjiam_climax', 'recover'],
    getPlan: (id) => JSON.parse(JSON.stringify(builtinPlanMap.get(id) || null)),
    compilePlan: (input) => compilePlanInput(input),
    dsl: (id = 'fluent_plan') =>
      new MotionDSLBuilder(id, (plan, opts) =>
        startOrchestratedPlan(plan, { startPaused: opts.autoPlay ? false : true, ...opts }),
      ),
    triggerSignal: (signal, opts = {}) => triggerReactiveSignal(signal, opts),
    setIdleAlive(on) {
      idleAlive = Boolean(on);
      return idleAlive;
    },
    capabilities: () => ({
      enginePhase: 3,
      nodeTypes: ['sequence', 'flow', 'parallel', 'synchronize', 'skill', 'if', 'condition', 'wait_until', 'hold', 'repeat', 'retry', 'fallback', 'checkpoint'],
      bodyProfile: preview.bodyProfile,
      skills: preview.skillRegistry.list(),
      predicates: preview.predicates,
      fixtures: Object.keys(preview.fixtures),
      storySlots: preview.storySlots,
      horrorModes: Object.keys(preview.horrorModes || {}),
      mogentsEffectors: preview.mogentsEffectors,
    }),
    applyMogentsTurn: (payload, opts = {}) => {
      active = null;
      const res = preview.applyMogentsTurn(payload, opts);
      if (opts.autoPlay && !explicitPausedParam) paused = false;
      refreshControls();
      refreshOrchestrationPanels();
      return res;
    },
    triggerMogentsEffector: (effectorId, opts = {}) => preview.triggerMogentsEffector(effectorId, opts),
    resetMogentsOmens: () => preview.resetMogentsOmens(),
    mogentsState: () => preview.mogentsState(),
    mogentsProprioception: () => preview.mogentsProprioception(),
    loadFixture(name, opts = {}) {
      const { world, executor } = preview;
      if (executor.currentRun && !executor.currentRun.settled) executor.cancel();
      fixtureSelect.value = name;
      const obs = world.loadFixture(name, opts);
      syncUIFromDynamics();
      refreshOrchestrationPanels();
      preview.render();
      return obs;
    },
    async setModel(modelId) {
      if (!MODEL_VARIANTS[modelId]) throw new Error(`未知模型：${modelId}`);
      active = null;
      activePlanRun = null;
      modelSelect.value = modelId;
      await preview.setModel(modelId);
      refreshControls();
      refreshOrchestrationPanels();
      return preview.modelId;
    },
    setView(v) {
      if ([...view.options].some((o) => o.value === v)) view.value = v;
      preview.setView(v);
      return preview.view;
    },
    setLighting(preset) {
      const next = preview.setLighting(preset);
      lighting.value = next;
      return next;
    },
    setEyeState(opts = {}) {
      if (opts.mode) eyeState.value = opts.mode;
      if (typeof opts.intensity === 'number') {
        eyeIntensity.value = String(opts.intensity);
        eyeIntensityOut.textContent = Number(opts.intensity).toFixed(2);
      }
      if (typeof opts.detachedSmile === 'boolean') detachedSmile.checked = opts.detachedSmile;
      return preview.setEyeState(opts);
    },
    setHorrorMode(mode = 'none', opts = {}) {
      if (horrorModeSelect && [...horrorModeSelect.options].some((o) => o.value === mode)) {
        horrorModeSelect.value = mode;
      }
      return preview.setHorrorMode(mode, opts);
    },
    setBlackout(on) {
      return preview.setBlackout(on);
    },
    setCurtainHorror(mode = 'none', intensity = 0.95) {
      if (curtainHorrorSelect && [...curtainHorrorSelect.options].some((o) => o.value === mode)) {
        curtainHorrorSelect.value = mode;
      }
      return preview.setCurtainHorror(mode, intensity);
    },
    resetHorror() {
      if (horrorModeSelect) horrorModeSelect.value = 'none';
      if (curtainHorrorSelect) curtainHorrorSelect.value = 'none';
      preview.setCurtainHorror('none', 0.9);
      preview.setBlackout(false);
      return preview.setHorrorMode('none', { intensity: 0.9, blackout: false });
    },
    setDynamics(patch) {
      const d = preview.world.setDynamics(patch);
      syncUIFromDynamics();
      refreshOrchestrationPanels();
      return d;
    },
    getDynamics: () => preview.world.getDynamics(),
    setDebugOverlay(on) {
      debugToggle.checked = Boolean(on);
      preview.world.debug.setVisible(on);
      preview.render();
    },
    validatePlan: (plan) =>
      preview.executor.validate(typeof plan === 'string' && builtinPlanMap.has(plan) ? builtinPlanMap.get(plan) : plan),
    runPlan: (plan, opts = {}) =>
      startOrchestratedPlan(plan, { startPaused: opts.autoPlay ? false : true, ...opts }),
    cancel: (runId) => preview.executor.cancel(runId),
    trace: (runId) => preview.executor.getTrace(runId),
    injectFault(kind, opts = {}) {
      const { world } = preview;
      if (kind === 'contact_loss') {
        world.contacts.injectContactLoss(opts.hand || 'R');
      } else if (kind === 'clear_contact_loss') {
        world.contacts.clearFaults();
      } else if (kind === 'return_blockade') {
        world.injectReturnBlockade();
      } else if (kind === 'window_jam') {
        const w = world.getObject('window_01');
        if (w) w.joint.jamAngleRad = opts.angleRad ?? 0.35;
      } else if (kind === 'slider_unreachable') {
        const s = world.getObject('slider_01');
        if (s) s.faultUnreachable = opts.enabled !== false;
      }
      return world.observeSummary();
    },
    catalogs: {
      m01_m108: REQUESTED_ACTION_SPECS,
      m01_m109: REQUESTED_ACTION_SPECS,
      pen_holder: PEN_HOLDER_ACTION_SPECS,
      cute_daily: CUTE_DAILY_ACTION_SPECS,
      horror_storyline: HORROR_STORYLINE_ACTION_SPECS,
      branch_and_ib: BRANCH_AND_IB_ACTION_SPECS,
      all: ALL_EXTENDED_ACTION_SPECS,
    },
    penHolderState: () => preview.rig?._sharedPenHolderProp?.snapshot() || null,
    play: (name, opts = {}) => {
      idleAlive = false;
      return startLegacy(name, true, opts);
    },
    playInterrupt: (name, opts = {}) => {
      idleAlive = false;
      return preview.perf.play(name, { force: true, ...opts });
    },
    step(frames = 1, opts = {}) {
      if (!Number.isInteger(frames) || frames < 1 || frames > 7200) {
        throw new RangeError('frames 必须是 1 到 7200 的整数');
      }
      paused = true;
      idleAlive = false;
      accumulator = 0;
      const doRender = opts?.render !== false;
      if (doRender) {
        if (isAnyRunning()) status.textContent = '已暂停';
        refreshControls();
      }
      advance(frames, doRender);
    },
    render() {
      preview.render();
    },
    state: () => {
      const { perf, rig, eyeController, horrorController, world, executor } = preview;
      return {
        enginePhase: 3,
        idleAlive,
        model: preview.modelId,
        view: preview.view,
        lighting: preview.lighting,
        eye: eyeController ? eyeController.snapshot() : null,
        horror: horrorController ? horrorController.snapshot() : null,
        ibBlackoutCut: Number(rig?._ibBlackoutCut || 0),
        curtainHorror: preview.getCurtainHorror(),
        storySlots: Object.keys(preview.storySlots || {}),
        time: elapsed,
        body: perf.layers.body?.name ?? null,
        head: perf.layers.head?.name ?? null,
        headQuaternion: rig.nb('head').quaternion.toArray(),
        leftEyeQuaternion: rig.nb('leftEye').quaternion.toArray(),
        rightEyeQuaternion: rig.nb('rightEye').quaternion.toArray(),
        rightHand: rig.nb('rightHand').getWorldPosition(perf.P.R.pos.clone()).toArray(),
        events: [...events],
        fixture: world.fixtureId,
        runId: executor.currentRun?.id ?? null,
        planStatus: executor.currentRun?.status ?? null,
        observed: world.observeSummary(),
        mogents: preview.mogentsState(),
      };
    },
  };

  modelSelect.disabled = false;
  action.disabled = false;
  play.disabled = false;
  player.play.disabled = false;
  status.textContent = requested && !metadata.has(requested) ? `未知动作：${requested}` : '模型已就绪';
  if (metadata.has(requested)) {
    const startPaused = explicitPausedParam || reducedMotion;
    startLegacy(requested, startPaused);
  }
  const requestedPlan = options.get('plan');
  if (builtinPlanMap.has(requestedPlan)) {
    switchMode('orchestration');
    planSelect.value = requestedPlan;
    const pl = builtinPlanMap.get(requestedPlan);
    planJson.value = formatPlanForEditor(pl);
    if (pl.fixture) {
      fixtureSelect.value = pl.fixture;
      preview.world.loadFixture(pl.fixture);
      if (pl.fixture !== 'desk_stream') {
        view.value = pl.fixture === 'study_room_court' || pl.fixture === 'study_room_boxing' ? 'court' : 'room';
        preview.setView(view.value);
      }
    }
    const startPaused = explicitPausedParam;
    startOrchestratedPlan(pl, { startPaused });
  }
  previousFrame = performance.now();
  requestAnimationFrame(tick);
} catch (error) {
  status.textContent = `无法启动预览：${error.message}`;
  console.error(error);
}
