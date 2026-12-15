import { registerEdgePeek } from '../motions/frame-crossing.js';
// Unified Skill Registry Factory (Phase 1 Core + Phase 2/3 Studio & Horror + 5-Channel Parallel Primitives + All 84 Requested Action Skills)
import { registerAthleticSkills } from './athletic-skills.js';
import { SkillRegistry } from './base-skill.js';
import { registerBaseTransitionSkills } from './base-transition-skills.js';
import { registerEmoteTuringEnvSkills } from './emote-turing-env-skills.js';
import { registerLocomotionSkills } from './locomotion-skills.js';
import { registerManipulationSkills } from './manipulation-skills.js';
import { registerMartialAnimeSkills } from './martial-anime-skills.js';
import { registerNailoongSkills } from './nailoong-skills.js';
import { registerParallelChannelSkills } from './parallel-channel-skills.js';
import { registerPostureSkills } from './posture-skills.js';
import { registerSportsFitnessSkills } from './sports-fitness-skills.js';
import { registerStreamIdolSkills } from './stream-idol-skills.js';
import { registerStreetDanceSkills } from './street-dance-skills.js';
import { registerStudioDirectorSkills } from './studio-director-skills.js';
import { registerViralDanceSkills } from './viral-dance-skills.js';

export function createSkillRegistry() {
  const registry = new SkillRegistry();
  registerPostureSkills(registry);
  registerEdgePeek(registry);
  registerLocomotionSkills(registry);
  registerManipulationSkills(registry);
  registerAthleticSkills(registry);
  registerStudioDirectorSkills(registry);
  registerBaseTransitionSkills(registry);
  registerParallelChannelSkills(registry);
  registerViralDanceSkills(registry);
  registerMartialAnimeSkills(registry);
  registerSportsFitnessSkills(registry);
  registerStreamIdolSkills(registry);
  registerEmoteTuringEnvSkills(registry);
  registerNailoongSkills(registry);
  registerStreetDanceSkills(registry);
  return registry;
}
