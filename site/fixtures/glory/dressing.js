// Character props without legible clues. Each helper uses local +Z as its front.
import * as T from 'three';
import { painted, random } from './build.js';
import { cup, pile, volume } from './furniture.js';

const PI = Math.PI;
const ink = 0x21222a;
const cream = 0xd8cbb1;

const themes = {
  study: ['#483e65', '#e88083', '#ffd593'],
  evidence: ['#223650', '#5c9aaa', '#eae9c1'],
  game: ['#180f32', '#6a2b9c', '#fa5574'],
  patrol: ['#232e4a', '#36556d', '#bfa45e'],
};

// A lock screen should not show a reconnected broadcast before the rig is in the seat.
function mountain(c, w, h, style) {
  const palette = themes[style];
  const rng = random(palette[1].charCodeAt(2) * 76);
  const sky = c.createLinearGradient(0, 0, 0, h * 0.76);
  sky.addColorStop(0, palette[0]);
  sky.addColorStop(0.67, palette[1]);
  sky.addColorStop(1, palette[2]);
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  for (let n = 0; n < 300; n++) {
    c.fillStyle = 'rgba(255,255,255,' + rng() * 0.44 + ')';
    c.fillRect(rng() * w, rng() * h * 0.44, 1.6, 1.6);
  }
  c.fillStyle = '#ffebcd';
  const mx = w * (0.47 + rng() * 0.3);
  c.beginPath();
  c.arc(mx, h * 0.37, 0.118 * h, 0, PI * 2);
  c.fill();
  const sea = h * 0.723;
  for (let i = 0; i < 5; i++) {
    c.fillStyle = i < 2 ? 'rgba(65,47,83,.42)' : 'rgba(12,25,43,.63)';
    c.beginPath();
    c.moveTo(0, sea);
    const phase = 4 * rng();
    for (let x = 0; x < w; x += 3) {
      const p = (x / w) * PI * 2;
      const y =
        h *
        (0.422 +
          0.061 * i +
          0.101 * Math.sin(phase + p * 1.3) +
          0.041 * Math.cos(p * 3.57 + i) +
          0.012 * Math.sin(p * 9.53) +
          rng() * 0.012);
      c.lineTo(x, Math.min(y, sea));
    }
    c.lineTo(w, sea);
    c.fill();
  }
  const reflected = document.createElement('canvas');
  reflected.width = w;
  reflected.height = h;
  reflected.getContext('2d').drawImage(c.canvas, 0, 0);
  c.save();
  c.beginPath();
  c.rect(0, sea, w, h - sea);
  c.clip();
  c.translate(0, sea * 2);
  c.scale(1, -1);
  c.drawImage(reflected, 0, 0);
  c.restore();
  c.fillStyle = 'rgba(12,22,44,.47)';
  c.fillRect(0, sea, w, h - sea);
  for (let i = 0; i < 250; i++) {
    c.fillStyle = 'rgba(255,222,176,' + rng() * 0.26 + ')';
    c.fillRect(rng() * w, sea + rng() * (h - sea), w * 0.042 * rng(), 1.4);
  }
}

export function desktop(style) {
  return painted(768, 432, (c, w, h) => {
    mountain(c, w, h, style);
    const rng = random(392);
    const iconColors = ['#70d0eb', '#d6dbdd', '#d79b3b', '#7288d0'];
    for (let i = 0; i < (style === 'evidence' ? 17 : 7); i++) {
      const x = 15 + Math.floor(i / 10) * 43,
        y = 12 + (i % 10) * 39;
      c.fillStyle = iconColors[i % 4];
      c.fillRect(x, y, 14, 13);
      c.fillStyle = '#efebdb';
      c.fillRect(x + 2, y + 5, 9, 4);
      c.fillRect(x - 4, y + 17, 14 + rng() * 11, 1.2);
    }
    c.fillStyle = '#141a25';
    c.fillRect(0, h - 15, w, 15);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = iconColors[i % 4];
      c.fillRect(6 + 17 * i, h - 11, 8, 7);
    }
    c.fillStyle = '#b9c6d5';
    c.fillRect(w - 37, h - 11, 32, 2);
    for (let y = 0; y < h; y += 3) {
      c.fillStyle = 'rgba(38,54,71,.18)';
      c.fillRect(0, y, w, 1);
    }
    const reflection = c.createLinearGradient(0, 0, w, h);
    reflection.addColorStop(0, 'rgba(200,231,255,.15)');
    reflection.addColorStop(0.419, 'rgba(200,231,255,.055)');
    reflection.addColorStop(0.42, 'rgba(200,231,255,0)');
    c.fillStyle = reflection;
    c.fillRect(0, 0, w, h);
  });
}

