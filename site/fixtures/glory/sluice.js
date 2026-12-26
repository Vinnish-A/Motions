// Walkable washroom. Structural faces coincide with WASHROOM after the finish layers.
import * as T from 'three';
import { painted, random } from './build.js';
import { WASHROOM as W } from './washroom.mjs';

const PI = Math.PI;

function tileFinish(seed) {
  const rnd = random(seed);
  const map = painted(512, 512, (c, w, h) => {
    c.fillStyle = '#414941';
    c.fillRect(0, 0, w, h);
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < 8; i++) {
        const x = i * 64 + 1,
          y = j * 64 + 1;
        const k = Math.floor(134 + rnd() * 48);
        const g = c.createLinearGradient(x, y, x + 55, y + 62);
        g.addColorStop(0, 'rgb(' + (k - 15) + ',' + (k + 3) + ',' + k + ')');
        g.addColorStop(1, 'rgb(' + (k - 19) + ',' + (k - 6) + ',' + (k - 11) + ')');
        c.fillStyle = g;
        c.fillRect(x, y, 62, 62);
        c.fillStyle = 'rgba(215,220,210,.31)';
        c.fillRect(x, y, 1, 62);
        c.fillRect(x, y, 62, 1);
        if (rnd() < 0.22) {
          c.fillStyle = '#565146';
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x, y + 4 + rnd() * 16);
          c.lineTo(x + 7 + rnd() * 6, y);
          c.closePath();
          c.fill();
        }
      }
    for (let i = 0; i < 87; i++) {
      const x = w * rnd(),
        y = h * rnd(),
        r = 3 + 29 * rnd();
      const dirt = c.createRadialGradient(x, y, 0, x, y, r);
      dirt.addColorStop(0, 'rgba(52,44,26,.24)');
      dirt.addColorStop(1, 'rgba(52,44,26,0)');
      c.fillStyle = dirt;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let n = 0; n < 9700; n++) {
      c.fillStyle = 'rgba(28,26,22,' + rnd() * 0.25 + ')';
      c.fillRect(rnd() * w, rnd() * h, rnd() * 2.2, rnd() * 2);
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return new T.MeshStandardMaterial({ map, roughness: 0.52 });
}

function faucets(b) {
  const metal = b.polish(0x989680);
  const pipe = b.tex('metal');
  b.rod([-2.36, 1.11, 0.125], [2.36, 1.11, 0.125], 0.022, pipe);
  for (let j = 0; j < 7; j++) {
    const x = (j - 3) * 0.751;
    b.rod([x, 1.11, 0.098], [x, 1.11, 0.313], 0.019, metal);
    b.pole(x, 1.115, 0.221, 0.02, 0.124, metal);
    b.rod([x - 0.046, 1.178, 0.221], [x + 0.046, 1.178, 0.221], 0.009, metal);
    b.pole(x, 1.081, 0.306, 0.017, 0.081, metal);
    b.pole(x, 0.646, 0.279, 0.042, 0.016, 0x1b251e);
    b.pole(x, 0.363, 0.297, 0.036, 0.521, pipe);
    b.rod([x, 0.123, 0.294], [x, 0.123, 0.011], 0.036, pipe);
  }
  for (const s of [-1, 1]) {
    b.pole(s * 2.347, 1.9, 0.128, 0.021, 1.589, pipe);
    b.ring(s * 2.347, 1.45, 0.171, 0.071, 0.009, 0xc74734);
    for (let k = 0; k < 3; k++) {
      const a = (k * PI * 2) / 3;
      b.rod(
        [s * 2.347, 1.45, 0.17],
        [s * 2.347 + 0.068 * Math.sin(a), 1.45 + 0.068 * Math.cos(a), 0.17],
        0.006,
        0x9a4031,
      );
    }
  }
}

function washbasin(b, tiles) {
  const rock = b.tex('concrete', 0xb1b9ae);
  b.box(0, 0.598, 0.31, 5.157, 0.087, 0.548, rock, 0.72);
  b.box(0, 0.721, 0.552, 5.195, 0.289, 0.056, tiles, 0.76);
  b.box(0, 0.872, 0.552, 5.21, 0.03, 0.076, rock, 0.72);
  b.box(0, 0.649, 0.301, 5.021, 0.008, 0.424, b.polish(0x677667));
  for (let j = 0; j < 5; j++) {
    const x = (j - 2) * 1.262;
    b.box(x, 0.277, 0.301, 0.087, 0.554, 0.51, rock, 0.68);
    b.box(x, 0.74, 0.286, 0.078, 0.252, 0.524, tiles, 0.74);
  }
  faucets(b);
  b.pole(1.694, 0.961, 0.362, 0.202, 0.157, 0xb04034, 0.138);
  b.pole(1.694, 1.042, 0.362, 0.195, 0.008, 0x551d1b);
  b.ring(1.694, 1.046, 0.362, 0.206, 0.009, 0xb04034).rotation.x = PI / 2;
  b.box(-1.586, 0.912, 0.54, 0.148, 0.041, 0.078, 0xa6a15e);
  for (const x of [-1.97, -0.876, 0, 0.876, 1.97]) {
    b.box(x, 1.713, 0.047, 0.728, 0.943, 0.063, 0x283732);
    b.box(x, 1.713, 0.085, 0.668, 0.878, 0.016, b.polish(0x526562));
    b.box(x, 1.271, 0.124, 0.74, 0.021, 0.151, rock, 0.78);
  }
}

function towel(b, x, y, z, color, drop) {
  const g = new T.PlaneGeometry(0.361, drop, 23, 18);
  const { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i);
    position.setZ(i, 0.035 * Math.sin(u * 17 + 1.1 * Math.sin(v * 3)) * (0.9 - 0.43 * v));
    position.setX(i, position.getX(i) * (1 - 0.25 * v));
    position.setY(i, position.getY(i) + 0.014 * Math.sin(u * 12) * (1 - v));
  }
  g.computeVertexNormals();
  const m = b.tex('plaster', color).clone();
  m.side = T.DoubleSide;
  b.put(g, m, x, y - drop * 0.5, z);
}

