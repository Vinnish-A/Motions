// 3D 小游戏引擎（第一人称、PS1 年代生存恐怖的低分辨率画面）。API 见同目录 README.md。
// three.js 用站里已经锁定版本的那份（vendor/three，r172，index.html 的 importmap 'three'），和直播画面共用一个模块实例。
//
// 画面：场景先画进一张很小的离屏图（总像素约 320×240，跟着屏幕比例变），再用最近邻放大到画布上；
// 后期一遍：线性 → sRGB、冷色调、Bayer 4×4 抖动 + 每通道 5 bit 量化、扫描线、颗粒、暗角。
// 材质：Lambert / Basic 打补丁：顶点吸到低分辨率像素格上（抖）、贴图一部分按屏幕线性插值（仿射扭曲，温和）。
// 浓雾 + 手电（挂在相机上的聚光灯）。
//
// 操作：桌面 方向键 / WASD 走，←→ 或 Q E 转身，鼠标按住拖动看（双击画面可以锁定指针，不是必须），Shift 慢慢走；
// 手机：左下虚拟摇杆走，右半边拖动看。头部晃动；脚步是真录音（WW.audio.sfx('step_real')，HRTF 放在脚下）。
// 碰撞：墙和家具都是 XZ 平面上的方盒（带高度），人是圆。
import * as THREE from 'three';

export { THREE };
export const VER = '1';

const WW = (window.WW = window.WW || {});
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const now = () => performance.now();
const isTouch = () => !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, String(v)); } catch (e) { /* ignore */ } return null; };

