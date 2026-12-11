import * as THREE from 'three';
import { loadRig, makeRng } from './stage/rig.js';
import { Performer } from './stage/actions.js';
import { Ink } from './stage/ink.js';

// World dimensions from Wu's STAGE_CONFIG. Keep prop and hand targets in the same frame.
const cfg = {
  camera: { pos: [0, 1.52, 1.55], look: [0, 1.23, 0] },
  desk: { top: 1, front: 0.75, depth: 0.72, width: 2.4, x: 0 },
  notebook: { x: 0.04, z: 0.42, rotY: 0.1, top: 1.012, w: 0.42, d: 0.3 },
  mug: { x: -0.36, z: 0.36, r: 0.042, h: 0.095, color: 0xe9e2d4, handleYaw: 2.4 },
  cup2: { x: 0.3, z: 0.22, push: [0.12, 0.04] },
  phone: { pos: [0.33, 1.004, 0.5], rest: [0.371, 0.352], yaw: 0.03, size: [0.074, 0.158, 0.0085],
    land: { x: 0.375, z: 0.335, yaw: 0.38 } },
  keyboard: [0.03, 1.025, 0.36],
};

function addDesk(scene) {
  const { desk, notebook } = cfg;
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(desk.width, 0.06, desk.depth),
    new THREE.MeshStandardMaterial({ color: 0x655149, roughness: 0.9 }),
  );
  mesh.position.set(desk.x, desk.top - 0.03, desk.front - desk.depth / 2);
  scene.add(mesh);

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
}

export async function createPreview(viewport, onClip) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
  viewport.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x283644);
  const camera = new THREE.PerspectiveCamera(34, 4 / 3, 0.03, 20);

  const key = new THREE.DirectionalLight(0xffecd9, 2.1);
  key.position.set(0.35, 2.4, 1.3);
  const rim = new THREE.DirectionalLight(0xa9d9ff, 1.2);
  rim.position.set(-0.8, 1.8, -0.9);
  scene.add(new THREE.HemisphereLight(0xfff8ef, 0x645768, 1.35), key, rim);
  addDesk(scene);

  const rng = makeRng(42);
  const model = new URL('./models/placeholder.vrm', import.meta.url);
  const rig = await loadRig(model.href, scene, cfg, rng);
  rig.phone.visible = true;
  const env = {
    cfg,
    points: {
      monitor: new THREE.Vector3(0.5, 1.28, 0.3),
      window: new THREE.Vector3(-0.98, 1.62, -1.39),
      phone: new THREE.Vector3(...cfg.phone.pos),
      keyboard: new THREE.Vector3(...cfg.keyboard),
    },
    // Camera-facing gestures stay aimed at the stream lens when the inspection camera changes.
    camPos: () => new THREE.Vector3(...cfg.camera.pos),
    phoneLight() { rig.phoneFlare = 1; },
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

  function render() {
    renderer.render(scene, camera);
  }
  function setView(view) {
    if (view === 'desk') {
      camera.position.set(0.83, 1.91, 1.47);
      camera.lookAt(0, 1.23, 0.23);
    } else {
      camera.position.set(...cfg.camera.pos);
      camera.lookAt(...cfg.camera.look);
    }
    render();
  }
  function update(dt) {
    perf.update(dt);
    ink.update(perf.P.penHeld >= 0.999 && !rig.frozen);
    rig.phoneFlare = Math.max(0, (rig.phoneFlare || 0) - dt * 2);
  }

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = viewport;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    render();
  };
  setView('front');
  resize();
  new ResizeObserver(resize).observe(viewport);
  return { perf, rig, update, render, setView };
}
