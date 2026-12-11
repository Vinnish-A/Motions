# Motions

用于编写、编排和验证 Wu 角色动作模组与全身具身任务的独立工作台。仓库同时保留原有的**单动作模组预览模式**（与 Wu v5 兼容的直播桌面环境）以及 **Phase 1 确定性动作编排、解剖限位与执行验证运行时**（支持全身步行绕障、视线/表情/手势同步协同、接触闭环物体交互、关节活动度限位、速度/强度实时调节及高动态弹道跳投与拳击摇闪实验）。

## 拉取、构建、启动

需要 Git、Python 3.10+ 和支持 WebGL 2 / import maps 的现代浏览器。运行依赖随仓库提供，可完全离线构建和预览。

```bash
git clone https://github.com/Vinnish-A/Motions.git
cd Motions
python3 tools/build.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

打开 `http://127.0.0.1:8000/`：

- **单动作模式**：播放、慢放、逐帧检查 `site/motions/` 下的动作模组与 Wu 内置片段（如 `?clip=write_listen_briefly&paused=1` 或 `?clip=volume_reach&paused=1`）。
- **任务编排模式**：点击右侧顶部「任务编排」标签（或直接访问 `?plan=close_window_and_resume`），可切换 `study_room` 全身书房、`court_arena` 球场、`boxing_gym` 拳馆与各类故障实验场景，编辑/校验/执行结构化 JSON 计划，切换 6 个检查机位（直播镜头、斜上方、全身广角、球场/拳馆机位、侧面检查、俯视路径），开启路径/足底支撑锁/接触锚点调试叠层，并实时调节**动作速度（`0.4×–2.0×`）**、**动作强度（`0.3×–1.6×`）**、**肘部方向（自然/内收/外展）**与**肩关节活动度上限（`168° / 115° / 82°`）**。

| 路径 | 用途 |
| --- | --- |
| `site/orchestration/` | 计划 Schema 校验、资源锁仲裁、谓词引擎、VRM 身体能力探测、60 Hz 任务执行器与世界状态管理 |
| `site/skills/` | 50 项显式分段技能（`Entry 起始 → Breakdowns 中割序列 → Terminal 终末提交`） |
| `site/controllers/` | 接触闭环修正、双腿双骨解析 IK 与足底锁定、解剖关节活动度与肘向限位（Swing-Twist）、A* 绕障规划、FACS 面部适配 |
| `site/fixtures/` | 铰链窗 `window_01`、可挪动书椅 `chair_01`、线性滑块 `slider_01`、篮筐 `hoop_01`、篮球 `ball_01`、重沙袋 `bag_01` 与三维调试叠层 |
| `site/plans/` | 6 个内置核心展示 JSON 计划（无自然语言、无 LLM） |
| `site/motions/`、`site/stage/` | 兼容原有的动作模组注册表与 Wu v5 `Performer` / `Rig` / `Ink` 运行时 |
| `tools/smoke.py`、`tools/verify_orchestration.py` | 旧动作无头回归测试 + 38 项真实 VRM 全量编排、限位与高动态运动/搏击验收套件 |
| `docs/` | [能力与限位矩阵](docs/capabilities.md)、[编排协议与上游差异](docs/orchestration.md)、[量化验证报告](docs/validation.md) |

## 内置核心展示示例 (`site/plans/`)

