// Built-in Authored Plans Registry (Phase 1 Core + Phase 2/3 Continuous Flow + All 64 Player-Requested Action Plans)
import { compilePlanInput } from '../orchestration/dsl.js';
import { buildAll64RequestedPlans } from './requested-actions-catalog.js';

export async function loadBuiltinPlans() {
  const urls = [
    './close-window-and-resume.json',
    './walk-chair-crouch.json',
    './slider-and-compose.json',
    './joint-limits-and-dynamics.json',
    './jump-shot-basketball.json',
    './boxing-slip-weave-combo.json',
    './live-stream-reactive-flow.json',
    './curtain-juon-gonjiam-director.json',
  ];
  const plans = [];
  for (const url of urls) {
    const res = await fetch(new URL(url, import.meta.url));
    if (!res.ok) throw new Error(`加载内置计划失败: ${url}`);
    const raw = await res.json();
    const compiled = compilePlanInput(raw);
    if (raw.steps) compiled._compactSource = raw;
    plans.push(compiled);
  }

  for (const raw of buildAll64RequestedPlans()) {
    const compiled = compilePlanInput(raw);
    if (raw.steps) compiled._compactSource = raw;
    plans.push(compiled);
  }
  return plans;
}
