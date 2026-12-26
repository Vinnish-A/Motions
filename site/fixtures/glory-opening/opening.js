import * as T from 'three';
import { cfg as defaults, MODEL_VARIANTS } from '../../scene.js';
import { loadRig, makeRng } from '../../stage/rig.js';
import { Performer } from '../../stage/actions.js';
import { Ink } from '../../stage/ink.js';
import '../../motions/index.js';
import { oldPen } from '../../motions/glory_opening.js';
import { createOpeningRoom } from './room.js';
import { ensurePenHolderProp } from '../pen-holder-prop.js';
import { spiritHand } from './hand.js';

const V = T.Vector3,
  { smoothstep: w, clamp } = T.MathUtils;
const ID = 'glory_opening';
// Continuous first-person path. Remain on the chair side of the desk.
// Never cross the performer to manufacture a reverse shot.
const shots = [
  [0, 0.56, 0.18, -1.2, 0.12, 0.74, -0.19, 65],
  [2.5, 0.52, 0.86, -1.1, 0.12, 1.03, -0.12, 62],
  [5.7, 0.38, 1.55, -0.94, 0.08, 1.34, 0.1, 58],
  [9.3, 0.46, 1.56, -0.62, 0.03, 1.375, 0.1, 53],
  [10.3, 0.5, 1.53, -0.5, 0.04, 1.42, 0.06, 50],
  [11.5, 0.5, 1.53, -0.5, 0.04, 1.42, 0.06, 50],
  [13.5, 0.52, 1.6, -0.24, 0.22, 1.24, 0.36, 52],
  [15.1, 0.5, 1.56, -0.14, 0.26, 1.156, 0.448, 47],
  [17.5, 0.48, 1.54, -0.12, 0.266, 1.16, 0.438, 47],
  [23, 0.48, 1.54, -0.12, 0.266, 1.16, 0.438, 47],
  [24.8, 0.53, 1.56, -0.27, 0.17, 1.33, 0.19, 53],
  [26.6, 0.49, 1.53, -0.44, 0.04, 1.42, 0.07, 48],
  [29, 0.48, 1.53, -0.48, 0.04, 1.415, 0.07, 48],
  [31, 0.46, 1.57, -0.52, 0.02, 1.38, 0.1, 52],
  [33, 0.23, 1.78, -0.4, -0.09, 1.33, 0.38, 54],
  [35, -0.246, 1.69, -0.27, -0.145, 1.323, 0.57, 48],
  [36.6, -0.304, 1.5, -0.08, -0.18, 1.319, 0.638, 41],
  [38, -0.298, 1.45, -0.052, -0.18, 1.319, 0.638, 37],
];
function lens(camera, time, look) {
  const i = Math.min(
    shots.length - 2,
    Math.max(
      0,
      shots.findLastIndex((k) => k[0] <= time),
    ),
  );
  const before = shots[Math.max(0, i - 1)],
    a = shots[i],
    b = shots[i + 1],
    after = shots[Math.min(shots.length - 1, i + 2)];
  const dt = b[0] - a[0],
    u = clamp((time - a[0]) / dt, 0, 1);
  // Shape-preserving Hermite interpolation keeps velocity through a lean,
  // brakes at the pen and never overshoots a held viewpoint.
  const slope = (x, y) => (x * y <= 0 ? 0 : (2 * x * y) / (x + y));
  function value(k) {
    const s = (b[k] - a[k]) / dt;
    const v = i ? slope((a[k] - before[k]) / (a[0] - before[0]), s) : 0;
    const z = i + 2 < shots.length ? slope(s, (after[k] - b[k]) / (after[0] - b[0])) : 0;
    return a[k] + dt * u * (v + u * (3 * s - 2 * v - z + u * (v + z - 2 * s)));
  }
  const fade = 1 - w(time, 32, 37.6);
  const breath = 0.0047 * fade,
    flinch = 0.026 * Math.exp(-Math.pow((time - 9.64) / 0.26, 2));
  camera.position.set(
    value(1) + Math.sin(time * 1.57) * breath,
    value(2) + Math.sin(time * 2.63) * breath,
    value(3) - flinch,
  );
  camera.fov =
    (2 * Math.atan(Math.tan((value(7) * Math.PI) / 360) * Math.max(1, 1.04 / camera.aspect)) * 180) / Math.PI;
  camera.lookAt(value(4), value(5), value(6));
  const roam = (0.068 + 0.68 * (1 - w(time, 6.9, 9.1))) * fade;
  camera.rotateY(look.x * roam);
  camera.rotateX(look.y * roam * 0.63);
  camera.rotateZ(-0.13 * (1 - w(time, 0, 4)) + 0.006 * fade * Math.sin(time * 2.1));
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
}

