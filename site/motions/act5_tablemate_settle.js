import * as THREE from 'three';
import { handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

// 同桌模式的共同坐姿：两只胳膊叠放在桌沿，身子前倾，正对玩家。阶段一每个动作都从这里起、回到这里，
// 所以谁接谁都不跳。k 是坐下去多少（0 还是写字的姿势，1 坐定）。
// perf.tableNear（0–2）是她贴得多近：越近身子越往前探，下巴越收，眼睛从下往上抬着看。
export function tablemateFold(c, k = 1) {
  const { P, cfg, perf } = c, near = perf.tableNear;
  const top = cfg.desk.top, edgeZ = Math.min(0.285, cfg.desk.front - 0.10) + 0.012 * near;
  perf.writeActive = false;
  perf.writePause = true;
  perf.penInHand = false; P.penHeld = 0;      // 读档直接落在叠臂上时，手里也不能还攥着笔
  P.hip.lerp(new V3(0, 0.015 * near, 0.026 + 0.07 * near), k);
  P.lean.lerp(new V3(0.21 + 0.21 * near, 0, 0), k);
  P.head.lerp(new V3(-0.11 * near, 0, 0), k);
  P.gaze.copy(c.look('camera'));
  P.headFollow = 0.82;
  P.fixate = 'lock';
  P.expr.relaxed = 0.16 * k * Math.max(0, 1 - near);
  if (near > 0.5) { P.blink = false; P.eyesWide = near > 1.2; }
  const L = P.L, R = P.R;
  L.pos.set(-0.004, top + 0.030, edgeZ + 0.006);
  L.eff = 'wrist'; L.a1 = 'f'; L.a2 = 'p';
  L.d1.set(-0.82 - 0.06 * near, -0.10, 0.56 - 0.1 * near).normalize();
  L.d2.set(0, -1, 0.08).normalize();
  L.pole.set(0.44, -0.74, -0.50);
  L.grip = 'relaxed'; L.fingers = null; L.hl = 0.05;
  R.pos.set(-0.045, top + 0.060, edgeZ + 0.034);
  R.eff = 'wrist'; R.a1 = 'f'; R.a2 = 'p';
  R.d1.set(0.82 + 0.06 * near, -0.12, 0.55 - 0.1 * near).normalize();
  R.d2.set(0, -1, 0.10).normalize();
  R.pole.set(-0.44, -0.74, -0.50);
  R.grip = 'relaxed'; R.fingers = null; R.hl = 0.05;
}

// 秒：笔停在半个字上不动 → 只有眼睛抬起来，脸跟着抬 → 放下笔 → 两只胳膊收拢叠好
const STILL = 2.6, UP = 3.5, PUT = 5.3, LAID = 6.1, DONE = 8.2;

export default {
  name: 'act5_tablemate_settle',
  zh: '铃断的那一下笔停在半个字上；眼睛先抬起来看住玩家，再放下笔、转正，双臂叠放于桌沿',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  fixedDuration: true,
  dur: () => DONE,
  run(c) {
    const { P, cfg, t } = c;
    const held = c.saved('held', () => c.perf.penInHand);
    c.perf.writeActive = false;
    c.perf.writePause = true;
    // 写字时的前倾，停笔以后原样留着
    P.lean.x += 0.17; P.shR.y += 0.14 * (1 - c.w(PUT, DONE));
    P.still = 1 - c.w(LAID, DONE); P.noise = 1 - P.still; P.blink = false; P.fixate = 'lock';

    const eyes = c.w(STILL, STILL + 0.25), face = c.w(STILL + 0.2, UP + 0.6, ease.io);
    const page = c.saved('page', () => P.gaze.clone());
    P.gaze.lerpVectors(page, c.look('camera'), eyes);
    P.headFollow = 0.72 * (1 - eyes) + eyes * (0.30 + 0.52 * face);

    const fromL = c.saved('fromL', () => P.L.pos.clone());
    const spot = c.rig.penRest.pos;
    const fold = c.w(LAID - 0.2, DONE - 0.2, ease.io);
    if (held && t < LAID) {
      const put = c.w(PUT, LAID, ease.io), from = c.saved('fromR', () => P.R.pos.clone());
      handPen(P.R, from.clone().lerp(spot, put));
      P.R.hl = 0.035;
      P.penHeld = 1 - c.w(LAID - 0.35, LAID);
      const lw = c.w(LAID - 0.6, DONE - 0.6, ease.io), l = P.L.pos.clone();
      foldLeft(c, l, lw);
      return;
    }
    const laid = c.saved('laid', () => { if (!held) return P.R.pos.clone(); handPen(P.R, spot); return c.rig.wristFor('R', P.R); });
    const lw = c.w(LAID - 0.6, DONE - 0.6, ease.io), near = P.lean.clone(), hip = P.hip.clone(), blink = P.blink, still = P.still, noise = P.noise, turn = P.L.d1.clone(), palm = P.L.d2.clone(), turnR = P.R.d1.clone();
    tablemateFold(c, 1);
    P.lean.lerpVectors(near, P.lean.clone(), fold); P.hip.lerpVectors(hip, P.hip.clone(), fold);
    P.blink = blink; P.still = still; P.noise = noise; P.expr.relaxed *= fold;
    P.R.pos.lerpVectors(laid, P.R.pos.clone(), c.w(LAID, DONE - 0.15, ease.io));
    P.R.pos.y += 0.028 * Math.sin(Math.PI * c.w(LAID, DONE - 0.15, ease.io));
    P.L.pos.lerpVectors(fromL, P.L.pos.clone(), lw);
    P.L.pos.y += 0.024 * Math.sin(Math.PI * lw);
    P.L.d1.lerpVectors(turn, P.L.d1.clone(), lw).normalize(); P.L.d2.lerpVectors(palm, P.L.d2.clone(), lw).normalize();
    P.R.d1.lerpVectors(turnR, P.R.d1.clone(), c.w(LAID - 0.1, LAID + 1.1, ease.io)).normalize();
    c.emit(DONE - 0.2, 'motionCue', { phase: 'tablemate_settled' });
  },
  end(c) {
    c.perf.penInHand = false;
    c.P.penHeld = 0;
  },
};

function foldLeft(c, from, k) {
  if (k <= 0) return;
  const { L } = c.P, top = c.cfg.desk.top, edgeZ = Math.min(0.285, c.cfg.desk.front - 0.10);
  L.pos.lerpVectors(from, new V3(-0.004, top + 0.030, edgeZ + 0.006), k);
  L.pos.y += 0.024 * Math.sin(Math.PI * k);
  L.eff = 'wrist'; L.a1 = 'f'; L.a2 = 'p';
  L.d1.lerp(new V3(-0.82, -0.10, 0.56), k).normalize(); L.d2.lerp(new V3(0, -1, 0.08), k).normalize(); L.pole.set(0.44, -0.74, -0.50);
  L.grip = 'relaxed'; L.hl = 0.045;
}
