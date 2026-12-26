import * as T from 'three';
import { painted, random } from './build.js';

const dark = 0x181920;
const PI = Math.PI;
const papers = [0x7f9696, 0xb99d7c, 0xa4473c, 0xc6caba, 0x475675, 0xc3af84, 0x416358];

export function cabinet(b, w, h, d, rows, color) {
  const { box, shade, polish } = b;
  box(0, h / 2, 0, w, h, d, color, 0.66);
  shade(0, 0, 0, w * 1.64, d * 2.2);
  for (let row = 0; row < rows; row++) {
    const y = ((row + 0.5) * (h - 0.055)) / rows + 0.025;
    box(0, y, d / 2 + 0.008, w - 0.022, (h - 0.055) / rows - 0.009, 0.023, color, 0.95);
    box(0, y + 0.022, d / 2 + 0.033, 0.106, 0.014, 0.041, polish(0x7c745c));
  }
}

export function pile(b, x, y, z, count, seed = 21) {
  const rnd = random(seed);
  let h = y;
  for (let i = 0; i < count; i++) {
    const t = 0.013 + 0.02 * rnd(),
      w = 0.18 + 0.045 * rnd();
    const g = b.child(x - 0.014 + 0.025 * rnd(), h, z - 0.02 + 0.04 * rnd(), 0.4 * (rnd() - 0.5));
    const c = papers[Math.floor(rnd() * papers.length)];
    g.box(0, t / 2, 0, w, t, 0.277, 0xdbd6b9);
    g.box(0, t + 0.001, 0, w + 0.005, 0.002, 0.28, c);
    g.box(-w / 2, t / 2, 0, 0.006, t + 0.001, 0.28, c);
    h += t + 0.002;
  }
}

export function books(b, x, y, z, width, seed = 391) {
  const r = random(seed);
  let left = x - width / 2;
  while (left < x + width / 2 - 0.048) {
    const w = 0.014 + 0.031 * r(),
      h = 0.23 + 0.081 * r(),
      d = 0.164 + 0.049 * r();
    const mid = left + w / 2;
    b.box(mid, y + h / 2, z, w, h, d, papers[Math.floor(r() * papers.length)]);
    b.box(mid, y + h * 0.74, z + d / 2, w * 0.83, h * 0.052, 0.002, 0xdad4ad);
    if (r() > 0.53) b.box(mid, y + h * 0.2, z + d / 2, w * 0.76, h * 0.11, 0.002, 0x272f3c);
    left += w + 0.003;
  }
}

export function shelves(b, w, h, rows, style, fill = true) {
  const { box, shade } = b;
  const depth = 0.299;
  box(0, h / 2, -0.158, w, h, 0.022, style, 0.66);
  for (const x of [-w / 2, w / 2]) box(x, h / 2, 0, 0.029, h, depth, style, 0.8);
  for (let j = 0; j <= rows; j++) {
    const y = (h / rows) * j;
    box(0, y, 0, w, 0.023, depth, style, 0.82);
    if (fill && j < rows && j > 0) books(b, -0.078, y + 0.012, 0, w - 0.18, j + 93);
  }
  shade(0, 0, 0.089, w * 1.41, 1.2, 0.92);
}

export function bench(b, w, d, top, frame) {
  b.box(0, 0.749, 0, w, 0.042, d, top, 0.75);
  b.box(0, 0.667, -d / 2 + 0.045, w - 0.06, 0.127, 0.043, frame);
  for (const x of [-w / 2 + 0.051, w / 2 - 0.051]) {
    for (const z of [-d / 2 + 0.045, d / 2 - 0.045]) b.box(x, 0.365, z, 0.056, 0.726, 0.056, frame);
    b.box(x, 0.12, 0, 0.032, 0.048, d - 0.052, frame);
    b.box(x, 0.7, 0, 0.044, 0.049, d - 0.042, frame);
  }
  b.shade(0, 0, 0, w * 1.45, d * 2.5);
}

