// High-dread 3D VRM Horror Expression, Anatomical UV Pathology, GLSL Split-Mandible Deformer,
// Adaptive Near-Lens DV Flashlight & Localized Tracking-Glitch Controller (`docs/momo-scare-orchestration.md`).
// Visual benchmarks:
//   - `gonjiam_possessed`: Gonjiam: Haunted Asylum (near-lens DV cold beam with pitch-black background falloff,
//     drained human bone pallor, flooded glossy obsidian-black eyeballs with dual camcorder IR diode glints,
//     anatomical tear-trough vascular bruising, 12Hz silent whisper lip tremor)
//   - `juon_kayako`: Ju-On: The Grudge (stark chalk-white corpse pallor, sunken bruised orbital caverns,
//     verified `iris_real.png` blood-veined `下三白` pinpoint death glare, broken-neck 15° snap,
//     split-lip unhinged mandible scream into a pitch-black throat chasm)
//   - `black_face`: Localized light-devouring hollowed black facial mask preserving head/hair/room continuity
//   - `tracking_glitch`: Asymmetric eye/mouth desync + face-localized scanline tear & RGB split
import * as THREE from 'three';
import { makeRng } from '../stage/rig.js';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export const HORROR_MODES = {
  none: { id: 'none', label: '无（正常日常/三态眼神）' },
  subtle_mismatch: { id: 'subtle_mismatch', label: '轻拍失配（嘴角笑而眼神死冷·偏离画外）' },
  tracking_glitch: { id: 'tracking_glitch', label: '面部跟踪故障（五官失步错位 + 局部扫描撕裂）' },
  black_face: { id: 'black_face', label: '局部黑脸遮蔽（五官塌陷噬光黑洞·保持轮廓）' },
  gonjiam_possessed: { id: 'gonjiam_possessed', label: '《昆池岩》漆黑满瞳（近距夜视手电·苍白淤青眼袋·12Hz鬼语颤唇）' },
  juon_kayako: { id: 'juon_kayako', label: '《咒怨》伽椰子死盯（惨白青灰·血丝下三白·下颌脱臼黑洞尖啸）' },
  juon_blood_tears: { id: 'juon_blood_tears', label: '《咒怨》写实血丝瞳与暗红血泪凝视（验证旧版真人虹膜）' },
};

export class HorrorController {
  constructor({ rig, scene, camera, viewport, roomGroup, lights, onViewRequest }) {
    this.rig = rig;
    this.scene = scene;
    this.camera = camera;
    this.viewport = viewport;
    this.roomGroup = roomGroup;
    this.lights = lights; // { hemi, key, rim, lamp, monitorLight }
    this.onViewRequest = onViewRequest;

    this.mode = 'none';
    this.intensity = 0.95;
    this.blackoutActive = false;
    this.lockCamera = true;
    this.time = 0;
    this._dvBaseIntensity = 0;

    // Adaptive near-lens DV camcorder beam: `distance` dynamically hugs `(camToHead + 0.48m)` so Momo's face
    // emerges sharply from 100% pitch-black background darkness with zero exposure blowout at ANY camera distance!
    this.dvLight = new THREE.SpotLight(0xdfe9e4, 0, 1.0, Math.PI * 0.21, 0.84, 0);
    this.dvLight.target.position.set(0, 1.42, 0.02);
    this.scene.add(this.dvLight, this.dvLight.target);

    // Pure-DOM GPU-composited FX layer inside viewport (keeps exactly ONE <canvas> inside #viewport!)
    this.overlay = this._ensureOverlayLayer();

    this._savedMats = new Map();
    this._savedLights = null;
    this._texCache = new Map();
    this._deformUniforms = {
      uJawDrop: { value: 0 },
      uMouthGape: { value: 0 },
      uFaceShear: { value: 0 },
    };

    this.realIrisTex = null;
    this._loadRealIris();
    this._captureOriginalMaterials();
    this._installVertexDeformer();

    this._prevHook = rig.poseHook;
    rig.poseHook = (dt, pose) => {
      this._prevHook?.(dt, pose);
      this._applyPostPose(dt, pose);
    };
  }

  _ensureOverlayLayer() {
    let el = this.viewport.querySelector('div.horror-fx-overlay');
    if (!el) {
      el = document.createElement('div');
      el.className = 'horror-fx-overlay';
      Object.assign(el.style, {
        position: 'absolute',
        inset: '0',
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: '4',
        display: 'none',
        overflow: 'hidden',
      });
      this._glitchBars = [];
      for (let i = 0; i < 8; i++) {
        const bar = document.createElement('div');
        Object.assign(bar.style, {
          position: 'absolute',
          display: 'none',
          pointerEvents: 'none',
          mixBlendMode: 'screen',
        });
        el.appendChild(bar);
        this._glitchBars.push(bar);
      }
      this.viewport.appendChild(el);
    }
    return el;
  }

  _loadRealIris() {
    const loader = new THREE.TextureLoader();
    loader.load(
      new URL('../assets/horror/iris_real.png', import.meta.url).href,
      (tex) => {
        tex.flipY = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        this.realIrisTex = tex;
        if (this.mode === 'juon_kayako' || this.mode === 'juon_blood_tears' || this.mode === 'tracking_glitch') {
          this._applyMaterialState(this.mode, this.intensity);
        }
      },
      undefined,
      () => {},
    );
  }

