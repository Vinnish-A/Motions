// 氛围：它只在你不看的时候动（docs/v5-rethink.md §3、§4.1、§4.3）。WW.atmos
//
// 1 木头人：WW.atmos.step 0..8。玩家移开视线（切出去、画面被盖住一半以上 4 秒、往下滑出去六成或小窗、玩小游戏、黑帧、
//   转场卡）满 3 秒，而且段落允许（S1 ≤1、S2 ≤3、S3 ≤5、S4 ≤7；8 是高潮的：椅子空了），就进一步。
//   变化在没人看的时候做完：回来的时候它已经在那儿了，不响，没人说。整场最多一次，一个常驻观众在 20 秒后打一个「?」。
//     1 窗帘靠窗那一边被拉开一条黑缝          2 窗帘像是有人站在后面，脸贴着布
//     3 她连人带椅子离镜头近了一点（creepPose 0.3）  4 桌上多了一个杯子（prop cup2）
//     5 黑窗户里多了一个人的头和肩膀            6 她换了只手写字（penHand L）
//     7 她坐到镜头正前方（creepPose 0.7）       8 高潮：椅子空了（climax.js 的事；这里只记一笔）
//   房间的变化是和原图逐像素对齐的整张图（img/room/creep/，art/v5/atmos/ 生成），用 S.setPlate 换上去。
// 2 背景里的人：S2–S4 一共 2–4 次，你正看着的时候，窗帘缝、黑窗户、窗边的角落里，一个很暗的人形 1.5 秒淡出来，
//   待 3–6 秒，一刀切掉。同一帧一声很轻的（她那边地板响一下；窗户那个是房间的声音掉一下）。不配刺耳声；
//   导演的拍子、小游戏、高潮的时候不出。
// 3 导演：每一步发 atmos:step {step, k, ms}，人出来发 atmos:figure {where, ms}（导演让开一会儿，见 director creepWait）
//
// WW.atmos.step / state() / reasons()（现在算不算「没在看」，和为什么）/ toStep(n)（高潮用，只记不演）
// WW.atmos.debug = { setStep(n), figure(where, {hold, fade}) }：只给联系表用
(function (root) {
  'use strict';
  const WW = (root.WW = root.WW || {});
  if (WW.atmos) return;
  const doc = root.document;
  const bus = () => WW.bus, D = () => WW.director, S = () => WW.stage;
  const rand = (a, b) => a + Math.random() * (b - a);
  const emit = (k, p) => { try { bus()?.emit?.(k, p); } catch (e) { /* ignore */ } };
  const SRC = (doc.currentScript && doc.currentScript.src) || new URL('js/atmos.js', root.location.href).href;
  const CREEP = new URL('../img/room/creep/', SRC).href, ROOM = new URL('../img/room/', SRC).href;

  const CAP = { 1: 1, 2: 3, 3: 5, 4: 7 };                // 每段最多走到第几步
  const STATE = [0, 1, 2, 2, 2, 5, 5, 5, 5];              // 第几步用哪张房间图
  // 手机（播放器窄于 600 px）：所有变化都小得看不见，她挪得再多一点、窗户里那个头再重一点、背景里的人大一点往中间站
  const phone = () => { const p = doc.getElementById('player'); const w = p ? p.getBoundingClientRect().width : root.innerWidth; return w > 0 && w < 600; };
  const POSE = (n) => (n >= 7 ? (phone() ? 0.8 : 0.7) : n >= 3 ? (phone() ? 0.4 : 0.3) : 0);
  const T = { ep: 3000, occ: 4000, occK: 0.5, scrollOut: 0.6, gap: 30000, clean: 8000, figGap: 60000, afterStep: 25000, fadeIn: 1500 };
  // 背景里的人：每段一次，进段以后多少可见秒（S4 有一半机会再来一次）
  const FIG_AT = { 2: [45000, 95000], 3: [40000, 100000], 4: [30000, 80000] };

  // ---------------------------------------------------------------- 存档（整场直播一份；清除观看记录就没了）
  const DEF = () => ({ step: 0, figs: [], q: false, lastStep: -1e9, lastFig: -1e9, rc: 0, floor: false });
  let sv = Object.assign(DEF(), WW.store?.get?.('atmos', null) || {});
  const save = () => { try { WW.store?.set?.('atmos', sv); } catch (e) { /* ignore */ } };

  // ---------------------------------------------------------------- 只数页面看得见的时间
  let vt = 0, lastNow = performance.now();
  const vclock = () => { const n = performance.now(); if (!doc.hidden) vt += Math.min(1500, n - lastNow); lastNow = n; return vt; };
  if (sv.lastStep > 0 || sv.lastFig > 0) { sv.lastStep = -1e9; sv.lastFig = -1e9; } // 上一次打开页面的钟不算

  // ---------------------------------------------------------------- 「没在看」
  const seen = { occ: null, occSince: 0, black: 0, monitor: false, mini: false, miniClosed: false, quietUntil: 0 };
  function occCover(s) {
    // 盖住画面多少（不算往下滑出去的那一块，那个单独算）：在画面上撒 16×9 个点数一数
    if (!s || !s.on || !Array.isArray(s.all)) return 0;
    const rs = s.all.filter((b) => b.source !== 'viewport').map((b) => b.rect);
    if (!rs.length) return 0;
    let n = 0;
    for (let i = 0; i < 16; i++) for (let j = 0; j < 9; j++) {
      const x = (i + 0.5) / 16, y = (j + 0.5) / 9;
      if (rs.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)) n++;
    }
    return n / 144;
  }
  function slotOut() {
    // 播放器那块地方滑出视口多少（小窗的时候播放器本身被挪走了，看原来的位置）
    const el = doc.getElementById('player-slot') || doc.getElementById('player');
    if (!el) return 0;
    const r = el.getBoundingClientRect(); if (r.height < 10) return 1;
    let top = 0; const tb = doc.getElementById('topbar');
    if (tb) { const cs = getComputedStyle(tb), tr = tb.getBoundingClientRect(); if (/fixed|sticky/.test(cs.position) && tr.top <= 1) top = tr.bottom; }
    const vis = Math.max(0, Math.min(r.bottom, root.innerHeight) - Math.max(r.top, top));
    return 1 - vis / r.height;
  }
  function reasons(now = performance.now()) {
    const r = [];
    if (doc.hidden) r.push('hidden');
    const cov = occCover(seen.occ);
    if (cov > T.occK) { if (!seen.occSince) seen.occSince = now; if (now - seen.occSince >= T.occ) r.push('occluded'); } else seen.occSince = 0;
    const out = slotOut();
    const miniOn = !!(WW.ui?.mini?.isOn?.() ?? seen.mini);
    const dock = doc.getElementById('mini-dock');
    if (miniOn) r.push(dock && !dock.hidden ? 'mini' : 'miniClosed');
    else if (out > T.scrollOut) r.push(out > 0.95 ? 'scrollFull' : 'scroll');
    if (WW.games?.running) r.push('game');
    const P = doc.getElementById('player');
    if (now < seen.black || doc.querySelector('#player .ov-black:not([hidden])') || doc.querySelector('.wwfx') || WW.ui?.blackout?.isOn?.()) r.push('black');
    const ownCover = P && P.dataset.cover === 'realcam' && catchOn.on;           // 我们自己盖的那张不算
    if (P && ((P.dataset.cover && P.dataset.cover !== 'none' && !ownCover) || P.dataset.scene || P.dataset.buffer)) r.push('cover');
    if (seen.monitor) r.push('monitor');
    if (WW.audio?.state?.()?.cut === 'silence') r.push('cut');     // 舞台的黑帧（房间同时没了声音）
    return r;
  }

  // ---------------------------------------------------------------- 变化落在画面哪一块；那一块上面有没有东西挡着
  // 房间图上的框（1920x1080 px）。窗帘、窗户是房间图本身；3/6/7 是她，4 是桌子右边那个杯子
  const REG = { 1: [520, 0, 760, 720], 2: [520, 0, 760, 720], 3: [600, 120, 1360, 1080], 4: [1240, 780, 1500, 1010], 5: [270, 0, 545, 445], 6: [640, 640, 1360, 1080], 7: [500, 80, 1420, 1080] };
  const PANE_R = [[273, 0], [530, 0], [538, 437], [287, 437]];                  // 右边那扇玻璃
  const BOOKS = [[124, 726], [420, 712], [446, 780], [446, 1012], [26, 1012], [26, 904], [49, 897], [49, 834]];
  const DESK_Y = 886;                                                            // 桌面后沿
  // 手机上背景里的人：大 1.3 倍。角落那个被画面左边切着，只能贴着左边往里长（挪开的话切口就露在画面中间了），
  // 书和桌子照样挡在她前面；窗帘缝里那半张脸夹在窗框和窗帘之间，不动
  const PHONE_FIG = { window: { s: 1.3, at: 'bc', clip: PANE_R, twice: true }, corner: { s: 1.3, at: 'tl', occlude: true }, curtain: { s: 1 } };
  function figRect(where, L, ph = phone()) {
    const f = J?.[L]?.figs?.[where]; if (!f) return null;
    const [x0, y0, x1, y1] = f.rect, T = ph ? PHONE_FIG[where] : null;
    if (!T || T.s === 1 && !T.dx) return [x0, y0, x1, y1];
    const w = (x1 - x0) * T.s, h = (y1 - y0) * T.s;
    let nx = x0 + (T.dx || 0), ny = y0;
    if (T.at === 'bc') { nx = (x0 + x1) / 2 - w / 2 + (T.dx || 0); ny = y1 - h; }
    return [nx, ny, nx + w, ny + h];
  }
  function screenOf(r) {
    // 房间图在屏幕上的位置（跟着镜头的平移、推近走）
    const bg = S()?.host?.querySelector?.('img'); const b = bg && bg.getBoundingClientRect();
    if (!b || b.width < 10) return null;
    const k = b.width / (J?.size?.[0] || 1920), kh = b.height / (J?.size?.[1] || 1080);
    return { x: b.left + r[0] * k, y: b.top + r[1] * kh, w: (r[2] - r[0]) * k, h: (r[3] - r[1]) * kh };
  }
  const hit = (a, b, m = 0) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;
  // 临时盖在画面上的东西（直播间自己的角标、心愿、专注计时、便签不算：它们一直在）
  const OVERLAY_SEL = '.pc-win, .ov-scene, .ov-monitor, .ov-cap, .ov-buffer, .ov-gate, .ov-loading, .cv, .wwfx, .wwg-panel, .share, .mwrap > .dlg, .toast, .ipn, .sh-toast, .menu, .chat-pop, .ctl-menu';
  function shown(n) { if (!n || n.hidden || !n.isConnected) return false; const cs = getComputedStyle(n); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05; }
  function overlayOn(r) {
    const R = r && screenOf(r); if (!R) return false;
    for (const n of doc.querySelectorAll(OVERLAY_SEL)) {
      if (!shown(n)) continue;
      const b = n.getBoundingClientRect(); if (b.width < 2 || b.height < 2) continue;
      if (hit(R, { x: b.left, y: b.top, w: b.width, h: b.height }, 4)) return n.className || n.tagName;
    }
    // ui.occlude 认识的弹窗（同桌、青少年模式之类），相对播放器的比例
    const P = doc.getElementById('player'), pr = P && P.getBoundingClientRect();
    for (const o of (seen.occ && seen.occ.all) || []) {
      if (!pr || o.source === 'viewport' || !o.rect) continue;
      const q = { x: pr.left + o.rect.x * pr.width, y: pr.top + o.rect.y * pr.height, w: o.rect.w * pr.width, h: o.rect.h * pr.height };
      if (hit(R, q)) return 'occlude:' + o.source;
    }
    // 弹幕很多的时候：那一块上面同时飘着两条以上，或者满屏都是
    const dms = [...doc.querySelectorAll('#player .dm')].filter(shown);
    if (dms.length >= 7) return 'danmaku';
    if (dms.filter((n) => { const b = n.getBoundingClientRect(); return hit(R, { x: b.left, y: b.top, w: b.width, h: b.height }); }).length >= 2) return 'danmaku';
    return false;
  }

  // ---------------------------------------------------------------- 资源
  let J = null, jP = null;
  function loadJson() {
    if (!jP) jP = fetch(CREEP + 'creep.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => (J = j));
    return jP;
  }
  const lightOf = () => (S()?.lighting || 'night');
  const has = (L) => !!(J && J[L]);
  function plateUrl(state, L = lightOf()) {
    if (!state || !has(L)) return null;
    const m = phone() && J[L].platesPhone?.[state];
    return m ? CREEP + m : J[L].plates[state] ? CREEP + J[L].plates[state] : null;
  }
  // 台灯灭了（lights('out')）用的那张：同一个房间、同一处变化（只有夜里有；窗户里那个人台灯一灭就照不出来了）
  function outUrl(state, L = lightOf()) { const f = state && has(L) && J[L].outs?.[state]; return f ? CREEP + f : null; }
  const withOut = (state, L, o) => { const u = outUrl(state, L); return u ? Object.assign({}, o, { out: u }) : o; };
  const warmed = new Map();
  function warm(url) {
    if (!url || warmed.has(url)) return warmed.get(url);
    const p = new Promise((res) => { const im = new Image(); im.decoding = 'async'; im.onload = () => { (im.decode ? im.decode() : Promise.resolve()).catch(() => null).then(() => { ready.add(url); res(im); }); }; im.onerror = () => res(null); im.src = url; });
    warmed.set(url, p); return p;
  }
  const ready = new Set();
  // 下一步要换的图已经在内存里了吗（没有就先不走：换图得在你回来之前做完）
  function nextReady() {
    const n = sv.step + 1, L = lightOf();
    if (STATE[n] === STATE[sv.step]) return true;
    const u = plateUrl(STATE[n], L); if (!u) return true;
    warm(u); return ready.has(u);
  }
  function warmAround() {
    const L = lightOf(); if (!has(L)) return;
    for (const k of [STATE[sv.step], STATE[Math.min(8, sv.step + 1)]]) { warm(plateUrl(k, L)); warm(outUrl(k, L)); }
  }

  // ---------------------------------------------------------------- 把某一步摆出来（只在没人看的时候调，或者开场）
  let applied = { state: -1, light: null, pose: -1, hand: null, cup: null, empty: false };
  let plateBusy = Promise.resolve();
  function setPlate(url, o) {
    const s = S(); if (!s) return Promise.resolve(false);
    if (s.setPlate) return s.setPlate(url, o);
    return Promise.resolve(fallbackPlate(url, o));
  }
  async function stage(n, o = {}) {
    const s = S(); if (!s) return;
    const L = lightOf(), st = STATE[n] || 0;
    if (st !== applied.state || L !== applied.light || o.force) {
      applied.state = st; applied.light = L;
      const url = plateUrl(st, L);
      plateBusy = plateBusy.then(() => setPlate(url, withOut(st, L, { hard: true }))).catch(() => false);
      await plateBusy;
    }
    const k = POSE(n);
    if (k !== applied.pose && s.creepPose) { applied.pose = k; try { s.creepPose(k); } catch (e) { console.warn('[atmos] creepPose', e); } }
    else if (k !== applied.pose && !s.creepPose) { applied.pose = k; fallbackPose(k); }
    const hand = n >= 6 ? 'L' : 'R';
    if (hand !== applied.hand && s.penHand) { applied.hand = hand; try { s.penHand(hand); } catch (e) { /* ignore */ } }
    const cup = n >= 4;
    if (cup !== applied.cup && s.prop) {
      applied.cup = cup;
      // 礼物给过她第二个杯子的话，那个杯子本来就在（perks）；这里只管自己放的
      if (cup) s.prop('cup2', true, { animate: false });
      else if (applied.cupMine) s.prop('cup2', false);
      applied.cupMine = cup;
    }
    if (o.debug) {
      const empty = n >= 8;
      if (empty !== applied.empty && s.hideHer) { applied.empty = empty; try { s.hideHer(empty); } catch (e) { /* ignore */ } }
    }
  }

  // ---------------------------------------------------------------- 往前走一步
  const ended = () => { const st = D()?.st; return !!(st && (st.ended || st.s5)) || !!WW.climax?.running; };
  const storyStage = () => +(D()?.st?.stage) || 0;
  let ep = null;                        // 这一次「没在看」：{t0, applied, step}
  async function advance(why) {
    const n = sv.step + 1;
    sv.step = n; sv.lastStep = vclock(); save();
    A.step = n;
    await stage(n);
    warmAround();
    emit('atmos:step', { step: n, k: POSE(n), ms: 14000, why });
    return n;
  }
  // 导演那边正在演（拍子、梗和骂人的那一级、大拍子前后）：不动，等它演完
  const busy = () => { const d = D(); return !!(d && (d.beatOn || d.peakQuiet?.() || d.rungOn?.())) || performance.now() < seen.quietUntil; };
  function canAdvance() {
    if (ended() || !J || busy()) return false;
    const cap = CAP[storyStage()] || 0;
    if (sv.step >= cap) return false;
    if (vclock() - sv.lastStep < T.gap) return false;
    if (!has(lightOf())) return false;
    if (fig.on || !nextReady()) return false;
    const reg = REG[sv.step + 1];
    if (reg && !doc.hidden && overlayOn(reg)) return false;                     // 那一块正被别的东西盖着：等它走了再动
    return true;
  }
  function tick() {
    const now = performance.now(); vclock();
    if (!S() || D()?.horrorReady?.() === false) return;
    if (applied.light && lightOf() !== applied.light) stage(sv.step, { force: true });   // 换了光：同一步换成这个光的图
    const r = reasons(now);
    A._r = r;
    if (r.length && !fig.on && sv.step > 0 && sv.step < 8 && !ended() && POSE(sv.step) !== applied.pose) stage(sv.step);
    if (fig.on && r.length) figCut('look-away');
    else if (fig.on && fig.where && overlayOn(figRect(fig.where, lightOf()))) figCut('overlay');
    if (r.length) {
      if (!ep) ep = { t0: r.includes('occluded') && seen.occSince ? seen.occSince : now, applied: false, step: 0 };
      // 满 3 秒就在这时候换（setPlate 要先载入、解码；留在你回来之前做完，别在你看着的那一帧才换）
      if (!ep.applied && now - ep.t0 >= T.ep && canAdvance()) { ep.applied = true; ep.step = sv.step + 1; advance(r.join('+')); }
      if (!ep.rc && now - ep.t0 >= RCT.away && r.some((x) => RCT.why.has(x))) rcArm(ep);
      if (catchOn.on && catchOn.seen) catchCut('away');                         // 你又移开了眼睛：它悄悄回去，不响
      cleanSince = 0;
    } else {
      if (ep) { const e = ep; ep = null; episodeEnd(e); }
      if (!cleanSince) cleanSince = now;
    }
    figTick(now);
  }
  let cleanSince = 0;
  function onMini(e) { seen.mini = !!(e && e.on); seen.miniClosed = !!(e && e.closed); }
  function episodeEnd(e) {
    if (e.applied && e.step) qMaybe(e.step);
    if (e.rc && catchOn.on && !catchOn.seen) catchSeen();
    else if (e.rc && !catchOn.on) e.rc.cancel = true;
  }

  // ---------------------------------------------------------------- 回来的那一下：直播还停在「真的」那台机位上
  // 你离开（切走、整个滑出去）一会儿再回来，画面还没切回来：同一个房间，照片一样真，多了人。你看着它就不动；
  // 你再移开眼睛它悄悄回去（不响）；或者你盯了八九秒，硬切回来，同一帧一下信号的毛刺。回来那一帧，房间的声音掉一下。
  // 只在 S4，一次比一次近：窗边站着一个人 → 椅子后面露出头和肩（隔至少 150 秒）→ 高潮前还排得下第三次、又是夜里，才是满墙的人
  // （图不是同一张底，硬切；白天不用）。
  // 窗边的人出现过以后（S4、夜里）有一次是地上那台机位：一串湿脚印往镜头这边走过来（img/lib/A18，只有夜里的）。
  const RC = {
    night: ['img/scene/realcam_one.jpg', 'img/scene/realcam_near.jpg', 'img/scene/realcam_crowd.jpg'],
    day: ['img/scene/realcam_one_day.jpg', 'img/scene/realcam_near_day.jpg', 'img/scene/realcam_crowd_day.jpg'],
    floor: 'img/lib/A18/A18_c1.jpg',
  };
  const RCT = { away: 12000, gap: 150000, hold: [8000, 9500], why: new Set(['hidden', 'scrollFull', 'miniClosed']) };
  const SITE = new URL('../', SRC).href;
  const catchOn = { on: false, seen: false, item: null, t: 0, timer: 0 };
  function rcPick() {
    const n = storyStage(), L = lightOf();
    if (n !== 4 || ended()) return null;                                         // 只在 S4：早了会提前说破高潮里那间空着的真房间
    if (L === 'night' && !sv.floor && sv.figs.some((f) => f.where === 'corner') && sv.rc >= 1) return { key: 'floor', url: SITE + RC.floor };
    const i = sv.rc | 0; if (i >= 3 || (i === 2 && L !== 'night')) return null; // 满墙的人只在夜里（白天像一张班级合影）
    const list = RC[L === 'day' ? 'day' : 'night'];
    return { key: 'rc' + i, url: SITE + list[i] };
  }
  function rcArm(e) {
    const L = WW.ui?.live;
    if (!L?.cover || !L.setCoverImage || (L.coverKind?.() || 'none') !== 'none') return;
    if (catchOn.on || fig.on || busy() || vclock() - (sv.lastRc || -1e9) < RCT.gap || vclock() - sv.lastFig < 30000) return;
    const it = rcPick(); if (!it) return;
    e.rc = it;
    warm(it.url).then((im) => {
      if (!im || it.cancel || ep !== e || !reasons().length) return;           // 你已经回来了：这次算了
      if ((L.coverKind?.() || 'none') !== 'none' || catchOn.on) return;
      L.setCoverImage('realcam', it.url); L.cover('realcam');                     // 没人看的时候盖上
      Object.assign(catchOn, { on: true, seen: false, item: it, t: 0 });
    });
  }
  function catchSeen() {
    catchOn.seen = true; catchOn.t = performance.now();
    try { WW.audio?.oddity?.('dropout'); } catch (e) { /* ignore */ }            // 回来那一帧：房间的声音没了一下
    emit('atmos:figure', { where: 'realcam', key: catchOn.item.key, ms: 16000 });
    sv.lastRc = vclock(); sv.lastFig = vclock();
    if (catchOn.item.key === 'floor') sv.floor = true; else sv.rc = (sv.rc | 0) + 1;
    save();
    catchOn.timer = setTimeout(() => catchCut('time'), rand(RCT.hold[0], RCT.hold[1]));
  }
  function catchCut(why) {
    if (!catchOn.on) return;
    clearTimeout(catchOn.timer);
    const L = WW.ui?.live;
    if (L?.coverKind?.() === 'realcam') L.cover('none');
    if (why === 'time') { try { WW.audio?.glitch?.('hiccup', 120); S()?.glitch?.('hiccup', 120); } catch (e) { /* ignore */ } }
    // 盖子的图还给导演原来那张
    try { L?.setCoverImage?.('realcam', SITE + (lightOf() === 'day' ? 'img/real/realcam_day.jpg' : 'img/real/realcam.jpg')); } catch (e) { /* ignore */ }
    Object.assign(catchOn, { on: false, seen: false, item: null });
  }

  // ---------------------------------------------------------------- 唯一的例外：一个常驻观众打了个「?」
  // 整场最多一次。只在两处房间变化之后：窗帘（2，一半机会）和黑窗户里的人（5）。你回来以后大约 20 秒
  function qMaybe(n) {
    if (sv.q) return;
    if (!(n === 5 || (n === 2 && Math.random() < 0.5))) return;
    sv.q = true; save();
    const due = vclock() + rand(18000, 23000);
    const iv = setInterval(() => {
      if (vclock() < due) return;
      if (ended()) { clearInterval(iv); return; }
      const d = D();
      if (reasons().length || busy()) { if (vclock() > due + 40000) clearInterval(iv); return; }
      clearInterval(iv);
      const C = WW.chat; if (!C?.viewerSays) return;
      const who = ['夜航', '小满'].find((u) => !C.silent?.has?.(u));
      if (who) C.viewerSays(who, '?');
    }, 500);
  }

  // ---------------------------------------------------------------- 背景里的人
  const fig = { on: false, plan: null, cut: null, where: null };
  function planFor(n) {
    if (!FIG_AT[n] || ended()) return;
    if (sv.figs.length >= 4) return;
    const done = sv.figs.filter((f) => f.stage === n).length;
    const want = n === 4 ? (sv.figs.length <= 1 ? 2 : Math.random() < 0.5 ? 2 : 1) : 1;
    if (done >= want) { fig.plan = null; return; }
    const [a, b] = FIG_AT[n];
    fig.plan = { stage: n, at: vclock() + (done ? rand(60000, 110000) : rand(a, b)) };
  }
  function pickWhere() {
    const used = new Set(sv.figs.map((f) => f.where)), st = STATE[sv.step];
    const ok = (w) => (w === 'curtain' ? st >= 1 : w === 'window' ? st < 5 : true);
    const order = { 2: ['window', 'curtain', 'corner'], 3: ['curtain', 'window', 'corner'], 4: ['corner', 'curtain', 'window'] }[storyStage()] || ['window', 'corner'];
    return order.find((w) => ok(w) && !used.has(w)) || order.find(ok) || null;
  }
  function figReady(now) {
    const d = D(), s = S();
    if (!s || !J || !has(lightOf()) || ended() || WW.games?.running) return false;
    if (!cleanSince || now - cleanSince < T.clean) return false;          // 你已经安安静静看了一会儿
    if (slotOut() > 0.1 || occCover(seen.occ) > 0.15) return false;
    if (busy() || (d && (d.herStaring || d.herAway || d.hold || d.calm))) return false;
    if (s.herHidden) return false;
    const a = WW.audio?.state?.(); if (a && a.cut && a.cut !== 'restore') return false;
    const t = vclock();
    if (t - sv.lastStep < T.afterStep || t - sv.lastFig < T.figGap) return false;
    return true;
  }
  const figClear = (where) => !overlayOn(figRect(where, lightOf()));
  function figTick(now) {
    if (fig.on || !fig.plan) return;
    if (storyStage() !== fig.plan.stage && !(storyStage() > fig.plan.stage && storyStage() <= 4)) { fig.plan = null; return; }
    const left = fig.plan.at - vclock();
    if (left < 20000) { const w = pickWhere(); if (w) prepare(w, lightOf()); }   // 先拼好（画布转图要一两秒），到点就能直接出
    if (left > 0 || !figReady(now)) return;
    const where = pickWhere(); if (!where) { fig.plan = null; return; }
    if (!figClear(where)) return;                                               // 那个位置正被盖着：过一会儿再看
    const n = fig.plan.stage; fig.plan = null;
    showFigure(where).then((shown) => {
      if (shown) { sv.figs.push({ where, stage: storyStage() || n }); save(); planFor(storyStage()); }
      else if (!ended() && FIG_AT[storyStage()]) fig.plan = { stage: storyStage(), at: vclock() + rand(25000, 45000) };   // 没出成：过一会儿再找机会
    });
  }
  // 拼好的那张留着：同一个位置、同一步、同一个光才用
  let prep = null;
  function prepare(where, L) {
    const key = `${where}|${STATE[sv.step]}|${L}|${phone() ? 'm' : 'd'}`;
    if (prep && prep.key === key) return prep.p;
    if (prep) { const old = prep; old.p.then((u) => { if (u && !old.used) URL.revokeObjectURL(u); }); }
    prep = { key, used: false, p: compose(where, L) };
    return prep.p;
  }
  // 当前这一步的房间图 + 那个人（RGBA 小图），在画布上拼成一整张，给 setPlate 淡进来
  async function compose(where, L) {
    const f = J[L].figs[where]; if (!f) return null;
    const base = await warm(plateUrl(STATE[sv.step], L) || ROOM + `room_${L}.jpg`), over = await warm(CREEP + f.file);
    if (!base || !over) return null;
    const cv = doc.createElement('canvas'); cv.width = base.naturalWidth; cv.height = base.naturalHeight;
    const g = cv.getContext('2d'); g.drawImage(base, 0, 0);
    const sx = cv.width / (J.size?.[0] || 1920), ph = phone(), Tm = ph ? PHONE_FIG[where] : null;
    const poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * sx, y * sx) : g.moveTo(x * sx, y * sx))); g.closePath(); };
    if (!Tm || (Tm.s === 1 && !Tm.dx)) {
      const [x0, y0] = f.rect;
      g.drawImage(over, x0 * sx, y0 * sx, over.naturalWidth * sx, over.naturalHeight * sx);
    } else {
      const [a, b, c, d] = figRect(where, L, true);
      g.save(); if (Tm.clip) { poly(Tm.clip); g.clip(); }
      g.drawImage(over, a * sx, b * sx, (c - a) * sx, (d - b) * sx);
      if (Tm.twice && L === 'night') g.drawImage(over, a * sx, b * sx, (c - a) * sx, (d - b) * sx);   // 夜里窗户上那个头重一点
      g.restore();
      if (Tm.occlude) {                                                          // 书和桌子还挡在她前面
        g.save(); poly(BOOKS); g.rect(0, DESK_Y * sx, cv.width, cv.height - DESK_Y * sx); g.clip(); g.drawImage(base, 0, 0); g.restore();
      }
    }
    const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.94));
    return blob ? URL.createObjectURL(blob) : null;
  }
  function sound(where, phase) {
    const a = WW.audio; if (!a) return;
    try {
      if (where === 'window' && phase === 'cut') { if (!a.oddity?.('dropout')) a.sfx?.('creak_real', { variant: 2 + Math.floor(Math.random() * 3), bus: 'room', gain: -9 }); }
      else if (where !== 'window' && phase === 'full') a.sfx?.('creak_real', { variant: 2 + Math.floor(Math.random() * 3), bus: 'room', gain: -7 });
    } catch (e) { /* ignore */ }
  }
  async function showFigure(where, o = {}) {
    const L = lightOf(); if (!has(L) || fig.on) return false;
    fig.on = true; fig.where = where;
    const url = await prepare(where, L);
    if (prep) { prep.used = true; prep = null; }
    if (!url || (!o.force && reasons().length)) { fig.on = false; if (url) URL.revokeObjectURL(url); return false; }
    const back = plateUrl(STATE[sv.step], L), hold = o.hold ?? rand(3200, 5800), fade = o.fade ?? T.fadeIn;
    // 切回去要一刀：回去的那张先放进内存（blob），不用等网络
    const backBlob = back ? await fetch(back).then((r) => (r.ok ? r.blob() : null)).then((b) => (b ? URL.createObjectURL(b) : null)).catch(() => null) : null;
    emit('atmos:figure', { where, ms: 12000 });
    sv.lastFig = vclock(); save();
    let cut;
    const done = new Promise((res) => { cut = res; });
    fig.cut = (why) => cut(why);
    const st0 = STATE[sv.step];
    const ok = await setPlate(url, withOut(st0, L, fade > 0 ? { hard: false, fade } : { hard: true }));
    if (!ok) { fig.on = false; URL.revokeObjectURL(url); return false; }
    const t0 = performance.now();
    const tFull = setTimeout(() => sound(where, 'full'), fade);
    const tEnd = setTimeout(() => cut('time'), fade + hold);
    const why = await done;
    clearTimeout(tFull); clearTimeout(tEnd);
    // 一刀切回去：同一帧房间的声音掉一下（窗户那个）
    await setPlate(backBlob || back, withOut(st0, L, { hard: true }));
    if (why === 'time') sound(where, 'cut');
    if (backBlob) setTimeout(() => { if (!fig.on && applied.state === STATE[sv.step] && st0 === STATE[sv.step] && lightOf() === L) setPlate(back, withOut(st0, L, { hard: true })).then(() => URL.revokeObjectURL(backBlob)); }, 3000); // 同一张图换回正式地址
    applied.state = STATE[sv.step]; applied.light = L;
    fig.on = false; fig.cut = null;
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    // 还没完全出来就被切掉了（你正好移开了眼睛、导演开了拍子）：不算这一次
    return why === 'time' || performance.now() - t0 > fade + 1500;
  }
  function figCut(why) { if (fig.cut) fig.cut(why); }

  // ---------------------------------------------------------------- 没有 setPlate 的旧舞台：在房间图上面叠一张
  let fbImg = null;
  function fallbackPlate(url) {
    const s = S(); const room = s?.host?.firstElementChild?.firstElementChild; const bg = room?.querySelector(':scope > img');
    if (!bg) return false;
    if (!fbImg) { fbImg = doc.createElement('img'); fbImg.alt = ''; Object.assign(fbImg.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' }); bg.after(fbImg); }
    if (url) { fbImg.src = url; fbImg.hidden = false; } else fbImg.hidden = true;
    return true;
  }
  function fallbackPose(k) {
    // 没有 creepPose：整个人往镜头挪一点（只是原型）
    const sc = S()?.rig?.vrm?.scene; if (sc) sc.position.z = k > 0.45 ? 0.2 : k * 0.3;
  }

  // ---------------------------------------------------------------- 接线
  function wire() {
    const B = bus(); if (!B) return;
    B.on('ui:occlude', (s) => { seen.occ = s && s.on ? s : null; });
    B.on('ui:mini', onMini);
    B.on('ui:blackframe', (e) => { seen.black = Math.max(seen.black, performance.now() + (+e?.ms || 120)); });
    B.on('ui:monitor', (e) => { seen.monitor = !!(e && e.on); });
    B.on('story:stage', (e) => { const n = +e?.stage || 0; if (FIG_AT[n] && (!fig.plan || fig.plan.stage < n)) planFor(n); });
    B.on('story:peak', (e) => { if (e?.on) { figCut('peak'); catchCut('peak'); } });
    B.on('story:beat', (e) => { if (e?.on) figCut('beat'); });
    B.on('story:rung', (e) => { figCut('rung'); seen.quietUntil = Math.max(seen.quietUntil, performance.now() + (+e?.ms || 8000)); });
    B.on('story:climax', (e) => { if (e?.phase === 'start') { figCut('climax'); catchCut('climax'); fig.plan = null; } });
    B.on('fx:hit', (e) => { if (e?.phase === 'lead' || e?.phase === 'hit') figCut('hit'); });
  }
  async function boot() {
    for (let i = 0; i < 600 && !S(); i++) await new Promise((r) => setTimeout(r, 100));
    const s = S(); if (!s) return;
    await loadJson();
    seen.occ = WW.ui?.occlude?.state?.() || null;
    // 上次走到哪儿，房间就还是那样（直播从头来过的话，不超过这一段的上限）
    const cap = CAP[storyStage()];
    if (cap != null && sv.step > cap && sv.step < 8) { sv.step = cap; A.step = cap; save(); }
    if (!ended() && sv.step > 0 && D()?.horrorReady?.() !== false) await stage(sv.step);
    else { applied.state = 0; applied.light = lightOf(); }
    warmAround();
    planFor(storyStage());
    setInterval(tick, 250);
  }

  const A = (WW.atmos = {
    step: sv.step,
    state: () => ({ step: sv.step, figs: sv.figs.slice(), q: sv.q, plan: fig.plan && { stage: fig.plan.stage, inMs: Math.round(fig.plan.at - vclock()) }, figOn: fig.on && fig.where, ep: ep && { ms: Math.round(performance.now() - ep.t0), applied: ep.applied } }),
    reasons: () => reasons(),
    // 高潮：第 8 步（椅子空了）是 climax.js 演的，这里只记下来，不再往前走、不再出人
    toStep(n) { n = Math.max(0, Math.min(8, n | 0)); sv.step = n; A.step = n; save(); if (n >= 8) { figCut('climax'); fig.plan = null; } },
    debug: {
      async setStep(n) { n = Math.max(0, Math.min(8, n | 0)); await loadJson(); figCut('debug'); sv.step = n; A.step = n; save(); await stage(n, { debug: true }); return n; },
      async figure(where = 'window', o = {}) { await loadJson(); return showFigure(where, Object.assign({ force: true }, o)); },
      cut() { figCut('debug'); catchCut('debug'); },
      // 回来那一下：key 'rc0' | 'rc1' | 'rc2' | 'floor'；盖上、当作你刚回来
      async caught(key = 'rc0', o = {}) {
        const L = lightOf(), list = RC[L === 'day' ? 'day' : 'night'];
        const url = SITE + (key === 'floor' ? RC.floor : list[+String(key).slice(2) || 0]);
        await warm(url); const Lv = WW.ui?.live; if (!Lv?.cover) return false;
        catchCut('debug'); Lv.setCoverImage('realcam', url); Lv.cover('realcam');
        Object.assign(catchOn, { on: true, seen: false, item: { key, url } }); catchSeen();
        if (o.hold) { clearTimeout(catchOn.timer); catchOn.timer = setTimeout(() => catchCut('time'), o.hold); }
        return true;
      },
      overlay(w) { return overlayOn(typeof w === 'number' ? REG[w] : figRect(w, lightOf())); },
      planIn(ms = 1000) { const n = storyStage(); if (!FIG_AT[n]) return null; fig.plan = { stage: n, at: vclock() + ms }; return fig.plan; },
    },
  });
  wire();
  boot();
})(window);
