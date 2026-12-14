# Momo 游戏动作对照与缺口

对照的是 [Momo 游戏动作](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/stage/actions.js)、[Motions 内置片段](../site/stage/actions.js)、[模组注册表](../site/motions/index.js)和[技能矩阵](capabilities.md)。本文所称缺口是缺少可复用的 Motions 模组、计划或场景绑定。部分行为已经由 Momo 游戏端代码实现。

## 已有能力

- 写字、快写、翻页、读书、喝可可、伸懒腰、打字和基础聊天手势都有共享内置片段。移植时先核对接触点和旧触发条件。当前直播版另有正对镜头的 `faceGaze` 求解，合并时保留 Motions 的翻页取消保护。
- `write_listen_briefly`、`volume_reach`、`tease_tip_pen_holder` 是独立动作模组。编排器也具备注视、脸部 FACS、挥手、点头、路径行走、起立落座、手部接触及道具谓词。
- 寞寞的新模型已有三态眼神和九项新增微表情形态，工作台可调 `daily`、`gaze`、`anomaly` 及笑眼分离。游戏此次使用新模型，旧表情演出仍由 Momo 的既有脚本驱动。

## 待制作或接入

| 优先处理 | 现有能力或旧参考 | 缺少的模组、编排或接入验证 |
| --- | --- | --- |
| 读到实际弹幕后的动作 | `write_listen_briefly`、`read_monitor`、`scroll_monitor`、`type_short` | 从写字进入，先扫副屏、停笔、按语气露出短表情，再打字并恢复同一页。同一句弹幕接一次；被剧情打断时撤掉临时表情和打字。 |
| 手机、桌面小物件 | [phonebreak.js](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/stage/phonebreak.js)、`look_phone`（别名 `check_phone`）、`page_smooth` | 摸到手机、握住、抬手、点按或滑动、放回。补独立的捡笔、扶纸、挪橡皮、整理桌面，跟踪手与道具的实际接触。 |
| 音量动作接回 Momo | `volume_reach` 和 `slider_and_compose`、[旧静音动作](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/volume.js) | 适配直播边框、滑块与游戏已有静音状态。抓住才允许拖动，提前取消时松手、恢复镜头和控件。 |
| 同桌打翻及扶正笔筒 | `tease_tip_pen_holder`、[游戏笔筒](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/stage/actions.js) | 将模组绑定到共享桌面里的原有笔筒。散笔位置维持到玩家扶正，寞寞保持注视后反馈。用接触与稳定帧提交扶正结果。 |
| 普通雷声与鸡叫衔接 | `jolt`、`nod`、`glance_offscreen`、[旧舞台](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/stage/stage.js) | 雷声不动、轻反应、完整惊跳三档。声源决定转头和视线，动画完成或取消都回到原姿势；剧情鸡叫仍由导演控制。 |
| 离桌、回位与越界 | `close_window_and_resume`、[breach.js](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/stage/breach.js)、[旧高潮](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/climax.js) | 离座倒水、空椅保持、从原方向回座。另做扒播放器边缘、露脸、缩回以及贴近镜头的独立段落，把遮挡和相机状态作为可恢复资源。 |
| 同桌凝视及恐怖变脸 | 三态眼神、`stare`、`stare_silent`、`slump`、`snap_close` | 增加笑眼与嘴角失配、局部脸部跟踪故障、黑脸遮蔽、全黑到突脸和角色视角切换。详见[演出编排](momo-scare-orchestration.md)。 |
| 3D 木头人 | [旧 3D 源码](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/games/vr/muto3d.js) | 抽出背身等待、数数、转身正视、冻结、偷看时停步、台阶式逼近、坐回去写字。回头与提前睁眼必须服从实际回合状态；与第三轮的剧情跳脸分别验收。 |
| 3D 专注力训练 | [旧走廊](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/games/vr/focus3d.js) | 抽出背身静站、墙后探半脸、视线锁定、缩回和关键帧突脸。接入三关走廊碰撞、光源、脚步及临界距离。 |
| 丢手绢与 2D 小游戏 | [旧丢手绢](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/games/vr/hanky3d.js)、[小游戏素材](../assets/momo-games/README.md) | 丢手绢补坐姿、回头摸取、绕圈交接及回座，保留纸片角色的视觉方案供对照。找不同和笔仙按原玩法登记所需画面、手笔状态和退出路径。 |

新动作在 `site/motions/` 注册唯一 ID。跨通道编排在 `site/plans/` 记录起始姿势、阶段、终末条件和取消恢复。注明占用的手、视线、脸、道具或机位，记录接触与声音帧。优先用共享模组和技能拼装，再补工作台未覆盖的部分。验收时同时做完整播放和中途取消，检查写字、道具和机位是否正确续上。
