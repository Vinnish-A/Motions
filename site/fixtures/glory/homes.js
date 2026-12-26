import * as T from 'three';
import { decorate, desktop } from './dressing.js';
import { random } from './build.js';
import {
  bench,
  books,
  cabinet,
  chair,
  cup,
  keyboard,
  monitor,
  pile,
  taskLamp,
  shelves,
  bed,
  volume,
} from './furniture.js';
import { windowWall } from './flat.js';

const PI = Math.PI;
const black = 0x10141a;
const amber = 0xf4b96c;

export const homes = {
  newcomer: {
    exteriorOnly: true,
    wall: 0xd4dbbc,
    rug: 0xa8a17c,
    door: 'door',
    doorColor: 0x979695,
    hardware: 0xb9ba9d,
    trim: 0x938c78,
    hallGlow: 0xd6dfbc,
  },
  cheese: {
    style: 'game',
    floor: 'parquet',
    wall: 0xb7bdd2,
    curtain: 0x60344d,
    rug: 0xf07e86,
    door: 'door',
    doorColor: 0xffd4ba,
    hardware: 0xeab579,
    trim: 0xae7261,
    hallGlow: 0xffbd74,
    desk: [-0.55, 0, -4.14],
    window: [1.22, 0, -4.77],
    chairYaw: 0.44,
    key: 0x989cf9,
    fill: 0xed5881,
  },
  xiaoman: {
    style: 'study',
    floor: 'parquet',
    wall: 0xf3e3cf,
    curtain: 0xdaa395,
    rug: 0xe9ce85,
    door: 'parquet',
    doorColor: 0xd5c699,
    split: true,
    hardware: 0xb8a690,
    trim: 0xe3c684,
    hallGlow: 0xffe3bc,
    desk: [0.34, 0, -4.08],
    window: [-0.47, 0, -4.77],
    chairYaw: -0.19,
    key: 0xffb278,
    fill: 0xe08651,
  },
  27: {
    style: 'evidence',
    floor: 'tile',
    wall: 0xb3c1bb,
    blinds: true,
    rug: 0x83a3bf,
    door: 'metal',
    doorColor: 0x73878e,
    hardware: 0xade3e8,
    trim: 0x718883,
    hallGlow: 0x8cd8fd,
    desk: [-0.48, 0, -4.33],
    window: [-2.372, 0, -2.75, PI / 2],
    chairYaw: 0.17,
    key: 0x79adf1,
    fill: 0x83c5ee,
  },
  night: {
    style: 'patrol',
    floor: 'tile',
    wall: 0xc4c3aa,
    blinds: true,
    rug: 0x959090,
    door: 'metal',
    doorColor: 0xad8657,
    split: true,
    hardware: 0xe4b487,
    trim: 0x777363,
    hallGlow: 0xbce7bb,
    hasChain: true,
    desk: [2.014, 0, -3.062, -PI / 2],
    window: [0.31, 0, -4.77],
    chairYaw: -0.18,
    key: 0xb7d1ad,
    fill: 0xe99558,
  },
};

function takeout(b) {
  // Old empty boxes. Tonight's order is still downstairs.
  for (let i = 0; i < 3; i++) {
    const x = -0.02 * i,
      y = i * 0.059,
      z = 0.018 * i;
    b.box(x, y + 0.029, z, 0.204, 0.052, 0.154, 0xb78b5c).rotation.y = i * 0.19;
    b.box(x, y + 0.057, z, 0.21, 0.009, 0.161, 0xdbb88f).rotation.y = i * 0.19;
  }
  for (let x of [0, 0.013]) b.rod([-0.106 + x, 0.183, -0.011], [0.057 + x, 0.184, 0.091], 0.003, 0xc49e5c);
}

function can(b, x, y, z, color) {
  const cap = b.polish(0xb7b5b9);
  b.pole(x, y + 0.068, z, 0.032, 0.127, color);
  b.pole(x, y + 0.133, z, 0.028, 0.009, cap, 0.032);
  b.pole(x, y + 0.003, z, 0.032, 0.006, cap, 0.029);
  b.ring(x, y + 0.138, z, 0.027, 0.0015, cap).rotation.x = PI / 2;
  b.oval(x, y + 0.138, z + 0.012, 0.015, 0.001, 0.011, black);
  for (const h of [0.074, 0.081]) b.pole(x, y + h, z, 0.0326, 0.003, 0xd9d1c0);
  b.shade(x, y, z, 0.12, 0.12);
}

