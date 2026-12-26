// Fitted props share the live skeleton. Offsets in metres are measured from
// the centre between the eye joints in the neutral pose.
import * as T from 'three';
import { hair } from './hair.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = T.Vector3;
const cloth = (color) => new T.MeshStandardMaterial({ color, roughness: 0.92 });
function add(parent, parts, material) {
  const mesh = new T.Mesh(mergeGeometries(parts), material);
  mesh.castShadow = true;
  parent.add(mesh);
}
const pipe = (path, r, closed = false) =>
  new T.TubeGeometry(new T.CatmullRomCurve3(path, closed), closed ? 48 : 16, r, 6, closed);
// Widths and rim depth are in millimetres. The nose bridge, hinge and temples
// follow the frames, including the less visible lower rim on a wire pair.
const optics = {
  cheese: { rx: 26.9, ry: 20.7, cx: 32.9, cy: -6, z: 31.2, wire: 0.82, curve: 0.91, color: 0xb89e83, ear: 75 },
  27: { rx: 26.4, ry: 22.9, cx: 33.6, cy: -6, z: 32.4, wire: 1.42, curve: 0.88, color: 0x262125, ear: 79 },
  night: { rx: 27.9, ry: 18.1, cx: 34.1, cy: -5, z: 32, wire: 1.28, curve: 0.77, color: 0x514849, ear: 76 },
  xiaoman: { rx: 26.2, ry: 22.2, cx: 31.9, cy: -3, z: 27.4, wire: 0.93, curve: 0.99, color: 0x896447, ear: 70 },
};

