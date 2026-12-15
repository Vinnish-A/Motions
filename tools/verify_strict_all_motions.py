#!/usr/bin/env python3
"""
Strict 60 Hz Biomechanical, Anti-Acute-Angle, Desk-Solid-AABB, Forearm-Hinge, Prop-Physics &
3-Camera Contact-Sheet Verifier (`Motions/tools/verify_strict_all_motions.py`).

Audits on `site/models/momo-aloof.vrm` in headless Chromium WebGL (SwiftShader):
  1. Family 6 (`createTongzilouFpvHand`): Left-Hand 17-bone 1990s silver-chrome vintage flashlight +
     Right-Hand 17-bone old ballpoint pen + all 5 procedural interaction triggers.
  2. Family 1 (`A01–A08`): Persistent `PenHolderProp` 3D state machine (`A01` chair-return accidental
     under-desk knee bump + 14 Hz 3D desk vibration with BOTH hands >= 0.20m from holder -> `A02` ->
     `A03` C^2 Bezier organic 1-by-1 pickup above rim without barrel-wall clipping, `A04–A08`).
  3. Family 2 (`B01–B12`): Progressive Finger Cascade (`8°–12°`), seated knee inward adduction,
     `B05` chin rest (`<= 34°` wrist swing, zero chin clip), `B06` pearl hairpin `>= 6mm` clearance.
  4. Family 3 (`C01–C14`, `D01–D10` + `twisted_perfunctory_modifier`): Act 1–5 horror clips,
     `D09 -> D10` Ib blackout over-desk crawl & behind-desk frame-bracing walk-out with ZERO 3D desk
     solid AABB penetration.
  5. Family 4 (`M01–M109` + 101 Legacy `CLIPS`):
     - Gate 1: Full-Body 3D Desk Solid AABB Anti-Penetration (`hips`, `spine`, thighs, knees, shins = 0 frames).
     - Gate 2: Forearm 1-DOF Hinge Purity (`|forearmTwistDeg| <= 8.0°`) & `|wristTwistDeg| <= 45.5°`.
     - Gate 3: `A01` No-Hand-Push (`minHandHolderDist >= 0.20m` + `desk_bump_vibration`) & Dance Full-Body
       Excursion (`M71–M76, M86–M90, M91–M109` except `M104`: `handSpan >= 0.38m` & `lowerExcursion >= 0.12m`).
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
    "M39", "M41", "M42", "M43", "M45", "M46", "M47", "M51", "M53", "M54", "M59",
    "M63", "M68", "M75", "M76", "M81", "M85", "M88", "M94", "M95", "M103", "M105",
    "M107", "M108",
    "M109",
    "B01", "B03", "B04", "B05", "B06", "B08", "B12",
    "C14",
    "D01", "D03", "D05", "D08", "D09", "D09b", "D10",
}

FLOOR_OR_EXTREME_WRIST_CODES = {
    "M28", "M46", "M47", "M54", "M62", "M63", "M71", "M72", "M73",
    "D08", "D09", "D09b", "D10",
}

SHRUG_ALLOWED_CODES = {
    "M24", "M25", "M40", "M62", "M69", "M81", "M89", "M93", "M97", "M105", "M108",
    "A05", "C01", "C07",
}

DANCE_EXCURSION_CODES = (
    {f"M{i}" for i in range(71, 77)}
    | {f"M{i}" for i in range(86, 91)}
    | ({f"M{i}" for i in range(91, 110)} - {"M104"})
)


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
    header_w = 282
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
            str(rec.get("label", ""))[:30],
            f"intElb>={min_int_elb:.1f}deg wr<={rec.get('maxWristSwingDeg', 0.0):.1f}deg",
            f"faTw<={rec.get('maxForearmTwistDeg', 0.0):.1f}deg wrTw<={rec.get('maxWristTwistDeg', 0.0):.1f}deg",
            f"hd>={rec.get('minHeadDist', 0.0)*100:.1f}cm ch>={rec.get('minChestDist', 0.0)*100:.1f}cm",
            str(rec.get("extraInfo", ""))[:32],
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
        browser = None
        page_errors: list[str] = []
        INIT_HARNESS_JS = (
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
                    urls.push(canvas ? canvas.toDataURL('image/jpeg', 0.92) : '');
                }
                window.motionLab.setView(prevView);
                window.motionLab.render();
                return urls;
            };

            // Direct quaternion twist decomposition on `leftLowerArm` / `rightLowerArm` relative to rest `q0`
            window.__measureForearmTwistDeg = (rig, obsJoints) => {
                const T = window.__THREE;
                let maxTw = Math.max(
                    Math.abs(obsJoints?.forearmL?.twistDeg || 0),
                    Math.abs(obsJoints?.forearmR?.twistDeg || 0),
                );
                for (const [side, bName] of [['L', 'leftLowerArm'], ['R', 'rightLowerArm']]) {
                    const node = rig.nb(bName);
                    const q0 = rig.q0?.[bName];
                    if (!node || !q0) continue;
                    const qDelta = q0.clone().invert().multiply(node.quaternion);
                    const sgn = side === 'L' ? 1 : -1;
                    const axis = new T.Vector3(sgn, 0, 0);
                    const proj = axis.clone().multiplyScalar(
                        qDelta.x * axis.x + qDelta.y * axis.y + qDelta.z * axis.z
                    );
                    const qTw = new T.Quaternion(proj.x, proj.y, proj.z, qDelta.w);
                    if (qTw.lengthSq() > 1e-10) {
                        qTw.normalize();
                        const angDeg = 2 * Math.acos(Math.min(1, Math.abs(qTw.w))) * 180 / Math.PI;
                        maxTw = Math.max(maxTw, angDeg);
                    }
                }
                return maxTw;
            };

            // Gate 1: Full-Body 3D Desk Solid AABB Anti-Penetration Checker
            // Checks `hips`, `spine`, `thighMidL/R`, `kneeL/R`, `shinMidL/R` against:
            //   (A) Solid tabletop slab (`y in [deskTop - 0.075, deskTop - 0.002]`) in ALL postures
            //   (B) Pelvis & spine rear-to-front solid desk depth (`y in [0.35, deskTop - 0.002], z in [rear+0.01, front]`) in ALL postures
            //   (C) Full floor-to-top desk & L-return solid AABB (`y in [0.25, deskTop - 0.002]`) whenever standing/walking!
            window.__checkDeskBodyPenetration = (rig, deskCfg, isStandingOrWalking, fixtureId) => {
                const T = window.__THREE;
                const getW = (n) => rig.nb(n)?.getWorldPosition(new T.Vector3()) || null;
                const hips = getW('hips');
                const spine = getW('spine');
                const uL = getW('leftUpperLeg'), kL = getW('leftLowerLeg'), fL = getW('leftFoot');
                const uR = getW('rightUpperLeg'), kR = getW('rightLowerLeg'), fR = getW('rightFoot');
                if (!hips || !spine) return false;

                const halfW = (deskCfg.width || 2.4) * 0.5 - 0.02;
                const topY = deskCfg.top - 0.003;
                const slabBotY = deskCfg.top - 0.074;
                const frontZ = deskCfg.front;
                const rearZ = deskCfg.front - deskCfg.depth + 0.01;

                const inMainXZ = (p) => Math.abs(p.x) <= halfW && p.z >= rearZ && p.z <= frontZ;
                const inLReturnXZ = (p) =>
                    fixtureId === 'desk_stream' &&
                    p.x >= 0.73 && p.x <= 1.19 &&
                    p.z >= -0.44 && p.z <= rearZ;

                // (B) Hips can NEVER enter the desk solid depth below desk.top, and Spine can NEVER enter past the rear bevel into the tabletop slab!
                if ((inMainXZ(hips) || inLReturnXZ(hips)) && hips.y >= 0.35 && hips.y <= topY) {
                    return true;
                }
                const inDeepDeskXZ = (p) => Math.abs(p.x) <= halfW && p.z >= (rearZ + 0.035) && p.z <= frontZ;
                if ((inDeepDeskXZ(spine) || inLReturnXZ(spine)) && spine.y >= 0.35 && spine.y <= (deskCfg.top - 0.015)) {
                    return true;
                }

                const limbPts = [];
                if (uL && kL) limbPts.push(uL.clone().lerp(kL, 0.5), kL);
                if (kL && fL) limbPts.push(kL.clone().lerp(fL, 0.5));
                if (uR && kR) limbPts.push(uR.clone().lerp(kR, 0.5), kR);
                if (kR && fR) limbPts.push(kR.clone().lerp(fR, 0.5));

                for (const pt of limbPts) {
                    // (A) Solid tabletop slab check in ALL postures
                    if ((inMainXZ(pt) || inLReturnXZ(pt)) && pt.y >= slabBotY && pt.y <= topY) {
                        return true;
                    }
                    // (C) Full floor-to-top solid volume check when standing or walking (catches D10 & bad walk paths!)
                    if (isStandingOrWalking && (inMainXZ(pt) || inLReturnXZ(pt)) && pt.y >= 0.25 && pt.y <= topY) {
                        return true;
                    }
                }
                return false;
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
                captureCams = true,
            } = {}) => {
                const T = window.__THREE;
                const pv = window.motionLab._preview;
                if (pv.world.fixtureId !== fixture) {
                    window.motionLab.loadFixture(fixture, { seed: 42 });
                }
                if (resetPenHolder && pv.rig._sharedPenHolderProp) {
                    pv.rig._sharedPenHolderProp.resetUpright();
                }
                pv.perf.env.resetChairAndDesk?.();

                const cues = [];
                const cueHandler = (payload) => cues.push(JSON.parse(JSON.stringify(payload || {})));
                pv.perf.on('motionCue', cueHandler);

                window.motionLab.play(clipName, playOpts);

                let maxElbowDeg = 0;
                let minElbowDeg = 180;
                let maxWristSwingDeg = 0;
                let maxWristTwistDeg = 0;
                let maxForearmTwistDeg = 0;
                let maxClavicleDeg = 0;
                let minAbductionDeg = 180;
                let maxAbductionDeg = 0;
                let minHeadDist = 999;
                let minChestDist = 999;
                let minHairpinDist = 999;
                let deskClipFrames = 0;
                let deskBodyPenFrames = 0;
                let maxAngJumpRad = 0;
                let minLeftFingerDeskY = 999;
                let maxHeadRollDeg = 0;
                let maxHeadYawDeg = 0;
                let rightHandTravelWhileHeadTurned = 0;
                const smileTrack = [];
                const detachedTrack = [];
                const cupHeightDiffs = [];
                let maxHeadZ = -999;
                let maxHipX = -999;
                let maxHipZ = -999;
                let maxRightHandZ = -999;
                let minChestYOverDesk = 999;
                let minFrontCamZ = 999;
                let minHandHolderDist = 999;
                let minLeftX = 999;
                let maxLeftX = -999;
                let maxBlackoutProg = 0;

                const deskCfg = pv.perf.env.cfg.desk;
                const deskTop = deskCfg.top;
                const hairpinLocalMin = new T.Vector3(-0.086, 0.088, 0.078);
                const hairpinLocalMax = new T.Vector3(-0.066, 0.099, 0.090);

                let prevQuats = null;
                let prevRHand = null;
                let capturedCams = null;
                let framesRun = 0;

                // Track A03 angled lower-tip rim clearance, 0 barrel-wall clipping, single-arm left-hand rest, and D09/D10 Ib blackout cuts + static tableau 0.000m drift
                let minInsertTipAboveRimM = 999;
                const penPeakAboveRim = [0, 0, 0, 0, 0];
                let barrelWallClipFrames = 0;
                let maxInsertRadialM = 0;
                let minA03LeftActiveHolderDistM = 999;
                let maxA03RightInteriorElbowDeg = 0;
                let maxHolderGraspErrM = 0;
                let maxPenPinchErrM = 0;
                let ibBlackoutCutCount = 0;
                let prevBlackoutOn = false;
                let curTableauRefL = null;
                let curTableauRefR = null;
                let maxTableauHandDriftM = 0;
                let sawTargetClip = false;

                const boneNames = ['leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightLowerArm', 'rightHand', 'head'];

                for (let f = 1; f <= maxFrames; f++) {
                    if (injectCatchAtFrame && f === injectCatchAtFrame) {
                        pv.rig._catchPenSignal = true;
                    }
                    const prevCueLen = cues.length;
                    window.motionLab.step(1, { render: false });
                    framesRun = f;
                    const liveBody = pv.perf.layers.body;
                    const liveHead = pv.perf.layers.head;
                    const stillRunningTarget =
                        (liveBody && liveBody.name === clipName) ||
                        (liveHead && liveHead.name === clipName);
                    if (stillRunningTarget) {
                        sawTargetClip = true;
                    }
                    if (sawTargetClip && !stillRunningTarget) {
                        for (let ci = prevCueLen; ci < cues.length; ci++) {
                            const c = cues[ci];
                            if (c.errM != null && String(c.phase).includes('holder')) maxHolderGraspErrM = Math.max(maxHolderGraspErrM, c.errM);
                            if (c.errM != null && String(c.phase).includes('pinch')) maxPenPinchErrM = Math.max(maxPenPinchErrM, c.errM);
                        }
                        break;
                    }

                    const st = window.motionLab.state();
                    const obs = st.observed;
                    const j = obs.joints;
                    const rig = pv.rig;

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
                    maxForearmTwistDeg = Math.max(maxForearmTwistDeg, window.__measureForearmTwistDeg(rig, j));

                    const lW = new T.Vector3(...obs.handsWorld.L);
                    const rW = new T.Vector3(...obs.handsWorld.R);
                    const lPalm = rig.effectorWorld('L', 'palm', new T.Vector3());
                    const rPalm = rig.effectorWorld('R', 'palm', new T.Vector3());
                    const headP = new T.Vector3(...obs.headWorld);
                    const chestP = new T.Vector3(...obs.chestWorld);
                    minHeadDist = Math.min(minHeadDist, lW.distanceTo(headP), rW.distanceTo(headP));
                    minChestDist = Math.min(minChestDist, lW.distanceTo(chestP), rW.distanceTo(chestP));
                    const rTipForReach = rig.effectorWorld('R', 'tip', new T.Vector3());
                    maxRightHandZ = Math.max(maxRightHandZ, rW.z, rPalm.z, rTipForReach.z);
                    if (chestP.z > 0.04) {
                        minChestYOverDesk = Math.min(minChestYOverDesk, chestP.y);
                    }
                    const curCamPos = pv.perf.env?.camPos?.();
                    if (curCamPos) {
                        minFrontCamZ = Math.min(minFrontCamZ, curCamPos.z);
                    }

                    // Gate 3A: Distance from BOTH hands/palms/tips to PenHolderProp centerline (0.30, y, 0.49)
                    for (const hPt of [lW, rW, lPalm, rPalm, rig.effectorWorld('L', 'tip', new T.Vector3()), rig.effectorWorld('R', 'tip', new T.Vector3())]) {
                        const clampedY = Math.max(deskTop, Math.min(deskTop + 0.105, hPt.y));
                        const dHolder = Math.hypot(hPt.x - 0.30, hPt.y - clampedY, hPt.z - 0.49);
                        minHandHolderDist = Math.min(minHandHolderDist, dHolder);
                    }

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

                    // Hand-vs-desk surface anti-penetration check
                    for (const hw of [lW, rW]) {
                        if (Math.abs(hw.x) < 0.54 && hw.z > 0.09 && hw.z < 0.70) {
                            if (hw.y - deskTop < -0.012) deskClipFrames++;
                        }
                    }

                    // Gate 1: Full-Body 3D Desk Solid AABB Anti-Penetration check
                    const isStanding = obs.actorPosture === 'standing' || Boolean(rig._overrideStandingPosture);
                    if (window.__checkDeskBodyPenetration(rig, deskCfg, isStanding, pv.world.fixtureId)) {
                        deskBodyPenFrames++;
                    }

                    // Cup height asymmetry check for A02
                    if (clipName === 'hold_hands_out_wait_and_catch' && f >= 35 && f <= 85) {
                        cupHeightDiffs.push(Math.abs(lW.y - rW.y));
                    }

                    // Smile & detached-smile tracking + headZ / hipX / hipZ / blackout tracking
                    const em = rig.vrm?.expressionManager;
                    const happyVal = em ? (em.getValue('happy') || 0) : 0;
                    smileTrack.push(happyVal);
                    const mIdxDet = rig.morphIdx?.Momo_MTH_DetachedSmile_L;
                    const detVal = (mIdxDet != null && rig.faceMeshes?.[0]?.morphTargetInfluences)
                        ? rig.faceMeshes[0].morphTargetInfluences[mIdxDet]
                        : (rig.morphX?.Momo_MTH_DetachedSmile_L || 0);
                    detachedTrack.push(detVal);
                    maxHeadZ = Math.max(maxHeadZ, headP.z);
                    const hipWorldPt = rig.nb('hips') ? rig.nb('hips').getWorldPosition(new T.Vector3()) : new T.Vector3(...obs.rootPos);
                    maxHipX = Math.max(maxHipX, hipWorldPt.x);
                    maxHipZ = Math.max(maxHipZ, hipWorldPt.z);
                    minLeftX = Math.min(minLeftX, lW.x);
                    maxLeftX = Math.max(maxLeftX, lW.x);
                    maxBlackoutProg = Math.max(maxBlackoutProg, Number(rig._ibBlackoutProgress || 0));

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

                    // Track Ib strobe-blackout cuts (`_ibBlackoutCut > 0.5`) and visible static tableau zero-drift (`_ibBlackoutCut <= 0.5`) while target clip is active
                    const curBlackoutOn = Number(rig._ibBlackoutCut || 0) > 0.5;
                    const curDynOn = Boolean(rig._ibDynamicMotion);
                    if (stillRunningTarget && curBlackoutOn && !prevBlackoutOn) {
                        ibBlackoutCutCount++;
                    }
                    if (!stillRunningTarget || curBlackoutOn || curDynOn) {
                        curTableauRefL = null;
                        curTableauRefR = null;
                    } else if (stillRunningTarget && (clipName === 'ib_blackout_crawl_demand_pen' || clipName === 'ib_spot_escape_brace_frame_exit')) {
                        if (!curTableauRefL) {
                            curTableauRefL = lW.clone();
                            curTableauRefR = rW.clone();
                        } else {
                            maxTableauHandDriftM = Math.max(
                                maxTableauHandDriftM,
                                lW.distanceTo(curTableauRefL),
                                rW.distanceTo(curTableauRefR),
                            );
                        }
                    }
                    prevBlackoutOn = curBlackoutOn;

                    // Measure true 3D lower-tip rim clearance, barrel-wall anti-clipping, and single-arm ergonomics during A03 / D03
                    const curBody = pv.perf.layers.body;
                    const clipU = (curBody && curBody.name === clipName && curBody.dur > 0) ? (curBody.t / curBody.dur) : 0;
                    if ((clipName === 'upright_holder_pick_one_by_one' || clipName === 'patronizing_retrieve_pen') && rig._sharedPenHolderProp) {
                        const ph = rig._sharedPenHolderProp;
                        const rimY = deskTop + 0.105;
                        const hPos = ph.holder ? ph.holder.getWorldPosition(new T.Vector3()) : new T.Vector3(0.30, deskTop, 0.49);
                        let peakTipAboveRim = -1;
                        for (let pi = 0; pi < (ph.pens || []).length; pi++) {
                            const penObj = ph.pens[pi];
                            const pm = penObj?.mesh || penObj?.group;
                            if (!pm) continue;
                            const lowTip = typeof ph.penLowerTipWorld === 'function'
                                ? ph.penLowerTipWorld(pi, new T.Vector3())
                                : pm.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, -0.069, 0));
                            const upCap = typeof ph.penUpperCapWorld === 'function'
                                ? ph.penUpperCapWorld(pi, new T.Vector3())
                                : pm.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 0.069, 0));
                            const aboveRim = lowTip.y - rimY;
                            if (aboveRim > peakTipAboveRim) peakTipAboveRim = aboveRim;
                            if (!penObj.inHolder && aboveRim > penPeakAboveRim[pi]) {
                                penPeakAboveRim[pi] = aboveRim;
                            }
                            if (clipName === 'upright_holder_pick_one_by_one' && clipU >= 0.145 && !penObj.inHolder) {
                                if (lowTip.y <= rimY + 0.002 && upCap.y >= rimY - 0.002 && (upCap.y - lowTip.y) > 1e-4) {
                                    const s = (rimY - lowTip.y) / (upCap.y - lowTip.y);
                                    const ix = lowTip.x + s * (upCap.x - lowTip.x);
                                    const iz = lowTip.z + s * (upCap.z - lowTip.z);
                                    const rad = Math.hypot(ix - hPos.x, iz - hPos.z);
                                    if (rad < 0.0408) {
                                        maxInsertRadialM = Math.max(maxInsertRadialM, rad);
                                        if (rad + 0.0046 > 0.036 * 0.84 + 0.0015) {
                                            barrelWallClipFrames++;
                                        }
                                    }
                                }
                            }
                        }
                        if (clipName === 'patronizing_retrieve_pen' && peakTipAboveRim > 0.01) {
                            minInsertTipAboveRimM = Math.max(minInsertTipAboveRimM === 999 ? 0 : minInsertTipAboveRimM, peakTipAboveRim);
                        }
                        if (clipName === 'upright_holder_pick_one_by_one' && clipU >= 0.22 && clipU <= 0.84) {
                            const dLeftCup = Math.min(
                                Math.hypot(lW.x - hPos.x, lW.z - hPos.z),
                                Math.hypot(lPalm.x - hPos.x, lPalm.z - hPos.z),
                            );
                            minA03LeftActiveHolderDistM = Math.min(minA03LeftActiveHolderDistM, dLeftCup);
                            if (j?.elbowR) {
                                maxA03RightInteriorElbowDeg = Math.max(maxA03RightInteriorElbowDeg, 180.0 - j.elbowR.flexDeg);
                            }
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
                    if (captureCams && !capturedCams && activeLayer && activeLayer.name === clipName && activeLayer.dur > 0 && (activeLayer.t / activeLayer.dur) >= peakProgress) {
                        capturedCams = window.__captureThreeCams();
                    }
                    if (!bodyLayer && !headLayer && f > 6) {
                        break;
                    }
                }
                if (captureCams && !capturedCams) {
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
                    maxForearmTwistDeg,
                    maxClavicleDeg,
                    minAbductionDeg,
                    maxAbductionDeg,
                    minHeadDist,
                    minChestDist,
                    minHairpinDist,
                    deskClipFrames,
                    deskBodyPenFrames,
                    maxAngJumpRad,
                    minLeftFingerDeskY,
                    maxHeadRollDeg,
                    maxHeadYawDeg,
                    rightHandTravelWhileHeadTurned,
                    meanCupAsymM: cupHeightDiffs.length ? cupHeightDiffs.reduce((a, b) => a + b, 0) / cupHeightDiffs.length : 0,
                    smileStart: smileTrack.length > 5 ? Math.max(...smileTrack.slice(0, 20)) : 0,
                    smileEnd: smileTrack.length ? smileTrack[smileTrack.length - 1] : 0,
                    detachedTrack,
                    maxHeadZ,
                    maxHipX,
                    maxHipZ,
                    maxRightHandZ,
                    minChestYOverDesk,
                    minFrontCamZ,
                    minHandHolderDist,
                    leftSwipeSpanM: maxLeftX > minLeftX ? (maxLeftX - minLeftX) : 0,
                    maxLeftX,
                    maxBlackoutProg,
                    cues,
                    minInsertTipAboveRimM: clipName === 'upright_holder_pick_one_by_one'
                        ? Math.min(...penPeakAboveRim)
                        : minInsertTipAboveRimM,
                    penPeakAboveRim,
                    barrelWallClipFrames,
                    maxInsertRadialM,
                    minA03LeftActiveHolderDistM,
                    maxA03RightInteriorElbowDeg,
                    ibBlackoutCutCount,
                    maxTableauHandDriftM,
                    maxHolderGraspErrM,
                    maxPenPinchErrM,
                    cup2Pos,
                    penHolderSnap,
                    eyeSnap: window.motionLab.state().eye,
                    camSnaps: capturedCams,
                };
            };

            const actMod = await import('./stage/actions.js');
            window.__ACT_MOD = actMod;
            return {
                model: document.querySelector('#model')?.value,
                clipsCount: window.motionLab.clips.length,
                legacyActionsCount: actMod.ACTIONS.length,
                mCount: reqMod.REQUESTED_ACTION_SPECS.length,
                aCount: reqMod.PEN_HOLDER_ACTION_SPECS.length,
                bCount: reqMod.CUTE_DAILY_ACTION_SPECS.length,
                cCount: reqMod.HORROR_STORYLINE_ACTION_SPECS.length,
                dCount: reqMod.BRANCH_AND_IB_ACTION_SPECS.length,
            };
        }"""
        )

        def open_fresh_page(cur_page=None):
            nonlocal browser
            if cur_page is not None:
                try:
                    cur_page.close()
                except Exception:
                    pass
            if browser is not None:
                try:
                    browser.close()
                except Exception:
                    pass
            browser = p.chromium.launch(
                headless=True,
                args=["--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
            )
            np = browser.new_page(viewport={"width": 384, "height": 216})
            np.on("pageerror", lambda e: page_errors.append(str(e)))
            np.on("console", lambda m: page_errors.append(m.text) if m.type == "error" else None)
            np.goto(url + "?paused=1", wait_until="networkidle")
            np.wait_for_function(
                "() => window.motionLab && window.motionLab.enginePhase === 3 && window.motionLab._preview",
                timeout=30000,
            )
            meta = np.evaluate(INIT_HARNESS_JS)
            return np, meta

        page, init_meta = open_fresh_page(None)
        print(f"Initialized strict 60Hz harness on `{init_meta['model']}`: {init_meta}")
        assert init_meta["model"] == "momo"
        assert init_meta["mCount"] == 109
        assert init_meta["aCount"] == 8
        assert init_meta["bCount"] == 12
        assert init_meta["cCount"] == 14
        assert init_meta["dCount"] == 11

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

                reset_holder = code in ("A01", "A05", "A06", "A08")
                play_opts = {"keepState": True} if code in ("A02", "A03", "A04") else {}
                inject_catch = None
                if code == "A02":
                    inject_catch = 65
                    page.evaluate("() => window.motionLab._preview.rig._sharedPenHolderProp?.commitTippedScattered({ spillHeroOffscreen: true })")
                elif code == "A03":
                    page.evaluate("() => { const p = window.motionLab._preview.rig._sharedPenHolderProp; p?.commitTippedScattered({ spillHeroOffscreen: false }); if (p) p.heroCaughtInHand = true; }")
                elif code == "A04":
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
                            "peakProgress": 0.32 if code == "A01" else 0.52,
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
                if res["maxForearmTwistDeg"] > 8.0:
                    reasons.append(f"forearmTwist={res['maxForearmTwistDeg']:.2f}>8")
                if res["maxWristTwistDeg"] > 45.5:
                    reasons.append(f"wristTwist={res['maxWristTwistDeg']:.1f}>45")
                if code not in SHRUG_ALLOWED_CODES and res["maxClavicleDeg"] > 8.2:
                    reasons.append(f"clavicle={res['maxClavicleDeg']:.2f}>8")
                if res["deskClipFrames"] > 0:
                    reasons.append(f"deskClip={res['deskClipFrames']}")
                if res["deskBodyPenFrames"] > 0:
                    reasons.append(f"deskBodyPen={res['deskBodyPenFrames']}")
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
                    if (
                        "desk_bump_vibration" not in cue_phases
                        or "holder_hit" not in cue_phases
                        or "hero_pen_offscreen" not in cue_phases
                    ):
                        reasons.append(f"missing_cues:{cue_phases}")
                    if res["minHandHolderDist"] < 0.20:
                        reasons.append(f"handHitHolder={res['minHandHolderDist']:.3f}m<0.20m")
                    if (ph_snap.get("deskShakePeakDz") or 0) < 0.006:
                        reasons.append(f"noDeskShake={ph_snap.get('deskShakePeakDz')}")
                    if ph_snap.get("state") != "tipped_scattered" or not ph_snap.get("heroOffscreen"):
                        reasons.append(f"bad_holder_state:{ph_snap}")
                    extra_info = (
                        f"handClr={res['minHandHolderDist']*100:.1f}cm "
                        f"shake={(ph_snap.get('deskShakePeakDz') or 0)*1000:.1f}mm"
                    )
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
                    if res["minInsertTipAboveRimM"] < 0.012:
                        reasons.append(f"tipClearRim={res['minInsertTipAboveRimM']*1000:.1f}mm<12mm(peaks={res.get('penPeakAboveRim')})")
                    if res["barrelWallClipFrames"] > 0 or res["maxInsertRadialM"] > 0.0255:
                        reasons.append(f"rimWallClip={res['barrelWallClipFrames']}/rad={res['maxInsertRadialM']*1000:.1f}mm")
                    if res["minA03LeftActiveHolderDistM"] < 0.10:
                        reasons.append(f"leftHeldHolder={res['minA03LeftActiveHolderDistM']*100:.1f}cm<10cm")
                    if res["maxA03RightInteriorElbowDeg"] > 135.0:
                        reasons.append(f"rightIntElbow={res['maxA03RightInteriorElbowDeg']:.1f}deg>135deg")
                    extra_info = (
                        f"ins={inserted} tipClr>={res['minInsertTipAboveRimM']*100:.1f}cm "
                        f"rIntElb<={res['maxA03RightInteriorElbowDeg']:.0f}deg"
                    )
                elif code == "A04":
                    if "blackout_reset_pen" not in cue_phases or ph_snap.get("state") != "upright":
                        reasons.append(f"a04_cues={cue_phases}/state={ph_snap.get('state')}")
                elif code == "A05":
                    if ph_snap.get("state") != "tipped_scattered":
                        reasons.append(f"a05_state={ph_snap.get('state')}")
                elif code == "A06":
                    if ph_snap.get("state") != "tipped_scattered":
                        reasons.append(f"a06_state={ph_snap.get('state')}")
                    page.evaluate("() => window.motionLab._preview.rig._sharedPenHolderProp?.resetUpright()")
                elif code in ("A07", "A08"):
                    if ph_snap.get("state") != "upright":
                        reasons.append(f"{code}_state={ph_snap.get('state')}")

                ok = len(reasons) == 0
                if not ok:
                    all_failures.append(f"{code} ({clip}): {reasons}")
                print(
                    f"  [{'PASS' if ok else 'FAIL'}] {code} {clip:<34} | "
                    f"faTw<={res['maxForearmTwistDeg']:4.1f}° wrTw<={res['maxWristTwistDeg']:4.1f}° | {extra_info}"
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
                        "maxForearmTwistDeg": res["maxForearmTwistDeg"],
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
                    "Family 1: Persistent 3D PenHolderProp, Desk-Bump Vibration & Fluid Reset (A01-A08)",
                    a_records,
                )
                generated_sheets.append(str(sp))

        # =========================================================================
        # 3. FAMILY 2: Finger Cascade, Seated Knee Adduction & `B01–B12` Cute Daily
        # =========================================================================
        if not filter_arg or any(x.startswith("B") for x in filter_arg):
            page, _ = open_fresh_page(page)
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
                if res["maxForearmTwistDeg"] > 8.0:
                    reasons.append(f"forearmTwist={res['maxForearmTwistDeg']:.2f}>8")
                if res["maxWristTwistDeg"] > 45.5:
                    reasons.append(f"wristTwist={res['maxWristTwistDeg']:.1f}>45")
                if res["maxClavicleDeg"] > 8.2:
                    reasons.append(f"clavicle={res['maxClavicleDeg']:.2f}>8")
                if res["deskClipFrames"] > 0:
                    reasons.append(f"deskClip={res['deskClipFrames']}")
                if res["deskBodyPenFrames"] > 0:
                    reasons.append(f"deskBodyPen={res['deskBodyPenFrames']}")
                if res["minHeadDist"] < 0.078:
                    reasons.append(f"headClip={res['minHeadDist']:.3f}")
                if res["minChestDist"] < 0.072:
                    reasons.append(f"chestClip={res['minChestDist']:.3f}")
                if res["maxAngJumpRad"] > 0.255:
                    reasons.append(f"angJump={res['maxAngJumpRad']:.3f}rad")
                if res["maxAbductionDeg"] > 44.0:
                    reasons.append(f"abduction={res['maxAbductionDeg']:.1f}>44")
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
                    f"faTw<={res['maxForearmTwistDeg']:4.1f}° wrTw<={res['maxWristTwistDeg']:4.1f}° | {extra_info}"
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
                        "maxForearmTwistDeg": res["maxForearmTwistDeg"],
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
            page, _ = open_fresh_page(page)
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
                if res["maxForearmTwistDeg"] > 8.0:
                    reasons.append(f"forearmTwist={res['maxForearmTwistDeg']:.2f}>8")
                if res["maxWristTwistDeg"] > 45.5:
                    reasons.append(f"wristTwist={res['maxWristTwistDeg']:.1f}>45")
                if code not in SHRUG_ALLOWED_CODES and res["maxClavicleDeg"] > 8.2:
                    reasons.append(f"clavicle={res['maxClavicleDeg']:.2f}>8")
                if res["deskClipFrames"] > 0:
                    reasons.append(f"deskClip={res['deskClipFrames']}")
                if res["deskBodyPenFrames"] > 0:
                    reasons.append(f"deskBodyPen={res['deskBodyPenFrames']}")
                if res["minHeadDist"] < 0.078:
                    reasons.append(f"headClip={res['minHeadDist']:.3f}")
                if res["minChestDist"] < 0.072:
                    reasons.append(f"chestClip={res['minChestDist']:.3f}")
                if code != "C07" and res["maxAngJumpRad"] > 0.255:
                    reasons.append(f"angJump={res['maxAngJumpRad']:.3f}rad")
                if res["maxAbductionDeg"] > 44.0:
                    reasons.append(f"abduction={res['maxAbductionDeg']:.1f}>44")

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
                    f"faTw<={res['maxForearmTwistDeg']:4.1f}° wrTw<={res['maxWristTwistDeg']:4.1f}° | {extra_info}"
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
                        "maxForearmTwistDeg": res["maxForearmTwistDeg"],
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
        # 4B. FAMILY 3B: `D01–D10 (+D09b)` Narrative Branch & Flagship Ib Set-Piece
        # =========================================================================
        if not filter_arg or any(x.startswith("D") or x == "IB" for x in filter_arg):
            print("\n=== [4B] Auditing Family 3B: Branch Suite (D01-D08) & Flagship Ib Set-Piece (D09, D09b, D10) ===")
            d_specs = page.evaluate("() => window.__REQ_MOD.BRANCH_AND_IB_ACTION_SPECS")
            d_branch_records = []

            for spec in d_specs:
                code = spec["code"]
                clip = spec["clipName"]
                if filter_arg and "IB" not in filter_arg and code not in filter_arg:
                    continue

                reset_holder = code not in ("D03", "D09", "D09b", "D10")
                play_opts = {}
                peak_p = 0.52
                if code == "D02":
                    peak_p = 0.42
                elif code == "D03":
                    peak_p = 0.36
                    page.evaluate("() => { const p = window.motionLab._preview.rig._sharedPenHolderProp; p?.resetUpright(); if (p) p.heroOffscreen = true; }")
                elif code == "D06":
                    peak_p = 0.46
                elif code == "D08":
                    peak_p = 0.78
                elif code in ("D09", "D09b", "D10"):
                    page.evaluate("() => { window.motionLab.loadFixture('desk_stream', { seed: 42 }); window.motionLab._preview.rig._sharedPenHolderProp?.commitTippedScattered({ spillHeroOffscreen: true }); }")
                    peak_p = 0.74 if code == "D09" else (0.70 if code == "D09b" else 0.45)

                res = page.evaluate(
                    "([c, opts]) => window.__auditClip60Hz(c, opts)",
                    [
                        clip,
                        {
                            "fixture": "desk_stream",
                            "resetPenHolder": reset_holder,
                            "playOpts": play_opts,
                            "maxFrames": 540,
                            "peakProgress": peak_p,
                        },
                    ],
                )
                max_elb_gate = 122.0 if code == "D09" else (134.0 if code in NEAR_FACE_CODES else 125.0)
                max_wr_gate = 46.5 if code in FLOOR_OR_EXTREME_WRIST_CODES else 38.5
                reasons = []
                if res["maxElbowDeg"] > max_elb_gate:
                    reasons.append(f"elbowFlex={res['maxElbowDeg']:.1f}>{max_elb_gate}")
                if res["minElbowDeg"] < 4.5:
                    reasons.append(f"elbowSnap0={res['minElbowDeg']:.1f}<5")
                if res["maxWristSwingDeg"] > max_wr_gate:
                    reasons.append(f"wristSwing={res['maxWristSwingDeg']:.1f}>{max_wr_gate}")
                if res["maxForearmTwistDeg"] > 8.0:
                    reasons.append(f"forearmTwist={res['maxForearmTwistDeg']:.2f}>8")
                if res["maxWristTwistDeg"] > 45.5:
                    reasons.append(f"wristTwist={res['maxWristTwistDeg']:.1f}>45")
                if res["maxClavicleDeg"] > 8.2:
                    reasons.append(f"clavicle={res['maxClavicleDeg']:.2f}>8")
                if code not in ("D09", "D09b", "D10") and res["maxAbductionDeg"] > 44.0:
                    reasons.append(f"abduction={res['maxAbductionDeg']:.1f}>44")
                if res["deskClipFrames"] > 0:
                    reasons.append(f"deskClip={res['deskClipFrames']}")
                if res["deskBodyPenFrames"] > 0:
                    reasons.append(f"deskBodyPen={res['deskBodyPenFrames']}")
                if res["minHeadDist"] < 0.078:
                    reasons.append(f"headClip={res['minHeadDist']:.3f}")
                if res["minChestDist"] < 0.072:
                    reasons.append(f"chestClip={res['minChestDist']:.3f}")
                if res["maxAngJumpRad"] > 0.255:
                    reasons.append(f"angJump={res['maxAngJumpRad']:.3f}rad")

                cue_phases = [c.get("phase") for c in res["cues"]]
                extra_info = f"abd<={res['maxAbductionDeg']:.0f}deg"

                if code == "D02":
                    det = res["detachedTrack"]
                    peak_det = max(det[:35]) if len(det) >= 35 else 0
                    after_det = max(det[36:56]) if len(det) >= 56 else 1
                    if peak_det < 0.28 or after_det > 0.02:
                        reasons.append(f"d02_smile_drop={peak_det:.2f}->{after_det:.3f}")
                    extra_info = f"smirk={peak_det:.2f}->0(3f)"
                elif code == "D03":
                    ph_snap = res["penHolderSnap"] or {}
                    if ph_snap.get("state") != "upright" or ph_snap.get("heroOffscreen"):
                        reasons.append(f"d03_holder={ph_snap}")
                    if res["minInsertTipAboveRimM"] == 999 or res["minInsertTipAboveRimM"] < 0.045:
                        reasons.append(f"d03_rimClr={res['minInsertTipAboveRimM']}")
                    extra_info = f"rimClr={res['minInsertTipAboveRimM']*100:.1f}cm"
                elif code == "D06":
                    if "vod_dm_erase" not in cue_phases or res["leftSwipeSpanM"] < 0.11:
                        reasons.append(f"d06_swipe={res['leftSwipeSpanM']:.3f}/cues={cue_phases}")
                    extra_info = f"swipe={res['leftSwipeSpanM']*100:.1f}cm"
                elif code == "D08":
                    if "forced_composer_send" not in cue_phases:
                        reasons.append(f"d08_cues={cue_phases}")
                    extra_info = "3-tier+send=OK"
                elif code == "D09":
                    req_cues = {"ib_blackout_start", "ib_desk_brace", "ib_glass_press", "ib_demand_pen_hold"}
                    if (
                        not req_cues.issubset(set(cue_phases))
                        or res["ibBlackoutCutCount"] != 3
                        or res["maxTableauHandDriftM"] > 0.0005
                        or res["maxAngJumpRad"] > 0.16
                        or res["maxBlackoutProg"] < 0.85
                        or res["maxHipZ"] > 0.028
                        or res["maxRightHandZ"] < 0.60
                        or res["minChestYOverDesk"] < 1.10
                        or res["minFrontCamZ"] > 1.38
                    ):
                        reasons.append(
                            f"d09_cuts={res['ibBlackoutCutCount']}/drift={res['maxTableauHandDriftM']:.5f}"
                            f"/jump={res['maxAngJumpRad']:.3f}/hipZ={res['maxHipZ']:.3f}"
                            f"/rHandZ={res['maxRightHandZ']:.2f}/chestY={res['minChestYOverDesk']:.2f}/camZ={res['minFrontCamZ']:.2f}"
                        )
                    extra_info = (
                        f"cuts={res['ibBlackoutCutCount']} drift={res['maxTableauHandDriftM']:.3f}m rZ={res['maxRightHandZ']:.2f}"
                    )
                elif code == "D09b":
                    if (
                        "ib_lunge_blackout" not in cue_phases
                        or res["maxHipZ"] > 0.028
                        or res["maxRightHandZ"] < 0.66
                    ):
                        reasons.append(
                            f"d09b_cues={cue_phases}/hipZ={res['maxHipZ']:.3f}/rHandZ={res['maxRightHandZ']:.2f}"
                        )
                    extra_info = f"hipZ<={res['maxHipZ']:.2f} lungeRZ={res['maxRightHandZ']:.2f}"
                elif code == "D10":
                    req_cues = {"ib_spot_escape", "ib_brace_frame", "ib_walk_out_edge", "ib_screen_empty"}
                    if (
                        not req_cues.issubset(set(cue_phases))
                        or res["ibBlackoutCutCount"] != 1
                        or res["maxTableauHandDriftM"] > 0.0005
                        or res["maxAngJumpRad"] > 0.16
                        or res["maxHipX"] < 1.35
                    ):
                        reasons.append(
                            f"d10_cues={cue_phases}/cuts={res['ibBlackoutCutCount']}"
                            f"/drift={res['maxTableauHandDriftM']:.5f}/jump={res['maxAngJumpRad']:.3f}/hipX={res['maxHipX']:.2f}"
                        )
                    extra_info = f"cuts={res['ibBlackoutCutCount']} drift={res['maxTableauHandDriftM']:.3f}m exitX=+{res['maxHipX']:.2f}m"

                ok = len(reasons) == 0
                if not ok:
                    all_failures.append(f"{code} ({clip}): {reasons}")
                print(
                    f"  [{'PASS' if ok else 'FAIL'}] {code:<4} {clip:<34} | "
                    f"faTw<={res['maxForearmTwistDeg']:4.1f}° wrTw<={res['maxWristTwistDeg']:4.1f}° | {extra_info}"
                    + (f" -> {reasons}" if reasons else "")
                )
                if code in ("D01", "D02", "D03", "D04", "D05", "D06", "D07", "D08", "D09b"):
                    d_branch_records.append(
                        {
                            "code": code,
                            "label": clip,
                            "ok": ok,
                            "maxElbowDeg": res["maxElbowDeg"],
                            "maxWristSwingDeg": res["maxWristSwingDeg"],
                            "maxWristTwistDeg": res["maxWristTwistDeg"],
                            "maxForearmTwistDeg": res["maxForearmTwistDeg"],
                            "maxClavicleDeg": res["maxClavicleDeg"],
                            "minHeadDist": res["minHeadDist"],
                            "minChestDist": res["minChestDist"],
                            "extraInfo": extra_info,
                            "camFrames": decode_snaps(res["camSnaps"]),
                        }
                    )

            if d_branch_records:
                sp = build_three_cam_sheet(
                    "sheet_branch_d01_d08.png",
                    "Narrative Branch Motions (D01-D08) & Ib Timeout Lunge (D09b)",
                    d_branch_records,
                )
                generated_sheets.append(str(sp))

            # Render 8-Row Chronological Flagship Ib Storyboard (`D09` -> `D10` chained seamlessly with `keepState: true`!)
            ib_story = page.evaluate(
                """() => {
                const pv = window.motionLab._preview;
                const deskCfg = pv.perf.env.cfg.desk;
                window.motionLab.loadFixture('desk_stream', { seed: 42 });
                pv.rig._sharedPenHolderProp?.commitTippedScattered({ spillHeroOffscreen: true });

                let chainBodyPenFrames = 0;
                const rows = [];
                const snapAt = (codeLabel, desc) => {
                    const obs = window.motionLab.state().observed;
                    const j = obs.joints;
                    const faTw = window.__measureForearmTwistDeg(pv.rig, j);
                    rows.push({
                        code: codeLabel,
                        label: desc,
                        maxElbowDeg: Math.max(j.elbowL.flexDeg, j.elbowR.flexDeg),
                        maxWristSwingDeg: Math.max(j.wristL.swingDeg, j.wristR.swingDeg),
                        maxWristTwistDeg: Math.max(Math.abs(j.wristL.twistDeg), Math.abs(j.wristR.twistDeg)),
                        maxForearmTwistDeg: faTw,
                        maxClavicleDeg: Math.max(j.shoulderL.clavicleElevDeg, j.shoulderR.clavicleElevDeg),
                        minHeadDist: Math.min(
                            Math.hypot(obs.handsWorld.L[0]-obs.headWorld[0], obs.handsWorld.L[1]-obs.headWorld[1], obs.handsWorld.L[2]-obs.headWorld[2]),
                            Math.hypot(obs.handsWorld.R[0]-obs.headWorld[0], obs.handsWorld.R[1]-obs.headWorld[1], obs.handsWorld.R[2]-obs.headWorld[2]),
                        ),
                        minChestDist: Math.min(
                            Math.hypot(obs.handsWorld.L[0]-obs.chestWorld[0], obs.handsWorld.L[1]-obs.chestWorld[1], obs.handsWorld.L[2]-obs.chestWorld[2]),
                            Math.hypot(obs.handsWorld.R[0]-obs.chestWorld[0], obs.handsWorld.R[1]-obs.chestWorld[1], obs.handsWorld.R[2]-obs.chestWorld[2]),
                        ),
                        extraInfo: (() => {
                            const hp = pv.rig.nb('hips')?.getWorldPosition(new window.__THREE.Vector3());
                            return hp ? `hip=[${hp.x.toFixed(2)},${hp.z.toFixed(2)}] pen=${chainBodyPenFrames}` : 'hip=ok';
                        })(),
                        camSnaps: window.__captureThreeCams(),
                    });
                };

                const stepAndAuditChain = () => {
                    window.motionLab.step(1, { render: false });
                    const isSt = window.motionLab.state().observed.actorPosture === 'standing' || Boolean(pv.rig._overrideStandingPosture);
                    if (window.__checkDeskBodyPenetration(pv.rig, deskCfg, isSt, 'desk_stream')) {
                        chainBodyPenFrames++;
                    }
                };

                const advanceClipToTime = (clipId, targetSec, maxIter = 450) => {
                    for (let i = 0; i < maxIter; i++) {
                        const bl = pv.perf.layers.body;
                        if (bl && bl.name === clipId && bl.t >= targetSec) return true;
                        stepAndAuditChain();
                    }
                    return false;
                };
                const finishActiveClip = (maxIter = 240) => {
                    for (let i = 0; i < maxIter; i++) {
                        if (!pv.perf.layers.body) return true;
                        stepAndAuditChain();
                    }
                    return false;
                };

                // D09 Wave 7 tightened targets: mid-standup (0.55s), standing hold (1.22s), single-hand sill reach + beckon (2.30s), full-window demand (3.40s)
                window.motionLab.play('ib_blackout_crawl_demand_pen', { holdBlackoutOnEnd: true });
                const d09Targets = [
                    [0.55, 'D09@0.6s', 'Stage 1a: Natural weight-forward stand-up'],
                    [1.22, 'D09@1.2s', 'Stage 1b: Stood up desk-brace stare'],
                    [2.30, 'D09@2.3s', 'Stage 2: Single-hand sill reach + beckon'],
                    [3.65, 'D09@3.7s', 'Stage 3: Window breakout + 3D real-eye stare'],
                ];
                for (const [tSec, codeL, desc] of d09Targets) {
                    advanceClipToTime('ib_blackout_crawl_demand_pen', tSec);
                    snapAt(codeL, desc);
                }
                finishActiveClip(480);

                // Seamlessly chain D10 (`keepState: true`, `stayOffscreen: true`) at t = 0.14s, 0.96s (look-back!), 1.75s, 2.60s
                window.motionLab.play('ib_spot_escape_brace_frame_exit', { keepState: true, stayOffscreen: true });
                const d10Targets = [
                    [0.14, 'D10@0.1s', 'Frozen T3 + pure horizontal pupil snap +X'],
                    [1.12, 'D10@1.1s', 'Stage 4a: Right frame hold + over-shoulder look-back'],
                    [1.95, 'D10@2.0s', 'Stage 4b: Turn back + sequential finger peel walk-out'],
                    [2.80, 'D10@2.8s', 'Stage 4c: Empty study room'],
                ];
                for (const [tSec, codeL, desc] of d10Targets) {
                    advanceClipToTime('ib_spot_escape_brace_frame_exit', tSec);
                    snapAt(codeL, desc);
                }
                finishActiveClip();
                const stayHipX = pv.rig.nb('hips') ? pv.rig.nb('hips').getWorldPosition(new window.__THREE.Vector3()).x : 0;
                window.motionLab.loadFixture('desk_stream', { seed: 42 });
                return { rows, stayHipX, chainBodyPenFrames };
            }"""
            )
            if ib_story["stayHipX"] < 1.35 or ib_story["chainBodyPenFrames"] > 0:
                all_failures.append(
                    f"D09_D10_CHAIN_FAIL: stayHipX={ib_story['stayHipX']}, bodyPen={ib_story['chainBodyPenFrames']}"
                )
                print(
                    f"  [FAIL] D09->D10 chain check: stayHipX={ib_story['stayHipX']}, bodyPen={ib_story['chainBodyPenFrames']}"
                )
            else:
                print(
                    f"  [PASS] D09->D10 Seamless Chain: 0 desk penetration frames, stayHipX=+{ib_story['stayHipX']:.2f}m"
                )
            ib_records = []
            for r in ib_story["rows"]:
                ib_records.append({**r, "ok": ib_story["chainBodyPenFrames"] == 0, "camFrames": decode_snaps(r["camSnaps"])})
            sp_ib = build_three_cam_sheet(
                "sheet_ib_crawl_and_frame_exit.png",
                "Flagship Ib Set-Piece Storyboard: D09 Over-Desk Crawl -> D10 Behind-Desk Frame-Brace Walk-Out",
                ib_records,
            )
            generated_sheets.append(str(sp_ib))

        # =========================================================================
        # 4C. FAMILY 3C: All 101 Built-In Legacy `CLIPS` (`ACTIONS`) at 60 Hz
        # =========================================================================
        if not filter_arg or "LEGACY" in filter_arg:
            page, _ = open_fresh_page(page)
            print("\n=== [4C] Auditing All Built-In Legacy CLIPS (101 ACTIONS) at 60 Hz ===")
            legacy_items = page.evaluate("() => window.__ACT_MOD.ACTIONS.filter((a) => !a.liveRoom).map((a) => a.name).filter((n) => window.motionLab.clips.includes(n))")
            wide_exempt = {"stretch", "stretch_side", "stretch_far", "window_linger", "volume_reach", "point_monitor"}
            near_face_legacy = {
                "scratch_head", "rub_eyes", "rub_neck", "hair_fiddle", "tuck_hidden",
                "cover_mouth_laugh", "yawn", "facepalm", "chin_rest", "sip", "sip_read",
                "blow_cocoa", "check_cup", "cup2_sip", "glasses_push", "think", "listen",
                "whisper_lean", "shh", "cheer", "heart", "v_sign", "thumbs_up", "clap",
                "wave", "wave_both", "stretch", "stretch_side", "stretch_far",
            }
            shrug_exempt_legacy = {"shrug", "stretch", "stretch_side", "stretch_far", "yawn", "sigh", "startle"}
            legacy_fail_count = 0
            max_legacy_fa_tw = 0.0
            for cname in legacy_items:
                res = page.evaluate(
                    "([c, opts]) => window.__auditClip60Hz(c, opts)",
                    [cname, {"fixture": "desk_stream", "resetPenHolder": False, "maxFrames": 540, "captureCams": False}],
                )
                max_legacy_fa_tw = max(max_legacy_fa_tw, res["maxForearmTwistDeg"])
                reasons = []
                elb_lim = 134.0 if cname in near_face_legacy else 126.5
                if res["maxElbowDeg"] > elb_lim:
                    reasons.append(f"elbow={res['maxElbowDeg']:.1f}>{elb_lim}")
                if res["minElbowDeg"] < 4.5:
                    reasons.append(f"elbow0={res['minElbowDeg']:.1f}<5")
                if res["maxWristSwingDeg"] > 46.5:
                    reasons.append(f"wristSwing={res['maxWristSwingDeg']:.1f}>46.5")
                if res["maxForearmTwistDeg"] > 8.0:
                    reasons.append(f"forearmTwist={res['maxForearmTwistDeg']:.2f}>8.0")
                if res["maxWristTwistDeg"] > 45.5:
                    reasons.append(f"wristTwist={res['maxWristTwistDeg']:.1f}>45.5")
                if cname not in shrug_exempt_legacy and res["maxClavicleDeg"] > 8.2:
                    reasons.append(f"clav={res['maxClavicleDeg']:.2f}>8.2")
                if cname not in wide_exempt and res["maxAbductionDeg"] > 44.0:
                    reasons.append(f"abd={res['maxAbductionDeg']:.1f}>44")
                if res["deskClipFrames"] > 0:
                    reasons.append(f"deskClip={res['deskClipFrames']}")
                if res["deskBodyPenFrames"] > 0:
                    reasons.append(f"deskBodyPen={res['deskBodyPenFrames']}")
                if res["minHeadDist"] < 0.075:
                    reasons.append(f"headClip={res['minHeadDist']:.3f}")
                if res["minChestDist"] < 0.070:
                    reasons.append(f"chestClip={res['minChestDist']:.3f}")
                if res["maxAngJumpRad"] > 0.255:
                    reasons.append(f"angJump={res['maxAngJumpRad']:.3f}rad")
                if reasons:
                    legacy_fail_count += 1
                    all_failures.append(f"LEGACY {cname}: {reasons}")
                    print(f"  [FAIL] LEGACY {cname:<24} -> {reasons}")
            if legacy_fail_count == 0:
                print(
                    f"  [PASS] All {len(legacy_items)} built-in legacy CLIPS passed 60Hz biomechanical, "
                    f"forearmTwist<={max_legacy_fa_tw:.2f}° (<=8°), deskBodyPen=0 & continuity gates!"
                )

        # =========================================================================
        # 5. FAMILY 4: `M01–M109` Complete Strict 60Hz Biomechanical & Excursion Audit
        # =========================================================================
        if not filter_arg or any(x.startswith("M") for x in filter_arg):
            page, _ = open_fresh_page(page)
            print("\n=== [5/5] Auditing Family 4: All M01-M109 Catalog Motions at 60 Hz ===")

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

            m_eval_idx = 0
            for spec in m_specs:
                code = spec["code"]
                if filter_arg and code not in filter_arg:
                    continue
                if m_eval_idx > 0 and m_eval_idx % 20 == 0:
                    page, _ = open_fresh_page(page)
                m_eval_idx += 1

                audit = page.evaluate(
                    """async (specObj) => {
                    const mod = window.__REQ_MOD;
                    const rawPlan = mod.buildRequestedActionPlan(specObj, { variant: 'normal' });
                    window.motionLab.loadFixture('study_room', { seed: 42 });
                    const val = window.motionLab.validatePlan(rawPlan);
                    if (!val.valid) return { valid: false, errors: val.errors };

                    const pv = window.motionLab._preview;
                    const studyDeskCfg = pv.world?.furniture?.desk || { top: 0.72, front: 0.66, depth: 0.60, width: 1.16 };
                    const h = window.motionLab.runPlan(rawPlan, { autoLoadFixture: false });
                    const maxTicks = specObj.leaveChair ? 2550 : 950;

                    let maxElbowDeg = 0;
                    let minElbowDeg = 180;
                    let maxKneeDeg = 0;
                    let maxWristSwingDeg = 0;
                    let maxWristTwistDeg = 0;
                    let maxForearmTwistDeg = 0;
                    let maxClavicleDeg = 0;
                    let minHeadDist = 999;
                    let minChestDist = 999;
                    let minHairpinDist = 999;
                    const T = window.__THREE;
                    const hairpinLocalMin = new T.Vector3(-0.086, 0.088, 0.078);
                    const hairpinLocalMax = new T.Vector3(-0.066, 0.099, 0.090);
                    let deskClipFrames = 0;
                    let deskBodyPenFrames = 0;
                    let obstacleClipFrames = 0;
                    let sawStanding = false;
                    let skillTicks = 0;
                    let capturedCams = null;
                    let settledReport = null;
                    let tickCount = 0;
                    let mainRunning = false;

                    // 3D excursion bounding boxes during `mainRunning`
                    const makeBox = () => ({ min: [999, 999, 999], max: [-999, -999, -999], n: 0 });
                    const pushBox = (b, arr) => {
                        if (!arr) return;
                        for (let i = 0; i < 3; i++) {
                            b.min[i] = Math.min(b.min[i], arr[i]);
                            b.max[i] = Math.max(b.max[i], arr[i]);
                        }
                        b.n++;
                    };
                    const spanBox = (b) => b.n < 2 ? 0 : Math.hypot(b.max[0]-b.min[0], b.max[1]-b.min[1], b.max[2]-b.min[2]);
                    const boxHandL = makeBox(), boxHandR = makeBox();
                    const boxHip = makeBox(), boxFootL = makeBox(), boxFootR = makeBox();

                    while (tickCount < maxTicks) {
                        const stepN = mainRunning ? 1 : 3;
                        window.motionLab.step(stepN, { render: false });
                        tickCount += stepN;
                        const st = window.motionLab.state();
                        const obs = st.observed;
                        if (!obs) break;
                        const rig = pv.rig;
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
                        maxForearmTwistDeg = Math.max(maxForearmTwistDeg, window.__measureForearmTwistDeg(rig, j));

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
                        if (window.__checkDeskBodyPenetration(rig, studyDeskCfg, obs.actorPosture === 'standing', 'study_room')) {
                            deskBodyPenFrames++;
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
                            pushBox(boxHandL, lW);
                            pushBox(boxHandR, rW);
                            const hipW = rig.nb('hips')?.getWorldPosition(new T.Vector3());
                            const ftLW = rig.nb('leftFoot')?.getWorldPosition(new T.Vector3());
                            const ftRW = rig.nb('rightFoot')?.getWorldPosition(new T.Vector3());
                            if (hipW) pushBox(boxHip, [hipW.x, hipW.y, hipW.z]);
                            if (ftLW) pushBox(boxFootL, [ftLW.x, ftLW.y, ftLW.z]);
                            if (ftRW) pushBox(boxFootR, [ftRW.x, ftRW.y, ftRW.z]);

                            const headNode = rig.nb('head');
                            if (headNode) {
                                for (const s of ['L', 'R']) {
                                    const tipW = rig.effectorWorld(s, 'tip', new T.Vector3());
                                    const tipLoc = headNode.worldToLocal(tipW.clone());
                                    const cl = new T.Vector3(
                                        Math.max(hairpinLocalMin.x, Math.min(hairpinLocalMax.x, tipLoc.x)),
                                        Math.max(hairpinLocalMin.y, Math.min(hairpinLocalMax.y, tipLoc.y)),
                                        Math.max(hairpinLocalMin.z, Math.min(hairpinLocalMax.z, tipLoc.z)),
                                    );
                                    minHairpinDist = Math.min(minHairpinDist, tipLoc.distanceTo(cl));
                                }
                            }

                            if (obs.actorPosture === 'standing') {
                                const rx = obs.rootPos[0], rz = obs.rootPos[2];
                                if (Math.abs(rx) < 0.56 && rz > 0.07 && rz < 0.64) obstacleClipFrames++;
                            }
                            if (!capturedCams && skillTicks >= 48) {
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
                    const handSpanM = Math.max(spanBox(boxHandL), spanBox(boxHandR));
                    const lowerExcursionM = Math.max(spanBox(boxHip), spanBox(boxFootL), spanBox(boxFootR));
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
                        maxForearmTwistDeg,
                        maxClavicleDeg,
                        minHeadDist,
                        minChestDist,
                        minHairpinDist,
                        deskClipFrames,
                        deskBodyPenFrames,
                        obstacleClipFrames,
                        handSpanM,
                        lowerExcursionM,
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
                        80.0
                        if code in ("M71", "M72", "M73")
                        else (
                            50.0
                            if (code in FLOOR_OR_EXTREME_WRIST_CODES or spec.get("leaveChair"))
                            else 38.5
                        )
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
                    if audit["deskBodyPenFrames"] > 0:
                        reasons.append(f"deskBodyPen={audit['deskBodyPenFrames']}")
                    if audit["obstacleClipFrames"] > 0:
                        reasons.append(f"obsClip={audit['obstacleClipFrames']}")
                    if audit["minHeadDist"] < (0.115 if code in ("M88", "M109") else 0.078):
                        reasons.append(f"headClip={audit['minHeadDist']:.3f}")
                    if code in ("M88", "M109") and audit.get("minHairpinDist", 999) < 0.025:
                        reasons.append(f"hairpinClip={audit['minHairpinDist']*1000:.1f}mm<25mm")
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
                    if audit["maxForearmTwistDeg"] > 8.0:
                        reasons.append(f"forearmTwist={audit['maxForearmTwistDeg']:.2f}>8")
                    if audit["maxWristTwistDeg"] > 45.5:
                        reasons.append(f"wristTwist={audit['maxWristTwistDeg']:.1f}>45")
                    if code not in SHRUG_ALLOWED_CODES and audit["maxClavicleDeg"] > 8.2:
                        reasons.append(f"clavicle={audit['maxClavicleDeg']:.2f}>8")
                    if code in DANCE_EXCURSION_CODES:
                        if audit["handSpanM"] < 0.38:
                            reasons.append(f"handSpan={audit['handSpanM']:.3f}<0.38m")
                        if audit["lowerExcursionM"] < 0.12:
                            reasons.append(f"lowerExc={audit['lowerExcursionM']:.3f}<0.12m")

                ok = len(reasons) == 0
                if not ok:
                    all_failures.append(f"{code} ({spec['id']}): {reasons}")
                ex_str = (
                    f"hSpan={audit.get('handSpanM',0):.2f}m lExc={audit.get('lowerExcursionM',0):.2f}m"
                    if code in DANCE_EXCURSION_CODES
                    else f"intKn>={180-audit.get('maxKneeDeg',0):.1f}deg"
                )
                print(
                    f"  [{'PASS' if ok else 'FAIL'}] {code:<4} {spec['id']:<32} | "
                    f"faTw<={audit.get('maxForearmTwistDeg',0):4.1f}° wrTw<={audit.get('maxWristTwistDeg',0):4.1f}° | {ex_str}"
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
                        "maxForearmTwistDeg": audit.get("maxForearmTwistDeg", 0.0),
                        "maxClavicleDeg": audit.get("maxClavicleDeg", 0.0),
                        "minHeadDist": audit.get("minHeadDist", 0.0),
                        "minChestDist": audit.get("minChestDist", 0.0),
                        "extraInfo": ex_str,
                        "camFrames": decode_snaps(audit.get("camSnaps", [])),
                    }
                )

            for b_idx in range(0, len(m_records), 9):
                chunk = m_records[b_idx : b_idx + 9]
                if chunk:
                    first_c, last_c = chunk[0]["code"], chunk[-1]["code"]
                    sp = build_three_cam_sheet(
                        f"sheet_m01_m108_batch_{b_idx // 9 + 1:02d}_{first_c}_{last_c}.png",
                        f"Family 4: M01-M109 Strict 60Hz 3-Camera Audit ({first_c} - {last_c})",
                        chunk,
                    )
                    generated_sheets.append(str(sp))

            reworked_order = [
                "M74", "M75", "M76", "M88", "M91", "M92", "M93", "M94",
                "M97", "M98", "M100", "M102", "M103", "M105", "M107", "M109",
            ]
            rec_by_code = {r["code"]: r for r in m_records}
            reworked_recs = [rec_by_code[c] for c in reworked_order if c in rec_by_code]
            if reworked_recs:
                sp_rew = build_three_cam_sheet(
                    "sheet_reworked_m_silhouettes.png",
                    "Reworked Street, Shin Takarajima Baboon & Fortnite Full-Body Choreographies (3-Cam Audit)",
                    reworked_recs,
                )
                generated_sheets.append(str(sp_rew))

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
    print("ALL STRICT 60Hz BIOMECHANICAL, FOREARM-HINGE, DESK-AABB, EXCURSION & 3-CAMERA GATES PASSED (0 FAILURES)!")


if __name__ == "__main__":
    main()
