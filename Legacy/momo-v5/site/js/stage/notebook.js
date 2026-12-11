// notebook.js: her open exercise book under the hand cam (shot 'hand', 手部机位). A desk and the two pages in 3D, seen
// from above; her real hands write on it. Text is her handwriting (LongCang): on the page she is writing, each line
// appears as her pen moves along it (the reveal edge is the pen); older pages are already full. Flipping back is her
// hand turning the page flap; crossing out is her pen scratching along the line. Everything here is drawn in the
// notebook's own frame: x her left -> right, y the far edge (top of the page) -> her side.
import * as THREE from 'three';
import { makeRng } from './rig.js';

const FILLER = [
  '= ∫₀^π eˣ sin x dx', '令 u = sin x，dv = eˣ dx', '则 du = cos x dx，v = eˣ', 'I = eˣ sin x |₀^π − ∫₀^π eˣ cos x dx',
  '= −[eˣ cos x |₀^π + I]', '= e^π + 1 − I', '∴ 2I = e^π + 1', 'I = (e^π + 1) / 2', '18. 求 lim (sin x − x) / x³',
  '= lim (cos x − 1) / 3x²', '= lim (−sin x) / 6x = −1/6', '19. f(x) = x ln x，求 f′(x)', 'f′(x) = ln x + 1',
  '20. 解 2ˣ = 3', 'x = log₂ 3 ≈ 1.585', '21. 已知 a + b = 5，ab = 6', 'a² + b² = 25 − 12 = 13', '22. 求 ∫ x eˣ dx',
  '= x eˣ − ∫ eˣ dx = (x − 1) eˣ + C',
];

