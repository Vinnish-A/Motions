import * as T from 'three';
import { kit, painted, random } from '../glory/build.js';

function linen() {
  const rand = random(823);
  const cloth = painted(256, 256, (c, w, h) => {
    c.fillStyle = '#e3e1da';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 256; i += 3) {
      c.fillStyle = 'rgba(22,19,24,.16)';
      c.fillRect(0, i, 256, 1);
      c.fillRect(i, 0, 1, 256);
    }
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = 'rgba(40,27,19,' + rand() * 0.24 + ')';
      c.fillRect(rand() * 256, rand() * 256, 1.2, 0.8);
    }
  });
  cloth.wrapS = cloth.wrapT = T.RepeatWrapping;
  cloth.repeat.set(6, 6);
  return cloth;
}

// Small bevels on the reverse-shot instance only. Keep the support points,
// thickness and original material of the shared set.
function round(mesh, r, cloth) {
  const { width: w, height: h, depth: d } = mesh.geometry.parameters;
  const temp = new T.Group();
  const piece = kit(temp, {}).padded(0, 0, 0, w, h, d, r, mesh.material);
  const g = piece.geometry;
  if (cloth) {
    mesh.material = mesh.material.clone();
    mesh.material.map = cloth;
  } else {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const face = Math.floor(i / 25);
      uv.setXY(i, uv.getX(i) / (face < 2 ? d : w), uv.getY(i) / (face === 2 || face === 3 ? d : h));
    }
  }
  mesh.geometry.dispose();
  mesh.geometry = g;
}

function chairDetails(room, fabric) {
  const chair = room.userData.chairGroup;
  for (const m of chair.children) {
    const shape = m.geometry.parameters;
    if (!shape.depth || shape.depth < 0.04) continue;
    round(m, 0.018, fabric);
  }
  const c = kit(chair, {});
  for (const side of [-1, 1]) {
    const s = side;
    c.cable(
      [
        [0.023 * s, 1.369, -0.325],
        [0.169 * s, 1.365, -0.325],
        [0.199 * s, 1.334, -0.325],
        [0.201 * s, 1.154, -0.326],
        [0.19 * s, 0.927, -0.323],
        [0.125 * s, 0.911, -0.324],
        [0.026 * s, 0.911, -0.324],
      ],
      0.0033,
      0x787772,
    );
    c.rod([0.153 * s, 0.773, -0.24], [0.119 * s, 0.957, -0.344], 0.015, 0x242631);
    c.rod([0.119 * s, 0.957, -0.344], [0.085 * s, 1.043, -0.345], 0.015, 0x242631);
    c.rod([0.085 * s, 1.043, -0.334], [0.085 * s, 1.043, -0.359], 0.02, 0x383c43);
    c.rod([0.085 * s, 1.043, -0.356], [0.085 * s, 1.043, -0.361], 0.008, c.polish(0x79716b));
  }
  c.padded(0, 0.747, -0.098, 0.296, 0.043, 0.281, 0.012, 0x272936);
  c.pole(0, 0.229, -0.13, 0.053, 0.306, 0x24252d);
  c.pole(0, 0.409, -0.13, 0.038, 0.065, 0x292832);
  c.pole(0, 0.656, -0.13, 0.049, 0.14, 0x23232c);
  c.rod([0.08, 0.725, -0.083], [0.29, 0.698, -0.054], 0.009, 0x393837);
  c.padded(0.296, 0.697, -0.059, 0.053, 0.028, 0.092, 0.012, 0x292733);
  for (const m of room.userData.deskShakeGroup.children) {
    if (m.geometry?.parameters?.height === 0.054) round(m, 0.007);
  }
}

