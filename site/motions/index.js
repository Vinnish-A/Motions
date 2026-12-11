import { ALIASES, CLIPS } from '../stage/actions.js';
import listenBriefly from './listen-briefly.js';
import tipPenHolder from './tip-pen-holder.js';
import volumeReach from './volume-reach.js';

const modules = [listenBriefly, volumeReach, tipPenHolder];

export const moduleActions = modules.map(({ name, zh, group, layer, hands, pen = 'any', dur, run, end }) => {
  if (!/^[a-z][a-z0-9_]*$/.test(name) || Object.hasOwn(CLIPS, name) || Object.hasOwn(ALIASES, name)) {
    throw new Error(`无效或重复的动作 ID：${name}`);
  }
  const meta = { name, zh, group, layer, hands, interruptible: true };
  CLIPS[name] = { meta, pen, dur, run, end };
  return meta;
});