export function monitor(b, width = 0.615, wallpaper = null) {
  const { box, lit, put } = b;
  const h = (width * 9) / 16;
  box(0, 0.018, 0, 0.234, 0.025, 0.152, dark);
  box(0, 0.186, -0.057, 0.069, 0.317, 0.046, dark);
  box(0, 0.133 + h / 2, 0, width + 0.024, h + 0.037, 0.042, dark);
  box(0.24, 0.121, 0.023, 0.016, 0.003, 0.003, lit(0x76b4d7));
  const face = put(
    new T.PlaneGeometry(width, h),
    new T.MeshBasicMaterial({ map: wallpaper, color: wallpaper ? 0xdbecff : 0x141921, toneMapped: false }),
    0,
    0.14 + h / 2,
    0.022,
  );
  face.name = 'desktop-screen';
  face.userData.live = true;
  b.cable(
    [
      [0, 0.194, -0.03],
      [0.055, 0.072, -0.126],
      [0.139, 0.014, -0.203],
      [0.197, -0.082, -0.231],
      [0.177, -0.392, -0.19],
    ],
    0.004,
    dark,
  );
  return face;
}

export function keyboard(b, x, y, z, caseColor = dark) {
  b.box(x, y + 0.009, z, 0.426, 0.018, 0.127, caseColor);
  const key = caseColor === dark ? 0x363840 : 0xc3bdaf;
  for (let row = 0; row < 6; row++) {
    for (let n = 0; n < 22; n++) {
      const pos = x + (n - 10.5) * 0.0186;
      if (n === 15 || (row === 5 && n > 2 && n < 10)) continue;
      b.box(pos, y + 0.018 + 0.001 * (5 - row), z + (row - 2.5) * 0.019, 0.0168, 0.009, 0.016, key);
    }
  }
  b.box(x - 0.074, y + 0.019, z + 0.047, 0.126, 0.01, 0.015, key);
  b.shade(x, y, z, 0.63, 0.226);
  b.oval(x + 0.305, y + 0.019, z, 0.066, 0.046, 0.113, caseColor);
}

export function chair(b, style) {
  const { box, rod, oval, pole, shade, tex } = b;
  const chairColor = style === 'study' ? 0xf0e7ce : style === 'patrol' ? 0x80624b : 0x363741;
  const cushion = tex('plaster', chairColor);
  const base = style === 'study' ? 0xd8c7ac : 0x222427;
  b.padded(0, 0.448, 0, 0.48, 0.064, 0.461, 0.023, base);
  oval(0, 0.487, 0, 0.512, 0.076, 0.488, cushion);
  pole(0, 0.295, 0, 0.048, 0.269, base);
  for (let i = 0; i < 5; i++) {
    const v = (PI * 2 * i) / 5,
      x = Math.cos(v) * 0.309,
      z = Math.sin(v) * 0.309;
    rod([0, 0.191, 0], [x, 0.076, z], 0.022, base);
    rod([x - 0.022, 0.041, z], [x + 0.022, 0.041, z], 0.04, dark);
  }
  for (const x of [-0.185, 0.185]) rod([x, 0.442, 0.144], [x, 0.926, 0.25], 0.015, base);
  const h = style === 'game' ? 0.66 : 0.402;
  const y = 0.647 + h * 0.5;
  b.padded(0, y, 0.261, 0.434, h, 0.062, 0.025, cushion).rotation.x = 0.12;
  for (const s of [-1, 1]) {
    rod([s * 0.23, 0.45, 0.04], [s * 0.26, 0.676, 0.04], 0.019, base);
    b.padded(s * 0.26, 0.676, 0.009, 0.055, 0.041, 0.299, 0.014, base);
    if (style === 'game') {
      box(s * 0.2, y, 0.254, 0.032, h, 0.087, 0x9f2b2f).rotation.x = 0.12;
      rod([s * 0.13, 1.21, 0.31], [s * 0.16, 1.09, 0.293], 0.018, dark);
    }
  }
  shade(0, 0, 0, 1.22, 1.11, 0.76);
}

export function cup(b, x, y, z, color) {
  b.pole(x, y + 0.051, z, 0.043, 0.102, b.polish(color), 0.038);
  b.pole(x, y + 0.102, z, 0.037, 0.002, 0x2f2322);
  b.ring(x + 0.041, y + 0.055, z, 0.031, 0.007, color);
  b.shade(x, y, z, 0.169, 0.164);
}

