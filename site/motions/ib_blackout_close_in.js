import * as THREE from 'three';
import { applyAnomalyEyes, applyBlackoutGlide, applyStaticTableau, ibPagePhase, makeStandingIbTableaux } from './ib_blackout_crawl_demand_pen.js';

const V3 = THREE.Vector3;

// 要不到笔，她一步步贴上来（第五幕正文 2.1：每黑一次，她就借着这一下黑靠近一截）。一步一行：
// span 亮起来时屏幕短边装得下多少米（越小越近），fov 越大脸越鼓，y 眼睛落在屏幕多高，roll 画面歪多少，
// at 是电脑上她从直播框里挪到网页正中挪了多少；head 头的俯仰和歪斜，lean 身子前倾；dark 这一下黑多久。
// 手：[怎么伸, 离屏幕中线几个屏宽, 比眼睛低几个屏宽, 从她的脸到屏幕伸出来多远（0–1）]；只写 press 是两只手贴住屏幕，见 HELD
const STEPS = [
  { dark: 0.36, span: 0.53, fov: 36, y: 0.40, roll: 0.02, at: 0.15, lean: 0.90, head: [-0.64, 0.24], R: ['beg', 0.10, 0.66, 0.36] },
  { dark: 0.36, span: 0.45, fov: 37, y: 0.41, roll: -0.05, at: 0.4, lean: 0.94, head: [-0.64, -0.34], R: ['beg', 0.06, 0.62, 0.50] },
  { dark: 0.34, span: 0.385, fov: 38, y: 0.41, roll: 0.08, at: 0.6, lean: 0.95, head: [-0.70, 0.44], R: ['claw', 0.36, 0.62, 0.46] },
  { dark: 0.32, span: 0.33, fov: 39, y: 0.42, roll: -0.04, at: 0.8, lean: 0.96, head: [-0.74, -0.12], R: ['claw', 0.46, 0.66, 0.42], L: ['claw', 0.42, 0.74, 0.34] },
  { dark: 0.30, span: 0.285, fov: 40, y: 0.43, roll: 0.13, at: 1, lean: 0.97, head: [-0.78, 0.40], R: ['claw', 0.60, 0.62, 0.26], L: ['claw', 0.40, 0.78, 0.44] },
  { dark: 0.28, span: 0.25, fov: 41, y: 0.44, roll: -0.08, at: 1, lean: 0.97, head: [-0.82, -0.26], R: ['press'], L: ['press'] },
  { dark: 0.26, span: 0.22, fov: 42, y: 0.45, roll: 0.0, at: 1, lean: 0.98, head: [-0.90, 0.0], R: ['press'], L: ['press'] },
  { dark: 0.22, span: 0.197, fov: 43, y: 0.45, roll: 0.16, at: 1, lean: 0.98, head: [-0.90, 0.24], R: ['press'], L: ['press'] },
  { dark: 0.18, span: 0.179, fov: 44, y: 0.46, roll: -0.10, at: 1, lean: 0.98, head: [-0.92, -0.18], R: ['press'], L: ['press'] },
  { dark: 0.15, span: 0.164, fov: 45, y: 0.46, roll: 0.05, at: 1, lean: 0.98, head: [-0.92, 0.08], R: ['press'], L: ['press'] },
  { dark: 0.12, span: 0.15, fov: 46, y: 0.47, roll: 0.0, at: 1, lean: 0.98, head: [-0.94, 0.0], R: ['press'], L: ['press'] },
];
const EYES = new V3(0, 1.51, 0.31);
const REACHES = {
  beg: { grip: 'demand_palm', d1: [0.05, 0.22, 0.97], d2: [0.04, 0.97, -0.22] },        // 掌心朝上，还在要
  claw: { grip: 'claw_reach', d1: [0.10, 0.72, 0.68], d2: [0, -0.68, 0.72] },           // 抓过来
  press: { grip: 'press', d1: [-0.10, 0.99, 0.05], d2: [0, -0.05, 1] },                 // 贴在屏幕里头，脸夹在两只手中间
};
const HELD = [{ span: 0.225, fov: 42 }, 0.55, 0.82, 0.2];   // 手一贴上屏幕就不动了，只有脸越来越近
function hand(side, step, [how, ...at]) {
  const [near, x, y, out] = at.length ? [step, ...at] : HELD;
  const s = side === 'L' ? 1 : -1, r = REACHES[how], wide = near.span * (1 - out);
  return {
    raw: new V3(s * x * wide, EYES.y - y * wide, EYES.z + out * near.span / 2 / Math.tan(THREE.MathUtils.degToRad(near.fov / 2))),
    grip: r.grip, d1: new V3(-s * r.d1[0], r.d1[1], r.d1[2]).normalize(), d2: new V3(-s * r.d2[0], r.d2[1], r.d2[2]).normalize(),
  };
}
const pose = (tabs, step) => tabs.from3({
  lean: new V3(step.lean, 0, 0), head: new V3(step.head[0], 0, step.head[1]),
  ...(step.R && { R: hand('R', step, step.R) }), ...(step.L && { L: hand('L', step, step.L) }),
});

export default {
  name: 'ib_blackout_close_in',
  zh: '要不到笔：画面一黑，她借着这一下黑从窗外再贴近一步；一步一个姿势，最后整张脸顶在屏幕上',
  group: 'director',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  fixedDuration: true,
  dur: (_r, o) => STEPS[o.step].dark + 0.12,
  init(c) {
    Object.assign(c.rig, { _ibCrawlClipMode: true, _allowFloorWrist: true, _allowWideSeatedArm: true, _allowCupSupination: 92 });
    c.perf.softUntil = 0; c.perf.penInHand = false; c.P.penHeld = 0;
  },
  run(c) {
    const { P, rig, cfg, t } = c, env = c.env || c.perf.env, { step } = c.opts, now = STEPS[step];
    Object.assign(c.perf, { softUntil: 0, writeActive: false, writePause: true });
    P.penHeld = 0;
    Object.assign(rig, { _ibCrawlClipMode: true, _allowFloorWrist: true, _allowWideSeatedArm: true, _allowCupSupination: 92 });
    const tabs = c.saved('tabs', () => makeStandingIbTableaux(rig, cfg, new V3(...cfg.camera.pos)));
    const from = c.saved('from', () => (step ? pose(tabs, STEPS[step - 1]) : tabs.T3)), to = c.saved('to', () => pose(tabs, now));
    applyAnomalyEyes(rig, P);
    const page = { dollyK: 0.90, pageBlackout: true, glassPressed: false, frameOverflow: false };
    if (t < now.dark) {
      applyBlackoutGlide(rig, env, cfg, P, from, to, t, now.dark, 0.05);
      ibPagePhase(c, 'crawl_demand', { ...page, blackoutFlash: true, fullBlackoutCut: true, near: now });
      return;
    }
    applyStaticTableau(rig, env, P, to, 0.003);
    if (!c.inst.params.lit) { c.inst.params.lit = true; c.perf.emit('ib_blackout_state', { blackoutFlash: false }); c.perf.emit('foley', { sfx: 'cloth_linen_rustle', opts: { gain: 2 } }); }
  },
  // 停在这一步，等下一次黑
  end(c) {
    const { rig, perf } = c, env = c.env || perf.env, { to } = c.inst.params;
    perf.ibHold = 'crawl_demand';
    perf._ibHoldPose = (P) => { applyAnomalyEyes(rig, P); applyStaticTableau(rig, env, P, to, 0.003); };
  },
};
