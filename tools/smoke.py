"""Load the built site in Chromium and exercise the real VRM performer."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent.parent
dist = root / "dist"
if not (dist / "index.html").is_file():
    raise SystemExit("Run python tools/build.py first.")

with ThreadingHTTPServer(
    ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=dist)
) as server:
    worker = Thread(target=server.serve_forever, daemon=True)
    worker.start()
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
            )
            page = browser.new_page(viewport={"width": 1280, "height": 900})
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
            page.goto(f"http://127.0.0.1:{server.server_port}/?clip=write_listen_briefly&paused=1")
            page.wait_for_function("Boolean(window.motionLab)")
            page.get_by_role("button", name="单帧").click()
            assert 0 < page.evaluate("motionLab.state().time") < 0.02
            page.evaluate("motionLab.step(70)")
            midway = page.evaluate("motionLab.state()")
            assert midway["body"] == "write_listen_briefly"
            assert any(event["detail"] == "listen" for event in midway["events"])
            page.evaluate("motionLab.step(160)")
            page.get_by_text("动作完成", exact=True).wait_for()
            events = page.evaluate("motionLab.state().events")
            assert [event["detail"] for event in events if event["name"] == "motionCue"] == [
                "listen", "resume"
            ]
            for clip, frames in [("nod", 120), ("sip", 540), ("page_turn", 240)]:
                result = page.evaluate(
                    """async ([clip, frames]) => {
                        const done = motionLab.play(clip);
                        motionLab.step(frames);
                        return await Promise.race([
                            done,
                            new Promise((resolve) => setTimeout(() => resolve(null), 2000)),
                        ]);
                    }""",
                    [clip, frames],
                )
                assert result == {"name": clip, "done": True}, result
                if clip == "sip":
                    names = page.evaluate("motionLab.state().events.map(event => event.name)")
                    assert "cupup" in names and "cupdown" in names, names
            # A held mug makes cancelClip defer cancellation until the mug lands.
            # This must also finish if the host never releases the invitation.
            cancelled = page.evaluate(
                """async () => {
                    const perf = motionLab._preview.perf;
                    const id = 'qbox_invite_t3';
                    let ready = 0, pushed = 0, result;
                    const off = perf.on('invite_ready', () => ready++);
                    perf.play(id, {now:true, force:true, control:{release:false},
                        onCupForward:()=>pushed++}).then(r=>{result=r;});
                    // Pen put-down can precede the invitation. Cancel only once the cup has actually arrived.
                    for (let frame = 0; frame < 360 && !pushed; frame++) motionLab.step(1, {render:false});
                    off();
                    const held = perf.layers.body?.name === id && perf.P.mugHeld > 0;
                    perf.cancelClip(id);
                    motionLab.step(210, {render:false});
                    await Promise.resolve();
                    return [ready, pushed, held, result?.done, perf.penInHand, perf.P.mugHeld];
                }"""
            )
            assert cancelled == [1, 1, True, False, True, 0], cancelled
            volume_control = page.get_by_role("slider", name="音量")
            mute = page.get_by_role("button", name="静音", exact=True)
            mute.click()
            assert volume_control.input_value() == "0"
            page.get_by_role("button", name="取消静音", exact=True).click()
            assert volume_control.input_value() == "80"
            volume = page.evaluate(
                """async () => {
                    const done = motionLab.play('volume_reach');
                    motionLab.step(1);
                    const first = motionLab.state().body;
                    const slider = document.querySelector('#stream-volume');
                    let dragged = false;
                    for (let i = 0; i < 30; i++) {
                        motionLab.step(15);
                        dragged ||= slider.disabled && slider.value > 0 && slider.value < 100;
                    }
                    const cues = motionLab.state().events
                        .filter(event => event.name === 'motionCue').map(event => event.detail);
                    return { first, cues, dragged, result: await done };
                }"""
            )
            assert volume == {
                "first": "pen_put",
                "cues": ["grip", "drag", "release"],
                "dragged": True,
                "result": {"name": "volume_reach", "done": True},
            }, volume
            assert volume_control.input_value() == "100"
            assert volume_control.is_enabled()
            volume_control.fill("53")
            interrupted = page.evaluate(
                """async () => {
                    const done = motionLab.play('volume_reach');
                    motionLab.step(100);
                    motionLab.play('nod');
                    motionLab.step(120);
                    return await done;
                }"""
            )
            assert interrupted == {"name": "volume_reach", "done": False}, interrupted
            assert volume_control.input_value() == "53"
            assert volume_control.is_enabled()
            for clip, phases in [
                ("player_mute_tap", ["tap", "tap"]),
                ("player_pause_stare", ["touch"]),
                ("player_control_rebuke", ["speak", "touch", "slam"]),
            ]:
                glass = page.evaluate(
                    """async id => {
                        const done = motionLab.play(id);
                        motionLab.step(680, {render:false});
                        const result = await Promise.race([done, new Promise(resolve => setTimeout(resolve, 2000))]);
                        const cues = motionLab.state().events.filter(event => event.name === 'motionCue');
                        const points = cues.filter(event => event.detail !== "speak").flatMap(({payload:p}) => p.palms
                            ? [p.palms.R, p.palms.L] : [[p.x,p.y]]);
                        const canvas = motionLab._preview.perf.env.renderer.domElement;
                        return [result?.done, cues.map(event => event.detail),
                            points.every(([x,y]) => x>0 && x<1 && y>0 && y<1),
                            canvas.style.transform];
                    }""", clip,
                )
                assert glass == [True, phases, True, ""], (clip, glass)
            page.set_viewport_size({"width": 1366, "height": 768})
            assert volume_control.is_visible()
            assert page.get_by_role("button", name="播放动作").is_visible()
            # --- 6-Gate Cloth, Torso-Skin & Desk-Edge Anti-Penetration Regression Suite ---
            page.set_viewport_size({"width": 1280, "height": 900})
            page.wait_for_timeout(80)
            page.select_option("#view", "front")
            cloth_gate = page.evaluate(
                """async () => {
                    const THREE = await import('./vendor/three/three.module.js');
                    const p = motionLab._preview, cfg = p.perf.env.cfg;
                    let topMesh = null, topMat = null, armSkinMat = null, torsoSkinMat = null;
                    const hemVerts = [], waistVerts = [];
                    p.rig.vrm.scene.traverse((o) => {
                        if (!o.isSkinnedMesh) return;
                        const ms = [].concat(o.material || []);
                        ms.forEach((m, mi) => {
                            if (!m) return;
                            if (m.name === 'Tops_01_CLOTH' && !topMat) {
                                topMesh = o;
                                topMat = m;
                                const grp = o.geometry.groups.find((g) => g.materialIndex === mi);
                                const idx = o.geometry.index, pos = o.geometry.attributes.position;
                                const seen = new Set();
                                for (let k = grp.start; k < grp.start + grp.count; k++) {
                                    const vi = idx ? idx.getX(k) : k;
                                    if (seen.has(vi)) continue;
                                    seen.add(vi);
                                    const y = pos.getY(vi);
                                    if (y >= 0.829 && y <= 0.865 && hemVerts.length < 96) hemVerts.push(vi);
                                    else if (y >= 1.00 && y <= 1.05 && waistVerts.length < 96) waistVerts.push(vi);
                                }
                            } else if (m.name === 'Body_00_SKIN') {
                                if (m.userData?.isTorsoSkin) torsoSkinMat = m;
                                else armSkinMat = m;
                            }
                        });
                    });
                    const occ = p.rig.deskMask;
                    const v = new THREE.Vector3(), hipsW = new THREE.Vector3();
                    const measureCloth = () => {
                        p.rig.vrm.scene.updateMatrixWorld(true);
                        p.rig.nb('hips').getWorldPosition(hipsW);
                        let minHemY = 999, maxHemR = 0, maxWaistR = 0;
                        for (const vi of hemVerts) {
                            topMesh.getVertexPosition(vi, v);
                            v.applyMatrix4(topMesh.matrixWorld);
                            if (v.y < minHemY) minHemY = v.y;
                            maxHemR = Math.max(maxHemR, Math.hypot(v.x - hipsW.x, v.z - hipsW.z));
                        }
                        for (const vi of waistVerts) {
                            topMesh.getVertexPosition(vi, v);
                            v.applyMatrix4(topMesh.matrixWorld);
                            maxWaistR = Math.max(maxWaistR, Math.hypot(v.x - hipsW.x, v.z - hipsW.z));
                        }
                        return { minHemY, flare: maxHemR - maxWaistR };
                    };
                    const cv = document.querySelector('#viewport canvas');
                    const cam = new THREE.PerspectiveCamera(30, cv.width / cv.height, 0.02, 25);
                    cam.position.set(...cfg.camera.pos);
                    cam.lookAt(...cfg.camera.look);
                    cam.updateMatrixWorld(true);
                    cam.updateProjectionMatrix();
                    const scv = document.createElement('canvas');
                    scv.width = cv.width; scv.height = cv.height;
                    const sctx = scv.getContext('2d');
                    const countTabletopLeakPixels = () => {
                        armSkinMat.visible = false; // her forearm may lie over these spots; only torso and cloth count
                        p.render();
                        armSkinMat.visible = true;
                        sctx.drawImage(cv, 0, 0);
                        let leaks = 0;
                        for (const x of [-0.04, -0.02, 0.0, 0.02, 0.04]) {
                            for (const z of [0.045, 0.070, 0.092]) {
                                const pt = new THREE.Vector3(x, cfg.desk.top, z).project(cam);
                                const px = Math.round((pt.x * 0.5 + 0.5) * (cv.width - 1));
                                const py = Math.round((-pt.y * 0.5 + 0.5) * (cv.height - 1));
                                const [r, g, b] = sctx.getImageData(px, py, 1, 1).data;
                                if (r > 128 && g > 108 && b > 102) leaks++;
                            }
                        }
                        return leaks;
                    };
                    p.render();
                    const frontTopClip = topMat?.clippingPlanes?.length ?? -1;
                    const frontTorsoSkinClip = torsoSkinMat?.clippingPlanes?.length ?? -1;
                    const frontArmSkinClip = armSkinMat?.clippingPlanes?.length ?? -1;
                    const frontOccVis = Boolean(occ && occ.visible);
                    const low = topMat.clippingPlanes[1];
                    const sharedCut = topMat.clipIntersection && torsoSkinMat.clipIntersection &&
                        topMat.clippingPlanes[0] === p.rig.deskPlane &&
                        torsoSkinMat.clippingPlanes[0] === p.rig.deskPlane &&
                        torsoSkinMat.clippingPlanes[1] === low &&
                        low.normal.y === 1 && Math.abs(low.constant + cfg.desk.top + .045) < 1e-6;
                    const plane = topMat?.clippingPlanes?.[0];
                    const rear = cfg.desk.front - cfg.desk.depth;
                    const rearDist = plane ? Math.abs(plane.distanceToPoint(new THREE.Vector3(cfg.desk.x, cfg.desk.top, rear))) : 999;
                    const aboveDist = plane ? plane.distanceToPoint(new THREE.Vector3(cfg.desk.x, cfg.desk.top + 1, rear)) : -1;

                    p.perf.recover();
                    p.perf.play('write');
                    motionLab.step(60);
                    const writeLeaks = countTabletopLeakPixels();

                    p.perf.recover();
                    p.perf.play('sip');
                    motionLab.step(75);
                    const seated = measureCloth();
                    const sipLeaks = countTabletopLeakPixels();

                    return {
                        frontTopClip, frontTorsoSkinClip, frontArmSkinClip, frontOccVis, sharedCut,
                        rearDist, aboveDist, seatedMinHemY: seated.minHemY,
                        deskTop: cfg.desk.top, flare: seated.flare, writeLeaks, sipLeaks,
                    };
                }"""
            )
            assert cloth_gate["frontTopClip"] == 2, f"Seated front view must clip Tops_01_CLOTH at desk rear edge: {cloth_gate}"
            assert cloth_gate["frontTorsoSkinClip"] == 2, f"Hidden torso skin must be split and clipped in sync with Tops_01_CLOTH: {cloth_gate}"
            assert cloth_gate["sharedCut"], f"Torso and shirt must share the desk edge and height planes: {cloth_gate}"
            assert cloth_gate["frontArmSkinClip"] <= 0, f"Visible arm/hand skin must never be clipped by torsoMask: {cloth_gate}"
            assert cloth_gate["frontOccVis"] is True, f"Front view must keep 3D rig.deskMask active: {cloth_gate}"
            assert cloth_gate["rearDist"] < 1e-4 and cloth_gate["aboveDist"] > 0.5, f"deskEdge plane misaligned: {cloth_gate}"
            assert cloth_gate["seatedMinHemY"] < cloth_gate["deskTop"] - 0.08, f"T-shirt hem lifted near/above deskTop: {cloth_gate}"
            assert cloth_gate["flare"] < 0.045, f"T-shirt bell-skirt flare regression detected: {cloth_gate}"
            assert cloth_gate["writeLeaks"] == 0 and cloth_gate["sipLeaks"] == 0, f"Torso/cloth tabletop penetration detected behind keyboard: {cloth_gate}"
            page.select_option("#view", "full_body")
            assert page.evaluate("""() => {
                const p = motionLab._preview;
                p.render();
                return !p.rig.deskMask.visible && p.rig.deskPlane.constant === 1000;
            }"""), "Full-body view must hide the desk mask, and the clothing cut with it"
            page.set_viewport_size({"width": 1366, "height": 768})
            page.select_option("#view", "desk")
            assert page.locator("#viewport canvas").is_visible()
            assert volume_control.is_hidden()
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
            assert not errors, errors
            browser.close()
    finally:
        server.shutdown()
        worker.join()

print("VRM smoke test passed.")
