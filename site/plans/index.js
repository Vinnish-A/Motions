// Built-in Authored Plans Registry
export async function loadBuiltinPlans() {
  const urls = [
    './close-window-and-resume.json',
    './walk-chair-crouch.json',
    './slider-and-compose.json',
    './joint-limits-and-dynamics.json',
    './jump-shot-basketball.json',
    './boxing-slip-weave-combo.json',
  ];
  const plans = [];
  for (const url of urls) {
    const res = await fetch(new URL(url, import.meta.url));
    if (!res.ok) throw new Error(`加载内置计划失败: ${url}`);
    plans.push(await res.json());
  }
  return plans;
}
