// live-room-suite.js: the storyline clips as the Momo live room plays them, and the catalogue rows for
// every storyline clip (pen holder, Act 2-5 beats, Ib crawl and walk-out), wherever its code lives.
//
// - CATALOGUE: metadata rows (same shape as the T table in stage/actions.js) for the 33 storyline clips.
//   They go into ACTIONS/META and become each clip's meta, so group/layer/hands/interruptible come from one table.
// - Clips defined here: provoke_fake_drop_pen_refuse (she nudges the cup and refuses to drop the pen again)
//   and nailoong_belly_laugh (a seated belly laugh; Motions' M65 is a standing plan).
// - LIVE_ROOM_ALIASES: catalogue ids (a01_..., d09_...) and old names onto the clips.
// - installIbHoldHooks(perf): holds the Ib set piece's end states between clips (the frozen demand tableau,
//   offscreen after the walk-out); any host that plays the Ib pair installs it once after creating its Performer.
//
// Events a host can listen to (perf.on): chair, cupslide, desk_bump_jolt, foley {sfx, opts}, tablemate_forced_send
// {tier}, ib_crawl_mode, ib_blackout_state, ib_occ_drop, ib_frame_overflow, ib_glass_press, ib_bezel_grip,
// ib_walkout_complete; and on the rig: hero_pen_offscreen {worldX, worldZ} (fixtures/pen-holder-prop.js).
import * as THREE from 'three';
import { TAU } from '../stage/rig.js';
import { CLIPS, META, ACTIONS, ALIASES, handPen, handFlat, hp } from '../stage/actions.js';
import { ensurePenHolderProp } from '../fixtures/pen-holder-prop.js';
import { clearBranchAndIbState } from './branch-and-ib-suite.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// [name, group, dur, cooldown, who, zh, extra]
const CATALOGUE = [
  // ---- 5-act storyline clips (pen holder, cross-screen pen, Act 2 snap, Act 5 reconnect & Day 1031)
  ['act1_return_knock_holder_spill', 'director', 3.4, 0, 'dir', '大笑后拉椅坐回桌前，膝盖不小心磕震书桌震倒笔筒，黄圆珠笔滚落屏幕下缘', { interruptible: false, hands: 'both' }],
  ['hold_hands_out_wait_and_catch', 'director', 13, 0, 'dir', '身体微微前倾，双手在画面下沿捧出弧度等你把笔递回来', { interruptible: true, hands: 'both' }],
  ['upright_holder_pick_one_by_one', 'director', 9.6, 0, 'dir', '接住旧圆珠笔扶正笔筒，再把散在桌上的四支笔一支一支捡回笔筒', { interruptible: false, aka: ['catch_and_upright_pick_one_by_one'], hands: 'both' }],
  ['uncaught_pen_fade_to_blackout', 'director', 2.6, 0, 'dir', '没人帮她捡笔，脸上的笑一点点淡到零，收回手', { interruptible: false, hands: 'both' }],
  ['provoke_fake_drop_pen_refuse', 'director', 3.0, 0, 'dir', '看一眼笔筒，轻轻往里推了一点，对着镜头摇摇头不肯再掉', { interruptible: false, hands: 'L' }],
  ['nailoong_belly_laugh', 'chat', 3.2, 45, 'both', '看到搞笑表情包忍不住捧腹憋笑，肩膀一抖一抖', { interruptible: false, aka: ['meme_belly_laugh'], hands: 'both', family: 'laugh' }],
  ['neck_snap_hand_keeps_writing', 'director', 2.2, 0, 'dir', '右手一秒没停地继续写题，脖子却猛地歪过三十二度停住', { layer: 'head', interruptible: false }],
  ['tease_tip_pen_holder', 'director', 3.6, 0, 'dir', '直直盯着镜头，慢慢伸出一根手指把笔筒推倒', { interruptible: false, hands: 'L' }],
  ['reconnect_cold_snatch_insert', 'director', 3.4, 0, 'dir', '一把抓回递上来的黄圆珠笔，扶起笔筒插进去，冷冷看着你', { interruptible: false, hands: 'both' }],
  ['day1031_hard_freeze_12s_stare', 'director', 12.0, 0, 'dir', '一动不动、不呼吸也不眨眼地盯满十二秒', { interruptible: false, hands: 'both' }],
  ['taunt_lonely_chuckle', 'director', 3.8, 0, 'dir', '托腮半眯着眼冷笑，手指懒洋洋敲着笔杆：没人理你呀', { interruptible: false, hands: 'both' }],
  ['taunt_listen_for_you', 'director', 5.2, 0, 'dir', '停笔，左手拢到耳边偏头替他听有没有人应，安静两秒，笑着摇头摊手：没人理你呀', { interruptible: false, hands: 'both' }],
  ['heard_it', 'director', 2.5, 0, 'dir', '正写着，笔停住，头朝刚才听的那一侧偏一点点，嘴角动一下，接着写', { interruptible: false, hands: 'R' }],
  ['smirk_freeze_iris_lock', 'director', 2.6, 0, 'dir', '嘴角笑意三帧归零，低头抬眼死死锁住镜头', { interruptible: false, hands: 'both' }],
  ['patronizing_retrieve_pen', 'director', 4.2, 0, 'dir', '慢条斯理捏回黄圆珠笔，隔空宠溺轻拍镜头再插回笔筒', { interruptible: false, hands: 'both' }],
  ['qbox_casual_brush_off', 'director', 2.8, 0, 'dir', '眼睛不离开草稿纸，左手随手拂一下页角敷衍带过', { interruptible: true, hands: 'L' }],
  ['qbox_boundary_lean_bite', 'director', 3.4, 0, 'dir', '笔尖猛地顿住，俯身压向桌面冷冷盯着镜头拒答', { interruptible: false, hands: 'both' }],
  ['vod_dm_intercept_erase', 'director', 2.9, 0, 'dir', '笔尖骤停猛然转头锁死镜头，左手指尖横抹桌沿抹除私信', { interruptible: false, hands: 'L' }],
  ['soft_call_out_regular', 'director', 3.3, 0, 'dir', '视线飘向右侧在线名单停顿片刻，再笑着转回镜头点名', { interruptible: false, hands: 'none' }],
  ['tablemate_evasion_3tier', 'director', 3.2, 0, 'dir', '三段渐进俯身逼近镜头，第三轮伸指替你按下发送键', { interruptible: false, hands: 'both' }],
  ['ib_blackout_crawl_demand_pen', 'director', 7.0, 0, 'dir', '台灯断电昏暗自习室里自然撑桌起身死盯镜头，短闪逼近单手伸出窗口讨笔，超时全网页熄灭半身探出窗口俯视要笔', { interruptible: false, hands: 'both' }],
  ['ib_spot_escape_brace_frame_exit', 'director', 3.6, 0, 'dir', '喊了救我、有人松手：坐着就起身走到右边框，探在窗外就黑一下切过去；手扣边框，回头看一眼，松手走出画面', { interruptible: false, hands: 'both' }],
  ['ib_crawl_lunge_snatch_blackout', 'director', 2.4, 0, 'dir', '黑屏索笔超时俯身猛扑抓走旧笔', { interruptible: false, hands: 'both', aka: ['d09b_ib_crawl_lunge_snatch_blackout'] }],
  ['startle_knock_holder_scramble', 'director', 3.0, 0, 'dir', '惊颤碰晃笔筒双掌按桌拦笔缩肩', { interruptible: false, hands: 'both', aka: ['a05_startle_knock_holder_scramble'] }],
  ['rooster_jolt_locked_iris', 'director', 2.2, 0, 'dir', '鸡鸣肩手惊颤而双瞳死锁镜头', { interruptible: false, hands: 'both', aka: ['c01_rooster_jolt_locked_iris'] }],
  ['twisted_perfunctory_demo', 'director', 2.6, 0, 'dir', '半幅僵腕假笑零眨眼敷衍营业', { interruptible: false, hands: 'L', aka: ['c04_twisted_perfunctory_demo'] }],
  ['stance_contract_stillness', 'director', 3.8, 0, 'dir', '契约死寂定格零呼吸穿透凝视', { interruptible: false, hands: 'none', aka: ['c05_stance_contract_stillness'] }],
  ['stance_alien_curiosity_tilt', 'director', 3.2, 0, 'dir', '非人好奇匀速偏头22度零眨眼审视', { interruptible: false, layer: 'head', aka: ['c06_stance_alien_curiosity_tilt'] }],
  ['stance_shell_rejection_glitch', 'director', 1.8, 0, 'dir', '躯壳排异三帧骨骼抽动瞬间归零', { interruptible: false, hands: 'both', aka: ['c07_stance_shell_rejection_glitch'] }],
  ['curtain_glance_double_take', 'director', 3.2, 0, 'dir', '余光瞥向身后窗帘猛回头二次确认', { interruptible: false, layer: 'head', aka: ['c10_curtain_glance_double_take'] }],
  ['pen_hover_phantom_trace', 'director', 3.6, 0, 'dir', '笔尖悬空4毫米无声空转画圈假笑死盯镜头', { interruptible: false, hands: 'R', aka: ['c11_pen_hover_phantom_trace'] }],
  ['asymmetric_eye_lag_stare', 'director', 3.0, 0, 'dir', '双瞳异步追踪横向扫视锁死镜头', { interruptible: false, layer: 'head', aka: ['c12_asymmetric_eye_lag_stare'] }],
  ['lamp_flicker_frozen_listening', 'director', 3.4, 0, 'dir', '台灯闪烁屏息侧耳倾听后眼珠滑向镜头锁死', { interruptible: false, layer: 'head', aka: ['c13_lamp_flicker_frozen_listening'] }],
  ['fourth_wall_lean_close_whisper', 'director', 3.8, 0, 'dir', '俯身撑桌打破第四面墙贴近镜头无声低语', { interruptible: false, hands: 'both', aka: ['c14_fourth_wall_lean_close_whisper'] }],
  ['horror_wraith_stalk', 'director', 4.6, 0, 'dir', '白衣女鬼四拍非对称抽帧迫近', { interruptible: false, hands: 'both', aka: ['w01_horror_wraith_stalk_4beat'] }],
];

