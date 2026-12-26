import { seatedBeforePull, turnChair } from './seat-return.js';
import { selfStretch } from './leave-seat.js';
import { driveReturnedPen } from './returned-pen.js';
import { reclaim } from './story-responses.js';
// Family 1 (`A01–A05, A07–A08`; `A06` lives in `tip-pen-holder.js`):
// Complete Physical 3D Pen-Holder & Cross-Screen Hero-Pen Loop Choreographies.
// Shares `PenHolderProp` (`rig._sharedPenHolderProp`) across both `desk_stream` and `study_room`,
// featuring:
//   - `A01`: Finish sliding the chair toward the desk,
//     sharp under-desk knee-bump (`18mm` damped desk jolt + inverted-pendulum cup topple & wood-rebound `"啪!"`),
//     and natural 40ms startle reflex bringing forearms onto the desk half a beat too late.
//   - `A03` & `M60`: Left hand uprights fallen cup while sliding it closer to `WORK_HOLDER_POS (0.20, 0.39)` and
//     immediately releases to rest relaxed on the left desk margin; right hand alone pinches each pen at a natural
//     `~46°` diagonal angle (`wrist` lifting only `13.5–15cm` above `desk.top`, `rightInteriorElbow` in `85°–122°`)
//     and releases over the cup mouth so each pen drops in under `9.8 m/s²` gravity over `~0.115s`, before sliding
//     the filled cup back to `HOLDER_POS (0.30, 0.49)`.
import * as THREE from 'three';
import { measureHandEffectorWorld } from '../controllers/contact.js';
import {
  HOLDER_H,
  HOLDER_POS,
  HOLDER_R,
  TIP_DIR,
  PEN_L,
  PEN_R,
  WORK_HOLDER_POS,
  deskSurfaceY,
  ensurePenHolderProp,
} from '../fixtures/pen-holder-prop.js';
import { handFlat } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;
const quintic = (u) => {
  const t = clamp(u, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const bell = (u) => Math.sin(Math.PI * clamp(u, 0, 1));

function clearCustomMorphs(rig, names) {
  for (const n of names) rig.setMorph(n, 0);
}

const SUITE_MORPHS = [
  'Fcl_BRW_Surprised',
  'Fcl_BRW_Sorrow',
  'Fcl_MTH_Small',
  'Fcl_MTH_Close',
  'Fcl_EYE_Joy',
  'Momo_EYELID_Aloof_L',
  'Momo_EYELID_Aloof_R',
  'Momo_LOWERLID_Tight_L',
  'Momo_LOWERLID_Tight_R',
  'Momo_MTH_DetachedSmile_L',
  'Momo_MTH_DetachedSmile_R',
];

// 一直坐着的点播先收势。两手在桌面上往回带，靠一下椅背，目光从弹幕回到本子。
// 脚下还没有向前蹬，最后一帧和离座表演刚坐稳时相同。
const seatedLeanBack = {
  name: 'act1_seated_lean_back',
  zh: '点播收势，瞥一眼弹幕笑着靠回椅背，再向桌面俯身',
  group: 'story', layer: 'body', hands: 'both', pen: 'free', interruptible: false,
  dur: () => 1.78,
  init(c) {
    // 还拿着手机时先松手。
    if (c.P.phoneHeld > 0.5) {
      c.rig.dropPhone(c.cfg.phone?.land || { x: 0.375, z: 0.335, yaw: 0.38 });
      c.P.phoneHeld = 0;
      c.P.phoneMix = 0;
      c.perf.emit('phoneRelease', {});
    }

  },
  run(c) {
    const { P, rig, perf, t } = c;
    perf.writeActive = false;
    perf.writePause = true;
    const slide = c.w(.24, 1.04);
    const sink = c.w(.18, .91);
    const forward = c.w(1.04, 1.78);
    const release = sink * (1 - forward);
    const smile = c.env4(.02,.46,.88,1.53);
    const glance = c.env4(0,.24,.98,1.56);
    const breath = bell(clamp((t-.55)/.84,0,1));
    const right = c.saved('right', () => rig.nb('rightHand').getWorldPosition(new V3()));
    const gaze = c.saved('look', () => rig.s.gazeHead.x.clone());
    const hand = c.w(.12, .89);
    seatedBeforePull(P, slide);
    turnChair(c.env, 0, .18 * slide);
    P.hip.y -= .014 * release;
    P.hip.x += .032 * release;
    P.lean.x -= .55 * release;
    P.lean.y += .34 * release + .18 * glance;
    P.lean.z -= .15 * release;
    P.shL.x -= .04 * breath;
    P.shR.x -= .03 * breath;
    P.hl.body = .064;
    P.hl.head = .082;
    P.hl.gazeHead = .085;
    P.gaze.lerp(gaze, 1 - c.w(0,.28)).lerp(c.look('monitor'), glance);
    P.head.y += .20 * glance;
    P.head.z += .055 * slide - .12 * smile;
    P.head.x += .12 * release + .06 * breath;
    P.headFollow = .62 + .31 * glance;
    P.lid += .15 * breath;
    perf.smileScriptedUntil = perf.time + .2;
    P.expr.happy = .23 * smile;
    rig.setMorph('Fcl_MTH_Joy', .34 * smile);
    rig.setMorph('Fcl_EYE_Joy', .15 * smile);
    P.mouth = .054 * smile;
    P.R.pos.lerp(right, 1 - hand);
    P.R.pos.y += .026 * bell(hand);
    P.L.pos.z -= .155 * release;
    P.L.pos.y += .024 * Math.sin(Math.PI * release);
    P.L.pos.x += .038 * release;
    P.L.hl = .054;
    c.emit(.28,'chair',{kind:'lean_back'});
  },
  end(c) {
    c.rig.setMorph('Fcl_MTH_Joy',0);
    c.rig.setMorph('Fcl_EYE_Joy',0);
    if (c.completed && c.inst.then) c.perf.waitAtSeat();
    else turnChair(c.env,0);
  },
};

// A01 接第一幕点播的落座。拉椅、桌震、笔筒翻倒和笔滚出画面共用一条时间线。
export const act1ReturnKnockHolderSpill = {
  name: 'act1_return_knock_holder_spill',
  zh: '坐稳带椅向前，膝盖顶到桌底，笔筒翻倒，抬手没拦住滚走的旧圆珠笔',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  interruptible: false,
  dur: (_r, opts) => (typeof opts?.duration === 'number' ? opts.duration : 4.4),
  init(c) {
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    prop.resetUpright();
    prop.resetDeskShake?.({ clearPeak: true });
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    c.P.penHeld = 0;
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top, frontEdge = cfg.desk.front;
    const prop = ensurePenHolderProp(rig, cfg);
    c.perf.writeActive = false;
    c.perf.writePause = true;

    // 两条路径都从椅子后滑、双手已经收好的位置起步。
    const pull = ease.in2(clamp((t - .06) / .68, 0, 1));
    const back = 1 - pull;
    const shift = bell(clamp(t / .74, 0, 1));
    const impact = Math.max(0,t - .74);
    const bump = Math.sin(impact * 17) * Math.exp(-impact * 10);
    seatedBeforePull(P, back);
    turnChair(c.env, 0, .18 * back);
    P.hip.y += .008 * shift - .014 * bump;
    P.hip.z += .009 * bump;
    P.lean.x += .09 * shift + .065 * bump;
    P.lean.z += .024 * shift;
    P.head.z += .055 * back;
    P.eyeSoft = .085;

    // 2. Trigger physical 18mm damped 3D desk & prop impact jolt at t = 0.74s!
    c.at(0.74, () => {
      const env = c.env || c.perf?.env;
      env?.triggerDeskBump?.(1.0);
      prop.triggerDeskBump?.(1.0);
      c.perf.emit('motionCue', { phase: 'desk_bump_vibration', intensity: 1.0 });
    });

    // 3. Real Inverted-Pendulum Cup Topple (`0.74–0.89s` slow teeter -> `0.89–1.07s` gravity slam + rebound!)
    const topple = prop.computePendulumTopple(t - 0.74);
    prop.updateSpillAnimation({
      tiltRad: topple.tiltRad,
      slideDist: topple.slideDist,
      elapsedAfterSpill: topple.elapsedAfterSpill,
      spillHeroOffscreen: true,
    });

    // 右手还在桌沿，左手还在纸上。听见撞击才缩手，跟着滚走的笔伸过去，晚了一点。
    const startle = c.env4(.76,.94,1.04,1.56, ease.out, ease.io);
    const reach = c.env4(.98,1.58,2.26, dur - .12, ease.io, ease.io);
    const relax = quintic(clamp((t - .84) / .84, 0, 1));
    const { L, R } = P;
    R.pos.lerp(new V3(-.175,deskTop+.064,.19),relax);
    R.pos.y += .047 * startle;
    R.pos.z -= .018 * startle;
    R.d1.lerp(new V3(.31,-.14,.94),relax).normalize();
    R.grip = t < .78 ? 'flat' : 'relaxed';
    L.pos.lerp(new V3(.105,deskTop+.085,.337),reach);
    L.pos.y += .068 * startle;
    L.pos.z -= .046 * startle;
    L.d1.lerp(new V3(-.11,-.1,.99),reach).normalize();
    L.grip = t < .78 || t > dur - .45 ? 'rest' : 'loose';
    L.hl = .046;
    P.lean.x += .09 * reach;

    // 5. Crisp 40ms startle shoulder flinch ("咦？") + eyes snapping down 100ms ahead of head tracking yellow pen
    const flinchShoulder = c.env4(0.78, 0.82, 1.08, 1.48, ease.out, ease.io);
    P.hl.sh=.027; P.hl.head=.056; P.hl.body=.04;
    P.hip.y+=.022*flinchShoulder;
    P.lean.x-=.18*flinchShoulder;
    P.shL.x += 0.145*flinchShoulder;
    P.shR.x += 0.13*flinchShoulder;

    const gaspEnv = c.env4(0.78, 0.96, Math.min(2.45, dur - 0.52), Math.min(3.40, dur - 0.10), ease.out, ease.io);
    rig.setMorph('Fcl_BRW_Surprised', 0.36 * gaspEnv);
    rig.setMorph('Fcl_MTH_Small', 0.28 * gaspEnv);
    P.expr.surprised = Math.max(P.expr.surprised, 0.15 * gaspEnv);

    const heroMeshPos = prop.pens[0].mesh.position;
    const edgeLookPt = new V3(0.14, deskTop - 0.06, frontEdge + 0.06);
    const eyeTrack = c.env4(0.79, 0.92, Math.min(3.70, dur - 0.32), dur, ease.out, ease.io);
    const headTrack = c.env4(0.89, 1.14, Math.min(3.60, dur - 0.38), dur, ease.io, ease.io);
    const watchPt = t < 1.18 ? prop.pens[1].mesh.position : t < 2.08 ? heroMeshPos : edgeLookPt;
    P.gaze.lerp(watchPt, eyeTrack);
    P.headFollow = mix(0.68, 0.82, headTrack);
    P.head.x += 0.10 * headTrack;
    // 看着笔滚出画面，在桌沿停一拍，再抬头找玩家。
    if (prop.heroOffscreen) {
      const up = c.w(2.88,3.68);
      P.gaze.lerp(c.look('camera'), up);
      P.headFollow = mix(P.headFollow,.92,up);
      P.head.x -= .10 * headTrack * up;
      P.head.z -= .085 * up;
    }

    // host events (live room: chair scrape, camera/desk jolt, foley); the pen leaving the desk is announced
    // by the prop itself (rig 'hero_pen_offscreen') the moment it rolls over the edge
    c.perf.penInHand = false;
    c.emit(0.05, 'chair', { kind: 'lean_in' });
    c.emit(0.74, 'desk_bump_jolt', { amp: 1.75 });
    c.emit(0.74, 'foley', { sfx: 'finger_desk_tap', opts: { gain: 2.5 } });
    c.emit(1.06, 'foley', { sfx: 'pen_holder_tip' });
    c.emit(1.12, 'foley', { sfx: 'pen_roll_desk' });
    c.emit(1.07, 'motionCue', { phase: 'holder_hit', cause: 'desk_vibration' });
  },
  end(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    (c.env || c.perf?.env)?.resetChairAndDesk?.();
    const prop = c.rig._sharedPenHolderProp;
    if (prop) {
      prop.resetDeskShake?.({ clearPeak: false });
      if (c.completed || prop.heroOffscreen) prop.commitTippedScattered({ spillHeroOffscreen: true });
      else prop.resetUpright();
    }
  },
};

// -----------------------------------------------------------------------------
// A02: `hold_hands_out_wait_and_catch`
// -----------------------------------------------------------------------------
export const holdHandsOutWaitAndCatch = {
  name: 'hold_hands_out_wait_and_catch',
  zh: '微微前倾双手捧在画面下方等待接住递回的旧圆珠笔，接住瞬间手腕轻柔下沉缓冲并抬头弯眼点头致谢',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  interruptible: false,
  dur: (_r, opts) => (typeof opts?.duration === 'number' ? opts.duration : 4.4),
  init(c) {
    ensurePenHolderProp(c.rig, c.cfg);
    clearCustomMorphs(c.rig, SUITE_MORPHS);
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    const frontZ = Math.min(0.385, cfg.desk.front - 0.025);
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    const prop = ensurePenHolderProp(rig, cfg);
    const hero = prop.pens[0];
    const signal=c.opts.handoff;
    if (signal?.caught && c.opts.waitOnly) {
      c.opts.waitOnly=false;
      c.opts.catchAt=Math.max(0.92,t+0.24);
      c.inst.dur=c.opts.catchAt+1.94;
    } else if (signal?.withdraw && c.opts.waitOnly) {
      c.inst.dur=Math.min(c.inst.dur,t+0.36);
    }
    const catchTime = typeof c.opts?.catchAt === 'number' ? c.opts.catchAt : 2.15;
    const waitOnly = Boolean(c.opts?.waitOnly);

    const enterW = quintic(clamp((t - 0.14) / 0.72, 0, 1)) * (signal?.withdraw ? quintic(clamp((c.dur-t)/0.36,0,1)) : 1);
    const exitW = waitOnly ? 1 : 1 - quintic(clamp((t - (dur - 0.65)) / 0.65, 0, 1));
    const activeW = Math.min(enterW, exitW);

    P.lean.x += 0.17 * activeW;
    P.hip.z += 0.032 * activeW;

    const caught = !waitOnly && t >= catchTime;
    const cushionT = caught ? t - catchTime : 0;
    const cushionDrop = caught
      ? 0.018 * Math.sin(Math.PI * clamp(cushionT / 0.36, 0, 1)) + 0.006 * quintic(clamp(cushionT / 0.36, 0, 1))
      : 0;

    const waitFloat = Math.sin(t * 2.4) * 0.0025 * activeW;

    const cupL = new V3(0.046, deskTop + 0.117 + waitFloat - cushionDrop, frontZ);
    const cupR = new V3(-0.046, deskTop + 0.110 + waitFloat - cushionDrop, frontZ - 0.004);

    const startL = c.saved('fromL', () => P.L.pos.clone());
    const startR = c.saved('fromR', () => P.R.pos.clone());
    const settleR = new V3(-0.06, deskTop + 0.068, frontZ - 0.12);
    const settleL = c.nbPt(0.11, -0.07, 0.022);

    const postCatchMove = caught ? quintic(clamp((t - (dur - 0.75)) / 0.75, 0, 1)) : 0;

    P.L.pos.lerpVectors(startL, cupL, enterW).lerp(settleL, postCatchMove);
    P.R.pos.lerpVectors(startR, cupR, enterW).lerp(settleR, postCatchMove);

    const lift = 0.048 * Math.sin(Math.PI * enterW);
    P.L.pos.y += lift;
    P.R.pos.y += lift * 0.8;
    const startD1L = c.saved('fromD1L', () => P.L.d1.clone());
    const startD2L = c.saved('fromD2L', () => P.L.d2.clone());
    const startD1R = c.saved('fromD1R', () => P.R.d1.clone());
    const startD2R = c.saved('fromD2R', () => P.R.d2.clone());
    for (const [side, sgn] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      const sD1 = side === 'L' ? startD1L : startD1R;
      const sD2 = side === 'L' ? startD2L : startD2R;
      const cupD1 = new V3(-0.18 * sgn, 0.15, 0.97).normalize();
      const cupD2 = new V3(-0.25 * sgn, 0.96, -0.20).normalize();
      h.eff = 'palm';
      h.a1 = 'f';
      h.d1.copy(sD1).lerp(cupD1, enterW).normalize();
      h.a2 = 'p';
      h.d2.copy(sD2).lerp(cupD2, enterW).normalize();
      if (side==='L' && postCatchMove) {
        h.d1.lerp(sD1,postCatchMove).normalize();
        h.d2.lerp(sD2,postCatchMove).normalize();
      }
      h.pole.set(0.38 * sgn, -0.76, -0.52);
      if (!caught) {
        h.grip = enterW > 0.3 ? 'relaxed' : 'rest';
        h.grip2 = null;
        h.gmix = 0;
      } else {
        const curlU = quintic(clamp(cushionT / 0.28, 0, 1));
        h.grip = 'relaxed';
        h.grip2 = side === 'R' ? 'penrest' : 'rest';
        h.gmix = side === 'R' ? curlU * 0.82 : curlU * 0.55 * (1 - postCatchMove);
      }
      h.hl = caught && cushionT < 0.4 ? 0.035 : 0.065;
    }

    if (!waitOnly) {
      const dropStart = catchTime - 0.24;
      if (t < dropStart) {
        hero.mesh.visible = false;
      } else if (t < catchTime) {
        const du = clamp((t - dropStart) / 0.24, 0, 1);
        const skyPt = new V3(0.0, deskTop + 0.24, frontZ + 0.02);
        const catchCenter = rig.effectorWorld('L','palm')
          .lerp(rig.effectorWorld('R','palm'),0.5).add(new V3(0,0.012,0));
        hero.mesh.visible = true;
        hero.mesh.position.lerpVectors(skyPt, catchCenter, du * du);
        hero.mesh.quaternion.copy(prop.flatQuatForYaw(1.42, du * 1.2));
      } else {
        hero.mesh.visible = true;
        prop.heroOffscreen = false;
        prop.heroCaughtInHand = true;
        hero.offscreen = false;
        hero.inHolder = false;
        const cradleCenter = rig.effectorWorld('L','palm')
          .lerp(rig.effectorWorld('R','palm'), 0.5 + 0.5 * postCatchMove);
        cradleCenter.y += 0.012;
        hero.mesh.position.copy(cradleCenter);
        hero.mesh.quaternion.copy(prop.flatQuatForYaw(1.38, 1.2));
        hero.restPose = { x: cradleCenter.x, y: cradleCenter.y, z: cradleCenter.z, yaw: 1.38 };
      }
    }

    const cam = c.look('camera');
    // eyes follow the pen the player is carrying back: a host-fed live point (rig.penTrackTarget), else opts.cursorWorld
    const cursorTarget = rig.penTrackTarget
      ? rig.penTrackTarget.clone()
      : Array.isArray(c.opts?.cursorWorld)
        ? new V3(...c.opts.cursorWorld)
        : new V3(0.0, deskTop + 0.22, frontZ + 0.05);
    const penTipLook = new V3(-0.04, deskTop + 0.05, frontZ);

    if (!caught) {
      P.gaze.lerp(cursorTarget, quintic(clamp(t / 0.29,0,1)));
      P.headFollow = mix(0.68, 0.76, enterW);
      rig.setMorph('Fcl_EYE_Joy', 0.28 * enterW);
      P.expr.happy = Math.max(P.expr.happy, 0.22 * enterW);
    } else {
      const lookTipW = c.env4(catchTime, catchTime + 0.14, catchTime + 0.52, catchTime + 0.78, ease.out, ease.io);
      const lookCamW = quintic(clamp((t - (catchTime + 0.58)) / 0.36, 0, 1));
      const gTarget = cursorTarget.clone().lerp(penTipLook, lookTipW).lerp(cam, lookCamW);
      P.gaze.copy(gTarget);
      P.headFollow = 0.76;

      const nodPhase = clamp((t - (catchTime + 0.74)) / 0.62, 0, 1);
      const nod = nodPhase > 0 && nodPhase < 1 ? Math.sin(Math.PI * nodPhase) * 0.14 : 0;
      P.head.x += nod + 0.06 * lookTipW;
      P.head.z += 0.055 * lookCamW;

      rig.setMorph('Fcl_EYE_Joy', mix(0.26, 0.32, lookCamW) * exitW);
      P.expr.happy = Math.max(P.expr.happy, mix(0.24, 0.32, lookCamW));
    }

    c.emit(0.65, 'motionCue', { phase: 'hands_cupped_ready' });
    if (!waitOnly) {
      c.emit(catchTime, 'motionCue', { phase: 'catch' });
      c.emit(catchTime + 0.75, 'motionCue', { phase: 'warm_thank_nod' });
    }
  },
  end(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = c.rig._sharedPenHolderProp;
    if (prop && !c.opts?.waitOnly && c.t >= (c.opts.catchAt ?? 2.15)) {
      prop.heroOffscreen = false;
      prop.heroCaughtInHand = true;
    }
  },
};

// -----------------------------------------------------------------------------
// SHARED RELAXED SINGLE-ARM 46°-ANGLED GRAVITY-DROP CHOREOGRAPHER FOR
// A03 (`upright_holder_pick_one_by_one`) AND M60 (`env_pen_holder_book`)!
// -----------------------------------------------------------------------------
export function drivePenHolderTidyOrPickup({
  rig,
  cfg,
  P,
  t,
  dur,
  wasInitiallyTipped,
  hadHeroInHand,
  leaveHeroOffscreen = false,
  emitCue,
  stateMem,
}) {
  const prop = ensurePenHolderProp(rig, cfg);
  const deskTop = cfg.desk.top;
  const nb = cfg.notebook;

  // ---------------------------------------------------------------------------
  // BRANCH B: Holder was ALREADY upright -> 1.5cm holder adjust + gentle pen-top tidy + notebook smooth
  // ---------------------------------------------------------------------------
  if (!wasInitiallyTipped) {
    const u = clamp(t / Math.max(0.1, dur), 0, 1);
    if(u<.64){
      // Anchor the cup for a fingertip check. No translation without a grip.
      const reach=quintic(u/.20)*(1-quintic((u-.48)/.16));
      const target=new V3(HOLDER_POS.x-HOLDER_R-.006,deskTop+.065,HOLDER_POS.z-.021);
      P.hip.z+=.086*reach;P.lean.x+=.22*reach;P.hip.x+=.043*reach;
      P.L.pos.lerp(target,reach); P.L.pos.y+=.042*Math.sin(Math.PI*reach);
      P.L.eff='tip';P.L.grip='relaxed';P.L.hl=.023;
      P.L.d1.set(.69,-.09,.74);P.L.d2.set(.13,-1,-.08);
      handFlat(P.R,new V3(-.113,deskTop+.034,.193),'R');
      P.gaze.copy(target);P.headFollow=.43;
    }else{
      const su=(u-.64)/.36;
      const w = bell(su);
      const sweep = quintic(su) * 0.11;
      P.lean.set(0.15, 0, 0);
      P.hip.set(0, 0, 0);

      handFlat(P.L, new V3(nb.x + 0.032 + sweep, nb.top + 0.018, nb.z - 0.103), 'L');
      handFlat(P.R, new V3(nb.x - 0.032 - sweep, nb.top + 0.018, nb.z - 0.103), 'R');
      P.L.grip = 'rest';
      P.R.grip = 'rest';
      P.L.hl = 0.045;
      P.R.hl = 0.045;
      P.gaze.set(nb.x, nb.top, nb.z);
      P.expr.relaxed = Math.max(P.expr.relaxed, 0.24 * w);
      emitCue?.('smooth_notebook', { phase: 'smooth_notebook' });
    }
    return;
  }

  // ---------------------------------------------------------------------------
  // BRANCH A: Relaxed Single-Arm ~46°-Angled Pinch & 9.8 m/s² Gravity-Drop Pen Tidying!
  //   1. `u in [0.00, 0.135]` (`0.0–0.92s`): Left hand reaches fallen cup, uprights it while
  //      sliding its base inward from `HOLDER_POS (0.30, 0.49)` to `WORK_HOLDER_POS (0.20, 0.39)`,
  //      and IMMEDIATELY RELEASES THE CUP (`u = 0.135..0.185`) to rest relaxed on the left desk
  //      margin `(0.26, deskTop + 0.022, 0.23)` (`>= 17cm` clear of the cup, interior elbow `~110°`).
  //   2. `u in [0.135, 0.865]`: Right hand ALONE picks up & drops in all 5 pens (`0..4`):
  //      - Comfortable casual lean (`P.lean.x ≈ 0.14, P.lean.z ≈ -0.06`), `rightInteriorElbow` in `85°–122°` (`<= 135°`).
  //      - Upper-third barrel pinch at a natural `~46°` diagonal angle (`dirDown = [0.60, -0.70, 0.39].normalize()`),
  //        lifting right wrist only `13.5–15cm` above `desk.top`.
  //      - Guides lower tip `1.8cm` (`>= 1.2cm`) over cup mouth with 0 barrel-wall clipping, opens
  //        `pinch -> relaxed`, and lets the pen slide/drop into the cup under `9.81 m/s²` gravity over `0.115s`!
  //   3. `u in [0.865, 0.950]`: Left fingertips lightly nudge/slide the filled cup back from
  //      `WORK_HOLDER_POS (0.20, 0.39)` to `HOLDER_POS (0.30, 0.49)` while right hand returns to notebook.
  //   4. `u in [0.950, 1.000]`: Both hands settle cleanly into relaxed study/notebook posture.
  // ---------------------------------------------------------------------------
  const progress = clamp(t / Math.max(0.1, dur), 0, 1);
  // 扶正和推回时给手留出借力的时间，四次捡笔仍保持同一节奏。
  const u = progress < .195 ? progress * .135/.195 :
    progress < .82 ? mix(.135,.865,(progress-.195)/.625) : mix(.865,1,(progress-.82)/.18);
  const pickupSeconds = dur * .625 / (.865 - .135);
  const restTilt = prop.restTiltAngle();
  const workOffX = WORK_HOLDER_POS.x - HOLDER_POS.x; // -0.10m
  const workOffZ = WORK_HOLDER_POS.z - HOLDER_POS.z; // -0.10m

  // Natural ~46° diagonal pen tilt (`acos(0.70) = 45.6°` from vertical): lower tip points diagonally
  // down-left-forward toward cup opening; upper cap rests naturally through the thumb-index C-web!
  const DIAG_DIR_DOWN = new V3(0.60, -0.70, 0.39).normalize();
  const GRIP_UP_OFFSET = 0.020; // Pinched at upper-third barrel (+2.0cm toward cap; 8.9cm above lower tip)
  const TIP_TO_PINCH = PEN_L * 0.5 + GRIP_UP_OFFSET; // 0.089m

  // Capture initial scattered pen world positions once at start
  if (!stateMem.initialScattered) {
    stateMem.initialScattered = prop.pens.map((p) => ({
      x: p.restPose.x,
      y: deskSurfaceY(cfg, p.restPose.x, Math.min(p.restPose.z, cfg.desk.front - 0.03)) + PEN_R,
      z: clamp(p.restPose.z, (cfg.desk.front - cfg.desk.depth) + 0.05, cfg.desk.front - 0.035),
      yaw: p.restPose.yaw,
    }));
  }

  const softBreath = Math.sin(t * 2.1) * 0.0018;
  const tidyActiveEnv = u < 0.88 ? quintic(clamp(u / 0.12, 0, 1)) : 1 - quintic(clamp((u - 0.88) / 0.10, 0, 1));

  // Subtle natural torso sway following right-hand reach vs cup release (never stiff, never strained!)
  let torsoSwayYaw = 0;
  let torsoDipPitch = 0;
  const fourStartU = leaveHeroOffscreen ? 0.145 : 0.275;
  const fourSpanU = 0.865 - fourStartU;
  if (u >= fourStartU && u < 0.865) {
    const seg = (u - fourStartU) / fourSpanU;
    const slotOff = Math.min(3, Math.floor(seg * 4));
    const locU = clamp((seg * 4) - slotOff, 0, 1);
    const scPen = stateMem.initialScattered[1 + slotOff];
    const reachW = locU < 0.38 ? ease.sine(locU / 0.38) : 1 - quintic(clamp((locU - 0.38) / 0.36, 0, 1));
    torsoSwayYaw = clamp((scPen.x - WORK_HOLDER_POS.x) * 0.42, -0.14, 0.04) * reachW;
    torsoDipPitch = 0.032 * reachW;
  }

  P.hip.set(
    0.042 * tidyActiveEnv,
    0.016 * tidyActiveEnv + softBreath * 0.5,
    0.028 * tidyActiveEnv,
  );
  P.lean.set(
    mix(0.14, 0.24, tidyActiveEnv) + torsoDipPitch,
    0.19 * tidyActiveEnv + torsoSwayYaw,
    -0.06 * tidyActiveEnv,
  );
  P.shR.y = 0.145 * tidyActiveEnv;
  P.shL.y = 0.025 * (1 - clamp((u - 0.14) / 0.08, 0, 1));
  P.hl.body = 0.095;

  // --- 1. Holder Position & Left Hand State (Upright + Slide Inward -> IMMEDIATE RELEASE -> Final Slide Back) ---
  const leftRelaxedRest = new V3(.275, deskTop + .046 + softBreath * .4, .192);
  // 推回时用指腹抵住近侧的筒壁。腕掌目标在指尖后方，不能直接放在筒壁上。
  const wallPt = (x,z) => new V3(HOLDER_POS.x+x, deskTop+.057, HOLDER_POS.z+z-HOLDER_R-.1075);

  if (u < 0.135) {
    const hu = u / 0.135;
    let curTilt = restTilt;
    let curSlide = 0.014;
    let offX = 0;
    let offZ = 0;
    if (hu >= 0.34) {
      const upK = quintic(clamp((hu - 0.34) / 0.62, 0, 1));
      curTilt = mix(restTilt, 0, upK);
      curSlide = mix(0.014, 0, upK);
      offX = workOffX * upK;
      offZ = workOffZ * upK;
    }
    prop.updateSpillAnimation({
      tiltRad: curTilt,
      slideDist: curSlide,
      elapsedAfterSpill: 2.5,
      spillHeroOffscreen: false,
      baseOffsetX: offX,
      baseOffsetZ: offZ,
    });
    for (let i = 0; i < 5; i++) {
      const p = prop.pens[i];
      if (!stateMem[`inserted_${i}`]) {
        const sc = stateMem.initialScattered[i];
        p.mesh.position.set(sc.x, sc.y, sc.z);
        p.mesh.quaternion.copy(prop.flatQuatForYaw(sc.yaw, 0));
        p.mesh.updateMatrixWorld(true);
        p.mesh.visible = !(i === 0 && (leaveHeroOffscreen || (!hadHeroInHand && prop.heroOffscreen)));
      }
    }

    // 从上方合掌，扶筒时掌心沿外壁转，指尖顺着筒身的切线。
    const graspPt = prop.fallenBodyGraspWorld(new V3());
    const normal = TIP_DIR.clone().negate().applyQuaternion(prop.holder.quaternion);
    const tangent = new V3(TIP_DIR.z, 0, -TIP_DIR.x);
    const reach = quintic(clamp(hu / .32,0,1));
    const start = stateMem.fromL ||= rig.effectorWorld('L','palm',new V3());
    const contact = graspPt.clone().addScaledVector(normal,HOLDER_R+mix(.0115,.015,ease.sine(clamp((hu-.38)/.13,0,1))));
    P.L.pos.lerpVectors(start,contact,reach);
    P.L.pos.y += .051*bell(reach);
    P.L.eff = 'palm';
    P.L.a1 = 'f'; P.L.d1.copy(tangent);
    P.L.a2 = 'p'; P.L.d2.copy(normal).negate();
    P.L.grip = 'flat';
    P.L.pole.set(.55,-.57,-.58);
    P.L.hl = .018;
    P.L.fingers = null;
    P.gaze.copy(graspPt);
    P.headFollow = 0.74;
  } else if (u < 0.865) {
    // Cup stands freely on its own at WORK_HOLDER_POS (0.20, 0.39) — Left hand IMMEDIATELY RELEASES and rests!
    prop.placeHolderUpright(workOffX, workOffZ);
    if (!stateMem.emittedUpright) {
      stateMem.emittedUpright = true;
      emitCue?.('holder_uprighted', { phase: 'holder_uprighted' });
    }

    const releasePt = prop.fallenBodyGraspWorld(new V3()).addScaledVector(TIP_DIR,-HOLDER_R-.015);
    const settleK = quintic(clamp((u - 0.135) / 0.055, 0, 1));
    const curL = releasePt.clone().lerp(leftRelaxedRest, settleK);
    curL.x += .048 * bell(settleK);
    curL.y += .024 * bell(settleK);
    P.L.eff='palm'; P.L.pos.copy(curL);
    P.L.a1='f'; P.L.d1.set(TIP_DIR.z,0,-TIP_DIR.x);
    P.L.a2='p'; P.L.d2.copy(TIP_DIR).lerp(new V3(0,-1,0),settleK).normalize();
    P.L.grip='flat';
    P.L.pole.set(0.44, -0.72, -0.54);
    P.L.hl = 0.055;
    P.L.fingers = null;
  } else if (u < 0.95) {
    // Slide cup back from WORK_HOLDER_POS -> HOLDER_POS with forward torso lean so left elbow stays softly bent (never straight!)
    // The cup goes only as far as her palm has really pushed it: the hand trails its target, and a cup driven by
    // the plan alone ran up to 6 cm ahead of the fingers (it looked as if it jumped away by itself).
    const endOffX = leaveHeroOffscreen ? -0.035 : 0;
    const endOffZ = leaveHeroOffscreen ? -0.105 : 0;
    const slideK = quintic((u - 0.885) / 0.065);
    const pushWallPt = wallPt(mix(workOffX, endOffX, slideK), mix(workOffZ, endOffZ, slideK));
    const a = wallPt(workOffX, workOffZ), b = wallPt(endOffX, endOffZ);
    const palm = rig.effectorWorld('L', 'palm');
    const dx = b.x - a.x, dz = b.z - a.z;
    const palmK = ((palm.x - a.x) * dx + (palm.z - a.z) * dz) / (dx * dx + dz * dz);
    // 动作求值时骨架还在上一帧，沿上一帧的掌速补到当前时刻，最多到手的目标位置。
    const travel = Math.max(0, palmK - (stateMem.lastPalmK ?? palmK));
    stateMem.lastPalmK = palmK;
    stateMem.pushK = clamp(Math.max(stateMem.pushK || 0, Math.min(slideK, palmK + travel)), 0, 1);
    prop.placeHolderUpright(mix(workOffX, endOffX, stateMem.pushK), mix(workOffZ, endOffZ, stateMem.pushK));

    const touchEnv = quintic((u - 0.865) / 0.02);
    const pL = leftRelaxedRest.clone().lerp(pushWallPt, touchEnv);
    P.L.eff='palm'; P.L.pos.copy(pL);
    P.L.a1='f'; P.L.d1.set(0,0,1);
    P.L.a2='p'; P.L.d2.set(0,-1,0);
    P.L.grip='flat'; P.L.hl=.026;
    // Accompany left-hand push with natural forward-left shoulder/torso shift so left elbow stays bent ~112°!
    P.hip.z += 0.055 * touchEnv;
    P.hip.x += 0.035 * touchEnv;
    P.lean.x += 0.11 * touchEnv;
    P.lean.y -= 0.12 * touchEnv;
  } else {
    // whatever of the push the palm had not finished yet, in the first few frames (a millimetre or two)
    const k0 = stateMem.pushK0 ?? (stateMem.pushK0 = stateMem.pushK ?? 1);
    const k = mix(k0, 1, quintic((u - 0.95) / 0.012));
    const endOffX = leaveHeroOffscreen ? -0.035 : 0, endOffZ = leaveHeroOffscreen ? -0.105 : 0;
    prop.placeHolderUpright(mix(workOffX, endOffX, k), mix(workOffZ, endOffZ, k));
  }

  // Keep already-inserted pens seated inside the upright holder (tracks cup position seamlessly as cup slides back!)
  if (leaveHeroOffscreen) {
    prop.pens[0].mesh.visible = false;
    prop.pens[0].inHolder = false;
    prop.pens[0].offscreen = true;
    prop.heroOffscreen = true;
  }
  for (let i = leaveHeroOffscreen ? 1 : 0; i < 5; i++) {
    if (stateMem[`inserted_${i}`] && u >= 0.135) {
      prop.placePenInSlot(i, 0);
    }
  }

  // --- 2. Single-Arm ~46°-Angled Pinch & 9.81 m/s² Gravity-Drop Helper ---
  const driveAngledGravityDrop = (idx, su, segDurSec, { fromInHand = false } = {}) => {
    const penObj = prop.pens[idx];
    const spec = penObj.spec;
    const sc0 = stateMem.initialScattered[idx];
    const rimY = deskTop + HOLDER_H;

    // Aim lower tip +10mm toward far-left side of cup mouth along DIAG_DIR_DOWN.xz so as the 46°-angled
    // pen slides into the cup under gravity, the entire barrel passes right through the center of the opening
    // (`radial <= 15mm < 30mm` inner wall — 0.0mm barrel-wall clipping on every frame!)
    const releaseLowerTip = new V3(
      WORK_HOLDER_POS.x + 0.016 + spec.slotX * 0.20,
      rimY + 0.034,
      WORK_HOLDER_POS.z + 0.010 + spec.slotZ * 0.20,
    );
    const releasePinchPos = releaseLowerTip.clone().addScaledVector(DIAG_DIR_DOWN, -TIP_TO_PINCH);
    const cupGazePt = new V3(WORK_HOLDER_POS.x, rimY + 0.01, WORK_HOLDER_POS.z);

    // Hand orientation for comfortable ~46° diagonal thumb-index pinch (wrist lifts only 13.5–15cm above deskTop!)
    const carryD1 = new V3(0.56, 0.30, 0.77).normalize();
    const carryD2 = new V3(0.56, -0.74, -0.37).normalize();
    const pickD1 = new V3(0.48, -0.30, 0.82).normalize();
    const pickD2 = new V3(0.32, -0.88, -0.35).normalize();

    const prevTarget = stateMem.lastRightTarget || (stateMem.fromR || (stateMem.fromR = P.R.pos.clone()));
    const releaseSu = 0.72; // Finger release point; su in [0.72, 1.00] is ~0.27s (pen falls to cup floor in ~0.115s!)

    if (fromInHand) {
      const startHand = new V3(-0.04, deskTop + 0.068, Math.min(0.29, cfg.desk.front - 0.16));
      if (su < releaseSu) {
        const w = clamp(su / releaseSu, 0, 1);
        const sxz = w * quintic(w);
        const sy = Math.pow(w, 0.38);
        const pinchPos = new V3(
          mix(startHand.x, releasePinchPos.x, sxz),
          mix(startHand.y, releasePinchPos.y, sy) + 0.034 * bell(w),
          mix(startHand.z, releasePinchPos.z, sxz),
        );

        P.R.pos.copy(pinchPos);
        P.R.eff = 'volumeGrip';
        P.R.a1 = 'f'; P.R.d1.copy(carryD1);
        P.R.a2 = 'p'; P.R.d2.copy(carryD2);
        P.R.pole.set(-0.44, -0.72, -0.53);
        P.R.grip = 'pinch';
        P.R.hl = 0.028;

        const livePinch = measureHandEffectorWorld(rig, 'R', 'pinch', new V3());
        const anchor = livePinch.distanceTo(pinchPos) < 0.038 ? livePinch : pinchPos;
        prop.setPenHeldByHand(idx, anchor, DIAG_DIR_DOWN, GRIP_UP_OFFSET);
        stateMem[`relTip_${idx}`] = prop.penLowerTipWorld(idx, new V3());
      } else {
        // Fingers open (`pinch -> relaxed`) and hand floats softly back-right ready for next reach
        const rw = clamp((su - releaseSu) / (1 - releaseSu), 0, 1);
        const recoilPos = releasePinchPos.clone().add(new V3(-0.025 * ease.out(rw), 0.008 * bell(rw) - 0.015 * rw, -0.018 * ease.out(rw)));
        P.R.pos.copy(recoilPos);
        P.R.eff = 'volumeGrip';
        P.R.a1 = 'f'; P.R.d1.copy(carryD1).lerp(pickD1, rw * 0.5).normalize();
        P.R.a2 = 'p'; P.R.d2.copy(carryD2).lerp(pickD2, rw * 0.5).normalize();
        P.R.pole.set(-0.44, -0.72, -0.53);
        P.R.grip = 'relaxed';
        P.R.hl = 0.032;

        // Real 9.81 m/s² gravity acceleration sliding pen into cup over ~0.115s!
        const dtDrop = (su - releaseSu) * segDurSec;
        const gravDropM = 0.28 * dtDrop + 0.5 * 9.81 * dtDrop * dtDrop;
        const { pos: slotCenter, quat: slotQuat } = prop.slotInsideTransform(idx, 0);
        const slotTip = new V3(0, -PEN_L * 0.5, 0).applyQuaternion(slotQuat).add(slotCenter);
        const releaseQuat = new Q().setFromUnitVectors(new V3(0, 1, 0), DIAG_DIR_DOWN.clone().negate());
        const startDropTip = stateMem[`relTip_${idx}`] || releaseLowerTip;
        const totalDropDist = Math.max(0.06, startDropTip.y - slotTip.y);
        const dropFrac = clamp(gravDropM / totalDropDist, 0, 1);
        const funnelK = ease.out2(clamp(dropFrac * 2.15, 0, 1));

        const curQuat = releaseQuat.clone().slerp(slotQuat, funnelK);
        const curTip = new V3(
          mix(startDropTip.x, slotTip.x, funnelK),
          mix(startDropTip.y, slotTip.y, dropFrac),
          mix(startDropTip.z, slotTip.z, funnelK),
        );
        if (dropFrac >= 1.0) {
          const bt = Math.max(0, dtDrop - 0.115);
          curTip.y += Math.abs(Math.sin(bt * 28.0)) * Math.exp(-bt * 16.0) * 0.0028;
        }
        // Physical inner-rim funnel contact constraint: as the angled barrel slides past y = rimY,
        // the cup lip guides the shaft inside r <= 18mm (well within the 30.2mm inner wall, 0mm wall clip!)
        if (curTip.y < rimY + 0.003) {
          const upV = new V3(0, 1, 0).applyQuaternion(curQuat);
          const hRim = clamp(rimY - curTip.y, 0, PEN_L);
          const sRim = hRim / Math.max(0.35, upV.y);
          const rimX = curTip.x + upV.x * sRim - WORK_HOLDER_POS.x;
          const rimZ = curTip.z + upV.z * sRim - WORK_HOLDER_POS.z;
          const rimR = Math.hypot(rimX, rimZ);
          if (rimR > 0.018) {
            const scale = 0.018 / rimR;
            curTip.x -= rimX * (1 - scale);
            curTip.z -= rimZ * (1 - scale);
          }
        }
        const curPos = new V3(0, PEN_L * 0.5, 0).applyQuaternion(curQuat).add(curTip);
        penObj.mesh.visible = true;
        penObj.mesh.position.copy(curPos);
        penObj.mesh.quaternion.copy(curQuat);
        penObj.mesh.updateMatrixWorld(true);
        penObj.inHolder = dropFrac >= 0.98;
      }
      P.gaze.set(0.11, deskTop + 0.055, 0.32);
      P.hl.gazeHead = 0.24;
      P.headFollow = 0.68;
    } else {
      const curDeskPos = new V3(sc0.x, sc0.y, sc0.z);
      const penAxis = new V3(Math.sin(sc0.yaw), 0, Math.cos(sc0.yaw)).normalize();
      const barrelGripPt = curDeskPos.clone().addScaledVector(penAxis, GRIP_UP_OFFSET).add(new V3(0, 0.004, 0));
      const pinchAtSu = 0.32;

      // Calm, steady workspace gaze: anchor between notebook & cup and shift only ~20% so eyes/head don't swing wildly on every pen!
      const gazeBlend = quintic(clamp((su - 0.18) / 0.42, 0, 1));
      const calmAnchor = new V3(0.085, deskTop + 0.046, 0.315);
      const softFrom = calmAnchor.clone().lerp(curDeskPos, 0.20);
      const softTo = calmAnchor.clone().lerp(cupGazePt, 0.22);
      P.gaze.lerpVectors(softFrom, softTo, gazeBlend);
      P.hl.gazeHead = 0.24;
      P.headFollow = 0.68;
      P.head.z += 0.010 * (1 - gazeBlend);

      if (su < pinchAtSu) {
        // Low swooping reach down to scattered pen's upper-third barrel
        const rk = ease.io(su / pinchAtSu);
        const pR = prevTarget.clone().lerp(barrelGripPt, rk);
        // 握点在掌内，落桌的是弯下来的指腹。抬手后逐渐撤掉这段高度。
        pR.y += 0.032 * bell(rk) + .039*rk;
        P.R.pos.copy(pR);
        P.R.eff = 'volumeGrip';
        P.R.a1 = 'f'; P.R.d1.copy(pickD1);
        P.R.a2 = 'p'; P.R.d2.copy(pickD2);
        P.R.pole.set(-0.44, -0.72, -0.53);
        P.R.grip = rk > 0.48 ? 'pinch' : 'relaxed';
        P.R.hl = 0.026;

        penObj.mesh.visible = true;
        penObj.mesh.position.copy(curDeskPos);
        penObj.mesh.quaternion.copy(prop.flatQuatForYaw(sc0.yaw, 0));
        penObj.mesh.updateMatrixWorld(true);
      } else if (su < releaseSu) {
        // Lift & rotate smoothly from flat desk yaw into the natural ~46° diagonal hold over cup mouth!
        const w = clamp((su - pinchAtSu) / (releaseSu - pinchAtSu), 0, 1);
        const sxz = w * quintic(w);
        const sy = Math.pow(w, 0.38);
        const pinchPos = new V3(
          mix(barrelGripPt.x, releasePinchPos.x, sxz),
          mix(barrelGripPt.y, releasePinchPos.y, sy) + 0.036 * bell(w),
          mix(barrelGripPt.z, releasePinchPos.z, sxz),
        );

        P.R.pos.copy(pinchPos);
        P.R.pos.y += .039*(1-sy);
        P.R.eff = 'volumeGrip';
        P.R.a1 = 'f'; P.R.d1.copy(pickD1).lerp(carryD1, ease.sine(w)).normalize();
        P.R.a2 = 'p'; P.R.d2.copy(pickD2).lerp(carryD2, ease.sine(w)).normalize();
        P.R.pole.set(-0.44, -0.72, -0.53);
        P.R.grip = 'pinch';
        P.R.hl = 0.026;

        const flatDirDown = penAxis.clone().negate();
        const curDirDown = flatDirDown.lerp(DIAG_DIR_DOWN, quintic(clamp((w - 0.22) / 0.78, 0, 1))).normalize();
        const livePinch = measureHandEffectorWorld(rig, 'R', 'pinch', new V3());
        const anchor = livePinch.distanceTo(pinchPos) < 0.038 ? livePinch : pinchPos;
        prop.setPenHeldByHand(idx, anchor, curDirDown, GRIP_UP_OFFSET);
        stateMem[`relTip_${idx}`] = prop.penLowerTipWorld(idx, new V3());
      } else {
        // Open fingers at 46° over cup mouth -> pen slides into cup under 9.81 m/s² gravity over ~0.115s!
        const rw = clamp((su - releaseSu) / (1 - releaseSu), 0, 1);
        const recoilPos = releasePinchPos.clone().add(new V3(-0.028 * ease.out(rw), 0.008 * bell(rw) - 0.018 * rw, -0.020 * ease.out(rw)));
        P.R.pos.copy(recoilPos);
        P.R.eff = 'volumeGrip';
        P.R.a1 = 'f'; P.R.d1.copy(carryD1).lerp(pickD1, rw * 0.6).normalize();
        P.R.a2 = 'p'; P.R.d2.copy(carryD2).lerp(pickD2, rw * 0.6).normalize();
        P.R.pole.set(-0.44, -0.72, -0.53);
        P.R.grip = 'relaxed';
        P.R.hl = 0.030;

        const dtDrop = (su - releaseSu) * segDurSec;
        const gravDropM = 0.28 * dtDrop + 0.5 * 9.81 * dtDrop * dtDrop;
        const { pos: slotCenter, quat: slotQuat } = prop.slotInsideTransform(idx, 0);
        const slotTip = new V3(0, -PEN_L * 0.5, 0).applyQuaternion(slotQuat).add(slotCenter);
        const releaseQuat = new Q().setFromUnitVectors(new V3(0, 1, 0), DIAG_DIR_DOWN.clone().negate());
        const startDropTip = stateMem[`relTip_${idx}`] || releaseLowerTip;
        const totalDropDist = Math.max(0.06, startDropTip.y - slotTip.y);
        const dropFrac = clamp(gravDropM / totalDropDist, 0, 1);
        const funnelK = ease.out2(clamp(dropFrac * 2.15, 0, 1));

        const curQuat = releaseQuat.clone().slerp(slotQuat, funnelK);
        const curTip = new V3(
          mix(startDropTip.x, slotTip.x, funnelK),
          mix(startDropTip.y, slotTip.y, dropFrac),
          mix(startDropTip.z, slotTip.z, funnelK),
        );
        if (dropFrac >= 1.0) {
          const bt = Math.max(0, dtDrop - 0.115);
          curTip.y += Math.abs(Math.sin(bt * 28.0)) * Math.exp(-bt * 16.0) * 0.0028;
        }
        // Physical inner-rim funnel contact constraint: as the angled barrel slides past y = rimY,
        // the cup lip guides the shaft inside r <= 18mm (well within the 30.2mm inner wall, 0mm wall clip!)
        if (curTip.y < rimY + 0.003) {
          const upV = new V3(0, 1, 0).applyQuaternion(curQuat);
          const hRim = clamp(rimY - curTip.y, 0, PEN_L);
          const sRim = hRim / Math.max(0.35, upV.y);
          const rimX = curTip.x + upV.x * sRim - WORK_HOLDER_POS.x;
          const rimZ = curTip.z + upV.z * sRim - WORK_HOLDER_POS.z;
          const rimR = Math.hypot(rimX, rimZ);
          if (rimR > 0.018) {
            const scale = 0.018 / rimR;
            curTip.x -= rimX * (1 - scale);
            curTip.z -= rimZ * (1 - scale);
          }
        }
        const curPos = new V3(0, PEN_L * 0.5, 0).applyQuaternion(curQuat).add(curTip);
        penObj.mesh.visible = true;
        penObj.mesh.position.copy(curPos);
        penObj.mesh.quaternion.copy(curQuat);
        penObj.mesh.updateMatrixWorld(true);
        penObj.inHolder = dropFrac >= 0.98;
      }
    }

    if (su >= 0.94 && !stateMem[`inserted_${idx}`]) {
      stateMem[`inserted_${idx}`] = true;
      prop.placePenInSlot(idx, 0);
      stateMem.lastRightTarget = releasePinchPos.clone().add(new V3(-0.028, -0.018, -0.020));
      emitCue?.(`pen_inserted_${idx}`, { phase: 'pen_inserted', index: idx });
    }
  };

  // --- 3. Right Hand 1-by-1 Schedule ---
  if (u < 0.135) {
    const waitK = ease.sine(u / 0.135);
    const waitPt = hadHeroInHand
      ? new V3(-0.04, deskTop + 0.068 + 0.006 * waitK, Math.min(0.29, cfg.desk.front - 0.16))
      : new V3(-0.06, deskTop + 0.051 + 0.005 * waitK, 0.28);
    P.R.pos.copy(waitPt);
    P.R.eff = 'volumeGrip';
    P.R.a1 = 'f'; P.R.d1.set(0.32, -0.14, 0.93).normalize();
    P.R.a2 = 'p'; P.R.d2.set(0.42, -0.82, -0.38).normalize();
    P.R.pole.set(-0.44, -0.72, -0.53);
    P.R.grip = hadHeroInHand ? 'pinch' : 'relaxed';
    P.R.hl = 0.055;
    if (hadHeroInHand) {
      prop.setPenHeldByHand(0, waitPt, new V3(0.75, -0.45, 0.48).normalize(), GRIP_UP_OFFSET);
    }
  } else if (!leaveHeroOffscreen && u < 0.275) {
    const su0 = (u - 0.135) / 0.140;
    driveAngledGravityDrop(0, su0, 0.140 * pickupSeconds, { fromInHand: hadHeroInHand || prop.heroOffscreen });
  } else if (u < 0.865) {
    if (!leaveHeroOffscreen && !stateMem.inserted_0) {
      stateMem.inserted_0 = true;
      prop.placePenInSlot(0, 0);
      stateMem.lastRightTarget = new V3(0.08, deskTop + 0.15, 0.25);
      emitCue?.('pen_inserted_0', { phase: 'pen_inserted', index: 0 });
    }
    if (leaveHeroOffscreen && u < 0.145) {
      const waitPt = new V3(-0.06, deskTop + 0.056, 0.28);
      P.R.pos.copy(waitPt);
      P.R.eff = 'volumeGrip';
      P.R.a1 = 'f'; P.R.d1.set(0.32, -0.14, 0.93).normalize();
      P.R.a2 = 'p'; P.R.d2.set(0.42, -0.82, -0.38).normalize();
      P.R.pole.set(-0.44, -0.72, -0.53);
      P.R.grip = 'relaxed';
      P.R.hl = 0.045;
      stateMem.lastRightTarget = waitPt.clone();
    } else {
      const seg = (u - fourStartU) / fourSpanU;
      const slotOffset = Math.min(3, Math.floor(seg * 4));
      const penIdx = 1 + slotOffset;
      for (let done = 1; done < penIdx; done++) {
        if (!stateMem[`inserted_${done}`]) {
          stateMem[`inserted_${done}`] = true;
          prop.placePenInSlot(done, 0);
          emitCue?.(`pen_inserted_${done}`, { phase: 'pen_inserted', index: done });
        }
      }
      const localSu = clamp((seg * 4) - slotOffset, 0, 1);
      driveAngledGravityDrop(penIdx, localSu, (fourSpanU / 4) * pickupSeconds, { fromInHand: false });
    }
  } else {
    // Commit tidied pens inside upright holder (4 pens if leaveHeroOffscreen, else all 5)
    for (let i = leaveHeroOffscreen ? 1 : 0; i < 5; i++) {
      if (!stateMem[`inserted_${i}`]) {
        stateMem[`inserted_${i}`] = true;
        prop.placePenInSlot(i, 0);
        emitCue?.(`pen_inserted_${i}`, { phase: 'pen_inserted', index: i });
      }
    }
    prop.state = 'upright';
    if (leaveHeroOffscreen) {
      prop.pens[0].mesh.visible = false;
      prop.pens[0].inHolder = false;
      prop.pens[0].offscreen = true;
      prop.heroOffscreen = true;
    } else {
      prop.heroOffscreen = false;
    }
    prop.heroCaughtInHand = false;

    // Draw BOTH hands back to near-body relaxed notebook rest (`z = 0.285m`, elbows softly bent ~98°!) and sit upright (`lean.x -> 0.11`)!
    const retU = clamp((u - 0.865) / 0.135, 0, 1);
    const settleBackK = u >= 0.95 ? quintic((u - 0.95) / 0.05) : 0;
    const fromEndR = stateMem.lastRightTarget || new V3(0.11, deskTop + 0.15, 0.30);
    const nearRestR = new V3(-0.105, nb.top + 0.029, 0.285);
    const pR = fromEndR.clone().lerp(nearRestR, quintic(clamp(retU * 1.30, 0, 1)));
    handFlat(P.R, pR, 'R');
    P.R.pole.set(-0.42, -0.78, -0.45);
    P.R.grip = 'relaxed';
    P.R.hl = 0.048;

    if (u >= 0.95) {
      const eOffX = leaveHeroOffscreen ? -0.035 : 0, eOffZ = leaveHeroOffscreen ? -0.105 : 0;
      const slideEndL = wallPt(eOffX,eOffZ);
      const pL = slideEndL.lerp(new V3(.115,nb.top+.036,.174), settleBackK);
      pL.y += 0.016 * bell(settleBackK);
      P.L.eff='palm'; P.L.pos.copy(pL);
      P.L.a1='f'; P.L.d1.set(0,0,1);
      P.L.a2='p'; P.L.d2.set(0,-1,0);
      P.L.pole.set(.42,-.78,-.45);
      P.L.grip='flat'; P.L.hl=.03;
      P.lean.set(mix(0.16, 0.11, settleBackK), 0, 0);
      P.hip.set(0, 0, 0);
    }

    P.gaze.set(
      mix(HOLDER_POS.x, 0.0, quintic(retU)),
      mix(deskTop + 0.06, nb.top, quintic(retU)),
      mix(HOLDER_POS.z, 0.34, quintic(retU)),
    );
    P.headFollow = 0.74;
    P.expr.relaxed = Math.max(P.expr.relaxed, 0.24 * bell(retU));
    emitCue?.('smooth_notebook', { phase: 'smooth_notebook' });
  }
}

// -----------------------------------------------------------------------------
// A03: `upright_holder_pick_one_by_one`
// -----------------------------------------------------------------------------
export const uprightHolderPickOneByOne = {
  name: 'upright_holder_pick_one_by_one',
  zh: '左手扶正倒下的笔筒顺手挪近并立刻松手歇在桌边，右手以自然46度斜角逐一捏起散落彩笔移至筒口松手顺重力滑入，最后将笔筒轻推回原位',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'none',
  interruptible: false,
  dur: (_r, opts) => (typeof opts?.duration === 'number' ? opts.duration : 8.35),
  init(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    const leaveHeroOff = Boolean(c.opts?.leaveHeroOffscreen);
    if (prop.state === 'upright' && !c.opts?.keepUpright) {
      prop.commitTippedScattered({ spillHeroOffscreen: leaveHeroOff });
      prop.heroCaughtInHand = !leaveHeroOff;
    }
    if (leaveHeroOff) {
      prop.heroCaughtInHand = false;
      prop.heroOffscreen = true;
    }
    c.inst.params._wasTipped = prop.state === 'tipped_scattered';
    c.inst.params._hadHeroInHand = Boolean(prop.heroCaughtInHand);
    c.inst.params._leaveHeroOffscreen = leaveHeroOff;
    c.inst.params._pickupMem = {};
  },
  run(c) {
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.P.penHeld = 0;

    const firedSet = c.inst.fired;
    drivePenHolderTidyOrPickup({
      rig: c.rig,
      cfg: c.cfg,
      P: c.P,
      t: c.t,
      dur: c.dur,
      wasInitiallyTipped: Boolean(c.inst.params._wasTipped),
      hadHeroInHand: Boolean(c.inst.params._hadHeroInHand),
      leaveHeroOffscreen: Boolean(c.inst.params._leaveHeroOffscreen),
      stateMem: c.inst.params._pickupMem,
      emitCue(key, payload) {
        const k = `cue_${key}`;
        if (!firedSet.has(k)) {
          firedSet.add(k);
          c.perf.emit('motionCue', payload);
          // host foley for the same moments (live room)
          if (payload.phase === 'pen_inserted') c.perf.emit('foley', { sfx: 'pen_insert_cup' });
          else if (payload.phase === 'holder_uprighted') c.perf.emit('foley', { sfx: 'cloth_linen_rustle', opts: { gain: -6 } });
          else if (payload.phase === 'smooth_notebook') c.perf.emit('foley', { sfx: 'cloth_linen_rustle', opts: { gain: -7 } });
        }
      },
    });
  },
  end(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = c.rig._sharedPenHolderProp;
    if (prop && (c.completed || c.t > c.dur * 0.78)) {
      if (c.inst.params._leaveHeroOffscreen) {
        prop.resetUpright(-0.035, -0.105);
        prop.pens[0].mesh.visible = false;
        prop.pens[0].inHolder = false;
        prop.pens[0].offscreen = true;
        prop.heroOffscreen = true;
      } else {
        prop.resetUpright(0, 0);
      }
    }
    c.perf.penInHand = true;
  },
};

// -----------------------------------------------------------------------------
// A05: `startle_knock_holder_scramble`
// -----------------------------------------------------------------------------
export const startleKnockHolderScramble = {
  name: 'startle_knock_holder_scramble',
  zh: '吓了一跳手肘碰倒笔筒，慌忙双手张开手掌按住桌面拦住滚动的笔，抿紧嘴唇微缩肩一脸窘迫',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'none',
  interruptible: false,
  dur: () => 3.5,
  init(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    if (prop.state !== 'upright') prop.resetUpright();
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;

    const prop = ensurePenHolderProp(rig, cfg);
    const restTilt = prop.restTiltAngle();

    const jolt = c.env4(0.05, 0.16, 0.28, 0.54, ease.out, ease.io);
    P.hip.y+=.044*jolt; P.hip.z-=.053*jolt;
    P.hl.sh=.022; P.hl.body=.033; P.hl.head=.04;
    P.shL.x+=.16*jolt; P.shR.x+=.16*jolt;
    P.head.x-=.16*jolt; P.expr.surprised=.65*jolt;
    P.lean.x-=.20*jolt;

    let tilt = 0;
    let slide = 0;
    if (t >= 0.26 && t < 0.66) {
      const u = (t - 0.26) / 0.40;
      tilt = restTilt * ease.in2(u);
      slide = 0.010 * u;
    } else if (t >= 0.66) {
      tilt = restTilt;
      slide = 0.012;
    }

    const stopRoll = t >= 1.12 ? 0.72 : null;
    prop.updateSpillAnimation({
      tiltRad: tilt,
      slideDist: slide,
      elapsedAfterSpill: t - 0.44,
      spillHeroOffscreen: false,
      stopAtProgress: stopRoll,
    });

    const fromL = c.saved('fromL', () => P.L.pos.clone());
    const fromR = c.saved('fromR', () => P.R.pos.clone());
    const bumpL = new V3(0.295, deskTop + 0.085, 0.485);

    const pressLX = 0.145, pressLZ = 0.362;
    const pressRX = -0.025, pressRZ = 0.332;
    const surfL = deskSurfaceY(cfg, pressLX, pressLZ);
    const surfR = deskSurfaceY(cfg, pressRX, pressRZ);
    const pressL = new V3(pressLX, surfL + 0.0155, pressLZ);
    const pressR = new V3(pressRX, surfR + 0.0155, pressRZ);

    if (t < 0.42) {
      const u = ease.out(clamp((t-.115)/.24,0,1));
      P.L.pos.lerpVectors(fromL, bumpL, u);
      P.L.pos.z-=.08*jolt*(1-u); P.L.hl=.018;
      P.R.pos.copy(fromR).add(new V3(0, 0.03 * jolt, 0));
      P.L.eff = 'wrist';
      P.L.grip = 'open_palm';
      P.R.grip = 'open_palm';
    } else if (t < 2.75) {
      const u = quintic(clamp((t - 0.42) / 0.56, 0, 1));
      P.L.pos.lerpVectors(bumpL, pressL, u);
      P.L.pos.y += 0.038 * bell(u);
      P.R.pos.lerpVectors(fromR, pressR, u);
      P.R.pos.y += 0.038 * bell(u);

      for (const [side, sgn, pt] of [['L', 1, pressL], ['R', -1, pressR]]) {
        if (u > 0.92) P[side].pos.copy(pt);
        handFlat(P[side], P[side].pos, side);
        P[side].grip = 'open_palm';
        P[side].pole.set(0.42 * sgn, -0.72, -0.54);
        P[side].hl = 0.028;
      }
      P.lean.x += 0.16 * u;
    } else {
      const u = quintic((t - 2.75) / (dur - 2.75));
      handFlat(P.L, pressL.clone().lerp(c.nbPt(0.11, -0.07, 0.02), u), 'L');
      handFlat(P.R, pressR.clone().lerp(c.nbPt(-0.10, -0.06, 0.02), u), 'R');
      P.L.grip = 'relaxed';
      P.R.grip = 'relaxed';
      P.lean.x += 0.16 * (1 - u);
    }

    const startleFace = c.env4(0.05, 0.18, 0.55, 0.95, ease.out, ease.io);
    const shyFace = c.env4(0.68, 1.05, 2.85, dur, ease.io, ease.io);
    rig.setMorph('Fcl_BRW_Surprised', 0.36 * startleFace);
    rig.setMorph('Fcl_MTH_Close', 0.40 * shyFace);
    rig.setMorph('Fcl_BRW_Sorrow', 0.20 * shyFace);
    P.shL.x += 0.058 * shyFace;
    P.shR.x += 0.058 * shyFace;

    P.gaze.set(0.06, deskTop + 0.015, 0.45);
    P.headFollow = 0.78;
    P.head.x += 0.11 * shyFace;

    c.emit(0.10, 'motionCue', { phase: 'startle_jolt' });
    c.emit(0.66, 'motionCue', { phase: 'holder_hit' });
    c.emit(1.05, 'motionCue', { phase: 'scramble_stop_pens' });
  },
  end(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = c.rig._sharedPenHolderProp;
    if (prop) prop.commitTippedScattered({ spillHeroOffscreen: false, stopAtProgress: 0.72 });
  },
};

// -----------------------------------------------------------------------------
// A07: `reconnect_cold_snatch_insert`
// -----------------------------------------------------------------------------


// -----------------------------------------------------------------------------
// Helper: Soft bent-elbow (~96° interior angle) WIDE, FLAT-SPREAD upturned palms (`手掌摊得开一点，不像捧水那么深`)
// so a 14cm horizontal falling pen lands steadily across both flat-open palms!
// -----------------------------------------------------------------------------
function setBentElbowOpenPalms(h, side, pos, openWeight = 1.0) {
  const sgn = side === 'L' ? 1 : -1;
  h.pos.copy(pos);
  h.eff = 'palm';
  h.a1 = 'f';
  // Natural ~25° inward-forward oblique finger angle avoids camera foreshortening while forming a wide horizontal tray
  h.d1.set(-0.42 * sgn, 0.16, 0.893).normalize();
  h.a2 = 'p';
  // True open flat upward-facing palm normal (+0.91 Y, +0.41 Z toward viewer, +0.02*sgn flat outer thumb roll)
  h.d2.set(0.02 * sgn, 0.91, 0.41).normalize();
  // Softly tucked elbow pole beside waist/ribs enables clean 76° supination with zero forearm crease & ~96° bent elbows
  h.pole.set(0.15 * sgn, -0.92, -0.35);
  if (openWeight > 0.35) {
    h.grip = 'flat';
    h.grip2 = 'splay';
    h.gmix = 0.50;
    h.fingers = [-0.18 * openWeight, -0.05 * openWeight, -0.05 * openWeight, -0.06 * openWeight, -0.08 * openWeight];
  } else {
    h.grip = 'relaxed';
    h.grip2 = null;
    h.gmix = 0;
    h.fingers = null;
  }
}

// Cute, subtle coquettish/pleading "撒娇" expression when looking at the player asking for the dropped pen
function applySajiaoAskingFace(rig, P, w, swayT = 0) {
  P.lid = 0.010;
  if (w > 0.75) P.blink = false;
  // Soft pleading puppy-brows + sweet upturned smile + cute ~3.8° head tilt & gentle micro-sway
  rig.setMorph('Fcl_BRW_Sorrow', 0.25 * w);
  rig.setMorph('Fcl_BRW_Surprised', 0.05 * w);
  rig.setMorph('Fcl_EYE_Joy', 0.12 * w);
  rig.setMorph('Fcl_MTH_Small', 0.10 * w * (1 - 0.45 * w));
  P.expr.happy = Math.max(P.expr.happy, 0.23 * w);
  const gentleSway = Math.sin(swayT * 3.6) * 0.020 * w;
  P.head.x += 0.024 * w; // subtle chin-tuck looking softly up through lashes straight at you
  P.head.z += (0.068 + gentleSway * 0.55) * w;
  P.lean.z += gentleSway * 0.65;
  P.shL.x += 0.015 * w * (0.5 + 0.5 * Math.sin(swayT * 3.6));
}

// -----------------------------------------------------------------------------
// A09: `after_tidy_notice_missing_and_receive` (`dur = 9.8s`, 100% `front` livestream view!)
//   1. `0.00–0.58s` (Clean Seated Reset): Sits back upright (`lean.x = 0.11`) with soft bent elbows (`z = 0.285m`).
//   2. `0.58–1.68s` (Glance at 4-Pen Cup & Mild Surprise): Glances at pen holder, realizes 1 pen is missing ("小吃一惊").
//   3. `1.68–3.05s` (Search Desktop First -> Spot Under Desk Edge): Scans notebook/desk left-to-right (`1.68–2.40s`),
//      then peers over front desk edge spotting the yellow pen down below (`2.40–3.05s`).
//   4. `3.05–4.12s` (FIRST Look Up at Player With Cute "撒娇" Expression — Hands STILL Resting on Desk!):
//      "他发现笔丢的时候，肯定是先看向玩家，然后表情稍微有点像撒娇那样，然后再把手伸出来"
//   5. `4.12–5.55s` (THEN Extend Wide, Flat-Spread Open Palms With Bent Elbows While Holding 撒娇 Gaze on Player):
//      "要把手摊得开一点，手掌摊得开一点"
//   6. `5.55–7.48s` (Mouse Drags Pen Above Head -> Restrained Gentle Upward Glance -> Release & 9.81 m/s² Gravity Drop):
//      "当笔在他头上时候，他也不应该向上看幅度这么大" (head lifts only ~4°, eyes glance softly upward!)
//   7. `7.48–9.80s` (Steady Open-Palm Cushion Catch -> Warm Thank-You Nod -> Bent-Elbow 46° Insert -> Seated Reset).
// -----------------------------------------------------------------------------
export const afterTidyNoticeMissingAndReceive = {
  name: 'after_tidy_notice_missing_and_receive',
  zh: '先屈肘坐正复位，瞥见少笔小吃一惊并先扫桌面再看到桌底的笔，先抬眼看着玩家露出微微撒娇求助表情再伸出宽平摊开的双掌，克制轻抬视线追随头顶落下的笔稳稳接住并屈肘放回笔筒',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'none',
  interruptible: false,
  // 预览走完整时间轴。直播间等她摊好手，再把接笔时机交给玩家。
  dur: (_r, opts) => opts?.phase === 'notice' ? 5.55 : opts?.phase === 'wait' ? Infinity :
    opts?.phase === 'receive' ? 9.84 - 7.15 : opts?.duration ?? 9.84,
  init(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    prop.resetUpright(-0.035, -0.105);
    prop.pens[0].mesh.visible = false;
    prop.pens[0].inHolder = false;
    prop.pens[0].offscreen = true;
    prop.heroOffscreen = true;
    c.inst.params._mem = {};
  },
  run(c) {
    const { P, rig, cfg } = c;
    const {phase, handoff} = c.opts;
    let t = c.t;
    const deskTop = cfg.desk.top;
    const nb = cfg.notebook;
    const prop = ensurePenHolderProp(rig, cfg);
    const hero = prop.pens[0];
    const mem = c.inst.params._mem;

    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;
    P.L.fingers = null;
    P.R.fingers = null;
    rig._allowCupSupination = true;

    const cupHomeOffX = -0.035, cupHomeOffZ = -0.105;
    const cupHomeX = HOLDER_POS.x + cupHomeOffX, cupHomeZ = HOLDER_POS.z + cupHomeOffZ;
    prop.placeHolderUpright(cupHomeOffX, cupHomeOffZ);
    for (let i = 1; i <= 4; i++) prop.placePenInSlot(i, 0);

    const nearRestL = new V3(0.115, nb.top + 0.018, nb.z - 0.135);
    const nearRestR = new V3(-0.105, nb.top + 0.018, nb.z - 0.135);
    // Wide (`±0.070m` = 14.0cm span) flat-open palm tray with softly bent elbows (`z = 0.312m`)!
    const cupZ = 0.312;
    const cupL = new V3(0.070, deskTop + 0.106, cupZ);
    const cupR = new V3(-0.070, deskTop + 0.104, cupZ - 0.002);

    // 松手点沿镜头射线投到双掌前沿，落点和下一段接住笔时的位置相同。
    const catchWorld = cupL.clone().lerp(cupR, 0.5).add(new V3(0, 0.012, 0.012));
    if (phase === 'wait') {
      if (handoff.caught || handoff.withdraw) {
        mem.release ??= c.t;
        const elapsed = c.t - mem.release;
        if (handoff.caught) {
          if (!mem.drop) {
            const {o, d} = handoff.ray;
            mem.drop = o.clone().addScaledVector(d, (catchWorld.z-o.z)/d.z);
            mem.fall = Math.sqrt(2*Math.max(0.01, mem.drop.y-catchWorld.y)/9.81);
          }
          // 样片的下落段占 0.33 秒，直播按松手高度算。着手后的缓冲、点头、插笔原速播放。
          t = elapsed < mem.fall ? 7.15 + .33 * elapsed/mem.fall : 7.48 + elapsed - mem.fall;
          c.inst.dur = mem.release + mem.fall + (9.84 - 7.48);
        } else {
          t = Math.max(4.12, 4.78 - elapsed);
          c.inst.dur = mem.release + .66;
        }
      } else {
        const lift = rig.penTrackTarget ? clamp((rig.penTrackTarget.y-deskTop-.24)/.29,0,1) : 0;
        t = 5.55 + 1.10 * lift;
      }
    } else if (phase === 'receive') t += 7.15;
    const camPt = c.look('camera');
    const holderLookPt = new V3(cupHomeX, deskTop + HOLDER_H + 0.08, cupHomeZ);
    const searchLeftPt = new V3(-0.12, deskTop + 0.02, 0.35);
    const searchRightPt = new V3(0.16, deskTop + 0.01, 0.48);
    const bottomPenPt = new V3(0.16, deskTop - 0.13, cfg.desk.front + 0.14);
    // Restrained overhead gaze point + low `headFollow = 0.28` so head lifts only ~4° while eyes glance upward!
    const overheadGazePt = new V3(0.0, deskTop + 0.50, cupZ + 0.16);

    if (t < 0.58) {
      // 1. Clean Bent-Elbow Seated Reset
      hero.mesh.visible = false;
      handFlat(P.L, nearRestL, 'L');
      handFlat(P.R, nearRestR, 'R');
      P.L.pole.set(0.42, -0.78, -0.45);
      P.R.pole.set(-0.42, -0.78, -0.45);
      P.L.grip = 'relaxed';
      P.R.grip = 'relaxed';
      P.L.hl = 0.045;
      P.R.hl = 0.045;

      P.hip.set(0, Math.sin(t * 2.4) * 0.0015, 0);
      P.lean.set(0.11, 0, 0);
      P.gaze.set(0.0, nb.top + 0.02, 0.35);
      P.headFollow = 0.72;
      P.expr.relaxed = Math.max(P.expr.relaxed, 0.18);
    } else if (t < 1.68) {
      // 2. Glance at 4-Pen Cup -> Mild Surprise ("小吃一惊")
      hero.mesh.visible = false;
      const gt = t - 0.58;
      const glanceK = quintic(clamp(gt / 0.30, 0, 1));
      const surpEnv = c.env4(0.80, 0.98, 1.50, 1.68, ease.out, ease.io);

      handFlat(P.L, nearRestL.clone().add(new V3(0, 0.005 * surpEnv, 0)), 'L');
      handFlat(P.R, nearRestR.clone().add(new V3(0.006 * surpEnv, 0.008 * surpEnv, 0)), 'R');
      P.L.pole.set(0.42, -0.78, -0.45);
      P.R.pole.set(-0.42, -0.78, -0.45);
      P.L.grip = 'relaxed';
      P.R.grip = 'relaxed';
      P.L.hl = 0.045;
      P.R.hl = 0.045;

      P.lean.set(0.11 - 0.02 * surpEnv, 0.12 * glanceK, -0.025 * glanceK);
      P.shL.x += 0.018 * surpEnv;
      P.shR.x += 0.020 * surpEnv;
      P.gaze.copy(new V3(0.0, nb.top + 0.02, 0.35).lerp(holderLookPt, glanceK));
      P.headFollow = 0.76;
      P.head.x += -0.10 * surpEnv;
      P.head.z += 0.045 * surpEnv;

      rig.setMorph('Fcl_BRW_Surprised', 0.35 * surpEnv);
      rig.setMorph('Fcl_MTH_Small', 0.25 * surpEnv);
      P.expr.surprised = Math.max(P.expr.surprised, 0.15 * surpEnv);
    } else if (t < 3.05) {
      // 3. Search Desktop First (`1.68–2.40s`) -> Peer Over Front Edge & Spot Bottom Pen (`2.40–3.05s`)
      hero.mesh.visible = false;
      handFlat(P.L, nearRestL, 'L');
      handFlat(P.R, nearRestR, 'R');
      P.L.pole.set(0.42, -0.78, -0.45);
      P.R.pole.set(-0.42, -0.78, -0.45);
      P.L.grip = 'relaxed';
      P.R.grip = 'relaxed';
      P.L.hl = 0.050;
      P.R.hl = 0.050;

      if (t < 2.40) {
        const su = (t - 1.68) / 0.72;
        const scanPt = su < 0.48
          ? holderLookPt.clone().lerp(searchLeftPt, quintic(su / 0.48))
          : searchLeftPt.clone().lerp(searchRightPt, quintic((su - 0.48) / 0.52));
        const panYaw = su < 0.48 ? mix(0.12, -0.08, quintic(su / 0.48)) : mix(-0.08, 0.06, quintic((su - 0.48) / 0.52));
        P.lean.set(0.13, panYaw, 0);
        P.gaze.copy(scanPt);
        P.headFollow = 0.78;
        P.head.x += -0.04;
        rig.setMorph('Fcl_BRW_Surprised', 0.24);
        rig.setMorph('Fcl_MTH_Small', 0.16);
      } else {
        const pu = quintic((t - 2.40) / 0.65);
        const aha = c.env4(2.58, 2.74, 2.94, 3.05, ease.out, ease.io);
        P.hip.set(0, 0, 0.022 * pu);
        P.lean.set(mix(0.13, 0.19, pu), mix(0.06, 0.04, pu), 0);
        P.gaze.copy(searchRightPt.clone().lerp(bottomPenPt, pu));
        P.headFollow = 0.80;
        P.head.x += 0.05 * pu - 0.03 * aha;
        rig.setMorph('Fcl_BRW_Surprised', 0.22 + 0.10 * aha);
        rig.setMorph('Fcl_MTH_Small', 0.16 + 0.06 * aha);
      }
    } else if (t < 4.12) {
      // 4. FIRST Look Up at Player With Cute "撒娇" Expression — Hands STILL Resting on Desk!
      hero.mesh.visible = false;
      const lookPlayerK = quintic(clamp((t - 3.05) / 0.40, 0, 1));
      const sajiaoK = quintic(clamp((t - 3.22) / 0.44, 0, 1));

      handFlat(P.L, nearRestL, 'L');
      handFlat(P.R, nearRestR, 'R');
      P.L.pole.set(0.42, -0.78, -0.45);
      P.R.pole.set(-0.42, -0.78, -0.45);
      P.L.grip = 'relaxed';
      P.R.grip = 'relaxed';
      P.L.hl = 0.048;
      P.R.hl = 0.048;

      P.hip.set(0, 0, mix(0.022, 0.010, lookPlayerK));
      P.lean.set(mix(0.19, 0.125, lookPlayerK), 0.04 * (1 - lookPlayerK), 0);
      P.gaze.copy(bottomPenPt.clone().lerp(camPt, lookPlayerK));
      P.headFollow = mix(0.80, 0.96, lookPlayerK);

      rig.setMorph('Fcl_BRW_Surprised', 0.20 * (1 - sajiaoK));
      applySajiaoAskingFace(rig, P, sajiaoK, t - 3.22);
    } else if (t < 5.55) {
      // 5. THEN Extend Wide, Flat-Spread Open Palms (`手掌摊得开一点`) With Bent Elbows While Holding 撒娇 Gaze on Player!
      hero.mesh.visible = false;
      const reachK = quintic(clamp((t - 4.12) / 0.66, 0, 1));
      const askPulse = Math.sin(clamp((t - 4.82) / 0.60, 0, 1) * Math.PI) * 0.007;

      const pL = nearRestL.clone().lerp(cupL, reachK);
      const pR = nearRestR.clone().lerp(cupR, reachK);
      pL.y += 0.014 * bell(reachK) + askPulse;
      pR.y += 0.014 * bell(reachK) + askPulse;

      setBentElbowOpenPalms(P.L, 'L', pL, reachK);
      setBentElbowOpenPalms(P.R, 'R', pR, reachK);
      P.L.hl = 0.045;
      P.R.hl = 0.045;

      P.hip.set(0, 0, 0.012);
      P.lean.set(mix(0.125, 0.145, reachK), 0, 0);
      P.gaze.copy(camPt);
      P.headFollow = 0.96;
      applySajiaoAskingFace(rig, P, 1.0, t - 3.22);
    } else if (t < 7.48) {
      // 6. Mouse Drags Pen Above Head (`5.55–6.65s`) -> Hover (`6.65–7.15s`) -> Release & Gravity Drop (`7.15–7.48s`)!
      //    Restrained upward look ("当笔在他头上时候，他也不应该向上看幅度这么大"): head lifts only ~4°, eyes glance softly upward!
      const waitFloat = Math.sin(c.t * 2.4) * 0.0018;
      setBentElbowOpenPalms(P.L, 'L', cupL.clone().add(new V3(0, waitFloat, 0)), 1.0);
      setBentElbowOpenPalms(P.R, 'R', cupR.clone().add(new V3(0, waitFloat, 0)), 1.0);
      P.L.hl = 0.045;
      P.R.hl = 0.045;

      if (t < 7.15) {
        hero.mesh.visible = false;
        const dragUpK = quintic(clamp((t - 5.60) / 1.02, 0, 1));
        if (dragUpK > 0.25) P.blink = false;
        P.eyesWide = true;

        P.hip.set(0, 0, 0.012);
        P.lean.set(mix(0.145, 0.130, dragUpK), 0, 0);
        P.gaze.copy(camPt.clone().lerp(overheadGazePt, dragUpK));
        // Low headFollow (0.96 -> 0.26) + near-neutral head.x (0.024 -> 0.00) so her chin barely lifts ~4° while eyes glance up!
        P.headFollow = mix(0.96, 0.26, dragUpK);
        P.head.x += mix(0.024, 0.00, dragUpK);
        P.head.z += 0.055 * (1 - 0.70 * dragUpK);
        P.lid = 0.008;

        rig.setMorph('Fcl_BRW_Sorrow', 0.22 * (1 - 0.60 * dragUpK));
        rig.setMorph('Fcl_BRW_Surprised', 0.10 * dragUpK);
        rig.setMorph('Fcl_EYE_Joy', 0.08);
        P.expr.happy = Math.max(P.expr.happy, 0.18);
      } else {
        // 7.15–7.48s (0.33s): Real 9.81 m/s² gravity free-fall straight onto her wide flat-spread open palms!
        const dtFall = clamp(t - 7.15, 0, 0.33);
        const uFall = dtFall / 0.33;
        const gravFrac = uFall * uFall;
        const startWorld = mem.drop || new V3(0.0, deskTop + 0.57, cupZ);
        const curPenPos = new V3(
          mix(startWorld.x, catchWorld.x, uFall),
          mix(startWorld.y, catchWorld.y, gravFrac),
          mix(startWorld.z, catchWorld.z, uFall),
        );
        hero.mesh.visible = true;
        hero.mesh.position.copy(curPenPos);
        hero.mesh.quaternion.copy(prop.flatQuatForYaw(-Math.PI * 0.5 + 0.05, 0));
        hero.mesh.updateMatrixWorld(true);

        P.blink = false;
        P.eyesWide = true;
        P.hip.set(0, 0, 0.012);
        P.lean.set(mix(0.130, 0.155, gravFrac), 0, 0);
        P.gaze.copy(curPenPos);
        P.headFollow = mix(0.26, 0.72, gravFrac);
        P.expr.happy = Math.max(P.expr.happy, 0.20);
      }
    } else if (t < 8.08) {
      // 7a (7.48–8.08s): Steady 1.8cm cushion catch on wide open palms (fingers gently cradle slightly 0.14->0.34) + warm thank-you nod!
      const ct = t - 7.48;
      const cush = 0.018 * Math.sin(Math.PI * clamp(ct / 0.32, 0, 1));
      const secureCurl = quintic(clamp(ct / 0.24, 0, 1));
      const pL = cupL.clone().add(new V3(0, -cush, 0));
      const pR = cupR.clone().add(new V3(0, -cush, 0));
      setBentElbowOpenPalms(P.L, 'L', pL, 1.0 - 0.45 * secureCurl);
      setBentElbowOpenPalms(P.R, 'R', pR, 1.0 - 0.45 * secureCurl);
      P.L.grip = 'flat'; P.L.grip2 = 'splay'; P.L.gmix = 0.50 * (1 - 0.55 * secureCurl);
      P.R.grip = 'flat'; P.R.grip2 = 'splay'; P.R.gmix = 0.50 * (1 - 0.55 * secureCurl);
      P.L.hl = 0.028;
      P.R.hl = 0.028;

      const cradle = pL.clone().lerp(pR, 0.5).add(new V3(0, 0.012, 0.012));
      hero.mesh.visible = true;
      hero.mesh.position.copy(cradle);
      hero.mesh.quaternion.copy(prop.flatQuatForYaw(-Math.PI * 0.5 + 0.05, 0));
      hero.mesh.updateMatrixWorld(true);
      prop.heroOffscreen = false;

      const nodU = clamp((ct - 0.12) / 0.44, 0, 1);
      const nod = nodU > 0 && nodU < 1 ? Math.sin(Math.PI * nodU) * 0.10 : 0;
      const lookCamK = quintic(clamp((ct - 0.14) / 0.32, 0, 1));
      P.hip.set(0, 0, 0.012);
      P.lean.set(0.155 + 0.012 * Math.sin(Math.PI * clamp(ct / 0.32, 0, 1)), 0, 0);
      P.gaze.copy(cradle.clone().lerp(camPt, lookCamK));
      P.headFollow = 0.82;
      P.head.x += nod;
      P.head.z += 0.036 * lookCamK;
      rig.setMorph('Fcl_EYE_Joy', 0.30);
      P.expr.happy = Math.max(P.expr.happy, 0.28);
    } else {
      // 7b (8.08–9.80s): Bent-elbow 46° insert into pen holder & clean seated reset!
      const st = t - 8.08;
      const kL = quintic(clamp(st / 0.52, 0, 1));
      const curL = cupL.clone().lerp(nearRestL, kL);
      handFlat(P.L, curL, 'L');
      P.L.pole.set(0.42, -0.78, -0.45);
      P.L.grip = 'relaxed';
      P.L.hl = 0.048;

      const DIAG_DIR_DOWN = new V3(0.56, -0.72, 0.41).normalize();
      const GRIP_UP_OFFSET = 0.020;
      const TIP_TO_PINCH = PEN_L * 0.5 + GRIP_UP_OFFSET;
      const rimY = deskTop + HOLDER_H;
      const spec = hero.spec;
      const releaseLowerTip = new V3(
        cupHomeX + 0.014 + spec.slotX * 0.20,
        rimY + 0.034,
        cupHomeZ + 0.008 + spec.slotZ * 0.20,
      );
      const releasePinchPos = releaseLowerTip.clone().addScaledVector(DIAG_DIR_DOWN, -TIP_TO_PINCH);
      const startPinch = cupL.clone().lerp(cupR, 0.55).add(new V3(-0.01, 0.018, 0.0));
      const carryD1 = new V3(0.60, 0.16, 0.78).normalize();
      const carryD2 = new V3(0.54, -0.75, -0.38).normalize();

      const bodyEnv = st < 0.88 ? quintic(clamp(st / 0.52, 0, 1)) : 1 - quintic(clamp((st - 1.04) / 0.60, 0, 1));
      P.hip.set(0.052 * bodyEnv, 0.014 * bodyEnv, 0.036 * bodyEnv);
      P.lean.set(mix(0.11, 0.21, bodyEnv), 0.18 * bodyEnv, -0.055 * bodyEnv);
      P.shR.y = 0.195 * bodyEnv;

      if (st < 0.80) {
        const w = quintic(st / 0.80);
        const pinchPos = startPinch.clone().lerp(releasePinchPos, w);
        pinchPos.y += 0.036 * bell(w);
        P.R.pos.copy(pinchPos);
        P.R.eff = 'volumeGrip';
        P.R.a1 = 'f'; P.R.d1.copy(carryD1);
        P.R.a2 = 'p'; P.R.d2.copy(carryD2);
        P.R.pole.set(-0.38, -0.66, 0.26);
        P.R.grip = 'pinch';
        P.R.hl = 0.025;

        const flatDir = new V3(1, 0, 0);
        const curDir = flatDir.lerp(DIAG_DIR_DOWN, quintic(clamp(w / 0.55, 0, 1))).normalize();
        const livePinch = measureHandEffectorWorld(rig, 'R', 'pinch', new V3());
        const anchor = livePinch.distanceTo(pinchPos) < 0.042 ? livePinch : pinchPos;
        prop.setPenHeldByHand(0, anchor, curDir, GRIP_UP_OFFSET);
        mem.relTip0 = prop.penLowerTipWorld(0, new V3());

        P.gaze.copy(new V3(cupHomeX, rimY + 0.015, cupHomeZ));
        P.hl.gazeHead = 0.20;
        P.headFollow = 0.70;
        rig.setMorph('Fcl_EYE_Joy', 0.20 * (1 - w * 0.4));
        P.expr.happy = Math.max(P.expr.happy, 0.20);
      } else if (st < 1.10) {
        const dtDrop = st - 0.80;
        const rw = clamp(dtDrop / 0.30, 0, 1);
        const recoilPos = releasePinchPos.clone().add(new V3(-0.032 * ease.out(rw), 0.006 * bell(rw) - 0.022 * rw, -0.035 * ease.out(rw)));
        P.R.pos.copy(recoilPos);
        P.R.eff = 'volumeGrip';
        P.R.a1 = 'f'; P.R.d1.copy(carryD1);
        P.R.a2 = 'p'; P.R.d2.copy(carryD2);
        P.R.pole.set(-0.38, -0.66, 0.26);
        P.R.grip = 'relaxed';
        P.R.hl = 0.028;

        const gravDropM = 0.28 * dtDrop + 0.5 * 9.81 * dtDrop * dtDrop;
        const { pos: slotCenter, quat: slotQuat } = prop.slotInsideTransform(0, 0);
        const slotTip = new V3(0, -PEN_L * 0.5, 0).applyQuaternion(slotQuat).add(slotCenter);
        const releaseQuat = new Q().setFromUnitVectors(new V3(0, 1, 0), DIAG_DIR_DOWN.clone().negate());
        const startDropTip = mem.relTip0 || releaseLowerTip;
        const totalDropDist = Math.max(0.06, startDropTip.y - slotTip.y);
        const dropFrac = clamp(gravDropM / totalDropDist, 0, 1);
        const funnelK = ease.out2(clamp(dropFrac * 2.15, 0, 1));
        const curQuat = releaseQuat.clone().slerp(slotQuat, funnelK);
        const curTip = new V3(
          mix(startDropTip.x, slotTip.x, funnelK),
          mix(startDropTip.y, slotTip.y, dropFrac),
          mix(startDropTip.z, slotTip.z, funnelK),
        );
        const curPos = new V3(0, PEN_L * 0.5, 0).applyQuaternion(curQuat).add(curTip);
        hero.mesh.visible = true;
        hero.mesh.position.copy(curPos);
        hero.mesh.quaternion.copy(curQuat);
        hero.mesh.updateMatrixWorld(true);
        hero.inHolder = dropFrac >= 0.98;
        if (dropFrac >= 0.98) prop.placePenInSlot(0, 0);

        P.gaze.copy(new V3(cupHomeX, rimY + 0.01, cupHomeZ));
        P.hl.gazeHead = 0.20;
        P.headFollow = 0.70;
        P.expr.happy = Math.max(P.expr.happy, 0.18);
      } else {
        prop.placePenInSlot(0, 0);
        const kRet = quintic(clamp((st - 1.10) / 0.58, 0, 1));
        const fromR = releasePinchPos.clone().add(new V3(-0.032, -0.022, -0.035));
        handFlat(P.R, fromR.lerp(nearRestR, kRet), 'R');
        P.R.pole.set(-0.42, -0.78, -0.45);
        P.R.grip = 'relaxed';
        P.R.hl = 0.046;
        P.gaze.copy(new V3(cupHomeX, deskTop + 0.06, cupHomeZ).lerp(new V3(0.0, nb.top + 0.02, 0.35), kRet));
        P.headFollow = 0.72;
        P.expr.happy = Math.max(P.expr.happy, 0.16 * (1 - kRet * 0.3));
      }
    }
  },
  end(c) {
    c.rig._allowCupSupination = false;
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = c.rig._sharedPenHolderProp;
    if (prop && c.completed && c.opts.phase !== 'notice' && !c.opts.handoff?.withdraw)
      prop.resetUpright(-0.035, -0.105);
  },
};

// -----------------------------------------------------------------------------
// A10: `after_tidy_unreturned_blackout_stare` (`dur = 4.9s`, 100% `front` livestream view!)
// -----------------------------------------------------------------------------
export const afterTidyUnreturnedBlackoutStare = {
  name: 'after_tidy_unreturned_blackout_stare',
  zh: '屈肘宽平摊掌微撒娇望着玩家没等到递回的笔，期盼笑意轻轻淡去，黑屏后黄笔回到掌心，盯住玩家再放回笔筒',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'none',
  interruptible: false,
  dur: () => 8.4,
  init(c) {
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    prop.resetUpright(-0.035, -0.105);
    prop.pens[0].mesh.visible = false;
    prop.pens[0].inHolder = false;
    prop.pens[0].offscreen = true;
    prop.heroOffscreen = true;
  },
  run(c) {
    const { P, rig, cfg, t } = c;
    const deskTop = cfg.desk.top;
    const nb = cfg.notebook;
    const prop = ensurePenHolderProp(rig, cfg);

    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 0;
    P.L.fingers = null;
    P.R.fingers = null;
    rig._allowCupSupination = true;

    const cupZ = 0.312;
    const cupL = new V3(0.070, deskTop + 0.106, cupZ);
    const cupR = new V3(-0.070, deskTop + 0.104, cupZ - 0.002);
    const quietRestL = new V3(0.120, nb.top + 0.018, 0.285);
    const quietRestR = new V3(-0.110, nb.top + 0.018, 0.285);
    const camPt = c.look('camera');

    if (t < 1.85) {
      prop.placeHolderUpright(-0.035, -0.105);
      for (let i = 1; i <= 4; i++) prop.placePenInSlot(i, 0);
      prop.pens[0].mesh.visible = false;

      const fade = 1 - clamp((t - 0.45) / 1.25, 0, 1);
      const lowerK = quintic(clamp((t - 1.00) / 0.82, 0, 1));
      const floatY = Math.sin(t * 2.2) * 0.0018 * fade;

      const pL = cupL.clone().add(new V3(0, floatY, 0)).lerp(quietRestL, lowerK);
      const pR = cupR.clone().add(new V3(0, floatY, 0)).lerp(quietRestR, lowerK);
      if (lowerK > 0.70) {
        handFlat(P.L, pL, 'L');
        handFlat(P.R, pR, 'R');
        P.L.pole.set(0.42, -0.78, -0.45);
        P.R.pole.set(-0.42, -0.78, -0.45);
        P.L.grip = 'relaxed';
        P.R.grip = 'relaxed';
      } else {
        setBentElbowOpenPalms(P.L, 'L', pL, 1 - lowerK);
        setBentElbowOpenPalms(P.R, 'R', pR, 1 - lowerK);
      }
      P.L.hl = 0.052;
      P.R.hl = 0.052;

      P.hip.set(0, 0, 0.012 * (1 - lowerK));
      P.lean.set(mix(0.145, 0.115, lowerK), 0, 0);
      P.gaze.copy(camPt);
      P.headFollow = 0.96;
      applySajiaoAskingFace(rig, P, fade, t);
    } else {
      clearCustomMorphs(rig, SUITE_MORPHS);
      reclaim(c,1.85);
    }
  },
  end(c) {
    c.rig._allowCupSupination = false;
    clearCustomMorphs(c.rig, SUITE_MORPHS);
    const prop = c.rig._sharedPenHolderProp;
    if (prop && c.completed) prop.resetUpright(-0.035, -0.105);
  },
};

export const PEN_HOLDER_SUITE_CLIPS = [
  selfStretch,
  seatedLeanBack,
  act1ReturnKnockHolderSpill,
  holdHandsOutWaitAndCatch,
  uprightHolderPickOneByOne,
  startleKnockHolderScramble,
  afterTidyNoticeMissingAndReceive,
  afterTidyUnreturnedBlackoutStare,
];
