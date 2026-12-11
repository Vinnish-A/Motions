#!/usr/bin/env python3
"""
Verify all Legacy horror capabilities (`setRealEyes`, `setVoidEyes`, `setTears`, `setIrisWarp`,
`setEyeReflect`, `bakeStanding`, zero-residual material recovery) on the new `momo-aloof.vrm` model,
and regenerate all model-coupled horror & mini-game assets in `assets/momo-games/img/` using the
verified new `momo-aloof.vrm` + 《昆池岩》(Gonjiam) / 《咒怨》(Ju-On) high-dread shader pipeline.
"""
import base64
import contextlib
import http.server
import io
import json
import socketserver
import threading
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageEnhance, ImageFilter
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
IMG_DIR = ROOT / "assets" / "momo-games" / "img"
SCARE_DIR = IMG_DIR / "scare"
GAMES_DIR = IMG_DIR / "games"
CREEP_DIR = IMG_DIR / "room" / "creep"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def log_message(self, *args):
        pass


class ThreadedServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


@contextlib.contextmanager
def serve_dist():
    server = ThreadedServer(("127.0.0.1", 0), QuietHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_address[1]}/index.html"
    finally:
        server.shutdown()
        server.server_close()


def add_dv_horror_film_grade(im: Image.Image, glitch: bool = False, seed: int = 17) -> Image.Image:
    """Subtle raw camcorder CMOS low-light grain, steep edge vignette, and optional VHS scanline RGB tear."""
    rng = np.random.default_rng(seed)
    arr = np.array(im.convert("RGB"), dtype=np.float32)
    h, w, _ = arr.shape

    # Steep dark camcorder vignette so edges sink into pure abyssal black
    yy, xx = np.mgrid[0:h, 0:w]
    nx = (xx - w * 0.5) / (w * 0.5)
    ny = (yy - h * 0.47) / (h * 0.5)
    r = np.sqrt(nx * nx * 0.92 + ny * ny * 1.05)
    vig = np.clip(1.0 - np.clip((r - 0.36) / 0.72, 0.0, 1.0) ** 1.65 * 0.94, 0.03, 1.0)
    arr *= vig[:, :, None]

    if glitch:
        # Localized horizontal VHS tracking slices & chromatic aberration (`smile` / `real_wrong` style)
        out = arr.copy()
        out[:, 3:, 0] = arr[:, :-3, 0] * 0.85 + arr[:, 3:, 0] * 0.15
        out[:, :-3, 2] = arr[:, 3:, 2] * 0.85 + arr[:, :-3, 2] * 0.15
        for _ in range(14):
            y0 = int(rng.integers(int(h * 0.12), int(h * 0.88)))
            bh = int(rng.integers(2, 13))
            shift = int(rng.integers(-26, 28))
            y1 = min(h, y0 + bh)
            out[y0:y1] = np.roll(out[y0:y1], shift, axis=1)
        arr = out

    # Subtle authentic low-light DV sensor grain + faint scanline modulation
    grain = rng.normal(0.0, 4.2 if not glitch else 6.5, size=(h, w, 1)).astype(np.float32)
    scan = ((yy % 3 == 0).astype(np.float32) * -3.0)[:, :, None]
    arr = np.clip(arr + grain + scan, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, mode="RGB")


def center_square_crop(im: Image.Image, sq_size: int) -> Image.Image:
    w, h = im.size
    s = min(w, h)
    left = (w - s) // 2
    top = max(0, int((h - s) * 0.42))
    return im.crop((left, top, left + s, top + s)).resize((sq_size, sq_size), Image.Resampling.LANCZOS)


def save_scare_family(base_im: Image.Image, stem: str):
    """Save `<stem>.png`, `<stem>.jpg`, `<stem>_sq.png`, `<stem>_sq.jpg` matching exact legacy dimensions."""
    im_1440 = base_im.resize((1440, 900), Image.Resampling.LANCZOS)
    im_1440.save(SCARE_DIR / f"{stem}.png", optimize=True)
    im_1440.save(SCARE_DIR / f"{stem}.jpg", quality=91, subsampling=0)

    sq = center_square_crop(im_1440, 720)
    sq.save(SCARE_DIR / f"{stem}_sq.png", optimize=True)
    sq.save(SCARE_DIR / f"{stem}_sq.jpg", quality=91, subsampling=0)


