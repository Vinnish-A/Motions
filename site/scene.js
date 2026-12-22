import * as THREE from 'three';
import { EyeStateController } from './eye-state.js';
import { HORROR_MODES, HorrorController } from './horror/horror-controller.js';
import { probeBodyProfile } from './orchestration/body-profile.js';
import { PlanExecutor } from './orchestration/executor.js';
import { createMogentsBridge, MOGENTS_3D_EFFECTORS } from './orchestration/mogents-bridge.js';
import { KNOWN_PREDICATES } from './orchestration/predicates.js';
import { FIXTURE_PRESETS, WorldState } from './orchestration/world-state.js';
import { buildRoom } from './room.js';
import { createSkillRegistry } from './skills/index.js';
import { Performer } from './stage/actions.js';
import { installIbHoldHooks } from './motions/live-room-suite.js';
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

export const MODEL_VARIANTS = {
  momo: {
    id: 'momo',
    label: '寞寞精修正式版 (momo-aloof.vrm)',
    url: new URL('./models/momo-aloof.vrm', import.meta.url).href,
  },
  wraith: {
    id: 'wraith',
    label: '中式白衣女鬼终局版 (momo-wraith.vrm)',
    url: new URL('./models/momo-wraith.vrm', import.meta.url).href,
  },
};