export function washroom(b, live) {
  const tiles = tileFinish(713);
  const tileFloor = tileFinish(107);
  tileFloor.color.set(0x798783);
  tileFloor.roughness = 0.298;
  const wall = b.tex('hallway', 0xe0ddd0);
  const trim = b.tex('metal', 0x7c998d);
  const mid = (W.left + W.right) * 0.5;
  const width = W.right - W.left + W.width;
  const depth = W.back - W.wall + 0.59;
  const centreZ = W.wall + depth * 0.5;
  const entryDepth = W.corner - W.wall;
  const entryZ = W.wall + entryDepth * 0.5;
  const coreWidth = width - 2 * W.width;
  // Ceiling and floor are split into the two short inlets and the shared back path.
  function pavement(x, z, w, d) {
    b.box(x, -0.037, z, w, 0.074, d, tileFloor, 0.91);
    b.box(x, 2.766, z, w, 0.092, d, wall, 0.49);
  }
  pavement(mid, (W.corner + W.back + 0.59) / 2, width, depth - entryDepth);
  for (const x of [W.left, W.right]) {
    pavement(x, entryZ, W.width, entryDepth);
    b.box(x, 2.451, W.wall + 0.064, W.width, 0.538, 0.136, wall, 0.49);
    b.box(x, 2.172, W.wall + 0.047, W.width + 0.135, 0.066, 0.172, trim, 0.84);
    for (const s of [-1, 1]) {
      b.box(x + s * (W.width * 0.5 + 0.027), 1.09, W.wall + 0.039, 0.054, 2.18, 0.183, trim, 0.84);
    }
  }
  for (const s of [-1, 1]) {
    const outer = mid + s * (width * 0.5 + 0.047);
    const inner = mid + s * (coreWidth * 0.5 - 0.047);
    b.box(outer, 0.68, centreZ, 0.094, 1.36, depth, tiles, 0.766);
    b.box(outer, 2.04, centreZ, 0.094, 1.36, depth, wall, 0.509);
    b.box(inner, 0.68, entryZ, 0.094, 1.36, entryDepth, tiles, 0.766);
    b.box(inner, 2.04, entryZ, 0.094, 1.36, entryDepth, wall, 0.509);
  }
  b.box(mid, 0.68, W.corner - 0.047, coreWidth, 1.36, 0.094, tiles, 0.766);
  b.box(mid, 2.04, W.corner - 0.047, coreWidth, 1.36, 0.094, wall, 0.51);
  b.box(mid, 1.36, W.back + 0.638, width, 2.72, 0.096, tiles, 0.766);
  washbasin(b.child(mid, 0, W.back + 0.59, PI), tiles);
  b.rod([mid - 0.937, 1.966, W.corner + 0.116], [mid + 0.937, 1.966, W.corner + 0.116], 0.019, trim);
  for (const s of [-1, 1])
    b.rod([mid + s * 0.917, 1.966, W.corner], [mid + s * 0.917, 1.966, W.corner + 0.116], 0.019, trim);
  towel(b, mid - 0.43, 1.978, W.corner + 0.126, 0x9c826b, 0.71);
  towel(b, mid + 0.08, 1.978, W.corner + 0.126, 0x436067, 0.84);
  const light = live.lit(0x9cbfc7);
  for (const x of [W.left, W.right]) {
    b.box(x, 2.651, W.back - 0.85, 0.946, 0.081, 0.158, 0x575e52);
    live.rod([x - 0.393, 2.602, W.back - 0.85], [x + 0.393, 2.602, W.back - 0.85], 0.02, light);
    b.box(x, 0.002, W.back - 0.397, 0.241, 0.004, 0.263, 0x212728);
    for (let k = 0; k < 9; k++) b.box(x + (k - 4) * 0.025, 0.005, W.back - 0.397, 0.012, 0.007, 0.263, 0x666b5e);
  }
  const bulb = live.point(mid, 2.381, W.back - 0.674, 0x87d1dd, 6.81, 4.238);
  return (on) => {
    light.color.setHex(on ? 0x9cbfc7 : 0x283332);
    bulb.intensity = on ? 6.81 : 0.18;
  };
}
