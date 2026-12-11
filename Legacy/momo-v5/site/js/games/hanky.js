// 丢手绢（§19 G3）。夜里的空教室，桌子推到墙边，地上粉笔画的圈，圈中间一根蜡烛。圈上坐着：还在的常客、你、「在吗」。
// 一个没有脸的小孩拿着手绢在圈外绕，脚步声跟着它走（走到你身后时在你身后）。蜡烛一轮比一轮暗。
// 配乐是自己写的八音盒童谣（audio/games/hanky_*.mp3，不是那首歌的调子），底下走字是原创的童谣词「手绢手绢落在谁，不许回头不许说」，
// 那首歌的词一个字都不用。第二段最后那个「说」八音盒没有那根簧片，不响，字也不亮。
// 第 1 轮：歌一停（硬停），手绢落在小满身后，他蹦起来捡了，挺可爱。
// 第 2 轮：它从你身后走出画面一次（又回来了），第二次没回来。「在吗」发醒目留言「谁也不许说」。歌停了，安静，身后一声布落地
//   （戴耳机在你背后），3 秒内可以点「回头」：回头了，它就站在你身后，灭一把火；没回头就「被抓住了」，闪一下拼凑图。
// 第 3 轮：不管哪种，现在轮到你拿手绢了。你一站起来，那个没有脸的就坐进了你的位子：一个空白头像，没有名字。
//   你拖着自己的头像绕圈走（拖、点人、←→），停在谁身后就「丢下」。慢下来、走了音、畸变的八音盒一直转，等你，不催。
//   丢给常客：他高高兴兴蹦起来。丢给「在吗」或者那个空白的：所有人一下子转过来对着你，空白头像的名字变成你的名字，
//   她的脸在里面闪 1 秒。不管丢给谁，最后圈里都多一个人：「游戏结束 · 本局6人」（开始是 5 个），空白的那个就坐在你旁边。
// 动机（§16.3-4，丢手绢 = 一次只跟一个人）：它想坐到你旁边，当你的同桌。常客们把它让给新来的人，自己就自由了。
//
// 第 2 版（2026-12-08，用户：「丢手绢图太小了不够吓人, 音效不好」）：
//   画面：吓人的都是整块的。回头 = 「你身后」那张照片硬切进来占满面板（手机占满整个页面）1.2 秒，定格动画那样一顿一顿，
//     中间往前一跳（它离你更近了），硬切出去，肩上灭一把火、圈里的蜡烛一抖。没回头 = 拼凑图占满面板，一跳切到那张脸上，
//     然后黑屏、真正的静音。第 3 轮那个空白头像里的脸一下撑满面板 1 秒，再一下缩回小圆圈，底下写着你的名字。
//     「谁也不许说」是正中间一张很大的平台醒目留言，同一帧八音盒跳针两下。
//     这三下都走 WW.fx.hit（js/fx.js 共用的那一层：黑 + 图 + 同一帧的声音 + 定格跳帧，硬切回来；面板里只盖面板）。
//     整个游戏只有一下刺耳（「被抓住了」）：回头那张是发现不是吓一跳（一下很低的闷响，然后真正的静音）；
//     第 3 轮的脸是 real_wrong（灰、两眼分太开、瞳孔没光、嘴松开、黑泪重），从圆圈里定格着长出来，八音盒往下塌一个半音，
//     撑满那一帧声音一刀断，一动不动 1.2 秒。手机上回头那张用暗部提亮过的 *_lift.jpg（art/v5/hanky/ 里的脚本做的）。
//   声音：全换成 WW.audio 里的真录音。它的脚步（step_real，偶尔踩响地板 creak_real）按它在圈上的位置放在你周围
//     （HRTF：对面就在你前面远处，绕到你身后就贴着你后背）；手绢落地是真的布（cloth_drop / clothDrop）；
//     刺耳的一下是 WW.audio.sting；八音盒一停就是硬停 + 真正的数字静音（WW.audio.cut('silence')），
//     屋里的声音在下一个画面跳的时候一下回来。录音加载不了、或者声音还没开，才用合成的兜底。
(function (root) {
  'use strict';
  const WW = root.WW, G = WW.games, el = G._el, A = G.audio;
  const doc = root.document;
  G.css('wwg-css-hanky', `
.wwg-hanky .wwg-body{background:#0a0d15;color:#e8ecf2}
.wwg-hanky.is-paused *{animation-play-state:paused!important}
.wwg-hk-bg{position:absolute;inset:0;z-index:0;background:#0a0d15 50% 70%/cover no-repeat;filter:brightness(var(--bgb,.82)) saturate(.8) contrast(1.04);transition:filter 2.6s ease}
.wwg-hk-floor{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.wwg-hk-glow{position:absolute;border-radius:50%;pointer-events:none;mix-blend-mode:screen;transform:translate(-50%,-50%);
  background:radial-gradient(closest-side,rgba(255,200,135,.46),rgba(255,172,98,.17) 42%,rgba(255,150,80,.05) 70%,rgba(255,150,80,0) 100%);opacity:var(--lamp,1);transition:opacity 2.6s ease;animation:hkFlick 2.9s infinite}
@keyframes hkFlick{0%,100%{transform:translate(-50%,-50%) scale(1)}21%{transform:translate(-50%,-50%) scale(.965)}44%{transform:translate(-50%,-50%) scale(1.025)}52%{transform:translate(-50%,-50%) scale(.99)}77%{transform:translate(-50%,-50%) scale(1.01)}}
.wwg-hk-glow.gutter{animation:hkGutter .9s steps(1) 1}
@keyframes hkGutter{0%{opacity:.15}12%{opacity:.9}20%{opacity:.05}34%{opacity:.6}50%{opacity:.1}100%{opacity:var(--lamp,1)}}
.wwg-hk-candle{position:absolute;z-index:2;pointer-events:none;transform:translate(-50%,-100%)}
.wwg-hk-candle .fl{transform-origin:50% 100%;animation:hkFlame 1.7s ease-in-out infinite}
@keyframes hkFlame{0%,100%{transform:scale(1,1) skewX(0)}30%{transform:scale(.9,1.12) skewX(4deg)}60%{transform:scale(1.06,.92) skewX(-3deg)}}
.wwg-hk-dark{position:absolute;inset:0;pointer-events:none;z-index:4}
.wwg-hk-grain{position:absolute;inset:-48px;pointer-events:none;z-index:5;opacity:.12;mix-blend-mode:overlay;animation:hkGrain .8s steps(1) infinite}
@keyframes hkGrain{0%{transform:translate(0,0)}17%{transform:translate(-13px,9px)}33%{transform:translate(8px,-15px)}50%{transform:translate(-6px,4px)}67%{transform:translate(14px,11px)}83%{transform:translate(-9px,-7px)}}
.wwg-hk-ring{position:absolute;inset:0;z-index:3}
.wwg-hk-p,.wwg-hk-wk,.wwg-hk-me,.wwg-hk-cloth{position:absolute;width:0;height:0}
.wwg-hk-sh{position:absolute;left:0;top:0;height:14px;border-radius:50%;transform-origin:0 50%;pointer-events:none;
  background:linear-gradient(90deg,rgba(0,0,0,.62),rgba(0,0,0,.28) 55%,rgba(0,0,0,0));filter:blur(2.5px)}
.wwg-hk-pool{position:absolute;left:0;top:0;border-radius:50%;transform:translate(-50%,-50%);background:radial-gradient(closest-side,rgba(0,0,0,.6),rgba(0,0,0,0));pointer-events:none}
.wwg-hk-p .in{position:absolute;left:0;bottom:0;transform-origin:50% 100%;display:flex;flex-direction:column;align-items:center;width:var(--av,64px)}
.wwg-hk-p .av{position:relative;flex:none;width:var(--av,64px);height:var(--av,64px);border-radius:50%;background:#1b2130;overflow:hidden;
  box-shadow:0 0 0 2px rgba(18,22,32,.95),0 0 0 3px rgba(236,226,206,.28),0 0 18px -2px rgba(255,190,120,var(--rim,.35));z-index:2}
.wwg-hk-p .av img{width:100%;height:100%;object-fit:cover;display:block;filter:brightness(var(--avb,.9)) saturate(.85)}
.wwg-hk-p .bd{flex:none;width:calc(var(--av,64px) * 1.25);height:calc(var(--av,64px) * .5);margin-top:calc(var(--av,64px) * -.1);z-index:1}
.wwg-hk-p .nm{position:absolute;left:50%;top:6px;transform:translateX(-50%);font-size:var(--nmf,14px);line-height:1.2;color:rgba(240,236,226,.88);white-space:nowrap;
  text-shadow:0 1px 2px #000,0 0 6px rgba(0,0,0,.9);letter-spacing:.04em;pointer-events:none}
.wwg-hk-p.me .av{box-shadow:0 0 0 2px rgba(18,22,32,.95),0 0 0 4px rgba(158,200,232,.75),0 0 20px -2px rgba(255,190,120,.4)}
.wwg-hk-p.me .nm{color:#cfe6f7;font-weight:600}
.wwg-hk-p.target .nm{color:#fff;text-decoration:underline;text-decoration-color:rgba(255,255,255,.5);text-underline-offset:4px}
.wwg-hk-p.blank .av{background:radial-gradient(circle at 50% 40%,#3a4252,#232935 70%)}
.wwg-hk-p.hop .in{animation:hkHop .42s ease-out 2}
@keyframes hkHop{0%,100%{translate:0 0}40%{translate:0 -18px}}
.wwg-hk-p.turned .nm{visibility:hidden}
.wwg-hk-p.turned .av{--avb:.62;box-shadow:0 0 0 2px rgba(18,22,32,.95),0 0 0 3px rgba(190,205,230,.22),0 0 14px -2px rgba(140,170,220,.3)}
.wwg-hk-p.turned .in{translate:var(--lean,0 0)}
.wwg-hk-p.turned.blank .nm{visibility:visible;color:#cfe6f7;font-weight:600}
.wwg-hk-bub{position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);padding:5px 11px;border-radius:7px;background:rgba(245,241,232,.96);color:#1f2329;font-size:15px;white-space:nowrap;box-shadow:0 2px 10px rgba(0,0,0,.4);z-index:5}
.wwg-hk-bub::after{content:"";position:absolute;left:50%;top:100%;margin-left:-6px;border:6px solid transparent;border-top-color:rgba(245,241,232,.96)}
.wwg-hk-wk .in{position:absolute;left:0;bottom:0;transform-origin:50% 100%}
.wwg-hk-wk svg{display:block;overflow:visible}
.wwg-hk-wk .fig{fill:#06080c;stroke:rgba(150,168,196,.2);stroke-width:.8}
.wwg-hk-wk.lit svg{filter:drop-shadow(0 -1px 0 rgba(255,190,130,.4)) drop-shadow(0 0 6px rgba(255,180,110,.18))}
.wwg-hk-wk .lg,.wwg-hk-wk .ar{transform-box:fill-box;transform-origin:50% 4%}
.wwg-hk-wk .bob{transform-box:view-box}
.wwg-hk-wk.walking .lgL,.wwg-hk-wk.walking .arR{animation:hkSwing .62s ease-in-out infinite}
.wwg-hk-wk.walking .lgR,.wwg-hk-wk.walking .arL{animation:hkSwing .62s ease-in-out -.31s infinite}
.wwg-hk-wk.walking .bob{animation:hkBob .31s ease-in-out infinite}
@keyframes hkSwing{0%,100%{transform:rotate(17deg)}50%{transform:rotate(-17deg)}}
@keyframes hkBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2.5px)}}
.wwg-hk-wk .hk{fill:#ece6da;stroke:#9e3229;stroke-width:1.1}
.wwg-hk-wk.nohk .hk{display:none}
.wwg-hk-me .in{position:absolute;left:0;bottom:0;transform-origin:50% 100%;display:flex;flex-direction:column;align-items:center;width:var(--av,64px)}
.wwg-hk-me .av{position:relative;width:var(--av,64px);height:var(--av,64px);border-radius:50%;overflow:hidden;background:#1b2130;
  box-shadow:0 0 0 2px rgba(18,22,32,.95),0 0 0 4px rgba(158,200,232,.85),0 0 26px 2px rgba(158,200,232,.25)}
.wwg-hk-me .av img{width:100%;height:100%;object-fit:cover;display:block}
.wwg-hk-me .hkc{position:absolute;right:-22%;top:52%;width:58%;transform-origin:20% 0;animation:hkCloth 1.1s ease-in-out infinite}
@keyframes hkCloth{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(9deg)}}
.wwg-hk-me.walking .in{animation:hkMeBob .3s ease-in-out infinite}
@keyframes hkMeBob{0%,100%{translate:0 0}50%{translate:0 -4px}}
.wwg-hk-me .nm{order:-1;margin:0 0 5px;font-size:var(--nmf,14px);color:#cfe6f7;font-weight:600;text-shadow:0 1px 2px #000,0 0 6px rgba(0,0,0,.9);white-space:nowrap}
.wwg-hk-me.grab{cursor:grab}
.wwg-hk-cloth svg{position:absolute;left:0;top:0;transform:translate(-50%,-50%)}
.wwg-hk-lyric{position:absolute;left:0;right:0;bottom:10px;text-align:center;pointer-events:none;z-index:30;font-size:clamp(17px,2vw,24px);letter-spacing:.22em;line-height:1.4;
  text-shadow:0 1px 3px #000;white-space:nowrap}
.wwg-hk-lyric span{color:rgba(236,232,222,.26);transition:color .12s,text-shadow .12s}
.wwg-hk-lyric span.on{color:#f6f2e8;text-shadow:0 0 10px rgba(255,214,160,.55),0 1px 3px #000}
.wwg-hk-turn{position:absolute;left:50%;transform:translate(-50%,-50%);width:var(--tb,124px);height:var(--tb,124px);border-radius:50%;border:0;z-index:40;cursor:pointer;touch-action:manipulation;
  background:radial-gradient(circle at 50% 42%,rgba(40,46,60,.92),rgba(14,17,24,.94));color:#f3efe6;font-size:calc(var(--tb,124px) * .22);font-weight:700;letter-spacing:.14em;padding-left:.14em;
  box-shadow:0 0 0 1px rgba(255,255,255,.12),0 10px 30px -6px rgba(0,0,0,.7),0 0 40px -8px rgba(255,190,120,.35);animation:hkPulse 1s ease-in-out infinite}
@keyframes hkPulse{0%,100%{box-shadow:0 0 0 1px rgba(255,255,255,.12),0 10px 30px -6px rgba(0,0,0,.7),0 0 40px -8px rgba(255,190,120,.35)}50%{box-shadow:0 0 0 1px rgba(255,255,255,.22),0 10px 30px -6px rgba(0,0,0,.7),0 0 54px -4px rgba(255,190,120,.55)}}
.wwg-hk-turn svg{position:absolute;inset:-9px;width:calc(100% + 18px);height:calc(100% + 18px);transform:rotate(-90deg);pointer-events:none}
.wwg-hk-turn circle{fill:none;stroke:#f3efe6;stroke-width:4;stroke-linecap:round;opacity:.75}
/* 吓人的画面走 WW.fx.hit（整块盖住面板，手机上整个页面）；这里只是往它那一层里加的东西：暗角、扫描线、颗粒 */
.wwg-hk-fx .vg,.wwg-hk-fx .ln,.wwg-hk-fx .gr{position:absolute;pointer-events:none}
.wwg-hk-fx .vg,.wwg-hk-fx .ln{inset:0}
.wwg-hk-fx .vg{background:radial-gradient(ellipse 80% 75% at var(--fx,50%) var(--fy,40%),rgba(0,0,0,0) 30%,rgba(0,0,0,.5) 78%,rgba(0,0,0,.82) 100%)}
.wwg-hk-fx .ln{background:repeating-linear-gradient(0deg,rgba(0,0,0,.13) 0 1px,rgba(0,0,0,0) 1px 3px)}
.wwg-hk-fx .gr{inset:-48px;will-change:transform;animation:hkGrain .42s steps(1) infinite}
.wwg-hk-fx>img{max-width:none;will-change:transform}
/* 「谁也不许说」：平台的醒目留言，放大了钉在正中间 */
.wwg-hk-sc{position:absolute;left:50%;top:42%;width:min(640px,84%);z-index:47;border-radius:12px;overflow:hidden;background:var(--sc,#427d9e);color:#fff;pointer-events:none;
  box-shadow:0 22px 60px -12px rgba(0,0,0,.8),0 0 0 1px rgba(255,255,255,.1);transform:translate(-50%,-50%);animation:hkScIn .3s cubic-bezier(.2,1.45,.4,1) both}
.wwg-hk-sc .h{display:flex;align-items:center;gap:12px;padding:12px 18px;background:rgba(255,255,255,.88);color:#1f2329;font-size:20px;font-weight:600}
.wwg-hk-sc .h img{width:40px;height:40px;border-radius:50%;object-fit:cover;background:#fff}
.wwg-hk-sc .h .tag{margin-left:auto;padding:2px 10px;border-radius:4px;background:var(--sc,#427d9e);color:#fff;font-size:15px;font-weight:500;line-height:24px}
.wwg-hk-sc .b{padding:24px 26px 30px;font-size:clamp(32px,4.4vw,52px);font-weight:700;letter-spacing:.14em;line-height:1.3;text-align:center;text-shadow:0 2px 6px rgba(0,0,0,.25)}
.wwg-hk-sc .b,.wwg-hk-end{word-break:keep-all;overflow-wrap:break-word;text-wrap:balance}
.wwg-hk-sc .bar{position:absolute;left:0;bottom:0;height:5px;width:100%;background:rgba(255,255,255,.55);transform-origin:0 50%;animation:hkScBar linear forwards}
.wwg-hk-sc.is-out{animation:hkScOut .42s ease-in forwards}
@keyframes hkScIn{0%{opacity:0;transform:translate(-50%,-50%) scale(.8)}100%{opacity:1;transform:translate(-50%,-50%) scale(1)}}
@keyframes hkScOut{to{opacity:0;transform:translate(-50%,-110%) scale(.55)}}
@keyframes hkScBar{to{transform:scaleX(0)}}
.wwg-hanky .wwg-body.hk-snap .wwg-hk-bg,.wwg-hanky .wwg-body.hk-snap .wwg-hk-glow{transition:none!important}
.wwg-hk-end{position:absolute;left:50%;transform:translate(-50%,-50%);font-size:clamp(20px,2.3vw,27px);font-weight:700;color:#f3efe6;letter-spacing:.06em;white-space:nowrap;z-index:35;text-align:center;
  text-shadow:0 2px 8px #000,0 0 2px #000;pointer-events:none}
.wwg-hk-end b{color:#ff8a7a;font-size:1.3em;padding:0 .06em}
.wwg-hanky .wwg-toast{top:30%;z-index:45}
.wwg-hanky .wwg-intro{z-index:50}
.wwg-hanky .wwg-sc{z-index:46}
.wwg-hk-drop{min-width:9.5em;flex:none;white-space:nowrap}
.wwg-hk-me.nonm .nm{visibility:hidden}
.wwg-hk-drop u{display:inline-block;min-width:2.2em;text-decoration:none;border-bottom:2px solid currentColor;margin:0 .2em;height:1em;vertical-align:-.1em}
.wwg-hanky .wwg-foot{gap:14px}
@media (max-width:759px){
  .wwg-hk-lyric{letter-spacing:.12em;bottom:8px}
  .wwg-hanky .wwg-foot{font-size:14px;padding:6px 10px;gap:8px}
  .wwg-hk-drop{height:40px;padding:0 14px;font-size:15px;min-width:8em}
  .wwg-hk-bub{font-size:13px;padding:4px 8px}
  .wwg-hk-sc{width:92%;top:40%}
  .wwg-hk-sc .h{font-size:16px;padding:9px 12px;gap:9px}
  .wwg-hk-sc .h img{width:30px;height:30px}
  .wwg-hk-sc .h .tag{font-size:12.5px;line-height:20px;padding:1px 8px}
  .wwg-hk-sc .b{font-size:34px;padding:18px 14px 22px;letter-spacing:.1em}
}
html.safe-mode .wwg-hk-grain{display:none}
`);
  // 没有脸的小孩：齐耳短发、罩衫、腿和胳膊分开（走路时摆），右手拎着手绢。脚在 (32,150)
  const KID = `<svg viewBox="0 0 64 150"><g class="bob">
<g class="ar arL fig"><rect x="17.5" y="45" width="7" height="35" rx="3.5"/></g>
<g class="lg lgL fig"><rect x="24" y="86" width="7.5" height="58" rx="3.2"/><ellipse cx="27" cy="146.5" rx="6.4" ry="3.4"/></g>
<g class="lg lgR fig"><rect x="32.5" y="86" width="7.5" height="58" rx="3.2"/><ellipse cx="37" cy="146.5" rx="6.4" ry="3.4"/></g>
<path class="fig" d="M22 44 Q32 40.5 42 44 L46.5 92 Q32 97 17.5 92 Z"/>
<rect class="fig" x="28.6" y="36" width="6.8" height="9" rx="2"/>
<path class="fig" d="M16.5 27 C16.5 10.5 24.5 4 32 4 C39.5 4 47.5 10.5 47.5 27 L47.5 35.5 C47.5 38.6 45.6 40 43.2 40 L20.8 40 C18.4 40 16.5 38.6 16.5 35.5 Z"/>
<g class="ar arR fig"><rect x="39.5" y="45" width="7" height="35" rx="3.5"/><path class="hk" d="M41 78.5 C46 77 50 80 52.5 79 L54 93 C50 95.5 46.5 92 42 94.5 Z"/></g>
</g></svg>`;
  const CLOTH = '<svg viewBox="0 0 34 22" width="34" height="22"><path d="M2 8c5-4 9 1 13-2s9-4 15 0l-2 10c-4 3-8-1-12 2S5 21 3 17z" fill="#ece6da" stroke="#9e3229" stroke-width="1.4" stroke-linejoin="round"/><path d="M6 11c4-1 7 1 11-1" stroke="#c99a90" fill="none"/></svg>';
  const SHOULDERS = '<svg class="bd" viewBox="0 0 80 32" preserveAspectRatio="none"><path d="M6 32 C6 14 18 4 40 4 C62 4 74 14 74 32 Z" fill="#0b0e15" stroke="rgba(160,176,200,.18)" stroke-width="1"/></svg>';
  const CANDLE = '<svg viewBox="0 0 22 48" width="22" height="48"><ellipse cx="11" cy="45" rx="10" ry="3" fill="#2a2420"/><rect x="6" y="22" width="10" height="23" rx="1.5" fill="#e9dfcc"/><ellipse cx="11" cy="22" rx="5" ry="1.6" fill="#f5eedf"/><path d="M11 21v-3" stroke="#3a2c22" stroke-width="1"/><g class="fl"><path d="M11 6 C14.5 11 14.5 15 11 18.5 C7.5 15 7.5 11 11 6 Z" fill="#ffd38a"/><path d="M11 11 C12.6 13.4 12.6 15.4 11 17 C9.4 15.4 9.4 13.4 11 11 Z" fill="#fff6dc"/></g></svg>';
  const CHANT = '手绢手绢落在谁，不许回头不许说';
  // 每个字在曲子里的位置（拍，4/4，8 小节 = 32 拍）：第 1、3、7 小节唱前半句，第 2、4、8 小节唱后半句；第 4 小节的「说」没有音
  const SYL = (() => {
    const out = [], R = [0, 0.5, 1, 1.5, 2, 2.5, 3];
    for (const [bar, half] of [[0, 0], [1, 1], [2, 0], [3, 1], [6, 0], [7, 1]]) for (let j = 0; j < 7; j++) { if (bar === 3 && j === 6) continue; out.push({ beat: bar * 4 + R[j], i: half * 7 + j }); }
    return out;
  })();
  const LINE_STARTS = [0, 8, 24];
  const MUSIC = { loop: { url: 'audio/games/hanky_loop.mp3', bpm: 84 }, slow: { url: 'audio/games/hanky_slow.mp3', bpm: 84 * 0.78 } };
  for (const k in MUSIC) MUSIC[k].L = 32 * 60 / MUSIC[k].bpm;

  // 3D 版（js/games/vr/hanky3d.js，第一人称的夜里教室）先试；它返回 null（?vr=0、没有 WebGL2、机器太慢……）才走下面这个 2D 版
  G.vrImport = G.vrImport || ((p) => import(G.asset(p) + '?v=1').catch((e) => { console.warn('[vr]', e); return null; }));
  G._def('hanky', async function (g) {
    if (!g.opts.flat) { const m = await G.vrImport('js/games/vr/hanky3d.js'); const r = m && (await m.play(g)); if (r) return r; }
    const o = g.opts;
    const light = o.light || G.light();
    const safe = g.safe();
    const P = g.open({ title: '丢手绢', minW: 920, minH: 640, phoneH: 0.86 });
    const phoneish = innerWidth < 760 || matchMedia('(pointer: coarse)').matches;
    const pageWide = () => innerWidth < 760;          // 手机：吓人的画面盖住整个页面，不只是面板
    // 图都先加载好，到时候硬切进来不能等
    // 回头看见的：「你身后」那张（白天 / 夜里，电脑 / 手机）
    const figBase = `img/scene/behind_you${phoneish ? '_phone' : ''}_figure${light === 'day' ? '_day' : ''}`;
    // 手机那张原图太暗（竖屏里只剩一团黑），先用提亮过暗部的那张
    const figP = G.firstImg([...(phoneish ? [figBase + '_lift.jpg'] : []), figBase + '.jpg', ...(G.config.behind || [])]);
    // 被抓住时闪的：拼凑图（椅背上那个洞里的脸）；没有就闪「你身后」那张
    const flashP = safe ? Promise.resolve(null) : G.firstImg(o.collage || ['img/collage/chairface.jpg', ...G.config.collage]).then((im) => im || figP);
    // 她的脸（空白头像里撑满面板 1 秒）：真眼睛 + 黑泪。全黑的眼睛不用（用户觉得滑稽）。横的面板用宽的那张（同一张脸，更清楚）
    // real_wrong：同一张脸做「不对」了——灰的，两只眼睛分得太开、大了一点，瞳孔没有光、直直盯着你，嘴松开微张（不笑），黑泪更重
    const faceP = safe ? Promise.resolve(null) : G.firstImg(o.faceArt || ['img/scare/hanky_doodle_sq.jpg', 'img/scare/real_wrong_sq.jpg', 'img/scare/real_tears_sq.jpg', 'img/scare/real_sq.jpg']);
    const faceWideP = safe ? Promise.resolve(null) : G.firstImg(o.faceWide || ['img/scare/hanky_doodle.jpg', 'img/scare/real_wrong.jpg', 'img/scare/real_tears.jpg']);
    // 图里要对准的地方：f = 头 / 脸在图里的位置（0..1），p = object-position（裁成竖的、窄的时候留哪一块）
    for (const ip of [figP, flashP, faceP, faceWideP]) ip.then((im) => { try { if (im) WW.fx?.preload?.([im.src]); } catch (e) { /* ignore */ } });
    const FOCUS = [
      [/behind_you_phone_figure.*_lift/, { f: [0.25, 0.09], p: [0.19, 0.5], w: [0.33, 0.54], fl: 'contrast(1.12) saturate(.7)' }],
      [/behind_you_phone_figure/, { f: [0.25, 0.09], p: [0.19, 0.5], w: [0.33, 0.54] }],
      [/behind_you_figure/, { f: [0.73, 0.12], p: [0.78, 0.5], w: [0.64, 0.62] }],
      [/chairface/, { f: [0.503, 0.294], p: [0.5, 0.5] }],
      [/peekshot/, { f: [0.7, 0.42], p: [0.7, 0.5] }],
      [/real_tears\.jpg|real\.jpg/, { f: [0.44, 0.45], p: [0.42, 0.5] }],
    ];
    const focusOf = (src) => (FOCUS.find(([rx]) => rx.test(src)) || [0, { f: [0.5, 0.45], p: [0.5, 0.5] }])[1];
    // object-fit:cover 以后，图里的一点在框里的位置（%）
    function coverPt(w, h, iw, ih, p, f) {
      const s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s, ox = (w - dw) * p[0], oy = (h - dh) * p[1];
      return [(ox + f[0] * dw) / w * 100, (oy + f[1] * dh) / h * 100];
    }
    // 声音先解码
    const sndP = {};
    for (const k of ['loop', 'slow']) sndP[k] = A.decode(MUSIC[k].url);
    sndP.stop = A.decode('audio/games/hanky_stop.mp3');
    // 真录音（WW.audio 的音效）：先看看文件在不在；不在才用合成的兜底
    const REAL = { step_real: 'step_real_1.mp3', creak_real: 'creak_real_1.mp3', cloth_drop: 'cloth_drop.mp3', sting_hit: 'sting_hit.mp3', thump_low: 'thump_low.mp3',
      glitch_stut: 'glitch_stut_1.mp3', cd_tick: 'cd_tick.mp3', breath_out: 'breath_out_1.mp3', whisper_bed: 'whisper_bed.mp3' };
    const realOk = {};
    for (const k in REAL) fetch(G.asset('audio/sfx/' + REAL[k])).then((r) => { realOk[k] = r.ok; }, () => { realOk[k] = false; });

    // ---- 场景
    const B = P.body;
    const bg = el('div', { class: 'wwg-hk-bg' });
    const NS = 'http://www.w3.org/2000/svg';
    const floor = doc.createElementNS(NS, 'svg'); floor.setAttribute('class', 'wwg-hk-floor');
    floor.innerHTML = `<defs><filter id="hkChalk" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G" result="d"/><feComposite in="d" in2="n" operator="in"/></filter></defs>
      <ellipse class="c1" fill="none" stroke="rgba(236,234,226,.55)" stroke-width="3.2" stroke-dasharray="60 5 22 3 90 6 34 4" filter="url(#hkChalk)"/>
      <ellipse class="c2" fill="none" stroke="rgba(236,234,226,.22)" stroke-width="1.6" stroke-dasharray="40 9 70 5" filter="url(#hkChalk)"/>`;
    const glow = el('div', { class: 'wwg-hk-glow' });
    const candle = el('div', { class: 'wwg-hk-candle', html: CANDLE });
    const ring = el('div', { class: 'wwg-hk-ring' });
    const dark = el('div', { class: 'wwg-hk-dark' });
    const grain = el('div', { class: 'wwg-hk-grain' });
    const lyric = el('div', { class: 'wwg-hk-lyric', 'aria-hidden': 'true' });
    const lyr = [...CHANT].map((ch) => el('span', { text: ch }));
    lyric.append(...lyr);
    const lySpans = lyr.filter((s) => s.textContent !== '，');
    B.append(bg, floor, glow, candle, ring, dark, grain, lyric);
    // 颗粒
    let grainURL = '';
    try {
      const c = doc.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const im = x.createImageData(128, 128);
      for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
      x.putImageData(im, 0, 0); grain.style.backgroundImage = `url(${c.toDataURL()})`;
      for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() < 0.5 ? 0 : 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = Math.random() * 46; }
      x.putImageData(im, 0, 0); grainURL = c.toDataURL();
    } catch (e) { /* ignore */ }
    const TX = G.copy.hanky;
    P.setFoot(TX.foot.before);
    // 光：一轮比一轮暗
    const LIGHT = [{ bgb: 0.84, lamp: 1, r1: 0.62, d: 0.66 }, { bgb: 0.72, lamp: 0.86, r1: 0.54, d: 0.74 }, { bgb: 0.6, lamp: 0.7, r1: 0.47, d: 0.82 }, { bgb: 0.5, lamp: 0.56, r1: 0.4, d: 0.88 }];
    let lightK = 0;
    function setLight(k) { lightK = Math.min(LIGHT.length - 1, k); const L = LIGHT[lightK]; B.style.setProperty('--bgb', L.bgb); B.style.setProperty('--lamp', L.lamp); paintDark(); }

    // ---- 谁在圈里：还在的常客（27 不玩）、你、「在吗」
    const regs = (o.players || (WW.chat?.regulars || ['夜航', '芝士焗饭', '小满', '27'])).filter((n) => n !== '27' && g.present(n));
    const avOf = (n) => { const v = WW.ui?.viewers?.list?.().find((x) => x.name === n); const m = WW.chat?.data?.members?.find?.((x) => x.name === n); return G.avatarOf(n, v?.avatar || m?.avatar); };
    const myName = G.myName();
    const me = { name: myName, av: G.myAvatar(), me: true };
    const others = regs.map((n) => ({ name: n, av: avOf(n), reg: true }));
    const zaima = { name: '在吗', av: G.avatarOf('在吗', 'default'), zaima: true };
    // 从你开始顺时针：你（正下方，离屏幕最近）→ 左下 → 左上 → 右上 → 右下（在吗，在你右手边）
    let people = [me, ...others, zaima];
    const n0 = people.length;
    g.detail.players = n0;
    function seatNode(p) {
      p.sh = el('div', { class: 'wwg-hk-sh' }); p.pool = el('div', { class: 'wwg-hk-pool' });
      p.avEl = el('div', { class: 'av' }, p.blank ? null : el('img', { src: p.av, alt: '' }));
      p.nmEl = el('div', { class: 'nm', text: p.name });
      p.inEl = el('div', { class: 'in' }, p.avEl, el('div', { html: SHOULDERS, style: { display: 'contents' } }));
      p.node = el('div', { class: 'wwg-hk-p' + (p.me ? ' me' : '') + (p.blank ? ' blank' : '') }, p.sh, p.pool, p.inEl, p.nmEl);
      ring.append(p.node);
    }
    people.forEach(seatNode);
    // 它
    const wk = { node: el('div', { class: 'wwg-hk-wk' }), ang: -Math.PI / 2, dip: 1, vis: true };
    wk.sh = el('div', { class: 'wwg-hk-sh' }); wk.pool = el('div', { class: 'wwg-hk-pool' });
    wk.inEl = el('div', { class: 'in', html: KID });
    wk.node.append(wk.sh, wk.pool, wk.inEl);
    ring.append(wk.node);

    // ---- 布局：俯视的椭圆（越靠下离屏幕越近，越大）
    let geo = null;
    function layout() {
      const r = B.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const w = r.width, h = r.height, portrait = h > w * 1.05;
      bg.style.backgroundImage = `url("${G.asset(portrait ? 'img/games/hanky_room_p.jpg' : 'img/games/hanky_room.jpg')}")`;
      const lyH = portrait ? 38 : 46;
      const cy = portrait ? h * 0.47 : h * 0.47;
      const rx = portrait ? w * 0.34 : Math.min(w * 0.26, h * 0.6);
      const ry = rx * (portrait ? 0.78 : 0.4);
      const av = portrait ? Math.round(Math.max(44, Math.min(56, w * 0.135))) : Math.round(Math.max(44, Math.min(68, Math.min(w, h * 1.4) * 0.075)));
      const H = av * 2.3;
      const tok = { rx: rx + av * 0.75, ry: ry + av * 0.62 };
      // 它走的圈：比坐的圈大一圈；正下方（你身后）往屏幕外沉，走出画面
      const wrx = rx + av * 1.0, wry = ry + av * 0.7;
      const dip = Math.max(0, h + H * 1.4 - (cy + wry)) + 12;
      geo = { w, h, cx: w / 2, cy, rx, ry, av, H, tok, wrx, wry, dip, lyH, portrait };
      B.style.setProperty('--av', av + 'px');
      B.style.setProperty('--nmf', (portrait ? 12.5 : 14) + 'px');
      B.style.setProperty('--tb', (portrait ? 104 : 124) + 'px');
      for (const el2 of floor.querySelectorAll('ellipse')) { el2.setAttribute('cx', geo.cx); el2.setAttribute('cy', geo.cy); }
      const c1 = floor.querySelector('.c1'), c2 = floor.querySelector('.c2');
      c1.setAttribute('rx', rx); c1.setAttribute('ry', ry); c2.setAttribute('rx', rx + 3); c2.setAttribute('ry', ry + 2.2);
      const gs = rx * 2.9;
      Object.assign(glow.style, { left: geo.cx + 'px', top: geo.cy + 'px', width: gs + 'px', height: gs * 0.78 + 'px' });
      Object.assign(candle.style, { left: geo.cx + 'px', top: (geo.cy + 6) + 'px' });
      paintDark();
      placeSeats();
      placeWalker();
      placeToken();
    }
    function paintDark() {
      if (!geo) return;
      const L = LIGHT[lightK];
      const r1 = Math.round(geo.rx * L.r1 * 2.4), r2 = Math.round(Math.max(geo.w, geo.h) * 0.85);
      dark.style.background = `radial-gradient(ellipse ${r1 * 1.25}px ${r1}px at ${geo.cx}px ${geo.cy}px, rgba(4,6,12,0) 0, rgba(4,6,12,${(L.d * 0.55).toFixed(2)}) 55%, rgba(3,4,8,${L.d}) 100%), radial-gradient(ellipse ${r2}px ${r2 * 0.8}px at ${geo.cx}px ${geo.cy}px, rgba(0,0,0,0) 40%, rgba(0,0,0,.5) 100%)`;
    }
    const depth = (y) => Math.max(0, Math.min(1.25, (y - (geo.cy - geo.wry)) / (2 * geo.wry)));
    const seatAng = (i, n) => Math.PI / 2 + (i / n) * Math.PI * 2;
    function shadowAt(sh, pool, x, y, s, k = 1) {
      const dx = x - geo.cx, dy = (y - geo.cy) * 1.6, dist = Math.hypot(dx, dy);
      const len = (14 + dist * 0.16 * k) * s, a = Math.atan2(dy, dx);
      Object.assign(sh.style, { width: len + 'px', height: (10 + 6 * k) * s + 'px', transform: `translate(0,-50%) rotate(${a}rad)`, opacity: String(Math.min(1, 0.55 + dist / (geo.rx * 3))) });
      Object.assign(pool.style, { width: geo.av * 0.9 * s + 'px', height: geo.av * 0.3 * s + 'px' });
    }
    function placeSeat(p) {
      const s = 0.8 + 0.36 * depth(p.y);
      p.s = s;
      Object.assign(p.node.style, { left: p.x + 'px', top: p.y + 'px', zIndex: String(10 + Math.round(p.y)) });
      const tf = `translateX(-50%) scale(${s.toFixed(3)})`;
      p.inEl.style.setProperty('--tf', tf);
      p.inEl.style.transform = tf;
      p.nmEl.style.fontSize = '';
      shadowAt(p.sh, p.pool, p.x, p.y, s, 0.7);
      // 离蜡烛远的暗一点
      const dd = Math.hypot(p.x - geo.cx, (p.y - geo.cy) * 1.6) / (geo.rx * 1.6);
      p.avEl.style.setProperty('--avb', (0.98 - dd * 0.22).toFixed(2));
      p.avEl.style.setProperty('--rim', (0.42 - dd * 0.2).toFixed(2));
    }
    function placeSeats() {
      const n = people.length;
      people.forEach((p, i) => { p.ang = seatAng(i, n); p.x = geo.cx + Math.cos(p.ang) * geo.rx; p.y = geo.cy + Math.sin(p.ang) * geo.ry; placeSeat(p); });
    }
    function walkXY(a, dipK = 1) {
      const sn = Math.sin(a);
      return { x: geo.cx + Math.cos(a) * geo.wrx, y: geo.cy + sn * geo.wry + Math.pow(Math.max(0, sn), 7) * geo.dip * dipK };
    }
    let wkFace = 1;
    function placeWalker(a = wk.ang, dipK = wk.dip) {
      if (!geo) return;
      wk.ang = a; wk.dip = dipK;
      const q = wk.at || walkXY(a, dipK);
      const s = 0.6 + 0.78 * depth(Math.min(q.y, geo.cy + geo.wry));
      wk.x = q.x; wk.y = q.y; wk.s = s;
      Object.assign(wk.node.style, { left: q.x + 'px', top: q.y + 'px', zIndex: String(10 + Math.round(q.y)), display: wk.vis ? '' : 'none' });
      const svg = wk.inEl.firstChild;
      svg.setAttribute('width', (geo.H * 64 / 150).toFixed(1)); svg.setAttribute('height', geo.H.toFixed(1));
      wk.inEl.style.transform = `translateX(-50%) scale(${(s * wkFace).toFixed(3)},${s.toFixed(3)})`;
      shadowAt(wk.sh, wk.pool, q.x, q.y, s, 1.3);
    }

    // ---- 你（第 3 轮你拿着手绢走）
    const tk = { node: null, ang: Math.PI / 2, tgt: Math.PI / 2, on: false };
    function makeToken() {
      tk.avEl = el('div', { class: 'av' }, el('img', { src: me.av, alt: '' }));
      tk.hk = el('div', { class: 'hkc', html: CLOTH });
      tk.inEl = el('div', { class: 'in' }, el('div', { style: { position: 'relative' } }, tk.avEl, tk.hk), el('div', { class: 'nm', text: myName }));
      tk.sh = el('div', { class: 'wwg-hk-sh' }); tk.pool = el('div', { class: 'wwg-hk-pool' });
      tk.node = el('div', { class: 'wwg-hk-me grab' }, tk.sh, tk.pool, tk.inEl);
      ring.append(tk.node);
    }
    const tokXY = (a) => ({ x: geo.cx + Math.cos(a) * geo.tok.rx, y: geo.cy + Math.sin(a) * geo.tok.ry });
    function placeToken() {
      if (!tk.node || !geo) return;
      const q = tk.at || tokXY(tk.ang);
      const s = 0.82 + 0.36 * depth(q.y);
      tk.x = q.x; tk.y = q.y; tk.s = s;
      Object.assign(tk.node.style, { left: q.x + 'px', top: q.y + 'px', zIndex: String(12 + Math.round(q.y)) });
      tk.inEl.style.transform = `translateX(-50%) scale(${s.toFixed(3)})`;
      shadowAt(tk.sh, tk.pool, q.x, q.y, s, 0.9);
    }
    layout();
    g.panel.onLayout = () => requestAnimationFrame(layout);
    setLight(0);

    // ---- 声音
    // 真录音都走 WW.audio（跟着页面的总音量，HRTF 放在你屋里）；声音没开、文件没有，才用 G.audio 合成的兜底
    const AU = () => (WW.audio && WW.audio.started ? WW.audio : null);
    function real(name, o2, fb) {
      const au = AU();
      if (au && au.sfx && realOk[name] !== false) { const h = au.sfx(name, o2 || {}); if (h) return h; }
      if (fb) fb();
      return null;
    }
    const thudFb = (gain) => A.synth.thud().then((b) => { if (b && g.alive) A.play(b, { close: true, pan: 0.0001, gain }); });
    // 刺耳的一下：WW.audio.sting（站点唯一那套刺耳声）；没有就直接放那条真录音；再没有才是合成的闷响
    function hit(o2) {
      const au = AU();
      if (au && au.sting) { try { au.sting({ gain: o2.gain, pre: 0, dur: o2.dur }); return; } catch (e) { /* fall through */ } }
      if (au && au.sfx && realOk.sting_hit !== false) { au.sfx('sting_hit', { gain: o2.gain }); return; }
      thudFb(o2.gain + 4);
    }
    // 真正的静音：直播的声音（雨、屋里、她那边）一下切成数字零。八音盒、脚步、手绢、刺耳声不经过那道门，照样响
    let cutOn = false;
    function silence(on) {
      if (on) { const au = AU(); if (au && au.cut) { try { au.cut('silence'); cutOn = true; } catch (e) { /* ignore */ } } return; }
      if (!cutOn) return;
      cutOn = false;
      try { const c = WW.audio?.state?.()?.cut; if (!c || c === 'silence') WW.audio.cut('restore'); } catch (e) { /* ignore */ }
    }
    g.onEnd(() => silence(false));
    // 位置（米，听的人坐在你的位子上、面朝蜡烛；x 右、y 上、z 往后）。圈：坐的半径 RS，它走的半径 RW，地板在耳朵下面 EAR
    const RW = 1.9, RS = 1.35, EAR = -0.78;
    const ringPos = (a, r = RW) => ({ x: Math.cos(a) * r, y: EAR, z: Math.sin(a) * r - RS });
    // 屏幕上的一点，听的人在屏幕上 (lx, ly)（第 3 轮你站起来了）
    const screenPos = (x, y, lx, ly) => ({ x: (x - lx) / geo.wrx * RW, y: EAR, z: (y - ly) / geo.wry * RW });
    const distOf = (p) => Math.hypot(p.x, p.y, p.z);
    const lvlAt = (p, base) => Math.min(base + 6, base - 20 * Math.log10(Math.max(0.5, distOf(p))));
    // 它的脚步：小孩，轻一点快一点（rate > 1）；绕到你身后、离你近的时候更常踩响地板
    let stepI = 0;
    function stepAt(p, o2 = {}) {
      const gain = lvlAt(p, o2.base != null ? o2.base : -3);
      const au = AU();
      if (au && au.sfx && realOk.step_real !== false) {
        au.sfx('step_real', { pos: p, gain, rate: o2.rate || 1.08 + Math.random() * 0.08 });
        const near = p.z > 0.1 && distOf(p) < 1.3;
        if (Math.random() < (o2.creak != null ? o2.creak : near ? 0.35 : 0.1)) au.sfx('creak_real', { pos: p, gain: gain - 8, delay: 0.06 + Math.random() * 0.05, rate: 0.95 + Math.random() * 0.1 });
        return;
      }
      const behindish = p.z > 0.15, pan = Math.max(-0.9, Math.min(0.9, p.x / Math.max(0.6, Math.hypot(p.x, p.z))));
      A.synth.step(stepI++).then((b) => { if (!g.alive || !b) return; if (behindish) A.play(b, { behind: true, behindSide: pan * 0.6, gain: gain - 9 }); else A.play(b, { pan: pan || 0.0001, gain: gain - 11, raw: true }); });
    }
    // 你自己的脚步（第 3 轮你拿着手绢走）：就在你脚下，轻
    function ownStep() {
      const au = AU();
      if (au && au.sfx && realOk.step_real !== false) { au.sfx('step_real', { pos: { x: 0.04, y: -1.0, z: 0.08 }, gain: -10, rate: 0.9 + Math.random() * 0.06 }); return; }
      A.synth.step(stepI++).then((b) => { if (b && g.alive) A.play(b, { pan: 0.0001, gain: -16, raw: true }); });
    }
    // 音乐：八音盒。自己管放到哪（跳针要从中间接着放）；硬停 = 一下就没了，后面是真正的静音
    // 第 3 轮的慢版要能一直转（拼两遍，转完再从头）
    const mb = { kind: null, h: null, gen: 0 };
    let musT0 = 0;
    let slowBuf = null;
    async function getBuf(kind) {
      const src = await sndP[kind];
      if (!src || kind !== 'slow') return src;
      if (slowBuf) return slowBuf;
      try {
        const sr = src.sampleRate, L = Math.round(MUSIC.slow.L * sr), d0 = src.getChannelData(0);
        let off = 0; while (off < 4000 && off < d0.length && Math.abs(d0[off]) < 1e-4) off++;
        if (off >= 4000) off = 0;
        const out = A.ctx().createBuffer(src.numberOfChannels, L * 2, sr);
        for (let c = 0; c < src.numberOfChannels; c++) { const s = src.getChannelData(c).subarray(off, off + L), dst = out.getChannelData(c); dst.set(s, 0); dst.set(s, L); }
        slowBuf = out;
      } catch (e) { slowBuf = src; }
      return slowBuf;
    }
    function stopMusic() { mb.gen++; mb.kind = null; const h = mb.h; mb.h = null; try { h?.stop?.(); } catch (e) { /* ignore */ } }
    async function startMusic(kind, off = 0) {
      stopMusic();
      const gen = mb.gen;
      mb.kind = kind;
      const buf = await getBuf(kind);
      if (!buf || gen !== mb.gen || !g.alive) return;
      const go = async (from) => {
        const h = await g.track(from > 0.01 ? A.slice(buf, from) : buf, { gain: kind === 'slow' ? -1 : 0 });
        if (!h) return;
        if (gen !== mb.gen) { h.stop(); return; }
        mb.h = h; musT0 = g.now() - from * 1000;
        h.ended.then(() => { if (gen === mb.gen && mb.h === h && g.alive) go(0); });
      };
      await go(off);
      karaoke.on = true; karaoke.kind = kind;
    }
    // 跳针：往回跳一小截，同一小截连着响两遍（DDLC 那种），每跳一下一声干的「嗒」
    function musicSkip(times = 2, back = 0.26) {
      if (!mb.h || !mb.kind) return;
      const kind = mb.kind, pos = (g.now() - musT0) / 1000, from = Math.max(0, pos - back);
      const jump = () => { if (!g.alive || mb.kind !== kind) return; startMusic(kind, from); real('cd_tick', { gain: -3 }); };
      jump();
      for (let i = 1; i < times; i++) g.later(i * back * 1000, jump);
    }
    // 歌停：八音盒的机关一下卡住（hanky_stop），同一帧直播的声音也切成真正的静音
    function hardStop(gain = -11) {
      karaoke.on = false;
      stopMusic();
      silence(true);
      sndP.stop.then((b) => { if (b && g.alive) A.play(b, { gain, pan: 0.0001 }); });
    }
    g.onEnd(stopMusic);
    // 走字：唱到哪个字亮哪个字；一句从头唱就全暗；歌硬停的时候停在那儿
    const karaoke = { on: false, kind: 'loop', lit: -1 };
    function karaokeTick() {
      if (!karaoke.on || !mb.h) return;
      const M = MUSIC[karaoke.kind];
      const t = ((g.now() - musT0) / 1000) % M.L, beat = t * M.bpm / 60;
      const start = LINE_STARTS.filter((b) => b <= beat + 1e-6).pop() ?? 0;
      const on = new Set(SYL.filter((s) => s.beat >= start - 1e-6 && s.beat <= beat).map((s) => s.i));
      const key = [...on].join(',');
      if (key === karaoke.key) return;
      karaoke.key = key;
      lySpans.forEach((s, i) => s.classList.toggle('on', on.has(i)));
    }
    function karaokeReset() { karaoke.key = ''; lySpans.forEach((s) => s.classList.remove('on')); }

    // ---- 每一帧
    const frameFns = new Set();
    let raf = 0;
    const frame = () => { if (!g.alive) return; raf = requestAnimationFrame(frame); if (g.paused) return; karaokeTick(); for (const f of frameFns) { try { f(); } catch (e) { console.warn(e); } } };
    raf = requestAnimationFrame(frame);
    g.onEnd(() => cancelAnimationFrame(raf));
    g.onPause(() => P.root.classList.add('is-paused'));
    g.onResume(() => P.root.classList.remove('is-paused'));

    // 它沿着圈从 a0 走到 a1（弧度，顺时针增大）。走到最后放慢一点。每 0.34 秒一步
    function walk(a0, a1, sp, o2 = {}) {
      return new Promise((res) => {
        const dur = Math.abs(a1 - a0) / sp * 1000;
        const t0 = g.now();
        let nextStep = 0;
        wk.node.classList.add('walking');
        const f = () => {
          if (!g.alive) { frameFns.delete(f); res(); return; }
          const k = Math.min(1, (g.now() - t0) / dur);
          const e = o2.ease === false ? k : (k < 0.82 ? k * 0.94 / 0.82 : 0.94 + (1 - Math.pow(1 - (k - 0.82) / 0.18, 2)) * 0.06);
          const a = a0 + (a1 - a0) * e;
          const prevX = wk.x;
          placeWalker(a);
          if (prevX != null && Math.abs(wk.x - prevX) > 0.05) { const f2 = wk.x > prevX ? 1 : -1; if (f2 !== wkFace) { wkFace = f2; placeWalker(a); } }
          const el2 = g.now() - t0;
          if (el2 >= nextStep && k < 1) { nextStep = el2 + 340; stepAt(o2.listener ? screenPos(wk.x, wk.y, o2.listener.x, o2.listener.y) : ringPos(a)); }
          if (o2.onAng) o2.onAng(a);
          if (k >= 1) { frameFns.delete(f); wk.node.classList.remove('walking'); res(); }
        };
        frameFns.add(f);
      });
    }
    // 走到一个点（离开圈：进你的位子 / 走出画面）
    function walkToPoint(x1, y1, ms) {
      return new Promise((res) => {
        const x0 = wk.x, y0 = wk.y, t0 = g.now(); let nextStep = 0;
        wk.node.classList.add('walking');
        if (Math.abs(x1 - x0) > 2) { wkFace = x1 > x0 ? 1 : -1; }
        const f = () => {
          if (!g.alive) { frameFns.delete(f); res(); return; }
          const k = Math.min(1, (g.now() - t0) / ms);
          wk.at = { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k };
          placeWalker();
          const el2 = g.now() - t0;
          if (el2 >= nextStep && k < 1) { nextStep = el2 + 340; stepAt(tk.node ? screenPos(wk.x, wk.y, tk.x, tk.y) : screenPos(wk.x, wk.y, me.x, me.y)); }
          if (k >= 1) { frameFns.delete(f); wk.node.classList.remove('walking'); res(); }
        };
        frameFns.add(f);
      });
    }
    // 手绢落在 target 身后（圈外侧）
    let cloth = null;
    function clothAt(target) {
      cloth?.remove();
      const a = target.ang, r = 1 + (geo.av * 0.55) / geo.rx;
      const x = geo.cx + Math.cos(a) * geo.rx * r, y = geo.cy + Math.sin(a) * geo.ry * r + (Math.sin(a) > 0.5 ? geo.av * 0.55 : 6);
      cloth = el('div', { class: 'wwg-hk-cloth', html: CLOTH, style: { left: x + 'px', top: y + 'px', zIndex: String(11 + Math.round(y)) } });
      cloth.firstChild.style.transform = `translate(-50%,-50%) scale(${(0.8 + 0.4 * depth(y)).toFixed(2)})`;
      ring.append(cloth);
      return { x, y };
    }
    // 手绢落地：真的一小团布落在地板上。p = 落在哪（米，相对听的人）；behind = 就落在你椅子后面
    function clothSound(p, behind) {
      const au = AU();
      if (au && realOk.cloth_drop !== false) {
        if (behind && au.clothDrop) { au.clothDrop({ side: 'right', gain: 6 }); return; }
        if (!behind && au.sfx) { au.sfx('cloth_drop', { pos: p, gain: lvlAt(p, 2) }); return; }
      }
      A.synth.cloth().then((b) => {
        if (!b || !g.alive) return;
        if (behind) { A.play(b, { behind: true, gain: 4 }); A.vibrate([30, 40, 30]); }
        else A.play(b, { gain: lvlAt(p, 2) - 8, pan: Math.max(-0.8, Math.min(0.8, p.x / Math.max(0.6, Math.hypot(p.x, p.z)))) || 0.0001, raw: true });
      });
    }
    // 「回头」：3 秒
    function turnButton(ms = 3000) {
      return new Promise((res) => {
        const C = 2 * Math.PI * 70;
        const btn = el('button', { class: 'wwg-hk-turn', type: 'button', html: `<svg viewBox="0 0 148 148"><circle cx="74" cy="74" r="70" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg>回头` });
        btn.style.top = (geo.cy - geo.ry * 0.15) + 'px';
        B.append(btn);
        const circ = btn.querySelector('circle');
        const t0 = g.now();
        let done = false;
        const fin = (v) => { if (done) return; done = true; btn.remove(); res(v); };
        btn.addEventListener('click', (e) => { e.stopPropagation(); fin(true); });
        const f = () => { if (done) return; if (!g.alive) return fin(false); const k = (g.now() - t0) / ms; circ.setAttribute('stroke-dashoffset', String(C * Math.min(1, k))); if (k >= 1) fin(false); else requestAnimationFrame(f); };
        f();
        g.onEnd(() => fin(false));
      });
    }
    const say = (u, t, ms = 0) => g.later(ms, () => { if (g.present(u)) g.viewer(u, t); });
    function bubble(p, text, ms = 2600) {
      const b = el('div', { class: 'wwg-hk-bub', text });
      p.inEl.append(b);
      // 别超出面板
      requestAnimationFrame(() => { const br = b.getBoundingClientRect(), pr = B.getBoundingClientRect(); const dx = Math.min(0, pr.right - 8 - br.right) + Math.max(0, pr.left + 8 - br.left); if (dx) b.style.transform = `translateX(calc(-50% + ${dx / (p.s || 1)}px))`; });
      g.later(ms, () => b.remove());
      g.onEnd(() => b.remove());
      return b;
    }
    const norm = (a) => { a %= Math.PI * 2; return a < 0 ? a + Math.PI * 2 : a; };
    // 「转过来对着你」：头像一下子往你那边探一点（同一帧，所有人一起）
    const lean = (p, x, y) => { const d = Math.hypot(x - p.x, y - p.y) || 1, k = geo.av * 0.16; p.node.style.setProperty('--lean', `${((x - p.x) / d * k).toFixed(1)}px ${((y - p.y) / d * k).toFixed(1)}px`); };
    // ---- 吓人的画面：都走 WW.fx.hit（同一帧：黑 + 图 + 声音 + 定格跳帧，硬切回来）。面板里玩就只盖住面板，手机上盖住整个页面
    const grainEl = () => { const d = el('div', { class: 'gr' }); if (grainURL) d.style.backgroundImage = `url(${grainURL})`; return d; };
    const hitFrame = () => (pageWide() ? null : P.root);
    const frameRect = () => (pageWide() ? { left: 0, top: 0, width: innerWidth, height: innerHeight } : P.root.getBoundingClientRect());
    // 图铺满、对准它的头 / 那张脸：object-position 给 fx，放大的中心（transform-origin）在 content 里设到那张脸上
    function aim(im) {
      const F = focusOf(im.src), r = frameRect();
      const iw = im.naturalWidth || 1, ih = im.naturalHeight || 1;
      // 竖着的框里放横的照片（手机）：图横着露出 w 那一段、上下渐隐到黑，不硬裁成一条黑
      if (F.w && r.height > r.width * 1.1 && iw > ih) {
        const W = 100 / F.w[1], left = -(F.w[0] - F.w[1] / 2) * W;
        const H = W * (r.width / r.height) * (ih / iw);           // 图的高（占框高的 %）
        const top = 47 - H / 2;
        const band = { inset: 'auto', left: left.toFixed(2) + '%', top: top.toFixed(2) + '%', width: W.toFixed(2) + '%', height: H.toFixed(2) + '%',
          WebkitMaskImage: 'linear-gradient(to bottom,transparent 0,#000 3%,#000 84%,transparent 100%)', maskImage: 'linear-gradient(to bottom,transparent 0,#000 3%,#000 84%,transparent 100%)' };
        // 暗角对着这一段的中间（对着头的话，亮着的屏幕和你都被压黑了）；往前一跳还是朝它的头
        return { pos: 'center', band, fl: F.fl, io: `${(F.f[0] * 100).toFixed(1)}% ${(F.f[1] * 100).toFixed(1)}%`, ox: '50%', oy: '47%' };
      }
      const [ox, oy] = coverPt(r.width || 1, r.height || 1, iw, ih, F.p, F.f);
      return { pos: `${F.p[0] * 100}% ${F.p[1] * 100}%`, fl: F.fl, ox: ox.toFixed(1) + '%', oy: oy.toFixed(1) + '%' };
    }
    // fx 那一层的舞台里加暗角 / 扫描线 / 颗粒；返回那张图（fx 放的）
    function dress(stg, A2, o2 = {}) {
      stg.classList.add('wwg-hk-fx');
      stg.style.setProperty('--fx', A2.ox); stg.style.setProperty('--fy', A2.oy);
      const img = stg.querySelector('img');
      if (img) {
        if (A2.band) Object.assign(img.style, A2.band);
        img.style.transformOrigin = A2.band ? A2.io : `${A2.ox} ${A2.oy}`;
        if (o2.filter) img.style.filter = o2.filter;
        if (o2.scale) img.style.transform = `scale(${o2.scale})`;
      }
      const vg = o2.vg === false ? null : el('div', { class: 'vg' });
      stg.append(...[vg, el('div', { class: 'ln' }), grainEl()].filter(Boolean));
      return { img, vg };
    }
    const fxOk = () => !!(WW.fx && WW.fx.hit);
    let stopBreath = () => {};
    // 回头：它就站在你身后。照片硬切进来 1.2 秒：不是吓一跳，是发现——同一帧贴着你后背一下很低的闷响，然后什么声音都没有
    //（屋里本来就静着，这一下以后连衣服的窸窣都没了）。0.52 秒时往前一跳，朝它的头（又一下闷响，更近），硬切出去
    async function figureCut() {
      const im = await figP;
      if (!g.alive) return;
      if (!im || !fxOk()) { hit({ gain: safe ? -14 : -4, dur: 0.5 }); return; }
      const A2 = aim(im);
      if (safe) {
        // 安全模式：不黑、不跳。淡淡地叠一层，一下很轻的闷响
        await WW.fx.hit({ frame: hitFrame(), black: false, image: im.src, pos: A2.pos, ms: 1300, passThrough: true, safe: true,
          sound: [() => real('thump_low', { gain: -16 }, () => thudFb(-18))],
          content(stg) { const { img } = dress(stg, A2, { filter: 'brightness(1.35) saturate(.6)', vg: false }); stg.style.opacity = '0'; stg.style.transition = 'opacity .25s ease'; requestAnimationFrame(() => { stg.style.opacity = '.42'; }); return null; } }).done;
        return;
      }
      const h = WW.fx.hit({
        frame: hitFrame(), image: im.src, pos: A2.pos, ms: 1200, motion: ['stop'], passThrough: true, buzz: 160, stimulus: 'scare', after: 'snap',
        sound: [() => { silence(true); stopBreath(); real('thump_low', { pos: { x: 0, y: -0.1, z: 0.7 }, gain: 0 }, () => thudFb(-2)); }],
        content(stg, ctl) {
          const { img } = dress(stg, A2, { filter: A2.fl || 'brightness(2.4) contrast(1.5) saturate(.6)', scale: 1.05 });
          // 往前一跳：它离你更近了（同一帧贴着你后背一下闷响）
          ctl.at(520, () => { if (img) img.style.transform = 'scale(1.3)'; real('thump_low', { pos: { x: 0.12, y: 0.05, z: 0.35 }, gain: -1 }, () => thudFb(-3)); });
          return null;
        },
      });
      await h.done;
    }
    // 没回头：被抓住了。拼凑图占满（同一帧刺耳的一下），0.38 秒一跳切到那张脸上（数字的一下撕裂），0.52 秒后全黑，
    // 黑 0.9 秒，硬切回来——静音还留着（这一轮结束才回来）
    async function caughtFlash() {
      const im = await flashP;
      if (!g.alive) return;
      if (safe || !im || !fxOk()) { real('thump_low', { gain: safe ? -14 : -4 }, () => thudFb(safe ? -14 : -4)); return; }
      const A2 = aim(im), fm = o.flashMs || 380;
      const h = WW.fx.hit({
        frame: hitFrame(), image: [{ src: im.src, at: 0 }, { src: null, at: fm + 520 }], pos: A2.pos, ms: fm + 520 + 900,
        motion: ['stop'], passThrough: true, buzz: 300, stimulus: 'scare', after: 'snap',
        sound: [() => hit({ gain: -2, dur: 0.42 }), { name: () => real('glitch_stut', { gain: -5 }, null), delay: fm }],
        content(stg, ctl) {
          const { img, vg } = dress(stg, A2, { filter: 'brightness(1.14) contrast(1.15)', scale: 1.04 });
          // 竖屏（手机）：照片本来就只露出中间一条，推得少一点、暗部提得多一点——看得出缩在椅子里的那个人形，不只是两点光
          const tall = frameRect().height > frameRect().width * 1.1;
          ctl.at(fm, () => { if (img) { img.style.transform = tall ? 'scale(1.6)' : 'scale(2.4)'; img.style.filter = tall ? 'brightness(2.3) contrast(1.35) grayscale(.35)' : 'brightness(1.7) contrast(1.6) grayscale(.35)'; } });
          ctl.at(fm + 520, () => vg?.remove());     // 全黑：只剩一点颗粒
          return null;
        },
      });
      await h.done;
    }
    // 空白头像里的脸：从那个小圆圈里一顿一顿地长出来（定格 4 下，每下 125 毫秒），撑满面板（手机：整个页面），
    // 然后一动不动停 1.2 秒，一下缩回去。onHold：撑满的那一帧（声音在这一帧断）
    const FACE_STEP = 125, FACE_STEPS = 3, FACE_HOLD = 1200;
    async function faceZoom(sq, wide, onHold) {
      if (!fxOk()) { onHold?.(); await g.sleep(FACE_HOLD); return; }
      const r = frameRect(), tall = r.height > r.width;
      const im = (!tall && wide) || sq;
      const ar = blank.avEl.getBoundingClientRect();
      const ax = ar.left - r.left, ay = ar.top - r.top, sx = ar.width / r.width, sy = ar.height / r.height;
      const h = WW.fx.hit({
        frame: hitFrame(), image: im.src, pos: im === wide ? '42% 50%' : '50% 42%', ms: FACE_STEP * FACE_STEPS + FACE_HOLD, passThrough: true, stimulus: 'scare', after: 'snap',
        content(stg, ctl) {
          stg.classList.add('wwg-hk-fx');
          const img = stg.querySelector('img');
          // 竖的：方图横着占满（上下留黑），不裁掉半张脸
          if (img && tall) Object.assign(img.style, { inset: 'auto', left: '-9%', top: '50%', width: '118%', height: 'auto', aspectRatio: '1', transform: 'translateY(-50%)' });
          stg.append(el('div', { class: 'ln' }), grainEl());
          const box = stg.parentNode;
          box.style.transformOrigin = '0 0';
          // k = 0：就是那个小圆圈（宽高各缩各的，正好是个圆）；k = 1：撑满。中间没有过渡，一下一下跳
          const step = (k) => {
            box.style.transform = k >= 1 ? 'none' : `translate(${(ax * (1 - k)).toFixed(1)}px,${(ay * (1 - k)).toFixed(1)}px) scale(${(sx + (1 - sx) * k).toFixed(4)},${(sy + (1 - sy) * k).toFixed(4)})`;
            box.style.borderRadius = k >= 1 ? '0' : `${(50 * (1 - k)).toFixed(1)}%`;
          };
          step(0);
          for (let i = 1; i <= FACE_STEPS; i++) ctl.at(FACE_STEP * i, () => { step(i / FACE_STEPS); if (i === FACE_STEPS) { try { onHold?.(); } catch (e) { console.warn(e); } } });
          return null;
        },
      });
      await h.done;
    }
    // 八音盒往下塌一个半音：从现在放到的地方接着放，速度（音高）在 375 毫秒里滑下去 2^(-1/12)。先离线渲染好，到时候直接接上
    function renderSag(buf, pos, ramp) {
      const OC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
      if (!OC || !buf) return Promise.resolve(null);
      try {
        const sr = buf.sampleRate, oc = new OC(buf.numberOfChannels, Math.ceil(sr * 2.4), sr);
        const s0 = oc.createBufferSource(); s0.buffer = buf; s0.loop = true;
        s0.playbackRate.setValueAtTime(1, 0); s0.playbackRate.linearRampToValueAtTime(Math.pow(2, -1 / 12), ramp);
        s0.connect(oc.destination); s0.start(0, ((pos % buf.duration) + buf.duration) % buf.duration);
        return oc.startRendering().catch(() => null);
      } catch (e) { return Promise.resolve(null); }
    }
    // 「谁也不许说」：平台上照常发一条醒目留言；面板正中间钉一张放大的。同一帧八音盒跳针
    function bigSuperchat(user, text) {
      const color = '#427d9e';
      g.superchat(user, text, { ms: 40000, color, avatar: 'default', inPanel: false });
      const bar = el('i', { class: 'bar' });
      const card = el('div', { class: 'wwg-hk-sc', style: { '--sc': color } },
        el('div', { class: 'h' }, el('img', { src: G.avatarOf(user, 'default'), alt: '' }), el('span', { text: user }), el('span', { class: 'tag', text: '醒目留言' })),
        el('div', { class: 'b', text }), bar);
      bar.style.animationDuration = '7000ms';
      B.append(card);
      musicSkip();
      g.later(7000, () => { card.classList.add('is-out'); g.later(450, () => card.remove()); });
      g.onEnd(() => card.remove());
      return () => card.remove();      // 歌一停，同一帧它也没了
    }
    // 圈里的蜡烛一抖，一下暗一档（不是慢慢暗）
    function candleDip(k) {
      B.classList.add('hk-snap');
      glow.classList.remove('gutter'); void glow.offsetWidth; glow.classList.add('gutter');
      setLight(k != null ? k : lightK + 1);
      requestAnimationFrame(() => requestAnimationFrame(() => B.classList.remove('hk-snap')));
    }

    // WW.audio 第一次放某个音效时才去取文件：手绢和耳语先悄悄放一遍（-120 dB），到时候同一帧就能响
    const warm = (name) => real(name, { gain: -120 }, null);
    warm('cloth_drop');
    await g.intro({ title: TX.title, steps: TX.steps, go: '开始' });
    say('芝士焗饭', '小学以后就没玩过丢手绢了w', 1500);

    // ---- 第 1 轮：小满（她已经下线了就落到芝士焗饭，再没有就落到还在的常客）
    g.round(1);
    P.setInfo('第1/3轮');
    g.prompt(TX.round[1]);
    const xm = people.find((p) => p.name === '小满') || people.find((p) => p.name === '芝士焗饭') || people.find((p) => p.reg) || zaima;
    karaokeReset();
    await startMusic('loop');
    await g.sleep(900);
    // 从最上面出发，顺时针绕一整圈多一点，停在小满身后（中途从你身后走出画面一次：脚步从你背后过去）
    let a = -Math.PI / 2;
    let a1 = xm.ang; while (a1 < a + Math.PI * 2) a1 += Math.PI * 2;
    await walk(a, a1, 0.5);
    g.check();
    a = a1;
    // 歌一下卡住，屋里的声音也一下没了；静里一声布落在小满身后
    hardStop(-12);
    wk.node.classList.add('nohk');
    clothAt(xm);
    clothSound(ringPos(xm.ang, RS + 0.35), false);
    await g.sleep(1300);
    cloth?.remove(); cloth = null;
    // 小满蹦起来的同一帧，屋里的声音回来（虚惊一场）
    silence(false);
    xm.node.classList.add('hop');
    g.later(900, () => xm.node.classList.remove('hop'));
    // 落在谁身后谁应一声，各用各的说法：小满不打 w，夜航只会「嗯」，在吗只会「在吗」
    const CAUGHT = { 小满: ['抓到了', '吓我一跳'], 芝士焗饭: ['抓到了', '诶 是我'], 夜航: ['嗯', '嗯'], 在吗: ['在吗', ''] };
    const [bub, dm] = CAUGHT[xm.name] || ['嗯', ''];
    bubble(xm, bub, 2200);
    g.toast(`${xm.name}捡到了手绢`, 'ok', 1500);
    if (dm) say(xm.name, dm, 500);
    await g.sleep(2400);
    wk.node.classList.remove('nohk');

    // ---- 第 2 轮：你
    g.round(2);
    P.setInfo('第2/3轮');
    setLight(1);
    karaokeReset();
    await startMusic('loop');
    P.setFoot(TX.foot.r2);
    // 绕：先从你身后走出画面一次（还会回来），再绕一圈，第二次走到你身后就不回来了
    let a2 = me.ang; while (a2 < a + 0.2) a2 += Math.PI * 2;
    a2 += Math.PI * 2;
    let sc = null;
    await walk(a, a2, 0.56, {
      onAng: (x) => {
        // 第二次往你身后去的时候：「在吗」发醒目留言（警告还是串通，说不清）
        if (!sc && a2 - x < 1.2) sc = bigSuperchat('在吗', '谁也不许说');
      },
    });
    g.check();
    a = a2;
    // 最后几步就停在你背后，没再出来
    wk.vis = false; placeWalker();
    await g.sleep(700);
    hardStop(-12);
    sc?.();
    P.setFoot('');
    await g.sleep(500 + Math.random() * 700);
    // 真正的静音里，身后一声布落地（戴耳机就在你椅子后面）
    wk.node.classList.add('nohk');
    clothSound(null, true);
    // 等你回头的时候，背后很近的地方慢慢呼了一口气
    let brH = null;
    const br = g.later(1700, () => { brH = real('breath_out', { pos: { x: 0.1, y: 0.12, z: 0.32 }, gain: -10 }, () => A.synth.breath().then((b) => { if (b && g.alive) A.play(b, { behind: true, gain: -9 }); })); });
    stopBreath = () => { g.clear(br); try { brH?.stop?.(); } catch (e) { /* ignore */ } brH = null; };
    // 「回头」出来的同一刻：大字说现在该干什么（3 秒的窗口照旧，从按钮出来开始算）
    const pr2 = g.prompt(TX.round[2]);
    const turned2 = await turnButton(o.turnMs || 3000);
    pr2?.remove(); P.setFoot('');
    g.clear(br);
    let turned = 0, caught = false;
    const behindMe = () => ({ x: me.x + geo.av * 0.1, y: Math.min(geo.h + geo.H * 0.62, me.y + geo.H * 1.15) });
    if (turned2) {
      // 回头了：它就站在你身后。先在画面里站好（硬切出去的时候它就在那儿），照片硬切进来 1.2 秒
      turned++;
      wk.at = behindMe(); wk.vis = true; wkFace = -1; wk.node.classList.add('lit'); placeWalker();
      await figureCut();
      g.check();
      // 硬切回来的同一帧：肩上灭一把火，圈里的蜡烛一抖暗一档。它还站在你身后，一直很静
      G.flames.out('hanky');
      candleDip();
      await g.sleep(3200);
      wk.node.classList.remove('lit');
    } else {
      caught = true;
      g.round(2, { caught: true });
      wk.at = behindMe(); wk.vis = true; wkFace = -1; placeWalker();
      // 拼凑图占满面板，一跳切到那张脸，黑屏，真正的静音；画面回来的时候它站在你身后，她在你背后说话
      await caughtFlash();
      g.toast('被抓住了', 'warn', 1800);
      g.later(safe ? 600 : 300, () => g.voice('caught', { behind: true, gain: 2 }));
      await g.sleep(2800);
    }
    g.check();

    // ---- 第 3 轮：轮到你拿手绢。你一站起来，它就坐进你的位子
    g.round(3, { caught });
    P.setInfo('第3/3轮');
    warm('whisper_bed');
    setLight(Math.max(2, lightK));
    g.prompt(TX.round[3]);
    makeToken();
    tk.ang = Math.PI / 2; tk.tgt = tk.ang;
    // 你的头像从位子上起来，站到圈外
    me.node.style.visibility = 'hidden';
    tk.at = { x: me.x, y: me.y }; placeToken();
    await g.sleep(60);
    { const t0 = g.now(), p1 = tokXY(tk.ang); await new Promise((res) => { const f = () => { const k = Math.min(1, (g.now() - t0) / 600); tk.at = { x: me.x + (p1.x - me.x) * k, y: me.y + (p1.y - me.y) * k }; placeToken(); if (k >= 1 || !g.alive) { frameFns.delete(f); tk.at = null; placeToken(); res(); } }; frameFns.add(f); }); }
    // 它走进你的位子坐下（静里只有它的脚步）：一下子，那儿是一个空白的头像，没有名字
    await walkToPoint(me.x - geo.av * 0.9, me.y + geo.av * 0.25, 1500);
    g.check();
    const blank = { name: '', av: '', blank: true };
    seatNode(blank);
    const iMe = people.indexOf(me);
    people[iMe] = blank;           // 它坐在你原来的位子上
    blank.ang = me.ang; blank.x = me.x; blank.y = me.y; placeSeat(blank);
    wk.vis = false; wk.at = null; placeWalker();
    me.node.remove();
    // 同一帧：画面跳一下。直播的声音一下回来、卡一下，你原来那个位子的地板响一声，一声干的「嗒」
    silence(false);
    try { WW.audio?.corrupt?.('jerk'); WW.audio?.glitch?.('hiccup', 160, { gain: -4 }); } catch (e) { /* ignore */ }
    real('creak_real', { pos: screenPos(blank.x, blank.y, tk.x, tk.y), gain: -2 }, null);
    real('cd_tick', { gain: -4 }, () => A.synth.tap().then((b) => { if (b && g.alive) A.play(b, { gain: -6, pan: 0.0001, raw: true }); }));
    await g.sleep(500);
    // 你绕着走
    karaokeReset();
    startMusic('slow');
    tk.node.classList.add('grab');
    const dropBtn = el('button', { class: 'wwg-btn wwg-hk-drop', type: 'button', disabled: true, text: '丢下' });
    P.setFoot(el('div', { style: { display: 'contents' } }, el('span', { html: TX.foot.r3 }), phoneish ? null : el('span', { text: TX.foot.r3keys, style: { fontSize: '.8em', opacity: '.7' } }), dropBtn));
    const seatsNow = () => people.filter((p) => !p.me);
    let target = null, r3In = 0, r3T0 = g.now(), nudged = false, auto = false, moving = false, lastStep = 0;
    function nearestSeat(ang) {
      const list = seatsNow(), thr = Math.PI / list.length * 0.62;
      let best = null, bd = 9;
      for (const p of list) { let d = Math.abs(norm(ang) - norm(p.ang)); d = Math.min(d, Math.PI * 2 - d); if (d < bd) { bd = d; best = p; } }
      return bd < thr ? best : null;
    }
    function setTarget(p) {
      if (p === target) return;
      target?.node.classList.remove('target');
      target = p;
      if (p) { p.node.classList.add('target'); dropBtn.disabled = false; if (p.blank) dropBtn.innerHTML = '丢在<u></u>身后'; else dropBtn.textContent = `丢在${p.name}身后`; }
      else { dropBtn.disabled = true; dropBtn.textContent = '丢下'; }
    }
    let dropRes = null;
    const dropP = new Promise((r) => { dropRes = r; });
    const doDrop = () => { if (target && dropRes && !moving) { const t = target; dropRes(t); dropRes = null; } };
    dropBtn.addEventListener('click', (e) => { e.stopPropagation(); r3In++; doDrop(); });
    // 往哪走：拖 / 点
    const angAt = (cx, cy) => { const r = B.getBoundingClientRect(); return Math.atan2((cy - r.top - geo.cy) / geo.tok.ry, (cx - r.left - geo.cx) / geo.tok.rx); };
    let dragging = false, keyDir = 0;
    g.on(B, 'pointerdown', (e) => {
      if (!dropRes || auto || e.target.closest('button')) return;
      r3In++;
      const seat = e.target.closest('.wwg-hk-p');
      const hit = seat && seatsNow().find((p) => p.node === seat);
      if (hit) { tk.tgt = hit.ang; if (target === hit && !moving && e.detail >= 2) doDrop(); return; }
      dragging = true; tk.tgt = angAt(e.clientX, e.clientY);
      try { B.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    g.on(B, 'pointermove', (e) => { if (dragging && dropRes && !auto) tk.tgt = angAt(e.clientX, e.clientY); });
    const endDrag = () => { dragging = false; };
    g.on(B, 'pointerup', endDrag); g.on(B, 'pointercancel', endDrag);
    g.on(B, 'dblclick', (e) => { const seat = e.target.closest('.wwg-hk-p'); if (seat && target && target.node === seat) doDrop(); });
    g.on(doc, 'keydown', (e) => {
      if (!dropRes || auto) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); r3In++; keyDir = e.key === 'ArrowRight' ? -1 : 1; }
      else if (e.key === ' ' || e.key === 'Enter') {
        // 焦点可能还停在游戏窗口后面的弹幕输入框里（开局前打过字）：那个框现在被盖着，空格照样算丢下
        const ae = doc.activeElement, root = g.panel?.root;
        if (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName)) { if (root && root.contains(ae)) return; ae.blur(); }
        e.preventDefault(); r3In++; doDrop();
      }
    }, true);
    g.on(doc, 'keyup', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') keyDir = 0; }, true);
    // 走：最近的方向，每秒 1.5 弧度；空白头像慢慢转过来跟着你
    let lastT = g.now();
    const tokFrame = () => {
      const t = g.now(), dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
      if (keyDir) tk.tgt = tk.ang + keyDir * 0.6;
      let d = norm(tk.tgt - tk.ang); if (d > Math.PI) d -= Math.PI * 2;
      const sp = auto ? 0.7 : 1.5;
      moving = Math.abs(d) > 0.01;
      if (moving) { const st = Math.sign(d) * Math.min(Math.abs(d), sp * dt); tk.ang += st; placeToken(); if (t - lastStep > 300) { lastStep = t; ownStep(); } }
      tk.node.classList.toggle('walking', moving);
      setTarget(moving ? null : nearestSeat(tk.ang));
      // 那个空白的，头转过来对着你
      const dx = tk.x - blank.x, dy = tk.y - blank.y;
      blank.avEl.style.transform = `rotate(${(Math.atan2(dy, dx) * 180 / Math.PI + 90).toFixed(1)}deg)`;
      // 不催；只是好久不动的话，常客说一句；再好久（真走开了），你的头像自己走到空白的那个身后
      if (!auto && r3In === 0) {
        const idle = g.now() - r3T0;
        if (!nudged && idle > 25000) { nudged = true; say('小满', '丢我丢我'); say('芝士焗饭', '快丢啊等着呢', 2600); }
        if (idle > 55000) { auto = true; tk.tgt = blank.ang; tk.node.classList.remove('grab'); }
      }
      if (auto && !moving && target === blank && dropRes) { const r = dropRes; dropRes = null; r(blank); }
    };
    frameFns.add(tokFrame);
    const dropped = await g.wait(dropP);
    frameFns.delete(tokFrame);
    g.check();
    setTarget(null);
    tk.node.classList.remove('walking', 'grab');
    // 丢下：丢给常客，歌一下停住（真正的静音）；丢给「在吗」或者那个空白的，歌不停——没人去停它
    const kind = dropped.blank ? 'blank' : dropped.zaima ? 'zaima' : 'regular';
    let sagP = Promise.resolve(null), sagAt = 0;
    if (kind === 'regular' || !mb.h) hardStop(-9);
    else {
      // 0.6 秒后它们转过来：从那时候会放到的地方先把「往下塌」渲染好
      const mk = mb.kind;
      sagAt = (g.now() - musT0) / 1000 + 0.6;
      sagP = getBuf(mk).then((b) => renderSag(b, sagAt, FACE_STEP * FACE_STEPS / 1000));
    }
    tk.hk.style.display = 'none';
    const c3 = clothAt(dropped);
    clothSound(screenPos(c3.x, c3.y, tk.x, tk.y), false);
    g.detail.dropped = kind; g.detail.dropName = dropped.name || ''; g.detail.auto = auto;
    g.round(3, { dropped: kind });
    // 收尾：圈里重新排开，你坐回来，空白的那个就坐在你旁边。6 个
    function sitDown() {
      const bi = people.indexOf(blank);
      people.splice(bi, 0, me);              // 你在你原来的位子，它挪到你旁边
      seatNode(me);
      tk.node.remove(); tk.node = null;
      cloth?.remove(); cloth = null;
      placeSeats();
    }
    const n = people.length + 1;
    let scary = false;
    if (kind === 'regular') {
      await g.sleep(700);
      // 常客高高兴兴蹦起来，屋里的声音回来了（喘口气）
      silence(false);
      dropped.node.classList.add('hop');
      g.later(900, () => dropped.node.classList.remove('hop'));
      // 各用各的说法（world.md）：芝士焗饭笑只打 w，不打哈哈哈；小满不打 w
      const L = { 小满: ['是我是我', '诶 是我'], 芝士焗饭: ['被发现了w', '被你抓到了w'], 夜航: ['嗯', '嗯'] }[dropped.name] || ['嗯', '嗯'];
      bubble(dropped, L[0], 2400);
      say(dropped.name, L[1], 600);
      await g.sleep(1300);
      cloth?.remove(); cloth = null;
      // 你走回自己的位子：那儿坐着它
      tk.tgt = blank.ang;
      let lt = g.now();
      await new Promise((res) => { const f = () => { const t = g.now(), dt = Math.min(0.1, (t - lt) / 1000); lt = t; let d = norm(tk.tgt - tk.ang); if (d > Math.PI) d -= Math.PI * 2; if (Math.abs(d) < 0.01 || !g.alive) { frameFns.delete(f); tk.node?.classList.remove('walking'); res(); return; } tk.ang += Math.sign(d) * Math.min(Math.abs(d), 1.5 * dt); placeToken(); tk.node.classList.add('walking'); if (t - lastStep > 300) { lastStep = t; ownStep(); } }; frameFns.add(f); });
      await g.sleep(1200);
      g.check();
      // 你坐下的同一帧：又一下全静了，蜡烛一抖。它就在你旁边，地板响一声，它慢慢把头转向你
      sitDown();
      silence(true);
      candleDip(3);
      real('creak_real', { pos: ringPos(blank.ang, RS), gain: -4, rate: 0.85 }, null);
      const t0 = g.now();
      const f = () => { const k = Math.min(1, (g.now() - t0) / 3500); const dx = me.x - blank.x, dy = me.y - blank.y; blank.avEl.style.transform = `rotate(${((Math.atan2(dy, dx) * 180 / Math.PI + 90) * k).toFixed(1)}deg)`; if (k >= 1) frameFns.delete(f); };
      frameFns.add(f);
      await g.sleep(1800);
    } else {
      // 丢给「在吗」或者那个空白的：歌还在转。0.6 秒后同一帧——所有人都转过来对着你（椅子一圈吱一声），空白的名字变成你的名字，
      // 它的脸从那个小圆圈里一顿一顿地长出来，八音盒跟着往下塌一个半音；撑满的那一帧，声音一刀断掉，真正的静音里它一动不动看着你 1.2 秒，
      // 一下缩回去。（这里不刺耳：这个游戏唯一的一下刺耳留给「被抓住了」）
      scary = true;
      const [faceSq, faceWide, sagBuf] = await Promise.all([faceP, faceWideP, sagP]);
      await g.sleep(600);
      g.check();
      const tx = tk.x, ty = tk.y;
      for (const p of people) {
        if (p.me) continue;
        p.node.classList.add('turned');
        p.avEl.style.transform = `rotate(${(Math.atan2(ty - p.y, tx - p.x) * 180 / Math.PI + 90).toFixed(1)}deg)`;
        lean(p, tx, ty);
      }
      blank.nmEl.textContent = myName;
      candleDip(3);
      // 同一帧的声音：一圈椅子同时吱一声（在各自的位子上），歌往下塌
      people.filter((p) => !p.me).slice(0, 4).forEach((p, i) => real('creak_real', { pos: ringPos(p.ang, RS), gain: -9 - i * 2, rate: 0.82 + i * 0.05, delay: i * 0.012 }, null));
      karaoke.on = false;
      let sagH = null;
      const live = mb.h;
      if (sagBuf && live && !safe) {
        const late = Math.min(0.3, Math.max(0, (g.now() - musT0) / 1000 - sagAt));
        stopMusic();
        sagH = Promise.resolve(A.play(late > 0.01 ? A.slice(sagBuf, late) : sagBuf, { gain: -1 }));
      }
      const cutAll = () => { stopMusic(); sagH?.then((h) => { try { h?.stop?.(); } catch (e) { /* ignore */ } }); silence(true); };
      A.vibrate(safe ? 0 : [120, 60, 200]);
      tk.node.classList.add('nonm');
      if (!safe && (faceSq || faceWide)) await faceZoom(faceSq || faceWide, faceWide, cutAll);
      else { cutAll(); await g.sleep(1000); }
      cutAll();
      await g.sleep(1400);
      g.check();
      sitDown();
      // 坐回来以后，他们还是对着你（现在你在圈上）
      for (const p of people) {
        if (p.me) continue;
        p.node.classList.add('turned');
        p.avEl.style.transform = `rotate(${(Math.atan2(me.y - p.y, me.x - p.x) * 180 / Math.PI + 90).toFixed(1)}deg)`;
        lean(p, me.x, me.y);
      }
    }
    g.round(4, { players: n });
    const end = el('div', { class: 'wwg-hk-end', html: `游戏结束 · 本局<b>${people.length}</b>人` });
    end.style.top = (geo.cy - geo.ry * 0.08) + 'px';
    candle.style.visibility = 'hidden';
    B.append(end);
    lyric.style.visibility = 'hidden';
    P.setFoot('');
    // 结算出来的同一帧：还是静的，只有背后很低的一片耳语（没有字）
    const wb = real('whisper_bed', { pos: { x: -0.45, y: 0.1, z: 1.1 }, gain: scary ? 0 : -5 }, null);
    g.onEnd(() => { try { wb?.stop?.(); } catch (e) { /* ignore */ } });
    // 结算写的是 6 人：芝士焗饭问了一句，没人回（不数、不解释）
    say('芝士焗饭', '几个人？', 2600);
    await g.sleep(o.endMs || (scary ? 9000 : 8200));
    g.detail = Object.assign(g.detail, { players: n0, final: people.length, turned, caught });
    const idle = g.inputs === 0;   // 开始以后一下都没动过：算没理，不算输
    const result = idle ? 'quit' : caught ? 'lose' : 'win', why = idle ? 'ignored' : caught ? 'caught' : 'turned';
    // 面板一收：耳语一下断掉，直播的声音一下回来
    g.closePanel();
    try { wb?.stop?.(); } catch (e) { /* ignore */ }
    silence(false);
    g.declare(result, why);
    // ---- 后手（直播画面里，至少 8 秒）
    if (!caught) {
      // 你没被抓：多出来的那一个站到她椅子后面去了。她不知道
      if (g.has('figures')) { g.S('figures', 1, { preset: 'behind' }); g.onEnd(() => WW.stage?.figures?.(0)); }
      else g.S('lookPast', 'l', 8000);
      await g.sleep(8600);
      g.S('glitch', 'hiccup', 240); try { WW.audio?.glitch?.('hiccup', 240); } catch (e) { /* ignore */ }
      g.S('figures', 0);
      await g.sleep(900);
    } else {
      // 你被抓了：她慢慢看向你身后（镜头外、你的肩膀那边），一直不眨眼
      g.S('headTo', 'camera', { ms: 500 });
      await g.sleep(600);
      g.S('lookPast', 'l', 8200, { slow: 0.5 });
      await g.sleep(8800);
      g.S('headTo', null);
    }
    return { result, reason: why, detail: g.detail };
  });
})(window);
