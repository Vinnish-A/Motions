import * as THREE from 'three';
import { ease } from '../stage/rig.js';
import { tablemateFold } from './act5_tablemate_settle.js';

const V3 = THREE.Vector3;
const bell = (u) => Math.sin(Math.PI * Math.min(1, Math.max(0, u)));

// 每躲一次她就再近一截，近了就不退回去（perf.tableNear）；第三次伸出食指，替玩家按下发送
export default {
  name: 'tablemate_evasion_3tier',
  zh: '同桌三轮步步紧逼（同桌叠臂起止）：歪头凑近 → 收下巴、贴着镜头抬眼 → 伸右手食指替玩家按下发送',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  fixedDuration: true,
  dur: () => 2.6,
  run(c) {
    const { P, rig, t, dur } = c, tier = Number(c.opts.tier || 1);
    c.perf.tableNearTo = [0, 0.8, 1.7, 2][tier];
    tablemateFold(c);
    const k = c.env4(0.0, 0.6, dur - 0.7, dur, ease.io, ease.io);
    P.still = 0.88 * k;
    rig.setMorph('Momo_EYELID_Aloof_L', 0.28 * k);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.28 * k);
    P.head.z += (tier === 1 ? 0.24 : tier === 2 ? -0.12 : 0) * k;
    P.lean.z += (tier === 2 ? -0.05 : 0) * k;
    c.emit(0.45, 'motionCue', { phase: 'tablemate_evasion_tier' + tier, tier });
    if (tier > 1) {
      rig.setMorph('Momo_MTH_DetachedSmile_L', 0.18 * k);
      rig.setMorph('Momo_MTH_DetachedSmile_R', 0.14 * k);
    }
    if (tier === 2) c.emit(0.18, 'foley', { sfx: 'leak_near_mic_breath' });
    if (tier < 3) return;
    const reach = c.env4(0.35, 0.95, dur - 0.7, dur, ease.io, ease.io), tap = bell((t - 1.05) / 0.5);
    const R = P.R, top = c.cfg.desk.top;
    const send = new V3(-0.025, top + 0.054 + 0.036 * bell(reach) - 0.012 * tap, Math.min(0.465, c.cfg.desk.front - 0.035));
    R.pos.lerp(send, reach);
    R.d1.lerp(new V3(0.04, -0.22 - 0.14 * tap, 0.97).normalize(), reach).normalize();
    R.d2.lerp(new V3(0, -1, 0.10).normalize(), reach).normalize();
    R.grip = reach > 0.45 ? 'point' : 'relaxed';
    R.hl = 0.036;
    c.emit(1.25, 'motionCue', { phase: 'forced_composer_send', tier });
    c.emit(1.25, 'foley', { sfx: 'finger_desk_tap' });
    c.emit(1.25, 'tablemate_forced_send', { tier });
  },
  end(c) {
    for (const m of ['Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R', 'Momo_MTH_DetachedSmile_L', 'Momo_MTH_DetachedSmile_R']) c.rig.setMorph(m, 0);
  },
};
