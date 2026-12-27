// actions.js: what she does. Action metadata (shown to the backend), authored clips,
// the handwriting generator, the never-looping idle brain, and the performer that layers them.
import * as THREE from 'three';
import { makePose, copyPose, ease, TAU, EYES_ALONE } from './rig.js';
import { seatedBeforePull, turnChair } from '../motions/seat-return.js';
import { DESK_REST_CLIPS, leaveDeskRest } from '../motions/desk_rest.js';
import { Leaf, curve, PINCH, HOLD, LEAF_END } from './page.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;

// ---------------------------------------------------------------------------
// Metadata (the backend reads this through stage.actions()).
//   group     write | drink | body | attention | chat | make | director
//   dur       nominal seconds (clips vary ±10% and by content)
//   cooldown  seconds before the idle scheduler or the LLM may use it again
//   who       code (scheduler only) | both (scheduler + LLM) | llm (LLM only) | dir (director only)
//   llm       who is 'both' or 'llm'
//   zh        one-line description for the model (also as `desc`)
//   gesture   true = one of the ~16 reaction gestures meant for the beat prompt
//   activity  set = this clip is the base loop for that activity bias
//   aka       other names that play() accepts
//   family    shared cooldown family (e.g. at most one hand-over-face per 3 min)
// ---------------------------------------------------------------------------
const T = [
  // ---- write: base loops and study micro-actions
  ['write', 'write', 12, 0, 'code', '低头接着写题', { activity: 'writing', aka: ['write_notes'], hands: 'R' }],
  ['write_fast', 'write', 8, 40, 'code', '埋头写得飞快，像是突然有了思路', { hands: 'R' }],
  ['write_think', 'write', 12, 0, 'code', '写几笔停一下，笔尖点点本子再接着写', { activity: 'problem', hands: 'R' }],
  ['read_book', 'write', 14, 0, 'code', '低头看本子上写的，眼睛一行一行往下扫', { activity: 'reading', hands: 'both' }],
  ['read_finger', 'write', 12, 0, 'code', '左手指着一行一行往下念，嘴里小声默背', { activity: 'memorise', hands: 'L' }],
  ['think_pen_chin', 'write', 3.4, 270, 'both', '停下笔，另一只手的指节顶着下巴，手肘撑在桌上，笔松松地歪在指间，眼睛还在看题', { aka: ['pen_to_chin'], gesture: true, hands: 'both', family: 'penface' }],
  ['erase', 'write', 2.6, 40, 'both', '写错了，把刚写的几个字涂掉', { aka: ['erase_fix'], hands: 'R' }],
  ['underline', 'write', 2, 40, 'code', '在刚写的那行下面划一道线', { aka: ['underline_ruler', 'highlight_swipe'], hands: 'R' }],
  ['page_turn', 'write', 2.6, 60, 'code', '翻到下一页', { interruptible: false, hands: 'R' }],
  ['page_back', 'write', 3.4, 90, 'both', '往回翻一页，看看前面写的', { interruptible: false, aka: ['page_flip_back'], hands: 'L' }],
  ['cap_pen', 'write', 2.6, 120, 'code', '把笔帽盖上，笔放到本子上', { interruptible: false, hands: 'both' }],
  ['tap_pen', 'write', 2.6, 25, 'code', '拿笔在本子上轻轻点几下', { aka: ['pen_tap'], hands: 'R' }],
  ['click_pen', 'write', 1.1, 40, 'code', '按两下笔', { hands: 'R' }],
  ['tick_todo', 'write', 2.4, 120, 'both', '伸手在右下角的便利贴上打个勾', { hands: 'R' }],
  ['doodle_small', 'make', 5, 120, 'both', '在本子边上随手画个小花', { hands: 'R' }],
  ['write_card', 'make', 5.5, 120, 'both', '一笔一笔写得很认真，写完吹一吹墨', { hands: 'R' }],
  // ---- drink
  ['sip', 'drink', 5.8, 60, 'both', '端起杯子喝一口热可可', { interruptible: false, aka: ['sip_cup'], gesture: true, hands: 'R', family: 'drink' }],
  ['blow_cocoa', 'drink', 5.6, 90, 'both', '端起杯子吹一吹，还有点烫', { interruptible: false, aka: ['blow_cup'], hands: 'R', family: 'drink' }],
  ['hold_mug', 'drink', 8, 180, 'both', '两只手捧着杯子暖手', { interruptible: false, aka: ['hold_cup_rest'], hands: 'both', family: 'drink' }],
  ['check_cup', 'drink', 3.2, 180, 'code', '歪着杯子往里看看，好像快喝完了', { interruptible: false, hands: 'R', family: 'drink' }],
  // ---- body
  ['stretch', 'body', 4.8, 300, 'both', '伸个懒腰', { interruptible: false, aka: ['stretch_up'], hands: 'both' }],
  ['neck_stretch', 'body', 3.8, 120, 'code', '歪歪脖子，活动一下颈椎', { aka: ['neck_roll'] }],
  ['rub_eyes', 'body', 3.2, 300, 'both', '揉揉眼睛', { hands: 'both', family: 'face' }],
  ['yawn_cover', 'body', 3.6, 600, 'both', '捂着嘴打了个哈欠', { hands: 'L', family: 'face' }],
  ['shoulder_roll', 'body', 3, 120, 'code', '转转肩膀'],
  ['sit_back', 'body', 5.5, 90, 'code', '往椅背上一靠，歇口气'],
  ['settle_in', 'body', 2.2, 60, 'both', '坐直一点，耸耸肩，准备接着学'],
  ['lean_in', 'body', 4, 60, 'code', '凑近本子看清楚一点', { hands: 'R' }],
  ['chin_rest', 'body', 7, 100, 'code', '手托着下巴发呆', { hands: 'L' }],
  ['chin_rest_read', 'body', 14, 240, 'code', '托着腮看本子，右手转着笔', { hands: 'both' }],
  ['hair_tuck', 'body', 2.6, 45, 'both', '把头发别到耳朵后面', { aka: ['tuck_hair'], hands: 'L' }],
  ['hair_fiddle', 'body', 5, 100, 'code', '手指绕着一缕头发玩', { hands: 'L' }],
  ['rub_hands', 'body', 3, 240, 'code', '两只手搓一搓，有点冷', { aka: ['pull_sleeves'], hands: 'both' }],
  ['tap_timer', 'body', 1.8, 300, 'code', '伸手按一下番茄钟', { hands: 'R' }],
  // ---- attention (gaze tiers 0 and 1)
  ['glance_monitor', 'attention', 1.2, 6, 'code', '瞟一眼副屏上的弹幕', { layer: 'head' }],
  ['read_monitor', 'attention', 4.5, 20, 'both', '转过头认真看副屏上的弹幕'],
  ['lean_monitor', 'attention', 2.8, 60, 'llm', '凑近副屏眯着眼看'],
  ['scroll_monitor', 'attention', 10, 60, 'code', '右手搭在鼠标上，一点点往上翻弹幕', { hands: 'R' }],
  ['glance_camera', 'attention', 1.8, 120, 'llm', '抬眼看一下镜头，又低下头', { layer: 'head' }],
  ['look_window', 'attention', 3.8, 50, 'both', '扭头看看窗外的雨'],
  ['look_window_long', 'attention', 11, 600, 'llm', '托着脸盯着窗外的雨看了好一会儿', { hands: 'L' }],
  ['look_phone', 'attention', 3.6, 90, 'code', '低头看一眼桌上的手机', { aka: ['check_phone'], hands: 'L' }],
  ['eyes_up_think', 'attention', 1.6, 20, 'both', '抬眼往上想了想，嘴抿着', { layer: 'head', family: 'think' }],
  // ---- chat: typing
  ['type_short', 'chat', 3, 0, 'code', '在键盘上打一句短的回复', { aka: ['type_reply'], hands: 'both' }],
  ['type_long', 'chat', 7, 0, 'code', '在键盘上打一段长一点的回复', { hands: 'both' }],
  ['type_hesitate', 'chat', 6, 30, 'code', '打了几个字停住，删掉一点又接着打', { hands: 'both' }],
  ['type_notes', 'chat', 12, 0, 'code', '在电脑上打字整理笔记', { activity: 'typing', hands: 'both' }],
  ['press_enter', 'chat', 0.7, 0, 'code', '按一下回车', { hands: 'R' }],
  // ---- chat: reactions
  ['nod', 'chat', 0.9, 12, 'both', '点点头', { layer: 'head', aka: ['nod_small'], gesture: true, family: 'nod' }],
  ['nod_double', 'chat', 1.3, 15, 'both', '连着点两下头', { layer: 'head', gesture: true, family: 'nod' }],
  ['tilt_head', 'chat', 1.8, 15, 'both', '歪着头想了一下', { layer: 'head', aka: ['tilt_curious'], gesture: true }],
  ['shake_head', 'chat', 1.4, 15, 'both', '轻轻摇摇头', { layer: 'head', aka: ['shake_soft'], gesture: true }],
  ['small_laugh', 'chat', 1.7, 30, 'both', '没出声地笑了一下，肩膀抖了抖', { layer: 'head', aka: ['laugh_silent'], gesture: true, family: 'laugh' }],
  ['cover_mouth_laugh', 'chat', 2.6, 180, 'both', '捂着嘴偷笑', { aka: ['cover_smile'], gesture: true, hands: 'L', family: 'face' }],
  ['wave_small', 'chat', 2.4, 120, 'both', '对着镜头小小地挥挥手', { gesture: true, hands: 'L', family: 'hand' }],
  ['fist_pump_small', 'chat', 1.6, 90, 'llm', '在胸前小小地握一下拳，给你加油', { gesture: true, hands: 'L', family: 'hand' }],
  ['thumbs_up', 'chat', 1.5, 90, 'llm', '低低地比个大拇指', { gesture: true, hands: 'L', family: 'hand' }],
  ['clap_silent', 'chat', 1.8, 90, 'llm', '没声音地拍拍手', { gesture: true, hands: 'both', family: 'hand' }],
  ['shh_finger', 'chat', 1.8, 180, 'llm', '食指放在嘴边，嘘一下', { gesture: true, hands: 'L', family: 'face' }],
  ['point_monitor', 'chat', 1.5, 60, 'llm', '指一指副屏，意思是看到了', { gesture: true, hands: 'L', family: 'hand' }],
  ['facepalm_soft', 'chat', 2.2, 180, 'llm', '手指扶着额头，小小叹口气', { gesture: true, hands: 'L', family: 'face' }],
  ['hands_together', 'chat', 2.4, 90, 'both', '双手合十说谢谢', { hands: 'both', family: 'hand' }],
  ['finger_heart', 'chat', 2.6, 180, 'both', '对着镜头比个小心心', { hands: 'L', family: 'hand' }],
  ['shrug', 'chat', 1.6, 30, 'both', '耸耸肩', { aka: ['shrug_small'], gesture: true }],
  ['jolt', 'chat', 1.6, 300, 'code', '被雷声吓了一跳', { interruptible: false, aka: ['startle_small'] }],
  ['pout', 'chat', 1.8, 60, 'both', '小小地鼓一下嘴，把头扭开又转回来', { layer: 'head', aka: ['pout_turn'] }],
  ['sleepy_sway', 'chat', 6.5, 300, 'code', '困得脑袋一点一点的'],
  // ---- study life (motion pass 2): the small things of a long evening at a desk; idle picker only
  ['pen_lip_tap', 'write', 3.0, 270, 'code', '笔歪着，笔帽在下嘴唇边上碰一两下，眼睛还在看本子', { hands: 'R', family: 'penface' }],
  ['erase_pen_end', 'write', 3.2, 70, 'code', '把笔倒过来，用笔尾的橡皮擦掉写错的字', { hands: 'R' }],
  ['write_burst', 'write', 8, 60, 'code', '一阵一阵地猛写，停一下，又接着写', { hands: 'R' }],
  ['pen_twirl', 'write', 2.8, 50, 'code', '手腕一抖一抖地晃着笔，发了会儿呆', { hands: 'R' }],
  ['shake_hand', 'write', 2.4, 150, 'code', '写得手酸，把右手抬起来甩一甩', { hands: 'R' }],
  ['page_smooth', 'write', 2.8, 90, 'code', '左手把本子的纸压平，抹了两下', { hands: 'L' }],
  ['sip_read', 'drink', 5.4, 80, 'code', '端起杯子喝一口，眼睛还在本子上', { interruptible: false, hands: 'R', family: 'drink' }],
  ['rub_temple', 'body', 3.9, 200, 'code', '两根手指按着太阳穴揉一揉，闭着眼', { hands: 'L', family: 'face' }],
  ['rub_neck', 'body', 3.9, 180, 'code', '手绕到后脖子捏一捏，低着头', { hands: 'L' }],
  ['neck_roll_full', 'body', 4.8, 200, 'code', '闭着眼，慢慢把脖子转一整圈'],
  ['stretch_forward', 'body', 4.1, 300, 'code', '十指交叉，胳膊往前推出去伸一伸', { interruptible: false, hands: 'both' }],
  ['stretch_side', 'body', 5, 360, 'code', '两手举过头顶，往一边侧着拉一拉腰', { interruptible: false, hands: 'both' }],
  ['sigh_drop', 'body', 3.3, 120, 'code', '吸一口气，肩膀一塌，叹出来'],
  ['yawn_stifle', 'body', 2.8, 200, 'code', '憋住一个哈欠，嘴抿着，眼睛有点湿'],
  ['lean_back_ceiling', 'body', 7.2, 420, 'code', '往椅背上一仰，手垂到腿上，盯着天花板发呆', { hands: 'both' }],
  ['bangs_push', 'body', 2.3, 60, 'code', '用手指把刘海往旁边拨开', { hands: 'L' }],
  ['scratch_head', 'body', 2.6, 120, 'code', '想不通，挠了挠头', { hands: 'L', family: 'think' }],
  ['cough_cover', 'body', 2.3, 300, 'code', '握拳挡着嘴，轻轻咳了两声', { hands: 'L', family: 'face' }],
  ['sleeve_adjust', 'body', 2.8, 240, 'code', '放下笔，右手拽一拽左边的袖口', { hands: 'R' }],
  // ---- director only: never offered to the model
  ['stare', 'director', 6, 0, 'dir', '停下来正对镜头，不眨眼，手还在写', { layer: 'head', aka: ['stare_t2'], interruptible: false }],
  ['stare_silent', 'director', 6, 0, 'dir', '正对镜头不眨眼，笔声停了，手却还在动', { layer: 'head', aka: ['stare_t3'], interruptible: false }],
  ['peek', 'director', 1, 0, 'dir', '越过挡住画面的东西来看你', { layer: 'special', aka: ['peek_banner', 'peek_scroll', 'peek_modal'], interruptible: false }],
  ['cursor_glance', 'director', 0.9, 0, 'dir', '眼睛跟着鼠标瞟过去，又回来', { layer: 'head' }],
  ['freeze', 'director', 0, 0, 'dir', '整个人定住，一动不动', { layer: 'special', interruptible: false }],
  ['slump', 'director', 0.8, 0, 'dir', '头往前栽，肩膀塌下去，手垂到桌子下面', { layer: 'special', interruptible: false }],
  ['snap_close', 'director', 9, 0, 'dir', '一下子出现在很近的地方，正对着你', { layer: 'special', interruptible: false }],
  ['real_eye', 'director', 0.08, 0, 'dir', '眼睛换成真人的眼睛，只有几帧', { layer: 'special', interruptible: false }],
  ['glance_offscreen', 'director', 2.4, 0, 'dir', '像是听到画面外有动静，扭头看过去', { layer: 'head' }],
  // horror variants of ordinary actions (rare, S3+; the director decides, or the idle picker at stage-gated weights).
  // Any idle clip also takes play(name, {glitch: 'freeze'}) (stops dead mid-motion 2-3 s, then goes on) or
  // {glitch: 'twice'} (plays exactly twice, identical, like a loop glitch).
  ['stretch_far', 'director', 6.8, 0, 'dir', '伸懒腰，胳膊伸得太高了，脖子往后仰得太过，停在那儿', { interruptible: false, hands: 'both' }],
  ['sip_never', 'director', 5.8, 0, 'dir', '端杯子喝水，杯子却一直没碰到嘴，她照样咽了一口', { interruptible: false, hands: 'R' }],
  ['window_linger', 'director', 5.4, 0, 'dir', '看完窗外头转回来了，眼睛却还留在窗户那边', {}],
  ['tuck_hidden', 'director', 6.5, 0, 'dir', '把头发别到背对镜头那边的耳后，手在脑后停了太久', { hands: 'L' }],
];
export const ACTIONS = T.map(([name, group, dur, cooldown, who, zh, x = {}]) => ({
  name, group, dur, cooldown, who, llm: who === 'llm' || who === 'both', zh, desc: zh,
  interruptible: x.interruptible ?? true, layer: x.layer || 'body', hands: x.hands || 'none',
  gesture: !!x.gesture, activity: x.activity || null, aka: x.aka || [], family: x.family || null,
}));
const META = Object.fromEntries(ACTIONS.map((a) => [a.name, a]));
export const ALIASES = { hands_to_keyboard: 'pen_put', hands_to_pen: 'pen_take' };
for (const a of ACTIONS) for (const k of a.aka) ALIASES[k] = a.name;
export const ACTIVITIES = { writing: 'write', problem: 'write_think', reading: 'read_book', memorise: 'read_finger', typing: 'type_notes', break: null };

// Faces (research report §6.3). Weights are the recipe at full strength; expression(name, w) rescales the main channel to w.
export const FACES = {
  neutral: {}, neutral_focus: { lid: 0.1 },
  happy: { happy: 0.3 }, relaxed: { relaxed: 0.3 }, surprised: { surprised: 0.3 }, sad: { sad: 0.3 }, sleepy: { relaxed: 0.3, lid: 0.35 },
  soft_smile: { happy: 0.22 }, warm_smile: { happy: 0.32, relaxed: 0.12 }, amused: { happy: 0.25, lid: 0.2 },
  curious: { surprised: 0.12, tilt: 0.06 }, surprised_small: { surprised: 0.3 }, thinking: { angry: 0.06, lid: 0.12 },
  shy: { happy: 0.18, down: 0.08 }, concerned: { sad: 0.22 }, pout: { angry: 0.1, ou: 0.3 }, proud: { happy: 0.25, down: -0.05 },
  blank: { blank: 1 },
};

// ---------------------------------------------------------------------------
// Handwriting: Chinese-ish characters as short strokes on her right-hand page.
// Pen coords: s = along the line (her left -> right), t = down the page (towards her), h = height above paper.
// ---------------------------------------------------------------------------
class Writer {
  constructor(nb, rng) {
    this.nb = nb; this.rng = rng;
    this.pitch = 0.0078; this.lineLen = 0.150; this.maxLines = 11;
    this.line = rng.int(0, 5); this.col = rng.range(0, 0.1);
    this.seg = null; this.queue = []; this.pageFull = false;
    this.cur = { s: this.col, t: this.line * this.pitch + 0.004, h: 0.012 };
    this.speed = 1; this.down = false; this.mode = 'write';
    this.charsSinceWord = 0; this.wordLen = rng.int(2, 6);
    this.textOf = null; // (line) => what she is working out on that line: the line is as long as that, and she thinks between lines
  }
  _end() {
    if (this.lineEnd != null) return this.lineEnd; // the hand cam's notebook has measured the text it shows
    if (!this.textOf) return this.lineLen;
    let w = 0.002; for (const ch of this.textOf(this.line)) w += ch > '\u2e80' ? 0.006 : 0.003;
    return clamp(w, 0.006, this.lineLen);
  }
  toWorld(p, out = new V3()) {
    const nb = this.nb, c = Math.cos(nb.rotY), s = Math.sin(nb.rotY);
    const lx = -0.026 - p.s, lz = -0.03 - p.t;
    return out.set(nb.x + lx * c + lz * s, nb.top + p.h, nb.z - lx * s + lz * c);
  }
  linePoint(sAlong, line, h, out) { return this.toWorld({ s: sAlong, t: line * this.pitch + 0.004, h }, out); }
  newPage() { this.line = this.rng.int(0, 2); this.col = 0; this.pageFull = false; this.queue.length = 0; this.seg = null; this.cur.s = 0; this.cur.t = this.line * this.pitch + 0.004; }
  _push(to, dur, kind, arc = 0) { this.queue.push({ to: { ...to }, dur: Math.max(0.03, dur), kind, arc }); }
  // the whole hand travels back to the start of a line, not a flick, however fast she is writing
  _carry(to) { this._push({ ...to, h: 0.009 }, this.rng.range(0.55, 0.75) * Math.max(1, this.speed), 'carry', 0.01); }
  _stroke(pts, P, R) {
    const start = P(pts[0]), at = this.queue.at(-1)?.to || this.cur;
    // interrupted at the end of a line, the trip back to the next one was dropped with the rest of the queue: make it now
    if (Math.abs(start.s - at.s) > 0.03) this._carry(start);
    this._push({ ...start, h: 0.0028 }, R.range(0.06, 0.12), 'move', R.range(0.0025, 0.0045));
    this._push({ ...start, h: -0.0007 }, 0.035, 'down');
    for (let j = 1; j < pts.length; j++) {
      const p = P(pts[j]), q = P(pts[j - 1]); const len = Math.hypot(p.s - q.s, p.t - q.t);
      this._push({ ...p, h: -0.0007 }, len / R.range(0.032, 0.058) / this.care + 0.02, 'stroke');
    }
    this._push({ ...P(pts[pts.length - 1]), h: 0.0022 }, 0.04, 'up');
  }
  _genChar() {
    const R = this.rng, size = R.range(0.0052, 0.0066), s0 = this.col, t0 = this.line * this.pitch + 0.0005;
    this.care = this.mode === 'care' ? 0.55 : 1;
    if (this.mode === 'doodle') return this._genDoodle();
    const n = R.int(3, 8), strokes = [];
    for (let i = 0; i < n; i++) {
      const k = R.pick(['h', 'h', 'h', 'v', 'v', 'p', 'n', 'd', 'd', 'z', 't']);
      const a = R.range(0.05, 0.6), b = R.range(0.05, 0.75);
      let pts;
      switch (k) {
        case 'h': pts = [[a * 0.5, b], [a * 0.5 + R.range(0.35, 0.8), b - 0.04]]; break;
        case 'v': pts = [[a + 0.15, b * 0.4], [a + 0.15, b * 0.4 + R.range(0.35, 0.8)]]; break;
        case 'p': pts = [[a + 0.35, b * 0.5], [a + 0.15, b * 0.5 + 0.35], [a - 0.1, b * 0.5 + 0.55]]; break;
        case 'n': pts = [[a, b * 0.6], [a + 0.25, b * 0.6 + 0.25], [a + 0.5, b * 0.6 + 0.4]]; break;
        case 'd': pts = [[a + 0.2, b], [a + 0.27, b + 0.1]]; break;
        case 'z': pts = [[a * 0.4, b * 0.5], [a * 0.4 + 0.55, b * 0.5], [a * 0.4 + 0.5, b * 0.5 + 0.45]]; break;
        default: pts = [[a * 0.5, b + 0.15], [a * 0.5 + 0.35, b]]; break;
      }
      strokes.push(pts.map(([x, y]) => [clamp(x, 0, 1), clamp(y, 0, 1)]));
    }
    strokes.sort((A, B) => (A[0][1] - B[0][1]) * 1.5 + (A[0][0] - B[0][0]) * 0.6);
    const P = (q) => ({ s: s0 + q[0] * size, t: t0 + q[1] * size });
    for (const st of strokes) this._stroke(st, P, R);
    this.col += size + R.range(0.0009, 0.0018);
    this.charsSinceWord++;
    if (this.charsSinceWord >= this.wordLen) {
      this.charsSinceWord = 0; this.wordLen = R.int(2, 7); this.col += R.range(0.001, 0.003);
      const hov = { s: this.col, t: t0 + 0.002, h: R.range(0.005, 0.011) };
      this._push(hov, R.range(0.12, 0.2), 'move', 0.004);
      this._push(hov, (R.chance(0.08) ? R.range(1.0, 2.2) : R.range(0.2, 0.75)) * this.pauseK, 'hold');
    } else if (R.chance(0.25)) {
      this._push({ s: this.col, t: t0 + 0.003, h: 0.004 }, R.range(0.05, 0.14), 'hold');
    }
    if (this.col > this._end()) this._newLine();
  }
  _newLine() {
    const R = this.rng;
    this.col = R.range(0, 0.004); this.line++;
    if (this.line >= this.maxLines) { this.pageFull = true; this.line = R.int(0, 3); }
    this._carry({ s: this.col, t: this.line * this.pitch + 0.003 });
    this._push({ s: this.col, t: this.line * this.pitch + 0.003, h: 0.006 }, !this.textOf || this.pageFull ? R.range(0.1, 0.4) : R.chance(0.35) ? R.range(14, 32) : R.range(3, 9), 'hold');
  }
  _genDoodle() {
    // a little flower in the margin: five petal loops and a stem
    const R = this.rng, cs = this.lineLen + 0.012, ct = this.line * this.pitch + 0.006, r = 0.0045;
    const P = (q) => ({ s: cs + q[0], t: ct + q[1] });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + R.range(-0.2, 0.2); const pts = [];
      for (let j = 0; j <= 6; j++) { const u = j / 6, b = a + (u - 0.5) * 1.3; const rr = r * Math.sin(Math.PI * u) * 1.6; pts.push([Math.cos(b) * rr, Math.sin(b) * rr]); }
      this._stroke(pts, P, R);
    }
    this._stroke([[0, r * 0.6], [r * 0.2, r * 2], [0, r * 3.4]], P, R);
    this._push({ ...P([0, r * 3.4]), h: 0.012 }, 0.3, 'move', 0.005);
    this._push({ ...P([0, r * 3.4]), h: 0.012 }, 4, 'hold');
  }
  update(dt, active) {
    if (!active) {
      this.seg = null; this.queue.length = 0;
      this.cur.h = mix(this.cur.h, Math.max(this.cur.h, 0.008), 1 - Math.exp(-dt * 6));
      this.down = false; return this.cur;
    }
    let left = dt * this.speed;
    while (left > 0) {
      if (!this.seg) {
        if (!this.queue.length) this._genChar();
        const q = this.queue.shift(); this.seg = { ...q, from: { ...this.cur }, t: 0 };
      }
      const sg = this.seg, need = sg.dur - sg.t, step = Math.min(need, left);
      sg.t += step; left -= step;
      const u = sg.t / sg.dur;
      const k = sg.kind === 'stroke' ? ease.sine(u) : sg.kind === 'carry' ? ease.smoother(u) : sg.kind === 'hold' ? 1 : ease.io(u);
      this.cur.s = mix(sg.from.s, sg.to.s, k); this.cur.t = mix(sg.from.t, sg.to.t, k);
      this.cur.h = sg.kind === 'hold' ? sg.to.h : mix(sg.from.h, sg.to.h, k) + (sg.arc || 0) * Math.sin(Math.PI * u);
      if (sg.t >= sg.dur - 1e-6) { this.cur.s = sg.to.s; this.cur.t = sg.to.t; this.cur.h = sg.to.h; this.seg = null; }
    }
    this.down = this.cur.h < 0.0005;
    return this.cur;
  }
}
Writer.prototype.pauseK = 1;
Writer.prototype.care = 1;

// ---------------------------------------------------------------------------
// Clip context helpers
// ---------------------------------------------------------------------------
class Ctx {
  constructor(perf, inst) { this.perf = perf; this.inst = inst; this.rig = perf.rig; this.env = perf.env; this.cfg = perf.env.cfg; }
  get t() { return this.inst.t; } get dur() { return this.inst.dur; } get u() { return clamp(this.inst.t / this.inst.dur, 0, 1); }
  get P() { return this.perf.P; } get W() { return this.perf.writer; } get opts() { return this.inst.opts; }
  r(key, a, b) { const p = this.inst.params; if (!(key in p)) p[key] = this.perf.rng.range(a, b); return p[key]; }
  ri(key, a, b) { const p = this.inst.params; if (!(key in p)) p[key] = this.perf.rng.int(a, b); return p[key]; }
  ch(key, prob) { const p = this.inst.params; if (!(key in p)) p[key] = this.perf.rng.chance(prob); return p[key]; }
  w(t0, t1, e = ease.sine) { return e(clamp((this.t - t0) / Math.max(1e-4, t1 - t0), 0, 1)); }
  env4(t0, t1, t2, t3, eIn = ease.sine, eOut = ease.sine) {
    const t = this.t; if (t <= t0 || t >= t3) return 0; if (t < t1) return eIn((t - t0) / (t1 - t0)); if (t <= t2) return 1; return 1 - eOut((t - t2) / (t3 - t2));
  }
  at(t, fn) { const f = this.inst.fired; const k = 'at' + t; if (this.t >= t && !f.has(k)) { f.add(k); fn(); } }
  // once per (time, event, payload): several events may share a moment (a cue and its foley)
  emit(t, evt, payload = {}) {
    const f = this.inst.fired, k = `em${t}:${evt}:${JSON.stringify(payload)}`;
    if (this.t >= t && !f.has(k)) { f.add(k); this.perf.emit(evt, payload); }
  }
  head(x, y, z, out = new V3()) { return this.rig.headWorld(new V3(x, y, z), out); }
  nbPt(lx, lz, h = 0, out = new V3()) { const nb = this.cfg.notebook, c = Math.cos(nb.rotY), s = Math.sin(nb.rotY); return out.set(nb.x + lx * c + lz * s, nb.top + h, nb.z - lx * s + lz * c); }
  saved(key, fn) { const p = this.inst.params; if (!(key in p)) p[key] = fn(); return p[key]; }
  look(kind) { return kind === 'camera' ? this.env.camPos() : kind === 'window' ? this.env.points.window : this.env.points.monitor; }
}

