// Small-Model Breakdown Segmentation & 5-Channel Parallel Plan Compiler (`site/orchestration/parallel-decomposer.js`).
//
// Core Pipeline ("先中割分解 -> 看副屏认读分解步骤 -> 多身体通道并行执行"):
//   1. Segments a dance or complex action into ordered Breakdowns `B1 -> B2 -> ... -> Bn`.
//   2. Displays the numbered Breakdown Decomposition list (`① ... ② ... ③ ...`) on the 3D side monitor
//      during `watch_monitor_learn` so Momo studies the decomposed steps before moving.
//   3. Compiles each Breakdown `Bk` into a true concurrent `type: 'parallel'` AST node executing
//      pairwise-disjoint body channels simultaneously at 60 Hz:
//        - 5-channel mode: `chan_lower_body` || `chan_torso_core` || `chan_arm_left` || `chan_arm_right` || `chan_head_gaze`
//        - Coupled floorwork mode (`power_core` || `chan_head_gaze`): e.g. `bboy_thomas_flare_core` || `chan_head_gaze`
//   4. Wraps leaving-chair transitions (`clear_seat_space -> stand_up -> walk_to`) and clean post-dance
//      neutral restoration + return-to-chair (`walk_to -> sit_down -> take_pen_if_required -> resume_activity`).

// Exact camera-facing yaw (`atan2(1.25 - x, 2.15 - z)`) matches `turn_to('camera')` and prevents cumulative yaw drift across breakdowns!
const STAGE_ANCHOR_COORDS = {
  stage_center: { root: [0.42, 0, 1.06], yaw: Math.atan2(1.25 - 0.42, 2.15 - 1.06) },
  stage_runway: { root: [0.82, 0, 0.96], yaw: Math.atan2(1.25 - 0.82, 2.15 - 0.96) },
  stage_flare:  { root: [-0.62, 0, 1.00], yaw: Math.atan2(1.25 - (-0.62), 2.15 - 1.00) },
};

function normalizeChannelArg(val, defaultMove) {
  if (!val) return { move: defaultMove };
  if (typeof val === 'string') return { move: val };
  if (typeof val === 'object') return { move: val.move || defaultMove, ...val };
  return { move: defaultMove };
}

export function compileBreakdownToParallelNode(bd, idx, {
  variant = 'normal',
  leaveChair = true,
  anchor = STAGE_ANCHOR_COORDS.stage_center,
} = {}) {
  const dur = Math.max(0.28, Math.min(4.0, Number(bd.duration) || 0.85));
  const ch = bd.channels || bd.parallel_channels || {};
  const anchorArgs = {
    anchorRoot: anchor.root,
    ...(typeof anchor.yaw === 'number' ? { anchorYaw: anchor.yaw } : {}),
  };

  // Case A: Coupled floorwork / breaking core (`power_core`) running in parallel with `chan_head_gaze`
  if (ch.power_core) {
    const pc = typeof ch.power_core === 'string' ? { skillId: ch.power_core } : ch.power_core;
    const hg = normalizeChannelArg(ch.head_gaze, 'flare_whip_spot');
    return {
      type: 'parallel',
      children: [
        {
          type: 'skill',
          id: pc.skillId,
          args: {
            phase: pc.phase,
            duration: dur,
            ...anchorArgs,
          },
        },
        {
          type: 'skill',
          id: 'chan_head_gaze',
          args: {
            ...hg,
            variant,
            duration: dur,
          },
        },
      ],
    };
  }

  // Case B: Full 5-Channel Orthogonal Parallel Breakdown!
  const lower = normalizeChannelArg(ch.lower_body, leaveChair ? 'bounce_groove' : 'seated_keep');
  const torso = normalizeChannelArg(ch.torso_core, 'upright_groove');
  const armL = normalizeChannelArg(ch.arm_left, 'relaxed');
  const armR = normalizeChannelArg(ch.arm_right, 'relaxed');
  const head = normalizeChannelArg(ch.head_gaze, 'spot_camera');

  const tracks = [];
  if (leaveChair) {
    tracks.push({
      type: 'skill',
      id: 'chan_lower_body',
      args: {
        ...lower,
        duration: dur,
        ...anchorArgs,
      },
    });
  }
  tracks.push(
    {
      type: 'skill',
      id: 'chan_torso_core',
      args: { ...torso, duration: dur },
    },
    {
      type: 'skill',
      id: 'chan_arm_left',
      args: { ...armL, duration: dur },
    },
    {
      type: 'skill',
      id: 'chan_arm_right',
      args: { ...armR, duration: dur },
    },
    {
      type: 'skill',
      id: 'chan_head_gaze',
      args: { ...head, variant, duration: dur },
    },
  );

  return {
    type: 'parallel',
    children: tracks,
  };
}

