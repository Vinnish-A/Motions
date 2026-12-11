# Motions 确定性动作编排协议与扩展指南 (`orchestration.md`)

## 1. 分层架构与三态分离契约

运行时在固定 `60 Hz`（`dt = 1/60 s`）确定性时钟上按帧推进，严格分离三类状态：

1. **`desired`（请求目标）**：当前活跃技能中割阶段（Breakdown）写入 `Pose`、下肢 `LegIKController` 与 `JointConstraintController` 的期望手部/足底/视线/关节限位目标。
2. **`observed`（实测事实）**：在 `rig.update()`、下肢双骨解析 IK、解剖关节四元数限位修正及 `updateMatrixWorld(true)` **之后**，直接从真实骨骼节点、指尖/掌心效应器、足底锁定锚点与场景可交互物体读取的几何测量值。
3. **`committed`（已提交语义事实）**：仅当技能终末谓词（Terminal Predicate）在连续 `N` 帧（如抓握 `>= 4` 帧、关窗 `>= 6` 帧、落座 `>= 6` 帧）内满足实测容差时，才提交语义效果（如 `grasped_window_01`、`window_closed`）并释放资源锁。

## 2. 动作分段契约（起始状态 → 中割序列 → 终末状态）

所有原语与技能均通过 `SegmentedSkillInstance`（`site/skills/base-skill.js`）实现三段式生命周期：

- **起始状态（Entry）**：按全局固定偏序申请身体/道具资源锁（消除并发死锁）→ 校验 `preconditions`（支持 `alreadySatisfied` 短路）→ 快照起始骨骼与物体相对锚点。
- **中割序列（Breakdowns）**：有序生物力学子阶段（例如 `walk_to` 的 `W1` 路径 → `W2` 对齐 → `W3/W6` 重心转移锁支撑脚 → `W4/W5` 抬脚摆动落跟 → `W7` 减速 → `W8` 双足收拢停稳），每阶段具备 `drive(ctx, u, dt)`、`checkError(ctx)` 与实测几何门控 `guard(ctx)`。
- **终末状态（Terminal）**：实测稳定帧计数达标后执行 `commit(ctx)`，异常或取消时执行 `cleanup(ctx, { completed: false })`（绝不误提交副作用）。

## 3. 计划语法、同步协同（Co-Articulation）与级联速度/强度/限位

### 3.1 树节点类型

- `sequence`：顺序执行子节点。
- `parallel`：静态无冲突并发执行（`join: "all" | "any"`），由校验器在运行前拦截互斥通道冲突（如左手同时 `brace_desk` 与 `wave`）。
- `synchronize`：支持 **边走边看、边走边抬手准备关窗** 等跨通道重叠编排。子轨道可通过 `startWhen` 声明精确触发条件：
  - `{ "delay": 0.25 }`（按有效速度缩放的时间偏移）
  - `{ "predicate": { "op": "distance_below", "target": "window_stance", "distanceM": 0.78 } }`（空间距离触发）
  - `{ "phase": "W7_decelerate" }` / `{ "event": "grip" }` / `{ "atProgress": { "track": "walk1", "u": 0.6 } }`
- `if` / `condition`、`wait_until`、`hold`、`repeat`（强制有界 `maxTimes <= 32`）、`retry`（有界重试 + 可选 `recovery` 子树）、`fallback`、`checkpoint`。

### 3.2 级联速度（`speed`）、强度（`intensity`）、肘向（`elbowBias`）与关节限位（`jointLimits`）

可在**全局工作台/API**、**计划根 `plan.dynamics`**、**任意复合节点**与**具体 `skill`** 四级叠加声明：

```json
{
  "id": "demo_plan",
  "version": 1,
  "fixture": "study_room",
  "dynamics": { "speed": 1.0, "intensity": 1.0 },
  "root": {
    "type": "parallel",
    "speed": 1.4,
    "intensity": 1.35,
    "elbowBias": "outward",
    "jointLimits": { "shoulderMaxElevationDeg": 115, "wristMaxSwingDeg": 50 },
    "children": [
      { "type": "skill", "id": "wave", "args": { "hand": "L" } },
      { "type": "skill", "id": "nod", "args": { "double": true } }
    ]
  }
}
```

- `speed`（`[0.2, 3.0]`）：自动缩放所有中割阶段时长、增量步长与临界阻尼弹簧半衰期（`hl / sqrt(speed)`），快动作利落不拖影，慢动作平滑不抖动。
- `intensity`（`[0.2, 1.85]`）：调节动作幅度与表现张力（点头俯仰角、挥手摆幅与抬高、面部 AU 权重、步态摆臂与抬脚高度、躯干倾角），同时保持末端接触锚点定位精度不变。
- `elbowBias`（`natural` / `tucked` / `outward` / `[x, y, z]`）与 `elbowSwivelDeg`（`[-75°, 90°]`）：在不改变手腕目标位置的前提下精细控制肘尖指向。
- `jointLimits`：按节点或技能动态施加解剖限位（如 `shoulderMaxElevationDeg: 82` 模拟肩活动度受限动作）。

