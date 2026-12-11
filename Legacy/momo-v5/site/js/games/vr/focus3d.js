// 专注力训练 · 3D 版（2026-12-09）。focus.js 开头先试这个；mount 返回 null（没有 WebGL2、太慢、?vr=0）就走原来的 2D。
// 夜里学校的一条窄走廊，地上画着一条线。沿着线走到她那儿；碰到墙就回到这一关的起点。三关，限时 150 秒（游戏时间，切走不算）。
// 2D 是 90 秒；3D 里要转身、看路、键盘或摇杆走，三条走廊 90 秒在真机上太紧（2026-12-09 试玩），所以自己默认 150 秒
//   第一关：直直的一条（中间错开一下），日光灯一闪一闪。她站在尽头，背对着你，脸朝着墙。
//            走到一半她头顶那根灯灭一下再亮（假警报）：她还是那样站着。
//   第二关：拐弯、教室门、教室窗户。走廊变窄。前面拐角那儿，她从墙后面探出半张脸（照片眼睛那张 peek_side），一直看着你走过来。
//            同一帧：闷闷的一下 + 一口气（放在她那儿，HRTF）。你停下、走得太近、碰到墙，她一下缩回去（同一帧卡顿声）；
//            碰墙的话小字「她看见你了」，这一关重来。
//            走到八成（她探出来至少 2.5 秒以后）：WW.fx.hit，她的脸（jump_focus）冲满整个屏幕，同一帧尖的一声；最后一下硬切到带泪的眼睛。
//            整局只来一次（三个允许的跳脸之一）。之后走廊硬切回来，像什么都没发生，只是更静。
//   第三关：灯从你身后一根一根灭掉，前面最后一段本来就是黑的，只剩手电。身后有脚步声，跟着你的步子走（W.sfx，HRTF），
//            一点点跟近；你停下它也停（第一次会多走一步）；你回头看，它不走，什么也没有。
//            终点：第二关她冲过来以后，终点只剩地上一个圈和「寞寞」两个字（和 2D 一样空了）。走进圈里：叮的一声，
//            身后最后一步，耳边一口气，同一帧黑掉。然后和 2D 一样收：面板关掉，直播里她凑到玻璃前看着你。
// 结果、原因、detail（fails / jumped / peeked / level）和 2D 一样，导演那边不用改。
import { mount, createPlayer, loadVRM, THREE } from './engine.js';

const WW = window.WW;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const rnd = (a, b) => a + Math.random() * (b - a);
const pnow = () => performance.now();
const DIRS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
const coarse = () => !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);

// 三关的走廊：格子走（c = 走廊宽，米），moves 是「方向 + 格数」。deco(i, side) 给每一格每一面墙放什么
// stub：线不走的岔头（死路），线说往哪边走
const LEVELS = [
  { c: 1.9, h: 2.9, moves: 'N7 E1 N4', fog: 0.085, her: true,
    deco: (i, sd) => (sd === 'L' ? (i % 3 === 1 ? 'door' : i % 3 === 2 ? 'win' : null) : (i % 4 === 0 ? 'out' : i % 4 === 2 ? 'locker' : null)) },
  { c: 1.5, h: 2.8, moves: 'N4 W2 N4 E3 N3 W2 N2', fog: 0.11, peekTurn: 3, stubs: [[13, 'E', 1]],
    deco: (i, sd) => (sd === 'L' ? (i % 3 === 0 ? 'win' : i % 3 === 1 ? 'door' : null) : (i % 3 === 2 ? 'door' : i % 5 === 0 ? 'locker' : null)) },
  { c: 1.8, h: 2.9, moves: 'N3 E2 N7', fog: 0.13, dark: 3, stubs: [[3, 'N', 1]],
    deco: (i, sd) => (sd === 'L' ? (i % 3 === 2 ? 'door' : null) : (i % 3 === 0 ? 'win' : i % 4 === 1 ? 'locker' : null)) },
];
const TEX = { floor: 'img/vr/focus/floor.jpg', wall: 'img/vr/focus/wall.jpg', door: 'img/vr/focus/door.jpg', locker: 'img/vr/focus/locker.jpg', win: 'img/vr/focus/window.jpg' };

