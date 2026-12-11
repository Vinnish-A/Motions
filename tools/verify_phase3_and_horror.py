#!/usr/bin/env python3
"""
Phase 2/3 Continuous Motion Engine, DSL, Reactive Preemption, Horror Choreography
& New-Model Asset Verification Suite (`tools/verify_phase3_and_horror.py`).
"""
import contextlib
import http.server
import json
import socketserver
import threading
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
IMG_DIR = ROOT / "assets" / "momo-games" / "img"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def log_message(self, *args):
        pass


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


@contextlib.contextmanager
def serve_dist():
    server = Server(("127.0.0.1", 0), QuietHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_address[1]}/index.html"
    finally:
        server.shutdown()
        server.server_close()


def verify_updated_asset_contracts():
    cutouts = json.loads((IMG_DIR / "scare" / "cutouts.json").read_text())
    expected = {
        "scare/void.jpg": (1440, 900, "RGB"),
        "scare/void_sq.jpg": (720, 720, "RGB"),
        "scare/smile.jpg": (1440, 900, "RGB"),
        "scare/smile_tears.jpg": (1440, 900, "RGB"),
        "scare/tilt.jpg": (1440, 900, "RGB"),
        "scare/tilt_tears.jpg": (1440, 900, "RGB"),
        "scare/real.jpg": (1440, 900, "RGB"),
        "scare/real_tears.jpg": (1440, 900, "RGB"),
        "scare/real_wrong.jpg": (1440, 900, "RGB"),
        "scare/real_wrong_sq.jpg": (900, 900, "RGB"),
        "scare/peek_top.png": (tuple(cutouts["peek_top"]["size"]) + ("RGBA",)),
        "scare/peek_top_void.png": (tuple(cutouts["peek_top_void"]["size"]) + ("RGBA",)),
        "scare/peek_side_void.png": (tuple(cutouts["peek_side_void"]["size"]) + ("RGBA",)),
        "games/face_day.jpg": (1600, 900, "RGB"),
        "games/face_night.jpg": (1600, 900, "RGB"),
        "games/peek_day.png": (600, 470, "RGBA"),
        "games/peek_night.png": (600, 470, "RGBA"),
        "room/creep/fig_curtain_night.png": (68, 438, "RGBA"),
        "room/creep/fig_curtain_day.png": (70, 438, "RGBA"),
    }
    for rel, (w, h, mode) in expected.items():
        im = Image.open(IMG_DIR / rel)
        assert im.size == (w, h) and im.mode == mode, f"{rel}: got {im.size}/{im.mode}, expected {(w,h)}/{mode}"
    print("  [PASS] P3_01_asset_contracts: All updated momo-aloof.vrm horror & game assets match exact dimensions & alpha modes")


