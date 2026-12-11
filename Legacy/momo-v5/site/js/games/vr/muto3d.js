// 一二三木头人，第一人称 3D 版（她的出租屋，夜里，下雨）。muto.js 从这里启动。
// 节拍跟 2D 一一对应（见 muto.js 顶上的注释），只是换成你站在她屋里：
//   开场：她站在窗前对着你说规矩 →「三、二、一」（她念，大字，钟摆一声）→「闭上眼睛」（全黑，屋里的声音几乎没了，她趁黑转过去面对窗户）
//   第 1 轮：她背对你数「一、二、三，木头人」，你往她那边走；「木头人」她转过来，正常地转，有点得意。你不能动（走、转身、拖动看都算动）
//   第 2 轮：她一下就「转」过来了：身子还对着窗，头拧到背后来看你（骨头响 + 音乐被拖住走调）；
//            你定着的时候，你自己往前迈了一步（你脚下一声脚步，画面晃一下，不算你动）。谁也不说什么
//   第 3 轮：数得又慢又低，「二」是机器的声音；窗外站着一个黑影（玻璃响一下）；字从「一」跳到「三」：
//            前一刻屋里真正的静音，「三」那一帧她贴在你脸前（WW.fx.hit：真眼睛 + 刺耳声，8 秒）；硬切回来，你已经站在她桌子跟前了
//   动了：她贴着你说一句，下一帧你又回到门口（起点）。没动：她说一句
//   该你了：换你数。背过身去（或者按住空格闭眼），数「一、二、三」：她只在你看不见的时候动，一顿一顿地跳过来，每跳一下脚步就在她落脚的地方响
//            （戴耳机就在你身后）；第一次先是她桌前的椅子响了一下。你转回来看她：她定在新的地方（咯 1→3），一次比一次近；
//            第三次数完，转回来只看见她站在近处；
//            第四次数的时候什么声音都没有；最后一次回头那一帧，她才回到桌前写字，像什么都没发生过；你的脚步声没了，她屏幕上那条木头人的跑道上，你的纸人不见了
//   结果、导演钩子、没理你的两条出口（轮间 20 秒没动静；该你了 40 秒没动静）
import { mount, createPlayer, loadVRM, THREE } from './engine.js';
import { createPenCup } from '../../stage/pen-cup.js';
import { START, HER_START as HER0, START_DISTANCE, REACH_DISTANCE, WALK_SPEED, SCARE_MS, cutToBlack } from '../muto-rules.js';

const WW = window.WW;
const G = WW.games, A = G.audio, el = G._el;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
const now = () => performance.now();
const isTouch = () => !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);

// ---------------------------------------------------------------- 房间（米；-z 是窗户那面墙）
const ROOM = { x0: -1.7, x1: 1.7, z0: -2.3, z1: 2.3, h: 2.55 };
const WIN = { a0: -1.45, a1: -0.25, y0: 0.9, y1: 2.05 };
const DOOR = { a0: 0.55, a1: 1.4, y1: 2.05 };
const DESK = { x0: 0.05, x1: 1.62, z0: -2.3, z1: -1.7, top: 0.75 };
const CHAIR = { x: 0.72, z: -1.32 };
const BED = { x0: -1.7, x1: -0.82, z0: -0.95, z1: 1.15 };
const AT_DESK = { x: 1.18, z: -1.2 };            // 第 3 轮以后你站的地方：她桌子跟前
const CORNER = { x: -1.4, z: 2.0 };              // 角落里面朝墙的那个人（房主本人）

// ---------------------------------------------------------------- 贴图（自己画的，都很小）
function noiseFill(c, w, h, base, amt, seed = 1) {
  const d = c.getImageData(0, 0, w, h); let s = seed * 9973;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < d.data.length; i += 4) { const n = (r() - 0.5) * amt; d.data[i] = base[0] + n; d.data[i + 1] = base[1] + n; d.data[i + 2] = base[2] + n; d.data[i + 3] = 255; }
  c.putImageData(d, 0, 0);
}
const TEX = {
  floor(c, w, h) {   // 木地板：一条一条，深浅不一，缝是黑的
    noiseFill(c, w, h, [92, 72, 56], 14, 3);
    for (let i = 0; i < 4; i++) {
      const y = i * h / 4;
      c.fillStyle = `rgba(${[60, 40, 30][i % 3]},${[44, 30, 22][i % 3]},${[34, 24, 18][i % 3]},${0.18 + (i % 2) * 0.12})`; c.fillRect(0, y, w, h / 4);
      c.fillStyle = 'rgba(16,10,8,.9)'; c.fillRect(0, y, w, 1);
      const cut = (i * 37) % w; c.fillRect(cut, y, 1, h / 4);
      c.strokeStyle = 'rgba(40,26,18,.35)'; c.beginPath();
      for (let k = 0; k < 3; k++) { c.moveTo(0, y + 4 + k * 5); c.bezierCurveTo(w * 0.3, y + 2 + k * 5, w * 0.7, y + 7 + k * 5, w, y + 4 + k * 5); }
      c.stroke();
    }
  },
  wall(c, w, h) {    // 发黄的白墙纸，竖的暗纹，下面脏一点
    noiseFill(c, w, h, [178, 176, 166], 10, 5);
    for (let x = 0; x < w; x += 8) { c.fillStyle = 'rgba(120,118,104,.10)'; c.fillRect(x, 0, 2, h); }
    const g = c.createLinearGradient(0, h * 0.6, 0, h); g.addColorStop(0, 'rgba(70,64,52,0)'); g.addColorStop(1, 'rgba(70,64,52,.28)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(90,84,70,.18)'; c.beginPath(); c.ellipse(w * 0.7, h * 0.3, 9, 14, 0.3, 0, 7); c.fill();   // 一块水渍
  },
  ceil(c, w, h) { noiseFill(c, w, h, [150, 150, 146], 8, 7); },
  wood(c, w, h) { noiseFill(c, w, h, [120, 96, 72], 12, 11); c.strokeStyle = 'rgba(70,50,36,.35)'; for (let y = 2; y < h; y += 5) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + (y % 3) - 1); c.stroke(); } },
  dark(c, w, h) { noiseFill(c, w, h, [40, 42, 48], 8, 13); },
  duvet(c, w, h) { noiseFill(c, w, h, [138, 150, 166], 10, 17); c.strokeStyle = 'rgba(80,92,110,.35)'; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0, i * 11 + 4); c.bezierCurveTo(w * 0.4, i * 11 + 9, w * 0.6, i * 11, w, i * 11 + 6); c.stroke(); } },
  sheet(c, w, h) { noiseFill(c, w, h, [190, 192, 196], 8, 19); },
  curtain(c, w, h) { // 绿灰的布帘，竖褶
    noiseFill(c, w, h, [84, 98, 88], 8, 23);
    for (let x = 0; x < w; x++) { const k = 0.5 + 0.5 * Math.sin(x / w * Math.PI * 7); c.fillStyle = `rgba(20,30,26,${0.42 * (1 - k)})`; c.fillRect(x, 0, 1, h); c.fillStyle = `rgba(190,210,196,${0.08 * k})`; c.fillRect(x, 0, 1, h); }
  },
  door(c, w, h) {
    noiseFill(c, w, h, [126, 112, 96], 8, 29);
    c.strokeStyle = 'rgba(50,40,30,.55)'; c.lineWidth = 2;
    c.strokeRect(w * 0.14, h * 0.07, w * 0.72, h * 0.38); c.strokeRect(w * 0.14, h * 0.52, w * 0.72, h * 0.4);
  },
  paper(c, w, h) { noiseFill(c, w, h, [214, 214, 206], 6, 31); c.fillStyle = 'rgba(60,70,90,.4)'; for (let y = 6; y < h; y += 5) c.fillRect(4, y, w - 8 - (y * 7) % 13, 1); },
};

