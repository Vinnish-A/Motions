// Only the active floor is rendered. Position and door IDs are shared with Momo.
import * as T from 'three';
import { batch, kit, release, surfaces } from './glory/build.js';
import { corridor, stairs, fittings, controls } from './glory/corridor.js';
import { washroom } from './glory/sluice.js';

export async function createGloryHall({ pbrBase = '/img/games/pbr/' } = {}) {
  const maps = await surfaces(pbrBase, [
    'dado',
    'hallway',
    'damp',
    'concrete',
    'metal',
    'plaster',
    'door',
    'wood',
    'parquet',
  ]);
  const scene = new T.Scene();
  scene.name = 'glory-hall';
  scene.background = new T.Color(0x030609);
  scene.fog = new T.FogExp2(0x101821, 0.074);
  const env = kit(scene, maps);
  const shell = env.child(0, 0, 0);
  const { panels, numbers, bulbs } = corridor(shell, env);
  const landings = stairs(shell);
  const lightWashroom = washroom(shell, env);
  batch(shell.parent);
  const decor = [];
  const { root: entrance, setMailbox, mailGrip, setKeypad } = controls(env);
  // 314 has its own electric light, visible under the door even before the latch moves.
  const safety = env.child(0, 0, 1.5, Math.PI);
  safety.box(0, 0.026, 0.026, 0.865, 0.008, 0.037, safety.lit(0xeee9be));
  safety.box(0, 1.16, -3.577, 1.34, 1.61, 0.041, 0xafbdad);
  safety.box(0.617, 1.4, -3.54, 0.033, 0.227, 0.084, 0x777a65);
  safety.box(0, 2.147, -1.931, 0.673, 0.042, 0.071, safety.lit(0xe0efc9));
  safety.point(0, 1.689, -1.614, 0xe5fbd7, 11.6, 3.06);
  const spill = safety.point(0, 0.07, 0.036, 0xffcd84, 0.014, 0.85);
  const area = new T.HemisphereLight(0x96b9d8, 0x678994, 0.49);
  scene.add(area);
  // Reuse two point lights whichever pair of fittings the director chooses.
  const first = env.point(0, 2.369, 0, 0xffbf80, 7.74, 7.822);
  const second = env.point(0, 2.369, 0, 0xffca93, 4.56, 6.995);
  let current,
    lastMask = -1;
  function setFloor(i) {
    if (!Number.isInteger(i) || i < 1 || i > 6) throw new RangeError('Floor 1..6 expected');
    if (i === current) return;
    if (current) decor[current].visible = false;
    if (!decor[i]) {
      const group = env.child(0, 0, 0);
      group.parent.name = 'props-' + i;
      fittings(group, i);
      decor[i] = group.parent;
    }
    decor[i].visible = true;
    current = i;
    entrance.visible = i === 1;
    setKeypad(-1);
    safety.parent.visible = i === 3;
    for (let n = 1; n <= 18; n++) {
      numbers[n](i * 100 + n);
      setDoor(n, 0);
    }
    for (const setNumber of landings) setNumber(i);
  }
  function setDoor(number, open) {
    if (!panels[number]) throw new RangeError('Door 1..18 expected');
    if (number === 14) spill.intensity = 0.014 + open * 0.033;
    panels[number].rotation.y = T.MathUtils.clamp(open, 0, 1) * 1.518;
  }
  function setLights({ x = 0, blackout = false, door } = {}) {
    lightWashroom(!blackout);
    const i = T.MathUtils.clamp(Math.round((x + 16) * 0.25), 0, 8);
    const j = door > 0 && door <= 18 ? (door - 1) % 9 : -1;
    const mask = blackout ? 0 : (1 << i) | (j >= 0 ? 1 << j : 0);
    if (lastMask === mask && first.position.x === 4 * i - 16) return;
    first.position.x = 4 * i - 16;
    first.intensity = blackout ? 0 : 9.7;
    second.position.x = 4 * j - 16;
    second.intensity = blackout || j < 0 || j === i ? 0 : 7.62;
    area.intensity = blackout ? 0.142 : 0.49;
    for (let n = 0; n < bulbs.length; n++) {
      const { bulb, halo } = bulbs[n];
      const lit = (mask & (1 << n)) !== 0;
      bulb.material.color.setHex(lit ? 0xffeba8 : 0x252827);
      halo.visible = lit;
    }
    lastMask = mask;
  }
  setFloor(1);
  setLights();
  return {
    scene,
    setFloor,
    setLights,
    setDoor,
    setMailbox,
    mailGrip,
    setKeypad,
    dispose() {
      release(scene, maps);
    },
  };
}
