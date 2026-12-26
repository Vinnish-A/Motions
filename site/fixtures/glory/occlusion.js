// Deterministic packing of the room's fixed planar faces for the offline contact bake.
// The probe positions used by tools/bake_glory_rooms.py come from these same meshes.
import * as T from 'three';

const SIZE = 2048;
const BORDER = 3;
const density = 72;
const vec = () => new T.Vector3();

export function unwrap(group) {
  group.updateWorldMatrix(true, true);
  const charts = [];
  group.traverse((o) => {
    if (!o.isMesh || o.material.transparent || o.material.isMeshBasicMaterial || o.userData.live) return;
    const geo = o.geometry;
    const position = geo.attributes.position;
    const uv = new T.BufferAttribute(new Float32Array(position.count * 2), 2);
    geo.setAttribute('uv1', uv);
    if (geo.type !== 'BoxGeometry' || geo.userData.rounded) return;
    for (let i = 0; i < 24; i += 4) {
      const pt = (index) =>
        vec()
          .fromBufferAttribute(position, i + index)
          .applyMatrix4(o.matrixWorld);
      const origin = pt(0),
        du = pt(1).sub(origin),
        dv = pt(2).sub(origin);
      const width = du.length(),
        height = dv.length();
      if (width * height < 0.0025) continue;
      const normal = dv.clone().cross(du).normalize();
      const center = origin.clone().addScaledVector(du, 0.5).addScaledVector(dv, 0.5);
      // Ignore the invisible back faces of the building shell.
      if (
        center.y < -0.02 ||
        center.y > 2.716 ||
        center.z < -4.829 ||
        (Math.abs(center.x) > 2.42 && center.z < 0) ||
        center.z > 3.015
      )
        continue;
      const rate = (center.z > 0 ? 0.59 : Math.min(1.55, 1 / Math.sqrt(width * height))) * density;
      const w = Math.max(2, Math.round(width * rate));
      const h = Math.max(2, Math.round(height * rate));
      charts.push({ uv, i, origin, du, dv, normal, w, h });
    }
  });
  charts.sort((a, b) => b.h - a.h || b.w - a.w);
  let x = 0,
    y = 0,
    rowHeight = 0;
  for (const chart of charts) {
    const { uv, i, w, h } = chart;
    if (x + w + 2 * BORDER > SIZE) {
      x = 0;
      y += rowHeight;
      rowHeight = 0;
    }
    if (y + h + 2 * BORDER > SIZE - 8) throw new RangeError('Ambient occlusion atlas overflow');
    chart.x = x + BORDER;
    chart.y = y + BORDER;
    for (let n = 0; n < 4; n++) {
      const u = (chart.x + 0.5 + (w - 1) * (n % 2)) / SIZE;
      const v = 1 - (chart.y + 0.5 + (h - 1) * (n >> 1)) / SIZE;
      uv.setXY(i + n, u, v);
    }
    x += w + 2 * BORDER;
    rowHeight = Math.max(rowHeight, h + 2 * BORDER);
  }
  return { charts, size: SIZE, border: BORDER };
}

// Keep contact shading independent of the number of live lights. The stock AO pass
// only darkens indirect lighting, which leaves a bright seam under every desk lamp.
function shadeContacts(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <aomap_fragment>',
    `
    #include <aomap_fragment>
    #ifdef USE_AOMAP
      reflectedLight.directDiffuse *= mix(1.,ambientOcclusion,.75);
      reflectedLight.directSpecular *= mix(1.,ambientOcclusion,.6);
    #endif`,
  );
}

export function shadeFlat(root, map) {
  map.channel = 1;
  map.anisotropy = 4;
  root.traverse((o) => {
    if (!o.geometry?.attributes.uv1) return;
    o.material.aoMap = map;
    o.material.onBeforeCompile = shadeContacts;
  });
}
