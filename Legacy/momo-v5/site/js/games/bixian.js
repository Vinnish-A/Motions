// 请笔仙（深夜限定，18:00–06:00）。一张作业本纸，用圆珠笔手写的 是 / 否 / 在 / 不在、0–9、中间一个小圈。
// 「请来了不能松手」：整局都要按住笔（鼠标按住 / 手指按住）。没按住：笔躺在纸上一动不动。按住：笔就在你手底下，跟得很紧，
// 只有一点点手抖。回答的时候「它」在拉：笔还跟着你的手，但被一股越来越大的力带向答案，慢慢离开你的指针（指针和笔之间那根淡线被拉长）；
// 你往反方向拽，它也拽你，慢一点，还是会到。停一拍，再回到你手底下。只有松手那一下笔是失控的。她也拿着笔（headTo('desk')）。
// 开场：她的字幕「心诚则灵哦」→「笔仙笔仙，你在吗」→ 笔滑到「在」。然后问问题（大按钮，也可以自己打字）。
// 松手：笔乱窜，最后停在纸的下边，笔尖朝着你；身后一声「你松手了」；灭一把火；结束。
// 「笔仙请回」：笔不肯，走到「否」；她：「还没玩完呢」。笔会答：「你是谁」第一次滑到「在」，第二次写 1031，再问就指着你。
// 时间到了不算赢：它不走（没人跟你一起送）。笔自己滑到「在」，整局第一次在纸上画圈（记下了），房间静掉，只剩笔划纸的声音；
// 然后笔尖转过来，停在纸的下边指着你。这时候松手照样算松手。
(function (root) {
  'use strict';
  const WW = root.WW, G = WW.games, el = G._el, A = G.audio;
  G.css('wwg-css-bixian', `
.wwg-bixian .wwg-body{display:flex;gap:16px;padding:14px;background:#eceae4}
.wwg-bx-board{position:relative;flex:1;min-width:0;display:flex;align-items:center;justify-content:center}
.wwg-bx-board canvas{display:block;max-width:100%;max-height:100%;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;border-radius:2px;box-shadow:0 1px 2px rgba(0,0,0,.12),0 10px 24px -12px rgba(0,0,0,.35);touch-action:none;cursor:grab}
.wwg-bx-board canvas.held{cursor:grabbing}
.wwg-bixian.is-holding .wwg-quit{opacity:.4;pointer-events:none;cursor:default}
.wwg-bx-side{flex:none;width:280px;display:flex;flex-direction:column;gap:10px;justify-content:center}
.wwg-bx-chip{display:block;width:100%;min-height:50px;padding:8px 14px;border-radius:10px;border:1px solid var(--line-2,#d3d8de);background:#fff;color:var(--ink,#1f2329);font-size:clamp(18px,1.6vw,21px);font-weight:600;letter-spacing:.04em;text-align:left;cursor:pointer;position:relative;overflow:hidden;touch-action:manipulation}
.wwg-bx-chip i{position:absolute;left:0;top:0;bottom:0;width:0;background:rgba(38,49,140,.2);z-index:0}
.wwg-bx-chip.is-dwell{border-color:#26318c}
.wwg-bx-chip span{position:relative;z-index:1}
.wwg-bx-chip em{position:absolute;right:12px;top:50%;transform:translateY(-50%);z-index:1;font-style:normal;font-size:13px;font-weight:500;color:var(--ink-3,#8a919c)}
.wwg-bixian.is-holding .wwg-bx-chip,.wwg-bixian.is-holding .wwg-bx-ask button{touch-action:none}
.wwg-bx-chip.send{border-color:#c9b8b0;color:#7a4a3a}
.wwg-bx-chip[disabled]{opacity:.45;cursor:default}
.wwg-bx-ask{display:flex;gap:8px}
.wwg-bx-ask input{flex:1;min-width:0;height:46px;padding:0 12px;border-radius:10px;border:1px solid var(--line-2,#d3d8de);font-size:17px;background:#fff;-webkit-user-select:text;user-select:text}
.wwg-bx-ask button{height:46px;padding:0 16px;font-size:17px}
.wwg-bx-say{position:absolute;left:50%;top:12px;transform:translateX(-50%);padding:6px 16px;border-radius:6px;background:rgba(255,255,255,.92);font-size:clamp(20px,2.2vw,26px);font-weight:600;letter-spacing:.1em;color:#2b2f6a;white-space:nowrap;pointer-events:none;z-index:4;box-shadow:0 2px 8px rgba(0,0,0,.1)}
.wwg-bx-big{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);padding:8px 18px;border-radius:8px;background:rgba(20,24,30,.82);color:#fff;font-size:clamp(18px,2vw,22px);font-weight:600;letter-spacing:.06em;white-space:nowrap;pointer-events:none;z-index:4}
.wwg-bx-tag{flex:none;font-size:12.5px;color:#7a4a3a;background:#f3e9e4;padding:3px 8px;border-radius:5px}
.wwg-bx-hint{font-size:15px;color:var(--ink-2,#5b626d);line-height:1.6}
@media (max-width:759px){.wwg-bixian .wwg-body{flex-direction:column;padding:8px;gap:8px}.wwg-bx-side{width:auto;flex-direction:row;flex-wrap:wrap;gap:6px}.wwg-bx-chip{width:calc(50% - 3px);min-height:44px;font-size:17px;text-align:center}.wwg-bx-ask{width:100%}.wwg-bx-hint{width:100%}}
`);

  // 纸上的位置（0..1）
  const POS = { 是: [0.17, 0.17], 否: [0.83, 0.17], 在: [0.17, 0.5], 不在: [0.83, 0.5], o: [0.5, 0.45] };
  for (let d = 0; d <= 9; d++) POS[String(d)] = [0.1 + d * (0.8 / 9), 0.8];
  const QUESTIONS = [['who', '你是谁'], ['time', '现在几点'], ['see', '你看得见我吗'], ['where', '你在哪'], ['xiaolin', '小林去哪了'], ['leave', '我能走吗']];
  const kindOf = (t) => {
    t = String(t || '').trim();
    if (/请回|送你走|你可以走了|再见|拜拜|回去吧/.test(t)) return 'send';
    if (G.isTroll(t)) return 'troll';
    if (/你是谁|是谁|叫什么|什么东西/.test(t)) return 'who';
    if (/几点|时间|几时/.test(t)) return 'time';
    if (/看得?见|看到我|看着我/.test(t)) return 'see';
    if (/小林/.test(t)) return 'xiaolin';
    if (/(我|能|可以).*(走|离开|关)/.test(t)) return 'leave';
    if (/在哪|哪里|哪儿|在什么地方/.test(t)) return 'where';
    return 'free';
  };

  G._def('bixian', async function (g) {
    const o = g.opts;
    const P = g.open({ title: '请笔仙', minW: 1040, minH: 640, phoneH: 0.92, fsNow: true });   // 没有开始卡：一开就铺满整页，第一次按住笔时进浏览器全屏（G.fs）
    P.title.after(el('span', { class: 'wwg-bx-tag', text: '深夜限定' }));
    const boardWrap = el('div', { class: 'wwg-bx-board' });
    const cv = el('canvas');
    boardWrap.append(cv);
    const side = el('div', { class: 'wwg-bx-side' });
    P.body.append(boardWrap, side);
    const c = cv.getContext('2d');
    P.setFoot('请来了，<b>就不能松手</b>');
    try { await Promise.race([document.fonts?.load?.('40px "WW Hand"') || 0, new Promise((r) => setTimeout(r, 1200))]); } catch (e) { /* ignore */ }

    // ---- 纸（离屏画一次）
    const paper = document.createElement('canvas');
    let BW = 800, BH = 600, dpr = 1, inkOn = false;
    const inkPts = [];
    const seed = G.hash(G.myName() + 'bx');
    const rnd = (() => { let s = seed || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    function drawPaper() {
      paper.width = BW * dpr; paper.height = BH * dpr;
      const p = paper.getContext('2d');
      p.setTransform(dpr, 0, 0, dpr, 0, 0);
      p.fillStyle = '#fbfaf4'; p.fillRect(0, 0, BW, BH);
      // 纸的颗粒
      for (let i = 0; i < 900; i++) { p.fillStyle = `rgba(120,110,90,${rnd() * 0.05})`; p.fillRect(rnd() * BW, rnd() * BH, 1.5, 1.5); }
      // 作业本横线 + 红色页边
      p.strokeStyle = 'rgba(110,150,200,.35)'; p.lineWidth = 1;
      for (let y = BH * 0.1; y < BH; y += BH * 0.068) { p.beginPath(); p.moveTo(0, y + 0.5); p.lineTo(BW, y + 0.5); p.stroke(); }
      p.strokeStyle = 'rgba(210,90,90,.45)'; p.beginPath(); p.moveTo(BW * 0.07, 0); p.lineTo(BW * 0.07, BH); p.stroke();
      // 对折过的折痕
      const gr = p.createLinearGradient(BW * 0.49, 0, BW * 0.51, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,.06)'); gr.addColorStop(0.52, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      p.fillStyle = gr; p.fillRect(BW * 0.49, 0, BW * 0.02, BH);
      // 一块手汗印
      const sm = p.createRadialGradient(BW * 0.72, BH * 0.66, 2, BW * 0.72, BH * 0.66, BW * 0.12);
      sm.addColorStop(0, 'rgba(150,130,90,.07)'); sm.addColorStop(1, 'rgba(150,130,90,0)'); p.fillStyle = sm; p.fillRect(0, 0, BW, BH);
      // 圆珠笔写的字
      const ink = '#26318c';
      const hand = (txt, x, y, size, rot) => { p.save(); p.translate(x, y); p.rotate(rot); p.fillStyle = ink; p.font = `${size}px "WW Hand", "Kaiti SC", KaiTi, cursive`; p.textAlign = 'center'; p.textBaseline = 'middle'; p.globalAlpha = 0.92; p.fillText(txt, 0, 0); p.restore(); };
      const wobbleCircle = (x, y, rx, ry, w = 1.6) => {
        p.save(); p.strokeStyle = ink; p.globalAlpha = 0.8; p.lineWidth = w; p.beginPath();
        const st = rnd() * 6.28, n = 48;
        for (let i = 0; i <= n + 3; i++) { const a = st + (i / n) * Math.PI * 2 * 1.06; const k = 1 + (rnd() - 0.5) * 0.05; const px = x + Math.cos(a) * rx * k, py = y + Math.sin(a) * ry * k; i ? p.lineTo(px, py) : p.moveTo(px, py); }
        p.stroke(); p.restore();
      };
      const S = Math.min(BW, BH);
      for (const k of ['是', '否', '在', '不在']) {
        const [x, y] = POS[k]; const sz = S * (k.length > 1 ? 0.1 : 0.12);
        hand(k, x * BW, y * BH, sz, (rnd() - 0.5) * 0.12);
        wobbleCircle(x * BW, y * BH, sz * (k.length > 1 ? 1.2 : 0.85), sz * 0.72);
      }
      for (let d = 0; d <= 9; d++) { const [x, y] = POS[String(d)]; hand(String(d), x * BW, y * BH + (rnd() - 0.5) * 6, S * 0.085, (rnd() - 0.5) * 0.15); }
      // 中间的小圈
      wobbleCircle(POS.o[0] * BW, POS.o[1] * BH, S * 0.05, S * 0.045, 1.4);
      // 它画下的圈（时间到了以后）
      if (inkPts.length > 1) { p.save(); p.strokeStyle = ink; p.globalAlpha = 0.85; p.lineWidth = 1.8; p.lineCap = 'round'; p.lineJoin = 'round'; p.beginPath(); inkPts.forEach(([x, y], i) => (i ? p.lineTo(x * BW, y * BH) : p.moveTo(x * BW, y * BH))); p.stroke(); p.restore(); }
    }
    function inkTo(x, y) {
      const last = inkPts[inkPts.length - 1];
      if (last && Math.hypot(x - last[0], y - last[1]) < 0.002) return;
      inkPts.push([x, y]); if (!last) return;
      const p = paper.getContext('2d'); p.setTransform(dpr, 0, 0, dpr, 0, 0);
      p.save(); p.strokeStyle = '#26318c'; p.globalAlpha = 0.85; p.lineWidth = 1.8; p.lineCap = 'round';
      p.beginPath(); p.moveTo(last[0] * BW, last[1] * BH); p.lineTo(x * BW, y * BH); p.stroke(); p.restore();
    }

    // ---- 笔：便宜的透明圆珠笔
    function drawPen(x, y, ang, held) {
      const L = Math.min(BW, BH) * 0.42, w = L * 0.075;
      c.save(); c.translate(x, y); c.rotate(ang);
      // 影子
      c.save(); c.translate(6, 9); c.globalAlpha = 0.18; c.fillStyle = '#000'; c.fillRect(0, -w / 2, L, w); c.restore();
      // 笔尖（金属）
      c.fillStyle = '#9aa0a6'; c.beginPath(); c.moveTo(0, 0); c.lineTo(L * 0.06, -w * 0.3); c.lineTo(L * 0.06, w * 0.3); c.closePath(); c.fill();
      c.fillStyle = '#e8e3d6'; c.fillRect(L * 0.06, -w * 0.38, L * 0.08, w * 0.76);
      // 透明笔杆
      c.fillStyle = 'rgba(230,236,242,.55)'; c.strokeStyle = 'rgba(120,130,140,.55)'; c.lineWidth = 1;
      c.beginPath(); c.rect(L * 0.14, -w / 2, L * 0.78, w); c.fill(); c.stroke();
      // 里面的蓝色笔芯
      c.fillStyle = '#2a3b9e'; c.fillRect(L * 0.12, -w * 0.12, L * 0.62, w * 0.24);
      c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(L * 0.16, -w * 0.42, L * 0.74, w * 0.12);
      // 蓝色笔帽尾巴
      c.fillStyle = '#26318c'; c.fillRect(L * 0.9, -w * 0.5, L * 0.1, w);
      c.fillStyle = '#1d2670'; c.fillRect(L * 0.72, -w * 0.62, L * 0.2, w * 0.18);
      c.restore();
      void held;
    }

    // ---- 布局
    function layout() {
      const br = boardWrap.getBoundingClientRect();
      const ratio = 4 / 3;
      let w = br.width, h = w / ratio;
      if (h > br.height) { h = br.height; w = h * ratio; }
      BW = Math.max(200, Math.floor(w)); BH = Math.max(150, Math.floor(h));
      dpr = Math.min(2, root.devicePixelRatio || 1);
      cv.width = BW * dpr; cv.height = BH * dpr; cv.style.width = BW + 'px'; cv.style.height = BH + 'px';
      drawPaper();
    }
    layout();
    // 全屏进出 / 窗口变大小：纸在屏幕上挪了位置。按着笔的时候，笔先不动，等下一次指针移动再重新对准你捏住的那一点（不然笔会跳一截）
    let reanchor = false, lastCk = '';
    g.panel.onLayout = () => requestAnimationFrame(() => { layout(); if (holdId != null) reanchor = true; });

    // ---- 状态
    // 笔尖在纸上的位置（0..1）。
    //   没按住：一动不动（不抖、不滑、不转）。
    //   按住：笔尖 = 你的手 + 按下去时的偏移（你捏住的那一点一直在指针底下），硬弹簧跟手（约 50 ms 的延迟），一点点手抖。
    //   回答：「它」的那一点 S 从笔现在的位置滑向答案；它的力 auth 从 0 慢慢涨到 1（先轻轻滑，再拿定主意）。
    //         笔要去的地方 = 你的手 和 S 之间按 auth 插值：你的手一直有份，直到它完全拿住。你往反方向拽，它就走得慢一点。
    //         答完 back()：auth 用 1 秒左右回到 0，笔回到你手底下。
    //   失控（只有松手那一下）：wild，笔自己乱窜。
    const ANG = -0.95;
    const pen = { x: POS.o[0], y: POS.o[1] + 0.02, vx: 0, vy: 0, ang: ANG, tang: ANG, still: 0 };
    const spirit = { x: pen.x, y: pen.y, auth: 0 };
    const wild = { on: false, tx: 0, ty: 0, speed: 1 };
    let sT = null, aT = null;                 // S 的滑动、auth 的涨落（都只在按住的时候走）
    let grab = [0, 0], hand = null, handV = [0, 0];
    const EZ = { io: (p) => p * p * (3 - 2 * p), lin: (p) => p, in: (p) => p * p * (2 - p * 0.6) / 1.4 };
    let holdId = null, holdPt = null, started = false, over = false, busy = false, sayEl = null, bigEl = null;
    const tremor = () => (g.safe() ? 0.5 : 1);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    let tt = 0;
    let lastT = 0;
    function frame(now) {
      if (!g.alive) return;
      // 按真实时间走（掉帧的机器上也按时到位），每步不超过 1/120 秒
      const fdt = Math.min(0.25, lastT ? (now - lastT) / 1000 : 1 / 60); lastT = now; tt += fdt;
      let left = fdt;
      // 纸在屏幕上挪了（全屏进出、窗口变大小，CSS 先动、onLayout 晚一两帧）：这一帧起笔不跟，等下一次指针移动重新对准
      { const cr = cv.getBoundingClientRect(), ck = cr.left + ',' + cr.top + ',' + cr.width + ',' + cr.height; if (ck !== lastCk) { if (lastCk && holdId != null) reanchor = true; lastCk = ck; } }
      const held = holdId != null && !!holdPt && !wild.on;
      if (held && reanchor) handV = [0, 0];
      else if (held) {
        const q = toBoard(holdPt.x, holdPt.y);
        if (hand && fdt > 0) { const k = 1 - Math.pow(0.5, fdt * 30); handV = [handV[0] + ((q[0] - hand[0]) / fdt - handV[0]) * k, handV[1] + ((q[1] - hand[1]) / fdt - handV[1]) * k]; }
        hand = q;
      } else handV = [0, 0];
      // 你往反方向拽：它走得慢一点（最多慢到 45%），但不会停
      let rate = 1;
      if (held && sT) {
        const dx = sT.tx - pen.x, dy = sT.ty - pen.y, d = Math.hypot(dx, dy);
        if (d > 0.01) rate = 1 - 0.55 * clamp(-(handV[0] * dx + handV[1] * dy) / d / 0.45, 0, 1);
      }
      while (left > 1e-4) {
        const dt = Math.min(1 / 120, left); left -= dt;
        if (wild.on) {
          // 失控：弹簧追它自己的目标
          const k = 9 * wild.speed, d = 2 * Math.sqrt(k);
          pen.vx += ((wild.tx - pen.x) * k - pen.vx * d) * dt; pen.vy += ((wild.ty - pen.y) * k - pen.vy * d) * dt;
          pen.x += pen.vx * dt; pen.y += pen.vy * dt;
          pen.ang += (pen.tang - pen.ang) * (1 - Math.pow(0.92, dt * 60));
        } else if (!held) {
          pen.vx = 0; pen.vy = 0;              // 躺在纸上
        } else {
          if (sT) {
            sT.p = Math.min(1, sT.p + dt * rate / sT.dur);
            const e = EZ[sT.ease](sT.p);
            spirit.x = sT.fx + (sT.tx - sT.fx) * e; spirit.y = sT.fy + (sT.ty - sT.fy) * e;
            if (sT.p >= 1) { const r = sT.res; sT = null; r && r(); }
          }
          if (aT) {
            aT.p = Math.min(1, aT.p + dt * (aT.to > aT.from ? rate : 1) / aT.dur);
            spirit.auth = aT.from + (aT.to - aT.from) * EZ[aT.ease](aT.p);
            if (aT.p >= 1) { const r = aT.res; aT = null; r && r(); }
          }
          const hx = clamp(hand[0] + grab[0], 0.04, 0.9), hy = clamp(hand[1] + grab[1], 0.08, 0.985);
          const k = spirit.auth, gx = hx + (spirit.x - hx) * k, gy = hy + (spirit.y - hy) * k;
          // 硬弹簧（临界阻尼，ω = 40：跟着移动的手大约慢 50 ms）
          const w = 40;
          pen.vx += ((gx - pen.x) * w * w - pen.vx * 2 * w) * dt; pen.vy += ((gy - pen.y) * w * w - pen.vy * 2 * w) * dt;
          pen.x += pen.vx * dt; pen.y += pen.vy * dt;
          pen.ang += (pen.tang - pen.ang) * (1 - Math.pow(0.94, dt * 60));
        }
      }
      if (inkOn && held) inkTo(pen.x, pen.y);
      // 手抖只在按住的时候有，而且很轻（约 1 像素）；失控时大
      const amp = wild.on ? 0.0035 : held ? 0.0011 : 0;
      const shake = (1 - pen.still) * tremor() * amp;
      const jx = (Math.sin(tt * 7.3) * 0.6 + Math.sin(tt * 13.1 + 1) * 0.3 + Math.sin(tt * 23.7 + 2) * 0.15) * shake;
      const jy = (Math.sin(tt * 6.1 + 3) * 0.6 + Math.sin(tt * 11.7) * 0.3 + Math.sin(tt * 19.3 + 4) * 0.15) * shake;
      // 画
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.drawImage(paper, 0, 0, BW, BH);
      const px = (pen.x + jx) * BW, py = (pen.y + jy) * BH;
      drawPen(px, py, pen.ang, holdId != null);
      // 你的指针和你捏住的那一点之间，一根很淡的线：跟手的时候几乎没有，被它拉开的时候越拉越长
      if (holdPt && holdId != null && !wild.on) {
        const r = cv.getBoundingClientRect(); const qx = holdPt.x - r.left, qy = holdPt.y - r.top;
        const mx = px - grab[0] * BW, my = py - grab[1] * BH, len = Math.hypot(mx - qx, my - qy);
        if (len > 4) {
          c.save(); c.strokeStyle = `rgba(60,70,90,${Math.min(0.32, 0.12 + len / 600).toFixed(3)})`; c.lineWidth = 1.2; c.setLineDash([4, 5]);
          c.beginPath(); c.moveTo(qx, qy); c.lineTo(mx, my); c.stroke(); c.restore();
        }
      }
      scratch(holdId != null || wild.on ? Math.hypot(pen.vx, pen.vy) : 0);
      raf = requestAnimationFrame(frame);
    }
    let raf = requestAnimationFrame(frame);
    P.root.__bx = { pen: () => { const r = cv.getBoundingClientRect(), L = Math.min(BW, BH) * 0.42; return [r.left + pen.x * BW + Math.cos(pen.ang) * L * 0.5, r.top + pen.y * BH + Math.sin(pen.ang) * L * 0.5]; }, st: () => ({ started, busy, over, held: holdId != null }), pos: () => [pen.x, pen.y] };   // 测试用
    g.onEnd(() => cancelAnimationFrame(raf));
    function toBoard(x, y) { const r = cv.getBoundingClientRect(); return [(x - r.left) / r.width, (y - r.top) / r.height]; }

    // 笔在纸上划的声音（实时：噪声 → 带通 → 跟着笔速的音量）
    let scr = null;
    function scratch(v) {
      const ctx = A.ctx();
      if (!ctx || ctx.state !== 'running') return;
      if (!scr) {
        try {
          const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const dd = b.getChannelData(0); for (let i = 0; i < dd.length; i++) dd[i] = Math.random() * 2 - 1;
          const s = ctx.createBufferSource(); s.buffer = b; s.loop = true;
          const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 1.1;
          const gn = ctx.createGain(); gn.gain.value = 0;
          s.connect(bp); bp.connect(gn); gn.connect(ctx.destination); s.start();
          scr = { s, gn, ctx };
          g.onEnd(() => { try { scr.gn.gain.setTargetAtTime(0, ctx.currentTime, 0.05); setTimeout(() => { try { scr.s.stop(); } catch (e) { /* ignore */ } }, 300); } catch (e) { /* ignore */ } });
        } catch (e) { scr = { gn: null }; return; }
      }
      if (scr.gn) scr.gn.gain.setTargetAtTime(Math.min(0.04, Math.max(0, v - 0.03) * 0.08), scr.ctx.currentTime, 0.035);
    }

    // ---- 笔的动作（「它」拉笔）
    // to(key, ms)：S 滑到 key（只在你按住的时候走；你拽着反方向就慢一点）。它的力从现在的大小涨到 1。lin：连着走的路径（不在每一点停）
    function to(key, ms = 900, o2 = {}) {
      const p = Array.isArray(key) ? key : POS[key];
      const tx = p[0] + (o2.dx || 0), ty = p[1] + (o2.dy || 0);
      if (spirit.auth < 0.02 && !aT) { spirit.x = pen.x; spirit.y = pen.y; }      // 从笔现在的地方开始拉
      if (spirit.auth < 1 && !(aT && aT.to === 1)) aT = { from: spirit.auth, to: 1, dur: Math.max(0.35, Math.min(ms, 1500) / 1000 * 0.9), p: 0, ease: 'in', res: null };
      pen.tang = o2.ang != null ? o2.ang : ANG; pen.still = 0;
      if (sT && sT.res) sT.res();
      return new Promise((res) => { sT = { fx: spirit.x, fy: spirit.y, tx, ty, dur: Math.max(0.12, ms / 1000), p: 0, ease: o2.lin ? 'lin' : 'io', res }; }).then(() => (o2.lin ? null : g.sleep(120)));   // 连着走的路径不在每一点停
    }
    // 答完：停在那儿一拍（调用前自己 sleep），然后用 ms 回到你手底下
    function back(ms = 1000) {
      pen.tang = ANG; pen.still = 0;
      if (spirit.auth <= 0.001 && !aT) return Promise.resolve();
      return new Promise((res) => { aT = { from: spirit.auth, to: 0, dur: ms / 1000, p: 0, ease: 'io', res }; });
    }
    async function spell(keys, gap = 650) { for (const k of keys) { await to(k, 800); await g.sleep(gap); } }
    function say(text) { sayEl?.remove(); sayEl = el('div', { class: 'wwg-bx-say', text }); boardWrap.append(sayEl); }
    function big(text) { bigEl?.remove(); bigEl = text ? el('div', { class: 'wwg-bx-big', text }) : null; if (bigEl) boardWrap.append(bigEl); }
    const herText = (t) => { g.caption(t, 2600); g.her(t, { glance: false }); };

    async function answer(kind, q) {
      g.round(2, { q: kind });
      await answerMoves(kind, q);
      if (!over) { await g.sleep(500); await back(1000); }
    }
    async function answerMoves(kind, q) {
      switch (kind) {
        case 'who': {
          const n = ++whoN;
          if (n === 1) {
            // 犹豫着晃两下，然后慢慢滑到「在」：它就在这儿
            for (let i = 0; i < 2; i++) await to([0.34 + rnd() * 0.3, 0.3 + rnd() * 0.25], 800);
            await to('在', 2800);
            pen.still = 1; await g.sleep(3400); pen.still = 0;
          } else if (n === 2) {
            // 1 0 3 1：今天是第1031天（控制台那串数字的最后一个，也就是你）
            await spell(['1', '0', '3', '1'], 950);
            pen.still = 1; await g.sleep(2600); pen.still = 0;
          } else {
            // 不写了：笔尖转过来，慢慢滑到纸的下边，指着你
            await to([0.5, 0.985], 2800, { ang: -Math.PI / 2 });
            pen.still = 1; await g.sleep(4600); pen.still = 0;
          }
          break;
        }
        case 'time': {
          const d = new Date(), s = String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
          await spell(s.split(''), 700);
          break;
        }
        case 'see': await to('是', 1100); await g.sleep(1600); break;
        case 'where': {
          // 往纸的下边滑，朝着你，停在纸边
          await to([pen.x, 0.7], 900, { speed: 0.6 });
          await to([0.5, 0.985], 1600, { speed: 0.45, ang: -Math.PI / 2 });
          pen.still = 0.8;
          await g.sleep(3200);
          pen.still = 0;
          break;
        }
        case 'xiaolin': {
          const [cx, cy] = POS['在'];
          for (let i = 0; i < 18; i++) { const a = (i / 6) * Math.PI * 2; await to([cx + Math.cos(a) * 0.075, cy + Math.sin(a) * 0.065], i ? 240 : 700, { lin: i > 0 }); }
          await to('在', 500);
          await g.sleep(900);
          break;
        }
        case 'leave': await to('否', 1000); await g.sleep(1400); await to('在', 3200, { speed: 0.3 }); await g.sleep(1400); break;
        case 'troll': {
          pen.still = 0.6; await g.sleep(1600); pen.still = 0;
          for (let i = 0; i < 3; i++) { await to('否', 650, { speed: 1.4 }); await to('否', 300, { dx: 0.05, dy: 0.04, speed: 2 }); }
          await to('否', 500);
          break;
        }
        case 'send': {
          await to('否', 1100, { speed: 0.8 });
          await g.sleep(700);
          herText('还没玩完呢');
          await g.sleep(1800);
          g.detail.sentBack = false;
          break;
        }
        default: {
          const t = String(q || ''), h = G.hash(t);
          if (/几|多少|多久|哪天|哪年|第几/.test(t)) {
            // 问数字：只会写这间屋子里的那几个数
            await spell(['17', '412', '655', '868', '1031'][h % 5].split(''), 750);
          } else if (/[吗么嘛][？?！!。…\s]*$|是不是|会不会|能不能|有没有|可不可以|对不对|好不好|要不要|还在/.test(t)) {
            // 是非题：问到她、问到你自己身上的，多半是「是」
            const yes = /你.*(在|看|陪|喜欢|记得|认识|知道|听)|我.*(会|能|是|被|跟)/.test(t) || h % 3 !== 0;
            await to(yes ? '是' : '否', 1300); await g.sleep(1600);
          } else { await to('在', 1800); await g.sleep(1800); }
        }
      }
    }

    // ---- 问题按钮 + 自己打字
    const chips = [];
    const coarse = matchMedia('(pointer: coarse)').matches;
    let inp = null, askBtn = null, go = () => {};
    const focusInp = () => { if (inp && !coarse && document.activeElement !== inp) { try { inp.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } };
    function mkChips() {
      side.innerHTML = '';
      for (const [k, t] of QUESTIONS) chips.push(mkChip(k, t));
      chips.push(mkChip('send', '笔仙请回', 'send'));
      inp = el('input', { type: 'text', placeholder: '自己问…', maxlength: '20', enterkeyhint: 'send' });
      const btn = askBtn = el('button', { class: 'wwg-btn ghost', type: 'button', text: '问' });
      const row = el('div', { class: 'wwg-bx-ask' }, inp, btn);
      side.append(row, el('div', { class: 'wwg-bx-hint', html: coarse ? '一只手按住笔 另一只手点问题' : '按住笔别放 拖到问题上停一下<br>按数字键提问' }));
      go = () => { const t = inp.value.trim(); if (!t) return; inp.value = ''; ask(kindOf(t), t); };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } e.stopPropagation(); });
      btn.addEventListener('pointerdown', (e) => { if (holdId != null && e.pointerId !== holdId) { e.preventDefault(); go(); } });
      btn.addEventListener('click', go);
      g.inp = inp;
      // 鼠标一直按着笔，点不了输入框：直接把光标放进去（手机上不弹键盘）
      setTimeout(focusInp, 60);
    }
    function mkChip(kind, text, cls) {
      const b = el('button', { class: 'wwg-bx-chip' + (cls ? ' ' + cls : ''), type: 'button' }, el('i'), el('span', { text }), coarse ? null : el('em', { text: String(chips.length + 1) }));
      b.dataset.kind = kind; b.dataset.q = text;
      // 另一根手指点：马上问
      b.addEventListener('pointerdown', (e) => { if (holdId != null && e.pointerId !== holdId) { e.preventDefault(); ask(kind, text); } });
      b.addEventListener('click', () => { if (holdId != null) ask(kind, text); });
      side.append(b);
      return b;
    }
    const setChips = (on) => { for (const b of side.querySelectorAll('button')) b.disabled = !on; };
    const asked = [];
    let whoN = 0;
    async function ask(kind, text) {
      if (busy || over || !started) return;
      busy = true; setChips(false);
      asked.push(kind);
      g.detail.asked = asked.slice();
      say(text);
      try { await answer(kind, text); } catch (e) { if (e && e.quit) throw e; }
      if (!over) { busy = false; setChips(true); }
    }
    // 鼠标按着笔的时候，拖到按钮上停 0.8 秒就算问（按钮里有一条墨色慢慢涨满）
    // 问过一次以后，要先移开再移回来才会再问（不然停在按钮上会一直问）
    // 按坐标找（不用 elementFromPoint：笔被 pointer capture 住，上面还可能盖着醒目留言）；「问」按钮：框里有字才算
    let dwell = null, dwellLock = null;
    const fillOf = (b) => b.querySelector('i') || { style: {} };
    const dwellOff = () => { if (dwell) { fillOf(dwell.b).style.width = '0'; dwell.b.classList.remove('is-dwell'); dwell = null; } };
    function dwellAt(x, y) {
      for (const b of [...chips, askBtn]) {
        if (!b || !b.isConnected) continue;
        const r = b.getBoundingClientRect();
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return b === askBtn && !(inp && inp.value.trim()) ? null : b;
      }
      return null;
    }
    function dwellCheck(x, y) {
      const b = dwellAt(x, y);
      if (b !== dwellLock) dwellLock = null;
      if (!b || b.disabled || b === dwellLock || busy || over) { dwellOff(); return; }
      if (!dwell || dwell.b !== b) { dwellOff(); dwell = { b, t0: g.now() }; b.classList.add('is-dwell'); }
      const k = Math.min(1, (g.now() - dwell.t0) / 800);
      fillOf(b).style.width = (k * 100) + '%';
      if (k >= 1) { dwellOff(); dwellLock = b; if (b === askBtn) go(); else ask(b.dataset.kind, b.dataset.q); }
    }
    // 数字键 1–7 = 第几个问题（输入框里已经有字的时候，数字照常打进去）；按着笔打别的字，光标自己回到输入框
    g.on(document, 'keydown', (e) => {
      if (!started || over || holdId == null || !chips.length || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const n = /^[1-9]$/.test(e.key) ? +e.key : 0;
      if (n && n <= chips.length && !(document.activeElement === inp && inp.value)) {
        e.preventDefault(); e.stopPropagation();
        const b = chips[n - 1];
        if (busy || b.disabled) return;
        dwellOff(); fillOf(b).style.width = '100%';
        setTimeout(() => { fillOf(b).style.width = '0'; }, 220);
        ask(b.dataset.kind, b.dataset.q);
        return;
      }
      if (e.key.length === 1 || e.key === 'Process') focusInp();
    }, true);

    // ---- 按住 / 松手
    let resolveHold, resolveEnd;
    const firstHold = new Promise((r) => { resolveHold = r; });
    const ended = new Promise((r) => { resolveEnd = r; });
    function penHit(x, y) {
      const [bx, by] = toBoard(x, y);
      const L = 0.42 * Math.min(BW, BH);
      // 笔尖到笔尾这一段附近都算
      const ax = pen.x * BW, ay = pen.y * BH, ex = ax + Math.cos(pen.ang) * L, ey = ay + Math.sin(pen.ang) * L;
      const px = bx * BW, py = by * BH;
      const t = Math.max(0, Math.min(1, ((px - ax) * (ex - ax) + (py - ay) * (ey - ay)) / (L * L)));
      return Math.hypot(px - (ax + (ex - ax) * t), py - (ay + (ey - ay) * t)) < Math.max(34, L * 0.18);
    }
    g.on(cv, 'mousedown', (e) => e.preventDefault());      // 别把输入框的焦点抢走
    g.on(cv, 'contextmenu', (e) => e.preventDefault());    // 手机长按不弹菜单（弹了就等于松手）
    // 开局前：点一下不算松手（按住 0.7 秒才算请来了）；点哪儿都只提示「先按住笔」
    let armT = null;
    const disarm = () => { if (armT) { g.clear(armT); armT = null; } };
    g.on(P.root, 'pointerdown', (e) => {
      if (started || over || holdId != null || e.target === cv || (e.target.closest && e.target.closest('.wwg-quit'))) return;
      big('先按住笔');
    }, true);
    g.on(cv, 'pointerdown', (e) => {
      e.preventDefault();                                   // 别把输入框的焦点抢走
      if (over || holdId != null) return;
      if (!penHit(e.clientX, e.clientY)) { big(started ? '按住笔' : '先按住笔'); return; }
      holdId = e.pointerId; holdPt = { x: e.clientX, y: e.clientY }; reanchor = false;
      { const q = toBoard(e.clientX, e.clientY); grab = [pen.x - q[0], pen.y - q[1]]; hand = q; handV = [0, 0]; pen.vx = 0; pen.vy = 0; }   // 你捏住的那一点留在指针底下
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      cv.classList.add('held'); P.root.classList.add('is-holding');
      A.ctx(); WW.audio?.unlock?.();
      if (regrab) { regrab = false; g.clear(regrabT); regrabT = null; big(''); }
      focusInp();
      if (!started) { disarm(); armT = g.later(700, () => { armT = null; if (holdId != null && !over && !started) { started = true; resolveHold(); } }); }
    });
    g.on(document, 'pointermove', (e) => {
      if (e.pointerId !== holdId) return;
      holdPt = { x: e.clientX, y: e.clientY };
      if (reanchor && hand) { const q = toBoard(e.clientX, e.clientY); grab = [hand[0] + grab[0] - q[0], hand[1] + grab[1] - q[1]]; hand = q; handV = [0, 0]; reanchor = false; }
      if (started && e.pointerType !== 'touch') dwellCheck(e.clientX, e.clientY);
    }, true);
    const release = (e) => {
      if (holdId == null || (e && e.pointerId !== undefined && e.pointerId !== holdId)) return;
      holdId = null; cv.classList.remove('held'); P.root.classList.remove('is-holding');
      dwellOff();
      // 还没开局（只是点了一下）：不算松手
      if (!started && !over) { disarm(); big('先按住笔'); return; }
      // 在哪儿松开都是松手（拖到「不玩了」上面松开也一样：按着笔的时候那个按钮是灰的，按不到）
      if (started && !over) letGo();
    };
    g.on(document, 'pointerup', release, true);
    g.on(document, 'pointercancel', release, true);
    g.on(cv, 'lostpointercapture', (e) => { if (e.pointerId === holdId) release(e); });
    // 切走 / 窗口失焦：不算松手，整局停住；回来以后 6 秒内重新按住笔，不然才算松手
    let regrab = false, regrabT = null;
    const lostHold = () => {
      if (holdId == null) return;
      holdId = null; holdPt = null; cv.classList.remove('held'); P.root.classList.remove('is-holding');
      disarm(); dwellOff();
      if (!started || over) return;
      regrab = true; big('按住笔，别松手');
      if (!document.hidden) armRegrab();
    };
    const armRegrab = () => { g.clear(regrabT); regrabT = g.later(6000, () => { if (regrab && !over) { regrab = false; letGo(); } }); };
    g.on(root, 'blur', lostHold);
    g.on(document, 'visibilitychange', () => { if (document.hidden) lostHold(); });
    g.onResume(() => { if (regrab) armRegrab(); });
    // 鼠标停着不动、只是按着，dwell 也要往前走
    g.every(80, () => { if (holdPt && holdId != null && started && !busy) dwellCheck(holdPt.x, holdPt.y); });

    async function letGo() {
      if (over) return; over = true; busy = true; setChips(false);
      g.round(3, { letGo: true });
      big('');
      // 笔乱窜一阵，停在纸的下边，笔尖朝着你。同一帧：直播的声音撕开，后面静掉，「你松手了」落在静里
      try { WW.audio?.corrupt?.('tear', { ms: 900 }); } catch (e) { /* ignore */ }
      wild.on = true; pen.still = 0; pen.vx = 0; pen.vy = 0;
      for (let i = 0; i < 6; i++) { wild.tx = 0.15 + rnd() * 0.7; wild.ty = 0.15 + rnd() * 0.6; pen.tang = ANG + (rnd() - 0.5) * 2; wild.speed = 3.5; await sleepRaw(150); }
      wild.tx = 0.5; wild.ty = 0.985; pen.tang = -Math.PI / 2; wild.speed = 2.2;
      await sleepRaw(900);
      pen.still = 1;
      // 身后一声「你怎么松手了呀」
      g.voice('letgo', { behind: true, gain: 3 });
      G.flames.out('bixian');
      say('……');
      await sleepRaw(2600);
      resolveEnd({ result: 'lose', detail: Object.assign(g.detail, { letGo: true }) });
    }
    const sleepRaw = (ms) => new Promise((r) => g.later(ms, r));

    // ---- 开始
    if (g.present('27') || !WW.chat) g.superchat('27', '别玩', { ms: 30000, color: '#427d9e', deleteAfter: 3800 });
    g.S('headTo', 'desk', { ms: 900 });
    g.onEnd(() => { const s = WW.stage; s?.headTo?.('camera', { ms: 700 }); setTimeout(() => { if (!G.running) WW.stage?.headTo?.(null); }, 4500); });
    big('按住笔，不要松手');
    side.append(el('div', { class: 'wwg-bx-hint', html: '笔仙要两个人一起请。<br>按住纸上的笔，从头到尾都别松手。' }));
    // 等你按住笔。一直等；只有 90 秒完全没动静才算没理
    const t0h = g.now();
    const idleP = new Promise((r) => { const iv = g.every(500, () => { if (g.now() - Math.max(g.lastInput, t0h) > 90000) { clearInterval(iv); r('idle'); } }); });
    if ((await g.wait(Promise.race([firstHold.then(() => 'hold'), idleP]))) === 'idle') {
      over = true;
      resolveEnd({ result: 'quit', detail: Object.assign(g.detail, { where: 'start' }), ignored: true });
    }
    if (!over) {
      big('');
      started = true;
      g.round(1);
      // 「心诚则灵哦」只说一次：开局前她在弹幕里刚说过（导演的开场白），这里就不再打字幕
      const saidIt = (() => { try { return (document.querySelector('#chat')?.innerText || '').slice(-500).includes('心诚则灵'); } catch (e) { return false; } })();
      if (!saidIt) { g.caption('心诚则灵哦', 2600); await g.sleep(1800); } else await g.sleep(600);
      // 「笔仙笔仙，你在吗」
      const line = '笔仙笔仙，你在吗';
      for (let i = 1; i <= line.length; i++) { if (over) break; say(line.slice(0, i)); await g.sleep(170); }
      if (!over) await g.sleep(900);
      // 开场里松手：笔的动作只在按住时走，永远走不完，所以跟 ended 赛跑（不去强行结束动作：正在答的那一题不该接着演下去）
      if (!over) { await Promise.race([to('在', 2200), ended]); await g.sleep(800); }
      if (!over) await Promise.race([back(1000), ended]);
      if (!over) { mkChips(); setChips(true); }
      const tEnd = (o.seconds || 72) * 1000;
      const tStart = g.now();
      if (g.present('小满')) g.later(16000, () => { if (!over) g.viewer('小满', '别松手啊'); });
      // 时间到了：不算赢。没人跟你一起送，它不走。笔自己滑到「在」，在那儿画一个圈（整局第一次：记下了），
      // 同一帧房间静掉，只剩笔划纸的声音；然后笔尖转过来，停在纸的下边指着你。这段里松手照样是松手（letGo）
      const timeUp = (async () => {
        while (g.alive && !over && g.now() - tStart < tEnd) await g.sleep(500);
        while (g.alive && !over && busy) await g.sleep(300);
        if (over || !g.alive) return;
        busy = true; setChips(false); dwellOff();
        const step = (pr) => Promise.race([pr, ended]);
        sayEl?.remove(); sayEl = null;
        await step(to('在', 2600));
        if (over) return;
        await step(g.sleep(900));
        if (over) return;
        let tok = 0; try { tok = WW.fx?.hush?.() || 0; } catch (e) { /* ignore */ }
        const unhush = () => { try { if (tok) WW.fx?.unhush?.(tok); } catch (e) { /* ignore */ } tok = 0; };
        g.onEnd(unhush);
        const [cx, cy] = POS['在'];
        for (let i = 0; i <= 26 && !over; i++) {
          const an = Math.PI * 0.75 + (i / 24) * Math.PI * 2;
          await step(to([cx + Math.cos(an) * 0.118, cy + Math.sin(an) * 0.1], i ? 150 : 650, { lin: i > 0 }));
          if (!i) inkOn = true;              // 落笔在圈上：先挪过去，再开始画
        }
        inkOn = false;
        if (over) { unhush(); return; }
        await step(g.sleep(1200));
        if (over) { unhush(); return; }
        await step(to([0.5, 0.985], 2600, { ang: -Math.PI / 2 }));
        if (over) { unhush(); return; }
        pen.still = 1;
        await step(g.sleep(3600));
        unhush();
        if (over) return;
        over = true;
        g.round(3, { end: true, stayed: true });
        resolveEnd({ result: 'stay', detail: Object.assign(g.detail, { asked: asked.slice(), sentBack: false, stayed: true }) });
      })();
      timeUp.catch(() => null);
    }
    const res = await g.wait(ended);
    g.detail = res.detail;
    const lost = res.result === 'lose', why = res.ignored ? 'ignored' : lost ? 'letgo' : 'stayed';
    delete res.ignored;
    g.closePanel();
    g.declare(res.result, why);
    // ---- 后手（直播画面里，至少 8 秒）：她低头在本子上写字，镜头推到纸上给你看，再退回来
    // 镜头推到纸上的时候弹幕不说话（审计 C2-3）
    let dollied = false;
    const toPaper = () => { dollied = true; g.S('dolly', 'paper', 2600); };
    g.onEnd(() => { if (dollied) WW.stage?.dolly?.('back', 1200); });
    g.S('headTo', 'desk', { ms: 700 });
    await g.sleep(800);
    if (why === 'ignored') {
      // 没来：她自己拿起笔，写「你不来吗」
      g.S('writeText', '你不来吗', { perChar: 0.8 });
      g.later(1100, toPaper);
      await g.sleep(6000);
    } else if (lost) {
      // 你松手了：笔没停。她一笔一笔写「你松手了」
      g.S('writeText', '你松手了', { perChar: 0.85 });
      g.later(1200, toPaper);
      await g.sleep(6200);
    } else {
      // 时间到了，没送走：笔停在纸边指着你。她一直写「在」
      g.S('writeText', '在在在在在在', { perChar: 0.6 });
      g.later(1000, toPaper);
      await g.sleep(6000);
    }
    await g.sleep(1600);
    g.S('dolly', 'back', 2200); dollied = false;
    await g.sleep(2300);
    return Object.assign(res, { reason: why });
  });
})(window);