function art(b, w, h, theme) {
  b.box(0, 0, 0.023, w, h, 0.043, 0x40312b);
  b.box(0, 0, 0.048, w - 0.021, h - 0.021, 0.011, 0xb6ad94);
  const mat = new T.MeshStandardMaterial({ map: painted(512, 384, (c, x, y) => mountain(c, x, y, theme)) });
  b.put(new T.PlaneGeometry(w - 0.11, h - 0.11), mat, 0, 0, 0.055);
}

function clock(b, finish = 0x44382d) {
  b.pole(0, 0, 0.045, 0.191, 0.063, finish, 0.191, 48).rotation.x = PI / 2;
  b.pole(0, 0, 0.08, 0.174, 0.011, 0xcccbb4, 0.174, 48).rotation.x = PI / 2;
  for (let i = 0; i < 60; i++) {
    const a = (2 * PI * i) / 60;
    b.box(0.15 * Math.cos(a), 0.15 * Math.sin(a), 0.087, i % 5 ? 0.009 : 0.024, 0.004, 0.002, ink).rotation.z = a;
  }
  // Static preview pose, no digits or countdown.
  b.rod([0, 0, 0.089], [-0.076, 0.049, 0.089], 0.007, ink);
  b.rod([0, 0, 0.091], [0.06, 0.115, 0.091], 0.004, ink);
  b.rod([0, 0, 0.095], [0.021, -0.128, 0.095], 0.002, 0xa73528);
  b.oval(0, 0, 0.102, 0.019, 0.019, 0.014, ink);
}

function paperBag(b) {
  const linen = b.tex('plaster', 0xc69152);
  b.box(0, 0.163, 0, 0.269, 0.296, 0.164, linen, 1.66);
  b.box(0, 0.312, 0, 0.244, 0.005, 0.143, 0x493122);
  b.box(0, 0.169, 0.083, 0.116, 0.102, 0.002, cream);
  for (const z of [-0.062, 0.062]) {
    b.cable(
      [
        [-0.068, 0.302, z],
        [-0.054, 0.373, z],
        [0.036, 0.39, z],
        [0.06, 0.309, z],
      ],
      0.006,
      0x5d4b34,
    );
  }
  b.shade(0, 0, 0, 0.53, 0.35);
}

function shoes(b, c, boot = false) {
  const polish = b.polish(c);
  for (const side of [-1, 1]) {
    const shoe = b.child(side * 0.091, 0, side * 0.033, side * 0.16);
    shoe.oval(0, 0.024, 0, 0.12, 0.047, 0.281, boot ? ink : 0xbfb4a0);
    shoe.oval(0, 0.058, 0, 0.116, 0.089, 0.273, polish);
    shoe.oval(0, 0.088, -0.048, 0.119, 0.117, 0.166, polish);
    for (let j = 0; j < 4; j++)
      shoe.rod(
        [-0.042, 0.126 - 0.006 * j, -0.011 + 0.015 * j],
        [0.042, 0.126 - 0.006 * j, 0.002 + 0.015 * j],
        0.004,
        boot ? 0x4e473a : cream,
      );
    const h = boot ? 0.152 : 0.045;
    shoe.pole(0, 0.112 + h / 2, -0.074, 0.061, h, polish, 0.056, 14).scale.z = 1.26;
    shoe.pole(0, 0.112 + h, -0.074, 0.05, 0.004, 0x090a0d, 0.05, 14).scale.z = 1.26;
  }
  b.shade(0, 0, 0, 0.618, 0.522, 0.93);
}

function socket(b) {
  b.box(0, 0, 0.014, 0.169, 0.089, 0.028, 0xf1e7d2);
  for (const x of [-0.043, 0.043]) {
    b.box(x, 0.017, 0.03, 0.005, 0.013, 0.003, ink);
    for (const s of [-1, 1]) b.box(x + s * 0.015, -0.016, 0.031, 0.005, 0.013, 0.003, ink).rotation.z = -0.51 * s;
  }
  b.box(-0.043, -0.003, 0.052, 0.052, 0.047, 0.048, 0x383531);
  b.cable(
    [
      [-0.043, -0.025, 0.062],
      [-0.023, -0.207, 0.094],
      [0.067, -0.298, 0.229],
      [0.325, -0.264, 0.379],
      [0.418, 0.115, 0.416],
    ],
    0.005,
    0x151519,
  );
}

