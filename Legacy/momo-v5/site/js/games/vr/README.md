# js/games/vr: first-person 3D game engine (PS1-era look)

`engine.js` is an ES module. It uses the site's pinned three.js (r172, `vendor/three`, mapped as `'three'` by the importmap in index.html), so the stream stage and the games share one module instance. Nothing is loaded from a CDN.

## Hooking a game in (classic game file -> 3D module -> 2D fallback)

At the top of the game's `G._def(kind, …)`, before anything opens a panel:

```js
G.vrImport = G.vrImport || ((p) => import(G.asset(p) + '?v=1').catch((e) => { console.warn('[vr]', e); return null; }));
G._def('focus', async function (g) {
  if (!g.opts.flat) { const m = await G.vrImport('js/games/vr/focus3d.js'); const r = m && (await m.play(g)); if (r) return r; }
  // ... the existing 2D game, unchanged: it is the fallback
});
```

`play(g)` returns the normal result object (`{result, reason, detail}`), or `null` if 3D is not available. It returns `null` only **before** any panel is open, so the 2D path starts clean.

## mount(g, o): the shell, the fallback and the full-screen layer

```js
import { mount, createPlayer, loadVRM, THREE } from './engine.js';
const M = await mount(g, {
  title: '专注力训练',
  build: async (W) => { /* build the scene, load textures, add W.player = createPlayer(W, {...}) */ },
  minFps: 18,          // below this after quality drops, go 2D (and remember for 7 days)
});
if (!M) return null;   // 2D fallback
const { world: W, P } = M;
await g.intro({ title, rules, go: '开始' });   // the card sits centred over the live 3D room
W.ensureFull();        // only does something if games.js has no fullscreen layer
```

What `mount()` does:

- It runs `probe()`. 3D is off with `?vr=0`, `g.opts.flat`, `prefers-reduced-motion`, no WebGL2, or a failed benchmark in the last 7 days (`localStorage ww5_vr_slow`). `?vr=1` or `g.opts.force3d` forces 3D and skips the benchmark limits.
- It builds the world off-screen and calls `o.build(W)`. It caps the stream stage to 6 fps first, warms up shaders (compile plus 3 untimed frames), then benchmarks for about 0.9 s, drops quality up to two steps, and if the result is still below `minFps` it disposes everything and returns null.
- Only then does it call `g.open({ fs: 'full', overlay: true, mode: 'cover' })`. That is the full-viewport layer from games.js (agent a86e8ac2b5e1adbd1): it goes full screen on the 开始 click, the head (title, 不玩了) and the foot are transparent overlays, and WW.fx, photo eyes and toasts stay above it. The canvas goes into `P.body`.
- It wires `g.onPause` and `g.onResume` to `W.pause`. On `g.onEnd` it calls `W.dispose()`, which disposes geometry, materials, textures and the GL context.
- From the benchmark until the game ends (or the 2D fallback is chosen), the stream stage is capped at 6 fps (`WW.stage.setFpsCap`), then set back to 60.

## World

`createWorld(o)` returns `W`. Usually you get it from `mount`.

| | |
|---|---|
| `W.scene`, `W.camera`, `W.renderer`, `W.THREE` | plain three.js objects |
| `W.el`, `W.canvas`, `W.hud` | DOM. `W.hud` is an overlay with `pointer-events:none`; put your own UI in it |
| `W.post` | post uniforms: `uFade` 0..1 (black), `uGain`, `uLevels` (31 = 5 bits per channel), `uDither`, `uScan`, `uNoise`, `uVig`, `uShake` (horizontal tear, 0..1), `uGrade` (vec3 tint), `uLift` |
| `W.fade(to, ms)` | fade to black or back. Returns a Promise |
| `W.prompt(big, small, {ms=2500, red})` | big centred prompt that fades after `ms`. Put the same rule in `P.setFoot()` so it stays |
| `W.onTick(fn(dt, t))` | per-frame callback. Returns an unsubscribe function |
| `W.start() / W.stop() / W.pause(b) / W.dispose()` | the render loop |
| `W.fps`, `W.q.level` | measured fps; quality level 0..2 (1 = no shadows and 2× canvas, 2 = 56% pixels). Drops automatically if fps stays under 26 |
| `W.bench(ms)` | render flat out for `ms` and return the median fps |

The picture: the scene renders into a tiny half-float target (`o.pixels`, default 76800 ≈ 320×240, following the aspect ratio). It is upscaled with nearest filtering to a canvas at 1–3× that size. The post pass does sRGB, a cold grade, Bayer 4×4 dither, 5-bit quantisation, scanlines, grain and a vignette. `FogExp2` with `o.fog` (default 0.26) and `o.fogColor`; `AmbientLight` with `o.ambient` and `o.ambientColor`. `o.hfov` (default 80) is the horizontal field of view; the vertical one is clamped to 58..92.