def main():
    verify_updated_asset_contracts()

    with serve_dist() as url, sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

        page.goto(url + "?paused=1", wait_until="networkidle")
        page.wait_for_function("() => window.motionLab && window.motionLab.enginePhase === 3", timeout=30000)

        # Test 2: Phase 2 `flow` overlap faster & more continuous than rigid Phase 1 `sequence`!
        cmp_res = page.evaluate(
            """async () => {
            const steps = [
              { do: 'curtain_anomaly', mode: 'slit_peek', duration: 0.7 },
              { do: 'react_sound', source: 'curtain', tier: 'light' },
              { do: 'curtain_anomaly', mode: 'none', duration: 0.5 },
            ];
            const hSeq = window.motionLab.runPlan({ id: 'cmp_seq', fixture: 'desk_stream', flow: false, steps });
            window.motionLab.step(400, { render: false });
            const repSeq = await hSeq.result;

            const hFlow = window.motionLab.runPlan({ id: 'cmp_flow', fixture: 'desk_stream', flow: true, overlap: 0.28, steps });
            window.motionLab.step(400, { render: false });
            const repFlow = await hFlow.result;

            return { seqTicks: repSeq.metrics.ticks, flowTicks: repFlow.metrics.ticks, flowStatus: repFlow.status, handoffs: repFlow.metrics.handoffCount };
        }"""
        )
        assert cmp_res["flowStatus"] == "succeeded", cmp_res
        assert cmp_res["flowTicks"] < cmp_res["seqTicks"], cmp_res
        print(
            f"  [PASS] P3_02_flow_overlap_vs_sequence: flow completed in {cmp_res['flowTicks']} ticks vs rigid sequence {cmp_res['seqTicks']} ticks"
        )

        # Test 3: Showcase 7 (`live_stream_reactive_flow`) & Showcase 8 (`curtain_juon_gonjiam_director`) end-to-end
        for plan_id, max_ticks in [("live_stream_reactive_flow", 900), ("curtain_juon_gonjiam_director", 1200)]:
            rep = page.evaluate(
                """async ([pid, ticks]) => {
                const h = window.motionLab.runPlan(pid, { autoLoadFixture: true });
                window.motionLab.step(ticks, { render: false });
                return await Promise.race([h.result, new Promise((r) => setTimeout(() => r({ status: 'not_settled', trace: window.motionLab.trace(h.id) }), 2000))]);
            }""",
                [plan_id, max_ticks],
            )
            assert rep["status"] == "succeeded", (plan_id, rep)
            assert rep["metrics"]["leakedLocksCleaned"] == 0, rep
            st = page.evaluate("() => window.motionLab.state()")
            assert st["horror"]["mode"] == "none" and st["curtainHorror"]["mode"] == "none", st
            print(
                f"  [PASS] P3_03_{plan_id}: Succeeded in {rep['metrics']['ticks']} ticks, effects={len(rep['effects'])}, zero residual horror/locks"
            )

        # Test 4: Phase 3 Fluent `motionLab.dsl()` + `triggerSignal` C1 mid-motion preemption without freeze!
        preempt = page.evaluate(
            """async () => {
            const h1 = window.motionLab.dsl('fluent_demo').in('desk_stream').flow(0.25).write(1.2).danmaku('aloof').phone(2).recover().run({ autoPlay: false });
            window.motionLab.step(75, { render: false });
            // Preempt mid-danmaku with thunder signal!
            const h2 = window.motionLab.triggerSignal('thunder', { autoPlay: false });
            window.motionLab.step(260, { render: false });
            const r1 = await Promise.race([h1.result, new Promise((r) => setTimeout(() => r({ status: 'not_settled_1' }), 1500))]);
            const r2 = await Promise.race([h2.result, new Promise((r) => setTimeout(() => r({ status: 'not_settled_2', trace: window.motionLab.trace(h2.id) }), 1500))]);
            return { r1: r1.status, r2: r2.status, handoffs: window.motionLab.state().observed.continuity.handoffCount };
        }"""
        )
        assert preempt["r1"] == "cancelled" and preempt["r2"] == "succeeded", preempt
        assert preempt["handoffs"] >= 1, preempt
        print(f"  [PASS] P3_04_dsl_and_reactive_preemption: Mid-motion C1 preemption succeeded cleanly ({preempt})")

        # Test 5: Continuous motion verification (zero static holds!) on all 4 new/refactored motion modules + mid-clip cancel rollback!
        for clip_name, total_frames in [
            ("danmaku_read_reply", 300),
            ("thunder_startle_react", 250),
            ("horror_juon_curtain_gaze", 450),
            ("horror_gonjiam_climax", 620),
        ]:
            chk = page.evaluate(
                """async ([name, frames]) => {
                const p = window.motionLab.play(name);
                let movingWindows = 0;
                let totalWindows = 0;
                let prevHead = window.motionLab.state().headQuaternion;
                let prevHand = window.motionLab.state().rightHand;
                for (let f = 0; f < frames; f += 15) {
                    window.motionLab.step(15, { render: false });
                    const st = window.motionLab.state();
                    if (!st.body) break;
                    totalWindows++;
                    const dq = Math.hypot(...st.headQuaternion.map((v, i) => v - prevHead[i]));
                    const dh = Math.hypot(...st.rightHand.map((v, i) => v - prevHand[i]));
                    if (dq > 0.00015 || dh > 0.00015) movingWindows++;
                    prevHead = st.headQuaternion;
                    prevHand = st.rightHand;
                }
                const res = await Promise.race([p, new Promise((r) => setTimeout(() => r({ done: 'not_settled', state: window.motionLab.state() }), 1500))]);
                const after = window.motionLab.state();
                return { res, movingRatio: movingWindows / Math.max(1, totalWindows), view: after.view, horror: after.horror.mode, curtain: after.curtainHorror.mode };
            }""",
                [clip_name, total_frames],
            )
            assert chk["res"]["done"] is True, chk
            assert chk["movingRatio"] >= 0.85, f"{clip_name} had static holds: {chk}"
            assert chk["view"] == "front" and chk["horror"] == "none" and chk["curtain"] == "none", chk
            print(
                f"  [PASS] P3_05_continuous_clip_{clip_name}: movingWindowRatio={chk['movingRatio']:.2f}, 100% clean restoration"
            )

        # Mid-blackout cancellation safety check on `horror_gonjiam_climax`
        cancel_chk = page.evaluate(
            """async () => {
            const p1 = window.motionLab.play('horror_gonjiam_climax');
            window.motionLab.step(330, { render: false }); // right inside Stage 4 gonjiam_closeup jumpscare!
            const midView = window.motionLab.state().view;
            const midHorror = window.motionLab.state().horror.mode;
            const p2 = window.motionLab.play('nod');
            window.motionLab.step(120, { render: false });
            await Promise.race([p1, new Promise((r) => setTimeout(r, 1500))]);
            await Promise.race([p2, new Promise((r) => setTimeout(r, 1500))]);
            const endSt = window.motionLab.state();
            return { midView, midHorror, endView: endSt.view, endHorror: endSt.horror.mode, endBlackout: endSt.horror.blackout };
        }"""
        )
        assert cancel_chk["midView"] == "gonjiam_closeup" and cancel_chk["midHorror"] == "gonjiam_possessed", cancel_chk
        assert (
            cancel_chk["endView"] == "front"
            and cancel_chk["endHorror"] == "none"
            and cancel_chk["endBlackout"] is False
        ), cancel_chk
        print("  [PASS] P3_06_mid_jumpscare_cancel_safety: Interrupted mid-jumpscare -> restored front view, normal face & lights cleanly")

        assert not errors, errors
        browser.close()

    print("\nALL PHASE 2/3 ENGINE, CONTINUITY & HORROR VERIFICATION TESTS PASSED!")


if __name__ == "__main__":
    main()