// ------------------------------------------------------------------ 能不能用
// 允许 2D 的玩法可用 ?vr=0 切换。?vr=1 跳过减少动态效果和测速判断。测速失败记录保留 7 天。
export function probe(o = {}) {
  let q = null;
  try { q = new URLSearchParams(location.search).get('vr'); } catch (e) { /* ignore */ }
  if (!o.require3d && (q === '0' || o.flat)) return { ok: false, why: 'off' };
  const force = q === '1' || o.force3d;
  if (!force && window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return { ok: false, why: 'reduced-motion' };
  if (!force) { const s = +LS('ww5_vr_slow') || 0; if (s && Date.now() - s < 7 * 864e5) return { ok: false, why: 'slow-before' }; }
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return { ok: false, why: 'webgl2' };
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch (e) { return { ok: false, why: 'webgl2' }; }
  return { ok: true, force };
}

// ------------------------------------------------------------------ PS1 材质补丁
// 顶点吸附 + 仿射贴图。uniform 共用（一个世界一份），换分辨率时只改值
function patchPS1(mat, U, o = {}) {
  if (mat.userData.ps1) return mat;
  mat.userData.ps1 = true;
  const affine = o.affine != null ? o.affine : 0.55, snap = o.snap !== false;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uSnap = U.snap; sh.uniforms.uAffine = { value: affine };
    const hasMapUv = /vMapUv/.test(sh.vertexShader) || /<uv_vertex>/.test(sh.vertexShader);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uSnap;\nvarying vec3 vAff;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  #if defined( USE_MAP ) && ${hasMapUv ? 1 : 0}
    vAff = vec3( vMapUv * gl_Position.w, gl_Position.w );
  #else
    vAff = vec3( 0.0, 0.0, 1.0 );
  #endif
  ${snap ? `if ( gl_Position.w > 0.0001 ) { vec3 sp = gl_Position.xyz / gl_Position.w; sp.xy = floor( sp.xy * uSnap + 0.5 ) / uSnap; gl_Position = vec4( sp * gl_Position.w, gl_Position.w ); }` : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uAffine;\nvarying vec3 vAff;')
      .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec2 affUv = mix( vMapUv, vAff.xy / max( vAff.z, 0.0001 ), uAffine );
  vec4 sampledDiffuseColor = texture2D( map, affUv );
  diffuseColor *= sampledDiffuseColor;
#endif`);
  };
  const key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.customProgramCacheKey = () => key() + '|ps1' + affine + (snap ? 's' : '');
  mat.needsUpdate = true;
  return mat;
}
// 别人的材质（VRM 的 MToon 之类）只做顶点吸附
function patchSnapOnly(mat, U) {
  if (mat.userData.ps1) return;
  mat.userData.ps1 = true;
  const prev = mat.onBeforeCompile;
  mat.userData.uDark = mat.userData.uDark || { value: 1 };
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    if (!/#include <project_vertex>/.test(sh.vertexShader)) return;
    sh.uniforms.uSnap = U.snap;
    // uDark：整个材质最后再乘一下（W.dark(obj, k)）。表情的材质颜色绑定每帧会把 litFactor 改回去，所以压暗只能在这里做
    if (/#include <dithering_fragment>/.test(sh.fragmentShader) && /#include <common>/.test(sh.fragmentShader)) {
      sh.uniforms.uDark = mat.userData.uDark;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDark;').replace('#include <dithering_fragment>', 'gl_FragColor.rgb *= uDark;\n#include <dithering_fragment>');
    }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uSnap;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  if ( gl_Position.w > 0.0001 ) { vec3 sp = gl_Position.xyz / gl_Position.w; sp.xy = floor( sp.xy * uSnap + 0.5 ) / uSnap; gl_Position = vec4( sp * gl_Position.w, gl_Position.w ); }`);
  };
  const key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.customProgramCacheKey = () => key() + '|snap';
  mat.needsUpdate = true;
}

// ------------------------------------------------------------------ 后期
const POST_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const POST_FS = `
precision highp float;
uniform sampler2D tLow; uniform vec2 uLow; uniform float uTime, uLevels, uDither, uScan, uNoise, uVig, uFade, uGain, uAspect, uShake;
uniform vec3 uLift, uGrade;
uniform vec4 uFaceFocus;
varying vec2 vUv;
float B2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
float B4(vec2 a){ return B2(.5 * a) * .25 + B2(a); }
float hash(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
vec3 toSRGB(vec3 c){ c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec2 uv = vUv;
  uv.x += uShake * (hash(vec2(floor(uv.y * uLow.y * .25), floor(uTime * 24.))) - .5) * .02;
  vec2 px = floor(uv * uLow);
  vec3 c = texture2D(tLow, (px + .5) / uLow).rgb;
  float face = 0.0;
  if (uFaceFocus.w > 0.0) {
    vec2 delta = (uv - uFaceFocus.xy) * vec2(uAspect, 0.75);
    float outside = smoothstep(uFaceFocus.z, uFaceFocus.z * 1.55, length(delta));
    face = (1.0 - outside) * uFaceFocus.w;
    vec2 stepUV = 1.0 / uLow;
    vec3 soft = 0.25 * (
      texture2D(tLow, uv + stepUV).rgb +
      texture2D(tLow, uv - stepUV).rgb +
      texture2D(tLow, uv + vec2(stepUV.x, -stepUV.y)).rgb +
      texture2D(tLow, uv + vec2(-stepUV.x, stepUV.y)).rgb);
    c = mix(c, soft, outside * uFaceFocus.w * 0.28);
    c = mix(c, c + 0.6 * (c - soft), face);
  }
  c *= uGain;
  { float l = max(max(c.r, c.g), c.b); if (l > 0.55) c *= (0.55 + (l - 0.55) / (1.0 + (l - 0.55) * 1.6)) / l; }   // 高光软压：手电贴脸也不会糊成一片白
  c = toSRGB(c);
  float l = dot(c, vec3(.299, .587, .114));
  c = mix(vec3(l), c, .82) * uGrade;                 // 去一点饱和，偏冷
  c = c * (1.0 - uLift) + uLift;                     // 黑位抬一点点，雨夜的蓝黑
  float d = (B4(px) - .5) * uDither / uLevels;
  c = mix(floor((c + d) * uLevels + .5) / uLevels, c, face);       // 每通道 5 bit
  float sl = .5 + .5 * cos(vUv.y * uLow.y * 6.2831853);
  c *= 1.0 - uScan * sl * (1.0 - 0.85 * face);
  c += (hash(gl_FragCoord.xy + fract(uTime * 7.13) * 91.7) - .5) * uNoise * (1.0 - 0.85 * face);
  vec2 q = (vUv - .5) * vec2(uAspect, 1.0);
  float v = smoothstep(.95, .25, length(q) / max(1.0, uAspect * .78));
  c *= mix(1.0, v, uVig);
  c *= 1.0 - uFade;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

// ------------------------------------------------------------------ CSS
function css() {
  if (document.getElementById('wwvr-css')) return;
  const s = document.createElement('style'); s.id = 'wwvr-css';
  s.textContent = `
.wwvr{position:absolute;inset:0;overflow:hidden;background:#05070b;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.wwvr canvas{position:absolute;inset:0;width:100%;height:100%;display:block;image-rendering:pixelated;image-rendering:crisp-edges;outline:none;cursor:grab}
.wwvr canvas.is-drag{cursor:grabbing}
.wwvr-hud{position:absolute;inset:0;pointer-events:none;z-index:3;font-family:var(--sans,system-ui,sans-serif)}
.wwvr-prompt{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);width:min(92%,880px);text-align:center;color:#e9edf3;pointer-events:none;
  text-shadow:0 2px 3px #000,0 0 18px rgba(0,0,0,.85);transition:opacity .9s ease}
.wwvr-prompt b{display:block;font-size:clamp(34px,6vw,68px);font-weight:700;letter-spacing:.12em;line-height:1.15}
.wwvr-prompt small{display:block;margin-top:.55em;font-size:clamp(17px,2vw,24px);font-weight:500;letter-spacing:.08em;color:#c9d2de}
.wwvr-prompt.is-red b{color:#e0473a}
.wwvr-prompt.is-out{opacity:0}
.wwg-vr:has(.wwg-intro) .wwvr-joy,.wwg-vr:has(.wwg-end) .wwvr-joy,.wwg-vr:has(.wwg-intro) .wwvr-btn,.wwg-vr:has(.wwg-end) .wwvr-btn{display:none}
.wwvr-joy{position:absolute;left:calc(18px + env(safe-area-inset-left,0px));bottom:calc(84px + env(safe-area-inset-bottom,0px));width:132px;height:132px;border-radius:50%;
  background:radial-gradient(closest-side,rgba(220,228,240,.10),rgba(220,228,240,.04) 70%,transparent);box-shadow:inset 0 0 0 2px rgba(220,228,240,.22);pointer-events:auto;touch-action:none;z-index:4}
.wwvr-joy i{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:rgba(220,228,240,.26);box-shadow:0 0 0 2px rgba(220,228,240,.35)}
.wwvr-joy.is-on{box-shadow:inset 0 0 0 2px rgba(220,228,240,.42)}
.wwvr-look{position:absolute;right:calc(16px + env(safe-area-inset-right,0px));bottom:calc(40px + env(safe-area-inset-bottom,0px));color:rgba(220,228,240,.42);font-size:13px;letter-spacing:.2em;pointer-events:none}
.wwvr-btn{position:absolute;right:calc(18px + env(safe-area-inset-right,0px));bottom:calc(120px + env(safe-area-inset-bottom,0px));min-width:104px;height:56px;padding:0 16px;border-radius:28px;border:2px solid rgba(220,228,240,.4);
  background:rgba(14,18,26,.55);color:#e4e9f0;font-size:17px;letter-spacing:.08em;pointer-events:auto;touch-action:none}
.wwvr-btn.is-held{background:rgba(220,228,240,.25)}
.wwg-vr .wwg-body{background:#05070b}
.wwg-vr .wwg-intro{inset:auto;left:50%;top:50%;transform:translate(-50%,-50%);width:min(92%,560px);border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,.6)}
.wwg-vr .wwg-intro p{line-height:1.8}
.wwg-vr .wwg-end{background:rgba(5,7,11,.82);color:#e9edf3}
.wwg-vr .wwg-end b{color:#e9edf3}.wwg-vr .wwg-end p{color:#b9c2ce}.wwg-vr .wwg-end .k{color:#8a93a0}
.wwg-vr .wwg-end.is-lose b{color:#e0473a}
html.wwvr-full .wwg-vr.wwvr-own{position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;height:100dvh!important;border-radius:0;border:0;z-index:2147482000!important}
`;
  document.head.append(s);
}

// ------------------------------------------------------------------ 世界
// createWorld({ host, pixels, fog, ambient, quality }) → world
export function createWorld(o = {}) {
  css();
  const host = o.host || document.createElement('div');
  const root = document.createElement('div'); root.className = 'wwvr';
  const canvas = document.createElement('canvas'); canvas.setAttribute('aria-label', o.label || '');
  canvas.tabIndex = -1;
  const hud = document.createElement('div'); hud.className = 'wwvr-hud';
  root.append(canvas, hud); host.append(root);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!o.preserve });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = o.shadows !== false;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  const scene = new THREE.Scene();
  const fogColor = new THREE.Color(o.fogColor != null ? o.fogColor : 0x05070c);
  scene.background = fogColor.clone();
  scene.fog = new THREE.FogExp2(fogColor, o.fog != null ? o.fog : 0.26);
  const camera = new THREE.PerspectiveCamera(60, 4 / 3, 0.05, 40);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  const ambient = new THREE.AmbientLight(o.ambientColor != null ? o.ambientColor : 0x1a2233, o.ambient != null ? o.ambient : 0.55);
  scene.add(ambient);

  const U = { snap: { value: new THREE.Vector2(160, 120) } };
  const rt = new THREE.WebGLRenderTarget(320, 240, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType, depthBuffer: true });
  const postU = {
    uFaceFocus: { value: new THREE.Vector4() }, tLow: { value: rt.texture }, uLow: { value: new THREE.Vector2(320, 240) }, uTime: { value: 0 }, uLevels: { value: 31 }, uDither: { value: 1.0 },
    uScan: { value: 0.16 }, uNoise: { value: 0.035 }, uVig: { value: 0.55 }, uFade: { value: 0 }, uGain: { value: 1 }, uAspect: { value: 1.33 }, uShake: { value: 0 },
    uLift: { value: new THREE.Vector3(0.012, 0.016, 0.026) }, uGrade: { value: new THREE.Vector3(0.9, 0.97, 1.08) },
  };
  const post = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: postU, vertexShader: POST_VS, fragmentShader: POST_FS, depthTest: false, depthWrite: false }));
  const postScene = new THREE.Scene(); postScene.add(post);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const W = {
    THREE, scene, camera, renderer, canvas, hud, el: root, host, U, post: postU,
    colliders: [], zones: [], ticks: [], disposers: [], textures: new Set(), lights: [],
    q: { level: 0, pixels: o.pixels || 76800, k: 0 }, size: { w: 0, h: 0, lowW: 320, lowH: 240, aspect: 1.33 },
    running: false, paused: false, t: 0, fps: 60, frameMs: 16, dead: false,
  };
  const disposeLater = (fn) => W.disposers.push(fn);

  // ---- 尺寸：总像素约 pixels（默认 320×240），跟着比例；画布是低分辨率的整数倍（最多 3 倍），CSS 拉满
  W.resize = function () {
    if (W.dead) return;
    const r = (root.isConnected ? root : host).getBoundingClientRect();
    const w = Math.max(64, r.width || 640), h = Math.max(64, r.height || 360), aspect = w / h;
    const px = W.q.pixels * (W.q.level >= 2 ? 0.56 : 1);
    const lowH = Math.round(Math.sqrt(px / aspect)), lowW = Math.round(lowH * aspect);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const kMax = W.q.level >= 1 ? 2 : 3;
    const k = clamp(Math.round(h * dpr / lowH), 1, kMax);
    if (w === W.size.w && h === W.size.h && lowW === W.size.lowW && k === W.q.k) return;
    W.size = { w, h, lowW, lowH, aspect }; W.q.k = k;
    rt.setSize(lowW, lowH);
    renderer.setSize(lowW * k, lowH * k, false);
    postU.uLow.value.set(lowW, lowH); postU.uAspect.value = aspect;
    U.snap.value.set(lowW / 2, lowH / 2);
    camera.aspect = aspect;
    const hfov = (o.hfov || 80) * Math.PI / 180;
    camera.fov = clamp(2 * Math.atan(Math.tan(hfov / 2) / aspect) * 180 / Math.PI, o.vfovMin || 58, o.vfovMax || 92);
    camera.updateProjectionMatrix();
  };
  const ro = 'ResizeObserver' in window ? new ResizeObserver(() => W.resize()) : null;
  if (ro) ro.observe(root); else window.addEventListener('resize', W.resize);
  disposeLater(() => { ro ? ro.disconnect() : window.removeEventListener('resize', W.resize); });

  // ---- 材质、贴图
  W.mat = function (m = {}) {
    let mat;
    const base = { color: m.color != null ? m.color : 0xffffff, map: m.map || null, side: m.side != null ? m.side : THREE.FrontSide, transparent: !!m.transparent,
      alphaTest: m.alphaTest || 0, opacity: m.opacity != null ? m.opacity : 1, fog: m.fog !== false, depthWrite: m.depthWrite != null ? m.depthWrite : true };
    if (m.unlit) mat = new THREE.MeshBasicMaterial(base);
    else { mat = new THREE.MeshLambertMaterial(base); if (m.emissive != null) mat.emissive = new THREE.Color(m.emissive); if (m.emissiveMap) mat.emissiveMap = m.emissiveMap; if (m.emissiveIntensity != null) mat.emissiveIntensity = m.emissiveIntensity; }
    if (m.ps1 !== false) patchPS1(mat, U, m);
    disposeLater(() => mat.dispose());
    return mat;
  };
  const prepTex = (t, m = {}) => {
    t.magFilter = THREE.NearestFilter; t.minFilter = m.mip ? THREE.NearestMipmapNearestFilter : THREE.NearestFilter; t.generateMipmaps = !!m.mip;
    t.colorSpace = THREE.SRGBColorSpace;
    if (m.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(m.repeat[0], m.repeat[1]); }
    W.textures.add(t);
    return t;
  };
  const imgCache = new Map();
  W.image = function (src) {
    const url = /^(https?:|data:|blob:)/.test(src) ? src : (WW.games ? WW.games.asset(src) : src);
    if (!imgCache.has(url)) imgCache.set(url, new Promise((res) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; }));
    return imgCache.get(url);
  };
  // 贴图都缩小到 max 像素以内（低分辨率是这个画风的一部分），可以只取一块 crop: [x0,y0,x1,y1]（原图像素）
  W.tex = async function (src, m = {}) {
    const im = typeof src === 'string' ? await W.image(src) : src;
    const cv = document.createElement('canvas');
    if (!im) { cv.width = cv.height = 4; const c = cv.getContext('2d'); c.fillStyle = m.missing || '#333'; c.fillRect(0, 0, 4, 4); return prepTex(new THREE.CanvasTexture(cv), m); }
    const [x0, y0, x1, y1] = m.crop || [0, 0, im.naturalWidth || im.width, im.naturalHeight || im.height];
    const sw = x1 - x0, sh = y1 - y0, max = m.max || 256, k = Math.min(1, max / Math.max(sw, sh));
    cv.width = Math.max(1, Math.round(sw * k)); cv.height = Math.max(1, Math.round(sh * k));
    const c = cv.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(im, x0, y0, sw, sh, 0, 0, cv.width, cv.height);
    if (m.process) m.process(c, cv.width, cv.height);
    const t = prepTex(new THREE.CanvasTexture(cv), m);
    t.userData.aspect = sw / sh;
    return t;
  };
  // 自己画的贴图（木地板、墙纸……）：draw(ctx, w, h)；返回的贴图有 redraw()
  W.canvasTex = function (w, h, draw, m = {}) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d');
    const t = prepTex(new THREE.CanvasTexture(cv), m);
    t.redraw = (fn) => { (fn || draw)(c, w, h); t.needsUpdate = true; };
    t.redraw();
    t.canvas = cv;
    return t;
  };

  // ---- 几何：盒子、平面、房间。y 是底面高度。collide: true 时进碰撞（XZ 上的方盒，带 y0..y1）
  const segs = (len) => Math.max(1, Math.min(12, Math.round(len * (o.tess || 2))));     // 细分一点：仿射扭曲温和、顶点光照有层次
  W.addCollider = function (b) { W.colliders.push(b); return b; };
  W.removeCollider = function (b) { const i = W.colliders.indexOf(b); if (i >= 0) W.colliders.splice(i, 1); };
  W.box = function (b) {
    const geo = new THREE.BoxGeometry(b.w, b.h, b.d, segs(b.w), segs(b.h), segs(b.d));
    disposeLater(() => geo.dispose());
    const mat = b.mat || W.mat({ color: b.color, map: b.map });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.x || 0, (b.y || 0) + b.h / 2, b.z || 0);
    if (b.rotY) mesh.rotation.y = b.rotY;
    mesh.castShadow = b.cast !== false; mesh.receiveShadow = b.receive !== false;
    (b.parent || scene).add(mesh);
    if (b.collide) {
      const q = Math.abs(Math.sin(b.rotY || 0)) > 0.7;
      const hw = (q ? b.d : b.w) / 2, hd = (q ? b.w : b.d) / 2, pad = b.pad || 0;
      mesh.userData.col = W.addCollider({ x0: mesh.position.x - hw - pad, x1: mesh.position.x + hw + pad, z0: mesh.position.z - hd - pad, z1: mesh.position.z + hd + pad, y0: b.y || 0, y1: (b.y || 0) + b.h, name: b.name || '' });
    }
    if (b.name) mesh.name = b.name;
    return mesh;
  };
  // 平面：默认竖着、法线朝 +z。rotY 转向，rotX = -PI/2 就是地面
  W.plane = function (p) {
    const geo = new THREE.PlaneGeometry(p.w, p.h, segs(p.w), segs(p.h));
    disposeLater(() => geo.dispose());
    const mesh = new THREE.Mesh(geo, p.mat || W.mat({ color: p.color, map: p.map, transparent: p.transparent, alphaTest: p.alphaTest, side: p.side, unlit: p.unlit }));
    mesh.position.set(p.x || 0, p.y || 0, p.z || 0);
    mesh.rotation.set(p.rotX || 0, p.rotY || 0, p.rotZ || 0, 'YXZ');
    mesh.receiveShadow = p.receive !== false; mesh.castShadow = !!p.cast;
    if (p.name) mesh.name = p.name;
    (p.parent || scene).add(mesh);
    return mesh;
  };
  // 房间：x0..x1 × z0..z1，高 h。墙上可以开洞 holes: [{ wall:'n'|'s'|'w'|'e', a0, a1, y0, y1 }]（a 沿墙的坐标：n/s 墙用 x，w/e 墙用 z）
  // n = 远处那面（z0），s = 近处（z1），w = 左（x0），e = 右（x1）。墙厚 0.12 米，碰撞自动加
  W.room = function (r) {
    const T = 0.12, out = { walls: [], floor: null, ceil: null };
    const { x0, x1, z0, z1, h } = r;
    const fw = x1 - x0, fd = z1 - z0;
    out.floor = W.plane({ w: fw, h: fd, x: (x0 + x1) / 2, y: 0, z: (z0 + z1) / 2, rotX: -Math.PI / 2, mat: r.floor, name: 'floor' });
    out.ceil = W.plane({ w: fw, h: fd, x: (x0 + x1) / 2, y: h, z: (z0 + z1) / 2, rotX: Math.PI / 2, mat: r.ceil || r.wall, name: 'ceil' });
    const holes = r.holes || [];
    const wall = (side) => {
      const along = side === 'n' || side === 's' ? [x0, x1] : [z0, z1];
      const hs = holes.filter((q) => q.wall === side).sort((a, b) => a.a0 - b.a0);
      // 竖着切成条：洞之间是整条墙，洞的上面和下面各一块
      const pieces = [];
      let a = along[0];
      for (const q of hs) {
        if (q.a0 > a) pieces.push([a, q.a0, 0, h]);
        if (q.y0 > 0) pieces.push([q.a0, q.a1, 0, q.y0]);
        if (q.y1 < h) pieces.push([q.a0, q.a1, q.y1, h]);
        a = q.a1;
      }
      if (a < along[1]) pieces.push([a, along[1], 0, h]);
      for (const [p0, p1, y0, y1] of pieces) {
        const len = p1 - p0, mid = (p0 + p1) / 2;
        const mat = (r.wallMats && r.wallMats[side]) || r.wall;
        let m;
        if (side === 'n') m = W.box({ x: mid, z: z0 - T / 2, w: len, d: T, y: y0, h: y1 - y0, mat, collide: true, cast: false });
        else if (side === 's') m = W.box({ x: mid, z: z1 + T / 2, w: len, d: T, y: y0, h: y1 - y0, mat, collide: true, cast: false });
        else if (side === 'w') m = W.box({ x: x0 - T / 2, z: mid, w: T, d: len, y: y0, h: y1 - y0, mat, collide: true, cast: false });
        else m = W.box({ x: x1 + T / 2, z: mid, w: T, d: len, y: y0, h: y1 - y0, mat, collide: true, cast: false });
        // 贴图按真实尺寸铺（每米 r.texPerM 次）
        if (mat && mat.map && r.texPerM) {
          const uv = m.geometry.attributes.uv; const s = side === 'n' || side === 's' ? len : len;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * s * r.texPerM, (y0 + uv.getY(i) * (y1 - y0)) * r.texPerM);
          uv.needsUpdate = true;
        }
        out.walls.push(m);
      }
    };
    for (const s of ['n', 's', 'w', 'e']) wall(s);
    // 门洞、窗洞不让人走出去
    W.addCollider({ x0: x0 - 5, x1: x0, z0: z0 - 5, z1: z1 + 5, y0: 0, y1: h, name: 'bound' });
    W.addCollider({ x0: x1, x1: x1 + 5, z0: z0 - 5, z1: z1 + 5, y0: 0, y1: h, name: 'bound' });
    W.addCollider({ x0: x0 - 5, x1: x1 + 5, z0: z0 - 5, z1: z0, y0: 0, y1: h, name: 'bound' });
    W.addCollider({ x0: x0 - 5, x1: x1 + 5, z0: z1, z1: z1 + 5, y0: 0, y1: h, name: 'bound' });
    W.bounds = { x0, x1, z0, z1, h };
    return out;
  };

  // ---- 灯
  W.light = function (l) {
    let L;
    if (l.type === 'spot') L = new THREE.SpotLight(l.color || 0xffffff, l.intensity || 1, l.distance || 0, l.angle || 0.5, l.penumbra || 0.5, l.decay != null ? l.decay : 1.6);
    else if (l.type === 'dir') L = new THREE.DirectionalLight(l.color || 0xffffff, l.intensity || 1);
    else L = new THREE.PointLight(l.color || 0xffffff, l.intensity || 1, l.distance || 0, l.decay != null ? l.decay : 1.6);
    L.position.set(l.x || 0, l.y || 0, l.z || 0);
    if (l.target && L.target) { L.target.position.set(l.target[0], l.target[1], l.target[2]); scene.add(L.target); }
    if (l.shadow && renderer.shadowMap.enabled) { L.castShadow = true; L.shadow.mapSize.set(l.shadow, l.shadow); L.shadow.bias = -0.002; L.shadow.camera.near = 0.1; L.shadow.camera.far = l.distance || 10; }
    L.userData.seeR = l.seeR || 0;    // 这盏灯照亮的半径（gaze 判断「看得见」用）
    (l.parent || scene).add(L);
    W.lights.push(L);
    return L;
  };
  // 手电：挂在相机上（偏右下一点，像拿在手里），跟着看的方向
  W.flashlight = function (f = {}) {
    const L = new THREE.SpotLight(f.color || 0xdfe7f2, f.intensity != null ? f.intensity : 9, f.range || 9, f.angle || 0.42, f.penumbra != null ? f.penumbra : 0.55, f.decay != null ? f.decay : 1.7);
    L.position.set(0.14, -0.16, 0.05);
    L.target.position.set(0.02, -0.06, -1);
    camera.add(L); camera.add(L.target);
    if (f.shadow !== false && renderer.shadowMap.enabled) { L.castShadow = true; L.shadow.mapSize.set(512, 512); L.shadow.bias = -0.003; L.shadow.camera.near = 0.12; L.shadow.camera.far = f.range || 9; }
    const fl = { light: L, base: L.intensity, on: true, flick: 0, range: f.range || 9, angle: L.angle };
    fl.set = (on) => { fl.on = !!on; L.visible = fl.on; };
    // 闪：ms 内乱闪几下（光敏安全：只是变暗，不是白闪）
    fl.flicker = (ms = 600) => { fl.flick = now() + ms; };
    fl.dim = (k) => { fl.k = k; };
    fl.k = 1;
    W.ticks.push(() => {
      let k = fl.k;
      if (now() < fl.flick) k *= Math.random() < 0.35 ? 0.08 : 0.55 + Math.random() * 0.45;
      L.intensity = fl.base * k * (fl.mul != null ? fl.mul : 1);      // mul：游戏自己再压一层（比如贴近时只让光漏到下巴）
    });
    W.torch = fl;
    return fl;
  };

  // ---- 永远面对镜头的照片立牌（她以外的人影、鬼）。frames 可以定格换帧
  W.billboard = async function (b) {
    const srcs = b.frames || [b.src];
    const texs = await Promise.all(srcs.map((s) => (s && s.isTexture ? s : W.tex(s, { max: b.max || 256, process: b.process }))));
    const aspect = texs[0].userData.aspect || 0.5;
    const h = b.h || 1.6, w = b.w || h * aspect;
    const geo = new THREE.PlaneGeometry(w, h, 2, 4); geo.translate(0, h / 2, 0);
    disposeLater(() => geo.dispose());
    const mat = W.mat({ map: texs[0], transparent: false, alphaTest: b.alphaTest != null ? b.alphaTest : 0.5, side: THREE.DoubleSide, unlit: !!b.unlit, emissive: b.emissive, affine: 0.2 });
    if (b.color != null) mat.color = new THREE.Color(b.color);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.x || 0, b.y || 0, b.z || 0);
    mesh.castShadow = b.cast !== false;
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: texs[0], alphaTest: 0.5 });
    mesh.customDistanceMaterial = new THREE.MeshDistanceMaterial({ map: texs[0], alphaTest: 0.5 });      // 点光源（蜡烛）的影子也按剪影投
    (b.parent || scene).add(mesh);
    const bb = { mesh, frames: texs, i: 0, spin: b.spin != null ? b.spin : 'y', h, w,
      setFrame(i) { bb.i = ((i % texs.length) + texs.length) % texs.length; mat.map = texs[bb.i]; mesh.customDepthMaterial.map = texs[bb.i]; mesh.customDistanceMaterial.map = texs[bb.i]; },
      show(on) { mesh.visible = !!on; }, get visible() { return mesh.visible; },
      get pos() { return mesh.position; },
      dispose() { scene.remove(mesh); },
    };
    W.ticks.push(() => {
      if (!mesh.visible || !bb.spin) return;
      const c = camera.getWorldPosition(_v1), p = mesh.getWorldPosition(_v2);
      if (bb.spin === 'y') mesh.rotation.set(0, Math.atan2(c.x - p.x, c.z - p.z), 0);
      else mesh.quaternion.copy(camera.quaternion);
    });
    return bb;
  };
  const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion();

  // ---- 能不能看见：在画面里 + 有光（手电锥里，或者灯的半径里，或者离得很近）+ 没被家具挡住
  // seen(target, {points, margin, near}) → { seen, inFrame, lit, occluded, dist, off (离画面中心多少，0..1) }
  W.seen = function (target, s = {}) {
    const pts = s.points || [target.isObject3D ? target.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(target.x, target.y != null ? target.y : 1.2, target.z)];
    const cam = camera.getWorldPosition(_v1);
    const margin = s.margin != null ? s.margin : 0.92;
    let best = { seen: false, inFrame: false, lit: false, occluded: true, dist: Infinity, off: 9 };
    camera.updateMatrixWorld();
    for (const p of pts) {
      const v = _v2.copy(p).project(camera);
      const inFrame = v.z < 1 && v.z > -1 && Math.abs(v.x) < margin && Math.abs(v.y) < margin;
      const dist = cam.distanceTo(p);
      const off = Math.max(Math.abs(v.x), Math.abs(v.y));
      let lit = dist < (s.near != null ? s.near : 1.1);
      if (!lit && W.torch && W.torch.on && W.torch.light.visible) {
        const dir = _v3.set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(_q));
        const to = _v2.copy(p).sub(cam).normalize();
        lit = Math.acos(clamp(dir.dot(to), -1, 1)) < W.torch.angle * 1.08 && dist < W.torch.range * 0.85;
      }
      if (!lit) for (const L of W.lights) if (L.userData.seeR && L.visible && L.intensity > 0 && L.getWorldPosition(_v3).distanceTo(p) < L.userData.seeR) { lit = true; break; }
      const occluded = W.blocked(cam, p, s.ignore);
      const seen = inFrame && lit && !occluded;
      if (seen || (inFrame && !best.inFrame) || off < best.off) best = { seen, inFrame, lit, occluded, dist, off };
      if (seen) break;
    }
    return best;
  };
  // 线段 a→b 有没有穿过哪个碰撞盒（3D 板条法，盒子 y0..y1）
  W.blocked = function (a, b, ignore) {
    const d = [b.x - a.x, b.y - a.y, b.z - a.z];
    for (const c of W.colliders) {
      if (c.name === 'bound' || c.see === false || (ignore && ignore.includes(c))) continue;
      let t0 = 0, t1 = 1;
      const lo = [c.x0, c.y0, c.z0], hi = [c.x1, c.y1, c.z1], o0 = [a.x, a.y, a.z];
      let hit = true;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(d[i]) < 1e-9) { if (o0[i] < lo[i] || o0[i] > hi[i]) { hit = false; break; } continue; }
        let ta = (lo[i] - o0[i]) / d[i], tb = (hi[i] - o0[i]) / d[i];
        if (ta > tb) { const x = ta; ta = tb; tb = x; }
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
        if (t0 > t1) { hit = false; break; }
      }
      if (hit && t1 > 0.02 && t0 < 0.98) return true;
    }
    return false;
  };

  // ---- 区域
  W.zone = function (z) {
    const zz = Object.assign({ inside: false }, z);
    W.zones.push(zz);
    zz.remove = () => { const i = W.zones.indexOf(zz); if (i >= 0) W.zones.splice(i, 1); };
    return zz;
  };
  const inZone = (z, x, y) => (z.r != null ? Math.hypot(x - z.x, y - z.z) < z.r : x > z.x0 && x < z.x1 && y > z.z0 && y < z.z1);

  // ---- 放在房间里的声音：世界坐标 → 听的人（相机）坐标（x 右、y 上、z 后，跟 WebAudio 一样），音量自己按距离算
  W.sfx = function (name, at, s = {}) {
    const au = WW.audio;
    if (!au || !au.started || !au.sfx) return null;
    const rel = W.rel(at);
    const d = Math.max(0.4, Math.hypot(rel.x, rel.y, rel.z));
    const gain = (s.gain || 0) - 20 * Math.log10(d / (s.ref || 1)) * (s.roll != null ? s.roll : 1);
    try { return au.sfx(name, { pos: rel, gain, rate: s.rate, delay: s.delay, variant: s.variant, bus: s.bus }); } catch (e) { return null; }
  };
  W.rel = function (at) {
    const p = at.isVector3 ? at : at.isObject3D ? at.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(at.x, at.y != null ? at.y : 1, at.z);
    camera.updateMatrixWorld();
    const v = p.clone().applyMatrix4(camera.matrixWorldInverse);
    return { x: v.x, y: v.y, z: v.z };
  };

  // ---- 提示：大字 2.5 秒后淡掉（小字跟着走）；foot 由游戏自己放（P.setFoot）
  let promptEl = null, promptT = 0;
  W.prompt = function (big, sub, p = {}) {
    if (!promptEl) { promptEl = document.createElement('div'); promptEl.className = 'wwvr-prompt'; hud.append(promptEl); }
    clearTimeout(promptT);
    promptEl.innerHTML = '';
    if (!big && !sub) { promptEl.classList.add('is-out'); return; }
    if (big) { const b = document.createElement('b'); b.textContent = big; promptEl.append(b); }
    if (sub) { const s2 = document.createElement('small'); s2.textContent = sub; promptEl.append(s2); }
    promptEl.classList.toggle('is-red', !!p.red);
    promptEl.style.transition = 'none'; promptEl.classList.remove('is-out'); void promptEl.offsetWidth; promptEl.style.transition = '';
    const ms = p.ms != null ? p.ms : 2500;
    if (ms > 0) promptT = setTimeout(() => promptEl && promptEl.classList.add('is-out'), ms);
  };
  W.fade = function (to, ms = 0) {
    const from = postU.uFade.value, t0 = now();
    if (!ms) { postU.uFade.value = to; return Promise.resolve(); }
    return new Promise((res) => { const step = () => { const k = clamp((now() - t0) / ms, 0, 1); postU.uFade.value = lerp(from, to, k); if (k < 1 && !W.dead) requestAnimationFrame(step); else res(); }; step(); });
  };

  // ---- 循环
  let raf = 0, last = 0, fpsAcc = 0, fpsN = 0, fpsT = 0, slowFor = 0;
  W.onTick = (fn) => { W.ticks.push(fn); return () => { const i = W.ticks.indexOf(fn); if (i >= 0) W.ticks.splice(i, 1); }; };
  W.render = function () {
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(postScene, postCam);
  };
  W.step = function (dt) {
    W.t += dt; postU.uTime.value = W.t;
    for (const fn of W.ticks.slice()) { try { fn(dt, W.t); } catch (e) { console.warn('[vr] tick', e); } }
    if (W.player) for (const z of W.zones) {
      const i = inZone(z, W.player.pos.x, W.player.pos.z);
      if (i && !z.inside) { z.inside = true; try { z.enter && z.enter(z); } catch (e) { console.warn(e); } }
      else if (!i && z.inside) { z.inside = false; try { z.exit && z.exit(z); } catch (e) { console.warn(e); } }
    }
    W.render();
  };
  const frame = (t) => {
    raf = requestAnimationFrame(frame);
    if (W.paused || W.dead) { last = t; return; }
    const raw = Math.max(0, t - (last || t)), dt = Math.min(0.1, raw / 1000); last = t;
    W.step(dt);
    // 帧率：每 2 秒看一次；太慢就降一档（先关阴影和 3 倍画布，再降分辨率）。按真实帧间隔算（dt 被截到 0.1，拿它算会把 2 fps 报成 10）；超过 1 秒的算切走了，不计
    const ms = Math.min(1000, raw); W.frameMs = lerp(W.frameMs, ms, 0.05);
    fpsAcc += ms; fpsN++;
    if (t - fpsT > 2000) {
      W.fps = fpsN / Math.max(0.001, fpsAcc / 1000); fpsAcc = 0; fpsN = 0; fpsT = t;
      if (W.fps < (o.minFps || 26) && W.q.level < 2 && !o.fixedQuality) { if (++slowFor >= 2) { W.setQuality(W.q.level + 1); slowFor = 0; } } else slowFor = 0;
    }
  };
  W.setQuality = function (lv) {
    W.q.level = clamp(lv, 0, 2);
    if (W.q.level >= 1) { renderer.shadowMap.enabled = false; scene.traverse((m) => { if (m.material) [].concat(m.material).forEach((x) => { x.needsUpdate = true; }); }); }
    W.size.w = 0; W.resize();
    try { WW.bus?.emit?.('vr:quality', { level: W.q.level, fps: Math.round(W.fps) }); } catch (e) { /* ignore */ }
  };
  W.start = function () { if (W.running || W.dead) return; W.running = true; last = 0; fpsT = performance.now(); W.resize(); raf = requestAnimationFrame(frame); };
  W.stop = function () { W.running = false; cancelAnimationFrame(raf); };
  W.pause = function (b) { W.paused = !!b; if (W.player) W.player.clearInput(); };
  // 测速：直接画 ms 毫秒，返回平均帧率（建场景以后、开局卡以前调用）
  W.bench = async function (ms = 900) {
    W.resize();
    // 先编译着色器、画三帧（不计时）：第一次编译 VRM 的材质能卡好几百毫秒，算进去就会把好机器误判成慢机器
    try { renderer.compile(scene, camera); } catch (e) { /* ignore */ }
    for (let i = 0; i < 3; i++) { await new Promise((r) => requestAnimationFrame(r)); W.step(1 / 60); }
    const t0 = now(); let n = 0, prev = t0;
    const times = [];
    while ((now() - t0 < ms || n < 6) && now() - t0 < 4000) {
      await new Promise((r) => requestAnimationFrame(r));
      const t = now(); W.step(Math.min(0.1, (t - prev) / 1000)); times.push(t - prev); prev = t; n++;
      renderer.getContext().finish?.();
    }
    times.shift();
    times.sort((a, b) => a - b);
    const med = times[Math.floor(times.length / 2)] || 1000;
    W.fps = 1000 / med;
    return W.fps;
  };
  W.dispose = function () {
    if (W.dead) return;
    W.dead = true; W.stop();
    for (const fn of W.disposers.splice(0).reverse()) { try { fn(); } catch (e) { /* ignore */ } }
    for (const t of W.textures) { try { t.dispose(); } catch (e) { /* ignore */ } }
    scene.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) [].concat(m.material).forEach((x) => { try { x.dispose(); } catch (e) { /* ignore */ } }); });
    rt.dispose(); post.geometry.dispose(); post.material.dispose();
    try { renderer.dispose(); renderer.forceContextLoss(); } catch (e) { /* ignore */ }
    root.remove();
  };
  // 别人的模型（VRM）：顶点也吸到像素格上
  // 把一个物体（比如 VRM 的她）整体压暗：k = 1 原样，0 全黑。只对 ps1ify 过的材质有效
  W.dark = function (obj, k) { obj.traverse((m) => { if (m.material) [].concat(m.material).forEach((x) => { if (x?.userData?.uDark) x.userData.uDark.value = k; }); }); };
  W.ps1ify = function (obj) { obj.traverse((m) => { if (m.material) [].concat(m.material).forEach((x) => patchSnapOnly(x, U)); }); };

  W.resize();
  return W;
}

