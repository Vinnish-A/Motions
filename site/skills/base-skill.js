// Segmented Skill Runner & Registry Contract (Spec §2, §5.3).
// Every skill is explicitly structured into:
//   1. Entry (起始状态): preconditions + anchor/bone snapshot + resource lock acquisition
//   2. Breakdowns (中割序列): ordered biomechanical sub-phases with real post-IK guards
//   3. Terminal (终末状态): observed stability predicate + authoritative state commit + lock release
// Supports live & cascading `speed`, `intensity`, `elbowBias`, `elbowSwivelDeg`, and `jointLimits`.

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

export class SegmentedSkillInstance {
  constructor(def, args, env) {
    this.def = def;
    this.args = args || {};
    this.env = env; // { nodeId, run, world, bodyProfile, syncCtx, nodeDynamics, recordEvent, addEffect }
    this.ownerId = `${env.run.id}:${env.nodeId}`;

    this.state = {};
    this.breakdowns = [];
    this.phaseIdx = -1;
    this.phaseElapsed = 0;       // Scaled phase time (advances by dt * effectiveSpeed)
    this.rawPhaseElapsed = 0;    // Unscaled simulation seconds in current phase
    this.totalElapsed = 0;       // Unscaled simulation seconds
    this.scaledTotalElapsed = 0; // Scaled total time
    this.terminalStableTicks = 0;
    this.inTerminalCheck = false;
    this.finished = false;
    this.acquiredSpecs = [];
    this._ownedArmOverrides = [];
    this._ownedGlobalJointOverride = false;
  }

  _resolveDynamics() {
    const wd = this.env.world.dynamics || { speed: 1, intensity: 1 };
    const nd = this.env.nodeDynamics || {};
    const argSpeed = typeof this.args.speed === 'number' && this.def.id !== 'walk_to' ? this.args.speed : 1;
    const argIntensity = typeof this.args.intensity === 'number' ? this.args.intensity : 1;

    const speed = clamp((wd.speed ?? 1) * (nd.speed ?? 1) * argSpeed, 0.20, 3.0);
    const intensity = clamp((wd.intensity ?? 1) * (nd.intensity ?? 1) * argIntensity, 0.20, 1.85);
    const elbowBias = this.args.elbowBias ?? nd.elbowBias ?? wd.elbowBias ?? 'natural';
    const elbowSwivelDeg = this.args.elbowSwivelDeg ?? nd.elbowSwivelDeg ?? wd.elbowSwivelDeg ?? 0;
    const jointLimits = {
      ...(nd.jointLimits || {}),
      ...(this.args.jointLimits || {}),
    };
    return { speed, intensity, elbowBias, elbowSwivelDeg, jointLimits };
  }

  _applyJointOverrides(dyn) {
    const joints = this.env.world.joints;
    if (!joints) return;
    const hasCustomElbow = dyn.elbowBias !== 'natural' || Math.abs(dyn.elbowSwivelDeg) > 0.1;
    const hasCustomLimits = Object.keys(dyn.jointLimits).length > 0;
    if (!hasCustomElbow && !hasCustomLimits) return;

    const patch = {
      elbowBias: dyn.elbowBias,
      elbowSwivelDeg: dyn.elbowSwivelDeg,
      ...dyn.jointLimits,
    };

    const armSides = [];
    for (const sp of this.acquiredSpecs) {
      const rid = typeof sp === 'string' ? sp : sp.id;
      if (rid === 'arm.L' || rid === 'hand.L') armSides.push('L');
      if (rid === 'arm.R' || rid === 'hand.R') armSides.push('R');
    }

    if (armSides.length > 0) {
      for (const s of new Set(armSides)) {
        joints.armOverrides[s] = patch;
        if (!this._ownedArmOverrides.includes(s)) this._ownedArmOverrides.push(s);
      }
    } else if (hasCustomLimits) {
      joints.globalOverride = patch;
      this._ownedGlobalJointOverride = true;
    }
  }

