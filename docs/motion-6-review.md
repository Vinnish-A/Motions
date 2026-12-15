# 第六轮动作复验

原图已按 [动作清单](momo-action-inventory.md) 中的 ID 覆盖，均在 [review](../review/) 下。表中记录的是这轮改动和需要观察的地方，视觉结论留给复验人。

| 场景 | 重点拼图 | 这次改动与复验重点 |
|---|---|---|
| 坐下带椅 | [sit_down](../review/sit_down.png) | 看第 3.63 秒前后。先坐实，脚贴地错开蹭动。脚底高度取解算后的骨骼，带椅段允许偏差 3 毫米。 |
| 起身与回座 | [stand_up](../review/stand_up.png) · [return_to_seat](../review/return_to_seat.png) | 双掌落点移到近沿，腿伸展时上身开始回正。回座增加桌角外侧的转向点。留意最后卸力时掌根是否提前离桌。 |
| 点播与起哄 | [sip](../review/sip.png) · [stretch](../review/stretch.png) · [finger_heart](../review/finger_heart.png) · [M04](../review/M04.png) · [nailoong_belly_laugh](../review/nailoong_belly_laugh.png) | 短饮与指心沿用通过的动作。伸展撤腕时转掌，摇花手先在胸前翻圈再展开。大笑左手降到嘴下，右手压腹，肩分两串抖。 |
| 旧圆珠笔 | [碰桌](../review/act1_return_knock_holder_spill.png) · [伸手接笔](../review/hold_hands_out_wait_and_catch.png) · [收拾](../review/upright_holder_pick_one_by_one.png) · [未还](../review/after_tidy_unreturned_blackout_stare.png) | 笔筒震倒后缩肩、跟视。落笔跟随两掌实际位置。按第一幕正文，未还笔时黑幕后笔先回到手里，盯人后亲手插回。 |
| 夺笔和插笔 | [D03](../review/patronizing_retrieve_pen.png) · [A07](../review/reconnect_cold_snatch_insert.png) · [扭曲敲笔](../review/twisted_pen_tap_return.png) | 用手上夹持点带动黄笔。重点看接触前一帧、筒口和松指那一帧。 |
| 异变 | [鸡叫](../review/rooster_jolt_locked_iris.png) · [拨灯](../review/lamp_flicker_frozen_listening.png) · [空饮](../review/sip_never.png) · [眼神错位](../review/asymmetric_eye_lag_stare.png) | 尽量把变化放在瞳孔、注视、眨眼和肩颈。带有错眼、停顿的剧情段仍保留异常。 |
| 越框 | [讨笔](../review/ib_blackout_crawl_demand_pen.png) · [夺笔](../review/ib_crawl_lunge_snatch_blackout.png) · [离开](../review/ib_spot_escape_brace_frame_exit.png) | 讨笔掌面翻起，抢笔可见笔杆。扶框使用出画侧手，网页边框由主仓绘制。拼图看手、身体和移步，需另在网页确认边框像素对齐。 |
| 同桌 | [推第二杯](../review/tablemate_closeup_push_cup2.png) · [低语](../review/fourth_wall_lean_close_whisper.png) · [三轮贴近](../review/tablemate_evasion_3tier.png) | 预先布置第二杯。手贴杯壁推出后再撤回。贴近时先放左腕，俯身后再伸右手。 |
| 筒子楼 | [停步](../review/dead_stillness.png) · [拖步](../review/butoh_limp_drag.png) · [碎念](../review/gonjiam_whisper_spasm.png) · [扑抓](../review/blackout_blink_lunge.png) | 跟视、非对称压髋拖行、颈部靠近、肩领前扑后收肘。样片取实际追逐骨骼，使用独立底色，没有楼道灯光、声音和碰撞。 |
| 手部与道具 | [键盘](../review/type_loop.png) · [快翻](../review/page_turn_q.png) · [回翻](../review/page_back_q.png) · [转笔](../review/pen_spin_fumble_cute_save.png) · [卡片](../review/write_card.png) | 键盘实体和打字手共用坐标，翻页先放笔、另一手让位。笔在手部求解后绕转，卡片有独立墨迹。 |
| 近身手势 | [托腮](../review/M35.png) · [捂耳](../review/M43.png) · [摸耳](../review/M53.png) · [开关灯](../review/M58.png) · [扶筒](../review/M60.png) | 捂耳和摸耳需重点看指腹离皮肤的距离。开关灯使用单手，笔筒已正时只扶稳，不平移。 |
| 站立点播与 314 | [撑桌](../review/M28.png) · [关窗](../review/M56.png) · [地板舞](../review/M71.png) · [314 回旋](../review/street_thomas_groove.png) | 68 个离座计划均用单个固定机位。前六格含退椅、撑起、走位，接着取四格主体动作，最后两格回座。314 轮播用房间实际执行函数，末段收步。 |

## 复拍方法

在 Motions 根目录运行。每个独立片段重新加载页面。单拍坐下会自动先起身。需要散落笔、待接笔或第二杯的片段按场景单独布置。验收相机固定到最终 WebGL 绘制，音量滑块按网页控件的位置投影到验收画面。

```sh
python3 tools/review.py stand_up sit_down return_to_seat
python3 tools/review.py act1_return_knock_holder_spill hold_hands_out_wait_and_catch upright_holder_pick_one_by_one
python3 tools/review.py M29 M43 M53 M56 M58 M60
python3 tools/review_vr.py dead_stillness butoh_limp_drag gonjiam_whisper_spasm blackout_blink_lunge
```

本轮图片每张取 10 或 12 帧。骨架和道具测量不能排除帧间网格穿插。光线下的眼神、指腹接触、发梢和长舞步需要结合实时预览判断。
