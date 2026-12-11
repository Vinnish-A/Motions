// breach.js: her, past the edge of the video, on the page itself (v5-ending-v2 §6). Page-level canvases above the
// player and its controls, pointer-events none, gone after.
//   fingers(ms):      two or three real fingertips (a photo hand, cold and dim, pale bloodless nails) from inside the
//                     video curl over the player's bottom edge onto the page under it, lie still, press very slightly,
//                     snatched back; about 2 s
//   hair(rect, ms):   a real wet black lock of hair (photo cut-out) lowered over the top edge of a panel, hangs heavy,
//                     sways slowly, is pulled back up
//   strand(opts):     long wet hair on the very top of the screen that the cursor moves: a chain per lock (spring-damper,
//                     gravity, lag and overshoot), the photo lock mapped along it, never a rigid swing
// Real material inside the drawn world (like the photographic eye in her toon face): photographs, not toon strokes.
// Images: img/breach/hair_1..6.png (wet locks graded to her hair's dark brown as it renders at night, alpha), img/breach/fingers.png (three fingertips cut from
// img/scare/hand_edge.png, cold graded, pale nails). Nothing is drawn until an image has loaded.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = { out: (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3), io: (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; } };
function rngOf(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

const IMGS = {};
function img(name) {
  let im = IMGS[name];
  if (!im) { im = new Image(); im.decoding = 'async'; im.src = new URL(`../../img/breach/${name}.png`, import.meta.url).href; IMGS[name] = im; }
  return im;
}
const ready = (im) => im && im.complete && im.naturalWidth > 0;
// the locks: heavy (wide, dense) ones for the panel edge, sparse/thin ones beside them and for the cursor strands
const HEAVY = ['hair_1', 'hair_3', 'hair_6', 'hair_4'];
const THIN = ['hair_2', 'hair_5', 'hair_1'];
const STRAND = ['hair_1', 'hair_2', 'hair_6', 'hair_5'];
// fingers.png: three finger columns (source px) and the row that sits on the player's edge at rest (just above the
// last knuckle crease: the last phalanx and the nail are on the page)
const FCOLS = [[0, 111], [111, 219], [219, 328]], FW_SRC = 85, F_EDGE = [0.6, 0.69, 0.58], F_EMIN = 0.58;
// seam-free bands: snap a css y to the device pixel grid so neighbouring bands share one exact row (no overlap: an
// overlap doubles the alpha of thin strands and draws a dark line across the lock)
const snap = (y, dpr) => Math.round(y * dpr) / dpr;

function overlay(z = 2147481000) {
  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  Object.assign(cv.style, { position: 'fixed', left: '0', top: '0', pointerEvents: 'none', zIndex: String(z) });
  document.body.appendChild(cv);
  let dpr = 1;
  const fit = (x, y, w, h) => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.style.left = `${Math.round(x)}px`; cv.style.top = `${Math.round(y)}px`; cv.style.width = `${Math.round(w)}px`; cv.style.height = `${Math.round(h)}px`;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); return c;
  };
  return { cv, fit, dpr: () => dpr, remove: () => cv.remove() };
}
// an offscreen layer the size of an overlay, to composite a lock once and cast one shadow from it
function layer() {
  const cv = document.createElement('canvas');
  return { cv, ctx(w, h, dpr) { if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); } const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.setTransform(dpr, 0, 0, dpr, 0, 0); return c; } };
}

