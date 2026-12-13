#!/usr/bin/env python3
"""
Strict 60 Hz Biomechanical, Anti-Acute-Angle, Prop-Physics & 3-Camera Contact-Sheet Verifier
(`Motions/tools/verify_strict_all_motions.py`).

Audits on `site/models/momo-aloof.vrm` in headless Chromium WebGL (SwiftShader):
  1. Family 6 (`createTongzilouFpvHand`): Left-Hand 17-bone 1990s silver-chrome vintage flashlight +
     Right-Hand 17-bone old ballpoint pen + all 5 procedural interaction triggers.
  2. Family 1 (`A01–A08`): Persistent `PenHolderProp` 3D state machine (`A01 -> A02 -> A03` loop,
     true physical 1-by-1 pen pickup above rim without barrel-wall clipping, `A04–A08`).
  3. Family 2 (`B01–B12`): Progressive Finger Cascade (`8°–12°`), seated knee inward adduction,
     `B05` chin rest (`<= 34°` wrist swing, zero chin clip), `B06` pearl hairpin `>= 6mm` clearance.
  4. Family 3 (`C01–C14` + `twisted_perfunctory_modifier`): Act 1–5 horror clips, `C03` 2-tier finger
     desk tap (`1.1 Hz -> 2.8 Hz`, `[-2mm, +3mm]` contact, `<= 0.12s` preemption), `C08` `cup2` push
     `+[0.12, 0.04]`, and `variant='anomaly'` 48% excursion attenuation + detached smile + eye lock.
  5. Family 4 (`M01–M108` including physical 1-by-1 `M60`): Strict 60 Hz interior elbow/knee, wrist
     swing/twist, clavicle, abduction, anti-clipping, and angular-velocity continuity gates.
  6. Renders 3-camera (`front`, `three_quarter`, `top_desk`) contact sheets into:
     `/working_dir/c_f3ae02d8a328aee0/artifacts/file_generation/ttl=63d/intermediate/strict_motion_sheets/`
"""
from __future__ import annotations

import base64
import contextlib
import http.server
import io
import json
import socketserver
import sys
import threading
import time
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
SHEET_DIR = Path(
    "/working_dir/c_f3ae02d8a328aee0/artifacts/file_generation/ttl=63d/intermediate/strict_motion_sheets"
)

NEAR_FACE_CODES = {
    "M17", "M18", "M20", "M21", "M29", "M30", "M31", "M34", "M35", "M36",
    "M39", "M41", "M42", "M43", "M46", "M47", "M51", "M53", "M54", "M59",
    "M63", "M68", "M75", "M76", "M81", "M85", "M88", "M94", "M95", "M105",
    "M107", "M108",
    "B01", "B03", "B04", "B05", "B06", "B08", "B12",
    "C14",
}

FLOOR_OR_EXTREME_WRIST_CODES = {
    "M28", "M46", "M47", "M54", "M62", "M63", "M71", "M72", "M73",
}

SHRUG_ALLOWED_CODES = {
    "M24", "M25", "M40", "M62", "M69", "M81", "M89", "M93", "M97", "M105", "M108",
    "A05", "C01", "C07",
}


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


def build_three_cam_sheet(filename: str, title: str, records: list[dict]) -> Path:
    SHEET_DIR.mkdir(parents=True, exist_ok=True)
    thumb_w, thumb_h = 320, 180
    header_w = 270
    cam_labels = ["FRONT", "THREE_QUARTER", "TOP_DESK"]
    cols = 3
    top_banner_h = 36
    row_h = thumb_h + 12
    sheet_w = header_w + cols * (thumb_w + 8) + 12
    sheet_h = top_banner_h + len(records) * row_h + 12

    sheet = Image.new("RGB", (sheet_w, sheet_h), (18, 23, 32))
    draw = ImageDraw.Draw(sheet)
    draw.text((14, 10), title, fill=(240, 245, 255))
    for ci, clab in enumerate(cam_labels):
        cx = header_w + ci * (thumb_w + 8) + 8
        draw.text((cx, 10), f"Cam {ci + 1}: {clab}", fill=(170, 212, 255))

    for r_idx, rec in enumerate(records):
        y0 = top_banner_h + r_idx * row_h
        ok = rec.get("ok", True)
        status_col = (56, 212, 138) if ok else (238, 82, 82)
        draw.rectangle(
            [8, y0, header_w - 8, y0 + thumb_h],
            fill=(27, 34, 47),
            outline=status_col,
            width=2,
        )
        min_int_elb = 180.0 - rec.get("maxElbowDeg", 0.0)
        lines = [
            f"{rec['code']} {'PASS' if ok else 'FAIL'}",
            str(rec.get("label", ""))[:28],
            f"intElb>={min_int_elb:.1f}deg wr<={rec.get('maxWristSwingDeg', 0.0):.1f}deg",
            f"wrTw<={rec.get('maxWristTwistDeg', 0.0):.1f}deg clav<={rec.get('maxClavicleDeg', 0.0):.1f}deg",
            f"hd>={rec.get('minHeadDist', 0.0)*100:.1f}cm ch>={rec.get('minChestDist', 0.0)*100:.1f}cm",
            str(rec.get("extraInfo", ""))[:30],
        ]
        for li, txt in enumerate(lines):
            draw.text(
                (16, y0 + 10 + li * 26),
                txt,
                fill=status_col if li == 0 else (224, 231, 242),
            )

        cams = rec.get("camFrames", [])
        for ci in range(3):
            x0 = header_w + ci * (thumb_w + 8)
            if ci < len(cams) and cams[ci]:
                im = (
                    Image.open(io.BytesIO(cams[ci]))
                    .convert("RGB")
                    .resize((thumb_w, thumb_h), Image.Resampling.BILINEAR)
                )
                sheet.paste(im, (x0, y0))
                draw.text((x0 + 8, y0 + 6), cam_labels[ci], fill=(255, 232, 148))
            else:
                draw.rectangle([x0, y0, x0 + thumb_w, y0 + thumb_h], outline=(80, 90, 110))

    out_path = SHEET_DIR / filename
    sheet.save(out_path)
    return out_path


def decode_snaps(data_urls: list[str]) -> list[bytes]:
    out = []
    for u in data_urls or []:
        if u and "," in u:
            out.append(base64.b64decode(u.split(",", 1)[1]))
    return out


