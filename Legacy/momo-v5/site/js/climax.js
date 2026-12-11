// 第五段（追踪丢失）、第六段（下播）和余波（之后再打开）。逐拍按 docs/v5-horror.md 第七节。
// 所有变化都是硬切；没有配乐，没有惊吓音效。
(function (root) {
  const WW = (root.WW = root.WW || {});
  const ui = () => WW.ui, chat = () => WW.chat, stage = () => WW.stage, audio = () => WW.audio, bus = () => WW.bus;
  const now = () => Date.now();
  const rand = (a, b) => a + Math.random() * (b - a);
  // 你切出去了，这里的一切都停住等你（用户 2026-12-08：完全切出去以后它自己演完、突然就结束了）。
  // 本模块里的 setTimeout / clearTimeout 换成只数「页面看得见的时间」的版本；vnow() 是同一只钟
  const _st = root.setTimeout.bind(root), _ct = root.clearTimeout.bind(root);
  const DEV = /[?&]dev\b/.test(location.search);
  const DEVK = DEV ? Math.max(0.05, Math.min(1, +((location.search.match(/[?&]pace=([\d.]+)/) || [])[1] || 1))) : 1;
  const VT = new Map(); let vtN = 0, hidTotal = 0, hidAt = document.hidden ? Date.now() : 0;
  const vnow = () => Date.now() - hidTotal - (document.hidden && hidAt ? Date.now() - hidAt : 0);
  function vArm(id, o) { o.t0 = performance.now(); o.tm = _st(() => { VT.delete(id); o.fn(); }, Math.max(0, o.left)); }
  function setTimeout(fn, ms = 0) { const id = { vt: ++vtN }; const o = { fn, left: (+ms || 0) * DEVK, t0: 0, tm: null }; VT.set(id, o); if (!document.hidden) vArm(id, o); return id; }
  function clearTimeout(id) { const o = VT.get(id); if (o) { if (o.tm) _ct(o.tm); VT.delete(id); } else if (id != null && typeof id !== 'object') _ct(id); }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hidAt = Date.now(); for (const o of VT.values()) if (o.tm) { _ct(o.tm); o.tm = null; o.left -= performance.now() - o.t0; } }
    else { if (hidAt) { hidTotal += Date.now() - hidAt; hidAt = 0; } for (const [id, o] of VT) if (!o.tm) vArm(id, o); }
  });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const X = { running: false, voiceUrl: null, voiceP: null };

  // ---------- 人声：昵称一确定，就在后台把要用到名字的几句先合成好（TTS 服务常驻） ----------
  // 名字确认之后才发给服务器；输入框里没确认的草稿不离开设备。
  // 先合成「叫名字」，再按顺序合成带名字的整句（一口气说出来，比拼接自然）。
  const GREET_NAME = {
    late: '{n}……这么晚了，还没睡呀。',
    early: '{n}……这么早就醒啦。',
    morning: '早上好呀……{n}。',
    noon: '中午好呀，{n}……吃饭了吗。',
    afternoon: '下午好呀……{n}。',
    evening: '晚上好呀……{n}。',
    night: '晚上好呀，{n}……还没睡呀。',
  };
  // 她的真人声一句至少五六个字、带名字带语气词（两三个字的碎片 TTS 会读歪、像机器）
  const NAMED = { back: '{n}……回来好不好呀。', here: '{n}……我在这儿呢。', welcome: '你回来啦，{n}。', refuse: '{n}……你怎么不答应我呀。', noshot: '{n}，别拍了好不好呀。', delshot: '{n}……把它删掉吧。' };
  const CALL = '{n}……你在吗？';         // 叫你名字那一声：不光叫名字，是问你在不在
  X.lines = {};
  const hanCount = (t) => (String(t).match(/[\u4e00-\u9fff]/g) || []).length;
  // 名字用玩家给的读音，句子里其余的汉字按原样读（'_'）
  function readingFor(tpl, reading) {
    if (!reading) return '';
    const parts = tpl.split('{n}'), r = [];
    parts.forEach((p, i) => { if (i) r.push(reading); for (let k = hanCount(p); k > 0; k--) r.push('_'); });
    return r.join(' ');
  }
  X.prepareVoice = function (name, reading) {
    if (!name) return Promise.resolve(null);
    if (X.voiceP && X.voiceFor === name) return X.voiceP;
    X.voiceFor = name; X.lines = {}; X.voiceUrl = null;
    const say = (key, tpl, style) => WW.api.tts(tpl.replace(/\{n\}/g, name), readingFor(tpl, reading || ''), style)
      .then((u) => { if (u && X.voiceFor === name) X.lines[key] = u; return u; }).catch(() => null);
    X.voiceP = say('call', CALL, 'soft').then((u) => (X.voiceUrl = u));
    // 高潮大约在九分钟后：按那时候的钟选问候
    const slot = greetSlot(new Date(Date.now() + 28 * 60000).getHours());
    X.voiceP.then(() => say('greet', GREET_NAME[slot], 'soft'))
      .then(() => say('back', NAMED.back, 'soft'))
      .then(() => say('here', NAMED.here, 'soft'))
      .then(() => say('welcome', NAMED.welcome, 'soft'))
      .then(() => say('refuse', NAMED.refuse, 'soft'))
      .then(() => say('noshot', NAMED.noshot, 'soft'))
      .then(() => say('delshot', NAMED.delshot, 'soft'));
    X.lines.slot = slot;
    return X.voiceP;
  };
  // 叫完名字，按你那边的钟打个招呼（预录好的，她的声音）：人声要够长，后面的机械声才有反差
  function greetSlot(h = new Date().getHours()) {
    if (h < 5 || h >= 23) return 'late';
    if (h < 7) return 'early';
    if (h < 11) return 'morning';
    if (h < 14) return 'noon';
    if (h < 18) return 'afternoon';
    if (h < 21) return 'evening';
    return 'night';
  }
  X.greetSlot = greetSlot;
  async function playClip(url, maxMs, o = {}) {
    try {
      const v = await audio()?.voice?.(url, { pan: o.pan, gain: o.gain, close: o.close, behind: o.behind });
      if (v?.analyser) stage()?.mouth?.(v.analyser);
      await Promise.race([v?.ended, sleep(maxMs)]);
      return !!v;
    } catch (e) { return false; }
  }
  async function playVoice(vo = {}) {
    const D = WW.director;
    if (!X.voiceUrl) { await Promise.race([X.prepareVoice(D.st.name, D.st.reading), sleep(1500)]); }
    if (X.lines.greet && X.lines.slot === greetSlot()) {
      await playClip(X.lines.greet, 7000, Object.assign({ close: true }, vo));        // 一口气：「晚上好呀，VV……还没睡呀」，贴着你耳朵
    } else if (X.voiceUrl) {
      await playClip(X.voiceUrl, 4500, Object.assign({ close: true }, vo));             // 「VV……你在吗？」
      await sleep(rand(650, 900));
      await playClip(`./audio/voice/greet_${greetSlot()}.mp3`, 4500, Object.assign({ close: true }, vo));   // 「晚上好呀……还没睡呀」
    } else {
      await playClip('./audio/voice/fallback_still.mp3', 4000, vo);        // 服务挂了：预录的「……你还在吗」
    }
    D.st.voiceHeard = true; D.save();
  }
  // 机械声念的那句：你打了没发出去的 > 你说过的最像你自己的一句（不要「大家好」这种谁都会说的）> 第一条
  const BLAND = /^(大家好|主播好|晚上好|早上好|中午好|下午好|你好|hello|hi|嗨|哈喽|在吗|好|嗯|嗯嗯|来了|签到|\?|？|。|草|哈+|6+)[呀啊～~!！。.]*$/i;
  function mechLine(st, draft) {
    const ok = (t) => t && (WW.director?.usableLine ? WW.director.usableLine(t) : true);
    if (ok(draft) && [...draft].length >= 2) return draft;
    if (ok(st.callback) && [...st.callback].length >= 2 && (!WW.director?.echoScore || WW.director.echoScore(st.callback) >= 0)) return st.callback;
    // 你说过的话里挑一句能说回来的（不挑梗、自我介绍、打招呼）；挑不到就不念
    return WW.director?.echoLine ? WW.director.echoLine([], 2) : '';
  }
  X.mechLine = mechLine;
  X.clip = (url, o = {}) => (async () => {
    const L = ui().live;
    if (o.mic) L?.setMic?.(true);
    if (o.mic) await sleep(450);
    const ok = await playClip(url, o.maxMs || 6000, o);
    if (o.mic) { await sleep(350); L?.setMic?.(false); }
    return ok;
  })();
  // line(key)：带名字的那几句（back / here / welcome / greet），没合成好就用预录的不带名字版本
  // zaima：「在吗」刷屏那一段贴耳问的那句 = 叫名字那一声「{名字}……你在吗？」；没合成好就是预录的「在吗……你还在吗？」
  const LINE_FALLBACK = { back: './audio/voice/come_back.mp3', here: './audio/voice/brb_here.mp3', welcome: './audio/voice/welcome_back.mp3', noshot: './audio/voice/dont_shoot.mp3', delshot: './audio/voice/dont_shoot.mp3', zaima: './audio/voice/zaima_close.mp3' };
  WW.voice = {
    clip: X.clip, mech: (t) => speakMech(t), slot: () => greetSlot(),
    // 图鉴（dex.js）：这个 blob 地址是哪一句合成的（call / greet / back / here / welcome / refuse / noshot / delshot）
    keyOf: (u) => { if (!u) return ''; if (u === X.voiceUrl) return 'call'; for (const k of Object.keys(X.lines)) if (X.lines[k] === u) return k; return ''; },
    // 她的声音叫了你的名字（name / back）：发 voice:named，导演看你是不是马上应声
    name: (o = {}) => { if (!X.voiceUrl) return Promise.resolve(false); if (!o.noCall) bus().emit('voice:named', { key: 'name' }); return X.clip(X.voiceUrl, o); },
    line: (key, o = {}) => { const u = X.lines[key] || (key === 'zaima' && X.voiceUrl) || LINE_FALLBACK[key]; if (!u) return Promise.resolve(false); if (X.lines[key] && key === 'back' && !o.noCall) bus().emit('voice:named', { key }); return X.clip(u, o); },
  };
  X.playVoice = playVoice;

  // 机械声：浏览器自带的本地中文语音，避开 Natural / Online，语速慢一点。没有就打在画面上。
  function mechVoices() {
    try {
      return speechSynthesis.getVoices().filter((v) => /^zh/i.test(v.lang) && v.localService !== false && !/natural|online|neural/i.test(v.name));
    } catch (e) { return []; }
  }
  function speakMech(text) {
    return new Promise((resolve) => {
      let vs = mechVoices(), started = false;
      const go = () => {
        if (started) return; started = true;        // voiceschanged and the timeout can both fire: speak once
        vs = mechVoices();
        if (!('speechSynthesis' in window) || !vs.length) { typeOnScreen(text).then(resolve); return; }
        const u = new SpeechSynthesisUtterance(text);
        u.voice = vs[0]; u.lang = vs[0].lang; u.rate = 0.82; u.pitch = 0.9; u.volume = 1;
        let done = false; const fin = () => { if (!done) { done = true; resolve(); } };
        u.onend = fin; u.onerror = () => { typeOnScreen(text).then(fin); };
        speechSynthesis.cancel(); speechSynthesis.speak(u);
        setTimeout(fin, 1500 + [...text].length * 450);
      };
      if (!vs.length && 'speechSynthesis' in window) { speechSynthesis.onvoiceschanged = () => { speechSynthesis.onvoiceschanged = null; go(); }; setTimeout(go, 600); }
      else go();
    });
  }
  async function typeOnScreen(text) {
    const host = document.getElementById('player');
    if (!host) return;
    const el = document.createElement('div');
    // a plain subtitle strip, readable over her pale face
    Object.assign(el.style, { position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: '9%', padding: '4px 14px', background: 'rgba(0,0,0,0.62)', borderRadius: '3px', whiteSpace: 'nowrap', color: '#ecebe8', font: '500 18px/1.5 system-ui, sans-serif', letterSpacing: '0.08em', zIndex: 30, pointerEvents: 'none' });
    host.append(el);
    for (const ch of [...text]) { el.textContent += ch; await sleep(240); }
    await sleep(1600);
    el.remove();
  }

  // ---------- 第五段：高潮（docs/v5-plan-final.md §6 S5，约 55 秒）----------
  // 她的显示器上开着的就是你此刻的这个页面；脚步从你正后方走近；黑屏照出你身后；贴耳的人声；你电脑的机械声；
  // 「在吗」问「在吗」，你的输入框自己打出「我在」；她冲出画面。所有吓人的都落在屏幕前的人身上，没有「被替换」。
  async function autotype(text) {
    const U = ui();
    U.chat?.setInput?.({ enabled: true });
    let v = '';
    for (const ch of [...text]) { v += ch; U.chat?.setInput?.({ value: v }); audio()?.key?.({ gain: -4 }); await sleep(rand(420, 650)); }
    await sleep(700);
    return v;
  }
  // 显示器上的页面：UI 的镜像画布；没有就用一张简单的小直播间
  function startMirror() {
    const L = ui().live, phone = root.innerWidth < 760;
    const cv = L?.mirror?.start?.({ phone });
    if (cv) return { cv, stop: () => L.mirror.stop?.() };
    const m = monitorCanvas();
    return { cv: m.cv, stop: m.stop };
  }
  function monitorCanvas() {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 320;
    const g = cv.getContext('2d');
    const draw = (text, caret) => {
      g.fillStyle = '#eef1f4'; g.fillRect(0, 0, 512, 320);
      g.fillStyle = '#1c2026'; g.fillRect(14, 14, 330, 200);
      g.fillStyle = '#ffffff'; g.fillRect(352, 14, 146, 292);
      g.fillStyle = '#c9ced6'; for (let i = 0; i < 7; i++) g.fillRect(362, 26 + i * 30, 70 + ((i * 37) % 60), 9);
      g.strokeStyle = '#9aa3ae'; g.lineWidth = 2; g.strokeRect(358, 262, 134, 34);
      g.fillStyle = '#20252b'; g.font = '600 15px "PingFang SC","Microsoft YaHei",sans-serif';
      g.fillText([...(text || '')].slice(-8).join('') + (caret ? '|' : ''), 364, 284);
    };
    let caret = true;
    const id = setInterval(() => { caret = !caret; draw((ui().chat?.inputValue?.() || '').trim(), caret); stage()?.monitorScreen?.(cv); }, 260);
    draw('', true);
    return { cv, stop: () => clearInterval(id) };
  }
  function crowd(text) { const D = WW.director; if (D?.crowdSay) D.crowdSay(text, true); else ui().chat?.crowd?.('游客' + Math.floor(1000 + Math.random() * 9000), text); }

  // 「在吗」问「在吗」。你的输入框自己一个字一个字打「我在」，很慢（「我」一个人在框里待四五秒）；打完了停八秒多，你不动就自己发出去。
  // 你删掉它（退格、删空、点框里的 ×，都算），它等你停手再打——删上三回，或者撑过 16 秒，就是「没答应」。你自己发任何一句，都算答应。
  // 从「在吗」出现到自己发出去，不动的话大约 22 秒：够看清、够反应。
  function clearX(U) {
    const inp = U.chat?.inputEl, box = inp?.parentElement;
    if (!inp || !box) return { on() {}, off() {} };
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ci-clear'; b.setAttribute('aria-label', '清空'); b.textContent = '×';
    b.style.cssText = 'flex:none;width:22px;height:22px;margin-right:2px;border:0;border-radius:50%;background:rgba(120,124,130,.28);color:inherit;font:600 15px/22px system-ui,sans-serif;text-align:center;padding:0;cursor:pointer;opacity:0;transition:opacity .4s;pointer-events:none';
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); });
    inp.after(b);
    let pulse = null;
    const glow = (k) => { box.style.boxShadow = k ? '0 0 0 3px rgba(170,40,40,.28)' : '0 0 0 1px rgba(170,40,40,.18)'; };
    return {
      on() { b.style.opacity = '1'; b.style.pointerEvents = 'auto'; box.style.transition = 'box-shadow .6s'; let k = 0; clearInterval(pulse); pulse = setInterval(() => glow(k ^= 1), 700); glow(1); },
      off() { clearInterval(pulse); box.style.boxShadow = ''; b.remove(); },
    };
  }
  async function zaimaAsk(D) {
    const U = ui();
    const target = '我在', T = [...target];
    const cur = () => String(U.chat?.inputValue?.() || '');
    const len = (s) => [...s].length;
    let mine = '', userAt = 0, result = null, resists = 0, firstResist = 0, lastResist = 0, hintI = 0;
    const fine = (() => { try { return matchMedia('(pointer:fine)').matches; } catch (e) { return true; } })();
    const xb = clearX(U);
    const sw = audio()?.swell?.({ ms: 24000, gain: -6 });
    const set = (v) => { mine = v; U.chat?.setInput?.({ value: v }); };
    const resistLines = ['删了', '它又在打了', '别停 接着删'];
    const offs = [
      bus().on('chat:send', () => { if (!result) result = 'answered'; }),
      bus().on('chat:input', ({ value }) => {
        const v = String(value || '');
        if (v === mine) return;
        userAt = vnow();
        if (len(v) < len(mine) && target.startsWith(v)) {
          mine = v;
          if (vnow() - lastResist < 1500) return;            // 连着按退格算一回
          lastResist = vnow(); resists++; firstResist = firstResist || vnow();
          const n = resists;
          if (n <= resistLines.length) setTimeout(() => { if (!result || result === 'refused') crowd(resistLines[n - 1]); }, 400);
        }
      }),
    ];
    U.chat?.setInput?.({ enabled: true, placeholder: '' });
    set('');
    await sleep(1600);
    crowd('不对 这不是演的');                                   // 刚才还在喊「答应她啊」的人群：死寂之后先转过来
    await sleep(1900);
    crowd('别答应');
    const na = D.st.nameAns || 0;
    if (na) setTimeout(() => crowd(`他前面已经答应过${D.cnNum ? D.cnNum(na) : na}次了`), 1700);
    await sleep(2400);
    xb.on();                                                 // 输入框开始一闪一闪，框里多了个 ×
    if (fine) U.chat?.focusInput?.();                        // 电脑上光标已经在框里：按退格就能删
    else { try { U.chat?.inputEl?.scrollIntoView?.({ block: 'end', behavior: 'smooth' }); } catch (e) { /* ignore */ } }   // 手机上把输入框带进屏幕（视频是吸顶的，还看得见）
    crowd('他输入框在动');
    await sleep(1400);
    if (DEV && X.testAnswer) {
      set('我'); await sleep(900); set('我在'); await sleep(900);
      result = X.testAnswer;
      if (result !== 'refused') { set(''); const st = D.st; chat().show(st.name || '你', target, { self: true, kind: 'self', avatar: st.avatar }); }
      else set('');
    }
    const hints = ['快删', '别让它发出去', '删啊'];
    const t0 = vnow();
    const HOLD = 8500;
    try {
      while (!result) {
        if (resists >= 3 || (firstResist && vnow() - firstResist > 16000)) { result = 'refused'; break; }
        if (vnow() - t0 > 75000) { result = resists ? 'refused' : 'auto'; break; }
        if (vnow() - userAt < (resists ? 1500 : 2200)) { await sleep(150); continue; }   // 删掉的那一下是真的删掉了：一秒半
        const v = cur();
        if (!target.startsWith(v)) {                         // 你打的别的字：一个个退掉
          set([...v].slice(0, -1).join('')); audio()?.key?.({ gain: -6 }); await sleep(170); continue;
        }
        if (v !== target) {                                  // 接着打下一个字：第一遍很慢，「我」一个人在框里待四五秒；被删过以后快一点
          if (len(v) === 0 && hintI === 0) setTimeout(() => crowd(hints[hintI++]), 1500);
          set(v + T[len(v)]); audio()?.key?.({ gain: -2 });
          const gap = len(v) + 1 >= T.length ? 600 : resists ? rand(450, 650) : rand(4200, 5000);
          const tg = vnow();
          while (!result && vnow() - tg < gap && vnow() - userAt > 300) await sleep(100);
          continue;
        }
        // 打完了：光标闪着，停八秒半；你没动，它就自己发出去
        const tw = vnow(), hold = resists ? 2600 : HOLD;          // 被删过：打完不再等那么久
        while (!result && cur() === target && vnow() - userAt > 400 && vnow() - tw < hold) {
          if (hintI === 1 && vnow() - tw > 1500) crowd(hints[hintI++]);
          else if (hintI === 2 && vnow() - tw > 5000) crowd(hints[hintI++]);
          await sleep(100);
        }
        if (result || cur() !== target || vnow() - tw < hold) continue;
        result = 'auto';
        set('');
        const st = D.st;
        chat().show(st.name || '你', target, { self: true, kind: 'self', avatar: st.avatar }); st.msgs.push({ text: target, at: now() }); D.save();
      }
    } finally {
      offs.forEach((f) => f());
      xb.off();
      if (result === 'refused') sw?.stop?.('fade'); else { sw?.stop?.('cut'); audio()?.sent?.({ side: 'right', enter: result !== 'answered' }); }   // 你自己按的回车就不再响一声
    }
    return result;
  }
  // 黑屏里，你自己的影子后面，慢慢浮出来一张侧脸，在你肩膀那个位置
  function reflection() {
    const d = document.createElement('div');
    d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'position:fixed;inset:0;z-index:301;pointer-events:none;opacity:0;transition:opacity 3.4s ease-in;background:radial-gradient(ellipse 22% 34% at 46% 62%, rgba(26,27,30,.9), rgba(0,0,0,0) 70%)';
    const im = new Image();
    im.src = WW.safeMode ? './img/scare/peek_side_void.png' : './img/scare/peek_side.png';   // 黑眼睛显得好笑：只在安全模式用
    im.style.cssText = 'position:absolute;left:55%;top:20%;height:52%;filter:grayscale(1) blur(1.6px) brightness(.42) contrast(.85);opacity:.55;transform:scaleX(-1)';
    d.appendChild(im);
    document.body.appendChild(d);
    return { show: () => { d.style.opacity = '1'; }, near: () => { im.style.transition = 'transform .5s ease-in, opacity .5s'; im.style.transform = 'scaleX(-1) scale(1.25) translateX(8%)'; im.style.opacity = '.75'; }, gone: () => d.remove() };
  }
  // 没答应：输入框锁死「……」，「在吗」说「好」。黑里浮出你自己的暗影，你肩膀后面一张侧脸，拍你右肩（声音 + 震动）
  async function refusedPath(D) {
    const st = D.st, U = ui(), C = chat(), A = audio();
    st.refused = true; st.answered = false; D.save();
    U.chat?.setInput?.({ value: '', enabled: false, placeholder: '……' });
    await sleep(1800);
    if (U.chat?.superchat) U.chat.superchat('在吗', '好', { ms: 9000, avatar: 'zaima' }); else C.show('在吗', '好', { avatar: 'zaima' });
    setTimeout(() => crowd('他没答应'), 1600);
    await sleep(6500);
    A?.steps?.({ from: 'approach', breath: true, onStep: () => buzz(40) });
    await sleep(3000);
    U.blackout?.(true); A?.cut?.('silence');
    const rf = reflection();
    await sleep(2200);
    rf.show();
    await sleep(5200);
    // 叫着你的名字问你「怎么不答应我呀」，贴着你身后；没合成好就用叫名字那一声；都没有就不出声（拍肩说明一切）
    const vo = { behind: true, close: true, maxMs: 7000 };
    const v = X.lines.refuse ? WW.voice?.line?.('refuse', vo) : X.voiceUrl ? X.clip(X.voiceUrl, vo) : Promise.resolve(false);
    await sleep(2400);
    if (A?.pat) A.pat({ side: 'right' }); else buzz(120);
    rf.near();
    await Promise.race([v, sleep(3600)]);
    await sleep(300);
    rf.gone();
    U.blackout?.(false); A?.cut?.('restore');
    await sleep(200);
  }
  const buzz = (ms) => { try { WW.meta?.buzz?.(ms); } catch (e) { /* ignore */ } };
  function setViewers(n, ms = 0) { const U = ui(); if (U.viewers?.setCount) U.viewers.setCount(n, { ms }); else { U.viewers?.setHeadCount?.(n); U.live?.setCount?.(n); } if (WW.director) WW.director.viewN = n; }

  // 一声很低的长音（没有就借高潮的低鸣，开得很小）
  function lowTone(ms) {
    const A = audio();
    if (A?.tone) { try { return A.tone({ hz: 49, ms, gain: -14 }); } catch (e) { /* fall through */ } }
    const sw = A?.swell?.({ ms: ms * 3, gain: -16 });
    setTimeout(() => sw?.stop?.('fade', { ms: 700 }), ms);
    return sw;
  }
  // 章节卡（咒怨式）：最后一个观众离开 → 全黑，白色细字「{名字}」，居中，静音，只有一声很低的长音，3 秒。
  // 和小林切片的标题「第868天 · 小林」呼应：你是下一章。卡片后面：回放列表里那张一直在加载的切片填上你的名字；角标变成「实时」
  async function chapterCard(D) {
    const st = D.st, A = audio();
    A?.music?.stop?.(); A?.pen?.(false); stage()?.typing?.(false);
    A?.cut?.('silence');
    const d = document.createElement('div');
    d.className = 'ww-chapter'; d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'position:fixed;inset:0;z-index:2147483100;background:#000;display:grid;place-items:center;cursor:none';
    const t = document.createElement('div');
    t.textContent = st.name || '你';
    t.style.cssText = 'color:#ededed;font:200 clamp(26px,3.6vw,56px)/1.2 "Noto Serif SC","Source Han Serif SC","Songti SC","SimSun",serif;letter-spacing:.4em;padding-left:.4em;opacity:0;transition:opacity .45s';
    d.append(t); document.body.append(d);
    lowTone(3200);
    requestAnimationFrame(() => { t.style.opacity = '1'; });
    try { WW.director?.chapterName?.(); } catch (e) { /* ignore */ }
    try { WW.director?.scriptLabel?.(true, WW.director?.data?.beats?.label?.live || '实时'); } catch (e) { /* ignore */ }
    setViewers(1284);
    await sleep(3000);
    t.style.opacity = '0';
    await sleep(450);
    d.remove();
    A?.cut?.('restore');
  }
  // A 结局的逼近（咒怨）：房间暗处，她低着头，头发盖住脸，一顿一顿地靠近；每次黑帧之后都更近，每一步一声「咯咯」，
  // 一次比一次近（你房间里，你身后）。最后一帧脸占满页面，抬起来，崩坏（拉伸 + 撕裂 + 静电），尖叫，然后硬切全静
  async function approachEnd(D) {
    const S = stage(), A = audio(), U = ui(), safe = !!WW.safeMode;
    A?.cut?.('silence');
    await sleep(1100);
    S?.monitorScreen?.(null);
    S?.dolly?.('back', 0);
    let done = false;
    if (S?.approach) {
      const off = bus().on('stage:corrupt', (p) => {
        if (!p || p.kind !== 'approach') return;
        // 每一步都在黑里发生：灯回来，她更近了，定着。没有刺耳声
        if (p.phase === 'step' && p.beat === 'cut') { WW.fx?.hit?.({ black: true, hush: true, ms: 60, after: 'snap', passThrough: true }); A?.croak?.({ level: 3 }); buzz(p.last ? 90 : 35); }
        else if (p.phase === 'step' && p.beat === 'lift') { A?.croak?.({ level: 3, dist: 0.5 }); }
        else if (p.phase === 'step' && p.beat === 'tear') { A?.cut?.('silence'); buzz(120); }
      });
      try {
        S.hideHer?.(false);
        const r = await Promise.race([S.approach({ from: 'dark', steps: 6 }), sleep(16000).then(() => null)]);
        done = !!r;
      } catch (e) { done = false; } finally { off(); }
    }
    if (!done) {
      // 舞台没有逼近：熄灯（Lights Out）式的黑帧，每次亮起来都更近，最后扑脸
      S?.hideHer?.(false); S?.lights?.('dim', 0); S?.hairOverFace?.(true);
      for (const [blk, lit] of [[300, 1500], [350, 1200], [400, 900], [500, 0]]) {
        U.blackout?.(true); A?.cut?.('silence'); await sleep(blk);
        S?.corrupt?.('closer'); A?.cut?.('restore'); A?.croak?.({ level: 3 }); buzz(40);
        U.blackout?.(false);
        if (lit) await sleep(lit);
      }
      S?.hairOverFace?.(false);
      // 最后一次亮起来：她就在镜头前，定着，不扑、不叫
      S?.freeze?.();
      if (!WW.safeMode) S?.photoEyes?.(true, { key: 'closer', both: true, blood: 1 });
      await sleep(1900);   // 照片眼睛要停得够久才看得见（≥1.5 秒）
      S?.photoEyes?.(false, { key: 'closer' });
    }
    // 硬切全静，黑 2 秒
    A?.cut?.('silence');
    U.blackout?.(true);
    S?.recover?.();
    S?.approach?.(null); S?.breakout?.('none', { ms: 0 }); S?.scareFace?.(null); S?.lights?.('normal', 0);
    await sleep(2000);
  }
  // B 结局（隐藏、冷）：送走过她（「确定」）+ 被叫名字一次都没应 + 删掉了「我在」。没有惊吓：
  // 输入框锁死「……」，在吗「好」；人一个个走，剩 1；画面回来，她已经坐在椅子上，一动不动盯着镜头 12 秒，只有雨声；
  // 她低下头接着写，笔声响起；平台条「主播已下播」；结束页；聊天框那里一直显示「寞寞 正在输入…」
  async function endingB(D, mir) {
    const st = D.st, U = ui(), C = chat(), A = audio(), S = stage(), L = U.live;
    st.refused = true; st.answered = false; st.endingB = true; D.save();
    U.chat?.setInput?.({ value: '', enabled: false, placeholder: '……' });
    await sleep(1800);
    if (U.chat?.superchat) U.chat.superchat('在吗', '好', { ms: 9000, avatar: 'zaima' }); else C.show('在吗', '好', { avatar: 'zaima' });
    await sleep(4200);
    const ids = (WW.director?.crowdIds?.() || []).slice(-6);
    let n = WW.director?.viewN || 1284;
    for (let i = 0; i < 16; i++) {
      n = i === 15 ? 1 : Math.max(2, Math.round(n * 0.6));
      setViewers(n);
      if (ids[i]) C.system?.(`${ids[i]} 离开了直播间`);
      await sleep(rand(650, 1200));
    }
    setViewers(1);
    await sleep(2000);
    mir?.stop?.(); S?.monitorScreen?.(null);
    S?.dolly?.('back', 0);
    // 直接切：她已经在椅子上，看着你。不眨眼，只有雨声
    A?.cut?.('silence');
    S?.hideHer?.(false, { ms: 0 });
    S?.headTo?.('camera', { ms: 0, snap: true, hold: -1, blink: false });
    S?.freezeBody?.(12500, { glance: false, target: 'camera' });
    S?.gaze?.('camera', { hold: 12500, blink: false });
    S?.glitch?.('hiccup', 80);
    await sleep(400);
    A?.cut?.('restore'); A?.setRain?.(true);
    await sleep(12000);
    S?.unfreezeBody?.(); S?.headTo?.('desk', { ms: 900 });
    await sleep(900);
    S?.headTo?.(null); S?.typing?.(true); A?.pen?.(true);
    await sleep(5200);
    C.system?.(WW.director?.data?.beats?.ending_b?.off || '主播已下播');
    L?.setOnAir?.(false);
    await sleep(3400);
    A?.pen?.(false);
  }

  // ---------- 共同开头 ②–⑤（docs/v5-ending-v2.md §2，理由见 §4）----------
  const hhmmOf = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  // 还没交的图不去请求（请求 404 会在控制台报错）：只认素材清单 data/lib.json、img/scare/cutouts.json 里登记过的文件名
  let artIdx = null;
  const artText = () => artIdx || (artIdx = Promise.all(['./data/lib.json', './img/scare/cutouts.json'].map((u) => fetch(u).then((r) => (r.ok ? r.text() : '')).catch(() => ''))).then((a) => a.join('\n')));
  const probe = async (src) => {
    if (!src) return '';
    if (!(await artText()).includes(src.split('/').pop())) return '';
    return new Promise((res) => { const im = new Image(); im.onload = () => res(src); im.onerror = () => res(''); im.src = src; });
  };
  // 她整晚写的不是题：每一页都是「17. ______」后面写着你的名字，夹着你什么时候走开、走了多久（估的说法）、
  // 你打了又删掉的那句、你在同桌问卷里的回答。前面几页是小林、橘子汽水，名字都被划掉了
  function diaryPages(D) {
    const st = D.st, n = st.name || '你';
    const blank = '17. ________ ';
    const words = (s) => { const t = WW.meta?.approxAway ? WW.meta.approxAway(s) : s < 80 ? '你走了快一分钟' : '你走了好久'; return t === '刚去哪了' ? '走开了一下' : t.replace(/^你/, ''); };
    const away = (st.aways || []).slice(-3).map((a) => `${hhmmOf(a.at)} ${words(a.s)}`);
    const draft = (D.mechText ? D.mechText() : '') || (D.echoLine ? D.echoLine([], 2) : '');
    const qa = st.quiz || [];
    const place = st.place === '家里' || st.place === '宿舍' ? st.place : '房间里';
    const quiz = [qa[1] === '关着' ? '门关着' : qa[1] === '开着' ? '门开着' : '', qa[0] === '是' ? `一个人在${place}` : qa[0] === '不是' ? '不是一个人' : '', qa[2] === '确定' ? '身后没有人' : qa[2] ? '……' : ''].filter(Boolean);
    const mine = [blank + n, blank + n];
    if (away[0]) mine.push(away[0]);
    mine.push(blank + n);
    if (draft && draft !== n) mine.push(`「${draft}」`);
    if (away[1]) mine.push(away[1]);
    mine.push(...quiz);
    mine.push(`${n}  ${n}  ${n}`, blank + n);
    if (away[2]) mine.push(away[2]);
    mine.push(blank + n, blank);
    return [
      { name: '小林', crossed: true, lines: [blank + '小林', blank + '小林', '第868天', blank + '小林', '小林  小林', blank + '小林'] },
      { name: '橘子汽水', crossed: true, lines: [blank + '橘子汽水', blank + '橘子汽水', blank + '橘子汽水', '橘子汽水  橘子汽水', blank + '橘子汽水'] },
      { name: n, lines: mine },
    ];
  }
  // ② 直播自己切到手部机位：她的本子。翻页声、划名字的笔划声，同一帧。人群只有一句
  async function diaryScene(D) {
    const S = stage(), A = audio(), U = ui();
    const pages = diaryPages(D), me = pages.length - 1;
    const st3 = !!(S?.shot && S?.notebook);
    let dom = null;
    U.chat?.system?.(D.data?.beats?.cam_hand || '主播切换到了手部机位', { kind: 'notice' });
    A?.glitch?.('hiccup', 90);
    // 翻页声、划名字的笔划声落在本子自己发的那一帧（stage:corrupt {kind:'notebook', phase:'flip'|'cross'}）
    const nbOff = st3 ? bus().on('stage:corrupt', (p) => { if (p?.kind !== 'notebook') return; if (p.phase === 'flip') A?.sfx?.('page'); else if (p.phase === 'cross') A?.sfx?.('erase'); }) : null;
    if ((+S?.creep || 0) > 0) { try { S.creepPose?.(0); } catch (e) { /* ignore */ } }
    if (st3) { S.shot('hand'); S.notebook({ pages, flipTo: me }); } else dom = D.paperOpen?.(pages, me);
    U.live?.setCam?.('hand');
    A?.pen?.(true);
    setTimeout(() => crowd(D.data?.beats?.diary?.crowd || '她一直在写这个？'), 6500);
    await sleep(9500);
    A?.pen?.(false);
    for (let i = me - 1; i >= 0; i--) {
      if (st3) { if (S.notebook.flipTo) S.notebook.flipTo(i); else S.notebook({ pages, flipTo: i }); } else { A?.sfx?.('page'); dom?.flip(i); }
      await sleep(1700);
      if (st3) S.notebook({ pages, flipTo: i, cross: i }); else { A?.sfx?.('erase'); dom?.cross(i); }
      await sleep(2300);
    }
    await sleep(900);
    try { nbOff?.(); } catch (e) { /* ignore */ }
    if (st3) S.shot('stream'); else dom?.close();
    U.live?.setCam?.('main');
  }
  // 她桌面上的文件夹：一个文件夹一个同桌（咒怨的章节）；最后一个是你的名字，里面是「现在.jpg」
  function shareFolders(D) {
    const st = D.st, L = (id, f, name) => ({ name, src: `./img/lib/${id}/${f}` });
    return [
      { id: 'xiaolin', name: '小林', items: [L('A05', 'A05_c1.jpg', '0868_1.jpg'), L('A06', 'A06_c2.jpg', '0868_2.jpg'), L('A07', 'A07_c1.jpg', '0868_3.jpg'), L('A22', 'A22_c3.jpg', '0868_4.jpg'), L('A09', 'A09_c1.jpg', '0868_5.jpg')] },
      { id: 'juzi', name: '橘子汽水', items: [L('H06', 'H06_c2.jpg', '床帘.jpg'), L('A04', 'A04_c1.jpg', '窗.jpg')] },
      { id: 'cctv', name: '监控', items: [L('C02', 'C02_c2.jpg', 'CH01.jpg'), L('H04', 'H04_d1.jpg', 'CH03.jpg'), L('A08', 'A08_c1.jpg', 'CH04.jpg')] },
      { id: 'stairs', name: '楼梯间', items: [L('H03', 'H03_c1.jpg', '1.jpg'), L('J03', 'J03_f1b.jpg', '2.jpg'), L('J03', 'J03_f2b_x.jpg', '3.jpg'), L('A19c', 'A19c_c1.jpg', '4.jpg')] },
    ].concat(st.said?.['芝士焗饭:last'] ? [{ id: 'cheese', name: '芝士焗饭', items: [L('A35', 'A35_post.jpg', '火锅.jpg')] }] : [], [
      { id: 'you', name: st.name || '你', mine: true, items: [{ name: '现在.jpg', now: true, src: './img/lib/now/now_clean.jpg' }] },
    ]);
  }
  // ③ 她把屏幕共享给你（玩家自己点）。人群也看得到共享画面；心愿单写着「{名字}的同桌」，在涨。
  // ④ 「现在.jpg」：从背后拍一个坐在桌前的人，他的显示器上是你此刻的页面（实时）；刷新一下，椅子后面多了一个人，
  //    同一帧你真实的身后响起脚步声。返回脚步的句柄
  async function nowAssets() {
    const base = await probe('./img/lib/now/now_clean.jpg');
    const figure = base ? await probe('./img/lib/now/now_figure.jpg') : '';
    let q = null;
    if (base) { try { q = await fetch('./img/lib/now/now_quad.json').then((r) => (r.ok ? r.json() : null)); } catch (e) { q = null; } }
    // 四个角（左上、右上、右下、左下），按图的 0–1 算
    let quad = null;
    const qp = quadPoints(q);
    if (qp) {
      const big = qp.p.some(([x, y]) => x > 1.5 || y > 1.5);
      const w = qp.w || 1536, h = qp.h || 1024;
      quad = qp.p.map(([x, y]) => (big ? [x / w, y / h] : [x, y]));
    }
    return { base, figure, quad };
  }
  async function shareScene(D) {
    const U = ui(), A = audio(), B = D.data?.beats?.share || {};
    const folders = shareFolders(D);
    // 她桌面上所有的图现在就开始载、解码（慢网也来得及）：点开哪一张，图和那一下卡顿声都同一帧
    try { WW.fx?.preload?.(folders.flatMap((f) => f.items.map((it) => it.src)).filter((u) => !/now_clean/.test(u))); } catch (e) { /* ignore */ }
    const now = await nowAssets();
    try { WW.fx?.preload?.([now.base, now.figure].filter(Boolean)); } catch (e) { /* ignore */ }
    const mineIdx = folders.findIndex((f) => f.mine);
    const nowItem = folders[mineIdx].items[0];
    Object.assign(nowItem, { kind: now.base ? 'live' : 'img', title: '现在.jpg', base: now.base, figure: now.figure, quad: now.quad, src: now.base || './img/room/room_night.jpg', at: 'br' });
    for (const f of folders) for (const it of f.items) { it.title = it.title || it.name; it.kind = it.kind || 'img'; }
    D.goalSet?.({ text: B.goal || '{name}的同桌', n: 0, max: 8, phase: 'share' });
    const said = new Set();
    const once = (k, line, ms = 900) => { if (said.has(k) || !line) return; said.add(k); setTimeout(() => crowd(line), ms); };
    let nowOpened = null;
    const nowP = new Promise((r) => { nowOpened = r; });
    const onOpen = (f, item) => {
      if (f && f.id === 'hover') { once('mine', B.mine || '别点那个', 300); return; }
      if (f && !item) {
        D.goalStep?.();
        once('first', B.first || '点开了');
        if (f.id === 'xiaolin') once('xl', B.xiaolin || '是868那个', 2000);
        if (f.id === 'juzi') once('jz', B.juzi || '橘子汽水好久没来了', 2000);
      }
      if (item) { D.goalStep?.(); if (item === nowItem) nowOpened(item); else A?.glitch?.('hiccup', 90); }
    };
    const SH = U.share;
    let fb = null;
    if (SH?.toast && SH?.open) {
      // 平台弹窗「同桌 寞寞 向你共享了她的屏幕」[查看][查看]，8 秒没点也自己打开
      await SH.toast({ beat: true, text: B.toast, folders, onOpen });
      // 你的名字那个文件夹：指针一过去，人群就说「别点那个」
      setTimeout(() => { const b = document.querySelector(`.share .sh-f[data-i="${mineIdx}"]`); b?.addEventListener('mouseenter', () => onOpen({ id: 'hover' }, null), { once: true }); }, 400);
    } else fb = await shareFallback(folders, onOpen, B);
    setTimeout(() => crowd(B.last || '最后那个文件夹是他的名字'), 7000);
    // 你翻她的文件夹的时候，她从共享窗口旁边探出来看着你
    setTimeout(() => { const w = document.querySelector('.share, .ww-share'); if (w) D.peekAt?.(w, { ms: 2200, climax: true, kind: 'share' }); }, 4500);
    // 玩家自己点；不点的话，三十秒后替你打开最后那个
    const openMine = () => {
      if (fb) { fb.openFolder(folders[mineIdx].id); setTimeout(() => fb.openItem(folders[mineIdx].id, 0), 2200); return; }
      let n = 0;
      const back = () => { const k = document.querySelector('.share .sh-back'); if (k && n++ < 4) { k.click(); setTimeout(back, 250); return; }
        document.querySelector(`.share .sh-f[data-i="${mineIdx}"]`)?.click();
        setTimeout(() => document.querySelector('.share .sh-file')?.click(), 2200); };
      back();
    };
    const autoT = setTimeout(openMine, 30000);
    await Promise.race([nowP, sleep(45000)]);
    clearTimeout(autoT);
    let lp = null;
    if (fb) lp = livePhotoFallback(fb, now);
    else if (!now.base) {
      // 照片还没到：UI 的看图窗口里放你此刻的页面（实时），刷新时一个侧影站进来
      const body = document.querySelector('.share .sh-vbody');
      if (body) { if (getComputedStyle(body).position === 'static') body.style.position = 'relative'; lp = livePhotoFallback({ body }, now); }
    }
    crowd(B.now || '这是现在？');
    await sleep(6500);
    // 刷新一下：椅子后面多了一个人站着。同一帧，你真实的身后响起脚步声
    let walk = null;
    // 脚步从照片里多出来的那个人那边来：门口在照片右边（x ≈ 0.79；没有那张图时的侧影也站在右边）
    const go = () => { if (walk) return; A?.glitch?.('hiccup', 60); A?.cut?.('silence'); walk = A?.steps?.({ from: 'approach', side: 'right', breath: true, onStep: () => buzz(40) }) || { ended: Promise.resolve() }; };
    if (!fb && SH?.refresh && now.figure) {
      const off = bus().on('ui:shareRefresh', () => { off(); go(); });
      const ok = await Promise.race([SH.refresh(), sleep(8000).then(() => false)]);
      if (!ok) { off(); go(); }
    } else if (lp?.refresh) lp.refresh(go); else go();
    await sleep(3200);
    try { SH?.close?.(); } catch (e) { /* ignore */ }
    try { stage()?.peekAround?.(null); } catch (e) { /* ignore */ }
    fb?.close?.(); lp?.close?.();
    return walk;
  }
  // 平台的共享窗口（UI 那边的还没到时用）：画中画盖在直播画面上，标题栏写着「对方的共享画面对直播间可见」
  function shareFallback(folders, onOpen, B) {
    const host = document.getElementById('player'); if (!host) return Promise.resolve(null);
    return new Promise((resolve) => {
      // 弹窗：两个一样的「查看」
      const pop = document.createElement('div');
      pop.className = 'ww-share-pop';
      pop.style.cssText = 'position:fixed;left:50%;top:22%;transform:translateX(-50%);z-index:2147482500;width:min(360px,88vw);padding:18px 20px 16px;border-radius:12px;background:#fff;color:#20252b;box-shadow:0 12px 40px rgba(0,0,0,.35);font:500 15px/1.6 system-ui,sans-serif;text-align:center';
      pop.innerHTML = '<div style="font-weight:600;margin-bottom:12px"></div><div style="display:flex;gap:10px;justify-content:center"><button type="button"></button><button type="button"></button></div>';
      pop.firstChild.textContent = B.toast || '同桌 寞寞 向你共享了她的屏幕';
      for (const b of pop.querySelectorAll('button')) { b.textContent = '查看'; b.style.cssText = 'flex:1;padding:8px 0;border:0;border-radius:8px;background:#3b6ea5;color:#fff;font:600 14px/1.4 system-ui,sans-serif;cursor:pointer'; }
      document.body.append(pop);
      audio()?.sfx?.('ping');
      let opened = false;
      const go = () => { if (opened) return; opened = true; pop.remove(); resolve(openWin()); };
      pop.querySelectorAll('button').forEach((b) => b.addEventListener('click', go));
      setTimeout(go, 9000);
    });
    function openWin() {
      const w = document.createElement('div');
      w.className = 'ww-share';
      w.style.cssText = 'position:absolute;left:2cqw;top:5.6cqw;right:23cqw;bottom:4.4cqw;z-index:7;display:flex;flex-direction:column;border-radius:.6cqw;overflow:hidden;background:#101318;box-shadow:0 8px 30px rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.14);font:500 max(10px,1.05cqw)/1.4 system-ui,sans-serif;color:#e8ebef';
      const bar = document.createElement('div');
      bar.style.cssText = 'flex:none;display:flex;justify-content:space-between;gap:1em;padding:.5cqw .9cqw;background:#1d222a;color:#c9cfd8;font-size:max(9px,.92cqw)';
      bar.innerHTML = '<span></span><span style="opacity:.75"></span>';
      bar.children[0].textContent = B.title || '寞寞 的共享屏幕';
      bar.children[1].textContent = B.note || '对方的共享画面对直播间可见';
      const body = document.createElement('div');
      body.style.cssText = 'flex:1;position:relative;overflow:hidden;background:radial-gradient(ellipse at 30% 20%,#2a3442,#12161c 75%)';
      w.append(bar, body); host.append(w);
      const folderSvg = '<svg viewBox="0 0 48 40" width="100%" height="100%"><path d="M2 6a3 3 0 0 1 3-3h13l5 5h20a3 3 0 0 1 3 3v24a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="#e8c56a"/><path d="M2 13h44v21a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="#f2d57e"/></svg>';
      const desk = () => {
        body.innerHTML = '';
        const g = document.createElement('div');
        g.style.cssText = 'position:absolute;left:2cqw;top:2cqw;display:grid;grid-template-columns:repeat(5,8cqw);gap:1.6cqw 1.2cqw';
        for (const f of folders) {
          const b = document.createElement('button'); b.type = 'button';
          b.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:.4cqw;background:none;border:0;color:#e8ebef;cursor:pointer;font:inherit;padding:.4cqw;border-radius:.4cqw';
          b.innerHTML = `<span style="width:5.4cqw;height:4.5cqw;display:block">${folderSvg}</span><span style="max-width:8cqw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-shadow:0 1px 2px #000"></span>`;
          b.lastChild.textContent = f.name;
          b.addEventListener('mouseenter', () => { b.style.background = 'rgba(255,255,255,.12)'; if (f.mine) onOpen({ id: 'hover', mine: true }, null); });
          b.addEventListener('mouseleave', () => { b.style.background = 'none'; });
          b.addEventListener('click', () => api.openFolder(f.id));
          g.append(b);
        }
        body.append(g);
      };
      const back = (fn) => { const k = document.createElement('button'); k.type = 'button'; k.textContent = '‹ 返回'; k.style.cssText = 'position:absolute;left:1cqw;top:.8cqw;z-index:2;padding:.2cqw .7cqw;border:1px solid rgba(255,255,255,.25);border-radius:.4cqw;background:rgba(0,0,0,.35);color:#e8ebef;font:inherit;cursor:pointer'; k.addEventListener('click', fn); return k; };
      const api = {
        body,
        openFolder(id) {
          const f = folders.find((x) => x.id === id); if (!f) return;
          onOpen(f, null);
          body.innerHTML = '';
          body.append(back(desk));
          const g = document.createElement('div');
          g.style.cssText = 'position:absolute;left:2cqw;right:2cqw;top:4cqw;display:grid;grid-template-columns:repeat(4,1fr);gap:1.2cqw';
          f.items.forEach((it, i) => {
            const c = document.createElement('button'); c.type = 'button';
            c.style.cssText = 'display:flex;flex-direction:column;gap:.3cqw;background:none;border:0;color:#e8ebef;cursor:pointer;font:inherit;padding:0';
            c.innerHTML = '<span style="display:block;aspect-ratio:3/2;width:100%;background:#000 center/cover no-repeat;border-radius:.3cqw;box-shadow:0 2px 8px rgba(0,0,0,.5)"></span><span style="font-size:.92em;opacity:.85"></span>';
            if (!it.now) c.firstChild.style.backgroundImage = `url("${it.src}")`;
            else c.firstChild.style.background = '#0b0c0e';
            c.lastChild.textContent = it.name;
            c.addEventListener('click', () => api.openItem(id, i));
            g.append(c);
          });
          body.append(g);
        },
        openItem(id, i) {
          const f = folders.find((x) => x.id === id); const it = f?.items[i]; if (!it) return;
          body.innerHTML = '';
          const v = document.createElement('div');
          v.style.cssText = 'position:absolute;inset:0;background:#000';
          body.append(v);
          api.viewer = v;
          if (!it.now) {
            const im = new Image(); im.src = it.src; im.alt = '';
            im.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain';
            body.append(back(() => api.openFolder(id)));
            // 黑着等图解码好；图和 onOpen（那一下卡顿声）同一帧
            if (WW.fx?.showWithSound) { WW.fx.showWithSound(im, () => { v.append(im); return im; }, () => onOpen(f, it), { alive: () => v.isConnected, pan: false }); return; }
            v.append(im);
          }
          onOpen(f, it);
        },
        close() { w.remove(); },
      };
      desk();
      return api;
    }
  }
  // 「现在.jpg」（UI 那边的还没到时用）：底图上那台显示器里，贴着你此刻的页面（UI 的镜像画布），实时；refresh() 换成椅子后面多一个人的那张
  function livePhotoFallback(win, { base, figure, quad: q01 }) {
    const quad = q01 ? { quad: q01.map(([x, y]) => [x * 1536, y * 1024]), w: 1536, h: 1024 } : null;
    const v = win?.viewer || win?.body; if (!v) return null;
    v.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;background:#000';
    const stageBox = document.createElement('div');
    stageBox.style.cssText = 'position:relative;height:100%;aspect-ratio:3/2;max-width:100%';
    wrap.append(stageBox); v.append(wrap);
    const im = new Image(); im.alt = '';
    im.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(.9)';
    const mir = startMirror();
    const cv = mir.cv;
    cv.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;filter:brightness(.8) contrast(.95) blur(.3px);opacity:.92';
    if (base) { im.src = base; stageBox.append(im); }
    stageBox.append(cv);
    const fit = () => {
      const W = stageBox.clientWidth, H = stageBox.clientHeight;
      const q = quadPoints(quad);
      if (base && q) {
        const iw = q.w || 1536, ih = q.h || 1024;
        const pts = q.p.map(([x, y]) => [x / iw * W, y / ih * H]);
        cv.style.transform = homography(cv.width, cv.height, pts);
      } else {
        // 没有底图：你的页面就是这张照片，暗、斜着
        cv.style.transform = `translate(${W * 0.18}px,${H * 0.16}px) scale(${(W * 0.64) / cv.width},${(H * 0.6) / cv.height})`;
      }
    };
    requestAnimationFrame(fit);
    const iv = root.setInterval(fit, 1000);
    return {
      // refresh(cb)：换上的图先解码好，换图和 cb()（脚步声）同一帧
      refresh(cb) {
        const f = new Image(); f.alt = '';
        if (figure) { f.src = figure; f.style.cssText = im.style.cssText; }
        else {
          // 没有那张图：一个侧影站到画面右边
          f.src = WW.safeMode ? './img/scare/peek_side_void.png' : './img/scare/peek_side.png';
          f.style.cssText = 'position:absolute;right:6%;top:4%;height:92%;filter:grayscale(1) brightness(.35) blur(1.2px);transform:scaleX(-1);opacity:.85';
        }
        const put = () => { if (figure && im.isConnected) im.replaceWith(f); else if (figure) stageBox.prepend(f); else stageBox.append(f); return f; };
        if (WW.fx?.showWithSound) return WW.fx.showWithSound(f, put, () => cb && cb(), { pan: false, wait: 8000 });
        put(); if (cb) cb(); return Promise.resolve();
      },
      close() { root.clearInterval(iv); mir.stop?.(); },
    };
  }
  function quadPoints(q) {
    if (!q) return null;
    const p = Array.isArray(q) ? q : q.quad || q.points || q.corners || q.screen || null;
    if (!Array.isArray(p) || p.length < 4) return null;
    const pts = p.slice(0, 4).map((x) => (Array.isArray(x) ? [+x[0], +x[1]] : [+x.x, +x.y]));
    return { p: pts, w: +(q.w || q.width || (q.size && q.size[0]) || 0) || null, h: +(q.h || q.height || (q.size && q.size[1]) || 0) || null };
  }
  // CSS matrix3d：把 w×h 的矩形贴到四个点上（左上、右上、右下、左下）
  function homography(w, h, P) {
    const src = [[0, 0], [w, 0], [w, h], [0, h]];
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = P[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    // 高斯消元
    for (let c = 0; c < 8; c++) {
      let m = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
      [A[c], A[m]] = [A[m], A[c]]; [b[c], b[m]] = [b[m], b[c]];
      for (let r = 0; r < 8; r++) {
        if (r === c) continue;
        const f = A[r][c] / A[c][c];
        for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
        b[r] -= f * b[c];
      }
    }
    const H = b.map((x, i) => x / A[i][i]);
    const [a0, a1, a2, b0, b1, b2, c0, c1] = H;
    return `matrix3d(${[a0, b0, 0, c0, a1, b1, 0, c1, 0, 0, 1, 0, a2, b2, 0, 1].map((x) => +x.toFixed(8)).join(',')})`;
  }
  // ⑤ 黑屏（镜子）：纯黑，界面和鼠标都藏起来，「屏幕黑的时候，能照见你身后。」脚步停在你正后方。静 3–4 秒（大多数人会回头）。
  // 鬼图：黑里突然一张脸，像倒映在黑屏里、就在你肩膀后面，同一帧一声刺耳的响，停 2.5 秒。然后耳边叫你的名字
  // 窄屏（手机竖着，和 ui.scare 同一个判断）：16:10 的歪头图会把眼睛裁掉 → 换 _sq，整张放在黑里（contain）
  const narrowScr = () => (root.innerWidth || 1280) < (root.innerHeight || 720) * 1.05;
  const tiltSrc = () => (narrowScr() ? './img/scare/tilt_sq.jpg' : './img/scare/tilt.jpg');
  const TILT_FX = 'filter:grayscale(1) brightness(.5) contrast(1.25) blur(.6px);opacity:.9;';
  function tiltCss() {
    if (narrowScr()) return 'position:absolute;left:0;top:50%;width:100%;aspect-ratio:1/1;transform:translateY(-50%);object-fit:contain;' + TILT_FX +
      '-webkit-mask-image:radial-gradient(ellipse 48% 48% at 50% 48%,#000 50%,transparent 76%);mask-image:radial-gradient(ellipse 48% 48% at 50% 48%,#000 50%,transparent 76%)';
    return 'position:absolute;left:44%;top:6%;height:78%;aspect-ratio:16/10;object-fit:cover;' + TILT_FX +
      '-webkit-mask-image:radial-gradient(ellipse 38% 46% at 50% 46%,#000 35%,transparent 72%);mask-image:radial-gradient(ellipse 38% 46% at 50% 46%,#000 35%,transparent 72%)';
  }
  async function mirrorBlack(D, walk) {
    const U = ui(), A = audio();
    U.blackout?.(true, { text: '屏幕黑的时候，能照见你身后。', delay: 1200 }); A?.cut?.('silence');
    const srcP = probe('./img/scare/mirror_ghost.jpg').then((s) => { if (s) { try { WW.fx?.preload?.([s]); } catch (e) { /* ignore */ } } return s || ''; });
    try { A?.preload?.(['sting']); } catch (e) { /* ignore */ }
    await Promise.race([walk?.ended || walk || sleep(0), sleep(6500)]);
    await sleep(rand(3200, 4000));
    const src = await srcP;
    // 镜子里那张脸：整页的那一下（WW.fx.hit），全黑里浮出来，同一帧刺耳声，房间切到零，2.5 秒硬切回来
    const face = (box) => {
      const w = document.createElement('div');
      w.style.cssText = 'position:absolute;inset:0;background:#000';
      const im = new Image(); im.alt = '';
      if (src) { im.src = src; im.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:' + (narrowScr() ? 'contain' : 'cover'); }
      else {
        im.src = WW.safeMode ? './img/scare/peek_side_void.png' : tiltSrc();
        im.style.cssText = tiltCss();
      }
      w.append(im); box.append(w);
      return () => w.remove();
    };
    if (WW.fx?.hit) {
      buzz(260);
      const h = WW.fx.hit(src ? { black: true, hush: true, ms: 2500, image: src, imageFit: narrowScr() ? 'contain' : 'cover', motion: ['stop', 'zoom'], sound: 'sting', after: 'snap' }
        : { black: true, hush: true, ms: 2500, motion: 'stop', sound: 'sting', after: 'snap', content: face });
      await Promise.race([h?.done || sleep(2500), sleep(3200)]);
    } else {
      const g = document.createElement('div');
      g.setAttribute('aria-hidden', 'true');
      g.style.cssText = 'position:fixed;inset:0;z-index:2147483200;background:#000;pointer-events:none;cursor:none';
      if (src) {
        const im = new Image(); im.src = src; im.alt = '';
        im.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:' + (narrowScr() ? 'contain' : 'cover');
        g.append(im);
      } else {
        // 没有那张图：黑屏里倒映出来的、你右肩后面歪着头的一张脸（灰，从黑里浮出来）
        const im = new Image(); im.src = WW.safeMode ? './img/scare/peek_side_void.png' : tiltSrc(); im.alt = '';
        im.style.cssText = tiltCss();
        g.append(im);
      }
      document.body.append(g);
      A?.sting?.({ pre: 0, gain: WW.safeMode ? -12 : -2, hold: 2.6 }); buzz(260);
      await sleep(2500);
      g.remove();
    }
    await sleep(600);
    await playVoice({ behind: true });
    await sleep(500);
    A?.cut?.('restore');
  }

  X.run = async function (D, opt = {}) {
    if (X.running || D.st.s5) return;
    X.running = true;
    const st = D.st;
    st.s5 = true; D.save();                       // 从这一刻起关掉页面，就是「你走以后」
    bus().emit('story:climax', { phase: 'start', from: opt.from || 'start' });
    const C = chat(), U = ui(), L = U.live, S = stage(), A = audio(), dm = L?.danmaku;
    C.chatterOn = false; C.stopChatter(); C.bumpEpoch?.();
    U.chat?.setOptions?.(null);
    U.chat?.typing?.(false);
    D.crowdOn = false;
    dm?.clear?.(0);
    try { S?.peekAuto?.(false); } catch (e) { /* ignore */ }

    // 0s 章节卡「{名字}」，3 秒
    await chapterCard(D);

    // 送她走那条路：椅子已经空了
    if (opt.from === 'steps') { S?.hideHer?.(true); WW.atmos?.toStep?.(8); }
    S?.typing?.(false); A?.pen?.(false);
    // ② 她的本子（手部机位）
    await diaryScene(D);
    await sleep(rand(6500, 9000));                           // 回到直播画面：她接着写，没人说话
    // ③ 她把屏幕共享给你 → ④ 「现在.jpg」，刷新的那一帧你身后响起脚步声
    const walk = await shareScene(D);
    S?.hideHer?.(true); WW.atmos?.toStep?.(8);             // 她离开椅子：atmos 的第 8 步（椅子空了）
    dm?.freeze?.();
    setTimeout(() => dm?.clear?.(1600), 600);
    // ⑤ 黑屏（镜子）→ 静 → 鬼图 → 耳边叫你的名字
    await mirrorBlack(D, walk);
    // ⑥ 页面回来。输入框自己一个字一个字打「我在」：全剧唯一的选择
    U.blackout?.(false);
    U.chat?.setInput?.({ enabled: true, placeholder: '' });
    await sleep(rand(3800, 5200));                           // 页面回来了，什么都没有：静四五秒
    if (U.chat?.superchat) U.chat.superchat('在吗', '在吗', { ms: 16000, avatar: 'zaima' }); else C.show('在吗', '在吗', { avatar: 'zaima' });
    const how = await zaimaAsk(D);
    bus().emit('story:climax', { phase: 'answer', how });
    // B：送走过她、名字一次没应、删掉了「我在」
    if (how === 'refused' && st.sendoffYes && !(st.nameAns > 0)) {
      await endingB(D, null);
      bus().emit('story:climax', { phase: 'after', ending: 'B' });
      end(D, { ending: 'B' });
      return;
    }
    if (how === 'refused') await refusedPath(D);
    else {
      st.answered = true; st.answeredHow = how; D.save();
      setTimeout(() => crowd(how === 'answered' ? '回了就算答应' : '它自己发出去了'), 500);
      await sleep(2600);
      // 你说了「我在」。她也说：叫着你的名字，就在你身后
      await Promise.race([WW.voice?.line?.('here', { behind: true, close: true }) || sleep(0), sleep(4200)]);
      await sleep(2600);
    }
    await approachEnd(D);
    U.blackout?.(false);
    bus().emit('story:climax', { phase: 'after', ending: 'A' });
    end(D, { ending: 'A' });
  };

  // ---------- 下播：1031 天来第一次 ----------
  function addRestart(where) {
    const host = document.querySelector(where === 'endcard' ? '#cover-endcard .ec-in, .cv-endcard .ec-in' : '#cover-offline .ec-in');
    if (!host || host.querySelector('.ww-restart')) return !!host;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ww-restart'; b.textContent = '重新开始';
    b.style.cssText = 'margin-top:18px;padding:6px 16px;border:1px solid rgba(255,255,255,.35);border-radius:999px;background:rgba(0,0,0,.25);color:rgba(255,255,255,.82);font:500 13px/1.4 inherit;cursor:pointer;pointer-events:auto;letter-spacing:.06em';
    b.addEventListener('click', (e) => { e.stopPropagation(); WW.director?.askRestart?.(); });
    host.append(b);
    return true;
  }
  function keepRestart(where) { let n = 0; const t = setInterval(() => { if (addRestart(where) || ++n > 40) clearInterval(t); }, 500); }
  X.addRestart = addRestart;
  X.keepRestart = keepRestart;
  function fmtDur(ms) { const s = Math.max(1, Math.round(ms / 1000)); const m = Math.floor(s / 60); return m ? `${m}分${s % 60}秒` : `${s}秒`; }
  const hhmm = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  function end(D, o = {}) {
    const st = D.st, U = ui(), L = U.live;
    st.ended = true; st.endedAt = now(); st.ending = o.ending || st.ending || 'A'; D.save();
    D.hold = true;                                // 之后什么都不再反应
    const durMin = Math.max(1, Math.round((now() - WW.clock.streamStart) / 60000));
    const h = Math.floor(durMin / 60), m = durMin % 60;
    const watched = fmtDur(now() - (D.sessionT0 || now()));
    stage()?.setVisible?.(false);
    stage()?.shot?.('empty');
    L?.cover?.('endcard');
    setViewers(1);
    L?.endcard?.show?.({
      durText: `直播已结束 · 本次直播${h}小时${m}分`,
      next: o.ending !== 'C',                    // 结局 C：她走了，没有下一场
      total: 1,
      top: o.ending === 'C' && WW.endc?.endTop ? WW.endc.endTop(st, watched) : [{ name: '在吗', dur: '24744小时' }, { name: st.name || '你', dur: watched, note: st.refused ? '没有答应' : undefined }],
      ...(o.ending === 'C' ? { total: 2 } : {}),
    });
    // 「本场直播于 {HH:MM} 结束」：真的结束的那一刻（和聊天里最后几条的时间对得上）
    {
      const box = document.querySelector('#cover-endcard .ec-in');
      if (box) {
        const p = document.createElement('div');
        p.className = 'ec-ended';
        p.textContent = `本场直播于${hhmm(st.endedAt || Date.now())}结束`;
        p.style.cssText = 'margin-top:.5em;font-size:.86em;opacity:.62;letter-spacing:.06em';
        const h3 = box.querySelector('h3'); if (h3) h3.after(p); else box.prepend(p);
        // 结束以后聊天里还有人发（余波，就结束后那一两分钟）：结束时间跟着最后一条走，不会比聊天里最后的时间早；
        // 两分钟以后定住（之后再有什么动静，结束时间也不再变）
        const list = document.getElementById('chat');
        if (list && 'MutationObserver' in root && Date.now() - (st.endedAt || Date.now()) < 120000) {
          const mo = new MutationObserver((ms) => { if (ms.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && (n.classList?.contains('msg') || n.querySelector?.('.msg'))))) p.textContent = `本场直播于${hhmm(Date.now())}结束`; });
          mo.observe(list, { childList: true, subtree: true });
          root.setTimeout(() => mo.disconnect(), Math.max(0, 120000 - (Date.now() - (st.endedAt || Date.now()))));
        }
      }
    }
    U.chat?.setInput?.({ enabled: false, placeholder: '直播已结束' });
    audio()?.music?.stop?.();
    audio()?.far?.(true);
    U.members?.add?.(meAsMember(st));
    bumpFollow(U);
    // B：聊天框那里一直显示「寞寞 正在输入…」，永远不发出来
    if (o.ending === 'B') { U.chat?.typing?.(true, '寞寞'); root.setInterval(() => U.chat?.typing?.(true, '寞寞'), 4000); }
    // 切出去时标签页标题变成「在吗」，只一次
    const t0 = document.title;
    const onVis = () => {
      if (document.hidden) document.title = '在吗';
      else { document.title = t0; document.removeEventListener('visibilitychange', onVis); }
    };
    document.addEventListener('visibilitychange', onVis);
    bus().emit('story:ended', { ending: st.ending });
    // 回放页顶上那张一直转圈的「【切片】第{day}天 · {名字}」：过一会儿处理完了（director.chapterDone）
    root.setTimeout(() => { try { D.chapterDone?.(); } catch (e) { /* ignore */ } }, 25000 + Math.random() * 15000);
    X.running = false;
  }
  X.end = end;

  function firstImage(urls) {
    return new Promise((res) => {
      const go = (i) => { if (i >= urls.length - 1) return res(urls[urls.length - 1]); const im = new Image(); im.onload = () => res(urls[i]); im.onerror = () => go(i + 1); im.src = urls[i]; };
      go(0);
    });
  }
  X.firstImage = firstImage;
  // 下一场晚自习：还没到今晚九点就是「今晚」，过了就是「明晚」
  function nextLabel() { return new Date().getHours() < 21 ? '今晚21:00' : '明晚21:00'; }
  X.nextLabel = nextLabel;

  function meAsMember(st) {
    return {
      name: st.name, avatar: st.avatar || 'default', joinedDay: WW.clock.dayNumber(), level: st.gifts ? 1 : 0,
      first: st.firstMsg || '', last: st.refused ? '（没有答应）' : (st.byeLine || st.lastMsg || st.firstMsg || ''), lastDay: WW.clock.dayNumber(),
      state: 'offline', regular: false, since: st.firstAt || now(),
    };
  }
  function bumpFollow(U) { try { U.setFollowers?.('+1'); } catch (e) { /* ignore */ } }

  // ---------- 余波：之后再打开 ----------
  X.aftermath = async function ({ revisit, left }) {
    const D = WW.director, st = D.st, U = ui(), L = U.live, C = chat();
    if ((st.ending === 'C' || st.endingC) && WW.endc?.aftermath) return WW.endc.aftermath({ revisit, left });   // 结局 C（ending_c.js）
    if (left && !st.ended) { st.ended = true; st.left = true; st.endedAt = st.lastLeave || now(); D.save(); }
    const name = st.name || '';
    U.members?.set?.((D.data.members || []).concat([meAsMember(st)]));
    // 余波里，会员名单最底下有一个已注销的灰色账号：你试过的第一个名字
    const rej = WW.nickname?.rejected?.(localStorage) || [];
    const firstRej = rej.find((x) => !['profanity', 'sexual', 'political', 'hate_violence'].includes(x.category));
    if (firstRej) U.members?.add?.({ name: firstRej.name, avatar: 'default', joinedDay: WW.clock.dayNumber(), level: 0, first: '', last: '', lastDay: WW.clock.dayNumber(), state: 'deleted', deleted: true });
    WW.vod?.init(D, { aftermath: true, left: !!st.left });
    try { D.dolls?.(6); D.vodGuard?.(); D.chapterName?.(); } catch (e) { /* ignore */ }
    WW.haunt?.init(D, { aftermath: true });
    const h = new Date().getHours(), mi = new Date().getMinutes();
    const liveNow = h === 21 && mi < 30;
    if (liveNow) return aftermathLive(D);
    // 不在晚自习时间：下线页
    stage()?.setVisible?.(false);
    stage()?.shot?.('empty');
    // 下线页：真实房间，屋里那些人，多了一个（图还没做好就用原来的空房间）
    const dayNow = (WW.lightNow?.() || 'night') === 'day';
    firstImage([`./img/scene/realcam_empty${dayNow ? '_day' : ''}.jpg`, './img/scene/realcam_empty.jpg', dayNow ? './img/room/room_endcard_day.jpg' : './img/room/room_endcard.jpg'])
      .then((u) => L?.setCoverImage?.('offline', u));
    L?.offline?.({ title: '主播不在', sub: `下次晚自习：${nextLabel()}` });
    L?.cover?.('offline');
    // 重来：页脚 / 设置里的「清除本站观看记录」（UI）
    L?.setCount?.(1);
    U.viewers?.set?.([{ name, avatar: st.avatar, state: 'online' }]);
    U.viewers?.setHeadCount?.(1);
    U.chat?.setInput?.({ enabled: false, placeholder: '直播已结束' });
    // 第一次碰页面：真人声从你这边说「你回来啦，{名字}。」
    const hello = () => { ['pointerdown', 'keydown'].forEach((e) => removeEventListener(e, hello, true)); setTimeout(() => WW.voice?.line?.('welcome', { close: true }), 900); };
    if (revisit) ['pointerdown', 'keydown'].forEach((e) => addEventListener(e, hello, true));
    // 弹幕区停在上次下播的地方：你说过的话，最后一句是她用你的第一条弹幕说的
    const tail = lastSession(D);
    for (const m of tail) U.chat?.push?.(m, { quiet: true });
    U.chat?.notice?.('直播已结束');
    U.chat && (U.chat.historyProvider = chat().historyProvider());
    audio()?.far?.(true);
    audio()?.music?.stop?.();
  };

  // 晚上 21:00–21:30：直播开着，还是她的样子，回弹幕用的是你的口气。在线名单里有你，「观看中」。
  function aftermathLive(D) {
    const st = D.st, U = ui(), L = U.live, C = chat();
    L?.setBadge?.({ day: WW.clock.dayNumber(), start: new Date().setHours(21, 0, 0, 0) });
    L?.cover?.('none');
    const vs = [{ name: '在吗', avatar: 'zaima', state: 'watching' }, { name: st.name, avatar: st.avatar, state: 'online' }];
    U.viewers?.set?.(vs); U.viewers?.setHeadCount?.(2); L?.setCount?.(2);
    setTimeout(async () => {
      stage()?.gaze?.('camera', { hold: 2600, blink: false });
      await C.herType('你来啦', { raw: true, force: true, glance: false });
      const echo = D.echoLine ? D.echoLine([], 2) : '';
      if (echo) setTimeout(() => C.herType(echo, { raw: true, force: true }), 4200);
    }, 2500);
    for (const n of D.REGULARS) C.silent.add(n);
    C.mimic = true; C.chatterOn = false;
    D.sticky(st.stickyLine || (D.echoLine ? D.echoLine() : ''));
    // 歌单第一首的曲名变成你的第一条弹幕，速度慢 3%
    { const t = D.echoLine ? D.echoLine() : ''; if (t) audio()?.music?.retitle?.(0, t, 'now'); }
    audio()?.music?.play?.(0, { list: 'now' });
    audio()?.music?.rate?.(0.97);
    const B = bus();
    B.on('chat:send', ({ text }) => { if (st.name) C.send(text, st.name); });
    B.on('player:said', ({ rec }) => C.respond(rec, 'chat'));
    U.chat?.setInput?.({ enabled: true });
  }

  function lastSession(D) {
    const st = D.st;
    const out = (st.msgs || []).slice(-24).map((m) => ({ user: st.name, text: m.text, self: true, kind: 'self', time: new Date(m.at), avatar: st.avatar }));
    const echoT = D.echoLine ? D.echoLine([], 2) : '';
    if (echoT) out.push({ user: '寞寞', text: echoT, kind: 'her', avatar: 'her', badge: undefined, time: new Date(st.endedAt || now()) });
    if (st.refused) out.push({ user: '寞寞', text: '上次你没回我', kind: 'her', avatar: 'her', badge: undefined, time: new Date(st.endedAt || now()) });
    return out;
  }
  // 余波的历史：往上翻能看到你上次发的每一句，夹在那场的弹幕里
  function afterHistory(D) {
    const base = chat().historyProvider();
    let first = true;
    return async (cur) => {
      if (first) {
        first = false;
        const st = D.st;
        const msgs = (st.msgs || []).map((m) => ({ user: st.name, text: m.text, self: true, kind: 'self', time: new Date(m.at), avatar: st.avatar }));
        const echoT2 = D.echoLine ? D.echoLine([], 2) : '';
        if (echoT2) msgs.push({ user: '寞寞', text: echoT2, kind: 'her', time: new Date(st.endedAt || now()) });
        return { msgs, cursor: 0 };
      }
      return base(cur);
    };
  }

  WW.climax = X;
})(window);
