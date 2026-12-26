import * as T from 'three';
import { painted, random, batch } from './build.js';

const PI = Math.PI;
const black = 0x141619;
const trim = 0x423934;

// Dust and leaks stay close to the ceiling, hot pipe, outlet and skirting.
function wallWear(b, seed, width) {
  const face = painted(768, 512, (c, w, h) => {
    const rng = random(seed);
    const band = c.createLinearGradient(0, 0, 0, h);
    for (const [v, a] of [
      [0, 0.45],
      [0.068, 0.08],
      [0.278, 0.018],
      [0.781, 0.014],
      [0.906, 0.082],
      [1, 0.48],
    ])
      band.addColorStop(v, 'rgba(34,23,14,' + a + ')');
    c.fillStyle = band;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 124; i++) {
      const x = rng() * w,
        y = rng() < 0.61 ? h * 0.98 : rng() * h * 0.052;
      const r = 7 + rng() * 78;
      const glow = c.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, 'rgba(40,25,9,' + rng() * 0.22 + ')');
      glow.addColorStop(1, 'rgba(29,22,11,0)');
      c.fillStyle = glow;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 14; i++) {
      const x = rng() * w,
        y = rng() < 0.55 ? 0.037 * h : rng() * h;
      const n = 2 + 11 * rng();
      for (let j = 0; j < n; j++) {
        const len = Math.max(2, (y < h * 0.22 ? 94 : 19) * rng() ** 3);
        c.fillStyle = 'rgba(38,24,15,' + rng() * 0.115 + ')';
        c.fillRect(x + rng() * 16, y + rng() * 9, 0.67 + rng() * 2, len);
      }
    }
    for (let i = 0; i < 930; i++) {
      const x = rng() * w,
        y = rng() < 0.76 ? h * (1 - rng() * 0.19) : h * rng() * 0.251;
      c.fillStyle = 'rgba(31,24,19,' + rng() * 0.34 + ')';
      c.fillRect(x, y, rng() * 3, rng() * 2);
    }
  });
  const m = new T.MeshBasicMaterial({ map: face, transparent: true, depthWrite: false });
  b.put(new T.PlaneGeometry(width, 2.7), m, 0, 1.35, 0.004);
}

function interior(b, cfg) {
  const { box, tex } = b;
  const wall = tex('plaster', cfg.wall);
  wallWear(b.child(0, 0, -4.8), cfg.wall, 4.8);
  wallWear(b.child(-2.4, 0, -2.4, Math.PI / 2), cfg.wall + 1389, 4.8);
  wallWear(b.child(2.4, 0, -2.4, -Math.PI / 2), cfg.wall + 7461, 4.8);
  box(0, -0.07, -2.4, 4.8, 0.14, 4.8, tex(cfg.floor), 0.45);
  box(0, 2.78, -1, 4.9, 0.16, 8, tex('plaster'), 0.4);
  box(0, 1.35, -4.86, 4.96, 2.7, 0.12, wall, 0.48);
  box(0, 0.055, -4.784, 4.8, 0.11, 0.032, trim);
  box(0, 2.655, -4.764, 4.8, 0.09, 0.072, 0xbebbb0);
  for (const s of [-1, 1]) {
    box(2.46 * s, 1.35, -2.4, 0.12, 2.7, 4.8, wall, 0.48);
    box(2.384 * s, 0.055, -2.4, 0.032, 0.11, 4.8, trim);
    box(2.364 * s, 2.655, -2.4, 0.072, 0.09, 4.8, 0xbebbb0);
    box(1.47 * s, 1.35, -0.064, 1.86, 2.7, 0.048, wall, 0.6);
    box(1.47 * s, 0.06, -0.1, 1.86, 0.12, 0.024, trim);
  }
  box(0, 2.45, -0.06, 1.1, 0.5, 0.04, wall);
}