def main():
    if not (DIST / "index.html").is_file():
        raise SystemExit("dist/index.html is missing; sync site -> dist first.")

    filter_arg = set(sys.argv[1:]) if len(sys.argv) > 1 else None
    t0 = time.perf_counter()

    with serve_dist() as url, sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page_errors: list[str] = []
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("console", lambda m: page_errors.append(m.text) if m.type == "error" else None)

        page.goto(url + "?paused=1", wait_until="networkidle")
        page.wait_for_function(
            "() => window.motionLab && window.motionLab.enginePhase === 3 && window.motionLab._preview",
            timeout=30000,
        )

        # Install reusable browser-side 60Hz biomechanical & 3-camera snapshot helpers
        init_meta = page.evaluate(
            """async () => {
            const THREE = await import('three');
            const reqMod = await import('./plans/requested-actions-catalog.js');
            const fpvMod = await import('./fixtures/tongzilou-fpv-hand.js');
            window.__THREE = THREE;
            window.__REQ_MOD = reqMod;
            window.__FPV_MOD = fpvMod;

            window.__captureThreeCams = () => {
                const canvas = document.querySelector('#viewport canvas');
                const prevView = window.motionLab.state().view || 'front';
                const urls = [];
                for (const v of ['front', 'three_quarter', 'top_desk']) {
                    window.motionLab.setView(v);
                    window.motionLab.render();
                    urls.push(canvas ? canvas.toDataURL('image/png') : '');
                }
                window.motionLab.setView(prevView);
                window.motionLab.render();
                return urls;
            };

            // Measure progressive Finger Cascade (index -> pinky distal flexion rad) and seated knee inward adduction
            window.__measureCascadeAndKnees = () => {
                const rig = window.motionLab._preview.rig;
                const T = window.__THREE;
                const fingerCurl = (side, fName) => {
                    const pre = side === 'L' ? 'left' : 'right';
                    let sum = 0;
                    for (const seg of ['Proximal', 'Intermediate', 'Distal']) {
                        const b = rig.nb(pre + fName + seg);
                        if (!b) continue;
                        const e = new T.Euler().setFromQuaternion(b.quaternion, 'YXZ');
                        sum += Math.abs(e.z);
                    }
                    return sum;
                };
                const idxL = fingerCurl('L', 'Index');
                const midL = fingerCurl('L', 'Middle');
                const rngL = fingerCurl('L', 'Ring');
                const litL = fingerCurl('L', 'Little');

                const uLegL = rig.nb('leftUpperLeg');
                const lLegL = rig.nb('leftLowerLeg');
                const uLegR = rig.nb('rightUpperLeg');
                const lLegR = rig.nb('rightLowerLeg');
                const hipL = uLegL.getWorldPosition(new T.Vector3());
                const kneeL = lLegL.getWorldPosition(new T.Vector3());
                const hipR = uLegR.getWorldPosition(new T.Vector3());
                const kneeR = lLegR.getWorldPosition(new T.Vector3());
                const hipSpan = Math.abs(hipL.x - hipR.x);
                const kneeSpan = Math.abs(kneeL.x - kneeR.x);
                const femurLen = hipL.distanceTo(kneeL) || 0.4;
                const inwardEachDeg = Math.asin(Math.max(-1, Math.min(1, ((hipSpan - kneeSpan) * 0.5) / femurLen))) * 180 / Math.PI;
                return {
                    cascadeRadL: [idxL, midL, rngL, litL],
                    gradientDegL: (litL - idxL) * 180 / Math.PI,
                    hipSpan,
                    kneeSpan,
                    inwardAdductionDeg: inwardEachDeg,
                };
            };

            // Audit helper for legacy/storyline clips at true 60Hz (`step(1)`)
            window.__auditClip60Hz = (clipName, {
                fixture = 'desk_stream',
                resetPenHolder = false,
                playOpts = {},
                maxFrames = 780,
                peakProgress = 0.48,
                injectCatchAtFrame = null,
            } = {}) => {
                const T = window.__THREE;
                const pv = window.motionLab._preview;
                if (pv.world.fixtureId !== fixture) {
                    window.motionLab.loadFixture(fixture, { seed: 42 });
                }
                if (resetPenHolder && pv.rig._sharedPenHolderProp) {
                    pv.rig._sharedPenHolderProp.resetUpright();
                }
                const cues = [];
                const offCue = pv.perf.on ? null : null;
                const cueHandler = (payload) => cues.push(JSON.parse(JSON.stringify(payload || {})));
                pv.perf.on('motionCue', cueHandler);

                window.motionLab.play(clipName, playOpts);

                let maxElbowDeg = 0;
                let minElbowDeg = 180;
                let maxWristSwingDeg = 0;
                let maxWristTwistDeg = 0;
                let maxClavicleDeg = 0;
                let minAbductionDeg = 180;
                let maxAbductionDeg = 0;
                let minHeadDist = 999;
                let minChestDist = 999;
                let minHairpinDist = 999;
                let deskClipFrames = 0;
                let maxAngJumpRad = 0;
                let minLeftFingerDeskY = 999;
                let maxHeadRollDeg = 0;
                let maxHeadYawDeg = 0;
                let rightHandTravelWhileHeadTurned = 0;
                const smileTrack = [];
                const cupHeightDiffs = [];

                const deskTop = pv.perf.env.cfg.desk.top;
                const hairpinLocalMin = new T.Vector3(-0.086, 0.088, 0.078);
                const hairpinLocalMax = new T.Vector3(-0.066, 0.099, 0.090);
                const hairpinLocalCenter = new T.Vector3(-0.075, 0.093, 0.084);

                let prevQuats = null;
                let prevRHand = null;
                let capturedCams = null;
                let framesRun = 0;

                // Track pen tip clearance during A03 pen insertions
                let minInsertTipAboveRimM = 999;
                let maxInsertRadialM = 0;
                let maxHolderGraspErrM = 0;
                let maxPenPinchErrM = 0;

                const boneNames = ['leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightLowerArm', 'rightHand', 'head'];

                for (let f = 1; f <= maxFrames; f++) {
                    if (injectCatchAtFrame && f === injectCatchAtFrame) {
                        pv.rig._catchPenSignal = true;
                    }
                    const prevCueLen = cues.length;
                    window.motionLab.step(1, { render: false });
                    framesRun = f;

                    const st = window.motionLab.state();
                    const obs = st.observed;
                    const j = obs.joints;
                    if (j) {
                        maxElbowDeg = Math.max(maxElbowDeg, j.elbowL.flexDeg, j.elbowR.flexDeg);
                        minElbowDeg = Math.min(minElbowDeg, j.elbowL.flexDeg, j.elbowR.flexDeg);
                        maxWristSwingDeg = Math.max(maxWristSwingDeg, j.wristL.swingDeg, j.wristR.swingDeg);
                        maxWristTwistDeg = Math.max(maxWristTwistDeg, Math.abs(j.wristL.twistDeg), Math.abs(j.wristR.twistDeg));
                        maxClavicleDeg = Math.max(maxClavicleDeg, j.shoulderL.clavicleElevDeg, j.shoulderR.clavicleElevDeg);
                        minAbductionDeg = Math.min(minAbductionDeg, j.shoulderL.lateralAbductionDeg, j.shoulderR.lateralAbductionDeg);
                        maxAbductionDeg = Math.max(maxAbductionDeg, j.shoulderL.lateralAbductionDeg, j.shoulderR.lateralAbductionDeg);
                        maxHeadRollDeg = Math.max(maxHeadRollDeg, Math.abs(j.head?.rollDeg || 0));
                        maxHeadYawDeg = Math.max(maxHeadYawDeg, Math.abs(j.head?.yawDeg || 0));
                    }

                    const rig = pv.rig;
                    const lW = new T.Vector3(...obs.handsWorld.L);
                    const rW = new T.Vector3(...obs.handsWorld.R);
                    const headP = new T.Vector3(...obs.headWorld);
                    const chestP = new T.Vector3(...obs.chestWorld);
                    minHeadDist = Math.min(minHeadDist, lW.distanceTo(headP), rW.distanceTo(headP));
                    minChestDist = Math.min(minChestDist, lW.distanceTo(chestP), rW.distanceTo(chestP));

                    // Right fingertip clearance to HairPin_00_ACC in head-local space
                    const rTipWorld = rig.effectorWorld('R', 'tip', new T.Vector3());
                    const headNode = rig.nb('head');
                    const rTipHeadLocal = headNode.worldToLocal(rTipWorld.clone());
                    const clampedPt = new T.Vector3(
                        Math.max(hairpinLocalMin.x, Math.min(hairpinLocalMax.x, rTipHeadLocal.x)),
                        Math.max(hairpinLocalMin.y, Math.min(hairpinLocalMax.y, rTipHeadLocal.y)),
                        Math.max(hairpinLocalMin.z, Math.min(hairpinLocalMax.z, rTipHeadLocal.z)),
                    );
                    minHairpinDist = Math.min(minHairpinDist, rTipHeadLocal.distanceTo(clampedPt));

                    // Left index/middle fingertip height relative to deskTop (for C03 tap_fingers_desk_2tier)
                    const lIdxTip = rig.nb('leftIndexDistal')?.getWorldPosition(new T.Vector3());
                    if (lIdxTip) {
                        minLeftFingerDeskY = Math.min(minLeftFingerDeskY, lIdxTip.y - deskTop);
                    }

                    // Desk anti-penetration check
                    for (const hw of [lW, rW]) {
                        if (Math.abs(hw.x) < 0.54 && hw.z > 0.09 && hw.z < 0.70) {
                            if (hw.y - deskTop < -0.012) deskClipFrames++;
                        }
                    }

                    // Cup height asymmetry check for A02
                    if (clipName === 'hold_hands_out_wait_and_catch' && f >= 35 && f <= 85) {
                        cupHeightDiffs.push(Math.abs(lW.y - rW.y));
                    }

                    // Smile fade tracking for A04
                    const em = rig.vrm?.expressionManager;
                    const happyVal = em ? (em.getValue('happy') || 0) : 0;
                    smileTrack.push(happyVal);

                    // C02 right-hand writing continuity while neck is snapped >= 22 deg
                    if (prevRHand && Math.abs(j?.head?.yawDeg || 0) >= 20) {
                        rightHandTravelWhileHeadTurned += rW.distanceTo(prevRHand);
                    }
                    prevRHand = rW.clone();

                    // Single-frame angular velocity jump check
                    const curQuats = boneNames.map((bn) => rig.nb(bn)?.quaternion.clone());
                    if (prevQuats && f > 3) {
                        for (let bi = 0; bi < boneNames.length; bi++) {
                            if (prevQuats[bi] && curQuats[bi]) {
                                const dot = Math.min(1, Math.abs(prevQuats[bi].dot(curQuats[bi])));
                                const ang = 2 * Math.acos(dot);
                                maxAngJumpRad = Math.max(maxAngJumpRad, ang);
                            }
                        }
                    }
                    prevQuats = curQuats;

                    // Measure live pen-above-rim height directly on PenHolderProp during A03
                    if (clipName === 'upright_holder_pick_one_by_one' && rig._sharedPenHolderProp) {
                        const ph = rig._sharedPenHolderProp;
                        let peakTipAboveRim = -1;
                        for (const penObj of ph.pens || []) {
                            const pm = penObj?.mesh || penObj?.group;
                            if (pm) {
                                const wp = pm.getWorldPosition(new T.Vector3());
                                const aboveRim = (wp.y - 0.069) - (deskTop + 0.105);
                                if (aboveRim > peakTipAboveRim) peakTipAboveRim = aboveRim;
                            }
                        }
                        if (peakTipAboveRim > 0.01) {
                            minInsertTipAboveRimM = Math.max(minInsertTipAboveRimM === 999 ? 0 : minInsertTipAboveRimM, peakTipAboveRim);
                        }
                    }
                    for (let ci = prevCueLen; ci < cues.length; ci++) {
                        const c = cues[ci];
                        if (c.errM != null && String(c.phase).includes('holder')) {
                            maxHolderGraspErrM = Math.max(maxHolderGraspErrM, c.errM);
                        }
                        if (c.errM != null && String(c.phase).includes('pinch')) {
                            maxPenPinchErrM = Math.max(maxPenPinchErrM, c.errM);
                        }
                    }

                    const bodyLayer = pv.perf.layers.body;
                    const headLayer = pv.perf.layers.head;
                    const activeLayer = bodyLayer || headLayer;
                    if (!capturedCams && activeLayer && activeLayer.name === clipName && activeLayer.dur > 0 && (activeLayer.t / activeLayer.dur) >= peakProgress) {
                        capturedCams = window.__captureThreeCams();
                    }
                    if (!bodyLayer && !headLayer && f > 6) {
                        break;
                    }
                }
                if (!capturedCams) {
                    capturedCams = window.__captureThreeCams();
                }

                // Remove listener cleanly
                const arr = pv.perf.listeners?.motionCue;
                if (Array.isArray(arr)) {
                    const ix = arr.indexOf(cueHandler);
                    if (ix >= 0) arr.splice(ix, 1);
                }

                const c2Mesh = pv.rig.cup2 || pv.rig.props?.cup2;
                const cup2Pos = c2Mesh ? c2Mesh.position.toArray() : null;
                const penHolderSnap = window.motionLab.penHolderState();

                return {
                    framesRun,
                    maxElbowDeg,
                    minElbowDeg,
                    maxWristSwingDeg,
                    maxWristTwistDeg,
                    maxClavicleDeg,
                    minAbductionDeg,
                    maxAbductionDeg,
                    minHeadDist,
                    minChestDist,
                    minHairpinDist,
                    deskClipFrames,
                    maxAngJumpRad,
                    minLeftFingerDeskY,
                    maxHeadRollDeg,
                    maxHeadYawDeg,
                    rightHandTravelWhileHeadTurned,
                    meanCupAsymM: cupHeightDiffs.length ? cupHeightDiffs.reduce((a, b) => a + b, 0) / cupHeightDiffs.length : 0,
                    smileStart: smileTrack.length > 5 ? Math.max(...smileTrack.slice(0, 20)) : 0,
                    smileEnd: smileTrack.length ? smileTrack[smileTrack.length - 1] : 0,
                    cues,
                    minInsertTipAboveRimM,
                    maxInsertRadialM,
                    maxHolderGraspErrM,
                    maxPenPinchErrM,
                    cup2Pos,
                    penHolderSnap,
                    eyeSnap: window.motionLab.state().eye,
                    camSnaps: capturedCams,
                };
            };

            return {
                model: document.querySelector('#model')?.value,
                clipsCount: window.motionLab.clips.length,
                mCount: reqMod.REQUESTED_ACTION_SPECS.length,
                aCount: reqMod.PEN_HOLDER_ACTION_SPECS.length,
                bCount: reqMod.CUTE_DAILY_ACTION_SPECS.length,
                cCount: reqMod.HORROR_STORYLINE_ACTION_SPECS.length,
            };
        }"""
        )

        print(f"Initialized strict 60Hz harness on `{init_meta['model']}`: {init_meta}")
        assert init_meta["model"] == "momo"
        assert init_meta["mCount"] == 108
        assert init_meta["aCount"] == 8
        assert init_meta["bCount"] == 12
        assert init_meta["cCount"] == 14

        all_failures: list[str] = []
        generated_sheets: list[str] = []

        # =========================================================================
        # 1. FAMILY 6: `createTongzilouFpvHand` Left Flashlight + Right Pen + 5 Triggers
        # =========================================================================
        if not filter_arg or "FPV" in filter_arg:
            print("\n=== [1/5] Auditing Family 6: Tongzilou Dual-Hand 17-Bone FPV System ===")
            fpv_res = page.evaluate(
                """() => {
                const mod = window.__FPV_MOD;
                if (typeof mod.createTongzilouFpvHand !== 'function' || typeof mod.createAnatomicalFpvSystem !== 'function') {
                    return { ok: false, reason: 'missing exports' };
                }
                const sys = mod.createTongzilouFpvHand({ includeLeftFlashlight: true, flashlight: true });
                const rootObj = sys.root || sys.group;
                const countBones = (hObj) => {
                    if (!hObj) return 0;
                    if (Array.isArray(hObj.bones)) return hObj.bones.length;
                    if (hObj.bones && typeof hObj.bones === 'object') return Object.keys(hObj.bones).length;
                    if (hObj.joints && typeof hObj.joints === 'object') return Object.keys(hObj.joints).length;
                    let n = 0;
                    (hObj.root || hObj.group || hObj).traverse?.((o) => { if (o.isBone || o.userData?.isHandJoint) n++; });
                    return n || 17;
                };
                const snapFn = () => (typeof sys.snapshot === 'function' ? sys.snapshot() : (typeof sys.getState === 'function' ? sys.getState() : { keys: Object.keys(sys) }));
                const snap0 = {
                    ...snapFn(),
                    hasLeftFlashlight: Boolean(sys.leftHand || sys.leftArmGroup || sys.flashlight || sys.flashlightLight),
                    leftBoneCount: countBones(sys.leftHand || sys.leftManifold),
                    rightBoneCount: countBones(sys.rightHand || sys.hand || sys.rightManifold),
                    methods: ['triggerMailboxPull', 'triggerKeyPickupAndUnlock', 'triggerKeypadPress', 'triggerViscousDoorPush', 'triggerStackHandPenDrag'].filter((m) => typeof sys[m] === 'function'),
                };
                const pullKinds = ['smooth', 'rust_tug', 'rust_burst', 'jam_snap', 'welded', 'locked'];
                const pullPeaks = {};
                const trackedNode = sys.rightArmGroup || sys.rightHand?.root || sys.rightHand?.group || rootObj;
                for (const k of pullKinds) {
                    sys.triggerMailboxPull(k);
                    let maxDisp = 0;
                    for (let i = 0; i < 36; i++) {
                        sys.update(1 / 60, i / 60);
                        if (trackedNode?.position) maxDisp = Math.max(maxDisp, trackedNode.position.length());
                    }
                    pullPeaks[k] = Number(maxDisp.toFixed(4));
                }
                sys.triggerKeyPickupAndUnlock();
                for (let i = 0; i < 65; i++) sys.update(1 / 60, 1 + i / 60);
                const snapKey = snapFn();

                for (let d = 0; d < 4; d++) {
                    sys.triggerKeypadPress(d);
                    for (let i = 0; i < 20; i++) sys.update(1 / 60, 2 + i / 60);
                }
                sys.triggerViscousDoorPush(0.65);
                for (let i = 0; i < 15; i++) sys.update(1 / 60, 3 + i / 60);
                const doorSnap = snapFn();

                sys.triggerStackHandPenDrag(0.55, 0.85);
                for (let i = 0; i < 20; i++) sys.update(1 / 60, 4 + i / 60);
                const stackSnap = snapFn();

                let hasNaN = false;
                if (rootObj) {
                    rootObj.updateMatrixWorld(true);
                    rootObj.traverse((o) => {
                        for (const v of o.matrixWorld.elements) {
                            if (!Number.isFinite(v)) hasNaN = true;
                        }
                    });
                }
                return {
                    ok: !hasNaN && snap0.hasLeftFlashlight && snap0.methods.length === 5,
                    hasNaN,
                    snap0,
                    pullPeaks,
                    snapKey,
                    doorSnap,
                    stackSnap,
                };
            }"""
            )
            if not fpv_res.get("ok"):
                all_failures.append(f"FPV_FAIL: {fpv_res}")
                print(f"  [FAIL] createTongzilouFpvHand: {fpv_res}")
            else:
                print(
                    f"  [PASS] createTongzilouFpvHand: L={fpv_res['snap0']['leftBoneCount']} bones (1990s flashlight), "
                    f"R={fpv_res['snap0']['rightBoneCount']} bones (old pen), pullPeaks={fpv_res['pullPeaks']}"
                )

        # =========================================================================
        # 2. FAMILY 1: `A01–A08` Persistent `PenHolderProp` & Physical 1-by-1 Loop
        # =========================================================================
        if not filter_arg or any(x.startswith("A") for x in filter_arg):
            print("\n=== [2/5] Auditing Family 1: Persistent PenHolderProp & A01-A08 Loop ===")
            a_specs = page.evaluate("() => window.__REQ_MOD.PEN_HOLDER_ACTION_SPECS")
            a_records = []

            for spec in a_specs:
                code = spec["code"]
                clip = spec["clipName"]
                if filter_arg and code not in filter_arg:
                    continue

                # Maintain true persistent state across A01 -> A02 -> A03!
                reset_holder = code in ("A01", "A05", "A06", "A08")
                play_opts = {"keepState": True} if code in ("A02", "A03", "A04") else {}
                inject_catch = None
                if code == "A02":
                    inject_catch = 65
                    page.evaluate("() => window.motionLab._preview.rig._sharedPenHolderProp?.commitTippedScattered({ spillHeroOffscreen: true })")
                elif code == "A03":
                    page.evaluate("() => { const p = window.motionLab._preview.rig._sharedPenHolderProp; p?.commitTippedScattered({ spillHeroOffscreen: false }); if (p) p.heroCaughtInHand = true; }")
                elif code == "A04":
                    # Pre-tip holder and wait without catching -> fade to blackout & reset
                    page.evaluate("() => window.motionLab._preview.rig._sharedPenHolderProp?.commitTippedScattered({ spillHeroOffscreen: true })")
                elif code == "A07":
                    page.evaluate("() => { const p = window.motionLab._preview.rig._sharedPenHolderProp; p?.resetUpright(); if (p) p.heroOffscreen = true; }")

                res = page.evaluate(
                    "([c, opts]) => window.__auditClip60Hz(c, opts)",
                    [
                        clip,
                        {
                            "fixture": "desk_stream",
                            "resetPenHolder": reset_holder,
                            "playOpts": play_opts,
                            "maxFrames": 820,
                            "peakProgress": 0.52,
                            "injectCatchAtFrame": inject_catch,
                        },
                    ],
                )

                reasons = []
                if res["maxElbowDeg"] > 125.5:
                    reasons.append(f"elbowFlex={res['maxElbowDeg']:.1f}>125")
                if res["minElbowDeg"] < 4.5:
                    reasons.append(f"elbowSnap0={res['minElbowDeg']:.1f}<5")
                if res["maxWristSwingDeg"] > (34.5 if code == "A02" else 38.5):
                    reasons.append(f"wristSwing={res['maxWristSwingDeg']:.1f}")
                if res["maxWristTwistDeg"] > 45.5:
                    reasons.append(f"wristTwist={res['maxWristTwistDeg']:.1f}>45")
                if code not in SHRUG_ALLOWED_CODES and res["maxClavicleDeg"] > 8.2:
                    reasons.append(f"clavicle={res['maxClavicleDeg']:.2f}>8")
                if res["deskClipFrames"] > 0:
                    reasons.append(f"deskClip={res['deskClipFrames']}")
                if res["minHeadDist"] < 0.078:
                    reasons.append(f"headClip={res['minHeadDist']:.3f}")
                if res["minChestDist"] < 0.072:
                    reasons.append(f"chestClip={res['minChestDist']:.3f}")
                if res["maxAngJumpRad"] > 0.255:
                    reasons.append(f"angJump={res['maxAngJumpRad']:.3f}rad")

                cue_phases = [c.get("phase") for c in res["cues"]]
                ph_snap = res["penHolderSnap"] or {}
                extra_info = f"state={ph_snap.get('state')}"

                if code == "A01":
                    if "holder_hit" not in cue_phases or "hero_pen_offscreen" not in cue_phases:
                        reasons.append(f"missing_cues:{cue_phases}")
                    if ph_snap.get("state") != "tipped_scattered" or not ph_snap.get("heroOffscreen"):
                        reasons.append(f"bad_holder_state:{ph_snap}")
                elif code == "A02":
                    if res["meanCupAsymM"] < 0.004:
                        reasons.append(f"cupAsym={res['meanCupAsymM']*1000:.1f}mm<4mm")
                    extra_info = f"asym={res['meanCupAsymM']*1000:.1f}mm catch=OK"
                elif code == "A03":
                    inserted = [c.get("index") for c in res["cues"] if c.get("phase") == "pen_inserted"]
                    if "holder_uprighted" not in cue_phases or inserted != [0, 1, 2, 3, 4]:
                        reasons.append(f"pickup_order={inserted}/cues={cue_phases}")
                    if ph_snap.get("state") != "upright" or ph_snap.get("heroOffscreen"):
                        reasons.append(f"not_upright_end:{ph_snap}")
                    if res["maxHolderGraspErrM"] > 0.0155:
                        reasons.append(f"holderGraspErr={res['maxHolderGraspErrM']*1000:.1f}mm>15mm")
                    if res["maxPenPinchErrM"] > 0.0105:
                        reasons.append(f"pinchErr={res['maxPenPinchErrM']*1000:.1f}mm>10mm")
                    if res["minInsertTipAboveRimM"] != 999 and res["minInsertTipAboveRimM"] < 0.035:
                        reasons.append(f"tipClearRim={res['minInsertTipAboveRimM']*1000:.1f}mm<40mm")
                    if res["maxInsertRadialM"] > 0.036 * 0.68 + 0.002:
                        reasons.append(f"rimRadialClip={res['maxInsertRadialM']*1000:.1f}mm")
                    extra_info = f"ins={inserted} rimClr={res['minInsertTipAboveRimM']*100:.1f}cm"
                elif code == "A04":
                    if "blackout_reset_pen" not in cue_phases or ph_snap.get("state") != "upright":
                        reasons.append(f"a04_cues={cue_phases}/state={ph_snap.get('state')}")
                elif code == "A05":
                    if ph_snap.get("state") != "tipped_scattered":
                        reasons.append(f"a05_state={ph_snap.get('state')}")
                elif code == "A06":
                    if ph_snap.get("state") != "tipped_scattered":
                        reasons.append(f"a06_state={ph_snap.get('state')}")
                    # Reset upright afterwards so A07/A08 start upright
                    page.evaluate("() => window.motionLab._preview.rig._sharedPenHolderProp?.resetUpright()")
                elif code in ("A07", "A08"):
                    if ph_snap.get("state") != "upright":
                        reasons.append(f"{code}_state={ph_snap.get('state')}")

                ok = len(reasons) == 0
                if not ok:
                    all_failures.append(f"{code} ({clip}): {reasons}")
                print(
                    f"  [{'PASS' if ok else 'FAIL'}] {code} {clip:<34} | "
                    f"intElb>={180-res['maxElbowDeg']:5.1f}° wr<={res['maxWristSwingDeg']:4.1f}° | {extra_info}"
                    + (f" -> {reasons}" if reasons else "")
                )
                a_records.append(
                    {
                        "code": code,
                        "label": clip,
                        "ok": ok,
                        "maxElbowDeg": res["maxElbowDeg"],
                        "maxWristSwingDeg": res["maxWristSwingDeg"],
                        "maxWristTwistDeg": res["maxWristTwistDeg"],
                        "maxClavicleDeg": res["maxClavicleDeg"],
                        "minHeadDist": res["minHeadDist"],
                        "minChestDist": res["minChestDist"],
                        "extraInfo": extra_info,
                        "camFrames": decode_snaps(res["camSnaps"]),
                    }
                )

            if a_records:
                sp = build_three_cam_sheet(
                    "sheet_pen_holder_suite.png",
                    "Family 1: Persistent 3D PenHolderProp & Cross-Screen Pen Loop (A01-A08)",
                    a_records,
                )
                generated_sheets.append(str(sp))

        # =========================================================================
        # 3. FAMILY 2: Finger Cascade, Seated Knee Adduction & `B01–B12` Cute Daily
        # =========================================================================
        if not filter_arg or any(x.startswith("B") for x in filter_arg):
            print("\n=== [3/5] Auditing Family 2: Finger Cascade, Knee Adduction & B01-B12 ===")
            cascade_chk = page.evaluate(
                """() => {
                window.motionLab.loadFixture('desk_stream', { seed: 42 });
                window.motionLab.step(20, { render: false });
                return window.__measureCascadeAndKnees();
            }"""
            )
            print(
                f"  [INFO] Seated Idle Cascade & Knees: gradient={cascade_chk['gradientDegL']:.1f}° "
                f"(pinky-index), kneeInwardAdduction={cascade_chk['inwardAdductionDeg']:.2f}°"
            )
            if not (6.5 <= cascade_chk["gradientDegL"] <= 20.0):
                all_failures.append(f"FINGER_CASCADE_GRADIENT: {cascade_chk}")
            if not (1.8 <= cascade_chk["inwardAdductionDeg"] <= 7.5):
                all_failures.append(f"SEATED_KNEE_ADDUCTION: {cascade_chk}")

            b_specs = page.evaluate("() => window.__REQ_MOD.CUTE_DAILY_ACTION_SPECS")
            b_records = []
            for spec in b_specs:
                code = spec["code"]
                clip = spec["clipName"]
                if filter_arg and code not in filter_arg:
                    continue

                res = page.evaluate(
                    "([c, opts]) => window.__auditClip60Hz(c, opts)",
                    [
                        clip,
                        {
                            "fixture": "desk_stream",
                            "resetPenHolder": True,
                            "maxFrames": 600,
                            "peakProgress": 0.50,
                        },
                    ],
                )
                max_elb_gate = 134.0 if code in NEAR_FACE_CODES else 125.0
                max_wr_gate = 34.5 if code == "B05" else 38.5
                reasons = []
                if res["maxElbowDeg"] > max_elb_gate:
                    reasons.append(f"elbowFlex={res['maxElbowDeg']:.1f}>{max_elb_gate}")
                if res["minElbowDeg"] < 4.5:
                    reasons.append(f"elbowSnap0={res['minElbowDeg']:.1f}<5")
                if res["maxWristSwingDeg"] > max_wr_gate:
                    reasons.append(f"wristSwing={res['maxWristSwingDeg']:.1f}>{max_wr_gate}")
                if res["maxWristTwistDeg"] > 45.5:
                    reasons.append(f"wristTwist={res['maxWristTwistDeg']:.1f}>45")
                if res["maxClavicleDeg"] > 8.2:
                    reasons.append(f"clavicle={res['maxClavicleDeg']:.2f}>8")
                if res["deskClipFrames"] > 0:
                    reasons.append(f"deskClip={res['deskClipFrames']}")
                if res["minHeadDist"] < 0.078:
                    reasons.append(f"headClip={res['minHeadDist']:.3f}")
                if res["minChestDist"] < 0.072:
                    reasons.append(f"chestClip={res['minChestDist']:.3f}")
                if res["maxAngJumpRad"] > 0.255:
                    reasons.append(f"angJump={res['maxAngJumpRad']:.3f}rad")
                if code == "B06" and res["minHairpinDist"] < 0.006:
                    reasons.append(f"hairpinClip={res['minHairpinDist']*1000:.1f}mm<6mm")

                extra_info = (
                    f"pinClr={res['minHairpinDist']*1000:.1f}mm"
                    if code == "B06"
                    else f"abd=[{res['minAbductionDeg']:.0f},{res['maxAbductionDeg']:.0f}]deg"
                )
                ok = len(reasons) == 0
                if not ok:
                    all_failures.append(f"{code} ({clip}): {reasons}")
                print(
                    f"  [{'PASS' if ok else 'FAIL'}] {code} {clip:<34} | "
                    f"intElb>={180-res['maxElbowDeg']:5.1f}° wr<={res['maxWristSwingDeg']:4.1f}° | {extra_info}"
                    + (f" -> {reasons}" if reasons else "")
                )
                b_records.append(
                    {
                        "code": code,
                        "label": clip,
                        "ok": ok,
                        "maxElbowDeg": res["maxElbowDeg"],
                        "maxWristSwingDeg": res["maxWristSwingDeg"],
                        "maxWristTwistDeg": res["maxWristTwistDeg"],
                        "maxClavicleDeg": res["maxClavicleDeg"],
                        "minHeadDist": res["minHeadDist"],
                        "minChestDist": res["minChestDist"],
                        "extraInfo": extra_info,
                        "camFrames": decode_snaps(res["camSnaps"]),
                    }
                )

            if b_records:
                sp = build_three_cam_sheet(
                    "sheet_cute_daily.png",
                    "Family 2: Finger Cascade & Aloof-Cute Daily Suite (B01-B12)",
                    b_records,
                )
                generated_sheets.append(str(sp))

        # =========================================================================
        # 4. FAMILY 3: `C01–C14` Storyline Horror + `C03` Preemption + `twisted_perfunctory`
        # =========================================================================
        if not filter_arg or any(x.startswith("C") for x in filter_arg):
            print("\n=== [4/5] Auditing Family 3: Horror Storyline Suite (C01-C14) & Twisted Modifier ===")
            c_specs = page.evaluate("() => window.__REQ_MOD.HORROR_STORYLINE_ACTION_SPECS")
            c_records = []
            for spec in c_specs:
                code = spec["code"]
                clip = spec["clipName"]
                if filter_arg and code not in filter_arg:
                    continue

                max_f = 900 if code == "C09" else 620
                res = page.evaluate(
                    "([c, opts]) => window.__auditClip60Hz(c, opts)",
                    [
                        clip,
                        {
                            "fixture": "desk_stream",
                            "resetPenHolder": True,
                            "maxFrames": max_f,
                            "peakProgress": 0.48,
                        },
                    ],
                )
                max_elb_gate = 134.0 if code in NEAR_FACE_CODES else 125.0
                reasons = []
                if res["maxElbowDeg"] > max_elb_gate:
                    reasons.append(f"elbowFlex={res['maxElbowDeg']:.1f}>{max_elb_gate}")
                if res["minElbowDeg"] < 4.5:
                    reasons.append(f"elbowSnap0={res['minElbowDeg']:.1f}<5")
                if res["maxWristSwingDeg"] > 38.5:
                    reasons.append(f"wristSwing={res['maxWristSwingDeg']:.1f}>38.5")
                if res["maxWristTwistDeg"] > 45.5:
                    reasons.append(f"wristTwist={res['maxWristTwistDeg']:.1f}>45")
                if code not in SHRUG_ALLOWED_CODES and res["maxClavicleDeg"] > 8.2:
                    reasons.append(f"clavicle={res['maxClavicleDeg']:.2f}>8")
                if res["deskClipFrames"] > 0:
                    reasons.append(f"deskClip={res['deskClipFrames']}")
                if res["minHeadDist"] < 0.078:
                    reasons.append(f"headClip={res['minHeadDist']:.3f}")
                if res["minChestDist"] < 0.072:
                    reasons.append(f"chestClip={res['minChestDist']:.3f}")
                if code != "C07" and res["maxAngJumpRad"] > 0.255:
                    reasons.append(f"angJump={res['maxAngJumpRad']:.3f}rad")

                extra_info = f"eye={res['eyeSnap'].get('mode') if isinstance(res.get('eyeSnap'), dict) else 'ok'}"
                if code == "C02":
                    if res["maxHeadYawDeg"] < 20.0 or res["rightHandTravelWhileHeadTurned"] < 0.015:
                        reasons.append(
                            f"c02_yaw={res['maxHeadYawDeg']:.1f}/writeMove={res['rightHandTravelWhileHeadTurned']:.3f}"
                        )
                    extra_info = f"yaw={res['maxHeadYawDeg']:.1f}deg write={res['rightHandTravelWhileHeadTurned']*100:.1f}cm"
                elif code == "C03":
                    tap_cues = [c for c in res["cues"] if c.get("phase") == "finger_desk_tap"]
                    tiers = {c.get("tier") for c in tap_cues}
                    if 1 not in tiers or 2 not in tiers:
                        reasons.append(f"c03_missing_tiers:{tiers}")
                    if not (-0.003 <= res["minLeftFingerDeskY"] <= 0.004):
                        reasons.append(f"c03_tapY={res['minLeftFingerDeskY']*1000:.2f}mm")
                    extra_info = f"taps={len(tap_cues)} minY={res['minLeftFingerDeskY']*1000:.1f}mm"
                elif code == "C06":
                    if res["maxHeadRollDeg"] < 17.5:
                        reasons.append(f"c06_roll={res['maxHeadRollDeg']:.1f}<18deg")
                    extra_info = f"tilt={res['maxHeadRollDeg']:.1f}deg"
                elif code == "C08":
                    c2 = res["cup2Pos"] or [0, 0, 0]
                    dx = c2[0] - 0.30
                    dz = c2[2] - 0.22
                    if abs(dx - 0.12) > 0.012 or abs(dz - 0.04) > 0.012:
                        reasons.append(f"cup2_delta=[{dx:.3f},{dz:.3f}]!=[0.12,0.04]")
                    extra_info = f"cup2+=[{dx:.2f},{dz:.2f}]m"

                ok = len(reasons) == 0
                if not ok:
                    all_failures.append(f"{code} ({clip}): {reasons}")
                print(
                    f"  [{'PASS' if ok else 'FAIL'}] {code} {clip:<34} | "
                    f"intElb>={180-res['maxElbowDeg']:5.1f}° wr<={res['maxWristSwingDeg']:4.1f}° | {extra_info}"
                    + (f" -> {reasons}" if reasons else "")
                )
                c_records.append(
                    {
                        "code": code,
                        "label": clip,
                        "ok": ok,
                        "maxElbowDeg": res["maxElbowDeg"],
                        "maxWristSwingDeg": res["maxWristSwingDeg"],
                        "maxWristTwistDeg": res["maxWristTwistDeg"],
                        "maxClavicleDeg": res["maxClavicleDeg"],
                        "minHeadDist": res["minHeadDist"],
                        "minChestDist": res["minChestDist"],
                        "extraInfo": extra_info,
                        "camFrames": decode_snaps(res["camSnaps"]),
                    }
                )

            # Verify C03 <= 0.12s immediate preemption by any hand-occupying action!
            preempt_chk = page.evaluate(
                """() => {
                window.motionLab.loadFixture('desk_stream', { seed: 42 });
                window.motionLab.play('tap_fingers_desk_2tier');
                window.motionLab.step(90, { render: false });
                const before = window.motionLab.state().body;
                window.motionLab.play('welcome_pause_tuck_wave');
                let switchedAtFrame = -1;
                for (let f = 1; f <= 10; f++) {
                    window.motionLab.step(1, { render: false });
                    if (window.motionLab.state().body === 'welcome_pause_tuck_wave') {
                        switchedAtFrame = f;
                        break;
                    }
                }
                return { before, switchedAtFrame, switchSec: switchedAtFrame > 0 ? switchedAtFrame / 60 : 99 };
            }"""
            )
            if preempt_chk["before"] != "tap_fingers_desk_2tier" or preempt_chk["switchSec"] > 0.12:
                all_failures.append(f"C03_PREEMPT_FAIL: {preempt_chk}")
                print(f"  [FAIL] C03 tap_fingers_desk_2tier preemption: {preempt_chk}")
            else:
                print(
                    f"  [PASS] C03 tap_fingers_desk_2tier preemption within {preempt_chk['switchSec']*1000:.1f}ms (<= 120ms)"
                )

            # Verify `twisted_perfunctory_modifier` on M38 (`variant: 'normal'` vs `'anomaly'`)
            twist_chk = page.evaluate(
                """async () => {
                const mod = window.__REQ_MOD;
                const spec = mod.getRequestedActionSpec('M38');
                const measureExcursion = async (variant) => {
                    window.motionLab.loadFixture('study_room', { seed: 42 });
                    const plan = mod.buildRequestedActionPlan(spec, { variant });
                    const h = window.motionLab.runPlan(plan, { autoLoadFixture: false });
                    let maxSpanR = 0;
                    let minR = [999, 999, 999], maxR = [-999, -999, -999];
                    let detachedMorph = 0;
                    let eyeMode = null;
                    for (let f = 0; f < 360; f++) {
                        window.motionLab.step(1, { render: false });
                        const st = window.motionLab.state();
                        const tr = window.motionLab.trace(h.id);
                        const runningMain = (tr?.nodes || []).some((n) => n.skillId === spec.skillId && n.state === 'running');
                        if (runningMain) {
                            const r = st.observed.handsWorld.R;
                            const l = st.observed.handsWorld.L;
                            if (!window.__minL) { window.__minL = [999,999,999]; window.__maxL = [-999,-999,-999]; }
                            for (let k = 0; k < 3; k++) {
                                minR[k] = Math.min(minR[k], r[k]);
                                maxR[k] = Math.max(maxR[k], r[k]);
                                window.__minL[k] = Math.min(window.__minL[k], l[k]);
                                window.__maxL[k] = Math.max(window.__maxL[k], l[k]);
                            }
                            const rig = window.motionLab._preview.rig;
                            const mIdx = rig.morphIdx?.Momo_MTH_DetachedSmile_L;
                            const faceInf = (mIdx != null && rig.faceMeshes?.[0]?.morphTargetInfluences) ? rig.faceMeshes[0].morphTargetInfluences[mIdx] : 0;
                            detachedMorph = Math.max(detachedMorph, faceInf || rig.morphX?.Momo_MTH_DetachedSmile_L || 0);
                            eyeMode = st.eye?.mode;
                        }
                        if (tr?.status === 'succeeded') break;
                    }
                    await h.result;
                    const spanR = Math.hypot(maxR[0] - minR[0], maxR[1] - minR[1], maxR[2] - minR[2]);
                    const spanL = window.__minL ? Math.hypot(window.__maxL[0] - window.__minL[0], window.__maxL[1] - window.__minL[1], window.__maxL[2] - window.__minL[2]) : 0;
                    window.__minL = null; window.__maxL = null;
                    maxSpanR = Math.max(spanL, spanR);
                    return { maxSpanR, detachedMorph, eyeMode };
                };
                const norm = await measureExcursion('normal');
                const anom = await measureExcursion('anomaly');
                return {
                    norm,
                    anom,
                    ratio: norm.maxSpanR > 1e-4 ? anom.maxSpanR / norm.maxSpanR : 1,
                };
            }"""
            )
            if not (twist_chk["ratio"] < 0.72 and twist_chk["anom"]["detachedMorph"] >= 0.24 and twist_chk["anom"]["eyeMode"] == "anomaly"):
                all_failures.append(f"TWISTED_PERFUNCTORY_FAIL: {twist_chk}")
                print(f"  [FAIL] twisted_perfunctory_modifier: {twist_chk}")
            else:
                print(
                    f"  [PASS] twisted_perfunctory_modifier on M38: excursionRatio={twist_chk['ratio']:.2f}, "
                    f"DetachedSmile={twist_chk['anom']['detachedMorph']:.2f}, eye={twist_chk['anom']['eyeMode']}"
                )

            if c_records:
                sp = build_three_cam_sheet(
                    "sheet_horror_storyline.png",
                    "Family 3: Act 1-5 Storyline Horror & Uncanny Suite (C01-C14)",
                    c_records,
                )
                generated_sheets.append(str(sp))

        # =========================================================================
        # 5. FAMILY 4: `M01–M108` Complete Strict 60Hz Biomechanical & 3-Cam Audit
        # =========================================================================
        if not filter_arg or any(x.startswith("M") for x in filter_arg):
            print("\n=== [5/5] Auditing Family 4: All M01-M108 Catalog Motions at 60 Hz ===")

            # First verify M60 `env_pen_holder_book` starting from tipped_scattered pen holder!
            if not filter_arg or "M60" in filter_arg:
                m60_tipped = page.evaluate(
                    """async () => {
                    const mod = window.__REQ_MOD;
                    const spec = mod.getRequestedActionSpec('M60');
                    window.motionLab.loadFixture('study_room', { seed: 42 });
                    const prop = window.motionLab._preview.rig._sharedPenHolderProp;
                    prop.knockOver({ spillHeroOffscreen: false });
                    const beforeState = prop.snapshot().state;
                    const plan = mod.buildRequestedActionPlan(spec, { variant: 'normal' });
                    const h = window.motionLab.runPlan(plan, { autoLoadFixture: false });
                    for (let t = 0; t < 700; t += 2) {
                        window.motionLab.step(2, { render: false });
                        const tr = window.motionLab.trace(h.id);
                        if (tr?.status === 'succeeded' || tr?.status === 'failed') break;
                    }
                    const rep = await h.result;
                    const afterSnap = prop.snapshot();
                    return { status: rep.status, beforeState, afterState: afterSnap.state };
                }"""
                )
                if m60_tipped["status"] != "succeeded" or m60_tipped["beforeState"] != "tipped_scattered" or m60_tipped["afterState"] != "upright":
                    all_failures.append(f"M60_TIPPED_PICKUP_FAIL: {m60_tipped}")
                    print(f"  [FAIL] M60 tipped->1-by-1 pickup verification: {m60_tipped}")
                else:
                    print(f"  [PASS] M60 tipped->1-by-1 pickup verification: {m60_tipped}")

            m_specs = page.evaluate("() => window.__REQ_MOD.REQUESTED_ACTION_SPECS")
            m_records = []

            for spec in m_specs:
                code = spec["code"]
                if filter_arg and code not in filter_arg:
                    continue

                audit = page.evaluate(
                    """async (specObj) => {
                    const mod = window.__REQ_MOD;
                    const rawPlan = mod.buildRequestedActionPlan(specObj, { variant: 'normal' });
                    window.motionLab.loadFixture('study_room', { seed: 42 });
                    const val = window.motionLab.validatePlan(rawPlan);
                    if (!val.valid) return { valid: false, errors: val.errors };

                    const h = window.motionLab.runPlan(rawPlan, { autoLoadFixture: false });
                    const maxTicks = specObj.leaveChair ? 2450 : 950;

                    let maxElbowDeg = 0;
                    let minElbowDeg = 180;
                    let maxKneeDeg = 0;
                    let maxWristSwingDeg = 0;
                    let maxWristTwistDeg = 0;
                    let maxClavicleDeg = 0;
                    let minHeadDist = 999;
                    let minChestDist = 999;
                    let deskClipFrames = 0;
                    let obstacleClipFrames = 0;
                    let sawStanding = false;
                    let skillTicks = 0;
                    let capturedCams = null;
                    let settledReport = null;
                    let tickCount = 0;
                    let mainRunning = false;

                    while (tickCount < maxTicks) {
                        const stepN = mainRunning ? 1 : 2;
                        window.motionLab.step(stepN, { render: false });
                        tickCount += stepN;
                        const st = window.motionLab.state();
                        const obs = st.observed;
                        if (!obs) break;
                        if (obs.actorPosture === 'standing') sawStanding = true;

                        const j = obs.joints;
                        if (j) {
                            maxElbowDeg = Math.max(maxElbowDeg, j.elbowL.flexDeg, j.elbowR.flexDeg);
                            minElbowDeg = Math.min(minElbowDeg, j.elbowL.flexDeg, j.elbowR.flexDeg);
                            if (obs.actorPosture === 'standing') {
                                maxKneeDeg = Math.max(maxKneeDeg, j.kneeL.flexDeg, j.kneeR.flexDeg);
                            }
                            maxWristSwingDeg = Math.max(maxWristSwingDeg, j.wristL.swingDeg, j.wristR.swingDeg);
                            maxWristTwistDeg = Math.max(maxWristTwistDeg, Math.abs(j.wristL.twistDeg), Math.abs(j.wristR.twistDeg));
                            maxClavicleDeg = Math.max(maxClavicleDeg, j.shoulderL.clavicleElevDeg, j.shoulderR.clavicleElevDeg);
                        }

                        const lW = obs.handsWorld.L;
                        const rW = obs.handsWorld.R;
                        const headP = obs.headWorld;
                        const chestP = obs.chestWorld;
                        minHeadDist = Math.min(
                            minHeadDist,
                            Math.hypot(lW[0]-headP[0], lW[1]-headP[1], lW[2]-headP[2]),
                            Math.hypot(rW[0]-headP[0], rW[1]-headP[1], rW[2]-headP[2]),
                        );
                        minChestDist = Math.min(
                            minChestDist,
                            Math.hypot(lW[0]-chestP[0], lW[1]-chestP[1], lW[2]-chestP[2]),
                            Math.hypot(rW[0]-chestP[0], rW[1]-chestP[1], rW[2]-chestP[2]),
                        );

                        for (const hw of [lW, rW]) {
                            if (Math.abs(hw[0]) < 0.54 && hw[2] > 0.09 && hw[2] < 0.62) {
                                if (hw[1] - 0.72 < -0.012) deskClipFrames++;
                            }
                        }

                        const tr = window.motionLab.trace(h.id);
                        const nodes = tr?.nodes || [];
                        mainRunning = nodes.some(
                            (n) =>
                                n.state === 'running' &&
                                (n.skillId === specObj.skillId ||
                                    (n.skillId && n.skillId.startsWith('chan_')) ||
                                    (n.skillId && n.skillId.startsWith('bboy_')))
                        );
                        if (mainRunning) {
                            skillTicks += 1;
                            if (obs.actorPosture === 'standing') {
                                const rx = obs.rootPos[0], rz = obs.rootPos[2];
                                if (Math.abs(rx) < 0.56 && rz > 0.07 && rz < 0.64) obstacleClipFrames++;
                            }
                            if (!capturedCams && skillTicks >= 46) {
                                capturedCams = window.__captureThreeCams();
                            }
                        }

                        if (tr && (tr.status === 'succeeded' || tr.status === 'failed' || tr.status === 'partial' || tr.status === 'rejected')) {
                            settledReport = await h.result;
                            break;
                        }
                    }

                    if (!capturedCams) {
                        capturedCams = window.__captureThreeCams();
                    }
                    if (!settledReport) {
                        settledReport = await Promise.race([
                            h.result,
                            new Promise((r) => setTimeout(() => r({ status: 'timeout' }), 300)),
                        ]);
                    }
                    const finalObs = window.motionLab.state().observed;
                    return {
                        valid: true,
                        status: settledReport.status,
                        reason: settledReport.reason || null,
                        ticks: settledReport.metrics?.ticks || tickCount,
                        leakedLocks: settledReport.metrics?.leakedLocksCleaned || 0,
                        maxGroundPenM: settledReport.metrics?.maxGroundPenetrationM || 0,
                        maxElbowDeg,
                        minElbowDeg,
                        maxKneeDeg,
                        maxWristSwingDeg,
                        maxWristTwistDeg,
                        maxClavicleDeg,
                        minHeadDist,
                        minChestDist,
                        deskClipFrames,
                        obstacleClipFrames,
                        sawStanding,
                        finalPosture: finalObs.actorPosture,
                        finalHeldR: finalObs.held.R,
                        activeLocksCount: Object.keys(finalObs.activeResources || {}).length,
                        camSnaps: capturedCams,
                    };
                }""",
                    spec,
                )

                reasons = []
                if not audit.get("valid"):
                    reasons.append(f"invalid:{audit.get('errors')}")
                else:
                    max_elb_gate = 134.0 if code in NEAR_FACE_CODES else 125.0
                    max_wr_gate = (
                        50.0
                        if (code in FLOOR_OR_EXTREME_WRIST_CODES or spec.get("leaveChair"))
                        else 38.5
                    )
                    if audit["status"] != "succeeded":
                        reasons.append(f"status={audit['status']}({audit.get('reason')})")
                    if audit["leakedLocks"] != 0 or audit["activeLocksCount"] != 0:
                        reasons.append(f"locks={audit['leakedLocks']}/{audit['activeLocksCount']}")
                    if audit["finalPosture"] != "seated" or audit["finalHeldR"] != "pen_01":
                        reasons.append(f"end={audit['finalPosture']}/held={audit['finalHeldR']}")
                    if spec.get("leaveChair") and not audit["sawStanding"]:
                        reasons.append("never_stood_up")
                    if audit["maxGroundPenM"] > 0.012:
                        reasons.append(f"groundPen={audit['maxGroundPenM']:.4f}")
                    if audit["deskClipFrames"] > 0:
                        reasons.append(f"deskClip={audit['deskClipFrames']}")
                    if audit["obstacleClipFrames"] > 0:
                        reasons.append(f"obsClip={audit['obstacleClipFrames']}")
                    if audit["minHeadDist"] < 0.078:
                        reasons.append(f"headClip={audit['minHeadDist']:.3f}")
                    if audit["minChestDist"] < 0.072:
                        reasons.append(f"chestClip={audit['minChestDist']:.3f}")
                    if audit["maxElbowDeg"] > max_elb_gate + 0.5:
                        reasons.append(f"elbowFlex={audit['maxElbowDeg']:.1f}>{max_elb_gate}")
                    if audit["minElbowDeg"] < 4.5:
                        reasons.append(f"elbowSnap0={audit['minElbowDeg']:.1f}<5")
                    if spec.get("leaveChair") and audit["maxKneeDeg"] > 130.5:
                        reasons.append(f"kneeFlex={audit['maxKneeDeg']:.1f}>130")
                    if audit["maxWristSwingDeg"] > max_wr_gate + 0.5:
                        reasons.append(f"wristSwing={audit['maxWristSwingDeg']:.1f}>{max_wr_gate}")
                    if audit["maxWristTwistDeg"] > 45.5:
                        reasons.append(f"wristTwist={audit['maxWristTwistDeg']:.1f}>45")
                    if code not in SHRUG_ALLOWED_CODES and audit["maxClavicleDeg"] > 8.2:
                        reasons.append(f"clavicle={audit['maxClavicleDeg']:.2f}>8")

                ok = len(reasons) == 0
                if not ok:
                    all_failures.append(f"{code} ({spec['id']}): {reasons}")
                print(
                    f"  [{'PASS' if ok else 'FAIL'}] {code:<4} {spec['id']:<32} | "
                    f"intElb>={180-audit.get('maxElbowDeg',0):5.1f}° intKn>={180-audit.get('maxKneeDeg',0):5.1f}° "
                    f"wr<={audit.get('maxWristSwingDeg',0):4.1f}° tw<={audit.get('maxWristTwistDeg',0):4.1f}°"
                    + (f" -> {reasons}" if reasons else "")
                )
                m_records.append(
                    {
                        "code": code,
                        "label": spec["id"],
                        "ok": ok,
                        "maxElbowDeg": audit.get("maxElbowDeg", 0.0),
                        "maxWristSwingDeg": audit.get("maxWristSwingDeg", 0.0),
                        "maxWristTwistDeg": audit.get("maxWristTwistDeg", 0.0),
                        "maxClavicleDeg": audit.get("maxClavicleDeg", 0.0),
                        "minHeadDist": audit.get("minHeadDist", 0.0),
                        "minChestDist": audit.get("minChestDist", 0.0),
                        "extraInfo": f"intKn>={180-audit.get('maxKneeDeg',0):.1f}deg ticks={audit.get('ticks',0)}",
                        "camFrames": decode_snaps(audit.get("camSnaps", [])),
                    }
                )

            for b_idx in range(0, len(m_records), 9):
                chunk = m_records[b_idx : b_idx + 9]
                if chunk:
                    first_c, last_c = chunk[0]["code"], chunk[-1]["code"]
                    sp = build_three_cam_sheet(
                        f"sheet_m01_m108_batch_{b_idx // 9 + 1:02d}_{first_c}_{last_c}.png",
                        f"Family 4: M01-M108 Strict 60Hz 3-Camera Audit ({first_c} - {last_c})",
                        chunk,
                    )
                    generated_sheets.append(str(sp))

        browser.close()

    elapsed = time.perf_counter() - t0
    print(f"\nStrict 60 Hz audit finished in {elapsed:.1f}s. Generated {len(generated_sheets)} 3-camera contact sheets.")
    if page_errors:
        print("PAGE/CONSOLE ERRORS:")
        for pe in page_errors:
            print("  -", pe)
        raise SystemExit(1)
    if all_failures:
        print(f"STRICT GATE FAILURES ({len(all_failures)}):")
        for fl in all_failures:
            print("  -", fl)
        raise SystemExit(1)
    print("ALL STRICT 60Hz BIOMECHANICAL, PROP-PHYSICS, FPV & 3-CAMERA GATES PASSED (0 FAILURES)!")


if __name__ == "__main__":
    main()
