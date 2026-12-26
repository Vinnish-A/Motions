// Structural faces in metres, prior to the traveller's shoulder clearance.
// The same numbers drive the scene, the simulation and the ray tests.
export const WASHROOM = Object.freeze({
  left: 2,
  right: 6,
  width: 1.4,
  wall: 1.5,
  corner: 3.15,
  back: 5.1,
});

export function washroomRects(spec = WASHROOM) {
  const { left, right, width, wall, corner, back } = spec;
  const radius = width / 2;
  return [
    { minX: left - radius, maxX: left + radius, minZ: wall, maxZ: corner },
    { minX: right - radius, maxX: right + radius, minZ: wall, maxZ: corner },
    { minX: left - radius, maxX: right + radius, minZ: corner, maxZ: back },
  ];
}
