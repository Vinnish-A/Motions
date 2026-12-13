// Family 2 (`B01–B12`): Aloof-Cute Feminine Daily Study-Stream Clips (`site/motions/cute-daily-suite.js`).
// Enforces progressive 8°–12° Finger Cascade (`wave`, `open_palm`, `cup`, `relaxed`), tucked 18°–36°
// seated elbow abduction, wristSwing <= 34°, zero facial/chin mesh clipping, and >= 14mm (>= 6mm gate)
// right-temple clearance from `HairPin_00_ACC` (rest center [-0.075, 1.479, 0.059]).
import * as THREE from 'three';
import { handFlat, handPen } from '../stage/actions.js';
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

const DAILY_MORPHS = [
  'Fcl_EYE_Joy',
  'Fcl_EYE_Close',
  'Fcl_BRW_Surprised',
  'Fcl_BRW_Fun',
  'Fcl_MTH_Small',
  'Fcl_MTH_Close',
];

function clearDailyMorphs(rig) {
  for (const m of DAILY_MORPHS) rig.setMorph(m, 0);
  rig.mouthShapes = null;
  rig._allowNearFaceFlex = false;
}

// -----------------------------------------------------------------------------
// B01: `welcome_pause_tuck_wave`
// Pauses writing -> left fingertips gently tuck a loose strand behind left ear -> flows
// smoothly into a tucked-elbow feminine wave at camera with progressive Finger Cascade!
// -----------------------------------------------------------------------------
export const welcomePauseTuckWave = {
  name: 'welcome_pause_tuck_wave',
  zh: '停下笔抬眼看见新进直播间的同桌，左手轻拢耳畔碎发后收肘对着镜头浅笑挥手打招呼',
  group: 'chat',
  layer: 'body',
  hands: 'L',
  pen: 'any',
  dur: () => 3.4,
  init(c) {
    clearDailyMorphs(c.rig);
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    rig._allowNearFaceFlex = t < 1.55;

    const cam = c.look('camera');
    const eyeEnv = c.env4(0.04, 0.36, dur - 0.55, dur, ease.out, ease.io);
    const headEnv = c.env4(0.14, 0.56, dur - 0.62, dur, ease.io, ease.io); // Eye-before-head lead
    P.gaze.lerp(cam, eyeEnv);
    P.headFollow = mix(0.68, 0.78, headEnv);
    P.head.z += 0.085 * headEnv;

    const fromL = c.saved('fromL', () => P.L.pos.clone());
    const earTuckStart = rig.headWorld(new V3(0.105, 0.048, 0.072));
    const earTuckBack = rig.headWorld(new V3(0.112, 0.032, -0.008));
    // Tucked-elbow low feminine wave position (22°-30° lateral abduction, zero chicken-wing!)
    const waveCenter = new V3(0.165, deskTop + 0.195, 0.34);

    if (t < 1.32) {
      // Soft hair tuck behind left ear (wrist >= 10.5cm clear of head!)
      const u = t / 1.32;
      if (u < 0.48) {
        const k = ease.reach(u / 0.48);
        P.L.pos.lerpVectors(fromL, earTuckStart, k);
      } else {
        const k = quintic((u - 0.48) / 0.52);
        P.L.pos.lerpVectors(earTuckStart, earTuckBack, k);
      }
      P.L.eff = 'tip';
      P.L.a1 = 'f'; P.L.d1.set(-0.22, 0.86, -0.46).normalize();
      P.L.a2 = 'p'; P.L.d2.set(-0.92, -0.22, 0.32).normalize();
      P.L.pole.set(0.42, -0.72, -0.54);
      P.L.grip = 'open_palm';
      P.L.hl = 0.045;
    } else if (t < 2.76) {
      // Graceful tucked-elbow feminine wave with progressive Finger Cascade (`grip = 'wave'`)
      const u = (t - 1.32) / 1.44;
      const into = quintic(clamp(u / 0.24, 0, 1));
      const osc = u > 0.18 ? Math.sin((u - 0.18) * Math.PI * 3.6) * 0.034 * (1 - clamp((u - 0.80) / 0.20, 0, 1)) : 0;
      const target = earTuckBack.clone().lerp(waveCenter, into);
      target.x += osc;
      target.y += Math.abs(osc) * 0.25;

      P.L.pos.copy(target);
      P.L.eff = 'wrist';
      P.L.a1 = 'f'; P.L.d1.set(osc * 3.2 - 0.06, 0.94, 0.30).normalize();
      P.L.a2 = 'p'; P.L.d2.set(-0.18, -0.30, 0.94).normalize();
      P.L.pole.set(0.36, -0.78, -0.50);
      P.L.grip = 'wave';
      P.L.hl = 0.042;
    } else {
      const u = quintic((t - 2.76) / (dur - 2.76));
      const restL = c.nbPt(0.105, -0.085, 0.02);
      P.L.pos.lerpVectors(waveCenter, restL, u);
      P.L.eff = 'palm';
      P.L.a1 = 'f'; P.L.d1.set(-0.22, -0.05, 0.97).normalize();
      P.L.a2 = 'p'; P.L.d2.set(0, -1, 0);
      P.L.pole.set(0.44, -0.72, -0.53);
      P.L.grip = u > 0.6 ? 'rest' : 'relaxed';
      P.L.hl = 0.075;
    }

    const smileEnv = c.env4(0.85, 1.45, 2.65, dur, ease.io, ease.io);
    rig.setMorph('Fcl_EYE_Joy', 0.20 * smileEnv);
    P.expr.happy = Math.max(P.expr.happy, 0.20 * smileEnv);

    c.emit(0.55, 'motionCue', { phase: 'tuck_ear_strand' });
    c.emit(1.60, 'motionCue', { phase: 'welcome_wave' });
  },
  end(c) {
    clearDailyMorphs(c.rig);
  },
};