const def = (name, o) => { CLIPS[name] = { pen: 'any', ...o, meta: META[name] || { name, group: 'internal', layer: o.layer || 'body', interruptible: true, cooldown: 0 } }; };

// Rows first (def() picks META up), clips after; registerLiveRoomCatalogue() runs once every suite is in.
function writeRows() {
  for (const [name, group, dur, cooldown, who, zh, x = {}] of CATALOGUE) {
    const a = {
      name, group, dur, cooldown, who, llm: who === 'llm' || who === 'both', zh, desc: zh,
      interruptible: x.interruptible ?? true, layer: x.layer || 'body', hands: x.hands || 'none',
      gesture: !!x.gesture, activity: x.activity || null, aka: x.aka || [], family: x.family || null,
      liveRoom: true, // a storyline row: audited by its own A/D gates, not the generic legacy sweep
    };
    const i = ACTIONS.findIndex((r) => r.name === name);
    if (i >= 0) ACTIONS[i] = a; else ACTIONS.push(a);
    META[name] = a;
  }
}
writeRows();

// ---------------------------------------------------------------------------
// Clips
// ---------------------------------------------------------------------------
def('provoke_fake_drop_pen_refuse', { pen: 'need', dur: () => 3.0, run(c) {
  const P = c.P, L = P.L, t = c.t, top = c.cfg.desk.top, ph = ensurePenHolderProp(c.rig, c.cfg);
  c.perf.smileScriptedUntil = c.perf.time + 0.8;
  handPen(P.R, c.W.toWorld({ ...c.W.cur, h: 0.012 })); P.penHeld = 1;
    const cupPos = new V3(ph.holder.position.x, top + 0.055, ph.holder.position.z);
  const fromL = c.saved('fromL', () => L.pos.clone());
  if (t < 1.35) {
    const k = c.env4(0.15, 0.65, 1.0, 1.35);
    handFlat(L, fromL.clone().lerp(cupPos.clone().add(new V3(-0.01, 0, 0.025)), k), 'L');
    L.grip = 'relaxed'; L.hl = 0.05;
    P.gaze.set(ph.holder.position.x, top + 0.07, ph.holder.position.z);
    P.headFollow = 0.68;
  } else {
    handFlat(L, fromL, 'L'); L.grip = 'rest';
    const u = clamp((t - 1.45) / 1.1, 0, 1);
    P.head.y += Math.sin(u * TAU * 1.5) * 0.11 * Math.sin(u * Math.PI);
    P.expr.happy = 0.18 * Math.sin(u * Math.PI);
    P.gaze.copy(c.env.camPos());
    P.headFollow = 0.78;
  }
} });