// standard hand set-ups
function makeHand(side) { const s = side === 'L' ? 1 : -1; return { pos: new V3(0.1 * s, 1.03, 0.3), eff: 'wrist', a1: 'f', d1: new V3(0, 0, 1), a2: 'p', d2: new V3(0, -1, 0), pole: new V3(0.55 * s, -0.55, -0.6), grip: 'relaxed', grip2: null, gmix: 0, fingers: null, hl: 0 }; }
function copyHand(a, b) { a.pos.copy(b.pos); a.eff = b.eff; a.a1 = b.a1; a.d1.copy(b.d1); a.a2 = b.a2; a.d2.copy(b.d2); a.pole.copy(b.pole); a.grip = b.grip; a.grip2 = b.grip2; a.gmix = b.gmix; a.fingers = b.fingers ? b.fingers.slice() : null; a.hl = b.hl; a.key = b.key; }
export function handPen(h, pos) { h.pos.copy(pos); h.eff = 'pen'; h.a1 = 'pen'; h.d1.set(0.28, -0.74, 0.56); h.a2 = 'p'; h.d2.set(0.62, -0.72, -0.1); h.pole.set(-0.46, -0.70, -0.54); h.grip = 'pen'; }
// the same hand as wrist position, finger direction and palm direction: what a clip saves before it drives the wrist itself.
// (A pen hand's own d1 is where the pen points, not where the fingers point.)
export function handAsWrist(rig, side, h) {
  const q = rig._handFrameQuat(side, h, new THREE.Quaternion()), s = side === 'L' ? 1 : -1;
  return { pos: rig.wristFor(side, h), f: new V3(s, 0, 0).applyQuaternion(q), p: new V3(0, -1, 0).applyQuaternion(q) };
}
export function handFlat(h, pos, side, fx = -0.25) { h.pos.copy(pos); h.eff = 'palm'; h.a1 = 'f'; h.d1.set(side === 'L' ? fx : -fx, -0.05, 1); h.a2 = 'p'; h.d2.set(0, -1, 0); h.pole.set(side === 'L' ? 0.46 : -0.46, -0.70, -0.54); h.grip = 'flat'; }
export function handType(h, pos, side) { h.pos.copy(pos); h.eff = 'palm'; h.a1 = 'f'; h.d1.set(side === 'L' ? -0.42 : 0.42, -0.2, 1); h.a2 = 'p'; h.d2.set(0, -1, -0.1); h.pole.set(side === 'L' ? 0.16 : -0.16, -0.60, -0.90); h.grip = 'type'; }
export function handHang(h, side, pos) { h.pos.copy(pos); h.eff = 'wrist'; h.a1 = 'f'; h.d1.set(side === 'L' ? 0.05 : -0.05, -1, 0.15); h.a2 = 'p'; h.d2.set(side === 'L' ? -1 : 1, 0, 0); h.pole.set(side === 'L' ? 0.25 : -0.25, 0.1, -1); h.grip = 'loose'; }
function handGesture(h, pos, side, f, p, grip, pole) { h.pos.copy(pos); h.eff = 'wrist'; h.a1 = 'f'; h.d1.copy(f).normalize(); h.a2 = 'p'; h.d2.copy(p).normalize(); h.grip = grip; h.pole.copy(pole || new V3(side === 'L' ? 0.8 : -0.8, -0.6, -0.1)); }
// blend a hand towards a gesture pose by k (position and orientation)
function blendHand(h, k, pos, f, p, grip, eff, pole) {
  h.pos.lerp(pos, k); if (eff && k > 0.5) h.eff = eff;
  h.a1 = 'f'; h.d1.lerp(f, k).normalize(); h.a2 = 'p'; h.d2.lerp(p, k).normalize();
  if (pole) h.pole.lerp(pole, k);
  if (grip && k > 0.45) h.grip = grip;
}

// mouth/chin/eyes in the normalized head frame (head bone at rest ~ (0, 1.386, -0.025))
const HEADPTS = { mouth: [0, 0.02, 0.085], chin: [0, -0.008, 0.07], eyeL: [0.031, 0.062, 0.075], eyeR: [-0.031, 0.062, 0.075], earL: [0.072, 0.05, -0.0], earR: [-0.072, 0.05, -0.0], templeL: [0.07, 0.09, 0.03], forehead: [0, 0.115, 0.085], cheekL: [0.05, 0.03, 0.06] };
const hp = (c, k, dx = 0, dy = 0, dz = 0) => { const p = HEADPTS[k]; return c.head(p[0] + dx, p[1] + dy, p[2] + dz); };

// ---------------------------------------------------------------------------
// Clips. Each: { pen: 'need'|'free'|'aside'|'any' (aside: not in her hand and off the book), mug?:true, dur(rng,opts), run(c), end?(c) }
// run() writes targets into c.P, which already holds the base posture.
// ---------------------------------------------------------------------------
const CLIPS = {};
const def = (name, o) => { CLIPS[name] = { pen: 'any', ...o, meta: META[name] || { name, group: 'internal', layer: o.layer || 'body', interruptible: true, cooldown: 0 } }; };

// ----- internal: pen to and from the notebook -----
def('pen_take', { pen: 'free', dur: () => 0.95, run(c) {
  const rest = c.rig.penRest.pos, from = c.saved('from', () => c.P.R.pos.clone());
  if (c.t < 0.26) { handFlat(c.P.R, from.clone().lerp(rest.clone().add(new V3(-0.02, 0.035, -0.02)), c.w(0, 0.26, ease.io)), 'R'); c.P.R.grip = 'pinch'; c.P.penHeld = 0; }
  else { const tip = c.W.toWorld(c.W.cur); tip.y += 0.008; handPen(c.P.R, tip); c.P.penHeld = 1; } // the rig closes the fingers on it first
  c.P.gaze.copy(rest);
}, end(c) { c.perf.penInHand = c.P.penHeld > 0.5 || c.t >= c.dur; } });
def('pen_put', { pen: 'need', dur: () => 0.75, run(c) {
  const rest = c.rig.penRest.pos, from = c.saved('from', () => c.P.R.pos.clone());
  if (c.t < 0.5) { const p = from.clone().lerp(rest, c.w(0, 0.4, ease.io)); p.y += 0.02 * Math.sin(Math.PI * c.w(0, 0.4)); handPen(c.P.R, p); c.P.penHeld = 1 - c.w(0.16, 0.48); }
  else { handFlat(c.P.R, rest.clone().add(new V3(-0.02, 0.03, -0.03)), 'R'); c.P.R.grip = 'relaxed'; c.P.penHeld = 0; }
  c.P.gaze.copy(rest);
}, end(c) { c.perf.penInHand = !(c.P.penHeld < 0.5 || c.t >= c.dur); } });

// ----- write group -----
function writeRun(c, speed = 1) {
  c.perf.writeActive = !c.perf.writePause;
  c.W.speed = speed * c.r('spd', 0.85, 1.15) * c.perf.energyK;
  handPen(c.P.R, c.W.toWorld(c.W.cur)); c.P.R.hl = 0.028;
  c.P.gaze.copy(c.perf.penFix);
  // lean in over the page and bring the writing shoulder forward, so the elbow bends instead of reaching straight
  c.P.lean.x += 0.16 + c.r('lean', -0.02, 0.05) + (speed > 1 ? 0.05 : 0);
  c.P.shR.y += 0.14;
  c.P.head.z += c.r('roll', -0.06, 0.06);
  // left hand shifts on the page once in a while
  const lt = c.r('lt', 2, 5);
  const sh = c.ch('lshift', 0.5) ? c.env4(lt, lt + 0.5, lt + 0.9, lt + 1.4) : 0;
  c.P.L.pos.y += sh * 0.01; c.P.L.pos.z += sh * 0.012;
}
def('write', { pen: 'need', dur: (r, o) => (o.ms ? o.ms / 1000 : r.range(7, 19)), run: (c) => writeRun(c, 1) });
def('read_book', { pen: 'any', dur: (r, o) => (o.ms ? o.ms / 1000 : r.range(9, 18)), run(c) {
  // eyes run along the lines in small jumps; the head drifts slowly with them
  const W = c.W, lineDur = c.r('ld', 1.6, 2.4), n = Math.floor(c.t / lineDur), u = (c.t % lineDur) / lineDur;
  const line = (c.ri('l0', 0, 3) + n) % W.maxLines;
  const s = Math.floor(u * 6) / 6 * W.lineLen;
  const p = W.linePoint(s, line, 0); c.P.gaze.copy(p); c.P.headFollow = 0.62;
  c.P.lean.x += 0.04; c.P.head.y += (u - 0.5) * 0.05;
  if (c.perf.penInHand) { const rest = W.toWorld({ s: W.cur.s, t: W.cur.t + 0.02, h: 0.012 }); handPen(c.P.R, rest); }
  c.P.L.pos.add(new V3(0.0, 0, -0.01));
  if (n > 0 && u < 0.05 && c.ch('pg' + n, 0.0)) c.perf.wantPage = true;
} });
def('think_pen_chin', { pen: 'need', dur: (r) => r.range(2.6, 4.2), run(c) {
  // not a photo pose: a tired student propping her head. The free hand comes up, the knuckles take the jaw just
  // off-centre, the elbow stays down on the desk and the head sinks a little into it; the pen hand stays on the page,
  // the pen loose and tilted between the fingers, the cap ticking the paper once; the eyes stay on the problem
  const d = c.dur, P = c.P, L = P.L, R = P.R, k = c.env4(0, 0.75, d - 0.7, d, ease.reach, ease.sine);
  chinRest(c, k);
  const sink = c.env4(0.6, 1.4, d - 0.9, d - 0.4) * c.r('sink', 0.6, 1);
  L.pos.y += .009*sink; P.head.z -= 0.03 * sink * k; P.lean.z += 0.03 * k; // a little less than chin_rest's lean
  const W = c.W, tick = c.env4(1.3, 1.45, 1.5, 1.7) * c.r('tk', 0, 1);
  handPen(R, W.toWorld({ s: W.cur.s, t: W.cur.t + 0.004, h: 0.018 * k - 0.014 * tick })); R.hl = 0.08;
  const page = W.linePoint(Math.max(0, W.col - c.r('back', 0.01, 0.05)), W.line, 0);
  page.x += Math.sin(c.t * 0.9) * 0.012; P.gaze.copy(page); P.headFollow=mix(P.headFollow,.24,k);
  P.lid = Math.max(P.lid, 0.22 * k); c.perf.writeActive = false;
} });
def('erase', { pen: 'need', dur: () => 2.6, run(c) {
  const W = c.W; const line = W.line, s1 = Math.max(.067, W.col - .002), s0 = Math.max(0, s1 - c.r('len',.04,.067));
  const t = c.t; let p;
  if (t < 0.5) { const k = c.w(0, 0.5, ease.io); p = W.linePoint(mix(W.col, s0, k), line, 0.004 + 0.006 * Math.sin(Math.PI * k)); }
  else if (t < 1.9) { const ph = (t - 0.5) * c.r('hz', 6, 8); const k = (t - 0.5) / 1.4; const s = mix(s0, s1, k) + Math.sin(ph * TAU) * 0.004; p = W.linePoint(s, line, -0.0007); p.add(new V3(0, 0, Math.cos(ph * TAU * 0.5) * 0.0015)); }
  else { const k = c.w(1.9, 2.6, ease.io); p = W.linePoint(mix(s1, W.col, k), line, 0.002 + 0.008 * Math.sin(Math.PI * k)); }
  handPen(c.P.R, p); c.P.R.hl = 0.02; c.P.gaze.copy(p); c.P.lean.x += 0.05; c.P.head.x += 0.04;
} });
def('underline', { pen: 'need', dur: () => 2.1, run(c) {
  const W = c.W, line = W.line, s1 = W.col, t = c.t; let p;
  if (t < 0.55) { const k = c.w(0, 0.55, ease.io); p = W.linePoint(mix(s1, 0, k), line + 0.75, 0.008 * Math.sin(Math.PI * k) + 0.001 * (1 - k)); }
  else if (t < 1.25) { const k = c.w(0.55, 1.25, ease.sine); p = W.linePoint(mix(0, s1, k), line + 0.75 + k * 0.08, -0.0007); }
  else { const k = c.w(1.25, 2.1, ease.io); p = W.linePoint(s1, line, 0.001 + 0.006 * Math.sin(Math.PI * k)); }
  handPen(c.P.R, p); c.P.R.hl = 0.025; c.P.gaze.copy(p);
} });
def('click_pen', { pen: 'need', dur: () => 1.1, run(c) {
  const k = c.env4(0, 0.3, 0.8, 1.1, ease.reach, ease.io);
  const from = c.saved('from', () => c.P.R.pos.clone());
  handPen(c.P.R, from.clone().add(new V3(0.01, 0.05, -0.03).multiplyScalar(k)));
  c.P.R.d1.lerp(new V3(0.2, -0.3, 0.93), k).normalize();
  const press = (t0) => Math.max(0, 1 - Math.abs(c.t - t0) / 0.06);
  c.P.R.fingers = [0.5 * (press(0.42) + press(0.62)), 0, 0, 0, 0];
  c.emit(0.42, 'penclick', {}); c.emit(0.62, 'penclick', {});
}, end(c) { c.P.R.fingers = null; } });
// before a page goes over the pen leaves the book: it lies on the desk beside her right page, slanting the way she holds it,
// within reach of a bent arm (farther up the hand stops short of it) and clear of the corner she takes the page by
def('pen_aside', { pen: 'need', dur: () => 0.84, run(c) {
  const from = c.saved('from', () => c.P.R.pos.clone());
  c.at(0, () => { // (it is still in her fingers: only where it will lie changes)
    const nb = c.cfg.notebook, r = c.rig.penRest; c.perf.penAside = true;
    r.pos.copy(c.nbPt(-nb.w / 2 - 0.050, -0.044)); r.pos.y = c.cfg.desk.top + c.perf.penHome.pos.y - nb.top; r.q.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 2.50 + nb.rotY));
  });
  const rest = c.rig.penRest.pos;
  const h = c.P.R, k = c.w(0, 0.46, ease.io), p = from.clone().lerp(rest, k), open = c.w(0.54, 0.84, ease.io); p.y += 0.022 * Math.sin(Math.PI * k);
  handPen(h, p); c.P.penHeld = 1 - c.w(0.24, 0.52);
  if (c.t >= 0.54) { // the pen lies: the fingers open as the hand comes up off it, from where the hand really is (over a pen it is not quite where it is asked)
    const a = c.saved('off', () => { const b = c.rig.nb('rightHand'), q = b.getWorldQuaternion(new THREE.Quaternion()); return { pos: b.getWorldPosition(new V3()), f: new V3(-1, 0, 0).applyQuaternion(q), p: new V3(0, -1, 0).applyQuaternion(q) }; });
    handFlat(h, rest.clone().add(new V3(-0.02, 0.058, -0.03)), 'R'); const b = handAsWrist(c.rig, 'R', h);
    h.pos.copy(a.pos).lerp(b.pos, open); h.eff = 'wrist'; h.d1.copy(a.f).lerp(b.f, open).normalize(); h.d2.copy(a.p).lerp(b.p, open).normalize();
    h.grip = 'pen'; h.grip2 = 'relaxed'; h.gmix = open; h.straight = true;
  }
  c.P.lean.x += 0.22; c.P.lean.y -= 0.06; c.P.shR.y += 0.20; // she reaches over with the shoulder: a straight arm stops short of the pen
  c.P.gaze.copy(rest);
}, end(c) { c.perf.penInHand = !(c.P.penHeld < 0.5 || c.t >= c.dur); } });

// and back from there to where she writes: over the pen, then across the page, the hand turning in with the forearm
def('pen_back', { pen: 'free', dur: () => 1.4, run(c) {
  const h = c.P.R, rest = c.saved('rest', () => c.rig.penRest.pos.clone()), from = c.saved('from', () => h.pos.clone());
  if (c.t < 0.26) { handFlat(h, from.clone().lerp(rest.clone().add(new V3(-0.02, 0.035, -0.02)), c.w(0, 0.26, ease.io)), 'R'); h.grip = 'pinch'; c.P.penHeld = 0; }
  else {
    const tip = c.W.toWorld(c.W.cur), u = c.w(0.55, 1.3); tip.y += 0.008;
    handPen(h, tip.lerp(rest.clone().add(new V3(0.02, 0.02, 0.05)), 1 - u)); h.d1.x += 0.3 * (1 - c.w(0.6, 1.4)); h.hl = 0.012; c.P.penHeld = 1;
  }
  c.P.lean.x += 0.18; c.P.lean.y -= 0.03; c.P.shR.y += 0.16; c.P.gaze.copy(rest);
}, end(c) { c.perf.penInHand = c.P.penHeld > 0.5 || c.t >= c.dur; } });

// The page goes over between her finger and thumb (page.js holds the paper). dir +1: her right page over to the left, with
// her right hand; -1: back, with her left. Times are for a turn of FLIP seconds and scale with the clip's length.
const FLIP = 2.5;
const flipLeaf = curve([0.40, 0.62, 0.86, 1.04, 1.20, 1.36, 1.54, 1.76], [0, 1, 2, 3, 4, 5, 6, LEAF_END + 0.6]);
function flipPage(c, dir) {
  const q = FLIP / c.dur, t = c.t * q, w = (a, b, e = ease.sine) => e(clamp((t - a) / (b - a), 0, 1));
  const side = dir > 0 ? 'R' : 'L', m = dir > 0 ? 1 : -1, h = c.P[side], other = dir > 0 ? c.P.L : c.P.R, leaf = c.perf.leaf, nb = c.cfg.notebook;
  const k = flipLeaf(t), far = dir > 0 ? 0 : 0.13; // going back she takes it further over: her left hand comes into the hand cam's picture only past the fold
  leaf.turn = t >= 0.40 && t < 1.78 ? { dir, k, hold: w(0.44, 0.60) * (1 - w(1.12 + far, 1.24 + far)) } : null;
  const world = (x, y, z) => { const cs = Math.cos(nb.rotY), sn = Math.sin(nb.rotY); return new V3(x * cs + z * sn, y, -x * sn + z * cs); }; // book frame direction -> world
  // the pinching hand: reaching down from above, fingers away from her and turning in as the arm crosses; it rolls with the paper
  const E = leaf.holdAt(Math.min(k, dir > 0 ? 3.7 : 4.5), dir), cross = clamp(0.5 + dir * E.x / (2 * 0.2), 0, 1); // 0 at the outer edge, 0.5 at the spine
  const roll = clamp((90 - E.angle * 57.3) * (k < 1 ? 0.25 + 0.75 * k : 1), -40, 24) / 57.3;
  const f = world(m * (0.10 + 1.3 * cross), -0.22 + 1.1 * cross, 0.97).normalize(), p = new V3(0, -1, 0).applyAxisAngle(f, -m * roll);
  // (the wrist goes where the hand as it now stands needs it: the forearm does not always let it roll as far as asked)
  const hand = c.rig.nb(side === 'R' ? 'rightHand' : 'leftHand').getWorldQuaternion(new THREE.Quaternion());
  const at = (x, y, z) => c.nbPt(x, z, y).sub(new V3(PINCH.x * m, PINCH.y, PINCH.z).applyQuaternion(hand));
  const pinch = { pos: at(E.x, E.y + 0.013 * (1 - Math.min(1, k)) + 0.032 * w(1.13 + far, 1.28 + far), E.z), f, p };
  // she lets go past the middle and stays above the leaf while it falls; then flat, once along the fold to press it down
  const base = handAsWrist(c.rig, side, h), flat = { ...h, pos: new V3(), d1: new V3(), d2: new V3(), pole: new V3() };
  const rub = w(1.74, 2.06), high = 0.027 + 0.098 * (1 - w(1.46, 1.74)) + 0.02 * w(2.02, 2.2);
  handFlat(flat, c.nbPt(dir * (0.030 - 0.080 * rub), -0.066 - 0.012 * rub, high), side, -1.1 + 0.1 * rub);
  const stroke = handAsWrist(c.rig, side, flat);
  // from where the hand was, to the paper, over, down flat, home
  const go = w(0, 0.44, ease.io), off = w(1.22 + far, 1.60 + far * 0.7, ease.sine), home = w(1.98, FLIP, ease.io), P = base.pos.clone(), F = base.f.clone(), D = base.p.clone();
  const to = (g, u) => { P.lerp(g.pos, u); F.lerp(g.f, u).normalize(); D.lerp(g.p, u).normalize(); };
  to(pinch, go); to(stroke, off); to(base, home);
  P.y += 0.035 * Math.sin(Math.PI * go) + 0.018 * Math.sin(Math.PI * home);
  if (home < 1) {
    h.pos.copy(P); h.eff = 'wrist'; h.straight = true; h.a1 = 'f'; h.d1.copy(F); h.a2 = 'p'; h.d2.copy(D); h.hl = 0.012 / Math.max(1, q);
    h.pole.lerp(new V3(-0.52 * m, -0.62, -0.5), go * (1 - home));
    const shut = w(0.42, 0.58) * (1 - w(1.13 + far, 1.27 + far)), pin = w(0.05, 0.36) * (1 - w(1.24 + far, 1.52 + far));
    h.fingers = null; h.grip = off > 0 ? 'flat' : 'relaxed';
    if (home > 0) { h.grip2 = 'relaxed'; h.gmix = home; }
    if (pin >= 1) { h.grip = 'page_open'; h.grip2 = 'page'; h.gmix = shut; }
    else if (pin > 0) { h.grip2 = 'page_open'; h.gmix = pin; }
    c.P.hl.finger = 0.035;
  }
  // the other hand draws back off the paper for as long as the leaf is in the air
  const clear = w(0.05, 0.48, ease.io) * (1 - w(1.68, 2.16, ease.io));
  other.pos.lerp(c.nbPt(dir * 0.262, -0.165, 0.052), clear); other.pos.y += 0.02 * Math.sin(Math.PI * clear); other.d1.lerp(new V3(0.06 * dir, -0.10, 0.95), clear).normalize();
  const over = w(0.62, 1.20) * (1 - w(1.80, 2.4));
  c.P.lean.y += dir * 0.27 * over; c.P.lean.x += 0.10 * w(0.1, 0.6) * (1 - w(1.6, FLIP)); c.P.lean.z -= dir * 0.02 * over;
  c.P.gaze.copy(t < 0.62 ? c.nbPt(-dir * 0.18, HOLD.z, 0.01) : t < 1.5 ? c.nbPt(E.x * 0.7, -0.05, E.y * 0.6) : c.nbPt(-0.06, -0.05, 0));
  c.emit(0.40 / q, 'pagelift', { dir }); // (the frame the leaf appears: what is on it has to be there)
  c.emit(1.14 / q, 'page', { dir }); c.emit(1.76 / q, 'pageland', { dir });
}
const flipDur = (d) => (r, o) => d / (o?.pace || 1); // opts.pace: how much quicker (leafing through several pages)
def('page_turn', { pen: 'aside', dur: () => FLIP, run: (c) => flipPage(c, 1), end(c) { if (c.completed !== false) c.W.newPage(); } });
def('page_back', { pen: 'aside', dur: () => FLIP, run: (c) => flipPage(c, -1) });
// the notebook under the hand cam: quicker turns (the diary goes back page after page), and her pen scratching lines out
def('page_back_q', { pen: 'aside', fixedDuration: true, dur: flipDur(1.9), run: (c) => flipPage(c, -1) });
def('page_turn_q', { pen: 'aside', fixedDuration: true, dur: flipDur(1.9), run: (c) => flipPage(c, 1), end(c) { if (c.completed !== false) c.W.newPage(); } });
// opts.path: [[a, b], ...] world points, one pair per line, left to right as she reads; opts.onK(i, k) as the scratch goes
def('nb_cross', { pen: 'need', dur: (r, o) => 0.3 + (o?.path?.length || 2) * 0.6, run(c) {
  const path = c.opts.path?.length?c.opts.path:[
    [c.nbPt(-.15,-.12),c.nbPt(-.045,-.042)],
    [c.nbPt(-.15,-.042),c.nbPt(-.045,-.12)]
  ];
  const P = c.P, per = 0.6, t = c.t - 0.3, from = c.saved('from', () => P.R.pos.clone());
  if (t < 0) { const k = c.w(0, 0.3, ease.reach); handPen(P.R, from.clone().lerp(path[0][0].clone().add(new V3(0, 0.006, 0)), k)); P.penHeld = 1; P.gaze.copy(path[0][0]); return; }
  const i = Math.min(path.length - 1, Math.floor(t / per)), u = clamp((t - i * per) / per, 0, 1), [a, b] = path[i];
  let p;
  if (u < 0.82) { const k = u / 0.82; p = a.clone().lerp(b, k); p.y -= 0.0007; p.z += Math.sin(k * Math.PI * 7) * 0.0016; c.opts.onK?.(i, k); }
  else { const nx = path[i + 1]?.[0] || b; p = b.clone().lerp(nx, (u - 0.82) / 0.18); p.y += 0.007; c.opts.onK?.(i, 1); }
  handPen(P.R, p); P.penHeld = 1; P.gaze.copy(p); P.headFollow = 0.5; P.lean.x += 0.03;
  c.emit(0.3, 'scratch', {});
} });
def('cap_pen', { pen: 'need', dur: () => 2.6, run(c) {
  const t = c.t, mid = c.nbPt(0.02, -0.12, 0.07);
  const k = c.env4(0, 0.7, 1.6, 2.1, ease.reach, ease.io);
  const fromR = c.saved('fr', () => c.P.R.pos.clone());
  if (t < 2.0) {
    handPen(c.P.R, fromR.clone().lerp(mid, k)); c.P.R.d1.lerp(new V3(0.85, -0.25, 0.45), k).normalize();
    const cap = c.rig.effectorWorld('R', 'cap');
    const lk = c.env4(0.4, 0.9, 1.5, 1.9);
    c.P.L.pos.lerp(cap, lk); c.P.L.eff = 'tip'; c.P.L.grip = lk > 0.5 ? 'pinch' : 'relaxed'; c.P.L.d1.lerp(new V3(-0.8, 0, 0.5), lk).normalize(); c.P.L.d2.lerp(new V3(0, -0.2, -1), lk).normalize();
    c.P.penHeld = 1;
  } else {
    const k2 = c.w(2.0, 2.4); const rest = c.rig.penRest.pos;
    handFlat(c.P.R, mid.clone().lerp(rest.clone().add(new V3(-0.02, 0.03, -0.03)), k2), 'R'); c.P.R.grip = 'relaxed'; c.P.penHeld = 1 - k2;
  }
  c.P.gaze.copy(mid);
}, end(c) { c.perf.penInHand = c.P.penHeld > 0.5; } });
def('tick_todo', { pen: 'need', dur: () => 2.4, run(c) {
  // the sticky note with today's goals sits at the bottom-right of the desk, just out of frame
  const spot=new V3(.28,c.cfg.desk.top+.017,.422);
  const away=c.env4(0,.39,1.85,2.4);
  c.P.L.pos.lerp(new V3(.223,c.cfg.desk.top+.035,.104),away);c.P.L.d1.set(.16,-.08,.984);
  c.P.hip.x+=.082*away;c.P.lean.y+=.32*away;c.P.lean.x+=.23*away;
  const k = c.env4(0, 0.8, 1.6, 2.4, ease.reach, ease.io), t = c.t;
  const from = c.saved('from', () => c.P.R.pos.clone());
  const p = from.clone().lerp(spot, k);
  if (t > 0.8 && t < 1.4) { const u = (t - 0.8) / 0.6; const a = u < 0.35 ? u / 0.35 : 1; const b = u < 0.35 ? 0 : (u - 0.35) / 0.65; p.add(new V3(-0.004 * a - 0.012 * b, (u > 0.05 && u < 0.95) ? -0.016 : 0, 0.004 * a - 0.01 * b)); }
  handPen(c.P.R, p); c.P.R.hl = 0.04;
  c.P.lean.y += 0.12 * k; c.P.lean.z -= 0.04 * k; c.P.lean.x += 0.05 * k;
  c.P.gaze.copy(spot); c.P.headFollow = 0.6;
  c.emit(1.05, 'tick', {});
} });
def('doodle_small', { pen: 'need', dur: (r) => r.range(4.5, 6), run(c) {
  const u=c.w(.6,c.dur-1.33,ease.lin),angle=u*TAU*2;
  const kMove=c.env4(0,.59,c.dur-1.31,c.dur-.45);
  const point=c.nbPt(-.151+.018*Math.cos(angle),-.084+.018*Math.sin(angle),-.0007);
  c.P.R.pos.lerp(point,kMove); c.P.R.hl=.013;
  c.P.R.pos.y+=.019*Math.sin(Math.PI*kMove);
  c.P.gaze.copy(point);c.perf.writeActive=false;
  const k = c.env4(c.dur - 1.6, c.dur - 1.2, c.dur - 0.5, c.dur);
  c.P.head.z += 0.14 * k; c.P.lean.x -= 0.04 * k; c.P.expr.happy = Math.max(c.P.expr.happy, 0.12 * k);
}, end(c) { c.W.mode = 'write'; c.W.queue.length = 0; c.W.seg = null; } });
def('write_card', { pen:'need', dur:r=>r.range(5,6),run(c){
  c.saved('card',()=>{
  const card=c.rig.card;
  card.userData.clear();
  card.position.copy(c.nbPt(-.102,-.084,.002));
  card.rotation.y=c.cfg.notebook.rotY;
  card.visible=true;
  return card;
  });
  const d = c.dur;
  if(c.t<d-1.6){
    const f=c.w(.35,d-1.61,ease.lin);
    const letter=9*f, phase=letter%1;
    const point=c.nbPt(-.045-.106*f,-.083+.006*Math.sin(phase*4*Math.PI),phase>.84 ? .008 : .002);
    handPen(c.P.R,point);c.P.R.hl=.011;c.P.lean.x+=.17;
    c.P.L.pos.lerp(c.nbPt(.021,-.117,.022),c.env4(.1,.5,d-2.1,d-1.6));
    c.P.gaze.copy(point);c.perf.writeActive=false;
  }
  else {
    const k = c.env4(d - 1.6, d - 1.2, d - 0.5, d);
    const p = c.W.toWorld({ ...c.W.cur, h: 0.02 }); handPen(c.P.R, p);
    c.P.lean.x+=.34*k; c.P.head.x+=.12*k; c.perf.mouthShape='ou'; c.perf.mouthW=.75*k;
    c.P.gaze.copy(c.W.toWorld({ s: c.W.cur.s - 0.02, t: c.W.cur.t, h: 0 }));
    if (k > 0.6) c.perf.emitThrottled('blow', { ink: true }, 1);
  }
},end(c){c.W.mode='write';c.rig.card.visible=false;} });

// ----- drink group -----
// ----- the second cup (S3 hot cocoa): her left hand brings it up from beside her chair, over her edge of the desk, sets
// it down on the empty side and pushes it over to where a deskmate would sit. The cup rides on the solved hand.
function cupOriL(h) { h.a1 = 't'; h.d1.set(0, 1, 0); h.a2 = 'p'; h.d2.set(-0.55, 0, 0.83); h.pole.set(0.42, -0.76, -0.48); }