  _clearJointOverrides() {
    const joints = this.env.world.joints;
    if (!joints) return;
    for (const s of this._ownedArmOverrides) {
      joints.armOverrides[s] = null;
    }
    this._ownedArmOverrides = [];
    if (this._ownedGlobalJointOverride) {
      joints.globalOverride = null;
      this._ownedGlobalJointOverride = false;
    }
  }

  begin() {
    const ctx = this._ctx();

    // 1. Acquire declared body/prop resources in canonical deadlock-free order
    const resSpecs = typeof this.def.resources === 'function'
      ? this.def.resources(this.args, ctx)
      : (this.def.resources || []);
    this.acquiredSpecs = resSpecs;
    const lockRes = this.env.world.resources.acquire(this.ownerId, resSpecs);
    if (!lockRes.ok) {
      this.env.recordEvent({
        type: 'fact',
        eventId: 'resource_conflict',
        error: `resource_conflict:${lockRes.conflictResource}`,
        observed: { conflictResource: lockRes.conflictResource, holders: lockRes.holders },
      });
      return { status: 'failed', reason: 'resource_conflict' };
    }

    // 2. Entry Guard / Preconditions (起始状态校验)
    if (this.def.preconditions) {
      const pre = this.def.preconditions(ctx);
      if (pre?.alreadySatisfied) {
        const rel = this.env.world.resources.releaseOwner(this.ownerId);
        this.env.recordEvent({
          type: 'fact',
          eventId: 'skill_already_satisfied',
          resourceDelta: rel,
        });
        this.finished = true;
        return { status: 'already_satisfied' };
      }
      if (!pre || !pre.ok) {
        const rel = this.env.world.resources.releaseOwner(this.ownerId);
        this.env.recordEvent({
          type: 'fact',
          eventId: 'precondition_failed',
          error: pre?.reason || 'precondition_failed',
          resourceDelta: rel,
        });
        this.finished = true;
        return { status: 'failed', reason: pre?.reason || 'precondition_failed' };
      }
    }

    // 3. Entry Snapshot (锁定相对锚点与起始骨骼状态)
    this._applyJointOverrides(ctx.dynamics);
    this.def.onEntry?.(ctx);

    this.breakdowns = typeof this.def.breakdowns === 'function'
      ? this.def.breakdowns(ctx)
      : (this.def.breakdowns || []);

    this.env.recordEvent({
      type: 'fact',
      eventId: 'skill_entry',
      resourceDelta: lockRes.delta,
      observed: {
        phases: this.breakdowns.map((b) => b.id),
        speed: Number(ctx.speed.toFixed(2)),
        intensity: Number(ctx.intensity.toFixed(2)),
      },
    });

    if (this.breakdowns.length === 0) {
      this.inTerminalCheck = true;
    } else {
      this._enterPhase(0, ctx);
    }

    return { status: 'running' };
  }

  _ctx() {
    const dyn = this._resolveDynamics();
    return {
      args: this.args,
      state: this.state,
      world: this.env.world,
      rig: this.env.world.rig,
      perf: this.env.world.perf,
      P: this.env.world.perf.P,
      legIk: this.env.world.legIk,
      contacts: this.env.world.contacts,
      joints: this.env.world.joints,
      bodyProfile: this.env.bodyProfile,
      speed: dyn.speed,
      intensity: dyn.intensity,
      elbowBias: dyn.elbowBias,
      dynamics: dyn,
      totalElapsed: this.totalElapsed,
      phaseElapsed: this.phaseElapsed,
      emitCue: (cueId, detail = {}) => {
        this.env.world.perf.emit('motionCue', { phase: cueId, ...detail });
        this.env.syncCtx?.emittedEvents.add(cueId);
        this.env.recordEvent({ type: 'cue', eventId: cueId, observed: detail });
      },
      emitFact: (factId, observed = null) => {
        this.env.syncCtx?.emittedEvents.add(factId);
        this.env.recordEvent({ type: 'fact', eventId: factId, observed });
      },
      addEffect: this.env.addEffect,
    };
  }

