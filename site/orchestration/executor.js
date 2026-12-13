// Deterministic 60 Hz Task Executor & Orchestrator (Spec §2, §5, §6, §7).
// Executes structured JSON plans over segmented skills (Entry -> Breakdowns -> Terminal),
// enforces resource locks, supports BML-style `startWhen` co-articulation triggers,
// handles safe-point / recovery cancellations, and records full inspectable traces.
import { applyTwistedPerfunctoryModifier, clearTwistedPerfunctoryModifier } from '../motions/horror-storyline-suite.js';
import { compilePlanInput } from './dsl.js';
import { evaluatePredicate } from './predicates.js';
import { validatePlan } from './schema.js';

let _runSeq = 1;

export class PlanExecutor {
  constructor({ world, skillRegistry, bodyProfile }) {
    this.world = world;
    this.skills = skillRegistry;
    this.bodyProfile = bodyProfile;
    this.currentRun = null;
    this.history = new Map();
  }

  validate(plan) {
    return validatePlan(plan, {
      skillRegistry: this.skills,
      world: this.world,
      bodyProfile: this.bodyProfile,
    });
  }

  startPlan(rawPlan, opts = {}) {
    // Capture C1 momentum before preempting any in-flight run so reactive interrupts never snap or freeze!
    if (this.currentRun && !this.currentRun.settled) {
      this.world.continuity?.captureHandoff(this.world.perf?.P, 0.28);
      this._finalizeRun(this.currentRun, 'cancelled', 'superseded_by_new_plan');
    } else if (opts.smoothEntry) {
      this.world.continuity?.captureHandoff(this.world.perf?.P, 0.24);
    }

    let plan = rawPlan;
    try {
      if (Array.isArray(rawPlan) || typeof rawPlan === 'string' || (rawPlan && typeof rawPlan === 'object')) {
        plan = compilePlanInput(rawPlan);
      }
    } catch (_) {
      plan = rawPlan;
    }

    const runId = opts.runId || `${plan?.id || 'plan'}-${String(_runSeq++).padStart(3, '0')}`;
    const check = this.validate(plan);

    let resolvePromise;
    const resultPromise = new Promise((res) => { resolvePromise = res; });

    const run = {
      id: runId,
      planId: plan?.id || 'invalid',
      seed: opts.seed ?? this.world.seed ?? 42,
      tick: 0,
      simTime: 0,
      status: 'running',
      cancelRequested: false,
      cancelTick: null,
      recoveringCancel: false,
      alreadySatisfied: false,
      settled: false,
      failedNode: null,
      reason: null,
      effects: [],
      checkpoints: [],
      retries: 0,
      events: [],
      nodeStates: new Map(),
      activeSkills: new Set(),
      resolve: resolvePromise,
      result: resultPromise,
      finalReport: null,
      plan,
      twistedPerfunctory: Boolean(plan?.twistedPerfunctory || plan?.variant === 'anomaly' || opts?.variant === 'anomaly'),
      rootRuntime: null,
    };

    this.history.set(runId, run);

    if (!check.valid) {
      this._recordEvent(run, {
        nodeId: 'root',
        type: 'fact',
        eventId: 'plan_rejected',
        error: check.errors.join('; '),
      });
      this._finalizeRun(run, 'rejected', check.errors[0] || 'validation_failed');
      return { id: runId, result: resultPromise, validation: check };
    }

    this.world.continuity?.resetTelemetry();
    this.world.onPlanStart(run);
    let autoId = 1;
    const rootDyn = { speed: plan.dynamics?.speed ?? 1, intensity: plan.dynamics?.intensity ?? 1, elbowBias: plan.dynamics?.elbowBias ?? null, elbowSwivelDeg: plan.dynamics?.elbowSwivelDeg ?? null, jointLimits: { ...(plan.dynamics?.jointLimits || {}) } };
    run.rootRuntime = this._buildRuntimeNode(plan.root, () => `n${String(autoId++).padStart(2, '0')}`, run, rootDyn);
    this.currentRun = run;

    this._recordEvent(run, {
      nodeId: run.rootRuntime.nodeId,
      type: 'fact',
      eventId: 'plan_started',
      observed: this.world.observeSummary(),
    });

    return { id: runId, result: resultPromise, validation: check };
  }