// she drinks from the second cup (the one she pushed over to your side): her left hand, and once it is up, her eyes on you.
// stage.play('sip', {cup: 'cup2'}) comes here. The cup rides the hand as solved the frame before, tilting with it.
function cupTiltL(h, tl) { h.a1 = 't'; h.d1.set(0, Math.cos(tl), -Math.sin(tl)); h.a2 = 'p'; h.d2.set(-0.95, 0, 0.3); h.pole.set(0.38, -0.82, -0.42); }
def('cup2_sip', { pen: 'any', dur: () => 4.72, run(c) {
  const P = c.P, L = P.L, t = c.t, d = c.dur, cup = c.rig.cup2; if (!cup || !cup.visible) return;
  const top = c.cfg.desk.top, hh = c.cfg.mug.h * 0.5, up = new V3(0, hh, 0), hb = c.rig.nb('leftHand');
  const B = c.saved('B', () => new V3(cup.position.x, top, cup.position.z)), rest = B.clone().add(up);
  const from = c.saved('from', () => { hb.updateWorldMatrix(true, false); return hb.localToWorld(c.rig._effLocal('L', 'mugL', new V3())); });
  const mouth=c.head(0,.009,.100);
  const drink=mouth.clone().add(new V3(0,-.033,.055));
  const hold=mouth.clone().add(new V3(.027,-.10,.14));
  const tGrab=1.05,tLift=2.05,tDown=d-1.75,tRel=d-.85,tilt=.26;
  let held = false; L.eff = 'mugL';
  if (t < tGrab) { const k = c.w(0, tGrab, ease.reach); L.pos.lerpVectors(from, rest, k); cupOriL(L); L.grip = k > 0.75 ? 'mug' : 'relaxed'; }
  else if (t < tLift) { held = t > tGrab + 0.08; const k = c.w(tGrab + 0.1, tLift, ease.io); L.pos.lerpVectors(rest, drink, k); cupTiltL(L, tilt * k); L.grip = 'mug'; }
  else if (t < tDown) {
    held = true; const u = (t - tLift) / (tDown - tLift);
    L.pos.copy(u < 0.7 ? drink : drink.clone().lerp(hold, c.w(tLift + (tDown - tLift) * 0.7, tDown, ease.io))); cupTiltL(L, u < 0.7 ? tilt + 0.15 * ease.sine(u / 0.7) : 0.25); L.grip = 'mug';
    c.emit(tLift + (tDown - tLift) * 0.35, 'sip', { cup: 'cup2' });
  } else if (t < tRel) { held = true; const k = c.w(tDown, tRel, ease.io); L.pos.lerpVectors(hold, rest, k); cupTiltL(L, 0.25 * (1 - k)); L.grip = 'mug'; }
  else { const k = c.w(tRel, d, ease.io); L.pos.lerpVectors(rest, from, k); cupOriL(L); L.grip = 'relaxed'; }
  if (held) { // on the hand as solved last frame (its tilt too, from the moment it was taken)
    hb.updateWorldMatrix(true, false);
    const q=new Q().setFromAxisAngle(new V3(1,0,0),-.22*c.env4(1.86,2.24,2.54,2.87));
    const ctr=L.pos.clone();
    cup.quaternion.copy(q); cup.position.copy(ctr.sub(up.clone().applyQuaternion(q))); if (cup.position.y < top) cup.position.y = top;
  } else { cup.position.copy(B); cup.quaternion.identity(); }
  if (cup.userData.shadow) cup.userData.shadow.visible = !held || cup.position.y < top + 0.004;
  c.emit(tGrab + 0.08, 'cuppick', { cup: 'cup2' }); c.emit(tRel, 'cupdown2', { cup: 'cup2' });
  const reach = c.env4(0.2, 0.9, d - 1.2, d - 0.3);
  P.lean.x += 0.05 * reach; P.lean.y += 0.08 * reach; P.shL.y += 0.03 * reach;
  if (t < tGrab + 0.5) { P.gaze.copy(rest); P.headFollow = 0.5; } else { P.gaze.copy(c.env.camPos()); P.headFollow = 0.4; P.blink = t > tDown; }
}, end(c) { const cup = c.rig.cup2; if (cup && cup.visible) { cup.position.y = c.cfg.desk.top; cup.quaternion.identity(); if (cup.userData.shadow) cup.userData.shadow.visible = true; } } });

function grabOri(h) { h.a1 = 't'; h.d1.set(0, 1, 0); h.a2 = 'p'; h.d2.set(0.55, 0, 0.83); h.pole.set(-0.40, -0.78, -0.46); }
// her hand goes round behind the mug, never over the cocoa
function round(pos, k) { const s = Math.sin(Math.PI * k); pos.x -= 0.05 * s; pos.y += 0.02 * s; pos.z -= 0.1 * s; }
function sipLike(c, kind) {
  const d = c.dur, t = c.t, P = c.P, R = P.R;
  const rest = c.rig.mugRest.pos.clone().add(new V3(0, c.cfg.mug.h * 0.5, 0));
  const from = c.saved('from', () => R.pos.clone());
  const tGrab = 0.85, tLift = 1.75, tDown = d - 1.55, tRel = d - 0.7;
  const mouth = hp(c, 'mouth');
  const tilt = kind === 'blow' ? 0.25 : kind === 'check' ? 0.65 : 0.55;
  const hold = mouth.clone().add(new V3(0.005, -0.055, 0.06));
  const blowPt = mouth.clone().add(new V3(0.01, -0.07, 0.09));
  // never (horror): the mug stops a hand's width short of her mouth and she drinks anyway
  const drink = kind === 'check' ? mouth.clone().add(new V3(0.0, -0.12, 0.12)) : kind === 'never' ? mouth.clone().add(new V3(0.004, -0.085, 0.14)) : mouth.clone().add(new V3(0.004, -0.03, 0.05));
  if (kind === 'never') hold.add(new V3(0, -0.035, 0.07));
  R.eff = 'mug'; R.grip = 'mug';
  if (t < tGrab) { const k = c.w(0.14, tGrab, ease.reach); R.pos.lerpVectors(from, rest, k); round(R.pos, k); grabOri(R); R.grip = k > 0.75 ? 'mug' : 'relaxed'; P.mugHeld = 0; }
  else if (t < tLift) {
    const k = c.w(tGrab + 0.12, tLift, ease.io); P.mugHeld = c.w(tGrab, tGrab + 0.12);
    const target = kind === 'blow' ? blowPt : drink;
    R.pos.lerpVectors(rest, target, k); R.pos.y += 0.042*Math.sin(Math.PI*k); grabOri(R);
    R.d1.set(0, Math.cos(tilt * k), -Math.sin(tilt * k)); R.d2.lerp(new V3(0.95, 0, 0.3), k).normalize(); R.pole.lerp(new V3(-0.38, -0.82, -0.42), k);
  } else if (t < tDown) {
    P.mugHeld = 1;
    const u = (t - tLift) / (tDown - tLift);
    let target = drink, tl = tilt;
    if (kind === 'blow') {
      const draw = c.w(tLift + 0.52*(tDown-tLift), tLift + 0.74*(tDown-tLift), ease.io);
      target = blowPt.clone().lerp(drink, draw); tl = mix(0.25, 0.5, draw);
      const blow = u < 0.65 ? Math.max(0, Math.sin(u / 0.65 * Math.PI * 2)) : 0;
      c.perf.mouthShape = blow > 0.2 ? 'ou' : null; c.perf.mouthW = blow * 0.45;
      if (blow > 0.6) c.perf.emitThrottled('blow', {}, 0.6);
      c.emit(tLift + (tDown - tLift) * 0.8, 'sip', {});
    } else if (kind === 'check') {
      tl = tilt; P.head.x += 0.12; c.perf.mouthShape = 'ou'; c.perf.mouthW = 0.2 * Math.sin(Math.PI * u);
    } else { tl = tilt + 0.12 * Math.sin(Math.PI * u); c.emit(tLift + (tDown - tLift) * 0.35, 'sip', {}); }
    if (kind === 'never') { c.at(tLift + (tDown - tLift) * 0.3, () => c.perf.emit('motion', { kind: 'sip_never', phase: 'sip', music: { kind: 'crackle', sec: Math.max(2, (tDown - tLift) * 0.7) } })); P.fixate = 'lock'; }
    const away = c.w(tDown - 0.46, tDown, ease.io);
    target = target.clone().lerp(hold, away);
    tl = mix(tl, 0.18, away);
    R.pos.copy(target); grabOri(R); R.d1.set(0, Math.cos(tl), -Math.sin(tl)); R.d2.set(0.95, 0, 0.3); R.pole.set(-0.38, -0.82, -0.42); R.hl = 0.14;
    if (kind === 'sip' || kind === 'never') P.head.x -= 0.05 * ease.sine(Math.min(1, u * 3));
    if (kind === 'read') P.head.x += 0.04;
    if (kind === 'blow') P.head.x += 0.06;
    P.lid = kind === 'sip' || kind === 'never' ? 0.45 * c.env4(tLift + 0.2, tLift + 0.5, tDown - 0.5, tDown - 0.2) : kind === 'read' ? 0.3 : 0.12;
  } else if (t < tRel) { const k = c.w(tDown, tRel, ease.io); R.pos.lerpVectors(hold, rest, k);
    R.pos.y += 0.055 * Math.sin(Math.PI*k);
    grabOri(R);
    R.d1.set(0, Math.cos(0.18*(1-k)), -Math.sin(0.18*(1-k)));
    R.d2.lerp(new V3(0.95, 0, 0.3), 1-k).normalize();
    P.mugHeld = 1; }
  else { const k = c.w(tRel, d, ease.sine); P.mugHeld = 1 - c.w(tRel, tRel + 0.1); R.pos.lerpVectors(rest, rest.clone().add(new V3(-0.03, 0.05, -0.13)), k); grabOri(R); R.grip = 'relaxed'; }
  // the forearm comes up from below: the hand tips up on the mug with it, the wrist stays in line
  P.mugTip = 0.5 * c.env4(tGrab + 0.12, tLift, tDown, tRel, ease.io, ease.io);
  R.d1.applyAxisAngle(R.d2.normalize(), -P.mugTip);
  const reachK = c.env4(0.2, tGrab, tGrab + 0.3, tLift) + c.env4(tDown, tRel - 0.1, tRel, d);
  P.hip.x -= 0.032 * reachK; P.lean.z += 0.09 * reachK; P.lean.x += 0.06 * reachK; P.lean.y -= 0.12 * reachK; P.shR.y += 0.07 * reachK;
  // read: the eyes stay on her left page, line by line, while she drinks
  const scan = kind === 'read' ? c.nbPt(0.04 + (Math.floor((t % 1.6) / 1.6 * 5) / 5) * 0.12, -0.05 - Math.floor(t / 1.6) * 0.009, 0) : null;
  P.gaze.copy(scan && t > tGrab * 0.6 ? scan : t < tLift || t > tDown - 0.28 ? rest : (kind === 'sip' || kind === 'never' ? c.env.points.monitor : c.rig.mug.position.clone().add(new V3(0, 0.1, 0))));
  P.headFollow = scan ? 0.8 : 0.9; P.hl.gazeHead = 0.08; P.hl.head = 0.1;
  if (P.gaze.equals(rest)) P.head.x -= 0.26;   // 看桌上的杯子：头转过去，低头留一点给眼睛，脸不埋进头发里
}
// A single small mouthful. The rim is the contact point, not the centre of
// the cup. The measured lower lip is 9 mm above the head joint on this VRM.
def('sip', { pen:'free', mug:true, fixedDuration:true, dur:()=>4.78, run:shortSip,
  end(c){c.rig._allowNearFaceFlex=false;} });
export function shortSip(c,never=false) {
  const {P,rig,cfg,t}=c, R=P.R;
  const rest=rig.mugRest.pos;
  const reach=c.env4(0.18,0.92,3.9,4.61,ease.io,ease.io);
  const hold=c.env4(0.92,1.06,3.77,3.9);
  const lift=c.env4(1.06,1.96,2.94,3.77,ease.io,ease.io);
  const sip=c.env4(1.85,2.22,2.72,3.03,ease.io,ease.io);
  const tip=c.env4(2.10,2.53,2.63,2.95,ease.io,ease.io);
  const theta=never?0:0.07*sip+0.27*tip;
  const tilt=new Q().setFromAxisAngle(new V3(1,0,0),-theta);
  const axis=new V3(0,1,0).applyQuaternion(tilt);
  const lipOffset=new V3(0,0,cfg.mug.r+0.0015).applyQuaternion(tilt);
  const lip=c.head(0,0.009,0.100);
  const base=lip.clone().add(lipOffset).addScaledVector(axis,-cfg.mug.h);
  base.y-=0.089*(1-sip); base.z+=0.078*(1-sip);
  base.x-=0.045*(1-sip);
  if(never){base.z+=.125; base.y-=.045;}
  base.lerp(rest,1-lift);
  base.y+=0.054*Math.sin(Math.PI*lift);
  const yaw=(Math.PI-cfg.mug.handleYaw+0.62)*lift;
  const orientation=tilt.clone().multiply(new Q().setFromAxisAngle(new V3(0,1,0),yaw));
  P.cupPath={base,orientation,lip,contact:sip*lift};
  P.mugHeld=hold;
  const handFrame=tilt.clone().multiply(new Q().setFromAxisAngle(new V3(0,1,0),yaw+cfg.mug.handleYaw-Math.PI));
  // the forearm comes up from below: the hand tips up on the cup with it, or the wrist has to fold sideways
  const tip2=new Q().setFromAxisAngle(new V3(1,0,0),-0.5*lift);
  const grasp=new V3(-0.089,0,-0.045+0.009*lift).applyQuaternion(tip2).add(new V3(0,0.050-0.023*lift,0)).applyQuaternion(handFrame).add(base);
  const origin=c.saved('origin',()=>rig.wristFor('R',R));
  // from the way her hand really lies: thumb up is a quarter turn of the forearm away, never a turn of the wrist
  const turn=c.saved('turn',()=>rig.nb('rightHand').getWorldQuaternion(new Q()));
  const held=handFrame.clone().multiply(tip2).multiply(new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(0,0,-1),new V3(-1,0,0),new V3(0,1,0))));
  const way=turn.clone().slerp(held,reach).premultiply(new Q().setFromAxisAngle(new V3(0,1,0),0.25*Math.sin(Math.PI*reach)));
  R.eff='wrist'; R.a1='t'; R.a2='p';
  R.pos.lerpVectors(origin,grasp,reach);
  R.pos.y+=0.087*Math.sin(Math.PI*reach);
  R.pos.z-=0.095*Math.sin(Math.PI*reach);
  R.d1.set(0,0,1).applyQuaternion(way); R.d2.set(0,-1,0).applyQuaternion(way);
  R.pole.set(-0.69-0.35*lift,-0.83+0.31*lift,-0.25);
  R.grip='rest';R.grip2='mug';R.gmix=hold;
  R.hl=0.012;
  rig._allowNearFaceFlex=true;
  const settle=c.env4(0,0.64,3.78,4.65);
  P.L.pos.lerp(c.nbPt(0.11,-0.137,0.023),settle);
  P.L.d1.lerp(new V3(-0.64,-0.06,0.76),settle).normalize();
  P.L.pole.set(0.64,-0.56,-0.71);
  P.L.grip='rest'; P.shL.x-=0.08*settle;
  P.lean.y-=0.19*(reach-lift);
  P.lean.z+=0.055*(reach-lift);
  P.lean.x+=0.12*(reach-lift);
  P.shR.y+=0.17*(reach-lift);
  P.hip.x-=0.074*(reach-lift);
  P.hl.body=0.095;
  P.gaze.copy(rest).lerp(c.look('camera'),c.env4(1.02,1.78,2.81,3.26));
  P.headFollow=0.88; P.head.x-=0.26*(1-c.env4(1.02,1.78,2.81,3.26));
  P.head.x-=0.145*tip;
  P.hl.head=0.075;P.hl.gazeHead=0.11;
  P.lid=0.10+0.35*sip;
  if(never){
    P.gaze.copy(c.look('camera'));P.fixate='lock';P.blink=false;P.eyesWide=true;
    P.lid=0;P.head.x=.11*lift-.10*tip;
    P.hip.y+=.012*c.env4(2.24,2.44,2.48,2.7);
  }else c.emit(2.41,'sip',{});
}
def('blow_cocoa', { pen: 'free', mug: true, dur: (r) => r.range(5.2, 6.2), run: (c) => sipLike(c, 'blow') });
def('check_cup', { pen: 'free', mug: true, dur: (r) => r.range(3.0, 3.6), run: (c) => sipLike(c, 'check') });
def('sip_read', { pen: 'free', mug: true, dur: (r) => r.range(4.8, 6.0), run: (c) => sipLike(c, 'read') });
def('sip_never', { pen: 'free', mug: true, fixedDuration:true, dur:()=>4.78, run:c=>shortSip(c,true), end(c){c.rig._allowNearFaceFlex=false;} });
def('hold_mug', { pen: 'free', mug: true, dur: (r, o) => (o.ms ? o.ms / 1000 : r.range(6.5, 9.5)), run(c) {
  const d = c.dur, t = c.t, P = c.P;
  const rest = c.rig.mugRest.pos.clone().add(new V3(0, c.cfg.mug.h * 0.5, 0));
  const from = c.saved('from', () => P.R.pos.clone());
  const hold=new V3(-.025,1.155,.295);
  P.R.eff = 'mug'; P.R.grip = 'mug';
  if (t < 0.85) { const k = c.w(0, 0.85, ease.reach); P.R.pos.lerpVectors(from, rest, k); round(P.R.pos, k); grabOri(P.R); P.mugHeld = 0; }
  else if (t < d - 1.4) {
    P.mugHeld = c.w(0.85, 0.97); const k = c.w(0.95, 1.9, ease.io); P.R.pos.lerpVectors(rest, hold, k); grabOri(P.R); P.R.d2.lerp(new V3(0.9, 0, 0.4), k).normalize();
    const mugC = c.rig.mug.localToWorld(new V3(0, c.cfg.mug.h * 0.5, 0));
    const lk = c.env4(1.4, 2.2, d - 1.9, d - 1.4);
    P.L.pos.lerp(mugC.clone().add(new V3(0.075, 0, -0.01)), lk); P.L.eff = 'palm'; P.L.a1 = 'f'; P.L.d1.lerp(new V3(-0.3, 0.3, 0.9), lk).normalize(); P.L.a2 = 'p'; P.L.d2.lerp(new V3(-1, 0, 0), lk).normalize(); P.L.grip = lk > 0.5 ? 'mug' : 'flat'; P.L.pole.lerp(new V3(0.8, -0.5, 0), lk);
    P.lean.x -= 0.05 * k; P.head.x += 0.05 * k;
    c.emit(d * 0.55, 'sip', {});
  } else if (t < d - 0.6) { P.mugHeld = 1; P.R.pos.lerpVectors(hold, rest, c.w(d - 1.4, d - 0.6, ease.io)); grabOri(P.R); }
  else { P.mugHeld = 1 - c.w(d - 0.6, d - 0.5); P.R.pos.lerpVectors(rest, rest.clone().add(new V3(-0.03, 0.05, -0.13)), c.w(d - 0.6, d)); grabOri(P.R); P.R.grip = 'relaxed'; }
  P.gaze.copy(t > 2 && t < d - 2 ? c.rig.mug.position.clone().add(new V3(0,.065,0)) : rest);
  if (P.gaze.equals(rest)) P.head.x -= 0.26;
  P.headFollow = 0.9; P.hl.gazeHead = 0.08; P.hl.head = 0.1; P.expr.relaxed = 0.2 * c.env4(1.5, 2.5, d - 2, d - 1);
} });

// ----- body group -----
def('stretch', { pen: 'free', dur: (r) => r.range(4.4, 5.4), run(c) {
  c.rig._allowWideSeatedArm = true;
  const d = c.dur, P = c.P;
  const prep = c.env4(0, 0.32, 0.42, 0.94);
  const up = c.env4(0.38, 1.78, d-2.14, d-0.35, ease.io, ease.io);
  for (const [h, sign] of [[P.R,-1],[P.L,1]]) {
    const delay = sign > 0 ? 0 : 0.12;
    const k = c.env4(0.32+delay, 1.61+delay, d-2+delay, d-0.28+delay, ease.io, ease.io);
    const arc = Math.sin(Math.PI*k);
    const from = c.saved('arm'+sign,()=>h.pos.clone());
    h.pos.lerpVectors(from,new V3(sign*0.116,1.79,0.025),k);
    h.pos.x += sign*0.26*arc;
    h.pos.z += 0.12*arc;
    h.eff='palm'; h.a1='f'; h.a2='p';
    h.d1.lerp(new V3(-sign*0.22,0.95,0.18),k).normalize();
    h.d2.lerp(new V3(-sign*0.42,0.08,0.9),k).normalize();
    h.pole.lerp(new V3(sign*0.84,0.04,-0.36),k);
    h.d2.lerp(new V3(-sign,0,.08),arc*.85).normalize();
    h.d1.lerp(new V3(0,.22,.97),arc*.68).normalize();
    h.hl=.06;
    h.grip='relaxed'; h.grip2='flat'; h.gmix=k;
  }
  P.lean.x += 0.065*prep-0.24*up;
  P.hip.z -= 0.026*up;
  P.head.x -= 0.13*up;
  P.shL.x += 0.14*up; P.shR.x += 0.14*up;
  P.lid = 0.85 * c.env4(1.0, 1.4, 2.5, 3.0); P.mouth = 0.18 * c.env4(1.1, 1.6, 2.4, 2.9);
  P.gaze.lerp(new V3(0,1.9,1.2),c.env4(0.04,0.48,d-1.55,d-0.38));
  P.headFollow = 0.4; P.breath = 1+0.6*up;
  c.emit(0.9, 'chair', { kind: 'lean_back' }); c.emit(1.7, 'stretch', {});
} });
def('neck_stretch', { dur: (r) => r.range(3.4, 4.2), run(c) {
  const d = c.dur, P = c.P, s = c.ch('dir', 0.5) ? 1 : -1;
  const a = c.env4(0.2, 0.9, 1.4, 1.9, ease.io, ease.io), b = c.env4(1.8, 2.5, d - 0.9, d - 0.3, ease.io, ease.io);
  P.head.z += 0.4 * (a * s - b * s); P.head.x -= 0.06 * (a + b); P.lid = 0.45 * Math.max(a, b);
  P.shL.x += 0.05 * (s > 0 ? b : a); P.shR.x += 0.05 * (s > 0 ? a : b);
  P.headFollow = 0.3; P.gaze.y += 0.05;
} });
def('rub_eyes', { pen: 'free', dur: (r) => r.range(2.8, 3.6), run(c) {
  const d = c.dur, P = c.P;
  const k = c.env4(0.2, 0.9, d - 1.0, d - 0.3, ease.reach, ease.io);
  const fromR = c.saved('r', () => P.R.pos.clone()), fromL = c.saved('l', () => P.L.pos.clone());
  const ph = c.t * TAU * 2.6;
  const eR = hp(c, 'eyeR', -0.004 + Math.cos(ph) * 0.004, Math.sin(ph) * 0.003, 0.03), eL = hp(c, 'eyeL', 0.004 + Math.cos(ph + 1) * 0.004, Math.sin(ph + 1) * 0.003, 0.03);
  P.R.pos.lerpVectors(fromR, eR, k); P.L.pos.lerpVectors(fromL, eL, k);
  for (const [h, s] of [[P.R, -1], [P.L, 1]]) { h.eff = 'knuckle'; h.a1 = 'f'; h.d1.lerp(new V3(-s * 0.3, 0.85, -0.3), k).normalize(); h.a2 = 'p'; h.d2.lerp(new V3(-s * 0.4, 0, -0.9), k).normalize(); h.grip = k > 0.4 ? 'fist' : 'relaxed'; h.pole.lerp(new V3(s * 0.6, -0.8, 0), k); }
  P.lid = k > 0.3 ? 1 : 0; P.head.x += 0.12 * k; P.lean.x += 0.05 * k; P.headFollow = 0.2 + 0.5 * (1 - k);
  c.at(d - 0.4, () => c.rig.blinkNow(true));
} });
def('yawn_cover', { dur: (r) => r.range(3.2, 4), run(c) {
  const d = c.dur, P = c.P;
  const k = c.env4(0.3, 1.0, d - 1.1, d - 0.4, ease.reach, ease.io), y = c.env4(0.5, 1.3, d - 1.4, d - 0.8);
  const m=c.head(.031,-.016,.147);
  const from = c.saved('l', () => P.L.pos.clone());
  P.L.pos.lerpVectors(from, m, k); P.L.eff = 'palm'; P.L.a1 = 'f'; P.L.d1.lerp(new V3(-.91,.17,-.28),k).normalize(); P.L.a2 = 'p'; P.L.d2.lerp(new V3(-0.1, 0, -1), k).normalize(); P.L.grip = k > 0.4 ? 'flat' : 'relaxed'; P.L.pole.lerp(new V3(0.6, -0.8, 0.1), k);
  P.mouth = 0.6 * y; P.lid = 0.7 * y; P.head.x -= 0.18 * y; P.shL.x += 0.06 * y; P.shR.x += 0.06 * y; P.breath = 1.8; P.headFollow = 0.4;
  c.at(d - 0.5, () => c.rig.blinkNow(true));
} });
def('lean_in', { pen: 'need', dur: (r) => r.range(3, 5), run(c) {
  const d = c.dur, P = c.P; const k = c.env4(0, 0.8, d - 0.8, d, ease.io, ease.io);
  P.lean.x += 0.16 * k; P.hip.z += 0.015 * k; P.head.x += 0.1 * k;
  const W = c.W, s = mix(0, W.col, c.w(0.8, d - 0.8));
  const p = W.linePoint(s, W.line, 0.006);
  handPen(P.R, P.R.pos.clone().lerp(p, k)); P.gaze.copy(p);
  P.lid = 0.1 * k;
} });
function chinRest(c, k, look) {
  const P = c.P;
  const chin=hp(c,'chin',.027,-.004,.039);
  P.headFollow = mix(P.headFollow,0.32,k);
  P.lean.x += 0.15*k;
  P.L.hl=0.036;
  const from = c.saved('l', () => P.L.pos.clone());
  P.L.pos.lerpVectors(from, chin, k); P.L.eff = 'knuckle'; P.L.a1 = 'f'; P.L.d1.lerp(new V3(-0.35,0.85,-0.47), k).normalize(); P.L.a2 = 'p'; P.L.d2.lerp(new V3(-0.3, 0.5, -0.8), k).normalize();
  P.L.pole.lerp(new V3(0.42, -0.98, 0.60), k); P.L.grip = k > 0.5 ? 'loose' : 'flat';
  P.lean.x += 0.08 * k; P.lean.z -= 0.06 * k; P.head.z -= 0.12 * k; P.head.x += 0.05 * k;
  if (look) { P.gaze.copy(look); }
}
const ASK = 11.9;  // 手伸到位 1.9 秒，再等 10 秒
def('chin_rest', { dur: (r,o) => o.askPen ? ASK + 3.18 : r.range(5, 9), run(c) {
  if (c.opts.askPen) {
    // 掌心朝上等十秒。control.hold：主仓在等「救我」的结果，先别站起来；control.up：她已经开始起身
    const {P,cfg,inst}=c, ctl=c.opts.control;
    if(ctl && !ctl.up){
      if(c.t>=ASK && ctl.hold){inst.t=ASK;}
      else if(c.t>=ASK)ctl.up=true;
    }
    const rest=c.env4(.08,1.16,ASK,ASK+1.1);
    const ask=c.env4(.6,1.88,ASK+.71,ASK+1.65);
    const slide=c.w(ASK+1.12,ASK+1.68), press=c.w(ASK+1.67,ASK+2.33), rise=c.w(ASK+2.42,ASK+3.18);
    chinRest(c,rest,c.look('camera'));
    P.blink=false; P.fixate='lock'; P.hl.body=.075;
    P.penHeld=0;
    P.R.pos.lerp(new V3(-.102,cfg.desk.top+.176,.474),ask);
    P.R.pos.y+=.058*Math.sin(Math.PI*ask);
    P.R.d1.lerp(new V3(.23,.07,.97),ask);
    P.R.d2.set(-Math.sin(Math.PI*ask),-Math.cos(Math.PI*ask),0);
    P.R.pole.set(-.63,-.77,-.29); P.R.grip='relaxed';
    P.R.fingers=[.28,.16,.21,.26,.39].map(x=>x*ask);
    P.hip.z-=.077*slide;P.lean.x+=.26*press-.13*rise;
    P.hip.y+=.176*rise;P.hip.z+=.054*rise;
    c.emit(ASK+1.13,'chair',{kind:'shift'});
    for(const [h,s] of [[P.L,1],[P.R,-1]]){
      if(!press)continue;
      h.pos.lerp(new V3(.175*s,cfg.desk.top+.017,cfg.desk.front-cfg.desk.depth+.057),press);
      h.eff='palm';h.grip='desk_brace';h.fingers=null;
      h.d1.lerp(new V3(0,-.06,1),press);
      h.d2.lerp(new V3(0,-1,0),press);
    }
    return;
  }
  const d = c.dur; const k = c.env4(0.2, 1.1, d - 1.1, d - 0.2, ease.reach, ease.io);
  chinRest(c, k);
  // 脸搁在手上转不动：只往窗或屏幕那一侧出神，不去够真正的窗和屏幕
  const look = new V3(c.ch('win', 0.5) ? -0.24 : 0.24, 1.3, 1.0);
  c.P.gaze.lerp(look, c.env4(0.6, 1.5, d - 1.5, d - 0.6)); c.P.headFollow = 0.35;
  c.P.R.pos.y += 0.004 * k; c.P.lid = 0.15 * k;
} });
def('chin_rest_read', { pen: 'need', dur: (r, o) => (o.ms ? o.ms / 1000 : r.range(10, 18)), run(c) {
  const d = c.dur; const k = c.env4(0.2, 1.2, d - 1.1, d - 0.2, ease.reach, ease.io);
  chinRest(c, k);
  // pen idly turning between her fingers
  const W = c.W; const p = W.toWorld({ s: W.cur.s, t: W.cur.t + 0.02, h: 0.03 });
  handPen(c.P.R, p); const ph = c.t * TAU * 0.7;
  c.P.R.d1.set(0.28 + Math.sin(ph) * 0.35, -0.6, 0.56 + Math.cos(ph) * 0.25).normalize(); c.P.R.hl = 0.12;
  const lineDur = 2.2, u = (c.t % lineDur) / lineDur; c.P.gaze.copy(W.linePoint(Math.floor(u * 5) / 5 * W.lineLen, (Math.floor(c.t / lineDur) + 2) % 10, 0));
  c.P.headFollow = 0.21; c.P.lid = 0.18 * k;
} });
// 手从桌面抬到耳边、再放回去：手腕走一条线，手掌匀着转，胳膊肘不会甩出去
function toEar(c, from, tip, k) {
  const L = c.P.L, R = c.rig;
  const at = (eff, pos, f, p) => {
    L.eff = eff; L.pos.copy(pos); L.d1.copy(f).normalize(); L.d2.copy(p).normalize();
    return [R._handFrameQuat('L', L, new Q()), R.wristFor('L', L)];
  };
  L.a1 = 'f'; L.a2 = 'p';
  const [q, w] = at('palm', from, new V3(-0.25, -0.05, 1), new V3(0, -1, 0));
  const [qe, we] = at('tip', tip, new V3(-0.18, 0.74, -0.52), new V3(-0.88, -0.18, 0.28));
  q.slerp(qe, k); L.eff = 'wrist'; L.pos.copy(w.lerp(we, k));
  L.d1.set(1, 0, 0).applyQuaternion(q); L.d2.set(0, -1, 0).applyQuaternion(q);
  L.grip = k > 0.45 ? 'wave' : 'flat'; L.pole.set(0.36, -0.88, 0.18);
}
def('hair_tuck', { dur: (r) => r.range(2.3, 2.9), run(c) {
  const d = c.dur, P = c.P; const t = c.t;
  const from = c.saved('l', () => P.L.pos.clone());
  const a = hp(c, 'templeL', 0.016, -0.004, 0.032), b = hp(c, 'earL', 0.022, -0.006, -0.024);
  const reach = c.w(0, 0.75, ease.reach), slide = c.w(0.75, 1.35, ease.io), back = c.w(1.45, d, ease.io);
  toEar(c, from, a.lerp(b, slide), t < 0.75 ? reach : 1 - back);
  const e = c.env4(0.3, 0.9, 1.3, 1.9);
  P.head.z -= 0.1 * e; P.head.y -= 0.08 * e; P.lean.z -= 0.03 * e;
  c.perf.hairPush = t > 0.6 && t < 1.5 ? 1 : 0;
} });
def('rub_hands', { pen: 'free', dur: (r) => r.range(2.6, 3.4), run(c) {
  const d = c.dur, P = c.P; const k = c.env4(0.1, 0.7, d - 0.7, d - 0.05, ease.reach, ease.io);
  const fr = c.saved('r', () => P.R.pos.clone()), fl = c.saved('l', () => P.L.pos.clone());
  const rub = Math.sin(c.t * TAU * 2.3) * 0.041 * c.env4(0.7, 0.9, d - 1.2, d - 0.8);
  const ctr=new V3(0,1.155,.314);
  P.R.pos.lerpVectors(fr, ctr.clone().add(new V3(-0.018, rub, 0)), k); P.L.pos.lerpVectors(fl, ctr.clone().add(new V3(0.018, -rub, 0)), k);
  for (const [h, s] of [[P.R, -1], [P.L, 1]]) { h.eff = 'palm'; h.a1 = 'f'; h.d1.lerp(new V3(0,.55,.8),k).normalize(); h.a2 = 'p'; h.d2.lerp(new V3(-s, 0, 0), k).normalize(); h.grip='flat'; h.hl=.019; h.pole.lerp(new V3(s*.61,-.78,0),k); }
  P.shL.x += 0.06 * k; P.shR.x += 0.06 * k; P.lean.x += 0.03 * k;
  const blow = c.env4(d - 1.2, d - 1.0, d - 0.8, d - 0.6); c.perf.mouthShape = 'ou'; c.perf.mouthW = 0.4 * blow;
  P.gaze.copy(ctr); P.headFollow = 0.5;
} });
def('tap_timer', { pen: 'free', dur: () => 1.8, run(c) {
  // the pomodoro timer sits at the bottom-left of the desk (her right), just out of frame
  const spot = new V3(-0.22, c.cfg.desk.top + 0.02, 0.42);
  const k = c.env4(0, 0.6, 0.95, 1.8, ease.reach, ease.io);
  const from = c.saved('from', () => c.P.R.pos.clone());
  const press = c.env4(0.6, 0.68, 0.74, 0.85);
  const p = from.clone().lerp(spot, k); p.y -= press * 0.008;
  if (c.perf.penInHand) { handPen(c.P.R, p); c.P.R.eff = 'knuckle'; } else { handFlat(c.P.R, p, 'R'); c.P.R.eff = 'tip'; c.P.R.grip = 'point'; }
  c.P.lean.z += 0.05 * k; c.P.lean.y -= 0.08 * k; c.P.gaze.copy(spot); c.P.headFollow = 0.55;
  c.emit(0.68, 'timer', {});
} });