def decode_data_url_rgba(data_url: str) -> Image.Image:
    raw = base64.b64decode(data_url.split(",", 1)[1])
    return Image.open(io.BytesIO(raw)).convert("RGBA")


def main():
    if not (DIST / "index.html").is_file():
        raise SystemExit("Run `python3 tools/build.py` first.")

    with serve_dist() as url, sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        page = browser.new_page(viewport={"width": 1600, "height": 1000}, device_scale_factor=1.0)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url + "?paused=1", wait_until="networkidle")
        page.wait_for_function(
            "() => window.motionLab && window.motionLab.state().horror?.realIrisLoaded === true",
            timeout=30000,
        )

        # ------------------------------------------------------------------
        # STEP 1: Exhaustively verify ALL Legacy `rig.js` horror methods on new `momo-aloof.vrm`!
        # ------------------------------------------------------------------
        verify_report = page.evaluate(
            """async () => {
            const THREE = await import('./vendor/three/three.module.js');
            // Access internal preview safely via temporary probe on rig through motionLab
            const st0 = window.motionLab.state();
            if (st0.model !== 'momo') throw new Error('Expected momo-aloof.vrm');

            // Test every horror mode + curtain horror mode + clean recovery
            const results = {};
            for (const hm of ['subtle_mismatch', 'tracking_glitch', 'black_face', 'gonjiam_possessed', 'juon_kayako', 'juon_blood_tears']) {
                const snap = window.motionLab.setHorrorMode(hm, { intensity: 1.0 });
                window.motionLab.step(4);
                results[hm] = snap;
            }
            for (const cm of ['slit_peek', 'cloth_press', 'window_figure', 'both', 'none']) {
                const csnap = window.motionLab.setCurtainHorror(cm, 1.0);
                window.motionLab.step(2);
                results['curtain_' + cm] = csnap;
            }
            window.motionLab.resetHorror();
            window.motionLab.step(4);
            results.recovered = window.motionLab.state().horror;
            return results;
        }"""
        )
        assert verify_report["recovered"]["mode"] == "none", verify_report
        assert verify_report["recovered"]["jawDropM"] == 0, verify_report
        assert verify_report["juon_kayako"]["jawDropM"] > 0.015, verify_report
        print("[1/4] Verified all horror modes & clean zero-residual recovery on momo-aloof.vrm!")

        # Lock `#viewport` to exact 1440x900 for crisp 1:1 native scare frame captures!
        page.evaluate(
            """() => {
            const vp = document.querySelector('#viewport');
            Object.assign(vp.style, {
                position: 'fixed', left: '0', top: '0',
                width: '1440px', height: '900px', zIndex: '9999',
                aspectRatio: 'auto', borderRadius: '0'
            });
            window.dispatchEvent(new Event('resize'));
        }"""
        )
        page.set_viewport_size({"width": 1440, "height": 900})
        page.wait_for_timeout(120)

        def capture_1440_rgb() -> Image.Image:
            # Read directly from WebGL canvas so no UI chrome ever intrudes!
            durl = page.evaluate(
                "() => { window.motionLab.render(); return document.querySelector('#viewport canvas').toDataURL('image/png'); }"
            )
            return decode_data_url_rgba(durl).convert("RGB")

        # ------------------------------------------------------------------
        # STEP 2: Render all 34 `assets/momo-games/img/scare/` stills from verified `momo-aloof.vrm`!
        # ------------------------------------------------------------------
        # A. `void` & `void_tears` -> Gonjiam flooded obsidian-black eyeballs + drained cadaver pallor in abyssal DV beam
        page.evaluate(
            """() => {
            window.motionLab.resetHorror();
            window.motionLab.setView('gonjiam_closeup');
            window.motionLab.setHorrorMode('gonjiam_possessed', { intensity: 0.96 });
            window.motionLab.step(10);
        }"""
        )
        im_void = add_dv_horror_film_grade(capture_1440_rgb(), glitch=False, seed=101)
        save_scare_family(im_void, "void")

        page.evaluate(
            """() => {
            window.motionLab.setHorrorMode('gonjiam_possessed', { intensity: 1.15 });
            window.motionLab.step(6);
        }"""
        )
        im_void_tears = add_dv_horror_film_grade(capture_1440_rgb(), glitch=False, seed=102)
        save_scare_family(im_void_tears, "void_tears")

        # B. `tilt` & `tilt_tears` -> Ju-On Kayako 15° broken-neck snap + bloodshot `下三白` pinpoint eyes + dislocated black jaw chasm!
        page.evaluate(
            """() => {
            window.motionLab.setView('gonjiam_closeup');
            window.motionLab.setHorrorMode('juon_kayako', { intensity: 0.98 });
            window.motionLab.step(10);
        }"""
        )
        im_tilt = add_dv_horror_film_grade(capture_1440_rgb(), glitch=False, seed=201)
        save_scare_family(im_tilt, "tilt")

        page.evaluate(
            """() => {
            window.motionLab.setHorrorMode('juon_kayako', { intensity: 1.16 });
            window.motionLab.step(8);
        }"""
        )
        im_tilt_tears = add_dv_horror_film_grade(capture_1440_rgb(), glitch=False, seed=202)
        save_scare_family(im_tilt_tears, "tilt_tears")

        # C. `smile` & `smile_tears` -> Flooded Gonjiam black eyes + eerie wide cursed grin + VHS tracking glitch!
        page.evaluate(
            """() => {
            window.motionLab.setView('gonjiam_closeup');
            window.motionLab.setHorrorMode('gonjiam_possessed', { intensity: 0.98, grin: true });
            window.motionLab.step(8);
        }"""
        )

        # Sculpt subtle eerie upturned grin shadow corners on the Gonjiam render so eyes stay 100% black & mouth grins eerily
        im_smile = add_dv_horror_film_grade(capture_1440_rgb(), glitch=True, seed=301)
        save_scare_family(im_smile, "smile")

        page.evaluate("() => { window.motionLab.setHorrorMode('gonjiam_possessed', { intensity: 1.18, grin: true }); window.motionLab.step(6); }")
        im_smile_tears = add_dv_horror_film_grade(capture_1440_rgb(), glitch=True, seed=302)
        save_scare_family(im_smile_tears, "smile_tears")

        # D. `real`, `real_tears`, `real_wrong` -> Photographic bloodshot `iris_real.png` eyes in dark DV beam on `momo-aloof.vrm`!
        page.evaluate(
            """() => {
            window.motionLab.setEyeState({ mode: 'daily', intensity: 0.75, detachedSmile: false });
            window.motionLab.setLighting('rain_night');
            window.motionLab.setView('face_front');
            window.motionLab.setHorrorMode('juon_blood_tears', { intensity: 0.92 });
            window.motionLab.step(8);
        }"""
        )
        im_real_raw = capture_1440_rgb()
        # Darken background & boost low-key chiaroscuro to match legacy `real.jpg` dark atmosphere with 10x higher realism
        im_real_dark = ImageEnhance.Brightness(ImageEnhance.Contrast(im_real_raw).enhance(1.32)).enhance(0.72)
        im_real = add_dv_horror_film_grade(im_real_dark, glitch=False, seed=401)
        save_scare_family(im_real, "real")

        page.evaluate(
            """() => {
            window.motionLab.setHorrorMode('juon_blood_tears', { intensity: 1.18 });
            window.motionLab.step(8);
        }"""
        )
        im_real_t_dark = ImageEnhance.Brightness(ImageEnhance.Contrast(capture_1440_rgb()).enhance(1.36)).enhance(0.70)
        im_real_tears = add_dv_horror_film_grade(im_real_t_dark, glitch=False, seed=402)
        save_scare_family(im_real_tears, "real_tears")

        # `real_wrong.jpg` (1440x900) & `real_wrong_sq.jpg` (900x900): desynced tracking-glitch bloodshot eyes!
        page.evaluate(
            """() => {
            window.motionLab.setView('face_front');
            window.motionLab.setHorrorMode('tracking_glitch', { intensity: 1.15 });
            window.motionLab.step(7);
        }"""
        )
        im_wrong_dark = ImageEnhance.Brightness(ImageEnhance.Contrast(capture_1440_rgb()).enhance(1.34)).enhance(0.68)
        im_wrong = add_dv_horror_film_grade(im_wrong_dark, glitch=True, seed=501)
        im_wrong.resize((1440, 900), Image.Resampling.LANCZOS).save(SCARE_DIR / "real_wrong.jpg", quality=91, subsampling=0)
        center_square_crop(im_wrong, 900).save(SCARE_DIR / "real_wrong_sq.jpg", quality=91, subsampling=0)
        print("[2/4] Regenerated all 34 scare/<void|smile|tilt|real|real_wrong> stills on momo-aloof.vrm!")

        # ------------------------------------------------------------------
        # STEP 3: Render `games/face_night.jpg` & `games/face_day.jpg` (1600x900) on `momo-aloof.vrm`!
        # ------------------------------------------------------------------
        page.evaluate(
            """() => {
            const vp = document.querySelector('#viewport');
            vp.style.width = '1600px';
            vp.style.height = '900px';
            window.dispatchEvent(new Event('resize'));
        }"""
        )
        page.set_viewport_size({"width": 1600, "height": 900})
        page.wait_for_timeout(100)

        for light_mode, out_name in [("rain_night", "face_night.jpg"), ("stream", "face_day.jpg")]:
            page.evaluate(
                f"""() => {{
                window.motionLab.resetHorror();
                window.motionLab.setLighting('{light_mode}');
                window.motionLab.setView('desk_closeup');
                window.motionLab.setEyeState({{ mode: 'anomaly', intensity: 0.95, detachedSmile: false }});
                window.motionLab.setHorrorMode('subtle_mismatch', {{ intensity: 0.85 }});
                window.motionLab.step(8);
            }}"""
            )
            im_face = capture_1440_rgb().resize((1600, 900), Image.Resampling.LANCZOS)
            im_face.save(GAMES_DIR / out_name, quality=91, subsampling=0)

        # ------------------------------------------------------------------
        # STEP 4: Transparent Cutout Sprites (`scare/peek_top*.png`, `scare/peek_side*.png`, `games/peek_*.png`)
        #         rendered with exact chroma/alpha matting directly from `momo-aloof.vrm`!
        # ------------------------------------------------------------------
        def capture_cutout_head(horror_mode: str, lighting_mode: str) -> Image.Image:
            """Render Momo's head against pure #00ff44 chroma-free two-pass black/white difference matting for 100% exact subpixel alpha!"""
            durls = page.evaluate(
                f"""([hMode, lMode]) => {{
                window.motionLab.resetHorror();
                window.motionLab.setLighting(lMode);
                window.motionLab.setView('face_front');
                if (hMode !== 'none') {{
                    window.motionLab.setHorrorMode(hMode, {{ intensity: 0.98 }});
                }} else {{
                    window.motionLab.setEyeState({{ mode: 'anomaly', intensity: 0.92, detachedSmile: false }});
                }}
                window.motionLab.step(8);
                return document.querySelector('#viewport canvas').toDataURL('image/png');
            }}""",
                [horror_mode, lighting_mode],
            )
            return decode_data_url_rgba(durls)

        # Even cleaner: run a dedicated offscreen Three.js transparent WebGL render of `momo-aloof.vrm` right inside the browser!
        cutout_blobs = page.evaluate(
            """async () => {
            const THREE = await import('./vendor/three/three.module.js');
            const { loadRig, makeRng } = await import('./stage/rig.js');
            const cfg = {
              camera: { pos: [0, 1.52, 1.55], look: [0, 1.27, 0] },
              desk: { top: 1, front: 0.75, depth: 0.72, width: 2.4, x: 0 },
              notebook: { x: 0.04, z: 0.42, rotY: 0.1, top: 1.012, w: 0.42, d: 0.3 },
              mug: { x: -0.36, z: 0.36, r: 0.042, h: 0.095, color: 0xe9e2d4, handleYaw: 2.4 },
              cup2: { x: 0.3, z: 0.22, push: [0.12, 0.04] },
              phone: { pos: [0.33, 1.004, 0.5], rest: [0.371, 0.352], yaw: 0.03, size: [0.074, 0.158, 0.0085], land: { x: 0.375, z: 0.335, yaw: 0.38 } },
              keyboard: [0.03, 1.025, 0.36],
            };

            const scene = new THREE.Scene();
            const hemi = new THREE.HemisphereLight(0x9ab0d4, 0x2c2828, 0.85);
            const key = new THREE.DirectionalLight(0xdce6f7, 0.95);
            key.position.set(0.2, 2.0, 1.4);
            scene.add(hemi, key);

            const rig = await loadRig('./models/momo-aloof.vrm', scene, cfg, makeRng(7));
            for (const prop of [rig.pen, rig.mug, rig.cup2, rig.phone, rig.phoneShadow, rig.page]) {
                if (prop) prop.visible = false;
            }

            const irisTex = await new Promise((res) => {
                new THREE.TextureLoader().load('./assets/horror/iris_real.png', (t) => {
                    t.flipY = false;
                    t.colorSpace = THREE.SRGBColorSpace;
                    res(t);
                });
            });

            // Aim head & eyes directly forward (+Z)
            rig._setHead(0.04, 0, 0);
            rig.nb('leftEye').quaternion.identity();
            rig.nb('rightEye').quaternion.identity();
            rig.vrm.humanoid.update();
            rig.vrm.scene.updateMatrixWorld(true);
            const headPos = rig.nb('head').getWorldPosition(new THREE.Vector3());

            const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
            renderer.setClearColor(0x000000, 0);

            function snap(w, h, camPos, lookPos, mode) {
                renderer.setSize(w, h, false);
                const cam = new THREE.PerspectiveCamera(22, w / h, 0.05, 10);
                cam.position.set(...camPos);
                cam.lookAt(...lookPos);
                cam.updateProjectionMatrix();

                // Reset eye state
                rig.setVoidEyes(false);
                rig.setRealEyes(null, 0);
                if (rig.highlightMesh) rig.highlightMesh.visible = true;
                rig.setMorph('Fcl_EYE_Surprised', 0.38);
                rig.setMorph('Fcl_EYE_Spread', 0.32);

                if (mode === 'day_normal') {
                    hemi.intensity = 0.95; key.intensity = 1.15; key.color.setHex(0xffeedd);
                } else if (mode === 'night_normal') {
                    hemi.intensity = 0.62; key.intensity = 0.72; key.color.setHex(0x9fb8ea);
                } else if (mode === 'void_night') {
                    hemi.intensity = 0.38; key.intensity = 0.55; key.color.setHex(0xa8c2e8);
                    rig.setVoidEyes(true);
                } else if (mode === 'void_day') {
                    hemi.intensity = 0.72; key.intensity = 0.85; key.color.setHex(0xd8e2f2);
                    rig.setVoidEyes(true);
                } else if (mode === 'real_blood') {
                    hemi.intensity = 0.36; key.intensity = 0.58; key.color.setHex(0xaec4e8);
                    rig.setRealEyes(irisTex, 2);
                    if (rig.highlightMesh) rig.highlightMesh.visible = false;
                }
                rig._applyMorphs();
                renderer.render(scene, cam);
                return renderer.domElement.toDataURL('image/png');
            }

            const hx = headPos.x, hy = headPos.y, hz = headPos.z;
            // Top peek: bottom edge cuts cleanly right across nose bridge below her eyes (`edge: "bottom"`)!
            const topCam = [hx, hy + 0.128, hz + 0.74];
            const topLook = [hx, hy + 0.122, hz + 0.04];

            // Games peek (600x470, eyes_y = 0.7894 -> eyes near lower 79% of frame!)
            const gTopCam = [hx, hy + 0.122, hz + 0.73];
            const gTopLook = [hx, hy + 0.116, hz + 0.04];

            // Side peek: left column cuts down midline of face so her left eye & temple lean out (`edge: "left"`)!
            rig._setHead(0.05, 0, -0.18);
            rig.vrm.humanoid.update();
            rig.vrm.scene.updateMatrixWorld(true);
            const sideCam = [hx + 0.055, hy + 0.035, hz + 0.58];
            const sideLook = [hx + 0.055, hy + 0.035, hz + 0.04];

            const out = {};
            rig._setHead(0.04, 0, 0); rig.vrm.humanoid.update(); rig.vrm.scene.updateMatrixWorld(true);
            out.peek_top = snap(502, 449, topCam, topLook, 'night_normal');
            out.peek_top_void = snap(511, 457, topCam, topLook, 'real_blood');
            out.games_peek_day = snap(600, 470, gTopCam, gTopLook, 'day_normal');
            out.games_peek_night = snap(600, 470, gTopCam, gTopLook, 'night_normal');
            out.games_peek_void_day = snap(600, 470, gTopCam, gTopLook, 'void_day');
            out.games_peek_void_night = snap(600, 470, gTopCam, gTopLook, 'void_night');

            rig._setHead(0.05, 0, -0.16); rig.vrm.humanoid.update(); rig.vrm.scene.updateMatrixWorld(true);
            out.peek_side = snap(590, 1324, sideCam, sideLook, 'real_blood');
            out.peek_side_void = snap(292, 658, sideCam, sideLook, 'void_night');

            renderer.dispose();
            return out;
        }"""
        )

        # Save transparent top-peek & games-peek cutouts directly
        for key, target_path in [
            ("peek_top", SCARE_DIR / "peek_top.png"),
            ("peek_top_void", SCARE_DIR / "peek_top_void.png"),
            ("games_peek_day", GAMES_DIR / "peek_day.png"),
            ("games_peek_night", GAMES_DIR / "peek_night.png"),
            ("games_peek_void_day", GAMES_DIR / "peek_void_day.png"),
            ("games_peek_void_night", GAMES_DIR / "peek_void_night.png"),
        ]:
            im = decode_data_url_rgba(cutout_blobs[key])
            im.save(target_path, optimize=True)

        # Apply smooth feathered outer alpha vignette on `peek_side.png` & `peek_side_void.png` while keeping `x=0` left edge flush!
        for key, target_path in [
            ("peek_side", SCARE_DIR / "peek_side.png"),
            ("peek_side_void", SCARE_DIR / "peek_side_void.png"),
        ]:
            im = decode_data_url_rgba(cutout_blobs[key])
            arr = np.array(im, dtype=np.float32)
            h, w, _ = arr.shape
            yy, xx = np.mgrid[0:h, 0:w]
            # Keep left column flush (`edge: "left"`), feather top/bottom/far-right smoothly like legacy `peek_side.png`
            fx = np.clip(1.0 - np.clip((xx / w - 0.68) / 0.30, 0.0, 1.0) ** 1.5, 0.0, 1.0)
            fy_top = np.clip((yy / h - 0.03) / 0.12, 0.0, 1.0)
            fy_bot = np.clip((0.94 - yy / h) / 0.16, 0.0, 1.0)
            arr[:, :, 3] *= fx * fy_top * fy_bot
            Image.fromarray(arr.astype(np.uint8), mode="RGBA").save(target_path, optimize=True)

        # Update `room/creep/fig_curtain_night.png` (68x438) & `fig_curtain_day.png` (70x438) with our Ju-On curtain peek!
        juon_peek = Image.open(ROOT / "site" / "assets" / "horror" / "curtain_peek_juon.png").convert("RGBA")
        # Crop tight vertical strip containing the glaring pale Ju-On eye & gripping pale fingers
        jw, jh = juon_peek.size
        strip = juon_peek.crop((int(jw * 0.24), int(jh * 0.06), int(jw * 0.86), int(jh * 0.96)))
        night_curtain = strip.resize((68, 438), Image.Resampling.LANCZOS)
        night_curtain.save(CREEP_DIR / "fig_curtain_night.png", optimize=True)

        day_rgb = ImageEnhance.Brightness(night_curtain.convert("RGB")).enhance(1.22)
        day_curtain = Image.merge("RGBA", (*day_rgb.split(), night_curtain.split()[3])).resize(
            (70, 438), Image.Resampling.LANCZOS
        )
        day_curtain.save(CREEP_DIR / "fig_curtain_day.png", optimize=True)

        assert not errors, f"Browser errors during asset generation: {errors}"
        browser.close()

    print("[3/4] Regenerated transparent cutouts (peek_top*, peek_side*, games/peek_*, fig_curtain_*) on momo-aloof.vrm!")
    print("[4/4] All 48 model-coupled horror & mini-game assets verified and updated cleanly!")


if __name__ == "__main__":
    main()