function glasses(root, id) {
  const g = new T.Group();
  g.name = 'glory-glasses-' + id;
  root.add(g);
  g.scale.setScalar(0.001);
  const { rx, ry, cx, cy, z, wire, curve, color, ear } = optics[id];
  const frame = [],
    lens = [],
    metal = [],
    pads = [];
  const shape = (k) => Math.sign(k) * Math.pow(Math.abs(k), curve);
  const bow = (x, y) => z + 0.159 * (cx - x) + 0.055 * y;
  const front = id === '27' ? 1.17 : 1;
  for (const s of [1, -1]) {
    const loop = [];
    const coords = [cx * s, cy, z + 1.21],
      indices = [];
    for (let i = 0; i < 56; i++) {
      const a = (2 * Math.PI * i) / 56;
      const x = cx + rx * shape(Math.cos(a)) * (1 + 0.065 * Math.sin(a));
      const y = cy + ry * shape(Math.sin(a));
      const p = new V(s * x, y, bow(x, y));
      loop.push(p);
      coords.push(...p);
      indices.push(0, 1 + i, 1 + ((i + 1) % 56));
    }
    const glass = new T.BufferGeometry();
    glass.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
    glass.setIndex(indices);
    glass.computeVertexNormals();
    lens.push(glass);
    frame.push(pipe(loop, wire * 0.79, true));
    frame.push(pipe(loop.slice(0, 30), wire * front));
    const side = cx + rx - 1;
    const hinge = bow(side, 6);
    frame.push(
      pipe(
        [
          new V(side * s, 5, hinge),
          new V((side + 7) * s, 5, hinge - 3),
          new V((ear - 5) * s, 5, 12),
          new V(ear * s, 4, -22),
          new V(ear * s, 1, -65),
          new V((ear - 1) * s, -15, -92),
        ],
        wire * 1.14,
      ),
    );
    frame.push(new T.BoxGeometry(6, 3.9, 3).translate((side + 2) * s, 5, hinge - 0.6));
    metal.push(new T.SphereGeometry(1, 8, 6).scale(1.19, 0.81, 0.7).translate((side + 2) * s, 5.6, hinge + 1));
    metal.push(pipe([new V(7 * s, -3, z + 3), new V(10 * s, -4, z), new V(11 * s, -8, z - 5)], 0.61));
    pads.push(new T.SphereGeometry(1, 10, 8).scale(2.4, 5.6, 2.1).translate(11 * s, -8, z - 6));
  }
  const bridge = cx - rx + 1;
  frame.push(
    pipe(
      [
        new V(-bridge, 1, z + 4),
        new V(-bridge * 0.61, 4.7, z + 5),
        new V(0, 5, z + 6),
        new V(bridge * 0.61, 4.7, z + 5),
        new V(bridge, 1, z + 4),
      ],
      wire,
    ),
  );
  add(g, frame, new T.MeshStandardMaterial({ color, metalness: 0.38, roughness: 0.36 }));
  add(g, metal, new T.MeshStandardMaterial({ color: 0xd0ccbc, metalness: 0.31, roughness: 0.22 }));
  add(g, pads, new T.MeshPhongMaterial({ color: 0xd8d0c6, transparent: true, opacity: 0.28, depthWrite: false }));
  const glass = new T.Mesh(
    mergeGeometries(lens),
    new T.MeshPhongMaterial({
      color: 0x80a1b5,
      specular: 0xd5edff,
      shininess: 39,
      transparent: true,
      opacity: 0.089,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  g.add(glass);
}

function headphones(root) {
  const band = [],
    soft = [],
    detail = [];
  const arch = [];
  for (let i = 0; i <= 24; i++) {
    const a = (Math.PI * i) / 24;
    arch.push(new V(0.111 * Math.cos(a), 0.143 * Math.sin(a) - 0.003, -0.065));
  }
  band.push(pipe(arch, 0.009));
  const pad = new T.TubeGeometry(new T.CatmullRomCurve3(arch.slice(7, 18)), 24, 0.012, 8);
  soft.push(pad);
  for (const s of [1, -1]) {
    function disk(radius, height, x, y, z) {
      return new T.CylinderGeometry(radius, radius, height, 28)
        .rotateZ(Math.PI / 2)
        .scale(1, 1.09, 0.88)
        .translate(s * x, y, z);
    }
    soft.push(disk(0.05, 0.033, 0.089, -0.019, -0.055));
    band.push(disk(0.047, 0.018, 0.109, -0.019, -0.055));
    detail.push(
      new T.TorusGeometry(0.031, 0.0017, 6, 32)
        .rotateY(Math.PI / 2)
        .scale(1, 1.09, 0.88)
        .translate(s * 0.118, -0.019, -0.055),
    );
    detail.push(new T.BoxGeometry(0.002, 0.022, 0.003).rotateX(0.42).translate(s * 0.119, -0.019, -0.055));
  }
  add(root, soft, cloth(0x1b171c));
  add(root, band, new T.MeshStandardMaterial({ color: 0x383843, roughness: 0.34, metalness: 0.4 }));
  add(root, detail, new T.MeshStandardMaterial({ color: 0xd9764c, roughness: 0.38, metalness: 0.32 }));
}

export function dress(id, rig) {
  const { root, model, B, at } = rig;
  const midpoint = at('LEye').lerp(at('REye'), 0.5);
  const scalp = [];
  root.updateMatrixWorld(true);
  model.traverse((o) => {
    if (!o.isMesh) return;
    const mat = o.material;
    if (mat.name === 'opacity' && id !== 'runner') o.visible = false;
    if (mat.name !== 'head') return;
    if (id !== 'runner') {
      for (let i = 0; i < o.geometry.attributes.position.count; i++) {
        const p = o.getVertexPosition(i, new V()).applyMatrix4(o.matrixWorld).sub(midpoint).multiplyScalar(1000);
        if (p.y > -92) scalp.push(p.toArray());
      }
      return;
    }
    // The four residents already have a fitted iris in the GLB.
    const { uv } = o.geometry.attributes;
    const colors = [];
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i);
      const iris = 1 - T.MathUtils.smoothstep(Math.hypot(u - 0.263, v - 0.932), 0.017, 0.026);
      colors.push(1 - 0.65 * iris, 1 - 0.82 * iris, 1 - 0.87 * iris);
    }
    o.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    mat.vertexColors = true;
  });
  if (id === 'runner') return;
  const prop = new T.Group();
  prop.position.copy(midpoint);
  root.add(prop);
  if (id === 'cheese') headphones(prop);
  glasses(prop, id);
  hair(prop, id, scalp);
  B('Head').attach(prop);
}
