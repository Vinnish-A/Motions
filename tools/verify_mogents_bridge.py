#!/usr/bin/env python3
"""
End-to-End Chromium WebGL Verification for `site/orchestration/mogents-bridge.js`
(`tools/verify_mogents_bridge.py`).

Exercises:
1. Full Mogents `/api/mogents/turn` payload ingestion (`motions_v2_plan` translation + deterministic `delay_sec` effector scheduling).
2. All 10 embodied 3D room & Momo-body literalized-omen effectors + clean `resetMogentsOmens()` restoration.
"""
from __future__ import annotations

import contextlib
import http.server
from pathlib import Path
import socketserver
import threading

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def log_message(self, *args):
        pass


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


@contextlib.contextmanager
def serve_dist():
    if not (DIST / "index.html").is_file():
        raise SystemExit("Run python3 tools/build.py first.")
    server = Server(("127.0.0.1", 0), QuietHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_address[1]}/index.html"
    finally:
        server.shutdown()
        server.server_close()


def main() -> None:
    with serve_dist() as url, sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

        page.goto(url + "?paused=1", wait_until="networkidle")
        page.wait_for_function("() => window.motionLab && Array.isArray(window.motionLab.capabilities().mogentsEffectors)", timeout=30000)

        caps = page.evaluate("() => window.motionLab.capabilities().mogentsEffectors")
        assert len(caps) >= 10, caps
        print(f"  [PASS] MB_01_capabilities: {len(caps)} Mogents 3D effectors registered")

        # 1. Apply a full Mogents turn payload with delayed effectors
        turn_res = page.evaluate(
            """() => {
            const payload = {
              ok: true,
              motions_v2_plan: {
                version: 2,
                fixture: 'desk_stream',
                flow: true,
                overlap: 0.22,
                eye_state: 'gaze',
                face: { preset: 'soft_smile', weight: 0.35 },
                desync_pause_ms: 450,
                steps: [
                  'horror_state(freeze_pen, 0.45)',
                  'react_danmaku(calm)',
                  'play_clip(sip_cocoa)',
                  'resume_activity',
                  'write(0.6)',
                ],
              },
              scheduled_effectors: [
                { effector_id: 'cocoa_steam_stop', layer: 'room_3d', delay_sec: 1.0, sound_id: 'none' },
                { effector_id: 'lamp_tungsten_red', layer: 'room_3d', delay_sec: 2.0, sound_id: 'hum_elec' },
              ],
            };
            const applied = window.motionLab.applyMogentsTurn(payload);
            const t0 = window.motionLab.mogentsState();
            // Step 65 frames (~1.08s) -> cocoa_steam_stop fires, lamp_tungsten_red still pending!
            window.motionLab.step(65, { render: false });
            const t1 = window.motionLab.mogentsState();
            // Step another 65 frames (~2.16s total) -> lamp_tungsten_red fires!
            window.motionLab.step(65, { render: false });
            const t2 = window.motionLab.mogentsState();
            return { applied, t0, t1, t2 };
        }"""
        )
        assert turn_res["applied"]["planValid"] is True, turn_res
        assert turn_res["t0"]["pendingCount"] == 2, turn_res["t0"]
        assert turn_res["t1"]["roomOmens"]["cocoaSteamActive"] is False, turn_res["t1"]
        assert turn_res["t1"]["roomOmens"]["lampMode"] == "normal", turn_res["t1"]
        assert turn_res["t2"]["roomOmens"]["lampMode"] == "tungsten_red", turn_res["t2"]
        print("  [PASS] MB_02_turn_plan_and_delayed_schedule: Mogents v2 plan validated & delayed effectors fired on exact sim clock")

        # 2. Exercise all 10 embodied 3D room & Momo-body effectors + clean reset
        eff_audit = page.evaluate(
            """() => {
            window.motionLab.resetMogentsOmens();
            const checks = {};

            window.motionLab.triggerMogentsEffector('lamp_cold_out');
            checks.lamp_cold_out = window.motionLab.mogentsState().roomOmens.lampMode;

            window.motionLab.triggerMogentsEffector('lamp_tungsten_red');
            checks.lamp_tungsten_red = window.motionLab.mogentsState().roomOmens.lampMode;

            window.motionLab.triggerMogentsEffector('curtain_cloth_press');
            checks.curtain_cloth_press = window.motionLab.state().curtainHorror.mode;

            window.motionLab.triggerMogentsEffector('curtain_peek_hand');
            checks.curtain_peek_hand = window.motionLab.state().curtainHorror.mode;

            window.motionLab.triggerMogentsEffector('monitor_flash_text', { text: '今天肯德基疯狂星期四' });
            checks.monitor_flash_text = window.motionLab.mogentsState().roomOmens.monitorMode;

            window.motionLab.triggerMogentsEffector('mic_ghost_meter');
            checks.mic_ghost_meter = window.motionLab.mogentsState().roomOmens.micGhostActive;

            window.motionLab.triggerMogentsEffector('cocoa_steam_stop');
            checks.cocoa_steam_stop = window.motionLab.mogentsState().roomOmens.cocoaSteamActive;

            window.motionLab.triggerMogentsEffector('momo_smile_eye_desync');
            checks.momo_smile_eye_desync = {
              eye: window.motionLab.state().eye.mode,
              detached: window.motionLab.state().eye.detachedSmile,
              horror: window.motionLab.state().horror.mode,
            };

            window.motionLab.triggerMogentsEffector('momo_pen_hard_freeze');
            checks.momo_pen_hard_freeze = window.motionLab.mogentsState().penFreezeActive;

            window.motionLab.triggerMogentsEffector('momo_face_scan_tear');
            checks.momo_face_scan_tear = window.motionLab.state().horror.mode;

            const afterReset = window.motionLab.resetMogentsOmens();
            const stReset = window.motionLab.state();
            return { checks, afterReset, horrorAfter: stReset.horror.mode, curtainAfter: stReset.curtainHorror.mode };
        }"""
        )
        c = eff_audit["checks"]
        assert c["lamp_cold_out"] == "cold_out", c
        assert c["lamp_tungsten_red"] == "tungsten_red", c
        assert c["curtain_cloth_press"] == "cloth_press", c
        assert c["curtain_peek_hand"] == "slit_peek", c
        assert c["monitor_flash_text"] == "flash_text", c
        assert c["mic_ghost_meter"] is True, c
        assert c["cocoa_steam_stop"] is False, c
        assert c["momo_smile_eye_desync"] == {"eye": "anomaly", "detached": True, "horror": "subtle_mismatch"}, c
        assert c["momo_pen_hard_freeze"] is True, c
        assert c["momo_face_scan_tear"] == "tracking_glitch", c

        ar = eff_audit["afterReset"]["roomOmens"]
        assert ar["lampMode"] == "normal" and ar["monitorMode"] == "normal" and ar["micGhostActive"] is False and ar["cocoaSteamActive"] is True, ar
        assert eff_audit["horrorAfter"] == "none" and eff_audit["curtainAfter"] == "none", eff_audit
        print("  [PASS] MB_03_all_10_embodied_effectors_and_reset: All 10 3D room & body omens actuated and restored cleanly")

        # 3. Verify 60Hz Proprioception, mid-action preemption capture, skip_monitor_learn habituation, & dynamics modulation
        prop_audit = page.evaluate(
            """() => {
            window.motionLab.resetMogentsOmens();

            // Turn 1: First M04 request (learn_first=true -> includes watch_monitor_learn)
            const t1 = window.motionLab.applyMogentsTurn({
              motions_v2_plan: {
                version: 2,
                fixture: 'desk_stream',
                eye_state: 'daily',
                requested_action: { code: 'M04', id: 'm04_flower_hands', variant: 'normal' },
              },
            });
            const trace1Skills = window.motionLab.trace().nodes.map((n) => n.skillId).filter(Boolean);
            window.motionLab.step(20, { render: false });

            // Preempt Turn 1 mid-way with Turn 2: Repeat M04 with skip_monitor_learn=true, dynamics={speed:1.28, intensity:0.82}, exclude_idle_groups=['drink']
            const t2 = window.motionLab.applyMogentsTurn({
              motions_v2_plan: {
                version: 2,
                fixture: 'desk_stream',
                eye_state: 'gaze',
                skip_monitor_learn: true,
                exclude_idle_groups: ['drink'],
                dynamics: { speed: 1.28, intensity: 0.82 },
                trigger_signal: { signal: 'repeat_action_habituated' },
                requested_action: { code: 'M04', id: 'm04_flower_hands', variant: 'normal', skip_monitor_learn: true },
              },
              scheduled_effectors: [{ effector_id: 'cocoa_steam_stop', layer: 'room_3d', delay_sec: 0 }],
            });
            const trace2Skills = window.motionLab.trace().nodes.map((n) => n.skillId).filter(Boolean);
            window.motionLab.step(10, { render: false });
            const prop = window.motionLab.mogentsProprioception();
            const dyn = window.motionLab.state().observed.dynamics;
            return { t1Valid: t1.planValid, t2Valid: t2.planValid, trace1Skills, trace2Skills, prop, dyn };
        }"""
        )
        assert prop_audit["t1Valid"] is True and prop_audit["t2Valid"] is True, prop_audit
        assert "watch_monitor_learn" in prop_audit["trace1Skills"], prop_audit["trace1Skills"]
        assert "watch_monitor_learn" not in prop_audit["trace2Skills"], prop_audit["trace2Skills"]
        pr = prop_audit["prop"]
        assert pr["interrupted_clip"] is not None, pr
        assert pr["cocoa_cold"] is True, pr
        assert "drink" in pr["suppressed_idle_groups"], pr
        assert pr["performed_actions_count"].get("M04") == 2, pr
        assert abs(prop_audit["dyn"]["speed"] - 1.28) < 1e-3, prop_audit["dyn"]
        print("  [PASS] MB_04_proprioception_and_habituation_modulation: 60Hz proprioception, mid-clip preemption, skip-learn habituation & dynamics verified")

        assert not errors, errors
        browser.close()

    print("\nMOGENTS <-> MOTIONS EMBODIED EFFECTOR BRIDGE VERIFICATION PASSED!")


if __name__ == "__main__":
    main()
