// Glory's independent 18-door floor. Each local opening faces +Z into the corridor.
import * as T from 'three';
import { batch, painted, random } from './build.js';
import { WASHROOM as W } from './washroom.mjs';

const H = 2.72,
  side = 1.5,
  PI = Math.PI;
const brass = 0xc4a46d,
  dark = 0x221e19;
const doorPaint = [0x777d72, 0x966245, 0x706c61, 0xa29580, 0x827964, 0x8e9d90];

function wall(b, x, width) {
  const { box, tex } = b;
  box(x, 0.568, -0.069, width, 1.136, 0.138, tex('dado', 0xd8e0d7), 0.43);
  box(x, 1.926, -0.069, width, H - 1.132, 0.138, tex('hallway', 0xbfbfbb), 0.49);
  box(x, 1.132, 0.002, width, 0.015, 0.007, 0x3c5447);
  box(x, 0.044, 0.008, width, 0.088, 0.017, tex('wood', 0x93847b), 0.86);
}

function opening(b, x, sign) {
  const { box, tex } = b;
  // The centre flat has a short vestibule. Its rear partition blocks the direct
  // view between the inlets but leaves the cross walk clear behind it.
  const hidden = sign > 0 && x === (W.left + W.right) / 2;
  const beside = sign > 0 && (x === W.left - 2 || x === W.right + 2);
  const span = hidden || beside ? 2 - W.width / 2 - 0.063 : 1.68;
  const depth = hidden ? W.corner - W.wall - 0.146 : 3.68;
  for (const sx of [-1, 1]) {
    const margin = x - sx * 2;
    const cut = sign > 0 && (margin === W.left || margin === W.right);
    const width = 1.5 - (cut ? W.width / 2 : 0);
    wall(b, sx * (0.5 + width * 0.5), width);
  }
  box(0, 2.404, -0.069, 1, 0.632, 0.138, tex('hallway', 0xbfbfbb), 0.49);
  const jamb = tex('wood', 0xc4b297);
  const interior = depth - 0.139;
  const centreZ = -depth + interior * 0.5;
  for (const sx of [-1, 1]) {
    box(sx * 0.51, 1.068, -0.039, 0.069, 2.136, 0.201, jamb, 0.64);
    box(sx * 0.528, 1.068, 0.055, 0.084, 2.136, 0.025, jamb, 0.59);
    box(sx * 0.485, 1.043, 0.024, 0.022, 2.086, 0.061, dark);
    box(sx * span, 1.15, centreZ, 0.1, 2.3, interior, 0x2b2724);
  }
  box(0, 2.119, -0.035, 1.144, 0.076, 0.2, jamb, 0.66);
  box(0, 0.01, -0.027, 1.014, 0.019, 0.207, 0x38332f);
  box(0, 1.14, -depth, span * 2, 2.28, 0.1, 0x272326);
  box(0, -0.034, -depth * 0.5, span * 2, 0.068, depth, tex('parquet', 0x846b5b), 0.49);
  box(0, 2.25, centreZ, span * 2, 0.1, interior, 0x2a2a29);
  if (!hidden) {
    box(-0.681, 0.402, -2.011, 1.029, 0.804, 1.669, 0x50403a);
    box(-0.672, 0.834, -2.146, 0.983, 0.112, 1.416, 0x565857);
  }
}

function door(b, n) {
  const { box, tex, rod, polish } = b;
  const paint = tex('plaster', doorPaint[n % doorPaint.length]);
  paint.color.multiplyScalar(1.47);
  const edges = tex('wood', 0xcdc2a2);
  box(0.473, 1.043, 0, 0.94, 2.044, 0.042, paint, 0.67);
  for (const x of [0.045, 0.901]) box(x, 1.044, 0.024, 0.071, 2.024, 0.009, edges, 0.72);
  for (const y of [0.072, 0.814, 2.016]) box(0.473, y, 0.024, 0.786, 0.072, 0.011, edges, 0.79);
  for (const [y, h] of [
    [0.448, 0.587],
    [1.414, 1.022],
  ]) {
    box(0.473, y, 0.025, 0.721, h, 0.012, edges, 0.78);
    box(0.473, y, 0.034, 0.701, h - 0.026, 0.008, paint, 0.66);
  }
  // Worn kick plate, turned brass handle, escutcheon and peephole.
  const trim = polish(brass);
  box(0.467, 0.136, 0.045, 0.739, 0.092, 0.012, 0x473532);
  box(0.856, 0.995, 0.052, 0.084, 0.239, 0.018, polish(0x695749));
  rod([0.856, 1.024, 0.057], [0.856, 1.024, 0.108], 0.025, trim);
  rod([0.716, 1.024, 0.106], [0.863, 1.024, 0.106], 0.016, trim);
  rod([0.856, 0.931, 0.055], [0.856, 0.931, 0.068], 0.016, trim);
  box(0.856, 0.93, 0.071, 0.003, 0.016, 0.003, 0x141419);
  rod([0.473, 1.51, 0.043], [0.473, 1.51, 0.061], 0.021, trim);
  rod([0.473, 1.51, 0.06], [0.473, 1.51, 0.065], 0.015, 0x07080b);
  batch(b.parent);
}

