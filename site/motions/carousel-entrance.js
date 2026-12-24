// 314 的登场，每局一次：地板从底下被顶两下，掀开；她冒出一个头，盯着门口，歪头，缩回去；
// 再整个人蹿出来，半空中地板在脚下合上，落地蹲一下，站直。结束的姿势就是第一支舞的起势。
// 起：她在地板底下，看不见。占用全身和这块地板。被打断时停止取样即可，地板留在哪算哪。
// 时间按登场曲的拍子排（140 BPM，第一拍前有 0.08 秒）；宿主按 CUES 配声音和灯光。
import { drivePose, standing } from './carousel-dance.js';

export const entranceId = 'act5_314_entrance';
export const BEAT = 60 / 140;
const at = (n) => 0.08 + n * BEAT;
export const CUES = { knock: 0, again: at(1), pop: at(2), tilt: at(3), duck: at(3.6), leap: at(4), shut: at(4) + 0.68, land: at(6), dance: at(8) };

const { sin, cos, exp, abs, min, max, PI } = Math;
const clamp = (x) => max(0, min(1, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, w) => a.map((x, i) => x + (b[i] - x) * w);
const HIDDEN = -1.72, NECK = -1.13, APEX = 0.42;
// 从 HIDDEN 起跳，最高到 APEX，正好在 land 落地
const G = ((Math.sqrt(2 * (APEX - HIDDEN)) + Math.sqrt(2 * APEX)) / (CUES.land - CUES.leap)) ** 2;
const V0 = Math.sqrt(2 * G * (APEX - HIDDEN));

function rootY(t) {
  if (t < CUES.pop) return HIDDEN;
  if (t < CUES.duck) {
    const u = t - CUES.pop;
    return NECK + (HIDDEN - NECK) * exp(-u * 26) * cos(u * 30);   // 弹出来，过头一点再定住
  }
  if (t < CUES.leap) return NECK + (HIDDEN - NECK) * smooth((t - CUES.duck) / 0.13);
  if (t < CUES.land) { const u = t - CUES.leap; return HIDDEN + V0 * u - G * u * u / 2; }
  return 0;
}

export function entrancePose(t) {
  const p = standing();
  const both = (fn) => { fn('L', 1); fn('R', -1); };
  const u = t - CUES.leap;
  if (u < 0) {
    // 只露头：脸仰着对着玩家，不笑；歪头是一下扳过去的
    const tilt = smooth((t - CUES.tilt) / 0.07) * (1 - smooth((t - CUES.duck) / 0.08));
    p.headRx = -0.34; p.neckRx = -0.2; p.headRz = 0.5 * tilt; p.neckRz = 0.16 * tilt;
    p.smileMorph = 0;
    both((side, s) => { p['hand' + side] = [s * 0.2, 0.82, 0.06]; p['foot' + side] = [s * 0.1, 0, 0]; });
    return p;
  }
  // 出洞时像根炮弹，到最高处四肢一下张开，落地收成深蹲，再弹直
  const star = smooth((u - 0.34) / 0.16), fall = smooth((t - CUES.land + 0.16) / 0.16);
  const after = t - CUES.land;
  p.weight = 1 - smooth((after - 0.24) / 0.3);
  p.allowStraightArms = true;
  p.smileMorph = 0.95;
  p.hipDy = after < 0 ? -0.05 * fall : -0.05 - 0.3 * sin(PI * min(1, (after + 0.02) / 0.36));
  p.chestRx = 0.26 * fall; p.headRx = -0.12 * star - 0.2 * fall;
  p.headRz = 0.2 * star * (1 - fall);
  both((side, s) => {
    const rocket = [s * 0.17, 0.74, 0.03], open = [s * 0.52, 1.72, 0.1], squat = [s * 0.42, 0.74, 0.24];
    p['hand' + side] = lerp(lerp(rocket, open, star), squat, fall);
    p['finger' + side] = lerp(lerp([0, -1, 0], [s * 0.5, 0.85, 0], star), [s * 0.5, -0.5, 0.6], fall);
    p['palm' + side] = lerp([-s, 0, 0.2], [0, 0, 1], star);
    p['pole' + side] = lerp([s * 0.7, -0.7, -0.4], [s, -0.2, -0.3], star);
    p['grip' + side] = star > 0.5 ? 'fan' : 'flat';
    p['foot' + side] = lerp(lerp([s * 0.07, -0.02, 0], [s * 0.36, 0.17, 0.02], star), [s * 0.25, 0, 0], fall);
    p['kneePole' + side] = [s * (0.2 + 0.6 * star), 0, 1];
    p['footPitch' + side] = -0.9 * (1 - star) * (1 - fall);
  });
  return p;
}

// 这间屋的地面：中间一块是两扇能掀开的地板，合着的时候和四周是一整片。
// floor 是地面材质，size 是地面的 [宽, 深]，middle 是地面中心的 z，hole 是洞口中心 [x, z]。
export function entranceFloor(THREE, { floor, slab, size: [w, d], middle, hole: [hx, hz] }) {
  const HW = 0.45, HD = 0.42, THICK = 0.055, PIT = 0.44;
  const root = new THREE.Group();
  const uv = (x, z) => [x / w + 0.5, 0.5 - (z - middle) / d];
  function piece(x0, x1, z0, z1) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    g.rotateX(-PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) g.attributes.uv.setXY(i, ...uv(pos.getX(i), pos.getZ(i)));
    const m = new THREE.Mesh(g, floor); m.receiveShadow = true; root.add(m);
  }
  const L = -w / 2, R = w / 2, N = middle - d / 2, F = middle + d / 2;
  piece(L, R, N, hz - HD); piece(L, R, hz + HD, F);
  piece(L, hx - HW, hz - HD, hz + HD); piece(hx + HW, R, hz - HD, hz + HD);

  // 洞里：四壁是水泥，底是黑的，挡住她还没出来的那一截
  const wall = slab.clone(); wall.side = THREE.BackSide;
  const pit = new THREE.Mesh(new THREE.BoxGeometry(HW * 2, PIT, HD * 2),
    [wall, wall, wall, new THREE.MeshBasicMaterial({ color: 0x020202, side: THREE.BackSide }), wall, wall]);
  pit.geometry.groups.splice(2, 1);   // 上面敞着
  pit.position.set(hx, -PIT / 2, hz); root.add(pit);

  const flaps = [1, -1].map((s) => {
    const g = new THREE.BoxGeometry(HW, THICK, HD * 2);
    g.translate(s * HW / 2, -THICK / 2, 0);
    const pos = g.attributes.position;
    for (let i = 8; i < 12; i++) g.attributes.uv.setXY(i, ...uv(hx - s * HW + pos.getX(i), hz + pos.getZ(i)));
    const hinge = new THREE.Group(); hinge.position.set(hx - s * HW, 0, hz);
    const m = new THREE.Mesh(g, [slab, slab, floor, slab, slab, slab]); m.receiveShadow = true;
    hinge.add(m); root.add(hinge);
    return { s, hinge };
  });

  // 碎块：两次掀开各崩一批，落地以后留在原处
  const N_CHIP = 26, dummy = new THREE.Object3D();
  const chips = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.5, 0.8), slab, N_CHIP);
  chips.frustumCulled = false; root.add(chips);
  const rnd = (i, k) => { const x = sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  const shards = Array.from({ length: N_CHIP }, (_, i) => {
    const a = rnd(i, 1) * PI * 2, v = 0.5 + rnd(i, 2) * 1.1, up = 1.9 + rnd(i, 3) * 2.2;
    const x = hx + cos(a) * HW * 0.9, z = hz + sin(a) * HD * 0.9, air = (2 * up) / 9.8;
    const inside = (v0, lo, hi) => max(lo, min(hi, v0));
    const x1 = inside(x + cos(a) * v * air, -0.62, 1.3), z1 = inside(z + sin(a) * v * air, 0.25, 2.4);
    return { from: i % 2 ? CUES.pop : CUES.leap, x, z, x1, z1, up, air, size: 0.018 + rnd(i, 4) * 0.04, spin: 6 + rnd(i, 5) * 12, yaw: a };
  }).map((c) => (abs(c.x1 - hx) < HW && abs(c.z1 - hz) < HD ? { ...c, z1: hz - HD - 0.12 } : c));

  // 灰
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g2 = cv.getContext('2d'), rg = g2.createRadialGradient(32, 32, 2, 32, 32, 31);
  rg.addColorStop(0, 'rgba(255,255,255,.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  g2.fillStyle = rg; g2.fillRect(0, 0, 64, 64);
  const puffMap = new THREE.CanvasTexture(cv);
  const puffs = Array.from({ length: 16 }, (_, i) => {
    const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffMap, color: 0xb8aa96, transparent: true, opacity: 0, depthWrite: false }));
    p.userData.a = (i / 16) * PI * 2 + rnd(i, 6); root.add(p); return p;
  });

  function lift(t) {   // 地板掀开的角度
    const bump = (from, a) => (t < from ? 0 : a * exp(-(t - from) * 9) * abs(cos((t - from) * 17)));
    if (t < CUES.pop) return max(bump(CUES.knock, 0.13), bump(CUES.again, 0.24));
    const slam = (from, to) => 1.66 * (1 - clamp((t - from) / (to - from)) ** 2);
    if (t < CUES.duck) return 1.66 * smooth((t - CUES.pop) / 0.07) + 0.12 * sin((t - CUES.pop) * 34) * exp(-(t - CUES.pop) * 7);
    if (t < CUES.leap) return slam(CUES.duck + 0.05, CUES.leap - 0.01);
    if (t < CUES.shut - 0.24) return 1.66 * smooth((t - CUES.leap) / 0.05);
    if (t < CUES.shut) return slam(CUES.shut - 0.24, CUES.shut);
    return bump(CUES.shut, 0.1) * (t < CUES.land ? 1 : 0);
  }
  // t 为 null：还没人动过；Infinity：登场早就演完了，只剩一地碎渣和没对齐的地板
  function pose(t) {
    const fresh = t == null, a = fresh ? 0 : t === Infinity ? 0 : lift(t);
    const broken = !fresh && t >= CUES.shut;
    flaps.forEach(({ s, hinge }, i) => {
      hinge.rotation.z = s * a; hinge.position.y = broken ? [0.004, -0.007][i] : 0;
      hinge.rotation.x = broken ? [0.012, -0.009][i] : 0;
    });
    shards.forEach((c, i) => {
      const u = fresh ? -1 : t - c.from, k = clamp(u / c.air), f = k * c.air;
      dummy.position.set(c.x + (c.x1 - c.x) * k, max(c.size * 0.25, c.up * f - 4.9 * f * f), c.z + (c.z1 - c.z) * k);
      dummy.rotation.set(k < 1 ? c.spin * f : 0, c.yaw + c.spin * f, 0);
      dummy.scale.setScalar(u < 0 ? 0 : c.size); dummy.updateMatrix(); chips.setMatrixAt(i, dummy.matrix);
    });
    chips.instanceMatrix.needsUpdate = true;
    const hit = fresh || t === Infinity ? null : [CUES.land, CUES.leap, CUES.pop, CUES.again, CUES.knock].find((c) => t >= c);
    puffs.forEach((p) => {
      const u = hit == null ? 9 : t - hit, k = clamp(u / 0.8), r = 0.38 + 0.6 * (1 - (1 - k) ** 3);
      p.position.set(hx + cos(p.userData.a) * r, 0.05 + 0.3 * k, hz + sin(p.userData.a) * r * 0.9);
      p.scale.setScalar(0.45 + 0.75 * k); p.material.opacity = 0.17 * (1 - k);
    });
  }
  pose(null);
  return { root, pose };
}

export function driveEntrance(THREE, dancer, floor, t, resetSprings, solveLimbIK) {
  floor.pose(t);
  dancer.root.position.y = rootY(t);
  return drivePose(THREE, dancer, entrancePose(t), 1, resetSprings, solveLimbIK);
}