1. **`slider_and_compose`（示例 1 · 多通道并行表演 + 接触闭环拉音量滑块）**：写字同时双点头与 `AU12` 微笑 → 停笔保持右手持笔并向镜头左手挥手 → 放笔、左手撑桌建立支撑、右手闭环捏握将滑块拖至 `1.0`、松手取笔恢复书写。
2. **`walk_chair_and_crouch`（示例 2 · 全身绕障步行、下蹲起立与推拉挪椅入座）**：停笔放笔、退椅起身 → 边绕桌行走边注视窗户并微笑 → 参数化屈膝下蹲与起立（双足锁地零穿地）→ 走到椅后抓握靠背、同步迈步将椅子推拉挪至新位置 → 绕行至新座面正前方落座搭膝。
3. **`close_window_and_resume`（示例 3 · 19 节点端到端起身绕桌、边走边抬手关窗并返回续写）**：坐姿写字出发 → 检查任务、停笔放笔、退椅起身转向 → **`synchronize` 同步绕桌步行 + 注视窗把手 + 距离触发提前抬手预抓握（`prepare_reach`）** → 可达检查、抓握窗把手、**铰链—抓握—手部闭环**将窗扇推关至 `<= 2°`、松手核验 → 转身绕桌返回、落座拉椅、重新拾笔恢复原有书写。
4. **`joint_limits_and_dynamics`（示例 4 · 关节活动度限位、肘向骨骼控制与速度/强度分级对比）**：展示肩仰角 `82°` 受限截断与 `162°` 全活动度对比、肘关节内收贴肋与外展旋转（`elbowBias` + `elbowSwivelDeg`）、腕摆角限位，以及慢速轻柔（`0.65× / 0.48×`）与快速高强度（`1.55× / 1.45×`）同动作对比。
5. **`jump_shot_basketball`（示例 5 · 全身走位拾球、屈膝起跳滞空压腕投篮与落地缓冲）**：同步走位与注视球架 → 双手屈膝包夹拾球进入三威胁持球袋 → 沉球蓄力、三关节爆发蹬伸腾空（双足离地 `+26.6 cm` 脚尖自然跖屈）→ 最高点右臂伸展鹅颈压腕发射真实重力抛体篮球（抛物线顶点 `2.36 m`、穿筐径向误差 `6.5 cm` 空心入网）→ 前掌触地屈膝缓冲卸力与挥手微笑庆祝。
6. **`boxing_slip_weave_combo`（示例 6 · 拳击正架抱架、左右侧闪 + U型潜闪摇闪 + 四连击重拳沙袋）**：进入前后分腿侧身护腮正架（双肘内收护肋）→ 刺拳（`jab`）→ 左侧闪脱离来拳中线（`18.3 cm`）衔接转髋拧跟迎击后手直拳（`cross`）→ 右侧闪接 U 型深蹲潜闪摇闪（`boxing_weave`，头顶下潜穿出平勾扫掠线）→ 外展平抬肘前手平勾拳（`lead_hook`）+ 后手上勾拳（`rear_uppercut`）真实冲量驱动单摆重沙袋摆动 → 潜闪回撤解除抱架。

## 编写单动作模组（兼容原有工作流）

1. 复制 [示例模组](site/motions/listen-briefly.js)，在 `site/motions/` 下创建文件，并在 [注册表](site/motions/index.js) 中导入加入 `modules`。
2. 模组接口保留 `name`, `zh`, `group`, `hands`, `layer`, `pen`, `dur(rng, opts)`, `run(c)`, `end(c)`（`c.completed` 可区分正常完成与被打断清理）。

## 无头浏览器自动化验证

```bash
python3 -m pip install playwright==1.58.0
python3 -m playwright install chromium
python3 tools/build.py
python3 tools/smoke.py
python3 tools/verify_orchestration.py
```

浏览器控制台同样可通过 `window.motionLab` 驱动固定 60 Hz 步进与检查：

```js
motionLab.loadFixture('study_room', { seed: 42 })
motionLab.setDynamics({ speed: 1.2, intensity: 1.25, elbowBias: 'outward' })
const run = motionLab.runPlan(motionLab.getPlan('close_window_and_resume'))
motionLab.step(940)
console.log(await run.result)
console.log(motionLab.state().observed.joints)
```

## 来源与许可

- `site/stage/` 取自 Wu `7a2d0d0aab787115a4d8d9b8bd04884d9afb725c`（对 `actions.js` 的 6 行兼容钩子说明见 [docs/orchestration.md](docs/orchestration.md)）。
- three.js r172（[许可](site/vendor/three/LICENSE)）、@pixiv/three-vrm 3.6.1（[许可](site/vendor/three-vrm/LICENSE)）与 pixiv `VRM1_Constraint_Twist_Sample`（[模型许可](site/models/LICENSE-placeholder.md)）随仓库提供。
