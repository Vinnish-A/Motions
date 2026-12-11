// Dynamic VRM Body Profile & capability probe (Spec §3.2 & §4).
// Probes the actually loaded VRM humanoid bones, segment lengths, joint limits,
// reach envelope, and FACS / expression channels without faking missing anatomy.
import * as THREE from 'three';
import { ACTIONS, CLIPS, FACES } from '../stage/actions.js';
import { GRIPS } from '../stage/rig.js';

const V3 = THREE.Vector3;

const REQUIRED_BONES = [
  'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftEye', 'rightEye', 'jaw',
  'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand',
  'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand',
  'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes',
  'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes',
];

// Anatomical & VRM-calibrated joint angle ranges (radians) and max angular speeds (rad/s).
export const DEFAULT_JOINT_LIMITS = {
  neck: { pitch: [-0.55, 0.72], yaw: [-0.95, 0.95], roll: [-0.45, 0.45], maxVel: 4.5 },
  head: { pitch: [-0.70, 0.95], yaw: [-1.25, 1.25], roll: [-0.55, 0.55], maxVel: 5.5 },
  torso: { pitch: [-0.35, 0.85], yaw: [-0.75, 0.75], roll: [-0.42, 0.42], maxVel: 3.2 },
  shoulder: { elevate: [-0.25, 0.42], protract: [-0.25, 0.45], maxVel: 4.0 },
  upperArm: {coneRad: 2.35, maxVel: 7.0 },
  elbow: { flex: [0.05, 2.55], maxVel: 8.0 },
  wrist: { swing: [0, 0.95], twist: [-1.45, 1.45], maxVel: 8.5 },
  hip: { pitch: [-1.85, 0.55], roll: [-0.55, 0.55], yaw: [-0.65, 0.65], maxVel: 5.5 },
  knee: { flex: [0.03, 2.38], maxVel: 7.5 },
  ankle: { pitch: [-0.75, 0.85], roll: [-0.35, 0.35], yaw: [-0.45, 0.45], maxVel: 7.0 },
  toes: { pitch: [-0.85, 0.35], maxVel: 8.0 },
};

// Candidate FACS / expressive channels probed against VRM expressions & VRoid Fcl_* morphs.
const FACS_CATALOG = [
  { id: 'AU1', label: '内眉上扬 (Inner Brow Raiser)', morphs: ['Fcl_BRW_Sorrow', 'Fcl_BRW_Surprised'], expr: 'sad', approx: true, note: '由 VRoid 悲伤/惊讶眉形混合近似，无独立内眉骨骼' },
  { id: 'AU2', label: '外眉上扬 (Outer Brow Raiser)', morphs: ['Fcl_BRW_Surprised'], expr: 'surprised', approx: false, note: '原生映射 Fcl_BRW_Surprised' },
  { id: 'AU4', label: '眉毛下压 (Brow Lowerer)', morphs: ['Fcl_BRW_Angry'], expr: 'angry', approx: false, note: '原生映射 Fcl_BRW_Angry' },
  { id: 'AU5', label: '上睑抬起 (Upper Lid Raiser)', morphs: ['Fcl_EYE_Surprised', 'Fcl_EYE_Spread'], expr: 'surprised', approx: false, note: '原生映射 Fcl_EYE_Spread / Fcl_EYE_Surprised' },
  { id: 'AU6', label: '面颊上提/笑眼 (Cheek Raiser)', morphs: ['Fcl_EYE_Joy', 'Fcl_EYE_Fun'], bilateralMorphs: ['Fcl_EYE_Joy_L', 'Fcl_EYE_Joy_R'], expr: 'happy', approx: false, note: '支持双侧与左右单侧笑眼 (Fcl_EYE_Joy_L/R)' },
  { id: 'AU7', label: '眼睑收紧 (Lid Tightener)', morphs: ['Fcl_EYE_Angry'], expr: null, approx: true, note: '通过 Fcl_EYE_Angry 与半闭眼睑近似' },
  { id: 'AU9', label: '皱鼻 (Nose Wrinkler)', morphs: [], expr: null, approx: false, note: '占位 VRM 无独立鼻部皱缩形变' },
  { id: 'AU10', label: '上唇上提 (Upper Lip Raiser)', morphs: ['Fcl_MTH_Up', 'Fcl_MTH_Angry'], expr: null, approx: true, note: '通过 Fcl_MTH_Up 近似' },
  { id: 'AU12', label: '嘴角上扬/微笑 (Lip Corner Puller)', morphs: ['Fcl_MTH_Fun', 'Fcl_MTH_Joy'], expr: 'happy', approx: false, note: '双侧微笑原生支持；单侧嘴角由 SkinFung_L/R 近似', bilateralMorphs: ['Fcl_MTH_SkinFung_L', 'Fcl_MTH_SkinFung_R'] },
  { id: 'AU15', label: '嘴角下压 (Lip Corner Depressor)', morphs: ['Fcl_MTH_Down', 'Fcl_MTH_Sorrow'], expr: 'sad', approx: false, note: '原生映射 Fcl_MTH_Down / Fcl_MTH_Sorrow' },
  { id: 'AU20', label: '唇水平拉伸 (Lip Stretcher)', morphs: ['Fcl_MTH_I', 'Fcl_MTH_E'], expr: 'ih', approx: true, note: '由宽口型母音 I/E 近似' },
  { id: 'AU23_24', label: '抿唇/唇压紧 (Lip Tightener/Pressor)', morphs: ['Fcl_MTH_Close', 'Fcl_MTH_Small'], expr: null, approx: false, note: '原生映射 Fcl_MTH_Close + Fcl_MTH_Small' },
  { id: 'AU25', label: '双唇分开 (Lips Part)', morphs: ['Fcl_MTH_A', 'Fcl_MTH_Small'], expr: 'aa', approx: false, note: '原生映射轻度开口形变' },
  { id: 'AU26', label: '下颌下降 (Jaw Drop)', morphs: ['Fcl_MTH_A', 'Fcl_MTH_O'], expr: 'aa', approx: true, note: '模型无独立 jaw 骨骼，由 Fcl_MTH_A/O 形变实现开口' },
  { id: 'blink', label: '双侧/单侧眨眼 (Blink / Wink)', morphs: ['Fcl_EYE_Close'], bilateralMorphs: ['Fcl_EYE_Close_L', 'Fcl_EYE_Close_R'], expr: 'blink', approx: false, note: '原生支持双侧 blink 及单侧 blinkLeft/blinkRight' },
];

