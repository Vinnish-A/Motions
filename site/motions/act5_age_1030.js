import * as THREE from 'three';

export default {
  name: 'act5_age_1030',
  zh: '一千零三十天：自习室灯光与屏幕依次熄灭，绿萝枯黄，衣发渐湿，暗夜中唯余手里的旧圆珠笔散发微光',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'need',
  interruptible: false,
  dur: () => 17.0,
  init(c) { c.rig.clearAge?.(); },
  run(c) {
    const { P, rig, t } = c;
    Object.assign(P, { still: 1, blink: false, noise: 0, breath: 0, headFollow: 0 });
    P.penHeld = 1;

    const st = c.saved('ageState', () => {
      let sc = rig.vrm?.scene;
      while (sc && sc.parent) sc = sc.parent;
      const lights = [];
      const clothColors = [];
      const plantMats = [];
      const monMats = [];
      const penMats = [];
      if (sc) {
        sc.traverse((o) => {
          if (o.isLight) {
            lights.push({ l: o, i: o.intensity, c: o.color.clone() });
          }
          if (o.isMesh) {
            const mats = [].concat(o.material).filter(Boolean);
            for (const m of mats) {
              if (m.emissiveMap && o.parent?.name === 'secondary_monitor') {
                monMats.push({ m, ei: m.emissiveIntensity ?? 0.72, col: m.color?.clone() });
              } else if (m.color && !m.name && Math.abs(m.color.g - 0.53) < 0.14 && m.color.g > m.color.r + 0.06) {
                plantMats.push({ m, col: m.color.clone() });
              }
            }
          }
        });
      }
      rig.vrm?.scene?.traverse((o) => {
        if (o.isMesh) {
          for (const m of [].concat(o.material).filter(Boolean)) {
            if (/CLOTH|HAIR/.test(m.name || '')) {
              for (const ch of [m.color, m.uniforms?.litFactor?.value, m.uniforms?.shadeColorFactor?.value]) {
                if (ch && ch.clone) clothColors.push({ ch, orig: ch.clone() });
              }
            }
          }
        }
      });
      rig.pen?.traverse?.((o) => {
        if (o.isMesh) {
          for (const m of [].concat(o.material).filter(Boolean)) {
            penMats.push({
              m,
              col: m.color?.clone(),
              em: m.emissive?.clone(),
              ei: m.emissiveIntensity ?? 0,
            });
          }
        }
      });
      const penGlow = new THREE.PointLight(0xffcf68, 0, 0.42, 1.4);
      rig.pen?.add?.(penGlow);
      return { lights, clothColors, plantMats, monMats, penMats, penGlow };
    });

    const lampOff = c.w(0.6, 1.8);
    const monOff = c.w(2.4, 3.8);
    const wilt = c.w(5.0, 10.0);
    const soak = c.w(9.5, 14.5);
    const dark = c.w(12.5, 16.4);
    const penGlowK = c.w(11.5, 16.2);

    // 1. Extinguish desk lamp -> monitor -> room ambient into deep darkness
    for (const { l, i } of st.lights) {
      if (l === st.penGlow) continue;
      let mult = 1.0;
      if (l.isPointLight && l.position.x < 0.30) mult = (1 - lampOff) * (1 - dark);
      else if (l.isPointLight) mult = (1 - monOff) * (1 - dark);
      else if (l.isDirectionalLight) mult = (1 - 0.55 * lampOff) * (1 - 0.45 * monOff) * (1 - 0.94 * dark);
      else mult = (1 - 0.35 * lampOff) * (1 - 0.30 * monOff) * (1 - 0.92 * dark);
      l.intensity = i * Math.max(0.02, mult);
    }

    // 2. Monitor screen powers off
    for (const { m, ei, col } of st.monMats) {
      m.emissiveIntensity = ei * (1 - monOff);
      if (col) m.color.copy(col).multiplyScalar(1 - 0.88 * monOff);
    }

    // 3. Pothos wilts and browns
    const deadLeaf = new THREE.Color(0x3a2e1e);
    for (const { m, col } of st.plantMats) {
      m.color.copy(col).lerp(deadLeaf, wilt);
    }

    // 4. Momo's clothes & hair slowly darken as if soaked through, head sinks imperceptibly
    for (const { ch, orig } of st.clothColors) {
      ch.copy(orig).multiplyScalar(1 - 0.76 * soak);
    }
    P.head.x += 0.14 * c.w(3.0, 15.5);
    P.lean.x += 0.05 * c.w(4.0, 15.5);

    // 5. Only the old ballpoint pen glows warm golden-amber in the dark
    st.penGlow.intensity = 0.55 * penGlowK;
    const glowCol = new THREE.Color(0xffdc75);
    for (const { m, col, em, ei } of st.penMats) {
      if (m.emissive && em) {
        m.emissive.copy(em).lerp(glowCol, penGlowK);
        m.emissiveIntensity = ei + 1.65 * penGlowK;
      } else if (m.color && col) {
        m.color.copy(col).lerp(glowCol, 0.85 * penGlowK);
      }
    }

    c.emit(1.5, 'lamp_out', { index: 0 });
    c.emit(3.6, 'lamp_out', { index: 1 });
    c.emit(16.5, 'pen_only');
  },
  end(c) {
    const st = c.inst?.params?.ageState;
    if (!st) return;
    const cleanup = () => {
      for (const { l, i, c: col } of st.lights) { l.intensity = i; l.color.copy(col); }
      for (const { m, ei, col } of st.monMats) { m.emissiveIntensity = ei; if (col) m.color.copy(col); }
      for (const { m, col } of st.plantMats) m.color.copy(col);
      for (const { ch, orig } of st.clothColors) ch.copy(orig);
      for (const { m, col, em, ei } of st.penMats) {
        if (col && m.color) m.color.copy(col);
        if (em && m.emissive) m.emissive.copy(em);
        m.emissiveIntensity = ei;
      }
      st.penGlow?.removeFromParent?.();
      delete c.rig.clearAge;
    };
    if (!c.completed) cleanup();
    else c.rig.clearAge = cleanup;
  },
};