function buildNotebookSpreadTexture() {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 730;
  const c = cv.getContext('2d');

  c.fillStyle = '#ece4d3';
  c.fillRect(0, 0, cv.width, cv.height);

  const mid = cv.width / 2;
  const g = c.createLinearGradient(mid - 36, 0, mid + 36, 0);
  g.addColorStop(0, 'rgba(90, 78, 64, 0)');
  g.addColorStop(0.45, 'rgba(80, 68, 56, 0.14)');
  g.addColorStop(0.5, 'rgba(58, 48, 40, 0.24)');
  g.addColorStop(0.55, 'rgba(80, 68, 56, 0.14)');
  g.addColorStop(1, 'rgba(90, 78, 64, 0)');
  c.fillStyle = g;
  c.fillRect(mid - 36, 0, 72, cv.height);

  c.strokeStyle = 'rgba(116, 134, 158, 0.30)';
  c.lineWidth = 1.6;
  for (let y = 74; y < cv.height - 34; y += 28) {
    c.beginPath();
    c.moveTo(28, y);
    c.lineTo(mid - 22, y);
    c.moveTo(mid + 22, y);
    c.lineTo(cv.width - 28, y);
    c.stroke();
  }
  c.strokeStyle = 'rgba(176, 118, 112, 0.26)';
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(28, 54);
  c.lineTo(mid - 22, 54);
  c.moveTo(mid + 22, 54);
  c.lineTo(cv.width - 28, 54);
  c.stroke();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function addDesk(scene) {
  const { notebook } = cfg;
  const paper = new THREE.Group();
  paper.position.set(notebook.x, notebook.top, notebook.z);
  paper.rotation.y = notebook.rotY;

  const cover = new THREE.Mesh(
    new THREE.BoxGeometry(notebook.w + 0.014, 0.0026, notebook.d + 0.012),
    new THREE.MeshStandardMaterial({ color: 0x384657, roughness: 0.78 }),
  );
  cover.position.y = -0.0107;
  paper.add(cover);

  const pageSideMat = new THREE.MeshStandardMaterial({ color: 0xdfd6c3, roughness: 0.9 });
  const pageTopMat = new THREE.MeshStandardMaterial({ map: buildNotebookSpreadTexture(), roughness: 0.88 });
  const pages = new THREE.Mesh(
    new THREE.BoxGeometry(notebook.w, 0.0096, notebook.d),
    [pageSideMat, pageSideMat, pageTopMat, pageSideMat, pageSideMat, pageSideMat],
  );
  pages.position.y = -0.0048;
  paper.add(pages);

  const spine = new THREE.Mesh(
    new THREE.BoxGeometry(0.0024, 0.001, notebook.d),
    new THREE.MeshBasicMaterial({ color: 0xa69b8a }),
  );
  paper.add(spine);

  const ribbon = new THREE.Mesh(
    new THREE.BoxGeometry(0.009, 0.0008, 0.042),
    new THREE.MeshStandardMaterial({ color: 0x8b3e42, roughness: 0.65 }),
  );
  ribbon.position.set(0.008, -0.0112, notebook.d / 2 + 0.016);
  ribbon.rotation.y = 0.18;
  paper.add(ribbon);

  scene.add(paper);
  return paper;
}

export async function createPreview(viewport, player, onClip, initialModelId = 'momo') {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.localClippingEnabled = true;
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
  viewport.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x283644);
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.02, 25);
  scene.add(camera);
  const ibCutQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 0.4),
    new THREE.MeshBasicMaterial({
      color: 0x010205,
      transparent: true,
      opacity: 1.0,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  ibCutQuad.name = 'ib_blackout_cut_quad';
  ibCutQuad.position.set(0, 0, -0.05);
  ibCutQuad.renderOrder = 99999;
  ibCutQuad.frustumCulled = false;
  ibCutQuad.visible = false;
  camera.add(ibCutQuad);
  const streamCamera = camera.clone();
  streamCamera.position.set(...cfg.camera.pos);
  streamCamera.lookAt(...cfg.camera.look);
  streamCamera.updateMatrixWorld();

  let knobPosition;
  function volumeTarget(depth) {
    const [x, y] = knobPosition;
    const origin = streamCamera.position;
    const direction = new THREE.Vector3(2 * x - 1, 1 - 2 * y, 0.5)
      .unproject(streamCamera).sub(origin);
    return direction.multiplyScalar((depth - origin.z) / direction.z).add(origin);
  }

  const hemi = new THREE.HemisphereLight(0xb5c3dc, 0x554c46, 0.95);
  const key = new THREE.DirectionalLight(0xffecd9, 1.25);
  key.position.set(0.35, 2.4, 1.3);
  const rim = new THREE.DirectionalLight(0x9cb4f0, 0.65);
  rim.position.set(-0.8, 1.8, -0.9);
  const lamp = new THREE.PointLight(0xffdfb3, 0.09, 1.05, 0.65);
  lamp.position.set(0.22, 1.38, 0.20);
  const monitorLight = new THREE.PointLight(0x7ca6dc, 0.035, 0.72, 0.8);
  monitorLight.position.set(0.38, 1.24, 0.16);
  const ibRimLight = new THREE.PointLight(0x88c0ff, 0.0, 1.85);
  ibRimLight.position.set(0.0, 1.18, 1.06);
  const ibBackRim = new THREE.DirectionalLight(0x6da6f8, 0.0);
  ibBackRim.position.set(0.25, 1.55, 1.45);
  scene.add(hemi, key, rim, lamp, monitorLight, ibRimLight, ibBackRim);

  const legacyRoomGroup = buildRoom(cfg.desk);
  scene.add(legacyRoomGroup);
  const deskDepthOcc = new THREE.Mesh(
    new THREE.BoxGeometry(cfg.desk.width, 1.2, cfg.desk.depth),
    new THREE.MeshBasicMaterial({ colorWrite: false }),
  );
  deskDepthOcc.position.set(cfg.desk.x, cfg.desk.top - 0.601, cfg.desk.front - cfg.desk.depth / 2);
  deskDepthOcc.renderOrder = -10;
  deskDepthOcc.name = 'desk_depth_occluder';
  legacyRoomGroup.add(deskDepthOcc);
  const legacyPaperGroup = addDesk(scene);

  const { desk } = cfg;
  const rear = desk.front - desk.depth;
  const leftEdge = new THREE.Vector3(desk.x - desk.width / 2, desk.top, rear);
  const rightEdge = new THREE.Vector3(desk.x + desk.width / 2, desk.top, rear);
  const aboveDesk = new THREE.Vector3(desk.x, desk.top + 1, rear);
  const deskEdge = new THREE.Plane();

  let rig = null;
  let perf = null;
  let ink = null;
  let eyeController = null;
  let horrorController = null;
  let bodyProfile = null;
  const skillRegistry = createSkillRegistry();
  let world = null;
  let executor = null;
  let currentModelId = MODEL_VARIANTS[initialModelId] ? initialModelId : 'momo';
  let currentLighting = 'stream';
  let currentLampOmen = 'normal';
  let ibLightingApplied = false;
  let currentView = 'front';
  let wardrobeClipEnabled = true;
  let clippedClothes = [];
  const perfListeners = [];
  let orchEventListener = null;

  const env = {
    cfg,
    points: {
      monitor: new THREE.Vector3(0.56, 1.23, 0.14),
      window: new THREE.Vector3(-0.98, 1.54, -1.39),
      curtain: new THREE.Vector3(-0.54, 1.54, -1.34),
      phone: new THREE.Vector3(...cfg.phone.pos),
      keyboard: new THREE.Vector3(...cfg.keyboard),
    },
    camPos: () => camera.position.clone(),
    phoneLight() { if (rig) rig.phoneFlare = 1; },
    showVolumeSlider(value, completed) {
      player.animateVolume(value, completed);
      if (value != null) knobPosition = player.knobPosition();
    },
    volumeTarget,
    setView: (v) => setView(v),
    getView: () => currentView,
    setLampOmen: (mode = 'normal') => setLampOmen(mode),
    setCurtainHorror: (mode, intensity = 0.95) => {
      return legacyRoomGroup.userData?.setCurtainHorror?.(mode, intensity);
    },
    setHorrorMode: (mode, opts = {}) => {
      if (!horrorController) return null;
      return horrorController.setMode(mode, opts);
    },
    setBlackout: (on) => {
      if (!horrorController) return false;
      return horrorController.setBlackout(on);
    },
    triggerDeskBump: (intensity = 1.0) => {
      legacyRoomGroup.userData?.triggerDeskBump?.(intensity);
      rig?._sharedPenHolderProp?.triggerDeskBump?.(intensity);
    },
    setChairOffset: (dx = 0, dy = 0, dz = 0, yaw = 0) => {
      legacyRoomGroup.userData?.setChairOffset?.(dx, dy, dz, yaw);
    },
    resetChairAndDesk: () => {
      legacyRoomGroup.userData?.resetDeskShake?.();
      legacyRoomGroup.userData?.resetChairOffset?.();
      rig?._sharedPenHolderProp?.resetDeskShake?.();
      const nb = cfg.notebook;
      legacyPaperGroup.position.set(nb.x, nb.top, nb.z);
      legacyPaperGroup.rotation.set(0, nb.rotY, 0);
    },
    resetHorror: () => {
      if (rig) {
        rig._ibBlackoutCut = 0;
        rig._ibBlackoutProgress = 0;
        rig._ibCameraDeltaZ = null;
        rig._ibCameraCreep = null;
        rig._ibCrawlClipMode = false;
      }
      ibCutQuad.visible = false;
      legacyRoomGroup.userData?.setCurtainHorror?.('none', 0.9);
      horrorController?.reset();
    },
    onClip,
  };

  function splitTorsoSkinForDeskClip(targetRig) {
    targetRig.vrm.scene.traverse((node) => {
      if (!node.isSkinnedMesh || !node.geometry?.index || node.geometry.userData?._torsoSkinSplit) return;
      const mats = Array.isArray(node.material) ? [...node.material] : (node.material ? [node.material] : []);
      if (!mats.length || !mats.some((m) => /^Body_.*_SKIN/.test(m?.name || ''))) return;

      const idx = node.geometry.index;
      const pos = node.geometry.attributes.position;
      const si = node.geometry.attributes.skinIndex;
      const sw = node.geometry.attributes.skinWeight;
      if (!pos) return;

      const bones = node.skeleton?.bones || [];
      const nonTorsoBones = new Set();
      bones.forEach((b, bi) => {
        if (/Shoulder|Arm|Hand|Finger|Thumb|Index|Middle|Ring|Little|Neck|Head|LowerLeg|Foot|Toe/i.test(b?.name || '')) {
          nonTorsoBones.add(bi);
        }
      });

      const isTorsoVert = (vi) => {
        const x = pos.getX(vi), y = pos.getY(vi);
        if (y < 0.72 || y > 1.20 || Math.abs(x) > 0.175) return false;
        if (si && sw) {
          for (let c = 0; c < 4; c++) {
            const w = sw.getComponent(vi, c);
            if (w > 0.02 && nonTorsoBones.has(si.getComponent(vi, c))) return false;
          }
        }
        return true;
      };

      const skinMatIndices = [];
      mats.forEach((m, mi) => {
        if (/^Body_.*_SKIN/.test(m?.name || '') && !m?.userData?.isTorsoSkin) skinMatIndices.push(mi);
      });
      if (!skinMatIndices.length) return;

      const origGroups = node.geometry.groups.length
        ? node.geometry.groups.map((g) => ({ ...g }))
        : [{ start: 0, count: idx.count, materialIndex: 0 }];

      const targetRanges = new Map();
      for (const g of origGroups) {
        if (!skinMatIndices.includes(g.materialIndex)) continue;
        const key = `${g.start}:${g.count}`;
        if (!targetRanges.has(key)) targetRanges.set(key, { start: g.start, count: g.count, groups: [] });
        targetRanges.get(key).groups.push(g);
      }
      if (!targetRanges.size) return;

      const newGroups = [];
      const handledGroups = new Set();
      let splitAny = false;

      for (const range of targetRanges.values()) {
        const kept = [];
        const torso = [];
        for (let k = range.start; k < range.start + range.count; k += 3) {
          const a = idx.getX(k), b = idx.getX(k + 1), c = idx.getX(k + 2);
          if (isTorsoVert(a) && isTorsoVert(b) && isTorsoVert(c)) {
            torso.push(a, b, c);
          } else {
            kept.push(a, b, c);
          }
        }
        if (!torso.length) continue;
        splitAny = true;

        let ptr = range.start;
        for (let i = 0; i < kept.length; i++) idx.setX(ptr++, kept[i]);
        const torsoStart = ptr;
        for (let i = 0; i < torso.length; i++) idx.setX(ptr++, torso[i]);

        for (const g of range.groups) {
          handledGroups.add(g);
          const baseMat = mats[g.materialIndex];
          const torsoMat = baseMat.clone();
          torsoMat.name = baseMat.name;
          torsoMat.userData = { ...(baseMat.userData || {}), isTorsoSkin: true };
          if (Array.isArray(targetRig.vrm.materials)) {
            targetRig.vrm.materials.push(torsoMat);
          } else if (targetRig.vrm.materials?.add) {
            targetRig.vrm.materials.add(torsoMat);
          }
          const torsoMatIdx = mats.length;
          mats.push(torsoMat);

          newGroups.push({ start: range.start, count: kept.length, materialIndex: g.materialIndex });
          newGroups.push({ start: torsoStart, count: torso.length, materialIndex: torsoMatIdx });
        }
      }

      if (!splitAny) return;
      for (const g of origGroups) {
        if (!handledGroups.has(g)) newGroups.push(g);
      }
      idx.needsUpdate = true;
      node.geometry.clearGroups();
      for (const g of newGroups) node.geometry.addGroup(g.start, g.count, g.materialIndex);
      node.material = mats;
      node.geometry.userData._torsoSkinSplit = true;
    });
  }

  function setWardrobeClip(enabled) {
    wardrobeClipEnabled = Boolean(enabled);
    if (typeof deskDepthOcc !== 'undefined') {
      deskDepthOcc.visible = Boolean(wardrobeClipEnabled && currentView === 'front');
    }
    for (const m of clippedClothes) {
      m.clippingPlanes = wardrobeClipEnabled ? [deskEdge] : [];
      m.needsUpdate = true;
    }
  }

  function attachClipPlanes(targetRig) {
    splitTorsoSkinForDeskClip(targetRig);
    clippedClothes = [];
    targetRig.vrm.scene.traverse((node) => {
      for (const material of [].concat(node.material || [])) {
        if (/^(Tops|Bottoms|Gown)_/.test(material.name) || material.userData?.isTorsoSkin) {
          material.clipping = true;
          material.clippingPlanes = wardrobeClipEnabled ? [deskEdge] : [];
          material.clipIntersection = false;
          clippedClothes.push(material);
        } else if (/^Body_.*_SKIN$/.test(material.name)) {
          material.clipping = false;
          material.clippingPlanes = [];
        }
      }
    });
  }

  function setOrchestrationLoopActive(on) {
    if (!world || !perf || !executor) return;
    world._planRunning = Boolean(on);
    if (on) {
      perf.orchestrationDriveHook = (P, dt) => {
        executor.stepPreRig(dt, P);
        world.continuity?.applyPreRig(P, dt, { ensureMicroLife: true, simTime: world.simTime });
        world.joints.applyPreRig(P, world);
      };
    } else {
      perf.orchestrationDriveHook = null;
    }
  }

  async function mountModel(modelId) {
    const variant = MODEL_VARIANTS[modelId] || MODEL_VARIANTS.momo;
    const prevEyeCfg = eyeController ? eyeController.snapshot() : null;
    const prevHorrorCfg = horrorController ? horrorController.snapshot() : null;
    const prevFixture = world ? world.fixtureId : 'desk_stream';
    const prevDynamics = world ? world.getDynamics() : null;
    const prevDebug = world?.debug?.group?.visible || false;

    if (executor?.currentRun && !executor.currentRun.settled) {
      executor.cancel();
    }
    if (world) {
      if (world.origCfg) Object.assign(cfg, JSON.parse(JSON.stringify(world.origCfg)));
      if (world.roomGroup) scene.remove(world.roomGroup);
      if (world._deskSlider?.group) scene.remove(world._deskSlider.group);
      if (world.debug?.group) scene.remove(world.debug.group);
    }
    if (rig) {
      if (horrorController) horrorController.dispose();
      if (eyeController) eyeController.dispose();
      for (const obj of [rig.vrm.scene, rig.keyboard, rig.card, rig.pen, rig.mug, rig.cup2, rig.phone, rig.phoneShadow, rig.page, rig._sharedPenHolderProp?.root, rig._teasePenHolderProp?.root]) {
        if (obj) scene.remove(obj);
      }
    }
    if (ink?.mesh) scene.remove(ink.mesh);

    legacyRoomGroup.visible = true;
    legacyPaperGroup.visible = true;

    const rng = makeRng(42);
    rig = await loadRig(variant.url, scene, cfg, rng);
    rig.phone.visible = true;
    attachClipPlanes(rig);

    perf = new Performer(rig, env, rng);
    installIbHoldHooks(perf);
    // the Ib set piece (live-room-suite.js) drives the page through ib_* events; on this stage its blackout
    // flashes and camera push-in go to the existing Ib render flags
    perf.on('ib_blackout_state', (s) => {
      if ('blackoutFlash' in s || 'fullBlackoutCut' in s) rig._ibBlackoutCut = (s.blackoutFlash || s.fullBlackoutCut) ? 1 : 0;
      if (typeof s.dollyK === 'number') rig._ibCameraDeltaZ = -0.34 * s.dollyK;
    });
    perf.idle(false);
    ink = new Ink(scene, perf.writer, rig, 43);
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
    for (const [evt, fn] of perfListeners) perf.on(evt, fn);

    eyeController = new EyeStateController(rig, env);
    if (prevEyeCfg) {
      eyeController.setState({
        mode: prevEyeCfg.mode,
        intensity: prevEyeCfg.intensity,
        detachedSmile: prevEyeCfg.detachedSmile,
      });
    }

    horrorController = new HorrorController({
      rig,
      scene,
      camera,
      viewport,
      roomGroup: legacyRoomGroup,
      lights: { hemi, key, rim, lamp, monitorLight },
      onViewRequest: setView,
    });
    if (prevHorrorCfg && prevHorrorCfg.mode !== 'none') {
      horrorController.setMode(prevHorrorCfg.mode, {
        intensity: prevHorrorCfg.intensity,
        blackout: prevHorrorCfg.blackout,
      });
    }

    bodyProfile = probeBodyProfile(rig);
    world = new WorldState({
      scene,
      rig,
      perf,
      player,
      bodyProfile,
      legacyRoomGroup,
      legacyPaperGroup,
      setWardrobeClip,
    });
    world.eyeController = eyeController;
    if (orchEventListener) world.onOrchestrationEvent = orchEventListener;
    if (prevDynamics) world.setDynamics(prevDynamics);
    if (prevDebug) world.debug.setVisible(true);
    if (prevFixture && prevFixture !== 'desk_stream') {
      world.loadFixture(prevFixture);
    }

    executor = new PlanExecutor({ world, skillRegistry, bodyProfile });
    perf.orchestrationDriveHook = null;

    currentModelId = variant.id;
    setView(currentView);
    return currentModelId;
  }

  let ibCameraDollyApplied = false;

  function syncIbBlackoutAndClipPlane() {
    const inRoomFixture = Boolean(world && world.fixtureId !== 'desk_stream');

    // Front-camera Z dolly for 《Ib》 static tableaux (`rig._ibCameraDeltaZ` e.g. -0.16m, -0.28m, or `_ibCameraCreep`),
    // restoring 100% cleanly to cfg.camera.pos when D09/D10 ends!
    if (!inRoomFixture && currentView === 'front') {
      if (rig?._ibCrawlClipMode) {
        let deltaZ;
        if (typeof rig._ibCameraDeltaZ === 'number') {
          deltaZ = Math.max(-0.36, Math.min(0.05, rig._ibCameraDeltaZ));
        } else {
          const creepRaw = rig._ibCameraCreep != null
            ? Number(rig._ibCameraCreep)
            : Number(rig._ibBlackoutProgress || 0);
          const creep = Math.max(0, Math.min(1.45, creepRaw));
          deltaZ = -0.22 * creep;
        }
        const creepFrac = Math.min(1.25, Math.max(0, -deltaZ / 0.22));
        camera.fov = streamCamera.fov;
        camera.position.set(
          cfg.camera.pos[0],
          cfg.camera.pos[1] - 0.042 * Math.min(1, creepFrac),
          cfg.camera.pos[2] + deltaZ,
        );
        camera.lookAt(
          cfg.camera.look[0],
          cfg.camera.look[1] - 0.022 * Math.min(1, creepFrac),
          cfg.camera.look[2] + 0.08 * Math.min(1, creepFrac),
        );
        camera.updateProjectionMatrix();
        ibCameraDollyApplied = true;
      } else if (ibCameraDollyApplied) {
        ibCameraDollyApplied = false;
        camera.fov = streamCamera.fov;
        camera.position.set(...cfg.camera.pos);
        camera.lookAt(...cfg.camera.look);
        camera.updateProjectionMatrix();
      }
    } else {
      ibCameraDollyApplied = false;
    }

    if (!inRoomFixture && currentView !== 'full_body' && currentView !== 'host_pov') {
      const shakeDz = legacyRoomGroup.userData?.getDeskShakeState?.()?.dz || 0;
      leftEdge.z = rear + shakeDz;
      rightEdge.z = rear + shakeDz;
      aboveDesk.z = rear + shakeDz;
      if ((rig?._ibCrawlClipMode || currentView !== 'front') && rig?._overrideStandingPosture) {
        deskEdge.normal.set(0, 1, 0);
        deskEdge.constant = 2.0;
      } else {
        deskEdge.setFromCoplanarPoints(camera.position, leftEdge, rightEdge);
        if (deskEdge.distanceToPoint(aboveDesk) < 0) deskEdge.negate();
      }
    }

    // Real 《Ib 恐怖美术馆》 Strobe-Blackout Cut (`rig._ibBlackoutCut > 0.5`):
    // Plunges scene lights, background clearColor, and full-camera blackout shutter to pitch-black `#010205`,
    // restoring immediately on the exact frame `_ibBlackoutCut <= 0.5`!
    const isCutBlack = Number(rig?._ibBlackoutCut || 0) > 0.5;
    if (isCutBlack) {
      ibLightingApplied = true;
      ibCutQuad.visible = true;
      scene.background.setHex(0x010205);
      hemi.intensity = 0.0;
      key.intensity = 0.0;
      rim.intensity = 0.0;
      lamp.intensity = 0.0;
      monitorLight.intensity = 0.0;
      ibRimLight.intensity = 0.0;
      ibBackRim.intensity = 0.0;
      return;
    }
    ibCutQuad.visible = false;

    const rawProg = Math.max(
      Number(rig?._ibBlackoutProgress || 0),
      currentLampOmen === 'ib_crawl_rim' ? 1.0 : 0.0,
    );
    const p = Math.max(0, Math.min(1, rawProg));
    if (p > 0.001) {
      ibLightingApplied = true;
      const isRain = currentLighting === 'rain_night';
      const baseBg = new THREE.Color(isRain ? 0x151e2a : 0x283644);
      const ibBg = new THREE.Color(0x04070e);
      scene.background.copy(baseBg).lerp(ibBg, p);

      hemi.color.setHex(isRain ? 0x7892bf : 0xb5c3dc).lerp(new THREE.Color(0x3a5684), p);
      hemi.groundColor.setHex(isRain ? 0x322c2a : 0x554c46).lerp(new THREE.Color(0x060910), p);
      hemi.intensity = (isRain ? 0.66 : 0.95) * (1 - 0.84 * p);

      key.color.setHex(isRain ? 0x9ab6e8 : 0xffecd9).lerp(new THREE.Color(0x5580c8), p);
      key.intensity = (isRain ? 0.76 : 1.25) * (1 - 0.88 * p);

      rim.color.setHex(0x82b8ff);
      rim.intensity = (isRain ? 0.72 : 0.65) * (1 - p) + 0.56 * p;

      lamp.intensity = (isRain ? 0.145 : 0.09) * (1 - 0.90 * p);
      monitorLight.intensity = (isRain ? 0.07 : 0.035) * (1 - 0.80 * p);

      const headNode = rig?.nb?.('head');
      if (headNode) {
        headNode.updateWorldMatrix(true, false);
        const hp = headNode.getWorldPosition(new THREE.Vector3());
        ibRimLight.position.set(hp.x * 0.65, Math.max(desk.top + 0.14, hp.y - 0.16), Math.max(0.92, hp.z + 0.38));
      } else {
        ibRimLight.position.set(0.0, 1.18, 1.08);
      }
      const hardDark = rig?._ibHardBlackout ? 0.06 : 1.0;
      ibRimLight.intensity = 0.24 * p * hardDark;
      ibBackRim.intensity = 0.26 * p * hardDark;
      if (rig?._ibHardBlackout) {
        hemi.intensity *= 0.12;
        key.intensity *= 0.12;
        rim.intensity *= 0.15;
      }
    } else if (ibLightingApplied) {
      ibLightingApplied = false;
      ibRimLight.intensity = 0.0;
      ibBackRim.intensity = 0.0;
      if (currentLampOmen === 'normal') {
        const isRain = currentLighting === 'rain_night';
        scene.background.setHex(isRain ? 0x151e2a : 0x283644);
        hemi.color.setHex(isRain ? 0x7892bf : 0xb5c3dc);
        hemi.groundColor.setHex(isRain ? 0x322c2a : 0x554c46);
        hemi.intensity = isRain ? 0.66 : 0.95;
        key.color.setHex(isRain ? 0x9ab6e8 : 0xffecd9);
        key.intensity = isRain ? 0.76 : 1.25;
        rim.color.setHex(isRain ? 0x7fa6ec : 0x9cb4f0);
        rim.intensity = isRain ? 0.72 : 0.65;
        lamp.color.setHex(isRain ? 0xffd29e : 0xffdfb3);
        lamp.intensity = isRain ? 0.145 : 0.09;
        monitorLight.intensity = isRain ? 0.07 : 0.035;
      }
    }
  }

  function render() {
    syncIbBlackoutAndClipPlane();
    // Keep `gonjiam_closeup` locked dynamically 22.5 cm in front of Momo's actual 3D nose bridge!
    if (currentView === 'gonjiam_closeup' && rig) {
      const head = rig.nb('head');
      if (head) {
        head.updateWorldMatrix(true, false);
        const hPos = head.getWorldPosition(new THREE.Vector3());
        camera.fov = 48;
        camera.position.set(hPos.x, hPos.y + 0.042, hPos.z + 0.375);
        camera.lookAt(hPos.x, hPos.y + 0.024, hPos.z + 0.04);
        camera.updateProjectionMatrix();
        if (horrorController && horrorController.dvLight.intensity > 0) {
          horrorController.dvLight.position.copy(camera.position).add(new THREE.Vector3(0.03, 0.04, 0.02));
          horrorController.dvLight.target.position.copy(hPos).add(new THREE.Vector3(0, -0.01, 0.04));
          horrorController.dvLight.target.updateMatrixWorld();
        }
      }
    }
    renderer.render(scene, camera);
    horrorController?.afterRender(renderer.domElement);
  }

  function setLighting(preset = 'stream') {
    currentLighting = preset === 'rain_night' ? 'rain_night' : 'stream';
    const activeHorror = horrorController && horrorController.mode !== 'none' ? horrorController.snapshot() : null;
    if (activeHorror) horrorController.setMode('none');

    if (currentLighting === 'rain_night') {
      scene.background.setHex(0x151e2a);
      hemi.color.setHex(0x7892bf);
      hemi.groundColor.setHex(0x322c2a);
      hemi.intensity = 0.66;
      key.color.setHex(0x9ab6e8);
      key.intensity = 0.76;
      key.position.set(-0.92, 2.05, 1.15);
      rim.color.setHex(0x7fa6ec);
      rim.intensity = 0.72;
      rim.position.set(-1.15, 1.72, -1.15);
      lamp.color.setHex(0xffd29e);
      lamp.intensity = 0.145;
      lamp.distance = 1.25;
      lamp.position.set(0.22, 1.38, 0.22);
      monitorLight.intensity = 0.07;
    } else {
      scene.background.setHex(0x283644);
      hemi.color.setHex(0xb5c3dc);
      hemi.groundColor.setHex(0x554c46);
      hemi.intensity = 0.95;
      key.color.setHex(0xffecd9);
      key.intensity = 1.25;
      key.position.set(0.35, 2.4, 1.3);
      rim.color.setHex(0x9cb4f0);
      rim.intensity = 0.65;
      rim.position.set(-0.8, 1.8, -0.9);
      lamp.color.setHex(0xffdfb3);
      lamp.intensity = 0.09;
      lamp.distance = 1.05;
      lamp.position.set(0.22, 1.38, 0.20);
      monitorLight.intensity = 0.035;
    }
    legacyRoomGroup.userData.setLighting?.(currentLighting);
    if (activeHorror) {
      horrorController.setMode(activeHorror.mode, {
        intensity: activeHorror.intensity,
        blackout: activeHorror.blackout,
      });
    }
    render();
    return currentLighting;
  }

  function setView(view) {
    currentView = view || 'front';
    viewport.dataset.view = currentView;

    const inRoomFixture = Boolean(world && world.fixtureId !== 'desk_stream');
    const isHostPov = currentView === 'host_pov';
    if (legacyRoomGroup.userData?.camTripod) {
      legacyRoomGroup.userData.camTripod.visible = isHostPov;
    }

    if (!inRoomFixture) {
      const isFullBody = currentView === 'full_body';
      legacyRoomGroup.visible = !isFullBody;
      legacyPaperGroup.visible = !isFullBody;
      if (rig) {
        rig.vrm.scene.visible = !isHostPov;
        setWardrobeClip(!isFullBody && !isHostPov);
        if (rig.mug) rig.mug.visible = !isFullBody;
        if (rig.phone) rig.phone.visible = !isFullBody;
        if (rig.pen) rig.pen.visible = !isFullBody || perf?.P?.penHeld > 0.5;
      }
      if (ink?.mesh) ink.mesh.visible = !isFullBody;
    } else if (rig) {
      rig.vrm.scene.visible = !isHostPov;
      setWardrobeClip(false);
    }

    if (currentView === 'desk') {
      camera.fov = 37;
      camera.position.set(0.91, 1.95, 1.68);
      camera.lookAt(0, 1.27, 0.23);
    } else if (currentView === 'desk_closeup') {
      camera.fov = 25;
      camera.position.set(0, 1.445, 0.96);
      camera.lookAt(0, 1.345, 0.03);
    } else if (currentView === 'gonjiam_closeup') {
      camera.fov = 48;
      camera.position.set(0, 1.455, 0.395);
      camera.lookAt(0, 1.435, 0.04);
    } else if (currentView === 'host_pov') {
      // Stage 5 (`docs/momo-scare-orchestration.md`): Streamer first-person POV behind the desk!
      camera.fov = 52;
      camera.position.set(0, 1.39, -0.04);
      camera.lookAt(0.05, 1.07, 0.54);
    } else if (currentView === 'face_front') {
      camera.fov = 21;
      camera.position.set(0, 1.432, 0.62);
      camera.lookAt(0, 1.418, 0.04);
    } else if (currentView === 'three_quarter') {
      if (inRoomFixture && world) {
        if (world.actor.posture === 'seated') {
          camera.fov = 40;
          camera.position.set(-0.72, 1.24, 1.22);
          camera.lookAt(0.04, 0.88, 0.24);
        } else {
          const rx = world.actor.rootPos.x, rz = world.actor.rootPos.z;
          camera.fov = 42;
          camera.position.set(rx - 1.32, 1.22, rz + 1.72);
          camera.lookAt(rx, 0.88, rz);
        }
      } else {
        camera.fov = 34;
        camera.position.set(-0.62, 1.48, 1.18);
        camera.lookAt(0.05, 1.16, 0.26);
      }
    } else if (currentView === 'top_desk') {
      if (inRoomFixture && world) {
        if (world.actor.posture === 'seated') {
          const dTop = world.perf.env.cfg.desk.top;
          camera.fov = 40;
          camera.position.set(0.06, dTop + 0.98, 0.92);
          camera.lookAt(0.06, dTop + 0.03, 0.36);
        } else {
          const rx = world.actor.rootPos.x, rz = world.actor.rootPos.z;
          camera.fov = 44;
          camera.position.set(rx + 0.12, 2.55, rz + 1.18);
          camera.lookAt(rx, 0.82, rz + 0.04);
        }
      } else {
        camera.fov = 38;
        camera.position.set(0.06, 1.96, 0.98);
        camera.lookAt(0.08, 1.04, 0.39);
      }
    } else if (currentView === 'profile') {
      camera.fov = 22;
      camera.position.set(-0.56, 1.432, 0.23);
      camera.lookAt(0, 1.415, 0.04);
    } else if (currentView === 'full_body') {
      camera.fov = 36;
      camera.position.set(0.32, 0.92, 2.52);
      camera.lookAt(0, 0.80, 0);
    } else if (currentView === 'room') {
      camera.fov = 44;
      camera.position.set(1.25, 1.88, 2.15);
      camera.lookAt(-0.42, 0.78, 0.22);
    } else if (currentView === 'side') {
      camera.fov = 42;
      camera.position.set(0.55, 1.38, 2.05);
      camera.lookAt(-0.82, 0.85, 0.48);
    } else if (currentView === 'court') {
      camera.fov = 48;
      camera.position.set(1.42, 1.96, 2.38);
      camera.lookAt(-0.42, 1.14, 0.32);
    } else if (currentView === 'top') {
      camera.fov = 46;
      camera.position.set(-0.35, 3.35, 0.28);
      camera.lookAt(-0.35, 0.25, 0.22);
    } else {
      if (inRoomFixture && world) {
        if (world.actor.posture === 'seated') {
          camera.fov = 38;
          camera.position.set(0.0, 1.18, 1.38);
          camera.lookAt(0.02, 0.89, 0.22);
        } else {
          const rx = world.actor.rootPos.x, rz = world.actor.rootPos.z;
          camera.fov = 42;
          camera.position.set(rx, 1.12, rz + 2.18);
          camera.lookAt(rx, 0.88, rz);
        }
      } else {
        camera.fov = streamCamera.fov;
        camera.position.set(...cfg.camera.pos);
        camera.lookAt(...cfg.camera.look);
      }
    }
    camera.updateProjectionMatrix();
    deskEdge.setFromCoplanarPoints(camera.position, leftEdge, rightEdge);
    if (deskEdge.distanceToPoint(aboveDesk) < 0) deskEdge.negate();
    if (horrorController && horrorController.dvLight.intensity > 0 && rig) {
      const head = rig.nb('head');
      if (head) {
        const hPos = head.getWorldPosition(new THREE.Vector3());
        horrorController.dvLight.position.copy(camera.position).add(new THREE.Vector3(0.03, 0.04, 0.02));
        horrorController.dvLight.target.position.copy(hPos).add(new THREE.Vector3(0, -0.01, 0.04));
        horrorController.dvLight.target.updateMatrixWorld();
      }
    }
    render();
    return currentView;
  }

  function update(dt) {
    const runningPlan = Boolean(executor?.currentRun && !executor.currentRun.settled);
    if (runningPlan && !perf.orchestrationDriveHook) setOrchestrationLoopActive(true);
    perf.update(dt);
    legacyRoomGroup.userData?.tickCurtainHorror?.(dt);
    legacyRoomGroup.userData?.tickRoomOmens?.(dt);
    rig?._sharedPenHolderProp?.updateDeskShake?.(dt);
    const dShake = legacyRoomGroup.userData?.getDeskShakeState?.();
    if (dShake && (Math.abs(dShake.dz) > 1e-6 || Math.abs(dShake.pitch) > 1e-6)) {
      const nb = cfg.notebook;
      legacyPaperGroup.position.set(nb.x, nb.top, nb.z + dShake.dz);
      legacyPaperGroup.rotation.set(dShake.pitch, nb.rotY, 0);
    } else if (dShake && !dShake.active) {
      const nb = cfg.notebook;
      legacyPaperGroup.position.set(nb.x, nb.top, nb.z);
      legacyPaperGroup.rotation.set(0, nb.rotY, 0);
    }
    mogentsBridge?.tick(dt);
    if (world && (world.orchestrationActive || runningPlan)) {
      world.postRigStep(dt);
    }
    if (runningPlan) {
      executor.stepPostRig(dt);
      if (!executor.currentRun || executor.currentRun.settled) {
        setOrchestrationLoopActive(false);
      }
    }
    ink.update(perf.P.penHeld >= 0.999 && !rig.frozen && currentView !== 'host_pov');
    rig.phoneFlare = Math.max(0, (rig.phoneFlare || 0) - dt * 2);
    syncIbBlackoutAndClipPlane();
  }

  await mountModel(currentModelId);

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = viewport;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = streamCamera.aspect = width / height;
    camera.updateProjectionMatrix();
    streamCamera.updateProjectionMatrix();
    render();
  };
  function setLampOmen(mode = 'normal') {
    currentLampOmen = ['normal', 'cold_out', 'tungsten_red', 'ib_crawl_rim'].includes(mode) ? mode : 'normal';
    legacyRoomGroup.userData?.setLampOmen?.(currentLampOmen);
    if (currentLampOmen === 'cold_out') {
      ibRimLight.intensity = 0;
      ibBackRim.intensity = 0;
      lamp.intensity = 0.0;
      key.color.setHex(0x7c9fd9);
      key.intensity = 0.54;
      hemi.intensity = 0.48;
    } else if (currentLampOmen === 'tungsten_red') {
      ibRimLight.intensity = 0;
      ibBackRim.intensity = 0;
      lamp.color.setHex(0xd62822);
      lamp.intensity = 0.34;
      lamp.distance = 1.45;
      key.color.setHex(0xb84a42);
      key.intensity = 0.62;
    } else if (currentLampOmen === 'ib_crawl_rim') {
      syncIbBlackoutAndClipPlane();
    } else {
      ibRimLight.intensity = 0;
      ibBackRim.intensity = 0;
      setLighting(currentLighting);
      return 'normal';
    }
    render();
    return currentLampOmen;
  }

  let mogentsBridge = null;
  setView('front');
  resize();
  new ResizeObserver(resize).observe(viewport);

  const controller = {
    get perf() { return perf; },
    get rig() { return rig; },
    get ink() { return ink; },
    get eyeController() { return eyeController; },
    get horrorController() { return horrorController; },
    get bodyProfile() { return bodyProfile; },
    get world() { return world; },
    get executor() { return executor; },
    get modelId() { return currentModelId; },
    get lighting() { return currentLighting; },
    get view() { return currentView; },
    get legacyRoomGroup() { return legacyRoomGroup; },
    get storySlots() { return legacyRoomGroup.userData?.storySlots || {}; },
    horrorModes: HORROR_MODES,
    skillRegistry,
    fixtures: FIXTURE_PRESETS,
    predicates: [...KNOWN_PREDICATES],
    onPerf(evt, fn) {
      perfListeners.push([evt, fn]);
      if (perf) perf.on(evt, fn);
    },
    setOrchestrationEventListener(fn) {
      orchEventListener = fn;
      if (world) world.onOrchestrationEvent = fn;
    },
    setModel: mountModel,
    setLighting,
    setEyeState(opts) {
      const snap = eyeController.setState(opts);
      render();
      return snap;
    },
    setHorrorMode(mode, opts = {}) {
      const snap = horrorController.setMode(mode, opts);
      if (opts.applyPose !== false && perf) {
        perf.update(1 / 120);
      }
      render();
      return snap;
    },
    setBlackout(on) {
      const b = horrorController.setBlackout(on);
      render();
      return b;
    },
    setCurtainHorror(mode, intensity = 0.95) {
      const snap = legacyRoomGroup.userData?.setCurtainHorror?.(mode, intensity);
      render();
      return snap;
    },
    getCurtainHorror() {
      return legacyRoomGroup.userData?.getCurtainHorror?.() || { mode: 'none', intensity: 0 };
    },
    mogentsEffectors: [...MOGENTS_3D_EFFECTORS],
    setLampOmen,
    setMonitorOmen(mode = 'normal', text = '') {
      const m = legacyRoomGroup.userData?.setMonitorOmen?.(mode, text);
      render();
      return m;
    },
    setMicGhostOmen(active = false) {
      const a = legacyRoomGroup.userData?.setMicGhostOmen?.(active);
      render();
      return a;
    },
    setCocoaSteam(active = true) {
      const s = legacyRoomGroup.userData?.setCocoaSteam?.(active);
      render();
      return s;
    },
    getRoomOmenState() {
      return legacyRoomGroup.userData?.getRoomOmenState?.() || null;
    },
    get mogentsBridge() { return mogentsBridge; },
    applyMogentsTurn(payload, opts = {}) {
      return mogentsBridge.applyTurn(payload, opts);
    },
    triggerMogentsEffector(effectorId, opts = {}) {
      return mogentsBridge.triggerEffector(effectorId, opts);
    },
    resetMogentsOmens() {
      return mogentsBridge.resetOmens();
    },
    mogentsState() {
      return mogentsBridge.snapshot();
    },
    mogentsProprioception() {
      return mogentsBridge.proprioception();
    },
    setOrchestrationLoopActive,
    update,
    render,
    setView,
  };
  mogentsBridge = createMogentsBridge(controller);
  return controller;
}
