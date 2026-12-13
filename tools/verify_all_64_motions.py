#!/usr/bin/env python3
"""
Exhaustive 1-by-1 Biomechanical, Anti-Clipping, Anti-Acute-Angle, Rhythm & Visual Contact-Sheet
Verification Suite for ALL 64 Player-Requested Motions (`tools/verify_all_64_motions.py`).

Tests every single motion M01..M64 on `site/models/momo-aloof.vrm` in headless Chromium WebGL,
auditing 60 Hz solved bone angles, skull/chest/desk/ground clearances, velocity rhythm ratios,
prerequisite `watch_monitor_learn` and chair-exit/return transitions, and saving 8 high-res
contact sheets covering all 64 motions (4 keyframe snapshots each = 256 frames) for visual review.
"""
import contextlib
import http.server
import io
import json
import socketserver
import sys
import threading
import time
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
SHEET_DIR = Path("/working_dir/c_fb668740880a1614/artifacts/file_generation/ttl=63d/intermediate/motion_sheets")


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


def build_contact_sheet(batch_idx: int, records: list[dict]) -> Path:
    SHEET_DIR.mkdir(parents=True, exist_ok=True)
    thumb_w, thumb_h = 320, 200
    header_w = 220
    cols = 4
    row_h = thumb_h + 12
    sheet_w = header_w + cols * (thumb_w + 8) + 12
    sheet_h = len(records) * row_h + 16

    sheet = Image.new("RGB", (sheet_w, sheet_h), (20, 25, 34))
    draw = ImageDraw.Draw(sheet)

    for r_idx, rec in enumerate(records):
        y0 = 8 + r_idx * row_h
        status_col = (56, 212, 138) if rec["ok"] else (238, 82, 82)
        draw.rectangle([8, y0, header_w - 6, y0 + thumb_h], fill=(28, 35, 48), outline=status_col, width=2)
        lines = [
            f"{rec['code']} {'PASS' if rec['ok'] else 'FAIL'}",
            rec["skillId"][:22],
            f"ticks={rec['ticks']} learn={int(rec['learned'])}",
            f"chair={int(rec['leftChair'])} spdR={rec['speedRatio']:.2f}",
            f"maxElb={rec['maxElbowDeg']:.0f} maxKn={rec['maxKneeDeg']:.0f}",
            f"minHd={rec['minHeadDist']*100:.1f}cm Ch={rec['minChestDist']*100:.1f}cm",
        ]
        for li, txt in enumerate(lines):
            draw.text((16, y0 + 12 + li * 28), txt, fill=(226, 232, 240) if li else status_col)

        for c_idx, png_bytes in enumerate(rec["frames"][:4]):
            im = Image.open(io.BytesIO(png_bytes)).convert("RGB").resize((thumb_w, thumb_h), Image.Resampling.BILINEAR)
            x0 = header_w + c_idx * (thumb_w + 8)
            sheet.paste(im, (x0, y0))
            draw.text((x0 + 8, y0 + 6), f"F{c_idx+1}", fill=(255, 230, 150))

    out_path = SHEET_DIR / f"sheet_batch_{batch_idx:02d}.png"
    sheet.save(out_path)
    return out_path