def('nailoong_belly_laugh', { pen: 'free', dur: () => 3.2, run(c) {
  const P = c.P, L = P.L, R = P.R, t = c.t, d = c.dur;
  c.perf.smileScriptedUntil = c.perf.time + 0.8;
  P.penHeld = 0;
  const env = c.env4(0, 0.45, d - 0.65, d);
  const pulse = (time,width) => Math.exp(-(((t-time)/width)**2));
  const shake = pulse(0.63,0.11)+0.82*pulse(0.93,0.10)+0.56*pulse(1.16,0.10)
    +0.9*pulse(1.76,0.13)+0.57*pulse(2.10,0.15);
  const fold=c.env4(0.34,0.8,2.2,3.06);
  const mouth = c.head(0.043,-0.048,0.158);
  const belly = new V3(-0.022,c.cfg.desk.top + 0.058,0.109);
  const fromL = c.saved('fromL', () => L.pos.clone());
  const fromR = c.saved('fromR', () => R.pos.clone());
  handFlat(L, fromL.clone().lerp(mouth, env), 'L');
  L.a1 = 'f'; L.d1.set(-0.91,0.19,-0.30).normalize();
  L.a2 = 'p'; L.d2.set(-0.25, -0.42, -0.87).normalize();
  L.grip = 'cup'; L.hl = 0.05;
  handFlat(R, fromR.clone().lerp(belly, env), 'R');
  R.grip = 'relaxed'; R.hl = 0.06; R.d1.set(.96,-.1,.23); R.d2.set(.05,-.23,-1);

  P.lean.x += 0.37*fold-0.08*env+0.095*shake;
  P.lean.z -= 0.058*fold;
  P.hip.z -= 0.035*env;
  P.mouth=0.17*fold+0.33*shake;
  P.breath=1+0.75*fold;
  P.shL.x += 0.15*shake; P.shR.x += 0.13*shake;
  P.hl.sh=.028; P.hl.body=.052; P.hl.expr=.04;
  P.hip.y+=.021*shake;
  P.headFollow=.21;
  c.perf.mouthShape='aa'; c.perf.mouthW=0.25*env+.51*shake;
  c.rig.setMorph('Fcl_MTH_Joy',.58*env);
  P.head.x += 0.07 * env + 0.02 * shake;
  P.expr.happy = 0.35 * env;
  P.lid = Math.max(P.lid, 0.55 * env + 0.35*shake);
  P.gaze.copy(c.look('camera'));
}, end(c){c.rig.setMorph('Fcl_MTH_Joy',0);} });