function cheese(b, d) {
  d.box(0.674, 0.998, -0.086, 0.258, 0.433, 0.48, 0x28242f);
  d.box(0.674, 0.998, 0.156, 0.248, 0.421, 0.013, 0x090912);
  for (const y of [0.866, 0.996, 1.126]) {
    const glow = y < 1 ? 0x5dc7fc : 0xfd4c87;
    d.ring(0.674, y, 0.164, 0.055, 0.0039, d.lit(glow));
    d.glow(0.674, y, 0.17, 0.178, 0.178, glow, 0.21);
    d.pole(0.674, y, 0.166, 0.017, 0.007, 0x2c303b).rotation.x = PI / 2;
  }
  d.point(0.724, 1.08, 0.252, 0xd02a8e, 0.41, 1.52);
  for (const dx of [-0.432, 0.419]) {
    d.box(dx, 0.89, -0.128, 0.127, 0.241, 0.181, black);
    for (let i = 0; i < 2; i++) {
      const y = 0.851 + i * 0.11,
        r = 0.045 - i * 0.015;
      d.pole(dx, y, -0.036, r, 0.012, 0x424644).rotation.x = PI / 2;
      d.pole(dx, y, -0.023, r * 0.41, 0.021, black).rotation.x = PI / 2;
    }
  }
  d.box(0, 0.794, -0.333, 1.72, 0.052, 0.01, 0x25252a);
  d.box(0, 0.809, -0.326, 1.72, 0.011, 0.012, d.lit(0xc35179));
  d.point(-0.285, 1.073, -0.47, 0xfe2c69, 1.22, 2.32);
  d.point(-0.35, 1.136, 0.205, 0x39b9ff, 1.55, 2.73);
  takeout(d.child(-0.682, 0.772, 0.03, -0.43));
  can(d, 0.553, 0.773, 0.256, 0xc33321);
  can(d, -0.332, 0.773, 0.254, 0x498b7f);
  const couch = b.child(1.856, 0, -2.069, -PI / 2);
  const cloth = b.tex('textile', 0xbfaabc);
  couch.box(0, 0.222, 0, 2.181, 0.246, 0.868, cloth, 1.1);
  couch.padded(0, 0.599, -0.32, 2.101, 0.632, 0.206, 0.051, cloth).rotation.x = -0.12;
  for (const s of [-1, 1]) {
    couch.padded(0.448 * s, 0.397, 0.107, 0.876, 0.167, 0.669, 0.041, cloth);
    couch.padded(0.992 * s, 0.469, 0, 0.198, 0.464, 0.843, 0.056, cloth);
  }
  couch
    .padded(0.533, 0.687, -0.05, 0.451, 0.391, 0.159, 0.064, b.tex('plaster', 0xa5553e))
    .rotation.set(-0.23, 0.234, 0.23);
  couch
    .padded(-0.672, 0.648, -0.012, 0.424, 0.347, 0.171, 0.079, b.tex('plaster', 0xad9577))
    .rotation.set(-0.457, -0.263, 0.347);
  couch.shade(0, 0, 0, 3.26, 1.55);
  const table = b.child(0.927, 0, -2.01, -PI / 2);
  table.box(0, 0.418, 0, 1.159, 0.042, 0.58, b.tex('wood'), 0.88);
  for (const x of [-0.507, 0.507]) for (const z of [-0.247, 0.247]) table.box(x, 0.2, z, 0.034, 0.4, 0.034, black);
  table.shade(0, 0, 0, 1.772, 1.18);
  can(table, -0.34, 0.44, 0.039, 0xc84231);
  can(table, 0.35, 0.44, -0.142, 0x345973);
  takeout(table.child(0.067, 0.44, -0.039, 0.424));
  b.box(1.197, 0.004, -2.113, 1.509, 0.008, 2.357, b.tex('plaster', 0x8b473c), 1.1);
  for (let j = 0; j < 5; j++) b.box(0.51 + j * 0.015, 0.009, -2.113, 0.007, 0.002, 2.317, 0xb59b6c);
  const tv = b.child(-2.236, 0, -2.659, PI / 2);
  cabinet(tv, 1.969, 0.534, 0.301, 3, tv.tex('wood'));
  tv.box(0, 1.315, -0.061, 1.573, 0.875, 0.064, black);
  tv.box(0, 1.315, -0.024, 1.545, 0.845, 0.019, b.polish(0x182334));
  b.key([1.289, 2.06, -1.18], [1.65, 0.4, -2.003], 0xffa668, 5.21, 0.97, 3.52);
  b.rod([1.661, 2.7, -1.704], [1.661, 2.431, -1.704], 0.011, black);
  b.pole(1.661, 2.461, -1.704, 0.192, 0.313, 0x8e3a35, 0.246);
  b.pole(1.661, 2.301, -1.704, 0.244, 0.014, b.lit(0xffd194));
}