function wastePaper(b, height) {
  const rng = random(97);
  b.pole(0, height / 2, 0, 0.142, height, 0x5c635d, 0.107);
  b.pole(0, height, 0, 0.133, 0.006, 0x171b20);
  b.ring(0, height + 0.005, 0, 0.144, 0.006, 0x7a7b71).rotation.x = PI / 2;
  for (let j = 0; j < 11; j++) {
    const x = 0.155 * (rng() - 0.5),
      z = 0.183 * (rng() - 0.5);
    const p = b.put(
      new T.IcosahedronGeometry(0.037 + rng() * 0.029),
      new T.MeshStandardMaterial({ color: cream }),
      x,
      height + rng() * 0.039,
      z,
    );
    p.rotation.set(rng(), rng(), rng());
  }
  b.shade(0, 0, 0, 0.544, 0.542);
}

function stationery(b) {
  const rng = random(514);
  b.pole(0, 0.063, 0, 0.049, 0.126, 0x648079);
  b.pole(0, 0.126, 0, 0.042, 0.003, 0x344444);
  for (let i = 0; i < 10; i++) {
    const a = (PI * 2 * i) / 10;
    const x = 0.036 * Math.cos(a),
      z = 0.036 * Math.sin(a);
    b.rod([x, 0.12, z], [x * 1.5, 0.159 + rng() * 0.074, z * 1.5], 0.0046, [0x943a20, 0x67473a, 0x333447][i % 3]);
  }
  b.shade(0, 0, 0, 0.179, 0.179);
}

function heating(b) {
  for (let j = 0; j < 16; j++) {
    const x = (j - 7.5) * 0.063;
    b.box(x, 0.417, 0.09, 0.046, 0.476, 0.146, 0x9d9b86);
    b.box(x, 0.417, 0.158, 0.025, 0.44, 0.017, 0xb3afa6);
  }
  for (const y of [0.21, 0.613]) b.rod([-0.557, y, 0.109], [0.56, y, 0.109], 0.043, 0x79796a);
  for (const x of [-0.536, 0.536]) b.rod([x, 0, 0.101], [x, 0.65, 0.101], 0.02, 0x969382);
  b.ring(0.536, 0.639, 0.167, 0.049, 0.009, 0x572623);
}

function headphones(b) {
  b.pole(0, 0.139, 0, 0.011, 0.26, 0x29282b);
  b.pole(0, 0.014, 0, 0.093, 0.024, 0x171720);
  b.rod([0, 0.256, 0], [0, 0.256, 0.067], 0.012, ink);
  const curve = [];
  for (let i = 0; i < 12; i++) {
    const a = (PI * i) / 11;
    curve.push([0.112 * Math.cos(a), 0.164 + 0.116 * Math.sin(a), 0.047]);
  }
  b.cable(curve, 0.013, 0x11131a);
  for (const s of [-1, 1]) {
    b.oval(s * 0.097, 0.139, 0.047, 0.062, 0.114, 0.097, b.polish(0x353239));
    b.oval(s * 0.067, 0.139, 0.047, 0.047, 0.106, 0.092, 0x171820);
    b.ring(s * 0.129, 0.139, 0.047, 0.032, 0.003, b.lit(0xd95065)).rotation.y = PI / 2;
  }
}

function foldedCarton(b) {
  const card = b.tex('plaster', 0xbf945f);
  b.box(0, 0.162, 0, 0.44, 0.324, 0.354, card, 1.8);
  b.box(0, 0.324, 0, 0.43, 0.003, 0.343, 0x362b24);
  for (const s of [-1, 1]) {
    b.box(0.261 * s, 0.358, 0, 0.162, 0.006, 0.351, card).rotation.z = s * 0.441;
    b.box(0, 0.368, 0.196 * s, 0.416, 0.012, 0.123, card).rotation.x = -s * 0.87;
  }
  b.box(0.078, 0.19, 0.179, 0.13, 0.101, 0.005, cream);
  b.shade(0, 0, 0, 0.933, 0.776);
}

