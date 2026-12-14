# Motions

用于编写、编排和验证**寞寞（Momo）**角色动作模组、三态眼神与全身交互任务的独立预览工作台。仓库同时集成：
1. **寞寞（Momo）清冷疏离精修 VRM 1.0 模型与三态眼部系统**（`site/models/momo-aloof.vrm` + `site/eye-state.js`：轻盈齐眉防塌陷刘海、柔和杏眼与栗棕琥珀虹膜、圆润自然鹅蛋下巴、右鬓 3D 香槟银珍珠发卡、收窄垂坠袖筒与重磅棉针织法线/亨利贝母扣/微刺绣口袋，以及 `daily / gaze / anomaly` 三态眼神渐进与笑眼分离；同时完整保留 `placeholder.vrm` 随时一键对照）。
2. **单动作与神态模式**（兼容 Wu v5 直播桌面环境，内置 `write_listen_briefly`、`volume_reach`、`tease_tip_pen_holder` 挑逗式推倒笔筒滚笔及全部内置片段，支持普通直播与雨夜冷窗双光照及 11 个检查机位）。
3. **Phase 1–3 连续动作编排、极简 DSL、反应式抢占与恐怖导演运行时**（支持 **57 项**三段式连续技能、`flow` 预热重叠与 $C^1$ 最小加加速度无定格衔接、`steps` 简写与 `motionLab.dsl()` 链式编译、`triggerSignal` 实时弹幕/惊雷/手机/恐怖异变平滑抢占、精修桌面直播间与**缩短版 3D 窗帘三层藏脸系统**、六态实时 3D 恐怖表情控制器、全身步行 A* 绕障、视线/表情/手势同步重叠协同、接触闭环交互、Swing-Twist 解剖关节活动度 ROM 限位、速度/强度实时调节，以及高动态**跳跃投篮**与**带摇闪潜闪的四连击拳击**）。

## 拉取、构建、启动

需要 Git、Python 3.10+ 和支持 WebGL 2 / import maps 的现代浏览器。运行依赖随仓库提供，可完全离线构建和预览。

```bash
git clone https://github.com/Vinnish-A/Motions.git
cd Motions
python3 tools/build.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

若本地已有仓库，一键同步最新 `main` 并启动：

```bash
git checkout main
git pull --ff-only origin main
python3 tools/build.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

打开 `http://127.0.0.1:8000/`：

- **单动作与三态神态**：默认加载精修版寞寞模型（可通过右上角「角色模型」或 `?model=baseline` 实时切换基线对照），可播放 `?clip=tease_tip_pen_holder`、`?clip=volume_reach`、`?clip=write_listen_briefly`，并实时切换**普通直播 / 雨夜冷窗光**与**日常温柔·疏离 / 同桌凝视 / 异常渐进**及**笑眼分离**。
- **任务编排模式**：点击右侧「任务编排」标签（或直接访问 `?plan=close_window_and_resume`、`?plan=jump_shot_basketball`、`?plan=boxing_slip_weave_combo`），可切换全身书房、室内球场、搏击训练场与故障实验场景，编辑/校验/执行 JSON 计划，并实时拖动**动作速度（`0.4×–2.0×`）**、**动作强度（`0.3×–1.6×`）**、**肘部方向（自然/内收/外展）**与**肩关节活动度上限（`168° / 115° / 82°`）**。

| 路径 | 用途 |
| --- | --- |
| `site/models/momo-aloof.vrm`、`tools/build_momo_vrm.py` | 寞寞精修正式模型（66 形态、3D 发卡与贝母纽扣、切线空间衣物法线）及离线确定性构建管线（若需重编模型需 `numpy`、`Pillow`、`scipy`） |
| `site/eye-state.js` | 同一双眼睛的三态渐进（`daily` → `gaze` → `anomaly`）、笑眼分离与无痕恢复控制器 |
| `site/orchestration/` | 计划 Schema 校验、资源锁仲裁、谓词引擎、VRM 身体能力探测、60 Hz 任务执行器与世界状态管理 |
| `site/skills/` | 50 项显式分段技能（`Entry 起始 → Breakdowns 中割序列 → Terminal 终末提交`） |
| `site/controllers/` | 接触闭环修正、双腿双骨解析 IK 与足底锁定、解剖关节活动度与肘向限位（Swing-Twist）、A* 绕障规划、FACS 面部适配 |
| `site/fixtures/`、`site/plans/` | 铰链窗、可挪书椅、音量滑块、篮球架/抛体篮球、单摆重沙袋/闪避杆及 6 个内置核心展示 JSON 计划 |
| `site/motions/`、`site/stage/` | 单动作模组（含 `tease_tip_pen_holder`、`volume_reach`、`write_listen_briefly`）与 Wu v5 `Performer` / `Rig` / `Ink` 运行时 |
| `tools/smoke.py`、`tools/verify_momo_model.py`、`tools/verify_orchestration.py` | 旧动作回归 + 寞寞模型/三态眼神验收 + 38 项全身编排/限位/跳投/摇闪拳击全量浏览器验收套件 |
| `docs/` | [寞寞增量改模说明](docs/momo-refinement.md)、[能力与限位矩阵](docs/capabilities.md)、[编排协议与上游差异](docs/orchestration.md)、[量化验证报告](docs/validation.md) |

## 内置核心展示示例 (`site/plans/`)

