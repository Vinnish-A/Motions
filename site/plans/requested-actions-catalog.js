// Complete 64-Item Requested Player Action Catalog (`site/plans/requested-actions-catalog.js`)
// Compiles every single one of the 64 enumerated motions (M01–M64) into an end-to-end plan with:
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

  // ---- Category 10: 街舞大招与网友高频必点经典舞蹈类（全中割分解 + 多通道并行执行，M71–M84） ----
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
    zh: 'M74 街舞 Locking 锁舞（5通道并行：双腕绕环 Twirl → 耸肩急停 Lock → 跨步指镜头 Uncle Sam Point）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: 'Locking锁舞绕腕急停指人',
    parallelBreakdowns: [
      { id: 'B1_wrist_twirl', label: '① 律动弹膝+双腕高举绕环Twirl', duration: 0.82, channels: { lower_body: { move: 'bounce_groove', cycles: 2 }, torso_core: 'upright_groove', arm_left: { move: 'twirl_roll', cycles: 2 }, arm_right: { move: 'twirl_roll', cycles: 2 }, head_gaze: 'joy_groove_nod' } },
      { id: 'B2_funk_lock', label: '② 阔步沉胯+耸肩架肘急停Lock', duration: 0.72, channels: { lower_body: 'wide_funk_step', torso_core: 'funk_lock_freeze', arm_left: 'lock_elbow_up', arm_right: 'lock_elbow_up', head_gaze: 'spot_camera' } },
      { id: 'B3_uncle_sam_point', label: '③ 左叉腰+右食指卡点暴指镜头Point', duration: 0.92, channels: { lower_body: 'wide_funk_step', torso_core: 'funk_lock_freeze', arm_left: 'akimbo', arm_right: 'point_camera', head_gaze: 'fierce_vogue_chin' } },
    ],
  },
  {
    code: 'M75',
    id: 'm75_street_waacking_vogue',
    skillId: 'chan_lower_body',
    zh: 'M75 街舞 Waacking 甩手舞接 Vogue 画框（5通道并行：高速轮臂甩手 → 双手L型脸部画框超模定格）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: 'Waacking轮臂与Vogue画框',
    parallelBreakdowns: [
      { id: 'B1_waack_whips', label: '① 拧腰摆胯+双臂高速过顶甩手Waack', duration: 1.05, channels: { lower_body: { move: 'hip_sway_8', cycles: 2 }, torso_core: { move: 'waack_twist', cycles: 2 }, arm_left: { move: 'waack_whip_circle', cycles: 2 }, arm_right: { move: 'waack_whip_circle', cycles: 2 }, head_gaze: 'fierce_vogue_chin' } },
      { id: 'B2_vogue_face_frame', label: '② 顶胯急停+上下错层Vogue脸部画框', duration: 1.02, channels: { lower_body: 'wide_funk_step', torso_core: 'swan_poise', arm_left: 'vogue_frame_top', arm_right: 'vogue_frame_chin', head_gaze: 'fierce_vogue_chin' } },
    ],
  },
  {
    code: 'M76',
    id: 'm76_hiphop_dab_groove',
    skillId: 'chan_lower_body',
    zh: 'M76 街舞律动接经典 Dab 斜指掩面定格（5通道并行：交叉摇滚步 → 深弓步右臂横额+左臂斜射苍穹 Dab）',
    category: 'street_popular_dance',
    leaveChair: true,
    stageTarget: 'stage_center',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '街舞交叉步与Dab斜射定格',
    parallelBreakdowns: [
      { id: 'B1_toprock_prep', label: '① 街舞交叉踏步摇摆蓄势', duration: 0.68, channels: { lower_body: 'cross_toprock', torso_core: 'upright_groove', arm_left: 'twirl_roll', arm_right: 'twirl_roll', head_gaze: 'joy_groove_nod' } },
      { id: 'B2_dab_hit', label: '② 深弓步沉身+斜射苍穹经典Dab定格', duration: 1.15, channels: { lower_body: 'deep_dab_lunge', torso_core: 'dab_lean', arm_left: 'dab_sky_shoot', arm_right: 'dab_brow_guard', head_gaze: 'dab_tuck_look' } },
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
      { id: 'B1_flower_mudra_entry', label: '① 双手兰花指胸前旋腕起势', duration: 0.78, channels: { lower_body: 'demi_pointe_bourree', torso_core: 'swan_poise', arm_left: 'flower_spin', arm_right: 'flower_spin', head_gaze: 'swan_grace_tilt' } },
      { id: 'B2_tribhanga_pipa', label: '② 单腿后勾三道弯S曲线+肩后反弹琵琶', duration: 1.42, channels: { lower_body: 'tribhanga_dunhuang_stand', torso_core: 'dunhuang_s_curve', arm_left: 'dunhuang_pipa_back', arm_right: 'dunhuang_pipa_pluck', head_gaze: 'swan_grace_tilt' } },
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
      { id: 'B1_diamond_slash_L', label: '① 四拍复古菱形跨步+左高右低啦啦队斜线臂', duration: 1.35, channels: { lower_body: 'takarajima_diamond_step', torso_core: { move: 'upright_groove', cycles: 2 }, arm_left: { move: 'takarajima_diag_cheer_high', cycles: 2 }, arm_right: { move: 'takarajima_diag_cheer_low', cycles: 2 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B2_diamond_slash_R', label: '② 反向循环菱形回踏+右高左低啦啦队斜线臂', duration: 1.35, channels: { lower_body: 'takarajima_diamond_step', torso_core: { move: 'upright_groove', cycles: 2 }, arm_left: { move: 'takarajima_diag_cheer_low', cycles: 2 }, arm_right: { move: 'takarajima_diag_cheer_high', cycles: 2 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B3_retro_overhead_wave', label: '③ 双臂齐举过顶复古摇摆收拍', duration: 0.90, channels: { lower_body: { move: 'bounce_groove', cycles: 2 }, torso_core: { move: 'mengnan_wind_sway_torso', cycles: 1 }, arm_left: { move: 'dorm_sky_double_wave', cycles: 2 }, arm_right: { move: 'dorm_sky_double_wave', cycles: 2 }, head_gaze: 'joy_groove_nod' } },
    ],
  },
  {
    code: 'M87',
    id: 'm87_mengnan_shin_takarajima_c_debut',
    skillId: 'chan_lower_body',
    zh: 'M87 猛男版《新宝岛》C位夺命死盯甩肚出场舞（5通道并行：全程面无表情直视灵魂 + 岔腿马步鼓点甩肚顶胯 + 猛男划船卡点拳）',
    category: 'shin_takarajima_series',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '猛男新宝岛C位死盯甩肚',
    parallelBreakdowns: [
      { id: 'B1_deadpan_belly_thrust', label: '① 面无表情紧盯灵魂+岔腿马步鼓点顶胯甩肚', duration: 1.32, channels: { lower_body: { move: 'mengnan_wide_horse_sway', cycles: 3 }, torso_core: { move: 'mengnan_belly_wave_thrust', cycles: 3 }, arm_left: { move: 'mengnan_belly_pump_elbows', cycles: 3 }, arm_right: { move: 'mengnan_belly_pump_elbows', cycles: 3 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B2_mengnan_row_punch', label: '② 夺命死盯不眨眼+双臂交替猛男划船寸劲拳', duration: 1.28, channels: { lower_body: { move: 'mengnan_wide_horse_sway', cycles: 3 }, torso_core: { move: 'mengnan_belly_wave_thrust', cycles: 3 }, arm_left: { move: 'mengnan_row_chest_punch', cycles: 3 }, arm_right: { move: 'mengnan_row_chest_punch', cycles: 3 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B3_c_pos_lock_point', label: '③ 阔步压迫锁肩+单指灵魂锁定镜头', duration: 0.86, channels: { lower_body: 'wide_funk_step', torso_core: 'funk_lock_freeze', arm_left: 'akimbo', arm_right: 'point_camera', head_gaze: 'mengnan_soul_deadpan_stare' } },
    ],
  },
  {
    code: 'M88',
    id: 'm88_shin_takarajima_xianren_baboon',
    skillId: 'chan_lower_body',
    zh: 'M88 猛男《新宝岛》名场面：仙人指路与狒狒挠头（5通道并行：双腿岔开马步摇摆 + 一指冲天仙人指路 → 双臂过顶随风摇摆狒狒挠头）',
    category: 'shin_takarajima_series',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '新宝岛仙人指路与狒狒挠头',
    parallelBreakdowns: [
      { id: 'B1_xianren_point_sky', label: '① 仙人指路：双腿岔开摆胯+右手一指冲天随风晃', duration: 1.28, channels: { lower_body: { move: 'mengnan_wide_horse_sway', cycles: 2 }, torso_core: { move: 'mengnan_wind_sway_torso', cycles: 2 }, arm_left: 'akimbo', arm_right: { move: 'mengnan_xianren_sky_point', cycles: 2 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B2_baboon_head_scratch', label: '② 狒狒挠头：岔腿随风大幅摇摆+双爪过顶疯狂挠头', duration: 1.52, channels: { lower_body: { move: 'mengnan_wide_horse_sway', cycles: 3 }, torso_core: { move: 'mengnan_wind_sway_torso', cycles: 3 }, arm_left: { move: 'mengnan_baboon_head_scratch', cycles: 3 }, arm_right: { move: 'mengnan_baboon_head_scratch', cycles: 3 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
    ],
  },
  {
    code: 'M89',
    id: 'm89_shin_takarajima_qinwang_tornado',
    skillId: 'chan_lower_body',
    zh: 'M89 猛男《新宝岛》C位Solo：秦王扫六合与龙卷风摧毁停车场（5通道并行：宽幅胸前横扫AOE → 双臂风车抡圆360°龙卷风旋身）',
    category: 'shin_takarajima_series',
    leaveChair: true,
    stageTarget: 'stage_flare',
    stageFacing: 'camera',
    learnFirst: true,
    learnTopic: '秦王扫六合与龙卷风摧毁停车场',
    parallelBreakdowns: [
      { id: 'B1_qinwang_sweep_aoe', label: '① 秦王扫六合：沉胯拧腰+双臂宽幅横扫千军AOE', duration: 1.36, channels: { lower_body: { move: 'mengnan_wide_horse_sway', cycles: 2 }, torso_core: { move: 'mengnan_qinwang_sweep_twist', cycles: 2 }, arm_left: { move: 'mengnan_qinwang_aoe_sweep', cycles: 2 }, arm_right: { move: 'mengnan_qinwang_aoe_sweep', cycles: 2 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B2_tornado_destroy_lot', label: '② 龙卷风摧毁停车场：双臂风车抡圆360°旋风转体', duration: 1.38, channels: { lower_body: 'mengnan_tornado_spin_360', torso_core: { move: 'mengnan_qinwang_sweep_twist', cycles: 2 }, arm_left: 'mengnan_tornado_windmill_arm', arm_right: 'mengnan_tornado_windmill_arm', head_gaze: 'flare_whip_spot' } },
      { id: 'B3_boss_akimbo_lock', label: '③ 旋风急停叉腰死盯镜头霸气定格', duration: 0.78, channels: { lower_body: 'wide_funk_step', torso_core: 'funk_lock_freeze', arm_left: 'akimbo', arm_right: 'akimbo', head_gaze: 'mengnan_soul_deadpan_stare' } },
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
      { id: 'B2_medley_belly_row', label: '② 猛男C位灵魂死盯+鼓点甩肚划船卡点拳', duration: 1.15, channels: { lower_body: { move: 'mengnan_wide_horse_sway', cycles: 2 }, torso_core: { move: 'mengnan_belly_wave_thrust', cycles: 2 }, arm_left: { move: 'mengnan_row_chest_punch', cycles: 2 }, arm_right: { move: 'mengnan_row_chest_punch', cycles: 2 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B3_medley_baboon_xianren', label: '③ 左手狒狒挠头+右手仙人指路随风岔腿摇摆', duration: 1.28, channels: { lower_body: { move: 'mengnan_wide_horse_sway', cycles: 2 }, torso_core: { move: 'mengnan_wind_sway_torso', cycles: 2 }, arm_left: { move: 'mengnan_baboon_head_scratch', cycles: 2 }, arm_right: { move: 'mengnan_xianren_sky_point', cycles: 2 }, head_gaze: 'mengnan_soul_deadpan_stare' } },
      { id: 'B4_medley_tornado_heart', label: '④ 龙卷风旋身360°接破亿猛男双手比心ThankYou', duration: 1.42, channels: { lower_body: 'mengnan_tornado_spin_360', torso_core: 'swan_poise', arm_left: { move: 'mengnan_thankyou_heart', cycles: 2 }, arm_right: { move: 'mengnan_thankyou_heart', cycles: 2 }, head_gaze: 'joy_groove_nod' } },
    ],
  },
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

export function buildRequestedActionPlan(spec, { variant = 'normal', extraArgs = {} } = {}) {
  const breakdownSteps = getActionBreakdownSteps(spec);
  const skillArgs = { variant, breakdownSteps, ...extraArgs };
  const suffix = variant === 'anomaly' ? '_anomaly' : '';
  const planId = `${spec.id}${suffix}`;
  const title = `${spec.zh}${variant === 'anomaly' ? ' [异变态]' : ''}`;

  // Multi-channel parallel breakdown execution path (M71–M84 & any decomposed spec!)
  if (Array.isArray(spec.parallelBreakdowns) && spec.parallelBreakdowns.length > 0) {
    return compileParallelBreakdownPlan(
      {
        id: planId,
        title,
        leaveChair: Boolean(spec.leaveChair),
        putPenDown: Boolean(spec.putPenDown ?? true),
        stageTarget: spec.stageTarget || 'stage_center',
        learnFirst: Boolean(spec.learnFirst),
        learnTopic: spec.learnTopic || spec.zh,
        learnStyle: spec.learnStyle || 'rhythm',
        breakdowns: spec.parallelBreakdowns,
      },
      { variant },
    );
  }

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
