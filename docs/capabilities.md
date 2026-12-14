# Motions 身体档案、解剖限位与技能支持矩阵 (`capabilities.md`)

> 2026-12-14：`placeholder.vrm` 已从仓库移除（见 git 历史），下文是当时在它上面的实测记录；现行模型为 `site/models/momo-aloof.vrm`。

本文记录基于真实占位模型 `site/models/placeholder.vrm`（`VRM1_Constraint_Twist_Sample`，VRM 1.0）在 Chromium WebGL 运行时实测探测（`probeBodyProfile(rig)`）得到的骨骼几何、解剖关节限位、面部 FACS 通道支持度及 50 项分段技能矩阵。

## 1. 实测 VRM 人体骨架尺寸与关节存在性

| 测量项 / 骨骼链 | 实测值 / 状态 | 说明 |
|---|---|---|
| 模型标识 | `VRM1_Constraint_Twist_Sample` (`VRM-1.0`) | 运行时动态探测，零硬编码假定 |
| 估算身高 (`estimatedHeightM`) | `1.561 m` | 头骨基准高 `1.3863 m` + 头顶裕量 |
| 骨盆静息高 (`hipRestY`) / 自然站立高 (`standingHipY`) | `0.9081 m` / `0.8901 m` | 站立保留约 `18°` 自然微屈膝裕量，彻底规避双骨 IK `180°` 奇异锁死 |
| 肩关节基准高 (`shoulderRestY`) / 髋宽 (`hipWidth`) | `1.2742 m` / `0.1544 m` | 左右 `UpperArm` 间距 `0.2172 m` |
| 上臂 (`upperArmL`) + 前臂 (`lowerArmL`) = 总臂长 | `0.2199 m` + `0.2147 m` = `0.4345 m` | 功能可达半径 `0.4128 m`（配合躯干前倾/旋转可达 `~0.58 m`） |
| 大腿 (`thighL`) + 小腿 (`shinL`) = 总腿长 | `0.3530 m` + `0.4154 m` = `0.7684 m` | 踝高 `0.1007 m`，脚趾前偏 `0.1107 m`，安全最大下蹲降幅 `0.3535 m` |
| 手指关节 (`fingerJointCount`) | `30 / 30` (`native`) | 双手拇指至小指三段关节齐全，支持 17 种握姿混合与单指微调 |
| 双眼骨骼 (`leftEye`, `rightEye`) | `native` | 独立双目视线旋转 + 微扫视（microsaccade） |
| 下颌骨骼 (`jaw`) | `unsupported` (`present: false`) | 无独立下颌骨；开口动作由 `Fcl_MTH_A` / `Fcl_MTH_O` Morph 通道近似 |

## 2. 解剖关节活动度（ROM）与骨骼方向限位控制器 (`JointConstraintController`)

系统在每帧 60 Hz 步进中执行**双阶段解剖限位与骨骼方向控制**（`site/controllers/joint-constraints.js`）：

1. **Pre-Rig 协同与肘向极向量控制 (`applyPreRig`)**：
   - **肩肱节律（Scapulohumeral Rhythm）**：当手部目标高于肩平面时自动叠加锁骨上提（`shL/shR`），并在肩活动度受限时同步收敛耸肩幅度。
   - **肘关节极向量方向（`elbowBias` & `elbowSwivelDeg`）**：支持 `natural`（自然垂展）、`tucked`/`inward`（内收贴肋）、`outward`/`wide`（外展抬肘）、自定义三维向量 `[x, y, z]` 以及绕肩腕轴旋转角 `elbowSwivelDeg ∈ [-75°, +90°]`；内置胸廓防穿模扇区约束（左肘局部 `x >= +0.14`、右肘 `x <= -0.14`、高度 `y <= +0.42`），防止肘部向内穿入肋骨或倒置翻转。
2. **Post-IK 四元数摆转分解限位与遥测 (`enforceAndMeasurePostIK`)**：
   - 对求解后的真实骨骼四元数做 **Swing-Twist（摆动—扭转）分解**（`q = q_swing * q_twist`）与解剖锥投影：

| 关节 / 骨骼 | 默认活动度上限 / 范围 | 可调参数字段 | 实测遥测输出 (`observed.joints`) |
|---|---|---|---|
| 肩盂肱关节 (`UpperArm`) | 仰角 `[0°, 168°]`，后伸 `<= 34°`，轴向扭转 `[-86°, +86°]`，跨胸内收防穿模 | `shoulderMaxElevationDeg` (`25°..178°`), `jointLimitScale` | `elevationDeg`, `azimuthDeg`, `twistDeg`, `dirWorld`, `clamped` |
| 肘关节 (`LowerArm`) | 单轴铰链屈曲 `[3°, 146°]`（禁止 `0°` 过伸反折） | `elbowMinFlexDeg`, `elbowMaxFlexDeg`, `elbowBias`, `elbowSwivelDeg` | `flexDeg`, `poleDirWorld`（三维真实肘尖指向）, `clamped` |
| 腕关节 (`Hand`) | 摆角锥 `<= 68°`，前臂旋前/旋后扭转 `[-88°, +88°]` | `wristMaxSwingDeg`, `wristMaxTwistDeg` | `swingDeg`, `twistDeg`, `forwardDirWorld`, `clamped` |
| 膝 / 踝关节 (`LowerLeg`, `Foot`) | 膝屈曲 `[2°, 142°]`（防反膝），踝摆角 `<= 48°` | `jointLimitScale` | `kneeL/R.flexDeg`, `clamped` |
| 脊柱与头颈 (`spine`..`head`) | 躯干俯仰 `[-20°, +48°]` / 偏航 `±43°`，头颈俯仰/偏航/侧倾限位 | `jointLimitScale` | `spine.{pitchDeg,yawDeg,rollDeg}`, `head.{...,forwardDirWorld}` |

