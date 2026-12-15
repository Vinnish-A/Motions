# Motions 动作编排协议与扩展指南

这份文档说明编排器怎样推进动作、计划怎样书写、调试接口有哪些，以及我们对上游 `site/stage/` 快照做了哪些改动。

## 1. 分层架构：三种状态分开记录

运行时用固定的 `60 Hz` 时钟（`dt = 1/60 s`）逐帧推进，同样的输入总是得到同样的结果。每一帧里，下面三类状态严格分开：

1. **`desired`（请求目标）**：当前技能处在中割阶段（Breakdown）时，向 `Pose`、下肢的 `LegIKController` 和 `JointConstraintController` 写入的期望值，包括手、足底、视线的目标位置和关节限位。
2. **`observed`（实测事实）**：等 `rig.update()`、下肢双骨解析 IK、关节四元数限位修正和 `updateMatrixWorld(true)` 都执行完之后，再从真实的骨骼节点、指尖和掌心效应器、足底锁定锚点以及场景里可交互的物体上读出来的几何测量值。
3. **`committed`（已提交的语义事实）**：只有当技能的终末谓词（Terminal Predicate）连续 `N` 帧都满足实测容差，才会提交语义效果并释放资源锁。例如抓握要 `>= 4` 帧，关窗和落座要 `>= 6` 帧；提交的效果是 `grasped_window_01`、`window_closed` 这样的事实。

这样分开的目的是：动作"想做到"的事不会被当成"已经做到"，只有实测确认过的结果才会改变世界状态。

## 2. 动作分段：起始、中割、终末

所有原语和技能都通过 `SegmentedSkillInstance`（`site/skills/base-skill.js`）实现同样的三段生命周期。

- **起始（Entry）**：先按一个全局固定的顺序申请身体和道具的资源锁，这样多个技能并发时不会互相死锁；然后检查 `preconditions`，如果目标已经满足（`alreadySatisfied`），就直接跳过；最后记下起始时的骨骼姿态和物体的相对锚点。
- **中割序列（Breakdowns）**：按生物力学顺序排列的若干子阶段。以 `walk_to` 为例：`W1` 规划路径，`W2` 对齐朝向，`W3/W6` 转移重心、锁住支撑脚，`W4/W5` 抬脚、摆腿、落脚跟，`W7` 减速，`W8` 双脚收拢站稳。每个阶段都有 `drive(ctx, u, dt)`、`checkError(ctx)` 和 `guard(ctx)`，其中 `guard` 检查实测几何，条件不满足就不进入下一阶段。
- **终末（Terminal）**：实测结果稳定的帧数达标后执行 `commit(ctx)`。如果出错或被取消，就执行 `cleanup(ctx, { completed: false })`，不会把没完成的副作用提交出去。

## 3. 计划语法、跨通道同步，以及逐级叠加的速度、强度和限位

### 3.1 树节点类型

- `sequence`：按顺序执行子节点。
- `parallel`：同时执行互不冲突的子节点（`join: "all" | "any"`）。如果两个子节点抢同一个通道，例如左手同时要 `brace_desk` 和 `wave`，校验器会在运行前拒绝这份计划。
- `synchronize`：用来编排跨通道的重叠动作，例如边走边看、边走边抬手准备关窗。子轨道可以用 `startWhen` 写明什么时候开始：
  - `{ "delay": 0.25 }`：延迟一段时间，这段时间会按实际速度缩放；
  - `{ "predicate": { "op": "distance_below", "target": "window_stance", "distanceM": 0.78 } }`：离目标足够近时开始；
  - `{ "phase": "W7_decelerate" }`、`{ "event": "grip" }`、`{ "atProgress": { "track": "walk1", "u": 0.6 } }`：在另一条轨道进入某个阶段、发生某个事件或进行到某个进度时开始。
- 其他节点：`if` 和 `condition`、`wait_until`、`hold`、`repeat`（必须有上限，`maxTimes <= 32`）、`retry`（有上限的重试，可以附带一棵 `recovery` 子树）、`fallback`、`checkpoint`。

### 3.2 速度（`speed`）、强度（`intensity`）、肘向（`elbowBias`）和关节限位（`jointLimits`）

这几个参数可以在四个层级上声明，下层会叠加上层的设置：工作台或 API 的全局设置、计划根上的 `plan.dynamics`、任意复合节点，以及具体的 `skill` 节点。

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