### Materials and textures

- `W.mat({ color, map, emissive, emissiveMap, unlit, transparent, alphaTest, side, affine=0.55, snap=true })` is a Lambert material (Basic with `unlit`) with the PS1 patch: vertices snap to the low-res pixel grid, and `affine` is the mix of screen-linear (affine) UVs. Use 0.2–0.6; large flat quads are tessellated for you.
- `await W.tex(src, { max=256, crop:[x0,y0,x1,y1], repeat:[u,v], process(ctx,w,h) })` loads an image, crops it, shrinks it to `max` px and returns a nearest-filtered texture (no mipmaps). `tex.userData.aspect` holds the aspect ratio. Use it to reuse `img/room/*`.
- `W.canvasTex(w, h, draw(ctx,w,h))` gives a procedural texture; call `tex.redraw(fn?)` to repaint it.
- `W.ps1ify(object3d)` adds vertex snapping to foreign materials (VRM MToon).
- `W.dark(object3d, k)` multiplies the final colour of every ps1ified material under the object (1 = as is, 0 = black). Use it instead of editing `litFactor`: VRM expression material binds rewrite `litFactor` every frame. `muto3d.js` uses it to crush her body and face toward black while the photo eyes are on.

### Geometry, rooms and collisions (metres; y is up; −z is "north"/far)

- `W.box({ x, y, z, w, h, d, mat | color | map, collide, rotY, cast, receive, name, pad })`. `y` is the **bottom**. With `collide: true` it adds an XZ box collider with height `y0..y1`.
- `W.plane({ x, y, z, w, h, rotX, rotY, rotZ, mat | color | map, unlit, transparent, alphaTest, side })` faces +z by default; use `rotX: -PI/2` for a floor.
- `W.room({ x0, x1, z0, z1, h, wall, floor, ceil, wallMats:{n,s,w,e}, texPerM, holes:[{ wall:'n'|'s'|'w'|'e', a0, a1, y0, y1 }] })` builds floor, ceiling and four 12 cm walls with holes for windows and doors, plus colliders and out-of-bounds guards. `a0..a1` runs along the wall (x for n/s, z for w/e). It sets `W.bounds`.
- `W.addCollider({x0,x1,z0,z1,y0,y1, see:false?, walk:false?})` and `W.removeCollider(c)`. `see:false` means the box does not block the gaze test; `walk:false` means you can walk through it.
- `W.player.circles.push({ x, z, r })` adds a moving round collider (a person). Update `x`/`z` yourself.

### Lights

- `W.flashlight({ color, intensity=9, range=9, angle=0.42, penumbra=0.55, shadow=true })` is a spot light on the camera, held low right. It sets `W.torch`: `.set(on)`, `.flicker(ms)` (dims only, photosensitive-safe), `.dim(k)`.
- `W.light({ type:'point'|'spot'|'dir', color, intensity, distance, decay, x,y,z, target:[x,y,z], shadow:512, seeR })`. `seeR` is the radius within which this light makes things *visible* to the gaze test (monitor glow, a lamp).

### Billboards (photo cut-outs for figures and ghosts)

```js
const fig = await W.billboard({ src: 'img/room/creep/fig_corner_night.png', h: 1.55, x, z, y: 0, spin: 'y', max: 256 });
// frames: ['a.png', 'b.png'] -> fig.setFrame(1) for stop-motion swaps
fig.show(false); fig.pos.set(x, 0, z); fig.mesh  // the THREE.Mesh
```

- They are always lit (Lambert, the flashlight lights them), alpha-tested (no translucency, per the art rules), cast cut-out shadows (spot and point lights: depth and distance materials follow `setFrame`), and turn round the Y axis to face the camera (`spin:'y'`; `'full'` = screen-aligned; `false` = fixed, then set `mesh.rotation`).
- `unlit: true` skips lighting; `emissive: 0x111111` gives a faint self-light; `color` tints.

### Gaze: "is X in view"

```js
const s = W.seen(target, { points: [headV3, chestV3], margin: 0.92, near: 1.1, ignore: [collider] });
// s.seen = inFrame && lit && !occluded;  s.inFrame, s.lit, s.occluded, s.dist, s.off (0 = screen centre, 1 = edge)
```

- `lit` is true inside the torch cone (×1.08) and 85% of its range, within any light's `seeR`, or nearer than `near` (you can see someone at arm's length in the dark).
- `occluded` is a 3D segment test against the colliders, so a bed blocks someone's legs and not their head. Pass several points (head, chest).
- `W.blocked(a, b)` is the raw segment test.

