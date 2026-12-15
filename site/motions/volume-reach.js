// Wu's desktop volume prototype. The preview supplies the slider's screen-space target.
import { Vector3 } from 'three';
import { handHang } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const touch = 2.18;
const dragStart = 2.43;
const dragEnd = 3.42;
const lift = dragEnd + 0.16;
const duration = lift + 1.42;

function volumeSliderPoint(desk, value) {
  return new Vector3(desk.x - 0.39 + 0.15 * value, desk.top + 0.055, desk.front - 0.30);
}

export default {
  name: 'volume_reach',
  zh: '退椅撑桌起身探出，左手撑桌，右手捏住滑块拉高音量，再坐回去',
  group: 'body',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  dur: () => duration,
  run(c) {
    const { P, rig } = c;
    rig._allowWideSeatedArm = true;
    const t = c.u * duration;
    const fade = (start, end) => ease.sine((t - start) / (end - start));
    const sit = fade(lift + 0.77, duration);
    const stand=fade(.55,1.38)*(1-sit);
    const scoot=fade(.05,.50)*(1-fade(duration-.38,duration));
    c.env.setChairOffset?.(0,0,-.115*scoot,0);
    const seatFold = Math.sin(Math.PI * sit);
    const brace = fade(1.03, 1.64) * (1 - fade(lift + 0.55, lift + 0.83));
    const risingLoad = fade(0, 0.33) * (1 - fade(0.32, 0.83));
    const pushLoad = fade(lift + 0.10, lift + 0.31) * (1 - fade(lift + 0.48, lift + 0.68));
    const load = Math.max(risingLoad, pushLoad);
    const lean = fade(1, 1.9) * (1 - fade(lift + 0.24, lift + 0.85));
    const reach = fade(1.48, touch) * (1 - fade(lift, lift + 0.55));
    const grip = fade(touch, dragStart) * (1 - fade(dragEnd, lift + 0.06));
    const value = fade(dragStart, dragEnd);
    const { desk } = c.cfg;
    c.env.showVolumeSlider?.(value);
    const target = c.env.volumeTarget?.(desk.front - 0.30) ?? volumeSliderPoint(desk, value);

    // Correct the aim from the previous solved pinch, as Wu does against its player control.
    const handCorrection = c.saved('handCorrection', () => new Vector3());
    if (reach > 0.92) {
      const bone = (name) => rig.nb('right' + name).getWorldPosition(new Vector3());
      const index = bone('IndexDistal');
      const thumb = bone('ThumbDistal');
      index.addScaledVector(index.clone().sub(bone('IndexIntermediate')), 0.48);
      thumb.addScaledVector(thumb.clone().sub(bone('ThumbProximal')), 0.42);
      const pinch = index.lerp(thumb, 0.5);
      const aim = c.env.volumeTarget?.(pinch.z) ?? target;
      handCorrection.addScaledVector(aim.clone().sub(pinch), 0.22);
      handCorrection.clampLength(0, 0.075);
    } else handCorrection.multiplyScalar(0.7);
    target.add(handCorrection);
    target.y = Math.max(desk.top + 0.026, target.y);

    const poseWeight = fade(0, 0.38) * (1 - fade(lift + 0.96, duration));
    const pitch = (0.12 + 0.08 * stand + 0.18 * load + 0.19 * seatFold) * (1 - lean) + 1.05 * lean;
    P.hip.set(0, 0.19 * stand - 0.08 * lean, -.045*lean-.035*seatFold-.088*scoot*(1-stand));
    P.lean.lerp(new Vector3(pitch, -0.15 * lean, 0.44 * lean), poseWeight);
    P.head.set(0.03 * lean, 0, 0.05 * lean);
    P.shL.set((-0.04 * stand - 0.07 * lean + 0.045 * load * brace) * poseWeight, (0.13 + 0.09 * load) * poseWeight);
    P.shR.set(-0.12 * lean, 0.37 * reach);
    P.gaze.lerp(lean > 0.30 ? target : c.look('camera'), poseWeight);
    P.headFollow += (0.52 - P.headFollow) * poseWeight;
    P.still = 0.45 * poseWeight;
    P.noise *= 1 - poseWeight;
    Object.assign(P.hl, { body: 0.03, head: 0.04, gazeHead: 0.05, pole: 0.05 });

    const armHeight = 0.84 + 0.11 * stand;
    const rest = poseWeight < 1 ? {
      L: { ...P.L, pos: rig.wristFor('L', P.L), d1: P.L.d1.clone(), d2: P.L.d2.clone(), pole: P.L.pole.clone() },
      R: { ...P.R, pos: rig.wristFor('R', P.R), d1: P.R.d1.clone(), d2: P.R.d2.clone(), pole: P.R.pole.clone() },
    } : null;
    P.L.grip2 = P.R.grip2 = null;
    const support = P.L;
    handHang(support, 'L', new Vector3(0.21, armHeight, -0.09));
    if (brace > 0) {
      support.pos.lerp(new Vector3(0.23, desk.top + 0.15, 0.17), ease.io(brace * 1.7));
      support.pos.lerp(new Vector3(0.22, desk.top + 0.034, 0.31), ease.io((brace - 0.62) / 0.38));
      support.d1.lerp(new Vector3(0.10, -0.05, 1), brace).normalize();
      support.d2.lerp(new Vector3(0, -1, 0), brace).normalize();
      support.pole.lerp(new Vector3(0.74, -0.36, -0.48), brace);
      if (brace > 0.72) support.eff = 'palm';
      support.grip2 = 'flat';
      support.gmix = brace;
    }
    support.hl = 0.030;

    const hand = P.R;
    handHang(hand, 'R', new Vector3(-0.21, armHeight, -0.09));
    if (reach > 0) {
      hand.pos.lerp(new Vector3(-0.27, desk.top + 0.18, 0.11), ease.io(reach / 0.30));
      hand.pos.lerp(new Vector3(-0.33, desk.top + 0.19, 0.41), ease.io((reach - 0.26) / 0.44));
      hand.pos.lerp(target, ease.io((reach - 0.64) / 0.36));
      const turn = ease.io((reach - 0.45) / 0.53);
      hand.d1.lerp(new Vector3(-0.46, -0.64, 0.62), turn).normalize();
      hand.d2.lerp(new Vector3(-0.16, -0.63, -0.77), turn).normalize();
      hand.pole.lerp(new Vector3(-0.72, -0.40, -0.12), reach);
      if (turn > 0.65) hand.eff = 'volumeGrip';
      hand.grip2 = 'pinch';
      hand.gmix = grip;
    }
    hand.hl = 0.036;

    if (rest) {
      for (const side of ['L', 'R']) {
        const h = P[side], base = rest[side];
        h.pos.lerp(base.pos, 1 - poseWeight);
        h.pos.y += 0.12 * Math.sin(Math.PI * poseWeight);
        h.d1.lerp(base.d1, 1 - poseWeight).normalize();
        h.d2.lerp(base.d2, 1 - poseWeight).normalize();
        h.pole.lerp(base.pole, 1 - poseWeight);
        h.grip2 = base.grip;
        h.gmix = 1 - poseWeight;
      }
    }

    const press=Math.max(fade(.05,.41)*(1-fade(1.14,1.58)),fade(4.10,4.43)*(1-fade(4.68,4.99)));
    for(const [arm,s] of [[P.L,1],[P.R,-1]]){
      if(!press)break;
      arm.pos.lerp(new Vector3(.19*s,desk.top+.018,desk.front-desk.depth+.04),press);
      arm.d1.lerp(new Vector3(0,-.06,1),press).normalize();
      arm.d2.lerp(new Vector3(0,-1,0),press).normalize();
      if(press>.42){arm.eff='palm';arm.grip='desk_brace';arm.grip2=null;}
    }
    P.lean.x+=.26*press;
    const timeScale = c.dur / duration;
    c.emit(touch * timeScale, 'motionCue', { phase: 'grip' });
    c.emit(dragStart * timeScale, 'motionCue', { phase: 'drag' });
    c.emit(dragEnd * timeScale, 'motionCue', { phase: 'release' });
  },
  end(c) {
    c.P.L.grip2 = c.P.R.grip2 = null;
    c.env.setChairOffset?.(0,0,0,0);
    c.env.showVolumeSlider?.(null,c.u>=1);
  },
};