  _captureOriginalMaterials() {
    this.rig.vrm.scene.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material || [])) {
        if (!m || this._savedMats.has(m)) continue;
        this._savedMats.set(m, {
          map: m.map,
          shadeMultiplyTexture: m.shadeMultiplyTexture,
          emissiveMap: m.emissiveMap,
          matcapTexture: m.matcapTexture,
          matcapFactor: m.matcapFactor ? m.matcapFactor.clone() : null,
          emissive: m.emissive ? m.emissive.clone() : null,
          emissiveIntensity: m.uniforms?.emissiveIntensity?.value ?? m.emissiveIntensity ?? 1,
          toony: m.uniforms?.shadingToonyFactor?.value ?? null,
          shift: m.uniforms?.shadingShiftFactor?.value ?? null,
          lit: m.uniforms?.litFactor?.value ? m.uniforms.litFactor.value.clone() : null,
          shade: m.uniforms?.shadeColorFactor?.value ? m.uniforms.shadeColorFactor.value.clone() : null,
          rim: m.rimLightingMixFactor ?? null,
          alphaTest: m.alphaTest,
        });
      }
    });
  }

  // Exact split-lip GLSL mandible deformer measured directly on `momo-aloof.vrm` rest coordinates:
  // Upper lip (`position.y >= 1.3848`) stays anchored under the nose while lower lip & mandible (`position.y <= 1.3847`)
  // unhinge downward into an agonized Kayako death-rattle chasm!
  _installVertexDeformer() {
    const U = this._deformUniforms;

    this.rig.vrm.scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      for (const m of [].concat(o.material || [])) {
        if (!m || /Outline/.test(m.name)) continue;
        if (!/^(Face_00_SKIN|FaceMouth_00_FACE|FaceEyeline_00_FACE|FaceBrow_00_FACE)$/.test(m.name)) continue;
        if (m.userData._horrorDeformerInstalled) continue;
        m.userData._horrorDeformerInstalled = true;
        const prevCompile = m.onBeforeCompile;
        m.onBeforeCompile = (shader, renderer) => {
          prevCompile?.(shader, renderer);
          shader.uniforms.uHorrorJawDrop = U.uJawDrop;
          shader.uniforms.uHorrorMouthGape = U.uMouthGape;
          shader.uniforms.uHorrorFaceShear = U.uFaceShear;
          shader.vertexShader =
            `uniform float uHorrorJawDrop;\nuniform float uHorrorMouthGape;\nuniform float uHorrorFaceShear;\n` +
            shader.vertexShader.replace(
              '#include <morphtarget_vertex>',
              `#include <morphtarget_vertex>
              if (abs(uHorrorJawDrop) > 0.0001 || abs(uHorrorFaceShear) > 0.0001) {
                // Exact upper/lower lip rest split at y = 1.38475 in momo-aloof.vrm!
                float dzFront = smoothstep(0.015, 0.062, position.z);
                float rX = abs(position.x);
                if (uHorrorJawDrop > 0.0001 && position.y < 1.3850 && position.y > 1.3050) {
                  float lowerMask = smoothstep(1.3850, 1.3832, position.y)
                                  * smoothstep(1.3050, 1.3320, position.y)
                                  * dzFront
                                  * smoothstep(0.068, 0.016, rX);
                  transformed.y -= uHorrorJawDrop * lowerMask;
                  transformed.z -= uHorrorJawDrop * 0.16 * lowerMask;
                }
                if (uHorrorMouthGape > 0.0001 && abs(position.y - 1.3835) < 0.020) {
                  float cornerMask = exp(-pow((position.y - 1.3835) / 0.011, 2.0))
                                   * smoothstep(0.038, 0.006, rX)
                                   * dzFront;
                  transformed.x *= (1.0 + uHorrorMouthGape * 0.24 * cornerMask);
                }
                if (abs(uHorrorFaceShear) > 0.0001 && position.x > 0.002 && abs(position.y - 1.405) < 0.11) {
                  float shMask = smoothstep(0.002, 0.032, position.x) * dzFront;
                  transformed.y -= uHorrorFaceShear * shMask;
                  transformed.x += uHorrorFaceShear * 0.35 * shMask;
                }
              }`,
            );
        };
        m.needsUpdate = true;
      }
    });
  }

  _getAbyssBlackTexture() {
    if (this._texCache.has('util:abyss_black')) return this._texCache.get('util:abyss_black');
    const cv = document.createElement('canvas');
    cv.width = 32;
    cv.height = 32;
    const c = cv.getContext('2d');
    c.fillStyle = '#010102';
    c.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(cv);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    this._texCache.set('util:abyss_black', tex);
    return tex;
  }

  // Paint high-resolution 2048x2048 anatomical UV horror skin map directly onto Momo's 3D face topology!
  // Zero artificial stripes or comic green/blue tint: authentic blood-drained human pallor + anatomical
  // tear-trough vascular bruising + clotted dark mucosal waterlines!
  _getHorrorSkinTexture(kind) {
    if (this._texCache.has(`skin:${kind}`)) return this._texCache.get(`skin:${kind}`);
    const fp = this.rig._faceParts();
    const origImg = fp.orig?.skin?.map?.image;
    if (!origImg) return null;

    const geo = this.rig._eyeGeometry();
    const W = 2048;
    const H = Math.round(2048 * ((origImg.height || 1024) / (origImg.width || 1024)));
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const c = cv.getContext('2d');
    c.drawImage(origImg, 0, 0, W, H);

    const suv = (x, y) => {
      const h = this.rig._hit(geo.skin, x, y);
      return h ? [h.u * W, h.v * H] : null;
    };

    const eL = geo.eyes.L;
    const eR = geo.eyes.R;
    if (!eL || !eR) return null;
    const midX = (eL.cx + eR.cx) * 0.5;
    const midY = (eL.cy + eR.cy) * 0.5;
    const eyeSpan = Math.abs(eL.cx - eR.cx);
    const pxPerM = (() => {
      const a = suv(eL.cx, eL.lid(eL.cx));
      const b = suv(eL.cx, eL.lid(eL.cx) - 0.004);
      return a && b ? clamp(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.004, 3200, 6800) : 4600;
    })();

    if (kind === 'black_face') {
      // Localized Black-Face Occlusion (`docs/momo-scare-orchestration.md` Stage 2b):
      const ctr = suv(midX, midY - eyeSpan * 0.22);
      if (ctr) {
        const rx = eyeSpan * 0.96 * pxPerM;
        const ry = eyeSpan * 1.20 * pxPerM;
        c.save();
        c.translate(ctr[0], ctr[1]);
        c.scale(1, ry / Math.max(1, rx));
        const g = c.createRadialGradient(0, 0, rx * 0.22, 0, 0, rx);
        g.addColorStop(0, 'rgba(1, 2, 4, 0.998)');
        g.addColorStop(0.64, 'rgba(3, 4, 7, 0.975)');
        g.addColorStop(0.85, 'rgba(10, 12, 17, 0.74)');
        g.addColorStop(1, 'rgba(16, 18, 24, 0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(0, 0, rx, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      for (const e of [eL, eR]) {
        const ec = suv(e.cx, e.lid(e.cx) - e.R * 0.14);
        if (!ec) continue;
        const r = e.R * 2.25 * pxPerM;
        const eg = c.createRadialGradient(ec[0], ec[1], 2, ec[0], ec[1], r);
        eg.addColorStop(0, 'rgba(0,0,0,1)');
        eg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = eg;
        c.beginPath();
        c.arc(ec[0], ec[1], r, 0, Math.PI * 2);
        c.fill();
      }
    } else {
      const isGonjiam = kind === 'gonjiam_possessed';
      // 1. Authentic drained human skin pallor (NOT comic green or blue!):
      //    - Gonjiam: blood-drained pale bone/parchment skin (`#dfd9d2`) under cold camcorder beam
      //    - Ju-On: stark chalk-ash corpse pallor (`#e2e4ea`)
      c.save();
      c.globalCompositeOperation = 'saturation';
      c.fillStyle = isGonjiam ? 'hsl(25, 14%, 50%)' : 'hsl(220, 8%, 50%)';
      c.fillRect(0, 0, W, H);
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = isGonjiam ? 'rgb(228, 224, 218)' : 'rgb(232, 235, 242)';
      c.fillRect(0, 0, W, H);
      c.restore();

      // 2. Tight, symmetric anatomical periorbital tear-trough bruising hugging `e.lid(x)` (using local `e.skinAt` so L & R never hit wrong UV islands!)
      const R = makeRng(isGonjiam ? 0x90a1 : 0x77c3);
      const euv = (e, x, y) => {
        const h = e.skinAt(x, y);
        return h ? [h.u * W, h.v * H] : null;
      };

      for (const e of [eL, eR]) {
        const localK = (() => {
          const a = euv(e, e.cx, e.lid(e.cx));
          const b = euv(e, e.cx, e.lid(e.cx) - 0.003);
          return a && b ? clamp(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.003, 3000, 6200) : 4400;
        })();

        // Tight sub-orbital bruised plum-umber tear trough hugging strictly within [e.xin, e.xout] (zero nasal UV bleed!)
        for (let i = 0; i <= 22; i++) {
          const tSpan = 0.06 + 0.88 * (i / 22);
          const u = (tSpan - 0.5) * 2;
          const x = e.xin + (e.xout - e.xin) * tSpan;
          const lidY = e.lid(x);
          const bagP = euv(e, x, lidY - e.R * (0.11 + 0.12 * (1 - u * u)));
          if (bagP) {
            const rad = e.R * (isGonjiam ? 0.36 : 0.46) * localK;
            const bg = c.createRadialGradient(bagP[0], bagP[1], rad * 0.06, bagP[0], bagP[1], rad);
            bg.addColorStop(0, isGonjiam ? 'rgba(38, 18, 24, 0.22)' : 'rgba(16, 12, 22, 0.28)');
            bg.addColorStop(0.55, isGonjiam ? 'rgba(62, 34, 40, 0.10)' : 'rgba(34, 26, 40, 0.14)');
            bg.addColorStop(1, 'rgba(0,0,0,0)');
            c.fillStyle = bg;
            c.beginPath();
            c.arc(bagP[0], bagP[1], rad, 0, Math.PI * 2);
            c.fill();
          }
        }

        // Raw dark clotted mucosal lower waterline hugging the lower eyelid rim
        const wl = [];
        for (let x = e.xin; (x - e.xout) * e.inward > 0; x -= (e.inward * e.R) / 24) {
          const p = euv(e, x, e.lid(x) - e.R * 0.015);
          if (p) wl.push(p);
        }
        if (wl.length > 1) {
          c.lineCap = 'round';
          c.lineJoin = 'round';
          c.strokeStyle = isGonjiam ? 'rgba(20, 8, 12, 0.88)' : 'rgba(12, 4, 8, 0.94)';
          c.lineWidth = localK * 0.0020;
          c.beginPath();
          wl.forEach((p, idx) => (idx ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
          c.stroke();
        }

        // Ultra-fine sub-dermal vascular capillaries radiating softly below lower lid
        c.lineCap = 'round';
        for (let v = 0; v < 12; v++) {
          const t0 = 0.12 + R() * 0.76;
          let vx = e.xin + (e.xout - e.xin) * t0;
          let vy = e.lid(vx) - e.R * (0.03 + R() * 0.10);
          const vPts = [];
          for (let st = 0; st < 6; st++) {
            const p = euv(e, vx, vy);
            if (p) vPts.push(p);
            vx += (R() - 0.5) * 0.0020;
            vy -= 0.0013 + R() * 0.0016;
          }
          if (vPts.length > 2) {
            c.strokeStyle = isGonjiam ? 'rgba(64, 24, 32, 0.20)' : 'rgba(48, 16, 26, 0.24)';
            c.lineWidth = Math.max(0.8, localK * 0.00036);
            c.beginPath();
            vPts.forEach((p, idx) => (idx ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
            c.stroke();
          }
        }

        // Organic dark tear / clotted blood-tear seepage from inner & central lower lid
        const streaks = isGonjiam
          ? [
              [0.12, 0.034, 0.0014, 'rgba(18, 10, 14, 0.55)'],
              [-0.26, 0.018, 0.0009, 'rgba(28, 14, 18, 0.38)'],
            ]
          : [
              [0.18, 0.052, 0.0021, 'rgba(48, 6, 10, 0.88)'],
              [-0.30, 0.030, 0.0013, 'rgba(22, 4, 8, 0.72)'],
            ];
        for (const [off, len, wid, col] of streaks) {
          let xd = e.cx + e.inward * e.R * off;
          const y0 = e.lid(xd) - e.R * 0.018;
          const steps = 28;
          const pts = [];
          for (let s = 0; s <= steps; s++) {
            const u = s / steps;
            xd += (R() - 0.5) * 0.00024;
            const p = euv(e, xd, y0 - u * len);
            if (p) pts.push([p, wid * (1 - u * 0.58) * localK]);
          }
          c.strokeStyle = col;
          c.lineCap = 'round';
          for (let s = 1; s < pts.length; s++) {
            c.lineWidth = pts[s][1];
            c.beginPath();
            c.moveTo(pts[s - 1][0][0], pts[s - 1][0][1]);
            c.lineTo(pts[s][0][0], pts[s][0][1]);
            c.stroke();
          }
        }
      }

      // 3. Soft gaunt sub-cheekbone hollows & cyanotic bruised lip rim (zero hard vertical nose stripes!)
      for (const sgn of [-1, 1]) {
        const hollowP = suv(midX + sgn * eyeSpan * 0.58, midY - eyeSpan * 0.54);
        if (hollowP) {
          const hr = eyeSpan * 0.34 * pxPerM;
          const hg = c.createRadialGradient(hollowP[0], hollowP[1], 2, hollowP[0], hollowP[1], hr);
          hg.addColorStop(0, 'rgba(24, 22, 28, 0.22)');
          hg.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = hg;
          c.beginPath();
          c.arc(hollowP[0], hollowP[1], hr, 0, Math.PI * 2);
          c.fill();
        }
      }

      const mouthCenter = suv(midX, midY - eyeSpan * 0.68);
      if (mouthCenter) {
        const mrx = eyeSpan * 0.28 * pxPerM;
        const mry = eyeSpan * 0.13 * pxPerM;
        c.save();
        c.translate(mouthCenter[0], mouthCenter[1]);
        c.scale(1, mry / Math.max(1, mrx));
        const mg = c.createRadialGradient(0, 0, mrx * 0.08, 0, 0, mrx);
        mg.addColorStop(0, isGonjiam ? 'rgba(34, 18, 24, 0.52)' : 'rgba(20, 14, 24, 0.62)');
        mg.addColorStop(0.65, isGonjiam ? 'rgba(56, 34, 42, 0.22)' : 'rgba(38, 28, 42, 0.26)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = mg;
        c.beginPath();
        c.arc(0, 0, mrx, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }

      // Delicate damp nose-tip & philtrum cold sweat glint
      const noseTip = suv(midX, midY - eyeSpan * 0.35);
      if (noseTip) {
        const nr = pxPerM * 0.0046;
        const ng = c.createRadialGradient(noseTip[0], noseTip[1], 0.5, noseTip[0], noseTip[1], nr);
        ng.addColorStop(0, 'rgba(245, 252, 252, 0.45)');
        ng.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = ng;
        c.beginPath();
        c.arc(noseTip[0], noseTip[1], nr, 0, Math.PI * 2);
        c.fill();
      }

      // 4. Delicate, tapered, semi-translucent wet temple/cheek hair micro-wisps (emerging naturally from side bangs,
      //    never thick marker strokes across the middle of the nose!)
      const wispSpecs = [
        [eL.cx + 0.022, midY + 0.045, eL.cx + 0.026, eL.cy - 0.005, eL.cx + 0.017, midY - 0.052, 0.00075],
        [eL.cx + 0.024, midY + 0.042, eL.cx + 0.029, eL.cy - 0.008, eL.cx + 0.022, midY - 0.045, 0.00050],
        [eR.cx - 0.022, midY + 0.045, eR.cx - 0.026, eR.cy - 0.005, eR.cx - 0.016, midY - 0.050, 0.00075],
        [midX - 0.010, midY + 0.055, midX - 0.004, midY + 0.022, midX + 0.004, midY - 0.006, 0.00055],
      ];
      for (const [x0, y0, x1, y1, x2, y2, wM] of wispSpecs) {
        const pts = [];
        for (let s = 0; s <= 24; s++) {
          const t = s / 24;
          const omt = 1 - t;
          const x = omt * omt * x0 + 2 * omt * t * x1 + t * t * x2;
          const y = omt * omt * y0 + 2 * omt * t * y1 + t * t * y2;
          const p = suv(x, y);
          if (p) pts.push([p, (1 - t * 0.72) * Math.max(0.8, wM * pxPerM)]);
        }
        for (let s = 1; s < pts.length; s++) {
          const alpha = 0.52 * (1 - (s / pts.length) * 0.65);
          c.strokeStyle = `rgba(24, 16, 15, ${alpha.toFixed(3)})`;
          c.lineWidth = pts[s][1];
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(pts[s - 1][0][0], pts[s - 1][0][1]);
          c.lineTo(pts[s][0][0], pts[s][0][1]);
          c.stroke();
        }
      }
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this._texCache.set(`skin:${kind}`, tex);
    return tex;
  }

  // Flooded glossy obsidian-black Gonjiam eyeball textures (`EyeWhite` + `EyeIris` + crisp camcorder IR diode reflection)
  _getGonjiamEyeTextures() {
    if (this._texCache.has('eyes:gonjiam')) return this._texCache.get('eyes:gonjiam');

    const WW = 1024;
    const WH = 512;
    const wcv = document.createElement('canvas');
    wcv.width = WW;
    wcv.height = WH;
    const wc = wcv.getContext('2d');
    wc.fillStyle = '#060406';
    wc.fillRect(0, 0, WW, WH);

    const geo = this.rig._eyeGeometry();
    for (const e of Object.values(geo.eyes)) {
      const cHit = e.whiteAt(e.cx, e.cy);
      const inHit = e.whiteAt(e.xin, e.cy);
      if (!cHit) continue;
      const cx = cHit.u * WW;
      const cy = cHit.v * WH;
      const rx = inHit ? Math.max(54, Math.hypot(cx - inHit.u * WW, cy - inHit.v * WH) * 1.15) : 110;
      const g = wc.createRadialGradient(cx, cy, rx * 0.68, cx, cy, rx * 1.18);
      g.addColorStop(0, 'rgba(1, 1, 2, 1)');
      g.addColorStop(0.80, 'rgba(2, 3, 5, 0.99)');
      g.addColorStop(0.95, 'rgba(16, 8, 11, 0.96)');
      g.addColorStop(1, 'rgba(24, 12, 15, 0.92)');
      wc.fillStyle = g;
      wc.beginPath();
      wc.arc(cx, cy, rx * 1.2, 0, Math.PI * 2);
      wc.fill();
    }

    const icv = document.createElement('canvas');
    icv.width = 1024;
    icv.height = 512;
    const ic = icv.getContext('2d');
    ic.fillStyle = '#010102';
    ic.fillRect(0, 0, 1024, 512);

    const ecv = document.createElement('canvas');
    ecv.width = 1024;
    ecv.height = 512;
    const ec = ecv.getContext('2d');
    ec.fillStyle = '#000000';
    ec.fillRect(0, 0, 1024, 512);

    for (const u of [0.2515, 0.7485]) {
      const sgn = u < 0.5 ? -1 : 1;
      const gx = u * 1024 + sgn * 8;
      const gy = 0.455 * 512;
      const rg = ec.createRadialGradient(gx, gy, 0, gx, gy, 4.8);
      rg.addColorStop(0, 'rgba(242, 252, 250, 0.98)');
      rg.addColorStop(0.42, 'rgba(185, 215, 212, 0.58)');
      rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ec.fillStyle = rg;
      ec.beginPath();
      ec.arc(gx, gy, 5.0, 0, Math.PI * 2);
      ec.fill();

      const gx2 = gx - sgn * 8.5;
      const gy2 = gy + 6.5;
      const rg2 = ec.createRadialGradient(gx2, gy2, 0, gx2, gy2, 2.2);
      rg2.addColorStop(0, 'rgba(215, 238, 235, 0.62)');
      rg2.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ec.fillStyle = rg2;
      ec.beginPath();
      ec.arc(gx2, gy2, 2.4, 0, Math.PI * 2);
      ec.fill();
    }

    const mk = (cv) => {
      const t = new THREE.CanvasTexture(cv);
      t.flipY = false;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    };
    const res = { white: mk(wcv), iris: mk(icv), emissive: mk(ecv) };
    this._texCache.set('eyes:gonjiam', res);
    return res;
  }

  _restoreAllMaterials() {
    this.rig.setRealEyes(null, 0);
    this.rig.setVoidEyes(false);
    this.rig.setTears(false);
    this.rig.setIrisWarp(null);
    if (this.rig.highlightMesh) this.rig.highlightMesh.visible = true;

    for (const [m, o] of this._savedMats.entries()) {
      m.map = o.map;
      if ('shadeMultiplyTexture' in m) m.shadeMultiplyTexture = o.shadeMultiplyTexture;
      if ('emissiveMap' in m) m.emissiveMap = o.emissiveMap;
      if ('matcapTexture' in m) m.matcapTexture = o.matcapTexture;
      if (o.matcapFactor && m.matcapFactor) m.matcapFactor.copy(o.matcapFactor);
      if (o.emissive && m.emissive) m.emissive.copy(o.emissive);
      if (m.uniforms?.emissiveIntensity) m.uniforms.emissiveIntensity.value = o.emissiveIntensity;
      if (o.toony != null && m.uniforms?.shadingToonyFactor) m.uniforms.shadingToonyFactor.value = o.toony;
      if (o.shift != null && m.uniforms?.shadingShiftFactor) m.uniforms.shadingShiftFactor.value = o.shift;
      if (o.lit && m.uniforms?.litFactor) m.uniforms.litFactor.value.copy(o.lit);
      if (o.shade && m.uniforms?.shadeColorFactor) m.uniforms.shadeColorFactor.value.copy(o.shade);
      if (o.rim != null && 'rimLightingMixFactor' in m) m.rimLightingMixFactor = o.rim;
      m.alphaTest = o.alphaTest;
      m.needsUpdate = true;
    }

    this._deformUniforms.uJawDrop.value = 0;
    this._deformUniforms.uMouthGape.value = 0;
    this._deformUniforms.uFaceShear.value = 0;

    this.rig.hairFront = 0;
    this.rig.unc.eyeOff = [0, 0, 0, 0];
    this.rig.unc.lag = 0;
    this.rig.unc.noBlink = false;
    this.rig.unc.noBreath = false;

    for (const morph of [
      'Fcl_EYE_Surprised',
      'Fcl_EYE_Spread',
      'Fcl_EYE_HighlightHide',
      'Fcl_MTH_A',
      'Fcl_MTH_O',
      'Fcl_MTH_Large',
      'Fcl_MTH_Down',
      'Fcl_MTH_Fun',
      'Fcl_MTH_Sorrow',
      'Fcl_MTH_SkinFung_R',
      'Fcl_HA_Hide',
      'Fcl_HA_Short',
      'Fcl_HA_ShortLow',
      'Fcl_BRW_Angry',
      'Momo_EYE_Wide_L',
      'Momo_EYE_Wide_R',
      'Momo_MTH_DetachedSmile_L',
      'Momo_MTH_DetachedSmile_R',
      'Momo_LOWERLID_Tight_L',
      'Momo_LOWERLID_Tight_R',
    ]) {
      this.rig.setMorph(morph, 0);
    }

    this._dvBaseIntensity = 0;
    this.dvLight.intensity = 0;
    this.dvLight.color.setHex(0xdfe9e4); // the tone it was built with; the flashlight rigs each set their own
    if (this._savedLights) {
      const L = this.lights;
      const S = this._savedLights;
      this.scene.background.copy(S.bg);
      L.hemi.intensity = S.hemi;
      L.key.intensity = S.key;
      L.rim.intensity = S.rim;
      L.lamp.intensity = S.lamp;
      if (L.monitorLight) L.monitorLight.intensity = S.mon;
      this.roomGroup?.userData?.setLighting?.(S.roomMode || 'stream');
      this._savedLights = null;
    }
  }

  _enableDarkFlashlightRig(coldTone = 0xdbe6e1, roomScale = 0.004, beamIntensity = 1.12) {
    if (!this._savedLights) {
      const L = this.lights;
      this._savedLights = {
        bg: this.scene.background.clone(),
        hemi: L.hemi.intensity,
        key: L.key.intensity,
        rim: L.rim.intensity,
        lamp: L.lamp.intensity,
        mon: L.monitorLight?.intensity ?? 0,
      };
    }
    const L = this.lights;
    // Plunge the room behind Momo into true Gonjiam / Ju-On pitch-black abyss (`0x010203`)!
    this.scene.background.setHex(0x010203);
    L.hemi.intensity = this._savedLights.hemi * roomScale;
    L.key.intensity = this._savedLights.key * (roomScale * 0.2);
    L.rim.intensity = this._savedLights.rim * (roomScale * 0.6);
    L.lamp.intensity = 0;
    if (L.monitorLight) L.monitorLight.intensity = 0;
    this.roomGroup?.userData?.setLighting?.('horror_dark');

    this.dvLight.color.setHex(coldTone);
    this._dvBaseIntensity = beamIntensity;
    this.dvLight.intensity = beamIntensity;
  }

  _applyMaterialState(mode, k) {
    this._restoreAllMaterials();
    if (!mode || mode === 'none') return;

    const fp = this.rig._faceParts();
    const abyssBlack = this._getAbyssBlackTexture();

    if (mode === 'gonjiam_possessed') {
      const skinTex = this._getHorrorSkinTexture('gonjiam_possessed');
      const eyeTex = this._getGonjiamEyeTextures();
      if (fp.skinMat && skinTex) {
        fp.skinMat.map = skinTex;
        fp.skinMat.shadeMultiplyTexture = skinTex;
        fp.skinMat.matcapTexture = null;
        fp.skinMat.needsUpdate = true;
      }
      if (fp.whiteMat && eyeTex) {
        fp.whiteMat.map = eyeTex.white;
        fp.whiteMat.shadeMultiplyTexture = eyeTex.white;
        fp.whiteMat.matcapTexture = this.rig._wetMatcap();
        if (fp.whiteMat.matcapFactor) fp.whiteMat.matcapFactor.setRGB(0.032, 0.038, 0.036);
        fp.whiteMat.rimLightingMixFactor = 0;
        fp.whiteMat.needsUpdate = true;
      }
      if (fp.irisMat && eyeTex) {
        fp.irisMat.map = eyeTex.iris;
        fp.irisMat.shadeMultiplyTexture = eyeTex.iris;
        fp.irisMat.emissiveMap = eyeTex.emissive;
        fp.irisMat.emissive.setRGB(1, 1, 1);
        if (fp.irisMat.uniforms?.emissiveIntensity) fp.irisMat.uniforms.emissiveIntensity.value = 0.98;
        fp.irisMat.matcapTexture = this.rig._wetMatcap();
        if (fp.irisMat.matcapFactor) fp.irisMat.matcapFactor.setRGB(0.042, 0.048, 0.046);
        fp.irisMat.rimLightingMixFactor = 0;
        fp.irisMat.needsUpdate = true;
      }
      if (this.rig.highlightMesh) this.rig.highlightMesh.visible = false;

      // Raw pale human camcorder chiaroscuro: pale drained bone skin (`0.84, 0.85, 0.82`) plunging into near-black jaw shadows!
      this.rig.vrm.scene.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of [].concat(o.material || [])) {
          if (!m || /Outline/.test(m.name)) continue;
          if (/^(Face_00_SKIN|Body_00_SKIN)$/.test(m.name) && m.uniforms) {
            m.uniforms.shadingToonyFactor.value = 0.02;
            m.uniforms.shadingShiftFactor.value = -0.10;
            m.uniforms.litFactor.value.setRGB(0.84, 0.86, 0.83);
            m.uniforms.shadeColorFactor.value.setRGB(0.03, 0.04, 0.04);
            m.needsUpdate = true;
          } else if (/FaceMouth/.test(m.name) && m.uniforms) {
            m.map = abyssBlack;
            if ('shadeMultiplyTexture' in m) m.shadeMultiplyTexture = abyssBlack;
            m.uniforms.litFactor.value.setRGB(0.008, 0.008, 0.010);
            m.uniforms.shadeColorFactor.value.setRGB(0.003, 0.003, 0.005);
            m.needsUpdate = true;
          } else if (/HAIR|Hair/.test(m.name) && m.uniforms) {
            m.uniforms.litFactor.value.setRGB(0.18, 0.15, 0.14);
            m.uniforms.shadeColorFactor.value.setRGB(0.015, 0.015, 0.018);
          } else if (/^Tops/.test(m.name) && m.uniforms) {
            m.uniforms.litFactor.value.setRGB(0.34, 0.36, 0.35);
            m.uniforms.shadeColorFactor.value.setRGB(0.02, 0.025, 0.025);
          }
        }
      });

      this.rig.hairFront = 0.65;
      this.rig.unc.noBlink = true;
      this._enableDarkFlashlightRig(0xe0ece6, 0.004, 1.14);
    } else if (mode === 'juon_kayako') {
      if (this.realIrisTex) {
        this.rig.setRealEyes(this.realIrisTex, 3);
      }
      // Contract bloodshot iris into razor-sharp dark pinpoint (`0.52`) surrounded by stark blood-veined sclera (`下三白`)!
      this.rig.setIrisWarp(0.52, 0.014, 0.22, 'cut', 0.48, 56);
      const skinTex = this._getHorrorSkinTexture('juon_kayako');
      if (fp.skinMat && skinTex) {
        fp.skinMat.map = skinTex;
        fp.skinMat.shadeMultiplyTexture = skinTex;
        fp.skinMat.matcapTexture = null;
        fp.skinMat.needsUpdate = true;
      }
      if (this.rig.highlightMesh) this.rig.highlightMesh.visible = false;

      // Stark chalk-white Kayako corpse pallor (`0.88, 0.90, 0.94`) plunging into abyssal cold shadow (`0.03, 0.04, 0.07`)!
      this.rig.vrm.scene.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of [].concat(o.material || [])) {
          if (!m || /Outline/.test(m.name)) continue;
          if (/^(Face_00_SKIN|Body_00_SKIN)$/.test(m.name) && m.uniforms) {
            m.uniforms.shadingToonyFactor.value = 0.03;
            m.uniforms.shadingShiftFactor.value = -0.10;
            m.uniforms.litFactor.value.setRGB(0.88, 0.90, 0.94);
            m.uniforms.shadeColorFactor.value.setRGB(0.03, 0.04, 0.07);
            m.needsUpdate = true;
          } else if (/FaceMouth/.test(m.name) && m.uniforms) {
            m.map = abyssBlack;
            if ('shadeMultiplyTexture' in m) m.shadeMultiplyTexture = abyssBlack;
            m.uniforms.litFactor.value.setRGB(0.004, 0.004, 0.006);
            m.uniforms.shadeColorFactor.value.setRGB(0.001, 0.001, 0.003);
            m.needsUpdate = true;
          } else if (/HAIR|Hair/.test(m.name) && m.uniforms) {
            m.uniforms.litFactor.value.setRGB(0.07, 0.07, 0.085);
            m.uniforms.shadeColorFactor.value.setRGB(0.01, 0.01, 0.015);
          } else if (/^Tops/.test(m.name) && m.uniforms) {
            m.uniforms.litFactor.value.setRGB(0.28, 0.30, 0.34);
            m.uniforms.shadeColorFactor.value.setRGB(0.02, 0.025, 0.04);
          }
        }
      });

      this._deformUniforms.uJawDrop.value = 0.024 * k;
      this._deformUniforms.uMouthGape.value = 0.95 * k;
      this.rig.hairFront = 0.78;
      this.rig.unc.noBlink = true;
      this.rig.unc.noBreath = true;
      this._enableDarkFlashlightRig(0xd8e4f6, 0.004, 1.10);
    } else if (mode === 'juon_blood_tears') {
      if (this.realIrisTex) {
        this.rig.setRealEyes(this.realIrisTex, 3);
      }
      this.rig.setIrisWarp(0.62, 0.016, 0.26, 'cut', 0.62, 82);
      if (this.rig.highlightMesh) this.rig.highlightMesh.visible = false;
      this.rig.vrm.scene.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of [].concat(o.material || [])) {
          if (/^(Face_00_SKIN|Body_00_SKIN)$/.test(m?.name || '') && m.uniforms) {
            m.uniforms.shadingToonyFactor.value = 0.06;
            m.uniforms.litFactor.value.setRGB(0.80, 0.83, 0.88);
            m.uniforms.shadeColorFactor.value.setRGB(0.10, 0.12, 0.18);
          }
        }
      });
      this.rig.unc.noBlink = true;
      this.rig.unc.eyeOff = [0, 0, 0.036, 0.016];
      this.rig.unc.lag = 0.28;
    } else if (mode === 'black_face') {
      const blackTex = this._getHorrorSkinTexture('black_face');
      if (fp.skinMat && blackTex) {
        fp.skinMat.map = blackTex;
        fp.skinMat.shadeMultiplyTexture = blackTex;
        fp.skinMat.matcapTexture = null;
        fp.skinMat.needsUpdate = true;
      }
      this.rig.setVoidEyes(true);
      if (fp.irisMat?.uniforms?.emissiveIntensity) {
        fp.irisMat.uniforms.emissiveIntensity.value = 0.16;
      }
      this.rig.vrm.scene.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of [].concat(o.material || [])) {
          if (/FaceMouth|FaceBrow|FaceEyeline/.test(m?.name || '') && m.uniforms) {
            m.uniforms.litFactor.value.setRGB(0.008, 0.008, 0.012);
            m.uniforms.shadeColorFactor.value.setRGB(0.003, 0.003, 0.006);
          }
        }
      });
      this.rig.unc.noBlink = true;
    } else if (mode === 'tracking_glitch') {
      if (this.realIrisTex) this.rig.setRealEyes(this.realIrisTex, 1);
      this.rig.unc.eyeOff = [0, -0.025, 0.11, 0.055];
      this.rig.unc.lag = 0.36;
      this.rig.unc.noBlink = true;
      this._deformUniforms.uFaceShear.value = 0.013 * k;
    } else if (mode === 'subtle_mismatch') {
      this.rig.unc.eyeOff = [0.025, 0, -0.015, 0.01];
      this.rig.unc.lag = 0.16;
    }
  }

  _aimHeadAndEyesAtCamera({
    pitchBias = 0.08,
    yawBias = 0,
    rollBias = 0,
    eyePitchL = 0,
    eyeYawL = 0,
    eyePitchR = 0,
    eyeYawR = 0,
  } = {}) {
    if (!this.lockCamera) return;
    const head = this.rig.nb('head');
    const lEye = this.rig.nb('leftEye');
    const rEye = this.rig.nb('rightEye');
    if (!head || !lEye || !rEye) return;

    for (let i = 0; i < 2; i++) {
      const a = this.rig._headAngles(this.camera.position, 1.0);
      this.rig._setHead(a.x + pitchBias, a.y + yawBias, rollBias);
      this.rig.root.updateMatrixWorld(true);
    }

    const headInv = head.getWorldQuaternion(new Q()).invert();
    const eyeMid = lEye
      .getWorldPosition(new V3())
      .add(rEye.getWorldPosition(new V3()))
      .multiplyScalar(0.5);
    const dir = this.camera.position.clone().sub(eyeMid).applyQuaternion(headInv);
    const baseYaw = clamp(Math.atan2(dir.x, dir.z), -0.34, 0.34);
    const basePit = clamp(Math.atan2(dir.y, Math.hypot(dir.x, dir.z)), -0.26, 0.24);

    const e = new THREE.Euler(0, 0, 0, 'YXZ');
    lEye.quaternion.setFromEuler(e.set(-(basePit + eyePitchL), baseYaw + eyeYawL, 0, 'YXZ'));
    rEye.quaternion.setFromEuler(e.set(-(basePit + eyePitchR), baseYaw + eyeYawR, 0, 'YXZ'));

    const em = this.rig.vrm.expressionManager;
    if (em) {
      em.setValue('blinkLeft', 0);
      em.setValue('blinkRight', 0);
    }
  }

  setMode(mode = 'none', opts = {}) {
    const nextMode = HORROR_MODES[mode] ? mode : 'none';
    const modeChanged = nextMode !== this.mode;
    const grinChanged = opts.grin != null && Boolean(opts.grin) !== this.cursedGrin;
    this.mode = nextMode;
    if (opts.intensity != null) this.intensity = clamp(+opts.intensity, 0.1, 1.4);
    if (opts.blackout != null) this.blackoutActive = Boolean(opts.blackout);
    if (opts.lockCamera != null) this.lockCamera = opts.lockCamera !== false;
    else if (modeChanged) this.lockCamera = true;
    if (opts.grin != null) this.cursedGrin = Boolean(opts.grin);
    else if (modeChanged) this.cursedGrin = false;

    if (modeChanged || grinChanged) {
      this.time = 0;
      this._applyMaterialState(this.mode, this.intensity);
    }
    this._drawOverlay();
    return this.snapshot();
  }

  setBlackout(on) {
    this.blackoutActive = Boolean(on);
    this._drawOverlay();
    return this.blackoutActive;
  }

  reset() {
    this.blackoutActive = false;
    this.lockCamera = true;
    return this.setMode('none', { intensity: 0.9, blackout: false });
  }

  snapshot() {
    return {
      mode: this.mode,
      intensity: Number(this.intensity.toFixed(3)),
      blackout: this.blackoutActive,
      lockCamera: this.lockCamera,
      realIrisLoaded: Boolean(this.realIrisTex),
      jawDropM: Number(this._deformUniforms.uJawDrop.value.toFixed(4)),
    };
  }

  _applyPostPose(dt, pose) {
    if (this.mode === 'none' && !this.blackoutActive) return;
    this.time += dt;
    const k = this.intensity;
    const head = this.rig.nb('head');
    const em = this.rig.vrm.expressionManager;

    if (this.mode === 'gonjiam_possessed') {
      const jx = Math.sin(this.time * 64.0) * 0.004 * k;
      const jz = Math.cos(this.time * 51.0) * 0.005 * k;
      this._aimHeadAndEyesAtCamera({
        pitchBias: 0.072 * k + jx,
        yawBias: 0,
        rollBias: -0.032 * k + jz,
      });

      const twitchL = Math.sin(this.time * 71.0) > 0.72 ? 0.07 : 0;
      const twitchR = Math.sin(this.time * 59.0 + 1.4) > 0.68 ? 0.09 : 0;
      this.rig.setMorph('Fcl_EYE_Surprised', 0.68 * k - twitchL);
      this.rig.setMorph('Fcl_EYE_Spread', 0.54 * k);
      this.rig.setMorph('Momo_EYE_Wide_L', 0.65 * k);
      this.rig.setMorph('Momo_EYE_Wide_R', 0.65 * k);
      this.rig.setMorph('Fcl_EYE_HighlightHide', 1.0);
      this.rig.setMorph('Fcl_HA_Hide', 1.0);
      this.rig.setMorph('Momo_LOWERLID_Tight_R', twitchR);

      // Rapid involuntary Gonjiam "shh-shh-shh-pt-shh" silent whisper lip spasm
      const whisper =
        0.5 +
        0.5 * Math.sin(this.time * 78.5) * Math.cos(this.time * 23.0) +
        0.18 * Math.sin(this.time * 121.0);
      const mA = clamp(0.10 + 0.18 * whisper * k, 0, 0.34);
      const mO = clamp(0.08 + 0.15 * (1 - whisper) * k, 0, 0.28);
      if (this.cursedGrin) {
        if (em) { em.setValue('aa', 0); em.setValue('ou', 0); }
        this.rig.setMorph('Fcl_MTH_A', 0);
        this.rig.setMorph('Fcl_MTH_O', 0);
        this.rig.setMorph('Fcl_MTH_Down', 0);
        this.rig.setMorph('Momo_MTH_DetachedSmile_L', 1.35 * k);
        this.rig.setMorph('Momo_MTH_DetachedSmile_R', 1.42 * k);
        this.rig.setMorph('Fcl_MTH_Fun', 0.72 * k);
      } else {
        if (em) {
          em.setValue('aa', mA);
          em.setValue('ou', mO);
        }
        this.rig.setMorph('Fcl_MTH_A', mA);
        this.rig.setMorph('Fcl_MTH_O', mO);
        this.rig.setMorph('Fcl_MTH_Down', 0.38 * k);
      }
      this.rig.blink.t = -1;
      this.rig.blink.wL = this.rig.blink.wR = 0;
    } else if (this.mode === 'juon_kayako') {
      const stepIdx = Math.floor(this.time * 8.0);
      const stepJitter = ((stepIdx * 2654435761) >>> 0) / 4294967296;
      const roll = 0.25 * k + (stepJitter > 0.76 ? 0.042 : 0);

      this._aimHeadAndEyesAtCamera({
        pitchBias: 0.125 * k,
        yawBias: 0.02 * k,
        rollBias: roll,
        eyePitchL: 0.036 * k,
        eyeYawL: 0.015 * k,
        eyePitchR: 0.046 * k,
        eyeYawR: -0.022 * k,
      });

      this.rig.setMorph('Fcl_EYE_Surprised', 0.92 * k);
      this.rig.setMorph('Fcl_EYE_Spread', 0.62 * k);
      this.rig.setMorph('Momo_EYE_Wide_L', 0.85 * k);
      this.rig.setMorph('Momo_EYE_Wide_R', 0.85 * k);
      this.rig.setMorph('Fcl_EYE_HighlightHide', 1.0);
      this.rig.setMorph('Fcl_HA_Hide', 1.0);
      this.rig.setMorph('Fcl_BRW_Angry', 0.36 * k);
      if (em) {
        em.setValue('aa', 0.95 * k);
        em.setValue('ou', 0.25 * k);
      }
      // Overdrive mouth opening + Large + Down + split-lip GLSL jaw dislocation for true unhinged Kayako scream!
      this.rig.setMorph('Fcl_HA_Short', 1.0);
      this.rig.setMorph('Fcl_HA_ShortLow', 1.0);
      this.rig.setMorph('Fcl_MTH_A', 1.16 * k);
      this.rig.setMorph('Fcl_MTH_Large', 0.72 * k);
      this.rig.setMorph('Fcl_MTH_Down', 0.56 * k);

      const gapePulse = 1.0 + (stepJitter - 0.5) * 0.14;
      this._deformUniforms.uJawDrop.value = 0.024 * k * gapePulse;
      this._deformUniforms.uMouthGape.value = 0.95 * k;
      this.rig.blink.t = -1;
      this.rig.blink.wL = this.rig.blink.wR = 0;
    } else if (this.mode === 'juon_blood_tears') {
      this._aimHeadAndEyesAtCamera({
        pitchBias: 0.06 * k,
        rollBias: -0.05 * k,
        eyePitchR: 0.018 * k,
        eyeYawR: 0.032 * k,
      });
      this.rig.setMorph('Fcl_EYE_Surprised', 0.52 * k);
      this.rig.setMorph('Fcl_EYE_Spread', 0.42 * k);
      this.rig.setMorph('Fcl_EYE_HighlightHide', 1.0);
      this.rig.setMorph('Fcl_MTH_Sorrow', 0.36 * k);
      this.rig.blink.t = -1;
      this.rig.blink.wL = this.rig.blink.wR = 0;
    } else if (this.mode === 'black_face') {
      this._aimHeadAndEyesAtCamera({
        pitchBias: 0.05 * k,
        rollBias: 0.06 * k,
      });
      this.rig.setMorph('Fcl_EYE_Surprised', 0.35 * k);
      this.rig.setMorph('Fcl_EYE_HighlightHide', 1.0);
      this.rig.blink.t = -1;
      this.rig.blink.wL = this.rig.blink.wR = 0;
    } else if (this.mode === 'tracking_glitch') {
      const burst = Math.sin(this.time * 19.0) > 0.15 ? 1 : 0.35;
      this._aimHeadAndEyesAtCamera({
        pitchBias: 0.04 * k,
        rollBias: -0.04 * burst * k,
        eyePitchL: -0.02 * k,
        eyeYawR: 0.12 * burst * k,
        eyePitchR: 0.06 * burst * k,
      });
      this._deformUniforms.uFaceShear.value = 0.015 * k * burst;
      this.rig.setMorph('Fcl_MTH_SkinFung_R', 1.35 * k * burst);
      this.rig.setMorph('Fcl_EYE_Spread', 0.40 * k);
      this.rig.setMorph('Fcl_EYE_HighlightHide', 1.0);
    } else if (this.mode === 'subtle_mismatch') {
      this._aimHeadAndEyesAtCamera({
        pitchBias: 0.02,
        eyeYawL: 0.048 * k,
        eyeYawR: 0.052 * k,
        eyePitchL: 0.015 * k,
        eyePitchR: 0.015 * k,
      });
      this.rig.setMorph('Momo_MTH_DetachedSmile_L', 0.88 * k);
      this.rig.setMorph('Momo_MTH_DetachedSmile_R', 0.94 * k);
      this.rig.setMorph('Momo_LOWERLID_Tight_L', 0.38 * k);
      this.rig.setMorph('Momo_LOWERLID_Tight_R', 0.38 * k);
      this.rig.setMorph('Fcl_EYE_HighlightHide', 0.65 * k);
    }

    // Dynamic near-lens flashlight cutoff: lights ONLY Momo's face/shoulders while cutting off to 0.0 lux
    // 45 cm behind her head so the entire background wall disappears into pitch-black abyss!
    if (this._dvBaseIntensity > 0 && head) {
      head.updateWorldMatrix(true, false);
      const hPos = head.getWorldPosition(new V3());
      this.dvLight.position.copy(this.camera.position).add(new V3(0.02, 0.03, 0.015));
      this.dvLight.target.position.copy(hPos).add(new V3(0, 0.012, 0.045));
      this.dvLight.target.updateMatrixWorld();
      const camDist = this.dvLight.position.distanceTo(this.dvLight.target.position);
      this.dvLight.distance = camDist + 0.46;
      this.dvLight.intensity = this._dvBaseIntensity;
    }

    void pose;
  }

  afterRender() {
    this._drawOverlay();
  }

  _drawOverlay() {
    const el = this.overlay;
    const activeOverlay = this.blackoutActive || this.mode !== 'none';
    if (!activeOverlay) {
      if (el.style.display !== 'none') {
        el.style.display = 'none';
        el.style.background = 'none';
        for (const b of this._glitchBars || []) b.style.display = 'none';
      }
      return;
    }
    if (el.style.display === 'none') el.style.display = 'block';

    if (this.blackoutActive) {
      el.style.background = '#000000';
      for (const b of this._glitchBars || []) b.style.display = 'none';
      return;
    }

    const k = this.intensity;
    if (this.mode === 'gonjiam_possessed' || this.mode === 'juon_kayako') {
      const aMid = (0.46 * k).toFixed(2);
      const aEdge = Math.min(0.98, 0.94 * k).toFixed(2);
      el.style.background =
        `repeating-linear-gradient(180deg, rgba(205,225,220,0.015) 0px, rgba(0,0,0,0.035) 2px, transparent 4px), ` +
        `radial-gradient(circle at 50% 46%, rgba(0,0,0,0) 20%, rgba(1,3,4,${aMid}) 62%, rgba(0,0,0,${aEdge}) 100%)`;
    } else {
      el.style.background = 'none';
    }

    const bars = this._glitchBars || [];
    if (this.mode === 'tracking_glitch') {
      const W = this.viewport.clientWidth || 1280;
      const H = this.viewport.clientHeight || 720;
      const head = this.rig.nb('head');
      if (!head) return;
      const hp = head.getWorldPosition(new V3()).add(new V3(0, 0.03, 0.04)).project(this.camera);
      const cx = (hp.x * 0.5 + 0.5) * W;
      const cy = (-hp.y * 0.5 + 0.5) * H;
      const topP = head.getWorldPosition(new V3()).add(new V3(0, 0.16, 0.04)).project(this.camera);
      const rad = Math.max(54, Math.abs((-topP.y * 0.5 + 0.5) * H - cy) * 1.22);
      const R = makeRng(Math.floor(this.time * 16) + 99);
      for (let i = 0; i < bars.length; i++) {
        const b = bars[i];
        const sy = cy - rad * 0.78 + R() * rad * 1.56;
        const sh = 3 + R() * 11;
        const sw = rad * (1.25 + R() * 0.45);
        const dx = (R() - 0.5) * 34 * k;
        b.style.display = 'block';
        b.style.left = `${(cx - sw * 0.5 + dx).toFixed(1)}px`;
        b.style.top = `${sy.toFixed(1)}px`;
        b.style.width = `${sw.toFixed(1)}px`;
        b.style.height = `${sh.toFixed(1)}px`;
        b.style.background = i % 2
          ? 'linear-gradient(90deg, transparent, rgba(210,36,54,0.28), rgba(12,14,18,0.45), transparent)'
          : 'linear-gradient(90deg, transparent, rgba(45,205,225,0.24), rgba(240,248,255,0.12), transparent)';
        b.style.backdropFilter = ` contrast(1.25) brightness(${i % 2 ? 0.86 : 1.12})`;
      }
    } else {
      for (const b of bars) b.style.display = 'none';
    }
  }

  dispose() {
    this._restoreAllMaterials();
    this.rig.poseHook = this._prevHook;
    this.scene.remove(this.dvLight, this.dvLight.target);
    if (this.overlay?.parentNode) this.overlay.remove();
  }
}