function enamel() {
  return painted(384, 172, (c, w, h) => {
    c.fillStyle = '#162c3f';
    c.fillRect(0, 0, w, h);
    c.lineWidth = 5;
    c.strokeStyle = '#d5ceba';
    c.strokeRect(9, 9, w - 18, h - 18);
    for (const x of [22, w - 22])
      for (const y of [23, h - 23]) {
        c.fillStyle = '#876654';
        c.beginPath();
        c.arc(x, y, 6, 0, 2 * PI);
        c.fill();
        c.fillStyle = '#4a322a';
        c.fillRect(x - 4, y - 1, 8, 2);
      }
  });
}
function numberTile(b, x, y, z, w, h, tilt = 0) {
  const map = enamel();
  const mat = new T.MeshStandardMaterial({ map, roughness: 0.56 });
  const plate = b.put(new T.PlaneGeometry(w, h), mat, x, y, z);
  plate.userData.live = true;
  plate.rotation.z = tilt;
  const canvas = map.image;
  const ctx = canvas.getContext('2d');
  return (value) => {
    plate.name = 'number-' + value;
    ctx.fillStyle = '#162c3f';
    ctx.fillRect(36, 14, 312, 144);
    ctx.font = 'bold 148px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e4dcc2';
    ctx.fillText(value, 192, 94, 310);
    const r = random(value);
    for (let i = 0; i < 1680; i++) {
      ctx.fillStyle = 'rgba(26,15,11,' + (0.08 + r() * 0.45) + ')';
      ctx.fillRect(36 + r() * 311, 16 + r() * 136, 1 + r() * 3, 1 + r() * 2);
    }
    map.needsUpdate = true;
  };
}

