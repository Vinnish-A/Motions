import { tablemateFold } from './act5_tablemate_settle.js';

export default {
  name: 'act5_tablemate_idle',
  zh: '同桌聊天待机：双臂叠放桌沿微前倾正对玩家，平稳呼吸眨眼，偶尔轻柔沉肩放松',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: true,
  dur: (_r, opts) => opts.duration || 6.0,
  run(c) {
    const { P, t } = c;
    tablemateFold(c);
    const breath = Math.sin(t * 1.55), env = c.env4(0, 1.2, c.dur - 1.2, c.dur);
    const relaxPulse = Math.pow(Math.max(0, Math.sin(t * 0.72)), 4) * env;
    const side = c.ch('side', 0.5) ? 1 : -1;      // 重心在两只胳膊之间慢慢挪
    P.lean.x += 0.008 * breath * env;
    P.lean.y += 0.02 * side * env * Math.sin(t * 0.45);
    P.hip.x += 0.004 * side * env;
    P.shL.set(-0.018 * relaxPulse, 0.03 * env);
    P.shR.set(-0.018 * relaxPulse, 0.04 * env);
    P.head.x += 0.01 * breath * env;
    P.head.z += 0.03 * side * env * Math.sin(t * 0.52);
    P.R.pos.y += 0.0015 * breath * env;
    // 她一开口就不等这一段演完：换到说话的小动作
    if (c.perf.speaking && c.inst.fromIdle && t > 0.6 && t < c.dur - 0.5) c.inst.dur = t + 0.45;
  },
};
