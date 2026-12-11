// Plan Schema & Static Capability/Resource Validator (Spec §5.1, §5.2).
// Supports synchronous & phase-triggered overlapping choreography (`parallel` and `synchronize` with `startWhen`).
import { compilePlanInput } from './dsl.js';
import { validatePredicateAst } from './predicates.js';
import { ResourceManager } from './resources.js';

export const ALLOWED_NODE_TYPES = new Set([
  'sequence',
  'parallel',
  'skill',
  'if',
  'condition',
  'wait_until',
  'hold',
  'repeat',
  'retry',
  'fallback',
  'checkpoint',
  'synchronize',
  'flow',
]);

const MAX_PLAN_DEPTH = 16;
const MAX_REPEAT_COUNT = 32;
const MAX_WAIT_TIMEOUT_S = 30;
const MAX_RETRY_ATTEMPTS = 4;

const VALID_ELBOW_BIASES = new Set(['natural', 'inward', 'tucked', 'outward', 'wide']);

function validateDynamicsFields(obj, path) {
  const errors = [];
  if (obj.speed != null && (typeof obj.speed !== 'number' || obj.speed < 0.2 || obj.speed > 3.0)) {
    errors.push(`${path}.speed: 必须在 [0.2, 3.0] 范围内`);
  }
  if (obj.intensity != null && (typeof obj.intensity !== 'number' || obj.intensity < 0.2 || obj.intensity > 1.85)) {
    errors.push(`${path}.intensity: 必须在 [0.2, 1.85] 范围内`);
  }
  if (obj.elbowBias != null) {
    const okStr = typeof obj.elbowBias === 'string' && VALID_ELBOW_BIASES.has(obj.elbowBias);
    const okArr = Array.isArray(obj.elbowBias) && obj.elbowBias.length === 3 && obj.elbowBias.every((n) => typeof n === 'number');
    if (!okStr && !okArr) {
      errors.push(`${path}.elbowBias: 必须是 natural/inward/tucked/outward/wide 或三维向量`);
    }
  }
  if (obj.elbowSwivelDeg != null && (typeof obj.elbowSwivelDeg !== 'number' || obj.elbowSwivelDeg < -75 || obj.elbowSwivelDeg > 90)) {
    errors.push(`${path}.elbowSwivelDeg: 必须在 [-75, 90] 度范围内`);
  }
  if (obj.jointLimits != null) {
    if (typeof obj.jointLimits !== 'object' || Array.isArray(obj.jointLimits)) {
      errors.push(`${path}.jointLimits: 必须是限位配置对象`);
    } else {
      const jl = obj.jointLimits;
      if (jl.shoulderMaxElevationDeg != null && (typeof jl.shoulderMaxElevationDeg !== 'number' || jl.shoulderMaxElevationDeg < 25 || jl.shoulderMaxElevationDeg > 178)) {
        errors.push(`${path}.jointLimits.shoulderMaxElevationDeg: 必须在 [25, 178] 度内`);
      }
      if (jl.elbowMaxFlexDeg != null && (typeof jl.elbowMaxFlexDeg !== 'number' || jl.elbowMaxFlexDeg < 30 || jl.elbowMaxFlexDeg > 158)) {
        errors.push(`${path}.jointLimits.elbowMaxFlexDeg: 必须在 [30, 158] 度内`);
      }
      if (jl.wristMaxSwingDeg != null && (typeof jl.wristMaxSwingDeg !== 'number' || jl.wristMaxSwingDeg < 15 || jl.wristMaxSwingDeg > 95)) {
        errors.push(`${path}.jointLimits.wristMaxSwingDeg: 必须在 [15, 95] 度内`);
      }
    }
  }
  return errors;
}

