"""Sample the same 314 IK and corridor bones that the game renders."""
from pathlib import Path
from threading import Thread
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import base64, io, sys
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
site=root.parent/'site'
html=(site/'dev/tongzilou.html').read_text()
bundle=html[html.index('    const MOMO_WRAITH_BUNDLE'):html.index('    const monsterRig = createMomoWraithMonster();')]
class Files(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def translate_path(self,path):
        rel=Path(super().translate_path(path)).relative_to(Path.cwd())
        if rel.parts and rel.parts[0]=='motions':return str(root/'site'/Path(*rel.parts[1:]))
        return str(site/rel)

setup="""async () => {
 const THREE=await import('three');
 const {driveWraith}=await import('/motions/motions/corridor.js');
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 const {VRMLoaderPlugin}=await import('@pixiv/three-vrm');
 const {SAFE314_DANCE_CAROUSEL:items,applySafeDancePose,wrapExternalThreeVrm}=await import('/js/games/vr/tongzilou-314-and-plan-a.js');
 const loader=new GLTFLoader().register(p=>new VRMLoaderPlugin(p));
 const vrm=(await loader.loadAsync('/motions/models/momo-aloof.vrm')).userData.vrm;
 const dancer=wrapExternalThreeVrm(THREE,vrm,0);
 const ghost=makeGhost(THREE);
 const scene=new THREE.Scene(), cam=new THREE.PerspectiveCamera(47,1.15,.01,40);
 const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
 renderer.setSize(368,320);
 scene.background=new THREE.Color(0x252334);
 scene.add(new THREE.HemisphereLight(0xfff8fc,0x908393,1.9),ghost.root,vrm.scene);
 const key=new THREE.DirectionalLight(0xfff2e3,2.1);key.position.set(2,4,3);scene.add(key);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(10,10),new THREE.MeshStandardMaterial({color:0x47465a}));
 floor.rotation.x=-Math.PI/2;scene.add(floor);
 const phases=['dead_stillness','butoh_limp_drag','gonjiam_whisper_spasm','blackout_blink_lunge'];
 const records=[];
 WW.bus={emit:(e,r)=>records.push([e,r.id])};
 window.sample=id=>{
   const item=items.find(i=>i.id===id), phase=phases.indexOf(id);
   ghost.root.visible=!item; vrm.scene.visible=!!item;
   const frames=[], last=Math.round(60*(item?.dur||[2.4,3,1,1.5][phase]));
   const m={mode:phase===3?'chase':'search',speed:phase===1?2.2:phase===3?3.4:0,whisper:phase===2,x:0,z:0,yaw:0};
   if(!item){
     ghost.initialized=false;ghost.poseId=null;ghost.screamBlend=0;
     ghost.root.position.z=0;
   }
   records.length=0;
   for(let f=0;f<=last;f++){
     const t=f/60,u=f/last;
     if(item){
       applySafeDancePose(THREE,dancer,item,t,f===0);
       if(f===0)for(let i=0;i<36;i++)vrm.springBoneManager?.update(1/60);
     }
     else {
       m.animPhase=t*7.1;
       ghost.root.position.z=phase===3?1.12*(1-Math.exp(-Math.max(0,t-.135)*5)):phase===1?u*0.68:0;
       driveWraith(WW.action,ghost,{monster:m,px:(phase===0?1.43:0.38)*Math.cos(t*1.9),pz:2.3},1/60,t,phase===3?1.2:5);
     }
     if(f!==Math.round(frames.length*last/9))continue;
     const close=phase===2;
     cam.position.set(phase===1?.98:.12,close?1.51:1.18,id==="street_thomas_groove"?2.88:close?.89:phase===0?1.53:phase===1?2.56:2.48);
     cam.lookAt(0,close?1.43:phase===0?1.125:phase===3?1.04:.91,0);
     renderer.render(scene,cam);
     frames.push([t,renderer.domElement.toDataURL().split(',')[1]]);
   }
   const end=WW.action.endTrack(item?'314':'wraith');
   if(!end?.done||end.id!==id||records.length!==2)throw Error(JSON.stringify(records));
   return frames;
 };
 return [...phases,...items.map(i=>i.id)];
}"""
with ThreadingHTTPServer(('127.0.0.1',0),Files) as server,sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    b=pw.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    p=b.new_page()
    imports=next(l for l in (site/'index.html').read_text().splitlines() if 'importmap' in l)
    p.route('**/vr.html',lambda r:r.fulfill(content_type='text/html',body=imports+'<script src="/js/world/action.js"></script>'))
    p.goto(f'http://127.0.0.1:{server.server_port}/vr.html')
    p.add_script_tag(content='function makeGhost(THREE){'+bundle+'return createMomoWraithMonster()}')
    ids=p.evaluate(setup)
    for name in sys.argv[1:] or ids:
        frames=p.evaluate('id=>sample(id)',name)
        sheet=Image.new('RGB',(1840,692),'#111722')
        draw=ImageDraw.Draw(sheet)
        for i,(t,blob) in enumerate(frames):
            x,y=i%5*368,i//5*346
            sheet.paste(Image.open(io.BytesIO(base64.b64decode(blob))),(x,y))
            draw.text((x+9,y+325),f'{name}   {t:.2f}s',fill='white')
        sheet.save(root/'review'/f'{name}.png')
        print(name,flush=True)
    b.close()
