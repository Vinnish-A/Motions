// Complete Extended Requested Player Action Catalog (`site/plans/requested-actions-catalog.js`)
// Compiles every enumerated motion (M01–M109 + A01–A08 + B01–B12 + C01–C14 + D01–D10) into an end-to-end plan with:
//   - `watch_monitor_learn` ("先看旁边副屏假装学一会") for complex dances / martial arts / tricks,
//   - Full chair-exit (`clear_seat_space` -> `stand_up` -> `walk_to` obstacle-free stage) & return (`walk_to` -> `sit_down` -> `take_pen_if_required` -> `resume_activity`) for all leaving-chair motions,
//   - Clean `put_pen_if_held` / `take_pen_if_required` transitions for seated two-handed gestures.
import { compileParallelBreakdownPlan } from '../orchestration/parallel-decomposer.js';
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
  { code: 'M44', id: 'm44_frantic_nod_rattle_shake', skillId: 'frantic_nod_rattle_shake', zh: 'M44 疯狂点头与拨浪鼓摇头', category: 'emote_playful', leaveChair: false, putPenDown: true, learnFirst: false },
  { code: 'M45', id: 'm45_silly_grimace_eyeroll', skillId: 'silly_grimace_eyeroll', zh: 'M45 做鬼脸歪嘴翻白眼', category: 'emote_playful', leaveChair: false, putPenDown: true, learnFirst: false },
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

  // ---- Category 10: 街舞大招与网友高频必点经典舞蹈类（全中割分解 + 多通道并行执行，M71–M85） ----
  {
    code: 'M71',
    id: 'm71_bboy_thomas_flare',
    skillId: 'bboy_thomas_flare_core',
    zh: 'M71 街舞托马斯大回旋（看屏拆解中割 → 摇滚步下潜撑地 → 双手交替撑地分腿大回旋两周 → 推地抱臂站起）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '托马斯大回旋3中割分解',
    parallelBreakdowns: [
      { id: 'B1_windup_drop', label: '① 摇滚步拧身下潜左掌撑地', duration: 0.56, channels: { power_core: { skillId: 'bboy_thomas_flare_core', phase: 'B1_windup_drop' }, head_gaze: 'spot_camera' } },
      { id: 'B2_double_flare_orbit', label: '② 双掌交替撑地分腿圆周回旋', duration: 1.64, channels: { power_core: { skillId: 'bboy_thomas_flare_core', phase: 'B2_double_flare_orbit' }, head_gaze: 'flare_whip_spot' } },
      { id: 'B3_pike_stand_recover', label: '③ 推地收腿起身B-girl抱臂定格', duration: 0.68, channels: { power_core: { skillId: 'bboy_thomas_flare_core', phase: 'B3_pike_stand_recover' }, head_gaze: 'fierce_vogue_chin' } },
    ],
  },
  {
    code: 'M72',
    id: 'm72_bboy_windmill_freeze',
    skillId: 'bboy_windmill_freeze_core',
    zh: 'M72 街舞大风车接单手定格 Freeze（看屏拆解中割 → 旋身风车扫腿 → 单手撑地斜踢比耶 Nike Freeze → 弹起）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '街舞风车接Freeze中割',
    parallelBreakdowns: [
      { id: 'B1_windmill_sweep', label: '① 旋身下潜螺旋风车扫腿', duration: 1.18, channels: { power_core: { skillId: 'bboy_windmill_freeze_core', phase: 'B1_windmill_helical_sweep' }, head_gaze: 'flare_whip_spot' } },
      { id: 'B2_nike_freeze', label: '② 单手撑地空中斜踢Nike定格', duration: 0.92, channels: { power_core: { skillId: 'bboy_windmill_freeze_core', phase: 'B2_nike_freeze_lock' }, head_gaze: 'joy_groove_nod' } },
      { id: 'B3_spring_stand', label: '③ 推地弹起收势站稳', duration: 0.56, channels: { power_core: { skillId: 'bboy_windmill_freeze_core', phase: 'B3_spring_stand' }, head_gaze: 'spot_camera' } },
    ],
  },
  {
    code: 'M73',
    id: 'm73_bboy_toprock_6step',
    skillId: 'bboy_toprock_6step_core',
    zh: 'M73 街舞摇滚步 Toprock 接地板六步 Footwork（交叉摇滚步 → 下蹲撑地环绕六步 → 弹起指镜头）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: 'Toprock摇滚步与地板六步',
    parallelBreakdowns: [
      { id: 'B1_toprock', label: '① 左右交叉摇滚步开胸甩腕', duration: 0.96, channels: { power_core: { skillId: 'bboy_toprock_6step_core', phase: 'B1_indian_toprock' }, head_gaze: 'joy_groove_nod' } },
      { id: 'B2_six_step', label: '② 下潜换手撑地环绕地板六步', duration: 1.32, channels: { power_core: { skillId: 'bboy_toprock_6step_core', phase: 'B2_floor_six_step' }, head_gaze: 'spot_camera' } },
      { id: 'B3_battle_point', label: '③ 弹起起身指镜头Battle定格', duration: 0.68, channels: { power_core: { skillId: 'bboy_toprock_6step_core', phase: 'B3_pop_up_battle_point' }, head_gaze: 'fierce_vogue_chin' } },
    ],
  },
  {
    code: 'M74',
    id: 'm74_hiphop_locking_point',
    skillId: 'chan_lower_body',
    zh: 'M74 街舞 Locking 锁舞（5通道并行：提膝前踢双腕高举绕环 Twirl → 阔步沉胯架肘急停 Lock → 弓步前冲暴指镜头 Uncle Sam Point）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: 'Locking锁舞绕腕急停指人',
    parallelBreakdowns: [
      { id: 'B1_wrist_twirl', label: '① 提膝踢跳+双腕高举大绕环Twirl', duration: 0.92, channels: { lower_body: { move: 'locking_scooby_kick', cycles: 2 }, torso_core: { move: 'upright_groove', cycles: 2 }, arm_left: { move: 'twirl_roll', cycles: 2 }, arm_right: { move: 'twirl_roll', cycles: 2 }, head_gaze: 'joy_groove_nod' } },
      { id: 'B2_funk_lock', label: '② 阔步沉胯+耸肩90°架肘急停Lock', duration: 0.72, channels: { lower_body: 'wide_funk_step', torso_core: 'funk_lock_freeze', arm_left: 'lock_elbow_up', arm_right: 'lock_elbow_up', head_gaze: 'spot_camera' } },
      { id: 'B3_uncle_sam_point', label: '③ 前跨弓步+右食指卡点暴指镜头硬定格', duration: 0.96, channels: { lower_body: 'locking_point_lunge', torso_core: 'funk_lock_freeze', arm_left: 'akimbo', arm_right: 'point_camera', head_gaze: 'fierce_vogue_chin' } },
    ],
  },
  {
    code: 'M75',
    id: 'm75_street_waacking_vogue',
    skillId: 'chan_lower_body',
    zh: 'M75 街舞 Waacking 甩手舞接 Vogue 画框（5通道并行：大幅过顶高速轮臂甩手 → 左右换边90°直角脸部画框超模定格）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: 'Waacking轮臂与Vogue画框',
    parallelBreakdowns: [
      { id: 'B1_waack_whips', label: '① 拧腰8字走胯+双臂38cm过顶大轮臂甩手Waack', duration: 1.15, channels: { lower_body: { move: 'hip_sway_8', cycles: 2 }, torso_core: { move: 'waack_twist', cycles: 2 }, arm_left: { move: 'waack_whip_circle', cycles: 2 }, arm_right: { move: 'waack_whip_circle', cycles: 2 }, head_gaze: 'fierce_vogue_chin' } },
      { id: 'B2_vogue_face_frame_L', label: '② 沉胯急停+左上右下90°直角Vogue脸部画框', duration: 0.74, channels: { lower_body: 'wide_funk_step', torso_core: 'swan_poise', arm_left: 'vogue_frame_top', arm_right: 'vogue_frame_chin', head_gaze: 'fierce_vogue_chin' } },
      { id: 'B3_vogue_face_frame_R', label: '③ 换胯卡点+右上左下镜像Vogue超模定格', duration: 0.78, channels: { lower_body: 'wide_funk_step', torso_core: 'funk_lock_freeze', arm_left: 'vogue_frame_chin', arm_right: 'vogue_frame_top', head_gaze: 'fierce_vogue_chin' } },
    ],
  },
  {
    code: 'M76',
    id: 'm76_hiphop_dab_groove',
    skillId: 'chan_lower_body',
    zh: 'M76 街舞律动接经典 Dab 斜指掩面定格（5通道并行：大幅交叉摇滚步开胸展臂 → 深侧弓步右臂横额+左臂斜射苍穹 Dab 硬定格）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '街舞交叉步与Dab斜射定格',
    parallelBreakdowns: [
      { id: 'B1_toprock_prep', label: '① 街舞大幅交叉踏步+开胸展臂蓄势', duration: 0.72, channels: { lower_body: 'cross_toprock', torso_core: 'upright_groove', arm_left: 'toprock_open_spread', arm_right: 'toprock_open_spread', head_gaze: 'joy_groove_nod' } },
      { id: 'B2_dab_hit', label: '② 深侧弓步沉身+斜射苍穹经典Dab硬定格', duration: 1.32, channels: { lower_body: { move: 'deep_dab_lunge', side: 'L' }, torso_core: 'dab_lean', arm_left: 'dab_sky_shoot', arm_right: 'dab_brow_guard', head_gaze: 'dab_tuck_look' } },
    ],
  },
  {
    code: 'M77',
    id: 'm77_kpop_body_wave_groove',
    skillId: 'chan_lower_body',
    zh: 'M77 韩舞女团 S 型 Body Wave 胸腹波浪舞（5通道并行：顶胸传导S波浪+8字扭胯+指尖顺滑抚腰）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '韩舞胸腹传导BodyWave',
    parallelBreakdowns: [
      { id: 'B1_wave_ripple', label: '① 胸腔前顶向骨盆传导S型BodyWave', duration: 1.35, channels: { lower_body: { move: 'hip_sway_8', cycles: 2 }, torso_core: { move: 'body_wave_s', cycles: 2 }, arm_left: 'body_wave_trace', arm_right: 'body_wave_trace', head_gaze: 'swan_grace_tilt' } },
      { id: 'B2_hip_pose_wink', label: '② 侧顶胯叉腰+单手比耶营业定格', duration: 0.86, channels: { lower_body: 'wide_funk_step', torso_core: 'swan_poise', arm_left: 'peace_v', arm_right: 'akimbo', head_gaze: 'joy_groove_nod' } },
    ],
  },
  {
    code: 'M78',
    id: 'm78_ballet_pirouette_swan',
    skillId: 'chan_lower_body',
    zh: 'M78 芭蕾天鹅臂踮脚转圈与四小天鹅舞步（5通道并行：五位花冠臂踮脚碎步 → 单腿吸腿360°旋转 → 展翅致意）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '芭蕾五位手与吸腿旋转',
    parallelBreakdowns: [
      { id: 'B1_demi_pointe_crown', label: '① 踮脚尖五位碎步+头顶花冠天鹅臂', duration: 0.92, channels: { lower_body: 'demi_pointe_bourree', torso_core: 'swan_poise', arm_left: 'swan_crown_high', arm_right: 'swan_crown_high', head_gaze: 'swan_grace_tilt' } },
      { id: 'B2_coupe_pirouette', label: '② 右足吸腿Coupé原地360°芭蕾旋转', duration: 1.35, channels: { lower_body: 'pirouette_360', torso_core: 'swan_poise', arm_left: 'swan_crown_high', arm_right: 'swan_crown_high', head_gaze: 'spot_camera' } },
      { id: 'B3_swan_wings', label: '③ 双臂如天鹅羽翼轻颤展开致礼', duration: 0.82, channels: { lower_body: 'demi_pointe_bourree', torso_core: 'swan_poise', arm_left: 'swan_wing_flutter', arm_right: 'swan_wing_flutter', head_gaze: 'swan_grace_tilt' } },
    ],
  },
  {
    code: 'M79',
    id: 'm79_latin_tango_rose_pose',
    skillId: 'chan_lower_body',
    zh: 'M79 拉丁探戈扭胯与戏剧甩头定格（5通道并行：拉丁8字伦巴扭胯 → 大跨步反弓+探戈疾速甩头 Corte）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '拉丁伦巴胯与探戈甩头',
    parallelBreakdowns: [
      { id: 'B1_latin_hip_walk', label: '① 拉丁8字扭胯+单臂高扬绕花', duration: 0.95, channels: { lower_body: { move: 'hip_sway_8', cycles: 2 }, torso_core: 'waack_twist', arm_left: 'flower_spin', arm_right: 'akimbo', head_gaze: 'fierce_vogue_chin' } },
      { id: 'B2_tango_corte_snap', label: '② 探戈大弓步反弓+戏剧性甩头定格', duration: 1.10, channels: { lower_body: 'tango_corte_lunge', torso_core: 'tango_arch', arm_left: 'tango_rose_arch', arm_right: 'tango_waist_wrap', head_gaze: 'tango_head_snap' } },
    ],
  },
  {
    code: 'M80',
    id: 'm80_xinjiang_neck_slide',
    skillId: 'chan_lower_body',
    zh: 'M80 新疆舞移颈动脖子与翻腕托帽手（5通道并行：双肩锁平不动 + 头颈卡点左右平移 + 双掌托盘翻腕）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '新疆舞锁肩移颈翻腕分解',
    parallelBreakdowns: [
      { id: 'B1_iso_neck_tray', label: '① 双肩锁平+头颈左右卡点移颈+翻腕托盘手', duration: 1.45, channels: { lower_body: { move: 'bounce_groove', cycles: 2 }, torso_core: 'level_shoulders_iso', arm_left: { move: 'xinjiang_wrist_tray', cycles: 2 }, arm_right: { move: 'xinjiang_wrist_tray', cycles: 2 }, head_gaze: { move: 'neck_slide_iso', cycles: 3 } } },
      { id: 'B2_spin_tray_pose', label: '② 托腕轻快旋转一周定格移颈微笑', duration: 1.25, channels: { lower_body: 'pirouette_360', torso_core: 'level_shoulders_iso', arm_left: 'xinjiang_wrist_tray', arm_right: 'akimbo', head_gaze: { move: 'neck_slide_iso', cycles: 2 } } },
    ],
  },
  {
    code: 'M81',
    id: 'm81_dunhuang_flying_pipa',
    skillId: 'chan_lower_body',
    zh: 'M81 敦煌飞天三道弯反弹琵琶舞（5通道并行：单足勾腿S型三道弯 + 肩后高举兰花指反弹琵琶）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnStyle: 'finger',
    learnTopic: '敦煌三道弯与反弹琵琶兰花指',
    parallelBreakdowns: [
      { id: 'B1_flower_mudra_entry', label: '① 双手兰花指胸前旋腕起势', duration: 0.45, channels: { lower_body: 'demi_pointe_bourree', torso_core: 'swan_poise', arm_left: 'flower_spin', arm_right: 'flower_spin', head_gaze: 'swan_grace_tilt' } },
      { id: 'B2_tribhanga_pipa', label: '② 单腿后勾三道弯S曲线+肩后反弹琵琶', duration: 1.75, channels: { lower_body: 'tribhanga_dunhuang_stand', torso_core: 'dunhuang_s_curve', arm_left: 'dunhuang_pipa_back', arm_right: 'dunhuang_pipa_pluck', head_gaze: 'swan_grace_tilt' } },
    ],
  },
  {
    code: 'M82',
    id: 'm82_social_shake_laser_rain',
    skillId: 'chan_lower_body',
    zh: 'M82 社会摇 / 激光雨高频卡点摇摆（5通道并行：高频8字顶胯 + 双剑指斜向交替切拍激光雨）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '激光雨社会摇顶胯切手卡点',
    parallelBreakdowns: [
      { id: 'B1_laser_pendulum_L', label: '① 高频摆胯+双臂斜向交替切拍激光雨', duration: 1.35, channels: { lower_body: { move: 'hip_sway_8', cycles: 3 }, torso_core: { move: 'upright_groove', cycles: 3 }, arm_left: { move: 'laser_rain_pendulum', cycles: 3 }, arm_right: { move: 'laser_rain_pendulum', cycles: 3 }, head_gaze: { move: 'joy_groove_nod', cycles: 3 } } },
      { id: 'B2_flower_point_end', label: '② 花手收拍+指镜头卡点收尾', duration: 0.85, channels: { lower_body: 'wide_funk_step', torso_core: 'funk_lock_freeze', arm_left: 'akimbo', arm_right: 'point_camera', head_gaze: 'fierce_vogue_chin' } },
    ],
  },
  {
    code: 'M83',
    id: 'm83_jile_jingtu_butterfly_step',
    skillId: 'chan_lower_body',
    zh: 'M83 极乐净土蝴蝶步与花魁翻腕舞（5通道并行：左右内扣提膝蝴蝶步 + 双腕内外翻转扇手）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnStyle: 'finger',
    learnTopic: '极乐净土蝴蝶步与翻腕扇手',
    parallelBreakdowns: [
      { id: 'B1_butterfly_fan_step', label: '① 左右交替内扣蝴蝶步+花魁双腕翻扇', duration: 1.52, channels: { lower_body: 'butterfly_cross_tap', torso_core: { move: 'body_wave_s', cycles: 2 }, arm_left: { move: 'butterfly_fan_flutter', cycles: 3 }, arm_right: { move: 'butterfly_fan_flutter', cycles: 3 }, head_gaze: 'swan_grace_tilt' } },
      { id: 'B2_spin_bloom_finish', label: '② 旋身360°兰花指绽放定格', duration: 1.20, channels: { lower_body: 'pirouette_360', torso_core: 'swan_poise', arm_left: 'butterfly_fan_flutter', arm_right: 'butterfly_fan_flutter', head_gaze: 'joy_groove_nod' } },
    ],
  },
  {
    code: 'M84',
    id: 'm84_zombie_thriller_dance',
    skillId: 'chan_lower_body',
    zh: 'M84 迈克尔僵尸舞 Thriller（5通道并行：歪斜耸肩弓背 + 双鬼爪前伸 + 僵直横向踏步 + 卡点抽动歪头）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: 'Thriller僵尸舞耸肩僵跳分解',
    parallelBreakdowns: [
      { id: 'B1_zombie_lurch_left', label: '① 耸肩弓背双举僵爪+向左僵直重踏横移', duration: 1.05, channels: { lower_body: { move: 'zombie_stiff_lurch', cycles: 2 }, torso_core: { move: 'zombie_hunch', cycles: 2 }, arm_left: { move: 'zombie_thriller_claw', cycles: 2 }, arm_right: { move: 'zombie_thriller_claw', cycles: 2 }, head_gaze: { move: 'zombie_head_jerk', cycles: 2 } } },
      { id: 'B2_zombie_lurch_right', label: '② 双爪卡点抽动+向右僵直重踏横移逼近', duration: 1.05, channels: { lower_body: { move: 'zombie_stiff_lurch', cycles: 1 }, torso_core: { move: 'zombie_hunch', cycles: 2 }, arm_left: { move: 'zombie_thriller_claw', cycles: 2 }, arm_right: { move: 'zombie_thriller_claw', cycles: 2 }, head_gaze: { move: 'zombie_head_jerk', cycles: 2 } } },
    ],
  },
  {
    code: 'M85',
    id: 'm85_dorm_hoodie_happy_dance',
    skillId: 'chan_lower_body',
    zh: 'M85 宿舍盯屏跟跳破功快乐舞（6中割×5通道并行：侧身半蹲过顶交替捣拳 → 胸前碎拳下摆蓄势 → 过顶双臂大波浪挥舞 → 脸前合手变拍 → 猛转头对镜头灿笑单臂高举横摆 → 绷不住转身抱头羞耻蹲防）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '宿舍盯屏快乐舞6中割分解',
    parallelBreakdowns: [
      { id: 'B1_overhead_churn', label: '① 侧身半蹲盯屏+过顶双拳交替拉绳捣锤', duration: 1.35, channels: { lower_body: { move: 'dorm_half_squat_bounce', cycles: 3 }, torso_core: { move: 'dorm_forward_groove', cycles: 3 }, arm_left: { move: 'dorm_overhead_churn_pump', cycles: 2 }, arm_right: { move: 'dorm_overhead_churn_pump', cycles: 2 }, head_gaze: { move: 'dorm_focus_side_screen', cycles: 3 } } },
      { id: 'B2_chest_roll_low_dip', label: '② 收肘胸前小碎拳搓摇+沉胯垂臂下摆蓄力', duration: 1.25, channels: { lower_body: { move: 'dorm_half_squat_bounce', cycles: 3 }, torso_core: { move: 'dorm_coil_dip_surge', cycles: 2 }, arm_left: { move: 'dorm_chest_speedbag_drop', cycles: 3 }, arm_right: { move: 'dorm_chest_speedbag_drop', cycles: 3 }, head_gaze: { move: 'dorm_focus_side_screen', cycles: 2 } } },
      { id: 'B3_sky_double_wave', label: '③ 双臂冲顶大开合45°斜上欢快波浪挥舞', duration: 1.65, channels: { lower_body: { move: 'dorm_half_squat_bounce', cycles: 4 }, torso_core: { move: 'dorm_forward_groove', cycles: 4 }, arm_left: { move: 'dorm_sky_double_wave', cycles: 3 }, arm_right: { move: 'dorm_sky_double_wave', cycles: 3 }, head_gaze: { move: 'dorm_focus_side_screen', cycles: 4 } } },
      { id: 'B4_face_clap_gather', label: '④ 撤肘回胸错位架拳+鼻前双手合拢聚拍', duration: 0.76, channels: { lower_body: { move: 'dorm_half_squat_bounce', cycles: 2 }, torso_core: { move: 'dorm_forward_groove', cycles: 2 }, arm_left: 'dorm_face_clap_gather', arm_right: 'dorm_face_clap_gather', head_gaze: { move: 'dorm_focus_side_screen', cycles: 1 } } },
      { id: 'B5_camera_turn_big_grin', label: '⑤ 猛转头对镜头咧嘴灿笑+左高举右横摆', duration: 1.05, channels: { lower_body: { move: 'dorm_camera_turn_bounce', cycles: 2 }, torso_core: { move: 'upright_groove', cycles: 2 }, arm_left: { move: 'dorm_laugh_high_pump', cycles: 2 }, arm_right: { move: 'dorm_laugh_waist_sweep', cycles: 2 }, head_gaze: 'dorm_snap_camera_big_grin' } },
      { id: 'B6_break_laugh_squat_hide', label: '⑥ 绷不住破功垂手+背身抱头害羞深蹲躲镜头', duration: 1.28, channels: { lower_body: 'dorm_turn_back_squat_hide', torso_core: 'dorm_crouch_curl', arm_left: 'dorm_shy_head_cover', arm_right: 'dorm_shy_head_cover', head_gaze: 'dorm_break_laugh_duck' } },
    ],
  },

  // ---- Category 11: 《新宝岛》全系列专题舞蹈（原版菱形步 + 猛男C位甩肚 + 仙人指路/狒狒挠头 + 秦王扫六合/龙卷风 + 全套串烧，M86–M90） ----
  {
    code: 'M86',
    id: 'm86_shin_takarajima_diamond_step',
    skillId: 'chan_lower_body',
    zh: 'M86 原版《新宝岛》复古菱形舞步与啦啦队斜线挥臂（5通道并行：右前跨菱形步+左高右低斜线臂 → 左退回菱形步+右高左低斜线臂）',
    category: 'shin_takarajima_series',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '原版新宝岛复古菱形舞步',
    parallelBreakdowns: [
      { id: 'B1_diamond_slash_L', label: '① 四拍复古大菱形跨步+左高右低啦啦队斜线臂', duration: 1.35, channels: { lower_body: 'takarajima_diamond_step', torso_core: { move: 'upright_groove', cycles: 2 }, arm_left: { move: 'takarajima_diag_cheer_high', cycles: 2 }, arm_right: { move: 'takarajima_diag_cheer_low', cycles: 2 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B2_diamond_slash_R', label: '② 反向循环大菱形回踏+右高左低啦啦队斜线臂', duration: 1.35, channels: { lower_body: 'takarajima_diamond_step', torso_core: { move: 'upright_groove', cycles: 2 }, arm_left: { move: 'takarajima_diag_cheer_low', cycles: 2 }, arm_right: { move: 'takarajima_diag_cheer_high', cycles: 2 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B3_retro_overhead_wave', label: '③ 双臂齐举过顶复古摇摆收拍', duration: 0.90, channels: { lower_body: { move: 'mengnan_wide_horse_sway', cycles: 1 }, torso_core: { move: 'mengnan_wind_sway_torso', cycles: 1 }, arm_left: { move: 'dorm_sky_double_wave', cycles: 2 }, arm_right: { move: 'dorm_sky_double_wave', cycles: 2 }, head_gaze: 'joy_groove_nod' } },
    ],
  },
  {
    code: 'M87',
    id: 'm87_mengnan_shin_takarajima_c_debut',
    skillId: 'chan_lower_body',
    zh: 'M87 猛男版《新宝岛》C位夺命死盯甩肚出场舞（5通道并行：全程面无表情直视灵魂 + 岔腿深马步鼓点甩肚顶胯 + 双桨猛男划船卡点拳）',
    category: 'shin_takarajima_series',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '猛男新宝岛C位死盯甩肚',
    parallelBreakdowns: [
      { id: 'B1_deadpan_belly_thrust', label: '① 面无表情紧盯灵魂+大岔腿深马步鼓点顶胯甩肚', duration: 1.32, channels: { lower_body: { move: 'mengnan_wide_horse_sway', cycles: 3 }, torso_core: { move: 'mengnan_belly_wave_thrust', cycles: 3 }, arm_left: { move: 'mengnan_belly_pump_elbows', cycles: 3 }, arm_right: { move: 'mengnan_belly_pump_elbows', cycles: 3 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B2_mengnan_row_punch', label: '② 夺命死盯不眨眼+双臂54cm宽幅猛男划船寸劲拳', duration: 1.28, channels: { lower_body: { move: 'mengnan_wide_horse_sway', cycles: 3 }, torso_core: { move: 'mengnan_belly_wave_thrust', cycles: 3 }, arm_left: { move: 'mengnan_row_chest_punch', cycles: 3 }, arm_right: { move: 'mengnan_row_chest_punch', cycles: 3 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B3_c_pos_lock_point', label: '③ 阔步压迫锁肩+单指灵魂锁定镜头', duration: 0.86, channels: { lower_body: 'locking_point_lunge', torso_core: 'funk_lock_freeze', arm_left: 'akimbo', arm_right: 'point_camera', head_gaze: 'mengnan_soul_deadpan_stare' } },
    ],
  },
  {
    code: 'M88',
    id: 'm88_shin_takarajima_xianren_baboon',
    skillId: 'chan_lower_body',
    zh: 'M88 猛男版《新宝岛》原片名场面：双臂高举随风摇摆接仙人指路与猩猩摸头（5通道并行：双臂平行过顶随风左右摇摆 → 68cm超宽相扑侧弓步4连拍交替压腿 + 一臂向侧水平微扬笔直伸展、另一臂圆弧过顶轻拍头顶丝滑对调）',
    category: 'shin_takarajima_series',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '猛男新宝岛随风摇摆接仙人指路猩猩摸头',
    parallelBreakdowns: [
      { id: 'B1_overhead_wind_sway', label: '① 双臂举过头顶随风摇摆：宽步律动晃胯+双臂平行柔弧过顶同步左右摇摆死盯镜头', duration: 1.35, channels: { lower_body: { move: 'mengnan_wind_sway_stance', cycles: 2 }, torso_core: { move: 'mengnan_wind_sway_torso', cycles: 2 }, arm_left: { move: 'mengnan_overhead_wind_sway', cycles: 2 }, arm_right: { move: 'mengnan_overhead_wind_sway', cycles: 2 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B2_sumo_lunge_head_pat_1', label: '② 仙人指路/猩猩摸头(第1-2压腿)：68cm相扑侧弓步压腿+一臂侧平微扬伸直、另一臂大圆弧摸头顶交替对调', duration: 1.35, channels: { lower_body: { move: 'mengnan_sumo_side_lunge', cycles: 1 }, torso_core: { move: 'mengnan_sumo_lunge_torso', cycles: 1 }, arm_left: { move: 'mengnan_sumo_alt_arm', cycles: 1 }, arm_right: { move: 'mengnan_sumo_alt_arm', cycles: 1 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B3_sumo_lunge_head_pat_2', label: '③ 仙人指路/猩猩摸头(第3-4压腿)：左右深压弓步双脉冲弹动+过顶圆弧丝滑换手摸头死盯镜头', duration: 1.35, channels: { lower_body: { move: 'mengnan_sumo_side_lunge', cycles: 1, entrySmooth: false }, torso_core: { move: 'mengnan_sumo_lunge_torso', cycles: 1 }, arm_left: { move: 'mengnan_sumo_alt_arm', cycles: 1 }, arm_right: { move: 'mengnan_sumo_alt_arm', cycles: 1 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
    ],
  },
  {
    code: 'M89',
    id: 'm89_shin_takarajima_qinwang_tornado',
    skillId: 'chan_lower_body',
    zh: 'M89 猛男《新宝岛》C位Solo：秦王扫六合与龙卷风摧毁停车场（5通道并行：180°宽幅胸前横扫AOE → 双臂风车抡圆360°龙卷风旋身重踏）',
    category: 'shin_takarajima_series',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '秦王扫六合与龙卷风摧毁停车场',
    parallelBreakdowns: [
      { id: 'B1_qinwang_sweep_aoe', label: '① 秦王扫六合：沉胯大拧腰+双臂180°宽幅横扫千军AOE', duration: 1.36, channels: { lower_body: { move: 'mengnan_wide_horse_sway', cycles: 2 }, torso_core: { move: 'mengnan_qinwang_sweep_twist', cycles: 2 }, arm_left: { move: 'mengnan_qinwang_aoe_sweep', cycles: 2 }, arm_right: { move: 'mengnan_qinwang_aoe_sweep', cycles: 2 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B2_tornado_destroy_lot', label: '② 龙卷风摧毁停车场：双臂风车抡圆360°移步旋风转体', duration: 1.38, channels: { lower_body: 'mengnan_tornado_spin_360', torso_core: { move: 'mengnan_qinwang_sweep_twist', cycles: 2 }, arm_left: 'mengnan_tornado_windmill_arm', arm_right: 'mengnan_tornado_windmill_arm', head_gaze: 'flare_whip_spot' } },
      { id: 'B3_boss_akimbo_lock', label: '③ 旋风重踏急停叉腰死盯镜头霸气定格', duration: 0.78, channels: { lower_body: 'wide_funk_step', torso_core: 'funk_lock_freeze', arm_left: 'akimbo', arm_right: 'akimbo', head_gaze: 'mengnan_soul_deadpan_stare' } },
    ],
  },
  {
    code: 'M90',
    id: 'm90_shin_takarajima_grand_medley',
    skillId: 'chan_lower_body',
    zh: 'M90 《新宝岛》全套王牌名场面大串烧（4中割×5通道并行：复古菱形步 → C位死盯甩肚 → 仙人指路狒狒挠头 → 龙卷风360°接破亿比心致谢）',
    category: 'shin_takarajima_series',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '新宝岛全套4中割王牌串烧',
    parallelBreakdowns: [
      { id: 'B1_medley_diamond', label: '① 原版新宝岛四拍复古菱形跨步+斜线啦啦队臂', duration: 1.25, channels: { lower_body: 'takarajima_diamond_step', torso_core: { move: 'upright_groove', cycles: 2 }, arm_left: 'takarajima_diag_cheer_high', arm_right: 'takarajima_diag_cheer_low', head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B2_medley_belly_row', label: '② 猛男C位灵魂死盯+深马步甩肚划船卡点拳', duration: 1.15, channels: { lower_body: { move: 'mengnan_wide_horse_sway', cycles: 2 }, torso_core: { move: 'mengnan_belly_wave_thrust', cycles: 2 }, arm_left: { move: 'mengnan_row_chest_punch', cycles: 2 }, arm_right: { move: 'mengnan_row_chest_punch', cycles: 2 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B3_medley_baboon_xianren', label: '③ 68cm相扑侧弓步压腿+一臂侧平仙人指路、另一臂圆弧猩猩摸头交替对调', duration: 1.35, channels: { lower_body: { move: 'mengnan_sumo_side_lunge', cycles: 1 }, torso_core: { move: 'mengnan_sumo_lunge_torso', cycles: 1 }, arm_left: { move: 'mengnan_sumo_alt_arm', cycles: 1 }, arm_right: { move: 'mengnan_sumo_alt_arm', cycles: 1 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B4_medley_tornado_heart', label: '④ 龙卷风旋身360°接破亿猛男双手比心ThankYou', duration: 1.42, channels: { lower_body: 'mengnan_tornado_spin_360', torso_core: 'swan_poise', arm_left: { move: 'mengnan_thankyou_heart', cycles: 2 }, arm_right: { move: 'mengnan_thankyou_heart', cycles: 2 }, head_gaze: 'joy_groove_nod' } },
    ],
  },

  // ---- Category 12: 《堡垒之夜 Fortnite》全套殿堂级舞蹈与经典互动嘲讽动作系列（全中割分解 + 5通道并行执行，M91–M108） ----
  {
    code: 'M91',
    id: 'm91_fn_default_dance_moves',
    skillId: 'chan_lower_body',
    zh: 'M91 堡垒之夜默认舞 Dance Moves（5通道并行：拍掌30cm胸前大滚筒翻摇 → 阔步错层抱臂急停卡点 → 横滑踏步斜指苍穹接拍掌收尾）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '堡垒默认舞DanceMoves分解',
    parallelBreakdowns: [
      { id: 'B1_clap_barrel_roll', label: '① 响亮拍掌起势+双前臂30cm大直径滚筒翻摇', duration: 1.18, channels: { lower_body: { move: 'wide_funk_step', cycles: 2 }, torso_core: { move: 'upright_groove', cycles: 2 }, arm_left: { move: 'fn_default_barrel_roll', cycles: 2 }, arm_right: { move: 'fn_default_barrel_roll', cycles: 2 }, head_gaze: 'joy_groove_nod' } },
      { id: 'B2_cross_arm_lock', label: '② 阔步沉胯+胸前错层抱臂歪头急停', duration: 0.78, channels: { lower_body: 'wide_funk_step', torso_core: 'funk_lock_freeze', arm_left: 'fn_default_cross_arms', arm_right: 'fn_default_cross_arms', head_gaze: 'fn_smug_taunt_grin' } },
      { id: 'B3_turk_point_clap', label: '③ 横向滑踏步+右指斜刺苍穹接双掌响亮收拍', duration: 1.08, channels: { lower_body: 'fn_default_slide_step', torso_core: 'waack_twist', arm_left: 'fn_default_point_clap', arm_right: 'fn_default_point_clap', head_gaze: 'fn_smug_taunt_grin' } },
    ],
  },
  {
    code: 'M92',
    id: 'm92_fn_floss_dance',
    skillId: 'chan_lower_body',
    zh: 'M92 堡垒之夜牙线舞 Floss（5通道并行：面无表情死盯镜头 + 骨盆36cm高速左右反顶 + 直臂双拳交替穿过胯前与臀后反向狂抽）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '堡垒牙线舞Floss反相抽拉',
    parallelBreakdowns: [
      { id: 'B1_floss_steady', label: '① 冷脸死盯+骨盆36cm横顶与直臂双拳180°反相前后扫胯', duration: 1.32, channels: { lower_body: { move: 'fn_floss_hip_swing', cycles: 2 }, torso_core: { move: 'fn_floss_counter_torso', cycles: 2 }, arm_left: { move: 'fn_floss_arm_sweep', cycles: 2 }, arm_right: { move: 'fn_floss_arm_sweep', cycles: 2 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B2_floss_turbo', label: '② 二倍频高速狂暴牙线前后穿胯抽拉冲刺', duration: 1.36, channels: { lower_body: { move: 'fn_floss_hip_swing', cycles: 4 }, torso_core: { move: 'fn_floss_counter_torso', cycles: 4 }, arm_left: { move: 'fn_floss_arm_sweep', cycles: 4 }, arm_right: { move: 'fn_floss_arm_sweep', cycles: 4 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
    ],
  },
  {
    code: 'M93',
    id: 'm93_fn_orange_justice',
    skillId: 'chan_lower_body',
    zh: 'M93 堡垒之夜橙色正义 Orange Justice（5通道并行：16cm橡胶腿内扣扭膝深弹跳 + 拍掌宽幅外甩 + 双臂76cm冲顶扫膝反相狂甩）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '橙色正义扭膝上下狂甩分解',
    parallelBreakdowns: [
      { id: 'B1_clap_knee_twist', label: '① 内扣扭膝16cm高频深弹+拍掌宽幅外甩腕', duration: 1.05, channels: { lower_body: { move: 'fn_orange_knee_twist', cycles: 2 }, torso_core: { move: 'fn_orange_torso_pump', cycles: 2 }, arm_left: { move: 'fn_orange_clap_flick', cycles: 2 }, arm_right: { move: 'fn_orange_clap_flick', cycles: 2 }, head_gaze: 'joy_groove_nod' } },
      { id: 'B2_orange_wild_whips', label: '② 橡胶腿狂弹+左右臂76cm一冲顶一扫膝反相狂甩', duration: 1.56, channels: { lower_body: { move: 'fn_orange_knee_twist', cycles: 3 }, torso_core: { move: 'fn_orange_torso_pump', cycles: 3 }, arm_left: { move: 'fn_orange_alternating_whip', cycles: 3 }, arm_right: { move: 'fn_orange_alternating_whip', cycles: 3 }, head_gaze: 'fn_smug_taunt_grin' } },
    ],
  },
  {
    code: 'M94',
    id: 'm94_fn_take_the_l',
    skillId: 'chan_lower_body',
    zh: 'M94 堡垒之夜嘲讽 L 舞 Take the L（5通道并行：右手自腰间扬起额顶高举标准L字 + 左手叉腰 + 双脚左右27cm交替高踢甩腿欢跳）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: 'TakeTheL额头比L甩腿跳',
    parallelBreakdowns: [
      { id: 'B1_forehead_l_hop', label: '① 右手扬至额顶高比L字+左叉腰+左右高踢小腿蹦跳', duration: 1.48, channels: { lower_body: { move: 'fn_take_l_kick_hop', cycles: 3 }, torso_core: { move: 'mengnan_wind_sway_torso', cycles: 3 }, arm_left: 'akimbo', arm_right: { move: 'fn_take_l_forehead', cycles: 3 }, head_gaze: { move: 'fn_smug_taunt_grin', cycles: 3 } } },
      { id: 'B2_l_taunt_finish', label: '② 持续额顶亮L字歪头得意甩腿嘲讽', duration: 1.12, channels: { lower_body: { move: 'fn_take_l_kick_hop', cycles: 2 }, torso_core: { move: 'upright_groove', cycles: 2 }, arm_left: 'akimbo', arm_right: { move: 'fn_take_l_forehead', cycles: 2 }, head_gaze: { move: 'fn_smug_taunt_grin', cycles: 2 } } },
    ],
  },
  {
    code: 'M95',
    id: 'm95_fn_get_griddy',
    skillId: 'chan_lower_body',
    zh: 'M95 堡垒之夜榜首神舞 Get Griddy 眼镜步（5通道并行：弓身前倾脚跟交替前点跳步+双臂54cm后甩前扬 → 双手齐举眼部比OK小眼镜弹跳）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: 'GetGriddy脚跟点地比眼镜',
    parallelBreakdowns: [
      { id: 'B1_heel_tap_backswing', label: '① 弓身脚跟23cm前点跳步+双臂向臀后大幅甩荡前扬', duration: 1.18, channels: { lower_body: { move: 'fn_griddy_heel_tap', cycles: 2 }, torso_core: { move: 'fn_griddy_lean_drop', cycles: 2 }, arm_left: { move: 'fn_griddy_swing_back', cycles: 2 }, arm_right: { move: 'fn_griddy_swing_back', cycles: 2 }, head_gaze: 'joy_groove_nod' } },
      { id: 'B2_griddy_goggles', label: '② 双手齐举眼前比出OK小眼镜+脚跟弹跳甩手收拍', duration: 1.32, channels: { lower_body: { move: 'fn_griddy_heel_tap', cycles: 3 }, torso_core: { move: 'upright_groove', cycles: 3 }, arm_left: { move: 'fn_griddy_eye_goggles', cycles: 3 }, arm_right: { move: 'fn_griddy_eye_goggles', cycles: 3 }, head_gaze: 'fn_smug_taunt_grin' } },
    ],
  },
  {
    code: 'M96',
    id: 'm96_fn_hype_shoot',
    skillId: 'chan_lower_body',
    zh: 'M96 堡垒之夜锤手跳 Hype / Shoot Dance（5通道并行：左足连续蹦跳+右腿36cm高前踢 + 右拳65cm过顶至膝猛力砸锤 + 左肘反向提振）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: 'Hype单脚踢腿砸锤律动',
    parallelBreakdowns: [
      { id: 'B1_shoot_kick_hammer', label: '① 左足单脚蹦跳右腿高前踢+右拳65cm同步猛力砸锤', duration: 1.44, channels: { lower_body: { move: 'fn_hype_shoot_hop', cycles: 3 }, torso_core: { move: 'dorm_forward_groove', cycles: 3 }, arm_left: { move: 'fn_hype_counter_pump', cycles: 3 }, arm_right: { move: 'fn_hype_hammer_pump', cycles: 3 }, head_gaze: 'joy_groove_nod' } },
      { id: 'B2_shoot_turbo_lock', label: '② 加速二连砸锤踢腿+弓步指镜头硬定格', duration: 1.02, channels: { lower_body: { move: 'fn_hype_shoot_hop', cycles: 2 }, torso_core: 'funk_lock_freeze', arm_left: 'akimbo', arm_right: 'point_camera', head_gaze: 'fn_smug_taunt_grin' } },
    ],
  },
  {
    code: 'M97',
    id: 'm97_fn_best_mates',
    skillId: 'chan_lower_body',
    zh: 'M97 堡垒之夜好哥们舞 Best Mates（5通道并行：左右24cm欢快高踢小腿踏步 + 双臂平行冲顶大拱形彩虹横甩）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: 'BestMates彩虹摆臂踢腿',
    parallelBreakdowns: [
      { id: 'B1_rainbow_kick_walk', label: '① 左右欢快高踢踏步+双臂平行过顶彩虹大弧线横甩', duration: 1.45, channels: { lower_body: { move: 'fn_best_mates_kick_step', cycles: 2 }, torso_core: { move: 'mengnan_wind_sway_torso', cycles: 2 }, arm_left: { move: 'fn_best_mates_rainbow', cycles: 2 }, arm_right: { move: 'fn_best_mates_rainbow', cycles: 2 }, head_gaze: 'joy_groove_nod' } },
      { id: 'B2_rainbow_finale', label: '② 持续过顶大彩虹摆臂+比耶营业收拍', duration: 1.15, channels: { lower_body: { move: 'fn_best_mates_kick_step', cycles: 2 }, torso_core: { move: 'upright_groove', cycles: 2 }, arm_left: { move: 'fn_best_mates_rainbow', cycles: 2 }, arm_right: 'peace_v', head_gaze: 'fn_smug_taunt_grin' } },
    ],
  },
  {
    code: 'M98',
    id: 'm98_fn_fresh_carlton',
    skillId: 'chan_lower_body',
    zh: 'M98 堡垒之夜卡尔顿摇摆舞 Fresh（5通道并行：33cm宽幅横迈顶胯并步 + 双臂成对过肩冲顶高荡打响指摇摆）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: 'Fresh卡尔顿横迈顶胯荡臂',
    parallelBreakdowns: [
      { id: 'B1_carlton_sway_groove', label: '① 左右33cm宽幅横迈顶胯+双臂成对过肩高荡打响指', duration: 1.52, channels: { lower_body: { move: 'fn_carlton_step_sway', cycles: 2 }, torso_core: { move: 'waack_twist', cycles: 2 }, arm_left: { move: 'fn_carlton_swing', cycles: 2 }, arm_right: { move: 'fn_carlton_swing', cycles: 2 }, head_gaze: 'joy_groove_nod' } },
      { id: 'B2_carlton_spin_smile', label: '② 轻快旋身360°接复古高荡臂灿笑收尾', duration: 1.18, channels: { lower_body: 'mengnan_tornado_spin_360', torso_core: 'swan_poise', arm_left: { move: 'fn_carlton_swing', cycles: 1 }, arm_right: { move: 'fn_carlton_swing', cycles: 1 }, head_gaze: 'fn_smug_taunt_grin' } },
    ],
  },
  {
    code: 'M99',
    id: 'm99_fn_billy_bounce',
    skillId: 'chan_lower_body',
    zh: 'M99 堡垒之夜比利弹跳步 Billy Bounce（5通道并行：19cm高抬脚扭踝松弛弹跳步 + 双前臂腰肩50cm自由反相甩摆）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: 'BillyBounce松弛扭膝甩肘',
    parallelBreakdowns: [
      { id: 'B1_billy_knee_bounce', label: '① 高抬脚扭踝松弛弹跳+双臂腰肩50cm反相自由甩摆', duration: 1.44, channels: { lower_body: { move: 'fn_billy_bounce_step', cycles: 3 }, torso_core: { move: 'body_wave_s', cycles: 2 }, arm_left: { move: 'fn_billy_loose_swing', cycles: 3 }, arm_right: { move: 'fn_billy_loose_swing', cycles: 3 }, head_gaze: 'joy_groove_nod' } },
      { id: 'B2_billy_cross_finish', label: '② 交叉滑踏+胸前错层抱臂酷飒收拍', duration: 0.96, channels: { lower_body: 'cross_toprock', torso_core: 'funk_lock_freeze', arm_left: 'fn_default_cross_arms', arm_right: 'fn_default_cross_arms', head_gaze: 'fn_smug_taunt_grin' } },
    ],
  },
  {
    code: 'M100',
    id: 'm100_fn_boogie_down',
    skillId: 'chan_lower_body',
    zh: 'M100 堡垒之夜复古迪斯科 Boogie Down（5通道并行：70年代迪斯科沉胯侧顶 + 右手跨腰斜刺苍穹 → 左手跨腰斜刺苍穹 → 360°转圈指镜头）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: 'BoogieDown复古迪斯科指天',
    parallelBreakdowns: [
      { id: 'B1_disco_sky_R', label: '① 迪斯科沉胯顶臀+右手自左胯斜刺苍穹76cm大挥砍', duration: 0.96, channels: { lower_body: { move: 'fn_boogie_disco_step', side: 'R', cycles: 2 }, torso_core: 'waack_twist', arm_left: 'akimbo', arm_right: { move: 'fn_boogie_disco_point', cycles: 2 }, head_gaze: 'joy_groove_nod' } },
      { id: 'B2_disco_sky_L', label: '② 反向沉胯顶臀+左手自右胯斜刺苍穹镜像大挥砍', duration: 0.96, channels: { lower_body: { move: 'fn_boogie_disco_step', side: 'L', cycles: 2 }, torso_core: 'waack_twist', arm_left: { move: 'fn_boogie_disco_point', cycles: 2 }, arm_right: 'akimbo', head_gaze: 'joy_groove_nod' } },
      { id: 'B3_boogie_spin_point', label: '③ 迪斯科360°旋身转圈接弓步指镜头定格', duration: 1.18, channels: { lower_body: 'mengnan_tornado_spin_360', torso_core: 'funk_lock_freeze', arm_left: 'akimbo', arm_right: 'point_camera', head_gaze: 'fn_smug_taunt_grin' } },
    ],
  },
  {
    code: 'M101',
    id: 'm101_fn_squat_kick_pony',
    skillId: 'chan_lower_body',
    zh: 'M101 堡垒之夜骑小马接哥萨克蹲踢 Ride the Pony & Squat Kick（5通道并行：握缰挥28cm套马索双拍颠簸 → 抱臂深蹲35cm交替前踢腿）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '骑小马挥鞭接哥萨克蹲踢',
    parallelBreakdowns: [
      { id: 'B1_ride_the_pony', label: '① 骑小马：深马步颠簸弹跳+左握缰绳右挥28cm头顶套马索', duration: 1.32, channels: { lower_body: { move: 'mengnan_wide_horse_sway', cycles: 2 }, torso_core: { move: 'upright_groove', cycles: 2 }, arm_left: { move: 'fn_pony_rein_hold', cycles: 2 }, arm_right: { move: 'fn_pony_lasso_whirl', cycles: 2 }, head_gaze: 'joy_groove_nod' } },
      { id: 'B2_cossack_squat_kick', label: '② 哥萨克蹲踢：胸前抱臂深蹲+左右脚跟35cm交替前踢', duration: 1.48, channels: { lower_body: { move: 'fn_squat_cossack_kick', cycles: 3 }, torso_core: { move: 'upright_groove', cycles: 3 }, arm_left: 'fn_default_cross_arms', arm_right: 'fn_default_cross_arms', head_gaze: 'fn_smug_taunt_grin' } },
    ],
  },
  {
    code: 'M102',
    id: 'm102_fn_crowning_achievement',
    skillId: 'chan_lower_body',
    zh: 'M102 堡垒之夜亮胜利皇冠 Crowning Achievement（5通道并行：退步宫廷屈膝礼+双手高举过顶呈献吃鸡皇冠 → 阔步昂首冲天竖食指炫耀胜场）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '堡垒吃鸡亮胜利皇冠仪式',
    parallelBreakdowns: [
      { id: 'B1_present_crown_pillow', label: '① 退步屈膝礼+双掌高举过顶向镜头庄重呈献胜利皇冠', duration: 1.28, channels: { lower_body: 'fn_crown_royal_bow_step', torso_core: 'fn_crown_bow_rise', arm_left: 'fn_crown_pillow_present', arm_right: 'fn_crown_pillow_present', head_gaze: 'swan_grace_tilt' } },
      { id: 'B2_boast_win_count', label: '② 阔步挺胸托冠+右手冲天高竖第一名食指炫耀胜场', duration: 1.08, channels: { lower_body: 'wide_funk_step', torso_core: 'swan_poise', arm_left: 'fn_crown_pillow_present', arm_right: 'fn_crown_one_finger', head_gaze: 'fn_smug_taunt_grin' } },
    ],
  },
  {
    code: 'M103',
    id: 'm103_fn_laugh_it_up',
    skillId: 'chan_lower_body',
    zh: 'M103 堡垒之夜驴笑嘲讽 Laugh It Up（5通道并行：大幅后仰捧腹跺脚指人无情狂笑 → 笑到前折弯腰连拍大腿抹泪喘气）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: false,
    parallelBreakdowns: [
      { id: 'B1_point_donkey_laugh', label: '① 躯干大幅后仰捧肚跺脚+右手指着对面无情仰头狂笑', duration: 1.32, channels: { lower_body: { move: 'fn_laugh_stomp_rock', cycles: 3 }, torso_core: 'fn_laugh_throw_back', arm_left: 'fn_laugh_belly_hold', arm_right: 'fn_laugh_point_mock', head_gaze: 'fn_donkey_laugh_head' } },
      { id: 'B2_wheeze_slap_knee', label: '② 笑到前折弯腰连拍膝盖+抬手抹笑泪颤肩喘气', duration: 1.22, channels: { lower_body: { move: 'fn_jubilation_tippy_taps', cycles: 2 }, torso_core: 'fn_laugh_wheeze_fold', arm_left: 'fn_laugh_belly_hold', arm_right: 'fn_laugh_knee_slap_wipe', head_gaze: 'fn_donkey_laugh_head' } },
    ],
  },
  {
    code: 'M104',
    id: 'm104_fn_t_pose',
    skillId: 'chan_lower_body',
    zh: 'M104 堡垒之夜统治级 T 字定格 T-Pose（5通道并行：双足并拢笔直站立 + 双臂180°水平笔直展开 + 零眨眼灵魂威慑）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: false,
    parallelBreakdowns: [
      { id: 'B1_snap_into_tpose', label: '① 咔哒并步立正+双臂180°水平笔直展开成标准T字', duration: 0.72, channels: { lower_body: 'fn_tpose_rigid_stand', torso_core: 'fn_tpose_statue_spine', arm_left: 'fn_tpose_horizontal_arm', arm_right: 'fn_tpose_horizontal_arm', head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B2_tpose_dominance_hold', label: '② 绝对静止零眨眼死盯镜头释放T字统治威压', duration: 1.35, channels: { lower_body: 'fn_tpose_rigid_stand', torso_core: 'fn_tpose_statue_spine', arm_left: 'fn_tpose_horizontal_arm', arm_right: 'fn_tpose_horizontal_arm', head_gaze: 'mengnan_soul_deadpan_stare' } },
    ],
  },
  {
    code: 'M105',
    id: 'm105_fn_infinite_dab',
    skillId: 'chan_lower_body',
    zh: 'M105 堡垒之夜无限连环 Dab Infinite Dab（5通道并行：深左弓步高速左Dab ↔ 弹起深右弓步高速右Dab 连环三连卡点）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: 'InfiniteDab左右高速连环Dab',
    parallelBreakdowns: [
      { id: 'B1_dab_left_shoot', label: '① 深左弓步沉胯+右臂掩额左臂斜射苍穹高速Dab', duration: 0.78, channels: { lower_body: { move: 'deep_dab_lunge', side: 'L' }, torso_core: 'dab_lean', arm_left: 'dab_sky_shoot', arm_right: 'dab_brow_guard', head_gaze: 'dab_tuck_look' } },
      { id: 'B2_dab_right_shoot', label: '② 弹起深右弓步换边+左臂掩额右臂反向斜射苍穹Dab', duration: 0.78, channels: { lower_body: { move: 'deep_dab_lunge', side: 'R' }, torso_core: 'dab_lean_R', arm_left: 'dab_brow_guard', arm_right: 'dab_sky_shoot', head_gaze: 'dab_tuck_look_L' } },
      { id: 'B3_dab_final_lock', label: '③ 三连极速换边终极深左弓步Dab硬定格', duration: 0.88, channels: { lower_body: { move: 'deep_dab_lunge', side: 'L' }, torso_core: 'dab_lean', arm_left: 'dab_sky_shoot', arm_right: 'dab_brow_guard', head_gaze: 'dab_tuck_look' } },
    ],
  },
  {
    code: 'M106',
    id: 'm106_fn_make_it_rain',
    skillId: 'chan_lower_body',
    zh: 'M106 堡垒之夜撒钱动作 Make It Rain（5通道并行：宽迈摇摆步+左掌托钞叠+右手54cm连续高抛搓撒钞票 → 双臂冲天漫天抛洒）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: false,
    parallelBreakdowns: [
      { id: 'B1_flick_cash_bills', label: '① 迈步顶胯摇摆+左掌托钞右手四连拍高扬漫天撒钱', duration: 1.48, channels: { lower_body: { move: 'fn_carlton_step_sway', cycles: 2 }, torso_core: 'waack_twist', arm_left: 'fn_make_rain_stack', arm_right: 'fn_make_rain_flick', head_gaze: 'fn_smug_taunt_grin' } },
      { id: 'B2_sky_shower_pose', label: '② 双手冲天豪掷钞票雨+叉腰比耶得意收尾', duration: 0.98, channels: { lower_body: 'wide_funk_step', torso_core: 'swan_poise', arm_left: 'fn_make_rain_sky_toss', arm_right: 'fn_make_rain_sky_toss', head_gaze: 'joy_groove_nod' } },
    ],
  },
  {
    code: 'M107',
    id: 'm107_fn_slow_clap_salute',
    skillId: 'chan_lower_body',
    zh: 'M107 堡垒之夜慢鼓掌嘲讽接战术敬礼 Slow Clap & Salute（5通道并行：侧迈歪胯半眯眼58cm大开合阴阳慢拍三声 → 咔哒并步全弧线眉弓战术敬礼）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: false,
    parallelBreakdowns: [
      { id: 'B1_sarcastic_slow_clap', label: '① 侧迈斜倚半眯眼冷视+58cm大开合缓慢重拍三下阴阳慢鼓掌', duration: 1.56, channels: { lower_body: 'fn_slow_clap_weight_shift', torso_core: 'level_shoulders_iso', arm_left: 'fn_slow_clap_hand', arm_right: 'fn_slow_clap_hand', head_gaze: 'fn_sarcastic_half_lid' } },
      { id: 'B2_crisp_salute', label: '② 咔哒并步立正挺胸+右手自裤缝扬至眉弓标准战术敬礼定格', duration: 1.08, channels: { lower_body: 'fn_tpose_rigid_stand', torso_core: 'fn_tpose_statue_spine', arm_left: 'relaxed', arm_right: 'fn_tactical_salute', head_gaze: 'spot_camera' } },
    ],
  },
  {
    code: 'M108',
    id: 'm108_fn_waterworks_jubilation',
    skillId: 'chan_lower_body',
    zh: 'M108 堡垒之夜假哭抹泪秒变狂喜欢呼 Waterworks & Jubilation（5通道并行：屈膝弓背缩肩双手轮流揉眼呜咽假哭 → 弹射跃起双拳冲天高频踏脚狂喜蹦跳）',
    category: 'fortnite_suite',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: false,
    parallelBreakdowns: [
      { id: 'B1_waterworks_fake_cry', label: '① 假哭Waterworks：屈膝下蹲弓背颤肩+双手轮流揉眼角假装呜咽', duration: 1.32, channels: { lower_body: 'fn_waterworks_crouch_sob', torso_core: 'fn_waterworks_hunch_sob', arm_left: { move: 'fn_waterworks_wipe_tears', cycles: 2 }, arm_right: { move: 'fn_waterworks_wipe_tears', cycles: 2 }, head_gaze: 'fn_fake_cry_sob' } },
      { id: 'B2_jubilation_celebrate', label: '② 狂喜Jubilation：瞬间弹起抬头灿笑+双拳冲天12cm高频踏脚欢呼', duration: 1.38, channels: { lower_body: 'fn_jubilation_tippy_taps', torso_core: { move: 'upright_groove', cycles: 3 }, arm_left: 'fn_jubilation_sky_fists', arm_right: 'fn_jubilation_sky_fists', head_gaze: 'dorm_snap_camera_big_grin' } },
    ],
  },
  {
    code: 'M109',
    id: 'm109_ape_scratch_head_groove',
    skillId: 'ape_scratch_head_groove',
    zh: 'M109 猛男新宝岛猩猩摸头律动（68cm超宽相扑侧弓步4连拍交替深压腿 + 一臂向侧水平微扬笔直伸展 + 另一臂圆弧过顶轻拍头顶丝滑对调）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '猛男新宝岛相扑压腿猩猩摸头',
    breakdownSteps: [
      '① 68cm超宽相扑侧弓步第1-2拍左右压腿+一臂侧平微扬伸直与另一臂圆弧摸头交替',
      '② 相扑侧弓步第3-4拍双脉冲深压腿+过顶圆弧换手猩猩摸头死盯镜头',
      '③ 收臂并步立正平顺归位',
    ],
  },
];

export const PEN_HOLDER_ACTION_SPECS = [
  { code: 'A01', id: 'a01_act1_return_knock_holder_spill', clipName: 'act1_return_knock_holder_spill', skillId: 'play_clip', zh: 'A01 双手扶椅座两侧拉椅前挪膝盖撞桌震倒笔筒：18mm撞击震颤致笔筒倒摆加速拍倒弹跳、四支彩笔散落、旧黄笔滚出桌沿', category: 'pen_holder_suite', leaveChair: false, putPenDown: true },
  { code: 'A02', id: 'a02_hold_hands_out_wait_and_catch', clipName: 'hold_hands_out_wait_and_catch', skillId: 'play_clip', zh: 'A02 微倾捧手等待接笔：手腕1.8cm柔和下沉缓冲与弯眼点头致谢', category: 'pen_holder_suite', leaveChair: false, putPenDown: true },
  { code: 'A03', id: 'a03_upright_holder_pick_one_by_one', clipName: 'upright_holder_pick_one_by_one', skillId: 'env_pen_holder_book', zh: 'A03 左手扶正拉近笔筒即松手自然搭桌，单右手屈肘46°斜捏笔杆逐支对准筒口松指重力滑落归筒并轻推回原位', category: 'pen_holder_suite', leaveChair: false, putPenDown: true },
  { code: 'A04', id: 'a04_uncaught_pen_fade_to_blackout', clipName: 'uncaught_pen_fade_to_blackout', skillId: 'play_clip', zh: 'A04 未接到笔笑意消退：眼角先松、嘴角2.2秒线性归零转凝视并撤手重置笔筒', category: 'pen_holder_suite', leaveChair: false, putPenDown: true },
  { code: 'A05', id: 'a05_startle_knock_holder_scramble', clipName: 'startle_knock_holder_scramble', skillId: 'play_clip', zh: 'A05 惊颤碰倒笔筒手忙脚乱双掌按桌拦笔与抿嘴缩肩', category: 'pen_holder_suite', leaveChair: false, putPenDown: true },
  { code: 'A06', id: 'a06_tease_tip_pen_holder', clipName: 'tease_tip_pen_holder', skillId: 'play_clip', zh: 'A06 盯镜头挑逗式推倒共享笔筒散落五支笔（支持Act 5旧笔滚出桌沿）', category: 'pen_holder_suite', leaveChair: false, putPenDown: false },
  { code: 'A07', id: 'a07_reconnect_cold_snatch_insert', clipName: 'reconnect_cold_snatch_insert', skillId: 'play_clip', zh: 'A07 重连后零笑意死盯镜头单右手冷漠夺笔重重插回笔筒', category: 'pen_holder_suite', leaveChair: false, putPenDown: true },
  { code: 'A08', id: 'a08_provoke_fake_drop_pen_refuse', clipName: 'provoke_fake_drop_pen_refuse', skillId: 'play_clip', zh: 'A08 捏出旧笔悬于桌沿半松指假装丢弃又猛捏紧插回笔筒', category: 'pen_holder_suite', leaveChair: false, putPenDown: true },
];

export const CUTE_DAILY_ACTION_SPECS = [
  { code: 'B01', id: 'b01_welcome_pause_tuck_wave', clipName: 'welcome_pause_tuck_wave', skillId: 'play_clip', zh: 'B01 停笔拢耳发收肘浅笑阶梯手指挥手迎客', category: 'cute_daily', leaveChair: false, putPenDown: false },
  { code: 'B02', id: 'b02_pen_spin_fumble_cute_save', clipName: 'pen_spin_fumble_cute_save', skillId: 'play_clip', zh: 'B02 转笔打滑微惊双手合捧救场松气握回', category: 'cute_daily', leaveChair: false, putPenDown: false },
  { code: 'B03', id: 'b03_erase_blow_sweep_crumbs', clipName: 'erase_blow_sweep_crumbs', skillId: 'play_clip', zh: 'B03 笔尾擦字俯身轻吹橡皮屑左掌拂净书页', category: 'cute_daily', leaveChair: false, putPenDown: false },
  { code: 'B04', id: 'b04_sip_cocoa_cup_both_hands', clipName: 'sip_cocoa_cup_both_hands', skillId: 'play_clip', zh: 'B04 双手捧热可可吹气闭眼小口暖饮放回', category: 'cute_daily', leaveChair: false, putPenDown: true },
  { code: 'B05', id: 'b05_chin_rest_lip_tap_ponder', clipName: 'chin_rest_lip_tap_ponder', skillId: 'play_clip', zh: 'B05 左手托腮零穿模歪头思考、右手笔帽轻叩下唇', category: 'cute_daily', leaveChair: false, putPenDown: false },
  { code: 'B06', id: 'b06_tuck_hair_pearl_pin', clipName: 'tuck_hair_pearl_pin', skillId: 'play_clip', zh: 'B06 避开右鬓珍珠发卡轻柔拢发至右耳后', category: 'cute_daily', leaveChair: false, putPenDown: true },
  { code: 'B07', id: 'b07_phone_touch_peek_mute', clipName: 'phone_touch_peek_mute', skillId: 'play_clip', zh: 'B07 视线先行轻点手机亮屏瞥看后点静音', category: 'cute_daily', leaveChair: false, putPenDown: false },
  { code: 'B08', id: 'b08_stifle_yawn_pat_cheeks', clipName: 'stifle_yawn_pat_cheeks', skillId: 'play_clip', zh: 'B08 掩口憋住小哈欠后双掌轻拍两颊提神', category: 'cute_daily', leaveChair: false, putPenDown: true },
  { code: 'B09', id: 'b09_danmaku_glance_shy_nod', clipName: 'danmaku_glance_shy_nod', skillId: 'play_clip', zh: 'B09 视线扫副屏微挑眉矜持双点头弯眼回应', category: 'cute_daily', leaveChair: false, putPenDown: false },
  { code: 'B10', id: 'b10_notebook_page_turn_smooth', clipName: 'notebook_page_turn_smooth', skillId: 'play_clip', zh: 'B10 提笔让位左手翻页并沿书脊中缝抹平', category: 'cute_daily', leaveChair: false, putPenDown: false },
  { code: 'B11', id: 'b11_wrist_roll_relief_sigh', clipName: 'wrist_roll_relief_sigh', skillId: 'play_clip', zh: 'B11 写题手酸抬腕轻柔绕圈舒缓并轻叹', category: 'cute_daily', leaveChair: false, putPenDown: false },
  { code: 'B12', id: 'b12_adjust_collar_focus_settle', clipName: 'adjust_collar_focus_settle', skillId: 'play_clip', zh: 'B12 左指轻整领口吸气收心重新投入演算', category: 'cute_daily', leaveChair: false, putPenDown: false },
];

export const HORROR_STORYLINE_ACTION_SPECS = [
  { code: 'C01', id: 'c01_rooster_jolt_locked_iris', clipName: 'rooster_jolt_locked_iris', skillId: 'play_clip', zh: 'C01 诡异鸡鸣肩手惊颤弹起而双瞳100%锁死镜头中央', category: 'horror_storyline', leaveChair: false, putPenDown: false },
  { code: 'C02', id: 'c02_neck_snap_hand_keeps_writing', clipName: 'neck_snap_hand_keeps_writing', skillId: 'play_clip', zh: 'C02 右手流畅演算不停、头颈陡转32°死盯镜头1.2秒', category: 'horror_storyline', leaveChair: false, putPenDown: false },
  { code: 'C03', id: 'c03_tap_fingers_desk_2tier', clipName: 'tap_fingers_desk_2tier', skillId: 'play_clip', zh: 'C03 停笔左食中指敲击木桌面从1.1Hz加速至2.8Hz（可0.12秒内即时打断）', category: 'horror_storyline', leaveChair: false, putPenDown: true },
  { code: 'C04', id: 'c04_twisted_perfunctory_demo', clipName: 'twisted_perfunctory_demo', skillId: 'play_clip', zh: 'C04 敷衍异变态修饰器：双臂幅度衰减48% + 0.28假笑 + 零眨眼死盯镜头', category: 'horror_storyline', leaveChair: false, putPenDown: true },
  { code: 'C05', id: 'c05_stance_contract_stillness', clipName: 'stance_contract_stillness', skillId: 'play_clip', zh: 'C05 契约死寂定格：呼吸微动彻底归零零眨眼穿透凝视', category: 'horror_storyline', leaveChair: false, putPenDown: false },
  { code: 'C06', id: 'c06_stance_alien_curiosity_tilt', clipName: 'stance_alien_curiosity_tilt', skillId: 'play_clip', zh: 'C06 非人好奇歪头：匀速偏斜22°不眨眼审视屏幕外', category: 'horror_storyline', leaveChair: false, putPenDown: false },
  { code: 'C07', id: 'c07_stance_shell_rejection_glitch', clipName: 'stance_shell_rejection_glitch', skillId: 'play_clip', zh: 'C07 躯壳排异闪烁：3帧骨骼追踪抖动绷指后第4帧瞬间恢复平静', category: 'horror_storyline', leaveChair: false, putPenDown: false },
  { code: 'C08', id: 'c08_tablemate_closeup_push_cup2', clipName: 'tablemate_closeup_push_cup2', skillId: 'play_clip', zh: 'C08 近景同桌推杯：将第二只可可杯向同桌席位平滑推出+[0.12, 0.04]', category: 'horror_storyline', leaveChair: false, putPenDown: false },
  { code: 'C09', id: 'c09_day1031_hard_freeze_12s_stare', clipName: 'day1031_hard_freeze_12s_stare', skillId: 'play_clip', zh: 'C09 第1031天终局：笔尖骤然硬冻结+缓慢抬头12秒零眨眼死凝', category: 'horror_storyline', leaveChair: false, putPenDown: false },
  { code: 'C10', id: 'c10_curtain_glance_double_take', clipName: 'curtain_glance_double_take', skillId: 'play_clip', zh: 'C10 余光瞥向身后窗帘猛转头确认后视线滞后回撤', category: 'horror_storyline', leaveChair: false, putPenDown: false },
  { code: 'C11', id: 'c11_pen_hover_phantom_trace', clipName: 'pen_hover_phantom_trace', skillId: 'play_clip', zh: 'C11 笔尖悬空4mm无声空转画圈而正脸挂假笑死盯镜头', category: 'horror_storyline', leaveChair: false, putPenDown: false },
  { code: 'C12', id: 'c12_asymmetric_eye_lag_stare', clipName: 'asymmetric_eye_lag_stare', skillId: 'play_clip', zh: 'C12 双瞳异步追踪：右眼滞后左眼220毫秒横向扫视', category: 'horror_storyline', leaveChair: false, putPenDown: false },
  { code: 'C13', id: 'c13_lamp_flicker_frozen_listening', clipName: 'lamp_flicker_frozen_listening', skillId: 'play_clip', zh: 'C13 屏息侧耳倾听门外异响后眼珠先一步滑向镜头锁死', category: 'horror_storyline', leaveChair: false, putPenDown: false },
  { code: 'C14', id: 'c14_fourth_wall_lean_close_whisper', clipName: 'fourth_wall_lean_close_whisper', skillId: 'play_clip', zh: 'C14 俯身撑桌打破第四面墙贴近镜头无声低语', category: 'horror_storyline', leaveChair: false, putPenDown: false },
];

export const BRANCH_AND_IB_ACTION_SPECS = [
  { code: 'D01', id: 'd01_taunt_lonely_chuckle', clipName: 'taunt_lonely_chuckle', skillId: 'play_clip', zh: 'D01 孤立嘲讽轻笑：公屏空喊救我无人响应时，托腮微偏头半垂眼睑冷笑轻点笔杆（没人理你呀）', category: 'branch_and_ib', leaveChair: false, putPenDown: false },
  { code: 'D02', id: 'd02_smirk_freeze_iris_lock', clipName: 'smirk_freeze_iris_lock', skillId: 'play_clip', zh: 'D02 冷笑骤敛锁死：挑逗碰笔后见公屏跳出真暗号，笑意3帧归零双瞳死锁镜头', category: 'branch_and_ib', leaveChair: false, putPenDown: false },
  { code: 'D03', id: 'd03_patronizing_retrieve_pen', clipName: 'patronizing_retrieve_pen', skillId: 'play_clip', zh: 'D03 反悔还笔轻蔑安抚：活人灭灯后玩家反悔递回旧笔，从容拈笔朝镜头虚点安抚（乖）再插回笔筒', category: 'branch_and_ib', leaveChair: false, putPenDown: true },
  { code: 'D04', id: 'd04_qbox_casual_brush_off', clipName: 'qbox_casual_brush_off', skillId: 'play_clip', zh: 'D04 提问箱画外随手岔开：低头写题眼皮不抬，左手随手拨页右手轻摆敷衍（外面的事我哪知道）', category: 'branch_and_ib', leaveChair: false, putPenDown: false },
  { code: 'D05', id: 'd05_qbox_boundary_lean_bite', clipName: 'qbox_boundary_lean_bite', skillId: 'play_clip', zh: 'D05 提问箱结界弹回与反咬：硬问一楼门禁或后期越界时停笔撑桌前倾冷审（纸上没有的写不出来）', category: 'branch_and_ib', leaveChair: false, putPenDown: false },
  { code: 'D06', id: 'd06_vod_dm_intercept_erase', clipName: 'vod_dm_intercept_erase', skillId: 'play_clip', zh: 'D06 回放私聊死人暗渠抓包抹除：偷聊满4.5秒瞬间停笔猛偏头盯镜头，左手在桌沿干脆横抹删消息', category: 'branch_and_ib', leaveChair: false, putPenDown: false },
  { code: 'D07', id: 'd07_soft_call_out_regular', clipName: 'soft_call_out_regular', skillId: 'play_clip', zh: 'D07 公屏借刀温柔点名：视线斜飘向右侧在线列表停顿半秒，再回眸弯眼轻笑顺水推舟', category: 'branch_and_ib', leaveChair: false, putPenDown: false },
  { code: 'D08', id: 'd08_tablemate_evasion_3tier', clipName: 'tablemate_evasion_3tier', skillId: 'play_clip', zh: 'D08 同桌装傻三轮步步紧逼：歪头凝视 -> 双手交叠撑桌压近呼吸 -> 伸指替你按下发送键', category: 'branch_and_ib', leaveChair: false, putPenDown: true },
  { code: 'D09', id: 'd09_ib_blackout_crawl_demand_pen', clipName: 'ib_blackout_crawl_demand_pen', skillId: 'play_clip', zh: 'D09 《Ib》三段黑屏频闪静态逼近：黑屏1后先站起双手撑桌定格 → 黑屏2后俯身低趴桌面定格 → 黑屏3后探出直播窗口摊掌静止索笔', category: 'branch_and_ib', leaveChair: false, putPenDown: true },
  { code: 'D09b', id: 'd09b_ib_crawl_lunge_snatch_blackout', clipName: 'ib_crawl_lunge_snatch_blackout', skillId: 'play_clip', zh: 'D09b 《Ib》黑屏索笔超时：无人掩护且拒不交笔，俯身越过桌面上方猛扑抓走旧笔黑屏', category: 'branch_and_ib', leaveChair: false, putPenDown: true },
  { code: 'D10', id: 'd10_ib_spot_escape_brace_frame_exit', clipName: 'ib_spot_escape_brace_frame_exit', skillId: 'play_clip', zh: 'D10 《Ib》救我黑屏闪切扶框离场：仅眼珠猛瞥右侧列表 → 黑屏闪切至右框边单手扶框回眸死盯定格 → 再黑屏闪切彻底走出空无一人', category: 'branch_and_ib', leaveChair: false, putPenDown: true },
];

export const WRAITH_ACTION_SPECS = [
  { code: 'W01', id: 'w01_horror_wraith_stalk_4beat', clipName: 'horror_wraith_stalk', skillId: 'play_clip', zh: 'W01 中式白衣女鬼四拍步态：非对称拖行 × 抽帧碎念 × 借黑瞬移扑抓', category: 'wraith_climax', leaveChair: true, stageTarget: 'stage_center', stageFacing: 'camera', putPenDown: true },
];

export const ALL_EXTENDED_ACTION_SPECS = [
  ...REQUESTED_ACTION_SPECS,
  ...PEN_HOLDER_ACTION_SPECS,
  ...CUTE_DAILY_ACTION_SPECS,
  ...HORROR_STORYLINE_ACTION_SPECS,
  ...BRANCH_AND_IB_ACTION_SPECS,
  ...WRAITH_ACTION_SPECS,
];

export const DEFAULT_FALLBACK_ACTION_ID = 'm65_nailoong_belly_laugh';

export function getActionBreakdownSteps(spec) {
  if (!spec) return ['① 起势蓄力中割', '② 核心发力中割', '③ 缓冲收势中割'];
  if (Array.isArray(spec.parallelBreakdowns) && spec.parallelBreakdowns.length > 0) {
    return spec.parallelBreakdowns.map((b, i) => b.label || `${['①', '②', '③', '④'][i] || `${i + 1}.`} ${b.id}`);
  }
  if (Array.isArray(spec.breakdownSteps) && spec.breakdownSteps.length > 0) {
    return spec.breakdownSteps;
  }
  const base = (spec.learnTopic || spec.zh || spec.id).replace(/^M\d+\s*/, '').split('（')[0].trim();
  return [
    `① ${base.slice(0, 8)}·起势中割`,
    `② ${base.slice(0, 8)}·主干中割`,
    `③ ${base.slice(0, 8)}·收势归位`,
  ];
}

export function buildRequestedActionPlan(spec, { variant = 'normal', extraArgs = {}, skipLearn = false } = {}) {
  const effectiveLearnFirst = Boolean(spec.learnFirst) && !skipLearn;
  const breakdownSteps = getActionBreakdownSteps(spec);
  const isClipBacked = spec.skillId === 'play_clip' && spec.clipName;
  const skillArgs = isClipBacked
    ? { clip: spec.clipName, ...extraArgs }
    : { variant, breakdownSteps, ...extraArgs };
  const suffix = variant === 'anomaly' ? '_anomaly' : '';
  const planId = `${spec.id}${suffix}`;
  const title = `${spec.zh}${variant === 'anomaly' ? ' [异变态]' : ''}`;
  const attachVariantMeta = (planObj) => {
    if (variant === 'anomaly') {
      planObj.variant = 'anomaly';
      planObj.twistedPerfunctory = true;
    }
    return planObj;
  };

  // Multi-channel parallel breakdown execution path (M71–M108 & any decomposed spec!)
  if (Array.isArray(spec.parallelBreakdowns) && spec.parallelBreakdowns.length > 0) {
    return compileParallelBreakdownPlan(
      {
        id: planId,
        title,
        leaveChair: Boolean(spec.leaveChair),
        putPenDown: Boolean(spec.putPenDown ?? true),
        stageTarget: spec.stageTarget || 'stage_center',
        learnFirst: effectiveLearnFirst,
        learnTopic: spec.learnTopic || spec.zh,
        learnStyle: spec.learnStyle || 'rhythm',
        breakdowns: spec.parallelBreakdowns,
      },
      { variant },
    );
  }

  if (spec.leaveChair) {
    return attachVariantMeta(buildFullBodyStagePlan({
      id: planId,
      title,
      skillId: spec.skillId,
      skillArgs,
      stageTarget: spec.stageTarget || 'stage_center',
      stageFacing: spec.stageFacing,
      learnFirst: effectiveLearnFirst,
      learnTopic: spec.learnTopic || spec.zh,
      learnStyle: spec.learnStyle || 'rhythm',
    }));
  }
  return attachVariantMeta(buildSeatedActionPlan({
    id: planId,
    title,
    skillId: spec.skillId,
    skillArgs,
    fixture: 'study_room',
    learnFirst: effectiveLearnFirst,
    learnTopic: spec.learnTopic || spec.zh,
    learnStyle: spec.learnStyle || 'rhythm',
    putPenDown: Boolean(spec.putPenDown),
  }));
}

export function getRequestedActionSpec(query) {
  if (!query) return null;
  const q = String(query).trim().toLowerCase();
  return ALL_EXTENDED_ACTION_SPECS.find(
    (s) =>
      s.id.toLowerCase() === q ||
      s.code.toLowerCase() === q ||
      (s.clipName && s.clipName.toLowerCase() === q) ||
      (s.skillId !== 'play_clip' && s.skillId.toLowerCase() === q),
  ) || null;
}

export function getRequestedActionSpecOrFallback(query) {
  return getRequestedActionSpec(query) || getRequestedActionSpec(DEFAULT_FALLBACK_ACTION_ID);
}

export function buildAll64RequestedPlans() {
  return REQUESTED_ACTION_SPECS.map((spec) => buildRequestedActionPlan(spec, { variant: 'normal' }));
}
