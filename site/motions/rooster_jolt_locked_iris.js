import { clearHorrorSuiteState } from './horror-storyline-suite.js';
import { ease } from '../stage/rig.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export default {
  name: 'rooster_jolt_locked_iris',
  zh: '深夜窗外诡异鸡鸣骤响，肩膀与握笔的手猛地惊跳抬肩，双瞳却瞬间锁死镜头再极慢沉肩',
  group: 'director',
  layer: 'body',
  hands: 'R',
  pen: 'any',
  interruptible: false,
  dur: () => 3.2,
  init(c) {
    clearHorrorSuiteState(c.rig);
  },
  run(c) {
    const { P, rig, t, dur } = c;
    const cam = c.look('camera');

    const tJolt = 0.42;
    const tPeak = 0.52;

    if (t >= tJolt) {
      P.blink = false;
      P.fixate = 'lock';
      P.gaze.copy(cam);
      rig.eyeOv = cam.clone();
      const lockK = ease.out(clamp((t - tJolt) / 0.12, 0, 1));
      P.headFollow = 0.88;
      P.eyesWide = true;
      rig.setMorph('Momo_EYELID_Aloof_L', 0.32 * lockK);
      rig.setMorph('Momo_EYELID_Aloof_R', 0.32 * lockK);
      rig.setMorph('Momo_LOWERLID_Tight_L', 0.28 * lockK);
      rig.setMorph('Momo_LOWERLID_Tight_R', 0.28 * lockK);
      rig.setMorph('Fcl_EYE_HighlightHide', 0.55 * lockK);
      rig.setMorph('Momo_EYE_Wide_L', 0.35 * lockK);
      rig.setMorph('Momo_EYE_Wide_R', 0.35 * lockK);
    }

    let jolt = 0;
    if (t >= tJolt && t < tPeak) {
      jolt = ease.out2((t - tJolt) / (tPeak - tJolt));
    } else if (t >= tPeak) {
      const dropU = clamp((t - tPeak) / (dur - tPeak - 0.10), 0, 1);
      jolt = 1 - ease.io(dropU);
    }

    P.hl.sh = t < 0.7 ? 0.025 : 0.12;
    P.hl.head = t < 0.7 ? 0.03 : 0.08;
    P.hl.body = t < 0.7 ? 0.035 : 0.12;

    P.hip.y += 0.052 * jolt;
    P.hip.z -= 0.055 * jolt;
    P.lean.x -= 0.22 * jolt;
    P.shL.x += 0.16 * jolt;
    P.shR.x += 0.16 * jolt;
    P.shL.y += 0.042 * jolt;
    P.shR.y += 0.042 * jolt;

    if (t >= tJolt) {
      c.perf.writeActive = false;
      c.perf.writePause = true;
      const tremor = t < 1.1 ? Math.sin((t - tJolt) * 48) * Math.exp(-(t - tJolt) * 4.5) * 0.004 : 0;
      P.R.pos.y += 0.075 * jolt + Math.abs(tremor);
      P.R.pos.z -= 0.025 * jolt;
      P.R.hl = t < 0.7 ? 0.02 : 0.10;
      P.L.pos.y += 0.062 * jolt;
      P.L.pos.z -= 0.020 * jolt;
      P.L.hl = t < 0.7 ? 0.02 : 0.10;
    }

    c.emit(tJolt, 'motionCue', { phase: 'rooster_jolt', irisLocked: true });
  },
  end(c) {
    clearHorrorSuiteState(c.rig);
  },
};
