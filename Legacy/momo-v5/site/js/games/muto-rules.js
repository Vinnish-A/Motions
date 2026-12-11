export const START = { x: 1.25, z: 2.04 };
export const HER_START = { x: -0.82, z: -1.72 };
export const START_DISTANCE = Math.hypot(START.x - HER_START.x, START.z - HER_START.z);
export const REACH_DISTANCE = 0.6;
export const WALK_SPEED = 0.39;
export const SCARE_MS = 8000;
const BLACK_MS = 350;

export async function cutToBlack(g, audio) {
  if (!g.alive) return;
  const black = document.createElement('div');
  black.className = 'wwg-muto-cut';
  Object.assign(black.style, { position: 'fixed', inset: '0', background: '#000', zIndex: '2147483647' });
  document.documentElement.append(black);
  try {
    audio?.sfx?.('thump_low', { gain: g.safe() ? -10 : -2 });
    await g.sleep(BLACK_MS);
  } finally {
    black.remove();
  }
}
