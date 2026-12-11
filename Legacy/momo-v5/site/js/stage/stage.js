// stage.js: the stream picture. Room drawing + window rain + transparent 3D girl + foreground glow/steam.
// export createStage(host, {lighting, background, mode, speed, ...}) -> Promise<stage>. API per docs/v5-build.md §4.
import * as THREE from 'three';
import { loadRig, makeRng, copyPose, makePose, ease } from './rig.js?v=desk-contact-4';
import { Performer, ACTIONS, ALIASES, FACES, handHang, AMB_EXTRA, NEW_CLIPS } from './actions.js';
import { Rain } from './rain.js';
import { Ink } from './ink.js';
import { makeBreach } from './breach.js';
import { makeNotebook } from './notebook.js';
import { createPenCup } from './pen-cup.js';
import { startPhoneBreak } from './phonebreak.js';

const SITE = new URL('../../', import.meta.url);
const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// ---------------------------------------------------------------------------
// Everything that has to line up with the room drawing lives here. Re-tune when the art changes.
// Frame coordinates are normalized to the 16:9 stream frame (0..1, origin top-left).
// ---------------------------------------------------------------------------
export const STAGE_CONFIG = {
  camera: { pos: [0, 1.52, 1.55], look: [0, 1.27, 0], fov: 30 },
  // invisible depth-only box that hides her below the drawn desk top. top = desk surface height,
  // front/depth = near/far edge in z. Raise `top` or shrink `depth` to move the cut line in the picture.
  desk: { top: 1.0, front: 0.75, depth: 0.72, width: 2.4, x: 0 },
  penCup: { x: 0.53, z: 0.35 },
  notebook: { x: 0.04, z: 0.42, rotY: 0.1, top: 1.012, w: 0.42, d: 0.3 },
  mug: { x: -0.36, z: 0.36, r: 0.042, h: 0.095, color: 0xe9e2d4, handleYaw: 2.4 },
  // the second cup (prop('cup2')): where it ends up on the empty side of the desk, and how far she pushes it there [dx, dz]
  cup2: { x: 0.3, z: 0.22, push: [0.12, 0.04] },
  // The drawn mug in the room picture. While the 3D mug rests, the 3D one is hidden and the drawing shows;
  // while she holds it, `rect` is covered by a patch: a clean plate image if there is one
  // (img/room/room_<lighting>_plate.jpg or `plate`), else a per-row fill from the pixels either side.
  // rect/opening in frame coords. Set drawnMug: null if the drawing has no mug (then the 3D mug is always shown).
  drawnMug: { rect: [0.1625, 0.8222, 0.0938, 0.1778], opening: [0.1995, 0.838], plate: null },
  // pos: the drawn monitor (cool fill light). look: where her eyes go to read it; nudged forward of the drawing
  // so she turns about 60 degrees (a three-quarter face) instead of showing the back of her head.
  monitor: { pos: [0.6, 1.25, -0.08], look: [0.5, 1.28, 0.3], glow: [[0.776, 0.344], [1.0, 0.37]], glowR: 0.09 }, // glow: the top edge we see, frame coords
  window: {
    pos: [-0.98, 1.62, -1.39],
    rect: [0, 0, 0.2802, 0.4056],
    panes: [[[0.0005, 0], [0.1281, 0], [0.1354, 0.4019], [0.0104, 0.4019]], [[0.1422, 0], [0.276, 0], [0.2802, 0.4046], [0.1495, 0.4046]]],
  },
  phone: { pos: [0.33, 1.004, 0.5], screen: [0.7646, 0.9167, 0.075, 0.0833], tilt: -0.26, // screen: x, y, w, h (frame coords)
    // the 3D phone (stage.phone.*): rest = [x, z] of its centre where the drawn one lies, yaw, size [w, h, d] m.
    // rect: the drawn phone (+ its shadow) in frame coords, painted over while the 3D one is off its spot
    rest: [0.371, 0.352], yaw: 0.03, size: [0.074, 0.158, 0.0085], rect: [1446 / 1920, 972 / 1080, 190 / 1920, 108 / 1080],
    land: { x: 0.375, z: 0.335, yaw: 0.38 } }, // where drop() lands it, face down (over the drawn one's spot)
  // drawn props that would double her 3D ones; painted out with a row fill (the page's ruled lines are horizontal,
  // so a left/right blend keeps them). Default: the pencil lying on the notebook in room_*.jpg (1920x1080 px / size).
  // Second polygon: the drawn scribbles on her writing page (her own ink replaces them, see ink.js).
  hide: [[[1064 / 1920, 999 / 1080], [1121 / 1920, 996 / 1080], [1338 / 1920, 1.0], [1186 / 1920, 1.0]], // pencil + its soft shadow
    [[708 / 1920, 1003 / 1080], [905 / 1920, 1003 / 1080], [905 / 1920, 1053 / 1080], [708 / 1920, 1053 / 1080]]],
  keyboard: [0.03, 1.025, 0.36], // in front of her, below the frame: elbows bent, not reaching
  lamp: [0.24, 1.44, -0.12],
  wallZ: -1.42,
};

const LIGHTS = {
  // Cold rooms (2026-12-08 regrade): the lamp is a dim neutral LED, the monitor is her cold key from her left,
  // shadows are blue-grey. glow scales the model's emissive hair tips. fig: silhouette colour for figures().
  night: { hemi: [0x7484a0, 0x16181e, 0.25], lamp: [0xe4e8ee, 0.15], bounce: [0x8a94a8, 0.07], mon: [0x93b2ff, 0.55], rim: [0x5c74b0, 0.3], key: [0xaebcd4, 0.05], rain: 1, monGlow: 1, glow: 0.18, fig: 0x07080b, figK: 0.55 },
  dusk: { hemi: [0x8c96a8, 0x26282e, 0.6], lamp: [0xe6e6e2, 0.14], bounce: [0x9aa2b0, 0.08], mon: [0x9ab4ff, 0.32], rim: [0x8494b8, 0.55], key: [0xc2cad8, 0.16], rain: 0.85, monGlow: 0.6, glow: 0.3, fig: 0x0d0e11, figK: 0.4 },
  day: { hemi: [0xd6dce6, 0x585a5e, 0.86], lamp: [0xf0f0f0, 0.0], bounce: [0xc8ccd4, 0.1], mon: [0xc8d8ff, 0.12], rim: [0xdde4ee, 0.42], key: [0xdfe5ee, 0.26], rain: 0.6, monGlow: 0.22, glow: 0.45, fig: 0x1e2024, figK: 0.26 },
};
// lights(mode): multipliers over the time-of-day table. room = brightness of the drawing; out = the lamp-off drawing.
const LMODES = {
  normal: { lamp: 1, hemi: 1, rim: 1, key: 1, bounce: 1, mon: 1, glow: 1, room: 1, out: 0, monFx: 1 },
  dim: { lamp: 0.4, hemi: 0.55, rim: 0.6, key: 0.4, bounce: 0.45, mon: 0.9, glow: 0.6, room: 0.62, out: 0, monFx: 0.9 },
  out: { lamp: 0, hemi: 0.2, rim: 0.4, key: 0, bounce: 0, mon: 1.0, glow: 0.25, room: 1, out: 1, monFx: 1.0 },
  monitor: { lamp: 0, hemi: 0.07, rim: 0.18, key: 0, bounce: 0, mon: 1.35, glow: 0.1, room: 0.6, out: 1, monFx: 1.15 },
};

const EXCLUDE_GROUPS = {
  drink: ['sip', 'blow_cocoa', 'hold_mug', 'check_cup', 'sip_read', 'sip_never'],
  window: ['look_window', 'look_window_long', 'window_linger'],
  cosy: ['sip', 'blow_cocoa', 'hold_mug', 'check_cup', 'stretch', 'yawn_cover', 'rub_eyes', 'sleepy_sway', 'hair_tuck', 'hair_fiddle', 'rub_hands', 'chin_rest', 'small_laugh', 'cover_mouth_laugh', 'wave_small', 'finger_heart', 'fist_pump_small', 'thumbs_up', 'clap_silent', 'hands_together', 'pout', 'doodle_small', 'look_window_long', 'sit_back', 'neck_stretch', 'shoulder_roll', 'settle_in',
    'sip_read', 'rub_temple', 'rub_neck', 'neck_roll_full', 'stretch_forward', 'stretch_side', 'sigh_drop', 'yawn_stifle', 'lean_back_ceiling', 'bangs_push', 'pen_twirl'],
};

function merge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') merge(a[k], b[k]); else a[k] = b[k]; } return a; }

// Read the art sidecar (img/room/room.json) into frame-normalized config. Unknown layouts fall back to
// looking for any key named like window/glass with a rect.
export function applyRoomSidecar(cfg, j) {
  if (!j || typeof j !== 'object') return false;
  const size = Array.isArray(j.size) ? j.size : typeof j.size === 'string' ? j.size.split('x').map(Number) : [j.width || 1920, j.height || 1080];
  const [W, H] = size; const P = (p) => [p[0] / W, p[1] / H];
  const box = (b) => [b[0] / W, b[1] / H, (b[2] - b[0]) / W, (b[3] - b[1]) / H]; // [x0,y0,x1,y1] -> [x,y,w,h]
  let any = false;
  const w = j.window;
  if (w && typeof w === 'object') {
    if (Array.isArray(w.glass_bbox)) { cfg.window.rect = box(w.glass_bbox); any = true; }
    if (Array.isArray(w.panes_poly)) { cfg.window.panes = w.panes_poly.map((poly) => poly.map(P)); any = true; }
    else if (Array.isArray(w.panes_bbox)) { cfg.window.panes = w.panes_bbox.map((b) => { const [x, y, ww, hh] = box(b); return [[x, y], [x + ww, y], [x + ww, y + hh], [x, y + hh]]; }); }
  }
  if (j.plates && typeof j.plates === 'object') { cfg.drawnMug = cfg.drawnMug || {}; cfg.drawnMug.plates = j.plates; } // {night:'room_night_plate.jpg', ...}
  if (Array.isArray(j.mug)) { cfg.drawnMug = cfg.drawnMug || {}; cfg.drawnMug.rect = box(j.mug); if (j.mug_opening?.centre) cfg.drawnMug.opening = P(j.mug_opening.centre); any = true; }
  if (Array.isArray(j.phone_screen)) { const [x, y, ww, hh] = box(j.phone_screen); cfg.phone.screen = [x, y, ww, hh]; }
  if (Array.isArray(j.phone)) { const b = j.phone; cfg.phone.rect = box([b[0] - 12, b[1] - 11, b[2] + 12, Math.min(H, b[3] + 11)]); }
  const g = j.monitor_glow_anchor;
  if (g && Array.isArray(g.edge_top)) cfg.monitor.glow = g.edge_top.map(P);
  if (typeof j.desk_far_edge_y === 'number') cfg.deskFarEdgeY = j.desk_far_edge_y / H;
  if (!any) {
    // generic: any window/glass key holding a rect
    const seen = new Set();
    const norm = (r) => (Array.isArray(r) && r.length === 4 && r.every((v) => typeof v === 'number') ? (r[2] > r[0] && r[3] > r[1] && r[2] > 2 ? box(r) : [r[0] / W, r[1] / H, r[2] / W, r[3] / H]) : null);
    const walk = (o) => { if (!o || typeof o !== 'object' || seen.has(o)) return null; seen.add(o); for (const k of Object.keys(o)) { if (/window|glass/i.test(k)) { const r = norm(o[k]) || norm(o[k]?.rect); if (r) return r; } } for (const k of Object.keys(o)) { const r = walk(o[k]); if (r) return r; } return null; };
    const r = walk(j); if (r) { cfg.window.rect = r; cfg.window.panes = null; any = true; }
  }
  return any;
}

export async function createStage(host, opts = {}) {
  const o = { lighting: 'night', background: 'auto', mode: 'live', speed: 1, idle: true, model: new URL('models/placeholder.vrm', SITE).href, ...opts };
  const cfg = merge(JSON.parse(JSON.stringify(STAGE_CONFIG)), o.config || {});
  const rng = makeRng(o.seed ?? ((Math.random() * 2 ** 32) >>> 0));
  const corr = { act: {}, jk: { acc: 0, wrong: 0, lastWrong: 0, drove: false }, stretchOn: false }; // corrupt(): declared early, the frame loop reads it
  const apr = { on: false, cur: null, steps: [], i: 0, timers: [], res: null, lift: null, hold: false, runId: 0 };
  const hof = { k: 0, to: 0, timer: null };
  const scr = { on: false, tear: null, iv: 0, timer: 0, p: null }; // scream(): the frame loop holds while it is on
  const pka = { on: false, auto: false, p: 0.25, after: 4000, timer: 0, wait: null, rect: null, res: null, holdT: 0, pan0: 0, src: null }; // peekAround()
  const ud = { mesh: null, timer: null, k: 0, to: 0 };
  const ht = { cv: null, c: null, to: 0, k: 0, locks: null, t: 0, seed: 7 };
  const cur = { cv: null, c: null, k: 0, to: 0, part: 0, strands: null, seed: 3 };
  const pnd = { on: false, tear: null, timers: [], jolt: { x: 0, y: 0, r: 0 } };
  const bang = { k: 0, to: 0, on: false };
  const listeners = {};
  let thunderId = 0, lastThunder = null;
  const emit = (evt, p = {}) => { for (const fn of [...(listeners[evt] || [])]) { try { fn(p); } catch (e) { console.error('[stage]', evt, e); } } };

  // ---------- DOM ----------
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  host.style.overflow = 'hidden';
  const root = document.createElement('div');
  Object.assign(root.style, { position: 'absolute', inset: '0', overflow: 'hidden', background: '#0b0c10' });
  host.appendChild(root);
  const room = document.createElement('div');
  Object.assign(room.style, { position: 'absolute', left: '0', top: '0', transformOrigin: '0 0' });
  root.appendChild(room);
  const bg = new Image(); bg.decoding = 'async'; bg.alt = '';
  Object.assign(bg.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', userSelect: 'none', pointerEvents: 'none' });
  room.appendChild(bg);
  const patch = document.createElement('canvas');
  Object.assign(patch.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', opacity: '0' });
  room.appendChild(patch);
  const hidePatch = document.createElement('canvas');
  Object.assign(hidePatch.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' });
  room.insertBefore(hidePatch, patch);
  const rain = new Rain(room, cfg.window, makeRng(rng() * 1e9));
  // the lamp-off drawing (lights 'out' / 'monitor'), with its own paint-out of the drawn pencil and scribbles
  const outImg = new Image(); outImg.decoding = 'async'; outImg.alt = '';
  Object.assign(outImg.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', opacity: '0' });
  const outHide = document.createElement('canvas');
  Object.assign(outHide.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', opacity: '0' });
  room.insertBefore(outImg, rain.cv); room.insertBefore(outHide, rain.cv);
  // the drawn phone painted out while the 3D one is in her hand / lies elsewhere (one per drawing)
  const phPatch = document.createElement('canvas'), phPatchOut = document.createElement('canvas');
  for (const cv of [phPatch, phPatchOut]) Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', opacity: '0' });
  room.insertBefore(phPatch, patch); room.insertBefore(phPatchOut, rain.cv);
  const outInfo = { ok: false, img: null, w: 0, h: 0 };

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: o.mode === 'vod' ? 'low-power' : 'default' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const gl = renderer.domElement;
  Object.assign(gl.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' });
  root.appendChild(gl);
  const fx = document.createElement('canvas');
  Object.assign(fx.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' });
  root.appendChild(fx);
  const fxc = fx.getContext('2d');
  const gfx = document.createElement('canvas'); // glitch(): post effects drawn over the composed frame
  Object.assign(gfx.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', display: 'none' });
  root.appendChild(gfx);
  const gfxc = gfx.getContext('2d');

  // ---------- scene ----------
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(cfg.camera.fov, 16 / 9, 0.03, 30);
  const camState = { shot: 'stream', pos: new V3(...cfg.camera.pos), look: new V3(...cfg.camera.look), fov: cfg.camera.fov, panX: 0, zoom: 1, blur: 0, dim: 1, plane: 'wall' };
  // the stream camera without view offset: maps world points to room-drawing coordinates (0..1)
  const streamCam = new THREE.PerspectiveCamera(cfg.camera.fov, 16 / 9, 0.03, 30);
  streamCam.position.set(...cfg.camera.pos); streamCam.lookAt(new V3(...cfg.camera.look)); streamCam.updateMatrixWorld(); streamCam.updateProjectionMatrix();
  const figs = { groups: [], mat: null, geos: null, list: [], t: 0 };
  const L = {
    hemi: new THREE.HemisphereLight(0xffffff, 0x000000, 1),
    lamp: new THREE.SpotLight(0xffffff, 1, 3.5, 1.2, 0.85, 1.4), // wide and soft so no cone edge crosses her or the mug
    // desk bounce as a directional fill from below: a point light at page height burned a hot spot on the forearm
    bounce: new THREE.DirectionalLight(0xffffff, 1),
    mon: new THREE.PointLight(0xffffff, 1, 3, 1.2),
    rim: new THREE.DirectionalLight(0xffffff, 1),
    key: new THREE.DirectionalLight(0xffffff, 1),
    phone: new THREE.PointLight(0xbfd6ff, 0, 0.9, 2),
    cold: new THREE.DirectionalLight(0xa8bce8, 0), // coldLight(): the screen in front of her, from a little below
  };
  L.lamp.position.set(...cfg.lamp); L.lamp.target.position.set(cfg.notebook.x, cfg.notebook.top, cfg.notebook.z - 0.05);
  L.bounce.position.set(0.05, 0.2, 1.1); L.bounce.target.position.set(0, 1.25, 0.1);
  L.cold.position.set(0.05, 1.12, 1.6); L.cold.target.position.set(0, 1.42, 0);
  L.mon.position.set(...cfg.monitor.pos);
  L.rim.position.set(-1.6, 1.9, -1.3); L.rim.target.position.set(0, 1.3, 0);
  L.key.position.set(0.3, 1.8, 2.0); L.key.target.position.set(0, 1.35, 0);
  L.phone.position.set(cfg.phone.pos[0], cfg.phone.pos[1] + 0.05, cfg.phone.pos[2]);
  for (const l of Object.values(L)) { scene.add(l); if (l.target) scene.add(l.target); }

  // depth-only desk occluder, drawn first
  const d = cfg.desk;
  const deskBackPad = 0.16; // Align the depth matte to the rear edge of the painted desktop.
  const occ = new THREE.Mesh(new THREE.BoxGeometry(d.width, 1.2, d.depth + deskBackPad), new THREE.MeshBasicMaterial({ colorWrite: false }));
  occ.position.set(d.x, d.top - 0.6, d.front - (d.depth + deskBackPad) / 2); occ.renderOrder = -10;
  scene.add(occ);
  // Project the painted rear desk edge onto the wardrobe only. Forearms and hands
  // continue to use the physical tabletop depth, including when they bridge its edge.
  const deskEdge = new THREE.Plane().setFromCoplanarPoints(
    streamCam.position, unprojectZ(0, 0.819, 0.28), unprojectZ(1, 0.819, 0.28),
  );
  if (deskEdge.distanceToPoint(unprojectZ(0.5, 0.75, 0.28)) < 0) deskEdge.negate();
  const deskCenter = new THREE.BufferGeometry().setFromPoints([
    unprojectZ(0.375, 0.819, 0.16), unprojectZ(0.625, 0.819, 0.16),
    unprojectZ(0.625, 1.08, 0.16), unprojectZ(0.375, 1.08, 0.16),
  ]);
  deskCenter.setIndex([0, 2, 1, 0, 3, 2]);
  const deskCenterOccluder = new THREE.Mesh(deskCenter, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }));
  deskCenterOccluder.renderOrder = -10;
  scene.add(deskCenterOccluder);
  const mugOccluder = new THREE.Mesh(
    new THREE.CylinderGeometry(cfg.mug.r, cfg.mug.r * 0.92, cfg.mug.h, 20),
    new THREE.MeshBasicMaterial({ colorWrite: false }),
  );
  mugOccluder.position.set(cfg.mug.x, d.top + cfg.mug.h / 2, cfg.mug.z);
  mugOccluder.renderOrder = -10;
  mugOccluder.visible = false;
  scene.add(mugOccluder);
  const penCup = createPenCup(cfg.penCup.x, d.top, cfg.penCup.z);
  scene.add(penCup);

  // ---------- the girl ----------
  const rig = await loadRig(o.model, scene, cfg, rng);
  rig.vrm.scene.traverse((node) => {
    for (const material of [].concat(node.material || [])) {
      if (!/^(Tops|Bottoms)_/.test(material.name)) continue;
      material.clipping = true;
      material.clippingPlanes = [deskEdge];
    }
  });
  const points = {
    monitor: new V3(...(cfg.monitor.look || cfg.monitor.pos)),
    window: new V3(...cfg.window.pos),
    phone: new V3(...cfg.phone.pos),
    keyboard: new V3(...cfg.keyboard),
    door: new V3(1.6, 1.5, -0.35), // her room door: off the frame to her left (screen right), a little behind her
  };
  const fxState = { phone: 0, mon: 0, monPulse: 0, steamPush: 0, steam: [], steam2: [], steamOn: true, steam2On: false, lightning: 0, flashLight: 0 };
  const phN = new V3();
  const env = {
    cfg, points, camPos: () => camera.position.clone(),
    phoneLight: () => api.phoneLight(),
    onClip: (name, on) => emit('clip', { name, on }),
    onPeekFrame: null,
  };
  const perf = new Performer(rig, env, rng);
  // ink on her page
  const ink = new Ink(scene, perf.writer, rig, (rng() * 1e9) >>> 0);
  let nbk = null; // the notebook under the hand cam (notebook.js), built on first use
  const NB = () => nbk || (nbk = makeNotebook({ scene, cfg, writer: perf.writer, rig, ink, font: wtFont(), perf, emit: (k, ph, ex) => juEmit(k, ph, ex), lighting: () => lighting }));
  ink.prefill();
  perf.on('pagelift', ({ dir }) => {
    if (nbk?.on) { if (dir > 0) ink.clear(); return; } // the hand cam's notebook draws its own flap
    rig.pageBlank();
    if (dir > 0) { const [pw, ph] = rig.pageSize; ink.stampOnto(rig.pageCanvas.getContext('2d'), rig.pageCanvas.width, rig.pageCanvas.height, pw, ph); rig.pageTex.needsUpdate = true; ink.clear(); }
  });
  perf.on('pageland', ({ dir }) => { if (dir < 0 && !nbk?.on) { ink.fillPage(); perf.writer.pageFull = true; } }); // (a diary flip back is not her going back to reread)
  perf.on('jump', ({ newPage }) => { ink.clear(); ink.prefill(); void newPage; });
  for (const e of ['pen', 'page', 'sip', 'cupdown', 'cupup', 'chair', 'key', 'stretch', 'blow', 'penclick', 'tick', 'timer', 'pendrop', 'cuppick', 'cupdown2', 'cupslide']) perf.on(e, (p) => { emit(e, p); if (e === 'blow') fxState.steamPush = 1; });
  // phone: stage.on('phoneFlick') etc., and on the page bus as 'stage:phoneFlick' (live stage only, not the VOD copy)
  for (const e of ['phoneUp', 'phoneFlick', 'phoneRelease', 'phoneDrop', 'phoneSettle', 'phoneDown']) perf.on(e, (p) => { emit(e, p); if (o.mode !== 'vod') window.WW?.bus?.emit?.('stage:' + e, p); });
  // motion horror variants (actions.js: glitch freeze/twice, stretch_far, sip_never, window_linger, tuck_hidden):
  // stage.on('motion') and 'stage:motion' {kind, phase, name?}; the paired sound (music.distort) on the same frame
  perf.on('motion', (p) => {
    emit('motion', p);
    if (o.mode === 'vod') return;
    try { window.WW?.bus?.emit?.('stage:motion', p); } catch (e) { /* listeners */ }
    if (p?.music) try { window.WW?.audio?.music?.distort?.(p.music.kind, p.music); } catch (e) { /* audio */ }
  });
  perf.on('cough', (p) => emit('cough', p));

  // ---------- room background ----------
  let lighting = LIGHTS[o.lighting] ? o.lighting : 'night';
  const bgCandidates = (name) => {
    if (o.background && o.background !== 'auto') return [o.background];
    return [`img/room/room_${name}.jpg`, `img/room/room_${name}.png`, 'img/room/room_night.jpg', 'img/room/_blockout.png'].map((p) => new URL(p, SITE).href);
  };
  async function loadBackground(name) {
    if (o.background === 'none' || o.background === null) { bg.style.display = 'none'; hidePatch.style.display = 'none'; root.style.background = 'transparent'; return; }
    for (const url of bgCandidates(name)) {
      const ok = await new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
      if (ok) {
        bg.src = url; bgInfo = { url, w: ok.naturalWidth, h: ok.naturalHeight, img: ok };
        // the art sidecar carries the window panes, the drawn mug and the phone screen
        if (/_blockout\.png$/.test(url)) {
          // dev blockout (1536x864 render, no mug, no pencil): its own window panes
          cfg.drawnMug = null; cfg.hide = []; cfg.phone.rect = null; // no drawn phone either: the 3D one always shows
          cfg.window.rect = [0, 0, 432 / 1536, 351 / 864];
          cfg.window.panes = [[[0, 0], [215 / 1536, 0], [215 / 1536, 351 / 864], [0, 351 / 864]], [[220 / 1536, 0], [432 / 1536, 0], [432 / 1536, 351 / 864], [220 / 1536, 351 / 864]]];
          rain.win = cfg.window; if (o.config) merge(cfg, o.config);
        } else if (!o.config?.noSidecar && /room_[a-z]+\.(jpg|png|webp)$/i.test(url)) {
          for (const side of [new URL('img/room/room.json', SITE).href]) {
            try { const j = await fetch(side).then((r) => (r.ok ? r.json() : null)); if (j && applyRoomSidecar(cfg, merge(j, {}))) { rain.win = cfg.window; break; } } catch (e) { /* no sidecar */ }
          }
          if (o.config) merge(cfg, o.config);
        }
        // the lamp-off picture of the same room, if the art has one
        outInfo.ok = false; outImg.removeAttribute('src');
        if ((!o.background || o.background === 'auto') && (name === 'night' || name === 'dusk')) { // daylight needs no lamp-off plate
          const outUrl = new URL(`img/room/room_${name}_out.jpg`, SITE).href;
          const oi = await new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = outUrl; });
          if (oi) { outImg.src = outUrl; Object.assign(outInfo, { ok: true, img: oi, w: oi.naturalWidth, h: oi.naturalHeight }); }
        }
        // a clean plate (the same picture without the mug) makes the lifted-mug patch exact
        bgInfo.plate = null;
        const plateRel = cfg.drawnMug?.plates?.[name] ? 'img/room/' + cfg.drawnMug.plates[name] : cfg.drawnMug?.plate;
        if (plateRel) {
          const plateUrl = new URL(plateRel, SITE).href;
          bgInfo.plate = await new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = plateUrl; });
        }
        plateOv.base = bgInfo; plateOv.outBase = { ok: outInfo.ok, img: outInfo.img, w: outInfo.w, h: outInfo.h, src: outInfo.ok ? outImg.src : null };
        const ov = plateOv.byL[name]; // setPlate() for this lighting (another lighting's override stays with that lighting)
        if (ov?.img) { bg.src = ov.url; bgInfo = { ...plateOv.base, url: ov.url, w: ov.img.naturalWidth, h: ov.img.naturalHeight, img: ov.img }; }
        if (ov?.outImg) { outImg.src = ov.outUrl; Object.assign(outInfo, { ok: true, img: ov.outImg, w: ov.outImg.naturalWidth, h: ov.outImg.naturalHeight }); }
        layout(); applyRoomLook(); return;
      }
    }
  }
  let bgInfo = null;
  const plateOv = { byL: {}, base: null, outBase: null, tok: 0 };

  // ---------- layout: a 16:9 frame that covers the host ----------
  const frame = { hw: 1, hh: 1, vw: 1, vh: 1, ox: 0, oy: 0, dpr: 1 };
  function layout() {
    const r = host.getBoundingClientRect();
    const hw = Math.max(2, Math.round(r.width)), hh = Math.max(2, Math.round(r.height));
    let vw, vh;
    if (hw / hh > 16 / 9) { vw = hw; vh = hw * 9 / 16; } else { vh = hh; vw = hh * 16 / 9; }
    Object.assign(frame, { hw, hh, vw, vh, ox: (vw - hw) / 2, oy: (vh - hh) / 2 });
    frame.dpr = Math.min(window.devicePixelRatio || 1, o.mode === 'vod' ? 1 : 1.5) * (o.pixelRatio || 1);
    renderer.setPixelRatio(frame.dpr); renderer.setSize(hw, hh, false);
    fx.width = Math.round(hw * frame.dpr); fx.height = Math.round(hh * frame.dpr);
    Object.assign(room.style, { width: vw + 'px', height: vh + 'px' });
    rain.layout(vw, vh);
    updateFaceKeep(); if (camState.shot === 'stream') camState.zoom = faceKeep.z;
    applyCamera();
    if (bgInfo && r.width >= 4 && r.height >= 4) { drawPatch(); drawHide(); } // player hidden (ended, no mini-player): nothing to patch yet
  }
  function applyCamera() {
    camera.fov = camState.fov; camera.aspect = 16 / 9;
    camera.position.copy(camState.pos); camera.lookAt(camState.look);
    // keepFaceSize(): a crop-zoom around her head (exact for the drawing too: it is the same projection, cropped)
    const Z = camState.zoom || 1;
    let offX = frame.ox - camState.panX * frame.vw, offY = frame.oy;
    if (Z > 1.001) {
      const f = camState.zoomAt || [0.5, 0.42];
      offX = clamp(f[0] * frame.vw * (Z - 1) + frame.ox, 0, frame.vw * Z - frame.hw); offY = clamp(f[1] * frame.vh * (Z - 1) + frame.oy, 0, frame.vh * Z - frame.hh);
    }
    camera.setViewOffset(frame.vw * Z, frame.vh * Z, offX, offY, frame.hw, frame.hh);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    // room layer follows the camera: for any camera other than the stream one, the drawing is re-projected as the
    // plane it mostly is (the back wall; the desk for the paper shot) with a CSS homography
    const moved = camState.pos.distanceToSquared(streamCam.position) > 1e-8 || camState.look.distanceToSquared(new V3(...cfg.camera.look)) > 1e-8 || Math.abs(camState.fov - cfg.camera.fov) > 1e-6;
    camState.H = null;
    if (!moved) room.style.transform = Z > 1.001 ? `translate(${-offX}px, ${-offY}px) scale(${Z})` : `translate(${-frame.ox}px, ${-frame.oy}px)`;
    else { const H = coverH(planeHomography(camState.plane)); camState.H = H; room.style.transform = H ? cssMatrix(H) : `translate(${-frame.ox}px, ${-frame.oy}px)`; }
    applyRoomLook();
  }
  // the drawing must always cover the frame: if the plane mapping leaves a gap, scale it up about the frame centre
  function coverH(H) {
    if (!H) return null;
    const mapP = (M, x, y) => { const w = M[6] * x + M[7] * y + M[8]; return [(M[0] * x + M[1] * y + M[2]) / w, (M[3] * x + M[4] * y + M[5]) / w]; };
    const covers = (M) => {
      const q = [[0, 0], [frame.vw, 0], [frame.vw, frame.vh], [0, frame.vh]].map(([x, y]) => mapP(M, x, y));
      for (const [px, py] of [[0, 0], [frame.hw, 0], [frame.hw, frame.hh], [0, frame.hh]]) {
        for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; if ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]) < -0.5) return false; }
      }
      return true;
    };
    const scaled = (s) => { const cx = frame.hw / 2, cy = frame.hh / 2; const S = [s, 0, cx * (1 - s), 0, s, cy * (1 - s), 0, 0, 1]; const r = new Array(9).fill(0); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i * 3 + j] += S[i * 3 + k] * H[k * 3 + j]; return r.map((v) => v / r[8]); };
    if (covers(H)) return H;
    let lo = 1, hi = 4; if (!covers(scaled(hi))) return scaled(hi);
    for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (covers(scaled(m))) hi = m; else lo = m; }
    return scaled(hi * 1.01);
  }
  // homography taking room-drawing px (stream frame) to host px under the current camera, for a world plane
  function planeHomography(kind) {
    const pts = [];
    if (kind === 'desk') { const y = cfg.desk.top; for (const [x, z] of [[-0.5, 0.15], [0.55, 0.15], [0.55, 0.72], [-0.5, 0.72]]) pts.push(new V3(x, y, z)); }
    else if (kind === 'monitor') { const z = -0.5; for (const [x, y] of [[0.2, 0.9], [1.4, 0.9], [1.4, 1.7], [0.2, 1.7]]) pts.push(new V3(x, y, z)); }
    else { const z = cfg.wallZ; const c = camState.look.clone(); for (const [dx, dy] of [[-1.2, -0.7], [1.2, -0.7], [1.2, 0.7], [-1.2, 0.7]]) pts.push(new V3(clamp(c.x, -0.8, 0.8) + dx, clamp(c.y, 0.9, 1.6) + dy, z)); }
    const src = [], dst = [];
    for (const p of pts) {
      const a = p.clone().project(streamCam), b = p.clone().project(camera);
      if (b.z > 1 || b.z < -1 || a.z > 1) return null;
      src.push([((a.x + 1) / 2) * frame.vw, ((1 - a.y) / 2) * frame.vh]);
      dst.push([((b.x + 1) / 2) * frame.hw, ((1 - b.y) / 2) * frame.hh]);
    }
    return solveH(src, dst);
  }
  function solveH(src, dst) {
    const A = [], bb = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [X, Y] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -X * x, -X * y]); bb.push(X);
      A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]); bb.push(Y);
    }
    const n = 8;
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]]; [bb[c], bb[p]] = [bb[p], bb[c]];
      if (Math.abs(A[c][c]) < 1e-12) return null;
      for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; bb[r] -= f * bb[c]; }
    }
    const h = bb.map((v, i) => v / A[i][i]);
    return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
  }
  const cssMatrix = (h) => `matrix3d(${[h[0], h[3], 0, h[6], h[1], h[4], 0, h[7], 0, 0, 1, 0, h[2], h[5], 0, h[8]].map((v) => +v.toFixed(9)).join(',')})`;
  // paint out polygons of the drawing with a per-row blend of the pixels just outside them
  function rowFill(c, poly, W, H, src0 = bgInfo) {
    const img = src0.img, sx = src0.w / W, sy = src0.h / H;
    const pts = poly.map(([u, v]) => [u * W, v * H]);
    const y0 = Math.max(0, Math.floor(Math.min(...pts.map((q) => q[1])))), y1 = Math.min(H, Math.ceil(Math.max(...pts.map((q) => q[1]))));
    const x0 = Math.max(0, Math.floor(Math.min(...pts.map((q) => q[0]))) - 6), x1 = Math.min(W, Math.ceil(Math.max(...pts.map((q) => q[0]))) + 6);
    const bw = x1 - x0, bh = y1 - y0; if (bw < 2 || bh < 1) return;
    const src = document.createElement('canvas'); src.width = bw; src.height = bh; const sc = src.getContext('2d');
    sc.drawImage(img, x0 * sx, y0 * sy, bw * sx, bh * sy, 0, 0, bw, bh);
    const d = sc.getImageData(0, 0, bw, bh).data, out = sc.createImageData(bw, bh);
    const px = (x, y, k) => d[(Math.min(bh - 1, Math.max(0, y)) * bw + Math.min(bw - 1, Math.max(0, x))) * 4 + k];
    for (let yy = 0; yy < bh; yy++) {
      const y = y0 + yy + 0.5; const xs = [];
      for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]; if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + (y - ay) / (by - ay) * (bx - ax)); }
      if (xs.length < 2) continue;
      const l = Math.floor(Math.min(...xs)) - x0, r = Math.ceil(Math.max(...xs)) - x0;
      const L = [0, 0, 0], R = [0, 0, 0];
      for (let k = 0; k < 3; k++) { for (let dy = -1; dy <= 1; dy++) { L[k] += (px(l - 2, yy + dy, k) + px(l - 3, yy + dy, k)) / 6; R[k] += (px(r + 2, yy + dy, k) + px(r + 3, yy + dy, k)) / 6; } }
      for (let x = Math.max(0, l - 1); x <= Math.min(bw - 1, r + 1); x++) {
        const u = clamp((x - l) / Math.max(1, r - l), 0, 1), o4 = (yy * bw + x) * 4;
        const edge = x < l || x > r ? 0.5 : 1;
        for (let k = 0; k < 3; k++) out.data[o4 + k] = L[k] * (1 - u) + R[k] * u;
        out.data[o4 + 3] = 255 * edge;
      }
    }
    sc.putImageData(out, 0, 0); c.drawImage(src, x0, y0);
  }
  function drawHide() {
    hidePatch.width = Math.round(frame.vw); hidePatch.height = Math.round(frame.vh);
    const c = hidePatch.getContext('2d'); c.clearRect(0, 0, hidePatch.width, hidePatch.height);
    if (!bgInfo || !Array.isArray(cfg.hide)) return;
    for (const poly of cfg.hide) rowFill(c, poly, hidePatch.width, hidePatch.height);
    outHide.width = hidePatch.width; outHide.height = hidePatch.height;
    const c2 = outHide.getContext('2d'); c2.clearRect(0, 0, outHide.width, outHide.height);
    if (outInfo.ok) for (const poly of cfg.hide) rowFill(c2, poly, outHide.width, outHide.height, outInfo);
    drawPhonePatch();
  }
  function drawPhonePatch() {
    const r = cfg.phone.rect; if (!r || !bgInfo) return;
    for (const [cv, src] of [[phPatch, bgInfo], [phPatchOut, outInfo.ok ? outInfo : null]]) {
      cv.width = Math.round(frame.vw); cv.height = Math.round(frame.vh); const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
      if (!src) continue;
      const px = Math.round(r[0] * cv.width), py = Math.round(r[1] * cv.height), pw = Math.round(r[2] * cv.width), ph = Math.min(cv.height - py, Math.ceil(r[3] * cv.height));
      membrane(c, src, px, py, pw, ph, cv.width, cv.height, 91);
    }
  }
  // cover the drawn mug while the 3D one is lifted
  function drawPatch() {
    const m = cfg.drawnMug; if (!m || !m.rect || !bgInfo) return;
    patch.width = Math.round(frame.vw); patch.height = Math.round(frame.vh);
    const c = patch.getContext('2d'); c.clearRect(0, 0, patch.width, patch.height);
    const [x, y, w, h] = m.rect, sx = bgInfo.w, sy = bgInfo.h;
    const px = Math.round(x * patch.width), py = Math.round(y * patch.height), pw = Math.round(w * patch.width), ph = Math.ceil(h * patch.height);
    if (bgInfo.plate) { c.drawImage(bgInfo.plate, x * bgInfo.plate.naturalWidth, y * bgInfo.plate.naturalHeight, w * bgInfo.plate.naturalWidth, h * bgInfo.plate.naturalHeight, px, py, pw, ph); return; }
    // no plate: a smooth membrane fill (Laplace) from the pixels around the mug, on a coarse grid, then upscaled.
    // Blurry next to a real clean plate, but no ghost outline. Ask the art for room_<lighting>_plate.jpg.
    membrane(c, bgInfo, px, py, pw, ph, patch.width, patch.height, 77);
  }
  // fill frame-pixel rect (px, py, pw, ph) of canvas c (W x H) from the picture src's pixels around it
  function membrane(c, src0, px, py, pw, ph, W, H, seed) {
    const sx = src0.w, sy = src0.h;
    const f = 4, gw = Math.ceil(pw / f) + 2, gh = Math.ceil(ph / f) + 2;
    const src = document.createElement('canvas'); src.width = gw; src.height = gh; const sc = src.getContext('2d');
    sc.imageSmoothingQuality = 'high';
    sc.drawImage(src0.img, (px - f) * sx / W, (py - f) * sy / H, gw * f * sx / W, gh * f * sy / H, 0, 0, gw, gh);
    const img = sc.getImageData(0, 0, gw, gh), d = img.data;
    const bottomOpen = py + ph >= H - 1; // the mug runs off the frame: no pixels below it
    const fixed = (x, y) => x === 0 || x === gw - 1 || y === 0 || (y === gh - 1 && !bottomOpen);
    const A = [0, 1, 2].map((k) => { const a = new Float32Array(gw * gh); for (let i = 0; i < gw * gh; i++) a[i] = d[i * 4 + k]; return a; });
    for (const a of A) {
      for (let y = 1; y < gh; y++) for (let x = 1; x < gw - 1; x++) if (!fixed(x, y)) { const u = x / (gw - 1); a[y * gw + x] = a[y * gw] * (1 - u) + a[y * gw + gw - 1] * u; }
      for (let it = 0; it < 220; it++) for (let y = 1; y < gh; y++) for (let x = 1; x < gw - 1; x++) {
        if (fixed(x, y)) continue; const i = y * gw + x;
        a[i] = (a[i - 1] + a[i + 1] + a[i - gw] + (y < gh - 1 ? a[i + gw] : a[i - gw])) / 4;
      }
    }
    for (let i = 0; i < gw * gh; i++) { d[i * 4] = A[0][i]; d[i * 4 + 1] = A[1][i]; d[i * 4 + 2] = A[2][i]; d[i * 4 + 3] = 255; }
    sc.putImageData(img, 0, 0);
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(src, 1, 1, gw - 2, gh - 2, px, py, pw, ph);
    // fine grain so the fill is not glassy
    const gimg = c.getImageData(px, py, pw, ph), gd = gimg.data, R = makeRng(seed);
    for (let i = 0; i < gd.length; i += 4) { const n = (R() - 0.5) * 7; gd[i] += n; gd[i + 1] += n; gd[i + 2] += n; }
    c.putImageData(gimg, px, py);
  }

  // ---------- lighting ----------
  // light state = time-of-day table x lights() mode mix x coldLight()
  const lstate = { mode: 'normal', mix: { ...LMODES.normal }, cold: 0, anim: null };
  function setLighting(name) {
    if (!LIGHTS[name]) return; lighting = name;
    rain.setLighting(name); rain.setLevel(LIGHTS[name].rain); applyLights();
  }
  function applyLights() {
    const P = LIGHTS[lighting], M = lstate.mix, cold = Math.max(lstate.cold, lstate.coldHer || 0);
    L.hemi.color.setHex(P.hemi[0]); L.hemi.groundColor.setHex(P.hemi[1]); L.hemi.intensity = P.hemi[2] * M.hemi * (1 - 0.55 * cold);
    for (const k of ['lamp', 'bounce', 'mon', 'rim', 'key']) {
      L[k].color.setHex(P[k][0]);
      const v = P[k][1] * M[k] * (k === 'mon' ? 1 - 0.4 * cold : k === 'rim' ? 1 - 0.5 * cold : 1 - 0.85 * cold);
      L[k].intensity = v; L[k].userData.base = v;
    }
    L.cold.intensity = 0.95 * cold;
    rig.setGlow((P.glow ?? 1) * M.glow * (1 - 0.7 * cold));
    // (figures are black silhouettes now, the same in every lighting)
    applyRoomLook();
  }
  // the drawing follows the lights: brightness filter, and the lamp-off picture cross-faded in
  function roomFilter() {
    const M = lstate.mix, parts = [];
    const b = M.room * (1 - 0.35 * lstate.cold) * (camState.dim ?? 1);
    if (Math.abs(b - 1) > 0.005) parts.push(`brightness(${b.toFixed(3)})`);
    if (lstate.cold > 0.01 || lstate.mode === 'monitor') parts.push(`saturate(${(1 - 0.35 * Math.max(lstate.cold, lstate.mode === 'monitor' ? 1 : 0)).toFixed(2)})`);
    if (camState.blur) parts.push(`blur(${camState.blur}px)`);
    return parts.join(' ');
  }
  function applyRoomLook() {
    room.style.filter = roomFilter();
    const k = outInfo.ok ? lstate.mix.out : 0;
    outImg.style.opacity = String(k); outHide.style.opacity = String(k);
    if (!outInfo.ok && lstate.mix.out > 0) room.style.filter = (room.style.filter + ` brightness(${(1 - 0.55 * lstate.mix.out).toFixed(2)})`).trim();
  }

  // ---------- frame loop ----------
  const loop = { running: false, last: 0, acc: 0, cap: o.fps || (o.mode === 'vod' ? 24 : 60), hidden: document.hidden, inView: true, raf: 0, frozenUntil: 0, speed: o.speed || 1, visible: true, jumped: false };
  let paused = false;
  // §6.3 (all silent): split = PiP open, the page's player shows the empty chair; penR = the pen stopped, eyes up (#5);
  // bfz = the fake buffering freeze (#8); ef = eyes alone follow a cursor resting on her (#4); sfl = scroll-follow (#3)
  const split = { on: false }, penR = { on: false, g: null }, bfz = { h: null, t: 0, pending: null };
  const ef = { t: 0, on: false, asked: false, until: 0, enabled: true }, sfl = { on: false, wait: 0, frac: 1, cut: null, last: 0, reT: 0, sgn: 1, enabled: true };
  const aware = () => window.WW?.director?.aware || null;
  // a scripted move (a clip someone asked for, a queued one, the phone, a special pose, typing) always wins over the two
  // silent holds (penR, ef): they freeze perf's clock, and a beat awaiting that move would never get its answer
  const directed = () => !!(perf.special || perf.ph || perf.typingOn || perf.queue.length || (perf.layers.body && !perf.layers.body.fromIdle) || (perf.layers.head && !perf.layers.head.fromIdle));
  const syncPaused = () => { perf.paused = paused || ((penR.on || (ef.on && ef.lift)) && !directed()) || (bst.on && bst.still !== false); };
  const voice = { an: null, buf: null, v: 0 };
  function frameTick(now) {
    loop.raf = requestAnimationFrame(frameTick);
    tickBody(now, false);
  }
  // one loop frame; outside: renderOnce() (pip.js drives frames while rAF is stopped, the tab hidden behind its PiP
  // window). true if it drew; 'frame' goes out right after each drawn frame (the GL canvas keeps no buffer: draw it now)
  function tickBody(now, outside) {
    if (outside) loop.outAt = now; // pip.js is driving: rAF stops resetting loop.last, so its next call steps by real time
    if (!outside && (loop.hidden || !loop.inView || loop.manual)) { if (now - (loop.outAt || 0) > 250) loop.last = now; return false; } // (not while pip.js drives frames: its renderOnce steps by real elapsed time)
    if (scr.on) { loop.last = now; return false; } // scream: its own frames; everything else holds where it was
    if (loop.freeze) { loop.last = now; return false; } // bufferFreeze(): the picture stops dead
    const minDt = 1000 / loop.cap;
    const el = now - loop.last;
    if (el < minDt - 1.5) return false;
    loop.last = now;
    if (now < loop.frozenUntil) { glitch.skipped += el / 1000; return false; } // hiccup: the picture holds
    let dt = Math.min(el / 1000, 1 / 15);
    if (glitch.skipped > 0) { dt = Math.min(0.6, glitch.skipped + dt); glitch.skipped = 0; } // ...then jumps ahead
    if (loop.jumped) { loop.jumped = false; dt = 1 / 60; }
    step(dt * loop.speed);
    render();
    const body = perf.layers.body;
    if (lastThunder && body?.opts.weatherThunder === lastThunder.id && body.t > 0 && rig.vrm.scene.visible) {
      lastThunder.reaction = 'startle';
    }
    if (glitch.list.length || gfx.style.display !== 'none' || root.style.transform) drawGlitches(now);
    if (bo.on) boRender(dt * loop.speed);
    emit('frame', { now });
    if (split.on) splitRender(); // PiP has her (it composed from the frame just emitted); the page keeps the empty chair
    if (bfz.pending) { const d = bfz.pending; bfz.pending = null; d(); }
    return true;
  }
  // the final picture of the player into a 2D context, layer by layer in on-screen order (the room, her layer with its
  // CSS filter, the tear / hair / fx / glitch canvases, the black cut), only what is showing
  function composeAll(c, W, H) {
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    const vis = (el) => el.style.display !== 'none' && el.style.visibility !== 'hidden' && (el.style.opacity === '' || +el.style.opacity > 0.001);
    for (const el of root.children) {
      if (el === room) { composeInto(c, W, H, { her: false, fx: false }); c.setTransform(1, 0, 0, 1, 0, 0); continue; }
      if (!vis(el)) continue;
      if (el === cutEl) { c.globalAlpha = 1; c.filter = 'none'; c.fillStyle = '#000'; c.fillRect(0, 0, W, H); continue; }
      if (el.tagName !== 'CANVAS' || !el.width || !el.height) continue;
      c.globalAlpha = el.style.opacity === '' ? 1 : +el.style.opacity; c.filter = el.style.filter || 'none';
      try { c.drawImage(el, 0, 0, W, H); } catch (e) { /* a canvas mid-resize */ }
    }
    c.restore(); c.globalAlpha = 1; c.filter = 'none';
  }
  function step(dt) {
    syncPaused();
    if (voice.an) {
      // mouth from the voice: RMS of the analyser's waveform, fast attack, slower release, capped
      const an = voice.an; if (!voice.buf || voice.buf.length !== an.fftSize) voice.buf = new Float32Array(an.fftSize);
      an.getFloatTimeDomainData(voice.buf); let e = 0; for (let i = 0; i < voice.buf.length; i++) e += voice.buf[i] * voice.buf[i];
      const rms = Math.sqrt(e / voice.buf.length), target = clamp((rms - 0.012) * 4.2, 0, 0.35);
      voice.v += (target - voice.v) * (1 - Math.exp(-dt * (target > voice.v ? 28 : 11)));
      perf.voiceAA = voice.v;
    } else if (perf.voiceAA) { perf.voiceAA = Math.max(0, perf.voiceAA - dt * 2); }
    if (corr.act.jerk) jerkStep(dt); else perf.update(dt);
    corrStep(dt);
    if (wt.job) wtStep();
    if (nbk?.on) nbk.update();
    ink.update(perf.P.penHeld >= 0.999 && !rig.frozen && !paused && !penR.on && !bst.on && !(ef.on && ef.lift) && !split.on && !absent.on && !bo.on && !apr.on && !wt.job && !(performance.now() < (wt.quietUntil || 0)));
    if (absent.on || bo.on || apr.on) { rig.pen.position.copy(rig.penRest.pos); rig.pen.quaternion.copy(rig.penRest.q); rig.mug.position.copy(rig.mugRest.pos); rig.mug.quaternion.copy(rig.mugRest.q); }
    stepDolly(dt); updateFigures(dt); stepLights(dt); uncStep(dt); ambStep(dt); htStep(dt); efStep(dt);
    if (monitor3d.visible && monTex.live) {
      const cv = monTex.canvas, now = performance.now();
      if (cv.width !== monTex.w || cv.height !== monTex.h) monBind(cv);
      if (monTex.dirty || now - monTex.last >= 1000 / monTex.fps - 2) { monTex.tex.needsUpdate = true; monTex.dirty = false; monTex.last = now; }
    }
    if (lstate.stare || scare.on) { rig.blink.t = -1; rig.blink.wL = rig.blink.wR = 0; }
    // light pulses
    fxState.mon = Math.max(0, fxState.mon - dt * 1.6);
    const monK = 1 + fxState.mon * 0.9;
    L.mon.intensity = (L.mon.userData.base ?? 1) * monK;
    fxState.phone = Math.max(0, fxState.phone - dt / 6);
    rig.phoneFlare = ease.out2(Math.min(1, fxState.phone * 3));
    const phAway = rig.phoneState !== 'rest', phDrawn = !!(cfg.phone.rect && bgInfo && bg.style.display !== 'none');
    rig.phone.visible = (phAway || !phDrawn) && !(absent.on && rig.phoneState === 'held');
    phPatch.style.opacity = phAway && phDrawn && camState.shot === 'stream' ? '1' : '0';
    phPatchOut.style.opacity = phPatch.style.opacity === '1' ? outImg.style.opacity : '0';
    if (rig.phoneGlow > 0.001) {
      // in her hand: the screen lights her face from below; each flick shifts the light a little (the feed moving)
      // decay 1 while held: a screen is a soft area light, not a bulb; 1/d^2 this close burnt a spot on her shirt
      const sp = rig.phoneScreenWorld(new V3(), phN); L.phone.position.copy(sp).addScaledVector(phN, 0.1); L.phone.decay = 1; L.phone.distance = 0.8;
      const fk = perf.ph ? perf.ph.flickK : 0; fxState.phSh = (fxState.phSh ?? 0) + ((fk > 0.3 ? 1 : 0) - (fxState.phSh ?? 0)) * Math.min(1, dt * 9);
      L.phone.intensity = rig.phoneGlow * (0.05 + 0.05 * rig.phoneFlare) * (1 - 0.22 * fxState.phSh) * (lighting === 'day' ? 0.35 : 1);
    } else {
      L.phone.position.set(cfg.phone.pos[0], cfg.phone.pos[1] + 0.05, cfg.phone.pos[2]); L.phone.decay = 2; L.phone.distance = 0.9;
      L.phone.intensity = rig.phoneState === 'rest' ? 0.1 * rig.phoneFlare * (lighting === 'day' ? 0.2 : 1) : 0;
    }
    if (fxState.flashLight > 0) { fxState.flashLight = Math.max(0, fxState.flashLight - dt * 5); }
    L.rim.intensity = (L.rim.userData.base ?? 1) * (1 + fxState.flashLight * 2.5);
    rain.draw(dt);
    drawFx(dt);
    // lights out: the lamp-off drawing has no mug in it, so the 3D mug stands in
    const drawn = !!(cfg.drawnMug && cfg.drawnMug.rect && bgInfo && bg.style.display !== 'none') && !(outInfo.ok && lstate.mix.out >= 0.5);
    const mugDown = rig.mugOnDesk || absent.on || bo.on;
    deskCenterOccluder.visible = camState.shot === 'stream' && bg.style.display !== 'none';
    mugOccluder.visible = drawn && mugDown && camState.shot === 'stream';
    rig.mug.visible = !drawn || !mugDown;
    patch.style.opacity = drawn && !mugDown && camState.shot === 'stream' ? '1' : '0';
  }
  // Her MToon materials are ShaderMaterials: three.js points their light uniforms at the light arrays of whichever
  // renderer last (re)built their program. The breakout overlay renderer (bo.r2) shares them, so after it compiles
  // (breakoutPrepare, 25 s in) or renders, the video lit her with the overlay's stale arrays: dark, wrong directions,
  // until something changed the light count. Re-point them whenever the other renderer is about to draw her.
  let herMats = null, lightsOwner = null;
  function bindLights(r) {
    if (lightsOwner === r) return; lightsOwner = r;
    if (!herMats) { herMats = []; rig.vrm.scene.traverse((ob) => { for (const m of [].concat(ob.material || [])) if (m.isShaderMaterial && m.lights) herMats.push(m); }); }
    for (const m of herMats) { const pr = r.properties.get(m); if (pr) pr.lightsStateVersion = -1; }
  }
  function render() {
    bindLights(renderer);
    L.key.intensity = (L.key.userData.base ?? 0) + (perf.P.faceGaze ? 0.5 : 0);
    renderer.localClippingEnabled = camState.shot === 'stream' && bg.style.display !== 'none';
    if (corr.act.shadow) shadowPass();
    renderer.render(scene, camera);
    if (corr.act.tear || pnd.on || scr.on) tearDraw();
  }

  // ---------- foreground: steam, phone glow, monitor glow ----------
  const toHost = (u, v) => {
    const x = u * frame.vw, y = v * frame.vh, H = camState.H, Z = camState.zoom || 1;
    if (H) { const w = H[6] * x + H[7] * y + 1; return [((H[0] * x + H[1] * y + H[2]) / w) * frame.dpr, ((H[3] * x + H[4] * y + H[5]) / w) * frame.dpr]; }
    if (Z > 1.001) { const m = roomMap(); return [(x * Z - m.offX) * frame.dpr, (y * Z - m.offY) * frame.dpr]; }
    return [(x - frame.ox) * frame.dpr, (y - frame.oy) * frame.dpr];
  };
  const roomMap = () => { const Z = camState.zoom || 1, f = camState.zoomAt || [0.5, 0.42]; return { Z, offX: Z > 1.001 ? clamp(f[0] * frame.vw * (Z - 1) + frame.ox, 0, frame.vw * Z - frame.hw) : frame.ox - camState.panX * frame.vw * 0, offY: Z > 1.001 ? clamp(f[1] * frame.vh * (Z - 1) + frame.oy, 0, frame.vh * Z - frame.hh) : frame.oy }; };
  const projHost = (p) => { const v = p.clone().project(camera); return [((v.x + 1) / 2) * frame.hw * frame.dpr, ((1 - v.y) / 2) * frame.hh * frame.dpr, v.z]; };
  function drawFx(dt) {
    const c = fxc; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, fx.width, fx.height);
    const H = frame.vh * frame.dpr;
    if (camState.shot === 'stream') {
      // monitor spill along the top edge we can see (its screen faces her)
      const P = LIGHTS[lighting], G = cfg.monitor.glow, gr = (cfg.monitor.glowR || 0.09) * H * (frame.vh ? (camState.zoom || 1) : 1);
      fxState.flick = (fxState.flick ?? 0.5) + ((fxState.flickT = (fxState.flickT ?? 0) - dt) < 0 ? ((fxState.flickT = 0.4 + rng() * 2.2), (rng() - 0.5) * 0.35) : 0);
      fxState.flick = clamp(fxState.flick + (0.5 - fxState.flick) * dt * 0.8, 0.2, 0.8);
      const a = P.monGlow * lstate.mix.monFx * (0.3 + fxState.flick * 0.14 + fxState.mon * 0.5);
      c.globalCompositeOperation = 'screen';
      if (a > 0.004 && Array.isArray(G) && Array.isArray(G[0])) {
        const blob = (u, v, r, al) => { const [mx, my] = toHost(u, v), rr = r * H; const g = c.createRadialGradient(mx, my, 0, mx, my, rr); g.addColorStop(0, `rgba(118,142,255,${al})`); g.addColorStop(0.55, `rgba(110,134,240,${al * 0.35})`); g.addColorStop(1, 'rgba(110,134,240,0)'); c.fillStyle = g; c.fillRect(mx - rr, my - rr, rr * 2, rr * 2); };
        for (let i = 0; i <= 5; i++) { const u = i / 5; blob(G[0][0] + (G[1][0] - G[0][0]) * u, G[0][1] + (G[1][1] - G[0][1]) * u - 0.01, gr / H, a * 0.5); }
        for (let i = 0; i <= 4; i++) blob(0.774, 0.37 + i * 0.05, 0.045, a * 0.28); // round the left edge, towards her
        blob(0.74, 0.74, 0.11, a * 0.3); // the side desk under the screen
      }
      // phone screen (face up on the desk) lighting up
      if (fxState.phone > 0 && rig.phoneState === 'down' && rig.phone.visible) {
        const k = ease.out2(Math.min(1, fxState.phone * 3)) * (fxState.phone < 0.15 ? fxState.phone / 0.15 : 1);
        const [cx, cy] = projHost(rig.phone.position), [ex] = projHost(rig.phone.localToWorld(new V3(0.05, 0, 0)));
        const rr = Math.max(8, Math.abs(ex - cx) * 2.6); const g4 = c.createRadialGradient(cx, cy, 0, cx, cy, rr); // a ring: the phone itself stays dark
        g4.addColorStop(0, 'rgba(170,198,255,0)'); g4.addColorStop(0.36, 'rgba(170,198,255,0)'); g4.addColorStop(0.5, `rgba(170,198,255,${0.26 * k})`); g4.addColorStop(1, 'rgba(150,180,250,0)');
        c.fillStyle = g4; c.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
      }
      if (fxState.phone > 0 && rig.phoneState === 'rest') {
        const [x, y, w, h] = cfg.phone.screen, k = ease.out2(Math.min(1, fxState.phone * 3)) * (fxState.phone < 0.15 ? fxState.phone / 0.15 : 1);
        const [x0, y0] = toHost(x, y), [x1, y1] = toHost(x + w, y + h), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + (y1 - y0) * 0.25;
        c.save(); c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.clip();
        c.translate(cx, cy); c.rotate(cfg.phone.tilt || 0);
        const sw = (x1 - x0) * 0.78, sh = (y1 - y0) * 1.7;
        const g2 = c.createLinearGradient(0, -sh / 2, 0, sh / 2); g2.addColorStop(0, `rgba(196,214,255,${0.75 * k})`); g2.addColorStop(1, `rgba(150,176,235,${0.55 * k})`);
        c.fillStyle = g2; c.fillRect(-sw / 2, -sh / 2, sw, sh);
        c.fillStyle = `rgba(255,255,255,${0.35 * k})`; c.fillRect(-sw * 0.36, -sh * 0.38, sw * 0.5, sh * 0.035); c.fillRect(-sw * 0.36, -sh * 0.3, sw * 0.32, sh * 0.03);
        c.restore();
        const pr = (x1 - x0) * 1.2; const g3 = c.createRadialGradient(cx, cy, 0, cx, cy, pr); g3.addColorStop(0, `rgba(170,200,255,${0.22 * k})`); g3.addColorStop(1, 'rgba(170,200,255,0)');
        c.fillStyle = g3; c.fillRect(cx - pr, cy - pr, pr * 2, pr * 2);
      }
      c.globalCompositeOperation = 'source-over';
    }
    // steam from the cocoa
    // steam: from her mug (steam(on)) and from the second cup (steam(on, {cup: 'cup2'})); off = gone that frame
    fxState.steamPush = Math.max(0, fxState.steamPush - dt * 0.8);
    for (const [obj, list, on] of [[rig.mug, fxState.steam, fxState.steamOn], [rig.cup2, fxState.steam2, fxState.steam2On && rig.cup2?.visible]]) {
      if (!loop.visible || !obj || !on) { list.length = 0; continue; }
      const top = obj.localToWorld(new V3(0, cfg.mug.h * 0.85, 0));
      const tilt = new V3(0, 1, 0).applyQuaternion(obj.quaternion).y;
      const [sx, sy, sz] = projHost(top);
      if (sz < 1 && tilt > 0.7) {
        const scale = (frame.vh / 864) * frame.dpr * (camState.shot === 'close' ? 2.5 : 1);
        if (list.length < 7 && rng() < dt * 2.2) list.push({ t: 0, life: 2.6 + rng() * 1.6, x: (rng() - 0.5) * 10, ph: rng() * 6.28, w: 0.6 + rng() * 0.6 });
        c.lineCap = 'round';
        for (let i = list.length - 1; i >= 0; i--) {
          const s = list[i]; s.t += dt; if (s.t > s.life) { list.splice(i, 1); continue; }
          const u = s.t / s.life, a = 0.16 * Math.sin(Math.PI * u) * (lighting === 'day' ? 0.5 : 1);
          c.strokeStyle = `rgba(235,235,240,${a})`; c.lineWidth = (2 + 5 * u) * s.w * scale;
          c.beginPath();
          for (let j = 0; j <= 8; j++) {
            const v = j / 8, rise = (u * 70 + v * 26) * scale;
            const x = sx + (s.x + Math.sin(s.ph + v * 3 + s.t * 1.3) * (4 + 10 * u) + (obj === rig.mug ? fxState.steamPush * 30 * u : 0)) * scale;
            const y = sy - rise;
            if (j === 0) c.moveTo(x, y); else c.lineTo(x, y);
          }
          c.stroke();
        }
      }
    }
  }

  // ---------- visibility / resize ----------
  // coming back (tab, window focus, scrolled back to the player): a camera gaze issued while nobody could see her, or
  // just after, is already in place when the frame appears; no big head turn towards the lens
  const backAt = { t: -1e9 };
  const unseen = () => !pip.on && !pip.active && (document.hidden || (document.hasFocus && !document.hasFocus()) || !loop.inView); // watching in the mini window counts as seen
  function wantSnap(isCam, snap) { return snap === true || (isCam && snap !== false && (unseen() || performance.now() - backAt.t < 400)); }
  function gazeSnap() {
    if (!perf.gazeOv) return;
    perf.gazeOv.snap = 6;
    if (perf.special || rig.frozen || perf.bodyFrozen) return; // those own the pose; the snap applies when they let go
    for (let i = 0; i < 20; i++) perf.update(1 / 60);
    render();
  }
  function onBack() { backAt.t = performance.now(); if (perf.gazeOv?.cam) gazeSnap(); }
  const onVis = () => { const h = document.hidden; const wasPip = pip.active; if (loop.hidden && !h && !wasPip) jumpState(); loop.hidden = h; pipUpdate(); if (!h) onBack(); };
  document.addEventListener('visibilitychange', onVis);
  const onFocus = () => onBack();
  window.addEventListener('focus', onFocus);
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => { for (const e of es) { const v = e.isIntersecting; if (!loop.inView && v) { jumpState(); loop.inView = v; onBack(); } loop.inView = v; } }) : null;
  io?.observe(host);
  const ro = 'ResizeObserver' in window ? new ResizeObserver(() => layout()) : null;
  ro?.observe(host);
  const offBus = window.WW?.bus?.on?.('ui:resize', () => layout());
  function jumpState() {
    // coming back: no catch-up animation; she is simply somewhere else in her evening
    loop.jumped = true;
    if (perf.special || rig.frozen || paused) return;
    perf.jump();
    rig.resetPhysics();
  }

  // ---------- peek: put her eyes inside a visible rectangle ----------
  function hostRect() { return host.getBoundingClientRect(); }
  function eyeClient() {
    const hr = hostRect(); const out = {};
    for (const k of ['left', 'right']) { const p = rig.eyeWorld(k).project(camera); out[k] = { x: hr.left + ((p.x + 1) / 2) * hr.width, y: hr.top + ((1 - p.y) / 2) * hr.height }; }
    out.mid = { x: (out.left.x + out.right.x) / 2, y: (out.left.y + out.right.y) / 2 };
    out.visible = rig.vrm.scene.visible;
    return out;
  }
  function clientRay(x, y) {
    const hr = hostRect();
    const ndc = new V3(((x - hr.left) / hr.width) * 2 - 1, -(((y - hr.top) / hr.height) * 2 - 1), 0.5);
    ndc.unproject(camera);
    return { o: camera.position.clone(), d: ndc.sub(camera.position).normalize() };
  }
  function solvePeek(rect, popt) {
    const hr = hostRect();
    // visible part of the player, in client px
    const R = { l: Math.max(rect.left, hr.left), t: Math.max(rect.top, hr.top), r: Math.min(rect.right ?? rect.left + rect.width, hr.right), b: Math.min(rect.bottom ?? rect.top + rect.height, hr.bottom) };
    if (R.r - R.l < 4 || R.b - R.t < 4) return null;
    const e = eyeClient();
    const iod = Math.max(6, Math.hypot(e.left.x - e.right.x, e.left.y - e.right.y));
    const margin = Math.max(5, iod * 0.42);
    const w = R.r - R.l, h = R.b - R.t;
    let which = 'mid', tx, ty, kind;
    if (w < iod * 2.4) {
      // narrow gap: one eye in it, the one on the gap's side
      kind = 'gap';
      which = Math.abs(e.left.x - (R.l + R.r) / 2) < Math.abs(e.right.x - (R.l + R.r) / 2) ? 'left' : 'right';
      tx = (R.l + R.r) / 2; ty = clamp(e[which].y, R.t + margin, R.b - margin);
    } else if (h < margin * 6) {
      kind = 'strip';
      tx = clamp(e.mid.x, R.l + iod * 1.2, R.r - iod * 1.2); ty = R.t + h * 0.55;
    } else {
      kind = 'nearest';
      tx = clamp(e.mid.x, R.l + iod * 1.1, R.r - iod * 1.1); ty = clamp(e.mid.y, R.t + margin + 2, R.b - margin);
    }
    if (popt.point) { tx = popt.point.x; ty = popt.point.y; }
    if (popt.force) { ({ tx, ty, which, kind } = popt.force); }
    // world target for that eye: same depth as now, unless that would put her face under the desk
    const ray = clientRay(tx, ty);
    const cur = which === 'mid' ? rig.eyeWorld('left').add(rig.eyeWorld('right')).multiplyScalar(0.5) : rig.eyeWorld(which);
    let tz = cur.z; let t = (tz - ray.o.z) / ray.d.z * (popt.farK || 1); let P = ray.o.clone().add(ray.d.clone().multiplyScalar(t));
    const minY = cfg.desk.top + 0.11;
    if (P.y < minY) { t = (minY - ray.o.y) / ray.d.y; P = ray.o.clone().add(ray.d.clone().multiplyScalar(t)); if (P.z > cfg.desk.front - 0.12) { P = ray.o.clone().add(ray.d.clone().multiplyScalar((cfg.desk.front - 0.12 - ray.o.z) / ray.d.z)); } }
    // subtle (default for strip / nearest, e.g. the banner): she only leans or tilts ten-odd px towards the
    // open part of the player and stays where she is. full:true = the whole duck-and-peek; 'gap' is always full.
    const subtle = !popt.force && (!!popt.subtle || (!popt.full && kind !== 'gap'));
    if (subtle) {
      const toC = (p) => { const v = p.clone().project(camera); return [hr.left + ((v.x + 1) / 2) * hr.width, hr.top + ((1 - v.y) / 2) * hr.height]; };
      const a = toC(cur), b = toC(P), dpx = Math.hypot(b[0] - a[0], b[1] - a[1]), maxPx = popt.maxPx ?? 15 * Math.max(0.6, hr.height / 568);
      if (dpx > maxPx) P = cur.clone().lerp(P, maxPx / dpx);
      kind = 'subtle';
    }
    const dx = P.x - cur.x, dz = P.z - cur.z;
    // style: lean over the desk for low targets, tilt the head past comfortable for side targets
    const to = makePose(); copyPose(to, perf.P);
    if (subtle) {
      // a curious tilt towards the open side, eyes on the lens; hands stay where they are
      const sx = Math.sign(dx || (rng() < 0.5 ? -1 : 1));
      to.lean.set(clamp(perf.P.lean.x + dz * 1.2, 0.04, 0.4), 0, clamp(-dx * 0.8, -0.1, 0.1));
      to.head.set(0.02, 0, -sx * 0.16); to.gaze.copy(camera.position); to.headFollow = 0.6; to.hip.set(0, 0, 0);
      for (let i = 0; i < 3; i++) { const eyes = rig.probeEyes(to); to.hip.add(P.clone().sub(eyes.left.clone().add(eyes.right).multiplyScalar(0.5))); }
      to.hip.y = clamp(to.hip.y, -0.08, 0.05);
      return { to, panX: camState.panX, kind, which: 'mid', target: { x: tx, y: ty }, handsMode: 'keep' };
    }
    to.lean.set(clamp(0.12 + dz * 1.5, 0.05, 1.05), 0, popt.leanZ ?? clamp(-dx * 0.55, -0.32, 0.32));
    let roll = kind === 'gap' ? clamp(-Math.sign(dx || 1) * (0.55 + Math.abs(dx) * 0.4), -0.85, 0.85) : kind === 'nearest' ? (rng() < 0.5 ? -1 : 1) * 0.1 : clamp(-dx * 0.8, -0.5, 0.5);
    if (popt.force?.roll != null) roll = popt.force.roll;
    to.head.set(popt.force?.pitch ?? (kind === 'nearest' ? 0.14 : dz > 0.1 ? -0.25 : 0.05), 0, roll);
    to.gaze.copy(camera.position); to.headFollow = kind === 'nearest' ? 0.55 : 0.8;
    to.hip.set(0, 0, 0);
    // hands: flat on the desk when she comes over it, otherwise down out of sight
    const lowSh = new V3(0, 1.27, 0);
    if (dz > 0.12) {
      to.R.pos.set(P.x - 0.2, cfg.desk.top + 0.03, Math.min(P.z - 0.02, cfg.desk.front - 0.12)); to.L.pos.set(P.x + 0.2, cfg.desk.top + 0.03, Math.min(P.z - 0.02, cfg.desk.front - 0.12));
    } else {
      to.R.pos.set(-0.17, lowSh.y - 0.44, 0.06); to.L.pos.set(0.17, lowSh.y - 0.44, 0.06);
    }
    // residual: rigid slide of the hips (exact), iterated because the gaze depends on the head position
    for (let i = 0; i < 3; i++) {
      const eyes = rig.probeEyes(to);
      const now = which === 'mid' ? eyes.left.clone().add(eyes.right).multiplyScalar(0.5) : eyes[which];
      to.hip.add(P.clone().sub(now));
    }
    // too far sideways for a believable slide: pan the camera horizontally for the rest (keeps the desk line)
    let panX = 0, over = 0; const lim = popt.hipLim ?? 0.42;
    if (Math.abs(to.hip.x) > lim && popt.noPan) { over = Math.abs(to.hip.x) - lim; to.hip.x = Math.sign(to.hip.x) * lim; }
    else if (Math.abs(to.hip.x) > lim) {
      const extra = to.hip.x - Math.sign(to.hip.x) * lim; to.hip.x -= extra;
      const depth = P.clone().sub(camera.position).dot(camera.getWorldDirection(new V3()));
      panX = extra / (2 * depth * Math.tan(THREE.MathUtils.degToRad(camState.fov) / 2) * (16 / 9)); // view moves the other way, so she lands further out
    }
    const hy = to.hip.y; to.hip.y = clamp(to.hip.y, -0.35, popt.hipUp ?? 0.25); over += Math.abs(hy - to.hip.y);
    return { to, panX, over, kind, which, target: { x: tx, y: ty }, handsMode: dz > 0.12 ? 'desk' : 'hang' };
  }

  // ---------- peekAround: out past the edge of whatever covers the video ----------
  function pkaRect(rect, units) {
    if (!rect) return null;
    if (typeof rect === 'string' || (typeof Element !== 'undefined' && rect instanceof Element)) { const el = typeof rect === 'string' ? document.querySelector(rect) : rect; if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }
    const pr = (document.getElementById('player') || host).getBoundingClientRect();
    let l, t, r, b;
    if (rect.w != null || rect.width != null) { l = rect.x ?? rect.left ?? 0; t = rect.y ?? rect.top ?? 0; r = l + (rect.w ?? rect.width); b = t + (rect.h ?? rect.height); }
    else { l = rect.left ?? rect.l ?? 0; t = rect.top ?? rect.t ?? 0; r = rect.right ?? rect.r ?? 1; b = rect.bottom ?? rect.b ?? 1; }
    const u = units || rect.units, px = u === 'px' || rect.px || (u !== 'frac' && Math.max(Math.abs(l), Math.abs(t), Math.abs(r), Math.abs(b)) > 2); // client px given
    const C = px ? { l, t, r, b } : { l: pr.left + l * pr.width, t: pr.top + t * pr.height, r: pr.left + r * pr.width, b: pr.top + b * pr.height };
    // only the part over the player counts (a panel running off its bottom on a phone is still just the covered part)
    const k = { l: Math.max(C.l, pr.left), t: Math.max(C.t, pr.top), r: Math.min(C.r, pr.right), b: Math.min(C.b, pr.bottom) };
    return k.r - k.l > 1 && k.b - k.t > 1 ? k : null;
  }
  const pkaSame = (a, b) => a && b && Math.abs(a.l - b.l) + Math.abs(a.t - b.t) + Math.abs(a.r - b.r) + Math.abs(a.b - b.b) < Math.max(12, hostRect().width * 0.03);
  // the peek face: blank, the mouth a little open and slack, eyes wide with small pupils (no blink while she is out),
  // out of the lamp's light, hair fallen across her face on the side she leans out of; all put back as it was
  const PEEK_FACE = { Fcl_EYE_Spread: 0.42, Fcl_EYE_Surprised: 0.36, Fcl_EYE_HighlightHide: 1, Fcl_MTH_A: 0.1, Fcl_MTH_Sorrow: 0.14 };
  const PEEK_WARP = [0.84, 0, 0.42, 'cut'];
  // the tilt (replay peek): wider, flatter, no hint of the smile the model's rest mouth has; smaller pupils
  const TILT_FACE = { Fcl_EYE_Spread: 0.34, Fcl_EYE_Surprised: 0.3, Fcl_EYE_HighlightHide: 1, Fcl_MTH_A: 0.04, Fcl_MTH_Sorrow: 0.32, Fcl_MTH_Down: 0.12, Fcl_BRW_Angry: 0.12 }; // = the stare + the scare's wide lids
  const TILT_WARP = [0.74, 0, 0.32, 'cut'];
  function peekFace(on, sx = 0, fo = {}) {
    if (on) {
      if (pka.keep) peekFace(false);
      pka.keep = { stare0: !!lstate.stare, kind0: lstate.stareKind, warp: rig._irisArgs ? [...rig._irisArgs] : null, dim: [dimState.k ?? 1, dimState.per || null], hf: rig.hairFront || 0, hfd: rig.hairFrontDir || null, bang: bang.to, fall: rig.hairFall || 0 };
      stareFace(true, 'stare'); for (const k in STARE) rig.setMorph(k, 0);
      const F = fo.face ? { ...PEEK_FACE, ...fo.face } : PEEK_FACE; pka.keep.face = F;
      for (const k in F) rig.setMorph(k, F[k] * (safe() && /EYE_(Spread|Surprised)/.test(k) ? 0.5 : 1));
      if (!safe() && !pka.keep.warp) rig.setIrisWarp(...(fo.warp || PEEK_WARP));
      if (!fo.lit) herDim((dimState.k ?? 1) * (fo.dim ?? 0.8), fo.dim ? (n) => (/HAIR|Hair/.test(n) ? 0.85 : 1) : dimState.per || null);
      if (fo.cold) { pka.keep.cold = lstate.coldHer || 0; lstate.coldHer = 1; applyLights(); }
      rig.hairFront = fo.exact ? fo.front ?? 0 : Math.max(rig.hairFront || 0, fo.front ?? 0.12); rig.hairFrontDir = new V3(0.9 * sx, 0, 0.5); // a few locks across, the eye stays clear
      if (fo.fall) rig.hairFall = Math.max(rig.hairFall || 0, fo.fall); // a head tipped right over: the hair hangs straight down from it
      bangsTo(fo.exact ? fo.bangs ?? 0 : Math.max(bang.to || 0, fo.bangs ?? 0.16));
      return;
    }
    const K = pka.keep; if (!K) return; pka.keep = null;
    for (const k in K.face || PEEK_FACE) rig.setMorph(k, 0); stareFace(false);
    if (!K.warp) rig.setIrisWarp(null); else if (rig._irisArgs?.join() !== K.warp.join()) { rig.setIrisWarp(null); rig.setIrisWarp(...K.warp); }
    herDim(K.dim[0], K.dim[1]); rig.hairFront = K.hf; rig.hairFrontDir = K.hfd; rig.hairFall = K.fall; bangsTo(K.bang, true);
    if (K.cold != null) { lstate.coldHer = K.cold; applyLights(); }
  }
  function pkaBusy() { return camState.shot !== 'stream' || !!perf.special || rig.frozen || absent.on || bo.on || apr.on || pnd.on || scare.on || lstate.stare || Object.keys(corr.act).length > 0 || perf.bodyFrozen; }
  function pkaSolve(C, want, o = {}) {
    const hr = hostRect(), e = eyeClient(), iod = Math.max(6, Math.hypot(e.left.x - e.right.x, e.left.y - e.right.y));
    const room = { left: C.l - hr.left, right: hr.right - C.r, top: C.t - hr.top, bottom: hr.bottom - C.b };
    const fullW = Math.min(C.r, hr.right) - Math.max(C.l, hr.left) > hr.width * 0.85;
    let side = want && room[want] > iod * 1.3 ? want : null;
    if (!side) {
      const dist = { left: e.mid.x - C.l, right: C.r - e.mid.x, top: e.mid.y - C.t, bottom: C.b - e.mid.y };
      const cand = (fullW ? ['bottom', 'top'] : ['left', 'right', 'bottom', 'top']).filter((s) => room[s] > iod * 1.6);
      cand.sort((a, b) => dist[a] - dist[b]); side = cand[0];
    }
    if (!side) return null;
    const imgL = e.left.x < e.right.x ? 'left' : 'right', imgR = imgL === 'left' ? 'right' : 'left';
    const out = iod * (o.out ?? 0.7); // how far the near eye comes past the edge: the other one stays behind it
    const vy = clamp(e.mid.y, Math.max(C.t, hr.top) + iod * 0.9, Math.min(C.b, hr.bottom) - iod * 0.9);
    const vx = clamp(e.mid.x, Math.max(C.l, hr.left) + iod * 0.9, Math.min(C.r, hr.right) - iod * 0.9);
    const sgn = o.rollSign || (rng() < 0.5 ? -1 : 1), tilt = (o.tilt ?? 0.36); // ~20 deg
    if (side === 'left') return { side, force: { tx: C.l - out, ty: vy, which: imgL, kind: 'gap', roll: tilt, pitch: 0.06 } };
    if (side === 'right') return { side, force: { tx: C.r + out, ty: vy, which: imgR, kind: 'gap', roll: -tilt, pitch: 0.06 } };
    if (side === 'bottom') return { side, force: { tx: vx, ty: C.b + iod * 0.45, which: 'mid', kind: 'gap', roll: sgn * tilt * 0.8, pitch: -0.1 } };
    return { side, force: { tx: vx, ty: C.t - iod * 0.5, which: 'mid', kind: 'gap', roll: sgn * tilt * 0.8, pitch: 0.12 } };
  }
  // style 'tilt' (the replay over the player, ending §6.1; the newsreader under the doily): her whole head tipped over
  // ~40 degrees, all of her face in the strip the panel leaves (left/right/top/bottom of the player), the shoulder leant
  // into the edge, eyes on the lens, blank, no blink, hair hanging straight down. animate ms (default 1300): she leans in,
  // slow at first, the last part in two stop-motion jumps, then holds dead still; animate 0: there on this frame. Held
  // until peekAround(null) / the panel goes (hold: ms to end it by itself), then a hard cut back to writing.
  // A strip narrower than her face: her face is centred on it all the same and the panel's edge cuts it. Never fails
  // for want of room; only when she is busy (another special, the hand shot, ...).
  // ---- teye: a photographic eye laid over her drawn one while the tilt peek holds (desktop: the one that shows past
  // the panel; the top band: both). Lids wide, white all round, a small near-black iris, no catch-light, a sunken grey
  // socket, ~115% of her eye. img/eye/eye_stare.png (art) if it is there; until then built from eye_open.jpg. ----
  const teye = { cv: null, c: null, on: false, eyes: [], plate: null, loading: null, drawn: false };
  function teyeFallback(b) {
    // eye_open.jpg (1200x500): the iris painted out to sclera, a small dark iris in its place, no reflection; veins; the
    // socket darkened and greyed; feathered to nothing outside the eye
    const W = b.naturalWidth || b.width, H = b.naturalHeight || b.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), sx = W / 1200, sy = H / 500, ic = [588 * sx, 228 * sy];
    c.filter = 'saturate(0.45) brightness(0.86) contrast(1.08)'; c.drawImage(b, 0, 0, W, H); c.filter = 'none';
    // the old iris out: sclera, shaded towards the lids
    const g0 = c.createRadialGradient(ic[0], ic[1], 0, ic[0], ic[1], 125 * sx); g0.addColorStop(0, '#bfc3c9'); g0.addColorStop(0.75, '#a9adb4'); g0.addColorStop(1, 'rgba(160,163,170,0)');
    c.save(); c.beginPath(); c.ellipse(ic[0], ic[1] + 4 * sy, 124 * sx, 98 * sy, 0, 0, Math.PI * 2); c.clip(); c.fillStyle = g0; c.fillRect(0, 0, W, H);
    // under the upper lid a shadow line
    const gl0 = c.createLinearGradient(0, ic[1] - 100 * sy, 0, ic[1] - 40 * sy); gl0.addColorStop(0, 'rgba(40,36,38,0.75)'); gl0.addColorStop(1, 'rgba(40,36,38,0)'); c.fillStyle = gl0; c.fillRect(0, 0, W, H);
    // veins: thin grey-red, from the corners in
    const R = makeRng(41); c.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const left = i % 2 === 0, x0 = ic[0] + (left ? -1 : 1) * R.range(95, 130) * sx, y0 = ic[1] + R.range(-60, 70) * sy;
      c.strokeStyle = `rgba(${Math.round(R.range(120, 160))},${Math.round(R.range(40, 60))},${Math.round(R.range(45, 60))},${R.range(0.25, 0.6).toFixed(2)})`; c.lineWidth = R.range(0.6, 1.8) * sx;
      c.beginPath(); c.moveTo(x0, y0); let x = x0, y = y0; for (let k = 0; k < 5; k++) { x += (left ? 1 : -1) * R.range(8, 18) * sx; y += R.range(-7, 7) * sy; c.lineTo(x, y); } c.stroke();
    }
    // the small, near-black iris: the pupil most of it, a thin dull brown ring, no glint
    const ri = 58 * sx, gi = c.createRadialGradient(ic[0], ic[1], 0, ic[0], ic[1], ri);
    gi.addColorStop(0, '#040304'); gi.addColorStop(0.62, '#070506'); gi.addColorStop(0.82, '#1c1411'); gi.addColorStop(0.95, '#0d0a09'); gi.addColorStop(1, 'rgba(13,10,9,0)');
    c.fillStyle = gi; c.beginPath(); c.arc(ic[0], ic[1], ri, 0, Math.PI * 2); c.fill();
    // a dull wet sheen, low and wide (no point catch-light)
    const gs = c.createRadialGradient(ic[0] - 30 * sx, ic[1] + 30 * sy, 0, ic[0] - 30 * sx, ic[1] + 30 * sy, 90 * sx); gs.addColorStop(0, 'rgba(220,226,235,0.08)'); gs.addColorStop(1, 'rgba(220,226,235,0)');
    c.fillStyle = gs; c.fillRect(0, 0, W, H); c.restore();
    // the lower lid rim a little red and wet
    c.strokeStyle = 'rgba(120,40,42,0.45)'; c.lineWidth = 3 * sx; c.beginPath(); c.ellipse(ic[0] - 20 * sx, ic[1] + 8 * sy, 250 * sx, 112 * sy, 0, 0.18 * Math.PI, 0.82 * Math.PI); c.stroke();
    // the socket: bruised grey, deeper under the eye
    const gk = c.createRadialGradient(ic[0], ic[1] + 30 * sy, 140 * sx, ic[0], ic[1] + 30 * sy, 420 * sx); gk.addColorStop(0, 'rgba(40,38,48,0)'); gk.addColorStop(0.5, 'rgba(36,34,44,0.45)'); gk.addColorStop(1, 'rgba(20,18,24,0.7)');
    c.globalCompositeOperation = 'multiply'; c.fillStyle = gk; c.fillRect(0, 0, W, H);
    const gu = c.createRadialGradient(ic[0], ic[1] + 150 * sy, 10 * sx, ic[0], ic[1] + 150 * sy, 300 * sx); gu.addColorStop(0, 'rgba(70,64,80,1)'); gu.addColorStop(1, 'rgba(255,255,255,1)');
    c.fillStyle = gu; c.fillRect(0, ic[1] + 95 * sy, W, H); c.globalCompositeOperation = 'source-over';
    return { im: cv, ic, boxW: 606 * sx };
  }
  function teyeMask(src, ic, open, ax = 0.78, ay = 0.56) {
    // feathered ellipse round the eye (a little past the socket): it sinks into her face, not onto it
    const W = src.width, H = src.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    c.drawImage(src, 0, 0); c.globalCompositeOperation = 'destination-in';
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.55, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.setTransform(open * ax, 0, 0, open * ay, ic[0], ic[1] + open * 0.06); c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
    // the socket's grey runs on into her shadowed skin: the plate's outer ring darkened towards its edge
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop';
    const d = c.createRadialGradient(ic[0], ic[1], open * 0.36, ic[0], ic[1], open * 0.72); d.addColorStop(0, 'rgba(46,46,62,0)'); d.addColorStop(0.45, 'rgba(46,46,62,0.35)'); d.addColorStop(1, 'rgba(52,52,70,0.75)');
    c.fillStyle = d; c.fillRect(0, 0, W, H);
    return cv;
  }
  // the photo eye built into an almond opening of her own eye's shape: the photo's sclera (the old big iris painted out
  // with stamps of its own bloodshot white), a small near-black iris (~21% of the opening, a hair towards the nose: on
  // the lens), her own thick anime upper lid line and lashes over it, a thin reddened lower lid, the socket around it
  // in shadow. Her drawn eye is closed underneath while it shows. Inner corner on the right (noseLeft false).
  function teyeCompose(im, m, tear) {
    const E = 620, W = 1000, H = 640, ic = [500, 300], ic0 = m.iris_centre_px || [im.naturalWidth / 2, im.naturalHeight * 0.44], ir0 = m.iris_r_px || 160;
    const R = makeRng(tear ? 77 : 31), ri = E * 0.105, iris = [ic[0] + E * 0.022, ic[1] + E * 0.004];
    const O = [ic[0] - E / 2, ic[1] - E * 0.015], I = [ic[0] + E / 2, ic[1] + E * 0.025];
    const upY = iris[1] - ri - E * 0.004, loY = iris[1] + ri + E * 0.15, cy = (apex) => (apex - 0.125 * (O[1] + I[1])) / 0.75;
    const up = [[ic[0] - E * 0.3, cy(upY)], [ic[0] + E * 0.26, cy(upY)]], lo = [[ic[0] - E * 0.28, cy(loY)], [ic[0] + E * 0.3, cy(loY)]];
    const almond = (c) => { c.beginPath(); c.moveTo(O[0], O[1]); c.bezierCurveTo(up[0][0], up[0][1], up[1][0], up[1][1], I[0], I[1]); c.bezierCurveTo(lo[1][0], lo[1][1], lo[0][0], lo[0][1], O[0], O[1]); c.closePath(); };
    const mk = () => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; return cv; };
    // sclera layer: a dry, dull white, pinker and darker towards the corners; the photo's own white over it as a faint
    // texture (its big iris masked out); bloodshot from the corners in
    const sc = mk(), s2 = sc.getContext('2d');
    const bw = s2.createRadialGradient(iris[0], iris[1], ri, iris[0], iris[1], E * 0.5); bw.addColorStop(0, 'rgb(188,182,180)'); bw.addColorStop(0.55, 'rgb(168,156,155)'); bw.addColorStop(1, 'rgb(128,108,108)');
    s2.fillStyle = bw; s2.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { const x = ic[0] + R.range(-0.5, 0.5) * E, y = ic[1] + R.range(-0.2, 0.25) * E, r = R.range(3, 14); s2.fillStyle = R.chance(0.5) ? `rgba(150,96,96,${R.range(0.04, 0.1).toFixed(3)})` : `rgba(210,204,200,${R.range(0.03, 0.08).toFixed(3)})`; s2.beginPath(); s2.arc(x, y, r, 0, Math.PI * 2); s2.fill(); }
    { const tx = mk(), t2 = tx.getContext('2d'); t2.filter = 'grayscale(0.4) brightness(0.9)'; t2.drawImage(im, ic[0] - ic0[0], ic[1] - ic0[1]); t2.filter = 'none';
      t2.globalCompositeOperation = 'destination-out'; const hole = t2.createRadialGradient(ic[0], ic[1], ir0 + 10, ic[0], ic[1], ir0 + 60); hole.addColorStop(0, 'rgba(0,0,0,1)'); hole.addColorStop(1, 'rgba(0,0,0,0)'); t2.fillStyle = hole; t2.fillRect(0, 0, W, H);
      s2.globalAlpha = 0.22; s2.globalCompositeOperation = 'luminosity'; s2.drawImage(tx, 0, 0); s2.globalCompositeOperation = 'source-over'; s2.globalAlpha = 1; }
    s2.lineCap = 'round';
    const vein = (x0, y0, dir, n, w, al) => { let x = x0, y = y0, ww = w; s2.strokeStyle = `rgba(${Math.round(R.range(120, 158))},${Math.round(R.range(26, 44))},${Math.round(R.range(30, 44))},${al.toFixed(2)})`;
      for (let k = 0; k < n; k++) { const nx = x + dir * R.range(8, 20), ny = y + R.range(-8, 8); s2.lineWidth = ww; s2.beginPath(); s2.moveTo(x, y); s2.lineTo(nx, ny); s2.stroke(); if (R.chance(0.3) && ww > 0.9) vein(nx, ny, dir, Math.max(2, n - k - 2), ww * 0.6, al * 0.8); x = nx; y = ny; ww = Math.max(0.6, ww * 0.88); } };
    for (let i = 0; i < 16; i++) { const fromO = i % 2 === 0; vein(fromO ? O[0] + E * R.range(0.03, 0.1) : I[0] - E * R.range(0.05, 0.1), ic[1] + E * R.range(-0.05, 0.1), fromO ? 1 : -1, 8 + (R() * 7 | 0), R.range(1.2, 2.6), R.range(0.35, 0.7)); }
    for (let i = 0; i < 6; i++) { const x0 = iris[0] + E * R.range(-0.22, 0.22); vein(x0, loY - E * 0.01, R.chance(0.5) ? 1 : -1, 4, R.range(0.9, 1.6), R.range(0.3, 0.5)); }
    // shading inside the opening: the corners and under the upper lid in shadow (a ball, not a disc)
    const v = s2.createRadialGradient(iris[0], ic[1] + E * 0.02, E * 0.12, iris[0], ic[1] + E * 0.02, E * 0.52); v.addColorStop(0, 'rgba(18,10,12,0)'); v.addColorStop(1, 'rgba(18,10,12,0.42)'); s2.fillStyle = v; s2.fillRect(0, 0, W, H);
    const ul = s2.createLinearGradient(0, upY - E * 0.02, 0, upY + E * 0.1); ul.addColorStop(0, 'rgba(14,9,11,0.5)'); ul.addColorStop(1, 'rgba(14,9,11,0)'); s2.fillStyle = ul; s2.fillRect(0, 0, W, H);
    // the iris: small, near-black, a soft dark limbal edge into the white, no rim, no glint
    const ig = s2.createRadialGradient(iris[0], iris[1], 0, iris[0], iris[1], ri * 1.12);
    ig.addColorStop(0, 'rgb(4,3,4)'); ig.addColorStop(0.55, 'rgb(7,5,6)'); ig.addColorStop(0.82, 'rgba(20,13,14,1)'); ig.addColorStop(0.92, 'rgba(34,22,23,0.85)'); ig.addColorStop(1, 'rgba(50,34,34,0)');
    s2.fillStyle = ig; s2.beginPath(); s2.arc(iris[0], iris[1], ri * 1.12, 0, Math.PI * 2); s2.fill();
    for (let i = 0; i < 40; i++) { const a = R.range(0, Math.PI * 2), r0 = ri * R.range(0.45, 0.6), r1 = ri * R.range(0.78, 0.95); s2.strokeStyle = `rgba(40,26,24,${R.range(0.12, 0.3).toFixed(2)})`; s2.lineWidth = R.range(0.6, 1.4); s2.beginPath(); s2.moveTo(iris[0] + Math.cos(a) * r0, iris[1] + Math.sin(a) * r0); s2.lineTo(iris[0] + Math.cos(a + R.range(-0.08, 0.08)) * r1, iris[1] + Math.sin(a) * r1); s2.stroke(); }
    // the wet inner corner
    const tc = s2.createRadialGradient(I[0] - E * 0.035, I[1], 0, I[0] - E * 0.035, I[1], E * 0.05); tc.addColorStop(0, 'rgba(140,72,72,0.75)'); tc.addColorStop(1, 'rgba(140,72,72,0)'); s2.fillStyle = tc; s2.fillRect(0, 0, W, H);

    const out = mk(), c = out.getContext('2d');
    // the socket: sunken, bruised grey-blue, running out into her shadowed face
    c.save(); c.translate(ic[0], ic[1] + E * 0.03); c.scale(1, 0.62);
    const so = c.createRadialGradient(0, 0, E * 0.2, 0, 0, E * 0.68); so.addColorStop(0, 'rgba(30,27,40,0.82)'); so.addColorStop(0.5, 'rgba(36,33,48,0.55)'); so.addColorStop(1, 'rgba(40,38,54,0)');
    c.fillStyle = so; c.fillRect(-E, -E, E * 2, E * 2); c.restore();
    c.save(); almond(c); c.clip(); c.drawImage(sc, 0, 0); c.restore();
    // the lower lid: a wet reddened rim, a thin dark line under it
    const lower = () => { c.beginPath(); c.moveTo(O[0], O[1]); c.bezierCurveTo(lo[0][0], lo[0][1], lo[1][0], lo[1][1], I[0], I[1]); };
    c.lineCap = 'round'; c.lineJoin = 'round';
    lower(); c.strokeStyle = tear ? 'rgba(128,46,46,0.55)' : 'rgba(150,50,50,0.72)'; c.lineWidth = E * (tear ? 0.016 : 0.022); c.stroke();
    c.save(); c.translate(0, E * 0.014); lower(); c.strokeStyle = 'rgba(38,22,24,0.85)'; c.lineWidth = E * 0.011; c.stroke(); c.restore();
    // her upper lid line: thick and dark, heavier to the outer corner, a few lashes flicking out there
    const upper = () => { c.beginPath(); c.moveTo(O[0], O[1]); c.bezierCurveTo(up[0][0], up[0][1], up[1][0], up[1][1], I[0], I[1]); };
    upper(); c.strokeStyle = 'rgb(20,12,14)'; c.lineWidth = E * 0.036; c.stroke();
    c.save(); c.beginPath(); c.rect(0, 0, ic[0] + E * 0.05, H); c.clip(); upper(); c.lineWidth = E * 0.06; c.stroke(); c.restore();
    const bz = (t) => { const u = 1 - t; return [u * u * u * O[0] + 3 * u * u * t * up[0][0] + 3 * u * t * t * up[1][0] + t * t * t * I[0], u * u * u * O[1] + 3 * u * u * t * up[0][1] + 3 * u * t * t * up[1][1] + t * t * t * I[1]]; };
    for (let i = 0; i < 3; i++) {
      const t = 0.03 + i * 0.07, [x, y] = bz(t), len = E * (0.075 - i * 0.012);
      c.fillStyle = 'rgb(20,12,14)'; c.beginPath(); c.moveTo(x - E * 0.006, y + E * 0.004); c.quadraticCurveTo(x - len * 0.45, y - len * 0.2, x - len, y - len * 0.42 + i * E * 0.012); c.quadraticCurveTo(x - len * 0.4, y - len * 0.02, x + E * 0.012, y - E * 0.006); c.closePath(); c.fill();
    }
    if (tear) {
      // one thin dark-red line from the lower lid, a little off centre, a bead where it stops
      const t0 = [iris[0] + E * 0.03, loY + E * 0.012]; let x = t0[0], y = t0[1];
      c.strokeStyle = 'rgba(92,12,14,0.92)'; c.lineCap = 'round';
      for (let k = 0; k < 12; k++) { const nx = x + R.range(-2.5, 2.5), ny = y + E * 0.032; c.lineWidth = E * (0.011 - k * 0.0005); c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); x = nx; y = ny; }
      c.fillStyle = 'rgba(80,10,12,0.9)'; c.beginPath(); c.ellipse(x, y + 2, E * 0.008, E * 0.011, 0, 0, Math.PI * 2); c.fill();
    }
    return { im: out, ic, boxW: E, noseLeft: false, composed: true };
  }
  // the small-iris photo eyes (art: eye_stare_small[_tear], ~21% iris, white all round): the photo's own eye opening
  // as an almond just inside its lids; the iris nudged a hair towards the nose (both eyes on the lens, not parallel);
  // her own thick anime upper lid line and lashes along the top, a thin dark lower lid; the photo's skin only faintly,
  // under a bruised grey-blue socket that runs out into her face
  function teyeComposeSmall(im, m, tear) {
    const W = im.naturalWidth, H = im.naturalHeight, ic = m.iris_centre_px, ri = m.iris_r_px || 62;
    const Np = m.corner_l_px, Op = m.corner_r_px, E = Math.abs(Op[0] - Np[0]), dir = Math.sign(Op[0] - Np[0]) || 1; // inner corner (nose) -> outer
    const R = makeRng(tear ? 59 : 23), mk = () => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; return cv; };
    const topY = m.lid_top_y + E * 0.012, botY = m.lid_bot_y - E * 0.01, cy = (apex) => (apex - 0.125 * (Np[1] + Op[1])) / 0.75;
    const cx1 = Np[0] + (Op[0] - Np[0]) * 0.24, cx2 = Np[0] + (Op[0] - Np[0]) * 0.76;
    const up = [[cx1, cy(topY)], [cx2, cy(topY)]], lo = [[cx2, cy(botY)], [cx1, cy(botY)]];
    const almond = (c) => { c.beginPath(); c.moveTo(Np[0], Np[1]); c.bezierCurveTo(up[0][0], up[0][1], up[1][0], up[1][1], Op[0], Op[1]); c.bezierCurveTo(lo[0][0], lo[0][1], lo[1][0], lo[1][1], Np[0], Np[1]); c.closePath(); };
    // the photo, its iris moved ~2% of the eye towards the nose (a feathered disc of it, laid back a little over)
    const ph = mk(), p2 = ph.getContext('2d'); p2.drawImage(im, 0, 0);
    { const d = mk(), d2 = d.getContext('2d'), rr = ri * 1.7; d2.drawImage(im, 0, 0); d2.globalCompositeOperation = 'destination-in';
      const g = d2.createRadialGradient(ic[0], ic[1], ri * 1.05, ic[0], ic[1], rr); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); d2.fillStyle = g; d2.fillRect(0, 0, W, H);
      p2.drawImage(d, -dir * E * 0.022, 0); }
    const out = mk(), c = out.getContext('2d');
    // the socket and the photo's skin, faint, tinted to her shadowed face
    c.save(); c.globalAlpha = 0.28; c.drawImage(ph, 0, 0); c.restore();
    c.save(); c.translate(ic[0], (topY + botY) / 2); c.scale(1, 0.66);
    const so = c.createRadialGradient(0, 0, E * 0.2, 0, 0, E * 0.74); so.addColorStop(0, 'rgba(30,27,40,0.8)'); so.addColorStop(0.5, 'rgba(36,33,48,0.5)'); so.addColorStop(1, 'rgba(40,38,54,0)');
    c.fillStyle = so; c.fillRect(-E, -E, E * 2, E * 2); c.restore();
    c.globalCompositeOperation = 'destination-in'; { c.save(); c.translate(ic[0], (topY + botY) / 2); c.scale(1, 0.66); const fm = c.createRadialGradient(0, 0, E * 0.3, 0, 0, E * 0.78); fm.addColorStop(0, 'rgba(0,0,0,1)'); fm.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = fm; c.fillRect(-E, -E, E * 2, E * 2); c.restore(); }
    c.globalCompositeOperation = 'source-over';
    // the eye itself: the photo inside the opening, a soft shadow under the upper lid
    c.save(); almond(c); c.clip(); c.drawImage(ph, 0, 0);
    const ul = c.createLinearGradient(0, topY - E * 0.01, 0, topY + E * 0.07); ul.addColorStop(0, 'rgba(14,9,11,0.55)'); ul.addColorStop(1, 'rgba(14,9,11,0)'); c.fillStyle = ul; c.fillRect(0, 0, W, H);
    c.restore();
    c.lineCap = 'round'; c.lineJoin = 'round';
    const lower = () => { c.beginPath(); c.moveTo(Np[0], Np[1]); c.bezierCurveTo(lo[1][0], lo[1][1], lo[0][0], lo[0][1], Op[0], Op[1]); };
    if (!tear) { lower(); c.strokeStyle = 'rgba(146,48,48,0.5)'; c.lineWidth = E * 0.016; c.stroke(); }
    c.save(); c.translate(0, E * 0.01); lower(); c.strokeStyle = 'rgba(36,20,22,0.85)'; c.lineWidth = E * 0.01; c.stroke(); c.restore();
    const upper = () => { c.beginPath(); c.moveTo(Np[0], Np[1]); c.bezierCurveTo(up[0][0], up[0][1], up[1][0], up[1][1], Op[0], Op[1]); };
    void upper;
    const bz = (t) => { const u = 1 - t; return [u * u * u * Np[0] + 3 * u * u * t * up[0][0] + 3 * u * t * t * up[1][0] + t * t * t * Op[0], u * u * u * Np[1] + 3 * u * u * t * up[0][1] + 3 * u * t * t * up[1][1] + t * t * t * Op[1]]; };
    // the lid line: thin at the inner corner, thickening to the outer one, as she is drawn
    c.strokeStyle = 'rgb(20,12,14)';
    for (let i = 0; i < 40; i++) { const t0 = i / 40, t1 = (i + 1) / 40, a = bz(t0), b = bz(t1), u = (t0 + t1) / 2; c.lineWidth = E * (0.016 + 0.05 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.62 + 0.12)), 0.7) * (0.45 + 0.55 * u)); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
    for (let i = 0; i < 4; i++) {
      const [x, y] = bz(0.96 - i * 0.06), len = E * (0.1 - i * 0.014);
      c.fillStyle = 'rgb(20,12,14)'; c.beginPath(); c.moveTo(x - dir * E * 0.012, y - E * 0.006); c.quadraticCurveTo(x + dir * len * 0.45, y - len * 0.2, x + dir * len, y - len * 0.42 + i * E * 0.012); c.quadraticCurveTo(x + dir * len * 0.4, y - len * 0.02, x + dir * E * 0.006, y + E * 0.004); c.closePath(); c.fill();
    }
    if (tear) {
      const x0 = ic[0] - dir * E * 0.03; let x = x0, y = botY + E * 0.016;
      c.strokeStyle = 'rgba(92,12,14,0.92)';
      for (let k = 0; k < 11; k++) { const nx = x + R.range(-2.5, 2.5), ny = y + E * 0.03; c.lineWidth = E * (0.01 - k * 0.0005); c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); x = nx; y = ny; }
      c.fillStyle = 'rgba(80,10,12,0.9)'; c.beginPath(); c.ellipse(x, y + 2, E * 0.008, E * 0.011, 0, 0, Math.PI * 2); c.fill();
    }
    return { im: out, ic: [ic[0] - dir * E * 0.022, ic[1]], ri, boxW: E, noseLeft: dir > 0, composed: true };
  }
  function teyePlate() {
    if (teye.plates || teye.loading) return teye.loading;
    const load = (u) => new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = new URL(u, SITE).href; });
    teye.loading = (async () => {
      // the approved small-iris plates' geometry, built in: a browser holding an older cached sidecar (no *_small keys)
      // fell back to the first, big-iris plates (cream white, a wide dark ring: not the approved eye)
      const SMALL = { eye_stare_small: { size: [1024, 683], iris_centre_px: [510, 318], iris_r_px: 63, eye_box_px: [193, 154, 798, 456], corner_l_px: [193, 352], corner_r_px: [798, 328], lid_top_y: 154, lid_bot_y: 456, iris_frac_of_opening: 0.208 },
        eye_stare_small_tear: { size: [1024, 683], iris_centre_px: [513, 310], iris_r_px: 61, eye_box_px: [205, 168, 778, 436], corner_l_px: [205, 378], corner_r_px: [778, 325], lid_top_y: 168, lid_bot_y: 436, iris_frac_of_opening: 0.212 } };
      let meta = {}; try { meta = (await fetch(new URL('img/eye/eye_stare.json', SITE).href, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null))) || {}; } catch (e) { /* no sidecar */ }
      for (const k in SMALL) if (!meta[k]?.corner_l_px) meta[k] = SMALL[k];
      const out = {};
      for (const k of ['eye_stare', 'eye_stare_tear']) {
        const ks = k.replace('eye_stare', 'eye_stare_small'), ms = meta[ks];
        if (ms?.corner_l_px && ms?.iris_centre_px) { const im = await load(`img/eye/${ks}.png`); if (im) { try { out[k] = teyeComposeSmall(im, ms, k === 'eye_stare_tear'); continue; } catch (e) { /* the older plates */ } } }
        const im = await load(`img/eye/${k}.png`); if (!im) continue;
        const m = meta[k] || {}, ic = m.iris_centre_px || [im.naturalWidth / 2, im.naturalHeight * 0.44];
        const open = m.open_w_px || im.naturalWidth * 0.6; // corner to corner of the eye itself (~620 of 1024 in these plates)
        try { out[k] = teyeCompose(im, { ...m, iris_centre_px: ic }, k === 'eye_stare_tear'); } catch (e) { const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; cv.getContext('2d').drawImage(im, 0, 0); out[k] = { im: teyeMask(cv, ic, open, 0.72, 0.5), ic, boxW: open, noseLeft: !!m.nose_left }; }
      }
      if (!out.eye_stare && !out.eye_stare_tear) { const b = await load('img/eye/eye_open.jpg'); if (b) { const f = teyeFallback(b); out.eye_stare = { im: teyeMask(f.im, f.ic, f.boxW), ic: f.ic, boxW: f.boxW, noseLeft: true }; } }
      teye.plates = out; teye.plate = out.eye_stare || out.eye_stare_tear || null;
    })();
    return teye.loading;
  }
  setTimeout(() => { try { teyePlate(); } catch (e) { /* later */ } }, 3000);
  // ---- photoEyes: the same photo eyes for any scare that is her face (scareFace real, stares held >1.5 s, peeks, ...).
  // Requests by key; the newest one's options win: both (default: both when her face is towards the lens, else the near
  // one), plate 'plain' | 'tear', blood (> 0: the thin red line, on one eye only), light (default: cold and dim on her).
  // Any head pose: placed on each eye, rotated to the eye line, the width foreshortened with the head's turn; her face
  // turned away or down at the page: not drawn. Her drawn eyes are shut underneath while it shows.
  const pe = { req: new Map(), light: null, auto: o.mode === 'vod' ? false : undefined }; // (a replay is pre-written: no photo eyes of its own)
  function peSet(key, on, po = {}) {
    if (on) { pe.req.delete(key); pe.req.set(key, { ...po, at: performance.now() }); if (!teye.plates) teyePlate(); }
    else if (!pe.req.delete(key)) return;
    const want = pe.req.size > 0 && [...pe.req.values()].some((r) => r.light !== false);
    if (want && !pe.light) { pe.light = { dim: [dimState.k ?? 1, dimState.per || null], cold: lstate.coldHer || 0 }; lstate.coldHer = 1; applyLights(); herDim(pe.light.dim[0] * 0.6, (n) => (/HAIR|Hair/.test(n) ? 0.85 : 1)); pe.light.k = dimState.k; }
    else if (!want && pe.light) { const L = pe.light; pe.light = null; lstate.coldHer = L.cold; applyLights(); if (dimState.k === L.k) herDim(L.dim[0], L.dim[1]); }
    teyeDraw();
  }
  // bus 'stage:photoEyes' {on, near, keys, face}: on the frame the photo eyes appear / go (UI moves its cards off her face)
  function peVisEmit(on) {
    pe.vis = on;
    let near = false, face = null;
    try { near = camera.position.distanceTo(rig.nb('head').getWorldPosition(new V3())) < 0.75; face = on ? api.faceAt?.() || null : null; } catch (e) { /* ignore */ }
    const p = { on, near, keys: teye.on ? ['tilt'] : [...pe.req.keys()], face };
    try { window.WW?.bus?.emit?.('stage:photoEyes', p); } catch (e) { /* listeners */ }
    emit('photoEyes', p);
  }
  function peActive() {
    if (!pe.req.size || hang.on) return null;
    if (apr.on && !apr.lift) return { hide: true }; // (the approach: her face under her hair until it lifts)
    const r = [...pe.req.values()].pop();
    const head = rig.nb('head'), fwd = new V3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion())), to = camera.position.clone().sub(head.getWorldPosition(new V3())).normalize();
    if (fwd.dot(to) < 0.5) return { hide: true }; // her face down at the page or turned away: nothing to see
    let yaw = Math.abs(Math.atan2(fwd.x, fwd.z) - Math.atan2(to.x, to.z)); yaw = Math.min(yaw, Math.PI * 2 - yaw);
    const both = r.both !== false && yaw < 0.6;
    const dL = rig.eyeWorld('left').distanceTo(camera.position), dR = rig.eyeWorld('right').distanceTo(camera.position);
    return { eyes: both ? ['left', 'right'] : [dL <= dR ? 'left' : 'right'], plate: r.plate, blood: Math.max(0, ...[...pe.req.values()].map((q) => q.blood || 0)), cosY: both ? 0 : Math.max(0.4, Math.cos(yaw)) }; // (both eyes: the gap is the eye's own scale, no stretch)
  }
  function peStareStep() {
    const now = performance.now(), g = perf.gazeOv;
    // a stare (stareFace) or a locked look at the lens (no blink) held more than 1.5 s: the photo eyes
    if (g && g.cam && g.lock && !ef.on && !bst.on) { g.peAt = g.peAt || now; }
    const camHold = !!(g && g.cam && g.lock && g.peAt && now - g.peAt > 1500 && !ef.on && !bst.on);
    const st = !!(lstate.stare && lstate.stareAt && now - lstate.stareAt > 1500);
    const want = (st || camHold) && !safe() && !pka.tilt && !hang.on && pe.auto !== false && !(now < (pe.noAuto || 0));
    if (want !== pe.req.has('stare')) peSet('stare', want);
  }
  // photoEyes' grade of a plate (the tilt keeps the approved one): the white a cold off-white with its red veins kept
  // (a filter's desaturate left it tan and the veins gone), the amber iris taken down to near-black: a small dark
  // disc ~21% of the eye in the white
  function peGrade(P) {
    if (P.pe !== undefined) return P.pe || P;
    try {
      const W = P.im.width, H = P.im.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const c = cv.getContext('2d'); c.drawImage(P.im, 0, 0); const d = c.getImageData(0, 0, W, H), a = d.data;
      const ix = P.ic[0], iy = P.ic[1], r0 = (P.ri || P.boxW * 0.104) * 0.97, r1 = r0 * 1.14;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4; if (!a[i + 3]) continue;
        let r = a[i], g = a[i + 1], b = a[i + 2];
        const L = 0.3 * r + 0.59 * g + 0.11 * b, w = clamp((r / Math.max(1, (g + b) / 2) - 1.13) / 0.17, 0, 1); // (veins: red over the rest by >13%; the tan white is under)
        // neutral, a touch cool; veins (and the red line) stay red, a little deeper
        const nr = L * 0.97, ng = L * 0.985, nb = Math.min(255, L * 1.04);
        r = nr + (Math.min(255, r * 0.96) - nr) * w; g = ng + (g * 0.66 - ng) * w; b = nb + (b * 0.7 - nb) * w;
        const dd = Math.hypot(x - ix, y - iy);
        if (dd < r1) { const k = dd <= r0 ? 1 : 1 - (dd - r0) / (r1 - r0), q = 0.07 + 0.08 * (dd / r0); r = r + (L * q - r) * k; g = g + (L * q - g) * k; b = b + (L * q * 1.08 - b) * k; }
        a[i] = r; a[i + 1] = g; a[i + 2] = b;
      }
      c.putImageData(d, 0, 0); P.pe = { ...P, im: cv }; return P.pe;
    } catch (e) { P.pe = null; return P; }
  }
  function teyeDraw() {
    const act = teye.on ? { eyes: teye.eyes } : peActive();
    const off = !act || act.hide || !teye.plate || !rig.vrm.scene.visible || camState.shot !== 'stream';
    if (!off !== !!pe.vis) peVisEmit(!off);
    const shut = (!off && !!teye.plate?.composed) || (bo.on && bo.pe && !!teye.plate?.composed); // her own eye shut only on the frames the photo eye is drawn over it (shut while nothing was drawn, head down or turned away, left two grey slits and lash fragments)
    if (!shut && teye.closed) { teye.closed = false; rig.setMorph('Fcl_EYE_Close', 0); }
    peLidMats(shut && !teye.on);
    if (shut) { teye.closed = true; rig.setMorph('Fcl_EYE_Close', 1); rig.setMorph('Fcl_EYE_Spread', 0); rig.setMorph('Fcl_EYE_Surprised', 0); } // (her own eye shut under the photo one)
    if (off) { if (teye.drawn) { teye.c.setTransform(1, 0, 0, 1, 0, 0); teye.c.clearRect(0, 0, teye.cv.width, teye.cv.height); teye.drawn = false; } return; }
    if (!teye.cv) { teye.cv = document.createElement('canvas'); Object.assign(teye.cv.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' }); root.insertBefore(teye.cv, cur.cv || fx); teye.c = teye.cv.getContext('2d'); }
    const W = gl.width, H = gl.height; if (teye.cv.width !== W || teye.cv.height !== H) { teye.cv.width = W; teye.cv.height = H; }
    const c = teye.c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    const pL = curProj(rig.eyeWorld('left')), pR = curProj(rig.eyeWorld('right'));
    if (teye.on) peDrawEyes(c, pL, pR, act); // (the replay tilt: the approved plate)
    else peDrawReal(c, peGeom(curProj, act.eyes), act, frame.dpr || 1);
    teye.drawn = true;
  }
  // ---- photoEyes, face-on: an eye built in her face at display size (the pasted plate read as a collage). Placed from
  // her eye sockets (eye bone + the iris offset, turned with the head): her spacing and angle, the opening ~0.47 of the
  // eye gap (hers); the inner corner lower and nearer the nose with the tear duct, the outer a little higher; a lid with
  // thickness, its crease, a wet lower rim; the white a shaded ball under the lid's shadow, a few thin veins; the
  // photographed iris (graded near-black, ~21% of the eye) pre-scaled to its size; the mask feathered ~2-3 px.
  const pe2 = { hid: null, cv: [], iris: new Map() };
  function peLidMats(hide) { // her drawn lid line and lashes off while it is in (her closed eye's line read as a stray lid)
    if (!!hide === !!pe2.hid) return;
    if (hide) { pe2.hid = []; rig.vrm.scene.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m && /Eyeline|Eyelash/.test(m.name || '') && m.visible) { pe2.hid.push(m); m.visible = false; } }); }
    else { for (const m of pe2.hid) m.visible = true; pe2.hid = null; }
  }
  function peGeom(proj, eyes, camPos = camera.position) {
    const hq = rig.nb('head').getWorldQuaternion(new THREE.Quaternion()), ay = new V3(0, 1, 0).applyQuaternion(hq);
    const sock = (w) => rig.nb(w + 'Eye').getWorldPosition(new V3()).add(rig.irisLocal[w].clone().applyQuaternion(hq));
    const S = { left: sock('left'), right: sock('right') }, iod = S.left.distanceTo(S.right);
    return eyes.map((w) => {
      const d = S[w === 'left' ? 'right' : 'left'].clone().sub(S[w]).normalize(), iw = rig.eyeWorld(w); // d: towards the nose
      const s0 = iw.clone().addScaledVector(d, -d.dot(iw.clone().sub(S[w]))); // (the socket: level with her iris; only a sideways look moves the iris in it)
      const P = (a, b) => proj(s0.clone().addScaledVector(d, a * iod).addScaledVector(ay, b * iod));
      // the iris where a real eye looking at the target would show it (her eye bones turn further than a real eye:
      // that put it in the corner while she looked at you): centred when the target is the lens
      const fwd = new V3(0, 0, 1).applyQuaternion(hq), cb = s0.clone().addScaledVector(fwd, -0.012), tgt = rig.eyeOv || rig.fix?.p || camPos;
      const dT = tgt.clone().sub(cb).normalize(), dC = camPos.clone().sub(cb).normalize(), irw = s0.clone().addScaledVector(dT.sub(dC), 0.012);
      return { w, I: P(0.235, -0.03), O: P(-0.235, 0.012), U: P(0.035, 0.118), L: P(-0.025, -0.085), C1: P(0.2, 0.05), Cu: P(0.03, 0.2), C2: P(-0.25, 0.075), iris: proj(irw), sock: proj(s0) };
    });
  }
  const peCv = (i, w, h) => { const o = pe2.cv[i] || (pe2.cv[i] = { cv: document.createElement('canvas') }); if (o.cv.width < w || o.cv.height < h) { o.cv.width = Math.max(w, o.cv.width); o.cv.height = Math.max(h, o.cv.height); } o.c = o.c || o.cv.getContext('2d'); return o; };
  function peIrisImg(d) { // the photographed iris at d px across (graded near-black), downscaled in halves (no aliasing), soft-edged
    const key = Math.max(4, Math.round(d)); if (pe2.iris.has(key)) return pe2.iris.get(key);
    const P = teye.plates?.eye_stare; if (!P) return null; const ri = (P.ri || P.boxW * 0.104) * 1.18;
    let src = document.createElement('canvas'); src.width = src.height = Math.round(ri * 2); { const sc2 = src.getContext('2d'); sc2.filter = 'brightness(0.72) saturate(0.9) contrast(1.25) sepia(0.35)'; sc2.drawImage(P.im, P.ic[0] - ri, P.ic[1] - ri, ri * 2, ri * 2, 0, 0, ri * 2, ri * 2); sc2.filter = 'none'; const pg = sc2.createRadialGradient(ri, ri, 0, ri, ri, ri * 0.42); pg.addColorStop(0, 'rgba(3,2,3,1)'); pg.addColorStop(0.72, 'rgba(3,2,3,0.96)'); pg.addColorStop(1, 'rgba(3,2,3,0)'); sc2.fillStyle = pg; sc2.fillRect(0, 0, ri * 2, ri * 2); } // (the pupil)
    const want = Math.round(key * 1.18);
    while (src.width / 2 >= want) { const h = document.createElement('canvas'); h.width = h.height = Math.round(src.width / 2); const hc = h.getContext('2d'); hc.imageSmoothingQuality = 'high'; hc.drawImage(src, 0, 0, h.width, h.height); src = h; }
    const out = document.createElement('canvas'); out.width = out.height = want; const oc = out.getContext('2d'); oc.imageSmoothingQuality = 'high'; oc.drawImage(src, 0, 0, want, want);
    const r = want / 2, g = oc.createRadialGradient(r, r, r * 0.74, r, r, r); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    oc.globalCompositeOperation = 'destination-in'; oc.fillStyle = g; oc.fillRect(0, 0, want, want);
    oc.globalCompositeOperation = 'source-atop'; const lg = oc.createRadialGradient(r, r, r * 0.6, r, r, r * 0.86); lg.addColorStop(0, 'rgba(4,4,6,0)'); lg.addColorStop(1, 'rgba(4,4,6,0.55)'); oc.fillStyle = lg; oc.fillRect(0, 0, want, want); // the limbal ring
    if (pe2.iris.size > 24) pe2.iris.clear(); pe2.iris.set(key, out); return out;
  }
  function peDrawReal(c, G, act, k = 1) {
    const cold = (lstate.coldHer || 0) > 0.5, dk = clamp(dimState.k ?? 1, 0.3, 1), f = 0.78 + 0.22 * dk;
    const scl = (cold ? [118, 116, 124] : [148, 140, 136]).map((v) => Math.round(v * f)), fe = 1.1 * k; // (a shade under her skin: a white that glows reads as rolled-back eyes)
    G.forEach((g, e) => {
      const W = Math.hypot(g.O[0] - g.I[0], g.O[1] - g.I[1]); if (!(W > 3)) return;
      const xs = [g.I[0], g.O[0], g.C1[0], g.C2[0]], ys = [g.I[1], g.O[1], g.U[1], g.L[1], g.Cu[1]], pad = Math.ceil(W * 0.5 + 4 * k);
      const x0 = Math.floor(Math.min(...xs) - pad), y0 = Math.floor(Math.min(...ys) - pad), bw = Math.ceil(Math.max(...xs) + pad) - x0, bh = Math.ceil(Math.max(...ys) + pad + W * 0.7) - y0;
      if (bw > 2400 || bh > 2400) return;
      const E = peCv(0, bw, bh), M = peCv(1, bw, bh), t = (p) => [p[0] - x0, p[1] - y0];
      const I = t(g.I), O = t(g.O), U = t(g.U), L = t(g.L), ir = t(g.iris), C1 = t(g.C1), Cu = t(g.Cu), C2 = t(g.C2), so = t(g.sock);
      const q = (A, B, X) => [2 * X[0] - (A[0] + B[0]) / 2, 2 * X[1] - (A[1] + B[1]) / 2], qU = q(I, O, U), qL = q(I, O, L), qC = q(C1, C2, Cu);
      const upper = (x) => { x.beginPath(); x.moveTo(I[0], I[1]); x.quadraticCurveTo(qU[0], qU[1], O[0], O[1]); };
      const lower = (x) => { x.beginPath(); x.moveTo(I[0], I[1]); x.quadraticCurveTo(qL[0], qL[1], O[0], O[1]); };
      const almond = (x) => { upper(x); x.quadraticCurveTo(qL[0], qL[1], I[0], I[1]); x.closePath(); };
      const H = Math.hypot(U[0] - L[0], U[1] - L[1]), ux = (O[0] - I[0]) / W, uy = (O[1] - I[1]) / W, ang = Math.atan2(uy, ux);
      const nm = Math.hypot(U[0] - (I[0] + O[0]) / 2, U[1] - (I[1] + O[1]) / 2) || 1, nx = (U[0] - (I[0] + O[0]) / 2) / nm, ny = (U[1] - (I[1] + O[1]) / 2) / nm; // the eye's up, on screen
      const ec = E.c; ec.setTransform(1, 0, 0, 1, 0, 0); ec.globalCompositeOperation = 'source-over'; ec.filter = 'none'; ec.clearRect(0, 0, bw, bh);
      // the white
      ec.fillStyle = `rgb(${scl[0]},${scl[1]},${scl[2]})`; ec.fillRect(0, 0, bw, bh);
      for (const [A, r0] of [[I, 0.24], [O, 0.2]]) { const pk = ec.createRadialGradient(A[0], A[1], 0, A[0], A[1], W * r0); pk.addColorStop(0, 'rgba(176,112,110,0.42)'); pk.addColorStop(1, 'rgba(176,112,110,0)'); ec.fillStyle = pk; ec.fillRect(0, 0, bw, bh); }
      // veins: a few, thin, from the corners towards the iris
      const R = makeRng(71 + e * 13 + (g.w === 'left' ? 0 : 5)); ec.lineCap = 'round'; ec.strokeStyle = 'rgba(128,40,36,0.78)'; ec.lineWidth = Math.min(0.9 * k, Math.max(0.55 * k, W * 0.011));
      for (const [A, n] of [[I, 4], [O, 3 + (e % 2)]]) for (let j = 0; j < n; j++) {
        const sy = (R() - 0.5) * H * 0.5, ex = 0.45 + R() * 0.25; let px = A[0] + (ir[0] - A[0]) * 0.06, py = A[1] + (ir[1] - A[1]) * 0.06 + sy;
        ec.beginPath(); ec.moveTo(px, py);
        let bx = 0, by = 0;
        for (let s2 = 1; s2 <= 4; s2++) { const u = (s2 / 4) * ex, nx = A[0] + (ir[0] - A[0]) * u + (R() - 0.5) * H * 0.12, ny = A[1] + (ir[1] - A[1]) * u + sy * (1 - u) + (R() - 0.5) * H * 0.12; ec.lineTo(nx, ny); px = nx; py = ny; if (s2 === 2) { bx = nx; by = ny; } }
        ec.moveTo(bx, by); ec.lineTo(bx + (ir[0] - A[0]) * 0.12 + (R() - 0.5) * H * 0.2, by + (R() < 0.5 ? -1 : 1) * H * (0.12 + R() * 0.12)); // a branch
        ec.stroke();
      }
      // a ball: the corners and the edges fall into shadow
      const sg = ec.createRadialGradient(ir[0], ir[1] + H * 0.1, W * 0.06, ir[0], ir[1] + H * 0.1, W * 0.6); sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(0.5, 'rgba(36,30,46,0.16)'); sg.addColorStop(1, 'rgba(24,20,34,0.66)');
      ec.fillStyle = sg; ec.fillRect(0, 0, bw, bh);
      // the iris
      const id = W * 0.26, im = peIrisImg(id); if (im) ec.drawImage(im, ir[0] - im.width / 2, ir[1] - im.height / 2); else { ec.fillStyle = 'rgb(10,9,11)'; ec.beginPath(); ec.arc(ir[0], ir[1], id / 2, 0, Math.PI * 2); ec.fill(); }
      // the upper lid's shadow over the top of the ball
      ec.save(); ec.filter = `blur(${Math.max(0.6, H * 0.14).toFixed(2)}px)`; upper(ec); ec.lineWidth = H * 0.55; ec.strokeStyle = 'rgba(20,14,22,0.66)'; ec.stroke(); ec.restore();
      // the tear duct: small, pink, in the inner corner
      ec.save(); ec.filter = `blur(${Math.max(0.35, W * 0.012).toFixed(2)}px)`; ec.fillStyle = cold ? 'rgba(160,104,114,0.85)' : 'rgba(178,112,116,0.85)'; ec.beginPath(); ec.ellipse(I[0] + ux * W * 0.055 - nx * H * 0.04, I[1] + uy * W * 0.055 - ny * H * 0.04, W * 0.05, H * 0.2, ang, 0, Math.PI * 2); ec.fill(); ec.restore();
      // the opening, feathered
      const mc = M.c; mc.setTransform(1, 0, 0, 1, 0, 0); mc.clearRect(0, 0, bw, bh); mc.filter = `blur(${fe.toFixed(2)}px)`; mc.fillStyle = '#000'; almond(mc); mc.fill(); mc.filter = 'none';
      ec.globalCompositeOperation = 'destination-in'; ec.drawImage(M.cv, 0, 0); ec.globalCompositeOperation = 'source-over';
      // into her face: the socket's shade on her skin, the eye, the lid (lash line thickening outwards, the lid's
      // thickness above it, the crease), the wet lower rim
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.translate(x0, y0);
      c.save(); c.translate(so[0] + nx * H * 0.1, so[1] + ny * H * 0.1); c.rotate(ang); c.scale(1, 0.62); const sk = c.createRadialGradient(0, 0, W * 0.2, 0, 0, W * 0.85); sk.addColorStop(0, 'rgba(26,20,34,0.3)'); sk.addColorStop(1, 'rgba(26,20,34,0)'); c.fillStyle = sk; c.fillRect(-W, -W, W * 2, W * 2); c.restore();
      c.filter = 'none'; c.drawImage(E.cv, 0, 0, bw, bh, 0, 0, bw, bh);
      const lw = clamp(W * 0.034, 1.1 * k, 4.5 * k);
      c.lineCap = 'round'; c.filter = `blur(${(0.4 * k).toFixed(2)}px)`;
      { const save = c.globalAlpha; c.globalAlpha = 0.4; c.translate(nx * lw * 1.1, ny * lw * 1.1); upper(c); c.lineWidth = lw * 1.7; c.strokeStyle = 'rgb(62,46,60)'; c.stroke(); c.setTransform(1, 0, 0, 1, x0, y0); c.globalAlpha = save; } // the lid's thickness
      const bz = (A, Q, B, u) => [(1 - u) * (1 - u) * A[0] + 2 * (1 - u) * u * Q[0] + u * u * B[0], (1 - u) * (1 - u) * A[1] + 2 * (1 - u) * u * Q[1] + u * u * B[1]];
      c.strokeStyle = 'rgb(22,14,17)';
      for (let i = 0; i < 18; i++) { const u0 = i / 18, u1 = (i + 1) / 18, a = bz(I, qU, O, u0), b = bz(I, qU, O, u1), um = (u0 + u1) / 2; c.lineWidth = lw * (0.45 + 0.75 * um) * Math.min(1, 0.35 + 4 * um); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
      c.beginPath(); c.moveTo(C1[0], C1[1]); c.quadraticCurveTo(qC[0], qC[1], C2[0], C2[1]); c.lineWidth = Math.max(0.7 * k, W * 0.012); c.strokeStyle = 'rgba(56,40,52,0.4)'; c.stroke(); // the crease
      c.filter = `blur(${(0.5 * k).toFixed(2)}px)`; c.translate(-nx * W * 0.016, -ny * W * 0.016); lower(c); c.lineWidth = Math.max(1 * k, W * 0.03); c.strokeStyle = 'rgba(36,26,34,0.28)'; c.stroke(); c.setTransform(1, 0, 0, 1, x0, y0); // under the lower lid
      c.filter = `blur(${(0.3 * k).toFixed(2)}px)`; c.translate(nx * W * 0.006, ny * W * 0.006); lower(c); c.lineWidth = Math.max(0.9 * k, W * 0.024); c.strokeStyle = 'rgba(150,62,66,0.62)'; c.stroke(); c.setTransform(1, 0, 0, 1, x0, y0); // the waterline, wet and red
      c.filter = 'none'; c.translate(nx * W * 0.002, ny * W * 0.002); lower(c); c.lineWidth = Math.max(0.4 * k, W * 0.006); c.strokeStyle = 'rgba(232,218,224,0.5)'; c.stroke(); c.setTransform(1, 0, 0, 1, x0, y0); // its wet glint
      if (act.blood > 0 && e === G.length - 1) { // the thin red line, from the lower lid
        const b0 = bz(I, qL, O, 0.42); let x = b0[0], y = b0[1] + 1 * k; const Rb = makeRng(5); c.filter = 'none'; c.strokeStyle = 'rgba(104,18,22,0.85)';
        for (let j = 0; j < 9; j++) { const nx = x + (Rb() - 0.5) * W * 0.02, ny = y + W * 0.07; c.lineWidth = Math.max(0.7 * k, W * (0.02 - j * 0.0012)); c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); x = nx; y = ny; }
        c.fillStyle = 'rgba(92,14,18,0.9)'; c.beginPath(); c.ellipse(x, y + 1 * k, Math.max(0.8 * k, W * 0.016), Math.max(1 * k, W * 0.022), 0, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    });
  }
  function peDrawEyes(c, pL, pR, act) {
    const A = pL[0] <= pR[0] ? pL : pR, Bq = A === pL ? pR : pL, iod = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]), ang = Math.atan2(Bq[1] - A[1], Bq[0] - A[0]);
    const PL = teye.plates || {}, plain = PL.eye_stare || teye.plate, tear = PL.eye_stare_tear || plain;
    const pick = (i) => { // the tilt: one eye = the red line, two = plain; photoEyes: as asked, blood on one eye only
      if (teye.on) return act.eyes.length === 1 ? tear : plain;
      if (act.plate) return act.plate === 'tear' ? tear : plain;
      return act.blood > 0 && i === act.eyes.length - 1 ? tear : plain;
    };
    const sc = (iod * 0.74 * (teye.size ?? 1)) / (plain.boxW || 620), scy = act.cosY ? sc / act.cosY : sc; // (a turned head narrows the gap, not the eye's height)
    act.eyes.forEach((which, i) => {
      const P = teye.on ? pick(i) : peGrade(pick(i)), k = (plain.boxW || 620) / P.boxW, p = which === 'left' ? pL : pR, imgLeft = p === A; // the eye on the image's left has its inner corner on its right
      const mir = (imgLeft ? P.noseLeft : !P.noseLeft) ? -1 : 1;
      c.filter = act.filter || (P.composed ? (teye.on ? `brightness(${(teye.bright ?? 1).toFixed(2)})` : 'brightness(0.96)') : 'brightness(1.08) contrast(1.2) saturate(0.62)');
      c.setTransform(1, 0, 0, 1, 0, 0); c.translate(p[0], p[1]); c.rotate(ang); c.scale(sc * k * mir, (act.cosY ? scy : sc) * k);
      c.drawImage(P.im, -P.ic[0], -P.ic[1]);
    });
    c.filter = 'none'; c.setTransform(1, 0, 0, 1, 0, 0);
  }
  function pkaTiltSolve(C, o) {
    const pe = document.getElementById('player') || host, prr = pe.getBoundingClientRect(), hr = hostRect();
    const P0 = { l: Math.max(prr.left, hr.left), t: Math.max(prr.top, hr.top), r: Math.min(prr.right, hr.right), b: Math.min(prr.bottom, hr.bottom) };
    const room = { left: C.l - P0.l, right: P0.r - C.r, top: C.t - P0.t, bottom: P0.b - C.b };
    const side = o.side in room ? o.side : Object.keys(room).sort((a, b) => room[b] - room[a])[0];
    const e = eyeClient(), iod = Math.max(6, Math.hypot(e.left.x - e.right.x, e.left.y - e.right.y));
    // a small tilt only (10-15 deg): the big one read as a cute "huh?"
    const tilt = clamp(o.tilt ?? 0.21, 0, 0.27), cx = (P0.l + P0.r) / 2;
    const sgn = side === 'left' ? 1 : side === 'right' ? -1 : e.mid.x <= cx ? -1 : 1, roll = sgn * tilt; // (from the top: tipped so her fringe's long lock falls off the second eye)
    const imgL = e.left.x < e.right.x ? 'left' : 'right', imgR = imgL === 'left' ? 'right' : 'left';
    // along the strip: a stretch the player's own overlays (LIVE badge, today's wish, the timer, the sticky note) leave
    // clear, the one nearest where she is; none wide enough: the widest
    const span = (lo, hi, pref, vert, g, along) => {
      const ob = [];
      for (const n of (pe.querySelectorAll ? pe.querySelectorAll('[class^="ov-"], [class*=" ov-"], .ww-goal') : [])) {
        if (!vert && n.matches('.ww-goal, .ov-sticky, .ov-right .ww-goal')) continue;
        if (n.hidden || !n.getClientRects().length) continue;
        const r = n.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.width > (P0.r - P0.l) * 0.9) continue;
        if (r.right <= g.l || r.left >= g.r || r.bottom <= g.t || r.top >= g.b) continue;
        const cs = getComputedStyle(n); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
        ob.push(vert ? [r.top, r.bottom] : [r.left, r.right]);
      }
      ob.sort((a, b) => a[0] - b[0]);
      const free = []; let x = lo;
      for (const [a, b] of ob) { if (a > x) free.push([x, Math.min(a, hi)]); x = Math.max(x, b); if (x >= hi) break; }
      if (x < hi) free.push([x, hi]);
      const fit = free.filter(([a, b]) => b - a >= along);
      const pick = (fit.length ? fit : free).sort((A, B) => (fit.length ? Math.abs(clamp(pref, A[0], A[1]) - pref) - Math.abs(clamp(pref, B[0], B[1]) - pref) : (B[1] - B[0]) - (A[1] - A[0])))[0];
      if (!pick) return pref;
      return pick[1] - pick[0] >= along ? clamp(pref, pick[0] + along / 2, pick[1] - along / 2) : (pick[0] + pick[1]) / 2;
    };
    // the panel's edge through the bridge of her nose: the near eye all the way out (its centre half an eye-gap past the
    // edge), the other one behind the panel. From the top band: her eyes just above the panel's top edge, the rest of
    // her face under it.
    let which, tx, ty;
    if (side === 'left' || side === 'right') {
      which = side === 'left' ? imgL : imgR;
      tx = side === 'left' ? C.l - 0.52 * iod : C.r + 0.52 * iod;
      const g0 = side === 'left' ? P0.l : C.r, g1 = side === 'left' ? C.l : P0.r;
      ty = span(P0.t, P0.b, P0.t + (P0.b - P0.t) * (o.eyeAt ?? 0.38), true, { l: g0, r: g1, t: P0.t, b: P0.b }, iod * 1.6);
    } else {
      which = 'mid';
      ty = side === 'top' ? C.t - 0.9 * iod : C.b + 0.9 * iod;
      const g0 = side === 'top' ? P0.t : C.b, g1 = side === 'top' ? C.t : P0.b;
      tx = span(P0.l, P0.r, clamp(e.mid.x, P0.l + iod * 1.6, P0.r - iod * 1.6), false, { l: P0.l, r: P0.r, t: g0, b: g1 }, iod * 2.6);
    }
    const pitch = side === 'top' ? -0.1 : side === 'bottom' ? -0.12 : 0.05;
    const full = { left: P0.l, top: P0.t, right: P0.r, bottom: P0.b };
    // the shoulder carries the head over: more lean the further she has to go, hips slide the rest (no camera move)
    const solveAt = (x, y, wh, rl, kLean) => {
      let best = null;
      for (const lz of [0.12, 0.22, 0.32, 0.42, 0.52]) {
        const z = lz * kLean, s = solvePeek(full, { force: { tx: x, ty: y, which: wh, kind: 'gap', roll: rl, pitch }, full: true, farK: side === 'top' ? 0.85 : 1, leanZ: side === 'left' ? z : side === 'right' ? -z : sgn * z * 0.3, noPan: true, hipLim: 0.6, hipUp: side === 'top' ? 0.5 : 0.34 }); // (up into the top band: a little nearer, so she need not rise as far)
        if (!s) continue; best = s; if (s.over < 0.015) break;
      }
      return best;
    };
    let best = solveAt(tx, ty, which, roll, 1);
    // her eye gap now (writing, head down) is foreshortened: measure it in the solved pose and place the eye again
    if (best) {
      const ey = rig.probeEyes(best.to), toC = (v) => { const q = v.clone().project(camera); return [hr.left + ((q.x + 1) / 2) * hr.width, hr.top + ((1 - q.y) / 2) * hr.height]; };
      const a = toC(ey.left), b = toC(ey.right), iod2 = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (iod2 > 4 && Math.abs(iod2 - iod) > iod * 0.08) { const v = side === 'top' || side === 'bottom', b2 = v ? solveAt(tx, side === 'top' ? C.t - 0.95 * iod2 : C.b + 0.95 * iod2, which, roll, 1) : solveAt(side === 'left' ? C.l - 0.55 * iod2 : C.r + 0.55 * iod2, ty, which, roll, 1); if (b2) best = b2; }
    }
    // where she starts from, if the panel hides her now: just behind its edge (moved there unseen), so all of the lean
    // is the part you see: hair, then the one eye coming round the edge
    let pre = null;
    const hidden = e.mid.x > C.l + iod && e.mid.x < C.r - iod && e.mid.y > C.t + iod && e.mid.y < C.b - iod;
    if (best && hidden && (side === 'left' || side === 'right')) pre = solveAt(side === 'left' ? C.l + 0.9 * iod : C.r - 0.9 * iod, ty + iod * 0.2, which, roll * 0.3, 0.5);
    return best && { side, sol: best, pre, sx: side === 'left' ? -1 : side === 'right' ? 1 : 0, roll, eyes: which === 'mid' ? ['left', 'right'] : [which] };
  }
  function peekTilt(C, o) {
    const t = pkaTiltSolve(C, o); if (!t) return Promise.resolve({ name: 'peek_around', done: false });
    const { side, sol, sx, pre, eyes } = t;
    let from = makePose(); copyPose(from, perf.P);
    from.hip.copy(rig.s.hip.x); from.lean.copy(rig.s.lean.x); from.head.copy(rig.s.head.x); from.gaze.copy(rig.s.gazeHead.x);
    for (const sd of ['R', 'L']) { from[sd].pos.copy(rig.s[sd].wrist.x); from[sd].eff = 'wrist'; }
    if (pre && o.animate !== 0 && o.animate !== false) { // (hands as they will be: down out of sight)
      from = pre.to; for (const sd of ['R', 'L']) { const h = from[sd]; handHang(h, sd, h.pos.clone()); h.pos.copy(rig.wristFor(sd, h)); h.eff = 'wrist'; }
    }
    perf.typing(false);
    Object.assign(pka, { on: true, rect: C, side, pan0: camState.panX, src: o.source || o.src || null, occ: !!o._occ, tilt: true, snapPose: { hip: from.hip.clone() } });
    const ms = o.animate === false ? 0 : clamp(+(o.animate ?? 0) || 0, 0, 4000); // default: no lean at all, she is just there
    // the face of the 木头人 reveal at the lens: the close stare (no catch-light, lids wide, flat brows, mouth slack)
    // with the real eyes, pinpoint pupils in white, one eye a hair off; lit by the cold screen light from below, the lamp
    // off her, a few locks across her face. The room keeps its light (only hers changes).
    const vert = side === 'top' || side === 'bottom';
    peekFace(true, sx, { fall: 0.15, front: 0, bangs: 0, exact: true, face: TILT_FACE }); // the fringe off the eye: the real eye shows whole // (from the top: the bangs pulled back off both eyes, whatever they were) // (from the side the other eye is behind the panel: no locks over the one that shows)
    pka.tiltLook = { stare: !!pka.keep?.stare0, kind: pka.keep?.kind0, // (as she was before the peek: peekFace has already set the stare; restoring that left the stare on and every later peek 'busy')
      coldHer: lstate.coldHer || 0, scare: scare.on ? { eyes: scare.asked, tears: scare.tears, smile: scare.smile, tilt: scare.tilt } : null };
    const look = () => { if (!pka.on || !pka.tiltLook) return; applyScare({ eyes: 'real', tilt: 0 }); for (const k in TILT_FACE) rig.setMorph(k, TILT_FACE[k]); rig.setMorph('Fcl_EYE_Surprised', vert ? 0.75 : 0.62); rig.setMorph('Fcl_EYE_Spread', vert ? 0.5 : 0.44); rig.setMorph('Fcl_EYE_Close_L', 0);
      lstate.coldHer = 1; applyLights(); rig.unc.eyeOff = [0, 0, 0, 0];
      if (!safe()) { if (frame.hh < 420) rig.setIrisWarp(0.66, 0, 1.25, 'cut', 0.45, 0.22); else rig.setIrisWarp(0.56, 0, 0.24, 'cut'); } herDim((pka.keep?.dim?.[0] ?? 1) * 0.42, (n) => (/HAIR|Hair/.test(n) ? 0.8 : 1)); teye.eyes = eyes; teye.on = true; rig.hairLight = true; teyeDraw(); teyePlate()?.then?.(() => teyeDraw()); }; // (a small player: the pinpoint pupil is under a pixel there, so a little bigger. Both eyes dead on the lens: the scare's one-eye-off read as a side glance here; her skin in shadow, the whites still white)
    look(); getRealTex().then(look, () => {});
    env.onPeekFrame = null;
    juEmit('peek', 'start', { side, ms, style: 'tilt' });
    return new Promise((resolve) => {
      pka.res = resolve;
      perf.beginPeek({ from, to: sol.to, dur: Math.max(0.001, ms / 1000), blink: false, solution: sol, stop: 0.7, holds: 2, still: true, blank: true, drift: null, resolve: () => {
        if (!pka.on) return;
        juEmit('peek', 'hold', { side, style: 'tilt' });
        if (o.hold > 0) pka.holdT = setTimeout(() => pkaBack(true), o.hold);
      } });
      if (!ms) { rig.resetPhysics?.(); snapPose(70); teyeDraw(); } // there already, the hair hanging, the eye in
      else if (pre) { perf.update(1 / 60); rig.resetPhysics?.(); perf.special.t = 0; render(); } // behind the panel's edge on this frame, hair at rest
    });
  }
  function peekAround(rect, o = {}) {
    if (rect === null || rect === false) return pkaBack(true);
    const C = pkaRect(rect, o.units); if (!C) return Promise.resolve({ name: 'peek_around', done: false });
    const re = !!(o.retarget && pka.on && !pka.tilt && pka.src && pka.src === (o.source || o.src));
    if (pka.on && !re) pkaBack(true, true);
    if (!re && pkaBusy()) return Promise.resolve({ name: 'peek_around', done: false, busy: true });
    if (ef.on) efOff();
    if (o.style === 'tilt') return peekTilt(C, o);
    const sol0 = pkaSolve(C, o.side, o); if (!sol0) return Promise.resolve({ name: 'peek_around', done: false });
    const sol = solvePeek({ left: C.l, top: C.t, right: C.r, bottom: C.b }, { force: sol0.force, full: true }); if (!sol) return Promise.resolve({ name: 'peek_around', done: false });
    const from = makePose(); copyPose(from, perf.P);
    from.hip.copy(rig.s.hip.x); from.lean.copy(rig.s.lean.x); from.head.copy(rig.s.head.x); from.gaze.copy(rig.s.gazeHead.x);
    for (const sd of ['R', 'L']) { from[sd].pos.copy(rig.s[sd].wrist.x); from[sd].eff = 'wrist'; }
    perf.typing(false);
    if (o.lookAt && o.lookAt.x != null) { const g = pagePoint(o.lookAt.x, o.lookAt.y); if (g) sol.to.gaze.copy(g); } // eyes on a point on the page, not the lens
    if (re) { const r0 = pka.res; pka.res = null; r0?.({ name: 'peek_around', done: true, moved: true }); }
    Object.assign(pka, { on: true, rect: C, side: sol0.side, pan0: re ? pka.pan0 : camState.panX, src: o.source || o.src || null, occ: !!o._occ, snapPose: re ? pka.snapPose : { hip: from.hip.clone() } });
    const ms = clamp(o.ms ?? 2200, re ? 120 : 900, 3400);
    const sx = sol0.side === 'left' ? -1 : sol0.side === 'right' ? 1 : 0, sy = sol0.side === 'top' ? 1 : sol0.side === 'bottom' ? -1 : 0;
    if (!re) peekFace(true, sx, o.face ? { face: o.face, warp: o.warp, cold: o.cold, dim: o.dim } : {});
    if (!o.silent) juEmit('peek', 'out', { side: sol0.side, ms });
    if (!re && !safe() && o.photoEyes !== false && !(performance.now() < (pe.noAuto || 0))) peSet('peek', true, { both: sol0.side === 'top' || sol0.side === 'bottom' });
    return new Promise((resolve) => {
      pka.res = resolve;
      perf.beginPeek({ from, to: sol.to, dur: ms / 1000, blink: false, solution: sol, stop: o.stop ?? 0.8, blank: true, drift: o.drift === false ? null : [0.012 * sx, 0.008 * sy, 0.035], resolve: () => {
        if (!pka.on) return;
        if (!o.silent) juEmit('peek', 'hold', { side: sol0.side });
        if (o.hold > 0) pka.holdT = setTimeout(() => pkaBack(o.snap === true), o.hold);
      } });
      const pan0 = re ? camState.panX : pka.pan0; env.onPeekFrame = (k, sp) => { if (!sp.back) { camState.panX = pan0 + (sol.panX - pan0) * k; applyCamera(); } };
    });
  }
  // back: snap = hard cut to the writing pose (the obstacle moved or went); else a slow sit-back
  function pkaBack(snap = true, quiet = false) {
    if (!pka.on) return Promise.resolve({ name: 'peek_around', done: false });
    const wasTilt = !!pka.tilt; pka.on = false; pka.tilt = false; clearTimeout(pka.holdT); peekFace(false); teye.on = false; rig.hairLight = false; peSet('peek', false); teyeDraw();
    if (pka.tiltLook) { const T = pka.tiltLook; pka.tiltLook = null; applyScare(T.scare); lstate.coldHer = T.coldHer; applyLights(); if (T.stare) stareFace(true, T.kind || 'stare'); }
    const res = pka.res; pka.res = null;
    if (!quiet) juEmit('peek', 'back', { snap: !!snap, side: pka.side, ...(wasTilt ? { style: 'tilt' } : {}) });
    if (snap || perf.special?.type !== 'peek') {
      if (perf.special?.type === 'peek') { perf.special.resolved = true; perf.special = null; }
      env.onPeekFrame = null; camState.panX = pka.pan0; applyCamera();
      perf.softUntil = 0; rig.resetPhysics?.(); snapPose(30);
      res?.({ name: 'peek_around', done: true, side: pka.side });
      return Promise.resolve({ name: 'peek_around', done: true, snapped: true });
    }
    return new Promise((r) => {
      const pan0 = camState.panX;
      perf.endPeek(1.3, () => { res?.({ name: 'peek_around', done: true, side: pka.side }); r({ name: 'peek_around', done: true }); });
      env.onPeekFrame = (k, sp) => { if (sp.back) { camState.panX = pka.pan0 + (pan0 - pka.pan0) * (1 - k); applyCamera(); } };
    });
  }
  // ui:occlude {rect, faceCovered, freeSide, source}: rect null / faceCovered false = nothing in the way any more
  function pkaOnOcclude(ev = {}) {
    const covered = !!(ev && ev.rect && ev.faceCovered !== false), C = covered ? pkaRect(ev.rect, ev.units) : null;
    // a peek the occlusion signal started follows it; one called directly (a game, the director) ends when the obstacle is gone
    // (of its own source, if it gave one) or by its caller, not because some other overlay changed the covered area
    if (pka.on) {
      const gone = !ev || ev.on === false || !ev.rect; // the obstacle went: back at once
      if (pka.occ) { if (!covered || !pkaSame(C, pka.rect)) pkaBack(true); }
      else if (gone && (!pka.src || !ev?.source || ev.source === pka.src)) pkaBack(true);
      return;
    }
    if (!pka.auto) return;
    if (!covered) { clearTimeout(pka.timer); pka.wait = null; return; }
    if (pka.wait && pkaSame(C, pka.wait.C)) { pka.wait.ev = ev; return; } // the same obstacle, still up: keep waiting
    clearTimeout(pka.timer); pka.wait = { C, ev };
    pka.timer = setTimeout(() => {
      const w = pka.wait; pka.wait = null; if (!w || !pka.auto || pkaBusy()) return;
      if (rng() < pka.p) peekAround(w.ev.rect, { side: w.ev.freeSide, source: w.ev.source, units: w.ev.units, _occ: true });
    }, pka.after);
  }
  const offOcc = window.WW?.bus?.on?.('ui:occlude', pkaOnOcclude);
  // breach(): her fingers on the player's bottom edge, a lock of her hair over a panel; hairStrand(): hair on the screen
  const brc = makeBreach({ playerEl: () => document.getElementById('player') || host, emit: (kind, phase, extra) => juEmit(kind, phase, extra), lighting: () => lighting, safe: () => safe() });
  // a point on the page (client px) as a gaze target: the player is a window in the glass, the page around it the rest
  // of the glass; same mapping as glassPoint, not clamped to the frame
  function pagePoint(cx, cy) {
    const hr = host.getBoundingClientRect(); if (!hr.width) return null;
    const e = eyesMid(), q = e.clone().project(camera);
    const ex = hr.left + ((q.x + 1) / 2) * hr.width, ey = hr.top + ((1 - q.y) / 2) * hr.height;
    const dx = clamp((cx - ex) / hr.width, -2.5, 2.5), dy = clamp((cy - ey) / hr.height, -2.5, 2.5);
    const right = new V3().setFromMatrixColumn(camera.matrixWorld, 0), up = new V3().setFromMatrixColumn(camera.matrixWorld, 1);
    const dist = camera.position.distanceTo(e), sx = Math.sign(dx) * Math.min(Math.abs(dx), 1) + Math.sign(dx) * Math.max(0, Math.abs(dx) - 1) * 0.45; // past the frame it keeps going, more gently
    const sy = Math.sign(dy) * Math.min(Math.abs(dy), 1) + Math.sign(dy) * Math.max(0, Math.abs(dy) - 1) * 0.45;
    return camera.position.clone().addScaledVector(right, sx * dist * 1.5).addScaledVector(up, -sy * dist * (sy < 0 ? 0.34 : 0.5));
  }

  // ---------- eyeshine: something in the dark corner looks back (two specular points, no face) ----------
  const esh = { el: null, timer: 0 };
  function eyeshine(o = {}) {
    if (!esh.el) { // in the room layer (photo coordinates), so it stays on its spot through zooms and moved cameras
      esh.el = document.createElement('canvas'); esh.el.width = 1920; esh.el.height = 1080;
      Object.assign(esh.el.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', display: 'none' });
      room.appendChild(esh.el);
    }
    clearTimeout(esh.timer);
    // default: low in the night window, as if something were crouched outside on the ledge, looking in
    const ms = Math.max(120, o.ms ?? 2600), at = o.at || [0.215, 0.355], gap = o.gap ?? 0.0105;
    const cv = esh.el, c = cv.getContext('2d'), r = o.r ?? 2.6;
    c.clearRect(0, 0, 1920, 1080);
    const P = teye.plates?.eye_stare && peGrade(teye.plates.eye_stare);
    if (P && o.photo !== false) {
      const g2 = Math.max(gap, 0.019) * 1920, x0 = at[0] * 1920, y0 = at[1] * 1080;
      // a head's dark against the dark, barely; then the eyes, dim, as if lit only by the room through the glass
      const hg = c.createRadialGradient(x0, y0 + g2 * 0.5, 0, x0, y0 + g2 * 0.5, g2 * 2.1); hg.addColorStop(0, 'rgba(4,5,8,0.5)'); hg.addColorStop(1, 'rgba(4,5,8,0)');
      c.fillStyle = hg; c.fillRect(x0 - g2 * 2.2, y0 - g2 * 1.7, g2 * 4.4, g2 * 4.4);
      c.save(); c.globalAlpha = o.alpha ?? 0.8;
      peDrawEyes(c, [x0 - g2 / 2, y0], [x0 + g2 / 2, y0], { eyes: ['left', 'right'], plate: 'plain', cosY: 0, filter: `brightness(${(o.bright ?? 0.5).toFixed(2)}) contrast(1.15)` });
      c.restore();
      for (const dx of [-g2 / 2, g2 / 2]) { const x = x0 + dx + g2 * 0.05, y = y0 - g2 * 0.04, gg = c.createRadialGradient(x, y, 0, x, y, r * 1.6); gg.addColorStop(0, 'rgba(226,234,214,0.85)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gg; c.beginPath(); c.arc(x, y, r * 1.6, 0, Math.PI * 2); c.fill(); }
    } else for (const dx of [-gap / 2, gap / 2]) {
      const x = (at[0] + dx) * 1920, y = at[1] * 1080, g = c.createRadialGradient(x, y, 0, x, y, r * 3.4);
      g.addColorStop(0, 'rgba(226,234,214,0.9)'); g.addColorStop(0.3, 'rgba(170,186,150,0.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 3.4, 0, Math.PI * 2); c.fill();
    }
    cv.style.display = ''; juEmit('eyeshine', 'start', { ms, at });
    return new Promise((res) => { esh.timer = setTimeout(() => { cv.style.display = 'none'; juEmit('eyeshine', 'end', { ms }); res({ name: 'eyeshine', done: true }); }, ms); });
  }

  // ---------- hideHer(false, {from: 'below'}): up from behind the desk in held steps, eyes on you, hands already on the desk ----------
  function climbUp(ms) {
    const off = rig.bodyOff || (rig.bodyOff = new V3()), z0 = off.z, D = 0.56, sf = safe(), steps = sf ? 0 : 7;
    off.set(off.x, -D, z0); setAbsent(false); rig.resetPhysics?.();
    perf.gaze(() => camera.position.clone(), { hold: ms + 2500, blink: false, follow: 0.95, square: true });
    juEmit('climb', 'start', { ms });
    return new Promise((res) => {
      const t0 = performance.now(); let last = -1;
      const f = { res: () => res({ name: 'hide_her', on: false, from: 'below', done: true }), t: 0 };
      f.t = setInterval(() => {
        const u = clamp((performance.now() - t0) / ms, 0, 1);
        const q = steps ? Math.min(steps, Math.floor(u * steps + 0.0001)) : -1, uu = steps ? q / steps : u; // held steps (stop motion); safe: smooth
        if (steps && q === last) return; last = q;
        off.y = -D * (1 - ease.io(uu));
        if (steps && q > 0 && q < steps) juEmit('climb', 'step', { n: q, of: steps }); // the frame each step lands on
        if (u >= 1) { clearInterval(f.t); absent.fade = null; off.y = 0; juEmit('climb', 'end', { ms }); f.res(); }
      }, 16);
      absent.fade = f;
    });
  }

  // ---------- creepPose ----------
  const crp = { k: 0 };
  function creepFill(P) {
    P.penHeld = 0; P.mugHeld = 0; P.still = 1; P.noise = 0.3; P.breath = 0.55; P.blink = true; P.headFollow = 0.22; P.lid = 0.1;
    P.gaze.copy(camera.position); P.fixate = 'lock';
    const hips = rig.nb('hips').getWorldPosition(new V3());
    handHang(P.R, 'R', hips.clone().add(new V3(-0.1, 0.1, 0.22))); handHang(P.L, 'L', hips.clone().add(new V3(0.1, 0.1, 0.22)));
    P.head.x += 0.1; P.lean.x += 0.04;
  }
  function creepPose(k, copt = {}) {
    k = clamp(+k || 0, 0, 1); crp.k = k;
    const off = rig.bodyOff || (rig.bodyOff = new V3());
    const far = k > 0.45;
    if (!far) off.set(0, 0, 0.3 * k);
    else { const u = (k - 0.45) / 0.55, z = 0.5 + 0.35 * u; off.set(copt.x ?? 0, copt.y ?? -0.03 - 0.07 * u, z); } // off the lens: ~1 m .. 0.67 m, a little lower so her face sits in the frame
    const wasFar = perf.special?.creep;
    if (far && !wasFar) {
      if (perf.special && !perf.special.creep) perf.recover({});
      for (const l of ['head', 'body']) if (perf.layers[l]) perf._stop(l, false); // the clip she was in (a reach, a sip) ends here, not frozen half-way
      perf.leanOv = null; perf.special = { type: 'pose', fill: creepFill, creep: true };
    }
    if (!far && wasFar) { perf.special = null; perf.softUntil = perf.time + 0.6; }
    if (!rig.frozen) { rig.resetPhysics?.(); snapPose(far || wasFar ? 60 : 30); rig.resetPhysics?.(); snapPose(20); }
    juEmit('creep', 'set', { k });
    return k;
  }

  // ---------- shots ----------
  // close: the climax shot. Her whole face, a little hair above the crown and the top of her shoulders, centred,
  // a wider lens than the stream so it feels too near the glass. lunge: the face fills the frame.
  const SHOTS = {
    close: { fov: 36, vis: 0.4, eyeAt: 0.41, blur: 1.4, dim: 0.85 },
    lunge: { fov: 42, vis: 0.205, eyeAt: 0.45, blur: 2.4, dim: 0.6 },
  };
  function eyesMid() { return rig.eyeWorld('left').add(rig.eyeWorld('right')).multiplyScalar(0.5); }
  function faceCam(spec, out = {}) {
    const eyes = eyesMid();
    const d = (spec.vis / 2) / Math.tan(THREE.MathUtils.degToRad(spec.fov) / 2);
    const ctr = new V3(eyes.x, eyes.y - (0.5 - spec.eyeAt) * spec.vis, eyes.z);
    out.pos = new V3(ctr.x, ctr.y, eyes.z + d); out.look = ctr; out.fov = spec.fov;
    return out;
  }
  // hand: the study stream's 手部机位, straight down over her open book; the room, the drawn props and the overlays
  // go (they belong to the front camera), the desk and both pages are 3D, her hands are her hands
  const hcam = { on: false, keep: null };
  function handShot(on) {
    if (on === hcam.on) return; hcam.on = on;
    if (on) {
      hcam.keep = { dom: [...root.children].filter((el) => el !== gl && el !== tcv && el !== cutEl && el !== gfx).map((el) => [el, el.style.visibility]), exclude: new Set(perf.exclude) };
      for (const [el] of hcam.keep.dom) el.style.visibility = 'hidden';
      hcam.keep.occ = occ.visible; occ.visible = false;
      api.idleExclude(['cosy', 'drink', 'window', 'page_back'], { add: true }); perf.typing(false);
      NB().show(true);
    } else {
      nbk?.show(false); camera.up.set(0, 1, 0); occ.visible = hcam.keep?.occ ?? true;
      for (const [el, v] of hcam.keep?.dom || []) el.style.visibility = v;
      if (hcam.keep) perf.exclude = hcam.keep.exclude; hcam.keep = null;
    }
    juEmit('shot', on ? 'hand' : 'stream', {});
  }
  function handCamSpec() {
    const hr = hostRect(), Wm = hr.width < 640 ? 0.24 : 0.32, fov = 24, ry = cfg.notebook.rotY;
    const ctr = perf.writer.toWorld({ s: 0.065, t: 0.008, h: 0 }), up = new V3(Math.sin(ry), 0, Math.cos(ry)); // up: the page's far edge
    const h = (Wm * 9 / 16 / 2) / Math.tan(THREE.MathUtils.degToRad(fov / 2));
    return { pos: ctr.clone().addScaledVector(up, -0.05).add(new V3(0, h, 0)), look: ctr, fov, up };
  }
  function setShot(name) {
    dolly.anim = null;
    if (name === 'hand') {
      handShot(true); const c = handCamSpec(); rig.vrm.scene.visible = loop.visible && !absent.on; rig.pen.visible = loop.visible;
      Object.assign(camState, { shot: 'hand', fov: c.fov, panX: 0, zoom: 1, plane: 'desk', blur: 0, dim: 1 }); camState.pos.copy(c.pos); camState.look.copy(c.look);
      camera.up.copy(c.up); monitor3d.visible = false; applyCamera(); return;
    }
    if (hcam.on) handShot(false);
    if (name === 'empty') { rig.vrm.scene.visible = false; rig.pen.visible = false; camState.shot = 'stream'; resetStreamCam(); applyCamera(); return; }
    rig.vrm.scene.visible = loop.visible && !absent.on; rig.pen.visible = loop.visible;
    if (SHOTS[name]) {
      const spec = SHOTS[name], c = faceCam(spec);
      camState.shot = name; camState.fov = c.fov; camState.panX = 0; camState.zoom = 1; camState.plane = 'wall';
      camState.pos.copy(c.pos); camState.look.copy(c.look); camState.blur = spec.blur; camState.dim = spec.dim;
    } else { camState.shot = 'stream'; resetStreamCam(); }
    monitor3d.visible = false;
    applyCamera();
  }
  function resetStreamCam() { camState.pos.set(...cfg.camera.pos); camState.look.set(...cfg.camera.look); camState.fov = cfg.camera.fov; camState.panX = 0; camState.roomT = null; camState.blur = 0; camState.dim = 1; camState.plane = 'wall'; camState.zoom = faceKeep.on ? faceKeep.z : 1; }

  // ---------- the monitor screen she reads (only drawn when the camera goes round to it) ----------
  const MON = { c: new V3(0.62, 1.3, -0.12), w: 0.5, h: 0.29 };
  const monitor3d = new THREE.Group(); monitor3d.visible = false; scene.add(monitor3d);
  const monDefault = document.createElement('canvas'); monDefault.width = 512; monDefault.height = 296;
  {
    const c = monDefault.getContext('2d');
    c.fillStyle = '#121822'; c.fillRect(0, 0, 512, 296);
    c.fillStyle = '#1b2433'; c.fillRect(352, 0, 160, 296);
    for (let i = 0; i < 12; i++) { c.fillStyle = `rgba(190,205,230,${0.18 + (i % 3) * 0.05})`; c.fillRect(364, 20 + i * 22, 40 + ((i * 37) % 90), 7); }
    c.fillStyle = 'rgba(190,205,230,0.12)'; c.fillRect(364, 268, 136, 16);
  }
  const monTex = { tex: null, canvas: null, live: false, w: 0, h: 0, dirty: true, last: 0, fps: 30 };
  const monScreenMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  let monScr = null;
  // (re)bind a canvas: a new texture whenever the canvas or its size changes (WebGL2 storage is immutable)
  function monBind(cv) {
    if (monTex.canvas === cv && monTex.w === cv.width && monTex.h === cv.height) return;
    monTex.tex?.dispose();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    monTex.tex = t; monTex.canvas = cv; monTex.w = cv.width; monTex.h = cv.height; monTex.dirty = true;
    monScreenMat.map = t; monScreenMat.needsUpdate = true;
    monFit();
  }
  // contain: a 16:10 desktop mirror or a portrait phone mirror keeps its aspect on the panel, the rest is dark glass
  function monFit() {
    if (!monScr) return;
    const a = monTex.w / Math.max(1, monTex.h), A = MON.w / MON.h;
    if (a >= A) monScr.scale.set(1, A / a, 1); else monScr.scale.set(a / A, 1, 1);
  }
  function monContentSize() { return monScr ? [MON.w * monScr.scale.x, MON.h * monScr.scale.y] : [MON.w, MON.h]; }
  {
    const toHer = new V3(0.05, 1.42, 0.2).sub(MON.c);
    monitor3d.position.copy(MON.c); monitor3d.rotation.set(-Math.atan2(toHer.y, Math.hypot(toHer.x, toHer.z)), Math.atan2(toHer.x, toHer.z), 0, 'YXZ');
    const bez = new THREE.Mesh(new THREE.BoxGeometry(MON.w + 0.026, MON.h + 0.026, 0.028), new THREE.MeshLambertMaterial({ color: 0x0b0c0f }));
    bez.position.z = -0.0145; monitor3d.add(bez);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(MON.w, MON.h), new THREE.MeshBasicMaterial({ color: 0x050608, toneMapped: false })); glass.position.z = 0.0001; monitor3d.add(glass);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(MON.w, MON.h), monScreenMat); scr.position.z = 0.0003; monitor3d.add(scr); monScr = scr;
    monBind(monDefault);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.03), new THREE.MeshLambertMaterial({ color: 0x0b0c0f })); stand.position.set(0, -MON.h / 2 - 0.1, -0.03); monitor3d.add(stand);
  }

  // ---------- dolly: real camera moves (the drawing follows as a plane) ----------
  const dolly = { anim: null, at: 'stream' };
  function writerCenter() { return perf.writer.toWorld({ s: perf.writer.lineLen * 0.5, t: perf.writer.maxLines * perf.writer.pitch * 0.5, h: 0 }); }
  function dollyTarget(kind) {
    if (kind === 'monitor' || kind === 'screen') {
      // square on, at the distance where the shown content fills ~94% of the frame (16:9)
      const fov = 33, [cw, ch] = monContentSize(), t = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      const d = Math.max((ch / 0.94 / 2) / t, (cw / 0.94 / 2) / (t * 16 / 9));
      const n = new V3(0, 0, 1).applyQuaternion(monitor3d.quaternion);
      return { pos: MON.c.clone().addScaledVector(n, d), look: MON.c.clone(), fov, via: new V3(0.36, 1.5, 0.85), plane: 'monitor', dim: 0.12, blur: 2.2, mon: true };
    }
    if (kind === 'room') return { pos: new V3(0.3, 1.52, 0.72), look: new V3(-0.34, 1.3, -1.4), fov: 32, via: new V3(0.24, 1.53, 1.12), plane: 'wall', dim: 0.9, blur: 0.6 };
    if (kind === 'paper') { const c = writerCenter(); return { pos: c.clone().add(new V3(-0.01, 0.34, 0.3)), look: c, fov: 30, via: null, plane: 'desk', dim: 1, blur: 0 }; }
    return { pos: new V3(...cfg.camera.pos), look: new V3(...cfg.camera.look), fov: cfg.camera.fov, via: null, plane: camState.plane || 'wall', dim: 1, blur: 0, back: true };
  }
  function startDolly(kind, ms = 6000) {
    if (dolly.anim) { const a = dolly.anim; dolly.anim = null; a.res({ name: 'dolly', kind: a.kind, done: false }); }
    const to = dollyTarget(kind);
    const from = { pos: camState.pos.clone(), look: camState.look.clone(), fov: camState.fov, dim: camState.dim ?? 1, blur: camState.blur || 0 };
    camState.shot = 'dolly'; camState.plane = to.plane; camState.panX = 0; camState.zoom = 1;
    if (to.mon) monitor3d.visible = true;
    if (to.back && from.pos.distanceTo(to.pos) < 1e-4) { setShot('stream'); return Promise.resolve({ name: 'dolly', kind, done: true }); }
    return new Promise((res) => { dolly.anim = { t: 0, dur: Math.max(0.001, ms / 1000), from, to, res, kind }; if (!(ms > 0)) stepDolly(1); });
  }
  function stepDolly(dt) {
    const a = dolly.anim; if (!a) return;
    a.t += dt; const u = clamp(a.t / a.dur, 0, 1), k = ease.sine(u);
    const { from, to } = a;
    if (to.via) { const b0 = from.pos, b1 = to.via, b2 = to.pos, m = 1 - k; camState.pos.set(m * m * b0.x + 2 * m * k * b1.x + k * k * b2.x, m * m * b0.y + 2 * m * k * b1.y + k * k * b2.y, m * m * b0.z + 2 * m * k * b1.z + k * k * b2.z); }
    else camState.pos.lerpVectors(from.pos, to.pos, k);
    camState.look.lerpVectors(from.look, to.look, ease.sine(Math.min(1, u * 1.15)));
    camState.fov = mixN(from.fov, to.fov, k); camState.dim = mixN(from.dim, to.dim, k); camState.blur = +mixN(from.blur, to.blur, k).toFixed(2);
    applyCamera();
    if (u >= 1) {
      dolly.anim = null; dolly.at = a.kind;
      if (to.back) { monitor3d.visible = false; camState.shot = 'stream'; resetStreamCam(); applyCamera(); }
      a.res({ name: 'dolly', kind: a.kind, done: true });
    }
  }
  const mixN = (a, b, k) => a + (b - a) * k;

  // ---------- figures: everyone still "watching" now has her shape ----------
  // slots: [x, z] on the floor (her feet are at y 0), tuned against room_night.jpg so each one stands in a dark
  // part of the room. Drawn furniture in front of them is reproduced as depth-only cut-outs.
  const FIG_SLOTS = {
    corner1: [-1.2, -1.3], corner_in: [-1.0, -1.32], window_l: [-1.0, -1.05], window_r: [-0.66, -1.18], curtain: [-0.42, -1.05],
    behind: [-0.24, -0.6], behind_r: [0.24, -0.66], chair_l: [-0.4, -0.86], chair_r: [0.4, -0.95],
    lamp: [0.56, -1.22], shelf: [0.86, -1.28], monitor: [1.02, -0.9], near: [-0.66, -0.5], back: [0.02, -1.3],
  };
  const FIG_PRESETS = {
    corner1: ['corner_in'], behind: ['behind'], // alone she stands a step in from the corner: all of her in frame (crowds keep corner1) near: ['near'], window: ['window_l', 'window_r'],
    few: ['corner1', 'behind', 'window_r'],
    crowd: ['corner1', 'window_l', 'window_r', 'curtain', 'chair_l', 'behind', 'behind_r', 'chair_r', 'lamp', 'shelf', 'monitor', 'near', 'back'],
  };
  const DRAWN_OCC = [
    // [x0, y0, x1, y1] in room px (1920x1080), corner radius
    { r: [667, 293, 1237, 873], round: 58 }, // chair back
    { r: [1204, 262, 1362, 420] }, { r: [1296, 400, 1336, 760] }, { r: [1250, 728, 1430, 792] }, // lamp shade, pole, base
    { r: [1484, 366, 1920, 650] }, { r: [1630, 630, 1780, 780] }, // monitor panel, stand
    { r: [1237, 745, 1920, 1080] }, // side desk return
    { r: [36, 712, 444, 1080], poly: [[36, 1080], [36, 890], [55, 830], [120, 718], [415, 716], [440, 770], [444, 1080]] }, // book stack (traced: a black figure behind it shows the cut-out's edge)
  ];
  function unprojectZ(u, v, z) {
    const p = new V3(u * 2 - 1, 1 - v * 2, 0.5).unproject(streamCam), o = streamCam.position, d = p.sub(o).normalize();
    return o.clone().add(d.multiplyScalar((z - o.z) / d.z));
  }
  function buildOccluders() {
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ colorWrite: false });
    const Z = -0.4;
    for (const { r: [x0, y0, x1, y1], round, poly } of DRAWN_OCC) {
      const pts = [];
      const add = (x, y) => pts.push(unprojectZ(x / 1920, y / 1080, Z));
      if (poly) poly.forEach(([x, y]) => add(x, y));
      else if (round) {
        add(x0, y1); add(x1, y1);
        for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; add(x1 - round + Math.sin(a) * round, y0 + round - Math.cos(a) * round); }
        for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; add(x0 + round - Math.cos(a) * round, y0 + round - Math.sin(a) * round); }
      } else { add(x0, y1); add(x1, y1); add(x1, y0); add(x0, y0); }
      const ctr = pts.reduce((s, p) => s.add(p), new V3()).multiplyScalar(1 / pts.length);
      const pos = [ctr.x, ctr.y, ctr.z, ...pts.flatMap((p) => [p.x, p.y, p.z])], idx = [];
      for (let i = 0; i < pts.length; i++) idx.push(0, 1 + i, 1 + ((i + 1) % pts.length));
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
      const m = new THREE.Mesh(geo, mat); m.renderOrder = -10; m.material.side = THREE.DoubleSide; g.add(m);
    }
    return g;
  }
  function figInit() {
    if (figs.geos) return;
    figs.geos = [rig.bakeStanding({ sockets: true }), rig.bakeStanding({ tilt: 0.34, sockets: true }), rig.bakeStanding({ nod: 0.18, tilt: -0.14, sockets: true })]; // (dark sockets: no eyes in them)
    figs.rimU = { value: new THREE.Color(0x2c3850) };
    // her: pale face, dark long hair, the grey T-shirt (vertex colours from the bake), smooth-shaded, dimmed to the room.
    // The lightning lights her from the window side (cold, hard; the face half in shadow), the catch-lights in her eyes
    // glint, and she breathes, barely: chest and head only, no sway.
    figs.U = { flashK: { value: 0 }, flashDir: { value: new V3() }, flashC: { value: new THREE.Color(0xdde6ff) }, glowC: { value: new THREE.Color(0x30363f) }, uT: { value: 0 } };
    figs.flash = 0; figs.force = null;
    figs.mat = new THREE.MeshLambertMaterial({ color: new THREE.Color(0x000000) });
    figs.mat.onBeforeCompile = (sh) => {
      sh.uniforms.rimC = figs.rimU; Object.assign(sh.uniforms, figs.U);
      sh.vertexShader = 'attribute float aGlow;\nvarying float vGlow;\nuniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        'vGlow = aGlow;',
        '#ifdef USE_INSTANCING',
        'float fph = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 1.7;',
        '#else',
        'float fph = 0.0;',
        '#endif',
        'float br = sin(uT * 1.3 + fph);',
        'float chest = smoothstep(0.98, 1.16, position.y) * (1.0 - smoothstep(1.3, 1.42, position.y));',
        'transformed += objectNormal * (chest * br * 0.0025);',
        'transformed.y += smoothstep(1.15, 1.4, position.y) * br * 0.0011;',
      ].join('\n'));
      sh.fragmentShader = 'uniform vec3 rimC;\nuniform float flashK;\nuniform vec3 flashDir;\nuniform vec3 flashC;\nuniform vec3 glowC;\nvarying float vGlow;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', [
        // owner (2026-12-09): a lit, clothed, eye-socketed figure fading in and out reads as comic (「就跟嘉豪一样」).
        // She is only ever seen in a lightning frame, as a black cut-out: no face, no sockets, no T-shirt colour;
        // only a thin cold rim on the edges that face the window catches the flash.
        'float rimK = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.2) * (0.35 + 0.65 * max(dot(normal, flashDir), 0.0));',
        'outgoingLight = rimC * rimK * flashK;',
        '#include <opaque_fragment>',
      ].join('\n'));
    };
    figs.groups = figs.geos.map((geo) => { const m = new THREE.InstancedMesh(geo, figs.mat, 16); m.count = 0; m.frustumCulled = false; scene.add(m); return m; });
    figs.occ = buildOccluders(); figs.occ.visible = false; scene.add(figs.occ);
  }
  // Lightning only (owner, 2026-12-09). figures(n, opts) arms them: between flashes they are not drawn at all; the
  // stage makes its own flash a moment later (crack in the same frame), and on every flash frame they show as black
  // silhouettes. After each flash, each one is either gone or one slot closer (random; never the same place twice);
  // while any remain, another flash comes in 2.4-4.2 s. figures(0) disarms. opts.next: 'gone' | 'closer' (dev stills).
  // (only slots clear of the drawn lamp / monitor / book stack: their depth cut-outs are rectangles, and against a
  // black silhouette on a lit frame a rectangle reads as a render bug)
  const FIG_CLOSER = { corner1: 'window_r', corner_in: 'window_r', window_l: 'curtain', window_r: 'curtain', curtain: 'chair_l', chair_l: 'behind',
    back: 'behind', chair_r: 'behind', lamp: 'behind', shelf: 'behind', monitor: 'behind', behind_r: 'behind', near: null, behind: null };
  const FIG_CLEAN = new Set(['corner1', 'corner_in', 'window_l', 'window_r', 'curtain', 'chair_l', 'behind', 'back']);
  function figFlashSoon(gen, ms) {
    clearTimeout(figs.flashTo);
    figs.flashTo = setTimeout(() => {
      if (figs.gen !== gen || !figs.list.length) return;
      if (figs.flashAt > figs.armAt) return;                                       // the caller made its own flash (lightningChair): that one was hers
      if (document.hidden || loop.manual) { figFlashSoon(gen, 1500); return; } // (a hidden tab: wait for the player; dev stills drive their own)
      api.lightning({ jolt: false, figOwn: true });                                // close strike: figSound puts the crack on the flash frame
    }, ms);
  }
  // the sound on a figure's flash frame: a close crack; when the room is hushed or the rain is off (no thunder then),
  // a floorboard in the player's own room instead (realroom, outside the silence gate)
  function figSound() {
    let st = {}; try { st = window.WW?.audio?.state?.() || {}; } catch (e) { /* ignore */ }
    if (st.cut === 'silence' || st.rain === false) { try { window.WW?.audio?.sfx?.('creak_real', { gain: -10 }); } catch (e) { /* ignore */ } return 'creak'; }
    emit('thunder', { delay: 0, crack: true }); return 'crack';
  }
  function figAfterFlash() {
    const nx = figs.next;
    figs.list = figs.list.filter((f) => {
      const to = FIG_CLOSER[f.name];
      const gone = nx === 'gone' || !to || (nx !== 'closer' && rng() < 0.5);
      if (gone) return false;
      const xz = FIG_SLOTS[to]; f.name = to; f.x = xz[0]; f.z = xz[1]; return true;
    });
    juEmit('figures', 'moved', { left: figs.list.map((f) => f.name) });
    if (figs.list.length) figFlashSoon(figs.gen, 2400 + rng() * 1800);
  }
  function setFigures(n, fo = {}) {
    figs.gen = (figs.gen || 0) + 1; clearTimeout(figs.flashTo);
    if (!(n > 0)) { const had = figs.armed; figs.armed = false; for (const g of figs.groups) g.count = 0; figs.list = []; if (figs.occ) figs.occ.visible = false; if (had) juEmit('figures', 'end', { preset: fo.preset || null }); return []; }
    figs.armed = true; figs.next = fo.next || null; figs.lit = false; figs.armAt = performance.now();
    queueMicrotask?.(() => juEmit('figures', 'start', { n, preset: fo.preset || null }));
    figInit();
    let slots = fo.slots || FIG_PRESETS[fo.preset] || (n <= 1 ? FIG_PRESETS.corner1 : n <= 3 ? FIG_PRESETS.few : FIG_PRESETS.crowd);
    if (!fo.slots) slots = slots.filter((x) => FIG_CLEAN.has(x)); // (see FIG_CLEAN) the crowd is the eight clean places
    slots = slots.slice(0, Math.min(16, n));
    if (!slots.length) return [];
    const R = makeRng(fo.seed ?? 868);
    figs.list = slots.map((s, i) => {
      const xz = Array.isArray(s) ? s : FIG_SLOTS[s] || FIG_SLOTS.corner1;
      return { name: Array.isArray(s) ? 'custom' : s, x: xz[0], z: xz[1], v: fo.variant ?? (i % 3), sc: (fo.scale ?? 1.1) * R.range(0.97, 1.04), ph: R() * 6.28, f: R.range(0.05, 0.1), a: fo.sway ?? 0 }; // standing perfectly still (the breath is in the shader)
    });
    figs.occ.visible = true; updateFigures(0);
    if (fo.flash !== false) figFlashSoon(figs.gen, fo.flashIn ?? (350 + rng() * 550));
    return figs.list.map((f) => f.name);
  }
  const _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _e4 = new THREE.Euler(), _s4 = new V3(), _p4 = new V3();
  // the window's lightning flicker (same curve as the rain layer), with a short afterglow
  function flashLevel() {
    let fl = 0; const t = rain.flashT;
    if (t >= 0) for (const [a, b, k] of rain.flashSeq || []) if (t >= a && t < b + 0.12) fl = Math.max(fl, t < b ? k : k * (1 - (t - b) / 0.12));
    return Math.max(fl, fxState.flashLight * 0.45);
  }
  function updateFigures(dt) {
    if (!figs.list.length) return;
    figs.t += dt;
    if (figs.U) {
      const f = figs.force ?? flashLevel();
      figs.flash = f;
      figs.U.flashK.value = figs.flash; figs.U.uT.value = figs.t;
      const lit = f > 0.08;
      for (const g of figs.groups) g.visible = lit;
      if (lit && !figs.lit) juEmit('figures', 'flash', { at: figs.list.map((fg) => fg.name) });
      if (!lit && figs.lit && figs.force == null) { figs.lit = false; figAfterFlash(); if (!figs.list.length) { for (const g of figs.groups) g.count = 0; return; } }
      figs.lit = lit;
      figs.U.flashDir.value.set(-0.86, 0.32, -0.28).normalize().transformDirection(camera.matrixWorldInverse); // from the window, left
    }
    const counts = figs.groups.map(() => 0), cam = streamCam.position;
    for (const f of figs.list) {
      const g = figs.groups[f.v % figs.groups.length], i = counts[f.v % figs.groups.length]++;
      const yaw = Math.atan2(cam.x - f.x, cam.z - f.z), sw = Math.sin(figs.t * 6.283 * f.f + f.ph) * f.a, sw2 = Math.sin(figs.t * 6.283 * f.f * 0.71 + f.ph * 1.7) * f.a * 0.6;
      _q4.setFromEuler(_e4.set(sw2, yaw, sw, 'YXZ')); _s4.setScalar(f.sc); _p4.set(f.x, 0, f.z);
      g.setMatrixAt(i, _m4.compose(_p4, _q4, _s4));
    }
    figs.groups.forEach((g, k) => { g.count = counts[k]; g.instanceMatrix.needsUpdate = true; });
  }

  // ---------- glitches (drawn over the composed frame) ----------
  const glitch = { list: [], comp: null, noise: null, shake: 0, skipped: 0 };
  const safe = () => !!(window.WW && window.WW.safeMode);
  function startGlitch(kind, ms) {
    const dur = Math.max(30, +ms || (kind === 'hiccup' ? 500 : 400));
    if (kind === 'hiccup') {
      loop.frozenUntil = performance.now() + dur; glitch.skipped = 0;
      return new Promise((res) => setTimeout(() => res({ name: 'glitch', kind, done: true }), dur + 40));
    }
    if (kind === 'shake' && safe()) return Promise.resolve({ name: 'glitch', kind, done: false, safe: true });
    return new Promise((res) => { glitch.list.push({ kind, t0: performance.now(), dur, res, seed: (rng() * 1e9) >>> 0, next: 0, bands: null }); });
  }
  function noiseTile() {
    if (glitch.noise) return glitch.noise;
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d'), d = c.createImageData(256, 256), R = makeRng(4242);
    for (let i = 0; i < d.data.length; i += 4) { const v = R() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    c.putImageData(d, 0, 0); glitch.noise = cv; return cv;
  }
  function drawGlitches(now) {
    const live = glitch.list.filter((g) => now < g.t0 + g.dur);
    for (const g of glitch.list) if (now >= g.t0 + g.dur) g.res({ name: 'glitch', kind: g.kind, done: true });
    glitch.list = live;
    const shake = live.some((g) => g.kind === 'shake') && !safe();
    if (shake) { const a = (4 + rng() * 9) * (frame.hh / 568); root.style.transform = `translate(${((rng() - 0.5) * 2 * a).toFixed(1)}px, ${((rng() - 0.5) * 1.4 * a).toFixed(1)}px)`; }
    else if (root.style.transform) root.style.transform = '';
    const post = live.filter((g) => g.kind !== 'shake');
    if (!post.length) { if (gfx.style.display !== 'none') gfx.style.display = 'none'; return; }
    const W = fx.width, H = fx.height;
    if (gfx.width !== W || gfx.height !== H) { gfx.width = W; gfx.height = H; }
    glitch.comp = glitch.comp || document.createElement('canvas');
    const comp = glitch.comp; if (comp.width !== W || comp.height !== H) { comp.width = W; comp.height = H; }
    const cc = comp.getContext('2d'); cc.setTransform(1, 0, 0, 1, 0, 0); cc.clearRect(0, 0, W, H); composeInto(cc, W, H, {});
    const c = gfxc; c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, W, H);
    c.drawImage(comp, 0, 0);
    const cur = () => { const t = glitch.tmp || (glitch.tmp = document.createElement('canvas')); if (t.width !== W || t.height !== H) { t.width = W; t.height = H; } const x = t.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(gfx, 0, 0); x.globalCompositeOperation = 'source-over'; return t; };
    for (const g of post) {
      const R = makeRng(g.seed + Math.floor((now - g.t0) / (safe() ? 160 : 45)));
      if (g.kind === 'scare') {
        // torn lines
        const n = 3 + Math.floor(R() * 4), src0 = cur();
        for (let i = 0; i < n; i++) { const y = R() * H, h = H * (0.015 + R() * 0.1), dx = (R() - 0.5) * W * (safe() ? 0.03 : 0.14); c.drawImage(src0, 0, y, W, h, dx, y, W, h); }
        if (!safe()) {
          // pixel smear: one column of pixels dragged sideways across a band
          const src1 = cur();
          for (let i = 0; i < 2; i++) { const y = R() * H * 0.9, h = H * (0.03 + R() * 0.12), x = R() * W, w = W * (0.15 + R() * 0.4); c.drawImage(src1, x, y, Math.max(1, W / 400), h, R() < 0.5 ? x : x - w, y, w, h); }
          // colour split
          const src2 = cur(), d = (5 + R() * 10) * (H / 568);
          const r = chromaLayer(src2, '#ff0000'), gb = chromaLayer(src2, '#00ffff', 1);
          c.clearRect(0, 0, W, H); c.globalCompositeOperation = 'lighter'; c.drawImage(r, -d, 0); c.drawImage(gb, d, (R() - 0.5) * d * 0.5); c.globalCompositeOperation = 'source-over';
        }
        // static
        const t = noiseTile(), sc = Math.max(1, Math.round(H / 400)), ox = Math.floor(R() * 256), oy = Math.floor(R() * 256);
        c.globalAlpha = safe() ? 0.1 : 0.22 + R() * 0.15; c.globalCompositeOperation = 'overlay';
        c.save(); c.scale(sc, sc); c.translate(-ox, -oy); c.fillStyle = c.createPattern(t, 'repeat'); c.fillRect(ox, oy, W / sc + 256, H / sc + 256); c.restore();
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      } else if (g.kind === 'tear') {
        const n = 2 + Math.floor(R() * 3);
        for (let i = 0; i < n; i++) { const y = R() * H, h = H * (0.02 + R() * 0.12), dx = (R() - 0.5) * W * 0.09; c.drawImage(comp, 0, y, W, h, dx, y, W, h); if (dx > 0) c.drawImage(comp, W - dx, y, dx, h, 0, y, dx, h); else c.drawImage(comp, 0, y, -dx, h, W + dx, y, -dx, h); }
      } else if (g.kind === 'chroma') {
        const d = (safe() ? 2 : 3 + R() * 6) * (H / 568);
        const r = chromaLayer(comp, '#ff0000'), gb = chromaLayer(comp, '#00ffff', 1);
        c.clearRect(0, 0, W, H); c.globalCompositeOperation = 'lighter'; c.drawImage(r, -d, 0); c.drawImage(gb, d, (R() - 0.5) * d * 0.4); c.globalCompositeOperation = 'source-over';
      } else if (g.kind === 'noise') {
        const t = noiseTile(); c.globalAlpha = safe() ? 0.1 : 0.16 + R() * 0.12; c.globalCompositeOperation = 'overlay';
        const ox = Math.floor(R() * 256), oy = Math.floor(R() * 256), sc = Math.max(1, Math.round(H / 400));
        c.save(); c.scale(sc, sc); c.translate(-ox, -oy); c.fillStyle = c.createPattern(t, 'repeat'); c.fillRect(ox, oy, W / sc + 256, H / sc + 256); c.restore();
        c.globalAlpha = 0.22; c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; for (let y = 0; y < H; y += 3 * sc) c.fillRect(0, y, W, sc);
        c.globalAlpha = 1;
      }
    }
    gfx.style.display = '';
  }
  const chromaCv = {};
  function chromaLayer(src, col, k = 0) {
    const cv = chromaCv[k] || (chromaCv[k] = document.createElement('canvas')); if (cv.width !== src.width || cv.height !== src.height) { cv.width = src.width; cv.height = src.height; }
    const c = cv.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, cv.width, cv.height); c.drawImage(src, 0, 0);
    c.globalCompositeOperation = 'multiply'; c.fillStyle = col; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'source-over'; return cv;
  }

  // ---------- keepFaceSize: shrink the player and the camera comes closer, her face keeps its pixel size ----------
  const faceKeep = { on: false, ref: 0, z: 1 };
  function updateFaceKeep() {
    if (!faceKeep.on) { faceKeep.z = 1; return; }
    // only the small window (scrolled away / docked) counts as shrunk; any other size (docked, web fullscreen, a full-screen
    // reveal, a window resize) is simply the size now and becomes the reference, so after an enlargement nothing stays zoomed
    const mini = window.WW?.ui?.mini, shrunk = mini?.isOn ? !!mini.isOn() : frame.hh < faceKeep.ref * 0.8;
    if (!shrunk || !faceKeep.ref) faceKeep.ref = frame.hh;
    faceKeep.z = shrunk ? clamp(faceKeep.ref / Math.max(1, frame.hh), 1, 3.2) : 1;
    if (camState.shot === 'stream') {
      camState.zoom = faceKeep.z;
      const h = rig.nb('head').getWorldPosition(new V3()).add(new V3(0, 0.04, 0)).project(streamCam);
      camState.zoomAt = [clamp((h.x + 1) / 2, 0.2, 0.8), clamp((1 - h.y) / 2, 0.2, 0.75)];
    }
  }

  // ---------- picture-in-picture: hidden page, she looks out of the corner of your screen ----------
  // ---------- 一二三木头人: absence, the frozen body whose eyes follow your cursor, looks past you ----------
  const absent = { on: false, fade: null };
  const pointer = { x: 0, y: 0, seen: false };
  const onPtr = (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.seen = true; };
  window.addEventListener('pointermove', onPtr, { passive: true });
  function pointerClient() {
    const w = window.WW && window.WW.pointer;
    if (w && Number.isFinite(w.x) && Number.isFinite(w.y)) return { x: w.x, y: w.y, seen: true };
    return pointer;
  }
  // the cursor as something on the glass in front of her: over her face = the lens, off to the side = off the lens
  function pointerTarget() {
    const p = pointerClient(); if (!p.seen) return camera.position.clone();
    const r = host.getBoundingClientRect(), e = eyesMid(), q = e.clone().project(camera);
    const ex = r.left + ((q.x + 1) / 2) * r.width, ey = r.top + ((1 - q.y) / 2) * r.height;
    const dx = clamp((p.x - ex) / Math.max(1, r.width), -1.2, 1.2), dy = clamp((p.y - ey) / Math.max(1, r.height), -1.2, 1.2);
    const right = new V3().setFromMatrixColumn(camera.matrixWorld, 0), up = new V3().setFromMatrixColumn(camera.matrixWorld, 1);
    const dist = camera.position.distanceTo(e);
    // gains kept modest: past ~10 degrees up the iris slides under the toon upper lid
    return camera.position.clone().addScaledVector(right, dx * dist * 0.8).addScaledVector(up, -dy * dist * (dy < 0 ? 0.32 : 0.5));
  }
  // a spot on the glass (the viewer's screen) as a point to look at: a CSS selector / element (its centre), or
  // {x, y} in #player-normalized coords. Same mapping as pointerTarget (the offset from her eyes on screen, scaled
  // by her distance to the lens), a bit wider sideways so the head turn reads. Fixed at the moment she looks.
  function glassPoint(target) {
    const hr = host.getBoundingClientRect(); let cx, cy;
    if (typeof target === 'string' || (typeof Element !== 'undefined' && target instanceof Element)) {
      const el = typeof target === 'string' ? document.querySelector(target) : target; if (!el) return null;
      const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    } else if (target && typeof target.x === 'number') {
      const pr = (document.getElementById('player') || host).getBoundingClientRect(); cx = pr.left + target.x * pr.width; cy = pr.top + (target.y ?? 0.5) * pr.height;
    } else return null;
    const e = eyesMid(), q = e.clone().project(camera);
    const ex = hr.left + ((q.x + 1) / 2) * hr.width, ey = hr.top + ((1 - q.y) / 2) * hr.height;
    const dx = clamp((cx - ex) / Math.max(1, hr.width), -1, 1), dy = clamp((cy - ey) / Math.max(1, hr.height), -1, 1);
    const right = new V3().setFromMatrixColumn(camera.matrixWorld, 0), up = new V3().setFromMatrixColumn(camera.matrixWorld, 1);
    const dist = camera.position.distanceTo(e);
    const point = camera.position.clone().addScaledVector(right, dx * dist * 1.7).addScaledVector(up, -dy * dist * (dy < 0 ? 0.34 : 0.5));
    return { point, side: dx < 0 ? -1 : 1 };
  }
  // just past the lens, over the viewer's shoulder: someone standing behind them
  function pastTarget(side) {
    const right = new V3().setFromMatrixColumn(camera.matrixWorld, 0), up = new V3().setFromMatrixColumn(camera.matrixWorld, 1), back = new V3().setFromMatrixColumn(camera.matrixWorld, 2);
    const sx = side === 'l' ? -1 : 1; // the viewer's left / right as they see it
    return camera.position.clone().addScaledVector(back, 0.75).addScaledVector(right, sx * 0.42).addScaledVector(up, 0.2);
  }
  function setAbsent(on) {
    absent.on = !!on;
    rig.vrm.scene.visible = loop.visible && !absent.on;
    rig.pen.visible = loop.visible;
    gl.style.opacity = '';
  }
  // ---------- uncanny(): she was normal, then something is off. Every change is a cut, never a fade ----------
  const UNC = ['misalign', 'wide', 'nostare', 'lag', 'claw', 'smile', 'neck', 'breath'];
  const unc = { level: 0, spikeUntil: 0, on: {}, t: {} };
  function uncSet(fx, on) {
    if (!!unc.on[fx] === !!on) return; unc.on[fx] = !!on; const U = rig.unc;
    switch (fx) {
      case 'misalign': { const d = rng() < 0.5 ? 1 : -1; U.eyeOff = on ? [0, 0, 0.075 * d, 0.035] : [0, 0, 0, 0]; break; }
      case 'wide': rig.setMorph('Fcl_EYE_Surprised', on ? 0.28 : 0); break;
      case 'nostare': U.noBlink = on; break;
      case 'lag': U.lag = on ? 0.38 : 0; break;
      case 'claw': U.claw = on ? 1 : 0; U.wrong = on && rng() < 0.6; break;
      case 'smile': rig.setMorph('Fcl_MTH_Fun', on ? 0.5 : 0); break;
      case 'neck': U.neck = on ? (rng() < 0.5 ? -1 : 1) * (0.08 + rng() * 0.05) : 0; break;
      case 'breath': U.noBreath = on; break;
    }
  }
  function uncStep(dt) {
    const spike = performance.now() < unc.spikeUntil, L = spike ? 1 : unc.level;
    if (spike) { for (const fx of UNC) uncSet(fx, true); return; }
    if (L <= 0) { for (const fx of UNC) uncSet(fx, false); return; }
    for (const fx of UNC) {
      unc.t[fx] = (unc.t[fx] ?? rng() * 6 / L) - dt;
      if (unc.t[fx] > 0) continue;
      if (unc.on[fx]) { uncSet(fx, false); unc.t[fx] = (3 + rng() * 10) * (1.7 - L); }
      else if (rng() < 0.35 + 0.65 * L) { uncSet(fx, true); unc.t[fx] = (2.5 + rng() * 6) * (0.5 + L); }
      else unc.t[fx] = 1 + rng() * 4;
    }
  }
  const pip = { on: false, timer: 0, active: false };
  function pipUpdate() {
    const want = pip.on && document.hidden;
    if (want && !pip.active) {
      pip.active = true;
      const off = new V3(-0.42, 0.26, 0); // the viewer's face is up and to the left of a corner PiP window
      perf.gaze(() => camera.position.clone().add(off), { hold: -1, blink: true, follow: 0.7 });
      perf.typing(false);
      clearInterval(pip.timer); let last = performance.now();
      pip.timer = setInterval(() => { const n = performance.now(); const d = Math.min((n - last) / 1000, 1 / 10); last = n; if (document.hidden) { step(d * loop.speed); render(); } }, 50);
    } else if (!want && pip.active) {
      pip.active = false; clearInterval(pip.timer); perf.gaze(null);
    }
  }

  // ---------- §6.3 她知道你在干什么 (no sound from here; the director gates through WW.director.aware) ----------
  // #2: one more render per drawn frame with her (and what she holds) out of it, put straight back
  function splitRender() {
    const v = rig.vrm.scene.visible, pen = rig.pen.position.clone(), penQ = rig.pen.quaternion.clone(), mugP = rig.mug.position.clone(), mugQ = rig.mug.quaternion.clone();
    const ph = rig.phone, phv = ph?.visible;
    rig.vrm.scene.visible = false; rig.pen.position.copy(rig.penRest.pos); rig.pen.quaternion.copy(rig.penRest.q); rig.mug.position.copy(rig.mugRest.pos); rig.mug.quaternion.copy(rig.mugRest.q);
    if (ph && (rig._pm || 0) > 0.01) ph.visible = false;
    try { render(); } finally { rig.vrm.scene.visible = v; rig.pen.position.copy(pen); rig.pen.quaternion.copy(penQ); rig.mug.position.copy(mugP); rig.mug.quaternion.copy(mugQ); if (ph) ph.visible = phv; }
  }
  // #1 / #6: for one picture, her face dead on the lens, the head a little lowered so she looks up from under her brows;
  // blank (flat brows, mouth closed and slack); her light cold and dim, the lamp off her face; the photo eyes
  // (eye_stare_small) painted over her shut drawn ones when they come out at least ~7 px wide in the picture, else
  // pinned pupils, no catch-light. Everything put back after. Doubted at a glance, wrong on a second look.
  const STARE_SNAP_FACE = { Fcl_EYE_Spread: 0.3, Fcl_EYE_Surprised: 0.22, Fcl_EYE_HighlightHide: 1, Fcl_MTH_Sorrow: 0.3, Fcl_MTH_Down: 0.1, Fcl_BRW_Angry: 0.1 };
  // the same blank stare, live (PiP's feed while splitHer is on, §6.3 #2): the face preset, pinned pupils with no
  // catch-light, cold dim light on her, no blink; the head dead on the lens and a little lowered, the eyes up at it
  // from under the brows; the pen stops. Everything put back when it goes off.
  const bst = { on: false, keep: null, g: null };
  function blankStare(on, bo2 = {}) {
    if (!!on === bst.on) return bst.on;
    if (on) {
      const K = bst.keep = { warp: rig._irisArgs ? [...rig._irisArgs] : null, dim: [dimState.k ?? 1, dimState.per || null], cold: lstate.coldHer || 0, mk: {}, light: bo2.light !== false }; bst.still = bo2.still !== false;
      for (const k in STARE_SNAP_FACE) { K.mk[k] = rig.morphX?.[k] || 0; rig.setMorph(k, STARE_SNAP_FACE[k] * (safe() && /EYE_(Spread|Surprised)/.test(k) ? 0.5 : 1)); }
      if (!safe()) { rig.setIrisWarp(null); rig.setIrisWarp(0.62, 0, 0.3, 'cut'); }
      if (K.light) { lstate.coldHer = 1; applyLights(); herDim(K.dim[0] * 0.55, (n) => (/HAIR|Hair/.test(n) ? 0.85 : 1)); }
      if (bo2.seat !== false && !perf.special && !rig.frozen) {
        for (const l of ['head', 'body']) if (perf.layers[l] && perf.layers[l].name !== 'write') perf._stop(l, false); // (chin_rest_read is a base too: out of it)
        perf.softUntil = 0; perf.typing?.(false); perf._fillBase(perf.P); rig.snapAll(perf.P); rig.resetPhysics?.();
        rig.blink.t = -1; rig.blink.wL = rig.blink.wR = 0;
      }
      if (bo2.cam !== false) {
        const up = new V3(), low = bo2.lower ?? 0.2;
        perf.gaze(() => { up.setFromMatrixColumn(camera.matrixWorld, 1); return camera.position.clone().addScaledVector(up, -camera.position.distanceTo(eyesMid()) * low); }, { hold: -1, blink: false, follow: 1, square: true });
        if (perf.gazeOv) { perf.gazeOv.cam = true; perf.gazeOv.snap = 8; } bst.g = perf.gazeOv; rig.eyeOv = camera.position; // (the eyes on the lens itself; already there on the next frame)
      }
      bst.on = true;
    } else {
      const K = bst.keep; bst.keep = null; bst.on = false;
      for (const k in K.mk) rig.setMorph(k, K.mk[k]);
      if (!safe()) { rig.setIrisWarp(null); if (K.warp) rig.setIrisWarp(...K.warp); }
      if (K.light) { lstate.coldHer = K.cold; applyLights(); herDim(K.dim[0], K.dim[1]); }
      if (rig.eyeOv === camera.position) rig.eyeOv = null;
      if (bst.g && perf.gazeOv === bst.g) perf.gaze(null); bst.g = null;
    }
    syncPaused(); emit('blank_stare', { on: bst.on }); return bst.on;
  }
  function teyePaint(c, kx, ky, P, size = teye.size ?? 1) {
    const pL = curProj(rig.eyeWorld('left')), pR = curProj(rig.eyeWorld('right'));
    const A = pL[0] <= pR[0] ? pL : pR, Bq = A === pL ? pR : pL;
    const dx = (Bq[0] - A[0]) * kx, dy = (Bq[1] - A[1]) * ky, iod = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), sc = (iod * 0.74 * size) / P.boxW;
    for (const q of [pL, pR]) {
      const mir = ((q === A) ? P.noseLeft : !P.noseLeft) ? -1 : 1;
      c.setTransform(1, 0, 0, 1, 0, 0); c.translate(q[0] * kx, q[1] * ky); c.rotate(ang); c.scale(sc * mir, sc); c.drawImage(P.im, -P.ic[0], -P.ic[1]);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  function poseStare(sopt = {}, W = gl.width, Hh = gl.height) {
    const em = rig.vrm.expressionManager, names = ['neck', 'head', 'leftEye', 'rightEye'];
    const saved = names.map((n) => rig.nb(n).quaternion.clone()), bl = [em?.getValue?.('blinkLeft') ?? 0, em?.getValue?.('blinkRight') ?? 0];
    const cam = camera.position.clone(), low = sopt.lower ?? 0.13;
    rig.nb('neck').quaternion.identity(); rig.nb('head').quaternion.identity(); rig.root.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) { const a = rig._headAngles(cam, 1); rig._setHead(a.x + low, a.y, 0); rig.root.updateMatrixWorld(true); }
    const hq = rig.nb('head').getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const k of ['leftEye', 'rightEye']) {
      const b = rig.nb(k), d = cam.clone().sub(b.getWorldPosition(new V3())).applyQuaternion(hq);
      b.quaternion.setFromEuler(new THREE.Euler(-clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.22, 0.22), clamp(Math.atan2(d.x, d.z), -0.3, 0.3), 0, 'YXZ'));
    }
    rig.root.updateMatrixWorld(true); rig.vrm.humanoid?.update?.();
    const blank = sopt.blank !== false && !safe();
    // photo eyes if they read at this size
    const pl = curProj(rig.eyeWorld('left')), pr = curProj(rig.eyeWorld('right')), eyeW = Math.hypot((pl[0] - pr[0]) * W / gl.width, (pl[1] - pr[1]) * Hh / gl.height) * 0.85;
    const P = blank && sopt.realEyes !== false && eyeW >= (sopt.realEyesMin ?? 16) ? teye.plates?.eye_stare : null; // (smaller: they read as rings; pinned pupils there) if (blank && !teye.plates) teyePlate();
    const mk = {}, face = blank ? { ...STARE_SNAP_FACE, ...(P ? { Fcl_EYE_Close: 1, Fcl_EYE_Spread: 0, Fcl_EYE_Surprised: 0 } : {}) } : {};
    for (const k in face) { mk[k] = rig.morphX?.[k] || 0; rig.setMorph(k, face[k]); }
    const warp = rig._irisArgs ? [...rig._irisArgs] : null;
    if (blank && !P) rig.setIrisWarp(0.62, 0, 0.3, 'cut');
    const dim = [dimState.k ?? 1, dimState.per || null], cold = lstate.coldHer || 0;
    if (blank) { lstate.coldHer = 1; applyLights(); herDim((dim[0]) * 0.55, (n) => (/HAIR|Hair/.test(n) ? 0.85 : 1)); }
    em?.setValue?.('blinkLeft', 0); em?.setValue?.('blinkRight', 0); em?.update?.(); rig._applyMorphs();
    const undo = () => {
      names.forEach((n, i) => rig.nb(n).quaternion.copy(saved[i])); rig.root.updateMatrixWorld(true); rig.vrm.humanoid?.update?.();
      for (const k in mk) rig.setMorph(k, mk[k]);
      if (blank && !P) { rig.setIrisWarp(null); if (warp) rig.setIrisWarp(...warp); }
      if (blank) { lstate.coldHer = cold; applyLights(); herDim(dim[0], dim[1]); }
      em?.setValue?.('blinkLeft', bl[0]); em?.setValue?.('blinkRight', bl[1]); em?.update?.(); rig._applyMorphs();
    };
    undo.paint = P ? (c) => { c.save(); c.filter = 'saturate(0.55) brightness(1.04)'; teyePaint(c, W / gl.width, Hh / gl.height, P, 0.88); c.restore(); } : null; // a touch small, the white white: doubted at a glance
    return undo;
  }
  // #4: the cursor rests on her 3 s (and the director says yes): her eyes alone follow it; it leaves: they hold that
  // spot a few seconds, then go back. The head does what it was doing.
  function herHit(x, y) {
    const hr = hostRect(); if (x < hr.left || x > hr.right || y < hr.top || y > hr.bottom) return false;
    const P = (w) => { const q = w.project(camera); return [hr.left + ((q.x + 1) / 2) * hr.width, hr.top + ((1 - q.y) / 2) * hr.height]; };
    const hd = P(rig.nb('head').getWorldPosition(new V3()).add(new V3(0, 0.13, 0))), hp = P(rig.nb('hips').getWorldPosition(new V3()));
    const sl = P(rig.nb('leftUpperArm').getWorldPosition(new V3())), sr = P(rig.nb('rightUpperArm').getWorldPosition(new V3()));
    const w = Math.max(8, Math.abs(sl[0] - sr[0])), l = Math.min(sl[0], sr[0], hd[0]) - w * 0.3, r = Math.max(sl[0], sr[0], hd[0]) + w * 0.3;
    return x >= l && x <= r && y >= hd[1] && y <= Math.max(hp[1], sl[1] + w);
  }
  function faceDir() { // {down: face lowered (writing) so the eyes can't be seen, away: turned aside}
    const head = rig.nb('head'), fwd = new V3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion())), to = camera.position.clone().sub(head.getWorldPosition(new V3())).normalize();
    const yaw = Math.abs(Math.atan2(fwd.x, fwd.z) - Math.atan2(to.x, to.z));
    return { down: fwd.dot(to) < 0.82, away: Math.min(yaw, Math.PI * 2 - yaw) > 0.55 };
  }
  function efOff(why = '') {
    ef.why = why; ef.on = false; if (ef.blank) { ef.blank = false; blankStare(false); } ef.t = 0; ef.asked = true; ef.until = 0; if (rig.eyeOv !== camera.position) rig.eyeOv = null; ef.lift = false; syncPaused();
    if (ef.g && perf.gazeOv === ef.g) perf.gaze(null); ef.g = null; emit('eye_follow', { on: false, why });
  }
  function efStep(dt) {
    if (o.mode === 'vod' || !ef.enabled) { if (ef.on) efOff(); return; }
    const p = pointerClient(), now = performance.now();
    const busy = document.hidden || pka.on || split.on || (bst.on && !ef.blank) || !!bfz.h || bo.on || apr.on || absent.on || scare.on || rig.frozen || perf.bodyFrozen || camState.shot !== 'stream' || !rig.vrm.scene.visible || directed();
    const over = !busy && p.seen && herHit(p.x, p.y);
    if (ef.on) {
      if (busy) { efOff('busy'); return; }
      if (over) { ef.until = 0; (rig.eyeOv ||= new V3()).copy(pointerTarget()); }
      else if (!ef.until) ef.until = now + 3500 + rng() * 2000;
      else if (now > ef.until) efOff('left');
      return;
    }
    if (!over) { ef.t = 0; ef.asked = false; return; }
    if (perf.special || faceDir().away) return; // a clip, or turned aside: wait (the eyes alone would not show)
    ef.t += dt;
    if (ef.t < 3 || ef.asked) return;
    ef.asked = true;
    const A = aware(); if (!A?.may || !A.may(4)) return;
    ef.on = true; ef.until = 0; A.did?.(4); rig.eyeOv = pointerTarget();
    // she goes still (the pen stops, the head holds where it is); writing, her face down at the page, she first lifts
    // it a little, once, so the eyes can be seen
    ef.lift = true; const down = faceDir().down;
    if (down) api.gaze('camera', { hold: -1, blink: true, follow: 0.42, slow: 0.22 });
    else perf.gaze(rig.s.gazeHead.x.clone(), { hold: -1, blink: true, follow: perf.P.headFollow ?? 0.6, slow: 0.3 });
    ef.g = perf.gazeOv; ef.blank = !bst.on && blankStare(true, { cam: false, seat: false, still: false, light: false }); syncPaused();
    emit('eye_follow', { on: true, lift: down });
  }
  // #3: the page scrolled so only the top of the player shows: she comes down to the cut and half her face looks out
  // over it, following it as you scroll; you scroll back up: she is in her chair (a hard cut, while the picture moves)
  function sflHidden() {
    const pr = (document.getElementById('player') || host).getBoundingClientRect(), vh = window.innerHeight;
    if (sfl.cut === 'top') return { l: pr.left, t: pr.top, r: pr.right, b: Math.max(pr.top + 2, 0), units: 'px' };
    return { l: pr.left, t: Math.min(vh, pr.bottom - 2), r: pr.right, b: pr.bottom, units: 'px' };
  }
  const sflSide = () => (sfl.cut === 'top' ? 'bottom' : 'top');
  const sflCut = (c) => c === 'bottom' || c === 'top';
  function sflEnd() { clearTimeout(sfl.reT); clearTimeout(sfl.wait); sfl.on = false; if (pka.on && pka.src === 'scroll-follow') pkaBack(true, true); }
  function sflStart() {
    if (!sfl.enabled || sfl.on || !sflCut(sfl.cut) || sfl.frac < 0.2 || sfl.frac > 0.68 || document.hidden || pka.on || pkaBusy() || split.on || bfz.h) return;
    const A = aware(); if (!A?.may || !A.may(3)) return;
    sfl.sgn = rng() < 0.5 ? -1 : 1; sfl.last = performance.now(); sfl.cut0 = sfl.cut;
    peekAround(sflHidden(), { face: { ...STARE_SNAP_FACE, Fcl_MTH_A: 0.04 }, warp: [0.62, 0, 0.3, 'cut'], cold: true, dim: 0.55, side: sflSide(), ms: 1000, stop: 0.75, tilt: 0.18, rollSign: sfl.sgn, drift: false, source: 'scroll-follow', silent: true });
    if (pka.on && pka.src === 'scroll-follow') { sfl.on = true; A.did?.(3); emit('scroll_follow', { on: true }); }
  }
  function sflRe() {
    clearTimeout(sfl.reT);
    const go = () => { if (!sfl.on || !pka.on || pka.src !== 'scroll-follow') return; sfl.last = performance.now(); peekAround(sflHidden(), { side: sflSide(), ms: 240, stop: 0, tilt: 0.18, rollSign: sfl.sgn, drift: false, source: 'scroll-follow', silent: true, retarget: true }); };
    const wait = 140 - (performance.now() - sfl.last); if (wait <= 0) go(); else sfl.reT = setTimeout(go, wait);
  }
  function sflEv(ev = {}) {
    if (o.mode === 'vod' || !sfl.enabled) return;
    const f = +ev.frac; if (!Number.isFinite(f)) return;
    sfl.frac = f; sfl.cut = ev.cut || null;
    if (sfl.on) {
      if (!pka.on || pka.src !== 'scroll-follow') sfl.on = false;
      else if (sfl.cut !== sfl.cut0 || f > 0.72 || f < 0.1 || document.hidden) { sflEnd(); emit('scroll_follow', { on: false }); return; }
      else { sflRe(); return; }
    }
    clearTimeout(sfl.wait);
    if (sflCut(sfl.cut) && f >= 0.2 && f <= 0.68) sfl.wait = setTimeout(sflStart, 700);
  }
  const offVis = window.WW?.bus?.on?.('ui:playerVisible', (e) => { try { sflEv(e); } catch (err) { console.error('[stage] scrollFollow', err); } });

  // ---------- breakout: she leaves the video and is on the page itself ----------
  // A second transparent WebGL canvas, fixed over the whole viewport, renders only her (layer 2; the lights are
  // on layer 3 too). While she is out, the stream camera can't see her: the video shows the empty chair.
  const LAYER_HER = 2, LAYER_LIGHT = 3;
  for (const l of Object.values(L)) l.layers.enable(LAYER_LIGHT);
  const bo = { handAdj: new V3(), on: false, mode: 'none', r2: null, cv: null, cam: new THREE.PerspectiveCamera(28, 1, 0.02, 30), opts: {}, t: 0, phase: 'in', res: null, endT: 0, size: [0, 0], gazeW: null, side: 'R', edge: 'top', fail: false };
  bo.cam.layers.set(LAYER_HER); bo.cam.layers.enable(LAYER_LIGHT);
  function boEnsure() {
    if (bo.r2) return true; if (bo.fail) return false;
    try {
      const cv = document.createElement('canvas');
      Object.assign(cv.style, { position: 'fixed', left: '0', top: '0', width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: '2147483000', display: 'none' });
      cv.setAttribute('aria-hidden', 'true');
      document.body.appendChild(cv);
      const r2 = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'default' });
      r2.setClearColor(0x000000, 0); r2.outputColorSpace = THREE.SRGBColorSpace;
      bo.r2 = r2; bo.cv = cv; boUnderLight(); return true;
    } catch (e) { console.warn('[stage] breakout overlay unavailable', e); bo.fail = true; return false; }
  }
  function herOnLayer(overlay) { rig.vrm.scene.traverse((o) => { o.layers.set(overlay ? LAYER_HER : 0); }); }
  const elRect = (r) => { if (!r) return null; if (typeof r === 'string') { const el = document.querySelector(r); return el ? el.getBoundingClientRect() : null; } if (r.getBoundingClientRect) return r.getBoundingClientRect(); return { left: r.left ?? r.x, top: r.top ?? r.y, width: r.width, height: r.height, right: (r.left ?? r.x) + r.width, bottom: (r.top ?? r.y) + r.height }; };
  const bv = (n) => rig.nb(n).getWorldPosition(new V3());
  // a client-space point as something she can look at: on the ray through the overlay camera, near the glass
  function boClientToWorld(x, y) {
    const W = innerWidth, H = innerHeight; const v = new V3((x / W) * 2 - 1, 1 - (y / H) * 2, 0.5).unproject(bo.cam);
    const d = v.sub(bo.cam.position).normalize(); const fc = eyesMid();
    return bo.cam.position.clone().add(d.multiplyScalar(bo.cam.position.distanceTo(fc) * 0.25));
  }
  const boEdgeHand = () => (bo.mode === 'lean' && bo.edge !== 'top' ? (bo.edge === 'right' ? 'R' : 'L') : bo.side);
  function boFill(P) {
    const m = bo.mode;
    P.hip.set(0, 0, 0); P.lean.set(0.06, 0, 0); P.head.set(0, 0, 0);
    P.fixate = 'lock'; P.blink = false; P.still = 1; P.noise = 0; P.breath = 0.15; P.penHeld = 0; P.mugHeld = 0; P.page = -1; P.eyesWide = m !== 'lunge';
    P.gaze.copy(bo.gazeW || camera.position); P.headFollow = m === 'lean' ? 0.12 : 0.35; // a lean looks with the eyes, the head stays up
    handHang(P.R, 'R', new V3(-0.17, 0.83, 0.06)); handHang(P.L, 'L', new V3(0.17, 0.83, 0.06));
    Object.assign(P.hl, { body: 0.03, head: 0.04, gazeHead: 0.05, hand: 0.03, pole: 0.05 });
    if (m === 'volume') {
      const v = bo.opts.sample();
      P.hip.set(0, 0.19 * v.stand - 0.08 * v.lean, -0.045 * v.lean - 0.035 * v.seatFold);
      P.lean.set((0.12 + 0.08 * v.stand + 0.18 * v.load + 0.19 * v.seatFold) * (1 - v.lean) + 1.05 * v.lean, -0.15 * v.lean, 0.44 * v.lean);
      P.shL.set(-0.04 * v.stand - 0.07 * v.lean + 0.045 * v.load * v.brace, 0.13 + 0.09 * v.load);
      P.shR.set(-0.12 * v.lean, 0.37 * v.reach);
      P.head.set(0.03 * v.lean, 0, 0.05 * v.lean);
      P.blink = true;
      P.still = 0.45;
      P.headFollow = 0.52;
      const top = cfg.desk.top;
      const armHeight = 0.84 + 0.11 * v.stand;
      const left = new V3(0.21, armHeight, -0.09);
      const right = new V3(-0.21, armHeight, -0.09);
      handHang(P.L, 'L', left);
      handHang(P.R, 'R', right);

      const support = P.L;
      if (v.brace > 0) {
        const planted = new V3(0.22, top + 0.034, 0.31);
        const above = new V3(0.23, top + 0.15, 0.17);
        support.pos.lerp(above, ease.io(clamp(v.brace * 1.7, 0, 1)));
        support.pos.lerp(planted, ease.io(clamp((v.brace - 0.62) / 0.38, 0, 1)));
        support.d1.lerp(new V3(0.10, -0.05, 1), v.brace).normalize();
        support.d2.lerp(new V3(0, -1, 0), v.brace).normalize();
        support.pole.lerp(new V3(0.74, -0.36, -0.48), v.brace);
        if (v.brace > 0.72) support.eff = 'palm';
        support.grip2 = 'flat'; support.gmix = v.brace;
      }
      support.hl = 0.030;

      const hand = P.R;
      if (bo.reachW && v.reach > 0) {
        const raised = new V3(-0.27, top + 0.18, 0.11);
        const overDesk = new V3(-0.33, top + 0.19, 0.41);
        hand.pos.lerp(raised, ease.io(clamp(v.reach / 0.30, 0, 1)));
        hand.pos.lerp(overDesk, ease.io(clamp((v.reach - 0.26) / 0.44, 0, 1)));
        hand.pos.lerp(bo.reachW, ease.io(clamp((v.reach - 0.64) / 0.36, 0, 1)));
        const turn = ease.io(clamp((v.reach - 0.45) / 0.53, 0, 1));
        hand.d1.lerp(new V3(-0.46, -0.64, 0.62), turn).normalize();
        hand.d2.lerp(new V3(-0.16, -0.63, -0.77), turn).normalize();
        hand.pole.lerp(new V3(-0.72, -0.40, -0.12), v.reach);
        if (turn > 0.65) hand.eff = 'volumeGrip';
        hand.grip2 = 'pinch'; hand.gmix = v.grip;
      }
      hand.hl = 0.036;
    } else if (m === 'lean') {
      // she is behind the page and holds the player's edge: the back of the fingers toward you, curled round the border
      const hd = bv('head'), ey = eyesMid();
      if (bo.edge === 'top') {
        const sx = bo.side === 'R' ? -1 : 1, h = P[bo.side];
        P.lean.x = 0.1; P.head.set(0.05, 0, -sx * 0.1);
        h.pos.set(hd.x + sx * 0.14, ey.y + 0.015, hd.z + 0.15).add(bo.handAdj); h.eff = 'palm'; h.a1 = 'f'; h.d1.set(-sx * 0.12, -1, 0.15).normalize(); h.a2 = 'p'; h.d2.set(0, 0.1, -1).normalize(); h.pole.set(sx * 0.9, -0.5, -0.3); h.grip = 'hook';
      } else {
        // the edge is on the side she leans away from: for the right edge that is her right hand (your left)
        const out = bo.edge === 'right' ? 1 : -1, h = P[boEdgeHand()];
        P.lean.x = 0.08; P.head.set(0.03, 0, 0);
        // beside and above her face, as on a door frame: knuckles on the border, curled fingers over the player
        h.pos.set(hd.x - out * 0.13, ey.y + 0.1, hd.z + 0.1).add(bo.handAdj); h.eff = 'palm'; h.a1 = 'f'; h.d1.set(-out, -0.25, 0.05).normalize(); h.a2 = 'p'; h.d2.set(0, -0.1, -1).normalize(); h.pole.set(-out * 0.85, -0.45, -0.3); h.grip = 'hook';
      }
    } else if (m === 'peek') {
      P.lean.x = 0.08; P.head.set(0.08, 0, 0);
    } else if (m === 'lunge') {
      P.lean.x = 0.02; P.head.set(-0.04, 0, 0); P.headFollow = 0.9;
    }
  }
  // place the overlay camera: anchor world point A lands on client (sx, sy) at pxPerM scale
  function boCamera(A, sxy, pxPerM, faceC, rollDeg = 0) {
    const W = innerWidth, H = innerHeight, cam = bo.cam;
    cam.aspect = W / H; cam.clearViewOffset();
    const focal = (H / 2) / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), d = focal / pxPerM;
    const rr = THREE.MathUtils.degToRad(rollDeg); cam.up.set(-Math.sin(rr), Math.cos(rr), 0); // + = her top towards your right
    cam.position.set(faceC.x, faceC.y, faceC.z + d); cam.lookAt(faceC.x, faceC.y, faceC.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const p = A.clone().project(cam), ax = ((p.x + 1) / 2) * W, ay = ((1 - p.y) / 2) * H;
    cam.setViewOffset(W, H, ax - sxy[0], ay - sxy[1], W, H); cam.updateProjectionMatrix();
  }
  // only a band beside the edge shows (the rest of her is behind the page), plus a notch for the hand on the edge
  function bandClip(band, hb, edge, e) {
    bo.lay = { band, hb: hb || null, edge, e };
    const [[x0, y0], [x1, y1]] = band; let pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    if (hb) {
      const pad = 5, a0 = hb.x0 - pad, a1 = hb.x1 + pad, b0 = hb.y0 - pad, b1 = hb.y1 + pad;
      if (edge === 'top') pts = [[x0, y0], [x1, y0], [x1, e], [a1, e], [a1, Math.max(e, b1)], [a0, Math.max(e, b1)], [a0, e], [x0, e]];
      else if (edge === 'right') pts = [[e, y0], [x1, y0], [x1, y1], [e, y1], [e, b1], [Math.min(e, a0), b1], [Math.min(e, a0), b0], [e, b0]];
      else pts = [[x0, y0], [e, y0], [e, b0], [Math.max(e, a1), b0], [Math.max(e, a1), b1], [e, b1], [e, y1], [x0, y1]];
    }
    return 'polygon(' + pts.map(([x, y]) => `${Math.round(x)}px ${Math.round(y)}px`).join(', ') + ')';
  }
  // nudge the hand target so its knuckles reach the edge (screen error in px -> metres along the camera axes)
  function boHandFeed(ppm, ex, ey) {
    const m = bo.cam.matrixWorld.elements, rx = new V3(m[0], m[1], m[2]), uy = new V3(m[4], m[5], m[6]);
    bo.handAdj.addScaledVector(rx, 0.35 * ex / ppm).addScaledVector(uy, -0.35 * ey / ppm);
    if (bo.handAdj.length() > 0.16) bo.handAdj.setLength(0.16);
  }
  // everything but rect r (she is behind it), with a notch for the hand that holds its edge
  function holeClip(r, hb, edge) {
    const W = innerWidth, H = innerHeight, L = r.left, T = r.top, R = r.right ?? r.left + r.width, B = r.bottom ?? r.top + r.height;
    let hole = [[L, T], [R, T], [R, B], [L, B]];
    if (hb) {
      const pad = 5, x0 = hb.x0 - pad, x1 = hb.x1 + pad, y0 = hb.y0 - pad, y1 = hb.y1 + pad;
      if (edge === 'top') hole = [[L, T], [x0, T], [x0, y1], [x1, y1], [x1, T], [R, T], [R, B], [L, B]];
      else if (edge === 'right') hole = [[L, T], [R, T], [R, y0], [x0, y0], [x0, y1], [R, y1], [R, B], [L, B]];
      else hole = [[L, T], [R, T], [R, B], [L, B], [L, y1], [x1, y1], [x1, y0], [L, y0]];
    }
    const pts = [[0, 0], [W, 0], [W, H], [0, H], [0, 0], ...hole, hole[0], [0, 0]];
    return 'polygon(evenodd, ' + pts.map(([x, y]) => `${Math.round(x)}px ${Math.round(y)}px`).join(', ') + ')';
  }
  const boProj = (p) => { const v = p.clone().project(bo.cam); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; };
  function boHandBox(side) {
    const pre = side === 'L' ? 'left' : 'right', pts = [];
    for (const f of ['Index', 'Middle', 'Ring', 'Little']) { pts.push(bv(pre + f + 'Distal')); pts.push(bv(pre + f + 'Intermediate')); pts.push(bv(pre + f + 'Proximal')); }
    const tipOf = (f) => { const d = bv(pre + f + 'Distal'), m = bv(pre + f + 'Intermediate'); return d.clone().add(d.clone().sub(m).multiplyScalar(0.9)); };
    for (const f of ['Index', 'Middle', 'Ring', 'Little']) pts.push(tipOf(f));
    const kn = boProj(bv(pre + 'MiddleProximal'));
    const s = pts.map(boProj); return { kn, x0: Math.min(...s.map((q) => q[0])), x1: Math.max(...s.map((q) => q[0])), y0: Math.min(...s.map((q) => q[1])), y1: Math.max(...s.map((q) => q[1])) };
  }
  // place the overlay camera for rise k (0 = behind the edge, 1 = out) and lunge progress u; returns the clip-path
  function boLayout(k, u) {
    const W = innerWidth, H = innerHeight, o = bo.opts;
    let clip = 'none'; bo.lay = null; if (bo.mode !== 'lunge') bo.cam.fov = 28;
    const fc = eyesMid();
    if (bo.mode === 'lean') {
      const pr = elRect(o.rect || host) || host.getBoundingClientRect(), PB = pr.bottom ?? pr.top + pr.height, PR = pr.right ?? pr.left + pr.width;
      if (bo.edge === 'top') {
        // eyes just over the top edge, the hand's fingers curled over it beside her face
        const headPx = o.size ?? clamp(Math.max(pr.top * 1.9, pr.height * 0.2), 100, 300), ppm = headPx / 0.23; bo.headPx = headPx;
        const ax = pr.left + pr.width * (o.at ?? 0.62);
        boCamera(fc, [ax, pr.top - headPx * 0.13 + (1 - k) * headPx * 0.9], ppm, fc, bo.side === 'R' ? -4 : 4);
        const hb = boHandBox(bo.side); boHandFeed(ppm, 0, (pr.top - 2) - hb.kn[1]);
        clip = bandClip([[pr.left - headPx, 0], [PR + headPx, pr.top]], hb, 'top', pr.top);
      } else {
        // round the side edge: neck across the border, body behind the player, one hand holding the edge
        const out = bo.edge === 'right' ? 1 : -1, hs = boEdgeHand();
        const headPx = o.size ?? clamp(pr.height * 0.34, 110, 300), ppm = headPx / 0.23; bo.headPx = headPx;
        const bx = out > 0 ? PR : pr.left, ay = pr.top + pr.height * (o.at ?? 0.34);
        boCamera(fc, [bx + out * headPx * (o.out ?? 0.2) - out * (1 - k) * headPx * 0.9, ay], ppm, fc, out * (o.roll ?? 34));
        const hb = boHandBox(hs); boHandFeed(ppm, (bx + out * 2) - hb.kn[0], 0);
        const x2 = bx + out * headPx * 1.7;
        clip = bandClip(out > 0 ? [[bx, Math.max(0, pr.top - headPx)], [x2, PB]] : [[x2, Math.max(0, pr.top - headPx)], [bx, PB]], hb, bo.edge, bx);
      }
      // her eyes on the chat input (or opts.look)
      const tr = elRect(o.look || '#chat input, #chat textarea, .chat-input, #chat-input');
      bo.gazeW = tr ? boClientToWorld(tr.left + tr.width / 2, tr.top + tr.height / 2) : boClientToWorld(W * 0.8, H * 0.85);
    } else if (bo.mode === 'peek') {
      const r = elRect(o.rect) || host.getBoundingClientRect(), RB = r.bottom ?? r.top + r.height, RR = r.right ?? r.left + r.width;
      const headPx = o.size ?? clamp(r.width * 0.36, 90, 300), ppm = headPx / 0.23; bo.headPx = headPx;
      if (bo.edge === 'top') {
        const x = o.x ?? r.left + r.width * (o.at ?? 0.5);
        boCamera(fc, [x, r.top - headPx * 0.1 + (1 - k) * headPx * 0.55], ppm, fc);
        clip = bandClip([[r.left - headPx, 0], [RR + headPx, r.top]]);
      } else {
        const out = bo.edge === 'right' ? 1 : -1, bx = out > 0 ? RR : r.left, y = o.y ?? r.top + r.height * (o.at ?? 0.3);
        boCamera(fc, [bx + out * headPx * 0.1 - out * (1 - k) * headPx * 0.55, y], ppm, fc, out * 14);
        clip = bandClip(out > 0 ? [[bx, r.top - headPx], [bx + headPx * 1.5, RB]] : [[bx - headPx * 1.5, r.top - headPx], [bx, RB]]);
      }
      const p = pointerClient(); bo.gazeW = p.seen ? boClientToWorld(p.x, p.y) : boClientToWorld(W / 2, H / 2);
    } else if (bo.mode === 'lunge') {
      // from her face in the player to bigger than the page, accelerating
      const e = u * u * (3 - 2 * u) * 0.35 + u * u * u * 0.65, sf = safe();
      // closer than a face should be: the lens widens as she arrives (same face size, nearer camera)
      const near = clamp((e - 0.5) / 0.5, 0, 1); bo.cam.fov = 28 + (sf ? 10 : 36) * near * near;
      bo.lungeE = e;
      // end size: the face filling the page; on a portrait phone the width decides (both eyes stay on screen)
      const s0 = bo.start, endPx = Math.min(H * 1.9, W * 1.45), headPx = s0.px + (endPx - s0.px) * e, ppm = headPx / 0.23; bo.lungeHead = headPx;
      let jx = 0, jy = 0, jr = 0;
      if (!sf && e > 0.72) { const a = (e - 0.72) / 0.28; jx = (rng() - 0.5) * 9 * a; jy = (rng() - 0.5) * 7 * a; jr = (rng() - 0.5) * 1.6 * a; }
      boCamera(fc, [s0.x + (W / 2 - s0.x) * Math.min(1, e * 1.3) + jx, s0.y + (H * 0.47 - s0.y) * Math.min(1, e * 1.3) + jy], ppm, fc, jr);
      bo.gazeW = bo.cam.position.clone();
      // for the first instant the player's border still holds her; then it doesn't
      if (e < 0.06) { const r = hostRect(); bo.lay = { band: [[r.left, r.top], [r.right, r.bottom]] }; clip = `polygon(${r.left}px ${r.top}px, ${r.right}px ${r.top}px, ${r.right}px ${r.bottom}px, ${r.left}px ${r.bottom}px)`; }
    }
    return clip;
  }
  function boK() {
    const o = bo.opts;
    if (bo.phase === 'in') return ease.out2(clamp(bo.t * 1000 / (o.inMs ?? 260), 0, 1));
    if (bo.phase === 'out') return 1 - ease.in2(clamp((bo.t - bo.endT) * 1000 / (o.outMs ?? 240), 0, 1));
    return 1;
  }
  const boU = () => clamp(bo.t * 1000 / (bo.opts.ms ?? 700), 0, 1);
  // dev: render the overlay at a fixed time t (s) into the breakout, null hands back to the clock
  function boAt(t) { bo.fixedT = t; if (bo.on && !bo.flat) { perf.update(1 / 60); boRender(0); } }
  function boRender(dt) {
    if (!bo.on) return;
    bo.t = bo.fixedT != null ? bo.fixedT : (performance.now() - bo.t0) / 1000;
    if (bo.mode === 'volume') {
      const v = bo.opts.sample();
      const ray = clientRay(v.target.x, v.target.y);
      const reachZ = cfg.desk.front - 0.30;
      bo.reachW = ray.o.addScaledVector(ray.d, (reachZ - ray.o.z) / ray.d.z);
      bo.reachW.y = Math.max(cfg.desk.top + 0.026, bo.reachW.y);
      if (v.reach > 0.92) {
        const index = bv('rightIndexDistal');
        const thumb = bv('rightThumbDistal');
        index.addScaledVector(index.clone().sub(bv('rightIndexIntermediate')), 0.48);
        thumb.addScaledVector(thumb.clone().sub(bv('rightThumbProximal')), 0.42);
        const pinch = index.lerp(thumb, 0.5);
        const contactRay = clientRay(v.target.x, v.target.y);
        const desired = contactRay.o.addScaledVector(contactRay.d, (pinch.z - contactRay.o.z) / contactRay.d.z);
        bo.handAdj.x += (desired.x - pinch.x) * 0.22;
        bo.handAdj.y += (desired.y - pinch.y) * 0.22;
        if (bo.handAdj.length() > 0.075) bo.handAdj.setLength(0.075);
      } else bo.handAdj.multiplyScalar(0.7);
      bo.reachW.add(bo.handAdj);
      bo.reachW.y = Math.max(cfg.desk.top + 0.026, bo.reachW.y);
      bo.gazeW = v.lean > 0.30 ? bo.reachW : camera.position;
      return;
    }
    if (bo.flat) { boFlatStep(); return; }
    if (!bo.r2) return;
    const W = innerWidth, H = innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (bo.size[0] !== W || bo.size[1] !== H || bo.size[2] !== dpr) { bo.r2.setPixelRatio(dpr); bo.r2.setSize(W, H, false); bo.size = [W, H, dpr]; }
    // in / out: she rises from behind the edge, or sinks back behind it
    const k = boK(); boLayout(k, boU());
    if (bo.cv.style.clipPath) bo.cv.style.clipPath = '';
    // the lunge is a face and shoulders coming at you, never a whole figure: fade out below the chest
    if (bo.mode === 'lunge') {
      const ey = boProj(eyesMid())[1], hp = bo.lungeHead || 200, y0 = Math.round(ey + hp * 1.05), y1 = Math.round(ey + hp * 1.9);
      const m = `linear-gradient(to bottom, #000 0px, #000 ${y0}px, transparent ${y1}px)`;
      if (bo.cv.style.maskImage !== m) { bo.cv.style.maskImage = m; bo.cv.style.webkitMaskImage = m; }
    }
    const vis = rig.vrm.scene.visible; rig.vrm.scene.visible = true; // hideHer() hides her in the video, not out here
    const r2 = bo.r2, lay = bo.lay, cam = bo.cam;
    const undo = bo.mode === 'lunge' ? boLungeFx() : null;
    const sc = (x0, y0, x1, y1) => { x0 = clamp(x0, 0, W); x1 = clamp(x1, 0, W); y0 = clamp(y0, 0, H); y1 = clamp(y1, 0, H); r2.setScissor(x0, H - y1, Math.max(0, x1 - x0), Math.max(0, y1 - y0)); return x1 > x0 && y1 > y0; };
    r2.autoClear = false; r2.setScissorTest(false); r2.clear(); bindLights(r2);
    if (lay) {
      r2.setScissorTest(true);
      if (sc(lay.band[0][0], lay.band[0][1], lay.band[1][0], lay.band[1][1])) r2.render(scene, cam);
      if (lay.hb) {
        // only what is no deeper than her fingers: the hand on the border, never the face behind it
        const pre = boEdgeHand() === 'L' ? 'left' : 'right';
        const fwd = new V3(); cam.getWorldDirection(fwd); let far = 0;
        for (const f of ['Index', 'Middle', 'Ring', 'Little']) for (const j of ['Proximal', 'Intermediate', 'Distal']) far = Math.max(far, bv(pre + f + j).sub(cam.position).dot(fwd));
        const pad = 6, hb = lay.hb; cam.far = far + 0.012; cam.updateProjectionMatrix();
        if (sc(hb.x0 - pad, hb.y0 - pad, hb.x1 + pad, hb.y1 + pad)) r2.render(scene, cam);
        cam.far = 30; cam.updateProjectionMatrix();
      }
      r2.setScissorTest(false);
    } else r2.render(scene, cam);
    undo?.();
    rig.vrm.scene.visible = vis;
    boEyes(lay);
    if (bo.phase === 'out' && k <= 0.001) boStop();
  }
  function boEyes(lay) {
    const want = bo.on && bo.pe && teye.plate?.composed && bo.cv && bo.cv.style.display !== 'none';
    if (!want) { if (bo.ecv && bo.edrawn) { bo.ec.setTransform(1, 0, 0, 1, 0, 0); bo.ec.clearRect(0, 0, bo.ecv.width, bo.ecv.height); bo.edrawn = false; bo.ecv.style.display = 'none'; } return; }
    if (!bo.ecv) { bo.ecv = document.createElement('canvas'); bo.ecv.setAttribute('aria-hidden', 'true'); Object.assign(bo.ecv.style, { position: 'fixed', left: '0', top: '0', width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: '2147483001' }); document.body.appendChild(bo.ecv); bo.ec = bo.ecv.getContext('2d'); }
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5), W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (bo.ecv.width !== W || bo.ecv.height !== H) { bo.ecv.width = W; bo.ecv.height = H; }
    const st = bo.ecv.style, cs = bo.cv.style; st.display = ''; st.clipPath = cs.clipPath; st.maskImage = cs.maskImage; st.webkitMaskImage = cs.webkitMaskImage; st.filter = cs.filter;
    const c = bo.ec; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    const head = rig.nb('head'), fwd = new V3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion())), to = bo.cam.position.clone().sub(head.getWorldPosition(new V3())).normalize();
    if (fwd.dot(to) < 0.45) { bo.edrawn = false; return; } // her face turned from you
    const q = (w) => boProj(rig.eyeWorld(w)).map((v) => v * dpr), pL = q('left'), pR = q('right');
    c.save();
    if (lay && lay.band) { const b = lay.band; c.beginPath(); c.rect(b[0][0] * dpr, b[0][1] * dpr, (b[1][0] - b[0][0]) * dpr, (b[1][1] - b[0][1]) * dpr); c.clip(); } // only where she is drawn
    void pL; void pR; peDrawReal(c, peGeom((p) => boProj(p).map((v) => v * dpr), ['left', 'right'], bo.cam.position), { blood: bo.pe.blood > 0 || scare.tears ? 1 : 0 }, dpr);
    c.restore(); bo.edrawn = true;
  }
  function boUnderLight() {
    const fx = bo.fx || (bo.fx = {}); if (fx.under) return;
    fx.under = new THREE.SpotLight(0xe6eeff, 0, 0, 0.75, 0.6, 0); fx.under.layers.set(LAYER_LIGHT); scene.add(fx.under); scene.add(fx.under.target);
  }
  // the lunge, per frame: her head arrives before her body (neck pushed at you early on), a cold light from below,
  // colour drained, and once, for a frame or two, the face is wrong and then right again
  function boLungeFx() {
    const e = bo.lungeE ?? 0, u = boU(), sf = safe(), fx = bo.fx || (bo.fx = {});
    if (!fx.under) boUnderLight();
    const fc = eyesMid(), cp = bo.cam.position;
    const toCam = cp.clone().sub(fc).normalize();
    fx.under.position.copy(fc).add(new V3(0, -0.26, 0)).addScaledVector(toCam, 0.22); fx.under.target.position.copy(fc).add(new V3(0, 0.03, 0));
    fx.under.target.updateMatrixWorld();
    const harsh = clamp((e - 0.35) / 0.4, 0, 1);
    const wrong = !sf && u >= 0.6 && u < 0.67 && !bo.opts.noWrong;
    fx.under.intensity = (sf ? 0.8 : 2.2) * harsh * (wrong ? 1.8 : 1);
    // the room's light falls away from her (overlay render only): the face lit from below, the brow in shadow
    const dim = 1 - (sf ? 0.35 : 0.8) * harsh, keepL = [];
    if (dim < 0.999) for (const l of Object.values(L)) if (l && l.isLight && l !== fx.under) { keepL.push([l, l.intensity]); l.intensity *= dim; }
    const undoL = () => { for (const [l, v] of keepL) l.intensity = v; };
    const filt = harsh > 0.01 ? `saturate(${(1 - (sf ? 0.3 : 0.7) * harsh).toFixed(2)}) contrast(${(1 + (sf ? 0.05 : 0.14) * harsh).toFixed(2)}) brightness(${(1 - (sf ? 0.06 : 0.2) * harsh).toFixed(2)})` : '';
    if (bo.cv.style.filter !== filt) bo.cv.style.filter = filt;
    // head first: the neck carried towards you, then the body catches up
    const neck = rig.vrm.humanoid.getRawBoneNode('neck'), lead = (sf ? 0.04 : 0.1) * (1 - clamp((u - 0.25) / 0.45, 0, 1)) * clamp(u / 0.12, 0, 1);
    let undoNeck = null;
    if (neck && lead > 0.001) {
      const par = neck.parent, wq = new THREE.Quaternion(); par.getWorldQuaternion(wq);
      const ws = new V3(); par.getWorldScale(ws);
      const off = toCam.clone().multiplyScalar(lead).applyQuaternion(wq.invert()).divide(ws);
      neck.position.add(off); neck.updateMatrixWorld(true); undoNeck = () => { neck.position.sub(off); neck.updateMatrixWorld(true); };
    }
    // the wrong frame: eyes stretched open, mouth gaping, head rolled hard, all at once and gone
    let undoWrong = null;
    if (wrong) {
      const keepT = rig.scareTilt, set = { Fcl_EYE_Surprised: 1.2, Fcl_EYE_Spread: 1.1, Fcl_MTH_Large: 1, Fcl_MTH_A: 0.9, Fcl_MTH_SkinFung_R: 2.2 };
      const keep = {}; for (const k in set) { const i = rig.morphIdx[k]; if (i == null) continue; keep[k] = rig.morphPrims.map((m) => m.morphTargetInfluences[i]); for (const m of rig.morphPrims) m.morphTargetInfluences[i] = set[k]; }
      const head = rig.vrm.humanoid.getRawBoneNode('head'), hq = head ? head.quaternion.clone() : null;
      if (head) { head.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), 0.5)); head.updateMatrixWorld(true); }
      undoWrong = () => { for (const k in keep) { const i = rig.morphIdx[k]; rig.morphPrims.forEach((m, j) => { m.morphTargetInfluences[i] = keep[k][j]; }); } if (head) { head.quaternion.copy(hq); head.updateMatrixWorld(true); } rig.scareTilt = keepT; };
      if (!fx.wrongSeen) { fx.wrongSeen = true; emit('breakout', { mode: 'lunge', wrong: true }); }
    }
    return () => { undoWrong?.(); undoNeck?.(); undoL(); };
  }
  // ---- 2D fallback: one PNG cut-out rendered through the main renderer, moved with CSS ----
  // The cut-out region R (viewport px) has the video canvas's aspect, so the main canvas can render exactly R
  // through a view offset of the overlay camera; read back in the same task, nothing shows in the video.
  function boCutout(k, u, R) {
    const clip = boLayout(k, u), W = innerWidth, H = innerHeight;
    const cam = bo.cam, full = cam.view ? { ...cam.view } : null;
    const ox = full ? full.offsetX : 0, oy = full ? full.offsetY : 0;
    cam.setViewOffset(W, H, ox + R.x, oy + R.y, R.w, R.h); cam.updateProjectionMatrix();
    const vis = rig.vrm.scene.visible; rig.vrm.scene.visible = true;
    bindLights(renderer); renderer.render(scene, cam);
    const url = renderer.domElement.toDataURL('image/png');
    rig.vrm.scene.visible = vis; render();
    if (full) { cam.setViewOffset(W, H, ox, oy, W, H); cam.updateProjectionMatrix(); }
    return { url, clip };
  }
  function boFlatShow() {
    const W = innerWidth, H = innerHeight, o = bo.opts, aspect = frame.hw / frame.hh;
    const wrap = bo.flatEl || (bo.flatEl = document.createElement('div'));
    Object.assign(wrap.style, { position: 'fixed', left: '0', top: '0', width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: '2147483000', overflow: 'hidden', display: '' });
    wrap.setAttribute('aria-hidden', 'true');
    if (!wrap.parentNode) document.body.appendChild(wrap);
    wrap.innerHTML = ''; const img = document.createElement('img'); img.alt = ''; img.style.position = 'absolute'; wrap.appendChild(img);
    let R, clip, from = '', to = 'none', dur = o.inMs ?? 260;
    if (bo.mode === 'lunge') {
      // render the end frame; CSS grows it from her face in the player
      const f = boLayout(1, 0.8); void f;
      const c = projOverlay(eyesMid()), h = H * 1.25; R = { x: c[0] - h * aspect / 2, y: c[1] - h * 0.47, w: h * aspect, h };
      ({ url: img.src, clip } = boCutout(1, 0.8, R));
      const s0 = bo.start, sc = Math.max(0.05, s0.px / (H * 1.9 * 0.82));
      img.style.transformOrigin = `${c[0] - R.x}px ${c[1] - R.y}px`;
      from = `translate(${s0.x - c[0]}px, ${s0.y - c[1]}px) scale(${sc})`; dur = o.ms ?? 700;
      img.style.transition = 'none'; img.style.transform = from;
      Object.assign(img.style, { left: R.x + 'px', top: R.y + 'px', width: R.w + 'px', height: R.h + 'px' });
      void img.offsetWidth; img.style.transition = `transform ${dur}ms cubic-bezier(.6,0,.9,.4)`; img.style.transform = 'none';
      wrap.style.clipPath = ''; return;
    }
    boLayout(1, 0);
    const hd = projOverlay(eyesMid()), hp = bo.headPx, h = hp * 3.4; R = { x: hd[0] - h * aspect / 2, y: hd[1] - h * 0.42, w: h * aspect, h };
    ({ url: img.src, clip } = boCutout(1, 0, R));
    Object.assign(img.style, { left: R.x + 'px', top: R.y + 'px', width: R.w + 'px', height: R.h + 'px' });
    const d = bo.mode === 'peek' ? hp * 0.5 : hp * 1.3;
    from = bo.edge === 'top' ? `translateY(${d}px)` : bo.edge === 'right' ? `translateX(${-d}px)` : `translateX(${d}px)`;
    img.style.transition = 'none'; img.style.transform = from; void img.offsetWidth;
    img.style.transition = `transform ${dur}ms cubic-bezier(.2,.7,.3,1)`; img.style.transform = to;
    bo.flatFrom = from;
    wrap.style.clipPath = clip === 'none' ? '' : clip;
  }
  function boFlatStep() {
    if (bo.phase === 'out' && !bo.flatOut) {
      bo.flatOut = true; const img = bo.flatEl?.firstChild;
      if (img) { img.style.transition = `transform ${bo.opts.outMs ?? 240}ms cubic-bezier(.5,0,.8,.4)`; img.style.transform = bo.flatFrom || 'none'; }
    }
    if (bo.phase === 'out' && (bo.t - bo.endT) * 1000 > (bo.opts.outMs ?? 240)) boStop();
  }
  const projOverlay = (p) => boProj(p);
  function boStop() {
    if (!bo.on) return;
    bo.on = false; bo.mode = 'none'; if (bo.cv) { bo.cv.style.display = 'none'; bo.cv.style.clipPath = ''; }
    if (bo.flatEl) { bo.flatEl.style.display = 'none'; bo.flatEl.innerHTML = ''; } bo.flat = false; bo.flatOut = false;
    if (bo.fx) { if (bo.fx.under) bo.fx.under.intensity = 0; bo.fx.wrongSeen = false; } if (bo.cv) { bo.cv.style.filter = ''; bo.cv.style.maskImage = ''; bo.cv.style.webkitMaskImage = ''; } bo.cam.fov = 28; bo.lungeE = 0;
    herOnLayer(false);
    if (perf.special?.type === 'pose' && perf.special.bo) { perf.special = null; perf.softUntil = perf.time + 0.6; }
    if (bo.warp) { bo.warp = false; if (!(scare.on && scare.wrong)) rig.setIrisWarp(null); }
    if (bo.real) { bo.real = false; bo.pe = null; boEyes(null); applyEyes(); }
    if (bo.stare) { bo.stare = false; if (!scare.on) stareFace(false); coldLight(false); }
    clearTimeout(bo.timer);
    const r = bo.res; bo.res = null; r?.({ name: 'breakout', done: true });
    emit('breakout', { mode: 'none' });
  }
  async function breakout(mode = 'none', opts = {}) {
    if (mode === 'none' || !mode) {
      if (bo.on && bo.mode !== 'lunge' && opts.ms !== 0) { bo.t = (performance.now() - bo.t0) / 1000; bo.phase = 'out'; bo.endT = bo.t; return new Promise((r) => { const prev = bo.res; bo.res = (v) => { prev?.(v); r(v); }; }); }
      boStop(); return { name: 'breakout', done: true };
    }
    const flat = opts.flat === true || (opts.flat !== false && !boEnsure());
    if (bo.on) boStop();
    bo.flat = flat;
    bo.mode = mode; bo.opts = opts; bo.t = 0; bo.t0 = performance.now(); bo.phase = 'in'; bo.handAdj = new V3();
    bo.side = opts.hand === 'L' ? 'L' : 'R';
    bo.edge = opts.edge || (mode === 'lean' ? 'right' : 'top');
    if (mode === 'peek' && !opts.edge) { const r = elRect(opts.rect); if (r && r.top < 60) bo.edge = r.left > innerWidth / 2 ? 'left' : 'right'; }
    if (mode === 'peek' && !flat && opts.real !== false && scare.eyes !== 'void' && !safe()) { if (!teye.plates) teyePlate(); bo.pe = { blood: opts.blood || 0 }; bo.real = true; } // (the peek: the photo eyes from its first frame)
    if (mode === 'lunge' || mode === 'volume') {
      const e = eyeClient(), hr = hostRect();
      bo.start = { x: e.mid.x, y: e.mid.y, px: Math.max(40, Math.hypot(e.left.x - e.right.x, e.left.y - e.right.y) * 4.2) };
      if (mode === 'lunge' && opts.real !== false && scare.eyes !== 'void') { if (!teye.plates) await teyePlate(); bo.pe = { blood: opts.blood || 0 }; bo.real = true; if (!safe() && !bo.opts.noWrong) { rig.setIrisWarp(...(SCARE_LOOK || SCARE_LOOKS.pinpoint).warp); bo.warp = true; } }
      if (mode === 'lunge') { if (!scare.on) stareFace(true, 'wide'); coldLight(true); bo.stare = true; }
      bo.reachW = null; void hr;
    }
    perf.recover({}); perf.special = { type: 'pose', fill: boFill, bo: true };
    for (let i = 0; i < 12; i++) perf.update(1 / 60);
    herOnLayer(mode !== 'volume'); bo.on = true;
    emit('breakout', { mode, edge: bo.edge, flat });
    if (mode === 'volume') boRender(0);
    else if (flat) { boLayout(1, 0); for (let i = 0; i < 6; i++) { perf.update(1 / 60); boLayout(1, 0); } boFlatShow(); }
    else { bo.cv.style.display = ''; boRender(0); }
    render();
    return new Promise((res) => {
      bo.res = res;
      const ms = opts.ms ?? (mode === 'lunge' ? 700 + (opts.hold ?? 450) : 0);
      if (ms > 0) bo.timer = setTimeout(() => { if (mode === 'lunge' && opts.autoEnd === false) { const r = bo.res; bo.res = null; r?.({ name: 'breakout', mode, done: true }); return; } breakout('none'); }, ms);
    });
  }
  // compile her shaders on the overlay context ahead of time (first breakout would otherwise hitch)
  function boPrepare() {
    if (!boEnsure()) return false;
    herOnLayer(true); bindLights(bo.r2); try { bo.r2.compile(scene, bo.cam); } catch (e) { /* ignore */ } herOnLayer(bo.on);
    return true;
  }

  // ---------- writeText: she writes real words on the page (LongCang), revealed as the pen moves ----------
  const wt = { job: null, font: null };
  function wtFont() {
    if (!wt.font) wt.font = (async () => {
      // (GB2312 level 1, 3755 + punctuation; a character outside it, a rare one in a name, falls to a brush-like face)
      const tail = '"KaiTi", "STKaiti", "Kaiti SC", "AR PL UKai CN", serif';
      try { const f = new FontFace('LongCangStage', `url(${new URL('fonts/longcang-gb1.woff2', SITE).href})`); await f.load(); document.fonts.add(f); return `"LongCangStage", ${tail}`; }
      catch (e) { try { await document.fonts.load('20px "WW Hand"', '字'); } catch (e2) { /* css face */ } return `"WW Hand", "LongCang", ${tail}`; }
    })();
    return wt.font;
  }
  async function writeText(text, w = {}) {
    const chars = [...String(text ?? '')].filter((ch) => ch !== '\n');
    if (!chars.length) return { name: 'writeText', done: true };
    const fam = await wtFont(), W = perf.writer, k = ink.k;
    if (wt.job) { const j = wt.job; wt.job = null; j.res({ name: 'writeText', done: false }); }
    let size = w.size ?? W.pitch * 1.6; size = Math.min(size, (W.lineLen + 0.02) / chars.length);
    const line = clamp(w.line ?? Math.min(W.maxLines - 2, W.line + 1), 1, W.maxLines - 1);
    const sPx = Math.max(8, Math.round(size * k)), wpx = sPx * chars.length + 4, hpx = Math.round(sPx * 1.3);
    // the whole line, drawn once off screen with a little handwriting jitter, then revealed in slices
    const off = document.createElement('canvas'); off.width = wpx; off.height = hpx; const c = off.getContext('2d');
    c.fillStyle = `rgba(38,36,44,${w.tone ?? 0.86})`; c.textBaseline = 'alphabetic'; c.font = `${sPx}px ${fam}`;
    let pr = 0.85; const tone = w.tone ?? 0.86;
    chars.forEach((ch, i) => {
      pr = clamp(pr + (rng() - 0.5) * 0.16, 0.62, 1); const k = 0.9 + rng() * 0.18; // pen pressure wanders; size jitter
      c.save(); c.translate(2 + i * sPx + sPx / 2, hpx * 0.8 + (rng() - 0.5) * sPx * 0.09); c.rotate((rng() - 0.5) * 0.1); c.scale(k, k); c.textAlign = 'center';
      c.fillStyle = `rgba(38,36,44,${(tone * pr).toFixed(3)})`; c.fillText(ch, 0, 0);
      if (pr > 0.92) { c.globalAlpha = 0.3; c.fillText(ch, sPx * 0.012, sPx * 0.008); }
      c.restore();
    });
    const s0 = w.s ?? Math.max(0, (W.lineLen - size * chars.length) * 0.15), t = line * W.pitch + 0.004;
    const bx = (s0 - ink.s0) * k, by = (t - ink.t0) * k - hpx * 0.85;
    const per = w.perChar ?? 0.5, dur = chars.length * per;
    const facing = w.facing || 'viewer'; // 'viewer': upside down for her, written so that you can read it
    return new Promise((res) => {
      wt.job = { off, bx, by, wpx, hpx, t0: performance.now(), dur, done: 0, facing, res };
      perf.play('write', { ms: dur * 1000 + 500 });
    });
  }
  function wtStep() {
    const j = wt.job; if (!j) return;
    const u = clamp((performance.now() - j.t0) / 1000 / j.dur, 0, 1), x = Math.round(u * j.wpx);
    if (x > j.done) {
      const c = ink.c; c.save();
      if (j.facing === 'viewer') { c.translate(j.bx + j.wpx, j.by + j.hpx); c.rotate(Math.PI); } else c.translate(j.bx, j.by);
      c.drawImage(j.off, j.done, 0, x - j.done, j.hpx, j.done, 0, x - j.done, j.hpx); c.restore();
      j.done = x; ink.dirty = true;
    }
    if (u >= 1) { wt.job = null; wt.quietUntil = performance.now() + 900; j.res({ name: 'writeText', done: true }); }
  }

  // ---------- ambient idle: small study-stream motions between beats, so she is never a statue ----------
  // Every 8-25 s (sim time) one visible action from AMB, played as an idle clip so any directed play() takes over at
  // once. Anything directed (a held gaze / headTo, freeze, stare, glassLook, phone, leanIn, turnAway, scareFace,
  // breakout, hideHer, dolly, uncanny, chat.js reactions...) makes it wait until that ends plus 3-6 s.
  const AMB = {
    // name: [weight, cooldown s, opts]
    write_fast: [3, 25, { ms: 5000 }], think_pen_chin: [1.2, 270], chin_rest: [6, 70], page_turn: [5, 55], look_window: [7, 45],
    neck_stretch: [4, 90], shoulder_roll: [4, 90], sip: [7, 60], tap_pen: [2, 30], hair_tuck: [6, 40], settle_in: [5, 50],
    sit_back: [5, 75], eyes_up_think: [3, 30], erase: [1.5, 45], underline: [1.5, 45], read_monitor: [4, 45], glance_monitor: [2, 25],
    stretch: [1.2, 240], rub_eyes: [1, 180], yawn_cover: [1, 200],
  };
  for (const n in AMB_EXTRA) if (!AMB[n]) AMB[n] = AMB_EXTRA[n]; // motion pass 2: the study-life clips
  const amb = { on: true, next: 6 + rng() * 8, quiet: 0, last: {}, recent: [], cur: null, why: '' };
  // the idle brain (actions.js) asks these: no interludes while any of this is on (break/typing/phone/queued/directed
  // have their own handling there); horror variants only from S3, never in safe mode, a calm, a beat, a game, a peak
  perf.idleBlock = o.mode === 'vod' ? null : () => { const w = ambBusyWhy(); return !w || /^(break|typing|phone|queued|paused|directed)/.test(w) ? '' : w; };
  perf.horrorGate = o.mode === 'vod' ? null : () => {
    const W = window.WW, D = W?.director; if (!D || safe() || document.hidden) return 0;
    const st = +(D.stage?.() || 0); if (st < 3 || D.calm || D.peakQuiet?.()) return 0;
    const w = ambBusyWhy(); return w && !/^directed/.test(w) ? 0 : st;
  };
  function ambBusyWhy() {
    const P = perf, b = P.layers.body, h = P.layers.head;
    if (absent.on) return 'hidden'; if (bo.on) return 'breakout'; if (scare.on) return 'scare'; if (lstate.stare) return 'stare';
    if (P.special) return 'special'; if (P.bodyFrozen) return 'freeze'; if (rig.frozen || paused || P.paused) return 'paused';
    if (P.gazeOv) return 'gaze'; if (P.glassOv) return 'glass'; if (P.leanOv) return 'lean'; if (P.turnOv) return 'turn';
    if (P.ph) return 'phone'; if (P.typingOn) return 'typing'; if (P.queue.length) return 'queued';
    if (o.mode !== 'vod') { const D = window.WW?.director; if (D?.beatOn) return 'beat'; if (D?.gameOn || window.WW?.games?.running) return 'game'; } // (a replay keeps its own clock)
    if (b && !b.fromIdle && b !== amb.cur) return 'directed:' + b.name; if (h && !h.fromIdle && h !== amb.cur) return 'directed:' + h.name;
    if (dolly.anim || camState.shot !== 'stream') return 'camera'; if (wt.job) return 'writing-text';
    if (unc.level > 0 || performance.now() < unc.spikeUntil) return 'uncanny';
    if (P.mode === 'break') return 'break';
    const W = window.WW;
    if (W?.chat?.uncannyUntil > Date.now()) return 'chat-uncanny'; if (W?.climax?.running) return 'climax';
    return '';
  }
  function ambStep(dt) {
    if (!amb.on || dt <= 0) return;
    const why = ambBusyWhy(); amb.why = why;
    if (why) { amb.quiet = Math.max(amb.quiet, perf.time + 3 + rng() * 3); return; }
    if (perf.time < amb.quiet) return;
    amb.next -= dt; if (amb.next > 0) return;
    const b = perf.layers.body;
    // only out of the base loop (writing / reading), never cutting another idle interlude short
    if (b && !perf.brain.isBase(b.name) && b !== amb.cur) { amb.next = 1; return; }
    const now = perf.time, cands = [];
    for (const n in AMB) {
      if (!CLIPS_OK(n) || perf.exclude.has(n) || amb.recent.includes(n) || (amb.last[n] ?? -1e9) > now - AMB[n][1]) continue;
      if (perf.brain.allowed && !perf.brain.allowed(n, now)) continue; // the brain's cooldowns and last picks too: never twice in a row
      if (n === 'page_turn' && !perf.penInHand && rng() < 0.5) continue;
      cands.push([n, AMB[n][0] * (NEW_CLIPS.has(n) && perf.brain.newBoost ? perf.brain.newBoost() : 1)]);
    }
    amb.next = 8 + rng() * 17; amb.cands = cands; // (dev: WW.stage._amb())
    if (!cands.length) return;
    let x = rng() * cands.reduce((a, c) => a + c[1], 0), name = cands[cands.length - 1][0];
    for (const [n, w] of cands) { x -= w; if (x <= 0) { name = n; break; } }
    amb.last[name] = now; amb.recent.push(name); if (amb.recent.length > 3) amb.recent.shift();
    const hz = ACTIONS_LAYER(name) === 'body' && perf.brain.horror ? perf.brain.horror(name, now) : { name };
    if (hz.name !== name || hz.opts?.glitch) { name = hz.name; amb.last[name] = now; }
    const layer = ACTIONS_LAYER(name), opts = { ...(AMB[name]?.[2] || {}), ...(hz.opts || {}) };
    if (layer === 'head') { if (perf.layers.head) return; perf._start('head', { name, opts }, true); amb.cur = perf.layers.head; }
    else { if (b) perf._stop('body', false); perf._start('body', { name, opts }, true); amb.cur = perf.layers.body; perf.brain.prev = name; perf.brain.note(name); }
    emit('idle', { name });
  }
  const CLIPS_OK = (n) => perf.has ? perf.has(n) : true;
  const ACTIONS_LAYER = (n) => (perf.layerOf ? perf.layerOf(n) : 'body');


  // ---------- corrupt(): 崩坏. Six looks from mature horror, each paired with a sound on the same frame ----------
  // jerk (Ju-On, MiSide): she moves at 6-8 fps, no in-betweens, now and then one frame of a wrong pose
  // overturn (MiSide, The Exorcist): the head keeps rolling past what a neck allows, slowly; the eyes stay on you
  // stretch (Smile, Ugly Mita): mouth corners pulled past the face, one eye sliding lower and out, the jaw too long;
  //   it grows over the hold, from "did it change?" to undeniable
  // tear (DDLC): her layer only: sliced sideways, RGB split, pixels dragged down from the eyes and mouth, a datamosh frame
  // closer (MiSide, Weeping Angel): black cuts; after each she is nearer, head down; the last one, head up
  // shadow (J-horror): her shadow on the wall does not do what she does: it has turned to you, and its arm rises
  // bus: 'stage:corrupt' { kind, phase: 'start' | 'step' | 'end', ms, k, ... } on the frame it shows; WW.audio.corrupt too
  const CORR_KINDS = ['jerk', 'overturn', 'stretch', 'tear', 'closer', 'shadow'];
  function corrEmit(kind, phase, extra = {}) {
    const a = corr.act[kind], p = { kind, phase, ms: extra.ms ?? a?.ms, k: extra.k ?? a?.k, ...extra };
    try { window.WW?.bus?.emit?.('stage:corrupt', p); } catch (e) { /* listeners */ }
    try { window.WW?.audio?.corrupt?.(kind, p); } catch (e) { /* audio */ }
    emit('corrupt', p);
  }
  const corrU = (a) => a.fixedU ?? (a.ms > 0 ? clamp((performance.now() - a.t0) / a.ms, 0, 1) : clamp((performance.now() - a.t0) / 6000, 0, 1));
  function corrupt(kind, o = {}) {
    if (kind === 'scream') return scream(o);
    if (!kind || kind === 'none') { if (scr.on) scr.end?.(); for (const k of Object.keys(corr.act)) corrStop(k); return Promise.resolve({ name: 'corrupt', kinds: [], done: true }); }
    const kinds = (Array.isArray(kind) ? kind : String(kind).split('+')).map((x) => x.trim()).filter((x) => CORR_KINDS.includes(x));
    const sf = safe(), ms = o.ms ?? 4000, k = clamp(o.k ?? 1, 0, 1.5) * (sf ? 0.45 : 1);
    return Promise.all(kinds.map((kd) => new Promise((res) => {
      if (corr.act[kd]) corrStop(kd);
      const a = { kind: kd, t0: performance.now(), ms, k, o, res, safe: sf, steps: 0 };
      corr.act[kd] = a;
      corrStart(a); corrEmit(kd, 'start', { ms, k });
      if (ms > 0) a.timer = setTimeout(() => corrStop(kd), ms);
    }))).then(() => ({ name: 'corrupt', kinds, done: true }));
  }
  function corrStop(kd) {
    const a = corr.act[kd]; if (!a) return;
    clearTimeout(a.timer); for (const t of a.timers || []) clearTimeout(t);
    corrEnd(a); delete corr.act[kd];
    corrEmit(kd, 'end', { ms: a.ms, k: a.k }); a.res();
  }
  function quietBody(on) {
    perf.noIdle = on;
    if (on) { const b = perf.layers.body, h = perf.layers.head; if (b && (!perf.brain.isBase(b.name) || b.name === 'chin_rest_read')) perf._stop('body', false); if (h && h.fromIdle) perf._stop('head', false); }
  }
  const corrQuiet = () => !!(corr.act.stretch || corr.act.overturn || corr.act.closer || corr.act.jerk || hof.to);
  function corrStart(a) {
    const o = a.o;
    if (['stretch', 'overturn', 'closer', 'jerk'].includes(a.kind)) quietBody(true);
    if (a.kind === 'jerk') {
      corr.jk.acc = 0; corr.jk.wrong = 0;
      if (o.drive !== false && !perf.gazeOv) { S_api().headTo('camera', { ms: Math.max(1200, a.ms * 0.55), hold: a.ms > 0 ? a.ms + 400 : -1 }); S_api().leanIn(true, { amount: a.safe ? 1 : 1.6 }); corr.jk.drove = true; a.gaze = perf.gazeOv; }
    } else if (a.kind === 'overturn') {
      a.dir = o.dir ?? (rng() < 0.5 ? -1 : 1);
      S_api().gaze('camera', { hold: a.ms > 0 ? a.ms + 400 : 600000, blink: false });
      stareFace(true, 'stare'); rig.corrTurn = { p: 0, y: 0, r: 0 }; rig.hairFall = 0.25; a.gaze = perf.gazeOv;
      if (!a.safe) peSet('overturn', true, { both: true });
    } else if (a.kind === 'stretch' && !o.legacy) {
      stareFace(true, 'stare'); S_api().gaze('camera', { hold: a.ms > 0 ? a.ms + 400 : 600000, blink: false, follow: 1, square: true }); a.gaze = perf.gazeOv; a.still = true;
      if (!a.safe) peSet('stretch', true, { both: true, blood: 1 });
    } else if (a.kind === 'stretch') {
      stretchInstall(); stareFace(true, 'stare'); a.side = o.side ?? (rng() < 0.5 ? -1 : 1);
      S_api().gaze('camera', { hold: a.ms > 0 ? a.ms + 400 : 600000, blink: false }); a.gaze = perf.gazeOv;
    } else if (a.kind === 'tear') {
      tearInit(); a.next = 0; a.mode = 'clean'; a.n = 0; gl.style.visibility = 'hidden'; tcv.style.display = '';
    } else if (a.kind === 'closer') {
      const n = Math.max(1, o.steps ?? (a.safe ? 1 : 3)), span = a.ms > 0 ? a.ms : 4000;
      a.timers = [];
      for (let i = 1; i <= n; i++) a.timers.push(setTimeout(() => closerCut(a, i, n), (span * i) / (n + 1)));
    } else if (a.kind === 'shadow') {
      shadowInit(); shadow.plane.visible = true; shadow.op = 0;
    }
  }
  function corrEnd(a) {
    setTimeout(() => { if (!corrQuiet()) quietBody(false); }, 0);
    if (a.kind === 'jerk') {
      corr.jk.wrong = 0;
      if (corr.jk.drove) { corr.jk.drove = false; S_api().leanIn(false); perf.gaze(null); }
    } else if (a.kind === 'overturn') {
      rig.corrTurn = null; rig.hairFall = 0; peSet('overturn', false); perf.gaze(null); if (!scare.on) stareFace(false); // snaps back, all at once
    } else if (a.kind === 'stretch' && a.still) {
      peSet('stretch', false); perf.gaze(null); if (!scare.on) stareFace(false);
    } else if (a.kind === 'stretch') {
      stretchSet(0, 1); for (const k in SMILE_WIDE) rig.setMorph(k, scare.smile === 'wide' ? SMILE_WIDE[k] : 0); rig.setMorph('Fcl_MTH_A', 0);
      if (a.dead && !scare.on) rig.setIrisWarp(null);
      if (a.mouthDark && !apr.on && !pnd.on) herDim(1);
      perf.gaze(null); if (!scare.on) stareFace(false);
    } else if (a.kind === 'tear') {
      gl.style.visibility = ''; if (tcv) { tcv.style.display = 'none'; tc.clearRect(0, 0, tcv.width, tcv.height); }
    } else if (a.kind === 'closer') {
      if (perf.corrOv) closerBlack(() => { perf.corrOv = null; perf.gaze(null); stareFace(false); rig.hairFront = 0.7 * hof.to; bangsTo(hof.to, true); if (!scare.on) rig.setIrisWarp(null); rig.resetPhysics?.(); snapPose(40); });
    } else if (a.kind === 'shadow') {
      if (shadow.plane) shadow.plane.visible = false;
    }
  }
  const S_api = () => api;
  // advance the performer now with near-zero smoothing (used while nobody can see the change)
  function snapPose(n = 24) { for (let i = 0; i < n; i++) perf.update(1 / 60); render(); }
  function corrStep(dt) {
    for (const kd of ['overturn', 'stretch', 'jerk']) { const a = corr.act[kd]; if (a?.gaze && perf.gazeOv !== a.gaze && !perf.special) perf.gazeOv = a.gaze; }
    const ov = corr.act.overturn;
    if (ov) {
      const u = clamp(corrU(ov) / 0.32, 0, 1), e = u * u * (3 - 2 * u), deg = Math.min(15, Math.abs(ov.o.deg ?? 15)) * Math.min(1, ov.k / (ov.safe ? 0.45 : 1)); // (callers' 74 / 104 deg capped at 15)
      rig.corrTurn = { r: THREE.MathUtils.degToRad(deg) * e * ov.dir, y: 0.03 * e * ov.dir, p: 0.05 * e }; // a little forward too: from under the brows
    }
    const st = corr.act.stretch;
    if (st && st.still) { if (!st.stepped && corrU(st) > 0.5) { st.stepped = true; corrEmit('stretch', 'step', { g: 0.5 }); } }
    else if (st) {
      const u = corrU(st), g = st.k * (0.1 * u + 0.9 * Math.pow(u, 2.2)); // you doubt it first, then you cannot
      stretchSet(g, st.side, 2.4 + 0.9 * g, 0.55 + 0.25 * g); // the grin pulled out and up; the jaw only a little long (more read as a beak)
      rig.setMorph('Fcl_MTH_Fun', Math.min(1.6, 1.7 * g)); rig.setMorph('Fcl_MTH_E', 0.65 * g); rig.setMorph('Fcl_MTH_A', 0.16 * clamp((g - 0.45) / 0.4, 0, 1)); rig.setMorph('Fcl_MTH_Sorrow', 0); rig.setMorph('Fcl_MTH_Down', 0);
      if (!st.safe && !st.dead && g > 0.35) { st.dead = true; rig.setIrisWarp(...DEAD_WARP); } // the eyes go dark as the grin passes what a smile is
      if (!apr.on && !st.mouthDark && g > 0.3) { st.mouthDark = true; herDim(1, mouthDark); } // the inside of the pulled mouth dark, never red
      if (!st.stepped && g > 0.5) { st.stepped = true; corrEmit('stretch', 'step', { g }); }
    }
    const sh = corr.act.shadow;
    if (sh && shadow.plane) { shadow.op = Math.min(1, shadow.op + dt / 0.5); shadow.plane.visible = true; }
  }

  // jerk: hold the pose, then jump it by the time that passed; one frame in a few is a wrong pose
  function jerkStep(dt) {
    const J = corr.jk, a = corr.act.jerk, fps = a.o.fps ?? 7, now = performance.now();
    J.acc += dt;
    if (J.wrong > 0) { J.wrong -= dt; if (J.wrong > 0) return; J.acc = Math.max(J.acc, 1 / fps); }
    if (J.acc < 1 / fps) return;
    let t = Math.min(J.acc, 0.5); J.acc = 0;
    while (t > 1e-4) { const d = Math.min(1 / 30, t); perf.update(d); t -= d; }
    a.steps++;
    if (!a.safe && a.steps > 1 && rng() < (a.o.wrongP ?? 0.24) && now - J.lastWrong > 450) {
      jerkWrong(a.k); J.wrong = 1 / fps; J.lastWrong = now; corrEmit('jerk', 'step', { n: a.steps, wrong: true });
    } else corrEmit('jerk', 'step', { n: a.steps });
  }
  function jerkWrong(k) {
    const E = new THREE.Euler(), Qr = new THREE.Quaternion(), sg = rng() < 0.5 ? -1 : 1;
    const mul = (b, x, y, z) => { const n = rig.nb(b); if (n) n.quaternion.multiply(Qr.setFromEuler(E.set(x, y, z, 'YXZ'))); };
    mul('neck', -0.15 * k, 0.3 * sg * k, 0.45 * sg * k); mul('head', -0.45 * k, 0.5 * sg * k, 1.0 * sg * k); // one frame: the head thrown back and over
    if (rng() < 0.6) { const side = rng() < 0.5 ? 'right' : 'left'; mul(side + 'UpperArm', -0.5 * k, 0, (side === 'right' ? 1.25 : -1.25) * k); mul(side + 'LowerArm', 0, (side === 'right' ? -0.9 : 0.9) * k, 0); }
    rig.vrm.humanoid.update(); rig.vrm.scene.updateMatrixWorld(true); rig.syncPen();
  }

  // closer: a black frame, and in it she is moved
  const cutEl = document.createElement('div');
  Object.assign(cutEl.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', background: '#000', pointerEvents: 'none', display: 'none', zIndex: '6' });
  root.appendChild(cutEl);
  function closerBlack(fn, ms = 70) {
    cutEl.style.display = ''; try { window.WW?.audio?.cut?.('silence', ms); } catch (e) { /* audio */ } // the room goes silent on the black frame
    try { fn(); } catch (e) { console.error('[stage] closer', e); }
    setTimeout(() => { cutEl.style.display = 'none'; }, ms);
  }
  function closerCut(a, i, n) {
    if (corr.act.closer !== a) return;
    const f = i / n, last = i === n, k = a.k;
    closerBlack(() => {
      // head down, the hair fallen over her face, the eyes on you through it; the last cut: the head up, the hair parted, dead eyes
      perf.corrOv = { z: 0.42 * f * k, y: 0.03 * f, lean: 0.42 * f * k, pitch: last ? -0.06 : 0.4, hz: 0.34 * f * k, snap: 4, hairReset: true };
      S_api().gaze('camera', { hold: 600000, blink: false }); if (perf.gazeOv) perf.gazeOv.snap = 6;
      stareFace(true, 'stare');
      rig.hairFront = last ? 0.3 : 1; bangsTo(last ? 0.45 : 1, true);
      if (last && !a.safe) rig.setIrisWarp(...DEAD_WARP);
      for (let j = 0; j < 4; j++) perf.update(1 / 60);
      perf.corrOv.snap = 3; snapPose(50); // hair settles while it is dark
      a.steps++; corrEmit('closer', 'step', { n: i, of: n, last });
    }, a.o.cutMs ?? (a.safe ? 140 : 70));
  }

  // scream: a hard cut to her face at the lens. In three held steps the jaw drops far past where a jaw stops (the lower
  // face long, the mouth a black slot, no teeth or tongue) and the eyes go dead (lids wide, the iris a dull dot with no
  // glint, then rolled up into the lids), brows flat/down, the head 10-15 degrees over; ~8 fps with held frames, each step
  // landing through a broken signal (red/cyan split, slices) and the next two frames clean so the wrong face reads. Her own face and texture, only displaced; nothing eases, every frame is a jump. At ms a hard cut
  // back to exactly what was there: bones, hair springs, morphs, eyes, camera, overlays. Nothing she was doing moved on.
  // three held steps (stop motion): the iris shrinks to a dull dot with no glint at all, then the eyes roll up into the
  // lids; the jaw drops past where a jaw stops (the whole lower face long), lids wide, brows flat/down, never raised
  const SCR_WARPS = [[0.56, 0.004, 0.3, 'cut', 0.5, 62], [0.44, 0.004, 0.24, 'cut', 0.45, 52], [0.38, 0.004, 0.22, 'cut', 0.42, 46]];
  const SCR_WARP = SCR_WARPS[0];
  const SCR_FACE = { Fcl_MTH_A: 0.78, Fcl_MTH_O: 0.3, Fcl_EYE_Surprised: 0.9, Fcl_EYE_Spread: 0.45, Fcl_EYE_HighlightHide: 1, Fcl_BRW_Angry: 0.42 };
  const SCR_STEP = [ // per step: gape (x the mouth width), chin, face morph strength, eyes rolled up (rad)
    { gape: 2.4, chin: 1.0, face: 0.8, up: 0 }, { gape: 3.0, chin: 1.2, face: 0.92, up: 0.12 }, { gape: 3.6, chin: 1.35, face: 1, up: 0.34 }];
  const scrMouth = (name) => (/FaceMouth/.test(name) ? 0.03 : 1); // the inside of the mouth: a black hole, no teeth, no tongue
  function scream(o = {}) {
    if (scr.on) return scr.p;
    if (!loop.visible || absent.on || !rig.vrm.scene.visible || bo.on) return Promise.resolve({ name: 'scream', done: false });
    const sf = safe(), ms = clamp(o.ms ?? 620, 240, 30000) * (sf ? 0.6 : 1), fps = o.fps ?? (sf ? 6 : 8);
    stretchInstall(); tearInit();
    const sm = rig.vrm.springBoneManager, em = rig.vrm.expressionManager;
    const K = {
      cam: { ...camState, pos: camState.pos.clone(), look: camState.look.clone() }, mon: monitor3d.visible,
      bones: ['neck', 'head', 'leftEye', 'rightEye'].map((n) => [rig.nb(n), rig.nb(n)?.quaternion.clone()]).filter((b) => b[0]),
      springs: sm ? [...sm.joints].map((j) => [j, j.bone.quaternion.clone(), j._currentTail?.clone(), j._prevTail?.clone()]) : [],
      expr: em?.expressions ? em.expressions.map((e) => [e, e.weight]) : [],
      morphX: { ...rig.morphX }, warp: rig._irisArgs ? [...rig._irisArgs] : null, voidEyes: scare.eyes === 'void',
      st: [stretchU.uK.value, stretchU.uCorner.value, stretchU.uJaw.value, stretchU.uEye.value.clone(), stretchU.uEyeOut.value],
      dim: [dimState.k ?? 1, dimState.per || null], gl: gl.style.visibility, tcv: tcv.style.display,
      dom: [...root.children].filter((el) => el !== gl && el !== tcv && el !== room).map((el) => [el, el.style.visibility]),
    };
    scr.on = true; scr.tear = { k: sf ? 0.45 : 1, safe: sf, next: Infinity, mode: 'rgb', seed: 1, n: 0, blur: 0 };
    for (const [el] of K.dom) el.style.visibility = 'hidden';
    gl.style.visibility = 'hidden'; tcv.style.display = '';
    if (K.voidEyes) rig.setVoidEyes(false);
    rig.setIrisWarp(null); rig.setIrisWarp(...(sf ? [0.7, 0, 0.4, 'cut', 0.55, 70] : SCR_WARP));
    if (em?.expressions) { for (const [e] of K.expr) e.weight = 0; em.update(); }
    for (const k in K.morphX) rig.setMorph(k, 0);
    const scrFace = (f) => { for (const k in SCR_FACE) rig.setMorph(k, SCR_FACE[k] * (/HighlightHide/.test(k) ? 1 : f) * (sf && /MTH|EYE_Surprised/.test(k) ? 0.6 : 1)); };
    scrFace(SCR_STEP[0].face);
    herDim(K.dim[0], scrMouth);
    sm?.reset();
    const dir = o.dir ?? (rng() < 0.5 ? -1 : 1), R = makeRng(((o.seed ?? rng() * 1e9) >>> 0) || 7);
    const e0 = eyesMid(), fwd = K.cam.pos.clone().sub(e0); fwd.y = 0; if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, 1); fwd.normalize();
    const yaw0 = Math.atan2(fwd.x, fwd.z);
    const rq = new THREE.Quaternion(); rig.root.getWorldQuaternion(rq);
    const rf = new V3(0, 0, 1).applyQuaternion(rq), base = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), -Math.atan2(rf.x, rf.z)).multiply(rq); // her frame, turned to face +z
    const Qa = new THREE.Quaternion(), Qb = new THREE.Quaternion(), Ee = new THREE.Euler();
    const eq = new THREE.Quaternion(), XA = new V3(1, 0, 0);
    const poseHead = (yaw, pitch, roll, eyeUp = 0) => {
      for (const [b, q] of K.bones) b.quaternion.copy(q);
      const neck = rig.nb('neck'), head = rig.nb('head');
      neck.parent.updateWorldMatrix(true, false); neck.parent.getWorldQuaternion(Qa);
      const want = new THREE.Quaternion().setFromEuler(Ee.set(pitch, yaw, roll, 'YXZ')).multiply(base);
      Qb.copy(Qa).slerp(want, 0.45); // the neck takes part of it
      neck.quaternion.copy(Qa.clone().invert().multiply(Qb)); head.quaternion.copy(Qb.clone().invert().multiply(want));
      eq.setFromAxisAngle(XA, -eyeUp); rig.nb('leftEye')?.quaternion.copy(eq); rig.nb('rightEye')?.quaternion.copy(eq); // rolled up: white under a small iris
      rig.vrm.humanoid.update(); rig.vrm.scene.updateMatrixWorld(true);
      if (sm) for (let i = 0; i < 4; i++) sm.update(1 / 30); // the hair hangs and jumps with each frame
    };
    const placeCam = (vis, fov, jx, jy) => {
      const eyes = eyesMid(), d = (vis / 2) / Math.tan(THREE.MathUtils.degToRad(fov / 2)), right = new V3(fwd.z, 0, -fwd.x);
      const ctr = eyes.clone().add(new V3(0, -(0.5 - 0.25) * vis + jy, 0)).addScaledVector(right, jx); // eyes high in the frame: the long jaw and the chin are in it
      Object.assign(camState, { shot: 'scream', fov, panX: 0, zoom: 1, plane: 'wall', blur: 2.6, dim: 0.55 });
      camState.pos.copy(ctr).addScaledVector(fwd, d); camState.look.copy(ctr);
      monitor3d.visible = false; applyCamera();
    };
    let n = 0, hold = 0, i = 0, step = -1, clean = 0;
    const roll0 = dir * (sf ? 0.12 : 0.19 + 0.06 * R()); // 10-15 degrees over to one side
    const frame = () => {
      if (!scr.on) return;
      const u = Math.min(1, (i++ / fps) / (ms / 1000));
      if (hold > 0) { hold--; return; } // the picture holds: a dropped frame
      // the jaw and the eyes in three held steps (each lands on one frame, through the split; the next frames are clean so the
      // wrong face reads); between steps nothing on the face moves, only the signal and the lens
      const s = u < 0.14 ? 0 : u < 0.34 ? 1 : 2, P = SCR_STEP[s], jump = s !== step;
      if (jump) {
        step = s; if (!sf) { rig.setIrisWarp(null); rig.setIrisWarp(...SCR_WARPS[s]); }
        scrFace(P.face); clean = n === 0 ? 1 : 2;
      }
      const roll = roll0 + (jump && n > 0 && !sf ? dir * 0.05 : 0);
      poseHead(yaw0 + (jump ? (R() - 0.5) * 0.06 : 0), -0.07, roll, sf ? P.up * 0.5 : P.up);
      stretchSet(1, dir, sf ? 0.15 : 0.22, sf ? P.chin * 0.5 : P.chin); stretchU.uGape.value = sf ? P.gape * 0.55 : P.gape; stretchU.uEye.value.set(9, 9, 9); // no eye droop: wide, level
      rig._applyMorphs();
      placeCam((sf ? 0.3 : 0.3) * (!sf && !clean && R() < 0.2 ? 0.86 : 1), 40, clean && !jump ? 0 : (R() - 0.5) * 0.008, clean && !jump ? 0 : (R() - 0.5) * 0.005);
      const seq = sf ? ['rgb', 'clean', 'clean', 'slice'] : ['slice', 'clean', 'rgb', 'clean', 'slice', 'mosh', 'clean'];
      if (jump) scr.tear.mode = 'rgb';
      else if (clean > 0) { scr.tear.mode = 'clean'; clean--; }
      else scr.tear.mode = seq[(n + (R() * 3 | 0)) % seq.length];
      scr.tear.seed = (R() * 1e9) >>> 0;
      n++; if (!sf && n > 1 && !clean && R() < 0.3) hold = 1;
      render(); emit('frame', { now: performance.now(), scream: true });
      const sp = { kind: 'scream', phase: 'step', n, stage: step, jump, jaw: SCR_STEP[step].gape }; try { window.WW?.bus?.emit?.('stage:corrupt', sp); } catch (e) { /* listeners */ } emit('corrupt', sp); // not to audio: its scream is one sound, on start
    };
    const end = (res) => {
      if (!scr.on) return; clearInterval(scr.iv); clearTimeout(scr.timer);
      for (const [b, q] of K.bones) b.quaternion.copy(q);
      for (const [j, q, ct, pt] of K.springs) { j.bone.quaternion.copy(q); if (ct) j._currentTail.copy(ct); if (pt) j._prevTail.copy(pt); }
      rig.vrm.humanoid.update(); rig.vrm.scene.updateMatrixWorld(true);
      for (const k in rig.morphX) rig.setMorph(k, 0);
      for (const k in K.morphX) rig.setMorph(k, K.morphX[k]);
      if (em?.expressions) { for (const [e, w] of K.expr) e.weight = w; em.update(); }
      rig._applyMorphs();
      stretchU.uGape.value = 0; stretchU.uK.value = K.st[0]; stretchU.uCorner.value = K.st[1]; stretchU.uJaw.value = K.st[2]; stretchU.uEye.value.copy(K.st[3]); stretchU.uEyeOut.value = K.st[4];
      rig.setIrisWarp(null); if (K.warp) rig.setIrisWarp(...K.warp); if (K.voidEyes) rig.setVoidEyes(true);
      herDim(K.dim[0], K.dim[1]);
      const { pos, look, ...rest } = K.cam; Object.assign(camState, rest); camState.pos.copy(pos); camState.look.copy(look);
      monitor3d.visible = K.mon; applyCamera();
      for (const [el, v] of K.dom) el.style.visibility = v;
      gl.style.visibility = K.gl; tcv.style.display = K.tcv; if (K.tcv === 'none') tc.clearRect(0, 0, tcv.width, tcv.height);
      scr.on = false; scr.tear = null; scr.p = null;
      render();
      juEmit('scream', 'end', { ms });
      res({ name: 'scream', done: true });
    };
    juEmit('scream', 'start', { ms });
    scr.p = new Promise((res) => {
      frame(); // the cut lands on this frame
      scr.iv = setInterval(frame, 1000 / fps);
      scr.timer = setTimeout(() => end(res), ms);
      scr.end = () => end(res);
    });
    return scr.p;
  }

  // stretch: displacement in bind space, the same function on every part of her (no seams between face, lids, iris)
  const stretchU = { uCorner: { value: 2.4 }, uJaw: { value: 1.1 }, uK: { value: 0 }, uMouth: { value: new V3() }, uMouthW: { value: 0.02 }, uEye: { value: new V3() }, uEyeRad: { value: 0.02 }, uEyeOut: { value: 1 }, uFz: { value: 1 }, uGape: { value: 0 } };
  function stretchInstall() {
    if (corr.stretchOn) return; corr.stretchOn = true;
    // landmarks from her own meshes: the mouth (FaceMouth), the eyes (EyeIris), the facing
    const bb = (name) => { let b = null; rig.vrm.scene.traverse((o) => { if (!b && o.isSkinnedMesh && new RegExp(name).test((Array.isArray(o.material) ? o.material[0] : o.material).name || '')) { o.geometry.computeBoundingBox(); b = { box: o.geometry.boundingBox.clone(), geo: o.geometry }; } }); return b; };
    const iris = bb('EyeIris');
    let lips = null;
    rig.vrm.scene.traverse((o) => {
      if (lips || !o.isSkinnedMesh || !o.morphTargetDictionary) return;
      const key = Object.keys(o.morphTargetDictionary).find((k) => /MTH_A$/.test(k)); if (key == null) return;
      const M = o.geometry.morphAttributes.position?.[o.morphTargetDictionary[key]], P = o.geometry.attributes.position; if (!M) return;
      const b = new THREE.Box3(), v = new V3(); let n = 0;
      for (let i = 0; i < P.count; i++) if (Math.hypot(M.getX(i), M.getY(i), M.getZ(i)) > 0.004) { b.expandByPoint(v.fromBufferAttribute(P, i)); n++; }
      if (n > 8) lips = b;
    });
    if (lips) {
      const c = lips.getCenter(new V3()), sz = lips.getSize(new V3());
      stretchU.uMouth.value.set(c.x, c.y, 0); stretchU.uMouthW.value = Math.max(0.014, sz.x * 0.5); stretchU.lipsZ = [lips.min.z, lips.max.z];
    }
    if (iris) {
      // the two eyes: split the iris vertices by side
      const P = iris.geo.attributes.position, sum = [new V3(), new V3()], cnt = [0, 0];
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), j = x < 0 ? 0 : 1; sum[j].x += x; sum[j].y += P.getY(i); sum[j].z += P.getZ(i); cnt[j]++; }
      stretchU.eyes = sum.map((v, j) => v.multiplyScalar(1 / Math.max(1, cnt[j])));
      stretchU.uEyeRad.value = Math.max(0.012, Math.abs(stretchU.eyes[1].x - stretchU.eyes[0].x) * 0.42);
    }
    // which way is her front (the lips are in front of the irises), and the front of the lips: the depth mask starts there
    if (lips && stretchU.eyes) { const ez = (stretchU.eyes[0].z + stretchU.eyes[1].z) / 2, lz = stretchU.lipsZ; stretchU.uFz.value = Math.sign((lz[0] + lz[1]) / 2 - ez) || 1; stretchU.uMouth.value.z = stretchU.uFz.value > 0 ? lz[1] : lz[0]; }
    const GLSL = `
uniform float uCorner; uniform float uJaw; uniform float uK; uniform vec3 uMouth; uniform float uMouthW; uniform vec3 uEye; uniform float uEyeRad; uniform float uEyeOut; uniform float uFz; uniform float uGape;
vec3 wwStretch(vec3 p) {
  if (uK <= 0.0) return p;
  float front = smoothstep(-0.095, -0.062, (p.z - uMouth.z) * uFz); // the face: lips, cheeks, eyes; not the ears, not the back of the head
  vec2 m = p.xy - uMouth.xy; float ax = abs(m.x), side = m.x < 0.0 ? -1.0 : 1.0;
  float corner = smoothstep(0.15 * uMouthW, 1.05 * uMouthW, ax) * exp(-pow(max(ax - uMouthW, 0.0) / (1.5 * uMouthW), 2.0)) * exp(-pow(m.y / (0.95 * uMouthW), 2.0));
  vec3 d = vec3(side * corner * uCorner * uMouthW, corner * 0.42 * uCorner * uMouthW, 0.0);
  float jaw = smoothstep(-0.2 * uMouthW, -2.6 * uMouthW, m.y) * exp(-pow(m.x / (2.6 * uMouthW), 2.0));
  d.y -= jaw * uJaw * uMouthW;
  float gape = smoothstep(0.15 * uMouthW, -0.7 * uMouthW, m.y) * exp(-pow(m.x / (1.9 * uMouthW), 2.0)); // scream: all below the lip line drops: the mouth hangs open
  d.y -= gape * uGape * uMouthW;
  d.z -= uFz * corner * 0.5 * uCorner * uMouthW * smoothstep(0.6 * uMouthW, 2.2 * uMouthW, ax + corner * uCorner * uMouthW * uK);
  vec2 e = p.xy - uEye.xy; float fe = exp(-dot(e, e) / (uEyeRad * uEyeRad * 1.3));
  d.x += fe * uEyeOut * 0.5 * uEyeRad; d.y -= fe * 0.85 * uEyeRad;
  return p + d * (uK * front);
}
`;
    rig.vrm.scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || m.userData.wwStretch || !/^(Face|Eye)/.test(m.name || '')) continue; m.userData.wwStretch = true; // the head's parts only: hair and neck stay
        const prev = m.onBeforeCompile;
        m.onBeforeCompile = (sh, r) => {
          prev?.call(m, sh, r);
          Object.assign(sh.uniforms, stretchU);
          if (!/wwStretch/.test(sh.vertexShader)) {
            sh.vertexShader = sh.vertexShader.replace('void main()', GLSL + '\nvoid main()');
            sh.vertexShader = sh.vertexShader.includes('#include <morphtarget_vertex>')
              ? sh.vertexShader.replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\ntransformed = wwStretch(transformed);')
              : sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = wwStretch(transformed);');
          }
        };
        const key = m.customProgramCacheKey?.bind(m);
        m.customProgramCacheKey = () => (key ? key() : '') + '|wwStretch';
        if (m.uniforms) Object.assign(m.uniforms, stretchU);
        m.needsUpdate = true;
      }
    });
  }
  function stretchSet(g, side, corner = 2.4, jaw = 1.1) {
    stretchU.uK.value = g; stretchU.uCorner.value = corner; stretchU.uJaw.value = jaw;
    if (stretchU.eyes) { const e = stretchU.eyes[side < 0 ? 0 : 1]; stretchU.uEye.value.copy(e); stretchU.uEyeOut.value = Math.sign(e.x) || 1; }
  }

  // tear: her layer, redrawn wrong (screen space on her only)
  let tcv = null, tc = null; const tbuf = {};
  function tearInit() {
    if (tcv) return;
    tcv = document.createElement('canvas'); Object.assign(tcv.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', display: 'none' });
    root.insertBefore(tcv, fx); tc = tcv.getContext('2d');
    for (const k of ['src', 'prev', 'r', 'g', 'b']) { tbuf[k] = document.createElement('canvas'); tbuf[k + 'c'] = tbuf[k].getContext('2d'); }
  }
  const TEAR_SEQ = ['slice', 'rgb', 'streak', 'slice', 'mosh', 'slice', 'rgb', 'clean', 'slice', 'streak', 'mosh', 'rgb', 'clean'];
  function tearDraw() {
    const a = (scr.on ? scr.tear : null) || corr.act.tear || (pnd.on ? pnd.tear : null); if (!a || !tcv) return;
    const W = gl.width, H = gl.height; if (!W || !H) return;
    for (const c of [tcv, tbuf.src, tbuf.prev]) if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const sc = tbuf.srcc; sc.clearRect(0, 0, W, H); sc.drawImage(gl, 0, 0);
    const now = performance.now();
    if (now >= a.next) {
      const seq = a.safe ? ['slice', 'clean', 'slice', 'clean'] : TEAR_SEQ;
      a.mode = seq[a.n % seq.length]; a.n++; a.seed = (rng() * 1e9) >>> 0;
      a.next = now + (a.mode === 'clean' ? 90 : a.mode === 'mosh' || a.mode === 'streak' ? 120 : 75) * (a.safe ? 2 : 1);
      corrEmit('tear', 'step', { mode: a.mode, n: a.n });
    }
    // her head, in canvas px
    const e = eyeClient(), hr = hostRect(), sx = W / hr.width, sy = H / hr.height;
    const iod = Math.max(6, Math.hypot(e.left.x - e.right.x, e.left.y - e.right.y) * sx), cx = (e.mid.x - hr.left) * sx, cy = (e.mid.y - hr.top) * sy;
    const x0 = Math.max(0, cx - iod * 3.6), x1 = Math.min(W, cx + iod * 3.6), y0 = Math.max(0, cy - iod * 3.8), y1 = Math.min(H, cy + iod * 4.4), bw = x1 - x0, bh = y1 - y0;
    const R = makeRng(a.seed), amp = a.k * (a.safe ? 0.35 : 1);
    const c = tc; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H);
    if (a.blur > 0.01) { c.drawImage(tbuf.prev, 0, 0); c.globalAlpha = 1 - a.blur; c.drawImage(tbuf.src, 0, 0); c.globalAlpha = 1; } // motion blur: what moved leaves a trail
    else c.drawImage(tbuf.src, 0, 0);
    if (bw < 4 || bh < 4) { const pc = tbuf.prevc; pc.clearRect(0, 0, W, H); pc.drawImage(tcv, 0, 0); return; }
    const channels = (dx) => {
      for (const [k, col] of [['r', '#f00'], ['g', '#0ff']]) { // red one way, cyan the other: a broken signal, not a rainbow
        const cv = tbuf[k], cc = tbuf[k + 'c']; if (cv.width !== Math.ceil(bw) || cv.height !== Math.ceil(bh)) { cv.width = Math.ceil(bw); cv.height = Math.ceil(bh); }
        cc.globalCompositeOperation = 'source-over'; cc.clearRect(0, 0, cv.width, cv.height); cc.drawImage(tbuf.src, x0, y0, bw, bh, 0, 0, bw, bh);
        cc.globalCompositeOperation = 'multiply'; cc.fillStyle = col; cc.fillRect(0, 0, cv.width, cv.height);
        cc.globalCompositeOperation = 'destination-in'; cc.drawImage(tbuf.src, x0, y0, bw, bh, 0, 0, bw, bh);
      }
      c.clearRect(x0, y0, bw, bh); c.globalCompositeOperation = 'lighter';
      c.drawImage(tbuf.r, x0 + dx, y0); c.drawImage(tbuf.g, x0 - dx * 0.35, y0);
      c.globalCompositeOperation = 'source-over';
    };
    if (a.mode === 'rgb') channels(iod * 0.11 * amp);
    else if (a.mode === 'slice') {
      if (R() < 0.5) channels(iod * 0.06 * amp);
      const snap = document.createElement('canvas'); snap.width = Math.ceil(bw); snap.height = Math.ceil(bh); snap.getContext('2d').drawImage(tcv, x0, y0, bw, bh, 0, 0, bw, bh);
      c.clearRect(x0, y0, bw, bh);
      for (let y = 0; y < bh;) {
        const h = Math.max(2, bh * (0.03 + R() * 0.13)), dx = R() < 0.35 ? 0 : (R() - 0.5) * 2 * iod * (0.4 + R() * 1.1) * amp;
        c.drawImage(snap, 0, y, bw, h, x0 + dx, y0 + y, bw, h); y += h;
      }
    } else if (a.mode === 'streak') {
      // DDLC: a row of pixels at the eyes and at the mouth, dragged down the face
      const rows = [[cy - iod * 0.05, 0.9], [cy + iod * 1.15, 0.7]];
      for (const [ry, wide] of rows) {
        const span = iod * 2.1 * wide;
        for (let x = cx - span; x < cx + span;) {
          const w = Math.max(2, iod * (0.06 + R() * 0.22)), len = iod * (0.6 + R() * 2.6) * amp;
          if (R() < 0.75) c.drawImage(tbuf.src, x, ry, w, Math.max(1, iod * 0.04), x, ry, w, len);
          x += w;
        }
      }
    } else if (a.mode === 'mosh') {
      // the previous frame, smeared by block (a lost I-frame)
      const bs = Math.max(6, iod * 0.32), fx0 = (R() - 0.3) * iod * 0.5 * amp, fy0 = (0.2 + R() * 0.5) * iod * 0.6 * amp;
      for (let by = y0; by < y1; by += bs) for (let bx = x0; bx < x1; bx += bs) {
        if (R() < 0.72) { const jx = fx0 + (R() - 0.5) * bs * 0.8, jy = fy0 + (R() - 0.5) * bs * 0.5; c.drawImage(tbuf.prev, bx - jx, by - jy, bs, bs, bx, by, bs, bs); }
      }
    }
    const pc = tbuf.prevc; pc.clearRect(0, 0, W, H); pc.drawImage(tcv, 0, 0);
  }

  // shadow: her silhouette in another pose, thrown on the wall behind her
  const shadow = { plane: null, rt: null, cam: null, mat: null, op: 0 };
  const SH_LAYER = 4;
  function shadowInit() {
    if (shadow.plane) return;
    shadow.rt = new THREE.WebGLRenderTarget(256, 144, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples: 4 });
    shadow.mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, alphaMap: shadow.rt.texture, depthWrite: false });
    shadow.plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadow.mat); shadow.plane.renderOrder = -20; shadow.plane.frustumCulled = false; shadow.plane.visible = false;
    scene.add(shadow.plane);
    shadow.white = new THREE.MeshBasicMaterial({ color: 0xffffff });
    shadow.cam = new THREE.PerspectiveCamera();
    rig.vrm.scene.traverse((o) => { if (o.isMesh) o.layers.enable(SH_LAYER); });
  }
  const SH_BONES = ['spine', 'chest', 'upperChest', 'neck', 'head', 'rightUpperArm', 'rightLowerArm', 'rightHand'];
  function shadowPass() {
    const a = corr.act.shadow; if (!a || !shadow.plane) return;
    const W = Math.max(64, Math.round(gl.width / 2)), H = Math.max(36, Math.round(gl.height / 2));
    if (shadow.rt.width !== W || shadow.rt.height !== H) shadow.rt.setSize(W, H);
    // the other pose: sitting up, the face turned full to you and tilted, the right arm rising
    const u = corrU(a), k = a.k, keep = SH_BONES.map((b) => [b, rig.nb(b)?.quaternion.clone()]);
    const E = new THREE.Euler(), set = (b, x, y, z) => { const n = rig.nb(b); if (n) n.quaternion.setFromEuler(E.set(x, y, z, 'YXZ')); };
    set('spine', 0, 0, 0); set('chest', 0, 0, 0); set('upperChest', -0.05, 0, 0);
    set('neck', -0.05, 0, 0.18 * k); set('head', -0.08, 0, 0.3 * k);
    if (!a.safe) { const up = Math.min(1, u * 1.6) * k; set('rightUpperArm', -0.3 * up, 0, -1.28 + 2.5 * up); set('rightLowerArm', 0, -0.3 * up, 0); }
    rig.vrm.humanoid.update(); rig.vrm.scene.updateMatrixWorld(true);
    rig.vrm.scene.traverse((o) => { if (o.isMesh) o.layers.enable(SH_LAYER); }); // (the breakout and the figure bake set her layers: the silhouette came out empty)
    const cam = shadow.cam; cam.copy(camera); cam.layers.set(SH_LAYER);
    const vis = rig.vrm.scene.visible; rig.vrm.scene.visible = true;
    const keepBg = scene.background, keepOv = scene.overrideMaterial, plane = shadow.plane.visible;
    scene.background = null; scene.overrideMaterial = shadow.white; shadow.plane.visible = false;
    const keepRT = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    renderer.setRenderTarget(shadow.rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
    renderer.setRenderTarget(keepRT); renderer.setClearColor(cc, ca);
    scene.background = keepBg; scene.overrideMaterial = keepOv; shadow.plane.visible = plane; rig.vrm.scene.visible = vis;
    for (const [b, q] of keep) if (q) rig.nb(b).quaternion.copy(q);
    rig.vrm.humanoid.update(); rig.vrm.scene.updateMatrixWorld(true);
    // the plane: the camera's frame at the wall, the silhouette larger and thrown left and up (the lamp is on the right)
    const D = camera.position.z + 1.36, fov = THREE.MathUtils.degToRad(camera.fov), h = 2 * D * Math.tan(fov / 2), w = h * camera.aspect;
    const fwd = new V3(0, 0, -1).applyQuaternion(camera.quaternion);
    shadow.plane.position.copy(camera.position).addScaledVector(fwd, D); shadow.plane.quaternion.copy(camera.quaternion); shadow.plane.scale.set(w, h, 1);
    const em = eyeClient(), hr = hostRect(), cxu = (em.mid.x - hr.left) / hr.width, cyu = 1 - (em.mid.y - hr.top) / hr.height + 0.12, s = 1.22;
    const t = shadow.rt.texture; t.repeat.set(1 / s, 1 / s); t.offset.set(cxu * (1 - 1 / s) + 0.085, cyu * (1 - 1 / s) - 0.035);
    shadow.mat.opacity = shadow.op * (a.safe ? 0.28 : 0.55) * Math.min(1, k);
  }


  // ================= 咒怨 (Ju-On): approach, hair over the face, the face under the desk, hair from above, the snap stare =================
  const juEmit = (kind, phase, extra = {}) => {
    const p = { kind, phase, ...extra };
    try { window.WW?.bus?.emit?.('stage:corrupt', p); } catch (e) { /* listeners */ }
    try { window.WW?.audio?.corrupt?.(kind, p); } catch (e) { /* audio */ }
    emit('corrupt', p);
  };
  // her materials scaled darker (she stands in the dark of the room); 1 restores
  const dimState = { k: 1, mats: null };
  function herDim(k, per = null) {
    if (!dimState.mats) {
      dimState.mats = [];
      rig.vrm.scene.traverse((o) => { if (!o.isMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m?.uniforms?.litFactor && !dimState.mats.some((e) => e.m === m)) dimState.mats.push({ m, lit: m.uniforms.litFactor.value.clone(), shade: m.uniforms.shadeColorFactor?.value.clone() }); });
    }
    dimState.k = k; dimState.per = per;
    for (const e of dimState.mats) { const kk = k * (per ? per(e.m.name || '') : 1); e.m.uniforms.litFactor.value.copy(e.lit).multiplyScalar(kk); if (e.shade) e.m.uniforms.shadeColorFactor.value.copy(e.shade).multiplyScalar(kk); }
  }

  // ---- approach() ----
  const APR_FROM = { dark: [-1.02, -1.3], corner: [-1.02, -1.3], window: [-0.72, -1.1], behind: [-0.2, -0.66] };
  const _ae = new THREE.Euler(), _aq = new THREE.Quaternion(), _av = new V3(), _av2 = new V3();
  const setB = (b, x, y, z) => { const n = rig.nb(b); if (n) n.quaternion.setFromEuler(_ae.set(x, y, z, 'YXZ')); };
  // point a bone (its rest axis: +x for the left arm, -x for the right) along a world direction, then twist about itself
  function aimB(name, dirW, axis, twist = 0) {
    const b = rig.nb(name); if (!b) return;
    const pq = b.parent.getWorldQuaternion(_aq).invert();
    const dl = _av.copy(dirW).applyQuaternion(pq).normalize();
    b.quaternion.setFromUnitVectors(_av2.set(axis, 0, 0), dl);
    if (twist) b.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(_av2.set(axis, 0, 0), twist));
  }
  function aprPose(st) {
    const v = st.v, cam = camera.position, yaw = Math.atan2(cam.x - st.feet.x, cam.z - st.feet.z) + v.yaw;
    const hips = rig.nb('hips');
    hips.position.copy(rig.hipRest).add(st.off);
    hips.quaternion.setFromEuler(_ae.set(0, yaw, v.lean * 0.4, 'YXZ'));
    const lift = apr.lift && apr.cur === st ? apr.lift.k : 0, down = v.down * (1 - lift) + -0.08 * lift, hunch = v.hunch * (1 - 0.55 * lift);
    setB('spine', hunch * 0.36, 0, v.lean * 0.5); setB('chest', hunch * 0.32, 0, v.lean * 0.3); setB('upperChest', hunch * 0.3, 0, 0);
    setB('neck', down * 0.42, v.turn * 0.4, v.tilt * 0.4); setB('head', down * 0.58, v.turn * 0.6, v.tilt * 0.6);
    if (lift > 0) { // the face comes up square to the lens
      const head = rig.nb('head'), hp = head.getWorldPosition(new V3()), m = new THREE.Matrix4().lookAt(camera.position, hp, new V3(0, 1, 0));
      const qa = new THREE.Quaternion().setFromRotationMatrix(m), pq = head.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      head.quaternion.slerp(pq.multiply(qa), lift);
    }
    setB('leftShoulder', 0, 0, -v.sh[0]); setB('rightShoulder', 0, 0, v.sh[1]);
    for (const n of ['leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot']) rig.nb(n)?.quaternion.identity();
    // the arms hang, but not as arms hang
    const fwd = _av2.set(Math.sin(yaw), 0, Math.cos(yaw)).clone(), right = new V3(fwd.z, 0, -fwd.x);
    for (const [side, ax, a] of [['left', 1, v.armL], ['right', -1, v.armR]]) {
      const out = right.clone().multiplyScalar(-ax), D = new V3(0, -1, 0).addScaledVector(fwd, a.fwd).addScaledVector(out, a.out).normalize();
      aimB(side + 'UpperArm', D, ax, a.twist);
      const D2 = D.clone().addScaledVector(fwd, a.elbow).normalize(); // elbow < 0: the forearm bends backwards
      aimB(side + 'LowerArm', D2, ax, a.twist2 || 0);
      aimB(side + 'Hand', D2.clone().addScaledVector(fwd, a.wrist || 0).normalize(), ax, a.twist3 || 0);
    }
    rig.root.updateMatrixWorld(true);
  }
  // the eyes on the lens, looking up from under the hair (no smoothing: she is posed, not animated)
  function aprEyes() {
    const head = rig.nb('head'), hq = head.getWorldQuaternion(new THREE.Quaternion()).invert();
    const eyeW = rig.nb('leftEye').getWorldPosition(new V3()).add(rig.nb('rightEye').getWorldPosition(new V3())).multiplyScalar(0.5);
    const dir = camera.position.clone().sub(eyeW).applyQuaternion(hq);
    const yaw = clamp(Math.atan2(dir.x, dir.z), -0.34, 0.34), pit = clamp(Math.atan2(dir.y, Math.hypot(dir.x, dir.z)), -0.25, 0.3);
    const q = new THREE.Quaternion().setFromEuler(_ae.set(-pit, yaw, 0, 'YXZ'));
    rig.nb('leftEye').quaternion.copy(q); rig.nb('rightEye').quaternion.copy(q);
  }
  const mouthDark = (name) => (/FaceMouth/.test(name) ? 0.2 : 1);
  const aprTone = (name) => (/HAIR|Hair/.test(name) ? 0.42 : /FaceMouth/.test(name) && apr.lift ? 0.18 : /^Tops|^Body/.test(name) ? 0.5 : 1); // wet black-brown hair; the open mouth a dark hole; the shirt in the hair's shade
  function aprHook() { const st = apr.cur; if (!st) return; aprPose(st); aprEyes(); }
  function aprFill(P) {
    P.gaze.copy(camera.position); P.headFollow = 0; P.still = 1; P.noise = 0; P.breath = 0.15; P.blink = false; P.penHeld = 0; P.mugHeld = 0;
    P.lid = 0; P.eyesWide = true; P.fixate = 'lock';
  }
  // a pose for step i of n: each a little differently wrong
  function aprVariant(R, i, n) {
    const last = i === n - 1, f = i / Math.max(1, n - 1);
    const arm = (k) => ({ fwd: R.range(-0.18, 0.06), out: R.range(-0.02, 0.1), twist: R.range(-0.6, 0.6), elbow: 0, wrist: R.range(-0.2, 0.2), twist3: R.range(-0.8, 0.8), ...k });
    const wrongs = [
      () => ({ armR: arm({ elbow: -0.55, twist: 1.6 }) }), // the right elbow bent the wrong way, the palm turned out
      () => ({ armL: arm({ fwd: -0.32, twist: -2.2, twist3: 1.4 }) }), // the left arm hanging behind her, twisted round
      () => ({ sh: [0.42, -0.05] }), // one shoulder fallen, that arm too long
      () => ({ armL: arm({ elbow: -0.45 }), armR: arm({ elbow: -0.5 }) }), // both elbows back
      () => ({ armR: arm({ fwd: 0.25, out: -0.12, twist: 2.4, wrist: 0.9 }) }), // the right hand hanging in front of her, palm out, wrist bent up
    ];
    const v = { hunch: R.range(0.75, 1.0), down: last ? 1.05 : R.range(0.85, 1.15), tilt: (i % 2 ? 1 : -1) * R.range(0.18, 0.38), turn: R.range(-0.12, 0.12), lean: R.range(-0.08, 0.08), yaw: R.range(-0.15, 0.15), sh: [R.range(0, 0.12), R.range(0, 0.12)], armL: arm({}), armR: arm({}) };
    Object.assign(v, wrongs[(i + (R() * wrongs.length | 0)) % wrongs.length]());
    if (i >= n - 3) { v.down = R.range(0.3, 0.42); v.hunch = R.range(0.1, 0.22); v.tilt *= 0.7; } // near: the face to you, behind the hair (bowed further showed only her crown)
    if (last) { v.down = 0.36; v.hunch = 0.12; v.tilt = 0.2; }
    return v;
  }
  // where she is at step i (feet on the floor while her legs could show; nearer, her head is placed and the rest follows)
  function aprPlace(i, n, from) {
    const cam = camera.position, last = i === n - 1, pen = i === n - 2;
    if (last) return { head: new V3(cam.x + 0.004, cam.y - 0.07, cam.z - 0.5) };
    if (pen) return { head: new V3(0.03, 1.42, 0.55) }; // level with the lens: her face behind the hair, not her crown
    const mid = [-0.18, -0.6], k = n - 2 <= 1 ? 0 : i / (n - 3);
    const e = k * k * 0.35 + k * 0.65; // a little faster towards the end
    const x = from[0] + (mid[0] - from[0]) * e + Math.sin(e * Math.PI) * 0.1, z = from[1] + (mid[1] - from[1]) * e;
    return { feet: new V3(x, 0, z) };
  }
  function aprBuild(st) {
    st.off = new V3(); st.feet = st.place.feet ? st.place.feet.clone() : new V3(st.place.head.x, 0, st.place.head.z - 0.3);
    if (st.place.feet) { st.off.set(st.feet.x, 0, st.feet.z); return; }
    // head target: pose at the origin, measure, move
    aprPose(st);
    const h = rig.nb('head').getWorldPosition(new V3()), hd = new V3(0, 0.09, 0.03); // head bone -> eye line, roughly
    st.off.copy(st.place.head).sub(h).sub(hd);
  }
  function aprCut(n, k, cutMs, then) {
    cutEl.style.display = ''; try { window.WW?.audio?.cut?.('silence', cutMs); } catch (e) { /* audio */ }
    try {
      const st = apr.steps[k]; apr.cur = st; aprBuild(st);
      rig.hairFrontDir = camera.position.clone().sub(rig.nb('head').getWorldPosition(new V3()));
      rig.hairFront = st.hairF ?? 1;
      herDim(st.dim, aprTone); rig.unc.claw = st.claw;
      cur.to = k >= n - 3 ? 1 : 0; cur.k = cur.to; cur.part = 0;
      bangsTo(k >= n - 3 ? 1 : 0.6, true);
      rig.resetPhysics?.();
      for (let j = 0; j < (st.settle ?? 50); j++) perf.update(1 / 60); // the hair falls over her face while it is dark
      closeFocus(); render();
      juEmit('approach', 'step', { n: k + 1, of: n, beat: 'cut', last: k === n - 1 });
      then?.();
    } catch (e) { console.error('[stage] approach', e); }
    setTimeout(() => { if (apr.on) cutEl.style.display = 'none'; }, cutMs);
  }
  function approach(o = {}) {
    if (o === false || o === null) { aprEnd(); return Promise.resolve({ name: 'approach', done: false }); }
    aprEnd(true);
    const sf = safe(), n = clamp(Math.round(o.steps ?? 6), 3, 9), from = Array.isArray(o.from) ? o.from : APR_FROM[o.from] || APR_FROM.dark;
    const R = makeRng(o.seed ?? 1031), cutMs = o.cutMs ?? (sf ? 140 : 50), gap = o.stepMs ?? 1300;
    const runId = ++apr.runId;
    apr.steps = [...Array(n).keys()].map((i) => ({ i, place: aprPlace(i, n, from), v: aprVariant(R, i, n), dim: 0.32 + 0.68 * Math.pow(i / (n - 1), 1.6), claw: 0.45 + 0.5 * (i / (n - 1)) }));
    // hidden from her room: the stage owns her now
    for (const l of ['head', 'body']) if (perf.layers[l]) perf._stop(l, false);
    perf.gaze(null); perf.leanOv = null; perf.corrOv = null; perf.bodyFrozen = false; if (rig.frozen) perf.recover({});
    perf.special = { type: 'pose', fill: aprFill, apr: true }; rig.poseHook = aprHook; apr.on = true;
    figInit(); if (figs.occ) figs.occ.visible = true; // the chair, the lamp, the books: she can be behind them
    stareFace(true, 'stare'); rig.scareTilt = 0;
    juEmit('approach', 'start', { steps: n });
    if (o.manual) return Promise.resolve({ name: 'approach', manual: true }); // test: stepped by _aprAt
    return new Promise((res) => {
      apr.res = res;
      const at = (ms, fn) => apr.timers.push(setTimeout(() => { if (apr.runId === runId) fn(); }, ms));
      let t = 0;
      for (let k = 0; k < n; k++) {
        const kk = k;
        at(t, () => aprCut(n, kk, cutMs, kk === n - 1 ? () => aprLast(runId, o) : null));
        t += k === 0 ? gap * 1.25 : gap * (1 - 0.1 * k) * R.range(0.82, 1.12);
      }
    });
  }
  // the last cut: her face fills the page, head down, the hair over it. Then it lifts.
  function aprLast(runId, o) {
    const at = (ms, fn) => apr.timers.push(setTimeout(() => { if (apr.runId === runId) fn(); }, ms));
    const sf = safe(), holdMs = o.holdMs ?? 700, liftMs = o.liftMs ?? 520;
    at(holdMs, () => {
      apr.lift = { k: 0, t0: performance.now(), ms: liftMs };
      rig.hairFront = 0.35; bangsTo(0.4); // most of the hair falls away from her face as it comes up; some stays over it
      juEmit('approach', 'step', { beat: 'lift' });
      if (!sf) peSet('approach', true, { both: true, blood: 1 }); else rig.setIrisWarp(...DEAD_WARP);
      apr.side = o.side ?? 1;
    });
    at(holdMs + liftMs + (o.tearDelay ?? 380), () => {
      juEmit('approach', 'step', { beat: 'tear' });
      corrupt('tear', { ms: o.tearMs ?? 1500, k: 1.2 }).then(() => {
        if (apr.runId !== runId) return;
        juEmit('approach', 'end', {});
        const r = apr.res; apr.res = null; r?.({ name: 'approach', done: true });
      });
    });
  }
  function aprStep() {
    const L = apr.lift; if (!apr.on || !L) return;
    const u = L.fixed ?? clamp((performance.now() - L.t0) / L.ms, 0, 1);
    L.k = u < 1 ? u * u * (3 - 2 * u) : 1;
    cur.part = 0.55 * L.k; // the strands part round her face, not all of them
    // the face comes up still: no expression, mouth closed, the photo eyes on you
    rig.setMorph('Fcl_MTH_Fun', 0); rig.setMorph('Fcl_MTH_E', 0); rig.setMorph('Fcl_MTH_A', 0); rig.setMorph('Fcl_MTH_Sorrow', 0.25 * L.k); rig.setMorph('Fcl_MTH_Down', 0.1 * L.k);
    if (dimState.k !== 1 || apr.lift) herDim(Math.max(dimState.k, 0.85), aprTone);
  }
  function aprEnd(quiet) {
    for (const t of apr.timers) clearTimeout(t); apr.timers = [];
    if (!apr.on) return;
    apr.on = false; apr.cur = null; apr.lift = null; rig.poseHook = null; peSet('approach', false); bangsTo(0, true); cutEl.style.display = 'none'; cur.to = 0; cur.k = 0; cur.part = 0;
    rig.hairFront = 0; rig.hairFrontDir = null; herDim(1); rig.unc.claw = 0;
    stretchSet(0, 1); for (const k of ['Fcl_MTH_A', 'Fcl_MTH_Fun', 'Fcl_MTH_E', 'Fcl_EYE_Surprised', 'Fcl_EYE_Spread']) rig.setMorph(k, 0);
    rig.setIrisWarp(null); rig.setTears(false); stareFace(false);
    if (corr.act.tear) corrStop('tear');
    if (figs.occ && !figs.list.length) figs.occ.visible = false;
    perf.special = null; perf.recover({}); rig.resetPhysics?.(); snapPose(40);
    if (!quiet) juEmit('approach', 'end', { cancelled: true });
    const r = apr.res; apr.res = null; r?.({ name: 'approach', done: false });
  }

  // ---- hangFace(): screenshot step 4. In one frame she hangs upside down from the top of the frame, her face close
  // to the lens (chin at the top edge, forehead lower), her hair hanging down past it, wet and heavy; the chair below
  // empty. Expressionless, mouth shut, her own eyes wide on you, no blink (no photo eyes). Cold, dim light from below
  // (the screen), the frame a little darker. Off: a hard cut back to her writing at the desk.
  const hang = { on: false, keep: null, t0: 0, timer: 0, res: null, off: new V3() };
  const HANG_FACE = { Fcl_EYE_Spread: 0.5, Fcl_EYE_Surprised: 0.75, Fcl_BRW_Angry: 0, Fcl_BRW_Sorrow: 0, Fcl_BRW_Fun: 0, Fcl_BRW_Joy: 0, Fcl_MTH_A: 0, Fcl_MTH_E: 0, Fcl_MTH_Fun: 0, Fcl_MTH_Joy: 0, Fcl_MTH_Sorrow: 0, Fcl_MTH_Down: 0, Fcl_MTH_Up: 0, Fcl_MTH_Small: 0.3, Fcl_MTH_Close: 0, Fcl_EYE_Close: 0, Fcl_EYE_Close_L: 0, Fcl_EYE_Close_R: 0, Fcl_EYE_Joy: 0, Fcl_EYE_Fun: 0 };
  function hangFill(P) {
    P.gaze.copy(camera.position); P.headFollow = 0; P.still = 1; P.noise = 0; P.breath = 0.12; P.blink = false; P.penHeld = 0; P.mugHeld = 0;
    P.lid = 0; P.eyesWide = true; P.fixate = 'lock';
  }
  function hangPose() {
    const cam = camera.position, hips = rig.nb('hips');
    hips.position.copy(rig.hipRest).add(hang.off);
    // upside down, facing the lens: turned to it, then half a turn about the line of sight
    const yaw = Math.atan2(cam.x - hang.off.x, cam.z - hang.off.z);
    hips.quaternion.setFromEuler(_ae.set(0, yaw, 0, 'YXZ')).multiply(_aq.setFromAxisAngle(_av.set(0, 0, 1), Math.PI));
    for (const n of ['spine', 'chest', 'upperChest', 'neck', 'leftShoulder', 'rightShoulder', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot']) rig.nb(n)?.quaternion.identity();
    rig.root.updateMatrixWorld(true);
    // her arms along her body, up out of the frame
    for (const [side, ax] of [['left', 1], ['right', -1]]) { const up = new V3(ax * 0.08, 1, 0).normalize(); aimB(side + 'UpperArm', up, ax); aimB(side + 'LowerArm', up, ax); aimB(side + 'Hand', up, ax); }
    // the face square to the lens, the crown to the floor
    const head = rig.nb('head'); rig.root.updateMatrixWorld(true);
    const hp = head.getWorldPosition(new V3()), m = new THREE.Matrix4().lookAt(cam, hp, new V3(0, -1, 0));
    head.quaternion.copy(head.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(new THREE.Quaternion().setFromRotationMatrix(m)));
    rig.root.updateMatrixWorld(true);
  }
  // the light on her: the screen under the frame. Her toon shading is flat, so the fall-off is drawn: the sockets sunk
  // in shadow under the brow (the iris kept), her chin side (the top) going dark, a faint cold lift on the forehead
  function hangDraw() {
    if (!hang.on) { if (hang.drawn) { hang.c.setTransform(1, 0, 0, 1, 0, 0); hang.c.clearRect(0, 0, hang.cv.width, hang.cv.height); hang.drawn = false; } return; }
    if (!hang.cv) { hang.cv = document.createElement('canvas'); Object.assign(hang.cv.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' }); root.insertBefore(hang.cv, teye.cv || cur.cv || fx); hang.c = hang.cv.getContext('2d'); }
    const W = gl.width, H = gl.height; if (hang.cv.width !== W || hang.cv.height !== H) { hang.cv.width = W; hang.cv.height = H; }
    const c = hang.c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    const pL = curProj(rig.eyeWorld('left')), pR = curProj(rig.eyeWorld('right')), iod = Math.hypot(pL[0] - pR[0], pL[1] - pR[1]), mx = (pL[0] + pR[0]) / 2, my = (pL[1] + pR[1]) / 2;
    const S = (r, a, k = 'rgba(3,4,8,') => `${k}${a})`;
    const t = (performance.now() - hang.t0) / 1000;
    // the top of the frame (her chin and mouth, her neck going up out of it) falls off into black
    let g = c.createLinearGradient(0, 0, 0, my - iod * 0.25); g.addColorStop(0, S(0, 0.95)); g.addColorStop(0.45, S(0, 0.72)); g.addColorStop(0.8, S(0, 0.3)); g.addColorStop(1, S(0, 0));
    c.fillStyle = g; c.fillRect(0, 0, W, my - iod * 0.25);
    // her forehead (below the eyes) in the dark too: the light only grazes up from under the frame
    g = c.createLinearGradient(0, my + iod * 0.3, 0, my + iod * 1.6); g.addColorStop(0, S(0, 0)); g.addColorStop(0.5, S(0, 0.42)); g.addColorStop(1, S(0, 0.6));
    c.fillStyle = g; c.fillRect(0, my + iod * 0.3, W, H);
    // the frame's edges dark
    g = c.createRadialGradient(mx, my, iod * 0.8, mx, my, Math.max(W, H) * 0.7); g.addColorStop(0, S(0, 0)); g.addColorStop(1, S(0, 0.6));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // the sockets: deep shadow all round each eye (the crease under it, upside down, drowned in it), the white left lit
    for (const p of [pL, pR]) {
      c.save(); c.translate(p[0], p[1] + iod * 0.03); c.scale(1, 0.74);
      g = c.createRadialGradient(0, 0, iod * 0.15, 0, 0, iod * 0.56); g.addColorStop(0, S(0, 0)); g.addColorStop(0.18, S(0, 0.5)); g.addColorStop(0.45, S(0, 0.82)); g.addColorStop(0.75, S(0, 0.45)); g.addColorStop(1, S(0, 0));
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, iod * 0.56, 0, Math.PI * 2); c.fill(); c.restore();
    }
    g = c.createRadialGradient(mx, my - iod * 0.3, 0, mx, my - iod * 0.3, iod * 0.42); g.addColorStop(0, S(0, 0.35)); g.addColorStop(1, S(0, 0)); // down the nose (up, here)
    c.fillStyle = g; c.fillRect(mx - iod, my - iod, iod * 2, iod * 1.2);
    // the long locks beside her face (the model's are flat cards: two slabs): strands over them, dark gaps between the
    // clumps, a dim sheen along a few, loose ones past their edges
    if (!hang.pn) { const R = makeRng(868); hang.pn = []; for (const side of [-1, 1]) for (let i = 0; i < 90; i++) { const cl = Math.floor(i / 9); hang.pn.push({ side, x: 0.98 + (cl + R.range(0.05, 0.95)) * 0.07, y: R.range(-0.25, 0.35), w: R.range(0.004, 0.013), a: R.range(0.45, 0.95), sh: R() < 0.12, bend: R.range(-0.08, 0.08), gap: i % 9 === 0, ph: R() * 6.28, fly: R() < 0.06 }); } }
    for (const q of hang.pn) {
      const x0 = mx + q.side * q.x * iod, y0 = my + q.y * iod, sw = Math.sin(t * 0.33 + q.ph) * iod * 0.006, x1 = x0 + q.bend * iod + sw, lw = Math.max(0.7, q.w * iod);
      if (q.gap) { c.strokeStyle = 'rgba(2,2,4,0.42)'; c.lineWidth = lw * 3.2; c.beginPath(); c.moveTo(x0, y0 + iod * 0.1); c.quadraticCurveTo(x0 + q.bend * iod * 0.5, (y0 + H) / 2, x1, H + 4); c.stroke(); continue; }
      const col = q.sh ? [98, 80, 74, 0.26] : [16, 10, 10, q.a], gg = c.createLinearGradient(0, y0, 0, y0 + iod * 0.45); gg.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},0)`); gg.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},${col[3].toFixed(2)})`); // (they come out of the hair mass: no hard start)
      c.strokeStyle = gg; c.lineWidth = q.sh ? lw * 0.6 : lw;
      c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0 + q.bend * iod * 0.5, (y0 + H) / 2, x1, H + 4); c.stroke();
      if (q.fly) { c.strokeStyle = 'rgba(20,13,12,0.55)'; c.lineWidth = Math.max(0.6, lw * 0.5); const fx = mx + q.side * (q.x + 0.66) * iod; c.beginPath(); c.moveTo(x0, y0 + iod * 0.4); c.quadraticCurveTo(fx, y0 + iod * 0.7, fx + q.side * iod * 0.05 + sw, y0 + iod * 1.3); c.stroke(); }
    }
    // wet strands stuck to her skin: from the hairline (below) up across the forehead, one over her left eye
    if (!hang.st) { const R = makeRng(1031); hang.st = []; for (let i = 0; i < 9; i++) hang.st.push({ x: R.range(-0.7, 0.7), r: R.range(0.75, 1.5), bend: R.range(-0.35, 0.35), w: R.range(0.006, 0.016), a: R.range(0.55, 0.9), ph: R() * 6.28, eye: false }); for (let i = 0; i < 3; i++) hang.st.push({ x: -0.32 + i * 0.03, r: 1, bend: 0.12 + i * 0.05, w: 0.022 - i * 0.005, a: 0.9, ph: i, eye: true, eo: (i - 1) * 0.035 }); }
    const dx = pR[0] - pL[0], dy = pR[1] - pL[1], ux = dx / iod, uy = dy / iod; // along the eye line; the face's "down" (to her hairline) is +y here
    const hair = [mx + (-uy) * 0, my + iod * 1.25];
    c.lineCap = 'round';
    for (const st of hang.st) {
      const x0 = hair[0] + ux * st.x * iod * 0.9, y0 = hair[1] + Math.abs(st.x) * iod * 0.25;
      const tx = st.eye ? pL[0] + ux * iod * (0.05 + st.eo) : x0 + ux * st.bend * iod, ty = st.eye ? pL[1] - iod * (0.1 + st.eo) : y0 - st.r * iod * 0.55;
      const cx = (x0 + tx) / 2 + st.bend * iod * 0.3 + Math.sin(t * 0.3 + st.ph) * iod * 0.004, cy = (y0 + ty) / 2;
      const lw = Math.max(0.8, st.w * iod * (st.eye ? 1.4 : 1));
      g = c.createLinearGradient(x0, y0, tx, ty); g.addColorStop(0, `rgba(20,14,13,${st.a})`); g.addColorStop(0.8, `rgba(20,14,13,${st.a * 0.8})`); g.addColorStop(1, 'rgba(20,14,13,0)');
      c.strokeStyle = g; c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, tx, ty); c.stroke();
      c.strokeStyle = 'rgba(120,126,140,0.12)'; c.lineWidth = lw * 0.35; c.beginPath(); c.moveTo(x0 + lw * 0.3, y0); c.quadraticCurveTo(cx + lw * 0.3, cy, tx, ty); c.stroke(); // (wet: a thin cold sheen)
    }
    // fine flyaways at the hairline
    c.strokeStyle = 'rgba(24,17,16,0.5)'; c.lineWidth = Math.max(0.6, iod * 0.004);
    for (let i = 0; i < 14; i++) { const u = (i / 13 - 0.5) * 1.8, x0 = hair[0] + ux * u * iod, y0 = hair[1] + Math.abs(u) * iod * 0.2 + iod * 0.05; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0 + ((i * 37) % 11 - 5) * iod * 0.012, y0 - iod * 0.1, x0 + ((i * 53) % 9 - 4) * iod * 0.02, y0 - iod * (0.12 + (i % 4) * 0.04)); c.stroke(); }
    hang.drawn = true;
  }
  function hangHook() { if (!hang.on) return; hangPose(); aprEyes(); const em = rig.vrm.expressionManager; em?.setValue('blinkLeft', 0); em?.setValue('blinkRight', 0); // (her eyes were solved before she was turned over, 'looking down': the lids followed them half shut)
    for (const k in HANG_FACE) rig.setMorph(k, HANG_FACE[k]); const t = (performance.now() - hang.t0) / 1000; rig.hairHang = { x: 0.035 * Math.sin(t * 0.37), z: 0.02 * Math.sin(t * 0.23 + 1.3) }; }
  // where her eyes go: on the line through the frame at eyeY (0 top .. 1 bottom), near enough that the chin-to-eye
  // span is about a third of the frame; on a narrow frame, far enough for the whole face to fit across it
  function hangPlace(ho = {}) {
    const vt = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), asp = camera.aspect || 16 / 9;
    const d = ho.d ?? Math.max(0.62, 0.2 / (0.86 * 2 * vt * asp));
    const ndc = new V3(2 * (ho.eyeX ?? 0.33) - 1, 1 - 2 * (ho.eyeY ?? 0.34), 0.5).unproject(camera).sub(camera.position).normalize();
    const fwd = camera.getWorldDirection(new V3()), k = d / Math.max(0.2, ndc.dot(fwd));
    return camera.position.clone().addScaledVector(ndc, k);
  }
  function hangFace(on = true, ho = {}) {
    if (!on) { hangEnd(); return Promise.resolve({ name: 'hang_face', on: false }); }
    if (hang.on) { clearTimeout(hang.timer); if (ho.hold > 0) hang.timer = setTimeout(() => hangEnd(), ho.hold); return Promise.resolve({ name: 'hang_face', on: true }); }
    if (apr.on) aprEnd(true);
    for (const l of ['head', 'body']) if (perf.layers[l]) perf._stop(l, false);
    perf.gaze(null); perf.leanOv = null; perf.corrOv = null; perf.bodyFrozen = false; if (rig.frozen) perf.recover({});
    if (lstate.stare) stareFace(false);
    hang.keep = { hipQ: rig.nb('hips').quaternion.clone(), dim: [dimState.k ?? 1, dimState.per || null], cold: lstate.coldHer || 0, camDim: camState.dim ?? 1, vis: rig.vrm.scene.visible };
    hang.on = true; hang.t0 = performance.now(); camState.dim = (camState.dim ?? 1) * 0.82;
    perf.special = { type: 'pose', fill: hangFill, hang: true }; rig.poseHook = hangHook;
    bangsTo(0, true); rig.hairFront = 0; rig.hairFrontDir = null; rig.hairFall = 0; rig.hairBack = 0;
    peSet('stare', false); peSet('peek', false);
    lstate.coldHer = 1; applyLights(); herDim(0.42, (n) => (/HAIR|Hair/.test(n) ? 0.9 : /FaceMouth/.test(n) ? 0.5 : /EyeWhite/.test(n) ? 0.78 : 1));
    // upside down her brows and lid creases curve like a smile and the big toon irises read googly: no brows, no
    // catchlight, the iris and pupil ~55% so the white shows all round it (fixed, too wide), no glint in it
    hang.keep.irisArgs = rig._irisArgs ? [...rig._irisArgs] : null; hang.keep.hid = [];
    rig.vrm.scene.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m && /FaceBrow|EyeHighlight/.test(m.name || '') && m.visible) { hang.keep.hid.push(m); m.visible = false; } });
    if (!safe()) { rig.setIrisWarp(null); rig.setIrisWarp(0.55, 0, 0.8, 'cut', 0.72, 0.3); }
    // her hair from the scalp (the bottom of her head now) straight down past the frame: the drawn strands over the model's
    if (!cur.clumps) curBuild(); cur.to = 1; cur.k = 1; cur.part = 0;
    // place: pose once where she is, measure her eyes, move her so they land on the spot
    hang.off.set(0, 0, 0); rig.root.updateMatrixWorld(true); hangPose();
    const want = hangPlace(ho); for (let it = 0; it < 4; it++) { hangPose(); hang.off.add(want.clone().sub(eyesMid())); } hangPose(); // (her head turns to the lens as she moves: a few passes)
    hang.dbg = { want: want.toArray() };
    rig.hairHang = { x: 0, z: 0 }; rig.resetPhysics?.();
    for (let i = 0; i < 70; i++) perf.update(1 / 45); // her hair falls before anyone sees it (kept cheap: it must paint before the OS grabs the frame)
    rig.vrm.scene.visible = true; render(); hangDraw();
    emit('hang_face', { on: true });
    return new Promise((res) => { hang.res = res; if (ho.hold !== 0) hang.timer = setTimeout(() => hangEnd(), ho.hold > 0 ? ho.hold : 30000); });
  }
  function hangEnd() {
    clearTimeout(hang.timer);
    if (!hang.on) return;
    hang.on = false; const K = hang.keep; hang.keep = null;
    rig.poseHook = null; perf.special = null; rig.hairHang = null; rig._hairKey = null; rig.nb('hips').quaternion.copy(K.hipQ); // (the pose engine leaves the hips' turn alone: she sat upside down)
    for (const k in HANG_FACE) rig.setMorph(k, 0); hangDraw(); for (const m of K.hid || []) m.visible = true; rig.setIrisWarp(null); if (K.irisArgs) rig.setIrisWarp(...K.irisArgs); cur.to = 0; cur.k = 0; cur.part = 0;
    camState.dim = K.camDim; lstate.coldHer = K.cold; applyLights(); herDim(K.dim[0], K.dim[1]); rig.vrm.scene.visible = K.vis;
    perf.recover({}); perf.gaze(null);
    // back at the page, head down, writing, as if nothing happened (not an idle clip with the pen at her chin)
    for (const l of ['head', 'body']) if (perf.layers[l] && perf.layers[l].name !== 'write') perf._stop(l, false);
    try { perf.play('write', { now: true, ms: 9000 }); } catch (e) { /* the base fills in */ }
    perf.softUntil = 0; perf.typing?.(false); perf._fillBase(perf.P); rig.snapAll(perf.P); rig.resetPhysics?.(); rig.blink.t = -1; rig.blink.wL = rig.blink.wR = 0; snapPose(40);
    emit('hang_face', { on: false });
    const r = hang.res; hang.res = null; r?.({ name: 'hang_face', done: true });
  }

  // ---- hairOverFace(): the head bowed, the hair hanging forward over her face, heavy, in strands ----
  function hairOverFace(on = true, o = {}) {
    clearTimeout(hof.timer);
    hof.to = on ? clamp(o.k ?? 1, 0, 1) * (safe() ? 0.6 : 1) : 0;
    cur.to = on && o.strands ? 1 : 0; cur.part = 0; if (o.snap) cur.k = cur.to;
    bangsTo(on ? hof.to : 0, o.snap || absent.on);
    if (on) { perf.gaze(() => camera.position.clone(), { hold: o.ms > 0 ? o.ms + 300 : -1, blink: false, follow: 0.5, slow: 0.25 }); stareFace(true, 'stare'); }
    else { perf.gaze(null); if (!scare.on) stareFace(false); }
    if (o.snap || absent.on) { hof.k = hof.to; perf.hairFaceK = hof.k; rig.hairFront = hof.k; rig.resetPhysics?.(); snapPose(70); }
    if (on && o.ms > 0) hof.timer = setTimeout(() => hairOverFace(false), o.ms);
    juEmit('hairOverFace', on ? 'start' : 'end', { ms: o.ms || 0 });
    return Promise.resolve({ name: 'hair_over_face', on: !!on });
  }
  function hofStep(dt) {
    if (hof.k === hof.to && !hof.k) return;
    hof.k += (hof.to - hof.k) * (1 - Math.exp(-dt / (hof.to > hof.k ? 0.45 : 0.6)));
    if (Math.abs(hof.k - hof.to) < 0.003) hof.k = hof.to;
    perf.hairFaceK = hof.k; if (!apr.on && !perf.corrOv) rig.hairFront = 0.7 * hof.k;
  }


  // ---- the hair over her face, strand by strand: drawn over her render from where her head is on screen. The model's
  // hair gives the mass; this gives the strands (wet, heavy, a few stray), hanging straight down in front of the face ----
  function curBuild() {
    // locks, not lines: strands spread at the root and run together towards the tip; the gaps between locks are where her face shows
    const R = makeRng(cur.seed); cur.clumps = [];
    // every strand starts at its own depth inside the hair (s0) and fades in from there: no line where they all begin
    for (let i = 0; i < 22; i++) {
      let u = -0.5 + (i + R.range(0.1, 0.9)) / 22;
      if (u > -0.29 && u < -0.12) { if (R() < 0.75) continue; } // the gap one eye looks through
      const w = R.range(0.014, 0.072), cl = { u, w, tipU: u + R.range(-0.04, 0.04), len: R.range(0.27, 0.5), ph: R() * 6.28, s0: R.range(0, 0.3), strands: [] };
      const ns = Math.round(R.range(6, 34) * (0.6 + w * 8));
      for (let j = 0; j < ns; j++) { const r = (R() + R() - 1) * 0.6; cl.strands.push({ r, l: R.range(0.7, 1.1), th: R.range(0.22, 1.35), a: R.range(0.3, 0.95), bow: R.range(-1.4, 1.4), sheen: R() < 0.06, tipR: r * R.range(0.15, 0.5), s0: Math.min(0.85, cl.s0 + R.range(0, 0.55)) }); }
      cur.clumps.push(cl);
    }
    for (let i = 0; i < 9; i++) cur.clumps.push({ stray: true, u: R.range(-0.4, 0.4), w: 0.01, tipU: 0, len: R.range(0.26, 0.42), ph: R() * 6.28, strands: [{ r: 0, l: 1, th: R.range(0.35, 0.6), a: R.range(0.4, 0.75), bow: R.range(-2.5, 2.5), sheen: false, tipR: R.range(-0.09, 0.09) }] }); // strays, across the gaps
  }
  // ---- her hair near the lens (muto's reveals, the approach, a lean-in): the toon hair is one smooth shell there, a
  // helmet with soft highlight blobs. Strands over it: from the crown over her skull past the hairline, then hanging
  // with gravity; clumps with dark gaps, a thin dim sheen band along them, flyaways off the silhouette. Breath lifts
  // them a little, the loose ends drift, the hanging part lags a head move by ~0.15 s. Sharp: its own canvas, no blur.
  const crn = { cv: null, c: null, k: 0, st: null, lagP: null, lagU: null, drawn: false };
  function crnBuild() {
    const R = makeRng(2468); crn.st = [];
    const NC = 46;
    for (let ci = 0; ci < NC; ci++) {
      const th0 = (ci / NC) * Math.PI * 2, n = 9 + Math.floor(R() * 9);
      for (let j = 0; j < n; j++) {
        const th = th0 + R.range(0.1, 0.9) * (Math.PI * 2 / NC), front = Math.cos(th) > 0.55;
        crn.st.push({ th, s0: R.range(0.38, 0.72), s1: R.range(0.1, 0.24), fly: R() < 0.5, ph0: R.range(0.04, 0.55), ph1: front ? R.range(1.05, 1.35) : R.range(1.5, 2.05), hang: front ? R.range(0, 0.04) : R.range(0.05, 0.3), w: R.range(0.0005, 0.0014), a: R.range(0.35, 0.85),
          sheen: R() < 0.22, loose: R() < 0.06, ph: R() * 6.28, bow: R.range(-0.6, 0.6), gap: j === 0 });
      }
    }
  }
  function crnDraw(dt) {
    const vis = rig.vrm.scene.visible && camState.shot === 'stream';
    const head = rig.nb('head'), hp = head.getWorldPosition(new V3()), d = vis ? camera.position.distanceTo(hp) : 9;
    const want = vis && !safe() ? 1 - clamp((d - 0.95) / 0.45, 0, 1) : 0;
    crn.k = want; // (a cut, not a fade: it is the hair, not an effect)
    if (crn.k < 0.02) { if (crn.drawn) { crn.c.setTransform(1, 0, 0, 1, 0, 0); crn.c.clearRect(0, 0, crn.cv.width, crn.cv.height); crn.drawn = false; } return; }
    if (!crn.cv) { crn.cv = document.createElement('canvas'); Object.assign(crn.cv.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' }); root.insertBefore(crn.cv, cur.cv || fx); crn.c = crn.cv.getContext('2d'); }
    if (!crn.st) crnBuild();
    const W = gl.width, H = gl.height; if (crn.cv.width !== W || crn.cv.height !== H) { crn.cv.width = W; crn.cv.height = H; }
    const c = crn.c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    const hq = head.getWorldQuaternion(new THREE.Quaternion()), up = new V3(0, 1, 0).applyQuaternion(hq), fwd = new V3(0, 0, 1).applyQuaternion(hq), right = new V3(1, 0, 0).applyQuaternion(hq);
    const t = performance.now() / 1000, br = 1 + 0.005 * Math.sin(t * Math.PI * 2 / 4.3); // (her breath)
    const C = hp.clone().addScaledVector(up, 0.088).addScaledVector(fwd, -0.006), Rr = 0.108 * br;
    // the hanging part follows the head a beat late (wet and heavy: no swing back)
    const lk = 1 - Math.exp(-Math.max(dt, 0.001) / 0.15);
    if (!crn.lagP) { crn.lagP = C.clone(); } else crn.lagP.lerp(C, lk);
    const lagOff = crn.lagP.clone().sub(C), down = new V3(0, -1, 0);
    const pxm = H / (2 * Math.max(0.15, d) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / (camera.view?.enabled ? camera.view.fullHeight / camera.view.height : 1);
    const sp = (th, ph) => C.clone().addScaledVector(up, Rr * Math.cos(ph)).addScaledVector(fwd, Rr * Math.sin(ph) * Math.cos(th)).addScaledVector(right, Rr * Math.sin(ph) * Math.sin(th));
    const camP = camera.position;
    c.lineCap = 'round';
    for (const q of crn.st) {
      const pm = (q.ph0 + q.ph1) / 2, M = sp(q.th + q.bow * 0.05, pm), nrm = M.clone().sub(C).normalize(), face = nrm.dot(camP.clone().sub(M).normalize());
      if (face < -0.08) continue;
      const fa = clamp((face + 0.08) / 0.3, 0, 1);
      const A = sp(q.th, q.ph0), B = sp(q.th + q.bow * 0.08, q.ph1);
      const T = q.hang > 0 ? B.clone().addScaledVector(down, q.hang).add(lagOff).addScaledVector(nrm, 0.012 + (q.loose ? 0.01 * Math.sin(t * 0.7 + q.ph) : 0)) : null;
      const a = curProj(A), m = curProj(M), b = curProj(B), tp = T ? curProj(T) : null;
      const lw = Math.max(0.6, q.w * pxm), al = q.a * fa * crn.k;
      if (q.gap) { c.strokeStyle = `rgba(2,2,3,${(0.5 * fa * crn.k).toFixed(2)})`; c.lineWidth = lw * 3.5; }
      else c.strokeStyle = `rgba(17,11,10,${al.toFixed(2)})`, c.lineWidth = lw;
      c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(2 * m[0] - (a[0] + b[0]) / 2, 2 * m[1] - (a[1] + b[1]) / 2, b[0], b[1]);
      if (tp) c.quadraticCurveTo(b[0] + (b[0] - m[0]) * 0.3, b[1] + (b[1] - m[1]) * 0.3, tp[0], tp[1]);
      c.stroke();
      // the sheen: a thin band where the light rakes the curve of her head, along the strand, dim and cold
      if (q.sheen && !q.gap) {
        const s0 = curProj(sp(q.th + q.bow * 0.02, q.s0)), s1 = curProj(sp(q.th + q.bow * 0.05, q.s0 + q.s1));
        c.strokeStyle = `rgba(96,78,72,${(0.11 * fa * crn.k).toFixed(2)})`; c.lineWidth = Math.max(0.5, lw * 0.6);
        c.beginPath(); c.moveTo(s0[0], s0[1]); c.lineTo(s1[0], s1[1]); c.stroke();
      }
      // off the silhouette: flyaways, a curl out past the edge
      if (face < 0.3 && !q.gap && (q.loose || q.fly)) {
        const o = M.clone().addScaledVector(nrm, 0.022 + 0.02 * ((q.ph * 7) % 1) + 0.004 * Math.sin(t * 0.5 + q.ph)).addScaledVector(down, 0.015 + 0.02 * ((q.ph * 3) % 1)), op = curProj(o);
        c.strokeStyle = `rgba(20,13,12,${(0.62 * crn.k).toFixed(2)})`; c.lineWidth = Math.max(0.5, lw * 0.5);
        c.beginPath(); c.moveTo(m[0], m[1]); c.quadraticCurveTo((m[0] + op[0]) / 2 + lw * 2, (m[1] + op[1]) / 2, op[0], op[1]); c.stroke();
      }
    }
    crn.drawn = true;
  }
  const _cv1 = new V3(), _cv2 = new V3(), _cq = new THREE.Quaternion();
  function curProj(p) { const v = _cv2.copy(p).project(camera); return [((v.x + 1) / 2) * gl.width, ((1 - v.y) / 2) * gl.height]; }
  function curDraw(dt) {
    if (!cur.cv) { if (!cur.to) return; cur.cv = document.createElement('canvas'); Object.assign(cur.cv.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' }); root.insertBefore(cur.cv, fx); cur.c = cur.cv.getContext('2d'); curBuild(); }
    cur.k += (cur.to - cur.k) * (1 - Math.exp(-dt / 0.2)); if (Math.abs(cur.k - cur.to) < 0.01) cur.k = cur.to;
    const W = gl.width, H = gl.height; if (cur.cv.width !== W || cur.cv.height !== H) { cur.cv.width = W; cur.cv.height = H; }
    const c = cur.c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    if (cur.k < 0.01 || !rig.vrm.scene.visible || camState.shot !== 'stream') return;
    const head = rig.nb('head'), hp = head.getWorldPosition(new V3()), hq = head.getWorldQuaternion(_cq);
    const up = new V3(0, 1, 0).applyQuaternion(hq), fwd = new V3(0, 0, 1).applyQuaternion(hq), right = new V3(1, 0, 0).applyQuaternion(hq);
    const a0 = curProj(_cv1.copy(hp).addScaledVector(up, 0.12)), a1 = curProj(_cv1.copy(hp).addScaledVector(up, -0.08));
    const px = Math.hypot(a0[0] - a1[0], a0[1] - a1[1]) / 240; // the head's size on screen
    const fh = new V3(fwd.x, 0, fwd.z); if (fh.lengthSq() > 1e-6) fh.normalize();
    const part = cur.part, t = performance.now() / 1000, down = new V3(0, -1, 0);
    const rootAt = (u) => hp.clone().addScaledVector(up, 0.085 + 0.035 * Math.cos(u * Math.PI)).addScaledVector(right, u * 0.17).addScaledVector(fwd, 0.06 + 0.045 * (1 - Math.min(1, Math.abs(u) * 2)));
    // a strand: root on the hairline, over the brow, then hanging; parting pushes it out to the side
    const path = (u, tipU, len, bow, sway) => {
      const side = Math.sign(u) || 1, r = rootAt(u);
      const m = r.clone().addScaledVector(down, len * 0.42).addScaledVector(fh, 0.05).addScaledVector(right, (u + tipU) * 0.5 * 0.17 - u * 0.17 + side * part * 0.1 + bow * 0.006);
      const tp = r.clone().addScaledVector(down, len).addScaledVector(fh, 0.035).addScaledVector(right, (tipU - u) * 0.17 + side * part * 0.17 + sway);
      return [curProj(r), curProj(m), curProj(tp)];
    };
    c.lineCap = 'round'; c.lineJoin = 'round';
    // the mass: one soft dark stroke per lock (the face is shadowed under the hair, unevenly)
    const ma = 0.55 * cur.k * (1 - part * 1.3);
    if (ma > 0.02) {
      if (!cur.mass) { cur.mass = document.createElement('canvas'); cur.mc = cur.mass.getContext('2d'); }
      if (cur.mass.width !== W || cur.mass.height !== H) { cur.mass.width = W; cur.mass.height = H; }
      const mc = cur.mc; mc.clearRect(0, 0, W, H); mc.lineCap = 'round'; mc.strokeStyle = `rgba(22,14,13,${ma.toFixed(2)})`; // (her hair's own dark brown, not black: one hair, not two)
      for (const cl of cur.clumps) {
        if (cl.stray) continue;
        const [r, m, tp] = path(cl.u, cl.tipU, cl.len * 0.92, 0, 0), k0 = 0.3 + (cl.s0 ?? 0); // the mass starts well inside the hair too
        const a0 = [r[0] + (m[0] - r[0]) * k0, r[1] + (m[1] - r[1]) * k0];
        mc.lineWidth = cl.w * 0.17 * 240 * px / 0.2 * 1.15; mc.beginPath(); mc.moveTo(a0[0], a0[1]); mc.quadraticCurveTo(m[0], m[1], tp[0], tp[1]); mc.stroke();
      }
      c.filter = `blur(${(4 * px).toFixed(1)}px)`; c.drawImage(cur.mass, 0, 0); c.filter = 'none';
    }
    for (const cl of cur.clumps) {
      const sway = Math.sin(t * 1.1 + cl.ph) * 0.004;
      for (const st of cl.strands) {
        const al = st.a * cur.k * (1 - part * 0.7); if (al < 0.02) continue;
        const [r, m, tp] = path(cl.u + st.r * cl.w, cl.tipU + st.tipR * cl.w, cl.len * st.l, st.bow, sway);
        const th = st.th * px * 1.9;
        const col = st.sheen ? [84, 60, 50, al * 0.55] : [32, 21, 19, al];
        c.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${col[3].toFixed(2)})`;
        // three pieces, thinner each: a strand, not a ribbon. The first starts at s0 inside the hair, fading in
        const q1 = [(r[0] + m[0]) / 2 + st.bow * 1.5 * px, (r[1] + m[1]) / 2], q2 = [(m[0] + tp[0]) / 2 + st.bow * 2.5 * px, (m[1] + tp[1]) / 2];
        const s0 = st.s0 ?? 0.12, i0 = 1 - s0, qa = [r[0] * i0 + q1[0] * s0, r[1] * i0 + q1[1] * s0], qb = [q1[0] * i0 + m[0] * s0, q1[1] * i0 + m[1] * s0];
        const p0 = [qa[0] * i0 + qb[0] * s0, qa[1] * i0 + qb[1] * s0]; // the point s0 along the first curve (de Casteljau), and its remaining control point qb
        const g = c.createLinearGradient(p0[0], p0[1], m[0], m[1]); g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},0)`); g.addColorStop(0.55, c.strokeStyle);
        c.strokeStyle = g; c.lineWidth = th; c.beginPath(); c.moveTo(p0[0], p0[1]); c.quadraticCurveTo(qb[0], qb[1], m[0], m[1]); c.stroke();
        c.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${col[3].toFixed(2)})`;
        c.lineWidth = th * 0.7; c.beginPath(); c.moveTo(m[0], m[1]); c.quadraticCurveTo(q2[0], q2[1], (m[0] + tp[0] * 3) / 4, (m[1] + tp[1] * 3) / 4); c.stroke();
        c.globalAlpha = 0.55; c.lineWidth = th * 0.38; c.beginPath(); c.moveTo((m[0] + tp[0] * 3) / 4, (m[1] + tp[1] * 3) / 4); c.lineTo(tp[0], tp[1]); c.stroke(); c.globalAlpha = 1;
      }
    }
  }


  // ---- bangs: her fringe grown long, down over her face (her own hair, its own strands and shading; not a card) ----
  const bangU = { uBangK: { value: 0 }, uBangY0: { value: 1.53 }, uBangZ: { value: 0.023 }, uBangFz: { value: 1 } };
  function bangsInstall() {
    if (bang.on) return; bang.on = true;
    const hb = rig.rest?.head; if (hb) bangU.uBangZ.value = hb.z;
    const G = `
uniform float uBangK; uniform float uBangY0; uniform float uBangZ; uniform float uBangFz;
vec3 wwBangs(vec3 p) {
  if (uBangK <= 0.0) return p;
  float front = smoothstep(0.03, 0.056, (p.z - uBangZ) * uBangFz);
  float mx = 1.0 - smoothstep(0.075, 0.1, abs(p.x));
  float d = clamp(uBangY0 - p.y, 0.0, 0.1) * 2.1 * uBangK * front * mx;
  p.y -= d; p.z += uBangFz * d * 0.24; // longer, and falling a little forward, clear of her nose
  return p;
}
`;
    rig.vrm.scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || m.userData.wwBangs || !/HAIR|^Hair/.test(m.name || '')) continue; m.userData.wwBangs = true;
        const prev = m.onBeforeCompile;
        m.onBeforeCompile = (sh, r) => {
          prev?.call(m, sh, r); Object.assign(sh.uniforms, bangU);
          if (!/wwBangs/.test(sh.vertexShader)) {
            sh.vertexShader = sh.vertexShader.replace('void main()', G + '\nvoid main()');
            sh.vertexShader = sh.vertexShader.includes('#include <morphtarget_vertex>')
              ? sh.vertexShader.replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\ntransformed = wwBangs(transformed);')
              : sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = wwBangs(transformed);');
          }
        };
        const key = m.customProgramCacheKey?.bind(m); m.customProgramCacheKey = () => (key ? key() : '') + '|wwBangs';
        if (m.uniforms) Object.assign(m.uniforms, bangU);
        m.needsUpdate = true;
      }
    });
  }
  function bangsTo(k, snap) { if (k > 0) bangsInstall(); bang.to = k; if (snap) { bang.k = k; bangU.uBangK.value = k; } }
  function bangStep(dt) {
    if (bang.k === bang.to) return;
    bang.k += (bang.to - bang.k) * (1 - Math.exp(-dt / 0.35)); if (Math.abs(bang.k - bang.to) < 0.004) bang.k = bang.to;
    bangU.uBangK.value = bang.k;
  }

  // ---- her head near the lens (approach, muto's reveal, anything): a real camera this close can't focus. Her layer
  // goes soft and darker, the hair's toon bands go smooth (no chevrons), the outlines thin out to nothing, and a dark
  // copy of her hair, a little fatter, sits under it so no gap between the cards shows the room or her white shirt.
  // closeK 0..1 by the distance from the lens to the front of her head (~0.58 m: none, ~0.36 m: full). Not in scream()
  // (a cut-in that must read) and not after S.closeFocus(false). ----
  const cfoc = { k: 0, on: true, base: null, fill: [] };
  (function hairFillInit() {
    // cut-out edges (hair cards, lashes) smoothed by the multisampling instead of a hard stair-step, where it is on
    rig.vrm.scene.traverse((o) => { if (!o.isMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.alphaTest > 0 && !m.alphaToCoverage) { m.alphaToCoverage = true; m.needsUpdate = true; } });
    const inf = { value: 0.0005 }; // under an outline's width past the hair at the lens: more shows as a black rim round her silhouette
    rig.vrm.scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const m0 = (Array.isArray(o.material) ? o.material : [o.material]).find((m) => /HAIR/.test(m.name || '') && !/Outline/.test(m.name || ''));
      if (!m0 || o.userData.wwFill) return;
      const mat = new THREE.MeshBasicMaterial({ color: 0x0c0806, map: m0.map || null, alphaTest: m0.map ? 0.42 : 0, side: THREE.BackSide });
      mat.name = 'HairFill_HAIR';
      mat.onBeforeCompile = (sh) => { sh.uniforms.uInf = inf; sh.vertexShader = 'uniform float uInf;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normal * uInf;'); };
      mat.customProgramCacheKey = () => 'wwHairFill';
      const f = new THREE.SkinnedMesh(o.geometry, mat); f.name = o.name + '_fill'; f.userData.wwFillCopy = true; o.userData.wwFill = true;
      f.bind(o.skeleton, o.bindMatrix); f.bindMode = o.bindMode; f.frustumCulled = o.frustumCulled; f.visible = false; f.renderOrder = (o.renderOrder || 0) - 1;
      o.parent.add(f); cfoc.fill.push(f);
    });
  })();
  function closeFocus() {
    const head = rig.nb('head').getWorldPosition(_cf), d = camera.position.distanceTo(head) - 0.14;
    const want = cfoc.on && !scr.on && rig.vrm.scene.visible && camState.shot !== 'hand' ? 1 - clamp((d - 0.36) / 0.22, 0, 1) : 0;
    const k = want * want * (3 - 2 * want);
    const fillOn = k > 0.01 || apr.on || cur.k > 0.01; // the under-copy also whenever her hair hangs over her face
    for (const f of cfoc.fill) if (f.visible !== fillOn) f.visible = fillOn;
    const lk = apr.on && apr.lift ? (apr.lift.fixed ?? apr.lift.k ?? 0) : 0;
    // the outline never thinner than ~1.15 drawn px at her head (0.8 mm is half a pixel at the stream distance: it broke
    // up into dots and dashes on hair and arms); nearer the lens the 0.8 mm is the wider one, and closeK thins it out
    const pxPerM = (frame.hh * frame.dpr) / (2 * Math.max(0.2, d + 0.14) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    const ow = 1.15 / Math.max(1, pxPerM), owCh = Math.abs(ow - (cfoc.ow || 0)) > ow * 0.03;
    if (!owCh && Math.abs(k - cfoc.k) < 0.004 && Math.abs(lk - (cfoc.lk ?? 0)) < 0.004 && !(k === 0 && cfoc.k !== 0)) return cfoc.k;
    cfoc.lk = lk; cfoc.ow = ow;
    cfoc.k = k;
    if (!cfoc.base) { // first time: what the materials were
      cfoc.base = [];
      rig.vrm.scene.traverse((o) => { if (!o.isMesh || o.userData.wwFillCopy) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        const u = m?.uniforms; if (!u) continue;
        if (m.isOutline && u.outlineWidthFactor) cfoc.base.push([u.outlineWidthFactor, u.outlineWidthFactor.value]);
        else if (/HAIR/.test(m.name || '') && u.shadingToonyFactor) { cfoc.base.push([u.shadingToonyFactor, u.shadingToonyFactor.value, 0.34]); if (u.rimLightingMixFactor) cfoc.base.push([u.rimLightingMixFactor, u.rimLightingMixFactor.value, 0]); if (u.parametricRimLiftFactor) cfoc.base.push([u.parametricRimLiftFactor, u.parametricRimLiftFactor.value, 0]); if (u.matcapFactor?.value?.isColor) cfoc.col = (cfoc.col || []).concat([[u.matcapFactor, u.matcapFactor.value.clone()]]); if (u.parametricRimColorFactor?.value?.isColor) cfoc.col = (cfoc.col || []).concat([[u.parametricRimColorFactor, u.parametricRimColorFactor.value.clone()]]); }
      } });
    }
    for (const [u, v, soft] of cfoc.base) u.value = soft != null ? v + (soft - v) * k : Math.max(v, ow) * (1 - 0.92 * k);
    for (const [u, v] of cfoc.col || []) u.value.copy(v).multiplyScalar(1 - k); // (no soft highlight blobs on the near hair)
    // the approach's lift: as her face comes up the camera finds focus on it (the payoff has to read)
    const lift = apr.on && apr.lift ? clamp(apr.lift.fixed ?? apr.lift.k ?? 0, 0, 1) : 0, kb = hang.on ? 0 : k * (1 - 0.9 * lift); // (hangFace: the lens is on her face)
    const bl = kb * 0.3 * Math.max(3, frame.hh * 0.0095), filt = kb > 0.01 ? `blur(${bl.toFixed(1)}px) brightness(${(1 - 0.4 * kb).toFixed(2)})` : '';
    if (gl.style.filter !== filt) gl.style.filter = filt;
    if (cur.cv && cur.cv.style.filter !== filt) cur.cv.style.filter = filt;
    if (teye.cv && teye.cv.style.filter !== filt) teye.cv.style.filter = filt; // (the photo eyes are on her face: the same focus)
    return k;
  }
  const _cf = new V3();

  // ---- pound(n): she lunges to the lens and beats on the glass with both hands, faster and faster ----
  // Each impact: hands flat on the glass, big; her face behind them coming apart; the camera jolts; 'stage:corrupt'
  // { kind: 'pound', phase: 'step', i } on that very frame. Safe mode: three slow hits, no tearing, small jolt.
  function ik2(side, T, poleW) {
    const pre = side === 'L' ? 'left' : 'right', ax = side === 'L' ? 1 : -1;
    const S = rig.nb(pre + 'UpperArm').getWorldPosition(new V3()), l1 = rig.lenU, l2 = rig.lenL;
    const D = T.clone().sub(S), d = clamp(D.length(), 0.05, (l1 + l2) * 0.995); D.normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const perp = poleW.clone().addScaledVector(D, -poleW.dot(D)).normalize();
    const E = S.clone().addScaledVector(D, a).addScaledVector(perp, h);
    aimB(pre + 'UpperArm', E.clone().sub(S), ax);
    const W = S.clone().addScaledVector(D, d);
    aimB(pre + 'LowerArm', W.sub(E), ax);
    // the palm flat to the lens, fingers up and a little out
    const hand = rig.nb(pre + 'Hand'), m = new THREE.Matrix4();
    // rest: the bone axis (+x left, -x right) runs along the fingers, the palm faces -y. Wanted: fingers up, palm to the lens (+z)
    const X = new V3(0.22 * ax, 1, 0).normalize(), xL = side === 'L' ? X.clone() : X.clone().negate(), yL = new V3(0, 0, -1), zL = xL.clone().cross(yL);
    m.makeBasis(xL, yL, zL);
    const qw = new THREE.Quaternion().setFromRotationMatrix(m), pq = hand.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    hand.quaternion.copy(pq.multiply(qw));
  }
  function pndPose() {
    const P0 = pnd.P; if (!P0) return;
    const w = pnd.w; if (w <= 0.001) return;
    const keep = w < 0.999 ? ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'leftHand', 'rightHand'].map((b) => [b, rig.nb(b).quaternion.clone()]) : null;
    const hipKeep = rig.nb('hips').position.clone();
    const cam = camera.position, u = pnd.u, thrust = pnd.thrust;
    const hips = rig.nb('hips');
    hips.position.copy(rig.hipRest).add(P0.off).add(new V3(0, -0.02 * thrust, 0.1 * thrust)); // the whole body behind each blow
    hips.quaternion.identity();
    setB('spine', 0.12 + 0.08 * thrust, 0, 0); setB('chest', 0.1 + 0.06 * thrust, 0, 0); setB('upperChest', 0.05, 0, 0);
    setB('leftShoulder', 0, 0, 0.12 + 0.1 * pnd.raise); setB('rightShoulder', 0, 0, -0.12 - 0.1 * pnd.raise);
    setB('neck', 0, 0, 0); setB('head', 0, 0, 0);
    // the head square to the lens, tilted, lurching in on each hit
    const head = rig.nb('head'), hp = head.getWorldPosition(new V3()), tl = pnd.tilt * (1 + 0.6 * thrust), mm = new THREE.Matrix4().lookAt(cam.clone().add(new V3(0, -0.12 * thrust, 0)), hp, new V3(Math.sin(tl), Math.cos(tl), 0)); // the head drives in with the blow, chin down
    const qa = new THREE.Quaternion().setFromRotationMatrix(mm), pq = head.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    head.quaternion.copy(pq.multiply(qa));
    const pole = (ax) => new V3(0.9 * ax, -0.7, -0.35).normalize();
    ik2('L', pnd.hL, pole(1)); ik2('R', pnd.hR, pole(-1));
    if (keep) { // the lunge out of her chair: blended from where she was
      const tgt = keep.map(([b]) => [b, rig.nb(b).quaternion.clone()]);
      for (let i = 0; i < keep.length; i++) rig.nb(keep[i][0]).quaternion.copy(keep[i][1]).slerp(tgt[i][1], w);
      hips.position.lerpVectors(hipKeep, hips.position.clone(), w);
    }
    rig.root.updateMatrixWorld(true);
    aprEyes();
  }
  function pndHands(u, i) {
    // one hit: 0..0.5 wind up (hands back by her head), 0.5..0.72 the blow, 0.72 impact, ..0.84 flat on the glass, then back
    const cam = camera.position, zi = cam.z - pnd.zi, zb = zi - 0.3, side = pnd.alt && i % 2 ? 1 : pnd.alt ? -1 : 0;
    const imp = (ax) => new V3(cam.x + ax * 0.07, cam.y - 0.125 + (ax > 0 ? 0.012 : -0.006), zi); // the wrists: the palms (above them) land mid-frame
    const back = (ax) => new V3(cam.x + ax * 0.21, cam.y - 0.03, zb);
    let k;
    if (u < 0.5) k = pnd.first && i === 0 ? 0 : (1 - ease.io(u / 0.5)) * 0.45; // from the glass (last hit) back to the wind-up
    else if (u < 0.72) { const v = (u - 0.5) / 0.22; k = v * v * v; } // accelerating into the glass
    else if (u < 0.84) k = 1;
    else k = 1 - ease.io((u - 0.84) / 0.16) * 0.55;
    const kL = side > 0 ? k * 0.4 : k, kR = side < 0 ? k * 0.4 : k;
    pnd.hL.lerpVectors(back(1), imp(1), kL); pnd.hR.lerpVectors(back(-1), imp(-1), kR);
    pnd.raise = 1 - k; pnd.thrust = k;
    pnd.tear.blur = (u > 0.5 && u < 0.72) || (u > 0.84 && u < 0.95) ? (pnd.safe ? 0 : 0.5) : 0;
  }
  function pndStep(dt) {
    if (!pnd.on) return;
    const now = performance.now();
    // the lunge in, the hits, the drop back
    if (pnd.phase === 'in') { pnd.w = clamp((now - pnd.t0) / pnd.inMs, 0, 1); pnd.w = pnd.w * pnd.w; if (pnd.w >= 1) { pnd.phase = 'hit'; pnd.i = 0; pnd.c0 = now; } pndHands(0.5, 0); }
    else if (pnd.phase === 'hit') {
      const d = pnd.cycles[pnd.i], u = clamp((now - pnd.c0) / d, 0, 1.0001);
      if (!pnd.hit && u >= 0.72) { // the impact frame: everything lands on this frame
        pnd.hit = true; pndHands(0.72, pnd.i); pndImpact(pnd.i);
      } else pndHands(Math.min(u, 1), pnd.i);
      if (u >= 1) { pnd.i++; pnd.hit = false; pnd.c0 = now; if (pnd.i >= pnd.cycles.length) { pnd.phase = 'out'; pnd.t0 = now; } }
    } else if (pnd.phase === 'out') {
      pnd.w = 1 - clamp((now - pnd.t0) / pnd.outMs, 0, 1);
      if (pnd.w <= 0) { pndEnd(); return; }
    }
    // the corruption grows with the hits; at each impact a frame or two torn
    const g = (pnd.safe ? 0.1 : 0.35) + clamp((pnd.i + (pnd.hit ? 1 : 0)) / Math.max(1, pnd.cycles.length), 0, 1) * (pnd.safe ? 0.25 : 0.8); // already wrong when she arrives
    stretchSet(g, 1, 2.6, 1.2 + 0.8 * g);
    rig.setMorph('Fcl_MTH_Fun', 1.3 * g); rig.setMorph('Fcl_MTH_E', 0.6 * g); rig.setMorph('Fcl_MTH_A', 0.35 * g);
    if (pnd.tearUntil && now > pnd.tearUntil) { pnd.tear.mode = 'clean'; pnd.tearUntil = 0; }
    // the camera jolt, decaying
    const J = pnd.jolt, dk = Math.exp(-dt * 22);
    J.x *= dk; J.y *= dk; J.r *= dk;
    root.style.transform = Math.abs(J.x) + Math.abs(J.y) > 0.3 ? `translate(${J.x.toFixed(1)}px, ${J.y.toFixed(1)}px) rotate(${J.r.toFixed(2)}deg) scale(1.02)` : '';
  }
  function pndImpact(i) {
    const a = (pnd.safe ? 5 : 26) * (frame.hh / 568) * (0.8 + 0.4 * i / Math.max(1, pnd.cycles.length - 1));
    pnd.jolt.x = (rng() - 0.5) * 2 * a * 0.6; pnd.jolt.y = a * (0.6 + rng() * 0.4); pnd.jolt.r = (rng() - 0.5) * (pnd.safe ? 0.4 : 2.6);
    if (!pnd.safe) {
      pnd.tear.mode = i % 3 === 2 ? 'rgb' : 'slice'; pnd.tear.seed = (rng() * 1e9) >>> 0; pnd.tearUntil = performance.now() + (i % 2 ? 70 : 45);
    }
    juEmit('pound', 'step', { i, n: pnd.cycles.length, last: i === pnd.cycles.length - 1 });
  }
  function pound(n = 6, o = {}) {
    if (n === null || n === false) { pndEnd(true); return Promise.resolve({ name: 'pound', done: false }); }
    pndEnd(true);
    const sf = safe();
    n = clamp(Math.round(sf ? Math.min(n, 3) : n), 1, 14);
    const first = o.ms ?? (sf ? 1300 : 820), cycles = [];
    for (let i = 0; i < n; i++) cycles.push(Math.max(sf ? 1100 : 250, first * Math.pow(sf ? 0.95 : 0.8, i)));
    Object.assign(pnd, { on: true, safe: sf, cycles, i: 0, hit: false, phase: 'in', t0: performance.now(), inMs: o.inMs ?? (sf ? 600 : 230), outMs: o.outMs ?? 450, w: 0, u: 0, thrust: 0, raise: 1, tilt: (o.tilt ?? 0.22) * (rng() < 0.5 ? -1 : 1), zi: o.glass ?? 0.235, alt: !!o.alternate, first: true, hL: new V3(), hR: new V3(), tearUntil: 0 });
    pnd.tear = { mode: 'clean', seed: 1, next: Infinity, n: 0, k: 1.2, safe: sf, blur: 0 };
    // where she is: her head ~0.56 m from the lens, square to it
    for (const l of ['head', 'body']) if (perf.layers[l]) perf._stop(l, false);
    perf.gaze(null); perf.leanOv = null; perf.corrOv = null; perf.bodyFrozen = false; if (rig.frozen) perf.recover({});
    perf.special = { type: 'pose', fill: aprFill, pound: true };
    const P0 = { off: new V3() }; pnd.P = P0; pnd.w = 1;
    const save = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head'].map((b) => [b, rig.nb(b).quaternion.clone()]), hipSave = rig.nb('hips').position.clone();
    pndHands(0.5, 0); pndPose();
    const h = rig.nb('head').getWorldPosition(new V3());
    P0.off.set(camera.position.x - h.x, camera.position.y - 0.06 - h.y - 0.09, camera.position.z - (o.face ?? 0.74) - h.z);
    for (const [b, q] of save) rig.nb(b).quaternion.copy(q); rig.nb('hips').position.copy(hipSave); rig.root.updateMatrixWorld(true);
    pnd.w = 0; rig.poseHook = pndPose;
    stretchInstall(); stareFace(true, 'stare'); rig.unc.claw = sf ? 0 : 0.5; herDim(1, mouthDark); if (!sf) rig.setIrisWarp(...DEAD_WARP);
    tearInit(); gl.style.visibility = 'hidden'; tcv.style.display = '';
    juEmit('pound', 'start', { n, ms: cycles.reduce((x, y) => x + y, 0) });
    return new Promise((res) => { pnd.res = res; });
  }
  function pndEnd(quiet) {
    if (!pnd.on) return;
    pnd.on = false; rig.poseHook = apr.on ? aprHook : null; root.style.transform = '';
    stretchSet(0, 1); for (const k of ['Fcl_MTH_A', 'Fcl_MTH_Fun', 'Fcl_MTH_E']) rig.setMorph(k, 0);
    rig.setIrisWarp(null); stareFace(false); rig.unc.claw = 0; if (!apr.on) herDim(1);
    if (!corr.act.tear) { gl.style.visibility = ''; if (tcv) { tcv.style.display = 'none'; tc.clearRect(0, 0, tcv.width, tcv.height); } }
    perf.special = null; perf.recover({}); rig.resetPhysics?.(); snapPose(30);
    juEmit('pound', 'end', { cancelled: !!quiet });
    const r = pnd.res; pnd.res = null; r?.({ name: 'pound', done: !quiet });
  }

  // ---- underDesk(ms): while she writes, her face again, down in the dark at the edge of the desk, looking at you ----
  function udBuild() {
    if (ud.mesh) return;
    {
      const geo = rig.bakeStanding({ tilt: 0.5, nod: -0.32 });
      ud.mat = new THREE.MeshLambertMaterial({ vertexColors: true, color: new THREE.Color().setScalar(0.32), transparent: true, opacity: 0 });
      ud.mat.onBeforeCompile = (sh) => {
        sh.uniforms.glowC = { value: new THREE.Color(0x6a737e) };
        sh.vertexShader = 'attribute float aGlow;\nvarying float vGlow;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
        sh.fragmentShader = 'uniform vec3 glowC;\nvarying float vGlow;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb += glowC * vGlow;');
      };
      ud.mesh = new THREE.Mesh(geo, ud.mat); ud.mesh.frustumCulled = false; ud.mesh.visible = false; scene.add(ud.mesh);
      // eye line of the bake: the catch-light vertices
      const P = geo.attributes.position, G = geo.attributes.aGlow; let y = 0, x = 0, z = 0, c = 0;
      for (let i = 0; i < P.count; i++) if (G.getX(i) > 0.5) { x += P.getX(i); y += P.getY(i); z += P.getZ(i); c++; }
      ud.eye = c ? new V3(x / c, y / c, z / c) : new V3(0, 1.45, 0.05);
    }
  }
  function udFace() {
    if (ud.face !== undefined) return ud.face;
    ud.face = null;
    const im = new Image(); im.onload = () => { // the curtain face: the half of a face at the curtain's edge; mirrored, a whole one
      try { const x0 = 16, x1 = 57, y0 = 31, y1 = 262, w = x1 - x0, h = y1 - y0, cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h;
        const c = cv.getContext('2d'); c.drawImage(im, x0, y0, w, h, 0, 0, w, h); c.save(); c.translate(w * 2, 0); c.scale(-1, 1); c.drawImage(im, x0, y0, w, h, 0, 0, w, h); c.restore();
        c.globalCompositeOperation = 'destination-in'; const g = c.createLinearGradient(0, 0, w * 2, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.2, 'rgba(0,0,0,1)'); g.addColorStop(0.8, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w * 2, h); // (no strip edges: the hair fades into the dark)
        ud.face = { cv, eyeY: 150 - y0, eyeX: w, headH: 150 - y0 }; } catch (e) { ud.face = null; } };
    im.src = new URL(`img/room/creep/fig_curtain_${lighting === 'day' ? 'day' : 'night'}.png`, SITE).href;
    return null;
  }
  function udDraw() {
    const F = ud.face, on = ud.k > 0.01 && F && ud.at && camState.shot === 'stream';
    if (!on) { if (ud.cv && ud.drawn) { ud.c.clearRect(0, 0, ud.cv.width, ud.cv.height); ud.drawn = false; } return; }
    if (!ud.cv) { ud.cv = document.createElement('canvas'); Object.assign(ud.cv.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' }); gl.parentNode.insertBefore(ud.cv, gl); ud.c = ud.cv.getContext('2d'); }
    const W = gl.width, H = gl.height; if (ud.cv.width !== W || ud.cv.height !== H) { ud.cv.width = W; ud.cv.height = H; }
    const c = ud.c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    const [ax, az] = ud.at, eye = curProj(new V3(ax, ud.eyeY, az)), top = curProj(new V3(ax, ud.eyeY + 0.11, az)), edge = curProj(new V3(ax, cfg.desk.top, cfg.desk.front - cfg.desk.depth));
    const sc = Math.abs(eye[1] - top[1]) / F.headH, w = F.cv.width * sc, h = F.cv.height * sc;
    c.save(); c.beginPath(); c.rect(0, 0, W, edge[1]); c.clip(); // the desk's far edge: below it, the desk
    c.globalAlpha = ud.k * (ud.alpha ?? 0.9); c.filter = `brightness(${((LIGHTS[lighting]?.figK ?? 0.5) * 1.1).toFixed(2)}) saturate(0.5)`;
    const ey = edge[1] - F.headH * sc * (ud.rise ?? 0.3); // the eyes just over the edge: brow, eyes, the top of the nose
    c.drawImage(F.cv, eye[0] - F.eyeX * sc, ey - F.eyeY * sc, w, h);
    c.restore(); ud.drawn = true;
  }
  function underDesk(ms = 2400, o = {}) {
    udFace(); figInit(); udBuild();
    clearTimeout(ud.timer);
    const at = o.at || [-0.4, -0.1], above = o.above ?? 0.028, eyeY = cfg.desk.top + above;
    const yaw = Math.atan2(camera.position.x - at[0], camera.position.z - at[1]);
    ud.mesh.rotation.set(0, yaw, 0); ud.mesh.updateMatrixWorld(true);
    const e = ud.eye.clone().applyEuler(ud.mesh.rotation);
    ud.mesh.position.set(at[0] - e.x, eyeY - e.y, at[1] - e.z);
    ud.at = [o.at ? at[0] : -0.3, o.at ? at[1] : -0.08]; ud.eyeY = cfg.desk.top + (o.above ?? 0.05); ud.alpha = o.alpha; ud.rise = o.rise;
    ud.mesh.visible = o.figure === true; ud.to = 1; ud.k = o.fade === true ? ud.k : 1; ud.mat.opacity = o.figure === true ? ud.k : 0; // there on one frame
    juEmit('underDesk', 'start', { ms });
    return new Promise((res) => { ud.timer = setTimeout(() => { ud.to = 0; if (o.fade !== true) { ud.k = 0; ud.mat.opacity = 0; ud.mesh.visible = false; udDraw(); } juEmit('underDesk', 'end', { ms }); res({ name: 'under_desk', done: true }); }, ms); });
  }
  function udStep(dt) {
    if (!ud.mesh || (!ud.mesh.visible && !(ud.k > 0))) { udDraw(); return; }
    ud.k += (ud.to - ud.k) * (1 - Math.exp(-dt / (ud.to ? 0.12 : 0.08)));
    if (!ud.to && ud.k < 0.01) { ud.k = 0; ud.mesh.visible = false; }
    udDraw(); if (!ud.mesh.visible) return;
    ud.mat.opacity = ud.k; ud.mat.color.setScalar((LIGHTS[lighting]?.figK ?? 0.5) * 0.85);
  }

  // ---- hairTop(on): long black hair hanging into the top of the frame, from above the lens; it sways a little ----
  function htBuild() {
    const R = makeRng(ht.seed), locks = [];
    const cx = ht.cx ?? 0.44, span = ht.span ?? 0.5;
    for (let i = 0; i < 40; i++) {
      const u = (R() + R() + R()) / 3 - 0.5; // denser in the middle
      const x = cx + u * span, len = R.range(0.16, 0.5) * (1 - Math.abs(u) * 0.9), w = R.range(0.012, 0.04), near = R() < 0.3;
      const strands = [];
      const ns = Math.round(R.range(26, 52) * (near ? 0.7 : 1));
      for (let j = 0; j < ns; j++) strands.push({ r: R() - 0.5, l: R.range(0.8, 1.04), th: R.range(0.6, 1.0), a: R.range(0.65, 0.98), curl: R.range(-0.4, 0.4), sheen: R() < 0.2 });
      locks.push({ x, len, w: w * 0.8, near, strands, ph: R() * 6.283, f: R.range(0.07, 0.12), amp: R.range(0.002, 0.006), tipX: R.range(-0.008, 0.008), th: R.range(0.65, 0.95), a: R.range(0.75, 0.95), drip: !near && len > 0.3 && R() < 0.35, dph: R() }); // (wet: heavier, it barely sways)
    }
    locks.sort((a, b) => (a.near ? 1 : 0) - (b.near ? 1 : 0));
    ht.locks = locks;
  }
  function hairTop(on = true, o = {}) {
    if (!ht.cv) {
      ht.cv = document.createElement('canvas');
      Object.assign(ht.cv.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' });
      root.insertBefore(ht.cv, gfx); ht.c = ht.cv.getContext('2d');
    }
    if (on && (o.cx != null || o.span != null || o.seed != null || !ht.locks)) { ht.cx = o.cx; ht.span = o.span; ht.seed = o.seed ?? ht.seed; htBuild(); }
    ht.to = on ? 1 : 0; ht.inMs = o.ms ?? (on ? 2200 : 1400);
    if (o.snap) ht.k = ht.to;
    juEmit('hairTop', on ? 'start' : 'end', {});
    return Promise.resolve({ name: 'hair_top', on: !!on });
  }
  function htStep(dt) {
    hofStep(dt); udStep(dt); aprStep(); pndStep(dt); bangStep(dt); curDraw(dt); crnDraw(dt); closeFocus(); hangDraw(); peStareStep(); teyeDraw(); // the other Ju-On pieces step here too
    if (!ht.cv) return;
    if (!ht.to && !ht.k) { if (ht.drawn) { ht.c.clearRect(0, 0, ht.cv.width, ht.cv.height); ht.drawn = false; } return; }
    ht.drawn = true;
    const sp = dt / Math.max(0.2, (ht.inMs || 2000) / 1000);
    ht.k = ht.to > ht.k ? Math.min(ht.to, ht.k + sp) : Math.max(ht.to, ht.k - sp);
    ht.t += dt;
    const W = gl.width, H = gl.height; if (!W || !H) return;
    if (ht.cv.width !== W || ht.cv.height !== H) { ht.cv.width = W; ht.cv.height = H; }
    const c = ht.c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    if (!ht.k) return;
    const drop = 1 - Math.pow(1 - ht.k, 2.2), px = H / 900;
    // where it hangs from: the dark just above the frame
    { const cx = (ht.cx ?? 0.44) * W, sw = (ht.span ?? 0.5) * W * 0.55, g = c.createRadialGradient(cx, -H * 0.05, 0, cx, -H * 0.05, sw);
      g.addColorStop(0, `rgba(6,5,5,${(0.85 * drop).toFixed(2)})`); g.addColorStop(0.55, `rgba(6,5,5,${(0.45 * drop).toFixed(2)})`); g.addColorStop(1, 'rgba(6,5,5,0)');
      c.save(); c.scale(1, 0.32); c.fillStyle = g; c.fillRect(cx - sw, -H * 0.2, sw * 2, sw * 1.6); c.restore(); }
    // near locks (out of focus, by the lens) go to their own layer, blurred once; per lock a few batched paths, not a stroke per strand
    if (!ht.near) { ht.near = document.createElement('canvas'); ht.nc = ht.near.getContext('2d'); }
    if (ht.near.width !== W || ht.near.height !== H) { ht.near.width = W; ht.near.height = H; }
    const nc = ht.nc; nc.setTransform(1, 0, 0, 1, 0, 0); nc.clearRect(0, 0, W, H);
    for (const L of ht.locks) {
      const g = L.near ? nc : c, sway = Math.sin(ht.t * 6.283 * L.f + L.ph), sway2 = Math.sin(ht.t * 6.283 * L.f * 1.7 + L.ph * 2.1);
      g.lineCap = 'round';
      for (const pass of [0, 1, 2]) { // 0: dark strands, 1: their thinner ends, 2: the few with a sheen
        g.beginPath();
        for (const s of L.strands) {
          if ((pass === 2) !== !!s.sheen) continue;
          const len = L.len * s.l * drop * H, x0 = (L.x + s.r * L.w) * W, y0 = -6 * px;
          const tipx = (L.x + s.r * L.w * 0.08 + L.tipX + (sway * L.amp + sway2 * L.amp * 0.3)) * W + s.curl * 2 * px; // (wet strands clump to one point)
          const cxp = (L.x + s.r * L.w * 0.75) * W + sway * L.amp * W * 0.35, cyp = y0 + len * 0.55;
          const mx = (x0 + tipx) / 2 + (cxp - (x0 + tipx) / 2) * 0.5, my = y0 + len * 0.5;
          if (pass !== 1) { g.moveTo(x0, y0); g.quadraticCurveTo(cxp, cyp * 0.6, mx, my); }
          if (pass !== 0) { g.moveTo(mx, my); g.quadraticCurveTo(cxp, cyp * 1.2, tipx, y0 + len); }
        }
        const th = (L.near ? 2.6 : 1.3) * px * L.th;
        g.lineWidth = pass === 1 ? th * 0.5 : pass === 2 ? th * 0.6 : th; g.strokeStyle = pass === 2 ? 'rgba(112,90,82,0.32)' : `rgba(30,20,18,${L.a.toFixed(2)})`; // (her hair's dark brown, wet)
        g.stroke();
      }
      if (L.drip) { // a drop gathers at the tip, slowly, and falls; then the next
        const per = 5.5, u = ((ht.t / per + L.dph) % 1), tx = (L.x + L.tipX + sway * L.amp) * W, ty = -6 * px + L.len * 1.02 * drop * H;
        const grow = Math.min(1, u / 0.85), fall = u > 0.85 ? (u - 0.85) / 0.15 : 0, r = (1.1 + 1.3 * grow) * px, y = ty + r + fall * fall * H * 0.35;
        g.fillStyle = 'rgba(26,18,16,0.85)'; g.beginPath(); g.ellipse(tx, y, r * 0.8, r * (1 + 0.5 * fall), 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(170,182,200,0.35)'; g.beginPath(); g.arc(tx - r * 0.25, y - r * 0.3, r * 0.28, 0, Math.PI * 2); g.fill();
      }
    }
    c.filter = `blur(${(2.2 * px).toFixed(1)}px)`; c.drawImage(ht.near, 0, 0); c.filter = 'none';
  }

  // ---- snapStare(ms): she is already there on the first frame, seated, staring; no blink; then she looks down and writes on ----
  function snapStare(ms = 12000, o = {}) {
    clearTimeout(snapStare.t);
    if (rig.frozen || perf.special) perf.recover({});
    perf.bodyFrozen = false; perf.leanOv = null;
    for (const l of ['head']) if (perf.layers[l]) perf._stop(l, false);
    perf.gaze(() => camera.position.clone(), { hold: -1, blink: false, follow: 0.92, square: true, cam: true });
    if (perf.gazeOv) { perf.gazeOv.cam = true; perf.gazeOv.snap = 8; }
    stareFace(true, 'stare');
    for (let i = 0; i < 30; i++) perf.update(1 / 60); render(); // posed now: the first frame already has her looking at you
    perf.bodyFrozen = true; perf.gaze(() => camera.position.clone(), { hold: -1, blink: false, follow: 0, square: true, cam: true });
    if (perf.gazeOv) perf.gazeOv.cam = true; // its end is a stare ending: back to the page slowly
    juEmit('snapStare', 'start', { ms });
    return new Promise((res) => {
      snapStare.t = setTimeout(() => {
        perf.bodyFrozen = false; stareFace(false); perf.gaze(null); // her head goes back down slowly (the settle after a camera gaze)
        juEmit('snapStare', 'end', { ms });
        res({ name: 'snap_stare', done: true });
      }, Math.max(16, ms));
    });
  }

  // ---------- real eye ----------
  let realTex = null, realTimer = 0;
  function placeholderIris() {
    // procedural stand-in, same UV layout as EyeIris_00.png (disc at u .640-.857, v .264-.755)
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const c = cv.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 512);
    const cx = 766, cy = 261, rx = 111, ry = 126;
    c.save(); c.translate(cx, cy); c.scale(rx / 120, ry / 120);
    const R2 = makeRng(1234);
    const g = c.createRadialGradient(0, 0, 10, 0, 0, 120); g.addColorStop(0, '#2a1a10'); g.addColorStop(0.3, '#5a3a22'); g.addColorStop(0.62, '#4a2e1a'); g.addColorStop(0.86, '#2c1a10'); g.addColorStop(1, '#120a06');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 120, 0, Math.PI * 2); c.fill();
    for (let i = 0; i < 900; i++) {
      const a = R2() * Math.PI * 2, r0 = 24 + R2() * 20, r1 = r0 + 30 + R2() * 70; const col = R2() < 0.5 ? `rgba(150,100,60,${0.08 + R2() * 0.12})` : `rgba(20,10,5,${0.1 + R2() * 0.15})`;
      c.strokeStyle = col; c.lineWidth = 0.6 + R2() * 1.4; c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      const a2 = a + (R2() - 0.5) * 0.12; c.quadraticCurveTo(Math.cos(a + 0.05) * (r0 + r1) / 2, Math.sin(a + 0.05) * (r0 + r1) / 2, Math.cos(a2) * r1, Math.sin(a2) * r1); c.stroke();
    }
    c.fillStyle = '#050302'; c.beginPath(); c.arc(1, 2, 31, 0, Math.PI * 2); c.fill();
    const lim = c.createRadialGradient(0, 0, 96, 0, 0, 121); lim.addColorStop(0, 'rgba(0,0,0,0)'); lim.addColorStop(1, 'rgba(5,3,2,0.95)'); c.fillStyle = lim; c.beginPath(); c.arc(0, 0, 121, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.ellipse(-34, -38, 11, 8, -0.4, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(30, 40, 6, 4, 0.3, 0, Math.PI * 2); c.fill();
    c.restore();
    const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  async function getRealTex() {
    if (realTex) return realTex;
    if (o.realEyeUrl) {
      try { const t = await new THREE.TextureLoader().loadAsync(o.realEyeUrl); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; realTex = t; return t; } catch (e) { /* fall through */ }
    }
    realTex = placeholderIris(); return realTex;
  }
  getRealTex();
  const realState = { on: false, blood: 0, until: 0 };
  function applyEyes() {
    if (scare.eyes === 'void') return; // void eyes win until scareFace(null)
    const flash = performance.now() < realState.until, forced = scare.eyes === 'real';
    if (bo.real) { rig.setRealEyes(null, 0); peSet('real', false); } // (out on the page: the breakout draws the photo eyes on its own overlay)
    else { rig.setRealEyes(null, 0); peSet('real', !!(realState.on || flash || forced), { blood: realState.on ? realState.blood : scare.tears ? 1 : 0 }); }
    if (scare.tears) rig.setTears(true);
  }
  // the close stare: no smile, eyes a touch wider, no catch-light, no blink, the head dead still
  const STARE = { Fcl_EYE_Spread: 0.34, Fcl_EYE_HighlightHide: 1, Fcl_MTH_Sorrow: 0.32, Fcl_MTH_Down: 0.12 };
  const WIDE = { Fcl_EYE_Spread: 0.4, Fcl_EYE_Surprised: 0.42, Fcl_EYE_HighlightHide: 1, Fcl_MTH_Sorrow: 0.4 };
  function stareFace(on, kind = 'stare') {
    if (!!on !== !!lstate.stare) lstate.stareAt = on ? performance.now() : 0;
    lstate.stare = !!on; lstate.stareKind = kind; perf.stareHold = !!on;
    if (!on) peSet('stare', false);
    for (const k of new Set([...Object.keys(STARE), ...Object.keys(WIDE)])) rig.setMorph(k, 0);
    if (on) { const M = kind === 'wide' ? WIDE : STARE; for (const k in M) rig.setMorph(k, M[k]); perf.expression('neutral', 0, 1); }
  }
  function coldLight(on) { lstate.cold = on ? 1 : 0; applyLights(); }
  let autoStare = false;
  // scareFace: DDLC-style, instant. eyes 'void' | 'real', tears, smile 'wide', tilt (deg, head roll)
  const scare = { on: false, eyes: null, tears: false, smile: null, tilt: 0, wrong: false, keepEye: null, asked: null };
  // 'void' (black eyes) read as comic to players: outside safe mode it means the worst real-eye stare instead
  // (photo iris, pinpoint pupils, one eye off, a touch too wide, no blink). Safe mode keeps void as the gentle option.
  const scareEyes = (e) => (e === 'void' && !safe() && SCARE_LOOK ? 'real' : e); // SCARE_LOOK null: void stays void (current default)
  // the scare real-eye look: iris warp [scale, eyes apart, pupil, fill, tone] and whether the lids open a touch too wide
  const SCARE_LOOKS = {
    pinpoint: { warp: [0.56, 0.026, 0.34, 'cut'], wide: true }, // iris shrunk inside her own sclera, pinpoint pupils
    real: { warp: [1.06, 0.014, 1, null, 1.32], wide: false }, // the photo iris filling her own iris (fibres lifted to a visible brown, the reflection dulled), one eye a hair off
    dead: { warp: [1.06, 0.014, 1.4, null, 0.62], wide: false }, // the same, pupils dilated, irises too dark
  };
  let SCARE_LOOK = null; // players found the clean real-eye looks worse than void ("at least it looked broken"): void until the corruption looks land
  const SCARE_WIDE = { Fcl_EYE_Surprised: 0.3, Fcl_EYE_Spread: 0.16 };
  const DEAD_WARP = [1.06, 0.014, 1.22, null, 0.72]; // corruption eyes: dark, the pupils a little wide, no catch-light (the stare hides it)
  const SMILE_WIDE = { Fcl_MTH_Fun: 1.45, Fcl_MTH_E: 0.55, Fcl_MTH_Large: 0.35 };
  function applyScare(so) {
    const prev = { ...scare };
    rig.setIrisWarp(null);
    if (!so) { Object.assign(scare, { on: false, eyes: null, asked: null, tears: false, smile: null, tilt: 0, wrong: false }); }
    else Object.assign(scare, { on: true, eyes: scareEyes(so.eyes) || null, asked: so.eyes || null, tears: !!so.tears, smile: so.smile || null, tilt: +so.tilt || 0, wrong: so.wrong ?? !safe() });
    // eyes
    if (scare.eyes === 'void') { rig.setVoidEyes(true); }
    else { if (prev.eyes === 'void') rig.setVoidEyes(false); applyEyes(); }
    // tears on top of whatever the skin shows
    if (scare.tears) rig.setTears(true); else if (prev.tears) { rig.setTears(false); rig._realKey = rig._realKey ? '' : rig._realKey; applyEyes(); }
    // mouth
    for (const k in SMILE_WIDE) rig.setMorph(k, scare.smile === 'wide' ? SMILE_WIDE[k] : 0);
    // lopsided: one side of the smile lifts further, one eye a hair narrower
    rig.setMorph('Fcl_MTH_SkinFung_R', scare.smile === 'wide' && scare.wrong ? 1.6 : 0);
    rig.setMorph('Fcl_EYE_Close_L', scare.on && scare.wrong ? 0.1 : 0);
    // eyes slightly too big and too far apart, and the two pupils not quite together
    if (scare.wrong && (scare.eyes === 'real' || (realState.on && scare.eyes !== 'void'))) rig.setIrisWarp(...(SCARE_LOOK || SCARE_LOOKS.pinpoint).warp);
    for (const k in SCARE_WIDE) rig.setMorph(k, scare.on && scare.wrong && scare.eyes === 'real' && SCARE_LOOK?.wide ? SCARE_WIDE[k] : 0);
    if (!scare.on && prev.on && lstate.stare) stareFace(true, lstate.stareKind || 'stare'); // those morphs are shared with the stare
    if (scare.wrong && scare.eyes !== 'void') { scare.keepEye = scare.keepEye || { off: rig.unc.eyeOff, lag: rig.unc.lag }; rig.unc.eyeOff = [0, 0, 0.065, 0.028]; rig.unc.lag = 0.32; }
    else if (scare.keepEye) { rig.unc.eyeOff = scare.keepEye.off; rig.unc.lag = scare.keepEye.lag; scare.keepEye = null; }
    if (scare.smile === 'wide') { rig.setMorph('Fcl_MTH_Sorrow', 0); rig.setMorph('Fcl_MTH_Down', 0); }
    else if (prev.smile && lstate.stare) stareFace(true, lstate.stareKind || 'stare');
    // the neck: rolled, all at once
    rig.scareTilt = THREE.MathUtils.degToRad(scare.tilt);
    if (scare.on) { rig.blink.t = -1; rig.blink.wL = rig.blink.wR = 0; }
  }

  // draw the whole stream picture (room drawing + rain + 3D + fx) into a 2D canvas
  function drawRoomLayers(c) {
    c.drawImage(bg, 0, 0, frame.vw, frame.vh);
    c.drawImage(hidePatch, 0, 0, frame.vw, frame.vh);
    if (patch.style.opacity === '1') c.drawImage(patch, 0, 0, frame.vw, frame.vh);
    if (phPatch.style.opacity === '1') c.drawImage(phPatch, 0, 0, frame.vw, frame.vh);
    const ko = +outImg.style.opacity || 0;
    if (ko > 0.001 && outInfo.ok) { c.globalAlpha = ko; c.drawImage(outImg, 0, 0, frame.vw, frame.vh); c.drawImage(outHide, 0, 0, frame.vw, frame.vh); if (phPatch.style.opacity === '1') c.drawImage(phPatchOut, 0, 0, frame.vw, frame.vh); c.globalAlpha = 1; }
    const rr = cfg.window.rect; c.drawImage(rain.cv, rr[0] * frame.vw, rr[1] * frame.vh, rr[2] * frame.vw, rr[3] * frame.vh);
  }
  function composeInto(c, W, Hh, sopt = {}) {
    const sx = W / frame.hw, sy = Hh / frame.hh;
    if (sopt.background !== false && bg.style.display !== 'none' && bg.complete && bg.naturalWidth) {
      c.save(); c.fillStyle = '#0b0c10'; c.fillRect(0, 0, W, Hh);
      c.filter = room.style.filter || 'none';
      const H = camState.H;
      if (!H) {
        const m = roomMap(); c.setTransform(sx * m.Z, 0, 0, sy * m.Z, -m.offX * sx, -m.offY * sy);
        if (!(m.Z > 1.001)) c.setTransform(sx, 0, 0, sy, -frame.ox * sx, -frame.oy * sy);
        drawRoomLayers(c);
      } else {
        // projective map drawn as 24 affine strips
        const map = (x, y) => { const w = H[6] * x + H[7] * y + 1; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };
        const n = 24;
        for (let i = 0; i < n; i++) {
          const y0 = (i / n) * frame.vh, y1 = ((i + 1) / n) * frame.vh, ym = (y0 + y1) / 2;
          const p0 = map(0, ym), p1 = map(frame.vw, ym), p2 = map(0, ym + 1);
          const A = (p1[0] - p0[0]) / frame.vw, B = (p1[1] - p0[1]) / frame.vw, C = p2[0] - p0[0], D = p2[1] - p0[1];
          const q = [map(0, y0), map(frame.vw, y0), map(frame.vw, y1), map(0, y1)];
          c.save(); c.setTransform(sx, 0, 0, sy, 0, 0); c.beginPath(); c.moveTo(q[0][0], q[0][1] - 0.6); c.lineTo(q[1][0], q[1][1] - 0.6); c.lineTo(q[2][0], q[2][1] + 0.6); c.lineTo(q[3][0], q[3][1] + 0.6); c.closePath(); c.clip();
          c.setTransform(sx * A, sy * B, sx * C, sy * D, sx * (p0[0] - C * ym), sy * (p0[1] - D * ym));
          drawRoomLayers(c); c.restore();
        }
      }
      c.restore(); c.filter = 'none';
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (sopt.her !== false) { c.drawImage(gl, 0, 0, W, Hh); if (hang.drawn && hang.cv) c.drawImage(hang.cv, 0, 0, W, Hh); if (crn.drawn && crn.cv) c.drawImage(crn.cv, 0, 0, W, Hh); if (teye.drawn && teye.cv) c.drawImage(teye.cv, 0, 0, W, Hh); if (cur.cv && cur.k > 0.01) c.drawImage(cur.cv, 0, 0, W, Hh); } // (the photo eye and the curtain hair are page canvases over the GL one: in every composed frame too, PiP, snapshot)
    if (sopt.fx !== false) c.drawImage(fx, 0, 0, W, Hh);
  }

  // ---------- lights(): modes, fades, flicker ----------
  function lightsTo(mode, ms = 0, lo = {}) {
    if (mode === 'flicker') {
      const end = lo.to || (lstate.mode === 'normal' ? 'out' : 'normal');
      if (safe()) return lightsTo(end, Math.max(400, ms || 0));
      const a = { ...lstate.mix }, b = LMODES[end] || LMODES.out, dur = Math.max(200, ms || 1400) / 1000;
      return new Promise((res) => { lstate.anim = { kind: 'flicker', t: 0, dur, a, b, end, res, next: 0, on: true }; });
    }
    const target = LMODES[mode]; if (!target) return Promise.resolve({ name: 'lights', done: false });
    if (!(ms > 0)) { lstate.anim?.res?.({ name: 'lights', done: false }); lstate.anim = null; lstate.mode = mode; lstate.mix = { ...target }; applyLights(); return Promise.resolve({ name: 'lights', mode, done: true }); }
    return new Promise((res) => { lstate.anim = { kind: 'fade', t: 0, dur: ms / 1000, a: { ...lstate.mix }, b: target, end: mode, res }; });
  }
  function stepLights(dt) {
    const an = lstate.anim; if (!an) return;
    an.t += dt; const u = clamp(an.t / an.dur, 0, 1);
    if (an.kind === 'fade') { const k = ease.sine(u); for (const key in an.b) lstate.mix[key] = an.a[key] + (an.b[key] - an.a[key]) * k; }
    else {
      // a failing bulb: on/off at irregular intervals, the off spells getting longer
      an.next -= dt;
      if (an.next <= 0) { an.on = !an.on; an.next = an.on ? 0.03 + rng() * 0.12 * (1 - u) : 0.04 + rng() * 0.22 * (0.4 + u); }
      const src = an.on ? an.a : an.b; for (const key in an.b) lstate.mix[key] = src[key];
    }
    if (u >= 1) { lstate.mix = { ...an.b }; lstate.mode = an.end; lstate.anim = null; an.res({ name: 'lights', mode: an.end, done: true }); }
    applyLights();
  }

  // ---------- slump / freeze ----------
  // ---------- API ----------
  // ---------- warm-up: everything a scare builds or compiles on its first call is done once, at idle after load ----------
  // (the face/hair vertex patches, the dead-eye iris texture, the shadow's white override pass, the under-desk figure),
  // so the first pound/approach/stretch frame lands on its sound instead of after a shader compile.
  const warmSt = { done: false, ms: 0 };
  function warmFx() {
    if (warmSt.done) return warmSt; warmSt.done = true;
    const t0 = performance.now();
    const step = (name, fn) => { try { fn(); } catch (e) { console.warn('[stage] warm ' + name, e); } };
    step('patches', () => { stretchInstall(); bangsInstall(); tearInit(); figInit(); udBuild(); shadowInit(); });
    step('iris', () => {
      if (rig._irisWarp || scare.on) return; // a look is on: leave it
      for (const w of [DEAD_WARP, PEEK_WARP, ...SCR_WARPS]) { rig.setIrisWarp(null); rig.setIrisWarp(...w); const t = rig.mats.iris?.map; if (t) renderer.initTexture(t); }
      renderer.compile(scene, camera);
      rig.setIrisWarp(null);
    });
    step('compile', () => {
      const keep = ud.mesh.visible; ud.mesh.visible = true; ud.mat.opacity = 0;
      bindLights(renderer); renderer.compile(scene, camera);
      ud.mesh.visible = keep;
    });
    step('shadow', () => { // one white silhouette pass into the shadow target: compiles the override programs for her skinned meshes
      const keepBg = scene.background, keepOv = scene.overrideMaterial, keepRT = renderer.getRenderTarget();
      scene.background = null; scene.overrideMaterial = shadow.white;
      renderer.setRenderTarget(shadow.rt); renderer.render(scene, camera);
      renderer.setRenderTarget(keepRT); scene.background = keepBg; scene.overrideMaterial = keepOv;
    });
    warmSt.ms = Math.round(performance.now() - t0);
    return warmSt;
  }

  const api = {
    host, renderer, scene, camera, rig, performer: perf, config: cfg, ink,
    warm: () => warmFx(), get _warm() { return warmSt.done ? { ms: warmSt.ms } : null; },
    get lighting() { return lighting; },
    get _rig() { return rig; }, get _L() { return L; }, get _perf() { return perf; }, _amb() { return amb; }, get _bo() { return bo; }, get _cam() { return camera; }, get _nb() { return nbk; }, _manual(on = true) { loop.manual = !!on; }, get _teye() { return teye; }, _pkaBusy() { return { shot: camState.shot, special: perf.special && (perf.special.type || 1), frozen: !!rig.frozen, absent: absent.on, bo: bo.on, apr: apr.on, pnd: pnd.on, scare: scare.on, stare: !!lstate.stare, corr: Object.keys(corr.act), bodyFrozen: !!perf.bodyFrozen, pka: pka.on }; }, _pe() { const g = peGeom(curProj, ['left', 'right']); const W = Math.hypot(g[0].O[0] - g[0].I[0], g[0].O[1] - g[0].I[1]); const im = peIrisImg(W * 0.21); return { g, W, im: im && [im.width, im.height], plates: !!teye.plates }; }, _tick(dt = 1 / 30) { step(dt); render(); }, // dev only
    _act(name, aopt = {}) { return api.play(name, { now: true, force: true, ...aopt }); }, // dev: play any clip now, e.g. _act('sip', {glitch: 'twice'})
    on(evt, fn) { (listeners[evt] ||= new Set()).add(fn); return () => listeners[evt]?.delete(fn); },
    off(evt, fn) { listeners[evt]?.delete(fn); },
    actions: () => ACTIONS.map((a) => ({ ...a, aka: [...a.aka] })),
    faces: () => Object.keys(FACES),
    play(name, popt = {}) {
      name = ALIASES[name] || name;
      if (popt.cup === 'cup2' && ['sip', 'blow_cocoa', 'check_cup', 'hold_mug'].includes(name)) {
        if (!rig.cup2?.visible) return Promise.resolve({ name, done: false, error: 'no cup2' });
        return perf.play('cup2_sip', { force: true, ...popt });
      }
      switch (name) {
        case 'peek': return popt.rect ? api.peek(popt.rect, popt) : Promise.resolve({ name, done: false });
        case 'freeze': api.freeze(); return Promise.resolve({ name, done: true });
        case 'slump': return api.slump();
        case 'snap_close': return api.snapClose(popt);
        case 'real_eye': return api.realEye(popt.ms ?? 80);
        case 'cursor_glance': if (popt.x != null) return api.cursorGlance(popt.x, popt.y); break;
      }
      if (perf.exclude.has(name) && !popt.force && ACTIONS.find((a) => a.name === name)?.group !== 'director') return Promise.resolve({ name, done: false, error: 'excluded' });
      return perf.play(name, popt);
    },
    // idle(false) stops the whole idle brain (she just sits); idle.on()/idle.off() pause only the ambient layer
    idle(on, iopt = {}) { perf.idle(on, iopt); },
    activity(name, aopt = {}) { perf.setActivity(name, aopt); },
    mode(name) { perf.setMode(name); },
    // the idle brain stops picking these (aliases ok) until called again with []; a running clip finishes normally
    // groups: 'cosy' (drinks, stretches, yawns, hair play, little laughs and waves), 'drink', 'window'
    idleExclude(names = [], xopt = {}) {
      const out = new Set(xopt.add ? perf.exclude : []);
      for (const n of names || []) for (const m of EXCLUDE_GROUPS[n] || [ALIASES[n] || n]) out.add(m);
      perf.exclude = out; return [...out];
    },
    // drive her mouth (aa, capped 0.35) from a Web Audio AnalyserNode; null stops it
    mouth(analyser) { voice.an = analyser && typeof analyser.getFloatTimeDomainData === 'function' ? analyser : null; if (!voice.an) voice.v = 0; },
    gaze(target, gopt = {}) {
      if (target == null || target === 'auto') { perf.gaze(null); return; }
      let pt;
      if (target === 'camera') pt = () => camera.position;
      else if (target === 'monitor') pt = points.monitor.clone();
      else if (target === 'window') pt = points.window.clone();
      else if (target === 'door') pt = points.door.clone();
      else if (target === 'desk') pt = () => perf.penFix.clone();
      else if (typeof target === 'object' && 'x' in target) { const ray = clientRay(target.x, target.y); const depth = 0.6; pt = ray.o.clone().add(ray.d.multiplyScalar(depth / Math.max(0.2, -ray.d.z))); }
      else return;
      perf.gaze(pt, { ...gopt, cam: target === 'camera', follow: gopt.follow ?? (target === 'camera' && gopt.blink === false ? 1 : undefined) });
      if (perf.gazeOv) perf.gazeOv.cam = target === 'camera';
      if (wantSnap(target === 'camera', gopt.snap)) gazeSnap();
    },
    expression(name, w = 0.3, ms = 400, eopt = {}) { const eo = typeof eopt === 'number' ? { hold: eopt } : eopt || {}; if (eo.scripted) perf.smileScriptedUntil = perf.time + (eo.hold ?? 2000) / 1000 + 0.5; perf.expression(name, w, ms, eo.hold); }, // smiles are damped inside (perf._smileGov)
    typing(on) { if (on && camState.shot === 'hand') return; perf.typing(!!on); }, // the hand cam: she writes on
    cursorGlance(x, y) {
      const ray = clientRay(x, y); const pt = ray.o.clone().add(ray.d.multiplyScalar(0.6 / Math.max(0.2, -ray.d.z)));
      return perf.play('cursor_glance', { point: pt });
    },
    peek(rect, popt = {}) {
      if (camState.shot !== 'stream' || rig.frozen) return Promise.resolve({ name: 'peek', done: false });
      if (perf.special?.type === 'peek') perf.special = null;
      const sol = solvePeek(rect, popt); if (!sol) return Promise.resolve({ name: 'peek', done: false });
      const from = makePose(); copyPose(from, perf.P);
      from.hip.copy(rig.s.hip.x); from.lean.copy(rig.s.lean.x); from.head.copy(rig.s.head.x); from.gaze.copy(rig.s.gazeHead.x);
      for (const sd of ['R', 'L']) { from[sd].pos.copy(rig.s[sd].wrist.x); from[sd].eff = 'wrist'; }
      const pan0 = camState.panX;
      perf.typing(false);
      return new Promise((resolve) => {
        perf.beginPeek({ from, to: sol.to, dur: (popt.ms ?? 1000) / 1000, blink: popt.blink ?? false, resolve, solution: sol });
        env.onPeekFrame = (k, sp) => { if (!sp.back) { camState.panX = pan0 + (sol.panX - pan0) * k; applyCamera(); } };
        emit('peek', { kind: sol.kind, eye: sol.which, target: sol.target });
      });
    },
    // peekAround(rect, {side, hold, ms, snap}): something covers the video (a panel, a modal, the page edge): she leans
    // her head and upper body out past its edge, slowly (1.2-2 s, the last part stop-motion), one eye and part of her
    // face clear of it, the rest still behind; eyes on you, head a little tilted. rect: the covered part, player
    // fractions {x, y, w, h} (or {left, top, right, bottom}; a DOMRect / element / selector in px also works).
    // side: 'left' | 'right' (out past that edge of it), 'top' (up over its top edge), 'bottom' (down under its bottom
    // edge); default: the free side nearest her face. hold: ms she stays (default: until unpeekAround / the obstacle
    // goes); snap back is a hard cut to writing, as if she never moved.
    peekAround(rect, popt = {}) { return peekAround(rect, popt); },
    // renderOnce(): one loop frame now, even with the tab hidden (pip.js: rAF has stalled). Keeps the frame cap, the
    // hiccups and the scream's hold. true if it drew. compose(ctx, W, H): the whole picture as it shows, into a 2D context.
    renderOnce() { return tickBody(performance.now(), true); },
    compose(ctx, W, H) { if (ctx) composeAll(ctx, W ?? ctx.canvas.width, H ?? ctx.canvas.height); },
    // closeFocus(false): keep her sharp at the lens (default on: within ~0.4 m her layer defocuses and darkens). Returns closeK.
    closeFocus(on = true) { cfoc.on = !!on; return closeFocus(); },
    // faceAt(): where her head is now, in #player fractions {x, y, r} (r: about the head's radius as a fraction of the
    // player's height), plus px / py / rpx in viewport pixels; visible false while she is hidden. null before layout.
    faceAt() {
      const hr = host.getBoundingClientRect(), pl = document.getElementById('player'), pr = pl ? pl.getBoundingClientRect() : hr;
      if (!hr.width || !pr.width || !pr.height) return null;
      camera.updateMatrixWorld();
      const head = rig.nb('head').getWorldPosition(new V3()).add(new V3(0, 0.07, 0.01)), v = head.clone().project(camera);
      if (!isFinite(v.x) || !isFinite(v.y)) return null;
      const side = new V3().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(0.105), e = head.clone().add(side).project(camera);
      const px = hr.left + ((v.x + 1) / 2) * hr.width, py = hr.top + ((1 - v.y) / 2) * hr.height;
      const rpx = Math.hypot(((e.x - v.x) / 2) * hr.width, ((e.y - v.y) / 2) * hr.height);
      return { x: (px - pr.left) / pr.width, y: (py - pr.top) / pr.height, r: rpx / pr.height, px, py, rpx, visible: !absent.on && rig.vrm.scene.visible, inFrame: Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 };
    },
    // notebook({pages: [{lines, crossed, margin, name}], page|flipTo, cross, live}): what is in her exercise book (seen with
    // shot('hand')). One page: she is writing it (each line appears as her pen goes along it; past the given lines, more
    // homework). Several: a diary, every page already full. flipTo(i): her hand turns back (or on) to page i. cross: page
    // index whose name lines she scratches out (all its lines if it has no name). Methods: glimpse(name, ms) writes the
    // name in the margin for ms; flipTo(i); cross(line, {page}); state(). Emits stage:corrupt {kind: 'notebook',
    // phase: 'flip'|'cross'|'write'} as the page lifts / the pen touches.
    notebook: Object.assign((spec = {}) => NB().set(spec), {
      glimpse: (name, ms = 520) => NB().glimpse(name, ms),
      flipTo: (i) => NB().flipTo(i),
      cross: (line, copt = {}) => NB().cross(line, copt),
      state: () => (nbk ? nbk.state() : null),
    }),
    // setPlate(url, {hard, out}): another picture of the room in place of the plate (atmos.js: the room changed while
    // nobody watched). Loaded and decoded first, then swapped in one frame (hard, default) or crossfaded over fade ms
    // (hard: false). out: its lamp-off picture (lights('out') shows that, not the unchanged room_<L>_out.jpg); without it
    // the default lamp-off picture stays. The override belongs to the lighting it was set in: setLighting() to another
    // lighting shows that lighting's own plate (or its own override), and coming back shows this one again.
    // null: back to the default plate (and lamp-off plate) for the current lighting. Resolves true once it shows.
    async setPlate(url, popt = {}) {
      const tok = ++plateOv.tok, load = async (u) => {
        const href = new URL(u, SITE).href;
        const im = await new Promise((res) => { const i2 = new Image(); i2.onload = () => res(i2); i2.onerror = () => res(null); i2.src = href; });
        try { await im?.decode?.(); } catch (e) { /* drawn anyway */ }
        return im ? [href, im] : [null, null];
      };
      let img = null, outImgN = null, outUrl = null;
      if (url) { [url, img] = await load(url); if (!img) return false; }
      if (url && popt.out) [outUrl, outImgN] = await load(popt.out);
      if (tok !== plateOv.tok) return false;
      if (!plateOv.base) plateOv.base = bgInfo;
      const base = plateOv.base; if (!base) return false;
      const ghost = popt.hard === false && bg.src ? bg.cloneNode() : null;
      plateOv.byL[lighting] = img ? { url, img, outUrl, outImg: outImgN } : null;
      if (img) { bg.src = url; bgInfo = { ...base, url, w: img.naturalWidth, h: img.naturalHeight, img }; } else { bg.src = base.url; bgInfo = base; }
      const ob = plateOv.outBase;
      if (outImgN) { outImg.src = outUrl; Object.assign(outInfo, { ok: true, img: outImgN, w: outImgN.naturalWidth, h: outImgN.naturalHeight }); }
      else if (ob) { if (ob.ok) outImg.src = ob.src; else outImg.removeAttribute('src'); Object.assign(outInfo, { ok: ob.ok, img: ob.img, w: ob.w, h: ob.h }); }
      if (ghost) {
        bg.after(ghost); ghost.style.transition = `opacity ${popt.fade ?? 2500}ms linear`;
        requestAnimationFrame(() => { ghost.style.opacity = '0'; setTimeout(() => ghost.remove(), (popt.fade ?? 2500) + 100); });
      }
      drawPatch(); drawHide(); render();
      return true;
    },
    get plate() { return plateOv.byL[lighting]?.url || null; },
    // creepPose(k): 0..1, at once (call it while nobody watches). Up to 0.45 her chair is pulled in towards the lens (up to
    // 13 cm; she writes on, closer). Past 0.45 she is not at the desk any more: sitting right in front of the camera,
    // still, hands in her lap, head a little down, eyes on the lens; 0.45 -> 1 brings her from ~1 m to 0.67 m off it.
    creepPose(k = 0, copt = {}) { return creepPose(k, copt); },
    get creep() { return crp.k; },
    // penHand('L'|'R'): which hand she writes with, at once (the pen jumps to that hand, the pose snaps)
    penHand(side = 'R') {
      const L = side === 'L'; if ((rig.penSide || 'R') === (L ? 'L' : 'R')) return rig.penSide || 'R';
      rig.penSide = L ? 'L' : 'R'; perf.penHand = rig.penSide; rig.s.R.glide = null; rig.s.L.glide = null; rig.penTipTarget = null; rig.penFlex = 0;
      if (!perf.special && !rig.frozen) { snapPose(30); rig.syncPen(); render(); }
      return rig.penSide;
    },
    // prop('cup2', true | 'empty' | false, {animate, instant, steam}): the second cup on the empty side of her desk.
    // true + animate (default): her left hand brings it up from beside the chair and pushes it over (5.4 s; events
    // cuppick / cupdown2 / cupslide), full and steaming ({steam: false}: cold). 'empty': the cup, no cocoa, no steam.
    // animate:false / instant:true, a scare running, or already there: it just is. false: gone.
    // play('sip', {cup: 'cup2'}): she drinks from it (left hand, eyes on you once it is up; 6.4 s).
    prop(name, on = true, popt = {}) {
      if (name !== 'cup2' || !rig.cup2) return Promise.resolve({ name, done: false });
      const cf = cfg.cup2, cup = rig.cup2;
      if (!on) { cup.visible = false; api.steam(false, { cup: 'cup2' }); return Promise.resolve({ name, done: true }); }
      // 'empty': the cup stays, the cocoa in it is gone (and its steam); true: full and hot (steam on unless {steam: false})
      const empty = on === 'empty'; if (rig.cocoa2) rig.cocoa2.visible = !empty;
      api.steam(!empty && popt.steam !== false, { cup: 'cup2' });
      const busy = perf.special || rig.frozen || apr.on || pnd.on || bo.on || absent.on || scr.on;
      if (popt.animate === false || popt.instant || busy || cup.visible) { cup.visible = true; cup.position.set(cf.x, cfg.desk.top, cf.z); cup.quaternion.identity(); if (cup.userData.shadow) cup.userData.shadow.visible = true; return Promise.resolve({ name, done: true }); }
      cup.visible = false;
      return perf.play('cup2_give', { force: true, ...popt });
    },
    // steam(on, {cup}): the steam from her mug (default) or the second cup. Off is instant: the wisps are gone in the same
    // frame (stage:corrupt {kind: 'steam', phase: 'stop'} for the room sound to drop with it); on brings it back.
    steam(on = true, sopt = {}) {
      const two = sopt.cup === 'cup2', was = two ? fxState.steam2On : fxState.steamOn;
      if (two) { fxState.steam2On = !!on; if (!on) fxState.steam2.length = 0; } else { fxState.steamOn = !!on; if (!on) fxState.steam.length = 0; }
      if (was !== !!on) juEmit('steam', on ? 'start' : 'stop', { cup: two ? 'cup2' : 'mug' });
      return !!on;
    },
    get steamOn() { return fxState.steamOn; },
    // breach('fingers', {ms}): four fingertips from inside the video curl over the player's bottom edge onto the page (2 s)
    // breach('hair', {rect, ms}): a lock of her hair hangs over the top edge of a panel (rect: element / selector /
    // player fractions {x, y, w, h} / client px). Emits stage:corrupt {kind: 'breach', phase: 'start'|'end', what}.
    breach(what, bopt = {}) {
      if (what === 'fingers') return brc.fingers(bopt.ms ?? 2000, bopt);
      if (what === 'hair') return brc.hair(bopt.rect || bopt.el || null, bopt.ms ?? 2000, bopt);
      return Promise.resolve({ name: 'breach', done: false });
    },
    // hairStrand({ms, x, len}): long hair hanging over the top of the screen; the cursor moves it (a chain per strand:
    // lag, overshoot, gravity). Returns {el, stop(fadeMs), done}.
    hairStrand(sopt = {}) { return brc.strand(sopt); },
    edgeFingers(eopt = {}) { return brc.fingers(eopt.ms ?? 2000, eopt); }, // = breach('fingers')
    hairEdge(a, eopt = {}) { // = breach('hair'); hairEdge(rectOrEl, {ms}) or hairEdge({el, rect, ms}) (director.js)
      const o = a && typeof a === 'object' && !(a instanceof Element) && (a.el || a.rect) ? { ...a, ...eopt } : { ...eopt, rect: a ?? eopt.rect };
      return brc.hair(o.el || o.rect || null, o.ms ?? 2000, o);
    },
    // eyeshine({ms, at}): two tiny points of light at eye height in a dark corner of the room, there and gone on one frame
    eyeshine(eopt = {}) { return eyeshine(eopt); },
    unpeekAround(popt = {}) { return pkaBack(popt.snap !== false); },
    // peekAuto(on, {p, after}): follow ui:occlude by itself. p: chance per occlusion (0.25), after: ms the obstacle has
    // to stay up first (4000). Moved or closed obstacle: hard cut back.
    peekAuto(on = true, aopt = {}) { pka.auto = !!on; if (aopt.p != null) pka.p = clamp(aopt.p, 0, 1); if (aopt.after != null) pka.after = Math.max(0, aopt.after); if (!on) { clearTimeout(pka.timer); pka.wait = null; } return { on: pka.auto, p: pka.p, after: pka.after }; },
    get peekState() { return { on: pka.on, auto: pka.auto, p: pka.p, after: pka.after, side: pka.side || null, src: pka.src }; },
    // lookAtPage(x, y, {head, hold}): eyes to a point on the page (client px, inside the player or not: the chat
    // input, a hovered button, the corner the mini window is in), extrapolated past the frame. head: 0..1 head turn.
    lookAtPage(x, y, lopt = {}) {
      if (x == null) { perf.gaze(null); return Promise.resolve({ name: 'look_page', done: true }); }
      const pt = pagePoint(x, y); if (!pt) return Promise.resolve({ name: 'look_page', done: false });
      const hold = lopt.hold ?? 1600, follow = clamp(lopt.head ?? 0, 0, 1);
      perf.gaze(pt, { hold, blink: lopt.blink !== false, follow: follow * 0.9, slow: lopt.slow ?? 0.12 });
      return new Promise((res) => setTimeout(() => res({ name: 'look_page', done: true }), Math.min(hold, 4000)));
    },
    unpeek(popt = {}) {
      if (perf.special?.type !== 'peek') return Promise.resolve({ name: 'unpeek', done: false });
      const pan0 = camState.panX;
      return new Promise((resolve) => {
        perf.endPeek((popt.ms ?? 900) / 1000, resolve);
        env.onPeekFrame = (k, sp) => { if (sp.back) { camState.panX = pan0 * (1 - k); applyCamera(); } };
      });
    },
    freeze() { perf.freeze(); },
    slump() { return perf.slump(); },
    recover(ropt = {}) { clearTimeout(api._fbT); perf.bodyFrozen = false; perf.leanOv = null; perf.recover(ropt); if (lstate.stare && (autoStare || ropt.face !== false)) stareFace(false); if (camState.panX) { camState.panX = 0; applyCamera(); } },
    snapClose(sopt = {}) {
      perf.recover({});
      for (let pass = 0; pass < 2; pass++) { perf.front(); for (let i = 0; i < 30; i++) perf.update(1 / 60); setShot('close'); }
      perf.front(); for (let i = 0; i < 20; i++) perf.update(1 / 60);
      if (sopt.stare !== false) { stareFace(true); autoStare = true; }
      if (sopt.cold !== false) { coldLight(true); autoStare = true; }
      render(); emit('shot', { name: 'close' });
      return new Promise((res) => { const ms = sopt.ms ?? 0; if (ms > 0) setTimeout(() => res({ name: 'snap_close', done: true }), ms); else res({ name: 'snap_close', done: true }); }); },
    shot(name) { if ((name === 'stream' || name === 'empty') && autoStare) { stareFace(false); coldLight(false); autoStare = false; } setShot(name); emit('shot', { name }); },
    // a flash of the real eyes for ms (several calls overlap fine); realEyes() keeps them
    async realEye(ms = 80) {
      await getRealTex(); ms = Math.max(16, +ms || 80);
      realState.until = Math.max(realState.until, performance.now() + ms); applyEyes(); render();
      return new Promise((res) => { setTimeout(() => { applyEyes(); res({ name: 'real_eye', done: true }); }, ms + 2); });
    },
    // persistent: her eyes are the real eyes (iris, wet sclera, no anime highlight) until realEyes(false). blood 0..3
    // they look at you: eyes on the camera (head only a little) unless track:false or she is already squared up
    async realEyes(on, ropt = {}) {
      await getRealTex(); realState.on = !!on; realState.blood = clamp(Math.round(ropt.blood || 0), 0, 3); applyEyes();
      if (on && ropt.track !== false && perf.special?.type !== 'front') { const g = () => camera.position.clone(); perf.gaze(g, { hold: -1, blink: ropt.blink !== false, follow: ropt.follow ?? 0.3 }); realState.gaze = perf.gazeOv; }
      else if (!on && realState.gaze) { if (perf.gazeOv === realState.gaze) perf.gaze(null); realState.gaze = null; }
      render();
      return { name: 'real_eyes', on: realState.on, blood: realState.blood };
    },
    stareFace(on = true, kind = 'stare') { stareFace(on, kind); autoStare = false; },
    coldLight(on = true) { coldLight(on); autoStare = false; },
    lights(mode = 'normal', ms = 0, lopt = {}) { return lightsTo(mode, ms, lopt); },
    get lightsMode() { return lstate.mode; },
    figures(n = 0, fopt = {}) { return setFigures(n, fopt); },
    _figFlash(k = null) { figs.force = k; }, // dev stills: hold the figures' flash level (null: follow the lightning)
    _figVis() { return figs.groups.some((g) => g.visible && g.count > 0) ? figs.list.map((f) => f.name).join(',') : ''; }, // dev: drawn this frame?
    // corrupt(kind, {ms, k}): 'jerk' | 'overturn' | 'stretch' | 'tear' | 'closer' | 'shadow', combinable ('jerk+overturn'
    // or an array). ms (default 4000; 0 = until corrupt(null)), k 0..1.5 (strength). Safe mode: gentle versions.
    // Resolves when it ends. corrupt(null) ends all. Emits 'stage:corrupt' {kind, phase, ms, k} on WW.bus.
    corrupt(kind, copt = {}) { return corrupt(kind, copt); },
    // 咒怨 pieces. approach({steps 5-7, from 'dark'|'window'|'behind'|[x,z], stepMs, cutMs, holdMs, liftMs, tearMs}): the A-ending
    // hit; resolves after the last tear. approach(null) ends it and puts her back in her chair.
    approach(aopt = {}) { return approach(aopt); },
    hairOverFace(on = true, hopt = {}) { return hairOverFace(on, hopt); }, // {k, ms, snap}
    underDesk(ms = 2400, uopt = {}) { return underDesk(ms, uopt); }, // {at: [x, z], above}
    hairTop(on = true, hopt = {}) { return hairTop(on, hopt); }, // {cx, span, seed, ms (in/out time), snap}
    snapStare(ms = 12000, sopt = {}) { return snapStare(ms, sopt); },
    // pound(n, {ms (first hit's cycle), alternate, glass (m from the lens), face (m), tilt}); pound(null) stops. Resolves after.
    // glassStill(on, {amount, blood}): replaces pound() (retired: the face on the glass read as comic). One still close
    // frame: she is right at the lens (leanIn close), dead still (body and head frozen), the photo eyes on both eyes
    // (blood 1: the red line on one), mouth closed, no hands in frame, cold dim light. off: back as she was.
    glassStill(on = true, go = {}) {
      if (!on) { if (!api._gs) return Promise.resolve({ name: 'glass_still', on: false }); api._gs = false; peSet('glass', false); stareFace(false); perf.bodyFrozen = false; api.leanIn(false); if (perf.gazeOv === api._gsG) perf.gaze(null); emit('glass_still', { on: false }); return Promise.resolve({ name: 'glass_still', on: false }); }
      api._gs = true; perf.bodyFrozen = false; api.leanIn(true, { amount: go.amount ?? 'close' });
      api.gaze('camera', { hold: -1, blink: false, follow: 1, square: true }); if (perf.gazeOv) perf.gazeOv.snap = 8; api._gsG = perf.gazeOv;
      if (perf.leanOv) Object.assign(perf.leanOv, { snap: 70 }); for (let i = 0; i < 70; i++) perf.update(1 / 60); rig.resetPhysics?.();
      stareFace(true); peSet('glass', true, { both: true, blood: go.blood ?? 1 });
      perf.bodyFrozen = true; render(); emit('glass_still', { on: true });
      return Promise.resolve({ name: 'glass_still', on: true });
    },
    // test hook: hold the pound at hit i, phase u (0..1; 0.72 = impact)
    _pndAt(i, u) { if (!pnd.on) return null; pnd.phase = 'test'; pnd.w = 1; pnd.i = i; pnd.hit = false; pnd.tear.mode = 'clean'; pnd.tearUntil = 0; pndHands(u, i); if (Math.abs(u - 0.72) < 0.01) { pnd.hit = true; pndImpact(i); pnd.tearUntil = 0; } for (let j = 0; j < 3; j++) perf.update(1 / 60); render(); return { i, u }; },
    // test hook: approach({manual: true}) then _aprAt(step) to cut to a step; lift 0..1 holds the last step's lift there
    _aprAt(k, lift = null) {
      if (!apr.on) return null; const n = apr.steps.length; k = clamp(k, 0, n - 1);
      if (apr.cur !== apr.steps[k]) aprCut(n, k, 30);
      if (lift != null) {
        if (!apr.lift) { rig.hairFront = 0.35; bangsTo(0.4, true); apr.side = 1; if (!safe()) peSet('approach', true, { both: true, blood: 1 }); else rig.setIrisWarp(...DEAD_WARP); }
        apr.lift = { k: 0, t0: performance.now(), ms: 520, fixed: lift };
        for (let i = 0; i < 40; i++) { aprStep(); perf.update(1 / 60); } render();
      }
      return { k, n };
    },
    // test hook: put a running corruption at u (0..1) and hold it there; x: {mode} for tear, {wrong} for jerk
    _corrAt(kind, u, x = {}) {
      const a = corr.act[kind]; if (!a) return null;
      clearTimeout(a.timer); a.timer = null; const span = a.ms > 0 ? a.ms : 6000; a.t0 = performance.now() - u * span; a.fixedU = u;
      if (kind === 'closer') { for (const t of a.timers || []) clearTimeout(t); a.timers = []; const n = Math.max(1, a.o.steps ?? (a.safe ? 1 : 3)); const i = Math.min(n, Math.floor(u * (n + 1) + 1e-6)); if (i > (a.cut || 0)) { a.cut = i; closerCut(a, i, n); } }
      if (kind === 'tear' && x.mode) { a.mode = x.mode; a.seed = x.seed ?? 12345; a.next = Infinity; }
      if (kind === 'jerk') { if (x.wrong) { jerkWrong(a.k); corr.jk.wrong = 1e9; } else corr.jk.wrong = 0; }
      if (x.settle) for (let i = 0; i < x.settle; i++) { perf.update(1 / 60); corrStep(1 / 60); }
      render(); return { u: +corrU(a).toFixed(2) };
    },
    get corruptState() { return Object.fromEntries(Object.entries(corr.act).map(([k, a]) => [k, { u: +corrU(a).toFixed(2), k: a.k, steps: a.steps }])); },
    scareLook(name) { if (name === 'void') SCARE_LOOK = null; else if (SCARE_LOOKS[name]) SCARE_LOOK = SCARE_LOOKS[name]; return SCARE_LOOK ? Object.keys(SCARE_LOOKS).find((k) => SCARE_LOOKS[k] === SCARE_LOOK) : 'void'; }, // what scareFace({eyes:'void'}) shows outside safe mode: 'void' (default) | 'pinpoint' | 'real' | 'dead'
    figureSlots: () => ({ slots: Object.keys(FIG_SLOTS), presets: Object.fromEntries(Object.entries(FIG_PRESETS).map(([k, v]) => [k, [...v]])) }),
    // her monitor shows cv (e.g. ui.live.mirror's live page canvas, ~15 fps, 16:10 or portrait). It is uploaded at up
    // to mopt.fps (30) while the screen is in view; calling monitorScreen(cv) again with the same canvas uploads at once.
    monitorScreen(cv, mopt = {}) {
      if (mopt.fps) monTex.fps = clamp(+mopt.fps, 1, 60);
      if (cv && cv.getContext) { monBind(cv); monTex.live = true; monTex.dirty = true; }
      else { monBind(monDefault); monTex.live = false; }
      return { aspect: monTex.w / Math.max(1, monTex.h), size: monContentSize() };
    },
    dolly(kind = 'back', ms = 6000) { return startDolly(kind, ms); },
    glitch(kind = 'hiccup', ms, gopt = {}) { if (gopt.sound) { try { window.WW?.audio?.glitch?.(kind === 'hiccup' ? 'hiccup' : 'tear', ms); } catch (e) { /* audio */ } } return startGlitch(kind, ms); }, // {sound: true}: its sound on the same frame
    // the one jump scare: from wherever she is (slumped) to her face filling the frame, within two frames
    lunge(ms = 1500) {
      perf.recover({}); perf.front(); stareFace(true, 'wide'); coldLight(true); autoStare = true;
      for (let i = 0; i < 24; i++) perf.update(1 / 60);
      const keep = SHOTS.lunge.vis;
      SHOTS.lunge.vis = keep * 1.9; setShot('lunge'); SHOTS.lunge.vis = keep; render(); emit('shot', { name: 'lunge' });
      requestAnimationFrame(() => requestAnimationFrame(() => { if (camState.shot === 'lunge') { setShot('lunge'); render(); } }));
      return new Promise((res) => setTimeout(() => res({ name: 'lunge', done: true }), Math.max(60, ms)));
    },
    keepFaceSize(on = true) { faceKeep.on = !!on; faceKeep.ref = on ? frame.hh : 0; updateFaceKeep(); if (camState.shot === 'stream') { camState.zoom = faceKeep.z; applyCamera(); } },
    // she writes text on the page (LongCang handwriting, revealed with the pen). wopt: facing 'viewer' (default, upside
    // down for her, readable to you after dolly('paper')) | 'her'; perChar 0.5 s; size m; line; tone 0..1
    writeText(text, wopt = {}) { return writeText(text, wopt); },
    pipMode(on = true) { pip.on = !!on; pipUpdate(); },

    // level 0..1: how wrong she is (0 = clean, S1-2). {ms}: a brief spike of everything, then back to level
    uncanny(level = 0, uopt = {}) {
      if (uopt.ms > 0) { unc.spikeUntil = performance.now() + uopt.ms; uncStep(0); return { name: 'uncanny', spike: uopt.ms }; }
      const was = unc.level; unc.level = clamp(+level || 0, 0, 1);
      if (unc.level <= 0) { unc.spikeUntil = 0; for (const fx of UNC) uncSet(fx, false); }
      else if (was <= 0) { const fx = UNC[Math.floor(rng() * UNC.length)]; uncSet(fx, true); unc.t[fx] = 3 + rng() * 5; } // it starts with one thing, at once
      return { name: 'uncanny', level: unc.level, on: UNC.filter((f) => unc.on[f]) };
    },
    get uncannyState() { return { level: unc.level, on: UNC.filter((f) => unc.on[f]) }; },
    // 一二三木头人: she turns away to the window (on) / snaps back (off)
    // her back half to the lens, face to the window. Wins over any held gaze / headTo / glassLook / leanIn / freezeBody
    // and the idle layer. Timed on the wall clock (lands in topt.ms at any frame rate); resolves once the turn is drawn.
    turnAway(on = true, topt = {}) {
      const prev = perf.turnOv, k = prev ? prev.k : 0;
      if (on) {
        perf.gazeOv = null; perf._glassEnd?.(false); if (perf.leanOv) perf.leanOv.on = 0;
        if (perf.bodyFrozen) api.unfreezeBody?.();
        if (perf.special && perf.special.type !== 'pose') { if (perf.special.type === 'peek') perf.special.resolve?.({ name: 'peek', done: false }); perf.special = null; }
        if (rig.frozen) rig.unfreeze();
        if (perf.layers.head) perf._stop('head', false);
      }
      // headOnly: turned away (or turning), only her head comes round over the shoulder to the lens (false: back to the window)
      if (on && topt.headOnly != null && prev && prev.on) {
        const lb = prev.look, lk = lb ? lb.k : 0, dur = topt.ms ?? (topt.headOnly ? 1400 : 500);
        prev.look = { on: topt.headOnly ? 1 : 0, k: lk, from: lk, t0: performance.now(), dur };
        return new Promise((res) => setTimeout(() => res({ name: 'turn_away', on: true, headOnly: !!topt.headOnly, done: true }), dur + 60));
      }
      const old = prev?.waiters || [];
      perf.turnOv = { on: on ? 1 : 0, k, from: k, t0: performance.now(), dur: topt.ms ?? (on ? 450 : 220), u: 0, settle: 0, waiters: [] };
      if (on && topt.headOnly) perf.turnOv.look = { on: 1, k: 0, from: 0, t0: performance.now() + (topt.ms ?? 450), dur: topt.headMs ?? 1400 };
      for (const r of old) r({ name: 'turn_away', on: !on, done: false });
      return new Promise((res) => {
        perf.turnOv.waiters.push(res);
        setTimeout(() => { const w = perf.turnOv?.waiters; if (w && w.includes(res)) { w.splice(w.indexOf(res), 1); res({ name: 'turn_away', on: !!on, done: true }); } }, (topt.ms ?? 450) + 1500); // never hang
      });
    },
    get turnedAway() { return !!(perf.turnOv && perf.turnOv.on && perf.turnOv.k > 0.9); },
    // DDLC-style face, applied instantly: {eyes:'void'|'real', tears:bool, smile:'wide', tilt:deg}; null restores.
    // Combines with lunge(), stareFace(), glitch('scare').
    async scareFace(so = null) { if (so && scareEyes(so.eyes) === 'real') await getRealTex(); applyScare(so); render(); return { name: 'scare_face', on: scare.on, eyes: scare.eyes }; },
    get scareState() { return { ...scare }; },
    // dev / art stills: set up a shot with a scare preset, render one frame to a dataURL, put everything back.
    // ropt: { shot:'close'|'lunge'|'stream', scare:{...}|null, realEyes, blood, stare, cold, lights, width, height, background, type }
    async renderStill(ropt = {}) {
      const keepShot = camState.shot, keepScare = ropt.scare !== undefined ? { ...scare } : null, keepReal = { on: realState.on, blood: realState.blood };
      perf.recover({});
      if (ropt.pose) perf.poseAt(ropt.pose, ropt.poseT ?? 2, {});
      if (ropt.lights) lightsTo(ropt.lights, 0);
      const shot = ropt.shot || 'close';
      if (shot === 'stream') setShot('stream');
      else { perf.front(); for (let i = 0; i < 20; i++) perf.update(1 / 60); setShot(shot); }
      if (ropt.stare !== false && shot !== 'stream') stareFace(true, shot === 'lunge' ? 'wide' : 'stare');
      if (ropt.cold !== false && shot !== 'stream') coldLight(true);
      if (ropt.realEyes) { await getRealTex(); realState.on = true; realState.blood = ropt.blood || 0; }
      if (ropt.scare !== undefined) { if (scareEyes(ropt.scare?.eyes) === 'real') await getRealTex(); applyScare(ropt.scare); }
      applyEyes();
      for (let i = 0; i < 6; i++) step(1 / 60);
      const url = api.snapshot({ width: ropt.width || 1920, height: ropt.height || 1080, background: ropt.background, type: ropt.type, quality: ropt.quality });
      if (ropt.restore !== false) {
        if (keepScare) applyScare(keepScare.on ? keepScare : null);
        realState.on = keepReal.on; realState.blood = keepReal.blood; applyEyes(); stareFace(false); coldLight(false); autoStare = false; if (ropt.lights) lightsTo('normal', 0); perf.recover({}); setShot(keepShot === 'dolly' ? 'stream' : keepShot); }
      return url;
    },
    // the catch-light in her eyes shows this text, tiny and mirrored (null clears)
    eyeReflect(text = null) { rig.setEyeReflect(text ? String(text) : null); render(); },

    // she leaves the video: 'lean' (head + a hand over the player's edge, eyes on the chat input; opts.edge
    // 'top'|'left'|'right', opts.hand 'L'|'R', opts.at 0..1 along the edge, opts.ms then she sinks back),
    // 'peek' (opts.rect: DOMRect | element | selector; head top and eyes over its edge, eyes on the pointer),
    // 'lunge' (out of the video at you, bigger than the page; real eyes; opts.ms 700, opts.hold 450), 'none'.
    // The video shows the empty chair while she is out.
    breakout(mode = 'none', bopt = {}) { return breakout(mode, bopt); },
    volumeReach(opts) {
      if (!opts) { if (bo.mode === 'volume') boStop(); return true; }
      if (bo.on || perf.special || rig.frozen || camState.shot !== 'stream') return false;
      breakout('volume', { ...opts, flat: false, real: false }).catch(() => { if (bo.mode === 'volume') boStop(); });
      return bo.mode === 'volume';
    },
    breakoutPrepare() { return boPrepare(); },
    get breakoutMode() { return bo.on ? bo.mode : 'none'; },
    _breakoutAt(t) { boAt(t); },

    // --- 一二三木头人 (she only moves when nobody is looking) ---
    // the chair is empty, the room goes on. ms > 0: a soft fade (emits 'creak' at the start for the chair sound)
    hideHer(on = true, hopt = {}) {
      const ms = hopt.ms ?? 0;
      if (absent.fade) { clearInterval(absent.fade.t); absent.fade.res(); absent.fade = null; }
      emit('hide', { on: !!on, ms }); if (ms > 0) emit('creak', { on: !!on });
      if (!(ms > 0)) { setAbsent(on); render(); return Promise.resolve({ name: 'hide_her', on: !!on, done: true }); }
      if (!on && hopt.from === 'below') return climbUp(ms); // she comes back up from behind the desk, eyes first
      if (!on) setAbsent(false);
      return new Promise((res) => {
        const t0 = performance.now();
        const f = { res: () => res({ name: 'hide_her', on: !!on, done: true }), t: 0 };
        f.t = setInterval(() => {
          const u = clamp((performance.now() - t0) / ms, 0, 1), k = on ? 1 - ease.sine(u) : ease.sine(u);
          gl.style.opacity = String(k);
          if (u >= 1) { clearInterval(f.t); absent.fade = null; if (on) setAbsent(true); gl.style.opacity = ''; f.res(); }
        }, 16);
        absent.fade = f;
      });
    },
    get herHidden() { return absent.on; },
    // §6.3 #2 (PiP): while on, each drawn frame is rendered with her (emit 'frame': pip.js composes it), then again
    // without her for the page: the page's player shows the empty chair. off: she is back on this frame. Silent.
    splitHer(on = true) { split.on = !!on; if (split.on) splitRender(); else render(); return split.on; },
    get herSplit() { return split.on; },
    // photoEyes(on, {plate: 'plain'|'tear', both, blood, light, key}): the photo eyes over hers (see peSet)
    photoEyes(on = true, popt = {}) { peSet(popt.key || 'api', !!on, popt); return pe.req.size > 0; },
    get photoEyesOn() { return [...pe.req.keys()]; },
    // noPhotoEyes(ms = 15000): for ms, her stares (and default peeks) keep her own drawn eyes; the automatic photo eyes
    // stay off and any on now go. Explicit photoEyes()/scareFace('real')/glassStill calls still work. 0: back to normal
    // photoEyesAuto(on): the automatic rule (any stare / locked look at the lens held > 1.5 s) on or off for good.
    // Off: only explicit photoEyes(), scareFace('real'), peekAround, glassStill, the approach and the breakout draw them
    photoEyesAuto(on = true) { pe.auto = !!on; if (!on) peSet('stare', false); return pe.auto; },
    get photoEyesAutoOn() { return pe.auto !== false; },
    noPhotoEyes(ms = 15000) { pe.noAuto = ms > 0 ? performance.now() + ms : 0; if (ms > 0) { peSet('stare', false); peSet('peek', false); } return pe.noAuto; },
    // blankStare(on, {cam: true, lower: 0.2}): the snapshot stare's face, live (see blankStare above). cam false: the
    // face and light only, the caller aims her
    blankStare(on = true, bopt = {}) { return blankStare(on, bopt); },
    get blankStaring() { return bst.on; },
    // §6.3 #5: the pen stops on the page (her body holds; no ink), she raises her eyes to the lens (the head only a
    // little) and holds; off: the eyes go back down to the page (slowly) and she writes on
    penRest(on = true, ropt = {}) {
      if (!on) { if (!penR.on) return false; penR.on = false; syncPaused(); if (penR.g && perf.gazeOv === penR.g) perf.gaze(null); penR.g = null; emit('pen_rest', { on: false }); return false; }
      if (penR.on) return true; penR.on = true; syncPaused();
      const look = ropt.look === undefined ? 'camera' : ropt.look;
      if (look) { api.gaze(look, { hold: -1, blink: true, follow: ropt.follow ?? 0.35, slow: ropt.slow ?? 0.3 }); penR.g = perf.gazeOv; }
      emit('pen_rest', { on: true }); return true;
    },
    get penResting() { return penR.on; },
    // §6.3 #8: the fake buffering. Resolves on the drawn frame where she is on the lens (snapped there, eyes open), the
    // picture frozen from that frame; handle.release({pose:'write'}): the very next frame has her head down writing
    bufferFreeze(fo = {}) {
      if (bfz.h) return Promise.resolve(bfz.h);
      const g0 = fo.gaze === undefined ? 'camera' : fo.gaze;
      if (g0) { api.gaze(g0, { hold: -1, blink: false, follow: 0.95, square: true }); if (perf.gazeOv) perf.gazeOv.snap = 8; }
      const g = perf.gazeOv; rig.blink.t = -1; rig.blink.wL = rig.blink.wR = 0;
      return new Promise((res) => {
        let fired = false;
        const done = () => {
          if (fired) return; fired = true; clearTimeout(bfz.t); bfz.pending = null; loop.freeze = true;
          const h = {
            release(ro = {}) {
              if (bfz.h !== h) return; bfz.h = null; clearTimeout(bfz.t);
              if (g && perf.gazeOv === g) perf.gaze(null); perf.settleUntil = 0;
              if ((ro.pose ?? 'write') === 'write') { rig.resetPhysics?.(); for (let i = 0; i < 40; i++) perf.update(1 / 60); }
              loop.freeze = false; loop.jumped = true; render(); emit('buffer_freeze', { on: false });
            },
          };
          bfz.h = h; bfz.t = setTimeout(() => h.release(), fo.maxMs ?? 20000); // never stuck
          emit('buffer_freeze', { on: true }); res(h);
        };
        bfz.pending = done;
        bfz.t = setTimeout(() => { if (fired) return; step(1 / 60); render(); done(); }, 400); // no frame coming (hidden, out of view): draw it now
      });
    },
    get buffering() { return !!bfz.h; },
    // §6.3 #3 / #4 switches (both on by default; the director's aware gate decides when they fire)
    scrollFollow(on = true) { sfl.enabled = !!on; if (!on && sfl.on) sflEnd(); return sfl.enabled; },
    eyeFollow(on = true) { ef.enabled = !!on; if (!on && ef.on) efOff(); return ef.enabled; },
    get _ef_why() { return ef.why; },
    get awareState() { return { scroll: { on: sfl.on, frac: sfl.frac, cut: sfl.cut }, eyes: { on: ef.on, t: +ef.t.toFixed(2) }, split: split.on, penRest: penR.on, buffering: !!bfz.h }; },
    // the body stops dead (no breath, no idle, head still) and the eyes keep following the cursor
    // If her face is down at the page her eyes can't be seen, so first she glances up (fopt.glance:false to skip)
    async freezeBody(ms = 3000, fopt = {}) {
      clearTimeout(api._fbT); clearTimeout(api._fbG);
      const head = rig.nb('head'), hq = head.getWorldQuaternion(new THREE.Quaternion());
      const fwd = new V3(0, 0, 1).applyQuaternion(hq), toCam = camera.position.clone().sub(head.getWorldPosition(new V3())).normalize();
      if (fopt.glance !== false && fwd.dot(toCam) < 0.82 && !perf.special) {
        perf.gaze(() => camera.position.clone(), { hold: 3000, blink: false, follow: 0.95, square: true });
        await new Promise((r) => { api._fbG = setTimeout(r, fopt.glanceMs ?? 650); });
      }
      perf.bodyFrozen = true; perf.gaze(fopt.target === 'camera' ? () => camera.position.clone() : pointerTarget, { hold: -1, blink: false, follow: 0, square: true });
      const g = perf.gazeOv; emit('freeze_body', { on: true });
      return new Promise((res) => {
        api._fbT = setTimeout(() => { perf.bodyFrozen = false; if (perf.gazeOv === g) perf.gaze(null); emit('freeze_body', { on: false }); res({ name: 'freeze_body', done: true }); }, Math.max(16, ms));
      });
    },
    unfreezeBody() { clearTimeout(api._fbT); perf.bodyFrozen = false; perf.gaze(null); },
    // head and eyes aim just past the lens, over the viewer's 'l' / 'r' shoulder, for ms, then back
    lookPast(side = 'r', ms = 4000, lopt = {}) {
      const tgt = () => pastTarget(side);
      perf.gaze(tgt, { hold: ms, blink: false, follow: lopt.follow ?? 0.8, slow: lopt.slow ?? 0.32 });
      return new Promise((res) => setTimeout(() => res({ name: 'look_past', side, done: true }), ms + 450));
    },
    // a slow head turn to 'monitor' | 'camera' | 'desk' (null: back to whatever she was doing); ms ~ turn time
    headTo(where = 'camera', hopt = {}) {
      if (!where) { perf.gaze(null); return Promise.resolve({ name: 'head_to', done: true }); }
      const ms = hopt.ms ?? 2200;
      const pt = where === 'monitor' ? () => points.monitor : where === 'desk' ? () => writerCenter() : where === 'camera' ? () => camera.position.clone() : null;
      if (!pt) return Promise.resolve({ name: 'head_to', done: false });
      perf.gaze(pt, { hold: hopt.hold ?? -1, blink: hopt.blink ?? false, follow: hopt.follow ?? 0.92, slow: Math.max(0.05, ms / 1000 / 3.2), cam: where === 'camera', square: hopt.square });
      if (perf.gazeOv) perf.gazeOv.cam = where === 'camera';
      if (!(ms > 0) || wantSnap(where === 'camera', hopt.snap)) { gazeSnap(); return Promise.resolve({ name: 'head_to', where, done: true, snapped: true }); }
      return new Promise((res) => setTimeout(() => res({ name: 'head_to', where, done: true }), ms));
    },
    // lean towards the camera (「看不清你了」); typing and gaze calls still work on top
    // leanIn(on, {amount}): amount 1 (default, as before) .. ~2.2, or 'close' (2: face ~1.4x nearer, eyes high in frame).
    // Called while she is hidden, the lean is already there when she reappears.
    // lookDoor(ms = 3000): her pen stops and she glances at her room door (off the frame, to one side, a little behind
    // her), then back to the page and writes on. No sound of its own. Resolves when she is back writing.
    lookDoor(ms = 3000) {
      if (perf.special || rig.frozen || perf.bodyFrozen || hang.on) return Promise.resolve({ name: 'look_door', done: false });
      try { perf.play('write_think', { now: true, ms: ms + 300 }); } catch (e) { /* the pen just stops with the look */ }
      perf.gaze(points.door.clone(), { hold: ms, follow: 0.85 });
      return new Promise((res) => setTimeout(() => { if (!perf.special) perf.gaze(null); res({ name: 'look_door', done: true }); }, ms));
    },
    // hangFace(on, {hold}): screenshot step 4, she hangs upside down at the lens (hard cut both ways, no sound of
    // its own). hold: ms before it lets go by itself (default 30000; 0: never). Resolves when it ends.
    hangFace(on = true, hopt = {}) { return hangFace(on, hopt); },
    get hangFaceOn() { return hang.on; }, get _hang() { return { ...hang.dbg, off: hang.off.toArray(), eye: eyesMid().toArray(), hip: rig.nb('hips').position.toArray(), cam: camera.position.toArray() }; }, // dev
    leanIn(on = true, lopt = {}) {
      perf.leanOv = perf.leanOv || { k: 0, on: 0 }; perf.leanOv.on = on ? 1 : 0;
      if (on) perf.leanOv.amt = lopt.amount === 'close' ? 2 : clamp(+lopt.amount || 1, 0, 2.2);
      const close = on && perf.leanOv.amt > 1;
      if (close) { // an idle hand-to-face clip would put a foreshortened arm in front of the lens
        const b = perf.layers.body, h = perf.layers.head;
        if (b && (b.fromIdle || b === amb.cur) && !perf.brain.isBase(b.name)) perf._stop('body', false);
        if (h && (h.fromIdle || h === amb.cur)) perf._stop('head', false);
      }
      // hidden: pose her now (hideHer(false) renders at once); hair reset once, then ~1 s for it to settle
      if (absent.on) { const n = close ? 60 : 3; Object.assign(perf.leanOv, { snap: n + 3, hairReset: true }); for (let i = 0; i < n; i++) perf.update(1 / 60); }
      return Promise.resolve({ name: 'lean_in', on: !!on });
    },
    // a small flinch; the phone on the desk flares (the sound comes from the lead)
    startle(sopt = {}) {
      fxState.phone = 1; emit('phone', {}); emit('startle', {});
      if (perf.special || rig.frozen || perf.bodyFrozen) return Promise.resolve({ name: 'startle', done: false });
      const p = perf.play('jolt', { now: true, prio: 9, small: sopt.small });
      setTimeout(() => { if (!perf.gazeOv) perf.gaze(perf.ph ? () => rig.phoneScreenWorld(new V3()) : points.phone, { hold: 900 }); }, 260);
      return p;
    },
    setRealEyeTexture(url) { o.realEyeUrl = url; realTex = null; return getRealTex(); },
    pause(b) { paused = !!b; syncPaused(); },
    setLighting(name) { setLighting(name); return loadBackground(name); },
    setSpeed(k) { loop.speed = Math.max(0.05, +k || 1); },
    setFpsCap(n) { loop.cap = Math.max(5, +n || 60); },
    setMini(on) { loop.cap = on ? 30 : (o.fps || (o.mode === 'vod' ? 24 : 60)); },
    setVisible(b) { loop.visible = !!b; rig.vrm.scene.visible = !!b && !absent.on; rig.pen.visible = !!b; },
    setRain(k) { rain.setLevel(k); },
    weather() {
      const elapsed = lastThunder ? performance.now() - lastThunder.at : Infinity;
      return {
        rain: rain.level,
        thunder: elapsed <= 120000 ? {
          id: lastThunder.id, secondsAgo: Math.floor(elapsed / 1000),
          reaction: lastThunder.reaction, audible: lastThunder.audible,
        } : null,
      };
    },
    monitorFlash() { fxState.mon = 1; },
    phoneLight() { fxState.phone = 1; emit('phone', {}); },
    // her phone (the drawn one at the bottom right). Left hand only; the right keeps the pen on the page.
    //   pickUp({ms 1600..2200})  reach, take it, lift to her chest, screen to her face (wakes, lights her face).
    //                            Resolves when it is in her hand.
    //   scroll({ms, flicks, auto=true}) -> Promise + .stop(): reads it; auto: a thumb flick every 1.2-2.4 s.
    //                            Each flick emits 'phoneFlick' {i}. Ends at ms / after `flicks` flicks / stop().
    //   flick()                  one flick now (~350 ms), emits 'phoneFlick' {i}
    //   watch({ms=6000})         no flicks, holds still and watches (expression() on top is fine)
    //   drop({land:{x,z,yaw}})   a jerk, it falls and lands face down on the desk; 'phoneRelease' as it leaves
    //                            her hand, 'phoneDrop' {phase:'land'} when it hits the desk (~0.25 s later),
    //                            'phoneSettle' when it lies still. Resolves ~1.2 s later, hand back down.
    //   putDown({ms 1200..2400}) calm: back on its spot, face up; 'phoneDown' at the end
    //   holding                  true from the moment she takes it until she lets go
    //   reset()                  the drawn phone back, face up, instantly (after a drop)
    // Events go to stage.on(name) and to WW.bus as 'stage:' + name. gaze()/headTo()/lookPast() override
    // where she looks without taking the phone out of her hand; startle() makes the held phone flinch.
    // glassLook(target, {ms = 7000, lean = true}): she looks at a spot on your screen (target: CSS selector, element,
    // or {x, y} in #player-normalized 0..1), eyes locked, no blink for the first 2 s; with lean her upper body leans
    // towards that side and the lens, face up close to the glass. Holds ms, then back to what she was doing.
    // Resolves {done:true} at the end (done:false if replaced). glassLook.stop() ends it early (she still eases back).
    glassLook(target, gopt = {}) {
      const g = glassPoint(target); if (!g) return Promise.resolve({ name: 'glass_look', done: false, error: 'target' });
      return perf.glassLook(g.point, { side: g.side, ms: gopt.ms ?? 7000, lean: gopt.lean !== false });
    },
    phone: {
      pickUp: (po = {}) => perf.phonePick(po),
      scroll(po = {}) { const h = perf.phoneScroll(po); const p = h.promise; p.stop = h.stop; return p; },
      flick: () => perf.phoneFlick(),
      watch: (po = {}) => perf.phoneWatch(po),
      drop: (po = {}) => perf.phoneDrop({ land: po.land || cfg.phone.land, still: !!po.still }), // still: the hand drops it, the face doesn't flinch (lore §6.4)
      putDown: (po = {}) => perf.phonePut(po),
      stop() { const h = perf.ph; if (h && h.read !== 'still') { perf._phoneEnd('readRes', { name: 'phone_' + h.read, done: true, flicks: h.nFlicks }); h.read = 'still'; } },
      reset() { if (perf.ph) { perf.ph = null; perf.P.phoneHeld = 0; perf.P.phoneMix = 0; } rig.resetPhone(); },
      get holding() { return perf.phoneHolding; },
      get state() { return perf.ph ? perf.ph.mode + (perf.ph.mode === 'hold' ? ':' + perf.ph.read : '') : rig.phoneState; },
    },
    lightning(lopt = {}) {
      rain.flash(); fxState.flashLight = 1; emit('lightning', { empty: !!lopt.empty }); figs.flashAt = performance.now();
      // a figure stands in this flash: its sound is on this frame (a caller's hard silence is its own cue, keep it)
      if (figs.armed && figs.list.length && lopt.crack == null) {
        let cut = null; try { cut = window.WW?.audio?.state?.()?.cut; } catch (e) { /* ignore */ }
        if (lopt.figOwn || cut !== 'silence') { figSound(); lopt = { ...lopt, crack: false }; if (!lopt.empty) return; }
      }
      if (lopt.empty && !absent.on) {
        setAbsent(true); render();
        setTimeout(() => { if (absent.on && !absent.fade) { setAbsent(false); render(); } }, lopt.emptyMs ?? 300);
        lopt = { ...lopt, jolt: false };
      }
      const delay = lopt.delay ?? (2000 + rng() * 4000);
      if (lopt.crack) { emit('thunder', { delay: 0, crack: true }); return; } // a strike right outside: the crack on the flash frame itself
      if (lopt.crack === false) return;                                         // (figSound already played it)
      setTimeout(() => {
        // Empty-chair and figure lightning have their own story context. Replay stages never update live weather.
        const natural = o.mode === 'live' && !lopt.empty && !lopt.figOwn;
        const strike = natural ? { id: ++thunderId, at: performance.now(), reaction: 'none', audible: false } : null;
        if (strike) lastThunder = strike;
        emit('thunder', { delay, ...(strike ? { onAudible: () => { strike.audible = true; } } : {}) });
        // A requested jolt is credited after the corresponding body clip reaches a drawn frame.
        if ((lopt.jolt ?? (rng() < 0.4)) && perf.idleOn && !perf.special && !perf.bodyFrozen && !rig.frozen && (!perf.layers.body || perf.layers.body.fromIdle) && delay < 4500) {
          perf.play('jolt', { now: true, weatherThunder: strike?.id });
        }
      }, delay);
    },
    hiccup(ms = 120) { loop.frozenUntil = performance.now() + ms; },
    eyeScreenPos: eyeClient,
    snapshot(sopt = {}) {
      step(0);
      if (sopt.near && !sopt.crop && !(pka.on || bo.on || apr.on || absent.on || perf.special)) { // (only while she sits in her chair: a peek has moved her face) // closer to the lens: a crop round her face, rendered at the size that leaves
        const e = eyesMid().project(camera), ex = (e.x + 1) / 2, ey = (1 - e.y) / 2, ow = sopt.width || 320, oh = sopt.height || 200;
        const ch = clamp(sopt.near === true ? 0.56 : +sopt.near, 0.2, 1), cw = Math.min(1, ch * (ow / oh) * (frame.hh / frame.hw));
        const cx = clamp(ex - cw / 2, 0, 1 - cw), cy = clamp(ey - ch * 0.42, 0, 1 - ch);
        sopt = { ...sopt, crop: [cx, cy, cw, ch], cropW: ow, cropH: oh, width: Math.round(ow / cw), height: Math.round(oh / ch) };
      }
      const W0 = sopt.width || Math.round(frame.hw * frame.dpr), H0 = sopt.height || Math.round(frame.hh * frame.dpr);
      const unStare = sopt.pose === 'stare' && rig.vrm.scene.visible ? poseStare(sopt, W0, H0) : null;
      const keep = { vis: rig.vrm.scene.visible, pen: rig.pen.position.clone(), penQ: rig.pen.quaternion.clone(), mug: rig.mug.visible, mugP: rig.mug.position.clone(), mugQ: rig.mug.quaternion.clone(), patch: patch.style.opacity };
      if (sopt.hideHer) { rig.vrm.scene.visible = false; rig.pen.position.copy(rig.penRest.pos); rig.pen.quaternion.copy(rig.penRest.q); rig.mug.position.copy(rig.mugRest.pos); rig.mug.quaternion.copy(rig.mugRest.q); }
      if (sopt.cup === false) { rig.mug.visible = false; if (bgInfo?.plate) patch.style.opacity = '1'; }
      render();
      const restore = () => { if (unStare) { unStare(); if (!sopt.hideHer && sopt.cup !== false) { render(); return; } } if (!sopt.hideHer && sopt.cup !== false) return; rig.vrm.scene.visible = keep.vis; rig.pen.position.copy(keep.pen); rig.pen.quaternion.copy(keep.penQ); rig.mug.visible = keep.mug; rig.mug.position.copy(keep.mugP); rig.mug.quaternion.copy(keep.mugQ); patch.style.opacity = keep.patch; render(); };
      const W = sopt.width || Math.round(frame.hw * frame.dpr), Hh = sopt.height || Math.round(frame.hh * frame.dpr);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh; const c = cv.getContext('2d');
      composeInto(c, W, Hh, sopt); unStare?.paint?.(c); restore();
      const type = sopt.type || 'image/png', q = sopt.quality ?? 0.9;
      if (sopt.crop) {
        const [x, y, w, h] = sopt.crop; const out = document.createElement('canvas'); out.width = sopt.cropW || Math.round(w * W); out.height = sopt.cropH || Math.round(h * Hh);
        out.getContext('2d').drawImage(cv, x * W, y * Hh, w * W, h * Hh, 0, 0, out.width, out.height); return out.toDataURL(type, q);
      }
      return cv.toDataURL(type, q);
    },
    // head bounding box in host-normalized coords, for avatar/emote crops
    headBox(pad = 0.5) {
      const h = rig.nb('head').getWorldPosition(new V3()).add(new V3(0, 0.07, 0.02));
      const p = h.clone().project(camera), top = h.clone().add(new V3(0, 0.13, 0)).project(camera);
      const cx = (p.x + 1) / 2, cy = (1 - p.y) / 2, rh = Math.abs(((1 - top.y) / 2) - cy) * (1 + pad);
      const rw = rh * (frame.hh / frame.hw);
      return [cx - rw, cy - rh, rw * 2, rh * 2];
    },
    // dev: run a clip to time t (seconds) without rendering, deterministic for a given seed
    poseAt(name, t, popt = {}) {
      return perf.poseAt(ALIASES[name] || name, t, { ...popt, before: () => {
        if (popt.expr) perf.expression(popt.expr, popt.w ?? 0.3, 1);
        if (popt.gaze) api.gaze(popt.gaze, { hold: -1, blink: popt.blink });
      } });
    },
    step: (dt) => { step(dt); render(); },
    // dev: advance sim time without drawing every frame (contact sheets over minutes)
    _advance(sec, dt = 1 / 30) { for (let i = 0, n = Math.round(sec / dt); i < n; i++) step(dt); render(); },
    frameInfo: () => ({ ...frame, shot: camState.shot, panX: camState.panX }),
    debugOccluder(on) { occ.material.colorWrite = !!on; occ.material.color.set(0xff0040); occ.material.transparent = !!on; occ.material.opacity = 0.35; occ.material.needsUpdate = true; },
    destroy() {
      boStop(); if (bo.r2) { bo.r2.dispose(); bo.cv.remove(); } bo.flatEl?.remove();
      cancelAnimationFrame(loop.raf); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', onFocus); window.removeEventListener('pointermove', onPtr); clearInterval(pip.timer); io?.disconnect(); ro?.disconnect(); offBus?.(); offVis?.(); clearTimeout(sfl.wait); clearTimeout(sfl.reT); clearTimeout(bfz.t);
      deskCenter.dispose(); deskCenterOccluder.material.dispose();
      mugOccluder.geometry.dispose(); mugOccluder.material.dispose();
      const cupMaterials = new Set();
      penCup.traverse((node) => {
        node.geometry?.dispose();
        if (node.material) cupMaterials.add(node.material);
      });
      for (const material of cupMaterials) material.dispose();
      offOcc?.(); brc.stopAll(); renderer.dispose(); root.remove();
    },
  };
  api.glassLook.stop = () => perf.glassStop();

  setLighting(lighting);
  layout();
  await loadBackground(lighting);
  perf.idle(o.idle !== false);
  if (o.mode === 'vod') { /* vod instances render cheaper */ }
  loop.last = performance.now();
  if (o.autoStart !== false) loop.raf = requestAnimationFrame(frameTick);
  if (o.mode !== 'vod' && o.warm !== false) {
    const go = () => { if (!warmSt.done) warmFx(); };
    setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 4000 }) : go()), o.warmDelay ?? 3000);
  }
  // S.idle.on() / S.idle.off(): the ambient idle layer (keeps running in calm stretches; pauses itself for anything directed)
  api.idle.on = () => { amb.on = true; amb.next = Math.min(amb.next, 4 + rng() * 6); };
  api.idle.off = () => { amb.on = false; };
  Object.defineProperty(api.idle, 'state', { get: () => ({ on: amb.on, next: +amb.next.toFixed(1), waitingFor: amb.why || null, quietFor: +Math.max(0, amb.quiet - perf.time).toFixed(1), last: amb.recent[amb.recent.length - 1] || null }) });
  // 玩一会手机: the live stream's own phone break (phonebreak.js; never in a replay)
  if (o.mode !== 'vod' && o.phoneBreak !== false) { try { api.phoneBreak = startPhoneBreak(api); } catch (e) { console.warn('phonebreak', e); } }
  return api;
}

if (typeof window !== 'undefined') { const WW = (window.WW = window.WW || {}); WW.createStage = createStage; }