export async function play(g) {
  const G = WW.games, A = G.audio, o = g.opts;
  const SECS = o.seconds || 150;
  const L = [];          // 建好的三关
  let her = null, herBB = null, peekBB = null, torch = null, pool = [];
  let W3 = null;
  let lv = 0, Lc = null, prog = 0, best = 0, state = 'wait', tLvWalk = 0, done = false, jumped = false, peekDone = 0, peek = null;
  let contactN = 0, noWallUntil = 0, lvFails = 0, tEnd = Infinity, timedOut = false, resolveLv = null;
  const fontFam = (() => { try { return getComputedStyle(document.body).fontFamily || 'sans-serif'; } catch (e) { return 'sans-serif'; } })();

  const M = await mount(g, {
    title: '专注力训练',
    minFps: 18,
    world: { fog: 0.09, fogColor: 0x05070b, ambient: 0.32, ambientColor: 0x1c2433, hfov: 78 },
    build: async (W) => {
      W3 = W;
      const T = {};
      await Promise.all(Object.entries(TEX).map(async ([k, u]) => { T[k] = await W.tex(u, { max: 256, repeat: k === 'floor' || k === 'wall' ? [1, 1] : null }); }));
      T.ceil = await W.tex(TEX.wall, { max: 128, crop: [0, 0, 256, 100], repeat: [1, 1] });
      const mats = {
        wall: W.mat({ map: T.wall, side: THREE.DoubleSide, affine: 0.45 }),
        floor: W.mat({ map: T.floor, affine: 0.5 }),
        ceil: W.mat({ map: T.ceil, color: 0x8a8f96, affine: 0.4 }),
        door: W.mat({ map: T.door, affine: 0.3 }), locker: W.mat({ map: T.locker, affine: 0.3 }),
        win: W.mat({ map: T.win, affine: 0.3 }), out: W.mat({ map: T.win, color: 0x9fb2c8, affine: 0.3 }),
        fixture: W.mat({ color: 0x3a3d42 }),
      };
      for (const k of ['door', 'locker', 'win', 'out']) Object.assign(mats[k], { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
      // 地上的线：不受光（夜光漆），比 1 还亮一点，雾里也认得出，远了还是会被雾吃掉
      const lineMat = W.mat({ unlit: true, color: 0xffffff });
      lineMat.color.setRGB(1.25, 1.3, 0.95);
      Object.assign(lineMat, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
      const disc = (label, k) => W.canvasTex(128, 128, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.strokeStyle = '#fff'; c.lineWidth = 7; c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 8, 0, Math.PI * 2); c.stroke();
        c.fillStyle = '#fff'; c.font = `700 ${k}px ${fontFam}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, w / 2, h / 2 + 2);
      });
      const discMat = (t) => { const m = W.mat({ unlit: true, map: t, transparent: false, alphaTest: 0.4, color: 0xffffff }); m.color.setRGB(1.5, 1.6, 1.3); Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }); return m; };
      const startMat = discMat(disc('起点', 38)), endMat = discMat(disc('寞寞', 42));

      for (let li = 0; li < 3; li++) L.push(buildLevel(W, LEVELS[li], li, { mats, lineMat, startMat, endMat }));
      // 灯：一共 3 盏点光源（数目不变，不重编译着色器），每帧挪到离你最近的几根亮着的灯管下面
      for (let k = 0; k < 3; k++) pool.push(W.light({ type: 'point', color: 0xdbe6ef, intensity: 0, distance: 6.5, decay: 1.3, x: 0, y: 2.5, z: 0 }));
      torch = W.flashlight({ intensity: 3.2, range: 9, angle: 0.46, penumbra: 0.6 });

      // 第二关拐角后面的她：半张脸 + 照片眼睛（安全模式才换全黑眼睛那张）
      const safe = g.safe();
      peekBB = await W.billboard({ frames: safe ? ['img/scare/peek_side.png', 'img/scare/peek_side_void.png'] : ['img/scare/peek_side.png'], h: 0.82, spin: false, unlit: true, max: 256, cast: false });
      peekBB.mesh.material.color.setRGB(0.92, 0.94, 1.0);     // 不受光：照片本身就是暗处的光，只让雾吃掉一点
      peekBB.show(false);
      // 她（第一关尽头）：直播里那个模型，背对着你，脸朝墙。加载不了就用照片人影
      try {
        const vrm = await Promise.race([loadVRM(W, G.asset('models/placeholder.vrm')), new Promise((r) => setTimeout(() => r(null), o.vrmWaitMs || 15000))]);
        if (vrm) {
          her = vrm; W.scene.add(vrm.scene);
          const nb = (n) => vrm.humanoid.getNormalizedBoneNode(n);
          nb('leftUpperArm') && nb('leftUpperArm').rotation.set(0, 0, -1.28);
          nb('rightUpperArm') && nb('rightUpperArm').rotation.set(0, 0, 1.28);
          nb('head') && nb('head').rotation.set(0.22, 0, 0.05);   // 低着头
          vrm.update(0);
          W.onTick((dt) => { if (vrm.scene.visible) vrm.update(dt); });
        }
      } catch (e) { console.warn('[focus3d] vrm', e); her = null; }
      if (!her) herBB = await W.billboard({ src: 'img/room/creep/fig_corner_night.png', h: 1.6, spin: false, max: 256 });
      setVisible(0);
      placeHer(0);
      const pl = createPlayer(W, { x: L[0].start.x, z: L[0].start.z, yaw: L[0].yaw0, speed: 1.75, turnSpeed: 2.3, radius: 0.2, stepGain: -12, joyTurn: true, lookHint: '' });
      pl.pitch = -0.04;
    },
  });
  if (!M) return null;
  const { world: W, P } = M;
  const pl = W.player;
  const safe = g.safe();
  Lc = L[0];

  // ---- 界面：foot（三格进度 + 一句规则）、小字
  const css = document.getElementById('wwg-css-focus3d') || Object.assign(document.createElement('style'), { id: 'wwg-css-focus3d' });
  css.textContent = `
.wwg-fc3-foot{display:flex;align-items:center;gap:14px;color:#dfe5ec;font-size:15px;letter-spacing:.06em;text-shadow:0 1px 2px #000}
.wwg-fc3-lv{display:inline-flex;gap:6px}.wwg-fc3-lv i{width:28px;height:6px;border-radius:3px;background:rgba(220,228,240,.22)}.wwg-fc3-lv i.on{background:#cfe0c4}
@media (max-width:620px){.wwg-fc3-foot{font-size:13px;letter-spacing:.02em;justify-content:flex-end;text-align:right;margin-left:auto;max-width:calc(100% - 138px)}.wwg-fc3-lv{display:none}}
.wwg-fc3-small{position:absolute;left:50%;top:16%;transform:translateX(-50%);font-size:16px;color:#aab3bf;letter-spacing:.1em;pointer-events:none;text-shadow:0 1px 2px #000;white-space:nowrap}`;
  document.head.append(css);
  const el = G._el;
  const lvEl = el('span', { class: 'wwg-fc3-lv' }, el('i'), el('i'), el('i'));
  const tip = el('span', { text: '' });
  const footEl = el('div', { class: 'wwg-fc3-foot' }, lvEl, tip);
  P.setFoot(footEl);
  const small = (text, ms = 1600) => { const t = el('div', { class: 'wwg-fc3-small', text }); W.hud.append(t); setTimeout(() => t.remove(), ms); };

  // ---- 状态
  const fcLog = [];
  g.detail.fails = g.detail.fails || 0;

  function setVisible(i) { L.forEach((x, k) => { x.group.visible = k === i; }); }
  function placeHer(i) {
    const Lx = L[i], show = !!Lx.def.her || (i === 2 && !jumped);
    const obj = her ? her.scene : herBB && herBB.mesh;
    if (!obj) return;
    obj.visible = show;
    if (!show) { if (W3.player) W3.player.circles.length = 0; return; }
    const p = Object.assign({}, Lx.herAt);
    // 照片人影那张左边是直的切口：贴着左边的墙站，切口靠在墙上
    if (!her) { const d = Lx.endDir, lf = [d[1], -d[0]], k = Lx.def.c / 2 - herBB.w / 2 - 0.01; p.x += lf[0] * k; p.z += lf[1] * k; }
    obj.position.set(p.x, 0, p.z);
    // 背对着你：脸朝着走廊尽头那面墙
    const d = Lx.endDir;
    if (her) obj.rotation.set(0, Math.atan2(d[0], d[1]), 0);
    else obj.rotation.set(0, Math.atan2(-d[0], -d[1]), 0);
    if (W3.player) W3.player.circles.splice(0, 9, { x: p.x, z: p.z, r: 0.26 });
  }
  function setLv(i) {
    lv = i; Lc = L[i]; prog = 0; best = 0; lvFails = 0; state = 'walk'; tLvWalk = g.now();
    setVisible(i); placeHer(i);
    W.scene.fog.density = Lc.def.fog;
    for (const t of Lc.tubes) { t.on = !t.dead0; t.k = t.on ? 1 : 0; }
    pl.teleport(Lc.start.x, Lc.start.z, Lc.yaw0, -0.04);
    pl.clearInput();
    torch.dim(1); torch.base = i === 2 ? 4.2 : 3.2;
    P.setInfo(`第${i + 1}/3关`);
    [...lvEl.children].forEach((d, j) => d.classList.toggle('on', j <= i));
    // 手机上左下角是摇杆，字只剩一小半宽：换短一点的说法，不折行
    const short = window.matchMedia && window.matchMedia('(max-width:620px)').matches;
    tip.textContent = (short ? ['沿着线走到寞寞那儿，别碰墙', '跟着线拐弯，别碰墙', '走到线的尽头，别碰墙'] : ['沿着地上的线走到寞寞那儿，别碰到墙', '跟着线拐弯，别碰到墙', '走到线的尽头，别碰到墙'])[i];
    W.prompt(['第一关', '第二关', '第三关'][i], ['沿着线走到她那儿', '跟着线拐弯', '走到线的尽头'][i], { ms: 2500 });
    g.round(i + 1);
    follow.reset();
    falseAlarm.done = false;
    fcLog.push(['lv', i]);
  }
  function restart() {
    // 回到这一关的起点（不算重新开始这一关：灯、脚步都从头来）
    prog = 0; best = 0; tLvWalk = g.now(); state = 'walk';
    for (const t of Lc.tubes) { t.on = !t.dead0; t.k = t.on ? 1 : 0; }
    pl.teleport(Lc.start.x, Lc.start.z, Lc.yaw0, -0.04); pl.clearInput();
    follow.reset();
  }

  // ---- 进度：投到线上（米）
  function project(x, z) {
    let bd = Infinity, bs = 0;
    const p = Lc.pts;
    for (let k = 0; k < p.length - 1; k++) {
      const ax = p[k].x, az = p[k].z, bx = p[k + 1].x, bz = p[k + 1].z, vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
      const t = clamp(((x - ax) * vx + (z - az) * vz) / l2, 0, 1), qx = ax + vx * t, qz = az + vz * t, d = Math.hypot(x - qx, z - qz);
      if (d < bd) { bd = d; bs = Lc.cum[k] + t * Math.sqrt(l2); }
    }
    return { s: bs, d: bd };
  }
  const pointAt = (s) => {
    s = clamp(s, 0, Lc.len);
    const p = Lc.pts;
    for (let k = 0; k < p.length - 1; k++) if (s <= Lc.cum[k + 1] || k === p.length - 2) { const t = (s - Lc.cum[k]) / (Lc.cum[k + 1] - Lc.cum[k] || 1); return { x: lerp(p[k].x, p[k + 1].x, t), z: lerp(p[k].z, p[k + 1].z, t) }; }
    return p[p.length - 1];
  };
  // 离墙多近（XZ）
  function wallGap(x, z) {
    let m = Infinity;
    for (const c of Lc.walls) { const dx = Math.max(c.x0 - x, 0, x - c.x1), dz = Math.max(c.z0 - z, 0, z - c.z1); const d = Math.hypot(dx, dz); if (d < m) { m = d; } }
    return m;
  }

  // ---- 灯管：每帧把 3 盏点光源给最近的亮着的灯；闪
  function tubeSound(t, kind) {
    const p = { x: t.pos.x, y: Lc.def.h - 0.1, z: t.pos.z };
    if (kind === 'die') { W.sfx('cd_tick', p, { gain: -2, rate: 0.62 }); W.sfx('thump_low', p, { gain: -16, rate: 1.3 }); }
    else { W.sfx('cd_tick', p, { gain: -8, rate: 0.75 }); W.sfx('glitch_stut', p, { gain: -24, rate: 0.55 }); }      // 镇流器「滋」一下
  }
  let nextFlick = 0;
  W.onTick((dt) => {
    if (!Lc) return;
    const t0 = pnow();
    // 第一、二关：随机一根灯闪几下（只是变暗，不白闪）
    if (lv < 2 && state === 'walk' && t0 > nextFlick) {
      nextFlick = t0 + rnd(2600, 6000);
      const near = Lc.tubes.filter((t) => t.on && Math.hypot(t.pos.x - pl.pos.x, t.pos.z - pl.pos.z) < 9);
      const t = near[Math.floor(Math.random() * near.length)];
      if (t) { t.flick = t0 + rnd(380, 900); tubeSound(t, 'flick'); }
    }
    for (const t of Lc.tubes) {
      let k = t.on ? 1 : 0;
      if (t.on && t0 < t.flick) k = Math.random() < 0.4 ? 0.06 : 0.5 + Math.random() * 0.5;
      if (t.on && t0 < t.blackout) k = 0;
      t.k = lerp(t.k, k, k < t.k ? 1 : 0.5);
      t.mat.color.setRGB(0.12 + 1.7 * t.k, 0.13 + 1.8 * t.k, 0.14 + 1.9 * t.k);
    }
    const lit = Lc.tubes.filter((t) => t.k > 0.05).map((t) => [t, Math.hypot(t.pos.x - pl.pos.x, t.pos.z - pl.pos.z)]).sort((a, b) => a[1] - b[1]);
    pool.forEach((Lt, k) => {
      const it = lit[k];
      if (!it) { Lt.intensity = 0; return; }
      Lt.position.set(it[0].pos.x, Lc.def.h - 0.25, it[0].pos.z);
      Lt.intensity = 2.3 * it[0].k;
    });
  });

  // ---- 第一关：走到一半她头顶那根灯灭一下（0.5 秒），亮回来她还是那样站着（假警报）
  const falseAlarm = { done: false };
  // ---- 第三关：灯从身后一根根灭；身后的脚步
  const follow = {
    lastStep: 0, extra: false, n: 0, watched: false,
    reset() { this.lastStep = 0; this.extra = false; this.n = 0; },
    dist() { return lerp(6.5, 1.5, clamp(prog / Lc.len, 0, 1)); },
    pos() { const q = pointAt(prog - this.dist()); return { x: q.x, y: 0.05, z: q.z }; },
    step(gain = 0) { const p = this.pos(); W.sfx('step_real', p, { gain: -7 + gain, rate: 0.8 + Math.random() * 0.06, delay: 0.2 + Math.random() * 0.06 }); this.lastStep = pnow(); this.n++; if (this.n % 6 === 1) fcLog.push(['follow', this.n, +this.dist().toFixed(1)]); },
  };
  pl.onStep = (n, f) => {
    if (lv !== 2 || state !== 'walk' || f.forced) return;
    if (prog / Lc.len < 0.12) return;
    // 你回头看着那边：它不走
    if (follow.watched) return;
    follow.step(f.quiet ? -6 : 0);
  };
  W.onTick(() => {
    if (lv !== 2 || state !== 'walk') return;
    // 灯：走过 1.3 米以后在你身后灭
    for (const t of Lc.tubes) if (t.on && !t.dead0 && prog > t.s + 1.3) { t.on = false; tubeSound(t, 'die'); fcLog.push(['dark', t.i]); }
    const dead = Lc.tubes.filter((t) => !t.on).length / Lc.tubes.length;
    torch.base = lerp(4.2, 8.5, dead);
    if (Lc.tubes.every((t) => !t.on)) stopHum();
    // 回头：脚步那儿在不在你前面
    const fp = follow.pos(), fw = pl.forward(), dx = fp.x - pl.pos.x, dz = fp.z - pl.pos.z, dl = Math.hypot(dx, dz) || 1;
    follow.watched = (fw.x * dx + fw.z * dz) / dl > 0.45;
    // 你停下：它也停；第一次会晚半拍多走一步
    if (!follow.extra && follow.n > 3 && stillFor(520) && pnow() - follow.lastStep < Math.max(900, gapMs * 4) && !follow.watched) { follow.extra = true; follow.step(-2); fcLog.push(['extraStep']); }
  });

  // ---- 日光灯的嗡嗡（房间那一路，跟着总音量；20 秒一段接着放）
  let hum = null, humT = 0, humOn = false;
  function startHum() { humOn = true; const go = () => { if (!humOn || done) return; try { hum = WW.audio?.started ? WW.audio.sfx('lamp_hum', { gain: 9 }) : null; } catch (e) { hum = null; } humT = setTimeout(go, 19800); }; go(); }
  function stopHum() { if (!humOn) return; humOn = false; clearTimeout(humT); try { hum && hum.stop(); } catch (e) { /* ignore */ } hum = null; }
  g.onEnd(() => stopHum());

  // ---- 她探头（第二关）
  const narrowScr = () => (window.innerWidth || 1280) < (window.innerHeight || 720) * 1.05;
  const PK = L[1].peek;
  // 竖屏视野窄：脸大一点、探得更出来（整张半脸都探出来，靠向走廊中线；眼睛差不多在 1.6 米高）、离得近一点才探，这样能占到屏幕宽的四分之一左右
  const PKN = { k: 1.7, out: 1.0, near: 1.3, from: 4.2, to: 2.0 };
  let pk = { k: 1, uHide: PK.uHide, uOut: PK.uOut, near: 2.0, from: 7.5, to: 3 };
  function pkFit() {
    const n = narrowScr(), k = n ? PKN.k : 1, w = PK.w * k;
    pk = n ? { k, uHide: w / 2 + 0.06, uOut: w / 2 - w * PKN.out, near: PKN.near, from: PKN.from, to: PKN.to }
      : { k, uHide: PK.uHide, uOut: PK.uOut, near: 2.0, from: 7.5, to: 3 };
    peekBB.mesh.scale.set((PK.side === 'left' ? -1 : 1) * k, k, k);     // 拐向左边：图镜像，露出来的半张脸朝着拐角
  }
  pkFit();
  function peekIn() {
    if (peek || peekDone) return;
    peekDone = g.now() || 1;
    pkFit();
    peek = { t0: g.now(), u: pk.uHide, look: 0, frac: 0 };
    peekBB.show(true); peekBB.setFrame(0);
    g.round(3, { peek: 'corner', side: PK.side });
    const at = { x: PK.vx, y: 1.5, z: PK.vz };
    // 同一帧：闷闷的一下 + 一口气（在她那儿）
    W.sfx('thump_low', at, { gain: safe ? -10 : -3 });
    W.sfx('breath_out', at, { gain: safe ? -8 : 0, delay: 0.45 });
    if (!WW.audio?.started) A.synth.thumpBreath().then((b) => A.play(b, { gain: safe ? -6 : -1, close: true, pan: PK.side === 'right' ? 0.5 : -0.5 }));
    fcLog.push(['in', PK.side]);
    // 安全模式：探出来 1.3 秒以后眼睛换成全黑的 0.4 秒
    if (safe && peekBB.frames.length > 1) { g.later(1300, () => { if (peek) peekBB.setFrame(1); }); g.later(1700, () => peekBB.setFrame(0)); }
  }
  function peekOut(why) {
    if (!peek) return;
    fcLog.push(['out', why || '', Math.round(g.now() - peek.t0), +peek.frac.toFixed(2)]);
    peek = null; peekBB.show(false);
    if (why !== 'jump' && why !== 'pause') { try { WW.audio?.glitch?.('hiccup', 160, { gain: safe ? -20 : -12 }); } catch (e) { /* ignore */ } }
  }
  W.onTick((dt) => {
    if (!peek) return;
    // 1.2 秒慢慢探出来，然后跟着你微微转一点
    const k = clamp((g.now() - peek.t0) / 1200, 0, 1), e = 1 - Math.pow(1 - k, 2.2);
    peek.u = lerp(pk.uHide, pk.uOut, e);
    const m = peekBB.mesh;
    m.position.set(PK.vx + PK.dout[0] * peek.u + PK.inward[0] * 0.08, PK.y0, PK.vz + PK.dout[1] * peek.u + PK.inward[1] * 0.08);
    const ang = Math.atan2(pl.pos.x - m.position.x, pl.pos.z - m.position.z);
    let dy = ang - PK.rotY; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    m.rotation.set(0, PK.rotY + clamp(dy, -0.3, 0.3), PK.tilt, 'YXZ');
    // 测试用：露出来的那一截占屏幕宽多少（拐角到脸的外边）
    const a = new THREE.Vector3(PK.vx, PK.y0, PK.vz).project(W.camera), b = new THREE.Vector3(PK.vx + PK.dout[0] * (peek.u - PK.w * pk.k / 2), PK.y0, PK.vz + PK.dout[1] * (peek.u - PK.w * pk.k / 2)).project(W.camera);
    if (a.z < 1 && b.z < 1) peek.frac = Math.max(peek.frac, Math.min(1, Math.abs(a.x - b.x) / 2));
  });

  // ---- 跳脸（WW.fx.hit：前面 0.28 秒房间声掉没，同一帧黑 + 她的脸 + 尖的一声；820 毫秒后硬切到带泪的眼睛，再全黑一下，硬切回来）
  const JUMP = [G.config.jumpArt, 'img/scare/jump_focus.jpg'].filter(Boolean).map((u) => G.asset(u));
  const EYE = G.asset('img/eye/eye_stare_small_tear.png');
  try { WW.fx?.preload?.([JUMP[0], EYE]); } catch (e) { /* ignore */ }
  function jumpDue() {
    if (jumped || state !== 'walk' || lv !== 1) return false;
    const s = prog / Lc.len;
    if (g.now() - tLvWalk < 1200) return false;
    return s > 0.8 && ((peekDone && g.now() - peekDone > 2500) || s > 0.93);
  }
  async function jumpScare() {
    jumped = true; g.detail.jumped = lv + 1;
    fcLog.push(['jump', lv, Math.round(prog / Lc.len * 100)]);
    if (peek) peekOut('jump');
    pl.locked = true; pl.lookLocked = true;      // 不清按键：一直按着的话，回来以后接着走
    noWallUntil = pnow() + 99999;
    const fx = WW.fx;
    if (!fx || !fx.hit) { pl.locked = pl.lookLocked = false; noWallUntil = pnow() + 700; return; }
    const h = fx.hit({
      lead: safe ? null : 'silence', leadMs: 280, black: true, hush: !safe,
      image: [{ src: JUMP[0], at: 0 }].concat(safe ? [] : [{ src: EYE, at: 820 }, { src: null, at: 970 }]),
      imageFit: narrowScr() ? 'contain' : 'cover', ms: safe ? 600 : 1040, sound: safe ? 'thud' : 'sting', after: 'snap', tail: 900,
      stimulus: 'scare', buzz: safe ? 0 : 450, priority: 2,
      onLand: () => {
        if (!safe) A.synth.thumpBreath().then((b) => A.play(b, { gain: 0, close: true }));
        stopHum();
      },
    });
    await h.done;
    if (!g.alive) return;
    pl.locked = false; pl.lookLocked = false;
    noWallUntil = pnow() + 700;
    // 回来以后更静：嗡嗡声过 3 秒才回来
    g.later(3000, () => { if (!done && lv === 1) startHum(); });
  }

  // ---- 碰墙
  function fail() {
    if (state !== 'walk') return;
    state = 'fail';
    const seen = !!peek;
    peekOut('edge');
    g.detail.fails = (g.detail.fails || 0) + 1; lvFails++;
    fcLog.push(['fail', lv, Math.round(prog / Lc.len * 100)]);
    // 同一帧：墙那边闷的一下（HRTF）+ 画面横着一撕
    const fw = pl.forward();
    W.sfx('knock_hit', { x: pl.pos.x + fw.x * 0.4, y: 1.2, z: pl.pos.z + fw.z * 0.4 }, { gain: -10, rate: 0.8 });
    A.synth.soft('fail').then((b) => A.play(b, { gain: -10 }));
    W.post.uShake.value = safe ? 0.15 : 0.6;
    pl.locked = true; pl.clearInput();
    if (seen) small('她看见你了', 1800); else g.toast('碰到墙了', 'warn', 900);
    (async () => {
      await g.sleep(260); W.post.uShake.value = 0;
      await W.fade(1, 260);
      if (!g.alive || done) return;
      restart();
      pl.locked = false;
      await W.fade(0, 420);
    })().catch(() => {});
  }

  // ---- 每帧：进度、碰墙、探头、跳脸、终点
  // 真实的一帧多长（慢机器上「停下来」要按帧算，不然每一帧之间都像停了）
  let gapMs = 16, lastT = 0;
  W.onTick(() => { const t = pnow(); if (lastT) gapMs = lerp(gapMs, t - lastT, 0.3); lastT = t; });
  const stillFor = (ms) => pnow() - pl.moveAt > Math.max(ms, gapMs * 2.5);
  W.onTick(() => {
    if (state !== 'walk' || done || W.paused) return;
    const pr = project(pl.pos.x, pl.pos.z);
    if (pr.s > prog && pr.s - prog < 2.5) prog = pr.s;
    best = Math.max(best, prog);
    const s = prog / Lc.len;
    // 碰墙：贴上墙连着两帧（推着墙走）才算
    const gap = wallGap(pl.pos.x, pl.pos.z);
    if (pnow() > noWallUntil && gap < pl.radius + 0.01 && pnow() - pl.moveAt < 120) { if (++contactN >= 2) { contactN = 0; fail(); return; } }
    else contactN = 0;
    // 第一关：走到一半，她头顶那根灯灭一下
    if (lv === 0 && !falseAlarm.done && s > 0.5) {
      falseAlarm.done = true;
      const t = Lc.tubes.slice().sort((a, b) => Math.hypot(a.pos.x - Lc.herAt.x, a.pos.z - Lc.herAt.z) - Math.hypot(b.pos.x - Lc.herAt.x, b.pos.z - Lc.herAt.z))[0];
      if (t) { t.blackout = pnow() + 650; tubeSound(t, 'die'); g.later(700, () => tubeSound(t, 'flick')); fcLog.push(['falseAlarm']); }
    }
    // 第二关：专心走了一会儿（走了 2 秒以上、过了三成），拐角在画面里，离 3–7.5 米：她探出来
    if (lv === 1 && !peekDone && s > 0.28 && s < 0.78 && g.now() - tLvWalk > 2000) {
      pkFit();
      const dv = Math.hypot(PK.vx - pl.pos.x, PK.vz - pl.pos.z);
      if (dv < pk.from && dv > pk.to) {
        const v = new THREE.Vector3(PK.vx - PK.dout[0] * 0.1, 1.5, PK.vz - PK.dout[1] * 0.1).project(W.camera);
        if (v.z < 1 && Math.abs(v.x) < 0.8 && Math.abs(v.y) < 0.9) peekIn();
      }
    }
    if (peek) {
      const dv = Math.hypot(PK.vx - pl.pos.x, PK.vz - pl.pos.z), out = g.now() - peek.t0;
      if (dv < pk.near) peekOut('near');
      else if (out > 1800 && stillFor(650)) peekOut('stop');
    }
    if (jumpDue()) { jumpScare(); return; }
    // 终点
    const e = Lc.end;
    if (s > 0.85 && Math.hypot(pl.pos.x - e.x, pl.pos.z - e.z) < 0.55) win();
  });

  async function win() {
    if (state !== 'walk') return;
    state = 'done';
    fcLog.push(['win', lv]);
    A.synth.ding(1320).then((b) => A.play(b, { gain: -8 }));
    const r = resolveLv; resolveLv = null; r && r();
  }

  // 切走：她缩回去，这一关从起点重来（引擎自己会停画面）
  g.onPause(() => { peekOut('pause'); if (state === 'walk' && !done) restart(); });

  // ---- 测试用
  P.root.__fc = { log: fcLog, lv: () => lv, state: () => state, prog: () => prog / (Lc ? Lc.len : 1), peek: () => !!peek, peekMesh: () => peekBB && peekBB.mesh, jumped: () => jumped,
    path: () => Lc.pts.map((p) => [p.x, p.z]), pos: () => [pl.pos.x, pl.pos.z, pl.yaw], fps: () => W.fps, quality: () => W.q.level };
  G._vr = { W, phase: () => `L${lv + 1}:${state}`, fc: P.root.__fc };
  g.onEnd(() => { if (G._vr && G._vr.W === W) G._vr = null; css.remove(); });

  // ---- 开局卡（盖在已经在动的走廊上面）
  pl.locked = true;
  startHum();
  await g.intro({
    title: '专注力训练',
    rules: `沿着地上的线走到寞寞那儿<br>碰到墙就从头再走<br>三关要在${SECS}秒内走完`,
    go: '开始',
    sub: coarse() ? '用左下角的摇杆走路' : '用方向键走路和转身',
  });
  W.ensureFull();
  pl.locked = false;
  tEnd = g.now() + SECS * 1000;
  const timeUp = new Promise((r) => g.every(250, () => {
    if (done || timedOut) return;
    const left = Math.ceil((tEnd - g.now()) / 1000);
    if (left <= 15) P.setInfo(`第${lv + 1}/3关 · 剩${Math.max(0, left)}秒`);
    if (left <= 0) { timedOut = true; r(); }
  }));
  for (let i = Math.max(0, Math.min(2, o.level | 0)); i < 3; i++) {
    if (i > 0) { await W.fade(1, 380); }
    setLv(i);
    if (i > 0) W.fade(0, 650);
    await g.wait(Promise.race([new Promise((r) => { resolveLv = r; }), timeUp]));
    if (peek) peekOut(timedOut ? 'timeout' : 'done');
    if (timedOut) {
      state = 'done'; pl.locked = true; pl.clearInput();
      // 时间到：灯一下全灭，手电闪两下也灭了
      for (const t of Lc.tubes) if (t.on) { t.on = false; }
      if (Lc.tubes[0]) tubeSound(Lc.tubes[0], 'die');
      stopHum();
      torch.flicker(700);
      g.later(700, () => torch.set(false));
      g.toast('时间到', 'warn', 1400); await g.sleep(1400);
      break;
    }
    pl.locked = true; pl.clearInput();
    if (i < 2) {
      g.toast(`第${i + 1}关完成`, 'ok', 900);
      await g.sleep(1000);
      pl.locked = false;
    } else {
      // 最后：身后的最后一步，耳边一口气，同一帧黑掉
      await g.sleep(900);
      const fw = pl.forward();
      W.sfx('step_real', { x: pl.pos.x - fw.x * 0.7, y: 0.05, z: pl.pos.z - fw.z * 0.7 }, { gain: -2, rate: 0.8 });
      await g.sleep(520);
      W.sfx('breath_out', { x: pl.pos.x - fw.x * 0.3 + 0.12, y: 1.55, z: pl.pos.z - fw.z * 0.3 }, { gain: safe ? -10 : -2 });
      stopHum(); torch.set(false); W.fade(1, 0);
      fcLog.push(['behind']);
      await g.sleep(1300);
      g.toast('完成', 'ok', 900);
      await g.sleep(1000);
    }
  }
  done = true;
  stopHum();
  g.detail.peeked = !!peekDone; g.detail.jumped = jumped ? g.detail.jumped : 0;
  g.detail.level = lv + 1;
  g.detail.vr = Object.assign({}, g.detail.vr, { fps: Math.round(W.fps), level: W.q.level });
  const won = !timedOut, idle = timedOut && g.inputs === 0;
  const result = won ? 'win' : idle ? 'quit' : 'lose', why = won ? 'done' : idle ? 'ignored' : 'timeout';
  g.closePanel();
  g.declare(result, why);
  // ---- 后手（直播画面里，至少 8 秒；和 2D 一样）
  if (won) {
    // 走完了：她凑到玻璃前，盯着你最后看着的那个地方（画面正中），眼睛不动
    const tgt = { x: 0.5, y: 0.58 };
    if (g.has('glassLook')) g.S('glassLook', tgt, { ms: 8200 }); else g.S('headTo', 'camera', { ms: 500 });
    if (peekDone || jumped) g.later(2600, () => { if (WW.chat?.herType) WW.chat.herType('……', { force: true, raw: true, glance: false }); });
    await g.sleep(9200);
  } else {
    g.onEnd(() => { WW.stage?.realEyes?.(false); WW.stage?.shot?.('stream'); });
    g.S('snapClose', { stare: true, cold: false });
    await g.sleep(900);
    g.S('realEyes', true, { track: true, blink: false });
    await g.sleep(8000);
    g.S('realEyes', false); g.S('shot', 'stream'); g.S('headTo', null);
  }
  return { result, reason: why, detail: g.detail };
}

// ------------------------------------------------------------------ 一关的走廊
// 格子：(i, j) → x = ox + i·c，z = −j·c（往北是 −z）。墙是门洞以外每一格没有邻居的那一面；碰撞盒在墙后面
function buildLevel(W, def, li, R) {
  const c = def.c, h = def.h, ox = li * 120;
  const group = new THREE.Group(); W.scene.add(group);
  const cells = [], key = (i, j) => i + ',' + j, set = new Map();
  let ci = 0, cj = 0;
  const add = (i, j, path) => { const k = key(i, j); if (!set.has(k)) set.set(k, { i, j, path, n: cells.length }); if (path) cells.push({ i, j }); };
  add(0, 0, true);
  const turns = [{ i: 0, j: 0 }], dirs = [];
  for (const mv of def.moves.split(' ')) {
    const d = DIRS[mv[0]], n = +mv.slice(1);
    for (let k = 0; k < n; k++) { ci += d[0]; cj -= d[1]; add(ci, cj, true); }
    turns.push({ i: ci, j: cj }); dirs.push(d);
  }
  for (const [at, dch, n] of def.stubs || []) { const d = DIRS[dch]; let { i, j } = cells[at]; for (let k = 0; k < n; k++) { i += d[0]; j -= d[1]; add(i, j, false); } }
  const X = (i) => ox + i * c, Z = (j) => -j * c;
  const pts = turns.map((t) => ({ x: X(t.i), z: Z(t.j) }));
  const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z));
  const len = cum[cum.length - 1];
  const out = { def, group, pts, cum, len, walls: [], tubes: [], start: pts[0], end: pts[pts.length - 1], yaw0: Math.atan2(-dirs[0][0], -dirs[0][1]) };

  // 每一格在路上的方向（给装饰分左右）
  const cellDir = new Map();
  cells.forEach((cl, k) => { let seg = 0; while (seg < dirs.length - 1 && k > (cum[seg + 1] / c)) seg++; cellDir.set(key(cl.i, cl.j), dirs[Math.min(seg, dirs.length - 1)]); });

  // 地面、天花板
  for (const cl of set.values()) {
    const f = W.plane({ w: c, h: c, x: X(cl.i), y: 0, z: Z(cl.j), rotX: -Math.PI / 2, mat: R.mats.floor, parent: group });
    scaleUV(f.geometry, c / 2, c / 2);
    const ce = W.plane({ w: c, h: c, x: X(cl.i), y: h, z: Z(cl.j), rotX: Math.PI / 2, mat: R.mats.ceil, parent: group });
    scaleUV(ce.geometry, c / 2.9, c / 2.9);
  }
  // 墙：每一格四面，没有邻居就是墙。合并成长条
  const edges = [];
  for (const cl of set.values()) {
    for (const [sd, d] of Object.entries(DIRS)) {
      if (set.has(key(cl.i + d[0], cl.j - d[1]))) continue;
      edges.push({ cl, sd, d });
    }
  }
  const runs = new Map();
  for (const e of edges) {
    const horiz = e.sd === 'N' || e.sd === 'S';
    const line = horiz ? Z(e.cl.j) + e.d[1] * c / 2 : X(e.cl.i) + e.d[0] * c / 2;
    const a = horiz ? X(e.cl.i) : Z(e.cl.j);
    const k = e.sd + ':' + line.toFixed(3);
    if (!runs.has(k)) runs.set(k, { sd: e.sd, d: e.d, horiz, line, list: [] });
    runs.get(k).list.push({ a, e });
  }
  for (const r of runs.values()) {
    r.list.sort((p, q) => p.a - q.a);
    let seg = [r.list[0]];
    const flush = () => {
      const a0 = seg[0].a - c / 2, a1 = seg[seg.length - 1].a + c / 2, L = a1 - a0, mid = (a0 + a1) / 2;
      // 墙面朝走廊里面：法线 = −d
      const rotY = Math.atan2(-r.d[0], -r.d[1]);
      const p = r.horiz ? { x: mid, z: r.line } : { x: r.line, z: mid };
      const m = W.plane({ w: L, h, x: p.x, y: h / 2, z: p.z, rotY, mat: R.mats.wall, parent: group });
      scaleUV(m.geometry, L / h, 1);
      // 碰撞：墙后面 0.4 米厚，两头多出 0.2
      const T = 0.4, ex = 0.2;
      const col = r.horiz
        ? { x0: a0 - ex, x1: a1 + ex, z0: r.d[1] < 0 ? r.line - T : r.line, z1: r.d[1] < 0 ? r.line : r.line + T }
        : { z0: a0 - ex, z1: a1 + ex, x0: r.d[0] < 0 ? r.line - T : r.line, x1: r.d[0] < 0 ? r.line : r.line + T };
      out.walls.push(W.addCollider(Object.assign(col, { y0: 0, y1: h, name: 'wall' })));
    };
    for (let k = 1; k < r.list.length; k++) { if (Math.abs(r.list[k].a - r.list[k - 1].a - c) < 1e-3) seg.push(r.list[k]); else { flush(); seg = [r.list[k]]; } }
    flush();
  }
  // 装饰：门、教室窗户、外窗、柜子（贴在墙面上 1 厘米）
  for (const e of edges) {
    const pd = cellDir.get(key(e.cl.i, e.cl.j)) || dirs[0];
    // 相对走的方向：左边 = 把走的方向往左转 90°
    const left = [pd[1], -pd[0]];
    const sd = e.d[0] === left[0] && e.d[1] === left[1] ? 'L' : e.d[0] === -left[0] && e.d[1] === -left[1] ? 'R' : null;
    if (!sd || !e.cl || set.get(key(e.cl.i, e.cl.j)).path === false) continue;
    const kind = def.deco(set.get(key(e.cl.i, e.cl.j)).n, sd);
    if (!kind) continue;
    const rotY = Math.atan2(-e.d[0], -e.d[1]);
    const cx = X(e.cl.i) + e.d[0] * (c / 2 - 0.012), cz = Z(e.cl.j) + e.d[1] * (c / 2 - 0.012);
    const S = { door: [0.92, 2.05, 1.025], locker: [Math.min(1.5, c * 0.85), 1.5, 0.75], win: [Math.min(1.55, c * 0.9), 1.03, 1.62], out: [Math.min(1.6, c * 0.9), 1.06, 1.6] }[kind];
    W.plane({ w: S[0], h: S[1], x: cx, y: S[2], z: cz, rotY, mat: R.mats[kind], parent: group, receive: true });
  }
  // 死路尽头放一扇门（像能进去其实是墙）
  for (const cl of set.values()) if (!cl.path) {
    const nb = Object.entries(DIRS).filter(([, d]) => !set.has(key(cl.i + d[0], cl.j - d[1])));
    const far = nb.find(([, d]) => set.has(key(cl.i - d[0], cl.j + d[1])));
    if (far) { const d = far[1]; W.plane({ w: 0.92, h: 2.05, x: X(cl.i) + d[0] * (c / 2 - 0.012), y: 1.025, z: Z(cl.j) + d[1] * (c / 2 - 0.012), rotY: Math.atan2(-d[0], -d[1]), mat: R.mats.door, parent: group }); }
  }
  // 地上的线（中间那条），起点圈、终点圈（「寞寞」）
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
    const horiz = Math.abs(b.x - a.x) > Math.abs(b.z - a.z);
    W.plane({ w: horiz ? L + 0.11 : 0.11, h: horiz ? 0.11 : L + 0.11, x: (a.x + b.x) / 2, y: 0.004, z: (a.z + b.z) / 2, rotX: -Math.PI / 2, mat: R.lineMat, parent: group, receive: false });
  }
  const s0 = pts[0], s1 = pts[pts.length - 1], d0 = dirs[0], d1 = dirs[dirs.length - 1];
  W.plane({ w: 0.9, h: 0.9, x: s0.x, y: 0.006, z: s0.z, rotX: -Math.PI / 2, rotY: Math.atan2(-d0[0], -d0[1]), mat: R.startMat, parent: group, receive: false });
  W.plane({ w: 1.15, h: 1.15, x: s1.x, y: 0.006, z: s1.z, rotX: -Math.PI / 2, rotY: Math.atan2(-d1[0], -d1[1]), mat: R.endMat, parent: group, receive: false });
  out.endDir = d1;
  out.herAt = { x: s1.x + d1[0] * 0.58, z: s1.z + d1[1] * 0.58 };
  // 日光灯：每两格一根，顺着走的方向；第三关最后 dark 根本来就不亮
  cells.forEach((cl, k) => {
    if (k % 2 !== 1 && k !== cells.length - 1) return;
    const d = cellDir.get(key(cl.i, cl.j)) || dirs[0];
    const horiz = d[0] !== 0;
    const mat = W.mat({ unlit: true, color: 0xffffff });
    const x = X(cl.i), z = Z(cl.j);
    W.box({ x, y: h - 0.05, z, w: horiz ? 1.22 : 0.16, h: 0.05, d: horiz ? 0.16 : 1.22, mat: R.mats.fixture, parent: group, cast: false });
    W.box({ x, y: h - 0.085, z, w: horiz ? 1.15 : 0.07, h: 0.035, d: horiz ? 0.07 : 1.15, mat, parent: group, cast: false, receive: false });
    out.tubes.push({ i: out.tubes.length, pos: { x, z }, mat, on: true, k: 1, flick: 0, blackout: 0, s: k * c });
  });
  if (def.dark) out.tubes.slice(-def.dark).forEach((t) => { t.dead0 = true; t.on = false; t.k = 0; });
  // 第二关：拐角（peekTurn 是第几个拐弯）那儿她从墙后面探出来
  if (def.peekTurn != null) {
    const k = def.peekTurn, C = pts[k], din = dirs[k - 1], dout = dirs[k];
    const vx = C.x + dout[0] * c / 2 - din[0] * c / 2, vz = C.z + dout[1] * c / 2 - din[1] * c / 2;
    // 走的人看过去：拐向右边 = 她在右边，脸在左边露出来（图本来就是这样）；拐向左边就镜像
    const right = [-din[1], din[0]];
    const side = dout[0] === right[0] && dout[1] === right[1] ? 'right' : 'left';
    const w = 0.82 * (590 / 1324);
    out.peek = { vx, vz, din, dout, inward: din, side, rotY: Math.atan2(-din[0], -din[1]), tilt: side === 'right' ? -0.1 : 0.1,
      uHide: w / 2 + 0.06, uOut: w / 2 - w * 0.55, y0: 1.0, w };
  }
  return out;
}
function scaleUV(geo, su, sv) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
}
