// Unified Skill Registry Factory
import { registerAthleticSkills } from './athletic-skills.js';
import { SkillRegistry } from './base-skill.js';
import { registerLocomotionSkills } from './locomotion-skills.js';
import { registerManipulationSkills } from './manipulation-skills.js';
import { registerPostureSkills } from './posture-skills.js';

export function createSkillRegistry() {
  const registry = new SkillRegistry();
  registerPostureSkills(registry);
  registerLocomotionSkills(registry);
  registerManipulationSkills(registry);
  registerAthleticSkills(registry);
  return registry;
}
