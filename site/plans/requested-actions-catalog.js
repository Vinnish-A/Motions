// Complete 64-Item Requested Player Action Catalog (`site/plans/requested-actions-catalog.js`)
// Compiles every single one of the 64 enumerated motions (M01–M64) into an end-to-end plan with:
//   - `watch_monitor_learn` ("先看旁边副屏假装学一会") for complex dances / martial arts / tricks,
//   - Full chair-exit (`clear_seat_space` -> `stand_up` -> `walk_to` obstacle-free stage) & return (`walk_to` -> `sit_down` -> `take_pen_if_required` -> `resume_activity`) for all leaving-chair motions,
//   - Clean `put_pen_if_held` / `take_pen_if_required` transitions for seated two-handed gestures.
import { buildFullBodyStagePlan, buildSeatedActionPlan } from '../skills/base-transition-skills.js';

export const REQUESTED_ACTION_SPECS = [
  // ---- Category 1: 网红 / 抽象 / 鬼畜整活类 (M01–M11) ----
  { code: 'M01', id: 'm01_dodge_step', skillId: 'dodge_step', zh: 'M01 闪身步 / 蝴蝶步', category: 'viral_dance', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: true, learnTopic: '闪身步与摇闪分解' },
  { code: 'M02', id: 'm02_ronin_kick', skillId: 'ronin_kick', zh: 'M02 浪子踢球 / 空气抽射', category: 'viral_dance', leaveChair: true, stageTarget: 'stage_runway', stageFacing: 'camera', learnFirst: true, learnTopic: '浪子踢球凌空抽射' },
  { code: 'M03', id: 'm03_shoulder_barge_dance', skillId: 'shoulder_barge_dance', zh: 'M03 铁山靠 / 唱跳运球', category: 'viral_dance', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: true, learnTopic: '铁山靠寸劲节拍' },
  { code: 'M04', id: 'm04_flower_hands', skillId: 'flower_hands', zh: 'M04 摇花手', category: 'viral_dance', leaveChair: false, putPenDown: true, learnFirst: true, learnStyle: 'finger', learnTopic: '双腕8字摇花手' },
  { code: 'M05', id: 'm05_subject_three', skillId: 'subject_three', zh: 'M05 科目三', category: 'viral_dance', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: true, learnStyle: 'finger', learnTopic: '科目三折踝摆胯' },
  { code: 'M06', id: 'm06_moonwalk_slide', skillId: 'moonwalk_slide', zh: 'M06 太空步 / 滑步', category: 'viral_dance', leaveChair: true, stageTarget: 'stage_runway', stageFacing: 'camera', learnFirst: true, learnTopic: '太空步立踵后滑' },
  { code: 'M07', id: 'm07_shuffle_dance', skillId: 'shuffle_dance', zh: 'M07 鬼步舞 / 曳步舞', category: 'viral_dance', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: true, learnTopic: '曳步舞奔跑滑踏' },
  { code: 'M08', id: 'm08_wipe_glass_dance', skillId: 'wipe_glass_dance', zh: 'M08 擦玻璃舞', category: 'viral_dance', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M09', id: 'm09_leek_cheer_call', skillId: 'leek_cheer_call', zh: 'M09 甩葱 / 拿笔打Call', category: 'viral_dance', leaveChair: false, putPenDown: false, learnFirst: false },
  { code: 'M10', id: 'm10_popping_wave', skillId: 'popping_wave', zh: 'M10 机械舞 / 电流波浪', category: 'viral_dance', leaveChair: false, putPenDown: true, learnFirst: true, learnTopic: '手臂关节电流波浪' },
  { code: 'M11', id: 'm11_penguin_crab_walk', skillId: 'penguin_crab_walk', zh: 'M11 企鹅摇 / 螃蟹步', category: 'viral_dance', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: false },

  // ---- Category 2: 武术 / 格斗 / 动漫中二招式类 (M12–M21) ----
  { code: 'M12', id: 'm12_shadow_boxing_combo', skillId: 'shadow_boxing_combo', zh: 'M12 空气打拳 / 四连击组合拳', category: 'martial_anime', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: false },
  { code: 'M13', id: 'm13_tai_chi_cloud_hands', skillId: 'tai_chi_cloud_hands', zh: 'M13 太极推手 / 云手', category: 'martial_anime', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: true, learnStyle: 'martial', learnTopic: '太极云手重心虚实' },
  { code: 'M14', id: 'm14_lightning_five_whips', skillId: 'lightning_five_whips', zh: 'M14 闪电五连鞭', category: 'martial_anime', leaveChair: true, stageTarget: 'stage_runway', stageFacing: 'camera', learnFirst: true, learnStyle: 'martial', learnTopic: '接化发与五连鞭' },
  { code: 'M15', id: 'm15_wing_chun_chain_punch', skillId: 'wing_chun_chain_punch', zh: 'M15 咏春寸拳 / 日字冲拳', category: 'martial_anime', leaveChair: false, putPenDown: true, learnFirst: true, learnStyle: 'martial', learnTopic: '咏春中线日字冲拳' },
  { code: 'M16', id: 'm16_kamehameha_beam', skillId: 'kamehameha_beam', zh: 'M16 龟派气功 / 蓄力发波', category: 'martial_anime', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: true, learnStyle: 'martial', learnTopic: '龟派气功蓄力推波' },
  { code: 'M17', id: 'm17_ultraman_spacium_ray', skillId: 'ultraman_spacium_ray', zh: 'M17 奥特曼斯派修姆十字光线', category: 'martial_anime', leaveChair: false, putPenDown: true, learnFirst: true, learnTopic: '十字手刀对位角度' },
  { code: 'M18', id: 'm18_naruto_hand_seals', skillId: 'naruto_hand_seals', zh: 'M18 火影六印高速结印', category: 'martial_anime', leaveChair: false, putPenDown: true, learnFirst: true, learnStyle: 'finger', learnTopic: '子丑寅巳午未结印' },
  { code: 'M19', id: 'm19_iaido_draw_slash', skillId: 'iaido_draw_slash', zh: 'M19 居合拔刀斩', category: 'martial_anime', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: true, learnStyle: 'martial', learnTopic: '居合拔刀血振纳刀' },
  { code: 'M20', id: 'm20_jojo_pose', skillId: 'jojo_pose', zh: 'M20 JoJo立 / 遮面指缝定格', category: 'martial_anime', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: true, learnTopic: 'JoJo立遮面反弓定格' },
  { code: 'M21', id: 'm21_martial_salute', skillId: 'martial_salute', zh: 'M21 抱拳拱手礼', category: 'martial_anime', leaveChair: false, putPenDown: true, learnFirst: false },

  // ---- Category 3: 体育 / 体能整活类 (M22–M28) ----
  { code: 'M22', id: 'm22_air_jump_shot', skillId: 'air_jump_shot', zh: 'M22 空气投篮 / 后仰跳投', category: 'sports_fitness', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: true, learnTopic: '后仰跳投压腕跟随' },
  { code: 'M23', id: 'm23_bodyweight_squats', skillId: 'bodyweight_squats', zh: 'M23 深蹲 / 原地标准蹲起', category: 'sports_fitness', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: false },
  { code: 'M24', id: 'm24_jumping_jacks_leap', skillId: 'jumping_jacks_leap', zh: 'M24 开合跳与原地摸高跳', category: 'sports_fitness', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: false },
  { code: 'M25', id: 'm25_radio_calisthenics', skillId: 'radio_calisthenics', zh: 'M25 广播体操（扩胸+体侧）', category: 'sports_fitness', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: true, learnTopic: '广播体操扩胸体侧' },
  { code: 'M26', id: 'm26_high_knees_jianzi', skillId: 'high_knees_jianzi', zh: 'M26 高抬腿 / 空气盘踢毽子', category: 'sports_fitness', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: false },
  { code: 'M27', id: 'm27_golden_rooster_stand', skillId: 'golden_rooster_stand', zh: 'M27 单脚站立 / 金鸡独立', category: 'sports_fitness', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: false },
  { code: 'M28', id: 'm28_desk_plank_pushup_try', skillId: 'desk_plank_pushup_try', zh: 'M28 撑桌沿俯卧撑尝试', category: 'sports_fitness', leaveChair: true, stageTarget: 'desk_front_plank', stageFacing: null, learnFirst: false },

  // ---- Category 4: 直播间传统艺能 / 营业互动类 (M29–M39) ----
  { code: 'M29', id: 'm29_heart_gestures', skillId: 'heart_gestures', zh: 'M29 比心（手指比心+脸颊比心）', category: 'stream_idol', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M30', id: 'm30_peace_v_sign', skillId: 'peace_v_sign', zh: 'M30 剪刀手 / 比耶', category: 'stream_idol', leaveChair: false, putPenDown: false, learnFirst: false },
  { code: 'M31', id: 'm31_flying_kiss_wink', skillId: 'flying_kiss_wink', zh: 'M31 飞吻 + 单眼 Wink', category: 'stream_idol', leaveChair: false, putPenDown: false, learnFirst: false },
  { code: 'M32', id: 'm32_thumbs_ok_666', skillId: 'thumbs_ok_666', zh: 'M32 点赞 / 666 / OK 手势', category: 'stream_idol', leaveChair: false, putPenDown: false, learnFirst: false },
  { code: 'M33', id: 'm33_applause_clap', skillId: 'applause_clap', zh: 'M33 鼓掌拍手', category: 'stream_idol', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M34', id: 'm34_cat_paw_beckon', skillId: 'cat_paw_beckon', zh: 'M34 招财猫爪与兔耳手势', category: 'stream_idol', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M35', id: 'm35_cheek_prop_head_tilt', skillId: 'cheek_prop_head_tilt', zh: 'M35 托腮歪头杀', category: 'stream_idol', leaveChair: false, putPenDown: false, learnFirst: false },
  { code: 'M36', id: 'm36_grateful_bow', skillId: 'grateful_bow', zh: 'M36 双手合拢致谢鞠躬', category: 'stream_idol', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M37', id: 'm37_pen_spin_trick', skillId: 'pen_spin_trick', zh: 'M37 自习室转笔旋花', category: 'stream_idol', leaveChair: false, putPenDown: false, learnFirst: true, learnStyle: 'finger', learnTopic: '手指绕拇转笔技巧' },
  { code: 'M38', id: 'm38_hello_goodbye_wave', skillId: 'hello_goodbye_wave', zh: 'M38 挥手问好（兼告别禁忌拦截）', category: 'stream_idol', leaveChair: false, putPenDown: false, learnFirst: false },
  { code: 'M39', id: 'm39_pat_chest_wipe_brow', skillId: 'pat_chest_wipe_brow', zh: 'M39 擦额汗拍胸口顺气', category: 'stream_idol', leaveChair: false, putPenDown: false, learnFirst: false },

  // ---- Category 5: 挑衅 / 搞怪 / 情绪表情包类 (M40–M47) ----
  { code: 'M40', id: 'm40_shrug_spread_hands', skillId: 'shrug_spread_hands', zh: 'M40 摊手耸肩无奈', category: 'emote_playful', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M41', id: 'm41_cross_arms_akimbo', skillId: 'cross_arms_akimbo', zh: 'M41 胸前错层抱臂', category: 'emote_playful', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M42', id: 'm42_shy_cover_face_peek', skillId: 'shy_cover_face_peek', zh: 'M42 捂脸害羞指缝偷看', category: 'emote_playful', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M43', id: 'm43_cover_ears', skillId: 'cover_ears', zh: 'M43 捂耳朵摇头不听', category: 'emote_playful', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M44', id: 'm44_frantic_nod_rattle_shake', skillId: 'frantic_nod_rattle_shake', zh: 'M44 疯狂点头与拨浪鼓摇头', category: 'emote_playful', leaveChair: false, putPenDown: false, learnFirst: false },
  { code: 'M45', id: 'm45_silly_grimace_eyeroll', skillId: 'silly_grimace_eyeroll', zh: 'M45 做鬼脸歪嘴翻白眼', category: 'emote_playful', leaveChair: false, putPenDown: false, learnFirst: false },
  { code: 'M46', id: 'm46_knock_screen_glass', skillId: 'knock_screen_glass', zh: 'M46 凑近叩击屏幕玻璃', category: 'emote_playful', leaveChair: false, putPenDown: false, learnFirst: false },
  { code: 'M47', id: 'm47_desk_slump_play_dead', skillId: 'desk_slump_play_dead', zh: 'M47 趴桌摆烂侧脸偷瞄', category: 'emote_playful', leaveChair: false, putPenDown: true, learnFirst: false },

  // ---- Category 6: 图灵测试 / 试探真人还是AI或鬼类 (M48–M55) ----
  { code: 'M48', id: 'm48_turing_raise_hands', skillId: 'turing_raise_hands', zh: 'M48 图灵验真：举左手/举右手/举双手', category: 'turing_verify', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M49', id: 'm49_turing_count_fingers', skillId: 'turing_count_fingers', zh: 'M49 图灵验真：伸指比数字 1–5', category: 'turing_verify', leaveChair: false, putPenDown: false, learnFirst: false },
  { code: 'M50', id: 'm50_turing_spin_360', skillId: 'turing_spin_360', zh: 'M50 图灵验真：原地转一圈 360°', category: 'turing_verify', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: false },
  { code: 'M51', id: 'm51_turing_lean_closeup', skillId: 'turing_lean_closeup', zh: 'M51 图灵验真：凑近镜头贴脸打量', category: 'turing_verify', leaveChair: false, putPenDown: false, learnFirst: false },
  { code: 'M52', id: 'm52_turing_look_behind_taboo', skillId: 'turing_look_behind_taboo', zh: 'M52 图灵验真：回头看后面（半途凝滞禁忌）', category: 'turing_verify', leaveChair: false, putPenDown: false, learnFirst: false },
  { code: 'M53', id: 'm53_turing_touch_nose_blink3', skillId: 'turing_touch_nose_blink3', zh: 'M53 图灵验真：摸鼻子摸耳朵+连眨三次眼', category: 'turing_verify', leaveChair: false, putPenDown: false, learnFirst: false },
  { code: 'M54', id: 'm54_turing_cover_lens', skillId: 'turing_cover_lens', zh: 'M54 图灵验真：伸手挡摄像头', category: 'turing_verify', leaveChair: false, putPenDown: false, learnFirst: false },
  { code: 'M55', id: 'm55_turing_show_prop', skillId: 'turing_show_prop', zh: 'M55 图灵验真：端起热可可杯向镜头展示', category: 'turing_verify', leaveChair: false, putPenDown: true, learnFirst: false },

  // ---- Category 7: 自习室环境交互类 (M56–M61) ----
  { code: 'M56', id: 'm56_env_window_action', skillId: 'env_window_action', zh: 'M56 环境交互：起身关窗与扶窗看雨', category: 'environment', leaveChair: true, stageTarget: 'window_stance', stageFacing: null, learnFirst: false },
  { code: 'M57', id: 'm57_env_curtain_check', skillId: 'env_curtain_check', zh: 'M57 环境交互：起身拨开检查后墙窗帘', category: 'environment', leaveChair: true, stageTarget: 'curtain_stance', stageFacing: null, learnFirst: false },
  { code: 'M58', id: 'm58_env_toggle_lamp', skillId: 'env_toggle_lamp', zh: 'M58 环境交互：伸手开关书桌台灯', category: 'environment', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M59', id: 'm59_env_drink_cocoa', skillId: 'env_drink_cocoa', zh: 'M59 环境交互：双手捧杯吹凉喝热可可', category: 'environment', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M60', id: 'm60_env_pen_holder_book', skillId: 'env_pen_holder_book', zh: 'M60 环境交互：整理笔筒与抹平书页', category: 'environment', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M61', id: 'm61_env_step_out_door', skillId: 'env_step_out_door', zh: 'M61 环境交互：起身去门口倾听查看动静', category: 'environment', leaveChair: true, stageTarget: 'door_peek_stance', stageFacing: null, learnFirst: false },

  // ---- Category 8: 越界 / 物理不可能点单兜底类 (M62–M64) ----
  { code: 'M62', id: 'm62_fallback_polite_wave_off', skillId: 'fallback_polite_wave_off', zh: 'M62 越界兜底：双手礼貌摆手婉拒', category: 'fallback', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M63', id: 'm63_fallback_awkward_attempt', skillId: 'fallback_awkward_attempt', zh: 'M63 越界兜底：看屏后笨拙比划半拍挠头放弃', category: 'fallback', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: true, learnTopic: '高难度体操动作分解' },
  { code: 'M64', id: 'm64_fallback_cold_stare_refuse', skillId: 'fallback_cold_stare_refuse', zh: 'M64 越界兜底：停笔悬空死冷盯镜头拒演', category: 'fallback', leaveChair: false, putPenDown: false, learnFirst: false },

  // ---- Category 9: 奶龙高频标志性 Pose 与捧腹大笑通用兜底系列 (M65–M70) ----
  { code: 'M65', id: 'm65_nailoong_belly_laugh', skillId: 'nailoong_belly_laugh', zh: 'M65 奶龙捧腹大笑（5段仰头捧肚+拍肚跺脚+擦笑泪；兼通用整活兜底）', category: 'nailoong_meme', highFrequency: true, isDefaultFallback: true, leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: false },
  { code: 'M66', id: 'm66_nailoong_im_nailoong_akimbo', skillId: 'nailoong_im_nailoong_akimbo', zh: 'M66 奶龙高频Pose：「我是奶龙！我才是奶龙！」挺肚叉腰得意竖拇指', category: 'nailoong_meme', highFrequency: true, leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: false },
  { code: 'M67', id: 'm67_nailoong_starlight_butt_wiggle', skillId: 'nailoong_starlight_butt_wiggle', zh: 'M67 奶龙高频Pose：「今夜星光闪闪」侧身回头小短爪扭屁股舞', category: 'nailoong_meme', highFrequency: true, leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: false },
  { code: 'M68', id: 'm68_nailoong_pout_poke_fingers', skillId: 'nailoong_pout_poke_fingers', zh: 'M68 奶龙高频Pose：委屈巴巴缩肩鼓腮对手指', category: 'nailoong_meme', highFrequency: true, leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M69', id: 'm69_nailoong_fire_breath_roar', skillId: 'nailoong_fire_breath_roar', zh: 'M69 奶龙高频Pose：奶凶鼓腮蓄气前扑亮爪喷火「嗷呜」', category: 'nailoong_meme', highFrequency: true, leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', learnFirst: false },
  { code: 'M70', id: 'm70_nailoong_pat_tummy_greedy', skillId: 'nailoong_pat_tummy_greedy', zh: 'M70 奶龙高频Pose：惬意后靠摸圆肚拍肚皮+打小饱嗝掩嘴', category: 'nailoong_meme', highFrequency: true, leaveChair: false, putPenDown: true, learnFirst: false },
];

export const DEFAULT_FALLBACK_ACTION_ID = 'm65_nailoong_belly_laugh';

export function buildRequestedActionPlan(spec, { variant = 'normal', extraArgs = {} } = {}) {
  const skillArgs = { variant, ...extraArgs };
  const suffix = variant === 'anomaly' ? '_anomaly' : '';
  const planId = `${spec.id}${suffix}`;
  const title = `${spec.zh}${variant === 'anomaly' ? ' [异变态]' : ''}`;

  if (spec.leaveChair) {
    return buildFullBodyStagePlan({
      id: planId,
      title,
      skillId: spec.skillId,
      skillArgs,
      stageTarget: spec.stageTarget || 'stage_center',
      stageFacing: spec.stageFacing,
      learnFirst: Boolean(spec.learnFirst),
      learnTopic: spec.learnTopic || spec.zh,
      learnStyle: spec.learnStyle || 'rhythm',
    });
  }
  return buildSeatedActionPlan({
    id: planId,
    title,
    skillId: spec.skillId,
    skillArgs,
    fixture: 'study_room',
    learnFirst: Boolean(spec.learnFirst),
    learnTopic: spec.learnTopic || spec.zh,
    learnStyle: spec.learnStyle || 'rhythm',
    putPenDown: Boolean(spec.putPenDown),
  });
}

export function getRequestedActionSpec(query) {
  if (!query) return null;
  const q = String(query).trim().toLowerCase();
  return REQUESTED_ACTION_SPECS.find(
    (s) => s.id.toLowerCase() === q || s.code.toLowerCase() === q || s.skillId.toLowerCase() === q,
  ) || null;
}

export function getRequestedActionSpecOrFallback(query) {
  return getRequestedActionSpec(query) || getRequestedActionSpec(DEFAULT_FALLBACK_ACTION_ID);
}

export function buildAll64RequestedPlans() {
  return REQUESTED_ACTION_SPECS.map((spec) => buildRequestedActionPlan(spec, { variant: 'normal' }));
}