// ----- attention group -----
function glance(c, target, follow, hold0, hold1) {
  const d = c.dur; const k=c.env4(hold0,hold0+.17,d-hold1-.39,d-hold1-.105);
  c.P.hl.gazeHead=.043;c.P.hl.head=.063;
  c.P.gaze.lerp(target,k);
  c.P.headFollow = mix(c.P.headFollow, follow, k);
  if (k > 0) c.perf.writePause = true;
  return k;
}
def('glance_monitor', { layer: 'head', dur: (r) => r.range(0.8, 1.6), run(c) { glance(c,c.env.points.monitor,.85,0,.05);c.P.blink=false; } });
def('glance_camera', { layer: 'head', dur: (r) => r.range(1.4, 2.0), run(c) {
  const k = glance(c, c.env.camPos(), 0.3, 0.05, 0.1);
  c.P.expr.happy = Math.max(c.P.expr.happy, 0.12 * k); c.P.head.x -= 0.05 * k;
} });
def('cursor_glance', { layer: 'head', dur: (r) => r.range(0.7, 1.0), run(c) {
  glance(c, c.opts.point || c.env.camPos(), 0.12, 0.0, 0.05);
  c.P.blink = false; c.P.fixate = 'lock'; c.P.eyeSoft = EYES_ALONE;
} });
def('glance_offscreen', { layer: 'head', dur: (r) => r.range(2.0, 2.8), run(c) {
  const side = c.ch('side', 0.5) ? 1 : -1, d = c.dur;
  const k = c.env4(0.0, 0.18, d - 1.2, d - 0.1, ease.out, ease.io);
  if (k > 0) c.P.gaze.set(side * 2.2, 1.35, 0.9);
  c.P.headFollow = mix(c.P.headFollow, 0.85, k); c.P.lean.y += side * 0.06 * k; c.perf.writePause = true;
  c.P.blink = c.t > 1.2;
} });
def('eyes_up_think', { layer: 'head', dur: (r) => r.range(1.3, 1.9), run(c) {
  const side = c.ch('side', 0.6) ? -1 : 1;
  const k = glance(c, new V3(side * 0.35, 1.72, 1.0), 0.25, 0.05, 0.1);
  c.P.head.z += 0.05 * side * k; c.P.mouth = 0; c.P.R.pos.y+=.061*k; c.perf.writePause=true;
} });
def('read_monitor', { dur: (r, opts) => opts?.duration ?? r.range(3.5, 6), run(c) {
  const d = c.dur, P = c.P, k = c.env4(0.1, 0.6, d - 0.6, d - 0.1);
  const mon = c.env.points.monitor;
  const lineN = Math.floor(c.t / 1.1), u = (c.t % 1.1) / 1.1;
  const scan = mon.clone().add(new V3(Math.round(u * 5) / 5 * 0.12 - 0.06, 0.04 - (lineN % 4) * 0.025, 0).applyAxisAngle(new V3(0, 1, 0), -1.0));
  P.gaze.lerp(scan,k);P.hl.head=.064;P.hl.gazeHead=.056;
  P.headFollow = 0.9; P.lean.y += 0.12 * k; P.lean.x -= 0.02 * k;
  c.perf.writeActive = false; P.R.pos.y += 0.006 * k;
} });
def('lean_monitor', { dur: (r) => r.range(2.4, 3.2), run(c) {
  const d = c.dur, P = c.P, k = c.env4(0.1, 0.7, d - 0.7, d - 0.05, ease.io, ease.io);
  P.gaze.lerp(c.env.points.monitor,k);P.headFollow=.85;P.hl.head=.072;
  P.lean.y += 0.22 * k; P.lean.z += 0.08 * k; P.lean.x+=.29*k;P.hip.z+=.045*k;P.hip.x+=.063*k; P.lid = 0.28 * k;
  c.perf.writeActive = false; P.R.pos.y += 0.008 * k;
  // the planted hands come in with her so the arms stay bent while she leans to look
  P.L.pos.z -= 0.06 * k; P.L.pos.x -= 0.03 * k; P.R.pos.z -= 0.03 * k;
} });
def('scroll_monitor', { pen: 'free', dur: (r, o) => (o.ms ? o.ms / 1000 : r.range(6, 12)), run(c) {
  // right hand on the mouse (out of frame, right of the notebook), small scroll flicks
  const d = c.dur, P = c.P, k = c.env4(0, 0.7, d - 0.7, d, ease.reach, ease.io);
  const mouse = new V3(-0.22, c.cfg.desk.top + 0.03, 0.36); // her right hand, on her right: no reach across the body
  const from = c.saved('from', () => P.R.pos.clone());
  P.R.pos.lerpVectors(from, mouse, k); P.R.eff = 'palm'; P.R.a1 = 'f'; P.R.d1.lerp(new V3(0.3, -0.25, 0.9), k).normalize(); P.R.a2 = 'p'; P.R.d2.lerp(new V3(0.1, -1, 0.1), k).normalize(); P.R.grip = 'type';
  const flick = Math.max(0, Math.sin(c.t * TAU * 1.7)) > 0.9 ? 0.4 : 0; P.R.fingers = [0, flick, 0, 0, 0];
  const lineN = Math.floor(c.t / 1.3), u = (c.t % 1.3) / 1.3;
  if (k > 0.2) P.gaze.copy(c.env.points.monitor.clone().add(new V3(0, 0.03 - (lineN % 3) * 0.03 + u * 0.01, 0)));
  P.headFollow = 0.9; P.lean.y += 0.14 * k;
}, end(c) { c.P.R.fingers = null; } });
// 窗在她侧后方，脖子转不到那么远：看的是窗边同一侧、头能转到的地方，眼睛只补一点
const WINDOW_LOOK = new V3(-1.1, 1.42, .36);
function lookWindow(c, long) {
  const d = c.dur, P = c.P, k = c.env4(0.1, 0.8, d - 0.8, d - 0.05, ease.io, ease.io);
  const drift = new V3(Math.sin(c.t * 0.4) * 0.06, Math.sin(c.t * 0.27) * 0.04, 0);
  P.gaze.lerp(WINDOW_LOOK.clone().add(drift),k);P.hl.head=.078;P.hl.gazeHead=.073;
  P.headFollow = 0.92; P.lean.y -= 0.14 * k; P.lean.x -= 0.04 * k;
  P.R.pos.y += 0.008 * k; c.perf.writeActive = false;
  if (long) {
    // cheek on her hand, looking out
    const kk = c.env4(0.6, 1.6, d - 1.4, d - 0.4, ease.reach, ease.io);
    const cheek=c.head(.045,-.018,.097);P.lean.x+=.14*kk;
    const from = c.saved('l', () => P.L.pos.clone());
    P.L.pos.lerpVectors(from, cheek, kk); P.L.eff = 'palm'; P.L.a1 = 'f'; P.L.d1.lerp(new V3(-.22,.84,-.47),kk).normalize(); P.L.a2 = 'p'; P.L.d2.lerp(new V3(-0.8, 0.1, -0.4), kk).normalize(); P.L.grip = kk > 0.5 ? 'loose' : 'flat'; P.L.pole.lerp(new V3(0.3, -0.9, 0.3), kk);
    P.lid = 0.12 * k; P.head.z -= 0.08 * kk; if (c.t > d * 0.5 && c.t < d * 0.5 + 0.1) P.breath = 1.8;
  }
}
def('look_window', { dur: (r) => r.range(2.6, 5), run: (c) => lookWindow(c, false) });
def('look_window_long', { dur: (r) => r.range(8, 14), run: (c) => lookWindow(c, true) });
def('look_phone', { dur: (r) => r.range(3, 4.2), run(c) {
  const d = c.dur, P = c.P; const ph = c.env.points.phone;
  const k = c.env4(0.25, 0.8, d - 0.8, d - 0.1, ease.io, ease.io);
  c.at(0.05, () => c.env.phoneLight());
  if (k > 0.05) P.gaze.copy(ph);
  P.headFollow = 0.88; P.head.x -= 0.2 * k; P.lean.x += 0.04 * k; P.lean.y += 0.06 * k;
  const reach = c.env4(0.5, 1.1, d - 1.3, d - 0.6, ease.reach, ease.io);
  const tgt = P.L.pos.clone().lerp(ph, 0.45); tgt.y = c.cfg.desk.top + 0.02;
  P.L.pos.lerp(tgt, reach); P.L.grip = reach > 0.6 ? 'point' : 'flat'; P.L.eff = reach > 0.6 ? 'tip' : 'palm';
  c.perf.writeActive = false;
} });

// held phone (stage.phone): the body keeps still under it; the phone overlay owns the left hand and the gaze
def('phone_hold', { dur: (r) => r.range(5, 9), run(c) { c.perf.writeActive = false; c.perf.writePause = true; c.P.lean.x += 0.03; c.P.shL.y += 0.02; } });

// ----- chat: typing -----
function typingPose(c, k, active) {
  const P = c.P, kb = c.env.points.keyboard;
  const R = kb.clone().add(new V3(-0.082, 0.025, 0)), L = kb.clone().add(new V3(0.082, 0.025, 0));
  const st = c.perf.typer;
  R.add(st.atR); L.add(st.atL);
  const fromR = c.saved('fr', () => P.R.pos.clone()), fromL = c.saved('fl', () => P.L.pos.clone());
  handType(P.R, fromR.clone().lerp(R, k), 'R'); handType(P.L, fromL.clone().lerp(L, k), 'L');
  P.R.fingers = st.fR; P.L.fingers = st.fL; P.R.hl = 0.06; P.L.hl = 0.06; P.hl.finger = 0.022;
  P.lean.x -= 0.08*k; P.hip.z -= 0.035*k; P.lean.y += 0.04*k;
  const mon = c.env.points.monitor;
  const scan = mon.clone().add(new V3((st.read % 1) * 0.1 - 0.05, -0.03, 0).applyAxisAngle(new V3(0, 1, 0), -1.0));
  P.gaze.lerp(scan,k);
  P.headFollow = mix(P.headFollow,0.85,k);
  c.perf.typer.on = !!(active && k > 0.9);
}
function typeClip(name, kind) {
  def(name, { pen: 'free', dur: (r, o) => {
    if (o.ms) return o.ms / 1000;
    const n = o.chars || (kind === 'short' ? r.int(3, 9) : kind === 'long' ? r.int(14, 30) : kind === 'notes' ? r.int(30, 60) : r.int(8, 14));
    return 0.9 + n / r.range(4, 6) + (kind === 'hes' ? r.range(1.2, 2.2) : 0);
  }, run(c) {
    const d = c.dur, k = c.env4(0, 0.6, d - 0.45, d, ease.reach, ease.io);
    let active = c.t > 0.6 && c.t < d - 0.55;
    if (kind === 'hes') {
      const a = c.r('ha', 0.35, 0.5) * d; const b = a + c.r('hb', 1.0, 1.8);
      if (c.t > a && c.t < b) { active = false; c.P.lean.x -= 0.04 * c.env4(a, a + 0.3, b - 0.3, b); }
      if (c.t > b && c.t < b + 0.5) c.perf.typer.backspace = true;
    }
    typingPose(c, k, active);
    if (kind !== 'notes') c.at(d - 0.55, () => c.perf.pressEnter());
  }, end(c) { c.perf.typer.on = false; c.perf.typer.backspace = false; c.P.R.fingers = c.P.L.fingers = null; } });
}
typeClip('type_short', 'short'); typeClip('type_long', 'long'); typeClip('type_hesitate', 'hes'); typeClip('type_notes', 'notes');
def('type_loop', { pen: 'free', dur: () => 1e9, run(c) {
  if (!c.perf.typingOn && c.perf.typingOff < 0 && c.t > c.r('burst', 1.1, 1.5)) { c.perf.typingOff = c.perf.time; c.perf.pressEnter(); }
  const k = c.w(0, 0.6, ease.reach); const ending = c.perf.typingOff >= 0;
  let kk = k;
  if (ending) { const u = clamp((c.perf.time - c.perf.typingOff) / 0.5, 0, 1); kk = k * (1 - ease.io(clamp((u - 0.25) / 0.75, 0, 1))); if (u >= 1) c.inst.done = true; }
  typingPose(c, kk, !ending && c.t > 0.6);
}, end(c) { c.perf.typer.on = false; c.P.R.fingers = c.P.L.fingers = null; c.perf.typingOff = -1; c.perf.brain.prev = null; } }); // next: the base loop (pen_take, write)
def('press_enter', { pen: 'free', dur: () => 0.75, run(c) {
  typingPose(c, c.env4(0,.22,.51,.75), false);
  const p = c.env4(0.2, 0.28, 0.34, 0.5); c.P.R.pos.y -= 0.01 * p; c.P.R.pos.x -= 0.052 * c.env4(0,.22,.51,.75); c.P.R.fingers = [0, 0, 0, 0, 0.5 * p];
  c.at(0.28, () => c.perf.emit('key', { enter: true }));
}, end(c) { c.P.R.fingers = null; } });

// ----- chat: reactions (head overlays) -----
// Eyes lead the neck. Leave time for the writing gaze to settle again.
function address(c){
  const k=c.env4(0,.28,c.dur-.45,c.dur-.05);
  c.P.gaze.lerp(c.look('camera'),k);
  c.P.hl.head=.054; c.P.hl.gazeHead=.064;
  c.P.headFollow=mix(c.P.headFollow,.88,k);
  return k;
}
function dip(c,a,b){return Math.sin(Math.PI*c.w(a,b,ease.lin))**2;}
def('nod',{layer:'head',dur:()=>1.74,run(c){
  address(c); c.P.head.x+=.35*dip(c,.46,1.18);
}});
def('nod_double',{layer:'head',dur:()=>2.25,run(c){
  address(c); c.P.head.x+=.36*dip(c,.44,1.11)+.24*dip(c,1.12,1.68);
}});
def('tilt_head',{layer:'head',dur:()=>2.1,run(c){
  address(c);c.P.head.z+=.33*c.env4(.33,.75,1.35,1.79);
}});
def('shake_head',{layer:'head',dur:()=>2.35,run(c){
  address(c);
  const P=c.P, u=c.w(.37,1.94,ease.lin);
  const turn=Math.sin(3*Math.PI*u)*(1-.37*u);
  // 视线比头先转一点，最后一摆垂眼。别让眼球把整个摇头角度抵消掉。
  const lead=c.w(.29,1.86,ease.lin);
  const glance=Math.sin(3*Math.PI*lead)*(1-.37*lead);
  const away=c.env4(.19,.47,1.58,2.19);
  const origin=c.rig.nb('head').getWorldPosition(new V3());
  const target=P.gaze.sub(origin);
  target.applyAxisAngle(new V3(0,1,0),.32*glance);
  target.y-=.12*target.length()*away;
  target.add(origin);
  P.headFollow-=.28*away;
  P.head.y+=.21*turn;
  P.head.z+=.045*turn;
  P.eyeSoft=.145;
  P.lid+=.12*away+.84*dip(c,1.68,1.93);
}});
def('small_laugh',{layer:'head',dur:()=>2.18,run(c){
  const k=address(c), laugh=c.env4(.29,.61,1.27,1.84);
  const pulse=dip(c,.53,.81)+.87*dip(c,.83,1.11)+.58*dip(c,1.14,1.46);
  c.P.hl.sh=.033; c.P.shL.x+=.14*pulse; c.P.shR.x+=.13*pulse;
  c.P.hip.y+=.016*pulse; c.P.head.z+=.09*k;
  c.P.expr.happy=.54*laugh; c.rig.setMorph('Fcl_MTH_Joy',.6*laugh);
},end(c){c.rig.setMorph('Fcl_MTH_Joy',0);}});
def('pout',{layer:'head',dur:()=>2.22,run(c){
  address(c);
  const k=c.env4(.37,.73,1.46,1.82);
  c.perf.mouthShape='ou';c.perf.mouthW=.71*k;
  c.P.expr.angry=.14*k;c.P.head.y+=.48*k;c.P.head.z+=.095*k;
}});

// ----- chat: reactions with hands -----
def('cover_mouth_laugh', { dur: (r) => r.range(2.2, 2.9), run(c) {
  const d = c.dur, P = c.P;
  c.rig._allowNearFaceFlex = true;
  const k = c.env4(0.05, 0.52, d - 0.75, d - 0.10, ease.io, ease.io);
  const m = c.rig.headWorld(new V3(0.044, -0.088, 0.132));
  const from = c.saved('l', () => c.rig.wristFor('L', P.L));
  const fromD1 = c.saved('ld1', () => P.L.d1.clone());
  const fromD2 = c.saved('ld2', () => P.L.d2.clone());
  P.L.pos.lerpVectors(from, m, k);
  P.L.eff = 'wrist';
  P.L.a1 = 'f'; P.L.d1.copy(fromD1).lerp(new V3(-0.22, 0.90, 0.36), k).normalize();
  P.L.a2 = 'p'; P.L.d2.copy(fromD2).lerp(new V3(-0.34, -0.34, -0.88), k).normalize();
  P.L.grip = k > 0.3 ? 'cup' : 'relaxed';
  P.L.pole.set(0.35, -0.80, -0.48);
  P.L.hl = 0.055;
  const sh = Math.max(0, Math.sin(c.t * TAU * 4.2)) * k * 0.045;
  P.shL.x += sh; P.shR.x += sh; P.head.x += 0.08 * k; P.head.y -= 0.10 * k; P.head.z -= 0.05 * k;
  P.hip.z -= 0.032 * k;
  c.env?.setChairOffset?.(0, 0, -0.032 * k, 0);
  P.expr.happy = 0.3 * k; P.headFollow = 0.4;
}, end(c) { c.rig._allowNearFaceFlex = false; c.env?.setChairOffset?.(0, 0, 0, 0); } });
function gestureL(c, pos, f, p, grip, look = 'camera', extra) {
  const d = c.dur, P = c.P; const k = c.env4(0.13, Math.min(0.68, d * 0.39), d - Math.min(0.6, d * 0.3), d - 0.05, ease.reach, ease.io);
  const from = c.saved('l', () => P.L.pos.clone());
  const fromF = c.saved('lf', () => P.L.d1.clone()), fromP = c.saved('lp', () => P.L.d2.clone());
  P.L.pos.lerpVectors(from, pos, k); P.L.eff = 'wrist'; P.L.a1 = 'f'; P.L.d1.lerpVectors(fromF, f, k).normalize(); P.L.a2 = 'p'; P.L.d2.lerpVectors(fromP, p, k).normalize();
  P.L.pos.x += 0.042 * Math.sin(Math.PI*k);
  P.L.pos.y += 0.026 * Math.sin(Math.PI*k);
  P.L.grip2 = grip;
  P.L.gmix = ease.io(clamp((k-0.19)/0.66,0,1));
  P.L.pole.lerp(new V3(0.8, -0.6, -0.1), k);
  if (look) {
    const eyes = c.env4(0,0.22,d-0.38,d);
    P.gaze.lerp(c.look(look),eyes);
    P.headFollow = mix(P.headFollow,0.75,eyes);
  }
  c.perf.writeActive = false; c.perf.writePause = true;
  extra?.(k);
  return k;
}
def('wave_small', { dur: (r) => r.range(2.1, 2.7), run(c) {
  const on = c.t > 0.5 && c.t < c.dur - 0.6 ? 1 : 0, wav = Math.sin((c.t - 0.5) * TAU * 2.8) * on;
  gestureL(c, new V3(0.17, 1.27, 0.22), new V3(0.25 * wav, 1, -0.15), new V3(0.1 * wav, 0, 1), 'wave', c.opts.look || 'camera', (k) => { c.P.expr.happy = 0.25 * k; c.P.head.z -= 0.06 * k; });
} });
def('finger_heart', { fixedDuration:true, dur:(_r,o)=>o?.reluctant ? 4.35 : 3.35, run(c) {
  const {P,rig}=c;
  const reluctant = c.opts.reluctant;
  c.emit(reluctant ? 2.91 : 1.71,'motionCue',{phase:reluctant?'reluctant_heart':'heart_pose'});
  const look=reluctant ? c.env4(1.64,2.24,3.15,4.13) : c.env4(0,0.31,2.86,3.32);
  const lift=reluctant ? c.env4(1.53,2.46,3.29,4.27,ease.io,ease.io) : c.env4(0.20,1.04,2.40,3.28,ease.io,ease.io);
  const pinch=reluctant ? c.env4(1.92,2.41,3.33,3.77) : c.env4(0.50,0.98,2.51,2.94,ease.io,ease.io);
  const smile=reluctant ? .16*c.env4(2.68,3.04,3.19,3.63) : c.env4(0.57,1.18,2.35,3.15);
  if (reluctant) {
    // 芝士又求了一次。先侧身看清那行字，叹口气，只把手举到肩边。
    const read=c.env4(.03,.43,1.35,2.27), sigh=c.env4(.81,1.19,1.37,1.94);
    P.gaze.lerp(c.look('monitor'),read);
    P.headFollow=.9; P.hl.gazeHead=.064; P.eyeSoft=.09;
    P.lean.y+=.26*read; P.lean.x+=.11*read-.16*sigh;
    P.head.y+=.16*read; P.head.z+=.14*lift;
    P.head.x+=.14*sigh;
    P.lid+=.53*sigh+.15*lift;
    P.shL.x-=.08*sigh; P.shR.x-=.08*sigh;
    c.perf.mouthShape='ou'; c.perf.mouthW=.34*sigh+.18*lift;
  }
  const h=P.L;
  const origin=c.saved('wrist',()=>rig.wristFor('L',h));
  h.eff='wrist';
  h.pos.lerpVectors(origin,reluctant ? new V3(.202,1.224,.21) : new V3(.122,1.298,.255),lift);
  h.pos.x+=0.075*Math.sin(Math.PI*lift);
  h.pos.y+=0.034*Math.sin(Math.PI*lift);
  h.a1='f'; h.a2='p';
  h.d1.lerp(new V3(0.695,0.714,0.083),lift).normalize();
  h.d2.lerp(new V3(-0.71,0.68,-0.21),lift).normalize();
  h.pole.lerp(new V3(0.25,-0.98,-0.34),lift);
  h.grip='relaxed';h.grip2='heart';h.gmix=pinch;
  h.hl=0.048;
  P.gaze.lerp(c.look('camera'),look);
  if (c.opts.stayBack) {
    P.gaze.lerp(c.look('monitor'),c.w(2.63,3.31));
    P.eyeSoft = .085;
  }
  P.head.z-=0.235*smile;
  P.head.x-=0.058*smile;
  P.lean.x+=0.045*smile;
  P.lean.z-=0.052*smile;
  P.hl.head=0.084; P.hl.finger=0.045;
  c.perf.smileScriptedUntil=c.perf.time+0.25;
  P.expr.happy=0.24*smile;
  rig.setMorph('Fcl_MTH_Joy',0.29*smile);
  rig.setMorph('Fcl_EYE_Joy',0.21*smile);
  P.mouth=0.038*smile;
  c.perf.writeActive=false;c.perf.writePause=true;
}, end(c) {
  c.rig.setMorph('Fcl_MTH_Joy',0);
  c.rig.setMorph('Fcl_EYE_Joy',0);
} });
def('fist_pump_small', { dur: (r) => r.range(1.4, 1.8), run(c) {
  const pump = c.env4(0.55, 0.7, 0.75, 0.95, ease.out, ease.io);
  gestureL(c, new V3(0.13, 1.2 - pump * 0.035, 0.2), new V3(-0.7, 0.6, 0.3), new V3(-0.5, -0.2, -0.85), 'fist', c.opts.look || 'monitor', (k) => { c.P.expr.happy = 0.2 * k; c.P.head.x += 0.05 * pump; });
} });
def('thumbs_up', { dur: (r) => r.range(1.3, 1.7), run(c) {
  gestureL(c, new V3(0.14, 1.18, 0.22), new V3(-0.85, 0.1, 0.4), new V3(-0.4, -0.1, -0.9), 'thumb', c.opts.look || 'monitor', (k) => { c.P.expr.happy = 0.18 * k; c.P.head.z -= 0.04 * k; });
} });
def('shh_finger', { dur: (r) => r.range(1.6, 2.0), run(c) {
  const m = hp(c, 'mouth', 0.002, -0.01, 0.045);
  gestureL(c, m.clone().add(new V3(0.0, -0.1, 0.01)), new V3(-0.05, 1, 0.15), new V3(-0.15, 0, -1), 'point', c.opts.look || 'camera', (k) => { c.P.L.eff='tip'; c.P.L.pos.lerp(m,k*k); c.P.expr.happy = 0.15 * k; c.P.head.z += 0.06 * k; });
} });
def('point_monitor', { dur: (r) => r.range(1.3, 1.7), run(c) {
  const mon = c.env.points.monitor; const dir = mon.clone().sub(new V3(0.2, 1.2, 0.15)).normalize();
  gestureL(c, new V3(0.2, 1.2, 0.17), dir, new V3(0, -1, 0.1), 'point', 'monitor', (k) => { c.P.L.straight = true; c.P.lean.y += 0.08 * k; c.P.expr.happy = 0.12 * k; });
} });
def('facepalm_soft', { dur: (r) => r.range(2.0, 2.5), run(c) {
  const fh = hp(c, 'forehead', 0.01, 0, 0.02);
  gestureL(c, fh.clone().add(new V3(0.02, -0.12, 0.04)), new V3(-0.4, 0.85, -0.3), new V3(-0.5, -0.2, -0.85), 'relaxed', null, (k) => { c.P.L.eff='tip'; c.P.L.pos.lerp(fh,k*k); c.P.head.x += 0.12 * k; c.P.lid = 0.8 * k; c.P.breath = 1.6; c.P.headFollow = 0.4; });
} });
def('clap_silent', { pen: 'free', dur: (r) => r.range(1.6, 2.0), run(c) {
  const d = c.dur, P = c.P; const k = c.env4(0.05, 0.45, d - 0.45, d - 0.05, ease.reach, ease.io);
  const fr = c.saved('r', () => P.R.pos.clone()), fl = c.saved('l', () => P.L.pos.clone());
  const tap=c.env4(.34,.52,.61,.83)+c.env4(.84,1.01,1.10,1.34);
  const ctr = new V3(0,1.18,.323);
  P.R.pos.lerpVectors(fr, ctr.clone().add(new V3(-0.105 + tap * 0.102, 0, 0)), k); P.L.pos.lerpVectors(fl, ctr.clone().add(new V3(0.105 - tap * 0.102, 0, 0)), k);
  for (const [h, s] of [[P.R, -1], [P.L, 1]]) { h.eff = 'palm'; h.a1 = 'f'; h.d1.lerp(new V3(0,.87,.42),k).normalize(); h.a2 = 'p'; h.d2.lerp(new V3(-s, 0, 0.1), k).normalize(); h.grip='flat'; h.hl=.019; h.pole.lerp(new V3(s*.61,-.78,0),k); }
  P.expr.happy = 0.22 * k; P.gaze.lerp(c.look(c.opts.look || 'camera'),k); P.headFollow=.65;
} });
def('hands_together', { pen: 'free', dur: (r) => r.range(2.1, 2.7), run(c) {
  const d = c.dur, P = c.P; const k = c.env4(0.05, 0.6, d - 0.6, d - 0.05, ease.reach, ease.io);
  const fr = c.saved('r', () => P.R.pos.clone()), fl = c.saved('l', () => P.L.pos.clone());
  const bow = c.env4(0.8, 1.1, 1.4, 1.8);
  const ctr = new V3(0,1.2-bow*.04,.322);
  P.R.pos.lerpVectors(fr, ctr.clone().add(new V3(-0.012, 0, 0)), k); P.L.pos.lerpVectors(fl, ctr.clone().add(new V3(0.012, 0, 0)), k);
  for (const [h, s] of [[P.R, -1], [P.L, 1]]) { h.eff = 'palm'; h.a1 = 'f'; h.d1.lerp(new V3(0, 0.95, 0.25), k).normalize(); h.a2 = 'p'; h.d2.lerp(new V3(-s, 0, 0), k).normalize(); h.grip='flat'; h.hl=.019; h.pole.lerp(new V3(s*.61,-.78,0),k); }
  P.head.x += 0.16 * bow; P.lean.x += 0.05 * bow; P.lid = 0.6 * bow; P.expr.happy = 0.22 * k;
  P.gaze.copy(c.look(c.opts.look || 'camera')); P.headFollow = 0.75;
} });
def('shrug', { pen:'free', dur: (r) => r.range(1.4, 1.8), run(c) {
  c.rig._allowShrug = true;
  const P = c.P, k = c.env4(0, 0.35, c.dur - 0.7, c.dur, ease.out, ease.io);
  P.shL.x += 0.13 * k; P.shR.x += 0.13 * k; P.head.z += 0.08 * k; P.head.x -= 0.03 * k;
  address(c);
  for(const [hand,sign] of [[P.L,1],[P.R,-1]]){
    hand.pos.lerp(new V3(sign*.241,c.cfg.desk.top+.159,.268),k);
    hand.d2.lerp(new V3(-sign*.32,.94,.06),k).normalize();
    hand.grip='relaxed';hand.eff='palm';hand.hl=.038;
  }
  P.shL.x+=.12*k;P.shR.x+=.12*k;
  P.expr.relaxed = 0.15 * k;
}, end(c) { c.rig._allowShrug = false; } });
def('jolt', { dur: (r) => r.range(1.4, 1.8), run(c) {
  const P = c.P, t = c.t; const small = c.opts.small ? 0.55 : 1;
  const s = (t < 0.07 ? ease.out(t / 0.07) : t > 0.25 ? 1 - ease.sine((t - 0.25) / (c.dur - 0.25)) : 1) * small;
  P.shL.x += 0.16 * s; P.shR.x += 0.15 * s; P.lean.x -= 0.23*s; P.head.x -= 0.17*s; P.hip.z -= 0.058*s; P.hip.y+=.035*s;
  P.R.pos.y += 0.069*s; P.L.pos.y += 0.066*s; P.R.pos.z -= 0.015 * s;
  P.expr.surprised = 0.4 * s; P.blink = t > 0.6; P.R.hl = 0.03; P.L.hl = 0.03; P.hl.body = 0.05; P.hl.sh = 0.03; P.hl.head = 0.05;
  // eyes snap towards the window (behind her left shoulder); the head only half follows
  if (t > 0.12 && t < 1.1) P.gaze.copy(c.env.points.window);
  P.headFollow = 0.32; c.perf.writeActive = false; c.perf.joltS = s;
  c.emit(0.02, 'chair', { kind: 'jolt' });
} });