function plant(b, h) {
  const r = random(92);
  b.pole(0, h * 0.121, 0, 0.114 * h, 0.242 * h, 0xa5654b, 0.079 * h);
  b.pole(0, h * 0.243, 0, 0.121 * h, 0.04 * h, 0xc8825a);
  b.pole(0, h * 0.264, 0, 0.108 * h, 0.006, 0x352521);
  for (let i = 0; i < 12; i++) {
    const y = h * (0.48 + 0.416 * r()),
      a = i * 2.39,
      x = h * 0.2 * Math.cos(a),
      z = h * 0.2 * Math.sin(a);
    b.rod([0, h * 0.264, 0], [x, y, z], 0.004, 0x395832);
    const leaf = b.oval(x, y, z, h * 0.078, h * 0.228, h * 0.032, i % 2 ? 0x456e35 : 0x477d56);
    leaf.rotation.set(0, -a, -0.83);
  }
  b.shade(0, 0, 0, 0.438 * h, 0.438 * h);
}

function study(b, d) {
  bed(b.child(-1.725, 0, -3.156), 0xc68782, 0x996241);
  const pale = 0xd7c29c;
  shelves(b.child(1.873, 0, -4.579), 0.861, 2.224, 6, pale);
  const bookwall = b.child(2.127, 0, -2.71, -PI / 2);
  shelves(bookwall, 1.86, 1.589, 4, pale);
  plant(bookwall.child(-0.623, 1.604, 0), 0.694);
  pile(bookwall, 0.222, 1.606, 0, 7);
  b.box(-0.527, 0.005, -2.511, 1.243, 0.01, 1.929, b.tex('plaster', 0xc89274), 1.3);
  for (const x of [-1.097, 0.035]) b.box(x, 0.011, -2.511, 0.016, 0.002, 1.929, 0xefd6b5);
  for (const z of [-3.362, -1.651]) b.box(-0.527, 0.011, z, 1.243, 0.002, 0.029, 0xefd6b5);
  taskLamp(d.child(-0.696, 0.77, -0.14), 'study');
  volume(d.child(-0.449, 0.771, 0.161, -0.114));
  pile(d, 0.674, 0.773, -0.088, 9);
  pile(d, 0.671, 0.772, 0.206, 4, 56);
  cup(d, 0.438, 0.771, 0.103, 0xaa8174);
  plant(b.child(-1.86, 0, -1.51), 1.415);
  const wall = b.child(-2.395, 1.75, -3.1, PI / 2);
  wall.box(0, 0, 0.046, 1.397, 0.826, 0.045, 0xc19769);
  wall.box(0, 0, 0.073, 1.338, 0.761, 0.014, 0x99774c);
  const r = random(244);
  for (let i = 0; i < 13; i++) {
    const x = -0.559 + (i % 5) * 0.268 + 0.045 * r(),
      y = 0.217 - Math.floor(i / 5) * 0.223;
    wall.box(x, y, 0.084, 0.173, 0.15 + r() * 0.097, 0.002, i % 3 ? 0xe1dfcf : 0xde8664).rotation.z =
      0.25 * (r() - 0.5);
    wall.oval(x, y + 0.069, 0.092, 0.016, 0.016, 0.016, 0xb95735);
  }
  const s = d.child(0.293, 0.777, 0.192, -0.276);
  s.box(0.094, 0, 0, 0.078, 0.011, 0.144, 0x313438);
  s.box(0.094, 0.006, 0, 0.069, 0.002, 0.132, s.lit(0x44536b));
  d.point(-0.471, 1.423, -0.071, amber, 0.775, 2.45);
}

