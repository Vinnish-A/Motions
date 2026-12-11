// 丢手绢 3D 版（第一人称，PS1 年代的低分辨率画面）。2D 版 js/games/hanky.js 是兜底：mount 返回 null 就走它。
// 拍子、台词、吓人的画面和声音都跟 2D 版一样（见 hanky.js 开头）；这里只是把那个夜里的空教室真的搭出来，你坐在圈上。
//
// 教室：桌子都推到两边墙根（椅子倒扣在桌上），黑板上有一幅粉笔画：六个小人手拉手围成一圈（没人提）。
//   地上粉笔画的圈，圈中间一根蜡烛（唯一的暖光，一跳一跳；每个人的影子从圈里往墙上拉长）。窗外是月亮。
// 圈上坐着：还在的常客（暗的人影，头上一个名字）、你（第一人称，坐在地上，眼睛 0.78 米高）、「在吗」（在你右手边）。
// 第 1–2 轮：你坐着。可以看（拖、←→），头最多转到肩膀那儿——不许回头。没有脸的小孩在圈外绕，
//   脚步是真录音，从它真正的位置放（HRTF：走到你身后就在你背后）。
//   第 2 轮歌停、身后一声布落地，3 秒内按 ↓（手机点「回头」）：镜头真的转过去，它就站在你身后，低着头对着你，
//   没有脸（一块灰白的、什么都没有的脸）。停一下，然后「你身后」那张照片硬切进来（跟 2D 版一样，WW.fx.hit）。
//   没回头：拼凑图（WW.fx.hit，整个游戏唯一的一下刺耳），画面回来它就站在你身后。
// 第 3 轮：你站起来，退到圈外；它走进你的位子坐下（一个空白的名牌）。你拿着手绢绕圈（←→，手机 ◀▶），
//   停在谁身后按空格（手机「丢下」）。空白的那个一直把脸对着你，不管你走到哪。
//   丢给常客：他高高兴兴蹦一下，你走回去，一刀切：你坐下了，它就在你旁边，慢慢把头转过来。
//   丢给「在吗」或者那个空白的：所有人同一帧转过来对着你（一圈椅子吱一声），空白名牌变成你的名字，
//   她的脸（real_wrong）从它头的位置一顿一顿长出来撑满（WW.fx.hit），八音盒塌一个半音，撑满那一帧声音一刀断。
// 结束：蜡烛灭了，「游戏结束 · 本局6人」。黑里只剩名字，你旁边那个名牌。
import { mount, createPlayer, THREE } from './engine.js';

const WW = window.WW, doc = document;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const norm = (a) => { a %= TAU; return a < 0 ? a + TAU : a; };
const adiff = (a, b) => { let d = norm(a - b); if (d > Math.PI) d -= TAU; return d; };

// ---- 曲子和走字（跟 2D 版同一套）
const CHANT = '手绢手绢落在谁，不许回头不许说';
const SYL = (() => {
  const out = [], R = [0, 0.5, 1, 1.5, 2, 2.5, 3];
  for (const [bar, half] of [[0, 0], [1, 1], [2, 0], [3, 1], [6, 0], [7, 1]]) for (let j = 0; j < 7; j++) { if (bar === 3 && j === 6) continue; out.push({ beat: bar * 4 + R[j], i: half * 7 + j }); }
  return out;
})();
const LINE_STARTS = [0, 8, 24];
const MUSIC = { loop: { url: 'audio/games/hanky_loop.mp3', bpm: 84 }, slow: { url: 'audio/games/hanky_slow.mp3', bpm: 84 * 0.78 } };
for (const k in MUSIC) MUSIC[k].L = 32 * 60 / MUSIC[k].bpm;

// ---- 尺寸（米）。圈心在原点；角度 a：(cos a, sin a)，a = π/2 是南边（你）。a 增大 = 从上往下看顺时针
const RS = 1.35;          // 坐的圈
const RW = 1.9;           // 它走的圈
const RP = 2.45;          // 第 3 轮你走的圈（离坐着的人一步多，看得见他们的后脑勺）
const EYE_SIT = 0.78, EYE_STAND = 1.34;
const LOOK_LIM = 1.68;    // 坐着头最多转这么多（肩膀那儿），不许回头
const CANDLE = { x: 0, y: 0.27, z: 0 };

const css = `
.hk3-tag{position:absolute;left:0;top:0;transform:translate(-50%,-100%);padding:1px 7px 2px;border-radius:3px;background:rgba(6,8,12,.52);color:rgba(232,228,218,.74);
  font-size:13px;line-height:1.35;letter-spacing:.06em;white-space:nowrap;pointer-events:none;text-shadow:0 1px 2px #000;will-change:transform}
.hk3-tag.blank{min-width:2.8em;min-height:1.35em;box-shadow:inset 0 0 0 1px rgba(232,228,218,.16)}
.hk3-tag.me{color:#cfe6f7}
.hk3-tag.target{color:#fff;background:rgba(6,8,12,.7);text-decoration:underline;text-decoration-color:rgba(255,255,255,.55);text-underline-offset:3px}
.hk3-tag.off{display:none}
.hk3-tag .wwg-hk-bub{font-size:14px}
.wwg-vr.wwg-hanky .wwg-hk-lyric{bottom:calc(54px + env(safe-area-inset-bottom,0px));z-index:30}
.wwg-vr.wwg-hanky .wwg-hk-turn{top:auto;bottom:calc(150px + env(safe-area-inset-bottom,0px));transform:translateX(-50%)}
.wwg-vr.wwg-hanky .wwg-hk-turn small{position:absolute;left:0;right:0;bottom:-30px;font-size:15px;font-weight:500;letter-spacing:.1em;opacity:.7;text-shadow:0 1px 3px #000}
.wwg-vr.wwg-hanky .wwg-hk-end{top:44%}
.hk3-pad{position:absolute;bottom:calc(96px + env(safe-area-inset-bottom,0px));width:70px;height:70px;border-radius:50%;border:2px solid rgba(220,228,240,.38);background:rgba(14,18,26,.55);
  color:#e4e9f0;font-size:24px;pointer-events:auto;touch-action:none;z-index:6;-webkit-user-select:none;user-select:none}
.hk3-pad.l{left:calc(16px + env(safe-area-inset-left,0px))}.hk3-pad.r{right:calc(16px + env(safe-area-inset-right,0px))}
.hk3-pad.is-held{background:rgba(220,228,240,.25)}
.hk3-drop{position:absolute;left:50%;bottom:calc(104px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);min-width:8.5em;height:52px;padding:0 18px;border-radius:26px;
  border:2px solid rgba(220,228,240,.4);background:rgba(14,18,26,.6);color:#e4e9f0;font-size:17px;letter-spacing:.06em;pointer-events:auto;touch-action:manipulation;z-index:6;white-space:nowrap}
.hk3-drop:disabled{opacity:.45}
.hk3-drop u{display:inline-block;min-width:2.2em;text-decoration:none;border-bottom:2px solid currentColor;margin:0 .2em;height:1em;vertical-align:-.1em}
@media (max-width:759px){.wwg-vr.wwg-hanky .wwg-hk-lyric{bottom:calc(46px + env(safe-area-inset-bottom,0px))}.hk3-tag{font-size:12px}
  .wwg-vr.wwg-hanky .wwg-hk-turn{bottom:calc(120px + env(safe-area-inset-bottom,0px))}}
`;