  cancel(runId = null) {
    const run = runId ? this.history.get(runId) : this.currentRun;
    if (!run || run.settled) return false;
    if (!run.cancelRequested) {
      run.cancelRequested = true;
      run.cancelTick = run.tick;
      this._recordEvent(run, {
        nodeId: 'runtime',
        type: 'fact',
        eventId: 'cancel_requested',
        observed: this.world.observeSummary(),
      });
    }
    return true;
  }

  getTrace(runId = null) {
    const run = runId ? this.history.get(runId) : (this.currentRun || [...this.history.values()].pop());
    if (!run) return null;
    return {
      runId: run.id,
      planId: run.planId,
      fixture: this.world.fixtureId,
      seed: run.seed,
      status: run.status,
      ticks: run.tick,
      simTime: Number(run.simTime.toFixed(4)),
      effects: [...run.effects],
      checkpoints: [...run.checkpoints],
      nodes: [...run.nodeStates.values()],
      events: [...run.events],
      result: run.finalReport,
    };
  }

  // Phase 1 of frame: advance plan tree and let active skills output desired targets / constraints.
  stepPreRig(dt, poseArg = null) {
    const run = this.currentRun;
    if (!run || run.settled) return;

    run.tick++;
    run.simTime += dt;
    this.world.tick = run.tick;
    this.world.simTime = run.simTime;

    // Handle cancellation request with safe-point & recovery policy!
    if (run.cancelRequested) {
      let waitingSafePoint = false;
      for (const skNode of [...run.activeSkills]) {
        if (!skNode.canStopNow(this.world)) {
          waitingSafePoint = true;
          skNode.drivePreRig(dt, true);
        } else {
          skNode.abortCleanly('cancelled');
          run.activeSkills.delete(skNode);
        }
      }
      if (!waitingSafePoint) {
        // Perform immediate postural stabilization (release temporary grasps/locks, preserve moved world objects).
        this.world.stabilizeOnCancel();
        this._finalizeRun(run, 'cancelled', 'user_cancelled');
      }
      return;
    }

    this._tickNodePre(run.rootRuntime, dt, run, null);
    const poseObj = poseArg || this.world?.perf?.P;
    if (run.twistedPerfunctory && poseObj) {
      const activeSkillIds = [...run.activeSkills].map((sk) => sk.skill?.id || sk.spec?.id).filter(Boolean);
      applyTwistedPerfunctoryModifier(this.world, poseObj, { activeSkillIds });
    }
  }

  // Phase 2 of frame: called AFTER rig.update() and world matrix refresh to measure true facts & advance phases/nodes!
  stepPostRig(dt) {
    const run = this.currentRun;
    if (!run || run.settled || run.cancelRequested) return;

    const out = this._tickNodePost(run.rootRuntime, dt, run, null);
    if (out.state === 'running') return;

    if (out.state === 'succeeded') {
      if (run.alreadySatisfied) {
        this._finalizeRun(run, 'already_satisfied', null);
        return;
      }
      // Verify root plan postconditions against observed world state!
      const post = run.plan.postconditions || [];
      for (let i = 0; i < post.length; i++) {
        if (!evaluatePredicate(post[i], this.world)) {
          const finalStatus = run.effects.length > 0 ? 'partial' : 'failed';
          this._finalizeRun(run, finalStatus, `postcondition_failed_${i}`, 'root');
          return;
        }
      }
      this._finalizeRun(run, 'succeeded', null);
    } else if (out.state === 'failed') {
      const finalStatus = run.effects.length > 0 ? 'partial' : 'failed';
      this._finalizeRun(run, finalStatus, out.reason || 'skill_failed', out.failedNode);
    }
  }