function evidence(b, d, stills) {
  // His roommate's desk is still made up on the other side.
  bed(b.child(1.714, 0, -1.644), 0x687981, 0x303934);
  bed(b.child(-1.735, 0, -1.468), 0x486282, 0x324f55);
  const spare = b.child(1.478, 0, -4.354);
  bench(spare, 1.487, 0.682, 0xa18864, 0x4e555a);
  monitor(spare.child(0.011, 0.77, -0.067), 0.48);
  books(spare, 0.41, 0.77, -0.102, 0.302);
  chair(spare.child(0.136, 0, 0.64, -0.147), 'evidence');
  const wall = b.child(-0.403, 1.867, -4.758);
  wall.box(0, 0, 0.005, 1.72, 0.852, 0.035, 0x394545);
  wall.box(0, 0, 0.028, 1.676, 0.817, 0.019, b.tex('wood', 0xd9d9b2));
  // Similar frames placed in pairs; the shots themselves carry no narrative clues.
  for (let i = 0; i < 8; i++) {
    const x = -0.594 + (i % 4) * 0.397,
      y = 0.176 - Math.floor(i / 4) * 0.351;
    const sheet = wall.child(x, y, 0.042);
    sheet.parent.rotation.z = 0.027 * Math.sin(i * 42);
    sheet.box(0, 0, 0, 0.354, 0.271, 0.005, 0xd0d5ca);
    const print = new T.MeshStandardMaterial({ map: stills[i % 4], color: 0xfffce8, roughness: 0.86 });
    sheet.put(new T.PlaneGeometry(0.315, 0.183), print, 0, 0.018, 0.004);
    sheet.box(0, 0.131, 0.008, 0.087, 0.021, 0.005, 0xb3a788);
  }
  pile(d, -0.725, 0.771, 0.119, 6, 73);
  cup(d, 0.653, 0.771, 0.203, 0x6a8179);
  taskLamp(d.child(-0.641, 0.771, -0.209), 'evidence');
  d.point(0.312, 1.265, 0.039, 0x98e5ff, 1.297, 3.113);
  const shelf = b.child(2.179, 0, -3.393, -PI / 2);
  shelves(shelf, 0.789, 2.022, 5, 0x565d5a);
  b.rod([0, 2.56, -4.68], [1.58, 2.56, -4.68], 0.027, b.lit(0xa2d8df));
  b.glow(0.79, 2.56, -4.657, 1.926, 0.31, 0xa2d8df, 0.211);
}

