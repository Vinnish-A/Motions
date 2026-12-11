import * as THREE from 'three';
import { probeBodyProfile } from './orchestration/body-profile.js';
import { PlanExecutor } from './orchestration/executor.js';
import { KNOWN_PREDICATES } from './orchestration/predicates.js';
import { FIXTURE_PRESETS, WorldState } from './orchestration/world-state.js';
import { buildRoom } from './room.js';
import { createSkillRegistry } from './skills/index.js';
import { Performer } from './stage/actions.js';
import { Ink } from './stage/ink.js';
import { loadRig, makeRng } from './stage/rig.js';

// World dimensions from Wu's STAGE_CONFIG. Keep prop and hand targets in the same frame.
const cfg = {
  camera: { pos: [0, 1.52, 1.55], look: [0, 1.27, 0] },
  desk: { top: 1, front: 0.75, depth: 0.72, width: 2.4, x: 0 },
  notebook: { x: 0.04, z: 0.42, rotY: 0.1, top: 1.012, w: 0.42, d: 0.3 },
  mug: { x: -0.36, z: 0.36, r: 0.042, h: 0.095, color: 0xe9e2d4, handleYaw: 2.4 },
  cup2: { x: 0.3, z: 0.22, push: [0.12, 0.04] },
  phone: { pos: [0.33, 1.004, 0.5], rest: [0.371, 0.352], yaw: 0.03, size: [0.074, 0.158, 0.0085],
    land: { x: 0.375, z: 0.335, yaw: 0.38 } },
  keyboard: [0.03, 1.025, 0.36],
};

function addDesk(scene) {
  const { notebook } = cfg;
  const paper = new THREE.Group();
  paper.position.set(notebook.x, notebook.top, notebook.z);
  paper.rotation.y = notebook.rotY;
  const pages = new THREE.Mesh(
    new THREE.BoxGeometry(notebook.w, 0.012, notebook.d),
    new THREE.MeshStandardMaterial({ color: 0xe7dfcc }),
  );
  pages.position.y = -0.006;
  paper.add(pages);
  const spine = new THREE.Mesh(
    new THREE.BoxGeometry(0.002, 0.001, notebook.d),
    new THREE.MeshBasicMaterial({ color: 0xb1a797 }),
  );
  paper.add(spine);
  scene.add(paper);
  return paper;
}