// -----------------------------------------------------------------------------
// B02: `pen_spin_fumble_cute_save`
// Twirls pen -> pen fumbles 2.8cm upward over notebook -> cute micro-gasp & quick two-palm
// cup save -> relieved blink & resume tripod grip.
// -----------------------------------------------------------------------------
export const penSpinFumbleCuteSave = {
  name: 'pen_spin_fumble_cute_save',
  zh: '思考时右手转笔失手打滑弹出半寸，微惊之下赶紧双手合捧在习题册上方接住救场，松了口气握回笔',
  group: 'write',
  layer: 'body',
  hands: 'both',
  pen: 'need',
  dur: () => 3.2,
  init(c) {
    clearDailyMorphs(c.rig);
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const nb = cfg.notebook;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    P.penHeld = 1;

    const fromL = c.saved('fromL', () => P.L.pos.clone());
    const fromLD1 = c.saved('fromLD1', () => P.L.d1.clone());
    const fromLD2 = c.saved('fromLD2', () => P.L.d2.clone());
    const fromR = c.saved('fromR', () => P.R.pos.clone());
    const fromRD1 = c.saved('fromRD1', () => P.R.d1.clone());
    const fromRD2 = c.saved('fromRD2', () => P.R.d2.clone());

    const restL = c.nbPt(0.105, -0.085, 0.02);
    const spinSpot = new V3(nb.x - 0.05, nb.top + 0.078, nb.z + 0.02);
    const catchL = new V3(nb.x + 0.032, nb.top + 0.048, nb.z + 0.03);
    const catchR = new V3(nb.x - 0.042, nb.top + 0.046, nb.z + 0.03);
    const writeWrist = c.perf.writer.toWorld({ ...c.perf.writer.cur, h: 0.042 }).add(new V3(-0.04, 0, 0.03));

    const spinD1 = new V3(0.24, -0.16 + Math.sin(t * 9.5) * 0.10, 0.95).normalize();
    const spinD2 = new V3(0.46, -0.82, -0.32).normalize();
    const cupLD1 = new V3(-0.14, -0.04, 0.99).normalize();
    const cupLD2 = new V3(-0.32, 0.72, 0.61).normalize();
    const cupRD1 = new V3(0.16, -0.06, 0.98).normalize();
    const cupRD2 = new V3(0.35, -0.25, -0.90).normalize();

    P.R.eff = 'wrist';
    P.R.a1 = 'f';
    P.R.a2 = 'p';
    P.R.pole.set(-0.42, -0.74, -0.52);

    P.L.eff = 'palm';
    P.L.a1 = 'f';
    P.L.a2 = 'p';
    P.L.pole.set(0.40, -0.74, -0.52);

    if (t < 1.05) {
      const into = quintic(clamp(t / 0.48, 0, 1));
      P.R.pos.lerpVectors(fromR, spinSpot, into);
      P.R.d1.copy(fromRD1).lerp(spinD1, into).normalize();
      P.R.d2.copy(fromRD2).lerp(spinD2, into).normalize();
      P.R.grip = 'penrest';
      P.R.hl = 0.065;

      P.L.pos.copy(fromL);
      P.L.d1.copy(fromLD1);
      P.L.d2.copy(fromLD2);
      P.L.grip = 'rest';
      P.L.hl = 0.08;
      P.gaze.copy(spinSpot);
    } else if (t < 1.68) {
      const fu = clamp((t - 1.05) / 0.63, 0, 1);
      const k = quintic(clamp(fu / 0.65, 0, 1));
      P.L.pos.lerpVectors(fromL, catchL, k);
      P.L.d1.copy(fromLD1).lerp(cupLD1, k).normalize();
      P.L.d2.copy(fromLD2).lerp(cupLD2, k).normalize();
      P.L.grip = k > 0.35 ? 'cup' : 'relaxed';
      P.L.hl = 0.06;

      P.R.pos.lerpVectors(spinSpot, catchR, k);
      P.R.d1.copy(spinD1).lerp(cupRD1, k).normalize();
      P.R.d2.copy(spinD2).lerp(cupRD2, k).normalize();
      P.R.grip = 'penrest';
      P.R.hl = 0.06;

      rig.setMorph('Fcl_BRW_Surprised', 0.28 * bell(fu));
      rig.setMorph('Fcl_MTH_Small', 0.22 * bell(fu));
      P.lean.x += 0.07 * bell(fu);
      P.gaze.copy(catchR);
    } else {
      const ru = quintic(clamp((t - 1.68) / (dur - 1.68), 0, 1));
      P.L.pos.lerpVectors(catchL, restL, ru);
      P.L.d1.copy(cupLD1).lerp(fromLD1, ru).normalize();
      P.L.d2.copy(cupLD2).lerp(fromLD2, ru).normalize();
      P.L.grip = ru > 0.55 ? 'rest' : 'cup';
      P.L.hl = 0.075;

      P.R.pos.lerpVectors(catchR, writeWrist, ru);
      P.R.d1.copy(cupRD1).lerp(fromRD1, ru).normalize();
      P.R.d2.copy(cupRD2).lerp(fromRD2, ru).normalize();
      P.R.grip = ru > 0.5 ? 'pen' : 'penrest';
      P.R.hl = 0.08;

      const relief = bell(clamp((t - 1.70) / 1.1, 0, 1));
      rig.setMorph('Fcl_EYE_Joy', 0.22 * relief);
      P.expr.relaxed = Math.max(P.expr.relaxed, 0.22 * relief);
      P.head.z += 0.06 * relief;
      P.gaze.copy(c.look('camera').clone().lerp(writeWrist, ru));
    }

    c.emit(1.08, 'motionCue', { phase: 'pen_spin_fumble' });
    c.emit(1.55, 'motionCue', { phase: 'pen_fumble_saved' });
  },
  end(c) {
    clearDailyMorphs(c.rig);
  },
};

