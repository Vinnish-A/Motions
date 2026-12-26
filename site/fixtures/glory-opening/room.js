// Only the reverse shot needs a fourth wall and the main display. The live set,
// writing surface, chair, lamp and side monitor come directly from the stream.
import { details, bedding, ceiling } from './details.js';
import { shadeFlat, unwrap } from '../glory/occlusion.js';
import * as T from 'three';
import { buildRoom } from '../../room.js';
import { addDesk } from '../../scene.js';
import { kit, batch, painted } from '../glory/build.js';
import { bed } from '../glory/furniture.js';

function workstation(base) {
  const group = base.child(-0.18, 1.319, 0.638, Math.PI);
  const body = group.child(0, 0, 0);
  const frame = 0x21242c;
  body.padded(0, -0.004, -0.0095, 0.594, 0.349, 0.018, 0.004, frame);
  body.padded(0, 0, -0.022, 0.407, 0.251, 0.02, 0.008, 0x33353c);
  body.padded(0, -0.174, -0.001, 0.592, 0.011, 0.008, 0.002, 0x34363c);
  body.box(0.26, -0.174, 0.003, 0.005, 0.0018, 0.001, body.lit(0x96e7d2));
  body.box(0, -0.18, -0.047, 0.037, 0.266, 0.028, frame);
  body.padded(0, -0.314, -0.042, 0.241, 0.01, 0.108, 0.004, frame);
  body.padded(-0.18, 0.179, -0.008, 0.076, 0.034, 0.025, 0.006, frame);
  body.rod([-0.18, 0.179, 0.003], [-0.18, 0.179, 0.013], 0.013, 0x131519, 24);
  body.rod([-0.18, 0.179, 0.013], [-0.18, 0.179, 0.014], 0.008, body.polish(0x424b62), 24);
  body.oval(-0.154, 0.181, 0.005, 0.004, 0.004, 0.003, body.lit(0xff3431));
  body.cable(
    [
      [0.081, -0.078, -0.032],
      [0.086, -0.229, -0.067],
      [0.154, -0.31, -0.071],
      [0.285, -0.314, -0.09],
      [0.339, -0.318, -0.125],
      [0.342, -0.501, -0.135],
      [0.39, -1.031, -0.032],
      [0.58, -1.121, -0.035],
    ],
    0.004,
    frame,
  );
  batch(body.parent);
  const screen = group.put(
    new T.PlaneGeometry(0.576, 0.324),
    new T.MeshBasicMaterial({ color: 0x090f17, toneMapped: false }),
    0,
    0,
    0,
  );
  screen.name = 'opening-live-feed';
  return { screen, monitor: group.parent };
}

function reverse(b, wall) {
  b.box(0, 1.375, 2.13, 3.76, 2.75, 0.06, wall);
  b.box(0, 2.78, 0.34, 3.8, 0.06, 3.6, 0xc6bfae);
  b.box(0, 0.045, 2.09, 3.7, 0.09, 0.018, 0x5b4637);
  b.box(0, 1.055, 2.092, 3.7, 0.024, 0.014, 0xe1dacc);
  const couch = b.child(0.724, 0, 1.467, -Math.PI / 2);
  bed(couch, 0x657987, 0x56443c);
  bedding(couch);
  ceiling(b);
  const wood = 0x785642;
  const rack = b.child(-1.057, 0, 1.909, Math.PI);
  for (const x of [-0.569, 0.569]) rack.box(x, 1.033, 0, 0.04, 2.066, 0.341, wood);
  for (let i = 0; i <= 5; i++) rack.box(0, 0.08 + i * 0.393, 0, 1.128, 0.029, 0.333, wood);
  const colors = [0x837878, 0x8a4844, 0x526576, 0xd7bb8e, 0xb8c3a9];
  for (let i = 0; i < 5; i++) {
    const y = 0.095 + i * 0.393;
    for (let j = 0; j < 9; j++) {
      const x = (i % 2 ? -0.51 : 0.12) + j * 0.048;
      const h = 0.219 + 0.037 * ((i + 3 * j) % 4);
      if (j < 3 && i === 2) continue;
      rack.box(x, y + h * 0.5, 0.061, 0.045, h, 0.204, colors[(j + i) % 5]);
      rack.box(x, y + h * 0.76, 0.164, 0.043, 0.017, 0.002, 0xdac9b1);
    }
    const x = i % 2 ? 0.193 : -0.22;
    rack.padded(x, y + 0.096, 0, 0.448, 0.192, 0.314, 0.011, i % 2 ? 0x847969 : 0x705743);
    rack.box(x, y + 0.192, 0, 0.465, 0.03, 0.326, 0x9f8c70);
    rack.box(x, y + 0.122, 0.158, 0.107, 0.041, 0.005, 0xe0d2b4);
  }
  b.shade(-1.07, 0, 1.74, 1.86, 0.86);
  const pc = b.child(-0.844, 0, 0.426, -0.11);
  pc.padded(0, 0.256, 0, 0.233, 0.479, 0.476, 0.016, 0x282b33);
  pc.box(0, 0.04, 0, 0.201, 0.08, 0.405, 0x1b1d21);
  for (const y of [0.158, 0.326]) {
    pc.ring(0, y, -0.242, 0.074, 0.006, 0x535966);
    pc.rod([0, y, -0.238], [0, y, -0.244], 0.027, 0x141a22);
    for (let j = 0; j < 7; j++) {
      const a = (j * 2 * Math.PI) / 7;
      pc.oval(0.049 * Math.sin(a), y + 0.049 * Math.cos(a), -0.241, 0.021, 0.044, 0.006, 0x3e444a).rotation.z =
        0.48 - a;
    }
  }
  pc.box(0.038, 0.458, -0.24, 0.015, 0.004, 0.005, pc.lit(0x70d6cd));
  pc.shade(0, 0, 0, 0.61, 0.96);
  b.shade(0, 0, -0.099, 1.29, 1.08);
  for (const s of [-1, 1]) for (const z of [0.1, 0.66]) b.shade(s * 1.11, 0, z, 0.33, 0.31);
  for (const [x, z, w, d] of [
    [-0.55, 0.13, 0.53, 0.38],
    [-0.562, 0.46, 0.34, 0.19],
    [-0.18, 0.675, 0.38, 0.16],
    [-0.36, 0.36, 0.15, 0.15],
    [-0.82, 0.14, 0.23, 0.21],
  ])
    b.shade(x, 1, z, w, d, 0.58);
}

