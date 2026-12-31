import { slowHorror } from './slow-horror.js';
import { responses } from './story-responses.js';
import { ALIASES, CLIPS } from '../stage/actions.js';
import attentionGlance from './attention_glance.js';
import { BRANCH_AND_IB_SUITE_CLIPS } from './branch-and-ib-suite.js';
import { CUTE_DAILY_SUITE_CLIPS } from './cute-daily-suite.js';
import danmakuReadReply from './danmaku-read-reply.js';
import handBelowFrame from './hand_below_frame.js';
import emptyChairYaw from './empty_chair_yaw.js';
import horrorCurtainGaze from './horror-curtain-gaze.js';
import horrorGonjiamClimax from './horror-gonjiam-climax.js';
import { HORROR_STORYLINE_SUITE_CLIPS } from './horror-storyline-suite.js';
import { registerLiveRoomCatalogue } from './live-room-suite.js';
import horrorWraithStalk from './horror-wraith-stalk.js';
import listenBriefly from './listen-briefly.js';
import { PEN_HOLDER_SUITE_CLIPS } from './pen-holder-suite.js';
import thunderStartleReact from './thunder-startle-react.js';
import tipPenHolder from './tip-pen-holder.js';
import touchSideMonitor from './touch_side_monitor.js';
import { rebuke, pauseStare, muteTap } from './player-control-glass.js';
import volumeReach, { playerControls } from './volume-reach.js';
import act1PhoneDropStare from './act1_phone_drop_stare.js';
import protectOldPen from './protect_old_pen.js';
import {unheld,returnWriting} from './act3_unheld.js';
import catWand from './cat_wand.js';
import act1PhoneLaugh from './act1_phone_laugh.js';
import act1PhonePickup from './act1_phone_pickup.js';
import act1PhonePutdown from './act1_phone_putdown.js';
import act4UnderdeskReturn from './act4_underdesk_return.js';
import penConfront from './pen_confront.js';
import act5Age1030 from './act5_age_1030.js';
import act5ChinDropStand from './act5_chin_drop_stand.js';
import act5ChinReachWait from './act5_chin_reach_wait.js';
import act5GlassHold from './act5_glass_hold.js';
import act5TablemateChin from './act5_tablemate_chin.js';
import act5TablemateIdle from './act5_tablemate_idle.js';
import act5TablemateSettle from './act5_tablemate_settle.js';
import act5TablemateTalk from './act5_tablemate_talk.js';
import act5TablemateTilt from './act5_tablemate_tilt.js';
import adjustCollarFocusSettle from './adjust_collar_focus_settle.js';
import bixianHoldPen from './bixian_hold_pen.js';
import cup2Give from './cup2_give.js';
import { DESK_REST_CLIPS, act1RestPhone } from './desk_rest.js';
import danceBackToDoor from './dance_back_to_door.js';
import danceGlance from './dance_glance.js';
import day1031HardFreeze12sStare from './day1031_hard_freeze_12s_stare.js';
import fingerCamera from './finger_camera.js';
import focusCorridorBack from './focus_corridor_back.js';
import focusCorridorPeek from './focus_corridor_peek.js';
import hairFiddle from './hair_fiddle.js';
import hankyBlankSeated from './hanky_blank_seated.js';
import hankyWraithCircle from './hanky_wraith_circle.js';
import hankyWraithCrouchBehind from './hanky_wraith_crouch_behind.js';
import hankyWraithDrop from './hanky_wraith_drop.js';
import ibBlackoutCloseIn from './ib_blackout_close_in.js';
import ibBlackoutCrawlDemandPen from './ib_blackout_crawl_demand_pen.js';
import ibSpotEscapeBraceFrameExit from './ib_spot_escape_brace_frame_exit.js';
import leanBackCeiling from './lean_back_ceiling.js';
import leaveFrame from './leave_frame.js';
import mutoCountBack from './muto_count_back.js';
import mutoFaceInFront from './muto_face_in_front.js';
import mutoHeadOver from './muto_head_over.js';
import mutoRulesStand from './muto_rules_stand.js';
import mutoSitWrite from './muto_sit_write.js';
import mutoStopMotionStep from './muto_stop_motion_step.js';
import mutoTurnFace from './muto_turn_face.js';
import mutoTurnToWindow from './muto_turn_to_window.js';
import neckRollFull from './neck_roll_full.js';
import neckSnapHandKeepsWriting from './neck_snap_hand_keeps_writing.js';
import patronizingRetrievePen from './patronizing_retrieve_pen.js';
import peekAround from './peek_around.js';
import { PENGUIN_LIVE_CLIPS } from './penguin/live-clips.js';
import qboxBoundaryLeanBite from './qbox_boundary_lean_bite.js';
import qboxInviteT1 from './qbox_invite_t1.js';
import qboxInviteT2 from './qbox_invite_t2.js';
import qboxInviteT3 from './qbox_invite_t3.js';
import qboxInviteT4 from './qbox_invite_t4.js';
import qboxInviteT5 from './qbox_invite_t5.js';
import readFinger from './read_finger.js';
import reconnectColdSnatchInsert from './reconnect_cold_snatch_insert.js';
import roosterJoltLockedIris from './rooster_jolt_locked_iris.js';
import seatButtonGaze from './seat_button_gaze.js';
import settleIn from './settle_in.js';
import shoulderRoll from './shoulder_roll.js';
import sitBack from './sit_back.js';
import sleepySway from './sleepy_sway.js';
import smirkFreezeIrisLock from './smirk_freeze_iris_lock.js';
import stanceAlienCuriosityTilt from './stance_alien_curiosity_tilt.js';
import stanceContractStillness from './stance_contract_stillness.js';
import stanceShellRejectionGlitch from './stance_shell_rejection_glitch.js';
import tablemateEvasion3tier from './tablemate_evasion_3tier.js';
import tapPen from './tap_pen.js';
import { TAUNT_LISTEN_CLIPS } from './taunt_listen.js';
import thumbCapTwice from './thumb_cap_twice.js';
import twistedPerfunctoryDemo from './twisted_perfunctory_demo.js';
import uncaughtPenFadeToBlackout from './uncaught_pen_fade_to_blackout.js';
import visitorStairTurn from './visitor_stair_turn.js';
import vodDmInterceptErase from './vod_dm_intercept_erase.js';
import writeBurst from './write_burst.js';
import writeFast from './write_fast.js';
import writeThink from './write_think.js';