1. **`slider_and_compose`（示例 1 · 多通道并行表演 + 接触闭环拉音量滑块）**：写字同时双点头与 `AU12` 微笑 → 停笔保持右手持笔并向镜头左手挥手 → 放笔、左手撑桌建立支撑、右手闭环捏握将滑块拖至 `1.0`、松手取笔恢复书写。
2. **`walk_chair_and_crouch`（示例 2 · 全身绕障步行、下蹲起立与推拉挪椅入座）**：停笔放笔、退椅起身 → 边绕桌行走边注视窗户并微笑 → 参数化屈膝下蹲与起立（双足锁地零穿地）→ 走到椅后抓握靠背、同步迈步将椅子推拉挪至新位置 → 绕行至新座面正前方落座搭膝。
3. **`close_window_and_resume`（示例 3 · 19 节点端到端起身绕桌、边走边抬手关窗并返回续写）**：坐姿写字出发 → 检查任务、停笔放笔、退椅起身转向 → **`synchronize` 同步绕桌步行 + 注视窗把手 + 距离触发提前抬手预抓握（`prepare_reach`）** → 可达检查、抓握窗把手、**铰链—抓握—手部闭环**将窗扇推关至 `<= 2°`、松手核验 → 转身绕桌返回、落座拉椅、重新拾笔恢复原有书写。
4. **`joint_limits_and_dynamics`（示例 4 · 关节活动度限位、肘向骨骼控制与速度/强度分级对比）**：展示肩仰角 `82°` 受限截断与 `162°` 全活动度对比、肘关节内收贴肋与外展旋转（`elbowBias` + `elbowSwivelDeg`）、腕摆角限位，以及慢速轻柔与快速高强度同动作对比。
5. **`jump_shot_basketball`（示例 5 · 全身走位拾球、屈膝起跳滞空压腕投篮与落地缓冲）**：同步走位与注视球架 → 双手屈膝包夹拾球进入三威胁持球袋 → 沉球蓄力、三关节爆发蹬伸腾空（双足离地 `+26.6 cm`）→ 最高点鹅颈压腕发射真实重力抛体篮球空心入网 → 前掌触地屈膝缓冲卸力与挥手微笑庆祝。
6. **`boxing_slip_weave_combo`（示例 6 · 拳击正架抱架、左右侧闪 + U型潜闪摇闪 + 四连击重拳沙袋）**：前后分腿侧身护腮正架 → 刺拳（`jab`）→ 左侧闪衔接转髋拧跟迎击后手直拳（`cross`）→ 右侧闪接 U 型深蹲潜闪摇闪（`boxing_weave`）→ 外展平抬肘前手平勾拳（`lead_hook`）+ 后手上勾拳（`rear_uppercut`）驱动单摆重沙袋摆动 → 潜闪回撤收架。
7. **`live_stream_reactive_flow`（示例 7 · Phase 2/3 连续流直播互动）**：采用 `steps` 紧凑 DSL 与 `flow` 连续重叠（零节点间定格），连贯串联写字 → 视线先行扫副屏弹幕、微表情点头与键盘敲击回复（`react_danmaku`）→ 触碰点亮手机滑动浏览（`touch_phone`）→ 雨夜惊雷缩肩抚胸缓气并确认窗帘（`react_sound`）→ 无缝回页续写。
8. **`curtain_juon_gonjiam_director`（示例 8 · Phase 2/3 窗帘藏脸与五段式连续恐怖演出）**：写字中缩短版 3D 窗帘缓慢扒开黑缝露出半脸与苍白手指（`slit_peek`）→ 异响察觉 → 轻拍笑眼失配（`subtle_mismatch`）→ 窗帘布后顶脸（`cloth_press`）+ 面部跟踪撕裂（`tracking_glitch`）→ 局部黑脸遮蔽（`black_face`）→ 有界全黑 → 近距夜视手电漆黑满瞳鬼语（`gonjiam_possessed`）与折颈血丝下三白脱臼张口（`juon_kayako`）→ 主播第一人称桌面（`host_pov`）及无痕恢复。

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

- `site/stage/` 取自 Wu `7a2d0d0aab787115a4d8d9b8bd04884d9afb725c`（对 `actions.js` 的 6 行兼容钩子说明见 [docs/orchestration.md](docs/orchestration.md)）。
- 第三方改模参考资产与独立授权边界详见 [assets/momo/README.md](assets/momo/README.md)。
- three.js r172（[许可](site/vendor/three/LICENSE)）、@pixiv/three-vrm 3.6.1（[许可](site/vendor/three-vrm/LICENSE)）与 pixiv `VRM1_Constraint_Twist_Sample`（[模型许可](site/models/LICENSE-placeholder.md)）随仓库提供。

## Momo 游戏接入与资产交接

**本仓库是 [Momo 主仓库](https://github.com/Vinnish-A/Momo) 游戏素材的唯一来源。** 所有新增和更新的素材在这里维护，包括建模源文件、可运行模型、动作、表情、贴图、场景和小游戏资产。Momo 通过 `Motions` 子模块记录素材版本，运行时从该检出读取游戏所需文件。

- `site/models/momo-aloof.vrm` 是 Momo 游戏使用的新模型源文件。游戏服务器直接从该路径提供模型。
- 新角色模型、表情、贴图和动作用工作台现有位置。游戏房间与小游戏的模型、场景参考、纹理和许可放入 [assets/momo-games](assets/momo-games/)，可运行场景用 `site/fixtures/`，计划和分镜用 `site/plans/`。
- [旧动作和场景归档](Legacy/README.md)供重构对照。[动作缺口](docs/momo-motion-gaps.md)和[黑脸、全黑与突脸编排](docs/momo-scare-orchestration.md)记录下一批制作任务。
