# Motions 身体档案、解剖限位与技能支持矩阵

这份文档是一次实测记录。当时的模型是占位模型 `site/models/placeholder.vrm`（`VRM1_Constraint_Twist_Sample`，VRM 1.0），在 Chromium 的 WebGL 运行时里用 `probeBodyProfile(rig)` 探测，得到下面这些数据：骨骼几何、解剖关节限位、面部 FACS 通道的支持程度，以及 50 项分段技能的清单。这个占位模型现在已经从仓库移除，现行模型是 `site/models/momo-aloof.vrm`，所以下文的数字只代表占位模型。

## 1. 实测的 VRM 人体骨架尺寸和关节

| 测量项 / 骨骼链 | 实测值 / 状态 | 说明 |
|---|---|---|
| 模型标识 | `VRM1_Constraint_Twist_Sample` (`VRM-1.0`) | 运行时动态探测，不写死任何假设 |
| 估算身高 (`estimatedHeightM`) | `1.561 m` | 头骨基准高 `1.3863 m` 加上头顶余量 |
| 骨盆静息高 (`hipRestY`) / 自然站立高 (`standingHipY`) | `0.9081 m` / `0.8901 m` | 站立时膝盖保留约 `18°` 的自然微屈，避免双骨 IK 在 `180°` 伸直时出现奇异锁死 |
| 肩关节基准高 (`shoulderRestY`) / 髋宽 (`hipWidth`) | `1.2742 m` / `0.1544 m` | 左右 `UpperArm` 间距 `0.2172 m` |
| 上臂 (`upperArmL`) + 前臂 (`lowerArmL`) = 总臂长 | `0.2199 m` + `0.2147 m` = `0.4345 m` | 实际能够到的半径是 `0.4128 m`，配合躯干前倾和转身可以到 `~0.58 m` |
| 大腿 (`thighL`) + 小腿 (`shinL`) = 总腿长 | `0.3530 m` + `0.4154 m` = `0.7684 m` | 踝高 `0.1007 m`，脚趾前偏 `0.1107 m`，安全的最大下蹲降幅 `0.3535 m` |
| 手指关节 (`fingerJointCount`) | `30 / 30` (`native`) | 双手从拇指到小指的三节关节都在，支持 17 种握姿混合和单根手指微调 |
| 双眼骨骼 (`leftEye`, `rightEye`) | `native` | 两只眼睛可以各自转动视线，并带有微扫视（microsaccade） |
| 下颌骨骼 (`jaw`) | `unsupported` (`present: false`) | 没有独立的下颌骨，张嘴动作用 `Fcl_MTH_A` / `Fcl_MTH_O` 两个 Morph 通道近似 |

## 2. 解剖关节活动度（ROM）和骨骼方向限位（`JointConstraintController`）

系统在每个 60 Hz 帧里分两步做解剖限位和骨骼方向控制，代码在 `site/controllers/joint-constraints.js`。

1. **IK 之前：联动和肘向控制（`applyPreRig`）。**
   - **肩肱节律（Scapulohumeral Rhythm）**：手的目标高过肩膀时，自动叠加锁骨上提（`shL/shR`）；如果肩活动度受限，耸肩幅度也跟着收小。
   - **肘关节朝向（`elbowBias` 和 `elbowSwivelDeg`）**：可选 `natural`（自然下垂）、`tucked`/`inward`（内收贴着肋部）、`outward`/`wide`（向外抬肘），也可以给一个三维向量 `[x, y, z]`，或者用 `elbowSwivelDeg ∈ [-75°, +90°]` 让肘绕肩腕连线旋转。另有一个胸廓防穿模的扇区约束：左肘局部 `x >= +0.14`，右肘 `x <= -0.14`，高度 `y <= +0.42`，防止肘部向内穿进肋骨或者整个翻转过去。
2. **IK 之后：四元数摆转分解、限位和测量（`enforceAndMeasurePostIK`）。**
   - 把求解后的真实骨骼四元数做 **Swing-Twist（摆动和扭转）分解**（`q = q_swing * q_twist`），再投影回解剖允许的锥形范围内。各关节的范围如下表。

| 关节 / 骨骼 | 默认活动度上限 / 范围 | 可调参数字段 | 实测遥测输出 (`observed.joints`) |
|---|---|---|---|
| 肩盂肱关节 (`UpperArm`) | 仰角 `[0°, 168°]`，后伸 `<= 34°`，轴向扭转 `[-86°, +86°]`，跨胸内收时防穿模 | `shoulderMaxElevationDeg` (`25°..178°`), `jointLimitScale` | `elevationDeg`, `azimuthDeg`, `twistDeg`, `dirWorld`, `clamped` |
| 肘关节 (`LowerArm`) | 单轴铰链，屈曲 `[3°, 146°]`（禁止 `0°` 过伸反折） | `elbowMinFlexDeg`, `elbowMaxFlexDeg`, `elbowBias`, `elbowSwivelDeg` | `flexDeg`, `poleDirWorld`（肘尖在三维空间里的实际指向）, `clamped` |
| 腕关节 (`Hand`) | 摆角锥 `<= 68°`，前臂旋前和旋后扭转 `[-88°, +88°]` | `wristMaxSwingDeg`, `wristMaxTwistDeg` | `swingDeg`, `twistDeg`, `forwardDirWorld`, `clamped` |
| 膝 / 踝关节 (`LowerLeg`, `Foot`) | 膝屈曲 `[2°, 142°]`（防止反膝），踝摆角 `<= 48°` | `jointLimitScale` | `kneeL/R.flexDeg`, `clamped` |
| 脊柱与头颈 (`spine`..`head`) | 躯干俯仰 `[-20°, +48°]`，偏航 `±43°`；头颈的俯仰、偏航和侧倾也有限位 | `jointLimitScale` | `spine.{pitchDeg,yawDeg,rollDeg}`, `head.{...,forwardDirWorld}` |