  _enterPhase(idx, ctx) {
    this.phaseIdx = idx;
    this.phaseElapsed = 0;
    this.rawPhaseElapsed = 0;
    const ph = this.breakdowns[idx];
    if (!ph) return;
    ph.onEnter?.(ctx);
    this.env.syncCtx?.enteredPhases.add(ph.id);
    this.env.recordEvent({
      type: 'fact',
      eventId: `phase_enter:${ph.id}`,
      observed: { phaseIndex: idx, totalPhases: this.breakdowns.length, label: ph.label || ph.id },
    });
  }

  currentPhaseId() {
    if (this.inTerminalCheck) return 'terminal_verify';
    return this.breakdowns[this.phaseIdx]?.id || 'entry';
  }

  progress() {
    if (this.finished) return 1;
    if (this.inTerminalCheck) return 0.98;
    const n = Math.max(1, this.breakdowns.length);
    const ph = this.breakdowns[this.phaseIdx];
    const nom = ph?.nominalDur || ph?.minDur || 0.4;
    const subU = Math.min(1, this.phaseElapsed / Math.max(0.05, nom));
    return Math.min(0.97, (Math.max(0, this.phaseIdx) + subU) / n);
  }

  canStopNow() {
    const policy = this.def.cancelPolicy || 'immediate_safe';
    if (policy === 'immediate_safe') return true;
    const ph = this.breakdowns[this.phaseIdx];
    if (!ph) return true;
    if (policy === 'at_safe_point' || policy === 'recover_before_stop') {
      if (ph.safeInterrupt !== false) return true;
      return this.phaseElapsed >= (ph.maxDur ?? 0.6);
    }
    if (policy === 'non_interruptible_segment') {
      return this.phaseElapsed >= Math.min(0.8, ph.maxDur ?? 0.6);
    }
    return true;
  }

  // Pre-Rig step: outputs desired targets / constraints for current breakdown.
  drivePreRig(dt, cancelling = false) {
    if (this.finished) return;
    const ctx = this._ctx();
    ctx.cancelling = cancelling;
    this._applyJointOverrides(ctx.dynamics);

    const effSpeed = ctx.speed;
    const scaledDt = dt * effSpeed;
    this.totalElapsed += dt;
    this.scaledTotalElapsed += scaledDt;
    this.rawPhaseElapsed += dt;
    this.phaseElapsed += scaledDt;
    ctx.phaseElapsed = this.phaseElapsed;

    // Adapt spring half-lives when speed !== 1 so fast actions don't lag and slow-motion glides smoothly
    if (Math.abs(effSpeed - 1.0) > 0.03) {
      const hlK = 1 / Math.sqrt(effSpeed);
      const P = ctx.P;
      for (const k of ['body', 'head', 'hand', 'finger', 'sh', 'pole', 'gazeHead']) {
        if (P.hl[k]) P.hl[k] *= hlK;
      }
      if (ctx.legIk.enabled) ctx.legIk.rootHl = 0.06 * hlK;
    } else if (ctx.legIk.enabled) {
      ctx.legIk.rootHl = 0.06;
    }

    if (this.inTerminalCheck) {
      this.def.terminal?.holdDrive?.(ctx, scaledDt);
      return;
    }

    const ph = this.breakdowns[this.phaseIdx];
    if (!ph) return;
    const nom = Math.max(1e-4, ph.nominalDur ?? ph.minDur ?? 0.4);
    const u = Math.min(1, this.phaseElapsed / nom);
    ph.drive?.(ctx, u, scaledDt);
  }

