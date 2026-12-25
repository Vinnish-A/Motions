# Motions

Motions 是一个独立的预览工作台，用来编写、编排和验证寞寞（Momo）的动作模组、三态眼神和全身交互任务。仓库里有三部分内容。

1. **寞寞的精修模型和三态眼部系统。** 模型是 `site/models/momo-aloof.vrm`（VRM 1.0），眼神控制器是 `site/eye-state.js`。改模包括：刘海修到齐眉，并且不会在运行时塌下来遮住眼睛；柔和的杏眼，栗棕到琥珀色的虹膜；圆润自然的鹅蛋形下巴；右鬓一枚香槟银色的 3D 珍珠发卡；收窄后自然下垂的袖子；上衣的重磅棉针织法线、亨利领贝母扣和口袋上的小刺绣。眼神分 `daily`、`gaze`、`anomaly` 三态，可以渐进切换，笑眼和嘴角也能分开控制。细节见[改模说明](docs/momo-refinement.md)。
2. **单动作与神态模式。** 这个模式和 Momo 的直播桌面环境一致，内置 `write_listen_briefly`、`volume_reach`、`tease_tip_pen_holder`（故意推倒笔筒、让笔滚出来）以及全部内置片段。光照可以在普通直播和雨夜冷窗两种之间切换，另有 11 个检查机位。
3. **Phase 1–3 的连续动作编排和恐怖导演运行时。** 主要能力如下：
   - 57 项分成起始、中割、终末三段的连续技能；
   - `flow` 让相邻动作提前预热、互相重叠，再用 $C^1$ 连续的最小加加速度曲线衔接，节点之间不会停下来定格；
   - 可以用 `steps` 简写，或者用 `motionLab.dsl()` 链式调用来写计划；
   - `triggerSignal` 能在实时弹幕、惊雷、手机和恐怖异变到来时，平滑地打断当前动作；
   - 精修过的桌面直播间，以及缩短版 3D 窗帘的三层藏脸系统；
   - 六种状态的实时 3D 恐怖表情控制器；
   - 全身步行，用 A* 绕开障碍；
   - 视线、表情和手势同步重叠；
   - 按实测接触误差不断修正的手部交互；
   - 用 Swing-Twist 分解实现的解剖关节活动度（ROM）限位；
   - 速度和强度可以实时调节；
   - 高动态的**跳投**，以及带侧闪、潜闪的**四连击拳击**。

## 拉取、构建、启动

需要 Git、Python 3.10+，以及支持 WebGL 2 和 import maps 的现代浏览器。运行依赖都随仓库提供，构建和预览可以完全离线。

```bash
git clone https://github.com/Vinnish-A/Motions.git
cd Motions
python3 tools/build.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

如果本地已经有仓库，用下面几条命令同步最新的 `main` 并启动：

```bash
git checkout main
git pull --ff-only origin main
python3 tools/build.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

打开 `http://127.0.0.1:8000/` 后，有两种模式可用。

- **单动作与三态神态。** 默认加载精修版寞寞模型。在右上角「角色模型」里可以切换模型，也可以用 `?model=wraith` 换成终局的女鬼。用 `?clip=tease_tip_pen_holder`、`?clip=volume_reach`、`?clip=write_listen_briefly` 播放对应动作。界面上可以随时切换光照（普通直播、雨夜冷窗光）和神态（日常温柔·疏离、同桌凝视、异常渐进），也可以打开笑眼分离。
- **任务编排。** 点右侧的「任务编排」标签，或者直接访问 `?plan=close_window_and_resume`、`?plan=jump_shot_basketball`、`?plan=boxing_slip_weave_combo`。这里可以切换全身书房、室内球场、搏击训练场和故障实验四种场景，编辑、校验和执行 JSON 计划，并实时拖动四个参数：动作速度（`0.4×–2.0×`）、动作强度（`0.3×–1.6×`）、肘部方向（自然、内收、外展）和肩关节活动度上限（`168° / 115° / 82°`）。