export function corridor(b, live) {
  const { box, tex, rod } = b;
  const panels = [],
    numbers = [],
    bulbs = [];
  // The doorway remains animated even while the other walls share a static batch.
  const floor = tex('damp');
  floor.color.multiplyScalar(3.52);
  floor.metalness = 0.055;
  floor.roughness = 0.91;
  box(0, -0.047, 0, 36, 0.094, 3, floor, 0.47);
  box(0, H + 0.051, 0, 36, 0.102, 3, tex('hallway', 0xbbb5ae), 0.48);
  for (const sign of [-1, 1]) {
    const z = sign * side,
      yaw = sign < 0 ? 0 : PI;
    for (const y of [2.315, 2.365])
      rod([-18, y, z - sign * 0.068], [18, y, z - sign * 0.068], 0.019, tex('metal'));
    rod([-18, 2.564, z - sign * 0.167], [18, 2.564, z - sign * 0.167], 0.064, 0x4d4f48);
    for (let j = 0; j < 9; j++) {
      const x = -16 + j * 4;
      const n = j + (sign < 0 ? 1 : 10);
      const unit = b.child(x, 0, z, yaw);
      opening(unit, x, sign);
      const panel = live.child(x, 0, z, yaw).child(-0.473, 0, -0.071);
      panel.parent.name = 'swing-' + n;
      door(panel, n);
      numbers[n] = numberTile(panel, 0.473, 1.777, 0.046, 0.354, 0.159, n % 4 === 2 ? 0.041 : 0);
      panels[n] = panel.parent;
      const bend = (n % 3) * 0.147;
      unit.cable(
        [
          [-2, 2.308, 0.126],
          [-0.2, 2.283 - bend, 0.191],
          [1.981, 2.308, 0.109],
        ],
        0.008,
        0x131211,
      );
      unit.box(1.11, 2.347, 0.05, 0.05, 0.127, 0.069, 0x403d35);
      unit.rod([1.112, 2.563, 0.079], [1.112, 2.563, 0.189], 0.081, 0x545953);
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = i * 4 - 16;
    box(x, 2.682, 0, 0.177, 0.07, 0.191, 0x232522);
    rod([x, 2.672, 0], [x, 2.551, 0], 0.017, 0x232523);
    b.pole(x, 2.523, 0, 0.04, 0.105, 0x475a56, 0.171, 24);
    const bulb = live.oval(x, 2.47, 0, 0.106, 0.14, 0.106, live.lit(0x494640));
    const halo = live.child(x, 2.423, 0);
    halo.glow(0, 0, 0, 1.47, 1.04, 0xffb05f, 0.32);
    bulbs.push({ bulb, halo: halo.parent });
  }
  return { panels, numbers, bulbs };
}

export function stairs(b) {
  const concrete = b.tex('concrete', 0xbfc4bb);
  const metal = b.tex('metal', 0xa49386);
  const floors = [];
  for (const s of [-1, 1]) {
    // Local +Z points out of the main passage, the upper and lower flights run side by side.
    const t = b.child(18 * s, 0, 0, (s * PI) / 2);
    t.box(0, -0.056, 0.488, 3.18, 0.112, 1.006, concrete, 0.47);
    t.box(0, 3.72, 2.424, 3.25, 0.11, 4.91, concrete, 0.37);
    for (const sign of [-1, 1]) {
      t.box(1.544 * sign, 1.01, 2.43, 0.088, 5.41, 4.85, b.tex('hallway'), 0.47);
      for (let i = 0; i < 9; i++) {
        const h = sign * (i + 1) * 0.161,
          z = i * 0.273 + 1.134;
        t.box(0.739 * sign, h - 0.092, z, 1.448, 0.184, 0.288, concrete, 0.82);
        t.box(0.739 * sign, h + 0.003, z - 0.119, 1.438, 0.008, 0.028, b.tex('metal'), 0.88);
        t.rod([0.058 * sign, h, z], [0.058 * sign, h + 0.879, z], 0.016, metal);
      }
      t.rod([0.058 * sign, 0.883, 0.863], [0.058 * sign, 0.88 + sign * 1.458, 3.313], 0.035, 0x6e4737);
      t.box(0.74 * sign, 1.449 * sign - 0.06, 4.075, 1.462, 0.12, 1.278, concrete, 0.42);
    }
    t.box(0, 0.643, 4.792, 3.11, 6, 0.139, b.tex('hallway'), 0.41);
    t.box(0, 1.367, 4.687, 1.676, 2.174, 0.088, b.lit(0x263846));
    for (let i = 0; i <= 6; i++) t.box((i - 3) * 0.271, 1.362, 4.626, 0.021, 2.166, 0.037, dark);
    for (const y of [0.294, 1.38, 2.43]) t.box(0, y, 4.628, 1.68, 0.035, 0.045, dark);
    t.point(-0.635, 1.643, 2.817, 0x7299b2, 5.2, 6);
    const face = b.child(s * 17.8, 0, 1.493, PI);
    floors.push(numberTile(face, 0.217, 1.545, 0.014, 0.338, 0.152));
  }
  return floors;
}

function meter(b) {
  const grey = b.tex('metal', 0x96a798);
  b.box(0, 1.68, 0.072, 0.61, 0.782, 0.144, grey, 0.88);
  for (const x of [-0.129, 0.129]) {
    b.rod([x, 2.071, 0.08], [x, 2.366, 0.08], 0.022, grey);
    for (const y of [1.539, 1.83]) {
      b.box(x, y, 0.151, 0.207, 0.247, 0.017, dark);
      b.box(x, y + 0.034, 0.168, 0.152, 0.121, 0.023, 0x939589);
      b.box(x, y + 0.052, 0.183, 0.111, 0.027, 0.007, 0x101719);
      b.box(x, y - 0.02, 0.183, 0.051, 0.029, 0.007, 0x354633);
    }
  }
}

function crackedPlaque(b) {
  b.box(0, 1.528, 0.012, 0.302, 0.435, 0.012, 0xefdfbd);
  for (let i = 0; i < 5; i++)
    b.box(-0.012, 1.623 - i * 0.035, 0.019, 0.221 - 0.028 * (i % 2), 0.005, 0.002, 0x837467);
  b.box(0, 1.657, 0.019, 0.161, 0.014, 0.002, 0xab3731);
  b.ring(0.069, 1.389, 0.021, 0.047, 0.004, 0xbc3929);
  for (const x of [-0.126, 0.126]) b.box(x, 1.746, 0.023, 0.085, 0.028, 0.005, 0xbca277).rotation.z = x * 3;
}

function fireHose(b) {
  const frame = b.tex('door');
  b.box(0, 1.154, 0.099, 0.763, 1.026, 0.198, frame);
  b.box(0, 1.15, 0.203, 0.674, 0.934, 0.02, 0x1a1715);
  for (let k = 0; k < 5; k++) b.ring(-0.044, 1.294, 0.227, 0.24 - k * 0.037, 0.018, 0xb9a984);
  b.rod([-0.189, 0.752, 0.242], [-0.189, 0.925, 0.242], 0.051, 0x824130);
  b.ring(-0.189, 0.979, 0.237, 0.073, 0.011, 0xad4a32);
  for (let x of [-0.294, 0.294]) b.box(x, 1.148, 0.25, 0.041, 0.903, 0.049, frame);
  b.box(0.149, 1.153, 0.25, 0.017, 0.907, 0.041, frame);
  b.rod([-0.098, 0.041, 0.116], [-0.098, 0.639, 0.116], 0.074, frame);
  b.rod([-0.098, 1.66, 0.116], [-0.098, 2.603, 0.116], 0.074, frame);
}

function parcels(b) {
  const boxes = [
    [0, 0.186, 0.186, 0.598, 0.374, 0.367],
    [-0.093, 0.467, 0.114, 0.351, 0.191, 0.239],
    [0.492, 0.099, 0.15, 0.345, 0.195, 0.298],
  ];
  for (const [x, y, z, w, h, d] of boxes) {
    b.box(x, y, z, w, h, d, b.tex('plaster', 0xc5996f), 0.86);
    b.box(x, y, z, w * 0.11, h + 0.002, d + 0.003, 0xb19965);
    b.box(x + 0.066, y + 0.027, z + d / 2 + 0.002, 0.091, 0.054, 0.002, 0xdfd9b5);
  }
}

function mailboxDoor(b, color) {
  b.box(0, 0, 0, 0.361, 0.265, 0.023, color, 0.9);
  b.box(0, 0.062, 0.014, 0.269, 0.023, 0.011, 0x101416);
  b.box(0, 0.079, 0.026, 0.283, 0.008, 0.029, color);
  b.box(-0.077, -0.038, 0.016, 0.134, 0.055, 0.009, 0xbda875);
  b.rod([0.115, -0.061, 0.021], [0.115, -0.061, 0.036], 0.018, brass);
  b.box(0.115, -0.061, 0.037, 0.003, 0.016, 0.002, 0x11141c);
}

function mailSlots(b) {
  const paint = b.tex('metal');
  b.box(0, 1.418, 0.018, 2.39, 1.239, 0.024, paint, 0.88);
  for (const x of [-1.172, 1.172]) b.box(x, 1.418, 0.089, 0.045, 1.227, 0.146, paint);
  for (const y of [0.823, 2.016]) b.box(0, y, 0.089, 2.35, 0.046, 0.146, paint, 0.81);
  for (let i = 0; i < 24; i++) {
    const x = -0.945 + (i % 6) * 0.379,
      y = 0.992 + Math.floor(i / 6) * 0.284;
    b.box(x, y - 0.142, 0.087, 0.38, 0.018, 0.124, paint);
    b.box(x - 0.19, y, 0.087, 0.016, 0.284, 0.124, paint);
    if (i === 9) {
      b.box(x, y, 0.032, 0.362, 0.264, 0.004, 0x14130e);
      b.rod([x, y + 0.061, 0.042], [x, y + 0.061, 0.096], 0.005, brass);
      b.ring(x, y + 0.036, 0.086, 0.029, 0.004, b.polish(brass));
      b.box(x, y - 0.034, 0.087, 0.014, 0.092, 0.006, b.polish(brass));
      b.box(x + 0.012, y - 0.066, 0.087, 0.028, 0.018, 0.008, b.polish(brass));
    } else {
      mailboxDoor(b.child(x, y, 0.148), paint);
    }
  }
}

function keyPanel(b) {
  b.box(0, 0, 0.062, 0.246, 0.415, 0.124, b.tex('metal'));
  b.box(0, 0, 0.126, 0.222, 0.381, 0.018, 0x373b37);
  b.box(0, 0.142, 0.137, 0.181, 0.043, 0.021, 0x101815);
  for (let j = 0; j < 4; j++) b.box(0.024 * (j - 1.5), 0.139, 0.149, 0.012, 0.004, 0.003, 0x698e75);
  for (let i = 0; i < 5; i++) b.box(-0.081 + i * 0.006, 0.136, 0.151, 0.003, 0.024, 0.005, 0x151816);
  const digits = painted(192, 256, (c, w, h) => {
    c.fillStyle = '#252b27';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) {
      const x = (i % 3) * 64 + 32,
        y = Math.floor(i / 3) * 64 + 32;
      c.fillStyle = '#a69574';
      c.fillRect(x - 28, y - 28, 56, 56);
      c.fillStyle = '#161c1a';
      c.font = 'bold 33px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(i < 9 ? String(i + 1) : i === 10 ? '0' : '', x, y);
    }
  });
  const face = b.put(
    new T.PlaneGeometry(0.188, 0.259),
    new T.MeshStandardMaterial({ map: digits }),
    0,
    -0.033,
    0.141,
  );
  face.name = 'floor-one-keypad';
}

