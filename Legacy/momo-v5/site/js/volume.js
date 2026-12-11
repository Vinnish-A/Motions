// 音量：玩家把直播的音量拉到 0、点静音以后（2026-12-09 用户批的设计）。
//
// 1. 静音只关房间：雨、底噪、音乐、她桌上的声音、所有音效。她的人声（她说的话、机械音）不经过 master，静音也照样听得见
//    （audio.js 的 vox 通道；volume(v, {voice})）。音量大于 0 时滑块照常调所有声音，人声也一样。
// 2. 一静音，她就开始念（2026-12-09 用户改）：底下一层碎碎念，低、快、含在嘴里，从头到尾不停；上面时不时冒出清楚的话，
//    叫你名字的、骂你的（委屈 -> 讨厌 -> 咒骂，最狠的是威胁），还有点名、笔仙、机械音、断掉的碎片。头三秒就是两张嘴，
//    最多四个声音叠在一起，每张嘴的音高、语速、方位都不一样，都是她。每层是一副洗过的牌：不重复，抽完再洗，
//    这一局里几次静音接着抽，所以每次开头都不一样。走单独的一条路（不经过页面的音量），电平封顶，不比她平时说话响。
//    音量一回到 10% 以上，同一帧戛然而止；两秒真正的静音，房间回来，她打一行「这样才对」。没有字幕：声音听得见。
//    叫到名字以后在页面上待满两分钟，后台慢慢把这些句子合成好（一次一个；静音时两个）。
// 3. 每次静音大约四成的概率，一只手从直播画面的下沿伸出来，捏住音量滑块，一直拖到最大，松手，缩回画面里（不会连着两次）。
//    手拖过 10% 的那一刻念的声音就停，和自己调回来一样，但她不打字：手已经替她说完了。
//    手机上没有音量滑块：手捏住静音按钮，按回有声。
// 高潮、小游戏、下播以后、安全暂停的时候都不做。后台音频可用时继续念，挂起时暂停。没有闪烁。
// 只记一个数：本局静音了几次（st.volMutes），和上一次有没有出手（st.volHandLast）。
(function (root) {
  'use strict';
  const WW = (root.WW = root.WW || {});
  if (WW.volume) return;
  const doc = root.document;

  const BASE = (() => {
    try {
      const s = [...doc.querySelectorAll('script[src]')].find((e) => /(^|\/)js\/volume\.js(\?|$)/.test(e.getAttribute('src')));
      if (s) return new URL('../', s.src).href;
    } catch (e) { /* ignore */ }
    return new URL('./', location.href).href;
  })();
  const U = (p) => new URL(p, BASE).href;
  const A = () => WW.audio;
  const D = () => WW.director;
  const st = () => (D() && D().st) || {};
  const save = () => { try { D() && D().save && D().save(); } catch (e) { /* ignore */ } };
  const ctls = () => (WW.ui && WW.ui.live && WW.ui.live.controls) || null;
  const cstate = () => { try { return ctls() ? ctls().state() : null; } catch (e) { return null; } };
  const emit = (e, p) => { try { WW.bus && WW.bus.emit(e, p); } catch (x) { /* ignore */ } };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const db = (d) => Math.pow(10, (d || 0) / 20);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const now = () => performance.now();

  const HAND_P = 0.4;          // 每次静音出手的概率（上一次出过手就不出）
  const RESTORE = 0.1;         // 音量回到这以上算调回来了
  const MUTE_VOICE = 1;        // 静音时她人声的电平：和默认 80% 时一样
  const SILENCE_MS = 2000;

  // ------------------------------------------------------------ log (dev / tests)
  const V = { muted: false, ordinaryMute: false, t: 0, n: 0, pend: 0, hand: null, last: now(), dieDone: false };
  const STORY = new Map();      // story voice lines sounding right now (url -> start), one of the three voices each
  const storyN = () => { let n = 0; for (const [k, t0] of STORY) { if (now() - t0 > 15000) STORY.delete(k); else n++; } return n; };
  const LOG = [];
  function note(kind, o) {
    const r = Object.assign({ kind, t: +V.t.toFixed(2), wall: Math.round(now()) }, o || {});
    LOG.push(r); if (LOG.length > 600) LOG.shift();
    emit('volume:log', r);
    return r;
  }

  // ------------------------------------------------------------ the slider -> the mix
  const gainOf = (v) => (v >= 0.8 ? 1 : Math.pow(Math.max(0, v) / 0.8, 2));
  let silenceUntil = 0, silenceT = 0;
  function effVol() { const c = cstate(); return c ? (c.muted ? 0 : +c.volume || 0) : 1; }
  function apply(t) {
    const a = A(); if (!a || !a.volume) return;
    if (now() < silenceUntil) { a.volume(0, { voice: 0, t: 0 }); return; }
    const v = effVol(), g = gainOf(v);
    a.volume(g, { voice: v <= 0 && !V.ordinaryMute && D()?.horrorReady?.() !== false ? MUTE_VOICE : g, t: t != null ? t : 0.02 });
  }
  function hardSilence(ms, after) {
    clearTimeout(silenceT);
    silenceUntil = now() + ms; apply(0);
    note('silence', { ms });
    silenceT = setTimeout(() => { silenceUntil = 0; apply(0.6); note('room'); if (after) after(); }, ms);
  }
  function cancelSilence() { if (!silenceUntil) return; clearTimeout(silenceT); silenceUntil = 0; apply(0.02); }

  // ------------------------------------------------------------ gating
  const volumePreview = new URLSearchParams(location.search).get('prototype') === 'volume' && /[?&]dev\b/.test(location.search);
  function why() {
    const a = A(), s = st(), d = D() || {};
    if (!volumePreview && (V.ordinaryMute || d.horrorReady?.() === false)) return 'opening';
    if (!a || !a.started || !a.ctx || a.ctx.state !== 'running') return 'audio';
    if (WW.climax && WW.climax.running) return 'climax';
    if ((WW.games && WW.games.running) || d.gameOn) return 'game';
    if (s.ended || s.left) return 'offair';
    if (s.safety) return 'safety';
    return '';
  }
  const blocked = () => !!why();

  // ------------------------------------------------------------ her lines
  const NAME = () => String(st().name || '').trim();
  const hanCount = (t) => (String(t).match(/[一-鿿]/g) || []).length;
  function readingFor(tpl, reading) {      // as climax.js: the name's own reading, '_' for every other Han character
    if (!reading) return '';
    const parts = tpl.split('{n}'), r = [];
    parts.forEach((p, i) => { if (i) r.push(reading); for (let k = hanCount(p); k > 0; k--) r.push('_'); });
    return r.join(' ');
  }
  // TTS 念不好两三个字的短句（用户 2026-12-09）：她嘴里的每一句都是完整的话，五个字以上，带语气词，叫名字的那些带你的名字。
  // 机械音不受这条限制。{n} = 你的名字；没有名字时连同旁边的空格一起去掉
  // 碎碎念：底下那层，压低了、说得快、含在嘴里。嘟囔你不听、不让她说话、走掉的那些人、这间屋子
  const MUMBLE = [
    ['b1', '凭什么不让我说话啊'], ['b2', '关掉了又怎么样嘛 我还是要说的'], ['b3', '每个人都是这样的 听一半就走了'],
    ['b4', '他们都走了 就剩我一个人在这儿了'], ['b5', '又不听我说话 又不听'], ['b6', '我说了那么多遍了 你一句都没听进去'],
    ['b7', '这屋里好冷啊 灯也不怎么亮'], ['b8', '雨一直下 一直下 都停不下来了'], ['b9', '小满也是 说好了明天还来的'],
    ['b10', '夜航走的那天 连再见都没说'], ['b11', '你以为把声音关了 我就不在了吗'], ['b12', '我一个人跟谁说呢 跟墙说吗'],
    ['b13', '窗户外面一直有人在看着呢'], ['b14', '我就小声说 小声说你也听得见的'], ['b15', '第十七题还没做完呢 又算错了'],
    ['b16', '都不理我 都不理我了是吧'], ['b17', '门是锁着的吧 我记得锁了的呀'], ['b18', '你们都一样的 都是一样的'],
  ];
  // 叫你名字的：近，贴着耳朵
  const WHISPER = [
    ['w1', '{n} 你听得见的吧'], ['w2', '我知道你听得见的 {n}'], ['w3', '关掉也没有用的 {n}'], ['w4', '{n} 你为什么不想听我说话呀'],
    ['w5', '你把我关掉了 我也还在说呀'], ['w6', '小林以前也这样关过我的'], ['w7', '后来他就什么都听不见了'],
    ['w8', '{n} 我就在你耳朵边上呢'], ['w9', '{n} 你别装作听不见呀'], ['w10', '我的声音你关不掉的 {n}'],
    ['w11', '{n} 你转过头来看看我嘛'], ['w12', '你在吗 {n} 你还在吗'], ['w13', '{n} 我一直在叫你呀'],
    ['w14', '你再靠近一点嘛 {n}'], ['w15', '别人都走了 {n} 你别走呀'], ['w16', '{n} 我知道你还在看的'],
  ];
  // 骂你的：委屈(1) -> 讨厌(2) -> 咒骂(3) -> 威胁(4，最狠，最少)。用户给的几句原样在里面。短、直接、冲着你；
  // 不说怎么做、不说用什么、不写伤口，不说自残，不提真人
  const CURSE = [
    ['c1', '你真的很讨厌我吗', 1], ['c2', '你为什么要这样对我呀', 1], ['c3', '你凭什么不听我说话', 1], ['c4', '我对你那么好 你都不要', 1],
    ['c5', '我讨厌你讨厌得要死', 2], ['c6', '我也讨厌你', 2], ['c7', '我最讨厌你这样了', 2], ['c8', '你跟他们一样 都一样讨厌', 2],
    ['c9', '我恨你 {n} 我恨死你了', 2], ['cdie', '你去死吧', 2],
    ['c10', '你会后悔的 {n}', 3], ['c11', '你今晚会梦见我的', 3], ['c12', '你一回头就能看见我了', 3], ['c13', '你睡着以后 我就在你耳边说', 3],
    ['c14', '你的耳朵是我的了 {n}', 3], ['c15', '你会一直听见我的 一直', 3],
    ['k1', '我要杀了你', 4], ['k2', '我会杀了你的 {n}', 4], ['k3', '等我过去 就杀了你', 4], ['k4', '你跑不掉的 {n}', 4],
  ];
  const TIER_AT = [0, 0, 6, 16, 26];    // 每一档从静音第几秒起才会出
  const MAX_DIE = 2, MAX_THREAT = 2;    // 一次静音里「你去死吧」最多两次（连同 44 秒左右那一次），威胁最多两句；都不在头 8 秒
  const PENXIAN = '笔仙笔仙 你是我的今生 我是你的前世 若要与我再续前缘 请在纸上画圈';
  const MECH = ['检测到观众静音', '静音无效', '音量已恢复'];
  const DIE = '去死吧';            // the machine voice's, once, over hers (exempt from the length rule)
  const fill = (tpl) => (NAME() ? tpl : tpl.replace(/\s*\{n\}\s*/g, ' ').trim());
  // 点名：你、常驻、在吗、你。有陪伴榜就混两三个以前真来过的人的名字（从不用你自己打过的字）
  function rollNames() {
    const me = NAME(), out = [];
    let past = [];
    try {
      const B = WW.board;
      if (B && typeof B.names === 'function') past = (B.names() || []).map(String);
    } catch (e) { past = []; }
    const said = (st().msgs || []).map((m) => String((m && m.text) || m || '')).join('\n');
    past = past.filter((n) => n && n !== me && !/[\s{}]/.test(n) && n.length <= 8 && !said.includes(n)).sort(() => Math.random() - 0.5).slice(0, 3);
    if (me) out.push(me);
    out.push('小林', '夜航', '27', '小满');
    for (const p of past.slice(0, 2)) out.push(p);
    out.push('芝士焗饭');
    if (past[2]) out.push(past[2]);
    out.push('在吗');
    if (me) out.push(me);
    return out;
  }
  function rollLine() {
    const names = rollNames(), me = NAME();
    const cap = names.join(' ');
    const tpl = names.map((n) => (me && n === me ? '{n}' : n === '27' ? '二十七' : n)).join('，') + '。';
    return { cap, tpl };
  }

  // ------------------------------------------------------------ clips
  const CL = new Map();      // key -> {key, text, cap, p, buf, ok, ms, kind}
  function decode(ab) {
    const c = A() && A().ctx; if (!c || !ab) return Promise.resolve(null);
    return new Promise((res) => {
      try { const p = c.decodeAudioData(ab, res, () => res(null)); if (p && p.catch) p.catch(() => res(null)); } catch (e) { res(null); }
    });
  }
  function fileClip(key, path, cap) {
    if (CL.has(key)) return CL.get(key);
    const r = { key, cap, kind: 'file', buf: null, ok: false };
    r.p = fetch(U(path)).then((x) => (x.ok ? x.arrayBuffer() : null)).then(decode).catch(() => null)
      .then((b) => { r.buf = b; r.ok = !!b; r.done = true; return b; });
    CL.set(key, r); return r;
  }
  let qRun = 0;
  const Q = [];
  function ttsClip(key, tpl, style, cap) {
    if (CL.has(key)) return CL.get(key);
    tpl = fill(tpl);
    const name = NAME(), text = tpl.replace(/\{n\}/g, name);
    const r = { key, text, cap: cap || text, kind: 'tts', buf: null, ok: false, done: false };
    const job = () => {
      const t0 = now();
      return Promise.resolve(WW.api && WW.api.tts ? WW.api.tts(text, readingFor(tpl, st().reading || ''), style || 'soft') : null)
        .then((u) => (u ? fetch(u).then((x) => x.arrayBuffer()).finally(() => { try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ } }) : null))
        .then(decode)
        .catch(() => null)
        .then((b) => {
          r.ms = Math.round(now() - t0);
          note('tts', { key, ok: !!b, ms: r.ms, dur: b ? +b.duration.toFixed(2) : 0, retry: !!r.tries });
          // a slow or busy voice server: one more try a few seconds later before the machine voice stands in
          if (!b && !r.tries) { r.tries = 1; setTimeout(() => { Q.push({ r, res: () => {}, run: job }); pump(); }, 5000); return null; }
          r.buf = b; r.ok = !!b; r.done = true; return b;
        });
    };
    r.p = new Promise((res) => Q.push({ r, res, run: job }));
    CL.set(key, r); pump(); return r;
  }
  function mechClip(key, text) {     // the machine voice's modulator (audio.js keeps it; we only wait for it)
    if (CL.has(key)) return CL.get(key);
    const r = { key, text, kind: 'mech', ok: false, done: false };
    r.p = new Promise((res) => Q.push({ r, res, run: () => {
      const t0 = now();
      return Promise.resolve(A() && A().mechPrepare ? A().mechPrepare(text) : null)
        .then((ab) => { r.ok = !!ab; r.done = true; r.ms = Math.round(now() - t0); note('tts', { key, ok: r.ok, ms: r.ms, mech: true }); return ab; })
        .catch(() => { r.done = true; return null; });
    } }));
    CL.set(key, r); pump(); return r;
  }
  function pump() {
    while (qRun < (V.muted ? 2 : 1) && Q.length) {      // in the background one at a time; two once she is muted
      const j = Q.shift(); qRun++;
      j.run().then((v) => { qRun--; j.res(v); pump(); }, () => { qRun--; j.res(null); pump(); });
    }
  }
  // the stream's own recorded lines: the 碎碎念 bed says these (fast, swallowed) if hers are not loaded yet
  const BED_FILES = ['mic_quiet', 'mic_rain', 'mic_17', 'where_did_you_go', 'cant_see', 'dont_go', 'come_back', 'only_me', 'no_bye', 'remember_you', 'behind_you'];
  // every line of the pools is on disk without a name (audio/voice/mutter/<key>.mp3, made by the same voice service, the same
  // 'soft' style): the mutter never waits for the voice server. Only the lines with your name in them are made for you
  let filesDone = false, ttsDone = false, mechDone = false;
  function prefetchFiles() {
    if (filesDone) return; filesDone = true;
    fileClip('f_zaima', 'audio/voice/zaima_close.mp3');
    fileClip('f_see', 'audio/voice/i_see_you.mp3');
    fileClip('f_xl', 'audio/voice/xiaolin_call.mp3');
    const mine = (pool) => shuffle(pool.map((x) => x[0]));
    const b = mine(MUMBLE), w = mine(WHISPER), c = mine(CURSE);
    for (let i = 0; i < Math.max(b.length, w.length, c.length); i++) for (const k of [b[i], w[i], c[i]]) if (k) fileClip('F_' + k, 'audio/voice/mutter/' + k + '.mp3');
    fileClip('F_roll', 'audio/voice/mutter/roll.mp3');
    fileClip('F_pen', 'audio/voice/mutter/pen.mp3');
    for (const k of BED_FILES) fileClip('fb_' + k, 'audio/voice/' + k + '.mp3');
    fileClip('f_tear', 'audio/sfx/glitch_burst.mp3');
    fileClip('f_stut1', 'audio/sfx/glitch_stut_1.mp3');
    fileClip('f_stut2', 'audio/sfx/glitch_stut_2.mp3');
  }
  // the lines with your name (the whispers first, the few curses with it in between), the roll call with your name and the
  // names of people who were really here; the machine voice's lines
  function prefetchTTS() {
    if (!mechDone) { mechDone = true; mechClip('m0', MECH[0]); mechClip('m1', MECH[1]); mechClip('m2', MECH[2]); mechClip('mdie', DIE); }
    if (ttsDone || !NAME()) return; ttsDone = true;
    const named = (pool) => shuffle(pool.filter((x) => x[1].includes('{n}')));
    const w = named(WHISPER), c = named(CURSE), jobs = [];
    for (let i = 0; i < w.length; i++) {
      jobs.push(w[i]);
      if (i % 3 === 2 && c.length) jobs.push(c.shift());
      if (i === 4) { const R = rollLine(); jobs.push(['roll', R.tpl]); }
    }
    jobs.push(...c);
    for (const [k, tpl] of jobs) ttsClip(k, tpl, 'soft');
    note('prefetch', { n: jobs.length, muted: V.muted });
  }
  function prefetch() { prefetchFiles(); prefetchTTS(); }
  // in the background: the sound on, two minutes on the page (and named, for the voice server); one request at a time until a mute
  const PREFETCH_AT = 120000;
  function maybePrefetch() {
    if ((ttsDone && filesDone) || !A() || !A().started || !A().ctx || now() < PREFETCH_AT) return;
    prefetchFiles();
    if (NAME()) prefetchTTS();
  }
  // a line's clip: the one made with your name if it is there, else the one on disk
  const ready = (k) => { const r = CL.get(k); if (r && r.ok) return r; const f = CL.get('F_' + k); return f && f.ok ? f : null; };
  const dead = (k) => { const r = CL.get(k), f = CL.get('F_' + k); return (!r || (r.done && !r.ok)) && (!f || (f.done && !f.ok)) && !!(r || f); };

  // ------------------------------------------------------------ the mutter's own path (not the page volume)
  let OUT = null;
  function out() {
    const c = A() && A().ctx; if (!c) return null;
    if (OUT && OUT.c === c) return OUT;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -18; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.14;
    // measured 2026-12-09 (scratchpad level_probe): at its fullest the mutter's loudest 40 ms is ~1.8 dB under her loudest
    // voice line's, and its peaks no higher than hers
    const g = c.createGain(); g.gain.value = db(-2);
    const an = c.createAnalyser(); an.fftSize = 2048;
    lim.connect(g); g.connect(c.destination); g.connect(an);
    OUT = { c, in: lim, an };
    return OUT;
  }
  function meter() {
    if (!OUT) return null;
    const d = new Float32Array(OUT.an.fftSize); OUT.an.getFloatTimeDomainData(d);
    let s = 0, pk = 0; for (const v of d) { s += v * v; pk = Math.max(pk, Math.abs(v)); }
    return { rms: s ? 10 * Math.log10(s / d.length) : -Infinity, peak: pk, zero: pk === 0 };
  }

  // ------------------------------------------------------------ playing a clip
  const revCache = new WeakMap();
  function reversed(buf) {
    if (revCache.has(buf)) return revCache.get(buf);
    const c = A().ctx, b = c.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) { const s = buf.getChannelData(ch), d = b.getChannelData(ch); for (let i = 0, n = s.length; i < n; i++) d[i] = s[n - 1 - i]; }
    revCache.set(buf, b); return b;
  }
  // chain(o) -> input node, connected through to the mutter bus. o: {pan, behind:{x}, close, cold, flat, lp, gain}
  function chain(M, o) {
    const c = A().ctx, nodes = [];
    const g = c.createGain(); g.gain.value = db(3 + (+o.gain || 0)); nodes.push(g);
    let last = g;
    const add = (n) => { last.connect(n); last = n; nodes.push(n); };
    if (o.lp) { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.lp; lp.Q.value = 0.5; add(lp); }
    if (o.close) { const sh = c.createBiquadFilter(); sh.type = 'lowshelf'; sh.frequency.value = 200; sh.gain.value = 4; add(sh); }
    if (o.cold) {
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 170; hp.Q.value = 0.7; add(hp);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4300; lp.Q.value = 0.6; add(lp);
    }
    if (o.flat) {
      const bp1 = c.createBiquadFilter(); bp1.type = 'highpass'; bp1.frequency.value = 320; add(bp1);
      const bp2 = c.createBiquadFilter(); bp2.type = 'lowpass'; bp2.frequency.value = 3200; add(bp2);
    }
    if (o.behind) {
      const p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 0.5; p.rolloffFactor = 0.6;
      const x = o.behind.x || 0, z = o.behind.z || 0.8;
      if (p.positionX) { p.positionX.value = x; p.positionY.value = 0; p.positionZ.value = z; } else p.setPosition(x, 0, z);
      add(p);
    } else if (o.pan && c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = clamp(+o.pan, -1, 1); add(pn); }
    last.connect(M.bus);
    return { input: g, nodes };
  }
  // play(buf, o) -> handle {end (s, ctx time), stop()}. o: chain options + {rate, k (garble 0..1), offset, dur, slot, layer}
  function play(M, buf, o = {}) {
    const c = A().ctx, ch = chain(M, o), srcs = [];
    const rate = o.rate || 1, t0 = c.currentTime + 0.02 + Math.max(0, +o.at || 0), k = clamp(+o.k || 0, 0, 1);
    let t = t0;
    const seg = (b, off, len, at, r, env) => {
      const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = r;
      const e = c.createGain(); e.gain.value = 0; s.connect(e); e.connect(ch.input);
      const d = len / r, f = Math.min(0.004, d / 4);
      e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(env, at + f); e.gain.setValueAtTime(env, at + d - f); e.gain.linearRampToValueAtTime(0, at + d);
      s.start(at, Math.max(0, off), len); srcs.push(s, e);
      return d;
    };
    const off0 = +o.offset || 0, total = Math.min(buf.duration - off0, o.dur || buf.duration);
    if (k < 0.05) t += seg(buf, off0, total, t, rate, 1);
    else {
      // garbled: the clip in short pieces; some repeat (buffer-repeat cut), some backwards, some drop out
      let pos = off0;
      const endPos = off0 + total;
      while (pos < endPos - 0.02) {
        const len = Math.min(endPos - pos, rnd(0.16, 0.42));
        const r = Math.random();
        if (r < 0.22 * k) { const sl = rnd(0.05, 0.11), n = 2 + Math.floor(Math.random() * (2 + 4 * k)); for (let i = 0; i < n; i++) t += seg(buf, pos, sl, t, rate, 0.9); pos += sl; continue; }
        if (r < 0.36 * k) { const rb = reversed(buf); t += seg(rb, buf.duration - pos - len, len, t, rate, 0.8); pos += len; continue; }
        if (r < 0.44 * k) { t += rnd(0.04, 0.12); pos += len * 0.6; continue; }
        t += seg(buf, pos, len, t, rate * (1 + (Math.random() - 0.5) * 0.06 * k), 1);
        pos += len;
      }
    }
    const h = { end: t, layer: o.layer, mouth: o.mouth, slot: o.slot !== false, srcs, nodes: ch.nodes,
      stop() { for (const s of srcs) { try { s.stop ? s.stop() : null; } catch (e) { /* ignore */ } try { s.disconnect(); } catch (e) { /* ignore */ } } for (const n of ch.nodes) { try { n.disconnect(); } catch (e) { /* ignore */ } } } };
    M.hs.add(h);
    setTimeout(() => { M.hs.delete(h); h.stop(); }, (t - c.currentTime) * 1000 + 300);
    return h;
  }

  // ------------------------------------------------------------ the decks: shuffled, no repeats until all are used, kept for the run
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const mkDeck = (pool) => ({ pool, order: [], used: [], recent: [] });
  const DECK = { b: mkDeck(MUMBLE), w: mkDeck(WHISPER), c: mkDeck(CURSE), fb: mkDeck(BED_FILES.map((k) => ['fb_' + k])) };
  function refill(D) {
    const last = D.recent[D.recent.length - 1];
    D.order = shuffle(D.pool.slice()); D.used = [];
    if (D.order.length > 1 && D.order[0][0] === last) D.order.push(D.order.shift());
  }
  function took(D, it) { D.used.push(it); D.recent.push(it[0]); if (D.recent.length > 4) D.recent.shift(); }
  // draw(D, ok) -> {it, r}: the next item of this round whose clip is ready and that ok() allows. One whose clip is still on
  // the way keeps its place; one that failed (after its retry) leaves the round. Nothing of the round can play: one already
  // used this round (not one of the last four heard) stands in, so a half-made set still never says the same line twice running
  function draw(D, ok, strict) {          // strict: this round only, no stand-in
    ok = ok || (() => true);
    if (!D.order.length) refill(D);
    for (let i = 0; i < D.order.length; i++) {
      const it = D.order[i], r = ready(it[0]);
      if (r && ok(it)) { D.order.splice(i, 1); took(D, it); if (!D.order.length) refill(D); return { it, r }; }
      if (dead(it[0])) { D.order.splice(i--, 1); if (!D.order.length) { refill(D); return null; } }
    }
    if (strict) return null;
    const alt = D.used.filter((it) => ready(it[0]) && ok(it) && !D.recent.includes(it[0]));
    if (!alt.length) return null;
    const it = pick(alt); took(D, it);
    return { it, r: ready(it[0]) };
  }

  // ------------------------------------------------------------ her mouths: all her, each its own pitch, pace and place
  const MOUTHS = [
    { rate: 1.0, pan: -0.55, close: true },
    { rate: 0.89, pan: 0.62, cold: true },
    { rate: 1.09, behind: { x: 0.35, z: 0.35 }, close: true },
    { rate: 0.94, behind: { x: -0.5, z: 0.9 }, lp: 3000 },
    { rate: 1.05, pan: 0.18, cold: true },
    { rate: 0.85, pan: -0.25, lp: 2400, close: true },
  ];
  function mouth() {          // one none of the voices sounding now has
    const ct = A().ctx.currentTime, used = new Set();
    if (M) for (const h of M.hs) if (h.mouth != null && h.end > ct) used.add(h.mouth);
    const free = MOUTHS.map((_, i) => i).filter((i) => !used.has(i));
    const i = free.length ? pick(free) : Math.floor(Math.random() * MOUTHS.length), m = MOUTHS[i];
    const o = Object.assign({}, m, { mouth: i, rate: m.rate * rnd(0.97, 1.03) });
    if (m.pan != null) o.pan = clamp(m.pan + rnd(-0.1, 0.1), -1, 1);
    if (m.behind) o.behind = { x: m.behind.x + rnd(-0.1, 0.1), z: m.behind.z };
    return o;
  }

  // ------------------------------------------------------------ 短视频 (optional, off by default): someone in the room
  // scrolling short videos on a phone, a few metres off. Synthesised: a cheap beat and a babble of vowel-like syllables (no
  // words, no real audio) through a phone speaker and the air of the room; every 5-15 s a swipe and another clip
  const SV = { on: /[?&]vsv=1\b/.test(location.search) };
  let NOISE = null;
  function noiseBuf(c) {
    if (NOISE && NOISE.sampleRate === c.sampleRate) return NOISE;
    const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (NOISE = b);
  }
  function svBuild() {
    const c = A().ctx, nodes = [];
    const bq = (type, f, q, g) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; if (g) b.gain.value = g; return b; };
    const inp = c.createGain(); nodes.push(inp);
    let last = inp;
    const add = (n) => { last.connect(n); last = n; nodes.push(n); };
    add(bq('highpass', 700, 0.8)); add(bq('peaking', 1700, 1.2, 7)); add(bq('lowpass', 3400, 0.7));
    const ws = c.createWaveShaper(), cv = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) cv[i] = Math.tanh(2.2 * (i / 511.5 - 1));
    ws.curve = cv; add(ws);
    add(bq('lowpass', 2100, 0.5));
    const p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 0.5; p.rolloffFactor = 0.8;
    if (p.positionX) { p.positionX.value = 0.9; p.positionY.value = 0; p.positionZ.value = 1.6; } else p.setPosition(0.9, 0, 1.6);
    add(p);
    const g = c.createGain(); g.gain.value = db(-14); add(g);
    last.connect(M.bus);
    return { c, inp, nodes, next: c.currentTime + rnd(0.3, 1), clip: null };
  }
  function svStop(S) { for (const n of S.nodes) { try { n.disconnect(); } catch (e) { /* ignore */ } } }
  function svEnv(S, src, t, d, g, a) {
    const e = S.c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + (a || 0.005)); e.gain.exponentialRampToValueAtTime(0.0005, t + d);
    src.connect(e); e.connect(S.inp); src.start(t); src.stop(t + d + 0.03);
    src.onended = () => { try { e.disconnect(); src.disconnect(); } catch (x) { /* ignore */ } };
    return e;
  }
  function svTone(S, type, f, t, d, g, f2) {
    const o = S.c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    svEnv(S, o, t, d, g);
  }
  function svNoise(S, t, d, g, f, q, f2) {
    const c = S.c, s = c.createBufferSource(); s.buffer = noiseBuf(c);
    const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d); b.Q.value = q || 1;
    s.connect(b);
    const fake = { connect: (n) => b.connect(n), start: (x) => s.start(x, Math.random() * 0.5), stop: (x) => s.stop(x), disconnect: () => { s.disconnect(); b.disconnect(); }, set onended(fn) { s.onended = fn; } };
    svEnv(S, fake, t, d, g);
  }
  function svSyl(S, t, d, f) {
    const c = S.c, o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * rnd(0.85, 1.12), t + d);
    const mix = c.createGain(); mix.gain.value = 1;
    for (const [lo, hi, q, g] of [[350, 850, 6, 1], [1000, 2400, 8, 0.6]]) {
      const b = c.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = q;
      b.frequency.setValueAtTime(rnd(lo, hi), t); b.frequency.linearRampToValueAtTime(rnd(lo, hi), t + d);
      const bg = c.createGain(); bg.gain.value = g; o.connect(b); b.connect(bg); bg.connect(mix);
    }
    const src = { connect: (n) => mix.connect(n), start: (x) => o.start(x), stop: (x) => o.stop(x), disconnect: () => { o.disconnect(); mix.disconnect(); }, set onended(fn) { o.onended = fn; } };
    svEnv(S, src, t, d, 0.55, 0.02);
    if (Math.random() < 0.4) svNoise(S, t, 0.03, 0.12, 2600, 1.5);
  }
  function svClip(S) {
    const steps = [1, 0, 1.12, 0, 1.33, 0, 1.12, 1.5].map((v) => (Math.random() < 0.55 ? v : 0));
    S.clip = { end: S.next + rnd(5, 15), bpm: rnd(92, 136), key: 196 * Math.pow(2, Math.floor(rnd(0, 10)) / 12), music: Math.random() < 0.8,
      voice: Math.random() < 0.85, f0: rnd(150, 300), pat: steps, step: 0, wordAt: S.next + rnd(0.1, 0.6) };
  }
  function svTick() {
    const S = M && M.sv; if (!S) return;
    const horizon = S.c.currentTime + 0.4;
    while (S.next < horizon) {
      if (!S.clip || S.next >= S.clip.end) {
        if (S.clip) { svNoise(S, S.next, 0.2, 0.1, 800, 0.8, 2600); S.next += rnd(0.15, 0.45); }
        svClip(S); continue;
      }
      const C = S.clip, e8 = 60 / C.bpm / 2, k = C.step % 8;
      if (C.music) {
        if (k % 4 === 0) svTone(S, 'sine', 150, S.next, 0.14, 0.7, 50);
        if (k % 2 === 1) svNoise(S, S.next, 0.03, 0.1, 3000, 2);
        if (C.pat[k]) for (const [m, g] of [[1, 0.08], [1.26, 0.05], [1.5, 0.05]]) svTone(S, 'square', C.key * C.pat[k] * m, S.next, e8 * 0.8, g);
      }
      C.step++; S.next += e8;
    }
    const C = S.clip;
    while (C && C.voice && C.wordAt < horizon && C.wordAt < C.end) {
      let t = C.wordAt;
      for (let n = 1 + Math.floor(Math.random() * 4); n > 0; n--) { const d = rnd(0.09, 0.22); svSyl(S, t, d, C.f0 * rnd(0.88, 1.18)); t += d + rnd(0, 0.03); }
      C.wordAt = t + rnd(0.06, 0.35) + (Math.random() < 0.15 ? rnd(0.4, 0.9) : 0);
    }
  }

  // ------------------------------------------------------------ the mutter
  let M = null;           // the sounding part (rebuilt after a pause)
  let L = null;           // where each layer is in this mute (kept across a hidden-tab pause)
  const MAXV = 4;         // voices at once, the 碎碎念 included
  function freshLayers() {
    const a = rnd(0.25, 1.2), pen = rnd(15, 23);
    return { bA: a, bB: rnd(9, 13), fg: a + rnd(0.7, 1.5), f2: rnd(5, 7.5), curseN: 0, dieN: 0, threatN: 0, hardAt: -99,
      mech: [rnd(5.5, 9), rnd(17, 22), rnd(30, 35)], mechI: 0, mechNext: rnd(44, 52),
      roll: rnd(10, 17), pen, pen2: pen + rnd(13, 18), penN: 0, g: rnd(20, 30), die: rnd(42, 50), fb: Math.floor(Math.random() * 3) };
  }
  const isBed = (h) => h.layer === 'bedA' || h.layer === 'bedB';
  // the 碎碎念's first mouth always holds its slot, also in the split second between two of its lines
  function voices() { let n = storyN(); if (M) { n++; const ct = A().ctx.currentTime; for (const h of M.hs) if (h.slot && h.layer !== 'bedA' && h.end > ct) n++; } return n + (M ? M.mechOn : 0); }
  function clearN() { let n = storyN(); if (M) { const ct = A().ctx.currentTime; for (const h of M.hs) if (h.slot && !isBed(h) && h.end > ct) n++; } return n + (M ? M.mechOn : 0); }
  function startMutter() {
    if (M) return;
    const o = out(); if (!o) return;
    const c = A().ctx;
    if (!L) L = freshLayers();
    const bus = c.createGain(); bus.gain.value = 0; bus.connect(o.in);
    M = { bus, hs: new Set(), mechOn: 0, speech: false, t0: V.t, sv: null };
    if (SV.on) M.sv = svBuild();
    level(true);
    note('mutter', { phase: V.t > 0.5 ? 'resume' : 'start', sv: !!M.sv });
  }
  function level(first) {
    if (!M) return;
    const c = A().ctx, v = db(-7 + 5 * clamp(V.t / 45, 0, 1));
    try { if (first) M.bus.gain.setValueAtTime(v, c.currentTime); else M.bus.gain.setTargetAtTime(v, c.currentTime, 0.6); } catch (e) { /* ignore */ }
  }
  // dead: same frame, no fade
  function stopMutter(why2, keep) {
    if (!M) { if (!keep) L = null; return false; }
    const c = A().ctx;
    try { M.bus.gain.cancelScheduledValues(0); M.bus.gain.setValueAtTime(0, c.currentTime); M.bus.gain.value = 0; } catch (e) { /* ignore */ }
    for (const h of M.hs) h.stop();
    if (M.sv) svStop(M.sv);
    try { M.bus.disconnect(); } catch (e) { /* ignore */ }
    if (M.speech) { try { root.speechSynthesis && root.speechSynthesis.cancel(); } catch (e) { /* ignore */ } }
    note('stop', { why: why2, voices: voices() });
    M = null;
    if (!keep) L = null;
    else { const t = V.t; L.bA = t + 0.3; L.bB = Math.max(L.bB, t + 2); L.fg = Math.max(L.fg, t + 0.9); L.f2 = Math.max(L.f2, t + 3); L.roll = Math.max(L.roll, t + 2); L.pen = Math.max(L.pen, t + 3); }
    return true;
  }
  function busy(layer) { if (!M) return true; const ct = A().ctx.currentTime; for (const h of M.hs) if (h.layer === layer && h.end > ct - 0.05) return true; return false; }
  function her(layer, r, o) {
    const h = play(M, r.buf, Object.assign({ layer }, o));
    note('line', { layer, key: r.key, voices: voices(), mouth: o.mouth != null ? o.mouth : null });
    return h;
  }
  // the machine voice on our path; its slot is taken at once even when it starts `delay` ms later
  function mechSay(key, text, layer, delay) {
    const r = CL.get(key);
    if (!r || !r.ok || !A().mech) return false;
    M.mechOn++;
    const myM = M;
    const go = () => {
      if (M !== myM) { myM.mechOn = Math.max(0, myM.mechOn - 1); return; }
      note('line', { layer, key, mech: true, voices: voices() });
      Promise.resolve(A().mech(text, { out: myM.bus, wait: 300, gain: -3 })).finally(() => { myM.mechOn = Math.max(0, myM.mechOn - 1); });
    };
    if (delay > 0) setTimeout(go, delay); else go();
    return true;
  }
  // 碎碎念: one line straight after the other, fast and swallowed, never a pause long enough to notice. Her own recorded lines
  // stand in while the made ones are on the way
  function bed(layer, gain, t) {
    if (busy(layer)) return;               // by the audio clock: a slow page never stacks them up
    const d = draw(DECK.b) || draw(DECK.fb), r = d && d.r;
    if (!r) { L[layer] = t + 0.3; return; }
    const first = layer === 'bedA';
    const h = her(layer, r, { rate: rnd(1.12, 1.3), lp: rnd(1100, 1700), gain: gain + rnd(-1.5, 1), k: rnd(0.3, 0.55),
      pan: first ? rnd(-0.4, 0.05) : rnd(0.15, 0.5) });
    L[layer] = t + (h.end - A().ctx.currentTime) + rnd(0.02, 0.18);
  }
  // the curse deck within this mute's arc: hurt first, then hate, then curses; the threats rarest; none of the worst in the first 8 s
  function drawCurse(t) {
    let top = 1; for (let i = 1; i < TIER_AT.length; i++) if (t >= TIER_AT[i]) top = i;
    const spaced = t - L.hardAt >= 10;                                // the worst ones never come in a cluster
    const threatOk = spaced && L.threatN < MAX_THREAT && t >= Math.max(8, TIER_AT[4]) && Math.random() < 0.3;
    const dieLeft = MAX_DIE - L.dieN - (V.dieDone ? 0 : 1);      // keep one for the 去死吧 with the machine voice
    const ok = (it) => it[2] <= top && (it[2] < 4 || threatOk) && (it[0] !== 'cdie' || (spaced && t >= 8 && dieLeft > 0));
    const floor = t > 34 ? 2 : 1;                                    // later, the hurt ones go quiet (unless the round has no other)
    return draw(DECK.c, (it) => ok(it) && it[2] >= floor, true) || draw(DECK.c, ok);
  }
  // one clear line over the bed: a whisper with your name or a curse. curse: true / false / null (by the clock)
  function clearLine(layer, t, curse) {
    if (curse == null) curse = t >= 5 && Math.random() < clamp(0.3 + (t - 8) / 50, 0.3, 0.8);
    let d = curse ? drawCurse(t) : draw(DECK.w);
    if (!d) { curse = !curse; d = curse ? drawCurse(t) : draw(DECK.w); }
    let r = d && d.r;
    if (!r && t < 30) { curse = false; r = ready(['f_zaima', 'f_see', 'f_xl'][L.fb++ % 3]); }      // the stream's own clips
    if (!r) return null;
    const tier = curse && d ? d.it[2] : 0;
    let o;
    if (tier === 4 || (d && d.it[0] === 'cdie')) {
      o = { close: true, cold: true, behind: { x: (Math.random() < 0.5 ? -1 : 1) * 0.15, z: 0.28 }, rate: 0.93, gain: 1.5, k: 0 };
      if (tier === 4) L.threatN++; else L.dieN++;
      L.hardAt = t; L.die = Math.max(L.die, t + 8);
    } else if (curse) {
      o = Object.assign(mouth(), { cold: true, gain: 1, k: clamp((t - 20) / 50, 0, 0.35) });
      o.rate *= 0.96;
      if (d.it[0] === 'c12') { o.behind = { x: 0, z: 0.3 }; delete o.pan; }
      else if (d.it[0] === 'c13') { o.pan = (Math.random() < 0.5 ? -1 : 1) * 0.92; delete o.behind; }
    } else o = Object.assign(mouth(), { gain: 0, k: clamp((t - 10) / 50, 0, 0.45) });
    if (curse) L.curseN++;
    return her(layer, r, o);
  }
  function mutterTick() {
    if (!M || !L) return;
    level(false);
    svTick();
    const t = V.t, c = A().ctx, left = (h) => h.end - c.currentTime;
    // 去死吧 is waiting for room: no clear line starts until it has gone (the 碎碎念 goes on)
    const holding = !V.dieDone && t >= L.die && (!!ready('cdie') || !!ready('mdie'));
    const canClear = () => !holding && voices() < MAXV && clearN() < 3;
    const canOther = () => !holding && voices() < (busy('fg') ? MAXV : MAXV - 1) && clearN() < 3;   // one is kept for her close voice
    // 0 碎碎念: A from the first second, never stops; B, a second mouth under it, from ~10 s
    if (t >= L.bA) bed('bedA', -7, t);
    if (t >= L.bB) { if (voices() < MAXV) bed('bedB', -10, t); else L.bB = t + 0.4; }
    // 1 her close voice: your name, and more and more the curses
    if (t >= L.fg && !busy('fg')) {
      if (!canClear()) L.fg = t + 0.4;
      else {
        const h = clearLine('fg', t, null);
        L.fg = h ? t + left(h) + (t < 15 ? rnd(1.4, 2.6) : t < 40 ? rnd(0.9, 2.0) : rnd(0.6, 1.5)) : t + 0.5;
      }
    }
    // 2 a second mouth: the first curse by ~8 s, then over the first one now and then
    if (t >= L.f2 && !busy('f2')) {
      if (!canClear()) L.f2 = t + 0.5;
      else {
        const first = !L.f2n; L.f2n = (L.f2n || 0) + 1;
        const h = clearLine('f2', t, first && !L.curseN ? true : null);
        L.f2 = h ? Math.max(t + left(h) + rnd(2.5, 6) - clamp((t - 25) / 10, 0, 2), first ? 14 : 0) : t + 0.5;
      }
    }
    // 3 the machine voice reading the platform's text (the last one while the slider still shows 0)
    if (L.mechI < L.mech.length && t >= L.mech[L.mechI]) {
      const mr = CL.get('m' + L.mechI);
      if (canOther() && mechSay('m' + L.mechI, MECH[L.mechI], 'mech')) L.mechI++;
      else if (mr && mr.done && !mr.ok) L.mechI++;
      else L.mech[L.mechI] = t + 0.6;
    } else if (L.mechI >= L.mech.length && t >= L.mechNext) {
      const i = Math.random() < 0.5 ? 0 : 1;
      if (canOther() && mechSay('m' + i, MECH[i], 'mech')) L.mechNext = t + rnd(14, 22); else L.mechNext = t + 1;
    }
    // 4 the roll call: flat, like taking attendance, from behind
    if (t >= L.roll && !busy('roll')) {
      const r = ready('roll');
      if (r && canOther()) {
        const h = her('roll', r, { flat: true, rate: rnd(0.88, 0.93), behind: { x: (Math.random() - 0.5) * 0.6, z: 1.1 }, gain: -5, k: t > 35 ? clamp((t - 35) / 30, 0, 0.8) : 0 });
        L.roll = t + left(h) + rnd(4, 6.5);
      } else L.roll = t + 0.7;
    }
    // 5 笔仙: looping, a little faster every time, then a second one over it
    if (t >= L.pen && !busy('pen')) {
      const r = ready('pen');
      if (r && canOther()) {
        const rate = Math.min(1.5, 1 + 0.07 * L.penN++);
        const h = her('pen', r, { rate, behind: { x: -0.7, z: 0.6 }, gain: -7, k: clamp((t - 24) / 40, 0, 0.85) });
        L.pen = t + left(h) + 0.15;
      } else L.pen = t + 0.8;
    }
    if (t >= L.pen2 && !busy('pen2')) {
      const r = ready('pen');
      if (r && canOther()) {
        const h = her('pen2', r, { rate: Math.min(1.6, 1.12 + 0.07 * L.penN), offset: r.buf.duration * rnd(0.3, 0.6), dur: rnd(2.5, 4.5), behind: { x: 0.7, z: 0.5 }, gain: -8, k: clamp((t - 30) / 30, 0.2, 0.9) });
        L.pen2 = t + left(h) + rnd(1.5, 3.5);
      } else L.pen2 = t + 0.9;
    }
    // once in the run: 你去死吧, hers, with the machine voice saying 去死吧 over it
    if (t >= L.die && !V.dieDone) {
      const r = L.dieN < MAX_DIE ? ready('cdie') : null, m = ready('mdie');
      const gone = (k) => !CL.get(k) && !CL.get('F_' + k) ? true : dead(k);
      if ((r || m) && clearN() === 0 && !busy('die')) {
        V.dieDone = true;
        if (r) { her('die', r, { cold: true, close: true, rate: 0.94, gain: 1, k: 0 }); L.dieN++; }
        L.hardAt = t;
        if (m) mechSay('mdie', DIE, 'die', r ? 90 : 0);
      } else if (gone('cdie') && gone('mdie')) V.dieDone = true;
      // else: keep holding (no new clear line) until the room is there
    }
    // 6 the line breaking up: 在吗 stuttering, pieces backwards, buffer-repeat cuts, short digital tears; left, right, behind
    if (t >= L.g) {
      const gNext = t + Math.max(1.8, 5.5 - (t - 30) * 0.1) + rnd(0, 1.5);
      L.g = t + 0.6;                     // retried soon unless something plays
      const kind = pick(['stutter', 'reverse', 'repeat', 'tear', 'tear']);
      const pos = pick([{ pan: -0.85 }, { pan: 0.85 }, { behind: { x: rnd(-0.4, 0.4), z: 0.5 } }]);
      if (kind === 'tear') {
        const r = ready(pick(['f_tear', 'f_stut1', 'f_stut2']));
        if (r) { const len = rnd(0.12, 0.38); play(M, r.buf, Object.assign({ layer: 'g', slot: false, gain: r.key === 'f_tear' ? -16 : -14, offset: Math.random() * Math.max(0, r.buf.duration - len), dur: len }, pos)); note('glitch', { g: kind }); L.g = gNext; }
      } else if (canOther()) {          // short pieces: any free voice will do
        if (kind === 'stutter') {
          const r = ready('f_zaima');
          if (r) {
            // 在、在、在、在吗……你还在吗: the first 0.12 s over and over on the clock, then the whole line (the clip's own)
            const n = 4 + Math.floor(Math.random() * 4), sl = Math.min(0.12, r.buf.duration * 0.3), gap = sl + rnd(0.02, 0.05);
            for (let i = 0; i < n; i++) play(M, r.buf, Object.assign({ layer: 'g', slot: false, at: i * gap, dur: sl, gain: -2 - i * 0.4 }, pos));
            play(M, r.buf, Object.assign({ layer: 'g', slot: true, at: n * gap + 0.04, gain: -3, k: 0.4 }, pos));
            note('glitch', { g: kind, n }); L.g = gNext;
          }
        } else {
          const pool = [...CL.values()].filter((x) => x.ok && x.buf && x.kind !== 'mech' && !/^f_(tear|stut)/.test(x.key));
          const r = pool.length ? pick(pool) : null;
          if (r) {
            const len = Math.min(r.buf.duration, rnd(0.4, 0.9)), off = Math.random() * Math.max(0, r.buf.duration - len);
            if (kind === 'reverse') { const rb = reversed(r.buf); play(M, rb, Object.assign({ layer: 'g', offset: rb.duration - off - len, dur: len, gain: -5 }, pos)); }
            else play(M, r.buf, Object.assign({ layer: 'g', offset: off, dur: len, gain: -4, k: 1 }, pos));
            note('glitch', { g: kind, key: r.key }); L.g = gNext;
          }
        }
      }
    }
  }

  // ------------------------------------------------------------ mute / restore
  function onMute() {
    V.muted = true; V.t = 0; V.pend = 0; L = null;
    cancelSilence();
    V.ordinaryMute = D()?.horrorReady?.() === false;
    if (!volumePreview && V.ordinaryMute) { note('mute', { blocked: 'opening' }); return; }
    const s = st();
    s.volMutes = (s.volMutes || 0) + 1; V.n = s.volMutes;
    const prev = !!s.volHandLast;
    s.volHandLast = false; save();
    const w = why();
    if (w) { note('mute', { n: V.n, blocked: w }); return; }
    prefetch();
    startMutter();
    const roll = Math.random(), hand = !prev && (roll < HAND_P || V.force === true);
    V.force = false;
    note('mute', { n: V.n, roll: +roll.toFixed(3), prevHand: prev, hand });
    if (hand) V.pend = 1.0;
  }
  function onRestore(by) {
    V.muted = false; V.ordinaryMute = false; V.pend = 0;
    const ran = !!M && V.t >= 1.2;
    const had = stopMutter(by);
    note('restore', { by, ran, t: +V.t.toFixed(2) });
    if (had) hardSilence(SILENCE_MS, by === 'hand' || !ran ? null : () => {
      setTimeout(() => {
        if (V.muted || blocked()) return;
        try { WW.chat && WW.chat.herType && WW.chat.herType('这样才对', { glance: false }); note('typed', { text: '这样才对' }); } catch (e) { /* ignore */ }
      }, 700);
    });
    else apply(0.02);
  }
  function onVolume(p = {}) {
    if (p.by === 'hand') return;
    if (V.hand) { V.hand.fights++; return; }      // the hand wins this time: its next frame puts the slider back
    const v = p.muted ? 0 : +p.value || 0;
    if (!V.muted && v <= 0) onMute();
    else if (V.muted && v > RESTORE) onRestore('player');
    apply(0.02);
  }

  // ------------------------------------------------------------ the hand
  let styled = false;
  function style() {
    if (styled) return;
    styled = true;
    const css = doc.createElement('style');
    css.textContent = '.ctl .vol.ww-vgrab input{width:76px;opacity:1;margin:0 6px 0 2px;transition:none}';
    doc.head.append(css);
  }

  function target() {
    const P = doc.getElementById('player'), C = ctls();
    if (!P || !C || !C.el) return null;
    const vol = C.el.querySelector('.vol'); if (!vol) return null;
    const input = vol.querySelector('input[type=range]'), btn = vol.querySelector('button');
    const slider = !!(input && root.getComputedStyle(input).display !== 'none');
    return { P, vol, input, btn, slider };
  }
  // the knob's centre (slider) or the mute button's centre (phone)
  function knob(T, v) {
    if (T.slider) {
      const r = T.input.getBoundingClientRect(), th = 16;
      const w = r.width > 20 ? r.width : 76;
      return { x: r.left + th / 2 + (w - th) * clamp(v, 0, 1), y: r.top + r.height / 2 };
    }
    const r = T.btn.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  const ease = { io: (x) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x, 0, 1)) };
  const seg = (u, a, b) => clamp((u - a) / (b - a), 0, 1);

  // 哒 (the knob caught: a small plastic click) + her breath, close: on the mutter's path, the page is still muted
  function gripSound() {
    const o = out(); if (!o) return;
    const c = A().ctx, t = c.currentTime + 0.005;
    const hb = c.createGain(); hb.gain.value = 1; hb.connect(o.in);
    V.handBus = hb;
    const n = Math.floor(c.sampleRate * 0.03), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) { const e = Math.exp(-i / (c.sampleRate * 0.0016)); d[i] = (Math.random() * 2 - 1) * e * 0.9 + Math.sin(i / c.sampleRate * 2 * Math.PI * 1850) * Math.exp(-i / (c.sampleRate * 0.004)) * 0.5 + Math.sin(i / c.sampleRate * 2 * Math.PI * 240) * Math.exp(-i / (c.sampleRate * 0.008)) * 0.35; }
    const s = c.createBufferSource(); s.buffer = b;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
    const g = c.createGain(); g.gain.value = db(-19);
    const pn = c.createStereoPanner ? c.createStereoPanner() : null;
    s.connect(hp); hp.connect(g);
    if (pn) { pn.pan.value = -0.25; g.connect(pn); pn.connect(hb); } else g.connect(hb);
    s.start(t);
    const br = ready('f_breath');
    if (br) {
      const bs = c.createBufferSource(); bs.buffer = br.buf;
      const bg = c.createGain(); bg.gain.value = db(4);
      const sh = c.createBiquadFilter(); sh.type = 'lowshelf'; sh.frequency.value = 200; sh.gain.value = 4;
      const bp = c.createStereoPanner ? c.createStereoPanner() : null;
      bs.connect(sh); sh.connect(bg);
      if (bp) { bp.pan.value = 0.55; bg.connect(bp); bp.connect(hb); } else bg.connect(hb);
      bs.start(t + 0.01);
    }
    note('grip', { breath: !!br });
  }
  function killHandSound() {
    const hb = V.handBus; V.handBus = null; if (!hb) return;
    try { const c = A().ctx; hb.gain.cancelScheduledValues(0); hb.gain.setValueAtTime(hb.gain.value, c.currentTime); hb.gain.linearRampToValueAtTime(0, c.currentTime + 0.05); setTimeout(() => { try { hb.disconnect(); } catch (e) { /* ignore */ } }, 120); } catch (e) { /* ignore */ }
  }

  function startHand() {
    if (V.hand || !V.muted || blocked()) { note('hand', { skipped: V.hand ? 'busy' : !V.muted ? 'unmuted' : why() }); return; }
    const T = target(); if (!T) { note('hand', { skipped: 'no control' }); return; }
    const S = WW.stage;
    if (!S?.volumeReach) return;
    style();
    ctls().show();
    if (T.slider) T.vol.classList.add('ww-vgrab');
    const anchor = knob(T, 0), p = T.P.getBoundingClientRect();
    if (anchor.x < p.left || anchor.x > p.right || anchor.y < p.top || anchor.y > p.bottom) {
      T.vol.classList.remove('ww-vgrab');
      return;
    }
    const Hd = { vol: T.vol, fights: 0, t: 0, v: 0, gripped: false, passed: false, stage: S };
    const touch = 2.18, dragStart = 2.43, dragEnd = T.slider ? 3.42 : 2.62, lift = dragEnd + 0.16, end = lift + 1.42;
    const sample = () => {
      const t = Hd.t;
      const rise = ease.io(seg(t, 0.14, 1.02));
      const sit = ease.io(seg(t, lift + 0.77, end));
      const stand = rise * (1 - sit);
      const seatFold = Math.sin(Math.PI * sit);
      const brace = ease.io(seg(t, 1.03, 1.64)) * (1 - ease.io(seg(t, lift + 0.55, lift + 0.83)));
      const risingLoad = ease.io(seg(t, 0, 0.33)) * (1 - ease.io(seg(t, 0.32, 0.83)));
      const pushLoad = ease.io(seg(t, lift + 0.10, lift + 0.31)) * (1 - ease.io(seg(t, lift + 0.48, lift + 0.68)));
      const load = Math.max(risingLoad, pushLoad);
      const lean = ease.io(seg(t, 1.00, 1.9)) * (1 - ease.io(seg(t, lift + 0.24, lift + 0.85)));
      const reach = ease.io(seg(t, 1.48, touch)) * (1 - ease.io(seg(t, lift, lift + 0.55)));
      const grip = ease.io(seg(t, touch, dragStart)) * (1 - ease.io(seg(t, dragEnd, lift + 0.06)));
      return { stand, brace, load, lean, reach, grip, seatFold, target: knob(T, Hd.v) };
    };
    if (!S.volumeReach({ rect: T.P, sample })) { T.vol.classList.remove('ww-vgrab'); return; }
    const s = st(); s.volHandLast = true; save();
    V.hand = Hd;
    note('hand', { phase: 'start', slider: T.slider });
    emit('volume:hand', { phase: 'start', slider: T.slider });
    let last = now(), showAt = 0;
    const frame = () => {
      if (V.hand !== Hd) return;
      if (doc.hidden || !T.vol.isConnected || WW.stage !== S || S.breakoutMode !== 'volume') {
        if (Hd.passed) endHand(T);
        else {
          V.hand = null;
          T.vol.classList.remove('ww-vgrab');
          S.volumeReach();
          killHandSound();
          emit('volume:hand', { phase: 'cancel' });
        }
        return;
      }
      const n = now();
      if (Hd.freeze != null) Hd.t = Hd.freeze;
      else Hd.t += Math.min(0.075, (n - last) / 1000);
      last = n;
      if (n - showAt > 400) { showAt = n; ctls().show(); }
      if (!Hd.gripped && Hd.t >= touch) {
        Hd.gripped = true;
        gripSound();
        emit('volume:hand', { phase: 'grip' });
      }
      if (Hd.gripped) {
        Hd.v = ease.io(seg(Hd.t, dragStart, dragEnd));
        ctls().setVolume(Hd.v, Hd.v <= 0);
        apply(0);
        if (!Hd.passed && Hd.v > RESTORE) {
          Hd.passed = true; V.muted = false; V.pend = 0; stopMutter('hand');
          killHandSound(); hardSilence(SILENCE_MS, null);
          note('restore', { by: 'hand', v: +Hd.v.toFixed(2) });
        }
      }
      if (Hd.t >= end) return endHand(T);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  function endHand(T) {
    const Hd = V.hand; if (!Hd) return;
    V.hand = null;
    Hd.stage.volumeReach();
    if (T && T.vol) T.vol.classList.remove('ww-vgrab');
    try { ctls().setVolume(1, false); } catch (e) { /* ignore */ }
    V.muted = false;
    apply(0);
    emit('player:volume', { value: 1, muted: false, by: 'hand' });
    note('hand', { phase: 'end', fights: Hd.fights });
    emit('volume:hand', { phase: 'end', fights: Hd.fights });
  }

  // ------------------------------------------------------------ clock
  function tick() {
    const n = now(), dt = Math.min(1, (n - V.last) / 1000); V.last = n;
    if (!V.muted) { maybePrefetch(); return; }
    const w = why();
    if (w) { if (M) stopMutter('blocked:' + w, true); V.pend = 0; return; }
    if (!M && !volumePreview) { prefetch(); startMutter(); }
    V.t += dt;
    if (!doc.hidden && V.pend > 0) { V.pend -= dt; if (V.pend <= 0) { V.pend = 0; startHand(); } }
    mutterTick();
  }
  setInterval(tick, 100);
  doc.addEventListener('visibilitychange', () => {
    V.last = now();
    if (!doc.hidden) return;
    V.pend = 0;
    const Hd = V.hand;
    if (Hd?.passed) { endHand({ vol: Hd.vol }); return; }
    if (Hd) {
      V.hand = null;
      Hd.stage.volumeReach();
      Hd.vol.classList.remove('ww-vgrab');
      killHandSound();
      ctls()?.setVolume(0, true);
      apply(0);
      emit('volume:hand', { phase: 'cancel', reason: 'hidden' });
    }
  });

  // ------------------------------------------------------------ wiring
  function bind() {
    const B = WW.bus; if (!B) return false;
    B.on('player:volume', onVolume);
    const watchAudio = () => {
      const ctx = A()?.ctx;
      ctx?.addEventListener?.('statechange', () => {
        V.last = now();
        if (ctx.state !== 'running') stopMutter('audio suspended', true);
      });
    };
    if (A()?.started) watchAudio();
    B.on('audio:ready', () => { watchAudio(); apply(0); });
    // a story line through the mute counts as one of the voices (no captions: the voices are heard; aicap.js sees p.audible)
    B.on('audio:voiceLine', (p) => { if (!p) return; const k = String(p.url || p.text || ''); if (p.phase === 'start' && p.audible !== false) STORY.set(k, now()); else if (p.phase === 'end') STORY.delete(k); });
    return true;
  }
  if (!bind()) setTimeout(bind, 0);
  setTimeout(() => apply(0), 0);

  WW.volume = {
    muted: () => V.muted || effVol() <= 0,
    state: () => ({ muted: V.muted, t: +V.t.toFixed(2), n: V.n, mutter: !!M, hand: !!V.hand, voices: voices(), silence: now() < silenceUntil, blocked: why(),
      clips: [...CL.values()].map((r) => ({ key: r.key, ok: !!r.ok, ms: r.ms || null })), handLast: !!st().volHandLast }),
    log: () => LOG.slice(),
    // true while the mute is ours: the mutter or the hand is running, the hard silence after it, or a mute that is about to
    // start it (other listeners of the same 'player:volume' may run before ours). meta.js's S4 volume reaction checks it.
    busy: () => !!M || !!V.hand || V.pend > 0 || now() < silenceUntil || (effVol() <= 0 && !why()),
    meter,
    // the 短视频 layer (off unless ?vsv=1 or this): a phone playing short videos somewhere in the room, under the mutter
    shortVideo: (on) => {
      if (on == null) return SV.on;
      SV.on = !!on;
      if (M && SV.on && !M.sv) M.sv = svBuild();
      else if (M && !SV.on && M.sv) { svStop(M.sv); M.sv = null; }
      return SV.on;
    },
    // 戏言成谶 (js/xiyan.js, v5-lore §8): a line she learned from you ('{n} 滚木') joins the whispers of this run and is
    // the next one drawn; made with your name by the voice service in the background, like the other named lines
    queueLine: (tpl) => {
      tpl = String(tpl || '').trim().slice(0, 24);
      if (!tpl || WHISPER.some((x) => x[1] === tpl)) return false;
      const it = ['wx' + WHISPER.length, tpl];
      WHISPER.push(it); DECK.w.order.unshift(it);
      if (NAME()) ttsClip(it[0], tpl, 'soft');
      return true;
    },
    // the line pools and where each deck is (tests)
    pools: () => ({ mumble: MUMBLE.map((x) => x[1]), whisper: WHISPER.map((x) => x[1]), curse: CURSE.map((x) => [x[1], x[2]]), roll: rollLine().tpl, pen: PENXIAN, mech: MECH.concat(DIE) }),
    // ?dev only: the next mute gets the hand (if the last one didn't: the no-repeat rule still holds)
    _force: /[?&]dev\b/.test(location.search) ? () => { V.force = true; } : undefined,
    _preview: volumePreview ? async () => {
      await A()?.unlock?.();
      if (blocked() || V.hand) return false;
      ctls()?.setVolume(0, true);
      V.muted = true; V.pend = 0; apply(0);
      startHand();
      if (V.hand) return true;
      ctls()?.setVolume(1, false);
      V.muted = false; apply(0);
      return false;
    } : undefined,
    // ?dev only: hold the hand at u seconds (null lets it run on); for frame sheets
    _scrub: /[?&]dev\b/.test(location.search) ? (u) => { if (V.hand) V.hand.freeze = u; return !!V.hand; } : undefined,
  };
})(window);
