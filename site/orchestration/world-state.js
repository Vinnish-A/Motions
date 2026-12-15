import { outside } from '../motions/frame-crossing.js';
// Authoritative World, Actor, Fixture & Base Posture Manager (Spec §3, §6, §9.1).
// Bridges legacy `desk_stream` and full-body `study_room` fixtures, maintains persistent
// actor posture/root/prop/support ownership, and blends concurrent body channels cleanly.
import * as THREE from 'three';
import { handFlat, handPen } from '../stage/actions.js';
import { makeRng, TAU } from '../stage/rig.js';
import { ContactManager } from '../controllers/contact.js';
import { ContinuityBridge } from '../controllers/continuity-bridge.js';
import { JointConstraintController } from '../controllers/joint-constraints.js';
import { FaceAdapter } from '../controllers/face-adapter.js';
import { LegIKController } from '../controllers/leg-ik.js';
import { BasketballHoopObject, BasketballObject, HeavyBagObject } from '../fixtures/athletic-objects.js';
import { DebugOverlay, HingedWindowObject, MovableChairObject, SliderObject } from '../fixtures/objects.js';
import { ensurePenHolderProp, HOLDER_POS } from '../fixtures/pen-holder-prop.js';
import { ResourceManager } from './resources.js';

const V3 = THREE.Vector3;

export const FIXTURE_PRESETS = {
  desk_stream: {
    id: 'desk_stream',
    label: '桌面直播间 (Legacy + 滑块/局部组合)',
    mode: 'desk',
    sliderInitial: 0.80,
  },
  study_room: {
    id: 'study_room',
    label: '全身书房 (B01 基准：窗开 0.90 rad)',
    mode: 'room',
    windowInitialQ: 0.90,
    chairPos: [0, 0, -0.22],
    penHeld: true,
    sliderInitial: 0.50,
  },
  study_room_outside: {
    id:'study_room_outside', label:'画框外', mode:'room', windowInitialQ:0.9,
    chairPos:[0,0,-0.49],penHeld:false,startStanding:true,startPos:[outside[0],outside[2]],
  },
  study_room_window_closed: {
    id: 'study_room_window_closed',
    label: '全身书房 (B02：窗户初始已关闭)',
    mode: 'room',
    windowInitialQ: 0.0,
    chairPos: [0, 0, -0.22],
    penHeld: true,
  },
  study_room_window_wide: {
    id: 'study_room_window_wide',
    label: '全身书房 (B03：窗大开 1.10 rad)',
    mode: 'room',
    windowInitialQ: 1.10,
    chairPos: [0, 0, -0.22],
    penHeld: true,
  },
  study_room_window_shifted: {
    id: 'study_room_window_shifted',
    label: '全身书房 (B04：窗户平移与把手高度变化)',
    mode: 'room',
    windowInitialQ: 0.85,
    windowHingePos: [-1.30, 0.92, 0.68],
    chairPos: [0, 0, -0.22],
    penHeld: true,
  },
  study_room_window_jammed: {
    id: 'study_room_window_jammed',
    label: '故障预设 (B06：窗户卡阻在 0.35 rad)',
    mode: 'room',
    windowInitialQ: 0.90,
    windowJamQ: 0.35,
    chairPos: [0, 0, -0.22],
    penHeld: true,
  },
  study_room_tight_chair: {
    id: 'study_room_tight_chair',
    label: '全身书房 (C04：椅子紧贴书桌需先退椅)',
    mode: 'room',
    windowInitialQ: 0.90,
    chairPos: [0, 0, -0.14],
    penHeld: true,
  },
  study_room_path_blocked: {
    id: 'study_room_path_blocked',
    label: '故障预设 (B08：通道完全受阻)',
    mode: 'room',
    windowInitialQ: 0.90,
    chairPos: [0, 0, -0.22],
    penHeld: true,
    fullBlockade: true,
  },
  study_room_obstacle_detour: {
    id: 'study_room_obstacle_detour',
    label: '全身书房 (案例 A：地面箱体障碍绕行)',
    mode: 'room',
    windowInitialQ: 0.90,
    chairPos: [0, 0, -0.32],
    penHeld: false,
    startStanding: true,
    startPos: [0.35, -0.65],
    detourBox: true,
  },
  study_room_court: {
    id: 'study_room_court',
    label: '室内投篮场 (示例 5：篮球架 + 物理抛体篮球)',
    mode: 'room',
    athleticLayout: 'court',
    windowInitialQ: 0.0,
    penHeld: false,
    startStanding: true,
    startPos: [0.58, -0.25],
    startYaw: -0.75,
  },
  study_room_boxing: {
    id: 'study_room_boxing',
    label: '搏击训练场 (示例 6：重型单摆沙袋 + 来拳闪避杆)',
    mode: 'room',
    athleticLayout: 'boxing',
    windowInitialQ: 0.0,
    penHeld: false,
    startStanding: true,
    startPos: [0.55, -0.28],
    startYaw: -0.85,
  },
};

export class WorldState {
  constructor({ scene, rig, perf, player, bodyProfile, legacyRoomGroup, legacyPaperGroup, setWardrobeClip }) {
    this.scene = scene;
    this.rig = rig;
    this.perf = perf;
    this.player = player;
    this.bodyProfile = bodyProfile;
    this.legacyRoomGroup = legacyRoomGroup;
    this.legacyPaperGroup = legacyPaperGroup;
    this.setWardrobeClip = setWardrobeClip;

    // Save original STAGE_CONFIG values so returning to `desk_stream` is 100% bit-exact
    this.origCfg = JSON.parse(JSON.stringify(perf.env.cfg));
    this.origPenRest = { pos: rig.penRest.pos.clone(), q: rig.penRest.q.clone() };
    this.origMugRest = { pos: rig.mugRest.pos.clone(), q: rig.mugRest.q.clone() };
    this.origPhoneRest = { pos: rig.phoneRest.pos.clone(), q: rig.phoneRest.q.clone() };

    this.resources = new ResourceManager();
    this.contacts = new ContactManager(rig);
    this.face = new FaceAdapter(rig, bodyProfile);
    this.legIk = new LegIKController(rig);
    this.joints = new JointConstraintController(rig);
    this.continuity = new ContinuityBridge(rig);
    this.debug = new DebugOverlay(scene);
    this._planRunning = false;

    this.dynamics = {
      speed: 1.0,
      intensity: 1.0,
      elbowBias: 'natural',
      elbowSwivelDeg: 0,
      jointLimitScale: 1.0,
      shoulderMaxElevationDeg: 168,
      elbowMaxFlexDeg: 124.0,
      wristMaxSwingDeg: 37.5,
    };

    // Connect leg solver + post-IK anatomical joint ROM solver into rig.poseHook (active in both desk_stream & study_room!)
    const prevHook = rig.poseHook;
    rig.poseHook = (dt, pose) => {
      prevHook?.(dt, pose);
      this.legIk.isSeatedPosture = (this.actor?.posture === 'seated');
      this.rig._seatedDeskGuard = (this.actor?.posture === 'seated') && !this.rig._overrideStandingPosture;
      const cKeys = this.contacts?.active ? [...this.contacts.active.keys()] : [];
      this.rig._contactLockedArm = {
        L: pose.L.grip==='desk_brace' || cKeys.some((k) => k.startsWith('L:')) || Boolean(this.actor?.supports?.has?.('desk_brace_L')) || Boolean(this.actor?.held?.L && this.actor.held.L !== 'pen_01'),
        R: pose.R.grip==='desk_brace' || cKeys.some((k) => k.startsWith('R:')) || Boolean(this.actor?.supports?.has?.('desk_brace_R')) || Boolean(this.actor?.held?.R && this.actor.held.R !== 'pen_01'),
      };
      this.legIk.solveLegs();
      this.joints.enforceAndMeasurePostIK(dt, this);
    };

    this.fixtureId = 'desk_stream';
    this.seed = 42;
    this.tick = 0;
    this.simTime = 0;
    this.orchestrationActive = false;

    this.roomGroup = new THREE.Group();
    this.roomGroup.name = 'study_room_fixture';
    this.roomGroup.visible = false;
    this.scene.add(this.roomGroup);

    this.objects = new Map();
    this.staticObstacles = [];
    this.namedTargets = new Map();

    this.actor = {
      id: 'wuwu',
      posture: 'seated', // 'seated' | 'standing' | 'crouching' | 'transition'
      rootPos: new V3(0, 0, 0),
      rootYaw: 0,
      crouchDepthM: 0,
      torsoLean: new V3(0.15, 0, 0),
      gazeTarget: null,
      gazeFollow: 0.72,
      activity: 'writing',
      activityPaused: false,
      savedWriter: null,
      supports: new Set(['chair_01']),
      held: { L: null, R: 'pen_01' },
      handOverrides: { L: null, R: null },
    };

    this.metrics = {
      maxFootSlipM: 0,
      maxGroundPenetrationM: 0,
    };

    this.onOrchestrationEvent = null;
    this._setupDeskStreamObjects();
  }