  _buildRuntimeNode(spec, nextId, run, parentDyn = { speed: 1, intensity: 1, elbowBias: null, elbowSwivelDeg: null, jointLimits: {} }) {
    const nodeId = spec.nodeId || (spec.type === 'skill' ? `${spec.id}_${nextId()}` : `${spec.type}_${nextId()}`);
    const sd = spec.dynamics || {};
    const nodeDyn = {
      speed: (parentDyn.speed ?? 1) * (sd.speed ?? 1) * (spec.speed ?? 1),
      intensity: (parentDyn.intensity ?? 1) * (sd.intensity ?? 1) * (spec.intensity ?? 1),
      elbowBias: spec.elbowBias ?? sd.elbowBias ?? parentDyn.elbowBias ?? null,
      elbowSwivelDeg: spec.elbowSwivelDeg ?? sd.elbowSwivelDeg ?? parentDyn.elbowSwivelDeg ?? null,
      jointLimits: {
        ...(parentDyn.jointLimits || {}),
        ...(sd.jointLimits || {}),
        ...(spec.jointLimits || {}),
      },
    };
    const rt = {
      nodeId,
      trackId: spec.trackId || nodeId,
      spec,
      type: spec.type,
      nodeDynamics: nodeDyn,
      state: 'pending', // pending | waiting_sync | running | succeeded | failed | cancelled
      phase: null,
      progress: 0,
      attempts: 0,
      reason: null,
      failedNode: null,
      elapsed: 0,
      children: [],
      branchChosen: null,
      skillInst: null,
    };

    if (Array.isArray(spec.children)) {
      rt.children = spec.children.map((c) => this._buildRuntimeNode(c, nextId, run, nodeDyn));
    } else if (Array.isArray(spec.branches)) {
      rt.children = spec.branches.map((c) => this._buildRuntimeNode(c, nextId, run, nodeDyn));
    } else if (spec.child) {
      rt.child = this._buildRuntimeNode(spec.child, nextId, run, nodeDyn);
      if (spec.recovery) rt.recovery = this._buildRuntimeNode(spec.recovery, nextId, run, nodeDyn);
    } else if (spec.type === 'if' || spec.type === 'condition') {
      rt.thenNode = this._buildRuntimeNode(spec.then, nextId, run, nodeDyn);
      rt.elseNode = spec.else ? this._buildRuntimeNode(spec.else, nextId, run, nodeDyn) : null;
    }

    this._syncNodeSummary(run, rt);
    return rt;
  }

  _resetSubtree(rt, run) {
    if (rt.skillInst) {
      rt.skillInst.abortCleanly('reset');
      run.activeSkills.delete(rt.skillInst);
      rt.skillInst = null;
    }
    rt.state = 'pending';
    rt.phase = null;
    rt.progress = 0;
    rt.reason = null;
    rt.failedNode = null;
    rt.elapsed = 0;
    rt.branchChosen = null;
    for (const ch of rt.children || []) this._resetSubtree(ch, run);
    if (rt.child) this._resetSubtree(rt.child, run);
    if (rt.recovery) this._resetSubtree(rt.recovery, run);
    if (rt.thenNode) this._resetSubtree(rt.thenNode, run);
    if (rt.elseNode) this._resetSubtree(rt.elseNode, run);
    this._syncNodeSummary(run, rt);
  }

  _abortSubtree(rt, run, reason = 'cancelled') {
    if (rt.skillInst) {
      rt.skillInst.abortCleanly(reason);
      run.activeSkills.delete(rt.skillInst);
      rt.skillInst = null;
    }
    if (rt.state === 'running' || rt.state === 'waiting_sync') {
      rt.state = 'cancelled';
      this._syncNodeSummary(run, rt);
    }
    for (const ch of rt.children || []) this._abortSubtree(ch, run, reason);
    if (rt.child) this._abortSubtree(rt.child, run, reason);
    if (rt.recovery) this._abortSubtree(rt.recovery, run, reason);
    if (rt.thenNode) this._abortSubtree(rt.thenNode, run, reason);
    if (rt.elseNode) this._abortSubtree(rt.elseNode, run, reason);
  }

  _checkStartWhen(childRt, syncCtx, world) {
    const sw = childRt.spec.startWhen;
    if (!sw) return true;
    const spd = (world.dynamics?.speed ?? 1) * (childRt.nodeDynamics?.speed ?? 1);
    if (typeof sw.delay === 'number' && syncCtx.elapsed * spd >= sw.delay) return true;
    if (sw.event && syncCtx.emittedEvents.has(sw.event)) return true;
    if (sw.phase && syncCtx.enteredPhases.has(sw.phase)) return true;
    if (sw.predicate && evaluatePredicate(sw.predicate, world)) return true;
    if (sw.atProgress) {
      const sibling = syncCtx.tracks.get(sw.atProgress.track);
      if (sibling && (sibling.progress >= sw.atProgress.u || sibling.state === 'succeeded')) return true;
    }
    // Fallback if primary/all previously running siblings already finished so synced track isn't orphaned!
    if (sw.fallbackOnPrimaryDone !== false && syncCtx.primaryDone) return true;
    return false;
  }

