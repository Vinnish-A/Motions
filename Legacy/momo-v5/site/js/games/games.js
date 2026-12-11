// 互动玩法（小游戏）+ 肩上三把火。WW.games.start(kind, opts) → Promise<{result:'win'|'lose'|'quit', detail}>
// kind: 'muto' 一二三木头人 · 'diff' 找不同 · 'hanky' 丢手绢 · 'focus' 专注力训练 · 'bixian' 请笔仙（深夜限定）
// 每个玩法在 js/games/<kind>.js 里，第一次用到时由这里加载。样式由这里注入（<style id="wwg-css">）。
// 和别的模块只通过 WW.* 的可选调用说话：舞台、声音、弹幕、导演哪个不在都不报错，只是少一样东西。
(function (root) {
  'use strict';
  const WW = (root.WW = root.WW || {});
  if (WW.games && WW.games.__wwg) return;
  const doc = root.document;
  const me = doc.currentScript && doc.currentScript.src;
  const BASE = me ? new URL('../../', me).href : new URL('./', root.location.href).href;
  const VER = '2';
  const asset = (p) => BASE + String(p).replace(/^\.?\//, '');
  const bus = () => WW.bus;
  const emit = (e, p) => { try { bus()?.emit(e, p); } catch (err) { /* ignore */ } };
  const ui = () => WW.ui || {};
  const S = () => WW.stage || null;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const QUIT = { quit: true };
  const phone = () => root.innerWidth < 760;
  const coarse = () => !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches);

  const G = {
    __wwg: true, base: BASE, asset, running: null, _defs: {},
    // lead 可以改：恐怖静帧的候选（先到先用）；没有就用 img/games/ 里自己渲的
    // 全黑的眼睛用户觉得滑稽，不吓人：只在安全模式里用（安全模式本来就轻）；平时是真眼睛 + 黑泪
    config: {
      // 窄屏（手机竖着，和 ui.scare 同一个判断）：16:10 的图会把眼睛裁掉 → 用 _sq
      get scare() { const q = (root.innerWidth || 1280) < (root.innerHeight || 720) * 1.05 ? '_sq' : ''; return WW.safeMode ? [`img/scare/void_tears${q}.png`, `img/scare/void${q}.png`] : [`img/scare/real_tears${q}.png`, `img/scare/real${q}.png`]; },
      collage: ['img/collage/peekshot.jpg', 'img/collage/chairface.jpg'],
      peekArt: { top: 'img/scare/peek_top.png', topVoid: 'img/scare/peek_top_void.png', side: 'img/scare/peek_side.png', sideVoid: 'img/scare/peek_side_void.png' },
      behind: ['img/scene/behind_you_figure.jpg'],
    },
  };
  WW.games = G;
  // 玩法的说明文字（2D 和 3D 版共用）：只讲怎么玩，怪事一个字都不解释。短句里不用逗号，要停顿就空一格
  G.copy = {
    hanky: {
      title: '丢手绢',
      steps: ['大家坐成一圈 一个人拿着手绢在圈外绕', '歌停了 手绢落在谁身后 谁就要回头去捡', '轮到你拿手绢时 绕一圈 丢在别人身后'],
      // 每一轮开头的大字（2.5 秒后淡掉，留在底栏）。第 2 轮的只在手绢落下的那一刻出（3 秒的窗口里）
      round: { 1: '听 歌停了看手绢落在谁身后', 2: '手绢落在你身后 就点回头', 3: '轮到你了 拖着头像绕圈 停在谁身后就丢下' },
      foot: { before: '丢手绢的时候 <b>别出声</b>', r2: '歌一停 就<b>听</b>', r3: '拖着头像绕圈 停在谁身后就<b>丢下</b>', r3keys: '也可以点人 或者按 ← →' },
      turn: '回头', drop: '丢下',
      // 3D 版（js/games/vr/hanky3d.js）：规则一样，操作不一样。*Phone 是手机上的写法，没有就用上面那份
      vr: {
        steps: ['大家坐成一圈 一个人拿着手绢在圈外绕', '歌停了 手绢落在谁身后 谁就要回头去捡', '轮到你拿手绢时 绕一圈 丢在别人身后'],
        round: { 1: '听 歌停了看手绢落在谁身后', 2: '手绢落在你身后 按↓回头', 3: '轮到你了 按←→绕圈 按空格丢下' },
        roundPhone: { 2: '手绢落在你身后 就点回头', 3: '轮到你了 点◀▶绕圈 停在谁身后就丢下' },
        foot: { before: '丢手绢的时候 <b>别出声</b>', r2: '歌一停 就<b>听</b>', r3: '按←→绕圈走 停在谁身后 按空格<b>丢下</b>' },
        footPhone: { r3: '点◀▶绕圈走 停在谁身后就<b>丢下</b>' },
        look: '拖一拖或者按←→ 可以看看四周',
        lookPhone: '手指拖一拖 可以看看四周',
      },
    },
  };

  // ------------------------------------------------------------------ 小工具
  const el = (tag, attrs, ...kids) => {
    const n = doc.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : doc.createTextNode(String(c)));
    return n;
  };
  G._el = el;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const loadImg = (src) => new Promise((res) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  G.loadImg = loadImg;
  // 候选图里第一张能加载的
  G.firstImg = async function (list) { for (const p of [].concat(list || [])) { if (!p) continue; const im = await loadImg(/^(https?:|data:|blob:)/.test(p) ? p : asset(p)); if (im) return im; } return null; };
  G.light = () => (WW.lightNow ? WW.lightNow() : (S()?.lighting === 'day' ? 'day' : ((h) => (h >= 7 && h < 17 ? 'day' : 'night'))(new Date().getHours())));
  G.st = () => WW.director?.st || {};
  G.myName = () => G.st().name || ui().chat?.self?.()?.name || '你';
  G.myAvatar = function () {
    const self = ui().chat?.self?.() || {};
    const av = self.avatar || G.st().avatar || 'default';
    return ui()._?.avatarUrl ? ui()._.avatarUrl(av, self.name) : asset('img/ui/av-' + (/^[a-z0-9]+$/.test(av) ? av : 'default') + '.svg');
  };
  G.avatarOf = function (name, av) { return ui()._?.avatarUrl ? ui()._.avatarUrl(av, name) : asset('img/ui/av-default.svg'); };
  G.hash = function (s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  // 是不是在捣乱（骂人 / 串子 / 玩梗）：导演那套规则优先
  G.isTroll = function (t) {
    t = String(t || '').trim();
    if (!t) return false;
    if (WW.director?.usableLine) return !WW.director.usableLine(t);
    return /(傻|操|草泥|cnm|sb|nmsl|去死|哈{4,}|666|awsl|yyds|绝绝子|鸡你太美|典|急了|孝)/i.test(t);
  };
  G.available = function (kind) {
    if (kind === 'bixian') { const h = new Date().getHours(); return h >= 18 || h < 6; }
    return ['muto', 'diff', 'hanky', 'focus'].includes(kind);
  };

  // ------------------------------------------------------------------ 加载各个玩法
  const loading = {};
  function load(kind) {
    if (G._defs[kind]) return Promise.resolve(true);
    if (loading[kind]) return loading[kind];
    loading[kind] = new Promise((res) => {
      const s = el('script', { src: asset('js/games/' + kind + '.js?v=' + VER) });
      s.onload = () => res(!!G._defs[kind]);
      s.onerror = () => { delete loading[kind]; res(false); };
      doc.head.append(s);
    });
    return loading[kind];
  }
  G._def = (kind, fn) => { G._defs[kind] = fn; };
  G.preload = (kinds) => Promise.all([].concat(kinds || ['muto', 'diff', 'hanky', 'focus', 'bixian']).map(load));

  // ------------------------------------------------------------------ 样式
  const CSS = `
.wwg-panel{position:fixed;z-index:95;display:flex;flex-direction:column;background:var(--card,#fff);color:var(--ink,#1f2329);
  border:1px solid var(--line,#e4e7eb);border-radius:10px;box-shadow:0 4px 14px rgba(15,20,30,.12),0 24px 60px -24px rgba(15,20,30,.38);
  font-family:var(--sans,system-ui,sans-serif);overflow:hidden;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.wwg-panel *{box-sizing:border-box}
.wwg-panel.has-notch{border-bottom-right-radius:0}
.wwg-end{position:absolute;inset:0;z-index:70;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:rgba(248,249,250,.96);text-align:center;padding:12px 18px;animation:wwgIn .18s ease both}
.wwg-end .k{font-size:13px;letter-spacing:.2em;color:var(--ink-3,#8a919c)}
.wwg-end b{font-size:clamp(24px,3vw,32px);font-weight:700;letter-spacing:.06em;color:var(--ink,#1f2329)}
.wwg-end p{margin:0;font-size:15px;color:var(--ink-2,#5b6470)}
.wwg-end.is-lose b{color:var(--live,#d9473a)}
.wwg-shim{position:fixed;z-index:96;background:var(--card,#fff);border:1px solid var(--line,#e4e7eb);border-left:0;border-top:0;border-radius:0 0 10px 0;box-shadow:0 24px 60px -24px rgba(15,20,30,.38);touch-action:none}
.wwg-panel.is-in{animation:wwgIn .22s var(--ease,ease) both}
@keyframes wwgIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.wwg-panel.is-popup{animation:wwgPop .3s cubic-bezier(.2,1.5,.4,1) both}
.wwg-panel.is-wait{visibility:hidden;pointer-events:none}
.wwg-panel.is-paused .wwg-body::after{content:"已暂停";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:.5em 1.2em;border-radius:.5em;background:rgba(20,24,30,.78);color:#fff;font-size:18px;letter-spacing:.2em;z-index:60;pointer-events:none}
.wwg-pop{position:absolute;left:3%;top:14%;width:38%;z-index:35;background:rgba(255,255,255,.97);color:var(--ink,#1f2329);border-radius:.8em;box-shadow:0 1em 2.6em rgba(10,16,26,.4),0 0 0 1px rgba(0,0,0,.06);animation:wwgPop .3s cubic-bezier(.2,1.5,.4,1) both;overflow:hidden;font-size:14px}
.wwg-pop .wwg-intro{position:static;inset:auto;background:none;padding:1.3em 1.3em .7em;gap:.6em}
.wwg-pop .wwg-intro .k{font-size:.85em}.wwg-pop .wwg-intro h3{font-size:1.55em}.wwg-pop .wwg-intro p{font-size:1em;line-height:1.55}
.wwg-pop .wwg-btn{height:2.6em;padding:0 1.5em;font-size:1.1em;border-radius:.5em}
.wwg-pop-x{display:block;margin:0 auto .8em;border:0;background:none;color:var(--ink-3,#8a919c);font-size:.9em;cursor:pointer;padding:.3em .8em}
@media (max-width:759px){
.wwg-pop{left:3%;right:3%;top:4%;width:auto;max-height:92%;overflow:auto;font-size:13px!important;border-radius:10px}
.wwg-pop .wwg-intro{padding:.7em .9em .2em;gap:.25em}
.wwg-pop .wwg-intro .k{font-size:11px}.wwg-pop .wwg-intro h3{font-size:18px;line-height:1.25}.wwg-pop .wwg-intro p{font-size:12.5px;line-height:1.4}
.wwg-pop .wwg-intro .sub{font-size:11px;margin:0}
.wwg-pop .wwg-btn{height:38px;min-width:128px;font-size:16px}
.wwg-pop-x{min-height:34px;min-width:96px;margin:0 auto .2em;font-size:13px;padding:0 1.2em}
}
@keyframes wwgPop{from{opacity:0;transform:scale(.84)}to{opacity:1;transform:none}}
.wwg-pop.is-nudge{animation:wwgNudge .8s ease-in-out 3}
.wwg-intro.is-nudge .wwg-btn{animation:wwgNudgeBtn .8s ease-in-out 3}
@keyframes wwgNudge{0%,100%{transform:none;box-shadow:0 1em 2.6em rgba(10,16,26,.4),0 0 0 1px rgba(0,0,0,.06)}50%{transform:scale(1.035);box-shadow:0 1em 2.6em rgba(10,16,26,.4),0 0 0 4px rgba(61,112,150,.55)}}
@keyframes wwgNudgeBtn{0%,100%{transform:none}50%{transform:scale(1.08);box-shadow:0 0 0 5px rgba(61,112,150,.3)}}
.wwg-head{flex:none;display:flex;align-items:center;gap:10px;padding:10px 12px 10px 16px;border-bottom:1px solid var(--line,#e4e7eb);background:var(--paper-2,#f8f9fa);min-height:52px}
.wwg-tag{flex:none;font-size:12.5px;font-weight:600;color:var(--accent-ink,#2d5877);background:var(--accent-soft,#e6eef4);padding:3px 8px;border-radius:5px;letter-spacing:.04em}
.wwg-title{font-size:clamp(17px,1.6vw,20px);font-weight:600;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wwg-info{margin-left:auto;font-size:15px;color:var(--ink-2,#545b66);font-variant-numeric:tabular-nums;white-space:nowrap}
.wwg-quit{flex:none;height:36px;padding:0 14px;border-radius:6px;border:1px solid var(--line-2,#d3d8de);background:var(--card,#fff);color:var(--ink-2,#545b66);font-size:14.5px;cursor:pointer}
.wwg-quit:hover{color:var(--ink,#1f2329);border-color:#bcc3cc}
/* 「不玩了」不好使：第一次变红「不行」，第二次字化成「……」、按钮没了 */
.wwg-quit,.wwg-pop-x{transition:background-color .08s,color .08s,border-color .08s}
.wwg-quit[hidden],.wwg-pop-x[hidden]{display:none!important}
.wwg-quit.is-no,.wwg-pop-x.is-no{background:#b3261e!important;border-color:#b3261e!important;color:#fff!important;font-weight:700;letter-spacing:.4em;padding-left:calc(14px + .4em)}
.wwg-pop-x.is-no{border-radius:6px}
.wwg-quit.is-melt,.wwg-pop-x.is-melt{animation:wwgMelt .5s ease-in forwards;pointer-events:none}
@keyframes wwgMelt{0%{filter:none;letter-spacing:.02em;opacity:1}100%{filter:blur(3px);letter-spacing:.9em;opacity:.15}}
.wwg-quit.is-dots,.wwg-pop-x.is-dots{animation:wwgDots 1.5s ease-out forwards;pointer-events:none;letter-spacing:.2em}
@keyframes wwgDots{0%{filter:blur(3px);opacity:.2}30%{filter:none;opacity:1}62%{opacity:1;max-width:120px}100%{opacity:0;max-width:0;padding:0;border-width:0;margin:0}}
.wwg-quit.is-dots{overflow:hidden;white-space:nowrap}
.wwg-ghost{position:fixed;z-index:400;pointer-events:none;line-height:0}
.wwg-ghost img{display:block;width:100%;height:auto}
.wwg-panel.wwg-shake,.wwg-pop.wwg-shake{animation:wwgJolt .38s linear}
@keyframes wwgJolt{0%{transform:none}12%{transform:translate(-11px,4px)}28%{transform:translate(9px,-5px)}46%{transform:translate(-6px,2px)}66%{transform:translate(4px,-2px)}100%{transform:none}}
.wwg-body{position:relative;flex:1;min-height:0;overflow:hidden;touch-action:none}
.wwg-foot{flex:none;min-height:50px;display:flex;align-items:center;justify-content:center;gap:12px;padding:8px 16px;border-top:1px solid var(--line,#e4e7eb);font-size:clamp(16px,1.5vw,19px);color:var(--ink-2,#545b66);text-align:center}
.wwg-foot b{color:var(--ink,#1f2329)}
.wwg-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:44px;padding:0 22px;border-radius:8px;border:1px solid var(--accent,#3c6e91);background:var(--accent,#3c6e91);color:#fff;font-size:17px;font-weight:600;cursor:pointer;touch-action:manipulation}
.wwg-btn:hover{background:#2f5b7c}
.wwg-btn.ghost{background:var(--card,#fff);color:var(--ink,#1f2329);border-color:var(--line-2,#d3d8de)}
.wwg-btn[disabled]{opacity:.5;cursor:default}
.wwg-intro{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px 24px;background:rgba(248,249,250,.96);text-align:center;z-index:20}
.wwg-intro .k{font-size:14px;color:var(--ink-3,#8a919c);letter-spacing:.06em}
.wwg-intro h3{margin:0;font-size:clamp(24px,2.6vw,32px);font-weight:700;letter-spacing:.04em;color:var(--ink,#1f2329)}
.wwg-intro p{margin:0;max-width:34em;font-size:clamp(16px,1.5vw,19px);line-height:1.65;color:var(--ink-2,#545b66)}
.wwg-intro .sub{font-size:14px;color:var(--ink-3,#8a919c)}
.wwg-intro .wwg-ph{white-space:nowrap}
.wwg-cap{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);max-width:92%;padding:6px 16px;border-radius:6px;background:rgba(14,16,20,.74);color:#f3f4f6;
  font-size:clamp(18px,2vw,24px);line-height:1.45;letter-spacing:.06em;text-align:center;z-index:30;pointer-events:none}
.wwg-sc{position:absolute;left:12px;right:12px;top:10px;z-index:31;border-radius:8px;overflow:hidden;box-shadow:0 6px 20px -8px rgba(0,0,0,.35);pointer-events:none;max-width:560px;margin:0 auto}
.wwg-sc .h{display:flex;align-items:center;gap:8px;padding:6px 12px;background:var(--sc,#2a60b2);color:#fff;font-size:14px}
.wwg-sc .h img{width:24px;height:24px;border-radius:50%;background:#fff}
.wwg-sc .h em{margin-left:auto;font-style:normal;opacity:.85;font-size:12px}
.wwg-sc .b{padding:10px 14px;background:color-mix(in srgb,var(--sc,#2a60b2) 14%,#fff);color:var(--ink,#1f2329);font-size:clamp(19px,2vw,24px);font-weight:600;letter-spacing:.04em}
.wwg-sc.is-del .b{color:var(--ink-3,#8a919c);font-weight:400;font-size:17px}
.wwg-toast{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);padding:12px 24px;border-radius:10px;background:rgba(20,24,30,.86);color:#fff;font-size:clamp(20px,2.4vw,28px);font-weight:600;letter-spacing:.06em;z-index:32;pointer-events:none;white-space:nowrap}
.wwg-toast.ok{background:rgba(61,154,106,.94)}
.wwg-toast.warn{background:rgba(209,67,67,.94)}
html.wwg-lock{overflow:hidden}
.wwg-cover{position:fixed;z-index:94;background:#07080a;pointer-events:none}
.wwg-shake{animation:wwgShake .32s linear}
@keyframes wwgShake{20%{transform:translate(-8px,3px)}40%{transform:translate(7px,-4px)}60%{transform:translate(-5px,-2px)}80%{transform:translate(4px,3px)}}
html.safe-mode .wwg-shake{animation:none}
/* 肩上三把火 */
.wwg-fl{position:relative;display:inline-block;width:46px;height:36px;margin:0 2px 0 4px;flex:none;vertical-align:middle}
.wwg-fl-av{position:absolute;left:10px;top:8px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 0 0 1px var(--line-2,#d3d8de);object-fit:cover}
.wwg-f{position:absolute;width:8px;height:11px;transform-origin:50% 100%}
.wwg-f::before{content:"";position:absolute;inset:0;border-radius:50% 50% 45% 45% / 62% 62% 38% 38%;background:radial-gradient(ellipse at 50% 78%,#fff6d8 0 22%,#ffc35a 42%,#ff7a2e 78%,rgba(255,90,40,0) 100%);
  animation:wwgFlick 1.3s ease-in-out infinite;transform-origin:50% 100%}
.wwg-f::after{content:"";position:absolute;left:50%;bottom:-2px;width:2px;height:3px;margin-left:-1px;background:#6b5a4a;border-radius:1px;opacity:.75}
.wwg-f.f1{left:19px;top:-4px}
.wwg-f.f2{left:2px;top:17px;transform:rotate(-12deg)}
.wwg-f.f3{left:36px;top:17px;transform:rotate(12deg)}
.wwg-f.f2::before{animation-delay:-.4s}.wwg-f.f3::before{animation-delay:-.85s}
@keyframes wwgFlick{0%,100%{transform:scale(1,1)}30%{transform:scale(.92,1.08) skewX(3deg)}55%{transform:scale(1.05,.94) skewX(-2deg)}80%{transform:scale(.96,1.04)}}
html.safe-mode .wwg-f::before{animation:none}
.wwg-f.is-out::before{background:none;animation:none}
.wwg-f.is-out::after{background:#9aa0a8;height:4px}
.wwg-f.is-dying::before{animation:wwgDie .7s ease-in forwards}
@keyframes wwgDie{0%{transform:scale(1)}40%{transform:scale(.6,1.3);opacity:.9}100%{transform:scale(.05,.3);opacity:0}}
.wwg-smoke{position:absolute;left:1px;bottom:8px;width:6px;height:6px;border-radius:50%;background:rgba(150,156,164,.55);animation:wwgSmoke 1.6s ease-out forwards;pointer-events:none}
@keyframes wwgSmoke{to{transform:translate(3px,-16px) scale(2.6);opacity:0}}
body.webfull .wwg-fl-av{box-shadow:0 0 0 1px rgba(255,255,255,.25)}
/* 全屏（铺满整页的一层）：电脑上 documentElement 进浏览器全屏，手机 / 不支持的只铺满页面。见 G.fs */
.wwg-panel.is-fs{position:fixed;left:0;top:0;right:auto;width:100vw;height:100vh;height:100dvh;border:0;border-radius:0;box-shadow:none;box-sizing:border-box;
  padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);animation:none}
.wwg-panel.is-fs.wwg-fs-top{top:auto;bottom:0;height:auto;max-height:62vh;max-height:62dvh;padding-top:0;box-shadow:0 -18px 40px -20px rgba(0,0,0,.6)}
.wwg-panel.is-fs.wwg-fs-top .wwg-body{width:min(100%,980px);margin:0 auto}
.wwg-panel.is-fs.wwg-fs-behind{right:auto;width:calc(100vw * (1 - var(--ps,.2)));padding-right:0;box-shadow:6px 0 22px -8px rgba(0,0,0,.55)}
.wwg-fsbg{position:fixed;inset:0;z-index:93;background:#000;pointer-events:none}
html.wwg-fs{scrollbar-gutter:auto}
html.wwg-fs-stage #player-slot{z-index:94!important;background:transparent!important}
html.wwg-fs-stage #player{box-shadow:none}
/* 开局卡里的分步规则 */
.wwg-steps{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:.55em;text-align:left;max-width:30em;counter-reset:wwgs}
.wwg-steps li{position:relative;padding-left:2.1em;font-size:clamp(16px,1.5vw,19px);line-height:1.5;color:var(--ink-2,#545b66);counter-increment:wwgs}
.wwg-steps li::before{content:counter(wwgs);position:absolute;left:0;top:.12em;width:1.45em;height:1.45em;border-radius:50%;background:var(--accent,#3c6e91);color:#fff;font-size:.85em;font-weight:700;line-height:1.45em;text-align:center}
/* 每一轮开头的一句大字（说的是现在该干什么）：过 2.5 秒淡掉，留在底下那一行 */
.wwg-prompt{position:absolute;left:50%;top:13%;transform:translateX(-50%);width:max-content;max-width:92%;word-break:keep-all;text-wrap:balance;padding:.45em 1.1em;border-radius:10px;background:rgba(14,17,24,.84);color:#f6f2e8;
  font-size:clamp(22px,2.8vw,34px);font-weight:700;letter-spacing:.08em;line-height:1.35;text-align:center;z-index:44;pointer-events:none;box-shadow:0 10px 30px -10px rgba(0,0,0,.7);animation:wwgPrIn .28s ease-out both}
.wwg-prompt.is-out{animation:wwgPrOut .5s ease-in forwards}
@keyframes wwgPrIn{from{opacity:0;transform:translate(-50%,8px)}to{opacity:1;transform:translateX(-50%)}}
@keyframes wwgPrOut{to{opacity:0;transform:translate(-50%,-6px)}}
@media (max-width:759px){.wwg-prompt{font-size:20px;top:9%;letter-spacing:.04em}.wwg-steps li{font-size:15px}}
/* 只在空格处换行（短句里拿空格当停顿）：字幕、底栏、提示、结束卡、开局卡、醒目留言都不在词中间断开，实在放不下才硬断。
   字幕和提示框是 left:50% + translate 摆的：不写 max-content 的话只有半个面板宽，手机上四个字一行（2026-12-09 试玩） */
.wwg-cap,.wwg-foot,.wwg-toast,.wwg-end,.wwg-intro,.wwg-sc .b,.wwg-prompt{word-break:keep-all;overflow-wrap:break-word;text-wrap:balance}
.wwg-cap{width:max-content}
.wwg-toast{white-space:normal;width:max-content;max-width:92%}
/* 很窄的手机上标题栏放不下：「互动玩法」那个标签让给标题（邀请的「邀请」留着） */
@media (max-width:419px){.wwg-tag:not(.is-invite){display:none}}
/* 请笔仙全屏：纸和问题一起居中，纸不要大得没边 */
.wwg-bixian.is-fs .wwg-body{justify-content:center;align-items:stretch;padding:clamp(14px,2.6vw,44px);gap:clamp(16px,2vw,36px)}
.wwg-bixian.is-fs .wwg-bx-board{flex:0 1 min(1280px,calc((100dvh - 190px) * 4 / 3))}
.wwg-bixian.is-fs .wwg-bx-side{width:clamp(280px,22vw,360px)}
@media (max-width:759px){.wwg-bixian.is-fs .wwg-body{padding:8px}.wwg-bixian.is-fs .wwg-bx-board{flex:1 1 auto}.wwg-bixian.is-fs .wwg-bx-side{width:auto}}
.wwg-fc-jump img{max-width:2400px;max-height:1350px;margin:auto}
/* overlay：头和底栏浮在正文上面（3D 的游戏用：画布铺满整层） */
.wwg-panel.is-fs.wwg-fs-ov{display:block;background:#000}
.wwg-fs-ov .wwg-body{position:absolute;inset:0}
.wwg-fs-ov .wwg-head{position:absolute;left:0;right:0;top:0;z-index:60;border:0;background:linear-gradient(rgba(0,0,0,.55),rgba(0,0,0,0));color:#f3f4f6;padding-top:calc(10px + env(safe-area-inset-top,0px))}
.wwg-fs-ov .wwg-info{color:rgba(243,244,246,.85)}
.wwg-fs-ov .wwg-foot{position:absolute;left:0;right:0;bottom:0;z-index:60;border:0;background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.5));color:#f3f4f6;text-shadow:0 1px 3px #000;pointer-events:none;padding-bottom:calc(8px + env(safe-area-inset-bottom,0px))}
.wwg-fs-ov .wwg-foot b{color:#fff}
.wwg-fs-ov .wwg-foot button,.wwg-fs-ov .wwg-foot a{pointer-events:auto}
`;
  function injectCss() {
    if (doc.getElementById('wwg-css')) return;
    doc.head.append(el('style', { id: 'wwg-css', text: CSS }));
  }
  G.css = function (id, text) { if (!doc.getElementById(id)) doc.head.append(el('style', { id, text })); };
  injectCss();

  // ------------------------------------------------------------------ 声音
  // 合成的声音都先离线渲成 AudioBuffer，再交给 WW.audio.voice（走页面的音量和人声/近处通道）。
  // 「身后」的声音用 HRTF PannerNode 放在听者背后（戴耳机才明显）。
  const A = (G.audio = {});
  let ownCtx = null;
  A.ctx = function () {
    const a = WW.audio;
    if (a && a.started && a.ctx) return a.ctx;
    if (!ownCtx) {
      const C = root.AudioContext || root.webkitAudioContext;
      if (!C) return null;
      try { ownCtx = new C(); } catch (e) { return null; }
      const wake = () => { if (ownCtx.state !== 'running') ownCtx.resume().catch(() => null); };
      for (const t of ['pointerdown', 'keydown', 'touchend']) root.addEventListener(t, wake, true);
    }
    return ownCtx;
  };
  const cache = new Map();
  A.render = function (key, sec, build, ch = 2) {
    if (cache.has(key)) return cache.get(key);
    const OC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    if (!OC) return Promise.resolve(null);
    const sr = 44100;
    const p = (async () => {
      try { const oc = new OC(ch, Math.ceil(sr * sec), sr); build(oc, sr); return await oc.startRendering(); } catch (e) { console.warn('[games] render', key, e); return null; }
    })();
    cache.set(key, p);
    return p;
  };
  const db = (v) => Math.pow(10, v / 20);
  // play(buf | url, {gain(dB), pan, close, behind, rate})
  A.play = async function (src, o = {}) {
    let buf = src;
    if (!buf) return null;
    const ctx = A.ctx();
    if (!ctx) return null;
    if (typeof src === 'string') {
      if (!o.behind && !o.rate) {
        if (WW.voice?.clip && !o.raw) return { ended: WW.voice.clip(src, { close: o.close, pan: o.pan, gain: o.gain }), stop() {} };
        if (WW.audio?.started) return WW.audio.voice(src, { close: o.close, pan: o.pan, gain: o.gain });
      }
      buf = await A.decode(src);
      if (!buf) return null;
    }
    if (!o.behind && !o.rate && WW.audio?.started && WW.audio.voice) return WW.audio.voice(buf, { close: o.close, pan: o.pan, gain: o.gain });
    try {
      if (ctx.state !== 'running') await Promise.race([ctx.resume(), sleep(200)]);
      const s = ctx.createBufferSource(); s.buffer = buf;
      if (o.rate) s.playbackRate.value = o.rate;
      const g = ctx.createGain(); g.gain.value = db(o.gain || 0);
      let tail = g;
      if (o.behind && ctx.createPanner) {
        const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1;
        const x = o.behindSide || 0;
        if (p.positionX) { p.positionX.value = x; p.positionY.value = -0.1; p.positionZ.value = 0.9; } else p.setPosition(x, -0.1, 0.9);
        g.connect(p); tail = p;
      } else if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); g.connect(p); tail = p; }
      tail.connect(ctx.destination);
      s.connect(g); s.start();
      const ended = new Promise((r) => { s.onended = () => r(true); });
      return { ended, stop() { try { s.stop(); } catch (e) { /* ignore */ } } };
    } catch (e) { return null; }
  };
  // 从 off 秒开始的一段（暂停后接着放）
  A.slice = function (buf, off) {
    const ctx = A.ctx();
    if (!ctx || !buf || !(off > 0.01)) return buf;
    const st = Math.min(buf.length - 1, Math.floor(off * buf.sampleRate)), n = Math.max(1, buf.length - st);
    try { const out = ctx.createBuffer(buf.numberOfChannels, n, buf.sampleRate); for (let c = 0; c < buf.numberOfChannels; c++) out.getChannelData(c).set(buf.getChannelData(c).subarray(st)); return out; } catch (e) { return buf; }
  };
  A.decode = function (url) {
    const k = 'url:' + url;
    if (cache.has(k)) return cache.get(k);
    const p = (async () => {
      try {
        const ctx = A.ctx(); if (!ctx) return null;
        const ab = await fetch(/^(https?:|blob:|data:)/.test(url) ? url : asset(url)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))));
        return await new Promise((res, rej) => { const q = ctx.decodeAudioData(ab, res, rej); if (q && q.catch) q.catch(rej); });
      } catch (e) { cache.delete(k); return null; }
    })();
    cache.set(k, p);
    return p;
  };
  function noise(oc, sec) { const b = oc.createBuffer(1, Math.ceil(oc.sampleRate * sec), oc.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  function env(oc, g, t, a, peak, dec, shape = 'exp') {
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
    if (shape === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); else g.gain.linearRampToValueAtTime(0, t + a + dec);
  }
  A.synth = {
    // 八音盒（自己写的小调，3/4 拍）：一个音 = 基音 + 金属感的高泛音（衰得快）+ 很轻的机械咔哒
    musicBox(o = {}) {
      const bpm = o.bpm || 104, det = o.detune || 0, k = Math.pow(2, det / 1200);
      const beat = 60 / bpm;
      const N = { E3: 164.81, F3: 174.61, G3: 196, A3: 220, D3: 146.83, E4: 329.63, F4: 349.23, G4: 392, Gs4: 415.3, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25 };
      const mel = [['A4', 1], ['C5', 1], ['E5', 1], ['D5', 2], ['C5', 1], ['B4', 1], ['Gs4', 1], ['B4', 1], ['E4', 3],
        ['F4', 1], ['A4', 1], ['C5', 1], ['B4', 1.5], ['A4', 0.5], ['Gs4', 1], ['A4', 1], ['E5', 1], ['D5', 0.5], ['C5', 0.5], ['A4', 3]];
      const bass = ['A3', 'F3', 'E3', 'E3', 'D3', 'E3', 'A3', 'A3'];
      const total = mel.reduce((s, m) => s + m[1], 0) * beat + 2.6;
      return A.render('mbox:' + bpm + ':' + det, total, (oc) => {
        const out = oc.createGain(); out.gain.value = 0.55;
        const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.dull ? 3200 : 6500;
        // 旧八音盒有点走音：慢慢的抖
        out.connect(lp); lp.connect(oc.destination);
        const tine = (f, t, amp, pan) => {
          const p = oc.createStereoPanner(); p.pan.value = pan; p.connect(out);
          for (const [mul, a, dec] of [[1, 1, 1.6], [2.0, 0.22, 0.55], [5.4, 0.12, 0.12], [8.9, 0.05, 0.05]]) {
            const os = oc.createOscillator(); os.type = 'sine';
            const wob = 1 + Math.sin(t * 1.7) * 0.0025;
            os.frequency.setValueAtTime(f * mul * k * wob, t);
            const g = oc.createGain(); env(oc, g, t, 0.003, amp * a, dec); os.connect(g); g.connect(p); os.start(t); os.stop(t + dec + 0.1);
          }
          const nb = oc.createBufferSource(); nb.buffer = noise(oc, 0.03);
          const bp = oc.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3800; bp.Q.value = 2;
          const ng = oc.createGain(); env(oc, ng, t, 0.001, amp * 0.06, 0.02); nb.connect(bp); bp.connect(ng); ng.connect(p); nb.start(t);
        };
        let t = 0.05, bar = 0, inBar = 0;
        for (const [n, len] of mel) {
          if (inBar === 0 && bass[bar]) tine(N[bass[bar]], t, 0.18, -0.2);
          tine(N[n], t, 0.32, 0.15);
          t += len * beat; inBar += len;
          if (inBar >= 3 - 1e-6) { inBar = 0; bar++; }
        }
      });
    },
    // 手绢落地：一小团布的声音
    cloth() {
      return A.render('cloth', 0.6, (oc) => {
        const b = oc.createBufferSource(); b.buffer = noise(oc, 0.6);
        const bp = oc.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.7;
        const g = oc.createGain(); g.gain.setValueAtTime(0.0001, 0); g.gain.linearRampToValueAtTime(0.5, 0.025); g.gain.linearRampToValueAtTime(0.18, 0.09); g.gain.exponentialRampToValueAtTime(0.0001, 0.42);
        b.connect(bp); bp.connect(g); g.connect(oc.destination); b.start(0);
        const b2 = oc.createBufferSource(); b2.buffer = noise(oc, 0.3);
        const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
        const g2 = oc.createGain(); env(oc, g2, 0.02, 0.01, 0.9, 0.16); b2.connect(lp); lp.connect(g2); g2.connect(oc.destination); b2.start(0.02);
      }, 1);
    },
    // 拍肩：一下闷的
    tap() {
      return A.render('tap', 0.35, (oc) => {
        const o = oc.createOscillator(); o.frequency.setValueAtTime(140, 0); o.frequency.exponentialRampToValueAtTime(60, 0.12);
        const g = oc.createGain(); env(oc, g, 0, 0.004, 0.8, 0.16); o.connect(g); g.connect(oc.destination); o.start(0); o.stop(0.3);
        const b = oc.createBufferSource(); b.buffer = noise(oc, 0.2);
        const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
        const g2 = oc.createGain(); env(oc, g2, 0, 0.002, 0.35, 0.07); b.connect(lp); lp.connect(g2); g2.connect(oc.destination); b.start(0);
      }, 1);
    },
    // 平台的提示音：叮（对）/ 嘟（错）/ 软的失败音
    ding(f = 1320) {
      return A.render('ding' + f, 0.9, (oc) => {
        for (const [m, a, d] of [[1, 0.35, 0.7], [2.76, 0.08, 0.2]]) { const o = oc.createOscillator(); o.frequency.value = f * m; const g = oc.createGain(); env(oc, g, 0, 0.004, a, d); o.connect(g); g.connect(oc.destination); o.start(0); o.stop(0.85); }
      }, 1);
    },
    soft(kind = 'fail') {
      const notes = kind === 'fail' ? [[659, 0], [523, 0.14]] : kind === 'tick' ? [[880, 0]] : [[392, 0]];
      return A.render('soft' + kind, 0.6, (oc) => {
        for (const [f, t] of notes) { const o = oc.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const g = oc.createGain(); env(oc, g, t, 0.006, 0.22, 0.22); o.connect(g); g.connect(oc.destination); o.start(t); o.stop(t + 0.3); }
      }, 1);
    },
    // 动作检测的提示：像监控那样「嘀嘀」两下
    detect() {
      return A.render('detect', 0.5, (oc) => {
        for (const t of [0, 0.16]) { const o = oc.createOscillator(); o.type = 'square'; o.frequency.value = 1760; const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000; const g = oc.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.005); g.gain.setValueAtTime(0.12, t + 0.08); g.gain.linearRampToValueAtTime(0, t + 0.095); o.connect(lp); lp.connect(g); g.connect(oc.destination); o.start(t); o.stop(t + 0.1); }
      }, 1);
    },
    // 低低的一下 + 一口气（专注力训练第三关，她探头）
    thumpBreath() {
      return A.render('thumpbreath', 2.2, (oc) => {
        const o = oc.createOscillator(); o.frequency.setValueAtTime(58, 0); o.frequency.exponentialRampToValueAtTime(36, 0.5);
        const g = oc.createGain(); env(oc, g, 0, 0.01, 0.7, 0.55); o.connect(g); g.connect(oc.destination); o.start(0); o.stop(0.7);
        const b = oc.createBufferSource(); b.buffer = noise(oc, 1.6);
        const bp = oc.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(900, 0.5); bp.frequency.linearRampToValueAtTime(1500, 1.3); bp.Q.value = 0.9;
        const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3500;
        const g2 = oc.createGain(); g2.gain.setValueAtTime(0.0001, 0.5); g2.gain.linearRampToValueAtTime(0.11, 0.95); g2.gain.linearRampToValueAtTime(0.06, 1.35); g2.gain.linearRampToValueAtTime(0.0001, 2.0);
        b.connect(bp); bp.connect(lp); lp.connect(g2); g2.connect(oc.destination); b.start(0.5);
      }, 1);
    },
    // 一声合成的尖叫（叠在 WW.audio.sting 上）：锯齿波过元音共振峰，音高往上拽，带颤
    scream(o = {}) {
      const dur = o.dur || 1.15;
      return A.render('scream' + dur, dur + 0.2, (oc) => {
        const sh = oc.createWaveShaper(); const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * 3); } sh.curve = c;
        const out = oc.createGain(); out.gain.setValueAtTime(0.0001, 0); out.gain.linearRampToValueAtTime(0.5, 0.03); out.gain.setValueAtTime(0.5, dur * 0.6); out.gain.exponentialRampToValueAtTime(0.0001, dur);
        sh.connect(out); out.connect(oc.destination);
        const src = oc.createGain(); src.gain.value = 0.6;
        for (const [f0, det] of [[420, 0], [427, 0.4], [210, 0.2]]) {
          const os = oc.createOscillator(); os.type = 'sawtooth';
          os.frequency.setValueAtTime(f0 * 0.8, 0); os.frequency.exponentialRampToValueAtTime(f0 * 1.45, 0.25); os.frequency.linearRampToValueAtTime(f0 * 1.25, dur);
          const lfo = oc.createOscillator(); lfo.frequency.value = 6.5 + det; const lg = oc.createGain(); lg.gain.value = f0 * 0.035; lfo.connect(lg); lg.connect(os.frequency);
          os.connect(src); os.start(0); lfo.start(0); os.stop(dur + 0.05); lfo.stop(dur + 0.05);
        }
        const nb = oc.createBufferSource(); nb.buffer = noise(oc, dur); const ng = oc.createGain(); ng.gain.value = 0.25; nb.connect(ng); ng.connect(src); nb.start(0);
        for (const [f, q, a] of [[850, 6, 1], [1250, 7, 0.8], [2700, 8, 0.5], [3600, 9, 0.3]]) { const bp = oc.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const g = oc.createGain(); g.gain.value = a * 2.2; src.connect(bp); bp.connect(g); g.connect(sh); }
      });
    },
    // 「不行」：闷的一下，贴着你（低频往下掉 + 一点木头的闷响，过一点饱和，别软）
    thud() {
      return A.render('thud', 0.9, (oc) => {
        const sh = oc.createWaveShaper(); const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * 2.6); } sh.curve = c;
        const out = oc.createGain(); out.gain.value = 0.85; sh.connect(out); out.connect(oc.destination);
        const o = oc.createOscillator(); o.frequency.setValueAtTime(96, 0); o.frequency.exponentialRampToValueAtTime(40, 0.16); o.frequency.exponentialRampToValueAtTime(31, 0.62);
        const g = oc.createGain(); g.gain.setValueAtTime(0.0001, 0); g.gain.linearRampToValueAtTime(1.15, 0.005); g.gain.exponentialRampToValueAtTime(0.0001, 0.72);
        o.connect(g); g.connect(sh); o.start(0); o.stop(0.78);
        const b = oc.createBufferSource(); b.buffer = noise(oc, 0.16);
        const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650;
        const g2 = oc.createGain(); env(oc, g2, 0, 0.002, 0.75, 0.09); b.connect(lp); lp.connect(g2); g2.connect(sh); b.start(0);
      }, 1);
    },
    // 挂钟的一下「嗒」：一记很干的木壳咔哒（高处一个窄共振）+ 下面一点点闷响
    clock() {
      return A.render('clock', 0.18, (oc) => {
        const out = oc.createGain(); out.gain.value = 0.9; out.connect(oc.destination);
        for (const [f, q, gn, dec] of [[3150, 18, 0.9, 0.035], [1720, 9, 0.45, 0.05], [420, 3, 0.35, 0.06]]) {
          const b = oc.createBufferSource(); b.buffer = noise(oc, 0.01);
          const bp = oc.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
          const g = oc.createGain(); env(oc, g, 0, 0.0008, gn * 6, dec); b.connect(bp); bp.connect(g); g.connect(out); b.start(0);
        }
      }, 1);
    },
    // 脖子拧过头的「咔……咯咯」：一串不匀的骨节响（越来越密），过一个窄带
    creak() {
      return A.render('creak', 0.8, (oc) => {
        const out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
        const bp = oc.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(820, 0); bp.frequency.linearRampToValueAtTime(1350, 0.7); bp.Q.value = 4.5; bp.connect(out);
        let t = 0.004, k = 0;
        while (t < 0.68) {
          const b = oc.createBufferSource(); b.buffer = noise(oc, 0.006);
          const g = oc.createGain(); env(oc, g, t, 0.0005, (k === 0 ? 1.6 : 0.5 + Math.random() * 0.8), 0.004 + Math.random() * 0.006); b.connect(g); g.connect(bp); b.start(t);
          t += k === 0 ? 0.09 : Math.max(0.009, 0.05 * Math.pow(0.86, k) * (0.6 + Math.random() * 0.8)); k++;
        }
      }, 1);
    },
    // 一口气：慢慢从鼻子呼出来，就在耳边
    breath() {
      return A.render('breath', 2.0, (oc) => {
        const b = oc.createBufferSource(); b.buffer = noise(oc, 2.0);
        const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 260;
        const bp = oc.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(1400, 0); bp.frequency.linearRampToValueAtTime(780, 1.6); bp.Q.value = 0.7;
        const g = oc.createGain(); g.gain.setValueAtTime(0.0001, 0); g.gain.linearRampToValueAtTime(0.3, 0.05); g.gain.linearRampToValueAtTime(0.36, 0.3); g.gain.linearRampToValueAtTime(0.22, 0.85); g.gain.exponentialRampToValueAtTime(0.0001, 1.9);
        const lfo = oc.createOscillator(); lfo.frequency.value = 8.5; const lg = oc.createGain(); lg.gain.value = 0.035; lfo.connect(lg); lg.connect(g.gain); lfo.start(0);
        b.connect(hp); hp.connect(bp); bp.connect(g); g.connect(oc.destination); b.start(0);
      }, 1);
    },
    // 小孩的脚步（木地板）：脚跟一下闷的 + 鞋底蹭一下；i 换四种
    step(i = 0) {
      i %= 4;
      return A.render('step' + i, 0.3, (oc) => {
        const b = oc.createBufferSource(); b.buffer = noise(oc, 0.3);
        const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = [430, 540, 370, 480][i]; lp.Q.value = 1.3;
        const g = oc.createGain(); g.gain.setValueAtTime(0.0001, 0); g.gain.linearRampToValueAtTime(0.95, 0.004); g.gain.exponentialRampToValueAtTime(0.05, 0.05); g.gain.exponentialRampToValueAtTime(0.0001, 0.2);
        b.connect(lp); lp.connect(g); g.connect(oc.destination); b.start(0);
        const o = oc.createOscillator(); o.frequency.setValueAtTime(140 + i * 9, 0); o.frequency.exponentialRampToValueAtTime(70, 0.08);
        const g2 = oc.createGain(); env(oc, g2, 0, 0.003, 0.5, 0.09); o.connect(g2); g2.connect(oc.destination); o.start(0); o.stop(0.15);
        const b2 = oc.createBufferSource(); b2.buffer = noise(oc, 0.1);
        const bp = oc.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400 + i * 300; bp.Q.value = 0.8;
        const g3 = oc.createGain(); env(oc, g3, 0.012, 0.01, 0.08, 0.06); b2.connect(bp); bp.connect(g3); g3.connect(oc.destination); b2.start(0.012);
      }, 1);
    },
    // 火灭：很轻的「呼」
    puff() {
      return A.render('puff', 0.5, (oc) => {
        const b = oc.createBufferSource(); b.buffer = noise(oc, 0.5);
        const hp = oc.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.setValueAtTime(2400, 0); hp.frequency.linearRampToValueAtTime(900, 0.35); hp.Q.value = 0.6;
        const g = oc.createGain(); g.gain.setValueAtTime(0.0001, 0); g.gain.linearRampToValueAtTime(0.16, 0.04); g.gain.exponentialRampToValueAtTime(0.0001, 0.4);
        b.connect(hp); hp.connect(g); g.connect(oc.destination); b.start(0);
      }, 1);
    },
  };
  A.vibrate = (p) => { try { if (coarse() && navigator.vibrate) navigator.vibrate(p); } catch (e) { /* ignore */ } };
  // 撕裂声：WW.audio.sting + 自己的尖叫层；安全模式更轻
  A.scare = async function (o = {}) {
    const safe = !!WW.safeMode;
    const gain = o.gain != null ? o.gain : safe ? -16 : -5;
    try { WW.audio?.sting?.({ gain, dur: o.dur || 0.55 }); } catch (e) { /* ignore */ }
    if (o.scream !== false) { const b = await A.synth.scream(); A.play(b, { gain: safe ? -14 : -3, close: true, pan: 0.0001 }); }
    A.vibrate(safe ? 0 : 300);
  };

  // ------------------------------------------------------------------ 面板
  function playerEl() { return doc.getElementById('player'); }
  function bringPlayer() {
    const p = playerEl();
    if (!p || doc.body.classList.contains('webfull')) return;
    const r = p.getBoundingClientRect();
    const vh = root.innerHeight;
    const top = phone() ? 0 : 66;
    if (p.closest('#mini-dock') || r.top < 0 || r.bottom > vh || r.top > top + 40) root.scrollTo({ top: Math.max(0, root.scrollY + r.top - top), behavior: 'instant' });
  }
  G.bringPlayer = bringPlayer;
  function coverRect(o = {}) {
    const vw = root.innerWidth, vh = root.innerHeight;
    const p = playerEl();
    const r = p ? p.getBoundingClientRect() : { left: 0, top: 0, width: vw, height: vh * 0.6, right: vw, bottom: vh * 0.6 };
    // peekStrip（0..0.4）：右边留一条直播画面不盖住，她可以从面板边上探出头来（专注力训练）
    const ps = clamp(+o.peekStrip || 0, 0, 0.4);
    if (phone()) {
      const top = clamp(r.top, 0, vh * 0.3);
      const h = clamp(Math.max(r.height, o.phoneH ? o.phoneH * vh : vh - top), 200, vh - top);
      return { left: 0, top, width: ps ? Math.round(vw * (1 - ps)) : vw, height: h };
    }
    if (ps && p) {
      const h = Math.max(r.height, Math.min(o.minH || 0, vh - 24));
      const top = clamp(r.top + r.height / 2 - h / 2, 8, Math.max(8, vh - 8 - h));
      return { left: Math.max(12, r.left), top, width: Math.round(r.width * (1 - ps)) - Math.max(0, 12 - r.left), height: Math.min(h, vh - 16) };
    }
    const w = Math.max(r.width, Math.min(o.minW || 0, vw - 24));
    const h = Math.max(r.height, Math.min(o.minH || 0, vh - 24));
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const left = clamp(cx - w / 2, 12, Math.max(12, vw - 12 - w));
    const top = clamp(cy - h / 2, 8, Math.max(8, vh - 8 - h));
    return { left, top, width: Math.min(w, vw - 24), height: Math.min(h, vh - 16) };
  }
  function stripRect(o = {}) {
    const vw = root.innerWidth;
    const p = playerEl();
    const r = p ? p.getBoundingClientRect() : { left: 0, top: 0, width: vw, height: 300, bottom: 300 };
    if (phone()) return { left: 0, top: r.bottom, width: vw, height: null };
    const w = Math.min(r.width - 24, o.maxW || 760);
    return { left: r.left + (r.width - w) / 2, top: null, bottom: root.innerHeight - r.bottom + 12, width: w, height: null };
  }
  G.coverRect = coverRect;

  // ------------------------------------------------------------------ 全屏（2026-12-09 用户：「小游戏不全屏没有感觉」）
  // 点「开始」（用户手势）：documentElement 进浏览器全屏——不是面板，这样 WW.fx.hit、照片眼睛、探头、头发、toast 这些共用的层照样盖在上面。
  // 面板变成铺满整页的一层（g.fsOn）。手机、iOS、全屏失败：只铺满页面。Esc / 退出全屏不算输也不算松手，游戏接着在铺满的那层里玩。
  // 游戏结束 / 不玩了：只有是我们进的全屏才退出来。G.fsOwned：我们的全屏（开着的时候 + 结束后 1.5 秒），
  // meta、导演、记录都不把这次全屏 / 窗口变化当成玩家自己做的
  const FS = (G.fs = { owned: false, entered: false, shiftAt: -1e9, clearT: 0 });
  Object.defineProperty(G, 'fsOwned', { get: () => FS.owned, enumerable: true });
  const fsEl = () => doc.fullscreenElement || doc.webkitFullscreenElement || null;
  FS.isOn = () => !!fsEl();
  FS.can = () => {
    const de = doc.documentElement;
    if (phone() || coarse()) return false;                 // 手机：只铺满页面
    if (!(de.requestFullscreen || de.webkitRequestFullscreen)) return false;
    return doc.fullscreenEnabled !== false || !!doc.webkitFullscreenEnabled;
  };
  FS.enter = function () {
    clearTimeout(FS.clearT); clearTimeout(FS.exitT); FS.exiting = false; FS.owned = true; FS.shiftAt = performance.now();
    if (fsEl() || !FS.can()) return Promise.resolve(false);    // 已经是全屏（玩家自己开的）：不动它，结束也不退
    const de = doc.documentElement;
    FS.entered = true;
    try {
      const p = de.requestFullscreen ? de.requestFullscreen({ navigationUI: 'hide' }) : de.webkitRequestFullscreen();
      return Promise.resolve(p).then(() => true, () => { FS.entered = false; return false; });
    } catch (e) { FS.entered = false; return Promise.resolve(false); }
  };
  FS.release = function () {
    clearTimeout(FS.clearT);
    FS.clearT = setTimeout(() => { if (!G._fsCtx) FS.owned = false; }, 1500);
  };
  FS.exit = function () {
    const mine = FS.entered && fsEl() === doc.documentElement;
    FS.entered = false;
    if (!mine) { FS.release(); return; }
    // 退出是异步的：等「已经退出」那一下 fullscreenchange 到了再开始数 1.5 秒（慢的机器上要一两秒），最多等 6 秒
    FS.shiftAt = performance.now(); FS.exiting = true;
    clearTimeout(FS.clearT); clearTimeout(FS.exitT);
    FS.exitT = setTimeout(() => { if (FS.exiting) { FS.exiting = false; FS.release(); } }, 6000);
    try { const p = doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.(); if (p && p.catch) p.catch(() => { FS.exiting = false; FS.release(); }); } catch (e) { FS.exiting = false; FS.release(); }
  };
  // 刚进 / 刚出全屏、窗口刚变：这一下的指针移动、离开画布是排版跳了，不是玩家动了
  FS.settling = (ms = 700) => performance.now() - FS.shiftAt < ms;
  const onFsChange = () => {
    FS.shiftAt = performance.now();
    if (fsEl()) return;
    FS.entered = false;
    if (FS.exiting) { FS.exiting = false; clearTimeout(FS.exitT); FS.release(); }
  };
  doc.addEventListener('fullscreenchange', onFsChange);
  doc.addEventListener('webkitfullscreenchange', onFsChange);
  root.addEventListener('resize', () => { if (FS.owned) FS.shiftAt = performance.now(); });
  // 舞台的镜头放大了多少（keepFaceSize）；她的头在画面里的位置（0..1）
  G.camZ = function () {
    try { const c = WW.stage._cam, r = playerEl().getBoundingClientRect(); return c.view && c.view.enabled ? c.view.fullWidth / Math.max(r.width, r.height * 16 / 9) : 1; } catch (e) { return 1; }
  };
  G.faceFrac = function () {
    try {
      const st = WW.stage, h = st._rig.nb('head'), v = h.getWorldPosition(h.position.clone()).project(st._cam);
      return isFinite(v.x) && isFinite(v.y) ? [clamp((v.x + 1) / 2, 0, 1), clamp((1 - v.y) / 2, 0, 1)] : null;
    } catch (e) { return null; }
  };

  // 一个游戏会话
  function makeCtx(kind, opts) {
    const g = { kind, opts: opts || {}, alive: true, quitting: false, detail: {}, ends: [], timers: new Set(), offs: [] };
    let quitRes;
    g.quitP = new Promise((_, rej) => { quitRes = rej; });
    g.quitP.catch(() => null);
    const aborters = new Set();
    g.check = () => { if (!g.alive) throw QUIT; };
    // ---- 游戏时钟：页面藏起来（切走标签页）时整局停住，回来接着走
    // g.now() 不算暂停的时间；g.sleep / g.later / g.wait 的计时、g.every 的循环、g.track 的声音都会停
    const pz = { at: 0, total: 0, on: [], off: [] };
    g.paused = false;
    g.now = () => (g.paused ? pz.at : performance.now()) - pz.total;
    // 玩家在不在：鼠标、键盘、手指（G.start 里接上）。g.idle() 是多久没动静了（游戏时间，切走不算）；g.inputs 开始以后动了几下
    g.lastInput = g.now(); g.inputs = 0;
    g.idle = () => g.now() - g.lastInput;
    const ptimer = (ms, fn) => {
      const t = { left: Math.max(0, +ms || 0), id: 0, t0: 0 };
      t.run = () => { t.t0 = performance.now(); t.id = setTimeout(() => { g.timers.delete(t); fn(); }, t.left); };
      t.hold = () => { clearTimeout(t.id); t.left = Math.max(0, t.left - (performance.now() - t.t0)); };
      t.cancel = () => { clearTimeout(t.id); g.timers.delete(t); };
      g.timers.add(t);
      if (!g.paused) t.run();
      return t;
    };
    g.clear = (t) => { if (t && t.cancel) t.cancel(); };
    g.sleep = (ms) => new Promise((res, rej) => {
      if (!g.alive) return rej(QUIT);
      const t = ptimer(ms, () => { aborters.delete(ab); res(); });
      const ab = () => { t.cancel(); rej(QUIT); };
      aborters.add(ab);
    });
    // 等一个 promise，但「不玩了」可以打断
    g.wait = (p, maxMs) => new Promise((res, rej) => {
      if (!g.alive) return rej(QUIT);
      const ab = () => rej(QUIT); aborters.add(ab);
      let t = null;
      if (maxMs) t = ptimer(maxMs, () => { aborters.delete(ab); res(undefined); });
      Promise.resolve(p).then((v) => { g.clear(t); aborters.delete(ab); res(v); }, () => { g.clear(t); aborters.delete(ab); res(undefined); });
    });
    g.later = (ms, fn) => ptimer(ms, () => { if (g.alive) { try { fn(); } catch (e) { if (e !== QUIT) console.warn(e); } } });
    // 循环：暂停时不跑
    g.every = (ms, fn) => { const id = setInterval(() => { if (g.alive && !g.paused) { try { fn(); } catch (e) { console.warn(e); } } }, ms); g.offs.push(() => clearInterval(id)); return id; };
    g.onPause = (fn) => pz.on.push(fn);
    g.onResume = (fn) => pz.off.push(fn);
    g.pause = (why = 'hidden') => {
      if (!g.alive || g.paused) return;
      g.paused = true; pz.at = performance.now();
      for (const t of g.timers) t.hold();
      for (const f of pz.on) { try { f(why); } catch (e) { console.warn(e); } }
      g.panel?.root?.classList.add('is-paused');
      emit('game:pause', { kind, why });
    };
    g.resume = (why = 'visible') => {
      if (!g.alive || !g.paused) return;
      pz.total += performance.now() - pz.at; g.paused = false;
      for (const t of g.timers) t.run();
      for (const f of pz.off) { try { f(why); } catch (e) { console.warn(e); } }
      g.panel?.root?.classList.remove('is-paused');
      emit('game:resume', { kind, why });
    };
    // 会跟着暂停的声音：停的时候记住放到哪，回来从那儿接着放
    g.track = async (src, o = {}) => {
      const buf = typeof src === 'string' ? await A.decode(/^(https?:|data:|blob:)/.test(src) ? src : asset(src)) : src;
      if (!buf || !g.alive) return null;
      const h = { buf, off: 0, t0: 0, cur: null, stopped: false, gen: 0 };
      const startAt = (off) => {
        h.off = off; h.t0 = g.now(); const gen = ++h.gen;
        A.play(A.slice(buf, off), o).then((x) => { if (h.stopped || g.paused || gen !== h.gen) x?.stop?.(); else h.cur = x; });
      };
      h.stop = () => { h.stopped = true; h.gen++; h.cur?.stop?.(); h.cur = null; };
      h.ended = new Promise((r) => { h.endT = g.later(buf.duration * 1000 + 30, () => r(true)); });
      g.onPause(() => { if (h.stopped) return; h.cur?.stop?.(); h.cur = null; h.gen++; h.off += (pz.at - pz.total - h.t0) / 1000; h.t0 = g.now(); });
      g.onResume(() => { if (!h.stopped && h.off < buf.duration - 0.05) startAt(h.off); });
      g.onEnd(h.stop);
      if (g.paused) h.t0 = g.now(); else startAt(0);
      return h;
    };
    // 结果先定下来（面板关掉、后手开始前），给导演和弹幕用
    g.declare = (result, reason, extra) => {
      g.declared = { result, reason: reason || result };
      if (extra) Object.assign(g.detail, extra);
      emit('games:result', { kind, result, reason: g.declared.reason, detail: g.detail });
    };
    // 面板收掉（后手在直播画面里演，面板不挡着）。她先停下手里的小动作（喝水、伸懒腰……），后手演完再恢复
    g.restoreScroll = () => {
      if (g._sy0 == null) return;
      let y = g._sy0; g._sy0 = null;
      if (phone() && doc.body.classList.contains('route-live')) {
        // 手机：弹幕区顶边贴着播放器底边（跟 shell.js 点输入框时一样），弹幕和输入框都在屏幕里
        const col = doc.querySelector('.chat-col'), slot = doc.getElementById('player-slot');
        if (col && slot) y = Math.max(y, col.getBoundingClientRect().top + root.scrollY - slot.offsetHeight);
      }
      if (Math.abs(root.scrollY - y) > 2) root.scrollTo({ top: Math.max(0, y), behavior: 'instant' });
    };
    g.closePanel = (o = {}) => {
      g.fsOff();
      const r = g.panel?.root;
      if (r) { r.remove(); }
      g._cover?.remove(); g._cover = null;
      if (!doc.querySelector('.wwg-panel')) doc.documentElement.classList.remove('wwg-lock');
      g.restoreScroll();
      if (o.still !== false && S()) {
        g.S('recover', {});
        if (g.has('idle')) { g.S('idle', false); g.onEnd(() => { try { S()?.idle?.(true); } catch (e) { /* ignore */ } }); }
      }
    };
    // 结束卡：面板里盖一张「本局结束」+ 一句结果，停一会儿（用普通的 setTimeout：游戏已经被叫停了也照样能放完）
    g.endCard = (line, sub, o = {}) => {
      const body = g.panel?.body;
      if (!body || !body.isConnected) return Promise.resolve(false);
      body.querySelector('.wwg-end')?.remove();
      const c = el('div', { class: 'wwg-end' + (o.tone === 'lose' ? ' is-lose' : '') }, el('div', { class: 'k', text: o.kicker || '本局结束' }), el('b', { text: line || '' }), sub ? el('p', { text: sub }) : null);
      body.append(c);
      g._endShown = true;
      try { g.panel.foot.style.visibility = 'hidden'; } catch (e) { /* ignore */ }
      return new Promise((r) => setTimeout(() => r(true), o.ms || 1800));
    };
    // 已经收完了还来登记的（3D 加载完才发现被叫停、回头开 2D 面板的那种）：当场收掉
    g.onEnd = (fn) => { if (g._ended) { try { fn({ result: 'quit', reason: g.quitting || 'quit' }); } catch (e) { /* ignore */ } return; } g.ends.push(fn); };
    g.on = (target, evt, fn, o) => { target.addEventListener(evt, fn, o); g.offs.push(() => target.removeEventListener(evt, fn, o)); };
    g.quit = (why = 'button') => {
      if (!g.alive) return;
      g.alive = false; g.quitting = why;
      for (const ab of aborters) ab();
      aborters.clear();
      quitRes(QUIT);
    };
    // 玩家要走（按钮 / Esc / 弹幕里打「不玩了」）：不一定好使，见下面的 tryQuit。g.quit 本身是硬停（没人理超时、看门狗、安全模式）
    g.tryQuit = (why = 'button') => tryQuit(g, why);
    g.finish = () => { g.alive = false; for (const ab of aborters) ab(); aborters.clear(); };
    g.safe = () => !!WW.safeMode;
    g.round = (n, info = {}) => emit('games:round', Object.assign({ kind, round: n }, info));
    // 舞台：没有这个函数就什么都不做
    g.S = (name, ...args) => { try { const s = S(); return s && typeof s[name] === 'function' ? s[name](...args) : undefined; } catch (e) { console.warn('[games] stage.' + name, e); return undefined; } };
    g.has = (name) => !!(S() && typeof S()[name] === 'function');
    // 她转头去看某处（headTo 只认 camera / monitor / desk，window 用 gaze）
    g.look = (where, o = {}) => {
      if (where === 'window') return g.S('gaze', 'window', { hold: -1, follow: 0.9, slow: o.ms ? o.ms / 3200 : undefined });
      if (!where) return g.S('headTo', null);
      if (g.has('headTo')) return g.S('headTo', where, o);
      return g.S('gaze', where, { hold: -1 });
    };
    // 弹幕
    g.her = (text, o = {}) => {
      if (WW.chat?.herType) return WW.chat.herType(text, Object.assign({ force: true, raw: true }, o));
      return ui().chat?.push?.({ user: '寞寞', kind: 'her', text, avatar: 'her', time: Date.now() });
    };
    g.viewer = (user, text) => {
      if (WW.chat?.viewerSays) return WW.chat.viewerSays(user, text);
      return ui().chat?.push?.({ user, text, kind: 'viewer', time: Date.now() });
    };
    g.present = (user) => !(WW.chat?.silent && WW.chat.silent.has(user));
    g.system = (text, o) => ui().chat?.system?.(text, o);
    g.pat = async (side) => {
      g.system(`寞寞 拍了拍 ${G.myName()}`, { kind: 'pat' });
      const b = await A.synth.tap();
      A.play(b, { close: true, pan: side || (Math.random() < 0.5 ? -0.85 : 0.85), gain: 2 });
      A.vibrate(40);
    };
    // 醒目留言：平台的（弹幕区置顶）+ 面板里也钉一张（面板盖住弹幕的时候也看得见）
    g.superchat = (user, text, o = {}) => {
      const ms = o.ms || 30000;
      let id = null;
      try {
        if (ui().chat?.superchat) id = ui().chat.superchat(user, text, { ms, color: o.color, avatar: o.avatar });
        else if (WW.chat?.show) id = WW.chat.show(user, text);
        else id = ui().chat?.push?.({ user, text, kind: 'viewer', time: Date.now() });
      } catch (e) { /* ignore */ }
      let card = null;
      if (g.panel && o.inPanel !== false) {
        card = el('div', { class: 'wwg-sc', style: { '--sc': o.color || '#2a60b2' } },
          el('div', { class: 'h' }, el('img', { src: G.avatarOf(user, o.avatar), alt: '' }), el('span', { text: user }), el('em', { text: '醒目留言' })),
          el('div', { class: 'b', text }));
        (g.panel.body || g.panel.root).append(card);    // 放在面板正文里，别挡住「不玩了」
        g.later(Math.min(ms, o.panelMs || 9000), () => card.remove());
        g.onEnd(() => card.remove());
      }
      if (o.deleteAfter) {
        const del = () => {
          try { if (id != null) ui().chat?.replace?.(id, { kind: 'deleted', text: '该消息已被主播删除' }); } catch (e) { /* ignore */ }
          if (card) { card.classList.add('is-del'); card.querySelector('.b').textContent = '该消息已被主播删除'; }
        };
        setTimeout(del, o.deleteAfter);
      }
      return id;
    };
    // 她的字幕：面板盖住画面时打在面板里，不然打在直播画面上
    g.caption = (text, ms) => {
      ms = ms || Math.max(1800, [...String(text)].length * 260 + 1200);
      const covered = g.panel && g.panel.mode === 'cover';
      if (!covered && ui().live?.caption) { try { ui().live.caption(text, ms); return; } catch (e) { /* fall through */ } }
      const host = covered ? g.panel.body : playerEl();
      if (!host) return;
      const c = el('div', { class: 'wwg-cap', text });
      host.append(c);
      setTimeout(() => c.remove(), ms);
      g.onEnd(() => c.remove());
    };
    // 她的声音（预录）：url 或 audio/voice/games/<name>.mp3
    g.voice = (name, o = {}) => {
      const url = /[/.]/.test(name) ? name : 'audio/voice/games/' + name + '.mp3';
      // 身后的声音走站点的 behind()（跟着总音量）；没有才用自己的 HRTF
      if (o.behind && WW.audio?.started && WW.audio.behind) { try { return WW.audio.behind(asset(url), { gain: o.gain }); } catch (e) { /* fall through */ } }
      return A.play(asset(url), o);
    };
    g.toast = (text, cls = '', ms = 1400, host) => {
      const h = host || g.panel?.body || playerEl();
      if (!h) return null;
      const t = el('div', { class: 'wwg-toast ' + cls, text });
      h.append(t);
      setTimeout(() => t.remove(), ms);
      return t;
    };
    g.shake = (node) => { if (WW.safeMode || !node) return; node.classList.remove('wwg-shake'); void node.offsetWidth; node.classList.add('wwg-shake'); setTimeout(() => node.classList.remove('wwg-shake'), 400); };
    // 面板
    g.open = (o = {}) => {
      // 这局已经被叫停了（G.stop() 落在 3D 加载 / 测速的那几秒里）：不再开面板，免得留一块空的盖在直播上
      if (!g.alive) throw QUIT;
      const mode = o.mode || 'cover';
      g._sy0 = root.scrollY;
      bringPlayer();
      doc.documentElement.classList.add('wwg-lock');
      const quitBtn = el('button', { class: 'wwg-quit', type: 'button', text: '不玩了' });
      const title = el('span', { class: 'wwg-title', text: o.title || '' });
      const info = el('span', { class: 'wwg-info' });
      const head = el('div', { class: 'wwg-head' }, el('span', { class: 'wwg-tag' + (g.opts.popup ? ' is-invite' : ''), text: g.opts.popup ? '邀请' : '互动玩法' }), title, info, quitBtn);
      const body = el('div', { class: 'wwg-body' });
      const foot = el('div', { class: 'wwg-foot' });
      const rootEl = el('div', { class: `wwg-panel is-in wwg-${kind} wwg-mode-${mode}${g.opts.popup ? ' is-wait' : ''}`, role: 'dialog', 'aria-label': '互动玩法：' + (o.title || '') }, head, body, foot);
      if (o.noFoot) foot.hidden = true;
      doc.body.append(rootEl);
      // 手机 + peekStrip：面板右上角让出一条直播画面，画面下面用一块同色的补上（看起来是面板缺了一个角）
      const shim = phone() && o.peekStrip ? el('div', { class: 'wwg-shim', 'aria-hidden': 'true' }) : null;
      if (shim) { rootEl.classList.add('has-notch'); doc.body.append(shim); }
      if (g.quitGone) quitBtn.hidden = true;
      quitBtn.addEventListener('click', (e) => { e.stopPropagation(); g.tryQuit('button'); });
      // Esc 在我们的全屏里（或者刚退出来）：只是退出全屏，游戏接着玩，不算「不玩了」
      const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); if ((FS.entered && FS.isOn()) || (g._fs && FS.settling(600))) return; g.tryQuit('esc'); } };
      doc.addEventListener('keydown', onKey, true);
      let raf = 0, last = '', lastSt = '';
      g.fsMode = o.fs != null ? o.fs : mode === 'strip' ? 'top' : o.peekStrip ? 'behind' : 'full';
      if (o.peekStrip) rootEl.style.setProperty('--ps', String(clamp(+o.peekStrip || 0, 0, 0.4)));
      if (o.overlay) rootEl.classList.add('wwg-fs-ov-ready');
      // 全屏里直播画面放哪（只有要看着她玩的游戏）：'top' 面板上面那一块；'behind' 面板后面铺满（手机：顶上一条 16:9）
      const stageRect = (pr) => {
        const vw = root.innerWidth, vh = root.innerHeight;
        if (g._fs === 'top') {
          const ah = Math.max(120, pr.top);
          if (!phone()) { const W = Math.min(vw, ah * 16 / 9), H = W * 9 / 16; return { left: (vw - W) / 2, top: (ah - H) / 2, width: W, height: H }; }
          // 手机：按高撑满，左右推到她的脸在中间
          const H = ah, W = H * 16 / 9, f = g._face || [0.5, 0.4];
          return { left: clamp(vw / 2 - f[0] * W, vw - W, 0), top: 0, width: W, height: H };
        }
        if (phone()) return { left: 0, top: 0, width: vw, height: vw * 9 / 16 };
        // 右边贴齐屏幕右边：露出来的那一条里直播的角标是完整的，她的脸在面板后面
        const W = Math.max(vw, vh * 16 / 9), H = W * 9 / 16;
        return { left: vw - W, top: (vh - H) / 2, width: W, height: H };
      };
      g._placeStage = (force) => {
        const pl = playerEl();
        if (!pl || !g._fs || g._fs === 'full' || g._stageHold) return;
        const sr = stageRect(rootEl.getBoundingClientRect());
        const k = JSON.stringify([Math.round(sr.left), Math.round(sr.top), Math.round(sr.width), Math.round(sr.height)]);
        if (!force && k === lastSt && pl.style.position === 'fixed') return;
        lastSt = k;
        Object.assign(pl.style, { position: 'fixed', left: sr.left + 'px', top: sr.top + 'px', width: sr.width + 'px', height: sr.height + 'px', right: 'auto', bottom: 'auto', zIndex: '94', borderRadius: '0' });
        try { WW.bus?.emit?.('ui:resize'); } catch (e) { /* ignore */ }
      };
      const place = () => {
        let r;
        if (g._fs) { const b = rootEl.getBoundingClientRect(); r = { left: b.left, top: b.top, width: b.width, height: b.height }; }
        else r = mode === 'strip' ? stripRect(o) : coverRect(o);
        const k = JSON.stringify(r);
        if (k !== last) {
          last = k;
          if (!g._fs) Object.assign(rootEl.style, { left: r.left + 'px', width: r.width + 'px', top: r.top != null ? r.top + 'px' : 'auto', bottom: r.bottom != null ? r.bottom + 'px' : 'auto', height: r.height != null ? r.height + 'px' : 'auto' });
          if (g.panel?.onLayout) g.panel.onLayout(r);
        }
        if (g._fs) g._placeStage(false);
        if (shim) {
          const pr = playerEl()?.getBoundingClientRect(), top = pr ? Math.max(r.top, pr.bottom) : r.top, left = r.left + r.width - 1, h = r.top + r.height - top;
          Object.assign(shim.style, { left: left + 'px', top: top + 'px', width: Math.max(0, root.innerWidth - left) + 'px', height: Math.max(0, h) + 'px', display: h > 0 ? '' : 'none' });
        }
        raf = requestAnimationFrame(place);
      };
      g.panel = { root: rootEl, head, body, foot, info, title, quitBtn, mode, onLayout: null,
        setInfo: (t) => { info.textContent = t || ''; },
        setFoot: (html) => { if (typeof html === 'string') foot.innerHTML = html; else { foot.innerHTML = ''; if (html) foot.append(html); } },
        rect: () => rootEl.getBoundingClientRect(),
        relayout: () => { last = ''; lastSt = ''; },
      };
      place();
      // 没有「开始」卡的玩法（请笔仙：按住笔就是开始）：面板上第一次按下就是那个手势
      rootEl.addEventListener('pointerdown', (e) => {
        if (g.fsMode === false || (e.target.closest && e.target.closest('.wwg-quit'))) return;
        if (!g._fs) { if (!g._inIntro && !rootEl.classList.contains('is-wait')) g.fsOn(); }
        else if (!g._fsAsked) { g._fsAsked = true; FS.enter(); }      // Esc 退出过的不再拉回去
      }, true);
      if (o.fsNow) g.fsOn({ browser: false });
      g.onEnd(() => {
        g.fsOff();
        cancelAnimationFrame(raf); doc.removeEventListener('keydown', onKey, true); rootEl.remove(); shim?.remove();
        if (!doc.querySelector('.wwg-panel')) doc.documentElement.classList.remove('wwg-lock');
        g.restoreScroll();
      });
      g._title = o.title || '';
      if (!g.opts.popup) { try { ui().chat?.system?.('主播发起了互动：' + (o.title || '')); g._announced = true; } catch (e) { /* ignore */ } }
      return g.panel;
    };
    // ---- 全屏的那一层（见 G.fs）。g.fsOn() 要在用户手势里调（开局卡的「开始」会调）；g.fsOff() 收掉、退出我们进的全屏
    // o.browser === false：先只铺满页面（不是用户手势里，进不了浏览器全屏）；面板上第一次按下时再进
    g.fsOn = (o = {}) => {
      if (g._fs || !g.panel || !g.panel.root.isConnected || g.fsMode === false) return false;
      g._fs = g.fsMode;
      const r = g.panel.root, de = doc.documentElement;
      r.classList.add('is-fs', 'wwg-fs-' + g._fs);
      if (r.classList.contains('wwg-fs-ov-ready')) r.classList.add('wwg-fs-ov');
      for (const k of ['left', 'top', 'width', 'height', 'bottom', 'right']) r.style[k] = '';
      r.style.zIndex = '95';
      de.classList.add('wwg-fs');
      if (g._fs !== 'full') {
        de.classList.add('wwg-fs-stage');
        g._fsBg = el('div', { class: 'wwg-fsbg', 'aria-hidden': 'true' }); doc.body.append(g._fsBg);
        g._z0 = G.camZ(); g._face = G.faceFrac();
      }
      G._fsCtx = g;
      if (o.browser === false) { clearTimeout(FS.clearT); FS.owned = true; } else { g._fsAsked = true; FS.enter(); }
      g.panel.relayout();
      g._placeStage?.(true);
      emit('games:fs', { kind, on: true, mode: g._fs, browser: FS.can() });
      return true;
    };
    g.fsOff = () => {
      if (!g._fs) return;
      const was = g._fs; g._fs = null; g._stageHold = false;
      const de = doc.documentElement;
      g.panel?.root?.classList.remove('is-fs', 'wwg-fs-' + was, 'wwg-fs-ov');
      de.classList.remove('wwg-fs', 'wwg-fs-stage');
      g._fsBg?.remove(); g._fsBg = null;
      if (was !== 'full') {
        const pl = playerEl();
        if (pl) for (const k of ['position', 'left', 'top', 'width', 'height', 'right', 'bottom', 'zIndex', 'borderRadius']) pl.style[k] = '';
        try { WW.bus?.emit?.('ui:resize'); } catch (e) { /* ignore */ }
        // 舞台的「保持脸的大小」记住了放大时的高度：放大过一次以后让它重新记一下，不然直播会一直放大着
        const z0 = g._z0 || 1, fix = () => { if (G.camZ() > z0 * 1.05) g.S('keepFaceSize', true); };
        requestAnimationFrame(() => requestAnimationFrame(fix)); setTimeout(fix, 400);
      }
      if (G._fsCtx === g) G._fsCtx = null;
      FS.exit();
      g.panel?.relayout?.();
      emit('games:fs', { kind, on: false, mode: was });
    };
    // 直播画面暂时由游戏自己摆（木头人撑满屏幕吓你那一下）；放开以后马上摆回全屏里的位置
    g.stageHold = (on) => { g._stageHold = !!on; if (!on && g._fs) { g._face = G.faceFrac() || g._face; g._placeStage?.(true); } };
    // 在「开始」那一下（同一个用户手势里）要做的事：比如 3D 游戏的指针锁定
    const gestures = [];
    g.onGesture = (fn) => gestures.push(fn);
    // 每一轮开头的一句大字：现在该干什么。过 ms（默认 2.5 秒）淡掉，留在底下那一行（foot:false 不留；footHtml 换一种写法留）
    g.prompt = (text, o = {}) => {
      const host = o.host || g.panel?.body;
      if (!host) return null;
      host.querySelector(':scope > .wwg-prompt')?.remove();
      const p = el('div', { class: 'wwg-prompt', text, role: 'status' });
      host.append(p);
      const ms = o.ms != null ? o.ms : (+g.opts.promptMs || 2500);     // promptMs 只给测试用：很慢的机器上截图要等好几秒
      g.later(ms, () => { p.classList.add('is-out'); setTimeout(() => p.remove(), 520); });
      g.onEnd(() => p.remove());
      if (o.foot !== false && g.panel) { g.panel.setFoot(o.footEl || o.footHtml || text); g.panel.foot.style.visibility = ''; }
      return p;
    };
    // 开局卡：规则 + 「开始」。不会自己开始；opts.introTimeout 毫秒没人点就算没理（quit，原因 'ignored'），切走时不计时
    // 规则一句一句断：每个小句（到「，；。」为止）包成一段不换行的，窄屏只在小句之间折行（「按住|「前进」」那种断法不会再有）
    const phrases = (html) => String(html || '').split(/<br\s*\/?>/i).map((seg) => {
      const out = []; let cur = '';
      for (const part of seg.split(/(?<=[，；。、：！？])/)) {
        cur += part;
        const open = (cur.match(/<b>/g) || []).length, close = (cur.match(/<\/b>/g) || []).length;
        if (open === close) { out.push(cur); cur = ''; }
      }
      if (cur) out.push(cur);
      return out.map((x) => `<span class="wwg-ph">${x}</span>`).join('');
    }).join('<br>');
    g.intro = (o = {}) => new Promise((res, rej) => {
      if (!g.alive) return rej(QUIT);
      const btn = el('button', { class: 'wwg-btn', type: 'button' });
      const steps = o.steps && o.steps.length ? el('ol', { class: 'wwg-steps' }, o.steps.map((t) => el('li', { text: t }))) : null;
      const box = el('div', { class: 'wwg-intro' }, el('div', { class: 'k', text: g.opts.introLabel || '主播发起了互动' }), el('h3', { text: o.title || '' }),
        o.rules ? el('p', { html: phrases(o.rules) }) : null, steps, btn, o.sub ? el('div', { class: 'sub', html: o.sub }) : null);
      let pop = null, popRaf = 0;
      g._inIntro = true;
      if (g.opts.popup && !o.host) {
        const skip = el('button', { class: 'wwg-pop-x', type: 'button', text: '不玩了' });
        if (g.quitGone) skip.hidden = true;
        skip.addEventListener('click', (e) => { e.stopPropagation(); g.tryQuit('button'); });
        pop = el('div', { class: 'wwg-pop', role: 'dialog', 'aria-label': o.title || '' }, box, skip);
        g._pop = pop; g._skip = skip;
        const host = playerEl() || doc.body;
        host.append(pop);
        const placePop = () => {
          if (!pop.isConnected) return;
          const w = host.getBoundingClientRect().width || 600;
          pop.style.fontSize = Math.max(8, Math.min(15, w / 60)) + 'px';
          popRaf = setTimeout(placePop, 500);
        };
        placePop();
      } else (o.host || g.panel.body).append(box);
      let done = false;
      const ign = g.opts.introTimeout > 0 ? g.later(g.opts.introTimeout, () => { if (!done) { g.detail.where = 'intro'; g.quit('ignored'); } }) : null;
      // 30 秒还没点：邀请跳两下，她瞟一眼，弹幕催一句（只一次；还是不会自己开始）
      const nudge = g.later(g.opts.nudgeAt ?? 30000, () => {
        if (done) return;
        const t = pop || box;
        t.classList.remove('is-nudge'); void t.offsetWidth; t.classList.add('is-nudge');
        if (pop && !o.keepGaze && g.has('glassLook')) g.S('glassLook', pop, { ms: 2600, lean: false });
        const who = [['小满', '点一下啊'], ['芝士焗饭', '点开始啊w']].filter(([u]) => g.present(u));    // 夜航只会说「嗯」
        const it = who[Math.floor(Math.random() * who.length)];
        if (it) g.later(900, () => { if (!done) g.viewer(it[0], it[1]); });
        emit('games:nudge', { kind });
      });
      const go = () => {
        if (done) return; done = true; g.clear(ign); g.clear(nudge); box.remove(); g._inIntro = false;
        g.lastInput = g.now(); g.inputs = 0;
        if (pop) { clearTimeout(popRaf); pop.remove(); g.panel?.root?.classList.remove('is-wait'); g.panel?.root?.classList.add('is-popup'); }
        // 同一个手势里：铺满整页 + 进全屏（o.fs === false 的不进）
        if (o.fs !== false) { try { g.fsOn(); } catch (e) { console.warn('[games] fs', e); } }
        for (const f of gestures.splice(0)) { try { f(); } catch (e) { console.warn('[games] gesture', e); } }
        res();
      };
      btn.textContent = o.go || '开始';
      g.quitP.catch(() => { if (!done) { done = true; box.remove(); pop?.remove(); rej(QUIT); } });
      btn.addEventListener('click', (e) => { e.stopPropagation(); A.ctx(); WW.audio?.unlock?.(); go(); });
      g.onEnd(() => { box.remove(); if (pop) { clearTimeout(popRaf); pop.remove(); } });
    });
    // 全屏黑（盖住直播画面，让她可以不被看见地动）
    g.coverPlayer = (on, o = {}) => {
      if (!on) { g._cover?.remove(); g._cover = null; return; }
      if (g._cover) return g._cover;
      const c = el('div', { class: 'wwg-cover' });
      if (o.color) c.style.background = o.color;
      c.style.zIndex = String((parseInt(g.panel?.root?.style.zIndex, 10) || 95) - 1);
      doc.body.append(c);
      let raf = 0;
      const place = () => { const p = playerEl(); if (p && c.isConnected) { const r = p.getBoundingClientRect(); Object.assign(c.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); raf = requestAnimationFrame(place); } };
      place();
      g._cover = c;
      g.onEnd(() => { cancelAnimationFrame(raf); c.remove(); });
      return c;
    };
    return g;
  }

  // ------------------------------------------------------------------ 开始一个玩法
  G.start = async function (kind, opts = {}) {
    if (G.running) return { result: 'quit', detail: { busy: G.running } };
    if (!G._defs[kind] && !['muto', 'diff', 'hanky', 'focus', 'bixian'].includes(kind)) return { result: 'quit', detail: { unknown: kind } };
    if (!opts.force && !G.available(kind)) return { result: 'quit', detail: { unavailable: true } };
    G.running = kind; G._stopPending = false;
    const ok = await load(kind);
    if (!ok) { G.running = null; return { result: 'quit', detail: { error: 'load' } }; }
    const g = makeCtx(kind, opts);
    G._cur = g;
    if (G._stopPending) { G._stopPending = false; g.quit('stop'); } // G.stop() 来的时候脚本还在加载
    emit('games:start', { kind, opts });
    // 切走就暂停（document.hidden；pagehide 也算），回来接着玩
    const vis = () => { if (doc.hidden) g.pause('hidden'); else g.resume('visible'); };
    doc.addEventListener('visibilitychange', vis);
    const ph = () => g.pause('pagehide'), ps = () => { if (!doc.hidden) g.resume('pageshow'); };
    root.addEventListener('pagehide', ph); root.addEventListener('pageshow', ps);
    g.offs.push(() => { doc.removeEventListener('visibilitychange', vis); root.removeEventListener('pagehide', ph); root.removeEventListener('pageshow', ps); });
    if (doc.hidden) g.pause('hidden');
    // 玩家的动静（指针移动超过 6px 才算，免得鼠标抖一下就算）
    let lp = null;
    const onIn = (e) => {
      if (e.type === 'pointermove') { const q = [e.clientX, e.clientY]; const far = !lp || Math.hypot(q[0] - lp[0], q[1] - lp[1]) > 6; if (!far) return; lp = q; }
      g.lastInput = g.now(); g.inputs++;
    };
    for (const t of ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel']) doc.addEventListener(t, onIn, { capture: true, passive: true });
    g.offs.push(() => { for (const t of ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel']) doc.removeEventListener(t, onIn, { capture: true, passive: true }); });
    let res;
    try {
      // 叫停以后玩法本身还会接着跑完它那一段（然后在 g.open / g.sleep 那儿抛 QUIT）：那个结果没人要了，接住别报错
      const defP = Promise.resolve().then(() => G._defs[kind](g)); defP.catch(() => null);
      res = await Promise.race([defP, g.quitP]);
      if (!res || !res.result) res = { result: 'win', detail: g.detail };
    } catch (e) {
      if (e !== QUIT) console.error('[games]', kind, e);
      res = { result: 'quit', detail: Object.assign({}, g.detail, e === QUIT ? { why: g.quitting || 'quit' } : { error: String(e && e.message || e) }) };
      // 结果已经定了（后手演到一半被叫停）：还算原来的结果
      if (g.declared && e === QUIT) res = { result: g.declared.result, reason: g.declared.reason, detail: Object.assign({}, g.detail, { cut: g.quitting }) };
    }
    res.reason = res.reason || g.declared?.reason || res.detail?.why || res.result;
    res.kind = kind;
    // 游戏自己没来得及收（导演的看门狗、出错）：面板还在就先放一张结束卡，不让它一声不响地消失
    if (!g._endShown && !g.declared && g.panel?.root?.isConnected && res.result === 'quit' && (g.quitting === 'stop' || res.detail?.error)) {
      try { await g.endCard(g.quitting === 'stop' ? '时间到了' : '这局没玩完', g.quitting === 'stop' ? '这一局先到这里' : '', { ms: 1700 }); } catch (e) { /* ignore */ }
    }
    g.finish();
    for (const t of [...g.timers]) t.cancel();
    g.timers.clear();
    g._ended = true;
    for (const f of g.ends.splice(0).reverse()) { try { f(res); } catch (e) { console.warn('[games] cleanup', e); } }
    for (const off of g.offs.splice(0)) { try { off(); } catch (e) { /* ignore */ } }
    if (!doc.querySelector('.wwg-panel')) doc.documentElement.classList.remove('wwg-lock');
    G.running = null; G._cur = null;
    if (G._fsCtx === g) { try { g.fsOff(); } catch (e) { /* ignore */ } }
    if (FS.owned && !G._fsCtx) FS.release();
    if (res.result === 'quit' && res.reason !== 'ignored' && !(res.detail && (res.detail.error || res.detail.silent))) quitReaction(g);
    // 弹幕区里一行结果（开局有「主播发起了互动」的才有）：每一种结束都看得见结果
    if (g._announced) {
      const lab = res.result === 'win' ? '你赢了' : res.result === 'lose' ? '你输了' : res.reason === 'ignored' ? '没有玩完' : g.quitting === 'stop' ? '超时结束' : /^(button|esc|chat)$/.test(res.reason) ? '已退出' : '已结束';
      try { ui().chat?.system?.(`互动结束：${g._title}（${lab}）`); } catch (e) { /* ignore */ }
    }
    emit('games:end', { kind, result: res.result, reason: res.reason, detail: res.detail });
    return res;
  };
  G.stop = function () { if (G._cur) G._cur.quit('stop'); else if (G.running) G._stopPending = true; };
  // 游戏被收掉（安全模式里按了不玩了、导演的看门狗、别处 G.stop()）：她不说话、不出声，画面一跳，她已经在看着你了，看 8 秒
  // （不再放「好吧」那句、也不打「……好吧」：用户和审计都说那是没有代价的客气退场）
  function cutLook(where, holdMs) {
    const s = S();
    if (!s) return;
    try { s.glitch?.('tracking', 120); } catch (e) { /* ignore */ }
    try { WW.audio?.corrupt?.('jerk'); } catch (e) { /* ignore */ }
    try { if (s.headTo) s.headTo(where, { ms: 0, hold: holdMs || -1 }); else s.gaze?.(where, { hold: holdMs || -1 }); } catch (e) { /* ignore */ }
  }
  G.cutLook = cutLook;
  function quitReaction(g) {
    if (g.opts.quietQuit) return;
    cutLook('camera', 8000);
    setTimeout(() => { if (!G.running && !WW.director?.herStaring) { const t = S(); t?.headTo ? t.headTo(null) : t?.gaze?.(null); } }, 8000);
  }

  // ------------------------------------------------------------------ 「不玩了」不好使
  // 用户：「说不玩了就能不玩, 这个太难绷了」。玩家每次想走都算一次，次数记在这一趟的进度里（WW.director.st.quitTries）：
  //   这一趟第 1 次：按钮变红「不行」1.4 秒，面板一震、闷的一下；她打「还没玩完呢」（邀请还没开始：「还没开始呢」），转过来看镜头。接着玩
  //   第 2 次：按钮上的字化成「……」，按钮没了（这一局都不回来）；她直勾勾地盯着你。接着玩
  //   以后（≥2 次以后的每一局）：按钮还在，按了什么都不发生，只有耳边一口气，按钮那儿闪 0.4 秒她的半张脸。只有这些
  // 出口一直都在：开局卡没人理照样超时算 ignored，关页面 / 切走都行，导演的看门狗 G.stop() 照样收；安全模式还是老样子，按了就停。
  // 不挡导航、不弹系统对话框
  const QUIT_RX = /不(?:想|要)?玩/;
  G.isQuitText = (t) => { t = String(t || ''); return QUIT_RX.test(t) && !/玩不玩|不玩白不玩/.test(t); };
  const runTries = () => { const st = WW.director?.st; return st ? (+st.quitTries || 0) : (G._quitTries || 0); };
  function bumpTries() {
    const st = WW.director?.st;
    if (st) { st.quitTries = (+st.quitTries || 0) + 1; try { WW.director.save?.(); } catch (e) { /* ignore */ } } else G._quitTries = (G._quitTries || 0) + 1;
  }
  // 现在看得见的那个「不玩了」：邀请弹窗里的，或者面板头上的
  function quitBtnOf(g) {
    if (g._skip && g._skip.isConnected && !g._skip.hidden) return g._skip;
    const b = g.panel?.quitBtn;
    return b && b.isConnected && !b.hidden ? b : null;
  }
  function tryQuit(g, why) {
    if (!g.alive) return;
    if (WW.safeMode || g.opts.freeQuit) { g.quit(why); return; }
    if (g.declared) return;                                   // 结果已经定了，后手在演：没有按钮，按键也不算
    const t = performance.now();
    if (t < (g._qBusy || 0)) return;                          // 上一下还在演（松手 + click 也只算一次）
    const before = runTries();
    bumpTries();
    g.detail.quitTries = (g.detail.quitTries || 0) + 1;
    emit('games:quitTry', { kind: g.kind, n: before + 1, why });
    if (before >= 2) quitGhost(g);
    else if (before === 0) quitNo(g);
    else quitMelt(g);
  }
  function quitNo(g) {
    g._qBusy = performance.now() + 1500;
    const b = quitBtnOf(g);
    if (b) {
      const was = b.textContent;
      b.textContent = '不行'; b.classList.add('is-no');
      setTimeout(() => { if (b.isConnected && b.classList.contains('is-no')) { b.classList.remove('is-no'); b.textContent = was; } }, 1400);
    }
    g.shake(g._pop && g._pop.isConnected ? g._pop : g.panel?.root);
    A.synth.thud().then((x) => A.play(x, { close: true, pan: 0.0001, gain: 1 }));
    A.vibrate([70]);
    // 同一帧：画面一跳，她已经转过来看着镜头了（不是慢慢转头）；字过一会儿才打出来（她得「看见」你按了）
    const s = S();
    try { s?.glitch?.('tracking', 120); } catch (e) { /* ignore */ }
    g.S('headTo', 'camera', { ms: 0 });
    const line = g._inIntro ? '还没开始呢' : '还没玩完呢';
    g.later(900, () => g.her(line, { glance: false }));
    g.later(8000, () => { if (!WW.director?.herStaring) g.S('headTo', null); });
  }
  function quitMelt(g) {
    g._qBusy = performance.now() + 2600;
    const b = quitBtnOf(g);
    if (b) {
      g._qRect = b.getBoundingClientRect();
      b.classList.remove('is-no'); b.classList.add('is-melt');
      setTimeout(() => { b.textContent = '……'; b.classList.remove('is-melt'); b.classList.add('is-dots'); try { WW.audio?.corrupt?.('jerk'); } catch (e) { /* ignore */ } }, 500);
      setTimeout(() => { b.hidden = true; }, 2050);
    }
    g.quitGone = true;
    // 这一局都不回来：邀请里化掉的，面板头上那个也不出来
    for (const x of [g.panel?.quitBtn, g._skip]) if (x && x !== b) x.hidden = true;
    // 她直勾勾地盯着你。弹幕不说话：按钮在你自己的面板上，别人看不见
    if (WW.director?.stare) WW.director.stare(2, 8000);
    else { cutLook('camera', 8000); g.later(8000, () => g.S('headTo', null)); }
  }
  function quitGhost(g) {
    g._qBusy = performance.now() + 900;
    const b = quitBtnOf(g);
    const r = (b && b.getBoundingClientRect()) || g._qRect || null;
    const right = r ? r.left + r.width / 2 > root.innerWidth / 2 : true;
    A.synth.breath().then((x) => A.play(x, { close: true, pan: right ? 0.82 : -0.82, gain: -5 }));
    if (!r || !r.width) return;
    // 她的半张脸（眼睛对着按钮的中心），0.4 秒：亮 70 毫秒、灭 60、再亮 270
    const art = G.config.peekArt?.side || 'img/scare/peek_side.png';
    const h = clamp(r.height * 4.6, 120, 200), w = h * (295 / 662);
    const ex = (right ? 1 - 0.42 : 0.42) * w, ey = 0.565 * h;
    const box = el('div', { class: 'wwg-ghost', 'aria-hidden': 'true', style: { left: (r.left + r.width / 2 - ex) + 'px', top: (r.top + r.height / 2 - ey) + 'px', width: w + 'px', transform: right ? 'scaleX(-1)' : 'none' } },
      el('img', { src: asset(art), alt: '' }));
    doc.body.append(box);
    setTimeout(() => { box.style.visibility = 'hidden'; }, 70);
    setTimeout(() => { box.style.visibility = ''; }, 130);
    setTimeout(() => box.remove(), 400);
  }
  // 弹幕里打「不玩了 / 不想玩 / 不要玩」：游戏开着（或者邀请还在）就算按了一次
  (function wireSaid() {
    const B = WW.bus;
    if (!B || !B.on) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', wireSaid); return; }
    B.on('player:said', (p) => {
      const g = G._cur;
      if (!g || !g.alive || g.declared || !G.isQuitText(p && p.text)) return;
      if (p && typeof p === 'object') p.gameQuit = true;      // 导演可以看这个，别再另外回一句
      tryQuit(g, 'chat');
    });
  })();

  // ------------------------------------------------------------------ 肩上三把火
  const FL_KEY = 'ww5_flames', FL_ON = 'ww5_flames_on';
  const lsGet = (k, d) => { try { const v = root.localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { root.localStorage.setItem(k, String(v)); } catch (e) { /* ignore */ } };
  const flames = {
    get count() { const n = parseInt(lsGet(FL_KEY, '3'), 10); return Number.isFinite(n) ? clamp(n, 0, 3) : 3; },
    get shown() { return lsGet(FL_ON, '0') === '1'; },
    show() { lsSet(FL_ON, '1'); render(); if (node) node.hidden = false; return flames.count; },
    hide() { lsSet(FL_ON, '0'); if (node) node.hidden = true; },
    set(n) { n = clamp(Math.round(+n || 0), 0, 3); const was = flames.count; lsSet(FL_KEY, n); render(n < was); emit('games:flame', { count: n, reason: 'set' }); if (n === 0 && was > 0) emit('games:flamesOut', { reason: 'set' }); return n; },
    out(reason = '') {
      const was = flames.count;
      if (was <= 0) return 0;
      const n = was - 1;
      lsSet(FL_KEY, n);
      render(true, was);
      A.synth.puff().then((b) => A.play(b, { close: true, pan: n === 2 ? 0.6 : n === 1 ? -0.6 : 0.0001, gain: -2 }));
      emit('games:flame', { count: n, reason });
      if (n === 0) emit('games:flamesOut', { reason });
      return n;
    },
    el: () => node,
  };
  G.flames = flames;
  let node = null;
  function build() {
    if (node && node.isConnected) return node;
    const tools = doc.querySelector('#chat .ci-tools') || doc.querySelector('.chat-input .ci-tools');
    if (!tools) return null;
    node = el('span', { class: 'wwg-fl', 'aria-hidden': 'true' },
      el('img', { class: 'wwg-fl-av', alt: '', src: G.myAvatar() }),
      el('i', { class: 'wwg-f f1' }), el('i', { class: 'wwg-f f2' }), el('i', { class: 'wwg-f f3' }));
    node.hidden = !flames.shown;
    tools.append(node);
    return node;
  }
  // 灭的顺序：右肩、左肩、最后头顶
  function render(anim, was) {
    if (!build()) return;
    const n = flames.count;
    const order = ['f3', 'f2', 'f1'];
    node.title = '肩上三把火';
    const av = node.querySelector('.wwg-fl-av'); const src = G.myAvatar(); if (av.getAttribute('src') !== src) av.src = src;
    order.forEach((cls, i) => {
      const f = node.querySelector('.' + cls);
      const out = i < 3 - n;
      const dying = anim && was != null && out && i === 3 - was;
      f.classList.toggle('is-out', out && !dying);
      if (dying) {
        f.classList.add('is-dying');
        setTimeout(() => { f.classList.remove('is-dying'); f.classList.add('is-out'); const s = el('i', { class: 'wwg-smoke' }); f.append(s); setTimeout(() => s.remove(), 1700); }, 700);
      }
    });
  }
  function wireFlames() {
    if (!build()) { let tries = 0; const iv = setInterval(() => { if (build() || ++tries > 60) { clearInterval(iv); render(); } }, 500); return; }
    render();
    // 换头像以后跟着换
    setInterval(() => { if (node && !node.hidden) { const av = node.querySelector('.wwg-fl-av'); const s = G.myAvatar(); if (av && av.getAttribute('src') !== s) av.src = s; } if (node && !node.isConnected) { node = null; build(); render(); } }, 4000);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', wireFlames); else wireFlames();
})(window);