// ---------------------------------------------------------------------------
// Aliases. A catalogue name (b01_..., d09_...) goes to the real clip when there is one.
// ---------------------------------------------------------------------------
export const LIVE_ROOM_ALIASES = {
  hands_to_keyboard: 'pen_put', hands_to_pen: 'pen_take', push_cup2: 'cup2_give',
  tablemate_closeup_push_cup2: 'cup2_give', c08_tablemate_closeup_push_cup2: 'cup2_give',
  a01_act1_return_knock_holder_spill: 'act1_return_knock_holder_spill',
  look_past: 'perk_look_past',
  hold_hands_out_catch: 'hold_hands_out_wait_and_catch',
  a02_hold_hands_out_wait_and_catch: 'hold_hands_out_wait_and_catch',
  a03_upright_holder_pick_one_by_one: 'upright_holder_pick_one_by_one',
  a04_uncaught_pen_fade_to_blackout: 'uncaught_pen_fade_to_blackout',
  a06_tease_tip_pen_holder: 'tease_tip_pen_holder',
  a07_reconnect_cold_snatch_insert: 'reconnect_cold_snatch_insert',
  a08_provoke_fake_drop_pen_refuse: 'provoke_fake_drop_pen_refuse',
  welcome_pause_tuck_wave: 'wave_small', b01_welcome_pause_tuck_wave: 'wave_small',
  pen_spin_fumble_cute_save: 'pen_twirl', b02_pen_spin_fumble_cute_save: 'pen_twirl',
  erase_blow_sweep_crumbs: 'erase_pen_end', b03_erase_blow_sweep_crumbs: 'erase_pen_end',
  sip_cocoa_cup_both_hands: 'hold_mug', b04_sip_cocoa_cup_both_hands: 'hold_mug',
  chin_rest_lip_tap_ponder: 'pen_lip_tap', b05_chin_rest_lip_tap_ponder: 'pen_lip_tap',
  tuck_hair_pearl_pin: 'hair_tuck', b06_tuck_hair_pearl_pin: 'hair_tuck',
  phone_touch_peek_mute: 'look_phone', b07_phone_touch_peek_mute: 'look_phone',
  stifle_yawn_pat_cheeks: 'yawn_stifle', b08_stifle_yawn_pat_cheeks: 'yawn_stifle',
  danmaku_glance_shy_nod: 'nod_double', b09_danmaku_glance_shy_nod: 'nod_double',
  notebook_page_turn_smooth: 'page_turn', b10_notebook_page_turn_smooth: 'page_turn',
  wrist_roll_relief_sigh: 'shake_hand', b11_wrist_roll_relief_sigh: 'shake_hand',
  adjust_collar_focus_settle: 'settle_in', b12_adjust_collar_focus_settle: 'settle_in',
  c02_neck_snap_hand_keeps_writing: 'neck_snap_hand_keeps_writing',
  c09_day1031_hard_freeze_12s_stare: 'day1031_hard_freeze_12s_stare',
  d01_taunt_lonely_chuckle: 'taunt_lonely_chuckle',
  d02_smirk_freeze_iris_lock: 'smirk_freeze_iris_lock',
  d03_patronizing_retrieve_pen: 'patronizing_retrieve_pen',
  d04_qbox_casual_brush_off: 'qbox_casual_brush_off',
  d05_qbox_boundary_lean_bite: 'qbox_boundary_lean_bite',
  d06_vod_dm_intercept_erase: 'vod_dm_intercept_erase',
  d07_soft_call_out_regular: 'soft_call_out_regular',
  d08_tablemate_evasion_3tier: 'tablemate_evasion_3tier',
  d09_ib_blackout_crawl_demand_pen: 'ib_blackout_crawl_demand_pen',
  d10_ib_spot_escape_brace_frame_exit: 'ib_spot_escape_brace_frame_exit',
  m65_nailoong_belly_laugh: 'nailoong_belly_laugh',
};