// ----- study life (motion pass 2): the small things a person does over a long evening at a desk -----
// Each: eased in and out, a little secondary motion (shoulders, head, breath, lids), and its own random side,
// amplitude and timing per play. Hands go to points in the head frame (hp) so they meet the face, not pass into it.
const rr = (c) => c.perf.rng;
def('pen_lip_tap', { pen: 'need', dur: (r) => r.range(2.2, 3.4), run(c) {
  // a beat, not a pose: the pen comes up tilted, the cap rests on the lower lip off to one side, one or two absent
  // taps, and it goes back down; the elbow stays low, the head stays over the book and the eyes keep reading
  const d = c.dur, P = c.P, R = P.R, k = c.env4(0, 0.6, d - 0.6, d, ease.reach, ease.sine);
  const from = c.saved('from', () => R.pos.clone());
  const taps = c.saved('taps', () => { const a = [], g = rr(c); let t = g.range(0.75, 1.0); const n = g.int(1, 2); for (let i = 0; i < n && t < d - 0.8; i++) { a.push(t); t += g.range(0.35, 0.6); } return a; });
  let tap = 0; for (const tt of taps) { const u = (c.t - tt) / 0.18; if (u > 0 && u < 1) tap = Math.max(tap, Math.sin(Math.PI * u)); }
  const lip=c.head(-.019,.009,.114-.014*tap); // the cap just off the lower lip, to her right
  R.pos.lerpVectors(from, lip, k); R.eff = 'cap';
  R.d1.lerp(new V3(-.26,-.61,.75),k).normalize(); R.d2.lerp(new V3(0.8, -0.25, -0.55), k).normalize(); // the pen tilted, not upright
  R.pole.lerp(new V3(-0.62, -0.75, 0.2), k).normalize(); R.grip = 'penrest'; R.hl = 0.05; R.straight = true; // elbow off the ribs: no sleeve seam
  const W = c.W, page = W.linePoint(W.col, W.line, 0); page.x += Math.sin(c.t * 1.1) * 0.01;
  P.gaze.copy(page); P.headFollow=mix(P.headFollow,.24,k);
  P.lean.x += 0.03 * k; P.head.z += c.r('tilt', 0.02, 0.05) * k; P.head.x += 0.02 * k - 0.008 * tap;
  P.lid = Math.max(P.lid, 0.25 * k); c.perf.writeActive = false;
} });

// erasable pen: she turns it over and rubs the words out with the rubber on its end, then turns it back
def('erase_pen_end', { pen: 'need', dur: (r) => r.range(2.9, 3.6), run(c) {
  const d = c.dur, P = c.P, R = P.R, W = c.W, t = c.t;
  const spot = c.saved('spot', () => W.toWorld({ s: Math.max(0.004, W.col - rr(c).range(0.008, 0.02)), t: W.cur.t + 0.002, h: 0 }));
  const from = c.saved('from', () => R.pos.clone());
  const turn = c.env4(0.0, 0.68, d - 0.68, d, ease.io, ease.io);
  const rub = c.env4(0.75, 0.90, d - 0.95, d - 0.80), ph = (t - 0.75) * c.r('hz', 5, 6.5) * TAU;
  // turned round, the rubber is where the tip was: it goes to the page like a tip
  handPen(R, from.clone().lerp(spot.clone().add(new V3(Math.sin(ph) * .012 * rub, 0.004 * (1 - rub), Math.cos(ph * 0.5) * 0.002 * rub)), turn));
  R.pos.y += .06 * Math.sin(Math.PI * turn) * (1 - rub);
  P.penMotion={angle:turn*Math.PI};
  R.hl = 0.06;
  P.gaze.copy(spot); P.headFollow = 0.7; P.lean.x += (0.06 + 0.04 * rub) * turn; P.shR.y += 0.05 * rub; P.head.x += 0.03 * rub;
  P.expr.angry = Math.max(P.expr.angry, 0.05 * rub);
  c.perf.writeActive = false; if (rub > 0.5) c.perf.emitThrottled('scratch', {}, 0.5);
} });
def('pen_twirl', { pen: 'need', dur: (r) => r.range(2.2, 3.4), run(c) {
  c.P.penMotion={angle:TAU*2*c.w(.34,c.dur-.34,ease.io)};
  const d = c.dur, P = c.P, R = P.R; const k = c.env4(0, 0.45, d - 0.5, d, ease.reach, ease.io);
  const from = c.saved('kn', () => c.rig.effectorWorld('R', 'knuckle'));
  const w = c.env4(0.4, 0.6, d - 0.75, d - 0.5), ph = Math.sin(c.t * TAU * c.r('hz', 4.2, 5.8)), lift = c.r('lift',.072,.094);
  handPen(R, from); R.eff = 'knuckle'; R.pos.add(new V3(0.004 * k, lift * k, -0.015 * k));
  R.d1.set(0.28 + 0.42 * ph * w, -0.74 + 0.18 * Math.abs(ph) * w, 0.56 - 0.2 * ph * w).normalize(); R.hl = 0.015;
  const glazed = c.ch('glazed', 0.5);
  P.gaze.copy(glazed ? new V3(c.r('gx', -0.15, 0.15), 1.1, 0.9) : c.perf.penFix); P.headFollow = glazed ? 0.3 : 0.6;
  P.lid = Math.max(P.lid, (glazed ? 0.22 : 0.1) * k); P.head.z += c.r('tz', -0.05, 0.05) * k; P.lean.x -= 0.03 * k;
  c.perf.writeActive = false;
} });
def('shake_hand', { pen: 'free', dur: (r) => r.range(2.0, 2.8), run(c) {
  const d = c.dur, P = c.P, R = P.R; const k = c.env4(0, 0.45, d - 0.55, d, ease.reach, ease.io);
  const from = c.saved('kn', () => c.rig.effectorWorld('R', 'knuckle'));
  const sh = c.env4(0.45, 0.55, d - 0.95, d - 0.65), ph = Math.sin(c.t * TAU * c.r('hz', 6, 8));
  handFlat(R,from,'R');R.grip='loose';R.pos.add(new V3(-.09*k+.043*ph*sh,.149*k,-.06*k));
  R.d1.set(0.28 + 0.5 * ph * sh, -0.74 + 0.12 * sh, 0.56).normalize(); R.d2.set(0.62, -0.72 + 0.35 * ph * sh, -0.1).normalize(); R.hl = 0.012;
  P.gaze.copy(from.clone().add(new V3(0, 0.07, -0.03))); P.headFollow = 0.55;
  P.shR.x += 0.03 * sh * Math.abs(ph) + 0.03 * k; P.head.z += 0.04 * k; P.expr.sad = Math.max(P.expr.sad, 0.08 * k); P.lid = Math.max(P.lid, 0.15 * k);
  c.perf.writeActive = false;
} });
def('page_smooth', { dur: (r) => r.range(2.4, 3.2), run(c) {
  const d = c.dur, P = c.P, L = P.L, t = c.t; const k = c.env4(0.05, 0.6, d - 0.6, d - 0.05, ease.reach, ease.io);
  const from = c.saved('l', () => L.pos.clone()), n=2;
  const u = clamp((t - 0.55) / (d - 1.15), 0, 1), pass = Math.min(n - 1, Math.floor(u * n)), q = u * n - pass;
  const out = q < 0.68 ? ease.io(q / 0.68) : 1 - ease.io((q - 0.68) / 0.32);  // pressed going out, lifted coming back
  const lz = -0.055 - 0.03 * pass + c.r('lz', -0.01, 0.01);
  const p = c.nbPt(.006+.159*out, lz, q < 0.68 ? 0.016 : 0.016 + 0.018 * Math.sin(Math.PI * (q - 0.68) / 0.32));
  const tgt = from.clone().lerp(p, k);
  handFlat(L, tgt, 'L', -0.05); L.grip = 'flat'; L.hl = 0.05;
  P.gaze.copy(c.nbPt(0.09, -0.08)); P.headFollow = 0.6; P.lean.x += 0.05 * k; P.lean.z -= 0.025 * k * out; P.shL.y += 0.05 * k * out;
  c.perf.writeActive = false;
} });
def('rub_temple', { dur: (r) => r.range(3.2, 4.6), run(c) {
  const d = c.dur, P = c.P, L = P.L; const k = c.env4(0.1, 0.85, d - 0.9, d - 0.1, ease.reach, ease.io);
  const from = c.saved('l', () => L.pos.clone());
  const ph = c.t * TAU * c.r('hz', 1.2, 1.7), rub = c.env4(0.8, 1.0, d - 1.1, d - 0.9);
  const tp = hp(c, 'templeL', 0.023, -0.022 + Math.sin(ph) * 0.006 * rub, 0.022 + Math.cos(ph) * 0.006 * rub); // on the hair over the temple
  L.pos.lerpVectors(from, tp, k); L.eff = 'tip'; L.a1 = 'f'; L.d1.lerp(new V3(-0.36,0.64,-0.68), k).normalize(); L.a2 = 'p'; L.d2.lerp(new V3(-0.95, 0.1, -0.2), k).normalize();
  L.grip = k > 0.4 ? 'wave' : L.grip; L.pole.lerp(new V3(0.45, -0.85, 0.35), k); L.hl = 0.06;
  P.head.z -= 0.06 * k; P.head.x += 0.07 * k; P.lean.x += 0.08 * k; P.lid = rub > 0.3 ? 1 : Math.max(P.lid, 0.4 * k);
  P.expr.sad = Math.max(P.expr.sad, 0.1 * k); P.breath = 1.4; P.headFollow = mix(P.headFollow, 0.2, k);
  c.perf.writeActive = false;
} });
def('rub_neck', { dur: (r) => r.range(3.4, 4.4), run(c) {
  const d = c.dur, P = c.P, L = P.L;
  c.rig._allowNearFaceFlex = true;
  const k = c.env4(0.08, 0.92, d - 0.95, d - 0.08, ease.io, ease.io);
  const from = c.saved('l', () => c.rig.wristFor('L', L));
  const fromD1 = c.saved('ld1', () => L.d1.clone());
  const fromD2 = c.saved('ld2', () => L.d2.clone());
  const sq = Math.sin(c.t * TAU * c.r('hz', 1.4, 2.0)) * c.env4(0.9, 1.1, d - 1.2, d - 1.0);
  // Outer-left lateral nape target + outward arc so wrist maintains >= 10.5cm from head & >= 10.0cm from chest!
  const nape = c.rig.headWorld(new V3(0.112 + 0.005 * sq, -0.068 + 0.006 * sq, 0.028));
  const pos = from.clone().lerp(nape, k);
  const arc = Math.sin(Math.PI * k);
  pos.x += 0.045 * arc;
  pos.z += 0.035 * arc;
  const chestW = (c.rig.nb('upperChest') || c.rig.nb('chest')).getWorldPosition(new V3());
  const headW = c.rig.nb('head').getWorldPosition(new V3());
  const vCh = pos.clone().sub(chestW);
  if (vCh.length() < 0.102) pos.copy(chestW).add(vCh.normalize().multiplyScalar(0.102));
  const vHd = pos.clone().sub(headW);
  if (vHd.length() < 0.108) pos.copy(headW).add(vHd.normalize().multiplyScalar(0.108));
  L.pos.copy(pos);
  L.eff = 'wrist';
  L.a1 = 'f'; L.d1.copy(fromD1).lerp(new V3(-0.38, 0.82, -0.42), k).normalize();
  L.a2 = 'p'; L.d2.copy(fromD2).lerp(new V3(-0.88, -0.40, 0.24), k).normalize();
  L.grip = k > 0.45 ? 'cup' : 'relaxed';
  L.pole.set(0.40, -0.74, -0.52);
  L.hl = 0.07;
  const s = c.ch('side', 0.5) ? 1 : -1;
  P.head.x += 0.13 * k + 0.015 * sq; P.head.z += s * 0.06 * k; P.lid = k > 0.5 ? 0.90 : Math.max(P.lid, 0.4 * k); P.shL.x += 0.05 * k;
  P.headFollow = mix(P.headFollow, 0.18, k); P.breath = 1.3; c.perf.hairPush = k > 0.6 ? 1 : 0;
  c.perf.writeActive = false;
}, end(c) { c.rig._allowNearFaceFlex = false; } });
function armsUp(c, up, topR, topL) {
  const P = c.P, fromR = c.saved('r', () => P.R.pos.clone()), fromL = c.saved('l', () => P.L.pos.clone());
  P.R.pos.lerpVectors(fromR, topR, up); P.L.pos.lerpVectors(fromL, topL, up);
  for (const [h, s] of [[P.R, -1], [P.L, 1]]) { h.eff = 'palm'; h.a1 = 'f'; h.d1.lerp(new V3(-s * 0.6, 0.6, 0.2), up).normalize(); h.a2 = 'p'; h.d2.lerp(new V3(0, 1, 0), up).normalize(); h.pole.lerp(new V3(s * 0.9, 0.1, -0.3), up); h.d2.lerp(new V3(-s,0,.09),Math.sin(Math.PI*up)).normalize(); h.grip=up>.6?'flat':'relaxed'; h.hl=.064; }
}
def('stretch_forward', { pen: 'free', dur: (r) => r.range(3.6, 4.6), run(c) {
  const d = c.dur, P = c.P; const k = c.env4(0.2, 1.3, d - 1.3, d - 0.3, ease.io, ease.io);
  const fr = c.saved('r', () => P.R.pos.clone()), fl = c.saved('l', () => P.L.pos.clone());
  const push = c.env4(1.0, 1.7, d - 1.6, d - 1.1);
  const ctr = new V3(c.r('x', -0.02, 0.02), c.r('y', 1.2, 1.25), .26+.167*push);
  const arc = 0.04 * Math.sin(Math.PI * k); // up off the desk first, then out
  P.R.pos.lerpVectors(fr, ctr.clone().add(new V3(-0.04, 0, 0)), k); P.R.pos.y += arc;
  P.L.pos.lerpVectors(fl, ctr.clone().add(new V3(0.04, 0, 0)), k); P.L.pos.y += arc;
  P.R.pos.x += 0.025 * k; P.L.pos.x -= 0.025 * k; P.R.pos.z += 0.012 * k; // the right hand laid over the left
  for (const [h, s] of [[P.R, -1], [P.L, 1]]) { h.eff = 'palm'; h.a1 = 'f'; h.d1.lerp(new V3(-s * 0.75, 0.6, 0.1), k).normalize(); h.a2 = 'p'; h.d2.lerp(new V3(-s * 0.1, 0.05, 1), k).normalize(); h.grip = k > 0.5 ? 'flat' : 'relaxed'; h.pole.lerp(new V3(s * 0.55, -0.75, -0.2), k); h.hl = 0.08; }
  P.shL.y += 0.14 * push + 0.04 * k; P.shR.y += 0.14 * push + 0.04 * k; P.shL.x += 0.05 * k; P.shR.x += 0.05 * k;
  P.head.x+=.22*push; P.lean.x+=.14*k; P.lid = 0.85 * c.env4(0.9, 1.4, d - 1.4, d - 1.0); P.breath = 1.6;
  P.headFollow = mix(P.headFollow, 0.2, k); c.emit(1.2, 'stretch', {});
} });
def('stretch_side', { pen: 'free', dur: (r) => r.range(4.4, 5.6), run(c) {
  c.rig._allowWideSeatedArm = true;
  const d = c.dur, P = c.P, s = c.ch('dir', 0.5) ? 1 : -1;
  const up = c.env4(0.2, 1.2, d - 1.1, d - 0.2, ease.io, ease.io);
  const b1 = c.env4(1.0, 1.7, 2.1, 2.7, ease.io, ease.io), b2 = c.env4(2.5, 3.1, d - 1.5, d - 1.0, ease.io, ease.io);
  const bend = s * b1 - s * c.r('b2', 0.5, 0.8) * b2; // lean.z > 0 bends her towards her right (-x)
  const sway = -0.17 * bend, wide = Math.sin(Math.PI * up) * 0.22; // wide of the face on the way
  armsUp(c, up, new V3(-0.025 + sway - wide, 1.72 - 0.03 * Math.abs(bend) - 0.06 * Math.sin(Math.PI * up), -0.02), new V3(0.025 + sway + wide, 1.72 - 0.03 * Math.abs(bend) - 0.06 * Math.sin(Math.PI * up), -0.02));
  P.hl.body=.12;P.lean.z+=.34*bend; P.lean.x -= 0.12 * up; P.head.z += 0.1 * bend; P.head.x -= 0.08 * up;
  P.shL.x += 0.14 * up + 0.04 * Math.max(0, bend); P.shR.x += 0.14 * up + 0.04 * Math.max(0, -bend);
  P.lid = 0.8 * c.env4(1.0, 1.4, d - 1.5, d - 1.0); P.mouth = 0.08 * up; P.breath = 1.6;
  P.gaze.set(0, 1.8, 1.2); P.headFollow = 0.3;
  c.emit(0.9, 'chair', { kind: 'shift' }); c.emit(1.5, 'stretch', {});
} });
def('sigh_drop', { dur: (r) => r.range(2.8, 3.8), run(c) {
  const d = c.dur, P = c.P, t = c.t;
  address(c);
  const inh = c.env4(0.1, 0.85, 1.0, 1.3, ease.sine, ease.out);
  const exh = c.env4(1.0, 1.5, d - 1.0, d - 0.1, ease.out, ease.io);
  const a = c.r('a', 0.85, 1.15);
  P.shL.x += a * (0.09 * inh - 0.06 * exh); P.shR.x += a * (0.09 * inh - 0.06 * exh);
  P.head.x += -0.06 * inh + 0.13 * exh * a; P.lean.x+=-.135*inh+.155*exh; P.hip.y+=.024*inh-.028*exh;
  P.lid = Math.max(P.lid, 0.15 * inh + 0.5 * exh); P.breath = t < 1.3 ? 1.8 : 1.1;
  c.perf.mouthShape = 'ou'; c.perf.mouthW = 0.22 * c.env4(1.0, 1.2, 1.7, 2.3);
  P.R.pos.y += 0.008 * inh; P.L.pos.y += 0.008 * inh; P.headFollow = mix(P.headFollow, 0.4, exh);
  P.expr.sad = Math.max(P.expr.sad, 0.08 * exh);
  c.perf.writeActive = false;
} });
def('yawn_stifle', { dur: (r) => r.range(2.4, 3.2), run(c) {
  const d = c.dur, P = c.P; const y = c.env4(0.2, 0.9, d - 1.2, d - 0.4, ease.sine, ease.io);
  const cover=c.env4(.06,.62,d-.84,d-.12);
  blendHand(P.L,cover,c.head(.042,-.027,.148),new V3(-.92,.27,-.16),new V3(-.18,-.35,-.91),'relaxed','palm',new V3(.42,-.81,.16));
  P.mouth = 0.1 * y; c.perf.mouthShape = 'ou'; c.perf.mouthW = 0.14 * y; // the jaw held shut, lips pressed
  P.head.x -= 0.1 * y; P.head.z += c.r('tz', -0.06, 0.06) * y; P.shL.x += 0.04 * y; P.shR.x += 0.04 * y;
  P.lid = Math.max(P.lid, 0.45 * y + 0.4 * c.env4(d - 1.0, d - 0.8, d - 0.6, d - 0.35)); P.breath = 1.7;
  P.headFollow = mix(P.headFollow, 0.45, y); c.perf.writeActive = false;
  c.at(d - 0.5, () => c.rig.blinkNow(true));
} });
def('bangs_push', { dur: (r) => r.range(2.0, 2.7), run(c) {
  const d = c.dur, P = c.P, L = P.L, t = c.t; const from = c.saved('l', () => L.pos.clone());
  const a = c.head(.019,.115,.112), b=c.head(.098,.101,.046);
  const reach = c.w(0, 0.65, ease.reach), sweep = c.w(0.65, 1.15, ease.io), back = c.w(1.2, d, ease.io);
  const p = t < 0.65 ? from.clone().lerp(a, reach) : t < 1.2 ? a.clone().lerp(b, sweep) : b.clone().lerp(from, back);
  const on = t < 0.65 ? reach : t < 1.2 ? 1 : 1 - back;
  L.pos.copy(p); L.eff = 'tip'; L.a1 = 'f'; L.d1.copy(new V3(-0.25, -0.05, 1)).lerp(t < 0.65 ? new V3(-.53,.61,-.58) : new V3(-.53,.61,-.58).lerp(new V3(-0.3, 0.92, 0.2), sweep), on).normalize(); L.a2 = 'p'; L.d2.copy(new V3(0, -1, 0)).lerp(new V3(-0.1, -0.25, -0.96), on).normalize();
  L.grip = on > 0.5 ? 'wave' : 'flat'; L.pole.set(0.85, -0.45, -0.1); L.hl = 0.04;
  const e = c.env4(0.5, 0.9, 1.2, 1.7);
  P.head.z += 0.06 * e; P.head.x -= 0.05 * e; P.lid = Math.max(P.lid, 0.3 * c.env4(0.6, 0.75, 1.0, 1.15));
  const settle = c.env4(1.2, 1.35, 1.6, 1.9); P.head.y += Math.sin((t - 1.2) * TAU * 3) * 0.03 * settle; // a little shake to settle the hair
  c.perf.hairPush = t > 0.6 && t < 1.25 ? 1 : 0;
} });
def('scratch_head', { dur: (r) => r.range(2.2, 3.0), run(c) {
  const d = c.dur, P = c.P, L = P.L;
  c.rig._allowNearFaceFlex = true;
  const k = c.env4(0.05, 0.72, d - 0.78, d - 0.05, ease.io, ease.io);
  const from = c.saved('l', () => c.rig.wristFor('L', L));
  const fromD1 = c.saved('ld1', () => L.d1.clone());
  const fromD2 = c.saved('ld2', () => L.d2.clone());
  const sc = Math.sin(c.t * TAU * c.r('hz', 5, 7)) * c.env4(0.7, 0.8, d - 0.9, d - 0.8);
  const top = c.rig.headWorld(new V3(0.118 + 0.004 * sc, 0.052 + 0.006 * sc, 0.062 + 0.006 * sc));
  L.pos.lerpVectors(from, top, k);
  L.eff = 'wrist';
  L.a1 = 'f'; L.d1.copy(fromD1).lerp(new V3(-0.34, 0.88, -0.32), k).normalize();
  L.a2 = 'p'; L.d2.copy(fromD2).lerp(new V3(-0.88, -0.34, 0.30), k).normalize();
  L.grip = k > 0.45 ? 'cup' : 'relaxed';
  L.pole.set(0.38, -0.76, -0.50);
  L.hl = 0.055;
  P.head.z -= 0.08 * k; P.head.x -= 0.02 * k; P.expr.angry = Math.max(P.expr.angry, 0.07 * k); c.perf.mouthShape = 'ou'; c.perf.mouthW = 0.1 * k;
  P.gaze.lerp(c.ch('mon', 0.4) ? c.env.points.monitor : c.perf.penFix, 0.7 * k); P.headFollow = mix(P.headFollow, 0.45, k);
  c.perf.writeActive = false; c.perf.hairPush = k > 0.6 ? 1 : 0;
}, end(c) { c.rig._allowNearFaceFlex = false; } });
def('cough_cover', { dur: (r) => r.range(2.0, 2.7), run(c) {
  const d = c.dur, P = c.P, L = P.L, t = c.t; const k = c.env4(0.0, 0.45, d - 0.7, d - 0.1, ease.reach, ease.io);
  const from = c.saved('l', () => L.pos.clone());
  const n = c.ri('n', 1, 3), gap = c.r('gap', 0.28, 0.42);
  let cg = 0; for (let i = 0; i < n; i++) { const u = (t - (0.5 + i * gap)) / 0.24; if (u > 0 && u < 1) cg = Math.max(cg, u < 0.22 ? ease.out(u / 0.22) : 1 - ease.sine((u - 0.22) / 0.78)); }
  const m = hp(c, 'mouth', 0.006, -0.014, 0.045 - 0.008 * cg);
  L.pos.lerpVectors(from, m, k); L.eff = 'knuckle'; L.a1 = 'f'; L.d1.lerp(new V3(-0.8, 0.35, 0.2), k).normalize(); L.a2 = 'p'; L.d2.lerp(new V3(-0.3, -0.25, -0.9), k).normalize();
  L.grip = k > 0.4 ? 'fist' : 'relaxed'; L.pole.lerp(new V3(0.6, -0.8, 0.1), k); L.hl = 0.04;
  P.shL.x += 0.07 * cg; P.shR.x += 0.06 * cg; P.head.x += 0.12 * cg + 0.05 * k; P.lean.x += 0.05 * cg; P.hl.head = 0.06; P.hl.sh = 0.06;
  P.lid = Math.max(P.lid, cg > 0.3 ? 0.9 : 0.15 * k); P.mouth = 0.22 * cg; P.headFollow = mix(P.headFollow, 0.4, k);
  for (let i = 0; i < n; i++) c.emit(0.5 + i * gap, 'cough', { i });
  c.perf.writeActive = false;
} });
def('sleeve_adjust', { pen: 'free', dur: (r) => r.range(2.4, 3.2), run(c) {
  // the left T-shirt sleeve has ridden up: her right hand (pen put down) pinches the hem on the upper arm and tugs it
  // down, twice; the left arm comes up off the desk a little to meet it (that side is clear of her hair, so we see it)
  const d = c.dur, P = c.P, R = P.R, L = P.L; const k = c.env4(0.05, 0.85, d - 0.8, d - 0.05, ease.reach, ease.io);
  const from = c.saved('r', () => R.pos.clone());
  const tug = c.env4(0.95, 1.15, 1.2, 1.45) + c.env4(1.5, 1.7, 1.75, 2.0) * c.r('t2', 0.6, 1);
  const A = c.rig.nb('leftUpperArm').getWorldPosition(new V3()), B = c.rig.nb('leftLowerArm').getWorldPosition(new V3());
  const hem = A.clone().lerp(B, 0.5 + 0.08 * tug).add(new V3(0.045, 0.0, 0.04));
  R.pos.lerpVectors(from, hem, k); R.eff = 'tip'; R.a1 = 'f'; R.d1.lerp(new V3(0.75, -0.35, -0.55), k).normalize(); R.a2 = 'p'; R.d2.lerp(new V3(0.45, 0.1, -0.88), k).normalize();
  R.grip = k > 0.6 ? 'pinch' : 'relaxed'; R.pole.lerp(new V3(-0.4, -0.9, 0.2), k); R.hl = 0.04;
  L.pos.y += 0.02 * k; L.pos.z -= 0.025 * k; L.hl = 0.08;
  P.gaze.copy(hem); P.headFollow = 0.88; P.head.x -= 0.15 * k; P.lean.y += 0.06 * k; P.shL.x += 0.03 * tug; P.lean.z -= 0.02 * k;
  c.perf.writeActive = false;
} });