export function compileParallelBreakdownPlan(decompSpec, {
  variant = 'normal',
  walkSpeed = 0.88,
} = {}) {
  const id = decompSpec.id || 'parallel_decomposed_motion';
  const title = decompSpec.title || decompSpec.zh || id;
  const leaveChair = decompSpec.leaveChair ?? decompSpec.leave_chair ?? true;
  const learnFirst = decompSpec.learnFirst ?? decompSpec.learn_first ?? true;
  const putPenDown = leaveChair || (decompSpec.putPenDown ?? decompSpec.put_pen_down ?? true);
  const stageTarget = decompSpec.stageTarget || decompSpec.stage_target || 'stage_center';
  const anchor = STAGE_ANCHOR_COORDS[stageTarget] || STAGE_ANCHOR_COORDS.stage_center;

  const rawBreakdowns = Array.isArray(decompSpec.breakdowns) && decompSpec.breakdowns.length > 0
    ? decompSpec.breakdowns
    : [
        {
          id: 'B1_prep',
          label: '① 预备蓄势中割',
          duration: 0.55,
          channels: { lower_body: 'bounce_groove', torso_core: 'upright_groove', arm_left: 'akimbo', arm_right: 'akimbo', head_gaze: 'spot_camera' },
        },
        {
          id: 'B2_main',
          label: '② 多通道并发主中割',
          duration: 1.15,
          channels: { lower_body: 'wide_funk_step', torso_core: 'funk_lock_freeze', arm_left: 'twirl_roll', arm_right: 'point_camera', head_gaze: 'joy_groove_nod' },
        },
      ];

  const breakdownLabels = rawBreakdowns.map((b, i) => b.label || `${['①', '②', '③', '④', '⑤'][i] || `${i + 1}.`} ${b.id || '中割'}`);
  const children = [{ type: 'skill', id: 'pause_activity' }];

  // Step 1: Watch the decomposed breakdown steps on the side monitor before executing!
  if (learnFirst) {
    children.push({
      type: 'skill',
      id: 'watch_monitor_learn',
      args: {
        topic: decompSpec.learnTopic || title,
        rehearseStyle: decompSpec.learnStyle || 'rhythm',
        breakdownSteps: breakdownLabels,
      },
    });
  }

  // Step 2: Base chair-exit or pen-down transition
  if (putPenDown) {
    children.push({ type: 'skill', id: 'put_pen_if_held' });
  }
  if (leaveChair) {
    children.push(
      { type: 'skill', id: 'clear_seat_space', args: { chair: 'chair_01' } },
      { type: 'skill', id: 'stand_up' },
      { type: 'skill', id: 'turn_to', args: { target: stageTarget } },
      {
        type: 'synchronize',
        join: 'all',
        children: [
          { trackId: 'walk_out', type: 'skill', id: 'walk_to', args: { target: stageTarget, speed: walkSpeed } },
          { trackId: 'look_cam', type: 'skill', id: 'look_at', startWhen: { delay: 0.22 }, args: { target: 'camera' } },
        ],
      },
      { type: 'skill', id: 'turn_to', args: { target: 'camera' } },
    );
  }

  // Step 3: Execute every decomposed breakdown as a multi-channel `parallel` block!
  const parallelBreakdownNodes = rawBreakdowns.map((bd, idx) =>
    compileBreakdownToParallelNode(bd, idx, { variant, leaveChair, anchor }),
  );

  // Clean parallel settle breakdown (`0.38s`) unless the final breakdown already settled via a floorwork recovery core
  const lastHasPowerRecovery = Boolean(rawBreakdowns[rawBreakdowns.length - 1]?.channels?.power_core);
  if (!lastHasPowerRecovery) {
    parallelBreakdownNodes.push(
      compileBreakdownToParallelNode(
        {
          id: 'B_settle_neutral',
          label: '收势归位',
          duration: 0.52,
          channels: {
            lower_body: leaveChair ? 'neutral_stand' : 'seated_keep',
            torso_core: 'neutral_torso',
            arm_left: 'relaxed',
            arm_right: 'relaxed',
            head_gaze: 'neutral_head',
          },
        },
        rawBreakdowns.length,
        { variant, leaveChair, anchor },
      ),
    );
  } else {
    // Clear any residual head/face morphs from parallel head_gaze channel
    parallelBreakdownNodes.push({
      type: 'skill',
      id: 'chan_head_gaze',
      args: { move: 'neutral_head', variant: 'normal', duration: 0.24 },
    });
  }

  children.push({
    type: 'sequence',
    children: parallelBreakdownNodes,
  });

  // Step 4: Return to chair, sit down, pick up pen, and resume writing
  if (leaveChair) {
    children.push(
      { type: 'skill', id: 'turn_to', args: { target: 'seat_approach' } },
      {
        type: 'synchronize',
        join: 'all',
        children: [
          { trackId: 'walk_in', type: 'skill', id: 'walk_to', args: { target: 'seat_approach', speed: walkSpeed } },
          { trackId: 'rel_gaze', type: 'skill', id: 'release_gaze', startWhen: { delay: 0.18 } },
        ],
      },
      { type: 'skill', id: 'sit_down', args: { chair: 'chair_01' } },
    );
  }
  if (putPenDown) {
    children.push({ type: 'skill', id: 'take_pen_if_required' });
  }
  children.push({ type: 'skill', id: 'resume_activity' });

  return {
    id,
    title,
    version: 2,
    variant,
    twistedPerfunctory: variant === 'anomaly',
    fixture: 'study_room',
    root: {
      type: 'sequence',
      children,
    },
    postconditions: [
      { op: 'actor_posture_is', posture: 'seated' },
      { op: 'not', arg: { op: 'activity_paused' } },
    ],
  };
}
