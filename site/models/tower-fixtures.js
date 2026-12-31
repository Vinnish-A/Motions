// 筒子楼常设件。门边局部 +Z 朝走廊，Y 从地坪起算，横管吊架从顶板向下量。单位米。
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const halfPi = Math.PI / 2;
const merge = parts => mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g));
function mesh(geometry, material, cast = true) {
  const part = new T.Mesh(geometry, material);
  part.castShadow = cast;
  part.receiveShadow = true;
  return part;
}

// 将同一刚件的角铁、管件、箍带合批。按实际长度展开管壁，锈点不随管长拉伸。
function ironwork() {
  const parts = [];
  function put(g, color, x, y, z) {
    const { position } = g.attributes, rgb = new T.Color(color);
    const shades = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
    for (let i = 0; i < position.count; i++) shades.setXYZ(i, rgb.r, rgb.g, rgb.b);
    parts.push(g.setAttribute('color', shades).translate(x, y, z));
  }
  function box(color, x, y, z, w, h, d) {
    const g = new T.BoxGeometry(w, h, d);
    const { uv, position: p, normal: n } = g.attributes;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, x + (n.getX(i) ? p.getZ(i) : p.getX(i)), y + (n.getY(i) ? p.getZ(i) : p.getY(i)));
    put(g, color, x, y, z);
  }
  function pipe(color, x, y, z, r, length, axis = 'y', sides = 10) {
    const g = new T.CylinderGeometry(r, r, length, sides);
    const { uv } = g.attributes;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, z + 2 * Math.PI * r * uv.getX(i), x + y + length * uv.getY(i));
    if (axis === 'x') g.rotateZ(halfPi);
    if (axis === 'z') g.rotateX(halfPi);
    put(g, color, x, y, z);
  }
  function rim(color, width, height, opening, centerY, holeY, z, thickness) {
    const corners = (w, h, y) => [
      new T.Vector2(-w, y - h), new T.Vector2(-w, y + h),
      new T.Vector2(w, y + h), new T.Vector2(w, y - h)
    ];
    const shape = new T.Shape(corners(width / 2, height / 2, 0));
    shape.holes.push(new T.Path(corners(opening / 2, opening / 2, holeY - centerY)));
    put(new T.ExtrudeGeometry(shape, { depth: thickness, bevelSize: .001, bevelThickness: .001,
      bevelSegments: 1 }), color, 0, centerY, z);
  }
  return { box, pipe, rim, build: () => merge(parts) };
}

const rust = 0x9a6742, steel = 0xb3b5ab, seam = 0x383632;

// 上下双管躲开晾衣绳，从梁底穿过。吊杆落在两端螺母上，鞍座把下管托起。
function mains() {
  const { pipe, box, build } = ironwork();
  for (const [y, radius, tint, offset] of [[-.34, .034, rust, .52], [-.41, .022, steel, 1.12]]) {
    pipe(tint, 0, y, .14, radius, 36, 'x', 14);
    for (let x = -15; x <= 15; x += 5) {
      pipe(tint, x + offset, y, .14, radius + .006, .094, 'x');
      for (const edge of [-.043, .043])
        pipe(rust, x + offset + edge, y, .14, radius + .01, .013, 'x');
      pipe(steel, x, y, .14, radius + .004, .032, 'x');
    }
  }
  for (let x = -15; x <= 15; x += 5) {
    box(steel, x, -.205, .14, .083, .01, .148);
    for (const z of [.089, .191]) {
      pipe(steel, x, -.332, z, .005, .244, 'y', 6);
      pipe(rust, x, -.452, z, .011, .014, 'y', 6);
    }
    box(rust, x, -.441, .14, .042, .012, .13);
    box(steel, x, -.381, .14, .032, .006, .041);
  }
  return build();
}