## 3. 面部表情和 FACS 动作单元支持矩阵（`FaceAdapter`）

支持级别分三种：`native` 表示模型有对应的形态，`approximate` 表示用别的形态近似，`unsupported` 表示做不到。

| 通道 ID | 解剖含义 | 支持级别 | 底层绑定 (VRM Expression / VRoid Morph) | 双侧/单侧 |
|---|---|---|---|---|
| `AU1` | 内眉上扬 | `approximate` | `Fcl_BRW_Sorrow` + `Fcl_BRW_Surprised` / `sad` | 双侧 |
| `AU2` | 外眉上扬 | `native` | `Fcl_BRW_Surprised` / `surprised` | 双侧 |
| `AU4` | 眉毛下压 | `native` | `Fcl_BRW_Angry` / `angry` | 双侧 |
| `AU5` | 上睑抬起 | `native` | `Fcl_EYE_Spread`, `Fcl_EYE_Surprised` | 双侧 |
| `AU6` | 笑眼/面颊上提 | `native` | `Fcl_EYE_Joy`, `Fcl_EYE_Joy_L/R` | 支持 `both/L/R` |
| `AU7` | 眼睑收紧 | `approximate` | `Fcl_EYE_Angry` | 双侧 |
| `AU9` | 皱鼻 | `unsupported` | 占位模型没有皱鼻的 BlendShape，校验器会明确拒绝 | 不支持 |
| `AU10` | 上唇上提 | `approximate` | `Fcl_MTH_Up` | 双侧 |
| `AU12` | 嘴角上扬（微笑） | `native` | `Fcl_MTH_Fun`, `Fcl_MTH_Joy`, 单侧 `Fcl_MTH_SkinFung_L/R` | 支持 `both/L/R` |
| `AU15` | 嘴角下压 | `native` | `Fcl_MTH_Down`, `Fcl_MTH_Sorrow` | 双侧 |
| `AU20` | 唇水平拉伸 | `approximate` | `Fcl_MTH_I`, `Fcl_MTH_E` | 双侧 |
| `AU23_24` | 抿唇/唇压紧 | `native` | `Fcl_MTH_Close`, `Fcl_MTH_Small` | 双侧 |
| `AU25` | 双唇分开 | `native` | `Fcl_MTH_A`, `Fcl_MTH_Small` | 双侧 |
| `AU26` | 下颌下降（张口） | `approximate` | 没有 `jaw` 骨骼，由 `Fcl_MTH_A` / `Fcl_MTH_O` 驱动 | 双侧 |
| `blink` | 眨眼 / 单眼眨 | `native` | `blink`, `blinkLeft`, `blinkRight`, `Fcl_EYE_Close_L/R` | 支持 `both/L/R` |

## 4. 分段技能注册表

当时一共 50 项技能，每项都分为起始（Entry）、中割序列（Breakdowns）和终末（Terminal）三段。

- **检查与核验（4）**：`inspect_task`、`report_already_satisfied`、`inspect_reach`、`verify_window`
- **全身姿态与骨骼控制（9）**：`clear_seat_space`、`stand_up`、`sit_down`、`crouch`、`rise_from_crouch`、`turn_to`、`lean_to`、`push_pull_chair`、`pose_bones`
- **全身移动与步态（3）**：`walk_to`（W1–W8 八个阶段切换支撑脚，并用 A* 绕开障碍）、`step`、`stop`
- **接触与物体操控（11）**：`brace_desk`、`release_brace`、`prepare_reach`、`reach`、`grasp`、`release`、`push`、`pull`、`drag_slider`、`rotate_joint`、`close_hinged_panel`。这些技能都按实测的接触误差不断修正手的位置。
- **学习与日常动作（8）**：`pause_activity`、`resume_activity`、`put_pen`、`put_pen_if_held`、`take_pen`、`take_pen_if_required`、`write`、`sip`
- **视线、表情与手势（8）**：`look_at`、`track`、`hold_gaze`、`release_gaze`、`face_set`、`nod`、`wave`、`point`
- **高动态运动与搏击（7）**：`pickup_ball`、`jump_shot`（包括双脚离地的腾空状态 `airborne`、鹅颈式压腕和按牛顿力学飞行的篮球）、`boxing_guard`、`boxing_exit_guard`、`boxing_slip`、`boxing_weave`、`boxing_punch`（`jab`、`cross`、`lead_hook`、`rear_uppercut` 四种拳的动力链，以及按拳速计算冲量的沙袋碰撞）

## 修订记录

- **2026-12-14**：`placeholder.vrm` 从仓库移除，可以在 git 历史里找到。本文保留为当时在它上面的实测记录，现行模型改为 `site/models/momo-aloof.vrm`。