export function envelope(b, cfg) {
  if (!cfg.exteriorOnly) interior(b, cfg);
  const { box, rod, tex, point, key, glow, lit } = b;
  const wall = tex('plaster', cfg.wall);
  // The first-person view can back up into a full shared landing.
  box(0, -0.07, 1.54, 9, 0.14, 3.08, tex('tile'), 0.48);
  for (const s of [-1, 1]) {
    box(2.5 * s, 0.61, 0.025, 3.94, 1.22, 0.135, tex('dado'), 0.45);
    box(2.5 * s, 1.96, 0.023, 3.94, 1.48, 0.134, tex('hallway'), 0.48);
    box(2.5 * s, 1.22, 0.093, 3.94, 0.035, 0.015, 0x405751);
    box(2.5 * s, 0.04, 0.1, 3.94, 0.08, 0.019, 0x313433);
    box(4.45 * s, 1.35, 1.5, 0.12, 2.7, 3, tex('hallway'), 0.4);
    box(1.4 * s, 2.77, 1.5, 6.2, 0.14, 3, wall, 0.45);
  }
  box(0, 1.35, 3.06, 9, 2.7, 0.12, tex('hallway'), 0.48);
  box(0, 2.45, 0.023, 1.1, 0.5, 0.13, tex('hallway'), 0.48);
  const pipe = tex('metal', 0x968c7e);
  for (const x of [-1.34, -1.16]) {
    rod([x, 0, 0.19], [x, 2.7, 0.19], x < -1.2 ? 0.062 : 0.033, pipe, 24);
    for (const y of [0.26, 1.94, 2.45]) {
      rod([x, y - 0.028, 0.19], [x, y + 0.028, 0.19], x < -1.2 ? 0.068 : 0.041, 0x454944);
      box(x, y, 0.128, 0.22, 0.04, 0.067, pipe);
    }
  }
  for (const y of [2.46, 2.52]) rod([-4.4, y, 0.123], [4.4, y, 0.123], 0.018, pipe);
  box(0, 0.009, 0.49, 1.01, 0.018, 0.61, tex('textile', cfg.rug), 1.3);
  for (const dx of [-0.47, 0.47]) box(dx, 0.019, 0.49, 0.011, 0.002, 0.6, trim);
  for (const dz of [0.222, 0.762]) box(0, 0.019, dz, 0.95, 0.002, 0.011, trim);
  // Timer switch, doorbell, wiring and meter, no player-facing labels.
  box(0.74, 1.38, 0.12, 0.09, 0.14, 0.038, 0xb9b49f);
  box(0.74, 1.38, 0.147, 0.047, 0.086, 0.019, 0xdcd4c1);
  box(0.74, 1.38, 0.158, 0.018, 0.004, 0.002, lit(0xcea655));
  box(1.33, 1.78, 0.159, 0.56, 0.73, 0.139, pipe);
  box(1.33, 1.78, 0.236, 0.51, 0.67, 0.025, 0x454d47);
  box(1.33, 1.78, 0.252, 0.5, 0.655, 0.012, tex('metal', 0xbbc2af));
  for (const x of [1.212, 1.445]) {
    rod([x, 2.12, 0.16], [x, 2.45, 0.16], 0.021, pipe);
    box(x, 1.89, 0.261, 0.18, 0.21, 0.014, black);
    box(x, 1.9, 0.27, 0.141, 0.074, 0.01, 0xaba599);
    box(x, 1.916, 0.276, 0.105, 0.017, 0.01, 0x232725);
    for (let j = 0; j < 7; j++) box(x, 1.56 + 0.019 * j, 0.268, 0.14, 0.009, 0.017, 0x343936);
  }
  box(-0.08, 2.44, 0.21, 0.63, 0.1, 0.165, 0x33312d);
  rod([-0.352, 2.436, 0.283], [0.195, 2.436, 0.283], 0.026, lit(cfg.hallGlow));
  glow(-0.08, 2.425, 0.32, 0.94, 0.43, cfg.hallGlow, 0.3);
  key([-0.33, 2.3, 0.88], [0.2, 1.16, 0], cfg.hallGlow, 7.3, 1.16, 3.3);
  point(1.9, 2.04, 1.67, 0x84bcca, 1.6, 3);
  point(-2.25, 1.75, 1.3, 0xf7a766, 0.9, 2.9);
}

