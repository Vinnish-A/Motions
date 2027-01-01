// Motions 工作台还预览独立游戏的动作。Momo 正片只加载 momo.js。
import { moduleActions as momo, registerMotion } from './momo.js';
import gloryOpening from './glory_opening.js';
import gloryGuardPen from './glory_guard_pen.js';
import gloryFinalSlap from './glory_final_slap.js';
import sing from './platform_sing.js';
import race from './platform_race.js';
import asmr from './platform_asmr.js';
import kitchenCut from './kitchen_cut.js';

export * from './momo.js';
export {gunmuRoll} from './gunmu_roll.js';
export {platformStare} from './platform_stare.js';
export const moduleActions = [
  ...momo,
  kitchenCut, sing, race, asmr,
  ...[gloryOpening, gloryGuardPen, gloryFinalSlap].map(registerMotion),
];