function validateStartWhen(sw, path) {
  const errors = [];
  if (typeof sw !== 'object' || Array.isArray(sw)) {
    errors.push(`${path}: startWhen 必须是触发器对象`);
    return errors;
  }
  const hasDelay = typeof sw.delay === 'number' && sw.delay >= 0 && sw.delay <= MAX_WAIT_TIMEOUT_S;
  const hasEvent = typeof sw.event === 'string' && sw.event.length > 0;
  const hasPhase = typeof sw.phase === 'string' && sw.phase.length > 0;
  const hasPred = sw.predicate != null;
  const hasProg = sw.atProgress != null;
  if (!hasDelay && !hasEvent && !hasPhase && !hasPred && !hasProg) {
    errors.push(`${path}: startWhen 必须指定 delay、event、phase、predicate 或 atProgress 之一`);
  }
  if (hasPred) {
    errors.push(...validatePredicateAst(sw.predicate, `${path}.predicate`));
  }
  if (hasProg) {
    const ap = sw.atProgress;
    if (!ap || typeof ap.track !== 'string' || typeof ap.u !== 'number' || ap.u < 0 || ap.u > 1) {
      errors.push(`${path}.atProgress: 必须包含 { track: string, u: 0..1 }`);
    }
  }
  return errors;
}

