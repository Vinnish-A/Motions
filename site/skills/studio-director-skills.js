// Phase 2/3 Unified Studio, Live-Interaction & Horror Director Skills (`site/skills/studio-director-skills.js`).
// Bridges single-action clips (`CLIPS`), live chat danmaku reactions, directional acoustic startles,
// tactile phone touch/scroll, 3D curtain hidden-face anomalies, and recoverable camera/horror transitions
// into continuous, non-static segmented skills (`Entry -> Breakdowns -> Terminal`).
import * as THREE from 'three';
import { CLIPS, handFlat, handPen } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function smoothBell(u) {
  return Math.sin(Math.PI * clamp(u, 0, 1));
}

export function registerStudioDirectorSkills(registry) {
  // 1. `play_clip`: Seamlessly wraps any existing Performer `CLIPS` module into an orchestratable skill!
  registry.register({
    id: 'play_clip',
    category: 'studio',
    zh: '连续执行任意内置/模组动作片段并平滑交接',
    cancelPolicy: 'immediate_safe',
    resources: (args) => {
      const def = CLIPS[args?.clip];
      if (!def) return ['gaze', 'head'];
      if (def.layer === 'head') return ['gaze', 'head', 'face'];
      const res = ['gaze', 'head', 'face', 'torso'];
      if (def.hands === 'L' || def.hands === 'both') res.push('arm.L', 'hand.L');
      if (def.hands === 'R' || def.hands === 'both') res.push('arm.R', 'hand.R');
      return res;
    },
    validateArgs(args) {
      if (!args?.clip || typeof args.clip !== 'string') return 'play_clip 需要指定 clip 名称';
      if (!Object.hasOwn(CLIPS, args.clip)) return `未知动作片段 "${args.clip}"`;
      return null;
    },
    preconditions: (ctx) => {
      if (ctx.world.actor.posture !== 'seated') {
        return { ok: false, reason: 'clip_requires_seated_posture' };
      }
      return { ok: true };
    },
    onEntry(ctx) {
      const clipName = ctx.args.clip;
      const def = CLIPS[clipName];
      const dur = typeof ctx.args.duration === 'number'
        ? ctx.args.duration
        : (typeof def.dur === 'function' ? def.dur(ctx.perf.rng, ctx.args) : 2.2);
      ctx.state.clipName = clipName;
      ctx.state.def = def;
      ctx.state.dur = clamp(dur, 0.35, 18.0);
      ctx.state.clipCtx = {
        P: ctx.P,
        t: 0,
        u: 0,
        dt: 1 / 60,
        dur: ctx.state.dur,
        rig: ctx.rig,
        perf: ctx.perf,
        env: ctx.perf.env,
        cfg: ctx.perf.env.cfg,
        W: ctx.perf.writer,
        rng: ctx.perf.rng,
        opts: ctx.args,
        completed: false,
        inst: { mem: {}, params: {}, fired: new Set() },
        saved(key, init) {
          const m = this.inst.params;
          if (!(key in m)) m[key] = init();
          return m[key];
        },
        w(t0, t1, e = ease.sine) {
          return e(clamp((this.t - t0) / Math.max(1e-4, t1 - t0), 0, 1));
        },
        env4(t0, t1, t2, t3, eIn = ease.sine, eOut = ease.sine) {
          const t = this.t;
          if (t <= t0 || t >= t3) return 0;
          if (t < t1) return eIn((t - t0) / (t1 - t0));
          if (t <= t2) return 1;
          return 1 - eOut((t - t2) / (t3 - t2));
        },
        at(t, fn) {
          const f = this.inst.fired;
          const k = 'at' + t;
          if (this.t >= t && !f.has(k)) { f.add(k); fn(); }
        },
        emit(t, evt, payload = {}) {
          this.at(t, () => this.perf.emit(evt, payload));
        },
        head(x, y, z, out = new V3()) {
          return this.rig.headWorld(new V3(x, y, z), out);
        },
        nbPt(lx, lz, h = 0, out = new V3()) {
          const nb = this.cfg.notebook;
          const c = Math.cos(nb.rotY), s = Math.sin(nb.rotY);
          return out.set(nb.x + lx * c + lz * s, nb.top + h, nb.z - lx * s + lz * c);
        },
        look(kind) {
          return kind === 'camera'
            ? this.env.camPos()
            : kind === 'window'
              ? this.env.points.window
              : this.env.points.monitor;
        },
      };
      ctx.state.def.init?.(ctx.state.clipCtx);
    },
    breakdowns: (ctx) => [
      {
        id: 'C1_continuous_clip_flow',
        label: `连续片段(${ctx.args.clip})`,
        minDur: ctx.state.dur,
        nominalDur: ctx.state.dur,
        maxDur: ctx.state.dur + 0.5,
        drive(c, u, dt) {
          const cc = c.state.clipCtx;
          cc.P = c.P;
          cc.t = clamp(u * c.state.dur, 0, c.state.dur);
          cc.u = clamp(u, 0, 1);
          cc.dt = dt;
          c.state.def.run?.(cc);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: () => true,
      commit(ctx) {
        const cc = ctx.state.clipCtx;
        if (cc) {
          cc.completed = true;
          ctx.state.def.end?.(cc);
        }
        ctx.addEffect(`played_clip_${ctx.state.clipName}`);
      },
    },
    cleanup(ctx, { completed }) {
      const cc = ctx.state.clipCtx;
      if (cc && !completed) {
        cc.completed = false;
        ctx.state.def.end?.(cc);
      }
    },
  });

  // 2. `react_danmaku`: Priority #1 gap in `docs/momo-motion-gaps.md`!
  // Continuous eyes-first sweep to secondary monitor -> micro-expression -> live keyboard reply -> seamless return to page.
  registry.register({
    id: 'react_danmaku',
    category: 'studio',
    zh: '读到弹幕连续反应（扫副屏→停笔微表情→键盘敲击回复→无缝回页续写）',
    cancelPolicy: 'immediate_safe',
    resources: ['gaze', 'head', 'face', 'torso', 'arm.L', 'hand.L', 'arm.R', 'hand.R'],
    validateArgs(args) {
      if (args?.tone && !['warm', 'aloof', 'curious', 'surprised'].includes(args.tone)) {
        return 'react_danmaku.tone 仅支持 warm / aloof / curious / surprised';
      }
      return null;
    },
    preconditions: (ctx) =>
      ctx.world.actor.posture === 'seated'
        ? { ok: true }
        : { ok: false, reason: 'danmaku_requires_seated' },
    onEntry(ctx) {
      ctx.state.wasWriting = ctx.world.actor.writingActive;
      ctx.state.hadPen = ctx.world.actor.held.R === 'pen';
      ctx.state.monTarget = ctx.perf.env.points?.monitor?.clone() || new V3(0.56, 1.23, 0.14);
      ctx.state.kbBase = ctx.perf.env.points?.keyboard?.clone() || new V3(0.03, 1.025, 0.36);
      ctx.state.startR = ctx.P.R.pos.clone();
      ctx.state.startL = ctx.P.L.pos.clone();
      ctx.state.tone = ctx.args.tone || 'warm';
    },
    breakdowns: (ctx) => {
      const k = ctx.intensity;
      const mon = ctx.state.monTarget;
      const kb = ctx.state.kbBase;
      const tone = ctx.state.tone;
      return [
        {
          id: 'DM1_gaze_lead_sweep',
          label: '视线先行扫向副屏弹幕',
          minDur: 0.48,
          nominalDur: 0.54,
          maxDur: 0.9,
          drive(c, u) {
            const e = ease.io(u);
            // Eyes lead immediately, head & torso follow smoothly while pen slows in a living hover arc
            c.P.gaze.lerp(mon, clamp(u * 1.45, 0, 1));
            c.P.headFollow = 0.55 + 0.25 * e;
            c.P.lean.y -= 0.05 * e * k;
            c.P.lean.x += 0.025 * e * k;
            c.P.R.pos.y += 0.014 * smoothBell(u * 0.7);
            c.P.R.pos.x += 0.010 * e;
          },
        },
        {
          id: 'DM2_read_and_expression',
          label: '阅读弹幕并浮现微表情',
          minDur: 0.68,
          nominalDur: 0.74,
          maxDur: 1.2,
          onEnter(c) {
            c.emitCue('danmaku_read', { tone });
          },
          drive(c, u) {
            const scanY = Math.sin(u * Math.PI * 2) * 0.022;
            const scanX = Math.cos(u * Math.PI) * 0.016;
            c.P.gaze.set(mon.x + scanX, mon.y + scanY, mon.z);
            c.P.headFollow = 0.78;
            c.P.head.z += (tone === 'curious' ? 0.08 : 0.04) * smoothBell(u) * k;
            c.P.head.x += 0.03 * Math.sin(u * Math.PI * 2) * k; // subtle reading nod
            c.P.lean.y -= 0.055 * k;
            c.P.R.pos.set(c.state.startR.x + 0.018, c.state.startR.y + 0.020 + 0.004 * Math.sin(u * 5), c.state.startR.z - 0.012);

            if (tone === 'warm') {
              c.rig.setMorph('Momo_MTH_DetachedSmile_L', 0.48 * smoothBell(u) * k);
              c.rig.setMorph('Momo_MTH_DetachedSmile_R', 0.52 * smoothBell(u) * k);
              c.P.expr.happy = 0.24 * smoothBell(u) * k;
            } else if (tone === 'aloof') {
              c.rig.setMorph('Momo_EYELID_Aloof_L', 0.42 * smoothBell(u) * k);
              c.rig.setMorph('Momo_EYELID_Aloof_R', 0.42 * smoothBell(u) * k);
              c.rig.setMorph('Momo_MTH_DetachedSmile_R', 0.36 * smoothBell(u) * k);
            } else if (tone === 'surprised') {
              c.rig.setMorph('Fcl_EYE_Surprised', 0.34 * smoothBell(u) * k);
              c.rig.setMorph('Fcl_BRW_Surprised', 0.42 * smoothBell(u) * k);
            } else {
              c.rig.setMorph('Fcl_BRW_Surprised', 0.28 * smoothBell(u) * k);
            }
          },
        },
        {
          id: 'DM3_keyboard_reply_tap',
          label: '轻移双手在键盘敲击回复',
          minDur: 0.92,
          nominalDur: 0.98,
          maxDur: 1.5,
          onEnter(c) {
            c.emitCue('danmaku_type_start', { tone });
          },
          drive(c, u) {
            const arc = smoothBell(u);
            const tapL = Math.abs(Math.sin(u * Math.PI * 5.0)) * 0.011;
            const tapR = Math.abs(Math.cos(u * Math.PI * 5.5)) * 0.012;
            const swayX = Math.sin(u * Math.PI * 3.0) * 0.022;

            // Glance alternates naturally between keyboard & secondary monitor while typing!
            const lookMon = u > 0.42 ? ease.io((u - 0.42) / 0.45) : 0;
            c.P.gaze.lerpVectors(kb, mon, 0.35 + 0.65 * lookMon);
            c.P.headFollow = 0.70;
            c.P.lean.x += 0.035 * arc * k;
            c.P.lean.y -= 0.045 * k;

            const targetL = new V3(kb.x - 0.065 + swayX * 0.5, kb.y + 0.022 + tapL, kb.z + 0.01);
            const targetR = new V3(kb.x + 0.055 + swayX * 0.6, kb.y + 0.026 + tapR, kb.z + 0.015);
            c.P.L.pos.lerp(targetL, clamp(arc * 1.4, 0, 1));
            c.P.R.pos.lerp(targetR, clamp(arc * 1.4, 0, 1));
            if (arc > 0.25) {
              c.P.L.grip = 'relaxed'; c.P.L.eff = 'palm';
              if (!c.state.hadPen) c.P.R.grip = 'relaxed'; c.P.R.eff = 'palm';
            }
          },
        },
        {
          id: 'DM4_seamless_return_page',
          label: '视线先行落回书页无缝续写',
          minDur: 0.44,
          nominalDur: 0.48,
          maxDur: 0.85,
          drive(c, u) {
            const e = ease.io(u);
            const pageGaze = new V3(0.04, 1.015, 0.42);
            c.P.gaze.lerpVectors(mon, pageGaze, clamp(u * 1.35, 0, 1));
            c.P.L.pos.lerp(c.state.startL, e);
            c.P.R.pos.lerp(c.state.startR, e);
            c.P.L.grip = 'flat'; c.P.L.eff = 'palm';
            if (c.state.hadPen) { c.P.R.grip = 'pen'; c.P.R.eff = 'pen'; }
            for (const m of ['Momo_MTH_DetachedSmile_L', 'Momo_MTH_DetachedSmile_R', 'Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R', 'Fcl_EYE_Surprised', 'Fcl_BRW_Surprised']) {
              c.rig.setMorph(m, 0);
            }
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      predicate: () => true,
      commit(ctx) {
        if (ctx.state.wasWriting) ctx.world.actor.writingActive = true;
        ctx.addEffect('danmaku_replied');
      },
    },
    cleanup(ctx) {
      for (const m of ['Momo_MTH_DetachedSmile_L', 'Momo_MTH_DetachedSmile_R', 'Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R', 'Fcl_EYE_Surprised', 'Fcl_BRW_Surprised']) {
        ctx.rig.setMorph(m, 0);
      }
      if (ctx.state.wasWriting) ctx.world.actor.writingActive = true;
    },
  });

  // 3. `react_sound`: 3-tier directional thunder / eerie rustle reaction (`docs/momo-motion-gaps.md` row 5)
  registry.register({
    id: 'react_sound',
    category: 'studio',
    zh: '声源定向三档连贯反应（轻听 / 缩肩侧看 / 惊跳抚胸缓气恢复）',
    cancelPolicy: 'immediate_safe',
    resources: ['gaze', 'head', 'face', 'torso', 'arm.L', 'hand.L'],
    validateArgs(args) {
      if (args?.tier && !['subtle', 'light', 'startle'].includes(args.tier)) {
        return 'react_sound.tier 仅支持 subtle / light / startle';
      }
      return null;
    },
    onEntry(ctx) {
      const src = ctx.args.source || 'window';
      const pts = ctx.perf.env.points || {};
      ctx.state.soundPos =
        src === 'curtain'
          ? (pts.curtain?.clone() || new V3(-0.54, 1.54, -1.34))
          : src === 'monitor'
            ? (pts.monitor?.clone() || new V3(0.56, 1.23, 0.14))
            : (pts.window?.clone() || new V3(-0.98, 1.54, -1.39));
      ctx.state.tier = ctx.args.tier || 'startle';
      ctx.state.startL = ctx.P.L.pos.clone();
    },
    breakdowns: (ctx) => {
      const tier = ctx.state.tier;
      const tierK = tier === 'subtle' ? 0.28 : tier === 'light' ? 0.62 : 1.0;
      const k = ctx.intensity * tierK;
      const sp = ctx.state.soundPos;
      return [
        {
          id: 'RS1_acoustic_jolt',
          label: '声波冲击缩肩惊颤',
          minDur: 0.24,
          nominalDur: 0.28,
          maxDur: 0.55,
          onEnter(c) {
            c.emitCue('sound_jolt', { tier, source: c.args.source || 'window' });
          },
          drive(c, u) {
            const spike = Math.sin(Math.PI * Math.pow(u, 0.55));
            c.P.shL.x += 0.055 * spike * k;
            c.P.shR.x += 0.052 * spike * k;
            c.P.lean.x -= 0.045 * spike * k;
            c.P.head.x -= 0.07 * spike * k;
            c.P.gaze.lerp(sp, clamp(u * 1.4, 0, 1));
            c.rig.setMorph('Fcl_EYE_Surprised', 0.52 * spike * k);
            c.rig.setMorph('Fcl_BRW_Surprised', 0.48 * spike * k);
          },
        },
        {
          id: 'RS2_directional_check_and_breath',
          label: '转向声源确认并抚胸喘息',
          minDur: tier === 'subtle' ? 0.45 : 0.86,
          nominalDur: tier === 'subtle' ? 0.50 : 0.94,
          maxDur: 1.5,
          drive(c, u) {
            const hold = smoothBell(u);
            const breath = Math.sin(u * Math.PI * 3.2) * 0.018 * k;
            c.P.gaze.copy(sp);
            c.P.headFollow = 0.62 + 0.22 * hold;
            c.P.lean.y += (sp.x < 0 ? 0.07 : -0.07) * hold * k;
            c.P.lean.x += breath;
            if (tier === 'startle') {
              const chestPos = new V3(-0.04, 1.23 + breath * 0.4, 0.16);
              c.P.L.pos.lerpVectors(c.state.startL, chestPos, hold);
              c.P.L.grip = 'relaxed'; c.P.L.eff = 'palm';
            }
            c.rig.setMorph('Fcl_EYE_Surprised', 0.28 * (1 - u * 0.6) * k);
            c.rig.setMorph('Fcl_MTH_O', 0.18 * Math.max(0, Math.sin(u * Math.PI * 2)) * k);
          },
        },
        {
          id: 'RS3_exhale_settle',
          label: '轻呼气落肩恢复',
          minDur: 0.38,
          nominalDur: 0.42,
          maxDur: 0.8,
          drive(c, u) {
            const e = ease.io(u);
            c.P.L.pos.lerp(c.state.startL, e);
            c.P.L.grip = 'flat'; c.P.L.eff = 'palm';
            c.P.gaze.lerp(new V3(0.02, 1.02, 0.42), e);
            c.rig.setMorph('Fcl_EYE_Surprised', 0);
            c.rig.setMorph('Fcl_BRW_Surprised', 0);
            c.rig.setMorph('Fcl_MTH_O', 0);
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      predicate: () => true,
      commit(ctx) {
        ctx.addEffect(`reacted_sound_${ctx.state.tier}`);
      },
    },
    cleanup(ctx) {
      ctx.rig.setMorph('Fcl_EYE_Surprised', 0);
      ctx.rig.setMorph('Fcl_BRW_Surprised', 0);
      ctx.rig.setMorph('Fcl_MTH_O', 0);
    },
  });

  // 4. `touch_phone`: Continuous tactile phone reach -> pickup/light -> thumb scroll -> gentle set-down (`docs/momo-motion-gaps.md` row 2)
  registry.register({
    id: 'touch_phone',
    category: 'studio',
    zh: '摸到桌面手机、点亮屏幕并拇指滑动查看后放回',
    cancelPolicy: 'immediate_safe',
    resources: ['gaze', 'head', 'arm.L', 'hand.L'],
    preconditions: (ctx) =>
      ctx.world.actor.posture === 'seated'
        ? { ok: true }
        : { ok: false, reason: 'phone_requires_seated' },
    onEntry(ctx) {
      ctx.state.phonePos = ctx.perf.env.points?.phone?.clone() || new V3(0.33, 1.004, 0.5);
      ctx.state.startL = ctx.P.L.pos.clone();
      ctx.state.gestures = clamp(ctx.args.gestures ?? 2, 1, 5);
    },
    breakdowns: (ctx) => {
      const ph = ctx.state.phonePos;
      return [
        {
          id: 'PH1_reach_and_tap_wake',
          label: '伸手触碰点亮手机',
          minDur: 0.46,
          nominalDur: 0.52,
          maxDur: 0.9,
          onEnter(c) {
            c.perf.env.phoneLight?.();
          },
          drive(c, u) {
            const e = ease.io(u);
            c.P.gaze.lerp(ph, clamp(u * 1.3, 0, 1));
            c.P.headFollow = 0.65;
            const arcY = 0.038 * smoothBell(u);
            const target = new V3(ph.x - 0.03, ph.y + 0.022 + arcY, ph.z - 0.02);
            c.P.L.pos.lerpVectors(c.state.startL, target, e);
            c.P.L.grip = 'relaxed'; c.P.L.eff = 'palm';
          },
        },
        {
          id: 'PH2_finger_swipe_scroll',
          label: '指尖在手机屏幕连续滑动浏览',
          minDur: 0.72,
          nominalDur: 0.80,
          maxDur: 1.4,
          drive(c, u) {
            c.perf.env.phoneLight?.();
            const cyc = Math.sin(u * Math.PI * 2 * c.state.gestures);
            c.P.gaze.set(ph.x, ph.y + 0.01, ph.z + cyc * 0.008);
            c.P.headFollow = 0.72;
            c.P.L.pos.set(
              ph.x - 0.024 + cyc * 0.006,
              ph.y + 0.020 + Math.max(0, -cyc) * 0.012,
              ph.z - 0.015 - cyc * 0.022,
            );
          },
        },
        {
          id: 'PH3_return_hand',
          label: '收回左手扶住书页边缘',
          minDur: 0.42,
          nominalDur: 0.46,
          maxDur: 0.8,
          drive(c, u) {
            const e = ease.io(u);
            c.P.L.pos.lerp(c.state.startL, e);
            c.P.L.grip = 'flat'; c.P.L.eff = 'palm';
            c.P.gaze.lerp(new V3(0.03, 1.015, 0.42), e);
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 1,
      predicate: () => true,
      commit(ctx) {
        ctx.addEffect('phone_checked');
      },
    },
  });

  // 5. `curtain_anomaly`: Smoothly animates 3D cloth curtain parting / face pressing over time (zero instant static pop!)
  registry.register({
    id: 'curtain_anomaly',
    category: 'director',
    zh: '窗帘布料渐进变形与藏脸显影（连续蠕动扒缝/顶脸）',
    cancelPolicy: 'immediate_safe',
    resources: [],
    validateArgs(args) {
      if (args?.mode && !['none', 'slit_peek', 'cloth_press', 'window_figure', 'both'].includes(args.mode)) {
        return 'curtain_anomaly.mode 无效';
      }
      return null;
    },
    onEntry(ctx) {
      const cur = ctx.world.legacyRoomGroup?.userData?.getCurtainHorror?.() || { mode: 'none', intensity: 0 };
      ctx.state.prev = cur;
      ctx.state.targetMode = ctx.args.mode || 'slit_peek';
      ctx.state.targetIntensity = clamp(ctx.args.intensity ?? 0.95, 0, 1.3);
      ctx.state.dur = clamp(ctx.args.duration ?? 0.85, 0.18, 5.0);
    },
    breakdowns: (ctx) => [
      {
        id: 'CA1_cloth_creep',
        label: '窗帘布料连续蠕动变形',
        minDur: ctx.state.dur,
        nominalDur: ctx.state.dur,
        maxDur: ctx.state.dur + 0.4,
        drive(c, u) {
          const e = ease.io(u);
          const tremor = Math.sin(u * Math.PI * 5) * 0.035 * (1 - u);
          if (c.state.targetMode === 'none') {
            const k = c.state.prev.intensity * (1 - e);
            c.perf.env.setCurtainHorror?.(k > 0.03 ? c.state.prev.mode : 'none', Math.max(0, k));
          } else {
            const k = clamp(c.state.targetIntensity * e + tremor, 0.02, 1.3);
            c.perf.env.setCurtainHorror?.(c.state.targetMode, k);
          }
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: () => true,
      commit(ctx) {
        ctx.perf.env.setCurtainHorror?.(ctx.state.targetMode, ctx.state.targetMode === 'none' ? 0 : ctx.state.targetIntensity);
        ctx.addEffect(`curtain_${ctx.state.targetMode}`);
      },
    },
    cleanup(ctx, { completed }) {
      if (!completed) {
        ctx.perf.env.setCurtainHorror?.('none', 0);
      }
    },
  });

  // 6. `horror_state`: Continuous full-body + facial horror progression (with spine creep, trembling hands & clean rollback!)
  registry.register({
    id: 'horror_state',
    category: 'director',
    zh: '连续恐怖神态与生理异变演出（含躯干逼近、手指微颤与取消自动恢复）',
    cancelPolicy: 'immediate_safe',
    resources: ['gaze', 'head', 'face'],
    validateArgs(args) {
      const ok = ['none', 'subtle_mismatch', 'tracking_glitch', 'black_face', 'gonjiam_possessed', 'juon_kayako', 'juon_blood_tears'];
      if (args?.mode && !ok.includes(args.mode)) return `未知 horror_state.mode "${args.mode}"`;
      return null;
    },
    onEntry(ctx) {
      ctx.state.origView = ctx.perf.env.getView?.() || 'front';
      ctx.state.mode = ctx.args.mode || 'gonjiam_possessed';
      ctx.state.dur = clamp(ctx.args.duration ?? 1.15, 0.15, 6.0);
      ctx.state.targetIntensity = clamp(ctx.args.intensity ?? 1.0, 0.2, 1.3);
      if (ctx.args.view) ctx.perf.env.setView?.(ctx.args.view);
      if (ctx.args.blackout != null) ctx.perf.env.setBlackout?.(Boolean(ctx.args.blackout));
      ctx.perf.env.setHorrorMode?.(ctx.state.mode, {
        intensity: ctx.state.mode === 'none' ? 0.9 : Math.max(0.35, ctx.state.targetIntensity * 0.55),
        blackout: Boolean(ctx.args.blackout),
      });
    },
    breakdowns: (ctx) => [
      {
        id: 'HS1_visceral_progression',
        label: `连续恐怖推进(${ctx.args.mode || 'gonjiam_possessed'})`,
        minDur: ctx.state.dur,
        nominalDur: ctx.state.dur,
        maxDur: ctx.state.dur + 0.5,
        drive(c, u) {
          if (c.state.mode === 'none') return;
          const ramp = clamp(0.45 + 0.55 * ease.io(Math.min(1, u * 1.4)), 0.2, 1.3);
          c.perf.env.setHorrorMode?.(c.state.mode, {
            intensity: c.state.targetIntensity * ramp,
            applyPose: false,
          });
          // Continuous creeping forward lean & finger tremor — NEVER a static frozen hold!
          const creep = ease.io(u);
          const panicBreath = Math.sin(u * Math.PI * 6.5) * 0.012;
          c.P.lean.x += (0.055 * creep + panicBreath) * c.intensity;
          c.P.shL.x += (0.018 * creep + panicBreath * 0.4) * c.intensity;
          c.P.shR.x += (0.018 * creep - panicBreath * 0.4) * c.intensity;
          c.P.R.pos.x += Math.sin(u * 48.0) * 0.0018;
          c.P.L.pos.z += Math.cos(u * 39.0) * 0.0016;
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: () => true,
      commit(ctx) {
        ctx.addEffect(`horror_${ctx.state.mode}`);
      },
    },
    cleanup(ctx, { completed }) {
      if (!completed) {
        ctx.perf.env.resetHorror?.();
        if (ctx.state.origView) ctx.perf.env.setView?.(ctx.state.origView);
      }
    },
  });

  // 7. `camera_cut`: Recoverable camera & bounded blackout control skill (`docs/momo-scare-orchestration.md` Stages 3–5)
  registry.register({
    id: 'camera_cut',
    category: 'director',
    zh: '可恢复机位切换与有界全黑切镜',
    cancelPolicy: 'immediate_safe',
    resources: [],
    onEntry(ctx) {
      ctx.state.origView = ctx.perf.env.getView?.() || 'front';
      ctx.state.dur = clamp(ctx.args.duration ?? 0.25, 0.05, 4.0);
      if (ctx.args.blackout != null) ctx.perf.env.setBlackout?.(Boolean(ctx.args.blackout));
      if (ctx.args.view) ctx.perf.env.setView?.(ctx.args.view);
    },
    breakdowns: (ctx) => [
      {
        id: 'CC1_hold_frame',
        label: '镜头保持与过渡',
        minDur: ctx.state.dur,
        nominalDur: ctx.state.dur,
        maxDur: ctx.state.dur + 0.4,
        drive() {},
      },
    ],
    terminal: {
      stabilityTicks: 1,
      predicate: () => true,
      commit(ctx) {
        ctx.addEffect(`camera_${ctx.args.view || (ctx.args.blackout ? 'blackout' : 'cut')}`);
      },
    },
    cleanup(ctx, { completed }) {
      if (!completed) {
        ctx.perf.env.setBlackout?.(false);
        if (ctx.state.origView) ctx.perf.env.setView?.(ctx.state.origView);
      }
    },
  });
}