function patrol(b, d) {
  const metal = b.tex('metal', 0x96a69e);
  for (let i = 0; i < 3; i++) {
    const unit = b.child(-2.089, 0, -4.27 + i * 0.607, PI / 2);
    unit.box(0, 0.928, 0, 0.591, 1.856, 0.492, metal, 0.83);
    unit.box(0, 0.943, 0.255, 0.527, 1.752, 0.031, 0x2f433c);
    unit.box(0, 0.943, 0.268, 0.516, 1.742, 0.019, metal, 0.88);
    for (let n = 0; n < 5; n++) {
      for (const section of [0.294, 1.538]) unit.box(0, section + n * 0.035, 0.281, 0.293, 0.016, 0.013, 0x2e4040);
    }
    unit.box(0.157, 1.02, 0.293, 0.05, 0.17, 0.044, 0x262321);
    unit.box(0, 1.404, 0.291, 0.176, 0.079, 0.025, 0xc1b8a1);
    unit.shade(0, 0, 0, 1.152, 1.181);
  }
  const rack = b.child(-2.376, 1.67, -1.826, PI / 2);
  rack.box(0, 0, 0.018, 1.311, 0.729, 0.036, 0x835939);
  rack.box(0, 0, 0.046, 1.252, 0.661, 0.027, 0x413833);
  const r = random(72);
  for (let i = 0; i < 18; i++) {
    const x = -0.55 + 0.138 * (i % 9),
      y = 0.237 - 0.294 * Math.floor(i / 9);
    rack.rod([x, y, 0.066], [x, y + 0.014, 0.136], 0.006, 0xccc0a4);
    if (i % 5 === 2) continue;
    rack.ring(x, y - 0.028, 0.092, 0.033, 0.003, 0xcaa346);
    const m = rack.polish(r() > 0.7 ? 0xf2dd73 : 0xaaa99d);
    rack.box(x, y - 0.094, 0.094, 0.014, 0.114, 0.01, m);
    rack.box(x + 0.011, y - 0.133, 0.097, 0.026, 0.036, 0.009, m);
    rack.box(x - 0.024, y - 0.093, 0.11, 0.038, 0.072, 0.016, i % 4 === 1 ? 0x824933 : 0x6e9b70);
  }
  cabinet(b.child(-2.081, 0, -1.826, PI / 2), 1.38, 0.932, 0.546, 3, b.tex('wood'));
  bed(b.child(-0.675, 0, -4.163, PI / 2), 0x7a8b6d, 0x384139);
  const locker = b.child(1.894, 0, -0.754, -PI / 2);
  cabinet(locker, 1, 0.76, 0.766, 3, metal);
  const thermos = locker.child(-0.19, 0.768, 0.034);
  thermos.pole(0, 0.156, 0, 0.111, 0.312, 0x9d2825);
  thermos.pole(0, 0.338, 0, 0.055, 0.063, 0xaf4030, 0.111);
  thermos.pole(0, 0.397, 0, 0.068, 0.064, 0xc9392f);
  thermos.ring(0.123, 0.207, 0, 0.068, 0.012, 0x5d3025).scale.y = 1.65;
  cup(locker, 0.196, 0.762, 0.112, 0xefdfcb);
  const fan = d.child(-0.646, 1.121, -0.051);
  fan.pole(0, -0.19, 0, 0.024, 0.312, 0x526757);
  fan.pole(0, -0.331, 0, 0.128, 0.024, 0x56574e);
  for (let i = 0; i < 5; i++) {
    const a = (2 * PI * i) / 5;
    fan.oval(0.107 * Math.sin(a), 0.107 * Math.cos(a), 0, 0.093, 0.202, 0.021, 0x496f59).rotation.z = -a + 0.37;
  }
  for (let n = 1; n <= 4; n++) fan.ring(0, 0, 0.068, 0.056 * n, 0.004, 0x949f97);
  for (let i = 0; i < 26; i++) {
    const a = (PI * 2 * i) / 26;
    fan.rod([0, 0, 0.08], [0.224 * Math.sin(a), 0.224 * Math.cos(a), 0.057], 0.0027, 0x8c9589, 6);
  }
  fan.pole(0, 0, 0.083, 0.047, 0.024, 0xa09781).rotation.x = PI / 2;
  cup(d, 0.52, 0.772, 0.252, 0xd1d6c5);
  volume(d.child(0.648, 0.772, -0.094, 0.265));
  d.point(0.588, 1.768, -0.094, 0xffcd88, 2.782, 3.186);
  b.rod([-0.528, 2.626, -3.12], [0.915, 2.626, -3.12], 0.027, b.lit(0xb8dbb9));
}

export async function historicFrames(style) {
  if (style !== 'evidence') return [];
  const loader = new T.TextureLoader();
  return Promise.all(
    ['d1000', 'd1019', 'd1024', 'd1029'].map(async (day) => {
      const frame = await loader.loadAsync('/img/thumbs/' + day + '.jpg');
      frame.colorSpace = T.SRGBColorSpace;
      frame.anisotropy = 4;
      return frame;
    }),
  );
}

export function furnish(b, cfg, stills) {
  const { style } = cfg;
  windowWall(b.child(...cfg.window), cfg);
  const desk = b.child(...cfg.desk);
  bench(desk, 1.826, 0.72, style === 'study' ? 0xd9be95 : b.tex('wood'), style === 'study' ? 0xb89871 : 0x393e3e);
  const screen = monitor(desk.child(0, 0.77, -0.129), style === 'game' ? 0.692 : 0.585, desktop(style));
  keyboard(desk, 0, 0.774, 0.185, style === 'study' ? 0xdbd3c9 : black);
  const seat = desk.child(0.014, 0, 0.858, cfg.chairYaw);
  seat.parent.name = 'resident-seat';
  chair(seat, style);
  ({ game: cheese, study, evidence, patrol })[style](b, desk, stills);
  decorate(b, desk, style);
  const position = (x, y, z) => desk.parent.localToWorld(new T.Vector3(x, y, z));
  return {
    screen,
    seat: position(0.014, 0.509, 0.858),
    deskView: { eye: position(-0.799, 1.536, 1.441), target: position(0, 1.011, 0), fov: 46 },
  };
}
