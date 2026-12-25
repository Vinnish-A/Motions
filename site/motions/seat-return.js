// 离椅动作共用的落座节奏。短片按秒走，编排器在每一段里按自己的步速走。
// 身体先向右手借力，胯后送再降，坐垫吃到重量才把椅子带回去，最后松手。
const ease = (u, a, b) => {
  const k = Math.max(0, Math.min(1, (u - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
export const seatReturn = {
  reach: .62, lower: .55, roll: .66, release: .48,
  get contact() { return this.reach + this.lower; },
  get duration() { return this.contact + this.roll + this.release; },
  hands(u) {
    return { R: ease(u, 0, .76), L: ease(u, .22, 1), lean: ease(u, .05, .95) };
  },
  descend(u) {
    return { back: ease(u, 0, .78), down: ease(u, .12, 1) };
  },
  settle(u) {
    return { dip: ease(u, 0, .16) * (1 - ease(u, .16, .49)), pull: ease(u, .21, .94) };
  },
  free(u) {
    return { R: ease(u, .17, 1), L: ease(u, 0, .81) };
  },
};

// 轮轴在 z=-0.13。侧身时靠背往承重的一侧转，坐直时跟着胯回正。
export function turnChair(env, yaw, back = 0) {
  if (env.turnRestChair) env.turnRestChair(yaw, back);
  else env.setChairOffset?.(0.13 * Math.sin(yaw), 0, 0.13 * (Math.cos(yaw) - 1) - back, yaw);
}

// 第一幕的下一拍负责拉椅子。编排动作只坐下，不再拿笔或恢复写字。
export function stopAtSeat(plan) {
  const steps = plan.root.children;
  const i = steps.findIndex(step => step.id === 'sit_down');
  if (i < 0) return false;
  steps[i].args = { ...steps[i].args, stayBack: true };
  steps.splice(i + 1);
  // 这条收尾的完成条件是坐稳、仍停笔，下一拍要用双手。
  plan.postconditions = [{op:'actor_posture_is', posture:'seated'}, {op:'activity_paused'}];
  return true;
}

// 等导演接碰桌的这几帧，留在刚坐下的位置，保留呼吸和眨眼。
export function seatedBeforePull(P, back = 1) {
  P.hip.set(-.036 * back, 0, -.14 * back);
  P.lean.set(.15 + .24 * back, -.24 * back, .084 * back);
  P.eyeSoft = .075;
  P.hl.body = .05;
  P.headFollow = .62;
  const h = P.R;
  h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p';
  h.pos.set(-.219, 1.028, .07);
  h.d1.set(.03,-.08,1).normalize(); h.d2.set(0,-1,0);
  h.pole.set(-.45,-.55,-.72);
  h.grip = 'flat'; h.hl = .043;
  P.penHeld = 0;
}