// ------------------------------------------------------------------ 玩家
// player(world, { x, z, yaw, eye, radius, speed }) → 控制器。world.player 指向它
export function createPlayer(W, o = {}) {
  const THREE_ = THREE;
  const cam = W.camera;
  const P = {
    pos: new THREE_.Vector3(o.x || 0, 0, o.z || 0), yaw: o.yaw || 0, pitch: o.pitch || 0, eye: o.eye || 1.58, radius: o.radius || 0.24,
    speed: o.speed || 1.35, slowK: 0.45, turnSpeed: o.turnSpeed || 1.9, lookK: o.lookK || 0.0042,
    locked: false, lookLocked: false, joyTurn: !!o.joyTurn, steps: true, stepGain: o.stepGain != null ? o.stepGain : -12,
    vel: 0, bob: 0, bobAmp: o.bob != null ? o.bob : 1, phase: 0, nStep: 0,
    inputAt: 0, moveAt: 0, lastActivity: { move: 0, turn: 0, look: 0 }, forced: null, circles: [], onStep: null,
  };
  W.player = P;
  const keys = new Set();
  const CTRL = { arrowup: 'f', w: 'f', arrowdown: 'b', s: 'b', arrowleft: 'tl', arrowright: 'tr', q: 'tl', e: 'tr', a: 'sl', d: 'sr', shift: 'slow' };
  const typing = (e) => e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || (e.target && e.target.isContentEditable);
  const mark = () => { P.inputAt = now(); };
  const onKey = (e) => {
    const k = CTRL[String(e.key || '').toLowerCase()];
    if (!k) return;
    if (e.type === 'keyup') { keys.delete(k); return; }      // 松开永远要收：暂停中松手不能卡住一直走
    if (typing(e) || W.paused) return;
    if (e.type === 'keydown') { keys.add(k); if (k !== 'slow') mark(); if (/^arrow/i.test(e.key)) e.preventDefault(); }
    else keys.delete(k);
  };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
  const blur = () => P.clearInput();
  window.addEventListener('blur', blur);
  P.clearInput = () => { keys.clear(); joy.x = joy.y = 0; joy.id = null; look.id = null; joyEl && joyEl.classList.remove('is-on'); if (knob) knob.style.transform = ''; };

  // ---- 鼠标拖动看 / 手机右半边拖动看；双击锁定指针（可选）
  const look = { id: null, x: 0, y: 0 };
  const cv = W.canvas;
  const onDown = (e) => {
    if (W.paused) return;
    if (e.pointerType === 'touch' && e.clientX < W.el.getBoundingClientRect().left + W.el.clientWidth * 0.42) return;   // 左边留给摇杆
    look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY;
    cv.classList.add('is-drag');
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  };
  const onMove = (e) => {
    if (W.paused) return;
    let dx = 0, dy = 0;
    if (document.pointerLockElement === cv) { dx = e.movementX || 0; dy = e.movementY || 0; }
    else if (look.id === e.pointerId) { dx = e.clientX - look.x; dy = e.clientY - look.y; look.x = e.clientX; look.y = e.clientY; }
    else return;
    if (P.lookLocked) return;
    const k = P.lookK * (e.pointerType === 'touch' ? 1.25 : 1);
    P.yaw -= dx * k; P.pitch = clamp(P.pitch - dy * k * 0.85, -1.2, 1.2);
    P.lastActivity.look += Math.abs(dx) + Math.abs(dy);
    if (Math.abs(dx) + Math.abs(dy) > 1.5) mark();
  };
  const onUp = (e) => { if (look.id === e.pointerId) { look.id = null; cv.classList.remove('is-drag'); } };
  const onDbl = () => { if (!isTouch() && cv.requestPointerLock) { try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => null); } catch (e) { /* ignore */ } } };
  cv.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove, true);
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointercancel', onUp, true);
  cv.addEventListener('dblclick', onDbl);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---- 摇杆（手机）
  const joy = { x: 0, y: 0, id: null, cx: 0, cy: 0, R: 50 };
  let joyEl = null, knob = null;
  if (o.touch != null ? o.touch : isTouch()) {
    joyEl = document.createElement('div'); joyEl.className = 'wwvr-joy'; knob = document.createElement('i'); joyEl.append(knob);
    const hint = document.createElement('div'); hint.className = 'wwvr-look'; hint.textContent = o.lookHint || '';
    W.hud.append(joyEl); if (o.lookHint) W.hud.append(hint);
    const jd = (e) => { if (W.paused) return; joy.id = e.pointerId; const r = joyEl.getBoundingClientRect(); joy.cx = r.left + r.width / 2; joy.cy = r.top + r.height / 2; joyEl.classList.add('is-on'); try { joyEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } jm(e); e.preventDefault(); };
    const jm = (e) => {
      if (joy.id !== e.pointerId) return;
      let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy; const d = Math.hypot(dx, dy);
      if (d > joy.R) { dx *= joy.R / d; dy *= joy.R / d; }
      joy.x = dx / joy.R; joy.y = dy / joy.R;
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      if (Math.hypot(joy.x, joy.y) > 0.18) mark();
    };
    const ju = (e) => { if (joy.id !== e.pointerId) return; joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; joyEl.classList.remove('is-on'); };
    joyEl.addEventListener('pointerdown', jd); joyEl.addEventListener('pointermove', jm); joyEl.addEventListener('pointerup', ju); joyEl.addEventListener('pointercancel', ju);
    P.joyEl = joyEl;
  }

  // ---- 碰撞：圆 vs 方盒（只看挡在腿这个高度的：y0 < 1.2）+ 圆 vs 圆（她）
  P.collide = function (x, z) {
    const r = P.radius;
    for (let it = 0; it < 3; it++) {
      for (const c of W.colliders) {
        if (c.y0 > 1.2 || c.walk === false) continue;
        const cx = clamp(x, c.x0, c.x1), cz = clamp(z, c.z0, c.z1);
        const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; x += dx * k; z += dz * k; }
          else { // 中心在盒子里：从最近的边推出去
            const l = x - c.x0, rr = c.x1 - x, t = z - c.z0, b = c.z1 - z, m = Math.min(l, rr, t, b);
            if (m === l) x = c.x0 - r; else if (m === rr) x = c.x1 + r; else if (m === t) z = c.z0 - r; else z = c.z1 + r;
          }
        }
      }
      for (const c of P.circles) {
        if (c.off) continue;
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = r + c.r;
        if (d < m && d > 1e-6) { x = c.x + dx / d * m; z = c.z + dz / d * m; }
      }
    }
    return [x, z];
  };
  P.teleport = (x, z, yaw, pitch) => { P.pos.set(x, 0, z); if (yaw != null) P.yaw = yaw; if (pitch != null) P.pitch = pitch; P.vel = 0; };
  // 不是你走的一步（被推着走）：ms 毫秒内挪 (dx, dz)，不算你的输入
  P.push = (dx, dz, ms = 400) => new Promise((res) => { P.forced = { dx, dz, ms, t0: now(), px: P.pos.x, pz: P.pos.z, res, stepped: false }; });
  P.lookAt = (x, y, z, ms = 0) => {
    const dx = x - P.pos.x, dz = z - P.pos.z, dy = y - P.eye;
    const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
    if (!ms) { P.yaw = yaw; P.pitch = pitch; return Promise.resolve(); }
    const y0 = P.yaw, p0 = P.pitch, t0 = now(); let dyaw = yaw - y0; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    return new Promise((res) => { const st = () => { const k = clamp((now() - t0) / ms, 0, 1), e = k * k * (3 - 2 * k); P.yaw = y0 + dyaw * e; P.pitch = lerp(p0, pitch, e); if (k < 1 && !W.dead) requestAnimationFrame(st); else res(); }; st(); });
  };
  P.forward = () => new THREE_.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));

  const step = (dt) => {
    P.lastActivity = { move: 0, turn: 0, look: P.lastActivity.look };
    const slow = keys.has('slow');
    let f = 0, s = 0, t = 0;
    if (!P.locked) {
      if (keys.has('f')) f += 1; if (keys.has('b')) f -= 1;
      if (keys.has('sl')) s -= 1; if (keys.has('sr')) s += 1;
      if (Math.hypot(joy.x, joy.y) > 0.14) { f -= joy.y; if (!P.joyTurn) s += joy.x; }
    }
    if (!P.lookLocked) {
      if (keys.has('tl')) t += 1; if (keys.has('tr')) t -= 1;
      if (P.joyTurn && Math.abs(joy.x) > 0.18) t -= (joy.x - Math.sign(joy.x) * 0.18) / 0.82;     // 摇杆左右 = 转身（坦克式操作，窄走廊用）
    }
    if (t) { P.yaw += t * P.turnSpeed * dt * (slow ? 0.6 : 1); P.lastActivity.turn = Math.abs(t * P.turnSpeed * dt); mark(); }
    const mag = Math.min(1, Math.hypot(f, s));
    const want = mag > 0 ? P.speed * (slow ? P.slowK : 1) * mag : 0;
    P.vel = lerp(P.vel, want, 1 - Math.exp(-dt * 10));
    let nx = P.pos.x, nz = P.pos.z;
    if (mag > 0 || P.vel > 0.01) {
      const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
      const n = mag > 0 ? 1 / Math.max(1, Math.hypot(f, s)) : 0;
      if (mag > 0) { P._dir = [(fx * f + rx * s) * n, (fz * f + rz * s) * n]; }
      const dir = P._dir || [fx, fz];
      nx += dir[0] * P.vel * dt; nz += dir[1] * P.vel * dt;
    }
    // 被推着走
    let forced = false;
    if (P.forced) {
      const F = P.forced, k = clamp((now() - F.t0) / F.ms, 0, 1), e = k * k * (3 - 2 * k);
      nx = F.px + F.dx * e; nz = F.pz + F.dz * e; forced = true;
      if (k >= 1) { P.forced = null; F.res(); }
    }
    const [cx, cz] = P.collide(nx, nz);
    const moved = Math.hypot(cx - P.pos.x, cz - P.pos.z);
    if (!forced) P.lastActivity.move = moved;
    if (!forced && moved > 0.0005 && mag > 0) { P.moveAt = now(); mark(); }      // 按住不放一直走也算一直在动
    P.pos.x = cx; P.pos.z = cz;
    // 头晃 + 脚步：走 0.7 米一步
    const spd = moved / Math.max(dt, 1e-4);
    const ph0 = P.phase;
    P.phase += moved / 0.7;
    if (Math.floor(P.phase) !== Math.floor(ph0) && spd > 0.12) {
      P.nStep++;
      const quiet = slow && !forced;
      if (P.steps) W.sfx && WW.audio?.started && WW.audio.sfx('step_real', { pos: { x: (P.nStep % 2 ? 0.08 : -0.08), y: -1.45, z: 0.06 }, gain: P.stepGain + (quiet ? -7 : 0), rate: 0.86 + Math.random() * 0.08 });
      try { P.onStep && P.onStep(P.nStep, { quiet, forced }); } catch (e) { /* ignore */ }
    }
    const amp = clamp(spd / P.speed, 0, 1.2) * P.bobAmp;
    P.bob = lerp(P.bob, amp, 1 - Math.exp(-dt * 6));
    const by = Math.abs(Math.sin(P.phase * Math.PI)) * 0.034 * P.bob, bx = Math.sin(P.phase * Math.PI) * 0.014 * P.bob;
    cam.position.set(P.pos.x + Math.cos(P.yaw) * bx, P.eye + by - 0.017 * P.bob, P.pos.z - Math.sin(P.yaw) * bx);
    cam.rotation.set(P.pitch + (P.shakeUntil > now() ? (Math.random() - 0.5) * 0.02 : 0), P.yaw, (P.roll || 0) + Math.sin(P.phase * Math.PI) * 0.004 * P.bob);
    P.lastActivity.look = 0;
  };
  W.onTick(step);
  P.dispose = () => {
    window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onKey, true); window.removeEventListener('blur', blur);
    window.removeEventListener('pointermove', onMove, true); window.removeEventListener('pointerup', onUp, true); window.removeEventListener('pointercancel', onUp, true);
    if (document.pointerLockElement === cv) { try { document.exitPointerLock(); } catch (e) { /* ignore */ } }
  };
  W.disposers.push(P.dispose);
  // 一开始就把相机放好（测速前）
  step(0);
  return P;
}