// Called by motions/index.js after every suite has registered: catalogue rows become the clips' meta,
// aliases resolve against the final clip set.
export function registerLiveRoomCatalogue() {
  for (const [name] of CATALOGUE) if (CLIPS[name]) CLIPS[name].meta = META[name];
  for (const [k, v] of Object.entries(LIVE_ROOM_ALIASES)) {
    if (Object.hasOwn(CLIPS, k)) continue;
    const bare = k.replace(/^[a-z]\d\d_/, '');
    ALIASES[k] = Object.hasOwn(CLIPS, bare) ? bare : v;
  }
}

// ---------------------------------------------------------------------------
// Performer hooks: the held Ib tableaux (offscreen after the walk-out, frozen crawl end pose)
// ---------------------------------------------------------------------------
const IB_FREE_FROM_HOLD = new Set(['ib_spot_escape_brace_frame_exit', 'patronizing_retrieve_pen', 'reconnect_cold_snatch_insert']);
const IB_CLIPS = new Set(['ib_spot_escape_brace_frame_exit', 'ib_blackout_crawl_demand_pen', 'ib_blackout_close_in']);
// The Ib pair (branch-and-ib-suite.js) leaves perf.ibHold set when the host asks it to hold:
//   'crawl_demand' (opts.holdEnd): she stays in the demand tableau; the clip leaves perf._ibHoldPose to replay it.
//   'offscreen' (opts.stayOffscreen): she has walked out; hidden, and only Ib clips or allowFromOffscreen plays run.
// A play with clearIbHold / allowFromOffscreen, or of a clip that takes the pen back, releases the hold.
export function installIbHoldHooks(perf) {
  const release = () => {
    perf._ibHoldPose = null;
    clearBranchAndIbState(perf.rig, perf.env);
    perf.emit('ib_blackout_state', { blackoutFlash: false });
  };
  perf.hooks = {
    ...perf.hooks,
    beforePlay(name, opts) {
      if (perf.ibHold === 'offscreen' && !opts.allowFromOffscreen && !IB_CLIPS.has(name)) return { name, done: false, error: 'offscreen' };
      if (perf.ibHold && (opts.allowFromOffscreen || IB_FREE_FROM_HOLD.has(name) || opts.clearIbHold)) {
        if (perf.ibHold === 'offscreen' && perf.rig?.vrm?.scene) perf.rig.vrm.scene.visible = true;
        perf.ibHold = null;
        if (!IB_CLIPS.has(name)) release();
      }
      return null;
    },
    basePose(P) {
      if (perf.ibHold === 'offscreen') {
        perf.writePause = true; P.penHeld = 0;
        P.hip.set(1.62, 0.19, -0.05); P.still = 1; P.noise = 0; P.breath = 0;
        if (perf.rig?.vrm?.scene) perf.rig.vrm.scene.visible = false;
        return true;
      }
      if (perf.ibHold === 'crawl_demand' && !perf.layers.body && perf._ibHoldPose) {
        perf.writePause = true; P.penHeld = 0;
        perf._ibHoldPose(P);
        return true;
      }
      return false;
    },
    reset() {
      if (perf.rig) { perf.rig.ibWalkout = false; perf.rig.hairFall = 0; }
      if (perf.ibHold === 'offscreen' && perf.rig?.vrm?.scene) perf.rig.vrm.scene.visible = true;
      if (perf.ibHold || perf._ibHoldPose) { perf.ibHold = null; release(); }
    },
  };
}