### Trigger zones

`W.zone({ x, z, r } | { x0, x1, z0, z1 }, enter(z), exit(z))` fires on the player's position. `zone.inside` tells you whether the player is in it now; `zone.remove()` takes it away.

### Positional sound (real recordings through WW.audio, HRTF)

`W.sfx(name, worldPos, { gain, ref=1, roll=1, rate, delay, variant })` plays `WW.audio.sfx(name)` placed at a world position, converted to listener space (+x right, +y up, +z behind, the same as Web Audio). The level is `gain − 20·log10(d/ref)·roll`. Names include `step_real`, `creak_real`, `cloth_drop`, `door_creak`, `door_handle`, `chair`, `pen`, `breath_out`, `thump_low`, `croak`, `glass_creak`, `knock_hit`, `drip`, `static_drop`. See `data/sfx.json` and `audio.js` FALLBACK. Placement is fixed when the sound starts; use short sounds. `W.rel(worldPos)` gives the listener-space vector for other WW.audio calls (`behind`, `voice`).

## Player controller

```js
const pl = createPlayer(W, { x, z, yaw, eye: 1.58, radius: 0.24, speed: 1.35, stepGain: -12, lookHint: '' });   // sets W.player
```

- **Desktop:** ↑/↓ or W/S walks, ←/→ or Q/E turns, A/D strafes, Shift walks slowly (quieter steps), mouse drag looks. Double-click locks the pointer; it is optional and never required.
- **Phone:** a joystick at the bottom left (safe-area aware) and drag-to-look on the right of the view. `joyTurn: true` makes the joystick's x axis turn (tank controls, for corridors) instead of strafing; `pl.joyTurn` can be toggled later.
- It has head bob, and footsteps from real recordings (`step_real`, HRTF under you) every 0.7 m. `pl.steps = false` silences them.
- **Fields and methods:** `pl.pos` (Vector3, y = 0), `pl.yaw`, `pl.pitch`, `pl.locked` (no walking), `pl.lookLocked` (no turning or looking), `pl.teleport(x, z, yaw?, pitch?)`, `pl.lookAt(x, y, z, ms)` (Promise), `pl.push(dx, dz, ms)` (moves you without counting as your input, e.g. "you took a step you didn't take"), `pl.forward()`, `pl.clearInput()`, `pl.onStep = (n, {quiet, forced}) => {}`, `pl.shakeUntil = performance.now() + ms` (a small camera shake), `pl.roll`.
- **Input timing (for freeze rules):** `pl.inputAt` is the `performance.now()` of the last control input (a move or turn key, joystick past its dead zone, or a look drag over 1.5 px). `pl.moveAt` is the last time you actually walked.

## Her (VRM)

`const vrm = await loadVRM(W, G.asset('models/placeholder.vrm'))` loads the same model the stream shows (browser-cached), snapped to the pixel grid, casting shadows, with the MToon outline hulls hidden (after snapping they poke through hair and face as black specks; `loadVRM(W, url, {outline: true})` keeps them). Add `vrm.scene` to `W.scene` and call `vrm.update(dt)` in a tick. Pose her with `vrm.humanoid.getNormalizedBoneNode('head')` and so on; `vrm.expressionManager.setValue('happy', 0.5)`; `vrm.lookAt.target = W.camera`. `muto3d.js` has helpers for a standing pose, an arms-down pose, the over-turned head, sitting and writing (`posePresets`).

## Scares above the 3D layer

Use `WW.fx.hit({...})` exactly as the 2D games do. Its layer (z 2147483646) sits above the full-screen game layer. For a same-frame "she is right here" cut: put her in front of the camera in `onLand`, and pass the photo eye (`G.config.scare[0]`) as `image`.

## Testing

- `?vr=1` forces 3D (headless SwiftShader is slow, so the benchmark would send it to 2D); `?vr=0` forces 2D.
- `document.querySelector('.wwg-vr')` is the 3D panel.
- `WW.games._vr` (set by muto3d) exposes `{ W, her, phase }` for test hooks.
- Syntax-check modules as ES modules: `cp x.js /tmp/x.mjs && node --check /tmp/x.mjs`. Plain `node --check x.js` passed a muto3d.js that the browser rejected (a `//` comment had swallowed the rest of a call). If the import fails, the 2D game runs instead, so a broken 3D file looks like "the 3D never started".
- Headless SwiftShader really runs at about 1–2 fps with the VRM in view. `W.fps` is now measured from the real frame interval, so it reports that honestly.
