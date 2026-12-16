# 逐帧验收 · 第 2 批（67 张：通过 17，不通过 41，拿不准 9）

## 共性问题
1. 6 张被渲染成了"看手机"：perk_cold_look、perk_look、perk_look_past、perk_turn、point_monitor、shh_finger。左手从桌上拿起手机，举到胸前一直看。怀疑复拍时映射错了，查一下 tools/review.py，修好以后重拍。
2. 第 0 秒那一格：头发是收拢的，到下一格突然甩开；笔筒常常在第 0 秒缺席。这是物理和道具初始化的问题。
3. 头部的小动作在这个机位下看不出来。点头、摇头、耸肩、叹气、偷笑，幅度都太小，而且头一直低着。
4. 女鬼和 C、D 编号的动作不够吓人：几乎都是普通的正面对视，脸是可爱的中性表情。

## 不通过

| ID | 格子 | 问题 | 建议 |
|---|---|---|---|
| nailoong_belly_laugh | 1.37–3.15s | 手捂的是眼睛和鼻梁，看着像捂脸哭；没有前折，没有抖肩；1.72s 手指贴进脸里 | 一手遮嘴、一手捂肚子，前折，两串抖肩，配笑脸 |
| nb_cross | 0.10–0.90s | 笔尖几乎不动 | 加大位移，画出两道斜线，最后提腕 |
| nod | 0.28–0.87s | 头一直往下压，没有抬起来，也没看镜头 | 先抬眼对镜头，再下颌一压一回 |
| nod_double | 0.45–1.33s | 同上，数不出两下 | 第一下深，第二下浅 |
| page_back_q | 0.53s | 纸页没被碰到就自己掀起来 | 页角跟着手指走 |
| page_back_q | 1.05–1.40s | 左手越过身体压在执笔手上，两手叠在一起 | 加一个让位的动作 |
| page_smooth | 0.37–3.37s | 只是食指点纸，掌根没落下，也没推平 | 掌根平压，沿页边推两次 |
| page_turn | 1.85–2.47s | 两手手指穿插，笔杆穿过左手 | 两手错开，或者左手先撤 |
| page_turn_q | 0.97–1.13s | 同样穿模，翻完以后右手还交叉压着 | 同上，翻完收回右手 |
| patronizing_retrieve_pen | 0.65→1.07s | 倒着的笔筒没人碰就瞬间立起来 | 加上扶起的动作，或者场景一开始就让它立着 |
| patronizing_retrieve_pen | 1.07–2.77s, 3.18–3.60s | 笔自己立着或悬在半空，没在手里 | 笔必须在手里 |
| patronizing_retrieve_pen | 1.50–2.33, 3.18–4.03s | 双臂笔直前伸，肘部锁死 | 弯肘，轻拍的动作放在手腕上 |
| pen_hover_phantom_trace | 全程 | 看不出笔尖悬空画圈，没有假笑 | 笔尖明显离开纸面画圈，嘴角僵硬地假笑 |
| pen_lip_tap | 0.70–2.78s | 笔尾没碰到嘴唇 | 腕再抬高，让笔帽碰到下唇 |
| pen_spin_fumble_cute_save | 0.38–2.25s | 看不到转笔、滑脱、弹起；双臂锁肘；没有微惊的表情 | 先让笔脱手，再弯肘双手捧住，配上惊讶和笑 |
| pen_twirl | 全程 | 一直是握笔姿势，没有绕指 | 做出指间绕笔，眼神放空 |
| perk_cold_look/perk_look/perk_look_past/perk_turn/point_monitor/shh_finger | 全程 | 渲染成了看手机 | 修好映射后重拍 |
| phone_touch_peek_mute | 0.35s, 2.78s | 前臂穿过笔筒；手机屏幕不亮 | 手的路线绕开笔筒，屏幕亮起来 |
| pout | 全程 | 一直低头，没有看人、鼓腮、扭头 | 抬头看镜头，鼓腮，扭头 |
| press_enter | 0.67–1.35s | 手没去碰键盘 | 右手移到键盘上按回车 |
| qbox_boundary_lean_bite | 0.78–3.50s | 左臂锁肘直撑；没有前压；表情不冷 | 弯肘撑桌，肩往前压，表情冷下来 |
| qbox_casual_brush_off | 0.60–1.80s | 两臂伸直，看不出掸页角 | 指尖快速掸一下，肘保持弯曲 |
| read_monitor | 5.90s | 没有收势，视线没回到桌面 | 补上收势 |
| reconnect_cold_snatch_insert | 0.32–1.62s | 笔自己立着或悬在半空；右臂锁肘 | 笔在手里，肘弯着 |
| reconnect_cold_snatch_insert | 全程 | 没有扶起笔筒；表情不冷 | 补上扶笔筒，表情改冷 |
| return_to_seat | 3.32s | 直接从桌子中间穿过去 | 绕过桌角走 |
| rooster_jolt_locked_iris | 0.28–0.58s | 只眯了一下眼，没有惊跳；之后的对视不吓人 | 肩猛地一提，眼睛瞪大锁住镜头 |
| rub_hands | 1.28–2.63s | 十指交扣，像在祈祷 | 掌心相贴，来回错动 |
| rub_temple | 0.95–3.35s | 手悬在头外侧，离太阳穴差一个头宽 | 指腹贴到太阳穴上 |
| settle_in | 全程 | 几乎没动 | 加大躯干和肩的幅度 |
| shake_hand | 0.25–1.97s | 笔还在手里，甩腕幅度小 | 先放笔，再明显地甩腕 |
| shake_head | 全程 | 头一直低着，看不出摇头 | 先看人，再加大摆幅 |
| shoulder_roll | 全程 | 肩几乎没动 | 明显地提肩、往后绕、沉下去 |
| shrug | 0.38–1.53s | 只翻了左掌，右手还在写字 | 双掌翻起，双肩一起提 |
| sigh_drop | 全程 | 看不出塌肩 | 加大吸气和塌肩的幅度 |
| sip_cocoa_cup_both_hands | 1.82s, 4.72s | 杯子侧倒约 90°，杯口朝外 | 杯子全程竖直 |
| sip_cocoa_cup_both_hands | 1.82s, 4.13s | 右臂锁肘；中途变成单手拿杯；看不到吹气 | 弯肘，双手捧着，补上吹气 |
| sip_never | 4.20–5.60s | 杯子贴到了嘴上，和 sip_read 一样 | 杯子停在嘴前一掌远，做吞咽，眼神发直 |
| small_laugh | 全程 | 脸被头发遮住，看不到笑 | 抬一点头，露出嘴角，肩短促地抖 |
| smirk_freeze_iris_lock | 0.93–2.80s | 没有"低头抬眼"，定住的是普通的脸 | 低头、抬眼、瞳孔锁定 |
| social_shake_laser_rain | 0.47–3.73s | 手臂姿势一直不变，前臂贴脸，可能穿模 | 双臂交错划过胸前，前臂离开脸 |

## 拿不准
- neck_roll_full：看不到仰头那半圈；眼睛半睁。
- neck_snap_hand_keeps_writing：头只歪了 15–20°，不到 32°；表情偏可爱。
- notebook_page_turn_smooth：0.30–1.22s 左臂伸直去够页角；之后是点纸，不是沿中缝抹平。
- page_back：0.83s 左页的字闪没了一帧；翻完以后左手交叉压着。
- read_finger：手指一直指在空白的右页上。
- sit_back：看不出靠上椅背。
- sleepy_sway：幅度小，"惊醒扶正"不明显。
- stance_alien_curiosity_tilt：表情偏萌。
- stance_contract_stillness：普通的中性脸，不吓人。

## 通过
neck_stretch、pen_put、pen_take、phone_hold、provoke_fake_drop_pen_refuse、qinwang_tornado、read_book、rub_eyes、rub_neck、scratch_head、scroll_monitor、self_stretch、sip、sip_read、sit_down、sleeve_adjust、soft_call_out_regular
