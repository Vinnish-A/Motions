"""Validate the six independent Glory corridor layouts and capture sample views."""

from argparse import ArgumentParser
from base64 import b64decode
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright
from glory_rooms import Local, ROOT


def verify(browser, url, args):
    page = browser.new_page(viewport={"width": args.width, "height": round(args.width * 9 / 16)})
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
    try:
        page.goto(url, wait_until="commit")
        page.wait_for_function("window.hallLab !== undefined", timeout=60000)
        page.evaluate("""async ()=>{
            const T=await import('three');
            const {WASHROOM:W}=await import('./fixtures/glory/washroom.mjs');
            const {hall}=hallLab;
            hall.setFloor(1);
            hall.setMailbox(0);
            const handle=hall.mailGrip();
            hall.setMailbox(1);
            const open=hall.mailGrip();
            if(Math.abs(handle.x+1.693)>.01||Math.abs(handle.y-1.215)>.01||Math.abs(handle.z+1.314)>.01||open.z<handle.z+.21)
                throw new Error('Check the lock position and hinge');
            hall.setMailbox(0);
            for(let i=-1; i<=9; i++) hall.setKeypad(i);
            for(let floor=1;floor<=6;floor++) {
                hall.setFloor(floor);
                for(let n=1;n<=18;n++) {
                    const panel=hall.scene.getObjectByName('swing-'+n);
                    const plate=hall.scene.getObjectByName('number-'+(floor*100+n));
                    const pos=plate.getWorldPosition(plate.position.clone());
                    const centerX=-16+(n-1)%9*4;
                    if(Math.abs(centerX-pos.x)>.001||Math.abs(pos.z-(n>9?1.5:-1.5))>.06)
                        throw new Error('Bad doorway at '+n);
                    hall.setDoor(n,1);
                    const ajar=plate.getWorldPosition(pos);
                    if(Math.abs(ajar.z)<1.97) throw new Error('Door did not swing inwards');
                    hall.setDoor(n,0);
                }
                hall.scene.updateMatrixWorld(true);
                const meshes=[];
                hall.scene.traverseVisible(node=>{if(node.isMesh) meshes.push(node)});
                function distance(x,y,z,dx,dy,dz){
                    const ray=new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(dx,dy,dz));
                    return ray.intersectObjects(meshes,false)[0]?.distance??Infinity;
                }
                for (const x of [W.left,W.right]) {
                    for (const y of [.1,.86,1.57]) for(const shift of [-.4,0,.4]) {
                        const hit=distance(x+shift,y,.7,0,0,1);
                        if(hit<W.back-.71) throw new Error('Blocked entrance '+[floor,x,y,shift,hit]);
                    }
                    for(const z of [2,3.8,4.12])
                        if(Math.abs(distance(x,.21,z,0,-1,0)-.21)>.01)throw new Error('Missing floor');
                }
                for (const y of [.1,.86,1.57]) {
                    const hit=distance(W.left,y,2.12,1,0,0);
                    if(Math.abs(hit-W.width/2)>.01) throw new Error('Missing divider '+hit);
                    const cross=distance(W.left,y,(W.corner+W.back)*.5,1,0,0);
                    if(cross<W.right-W.left+.5) throw new Error('Blocked crosswalk '+cross);
                }
                const visible=hall.scene.children.filter(c=>c.visible&&c.name.startsWith('props-'));
                if(visible.length!==1) throw new Error('Two floors visible at once');
            }
        }""")
        samples = {
            "wash": dict(floor=1, x=2, target="wash"),
            "cross": dict(floor=4, x=2, target="cross"),
            "exit": dict(floor=2, x=6, target="exit"),
            "east": dict(floor=1, x=-9, door=7),
            "west": dict(floor=6, x=12, door=13, target="west"),
            "safety": dict(floor=3, x=0, door=14, target="door"),
            "night": dict(floor=3, x=0, door=14, target="door", blackout=True),
            "inside": dict(floor=3, x=0, door=14, target="door", open=0.98),
            "stairs": dict(floor=2, x=16.6, door=9),
            "boxes": dict(floor=1, x=-2, door=4, target="door"),
            "mail": dict(floor=1, x=-1.81, door=5, target="mail", open=0.85),
            "keypad": dict(floor=1, x=-6, door=4, target="keypad"),
        }
        stats = {}
        for name, state in samples.items():
            frame = page.evaluate(
                """state=>{
                const {renderer,render}=hallLab;
                render(state);
                const gl=renderer.getContext();
                const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
                const buffer=new Uint8Array(w*h*4);
                gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buffer);
                let luma=0;
                for(let i=0;i<buffer.length;i+=4)luma+=buffer[i+1];
                return {png:renderer.domElement.toDataURL().split(',')[1],mean:luma/w/h,
                    calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
            }""",
                state,
            )
            (args.out / f"hall-{name}.png").write_bytes(b64decode(frame.pop("png")))
            stats[name] = frame
            print(name, frame, flush=True)
        assert stats["safety"]["mean"] > stats["night"]["mean"] + 5
        assert stats["east"]["mean"] > 7
        assert not errors, errors
        page.evaluate("hallLab.hall.dispose();hallLab.renderer.dispose()")
    finally:
        if errors:
            print(errors, flush=True)
        page.close()


def main():
    ap = ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--width", type=int, default=1280)
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Local, directory=ROOT / "site")) as srv:
        th = Thread(target=srv.serve_forever, daemon=True)
        th.start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(
                    args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
                )
                verify(browser, f"http://127.0.0.1:{srv.server_port}/glory-hall.html", args)
                browser.close()
        finally:
            srv.shutdown()
            th.join()


if __name__ == "__main__":
    main()
