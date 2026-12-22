import * as THREE from 'three';
import { HOLDER_H, PEN_L, ensurePenHolderProp } from '../fixtures/pen-holder-prop.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export default {
  name: 'reconnect_cold_snatch_insert',
  zh: '重连后冷脸接住递回旧笔一把攥紧，左手扶正笔筒，右手以自然斜角将笔送入筒口顺重力滑落，双手回桌冷盯',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 3.6,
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
    const { P, rig, cfg, t } = c;
    const top = cfg.desk.top;
    const edgeZ = cfg.desk.front - cfg.desk.depth + 0.13;
    const prop = ensurePenHolderProp(rig, cfg);
    const restTilt = prop.restTiltAngle();

    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    P.penHeld = 0;
    P.blink = false;
    P.still = 0.84;
    P.gaze.copy(c.look('camera'));
    P.headFollow = 0.82;
    P.expr.happy = 0;
    rig._allowCupSupination = t < 1.0 ? 92 : false;
    rig.setMorph('Momo_EYELID_Aloof_L', 0.28);
    rig.setMorph('Momo_EYELID_Aloof_R', 0.28);

    const lReachCupW = c.w(0, 1.04, ease.io);
    const uprightW = c.w(0.92, 1.30, ease.io);
    const lReleaseW = c.w(1.30, 1.80, ease.io);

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

    const turn = c.env4(1.10, 1.80, 2.38, 3.05, ease.io, ease.io);
    const rDeskW = c.w(2.45, 3.38, ease.io);

    P.hip.set(
      0.014 * (1 - lReachCupW) + 0.052 * turn,
      -0.008 * turn,
      0.024 * (1 - rDeskW * 0.5) + 0.022 * turn,
    );
    P.lean.set(
      0.27 - 0.11 * rDeskW + 0.12 * turn,
      -0.02 * (1 - lReachCupW) + 0.34 * turn,
      -0.05 * (1 - lReachCupW),
    );
    P.shR.y = 0.20 * turn;
    P.head.set(
      0.03 * (1 - rDeskW) + 0.04 * rDeskW,
      -0.12 * turn,
      -0.085 * (1 - lReachCupW),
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
    const lNotebookRest = c.nbPt(0.125, -0.085, 0.022);

    const L = P.L;
    L.eff = lReleaseW > 0.55 ? 'palm' : 'wrist';
    L.a1 = 'f'; L.a2 = 'p';
    L.pos.copy(from.L.pos).lerp(cupTouchL, lReachCupW).lerp(lNotebookRest, lReleaseW);
    if (lReleaseW > 0.01 && lReleaseW < 0.99) L.pos.y += 0.024 * Math.sin(Math.PI * lReleaseW);
    L.d1.copy(from.L.f)
      .lerp(new V3(0.32, -0.08, 0.94).normalize(), lReachCupW)
      .lerp(new V3(-0.22, -0.06, 0.97).normalize(), lReleaseW).normalize();
    L.d2.copy(from.L.p)
      .lerp(new V3(-0.88, -0.25, 0.40).normalize(), lReachCupW)
      .lerp(new V3(0, -1, 0), lReleaseW).normalize();
    L.pole.copy(new V3(0.46, -0.72, -0.52));
    L.grip = lReleaseW > 0.5 ? 'rest' : 'relaxed';
    L.fingers = null;
    L.hl = 0.034;

    const diagDown = new V3(0.56, -0.75, 0.35).normalize();
    const gripUpOff = 0.032;
    const tipToPinch = PEN_L * 0.5 + gripUpOff;
    const cupMouth = new V3(prop.basePos.x + offX - 0.004, top + HOLDER_H + 0.014, prop.basePos.z + offZ - 0.004);
    const releasePinch = cupMouth.clone().addScaledVector(diagDown, -tipToPinch);
    const approachApex = releasePinch.clone().add(new V3(-0.035, 0.048, -0.025));

    const cushion = c.env4(0.10, 0.24, 0.30, 0.48, ease.out, ease.io);
    const reachR = new V3(-0.058, top + 0.116 - 0.016 * cushion, 0.415);
    const snatchHoldR = new V3(-0.068, top + 0.138, 0.295);
    const rDesk = new V3(-0.135, top + 0.032, edgeZ + 0.055);

    const snatchW = c.w(0.22, 0.50, ease.out);
    const drawInW = c.w(0.45, 1.02, ease.io);
    const liftW = c.w(1.12, 1.86, ease.io);
    const dipW = c.w(1.86, 2.24, ease.io);

    const R = P.R;
    R.eff = (snatchW > 0.42 && rDeskW < 0.45) ? 'volumeGrip' : 'palm';
    R.a1 = 'f'; R.a2 = 'p';
    R.pos.copy(from.R.pos).lerp(reachR, leave)
      .lerp(snatchHoldR, drawInW)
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

    const gripRotW = c.w(0.28, 0.88, ease.io);
    R.d1.copy(from.R.f).lerp(waitD1, leave).lerp(holdD1, gripRotW).lerp(restD1, rDeskW).normalize();
    R.d2.copy(from.R.p).lerp(waitD2, leave).lerp(holdD2, gripRotW).lerp(restD2, rDeskW).normalize();
    R.pole.set(-0.32, -0.84, -0.44)
      .lerp(new V3(-0.62, -0.82, -0.46), gripRotW)
      .lerp(new V3(-0.46, -0.72, -0.52), rDeskW);
    R.grip = snatchW < 0.35 ? 'demand_palm' : (t >= 2.24 ? 'relaxed' : 'pinch');
    R.fingers = null;
    R.hl = 0.028;

    const hero = prop.pens[0];
    if (t < 0.06) {
      hero.mesh.visible = false;
    } else if (t < 2.24) {
      hero.mesh.visible = true;
      hero.inHolder = false;
      hero.offscreen = false;
      prop.heroOffscreen = false;
      const dropK = clamp((t - 0.06) / 0.18, 0, 1);
      const handWorld = rig.effectorWorld('R', snatchW > 0.42 ? 'volumeGrip' : 'palm');
      if (dropK < 1) {
        const flyPos = handWorld.clone().add(new V3(0, 0.070 * (1 - dropK), 0.032 * (1 - dropK)));
        prop.setPenHeldByHand(0, flyPos, diagDown, gripUpOff * dropK);
      } else {
        prop.setPenHeldByHand(0, handWorld, diagDown, gripUpOff);
      }
    } else if (t < 2.42) {
      const slideK = ease.in(clamp((t - 2.24) / 0.18, 0, 1));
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

    c.emit(0.30, 'motionCue', { phase: 'cold_snatch' });
    c.emit(1.26, 'motionCue', { phase: 'holder_uprighted' });
    c.emit(2.38, 'motionCue', { phase: 'pen_inserted', index: 0 });
    c.emit(2.38, 'foley', { sfx: 'pen_insert_cup' });
  },
  end(c) {
    c.rig._allowCupSupination = false;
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