  _collectNodeResources(spec) {
    if (!spec || typeof spec !== 'object') return [];
    if (spec.type === 'skill') {
      const def = this.skills.get(spec.id);
      if (!def) return [];
      return typeof def.resources === 'function' ? def.resources(spec.args || {}, { world: this.world }) : (def.resources || []);
    }
    if (Array.isArray(spec.children) && spec.children.length > 0) {
      if (spec.type === 'sequence' || spec.type === 'flow') return this._collectNodeResources(spec.children[0]);
      return spec.children.flatMap((c) => this._collectNodeResources(c));
    }
    return [];
  }

  _canPrewarmWithoutConflict(childRt) {
    const needed = this._collectNodeResources(childRt.spec);
    if (needed.length === 0) return true;
    const snap = this.world.resources.snapshot();
    for (const r of needed) {
      const id = typeof r === 'string' ? r : r.id;
      if (id && Object.hasOwn(snap, id)) return false;
    }
    return true;
  }

  _tickNodePre(rt, dt, run, syncCtx) {
    if (rt.state === 'succeeded' || rt.state === 'failed' || rt.state === 'cancelled') return;

    if (rt.state === 'pending') {
      if (syncCtx && rt.spec.startWhen && !this._checkStartWhen(rt, syncCtx, this.world)) {
        rt.state = 'waiting_sync';
        this._syncNodeSummary(run, rt);
        return;
      }
      rt.state = 'running';
      rt.attempts++;
      this._syncNodeSummary(run, rt);
    } else if (rt.state === 'waiting_sync') {
      if (!this._checkStartWhen(rt, syncCtx, this.world)) return;
      rt.state = 'running';
      rt.attempts++;
      this._recordEvent(run, {
        nodeId: rt.nodeId,
        type: 'fact',
        eventId: 'sync_trigger_fired',
      });
      this._syncNodeSummary(run, rt);
    }

    rt.elapsed += dt;

    switch (rt.type) {
      case 'sequence': {
        for (const ch of rt.children) {
          if (ch.state === 'succeeded') continue;
          this._tickNodePre(ch, dt, run, syncCtx);
          break;
        }
        break;
      }
      case 'flow': {
        const defaultOverlap = typeof rt.spec.overlap === 'number' ? rt.spec.overlap : 0.22;
        for (let i = 0; i < rt.children.length; i++) {
          const ch = rt.children[i];
          if (ch.state === 'succeeded') continue;
          this._tickNodePre(ch, dt, run, syncCtx);

          // Phase 2 Continuous Overlap Lookahead: if current node is in its closing window,
          // pre-warm the next node immediately if resources are disjoint, or prepare C1 handoff!
          const next = rt.children[i + 1];
          if (next && (next.state === 'pending' || next.state === 'running')) {
            const ov = typeof next.spec.overlap === 'number' ? next.spec.overlap : defaultOverlap;
            if (next.state === 'running') {
              this._tickNodePre(next, dt, run, syncCtx);
            } else if (ov > 0 && (ch.progress || 0) >= 1 - ov && this._canPrewarmWithoutConflict(next)) {
              this._tickNodePre(next, dt, run, syncCtx);
            }
          }
          break;
        }
        break;
      }
      case 'parallel':
      case 'synchronize': {
        if (!rt.syncCtx) {
          rt.syncCtx = {
            elapsed: 0,
            emittedEvents: new Set(),
            enteredPhases: new Set(),
            tracks: new Map(rt.children.map((c) => [c.trackId, c])),
            primaryDone: false,
          };
        }
        rt.syncCtx.elapsed += dt;
        rt.syncCtx.primaryDone = rt.children[0]?.state === 'succeeded';
        for (const ch of rt.children) {
          if (ch.state !== 'succeeded' && ch.state !== 'failed' && ch.state !== 'cancelled') {
            this._tickNodePre(ch, dt, run, rt.syncCtx);
          }
        }
        break;
      }
      case 'if':
      case 'condition': {
        if (!rt.branchChosen) {
          const cond = evaluatePredicate(rt.spec.predicate, this.world);
          rt.branchChosen = cond ? 'then' : 'else';
          this._recordEvent(run, {
            nodeId: rt.nodeId,
            type: 'fact',
            eventId: 'condition_evaluated',
            observed: { predicateOp: rt.spec.predicate.op, value: cond },
          });
        }
        const target = rt.branchChosen === 'then' ? rt.thenNode : rt.elseNode;
        if (target) this._tickNodePre(target, dt, run, syncCtx);
        break;
      }
      case 'skill': {
        if (!rt.skillInst) {
          rt.skillInst = this.skills.instantiate(rt.spec.id, rt.spec.args || {}, {
            nodeId: rt.nodeId,
            run,
            world: this.world,
            bodyProfile: this.bodyProfile,
            syncCtx,
            nodeDynamics: rt.nodeDynamics,
            recordEvent: (ev) => this._recordEvent(run, { nodeId: rt.nodeId, skillId: rt.spec.id, ...ev }),
            addEffect: (eff) => { if (!run.effects.includes(eff)) run.effects.push(eff); },
          });
          const startRes = rt.skillInst.begin();
          if (startRes.status === 'already_satisfied') {
            rt.phase = 'already_satisfied';
            rt.progress = 1;
            rt._instantDone = 'already_satisfied';
            if (rt.spec.id === 'report_already_satisfied') run.alreadySatisfied = true;
            return;
          }
          if (startRes.status === 'failed') {
            rt.reason = startRes.reason || 'precondition_failed';
            rt.failedNode = rt.nodeId;
            rt._instantDone = 'failed';
            return;
          }
          run.activeSkills.add(rt.skillInst);
        }
        rt.skillInst.drivePreRig(dt, false);
        rt.phase = rt.skillInst.currentPhaseId();
        rt.progress = rt.skillInst.progress();
        this._syncNodeSummary(run, rt);
        break;
      }
      case 'repeat': {
        if (rt.iterCount == null) rt.iterCount = 0;
        this._tickNodePre(rt.child, dt, run, syncCtx);
        break;
      }
      case 'retry': {
        if (rt._runningRecovery && rt.recovery) {
          this._tickNodePre(rt.recovery, dt, run, syncCtx);
        } else {
          this._tickNodePre(rt.child, dt, run, syncCtx);
        }
        break;
      }
      case 'fallback': {
        if (rt.branchIdx == null) rt.branchIdx = 0;
        const cur = rt.children[rt.branchIdx];
        if (cur) this._tickNodePre(cur, dt, run, syncCtx);
        break;
      }
      case 'checkpoint':
      case 'wait_until':
      case 'hold':
        break;
      default:
        break;
    }
  }