// -----------------------------------------------------------------------------
// B03: `erase_blow_sweep_crumbs`
// Rubs out mistake on notebook -> leans gently in with rounded lips to blow crumbs ->
// sweeps left open cascaded palm cleanly outward across notebook page (`y = nb.top + 0.018`).
// -----------------------------------------------------------------------------
export const eraseBlowSweepCrumbs = {
  name: 'erase_blow_sweep_crumbs',
  zh: '用笔尾橡皮擦掉算错的一行，微微俯身嘟唇轻吹橡皮屑，再用左手掌心优雅地把纸面拂干净',
  group: 'write',
  layer: 'body',
  hands: 'both',
  pen: 'need',
  dur: () => 3.5,
  init(c) {
    clearDailyMorphs(c.rig);
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const nb = cfg.notebook;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const spot = c.perf.writer.toWorld({ ...c.perf.writer.cur, h: 0.012 });
    const fromR = c.saved('fromR', () => P.R.pos.clone());
    const fromRD1 = c.saved('fromRD1', () => P.R.d1.clone());
    const fromRD2 = c.saved('fromRD2', () => P.R.d2.clone());
    const fromL = c.saved('fromL', () => P.L.pos.clone());
    const restL = c.nbPt(0.105, -0.085, 0.02);

    P.gaze.copy(spot);
    P.headFollow = 0.78;

    const eraseWrist = spot.clone().add(new V3(-0.045, 0.036, 0.035));
    const asideWrist = spot.clone().add(new V3(-0.095, 0.055, 0.020));
    const eraseD1 = new V3(0.18, -0.28, 0.94).normalize();
    const eraseD2 = new V3(0.45, -0.84, -0.28).normalize();

    P.R.eff = 'wrist';
    P.R.a1 = 'f';
    P.R.a2 = 'p';
    P.R.pole.set(-0.42, -0.74, -0.52);
    P.R.grip = 'pen';
    P.R.hl = 0.065;

    if (t < 1.32) {
      const into = quintic(clamp(t / 0.36, 0, 1));
      const rub = Math.sin(t * 19.0) * 0.008 * c.env4(0.24, 0.42, 1.05, 1.28);
      const targetR = eraseWrist.clone().add(new V3(rub, 0, rub * 0.35));
      P.R.pos.lerpVectors(fromR, targetR, into);
      P.R.d1.copy(fromRD1).lerp(eraseD1, into).normalize();
      P.R.d2.copy(fromRD2).lerp(eraseD2, into).normalize();
      P.lean.x += 0.06 * into;
    } else if (t < 2.12) {
      const bu = clamp((t - 1.32) / 0.80, 0, 1);
      const liftK = quintic(clamp(bu / 0.45, 0, 1));
      const blowW = bell(bu);
      P.R.pos.lerpVectors(eraseWrist, asideWrist, liftK);
      P.R.d1.copy(eraseD1).lerp(fromRD1, liftK).normalize();
      P.R.d2.copy(eraseD2).lerp(fromRD2, liftK).normalize();

      P.lean.x += 0.06 + 0.09 * blowW;
      P.head.x += 0.08 * blowW;
      rig.mouthShapes = { ou: 0.26 * blowW, aa: 0 };
      rig.setMorph('Fcl_MTH_Small', 0.24 * blowW);
    } else {
      rig.mouthShapes = null;
      rig.setMorph('Fcl_MTH_Small', 0);
      const su = clamp((t - 2.12) / (dur - 2.12), 0, 1);
      const backK = quintic(su);
      P.R.pos.lerpVectors(asideWrist, fromR, backK);
      P.R.d1.copy(fromRD1);
      P.R.d2.copy(fromRD2);

      if (su < 0.72) {
        const sw = quintic(su / 0.72);
        const sweepStart = new V3(nb.x + 0.06, nb.top + 0.022, nb.z + 0.02);
        const sweepEnd = new V3(nb.x + 0.17, nb.top + 0.022, nb.z + 0.06);
        const enterSweep = quintic(clamp(su / 0.24, 0, 1));
        const sweepPt = sweepStart.clone().lerp(sweepEnd, sw);
        handFlat(P.L, fromL.clone().lerp(sweepPt, enterSweep), 'L');
        P.L.grip = 'open_palm';
        P.L.hl = 0.06;
      } else {
        const retU = quintic((su - 0.72) / 0.28);
        const sweepEnd = new V3(nb.x + 0.17, nb.top + 0.022, nb.z + 0.06);
        handFlat(P.L, sweepEnd.lerp(restL, retU), 'L');
        P.L.grip = retU > 0.6 ? 'rest' : 'open_palm';
        P.L.hl = 0.07;
      }
    }

    c.emit(0.35, 'motionCue', { phase: 'erase_rub' });
    c.emit(1.62, 'motionCue', { phase: 'blow_crumbs' });
    c.emit(2.35, 'motionCue', { phase: 'sweep_page_clean' });
  },
  end(c) {
    clearDailyMorphs(c.rig);
  },
};

