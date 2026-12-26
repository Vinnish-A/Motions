"""Render the four residents at eye level and check head attachments through the action poses."""

from argparse import ArgumentParser
from base64 import b64decode
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

from glory_rooms import Local, ROOT

HTML = """<!doctype html><meta charset="utf-8">
<script type="importmap">
{"imports":{"three":"/vendor/three/three.module.js","three/addons/":"/vendor/three/addons/"}}
</script>"""

CHECK = """async size=>{
  const T=await import('three');
  const {loadActor}=await import('./fixtures/glory/actor-rig.js');
  const {residentMotion}=await import('./motions/glory-resident.js');
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(size*4,size,false);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.setScissorTest(true);
  const cast=[['cheese',1.77],['27',1.79],['xiaoman',1.63],['night',1.74]];
  const actors=await Promise.all(cast.map(async ([id,height])=>{
    const rig=await loadActor(id,height);
    const {root,B,at}=rig;
    const hair=root.getObjectByName('glory-hair-'+id);
    const glasses=root.getObjectByName('glory-glasses-'+id);
    if(!hair||!glasses||!hair.isMesh)throw new Error(id+' missing fixtures');
    const parent=B('Head');
    const inverse=()=>parent.matrixWorld.clone().invert();
    const relative=o=>new T.Matrix4().multiplyMatrices(inverse(),o.matrixWorld).toArray();
    root.updateMatrixWorld(true);
    const neutral=[hair,glasses].flatMap(relative);
    if(!neutral.every(Number.isFinite)) throw new Error(id+' invalid attachment');
    if(!hair.geometry.attributes.position.array.every(Number.isFinite))throw new Error(id+' invalid groom');
    const bounds=new T.Box3().setFromObject(hair,true);
    const scale=bounds.getSize(new T.Vector3());
    if(scale.x<.125||scale.x>.245||scale.y<.11||scale.y>.29)throw new Error(id+' hair dimensions '+scale.toArray());
    const scene=new T.Scene();
    scene.background=new T.Color(0x65737c);
    scene.add(root,new T.HemisphereLight(0xffeff0,0xebdbd3,1.4));
    function flood(color,x,y,z,intensity) {
      const light=new T.DirectionalLight(color,intensity);
      light.position.set(x,y,z);
      scene.add(light);
    }
    flood(0xffdec8,-2.3,3,2.5,2.63);
    flood(0xadc8f0,2,1,1.5,1.45);
    flood(0xe2e2f1,1.6,2,-1.1,2.8);
    const actor=residentMotion(id,rig);
    function pose(name){
      if(name==='impact')actor.sample('slap',.293);
      else if(name==='neutral')rig.reset();
      else actor.setPose(name);
      root.updateMatrixWorld(true);
      const current=[hair,glasses].flatMap(relative);
      if(current.some((n,i)=>Math.abs(n-neutral[i])>.000001))throw new Error(id+' drift: '+name);
      const eyes=at('LEye').lerp(at('REye'),.5);
      const bridge=glasses.getWorldPosition(new T.Vector3());
      if(eyes.distanceTo(bridge)>.002)throw new Error(id+' glasses shifted from eye centre');
      return eyes;
    }
    return {scene,pose,actor};
  }));
  const pictures={};
  for(const [name,angle,which] of [
    ['face',0,'neutral'],['three-quarter',45,'neutral'],['side',90,'neutral'],
    ['rear',165,'neutral'],['door',0,'door'],['impact',0,'impact'],['bound',-45,'boundSeat'],
  ]){
    let i=0;
    for(const {scene,pose} of actors){
      const eyes=pose(which);
      const a=angle*Math.PI/180;
      const camera=new T.PerspectiveCamera(20,1,.01,6);
      camera.position.copy(eyes).add(new T.Vector3(Math.sin(a)*.886,.023,Math.cos(a)*.886-.052));
      camera.lookAt(eyes.x,eyes.y+.009,eyes.z-.052);
      renderer.setViewport(i*size,0,size,size);
      renderer.setScissor(i*size,0,size,size);
      renderer.render(scene,camera);
      i++;
    }
    pictures[name]=renderer.domElement.toDataURL().split(',')[1];
  }
  for(const {actor} of actors)actor.dispose();
  renderer.dispose();
  return pictures;
}"""


def main():
    ap = ArgumentParser(description=__doc__)
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--size", type=int, default=420)
    args = ap.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Local, directory=ROOT / "site")) as server:
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(
                    args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
                )
                page = browser.new_page()
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
                page.route("**/views.html", lambda r: r.fulfill(content_type="text/html", body=HTML))
                page.goto(f"http://127.0.0.1:{server.server_port}/views.html")
                pictures = page.evaluate(CHECK, args.size)
                assert not errors, errors
                for name, data in pictures.items():
                    (args.out / (name + ".png")).write_bytes(b64decode(data))
                print("Head attachments and poses OK:", list(pictures))
                browser.close()
        finally:
            server.shutdown()
            worker.join()


if __name__ == "__main__":
    main()