// ----- horror variants (stage-gated; see Brain.horror) -----
// every one says so on the same frame: perf 'motion' {kind, phase, music?}; stage.js plays music.distort(music)
const hfx = (c, t, kind, phase, music) => c.at(t, () => c.perf.emit('motion', { kind, phase, music }));
def('stretch_far', { pen: 'free', dur: (r) => r.range(6.2, 7.4), run(c) {
  c.rig._allowWideSeatedArm = true;
  // the ordinary stretch, then it keeps going: arms locked wide and high past their reach, the head tipped back with
  // the chin up... and the eyes do not go with it: they roll down and hold on the lens, unblinking, a long beat;
  // then she comes down as if nothing happened
  const d = c.dur, P = c.P, t = c.t;
  const up = c.env4(0.2, 1.5, d - 1.6, d - 0.6, ease.io, ease.io), far = c.env4(1.4, 2.6, d - 1.9, d - 1.2, ease.in2, ease.io);
  const side = Math.sin(Math.PI * Math.min(1, up)) * 0.2 * (1 - far);
  const tr = far > 0.9 ? Math.sin(t * 37) * 0.0015 : 0;
  const wx = 0.16 + 0.1 * far, wy = 1.74 + 0.1 * far, wz = -0.05 - 0.04 * far; // a V wide of the head: the sleeves stay off the face
  armsUp(c, up, new V3(-wx - side + tr, wy, wz), new V3(wx + side - tr, wy, wz));
  P.lean.x -= 0.22 * up + 0.07 * far; P.hip.z -= 0.02 * up; P.head.x -= 0.2 * up + 0.3 * far;
  P.shL.x += 0.09 * up + 0.02 * far; P.shR.x += 0.09 * up + 0.02 * far; // shoulders not at the ears: the sleeves stay off the jaw
  P.lid = 0.85 * c.env4(1.0, 1.4, 2.0, 2.3) * (1 - far); P.mouth = 0.18 * c.env4(1.1, 1.5, 1.9, 2.3) * (1 - far) + 0.05 * far;
  const lens = c.saved('lens', () => c.env.camPos());
  P.gaze.copy(new V3(0, 1.9, 1.2).lerp(lens, Math.min(1, far * 1.4))); P.headFollow = 0.4 * (1 - far);
  P.breath = far > 0.5 ? 0.15 : 1.6; if (far > 0.5) { P.blink = false; P.still = far; P.fixate = 'lock'; P.hl.gazeHead = 0; }
  c.emit(0.9, 'chair', { kind: 'lean_back' }); c.emit(1.7, 'stretch', {});
  hfx(c, 2.0, 'stretch_far', 'far', { kind: 'wow', sec: 3.2, depth: 0.022, hz: 0.9 }); hfx(c, d - 1.6, 'stretch_far', 'down');
} });
def('window_linger', { dur: (r) => r.range(4.8, 6.2), run(c) {
  c.rig._allowWideSeatedArm = true;
  // look_window, but when the head comes back the eyes do not: they stay on the glass, at the corners of the sockets,
  // for a beat and a half, then snap back to the page all at once
  const d = c.dur, P = c.P, t = c.t, linger = c.r('lg', 1.3, 1.9), d0 = d - linger;
  const k = c.env4(0.1, 0.8, d0 - 0.8, d0 - 0.05, ease.io, ease.io);
  const drift = new V3(Math.sin(t * 0.4) * 0.06, Math.sin(t * 0.27) * 0.04, 0);
  if (t < d0 - 0.6) { P.gaze.lerp(WINDOW_LOOK.clone().add(drift),k);P.hl.head=.078;P.hl.gazeHead=.073; P.headFollow = 0.92; }
  else if (t < d - 0.12) {
    // with the head back to the front the window itself is behind the eyes' reach (the clamp would fold them the wrong
    // way): fix them on a point the same side, as far round as eyes go, at the window's height
    P.gaze.copy(c.saved('wp', () => { const H = c.rig.nb('head').getWorldPosition(new V3()), w = c.env.points.window.clone().sub(H);
      const side = Math.sign(w.x) || -1; return H.add(new V3(side * 0.62, Math.max(-0.1, Math.min(0.12, w.y * 0.3)), 0.75)); }));
    P.hl.head=.105;P.headFollow = 0.82 * k; P.fixate = 'lock'; P.blink = false; P.hl.gazeHead = 0.35; }
  else { P.fixate = 'lock'; P.blink = false; }
  P.lean.y -= 0.14 * k; P.lean.x -= 0.04 * k; P.R.pos.y += 0.008 * k; c.perf.writeActive = false;
  if (t > d0 - 0.6 && t < d - 0.12) P.still = Math.max(P.still, 0.6);
  hfx(c, d0 - 0.05, 'window_linger', 'eyes_stay'); hfx(c, d - 0.12, 'window_linger', 'snap', { kind: 'skip', back: 0.3 });
} });
def('tuck_hidden', { dur: (r) => r.range(6, 7.2), run(c) {
  const d = c.dur, P = c.P, L = P.L, t = c.t;
  const from = c.saved('l', () => L.pos.clone());
  const hide = c.r('hide', 3.0, 4.0), t1 = 0.85, t2 = 1.45, t3 = Math.min(t2 + hide, d - 1.5);   // 收手至少 1.5 秒，不甩回来
  // the hand of hair_tuck, only it stays behind the ear
  const temple = hp(c, 'templeL', 0.016, -0.004, 0.032), ear = hp(c, 'earL', 0.022, -0.006, -0.024);
  const reach = c.w(0, t1, ease.reach), slide = c.w(t1, t2, ease.io), back = c.w(t3, d, ease.sine);
  // 先从耳后滑回鬓角，再放下来
  const off = clamp(back / 0.36, 0, 1), down = clamp((back - 0.36) / 0.64, 0, 1);
  toEar(c, from, temple.lerp(ear, t < t3 ? slide : 1 - ease.sine(off)), t < t1 ? reach : 1 - ease.io(down));
  const look = c.env4(0.1, 0.8, t3 + 0.2, d - 0.3, ease.io, ease.io);
  P.gaze.lerp(c.env.points.monitor, look); P.headFollow=mix(P.headFollow,.16,look);P.lean.y+=.05*look;if(look>.02)P.eyeSoft=EYES_ALONE;
  P.head.z -= 0.05 * c.env4(0.3, 0.9, t3, t3 + 0.6);
  if (t > t2 && t < t3) { P.still = 1; P.blink = false; P.fixate = 'lock'; P.breath = 0.2; }
  c.perf.hairPush = t > 0.6 && t < t3 ? 1 : 0; c.perf.writeActive = false;
  hfx(c, t2, 'tuck_hidden', 'hidden', { kind: 'drop', ms: Math.round(Math.min(2.6, hide - 0.4) * 1000) }); hfx(c, t3, 'tuck_hidden', 'back');
} });

// ----- director: stares -----
function stareRun(c, silent) {
  const P = c.P, k = c.env4(0, 0.52, c.dur - 0.48, c.dur, ease.io, ease.io);
  P.gaze.lerp(c.env.camPos(), k);
  P.headFollow = mix(P.headFollow, 0.96, k);
  if (k > 0.2) {
    P.fixate = 'lock';
    P.blink = false;
  }
  P.still = k;
  P.breath = mix(1, 0.2, k);
  P.head.multiplyScalar(1 - k);
  P.hl.head = Math.max(P.hl.head || 0.16, 0.16);
  P.hl.gazeHead = Math.max(P.hl.gazeHead || 0.16, 0.16);
  P.lean.z *= (1 - k);
  P.lean.y *= (1 - k);
  c.perf.writePause = false;
  c.perf.forceWrite = true;
  if (silent) c.perf.penMuted = true;
}
def('stare', { layer: 'head', dur: (r, o) => (o.ms ? o.ms / 1000 : r.range(4, 8)), run: (c) => stareRun(c, false) });
def('stare_silent', { layer: 'head', dur: (r, o) => (o.ms ? o.ms / 1000 : r.range(4, 8)), run: (c) => stareRun(c, true) });

// ---------------------------------------------------------------------------
// Idle brain: code-driven, never a fixed loop. She mostly just writes: every 25-60 s it picks a one-shot by weight,
// honouring per-clip and per-family cooldowns and never repeating any of the last 4 picks.
// The LLM only nudges it through activity (base loop) and energy.
// ---------------------------------------------------------------------------
const W_STUDY = {
  think_pen_chin: 4, tap_pen: 7, sip: 13, hair_tuck: 8, look_window: 8, look_window_long: 1.5, read_monitor: 4,
  shoulder_roll: 3, neck_stretch: 3, sit_back: 3, settle_in: 3, chin_rest: 4, lean_in: 4, erase: 5, underline: 5,
  hold_mug: 2, yawn_cover: 1.5, rub_eyes: 1, look_phone: 3, blow_cocoa: 2, check_cup: 1.2,
  click_pen: 3, eyes_up_think: 5, write_fast: 4, chin_rest_read: 1.5, scroll_monitor: 1.5, rub_hands: 0.8, doodle_small: 0.8,
};
const BIAS = {
  writing: {}, problem: { think_pen_chin: 1.3, tap_pen: 2, eyes_up_think: 2, erase: 1.6, write_fast: 0.3 },
  reading: { page_turn: 1, lean_in: 2, underline: 1.5, write_fast: 0.2 }, memorise: { eyes_up_think: 2, underline: 1.5, write_fast: 0.2 },
  typing: { read_monitor: 0.5, scroll_monitor: 2 }, break: {},
};
// motion pass 2: the study-life clips, folded into the same tables
Object.assign(W_STUDY, {
  pen_lip_tap: 3, erase_pen_end: 3.5, write_burst: 3.5, pen_twirl: 4.5, shake_hand: 2, page_smooth: 3, sip_read: 6,
  rub_temple: 2, rub_neck: 2, neck_roll_full: 1.6, stretch_forward: 1.2, stretch_side: 0.8, sigh_drop: 3.5, yawn_stifle: 1.6,
  stretch: 1, lean_back_ceiling: 0.9, bangs_push: 5, scratch_head: 3, cough_cover: 0.8, sleeve_adjust: 1.8,
});
// (a 3-min idle log had the old set still taking ~9 in 10 interludes: lift the new ones so the repertoire actually shows)
for (const k of ['erase_pen_end', 'write_burst', 'pen_twirl', 'page_smooth', 'sip_read', 'sigh_drop', 'bangs_push', 'scratch_head', 'rub_temple', 'rub_neck']) W_STUDY[k] *= 1.4;
Object.assign(BIAS.problem, { pen_lip_tap: 1.2, scratch_head: 2, erase_pen_end: 1.8, rub_temple: 1.5, sigh_drop: 1.4, write_burst: 0.5, pen_twirl: 1.5 });
Object.assign(BIAS.reading, { page_smooth: 2, sip_read: 1.6, write_burst: 0.2, erase_pen_end: 0.5 });
Object.assign(BIAS.memorise, { pen_lip_tap: 1.1, page_smooth: 1.5, write_burst: 0.3 });
BIAS.writing = { write_burst: 1.3, shake_hand: 1.5 };
// 用户：喝水可以少一点——喝水两个动作压到原来的三分之一左右，同族冷却 150 秒
W_STUDY.sip = 4; W_STUDY.sip_read = 2.5;
// the motion-pass-2 clips: the picker keeps them near 40% of interludes (Brain.newBoost), so the new repertoire shows
const NEW_CLIPS = new Set(['pen_lip_tap', 'erase_pen_end', 'write_burst', 'pen_twirl', 'shake_hand', 'page_smooth', 'sip_read', 'rub_temple', 'rub_neck', 'neck_roll_full', 'stretch_forward', 'stretch_side', 'sigh_drop', 'yawn_stifle', 'lean_back_ceiling', 'bangs_push', 'scratch_head', 'cough_cover', 'sleeve_adjust']);
// the pen-to-face pose (owner: "太乖了, 出现的太多"): both clips share 'penface' (one per 4.5 min) and keep 90 s from
// any other hand-at-the-face clip, both ways; a direct call inside that window turns into an eyes-up think (no hand)
export const PEN_FACE = new Set(['think_pen_chin', 'pen_lip_tap']);
const FACE_TOUCH = new Set(['chin_rest', 'chin_rest_read', 'rub_eyes', 'yawn_cover', 'yawn_stifle', 'rub_temple', 'cough_cover', 'bangs_push', 'facepalm_soft', 'sleepy_sway']);
// horror variants: what an ordinary clip can turn into, and which clips may glitch (freeze mid-motion / play twice)
const HORROR_SUB = { stretch: 'stretch_far', sip: 'sip_never', sip_read: 'sip_never', look_window: 'window_linger', hair_tuck: 'tuck_hidden' };
const GLITCHABLE = /^(think_pen_chin|pen_lip_tap|tap_pen|hair_tuck|bangs_push|sip|sip_read|blow_cocoa|look_window|neck_stretch|neck_roll_full|shoulder_roll|sigh_drop|scratch_head|rub_neck|rub_temple|chin_rest|erase|erase_pen_end|underline|click_pen|pen_twirl|look_phone|settle_in|sit_back|yawn_cover|rub_eyes|page_smooth)$/;

class Brain {
  constructor(perf, rng) { this.perf = perf; this.rng = rng; this.last = {}; this.fam = {}; this.recent = []; this.prev = null; this.nextGlance = rng.range(20, 50); this.lastHorror = -1e9; this.horrorLog = []; this.hist = []; this.penFaceAt = -1e9; this.touchAt = -1e9; }
  pick() {
    const p = this.perf, R = this.rng, now = p.time;
    // a beat, a stare, a peek, a game, a gaze hold, an uncanny stretch...: no interludes, only the base loop, checked again soon
    const block = p.mode !== 'study' ? '' : p.idleBlock?.() || '';
    if (p.mode === 'tablemate') return this._tablemate(now);
    if (block) {
      let base = ACTIVITIES[p.activity] || 'write'; if (base === 'chin_rest_read') base = 'read_book';
      this.prev = base; return { name: base, opts: { ms: R.range(3, 6) * 1000 } };
    }
    if (p.mode === 'break') {
      // 同一轮里不重复。点播、手机和剧情片段由 performer 先接手。
      if (!this.rests?.length) this.rests = DESK_REST_CLIPS.map(clip => clip.name);
      const i = Math.floor(R() * this.rests.length);
      const [name] = this.rests.splice(i, 1);
      this.prev = name;
      return { name, opts: { duration: R.range(32, 55) } };
    }
    if (p.writer.pageFull && this.prev !== 'page_turn' && /^(write|read)/.test(this.prev || '')) { this.prev = 'page_turn'; return { name: 'page_turn' }; }
    if (!this.prev || !this.isBase(this.prev)) {
      // back to the base loop
      const base = ACTIVITIES[p.activity] || 'write';
      let name = base;
      if (base === 'write' && R.chance(0.15)) name = 'write_think';
      if (p.energy < 0.35 && R.chance(0.25)) name = 'chin_rest_read';
      this.prev = name;
      return { name, opts: { ms: R.range(25, 60) * 1000 } };
    }
    const n = this._weighted(W_STUDY, now) || 'tap_pen';
    return this._horror(n, now);
  }
  // 同桌模式：叠着胳膊看着玩家。说话时有小动作，不说话时偶尔歪头、托腮，中间总要隔一段安静坐着；不写字
  _tablemate(now) {
    const p = this.perf, R = this.rng, was = this.prev, ready = (n, cd) => !(this.last[n] > now - cd);
    const quiet = p.tableNear > 0.5 || p.tableNearTo > 0.5;      // 贴近逼问的时候只盯着
    let n = 'act5_tablemate_idle';
    if (p.speaking && was !== 'act5_tablemate_talk' && !quiet) n = 'act5_tablemate_talk';
    else if (was === 'act5_tablemate_idle') {
      if (!quiet && ready('act5_tablemate_chin', 24) && R.chance(0.35)) n = 'act5_tablemate_chin';
      else if (ready('act5_tablemate_tilt', 9) && R.chance(0.6)) n = 'act5_tablemate_tilt';
    }
    this.last[n] = now; this.prev = n;
    return { name: n, opts: n === 'act5_tablemate_idle' ? { duration: R.range(3, 6) } : {} };
  }
  // may this clip play now? (per-clip and per-family cooldowns, the last 4 picks, idleExclude)
  faceGap(n, now = this.perf.time) {
    if (PEN_FACE.has(n)) return now - this.penFaceAt >= 270 && now - this.touchAt >= 90;
    if (FACE_TOUCH.has(n)) return now - this.penFaceAt >= 90;
    return true;
  }
  allowed(n, now = this.perf.time) {
    const m = META[n]; if (!m) return false;
    if (!this.faceGap(n, now)) return false;
    const famCd = { face: 180, drink: 150, hand: 30, think: 10, nod: 8, laugh: 20, penface: 270 };
    if (this.last[n] > now - (m.cooldown || 0)) return false;
    if (m.family && this.fam[m.family] > now - (famCd[m.family] || 0)) return false;
    return !this.recent.includes(n) && !this.perf.exclude.has(n);
  }
  // stage-gated horror: perf.horrorGate() is the story stage (3+) when a variant may happen now, else 0.
  // At most one per 2.5 min (S4+) / 4 min (S3); a substitute (stretch -> stretch_far, ...) or a glitch on an ordinary clip.
  horror(n, now = this.perf.time) {
    const p = this.perf, R = this.rng, st = p.horrorGate?.() || 0;
    if (st < 3 || now - this.lastHorror < (st >= 4 ? 150 : 240)) return { name: n };
    const sub = HORROR_SUB[n];
    if (sub && !p.exclude.has(sub) && R.chance(st >= 4 ? 0.45 : 0.22)) { this.lastHorror = now; this.horrorLog.push([Math.round(now), sub]); return { name: sub, opts: {} }; }
    if (GLITCHABLE.test(n) && R.chance(st >= 4 ? 0.22 : 0.11)) {
      const g = R.chance(0.5) ? 'freeze' : 'twice'; this.lastHorror = now; this.horrorLog.push([Math.round(now), n + ':' + g]);
      return { name: n, opts: { glitch: g } };
    }
    return { name: n };
  }
  _tables() { return { W_STUDY, BIAS }; } // dev: inspect the weights
  _horror(n, now) { const h = this.horror(n, now); this._take(h.name, now); return h; }
  isBase(n) { return n === 'write' || n === 'write_think' || n === 'read_book' || n === 'read_finger' || n === 'type_notes' || n === 'chin_rest_read'; }
  _take(n, now) { this.prev = n; this.note(n, now); return { name: n }; }
  // weight multiplier for NEW_CLIPS from their share of the last 12 interludes (target ~40%)
  newBoost() { const h = this.hist; if (h.length < 4) return 1.8; const s = h.reduce((a, b) => a + b, 0) / h.length; return s < 0.25 ? 4.5 : s < 0.35 ? 3 : s < 0.42 ? 2 : s > 0.55 ? 0.6 : 1.2; } // (live runs sat at ~15% with the milder curve: chat and director clips count too)
  note(n, now = this.perf.time) {
    if (!this.isBase(n) && n !== 'page_turn') { this.hist.push(NEW_CLIPS.has(n) ? 1 : 0); if (this.hist.length > 12) this.hist.shift(); }
    if (PEN_FACE.has(n)) this.penFaceAt = now; else if (FACE_TOUCH.has(n)) this.touchAt = now;
    this.last[n] = now; const f = META[n]?.family; if (f) this.fam[f] = now;
    this.recent.push(n); if (this.recent.length > 4) this.recent.shift();
  }
  _weighted(list, now) {
    const p = this.perf, bias = BIAS[p.activity] || {};
    const famCd = { face: 180, drink: 150, hand: 30, think: 10, nod: 8, laugh: 20, penface: 270 };
    const cands = [];
    for (const n in list) {
      const m = META[n]; if (!m) continue;
      if (this.last[n] > now - (m.cooldown || 0)) continue;
      if (m.family && this.fam[m.family] > now - (famCd[m.family] || 0)) continue;
      if (this.recent.includes(n) || p.exclude.has(n) || !this.faceGap(n, now)) continue;
      let w = list[n] * (bias[n] ?? 1);
      if (NEW_CLIPS.has(n)) w *= this.newBoost();
      if (p.energy < 0.4 && /yawn|rub_eyes|chin_rest|sleepy|sit_back|rub_temple|lean_back|sigh|neck_roll|stretch_/.test(n)) w *= 2.5;
      if (p.energy > 0.75 && /yawn|rub_eyes|sleepy|lean_back|rub_temple/.test(n)) w *= 0.3;
      cands.push([n, w]);
    }
    if (p.energy < 0.25 && !this.recent.includes('sleepy_sway') && !(this.last.sleepy_sway > now - 300)) cands.push(['sleepy_sway', 3]);
    const tot = cands.reduce((a, c) => a + c[1], 0); if (!tot) return null;
    let x = this.rng() * tot;
    for (const [n, w] of cands) { x -= w; if (x <= 0) return n; }
    return cands[cands.length - 1][0];
  }
  overlay(dt) {
    const p = this.perf;
    if (p.mode !== 'study' || !p.layers.body || !this.isBase(p.layers.body.name) || p.layers.head) return null;
    this.nextGlance -= dt;
    if (this.nextGlance > 0) return null;
    this.nextGlance = this.rng.interval(30, 90);
    const n = this.rng.chance(0.8) ? 'glance_monitor' : 'tilt_head';
    return p.exclude.has(n) ? null : n;
  }
}

// ---------------------------------------------------------------------------
// Performer: layers clips over the base posture and drives the rig each frame.
// ---------------------------------------------------------------------------
class Inst {
  constructor(perf, name, opts, fromIdle) {
    this.name = name; this.def = CLIPS[name]; this.opts = opts || {}; this.t = 0; this.params = {}; this.fired = new Set();
    const k = this.def.fixedDuration || this.def.meta.group === 'director' || this.def.meta.group === 'story' || this.opts.ms || typeof this.opts.duration === 'number' ? 1 : perf.rng.range(0.9, 1.1);
    this.dur = this.def.dur(perf.rng, this.opts) * k;
    this.fromIdle = fromIdle; this.done = false; this.resolve = null; this.ctx = new Ctx(perf, this);
    // horror glitches (opts.glitch): 'freeze' stops her dead for 2-3 s partway through, 'twice' plays the clip again, identical
    const g = this.opts.glitch;
    this.glitch = g === 'freeze' ? { kind: 'freeze', at: this.dur * perf.rng.range(0.35, 0.6), len: perf.rng.range(2, 3), on: false, done: false } : g === 'twice' ? { kind: 'twice', again: false } : null;
  }
}

// Only these beats hold a deliberately unblinking stare. Preserve the
// host's eye material across an interrupted clip or a cut to another actor.
const coldBeats=new Set([
  'perk_cold_look','rooster_jolt_locked_iris','neck_snap_hand_keeps_writing',
  'stance_contract_stillness','stance_alien_curiosity_tilt','stance_shell_rejection_glitch',
  'smirk_freeze_iris_lock','reconnect_cold_snatch_insert','sip_never',
  'lamp_flicker_frozen_listening','fourth_wall_lean_close_whisper',
  'qbox_boundary_lean_bite','twisted_perfunctory_demo','pen_hover_phantom_trace',
  'ib_crawl_lunge_snatch_blackout','ib_blackout_crawl_demand_pen',
]);
function coldStare(inst,rig,P){
  if(!inst || !coldBeats.has(inst.name))return;
  if(!inst.irisRestore){
    inst.irisRestore=rig._irisArgs?.slice()||[null];
    rig.setIrisWarp(.69,.006,.32,'cut',.49,68);
  }
  P.blink=false; P.fixate='lock'; P.eyesWide=true; P.lid=0;
  P.expr.happy=0; P.expr.relaxed=0;
  P.hl.head=.064;
}
export class Performer {
  constructor(rig, env, rng) {
    this.rig = rig; this.env = env; this.rng = rng;
    if (rig.keyboard && env.points?.keyboard) {
      env.points.keyboard.copy(rig.keyboard.position).add(new V3(0,.019,-.038));
    }
    // Host hooks, all optional (Momo uses them for its held Ib tableaux):
    //   beforePlay(name, opts) -> a refusal result, or nothing to go ahead; basePose(P, dt, special) -> true if it filled P;
    //   hairBack(lean) -> the back-hair value; rigUpdate(P, dt) -> true if it updated the rig itself; reset() on recover().
    this.hooks = {};
    this.P = makePose();
    this.leaf = new Leaf(rig, env.cfg.notebook); // the page while it turns
    this.penHome = { pos: rig.penRest.pos.clone(), q: rig.penRest.q.clone() }; this.penAside = false; // penAside: it lies beside the book (pen_aside) until she takes it again
    this.writer = new Writer(env.cfg.notebook, rng);
    this.layers = { body: null, head: null };
    this.queue = [];
    this.idleOn = true; this.mode = 'study'; this.activity = 'writing'; this.energy = 0.6; this.energyK = 1;
    this.brain = new Brain(this, rng);
    this.time = 0; this.softUntil = 0; this.paused = false;
    this.penInHand = true; this.writeActive = false; this.writePause = false; this.forceWrite = false;
    this.penFix = new V3(); this.penFixT = 0;
    this.gazeOv = null; this.exprOv = { name: 'neutral', w: 0, hl: 0.3, until: Infinity };
    this.typer = { on: false, next: 0, burst: 0, burstLen: 3, atR: new V3(), atL: new V3(), toR: new V3(), toL: new V3(), fR: [0, 0, 0, 0, 0], fL: [0, 0, 0, 0, 0], hit: [], read: 0, backspace: false };
    this.typingOn = false; this.typingOff = -1;
    this.replyDepth = 0;
    this.special = null; this.penMuted = false; this.hairPush = 0;
    this.mouthShape = null; this.mouthW = 0;
    this.throttle = {}; this.listeners = {};
    this.exclude = new Set(); // stage.idleExclude(): clips the idle brain must not pick
    this.spokeAt = -1e9;      // 她上一次出声
    this.tableNear = this.tableNearTo = 0; // 同桌模式里她贴得多近，0–2
    this.voiceAA = 0;         // stage.mouth(): mouth opening driven by her voice
    this.ph = null; this.phoneFlicks = 0; this.joltS = 0; // stage.phone: see _phoneFrame()
    this.glassOv = null; // stage.glassLook()
    rig.on('phoneland', () => this.emit('phoneDrop', { phase: 'land' })); rig.on('phonesettle', () => this.emit('phoneSettle', {}));
    rig.on('pen', (e) => this.emit('pen', e)); rig.on('cupdown', () => this.emit('cupdown', {})); rig.on('cupup', () => this.emit('cupup', {})); rig.on('pendrop', () => this.emit('pendrop', {}));
    this._fillBase(this.P); this.rig.snapAll(this.P);
  }
  on(evt, fn) { (this.listeners[evt] ||= new Set()).add(fn); return () => this.listeners[evt].delete(fn); }
  emit(evt, payload = {}) { for (const fn of [...(this.listeners[evt] || [])]) { try { fn(payload); } catch (e) { console.error('[stage]', evt, e); } } }
  emitThrottled(evt, payload, gap) { if ((this.throttle[evt] ?? -1e9) < this.time - gap) { this.throttle[evt] = this.time; this.emit(evt, payload); } }

  // the seated study posture
  _fillBase(P) {
    const cfg = this.env.cfg, nb = cfg.notebook;
    P.hinge = 0; P.hip.set(0, 0, 0); P.lean.set(0.15, 0, 0); P.head.set(0, 0, 0);
    P.headFollow = 0.72; P.eyeSoft = 0; P.fixate = 'auto'; P.shL.set(0, 0); P.shR.set(0, 0);
    for (const k in P.expr) P.expr[k] = 0;
    P.lid = 0.08; P.mouth = 0; P.breath = 1; P.noise = 1; P.blink = true; P.still = 0; P.eyesWide = false;
    Object.assign(P.hl, { body: 0.32, head: 0.2, hand: 0.13, finger: 0.07, sh: 0.2, expr: 0.25, pole: 0.3, gazeHead: 0.16 });
    P.mugHeld = 0; P.mugTip = 0; P.L.straight = P.R.straight = false; P.L.elbowSupport = P.R.elbowSupport = 0; P.cupPath=null; P.penMotion=null;
    const c = Math.cos(nb.rotY), s = Math.sin(nb.rotY);
    const lp = (lx, lz, h, out = new V3()) => out.set(nb.x + lx * c + lz * s, nb.top + h, nb.z - lx * s + lz * c);
    // her left hand on the page: the elbow out, so forearm and hand come in over the book in one line; the fingers curved and never quite still
    const ft = this.time; handFlat(P.L, lp(0.085, -0.085, 0.024), 'L', -0.5); P.L.pole.set(0.72, -0.62, -0.3); P.L.d1.y = -0.16; P.L.d2.set(-0.12, -1, -0.1);
    P.L.grip = 'rest'; P.L.hl = 0; P.L.fingers = [0, 1, 2, 3, 4].map((i) => 0.05 * Math.sin(ft * 0.43 + i * 0.7) * Math.sin(ft * 0.17 + i * 0.3));
    if (this.penInHand) { handPen(P.R, this.writer.toWorld({ ...this.writer.cur, h: Math.max(0.008, this.writer.cur.h) })); P.penHeld = 1; }
    else { handFlat(P.R, this.rig.penRest.pos.clone().add(new V3(-0.02, 0.03, -0.03)), 'R'); P.R.grip = 'relaxed'; P.penHeld = 0; }
    if (this.penAside && !this.penInHand) { lp(-0.275, -0.085, 0.064 + cfg.desk.top - nb.top, P.R.pos); lp(0.135, -0.1, 0.046, P.L.pos); } // leafing: both hands rest at the edges, off what is written
    P.R.hl = 0; P.R.fingers = null;
    P.R.grip2=P.L.grip2=null; P.R.gmix=P.L.gmix=0;
    P.gaze.copy(this.penInHand ? this.writer.toWorld(this.writer.cur) : lp(-0.06, -0.08, 0)); P.gaze.y = nb.top;
    // 休息时要回弹幕，撑起身的最后一段就把手收到键盘前，不先摸一次本子。
    const body = this.layers.body;
    if ((this.replyDepth || this.typingOn && this.mode === 'break') && !this.penInHand && !this.ph &&
        (!body || body.name === 'type_loop' || body.params.leave)) {
      P.gaze.copy(this.env.points.monitor);
      for (const side of ['L','R']) {
        const sign = side === 'L' ? 1 : -1;
        handType(P[side], this.env.points.keyboard.clone().add(new V3(.116*sign,.032,-.064)), side);
        P[side].grip = 'rest';
      }
    }
  }