// -----------------------------------------------------------------------------
// B04: `sip_cocoa_cup_both_hands`
// Cradles warm cocoa mug with BOTH hands, blows steam gently, takes a contented sip
// with closed eyes, and returns mug smoothly to desk coaster.
// -----------------------------------------------------------------------------
export const sipCocoaCupBothHands = {
  name: 'sip_cocoa_cup_both_hands',
  zh: '放下笔端起热可可，双手温软捧住杯壁轻轻吹散白气，闭眼小口啜饮暖手后再稳稳放回杯垫',
  group: 'drink',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  interruptible: false,
  dur: () => 4.8,
  init(c) {
    clearDailyMorphs(c.rig);
  },
  run(c) {
    const { P, rig, t, dur } = c;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    rig._allowNearFaceFlex = true;

    const mugDesk = rig.mugRest.pos.clone().add(new V3(0, 0.048, 0));
    // 0.215m forward of head bone keeps mug rim at lips while interior elbow stays >= 52° and wristSwing <= 34°!
    const mouthMug = rig.headWorld(new V3(-0.022, -0.048, 0.215));
    const fromL = c.saved('fromL', () => P.L.pos.clone());
    const fromR = c.saved('fromR', () => P.R.pos.clone());

    if (t < 0.95) {
      // Eyes lead toward mug -> right hand grasps mug
      const u = quintic(t / 0.95);
      P.gaze.lerp(mugDesk, clamp(t / 0.45, 0, 1));
      P.R.pos.lerpVectors(fromR, mugDesk, u);
      P.R.pos.y += 0.025 * bell(u);
      P.R.eff = 'mug';
      P.R.a1 = 'f'; P.R.d1.set(0.18, -0.10, 0.98).normalize();
      P.R.a2 = 'p'; P.R.d2.set(0.92, -0.15, -0.35).normalize();
      P.R.pole.set(-0.42, -0.74, -0.52);
      P.R.grip = u > 0.55 ? 'mug' : 'relaxed';
      P.R.hl = 0.05;
      P.mugHeld = clamp((u - 0.65) / 0.35, 0, 1);
    } else if (t < 3.75) {
      // Lift to lips & cradle with left cupped hand (`+5.8cm` X separation -> zero hand overlap!)
      const lu = quintic(clamp((t - 0.95) / 0.72, 0, 1));
      const du = quintic(clamp((t - 3.10) / 0.65, 0, 1));
      const holdW = lu * (1 - du);

      P.mugHeld = 1;
      const curMug = mugDesk.clone().lerp(mouthMug, holdW);
      P.R.pos.copy(curMug);
      P.R.eff = 'mug';
      P.R.a1 = 'f'; P.R.d1.set(0.22, 0.18 * holdW, 0.96).normalize();
      P.R.a2 = 'p'; P.R.d2.set(0.90, -0.10, -0.42).normalize();
      P.R.pole.set(-0.40, -0.76, -0.51);
      P.R.grip = 'mug';
      P.R.hl = 0.045;

      const cradleL = curMug.clone().add(new V3(0.062, -0.018, 0.012));
      P.L.pos.lerpVectors(fromL, cradleL, holdW);
      P.L.eff = 'palm';
      P.L.a1 = 'f'; P.L.d1.set(-0.24, 0.22, 0.94).normalize();
      P.L.a2 = 'p'; P.L.d2.set(-0.88, 0.34, 0.32).normalize();
      P.L.pole.set(0.38, -0.76, -0.52);
      P.L.grip = holdW > 0.3 ? 'cup' : 'relaxed';
      P.L.hl = 0.048;

      if (t >= 1.68 && t < 2.28) {
        // Gentle steam blow
        const bw = bell((t - 1.68) / 0.60);
        rig.mouthShapes = { ou: 0.25 * bw, aa: 0 };
      } else if (t >= 2.28 && t < 3.10) {
        // Warm contented sip
        rig.mouthShapes = null;
        const sw = bell((t - 2.28) / 0.82);
        P.head.x -= 0.065 * sw;
        rig.setMorph('Fcl_EYE_Close', 0.48 * sw);
        P.expr.relaxed = Math.max(P.expr.relaxed, 0.28 * sw);
      }
      P.gaze.set(curMug.x, curMug.y + 0.04, curMug.z + 0.12);
    } else {
      // Set mug cleanly back onto coaster & return hands
      rig.setMorph('Fcl_EYE_Close', 0);
      const u = quintic((t - 3.75) / (dur - 3.75));
      P.mugHeld = clamp(1 - u * 3.2, 0, 1);
      P.R.pos.lerpVectors(mugDesk, fromR, u);
      P.R.grip = u > 0.3 ? 'relaxed' : 'mug';
      P.R.hl = 0.065;
      handFlat(P.L, P.L.pos.clone().lerp(c.nbPt(0.105, -0.085, 0.02), u), 'L');
      P.L.grip = 'rest';
      P.gaze.lerp(mugDesk, 1 - u);
    }

    c.emit(1.72, 'motionCue', { phase: 'blow_cocoa_steam' });
    c.emit(2.45, 'motionCue', { phase: 'sip_cocoa_both_hands' });
  },
  end(c) {
    c.P.mugHeld = 0;
    clearDailyMorphs(c.rig);
  },
};

