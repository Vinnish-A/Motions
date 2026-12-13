// Phase 3 Fluent Motion DSL & Compact Shorthand Plan Compiler (`site/orchestration/dsl.js`).
// Solves Phase 1's authoring friction ("手写深层嵌套 JSON 太繁琐") while compiling 100% deterministically
// into validated Phase 2 `flow` / `synchronize` AST plans with Gaze-Lead anticipation & C1 overlap!

const STEP_SHORTHAND_PARSERS = {
  write: (arg) => ({
    type: 'skill',
    id: 'write',
    args: { duration: Number.isFinite(+arg) ? +arg : 1.1 },
  }),
  pause: () => ({ type: 'skill', id: 'pause_activity' }),
  pause_activity: () => ({ type: 'skill', id: 'pause_activity' }),
  resume: () => ({ type: 'skill', id: 'resume_activity' }),
  resume_activity: () => ({ type: 'skill', id: 'resume_activity' }),
  look_at: (arg) => ({ type: 'skill', id: 'look_at', args: { target: arg || 'camera' } }),
  nod: (arg) => ({ type: 'skill', id: 'nod', args: { double: arg === 'double' || arg === 'true' } }),
  wave: (arg) => ({ type: 'skill', id: 'wave', args: { hand: arg === 'R' ? 'R' : 'L' } }),
  sip: () => ({ type: 'skill', id: 'sip' }),
  clip: (arg) => ({ type: 'skill', id: 'play_clip', args: { clip: arg || 'write_listen_briefly' } }),
  play_clip: (arg) => ({ type: 'skill', id: 'play_clip', args: { clip: arg || 'write_listen_briefly' } }),
  react_danmaku: (arg) => ({
    type: 'skill',
    id: 'react_danmaku',
    args: { tone: arg || 'warm' },
  }),
  danmaku: (arg) => ({
    type: 'skill',
    id: 'react_danmaku',
    args: { tone: arg || 'warm' },
  }),
  react_sound: (argStr) => {
    const parts = (argStr || '').split(',').map((s) => s.trim()).filter(Boolean);
    return {
      type: 'skill',
      id: 'react_sound',
      args: { source: parts[0] || 'window', tier: parts[1] || 'startle' },
    };
  },
  thunder: (arg) => ({
    type: 'skill',
    id: 'react_sound',
    args: { source: 'window', tier: arg || 'startle' },
  }),
  touch_phone: (arg) => ({
    type: 'skill',
    id: 'touch_phone',
    args: { gestures: Number.isFinite(+arg) ? +arg : 2 },
  }),
  phone: (arg) => ({
    type: 'skill',
    id: 'touch_phone',
    args: { gestures: Number.isFinite(+arg) ? +arg : 2 },
  }),
  curtain: (argStr) => {
    const parts = (argStr || '').split(',').map((s) => s.trim()).filter(Boolean);
    return {
      type: 'skill',
      id: 'curtain_anomaly',
      args: {
        mode: parts[0] || 'slit_peek',
        intensity: parts[1] != null ? Number(parts[1]) : 0.95,
      },
    };
  },
  curtain_anomaly: (argStr) => {
    const parts = (argStr || '').split(',').map((s) => s.trim()).filter(Boolean);
    return {
      type: 'skill',
      id: 'curtain_anomaly',
      args: {
        mode: parts[0] || 'slit_peek',
        intensity: parts[1] != null ? Number(parts[1]) : 0.95,
      },
    };
  },
  horror: (argStr) => {
    const parts = (argStr || '').split(',').map((s) => s.trim()).filter(Boolean);
    return {
      type: 'skill',
      id: 'horror_state',
      args: {
        mode: parts[0] || 'gonjiam_possessed',
        view: parts[1] || undefined,
        duration: parts[2] != null ? Number(parts[2]) : 1.15,
      },
    };
  },
  horror_state: (argStr) => {
    const parts = (argStr || '').split(',').map((s) => s.trim()).filter(Boolean);
    return {
      type: 'skill',
      id: 'horror_state',
      args: {
        mode: parts[0] || 'gonjiam_possessed',
        view: parts[1] || undefined,
        duration: parts[2] != null ? Number(parts[2]) : 1.15,
      },
    };
  },
  camera: (arg) => ({
    type: 'skill',
    id: 'camera_cut',
    args: { view: arg || 'front' },
  }),
  recover: () => ({
    type: 'flow',
    overlap: 0.25,
    children: [
      { type: 'skill', id: 'horror_state', args: { mode: 'none', duration: 0.25 } },
      { type: 'skill', id: 'curtain_anomaly', args: { mode: 'none', duration: 0.35 } },
      { type: 'skill', id: 'camera_cut', args: { view: 'front', blackout: false } },
      { type: 'skill', id: 'resume_activity' },
    ],
  }),
};