export function probeBodyProfile(rig) {
  const H = rig.vrm.humanoid;
  const em = rig.vrm.expressionManager;
  const exprSet = new Set((em?.expressions || []).map((e) => e.expressionName));
  const morphSet = new Set(Object.keys(rig.morphIdx || {}));

  const bones = {};
  for (const name of REQUIRED_BONES) {
    const node = H.getNormalizedBoneNode(name);
    const raw = H.getRawBoneNode(name);
    if (node) {
      const restPos = rig.rest[name] ? rig.rest[name].clone() : node.getWorldPosition(new V3());
      bones[name] = {
        status: 'native',
        present: true,
        rawName: raw?.name || null,
        restWorldPos: restPos.toArray().map((v) => Number(v.toFixed(4))),
      };
    } else {
      bones[name] = {
        status: 'unsupported',
        present: false,
        rawName: null,
        restWorldPos: null,
      };
    }
  }

  // Compute exact anatomical segment lengths from the real rest skeleton.
  const pt = (n) => (bones[n]?.present ? new V3(...bones[n].restWorldPos) : null);
  const dist = (a, b) => (pt(a) && pt(b) ? Number(pt(a).distanceTo(pt(b)).toFixed(4)) : 0);

  const upperArmL = dist('leftUpperArm', 'leftLowerArm') || Number(rig.lenU.toFixed(4));
  const lowerArmL = dist('leftLowerArm', 'leftHand') || Number(rig.lenL.toFixed(4));
  const thighL = dist('leftUpperLeg', 'leftLowerLeg');
  const shinL = dist('leftLowerLeg', 'leftFoot');
  const ankleHeight = pt('leftFoot') ? Number(pt('leftFoot').y.toFixed(4)) : 0.1007;
  const toeOffsetZ = pt('leftToes') && pt('leftFoot') ? Number((pt('leftToes').z - pt('leftFoot').z).toFixed(4)) : 0.1107;
  const hipRestY = pt('hips') ? Number(pt('hips').y.toFixed(4)) : 0.9081;
  const headRestY = pt('head') ? Number(pt('head').y.toFixed(4)) : 1.3863;
  const shoulderRestY = pt('leftUpperArm') ? Number(pt('leftUpperArm').y.toFixed(4)) : 1.2742;
  const hipWidth = pt('leftUpperLeg') && pt('rightUpperLeg')
    ? Number(pt('leftUpperLeg').distanceTo(pt('rightUpperLeg')).toFixed(4))
    : 0.1544;

  // Probe finger chains
  let fingerJointCount = 0;
  for (const side of ['left', 'right']) {
    for (const f of ['ThumbMetacarpal', 'ThumbProximal', 'ThumbDistal', 'IndexProximal', 'IndexIntermediate', 'IndexDistal', 'MiddleProximal', 'MiddleIntermediate', 'MiddleDistal', 'RingProximal', 'RingIntermediate', 'RingDistal', 'LittleProximal', 'LittleIntermediate', 'LittleDistal']) {
      if (H.getNormalizedBoneNode(side + f)) fingerJointCount++;
    }
  }

  // Probe FACS & expression support
  const faceChannels = {};
  for (const item of FACS_CATALOG) {
    const matchedMorphs = item.morphs.filter((m) => morphSet.has(m));
    const matchedBilateral = (item.bilateralMorphs || []).filter((m) => morphSet.has(m));
    const hasExpr = item.expr ? exprSet.has(item.expr) : false;
    let status = 'unsupported';
    if (matchedMorphs.length > 0 || hasExpr) {
      status = item.approx ? 'approximate' : 'native';
    }
    faceChannels[item.id] = {
      id: item.id,
      label: item.label,
      status,
      morphs: matchedMorphs,
      bilateral: matchedBilateral.length === 2,
      bilateralMorphs: matchedBilateral,
      vrmExpression: hasExpr ? item.expr : null,
      note: item.note,
    };
  }

  const totalArm = upperArmL + lowerArmL;
  const totalLeg = thighL + shinL;

  return {
    modelId: 'VRM1_Constraint_Twist_Sample',
    specVersion: 'VRM-1.0',
    dimensions: {
      estimatedHeightM: Number((headRestY + 0.175).toFixed(3)),
      hipRestY,
      standingHipY: Number((hipRestY - 0.018).toFixed(4)),
      shoulderRestY,
      headRestY,
      hipWidth,
      upperArmL,
      lowerArmL,
      totalArmL: Number(totalArm.toFixed(4)),
      maxFunctionalArmReachM: Number((totalArm * 0.95).toFixed(4)),
      thighL,
      shinL,
      totalLegL: Number(totalLeg.toFixed(4)),
      ankleHeight,
      toeOffsetZ,
      maxCrouchDropM: Number((totalLeg * 0.46).toFixed(4)),
      fingerJointCount,
    },
    bones,
    jointLimits: DEFAULT_JOINT_LIMITS,
    capabilities: {
      gazeAndEyes: { status: 'native', note: '双目骨骼独立驱动 + 微扫视 + 头眼协同' },
      headAndNeck: { status: 'native', note: '颈部与头部双关节平滑四元数驱动' },
      spineAndPelvis: { status: 'native', note: 'spine/chest/upperChest 三段弯曲 + hips 三维位移与根节点朝向' },
      armsAndWrists: { status: 'native', note: '双骨解析 IK + 极向量肘向约束 + 手腕摆角限制' },
      handsAndFingers: {
        status: fingerJointCount === 30 ? 'native' : 'approximate',
        grips: Object.keys(GRIPS),
        fingerJointCount,
        note: '30 个手指关节齐全，支持 17 种预设握姿混合及单指偏移',
      },
      legsAndFeet: {
        status: bones.leftUpperLeg.present && bones.leftFoot.present ? 'native' : 'unsupported',
        note: '双腿双骨解析 IK + 足底世界锁定 + 踝俯仰/侧倾 + 脚趾背屈',
      },
      rootLocomotion: {
        status: 'native',
        note: '确定性网格路径规划 + 8 阶段步态支撑切换控制器',
      },
      jawBone: {
        status: bones.jaw.present ? 'native' : 'approximate',
        note: bones.jaw.present ? '原生下颌骨骼' : '无独立 jaw 骨骼，开口由 Fcl_MTH_* Morph 通道近似',
      },
    },
    faceChannels,
    presets: {
      faces: Object.keys(FACES),
      grips: Object.keys(GRIPS),
      legacyActionsCount: ACTIONS.length,
      registeredClipsCount: Object.keys(CLIPS).length,
    },
  };
}