const modules = [
  ...slowHorror,
  ...responses,
  attentionGlance,
  listenBriefly,
  danmakuReadReply,
  handBelowFrame,
  emptyChairYaw,
  thunderStartleReact,
  touchSideMonitor,
  volumeReach, playerControls, rebuke, pauseStare, muteTap,
  act1PhoneDropStare,
  act1PhoneLaugh,
  protectOldPen,
  catWand,
  unheld,returnWriting,
  act1PhonePickup,
  act1PhonePutdown,
  adjustCollarFocusSettle,
  leaveFrame,
  roosterJoltLockedIris,
  thumbCapTwice,
  twistedPerfunctoryDemo,
  uncaughtPenFadeToBlackout,
  tipPenHolder,
  horrorCurtainGaze,
  horrorGonjiamClimax,
  horrorWraithStalk,
  ...PEN_HOLDER_SUITE_CLIPS,
  ...CUTE_DAILY_SUITE_CLIPS,
  ...HORROR_STORYLINE_SUITE_CLIPS,
  ...BRANCH_AND_IB_SUITE_CLIPS,
  act4UnderdeskReturn,
  penConfront,
  act5Age1030,
  act5ChinDropStand,
  act5ChinReachWait,
  act5GlassHold,
  act5TablemateChin,
  act5TablemateIdle,
  act5TablemateSettle,
  act5TablemateTalk,
  act5TablemateTilt,
  bixianHoldPen,
  cup2Give,
  danceBackToDoor,
  danceGlance,
  day1031HardFreeze12sStare,
  ...DESK_REST_CLIPS,
  act1RestPhone,
  fingerCamera,
  focusCorridorBack,
  focusCorridorPeek,
  hairFiddle,
  hankyBlankSeated,
  hankyWraithCircle,
  hankyWraithCrouchBehind,
  hankyWraithDrop,
  ibBlackoutCloseIn,
  ibBlackoutCrawlDemandPen,
  ibSpotEscapeBraceFrameExit,
  leanBackCeiling,
  mutoCountBack,
  mutoFaceInFront,
  mutoHeadOver,
  mutoRulesStand,
  mutoSitWrite,
  mutoStopMotionStep,
  mutoTurnFace,
  mutoTurnToWindow,
  neckRollFull,
  neckSnapHandKeepsWriting,
  patronizingRetrievePen,
  peekAround,
  ...PENGUIN_LIVE_CLIPS,
  qboxBoundaryLeanBite,
  qboxInviteT1,
  qboxInviteT2,
  qboxInviteT3,
  qboxInviteT4,
  qboxInviteT5,
  readFinger,
  reconnectColdSnatchInsert,
  seatButtonGaze,
  settleIn,
  shoulderRoll,
  sitBack,
  sleepySway,
  smirkFreezeIrisLock,
  stanceAlienCuriosityTilt,
  stanceContractStillness,
  stanceShellRejectionGlitch,
  tablemateEvasion3tier,
  tapPen,
  ...TAUNT_LISTEN_CLIPS,
  visitorStairTurn,
  vodDmInterceptErase,
  writeBurst,
  writeFast,
  writeThink,
];

export function registerMotion(mod) {
  const {
    name,
    zh,
    group,
    layer,
    hands,
    mug = false,
    pen = 'any',
    interruptible = true,
    alwaysInterruptible = false,
    dur,
    init,
    run,
    end,
  } = mod;
  if (!/^[a-z][a-z0-9_]*$/.test(name) || Object.hasOwn(CLIPS, name) || Object.hasOwn(ALIASES, name)) {
    throw new Error(`无效或重复的动作 ID：${name}`);
  }
  const meta = { name, zh, group, layer, hands, interruptible };
  const wrappedRun = init
    ? (c) => {
        c.saved('__moduleInit', () => {
          init(c);
          return true;
        });
        return run(c);
      }
    : run;
  CLIPS[name] = { meta, pen, mug, alwaysInterruptible, dur, init, run: wrappedRun, end };
  return meta;
}

export const moduleActions = modules.map(registerMotion);

// storyline catalogue rows + live-room clips (live-room-suite.js) apply once every module clip is in
registerLiveRoomCatalogue();

// 单独由 WW.action.frame 驱动的场景角色，不能让直播间点播。
export { ritualHost as ritual_seated_host } from './ritual-seated-host.js';
export { step_hop } from './wraith-step-hop.js';
export { heel_peek } from './wraith-v2-presence.js';
export { wraith_grab } from './wraith-grab.js';
export { wraith_reach } from './wraith-reach.js';
export { grillePullId, grilleUnlockId, grilleTakeId, takeGrilleKey, pullGrille, turnGrilleKey, gripGrille } from './stair-grille.js';
export { mailboxId, mailboxHand, hinge, settleKey } from './mailbox.js';
