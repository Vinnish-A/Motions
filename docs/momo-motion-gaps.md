# Momo 游戏动作对照与缺口

这份文档对照的是[直播间剧情片段](../site/motions/live-room-suite.js)、[Motions 内置片段](../site/stage/actions.js)、[模组注册表](../site/motions/index.js)和[技能矩阵](capabilities.md)。这里说的缺口，指的是缺少可以复用的 Motions 模组、计划或场景绑定；其中有些行为，Momo 游戏端的代码已经实现了。

## 已有能力

- P2 已经把 33 个剧情片段、它们的别名和 Ib 定格钩子接进了直播间。桌面场景和同桌场景共用同一个 [PenHolderProp](../site/fixtures/pen-holder-prop.js)，`tease_tip_pen_holder` 操作的也是这个笔筒。
- 写字、快写、翻页、读书、喝可可、伸懒腰、打字和基础的聊天手势，都有共享的内置片段。移植时先核对接触点和旧的触发条件。当前的直播版另外有一个正对镜头的 `faceGaze` 求解，合并时要保留 Motions 里防止被打断仍翻页的保护。
- `write_listen_briefly`、`volume_reach`、`tease_tip_pen_holder` 是独立的动作模组。编排器还提供注视、脸部 FACS、挥手、点头、路径行走、起立落座、手部接触和道具谓词。
- 寞寞的新模型已经有三态眼神和九个新增的微表情形态，工作台里可以调 `daily`、`gaze`、`anomaly` 和笑眼分离。游戏这次换用新模型，但旧的表情演出仍然由 Momo 原有的脚本驱动。

## 待制作或接入

| 优先处理 | 现有能力或旧参考 | 缺少的模组、编排或接入验证 |
| --- | --- | --- |
| 读到真实弹幕后的动作 | `write_listen_briefly`、`read_monitor`、`scroll_monitor`、`type_short` | 从写字状态进入：先扫一眼副屏，停笔，按弹幕的语气露出一个短表情，再打字回复，最后回到同一页接着写。同一句弹幕只回应一次；如果被剧情打断，要撤掉临时表情和打字动作。 |
| 手机和桌面小物件 | [phonebreak.js](https://github.com/Vinnish-A/Momo/blob/main/site/js/stage/phonebreak.js)、`look_phone`（别名 `check_phone`）、`page_smooth` | 摸到手机、握住、抬起来、点按或滑动、放回去。另外补上独立的捡笔、扶纸、挪橡皮和整理桌面，并跟踪手和道具之间的实际接触。 |
| 音量动作接回 Momo | `volume_reach` 和 `slider_and_compose`、[旧静音动作](https://github.com/Vinnish-A/Momo/blob/main/site/js/volume.js) | 适配直播画面的边框、滑块和游戏里已有的静音状态。手真正抓住滑块之后才允许拖动；如果提前取消，就松手，并把镜头和控件恢复原样。 |
| 普通雷声和鸡叫的衔接 | `jolt`、`nod`、`glance_offscreen`、[旧舞台](https://github.com/Vinnish-A/Momo/blob/main/site/js/stage/stage.js) | 雷声分三档反应：不动、轻微反应、完整的惊跳。转头和视线的方向由声音从哪来决定；动画播完或被取消，都要回到原来的姿势。剧情里的鸡叫仍由导演控制。 |
| 离桌、回座和越界 | `close_window_and_resume`、[breach.js](https://github.com/Vinnish-A/Momo/blob/main/site/js/stage/breach.js)、[旧高潮](https://github.com/Vinnish-A/Momo/blob/main/site/js/climax.js) | 离座去倒水，这段时间椅子一直空着，回来时从原来的方向坐下。另外单独做几段：扒住播放器边缘、露脸、缩回去、贴近镜头。遮挡和相机状态要当作可以恢复的资源来管理。 |
| 同桌凝视和恐怖变脸 | 三态眼神、`stare`、`stare_silent`、`slump`、`snap_close` | 增加笑眼和嘴角对不上、脸部局部跟踪故障、黑脸遮蔽、从全黑到突脸，以及切换到角色视角。详见[演出编排](momo-scare-orchestration.md)。 |
| 3D 木头人 | [旧 3D 源码](https://github.com/Vinnish-A/Momo/blob/main/site/js/games/vr/muto3d.js) | 从旧代码里抽出这些动作：背过身等待、数数、转身正视、定住、被偷看时停步、一级一级地逼近、坐回去写字。回头和提前睁眼必须服从实际的回合状态；这部分和第三轮的剧情跳脸分开验收。 |
| 3D 专注力训练 | [旧走廊](https://github.com/Vinnish-A/Momo/blob/main/site/js/games/vr/focus3d.js) | 抽出这些动作：背过身静静站着、从墙后探出半张脸、视线锁定、缩回去，以及关键帧上的突脸。接入三关走廊的碰撞、光源、脚步声和临界距离。 |
| 丢手绢和 2D 小游戏 | [旧丢手绢](https://github.com/Vinnish-A/Momo/blob/main/site/js/games/vr/hanky3d.js)、[小游戏素材](../assets/momo-games/README.md) | 丢手绢要补上坐姿、回头摸手绢、绕圈交接和回座，并保留纸片角色的视觉方案供对照。找不同和笔仙按原来的玩法，登记需要哪些画面、手和笔处在什么状态，以及怎么退出。 |

新动作在 `site/motions/` 里注册一个不重复的 ID。跨通道的编排写在 `site/plans/`，记下起始姿势、各个阶段、终末条件，以及取消后怎么恢复。写明占用了哪只手、视线、脸、哪件道具或哪个机位，并记录接触帧和声音帧。优先用已有的共享模组和技能拼出来，工作台没覆盖到的部分再补。验收时既要完整播放一遍，也要在中途取消一次，检查写字、道具和机位能不能正确接上。
