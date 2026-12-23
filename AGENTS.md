# Motions

这个仓库为 Momo 编写和预览动作，范围包括角色、直播空间和小游戏。环境配置、模组接口和接回 Momo 的步骤见 [README.md](README.md)。

- 和 Momo 一起开发时，先看主仓的 `docs/development.md`。各仓的分工是：角色的身体、编舞、动作时序和道具接触由 Motions 实现；剧情条件归 Monet，自然语言匹配归 Mogents，镜头、声音和页面调度归 Momo。
- 直播间的 35 个剧情片段、它们的别名和 Ib 定格钩子，都由 `site/motions/live-room-suite.js` 接入。笔筒只用 `site/fixtures/pen-holder-prop.js` 里的 `PenHolderProp`。
- 新动作写在 `site/motions/`，并在同目录的 `index.js` 里注册一个不重复的 ID。
- `site/stage/` 是共享运行时，Momo 直接加载它。普通动作写在各自的模组里；如果要改共享骨架或执行器，就要同时在预览页和直播间里验证。
- 本仓库是 [Momo](https://github.com/Vinnish-A/Momo) 游戏素材的唯一来源，所有新增或修改的模型、建模工程、面部形态、动作、贴图和场景素材都在这里维护。角色资产放在 `site/models/`，小游戏的场景和贴图放在 `assets/momo-games/`，测试场景放在 `site/fixtures/`，跨通道的计划放在 `site/plans/`。
- 重构旧动作之前，先看 [Momo 游戏里的现行代码](https://github.com/Vinnish-A/Momo/tree/main/site/js/stage)和[动作差距](docs/momo-motion-gaps.md)。做黑脸、脸部故障和高潮动作时，参考[演出编排](docs/momo-scare-orchestration.md)。
- 用 `python tools/build.py` 生成 `dist/`。浏览器验证可以运行 `python tools/smoke.py`，它需要 Playwright 和 Chromium。要检查单个姿态，可以用预览页的 `motionLab` API 一步一步推进。
- 提交模组时写清楚四件事：它从哪个基础动作进入，占用哪只手或哪件道具，哪些事件对时序有要求，以及被打断时怎么处理。
- 新动作外包给网页端的 Gemini，规范见 [docs/outsourcing.md](docs/outsourcing.md)：一次只交一个动作，只改 `site/motions/` 里的单个文件和 `index.js`，不碰 Momo 主仓和共享运行时；每个动作都要在 Motions 里独立渲染并验收后才收。

## 坐姿、衣服和头发：已经固定，不许再动

2026-12-22 查清：她肚子插进桌面、衣服鼓成裙子、头发穿透手臂，三个毛病都“修好”过，又都回来了。原因有三条，下面的规矩就是为了堵住它们。

- **修在共用的地方。** 桌沿裁切以前只写在预览页 `scene.js`，直播间从来没有拿到。凡是她身体、衣服、头发的修复，只能写在 `site/stage/rig.js`，`scene.js` 和 Momo 的 `stage.js` 里不许另写一份。
- **桌子遮挡和衣服裁切是一件东西，叫 `rig.deskMask`。** 要显示全身就把它隐藏，裁切跟着关。不许另建遮挡体，不许单独开关裁切，不许靠挪椅子、改桌子尺寸去凑。
- **不许为了某个动作改她的网格、衣服、权重、描边或发色。** 大风车为了不穿帮，把下摆撑大、收了裤腰、重算了法线，结果她平时坐着也变了样。动作和衣服打架，就改动作；改不好就删动作。模型文件是什么样，画面里就是什么样。
- **往弹簧骨加碰撞体以后，必须设 `springBoneManager._isSortedJointsDirty = true`。** 漏掉这一句，碰撞体就不跟着身体走，头发会直接穿过去，而且不报错。
- **长发每一缕有固定归处，由 `rig.js` 的 `LongHair` 摆。** 前面两缕贴着胸口，其余披在背后，形状就是模型自带的那条弧线。以前交给弹簧一节一节往外推，头发就拧成 S 形、搭到肩外，做完动作也回不到原处，调刚度、重力都治不好。平时的垂法只改 `LongHair`；披到脸上、倒挂这类演出仍由弹簧管，两边自己过渡。`live_body_test.py` 会查弯折角度，也查做完动作头发有没有回到原处。
- **大风车（M72）已经从各仓库删除，不许恢复，也不许从旧提交里捡它的代码。** 撤掉一个改动时，要拿改动之前的版本逐段对比，确认没有残留，也没有误删原来就有的代码。
- **动作不许抖。** 手、手肘、手机、笔逐帧看都要顺。`rig.js` 里的限制（胳膊能弯多少、手肘能张多开）一律连续求解、渐变切换，不许每帧从几个固定角度里挑，也不许到了某个距离就硬切，否则手肘来回跳，手和手机跟着抖（2026-12-22 查出的根因）。换动作时手的目标会突变，由 `_arm` 和 `_penReach` 缓过去，不要在动作里自己写死。改完在主仓跑 `python3 -B tools/test/motion_shake_test.py`。
- **验收看直播间，不只看预览页。** 改了 `rig.js`、姿势、椅子、桌子或镜头，都要在主仓跑 `python3 -B tools/test/live_body_test.py`。`smoke.py` 测的是 `dist/`，要先运行 `tools/build.py`。
- **笔由手带着走，不许单独去够纸面。** 以前“写字不跟手”修不好，根因是笔和手各走各的：手跟着一个平滑过、慢半拍的目标，几乎不动；笔却每帧被拉到笔画上，在指缝里来回滑 3 毫米左右，手指不跟着动。现在 `rig.js` 里只有一条链，同一帧从上往下算完：动作给出笔尖落点，手臂反解到位（`_penReach`），剩下几毫米由拇指、食指、中指带着笔走（`_penFingers`），最后按手和手指摆笔（`_placePen`）。以后：
  - 不许在 `_placePen` 里把笔往目标点挪，不许只给手或只给笔加平滑、噪声、偏移。要缓动就缓动两者共用的落点。
  - `penHeld` 只表示动作想不想拿笔。真正拿到多少看 `rig._penW`：手指先到笔上，笔才离开纸面。要判断笔在不在手里，看 `_penW`。
  - 动作要自己控制拿笔那只手的手腕时，起始姿势用 `handAsWrist()` 取。`handPen` 的 `d1` 是笔的朝向，不是手指的朝向，直接拿来当手指方向，手会歪进桌面。
  - 改了握笔、手臂或写字动作，要在主仓跑 `python3 -B tools/test/pen_hand_test.py`。
- **闲时动作只有一套调度**，在 `site/stage/actions.js` 的 `Brain`。她大部分时间就是在写题，隔 25 到 60 秒才动一下。以前直播间又叠了一套，她几秒动一次，像多动症。嫌她动得少，就改这里的间隔，不许另起定时器。
- **她的房间只有一间，就是 `site/room.js`。** 直播间、回放、缩略图、找不同里的房间图，全部由 `tools/room_bake/` 从它渲染出来，坐标写在同一次生成的 `room.json` 里。以前那套手绘房间已经删掉，不许从旧提交里找回来，也不许另画一张、另存一套坐标。改了房间，依次跑：
  - `python3 -B tools/room_bake/bake.py render`：分灯渲染，十几分钟；只改一处时后面加名字前缀，比如 `render measure open.`。窗帘碰到窗台或窗框时会直接报错。
  - `python3 -B tools/room_bake/bake.py mix`：合成夜、黄昏、白天、关灯等各版。只调灯光颜色和亮度，改 `mix.py` 的 `LOOK`，跑这一步就行。
  - 主仓的 `python3 -B tools/test/thumbs.py`：重拍所有拍到房间的静图。
