// 台上的她：和直播间同一个 Rig（材质、描边、头发、手指、眼睛），只是不坐桌子，身体由 body.js 摆。
import * as THREE from 'three';
import { loadRig, makeRng } from '../../stage/rig.js';
import { Body } from './body.js';
import { smooth } from './score.js';

const V = THREE.Vector3;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
// Rig 要一张桌子才肯起来。桌子、笔、杯子都放进一个不画的场景里
const OFFSTAGE = {
  desk: { top: 1, front: 0.75, depth: 0.72, width: 2.4, x: 0 },
  notebook: { x: 0.04, z: 0.42, rotY: 0.1, top: 1.012, w: 0.42, d: 0.3 },
  mug: { x: -0.36, z: 0.36, r: 0.042, h: 0.095, color: 0xe9e2d4, handleYaw: 2.4 },
  cup2: { x: 0.3, z: 0.22, push: [0.12, 0.04] },
  phone: { pos: [0.371, 1.004, 0.352], rest: [0.371, 0.352], yaw: 0.03, size: [0.074, 0.158, 0.0085], land: { x: 0.375, z: 0.335, yaw: 0.38 } },
  keyboard: [0.03, 1.025, 0.36],
};
const NAME = {
  hips: 'hips', spine: 'spine', chest: 'chest', upperChest: 'upperChest', neck: 'neck', head: 'head',
  shoulder: 'Shoulder', upperArm: 'UpperArm', lowerArm: 'LowerArm', hand: 'Hand', upperLeg: 'UpperLeg', lowerLeg: 'LowerLeg', foot: 'Foot', toes: 'Toes',
};
export const vrmBone = (b) => NAME[b] || (b.endsWith('L') ? 'left' : 'right') + NAME[b.slice(0, -1)];

export async function loadDancer(url) {
  const rig = await loadRig(url, new THREE.Scene(), OFFSTAGE, makeRng(314));
  rig.deskMask.visible = false;
  rig.cfg = { ...rig.cfg, desk: { ...OFFSTAGE.desk, top: -9 } };   // 桌子已经不在了，头发不用再绕着桌面走
  const root = rig.vrm.scene;
  root.removeFromParent();
  // light：灯打在她身上折掉多少。屋里的灯可以炸，她身上留得住肤色和褶子
  const light = { value: 1 };
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = false;
    for (const m of [].concat(o.material)) {
      m.toneMapped = false;              // 和直播间一样，不过电影曲线
      if (!m.isMToonMaterial || m.userData.staged) continue;
      m.userData.staged = true;
      const tuck = /^Bottoms/.test(m.name);
      const own = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
      m.onBeforeCompile = (sh, r) => {
        own?.call(m, sh, r); sh.uniforms.stageLight = light;
        const at = 'vec3 col = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;';
        sh.fragmentShader = 'uniform float stageLight;\n' + sh.fragmentShader.replace(at, at + ' col *= stageLight;');
        // 裤腰和上衣下摆贴在一起，弯腰时裤子会一块一块翻到外面：比远近时裤子算远 8 毫米，叠着的地方总是上衣在外。网格没动
        if (tuck) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
          vec4 tucked = projectionMatrix * vec4(mvPosition.xyz * (1.0 - 0.008 / mvPosition.z), 1.0);
          gl_Position.z = tucked.z / tucked.w * gl_Position.w;`);
      };
      m.customProgramCacheKey = () => key() + '|stage' + tuck;
      m.needsUpdate = true;
    }
  });
  for (const b of Object.values(rig.vrm.humanoid.normalizedHumanBones)) b.node.quaternion.identity();   // 量骨长要站直了量
  root.updateMatrixWorld(true);
  const body = new Body((b) => rig.nb(vrmBone(b)).getWorldPosition(new V()), (bones, hips) => {
    for (const b in bones) rig.nb(vrmBone(b))?.quaternion.copy(bones[b]);
    rig.nb('hips').position.copy(hips);
  });
  const look = { blink: true, gaze: new V(), fixate: 'auto' };

  const eye = new V();
  const at = new V(), from = new V(), fwd = new V();
  let headY = 0;

  // 骨头摆好以后：手指、脸、眼睛、头发、衣摆
  function finish(dt, face, hands) {
    for (const side of ['L', 'R']) {
      const grips = hands[side].grips, [[a], [b, w] = [null, 0]] = Object.entries(grips).sort((x, y) => y[1] - x[1]), all = grips[a] + w;
      rig._fingers(side, { grip: a, grip2: w > 0.02 ? b : null, gmix: clamp(w / all) }, dt, 0.012);
    }
    root.updateMatrixWorld(true);
    look.gaze.copy(eye);
    if (face.eyes < 1.5) {   // 头转开了就看头朝着的地方，不斜着眼珠瞟人
      const head = rig.nb('head'), ahead = head.getWorldDirection(fwd), away = ahead.angleTo(at.copy(eye).sub(head.getWorldPosition(from)));
      look.gaze.lerp(from.addScaledVector(ahead, 2), smooth((away - 0.3) / 0.3));
    }
    look.blink = face.eyes < 1.5; look.fixate = look.blink ? 'auto' : 'lock';   // eyes 是 2：死盯着，不眨
    if (dt > 0) rig._updateFixation(look, dt);
    if (face.eyes > 0.5) rig._updateEyes(look, dt || 1 / 60);
    else for (const e of ['leftEye', 'rightEye']) rig.nb(e).quaternion.identity();
    rig._updateBlink(dt, look);
    const em = rig.vrm.expressionManager, laugh = clamp(face.mouth), smile = clamp(face.smile) * (1 - laugh), lid = clamp(face.lid);
    rig.s.expr.happy.x = Math.max(laugh, smile) * 0.3;        // 笑着就不抿嘴
    rig.setMorph('Fcl_MTH_Fun', smile); rig.setMorph('Fcl_BRW_Fun', smile);
    rig.setMorph('Fcl_MTH_Joy', laugh); rig.setMorph('Fcl_BRW_Joy', laugh * 0.6); rig.setMorph('Fcl_EYE_Joy', laugh * 0.25);
    const shut = 0.94 - laugh * 0.25;
    em.setValue('blinkLeft', Math.min(shut, Math.max(rig.blink.wL, lid))); em.setValue('blinkRight', Math.min(shut, Math.max(rig.blink.wR, lid)));
    em.setValue('angry', clamp(face.brow, 0, 0.6));
    // 头往上蹿、往下落的时候，长发、袖口、下摆大半跟着走，不会倒竖着追
    const y = rig.nb('head').getWorldPosition(at).y, rise = (y - headY) * 0.8; headY = y;
    if (dt > 0) {
      for (const l of rig._locks.L) for (let i = 1; i < l.n; i++) l.x[i].y += rise;
      for (const j of rig.vrm.springBoneManager.joints) { j._currentTail.y += rise; j._prevTail.y += rise; }
    }
    if (dt > 0) rig._vrmUpdate(dt);
    else rig.vrm.update(0);
    rig._applyMorphs();
    root.updateMatrixWorld(true);
  }
  return {
    rig, root, light, body, eye,
    // 她刚被放到这里：头发、衣摆从静止开始
    still() { root.updateMatrixWorld(true); rig.vrm.humanoid.update(); root.updateMatrixWorld(true); rig.vrm.springBoneManager.reset(); rig._locks.snap(); },
    // 换舞：从现在的姿势接过去，脚一步一步迈到位
    carry: () => body.carry(),
    // p：舞谱算出来的目标；mix：从上一支接过来的进度
    show(p, dt, mix = 1) {
      finish(dt, p, body.pose(p, mix).hands);
    },
  };
}