function entryPanels(b, cfg) {
  const { box, tex, polish, pole, ring, rod } = b;
  const panel = tex(cfg.door, cfg.doorColor);
  const metallic = polish(cfg.hardware);
  const edge = tex('metal', cfg.trim);
  box(0.5, 1.088, 0, 0.994, 2.132, 0.062, panel);
  for (const x of [0.046, 0.954]) box(x, 1.088, 0.033, 0.052, 2.08, 0.012, edge, 0.65);
  for (const y of [0.07, 2.11]) box(0.5, y, 0.033, 0.896, 0.052, 0.012, edge, 0.65);
  const widths = cfg.split ? [0.299, 0.694] : [0.5];
  const width = cfg.split ? 0.345 : 0.765;
  for (const x of widths) {
    for (const [y, h] of [
      [0.485, 0.64],
      [1.52, 0.99],
    ]) {
      box(x, y, 0.037, width, h, 0.014, black);
      box(x, y, 0.045, width - 0.013, h - 0.014, 0.01, edge);
      box(x, y, 0.052, width - 0.043, h - 0.044, 0.015, panel);
      box(x, y, 0.062, width - 0.106, h - 0.11, 0.017, panel);
      for (const v of [-1, 1]) {
        box(x + (v * (width - 0.081)) / 2, y, 0.061, 0.012, h - 0.077, 0.009, edge);
        box(x, y + (v * (h - 0.081)) / 2, 0.061, width - 0.077, 0.012, 0.009, edge);
      }
    }
  }
  for (const side of [-1, 1]) {
    const depth = side > 0 ? 0.081 : -0.036;
    box(0.881, 1.034, depth, 0.075, 0.336, 0.019, metallic);
    box(0.881, 1.034, depth + side * 0.011, 0.064, 0.325, 0.007, polish(0x34332f));
    for (const h of [0.949, 1.094]) {
      rod([0.881, h, depth], [0.881, h, depth + side * 0.028], 0.024, metallic, 32);
      if (h < 1) box(0.881, h, depth + side * 0.03, 0.004, 0.021, 0.006, black);
    }
    rod([0.881, 1.094, depth], [0.881, 1.094, depth + side * 0.07], 0.015, metallic, 24);
    rod([0.745, 1.094, depth + side * 0.07], [0.888, 1.094, depth + side * 0.07], 0.017, metallic, 24);
    for (const y of [0.889, 1.175])
      pole(0.881, y, depth + side * 0.018, 0.005, 0.007, metallic).rotation.x = PI / 2;
  }
  pole(0.5, 1.579, 0.069, 0.03, 0.013, metallic, 0.03, 32).rotation.x = PI / 2;
  ring(0.5, 1.579, 0.078, 0.023, 0.003, black);
  pole(0.5, 1.579, 0.081, 0.017, 0.006, polish(0x152431)).rotation.x = PI / 2;
  for (const y of [0.29, 1.08, 1.85]) pole(0.02, y, -0.05, 0.022, 0.141, metallic);
}

// The bolt is behind the door. A hooked chain limits the opening to a crack.
// 'chain' controls unhooking, not inventory or success; those decisions belong to Monet.
export function entry(root, cfg) {
  const { box, tex, child } = root;
  const trim = tex('metal', cfg.trim);
  for (const s of [-1, 1]) {
    box(0.546 * s, 1.1, 0.006, 0.088, 2.2, 0.22, trim, 0.7);
    box(0.552 * s, 1.1, 0.113, 0.059, 2.2, 0.019, trim, 0.7);
    box(0.502 * s, 1.09, 0.05, 0.018, 2.18, 0.11, 0x2d2522);
  }
  box(0, 2.201, 0.004, 1.178, 0.091, 0.22, trim, 0.74);
  box(0, 0.011, 0, 1.056, 0.022, 0.23, trim);
  const door = child(-0.5, 0, -0.011);
  door.parent.name = 'door-swing';
  entryPanels(door, cfg);
  const links = [];
  if (cfg.hasChain) {
    root.point(0.371, 1.587, -0.151, 0xffca71, 0.056, 0.487);
    box(0.505, 1.46, -0.126, 0.074, 0.123, 0.031, 0x807568);
    door.box(0.891, 1.46, -0.048, 0.188, 0.055, 0.03, 0x756c57);
    for (let i = 0; i < 14; i++) {
      const part = root.ring(0, 0, 0, 0.011, 0.0031, root.polish(0xf8dc83), 16);
      part.userData.live = true;
      part.scale.x = 1.72;
      links.push(part);
    }
  }
  function setDoor({ open = 0, impact = 0, chain = 0 } = {}) {
    const gap = links.length && chain < 1 ? Math.min(open * 1.58, 0.173) : open;
    const angle = cfg.exteriorOnly ? 0 : 1.49 * gap;
    door.parent.rotation.y = angle + 0.016 * impact;
    if (!links.length) return;
    const hook = new T.Vector3(0.481, 1.46, -0.143);
    const end = new T.Vector3(
      -0.5 + Math.cos(angle) * 0.934 - Math.sin(angle) * 0.078,
      1.46,
      -0.011 - Math.sin(angle) * 0.934 - Math.cos(angle) * 0.078,
    );
    end.lerp(new T.Vector3(0.491, 1.135, -0.138), chain);
    const sag = Math.sqrt(Math.max(0, 0.336 ** 2 - hook.distanceToSquared(end))) * 0.42;
    const path = new T.QuadraticBezierCurve3(
      hook,
      hook
        .clone()
        .lerp(end, 0.5)
        .add(new T.Vector3(0, -2 * sag, 0)),
      end,
    );
    links.forEach((part, i) => {
      const u = (i + 0.5) / links.length;
      part.position.copy(path.getPointAt(u));
      part.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), path.getTangentAt(u));
      part.rotateX(i % 2 ? PI / 2 : 0);
    });
  }
  batch(door.parent);
  return setDoor;
}