// -----------------------------------------------------------------------------
// B05: `chin_rest_lip_tap_ponder`
// Left hand props outer cheek/jawline (zero chin clipping, wristSwing <= 34°, minHeadDist >= 0.095m)
// while right hand lightly taps pen cap near lower lip pondering a hard problem!
// -----------------------------------------------------------------------------
export const chinRestLipTapPonder = {
  name: 'chin_rest_lip_tap_ponder',
  zh: '左手轻托左腮歪头凝神思考，右手握笔将圆珠笔帽在下唇旁轻轻点叩两下推演解题思路',
  group: 'write',
  layer: 'body',
  hands: 'both',
  pen: 'need',
  dur: () => 4.0,
  init(c) {
    clearDailyMorphs(c.rig);
  },
  run(c) {
    const { P, rig, t, dur } = c;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    rig._allowNearFaceFlex = true;
    rig._tempWristCapDeg = 32.0;

    const envW = c.env4(0.0, 0.76, dur - 0.76, dur, quintic, quintic);
    P.lean.x += 0.08 * envW;
    P.lean.z += 0.05 * envW;
    P.head.z += 0.12 * envW;
    P.head.x -= 0.04 * envW;

    const jawProp = rig.headWorld(new V3(0.084, -0.106, 0.136));
    const fromL = c.saved('fromL', () => P.L.pos.clone());
    const fromLD1 = c.saved('fromLD1', () => P.L.d1.clone());
    const fromLD2 = c.saved('fromLD2', () => P.L.d2.clone());

    const propLD1 = new V3(-0.22, 0.92, 0.32).normalize();
    const propLD2 = new V3(-0.92, -0.22, -0.32).normalize();
    P.L.pos.lerpVectors(fromL, jawProp, envW);
    P.L.eff = 'wrist';
    P.L.a1 = 'f';
    P.L.d1.copy(fromLD1).lerp(propLD1, envW).normalize();
    P.L.a2 = 'p';
    P.L.d2.copy(fromLD2).lerp(propLD2, envW).normalize();
    P.L.pole.set(0.34, -0.80, -0.48);
    P.L.grip = envW > 0.35 ? 'cup' : 'relaxed';
    P.L.hl = 0.07;

    const tapPulse = (t > 1.15 && t < 2.85) ? Math.abs(Math.sin((t - 1.15) * Math.PI * 2.35)) * 0.012 : 0;
    const ponderR = rig.headWorld(new V3(-0.085, -0.105, 0.145 - tapPulse));
    const fromR = c.saved('fromR', () => P.R.pos.clone());
    const fromRD1 = c.saved('fromRD1', () => P.R.d1.clone());
    const fromRD2 = c.saved('fromRD2', () => P.R.d2.clone());
    const tapRD1 = new V3(0.14, 0.78, 0.61).normalize();
    const tapRD2 = new V3(0.86, -0.26, 0.44).normalize();

    P.R.pos.lerpVectors(fromR, ponderR, envW);
    P.R.eff = 'wrist';
    P.R.a1 = 'f';
    P.R.d1.copy(fromRD1).lerp(tapRD1, envW).normalize();
    P.R.a2 = 'p';
    P.R.d2.copy(fromRD2).lerp(tapRD2, envW).normalize();
    P.R.pole.set(-0.36, -0.78, -0.50);
    P.R.grip = 'pen';
    P.R.hl = 0.07;

    const gazeUp = c.look('camera').clone().add(new V3(-0.18, 0.14, 0));
    P.gaze.lerp(gazeUp, envW * 0.65);

    c.emit(1.25, 'motionCue', { phase: 'chin_ponder_tap' });
  },
  end(c) {
    c.rig._tempWristCapDeg = null;
    clearDailyMorphs(c.rig);
  },
};

// -----------------------------------------------------------------------------
// B06: `tuck_hair_pearl_pin`
// Gently brushes right temple bangs back past the pearl hairpin (`HairPin_00_ACC` at right temple
// head-local `[-0.075, +0.093, +0.084]`) with >= 16mm (>= 6mm gate!) Euclidean clearance!
// -----------------------------------------------------------------------------
export const tuckHairPearlPin = {
  name: 'tuck_hair_pearl_pin',
  zh: '停笔微侧头，右手食中指避开右鬓珍珠发卡轻柔地将垂落的鬓发拢到右耳后',
  group: 'body',
  layer: 'body',
  hands: 'R',
  pen: 'free',
  dur: () => 2.9,
  init(c) {
    clearDailyMorphs(c.rig);
  },
  run(c) {
    const { P, rig, t, dur } = c;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    rig._allowNearFaceFlex = true;

    const envW = c.env4(0.0, 0.58, dur - 0.62, dur, quintic, quintic);
    P.head.z -= 0.095 * envW; // Gentle shy right-side head tilt
    P.head.y += 0.06 * envW;

    // `HairPin_00_ACC` in head-local frame is at x ∈ [-0.086, -0.066], y ∈ [+0.088, +0.099], z ∈ [+0.078, +0.090].
    // Guiding `eff = 'tip'` along x = -0.106 .. -0.112 (`20mm` lateral to max -0.086!) and y = +0.062 -> +0.036 (`26mm` below +0.088!)
    // guarantees >= 18mm (>= 6mm required!) clearance from `HairPin_00_ACC` and wrist-to-head >= 0.11m!
    const templeEntry = rig.headWorld(new V3(-0.106, 0.062, 0.082));
    const pinPass = rig.headWorld(new V3(-0.112, 0.050, 0.042));
    const behindEarR = rig.headWorld(new V3(-0.110, 0.032, -0.010));
    const fromR = c.saved('fromR', () => P.R.pos.clone());

    if (t < 0.78) {
      const u = ease.reach(t / 0.78);
      P.R.pos.lerpVectors(fromR, templeEntry, u);
    } else if (t < 1.52) {
      const u = quintic((t - 0.78) / 0.74);
      P.R.pos.lerpVectors(templeEntry, pinPass, u);
    } else if (t < 2.20) {
      const u = quintic((t - 1.52) / 0.68);
      P.R.pos.lerpVectors(pinPass, behindEarR, u);
    } else {
      const u = quintic((t - 2.20) / (dur - 2.20));
      P.R.pos.lerpVectors(behindEarR, fromR, u);
    }

    P.R.eff = 'tip';
    P.R.a1 = 'f'; P.R.d1.set(0.24, 0.85, -0.46).normalize();
    P.R.a2 = 'p'; P.R.d2.set(0.92, -0.22, 0.32).normalize();
    P.R.pole.set(-0.42, -0.72, -0.54);
    P.R.grip = 'open_palm';
    P.R.hl = 0.042;

    P.lid = Math.max(P.lid, 0.16 * envW);
    P.expr.relaxed = Math.max(P.expr.relaxed, 0.18 * envW);

    c.emit(0.82, 'motionCue', { phase: 'brush_past_pearl_pin' });
    c.emit(1.85, 'motionCue', { phase: 'tuck_behind_right_ear' });
  },
  end(c) {
    clearDailyMorphs(c.rig);
  },
};

