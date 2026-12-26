// Swept, closed cross-sections follow the crown out to the temples. Coordinates
// are millimetres relative to the midpoint of the eyes in the neutral pose.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { painted, random } from './build.js';

const V = T.Vector3;
const TAU = 2 * Math.PI;

function fibers() {
  const rng = random(74);
  return painted(512, 512, (g, w, h) => {
    g.fillStyle = '#c3c0bc';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 980; i++) {
      const start = rng() * w,
        phase = TAU * rng();
      g.beginPath();
      g.moveTo(start, 0);
      for (let n = 0; n <= 20; n++) {
        const t = n / 20;
        g.lineTo(start + Math.sin(phase + t * TAU) * 4 + Math.cos(t * TAU * 3 + phase), t * h);
      }
      g.lineWidth = 0.6 + 2 * rng();
      g.strokeStyle = rng() > 0.5 ? 'rgba(255,250,245,.5)' : 'rgba(13,11,12,.31)';
      g.stroke();
    }
  });
}

function sweep(path, width, height, detail, rng) {
  const curve = new T.CatmullRomCurve3(path.map((p) => new V(...p)));
  const steps = detail ? 16 : 26,
    sides = detail ? 3 : 7;
  const positions = [],
    uv = [],
    colors = [],
    indices = [],
    outward = [];
  const curl = rng() * TAU,
    shade = 0.79 + 0.58 * rng();
  let prev;
  for (let j = 0; j <= steps; j++) {
    const t = j / steps;
    const p = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const outside = new V(p.x / 78, (p.y - 12) / 109, (p.z + 61) / 105).normalize();
    const side = new V().crossVectors(outside, tangent).normalize();
    if (prev && side.dot(prev) < 0) side.negate();
    prev = side;
    const up = new V().crossVectors(tangent, side);
    const radius = Math.min(1, (t + 0.03) * 4) * Math.pow(1 - t * 0.997, detail ? 0.42 : 0.633);
    const shadeDepth = 0.67 + 0.37 * Math.sin(Math.PI * t) + 0.09 * Math.sin(t * TAU * 1.71 + curl);
    for (let i = 0; i <= sides; i++) {
      const a = (i * TAU) / sides + curl * 0.09;
      const w = Math.cos(a) * width * radius;
      const h = Math.sin(a) * height * radius;
      const point = p.clone().addScaledVector(side, w).addScaledVector(up, h);
      positions.push(...point);
      outward.push(...outside);
      uv.push(i / sides, 1 - t);
      const value = shade * shadeDepth * (0.86 + 0.14 * Math.sin(3 * a + curl));
      colors.push(value, value, value);
      if (i < sides && j < steps) {
        const k = j * (sides + 1) + i;
        indices.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const norm = g.attributes.normal;
  for (let i = 0; i < norm.count; i++) {
    const n = new V().fromBufferAttribute(norm, i);
    n.lerp(new V().fromArray(outward, i * 3), 0.79).normalize();
    norm.setXYZ(i, ...n);
  }
  return g;
}

// Continuous skull cap. Each hairstyle has its own hairline and volume profile.
// The radial chart wraps through both temples to the nape.
const fits = {
  cheese: [86, 126, -76, 112, [82, 79, 66, 41, 16, 3, 1, 0, -27, -56, -68, -77, -88]],
  27: [91, 122, -76, 117, [54, 44, 36, 20, 7, -2, -2, -17, -42, -67, -73, -78, -81]],
  night: [83, 121, -69, 107, [49, 44, 34, 28, 17, 14, 8, 6, -4, -23, -39, -48, -50]],
  xiaoman: [79, 115, -68, 106, [77, 71, 62, 42, 26, 18, 15, 8, 0, -18, -35, -42, -45]],
};

function cap(id, scalp) {
  const [rx, top, zc, rz, edge] = fits[id];
  const around = 128,
    along = 24;
  // Measure the live, neutral mesh rather than estimating the skull from eye span.
  // The bound is evaluated on a unit ellipsoid so the shell follows the occiput.
  const cloud = scalp.filter(([x, y, z]) => (y > 10 || z < -81) && (id !== 'xiaoman' || z > -153));
  const hull = cloud.map(([x, y, z]) => new V(x / rx, (y - 15) / (top - 15), (z - zc) / rz));
  const pos = [],
    uv = [],
    colors = [],
    indices = [];
  for (let i = 0; i <= around; i++) {
    const t = i / around;
    const theta = TAU * t - Math.PI;
    const sector = (Math.abs(theta) / Math.PI) * (edge.length - 1);
    const lo = Math.min(edge.length - 2, Math.floor(sector));
    const bottom =
      T.MathUtils.lerp(edge[lo], edge[lo + 1], sector - lo) + 1.8 * Math.sin(theta * 21) + Math.sin(theta * 9) * 2;
    const last = Math.acos((bottom - 15) / (top - 15));
    for (let j = 0; j <= along; j++) {
      const v = j / along;
      const phi = v * last;
      const sweeps = 0.265 * Math.sin(phi * 2) + 0.044 * Math.sin(9 * phi + theta);
      const phase = theta + sweeps + 0.0068 * Math.sin(theta * 18);
      const wave = Math.cos(phase * 21) + 0.32 * Math.sin(phase * 44);
      const loose = id === '27' ? 1.44 : 0.69;
      const volume = loose * wave * Math.sin(phi);
      const gather = id === 'xiaoman' ? 1 - 0.068 * v : 1;
      const xx = (rx + volume) * Math.sin(theta) * Math.sin(phi) * gather;
      const yy = 15 + (top - 15 + volume) * Math.cos(phi);
      const zz = zc + (rz + volume) * Math.cos(theta) * Math.sin(phi);
      const dir = new V(xx / rx, (yy - 15) / (top - 15), (zz - zc) / rz).normalize();
      let support = 0;
      for (const q of hull) support = Math.max(support, q.dot(dir));
      const tuck = T.MathUtils.smoothstep(v, 0.85, 1);
      const nape = 1 - T.MathUtils.smoothstep(dir.z, -0.75, -0.25);
      const shell = Math.max(1, support + 0.03) - tuck * (0.098 + 0.114 * nape);
      pos.push(xx * shell, 15 + (yy - 15) * shell, zc + (zz - zc) * shell);
      uv.push((phase / TAU + 0.5) * 9, 1 - v);
      const sh = 0.82 + 0.125 * wave - 0.19 * v;
      colors.push(sh, sh, sh);
      if (i < around && j < along) {
        const n = i * (along + 1) + j;
        indices.push(n, n + 1, n + along + 1, n + 1, n + along + 2, n + along + 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// The major silhouette is continuous. Fine clumps are convex fans with shadows
// beneath their edges, tapering to an uneven fringe past the crown mesh.
function parting(lock) {
  for (let i = 0; i < 9; i++) {
    const k = i / 8;
    const drift = 3.1 * Math.sin(i * 4);
    lock(10, 3, [
      [-17, 110, -7 - 20 * k],
      [15 + k * 27, 97 - 3 * k, 14 - 17 * k],
      [30 + 33 * k, 67, 25 - 25 * k],
      [42 + 28 * k, 41 + drift, 24 - 23 * k],
      [60 + 13 * k, 14 + drift, 11 - 29 * k],
    ]);
    lock(8.7, 2, [
      [-12, 112, -9 - 19 * k],
      [-36 - 23 * k, 90, 13 - 15 * k],
      [-48 - 19 * k, 65, 19 - 17 * k],
      [-51 - 22 * k, 33 + drift, 17 - 19 * k],
      [-60 - 15 * k, 10 + drift, 7 - 23 * k],
    ]);
  }
  for (let n = 0; n < 9; n++) {
    const x = n * 1.53;
    const end = 4 * Math.sin(n * 1.82);
    lock(0.47, 0.26, [
      [-25, 99, -5],
      [-25 + x * 0.57, 81, 17],
      [-16 + x, 67, 21],
      [-9 + x * 1.61 + end, 47 + n * 2 + end, 25],
    ]);
  }
  lock(3.1, 1.51, [
    [-22, 107, -6],
    [-24, 85, 21],
    [-37, 67, 23],
    [-39, 43, 22],
    [-52, 19, 15],
  ]);
  lock(2.1, 1.26, [
    [-4, 101, 3],
    [22, 86, 20],
    [29, 67, 25],
    [33, 46, 25],
    [49, 24, 19],
  ]);
  lock(2.4, 0.99, [
    [8, 105, 5],
    [21, 77, 23],
    [33, 44, 28],
    [50, 33, 22],
    [63, 11, 6],
  ]);
  for (const s of [-1, 1]) {
    for (let n = 0; n < 6; n++) {
      const k = n * 3;
      lock(16, 3.7, [
        [-10, 110, -14],
        [s * 36, 99, 4 - k],
        [s * 54, 78, 14 - k],
        [s * 66, 43, 7 - k],
        [s * 77, 1, -13 - k],
      ]);
    }
  }
}

function looseWaves(lock) {
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const z = 8 - i * 14,
        k = Math.sin(i * 2.7) * 4.2;
      const width = 92 - 22 * Math.pow((z + 54) / 96, 2);
      const x = s * width;
      lock(15, 5, [
        [0, 108, z - 8],
        [s * (31 + k), 113 + k, z + 3],
        [x * 0.89, 74 + k, z + 7],
        [x * 0.88, 45, z + 7],
        [x * 1.08, 29 + k, z - 3],
        [x * 0.91, 10 + k, z - 19],
      ]);
    }
    for (let i = 0; i < 4; i++) {
      const k = i * 6;
      lock(14, 5, [
        [s * 6, 86, 12 - k],
        [s * 42, 85 - k, 29 - k],
        [s * 53, 55 - k, 38 - k],
        [s * 73, 43 - k, 19 - k],
        [s * (83 + k * 0.61), 54 - k, -5 - k],
        [s * (87 + k * 0.63), 26 - k, -17 - k],
      ]);
    }
    lock(10, 3, [
      [s * 17, 94, 6],
      [s * 51, 48, 28],
      [s * 65, 25, 19],
      [s * 87, 13, -9],
      [s * 97, 22, -20],
    ]);
    lock(15, 5, [
      [s * 2, 97, 14],
      [s * 16, 86, 31],
      [s * 44, 60, 36],
      [s * 51, 42, 33],
      [s * 61, 32, 22],
    ]);
  }
  for (let i = 0; i < 4; i++) {
    const k = i * 4;
    lock(12, 4, [
      [7, 102, 11],
      [-34, 94, 26],
      [-47 - k, 69, 26],
      [-47 - k, 42, 34 - k],
      [-59 - k, 25 + k, 31 - k],
      [-72, 28 + k, 13],
    ]);
    lock(11, 4, [
      [7, 102, 9],
      [31, 88 - k, 31],
      [26 + k, 58 - k, 35],
      [38 + k, 33, 36 - k],
      [57 + k, 41 - k, 26 - k],
      [79, 29 - k, 8],
    ]);
  }
  lock(7, 3, [
    [-14, 93, 7],
    [-23, 76, 31],
    [-12, 48, 41],
    [-18, 31, 38],
    [-39, 26, 28],
  ]);
  for (let i = 0; i < 8; i++) {
    const x = i * 4.2;
    lock(2.9, 1.2, [
      [-8, 86, 8],
      [-31 + x, 63, 33],
      [-38 + x, 47, 39],
      [-28 + x, 32 + 7 * Math.cos(i * 2.3), 37],
    ]);
  }
  lock(4, 2, [
    [1, 86, 21],
    [5, 54, 40],
    [2, 34, 43],
    [-16, 20, 44],
    [-35, 22, 37],
  ]);
}

function shortCut(lock) {
  for (let i = 0; i < 24; i++) {
    const x = -65 + i * 5.5;
    const z = 30 - Math.pow(x / 73, 2) * 22;
    const h = 4 * Math.sin(i * 8) + 3 * Math.cos(i * 2.44) + 10 * Math.exp(-Math.pow((x + 27) / 22, 2));
    const bend = x < -24 ? -11 : 14;
    lock(11, 3.7, [
      [x * 0.41 - 13, 106, 3],
      [x * 0.7 - 14, 84, z - 6],
      [x * 0.82 - 4, 62, z + 1],
      [x + bend * 0.36, 44, z + 3],
      [x + bend, 23 + h, z - 2],
    ]);
  }
  lock(15, 4, [
    [-37, 92, 9],
    [-62, 74, 16],
    [-61, 48, 23],
    [-77, 10, -5],
  ]);
  lock(12, 5, [
    [-18, 96, 7],
    [28, 81, 34],
    [47, 49, 33],
    [70, 16, 14],
  ]);
  for (let s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const dz = i * 12;
      lock(14, 3.5, [
        [-17, 107, -9 - dz],
        [s * 26, 115, -22 - dz],
        [s * 59, 89, -23 - dz],
        [s * 74, 69, -35 - dz],
        [s * 71, 33, -51 - dz],
      ]);
    }
}

function studyHair(lock) {
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      lock(11, 2.6, [
        [s * 7, 105 - i * 3, -4],
        [s * 43, 93 - i * 6, 1],
        [s * 70, 61 - i * 6, -27],
        [s * 76, 41 - i * 6, -75],
        [s * 56, 12 - i * 5, -133],
        [s * 17, -25, -168],
      ]);
      const dx = i * 7;
      lock(7, 2.4, [
        [-6, 94, -1],
        [s * (10 + dx * 0.77), 82, 16 - dx * 0.35],
        [s * (25 + dx * 0.75), 57, 25 - dx * 0.36],
        [s * (42 + dx * 0.57), 36 - i * 2, 23 - dx * 0.58],
      ]);
    }
    lock(1.6, 0.61, [
      [s * 44, 76, 3],
      [s * 65, 39, -8],
      [s * 68, 15, -19],
      [s * 69, -25, -26],
      [s * 56, -68, -22],
    ]);
    lock(1, 0.63, [
      [s * 47, 72, 0],
      [s * 65, 39, -6],
      [s * 71, 22, -12],
      [s * 69, -21, -18],
      [s * 61, -41, -22],
    ]);
  }
  for (let i = 0; i < 6; i++) {
    const shift = (i - 2) * 2.514;
    const end = 3.1 * Math.sin(i * 2.22);
    lock(0.51, 0.38, [
      [-16, 91, 6],
      [-15 + shift * 0.42, 65, 21],
      [-6 + shift, 47, 25],
      [-9 + shift + end, 29 + i * 2 + end, 29],
    ]);
  }
}

const groom = { cheese: parting, 27: looseWaves, night: shortCut, xiaoman: studyHair };
const shade = { cheese: 0x2f2a31, 27: 0x36292b, night: 0x2c2930, xiaoman: 0x382824 };

export function hair(root, id, scalp) {
  const rng = random(78111);
  const geometry = [cap(id, scalp)];
  function lock(width, height, path) {
    geometry.push(sweep(path, width, height * 0.69, false, rng));
    for (let i = 0; i < (width < 2 ? 0 : width < 8 ? 3 : 4); i++) {
      const lateral = rng() - 0.5;
      const amount = rng();
      const points = path.map(([x, y, z], j) => {
        const t = j / (path.length - 1);
        const r = new V(x, (y - 12) * 0.8, z + 61).normalize().multiplyScalar(height * (0.53 + rng() * 0.58));
        const wave = 2.41 * Math.sin(i * 2.7 + t * 6.28);
        return [
          x + r.x + lateral * width * 0.93 + wave * t,
          y + r.y + rng() * 2 - amount * 8 * t,
          z + r.z + lateral * 4,
        ];
      });
      geometry.push(sweep(points, 0.31 + amount * 0.51, 0.24, true, rng));
    }
  }
  groom[id](lock);
  const texture = fibers();
  texture.wrapS = T.RepeatWrapping;
  const material = new T.MeshStandardMaterial({
    color: shade[id],
    map: texture,
    vertexColors: true,
    roughness: 0.678,
    side: T.DoubleSide,
  });
  const body = new T.Mesh(mergeGeometries(geometry), material);
  body.name = 'glory-hair-' + id;
  body.scale.setScalar(0.001);
  body.castShadow = body.receiveShadow = true;
  root.add(body);
}