// Parse compact string step like `"react_danmaku(warm)"` or concise object `{ do: "react_sound", source: "curtain", tier: "startle" }`
export function expandStepShorthand(step) {
  if (!step) return null;
  if (typeof step === 'string') {
    const trimmed = step.trim();
    const m = trimmed.match(/^([a-zA-Z0-9_]+)(?:\((.*)\))?$/);
    if (!m) {
      throw new Error(`DSL 无法解析步骤字符串: "${step}"`);
    }
    const [, fnName, rawArgs = ''] = m;
    if (STEP_SHORTHAND_PARSERS[fnName]) {
      return STEP_SHORTHAND_PARSERS[fnName](rawArgs.trim());
    }
    // Generic fallback: `skill_name` or `skill_name({"k":1})`
    let parsedArgs = {};
    if (rawArgs.trim().startsWith('{')) {
      parsedArgs = JSON.parse(rawArgs);
    } else if (rawArgs.trim()) {
      parsedArgs = { target: rawArgs.trim() };
    }
    return { type: 'skill', id: fnName, args: parsedArgs };
  }

  if (typeof step === 'object' && !Array.isArray(step)) {
    // Already a canonical AST node (`type` is present)
    if (step.type) {
      const cloned = { ...step };
      if (Array.isArray(cloned.children)) {
        cloned.children = cloned.children.map(expandStepShorthand);
      } else if (Array.isArray(cloned.steps)) {
        cloned.children = cloned.steps.map(expandStepShorthand);
        delete cloned.steps;
      }
      if (cloned.child) cloned.child = expandStepShorthand(cloned.child);
      if (cloned.then) cloned.then = expandStepShorthand(cloned.then);
      if (cloned.else) cloned.else = expandStepShorthand(cloned.else);
      return cloned;
    }

    // Concise object shorthand: `{ do: "react_danmaku", tone: "warm", speed: 1.1 }` or `{ skill: "nod", double: true }`
    const skillId = step.do || step.skill;
    if (skillId) {
      const { do: _d, skill: _s, nodeId, trackId, startWhen, overlap, speed, intensity, elbowBias, jointLimits, ...restArgs } = step;
      const out = {
        type: 'skill',
        id: skillId,
        args: step.args ? { ...step.args, ...restArgs } : restArgs,
      };
      if (nodeId) out.nodeId = nodeId;
      if (trackId) out.trackId = trackId;
      if (startWhen) out.startWhen = startWhen;
      if (typeof overlap === 'number') out.overlap = overlap;
      if (typeof speed === 'number') out.speed = speed;
      if (typeof intensity === 'number') out.intensity = intensity;
      if (elbowBias != null) out.elbowBias = elbowBias;
      if (jointLimits != null) out.jointLimits = jointLimits;
      return out;
    }

    // Parallel / concurrent shorthand: `{ together: ["look_at(monitor)", "nod(double)"] }`
    if (Array.isArray(step.together)) {
      return {
        type: 'synchronize',
        join: step.join || 'all',
        children: step.together.map(expandStepShorthand),
      };
    }
  }

  throw new Error(`无效的编排步骤定义: ${JSON.stringify(step)}`);
}