- `speed`（`[0.2, 3.0]`）：同时缩放所有中割阶段的时长、每帧的增量步长，以及临界阻尼弹簧的半衰期（`hl / sqrt(speed)`）。这样快动作干脆、不拖影，慢动作平滑、不抖。
- `intensity`（`[0.2, 1.85]`）：调节动作幅度和表现力度，包括点头的俯仰角、挥手的摆幅和高度、面部 AU 权重、走路时的摆臂和抬脚高度、躯干倾角。手和脚落到接触点上的精度不受影响。
- `elbowBias`（`natural`、`tucked`、`outward` 或 `[x, y, z]`）和 `elbowSwivelDeg`（`[-75°, 90°]`）：在手腕目标位置不变的前提下，控制肘尖朝哪个方向。
- `jointLimits`：按节点或技能临时施加解剖限位。例如设 `shoulderMaxElevationDeg: 82`，可以模拟肩膀抬不高的动作。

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

## 5. 对上游 `site/stage/` 快照的改动

当初为了尽量少改上游快照，`site/stage/rig.js` 和 `site/stage/ink.js` 没有任何改动，只在 `site/stage/actions.js` 里集中加了 6 行可选钩子和中断保护：

1. `Performer._fillBase(dt)`：如果存在 `this.basePoseHook`，就交给编排器的持久姿态合成器来生成基础姿态，这样站立、行走、下蹲和离桌坐姿不会被拉回默认的写字坐姿。`desk_stream` 单动作模式下 `basePoseHook === null`，行为和上游完全一样。
2. `Performer.update(dt)`：在 `rig.update(P, dt)` 之前调用可选的 `this.orchestrationDriveHook?.(P, dt)`。
3. `Performer._stop(layer, completed)`：把 `inst.ctx.completed = completed` 传给模组的 `end(ctx)`。`page_turn` 和 `page_turn_q` 只在 `c.completed !== false` 时才翻到下一页，修掉了动作被打断却仍然翻页的问题。

## 6. Phase 2 和 Phase 3：连续动作流、简写语法和实时打断

### 6.1 三个阶段分别解决了什么

| 阶段 | 核心能力与解决的问题 | 关键模块 |
|---|---|---|
| **Phase 1** | 固定 `60 Hz` 的确定性推进，`desired`、`observed`、`committed` 三种状态分开；50 项分段原语；资源锁仲裁；双骨腿部 IK；Swing-Twist 解剖关节活动度限位 | `executor.js`、`base-skill.js`、`joint-constraints.js`、`leg-ik.js` |
| **Phase 2** | 解决节点之间停下来定格、各系统各管各的问题：新增 `flow` 连续重叠节点，互不冲突的通道按 `overlap` 提前预热、互相衔接；用保持速度 $C^1$ 连续的五次最小加加速度曲线桥接姿态（`ContinuityBridge`）；60 Hz 持续运行的呼吸、发丝和窗帘微动；再用 7 项连续技能，把全部 `desk_stream` 动作模组、直播互动和导演控制统一纳入编排器，技能总数扩展到 **57 项** | `continuity-bridge.js`、`studio-director-skills.js`、`preview.js` |
| **Phase 3** | 解决手写嵌套 JSON 太繁琐、实时交互打不断的问题：新增 `steps` 简写编译器和 `motionLab.dsl()` 链式构建器；新增 `motionLab.triggerSignal()`，收到信号时把当前动量 $C^1$ 连续地交接过去，平滑切入弹幕、惊雷、查手机、窗帘异变或五段式突脸，结束后自动回到原来的写字状态 | `dsl.js`、`live-stream-reactive-flow.json`、`curtain-juon-gonjiam-director.json` |

### 6.2 `steps` 简写和链式 DSL 示例

不用手写层层嵌套的 `root` 树，直接列出步骤，编译器会把它变成一棵 `flow` 连续重叠的执行树：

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

也可以在控制台或脚本里用链式 API 实时驱动和打断：

```js
motionLab.dsl('my_scene').in('desk_stream').flow(0.24).write(0.8).danmaku('aloof').thunder('light').recover().run();
motionLab.triggerSignal('danmaku', { tone: 'warm' }); // 任意时刻 C1 平滑抢占并自动续写
```