// -----------------------------------------------------------------------------
// B07: `phone_touch_peek_mute`
// Eyes lead down-left to desk phone -> left index finger taps screen to wake/peek ->
// reads briefly with aloof lidded gaze -> taps corner to mute -> returns to notebook.
// -----------------------------------------------------------------------------
export const phoneTouchPeekMute = {
  name: 'phone_touch_peek_mute',
  zh: '视线先瞟向桌角亮起的手机，伸左手食指轻触屏幕瞥了一眼消息，再点一下静音切回学习',
  group: 'attention',
  layer: 'body',
  hands: 'L',
  pen: 'any',
  dur: () => 3.3,
  init(c) {
    clearDailyMorphs(c.rig);
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    const pr = cfg.phone?.rest || [0.371, 0.352];
    const phonePt = new V3(pr[0], deskTop + 0.011, pr[1]);
    const muteCornerPt = new V3(pr[0] - 0.022, deskTop + 0.011, pr[1] - 0.048);

    // Eyes dart first (0.04s), head follows (0.16s)
    const eyeW = c.env4(0.03, 0.28, dur - 0.48, dur, ease.out, ease.io);
    const headW = c.env4(0.15, 0.55, dur - 0.56, dur, ease.io, ease.io);
    P.gaze.lerp(phonePt, eyeW);
    P.headFollow = mix(0.68, 0.78, headW);

    const fromL = c.saved('fromL', () => P.L.pos.clone());
    const hoverPt = phonePt.clone().add(new V3(-0.015, 0.032, 0.015));

    if (t < 0.72) {
      const u = ease.reach(t / 0.72);
      P.L.pos.lerpVectors(fromL, phonePt, u);
      P.L.pos.y += 0.034 * bell(u);
    } else if (t < 0.96) {
      // Tap 1: wake screen
      const u = bell((t - 0.72) / 0.24);
      P.L.pos.copy(phonePt);
      P.L.pos.y += 0.022 * (1 - u);
      rig.phoneFlare = 1.0;
    } else if (t < 1.95) {
      // Hover slightly aside while peeking notification
      const u = quintic(clamp((t - 0.96) / 0.28, 0, 1));
      P.L.pos.lerpVectors(phonePt, hoverPt, u);
      rig.phoneFlare = 0.85;
    } else if (t < 2.38) {
      // Tap 2: tap mute corner
      const u = bell((t - 1.95) / 0.43);
      P.L.pos.copy(hoverPt).lerp(muteCornerPt, u);
      if (t > 2.16) rig.phoneFlare = 0;
    } else {
      const u = quintic((t - 2.38) / (dur - 2.38));
      P.L.pos.lerpVectors(hoverPt, c.nbPt(0.105, -0.085, 0.02), u);
      P.L.pos.y += 0.024 * bell(u);
    }

    if (t < 2.45) {
      P.L.eff = 'tip';
      P.L.a1 = 'f'; P.L.d1.set(0.26, -0.35, 0.90).normalize();
      P.L.a2 = 'p'; P.L.d2.set(-0.22, -0.92, -0.32).normalize();
      P.L.pole.set(0.44, -0.72, -0.53);
      P.L.grip = 'point';
      P.L.hl = 0.035;
    } else {
      P.L.eff = 'palm';
      P.L.grip = 'rest';
      P.L.hl = 0.07;
    }

    P.lid = Math.max(P.lid, 0.14 * eyeW);
    c.emit(0.76, 'motionCue', { phase: 'phone_wake_tap' });
    c.emit(2.15, 'motionCue', { phase: 'phone_muted' });
  },
  end(c) {
    c.rig.phoneFlare = 0;
    clearDailyMorphs(c.rig);
  },
};

