// 专注力训练（2026-12-08 新加，之后按用户意见调轻）。自习平台自己的小游戏：
// 沿着路线把鼠标（手指）从起点走到她那儿（终点是她的头像，「寞寞」），碰到边就重来。三关：第一关宽，第二关窄，第三关又宽又短（喘口气）。
// （2026-12-09 盲测：迷宫很机械、跟她没关系。所以终点是她：你一路往她那儿走，她探出头看你走过来，快到的时候她先冲过来；
//   第三关终点空了，只剩一个灰圈和「寞寞」两个字。）
// 面板右边留一条直播画面（peekStrip）。第二关你专心走了一会儿以后（在线里 2 秒以上、动得慢、走过三成）：
//   直播里的她从面板边后面慢慢探出头和眼睛，盯着你的指针（WW.stage.peekAround；没有就用旧的探头）。
//   同一帧：闷闷的一下 + 一口气。你停下或者碰到边，她一下缩回去（同一帧短短一下卡顿声）；碰边的话小字「她看见你了」，这一关重来。
// 跳脸（2026-12-08 用户：时间到才吓人早就有预期了）：第二关走到八成（她探出来至少 2.5 秒以后），她的脸一下冲满整个屏幕，尖的一声（探头是它的引子）。
//   整局只来一次。第二关吓过了，第三关就不再吓（2026-12-08 用户：第三关粗细全都像开始一样粗就行）。
// 然后面板正常关掉，直播里她坐在那儿看着你，很久。
(function (root) {
  'use strict';
  const WW = root.WW, G = WW.games, el = G._el, A = G.audio;
  G.css('wwg-css-focus', `
.wwg-focus .wwg-body{background:#fbfcfd;cursor:default}
.wwg-fc-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
.wwg-fc-peek{position:absolute;pointer-events:none;z-index:6;transform-origin:50% 100%}
.wwg-fc-peek img{display:block;width:100%;height:auto}
.wwg-fc-small{position:absolute;left:50%;top:18px;transform:translateX(-50%);font-size:15px;color:var(--ink-3,#8a919c);letter-spacing:.08em;pointer-events:none;z-index:7}
.wwg-fc-lv{display:inline-flex;gap:6px}
.wwg-fc-lv i{width:28px;height:6px;border-radius:3px;background:var(--paper-4,#e3e6ea)}
.wwg-fc-lv i.on{background:var(--accent,#3c6e91)}
.wwg-fc-jump{position:fixed;inset:0;z-index:2147483000;background:#000;pointer-events:none;overflow:hidden}
.wwg-fc-jump img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:none;animation:none}
.wwg-fc-jump.is-narrow img{object-fit:contain}
.wwg-fc-jump.is-safe{background:rgba(0,0,0,.5)}
.wwg-fc-jump.is-safe img{opacity:.45}
`);

  // 路线（1000×600 的虚拟画布），宽度是虚拟单位
  const LEVELS = [
    { pts: [[70, 300], [230, 170], [400, 420], [580, 170], [760, 420], [930, 300]], w: () => 62 },
    { pts: [[70, 470], [180, 140], [300, 460], [420, 140], [540, 460], [660, 140], [780, 460], [930, 300]], w: () => 36, peekAt: [0.3, 0.78] },
    // 第三关：喘口气。和第一关一样粗，路也短
    { pts: [[70, 330], [330, 220], [620, 380], [930, 300]], w: () => 62 },
  ];
  function spline(pts, n) {
    const out = [];
    const P = [pts[0], ...pts, pts[pts.length - 1]];
    for (let i = 1; i < P.length - 2; i++) {
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push([f(P[i - 1][0], P[i][0], P[i + 1][0], P[i + 2][0]), f(P[i - 1][1], P[i][1], P[i + 1][1], P[i + 2][1])]);
      }
    }
    out.push(pts[pts.length - 1]);
    // 累计长度
    let L = 0; const s = [0];
    for (let i = 1; i < out.length; i++) { L += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]); s.push(L); }
    return { p: out, s: s.map((v) => v / L), len: L };
  }

  // 3D 版（夜里学校的走廊，js/games/vr/focus3d.js）先试；没有 WebGL2、太慢、?vr=0 的话 play() 返回 null，走下面原来的 2D
  G.vrImport = G.vrImport || ((p) => import(G.asset(p) + '?v=1').catch((e) => { console.warn('[vr]', e); return null; }));
  G._def('focus', async function (g) {
    if (!g.opts.flat) { const m = await G.vrImport('js/games/vr/focus3d.js'); const r = m && (await m.play(g)); if (r) return r; }
    const o = g.opts;
    const light = o.light || G.light();
    const P = g.open({ title: '专注力训练', minW: 1000, minH: 600, phoneH: 0.86, peekStrip: o.peekStrip ?? 0.2 });
    const cv = el('canvas', { class: 'wwg-fc-cv' });
    P.body.append(cv);
    const c = cv.getContext('2d');
    const lvEl = el('span', { class: 'wwg-fc-lv' }, el('i'), el('i'), el('i'));
    const tip = el('span', { html: '从 <b>起点</b> 沿着路线走到 <b>寞寞</b> 那儿，别碰到边' });
    const herImg = new Image(); herImg.onload = () => { try { draw(); } catch (e) { /* ignore */ } }; herImg.src = G.avatarOf('寞寞', 'her');
    P.setFoot(el('div', { style: { display: 'contents' } }, lvEl, tip));
    // 她的头（兜底用的图）
    // 兜底的图（面板外面没地方、或者没有舞台时，在面板里面从边上探进来）：
    // 下边：头顶 + 眼睛往上冒（peek_top）；左右：半张脸从边上探进来（peek_side，右边镜像）
    // 全黑眼睛的那两张（topVoid / sideVoid）只在安全模式里换上去；平时就是不眨眼的正常眼睛，一直盯着
    const PA = Object.assign({ top: 'img/scare/peek_top.png', topVoid: 'img/scare/peek_top_void.png', side: 'img/scare/peek_side.png', sideVoid: 'img/scare/peek_side_void.png' }, G.config.peekArt || {}, o.peekArt || {});
    const voidOk = g.safe();
    const peekImgs = (async () => {
      const [top, topVoid, side, sideVoid] = await Promise.all([PA.top, voidOk && PA.topVoid, PA.side, voidOk && PA.sideVoid].map((u) => (u ? G.loadImg(G.asset(u)) : null)));
      return {
        bottom: top ? [top, topVoid] : [await G.loadImg(G.asset(`img/games/peek_${light}.png`)), voidOk ? await G.loadImg(G.asset(`img/games/peek_void_${light}.png`)) : null],
        side: side ? [side, sideVoid] : null,
      };
    })();
    if (g.has('breakoutPrepare')) { try { g.S('breakoutPrepare'); } catch (e) { /* ignore */ } }

    // ---- 坐标：虚拟 1000×600 → 画布；竖屏时转 90°
    let view = { k: 1, ox: 0, oy: 0, rot: false, w: 0, h: 0, dpr: 1 };
    function layout() {
      const r = P.body.getBoundingClientRect();
      const dpr = Math.min(2, root.devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      const rot = r.height > r.width * 1.15;
      const VW = rot ? 600 : 1000, VH = rot ? 1000 : 600;
      const k = Math.min(r.width / VW, r.height / VH) * 0.94;
      // 面板为了留出右边那条变窄了：路的屏幕粗细按原来的面板补回来（最多 1.35 倍）
      const ws = Math.max(1, Math.min(1.35, (rot ? 0.6 : 0.85) / k));
      view = { k, ox: (r.width - VW * k) / 2, oy: (r.height - VH * k) / 2, rot, w: r.width, h: r.height, dpr, ws };
    }
    const toScreen = ([x, y]) => (view.rot ? [view.ox + (600 - y) * view.k, view.oy + x * view.k] : [view.ox + x * view.k, view.oy + y * view.k]);
    const toVirt = (sx, sy) => (view.rot ? [(sy - view.oy) / view.k, 600 - (sx - view.ox) / view.k] : [(sx - view.ox) / view.k, (sy - view.oy) / view.k]);

    let lv = 0, path = null, state = 'wait', at = 0, best = 0, insideSince = 0, peek = null, peekDone = false, lastMove = 0, speed = 0, lastPt = null, trail = [], flashRed = 0, done = null, lvFails = 0, jumped = false, tEnd = Infinity;
    const setLv = (i) => {
      lv = i; path = spline(LEVELS[i].pts, 28); state = 'wait'; at = 0; best = 0; lvFails = 0;
      P.setInfo(`第${i + 1}/3关`);
      [...lvEl.children].forEach((d, j) => d.classList.toggle('on', j <= i));
      g.round(i + 1);
      draw();
    };
    function nearest(vx, vy) {
      // 只在当前位置附近找，免得路线挨得近的地方跳过去
      let bi = 0, bd = Infinity;
      const lo = state === 'trace' ? Math.max(0, at - 40) : 0, hi = state === 'trace' ? Math.min(path.p.length - 1, at + 40) : path.p.length - 1;
      for (let i = lo; i <= hi; i++) { const d = Math.hypot(path.p[i][0] - vx, path.p[i][1] - vy); if (d < bd) { bd = d; bi = i; } }
      return { i: bi, d: bd };
    }
    function draw() {
      if (!path) return;
      c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      c.clearRect(0, 0, view.w, view.h);
      // 淡淡的格子纸
      c.strokeStyle = 'rgba(60,110,145,.06)'; c.lineWidth = 1;
      for (let x = 0; x < view.w; x += 24) { c.beginPath(); c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, view.h); c.stroke(); }
      for (let y = 0; y < view.h; y += 24) { c.beginPath(); c.moveTo(0, y + 0.5); c.lineTo(view.w, y + 0.5); c.stroke(); }
      const L = LEVELS[lv];
      const seg = (from, to, extra, color) => {
        for (let i = from; i < to; i++) {
          const a = toScreen(path.p[i]), b = toScreen(path.p[i + 1]);
          c.strokeStyle = color; c.lineWidth = L.w(path.s[i]) * view.ws * view.k + extra; c.lineCap = 'round';
          c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
        }
      };
      const n = path.p.length - 1;
      seg(0, n, 3, flashRed > 0 ? 'rgba(209,67,67,.9)' : '#9fb3c4');       // 边
      seg(0, n, 0, '#ffffff');                                               // 路
      if (state === 'trace' && at > 0) {    // 走过的：一根细线
        c.strokeStyle = 'rgba(60,110,145,.7)'; c.lineWidth = Math.max(2, 3 * view.k); c.lineCap = 'round'; c.lineJoin = 'round';
        c.beginPath(); for (let i = 0; i <= at; i++) { const q = toScreen(path.p[i]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } c.stroke();
      }
      const s0 = toScreen(path.p[0]), s1 = toScreen(path.p[n]);
      const R = Math.max(18, 30 * view.k);
      c.fillStyle = state === 'trace' ? '#cfe3d6' : '#3d9a6a'; c.beginPath(); c.arc(s0[0], s0[1], R, 0, Math.PI * 2); c.fill();
      // 终点是她：头像（第二关她冲过来以后，第三关这儿是空的）
      const gone = jumped && lv === 2;
      c.save(); c.beginPath(); c.arc(s1[0], s1[1], R, 0, Math.PI * 2); c.closePath();
      c.fillStyle = gone ? '#e6eaee' : '#3c6e91'; c.fill();
      if (!gone && herImg.complete && herImg.naturalWidth) { c.clip(); c.drawImage(herImg, s1[0] - R, s1[1] - R, R * 2, R * 2); }
      c.restore();
      c.strokeStyle = gone ? '#c3ccd5' : '#3c6e91'; c.lineWidth = Math.max(2, 3 * view.k); c.beginPath(); c.arc(s1[0], s1[1], R, 0, Math.PI * 2); c.stroke();
      const fs = Math.max(13, 15 * view.k * 1.2);
      c.font = `600 ${fs}px ${getComputedStyle(document.body).fontFamily}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#fff'; c.fillText(state === 'trace' ? '' : '起点', s0[0], s0[1]);
      c.fillStyle = gone ? '#a7b1bb' : '#3c6e91'; c.fillText('寞寞', s1[0], s1[1] + R + fs * 0.9);
      if (resume && state === 'trace') { const q = toScreen(path.p[at]); c.strokeStyle = '#3d9a6a'; c.lineWidth = Math.max(2, 3 * view.k); c.beginPath(); c.arc(q[0], q[1], Math.max(14, 22 * view.k), 0, Math.PI * 2); c.stroke(); }
    }
    layout();
    const fcLog = [];
    P.root.__fc = { log: fcLog, pts: () => path && path.p.map(toScreen), lv: () => lv, state: () => state, peek: () => peek && peek.mode, peekAt: () => LEVELS[lv].peekAt, s: () => path && path.s };   // 测试用
    // 排版变了（进出全屏、Esc、窗口变）：路线跟着挪了，指针还在原处。不算碰边：从走到的地方接着走（那儿画一个圈）
    let resume = false;
    g.panel.onLayout = () => requestAnimationFrame(() => { layout(); if (state === 'trace') resume = true; draw(); });
    const shifting = () => !!(G.fs && G.fs.settling && G.fs.settling());

    function fail(text, cls) {
      state = 'wait'; at = 0; insideSince = 0; resume = false;
      flashRed = 1; draw();
      g.later(380, () => { flashRed = 0; draw(); });
      A.synth.soft('fail').then((b) => A.play(b, { gain: -8 }));
      if (text) {
        const t = el('div', { class: cls || 'wwg-toast warn', text });
        P.body.append(t); setTimeout(() => t.remove(), cls ? 1600 : 900);
      }
      g.detail.fails = (g.detail.fails || 0) + 1; lvFails++;
    }

    // ---- 她探头
    // 离指针最近的边；舞台版要从面板外面探进来，所以那条边外面得有地方（手机上面板占满宽度，就用面板里面的图）
    function nearestEdge(px, py, outside) {
      const r = (outside ? P.root : P.body).getBoundingClientRect();
      const room = { top: r.top, left: r.left, right: innerWidth - r.right };
      // 舞台版从面板外面的上、左、右探进来；图片版在面板里面从下、左、右探进来
      let d = Object.entries(outside ? { top: py - r.top, left: px - r.left, right: r.right - px } : { bottom: r.bottom - py, left: px - r.left, right: r.right - px });
      if (outside) d = d.filter(([k]) => room[k] > 90);
      d.sort((a, b) => a[1] - b[1]);
      return d.length ? d[0][0] : null;
    }
    async function peekIn(px, py) {
      if (peek || peekDone) return;
      peekDone = g.now() || 1;
      const useStage = g.has('breakout') && !o.noBreakout && !!nearestEdge(px, py, true);
      const edge = nearestEdge(px, py, useStage);
      // 直播画面里，她从面板边后面探出来（面板相对 #player 的位置给舞台）
      const pl = document.getElementById('player'), plr = pl && pl.getBoundingClientRect(), pr0 = P.root.getBoundingClientRect();
      if (g.has('peekAround') && plr && plr.width) {
        // 面板相对 #player 的位置，用 player 的比例给（舞台把大于 2 的数当成屏幕像素）
        // 只给盖住画面的那一部分（手机上面板比画面高得多）
        const fx = (v) => Math.max(0, Math.min(1, (v - plr.left) / plr.width)), fy = (v) => Math.max(0, Math.min(1, (v - plr.top) / plr.height));
        const rect = { x: fx(pr0.left), y: fy(pr0.top), w: fx(pr0.right) - fx(pr0.left), h: fy(pr0.bottom) - fy(pr0.top) };
        const side = plr.right - pr0.right > pr0.left - plr.left ? 'right' : 'left';
        peek = { edge: side, t0: g.now(), mode: 'around' };
        g.round(3, { peek: 'around', side });
        A.synth.thumpBreath().then((b) => A.play(b, { gain: g.safe() ? -6 : -1, close: true, pan: side === 'left' ? -0.5 : 0.5 }));
        const pr = g.S('peekAround', rect, { side, ms: 1600 });
        fcLog.push(['in', side, 'around', rect]);
        Promise.resolve(pr).then((r) => fcLog.push(['around', r && r.done, r && r.busy])).catch(() => {});
        return;
      }
      peek = { edge, t0: g.now(), mode: null };
      g.round(3, { peek: edge });
      A.synth.thumpBreath().then((b) => A.play(b, { gain: g.safe() ? -6 : -1, close: true, pan: edge === 'left' ? -0.6 : edge === 'right' ? 0.6 : 0.0001 }));
      const r = P.root.getBoundingClientRect();
      if (useStage) {
        peek.mode = 'stage';
        const bo = { rect: P.root, edge, inMs: 1200, outMs: 320, size: Math.max(120, Math.min(260, r.width * 0.24)) };
        if (edge === 'top') bo.x = px; else bo.y = Math.max(r.top + 40, Math.min(r.bottom - 60, py));
        g.S('breakout', 'peek', bo);
        fcLog.push(['in', edge, 'stage', Math.round(bo.x || bo.y)]);
      } else {
        peek.mode = 'img';
        const art = await peekImgs;
        let e2 = edge;
        if (e2 !== 'bottom' && !art.side) e2 = 'bottom';
        const [im, imv] = e2 === 'bottom' ? art.bottom : art.side;
        if (!im || !peek) { peek = null; return; }
        peek.edge = e2;
        const br = P.body.getBoundingClientRect();
        const ar = im.naturalHeight / im.naturalWidth;
        let w, h, T;
        if (e2 === 'bottom') {
          w = Math.max(160, Math.min(320, br.width * 0.36)); h = w * ar;
          const x = Math.max(0, Math.min(br.width - w, px - br.left - w / 2));
          T = [`translate(${x}px,${br.height}px)`, `translate(${x}px,${br.height - h}px)`];
        } else {
          h = Math.max(220, Math.min(380, br.height * 0.62)); w = h / ar;
          const y = Math.max(0, Math.min(br.height - h, py - br.top - h * 0.3));
          T = e2 === 'left' ? [`translate(${-w}px,${y}px)`, `translate(0px,${y}px)`]
            : [`translate(${br.width}px,${y}px) scaleX(-1)`, `translate(${br.width - w}px,${y}px) scaleX(-1)`];
        }
        const box = el('div', { class: 'wwg-fc-peek' }, el('img', { src: im.src, alt: '' }));
        Object.assign(box.style, { width: w + 'px', left: '0', top: '0', transformOrigin: '50% 50%', transform: T[0] });
        P.body.append(box);
        peek.box = box; peek.T = T; peek.imv = imv; peek.im = im;
        fcLog.push(['in', e2, 'img']);
        requestAnimationFrame(() => requestAnimationFrame(() => { box.style.transition = 'transform 1.2s cubic-bezier(.25,.6,.3,1)'; box.style.transform = T[1]; }));
      }
      // 1.2 秒探出来以后：舞台上的她，眼睛换成真眼睛 0.4 秒（安全模式还是全黑）；兜底的图在安全模式里才换全黑那张，平时不换
      g.later(1300, () => {
        if (!peek) return;
        if (peek.mode === 'stage') { g.S('scareFace', { eyes: g.safe() ? 'void' : 'real' }); g.later(400, () => g.S('scareFace', null)); }
        else if (peek.imv) { const img = peek.box.firstChild; img.src = peek.imv.src; g.later(400, () => { if (peek && peek.box) img.src = peek.im.src; }); }
      });
    }
    function peekOut(why) {
      if (!peek) return;
      fcLog.push(['out', why || '', Math.round(g.now() - peek.t0)]);
      const p = peek; peek = null;
      if (p.mode === 'around') {        // 一下缩回去，同一帧短短一下卡顿声（跳脸的时候不用，尖叫盖过去）
        g.S('peekAround', null, { ms: 0 });
        if (why !== 'jump') { try { WW.audio?.glitch?.('hiccup', 160, { gain: g.safe() ? -20 : -12 }); } catch (e) { /* ignore */ } }
      }
      else if (p.mode === 'stage') { g.S('scareFace', null); g.S('breakout', 'none'); }
      else if (p.box) { p.box.style.transition = 'transform .3s ease-in'; p.box.style.transform = p.T[0]; setTimeout(() => p.box.remove(), 340); }
    }
    // ---- 跳脸
    // 图：她自己的脸（照片眼睛，jump_focus）；没有就用真眼睛 + 黑泪那张。硬切：不闪白、不放大、不抖，脸就在那儿；最后硬切到一只带泪的眼睛
    const narrowScr = () => (root.innerWidth || 1280) < (root.innerHeight || 720) * 1.05;
    const sqOf = (u) => u.replace(/(\/img\/scare\/|^img\/scare\/)((?:real|tilt|smile|void)(?:_tears)?)\.(jpe?g|png)$/, '$1$2_sq.$3');
    const JUMP = [G.config.jumpArt, 'img/scare/jump_focus.jpg', 'img/scare/real_tears.jpg'].filter(Boolean);
    const jumpImgs = (async () => {
      let face = null;
      // 窄屏（和 ui.scare 同一个判断）：有 _sq 的换 _sq；所有图整张放在黑里（contain），不裁眼睛
      for (const u of JUMP) { face = await G.loadImg(G.asset(narrowScr() ? sqOf(u) : u)); if (face) break; }
      return { face, eye: await G.loadImg(G.asset('img/eye/eye_stare_small_tear.png')) };
    })();
    function jumpDue() {
      if (jumped || state !== 'trace' || !path) return false;
      const s = path.s[at] || 0;
      if (lv === 1) return s > 0.8 && ((peekDone && g.now() - peekDone > 2500) || s > 0.93);   // 探头是引子：她出来至少 2.5 秒以后
      if (lv === 2) return s > 0.85;     // 只在第二关没吓到的时候（jumped 还是 false）
      return false;
    }
    async function jumpScare() {
      jumped = true; g.detail.jumped = lv + 1;
      fcLog.push(['jump', lv, Math.round((path.s[at] || 0) * 100)]);
      const safe = g.safe(), AU = WW.audio;
      const art = await jumpImgs;
      if (!art.face || !g.alive || done) return;
      // 屋里的声音先掉没 0.28 秒，再一下砸进来
      let cut = false;
      if (!safe && AU?.cut) { try { AU.cut('silence'); cut = true; } catch (e) { /* ignore */ } }
      await g.sleep(safe ? 0 : 280);
      if (!g.alive) { if (cut) try { AU.cut('restore'); } catch (e) { /* ignore */ } return; }
      const box = el('div', { class: 'wwg-fc-jump' + (safe ? ' is-safe' : '') + (narrowScr() ? ' is-narrow' : ''), 'aria-hidden': 'true' }, el('img', { src: art.face.src, alt: '' }));
      document.body.append(box);
      WW.ui?.stimulus?.mark?.('scare');
      if (!safe) {
        if (AU?.jump) AU.jump({ gain: -1 });
        else { AU?.sting?.({ gain: -1, dur: 1.1 }); A.synth.thumpBreath().then((b) => A.play(b, { gain: 0, close: true })); }
        WW.meta?.buzz?.(450);
      }
      await g.sleep(safe ? 500 : 820);
      if (!safe && art.eye) { box.firstChild.src = art.eye.src; await g.sleep(150); box.firstChild.remove(); await g.sleep(70); }
      box.remove();
      if (cut) g.later(900, () => { try { const c = AU.state?.()?.cut; if (!c || c === 'silence') AU.cut('restore'); } catch (e) { /* ignore */ } });
    }
    g.onEnd(() => { document.querySelectorAll('.wwg-fc-jump').forEach((x) => x.remove()); });
    g.onEnd(() => { if (peek) { const p = peek; peek = null; if (p.mode === 'around') { WW.stage?.peekAround?.(null, { ms: 0 }); } else if (p.mode === 'stage') { WW.stage?.scareFace?.(null); WW.stage?.breakout?.('none', { ms: 0 }); } else p.box?.remove(); } });

    // ---- 输入
    function onPt(e) {
      if (!g.alive || done) return;
      const r = cv.getBoundingClientRect();
      const sx = e.clientX - r.left, sy = e.clientY - r.top;
      const now = g.now();
      // 速度：最近 400 毫秒走过的路 / 时间（事件会被合并，逐个算不准）
      if (lastPt) trail.push([now, Math.hypot(e.clientX - lastPt.x, e.clientY - lastPt.y)]);
      while (trail.length && now - trail[0][0] > 400) trail.shift();
      speed = trail.reduce((a, b) => a + b[1], 0) / Math.max(0.15, (now - (trail[0] ? trail[0][0] : now)) / 1000);
      lastPt = { x: e.clientX, y: e.clientY, t: now };
      if (e.pointerType !== 'mouse' && e.type === 'pointermove' && !(e.buttons & 1) && e.pressure === 0) return;
      lastMove = now;
      const [vx, vy] = toVirt(sx, sy);
      const L = LEVELS[lv];
      if (state === 'wait') {
        const s0 = path.p[0];
        if (Math.hypot(vx - s0[0], vy - s0[1]) < 34) { state = 'trace'; at = 0; insideSince = now; resume = false; draw(); }
        return;
      }
      if (state !== 'trace') return;
      if (resume) {
        // 回到走到的那个点附近才接着算
        const q = path.p[at];
        if (Math.hypot(vx - q[0], vy - q[1]) > L.w(path.s[at]) * view.ws / 2 + 6) return;
        resume = false; insideSince = now; draw();
      }
      if (shifting()) return;
      const nn = nearest(vx, vy);
      const half = L.w(path.s[nn.i]) * view.ws / 2;
      if (nn.d > half + 0.8) {
        const seen = !!peek;
        peekOut('edge');
        fail(seen ? '她看见你了' : '碰到边了', seen ? 'wwg-fc-small' : null);
        return;
      }
      at = Math.max(at, nn.i); best = Math.max(best, at);
      draw();
      // 她探出来以后眼睛跟着你的指针
      if (peek && peek.mode === 'around' && now - peek.t0 > 1500 && now - (peek.lookT || 0) > 220) { peek.lookT = now; g.S('lookAtPage', e.clientX, e.clientY, { hold: 900, blink: false, slow: 0.25 }); }
      // 第二关专心走了一会儿（在线里 ≥2 秒、动得慢、走过三成）：她从面板边后面探出来
      if (L.peekAt && !peekDone && path.s[at] > L.peekAt[0] && path.s[at] < L.peekAt[1] && now - insideSince > 2000 && (speed < 420 || path.s[at] > 0.55)) peekIn(e.clientX, e.clientY);
      // 快到终点了：跳脸（在线里专心走了一会儿才算）。她还探着头：先一下缩回去，同一刻脸冲上来
      if (now - insideSince > 1200 && jumpDue()) { if (peek) peekOut('jump'); jumpScare(); }
      const end = path.p[path.p.length - 1];
      if (Math.hypot(vx - end[0], vy - end[1]) < 30 && at > path.p.length - 8) win();
    }
    function onUp(e) {
      if (e.pointerType === 'mouse' || state !== 'trace' || done) return;
      // 手指离开屏幕：这一关重来（不算碰边）
      peekOut('up');
      state = 'wait'; at = 0; draw();
    }
    g.on(cv, 'pointermove', onPt);
    g.on(cv, 'pointerdown', (e) => { try { cv.releasePointerCapture?.(e.pointerId); } catch (err) { /* ignore */ } onPt(e); });
    g.on(cv, 'pointerup', onUp);
    g.on(cv, 'pointerleave', (e) => { if (state === 'trace' && e.pointerType === 'mouse' && !resume && !shifting()) { const seen = !!peek; peekOut('leave'); fail(seen ? '她看见你了' : '碰到边了', seen ? 'wwg-fc-small' : null); } });
    // 停下来她就缩回去
    g.every(100, () => { if (peek && g.now() - lastMove > 650 && g.now() - peek.t0 > 1800) peekOut('stop'); });
    // 切走：她缩回去，这一关从起点重来
    g.onPause(() => { peekOut('pause'); if (state === 'trace') { state = 'wait'; at = 0; draw(); } });

    let resolveLv;
    function win() {
      if (state !== 'trace') return;
      state = 'done';
      A.synth.ding(1320).then((b) => A.play(b, { gain: -8 }));
      const r = resolveLv; resolveLv = null; r?.();
    }

    await g.intro({ title: '专注力训练', rules: `从 <b>起点</b> 出发，沿着路线走到<b>寞寞</b>那儿。<br>碰到边就要重来，一共三关，限时${o.seconds || 90}秒。`, go: '开始', sub: '手机上用手指按住拖' });
    // 限时（游戏时间，切走不算）：o.seconds，默认 90 秒；最后 15 秒在标题栏倒数
    tEnd = g.now() + (o.seconds || 90) * 1000;
    let timedOut = false;
    const timeUp = new Promise((r) => g.every(250, () => {
      if (done || timedOut) return;
      const left = Math.ceil((tEnd - g.now()) / 1000);
      if (left <= 15) P.setInfo(`第${lv + 1}/3关 · 剩${Math.max(0, left)}秒`);
      if (left <= 0) { timedOut = true; r(); }
    }));
    for (let i = Math.max(0, Math.min(2, o.level | 0)); i < 3; i++) {
      setLv(i);
      await g.wait(Promise.race([new Promise((r) => { resolveLv = r; }), timeUp]));
      if (peek) { peekOut(timedOut ? 'timeout' : 'done'); }
      if (timedOut) { state = 'done'; g.toast('时间到', 'warn', 1400); await g.sleep(1400); break; }
      g.toast(i < 2 ? `第${i + 1}关完成` : '完成', 'ok', 900);
      await g.sleep(1000);
    }
    done = true;
    g.detail.peeked = !!peekDone; g.detail.jumped = jumped ? g.detail.jumped : 0;
    g.detail.level = lv + 1;
    const won = !timedOut, idle = timedOut && g.inputs === 0;   // 开始以后一下都没动过：算没理
    const result = won ? 'win' : idle ? 'quit' : 'lose', why = won ? 'done' : idle ? 'ignored' : 'timeout';
    const lp = lastPt;
    g.closePanel();
    g.declare(result, why);
    // ---- 后手（直播画面里，至少 8 秒）
    if (won) {
      // 走完了：她凑到玻璃前，盯着你最后停下的那个地方看，眼睛不动
      const pl = document.getElementById('player'), pr = pl && pl.getBoundingClientRect();
      const tgt = lp && pr && pr.width ? { x: Math.max(0.12, Math.min(0.88, (lp.x - pr.left) / pr.width)), y: Math.max(0.15, Math.min(0.85, (lp.y - pr.top) / pr.height)) } : { x: 0.5, y: 0.6 };
      if (g.has('glassLook')) g.S('glassLook', tgt, { ms: 8200 }); else g.S('headTo', 'camera', { ms: 500 });
      if (peekDone || jumped) g.later(2600, () => { if (WW.chat?.herType) WW.chat.herType('……', { force: true, raw: true, glance: false }); });
      await g.sleep(9200);
    } else {
      // 时间到：专心的是她。镜头一下推到她脸前，她不动，眼睛换成真人的眼睛，不眨，一直看着你
      g.onEnd(() => { WW.stage?.realEyes?.(false); WW.stage?.shot?.('stream'); });
      g.S('snapClose', { stare: true, cold: false });
      await g.sleep(900);
      g.S('realEyes', true, { track: true, blink: false });
      await g.sleep(8000);
      g.S('realEyes', false); g.S('shot', 'stream'); g.S('headTo', null);
    }
    return { result, reason: why, detail: g.detail };
  });
})(window);