// Compile either a full canonical Plan AST OR a Phase 3 compact `steps` script into a normalized Plan AST!
export function compilePlanInput(input) {
  if (!input) throw new Error('计划输入为空');
  const raw = typeof input === 'string' ? JSON.parse(input) : input;

  // Shorthand top-level array: `["write(0.8)", "react_danmaku(warm)", "resume"]`
  if (Array.isArray(raw)) {
    return {
      id: 'dsl_quick_flow',
      version: 2,
      title: 'DSL 快速连续流计划',
      fixture: 'desk_stream',
      root: {
        type: 'flow',
        overlap: 0.22,
        children: raw.map(expandStepShorthand),
      },
    };
  }

  // Shorthand plan object with `steps: [...]` instead of verbose `root: { type: ... }`
  if (Array.isArray(raw.steps) && !raw.root) {
    const useFlow = raw.flow !== false;
    return {
      id: raw.id || 'dsl_compiled_plan',
      version: raw.version || 2,
      title: raw.title || raw.id || 'Phase 3 连续流编排计划',
      fixture: raw.fixture || 'desk_stream',
      variant: raw.variant,
      twistedPerfunctory: Boolean(raw.twistedPerfunctory || raw.variant === 'anomaly'),
      dynamics: raw.dynamics || { speed: 1.0, intensity: 1.0 },
      postconditions: raw.postconditions || [],
      root: {
        type: useFlow ? 'flow' : 'sequence',
        overlap: typeof raw.overlap === 'number' ? raw.overlap : 0.22,
        children: raw.steps.map(expandStepShorthand),
      },
    };
  }

  // Canonical plan object (also expand any nested shorthand steps inside `root`)
  if (raw.root) {
    return {
      ...raw,
      root: expandStepShorthand(raw.root),
    };
  }

  return raw;
}

// Fluent JavaScript Builder (`motionLab.dsl('my_scene').in('desk_stream').flow(0.24).danmaku('warm')...build()`)
export class MotionDSLBuilder {
  constructor(id = 'fluent_motion_plan', runner = null) {
    this._id = id.replace(/[^a-zA-Z0-9_-]/g, '_');
    this._title = id;
    this._fixture = 'desk_stream';
    this._useFlow = true;
    this._overlap = 0.22;
    this._dynamics = { speed: 1.0, intensity: 1.0 };
    this._steps = [];
    this._runner = runner;
  }

  title(t) { this._title = t; return this; }
  in(fixtureId) { this._fixture = fixtureId; return this; }
  flow(overlap = 0.22) { this._useFlow = true; this._overlap = overlap; return this; }
  strictSequence() { this._useFlow = false; return this; }
  dynamics(patch = {}) { Object.assign(this._dynamics, patch); return this; }

  step(idOrShorthand, args = null) {
    if (typeof idOrShorthand === 'string' && args && typeof args === 'object') {
      this._steps.push({ do: idOrShorthand, args });
    } else {
      this._steps.push(idOrShorthand);
    }
    return this;
  }

  together(...items) {
    this._steps.push({ together: items.flat() });
    return this;
  }

  write(duration = 1.0) { return this.step('write', { duration }); }
  clip(clipName, opts = {}) { return this.step('play_clip', { clip: clipName, ...opts }); }
  danmaku(tone = 'warm', opts = {}) { return this.step('react_danmaku', { tone, ...opts }); }
  thunder(tier = 'startle', source = 'window') { return this.step('react_sound', { source, tier }); }
  phone(gestures = 2) { return this.step('touch_phone', { gestures }); }
  curtain(mode = 'slit_peek', intensity = 0.95, duration = 0.9) {
    return this.step('curtain_anomaly', { mode, intensity, duration });
  }
  horror(mode = 'gonjiam_possessed', opts = {}) {
    return this.step('horror_state', { mode, duration: 1.2, ...opts });
  }
  camera(view = 'front', opts = {}) {
    return this.step('camera_cut', { view, ...opts });
  }
  recover() {
    this._steps.push('recover');
    return this;
  }

  build() {
    return compilePlanInput({
      id: this._id,
      version: 2,
      title: this._title,
      fixture: this._fixture,
      flow: this._useFlow,
      overlap: this._overlap,
      dynamics: this._dynamics,
      steps: this._steps,
    });
  }

  run(opts = {}) {
    const plan = this.build();
    if (!this._runner) return plan;
    return this._runner(plan, { autoPlay: true, autoLoadFixture: true, ...opts });
  }
}
