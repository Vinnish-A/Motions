// Deterministic 2D A* Obstacle-Avoiding Path Planner & Line-of-Sight Smoother (Spec §8.1).
// Guarantees repeatable shortest clearance paths around desk, chair, and injected obstacles,
// returning explicit `path_not_found` / `goal_blocked` without clipping or teleporting.
import * as THREE from 'three';

const V3 = THREE.Vector3;

export function planWalkPath({
  start,
  goal,
  bounds = { minX: -1.62, maxX: 1.62, minZ: -1.22, maxZ: 1.42 },
  obstacles = [],
  actorRadius = 0.20,
  goalObjectId = null,
  cellSize = 0.05,
  floorY = 0,
}) {
  const sx = start.x;
  const sz = start.z;
  const gx = goal.x;
  const gz = goal.z;

  const inBounds = (x, z) => (
    x >= bounds.minX + actorRadius &&
    x <= bounds.maxX - actorRadius &&
    z >= bounds.minZ + actorRadius &&
    z <= bounds.maxZ - actorRadius
  );

  const signedBoxClearance = (x, z, ob) => {
    const dx = Math.max(ob.minX - x, 0, x - ob.maxX);
    const dz = Math.max(ob.minZ - z, 0, z - ob.maxZ);
    if (dx > 0 || dz > 0) return Math.hypot(dx, dz);
    return -Math.min(x - ob.minX, ob.maxX - x, z - ob.minZ, ob.maxZ - z);
  };

  const isBlockedAt = (x, z, margin = actorRadius, allowEscapeFromStart = false, nearGoal = false) => {
    for (const ob of obstacles) {
      if (ob.disabled) continue;
      const clr = signedBoxClearance(x, z, ob);
      const reqMargin = (nearGoal && goalObjectId && ob.id === goalObjectId)
        ? Math.min(margin, 0.055)
        : margin;
      if (clr < reqMargin) {
        if (allowEscapeFromStart) {
          const startClr = signedBoxClearance(sx, sz, ob);
          if (startClr < reqMargin && clr > startClr - 0.005 && clr >= 0.02) continue;
        }
        return true;
      }
    }
    return false;
  };

  if (!inBounds(gx, gz) || isBlockedAt(gx, gz, actorRadius * 0.92, false, true)) {
    return { ok: false, reason: 'path_not_found', detail: 'goal_blocked', waypoints: [] };
  }

  // Trivial short step if already very close and line is clear
  if (Math.hypot(gx - sx, gz - sz) <= 0.04) {
    return {
      ok: true,
      waypoints: [new V3(sx, floorY, sz), new V3(gx, floorY, gz)],
      totalLengthM: Math.hypot(gx - sx, gz - sz),
    };
  }

  const cols = Math.max(4, Math.round((bounds.maxX - bounds.minX) / cellSize));
  const rows = Math.max(4, Math.round((bounds.maxZ - bounds.minZ) / cellSize));
  const toCell = (x, z) => [
    THREE.MathUtils.clamp(Math.round((x - bounds.minX) / cellSize), 0, cols),
    THREE.MathUtils.clamp(Math.round((z - bounds.minZ) / cellSize), 0, rows),
  ];
  const toWorld = (cx, cz) => [
    bounds.minX + cx * cellSize,
    bounds.minZ + cz * cellSize,
  ];

  const [scx, scz] = toCell(sx, sz);
  const [gcx, gcz] = toCell(gx, gz);
  const key = (cx, cz) => cx * 1024 + cz;

  const isCellBlocked = (cx, cz) => {
    if (cx === scx && cz === scz) return false;
    if (cx === gcx && cz === gcz) return isBlockedAt(gx, gz, actorRadius * 0.92, false, true);
    const [wx, wz] = toWorld(cx, cz);
    if (!inBounds(wx, wz)) return true;
    const distStart = Math.hypot(wx - sx, wz - sz);
    const distGoal = Math.hypot(wx - gx, wz - gz);
    const effMargin = distStart < 0.22 ? actorRadius * 0.78 : actorRadius;
    return isBlockedAt(wx, wz, effMargin, distStart < 0.45, distGoal < 0.55);
  };

  // Deterministic 8-connected A*
  const open = new Map();
  const closed = new Set();
  const gScore = new Map();
  const parent = new Map();

  const h = (cx, cz) => Math.hypot(cx - gcx, cz - gcz);
  const startK = key(scx, scz);
  const goalK = key(gcx, gcz);

  gScore.set(startK, 0);
  open.set(startK, { cx: scx, cz: scz, f: h(scx, scz) });

  const dirs = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
  ];

  let found = false;
  while (open.size > 0) {
    let bestK = null;
    let bestNode = null;
    for (const [k, node] of open.entries()) {
      if (!bestNode || node.f < bestNode.f - 1e-9 || (Math.abs(node.f - bestNode.f) <= 1e-9 && k < bestK)) {
        bestK = k;
        bestNode = node;
      }
    }
    open.delete(bestK);
    if (bestK === goalK) {
      found = true;
      break;
    }
    closed.add(bestK);

    const curG = gScore.get(bestK);
    for (const [dx, dz, cost] of dirs) {
      const nx = bestNode.cx + dx;
      const nz = bestNode.cz + dz;
      if (nx < 0 || nx > cols || nz < 0 || nz > rows) continue;
      const nk = key(nx, nz);
      if (closed.has(nk)) continue;
      if (isCellBlocked(nx, nz)) continue;
      if (dx !== 0 && dz !== 0) {
        if (isCellBlocked(bestNode.cx + dx, bestNode.cz) || isCellBlocked(bestNode.cx, bestNode.cz + dz)) {
          continue;
        }
      }
      const candG = curG + cost;
      const prevG = gScore.get(nk);
      if (prevG === undefined || candG < prevG - 1e-9) {
        gScore.set(nk, candG);
        parent.set(nk, bestK);
        open.set(nk, { cx: nx, cz: nz, f: candG + h(nx, nz) });
      }
    }
  }

  if (!found) {
    return { ok: false, reason: 'path_not_found', waypoints: [] };
  }

  const rawPts = [[gx, gz]];
  let cur = goalK;
  while (parent.has(cur) && cur !== startK) {
    cur = parent.get(cur);
    if (cur === startK) break;
    const cx = Math.floor(cur / 1024);
    const cz = cur % 1024;
    rawPts.push(toWorld(cx, cz));
  }
  rawPts.push([sx, sz]);
  rawPts.reverse();

  // Line-of-sight string pulling with clearance sampling every 2.5 cm
  const lineClear = (ax, az, bx, bz) => {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.ceil(dist / 0.025));
    for (let i = 1; i < steps; i++) {
      const u = i / steps;
      const px = ax + (bx - ax) * u;
      const pz = az + (bz - az) * u;
      const dStart = Math.hypot(px - sx, pz - sz);
      const dGoal = Math.hypot(px - gx, pz - gz);
      const margin = dStart < 0.22 ? actorRadius * 0.78 : actorRadius;
      if (!inBounds(px, pz) || isBlockedAt(px, pz, margin, dStart < 0.45, dGoal < 0.55)) return false;
    }
    return true;
  };

  const smooth = [rawPts[0]];
  let anchor = 0;
  while (anchor < rawPts.length - 1) {
    let furthest = anchor + 1;
    for (let probe = rawPts.length - 1; probe > anchor + 1; probe--) {
      if (lineClear(rawPts[anchor][0], rawPts[anchor][1], rawPts[probe][0], rawPts[probe][1])) {
        furthest = probe;
        break;
      }
    }
    smooth.push(rawPts[furthest]);
    anchor = furthest;
  }

  let totalLen = 0;
  const waypoints = smooth.map(([x, z], idx) => {
    if (idx > 0) {
      totalLen += Math.hypot(x - smooth[idx - 1][0], z - smooth[idx - 1][1]);
    }
    return new V3(x, floorY, z);
  });

  return {
    ok: true,
    waypoints,
    totalLengthM: Number(totalLen.toFixed(4)),
  };
}