export async function createOpening({ host, screenTexture, onCue = () => {} }) {
  const cfg = structuredClone(defaults),
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(58, 1, 0.012, 15);
  scene.background = new T.Color(0x0d101a);
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.localClippingEnabled = true;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
  host.append(canvas);
  const resize = () => {
    const width = host.clientWidth || innerWidth,
      height = host.clientHeight || innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
  };
  resize();
  const rng = makeRng(1030);
  const rig = await loadRig(MODEL_VARIANTS.momo.url, scene, cfg, rng);
  rig.deskMask.visible = false;
  rig.phone.visible = true;
  const env = {
    cfg,
    camPos: () => camera.position.clone(),
    points: {
      monitor: new V(-0.18, 1.32, 0.638),
      window: new V(-0.98, 1.54, -1.39),
      keyboard: new V(...cfg.keyboard),
      phone: new V(...cfg.phone.pos),
    },
  };
  const perf = new Performer(rig, env, rng);
  perf.idle(false);
  const bedroom = createOpeningRoom({ scene, renderer, stage: { rig, cfg, perf, camera } });
  await bedroom.ready;
  const ink = new Ink(scene, perf.writer, rig, 43);
  ink.prefill();
  const ghost = await spiritHand(rig);
  scene.add(ghost.root);
  const holder = ensurePenHolderProp(rig, cfg);
  holder.resetUpright(-0.024, -0.036);
  // The short refills and the long amber pen sit at different depths.
  // Keep the shared prop and all its contact transforms unchanged outside this set.
  for (const { mesh, index } of holder.pens) {
    if (index) {
      const factor = [1, 0.82, 0.86, 0.81, 0.79][index];
      mesh.scale.y = factor;
      for (const part of mesh.children) part.position.y -= ((1 - factor) * 0.069) / factor;
    } else {
      for (const part of mesh.children) part.position.y += 0.024;
      const barrel = mesh.children[1].material;
      barrel.emissive.setHex(0xffad13);
      barrel.emissiveIntensity = 0.76;
      barrel.opacity = 0.95;
      mesh.scale.x = mesh.scale.z = 1.23;
      const amber = new T.PointLight(0xffb640, 0.021, 0.28, 2);
      amber.position.set(0.009, 0.078, 0.008);
      mesh.add(amber);
    }
  }
  const cap = oldPen(rig, cfg);
  const aim = new T.Vector2(),
    look = new T.Vector2();
  const attempt = { start: -1, release: -1, dx: 0, dy: 0, manual: false };
  let t = 0,
    paused = false,
    running = false,
    speed = 1,
    lastFeed = -1,
    frame = 0,
    prior = 0;
  let finished,
    failed,
    playing,
    press = null,
    disposed = false,
    missed = false;
  const scope = new AbortController();
  function cue(phase) {
    onCue(phase, { time: t, manual: attempt.manual });
  }
  const off = perf.on('motionCue', (e) => cue(e.phase));
  const setScreen = (texture) => {
    screenTexture = texture;
    bedroom.setScreen(texture);
  };
  if (screenTexture) setScreen(screenTexture);
  function grab(held = false) {
    if (t < 17.5 || t > 21.5 || attempt.start >= 0) return false;
    Object.assign(attempt, { start: t, release: held ? Infinity : t, manual: true, dx: 0, dy: 0 });
    missed = false;
    return true;
  }
  function draw() {
    ghost.pose(camera, t, cap, attempt);
    if (screenTexture && (t - lastFeed > 0.085 || t >= 38)) {
      bedroom.paintFeed(screenTexture.image.getContext('2d'));
      screenTexture.needsUpdate = true;
      lastFeed = t;
    }
    renderer.render(scene, camera);
  }
  function update(dt) {
    WW.action.frame('momo', ID, () => {
      while (dt > 1e-7) {
        const interval = Math.min(dt, 1 / 30);
        t += interval;
        dt -= interval;
        look.lerp(aim, 1 - Math.exp(-interval * 6));
        lens(camera, t, look);
        if (t >= 17.5 && press && !press.grab && attempt.start < 0) press.grab = grab(true);
        if (t >= 21 && attempt.start < 0) attempt.start = t;
        perf.update(interval);
        ink.update(perf.writeActive);
        if (
          attempt.start >= 0 &&
          !missed &&
          t - attempt.start >= Math.min(1.91, Math.max(1.05, attempt.release - attempt.start))
        ) {
          missed = true;
          perf.emit('motionCue', { phase: 'ghost_miss' });
        }
      }
      draw();
    });
  }
  function tick(now) {
    if (!running) return;
    try {
      const dt = prior ? Math.min(0.12, Math.max(0, (now - prior) / 1000)) : 0;
      prior = now;
      if (!document.hidden && !paused) update(Math.min(38.001 - t, dt * speed));
      if (running) frame = requestAnimationFrame(tick);
    } catch (e) {
      running = false;
      failed(e);
    }
  }
  function bind(el, type, fn) {
    el.addEventListener(type, fn, { signal: scope.signal });
  }
  bind(window, 'resize', () => {
    resize();
    lens(camera, t, look);
    draw();
  });
  bind(document, 'visibilitychange', () => {
    prior = 0;
  });
  bind(canvas, 'pointerdown', (e) => {
    if (!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    press = { x: e.clientX, y: e.clientY, id: e.pointerId, grab: grab(true) };
  });
  bind(canvas, 'pointermove', (e) => {
    if (press?.grab && press.id === e.pointerId) {
      attempt.dx = clamp((e.clientX - press.x) / 120, -1, 1);
      attempt.dy = clamp((e.clientY - press.y) / 110, -1, 1);
    } else if (e.pointerType === 'mouse' || press) {
      const r = canvas.getBoundingClientRect();
      aim.set(1 - (2 * (e.clientX - r.left)) / r.width, 1 - (2 * (e.clientY - r.top)) / r.height);
    }
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    bind(canvas, event, () => {
      if (press?.grab) attempt.release = t;
      press = null;
    });
  bind(canvas, 'pointerleave', () => aim.set(0, 0));
  lens(camera, 0, look);
  for (let i = 0; i < 45; i++) perf.update(1 / 30);
  draw();
  return {
    get time() {
      return t;
    },
    stage: { rig, perf, camera, scene, renderer, bedroom, ghost, cap, attempt },
    grab,
    setScreen,
    setSpeed(value) {
      speed = clamp(value, 0.05, 20);
    },
    pause(flag = true) {
      paused = flag;
      prior = 0;
    },
    advanceTo(time) {
      if (!paused || !running || time < t) throw Error('Pause an active shot and advance forward');
      update((time >= 38 ? 38.001 : time) - t);
    },
    play() {
      if (playing) return playing;
      playing = new Promise((resolve, reject) => {
        finished = resolve;
        failed = reject;
      });
      running = true;
      perf.play(ID, { force: true, now: true, attempt }).then((result) => {
        if (!running) return;
        running = false;
        cancelAnimationFrame(frame);
        WW.action.endTrack('momo', result.done);
        if (result.done) finished();
        else failed(new Error('Opening clip could not finish: ' + (result.error || 'interrupted')));
      });
      frame = requestAnimationFrame(tick);
      return playing;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      scope.abort();
      off();
      if (running) {
        running = false;
        perf.cancelClip(ID);
        WW.action.endTrack('momo', false);
        failed(new DOMException('Opening interrupted', 'AbortError'));
      }
      bedroom.dispose();
      const assets = new Set();
      scene.traverse((o) => {
        if (o.skeleton) assets.add(o.skeleton);
        if (o.geometry) assets.add(o.geometry);
        for (const mat of [].concat(o.material || [])) {
          assets.add(mat);
          for (const map of Object.values(mat)) if (map?.isTexture) assets.add(map);
        }
      });
      for (const resource of assets) resource.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
