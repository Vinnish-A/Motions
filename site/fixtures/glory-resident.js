import {loadActor} from './glory/actor-rig.js';
import {residentMotion} from '../motions/glory-resident.js';

const heights = {cheese:1.77, '27':1.79, xiaoman:1.63, night:1.74};

export async function createGloryResident(id) {
  if (!Object.hasOwn(heights, id)) throw new RangeError('Unknown resident ' + id);
  const actor = await loadActor(id, heights[id]);
  return residentMotion(id, actor);
}
