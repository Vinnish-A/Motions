// Motions 工作台还预览独立游戏的动作。Momo 正片只加载 momo.js。
import { moduleActions as momo, registerMotion } from './momo.js';
import gloryOpening from './glory_opening.js';
import gloryGuardPen from './glory_guard_pen.js';
import gloryFinalSlap from './glory_final_slap.js';

export * from './momo.js';
export const moduleActions = [
  ...momo,
  ...[gloryOpening, gloryGuardPen, gloryFinalSlap].map(registerMotion),
];