function lighting(root) {
  root.parent.add(new T.HemisphereLight(0xbad1fb, 0xa79286, 0.391));
  const moon = new T.DirectionalLight(0x759dfe, 0.49);
  moon.position.set(-1.2, 1.654, -1.4);
  moon.target.position.set(0.45, 0.609, 0.34);
  root.parent.add(moon, moon.target);
  const key = new T.DirectionalLight(0xffe7cf, 0.934);
  key.position.set(0.69, 1.9, 1.4);
  root.parent.add(key);
  const lamp = root.key([-0.571, 1.362, 0.502], [-0.04, 1, 0.422], 0xffc58c, 0.486, 0.976, 1.56);
  lamp.shadow.normalBias = 0.0015;
  root.point(-0.582, 1.344, 0.464, 0xffa75d, 0.049, 1.264);
  root.point(0.53, 0.497, -0.641, 0x8db6ec, 0.338, 1.773);
  root.point(-0.127, 1.309, 0.572, 0xb4dbff, 0.047, 1.051);
  const pane = painted(256, 256, (c) => {
    c.fillStyle = '#ecefff';
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#20222d';
    c.fillRect(119, 0, 15, 256);
    c.fillRect(0, 86, 256, 11);
  });
  const beam = root.key([-0.96, 1.52, -1.241], [0.853, 1.53, 2.107], 0x708fea, 12.8, 0.367, 5.4);
  beam.penumbra = 0.42;
  beam.map = pane;
  beam.shadow.normalBias = 0.008;
  return pane;
}

export function openingSet(stage) {
  const room = buildRoom(stage.cfg.desk);
  const root = new T.Group();

  root.add(room);
  const paper = addDesk(root);
  const fade = painted(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.49, '#ffffff94');
    g.addColorStop(1, '#ffffff00');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const b = kit(root, { fade });
  const { screen, monitor } = workstation(b);
  const dressing = b.child(0, 0, 0);
  const wall = room.children.find((o) => o.geometry?.parameters?.width === 3.8 && o.position.z < 0);
  reverse(dressing, wall.material.clone());
  details(room, dressing);
  const atlas = unwrap(root);
  return { root, room, b, paper, screen, monitor, atlas, dressing };
}

export function createOpeningRoom({ scene, renderer, stage }) {
  const { root, room, b, paper, screen, monitor, dressing } = openingSet(stage);
  scene.add(root);
  batch(dressing.parent);
  let contact;
  const ready = new T.TextureLoader()
    .loadAsync(new URL('../../models/glory/ao/opening.png', import.meta.url).href)
    .then((texture) => {
      contact = texture;
      shadeFlat(root, texture);
    });
  paper.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true;
  });
  const pane = lighting(b);
  room.traverse((o) => {
    if (o.isMesh && !o.material.isMeshBasicMaterial && !o.material.transparent) {
      o.receiveShadow = true;
      o.castShadow = true;
    }
  });
  const oldShadows = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = true;
  const cam = new T.PerspectiveCamera(30, 664 / 374, 0.02, 12);
  cam.position.set(...stage.cfg.camera.pos);
  cam.lookAt(...stage.cfg.camera.look);
  const viewport = new T.Vector4();
  function paintFeed(ctx) {
    const canvas = renderer.domElement;
    const ratio = renderer.getPixelRatio();
    const scale = Math.min(1, canvas.width / 664, canvas.height / 374);
    const w = Math.floor(664 * scale),
      h = Math.floor(374 * scale);
    renderer.getViewport(viewport);
    const shown = monitor.visible;
    const ghost = scene.getObjectByName('opening-ghost');
    const ghostVisible = ghost?.visible;
    if (ghost) ghost.visible = false;
    monitor.visible = false;
    try {
      renderer.setViewport(0, 0, w / ratio, h / ratio);
      renderer.render(scene, cam);
      ctx.drawImage(canvas, 0, canvas.height - h, w, h, 16, 66, 664, 374);
    } finally {
      renderer.setViewport(viewport);
      monitor.visible = shown;
      if (ghost) ghost.visible = ghostVisible;
    }
  }
  function setScreen(texture) {
    screen.material.map = texture;
    screen.material.color.setHex(texture ? 0xffffff : 0x090f17);
    screen.material.needsUpdate = true;
  }
  function dispose() {
    screen.material.map = null;
    root.removeFromParent();
    const owned = new Set([pane, contact]);
    root.traverse((o) => {
      if (o.shadow) owned.add(o.shadow);
      if (o.geometry) owned.add(o.geometry);
      for (const m of [].concat(o.material || [])) {
        owned.add(m);
        for (const t of [m.map, m.emissiveMap]) if (t) owned.add(t);
      }
    });
    for (const resource of owned) resource.dispose();
    renderer.shadowMap.enabled = oldShadows;
  }
  return { room, paper, monitor, screen, cam, ready, setScreen, paintFeed, dispose };
}
