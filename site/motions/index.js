import listenBriefly from './listen-briefly.js';
import tipPenHolder from './tip-pen-holder.js';
import volumeReach, { volumeSliderPoint } from './volume-reach.js';
import { ACTIONS, CLIPS } from '../stage/actions.js';

export const moduleActions = [listenBriefly, volumeReach, tipPenHolder];

export { volumeSliderPoint };

for (const motion of moduleActions) {
  if (Object.hasOwn(CLIPS, motion.name)) {
    throw new Error(`Duplicate motion module name: ${motion.name}`);
  }
  CLIPS[motion.name] = motion;
  ACTIONS.push({
    name: motion.name,
    zh: motion.zh,
    group: motion.group,
    layer: motion.layer,
    hands: motion.hands,
    pen: motion.pen,
  });
}