// ---------------------------------------------------------------- 窗户：外面的夜（用直播房间画里窗外那一块）+ 玻璃上的雨
const GLASS_FS = `
uniform sampler2D tOut; uniform float uTime, uFlash, uFig; varying vec2 vUv;
float h1(float n){ return fract(sin(n * 91.345) * 47453.11); }
void main(){
  vec2 uv = vUv;
  float cols = 34.0, col = floor(uv.x * cols), fx = fract(uv.x * cols);
  float sp = .05 + h1(col) * .16, ph = h1(col + 7.1);
  float y = fract(uv.y + uTime * sp + ph);
  float drop = smoothstep(.06, 0., abs(fx - .5) - .12) * smoothstep(.0, .03, y) * (1. - smoothstep(.03, .22 + ph * .2, y));
  float bead = step(.86, h1(floor(uv.x * 60.) * 13. + floor(uv.y * 40.)));
  vec2 duv = uv + vec2((drop + bead * .5) * .012, drop * .02);
  vec3 c = texture2D(tOut, duv).rgb;
  c *= .55 + .45 * (1. - uv.y * .4);
  c += vec3(.10, .12, .16) * (drop * .7 + bead * .25);
  c += vec3(.55, .62, .78) * uFlash * (.6 + .4 * uv.y);
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;
const GLASS_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// ---------------------------------------------------------------- 她的屏幕：直播页（缩得很小），下面一条木头人的跑道，纸人跟着你走
function drawMonitor(c, w, h, s) {
  c.fillStyle = '#eef0f3'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, 11);
  c.fillStyle = '#3c6e91'; c.fillRect(5, 3, 26, 5);
  c.fillStyle = '#d9473a'; c.beginPath(); c.arc(36, 5.5, 2, 0, 7); c.fill();
  const vx = 5, vy = 15, vw = Math.round(w * 0.66), vh = Math.round(vw * 9 / 16);
  if (s.thumb) c.drawImage(s.thumb, vx, vy, vw, vh); else { c.fillStyle = '#20242c'; c.fillRect(vx, vy, vw, vh); }
  // 跑道（直播画面下沿那条互动条）
  const sy = vy + vh - 22;
  c.fillStyle = 'rgba(250,251,252,.95)'; c.fillRect(vx + 8, sy, vw - 16, 18);
  c.strokeStyle = '#b9c1ca'; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(vx + 18, sy + 10); c.lineTo(vx + vw - 34, sy + 10); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#c9a39a'; c.beginPath(); c.arc(vx + vw - 24, sy + 9, 6, 0, 7); c.fill();
  if (s.fig) {
    const fx = vx + 18 + (vw - 52) * clamp(s.prog, 0, 1);
    c.fillStyle = '#ffffff'; c.strokeStyle = '#8f99a4'; c.lineWidth = 1;
    c.beginPath(); c.arc(fx, sy + 4, 2.6, 0, 7); c.fill(); c.stroke();
    c.fillRect(fx - 2.5, sy + 7, 5, 6); c.strokeRect(fx - 2.5, sy + 7, 5, 6);
  }
  // 弹幕那一栏
  const cx = vx + vw + 6;
  c.fillStyle = '#ffffff'; c.fillRect(cx, vy, w - cx - 5, h - vy - 6);
  for (let i = 0; i < 9; i++) { c.fillStyle = i % 3 === 0 ? '#9ab' : '#c9ced6'; c.fillRect(cx + 4, vy + 6 + i * 10, 8 + ((i * 29) % 30), 3); }
  c.fillStyle = '#c9ced6'; c.fillRect(vx, vy + vh + 6, vw * 0.6, 4); c.fillRect(vx, vy + vh + 14, vw * 0.4, 3);
}

// ---------------------------------------------------------------- 她（VRM）
function makeHer(W, vrm) {
  const H = vrm.humanoid, nb = (n) => H.getNormalizedBoneNode(n);
  const root = new THREE.Group(); root.add(vrm.scene); W.scene.add(root);
  const BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'leftHand', 'rightHand',
    'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot'];
  const hipY0 = nb('hips').position.y;
  const her = { vrm, root, nb, circle: { x: 0, z: 0, r: 0.28 }, pose: 'stand', writeT: 0, lookCam: false, frozen: false };
  const E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
  // 姿势：stand（手垂着）· over（头拧到背后，deg）· sit（坐着写字）。tilt：头歪（弧度），down：低头
  her.set = function (name, o = {}) {
    for (const b of BONES) { const n = nb(b); if (n) n.quaternion.identity(); }
    nb('hips').position.y = hipY0;
    const arm = o.arm != null ? o.arm : 1.24;
    nb('leftUpperArm').quaternion.copy(E(0, 0, -arm)); nb('rightUpperArm').quaternion.copy(E(0, 0, arm));
    nb('leftLowerArm').quaternion.copy(E(0, -0.08, 0)); nb('rightLowerArm').quaternion.copy(E(0, 0.08, 0));
    const tilt = o.tilt || 0, down = o.down || 0;
    if (name === 'over') {
      const a = (o.deg || 168) * Math.PI / 180 * (o.side || 1);
      nb('neck').quaternion.copy(E(0, a * 0.45, 0)); nb('head').quaternion.copy(E(-0.05, a * 0.55, tilt));
    } else if (name === 'sit') {
      nb('hips').position.y = hipY0 - 0.36;
      nb('leftUpperLeg').quaternion.copy(E(-1.45, 0, 0.04)); nb('rightUpperLeg').quaternion.copy(E(-1.45, 0, -0.04));
      nb('leftLowerLeg').quaternion.copy(E(1.5, 0, 0)); nb('rightLowerLeg').quaternion.copy(E(1.5, 0, 0));
      nb('spine').quaternion.copy(E(0.16, 0, 0)); nb('neck').quaternion.copy(E(0.12, 0, 0)); nb('head').quaternion.copy(E(0.32, -0.08, 0));
      nb('rightUpperArm').quaternion.copy(E(-0.75, 0, 0.92)); nb('rightLowerArm').quaternion.copy(E(0, 1.2, 0));
      nb('leftUpperArm').quaternion.copy(E(-0.7, 0, -0.95)); nb('leftLowerArm').quaternion.copy(E(0, -1.25, 0));
    } else {
      nb('neck').quaternion.copy(E(down * 0.4, (o.yaw || 0) * 0.4, tilt * 0.4)); nb('head').quaternion.copy(E(down * 0.6, (o.yaw || 0) * 0.6, tilt * 0.6));
    }
    her.pose = name;
    settle();
  };
  // 换姿势 / 瞬移以后：先把骨架摆到位（normalized → raw，世界矩阵），再让头发的弹簧骨从这里重新开始，不然头发会被拽成一团炸起来
  her.settle = settle;
  function settle() {
    try {
      vrm.humanoid.update(); root.updateMatrixWorld(true);
      vrm.springBoneManager?.reset();
    } catch (e) { /* ignore */ }
  }
  her.place = function (x, z, yaw) {
    root.position.set(x, 0, z);
    if (yaw != null) root.rotation.y = yaw;
    her.circle.x = x; her.circle.z = z;
    settle();
  };
  // 站到 (x, z)，面朝 (px, pz)：先挪再算朝向（用旧位置算会背对你）
  her.placeFacing = (x, z, px, pz) => her.place(x, z, Math.atan2(px - x, pz - z));
  her.face = (px, pz) => Math.atan2(px - root.position.x, pz - root.position.z);   // 模型面朝 +z：转到面向 (px, pz)
  her.expr = function (k, v) { try { vrm.expressionManager.setValue(k, v); } catch (e) { /* ignore */ } };
  const eyeTarget = new THREE.Vector3();
  const cameraPosition = new THREE.Vector3();
  const faceCenter = new THREE.Vector3();
  const head = nb('head');
  const faceLight = new THREE.PointLight(0xddeaff, 0, 0.9);
  W.scene.add(faceLight);
  const eyes = [nb('leftEye'), nb('rightEye')].filter(Boolean);
  if (vrm.lookAt) vrm.lookAt.autoUpdate = false;
  her.look = function (on) {
    her.lookCam = !!on;
    if (!on) for (const eye of eyes) eye.quaternion.identity();
  };
  her.head = () => nb('head').getWorldPosition(new THREE.Vector3());
  her.points = () => { const hd = her.head(); return [hd, new THREE.Vector3(root.position.x, hd.y * 0.62, root.position.z), new THREE.Vector3(root.position.x, 0.5, root.position.z)]; };
  // 慢慢转身（第 1 轮那种正常的回头）
  her.turn = (to, ms) => new Promise((res) => {
    const from = root.rotation.y; let d = to - from; d = Math.atan2(Math.sin(d), Math.cos(d));
    const t0 = now();
    const st = () => { const k = clamp((now() - t0) / ms, 0, 1), e = k * k * (3 - 2 * k); root.rotation.y = from + d * e; if (k < 1 && !W.dead) requestAnimationFrame(st); else res(); };
    st();
  });
  W.onTick((dt) => {
    if (her.pose === 'sit') {   // 写字：右手前臂来回一点点
      her.writeT += dt;
      nb('rightLowerArm').quaternion.copy(E(Math.sin(her.writeT * 7.3) * 0.04, 1.2 + Math.sin(her.writeT * 3.1) * 0.05, 0));
    }
    W.camera.getWorldPosition(cameraPosition);
    if (her.lookCam) {
      // Keep the neck pose, including the second round's twist, and aim the head itself.
      eyeTarget.copy(cameraPosition);
      eyeTarget.y -= 0.055;
      head.lookAt(eyeTarget);
      for (const eye of eyes) eye.lookAt(cameraPosition);
    }
    vrm.update(her.frozen ? 0 : dt);
    faceCenter.set(0, 0.055, 0.08);
    head.localToWorld(faceCenter);
    const distance = cameraPosition.distanceTo(faceCenter);
    faceLight.position.copy(faceCenter).lerp(cameraPosition, 0.36 / Math.max(distance, 0.36));
    faceLight.intensity = her.lookCam && distance > 2 ? clamp((distance - 2) / 0.7, 0, 1) * 0.95 : 0;
    faceCenter.project(W.camera);
    const focus = W.post.uFaceFocus.value;
    if (faceCenter.z > -1 && faceCenter.z < 1 && distance > 2) {
      const radius = 0.13 / (2 * distance * Math.tan(W.camera.fov * Math.PI / 360));
      focus.set(faceCenter.x * 0.5 + 0.5, faceCenter.y * 0.5 + 0.5, radius, clamp((distance - 2) / 1.4, 0, 1));
    } else focus.w = 0;
  });
  her.set('stand');
  return her;
}

// ---------------------------------------------------------------- 搭场景
async function build(W, S) {
  const T = (draw, w, h, rep) => W.canvasTex(w, h, draw, { repeat: rep });
  const floorT = T(TEX.floor, 64, 64, [3.4 / 1.2, 4.6 / 1.2]);
  const wallT = T(TEX.wall, 64, 64, [1, 1]);
  const ceilT = T(TEX.ceil, 32, 32, [3, 4]);
  const woodT = T(TEX.wood, 32, 32), darkT = T(TEX.dark, 16, 16), duvetT = T(TEX.duvet, 64, 64), sheetT = T(TEX.sheet, 32, 32), curtT = T(TEX.curtain, 64, 64), doorT = T(TEX.door, 32, 64), paperT = T(TEX.paper, 32, 32);
  const wallM = W.mat({ map: wallT, color: 0xc8c6bc });
  W.room(Object.assign({}, ROOM, {
    wall: wallM, floor: W.mat({ map: floorT, color: 0xb6a898 }), ceil: W.mat({ map: ceilT, color: 0x8c8c88 }), texPerM: 1.1,
    holes: [{ wall: 'n', a0: WIN.a0, a1: WIN.a1, y0: WIN.y0, y1: WIN.y1 }, { wall: 's', a0: DOOR.a0, a1: DOOR.a1, y0: 0, y1: DOOR.y1 }],
  }));
  // 踢脚线
  for (const [x, z, w, d] of [[0, ROOM.z0 + 0.01, 3.4, 0.02], [0, ROOM.z1 - 0.01, 3.4, 0.02], [ROOM.x0 + 0.01, 0, 0.02, 4.6], [ROOM.x1 - 0.01, 0, 0.02, 4.6]]) W.box({ x, z, w, d, y: 0, h: 0.08, color: 0x5a4e44, cast: false });

  // ---- 窗：窗框、窗台、外面的夜（直播房间那张画里窗外那一块），玻璃上淌雨；左边一大片窗帘
  const outT = await W.tex('img/room/room_night.jpg', { crop: [24, 20, 530, 430], max: 160 });
  S.glassU = { tOut: { value: outT }, uTime: { value: 0 }, uFlash: { value: 0 }, uFig: { value: 0 } };
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(WIN.a1 - WIN.a0, WIN.y1 - WIN.y0), new THREE.ShaderMaterial({ uniforms: S.glassU, vertexShader: GLASS_VS, fragmentShader: GLASS_FS, fog: false }));
  glass.position.set((WIN.a0 + WIN.a1) / 2, (WIN.y0 + WIN.y1) / 2, ROOM.z0 - 0.09); W.scene.add(glass);
  W.onTick((dt) => { S.glassU.uTime.value += dt; });
  const frameM = W.mat({ color: 0xd8d8d2 });
  const wx = (WIN.a0 + WIN.a1) / 2, ww = WIN.a1 - WIN.a0;
  W.box({ x: wx, z: ROOM.z0 - 0.06, w: ww, d: 0.05, y: WIN.y1 - 0.04, h: 0.04, mat: frameM });
  W.box({ x: wx, z: ROOM.z0 - 0.06, w: 0.04, d: 0.05, y: WIN.y0, h: WIN.y1 - WIN.y0, mat: frameM });
  W.box({ x: wx, z: ROOM.z0 + 0.04, w: ww + 0.12, d: 0.16, y: WIN.y0 - 0.04, h: 0.04, mat: frameM });     // 窗台
  W.box({ x: -0.2, z: ROOM.z0 + 0.05, w: 3.0, d: 0.03, y: 2.38, h: 0.03, color: 0x8a8a86, cast: false });  // 窗帘杆
  const curtM = W.mat({ map: curtT, color: 0x9aa89c, side: THREE.DoubleSide });
  W.box({ x: -1.5, z: ROOM.z0 + 0.12, w: 0.36, d: 0.14, y: 0.06, h: 2.32, mat: curtM, collide: true, name: 'curtainL' });
  S.curtainR = W.box({ x: -0.12, z: ROOM.z0 + 0.12, w: 0.26, d: 0.12, y: 0.06, h: 2.32, mat: curtM, name: 'curtainR' });
  // 窗外的人影（第 3 轮）：玻璃后面一块很暗的人形，糊的（隔着淌雨的玻璃）
  const winFigT = await W.tex('img/room/creep/fig_window_night.png', { max: 128 });
  S.winFig = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.58), W.mat({ map: winFigT, transparent: true, unlit: true, color: 0x18202c, fog: false, depthWrite: false, affine: 0 }));
  S.winFig.position.set(wx - 0.18, WIN.y0 + 0.5, ROOM.z0 - 0.075); S.winFig.renderOrder = 2; S.winFig.visible = false; W.scene.add(S.winFig);
  // 窗外很冷的一点光，照到窗前
  S.winLight = W.light({ type: 'point', color: 0x6c82ab, intensity: 0.55, distance: 3.2, decay: 1.5, x: wx, y: 1.6, z: ROOM.z0 + 0.35 });

  // ---- 书桌、显示器、台灯（关着）、书、本子、杯子、椅子
  const deskM = W.mat({ map: woodT, color: 0xc2b29c });
  W.box({ x: (DESK.x0 + DESK.x1) / 2, z: (DESK.z0 + DESK.z1) / 2, w: DESK.x1 - DESK.x0, d: DESK.z1 - DESK.z0, y: DESK.top - 0.04, h: 0.04, mat: deskM });
  W.addCollider({ x0: DESK.x0, x1: DESK.x1, z0: DESK.z0, z1: DESK.z1, y0: 0, y1: DESK.top, name: 'desk', see: false });
  for (const x of [DESK.x0 + 0.03, DESK.x1 - 0.03]) W.box({ x, z: (DESK.z0 + DESK.z1) / 2, w: 0.04, d: 0.56, y: 0, h: DESK.top - 0.04, mat: deskM });
  const thumb = await W.image('img/room/room_night.jpg');
  S.monState = { thumb, prog: 0, fig: true };
  S.monT = W.canvasTex(192, 120, (c, w, h) => drawMonitor(c, w, h, S.monState));
  const mon = { x: 1.0, z: -2.08 };
  W.box({ x: mon.x, z: mon.z, w: 0.2, d: 0.14, y: DESK.top, h: 0.02, color: 0x1a1c20 });
  W.box({ x: mon.x, z: mon.z - 0.02, w: 0.05, d: 0.04, y: DESK.top, h: 0.22, color: 0x1a1c20 });
  W.box({ x: mon.x, z: mon.z + 0.02, w: 0.6, d: 0.04, y: DESK.top + 0.16, h: 0.37, color: 0x15171b });
  W.plane({ x: mon.x, y: DESK.top + 0.345, z: mon.z + 0.042, w: 0.56, h: 0.33, mat: W.mat({ map: S.monT, unlit: true, color: 0xa9b3c2, affine: 0.3 }) });
  S.monLight = W.light({ type: 'point', color: 0x9fb4d4, intensity: 1.5, distance: 3.4, decay: 1.6, x: mon.x, y: DESK.top + 0.4, z: mon.z + 0.45, seeR: 1.0 });
  // 台灯（关着的）
  W.box({ x: 0.32, z: -2.12, w: 0.16, d: 0.14, y: DESK.top, h: 0.02, color: 0x1e1f22 });
  W.box({ x: 0.32, z: -2.14, w: 0.025, d: 0.025, y: DESK.top, h: 0.46, color: 0x1e1f22 });
  W.box({ x: 0.4, z: -2.08, w: 0.16, d: 0.12, y: DESK.top + 0.42, h: 0.08, color: 0x232428, rotY: 0.4 });
  // 书、本子、杯子
  W.box({ x: 1.42, z: -1.98, w: 0.26, d: 0.2, y: DESK.top, h: 0.06, color: 0x6f6458 });
  W.box({ x: 1.43, z: -1.98, w: 0.24, d: 0.19, y: DESK.top + 0.06, h: 0.05, color: 0x3d4c5e });
  W.plane({ x: 0.66, y: DESK.top + 0.004, z: -1.9, w: 0.36, h: 0.25, rotX: -Math.PI / 2, rotZ: 0.12, mat: W.mat({ map: paperT, color: 0xd6d6d0 }) });
  W.box({ x: 0.2, z: -1.86, w: 0.08, d: 0.08, y: DESK.top, h: 0.1, color: 0xd9d4c8 });
  W.scene.add(createPenCup(0.51, DESK.top, -1.98));
  // 软木板（直播画里那块）
  const corkT = await W.tex('img/room/room_night.jpg', { crop: [870, 0, 1320, 120], max: 128 });
  W.plane({ x: 0.85, y: 1.62, z: ROOM.z0 + 0.012, w: 0.92, h: 0.25, mat: W.mat({ map: corkT, color: 0xc8c8c8 }) });
  const shelfT = await W.tex('img/room/room_night.jpg', { crop: [1350, 0, 1880, 130], max: 128 });
  W.box({ x: 1.2, z: ROOM.z0 + 0.12, w: 0.9, d: 0.22, y: 1.92, h: 0.03, color: 0x4a3e36 });
  W.plane({ x: 1.2, y: 2.06, z: ROOM.z0 + 0.13, w: 0.86, h: 0.22, mat: W.mat({ map: shelfT, color: 0xbcbcbc }) });
  // 椅子：靠背朝你
  const chairM = W.mat({ map: darkT, color: 0x40444e });
  S.chair = new THREE.Group(); W.scene.add(S.chair);
  W.box({ x: 0, z: 0, w: 0.46, d: 0.44, y: 0.44, h: 0.07, mat: chairM, parent: S.chair });
  W.box({ x: 0, z: 0.21, w: 0.46, d: 0.05, y: 0.5, h: 0.52, mat: chairM, parent: S.chair });
  W.box({ x: 0, z: 0, w: 0.05, d: 0.05, y: 0.08, h: 0.36, color: 0x222428, parent: S.chair });
  W.box({ x: 0, z: 0, w: 0.5, d: 0.05, y: 0.04, h: 0.04, color: 0x222428, parent: S.chair });
  W.box({ x: 0, z: 0, w: 0.05, d: 0.5, y: 0.04, h: 0.04, color: 0x222428, parent: S.chair });
  S.chair.position.set(CHAIR.x, 0, CHAIR.z); S.chair.rotation.y = 0.12;
  S.chairCol = W.addCollider({ x0: CHAIR.x - 0.26, x1: CHAIR.x + 0.26, z0: CHAIR.z - 0.25, z1: CHAIR.z + 0.27, y0: 0, y1: 1.02, name: 'chair' });

  // ---- 床（左墙）
  const bx = (BED.x0 + BED.x1) / 2, bz = (BED.z0 + BED.z1) / 2, bw = BED.x1 - BED.x0, bd = BED.z1 - BED.z0;
  W.box({ x: bx, z: bz, w: bw, d: bd, y: 0, h: 0.32, mat: W.mat({ map: woodT, color: 0x8a7a68 }), collide: true, name: 'bed' });
  W.box({ x: bx, z: bz, w: bw - 0.04, d: bd - 0.04, y: 0.32, h: 0.14, mat: W.mat({ map: sheetT, color: 0xb8bcc4 }) });
  W.box({ x: bx + 0.02, z: bz + 0.25, w: bw - 0.02, d: bd - 0.6, y: 0.46, h: 0.08, mat: W.mat({ map: duvetT, color: 0x9aa6b8 }) });
  W.box({ x: bx, z: BED.z0 + 0.22, w: 0.6, d: 0.32, y: 0.46, h: 0.11, mat: W.mat({ map: sheetT, color: 0xd0d2d6 }) });
  W.box({ x: bx, z: BED.z0 - 0.03, w: bw, d: 0.05, y: 0, h: 0.85, mat: W.mat({ map: woodT, color: 0x7a6a58 }) });
  // ---- 衣柜（右墙）
  const wardM = W.mat({ map: woodT, color: 0xa69684 });
  W.box({ x: ROOM.x1 - 0.28, z: -0.15, w: 0.56, d: 1.1, y: 0, h: 1.95, mat: wardM, collide: true, name: 'wardrobe' });
  W.box({ x: ROOM.x1 - 0.565, z: -0.15, w: 0.01, d: 0.01, y: 0.2, h: 1.55, color: 0x3a3028 });
  W.box({ x: ROOM.x1 - 0.575, z: -0.22, w: 0.02, d: 0.02, y: 0.95, h: 0.18, color: 0x9c9c98 });
  W.box({ x: ROOM.x1 - 0.575, z: -0.08, w: 0.02, d: 0.02, y: 0.95, h: 0.18, color: 0x9c9c98 });
  // ---- 门（关着）+ 门把手 + 开关
  W.box({ x: (DOOR.a0 + DOOR.a1) / 2, z: ROOM.z1 + 0.03, w: DOOR.a1 - DOOR.a0, d: 0.05, y: 0, h: DOOR.y1, mat: W.mat({ map: doorT, color: 0xa49480 }), collide: true, name: 'door' });
  W.box({ x: DOOR.a0 + 0.1, z: ROOM.z1 - 0.01, w: 0.12, d: 0.04, y: 1.0, h: 0.03, color: 0xb0b0aa });
  W.box({ x: DOOR.a0 - 0.16, z: ROOM.z1 - 0.005, w: 0.08, d: 0.01, y: 1.3, h: 0.12, color: 0xdcdcd6 });
  // ---- 天花板上的灯（不亮）
  W.box({ x: 0, z: 0, w: 0.5, d: 0.5, y: ROOM.h - 0.06, h: 0.06, color: 0x9a9a96, cast: false });

  // ---- 角落里那个人：一张照片，面朝墙角站着（立牌，永远朝着你）。只在余光里看得到；正眼看过去，角落是空的
  const cornerSrc = await G.firstImg(['img/games/vr/corner_a.png']) ? ['img/games/vr/corner_a.png', 'img/games/vr/corner_b.png'] : null;
  if (cornerSrc) {
    S.corner = await W.billboard({ frames: cornerSrc, h: 1.6, x: CORNER.x, z: CORNER.z, y: 0, max: 192, color: 0xb4b8c0 });
    S.corner.show(false);
  }

  // ---- 固定的室内散射光
  W.light({ type: 'dir', color: 0xa6b6d0, intensity: 0.42, x: 0.6, y: 2.2, z: 1.8, seeR: 7 });
  W.player = createPlayer(W, { x: START.x, z: START.z, speed: WALK_SPEED, eye: 1.56, stepGain: -13, lookHint: '' });
  // ---- 她
  const vrm = await loadVRM(W, G.asset('models/placeholder.vrm'));
  S.her = makeHer(W, vrm);
  S.her.placeFacing(HER0.x, HER0.z, START.x, START.z);
  S.her.look(true);
  W.player.circles.push(S.her.circle);
  W.player.lookAt(HER0.x, S.her.head().y - 0.36, HER0.z);
}

// ---------------------------------------------------------------- 游戏
export async function play(g) {
  const S = {};
  const M = await mount(g, { title: '一二三木头人', build: (W) => build(W, S), minFps: 18, require3d: true, world: { pixels: 180000 } });
  if (!M) return null;
  const { world: W, P } = M;
  const pl = W.player, her = S.her;
  const AU = () => WW.audio;
  const has = (n) => g.has(n);
  G._vr = { W, her, S, get phase() { return _phase; } };
  g.onEnd(() => { if (G._vr && G._vr.W === W) G._vr = null; });
  let _phase = 'intro';
  const setPhase = (p) => { _phase = p; P.root.dataset.phase = p; };
  setPhase('intro');
  Object.defineProperty(g, 'phase', { get: () => _phase, configurable: true });
  pl.locked = true;
  const foot = (t) => P.setFoot(t ? el('span', { class: 'wwvr-foot', text: t }) : null);
  G.css('wwvr-css-muto', `