function bedside(b) {
  // Small shelf above the head of the bed.
  b.box(0.732, 1.486, 2.029, 1.734, 0.038, 0.135, 0x5e483f);
  for (const s of [-1, 1]) {
    b.box(0.73 + s * 0.7, 1.41, 2.077, 0.027, 0.142, 0.026, 0x23262a);
    b.rod([0.73 + s * 0.7, 1.347, 2.066], [0.73 + s * 0.7, 1.462, 1.987], 0.011, 0x23262a);
  }
  const pot = b.child(1.1, 1.506, 2.025);
  pot.pole(0, 0.082, 0, 0.074, 0.164, 0x9b6752, 0.052);
  pot.pole(0, 0.147, 0, 0.081, 0.04, 0xb77a5d);
  pot.pole(0, 0.168, 0, 0.076, 0.003, 0x3a3025);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.394,
      r = 0.046 + 0.045 * Math.sin(i);
    const x = r * Math.cos(a),
      z = -r * Math.abs(Math.sin(a)),
      y = 0.234 + 0.121 * Math.cos(2 * i);
    pot.rod([0, 0.166, 0], [x, y, z], 0.0024, 0x52604a);
    const leaf = pot.oval(x, y, z, 0.043, 0.085, 0.016, i % 2 ? 0x547a65 : 0x687645);
    leaf.rotation.set(0.45 + 0.5 * Math.cos(a), a, 0.64);
  }
  for (let i = 0; i < 4; i++) {
    const x = 0.36 + 0.053 * i,
      h = 0.186 + (i % 2) * 0.023;
    b.box(x, 1.506 + h * 0.5, 2.01, 0.051, h, 0.132, [0x796957, 0x919d8a, 0xc29a65, 0x805b58][i]);
    b.box(x, 1.552, 1.942, 0.047, 0.01, 0.003, 0xcebd9b);
  }
  const wire = 0x524240;
  const a = [
    [-0.156, 2.307, 2.068],
    [0.479, 2.224, 2.004],
    [1.249, 2.296, 2.027],
    [1.772, 2.16, 2.065],
  ];
  b.cable(a, 0.003, wire);
  const path = new T.CatmullRomCurve3(a.map((v) => new T.Vector3(...v)));
  for (let i = 0; i < 8; i++) {
    const p = path.getPointAt(0.04 + 0.132 * i);
    const photo = b.child(...p);
    photo.parent.rotation.z = 0.15 * Math.sin(i * 1.84);
    photo.box(0, -0.067, 0, 0.104, 0.131, 0.003, 0xe3dbc4);
    photo.box(0, -0.056, -0.002, 0.092, 0.094, 0.001, [0x6e8da2, 0x414f59, 0x788178, 0xab987a][i % 4]);
    photo.box(0, 0, -0.009, 0.016, 0.038, 0.019, 0xb99769);
    if (i % 3 === 1) photo.oval(-0.017, -0.054, -0.003, 0.035, 0.035, 0.002, 0xa1acac);
    photo.box(0, -0.09, -0.003, 0.092, 0.026, 0.001, 0x405054);
  }
}

function deskLife(b) {
  const frog = b.child(-0.531, 1.084, 0.106, -0.4);
  frog.oval(0, 0.027, 0, 0.075, 0.053, 0.055, 0x9ba870);
  frog.oval(0, 0.023, -0.019, 0.044, 0.034, 0.024, 0xf6d68a);
  for (const side of [-1, 1]) {
    frog.oval(side * 0.019, 0.048, -0.01, 0.026, 0.026, 0.028, 0xd9d8b4);
    frog.oval(side * 0.019, 0.049, -0.022, 0.014, 0.014, 0.008, 0x2d2f22);
    frog.oval(side * 0.03, 0.009, -0.016, 0.026, 0.016, 0.021, 0x879958);
  }
  const sleeve = b.child(0.903, 1.001, 0.308, 0.21);
  sleeve.padded(0, 0.014, 0, 0.267, 0.028, 0.214, 0.011, 0x42404c);
  sleeve.padded(0.003, 0.029, 0.008, 0.248, 0.017, 0.195, 0.007, 0xc0a990);
  for (let j = 0; j < 5; j++) {
    sleeve.box(
      0.096,
      0.032,
      -0.069 + j * 0.029,
      0.076,
      0.001,
      0.017,
      [0xa3816d, 0x964b38, 0xe6c97e, 0x579282, 0x557589][j],
    );
  }
  sleeve.box(0.011, 0.04, 0.009, 0.028, 0.005, 0.193, 0x554a50);
  sleeve.shade(0, 0, 0, 0.49, 0.393, 0.69);
  const pad = b.child(-0.391, 1.001, 0.566, -0.18);
  pad.box(0, 0.006, 0, 0.086, 0.011, 0.06, 0xc9b889);
  for (let j = 0; j < 4; j++) {
    const col = [0xce8269, 0xf0d897, 0x709aae, 0x92baa7][j];
    pad.box(0.017 * j - 0.026, 0.012, 0.004, 0.016, 0.002, 0.063, col);
  }
  const clip = b.child(-0.433, 1.002, 0.465, 0.28);
  clip.box(0, 0.005, 0, 0.023, 0.011, 0.01, 0x313140);
  for (const s of [-1, 1])
    clip.cable(
      [
        [-0.008, 0.004, s * 0.005],
        [-0.007, 0.017, s * 0.006],
        [0, 0.019, s * 0.006],
        [0.007, 0.017, s * 0.006],
        [0.008, 0.004, s * 0.005],
      ],
      0.0007,
      0xb1b0ae,
    );
  b.cable(
    [
      [0.365, 1.005, 0.44],
      [0.388, 1.003, 0.537],
      [0.591, 1.003, 0.622],
      [0.767, 1.003, 0.745],
      [0.784, 0.874, 0.791],
      [0.771, 0.409, 0.753],
      [0.735, 0.14, 0.605],
      [0.67, 0.025, 0.416],
    ],
    0.003,
    0x1c1b20,
  );
  b.box(0.365, 1.005, 0.439, 0.013, 0.007, 0.018, 0x372e29);
}