export function makeBreach({ playerEl, emit = () => {}, lighting = () => 'night', safe = () => false } = {}) {
  const live = new Set();
  const playerRect = () => (typeof playerEl === 'function' ? playerEl() : playerEl)?.getBoundingClientRect?.() || { left: 0, top: 0, width: innerWidth, height: innerHeight, right: innerWidth, bottom: innerHeight };
  // how much of the room's cold dark lies on the photo (a blue-black wash over it, source-atop)
  const DIM = { night: 0.3, dusk: 0.16, day: 0.05 };
  for (const n of ['fingers', ...new Set([...HEAVY, ...THIN])]) img(n); // load early: the first breach must not pop in late

  // ---- fingers ----
  function fingers(ms = 2000, o = {}) {
    const R = rngOf(o.seed ?? (Math.random() * 1e9)), sf = safe();
    ms = clamp(ms, 600, 6000) * (sf ? 0.7 : 1);
    const ov = overlay(o.z ?? 2147481500), im = img('fingers');
    const st = { t0: performance.now(), alive: true };
    const dim = DIM[lighting()] ?? DIM.night;
    const cxF = o.x ?? (0.38 + R() * 0.24); // where along the bottom edge (player fraction)
    const hand = o.hand || (R() < 0.5 ? 'L' : 'R');
    const nF = clamp(Math.round(o.n ?? (R() < 0.45 ? 2 : 3)), 2, 3);
    const cols = nF === 3 ? [0, 1, 2] : (R() < 0.5 ? [0, 1] : [1, 2]);
    // they come one after another from the side the hand reaches in from; then nothing moves
    const order = hand === 'L' ? [...cols].reverse() : cols;
    const delays = cols.map((_, n) => n * 0.09 + R() * 0.05);
    emit('breach', 'start', { what: 'fingers', ms });
    return new Promise((res) => {
      const draw = () => {
        if (!st.alive) return;
        const t = (performance.now() - st.t0) / 1000, T = ms / 1000;
        const done = t >= T;
        if (ready(im) && !done) {
          const P = playerRect();
          const fw = clamp(P.width * 0.05, 18, 72), s = fw / FW_SRC; // finger width on screen; source px -> css px
          const iw = im.naturalWidth, ih = im.naturalHeight;
          const upH = ih * s, dnH = ih * (1 - F_EMIN) * s; // room above the edge (in the video: the whole finger as it comes), below (on the page)
          const pad = fw * 1.2, cw = P.width, ch = upH + dnH + pad;
          const c = ov.fit(P.left, P.top + P.height - upH, cw, ch), dpr = ov.dpr();
          c.clearRect(0, 0, cw, ch);
          const edgeY = upH;
          // the group's columns are laid out as in the photo (their own gaps), mirrored for a left hand
          const x0 = FCOLS[cols[0]][0], x1 = FCOLS[cols[cols.length - 1]][1], gx = P.width * cxF - ((x1 - x0) * s) / 2;
          const tin = 0.42, tout = 0.14;
          for (let n = 0; n < cols.length; n++) {
            const ci = order[n], d = delays[n], [sx0, sx1] = FCOLS[ci];
            let k = t < d ? 0 : t < d + tin ? ease.io((t - d) / tin) : 1;
            if (t > T - tout) k *= Math.max(0, (T - t) / tout);
            if (k <= 0.001) continue;
            // the slightest press once it lies still: the pad flattens a hair, spreads a hair, the shadow tightens
            const hold = clamp((t - d - tin) / 0.9, 0, 1), press = sf ? 0 : 0.035 * ease.out(hold);
            const sw = (sx1 - sx0) * s, dx = hand === 'L' ? gx + ((x1 - sx1) * s) : gx + (sx0 - x0) * s;
            const srcE = ih * (1 - (1 - F_EDGE[ci]) * k); // the source row on the edge now: at k=0 the tips are at the edge
            const sy = 0.7 + press; // the last phalanx foreshortened as it bends over towards the viewer
            const spread = 1 + press * 0.6;
            c.save();
            if (hand === 'L') { c.translate(dx + sw / 2, 0); c.scale(-1, 1); c.translate(-(dx + sw / 2), 0); }
            // in the video: the rest of the finger, coming out of her dark (fades in, it is already graded to black up top)
            c.globalAlpha = clamp(k * 2.2, 0, 1);
            const uh = srcE * s;
            if (srcE > 1) c.drawImage(im, sx0, 0, sx1 - sx0, srcE, dx, edgeY - uh, sw, uh);
            c.globalAlpha = 1;
            // on the page: the tip, with the soft shadow it lays down under itself
            const lh = (ih - srcE) * s * sy;
            if (ih - srcE > 0.5) {
              c.shadowColor = `rgba(4,6,12,${(0.3 + press * 4).toFixed(2)})`;
              c.shadowBlur = fw * (0.32 - press * 2) * dpr; c.shadowOffsetY = fw * (0.1 - press) * dpr;
              const cxs = dx + sw / 2, w2 = sw * spread;
              c.drawImage(im, sx0, srcE, sx1 - sx0, ih - srcE, cxs - w2 / 2, edgeY, w2, lh);
              c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
              // the bend over the edge: the knuckle's top catches a little cold light right on the lip, then the fold goes
              // dark where the tip turns down and away (on the finger only)
              c.globalCompositeOperation = 'source-atop';
              const kg = c.createLinearGradient(0, edgeY - fw * 0.34, 0, edgeY + fw * 0.02);
              kg.addColorStop(0, 'rgba(196,206,222,0)'); kg.addColorStop(0.75, 'rgba(196,206,222,0.2)'); kg.addColorStop(1, 'rgba(196,206,222,0)');
              c.fillStyle = kg; c.fillRect(cxs - w2 / 2 - 2, edgeY - fw * 0.34, w2 + 4, fw * 0.36);
              const bg = c.createLinearGradient(0, edgeY - fw * 0.08, 0, edgeY + fw * 0.3);
              bg.addColorStop(0, 'rgba(6,8,14,0)'); bg.addColorStop(0.3, 'rgba(6,8,14,0.55)'); bg.addColorStop(1, 'rgba(6,8,14,0)');
              c.fillStyle = bg; c.fillRect(cxs - w2 / 2 - 2, edgeY - fw * 0.08, w2 + 4, fw * 0.38);
              c.globalCompositeOperation = 'source-over';
            }
            c.restore();
          }
          // the room's cold dark on all of it (finger and its shadow both)
          c.globalCompositeOperation = 'source-atop'; c.fillStyle = `rgba(10,14,26,${Math.min(0.62, dim * 1.8)})`; c.fillRect(0, 0, cw, edgeY);
          c.fillStyle = `rgba(14,20,34,${dim * 0.3})`; c.fillRect(0, edgeY, cw, ch - edgeY); c.globalCompositeOperation = 'source-over';
        }
        if (done) { st.alive = false; ov.remove(); live.delete(st); emit('breach', 'end', { what: 'fingers' }); res({ name: 'breach', what: 'fingers', done: true }); return; }
        requestAnimationFrame(draw);
      };
      st.stop = () => { st.alive = false; ov.remove(); live.delete(st); res({ name: 'breach', what: 'fingers', done: false }); };
      live.add(st); requestAnimationFrame(draw);
    });
  }

  // ---- hair over a panel's top edge ----
  // One lock image drawn in horizontal bands, each shifted by a slow wave that runs down the lock (root still, tip
  // swinging most, the tip a beat behind): heavy wet hair, not a pendulum. reveal: 0..1 how much has come over the edge
  // (the tips come first, the source's bottom rows), L: full hanging length, w: width, sway: px at the tip
  function drawLock(c, im, cx, y0, L, w, reveal, t, sway, ph, dpr = 1) {
    const iw = im.naturalWidth, ih = im.naturalHeight, Ld = L * reveal;
    if (Ld < 1) return;
    const N = Math.max(8, Math.round(Ld / 10)), s0 = ih * (1 - reveal);
    for (let i = 0; i < N; i++) {
      const a = i / N, b = (i + 1) / N, yA = Ld * a, yB = Ld * b, u = (yA + yB) / 2 / L;
      const tw = 1.7 + (ph % 1) * 0.8, twk = Math.exp(-Math.pow((t - tw) / 0.09, 2)) * Math.pow(u, 3) * sway * 0.9; // (one twitch of the tip, once)
      const off = sway * Math.pow(u, 1.8) * Math.sin(t * 0.42 - u * 1.4 + ph) * 0.6 + sway * 0.2 * Math.pow(u, 2.4) * Math.sin(t * 0.23 + ph * 1.7) + twk;
      const sy = s0 + (ih - s0) * a, sh = (ih - s0) * (b - a);
      const dA = snap(y0 + yA, dpr), dB = snap(y0 + yB, dpr); if (dB <= dA) continue;
      c.drawImage(im, 0, sy, iw, sh, cx - w / 2 + off, dA, w, dB - dA);
    }
  }
  function hair(rect, ms = 2000, o = {}) {
    const R = rngOf(o.seed ?? (Math.random() * 1e9));
    const el = typeof rect === 'string' ? document.querySelector(rect) : rect instanceof Element ? rect : null;
    let lastR = null; // a panel that re-renders (or closes) under the lock: it stays where the edge was
    const getR = () => {
      if (el) { const r = el.isConnected ? el.getBoundingClientRect() : null; if (r && r.width > 0) lastR = r; return lastR || (rect && !(rect instanceof Element) && typeof rect === 'object' && rect.width ? rect : playerRect()); }
      if (rect && (rect.w != null || rect.width != null) && Math.max(rect.x ?? rect.left ?? 0, rect.w ?? rect.width) <= 2) { const P = playerRect(); const x = rect.x ?? rect.left ?? 0, y = rect.y ?? rect.top ?? 0, w = rect.w ?? rect.width; return { left: P.left + x * P.width, top: P.top + y * P.height, width: w * P.width }; }
      return rect || playerRect();
    };
    ms = clamp(ms, 600, 8000);
    const ov = overlay(o.z ?? 2147481500), off = layer(), st = { t0: performance.now(), alive: true };
    const B = getR(), px = clamp((B.width || 300) / 420, 0.7, 2.4);
    const lockX = o.x ?? (0.25 + R() * 0.5), len = clamp((B.height || 300) * 0.62, 110, 420) * (o.len ?? 1);
    const dim = DIM[lighting()] ?? DIM.night;
    // a heavy main lock, and a thinner, shorter one half behind it on one side
    const mainN = HEAVY[Math.floor(R() * HEAVY.length)], sideN = THIN.filter((n) => n !== mainN)[Math.floor(R() * 2)];
    const side = R() < 0.5 ? -1 : 1;
    const locks = [
      { im: img(sideN), L: len * (0.68 + R() * 0.18), wk: 0.75 + R() * 0.2, dx: side, ph: R() * 6.28, lag: 0.07 },
      { im: img(mainN), L: len, wk: 0.95 + R() * 0.15, dx: 0, ph: R() * 6.28, lag: 0 },
    ];
    const widthOf = (lk) => (ready(lk.im) ? lk.L * (lk.im.naturalWidth / lk.im.naturalHeight) * lk.wk : 0);
    emit('breach', 'start', { what: 'hair', ms });
    return new Promise((res) => {
      const draw = () => {
        if (!st.alive) return;
        const t = (performance.now() - st.t0) / 1000, T = ms / 1000, b = getR();
        const done = t >= T;
        if (!done && locks.every((lk) => ready(lk.im))) {
          const mw = widthOf(locks[1]), sway = 3.5 * px;
          const half = mw * 1.25 + sway * 2 + 12 * px, top = 10 * px, H = len * 1.08 + top + 18 * px;
          const x = b.left + (b.width || 300) * lockX, y = b.top;
          const c = ov.fit(x - half, y - top, half * 2, H), dpr = ov.dpr();
          c.clearRect(0, 0, half * 2, H);
          const lc = off.ctx(half * 2, H, dpr);
          for (const lk of locks) {
            const tl = t - lk.lag;
            // slides over the edge in 0.9 s, slowing to a stop (wet and heavy: no bounce), hangs, pulled back up in 0.18 s
            let drop = tl < 0 ? 0 : tl < 0.9 ? 1 - Math.pow(1 - tl / 0.9, 2.2) : 1;
            if (t > T - 0.18) drop *= Math.max(0, (T - t) / 0.18);
            const w = widthOf(lk), cx = half + lk.dx * (mw * 0.42 + w * 0.15);
            // the pull lifts the root a few px first
            const pull = t > T - 0.18 ? (1 - (T - t) / 0.18) * 4 * px : 0;
            drawLock(lc, lk.im, cx, top - 3 * px - pull, lk.L * Math.max(1, drop), w, clamp(drop, 0, 1), t, sway * (lk.dx ? 0.8 : 1), lk.ph, dpr);
          }
          // it comes over the lip of the panel: the root fades in over a few px right at the edge
          lc.globalCompositeOperation = 'destination-in';
          const fg = lc.createLinearGradient(0, top - 3 * px, 0, top + 4 * px); fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(1, 'rgba(0,0,0,1)');
          lc.fillStyle = fg; lc.fillRect(0, 0, half * 2, H); lc.globalCompositeOperation = 'source-over';
          // the room's cold dark on it
          lc.globalCompositeOperation = 'source-atop'; lc.fillStyle = `rgba(16,11,12,${dim * 0.55})`; lc.fillRect(0, 0, half * 2, H); lc.globalCompositeOperation = 'source-over';
          // onto the page, with the soft shadow wet hair casts on the panel just under it
          c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
          c.shadowColor = 'rgba(8,6,7,0.34)'; c.shadowBlur = 6 * px * dpr; c.shadowOffsetX = 2.5 * px * dpr; c.shadowOffsetY = 5 * px * dpr;
          c.drawImage(off.cv, 0, 0); c.restore();
        }
        if (done) { st.alive = false; ov.remove(); live.delete(st); emit('breach', 'end', { what: 'hair' }); res({ name: 'breach', what: 'hair', done: true }); return; }
        requestAnimationFrame(draw);
      };
      st.stop = () => { st.alive = false; ov.remove(); live.delete(st); res({ name: 'breach', what: 'hair', done: false }); };
      live.add(st); requestAnimationFrame(draw);
    });
  }

  // ---- strand: hair on top of the screen, moved by the cursor ----
  // Each lock is a verlet chain pinned at the top: gravity, a little bending stiffness, heavy damping (wet hair: it is
  // dragged, lags, and creeps back with no overshoot or wobble), a per-frame displacement cap so a fast flick cannot snap it. The
  // lock's photo is mapped along the chain as a ribbon: thin horizontal bands, each shifted to where the chain is.
  function strand(o = {}) {
    const R = rngOf(o.seed ?? (Math.random() * 1e9));
    const H = Math.round(innerHeight * (o.len ?? (0.5 + R() * 0.14))), x0 = Math.round(innerWidth * (o.x ?? (0.3 + R() * 0.4)));
    const ov = overlay(o.z ?? 2147482000);
    const nS = clamp(Math.round(o.n ? o.n / 2.5 : 3 + Math.floor(R() * 2)), 1, 6), seg = 22;
    const wScale = clamp(innerWidth / 1280, 0.55, 1.4);
    const chains = [];
    for (let i = 0; i < nS; i++) {
      const L = H * (0.7 + R() * 0.3), dx = (i - (nS - 1) / 2) * 30 * wScale + (R() - 0.5) * 10, sl = L / seg, pts = [];
      for (let j = 0; j <= seg; j++) pts.push({ x: x0 + dx, y: -H * 0.7 + j * sl, px: x0 + dx, py: -H * 0.7 + j * sl });
      const im = img(STRAND[(i + Math.floor(R() * 3)) % STRAND.length]);
      chains.push({ pts, sl, L, dx, im, wk: (0.8 + R() * 0.25) * clamp(wScale, 0.75, 1.3), a: 0.82 + R() * 0.18, stiff: 0.08 + R() * 0.06, drag: 0.84 + R() * 0.04 });
    }
    const st = { alive: true, t0: performance.now(), fade: 1, mx: null, my: null, vx: 0, vy: 0, root: -H * 0.7 };
    const onMove = (e) => {
      if (st.mx != null) { st.vx = clamp(e.clientX - st.mx, -60, 60); st.vy = clamp(e.clientY - st.my, -60, 60); }
      st.mx = e.clientX; st.my = e.clientY; st.moved = performance.now();
    };
    addEventListener('pointermove', onMove, true);
    let last = performance.now();
    const dim = DIM[lighting()] ?? DIM.night;
    emit('breach', 'start', { what: 'strand' });
    const step = (now) => {
      if (!st.alive) return;
      const dt = clamp((now - last) / 1000, 0.001, 1 / 20); last = now;
      const t = (now - st.t0) / 1000;
      // comes down from above the screen; the chain is carried down with its root (faster than a point may move on its
      // own: without the carry the top folds back over the root)
      const root = -H * 0.7 + (H * 0.7 - 4) * (1 - Math.pow(1 - clamp(t / 2.2, 0, 1), 2.4)), carry = root - st.root; st.root = root; // (creeps down, slowing)
      if (carry) for (const ch of chains) for (const q of ch.pts) { q.y += carry; q.py += carry; }
      const g = 2200 * dt * dt, cap = 9; // gravity (px/s^2), the most any point may move in one frame
      const mouseOld = performance.now() - (st.moved || 0) > 120;
      for (const ch of chains) {
        const p = ch.pts, rr = 70 + 30 * ch.wk;
        p[0].x = x0 + ch.dx; p[0].y = st.root; p[0].px = p[0].x; p[0].py = p[0].y;
        for (let j = 1; j < p.length; j++) {
          const q = p[j], dg = Math.pow(ch.drag, dt * 60); let vx = (q.x - q.px) * dg, vy = (q.y - q.py) * dg + g;
          // the cursor: brushing through pushes the lock along with it; passing near drags a little air
          if (!mouseOld && st.mx != null) {
            const ddx = q.x - st.mx, ddy = q.y - st.my, d2 = ddx * ddx + ddy * ddy;
            if (d2 < rr * rr) { const f = (1 - Math.sqrt(d2) / rr) * (j / p.length); vx += st.vx * 0.13 * f; vy += st.vy * 0.04 * f; }
            else { const f = Math.exp(-d2 / (260 * 260)) * 0.03 * (j / p.length); vx += st.vx * f; }
          }
          const m = Math.hypot(vx, vy); if (m > cap) { vx *= cap / m; vy *= cap / m; }
          q.px = q.x; q.py = q.y; q.x += vx; q.y += vy;
        }
        // lengths (a few passes), and a gentle pull back towards hanging straight (bending stiffness)
        for (let it = 0; it < 3; it++) {
          for (let j = 1; j < p.length; j++) {
            const a = p[j - 1], b = p[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, k = (d - ch.sl) / d;
            if (j === 1) { b.x -= dx * k; b.y -= dy * k; } else { a.x += dx * k * 0.5; a.y += dy * k * 0.5; b.x -= dx * k * 0.5; b.y -= dy * k * 0.5; }
          }
          for (let j = 2; j < p.length; j++) { const a = p[j - 2], b = p[j]; const mx = (a.x + b.x) / 2; p[j - 1].x += (mx - p[j - 1].x) * ch.stiff; }
        }
      }
      st.vx *= 0.5; st.vy *= 0.5;
      const c = ov.fit(0, 0, innerWidth, innerHeight), dpr = ov.dpr(); c.clearRect(0, 0, innerWidth, innerHeight);
      for (const ch of chains) {
        if (!ready(ch.im)) continue;
        const p = ch.pts, im = ch.im, iw = im.naturalWidth, ih = im.naturalHeight, w = ch.L * (iw / ih) * ch.wk;
        c.globalAlpha = st.fade * ch.a;
        // each segment in ~3 px bands: source rows in order, dest rows snapped and shared, x following the chain
        // (a Catmull-Rom through the points, so the ribbon bends smoothly instead of kinking at every joint)
        for (let j = 0; j < p.length - 1; j++) {
          const a = p[j], b = p[j + 1];
          if (b.y < -4 && a.y < -4) continue; // still above the screen
          const q0 = p[Math.max(0, j - 1)], q3 = p[Math.min(p.length - 1, j + 2)];
          const cr = (u, k) => 0.5 * ((2 * a[k]) + (-q0[k] + b[k]) * u + (2 * q0[k] - 5 * a[k] + 4 * b[k] - q3[k]) * u * u + (-q0[k] + 3 * a[k] - 3 * b[k] + q3[k]) * u * u * u);
          const nb = clamp(Math.ceil(Math.abs(b.y - a.y) / 3), 1, 12);
          for (let m = 0; m < nb; m++) {
            const u0 = m / nb, u1 = (m + 1) / nb, yA = snap(cr(u0, 'y'), dpr), yB = snap(cr(u1, 'y'), dpr);
            if (yB <= yA) continue;
            const xm = cr((u0 + u1) / 2, 'x');
            c.drawImage(im, 0, (ih * (j + u0)) / seg, iw, ih / seg / nb, xm - w / 2, yA, w, yB - yA);
          }
        }
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-atop'; c.fillStyle = `rgba(16,11,12,${dim * 0.45})`; c.fillRect(0, 0, innerWidth, innerHeight); c.globalCompositeOperation = 'source-over';
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    const ms = o.ms ?? (20000 + R() * 6000);
    const api = {
      el: ov.cv,
      stop(fadeMs = 4000) {
        if (!st.alive || st.fading) return; st.fading = true; fadeMs = Math.max(1, fadeMs);
        const f0 = performance.now();
        const fade = () => { if (!st.alive) return; st.fade = Math.max(0, 1 - (performance.now() - f0) / fadeMs); if (st.fade <= 0) { st.alive = false; removeEventListener('pointermove', onMove, true); ov.remove(); live.delete(api); emit('breach', 'end', { what: 'strand' }); return; } requestAnimationFrame(fade); };
        requestAnimationFrame(fade);
      },
    };
    live.add(api);
    api.done = new Promise((res) => { setTimeout(() => { api.stop(o.fadeMs ?? 4000); res({ name: 'strand', done: true }); }, ms); });
    return api;
  }

  function stopAll() { for (const s of [...live]) { try { s.stop?.(0); } catch (e) { /* gone */ } } live.clear(); }
  return { fingers, hair, strand, stopAll };
}