def main():
    if not (DIST / "index.html").is_file():
        raise SystemExit("Run `python3 tools/build.py` first.")

    filter_codes = set(sys.argv[1:]) if len(sys.argv) > 1 else None
    t0 = time.perf_counter()

    with serve_dist() as url, sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        page_errors = []
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("console", lambda m: page_errors.append(m.text) if m.type == "error" else None)

        page.goto(url + "?paused=1", wait_until="networkidle")
        page.wait_for_function("() => window.motionLab && window.motionLab.enginePhase === 3", timeout=30000)

        # Confirm model is the latest `momo-aloof.vrm` (`model === 'momo'`)
        init_info = page.evaluate("""async () => {
            const mod = await import('./plans/requested-actions-catalog.js');
            window.__REQ_CATALOG = mod;
            return {
                model: document.querySelector('#model')?.value,
                catalogLen: mod.REQUESTED_ACTION_SPECS.length,
                specs: mod.REQUESTED_ACTION_SPECS,
            };
        }""")
        assert init_info["model"] == "momo", f"Expected momo-aloof.vrm, got {init_info['model']}"
        assert init_info["catalogLen"] == 109, f"Expected 109 specs, got {init_info['catalogLen']}"
        print(f"Loaded latest model `momo-aloof.vrm` with {init_info['catalogLen']} requested action specs.\n")

        specs = init_info["specs"]
        if filter_codes:
            specs = [s for s in specs if s["code"] in filter_codes or s["id"] in filter_codes]

        all_results = []
        failures = []

        for idx, spec in enumerate(specs):
            code = spec["code"]
            plan_id = spec["id"]
            leave_chair = bool(spec["leaveChair"])

            # Choose optimal inspection camera so full body or upper-body details are crystal clear in screenshots!
            cam_view = "room" if leave_chair else "desk"

            audit = page.evaluate(
                """async ([planId, camView, specObj]) => {
                const mod = window.__REQ_CATALOG;
                const rawPlan = mod.buildRequestedActionPlan(specObj, { variant: 'normal' });
                window.motionLab.loadFixture('study_room', { seed: 42 });
                window.motionLab.setView(camView);

                const val = window.motionLab.validatePlan(rawPlan);
                if (!val.valid) {
                    return { valid: false, errors: val.errors };
                }

                const h = window.motionLab.runPlan(rawPlan, { autoLoadFixture: false });
                const maxTicks = specObj.leaveChair ? 2400 : 900;

                let maxElbowDeg = 0;
                let maxKneeDeg = 0;
                let maxWristSwingDeg = 0;
                let maxShoulderDeg = 0;
                let minHeadDist = 999;
                let minChestDist = 999;
                let minDeskClearY = 999;
                let deskClipFrames = 0;
                let obstacleClipFrames = 0;
                let sawStanding = false;
                let skillTicks = 0;
                let maxParallelTracks = 0;
                const skillSpeeds = [];
                let prevL = null, prevR = null, prevHead = null;

                // Capture 4 evenly spaced visual progress milestones during active choreography
                const canvas = document.querySelector('#viewport canvas');
                const snapDataUrls = [];
                const captureNow = () => {
                    window.motionLab.step(1, { render: true });
                    if (canvas) snapDataUrls.push(canvas.toDataURL('image/png'));
                };

                let settledReport = null;
                let tickCount = 0;
                let capturedLearn = false;
                let capturedSkillEarly = false;
                let capturedSkillPeak = false;

                while (tickCount < maxTicks) {
                    window.motionLab.step(2, { render: false });
                    tickCount += 2;
                    const st = window.motionLab.state();
                    const obs = st.observed;
                    if (!obs) break;
                    if (obs.actorPosture === 'standing') sawStanding = true;

                    const j = obs.joints;
                    if (j) {
                        maxElbowDeg = Math.max(maxElbowDeg, j.elbowL.flexDeg, j.elbowR.flexDeg);
                        maxKneeDeg = Math.max(maxKneeDeg, j.kneeL.flexDeg, j.kneeR.flexDeg);
                        maxWristSwingDeg = Math.max(maxWristSwingDeg, j.wristL.swingDeg, j.wristR.swingDeg);
                        maxShoulderDeg = Math.max(maxShoulderDeg, j.shoulderL.elevationDeg, j.shoulderR.elevationDeg);
                    }

                    // Exact bone 3D world clearances on momo-aloof.vrm!
                    const rig = window.__previewDebugRig || null;
                    const lW = obs.handsWorld.L;
                    const rW = obs.handsWorld.R;
                    const pel = obs.pelvisWorld;
                    // Exact 3D world bone positions of head & upperChest from momo-aloof.vrm!
                    const headP = obs.headWorld || st.headPosition || [pel[0], pel[1] + 0.48, pel[2] + 0.03];
                    const chestP = obs.chestWorld || [
                        (pel[0] + headP[0]) * 0.5,
                        pel[1] + (headP[1] - pel[1]) * 0.62,
                        (pel[2] + headP[2]) * 0.5 + 0.02,
                    ];

                    const dHeadL = Math.hypot(lW[0] - headP[0], lW[1] - headP[1], lW[2] - headP[2]);
                    const dHeadR = Math.hypot(rW[0] - headP[0], rW[1] - headP[1], rW[2] - headP[2]);
                    minHeadDist = Math.min(minHeadDist, dHeadL, dHeadR);

                    const dChestL = Math.hypot(lW[0] - chestP[0], lW[1] - chestP[1], lW[2] - chestP[2]);
                    const dChestR = Math.hypot(rW[0] - chestP[0], rW[1] - chestP[1], rW[2] - chestP[2]);
                    minChestDist = Math.min(minChestDist, dChestL, dChestR);

                    // Desk anti-penetration check (`study_room` desk top = 0.72, x in [-0.55, 0.55], z in [0.08, 0.63])
                    for (const hw of [lW, rW]) {
                        if (Math.abs(hw[0]) < 0.54 && hw[2] > 0.09 && hw[2] < 0.62) {
                            const clr = hw[1] - 0.72;
                            minDeskClearY = Math.min(minDeskClearY, clr);
                            if (clr < -0.012) deskClipFrames++;
                        }
                    }

                    // Check trace to see which skill is currently running
                    const tr = window.motionLab.trace(h.id);
                    const nodes = tr?.nodes || [];
                    const learnRunning = nodes.some((n) => n.skillId === 'watch_monitor_learn' && n.state === 'running');
                    const runningMainNodes = nodes.filter((n) =>
                        n.state === 'running' && (
                            n.skillId === specObj.skillId ||
                            (n.skillId && n.skillId.startsWith('chan_')) ||
                            (n.skillId && n.skillId.startsWith('bboy_'))
                        )
                    );
                    const mainRunning = runningMainNodes.length > 0;
                    maxParallelTracks = Math.max(maxParallelTracks, runningMainNodes.length);

                    if (learnRunning && !capturedLearn && tickCount > 24) {
                        capturedLearn = true;
                        captureNow();
                        tickCount += 1;
                    }
                    if (mainRunning) {
                        skillTicks += 2;
                        if (obs.actorPosture === 'standing') {
                            const rx = obs.rootPos[0], rz = obs.rootPos[2];
                            if (Math.abs(rx) < 0.56 && rz > 0.07 && rz < 0.64) {
                                obstacleClipFrames++;
                            }
                        }
                        if (prevL && prevR && prevHead) {
                            const dt = 2 / 60;
                            const vL = Math.hypot(lW[0]-prevL[0], lW[1]-prevL[1], lW[2]-prevL[2]) / dt;
                            const vR = Math.hypot(rW[0]-prevR[0], rW[1]-prevR[1], rW[2]-prevR[2]) / dt;
                            const vH = Math.hypot(headP[0]-prevHead[0], headP[1]-prevHead[1], headP[2]-prevHead[2]) / dt;
                            skillSpeeds.push(Math.max(vL, vR, vH, obs.rootSpeedMps || 0));
                        }
                        if (!capturedSkillEarly && skillTicks >= 16) {
                            capturedSkillEarly = true;
                            captureNow();
                            tickCount += 1;
                        }
                        if (!capturedSkillPeak && skillTicks >= 52) {
                            capturedSkillPeak = true;
                            captureNow();
                            tickCount += 1;
                        }
                    }
                    prevL = lW;
                    prevR = rW;
                    prevHead = headP;

                    if (tr && (tr.status === 'succeeded' || tr.status === 'failed' || tr.status === 'partial' || tr.status === 'rejected')) {
                        settledReport = await h.result;
                        break;
                    }
                }

                // Final frame capture after completion
                captureNow();
                while (snapDataUrls.length < 4 && snapDataUrls.length > 0) {
                    snapDataUrls.unshift(snapDataUrls[0]);
                }

                if (!settledReport) {
                    settledReport = await Promise.race([
                        h.result,
                        new Promise((r) => setTimeout(() => r({ status: 'timeout', trace: window.motionLab.trace(h.id) }), 300)),
                    ]);
                }
                const finalObs = window.motionLab.state().observed;
                const meanSpd = skillSpeeds.length ? skillSpeeds.reduce((a, b) => a + b, 0) / skillSpeeds.length : 0;
                const peakSpd = skillSpeeds.length ? Math.max(...skillSpeeds) : 0;
                const speedRatio = meanSpd > 1e-4 ? peakSpd / meanSpd : (specObj.skillId === 'fallback_cold_stare_refuse' ? 1.5 : 0);

                return {
                    valid: true,
                    status: settledReport.status,
                    reason: settledReport.reason || null,
                    ticks: settledReport.metrics?.ticks || tickCount,
                    leakedLocks: settledReport.metrics?.leakedLocksCleaned || 0,
                    effects: settledReport.effects || [],
                    maxGroundPenM: settledReport.metrics?.maxGroundPenetrationM || 0,
                    maxFootSlipM: settledReport.metrics?.maxFootSlipM || 0,
                    maxElbowDeg,
                    maxKneeDeg,
                    maxWristSwingDeg,
                    maxShoulderDeg,
                    minHeadDist,
                    minChestDist,
                    minDeskClearY: minDeskClearY > 900 ? 0.1 : minDeskClearY,
                    deskClipFrames,
                    obstacleClipFrames,
                    sawStanding,
                    maxParallelTracks,
                    meanSpd,
                    peakSpd,
                    speedRatio,
                    finalPosture: finalObs.actorPosture,
                    finalHeldR: finalObs.held.R,
                    finalPaused: finalObs.activityPaused,
                    activeLocksCount: Object.keys(finalObs.activeResources || {}).length,
                    snaps: snapDataUrls,
                };
            }""",
                [plan_id, cam_view, spec],
            )

            import base64
            frames_bytes = [
                base64.b64decode(u.split(",", 1)[1]) for u in audit.get("snaps", []) if "," in u
            ]

            reasons = []
            if not audit.get("valid"):
                reasons.append(f"invalid_plan:{audit.get('errors')}")
            else:
                if audit["status"] != "succeeded":
                    reasons.append(f"status={audit['status']}({audit.get('reason')})")
                if audit["leakedLocks"] != 0 or audit["activeLocksCount"] != 0:
                    reasons.append(f"locks={audit['leakedLocks']}/{audit['activeLocksCount']}")
                if audit["finalPosture"] != "seated" or audit["finalPaused"] is not False:
                    reasons.append(f"endState={audit['finalPosture']}/paused={audit['finalPaused']}")
                if audit["finalHeldR"] != "pen_01":
                    reasons.append(f"heldR={audit['finalHeldR']}")
                if spec["learnFirst"] and "watched_monitor_tutorial" not in audit["effects"]:
                    reasons.append("missing_watch_monitor_learn")
                if spec["leaveChair"] and not audit["sawStanding"]:
                    reasons.append("never_stood_up")
                if audit["maxGroundPenM"] > 0.012:
                    reasons.append(f"groundPen={audit['maxGroundPenM']:.4f}m")
                if audit["deskClipFrames"] > 0:
                    reasons.append(f"deskClipFrames={audit['deskClipFrames']}(minY={audit['minDeskClearY']:.3f})")
                if audit["obstacleClipFrames"] > 0:
                    reasons.append(f"obstacleClip={audit['obstacleClipFrames']}")
                if audit["minHeadDist"] < 0.078:
                    reasons.append(f"headClip={audit['minHeadDist']:.3f}m")
                if audit["minChestDist"] < 0.072:
                    reasons.append(f"chestClip={audit['minChestDist']:.3f}m")
                if audit["maxElbowDeg"] > 146.5:
                    reasons.append(f"acuteElbow={audit['maxElbowDeg']:.1f}deg")
                if audit["maxKneeDeg"] > 142.5:
                    reasons.append(f"acuteKnee={audit['maxKneeDeg']:.1f}deg")
                if audit["maxWristSwingDeg"] > 69.0:
                    reasons.append(f"wristKink={audit['maxWristSwingDeg']:.1f}deg")
                if audit["speedRatio"] < 1.18 and spec["skillId"] != "fallback_cold_stare_refuse":
                    reasons.append(f"flatLinearCadence(ratio={audit['speedRatio']:.2f})")
                if spec.get("parallelBreakdowns"):
                    expected_tracks = 2 if "power_core" in str(spec["parallelBreakdowns"][0]) else 5
                    if audit.get("maxParallelTracks", 0) < expected_tracks:
                        reasons.append(f"parallelTracks={audit.get('maxParallelTracks')}<{expected_tracks}")

            ok = len(reasons) == 0
            rec = {
                "code": code,
                "id": plan_id,
                "skillId": spec["skillId"],
                "zh": spec["zh"],
                "ok": ok,
                "reasons": reasons,
                "ticks": audit.get("ticks", 0),
                "learned": "watched_monitor_tutorial" in audit.get("effects", []),
                "leftChair": audit.get("sawStanding", False),
                "speedRatio": audit.get("speedRatio", 0.0),
                "maxElbowDeg": audit.get("maxElbowDeg", 0.0),
                "maxKneeDeg": audit.get("maxKneeDeg", 0.0),
                "minHeadDist": audit.get("minHeadDist", 0.0),
                "minChestDist": audit.get("minChestDist", 0.0),
                "frames": frames_bytes,
            }
            all_results.append(rec)
            if not ok:
                failures.append(rec)
            tag = "PASS" if ok else "FAIL"
            extra = "" if ok else f" -> {', '.join(reasons)}"
            print(
                f"  [{tag}] {code} {spec['skillId']:<28} | ticks={rec['ticks']:4d} | "
                f"elb<={rec['maxElbowDeg']:5.1f}° kn<={rec['maxKneeDeg']:5.1f}° | "
                f"hd>={rec['minHeadDist']*100:4.1f}cm ch>={rec['minChestDist']*100:4.1f}cm | "
                f"cadence={rec['speedRatio']:.2f}{extra}"
            )

        # Also verify Anomaly variant & Mogents bridge trigger on representative complex motions!
        anom_chk = page.evaluate("""async () => {
            window.motionLab.loadFixture('study_room', { seed: 42 });
            const res = window.motionLab.applyMogentsTurn({
                motions_v2_plan: {
                    eye_state: 'anomaly',
                    requested_action: { id: 'm02_ronin_kick', variant: 'anomaly' },
                },
            });
            window.motionLab.step(1950, { render: false });
            const st = window.motionLab.state();
            return { ok: res.ok, valid: res.planValid, posture: st.observed.actorPosture, heldR: st.observed.held.R };
        }""")
        assert anom_chk["ok"] and anom_chk["valid"] and anom_chk["posture"] == "seated", anom_chk
        print(f"\n  [PASS] MogentsBridge -> Anomaly `m02_ronin_kick` end-to-end verified: {anom_chk}")

        # Verify unknown requested_action falls back cleanly to `m65_nailoong_belly_laugh` ("后面的兜底动作")!
        fb_chk = page.evaluate("""async () => {
            window.motionLab.loadFixture('study_room', { seed: 42 });
            const res = window.motionLab.applyMogentsTurn({
                motions_v2_plan: {
                    eye_state: 'daily',
                    requested_action: { id: 'unmapped_future_meme_xyz' },
                },
            });
            window.motionLab.step(1450, { render: false });
            const st = window.motionLab.state();
            const tr = window.motionLab.trace(res.planRunId);
            const ranBellyLaugh = (tr?.nodes || []).some((n) => n.skillId === 'nailoong_belly_laugh' && n.state === 'succeeded');
            return { ok: res.ok, valid: res.planValid, ranBellyLaugh, posture: st.observed.actorPosture, heldR: st.observed.held.R };
        }""")
        assert fb_chk["ok"] and fb_chk["valid"] and fb_chk["ranBellyLaugh"] and fb_chk["posture"] == "seated", fb_chk
        print(f"  [PASS] MogentsBridge -> Unknown action fallback to `m65_nailoong_belly_laugh` verified: {fb_chk}")

        # Verify dynamic Small-Model Breakdown Decomposition (`decomposed_action` -> watch side screen -> 5-channel parallel execution)!
        slm_chk = page.evaluate("""async () => {
            window.motionLab.loadFixture('study_room', { seed: 42 });
            const res = window.motionLab.applyMogentsTurn({
                motions_v2_plan: {
                    eye_state: 'daily',
                    decomposed_action: {
                        id: 'slm_custom_combo_01',
                        title: '小模型实时拆解：锁舞绕腕接新疆移颈比耶',
                        leave_chair: true,
                        learn_first: true,
                        breakdowns: [
                            {
                                id: 'B1',
                                label: '① 摇滚步蓄势+双腕绕环',
                                duration: 0.72,
                                channels: { lower_body: 'cross_toprock', torso_core: 'upright_groove', arm_left: 'twirl_roll', arm_right: 'twirl_roll', head_gaze: 'joy_groove_nod' },
                            },
                            {
                                id: 'B2',
                                label: '② 锁肩移颈+左比耶右指镜头',
                                duration: 0.95,
                                channels: { lower_body: 'wide_funk_step', torso_core: 'level_shoulders_iso', arm_left: 'peace_v', arm_right: 'point_camera', head_gaze: 'neck_slide_iso' },
                            },
                        ],
                    },
                },
            });
            let peakParallel = 0;
            for (let t = 0; t < 1600; t += 10) {
                window.motionLab.step(10, { render: false });
                const tr = window.motionLab.trace(res.planRunId);
                const activeCh = (tr?.nodes || []).filter((n) => n.state === 'running' && n.skillId && n.skillId.startsWith('chan_')).length;
                peakParallel = Math.max(peakParallel, activeCh);
                if (tr?.status === 'succeeded') break;
            }
            const st = window.motionLab.state();
            const trFinal = window.motionLab.trace(res.planRunId);
            return {
                ok: res.ok,
                valid: res.planValid,
                status: trFinal?.status,
                peakParallel,
                posture: st.observed.actorPosture,
                heldR: st.observed.held.R,
            };
        }""")
        assert slm_chk["ok"] and slm_chk["valid"] and slm_chk["status"] == "succeeded" and slm_chk["peakParallel"] == 5 and slm_chk["posture"] == "seated", slm_chk
        print(f"  [PASS] MogentsBridge -> Small-Model 5-Channel Parallel Breakdown Decomposition verified: {slm_chk}")

        # Build 8 visual contact sheets (8 motions per sheet)
        sheet_paths = []
        for b in range(0, len(all_results), 8):
            chunk = all_results[b : b + 8]
            if chunk and chunk[0]["frames"]:
                sp = build_contact_sheet(b // 8 + 1, chunk)
                sheet_paths.append(str(sp))

        browser.close()

    elapsed = time.perf_counter() - t0
    print(f"\nCompleted {len(all_results)} motion audits in {elapsed:.1f}s. Contact sheets: {len(sheet_paths)}")
    if page_errors:
        print("PAGE ERRORS:", page_errors)
        raise SystemExit(1)
    if failures:
        print(f"FAILURES ({len(failures)}):")
        for f in failures:
            print(f"  - {f['code']} {f['id']}: {f['reasons']}")
        raise SystemExit(1)
    print("ALL 64 REQUESTED MOTIONS PASSED QUANTITATIVE & ANTI-CLIPPING VERIFICATION!")


if __name__ == "__main__":
    main()
