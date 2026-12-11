import { moduleActions } from './motions/index.js';
import { loadBuiltinPlans } from './plans/index.js';
import { createPlayer } from './player.js';
import { createPreview } from './scene.js';
import { ACTIONS, CLIPS } from './stage/actions.js';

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
if (metadata.has(requested)) action.value = requested;
description.textContent = metadata.get(action.value).zh;

const frame = 1 / 60;
let uiMode = 'legacy'; // 'legacy' | 'orchestration'
let active = null;      // Legacy clip run
let activePlanRun = null; // Orchestration plan run
let paused = true;
let elapsed = 0;
let events = [];
let accumulator = 0;
let previousFrame = 0;
let settleFrames = 0;

function log(name, detail = '') {
  events.push({ t: elapsed, name, detail });
  const item = document.createElement('li');
  item.textContent = `${elapsed.toFixed(2)} s  ${name}${detail ? ' · ' + detail : ''}`;
  eventList.prepend(item);
  if (eventList.children.length > 10) eventList.lastElementChild.remove();
}

try {
  const viewport = document.querySelector('#viewport');
  const player = createPlayer(viewport);
  const preview = await createPreview(viewport, player, (name, on) => {
    if (active) log(on ? '开始' : '结束', name);
  });
  const { perf, rig, world, executor } = preview;
  const builtinPlans = await loadBuiltinPlans();
  const builtinPlanMap = new Map(builtinPlans.map((p) => [p.id, p]));

  // Populate Fixture & Built-in Plan dropdowns
  for (const fx of Object.values(preview.fixtures)) {
    fixtureSelect.append(new Option(fx.label, fx.id));
  }
  for (const pl of builtinPlans) {
    planSelect.append(new Option(pl.title || pl.id, pl.id));
  }
  if (builtinPlans.length > 0) {
    planJson.value = JSON.stringify(builtinPlans[0], null, 2);
  }

  for (const event of ['motionCue', 'pagelift', 'pageland', 'sip', 'cupup', 'cupdown', 'key', 'penclick']) {
    perf.on(event, (payload) => {
      if (active) log(event, payload.phase || (payload.enter ? 'Enter' : ''));
    });
  }

  world.onOrchestrationEvent = (rec) => {
    log(`[${rec.type}] ${rec.eventId}`, rec.skillId || rec.nodeId || '');
  };

  function isAnyRunning() {
    return Boolean(active || (executor.currentRun && !executor.currentRun.settled));
  }

  function refreshOrchestrationPanels() {
    if (uiMode !== 'orchestration') return;
    const obs = world.observeSummary();
    const lines = [
      `场景: ${obs.fixture}  姿态: ${obs.actorPosture}`,
      `根位置: (${obs.rootPos[0].toFixed(2)}, ${obs.rootPos[2].toFixed(2)}) m  朝向: ${obs.rootYawDeg}°`,
      `持有: L=${obs.held.L || '空闲'}  R=${obs.held.R || '空闲'}`,
    ];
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
    if (executor.currentRun && !executor.currentRun.settled) executor.cancel();
    world.loadFixture('desk_stream');
    view.value = 'front';
    preview.setView('front');
    switchMode('legacy');
    preview.render();
  });

  tabOrch.addEventListener('click', () => {
    switchMode('orchestration');
    const selectedPlan = builtinPlanMap.get(planSelect.value);
    const fx = selectedPlan?.fixture || 'study_room';
    if (world.fixtureId !== fx) {
      fixtureSelect.value = fx;
      world.loadFixture(fx);
      if (fx !== 'desk_stream') {
        view.value = 'room';
        preview.setView('room');
      }
    }
    if (shouldRender) {
      refreshOrchestrationPanels();
      preview.render();
    }
  });

  function startLegacy(name, startPaused = false) {
    if (!metadata.has(name)) throw new Error(`未知动作：${name}`);
    if (executor.currentRun && !executor.currentRun.settled) executor.cancel();
    preview.setOrchestrationLoopActive(false);
    if (world.fixtureId !== 'desk_stream') {
      world.loadFixture('desk_stream');
    } else {
      perf.basePoseHook = null;
    }

    active = null;
    activePlanRun = null;
    perf.penInHand = true;
    perf.recover();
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
    run.finished = perf.play(name, { force: true }).then((result) => {
      if (run === active) {
        active = null;
        settleFrames = paused ? 0 : 36;
        status.textContent = result.done ? '动作完成' : '动作中止';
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
    const plan = typeof planInput === 'string' ? builtinPlanMap.get(planInput) : planInput;
    if (!plan) throw new Error(`未知计划：${planInput}`);

    active = null;
    if (opts.autoLoadFixture && plan.fixture && world.fixtureId !== plan.fixture) {
      fixtureSelect.value = plan.fixture;
      world.loadFixture(plan.fixture, { seed: opts.seed ?? 42 });
    }

    eventList.replaceChildren();
    events = [];
    elapsed = 0;
    accumulator = 0;
    time.value = '0.00 s';
    settleFrames = 0;

    const handle = executor.startPlan(plan, { seed: opts.seed ?? 42, runId: opts.runId });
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

  function advance(frames, shouldRender = true) {
    for (let i = 0; i < frames && isAnyRunning(); i++) {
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
    accumulator = 0;
    status.textContent = '已暂停';
    refreshControls();
    advance(1);
  });
  action.addEventListener('change', () => {
    description.textContent = metadata.get(action.value).zh;
  });
  view.addEventListener('change', () => preview.setView(view.value));

  // Orchestration Panel UI events
  fixtureSelect.addEventListener('change', () => {
    if (executor.currentRun && !executor.currentRun.settled) executor.cancel();
    world.loadFixture(fixtureSelect.value);
    if (fixtureSelect.value === 'desk_stream') {
      view.value = 'front';
      preview.setView('front');
    } else if (view.value === 'front' || view.value === 'desk') {
      view.value = 'room';
      preview.setView('room');
    }
    status.textContent = `已加载场景：${fixtureSelect.value}`;
    if (shouldRender) {
      refreshOrchestrationPanels();
      preview.render();
    }
  });

  fixtureReset.addEventListener('click', () => {
    if (executor.currentRun && !executor.currentRun.settled) executor.cancel();
    world.loadFixture(fixtureSelect.value);
    status.textContent = `已重置场景：${fixtureSelect.value}`;
    if (shouldRender) {
      refreshOrchestrationPanels();
      preview.render();
    }
  });

  planSelect.addEventListener('change', () => {
    const p = builtinPlanMap.get(planSelect.value);
    if (!p) return;
    planJson.value = JSON.stringify(p, null, 2);
    if (p.fixture && p.fixture !== world.fixtureId) {
      fixtureSelect.value = p.fixture;
      world.loadFixture(p.fixture);
      view.value = p.fixture === 'desk_stream' ? 'front' : (p.fixture === 'study_room_court' ? 'court' : 'room');
      preview.setView(view.value);
    }
    if (shouldRender) {
      refreshOrchestrationPanels();
      preview.render();
    }
  });

  planValidateBtn.addEventListener('click', () => {
    try {
      const parsed = JSON.parse(planJson.value);
      const res = executor.validate(parsed);
      status.textContent = res.valid
        ? `校验通过 (${res.warnings.length ? '警告: ' + res.warnings.length : '无冲突'})`
        : `校验失败：${res.errors.join(' | ')}`;
    } catch (err) {
      status.textContent = `JSON 语法错误：${err.message}`;
    }
  });

  planRunBtn.addEventListener('click', () => {
    try {
      const parsed = JSON.parse(planJson.value);
      startOrchestratedPlan(parsed, { startPaused: false, autoLoadFixture: false });
    } catch (err) {
      status.textContent = `JSON 语法错误：${err.message}`;
    }
  });

  planCancelBtn.addEventListener('click', () => {
    if (executor.cancel()) {
      // Step recovery frames if paused so cancellation settles immediately on click
      if (paused) advance(36);
      status.textContent = '已请求安全取消';
      refreshControls();
      refreshOrchestrationPanels();
    }
  });

  planTraceBtn.addEventListener('click', () => {
    const tr = executor.getTrace();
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
    world.setDynamics({
      speed: spd,
      intensity: inten,
      elbowBias: dynElbow.value,
      shoulderMaxElevationDeg: Number(dynShoulderMax.value),
    });
    refreshOrchestrationPanels();
  }
  function syncUIFromDynamics() {
    const d = world.getDynamics();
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
    world.debug.setVisible(debugToggle.checked);
    preview.render();
  });

  function tick(now) {
    if (!paused && (isAnyRunning() || settleFrames > 0)) {
      accumulator += Math.min(0.1, (now - previousFrame) / 1000) * Number(speed.value);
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
    }
    previousFrame = now;
    requestAnimationFrame(tick);
  }

  // Public `window.motionLab` Deterministic Testing & Orchestration API (Spec §5.2)
  window.motionLab = {
    clips: [...metadata.keys()],
    plans: [...builtinPlanMap.keys()],
    getPlan: (id) => JSON.parse(JSON.stringify(builtinPlanMap.get(id) || null)),
    capabilities: () => ({
      bodyProfile: preview.bodyProfile,
      skills: preview.skillRegistry.list(),
      predicates: preview.predicates,
      fixtures: Object.keys(preview.fixtures),
    }),
    loadFixture(name, opts = {}) {
      if (executor.currentRun && !executor.currentRun.settled) executor.cancel();
      fixtureSelect.value = name;
      const obs = world.loadFixture(name, opts);
      syncUIFromDynamics();
      refreshOrchestrationPanels();
      preview.render();
      return obs;
    },
    setView(v) {
      view.value = v;
      preview.setView(v);
    },
    setDynamics(patch) {
      const d = world.setDynamics(patch);
      syncUIFromDynamics();
      refreshOrchestrationPanels();
      return d;
    },
    getDynamics: () => world.getDynamics(),
    setDebugOverlay(on) {
      debugToggle.checked = Boolean(on);
      world.debug.setVisible(on);
      preview.render();
    },
    validatePlan: (plan) => executor.validate(typeof plan === 'string' ? builtinPlanMap.get(plan) : plan),
    runPlan: (plan, opts = {}) => startOrchestratedPlan(plan, { startPaused: opts.autoPlay ? false : true, ...opts }),
    cancel: (runId) => executor.cancel(runId),
    trace: (runId) => executor.getTrace(runId),
    injectFault(kind, opts = {}) {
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
    play: (name) => startLegacy(name, true),
    step(frames = 1, opts = {}) {
      if (!Number.isInteger(frames) || frames < 1 || frames > 7200) {
        throw new RangeError('frames 必须是 1 到 7200 的整数');
      }
      paused = true;
      accumulator = 0;
      const doRender = opts?.render !== false;
      if (doRender) {
        if (isAnyRunning()) status.textContent = '已暂停';
        refreshControls();
      }
      advance(frames, doRender);
    },
    state: () => ({
      time: elapsed,
      body: perf.layers.body?.name ?? null,
      head: perf.layers.head?.name ?? null,
      headQuaternion: rig.nb('head').quaternion.toArray(),
      rightHand: rig.nb('rightHand').getWorldPosition(perf.P.R.pos.clone()).toArray(),
      events: [...events],
      fixture: world.fixtureId,
      runId: executor.currentRun?.id ?? null,
      planStatus: executor.currentRun?.status ?? null,
      observed: world.observeSummary(),
    }),
  };

  action.disabled = false;
  play.disabled = false;
  player.play.disabled = false;
  status.textContent = requested && !metadata.has(requested) ? `未知动作：${requested}` : '模型已就绪';
  if (metadata.has(requested)) {
    const startPaused = options.get('paused') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    startLegacy(requested, startPaused);
  }
  const requestedPlan = options.get('plan');
  if (builtinPlanMap.has(requestedPlan)) {
    switchMode('orchestration');
    planSelect.value = requestedPlan;
    const pl = builtinPlanMap.get(requestedPlan);
    planJson.value = JSON.stringify(pl, null, 2);
    if (pl.fixture) {
      fixtureSelect.value = pl.fixture;
      world.loadFixture(pl.fixture);
      if (pl.fixture !== 'desk_stream') {
        view.value = 'room';
        preview.setView('room');
      }
    }
    const startPaused = options.get('paused') === '1';
    startOrchestratedPlan(pl, { startPaused });
  }
  previousFrame = performance.now();
  requestAnimationFrame(tick);
} catch (error) {
  status.textContent = `无法启动预览：${error.message}`;
  console.error(error);
}