function dresser(b) {
  const slab = b.tex('wood');
  for (const x of [-0.431, 0.431]) {
    b.box(x, 0.435, 0, 0.034, 0.862, 0.357, slab, 1.67);
    b.box(x, 1.265, -0.149, 0.041, 0.88, 0.048, slab, 0.75);
  }
  for (let i = 0; i < 4; i++) b.box(0, 0.04 + 0.27 * i, 0, 0.905, 0.032, 0.365, slab, 1.21);
  b.box(0, 1.644, -0.13, 0.947, 0.097, 0.062, slab, 0.81);
  for (let x = -0.353; x < 0.4; x += 0.163) b.rod([x, 1.64, -0.123], [x, 1.68, -0.028], 0.009, 0xb7aa76);
  b.shade(0, 0, 0, 1.29, 0.76);
  shoes(b.child(0.179, 0.058, 0.001, -0.06), 0x412a22);
  shoes(b.child(-0.188, 0.328, 0.006, 0.09), 0x4c575e);
  b.box(0, 0.606, 0.04, 0.289, 0.041, 0.202, 0x918c69);
  const umbrella = b.child(-0.361, 0.878, 0.061, -0.16);
  umbrella.pole(0, 0.313, 0.029, 0.039, 0.614, 0x293642, 0.015);
  umbrella.rod([0, 0.595, 0.029], [0, 0.739, 0.029], 0.008, 0x34333a);
  umbrella.cable(
    [
      [0, 0.731, 0.029],
      [-0.021, 0.772, 0.029],
      [-0.072, 0.748, 0.029],
      [-0.069, 0.718, 0.029],
    ],
    0.01,
    0x533725,
  );
}

function gamepad(b) {
  b.oval(0, 0.038, 0, 0.179, 0.054, 0.082, 0x292a34);
  for (const s of [-1, 1]) {
    b.oval(0.069 * s, 0.029, 0.034, 0.061, 0.054, 0.103, 0x191c26).rotation.y = s * 0.363;
    b.pole(0.052 * s, 0.069, 0, 0.015, 0.011, 0x111317);
  }
  for (const c of [0x863f3b, 0x48897c, 0xab8151]) b.pole(((c % 7) - 3) * 0.006, 0.069, 0.021, 0.005, 0.009, c);
}

function bikeWheel(b) {
  for (const x of [-0.533, 0.533]) {
    b.ring(x, 0.328, 0, 0.312, 0.017, ink, 48);
    b.ring(x, 0.328, 0, 0.288, 0.007, 0x839297, 48);
    for (let j = 0; j < 12; j++) {
      const a = (PI * j) / 6;
      b.rod([x, 0.328, 0], [x + 0.284 * Math.cos(a), 0.328 + 0.284 * Math.sin(a), 0], 0.0022, 0xada799, 5);
    }
  }
  const joints = [
    [-0.533, 0.328],
    [-0.134, 0.812],
    [0.342, 0.818],
    [-0.022, 0.284],
    [-0.134, 0.812],
  ];
  for (const [a, c] of [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 1],
    [0, 3],
  ]) {
    b.rod([...joints[a], 0], [...joints[c], 0], 0.014, 0x655d48);
  }
  b.rod([0.533, 0.328, 0], [0.269, 0.995, 0], 0.018, 0x626463);
  b.rod([-0.134, 0.812, 0], [-0.184, 0.957, 0], 0.016, 0x454849);
  b.rod([0.269, 0.995, -0.154], [0.269, 0.995, 0.237], 0.012, 0x403e3b);
  b.oval(-0.176, 0.96, 0, 0.229, 0.067, 0.131, 0x241f23);
  b.ring(-0.024, 0.287, 0.043, 0.087, 0.007, 0x77817b);
}