## 3. 面部表情与 FACS 动作单元支持矩阵 (`FaceAdapter`)

| 通道 ID | 解剖含义 | 支持级别 | 底层绑定 (VRM Expression / VRoid Morph) | 双侧/单侧 |
|---|---|---|---|---|
| `AU1` | 内眉上扬 | `approximate` | `Fcl_BRW_Sorrow` + `Fcl_BRW_Surprised` / `sad` | 双侧 |
| `AU2` | 外眉上扬 | `native` | `Fcl_BRW_Surprised` / `surprised` | 双侧 |
| `AU4` | 眉毛下压 | `native` | `Fcl_BRW_Angry` / `angry` | 双侧 |
| `AU5` | 上睑抬起 | `native` | `Fcl_EYE_Spread`, `Fcl_EYE_Surprised` | 双侧 |
| `AU6` | 笑眼/面颊上提 | `native` | `Fcl_EYE_Joy`, `Fcl_EYE_Joy_L/R` | 支持 `both/L/R` |
| `AU7` | 眼睑收紧 | `approximate` | `Fcl_EYE_Angry` | 双侧 |
| `AU9` | 皱鼻 | `unsupported` | 占位模型无鼻部皱缩 BlendShape（校验器显式拒绝） | 不支持 |
| `AU10` | 上唇上提 | `approximate` | `Fcl_MTH_Up` | 双侧 |
| `AU12` | 嘴角上扬（微笑） | `native` | `Fcl_MTH_Fun`, `Fcl_MTH_Joy`, 单侧 `Fcl_MTH_SkinFung_L/R` | 支持 `both/L/R` |
| `AU15` | 嘴角下压 | `native` | `Fcl_MTH_Down`, `Fcl_MTH_Sorrow` | 双侧 |
| `AU20` | 唇水平拉伸 | `approximate` | `Fcl_MTH_I`, `Fcl_MTH_E` | 双侧 |
| `AU23_24` | 抿唇/唇压紧 | `native` | `Fcl_MTH_Close`, `Fcl_MTH_Small` | 双侧 |
| `AU25` | 双唇分开 | `native` | `Fcl_MTH_A`, `Fcl_MTH_Small` | 双侧 |
| `AU26` | 下颌下降（张口） | `approximate` | 无 `jaw` 骨骼，由 `Fcl_MTH_A` / `Fcl_MTH_O` 驱动 | 双侧 |
| `blink` | 眨眼 / 单眼眨 | `native` | `blink`, `blinkLeft`, `blinkRight`, `Fcl_EYE_Close_L/R` | 支持 `both/L/R` |

## 4. 分段技能注册表（50 项：`Entry → Breakdowns → Terminal`）

- **检查与核验（4）**：`inspect_task`、`report_already_satisfied`、`inspect_reach`、`verify_window`
- **全身姿态与骨骼控制（9）**：`clear_seat_space`、`stand_up`、`sit_down`、`crouch`、`rise_from_crouch`、`turn_to`、`lean_to`、`push_pull_chair`、`pose_bones`
- **全身移动与步态（3）**：`walk_to`（W1–W8 八阶段支撑切换 + A* 绕障）、`step`、`stop`
- **接触与物体闭环操控（11）**：`brace_desk`、`release_brace`、`prepare_reach`、`reach`、`grasp`、`release`、`push`、`pull`、`drag_slider`、`rotate_joint`、`close_hinged_panel`
- **学习与日常动作（8）**：`pause_activity`、`resume_activity`、`put_pen`、`put_pen_if_held`、`take_pen`、`take_pen_if_required`、`write`、`sip`
- **视线、表情与手势（8）**：`look_at`、`track`、`hold_gaze`、`release_gaze`、`face_set`、`nod`、`wave`、`point`
- **高动态运动与搏击技能（7）**：`pickup_ball`、`jump_shot`（含双足离地腾空 `airborne`、鹅颈压腕与牛顿抛体弹道）、`boxing_guard`、`boxing_exit_guard`、`boxing_slip`、`boxing_weave`、`boxing_punch`（`jab` / `cross` / `lead_hook` / `rear_uppercut` 动力链与沙袋速度冲量碰撞）