export function validatePlan(rawPlan, { skillRegistry, world, bodyProfile } = {}) {
  const errors = [];
  const warnings = [];

  if (!rawPlan || (typeof rawPlan !== 'object' && typeof rawPlan !== 'string')) {
    return { valid: false, errors: ['plan: 计划必须是 JSON 对象或 DSL 定义'], warnings };
  }
  let plan = rawPlan;
  try {
    if (Array.isArray(rawPlan) || typeof rawPlan === 'string' || (rawPlan && Array.isArray(rawPlan.steps) && !rawPlan.root)) {
      plan = compilePlanInput(rawPlan);
    }
  } catch (err) {
    return { valid: false, errors: [`plan.dsl: ${err.message}`], warnings };
  }
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) {
    return { valid: false, errors: ['plan: 计划必须是 JSON 对象'], warnings };
  }
  if (typeof plan.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(plan.id)) {
    errors.push('plan.id: 必须是非空字母数字/下划线/连字符字符串');
  }
  if (plan.version != null && (!Number.isInteger(plan.version) || plan.version < 1)) {
    errors.push('plan.version: 必须是正整数');
  }
  if (plan.dynamics != null) {
    if (typeof plan.dynamics !== 'object' || Array.isArray(plan.dynamics)) errors.push('plan.dynamics: 必须是对象');
    else errors.push(...validateDynamicsFields(plan.dynamics, 'plan.dynamics'));
  }
  if (!plan.root || typeof plan.root !== 'object') {
    errors.push('plan.root: 缺少根节点');
    return { valid: false, errors, warnings };
  }

  const seenNodeIds = new Set();

  function collectStaticResources(node) {
    if (!node || typeof node !== 'object') return [];
    if (node.type === 'skill' && skillRegistry) {
      const def = skillRegistry.get(node.id);
      if (def) {
        return typeof def.resources === 'function' ? def.resources(node.args || {}) : (def.resources || []);
      }
    }
    if ((node.type === 'sequence' || node.type === 'flow') && Array.isArray(node.children) && node.children.length > 0) {
      return node.children.flatMap((ch) => collectStaticResources(ch));
    }
    if ((node.type === 'parallel' || node.type === 'synchronize') && Array.isArray(node.children)) {
      return node.children.flatMap((ch) => collectStaticResources(ch));
    }
    return [];
  }

  function checkConcurrentResources(children, path) {
    const rm = new ResourceManager();
    children.forEach((ch, idx) => {
      const specs = collectStaticResources(ch);
      const res = rm.acquire(`track_${idx}`, specs);
      if (!res.ok) {
        errors.push(`${path}.children[${idx}]: 并发通道资源冲突 "${res.conflictResource}" (已被 ${res.holders.join(', ')} 占用)`);
      }
    });
  }

  function visit(node, path, depth) {
    if (depth > MAX_PLAN_DEPTH) {
      errors.push(`${path}: 计划树嵌套深度超过上限 ${MAX_PLAN_DEPTH}`);
      return;
    }
    if (!node || typeof node !== 'object' || Array.isArray(node)) {
      errors.push(`${path}: 节点必须是对象`);
      return;
    }
    if (!ALLOWED_NODE_TYPES.has(node.type)) {
      errors.push(`${path}: 不支持的节点类型 "${node.type}"`);
      return;
    }
    if (node.nodeId != null) {
      if (typeof node.nodeId !== 'string' || !node.nodeId.trim()) {
        errors.push(`${path}.nodeId: 必须是非空字符串`);
      } else if (seenNodeIds.has(node.nodeId)) {
        errors.push(`${path}.nodeId: 重复的节点 ID "${node.nodeId}"`);
      } else {
        seenNodeIds.add(node.nodeId);
      }
    }
    errors.push(...validateDynamicsFields(node, path));
    if (node.dynamics != null && typeof node.dynamics === 'object') {
      errors.push(...validateDynamicsFields(node.dynamics, `${path}.dynamics`));
    }
    if (node.startWhen != null) {
      errors.push(...validateStartWhen(node.startWhen, `${path}.startWhen`));
    }

    switch (node.type) {
      case 'sequence':
      case 'flow': {
        if (!Array.isArray(node.children) || node.children.length === 0) {
          errors.push(`${path}.children: ${node.type} 必须包含至少 1 个子节点`);
        } else {
          if (node.overlap != null && (typeof node.overlap !== 'number' || node.overlap < 0 || node.overlap > 0.55)) {
            errors.push(`${path}.overlap: 连续重叠比例必须在 [0, 0.55] 内`);
          }
          node.children.forEach((ch, idx) => visit(ch, `${path}.children[${idx}]`, depth + 1));
        }
        break;
      }
      case 'parallel': {
        if (!Array.isArray(node.children) || node.children.length < 2) {
          errors.push(`${path}.children: parallel 必须包含至少 2 个并发分支`);
        } else {
          if (node.join != null && node.join !== 'all' && node.join !== 'any') {
            errors.push(`${path}.join: 仅支持 "all" 或 "any"`);
          }
          node.children.forEach((ch, idx) => visit(ch, `${path}.children[${idx}]`, depth + 1));
          checkConcurrentResources(node.children, path);
        }
        break;
      }
      case 'synchronize': {
        if (!Array.isArray(node.children) || node.children.length < 2) {
          errors.push(`${path}.children: synchronize 至少需要 2 个协同通道`);
        } else {
          if (node.join != null && node.join !== 'all' && node.join !== 'primary') {
            errors.push(`${path}.join: synchronize 仅支持 "all" 或 "primary"`);
          }
          node.children.forEach((ch, idx) => visit(ch, `${path}.children[${idx}]`, depth + 1));
          checkConcurrentResources(node.children, path);
        }
        if (typeof node.timeout === 'number' && (node.timeout <= 0 || node.timeout > MAX_WAIT_TIMEOUT_S)) {
          errors.push(`${path}.timeout: synchronize 超时必须在 (0, ${MAX_WAIT_TIMEOUT_S}] 秒内`);
        }
        break;
      }
      case 'skill': {
        if (typeof node.id !== 'string' || !node.id) {
          errors.push(`${path}.id: skill 节点必须声明技能 ID`);
          break;
        }
        if (skillRegistry) {
          const def = skillRegistry.get(node.id);
          if (!def) {
            errors.push(`${path}.id: 未注册的技能 "${node.id}"`);
            break;
          }
          const args = node.args || {};
          if (typeof args !== 'object' || Array.isArray(args)) {
            errors.push(`${path}.args: 必须是参数对象`);
            break;
          }
          if (def.validateArgs) {
            const argErrors = def.validateArgs(args, { world, bodyProfile });
            for (const err of argErrors || []) errors.push(`${path}.args (${node.id}): ${err}`);
          }
          if (bodyProfile && Array.isArray(def.capabilities)) {
            for (const cap of def.capabilities) {
              const status = bodyProfile.capabilities?.[cap]?.status || bodyProfile.faceChannels?.[cap]?.status;
              if (status === 'unsupported') {
                errors.push(`${path} (${node.id}): 当前模型不支持所需能力 "${cap}"`);
              } else if (status === 'approximate') {
                warnings.push(`${path} (${node.id}): 能力 "${cap}" 采用近似通道执行`);
              }
            }
          }
        }
        break;
      }
      case 'if':
      case 'condition': {
        errors.push(...validatePredicateAst(node.predicate, `${path}.predicate`));
        if (!node.then) {
          errors.push(`${path}.then: 条件节点必须提供 then 分支`);
        } else {
          visit(node.then, `${path}.then`, depth + 1);
        }
        if (node.else) visit(node.else, `${path}.else`, depth + 1);
        break;
      }
      case 'wait_until': {
        errors.push(...validatePredicateAst(node.predicate, `${path}.predicate`));
        if (typeof node.timeout !== 'number' || !(node.timeout > 0) || node.timeout > MAX_WAIT_TIMEOUT_S) {
          errors.push(`${path}.timeout: wait_until 必须提供 (0, ${MAX_WAIT_TIMEOUT_S}] 秒的有限超时`);
        }
        break;
      }
      case 'hold': {
        const hasDur = typeof node.duration === 'number' && node.duration > 0 && node.duration <= MAX_WAIT_TIMEOUT_S;
        const hasUntil = node.until != null;
        if (!hasDur && !hasUntil) {
          errors.push(`${path}: hold 节点必须声明有限 duration 或 until 条件`);
        }
        if (hasUntil) {
          errors.push(...validatePredicateAst(node.until, `${path}.until`));
          if (typeof node.timeout !== 'number' || !(node.timeout > 0) || node.timeout > MAX_WAIT_TIMEOUT_S) {
            errors.push(`${path}.timeout: 带 until 的 hold 必须声明 (0, ${MAX_WAIT_TIMEOUT_S}] 秒的超时`);
          }
        }
        break;
      }
      case 'repeat': {
        const hasCount = Number.isInteger(node.maxTimes) && node.maxTimes >= 1 && node.maxTimes <= MAX_REPEAT_COUNT;
        const hasTime = typeof node.maxDuration === 'number' && node.maxDuration > 0 && node.maxDuration <= 120;
        if (!hasCount && !hasTime) {
          errors.push(`${path}: repeat 必须声明有界 maxTimes (1..${MAX_REPEAT_COUNT}) 或 maxDuration (<=120s)`);
        }
        if (node.until) errors.push(...validatePredicateAst(node.until, `${path}.until`));
        if (!node.child) {
          errors.push(`${path}.child: repeat 缺少 child 节点`);
        } else {
          visit(node.child, `${path}.child`, depth + 1);
        }
        break;
      }
      case 'retry': {
        if (!Number.isInteger(node.maxAttempts) || node.maxAttempts < 1 || node.maxAttempts > MAX_RETRY_ATTEMPTS) {
          errors.push(`${path}.maxAttempts: retry 次数必须在 1..${MAX_RETRY_ATTEMPTS} 之间`);
        }
        if (node.recoverableErrors && !Array.isArray(node.recoverableErrors)) {
          errors.push(`${path}.recoverableErrors: 必须是错误码字符串数组`);
        }
        if (!node.child) {
          errors.push(`${path}.child: retry 缺少 child 节点`);
        } else {
          visit(node.child, `${path}.child`, depth + 1);
        }
        if (node.recovery) visit(node.recovery, `${path}.recovery`, depth + 1);
        break;
      }
      case 'fallback': {
        if (!Array.isArray(node.branches) || node.branches.length < 2) {
          errors.push(`${path}.branches: fallback 必须包含至少 2 个候选分支`);
        } else {
          node.branches.forEach((br, idx) => visit(br, `${path}.branches[${idx}]`, depth + 1));
        }
        break;
      }
      case 'checkpoint': {
        if (typeof node.name !== 'string' || !node.name.trim()) {
          errors.push(`${path}.name: checkpoint 必须包含非空名称`);
        }
        break;
      }
      default:
        break;
    }
  }

  visit(plan.root, 'plan.root', 0);

  if (Array.isArray(plan.postconditions)) {
    plan.postconditions.forEach((pred, idx) => {
      errors.push(...validatePredicateAst(pred, `plan.postconditions[${idx}]`));
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
