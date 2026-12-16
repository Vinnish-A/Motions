import { slowHorror } from './slow-horror.js';
import { tapRescues } from './tap-rescue.js';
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
import volumeReach from './volume-reach.js';

const modules = [
  ...slowHorror,
  ...responses,
  ...tapRescues,
  attentionGlance,
  listenBriefly,
  danmakuReadReply,
  handBelowFrame,
  emptyChairYaw,
  thunderStartleReact,
  touchSideMonitor,
  volumeReach,
  tipPenHolder,
  horrorCurtainGaze,
  horrorGonjiamClimax,
  horrorWraithStalk,
  ...PEN_HOLDER_SUITE_CLIPS,
  ...CUTE_DAILY_SUITE_CLIPS,
  ...HORROR_STORYLINE_SUITE_CLIPS,
  ...BRANCH_AND_IB_SUITE_CLIPS,
];

export const moduleActions = modules.map((mod) => {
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
});

// storyline catalogue rows + live-room clips (live-room-suite.js) apply once every module clip is in
registerLiveRoomCatalogue();
