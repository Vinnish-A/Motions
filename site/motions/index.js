import { ALIASES, CLIPS } from '../stage/actions.js';
import danmakuReadReply from './danmaku-read-reply.js';
import horrorCurtainGaze from './horror-curtain-gaze.js';
import horrorGonjiamClimax from './horror-gonjiam-climax.js';
import horrorWraithStalk from './horror-wraith-stalk.js';
import listenBriefly from './listen-briefly.js';
import thunderStartleReact from './thunder-startle-react.js';
import tipPenHolder from './tip-pen-holder.js';
import volumeReach from './volume-reach.js';

const modules = [
  listenBriefly,
  danmakuReadReply,
  thunderStartleReact,
  volumeReach,
  tipPenHolder,
  horrorCurtainGaze,
  horrorGonjiamClimax,
  horrorWraithStalk,
];

export const moduleActions = modules.map(({ name, zh, group, layer, hands, pen = 'any', dur, init, run, end }) => {
  if (!/^[a-z][a-z0-9_]*$/.test(name) || Object.hasOwn(CLIPS, name) || Object.hasOwn(ALIASES, name)) {
    throw new Error(`无效或重复的动作 ID：${name}`);
  }
  const meta = { name, zh, group, layer, hands, interruptible: true };
  CLIPS[name] = { meta, pen, dur, init, run, end };
  return meta;
});
