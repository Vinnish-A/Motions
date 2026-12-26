// Independent Glory locations. No gameplay state, timers, global DOM or action dispatch.
import * as T from 'three';
import { surfaces, kit, batch, release } from './glory/build.js';
import { entry, envelope } from './glory/flat.js';
import { furnish, homes, historicFrames } from './glory/homes.js';
import { unwrap, shadeFlat } from './glory/occlusion.js';

export const GLORY_ROOMS = Object.freeze(['cheese', 'xiaoman', '27', 'night', 'newcomer']);

export async function createGloryRoom(
  id,
  { pbrBase = '/img/games/pbr/', aspect = 16 / 9, resident = false } = {},
) {
  if (!GLORY_ROOMS.includes(id)) throw new RangeError('Unknown resident ' + id);
  const cfg = homes[id];
  const [assets, ao, stills] = await Promise.all([
    surfaces(
      pbrBase,
      cfg.exteriorOnly ? ['plaster', 'tile', 'textile', 'metal', 'hallway', 'dado', 'door'] : undefined,
    ),
    cfg.exteriorOnly
      ? null
      : new T.TextureLoader().loadAsync(new URL('../models/glory/ao/' + id + '.png', import.meta.url).href),
    historicFrames(cfg.style),
  ]);
  const scene = new T.Scene();
  scene.name = 'glory-home-' + id;
  scene.background = new T.Color(0x080c13);
  scene.fog = new T.FogExp2(0x0d1324, 0.055);
  scene.add(new T.HemisphereLight(0xe6edff, 0xb5a69e, 0.46));
  const camera = new T.PerspectiveCamera(55, aspect, 0.027, 22);
  const decor = kit(scene, assets).child(0, 0, 0);
  decor.parent.name = 'apartment';
  envelope(decor, cfg);
  const { screen, seat, deskView } = cfg.exteriorOnly ? {} : furnish(decor, cfg, stills);
  if (!cfg.exteriorOnly) decor.key([-0.434, 2.541, -1.424], [0.01, 0.44, -3.19], cfg.key, 8.42, 1.21, 5.44);
  if (!cfg.exteriorOnly) decor.point(1.19, 1.173, -2.38, cfg.fill, 0.968, 3.396);
  if (ao) unwrap(decor.parent);
  batch(decor.parent);
  if (ao) shadeFlat(decor.parent, ao);
  const setDoor = entry(kit(scene, assets), cfg);
  const vec = (...a) => new T.Vector3(...a);
  const views = {
    hall: { eye: vec(0.113, 1.596, 1.984), target: vec(0, 1.196, 0), fov: 60 },
    threshold: { eye: vec(0.086, 1.531, 0.778), target: vec(0.089, 1.145, -1.689), fov: 68 },
    room: { eye: vec(0.211, 1.546, -0.289), target: vec(0, 1.13, -3.116), fov: 65 },
    desk: deskView,
  };
  if (cfg.hasChain) views.chain = { eye: vec(0.102, 1.481, 0.244), target: vec(0.463, 1.386, -0.193), fov: 45 };
  if (cfg.exteriorOnly) {
    delete views.room;
    delete views.desk;
    delete views.threshold;
  }
  let activeView;
  function setView(name) {
    const view = views[name];
    if (!view) throw new RangeError('Unknown view ' + name);
    activeView = name;
    const narrow = 1 - T.MathUtils.smoothstep(camera.aspect, 0.55, 1.36);
    const target = view.target.clone();
    camera.position.copy(view.eye);
    camera.fov = view.fov;
    if (name === 'room') {
      // Night's desk is on the side wall. A centre crop on a phone misses him entirely.
      target.lerp(seat, narrow);
      target.y = 1.13 - 0.12 * narrow;
    } else if (name === 'desk') {
      const offset = view.eye.clone().sub(view.target);
      camera.position.addScaledVector(offset, 0.32 * narrow);
      camera.fov += 17 * narrow;
      target.lerp(seat, 0.29 * narrow);
      target.y = view.target.y;
    } else if (name === 'hall') {
      camera.fov += 6 * narrow;
    }
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  function resize(nextAspect) {
    camera.aspect = nextAspect;
    setView(activeView);
  }
  setView('hall');
  setDoor();
  const anchors = {
    resident: vec(0.061, 0, -1.29),
    seat,
    knock: vec(0.181, 1.422, 0.069),
    lock: vec(0.381, 1.094, 0.128),
    chain: cfg.hasChain ? vec(0.42, 1.46, -0.153) : null,
  };
  const actor =
    resident && !cfg.exteriorOnly ? await (await import('./glory-resident.js')).createGloryResident(id) : null;
  const contact = actor ? kit(scene, assets).shade(0, 0, 0, 0.952, 0.567, 0.92) : null;
  function setResident(pose) {
    if (!actor) throw new Error('Load this location with {resident:true} first');
    const seated = pose === 'seat' || pose === 'bound';
    const { root } = actor;
    root.visible = contact.visible = pose !== 'away';
    if (!root.visible) return;
    root.position.copy(seated ? anchors.seat : anchors.resident).setY(0);
    root.rotation.y = seated ? Math.PI + (cfg.desk[3] ?? 0) + cfg.chairYaw : 0;
    contact.position.set(root.position.x, 0.003, root.position.z + 0.038);
    actor.setPose(pose === 'bound' ? 'boundSeat' : pose);
  }
  if (actor) {
    scene.add(actor.root);
    setResident('door');
  }
  const hit = (onEvent) => actor.play('slap', onEvent);
  const bind = (onEvent) => actor.play('bind', onEvent);
  const off = screen?.material.map;
  let feed;
  // The supplied canvas or decoded image stays with Momo. Only the texture is owned here.
  function showFeed(source) {
    if (!screen) throw new Error('The newcomer only has an exterior');
    if (!feed) {
      feed = new T.CanvasTexture(source);
      feed.colorSpace = T.SRGBColorSpace;
      feed.anisotropy = 4;
    }
    feed.image = source;
    const ratio = (source.naturalWidth || source.width) / (source.naturalHeight || source.height) / (16 / 9);
    feed.repeat.set(Math.min(1, 1 / ratio), Math.min(1, ratio));
    feed.offset.set((1 - feed.repeat.x) / 2, (1 - feed.repeat.y) / 2);
    feed.needsUpdate = true;
    setScreen(feed);
  }
  // The caller retains ownership of a supplied live texture.
  function setScreen(texture = null) {
    screen.material.map = texture ?? off;
  }
  function dispose() {
    actor?.dispose();
    if (screen) setScreen();
    feed?.dispose();
    release(scene, assets);
  }
  return {
    scene,
    camera,
    views,
    anchors,
    screen,
    actor,
    hit,
    bind,
    setResident,
    setScreen,
    showFeed,
    setView,
    resize,
    setDoor,
    dispose,
  };
}
