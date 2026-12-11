// Unified Skill Registry Factory (Phase 1 Core + Phase 2/3 Studio & Horror Director Skills)
import { registerAthleticSkills } from './athletic-skills.js';
import { SkillRegistry } from './base-skill.js';
import { registerLocomotionSkills } from './locomotion-skills.js';
import { registerManipulationSkills } from './manipulation-skills.js';
import { registerPostureSkills } from './posture-skills.js';
import { registerStudioDirectorSkills } from './studio-director-skills.js';

export function createSkillRegistry() {
  const registry = new SkillRegistry();
  registerPostureSkills(registry);
  registerLocomotionSkills(registry);
  registerManipulationSkills(registry);
  registerAthleticSkills(registry);
  registerStudioDirectorSkills(registry);
  return registry;
}
