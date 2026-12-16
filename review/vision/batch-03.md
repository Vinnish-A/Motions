# 逐帧验收 · 第 3 批（59 张：通过 15，不通过 38，拿不准 6）

## 共性问题
1. 头发：0 秒那一格是一整块僵硬的片；低头时鼓成穹顶，或者水平甩出去。是头发物理的初始化或阻尼出了问题。
2. 手靠近台灯时被照成纯白，看不清细节。
3. 舞蹈从定格回到直立只用约 0.4 秒，几乎是瞬移。
4. 打字场景的布局：键盘不在手的前方，5 个打字片段全是手按在本子上、眼睛看着右边。先改场景。

## 不通过
| ID | 格子 | 问题 | 建议 |
|---|---|---|---|
| stand_up | 2.43–3.12s, 5.03s | 双臂笔直前伸、悬在纸面上方，手没压在近侧桌沿；5.03s 膝盖已经伸直，躯干还水平趴着 | 手直接落到近侧桌沿再发力；伸膝和抬躯干同时进行 |
| startle_knock_holder_scramble | 0.38s, 1.17–3.50s | 没有受惊回缩，像是主动去碰倒的；锁肘 | 先 0.2 秒耸肩后缩，再误扫；按桌时弯肘 |
| stifle_yawn_pat_cheeks | 3.20–4.03s | 双手悬在头两侧，像投降 | 掌心贴到颧骨上拍两下 |
| street_dab_groove | 1.88–3.40s | 读不出 Dab；从弓步一下回到直立 | 一只手臂斜向上伸直；收势加一步换重心 |
| street_thomas_groove | 1.52–1.88s | 人悬空坐着，没有手撑地 | 用手撑地 |
| street_windmill_freeze | 1.52–3.40s | 0.36 秒内从直立变成倒立；和清单写的不一样 | 按清单重做，补上落地和起身 |
| stretch | 5.28s | 收势时手腕下垂，像提线木偶 | 手臂沿外弧落下，掌心朝内，回到桌面 |
| stretch_far | 6.70s | 同上 | 同上 |
| stretch_forward | 1.77–4.43s | 两腕交叉成 X，没有十指交叉往前推 | 十指交叉，翻掌前推，背微弓 |
| stretch_side | 2.83–4.45s | 躯干没有侧屈，只有头在歪 | 侧屈 15–20 度 |
| tablemate_closeup_push_cup2 | 0.45–4.00s | 头发盖住脸约 2 秒；手可能从笔筒后面穿过；杯子没被推出去 | 杯子放在手前方看得见的地方，推 12 厘米，眼睛看着空位 |
| tap_fingers_desk_2tier | 1.33–5.07s | 左手被笔筒挡住 | 敲击点移到笔筒左前方 |
| tap_timer | 0.87–1.28s | 握着笔的拳头和计时器重叠 | 先放下笔，用食指去按 |
| taunt_lonely_chuckle | 0.40–3.20s | 不是托腮；右臂锁肘；没有敲笔杆 | 肘撑在桌上托腮，手指轻敲，眼睛半眯 |
| tease_tip_pen_holder | 1.02–3.07s | 整只手把笔筒拽倒；之后五指僵硬张开 | 用食指慢慢推过平衡点 |
| think_pen_chin | 0.67–2.68s | 像在抱肩，下巴没被托住 | 右肘撑桌，指节抵住下巴 |
| thumbs_up | 0.17–1.57s | 动作绑错了，变成了看手机 | 修好映射 |
| thunder_startle_react | 0.40–2.38s | 没有耸肩；手悬在胸前，没贴上去 | 耸肩，双手一颤，掌心贴胸口 |
| tick_todo | 0.52–1.80s | 两手重叠；打勾打在了本子上，不在便签上 | 左手让开，落笔在便签上 |
| tilt_head | 0.17–1.57s | 一直低头写字 | 先抬眼，再偏头 |
| tuck_hidden | 1.45–5.82s | 手捂住眼睛和鼻子，像在捏鼻子 | 手沿着耳后走，脸要露出来 |
| twisted_pen_tap_return | 3.50–4.05s | 笔没握在手里；回去的路线绕了个大弧 | 全程握紧，沿最短路径回去 |
| twisted_perfunctory_demo | 1.05–3.90s | 双手大幅举起，像投降 | 单手举到一半停住，嘴角假笑，冷淡地收手 |
| type_hesitate / type_long / type_notes / type_short | 全程 | 手压在本子上打字，键盘不在手下 | 先改场景，键盘放到手前方 |
| type_loop | 0.75–2.38s | 一开始手里就拿着手机 | 改成双手在键盘上连续敲 |
| uncaught_pen_fade_to_blackout | 0.38–3.50s | 锁肘；没有笑意渐收；不在黑场里就复位了 | 弯肘、掌心向上；先笑再收；黑场里复位 |
| upright_holder_pick_one_by_one | 0.00→0.77s, 6.08→6.85s | 道具状态跳变；笔筒瞬移回原位 | 一开始就是散落状态，最后用手推回去 |
| vod_dm_intercept_erase | 0.65–2.58s | 左臂锁肘，没有横抹 | 手腕落在桌沿，横向快速抹过去 |
| volume_reach | 1.87–5.52s | 头出了画面；没有推椅撑桌；滑块在画面外 | 补全起身，调整机位 |
| welcome_pause_tuck_wave | 0.00s 起 | 场景里留着倒下的笔筒；挥手是两根指头 | 重置道具，用整个手掌挥 |
| window_linger | 4.78–5.47s | 两只眼睛看向相反的方向 | 双眼同步看向窗户 |
| write_card | 全程 | 没有卡片，没有吹墨 | 补上道具和收势 |
| yawn_cover | 1.13–2.25s | 手捂的是眼睛 | 掌心盖住嘴，下巴微抬 |
| yawn_stifle | 全程 | 手没抬起来 | 抬手遮住下半张脸 |
| zombie_thriller_dance | 0.48–3.92s | 像 Dab，不像 Thriller | 双臂一起举向一侧，手腕下垂成爪，侧移耸肩 |

## 拿不准
stance_shell_rejection_glitch（抽动可能落在两次采样之间）、tap_pen、tuck_hair_pearl_pin、write_burst、write_fast、write_think

## 通过
stare stare_silent street_locking_point street_toprock_sixstep street_waacking_vogue tablemate_evasion_3tier twisted_dead_stare twisted_mock twisted_perfunctory underline wave_small wrist_roll_relief_sigh write write_listen_briefly xianren_baboon