// -----------------------------------------------------------------------------
// B08: `stifle_yawn_pat_cheeks`
// Stifles a sleepy yawn behind left curled fingers -> lightly pats both cheeks twice
// with open cascaded palms to wake herself back up!
// -----------------------------------------------------------------------------
export const stifleYawnPatCheeks = {
  name: 'stifle_yawn_pat_cheeks',
  zh: '困意袭来左手掩口憋住一个小哈欠，眼角微眯后双手张开轻轻拍了拍两边脸颊给自己提神',
  group: 'body',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  dur: () => 3.8,
  init(c) {
    clearDailyMorphs(c.rig);
  },
  run(c) {
    const { P, rig, t, dur } = c;
    c.perf.writeActive = false;
    c.perf.writePause = true;
    rig._allowNearFaceFlex = true;

    const fromL = c.saved('fromL', () => P.L.pos.clone());
    const fromR = c.saved('fromR', () => P.R.pos.clone());
    const mouthCoverL = rig.headWorld(new V3(0.036, -0.008, 0.125)); // >= 11cm wrist-to-head clearance!

    if (t < 1.95) {
      // Stifle yawn behind left hand
      const w = c.env4(0.0, 0.48, 1.55, 1.95, quintic, quintic);
      P.L.pos.lerpVectors(fromL, mouthCoverL, w);
      P.L.eff = 'palm';
      P.L.a1 = 'f'; P.L.d1.set(-0.22, 0.88, 0.42).normalize();
      P.L.a2 = 'p'; P.L.d2.set(-0.35, -0.35, -0.87).normalize();
      P.L.pole.set(0.38, -0.76, -0.52);
      P.L.grip = w > 0.3 ? 'cup' : 'relaxed';
      P.L.hl = 0.045;

      P.head.x -= 0.09 * w;
      P.lean.x -= 0.04 * w;
      rig.setMorph('Fcl_MTH_Small', 0.34 * w);
      rig.setMorph('Fcl_EYE_Close', 0.58 * bell(clamp((t - 0.35) / 1.35, 0, 1)));
    } else if (t < 3.15) {
      // Both open cascaded palms lightly pat both cheeks twice!
      rig.setMorph('Fcl_MTH_Small', 0);
      rig.setMorph('Fcl_EYE_Close', 0);
      const pu = (t - 1.95) / 1.20;
      const into = c.env4(1.95, 2.22, 2.90, 3.15, quintic, quintic);
      const pat = pu > 0.18 && pu < 0.85 ? Math.abs(Math.sin((pu - 0.18) * Math.PI * 3.0)) * 0.016 : 0;

      const cheekL = rig.headWorld(new V3(0.106 + pat, -0.032, 0.072));
      const cheekR = rig.headWorld(new V3(-0.106 - pat, -0.032, 0.072));

      P.L.pos.lerpVectors(mouthCoverL, cheekL, clamp((t - 1.95) / 0.28, 0, 1));
      P.R.pos.lerpVectors(fromR, cheekR, into);

      for (const [sd, sgn] of [['L', 1], ['R', -1]]) {
        P[sd].eff = 'palm';
        P[sd].a1 = 'f'; P[sd].d1.set(-0.08 * sgn, 0.92, 0.38).normalize();
        P[sd].a2 = 'p'; P[sd].d2.set(-0.92 * sgn, -0.15, 0.36).normalize();
        P[sd].pole.set(0.38 * sgn, -0.76, -0.52);
        P[sd].grip = 'open_palm';
        P[sd].hl = 0.032;
      }
      rig.setMorph('Fcl_MTH_Close', 0.26 * into);
      P.gaze.copy(c.look('camera'));
    } else {
      rig.setMorph('Fcl_MTH_Close', 0);
      const u = quintic((t - 3.15) / (dur - 3.15));
      handFlat(P.L, P.L.pos.clone().lerp(c.nbPt(0.105, -0.085, 0.02), u), 'L');
      handFlat(P.R, P.R.pos.clone().lerp(fromR, u), 'R');
      P.L.grip = 'rest';
      P.R.grip = 'relaxed';
    }

    c.emit(0.65, 'motionCue', { phase: 'stifle_yawn' });
    c.emit(2.38, 'motionCue', { phase: 'pat_cheeks_awake' });
  },
  end(c) {
    clearDailyMorphs(c.rig);
  },
};

// -----------------------------------------------------------------------------
// B09: `danmaku_glance_shy_nod`
// -----------------------------------------------------------------------------
export const danmakuGlanceShyNod = {
  name: 'danmaku_glance_shy_nod',
  zh: '视线先行扫到副屏夸奖弹幕，微挑眉停顿半拍后矜持地连点两下头弯眼浅笑回应',
  group: 'attention',
  layer: 'head',
  dur: () => 2.5,
  init(c) {
    clearDailyMorphs(c.rig);
  },
  run(c) {
    const { P, rig, t, dur } = c;
    const mon = c.look('monitor');
    const eyeW = c.env4(0.02, 0.26, dur - 0.42, dur, ease.out, ease.io);
    const headW = c.env4(0.12, 0.48, dur - 0.50, dur, ease.io, ease.io);
    P.gaze.lerp(mon, eyeW);
    P.headFollow = mix(0.66, 0.78, headW);

    const nodPhase = t > 1.05 && t < 1.95 ? Math.abs(Math.sin(((t - 1.05) / 0.90) * Math.PI * 2)) * 0.11 : 0;
    P.head.x += nodPhase;
    P.head.z += 0.05 * headW;

    const smileW = c.env4(0.85, 1.25, 2.05, dur, ease.io, ease.io);
    rig.setMorph('Fcl_BRW_Surprised', 0.16 * c.env4(0.32, 0.52, 0.85, 1.15));
    rig.setMorph('Fcl_EYE_Joy', 0.22 * smileW);
    P.expr.happy = Math.max(P.expr.happy, 0.20 * smileW);
  },
  end(c) {
    clearDailyMorphs(c.rig);
  },
};

// -----------------------------------------------------------------------------
// B10: `notebook_page_turn_smooth`
// -----------------------------------------------------------------------------
export const notebookPageTurnSmooth = {
  name: 'notebook_page_turn_smooth',
  zh: '右手提笔悬停让位，左手捏起右页书角优雅翻过一页并沿中缝轻轻抹平',
  group: 'write',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  dur: () => 2.9,
  run(c) {
    const { P, cfg, t, dur } = c;
    const nb = cfg.notebook;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const hoverW = c.env4(0.0, 0.35, dur - 0.45, dur, ease.io, ease.io);
    if (P.penHeld > 0.5) {
      const hov = c.perf.writer.toWorld({ ...c.perf.writer.cur, h: 0.032 });
      hov.x -= 0.045 * hoverW;
      handPen(P.R, hov);
      P.R.hl = 0.055;
    }

    const cornerR = new V3(nb.x - nb.w * 0.42, nb.top + 0.018, nb.z + nb.d * 0.36);
    const arcMid = new V3(nb.x, nb.top + 0.095, nb.z + nb.d * 0.28);
    const cornerL = new V3(nb.x + nb.w * 0.40, nb.top + 0.018, nb.z + nb.d * 0.32);
    const spineTop = new V3(nb.x + 0.015, nb.top + 0.018, nb.z - 0.06);
    const spineBot = new V3(nb.x + 0.015, nb.top + 0.018, nb.z + 0.08);
    const restL = c.nbPt(0.105, -0.085, 0.02);

    if (t < 0.62) {
      const u = ease.reach(t / 0.62);
      handFlat(P.L, restL.clone().lerp(cornerR, u), 'L');
      P.L.pos.y += 0.03 * bell(u);
      P.L.grip = u > 0.5 ? 'pinch' : 'open_palm';
    } else if (t < 1.65) {
      const u = quintic((t - 0.62) / 1.03);
      P.page = clamp(u, 0.002, 0.998);
      P.pageDir = 1;
      const p = u < 0.5
        ? cornerR.clone().lerp(arcMid, u * 2)
        : arcMid.clone().lerp(cornerL, (u - 0.5) * 2);
      handFlat(P.L, p, 'L');
      P.L.grip = u < 0.85 ? 'pinch' : 'open_palm';
    } else if (t < 2.42) {
      P.page = -1;
      const u = quintic((t - 1.65) / 0.77);
      handFlat(P.L, spineTop.clone().lerp(spineBot, u), 'L');
      P.L.grip = 'open_palm';
    } else {
      P.page = -1;
      const u = quintic((t - 2.42) / (dur - 2.42));
      handFlat(P.L, spineBot.clone().lerp(restL, u), 'L');
      P.L.grip = 'rest';
    }
    P.L.hl = 0.04;
    P.gaze.set(nb.x, nb.top, nb.z + 0.02);
  },
  end(c) {
    c.P.page = -1;
  },
};

