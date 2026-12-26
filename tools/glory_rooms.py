"""Exercise Glory flats and inspect all views in headless Chromium, no running service needed."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from base64 import b64decode

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ROOMS = ("cheese", "xiaoman", "27", "night", "newcomer")
VIEWS = ("hall", "threshold", "room", "desk", "chain")


class Local(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def translate_path(self, path):
        relative = Path(super().translate_path(path)).relative_to(ROOT / "site")
        if relative.parts[:3] == ("img", "games", "pbr") or relative.parts[:3] == (
            "img",
            "games",
            "takeout",
        ):
            return str(ROOT / "assets" / "momo-games" / relative)
        if relative.parts[:2] == ("img", "thumbs") and relative.name in (
            "d1000.jpg",
            "d1019.jpg",
            "d1024.jpg",
            "d1029.jpg",
        ):
            return str(ROOT.parent / "site" / relative)
        return str(ROOT / "site" / relative)


def exercise(browser, origin, room_id, args):
    errors = []
    actor = "off" if args.empty else "on"
    page = browser.new_page(
        viewport={"width": args.width, "height": args.height or round(args.width * 9 / 16)}
    )
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
    try:
        page.goto(
            f"{origin}/glory-room.html?id={room_id}&actor={actor}", wait_until="commit", timeout=90000
        )
        page.wait_for_function("window.roomLab !== undefined", timeout=90000)
        assert not errors, errors
        for view in args.views:
            if (room_id == "newcomer" and view != "hall") or (room_id != "night" and view == "chain"):
                continue
            stats = page.evaluate(
                """view=>{
              const {room,render,renderer}=roomLab;
              render(view);
              const {camera,actor,screen}=room;
              function inside(position,label){
                const q=position.clone().project(camera);
                if(Math.abs(q.x)>.97||Math.abs(q.y)>.97||Math.abs(q.z)>1) throw new Error(label+' clipped in '+view+': '+q.toArray());
              }
              function check(){
                if(actor && (view==='threshold'||view==='room')){
                  const head=actor.root.getObjectByName('Bip01_Head');
                  inside(head.getWorldPosition(head.position.clone()),'resident head');
                }
                if(view==='desk'){
                  const centre=screen.getWorldPosition(screen.position.clone());
                  inside(centre,'screen');
                }
              }
              check();
              const old=camera.aspect;
              room.resize(old<1 ? 16/9 : 390/844);
              check();
              room.resize(old);
              check();
              const {calls,triangles}=renderer.info.render;
              const {width,height}=renderer.domElement;
              const gl=renderer.getContext();
              const bytes=new Uint8Array(width*height*4);
              gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
              let sum=0,hi=0,lo=255;
              for(let i=0;i<bytes.length;i+=4){
                let v=bytes[i]*.21+bytes[i+1]*.72+bytes[i+2]*.07;
                sum+=v;
                lo=Math.min(lo,v);
                hi=Math.max(hi,v);
              }
              return {calls,triangles,mean:Math.round(sum/width/height),range:Math.round(hi-lo)};
            }""",
                view,
            )
            assert 10 < stats["mean"] < 200 and stats["range"] > 80, stats
            assert not errors, errors
            print(room_id, view, stats, flush=True)
            data = page.evaluate('roomLab.renderer.domElement.toDataURL().split(",")[1]')
            (args.out / f"{room_id}-{view}.png").write_bytes(b64decode(data))
        if not args.empty and room_id != "newcomer":
            page.evaluate("""async ()=>{
              const {room,renderer}=roomLab;
              const redraw=()=>renderer.render(room.scene,room.camera);
              room.setView('threshold');
              room.setDoor({open:1,chain:1});
              room.setResident('door');
              const impacts=[];
              await room.hit(e=>{if(e.phase==='impact'){impacts.push(e);redraw();}});
              if(impacts.length!==1) throw new Error('Expected one slap contact');
              await room.bind();
              room.setResident('bound');
              room.setView('desk');
              const img=new Image();
              img.src='/img/thumbs/d1029.jpg';
              await img.decode();
              const canvas=document.createElement('canvas');
              canvas.width=img.naturalWidth;
              canvas.height=img.naturalHeight;
              canvas.getContext('2d').drawImage(img,0,0);
              room.showFeed(canvas);
              const feed=room.screen.material.map;
              room.showFeed(img);
              if (feed!==room.screen.material.map) throw new Error('Leaked a feed texture');
              roomLab.feedDisposed=false;
              feed.addEventListener('dispose',()=>roomLab.feedDisposed=true);
              redraw();
            }""")
            data = page.evaluate('roomLab.renderer.domElement.toDataURL().split(",")[1]')
            (args.out / f"{room_id}-bound.png").write_bytes(b64decode(data))
            assert not errors, errors
        page.evaluate(
            """id=>{
          const night=id==="night";
          const {room,renderer}=roomLab;
          const leaf=room.scene.getObjectByName('door-swing');
          const angles=[];
          for(const options of [{},{impact:1},{open:1},{open:1,chain:1}]) {
            room.setDoor(options); angles.push(leaf.rotation.y);
          }
          const [closed,impact,ajar,full]=angles;
          if(id==="newcomer") {
            if(full!==0||room.actor||Object.keys(room.views).length!==1||impact<=0) throw new Error('Newcomer room opened');
          } else if(closed!==0||impact<=0||full<1.45||ajar<=0||(night?(ajar>.27):(ajar!==full)))
            throw new Error('Bad door states '+angles);
          if(!!room.anchors.chain!==night) throw new Error('Invalid chain');
          room.dispose();
          if(roomLab.feedDisposed===false) throw new Error('Feed was not disposed');
          renderer.dispose();
        }""",
            room_id,
        )
    finally:
        if errors:
            print(errors, flush=True)
        page.close()


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--empty", action="store_true")
    ap.add_argument("--width", type=int, default=1280)
    ap.add_argument("--height", type=int, help="Defaults to 16:9")
    ap.add_argument("--rooms", choices=ROOMS, nargs="+", default=ROOMS)
    ap.add_argument("--views", choices=VIEWS, nargs="+", default=VIEWS)
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Local, directory=ROOT / "site")) as server:
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(
                    args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
                )
                for room_id in args.rooms:
                    exercise(browser, f"http://127.0.0.1:{server.server_port}", room_id, args)
                browser.close()
        finally:
            server.shutdown()
            worker.join()


if __name__ == "__main__":
    main()