// ------------------------------------------------------------------ 那张空白的脸（它的；坐进你位子的那个也是它）
// 不是一块平的色块：灰白的蜡一样的皮，蜡烛从下面、偏一边照上来（额头暗、下巴亮），
// 眼睛该在的地方是两个浅浅的凹（左边大一点低一点），没有眼珠；鼻子只有底下一点亮；嘴是一道很淡的、歪一点的褶。
// turn：0 正面，0.5 三分之二侧（五官往右挪），用来让「转头」一格一格地读得出来。dim：整体暗多少（坐着的那个暗一点）
function blankFace(c, cx, cy, rx, ry, o = {}) {
  const dim = o.dim == null ? 1 : o.dim, t = o.turn || 0, lx = o.lx == null ? 0.35 : o.lx;
  const fx = (u) => cx + rx * (u * (1 - t * 0.55) + t * 0.42);       // 五官的横坐标（转过去一点：往右挤）
  c.save();
  const face = new Path2D();
  face.moveTo(cx - rx * 0.95, cy - ry * 0.3);
  face.bezierCurveTo(cx - rx * 1.0, cy - ry * 1.08, cx + rx * 1.0, cy - ry * 1.12, cx + rx * (0.97 + t * 0.06), cy - ry * 0.28);
  face.bezierCurveTo(cx + rx * (0.95 + t * 0.08), cy + ry * 0.42, cx + rx * (0.5 + t * 0.2), cy + ry * 0.98, cx + rx * (0.04 + t * 0.2), cy + ry * 1.0);
  face.bezierCurveTo(cx - rx * 0.5, cy + ry * 1.05, cx - rx * 0.99, cy + ry * 0.58, cx - rx * 0.95, cy - ry * 0.3);
  const v = (a) => Math.round(a * dim);
  c.fillStyle = `rgb(${v(150)},${v(146)},${v(139)})`; c.fill(face);
  c.clip(face);
  const box = () => c.fillRect(cx - rx * 1.3, cy - ry * 1.3, rx * 2.6, ry * 2.6);
  // 从下面照上来：下巴、颧骨底下亮，额头往上沉进黑里
  let gr = c.createLinearGradient(cx + lx * rx * 0.6, cy + ry * 1.05, cx - lx * rx * 0.3, cy - ry * 1.0);
  gr.addColorStop(0, `rgba(222,206,184,${0.42 * dim})`); gr.addColorStop(0.38, 'rgba(0,0,0,0)'); gr.addColorStop(0.75, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,.8)');
  c.fillStyle = gr; box();
  // 背着蜡烛那一边：整片沉下去
  gr = c.createLinearGradient(cx + lx * rx, cy, cx - lx * rx * 1.1, cy);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${0.5 + t * 0.2})`);
  c.fillStyle = gr; box();
  // 左边脸颊塌一点
  gr = c.createRadialGradient(cx - rx * 0.55, cy + ry * 0.42, 0, cx - rx * 0.55, cy + ry * 0.42, rx * 0.5);
  gr.addColorStop(0, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = gr; box();
  // 眼窝：浅浅的凹，没有眼珠。下沿被下面的光勾出一道很淡的亮边
  const socket = (x, y, sx, sy, a) => {
    const g2 = c.createRadialGradient(x, y - sy * 0.15, 0, x, y, Math.max(sx, sy) * 1.25);
    g2.addColorStop(0, `rgba(12,10,9,${a})`); g2.addColorStop(0.55, `rgba(20,18,16,${a * 0.6})`); g2.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g2; c.beginPath(); c.ellipse(x, y, sx * 1.25, sy * 1.25, 0, 0, TAU); c.fill();
    c.strokeStyle = `rgba(226,214,198,${0.16 * dim})`; c.lineWidth = Math.max(0.35, sy * 0.16);
    c.beginPath(); c.ellipse(x, y + sy * 0.25, sx * 0.95, sy * 0.85, 0, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  };
  socket(fx(-0.42), cy + ry * 0.0, rx * 0.32 * (1 - t * 0.45), ry * 0.22, 0.8);
  socket(fx(0.4), cy - ry * 0.1, rx * 0.26 * (1 - t * 0.2), ry * 0.18, 0.68);
  // 鼻子：只有一道往上的影子、鼻尖底下一小点亮
  gr = c.createLinearGradient(fx(0.02), cy - ry * 0.05, fx(0.02), cy + ry * 0.36);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.28)');
  c.fillStyle = gr; c.beginPath(); c.ellipse(fx(0.03) + t * rx * 0.08, cy + ry * 0.17, rx * 0.09, ry * 0.2, 0, 0, TAU); c.fill();
  c.fillStyle = `rgba(232,220,204,${0.3 * dim})`; c.beginPath(); c.ellipse(fx(0.05) + t * rx * 0.1, cy + ry * 0.38, rx * 0.11, ry * 0.05, 0, 0, TAU); c.fill();
  // 嘴：一道褶，左边往下掉一点
  c.strokeStyle = 'rgba(28,22,20,.55)'; c.lineWidth = Math.max(0.4, ry * 0.05); c.lineCap = 'round';
  c.beginPath(); c.moveTo(fx(-0.3), cy + ry * 0.63); c.quadraticCurveTo(fx(-0.02), cy + ry * 0.56, fx(0.24), cy + ry * 0.58); c.stroke();
  c.strokeStyle = `rgba(226,212,196,${0.14 * dim})`; c.beginPath(); c.moveTo(fx(-0.22), cy + ry * 0.69); c.quadraticCurveTo(fx(0), cy + ry * 0.64, fx(0.18), cy + ry * 0.66); c.stroke();
  // 湿：几点很小的反光
  c.fillStyle = `rgba(240,236,228,${0.22 * dim})`;
  for (const [u, w2] of [[0.55, 0.22], [-0.2, 0.46], [0.18, -0.55]]) { c.beginPath(); c.ellipse(cx + rx * u, cy + ry * w2, rx * 0.05, ry * 0.03, 0.4, 0, TAU); c.fill(); }
  c.restore();
}
// 湿的黑头发：一绺一绺贴下来，刘海盖到眼窝上沿，两边垂过下巴，有一两绺搭在脸上；上面几道冷的反光
function wetHair(c, cx, cy, rx, ry, o = {}) {
  const col = o.col || '#07080b', t = o.turn || 0;
  c.save();
  c.fillStyle = col;
  const strand = (x0, y0, x1, y1, w0, bend) => {
    c.beginPath();
    c.moveTo(x0 - w0, y0);
    c.quadraticCurveTo((x0 + x1) / 2 - w0 * 0.6 + bend, (y0 + y1) / 2, x1, y1);
    c.quadraticCurveTo((x0 + x1) / 2 + w0 * 0.6 + bend, (y0 + y1) / 2, x0 + w0, y0);
    c.closePath(); c.fill();
  };
  // 头顶
  c.beginPath(); c.ellipse(cx, cy - ry * 0.62, rx * 1.12, ry * 0.62, 0, Math.PI, TAU); c.fill();
  c.fillRect(cx - rx * 1.12, cy - ry * 0.63, rx * 2.24, ry * 0.08);
  // 刘海：长短不齐的几绺，最长的那绺搭到左眼窝里
  // 湿了以后一绺一绺粘在一起：粗细、长短都不齐，大多停在眼窝上面；有一绺细的一直搭进左边眼窝
  const fr = [[-0.95, -0.12, 0.13, 0.03], [-0.8, -0.3, 0.09, -0.02], [-0.66, -0.2, 0.11, 0.04], [-0.5, -0.36, 0.07, 0], [-0.38, -0.26, 0.1, 0.03], [-0.2, -0.4, 0.07, -0.03],
    [-0.08, -0.3, 0.1, 0.02], [0.08, -0.42, 0.06, 0], [0.2, -0.33, 0.1, -0.03], [0.36, -0.4, 0.07, 0.02], [0.5, -0.27, 0.1, -0.02], [0.66, -0.36, 0.08, 0.03], [0.8, -0.2, 0.11, -0.03], [0.95, -0.1, 0.13, 0]];
  for (const [u, end, w, b] of fr) { const x = cx + rx * (u * (1 - t * 0.3) + t * 0.25); strand(x, cy - ry * 0.62, x + rx * b * 2, cy + ry * end, rx * w, rx * b); }
  strand(cx - rx * 0.44 + t * rx * 0.3, cy - ry * 0.6, cx - rx * 0.36 + t * rx * 0.3, cy + ry * 0.12, rx * 0.04, -rx * 0.04);
  strand(cx + rx * 0.3 + t * rx * 0.2, cy - ry * 0.6, cx + rx * 0.4 + t * rx * 0.2, cy - ry * 0.12, rx * 0.035, rx * 0.03);
  // 两边：贴着脸垂下去，过了下巴
  strand(cx - rx * 1.02, cy - ry * 0.4, cx - rx * 0.9, cy + ry * 1.25, rx * 0.26 * (1 + t * 0.4), rx * 0.1);
  strand(cx - rx * 0.86, cy - ry * 0.1, cx - rx * 0.66, cy + ry * 1.05, rx * 0.1, rx * 0.06);
  strand(cx + rx * 1.02, cy - ry * 0.4, cx + rx * 0.92, cy + ry * 1.18, rx * 0.24 * (1 - t * 0.5), -rx * 0.1);
  strand(cx + rx * 0.84, cy - ry * 0.05, cx + rx * 0.74, cy + ry * 0.9, rx * 0.08, -rx * 0.04);
  // 反光：几道很细的冷光，顺着头发往下
  c.strokeStyle = 'rgba(150,162,182,.3)'; c.lineWidth = Math.max(0.3, rx * 0.04); c.lineCap = 'round';
  for (const [u, a, b] of [[-0.62, -1.02, -0.8], [-0.3, -1.1, -0.86], [0.4, -1.06, -0.84], [-0.97, 0.05, 0.42], [0.99, 0.12, 0.38], [-0.7, -0.5, -0.4]]) {
    c.beginPath(); c.moveTo(cx + rx * u, cy + ry * a); c.quadraticCurveTo(cx + rx * (u + 0.05), cy + ry * (a + b) / 2, cx + rx * (u + 0.02), cy + ry * b); c.stroke();
  }
  c.restore();
}
// 侧脸（朝右）：额头、眼窝那一下凹、鼻尖、嘴那道褶、下巴；后面全被湿头发盖着
function blankProfile(c, cx, cy, rx, ry, o = {}) {
  const dim = o.dim == null ? 1 : o.dim, col = o.col || '#07080b';
  const v = (a) => Math.round(a * dim);
  c.save();
  const pf = new Path2D();
  pf.moveTo(cx - rx * 0.1, cy - ry * 0.95);
  pf.quadraticCurveTo(cx + rx * 0.78, cy - ry * 0.9, cx + rx * 0.86, cy - ry * 0.25);   // 额头
  pf.quadraticCurveTo(cx + rx * 0.8, cy - ry * 0.08, cx + rx * 0.86, cy + ry * 0.05);   // 眼窝那里凹进去一点
  pf.lineTo(cx + rx * 1.06, cy + ry * 0.33);                                             // 鼻尖
  pf.lineTo(cx + rx * 0.88, cy + ry * 0.42);
  pf.quadraticCurveTo(cx + rx * 0.92, cy + ry * 0.55, cx + rx * 0.86, cy + ry * 0.62);   // 嘴
  pf.quadraticCurveTo(cx + rx * 0.9, cy + ry * 0.7, cx + rx * 0.8, cy + ry * 0.9);
  pf.quadraticCurveTo(cx + rx * 0.5, cy + ry * 1.08, cx + rx * 0.05, cy + ry * 0.85);    // 下巴、下颌
  pf.lineTo(cx - rx * 0.4, cy + ry * 0.2);
  pf.closePath();
  c.fillStyle = `rgb(${v(146)},${v(142)},${v(135)})`; c.fill(pf);
  c.save(); c.clip(pf);
  let gr = c.createLinearGradient(cx + rx * 0.9, cy + ry * 0.9, cx - rx * 0.2, cy - ry * 0.8);
  gr.addColorStop(0, `rgba(222,206,184,${0.36 * dim})`); gr.addColorStop(0.45, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.65)');
  c.fillStyle = gr; c.fillRect(cx - rx, cy - ry, rx * 2.2, ry * 2.2);
  gr = c.createRadialGradient(cx + rx * 0.62, cy - ry * 0.04, 0, cx + rx * 0.62, cy - ry * 0.04, rx * 0.26);
  gr.addColorStop(0, 'rgba(10,9,8,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = gr; c.fillRect(cx - rx, cy - ry, rx * 2.2, ry * 2.2);
  c.strokeStyle = 'rgba(28,22,20,.5)'; c.lineWidth = Math.max(0.4, ry * 0.05);
  c.beginPath(); c.moveTo(cx + rx * 0.88, cy + ry * 0.56); c.lineTo(cx + rx * 0.7, cy + ry * 0.58); c.stroke();
  c.restore();
  // 头发：后脑勺和耳朵全盖住，前面一绺垂到脸颊
  c.fillStyle = col;
  c.beginPath(); c.moveTo(cx + rx * 0.7, cy - ry * 0.55);
  c.quadraticCurveTo(cx + rx * 0.3, cy - ry * 1.35, cx - rx * 0.9, cy - ry * 0.75);
  c.quadraticCurveTo(cx - rx * 1.2, cy + ry * 0.3, cx - rx * 0.95, cy + ry * 1.25);
  c.lineTo(cx + rx * 0.05, cy + ry * 1.15);
  c.quadraticCurveTo(cx + rx * 0.2, cy + ry * 0.2, cx + rx * 0.35, cy - ry * 0.3);
  c.quadraticCurveTo(cx + rx * 0.6, cy - ry * 0.38, cx + rx * 0.78, cy - ry * 0.2);
  c.closePath(); c.fill();
  c.beginPath(); c.moveTo(cx + rx * 0.5, cy - ry * 0.4); c.quadraticCurveTo(cx + rx * 0.5, cy + ry * 0.3, cx + rx * 0.38, cy + ry * 0.95);
  c.lineTo(cx + rx * 0.3, cy + ry * 0.95); c.quadraticCurveTo(cx + rx * 0.38, cy + ry * 0.2, cx + rx * 0.36, cy - ry * 0.4); c.fill();
  c.strokeStyle = 'rgba(150,162,182,.3)'; c.lineWidth = Math.max(0.3, rx * 0.04);
  for (const [a, b] of [[-0.6, -0.95], [-0.2, -0.9]]) { c.beginPath(); c.moveTo(cx + rx * a, cy - ry * 0.95); c.quadraticCurveTo(cx + rx * (a - 0.25), cy - ry * 0.2, cx + rx * (b + 0.1), cy + ry * 0.7); c.stroke(); }
  c.restore();
}

// ------------------------------------------------------------------ 画人（低分辨率的剪影，canvas）
// 坐在地上盘着腿的人：front / back / side（侧面朝右）。hair: spiky 小满 · hood 芝士焗饭 · long 夜航 · plain 在吗 · bob 它
function drawSeated(c, w, h, o) {
  c.clearRect(0, 0, w, h);
  const body = o.body || '#2a303c', hair = o.hair_c || '#11141a', skin = o.skin || '#5d5853';
  const k = w / 96, X = (x) => x * k, Y = (y) => y * (h / 128);
  const view = o.view || 'front', side = view === 'side' || view === 'side_blank', three = view === 'three';
  c.save();
  // 腿（盘着）
  c.fillStyle = body;
  c.beginPath();
  if (side) { c.ellipse(X(56), Y(112), X(30), Y(12), 0, 0, TAU); }
  else c.ellipse(X(48), Y(112), X(40), Y(13), 0, 0, TAU);
  c.fill();
  // 身子
  c.beginPath();
  if (side) { c.moveTo(X(36), Y(48)); c.quadraticCurveTo(X(52), Y(42), X(60), Y(52)); c.lineTo(X(62), Y(104)); c.lineTo(X(30), Y(106)); c.quadraticCurveTo(X(28), Y(70), X(36), Y(48)); }
  else { c.moveTo(X(26), Y(52)); c.quadraticCurveTo(X(48), Y(40), X(70), Y(52)); c.lineTo(X(74), Y(104)); c.lineTo(X(22), Y(104)); c.closePath(); }
  c.fill();
  // 胳膊：从肩膀垂到膝盖
  c.lineCap = 'round'; c.strokeStyle = body; c.lineWidth = X(9);
  c.beginPath();
  if (side) { c.moveTo(X(50), Y(54)); c.quadraticCurveTo(X(58), Y(82), X(74), Y(102)); }
  else { c.moveTo(X(27), Y(56)); c.quadraticCurveTo(X(18), Y(84), X(22), Y(104)); c.moveTo(X(69), Y(56)); c.quadraticCurveTo(X(78), Y(84), X(74), Y(104)); }
  c.stroke();
  // 脖子
  c.fillStyle = body; c.fillRect(X(42), Y(36), X(12), Y(14));
  // 头
  const hx = side ? 50 : 48, hy = o.hy || 24, hr = o.hr || 15;
  const head = () => { c.beginPath(); c.ellipse(X(hx), Y(hy), X(hr * 0.92), Y(hr * 1.06), 0, 0, TAU); };
  if (o.hood) { c.fillStyle = body; c.beginPath(); c.ellipse(X(hx), Y(hy + 3), X(hr + 7), Y(hr + 8), 0, 0, TAU); c.fill(); }
  if (o.face === 'blank' && view !== 'back') {
    // 它：正面 / 三分之二 / 侧面，都是同一张空白的脸（暗一点），湿头发框着
    c.save(); c.scale(k, h / 128);
    if (side) blankProfile(c, hx, hy + 1, hr * 0.86, hr * 1.02, { dim: o.dim, col: hair });
    else { const tn = three ? 0.7 : 0, fcx = hx + hr * 0.12 * tn; blankFace(c, fcx, hy + 1.5, hr * 0.8, hr * 0.96, { dim: o.dim, turn: tn, lx: 0.3 }); wetHair(c, fcx, hy + 1.5, hr * 0.8, hr * 0.96, { col: hair, turn: tn }); }
    c.restore(); c.restore(); grit(c, w, h, 0.06); return;
  }
  c.fillStyle = view === 'back' ? hair : skin; head(); c.fill();
  if (view !== 'back') {
    // 脸：dim = 暗着，只有两块更暗的眼窝；blank = 灰白的，什么都没有（稍微不对称的一点阴影）
    if (o.face === 'blank') {
      const g = c.createRadialGradient(X(hx - 3), Y(hy - 2), X(2), X(hx), Y(hy + 2), X(hr * 1.2));
      g.addColorStop(0, '#b3aea5'); g.addColorStop(0.6, '#8e8a83'); g.addColorStop(1, '#55524e');
      c.fillStyle = g; head(); c.fill();
    } else if (!side) {
      c.fillStyle = 'rgba(0,0,0,.42)';
      c.beginPath(); c.ellipse(X(hx - 5.5), Y(hy + 1), X(3.2), Y(2.2), 0, 0, TAU); c.ellipse(X(hx + 5.5), Y(hy + 1), X(3.2), Y(2.2), 0, 0, TAU); c.fill();
    }
  }
  // 头发
  c.fillStyle = hair;
  const hs = o.hairStyle;
  c.beginPath();
  if (view === 'back') { /* 头已经是头发的颜色 */ if (hs === 'long') { c.moveTo(X(hx - hr), Y(hy)); c.lineTo(X(hx - hr - 2), Y(hy + 30)); c.lineTo(X(hx + hr + 2), Y(hy + 30)); c.lineTo(X(hx + hr), Y(hy)); } if (hs === 'bob') { c.rect(X(hx - hr - 1), Y(hy), X(hr * 2 + 2), Y(hr + 1)); } }
  else if (hs === 'spiky') { c.moveTo(X(hx - hr), Y(hy - 1)); for (let i = 0; i <= 6; i++) { const x = hx - hr + i * hr / 3; c.lineTo(X(x), Y(hy - hr - 3 + (i % 2) * 6)); } c.lineTo(X(hx + hr), Y(hy - 1)); c.quadraticCurveTo(X(hx), Y(hy - 8), X(hx - hr), Y(hy - 1)); }
  else if (hs === 'long') { c.moveTo(X(hx - hr - 1), Y(hy + 28)); c.lineTo(X(hx - hr - 1), Y(hy - 4)); c.quadraticCurveTo(X(hx), Y(hy - hr - 9), X(hx + hr + 1), Y(hy - 4)); c.lineTo(X(hx + hr + 1), Y(hy + 28)); c.lineTo(X(hx + hr - 4), Y(hy + 28)); c.lineTo(X(hx + hr - 5), Y(hy - 2)); c.quadraticCurveTo(X(hx + 2), Y(hy - 9), X(hx - hr + 3), Y(hy + 2)); c.lineTo(X(hx - hr + 4), Y(hy + 28)); }
  else if (hs === 'bob') {
    // 齐耳短发，刘海一刀齐，盖到眼睛那儿
    if (side) { c.moveTo(X(hx + hr - 2), Y(hy - 3)); c.quadraticCurveTo(X(hx + 2), Y(hy - hr - 8), X(hx - hr - 1), Y(hy - 2)); c.lineTo(X(hx - hr - 1), Y(hy + hr - 2)); c.lineTo(X(hx + 2), Y(hy + hr - 2)); c.lineTo(X(hx + 3), Y(hy - 3)); }
    else { c.moveTo(X(hx - hr - 1), Y(hy + hr - 1)); c.lineTo(X(hx - hr - 1), Y(hy - 3)); c.quadraticCurveTo(X(hx), Y(hy - hr - 9), X(hx + hr + 1), Y(hy - 3)); c.lineTo(X(hx + hr + 1), Y(hy + hr - 1)); c.lineTo(X(hx + hr - 3), Y(hy + hr - 1)); c.lineTo(X(hx + hr - 3), Y(hy - 3)); c.lineTo(X(hx - hr + 3), Y(hy - 3)); c.lineTo(X(hx - hr + 3), Y(hy + hr - 1)); }
  } else { c.moveTo(X(hx - hr), Y(hy - 2)); c.quadraticCurveTo(X(hx), Y(hy - hr - 6), X(hx + hr), Y(hy - 2)); c.quadraticCurveTo(X(hx), Y(hy - hr + 3), X(hx - hr), Y(hy - 2)); }
  c.fill();
  c.restore();
  grit(c, w, h, 0.1);
}
// 没有脸的小孩，站着（跟 2D 版那个 SVG 同一个人形）：swing = 腿和胳膊摆多少（-1..1），hk = 手里有没有手绢，face = 正面看见那张空白的脸
const KIDP = {
  torso: 'M22 44 Q32 40.5 42 44 L46.5 92 Q32 97 17.5 92 Z', neck: 'M28.6 36 h6.8 v9 h-6.8 Z',
  head: 'M16.5 27 C16.5 10.5 24.5 4 32 4 C39.5 4 47.5 10.5 47.5 27 L47.5 35.5 C47.5 38.6 45.6 40 43.2 40 L20.8 40 C18.4 40 16.5 38.6 16.5 35.5 Z',
  hk: 'M41 78.5 C46 77 50 80 52.5 79 L54 93 C50 95.5 46.5 92 42 94.5 Z',
};
function drawKid(c, w, h, o) {
  c.clearRect(0, 0, w, h);
  c.save();
  c.scale(w / 64, h / 150);
  const P2 = (d) => new Path2D(d);
  const fig = o.fig || '#07090d';
  const sw = (o.swing || 0) * 0.3, bob = Math.abs(o.swing || 0) * -1.6;
  c.translate(0, bob);
  c.fillStyle = fig;
  const limb = (x, y, ww, hh, rot) => { c.save(); c.translate(x + ww / 2, y); c.rotate(rot); c.beginPath(); c.roundRect(-ww / 2, 0, ww, hh, ww / 2); c.fill(); c.restore(); };
  limb(24, 86, 7.5, 60, sw); limb(32.5, 86, 7.5, 60, -sw);
  limb(17.5, 45, 7, 35, -sw);
  // 一圈很淡的冷色描边（2D 版那条 stroke）：黑地上也认得出人形，又不是被照亮的
  c.strokeStyle = 'rgba(128,146,176,.55)'; c.lineWidth = 1.6;
  for (const d of [KIDP.torso, KIDP.head]) c.stroke(P2(d));
  c.fill(P2(KIDP.torso)); c.fill(P2(KIDP.neck)); c.fill(P2(KIDP.head));
  c.save(); c.translate(43, 45); c.rotate(sw); c.translate(-43, -45);
  c.beginPath(); c.roundRect(39.5, 45, 7, 35, 3.5); c.fill();
  if (o.hk) { c.fillStyle = '#ece6da'; c.strokeStyle = '#9e3229'; c.lineWidth = 1.1; const p = P2(KIDP.hk); c.fill(p); c.stroke(p); }
  c.restore();
  if (o.face) {
    // 刘海下面那张空白的脸：蜡烛从下面偏右照上来，两个浅浅的眼窝、一道嘴褶，湿头发一绺一绺地框着
    blankFace(c, 32, 27.5, 10.2, 11.2, { lx: 0.35 });
    wetHair(c, 32, 27.5, 10.2, 11.2, { col: fig });
  }
  c.restore();
  grit(c, w, h, 0.08);
}
// 一点颗粒（低分辨率贴图不要太干净），只动不透明的地方
function grit(c, w, h, amt) {
  try {
    const im = c.getImageData(0, 0, w, h), d = im.data;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 10) continue; const n = (Math.random() - 0.5) * 255 * amt; d[i] = clamp(d[i] + n, 0, 255); d[i + 1] = clamp(d[i + 1] + n, 0, 255); d[i + 2] = clamp(d[i + 2] + n, 0, 255); }
    c.putImageData(im, 0, 0);
  } catch (e) { /* ignore */ }
}

export async function play(g) {
  const G = WW.games, A = G.audio, el = G._el;
  const o = g.opts;
  const TX = G.copy.hanky, TV = TX.vr || {};
  const phoneish = innerWidth < 760 || matchMedia('(pointer: coarse)').matches;
  const pick = (k, n) => (phoneish && TV[k + 'Phone'] && TV[k + 'Phone'][n] != null ? TV[k + 'Phone'][n] : (TV[k] && TV[k][n] != null ? TV[k][n] : TX[k][n]));
  const light = o.light || G.light();
  const safe = g.safe();
  const pageWide = () => innerWidth < 760;
  G.css('wwg-css-hanky3d', css);

  // ---- 谁在圈里（跟 2D 一样）
  const regs = (o.players || (WW.chat?.regulars || ['夜航', '芝士焗饭', '小满', '27'])).filter((n) => n !== '27' && g.present(n));
  const myName = G.myName();
  const me = { name: myName, me: true };
  const others = regs.map((n) => ({ name: n, reg: true }));
  const zaima = { name: '在吗', zaima: true };
  const people = [me, ...others, zaima];
  const n0 = people.length;
  g.detail.players = n0;
  const LOOK = {
    小满: { hairStyle: 'spiky', h: 0.86, body: '#2c3340', skin: '#655d55' },
    芝士焗饭: { hairStyle: 'plain', hood: true, h: 1.0, body: '#272e2b', skin: '#5f5953' },
    夜航: { hairStyle: 'long', h: 0.95, body: '#22262f', skin: '#58534e', hy: 26 },
    在吗: { hairStyle: 'plain', h: 0.94, body: '#30343b', skin: '#5a5856' },
  };

  // ---- 图和声音先备好（2D 版同一套）
  const figBase = `img/scene/behind_you${phoneish ? '_phone' : ''}_figure${light === 'day' ? '_day' : ''}`;
  const figP = G.firstImg([...(phoneish ? [figBase + '_lift.jpg'] : []), figBase + '.jpg', ...(G.config.behind || [])]);
  const flashP = safe ? Promise.resolve(null) : G.firstImg(o.collage || ['img/collage/chairface.jpg', ...G.config.collage]).then((im) => im || figP);
  const faceP = safe ? Promise.resolve(null) : G.firstImg(o.faceArt || ['img/scare/hanky_doodle_sq.jpg', 'img/scare/real_wrong_sq.jpg', 'img/scare/real_tears_sq.jpg', 'img/scare/real_sq.jpg']);
  const faceWideP = safe ? Promise.resolve(null) : G.firstImg(o.faceWide || ['img/scare/hanky_doodle.jpg', 'img/scare/real_wrong.jpg', 'img/scare/real_tears.jpg']);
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
  const sndP = {};
  for (const k of ['loop', 'slow']) sndP[k] = A.decode(MUSIC[k].url);
  sndP.stop = A.decode('audio/games/hanky_stop.mp3');
  const REAL = { step_real: 'step_real_1.mp3', creak_real: 'creak_real_1.mp3', cloth_drop: 'cloth_drop.mp3', sting_hit: 'sting_hit.mp3', thump_low: 'thump_low.mp3',
    glitch_stut: 'glitch_stut_1.mp3', cd_tick: 'cd_tick.mp3', breath_out: 'breath_out_1.mp3', whisper_bed: 'whisper_bed.mp3' };
  const realOk = {};
  for (const k in REAL) fetch(G.asset('audio/sfx/' + REAL[k])).then((r) => { realOk[k] = r.ok; }, () => { realOk[k] = false; });

  // ================================================================== 场景
  const S = { kid: null, flame: null, candle: null, cloth: null, moon: null, mode: 'seat' };
  const LIGHT = [{ cand: 3.4, amb: 0.5, gain: 1.08 }, { cand: 3.0, amb: 0.44, gain: 1.02 }, { cand: 2.6, amb: 0.38, gain: 0.96 }, { cand: 2.1, amb: 0.32, gain: 0.9 }];
  let lightK = 0;
  const karaoke = { on: false, kind: 'loop' };
  async function build(W) {
    const { scene } = W;
    const ROOM = 'img/games/hanky_room.jpg';
    // 墙：上面灰绿的漆，下面深色的墙裙
    const wallTex = W.canvasTex(64, 128, (c, w, h) => {
      c.fillStyle = '#6f7c79'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#34434a'; c.fillRect(0, h * 0.71, w, h * 0.29);
      c.fillStyle = '#26313a'; c.fillRect(0, h * 0.705, w, 2);
      for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, h * 0.6, w, h * 0.11 * Math.random());
    });
    const floorTex = W.canvasTex(128, 128, (c, w, h) => {
      for (let r = 0; r < 8; r++) {
        let x = -Math.random() * 60;
        while (x < w) { const L = 50 + Math.random() * 60; const v = 52 + Math.random() * 18; c.fillStyle = `rgb(${v},${v * 0.86},${v * 0.72})`; c.fillRect(x, r * 16, L, 16); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(x, r * 16, 1, 16); x += L; }
        c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, r * 16 + 15, w, 1);
      }
      for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; c.fillRect(Math.random() * w, Math.random() * h, 3, 1); }
    }, { repeat: [4.2, 3.8] });
    const ceilTex = W.canvasTex(32, 32, (c, w, h) => { c.fillStyle = '#2b3034'; c.fillRect(0, 0, w, h); c.fillStyle = '#20252a'; c.fillRect(0, h - 1, w, 1); c.fillRect(w - 1, 0, 1, h); }, { repeat: [8, 7] });
    const wall = W.mat({ map: wallTex, affine: 0.4 });
    W.room({ x0: -4.2, x1: 4.2, z0: -4.0, z1: 3.6, h: 3.1, wall, floor: W.mat({ map: floorTex, affine: 0.5 }), ceil: W.mat({ map: ceilTex, affine: 0.4 }) });
    // 黑板（从 2D 那张教室图里裁），上面一幅粉笔画：六个小人手拉手围成一圈
    const board = await W.tex(ROOM, { crop: [528, 72, 1206, 254], max: 256, process(c, w, h) {
      c.strokeStyle = 'rgba(225,230,220,.42)'; c.fillStyle = 'rgba(225,230,220,.42)'; c.lineWidth = 1;
      const cx = w * 0.78, cy = h * 0.5, R = h * 0.2;
      c.beginPath(); c.ellipse(cx, cy + 2, R * 1.1, R * 0.5, 0, 0, TAU); c.stroke();
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + i / 6 * TAU, x = cx + Math.cos(a) * R * 1.1, y = cy + Math.sin(a) * R * 0.5;
        c.beginPath(); c.arc(x, y - 7, 1.6, 0, TAU); c.stroke();
        c.beginPath(); c.moveTo(x, y - 5); c.lineTo(x, y); c.moveTo(x - 3, y - 3); c.lineTo(x + 3, y - 3); c.moveTo(x, y); c.lineTo(x - 2, y + 3); c.moveTo(x, y); c.lineTo(x + 2, y + 3); c.stroke();
      }
      c.fillStyle = 'rgba(225,230,220,.25)'; c.fillRect(w * 0.06, h * 0.12, w * 0.18, 1); c.fillRect(w * 0.06, h * 0.2, w * 0.12, 1);
    } });
    W.plane({ w: 3.8, h: 1.02, x: 0.1, y: 1.58, z: -3.985, map: board, mat: W.mat({ map: board, affine: 0.3 }) });
    W.box({ x: 0.1, y: 1.02, z: -3.93, w: 3.9, h: 0.05, d: 0.1, color: 0x2c3236, cast: false });
    W.plane({ w: 0.34, h: 0.34, x: 1.55, y: 2.62, z: -3.985, mat: W.mat({ map: await W.tex(ROOM, { crop: [1130, 2, 1206, 78], max: 64 }), affine: 0.2 }) });
    // 讲台、柜子、门、窗
    W.box({ x: 0.1, y: 0, z: -3.45, w: 1.2, h: 0.95, d: 0.55, color: 0x3a3f44 });
    W.plane({ w: 0.95, h: 2.0, x: -3.5, y: 1.0, z: -3.75, mat: W.mat({ map: await W.tex(ROOM, { crop: [382, 86, 512, 362], max: 128 }), affine: 0.3 }) });
    W.box({ x: -3.5, y: 0, z: -3.95, w: 0.98, h: 2.02, d: 0.38, color: 0x2a3036, cast: false });
    W.plane({ w: 1.0, h: 2.1, x: 4.185, y: 1.05, z: -2.6, rotY: -Math.PI / 2, mat: W.mat({ map: await W.tex(ROOM, { crop: [1322, 62, 1418, 362], max: 128 }), affine: 0.3 }) });
    const winTex = await W.tex(ROOM, { crop: [30, 0, 332, 330], max: 160 });
    const winMat = W.mat({ map: winTex, unlit: true, color: 0x9aa8c0, affine: 0.3 });
    for (const z of [-1.4, 1.3]) W.plane({ w: 1.75, h: 1.9, x: -4.185, y: 1.75, z, rotY: Math.PI / 2, mat: winMat });
    S.moon = W.light({ type: 'spot', color: 0x6b86c0, intensity: 5, distance: 10, angle: 0.75, penumbra: 0.6, x: -4.1, y: 2.6, z: 0, target: [-0.6, 0, 0.4] });
    // 桌子推到两边墙根，椅子倒扣在桌上：合成两块几何体（省 draw call）
    const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
    const wood = [], metal = [], m4 = new THREE.Matrix4();
    const part = (list, w, h, d, x, y, z, ry = 0) => { const b = new THREE.BoxGeometry(w, h, d); m4.makeRotationY(ry); m4.setPosition(x, y + h / 2, z); b.applyMatrix4(m4); list.push(b); };
    const desk = (x, z, ry) => {
      const c = Math.cos(ry), s = Math.sin(ry), at = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
      let p = at(0, 0); part(wood, 0.62, 0.035, 0.46, p[0], 0.7, p[1], ry);
      for (const [dx, dz] of [[-0.27, -0.19], [0.27, -0.19], [-0.27, 0.19], [0.27, 0.19]]) { p = at(dx, dz); part(metal, 0.03, 0.7, 0.03, p[0], 0, p[1], ry); }
      // 倒扣的椅子
      p = at(0, 0.02); part(wood, 0.38, 0.025, 0.36, p[0], 0.735, p[1], ry);
      for (const [dx, dz] of [[-0.16, -0.15], [0.16, -0.15], [-0.16, 0.15], [0.16, 0.15]]) { p = at(dx, dz + 0.02); part(metal, 0.022, 0.4, 0.022, p[0], 0.76, p[1], ry); }
      p = at(0, 0.23); part(wood, 0.36, 0.28, 0.02, p[0], 0.42, p[1], ry);
    };
    for (const z of [-2.7, -1.5, -0.3, 0.9, 2.1]) { desk(-3.75, z, Math.PI / 2); desk(-3.1, z + 0.25, Math.PI / 2 + 0.05); desk(3.75, z, -Math.PI / 2); desk(3.1, z - 0.2, -Math.PI / 2 - 0.04); }
    for (const x of [-1.8, -0.9, 1.2, 2.2]) desk(x, 3.2, Math.PI + (x > 0 ? 0.04 : -0.03));
    const deskMesh = (list, color) => { const geo = mergeGeometries(list); list.forEach((b) => b.dispose()); const m = new THREE.Mesh(geo, W.mat({ color, affine: 0 })); m.receiveShadow = true; m.castShadow = false; scene.add(m); return m; };
    deskMesh(wood, 0x5a4636); deskMesh(metal, 0x4a4f55);
    // 地上的粉笔圈
    const ringTex = W.canvasTex(256, 256, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      const R = w * 0.42;
      for (let pass = 0; pass < 2; pass++) {
        c.strokeStyle = pass ? 'rgba(235,234,226,.9)' : 'rgba(235,234,226,.55)'; c.lineWidth = pass ? 2.2 : 1.2;
        let a = Math.random() * TAU;
        const end = a + TAU * 1.02;
        while (a < end) { const L = 0.15 + Math.random() * 0.5; c.beginPath(); const r = R + (pass ? 0 : 2.5) + (Math.random() - 0.5) * 1.5; c.arc(w / 2, h / 2, r, a, a + L); c.stroke(); a += L + Math.random() * 0.04; }
      }
    });
    const ringW = RS * 2 / 0.84;
    W.plane({ w: ringW, h: ringW, x: 0, y: 0.006, z: 0, rotX: -Math.PI / 2, mat: W.mat({ map: ringTex, alphaTest: 0.3, color: 0xd8d6cf, affine: 0.3 }) });
    // 蜡烛：一小截白蜡烛，一个小碟子，火苗是一张一直对着你的小图
    W.box({ x: 0, y: 0, z: 0, w: 0.16, h: 0.015, d: 0.16, color: 0x3a3530, cast: false });
    S.wax = W.mat({ color: 0xe9dfcc, emissive: 0x8a7350, affine: 0 });
    W.box({ x: 0, y: 0.015, z: 0, w: 0.05, h: 0.13, d: 0.05, mat: S.wax, cast: false });
    const flameTex = W.canvasTex(16, 32, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#ffcf80'; c.beginPath(); c.moveTo(8, 1); c.quadraticCurveTo(15, 18, 8, 31); c.quadraticCurveTo(1, 18, 8, 1); c.fill();
      c.fillStyle = '#fff4d8'; c.beginPath(); c.moveTo(8, 12); c.quadraticCurveTo(11.5, 22, 8, 29); c.quadraticCurveTo(4.5, 22, 8, 12); c.fill();
    });
    S.flame = await W.billboard({ frames: [flameTex], w: 0.05, h: 0.1, x: 0, y: 0.148, z: 0, unlit: true, cast: false });
    // 火苗周围一圈光晕：不用半透明，用 4×4 抖动的点阵（有就是有，没有就是没有）
    const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const glowTex = W.canvasTex(48, 48, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      const im = c.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const r = Math.hypot(x - w / 2 + 0.5, (y - h / 2 + 0.5) * 0.85) / (w / 2), a = Math.max(0, 1 - r) ** 2.2 * 0.75;
        if (a > (BAY[(y % 4) * 4 + (x % 4)] + 0.5) / 16) { const i = (y * w + x) * 4; im.data[i] = 255; im.data[i + 1] = 176; im.data[i + 2] = 96; im.data[i + 3] = 255; }
      }
      c.putImageData(im, 0, 0);
    });
    S.glow = await W.billboard({ frames: [glowTex], w: 0.4, h: 0.4, x: 0, y: -0.01, z: 0, unlit: true, cast: false, color: 0xb07040 });
    S.candle = W.light({ type: 'point', color: 0xffa860, intensity: LIGHT[0].cand, distance: 9, decay: 1.2, x: CANDLE.x, y: CANDLE.y, z: CANDLE.z, shadow: 512, seeR: 6 });
    S.candle.shadow.bias = -0.004;

    // 人：一张一直对着你的剪影（正面 / 背面 / 侧面三帧），再加一张对着蜡烛、只投影子的看不见的牌
    for (const p of people) {
      if (p.me) continue;
      const look = LOOK[p.name] || { hairStyle: 'plain', h: 0.94, body: '#2b313b', skin: '#5c5752' };
      p.look = look;
      await makeSeated(W, p, look);
    }
    // 它
    const kidTex = [];
    for (const hk of [true, false]) for (const sw of [0, 1, -1]) kidTex.push(W.canvasTex(64, 160, (c, w, h) => drawKid(c, w, h, { swing: sw, hk })));
    // 正脸那两帧画大一点：回头的时候它离你半米，整张脸占半个屏幕
    kidTex.push(W.canvasTex(160, 400, (c, w, h) => drawKid(c, w, h, { swing: 0, hk: true, face: true })));
    kidTex.push(W.canvasTex(160, 400, (c, w, h) => drawKid(c, w, h, { swing: 0, hk: false, face: true })));
    const kb = await W.billboard({ frames: kidTex, w: 0.5, h: 1.22, x: 0, z: -RW });
    // 它自己的材质：不要 PS1 的仿射贴图（半米远、仰着看的时候贴图会整个滑到一边，剪影和脸对不上）
    const km = W.mat({ map: kidTex[0], alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0x303030, affine: 0 });
    km.emissiveMap = kidTex[0]; km.needsUpdate = true; kb.mesh.material = km;
    S.kid = { bb: kb, ang: -Math.PI / 2, x: 0, z: -RW, hk: true, walking: false, face: false, phase: 0, dir: 1, vis: true };
    S.kid.sh = shadowCard(W, kb);
    // 地上的手绢
    const clothTex = W.canvasTex(32, 24, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#ece6da'; c.strokeStyle = '#9e3229'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(2, 8); c.bezierCurveTo(8, 3, 12, 9, 16, 6); c.bezierCurveTo(21, 3, 26, 3, 30, 7); c.lineTo(28, 17); c.bezierCurveTo(24, 20, 20, 16, 16, 19); c.bezierCurveTo(10, 22, 5, 21, 3, 17); c.closePath(); c.fill(); c.stroke(); });
    S.cloth = W.plane({ w: 0.3, h: 0.22, x: 0, y: 0.008, z: 0, rotX: -Math.PI / 2, mat: W.mat({ map: clothTex, alphaTest: 0.4, affine: 0.2 }) });
    S.cloth.visible = false;
    // 坐着的你（相机）
    S.pl = createPlayer(W, { x: 0, z: RS, yaw: 0, eye: EYE_SIT, speed: 0.001, touch: false, bob: 0, turnSpeed: 1.5 });
    S.pl.locked = true; S.pl.steps = false; S.pl.pitch = -0.12;
    W.onTick(preTick); W.ticks.unshift(W.ticks.pop());     // 先于玩家控制器：在它摆相机之前改好位置和朝向
    W.onTick(postTick);
    placeSeats();
    seatCam(people.indexOf(me));
    S.W = W;
  }
  // 只投影子的牌：对着蜡烛，自己不画（colorWrite:false），用剪影的透明度（MeshDistanceMaterial 带 alphaTest）
  function shadowCard(W, bb) {
    const geo = new THREE.PlaneGeometry(bb.w, bb.h, 1, 1); geo.translate(0, bb.h / 2, 0);
    const mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = false;
    m.customDistanceMaterial = new THREE.MeshDistanceMaterial({ map: bb.frames[0], alphaTest: 0.5, side: THREE.DoubleSide });
    W.scene.add(m);
    bb.mesh.castShadow = false;
    return m;
  }
  async function makeSeated(W, p, look) {
    const views = p.blank ? ['front', 'back', 'side', 'three'] : ['front', 'back', 'side'];
    const [tw, th] = p.blank ? [240, 320] : [96, 128];
    const tx = views.map((view) => W.canvasTex(tw, th, (c, w, h) => drawSeated(c, w, h, Object.assign({ view }, look))));
    const h = look.h || 0.94;
    p.h = h;
    p.bb = await W.billboard({ frames: tx, w: h * 0.75, h, x: 0, z: 0 });
    // 背光的时候也看得出一点人形；空白的那张脸自己亮一点（灰白的一块，在黑里对着你）
    const bm = p.bb.mesh.material;
    bm.emissive = new THREE.Color(p.blank ? 0x4a4a4a : 0x1c1c1c); bm.emissiveMap = tx[0]; bm.needsUpdate = true;
    p.sh = shadowCard(W, p.bb);
    p.frame = 0; p.flip = 1;
    p.tag = el('div', { class: 'hk3-tag' + (p.blank ? ' blank' : ''), text: p.name || '' });
    W.hud.append(p.tag);
  }
  function placeSeats() {
    const n = people.length;
    people.forEach((p, i) => { p.ang = Math.PI / 2 + (i / n) * TAU; p.x = Math.cos(p.ang) * RS; p.z = Math.sin(p.ang) * RS; });
  }
  const seatYaw = (a) => Math.atan2(Math.cos(a), Math.sin(a));
  function seatCam(i) {
    const p = people[i], pl = S.pl;
    pl.teleport(p.x * 1.0, p.z * 1.0, seatYaw(p.ang), -0.12);
    pl.eye = EYE_SIT;
    S.seatYaw = seatYaw(p.ang);
  }

  // ---- 每一帧：控制器之前（坐着限制转头 / 第 3 轮绕圈）
  const walk3 = { on: false, ang: Math.PI / 2, v: 0, dirS: 0, drag: 0, dragP: 0, bobPh: 0, dist: 0 };
  function preTick(dt) {
    const pl = S.pl;
    if (S.mode === 'seat' && S.clampOn !== false) {
      const d = adiff(pl.yaw, S.seatYaw);
      if (Math.abs(d) > LOOK_LIM) pl.yaw = S.seatYaw + Math.sign(d) * LOOK_LIM;
      pl.pitch = clamp(pl.pitch, -0.75, 0.6);
    } else if (S.mode === 'walk') {
      const w = walk3;
      const sp = w.auto ? 0.36 : 0.52;
      const da = w.v * sp * dt;
      w.ang += da;
      w.moving = Math.abs(w.v) > 0.01;
      w.dirS = lerp(w.dirS, w.v ? -Math.sign(w.v) : w.dirS * 0.98, 1 - Math.exp(-dt * 3));
      const x = Math.cos(w.ang) * RP, z = Math.sin(w.ang) * RP;
      // 看着圈里，稍微偏向你走的方向（往右走就往右看一点）+ 自己拖的
      const yaw = seatYaw(w.ang) - w.dirS * 0.32 + w.drag;
      pl.pos.set(x, 0, z); pl.yaw = yaw; pl.pitch = -0.4 + w.dragP;
      w.dist += Math.abs(da) * RP;
      if (w.moving) w.bobPh += Math.abs(da) * RP / 0.7 * Math.PI;
      w.bob = lerp(w.bob || 0, w.moving ? 1 : 0, 1 - Math.exp(-dt * 6));
      pl.eye = (w.eye || EYE_STAND) + Math.abs(Math.sin(w.bobPh)) * 0.03 * w.bob;
      pl.roll = Math.sin(w.bobPh) * 0.006 * w.bob;
      if (w.dist > 0.7) { w.dist = 0; ownStep(); }
    }
  }
  // ---- 控制器之后：剪影换帧、名牌、蜡烛
  const _v = new THREE.Vector3(), _r = new THREE.Vector3();
  let flick = 1, flickT = 0, gutter = null;
  function postTick(dt, t) {
    const W = S.W, cam = W.camera;
    cam.updateMatrixWorld();
    _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
    const cx = cam.position.x, cz = cam.position.z;
    // 蜡烛：慢慢地晃，偶尔一抖
    flickT -= dt;
    if (flickT <= 0) { flickT = 0.05 + Math.random() * 0.12; flick = lerp(flick, 0.86 + Math.random() * 0.22, 0.6); if (Math.random() < 0.02) flick = 0.62; }
    let gk = 1;
    if (gutter) { const k = (performance.now() - gutter.t0) / 900; if (k >= 1) gutter = null; else gk = [0.15, 0.9, 0.05, 0.6, 0.1, 0.7, 0.4, 1][Math.floor(k * 8)]; }
    const L = LIGHT[lightK];
    S.candle.intensity = S.out ? 0 : L.cand * flick * gk;
    S.flame.show(!S.out); S.glow.show(!S.out);
    if (S.out && S.wax.emissive) S.wax.emissive.setHex(0x050403);   // 灭了：蜡也跟着暗下去（只剩一点余温）
    S.glow.mesh.scale.setScalar(0.85 + flick * 0.18 * gk);
    S.flame.mesh.scale.set(0.9 + flick * 0.12, 0.8 + flick * 0.3, 1);
    // 坐着的人
    const rect = W.canvas.getBoundingClientRect(), hr = W.hud.getBoundingClientRect();
    for (const p of people) {
      if (p.me || !p.bb) continue;
      let y = 0;
      if (p.hop) { const k = (g.now() - p.hop) / 840; if (k >= 1) p.hop = 0; else y = Math.abs(Math.sin(k * TAU)) * 0.12; }
      const lean = p.turned ? 0.07 : 0;
      const tx = cx - p.x, tz = cz - p.z, td = Math.hypot(tx, tz) || 1;
      const px = p.x + tx / td * lean, pz = p.z + tz / td * lean;
      p.bb.pos.set(px, y, pz);
      p.sh.position.set(px, y, pz); p.sh.rotation.set(0, Math.atan2(CANDLE.x - px, CANDLE.z - pz), 0);
      // 朝哪：对着圈心（坐好的）。转过来的 / 空白的那个：一直是正面
      const fx = -Math.cos(p.ang), fz = -Math.sin(p.ang);
      const dot = (fx * tx + fz * tz) / td;
      const sflip = fx * _r.x + fz * _r.z >= 0 ? 1 : -1;
      let fr = 0;
      if (p.forceFrame != null) fr = p.forceFrame;
      else if (p.turned || p.faceMe) fr = 0;
      else if (dot > 0.3) fr = 0; else if (dot < -0.3) fr = 1; else fr = 2;
      const flip = fr === 2 || fr === 3 ? sflip : 1;
      if (fr !== p.frame) { p.frame = fr; p.bb.setFrame(fr); p.bb.mesh.material.emissiveMap = p.bb.frames[fr]; }
      p.bb.mesh.scale.x = flip;
      // 名牌：头顶上
      _v.set(px, y + p.h + 0.1, pz).project(cam);
      const on = _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05 && !S.tagsOff;
      p.tag.classList.toggle('off', !on);
      if (on) p.tag.style.transform = `translate(${((_v.x + 1) / 2 * rect.width + rect.left - hr.left).toFixed(1)}px,${((1 - _v.y) / 2 * rect.height + rect.top - hr.top).toFixed(1)}px) translate(-50%,-100%)`;
    }
    // 它
    const K = S.kid;
    if (K) {
      K.bb.show(K.vis); K.sh.visible = K.vis;
      K.bb.pos.set(K.x, 0, K.z);
      K.sh.position.set(K.x, 0, K.z); K.sh.rotation.set(0, Math.atan2(CANDLE.x - K.x, CANDLE.z - K.z), 0);
      let fr;
      if (K.face) fr = K.hk ? 6 : 7;
      else { const ph = K.walking ? Math.floor(K.phase * 2) % 4 : 0; fr = (K.hk ? 0 : 3) + [0, 1, 0, 2][ph]; }
      if (fr !== K.frame) { K.frame = fr; K.bb.setFrame(fr); const km = K.bb.mesh.material; km.map = km.emissiveMap = K.bb.frames[fr]; K.sh.customDistanceMaterial.map = K.bb.frames[fr]; }
      const flip = K.face ? 1 : (K.vx * _r.x + K.vz * _r.z) >= 0 ? 1 : -1;
      if (!K.face && (K.vx || K.vz)) K.flip = flip;
      K.bb.mesh.scale.x = K.face ? 1 : K.flip || 1;
    }
    for (const f of frameFns) { try { f(dt); } catch (e) { console.warn(e); } }
    karaokeTick();
  }
  const frameFns = new Set();

  // ================================================================== 开 3D（不行就 null → 2D）
  const M = await mount(g, { title: TX.title || '丢手绢', build, minFps: 18, world: { fog: 0.16, fogColor: 0x030408, ambient: LIGHT[0].amb, ambientColor: 0x1d2638, hfov: 78 } });
  if (!M) return null;
  const { world: W, P } = M;
  const B = P.body;
  B.style.setProperty('--tb', (phoneish ? 104 : 116) + 'px');
  const ambient = W.scene.children.find((x) => x.isAmbientLight);
  // lift：屋里的底光和画面增益按亮几档的来（蜡烛本身还是这一档）。第 3 轮你站到圈外，离蜡烛远了，不抬一档就几乎全黑（2026-12-09 试玩）
  function setLight(k, lift = 0) { lightK = clamp(k, 0, LIGHT.length - 1); const L = LIGHT[clamp(lightK - lift, 0, LIGHT.length - 1)]; if (ambient) ambient.intensity = L.amb; W.post.uGain.value = L.gain; }
  setLight(0);
  G._vr = { W, kind: 'hanky', S, people, walk3, get phase() { return S.phase; }, get target() { return S.target ? S.target.name || '(blank)' : null; } };
  g.onEnd(() => { if (G._vr && G._vr.W === W) G._vr.kind = 'hanky:done'; });
  S.phase = 'intro';
  // 走字
  const lyric = el('div', { class: 'wwg-hk-lyric', 'aria-hidden': 'true' });
  const lyr = [...CHANT].map((ch) => el('span', { text: ch }));
  lyric.append(...lyr);
  const lySpans = lyr.filter((s) => s.textContent !== '，');
  B.append(lyric);
  let grainURL = '';
  try {
    const c = doc.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const im = x.createImageData(128, 128);
    for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() < 0.5 ? 0 : 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = Math.random() * 46; }
    x.putImageData(im, 0, 0); grainURL = c.toDataURL();
  } catch (e) { /* ignore */ }

  // ================================================================== 声音（2D 版同一套，位置换成 3D 里真正的位置）
  const AU = () => (WW.audio && WW.audio.started ? WW.audio : null);
  function real(name, o2, fb) {
    const au = AU();
    if (au && au.sfx && realOk[name] !== false) { const h = au.sfx(name, o2 || {}); if (h) return h; }
    if (fb) fb();
    return null;
  }
  // 放在屋里某个位置（世界坐标）：W.sfx 按相机换算成听的人坐标
  function realAt(name, pos, o2 = {}, fb) {
    const au = AU();
    if (au && au.sfx && realOk[name] !== false) { const h = W.sfx(name, pos, o2); if (h) return h; }
    if (fb) fb();
    return null;
  }
  const thudFb = (gain) => A.synth.thud().then((b) => { if (b && g.alive) A.play(b, { close: true, pan: 0.0001, gain }); });
  function hit(o2) {
    const au = AU();
    if (au && au.sting) { try { au.sting({ gain: o2.gain, pre: 0, dur: o2.dur }); return; } catch (e) { /* fall through */ } }
    if (au && au.sfx && realOk.sting_hit !== false) { au.sfx('sting_hit', { gain: o2.gain }); return; }
    thudFb(o2.gain + 4);
  }
  let cutOn = false;
  function silence(on) {
    if (on) { const au = AU(); if (au && au.cut) { try { au.cut('silence'); cutOn = true; } catch (e) { /* ignore */ } } return; }
    if (!cutOn) return;
    cutOn = false;
    try { const c = WW.audio?.state?.()?.cut; if (!c || c === 'silence') WW.audio.cut('restore'); } catch (e) { /* ignore */ }
  }
  g.onEnd(() => silence(false));
  let stepI = 0;
  // 它的脚步：小孩，轻一点快一点；离你近、在你身后的时候更常踩响地板
  function stepAt(x, z) {
    const pos = { x, y: 0.04, z };
    const rel = W.rel(pos), d = Math.hypot(rel.x, rel.y, rel.z);
    const au = AU();
    if (au && au.sfx && realOk.step_real !== false) {
      W.sfx('step_real', pos, { gain: -3, rate: 1.08 + Math.random() * 0.08 });
      const near = rel.z > 0.1 && d < 1.4;
      if (Math.random() < (near ? 0.35 : 0.1)) W.sfx('creak_real', pos, { gain: -11, delay: 0.06 + Math.random() * 0.05, rate: 0.95 + Math.random() * 0.1 });
      return;
    }
    const gain = Math.min(3, -3 - 20 * Math.log10(Math.max(0.5, d)));
    const behindish = rel.z > 0.15, pan = clamp(rel.x / Math.max(0.6, Math.hypot(rel.x, rel.z)), -0.9, 0.9);
    A.synth.step(stepI++).then((b) => { if (!g.alive || !b) return; if (behindish) A.play(b, { behind: true, behindSide: pan * 0.6, gain: gain - 9 }); else A.play(b, { pan: pan || 0.0001, gain: gain - 11, raw: true }); });
  }
  function ownStep() {
    const au = AU();
    if (au && au.sfx && realOk.step_real !== false) { au.sfx('step_real', { pos: { x: (stepI++ % 2 ? 0.08 : -0.08), y: -1.3, z: 0.06 }, gain: -10, rate: 0.9 + Math.random() * 0.06 }); return; }
    A.synth.step(stepI++).then((b) => { if (b && g.alive) A.play(b, { pan: 0.0001, gain: -16, raw: true }); });
  }
  // 八音盒
  const mb = { kind: null, h: null, gen: 0 };
  let musT0 = 0, slowBuf = null;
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
  function musicSkip(times = 2, back = 0.26) {
    if (!mb.h || !mb.kind) return;
    const kind = mb.kind, pos = (g.now() - musT0) / 1000, from = Math.max(0, pos - back);
    const jump = () => { if (!g.alive || mb.kind !== kind) return; startMusic(kind, from); real('cd_tick', { gain: -3 }); };
    jump();
    for (let i = 1; i < times; i++) g.later(i * back * 1000, jump);
  }
  function hardStop(gain = -11) {
    karaoke.on = false;
    stopMusic();
    silence(true);
    sndP.stop.then((b) => { if (b && g.alive) A.play(b, { gain, pan: 0.0001 }); });
  }
  g.onEnd(stopMusic);
  function karaokeTick() {
    if (!karaoke.on || !mb.h) return;
    const M2 = MUSIC[karaoke.kind];
    const t = ((g.now() - musT0) / 1000) % M2.L, beat = t * M2.bpm / 60;
    const start = LINE_STARTS.filter((b) => b <= beat + 1e-6).pop() ?? 0;
    const on = new Set(SYL.filter((s) => s.beat >= start - 1e-6 && s.beat <= beat).map((s) => s.i));
    const key = [...on].join(',');
    if (key === karaoke.key) return;
    karaoke.key = key;
    lySpans.forEach((s, i) => s.classList.toggle('on', on.has(i)));
  }
  function karaokeReset() { karaoke.key = ''; lySpans.forEach((s) => s.classList.remove('on')); }
  function clothSound(pos, behind) {
    const au = AU();
    if (au && realOk.cloth_drop !== false) {
      if (behind && au.clothDrop) { au.clothDrop({ side: 'right', gain: 6 }); return; }
      if (au.sfx) { W.sfx('cloth_drop', pos, { gain: 2 }); return; }
    }
    A.synth.cloth().then((b) => {
      if (!b || !g.alive) return;
      if (behind) { A.play(b, { behind: true, gain: 4 }); A.vibrate([30, 40, 30]); return; }
      const rel = W.rel(pos), d = Math.hypot(rel.x, rel.z);
      A.play(b, { gain: Math.min(8, 2 - 20 * Math.log10(Math.max(0.5, d))) - 8, pan: clamp(rel.x / Math.max(0.6, d), -0.8, 0.8) || 0.0001, raw: true });
    });
  }

  // ================================================================== 它走路
  const K = S.kid;
  const ringXZ = (a, r = RW) => [Math.cos(a) * r, Math.sin(a) * r];
  function setKid(x, z) { K.vx = x - K.x; K.vz = z - K.z; K.x = x; K.z = z; }
  setKid(...ringXZ(K.ang)); K.vx = K.vz = 0;
  function walk(a0, a1, sp, o2 = {}) {
    return new Promise((res) => {
      const dur = Math.abs(a1 - a0) / sp * 1000, t0 = g.now();
      let nextStep = 0;
      K.walking = true;
      const f = () => {
        if (!g.alive) { frameFns.delete(f); res(); return; }
        const k = Math.min(1, (g.now() - t0) / dur);
        const e = o2.ease === false ? k : (k < 0.82 ? k * 0.94 / 0.82 : 0.94 + (1 - Math.pow(1 - (k - 0.82) / 0.18, 2)) * 0.06);
        const a = a0 + (a1 - a0) * e;
        K.ang = a; setKid(...ringXZ(a));
        const el2 = g.now() - t0;
        K.phase = el2 / 340;
        if (el2 >= nextStep && k < 1) { nextStep = el2 + 340; stepAt(K.x, K.z); }
        if (o2.onAng) o2.onAng(a);
        if (k >= 1) { frameFns.delete(f); K.walking = false; res(); }
      };
      frameFns.add(f);
    });
  }
  function walkTo(x1, z1, ms) {
    return new Promise((res) => {
      const x0 = K.x, z0 = K.z, t0 = g.now(); let nextStep = 0;
      K.walking = true;
      const f = () => {
        if (!g.alive) { frameFns.delete(f); res(); return; }
        const k = Math.min(1, (g.now() - t0) / ms);
        setKid(lerp(x0, x1, k), lerp(z0, z1, k));
        const el2 = g.now() - t0; K.phase = el2 / 340;
        if (el2 >= nextStep && k < 1) { nextStep = el2 + 340; stepAt(K.x, K.z); }
        if (k >= 1) { frameFns.delete(f); K.walking = false; res(); }
      };
      frameFns.add(f);
    });
  }
  function clothAt(target) {
    const r = RS + 0.34;
    const x = Math.cos(target.ang) * r, z = Math.sin(target.ang) * r;
    S.cloth.position.set(x, 0.008, z); S.cloth.rotation.set(-Math.PI / 2, 0, target.ang + 0.6, 'YXZ'); S.cloth.visible = true;
    return { x, y: 0.02, z };
  }
  // 相机动画：坐 → 站、回头之类。to = {x,z,eye,yaw,pitch}
  function camTo(to, ms) {
    const pl = S.pl, fr = { x: pl.pos.x, z: pl.pos.z, eye: pl.eye, yaw: pl.yaw, pitch: pl.pitch };
    const dy = adiff(to.yaw != null ? to.yaw : fr.yaw, fr.yaw);
    const t0 = g.now();
    return new Promise((res) => {
      const f = () => {
        const k = clamp((g.now() - t0) / ms, 0, 1), e = k * k * (3 - 2 * k);
        if (to.x != null) { pl.pos.x = lerp(fr.x, to.x, e); pl.pos.z = lerp(fr.z, to.z, e); }
        if (to.eye != null) pl.eye = lerp(fr.eye, to.eye, e);
        pl.yaw = fr.yaw + dy * e;
        if (to.pitch != null) pl.pitch = lerp(fr.pitch, to.pitch, e);
        if (k >= 1 || !g.alive) { frameFns.delete(f); res(); }
      };
      frameFns.add(f);
    });
  }
  const aimAt = (fx, fy, fz, from) => { const p = from || S.pl.pos, e = from ? from.eye : S.pl.eye; const dx = fx - p.x, dz = fz - p.z; return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(fy - e, Math.hypot(dx, dz)) }; };

  // ================================================================== 回头的按钮（3 秒），↓ 也行
  function turnButton(ms = 3000) {
    return new Promise((res) => {
      const C = 2 * Math.PI * 70;
      const btn = el('button', { class: 'wwg-hk-turn', type: 'button', html: `<svg viewBox="0 0 148 148"><circle cx="74" cy="74" r="70" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg>${TX.turn || '回头'}${phoneish ? '' : '<small>↓</small>'}` });
      B.append(btn);
      const circ = btn.querySelector('circle');
      const t0 = g.now();
      let done = false;
      const fin = (v) => { if (done) return; done = true; btn.remove(); doc.removeEventListener('keydown', onK, true); res(v); };
      const onK = (e) => { if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); fin(true); } };
      doc.addEventListener('keydown', onK, true);
      btn.addEventListener('click', (e) => { e.stopPropagation(); fin(true); });
      btn.addEventListener('pointerdown', (e) => e.stopPropagation());
      const f = () => { if (done) return; if (!g.alive) return fin(false); const k = (g.now() - t0) / ms; circ.setAttribute('stroke-dashoffset', String(C * Math.min(1, k))); if (k >= 1) fin(false); else requestAnimationFrame(f); };
      f();
      g.onEnd(() => fin(false));
    });
  }
  const say = (u, t, ms = 0) => g.later(ms, () => { if (g.present(u)) g.viewer(u, t); });
  function bubble(p, text, ms = 2600) {
    const b = el('div', { class: 'wwg-hk-bub', text });
    p.tag.append(b);
    g.later(ms, () => b.remove());
    g.onEnd(() => b.remove());
    return b;
  }
  // ================================================================== 吓人的画面（2D 版同一套 WW.fx.hit）
  const grainEl = () => { const d = el('div', { class: 'gr' }); if (grainURL) d.style.backgroundImage = `url(${grainURL})`; return d; };
  const hitFrame = () => (pageWide() ? null : P.root);
  const frameRect = () => (pageWide() ? { left: 0, top: 0, width: innerWidth, height: innerHeight } : P.root.getBoundingClientRect());
  function coverPt(w, h, iw, ih, p, f) {
    const s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s, ox = (w - dw) * p[0], oy = (h - dh) * p[1];
    return [(ox + f[0] * dw) / w * 100, (oy + f[1] * dh) / h * 100];
  }
  function aim(im) {
    const F = focusOf(im.src), r = frameRect();
    const iw = im.naturalWidth || 1, ih = im.naturalHeight || 1;
    if (F.w && r.height > r.width * 1.1 && iw > ih) {
      const Wd = 100 / F.w[1], left = -(F.w[0] - F.w[1] / 2) * Wd;
      const H = Wd * (r.width / r.height) * (ih / iw), top = 47 - H / 2;
      const band = { inset: 'auto', left: left.toFixed(2) + '%', top: top.toFixed(2) + '%', width: Wd.toFixed(2) + '%', height: H.toFixed(2) + '%',
        WebkitMaskImage: 'linear-gradient(to bottom,transparent 0,#000 3%,#000 84%,transparent 100%)', maskImage: 'linear-gradient(to bottom,transparent 0,#000 3%,#000 84%,transparent 100%)' };
      return { pos: 'center', band, fl: F.fl, io: `${(F.f[0] * 100).toFixed(1)}% ${(F.f[1] * 100).toFixed(1)}%`, ox: '50%', oy: '47%' };
    }
    const [ox, oy] = coverPt(r.width || 1, r.height || 1, iw, ih, F.p, F.f);
    return { pos: `${F.p[0] * 100}% ${F.p[1] * 100}%`, fl: F.fl, ox: ox.toFixed(1) + '%', oy: oy.toFixed(1) + '%' };
  }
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
  async function figureCut() {
    const im = await figP;
    if (!g.alive) return;
    if (!im || !fxOk()) { hit({ gain: safe ? -14 : -4, dur: 0.5 }); return; }
    const A2 = aim(im);
    if (safe) {
      await WW.fx.hit({ frame: hitFrame(), black: false, image: im.src, pos: A2.pos, ms: 1300, passThrough: true, safe: true,
        sound: [() => real('thump_low', { gain: -16 }, () => thudFb(-18))],
        content(stg) { dress(stg, A2, { filter: 'brightness(1.35) saturate(.6)', vg: false }); stg.style.opacity = '0'; stg.style.transition = 'opacity .25s ease'; requestAnimationFrame(() => { stg.style.opacity = '.42'; }); return null; } }).done;
      return;
    }
    const h = WW.fx.hit({
      frame: hitFrame(), image: im.src, pos: A2.pos, ms: 1200, motion: ['stop'], passThrough: true, buzz: 160, stimulus: 'scare', after: 'snap',
      sound: [() => { silence(true); stopBreath(); real('thump_low', { pos: { x: 0, y: -0.1, z: 0.7 }, gain: 0 }, () => thudFb(-2)); }],
      content(stg, ctl) {
        const { img } = dress(stg, A2, { filter: A2.fl || 'brightness(2.4) contrast(1.5) saturate(.6)', scale: 1.05 });
        ctl.at(520, () => { if (img) img.style.transform = 'scale(1.3)'; real('thump_low', { pos: { x: 0.12, y: 0.05, z: 0.35 }, gain: -1 }, () => thudFb(-3)); });
        return null;
      },
    });
    await h.done;
  }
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
        const tall = frameRect().height > frameRect().width * 1.1;
        ctl.at(fm, () => { if (img) { img.style.transform = tall ? 'scale(1.6)' : 'scale(2.4)'; img.style.filter = tall ? 'brightness(2.3) contrast(1.35) grayscale(.35)' : 'brightness(1.7) contrast(1.6) grayscale(.35)'; } });
        ctl.at(fm + 520, () => vg?.remove());
        return null;
      },
    });
    await h.done;
  }
  // 她的脸：从那个空白的人头的位置（屏幕上）一顿一顿长出来撑满，停 1.2 秒，一下缩回去
  const FACE_STEP = 125, FACE_STEPS = 3, FACE_HOLD = 1200;
  function headRect(p) {
    const cam = W.camera; cam.updateMatrixWorld();
    const c = _v.set(p.bb.pos.x, p.h * 0.8, p.bb.pos.z).project(cam);
    const rect = W.canvas.getBoundingClientRect(), fr = frameRect();
    const r0 = 0.11 / Math.max(0.3, W.camera.position.distanceTo(new THREE.Vector3(p.bb.pos.x, p.h * 0.8, p.bb.pos.z)));
    const rpx = r0 / Math.tan(W.camera.fov * Math.PI / 360) * rect.height / 2;
    let x = (c.x + 1) / 2 * rect.width + rect.left - fr.left, y = (1 - c.y) / 2 * rect.height + rect.top - fr.top;
    if (c.z > 1 || Math.abs(c.x) > 1 || Math.abs(c.y) > 1) { x = fr.width / 2; y = fr.height * 0.45; }
    const r = Math.max(14, rpx);
    return { left: x - r, top: y - r, width: r * 2, height: r * 2 };
  }
  async function faceZoom(p, sq, wide, onHold) {
    if (!fxOk()) { onHold?.(); await g.sleep(FACE_HOLD); return; }
    const r = frameRect(), tall = r.height > r.width;
    const im = (!tall && wide) || sq;
    const ar = headRect(p);
    const ax = ar.left, ay = ar.top, sx = ar.width / r.width, sy = ar.height / r.height;
    const h = WW.fx.hit({
      frame: hitFrame(), image: im.src, pos: im === wide ? '42% 50%' : '50% 42%', ms: FACE_STEP * FACE_STEPS + FACE_HOLD, passThrough: true, stimulus: 'scare', after: 'snap',
      content(stg, ctl) {
        stg.classList.add('wwg-hk-fx');
        const img = stg.querySelector('img');
        if (img && tall) Object.assign(img.style, { inset: 'auto', left: '-9%', top: '50%', width: '118%', height: 'auto', aspectRatio: '1', transform: 'translateY(-50%)' });
        stg.append(el('div', { class: 'ln' }), grainEl());
        const box = stg.parentNode;
        box.style.transformOrigin = '0 0';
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
  function renderSag(buf, pos, ramp) {
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OC || !buf) return Promise.resolve(null);
    try {
      const sr = buf.sampleRate, oc = new OC(buf.numberOfChannels, Math.ceil(sr * 2.4), sr);
      const s0 = oc.createBufferSource(); s0.buffer = buf; s0.loop = true;
      s0.playbackRate.setValueAtTime(1, 0); s0.playbackRate.linearRampToValueAtTime(Math.pow(2, -1 / 12), ramp);
      s0.connect(oc.destination); s0.start(0, ((pos % buf.duration) + buf.duration) % buf.duration);
      return oc.startRendering().catch(() => null);
    } catch (e) { return Promise.resolve(null); }
  }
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
    return () => card.remove();
  }
  // 蜡烛一抖，一下暗一档（不是慢慢暗）
  function candleDip(k) { gutter = { t0: performance.now() }; setLight(k != null ? k : lightK + 1); }

  // ================================================================== 开局
  const warm = (name) => real(name, { gain: -120 }, null);
  warm('cloth_drop');
  P.setFoot(TV.foot?.before || TX.foot.before);
  await g.intro({ title: TX.title, steps: TV.steps || TX.steps, go: '开始' });
  W.ensureFull();
  S.phase = 'r1';
  say('芝士焗饭', '小学以后就没玩过丢手绢了w', 1500);

  // ---- 第 1 轮
  g.round(1);
  P.setInfo('第1/3轮');
  const look = phoneish ? (TV.lookPhone || TV.look) : TV.look;
  g.prompt(pick('round', 1), look ? { footHtml: `${pick('round', 1)}　<span style="opacity:.7;font-size:.85em">${look}</span>` } : {});
  const xm = people.find((p) => p.name === '小满') || people.find((p) => p.name === '芝士焗饭') || people.find((p) => p.reg) || zaima;
  karaokeReset();
  await startMusic('loop');
  await g.sleep(900);
  let a = -Math.PI / 2;
  let a1 = xm.ang; while (a1 < a + TAU) a1 += TAU;
  await walk(a, a1, 0.5);
  g.check();
  a = a1;
  hardStop(-12);
  K.hk = false;
  const c1 = clothAt(xm);
  clothSound(c1, false);
  await g.sleep(1300);
  S.cloth.visible = false;
  silence(false);
  xm.hop = g.now();
  realAt('creak_real', { x: xm.x, y: 0.1, z: xm.z }, { gain: -8, rate: 1.1 });
  const CAUGHT = { 小满: ['抓到了', '吓我一跳'], 芝士焗饭: ['抓到了', '诶 是我'], 夜航: ['嗯', '嗯'], 在吗: ['在吗', ''] };
  const [bub, dm] = CAUGHT[xm.name] || ['嗯', ''];
  bubble(xm, bub, 2200);
  g.toast(`${xm.name}捡到了手绢`, 'ok', 1500);
  if (dm) say(xm.name, dm, 500);
  await g.sleep(2400);
  K.hk = true;

  // ---- 第 2 轮：你
  S.phase = 'r2';
  g.round(2);
  P.setInfo('第2/3轮');
  setLight(1);
  karaokeReset();
  await startMusic('loop');
  P.setFoot(TV.foot?.r2 || TX.foot.r2);
  let a2 = me.ang; while (a2 < a + 0.2) a2 += TAU;
  a2 += TAU;
  let sc = null;
  await walk(a, a2, 0.56, { onAng: (x) => { if (!sc && a2 - x < 1.2) sc = bigSuperchat('在吗', '谁也不许说'); } });
  g.check();
  a = a2;
  // 停在你背后（偏右一点点，回头往右转）
  const behind = { x: 0.1, z: RS + 0.5 };
  await walkTo(behind.x, behind.z, 700);
  K.vx = K.vz = 0;
  hardStop(-12);
  sc?.();
  P.setFoot('');
  await g.sleep(500 + Math.random() * 700);
  K.hk = false;
  const cb = { x: 0.04, z: RS + 0.3 };
  S.cloth.position.set(cb.x, 0.008, cb.z); S.cloth.rotation.set(-Math.PI / 2, 0, 0.4, 'YXZ'); S.cloth.visible = true;
  clothSound({ x: cb.x, y: 0.02, z: cb.z }, true);
  let brH = null;
  const br = g.later(1700, () => { brH = realAt('breath_out', { x: K.x, y: 1.05, z: K.z }, { gain: -14 }, () => A.synth.breath().then((b) => { if (b && g.alive) A.play(b, { behind: true, gain: -9 }); })); });
  stopBreath = () => { g.clear(br); try { brH?.stop?.(); } catch (e) { /* ignore */ } brH = null; };
  const pr2 = g.prompt(pick('round', 2));
  S.phase = 'turn';
  const turned2 = await turnButton(o.turnMs || 3000);
  pr2?.remove(); P.setFoot('');
  g.clear(br);
  let turned = 0, caught = false;
  const pl = S.pl;
  if (turned2) {
    // 回头：镜头真的转过去（往右肩那边），它就站在你身后，低头对着你。没有脸
    turned++;
    S.phase = 'turned';
    K.face = true;
    S.clampOn = false; pl.lookLocked = true;
    const t = aimAt(K.x, 1.02, K.z);
    await camTo({ yaw: t.yaw, pitch: t.pitch }, 420);
    g.check();
    // 转过来的那一帧：呼吸一下没了；它脚下的地板响一声
    stopBreath();
    realAt('creak_real', { x: K.x, y: 0.05, z: K.z }, { gain: -6, rate: 0.82 });
    // 然后什么声音都没有：屋里的底噪也切掉，就这么对着它看 1.3 秒
    silence(true);
    await g.sleep(1300);
    await figureCut();
    g.check();
    // 硬切回来：肩上灭一把火，蜡烛一抖暗一档（你的影子在它身上一晃）。它还站着，一直很静
    G.flames.out('hanky');
    candleDip();
    pl.lookLocked = false;
    S.seatYaw = t.yaw; S.clampOn = true;
    await g.sleep(5200);
  } else {
    caught = true;
    S.phase = 'caught';
    g.round(2, { caught: true });
    setKid(0.06, RS + 0.42); K.vx = K.vz = 0; K.face = true;
    await caughtFlash();
    g.toast('被抓住了', 'warn', 1800);
    g.later(safe ? 600 : 300, () => g.voice('caught', { behind: true, gain: 2 }));
    await g.sleep(4600);
  }
  g.check();

  // ---- 第 3 轮：你站起来，退到圈外；它坐进你的位子
  S.phase = 'r3';
  g.round(3, { caught });
  P.setInfo('第3/3轮');
  warm('whisper_bed');
  setLight(Math.max(2, lightK), 1);
  g.prompt(pick('round', 3));
  S.cloth.visible = false;
  S.clampOn = false; pl.lookLocked = true;
  const mySeat = { x: me.x, z: me.z, ang: me.ang };
  walk3.ang = me.ang - 0.42;
  const standAt = { x: Math.cos(walk3.ang) * RP, z: Math.sin(walk3.ang) * RP, eye: EYE_STAND };
  const look1 = aimAt(mySeat.x, 0.5, mySeat.z, standAt);
  ownStep();
  await camTo({ x: standAt.x, z: standAt.z, eye: EYE_STAND, yaw: look1.yaw, pitch: look1.pitch }, 1300);
  ownStep();
  g.check();
  K.face = false; K.hk = false;
  await walkTo(mySeat.x, mySeat.z, 1500);
  g.check();
  // 一下子：那儿坐着一个空白的。没有名字
  const blank = { name: '', blank: true, faceMe: true };
  await makeSeated(W, blank, { hairStyle: 'bob', face: 'blank', dim: 0.86, h: 0.82, body: '#0c0e13', hair_c: '#07080b', skin: '#8f8b84' });
  const iMe = people.indexOf(me);
  people[iMe] = blank;
  blank.ang = mySeat.ang; blank.x = mySeat.x; blank.z = mySeat.z;
  K.vis = false;
  // 同一帧：画面跳一下。直播的声音一下回来、卡一下，你原来那个位子的地板响一声，一声干的「嗒」
  silence(false);
  try { WW.audio?.corrupt?.('jerk'); WW.audio?.glitch?.('hiccup', 160, { gain: -4 }); } catch (e) { /* ignore */ }
  W.post.uShake.value = 0.6; g.later(160, () => { W.post.uShake.value = 0; });
  realAt('creak_real', { x: blank.x, y: 0.1, z: blank.z }, { gain: -2 });
  real('cd_tick', { gain: -4 }, () => A.synth.tap().then((b) => { if (b && g.alive) A.play(b, { gain: -6, pan: 0.0001, raw: true }); }));
  await g.sleep(500);
  // 你绕着走
  karaokeReset();
  startMusic('slow');
  S.phase = 'walk';
  walk3.drag = adiff(look1.yaw, seatYaw(walk3.ang)); walk3.dragP = look1.pitch + 0.4; walk3.dirS = 0; walk3.v = 0;
  S.mode = 'walk';
  // 拖到的偏移慢慢回正
  const dragBack = (dt) => { if (!walk3.dragging) { walk3.drag *= Math.exp(-dt * 0.8); walk3.dragP *= Math.exp(-dt * 0.8); } };
  frameFns.add(dragBack);
  const dropTx = (p) => (p ? (p.blank ? '丢在<u></u>身后' : `丢在${p.name}身后`) : (TX.drop || '丢下'));
  const dropBtn = el('button', { class: phoneish ? 'hk3-drop' : 'wwg-btn wwg-hk-drop', type: 'button', disabled: true, text: TX.drop || '丢下' });
  let padL = null, padR = null;
  if (phoneish) {
    padL = el('button', { class: 'hk3-pad l', type: 'button', text: '◀', 'aria-label': '往左走' });
    padR = el('button', { class: 'hk3-pad r', type: 'button', text: '▶', 'aria-label': '往右走' });
    W.hud.append(padL, padR, dropBtn);
    P.setFoot(el('span', { html: (TV.footPhone && TV.footPhone.r3) || TV.foot?.r3 || TX.foot.r3 }));
  } else {
    P.setFoot(el('div', { style: { display: 'contents' } }, el('span', { html: TV.foot?.r3 || TX.foot.r3 }), dropBtn));
  }
  const seatsNow = () => people.filter((p) => !p.me);
  let target = null, r3In = 0, nudged = false, auto = false;
  const r3T0 = g.now();
  function nearestSeat(ang) {
    const list = seatsNow(), thr = Math.PI / list.length * 0.62;
    let best = null, bd = 9;
    for (const p of list) { const d = Math.abs(adiff(ang, p.ang)); if (d < bd) { bd = d; best = p; } }
    return bd < thr ? best : null;
  }
  function setTarget(p) {
    if (p === target) return;
    target?.tag.classList.remove('target');
    target = p; S.target = p;
    if (p) { p.tag.classList.add('target'); dropBtn.disabled = false; dropBtn.innerHTML = dropTx(p); }
    else { dropBtn.disabled = true; dropBtn.textContent = TX.drop || '丢下'; }
  }
  let dropRes = null;
  const dropP = new Promise((r) => { dropRes = r; });
  const doDrop = () => { if (target && dropRes && !walk3.moving) { const t = target; dropRes(t); dropRes = null; } };
  dropBtn.addEventListener('click', (e) => { e.stopPropagation(); r3In++; doDrop(); });
  dropBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  let keyDir = 0, padDir = 0;
  g.on(doc, 'keydown', (e) => {
    if (!dropRes || auto) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'a' || e.key === 'd' || e.key === 'A' || e.key === 'D') { e.preventDefault(); r3In++; keyDir = /Right|d|D/.test(e.key) ? -1 : 1; }
    else if (e.key === ' ' || e.key === 'Enter') {
      // 焦点可能还停在全屏后面的弹幕输入框里（开局前打过字）：那个框现在看不见，空格照样算丢下
      const ae = doc.activeElement, panel = W.canvas.closest('.wwg-panel');
      if (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName)) { if (panel && panel.contains(ae)) return; ae.blur(); }
      e.preventDefault(); r3In++; doDrop();
    }
  }, true);
  g.on(doc, 'keyup', (e) => { if (/^(ArrowLeft|ArrowRight|a|d|A|D)$/.test(e.key)) keyDir = 0; }, true);
  for (const [btn, d] of [[padL, 1], [padR, -1]]) {
    if (!btn) continue;
    const up = () => { padDir = 0; btn.classList.remove('is-held'); };
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (!dropRes || auto) return; r3In++; padDir = d; btn.classList.add('is-held'); try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } });
    btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
  }
  // 拖着看（偏一点，松手慢慢回正）
  let dragId = null, dx0 = 0, dy0 = 0;
  g.on(W.canvas, 'pointerdown', (e) => { if (S.mode !== 'walk') return; dragId = e.pointerId; dx0 = e.clientX; dy0 = e.clientY; walk3.dragging = true; });
  g.on(window, 'pointermove', (e) => {
    if (e.pointerId !== dragId) return;
    const k = 0.0042 * (e.pointerType === 'touch' ? 1.25 : 1), mx = e.clientX - dx0, my = e.clientY - dy0;
    walk3.drag = clamp(walk3.drag - mx * k, -1.6, 1.6); walk3.dragP = clamp(walk3.dragP - my * k * 0.85, -0.6, 0.9);
    dx0 = e.clientX; dy0 = e.clientY;
    if (Math.abs(mx) + Math.abs(my) > 1.5) r3In++;
  }, true);
  const endDrag = (e) => { if (e.pointerId === dragId) { dragId = null; walk3.dragging = false; } };
  g.on(window, 'pointerup', endDrag, true); g.on(window, 'pointercancel', endDrag, true);
  const r3Frame = () => {
    if (!auto) walk3.v = keyDir || padDir;
    else { const d = adiff(blank.ang, walk3.ang); walk3.v = Math.abs(d) > 0.02 ? Math.sign(d) : 0; }
    walk3.moving = !!walk3.v;
    setTarget(walk3.moving ? null : nearestSeat(walk3.ang));
    if (!auto && r3In === 0) {
      const idle = g.now() - r3T0;
      if (!nudged && idle > 25000) { nudged = true; say('小满', '丢我丢我'); say('芝士焗饭', '快丢啊等着呢', 2600); }
      if (idle > 55000) { auto = true; walk3.auto = true; }
    }
    if (auto && !walk3.moving && target === blank && dropRes) { const r = dropRes; dropRes = null; r(blank); }
  };
  frameFns.add(r3Frame);
  const dropped = await g.wait(dropP);
  frameFns.delete(r3Frame);
  walk3.v = 0; walk3.moving = false;
  g.check();
  setTarget(null);
  padL?.remove(); padR?.remove(); dropBtn.remove();
  P.setFoot('');
  S.phase = 'dropped';
  const kind = dropped.blank ? 'blank' : dropped.zaima ? 'zaima' : 'regular';
  let sagP = Promise.resolve(null), sagAt = 0;
  if (kind === 'regular' || !mb.h) hardStop(-9);
  else {
    const mk = mb.kind;
    sagAt = (g.now() - musT0) / 1000 + 0.6;
    sagP = getBuf(mk).then((b) => renderSag(b, sagAt, FACE_STEP * FACE_STEPS / 1000));
  }
  // 蹲一下，手绢落在他身后
  walk3.eye = EYE_STAND - 0.25; g.later(420, () => { walk3.eye = EYE_STAND; });
  const c3 = clothAt(dropped);
  clothSound(c3, false);
  g.detail.dropped = kind; g.detail.dropName = dropped.name || ''; g.detail.auto = auto;
  g.round(3, { dropped: kind });
  // 收尾：圈里重新排开，你坐回来，空白的那个就坐在你旁边。一刀切过去
  function sitDown() {
    const bi = people.indexOf(blank);
    people.splice(bi, 0, me);
    placeSeats();
    S.cloth.visible = false;
    S.mode = 'seat'; frameFns.delete(dragBack);
    pl.roll = 0;
    seatCam(people.indexOf(me));
    // 坐下的时候眼睛先落在旁边那个上（它在你左手边）
    const t = aimAt(blank.x, 0.62, blank.z);
    pl.yaw = S.seatYaw + adiff(t.yaw, S.seatYaw) * 0.72; pl.pitch = -0.1;
    S.clampOn = true; pl.lookLocked = false;
  }
  const n = people.length + 1;
  let scary = false;
  if (kind === 'regular') {
    await g.sleep(700);
    silence(false);
    dropped.hop = g.now();
    realAt('creak_real', { x: dropped.x, y: 0.1, z: dropped.z }, { gain: -8, rate: 1.1 });
    const L = { 小满: ['是我是我', '诶 是我'], 芝士焗饭: ['被发现了w', '被你抓到了w'], 夜航: ['嗯', '嗯'] }[dropped.name] || ['嗯', '嗯'];
    bubble(dropped, L[0], 2400);
    say(dropped.name, L[1], 600);
    await g.sleep(1300);
    S.cloth.visible = false;
    // 你走回自己的位子：那儿坐着它（一直对着你）
    await new Promise((res) => { const f = () => { const d = adiff(blank.ang, walk3.ang); if (Math.abs(d) < 0.02 || !g.alive) { walk3.v = 0; frameFns.delete(f); res(); return; } walk3.v = Math.sign(d); }; frameFns.add(f); });
    await g.sleep(1200);
    g.check();
    // 你坐下的同一帧：又一下全静了，蜡烛一抖。它就在你旁边，侧着脸；过一会儿地板响一声，它把头转过来对着你
    blank.faceMe = false; blank.forceFrame = 2;
    sitDown();
    silence(true);
    candleDip(3);
    realAt('creak_real', { x: blank.x, y: 0.1, z: blank.z }, { gain: -4, rate: 0.85 });
    await g.sleep(2600);
    // 转头：先转一半（停很久），再转过来正对着你。每一下都是脖子那儿很轻的一声
    blank.forceFrame = 3;
    realAt('creak_real', { x: blank.x, y: 0.4, z: blank.z }, { gain: -12, rate: 0.62 });
    await g.sleep(1100);
    blank.forceFrame = null; blank.faceMe = true;
    realAt('creak_real', { x: blank.x, y: 0.4, z: blank.z }, { gain: -10, rate: 0.7 });
    await g.sleep(1600);
  } else {
    scary = true;
    S.phase = 'face';
    const [faceSq, faceWide, sagBuf] = await Promise.all([faceP, faceWideP, sagP]);
    await g.sleep(600);
    g.check();
    // 同一帧：所有人都转过来对着你（你在他们身后），空白的名牌变成你的名字，蜡烛一抖，一圈椅子吱一声，歌往下塌
    for (const p of people) { if (!p.me) p.turned = true; }
    blank.tag.textContent = myName; blank.tag.classList.remove('blank'); blank.tag.classList.add('me');
    candleDip(3);
    people.filter((p) => !p.me).slice(0, 4).forEach((p, i) => realAt('creak_real', { x: p.x, y: 0.1, z: p.z }, { gain: -9 - i * 2, rate: 0.82 + i * 0.05, delay: i * 0.012 }));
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
    if (!safe && (faceSq || faceWide)) await faceZoom(blank, faceSq || faceWide, faceWide, cutAll);
    else { cutAll(); await g.sleep(1000); }
    cutAll();
    await g.sleep(1400);
    g.check();
    sitDown();
  }
  // ---- 结束：蜡烛灭了。黑里只剩名字
  S.phase = 'end';
  g.round(4, { players: n });
  const end = el('div', { class: 'wwg-hk-end', html: `游戏结束 · 本局<b>${people.length}</b>人` });
  S.out = true;
  B.append(end);
  lyric.style.visibility = 'hidden';
  P.setFoot('');
  const wb = real('whisper_bed', { pos: { x: -0.45, y: 0.1, z: 1.1 }, gain: scary ? 0 : -5 }, null);
  g.onEnd(() => { try { wb?.stop?.(); } catch (e) { /* ignore */ } });
  say('芝士焗饭', '几个人？', 2600);
  await g.sleep(o.endMs || (scary ? 9000 : 8200));
  g.detail = Object.assign(g.detail, { players: n0, final: people.length, turned, caught, vrFps: Math.round(W.fps) });
  const idle = g.inputs === 0;
  const result = idle ? 'quit' : caught ? 'lose' : 'win', why = idle ? 'ignored' : caught ? 'caught' : 'turned';
  g.closePanel();
  try { wb?.stop?.(); } catch (e) { /* ignore */ }
  silence(false);
  g.declare(result, why);
  // ---- 后手（直播画面里，至少 8 秒）：跟 2D 版一样
  if (!caught) {
    if (g.has('figures')) { g.S('figures', 1, { preset: 'behind' }); g.onEnd(() => WW.stage?.figures?.(0)); }
    else g.S('lookPast', 'l', 8000);
    await g.sleep(8600);
    g.S('glitch', 'hiccup', 240); try { WW.audio?.glitch?.('hiccup', 240); } catch (e) { /* ignore */ }
    g.S('figures', 0);
    await g.sleep(900);
  } else {
    g.S('headTo', 'camera', { ms: 500 });
    await g.sleep(600);
    g.S('lookPast', 'l', 8200, { slow: 0.5 });
    await g.sleep(8800);
    g.S('headTo', null);
  }
  return { result, reason: why, detail: g.detail };
}