  // ---- API (stage.js wraps these) ----
  play(name, opts = {}) {
    name = ALIASES[name] || name;
    // hosts may give a length in ms (Momo's director does); clips read seconds from opts.duration
    if (opts.ms != null && typeof opts.duration !== 'number') opts = { ...opts, duration: opts.ms / 1000 };
    if (PEN_FACE.has(name) && !opts.force && !this.brain.faceGap(name, this.time)) name = 'eyes_up_think';
    const def = CLIPS[name];
    if (!def) return Promise.resolve({ name, done: false, error: 'unknown' });
    // host hook: a host (Momo) can refuse or adjust a play before it starts (return a result to refuse)
    { const g = this.hooks?.beforePlay?.(name, opts); if (g) return Promise.resolve(g); }
    if (this.special?.type === 'front') this.special = null;
    if (this.special || this.rig.frozen) return Promise.resolve({ name, done: false, error: 'busy' });
    return new Promise((resolve) => {
      const item = { name, opts, resolve, prio: opts.prio ?? 5 };
      const layer = def.meta.layer === 'head' ? 'head' : 'body';
      const cur = this.layers[layer];
      if (META[name]) this.brain.note(name);
      if (layer === 'head' || opts.now || !cur || (cur.def?.alwaysInterruptible && !cur.opts?.hold) || (cur.fromIdle && (cur.def.meta.interruptible !== false))) {
        if (cur) this._stop(layer, false);
        this._start(layer, item);
      } else { this.queue.push(item); this.queue.sort((a, b) => b.prio - a.prio); }
    });
  }
  waitAtSeat(fromPlan = false) {
    this.waitingAtSeat = true;
    if (fromPlan) {
      // 全身机位切回直播间时，桌前的首帧就应是椅子还在后面、笔在纸上。
      this._fillBase(this.P);
      seatedBeforePull(this.P);
      this.rig.snapAll(this.P);
    }
    turnChair(this.env, 0, .18);
  }
  _start(layer, item, fromIdle = false) {
    if (layer === 'body' && this.waitingAtSeat) {
      this.waitingAtSeat = false;
      if (item.name === 'act1_return_knock_holder_spill') item.opts = { ...item.opts, fromSeat: true };
      else turnChair(this.env, 0);
    }
    if (item.name === 'pen_take' && this.penAside) item = { ...item, name: 'pen_back' };
    const def = CLIPS[item.name];
    if (layer === 'body') {
      if (def.pen === 'need' && !this.penInHand) { const pre = new Inst(this, this.penAside ? 'pen_back' : 'pen_take', {}, fromIdle); pre.then = item; this.layers.body = pre; return; }
      if (def.pen === 'aside' && !this.penAside) { const pre = new Inst(this, this.penInHand ? 'pen_aside' : 'pen_take', {}, fromIdle); pre.then = item; this.layers.body = pre; return; }
      // 第一幕比心之前先把笔搁下，手收回来就可以直接靠椅背。
      const freeHands = def.pen === 'free' || (item.name === 'finger_heart' && item.opts?.stayBack);
      if (freeHands && this.penInHand) { const pre = new Inst(this, 'pen_put', {}, fromIdle); pre.then = item; this.layers.body = pre; return; }
      if (item.name === 'act1_return_knock_holder_spill' && !item.opts?.fromSeat) {
        const pre = new Inst(this, 'act1_seated_lean_back', {}, fromIdle);
        pre.then = item;
        this.layers.body = pre;
        return;
      }
    }
    const inst = new Inst(this, item.name, item.opts, fromIdle); inst.resolve = item.resolve;
    this.layers[layer] = inst;
    this.env.onClip?.(item.name, true);
  }
  cancelClip(name) {
    const id=ALIASES[name] || name;
    for (const layer of ['body','head']) {
      const inst=this.layers[layer];
      if (!inst || (inst.name!==id && inst.then?.name!==id)) continue;
      // A suspended cup must land before control returns to the host.
      if (inst.def.mug && this.P.mugHeld>0) {
        inst.cancelAfterLanding=true;
      } else this._stop(layer,false);
      return true;
    }
    return false;
  }
  _stop(layer, completed) {
    const inst = this.layers[layer]; if (!inst) return;
    inst._completed = !!completed;
    this.layers[layer] = null;
    inst.ctx.completed = completed;
    try { inst.def.end?.(inst.ctx); } catch (e) { console.error(e); }
    if(inst.irisRestore) this.rig.setIrisWarp(...inst.irisRestore);
    if (!completed) { const fast = inst.def?.alwaysInterruptible || this._fastStop; this._fastStop = false; this.softUntil = this.time + (fast ? 0.09 : 0.7); if (inst.then) inst.then.resolve?.({ name: inst.then.name, done: false }); }
    if (inst.resolve) inst.resolve({ name: inst.name, done: completed });
    inst.seated?.({ name: inst.name, done: completed });
    this.env.onClip?.(inst.name, false);
  }
  get speaking() { return this.time - this.spokeAt < 0.5; }
  has(name) { return !!CLIPS[ALIASES[name] || name]; }
  layerOf(name) { const d = CLIPS[ALIASES[name] || name]; return d?.def?.meta?.layer === 'head' || d?.meta?.layer === 'head' ? 'head' : 'body'; }
  idle(on, opts = {}) { this.idleOn = !!on; if (opts.mode) this.setMode(opts.mode); if (opts.activity) this.setActivity(opts.activity); }
  setMode(m) {
    this.mode = m; this.tableNearTo = 0;
    const body = this.layers.body;
    if (!body?.fromIdle || body.def.meta.interruptible === false) return;
    if (m === 'study' && leaveDeskRest(this)) return;
    this._stop('body', false);
  }
  riseForOrder() {
    const body = this.layers.body;
    if (!body?.fromIdle || !leaveDeskRest(this)) return null;
    return this._seated(body);
  }
  _seated(body) {
    // 点播和聊天可能在同一次起身中到达，不能覆盖动作本身的完成回执。
    return body.rise ||= new Promise(resolve => { body.seated = resolve; });
  }
  async freeHandsForControls() {
    const body = this.layers.body;
    if (leaveDeskRest(this) || body?.name === 'act1_rest_phone' || body?.def.mug || body?.name === 'cup2_sip') {
      await this._seated(body);
    }
    if (!this.ph) return;
    if (this.ph.mode === 'put' || this.ph.mode === 'drop') {
      await new Promise(resolve => { this.ph.landed = resolve; });
    } else await this.phonePut({ms:1850});
  }
  async prepareReply() {
    const body = this.layers.body;
    const rise = leaveDeskRest(this);
    const occupied = body?.name === 'act1_rest_phone' || body?.def.mug || body?.name === 'cup2_sip';
    if (!rise && !occupied && this.mode !== 'break') return;
    this.replyDepth++;
    if (rise || occupied) await this._seated(body);
    return () => { this.replyDepth--; };
  }
  setActivity(name, o = {}) {
    if (o.energy != null) { this.energy = clamp(+o.energy, 0, 1); this.energyK = 0.8 + 0.4 * this.energy; }
    if (!name) return;
    if (name === 'break') { this.setMode('break'); return; }
    if (!(name in ACTIVITIES)) return;
    this.activity = name; if (this.mode === 'break') this.setMode('study');
    const b = this.layers.body;
    if (b && b.fromIdle && this.brain.isBase(b.name) && b.name !== ACTIVITIES[name]) this._stop('body', false);
  }
  typing(on) {
    if (on) {
      this.typingOff = -1;
      this.typingOn = true;
      if (this.controlsPending || this.layers.body?.name === 'type_loop') return;
      if (this.special || this.rig.frozen) return;
      const b = this.layers.body;
      // 直接叫她打字也要等手空出来。_nextBody 在落座后接手，途中取消不再敲键。
      if (leaveDeskRest(this) || b?.name === 'act1_rest_phone' || b?.def.mug || b?.name === 'cup2_sip') return;
      this.play('type_loop', { now: !b || b.fromIdle || b.def.meta.interruptible !== false, prio: 9 });
    } else if (this.typingOn) {
      this.typingOn = false;
      if (this.layers.body?.name === 'type_loop') { this.typingOff = this.time; this.pressEnter(); }
      else this.queue = this.queue.filter((q) => q.name !== 'type_loop');
    }
  }
  pressEnter() { this._key('R', 4, 1.3); this.typer.toR.set(-0.014, 0, 0.004); this.emit('key', { enter: true }); }
  // one key: the finger lifts a little, goes down, comes back; the hand gives by a millimetre or two
  _key(side, finger, force = 1) { this.typer.hit.push({ side, finger, force, t: 0 }); }
  gaze(point, o = {}) {
    if (this.gazeOv?.cam && !(point && o.cam)) this.settleUntil = this.time + 2.6; // a stare ends: back to the page slowly
    if (!point) { this.gazeOv = null; return; }
    const hold = o.hold == null ? 1200 : o.hold;
    this.gazeOv = { point, until: hold < 0 || hold === Infinity ? Infinity : this.time + hold / 1000, blink: o.blink !== false, follow: o.follow, t: 0, lock: o.blink === false, slow: o.slow, square: o.square, eyesAlone: o.eyesAlone };
  }
  expression(name, w, ms = 400, hold) {
    const face = FACES[name] || FACES.neutral;
    if (hold == null && (face.happy || face.relaxed)) hold = 1800; // a smile is a moment, not a state
    const main = Math.max(1e-3, ...['happy', 'relaxed', 'sad', 'surprised', 'angry', 'lid'].map((k) => face[k] || 0));
    const scale = w == null ? 1 : Math.min(0.65, w) / main; // cap 0.65 (was 0.5)
    this.exprOv = { name, face, scale: name === 'neutral' ? 0 : scale, hl: Math.max(0.03, ms / 1000 / 3), until: hold ? this.time + hold / 1000 : Infinity };
  }

  // 「它现在老是傻笑」: her resting face is quiet concentration. Whatever asks for a smile (expression(), a clip, a chat
  // reaction), here it becomes small (<= 0.3), short (1.2-2 s, then it fades back to neutral) and rare (one per 40 s:
  // a second one sooner is only a trace of one). smileScriptedUntil (stage expression(..., {scripted})) lifts the rate.
  // penHand('L'): she writes with her left hand. Whatever the right hand does with the pen (writing, taking it, putting it
  // down, a gesture holding it) the left hand does mirrored; at desk level the target stays where it is (the tip on the
  // line, the pen on its rest), above it the gesture is mirrored across her. The free right hand rests beside the book.
  _penMirror(P) {
    const R = P.R, L = P.L;
    if (!(P.penHeld > 0.001 || R.grip === 'pen' || R.grip === 'pinch' || R.eff === 'pen')) return;
    const t = this._pmT || (this._pmT = { R: makeHand('R'), L: makeHand('L') }); copyHand(t.R, R); copyHand(t.L, L);
    const top = this.rig.cfg?.desk?.top ?? 1.0, desk = R.pos.y < top + 0.07, hx = this.rig.nb('hips').getWorldPosition(this._pmV || (this._pmV = new V3())).x;
    copyHand(L, t.R); L.d1.x = -L.d1.x; L.d2.x = -L.d2.x; L.pole.x = -L.pole.x;
    if (!desk) L.pos.x = 2 * hx - L.pos.x;
    if (desk) { const nb = this.rig.cfg?.notebook || { x: 0.04, z: 0.42 }; handFlat(R, new V3(nb.x - 0.29, top + 0.014, nb.z + 0.05), 'R'); R.grip = 'rest'; R.hl = t.R.hl; }
    else { copyHand(R, t.L); R.d1.x = -R.d1.x; R.d2.x = -R.d2.x; R.pole.x = -R.pole.x; R.pos.x = 2 * hx - R.pos.x; }
  }
  _smileGov(P, dt) {
    const g = this.smile || (this.smile = { on: false, t: 0, quiet: 0, last: -1e9, scale: 1, len: 1.6 });
    const raw = Math.max(P.expr.happy, P.expr.relaxed * 0.7), scripted = this.time < (this.smileScriptedUntil || 0);
    if (raw > 0.04) {
      if (!g.on) {
        g.on = true; g.t = 0; g.len = this.rng.range(1.2, 2.0);
        const free = scripted || this.time - g.last >= 40;
        g.scale = free ? 1 : 0.2; if (free) g.last = this.time;
      }
      g.t += dt; g.quiet = 0;
    } else if (g.on) { g.quiet += dt; if (g.quiet > 0.5) g.on = false; }
    const env = !g.on ? 1 : g.t < g.len ? 1 : Math.max(0, 1 - (g.t - g.len) / 0.6);
    P.expr.happy = Math.min(scripted ? 0.35 : 0.3, P.expr.happy) * g.scale * env;
    P.expr.relaxed = Math.min(0.2, P.expr.relaxed) * g.scale * env;
  }

  // ---- per frame ----
  update(dt) {
    const P = this.P;
    this.rig.mouthVoice = this.voiceAA;
    if (this.paused) { this._applyGaze(0); this.rig.update(P, dt, { bodyDt: 0 }); return; }
    // freezeBody(): the body, head, breath and hands stop dead; only the eyes keep moving ('breathe': her chest still rises and falls)
    if (this.bodyFrozen) {
      const breathe = this.bodyFrozen === 'breathe';
      this._applyGaze(0); P.fixate = 'lock'; P.blink = false; P.eyesWide = true; if (breathe) { P.breath = 1; P.lid = 0; }
      this.rig.update(P, dt, { bodyDt: breathe ? dt : 0, headDt: 0 }); return;
    }
    this.time += dt; this.leaf.turn = null;
    if (this.voiceAA > 0.03) this.spokeAt = this.time;
    this.tableNear += (this.tableNearTo - this.tableNear) * (1 - Math.exp(-dt / 0.8));
    if (this.penAside && this.penInHand && this.rig._penW >= 0.999 && this.layers.body?.name !== 'pen_aside') { this.penAside = false; this.rig.penRest.pos.copy(this.penHome.pos); this.rig.penRest.q.copy(this.penHome.q); }
    const sp = this.special;
    if (sp?.type === 'peek') return this._peekFrame(dt);
    if (sp?.type === 'freeze' || sp?.type === 'slump' || this.rig.frozen) { this.typer.on = false; this.rig.update(P, dt); return; }
    // glitch 'freeze': the frame of her stops (body, head, eyes, hair); the room goes on. Then the clip carries on from there.
    const gz = this.layers.body?.glitch;
    if (gz?.on) {
      gz.left -= dt;
      if (gz.left > 0) { this.typer.on = false; P.blink = false; P.fixate = 'lock'; this.rig.update(P, dt, { bodyDt: 0, headDt: 0 }); return; }
      gz.on = false; gz.done = true; this.emit('motion', { kind: 'freeze', phase: 'end', name: this.layers.body.name });
    }
    this.rig._allowWideSeatedArm = false; this.writePause = false; this.writeActive = false; this.forceWrite = false; this.hairPush = 0; this.mouthShape = null; this.mouthW = 0;
    const wasMuted = this.penMuted; this.penMuted = false;
    if (this.basePoseHook) this.basePoseHook(P, dt);
    else this._fillBase(P);

    if (this.orchestrationDriveHook) { this.orchestrationDriveHook(P, dt); }
    else if (this.waitingAtSeat && !sp) {
      seatedBeforePull(P);
      this.writePause = true;
    }
    else if (this.hooks?.basePose?.(P, dt, sp)) { /* the host filled P */ }
    else if (sp?.type === 'front') { this._front(P); }
    else if (sp?.type === 'pose') { sp.fill(P, dt); } // stage-driven pose (breakout)
    else {
      if (!this.layers.body) this._nextBody();
      let body = this.layers.body;
      if (!this.layers.head && this.idleOn && !this.replyDepth && !this.ph && !this.noIdle) { const o = this.brain.overlay(dt); if (o) this._start('head', { name: o, opts: {} }, true); }
      const head = this.layers.head;
      if (head) head.t += dt;
      if (body) {
        this._adv(body, dt);
        // a stare keeps the hand writing: blend smoothly into writing without 1-frame wrist snap
        if (head && this.mode !== 'tablemate' && /^stare/.test(head.name) && !/^write/.test(body.name) && !body.name.startsWith('pen_') && body.def.meta.interruptible !== false) {
          this.softUntil = Math.max(this.softUntil, this.time + 0.48);
          this._stop('body', false); this._start('body', { name: this.penInHand ? 'write' : 'pen_take', opts: { ms: 20000 } }, true); body = this.layers.body; if (body) body.t = dt;
        }
        if (body) { try { body.def.run(body.ctx); } catch (e) { console.error('[clip]', body.name, e); body.done = true; body.cancelAfterLanding=true; } }
      }
      if (head) { try { head.def.run(head.ctx); } catch (e) { console.error('[clip]', head.name, e); head.done = true; head.cancelAfterLanding=true; } }
    }
    if (this.ph && !sp) this._phoneFrame(dt);
    if (sp?.type !== 'pose') this._applyGaze(dt); // out of the video (breakout) the stage owns where she looks
    // leanIn(): towards the lens, as if to see the viewer better
    const lo = sp?.type === 'pose' ? null : this.leanOv;
    if (lo) {
      if (lo.snap) { lo.k = lo.on; lo.snap = (lo.snap | 0) - 1; if (lo.hairReset) { lo.hairReset = false; this._hairReset = true; } Object.assign(P.hl, { body: 0.001, head: 0.001, gazeHead: 0.001 }); } // moved while nobody saw
      else lo.k += (lo.on - lo.k) * (1 - Math.exp(-dt / (lo.on ? 0.5 : 0.4)));
      const k = ease.io(clamp(lo.k, 0, 1)), ex = Math.max(0, (lo.amt ?? 1) - 1); // amount 1 = as before; 'close' (2): the face clearly nearer
      if (k > 0.002) {
        P.lean.x += (0.2 + 0.3 * ex) * k; P.hip.z += (0.07 + 0.24 * ex) * k; P.hip.y += (0.015 + 0.04 * ex) * k; P.head.x -= (0.1 + 0.3 * ex) * k;
        if (!this.gazeOv) { P.gaze.lerp(this.env.camPos(), k); P.headFollow = P.headFollow + (0.85 - P.headFollow) * k; }
        this.writePause = true;
      } else if (!lo.on) this.leanOv = null;
    }
    // corrupt('closer'): moved between frames, never seen moving (the stage snaps it during a black cut)
    const co = sp?.type === 'pose' ? null : this.corrOv;
    if (co) {
      if (co.snap > 0) { co.snap--; if (co.hairReset) { co.hairReset = false; this._hairReset = true; } Object.assign(P.hl, { body: 0.001, head: 0.001, gazeHead: 0.001, hand: 0.001, sh: 0.001 }); }
      P.hip.z += co.z || 0; P.hip.y += co.y || 0; P.lean.x += co.lean || 0; P.head.x += co.pitch || 0;
      if (co.pitch > 0.2) P.headFollow = Math.min(P.headFollow, 0.3); // the head stays down; the eyes come up to you
      P.still = 1; P.noise = 0; P.breath = 0.2; P.blink = false; this.writePause = true;
    }
    // turnAway(): her back half to the lens, face to the window (一二三木头人); the turn back is quicker
    const to = sp?.type === 'pose' ? null : this.turnOv;
    if (to) {
      if (to.t0 != null) { const u = clamp((performance.now() - to.t0) / Math.max(1, to.dur), 0, 1); to.k = to.from + (to.on - to.from) * ease.io(u); to.u = u; }
      else to.k += (to.on - to.k) * (1 - Math.exp(-dt / Math.max(0.02, to.fast || 0.15)));
      const k = clamp(to.k, 0, 1);
      if (to.waiters?.length && (to.u ?? 1) >= 1 && ++to.settle >= 3) { const w = to.waiters; to.waiters = []; for (const r of w) r({ name: 'turn_away', on: !!to.on, done: true }); }
      if (k > 0.002) {
        const win = this.env.points.window, far = new V3(win.x * 1.6 - 0.6, win.y + 0.35, win.z - 0.6);
        P.lean.y += 0.95 * k; P.lean.x = P.lean.x * (1 - k) + 0.04 * k; P.lean.z -= 0.05 * k; P.hip.x -= 0.03 * k; P.lid = 0; P.blink = false;
        P.gaze.lerp(far, k); P.headFollow = P.headFollow + (1 - P.headFollow) * k; P.hl.gazeHead = 0.03; P.hl.head = 0.035; P.hl.body = 0.04;
        this.writePause = true;
        const lb = to.look; // turnAway(true, {headOnly}): only the head comes round, over her shoulder, to the lens
        if (lb) {
          const u = clamp((performance.now() - lb.t0) / Math.max(1, lb.dur), 0, 1); lb.k = lb.from + (lb.on - lb.from) * ease.io(u);
          // the shoulders stay turned (a little more), the head does all of the coming round
          if (lb.k > 0.002) { P.lean.y += 0.25 * lb.k; P.lean.z -= 0.03 * lb.k; P.gaze.lerp(this.env.camPos(), lb.k); P.headFollow = 1; P.hl.gazeHead = 0.06; P.fixate = 'lock'; P.blink = false; P.eyesWide = true; }
          else if (!lb.on) to.look = null;
        }
      } else if (!to.on && !to.waiters?.length) this.turnOv = null;
    }
    // glassLook(): eyes locked on a spot on the glass (the viewer's screen), leaning in towards it; then back
    const gl = sp?.type === 'pose' || (this.turnOv && this.turnOv.on) ? null : this.glassOv;
    if (gl) {
      gl.t += dt;
      if (gl.on && gl.t * 1000 >= gl.ms) gl.on = 0;
      gl.k += (gl.on - gl.k) * (1 - Math.exp(-dt / (gl.on ? 0.5 : 0.42)));
      const k = ease.io(clamp(gl.k, 0, 1)), ke = Math.min(1, k * 1.7); // the eyes get there before the body
      if (gl.on || gl.k > 0.015) {
        P.gaze.lerp(gl.point, ke); P.headFollow += (0.9 - P.headFollow) * ke; P.hl.gazeHead = 0.22;
        if (gl.on) { P.fixate = 'lock'; P.eyesWide = true; P.still = Math.max(P.still, 0.65 * k); if (gl.t < 2) P.blink = false; }
        if (gl.lean) {
          const s = gl.side; // +1: the spot is on her left (the viewer's right)
          // towards the lens and turned to that side; the face stays beside the spot, not behind it
          P.lean.x += 0.1 * k; P.hip.z += 0.04 * k; P.hip.y += 0.006 * k; P.head.x -= 0.05 * k;
          P.lean.y += 0.15 * s * k; P.lean.z -= 0.03 * s * k; P.hip.x += 0.012 * s * k;
        }
        this.writePause = true;
      } else this._glassEnd(true);
    }
    // face
    const e = this.exprOv;
    if (this.time > e.until) this.expression('neutral', 0, 600);
    if (e.face && e.scale > 0) {
      for (const k of ['happy', 'relaxed', 'sad', 'surprised', 'angry']) if (e.face[k]) P.expr[k] = Math.max(P.expr[k], Math.min(0.5, e.face[k] * e.scale));
      if (e.face.lid) P.lid = Math.max(P.lid, e.face.lid * e.scale);
      if (e.face.tilt) P.head.z += e.face.tilt * e.scale; if (e.face.down) P.head.x += e.face.down * e.scale;
      if (e.face.ou && !this.mouthShape) { this.mouthShape = 'ou'; this.mouthW = e.face.ou * e.scale; }
      if (e.face.blank) { P.blink = false; P.noise = 0; for (const k in P.expr) P.expr[k] = 0; }
    }
    P.hl.expr = e.hl;
    // writer
    const body = this.layers.body;
    const active = (this.writeActive || this.forceWrite) && !(this.writePause && !this.forceWrite) && this.penInHand;
    const tip = this.writer.update(dt, active);
    if (body && /^write/.test(body.name) && sp?.type !== 'front') { handPen(P.R, this.writer.toWorld(tip)); if(this.layers.head?.name==='eyes_up_think')P.R.pos.y+=.062*this.layers.head.ctx.env4(0,.38,this.layers.head.dur-.45,this.layers.head.dur);
      if(this.writePause && (body.name==='write_burst'||body.name==='write_think')) P.R.pos.y+=.031;
      P.R.hl = body.name==='write_fast' ? .013 : .028; }
    this.penFixT -= dt;
    const tw = this.writer.toWorld({ s: tip.s + 0.006, t: tip.t, h: 0 });
    if (this.penFixT <= 0 || tw.distanceTo(this.penFix) > 0.03) { this.penFix.copy(tw); this.penFixT = this.rng.range(0.25, 0.8); }
    if (this.penMuted !== wasMuted) this.rig.setPenMute(this.penMuted);
    if (this.time < this.softUntil) { const hFast = (this.softUntil - this.time) <= 0.12 ? 0.045 : 0.2; P.R.hl = Math.max(P.R.hl || 0, hFast); if (!this.ph) P.L.hl = Math.max(P.L.hl || 0, hFast); }
    this._typeTick(dt); this.joltS = 0;
    this.rig.mouthShapes = { ou: this.mouthShape === 'ou' ? this.mouthW : 0, aa: this.mouthShape === 'aa' ? this.mouthW : 0 };
    for (const layer of ['head', 'body']) {
      const inst = this.layers[layer];
      if (inst && (inst.done || inst.t >= inst.dur)) {
        if (layer === 'body' && !inst.done && inst.glitch?.kind === 'twice' && !inst.glitch.again) { this._again(inst); continue; }
        const then = inst.then; this._stop(layer, !inst.cancelAfterLanding);
        if (then) this._start(layer, then, inst.fromIdle);
      }
    }
    const lc = this.leanOv && sp?.type !== 'pose' && !this.ph ? ease.io(clamp(this.leanOv.k, 0, 1)) * Math.max(0, (this.leanOv.amt ?? 1) - 1) : 0;
    this.rig.hairBack = this.hooks?.hairBack ? this.hooks.hairBack(lc) : (lc > 0.002 ? Math.min(1, lc) : 0); // the back hair lies over her back instead of spilling over the shoulder
    if (co && co.hz) for (const h of [P.R, P.L]) h.pos.z += co.hz; // her palms come with her, flat on the desk
    // hairOverFace(): the head bowed, so the hair falls in front; the eyes still find you through it
    const hf = sp?.type === 'pose' ? 0 : this.hairFaceK || 0;
    if (hf > 0.002) { P.head.x += 0.5 * hf; P.headFollow = Math.min(P.headFollow, 0.55); P.still = Math.max(P.still, hf); P.blink = false; P.eyesWide = true; }
    if (lc > 0.002) for (const h of [P.R, P.L]) { h.pos.z += 0.12 * lc; h.pole.x *= 1 - 0.7 * Math.min(1, lc); h.pole.y -= 0.45 * lc; } // close lean: hands forward on the desk, elbows down, not winged
    this._smileGov(P, dt);
    coldStare(this.layers.body,this.rig,P);
    // another clip or another writing state takes the hand over: its target may jump, and the rig has to know (rig._penReach)
    if (this._handOwner !== this.layers.body || this._handPause !== this.writePause || this._handSpecial !== sp) { this._handKey = (this._handKey || 0) + 1; this._handOwner = this.layers.body; this._handPause = this.writePause; this._handSpecial = sp; }
    P.R.key = P.L.key = this._handKey;
    if (this.penHand === 'L') this._penMirror(P);
    if (!this.hooks?.rigUpdate?.(P, dt)) this.rig.update(P, dt); // host hook: e.g. a frozen tableau updates without time
    if (body?.afterPose) {
      const contact = body.afterPose;
      body.afterPose = null;
      try { contact(); } catch (e) { console.error("[clip contact]", body.name, e); body.done = body.cancelAfterLanding = true; }
    }
    this.leaf.follow();
    if (this._hairReset) { this._hairReset = false; this.rig.resetPhysics?.(); } // a snapped pose would fling the hair
  }
  _adv(inst, dt) {
    const g = inst.glitch;
    if (g?.kind === 'freeze' && !g.done && !g.on && inst.t + dt >= g.at) {
      inst.t = g.at; g.on = true; g.left = g.len;
      this.emit('motion', { kind: 'freeze', phase: 'start', name: inst.name, ms: Math.round(g.len * 1000), music: { kind: 'stutter', len: 0.5, n: Math.max(3, Math.round(g.len / 0.5)) } });
      return;
    }
    inst.t += dt;
  }
  // glitch 'twice': the same clip again from its first frame, with the same random choices and start points
  _again(inst) {
    try { inst.def.end?.(inst.ctx); } catch (e) { console.error(e); }
    const cp = (v) => (v && v.isVector3 ? v.clone() : Array.isArray(v) ? v.map(cp) : v);
    const a = new Inst(this, inst.name, inst.opts, inst.fromIdle);
    a.dur = inst.dur; for (const k in inst.params) a.params[k] = cp(inst.params[k]);
    a.glitch = { kind: 'twice', again: true }; a.resolve = inst.resolve;
    this.layers.body = a;
    this.emit('motion', { kind: 'twice', phase: 'again', name: inst.name, music: { kind: 'skip', back: Math.min(8, inst.dur) } });
  }
  // ---- glassLook (stage.glassLook) ----
  glassLook(point, o = {}) {
    this._glassEnd(false);
    const g = { point, side: o.side || 1, ms: o.ms ?? 7000, lean: o.lean !== false, k: 0, on: 1, t: 0, res: null };
    this.glassOv = g;
    if (this.layers.head) this._stop('head', false);
    return new Promise((res) => { g.res = res; });
  }
  glassStop() { if (this.glassOv) this.glassOv.on = 0; }
  _glassEnd(done) { const g = this.glassOv; if (!g) return; this.glassOv = null; g.res?.({ name: 'glass_look', done }); }