  _tickNodePost(rt, dt, run, syncCtx) {
    if (rt.state === 'waiting_sync') return { state: 'running' };
    if (rt.state === 'succeeded' || rt.state === 'failed' || rt.state === 'cancelled') return rt;

    switch (rt.type) {
      case 'checkpoint': {
        const snap = {
          name: rt.spec.name,
          tick: run.tick,
          simTime: Number(run.simTime.toFixed(3)),
          observed: this.world.observeSummary(),
        };
        run.checkpoints.push(snap);
        this._recordEvent(run, { nodeId: rt.nodeId, type: 'fact', eventId: `checkpoint:${rt.spec.name}`, observed: snap.observed });
        rt.state = 'succeeded';
        rt.progress = 1;
        this._syncNodeSummary(run, rt);
        return rt;
      }
      case 'wait_until': {
        if (evaluatePredicate(rt.spec.predicate, this.world)) {
          rt.state = 'succeeded';
          rt.progress = 1;
          this._recordEvent(run, { nodeId: rt.nodeId, type: 'fact', eventId: 'wait_satisfied' });
        } else if (rt.elapsed >= rt.spec.timeout) {
          rt.state = 'failed';
          rt.reason = 'wait_timeout';
          rt.failedNode = rt.nodeId;
          this._recordEvent(run, { nodeId: rt.nodeId, type: 'fact', eventId: 'wait_timeout', error: 'wait_timeout' });
        }
        this._syncNodeSummary(run, rt);
        return rt;
      }
      case 'hold': {
        const durDone = typeof rt.spec.duration === 'number' && rt.elapsed >= rt.spec.duration;
        const predDone = rt.spec.until && evaluatePredicate(rt.spec.until, this.world);
        if (durDone || predDone) {
          rt.state = 'succeeded';
          rt.progress = 1;
        } else if (rt.spec.timeout && rt.elapsed >= rt.spec.timeout) {
          rt.state = 'failed';
          rt.reason = 'hold_timeout';
          rt.failedNode = rt.nodeId;
        }
        this._syncNodeSummary(run, rt);
        return rt;
      }
      case 'if':
      case 'condition': {
        const target = rt.branchChosen === 'then' ? rt.thenNode : rt.elseNode;
        if (!target) {
          rt.state = 'succeeded';
          rt.progress = 1;
          this._syncNodeSummary(run, rt);
          return rt;
        }
        const sub = this._tickNodePost(target, dt, run, syncCtx);
        if (sub.state === 'succeeded') {
          rt.state = 'succeeded';
          rt.progress = 1;
        } else if (sub.state === 'failed') {
          rt.state = 'failed';
          rt.reason = sub.reason;
          rt.failedNode = sub.failedNode;
        }
        this._syncNodeSummary(run, rt);
        return rt;
      }
      case 'flow': {
        let doneCount = 0;
        let failedChild = null;
        let activeProgressSum = 0;
        for (let i = 0; i < rt.children.length; i++) {
          const ch = rt.children[i];
          if (ch.state === 'succeeded') {
            doneCount++;
            continue;
          }
          if (ch.state === 'running') {
            const sub = this._tickNodePost(ch, dt, run, syncCtx);
            if (sub.state === 'succeeded') {
              doneCount++;
              // Capture C1 Hermite velocity handoff into the next child so limbs never stop at zero velocity!
              if (i + 1 < rt.children.length && rt.children[i + 1].state === 'pending') {
                this.world.continuity?.captureHandoff(this.world.perf?.P, 0.22);
              }
            } else if (sub.state === 'failed' && !failedChild) {
              failedChild = sub;
            } else {
              activeProgressSum += ch.progress || 0;
            }
          }
        }
        if (failedChild) {
          for (const ch of rt.children) {
            if (ch !== failedChild && ch.state === 'running') this._abortSubtree(ch, run, 'flow_sibling_failed');
          }
          rt.state = 'failed';
          rt.reason = failedChild.reason;
          rt.failedNode = failedChild.failedNode;
        } else if (doneCount === rt.children.length) {
          rt.state = 'succeeded';
          rt.progress = 1;
        } else {
          rt.progress = Math.min(0.99, (doneCount + activeProgressSum) / rt.children.length);
        }
        this._syncNodeSummary(run, rt);
        return rt;
      }
      case 'sequence': {
        let doneCount = 0;
        for (const ch of rt.children) {
          if (ch.state === 'succeeded') {
            doneCount++;
            continue;
          }
          const sub = this._tickNodePost(ch, dt, run, syncCtx);
          if (sub.state === 'succeeded') {
            doneCount++;
            rt.progress = doneCount / rt.children.length;
            if (doneCount === rt.children.length) {
              rt.state = 'succeeded';
              rt.progress = 1;
            }
          } else if (sub.state === 'failed') {
            rt.state = 'failed';
            rt.reason = sub.reason;
            rt.failedNode = sub.failedNode;
          } else {
            rt.progress = (doneCount + (ch.progress || 0)) / rt.children.length;
          }
          break;
        }
        this._syncNodeSummary(run, rt);
        return rt;
      }
      case 'parallel':
      case 'synchronize': {
        if (rt.spec.timeout && rt.elapsed >= rt.spec.timeout) {
          for (const ch of rt.children) this._abortSubtree(ch, run, 'sync_timeout');
          rt.state = 'failed';
          rt.reason = 'synchronize_timeout';
          rt.failedNode = rt.nodeId;
          this._syncNodeSummary(run, rt);
          return rt;
        }
        const join = rt.spec.join || 'all';
        let succeededCount = 0;
        let failedChild = null;
        for (const ch of rt.children) {
          const sub = this._tickNodePost(ch, dt, run, rt.syncCtx);
          if (sub.state === 'succeeded') succeededCount++;
          else if (sub.state === 'failed' && !failedChild) failedChild = sub;
        }
        if (rt.syncCtx) rt.syncCtx.primaryDone = rt.children[0]?.state === 'succeeded';

        if (failedChild) {
          for (const ch of rt.children) {
            if (ch !== failedChild) this._abortSubtree(ch, run, 'sibling_failed');
          }
          rt.state = 'failed';
          rt.reason = failedChild.reason;
          rt.failedNode = failedChild.failedNode;
        } else if (
          (join === 'all' && succeededCount === rt.children.length) ||
          (join === 'any' && succeededCount >= 1) ||
          (join === 'primary' && rt.children[0]?.state === 'succeeded')
        ) {
          for (const ch of rt.children) {
            if (ch.state !== 'succeeded') this._abortSubtree(ch, run, 'join_satisfied');
          }
          rt.state = 'succeeded';
          rt.progress = 1;
        } else {
          rt.progress = succeededCount / rt.children.length;
        }
        this._syncNodeSummary(run, rt);
        return rt;
      }
      case 'repeat': {
        const sub = this._tickNodePost(rt.child, dt, run, syncCtx);
        if (sub.state === 'failed') {
          rt.state = 'failed';
          rt.reason = sub.reason;
          rt.failedNode = sub.failedNode;
        } else if (sub.state === 'succeeded') {
          rt.iterCount = (rt.iterCount || 0) + 1;
          const hitMaxCount = rt.spec.maxTimes && rt.iterCount >= rt.spec.maxTimes;
          const hitMaxTime = rt.spec.maxDuration && rt.elapsed >= rt.spec.maxDuration;
          const hitUntil = rt.spec.until && evaluatePredicate(rt.spec.until, this.world);
          if (hitUntil || hitMaxCount || hitMaxTime) {
            rt.state = 'succeeded';
            rt.progress = 1;
          } else {
            this._resetSubtree(rt.child, run);
          }
        }
        this._syncNodeSummary(run, rt);
        return rt;
      }
      case 'retry': {
        if (rt._runningRecovery && rt.recovery) {
          const recOut = this._tickNodePost(rt.recovery, dt, run, syncCtx);
          if (recOut.state === 'succeeded') {
            rt._runningRecovery = false;
            this._resetSubtree(rt.child, run);
          } else if (recOut.state === 'failed') {
            rt.state = 'failed';
            rt.reason = recOut.reason;
            rt.failedNode = recOut.failedNode;
          }
          this._syncNodeSummary(run, rt);
          return rt;
        }
        const sub = this._tickNodePost(rt.child, dt, run, syncCtx);
        if (sub.state === 'succeeded') {
          rt.state = 'succeeded';
          rt.progress = 1;
        } else if (sub.state === 'failed') {
          rt.retryUsed = (rt.retryUsed || 0) + 1;
          const allowedErr = !rt.spec.recoverableErrors || rt.spec.recoverableErrors.includes(sub.reason);
          if (allowedErr && rt.retryUsed < rt.spec.maxAttempts) {
            run.retries++;
            this._recordEvent(run, {
              nodeId: rt.nodeId,
              type: 'fact',
              eventId: 'retry_attempt',
              error: sub.reason,
              observed: { attempt: rt.retryUsed + 1, maxAttempts: rt.spec.maxAttempts },
            });
            if (rt.recovery) {
              this._resetSubtree(rt.recovery, run);
              rt._runningRecovery = true;
            } else {
              this._resetSubtree(rt.child, run);
            }
          } else {
            rt.state = 'failed';
            rt.reason = sub.reason;
            rt.failedNode = sub.failedNode;
          }
        }
        this._syncNodeSummary(run, rt);
        return rt;
      }
      case 'fallback': {
        const cur = rt.children[rt.branchIdx || 0];
        const sub = this._tickNodePost(cur, dt, run, syncCtx);
        if (sub.state === 'succeeded') {
          rt.state = 'succeeded';
          rt.progress = 1;
        } else if (sub.state === 'failed') {
          const nextIdx = (rt.branchIdx || 0) + 1;
          if (nextIdx < rt.children.length) {
            rt.branchIdx = nextIdx;
            this._recordEvent(run, {
              nodeId: rt.nodeId,
              type: 'fact',
              eventId: 'fallback_switch',
              error: sub.reason,
              observed: { branchIndex: nextIdx },
            });
          } else {
            rt.state = 'failed';
            rt.reason = sub.reason;
            rt.failedNode = sub.failedNode;
          }
        }
        this._syncNodeSummary(run, rt);
        return rt;
      }
      case 'skill': {
        if (rt._instantDone === 'already_satisfied') {
          rt.state = 'succeeded';
          rt.progress = 1;
          this._syncNodeSummary(run, rt);
          return rt;
        }
        if (rt._instantDone === 'failed') {
          rt.state = 'failed';
          this._syncNodeSummary(run, rt);
          return rt;
        }
        if (!rt.skillInst) return rt;

        const out = rt.skillInst.evaluatePostRig(dt);
        rt.phase = rt.skillInst.currentPhaseId();
        rt.progress = rt.skillInst.progress();

        if (out.status === 'succeeded') {
          run.activeSkills.delete(rt.skillInst);
          rt.state = 'succeeded';
          rt.progress = 1;
        } else if (out.status === 'failed') {
          run.activeSkills.delete(rt.skillInst);
          rt.state = 'failed';
          rt.reason = out.reason || 'skill_error';
          rt.failedNode = rt.nodeId;
        }
        this._syncNodeSummary(run, rt);
        return rt;
      }
      default:
        return rt;
    }
  }