  _setupDeskStreamObjects() {
    this.objects.clear();
    const desk = this.origCfg.desk;
    const slider = new SliderObject({
      id: 'slider_01',
      startPos: [desk.x - 0.39, desk.top + 0.055, desk.front - 0.30],
      endPos: [desk.x - 0.24, desk.top + 0.055, desk.front - 0.30],
      initialValue: this.player ? this.player.getVolumeFraction?.() ?? 0.80 : 0.80,
      onValueChanged: (v) => {
        this.player?.setVolumeFractionDirect?.(v);
      },
    });
    slider.group.visible = false;
    this.scene.add(slider.group);
    this._deskSlider = slider;
    this.objects.set('slider_01', slider);
  }

  loadFixture(fixtureId = 'study_room', opts = {}) {
    const preset = FIXTURE_PRESETS[fixtureId];
    if (!preset) throw new Error(`未知实验场景 Fixture: ${fixtureId}`);

    this.fixtureId = fixtureId;
    this.seed = opts.seed ?? 42;
    this.tick = 0;
    this.simTime = 0;
    if (opts.seed != null) {
      const r0 = makeRng(this.seed);
      this.rig.rng = r0;
      this.rig.time = 0;
      this.rig._hairT = 0;
      this.rig.br = { ph: r0(), per: 4.2, amp: 1, val: 0, sigh: 0 };
      this.rig.blink = { next: 1.2 + r0() * 2, t: -1, dbl: false, off: 0, wL: 0, wR: 0, cooldown: 0 };
      for (const k of Object.keys(this.rig.noiseCh || {})) {
        this.rig.noiseCh[k] = [0, 1, 2].map(() => ({ f: 0.05 + r0() * 0.35, ph: r0() * TAU, a: 0.4 + r0() * 0.6 }));
      }
      this.rig.fix = { p: new V3(0, 1.0, 0.34), t: 0, next: 0.3, pending: -1, micro: new V3() };
      this.rig.vrm.springBoneManager?.reset();
      this.rig._overrideStandingPosture = false;
      this.rig._ibCrawlClipMode = false;
      this.rig._ibCameraCreep = null;
      this.rig._ibBlackoutProgress = 0;
      this.rig._ibHardBlackout = false;
      this.rig._allowWideSeatedArm = false;
      this.perf.rng = makeRng(this.seed + 101);
      if (this.perf.writer) {
        this.perf.writer.rng = makeRng(this.seed + 202);
        this.perf.writer.line = 0;
        this.perf.writer.col = 0;
        this.perf.writer.cur = { s: 0, t: 0, h: 0.008 };
        this.perf.writer.seg = null;
        this.perf.writer.down = false;
        this.perf.writer.queue.length = 0;
      }
    }
    this.resources.releaseAll();
    this.contacts.reset();
    this.face.clearAll();
    this.joints.resetStats();
    if (!opts.keepDynamics) {
      this.setDynamics({
        speed: 1.0,
        intensity: 1.0,
        elbowBias: 'natural',
        elbowSwivelDeg: 0,
        jointLimitScale: 1.0,
        shoulderMaxElevationDeg: 168,
        elbowMaxFlexDeg: 124.0,
        wristMaxSwingDeg: 37.5,
      });
    }
    this.debug.setPath([]);
    this.debug.setTargetAnchor(null);
    this.metrics.maxFootSlipM = 0;
    this.metrics.maxGroundPenetrationM = 0;
    this.actor.handOverrides.L = null;
    this.actor.handOverrides.R = null;
    this.actor.gazeTarget = null;

    // Clear previous study_room meshes
    while (this.roomGroup.children.length > 0) {
      this.roomGroup.remove(this.roomGroup.children[0]);
    }
    this.objects.clear();
    this.staticObstacles = [];
    this.namedTargets.clear();

    this._studyMonitorCtrl = null;
    this._studyLampCtrl = null;
    this._studyPenCupWorld = null;
    this._studyCurtainMesh = null;
    if (preset.mode === 'desk') {
      // Restore 100% original desk_stream configuration & legacy posture
      this.orchestrationActive = false;
      this.perf.basePoseHook = null;
      this.legIk.resetToLegacy();
      this.roomGroup.visible = false;
      this.legacyRoomGroup.visible = true;
      this.legacyPaperGroup.visible = true;
      this.setWardrobeClip?.(true);

      Object.assign(this.perf.env.cfg.desk, this.origCfg.desk);
      Object.assign(this.perf.env.cfg.notebook, this.origCfg.notebook);
      Object.assign(this.perf.env.cfg.mug, this.origCfg.mug);
      this.rig.penRest.pos.copy(this.origPenRest.pos);
      this.rig.penRest.q.copy(this.origPenRest.q);
      this.rig.mugRest.pos.copy(this.origMugRest.pos);
      this.rig.phone.visible = true;
      if (this.rig.cup2) this.rig.cup2.visible = false;
      this.rig.page.position.set(this.origCfg.notebook.x, this.origCfg.notebook.top + 0.0015, this.origCfg.notebook.z);

      this._deskSlider.setValueDirect(opts.sliderInitial ?? preset.sliderInitial ?? 0.80);
      this._deskSlider.faultUnreachable = Boolean(opts.faultUnreachable);
      this._deskSlider.group.visible = false;
      this.objects.set('slider_01', this._deskSlider);

      this.perf.penInHand = opts.penHeld ?? true;
      this.actor.posture = 'seated';
      this.rig._seatedDeskGuard = true;
      this.actor.rootPos.set(0, 0, 0);
      this.actor.rootYaw = 0;
      this.actor.activity = 'writing';
      this.actor.activityPaused = false;
      this.actor.supports = new Set(['chair_desk']);
      this.actor.held = { L: null, R: this.perf.penInHand ? 'pen_01' : null };
      this.legacyRoomGroup.userData?.resetDeskShake?.();
      this.legacyRoomGroup.userData?.resetChairOffset?.();
      if (this.rig._sharedPenHolderProp) {
        this.rig._sharedPenHolderProp.root.visible = true;
        this.rig._sharedPenHolderProp.resetDeskShake?.();
        this.rig._sharedPenHolderProp.syncCfg(this.perf.env.cfg);
      }
      this.perf.recover();
      return this.observeSummary();
    }

    // ----- Build Full-Body Calibrated `study_room` Fixture -----
    this.orchestrationActive = true;
    this.legacyRoomGroup.visible = false;
    this.legacyPaperGroup.visible = false;
    if (this._deskSlider) this._deskSlider.group.visible = false;
    this.roomGroup.visible = true;
    this.setWardrobeClip?.(false); // Never hide legs/feet with clipping planes in full-body room!

    const mat = (color, rough = 0.9) => new THREE.MeshStandardMaterial({ color, roughness: rough });
    const addBox = (w, h, d, x, y, z, color) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
      m.position.set(x, y, z);
      this.roomGroup.add(m);
      return m;
    };

