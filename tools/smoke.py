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
                    motionLab.step(240, {render:false});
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
            page.set_viewport_size({"width": 390, "height": 844})
            assert volume_control.is_visible()
            assert page.get_by_role("button", name="播放动作").is_visible()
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