// ------------------------------------------------------------------ VRM（她）
let vrmMods = null;
export async function loadVRM(W, url, o = {}) {
  if (!vrmMods) vrmMods = Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('@pixiv/three-vrm')]);
  const [{ GLTFLoader }, V] = await vrmMods;
  const loader = new GLTFLoader(); loader.register((p) => new V.VRMLoaderPlugin(p));
  const gltf = await loader.loadAsync(url);
  const vrm = gltf.userData.vrm;
  V.VRMUtils.removeUnnecessaryVertices(gltf.scene);
  V.VRMUtils.combineSkeletons ? V.VRMUtils.combineSkeletons(gltf.scene) : null;
  vrm.scene.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; } });
  // MToon 的描边是一层反面外壳：顶点抖动以后它会从头发、脸里一个个黑点戳出来（看着像渲染坏了）。PS1 本来也没描边：关掉
  if (!o.outline) vrm.scene.traverse((m) => { if (m.isMesh) [].concat(m.material).forEach((x) => { if (x && x.isOutline) x.visible = false; }); });
  W.ps1ify(vrm.scene);
  W.disposers.push(() => { try { V.VRMUtils.deepDispose(vrm.scene); } catch (e) { /* ignore */ } });
  return vrm;
}

// ------------------------------------------------------------------ 接到游戏外壳上
// mount(g, { title, build: async (world) => {}, player: {...}, bench: true, minFps }) → { world, P } 或 null（该走 2D）
// 先离屏建场景、测速；过了才开面板（全屏层：g.open({fs:'full', overlay:true})），把画布放进 P.body
export async function mount(g, o = {}) {
  const pr = probe({ flat: g.opts.flat, force3d: g.opts.force3d, require3d: o.require3d });
  if (!pr.ok) { g.detail.vr = { off: pr.why }; return null; }
  const off = document.createElement('div');
  Object.assign(off.style, { position: 'fixed', left: '-10000px', top: '0', width: (o.benchW || 640) + 'px', height: (o.benchH || 400) + 'px', pointerEvents: 'none' });
  document.body.append(off);
  let W = null;
  // 直播画面在后面（马上会被全屏层盖住）：先降到每秒几帧，测速才准，也省 GPU；走 2D 或者结束时放回来
  const stageCap = (n) => { try { WW.stage?.setFpsCap?.(n); } catch (e) { /* ignore */ } };
  stageCap(6);
  const fail = () => { stageCap(60); off.remove(); return null; };
  try {
    W = createWorld(Object.assign({ host: off, label: o.title || '' }, o.world || {}));
    await o.build(W);
    if (!g.alive) { W.dispose(); return fail(); }
    let fps = await W.bench(o.benchMs || 900);
    if (!pr.force && fps < 30) { W.setQuality(1); fps = await W.bench(700); }
    if (!pr.force && fps < 22) { W.setQuality(2); fps = await W.bench(700); }
    g.detail.vr = { fps: Math.round(fps), level: W.q.level };
    if (!pr.force && fps < (o.minFps || 18)) { LS('ww5_vr_slow', Date.now()); W.dispose(); g.detail.vr.off = 'slow'; return fail(); }
  } catch (e) {
    console.warn('[vr] mount', e);
    try { W && W.dispose(); } catch (err) { /* ignore */ }
    g.detail.vr = { off: 'error', error: String(e && e.message || e) };
    return fail();
  }
  if (!g.alive) { W.dispose(); return fail(); }
  const P = g.open({ title: o.title || '', mode: 'cover', fs: 'full', overlay: true, minW: 720, minH: 460 });
  P.root.classList.add('wwg-vr');
  P.body.append(W.el); off.remove();
  W.host = P.body;
  const prevLayout = g.panel.onLayout;
  g.panel.onLayout = (r) => { try { prevLayout && prevLayout(r); } catch (e) { /* ignore */ } requestAnimationFrame(() => W.resize()); };
  W.resize();
  W.start();
  g.onPause(() => W.pause(true));
  g.onResume(() => W.pause(false));
  g.onEnd(() => { stageCap(60); W.dispose(); document.documentElement.classList.remove('wwvr-full'); });
  // 全屏层还没接上的话（老的 games.js）：自己撑满视口
  W.ensureFull = () => {
    if (P.root.classList.contains('is-fs') || P.root.classList.contains('wwg-fs-full')) return;
    P.root.classList.add('wwvr-own'); document.documentElement.classList.add('wwvr-full');
    W.resize();
  };
  return { world: W, P };
}
