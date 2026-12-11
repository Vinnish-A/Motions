#!/usr/bin/env python3
"""
Automated verification & visual-gate regression suite for Momo's incremental VRM refinement
(`site/models/momo-aloof.vrm`), three-state eye controller (`site/eye-state.js`), and unified studio.
"""

from __future__ import annotations

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import struct
from threading import Thread

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"


def verify_static_vrm_contracts() -> None:
    baseline = ROOT / "site" / "models" / "placeholder.vrm"
    candidate = ROOT / "site" / "models" / "momo-aloof.vrm"
    assert baseline.is_file(), "Baseline placeholder.vrm missing"
    assert candidate.is_file(), "Refined momo-aloof.vrm missing"
    assert baseline.stat().st_size == 10_776_032, "Baseline placeholder.vrm must remain 100% unmodified"

    raw = candidate.read_bytes()
    magic, version, length = struct.unpack_from("<4sII", raw, 0)
    assert (magic, version, length) == (b"glTF", 2, len(raw)), "Invalid GLB 2.0 header on momo-aloof.vrm"
    j_len, _ = struct.unpack_from("<II", raw, 12)
    gltf = json.loads(raw[20 : 20 + j_len].decode("utf-8"))

    assert "VRMC_vrm" in gltf.get("extensions", {}), "Missing VRMC_vrm 1.0 extension"
    target_names = gltf["meshes"][1]["extras"]["targetNames"]
    assert len(target_names) == 66, f"Expected 66 morph targets, got {len(target_names)}"
    for req in (
        "Face_Blendshape.Fcl_EYE_Close",
        "Face_Blendshape.Momo_EYELID_Aloof_L",
        "Face_Blendshape.Momo_EYELID_Aloof_R",
        "Face_Blendshape.Momo_LOWERLID_Tight_L",
        "Face_Blendshape.Momo_LOWERLID_Tight_R",
        "Face_Blendshape.Momo_MTH_DetachedSmile_L",
        "Face_Blendshape.Momo_MTH_DetachedSmile_R",
    ):
        assert req in target_names, f"Missing morph target: {req}"

    hl_mat = next(m for m in gltf["materials"] if m["name"] == "EyeHighlight_00_EYE")
    assert hl_mat.get("alphaMode") == "BLEND", "EyeHighlight should use soft-alpha BLEND"

    mat_names = {m["name"] for m in gltf["materials"]}
    assert "HairPin_00_ACC" in mat_names, "Missing 3D temple hairpin material HairPin_00_ACC"
    assert "Tops_02_BUTTONS" in mat_names, "Missing 3D placket buttons material Tops_02_BUTTONS"
    assert len(gltf["meshes"][2]["primitives"]) == 2, "Hair mesh should include 3D hairpin primitive"
    assert len(gltf["meshes"][0]["primitives"]) == 6, "Body mesh should include 3D buttons primitive"
    tops_mat = next(m for m in gltf["materials"] if m["name"] == "Tops_01_CLOTH")
    assert "normalTexture" in tops_mat, "Tops_01_CLOTH must carry tangent-space normalTexture for fabric weight"
    print(f"[OK] Static VRM 1.0 contract verified ({len(raw):,} bytes, 66 morphs, 3D hairpin + buttons + cloth normals).")