// 铁皮门向观察窗内折边，字轮、玻璃和压边各有自己的深度。箱底中心高 1.34 米。
function cabinet(height) {
  const { pipe, box, rim, build } = ironwork();
  const paint = 0x9ca999;
  box(paint, 0, 1.52, .045, .27, .36, .09);
  box(seam, 0, 1.52, .091, .265, .355, .004);
  // 门盖四周折回箱体，底下留一圈暗缝。
  rim(paint, .265, .354, .18, 1.52, 1.568, .094, .022);
  rim(paint, .198, .198, .178, 1.568, 1.568, .116, .005);
  rim(seam, .18, .18, .166, 1.568, 1.568, .112, .007);
  for (const sign of [-1, 1]) {
    pipe(steel, -.136, 1.52 + sign * .117, .108, .008, .046);
    for (const y of [1.363, 1.677]) pipe(steel, sign * .116, y, .119, .005, .005, 'z', 6);
  }
  pipe(steel, .11, 1.451, .121, .013, .008, 'z');
  box(seam, .11, 1.451, .126, .003, .013, .003);

  // 上出线口有护口，旁边立管用扁铁和墙面固定，管脚让开踢脚线。
  for (const x of [-.045, .045]) {
    pipe(steel, x, (height + 1.7) / 2, .042, .012, height - 1.7);
    pipe(rust, x, 1.714, .042, .019, .03);
    pipe(steel, x, 2.14, .042, .016, .02);
  }
  box(rust, 0, 2.14, .014, .14, .02, .028);
  pipe(rust, .18, height / 2, .061, .014, height);
  for (const y of [.36, 1.93]) {
    box(steel, .18, y, .024, .028, .024, .048);
    pipe(steel, .18, y, .061, .018, .025);
  }
  pipe(rust, .18, .57, .061, .02, .062, 'y', 8);
  return build();
}

// 共用一张小图集。每户只换五片弧面的 UV，不从游戏种子、房号或解谜状态取读数。
function dialMaterial(maxAniso) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#bab49c'; ctx.fillRect(0, 0, 384, 384);
  ctx.fillStyle = '#302e28'; ctx.textAlign = 'center';
  ctx.font = '35px "SimSun","Songti SC",serif'; ctx.fillText('单相电度表', 192, 62);
  ctx.font = '23px serif'; ctx.fillText('220V  5(10)A  50Hz', 192, 228); ctx.fillText('DD28   kWh', 192, 352);
  ctx.fillRect(22, 84, 340, 111); ctx.fillRect(55, 252, 274, 38);
  ctx.fillStyle = '#aaa899'; ctx.fillRect(55, 265, 274, 13);
  ctx.fillStyle = '#a3241c'; ctx.fillRect(166, 265, 27, 13);
  ctx.font = 'bold 41px serif';
  for (let i = 0; i < 10; i++) {
    for (const x of [384, 448]) {
      ctx.fillStyle = x === 384 ? '#141312' : '#74231b';
      ctx.fillRect(x, i * 51, 64, 51);
      ctx.fillStyle = '#e5dfd1'; ctx.fillText(String(i), x + 32, i * 51 + 40);
    }
  }
  ctx.fillStyle = '#ccb859'; ctx.beginPath();
  ctx.moveTo(64, 387); ctx.lineTo(125, 508); ctx.lineTo(3, 508); ctx.fill();
  ctx.fillStyle = '#27261c';
  ctx.fill(new Path2D('M68 425 L48 465 H65 L55 497 L88 452 H69 L81 425 Z'));
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = maxAniso;
  return new T.MeshStandardMaterial({ map, roughness: .64, alphaTest: .5 });
}

function dial(index) {
  const patch = (g, x, y, w, h) => {
    const { uv } = g.attributes;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (x + uv.getX(i) * w) / 512, 1 - (y + (1 - uv.getY(i)) * h) / 512);
    return g;
  };
  const parts = [
    patch(new T.PlaneGeometry(.176, .178), 2, 2, 380, 380).translate(0, 1.568, .094),
    patch(new T.PlaneGeometry(.045, .045), 0, 384, 128, 128).translate(0, 1.405, .1178)
  ];
  const reading = String((14752 + 37781 * index) % 90000 + 10000);
  for (let i = 0; i < 5; i++) {
    const wheel = new T.PlaneGeometry(.027, .045, 1, 4);
    const { position: p } = wheel.attributes;
    for (let j = 0; j < p.count; j++) p.setZ(j, .005 * Math.cos(p.getY(j) * 65));
    wheel.computeVertexNormals();
    patch(wheel, i === 4 ? 450 : 386, Number(reading[i]) * 51 + 1, 60, 49);
    parts.push(wheel.translate((i - 2) * .03, 1.592, .095));
  }
  return merge(parts);
}

