"""Check the reverse side of the stream set and the in-world live monitor."""

from argparse import ArgumentParser
from base64 import b64decode
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright
from glory_rooms import Local, ROOT


def check(page, url, out):
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
    page.route(
        "**/bedroom-test.html",
        lambda r: r.fulfill(
            content_type="text/html",
            body="""
        <!doctype html><link rel="icon" href="data:,">
        <script type="importmap">
        {"imports":{"three":"./vendor/three/three.module.js",
        "three/addons/":"./vendor/three/addons/",
        "@pixiv/three-vrm":"./vendor/three-vrm/three-vrm.module.js"}}
        </script>""",
        ),
    )
    page.goto(url)
    page.evaluate("""async()=>{
        const T=await import('three');
        const {cfg,MODEL_VARIANTS}=await import('./scene.js');
        const {loadRig,makeRng}=await import('./stage/rig.js');
        const {Performer}=await import('./stage/actions.js');
        const {createOpeningRoom}=await import('./fixtures/glory-opening/room.js');
        const scene=new T.Scene(),renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
        renderer.setSize(innerWidth,innerHeight);
        const camera=new T.PerspectiveCamera(55,innerWidth/innerHeight,.008,10);
        const rng=makeRng(42),rig=await loadRig(MODEL_VARIANTS.momo.url,scene,cfg,rng);
        const perf=new Performer(rig,{cfg,camPos:()=>new T.Vector3(...cfg.camera.pos)},rng);
        rig.deskMask.visible=false;
        rig.phone.visible=true;
        const bedroom=createOpeningRoom({scene,renderer,stage:{cfg,rig,perf,camera}});
        await bedroom.ready;
        const feed=document.createElement("canvas");
        feed.width=1024;feed.height=576;
        const ctx=feed.getContext('2d');
        ctx.fillStyle='#17212e';ctx.fillRect(0,0,1024,576);
        const tex=new T.CanvasTexture(feed);
        tex.colorSpace=T.SRGBColorSpace;
        bedroom.setScreen(tex);
        const ghost=new T.Group();
        const sentinel=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({color:0xff00ff}));
        sentinel.position.set(0,1.52,1.28);
        ghost.add(sentinel);
        ghost.name='opening-ghost';
        scene.add(ghost);
        window.measure=()=>{
            let low=Infinity;
            const p=new T.Vector3();
            rig.vrm.scene.traverseVisible(o=>{
                if(!o.isSkinnedMesh)return;
                for(let i=0;i<o.geometry.attributes.position.count;i++){
                    o.getVertexPosition(i,p).applyMatrix4(o.matrixWorld);
                    low=Math.min(low,p.y);
                }
            });
            return low;
        };
        const oldView=renderer.getViewport(new T.Vector4());
        perf.idleOn=false;
        function step(){
          for(let i=0;i<45;i++)perf.update(1/60);
          bedroom.paintFeed(ctx);
          tex.needsUpdate=true;
          if(!ghost.visible||!bedroom.monitor.visible||!renderer.getViewport(new T.Vector4()).equals(oldView))
            throw new Error('webcam did not restore scene');
          const [r,g,b]=ctx.getImageData(348,253,1,1).data;
          if(r===255&&g===0&&b===255)throw new Error('ghost leaked into webcam');
          ghost.remove(sentinel);
          return feed.toDataURL();
        }
        if(step()===step())throw new Error('frozen monitor');
        window.capture=([pos,target,fov])=>{
            camera.position.set(...pos);camera.lookAt(...target);camera.fov=fov;
            camera.updateProjectionMatrix();renderer.render(scene,camera);
            return renderer.domElement.toDataURL().split(',')[1];
        };
        window.free=()=>{
            let borrowedDisposed=false;
            tex.addEventListener('dispose',()=>{borrowedDisposed=true});
            bedroom.dispose();
            if(borrowedDisposed||bedroom.screen.parent.parent.parent!==null)throw new Error('check monitor ownership');
            tex.dispose();renderer.dispose();
        };
    }""")
    assert abs(page.evaluate("measure()") - 0.30) < 0.005
    views = {
        "floor": [[0.63, 0.16, -1.165], [0.03, 0.882, 0.027], 65],
        "standing": [[0.69, 1.515, -1.18], [0.104, 1.254, 0.10], 61],
        "wake": [[0.19, 0.82, -1.08], [0, 1.01, -0.3], 68],
        "bed": [[1.277, 1.466, -0.39], [0.72, 0.712, 1.47], 59],
        "side": [[0.48, 1.43, 0.60], [0, 1.42, 0.14], 55],
        "pen": [[0.47, 1.30, 0.78], [0.28, 1.13, 0.455], 55],
        "shoulder": [[-0.32, 1.507, -0.394], [-0.136, 1.245, 0.491], 47],
        "display": [[-0.18, 1.319, 0.179], [-0.18, 1.319, 0.638], 40],
    }
    for name, view in views.items():
        image = b64decode(page.evaluate("view=>capture(view)", view))
        assert len(image) > 10000
        (out / f"{name}.png").write_bytes(image)
        print(name, len(image), flush=True)
    page.evaluate("free()")
    assert not errors, errors


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--width", type=int, default=1024)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Local, directory=ROOT / "site")) as srv:
        th = Thread(target=srv.serve_forever, daemon=True)
        th.start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(
                    args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
                )
                page = browser.new_page(viewport=dict(width=args.width, height=round(args.width * 9 / 16)))
                check(page, f"http://127.0.0.1:{srv.server_port}/bedroom-test.html", args.out)
                browser.close()
        finally:
            srv.shutdown()
            th.join()


if __name__ == "__main__":
    main()