  // Post-Rig step: measures ACTUAL solved bones/objects/contacts and advances breakdowns or commits terminal!
  evaluatePostRig() {
    if (this.finished) return { status: 'succeeded' };
    const ctx = this._ctx();

    // Skill-level timeout guard (scaled generously for slow-motion runs)
    const maxTimeout = (this.def.timeout ?? 25) / Math.min(1, ctx.speed);
    if (this.totalElapsed > maxTimeout) {
      return this._fail(ctx, 'skill_timeout');
    }

    if (!this.inTerminalCheck) {
      const ph = this.breakdowns[this.phaseIdx];
      if (!ph) {
        this.inTerminalCheck = true;
      } else {
        if (ph.checkError) {
          const err = ph.checkError(ctx);
          if (err) return this._fail(ctx, err);
        }

        const minDur = ph.minDur ?? ph.nominalDur ?? 0.1;
        const maxDur = ph.maxDur ?? Math.max(minDur + 1.2, minDur * 2.5);
        const guardOk = ph.guard ? ph.guard(ctx, this.phaseElapsed) : (this.phaseElapsed >= minDur);

        if (this.phaseElapsed >= minDur && guardOk) {
          ph.onExit?.(ctx);
          if (this.phaseIdx + 1 < this.breakdowns.length) {
            this._enterPhase(this.phaseIdx + 1, ctx);
          } else {
            this.inTerminalCheck = true;
            this.phaseElapsed = 0;
            this.rawPhaseElapsed = 0;
          }
        } else if (this.phaseElapsed >= maxDur) {
          return this._fail(ctx, ph.timeoutReason || 'phase_guard_timeout');
        }
      }
    }

    if (this.inTerminalCheck) {
      const term = this.def.terminal || {};
      if (term.checkError) {
        const err = term.checkError(ctx);
        if (err) return this._fail(ctx, err);
      }
      const neededTicks = term.stabilityTicks ?? 1;
      const ok = term.predicate ? term.predicate(ctx) : true;
      if (ok) {
        this.terminalStableTicks++;
        if (this.terminalStableTicks >= neededTicks) {
          term.commit?.(ctx);
          this._clearJointOverrides();
          if (ctx.legIk.enabled) ctx.legIk.rootHl = 0.06;
          const rel = this.env.world.resources.releaseOwner(this.ownerId);
          this.env.recordEvent({
            type: 'fact',
            eventId: 'skill_committed',
            resourceDelta: rel,
            observed: term.observe ? term.observe(ctx) : null,
          });
          this.finished = true;
          return { status: 'succeeded' };
        }
      } else {
        this.terminalStableTicks = 0;
        if (this.rawPhaseElapsed > (term.timeout ?? 1.5) / Math.min(1, ctx.speed)) {
          return this._fail(ctx, term.failReason || 'postcondition_not_met');
        }
      }
    }

    return { status: 'running' };
  }

  _fail(ctx, reason) {
    this._clearJointOverrides();
    if (ctx.legIk.enabled) ctx.legIk.rootHl = 0.06;
    this.def.cleanup?.(ctx, { completed: false, reason });
    const rel = this.env.world.resources.releaseOwner(this.ownerId);
    this.env.recordEvent({
      type: 'fact',
      eventId: 'skill_failed',
      error: reason,
      resourceDelta: rel,
    });
    this.finished = true;
    return { status: 'failed', reason };
  }

  abortCleanly(reason = 'cancelled') {
    if (this.finished) return;
    const ctx = this._ctx();
    this._clearJointOverrides();
    if (ctx.legIk.enabled) ctx.legIk.rootHl = 0.06;
    this.def.cleanup?.(ctx, { completed: false, reason });
    const rel = this.env.world.resources.releaseOwner(this.ownerId);
    this.env.recordEvent({
      type: 'fact',
      eventId: 'skill_aborted',
      error: reason,
      resourceDelta: rel,
    });
    this.finished = true;
  }
}

export class SkillRegistry {
  constructor() {
    this.skills = new Map();
  }

  register(def) {
    if (!def || !def.id) throw new Error('Skill definition missing id');
    this.skills.set(def.id, def);
    return this;
  }

  get(id) {
    return this.skills.get(id) || null;
  }

  list() {
    return [...this.skills.values()].map((d) => ({
      id: d.id,
      category: d.category || 'general',
      zh: d.zh || d.id,
      cancelPolicy: d.cancelPolicy || 'immediate_safe',
      capabilities: d.capabilities || [],
    }));
  }

  instantiate(id, args, env) {
    const def = this.skills.get(id);
    if (!def) throw new Error(`Unknown skill: ${id}`);
    return new SegmentedSkillInstance(def, args, env);
  }
}