    // Floor (top at y = 0.000) & subtle grid lines + room walls
    addBox(3.6, 0.05, 3.2, 0, -0.025, 0.15, 0x6b5a48);
    const grid = new THREE.GridHelper(3.2, 16, 0x85735f, 0x776654);
    grid.position.set(0, 0.001, 0.15);
    if (this.player) this.roomGroup.add(grid);
    this.roomBounds = { minX: -1.30, maxX: 1.65, minZ: -1.38, maxZ: 1.38 };

    addBox(3.6, 2.4, 0.05, 0, 1.2, -1.45, 0x9c9690);       // Back wall
    addBox(0.05, 2.4, 3.2, -1.35, 1.2, 0.15, 0x8e8984);    // Left wall (hosts casement window)
    addBox(0.05, 2.4, 3.2, 1.78, 1.2, 0.15, 0x8e8984);     // Right wall

    const athleticMode = opts.athleticLayout ?? preset.athleticLayout ?? null;
    this._punchArmed = false;
    const deskCfg = { top: 0.72, front: 0.66, depth: 0.60, width: 1.16, x: 0 };

    if (!athleticMode) {
      const nbCfg = { x: 0.04, z: 0.34, rotY: 0.08, top: 0.732, w: 0.40, d: 0.28 };
      Object.assign(this.perf.env.cfg.desk, deskCfg);
      Object.assign(this.perf.env.cfg.notebook, nbCfg);
      Object.assign(this.perf.env.cfg.mug, { x: -0.35, z: 0.30, r: 0.042, h: 0.095 });

      addBox(deskCfg.width, 0.045, deskCfg.depth, 0, deskCfg.top - 0.0225, 0.36, 0x997b65);
      for (const lx of [-0.53, 0.53]) {
        for (const lz of [0.11, 0.61]) {
          addBox(0.05, deskCfg.top - 0.045, 0.05, lx, (deskCfg.top - 0.045) * 0.5, lz, 0x7c624f);
        }
      }

      const paper = new THREE.Group();
      paper.position.set(nbCfg.x, nbCfg.top, nbCfg.z);
      paper.rotation.y = nbCfg.rotY;
      const pages = new THREE.Mesh(new THREE.BoxGeometry(nbCfg.w, 0.012, nbCfg.d), mat(0xe7dfcc, 0.95));
      pages.position.y = -0.006;
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.002, nbCfg.d), new THREE.MeshBasicMaterial({ color: 0xb1a797 }));
      paper.add(pages, spine);
      this.roomGroup.add(paper);

      this.rig.penRest.pos.set(nbCfg.x - 0.090, nbCfg.top + 0.0045, nbCfg.z - 0.125);
      this.rig.mugRest.pos.set(-0.35, deskCfg.top, 0.30);
      this.rig.phone.visible = false;
      if (this.rig.cup2) this.rig.cup2.visible = false;
      this.rig.page.position.set(nbCfg.x, nbCfg.top + 0.0015, nbCfg.z);

      // 3D Secondary Monitor on right of study_room desk (facing seated Momo for `watch_monitor_learn`!)
      const studyMonGroup = new THREE.Group();
      studyMonGroup.name = 'study_room_monitor';
      studyMonGroup.position.set(0.43, deskCfg.top, 0.21);
      studyMonGroup.rotation.y = -1.16;
      const monStand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.008, 0.09), mat(0x2a303c, 0.5));
      monStand.position.set(0, 0.004, -0.02);
      const monNeck = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.16, 0.014), mat(0x2a303c, 0.5));
      monNeck.position.set(0, 0.085, -0.03);
      const monBezel = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.19, 0.012), mat(0x1b2029, 0.45));
      monBezel.position.set(0, 0.175, 0);
      const monCv = document.createElement('canvas');
      monCv.width = 256;
      monCv.height = 160;
      const drawStudyMon = (mode = 'normal', label = '') => {
        const c = monCv.getContext('2d');
        c.fillStyle = mode === 'tutorial' ? '#101b2d' : '#141c27';
        c.fillRect(0, 0, 256, 160);
        c.fillStyle = mode === 'tutorial' ? '#38bdf8' : '#4f6b8a';
        c.fillRect(0, 0, 256, 16);
        if (mode === 'tutorial') {
          const parts = String(label || '动作学习示范').split('|');
          const headTitle = (parts[0] || '动作学习示范').slice(0, 13);
          const bSteps = parts.slice(1).filter(Boolean);
          c.fillStyle = '#e2e8f0';
          c.font = '700 13px sans-serif';
          c.fillText(headTitle, 12, 38);
          const rows = bSteps.length ? bSteps.slice(0, 3) : ['① 预备中割', '② 发力中割', '③ 收势中割'];
          rows.forEach((st, idx) => {
            c.fillStyle = idx === 0 ? '#7dd3fc' : '#94a3b8';
            c.font = '11px sans-serif';
            c.fillText(String(st).slice(0, 14), 12, 62 + idx * 20);
          });
          c.strokeStyle = '#7dd3fc';
          c.lineWidth = 2.4;
          c.beginPath();
          c.arc(212, 52, 10, 0, Math.PI * 2);
          c.moveTo(212, 62); c.lineTo(212, 106);
          c.moveTo(212, 74); c.lineTo(190, 60);
          c.moveTo(212, 74); c.lineTo(234, 86);
          c.moveTo(212, 106); c.lineTo(196, 138);
          c.moveTo(212, 106); c.lineTo(230, 136);
          c.stroke();
          c.fillStyle = '#38bdf8';
          c.fillRect(12, 132, 142, 6);
        } else {
          c.fillStyle = '#94a3b8';
          c.font = '12px monospace';
          c.fillText('LIVE CHAT · 自习室', 14, 48);
          c.fillStyle = '#334155';
          for (let r = 0; r < 4; r++) c.fillRect(14, 64 + r * 20, 165 - (r % 2) * 35, 8);
        }
      };
      drawStudyMon('normal', '');
      const studyMonTex = new THREE.CanvasTexture(monCv);
      studyMonTex.colorSpace = THREE.SRGBColorSpace;
      const studyMonScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.292, 0.172),
        new THREE.MeshBasicMaterial({ map: studyMonTex }),
      );
      studyMonScreen.position.set(0, 0.175, 0.007);
      studyMonGroup.add(monStand, monNeck, monBezel, studyMonScreen);
      this.roomGroup.add(studyMonGroup);
      this._studyMonitorCtrl = {
        setMode(mode, label = '') {
          drawStudyMon(mode, label);
          studyMonTex.needsUpdate = true;
        },
        screenWorld: new V3(0.42, deskCfg.top + 0.175, 0.21),
      };

      // 3D Study Desk Lamp (`study_lamp`) & Pen Cup (`study_pencup`) & Back-Wall Curtain (`study_curtain`)
      const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.014, 18), mat(0x2c3038, 0.45));
      lampBase.position.set(0.25, deskCfg.top + 0.007, 0.14);
      const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.28, 10), mat(0x2c3038, 0.45));
      lampStem.position.set(0.25, deskCfg.top + 0.145, 0.14);
      const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4b5 });
      const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.085, 18), mat(0xd8cfc0, 0.6));
      lampShade.position.set(0.22, deskCfg.top + 0.275, 0.17);
      lampShade.rotation.z = 0.35;
      const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), lampBulbMat);
      lampBulb.position.set(0.21, deskCfg.top + 0.245, 0.17);
      const switchWorld=new V3(.212,deskCfg.top+.020,.15);
      const button=new THREE.Mesh(new THREE.CylinderGeometry(.011,.011,.006,16),mat(0xdda858));
      button.position.copy(switchWorld);
      const pool=new THREE.PointLight(0xffca81,.31,.76,.85);
      pool.position.set(.186,deskCfg.top+.212,.188);
      this.roomGroup.add(lampBase,lampStem,lampShade,lampBulb,button,pool);
      this._studyLampCtrl = {
        on: true,
        switchWorld,
        toggle(forceOn = null) {
          this.on = forceOn != null ? Boolean(forceOn) : !this.on;
          pool.intensity=this.on ? .31 : 0;
          lampShade.material.color.setHex(this.on?0xe5cfad:0x525057);
          lampBulbMat.color.setHex(this.on ? 0xffe4b5 : 0x262c36);
          return this.on;
        },
      };

      const sharedHolder = ensurePenHolderProp(this.rig, this.perf.env.cfg);
      sharedHolder.root.visible = true;
      sharedHolder.syncCfg(this.perf.env.cfg);
      this._studyPenCupWorld = new V3(HOLDER_POS.x, deskCfg.top + 0.055, HOLDER_POS.z);

      const backCurtain = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.92, 0.025), mat(0x63777b, 0.88));
      backCurtain.position.set(-0.72, 1.38, -1.40);
      this.roomGroup.add(backCurtain);
      this._studyCurtainMesh = backCurtain;

      // Subtle right-wall study room doorway frame for M61 hallway check
      const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.95, 0.68), mat(0x52463d, 0.85));
      doorPanel.position.set(1.62, 0.975, -0.55);
      this.roomGroup.add(doorPanel);

      this.staticObstacles.push({
        id: 'desk_01',
        minX: -0.59,
        maxX: 0.59,
        minZ: 0.05,
        maxZ: 0.67,
        allowChairUnder: true,
      });
    } else {
      // Open indoor athletic studio: stow props neatly off-court so center floor is 100% clear!
      this.rig.penRest.pos.set(1.45, 0.02, -1.25);
      this.rig.mugRest.pos.set(1.52, 0.02, -1.25);
      this.rig.phone.visible = false;
      if (this.rig._sharedPenHolderProp) this.rig._sharedPenHolderProp.root.visible = false;

      if (athleticMode === 'court') {
        // Paint subtle court free-throw arc / key lines on the studio floor
        const keyLine = new THREE.Mesh(
          new THREE.RingGeometry(1.24, 1.27, 32),
          new THREE.MeshBasicMaterial({ color: 0xd6ccb8, side: THREE.DoubleSide }),
        );
        keyLine.rotation.x = -Math.PI * 0.5;
        keyLine.position.set(-1.02, 0.003, 0.36);
        this.roomGroup.add(keyLine);

        const hoopObj = new BasketballHoopObject({
          id: 'hoop_01',
          rimCenter: opts.rimCenter || [-0.98, 1.98, 0.36],
        });
        const stance = hoopObj.computeShootingStance();
        const rackX = stance.pos.x - 0.20;
        const rackZ = stance.pos.z + 0.16;
        // Sleek court ball stand (top ring at y = 0.46 m so ball center rests ergonomically at y = 0.565 m)
        const rackBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.025, 16), mat(0x2c3440, 0.6));
        rackBase.position.set(rackX, 0.0125, rackZ);
        const rackStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.44, 12), mat(0x3b4454, 0.5));
        rackStem.position.set(rackX, 0.23, rackZ);
        const rackRing = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 10, 20), mat(0x64748b, 0.4));
        rackRing.rotation.x = Math.PI * 0.5;
        rackRing.position.set(rackX, 0.46, rackZ);
        this.roomGroup.add(rackBase, rackStem, rackRing);

        const ballObj = new BasketballObject({
          id: 'basketball_01',
          pos: opts.ballPos || [rackX, 0.565, rackZ],
        });
        this.roomGroup.add(hoopObj.group, ballObj.group);
        this.objects.set('hoop_01', hoopObj);
        this.objects.set('basketball_01', ballObj);
      } else if (athleticMode === 'boxing') {
        // Boxing ring mat border on studio floor
        const ringMat = new THREE.Mesh(
          new THREE.PlaneGeometry(2.1, 1.7),
          new THREE.MeshStandardMaterial({ color: 0x2b3646, roughness: 0.88 }),
        );
        ringMat.rotation.x = -Math.PI * 0.5;
        ringMat.position.set(-0.05, 0.002, 0.25);
        this.roomGroup.add(ringMat);

        const bagObj = new HeavyBagObject({
          id: 'heavy_bag_01',
          pivotPos: opts.bagPivotPos || [-0.52, 2.30, 0.30],
        });
        this.roomGroup.add(bagObj.group);
        this.objects.set('heavy_bag_01', bagObj);
      }
    }

    // Optional detour obstacle box for Case A obstacle avoidance
    if (preset.detourBox || opts.detourBox) {
      addBox(0.34, 0.42, 0.34, -0.25, 0.21, -0.58, 0xb5845b);
      this.staticObstacles.push({
        id: 'crate_01',
        minX: -0.43,
        maxX: -0.07,
        minZ: -0.76,
        maxZ: -0.40,
      });
    }

    // Optional full blockade for Case B08 path_not_found test
    if (preset.fullBlockade || opts.fullBlockade) {
      addBox(0.75, 0.85, 0.24, -0.96, 0.425, 0.16, 0x9e4747);
      addBox(0.75, 0.85, 0.24, 0.98, 0.425, 0.16, 0x9e4747);
      this.staticObstacles.push(
        { id: 'blockade_L', minX: -1.35, maxX: -0.55, minZ: 0.02, maxZ: 0.30 },
        { id: 'blockade_R', minX: 0.55, maxX: 1.78, minZ: 0.02, maxZ: 0.30 },
      );
    }

    // Interactive Hinged Casement Window (`window_01`)
    const winObj = new HingedWindowObject({
      id: 'window_01',
      hingePos: opts.windowHingePos || preset.windowHingePos || [-1.30, 0.86, 0.82],
      qInitial: opts.windowInitialQ ?? preset.windowInitialQ ?? 0.90,
      jamAngleRad: opts.windowJamQ ?? preset.windowJamQ ?? null,
      allowedHands: opts.windowAllowedHands || ['L', 'R'],
    });
    this.roomGroup.add(winObj.group);
    this.objects.set('window_01', winObj);

    // Interactive Movable Study Chair (`chair_01`)
    const startStanding = Boolean(opts.startStanding ?? preset.startStanding);
    const chairPos = opts.chairPos || preset.chairPos || (athleticMode ? [1.32, 0, -1.08] : [0, 0, -0.22]);
    const chairObj = new MovableChairObject({
      id: 'chair_01',
      pos: chairPos,
      occupiedBy: startStanding ? null : 'actor',
    });
    this.roomGroup.add(chairObj.group);
    this.objects.set('chair_01', chairObj);

    // Interactive Linear Slider on calibrated desk (`slider_01`)
    const sliderObj = new SliderObject({
      id: 'slider_01',
      startPos: [-0.46, deskCfg.top + 0.032, 0.46],
      endPos: [-0.28, deskCfg.top + 0.032, 0.46],
      initialValue: opts.sliderInitial ?? preset.sliderInitial ?? 0.50,
      faultUnreachable: Boolean(opts.faultUnreachable),
      onValueChanged: (v) => this.player?.setVolumeFractionDirect?.(v),
    });
    sliderObj.group.visible = !athleticMode;
    this.roomGroup.add(sliderObj.group);
    this.objects.set('slider_01', sliderObj);

    // Initialize Actor Posture & Leg IK
    const penHeld = opts.penHeld ?? preset.penHeld ?? true;
    this.perf.penInHand = penHeld;
    this.actor.held = { L: null, R: penHeld ? 'pen_01' : null };
    this.actor.crouchDepthM = 0;

    this.legIk.enabled = true;
    if (startStanding) {
      const [sx, sz] = opts.startPos || preset.startPos || [0, -0.55];
      const syaw = opts.startYaw ?? 0;
      this.actor.posture = 'standing';
      this.actor.activity = 'idle';
      this.actor.activityPaused = true;
      this.actor.supports = new Set(['foot.L', 'foot.R']);
      this.actor.torsoLean.set(0.03, 0, 0);
      this.legIk.snapToPose({
        rootX: sx,
        rootZ: sz,
        yaw: syaw,
        pelvisY: this.bodyProfile.dimensions.standingHipY,
      });
      this.actor.rootPos.copy(this.legIk.rootPos);
      this.actor.rootYaw = syaw;
    } else {
      const seatAnchor = chairObj.getAffordanceWorld('seat').pos;
      this.actor.posture = 'seated';
      this.actor.activity = 'writing';
      this.actor.activityPaused = false;
      this.actor.supports = new Set(['chair_01', 'foot.L', 'foot.R']);
      this.actor.torsoLean.set(0.15, 0, 0);
      const footZ = chairObj.pos.z + 0.33;
      this.legIk.isSeatedPosture = true;
      this.rig._seatedDeskGuard = true;
      this.legIk.snapToPose({
        rootX: chairObj.pos.x,
        rootZ: chairObj.pos.z + 0.02,
        yaw: chairObj.yaw,
        pelvisY: seatAnchor.y,
        footL: new V3(chairObj.pos.x + 0.070, 0, footZ),
        footR: new V3(chairObj.pos.x - 0.070, 0, footZ),
      });
      this.actor.rootPos.copy(this.legIk.rootPos);
      this.actor.rootYaw = chairObj.yaw;
    }

    // Bind orchestrated base-pose hook so Performer never pulls character back to y=1.0 desk!
    this.perf.basePoseHook = (P, dt) => this.fillOrchestratedBasePose(P, dt);
    this.perf.idle(false);
    this.fillOrchestratedBasePose(this.perf.P, 0);
    this.rig.snapAll(this.perf.P);
    this.legIk.solveLegs();
    this.rig.vrm.update(0);

    return this.observeSummary();
  }

  // Injects dynamic runtime blockade (e.g. Case B10 return path blocked after window is already closed!)
  injectReturnBlockade() {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.80, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x9e4747, roughness: 0.9 }),
    );
    m.position.set(-0.96, 0.40, 0.16);
    this.roomGroup.add(m);
    const m2 = m.clone();
    m2.position.set(0.98, 0.40, 0.16);
    this.roomGroup.add(m2);
    this.staticObstacles.push(
      { id: 'return_blockade_L', minX: -1.35, maxX: -0.55, minZ: 0.02, maxZ: 0.30 },
      { id: 'return_blockade_R', minX: 0.55, maxX: 1.78, minZ: 0.02, maxZ: 0.30 },
    );
  }

  onPlanStart() {
    if (this.fixtureId === 'desk_stream') {
      // Enable orchestrated base-pose hook in desk_stream too during plan execution so slider/composition holds persist cleanly
      this.perf.basePoseHook = (P, dt) => this.fillOrchestratedBasePose(P, dt);
    }
  }

  // Persistent Base Posture Synthesizer: respects current posture, root yaw, hand ownership, and active writing!
  fillOrchestratedBasePose(P, dt) {
    this.rig._seatedDeskGuard = (this.actor.posture === 'seated');
    this.legIk.isSeatedPosture = (this.actor.posture === 'seated');
    const nb = this.perf.env.cfg.notebook;
    P.lean.copy(this.actor.torsoLean);
    P.head.set(0, 0, 0);
    P.headFollow = this.actor.gazeFollow ?? 0.70;
    P.fixate = 'auto';
    P.shL.set(0, 0);
    P.shR.set(0, 0);
    for (const k in P.expr) P.expr[k] = 0;
    P.lid = 0.06;
    P.mouth = 0;
    P.breath = 1;
    P.noise = 0.85;
    P.blink = true;
    P.still = 0;
    P.eyesWide = false;
    Object.assign(P.hl, { body: 0.18, head: 0.15, hand: 0.10, finger: 0.07, sh: 0.16, expr: 0.20, pole: 0.18, gazeHead: 0.14 });
    P.page = -1;
    P.pageDir = 1;
    P.mugHeld = 0;
    P.penHeld = this.isHolding('R', 'pen_01') || this.perf.penInHand ? 1 : 0;

    if (this.legIk.enabled) {
      this.actor.rootPos.copy(this.legIk.rootPos);
      this.actor.rootYaw = this.legIk.rootYaw;
      this.legIk.applyPreRig(P, dt);
    } else {
      P.hip.set(0, 0, 0);
    }

    const seatedAtDesk = !this.legIk.enabled || (
      Math.abs(this.actor.rootPos.x - nb.x) < 0.32 &&
      (nb.z - this.actor.rootPos.z) < 0.68 &&
      (nb.z - this.actor.rootPos.z) > 0.15
    );
    if (this.actor.posture === 'seated' && !seatedAtDesk) {
      // Seated on a chair away from the desk: rest hands naturally on lap/thighs!
      this.perf.writeActive = false;
      this.perf.writePause = true;
      const hipY = this.legIk.sPelvisY.x;
      for (const [side, sgn] of [['L', 1], ['R', -1]]) {
        const h = P[side];
        this.legIk.localToWorld(0.115 * sgn, hipY + 0.045, 0.18, h.pos);
        h.eff = 'palm';
        h.a1 = 'f';
        this.legIk.localDirToWorld(-0.18 * sgn, -0.15, 0.97, h.d1);
        h.a2 = 'p';
        this.legIk.localDirToWorld(0, -0.98, -0.15, h.d2);
        this.legIk.localDirToWorld(0.55 * sgn, -0.35, -0.75, h.pole);
        h.grip = 'relaxed';
        h.grip2 = null;
        h.gmix = 0;
        h.hl = 0.10;
      }
      P.lean.x = 0.06;
      if (this.actor.gazeTarget) P.gaze.copy(this.actor.gazeTarget);
      else this.legIk.localToWorld(0, 1.05, 1.6, P.gaze);
    } else if (this.actor.posture === 'seated') {
      // Seated at desk: default hands rest on notebook / hold pen unless overridden by an active arm skill
      const c = Math.cos(nb.rotY);
      const s = Math.sin(nb.rotY);
      const lp = (lx, lz, h) => new V3(nb.x + lx * c + lz * s, nb.top + h, nb.z - lx * s + lz * c);

      handFlat(P.L, this.legIk.enabled ? lp(0.12, -0.143, 0.02) : lp(0.105, -0.085, 0.02), 'L');
      P.L.grip = 'rest';
      P.L.grip2 = null;
      P.L.gmix = 0;
      P.L.hl = 0;

      if (P.penHeld > 0.5) {
        const writingNow = this.actor.activity === 'writing' && !this.actor.activityPaused;
        this.perf.writeActive = writingNow;
        this.perf.writePause = !writingNow;
        const tip = this.perf.writer.toWorld({
          ...this.perf.writer.cur,
          h: writingNow ? this.perf.writer.cur.h : Math.max(0.012, this.perf.writer.cur.h),
        });
        handPen(P.R, tip);
        P.R.hl = writingNow ? 0.028 : 0.09;
        P.lean.x = writingNow ? 0.22 : 0.14;
        if (writingNow) P.shR.y += 0.12;
      } else {
        this.perf.writeActive = false;
        this.perf.writePause = true;
        handFlat(P.R, this.rig.penRest.pos.clone().add(new V3(-0.02, 0.028, -0.03)), 'R');
        P.R.grip = 'relaxed';
        P.R.hl = 0;
      }
      P.R.grip2 = null;
      P.R.gmix = 0;

      const defaultGaze = P.penHeld > 0.5 ? this.perf.writer.toWorld(this.perf.writer.cur) : lp(-0.05, -0.06, 0);
      defaultGaze.y = nb.top;
      P.gaze.copy(this.actor.gazeTarget || defaultGaze);
    } else {
      // Standing / Walking / Crouching: natural relaxed arms in actor-local frame!
      this.perf.writeActive = false;
      this.perf.writePause = true;
      const hipY = this.legIk.sPelvisY.x;
      for (const side of ['L', 'R']) {
        const sgn = side === 'L' ? 1 : -1;
        const h = P[side];
        if (this.actor.posture === 'crouching') {
          // Hands hover/rest lightly near knees while crouching
          this.legIk.localToWorld(0.15 * sgn, hipY - 0.04, 0.22, h.pos);
          h.eff = 'wrist';
          h.a1 = 'f';
          this.legIk.localDirToWorld(-0.1 * sgn, -0.65, 0.75, h.d1);
          h.a2 = 'p';
          this.legIk.localDirToWorld(-0.4 * sgn, -0.85, -0.2, h.d2);
        } else {
          // Natural relaxed side hang rotated by actor's world yaw
          this.legIk.localToWorld(0.195 * sgn, hipY - 0.008, 0.068, h.pos);
          h.eff = 'wrist';
          h.a1 = 'f';
          this.legIk.localDirToWorld(0.06 * sgn, -0.96, 0.26, h.d1);
          h.a2 = 'p';
          this.legIk.localDirToWorld(-sgn, -0.08, 0.08, h.d2);
        }
        this.legIk.localDirToWorld(0.45 * sgn, -0.35, -0.82, h.pole);
        h.grip = 'relaxed';
        h.grip2 = null;
        h.gmix = 0;
        h.hl = 0.11;
      }

      // Default forward horizon gaze in actor's facing direction unless look_at target is active
      if (this.actor.gazeTarget) {
        P.gaze.copy(this.actor.gazeTarget);
      } else {
        this.legIk.localToWorld(0, 1.32, 1.6, P.gaze);
      }
    }

    // Apply persistent hand/grasp overrides (e.g. while holding window handle between grasp -> rotate_joint -> release, or desk brace!)
    for (const side of ['L', 'R']) {
      const ov = this.actor.handOverrides[side];
      if (ov) ov(P[side], P, this);
    }

    // Apply FaceAdapter FACS / expression envelopes
    this.face.apply(P, dt);
  }

  postRigStep(dt = 1 / 60) {
    this.continuity.samplePostRig(dt, Boolean(this._planRunning));
    const m = this.legIk.measurePostRig(0);
    this.metrics.maxFootSlipM = Math.max(this.metrics.maxFootSlipM, m.maxSlipM);
    this.metrics.maxGroundPenetrationM = Math.max(this.metrics.maxGroundPenetrationM, m.maxPenetrationM);
    this.debug.updateFeet(this.legIk);

    const hoop = this.objects.get('hoop_01');
    const ball = this.objects.get('basketball_01');
    const bag = this.objects.get('heavy_bag_01');
    if (hoop) hoop.stepPhysics(dt);
    if (ball) ball.stepPhysics(dt, hoop);
    if (bag) bag.stepPhysics(dt, this.rig, Boolean(this._punchArmed));
  }

  stabilizeOnCancel() {
    // Release any temporary grasps on world objects without resetting object joint angles / positions!
    for (const side of ['L', 'R']) {
      const heldId = this.actor.held[side];
      if (heldId && heldId !== 'pen_01') {
        const obj = this.objects.get(heldId);
        if (obj) obj.holderHand = null;
        this.actor.held[side] = null;
      }
      this.contacts.releaseContact(side, null, this.simTime);
      this.actor.handOverrides[side] = null;
    }
    this.actor.supports.delete('desk_brace_L');

    if (this.actor.posture === 'transition') {
      // Settle to standing if feet are bearing weight away from chair, otherwise seated
      if (this.legIk.enabled && this.legIk.sPelvisY.x > 0.68) {
        this.actor.posture = 'standing';
        this.legIk.pelvisHeight = this.bodyProfile.dimensions.standingHipY;
        this.actor.torsoLean.set(0.03, 0, 0);
      } else {
        this.actor.posture = 'seated';
        this.actor.torsoLean.set(0.14, 0, 0);
      }
    }
    if (this.legIk.enabled && this.actor.posture === 'standing') {
      this.legIk.lockFoot('L', new V3(this.legIk.feet.L.solePos.x, 0, this.legIk.feet.L.solePos.z));
      this.legIk.lockFoot('R', new V3(this.legIk.feet.R.solePos.x, 0, this.legIk.feet.R.solePos.z));
      this.legIk.feet.L.pitch = 0;
      this.legIk.feet.R.pitch = 0;
      this.legIk.feet.L.toePitch = 0;
      this.legIk.feet.R.toePitch = 0;
    }
    return 'release_and_stabilize';
  }

  getObject(id) {
    return this.objects.get(id) || null;
  }

  isHandFree(side) {
    return this.actor.held[side] == null && !this.actor.supports.has(`desk_brace_${side}`);
  }

  isHolding(side, objId) {
    return this.actor.held[side] === objId;
  }

  getHeldObject(side) {
    return this.actor.held[side];
  }

  hasSupport(id) {
    return this.actor.supports.has(id);
  }

  isChairClearForStand(chairId = 'chair_01') {
    const ch = this.objects.get(chairId);
    if (!ch) return true;
    const deskRear = this.perf.env.cfg.desk.front - this.perf.env.cfg.desk.depth;
    return (deskRear - ch.pos.z) >= 0.54;
  }

  getNavigationObstacles(excludeIds = []) {
    const obs = [...this.staticObstacles].filter((o) => !excludeIds.includes(o.id));
    const ch = this.objects.get('chair_01');
    if (ch && ch.occupiedBy !== 'actor' && !excludeIds.includes('chair_01')) {
      obs.push(ch.getObstacleAABB());
    }
    return obs;
  }

  resolveTargetPoint(spec) {
    if (!spec) return null;
    if (Array.isArray(spec)) return new V3(spec[0], spec[1] ?? 0, spec[2] ?? 0);
    if (typeof spec === 'object' && typeof spec.x === 'number') {
      return new V3(spec.x, spec.y ?? 0, spec.z ?? 0);
    }
    if (typeof spec === 'string') {
      if (spec === 'camera') {
        if (this.fixtureId === 'study_room' && this.actor?.posture === 'standing') {
          const vw = this.perf?.env?.getView?.() || 'front';
          if (vw === 'front' || vw === 'three_quarter' || vw === 'top_desk') {
            return new V3(this.actor.rootPos.x, 1.12, this.actor.rootPos.z + 2.18);
          }
        }
        return this.perf.env.camPos();
      }
      if (spec === 'window') {
        const w = this.objects.get('window_01');
        return w ? w.getAffordanceWorld('handle').pos : this.perf.env.points.window.clone();
      }
      if (spec === 'monitor') {
        return this._studyMonitorCtrl ? this._studyMonitorCtrl.screenWorld.clone() : this.perf.env.points.monitor.clone();
      }
      if (spec === 'lamp_switch') {
        return this._studyLampCtrl ? this._studyLampCtrl.switchWorld.clone() : new V3(0.33, this.perf.env.cfg.desk.top + 0.025, 0.075);
      }
      if (spec === 'pen_cup') {
        return this._studyPenCupWorld ? this._studyPenCupWorld.clone() : new V3(0.30, this.perf.env.cfg.desk.top + 0.05, 0.22);
      }
      if (spec === 'curtain') {
        return this._studyCurtainMesh ? new V3(-0.72, 1.26, -1.36) : (this.perf.env.points.curtain?.clone() || new V3(-0.54, 1.54, -1.34));
      }
      if (spec === 'stage_center') return new V3(0.42, 0, 1.06);
      if (spec === 'stage_flare') return new V3(-0.62, 0, 1.00);
      if (spec === 'stage_runway') return new V3(0.82, 0, 0.96);
      if (spec === 'desk_front_plank') return new V3(0.0, 0, 1.04);
      if (spec === 'curtain_stance') return new V3(-0.72, 0, -0.96);
      if (spec === 'door_peek_stance') return new V3(1.02, 0, -0.58);
      if (spec === 'phone') return this.perf.env.points.phone?.clone() || new V3(0.33, 1.004, 0.5);
      if (spec === 'keyboard') return this.perf.env.points.keyboard?.clone() || new V3(0.03, 1.025, 0.36);
      if (spec === 'window_stance') {
        const w = this.objects.get('window_01');
        return w ? w.computeOptimalStance().pos : null;
      }
      if (spec === 'seat_approach') {
        const c = this.objects.get('chair_01');
        return c ? c.computeSitApproachStance().pos : null;
      }
      if (spec === 'chair_push_stance') {
        const c = this.objects.get('chair_01');
        return c ? c.computePushGripStance().pos : null;
      }
      if (spec === 'shooting_spot') {
        const h = this.objects.get('hoop_01');
        return h ? h.computeShootingStance().pos : null;
      }
      if (spec === 'boxing_spot') {
        const b = this.objects.get('heavy_bag_01');
        return b ? b.computeBoxingStance().pos : null;
      }
      if (spec.includes('.')) {
        const [objId, affId] = spec.split('.');
        const obj = this.objects.get(objId);
        return obj ? obj.getAffordanceWorld(affId).pos : null;
      }
      const obj = this.objects.get(spec);
      if (obj) return obj.getAffordanceWorld().pos;
      return this.namedTargets.get(spec) || null;
    }
    return null;
  }

  resolveTargetStance(spec) {
    if (spec === 'window_stance') {
      const w = this.objects.get('window_01');
      return w ? w.computeOptimalStance() : null;
    }
    if (spec === 'seat_approach') {
      const c = this.objects.get('chair_01');
      return c ? c.computeSitApproachStance() : null;
    }
    if (spec === 'chair_push_stance') {
      const c = this.objects.get('chair_01');
      return c ? c.computePushGripStance() : null;
    }
    if (spec === 'shooting_spot') {
      const h = this.objects.get('hoop_01');
      return h ? h.computeShootingStance() : null;
    }
    if (spec === 'boxing_spot') {
      const b = this.objects.get('heavy_bag_01');
      return b ? b.computeBoxingStance() : null;
    }
    if (spec === 'stage_center') return { pos: new V3(0.42, 0, 1.06), yaw: 0 };
    if (spec === 'stage_flare') return { pos: new V3(-0.62, 0, 1.00), yaw: 0 };
    if (spec === 'stage_runway') return { pos: new V3(0.82, 0, 0.96), yaw: 0 };
    if (spec === 'desk_front_plank') return { pos: new V3(0.0, 0, 1.04), yaw: Math.PI };
    if (spec === 'curtain_stance') return { pos: new V3(-0.72, 0, -0.96), yaw: Math.PI };
    if (spec === 'door_peek_stance') return { pos: new V3(1.02, 0, -0.58), yaw: 1.35 };
    const pos = this.resolveTargetPoint(spec);
    return pos ? { pos, yaw: null } : null;
  }

  observeSummary() {
    const win = this.objects.get('window_01');
    const chair = this.objects.get('chair_01');
    const slider = this.objects.get('slider_01');
    const ball = this.objects.get('basketball_01');
    const bag = this.objects.get('heavy_bag_01');
    const rHand = this.rig.nb('rightHand').getWorldPosition(new V3());
    const lHand = this.rig.nb('leftHand').getWorldPosition(new V3());
    const hipsW = this.rig.nb('hips').getWorldPosition(new V3());
    const headBone = this.rig.nb('head');
    const chestBone = this.rig.nb('upperChest') || this.rig.nb('chest');
    const headW = headBone ? headBone.getWorldPosition(new V3()) : hipsW.clone().add(new V3(0, 0.48, 0.03));
    const chestW = chestBone ? chestBone.getWorldPosition(new V3()) : hipsW.clone().lerp(headW, 0.62);

    return {
      fixture: this.fixtureId,
      tick: this.tick,
      simTime: Number(this.simTime.toFixed(3)),
      actorPosture: this.actor.posture,
      rootPos: this.actor.rootPos.toArray().map((v) => Number(v.toFixed(3))),
      rootYawDeg: Number(((this.actor.rootYaw * 180) / Math.PI).toFixed(1)),
      pelvisWorld: hipsW.toArray().map((v) => Number(v.toFixed(3))),
      headWorld: headW.toArray().map((v) => Number(v.toFixed(3))),
      chestWorld: chestW.toArray().map((v) => Number(v.toFixed(3))),
      rootSpeedMps: Number((this.legIk.observed.rootSpeedMps || 0).toFixed(3)),
      activity: this.actor.activity,
      activityPaused: this.actor.activityPaused,
      held: { ...this.actor.held },
      supports: [...this.actor.supports],
      handsWorld: {
        L: lHand.toArray().map((v) => Number(v.toFixed(3))),
        R: rHand.toArray().map((v) => Number(v.toFixed(3))),
      },
      feet: this.legIk.enabled ? {
        L: {
          soleWorld: this.legIk.observed.L.soleWorld.toArray().map((v) => Number(v.toFixed(3))),
          locked: this.legIk.feet.L.locked,
          slipM: Number(this.legIk.observed.L.slipM.toFixed(4)),
          penetrationM: Number(this.legIk.observed.L.penetrationM.toFixed(4)),
        },
        R: {
          soleWorld: this.legIk.observed.R.soleWorld.toArray().map((v) => Number(v.toFixed(3))),
          locked: this.legIk.feet.R.locked,
          slipM: Number(this.legIk.observed.R.slipM.toFixed(4)),
          penetrationM: Number(this.legIk.observed.R.penetrationM.toFixed(4)),
        },
      } : null,
      windowAngleRad: win ? Number(win.joint.q.toFixed(4)) : null,
      windowClosed: win ? win.isClosed() : null,
      chairPos: chair ? chair.pos.toArray().map((v) => Number(v.toFixed(3))) : null,
      sliderValue: slider ? Number(slider.value.toFixed(3)) : null,
      penHolder: this.rig._sharedPenHolderProp ? this.rig._sharedPenHolderProp.snapshot() : null,
      basketball: ball ? {
        mode: ball.mode,
        pos: ball.pos.toArray().map((v) => Number(v.toFixed(3))),
        scored: ball.scored,
        peakHeightM: Number(ball.peakHeightM.toFixed(3)),
        minRimErrM: ball.minRimHorizontalErrM < 99 ? Number(ball.minRimHorizontalErrM.toFixed(4)) : null,
      } : null,
      heavyBag: bag ? {
        hitCount: bag.hitCount,
        hitsByHand: { ...bag.hitsByHand },
        maxSwingDeg: Number(bag.maxSwingDeg.toFixed(1)),
        peakImpactSpeedMps: bag.peakImpactSpeedMps,
        evasion: { ...bag.evasionStats },
      } : null,
      contacts: this.contacts.snapshot(),
      activeResources: this.resources.snapshot(),
      faceChannels: this.face.snapshot(),
      dynamics: { ...this.dynamics },
      joints: this.joints.snapshot(),
      continuity: { ...this.continuity.telemetry },
    };
  }

  setDynamics(patch = {}) {
    if (patch.speed != null) this.dynamics.speed = Math.max(0.20, Math.min(3.0, Number(patch.speed)));
    if (patch.intensity != null) this.dynamics.intensity = Math.max(0.20, Math.min(1.85, Number(patch.intensity)));
    if (patch.elbowBias != null) this.dynamics.elbowBias = patch.elbowBias;
    if (patch.elbowSwivelDeg != null) this.dynamics.elbowSwivelDeg = Number(patch.elbowSwivelDeg);
    if (patch.jointLimitScale != null) this.dynamics.jointLimitScale = Math.max(0.35, Math.min(1.35, Number(patch.jointLimitScale)));
    if (patch.shoulderMaxElevationDeg != null) this.dynamics.shoulderMaxElevationDeg = Number(patch.shoulderMaxElevationDeg);
    if (patch.elbowMaxFlexDeg != null) this.dynamics.elbowMaxFlexDeg = Number(patch.elbowMaxFlexDeg);
    if (patch.wristMaxSwingDeg != null) this.dynamics.wristMaxSwingDeg = Number(patch.wristMaxSwingDeg);
    Object.assign(this.joints.baseConfig, {
      jointLimitScale: this.dynamics.jointLimitScale,
      elbowBias: this.dynamics.elbowBias,
      elbowSwivelDeg: this.dynamics.elbowSwivelDeg,
      shoulderMaxElevationDeg: this.dynamics.shoulderMaxElevationDeg,
      elbowMaxFlexDeg: this.dynamics.elbowMaxFlexDeg,
      wristMaxSwingDeg: this.dynamics.wristMaxSwingDeg,
    });
    return { ...this.dynamics };
  }

  setMonitorTutorial(active, label = '', breakdownSteps = []) {
    const encoded = Array.isArray(breakdownSteps) && breakdownSteps.length > 0
      ? [label, ...breakdownSteps].join('|')
      : label;
    if (this._studyMonitorCtrl) {
      this._studyMonitorCtrl.setMode(active ? 'tutorial' : 'normal', encoded);
    }
    if (this.legacyRoomGroup?.userData?.setMonitorOmen) {
      this.legacyRoomGroup.userData.setMonitorOmen(active ? 'tutorial' : 'normal', encoded);
    }
  }

  toggleStudyLamp(forceOn = null) {
    if (this._studyLampCtrl) {
      return this._studyLampCtrl.toggle(forceOn);
    }
    if (this.legacyRoomGroup?.userData?.setLampOmen) {
      const cur = this.legacyRoomGroup.userData.getRoomOmenState?.()?.lampMode || 'normal';
      const next = forceOn === false || (forceOn == null && cur === 'normal') ? 'cold_out' : 'normal';
      this.legacyRoomGroup.userData.setLampOmen(next);
      return next === 'normal';
    }
    return true;
  }

  getDynamics() {
    return { ...this.dynamics };
  }
}