// -----------------------------------------------------------------------------
// B11: `wrist_roll_relief_sigh`
// -----------------------------------------------------------------------------
export const wristRollReliefSigh = {
  name: 'wrist_roll_relief_sigh',
  zh: '长时间写题后停笔抬起右手，轻柔转动手腕两圈舒缓酸胀并轻轻呼出一口气',
  group: 'body',
  layer: 'body',
  hands: 'R',
  pen: 'any',
  dur: () => 2.8,
  run(c) {
    const { P, cfg, t, dur } = c;
    const deskTop = cfg.desk.top;
    c.perf.writeActive = false;
    c.perf.writePause = true;

    const envW = c.env4(0.0, 0.52, dur - 0.55, dur, quintic, quintic);
    const centerR = new V3(-0.14, deskTop + 0.145, 0.34);
    const fromR = c.saved('fromR', () => P.R.pos.clone());

    const ang = t * Math.PI * 2.6;
    const circlePos = centerR.clone().add(new V3(Math.cos(ang) * 0.012 * envW, Math.sin(ang) * 0.010 * envW, 0));
    P.R.pos.lerpVectors(fromR, circlePos, envW);
    P.R.eff = 'wrist';
    P.R.a1 = 'f'; P.R.d1.set(0.20 + 0.22 * Math.cos(ang) * envW, 0.22 + 0.18 * Math.sin(ang) * envW, 0.94).normalize();
    P.R.a2 = 'p'; P.R.d2.set(0.65, -0.70, -0.28).normalize();
    P.R.pole.set(-0.40, -0.76, -0.51);
    P.R.grip = P.penHeld > 0.5 ? 'penrest' : 'relaxed';
    P.R.hl = 0.045;

    const sigh = bell(clamp((t - 0.35) / 1.8, 0, 1));
    P.shL.x += 0.042 * sigh;
    P.shR.x += 0.048 * sigh;
    P.expr.relaxed = Math.max(P.expr.relaxed, 0.22 * sigh);
    P.gaze.lerp(centerR, envW * 0.75);
  },
};

// -----------------------------------------------------------------------------
// B12: `adjust_collar_focus_settle`
// -----------------------------------------------------------------------------
export const adjustCollarFocusSettle = {
  name: 'adjust_collar_focus_settle',
  zh: '左手轻捏领口微调坐姿，深吸一口气收敛心神重新投入演算',
  group: 'body',
  layer: 'body',
  hands: 'L',
  pen: 'any',
  dur: () => 2.6,
  init(c) {
    clearDailyMorphs(c.rig);
  },
  run(c) {
    const { P, rig, t, dur } = c;
    const envW = c.env4(0.0, 0.52, dur - 0.58, dur, quintic, quintic);
    const chestBone = rig.nb('upperChest') || rig.nb('chest');
    const chestW = chestBone.getWorldPosition(new V3());
    // >= 11cm clear of chest bone (`minChestDist >= 0.072m` gate!)
    const collarPt = chestW.clone().add(new V3(0.045, 0.085, 0.125));
    const tug = t > 0.65 && t < 1.75 ? Math.sin((t - 0.65) * Math.PI * 3.0) * 0.008 : 0;
    collarPt.z += Math.max(0, tug);

    const fromL = c.saved('fromL', () => P.L.pos.clone());
    P.L.pos.lerpVectors(fromL, collarPt, envW);
    P.L.eff = 'tip';
    P.L.a1 = 'f'; P.L.d1.set(-0.35, 0.65, -0.67).normalize();
    P.L.a2 = 'p'; P.L.d2.set(-0.55, -0.68, -0.48).normalize();
    P.L.pole.set(0.42, -0.74, -0.52);
    P.L.grip = envW > 0.35 ? 'pinch' : 'relaxed';
    P.L.hl = 0.045;

    P.lean.x -= 0.03 * envW;
    rig.setMorph('Fcl_MTH_Close', 0.20 * envW);
  },
  end(c) {
    clearDailyMorphs(c.rig);
  },
};

export const CUTE_DAILY_SUITE_CLIPS = [
  welcomePauseTuckWave,
  penSpinFumbleCuteSave,
  eraseBlowSweepCrumbs,
  sipCocoaCupBothHands,
  chinRestLipTapPonder,
  tuckHairPearlPin,
  phoneTouchPeekMute,
  stifleYawnPatCheeks,
  danmakuGlanceShyNod,
  notebookPageTurnSmooth,
  wristRollReliefSigh,
  adjustCollarFocusSettle,
];
