// Hierarchical Resource Lock & Ownership Manager (Spec §6).
// Prevents conflicting controllers from writing to the same body/prop channels simultaneously,
// enforces deterministic lock ordering to prevent deadlocks, and guarantees leak-free cleanup.

export const KNOWN_RESOURCES = [
  'root',
  'support',
  'pelvis',
  'torso',
  'head',
  'gaze',
  'arm.L',
  'arm.R',
  'hand.L',
  'hand.R',
  'leg.L',
  'leg.R',
  'foot.L',
  'foot.R',
  'activity',
];

// Canonical rank for deterministic lock acquisition.
function resourceRank(res) {
  const idx = KNOWN_RESOURCES.indexOf(res);
  if (idx >= 0) return idx;
  if (res.startsWith('face.')) return 100;
  if (res.startsWith('object.')) return 200;
  return 300;
}

export function normalizeResourceSpecs(specs = []) {
  const map = new Map();
  for (const item of specs) {
    const spec = typeof item === 'string' ? { id: item, mode: 'exclusive' } : item;
    if (!spec || !spec.id) continue;
    const prev = map.get(spec.id);
    // Escalate to exclusive if requested in both modes by the same owner.
    if (!prev || spec.mode === 'exclusive') {
      map.set(spec.id, { id: spec.id, mode: spec.mode === 'shared' ? 'shared' : 'exclusive' });
    }
  }
  return [...map.values()].sort((a, b) => {
    const d = resourceRank(a.id) - resourceRank(b.id);
    return d !== 0 ? d : a.id.localeCompare(b.id);
  });
}

export class ResourceManager {
  constructor() {
    // resId -> { mode: 'exclusive' | 'shared', holders: Set<ownerId> }
    this.locks = new Map();
    this.ownerResources = new Map();
  }

  canAcquire(ownerId, specs) {
    const normalized = normalizeResourceSpecs(specs);
    for (const { id, mode } of normalized) {
      const entry = this.locks.get(id);
      if (!entry || entry.holders.size === 0) continue;
      if (entry.holders.size === 1 && entry.holders.has(ownerId)) continue;
      if (entry.mode === 'exclusive' || mode === 'exclusive') {
        return {
          ok: false,
          conflictResource: id,
          holders: [...entry.holders].filter((h) => h !== ownerId),
        };
      }
    }
    return { ok: true };
  }

  acquire(ownerId, specs) {
    const normalized = normalizeResourceSpecs(specs);
    const check = this.canAcquire(ownerId, normalized);
    if (!check.ok) return { ...check, delta: [] };

    const delta = [];
    let owned = this.ownerResources.get(ownerId);
    if (!owned) {
      owned = new Set();
      this.ownerResources.set(ownerId, owned);
    }
    for (const { id, mode } of normalized) {
      let entry = this.locks.get(id);
      if (!entry) {
        entry = { mode, holders: new Set() };
        this.locks.set(id, entry);
      }
      if (mode === 'exclusive') entry.mode = 'exclusive';
      if (!entry.holders.has(ownerId)) {
        entry.holders.add(ownerId);
        owned.add(id);
        delta.push({ op: 'acquire', resource: id, mode, ownerId });
      }
    }
    return { ok: true, delta };
  }

  releaseOwner(ownerId) {
    const owned = this.ownerResources.get(ownerId);
    if (!owned) return [];
    const delta = [];
    for (const id of [...owned]) {
      const entry = this.locks.get(id);
      if (entry) {
        entry.holders.delete(ownerId);
        if (entry.holders.size === 0) this.locks.delete(id);
      }
      delta.push({ op: 'release', resource: id, ownerId });
    }
    this.ownerResources.delete(ownerId);
    return delta;
  }

  releaseResources(ownerId, resourceIds) {
    const owned = this.ownerResources.get(ownerId);
    if (!owned) return [];
    const delta = [];
    for (const id of resourceIds) {
      if (!owned.has(id)) continue;
      owned.delete(id);
      const entry = this.locks.get(id);
      if (entry) {
        entry.holders.delete(ownerId);
        if (entry.holders.size === 0) this.locks.delete(id);
      }
      delta.push({ op: 'release', resource: id, ownerId });
    }
    if (owned.size === 0) this.ownerResources.delete(ownerId);
    return delta;
  }

  releaseAll() {
    const delta = [];
    for (const ownerId of [...this.ownerResources.keys()]) {
      delta.push(...this.releaseOwner(ownerId));
    }
    this.locks.clear();
    this.ownerResources.clear();
    return delta;
  }

  snapshot() {
    const out = {};
    for (const [id, entry] of this.locks.entries()) {
      if (entry.holders.size > 0) {
        out[id] = { mode: entry.mode, holders: [...entry.holders] };
      }
    }
    return out;
  }

  activeCount() {
    return this.locks.size;
  }
}
