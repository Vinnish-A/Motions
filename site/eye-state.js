// eye-state.js: Non-invasive controller for Momo's three progressive eye states
// (daily aloof-warmth -> desk_gaze -> subtle anomaly) on the exact same face & rig,
// without modifying site/stage/rig.js. Attaches cleanly via rig.poseHook and coexists
// seamlessly with Phase 1 Orchestration FaceAdapter morph channels.
import * as THREE from 'three';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export const EYE_STATES = ['daily', 'gaze', 'anomaly'];

export class EyeStateController {
  constructor(rig, env) {
    this.rig = rig;
    this.env = env;
    this.mode = 'daily';       // 'daily' | 'gaze' | 'anomaly'
    this.intensity = 0.75;     // 0..1 tunable strength of current mode characteristics
    this.detachedSmile = false; // mouth smiles gently while eyes remain calm/unsmiling
    this.lockCameraInGaze = true;

    // Smoothed blend weights so transitions never pop or leave glitches
    this.w = { daily: 1, gaze: 0, anomaly: 0, smile: 0 };
    this.time = 0;
    this._lastWarpKey = 'none';
    this._wroteFallbackFun = false;
    this._wroteFallbackSpread = false;

    this._cacheMaterials();
    this._installHook();
  }

  _cacheMaterials() {
    this.whiteMat = null;
    this.highlightMat = null;
    this.rig.vrm.scene.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material || [])) {
        if (/Outline/.test(m.name || '')) continue;
        if (/^EyeWhite/.test(m.name || '') && !this.whiteMat) this.whiteMat = m;
        if (/^EyeHighlight/.test(m.name || '') && !this.highlightMat) this.highlightMat = m;
      }
    });

    const snapMat = (m) => {
      if (!m) return null;
      return {
        opacity: m.opacity ?? 1,
        transparent: m.transparent ?? false,
        lit: m.uniforms?.litFactor?.value?.clone?.() || m.color?.clone?.() || new THREE.Color(1, 1, 1),
        shade: m.uniforms?.shadeColorFactor?.value?.clone?.() || null,
        emissive: m.emissive?.clone?.() || new THREE.Color(0, 0, 0),
        emissiveIntensity: m.uniforms?.emissiveIntensity?.value ?? 1,
      };
    };
    this.origWhite = snapMat(this.whiteMat);
    this.origHighlight = snapMat(this.highlightMat);
    this.hasCustomMorphs = Boolean(
      this.rig.morphIdx && 'Momo_EYELID_Aloof_L' in this.rig.morphIdx,
    );
  }

  _installHook() {
    this._origRigUpdate = this.rig.update.bind(this.rig);
    this.rig.update = (pose, dt, opt) => {
      this.applyPreUpdate(pose, dt);
      return this._origRigUpdate(pose, dt, opt);
    };
    const prevHook = this.rig.poseHook;
    this.rig.poseHook = (dt, pose) => {
      if (prevHook) prevHook(dt, pose);
      this._step(dt, pose);
    };
  }

  dispose() {
    this.resetImmediate();
    if (this._origRigUpdate) this.rig.update = this._origRigUpdate;
    this.rig.poseHook = null;
  }

  setState({ mode, intensity, detachedSmile, lockCameraInGaze } = {}) {
    if (mode && EYE_STATES.includes(mode)) this.mode = mode;
    if (typeof intensity === 'number' && Number.isFinite(intensity)) {
      this.intensity = clamp(intensity, 0, 1);
    }
    if (typeof detachedSmile === 'boolean') this.detachedSmile = detachedSmile;
    if (typeof lockCameraInGaze === 'boolean') this.lockCameraInGaze = lockCameraInGaze;
    return this.snapshot();
  }

  resetImmediate() {
    this.mode = 'daily';
    this.detachedSmile = false;
    this.w = { daily: 1, gaze: 0, anomaly: 0, smile: 0 };
    this._applyIris(1, 1, null);
    this._restoreMaterials();
    this.rig.unc.lag = 0;
    this.rig.unc.eyeOff = [0, 0, 0, 0];
    this.rig.unc.noBlink = false;
    for (const m of [
      'Momo_EYELID_Aloof_L', 'Momo_EYELID_Aloof_R',
      'Momo_LOWERLID_Tight_L', 'Momo_LOWERLID_Tight_R',
      'Momo_EYE_Wide_L', 'Momo_EYE_Wide_R',
      'Momo_MTH_DetachedSmile_L', 'Momo_MTH_DetachedSmile_R',
      'Momo_BRW_CalmFlat',
    ]) {
      this.rig.setMorph(m, 0);
    }
    if (this._wroteFallbackFun) {
      this.rig.setMorph('Fcl_MTH_Fun', 0);
      this._wroteFallbackFun = false;
    }
    if (this._wroteFallbackSpread) {
      this.rig.setMorph('Fcl_EYE_Spread', 0);
      this._wroteFallbackSpread = false;
    }
  }

  _restoreMaterials() {
    if (this.whiteMat && this.origWhite) {
      if (this.whiteMat.uniforms?.litFactor) this.whiteMat.uniforms.litFactor.value.copy(this.origWhite.lit);
      else if (this.whiteMat.color) this.whiteMat.color.copy(this.origWhite.lit);
      if (this.whiteMat.uniforms?.shadeColorFactor && this.origWhite.shade) {
        this.whiteMat.uniforms.shadeColorFactor.value.copy(this.origWhite.shade);
      }
    }
    if (this.highlightMat && this.origHighlight) {
      this.highlightMat.opacity = this.origHighlight.opacity;
      if (this.highlightMat.uniforms?.litFactor) {
        this.highlightMat.uniforms.litFactor.value.copy(this.origHighlight.lit);
      } else if (this.highlightMat.color) {
        this.highlightMat.color.copy(this.origHighlight.lit);
      }
      if (this.highlightMat.emissive) this.highlightMat.emissive.copy(this.origHighlight.emissive);
      if (this.highlightMat.uniforms?.emissiveIntensity) {
        this.highlightMat.uniforms.emissiveIntensity.value = this.origHighlight.emissiveIntensity;
      }
    }
  }

  // Called BEFORE rig.update(pose, dt) so gaze target / stillness / blink flags enter IK & head tracking cleanly
  applyPreUpdate(pose, dt) {
    const stepDt = dt > 0 ? dt : 1 / 60;
    this.time += stepDt;
    const rate = 1 - Math.exp(-stepDt / 0.28);
    const tDaily = this.mode === 'daily' ? 1 : 0;
    const tGaze = this.mode === 'gaze' ? 1 : 0;
    const tAnom = this.mode === 'anomaly' ? 1 : 0;
    this.w.daily += (tDaily - this.w.daily) * rate;
    this.w.gaze += (tGaze - this.w.gaze) * rate;
    this.w.anomaly += (tAnom - this.w.anomaly) * rate;
    const tSmile = this.detachedSmile ? 1 : 0;
    this.w.smile += (tSmile - this.w.smile) * rate;

    const k = this.intensity;
    const lockW = clamp((this.w.gaze * 0.88 + this.w.anomaly) * (0.45 + 0.55 * k), 0, 1);

    if (lockW > 0.12 && this.lockCameraInGaze && this.env?.camPos) {
      const cam = this.env.camPos();
      pose.gaze.lerp(cam, lockW);
      pose.headFollow = THREE.MathUtils.lerp(pose.headFollow, 0.74, lockW * 0.85);
      if (lockW > 0.52) pose.fixate = 'lock';
    }
    pose.still = clamp(pose.still + (this.w.gaze * 0.42 + this.w.anomaly * 0.84) * k, 0, 0.94);

    // Modulate blink interval smoothly without abrupt stuck eyelids
    const B = this.rig.blink;
    if (B && B.t < 0 && dt > 0) {
      const slowFactor =
        this.w.daily * (1 + 0.16 * k) +
        this.w.gaze * (1 + 1.45 * k) +
        this.w.anomaly * (1 + 5.2 * k);
      if (slowFactor > 1.02) {
        B.next += dt * (1 - 1 / slowFactor);
      }
    }

    // Subtle L/R eyeball desynchronization in anomaly state (gradual, reversible, zero residuum in daily)
    const wA = this.w.anomaly * k;
    if (wA > 0.015) {
      this.rig.unc.lag = 0.135 * wA;
      const drift = Math.sin(this.time * 0.73) * 0.005 * wA;
      this.rig.unc.eyeOff = [
        -0.011 * wA + drift,
        0.006 * wA,
        0.014 * wA - drift * 0.7,
        -0.007 * wA,
      ];
    } else {
      this.rig.unc.lag = 0;
      this.rig.unc.eyeOff = [0, 0, 0, 0];
    }
  }

  _applyIris(pupil, tone, cap) {
    const closeToDefault = Math.abs(pupil - 1) < 0.025 && Math.abs(tone - 1) < 0.025 && cap == null;
    if (closeToDefault) {
      if (this._lastWarpKey !== 'none') {
        this.rig.setIrisWarp(null);
        this._lastWarpKey = 'none';
      }
      return;
    }
    const qp = Math.round(pupil * 25) / 25;
    const qt = Math.round(tone * 25) / 25;
    const qc = cap == null ? null : Math.round(cap / 8) * 8;
    const key = `${qp}:${qt}:${qc}`;
    if (key !== this._lastWarpKey) {
      this.rig.setIrisWarp(1.0, 0, qp, null, qt, qc);
      this._lastWarpKey = key;
    }
  }

  // Runs inside rig.poseHook right before expressionManager.update() & _applyMorphs()
  _step(_dt, _pose) {
    const em = this.rig.vrm.expressionManager;
    const k = this.intensity;
    const wD = this.w.daily;
    const wG = this.w.gaze;
    const wA = this.w.anomaly;

    // 1. Pupil constriction & iris tone mismatch across states
    const pupil = 1.0 - 0.16 * wG * k - 0.34 * wA * k;
    const tone = 1.0 - 0.04 * wG * k - 0.14 * wA * k;
    const cap = wA * k > 0.35 ? THREE.MathUtils.lerp(220, 148, wA * k) : null;
    this._applyIris(pupil, tone, cap);

    // 2. Highlight & Sclera optical progression
    if (this.highlightMat && this.origHighlight) {
      this.highlightMat.transparent = true;
      const flicker = wA > 0.05 ? 1 - 0.18 * wA * k * (0.5 + 0.5 * Math.sin(this.time * 4.3)) : 1;
      const op = clamp(
        this.origHighlight.opacity * (1.0 - 0.22 * wG * k - 0.72 * wA * k) * flicker,
        0.08,
        1.0,
      );
      this.highlightMat.opacity = op;
      const rCol = THREE.MathUtils.lerp(1.0, 0.72, (0.35 * wG + wA) * k);
      const gCol = THREE.MathUtils.lerp(1.0, 0.82, (0.25 * wG + wA) * k);
      const bCol = 1.0;
      if (this.highlightMat.uniforms?.litFactor) {
        this.highlightMat.uniforms.litFactor.value.setRGB(
          this.origHighlight.lit.r * rCol,
          this.origHighlight.lit.g * gCol,
          this.origHighlight.lit.b * bCol,
        );
      }
      if (this.highlightMat.emissive) {
        const eScale = clamp(1.0 - 0.20 * wG * k - 0.78 * wA * k, 0.05, 1.2);
        this.highlightMat.emissive.copy(this.origHighlight.emissive).multiplyScalar(eScale);
      }
    }

    if (this.whiteMat && this.origWhite) {
      const greyK = wA * k;
      const rW = THREE.MathUtils.lerp(1.0, 0.855, greyK);
      const gW = THREE.MathUtils.lerp(1.0, 0.865, greyK);
      const bW = THREE.MathUtils.lerp(1.0, 0.895, greyK);
      if (this.whiteMat.uniforms?.litFactor) {
        this.whiteMat.uniforms.litFactor.value.setRGB(
          this.origWhite.lit.r * rW,
          this.origWhite.lit.g * gW,
          this.origWhite.lit.b * bW,
        );
      }
      if (this.whiteMat.uniforms?.shadeColorFactor && this.origWhite.shade) {
        this.whiteMat.uniforms.shadeColorFactor.value.setRGB(
          this.origWhite.shade.r * rW,
          this.origWhite.shade.g * gW,
          this.origWhite.shade.b * bW,
        );
      }
    }

    // 3. Upper/lower eyelids, calm aloof poise, anomaly micro-asymmetry & smile-eye decoupling
    const happyVal = em?.getValue('happy') || 0;
    const decoupleK = clamp(Math.max(this.w.smile, (wG * 0.85 + wA) * (happyVal > 0.02 ? 1 : 0)), 0, 1);

    if (em && decoupleK > 0.01 && happyVal > 0.01) {
      em.setValue('happy', happyVal * (1 - 0.88 * decoupleK));
    }

    const mouthSmileW = clamp(Math.max(this.w.smile * (0.34 + 0.28 * k), happyVal * decoupleK * 0.95), 0, 0.72);
    const twitch =
      wA * k > 0.25 && Math.sin(this.time * 7.9) > 0.92
        ? 0.14 * wA * k * Math.sin(this.time * 37.0) ** 2
        : 0;

    if (this.hasCustomMorphs) {
      this.rig.setMorph('Momo_EYELID_Aloof_L', clamp(0.05 * wD * k + 0.06 * wG * k, 0, 0.35));
      this.rig.setMorph('Momo_EYELID_Aloof_R', clamp(0.05 * wD * k + 0.07 * wG * k + 0.14 * wA * k, 0, 0.42));
      this.rig.setMorph('Momo_LOWERLID_Tight_L', clamp(0.16 * wD * k + 0.34 * wG * k + 0.26 * wA * k, 0, 0.70));
      this.rig.setMorph('Momo_LOWERLID_Tight_R', clamp(0.16 * wD * k + 0.34 * wG * k + 0.44 * wA * k + twitch, 0, 0.78));
      this.rig.setMorph('Momo_EYE_Wide_L', clamp(0.26 * wA * k, 0, 0.55));
      this.rig.setMorph('Momo_EYE_Wide_R', clamp(0.08 * wA * k, 0, 0.35));
      this.rig.setMorph('Momo_BRW_CalmFlat', clamp((0.22 * wD + 0.30 * wG + 0.18 * wA) * k, 0, 0.5));
      const clipDetL = this.rig._clipDetachedSmileL ?? 0;
      const clipDetR = this.rig._clipDetachedSmileR ?? 0;
      this.rig.setMorph('Momo_MTH_DetachedSmile_L', Math.max(mouthSmileW, clipDetL));
      this.rig.setMorph('Momo_MTH_DetachedSmile_R', Math.max(mouthSmileW * (1 - 0.14 * wA * k), clipDetR));
    } else {
      const funW = mouthSmileW * 0.65;
      if (funW > 0.001) {
        this.rig.setMorph('Fcl_MTH_Fun', funW);
        this._wroteFallbackFun = true;
      } else if (this._wroteFallbackFun) {
        this.rig.setMorph('Fcl_MTH_Fun', 0);
        this._wroteFallbackFun = false;
      }
      const spreadW = clamp(0.22 * wA * k, 0, 0.45);
      if (spreadW > 0.001) {
        this.rig.setMorph('Fcl_EYE_Spread', spreadW);
        this._wroteFallbackSpread = true;
      } else if (this._wroteFallbackSpread) {
        this.rig.setMorph('Fcl_EYE_Spread', 0);
        this._wroteFallbackSpread = false;
      }
      if (em && wA * k > 0.05) {
        const bR = em.getValue('blinkRight') || 0;
        em.setValue('blinkRight', clamp(bR + 0.07 * wA * k + twitch * 0.5, 0, 0.85));
      }
    }
  }

  snapshot() {
    return {
      mode: this.mode,
      intensity: Number(this.intensity.toFixed(3)),
      detachedSmile: this.detachedSmile,
      weights: {
        daily: Number(this.w.daily.toFixed(3)),
        gaze: Number(this.w.gaze.toFixed(3)),
        anomaly: Number(this.w.anomaly.toFixed(3)),
        smile: Number(this.w.smile.toFixed(3)),
      },
      hasCustomMorphs: this.hasCustomMorphs,
      eyeLagS: Number((this.rig.unc.lag || 0).toFixed(4)),
      highlightOpacity: this.highlightMat ? Number(this.highlightMat.opacity.toFixed(3)) : 1,
    };
  }
}
