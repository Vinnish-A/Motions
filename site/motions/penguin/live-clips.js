// 直播间里点得到的凑企鹅动作。飞踢越过桌子朝镜头去：从墙边起跑，桌子后面起跳，脚底踹在镜头上，再弹回桌子后面。
import { liveClip } from './live.js';

const FAR = { x: -0.62, z: -1.05, yaw: 0.22 };       // 要蹦高、胳膊要全伸开的，靠墙站，头和手都在画面里
const BOW = { x: -0.5, z: -1.12, yaw: 0.2 };        // 要弯腰低头的，离桌子远一点，头发不扫进桌上那摞书里
export const PENGUIN_LIVE_CLIPS = [
  liveClip('penguin_sway_live', 'penguin_sway', { spot: { ...FAR, x: -0.52 } }),
  liveClip('penguin_scroll_live', 'penguin_scroll', { spot: FAR }),
  liveClip('penguin_chase_live', 'penguin_chase', { spot: FAR }),
  liveClip('penguin_spy_live', 'penguin_spy', { spot: FAR }),
  liveClip('penguin_cry_live', 'penguin_cry', { spot: BOW }),
  liveClip('penguin_laugh_live', 'penguin_laugh'),
  liveClip('penguin_toe_live', 'penguin_toe', { spot: FAR }),
  liveClip('penguin_gugugaga_live', 'penguin_gugugaga', { spot: BOW }),
  liveClip('penguin_flying_kick_live', 'penguin_flying_kick', {
    spot: { x: -0.6, z: -1.16, yaw: 0.2 },
    open: { home: { x: -0.6, z: -1.16, yaw: 0.2 }, steps: 4, launch: 2.02, over: true, up: 0.16, land: { x: -0.46, z: -0.17, yaw: 0.2 }, back: { x: 0, z: -0.13, yaw: 0 }, lean: 0.62 },
  }),
];