function skyline() {
  const rng = random(1030);
  return painted(1024, 768, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#152237');
    sky.addColorStop(1, '#668498');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      const x = i * 129 - 38,
        y = 90 + rng() * 340,
        width = 116 + rng() * 36;
      c.fillStyle = ['#223243', '#263646', '#202f44'][i % 3];
      c.fillRect(x, y, width, h);
      for (let a = 0; a < 4; a++)
        for (let b = y + 16; b < h; b += 31) {
          c.fillStyle = rng() < 0.14 ? (rng() < 0.4 ? '#98a9b8' : '#ba8b52') : '#14202b';
          c.fillRect(x + 6 + 28 * a, b, 16, 14);
        }
    }
    const blur = document.createElement('canvas');
    blur.width = w;
    blur.height = h;
    blur.getContext('2d').drawImage(c.canvas, 0, 0);
    c.filter = 'blur(3px)';
    c.drawImage(blur, 0, 0);
    c.filter = 'none';
    for (let i = 0; i < 1700; i++) {
      const x = rng() * w,
        y = rng() * h,
        r = rng() ** 3 * 2.3;
      c.fillStyle = 'rgba(198,221,246,.3)';
      c.beginPath();
      c.ellipse(x, y, r, r * 1.4, 0, 0, 2 * PI);
      c.fill();
      if (i % 37 === 0) {
        c.fillStyle = 'rgba(195,213,237,.11)';
        c.fillRect(x, y, r * 0.8, rng() * 130);
      }
    }
  });
}

export function windowWall(b, cfg) {
  const { box, rod, point, put, tex } = b;
  const color = cfg.blinds ? 0x595b52 : 0x9a9585;
  const win = new T.MeshBasicMaterial({ map: skyline(), toneMapped: false });
  put(new T.PlaneGeometry(1.72, 1.47), win, 0, 1.62, 0.023);
  for (const x of [-0.87, 0, 0.87]) box(x, 1.62, 0.055, 0.045, 1.56, 0.063, color);
  for (const y of [0.87, 1.99, 2.38]) box(0, y, 0.052, 1.78, 0.055, 0.06, color);
  box(0, 0.855, 0.069, 1.84, 0.055, 0.146, color);
  if (cfg.blinds) {
    for (let i = 0; i < 17; i++) box(0, 2.34 - 0.057 * i, 0.123, 1.8, 0.01, 0.085, 0xa7ac9f).rotation.x = 0.43;
    for (const x of [-0.699, 0.699]) rod([x, 2.39, 0.149], [x, 1.384, 0.149], 0.004, 0xb5b1a8);
  } else {
    const length = cfg.style === 'study' ? 1.56 : 2.25;
    rod([-1.18, 2.501, 0.231], [1.18, 2.501, 0.231], 0.019, color);
    for (const sign of [-1, 1]) {
      const g = new T.PlaneGeometry(0.76, length, 56, 20);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = g.attributes.uv.getX(i),
          v = g.attributes.uv.getY(i);
        p.setX(i, p.getX(i) * (1 - 0.22 * v));
        p.setZ(i, 0.056 * Math.cos(u * 12 * PI + 0.14 * Math.sin(v * 4)) + 0.02 * Math.sin(v * 7 + u));
        p.setY(i, p.getY(i) + 0.011 * Math.sin(17 * u) * (1 - v));
      }
      g.computeVertexNormals();
      const curtain = tex('plaster', cfg.curtain);
      curtain.side = T.DoubleSide;
      put(g, curtain, sign * 0.806, 2.495 - length / 2, 0.233);
    }
  }
  point(0, 1.74, 0.54, 0x8ebffb, 2.38, 3.8);
}
