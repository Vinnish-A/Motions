// Metres, Y up. Only the door, chain, lights, screen and actor need live transforms.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function random(seed) {
  let n = seed;
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export function painted(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function fade(c, w, h) {
  const gradient = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(0.45, 'rgba(255,255,255,.48)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = gradient;
  c.fillRect(0, 0, w, h);
}

// Maps already distributed in Motions/assets/momo-games/img/games. See pbr/CREDITS.md.
export async function surfaces(pbrBase, selection) {
  const loader = new T.TextureLoader();
  const skins = {
    plaster: 'painted_plaster_wall',
    tile: 'terrazzo_tiles',
    parquet: 'old_wood_floor',
    textile: 'denim_fabric',
    wood: 'wood_table_worn',
    metal: 'green_metal_rust',
    door: '../takeout/door',
    hallway: '../takeout/wall',
    dado: '../takeout/dado',
    concrete: 'cracked_concrete',
    damp: 'tongzilou_floor',
    green: 'tongzilou_dado',
  };
  const base = new URL(pbrBase, document.baseURI);
  const result = {};
  const active = selection ?? [
    'plaster',
    'tile',
    'parquet',
    'textile',
    'wood',
    'metal',
    'door',
    'hallway',
    'dado',
  ];
  await Promise.all(
    active.map(async (key) => {
      const name = skins[key];
      const image = name.startsWith('..') ? name : name + '_diff';
      const rough = name.startsWith('tongzilou_');
      const [map, detail] = await Promise.all(
        [image, name + (rough ? '_rough' : '_nor')].map(async (file) => {
          const tex = await loader.loadAsync(new URL(file + '.jpg', base).href);
          tex.wrapS = tex.wrapT = T.RepeatWrapping;
          tex.anisotropy = 4;
          return tex;
        }),
      );
      map.colorSpace = T.SRGBColorSpace;
      result[key] = rough ? { map, roughnessMap: detail } : { map, normalMap: detail };
    }),
  );
  result.fade = painted(128, 128, fade);
  return result;
}

export function release(scene, assets) {
  const resources = new Set();
  for (const group of Object.values(assets)) {
    if (group.isTexture) resources.add(group);
    else for (const map of Object.values(group)) if (map.isTexture) resources.add(map);
  }
  scene.traverse((o) => {
    if (o.shadow) resources.add(o.shadow);
    if (o.material) {
      const m = o.material;
      resources.add(m);
      for (const texture of [m.map, m.normalMap, m.roughnessMap, m.aoMap]) if (texture) resources.add(texture);
    }
    if (o.geometry && !o.isSprite) resources.add(o.geometry);
  });
  for (const resource of resources) resource.dispose();
  scene.clear();
}

export function kit(parent, textures) {
  const cache = new Map();
  const put = (g, material, x, y, z) => {
    const mesh = new T.Mesh(g, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = !material.transparent && !material.isMeshBasicMaterial;
    parent.add(mesh);
    return mesh;
  };
  function material(color, type, options) {
    const key = [color, type].join('/');
    if (!cache.has(key)) {
      const m = new T.MeshStandardMaterial({ color, ...textures[type], ...options });
      cache.set(key, m);
    }
    return cache.get(key);
  }
  const solid = (color) => (typeof color === 'object' ? color : material(color, 'solid'));
  const tex = (type, color = 0xffffff) =>
    material(color, type, {
      roughness: type === 'tile' ? 0.46 : type === 'door' ? 0.38 : 0.78,
      normalScale: new T.Vector2(0.48, 0.48),
      metalness: ['metal', 'door'].includes(type) ? 0.28 : 0,
    });
  const polish = (color) => material(color, 'polish', { metalness: 0.44, roughness: 0.29 });
  const lit = (color) => new T.MeshBasicMaterial({ color, toneMapped: false });
  function box(x, y, z, w, h, d, m, frequency = 0) {
    const g = new T.BoxGeometry(w, h, d);
    // Keep wood grain and wall texture at the same world scale on perpendicular faces.
    if (frequency > 0) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const a = i < 8 ? d : w,
          b = i >= 8 && i < 16 ? d : h;
        uv.setXY(i, uv.getX(i) * frequency * a, uv.getY(i) * frequency * b);
      }
    }
    return put(g, solid(m), x, y, z);
  }
  function padded(x, y, z, w, h, d, r, m) {
    const shape = new T.BoxGeometry(w, h, d, 4, 4, 4);
    const { position, normal, uv } = shape.attributes;
    const half = new T.Vector3(w / 2, h / 2, d / 2);
    const core = half.clone().subScalar(r);
    const point = new T.Vector3(),
      center = new T.Vector3(),
      offset = new T.Vector3();
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      for (const dim of ['x', 'y', 'z']) {
        if (Math.abs(point[dim]) < half[dim] * 0.8) point[dim] = Math.sign(point[dim]) * core[dim];
      }
      center.copy(point).clamp(core.clone().negate(), core);
      offset.subVectors(point, center).normalize();
      point.copy(center).addScaledVector(offset, r);
      position.setXYZ(i, ...point);
      normal.setXYZ(i, ...offset);
      const face = Math.floor(i / 25);
      const u = face < 2 ? 'z' : 'x',
        v = face >= 2 && face < 4 ? 'z' : 'y';
      uv.setXY(i, point[u] + half[u], point[v] + half[v]);
    }
    shape.userData.rounded = true;
    return put(shape, solid(m), x, y, z);
  }
  function pole(x, y, z, r, h, m, r2 = r, segments = 20) {
    return put(new T.CylinderGeometry(r, r2, h, segments), solid(m), x, y, z);
  }
  function rod(a, b, r, m, n = 10) {
    const u = new T.Vector3(...a),
      v = new T.Vector3(...b);
    const mid = u.clone().lerp(v, 0.5),
      delta = v.sub(u);
    const part = pole(...mid, r, delta.length(), m, r, n);
    part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
    return part;
  }
  function ring(x, y, z, r, t, m, segments = 30) {
    return put(new T.TorusGeometry(r, t, 6, segments), solid(m), x, y, z);
  }
  function oval(x, y, z, w, h, d, m) {
    const part = put(new T.SphereGeometry(1, 20, 10), solid(m), x, y, z);
    part.scale.set(w / 2, h / 2, d / 2);
    return part;
  }
  function cable(points, r, m) {
    return put(
      new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), 24, r, 6),
      solid(m),
      0,
      0,
      0,
    );
  }
  function shade(x, y, z, w, d, opacity = 0.83) {
    const m = new T.MeshBasicMaterial({
      map: textures.fade,
      transparent: true,
      depthWrite: false,
      color: 0x050205,
      opacity,
    });
    const p = put(new T.PlaneGeometry(w, d), m, x, y + 0.002, z);
    p.rotation.x = -Math.PI / 2;
    return p;
  }
  function glow(x, y, z, w, h, color, opacity = 0.38) {
    const m = new T.SpriteMaterial({
      map: textures.fade,
      color,
      opacity,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    });
    const spot = new T.Sprite(m);
    spot.position.set(x, y, z);
    spot.scale.set(w, h, 1);
    parent.add(spot);
  }
  function child(x, y, z, yaw = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    parent.add(g);
    return kit(g, textures);
  }
  function point(x, y, z, color, power, range) {
    const l = new T.PointLight(color, power, range);
    l.position.set(x, y, z);
    parent.add(l);
    return l;
  }
  function key(pos, target, color, intensity, angle, range) {
    const l = new T.SpotLight(color, intensity, range, angle, 0.65, 2);
    l.position.set(...pos);
    l.target.position.set(...target);
    l.castShadow = true;
    l.shadow.mapSize.set(1024, 1024);
    l.shadow.camera.near = 0.075;
    l.shadow.camera.far = range;
    l.shadow.bias = -0.00016;
    l.shadow.normalBias = 0.005;
    l.shadow.radius = 3;
    parent.add(l, l.target);
    return l;
  }
  return {
    parent,
    put,
    box,
    padded,
    pole,
    ring,
    rod,
    cable,
    shade,
    glow,
    oval,
    child,
    tex,
    lit,
    polish,
    point,
    key,
  };
}

// Merge opaque pieces in local space. A stack of books and a keyboard cost at most
// one draw per surface class. The dynamic door keeps its own local batches.
export function batch(root) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const batches = new Map(),
    pieces = [];
  root.traverse((obj) => {
    if (!obj.isMesh || obj.material.transparent || obj.userData.live) return;
    const m = obj.material;
    const key = [m.type, m.map?.id, m.normalMap?.id, m.metalness, m.roughness, m.side, m.toneMapped].join(':');
    if (!batches.has(key)) batches.set(key, { m, parts: [] });
    const g = obj.geometry;
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, obj.matrixWorld));
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) m.color.toArray(colors, i);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    batches.get(key).parts.push(g);
    pieces.push(obj);
  });
  for (const { m, parts } of batches.values()) {
    const material = m.clone();
    material.color.set(0xffffff);
    material.vertexColors = true;
    const geometry = mergeGeometries(parts);
    const obj = new T.Mesh(geometry, material);
    obj.castShadow = obj.receiveShadow = !material.isMeshBasicMaterial;
    root.add(obj);
  }
  for (const piece of pieces) {
    piece.removeFromParent();
    piece.geometry.dispose();
    piece.material.dispose();
  }
}
