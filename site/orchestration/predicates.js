// Deterministic read-only world-state predicate registry (Spec §5.1).
// Supports spatial proximity triggers, contact checks, and anatomical joint-angle / ROM assertions.

export const KNOWN_PREDICATES = new Set([
  'not',
  'and',
  'or',
  'actor_posture_is',
  'pen_held',
  'hand_free',
  'hand_holding',
  'support_active',
  'activity_paused',
  'window_closed',
  'joint_near',
  'slider_near',
  'object_exists',
  'near_target',
  'distance_below',
  'contact_valid',
  'chair_clear_for_stand',
  'joint_angle_within',
  'ball_scored',
  'bag_hit_count_at_least',
]);

export function validatePredicateAst(pred, path = 'predicate') {
  const errors = [];
  if (!pred || typeof pred !== 'object') {
    errors.push(`${path}: 谓词必须是非空对象`);
    return errors;
  }
  if (!KNOWN_PREDICATES.has(pred.op)) {
    errors.push(`${path}: 未知或未注册的谓词操作符 "${pred.op}"`);
    return errors;
  }
  if (pred.op === 'not') {
    errors.push(...validatePredicateAst(pred.arg, `${path}.arg`));
  } else if (pred.op === 'and' || pred.op === 'or') {
    if (!Array.isArray(pred.args) || pred.args.length === 0) {
      errors.push(`${path}.args: 必须是非空谓词数组`);
    } else {
      pred.args.forEach((sub, idx) => errors.push(...validatePredicateAst(sub, `${path}.args[${idx}]`)));
    }
  }
  return errors;
}

export function evaluatePredicate(pred, world) {
  if (!pred || typeof pred !== 'object') return false;
  switch (pred.op) {
    case 'not':
      return !evaluatePredicate(pred.arg, world);
    case 'and':
      return (pred.args || []).every((p) => evaluatePredicate(p, world));
    case 'or':
      return (pred.args || []).some((p) => evaluatePredicate(p, world));
    case 'actor_posture_is':
      return world.actor.posture === pred.posture;
    case 'pen_held': {
      const held = world.isHolding('R', 'pen_01') || world.isHolding('L', 'pen_01') || Boolean(world.perf?.penInHand);
      return pred.expected === false ? !held : held;
    }
    case 'hand_free': {
      const side = pred.hand || 'R';
      return world.isHandFree(side);
    }
    case 'hand_holding': {
      const side = pred.hand || 'R';
      return world.getHeldObject(side) === pred.object;
    }
    case 'support_active':
      return world.hasSupport(pred.id);
    case 'activity_paused':
      return Boolean(world.actor.activityPaused);
    case 'window_closed': {
      const obj = world.getObject(pred.object || 'window_01');
      if (!obj || !obj.joint) return false;
      const tol = pred.toleranceRad ?? (2 * Math.PI) / 180;
      return Math.abs(obj.joint.q - obj.joint.qClosed) <= tol;
    }
    case 'joint_near': {
      const obj = world.getObject(pred.object);
      if (!obj || !obj.joint) return false;
      const tol = pred.tolerance ?? 0.035;
      return Math.abs(obj.joint.q - pred.target) <= tol;
    }
    case 'slider_near': {
      const obj = world.getObject(pred.object || 'slider_01');
      if (!obj) return false;
      const tol = pred.tolerance ?? 0.02;
      return Math.abs(obj.value - pred.target) <= tol;
    }
    case 'object_exists':
      return Boolean(world.getObject(pred.object));
    case 'near_target':
    case 'distance_below': {
      const pos = world.resolveTargetPoint(pred.target);
      if (!pos) return false;
      const dx = world.actor.rootPos.x - pos.x;
      const dz = world.actor.rootPos.z - pos.z;
      const limit = pred.distanceM ?? pred.toleranceM ?? 0.08;
      return Math.hypot(dx, dz) <= limit;
    }
    case 'contact_valid':
      return world.contacts.isContactEstablished(pred.hand, pred.object, pred.affordance);
    case 'chair_clear_for_stand':
      return world.isChairClearForStand(pred.chair || 'chair_01');
    case 'joint_angle_within': {
      const tel = world.joints?.telemetry;
      if (!tel) return false;
      const rec = tel[pred.joint];
      if (!rec) return false;
      const val = rec[pred.metric || 'elevationDeg'];
      if (typeof val !== 'number') return false;
      if (pred.minDeg != null && val < pred.minDeg) return false;
      if (pred.maxDeg != null && val > pred.maxDeg) return false;
      return true;
    }
    case 'ball_scored': {
      const ball = world.getObject(pred.object || 'basketball_01');
      return Boolean(ball && ball.scored);
    }
    case 'bag_hit_count_at_least': {
      const bag = world.getObject(pred.object || 'heavy_bag_01');
      return Boolean(bag && bag.hitCount >= (pred.minHits ?? 1));
    }
    default:
      return false;
  }
}