export function details(room, b) {
  const fabric = linen();
  chairDetails(room, fabric);
  const lamp = room.getObjectByName('study_lamp');
  lamp.position.set(-0.72, 1, 0.449);
  lamp.rotation.y = Math.PI * 0.64;
  const shade = room.getObjectByName('lamp_shade');
  const beam = new T.Vector3(0.49, -0.42, -0.09).normalize();
  shade.quaternion.setFromUnitVectors(
    new T.Vector3(0, -1, 0),
    beam.applyQuaternion(lamp.quaternion.clone().invert()),
  );
  const foot = b.child(0, 0, 0.355);
  foot.padded(0, 0.276, 0, 0.456, 0.048, 0.321, 0.015, 0x6c5141);
  for (const s of [-1, 1]) {
    foot.box(0.176 * s, 0.127, 0, 0.043, 0.254, 0.269, 0x604635);
    foot.box(0.176 * s, 0.021, 0, 0.052, 0.042, 0.271, 0x2a2b2c);
  }
  foot.box(0, 0.107, 0, 0.351, 0.061, 0.028, 0x513f35);
  foot.shade(0, 0, 0, 0.814, 0.657);
  b.shade(-0.72, 1, 0.449, 0.207, 0.202, 0.72);
  for (const x of [-0.061, 0.061]) foot.shade(x, 0.3, 0, 0.163, 0.281, 0.72);
  bedside(b);
  deskLife(b);
}

// The duvet is a bent plane. Tighten the creases by the pillow without
// changing the edge shared with the piping or the shape of the mattress.
export function bedding(couch) {
  const pattern = linen();
  const c = pattern.image.getContext('2d');
  c.fillStyle = 'rgba(50,59,74,.36)';
  for (let i = 0; i < 4; i++) {
    c.fillRect(i * 64, 0, 6, 256);
    c.fillRect(0, i * 64, 256, 6);
  }
  c.fillStyle = 'rgba(249,225,198,.46)';
  c.fillRect(14, 0, 3, 256);
  c.fillRect(0, 14, 256, 3);
  pattern.repeat.set(3, 4);
  const duvet = couch.parent.children.find((m) => m.geometry.type === 'PlaneGeometry' && !m.material.transparent);
  duvet.material.map = pattern;
  const { position, uv } = duvet.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i);
    const u = uv.getX(i),
      v = uv.getY(i);
    const inside = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
    const fold =
      0.062 * Math.cos(11 * z - 6 * x) + 0.043 * Math.sin(16 * x + 19 * z) + 0.009 * Math.sin(46 * x + 11 * z);
    position.setY(i, position.getY(i) + inside * (0.068 + fold));
  }
  duvet.geometry.computeVertexNormals();
  const pillow = couch.parent.children.find((o) => o.geometry.type === 'SphereGeometry');
  const plush = couch.padded(-0.026, 0.701, -0.803, 0.712, 0.163, 0.341, 0.078, 0xd4c9af);
  pillow.removeFromParent();
  pillow.geometry.dispose();
  pillow.material.dispose();
  plush.rotation.set(0.061, -0.018, 0.032);
  couch.cable(
    [
      [-0.36, 0.705, -0.83],
      [-0.34, 0.705, -0.681],
      [-0.248, 0.705, -0.641],
      [0.04, 0.705, -0.636],
      [0.279, 0.705, -0.647],
      [0.303, 0.705, -0.79],
    ],
    0.0037,
    0xab9578,
  );
  couch.box(0, 0.435, -1.016, 1.161, 0.453, 0.071, 0x685247);
  for (const s of [-1, 1]) {
    couch.pole(s * 0.548, 0.672, -1.026, 0.046, 0.506, 0x554337);
    couch.oval(s * 0.548, 0.931, -1.026, 0.09, 0.079, 0.09, 0x756057);
  }
}

export function ceiling(b) {
  b.pole(-0.327, 2.727, 0.322, 0.274, 0.045, 0x525054, 0.274, 48);
  b.pole(-0.327, 2.692, 0.322, 0.264, 0.033, 0xceccbb, 0.251, 48);
  b.oval(-0.327, 2.682, 0.322, 0.505, 0.074, 0.505, 0xbebeb8);
  for (const side of [-1, 1]) {
    b.box(side * 1.83, 2.719, 0.34, 0.044, 0.062, 3.523, 0xc2bca8);
    b.box(side * 1.813, 2.736, 0.34, 0.048, 0.028, 3.523, 0x9e9583);
    b.box(0, 2.719, 0.35 + side * 1.726, 3.639, 0.062, 0.048, 0xc2bca8);
  }
}