export function decorate(b, d, style) {
  socket(d.child(-0.266, 0.415, { study: -0.711, game: -0.651, evidence: -0.46, patrol: -0.376 }[style]));
  if (style === 'game') {
    const tv = b.child(-2.382, 0.518, -2.669, PI / 2);
    gamepad(tv.child(-0.487, 0.024, 0.143, 0.27));
    headphones(tv.child(0.654, 0.024, 0.128, 0.719));
    tv.box(0.075, 0.056, 0.14, 0.341, 0.064, 0.234, ink);
    tv.box(0.075, 0.053, 0.264, 0.336, 0.007, 0.016, 0x393547);
    pile(b, 0.759, 0.01, -3.045, 4, 61);
    const r = random(504);
    for (let i = 0; i < 3; i++) {
      const x = -1.43 + i * 0.468;
      const poster = b.child(x, 1.895, -4.786);
      const canvas = painted(288, 474, (c, w, h) => {
        c.fillStyle = ['#174457', '#9f4137', '#c19a65'][i];
        c.fillRect(0, 0, w, h);
        c.save();
        c.translate(w * 0.54, h * 0.44);
        c.rotate(i * 0.217 - 0.52);
        c.strokeStyle = '#d4c8b0';
        c.lineWidth = 4;
        for (let j = 0; j < 18; j++) {
          c.beginPath();
          c.ellipse(0, 0, 88, 9 + j * 4.8, j * 0.193, 0, 2 * PI);
          c.stroke();
        }
        c.restore();
        c.fillStyle = '#232635';
        c.fillRect(0, h - 66, w, 66);
        for (let j = 0; j < 22; j++) {
          c.fillStyle = '#b3ada1';
          c.fillRect(74 + j * 7, h - 52, 1, r() * 32);
        }
      });
      poster.box(0, 0, 0.01, 0.398, 0.657, 0.016, 0x272b34);
      poster.put(new T.PlaneGeometry(0.38, 0.639), new T.MeshStandardMaterial({ map: canvas }), 0, 0, 0.02);
    }
    art(b.child(2.392, 1.609, -2.367, -PI / 2), 1.128, 0.771, 'study');
    heating(b.child(1.218, 0, -4.783));
    wastePaper(b.child(-1.627, 0, -3.893), 0.329);
    foldedCarton(b.child(-1.839, 0, -4.313, 0.123));
    paperBag(b.child(-1.873, 0, -3.644, 0.418));
    paperBag(b.child(0.578, 0, -3.978, -0.259));
    shoes(b.child(0.846, 0, -3.594, 0.416), 0xa94038);
    dresser(b.child(-2.196, 0, -0.926, PI / 2));
    b.box(-0.579, 0.011, -3.047, 1.857, 0.017, 1.454, b.tex('plaster', 0x41242b), 1.162);
    for (const x of [-1.434, 0.28]) b.box(x, 0.021, -3.047, 0.012, 0.002, 1.383, 0x8e6a56);
    b.cable(
      [
        [-0.919, 0.864, -4.259],
        [-0.616, 0.331, -4.457],
        [0.097, 0.057, -4.416],
        [0.598, 0.014, -4.482],
        [0.805, 0.096, -4.724],
      ],
      0.009,
      ink,
    );
    const outlet = b.child(0.953, 0.261, -4.785);
    for (let i = 0; i < 2; i++) outlet.box(0.113 * i, 0, 0.033, 0.089, 0.089, 0.022, cream);
    b.box(-0.197, 0.024, -2.446, 0.166, 0.006, 0.217, cream).rotation.y = 0.272;
    b.box(-0.211, 0.029, -2.426, 0.161, 0.002, 0.213, 0xad7957).rotation.y = 0.173;
  }
  if (style === 'study') {
    stationery(d.child(-0.298, 0.772, -0.112));
    pile(b, -1.014, 0.001, -3.581, 13);
    pile(b, -0.949, 0.001, -3.143, 8, 41);
    pile(b, -1.058, 0.001, -2.795, 5, 387);
    pile(b, 1.936, 0.001, -1.212, 12, 836);
    volume(b.child(-1.736, 0.681, -2.838, 0.313));
    wastePaper(b.child(1.336, 0, -3.752), 0.272);
    clock(b.child(1.186, 1.959, -4.794));
    art(b.child(-2.391, 1.669, -1.73, PI / 2), 0.696, 0.766, 'study');
    shoes(b.child(-0.889, 0, -2.037, -0.578), 0xb99272);
    dresser(b.child(2.143, 0, -0.643, -PI / 2));
    paperBag(b.child(1.582, 0, -0.762, 0.54));
  }
  if (style === 'evidence') {
    heating(b.child(-2.397, 0, -2.711, PI / 2));
    bikeWheel(b.child(-2.24, 0, -3.754, 0.5 * PI));
    headphones(b.child(1.019, 0.773, -4.322, 0.52));
    pile(b, 0.558, 0.001, -3.721, 9, 174);
    foldedCarton(b.child(-1.542, 0, -4.091, 0.291));
    foldedCarton(b.child(1.835, 0, -2.956, -0.174));
    clock(b.child(-1.666, 1.841, -4.782));
    art(b.child(1.476, 1.687, -4.78), 0.891, 0.493, 'patrol');
    shoes(b.child(-0.911, 0, -2.097, 1.38), 0x29474e);
    stationery(d.child(0.486, 0.77, -0.128));
    d.box(0.36, 0.774, 0.189, 0.41, 0.004, 0.244, 0x172b30);
  }
  if (style === 'patrol') {
    const mobile = d.child(0.353, 0.77, -0.109, 0.17);
    mobile.box(0, 0.034, 0, 0.129, 0.067, 0.106, ink);
    mobile.padded(0.01, 0.147, 0, 0.091, 0.229, 0.072, 0.014, 0x1c211f);
    mobile.box(0.01, 0.169, 0.037, 0.064, 0.044, 0.004, mobile.lit(0x668042));
    mobile.rod([-0.017, 0.238, 0], [-0.017, 0.453, 0], 0.008, ink);
    mobile.rod([0.037, 0.26, 0], [0.037, 0.284, 0], 0.013, ink);
    for (let j = 0; j < 5; j++) mobile.box(0.01, 0.083 + 0.013 * j, 0.039, 0.064, 0.006, 0.006, 0x515650);
    const list = b.child(-1.574, 1.837, -4.772);
    list.box(0, 0, 0, 1.635, 0.063, 0.054, 0x48473d);
    for (let j = 0; j < 8; j++) {
      const x = -0.709 + 0.201 * j;
      list.rod([x, 0, 0.021], [x, 0.05, 0.104], 0.008, 0x717564);
    }
    const vest = b.child(-1.376, 1.487, -4.687);
    vest.parent.rotation.z = -0.055;
    vest.cable(
      [
        [-0.221, 0.247, 0],
        [0, 0.409, 0],
        [0.221, 0.247, 0],
        [-0.221, 0.247, 0],
      ],
      0.013,
      0x987e46,
    );
    vest.padded(0, -0.052, 0, 0.462, 0.526, 0.08, 0.035, b.tex('plaster', 0x8ca529));
    for (const side of [-1, 1]) {
      vest.box(0.146 * side, 0.221, 0, 0.098, 0.25, 0.061, b.tex('plaster', 0xa3b840), 1.21);
      vest.box(0.114 * side, 0.017, 0.048, 0.046, 0.423, 0.016, 0xb8c4ab);
      vest.box(0.121 * side, -0.22, 0.051, 0.153, 0.126, 0.012, 0x44493c);
    }
    vest.box(0, -0.077, 0.054, 0.422, 0.061, 0.014, 0xb9ba9d);
    clock(b.child(-1.461, 2.27, -4.781));
    art(b.child(2.388, 1.943, -3.447, -PI / 2), 0.537, 0.627, 'patrol');
    stationery(d.child(0.453, 0.77, -0.196));
    shoes(b.child(-1.393, 0, -3.12, 0.495), 0x312925, true);
    shoes(b.child(-1.134, 0, -2.134, 1.061), 0x3a3935);
    wastePaper(b.child(1.893, 0, -1.881), 0.315);
    foldedCarton(b.child(0.759, 0, -4.134, 0.326));
    for (let i = 0; i < 3; i++) {
      b.box(-0.604, 0.746 + 0.075 * i, -4.114, 0.418, 0.077, 0.69, b.tex('plaster', 0x556953), 1.3);
      b.rod([-0.821, 0.746 + 0.075 * i, -3.774], [-0.387, 0.746 + 0.075 * i, -3.774], 0.037, 0x495b43);
    }
    cup(b, -1.932, 0.941, -1.604, cream);
    b.rod([0.321, 2.695, -2.053], [0.321, 2.191, -2.053], 0.009, 0x1a2524);
    b.pole(0.321, 2.108, -2.053, 0.048, 0.171, 0x38483d, 0.235);
    b.pole(0.321, 2.021, -2.053, 0.231, 0.009, b.lit(0xffce8c));
    b.point(0.321, 1.919, -2.053, 0xffbd76, 1.975, 3);
  }
}
