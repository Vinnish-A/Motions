// Face & FACS Action Unit Adapter (Spec §4.2).
// Bridges FACS AUs, bilateral/unilateral morphs, and VRM FACES presets with explicit
// attack/hold/release envelopes while preventing duplicate uncontrolled morph writes.
import { FACES } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

export class FaceAdapter {
  constructor(rig, bodyProfile) {
    this.rig = rig;
    this.profile = bodyProfile;
    // channelKey -> { channel, side, weight, t, attack, hold, release, active, status }
    this.layers = new Map();
    this.ownedMorphs = new Set();
  }

  set(channel, { side = 'both', weight = 0.3, attack = 0.2, hold = 1.2, release = 0.35 } = {}) {
    const w = clamp(weight, 0, 1);
    // Check preset FACES first, then FACS AU catalog, then direct VRM expression
    if (Object.hasOwn(FACES, channel)) {
      const key = `preset:${channel}`;
      this.layers.set(key, { kind: 'preset', channel, side: 'both', weight: w, t: 0, attack, hold, release, status: 'native' });
      return { ok: true, status: 'native', key };
    }

    const au = this.profile?.faceChannels?.[channel];
    if (au) {
      if (au.status === 'unsupported') {
        return { ok: false, status: 'unsupported', error: `unsupported_face_channel:${channel}`, note: au.note };
      }
      if ((side === 'L' || side === 'R') && !au.bilateral) {
        return {
          ok: true,
          status: 'approximate',
          note: `${channel} 不支持独立单侧控制，自动降级为双侧近似`,
          key: this._addAuLayer(channel, 'both', w, attack, hold, release, 'approximate'),
        };
      }
      const key = this._addAuLayer(channel, side, w, attack, hold, release, au.status);
      return { ok: true, status: au.status, note: au.note, key };
    }

    if (['happy', 'relaxed', 'sad', 'surprised', 'angry'].includes(channel)) {
      const key = `expr:${channel}`;
      this.layers.set(key, { kind: 'expr', channel, side: 'both', weight: w, t: 0, attack, hold, release, status: 'native' });
      return { ok: true, status: 'native', key };
    }

    return { ok: false, status: 'unsupported', error: `unknown_face_channel:${channel}` };
  }

  _addAuLayer(channel, side, weight, attack, hold, release, status) {
    const key = `au:${channel}:${side}`;
    this.layers.set(key, { kind: 'au', channel, side, weight, t: 0, attack, hold, release, status });
    return key;
  }

  clearAll() {
    for (const m of this.ownedMorphs) this.rig.setMorph(m, 0);
    this.ownedMorphs.clear();
    this.layers.clear();
  }

  //Evaluates active envelopes and writes deduplicated max-pooled weights into `pose` and `rig.setMorph`.
  apply(pose, dt) {
    const morphPool = new Map();

    for (const [key, layer] of [...this.layers.entries()]) {
      layer.t += dt;
      const t1 = Math.max(0.01, layer.attack);
      const t2 = t1 + Math.max(0, layer.hold);
      const t3 = t2 + Math.max(0.01, layer.release);
      if (layer.t >= t3) {
        this.layers.delete(key);
        continue;
      }

      let env = 1;
      if (layer.t < t1) env = ease.sine(layer.t / t1);
      else if (layer.t > t2) env = 1 - ease.sine((layer.t - t2) / (t3 - t2));
      const val = clamp(layer.weight * env, 0, 1);

      if (layer.kind === 'preset') {
        const recipe = FACES[layer.channel] || {};
        for (const k of ['happy', 'relaxed', 'sad', 'surprised', 'angry']) {
          if (recipe[k]) pose.expr[k] = Math.max(pose.expr[k] || 0, clamp(recipe[k] * (val / 0.3), 0, 0.5));
        }
        if (recipe.lid) pose.lid = Math.max(pose.lid || 0, recipe.lid * env);
      } else if (layer.kind === 'expr') {
        pose.expr[layer.channel] = Math.max(pose.expr[layer.channel] || 0, Math.min(0.5, val));
      } else if (layer.kind === 'au') {
        const au = this.profile.faceChannels[layer.channel];
        if (!au) continue;
        if ((layer.side === 'L' || layer.side === 'R') && au.bilateral) {
          const mName = layer.side === 'L' ? au.bilateralMorphs[0] : au.bilateralMorphs[1];
          morphPool.set(mName, Math.max(morphPool.get(mName) || 0, val));
          if (layer.channel === 'blink') pose.blink = false;
        } else {
          if (au.vrmExpression && ['happy', 'relaxed', 'sad', 'surprised', 'angry'].includes(au.vrmExpression)) {
            pose.expr[au.vrmExpression] = Math.max(pose.expr[au.vrmExpression] || 0, Math.min(0.5, val));
          }
          for (const mName of au.morphs) {
            morphPool.set(mName, Math.max(morphPool.get(mName) || 0, val));
          }
          if (layer.channel === 'blink' && val > 0.25) {
            pose.blink = false;
            pose.lid = Math.max(pose.lid || 0, val);
          }
        }
      }
    }

    // Clear morphs that dropped to 0, write active morphs once (zero duplicate cumulative writes).
    for (const prevMorph of [...this.ownedMorphs]) {
      if (!morphPool.has(prevMorph)) {
        this.rig.setMorph(prevMorph, 0);
        this.ownedMorphs.delete(prevMorph);
      }
    }
    for (const [mName, w] of morphPool.entries()) {
      this.rig.setMorph(mName, w);
      this.ownedMorphs.add(mName);
    }
  }

  snapshot() {
    const out = [];
    for (const [key, l] of this.layers.entries()) {
      out.push({ key, channel: l.channel, side: l.side, weight: Number(l.weight.toFixed(3)), status: l.status });
    }
    return out;
  }
}
