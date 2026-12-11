import { ACTIONS, CLIPS } from './stage/actions.js';
import { moduleActions } from './motions/index.js';
import { createPreview } from './scene.js';
import { createPlayer } from './player.js';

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
let active = null;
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
  if (eventList.children.length > 7) eventList.lastElementChild.remove();
}

try {
  const viewport = document.querySelector('#viewport');
  const player = createPlayer(viewport);
  const preview = await createPreview(viewport, player, (name, on) => {
    if (active) log(on ? '开始' : '结束', name);
  });
  const { perf, rig } = preview;
  for (const event of ['motionCue', 'pagelift', 'pageland', 'sip', 'cupup', 'cupdown', 'key', 'penclick']) {
    perf.on(event, (payload) => {
      if (active) log(event, payload.phase || (payload.enter ? 'Enter' : ''));
    });
  }

  function refreshControls() {
    pause.disabled = !active;
    step.disabled = !active;
    pause.textContent = paused ? '继续' : '暂停';
    player.setPlaying(Boolean(active && !paused));
  }

  function start(name, startPaused = false) {
    if (!metadata.has(name)) throw new Error(`未知动作：${name}`);
    active = null;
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

  function advance(frames) {
    for (let i = 0; i < frames && active; i++) {
      elapsed += frame;
      preview.update(frame);
      if (!perf.layers.head && !perf.layers.body) break;
      // A head overlay finishes while its base writing clip is still active.
      if (metadata.get(active.name).layer === 'head' && !perf.layers.head) break;
    }
    time.value = `${elapsed.toFixed(2)} s`;
    preview.render();
  }

  play.addEventListener('click', () => start(action.value));
  function togglePause() {
    paused = !paused;
    accumulator = 0;
    status.textContent = paused ? '已暂停' : '播放中';
    refreshControls();
  }
  pause.addEventListener('click', togglePause);
  player.play.addEventListener('click', () => {
    if (active) togglePause();
    else start(action.value);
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

  function tick(now) {
    if (!paused && (active || settleFrames > 0)) {
      accumulator += Math.min(0.1, (now - previousFrame) / 1000) * Number(speed.value);
      const count = Math.floor(accumulator / frame);
      if (count > 0) {
        accumulator -= count * frame;
        if (active) advance(count);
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

  window.motionLab = {
    clips: [...metadata.keys()],
    play: (name) => start(name, true),
    step(frames = 1) {
      if (!Number.isInteger(frames) || frames < 1 || frames > 3600) {
        throw new RangeError('frames 必须是 1 到 3600 的整数');
      }
      paused = true;
      accumulator = 0;
      if (active) status.textContent = '已暂停';
      refreshControls();
      advance(frames);
    },
    state: () => ({
      time: elapsed,
      body: perf.layers.body?.name ?? null,
      head: perf.layers.head?.name ?? null,
      headQuaternion: rig.nb('head').quaternion.toArray(),
      rightHand: rig.nb('rightHand').getWorldPosition(perf.P.R.pos.clone()).toArray(),
      events: [...events],
    }),
  };

  action.disabled = false;
  play.disabled = false;
  player.play.disabled = false;
  status.textContent = requested && !metadata.has(requested) ? `未知动作：${requested}` : '模型已就绪';
  if (metadata.has(requested)) {
    const startPaused = options.get('paused') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    start(requested, startPaused);
  }
  previousFrame = performance.now();
  requestAnimationFrame(tick);
} catch (error) {
  status.textContent = `无法启动预览：${error.message}`;
  console.error(error);
}