  _syncNodeSummary(run, rt) {
    run.nodeStates.set(rt.nodeId, {
      nodeId: rt.nodeId,
      type: rt.type,
      skillId: rt.spec.id || null,
      state: rt.state,
      phase: rt.phase,
      progress: Number((rt.progress || 0).toFixed(3)),
      attempts: rt.attempts,
      reason: rt.reason,
    });
  }

  _recordEvent(run, ev) {
    const rec = {
      runId: run.id,
      tick: run.tick,
      simTime: Number(run.simTime.toFixed(4)),
      nodeId: ev.nodeId || 'root',
      skillId: ev.skillId || null,
      eventId: ev.eventId,
      type: ev.type || 'fact', // 'fact' (verified observed state) vs 'cue' (presentation timing)
      observed: ev.observed || null,
      error: ev.error || null,
      resourceDelta: ev.resourceDelta || null,
    };
    run.events.push(rec);
    // Cap event log window gracefully if very long loop runs
    if (run.events.length > 1500) run.events.shift();
    this.world.onOrchestrationEvent?.(rec);
  }

  _finalizeRun(run, status, reason = null, failedNode = null) {
    if (run.settled) return;

    // Release all active skill locks cleanly without leaking!
    for (const sk of [...run.activeSkills]) {
      sk.abortCleanly(status);
      run.activeSkills.delete(sk);
    }
    if (run.twistedPerfunctory) {
      clearTwistedPerfunctoryModifier(this.world);
    }
    const leaked = this.world.resources.releaseAll();

    // Perform safe recovery stabilization on failure/partial so character never stays frozen mid-reach!
    let recovery = null;
    if (status === 'failed' || status === 'partial' || status === 'cancelled') {
      const action = this.world.stabilizeOnCancel();
      recovery = { status: 'succeeded', action };
    }

    run.status = status;
    run.reason = reason;
    run.failedNode = failedNode || run.rootRuntime?.failedNode || null;
    run.settled = true;

    const report = {
      runId: run.id,
      planId: run.planId,
      status,
      failedNode: run.failedNode,
      reason,
      observed: this.world.observeSummary(),
      effects: [...run.effects],
      recovery,
      metrics: {
        ticks: run.tick,
        simTimeS: Number(run.simTime.toFixed(3)),
        maxContactErrorM: Number(this.world.contacts.maxObservedErrorM.toFixed(4)),
        maxFootSlipM: Number((this.world.metrics.maxFootSlipM || 0).toFixed(4)),
        maxGroundPenetrationM: Number((this.world.metrics.maxGroundPenetrationM || 0).toFixed(4)),
        retries: run.retries,
        leakedLocksCleaned: leaked.length,
        handoffCount: this.world.continuity?.telemetry.handoffCount ?? 0,
        maxDeadFreezeStreak: this.world.continuity?.telemetry.maxDeadFreezeStreak ?? 0,
      },
    };
    run.finalReport = report;

    this._recordEvent(run, {
      nodeId: 'root',
      type: 'fact',
      eventId: `plan_${status}`,
      error: reason,
      observed: report.observed,
    });

    run.resolve(report);
  }
}