| 路径 | 用途 |
| --- | --- |
| `site/models/momo-aloof.vrm`、`site/models/momo-wraith.vrm` | 前者是寞寞的精修正式模型，有 66 个形态、3D 发卡和贝母纽扣，衣物用切线空间法线；后者是终局女鬼模型，由 `tools/build_momo_wraith.py` 从精修模型确定性地生成，需要 `numpy`、`Pillow`、`scipy`。精修模型原来的构建脚本和供体素材已经移出仓库，可以在 git 历史里找到 |
| `site/eye-state.js` | 控制同一双眼睛在 `daily` → `gaze` → `anomaly` 三态之间渐进，负责笑眼分离，切回时不留痕迹 |
| `site/orchestration/` | 计划 Schema 校验、资源锁仲裁、谓词引擎、VRM 身体能力探测、60 Hz 任务执行器和世界状态管理 |
| `site/skills/` | 50 项分段技能，每项都分为起始（Entry）、中割序列（Breakdowns）和终末提交（Terminal）三段 |
| `site/controllers/` | 手部接触的反馈修正、双腿的双骨解析 IK 和足底锁定、解剖关节活动度和肘向限位（Swing-Twist）、A* 绕障规划、FACS 面部适配 |
| `site/fixtures/`、`site/plans/` | 铰链窗、可挪动的书椅、音量滑块、篮球架和抛体篮球、单摆重沙袋和闪避杆，以及 6 个内置展示用的 JSON 计划 |
| `site/motions/`、`site/stage/` | 单动作模组（包括 `tease_tip_pen_holder`、`volume_reach`、`write_listen_briefly`），以及 Momo 的 `Performer`、`Rig`、`Ink` 运行时 |
| `tools/smoke.py`、`tools/verify_momo_model.py`、`tools/verify_orchestration.py` | 依次是旧动作回归测试、寞寞模型和三态眼神验收，以及 38 项浏览器验收（全身编排、关节限位、跳投、摇闪拳击） |
| `docs/` | [寞寞改模说明](docs/momo-refinement.md)、[能力与限位矩阵](docs/capabilities.md)、[编排协议与上游差异](docs/orchestration.md)、[量化验证报告](docs/validation.md) |

## 内置展示示例（`site/plans/`）

1. **`slider_and_compose`：多通道并行表演，伸手拉音量滑块。** 她一边写字，一边点两下头，并带上 `AU12` 微笑；然后停笔，右手仍握着笔，左手朝镜头挥一挥；接着放下笔，左手撑住桌子，右手捏住滑块，根据实测接触误差边拖边修正，把它拖到 `1.0`；最后松手、拿起笔继续写。
2. **`walk_chair_and_crouch`：全身绕障步行、下蹲起立、挪椅入座。** 她停笔、放笔，把椅子往后推开站起来；绕着桌子边走边看向窗户并微笑；按参数屈膝蹲下再站起，双脚始终贴地，不会穿进地面；走到椅子后面抓住靠背，一边迈步一边把椅子推拉到新位置；最后绕到新座面正前方坐下，手搭在膝上。
3. **`close_window_and_resume`：19 个节点的完整流程，起身绕桌、边走边抬手关窗，再回来接着写。** 她从坐着写字开始，先检查任务、停笔放笔、推椅起身并转向。接下来是一个 **`synchronize` 同步节点**：绕桌步行、注视窗把手、离窗足够近时提前抬手准备抓握（`prepare_reach`），三件事同时进行。到窗边后先检查够不够得着，再抓住把手，按铰链、手和把手之间的实测接触不断修正，把窗扇推到 `<= 2°`，松手确认。最后转身绕回桌边，坐下拉好椅子，拿起笔继续原来的书写。
4. **`joint_limits_and_dynamics`：关节活动度限位、肘向控制，以及不同速度和强度的对比。** 展示肩仰角被限制在 `82°` 时动作如何截断，并和 `162°` 全活动度对比；展示肘关节内收贴着肋部和向外展开两种朝向（`elbowBias` 加 `elbowSwivelDeg`）；展示腕部摆角限位；最后把同一个动作分别用慢而轻和快而重两种方式做一遍。
5. **`jump_shot_basketball`：全身走位拾球、屈膝起跳、滞空压腕投篮、落地缓冲。** 她边走位边看向球架；双手屈膝把球夹起来，收到胸前的三威胁持球位；沉球蓄力，髋、膝、踝同时蹬伸起跳，双脚离地 `+26.6 cm`；在最高点压腕出手，篮球按真实重力飞行，空心入网；落地时前脚掌先着地，屈膝卸力，然后挥手微笑。
6. **`boxing_slip_weave_combo`：拳击正架、左右侧闪、U 型潜闪、四连击打沙袋。** 她前后分腿、侧身、双手护住脸颊，摆好正架；先打刺拳（`jab`）；向左侧闪，同时转髋、拧脚跟，打出后手直拳（`cross`）；向右侧闪，接一个 U 型深蹲潜闪（`boxing_weave`）；然后抬平手肘打前手平勾拳（`lead_hook`），再接后手上勾拳（`rear_uppercut`），把单摆重沙袋打得摆起来；最后潜闪后撤，收回架势。
7. **`live_stream_reactive_flow`：Phase 2/3 的连续直播互动。** 用紧凑的 `steps` 写法和 `flow` 连续重叠，节点之间不停顿。她先写字，然后视线先移过去扫一眼副屏上的弹幕，带一点表情点点头，在键盘上敲字回复（`react_danmaku`）；接着点亮手机滑着看（`touch_phone`）；雨夜一声惊雷，她缩一下肩、抚着胸口缓口气，看一眼窗帘（`react_sound`）；最后回到原来那页接着写。
8. **`curtain_juon_gonjiam_director`：Phase 2/3 的窗帘藏脸和五段式连续恐怖演出。** 她正写着字，缩短版的 3D 窗帘被慢慢扒开一道黑缝，露出半张脸和苍白的手指（`slit_peek`）；她察觉到异响；接着是一个轻拍子，她嘴角在笑、眼睛却不笑（`subtle_mismatch`）；窗帘布后面顶出一张脸（`cloth_press`），同时她的面部跟踪出现撕裂（`tracking_glitch`）；局部变成黑脸（`black_face`）；然后是有时长上限的全黑；全黑里出现两种突脸，一种是近距离夜视手电照着的、瞳孔漆黑占满眼眶、低声碎语的脸（`gonjiam_possessed`），另一种是折着脖子、眼里布满血丝、翻出下三白、下颌脱臼张开的脸（`juon_kayako`）；最后切到主播第一人称的桌面（`host_pov`），并恢复原状，不留痕迹。