  // ---- phone (stage.phone.*) ----
  // An overlay on whatever the body layer does: it owns the left hand, P.phoneHeld/phoneMix, and the gaze
  // (gaze() overrides, i.e. headTo/lookPast/startle, still win). Modes: pick -> hold -> put | drop.
  get phoneHolding() { const h = this.ph; return !!h && (h.mode === 'hold' || (h.mode === 'pick' && h.t >= h.tGrab) || (h.mode === 'put' && h.t < h.tRel)); }
  _phoneEnd(key, v) { const h = this.ph; const f = h && h[key]; if (f) { h[key] = null; f(v); } }
  _phoneRead(read, o = {}) {
    const h = this.ph; this._phoneEnd('readRes', { name: 'phone_' + h.read, done: false, flicks: h.nFlicks });
    h.read = read; h.readT = 0; h.readMs = o.ms; h.auto = !!o.auto; h.maxFlicks = o.flicks ?? Infinity; h.nFlicks = 0; h.nextFlick = this.rng.range(0.6, 1.2);
  }
  phonePick(o = {}) {
    if (this.ph?.mode === 'hold' || this.ph?.mode === 'pick') return Promise.resolve({ name: 'phone_pick', done: true, already: true });
    if (this.special || this.rig.frozen || this.rig.phoneState === 'fall') return Promise.resolve({ name: 'phone_pick', done: false, error: 'busy' });
    const d = clamp((o.ms ?? 1900) / 1000, 1.6, 2.2), R = this.rig;
    const hand = R.nb('leftHand');
    this.ph = { mode: 'pick', t: 0, dur: d, tReach: d * 0.36, tGrab: d * 0.46, read: 'still', readT: 0, nFlicks: 0, flickT: -1, flickK: 0, ty: 0, k: 1,
      fromPos: R.effectorWorld('L', 'phone'), fromQ: hand.getWorldQuaternion(new Q()), res: null, readRes: null };
    const b = this.layers.body; if (b && b.def.meta.interruptible !== false && b.name !== 'type_loop' && !b.def.mug) this._stop('body', false);
    if (this.layers.head) this._stop('head', false);
    this.emit('phoneUp', {});
    return new Promise((res) => { this.ph.res = res; });
  }
  phoneScroll(o = {}) {
    const h = this.ph; if (!h || h.mode === 'put' || h.mode === 'drop') { const p = Promise.resolve({ name: 'phone_scroll', done: false }); return { promise: p, stop() {} }; }
    this._phoneRead('scroll', { ms: o.ms, auto: o.auto !== false, flicks: o.flicks });
    const promise = new Promise((res) => { h.readRes = res; });
    const me = h.readRes;
    return { promise, stop: () => { if (this.ph === h && h.readRes === me) { this._phoneEnd('readRes', { name: 'phone_scroll', done: true, flicks: h.nFlicks }); h.read = 'still'; } } };
  }
  phoneWatch(o = {}) {
    const h = this.ph; if (!h || h.mode === 'put' || h.mode === 'drop') return Promise.resolve({ name: 'phone_watch', done: false });
    this._phoneRead('watch', { ms: o.ms ?? 6000 });
    return new Promise((res) => { h.readRes = res; });
  }
  phoneLaugh(ms = 1800) { if (this.ph?.mode === 'hold') this.phLaugh = { t: 0, d: Math.max(0.8, ms / 1000) }; }
  phoneFlick() {
    const h = this.ph; if (!h || h.mode === 'put' || h.mode === 'drop') return Promise.resolve({ name: 'phone_flick', done: false });
    h.flickT = 0; const i = ++this.phoneFlicks; h.nFlicks++;
    this.emit('phoneFlick', { i });
    return new Promise((res) => setTimeout(() => res({ name: 'phone_flick', i, done: true }), 350));
  }
  phonePut(o = {}) {
    const h = this.ph; if (!h || (h.mode !== 'hold' && h.mode !== 'pick')) return Promise.resolve({ name: 'phone_put', done: false });
    this._phoneEnd('res', { name: 'phone_pick', done: false }); this._phoneEnd('readRes', { name: 'phone_' + h.read, done: false, flicks: h.nFlicks });
    const d = clamp((o.ms ?? 2000) / 1000, 1.8, 2.6), hand = this.rig.nb('leftHand'); // 手心从朝上翻到朝下，太快就成了甩
    Object.assign(h, { mode: 'put', t: 0, dur: d, tDown: d * 0.58, tTouch: d * 0.69, tRel: d * 0.77, fromPos: this.rig.effectorWorld('L', 'phone'), fromQ: hand.getWorldQuaternion(new Q()), mix0: this.P.phoneMix, flickT: -1 });
    // the way down goes through "screen up, flat" (tip the screen from her eyes to the ceiling, then turn it on the
    // desk): a straight slerp to the desk pose swung the screen round to the lens on the way
    { const n = new V3(); this.rig.phoneScreenWorld(new V3(), n); h.flatQ = new Q().setFromUnitVectors(n.normalize(), new V3(0, 1, 0)).multiply(h.fromQ); }
    return new Promise((res) => { h.res = res; });
  }
  phoneDrop(o = {}) {
    const h = this.ph; if (!h || (h.mode !== 'hold' && h.mode !== 'pick')) return Promise.resolve({ name: 'phone_drop', done: false });
    this._phoneEnd('res', { name: 'phone_pick', done: false }); this._phoneEnd('readRes', { name: 'phone_' + h.read, done: false, flicks: h.nFlicks });
    const hand = this.rig.nb('leftHand');
    Object.assign(h, { mode: 'drop', t: 0, dur: 1.15, fromPos: this.rig.effectorWorld('L', 'phone'), fromQ: hand.getWorldQuaternion(new Q()), land: o.land, released: false, flickT: -1, still: !!o.still });
    return new Promise((res) => { h.res = res; });
  }
  // world pose of the hand that holds the phone in front of her chest, screen to her eyes
  _phoneHoldPose(sw = 0, flick = 0) {
    const R = this.rig, ch = R.nb('upperChest') || R.nb('chest'), h = this.ph;
    const C = ch.localToWorld(new V3(0.065, 0.045, 0.245));
    const t = this.time;
    C.x += Math.sin(t * 1.9) * 0.0025 * sw + Math.sin(t * 0.83 + 1) * 0.002 * sw; C.y += Math.sin(t * 1.37 + 2) * 0.002 * sw + 0.006 * flick; C.z -= 0.004 * flick;
    C.y -= 0.055 * h.ty; C.z += 0.035 * h.ty; C.x += 0.02 * h.ty; // typing: lowered, resting near the desk edge
    C.y += 0.02 * this.joltS; C.z -= 0.012 * this.joltS;
    const E = R.headWorld(new V3(0, 0.062, 0.075));
    const n = E.clone().sub(C).normalize();
    // tilt it a little further back than straight at her eyes (reading posture), more while typing
    // top edge: away from her and up (well defined whether the phone is upright or lying flat)
    const fwd = new V3(0, 0, 1).applyQuaternion(ch.getWorldQuaternion(new Q())); fwd.y = 0; fwd.normalize(); const ref = fwd.add(new V3(0, 0.8, 0)).normalize();
    const upIn = () => ref.clone().sub(n.clone().multiplyScalar(n.dot(ref))).normalize();
    let u = upIn();
    const back = 0.12 + 0.35 * h.ty - 0.11 * flick;
    n.applyAxisAngle(new V3().crossVectors(u, n).normalize(), -back); u = upIn();
    const roll = -0.12 + 0.06 * flick; u.applyAxisAngle(n, roll); // top edge leans a little in, towards her middle
    const x = new V3().crossVectors(u, n);
    const qPhone = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, u, n));
    const qHand = qPhone.multiply(R.phoneGrip.q.clone().invert());
    return { pos: C, q: qHand };
  }
  _setL(pos, q, eff, grip) {
    const L = this.P.L; L.pos.copy(pos); L.eff = eff; L.a1 = 'f'; L.d1.set(1, 0, 0).applyQuaternion(q); L.a2 = 'p'; L.d2.set(0, -1, 0).applyQuaternion(q);
    L.pole.set(0.75, -0.55, -0.25); L.grip = grip; L.grip2 = null; L.gmix = 0; L.fingers = null;
  }
  _phoneGrab() { // hand pose that has the phone pinched where it lies
    const R = this.rig, q = R.phoneDesk.q.clone().multiply(R.pinchFor().q.clone().invert()); // face up or face down
    return { pos: R.phoneDesk.pos.clone(), q };
  }
  _phoneFrame(dt) {
    const h = this.ph, P = this.P, R = this.rig;
    h.t += dt;
    const body = this.layers.body, typing = body?.name === 'type_loop', jolt = body?.name === 'jolt';
    h.ty += ((typing && h.mode === 'hold' ? 1 : 0) - h.ty) * (1 - Math.exp(-dt / 0.35));
    // reading: auto flicks, and the timers of scroll/watch
    if (h.mode === 'hold') {
      h.readT += dt;
      if (h.read === 'scroll' && h.auto && !typing) { h.nextFlick -= dt; if (h.nextFlick <= 0 && h.nFlicks < h.maxFlicks) { this.phoneFlick(); h.nextFlick = this.rng.range(1.2, 2.4); } }
      if (h.read !== 'still' && ((h.readMs != null && h.readT * 1000 >= h.readMs) || (h.read === 'scroll' && h.nFlicks >= h.maxFlicks && h.flickT < 0))) {
        this._phoneEnd('readRes', { name: 'phone_' + h.read, done: true, flicks: h.nFlicks }); h.read = 'still';
      }
    }
    // thumb flick: quick press up the glass, slower return (~350 ms)
    let f = 0;
    if (h.flickT >= 0) { h.flickT += dt; const u = h.flickT; f = u < 0.11 ? ease.out2(u / 0.11) : u < 0.35 ? 1 - ease.sine((u - 0.11) / 0.24) : 0; if (u >= 0.35) h.flickT = -1; }
    h.flickK = f;
    const sway = h.read === 'watch' ? 0.35 : 1;
    const hold = () => this._phoneHoldPose(sway, f);
    const lookPhone = () => { if (!typing && !jolt) { P.gaze.copy(R.phoneScreenWorld(new V3())); P.headFollow = 0.85; P.head.x += 0.05; P.lean.x += 0.03; } };
    this.writeActive = false; this.writePause = true;
    P.L.hl = 0.09;
    if (h.mode === 'pick') {
      const d = h.dur, t = h.t, g = this._phoneGrab(), H = hold();
      const above = g.pos.clone().add(new V3(-0.01, 0.035, -0.02));
      if (t < h.tReach) { const k = ease.reach(t / h.tReach); this._setL(h.fromPos.clone().lerp(above, k), h.fromQ.clone().slerp(g.q, ease.io(t / h.tReach)), 'phone', k > 0.6 ? 'loose' : 'rest'); P.L.hl = 0.07; }
      else if (t < h.tGrab) { const k = ease.io((t - h.tReach) / (h.tGrab - h.tReach)); this._setL(above.lerp(g.pos, k), g.q, 'phone', k > 0.55 ? 'pinch' : 'loose'); P.L.hl = 0.05; }
      else {
        const k = ease.io(clamp((t - h.tGrab - 0.06) / (d - h.tGrab - 0.06), 0, 1));
        const p = g.pos.clone().lerp(H.pos, k); p.y += Math.sin(Math.PI * k) * 0.02;
        this._setL(p, g.q.clone().slerp(H.q, k), 'phone', k > 0.5 ? 'phone' : 'pinch');
        P.L.hl = 0.07;
      }
      P.phoneHeld = clamp((t - h.tGrab + 0.03) / 0.12, 0, 1);
      P.phoneMix = clamp((t - h.tGrab - 0.1) / (d - h.tGrab - 0.3), 0, 1);
      // lean over to reach it, back up with it
      const lk = ease.sine(clamp(t / h.tReach, 0, 1)) * (1 - ease.io(clamp((t - h.tGrab) / (d - h.tGrab), 0, 1)));
      P.lean.x += 0.07 * lk; P.lean.y += 0.13 * lk; P.lean.z -= 0.08 * lk; P.shL.y += 0.07 * lk; P.shL.x -= 0.02 * lk;
      if (t < h.tGrab + 0.15) { P.gaze.copy(R.phoneDesk.pos); P.headFollow = 0.62; } else lookPhone();
      if (t >= d) {
        h.mode = 'hold'; h.readT = 0; P.phoneHeld = 1; P.phoneMix = 1;
        this._phoneEnd('res', { name: 'phone_pick', done: true });
      }
      return;
    }
    if (h.mode === 'hold') {
      const H = hold();
      this._setL(H.pos, H.q, 'phone', 'phone');
      P.phoneHeld = 1; P.phoneMix = 1;
      if (f > 0) P.L.fingers = [f, 0, 0, 0, 0];
      if (h.read === 'watch') { P.still = Math.max(P.still, 0.45); P.breath = Math.min(P.breath, 0.7); }
      lookPhone();
      // a stifled laugh at something on the screen (phonebreak.js): shoulders shake in little bursts, head dips, the
      // phone shakes with them; the smile itself comes from expression()
      const lg = this.phLaugh;
      if (lg) {
        lg.t += dt; const u = lg.t / lg.d; if (u >= 1) this.phLaugh = null;
        else {
          const env = Math.sin(Math.PI * Math.min(1, u * 1.6)) * (u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1);
          const sh = Math.max(0, Math.sin(lg.t * TAU * 4.6)) * (0.6 + 0.4 * Math.sin(lg.t * 2.3)) * env;
          P.shL.y += 0.016 * sh; P.shR.y += 0.016 * sh; P.head.x += 0.05 * env + 0.012 * sh; P.lean.x += 0.025 * env;
          P.breath = Math.max(P.breath, 1.4); P.lid = Math.max(P.lid, 0.35 * env);
        }
      }
      if (jolt) { P.gaze.copy(R.phoneScreenWorld(new V3())); }
      return;
    }
    if (h.mode === 'put') {
      const d = h.dur, t = h.t, g = this._phoneGrab(), above = g.pos.clone().add(new V3(-0.01, 0.03, -0.02));
      if (t < h.tDown) {
        const k = ease.io(t / h.tDown); const p = h.fromPos.clone().lerp(above, k); p.y += Math.sin(Math.PI * k) * 0.015;
        const q = h.flatQ ? (k < 0.55 ? h.fromQ.clone().slerp(h.flatQ, ease.io(k / 0.55)) : h.flatQ.clone().slerp(g.q, ease.io((k - 0.55) / 0.45))) : h.fromQ.clone().slerp(g.q, k);
        this._setL(p, q, 'phone', k > 0.5 ? 'pinch' : 'phone');
        P.L.hl = 0.16; // 翻手腕慢半拍，不然小臂拧到头会一下甩过去
      }
      else if (t < h.tTouch) { const k = ease.io((t - h.tDown) / (h.tTouch - h.tDown)); this._setL(above.lerp(g.pos, k), g.q, 'phone', 'pinch'); P.L.hl = 0.05; }
      else if (t < h.tRel) { this._setL(g.pos, g.q, 'phone', 'pinch'); P.L.hl = 0.05; }
      else { const k = ease.io((t - h.tRel) / (d - h.tRel)); const p = g.pos.clone().add(new V3(-0.03, 0.03, -0.05)); this._blendOut(p, g.q, 1 - k, 'relaxed'); }
      P.phoneMix = h.mix0 * (1 - clamp(t / (h.tDown * 0.9), 0, 1));
      P.phoneHeld = 1 - clamp((t - h.tRel + 0.04) / 0.08, 0, 1);
      const lk = ease.sine(clamp(t / h.tDown, 0, 1)) * (1 - ease.io(clamp((t - h.tRel) / (d - h.tRel), 0, 1)));
      P.lean.x += 0.07 * lk; P.lean.y += 0.13 * lk; P.lean.z -= 0.08 * lk; P.shL.y += 0.07 * lk;
      if (t < h.tRel) { P.gaze.copy(R.phone.position); P.headFollow = 0.6; }
      if (t >= d) { this.ph = null; P.phoneHeld = 0; P.phoneMix = 0; this.emit('phoneDown', {}); this._phoneEnd2(h, { name: 'phone_put', done: true }); }
      return;
    }
    if (h.mode === 'drop') {
      const t = h.t, d = h.dur;
      // the hand jerks up and back off it, fingers flung open; holds there, shaking a little, then sinks
      const jerk = t < 0.09 ? ease.out2(t / 0.09) : 1;
      const p = h.fromPos.clone().add(new V3(0.012, 0.05, -0.035).multiplyScalar(jerk));
      if (t > 0.09) { const tr = Math.exp(-(t - 0.09) * 2.5) * 0.0018; p.x += Math.sin(t * 61) * tr; p.y += Math.sin(t * 47 + 1) * tr; }
      const q = h.fromQ.clone().multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), -0.35 * jerk));
      if (!h.released && t >= 0.045) {
        h.released = true; R.dropPhone(h.land || {}); this.emit('phoneRelease', {});
      }
      // the hand only hangs in the air for a beat (a 0.75 s hold read as the rig stuck with the arm out): it sinks from 0.3 s
      const k = 1 - ease.io(clamp((t - 0.3) / (d - 0.3), 0, 1));
      this._blendOut(p, q, k, t >= 0.03 ? 'splay' : 'phone');
      P.L.hl = t < 0.2 ? 0.03 : 0.12;
      P.phoneHeld = h.released ? 0 : 1; P.phoneMix = 1;
      // flinch
      const s = (t < 0.07 ? ease.out(t / 0.07) : 1 - ease.sine(clamp((t - 0.07) / 1.3, 0, 1)));
      // still (lore §6.4): she copies a startle and gets it wrong. Shoulders and hand jerk; head, face and eyes stay on the lens, no blink
      P.shL.x += 0.13 * s; P.shR.x += 0.08 * s; P.hl.sh = Math.min(P.hl.sh, 0.04); P.hl.body = Math.min(P.hl.body, 0.08);
      if (!h.still) { P.lean.x -= 0.05 * s; P.head.x -= 0.05 * s; P.expr.surprised = Math.max(P.expr.surprised, 0.35 * s); P.blink = t > 0.5; } else P.blink = false;
      if (!this.gazeOv && !h.still) { P.gaze.copy(R.phone.position); P.headFollow = 0.5; P.fixate = 'lock'; }
      if (t >= d) { this.ph = null; P.phoneHeld = 0; P.phoneMix = 0; this._phoneEnd2(h, { name: 'phone_drop', done: true }); }
    }
  }
  _phoneEnd2(h, v) { h.landed?.(); const f = h.res; h.res = null; f?.(v); }
  // hand from the phone pose (k=1) back to whatever the body layer wants (k=0)
  _blendOut(pos, q, k, grip) {
    const L = this.P.L, R = this.rig;
    if (k >= 0.999) { this._setL(pos, q, 'phone', grip); return; }
    if (k <= 0.001) return; // the body layer's hand as it is
    // blend in wrist space: the two poses use different effectors
    const qb = R._handFrameQuat('L', L, new Q());
    const wb = L.pos.clone().sub(R._effLocal('L', L.eff, new V3()).applyQuaternion(qb));
    const wp = pos.clone().sub(R._effLocal('L', 'phone', new V3()).applyQuaternion(q));
    const poleB = L.pole.clone(), gripB = L.grip;
    this._setL(wb.lerp(wp, k), qb.slerp(q, k), 'wrist', k > 0.4 ? grip : gripB);
    L.pole.lerpVectors(poleB, L.pole, k);
  }

  _applyGaze(dt) {
    const g = this.gazeOv, P = this.P;
    if (!g || this.time > g.until) {
      if (g) { if (g.cam) this.settleUntil = this.time + 2.6; this.gazeOv = null; }
      if (this.time < (this.settleUntil || 0)) { P.hl.gazeHead = Math.max(P.hl.gazeHead || 0, 0.62); P.hl.head = Math.max(P.hl.head, 0.5); } // a small, slow settle, never a swing
      return;
    }
    g.t += dt; const pt = typeof g.point === 'function' ? g.point() : g.point;
    P.gaze.copy(pt); P.headFollow = g.follow ?? (g.lock ? 0.95 : 0.6); P.eyeSoft = g.eyesAlone ? EYES_ALONE : 0;
    if (g.slow) P.hl.gazeHead = g.slow; // headTo(): a slow, deliberate turn
    if (g.snap > 0) { g.snap--; P.hl.gazeHead = 0.001; P.hl.head = 0.001; } // already looking when the frame appears
    if (g.square) { P.head.x *= 0.15; P.head.y *= 0.15; P.lean.x = Math.min(P.lean.x, 0.12); } // face fully up to the target
    if (!g.blink) { P.blink = false; P.fixate = 'lock'; P.still = Math.max(P.still, clamp(g.t / 0.4, 0, 1)); P.breath = Math.min(P.breath, 0.35); }
    if (!this.forceWrite && !g.lock) this.writePause = true;
  }
  _nextBody() {
    if (this.controlsPending) return;
    if (this.queue.length) { const it = this.queue.shift(); this._start('body', it); return; }
    if (this.typingOn) { this._start('body', { name: 'type_loop', opts: {} }); return; }
    if (this.ph && (this.ph.mode === 'pick' || this.ph.mode === 'hold')) { this._start('body', { name: 'phone_hold', opts: {} }, true); return; }
    if (!this.idleOn || this.replyDepth) return;
    if (this.mode === 'break' && (this.idleBlock?.() || this.noIdle || this.layers.head)) return;
    if ((this.leanOv?.on && (this.leanOv.amt ?? 1) > 1) || this.noIdle) { // leaning in close to stare (or a corruption running): hands stay on the desk, no interludes
      let base = ACTIVITIES[this.activity] || 'write'; if (base === 'chin_rest_read') base = 'read_book'; // the hand off her face
      this.brain.prev = base; this._start('body', { name: base, opts: { ms: 4000 } }, true); return;
    }
    const n = this.brain.pick();
    this._start('body', { name: n.name, opts: n.opts || {} }, true);
  }
  _typeTick(dt) {
    const T = this.typer, R = this.rng, k = 1 - Math.exp(-dt * 7);
    T.read += dt * 0.6; T.fR.fill(0); T.fL.fill(0);
    T.atR.lerp(T.toR, k); T.atL.lerp(T.toL, k); // the hands wander over the keys, they do not jump to each one
    for (const h of T.hit) {
      h.t += dt;
      const u = h.t < 0.05 ? -0.35 * Math.sin(Math.PI * h.t / 0.05) : Math.sin(Math.PI * clamp((h.t - 0.05) / 0.11, 0, 1));
      T['f' + h.side][h.finger] += 0.26 * h.force * u; T['at' + h.side].y = -0.0016 * h.force * Math.max(0, u);
    }
    T.hit = T.hit.filter((h) => h.t < 0.16);
    if (!T.on) { T.next = Math.min(T.next, R.range(0.1, 0.3)); T.toR.set(0, 0, 0); T.toL.set(0, 0, 0); return; }
    T.next -= dt; if (T.next > 0) return;
    if (T.backspace) { this._key('R', 4); T.toR.set(-0.014, 0, 0.012); this.emit('key', { backspace: true }); T.next = R.range(0.11, 0.16); return; }
    const right = R.chance(T.burst % 2 === 0 ? 0.6 : 0.4), space = T.burst >= T.burstLen;
    if (space) { this._key('R', 0, 0.7); T.burst = 0; T.burstLen = R.int(2, 6); for (const v of [T.toR, T.toL]) v.set(R.range(-0.007, 0.007), 0, R.range(-0.006, 0.008)); }
    else { this._key(right ? 'R' : 'L', R.pick([1, 1, 2, 2, 3, 4])); T.burst++; }
    this.emit('key', { space });
    T.next = space ? (R.chance(0.15) ? R.range(0.6, 1.4) : R.range(0.12, 0.45)) : R.range(0.07, 0.16);
  }

  // coming back to a hidden tab: she is simply further along, no catch-up
  jump() {
    for (const l of ['head', 'body']) if (this.layers[l]?.fromIdle) this._stop(l, false);
    const fresh = this.rng.chance(0.3); if (fresh) this.writer.newPage();
    this.writer.col = this.rng.range(0, this.writer.lineLen); this.writer.cur.s = this.writer.col;
    this.emit('jump', { newPage: fresh });
    this.softUntil = 0;
    this._fillBase(this.P); this.rig.snapAll(this.P);
  }

  // ---- special states ----
  // holds: the part after `stop` in that many stop-motion jumps (else 6 a second); still: once there, no sway, no drift
  beginPeek({ from, to, dur, blink, resolve, solution, stop, blank, drift, holds, still }) {
    if (this.layers.head) this._stop('head', false);
    this.typer.on = false;
    const mode = solution && solution.handsMode;
    for (const sd of ['R', 'L']) {
      const h = to[sd], pos = h.pos.clone();
      if (mode === 'keep') { h.pos.copy(this.rig.s[sd].wrist.x); h.eff = 'wrist'; continue; } // subtle peek: hands stay put
      if (mode === 'desk') handFlat(h, pos, sd); else handHang(h, sd, pos);
      h.pos.copy(this.rig.wristFor(sd, h)); h.eff = 'wrist';
    }
    this.special = { type: 'peek', from, to, dur, t: 0, blink, back: false, resolve, resolved: false, stop: stop || 0, blank: !!blank, drift: drift || null, holds: holds || 0, still: !!still };
  }
  endPeek(dur, resolve) {
    const sp = this.special; if (!sp || sp.type !== 'peek') { resolve?.({ name: 'unpeek', done: false }); return; }
    const from = makePose(); copyPose(from, this.P);
    from.hip.copy(this.rig.s.hip.x); from.lean.copy(this.rig.s.lean.x); from.head.copy(this.rig.s.head.x); from.gaze.copy(this.rig.s.gazeHead.x);
    for (const sd of ['R', 'L']) { from[sd].pos.copy(this.rig.s[sd].wrist.x); from[sd].eff = 'wrist'; }
    const to = makePose(); this._fillBase(to);
    for (const sd of ['R', 'L']) { to[sd].pos.copy(this.rig.wristFor(sd, to[sd])); to[sd].eff = 'wrist'; }
    if (!sp.resolved) { sp.resolved = true; sp.resolve?.({ name: 'peek', done: true }); }
    this.special = { type: 'peek', from, to, dur, t: 0, blink: true, back: true, resolve, resolved: false };
  }
  _peekFrame(dt) {
    const sp = this.special, P = this.P;
    sp.t += dt;
    let u = clamp(sp.t / sp.dur, 0, 1);
    if (sp.stop && !sp.back && u > sp.stop && u < 1) u = sp.holds ? sp.stop + (Math.floor(((u - sp.stop) / (1 - sp.stop)) * sp.holds) / sp.holds) * (1 - sp.stop) : sp.stop + Math.floor((u - sp.stop) * sp.dur * 6) / (sp.dur * 6);
    const k = ease.smoother(u);
    const from = sp.from, to = sp.to;
    P.hip.lerpVectors(from.hip, to.hip, k); P.lean.lerpVectors(from.lean, to.lean, k); P.head.lerpVectors(from.head, to.head, k);
    P.gaze.lerpVectors(from.gaze, to.gaze, Math.min(1, k * 1.6)); P.headFollow = mix(from.headFollow, to.headFollow, k);
    for (const sd of ['R', 'L']) {
      const a = from[sd], b = to[sd], h = P[sd];
      h.pos.lerpVectors(a.pos, b.pos, k); h.eff = 'wrist'; h.a1 = b.a1; h.d1.copy(b.d1); h.a2 = b.a2; h.d2.copy(b.d2); h.pole.copy(b.pole); h.grip = b.grip; h.hl = 0.02; h.fingers = null;
    }
    Object.assign(P.hl, { body: 0, head: 0.02, gazeHead: 0.02, hand: 0.02, pole: 0.05 });
    P.penHeld = this.penInHand ? 1 : 0; P.mugHeld = 0;
    if (!sp.back) {
      P.blink = sp.blink; P.fixate = 'lock'; P.still = 1; P.breath = sp.still ? 0.04 : 0.25 + 0.4 * k; P.noise = 0;
      if (sp.blank) { for (const e in P.expr) P.expr[e] = 0; P.lid = 0; P.eyesWide = true; P.blink = false; }
      if (k >= 1 && !sp.still) {
        const t = sp.t; P.head.z += Math.sin(t * 0.7) * 0.012; P.head.y += Math.sin(t * 0.43 + 1) * 0.008; P.lean.x += Math.sin(t * 0.9) * 0.006;
        // held: she comes a little nearer, and a little further out past the edge, over the next ten seconds
        if (sp.drift) { const h = Math.min(1, (t - sp.dur) / 10), e = h * (2 - h); P.hip.z += sp.drift[2] * e; P.hip.x += sp.drift[0] * e; P.hip.y += sp.drift[1] * e; }
      }
    }
    else { P.blink = true; P.fixate = 'auto'; P.still = 1 - k; P.breath = mix(0.25, 1, k); P.noise = k; }
    this.env.onPeekFrame?.(k, sp);
    this.writer.update(dt, false);
    this.rig.update(P, dt); this.leaf.follow();
    if (sp.t >= sp.dur && !sp.resolved) { sp.resolved = true; sp.resolve?.({ name: sp.back ? 'unpeek' : 'peek', done: true }); }
    if (sp.back && sp.t >= sp.dur) { this.special = null; this.softUntil = this.time + 0.6; }
  }
  freeze() {
    if (this.special?.type === 'peek') this.special = null;
    this.typer.on = false; this.typingOn = false;
    this.special = { type: 'freeze' }; this.rig.freeze();
  }
  slump() {
    if (!this.rig.frozen) this.freeze();
    this.special = { type: 'slump' };
    const hadPen = this.penInHand; this.penInHand = false;
    return this.rig.slump(hadPen).then(() => ({ name: 'slump', done: true }));
  }
  recover() {
    this.waitingAtSeat = false;
    this.rig.unfreeze();
    this.hooks?.reset?.();
    for (const l of ['head', 'body']) if (this.layers[l]) this._stop(l, false);
    this.special = null; this.typingOn = false; this.typingOff = -1; this.gazeOv = null; this.softUntil = 0;
    this.env?.resetChairAndDesk?.();
    this._fillBase(this.P); this.rig.snapAll(this.P); this.rig.resetPhysics();
  }
  // upright, square to the camera, dead still (the climax close shot). Ends on play()/recover().
  front() {
    for (const l of ['head', 'body']) if (this.layers[l]) this._stop(l, false);
    this.special = { type: 'front' };
    this._fillBase(this.P); this._front(this.P); this.rig.snapAll(this.P); this.rig.resetPhysics();
  }
  _front(P) {
    P.lean.set(0.04, 0, 0); P.head.set(0, 0, 0); P.hip.set(0, 0, 0);
    P.gaze.copy(this.env.camPos()); P.headFollow = 1; P.fixate = 'lock'; P.blink = false; P.still = 1; P.breath = 0.12; P.noise = 0;
    P.shL.set(0, 0); P.shR.set(0, 0);
  }

  // dev/render: run a clip to time t from a clean state, no rendering
  poseAt(name, t, o = {}) {
    this.recover();
    o.before?.(); // e.g. expression / gaze holds set by stage.poseAt
    const def = CLIPS[name];
    this.idleOn = false;
    if (def) {
      this.penInHand = def.pen === 'free' || def.pen === 'aside' ? false : def.pen === 'need' || def.meta.layer === 'head' ? true : this.penInHand;
      this._fillBase(this.P); this.rig.snapAll(this.P);
      const layer = def.meta.layer === 'head' ? 'head' : 'body';
      if (layer === 'head') this.layers.body = new Inst(this, 'write', { ms: 1e6 }, false);
      this.layers[layer] = new Inst(this, name, o, false);
    } else if (name === 'idle') { this.idleOn = true; }
    const steps = Math.max(1, Math.round(t * 60));
    for (let i = 0; i < steps; i++) this.update(1 / 60);
    this.idleOn = !!o.keepIdle;
    return { name, t, clip: this.layers.body?.name, head: this.layers.head?.name };
  }
}

export function clipNames() { return Object.keys(CLIPS).filter((n) => META[n]); }
// META and the clip helpers are exported for host extensions (Momo registers its own clips with them)
export { CLIPS, Writer, META, blendHand, chinRest, glance, hp, writeRun };