// Contact positions are returned in world space so a moving hand can follow the lock.
export function controls(env) {
  const hardware = env.child(0, 0, 0);
  const hinge = hardware.child(-1.988, 1.276, -1.352);
  mailboxDoor(hinge.child(0.18, 0, 0), hinge.tex('metal'));
  batch(hinge.parent);
  const key = hardware.box(-6, 1.32, -1.355, 0.051, 0.055, 0.005, hardware.lit(0xffc975));
  key.material.transparent = true;
  key.material.opacity = 0.48;
  key.visible = false;
  function setMailbox(open) {
    hinge.parent.rotation.y = -1.267 * T.MathUtils.clamp(open, 0, 1);
  }
  function mailGrip() {
    return hinge.parent.localToWorld(new T.Vector3(0.295, -0.061, 0.038));
  }
  function setKeypad(index) {
    key.visible = index >= 0 && index <= 9;
    if (!key.visible) return;
    const i = index === 0 ? 10 : index - 1;
    key.position.x = -6 + (((i % 3) - 1) * 0.188) / 3;
    key.position.y = 1.32 - 0.033 + ((1.5 - Math.floor(i / 3)) * 0.259) / 4;
  }
  return { root: hardware.parent, setMailbox, mailGrip, setKeypad };
}

export function fittings(b, floor) {
  const rng = random(floor * 932543);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const x = -14 + j * 4;
      const mount = b.child(x, 0, side * 1.5, side > 0 ? PI : 0);
      if (side < 0 && x === -2 && floor === 1) mailSlots(mount);
      else if (side < 0 && x === -6 && floor === 1) keyPanel(mount.child(0, 1.32, 0));
      else if (side > 0 && (x === W.left || x === W.right)) continue;
      else if (side > 0 && j === floor) fireHose(mount);
      else if (side < 0 && j === (floor + 1) % 8) meter(mount);
      else if (rng() < 0.26) {
        parcels(mount);
        if (j % 2) crackedPlaque(mount);
      } else {
        for (let i = 0; i < 2; i++) {
          const x = i * 0.168;
          const rust = mount.tex('metal', 0xbeb691);
          mount.rod([x, 0, 0.078], [x, 2.571, 0.078], i ? 0.038 : 0.058, rust);
          for (const y of [0.328, 2.063])
            mount.rod([x, y - 0.02, 0.078], [x, y + 0.02, 0.078], i ? 0.047 : 0.069, 0x646651);
        }
      }
    }
  }
  batch(b.parent);
}