.wwg-muto.wwg-vr .wwg-body{flex:1 1 auto;height:auto;min-height:0}
@media (max-width:759px){.wwg-muto.wwg-vr .wwg-body{height:auto}}
.wwg-muto.wwg-vr .wwg-intro{
  inset:0;width:auto;transform:none;border-radius:0;box-shadow:none;
  justify-content:flex-end;gap:6px;padding-bottom:clamp(12px,3vh,28px);
  background:linear-gradient(0deg,#080a0f 0%,rgba(8,10,15,.96) 23%,transparent 48%);color:#eef1f6
}
.wwg-muto.wwg-vr .wwg-intro h3,.wwg-muto.wwg-vr .wwg-intro p,.wwg-muto.wwg-vr .wwg-intro .sub{color:inherit}
.wwg-muto.wwg-vr .wwg-intro p{line-height:1.4}
.wwg-muto.wwg-vr .wwvr-foot{font-size:clamp(16px,1.6vw,20px);letter-spacing:.06em}
.wwvr-det{position:absolute;left:50%;top:62%;transform:translateX(-50%);display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border:2px solid #d14343;border-radius:4px;
  background:rgba(10,12,16,.6);color:#f06a5a;font:700 20px/1 var(--mono,monospace);letter-spacing:.1em;pointer-events:none}
.wwvr-det i{width:10px;height:10px;border-radius:50%;background:#d14343;animation:wwvrBlink .5s steps(1) infinite}
@keyframes wwvrBlink{50%{opacity:.2}}
`);

  // ---- 进度：离她有多近（0 = 门口，1 = 贴着她）
  const herDist = () => Math.hypot(pl.pos.x - her.root.position.x, pl.pos.z - her.root.position.z);

  // ---- 真眼睛：和直播里 photoEyes 同一副（舞台已经拼好的 eye_stare 照片眼，拿不到就自己从 eye_stare_small 裁）。
  // 她离你 2 米以内、脸朝着你：她画的眼睛闭上，照片里的真眼睛贴在眼眶上；不笑，嘴松着，不眨眼；脸和头发压到快黑，
  // 下巴下方留一点冷光，看得清的只有那两只眼睛。她离远了 / 坐回去就收。她只在你没看着的时候挪，所以换上的那一帧你看不见；
  // 万一正看着时换上（你自己走近了），同一帧音乐跳一下
  const PE = { on: false, ready: false, quads: [], mats: null, K: 1.08, light: null, cal: null };
  const _pv = new THREE.Vector3(), _pq = new THREE.Quaternion(), _pf = new THREE.Vector3(), _pl = new THREE.Vector3(), _pr = new THREE.Vector3();
  // 她画的眼睛在哪：拿眼珠 / 眼白的网格量一次（头骨坐标里：每只眼的中心、宽、表面），以后每帧换算到世界里
  const peCal = { ok: false, c: { left: new THREE.Vector3(), right: new THREE.Vector3() }, w: 0.05, axis: 1 };
  const _flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  function peCalib() {
    const head = her.nb('head'); her.settle(); head.updateWorldMatrix(true, false);
    const inv = new THREE.Matrix4().copy(head.matrixWorld).invert(), p = new THREE.Vector3();
    const iris = { l: [], r: [] }, white = { l: [], r: [] };
    const le = her.nb('leftEye'), sideSign = le ? Math.sign(le.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv).x) || 1 : 1;
    her.vrm.scene.traverse((o) => {
      if (!o.isMesh) return;
      const nm = [].concat(o.material).map((m) => m && m.name || '').join(' ');
      const bucket = /EyeIris/i.test(nm) ? iris : /EyeWhite/i.test(nm) ? white : null;
      if (!bucket) return;
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) { o.getVertexPosition(i, p); o.localToWorld(p); p.applyMatrix4(inv); (Math.sign(p.x) === sideSign ? bucket.l : bucket.r).push(p.clone()); }
    });
    if (iris.l.length < 3 || iris.r.length < 3) return false;
    const mean = (a) => a.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / a.length);
    const span = (a) => { let lo = 1e9, hi = -1e9; for (const v of a) { lo = Math.min(lo, v.x); hi = Math.max(hi, v.x); } return hi - lo; };
    const front = (a) => a.reduce((m, v) => (Math.abs(v.z) > Math.abs(m) ? v.z : m), 0);
    const cl = mean(iris.l), cr = mean(iris.r);
    peCal.axis = (cl.z + cr.z) >= 0 ? 1 : -1;
    const wl = white.l.length ? span(white.l) : span(iris.l) * 1.8, wr = white.r.length ? span(white.r) : span(iris.r) * 1.8;
    peCal.w = Math.max(0.02, (wl + wr) / 2);
    const zf = white.l.length ? (front(white.l) + front(white.r)) / 2 : (cl.z + cr.z) / 2;
    cl.z = cr.z = zf + peCal.axis * 0.004;
    peCal.c.left.copy(cl); peCal.c.right.copy(cr); peCal.ok = true;
    return true;
  }
  const headFwd = (out) => {      // 头的朝向（_pq 留着给照片眼用）
    her.nb('head').getWorldQuaternion(_pq);
    if (peCal.axis < 0) _pq.multiply(_flip);
    return out.set(0, 0, 1).applyQuaternion(_pq);
  };
  async function peBuild() {
    let plate = null;
    try {
      const T = WW.stage?._teye;
      if (T && !T.plates && T.loading) await Promise.race([T.loading, g.sleep(4000)]);
      const PL = T?.plates; plate = PL && (PL.eye_stare_tear || PL.eye_stare) || null;
      if (plate && !(plate.boxW > 0 && plate.ic)) plate = null;
    } catch (e) { plate = null; }
    if (!plate) {   // 舞台的拼好的眼睛拿不到：直接用 eye_stare_small_tear（图里自带透明边），几何同舞台里那份
      const im = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = G.asset('img/eye/eye_stare_small_tear.png'); });
      if (im) plate = { im, ic: [513, 310], boxW: 573, noseLeft: true };
    }
    if (!plate || !g.alive) return;
    const E = plate.boxW, ic = plate.ic, cw = 1.7 * E, ch = 0.95 * E;
    const tex = (mirror) => {
      const cv = document.createElement('canvas'); cv.width = 72; cv.height = Math.round(72 * ch / cw);
      const c = cv.getContext('2d');
      if (mirror) { c.translate(cv.width, 0); c.scale(-1, 1); }
      c.drawImage(plate.im, ic[0] - cw / 2, ic[1] - ch / 2, cw, ch, 0, 0, cv.width, cv.height);
      // 冷一点、暗一点：眼白是发灰的冷白，红血丝留着
      const d = c.getImageData(0, 0, cv.width, cv.height), a = d.data;
      for (let i = 0; i < a.length; i += 4) { const l = a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11; a[i] = (a[i] * 0.7 + l * 0.3) * 0.8; a[i + 1] = (a[i + 1] * 0.6 + l * 0.4) * 0.84; a[i + 2] = (a[i + 2] * 0.6 + l * 0.4) * 0.92; }
      c.putImageData(d, 0, 0);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
      return t;
    };
    // 她的左眼（你看过去在右边）鼻子在图的左边
    const nl = plate.noseLeft !== false;
    const geo = new THREE.PlaneGeometry(1, ch / cw);
    for (const side of ['left', 'right']) {
      const mirror = side === 'left' ? !nl : nl;
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex(mirror), transparent: true, depthWrite: false, color: 0xc4c8d0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.visible = false; m.renderOrder = 3; m.frustumCulled = false; m.castShadow = false; m.name = 'photoEye_' + side;
      W.scene.add(m); PE.quads.push(m);
    }
    const L = new THREE.PointLight(0xb8c6dc, 0, 1.1, 2); L.visible = false; W.scene.add(L); PE.light = L;
    if (!peCalib()) { console.warn('[muto3d] photo eyes: no eye meshes'); return; }      // 她站好、没拧头的时候量
    PE.ready = true;
  }
  function peMats() {
    if (PE.mats) return PE.mats;
    PE.mats = [];
    her.vrm.scene.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m?.uniforms?.litFactor && !m.isOutline && !PE.mats.some((e) => e.m === m)) PE.mats.push({ m }); });
    return PE.mats;
  }
  function peSwitch(on) {
    PE.on = on;
    for (const q of PE.quads) q.visible = on;
    if (PE.light) { PE.light.visible = on; PE.light.intensity = on ? 0.5 : 0; }
    // 脸、头发、衣服压到快黑（头发留一点点，轮廓还在）
    for (const e of peMats()) {
      const k = on ? (/HAIR/i.test(e.m.name) ? 0.05 : /CLOTH/i.test(e.m.name) ? 0.012 : 0.022) : 1;
      if (e.m.userData.uDark) e.m.userData.uDark.value = k;      // 材质最后一步再乘（表情绑定每帧会改回 litFactor，改那个没用）
    }
    if (!on) { her.expr('blink', 0); her.expr('aa', 0); }
    else if (_phase !== 'reveal') {
      let vis = false; try { vis = W.seen(her.root, { points: her.points(), near: 1.15 }).seen; } catch (e) { /* ignore */ }
      if (vis) { try { AU()?.corrupt?.('jerk'); } catch (e) { /* ignore */ } }
    }
    g.detail.photoEyes = (g.detail.photoEyes || 0) + (on ? 1 : 0);
  }
  W.onTick(() => {
    if (!PE.ready) return;
    const want = her.lookCam && her.pose !== 'sit' && herDist() < 2.0 && !g.safe();
    if (want !== PE.on) peSwitch(want);
    if (!PE.on) return;
    her.expr('happy', 0); her.expr('relaxed', 0); her.expr('blink', 1); her.expr('aa', 0.1);
    headFwd(_pf);
    const hm = her.nb('head').matrixWorld;
    _pl.copy(peCal.c.left).applyMatrix4(hm); _pr.copy(peCal.c.right).applyMatrix4(hm);
    const ps = [_pl, _pr];
    for (let i = 0; i < 2; i++) { const q = PE.quads[i]; q.position.copy(ps[i]); q.quaternion.copy(_pq); q.scale.setScalar(1.7 * peCal.w * PE.K); }
    // 下巴前方偏低的冷光
    _pv.copy(_pl).add(_pr).multiplyScalar(0.5).addScaledVector(_pf, 0.42); _pv.y -= 0.24; PE.light.position.copy(_pv);
  });
  peBuild().catch((e) => console.warn('[muto3d] photo eyes', e));
  G._vr.pe = PE;
  g.detail.pacing = { startM: START_DISTANCE, reachM: REACH_DISTANCE, speedMps: WALK_SPEED, rounds: [] };
  let prog = 0;
  const progNow = () => clamp(1 - (herDist() - REACH_DISTANCE) / (START_DISTANCE - REACH_DISTANCE), 0, 1);
  let lastMon = -1;
  g.every(200, () => {
    if (_phase === 'count' || _phase === 'freeze') prog = Math.max(0, progNow());
    if (Math.abs(prog - lastMon) > 0.015) { lastMon = prog; S.monState.prog = prog; S.monT.redraw(); }
  });

  // ---- 冻住的时候：任何操作都算动（走、转身、拖动看）
  let movedNow = false, frozenAt = 0, grace = 320;
  W.onTick(() => { if (_phase === 'freeze' && !movedNow && pl.inputAt > frozenAt + grace) movedNow = true; });

  // ---- 她的声音（跟 2D 同一套：时长和每个字的起点从文件里量）
  const VO = 'audio/voice/games/';
  const FALLBACK = { count: [0.015, 0.286, 0.528, 0.761], slow12: [0.04, 0.63], count_mech: [0.045, 0.68], cd3: [0.09], cd2: [0.1], cd1: [0.12], close_eyes: [0.06], your_turn: [0.08], turn: [0.08] };
  const WANT = { count: 4, slow12: 2, count_mech: 2, cd3: 1, cd2: 1, cd1: 1, close_eyes: 1, your_turn: 1, turn: 1 };
  function onsetsOf(buf, want) {
    try {
      const d = buf.getChannelData(0), d2 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null, sr = buf.sampleRate, hop = Math.round(sr * 0.01);
      const rms = [];
      for (let i = 0; i + hop <= d.length; i += hop) { let s = 0; for (let j = i; j < i + hop; j++) { const v = d2 ? (d[j] + d2[j]) * 0.5 : d[j]; s += v * v; } rms.push(Math.sqrt(s / hop)); }
      const peak = Math.max(...rms), th = Math.max(0.005, peak * 0.08);
      const on = []; let below = 99;
      for (let i = 0; i < rms.length; i++) { if (rms[i] >= th) { if (below >= 18) on.push(i * 0.01); below = 0; } else below++; }
      return on.length >= want ? on.slice(0, want) : null;
    } catch (e) { return null; }
  }
  const voCache = {};
  const vo = (name) => voCache[name] || (voCache[name] = A.decode(G.asset(VO + name + '.mp3')).then((buf) => {
    if (!buf) return null;
    const got = onsetsOf(buf, WANT[name] || 1);
    return { name, buf, dur: buf.duration, marks: got || (FALLBACK[name] || [0.06]).map((f) => f * buf.duration), measured: !!got };
  }));
  for (const n of ['cd3', 'cd2', 'cd1', 'close_eyes', 'count', 'count_mech', 'slow12', 'your_turn', 'turn']) vo(n);
  g.detail.vo = {};
  async function sayVO(name, onMark, fallbackMs) {
    const v = await vo(name);
    if (!g.alive) return;
    if (!v) { const n = WANT[name] || 1; for (let i = 0; i < n; i++) { onMark?.(i); await g.sleep(fallbackMs || 700); } return; }
    g.detail.vo[name] = { dur: +v.dur.toFixed(2), marks: v.marks.map((x) => +x.toFixed(2)), measured: v.measured };
    const h = await g.track(v.buf, {});
    const t0 = g.now();
    for (let i = 0; i < v.marks.length; i++) { await g.sleep(Math.max(0, v.marks[i] * 1000 - (g.now() - t0))); if (!g.alive) return; onMark?.(i, v); }
    await g.sleep(Math.max(0, v.dur * 1000 - (g.now() - t0)));
    return h;
  }
  const clockTick = () => A.synth.clock().then((b) => A.play(b, { gain: -4, pan: 0.0001 }));
  // 她那边的声音按她的位置放（左右、前后）
  const herSfx = (name, o = {}) => W.sfx(name, new THREE.Vector3(her.root.position.x, o.y != null ? o.y : 0.05, her.root.position.z), o);
  const sideOfHer = () => { const r = W.rel(her.head()); return clamp(r.x / Math.max(0.5, Math.hypot(r.x, r.z)), -0.85, 0.85) || 0.0001; };

  // ---- 吓人的那一下：WW.fx.hit，画面、声音、她的动作落在同一帧。image 给了就是整屏照片（真眼睛）
  let liveHit = null;
  g.onEnd(() => liveHit?.release());
  async function bigHit(ms, land, sound, o = {}) {
    ms *= Math.max(1, +g.opts.holdScale || 1);
    let landed = false;
    const doLand = () => { if (landed || !g.alive) return; landed = true; try { land(); } catch (e) { console.warn('[muto3d] land', e); } W.render(); };
    const snd = () => { try { sound?.(); } catch (e) { /* ignore */ } };
    const h = WW.fx?.hit ? WW.fx.hit({ black: !!o.image, image: o.image || null, imageFit: 'cover', ms, after: 'snap', onLand: () => { doLand(); snd(); }, target: W.el,
      motion: o.image ? [] : 'shake', hush: !!o.hush, buzz: g.safe() ? 0 : o.buzz || 0, priority: 1, passThrough: false }) : null;
    if (h && !h.skipped) {
      liveHit = h;
      await g.wait(h.done);
      liveHit = null;
      if (!landed) { doLand(); snd(); await g.sleep(ms); }
    } else { doLand(); snd(); if (o.buzz && !g.safe()) A.vibrate(o.buzz); await g.sleep(ms); }
  }
  const scareImg = () => { const L = [].concat(G.config.scare || []); return L.length ? G.asset(L[0]) : null; };
  try { WW.fx?.preload?.([scareImg()].filter(Boolean)); } catch (e) { /* ignore */ }

  // ---- 角落里的人（第 2 轮起才在）：在画面里、又不在视线正中间才看得到；正眼看过去就没了（地板响一下），转开再转回来她又在
  const corner = { on: false, gone: false, seen: 0, vanish: 0, frame: 0 };
  W.onTick(() => {
    const c = S.corner; if (!c) return;
    if (!corner.on) { c.show(false); return; }
    const p = new THREE.Vector3(CORNER.x, 1.2, CORNER.z);
    const v = p.clone().project(W.camera), inFrame = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
    const cam = W.camera.getWorldPosition(new THREE.Vector3()), dir = new THREE.Vector3(0, 0, -1).applyQuaternion(W.camera.getWorldQuaternion(new THREE.Quaternion()));
    const ang = Math.acos(clamp(dir.dot(p.clone().sub(cam).normalize()), -1, 1));
    if (!inFrame) { if (corner.gone) { corner.gone = false; corner.frame = (corner.frame + 1) % 2; c.setFrame(corner.frame); } c.show(true); return; }
    if (!corner.gone && c.visible && ang < 0.2 && herDist() > 0.01) {
      corner.gone = true; corner.vanish++; c.show(false);
      W.sfx('creak_real', new THREE.Vector3(CORNER.x, 0.05, CORNER.z), { gain: -9 });
      g.detail.cornerVanish = corner.vanish;
    }
    if (!corner.gone && c.visible && !corner.seen && ang < 0.56) { corner.seen = now(); g.detail.cornerSeen = true; }
  });

  // ---- 打雷（第 2 轮和第 3 轮中间）：窗外一亮，那一下她的头是朝着你的；亮完又对着窗。雷几乎同时（很近）
  async function lightning() {
    const L = S.winLight, i0 = L.intensity;
    const flash = (on) => { L.intensity = on ? 9 : i0; S.glassU.uFlash.value = on ? 1 : 0; };
    try { AU()?.thunder?.({ delay: 0.12, gain: 0 }); } catch (e) { /* ignore */ }
    const yaw0 = her.root.rotation.y, pose = her.pose;
    her.set('over', { deg: 170, side: -1 }); her.look(true);
    flash(true); await g.sleep(90); flash(false); await g.sleep(70);
    flash(true); await g.sleep(60); flash(false);
    her.look(false); her.set(pose); her.root.rotation.y = yaw0;
    g.detail.lightning = true;
  }

  // ================================================================ 开局卡
  const touch = isTouch();
  if (g.opts.popup) g.S('headTo', 'camera', { ms: 0, square: 'exact' });
  await g.intro({
    keepGaze: true,
    title: '一二三木头人',
    rules: '她背过身数数时往她那边走<br>她回头的时候不许动<br>最后一轮也没动就算赢',
    sub: touch ? '左下摇杆走路 · 右边拖动看四周' : '方向键走路 · ← → 转身 · 按住鼠标拖动看四周',
    go: '开始',
  });
  W.ensureFull();
  pl.lookAt(HER0.x, her.head().y + 0.055, HER0.z);
  WW.audio?.unlock?.();
  A.synth.detect(); A.synth.clock(); A.synth.creak();
  W.resize();

  // ---- 她对着你说规矩 → 三、二、一 → 闭上眼睛（她趁黑转过去）
  her.look(true); her.expr('happy', 0.18);
  g.caption('我数数的时候你走，我回头你就别动', 2600);
  await g.sleep(2700);
  for (const [name, num] of [['cd3', '三'], ['cd2', '二'], ['cd1', '一']]) {
    const t0 = g.now();
    await sayVO(name, () => { W.prompt(num, '', { ms: 900 }); clockTick(); }, 0);
    await g.sleep(Math.max(0, 1000 - (g.now() - t0)));
  }
  await sayVO('close_eyes', () => {
    W.prompt('闭上眼睛', '', { ms: 1800 });
    W.fade(0.97, 900);
    try { AU()?.cut?.('realroom'); } catch (e) { /* ignore */ }
  }, 900);
  await g.sleep(1000);
  her.look(false); her.expr('happy', 0); her.set('stand');
  her.place(HER0.x, HER0.z, Math.PI);       // 看不见的时候转过去，面朝窗户
  await g.sleep(1900);
  W.fade(0, 0); W.prompt('', '');
  try { AU()?.cut?.('restore'); } catch (e) { /* ignore */ }
  clockTick();
  let turnedAlready = true;
  const moved = [false, false, false];
  foot('她数数的时候往前走 她回头你就别动');

  // 她转回窗户（每一轮开头，你看着她转）
  const turnAway = async () => { her.look(false); her.expr('happy', 0); her.set('stand'); await her.turn(Math.PI, 650); };
  function detected() {
    A.synth.detect().then((b) => A.play(b, { gain: -4 }));
    const det = el('div', { class: 'wwvr-det' }, el('i'), '检测到移动');
    W.hud.append(det);
    g.later(1600, () => det.remove());
  }
  // 动了：被推回去一点（往门口那边）
  async function pushBack() {
    const dx = START.x - pl.pos.x, dz = START.z - pl.pos.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1.0, d) / d;
    pl.locked = true; await pl.push(dx * k, dz * k, 600);
  }

  // ================================================================ 一轮。返回 { acted, moved }
  async function round(n) {
    g.round(n, { progress: prog });
    P.setInfo(`第${n}/3轮`);
    movedNow = false;
    pl.locked = true;
    if (!turnedAlready) await g.wait(turnAway(), 2600);
    turnedAlready = false;
    const d0 = herDist(), started = g.now();
    let advanced = 0;
    const freeze = () => {
      if (_phase !== 'count') return;
      pl.locked = true; pl.vel = 0;
      advanced = d0 - herDist();
      g.detail.pacing.rounds.push({ round: n, countMs: g.now() - started, advancedM: advanced, remainingM: herDist() });
      setPhase('freeze'); frozenAt = now(); grace = n === 1 ? 480 : 140;
    };
    setPhase('count');
    pl.locked = false;
    W.prompt('她背过身去了', '往她那边走');
    await g.sleep(n === 3 ? rnd(1200, 2200) : rnd(500, 1600));
    if (n < 3) {
      const txt = ['一', '一、二', '一、二、三'];
      await new Promise((turn, reject) => {
        sayVO('count', (i) => {
          if (i < 3) W.prompt(txt[i], '快走', { ms: 0 });
          else turn();
        }, 750).then(turn, reject);
      });
      freeze();
      if (n === 1) {
        // 第一轮：正常回头，还有点得意
        const back = her.turn(her.face(pl.pos.x, pl.pos.z), 480);
        await g.wait(back, 900);
        her.look(true);
        her.expr('happy', 0.55);
        W.prompt('木头人', '别动', { red: true });
        await g.sleep(2700);
      } else {
        // 第二轮：一下就转过来了：身子还对着窗户，头拧到背后看你。同一帧：骨头响 + 音乐被拖住走调
        her.set('over', { deg: 168, side: 1 }); her.look(true);
        try { AU()?.corrupt?.('overturn', { ms: 4600 }); } catch (e) { /* ignore */ }
        A.synth.creak().then((b) => A.play(b, { gain: g.safe() ? -12 : -2, pan: sideOfHer() }));
        W.prompt('木头人', '', { red: true });
        // 你定着的时候，你自己往前迈了一步。谁也没说什么
        await g.sleep(1700);
        if (g.alive) {
          const d = herDist(), step = Math.max(0, Math.min(0.42, d - 0.75)) / Math.max(d, 0.01);
          pl.shakeUntil = now() + 160;
          pl.push((her.root.position.x - pl.pos.x) * step, (her.root.position.z - pl.pos.z) * step, 380);
          g.detail.selfStep = true;
        }
        await g.sleep(3000);
        try { AU()?.corrupt?.('overturn', { phase: 'end' }); } catch (e) { /* ignore */ }
      }
    } else {
      // 第三轮：数得又慢又低，「二」是机器的声音；窗外站着一个黑影；字从「一」跳到「三」
      const name = (await vo('count_mech')) ? 'count_mech' : 'slow12';
      const v = await vo(name);
      const hush = v ? g.later(Math.max(0, v.marks[1] * 1000 - 650), () => { try { AU()?.cut?.('silence'); } catch (e) { /* ignore */ } }) : null;
      let hitP = null;
      await sayVO(name, (i) => {
        if (i === 0) {
          W.prompt('一……', '', { ms: 0 });
          S.winFig.visible = true;
          W.sfx('glass_creak', new THREE.Vector3(-0.85, 1.4, ROOM.z0), { gain: -8 });
          g.detail.windowFig = true;
        } else {
          W.prompt('三', '', { ms: 0, red: true });
          freeze();
          // 同一帧：她贴在你脸前（真眼睛），刺耳的一下，然后 8 秒死寂；硬切回来你已经在她桌子跟前
          hitP = bigHit(SCARE_MS, () => {
            const f = pl.forward();
            her.set('stand', { tilt: 0.07 }); her.look(true); her.expr('happy', 0);
            her.placeFacing(pl.pos.x + f.x * 0.42, pl.pos.z + f.z * 0.42, pl.pos.x, pl.pos.z);
            her.root.position.y = W.camera.position.y - her.head().y + her.root.position.y - 0.07; her.settle();      // 头骨在眼睛下面一点：眼睛正对你的眼睛
            S.winFig.visible = false;
            prog = 1; S.monState.prog = 1; S.monT.redraw();
          }, () => AU()?.sting?.({ pre: 0, hold: SCARE_MS / 1000, gain: g.safe() ? -16 : -8 }), { image: scareImg(), buzz: 160 });
        }
      }, 1200);
      g.clear(hush);
      if (hitP) { await hitP; await cutToBlack(g, AU()); }
      try { if (AU()?.state?.()?.cut === 'silence') AU().cut('restore'); } catch (e) { /* ignore */ }
      // 硬切回来：你站在她桌子跟前，面朝她的屏幕；她回到窗前，转过来看着你
      W.prompt('', '');
      her.root.position.y = 0;
      her.place(HER0.x, HER0.z); her.set('stand'); her.look(true);
      pl.teleport(AT_DESK.x, AT_DESK.z); pl.lookAt(1.0, 1.0, -2.08);
      her.root.rotation.y = her.face(AT_DESK.x, AT_DESK.z);
      W.render();
    }
    setPhase('idle');
    pl.locked = true;
    if (movedNow) detected();
    return { acted: advanced > 0.06 || n === 3, moved: movedNow };
  }

  // 她等你：轮与轮之间 20 秒没动静，画面跳一下她已经正对着你了；有动静就接着玩，50 秒还没有就算没理
  async function waitForYou() {
    setPhase('wait');
    try { AU()?.corrupt?.('jerk'); } catch (e) { /* ignore */ }
    W.post.uShake.value = 1; g.later(120, () => { W.post.uShake.value = 0; });
    her.set('stand'); her.root.rotation.y = her.face(pl.pos.x, pl.pos.z); her.look(true);
    W.prompt('……', '动一下就接着玩', { ms: 0 });
    const t0 = g.lastInput;
    while (g.lastInput === t0) { if (g.idle() > 50000) return false; await g.sleep(250); }
    W.prompt('', '');
    await g.sleep(900);
    return true;
  }
  async function ignored(where, line) {
    g.detail = Object.assign(g.detail, { moved, progress: +prog.toFixed(3), where });
    await g.endCard(line || '你没回来', '这局不算');
    W.stop();
    g.closePanel();
    g.declare('quit', 'ignored');
    g.S('turnAway', true);
    if (has('freezeBody')) g.S('freezeBody', 9000, { glance: false });
    await g.sleep(9200);
    g.S('unfreezeBody'); g.S('turnAway', false);
    g.S('headTo', null);
    return { result: 'quit', reason: 'ignored', detail: g.detail };
  }

  // ================================================================ 三轮（第 1、2 轮没往前走：不算，再来一遍；连着四遍没走就结束）
  let played = 0, stuck = 0;
  while (played < 3) {
    if (played > 0 && g.idle() > 20000 && !(await waitForYou())) return ignored('play');
    const n = played + 1;
    if (n === 3 && !g.detail.lightning) { await g.sleep(1400); await lightning(); await g.sleep(2600); }
    if (n === 2) corner.on = true;
    const r = await round(n);
    if (n === 3) { moved[2] = r.moved; played++; break; }
    if (!r.acted) {
      stuck = r.moved ? 0 : stuck + 1;
      if (stuck >= 4) return ignored('stuck', '你一步也没走');
      if (r.moved) { W.prompt('动了', '退回去一点', { red: true }); await pushBack(); }
      else W.prompt('没走？', stuck >= 2 ? (touch ? '她背过身的时候 用左下的摇杆往前推' : '她背过身的时候 按住↑往前走') : '她背过身的时候往前走', { ms: 3200 });
      await g.sleep(1800);
      continue;
    }
    stuck = 0;
    played++;
    moved[n - 1] = r.moved;
    if (r.moved) { W.prompt('动了', '退回去一点', { red: true }); await pushBack(); }
    else W.prompt('没动', '');
    await g.sleep(1700);
  }
  // 第三轮之后：动了她贴着你说一句，下一帧你又站回门口；没动她说一句
  if (moved[2]) {
    await g.wait(g.voice('moved', { close: true, pan: sideOfHer() }), 1600);
    try { AU()?.corrupt?.('jerk'); } catch (e) { /* ignore */ }
    W.post.uShake.value = 1; g.later(110, () => { W.post.uShake.value = 0; });
    pl.teleport(START.x, START.z); pl.lookAt(her.root.position.x, 1.3, her.root.position.z);
    prog = 0; S.monState.prog = 0; S.monT.redraw();
    await g.sleep(900);
  } else {
    await g.wait(g.voice('still', { close: false, pan: sideOfHer() }), 1600);
    await g.sleep(1200);
  }

  // ================================================================ 该你了：换你数
  P.setInfo('换你了');
  her.look(true);
  await sayVO((await vo('your_turn')) ? 'your_turn' : 'turn', (i) => { if (i === 0) W.prompt('该你了', ''); }, 700);
  g.caption('该你来数了呀。', 2000);
  await g.sleep(900);
  W.prompt('换你当木头人', '背对着她数到三 再转回来看她', { ms: 3200 });
  foot(touch ? '背对着她数到三 再转回来 · 按住「闭眼」也行' : '背对着她数到三 再转回来 · 按住空格是闭眼');
  pl.locked = false;
  setPhase('eyes');
  g.lastInput = g.now();

  // 闭眼：空格 / 手机上一个按钮。闭着眼也算看不见她
  let eyesShut = false, openedEyes = false;
  const shut = (on) => {
    if (eyesShut === on) return;
    eyesShut = on;
    openedEyes = !on;
    W.fade(on ? 0.97 : 0, on ? 120 : 0);
    eyeBtn?.classList.toggle('is-held', on);
  };
  let eyeBtn = null;
  if (touch) {
    eyeBtn = el('button', { class: 'wwvr-btn', type: 'button', text: '按住 闭眼' });
    W.hud.append(eyeBtn);
    eyeBtn.addEventListener('pointerdown', (e) => { if (_phase === 'eyes') { shut(true); try { eyeBtn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } } e.preventDefault(); });
    for (const t of ['pointerup', 'pointercancel']) eyeBtn.addEventListener(t, () => shut(false));
  }
  g.on(document, 'keydown', (e) => { if (e.key === ' ' && _phase === 'eyes' && !(e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) { e.preventDefault(); if (!e.repeat) shut(true); } }, true);
  g.on(document, 'keyup', (e) => { if (e.key === ' ') shut(false); }, true);
  g.onEnd(() => { shut(false); eyeBtn?.remove(); });

  // 她看得见吗（你看不看得见她）
  const herSeen = () => !eyesShut && W.seen(her.root, { points: her.points(), near: 1.15 }).seen;
  // 第 k 次她停在离你多远：2.3、1.25、贴在你背后
  const STOPS = [2.3, 1.25, 0.5];
  const N_REVEAL = 4;
  let reveal = 0, counting = false, counted = false, cnt = null;
  G._vr.st = () => ({ counting, counted, reveal, shut: eyesShut, seen: herSeen() });
  function freeSpot(x, z) {
    const B = W.bounds, m = 0.3;
    x = clamp(x, B.x0 + m, B.x1 - m); z = clamp(z, B.z0 + m, B.z1 - m);
    for (let i = 0; i < 8; i++) {
      const c = W.colliders.find((q) => q.name !== 'bound' && q.y0 < 1.2 && x > q.x0 - 0.22 && x < q.x1 + 0.22 && z > q.z0 - 0.22 && z < q.z1 + 0.22);
      if (!c) break;
      const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2; x += Math.sign(x - cx || 1) * 0.15; z += Math.sign(z - cz || 1) * 0.15;
      x = clamp(x, B.x0 + m, B.x1 - m); z = clamp(z, B.z0 + m, B.z1 - m);
    }
    return [x, z];
  }
  // 一次跳：她到新的地方、新的姿势（头歪的方向每次不一样），脚落在那儿
  function jump(x, z, k, last) {
    const [fx, fz] = freeSpot(x, z);
    her.placeFacing(fx, fz, pl.pos.x, pl.pos.z);
    her.set('stand', { tilt: (k % 2 ? -1 : 1) * (0.06 + k * 0.02), down: last ? 0.06 : 0.14, arm: 1.3 });      // 头只歪几度（歪得大就成了卖萌）
    her.look(last);
    herSfx('step_real', { gain: -3 + k * 2, rate: 0.9 + Math.random() * 0.06 });
    if (Math.random() < 0.5 || last) herSfx('creak_real', { gain: -12, delay: 0.07 });
  }
  const facingDesk = () => !eyesShut && W.seen({ x: CHAIR.x, y: 1.05, z: CHAIR.z }, { near: 7, margin: 0.65 }).inFrame;
  const deskReturn = () => counting && cnt.k === N_REVEAL - 1 && cnt.deskLeft && facingDesk();
  const lookingBack = () => openedEyes || herSeen() || deskReturn();
  const keepCounting = () => {
    if (!counting) return false;
    if (!lookingBack()) return true;
    abortCount();
    return false;
  };
  function startCount() {
    if (counting || reveal >= N_REVEAL) return;
    counting = true; counted = false;
    const k = reveal, timers = [];
    cnt = { timers, k, deskLeft: !facingDesk() };
    ['一', '一、二', '一、二、三'].forEach((t, i) => timers.push(g.later(500 + i * 550, () => {
      if (!keepCounting()) return;
      W.prompt(t, '', { ms: 0 }); clockTick();
      if (i === 2) {
        counted = true;
        W.prompt('一、二、三', '转回来看她', { ms: 2500 });
      }
    })));
    if (k < 3) {
      // 你听见的：第一次先是她桌前的椅子，然后她一跳一跳地过来，脚步就落在她落脚的地方
      if (k === 0) timers.push(g.later(650, () => { if (keepCounting()) W.sfx('chair', new THREE.Vector3(CHAIR.x, 0.4, CHAIR.z), { gain: -2 }); }));
      const from = her.root.position.clone();
      const dir = new THREE.Vector3(pl.pos.x - from.x, 0, pl.pos.z - from.z); const d = dir.length(); dir.normalize();
      const want = Math.max(0.5, Math.min(STOPS[k], d - 0.5));
      const end = new THREE.Vector3(pl.pos.x - dir.x * want, 0, pl.pos.z - dir.z * want);
      const mid = from.clone().lerp(end, 0.5);
      timers.push(g.later(900, () => { if (keepCounting()) jump(mid.x, mid.z, k, false); }));
      timers.push(g.later(1480, () => { if (keepCounting()) jump(end.x, end.z, k, true); }));
    }
  }
  function abortCount() {
    if (!counting) return;
    counting = false;
    for (const t of cnt.timers) g.clear(t);
    her.look(true);
    g.detail.earlyTurns = (g.detail.earlyTurns || 0) + 1;
    W.prompt('她停住了', '背过去 重新数到三', { ms: 2600 });
  }
  // 转回来看到她停在新位置，最后一次回头才坐回椅子。
  async function onReveal() {
    const k = reveal++;
    counting = false;
    g.round(4, { reveal: k + 1 });
    setPhase('reveal');
    pl.locked = true; pl.lookLocked = true;
    if (k < 3) {
      W.prompt('', '');
      if (k < 2) {
        // 你的头被她拽过去：同一帧咯一声
        await bigHit([3000, 3600][k], () => { her.look(true); const h = her.head(); pl.lookAt(h.x, h.y - 0.05, h.z, 160); }, () => AU()?.croak?.({ level: k + 1 }), { buzz: 0 });
      } else {
        // 第三次只让玩家看到她已经走近。镜头和操控留给玩家。
        her.look(true);
        W.render();
      }
      g.detail.reveals = k + 1;
      if (k < 2) g.detail.big = (g.detail.big || 0) + 1;
      W.prompt('', '再背过身去 再数一次', { ms: 2600 });
    } else {
      // 最后一次回头才坐回去，闭眼期间保持原位。
      her.root.position.y = 0; her.set('sit'); her.look(false);
      her.place(CHAIR.x, CHAIR.z - 0.16, Math.PI);
      S.chair.visible = true; W.removeCollider(S.chairCol);
      // 她坐着：挡住你，别让镜头钻进她头里（你正站在那儿就不挡，免得卡住）
      const sc = { x0: CHAIR.x - 0.3, x1: CHAIR.x + 0.3, z0: CHAIR.z - 0.5, z1: CHAIR.z + 0.3, y0: 0, y1: 1.4, name: 'her_sit', see: false }, pp = W.player.pos;
      if (!(pp.x > sc.x0 - 0.22 && pp.x < sc.x1 + 0.22 && pp.z > sc.z0 - 0.22 && pp.z < sc.z1 + 0.22)) S.chairCol = W.addCollider(sc);
      pl.lookAt(CHAIR.x, her.head().y, CHAIR.z - 0.16);
      W.step(0);
      try { AU()?.pen?.(true); } catch (e) { /* ignore */ }
      g.onEnd(() => { try { AU()?.pen?.(false); } catch (e) { /* ignore */ } });
      pl.steps = false;
      S.monState.fig = false; S.monT.redraw();
      g.detail.reveals = 4; g.detail.figGone = true;
    }
    pl.locked = false; pl.lookLocked = false;
    setPhase(k >= 3 ? 'done' : 'eyes');
    g.lastInput = g.now();
  }
  let unseenSince = 0, sawHer = false;
  const loop = g.every(100, () => {
    if (_phase !== 'eyes') return;
    const deskInView = reveal === N_REVEAL - 1 && facingDesk();
    if (counting && !deskInView) cnt.deskLeft = true;
    const seen = lookingBack();
    if (seen) sawHer = true;
    openedEyes = false;
    if (!seen) {
      if (!unseenSince) unseenSince = now();
      if ((sawHer || eyesShut) && !counting && !counted && now() - unseenSince > 300) startCount();
    } else {
      unseenSince = 0;
      if (counting && !counted) abortCount();
      else if (counted) { counted = false; onReveal().catch(() => null); }
    }
  });
  const t0e = g.now();
  const how = await new Promise((res, rej) => {
    const iv = g.every(250, () => {
      if (reveal >= N_REVEAL && _phase === 'done') { clearInterval(iv); res('done'); return; }
      if (_phase === 'eyes' && (!counting || counted) && g.now() - Math.max(g.lastInput, t0e) > 40000) { clearInterval(iv); res('idle'); }
    });
    g.quitP.catch(rej);
  });
  clearInterval(loop);
  if (how === 'idle') {
    // 你不转回来了：她就在你面前，一直看着（6 秒以上），然后面板收掉
    g.detail = Object.assign(g.detail, { moved, progress: +prog.toFixed(3), where: 'eyes' });
    shut(false);
    const f = pl.forward();
    her.root.position.y = 0; her.set('stand'); her.look(true);
    her.placeFacing(pl.pos.x + f.x * 0.9, pl.pos.z + f.z * 0.9, pl.pos.x, pl.pos.z);
    try { AU()?.corrupt?.('jerk'); } catch (e) { /* ignore */ }
    await g.sleep(8600);
    await g.endCard('你没再转回来看她', '这局不算');
    W.stop();
    g.closePanel({ still: false });
    g.declare('quit', 'ignored');
    g.S('shot', 'stream'); g.S('headTo', null);
    return { result: 'quit', reason: 'ignored', detail: g.detail };
  }
  // 第四次以后：她在写字，你站在她屋里，过一会儿才收
  await g.sleep(5200);
  g.detail = Object.assign(g.detail, { moved, progress: +prog.toFixed(3), fps: Math.round(W.fps), q: W.q.level });
  const lost = !!moved[2];
  await g.endCard(lost ? '你输了' : '你赢了', lost ? '最后一轮她看见你动了' : '她回头的时候你一次也没动', { tone: lost ? 'lose' : '', ms: 2200 });
  W.stop();
  g.closePanel();
  g.declare(lost ? 'lose' : 'win', lost ? 'moved' : 'still');
  // 回到直播：她在桌前写字
  g.S('headTo', 'desk', { ms: 0 });
  await g.sleep(3400);
  g.S('headTo', null);
  return { result: lost ? 'lose' : 'win', reason: lost ? 'moved' : 'still', detail: g.detail };
}
