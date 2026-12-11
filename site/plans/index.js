// Built-in Authored Plans Registry (Phase 1 Core + Phase 2/3 Continuous Flow & Director Plans)
import { compilePlanInput } from '../orchestration/dsl.js';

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
    // Preserve compact `steps` source on `_dslSource` while compiling `root` so both Validator & UI work seamlessly!
    const compiled = compilePlanInput(raw);
    if (raw.steps) compiled._compactSource = raw;
    plans.push(compiled);
  }
  return plans;
}