## 4. `window.motionLab` 自动化与调试接口

```js
motionLab.capabilities()                        // 读取实测身体档案、关节限位、50项技能与谓词表
motionLab.loadFixture('study_room', { seed: 42 }) // 加载并重置实验场景与确定性种子
motionLab.setDynamics({ speed: 1.2, intensity: 1.3, elbowBias: 'outward', shoulderMaxElevationDeg: 115 })
motionLab.validatePlan(plan)                    // 静态校验 Schema、资源冲突与能力边界
const handle = motionLab.runPlan(plan)          // 启动计划，返回 { id, validation, result: Promise }
motionLab.step(60)                              // 推进 60 个确定性帧（支持 { render: false } 加速批量测试）
motionLab.state()                               // 读取 legacy 状态 + observed（含根位置、接触、足底滑移、joints 角度与限位）
motionLab.cancel()                              // 请求安全点/恢复取消
motionLab.trace()                               // 导出完整节点树与帧级因果事件链 JSON
```

## 5. 对上游 `site/stage/` 快照的最小兼容改动说明

为遵循 `AGENTS.md` 上游快照最小改动原则，`site/stage/rig.js` 与 `site/stage/ink.js` **零改动**；仅在 `site/stage/actions.js` 集中增加 6 行可选钩子与中断保护：

1. `Performer._fillBase(dt)`：若存在 `this.basePoseHook`，委托编排器的持久姿态合成器生成基础姿态（站立/行走/下蹲/离桌坐姿不被拉回默认写字坐姿）；`desk_stream` 单动作模式下 `basePoseHook === null`，行为与上游完全一致。
2. `Performer.update(dt)`：在 `rig.update(P, dt)` 之前调用可选 `this.orchestrationDriveHook?.(P, dt)`。
3. `Performer._stop(layer, completed)`：将 `inst.ctx.completed = completed` 传入模组 `end(ctx)`，并在 `page_turn` / `page_turn_q` 中仅当 `c.completed !== false` 时才推进页码，修复被打断仍翻页的副作用风险。

## 6. Phase 2 与 Phase 3 连续运动流、极简 DSL 与反应式抢占引擎

### 6.1 三阶段引擎演进路线

| 阶段 | 核心能力与解决的问题 | 关键模块 |
|---|---|---|
| **Phase 1** | 确定性 `60 Hz` 三态分离（`desired / observed / committed`）、50 项分段原语、资源锁仲裁、双骨腿 IK 与 Swing-Twist 解剖关节活动度限位 | `executor.js`、`base-skill.js`、`joint-constraints.js`、`leg-ik.js` |
| **Phase 2** | **消除“节点间定格”与“系统割裂”**：新增 `flow` 连续重叠节点（无冲突通道按 `overlap` 提前预热协同）、$C^1$ 速度保持五次最小加加速度姿态桥接（`ContinuityBridge`）、60 Hz 全时活体呼吸/发丝/窗帘微动循环，以及将全部 `desk_stream` 动作模组与直播互动/导演控制统一纳入编排器的 7 项连续技能（扩展至 **57 项技能**） | `continuity-bridge.js`、`studio-director-skills.js`、`preview.js` |
| **Phase 3** | **解决手写嵌套 JSON 繁琐与实时交互打断**：新增 `steps` 紧凑简写宏编译器与 `motionLab.dsl()` 链式构建器，以及 `motionLab.triggerSignal()` 实时信号反应式抢占（通过 $C^1$ 动量交接平滑切入弹幕/惊雷/查手机/窗帘异变/五段式突脸，结束后自动续接原写字状态） | `dsl.js`、`live-stream-reactive-flow.json`、`curtain-juon-gonjiam-director.json` |

### 6.2 Phase 3 紧凑 `steps` 简写与链式 DSL 示例

无需手写深层嵌套 `root` 树，直接书写紧凑步骤即可自动编译为 `flow` 连续重叠执行树：

```json
{
  "id": "live_stream_reactive_flow",
  "fixture": "desk_stream",
  "flow": true,
  "overlap": 0.24,
  "steps": [
    "write(0.9)",
    "react_danmaku(warm)",
    "touch_phone(2)",
    "react_sound(window, startle)",
    "resume_activity"
  ]
}
```

或在控制台/脚本中通过链式 API 实时驱动与抢占：

```js
motionLab.dsl('my_scene').in('desk_stream').flow(0.24).write(0.8).danmaku('aloof').thunder('light').recover().run();
motionLab.triggerSignal('danmaku', { tone: 'warm' }); // 任意时刻 C1 平滑抢占并自动续写
```