## 无头浏览器自动化验证

```bash
python3 -m pip install playwright==1.58.0
python3 -m playwright install chromium
python3 tools/build.py
python3 tools/smoke.py
python3 tools/verify_momo_model.py
python3 tools/verify_orchestration.py
python3 tools/verify_phase3_and_horror.py
```

## 来源与许可

- `site/stage/` 取自 Wu 的 `7a2d0d0aab787115a4d8d9b8bd04884d9afb725c` 提交。我们在 `actions.js` 里加了 6 行兼容钩子，说明见 [docs/orchestration.md](docs/orchestration.md)。
- 三楼门口的四个死人 `site/models/residents/` 改自 [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox)（MIT），由 `tools/build_residents.py` 生成。
- 假房间里背对门写题的人 `site/models/residents/writer.glb` 也改自 Rocketbox（Male_Adult_02），由 `tools/build_writer.py` 生成；坐姿和转头在 `site/motions/writer.js`。
- three.js r172（[许可](site/vendor/three/LICENSE)）和 @pixiv/three-vrm 3.6.1（[许可](site/vendor/three-vrm/LICENSE)）随仓库提供。

## Momo 游戏接入与资产交接

**本仓库是 [Momo 主仓库](https://github.com/Vinnish-A/Momo) 游戏素材的唯一来源。** 所有新增和更新的素材都在这里维护，包括建模源文件、可运行的模型、动作、表情、贴图、场景和小游戏资产。Momo 通过 `Motions` 子模块记录素材版本，运行时从这份检出里读取游戏需要的文件。

- `site/models/momo-aloof.vrm` 是 Momo 游戏使用的新模型源文件，游戏服务器直接从这个路径提供模型。
- 新的角色模型、表情、贴图和动作，放在工作台现有的对应位置。游戏房间和小游戏用到的模型、场景参考、纹理和许可放进 [assets/momo-games](assets/momo-games/)，可运行的场景放进 `site/fixtures/`，计划和分镜放进 `site/plans/`。
- 重构旧动作时，直接对照 [Momo 游戏里的现行代码](https://github.com/Vinnish-A/Momo/tree/main/site/js)。下一批制作任务记在[动作缺口](docs/momo-motion-gaps.md)和[黑脸、全黑与突脸编排](docs/momo-scare-orchestration.md)里。