export async function createPreview(viewport, player, onClip) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.localClippingEnabled = true;
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
  viewport.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x283644);
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.03, 25);
  const streamCamera = camera.clone();
  streamCamera.position.set(...cfg.camera.pos);
  streamCamera.lookAt(...cfg.camera.look);
  streamCamera.updateMatrixWorld();

  let knobPosition;
  // Aim in the live camera even while inspecting the same motion from above.
  function volumeTarget(depth) {
    const [x, y] = knobPosition;
    const origin = streamCamera.position;
    const direction = new THREE.Vector3(2 * x - 1, 1 - 2 * y, 0.5)
      .unproject(streamCamera).sub(origin);
    return direction.multiplyScalar((depth - origin.z) / direction.z).add(origin);
  }

  const key = new THREE.DirectionalLight(0xffecd9, 1.25);
  key.position.set(0.35, 2.4, 1.3);
  const rim = new THREE.DirectionalLight(0x9cb4f0, 0.65);
  rim.position.set(-0.8, 1.8, -0.9);
  const lamp = new THREE.PointLight(0xffdfb3, 0.075, 0.85);
  lamp.position.set(0.24, 1.41, -0.08);
  scene.add(new THREE.HemisphereLight(0xb5c3dc, 0x554c46, 0.95), key, rim, lamp);

  const legacyRoomGroup = buildRoom(cfg.desk);
  scene.add(legacyRoomGroup);
  const legacyPaperGroup = addDesk(scene);

  const rng = makeRng(42);
  const model = new URL('./models/placeholder.vrm', import.meta.url);
  const rig = await loadRig(model.href, scene, cfg, rng);
  rig.phone.visible = true;

  // Same wardrobe mask as Wu, projected from the actual rear edge of the preview desk.
  // Disabled dynamically in full-body `study_room` mode so legs/feet/walking are never clipped!
  const { desk } = cfg;
  const rear = desk.front - desk.depth;
  const leftEdge = new THREE.Vector3(desk.x - desk.width / 2, desk.top, rear);
  const rightEdge = new THREE.Vector3(desk.x + desk.width / 2, desk.top, rear);
  const aboveDesk = new THREE.Vector3(desk.x, desk.top + 1, rear);
  const deskEdge = new THREE.Plane();
  const torsoMask = [
    deskEdge,
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), desk.x - 0.115),
    new THREE.Plane(new THREE.Vector3(1, 0, 0), -desk.x - 0.115),
    new THREE.Plane(new THREE.Vector3(0, 0, 1), -rear - 0.17),
  ];
  const clippedClothes = [];
  const clippedTorsoSkins = [];
  rig.vrm.scene.traverse((node) => {
    for (const material of [].concat(node.material || [])) {
      if (/^(Tops|Bottoms)_/.test(material.name)) {
        material.clipping = true;
        material.clippingPlanes = [deskEdge];
        clippedClothes.push(material);
      } else if (/^Body_.*_SKIN$/.test(material.name)) {
        material.clipping = true;
        material.clippingPlanes = torsoMask;
        material.clipIntersection = true;
        clippedTorsoSkins.push(material);
      }
    }
  });

  function setWardrobeClip(enabled) {
    for (const m of clippedClothes) {
      m.clippingPlanes = enabled ? [deskEdge] : [];
      m.needsUpdate = true;
    }
    for (const m of clippedTorsoSkins) {
      m.clippingPlanes = enabled ? torsoMask : [];
      m.needsUpdate = true;
    }
  }

  const env = {
    cfg,
    points: {
      monitor: new THREE.Vector3(0.5, 1.28, 0.3),
      window: new THREE.Vector3(-0.98, 1.62, -1.39),
      phone: new THREE.Vector3(...cfg.phone.pos),
      keyboard: new THREE.Vector3(...cfg.keyboard),
    },
    camPos: () => new THREE.Vector3(...cfg.camera.pos),
    phoneLight() { rig.phoneFlare = 1; },
    showVolumeSlider(value, completed) {
      player.animateVolume(value, completed);
      if (value != null) knobPosition = player.knobPosition();
    },
    volumeTarget,
    onClip,
  };
  const perf = new Performer(rig, env, rng);
  perf.idle(false);
  const ink = new Ink(scene, perf.writer, rig, 43);
  ink.prefill();
  perf.on('pagelift', ({ dir }) => {
    rig.pageBlank();
    if (dir > 0) {
      ink.stampOnto(rig.pageCanvas.getContext('2d'), rig.pageCanvas.width, rig.pageCanvas.height, ...rig.pageSize);
      rig.pageTex.needsUpdate = true;
      ink.clear();
    }
  });
  perf.on('pageland', ({ dir }) => {
    if (dir < 0) {
      ink.fillPage();
      perf.writer.pageFull = true;
    }
  });

  // Initialize Phase 1 Orchestration Kernel, BodyProfile, WorldState & SkillRegistry
  const bodyProfile = probeBodyProfile(rig);
  const skillRegistry = createSkillRegistry();
  const world = new WorldState({
    scene,
    rig,
    perf,
    player,
    bodyProfile,
    legacyRoomGroup,
    legacyPaperGroup,
    setWardrobeClip,
  });
  const executor = new PlanExecutor({ world, skillRegistry, bodyProfile });

  perf.orchestrationDriveHook = null;

  function setOrchestrationLoopActive(on) {
    world._planRunning = Boolean(on);
    if (on) {
      perf.orchestrationDriveHook = (P, dt) => {
        executor.stepPreRig(dt);
        world.joints.applyPreRig(P, world);
      };
    } else {
      perf.orchestrationDriveHook = null;
    }
  }

  function render() {
    renderer.render(scene, camera);
  }
  function setView(view) {
    viewport.dataset.view = view;
    if (view === 'desk') {
      camera.fov = 37;
      camera.position.set(0.91, 1.95, 1.68);
      camera.lookAt(0, 1.27, 0.23);
    } else if (view === 'room') {
      camera.fov = 44;
      camera.position.set(1.25, 1.88, 2.15);
      camera.lookAt(-0.42, 0.78, 0.22);
    } else if (view === 'side') {
      camera.fov = 42;
      camera.position.set(0.55, 1.38, 2.05);
      camera.lookAt(-0.82, 0.85, 0.48);
    } else if (view === 'court') {
      camera.fov = 48;
      camera.position.set(1.42, 1.96, 2.38);
      camera.lookAt(-0.42, 1.14, 0.32);
    } else if (view === 'top') {
      camera.fov = 46;
      camera.position.set(-0.35, 3.35, 0.28);
      camera.lookAt(-0.35, 0.25, 0.22);
    } else {
      camera.fov = streamCamera.fov;
      camera.position.set(...cfg.camera.pos);
      camera.lookAt(...cfg.camera.look);
    }
    camera.updateProjectionMatrix();
    deskEdge.setFromCoplanarPoints(camera.position, leftEdge, rightEdge);
    if (deskEdge.distanceToPoint(aboveDesk) < 0) deskEdge.negate();
    render();
  }
  function update(dt) {
    const runningPlan = Boolean(executor.currentRun && !executor.currentRun.settled);
    if (runningPlan && !perf.orchestrationDriveHook) setOrchestrationLoopActive(true);
    perf.update(dt);
    if (world.orchestrationActive || runningPlan) {
      world.postRigStep(dt);
    }
    if (runningPlan) {
      executor.stepPostRig(dt);
      if (!executor.currentRun || executor.currentRun.settled) {
        setOrchestrationLoopActive(false);
      }
    }
    ink.update(perf.P.penHeld >= 0.999 && !rig.frozen);
    rig.phoneFlare = Math.max(0, (rig.phoneFlare || 0) - dt * 2);
  }

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = viewport;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = streamCamera.aspect = width / height;
    camera.updateProjectionMatrix();
    streamCamera.updateProjectionMatrix();
    render();
  };
  setView('front');
  resize();
  new ResizeObserver(resize).observe(viewport);

  return {
    perf,
    rig,
    ink,
    bodyProfile,
    skillRegistry,
    world,
    executor,
    fixtures: FIXTURE_PRESETS,
    predicates: [...KNOWN_PREDICATES],
    setOrchestrationLoopActive,
    update,
    render,
    setView,
  };
}