export function taskLamp(b, style) {
  const { pole, rod, oval, lit, glow, box, point, key } = b;
  const color = style === 'study' ? 0xe9b283 : 0x373d43;
  const led = style === 'evidence' ? 0x9ccfff : 0xffcd83;
  pole(0, 0.018, 0, 0.103, 0.035, color);
  for (const x of [-0.017, 0.017]) {
    rod([x, 0.028, 0], [x - 0.072, 0.396, -0.143], 0.008, color);
    rod([x - 0.072, 0.396, -0.143], [x + 0.143, 0.567, 0.123], 0.008, color);
  }
  oval(-0.072, 0.396, -0.143, 0.062, 0.04, 0.04, 0x9d8776);
  box(0.126, 0.58, 0.121, 0.074, 0.044, 0.043, color);
  pole(0.154, 0.528, 0.134, 0.049, 0.112, color, 0.126, 40);
  pole(0.154, 0.47, 0.134, 0.119, 0.007, lit(led));
  glow(0.154, 0.459, 0.137, 0.58, 0.421, led, 0.28);
  key([0.154, 0.445, 0.134], [0.307, 0, 0.253], led, 1.06, 1.08, 2.58);
  point(0.15, 0.43, 0.24, led, 0.423, 2.3);
}

export function volume(b, w = 0.385) {
  const page = painted(512, 352, (c, W, H) => {
    c.fillStyle = '#ece0be';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = '#a0a08f';
    c.lineWidth = 1.2;
    const r = random(83);
    for (let off = 0; off <= 256; off += 256) {
      for (let y = 51; y < 333; y += 22) {
        c.beginPath();
        c.moveTo(off + 16, y);
        c.lineTo(off + 241, y);
        c.stroke();
        if (y % 3 !== 0) {
          const end = 35 + r() * 170;
          c.strokeStyle = '#686b6e';
          c.beginPath();
          c.moveTo(off + 18, y - 9);
          for (let x = 20; x < end; x += 3) c.lineTo(off + x, y - 14 + r() * 11);
          c.stroke();
          c.strokeStyle = '#a0a08f';
        }
      }
    }
    c.fillStyle = 'rgba(75,56,44,.29)';
    c.fillRect(252, 0, 8, H);
  });
  b.box(0, 0.009, 0, w, 0.018, w * 0.69, 0xd4c5a7);
  b.put(new T.PlaneGeometry(w, w * 0.69), new T.MeshStandardMaterial({ map: page }), 0, 0.019, 0).rotation.x =
    -PI / 2;
  b.rod([0.039, 0.025, 0.038], [0.181, 0.025, -0.042], 0.0045, 0x374a57);
}

// Rounded falls along both sides and the foot, held higher over the mattress.
function quilt(b, color) {
  const g = new T.PlaneGeometry(1.54, 1.89, 40, 49);
  const p = g.attributes.position;
  const hem = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = -p.getY(i) + 0.329,
      a = Math.abs(x);
    const excess = Math.max(a - 0.523, 0),
      foot = Math.max(z - 0.937, 0);
    const height = 0.684 - Math.hypot(excess, foot) * 0.967;
    const crease =
      0.008 * Math.sin(z * 14 + x * 4) + 0.006 * Math.cos(x * 11 + z * 8) + 0.003 * Math.sin(x * 45 - z * 4);
    const ripple = 0.013 * Math.sin(z * 17 + Math.sign(x)) + 0.008 * Math.cos(z * 29);
    const u = Math.sign(x) * (Math.min(a, 0.523) + 0.073 * (1 - Math.exp(-excess * 23)) + ripple * excess * 5);
    const v = Math.min(z, 0.937) + 0.102 * (1 - Math.exp(-foot * 15)) + 0.012 * Math.cos(x * 14);
    p.setXYZ(i, u, height + crease, v);
    if (i < 41 && i % 2 === 0) hem.push([u, height + crease, v]);
  }
  g.computeVertexNormals();
  const mat = b.tex('plaster', color).clone();
  mat.side = T.DoubleSide;
  b.put(g, mat, 0, 0, 0);
  b.cable(hem, 0.013, color);
}
export function bed(b, color, frame) {
  b.box(0, 0.295, 0, 1.161, 0.199, 2.06, frame, 0.67);
  for (const x of [-0.519, 0.519]) for (const z of [-0.939, 0.939]) b.box(x, 0.104, z, 0.076, 0.208, 0.089, frame);
  b.padded(0, 0.504, 0, 1.113, 0.226, 2.001, 0.038, b.tex('plaster', 0xe4dcc4));
  b.box(0, 0.576, -1.019, 1.158, 0.627, 0.058, frame, 0.75);
  quilt(b, color);
  b.oval(-0.04, 0.678, -0.798, 0.692, 0.188, 0.379, b.tex('plaster', 0xf8eee0));
  b.shade(0, 0, 0, 2.046, 3.228);
}