export function makeNotebook({ scene, cfg, writer: W, rig, ink, font, perf, emit = () => {}, lighting = () => 'night' }) {
  const nb = cfg.notebook, top = nb.top, BW = nb.w, BD = nb.d;
  const CW = 1536, CH = Math.round(CW * BD / BW), K = CW / BW; // canvas px per metre
  const R0 = makeRng(4242);
  // page coords (writer s, t) -> book canvas px
  const sx = (s) => (BW / 2 + 0.026 + s) * K, ty = (t) => (BD / 2 + 0.03 + t) * K;
  const rowT = (j) => j * W.pitch; // a row's top (writer t)
  const ROW0 = -8; // the highest row a page's text can start on (still in the hand-cam frame)
  const row0 = (pg) => Math.max(ROW0, -1 - Math.floor((pg?.lines?.length || 0) / 2)); // a static page: its text centred a little above the frame's middle

  // ---- desk + book meshes (hand shot only) ----
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  const deskCv = document.createElement('canvas'); deskCv.width = 1024; deskCv.height = 640;
  const deskTex = new THREE.CanvasTexture(deskCv); deskTex.colorSpace = THREE.SRGBColorSpace;
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.81), new THREE.MeshBasicMaterial({ map: deskTex }));
  desk.rotation.x = -Math.PI / 2; desk.position.set(nb.x - 0.04, cfg.desk.top - 0.0004, nb.z - 0.06); desk.rotation.z = nb.rotY; group.add(desk);
  const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH; const cx = cv.getContext('2d');
  const base = document.createElement('canvas'); base.width = CW; base.height = CH; const bx = base.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // book geometry in notebook-local coords: u = (w/2 - lx) / w (her left -> right), v_canvas = (d/2 - lz) / d (far -> near)
  {
    const g = new THREE.BufferGeometry(), nX = 24, pos = [], uv = [], idx = [];
    for (let j = 0; j <= 1; j++) for (let i = 0; i <= nX; i++) {
      const u = i / nX, lx = BW / 2 - u * BW, lz = BD / 2 - j * BD, sag = -0.0035 * Math.exp(-Math.pow((u - 0.5) / 0.05, 2)) + 0.0012 * Math.sin(Math.PI * ((u * 2) % 1)); // the spine sinks, pages bow
      pos.push(lx, sag, lz); uv.push(u, 1 - j);
    }
    for (let i = 0; i < nX; i++) { const a = i, b = i + 1, c = nX + 1 + i, d = nX + 2 + i; idx.push(a, c, b, b, c, d); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const book = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex }));
    book.position.set(nb.x, top - 0.0002, nb.z); book.rotation.y = nb.rotY; group.add(book);
    // the stack of pages under it: a thin dark edge
    const edge = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.004, 0.006, BD + 0.004), new THREE.MeshBasicMaterial({ color: 0x2a2420 }));
    edge.position.set(nb.x, top - 0.0082, nb.z); // its top stays under the deepest point of the spine edge.rotation.y = nb.rotY; group.add(edge);
  }

  // ---- state ----
  const S = { pages: [{ lines: [], crossed: new Set(), margin: null }], page: 0, live: true, liveLines: new Map(), visited: new Set(), pageNo: 0, lastLine: -1,
    cross: null, glimpse: null, fam: '"WW Hand", "LongCang", "KaiTi", "STKaiti", "Kaiti SC", serif', dirty: true, lastCol: -1, flipping: null, on: false };
  font?.then?.((f) => { S.fam = f; S.dirty = true; drawBase(); });

  function paper(c) {
    const lit = lighting(), warm = lit === 'day' ? [236, 232, 222] : lit === 'dusk' ? [222, 206, 186] : [196, 186, 170];
    // paper lit from the lamp (far, her left) falling off towards her right and her side
    const g = c.createRadialGradient(CW * 0.12, -CH * 0.25, CW * 0.1, CW * 0.3, CH * 0.2, CW * 1.05);
    g.addColorStop(0, `rgb(${warm.map((v) => Math.min(255, v + 18)).join(',')})`); g.addColorStop(1, `rgb(${warm.map((v) => Math.round(v * 0.62)).join(',')})`);
    c.fillStyle = g; c.fillRect(0, 0, CW, CH);
    // ruled lines on both pages at the writer's pitch, a red-ish margin on each
    c.strokeStyle = 'rgba(96,120,160,0.30)'; c.lineWidth = 1.4;
    for (let j = -22; j <= 14; j++) { const y = ty(rowT(j) + 0.0068); if (y < 30 || y > CH - 24) continue; c.beginPath(); c.moveTo(24, y); c.lineTo(CW * 0.5 - 16, y); c.moveTo(CW * 0.5 + 16, y); c.lineTo(CW - 24, y); c.stroke(); }
    c.strokeStyle = 'rgba(170,90,90,0.22)'; c.lineWidth = 1.6;
    for (const x of [sx(-0.012), CW - sx(-0.012)]) { c.beginPath(); c.moveTo(x, 18); c.lineTo(x, CH - 18); c.stroke(); }
    // the spine: shadow into the fold
    const sg = c.createLinearGradient(CW * 0.5 - 70, 0, CW * 0.5 + 70, 0);
    sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(0.42, 'rgba(30,20,10,0.32)'); sg.addColorStop(0.5, 'rgba(20,12,6,0.5)'); sg.addColorStop(0.58, 'rgba(30,20,10,0.3)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sg; c.fillRect(CW * 0.5 - 70, 0, 140, CH);
    c.strokeStyle = 'rgba(40,32,26,0.45)'; c.lineWidth = 3; c.strokeRect(1.5, 1.5, CW - 3, CH - 3);
  }
  function drawDesk() {
    const c = deskCv.getContext('2d'), w = deskCv.width, h = deskCv.height, lit = lighting();
    const b = lit === 'day' ? [120, 92, 66] : lit === 'dusk' ? [96, 70, 50] : [62, 46, 36];
    const g = c.createRadialGradient(w * 0.3, -h * 0.1, w * 0.05, w * 0.4, h * 0.3, w * 0.9);
    g.addColorStop(0, `rgb(${b.map((v) => v + 26).join(',')})`); g.addColorStop(1, `rgb(${b.map((v) => Math.round(v * 0.45)).join(',')})`);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const R = makeRng(77); c.lineCap = 'round';
    for (let i = 0; i < 260; i++) { const y = R() * h, a = 0.03 + R() * 0.06; c.strokeStyle = R() < 0.5 ? `rgba(20,12,8,${a})` : `rgba(200,160,120,${a * 0.5})`; c.lineWidth = 0.6 + R() * 2.2; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + (R() - 0.5) * 14, w * 0.7, y + (R() - 0.5) * 14, w, y + (R() - 0.5) * 10); c.stroke(); }
    deskTex.needsUpdate = true;
  }
  // a line of her handwriting (Long Cang): per glyph a little size, slant, rotation and baseline jitter, the line
  // drifting a touch up or down as it goes; pen pressure wandering along the line (heavier glyphs darker, the ink
  // spreading a hair on the heaviest), each glyph heavier where its strokes start (top left) than where they end
  function hand(c, text, x, yTop, o = {}) {
    const fs = o.size || W.pitch * K * 0.86, R = makeRng(o.seed || 1);
    const m = /rgba?\(([^)]+)\)/.exec(o.color || ''), cc = m ? m[1].split(',').map(Number) : [34, 32, 40, 0.9], A = cc[3] ?? 1;
    c.save(); c.font = `${fs.toFixed(1)}px ${S.fam}`; c.textBaseline = 'alphabetic';
    let px = x, pr = 0.84 + (R() - 0.5) * 0.16, drift = 0; const ys = yTop + fs * 0.92, out = [], slope = (R() - 0.5) * 0.03;
    for (const ch of [...String(text)]) {
      const k = 0.9 + R() * 0.18, w = c.measureText(ch).width * k;
      pr = Math.min(1, Math.max(0.62, pr + (R() - 0.5) * 0.16)); drift += (R() - 0.5) * fs * 0.02;
      const a = A * pr, g = c.createLinearGradient(0, -fs * 0.85, fs * 0.6, fs * 0.05);
      g.addColorStop(0, `rgba(${cc[0]},${cc[1]},${cc[2]},${Math.min(1, a * 1.06).toFixed(3)})`); g.addColorStop(1, `rgba(${cc[0]},${cc[1]},${cc[2]},${(a * 0.74).toFixed(3)})`);
      c.save(); c.translate(px, ys + (R() - 0.5) * fs * 0.09 + drift + (px - x) * slope); c.rotate((R() - 0.5) * 0.09); c.transform(1, 0, (R() - 0.5) * 0.08, 1, 0, 0); c.scale(k, k);
      c.fillStyle = g; c.fillText(ch, 0, 0);
      if (pr > 0.92) { c.globalAlpha = 0.3; c.fillText(ch, fs * 0.012, fs * 0.008); } // pressed hard: the stroke a little wider
      c.restore();
      out.push(px + w); px += w + fs * (0.015 + R() * 0.05);
    }
    c.restore(); return { w: px - x, ends: out };
  }
  function lineText(pg, i) { return pg.lines[i] ?? ''; }
  const mx = document.createElement('canvas').getContext('2d');
  function measure(text) { // about what hand() will take for it (canvas px)
    const fs = W.pitch * K * 0.86; mx.font = `${fs.toFixed(1)}px ${S.fam}`; let w = 0;
    for (const ch of [...String(text)]) w += mx.measureText(ch).width + fs * 0.04;
    return w;
  }
  // where page pg's line i sits: static pages from ROW0 down; the live page's last 11 lines on the writer's rows
  function rowOf(pg, i, live) {
    const n = pg.lines.length;
    if (!live) return row0(pg) + i;
    const off = Math.max(0, n - W.maxLines); return i < off ? Math.max(ROW0, i - off) : i - off;
  }
  function liveText(row) { // the text for writer row `row` on the live page
    const pg = S.pages[S.page], n = pg.lines.length, off = Math.max(0, n - W.maxLines), i = row + off;
    if (S.pageNo === 0 && i < n) return pg.lines[i];
    return FILLER[(row + S.pageNo * W.maxLines + 3) % FILLER.length];
  }
  function strike(c, x0, x1, y, k, seed) { // a pen scratch through a line: two wavering strokes, left to right, k of the way
    const R = makeRng(seed), xe = x0 + (x1 - x0) * k; c.save(); c.strokeStyle = 'rgba(28,26,34,0.9)'; c.lineWidth = W.pitch * K * 0.09; c.lineCap = 'round';
    for (let p = 0; p < 2; p++) { c.beginPath(); c.moveTo(x0, y + (p ? 3 : -2)); for (let x = x0; x <= xe; x += 9) c.lineTo(x, y + Math.sin(x * 0.09 + p * 2) * 2.2 + (R() - 0.5) * 2.4 + (p ? 3 : -2)); c.stroke(); }
    c.restore();
  }
  // static layer: paper, the left page's show-through, every line already on the page
  function drawBase() {
    paper(bx);
    const pg = S.pages[S.page], prev = S.pages[S.page - 1], live = S.live && S.page === S.pages.length - 1;
    if (prev) { // the back of the page before, faint through the paper on the left page (mirrored)
      bx.save(); bx.globalAlpha = 0.07; bx.translate(CW, 0); bx.scale(-1, 1);
      prev.lines.forEach((tx, i) => hand(bx, tx, sx(0), ty(rowT(row0(prev) + i)), { seed: 31 * i + 7 }));
      bx.restore();
    }
    pg._x = []; pg._w = [];
    if (!(live && S.pageNo > 0)) pg.lines.forEach((tx, i) => { // (a later page of her homework: only what she writes)
      const row = rowOf(pg, i, live); pg._x[i] = row;
      if (live && row >= 0) return; // on the writer's rows: drawn as she writes
      const m = hand(bx, tx, sx(0), ty(rowT(row)), { seed: 31 * i + 7 + S.page * 1000 }); pg._w[i] = m.w;
      if (pg.crossed.has(i)) strike(bx, sx(0) - 6, sx(0) + m.w + 6, ty(rowT(row)) + W.pitch * K * 0.55, 1, i + 3);
    });
    S.dirty = true;
  }
  function compose() {
    cx.clearRect(0, 0, CW, CH); cx.drawImage(base, 0, 0);
    const pg = S.pages[S.page], live = S.live && S.page === S.pages.length - 1;
    if (live && !S.turned) { // (S.turned: her page has gone over, the new one is blank until she starts it)
      const cur = W.line;
      for (const row of [...S.visited, cur]) {
        if (row < 0 || row >= W.maxLines) continue;
        const txt = S.liveLines.get(row) ?? liveText(row); S.liveLines.set(row, txt);
        const y = ty(rowT(row)), x = sx(0);
        if (row === cur && !S.visited.has(row)) { // revealed up to the pen
          cx.save(); cx.beginPath(); cx.rect(0, y - 8, x + Math.max(0, W.col) * K + 2, W.pitch * K + 16); cx.clip(); hand(cx, txt, x, y, { seed: 31 * row + 7 + S.pageNo * 977 }); cx.restore();
        } else hand(cx, txt, x, y, { seed: 31 * row + 7 + S.pageNo * 977 });
      }
    }
    const cr = S.cross;
    if (cr && cr.page === S.page) for (const [i, k] of cr.k) { const row = pg._x?.[i] ?? row0(pg) + i, w = pg._w?.[i] ?? W.lineLen * K * 0.8; strike(cx, sx(0) - 6, sx(0) + w + 6, ty(rowT(row)) + W.pitch * K * 0.55, k, i + 3); }
    const mg = S.glimpse || pg.margin;
    if (mg) { // her name in the margin, up the side of the page, a little darker, written fast
      const fs = W.pitch * K * 0.8, x0 = sx(-0.012) + fs * 0.3, y0 = ty(rowT(Math.max(ROW0, (live ? W.line : row0(pg) + pg.lines.length) - 6))); // squeezed in between the margin rule and the lines, top to bottom
      [...String(mg)].forEach((ch, j) => hand(cx, ch, x0 + Math.sin(j * 1.7) * fs * 0.06, y0 + j * fs * 1.04, { size: fs, color: 'rgba(20,16,22,0.92)', seed: 99 + j }));
    }
    tex.needsUpdate = true; S.dirty = false;
  }
  // the flap carries a page while it turns: her right page as the flap sees it (canvas top = her side, left = free edge)
  function drawFlap(pi) {
    const pc = rig.pageCanvas; if (!pc) return; const x = pc.getContext('2d');
    if (pi === S.page) { // what is on the page now, exactly (live lines, scratches, the margin)
      if (S.dirty) compose();
      const [pw, ph] = rig.pageSize;
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.translate(pc.width, pc.height); x.rotate(Math.PI);
      x.drawImage(cv, CW / 2, (BD - ph) / 2 * K, pw * K, ph * K, 0, 0, pc.width, pc.height); // the hinge is the spine
      x.restore(); if (rig.pageTex) rig.pageTex.needsUpdate = true; return;
    }
    const pg = S.pages[pi]; if (!pg) return;
    const [pw, ph] = rig.pageSize, kx = pc.width / pw, ky = pc.height / ph;
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#e9e1d2'; x.fillRect(0, 0, pc.width, pc.height);
    // page coords: lx in [-pw, 0], lz in [-ph/2, ph/2]; canvas x = (lx + pw) * kx, y = (lz + ph/2) * ky; text reads with the far edge up
    x.translate(pc.width, pc.height); x.rotate(Math.PI); // now x grows from the spine to the free edge, y from the far edge to her side
    const sc = kx / K; x.scale(sc, ky / K);
    // the book canvas' right page starts at its x = CW/2; its y matches the flap's after the same far->near flip
    x.translate(-CW / 2, -(BD - ph) / 2 * K);
    const r0 = row0(pg);
    pg.lines.forEach((tx, i) => { const m = hand(x, tx, sx(0), ty(rowT(r0 + i)), { seed: 31 * i + 7 + pi * 1000 }); if (pg.crossed.has(i)) strike(x, sx(0) - 6, sx(0) + m.w + 6, ty(rowT(r0 + i)) + W.pitch * K * 0.55, 1, i + 3); });
    x.restore(); if (rig.pageTex) rig.pageTex.needsUpdate = true;
  }

  // ---- public ----
  const norm = (p) => ({ lines: [...(p?.lines || [])].map(String), crossed: new Set(Array.isArray(p?.crossed) ? p.crossed : p?.crossed === true ? (p.lines || []).map((_, i) => i) : []), margin: p?.margin || null, name: p?.name || null });
  function set(spec = {}) {
    if (spec.pages) {
      const old = S.pages; S.pages = spec.pages.map(norm);
      // a page already crossed out (by cross() earlier) stays crossed
      S.pages.forEach((p, i) => { const o = old[i]; if (o && o.lines.join('\n') === p.lines.join('\n')) for (const c of o.crossed) p.crossed.add(c); });
      S.live = spec.live ?? S.pages.length === 1;
    }
    const to = spec.flipTo ?? spec.page;
    if (to != null && to !== S.page) flipTo(to, { instant: spec.instant || !S.on });
    else if (spec.pages) { S.page = Math.min(S.page, S.pages.length - 1); onPage(); }
    if (spec.cross != null) cross(null, { page: spec.cross });
    return state();
  }
  function onPage() { S.liveLines.clear(); S.visited.clear(); for (let r = 0; r < W.line; r++) S.visited.add(r); S.lastLine = W.line; drawBase(); }
  function flipTo(i, o = {}) {
    i = Math.max(0, Math.min(S.pages.length - 1, i | 0)); if (i === S.page) return Promise.resolve(true);
    const dir = i < S.page ? -1 : 1, from = S.page;
    const swap = () => { S.page = i; onPage(); if (S.on) compose(); };
    if (o.instant || !S.on) { swap(); emit('notebook', 'flip', { from, to: i, dir, instant: true }); return Promise.resolve(true); }
    const carry = dir > 0 ? from : i;
    drawFlap(carry);
    S.flipping = { swap, done: false, lifted: false };
    // the event goes out on the frame the page lifts off the book (audio's page sound is that frame)
    const offLift = perf.on?.('pagelift', () => { if (S.flipping && !S.flipping.lifted) { S.flipping.lifted = true; drawFlap(carry); emit('notebook', 'flip', { from, to: i, dir }); } });
    const offPage = perf.on?.('page', () => { if (S.flipping && !S.flipping.done) { S.flipping.done = true; swap(); } });
    const p = perf.play(dir < 0 ? 'page_back_q' : 'page_turn_q', { now: true, force: true, prio: 9 });
    return p.then((r) => {
      offLift?.(); offPage?.();
      if (S.flipping && !S.flipping.lifted) emit('notebook', 'flip', { from, to: i, dir, instant: true }); // never played (busy): it just is that page
      if (S.flipping && !S.flipping.done) swap(); S.flipping = null; return !!r?.done;
    });
  }
  // cross(line, {page}): scratch out a line (or, with line null, every line of that page that has its name, else all)
  function cross(line, o = {}) {
    const pi = o.page ?? S.page, pg = S.pages[pi]; if (!pg) return Promise.resolve(false);
    let lines = line != null ? [line] : pg.lines.map((t, i) => (pg.name ? (t.includes(pg.name) ? i : -1) : t.trim() ? i : -1)).filter((i) => i >= 0);
    lines = lines.filter((i) => !pg.crossed.has(i) && pg.lines[i]?.trim()); if (!lines.length) return Promise.resolve(true);
    if (pi !== S.page || !S.on) { for (const i of lines) pg.crossed.add(i); if (pi === S.page) drawBase(); emit('notebook', 'cross', { page: pi, lines, instant: true }); return Promise.resolve(true); }
    if (!pg._w) drawBase();
    S.cross = { page: pi, k: new Map(lines.map((i) => [i, 0])) };
    const path = lines.map((i) => { const row = pg._x?.[i] ?? row0(pg) + i, w = (pg._w?.[i] ?? W.lineLen * K * 0.8) / K, t = rowT(row) + W.pitch * 0.55; return [W.toWorld({ s: -0.0015, t, h: 0 }), W.toWorld({ s: w + 0.0015, t, h: 0 })]; });
    const fin = () => { const c = S.cross; if (!c) return; for (const i of c.k.keys()) pg.crossed.add(i); S.cross = null; drawBase(); };
    let told = false; // the event on the frame the pen first scratches
    return perf.play('nb_cross', { now: true, force: true, prio: 9, path, onK: (j, k) => {
      const c = S.cross; if (!c) return; c.k.set(lines[j], k); for (let q = 0; q < j; q++) c.k.set(lines[q], 1);
      compose(); if (!told && k > 0) { told = true; emit('notebook', 'cross', { page: pi, lines }); }
    } }).then((r) => { if (!told) emit('notebook', 'cross', { page: pi, lines, instant: true }); fin(); return !!r?.done; });
  }
  function glimpse(name, ms = 520) {
    clearTimeout(S.gt); S.glimpse = String(name || ''); if (S.on) compose(); else S.dirty = true; emit('notebook', 'write', { glimpse: true, ms });
    return new Promise((res) => { S.gt = setTimeout(() => { S.glimpse = null; if (S.on) compose(); else S.dirty = true; res(true); }, Math.max(16, ms)); });
  }
  function update() {
    if (!S.on) return;
    // the writer: a new line committed, a new page begun (her own page turn)
    const ln = W.line;
    if (ln !== S.lastLine) {
      if (ln < S.lastLine) { S.pageNo++; S.turned = false; S.liveLines.clear(); S.visited.clear(); if (S.live && S.page === S.pages.length - 1) drawBase(); }
      else for (let r = Math.max(0, S.lastLine); r < ln; r++) S.visited.add(r);
      S.lastLine = ln; S.dirty = true;
    }
    const live = S.live && S.page === S.pages.length - 1;
    if (live && Math.abs(W.col - S.lastCol) > 0.0015) { S.lastCol = W.col; S.dirty = true; }
    // the pen goes as far as the line's text, then on to the next line (not on over blank paper)
    if (live && !S.turned) { const row = W.line, txt = S.liveLines.get(row) ?? liveText(row); S.liveLines.set(row, txt); W.lineEnd = Math.max(0.006, Math.min(W.lineLen, measure(txt) / K + 0.002)); }
    else W.lineEnd = null;
    if (S.dirty) compose();
    // her pen's real ink only where no line of text is being revealed (past the page's text, or a page done)
    if (ink?.mesh) ink.mesh.visible = false;
  }
  function show(on) {
    S.on = !!on; group.visible = S.on; if (!S.on) W.lineEnd = null;
    if (S.on) { drawDesk(); onPage(); compose(); } else if (ink?.mesh) ink.mesh.visible = true;
  }
  perf.on?.('pagelift', ({ dir }) => { if (S.on && !S.flipping && dir > 0) drawFlap(S.page); });
  perf.on?.('page', ({ dir }) => { if (S.on && !S.flipping && dir > 0 && S.live) { S.turned = true; compose(); } }); // the page under the flap is a fresh one
  function state() { return { page: S.page, pages: S.pages.length, live: S.live, crossed: S.pages.map((p) => [...p.crossed]), on: S.on }; }
  return { set, flipTo, cross, glimpse, update, show, state, group, get on() { return S.on; } };
}