function shoeRack() {
  const { pipe, box, build } = ironwork();
  for (const x of [-.266, .266]) {
    for (const z of [.056, .202]) {
      box(rust, x, .2, z, .019, .4, .018);
      box(seam, x, .009, z, .023, .018, .022);
    }
    for (const y of [.056, .32]) box(rust, x, y, .129, .018, .026, .146);
  }
  for (const y of [.056, .32]) {
    for (const z of [.056, .202]) box(rust, 0, y, z, .532, .022, .017);
    for (const z of [.089, .116, .143, .17]) pipe(steel, 0, y + .006, z, .005, .53, 'x', 6);
  }
  return build();
}

// 脚圈、斜壁、外翻卷边、内壁和盆底由同一个闭合截面旋出。
function bowl() {
  const section = [[0,.008],[.104,.008],[.105,.001],[.109,0],[.113,.001],[.114,.008],
    [.128,.011],[.138,.02],[.162,.105],[.169,.129],[.176,.134],[.183,.132],
    [.184,.127],[.188,.128],[.188,.136],[.184,.14],[.172,.14],[.165,.134],
    [.156,.106],[.133,.024],[.126,.016],[0,.016]];
  return new T.LatheGeometry(section.map(p => new T.Vector2(...p)), 40);
}

function splash() {
  const patch = new T.RingGeometry(0, 1, 96, 3);
  const p = patch.attributes.position;
  const tint = new T.BufferAttribute(new Float32Array(p.count * 4), 4);
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getY(i), p.getX(i));
    const u = Math.hypot(p.getX(i), p.getY(i));
    const r = 1 + .13 * Math.sin(5 * a) + .07 * Math.sin(9 * a + .2) + .08 * Math.cos(3 * a);
    p.setXY(i, .238 * Math.cos(a) * r * u, .16 * Math.sin(a) * r * u);
    tint.setXYZW(i, 1, 1, 1, 1 - T.MathUtils.smoothstep(u, .51, 1));
  }
  return patch.setAttribute('color', tint).rotateX(-halfPi);
}

export function towerFixtures(pbr, mats, maxAniso, height) {
  const metal = new T.MeshStandardMaterial({ vertexColors: true, map: pbr.rust04Diff,
    normalMap: pbr.rust04Nor, normalScale: new T.Vector2(.27, .27),
    metalness: .48, metalnessMap: pbr.rust04Metal, roughnessMap: pbr.rust04Rough, roughness: .86 });
  const glass = new T.MeshStandardMaterial({ color: 0x95b3b8, roughness: .18, transparent: true, opacity: .19, depthWrite: false });
  const main = mesh(mains(), metal), rack = mesh(shoeRack(), metal);
  const housing = mesh(cabinet(height), metal);
  const cover = mesh(new T.BoxGeometry(.17, .174, .003).translate(0, 1.568, .11), glass, false);
  const face = dialMaterial(maxAniso);
  const basin = mesh(bowl(), mats.redPlastic);
  const water = new T.MeshStandardMaterial({ color: 0x55231e, roughness: .1 });
  basin.add(mesh(new T.CircleGeometry(.142, 40).rotateX(-halfPi).translate(0, .055, 0), water, false));
  const film = mats.wetPuddle.clone();
  film.vertexColors = true;
  film.depthWrite = false;
  const spill = mesh(splash(), film, false);
  let serial = 0;
  return {
    pipes(group, ceilingY, wallZ) {
      const run = main.clone();
      run.position.set(0, ceilingY, -wallZ);
      group.add(run);
    },
    dressBay(group, hasRack) {
      const meter = housing.clone();
      meter.add(mesh(dial(serial++), face, false), cover.clone());
      meter.position.x = .84;
      group.add(meter);
      if (hasRack) {
        const frame = rack.clone();
        frame.position.x = -.92;
        group.add(frame);
      }
      const redBasin = basin.clone(), wetSpot = spill.clone();
      redBasin.position.set(.78, 0, .22);
      wetSpot.position.set(.82, .002, .265);
      redBasin.visible = wetSpot.visible = false;
      group.add(redBasin, wetSpot);
      return { redBasin, wetSpot };
    }
  };
}
