// `thunder_startle_react`: Priority #5 gap in `docs/momo-motion-gaps.md` ("普通雷声与异响衔接").
// Supports 3 tiers via `opts.tier` ('subtle' | 'light' | 'startle', default 'startle') and directional sound source
// (`opts.source`: 'window' | 'curtain' | 'monitor'). Full continuous biomechanics: sharp acoustic flinch ->
// head/spine turn toward window & shortened curtain -> left hand rises to collarbone with recovery breath -> smooth return to page.
import * as THREE from 'three';
import { handFlat } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export default {
  name: 'thunder_startle_react',
  zh: '雨夜惊雷/异响定向惊跳与抚胸缓气（声源定向转头→呼吸余震→确认窗帘→无缝回页续写）',
  group: 'study',
  layer: 'body',
  hands: 'L',
  pen: 'any',
  dur: (_rng, opts) => (opts?.tier === 'subtle' ? 1.8 : opts?.tier === 'light' ? 2.5 : 3.4),
  run(c) {
    const { P, t, dur, env, rig, opts } = c;
    const tier = opts?.tier || 'startle';
    const k = tier === 'subtle' ? 0.30 : tier === 'light' ? 0.65 : 1.0;
    const st = c.saved('th', () => ({
      winPos: env.points?.window?.clone() || new V3(-0.98, 1.54, -1.39),
      curPos: env.points?.curtain?.clone() || new V3(-0.54, 1.54, -1.34),
      baseL: P.L.pos.clone(),
      phase: '',
    }));

    const cue = (ph) => {
      if (st.phase !== ph) {
        st.phase = ph;
        c.perf.emit('motionCue', { clip: 'thunder_startle_react', phase: ph, tier });
      }
    };

    if (t < 0.36) {
      // Beat 1: Acoustic shockwave jolt — shoulders spike, spine flinches back, eyes widen
      cue('thunder_jolt');
      c.perf.writePause = tier !== 'subtle';
      const u = t / 0.36;
      const spike = Math.sin(Math.PI * Math.pow(u, 0.5));
      P.shL.x += 0.17*spike * k;
      P.shR.x += 0.16*spike * k;
      P.lean.x-=.21*spike*k;P.hip.y+=.04*spike*k;P.hl.sh=.023;P.hl.body=.03;P.L.pos.y+=.062*spike*k;
      P.head.x -= 0.075 * spike * k;
      P.R.pos.y += 0.022 * spike * k;
      P.gaze.lerp(st.winPos, clamp(u * 1.4, 0, 1));
      rig.setMorph('Fcl_EYE_Surprised', 0.56 * spike * k);
      rig.setMorph('Fcl_BRW_Surprised', 0.52 * spike * k);
    } else if (t < dur - 0.72) {
      // Beat 2: Turn toward rain window, then cautiously scan across the shortened curtain while hand rests at chest
      cue('check_window_and_curtain');
      c.perf.writePause = tier !== 'subtle';
      const span = Math.max(0.4, dur - 1.08);
      const u = clamp((t - 0.36) / span, 0, 1);
      const bell = Math.sin(u * Math.PI);
      const breath = Math.sin(t * 5.2) * 0.016 * k;

      const lookTarget = u < 0.52
        ? st.winPos
        : st.winPos.clone().lerp(st.curPos, ease.io((u - 0.52) / 0.48));
      P.gaze.copy(lookTarget);
      P.headFollow = 0.66 + 0.18 * bell;
      P.lean.y += 0.075 * bell * k;
      P.lean.x += breath;
      P.shL.x += 0.018 * (1 - u) * k + breath * 0.4;

      if (tier === 'startle') {
        const chestPos = c.rig.nb('upperChest').localToWorld(new V3(.016,.044,.119));
        P.L.pos.lerpVectors(st.baseL, chestPos, clamp(bell * 1.35, 0, 1));
        P.L.grip = 'relaxed'; P.L.eff = 'palm';
      }
      rig.setMorph('Fcl_EYE_Surprised', 0.28 * (1 - u * 0.65) * k);
      rig.setMorph('Fcl_MTH_O', 0.16 * Math.max(0, Math.sin(u * Math.PI * 2.0)) * k);
    } else {
      // Beat 3: Soft reassuring exhale & smooth return to writing
      cue('exhale_resume');
      const u = clamp((t - (dur - 0.72)) / 0.72, 0, 1);
      const e = ease.io(u);
      c.perf.writePause = u < 0.6;
      P.L.pos.lerp(st.baseL, e);
      P.L.grip = 'flat'; P.L.eff = 'palm';
      P.gaze.lerp(new V3(0.03, 1.015, 0.42), e);
      P.lean.x += -0.014 * Math.sin(u * Math.PI);
      rig.setMorph('Fcl_EYE_Surprised', 0);
      rig.setMorph('Fcl_BRW_Surprised', 0);
      rig.setMorph('Fcl_MTH_O', 0);
    }
  },
  end(c) {
    c.perf.writePause = false;
    c.rig.setMorph('Fcl_EYE_Surprised', 0);
    c.rig.setMorph('Fcl_BRW_Surprised', 0);
    c.rig.setMorph('Fcl_MTH_O', 0);
  },
};
