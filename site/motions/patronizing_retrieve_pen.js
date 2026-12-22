import * as THREE from 'three';
import { HOLDER_H, PEN_L, ensurePenHolderProp } from '../fixtures/pen-holder-prop.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export default {
  name: 'patronizing_retrieve_pen',
  zh: '托腮伸手从容接过旧笔，左手扶正笔筒后朝镜头轻拍两下安抚，右手以自然斜角将笔送入筒口顺重力滑落',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 4.2,
  init(c) {
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    c.P.penHeld = 0;
    c.rig._allowCupSupination = false;
    const prop = ensurePenHolderProp(c.rig, c.cfg);
    if (prop.state !== 'tipped_scattered') {
      prop.commitTippedScattered({ spillHeroOffscreen: true });
    }
  },
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const top = cfg.desk.top;
    const edgeZ = cfg.desk.front - cfg.desk.depth + 0.13;
    const prop = ensurePenHolderProp(rig, cfg);
    const restTilt = prop.restTiltAngle();

    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    P.penHeld = 0;
    P.blink = false;
    P.still = 0.82;
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.82;
    rig._allowCupSupination = t < 1.0 ? 92 : false;

    const smileW = c.env4(0.32, 0.88, dur - 0.45, dur, ease.io, ease.io);
    rig.setMorph('Momo_MTH_DetachedSmile_L', 0.28 * smileW);
    rig.setMorph('Momo_MTH_DetachedSmile_R', 0.22 * smileW);
    rig.setMorph('Momo_EYELID_Aloof_L', 0.24 * smileW);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.24 * smileW);

    const lReachCupW = c.w(0, 1.04, ease.io);
    const uprightW = c.w(0.90, 1.24, ease.io);
    const patEnv = c.env4(1.22, 1.48, 1.94, 2.28, ease.io, ease.io);
    const lSettleW = c.w(2.12, 2.60, ease.io);

    const offX = -0.095 * uprightW;
    const offZ = -0.095 * uprightW;
    if (uprightW < 0.999) {
      prop.updateSpillAnimation({
        tiltRad: restTilt * (1 - uprightW),
        slideDist: 0.012 * (1 - uprightW),
        elapsedAfterSpill: 2.5,
        spillHeroOffscreen: true,
        baseOffsetX: offX,
        baseOffsetZ: offZ,
      });
    } else {
      prop.placeHolderUpright(offX, offZ);
      prop.state = 'upright';
    }

    const turn = c.env4(1.96, 2.56, 3.04, 3.68, ease.io, ease.io);
    const rDeskW = c.w(3.08, 3.96, ease.io);

    P.hip.set(
      0.014 * (1 - lReachCupW) + 0.052 * turn,
      -0.008 * turn,
      0.024 * (1 - rDeskW * 0.5) + 0.022 * turn,
    );
    P.lean.set(
      0.27 - 0.11 * rDeskW + 0.12 * turn + 0.03 * patEnv,
      -0.02 * (1 - lReachCupW) + 0.34 * turn,
      -0.05 * (1 - lReachCupW),
    );
    P.shR.y = 0.20 * turn;
    P.head.set(
      0.03 * (1 - rDeskW) + 0.03 * rDeskW,
      -0.12 * turn,
      -0.085 * (1 - lReachCupW) + 0.095 * patEnv,
    );

    // 接在哪个姿势后面都行：要笔时左手撑着桌，递得快时还托着腮。两只手都从当时的位置出发
    const from = c.saved('from', () => {
      const at = (side) => {
        const q = rig.nb(side === 'L' ? 'leftHand' : 'rightHand').getWorldQuaternion(new Q());
        return { pos: rig.effectorWorld(side, side === 'L' ? 'wrist' : 'palm'), f: new V3(side === 'L' ? 1 : -1, 0, 0).applyQuaternion(q), p: new V3(0, -1, 0).applyQuaternion(q) };
      };
      return { L: at('L'), R: at('R') };
    });
    const leave = c.w(0, 0.26, ease.io);
    const cupTouchL = new V3(prop.basePos.x + offX + 0.034, top + HOLDER_H * 0.58, prop.basePos.z + offZ - 0.015);
    const patTap = (t >= 1.44 && t <= 1.96)
      ? Math.pow(Math.max(0, Math.sin(((t - 1.44) / 0.52) * Math.PI * 2)), 1.2) * 0.024
      : 0;
    const patPtL = new V3(0.068, top + 0.212 - patTap, 0.375 + patTap * 0.35);
    const lNotebookRest = c.nbPt(0.125, -0.085, 0.022);

    const L = P.L;
    L.eff = lSettleW > 0.55 ? 'palm' : 'wrist';
    L.a1 = 'f'; L.a2 = 'p';
    L.pos.copy(from.L.pos)
      .lerp(cupTouchL, lReachCupW)
      .lerp(lNotebookRest, lSettleW)
      .lerp(patPtL, patEnv);
    L.d1.copy(from.L.f)
      .lerp(new V3(0.32, -0.08, 0.94).normalize(), lReachCupW)
      .lerp(new V3(-0.22, -0.06, 0.97).normalize(), lSettleW)
      .lerp(new V3(-0.08, 0.22 - patTap * 3.0, 0.97).normalize(), patEnv).normalize();
    L.d2.copy(from.L.p)
      .lerp(new V3(-0.88, -0.25, 0.40).normalize(), lReachCupW)
      .lerp(new V3(0, -1, 0), lSettleW)
      .lerp(new V3(-0.14, -0.93, 0.34).normalize(), patEnv).normalize();
    L.pole.copy(new V3(0.46, -0.74, -0.50));
    L.grip = patEnv > 0.35 ? 'open_palm' : (lSettleW > 0.5 ? 'rest' : 'relaxed');
    L.fingers = null;
    L.hl = 0.032;

    const diagDown = new V3(0.56, -0.75, 0.35).normalize();
    const gripUpOff = 0.032;
    const tipToPinch = PEN_L * 0.5 + gripUpOff;
    const cupMouth = new V3(prop.basePos.x + offX - 0.004, top + HOLDER_H + 0.014, prop.basePos.z + offZ - 0.004);
    const releasePinch = cupMouth.clone().addScaledVector(diagDown, -tipToPinch);
    const approachApex = releasePinch.clone().add(new V3(-0.035, 0.048, -0.025));

    const cushion = c.env4(0.12, 0.28, 0.36, 0.56, ease.out, ease.io);
    const reachR = new V3(-0.058, top + 0.116 - 0.014 * cushion, 0.415);
    const poiseR = new V3(-0.082, top + 0.130, 0.285);
    const rDesk = new V3(-0.135, top + 0.032, edgeZ + 0.055);

    const pinchW = c.w(0.26, 0.58, ease.io);
    const poiseW = c.w(0.52, 1.20, ease.io);
    const liftW = c.w(1.96, 2.58, ease.io);
    const dipW = c.w(2.58, 2.92, ease.io);

    const R = P.R;
    R.eff = (pinchW > 0.42 && rDeskW < 0.45) ? 'volumeGrip' : 'palm';
    R.a1 = 'f'; R.a2 = 'p';
    R.pos.copy(from.R.pos).lerp(reachR, leave)
      .lerp(poiseR, poiseW)
      .lerp(approachApex, liftW)
      .lerp(releasePinch, dipW)
      .lerp(rDesk, rDeskW);
    R.pos.y += 0.032 * Math.sin(Math.PI * liftW) + 0.048 * Math.sin(Math.PI * rDeskW);

    const waitD1 = new V3(0.10, 0.12, 0.988).normalize();
    const waitD2 = new V3(0.06, 0.98, -0.18).normalize();
    const holdD1 = new V3(0.38 + 0.18 * turn, -0.18, 0.90 - 0.10 * turn).normalize();
    const holdD2 = new V3(0.76, -0.56, -0.32).normalize();
    const restD1 = new V3(0.22, -0.06, 0.97).normalize();
    const restD2 = new V3(0, -1, 0);

    const gripRotW = c.w(0.34, 1.02, ease.io);
    R.d1.copy(from.R.f).lerp(waitD1, leave).lerp(holdD1, gripRotW).lerp(restD1, rDeskW).normalize();
    R.d2.copy(from.R.p).lerp(waitD2, leave).lerp(holdD2, gripRotW).lerp(restD2, rDeskW).normalize();
    R.pole.set(-0.32, -0.84, -0.44)
      .lerp(new V3(-0.62, -0.82, -0.46), gripRotW)
      .lerp(new V3(-0.46, -0.72, -0.52), rDeskW);
    R.grip = pinchW < 0.35 ? 'demand_palm' : (t >= 2.92 ? 'relaxed' : 'pinch');
    R.fingers = null;
    R.hl = 0.030;

    const hero = prop.pens[0];
    if (t < 0.08) {
      hero.mesh.visible = false;
    } else if (t < 2.92) {
      hero.mesh.visible = true;
      hero.inHolder = false;
      hero.offscreen = false;
      prop.heroOffscreen = false;
      const dropK = clamp((t - 0.08) / 0.20, 0, 1);
      const handWorld = rig.effectorWorld('R', pinchW > 0.42 ? 'volumeGrip' : 'palm');
      if (dropK < 1) {
        const flyPos = handWorld.clone().add(new V3(0, 0.068 * (1 - dropK), 0.030 * (1 - dropK)));
        prop.setPenHeldByHand(0, flyPos, diagDown, gripUpOff * dropK);
      } else {
        prop.setPenHeldByHand(0, handWorld, diagDown, gripUpOff);
      }
    } else if (t < 3.10) {
      const slideK = ease.in(clamp((t - 2.92) / 0.18, 0, 1));
      const slot = prop.slotInsideTransform(0);
      const relCenter = releasePinch.clone().addScaledVector(diagDown, gripUpOff);
      const relQuat = new Q().setFromUnitVectors(new V3(0, 1, 0), diagDown.clone().negate());
      hero.mesh.visible = true;
      hero.mesh.position.lerpVectors(relCenter, slot.pos, slideK);
      hero.mesh.quaternion.slerpQuaternions(relQuat, slot.quat, slideK);
      hero.mesh.updateMatrixWorld(true);
    } else {
      prop.placePenInSlot(0);
    }

    c.emit(0.36, 'motionCue', { phase: 'patronizing_pinch_retrieve' });
    c.emit(1.16, 'motionCue', { phase: 'holder_uprighted' });
    c.emit(1.48, 'motionCue', { phase: 'patronizing_good_pet_tap' });
    c.emit(1.48, 'foley', { sfx: 'pat' });
    c.emit(3.08, 'motionCue', { phase: 'pen_inserted', index: 0, patronizing: true });
    c.emit(3.08, 'foley', { sfx: 'pen_insert_cup' });
  },
  end(c) {
    c.rig._allowCupSupination = false;
    c.rig.setMorph('Momo_MTH_DetachedSmile_L', 0);
    c.rig.setMorph('Momo_MTH_DetachedSmile_R', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_L', 0);
    c.rig.setMorph('Momo_EYELID_Aloof_R', 0);
    c.P.L.fingers = null;
    c.P.R.fingers = null;
    const prop = c.rig._sharedPenHolderProp;
    if (prop) {
      prop.placeHolderUpright(-0.095, -0.095);
      prop.state = 'upright';
      prop.placePenInSlot(0);
    }
    c.perf.penInHand = false;
  },
};