def verify_browser_runtime() -> None:
    if not (DIST / "index.html").is_file():
        raise SystemExit("Run python3 tools/build.py first.")

    class QuietHandler(SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=DIST)) as server:
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(
                    args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
                )
                page = browser.new_page(viewport={"width": 1280, "height": 900})
                errors: list[str] = []
                page.on("pageerror", lambda err: errors.append(str(err)))
                page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)

                # 1. Default route loads approved refined Momo model; hot-swap to baseline and back works cleanly
                page.goto(f"http://127.0.0.1:{server.server_port}/?paused=1")
                page.wait_for_function("Boolean(window.motionLab)")
                st0 = page.evaluate("motionLab.state()")
                assert st0["model"] == "momo", f"Default model should be approved momo, got {st0['model']}"
                assert st0["eye"]["hasCustomMorphs"] is True

                swapped_base = page.evaluate("motionLab.setModel('baseline')")
                assert swapped_base == "baseline"
                assert page.evaluate("motionLab.state().eye.hasCustomMorphs") is False

                swapped_momo = page.evaluate("motionLab.setModel('momo')")
                assert swapped_momo == "momo"
                assert page.evaluate("motionLab.state().eye.hasCustomMorphs") is True

                for v in (
                    "front", "desk_closeup", "face_front", "three_quarter", "profile",
                    "desk", "full_body", "room", "court", "side", "top", "front",
                ):
                    assert page.evaluate(f"motionLab.setView('{v}')") == v
                for light in ("stream", "rain_night", "stream"):
                    assert page.evaluate(f"motionLab.setLighting('{light}')") == light

                # 2. Verify progressive three eye states & zero-residual recovery
                gaze_state = page.evaluate("""() => {
                  motionLab.setEyeState({ mode: 'gaze', intensity: 0.85, detachedSmile: true });
                  motionLab.step(75);
                  return motionLab.state().eye;
                }""")
                assert gaze_state["weights"]["gaze"] > 0.90, gaze_state
                assert gaze_state["weights"]["smile"] > 0.90, gaze_state
                assert 0.70 < gaze_state["highlightOpacity"] < 0.92, gaze_state

                anom_state = page.evaluate("""() => {
                  motionLab.setEyeState({ mode: 'anomaly', intensity: 0.92, detachedSmile: false });
                  motionLab.step(80);
                  const st = motionLab.state();
                  return { eye: st.eye, lQ: st.leftEyeQuaternion, rQ: st.rightEyeQuaternion };
                }""")
                assert anom_state["eye"]["weights"]["anomaly"] > 0.92, anom_state
                assert anom_state["eye"]["eyeLagS"] > 0.10, anom_state
                assert anom_state["eye"]["highlightOpacity"] < 0.45, anom_state
                q_diff = sum(abs(a - b) for a, b in zip(anom_state["lQ"], anom_state["rQ"]))
                assert 0.003 < q_diff < 0.08, f"Expected subtle L/R eye desync, got {q_diff}"

                rec_state = page.evaluate("""() => {
                  motionLab.setEyeState({ mode: 'daily', intensity: 0.75, detachedSmile: false });
                  motionLab.step(120);
                  const st = motionLab.state();
                  return { eye: st.eye, lQ: st.leftEyeQuaternion, rQ: st.rightEyeQuaternion };
                }""")
                assert rec_state["eye"]["weights"]["daily"] > 0.99, rec_state
                assert rec_state["eye"]["weights"]["anomaly"] < 0.01, rec_state
                assert rec_state["eye"]["eyeLagS"] == 0, rec_state
                assert rec_state["eye"]["highlightOpacity"] > 0.98, rec_state
                q_diff_rec = sum(abs(a - b) for a, b in zip(rec_state["lQ"], rec_state["rQ"]))
                assert q_diff_rec < 1e-4, f"Expected L/R eyes re-synchronized after recovery, got {q_diff_rec}"

                # 3. Verify live-stream motions (including tease_tip_pen_holder) execute cleanly on momo-aloof.vrm
                for clip, frames in [
                    ("write_listen_briefly", 320),
                    ("tease_tip_pen_holder", 340),
                    ("wave_small", 240),
                    ("page_turn", 260),
                    ("look_window", 360),
                    ("volume_reach", 540),
                ]:
                    res = page.evaluate(
                        """async ([clip, frames]) => {
                            const p = motionLab.play(clip);
                            motionLab.step(frames);
                            return await Promise.race([
                              p,
                              new Promise((r) => setTimeout(() => r({ timeout: clip }), 2500)),
                            ]);
                        }""",
                        [clip, frames],
                    )
                    assert res == {"name": clip, "done": True}, f"Motion {clip} failed on momo-aloof.vrm: {res}"

                # 4. Narrow 390x844 mobile viewport check
                page.set_viewport_size({"width": 390, "height": 844})
                assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
                assert not errors, f"Browser runtime errors detected: {errors}"
                browser.close()
        finally:
            server.shutdown()
            worker.join()

    print("[OK] Chromium WebGL runtime, A/B hot-swap, 11 views, 3-state eye progression & motion suite passed.")


if __name__ == "__main__":
    verify_static_vrm_contracts()
    verify_browser_runtime()
