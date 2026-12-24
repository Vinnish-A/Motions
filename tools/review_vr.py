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
 const {driveWraith}=await import('/motions/motions/wraith.js');
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 const {VRMLoaderPlugin}=await import('@pixiv/three-vrm');
 const {SAFE314_DANCE_CAROUSEL:items,applySafeDancePose,wrapExternalThreeVrm}=await import('/js/games/vr/tongzilou-314-and-plan-a.js');
 const {SONGS,beatAt,phraseEnd,secondsAt}=await import('/js/games/vr/tongzilou-314-songs.js');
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
 // 每个动作：时长、她的状态、离玩家多远、走多快、机位
 const wraith={
  dead_stillness:{dur:1.5,m:{},far:5,cam:[.6,1.2,2.5]},
  stare_head_lift:{dur:1.5,m:{gaze:u=>Math.min(1,u*1.05)+.001},far:4,cam:[.25,1.4,1.7]},
  butoh_limp_drag:{dur:1.2,m:{mode:'chase'},far:6,v:3.2,cam:[1.5,1.1,2.4]},
  butoh_near:{dur:1.2,m:{mode:'chase'},far:4,v:3.2,cam:[.3,1.5,2.5]},
  gonjiam_whisper_spasm:{dur:1,m:{whisper:true},far:.6,cam:[-.5,1.5,1.2]},
  blackout_blink_lunge:{dur:.5,m:{mode:'chase'},far:1.6,cam:[0,1.62,1.6]},
  lunge_side:{dur:.5,m:{mode:'chase'},far:1.6,cam:[2.2,1.2,1]},
  doorway_half_face:{dur:2.2,m:{peek:{side:1,hand:{x:.36,y:1.25,z:.26}},gaze:u=>u>.8?(u-.8)*5:0},far:4,cam:[.9,1.5,2.3],wall:true},
  stair_crawl:{dur:1,m:{mode:'chase',onStairs:true},far:4,v:2.4,slope:.615,cam:[1.3,1.5,2.2]},
  stair_crawl_down:{dur:1,m:{mode:'chase',onStairs:true},far:4,v:2.4,slope:-.615,cam:[1.3,.6,2.2]}
 };
 const phases=Object.keys(wraith);
 const slab=new THREE.Mesh(new THREE.BoxGeometry(1.4,.02,6),new THREE.MeshStandardMaterial({color:0x6a6a80}));scene.add(slab);
 const wall=new THREE.Mesh(new THREE.BoxGeometry(1.6,2.4,.14),new THREE.MeshStandardMaterial({color:0x5c6a5c}));wall.position.set(-.46,1.2,.2);scene.add(wall);
 const records=[];
 WW.bus={emit:(e,r)=>records.push([e,r.id])};
 window.sample=id=>{
   const item=items.find(i=>i.id===id), w=wraith[id];
   ghost.root.visible=!item; vrm.scene.visible=!!item;
   // 舞从歌的第一句跳起，跳到第一个够远的句尾
   const song=item&&SONGS[item.song],from=item&&beatAt(song,0),to=item&&phraseEnd(song,from,5.5*song.bpm/60);
   const length=item&&secondsAt(song,to);
   const music=t=>({bar:song.bar,beat:Math.min(to,beatAt(song,t)),from,to,seconds:t,length,turns:Math.max(1,Math.floor((length-.95)/item.once+.15))});
   const frames=[], last=Math.round(60*(item?length:w.dur));
   const m={mode:'away',speed:w?.v||0,x:0,y:0,z:0,yaw:0,onStairs:false,screamPoseTimer:0};
   slab.visible=!!w?.slope; wall.visible=!!w?.wall; floor.visible=!w?.slope;
   if(!item){
     ghost.initialized=false;ghost.motion=null;ghost.freezeStareTimer=0;ghost.blinkCooldown=0;
   }
   records.length=0;
   for(let f=0;f<=last;f++){
     const t=f/60,u=f/last;
     if(item){
       applySafeDancePose(THREE,dancer,item,music(t),f===0);
       if(f===0)for(let i=0;i<36;i++)vrm.springBoneManager?.update(1/60);
     }
     else {
       for(const [k,v] of Object.entries(w.m)) m[k]=typeof v==='function'?v(u):v;
       m.z+=m.speed/60; m.y=(w.slope||0)*m.z;
       ghost.root.position.set(0,m.y,m.z);
       driveWraith(WW.action,ghost,{monster:m,px:0,py:m.y+(w.slope||0)*w.far,pz:m.z+w.far},1/60,t,w.far);
       slab.rotation.x=-Math.atan(w.slope||0); slab.position.set(0,m.y-.01,m.z);
     }
     if(f!==Math.round(frames.length*last/9))continue;
     if(w){cam.position.set(w.cam[0],m.y+w.cam[1],m.z+w.cam[2]);cam.lookAt(0,m.y+(w.slope?.5:w.far<2&&!w.cam[0]?1.4:w.cam[2]<2?1.2:.85),m.z);}
     else{cam.position.set(.12,1.18,id==='street_thomas_groove'?2.88:2.48);cam.lookAt(0,.91,0);}
     renderer.render(scene,cam);
     frames.push([t,renderer.domElement.toDataURL().split(',')[1]]);
   }
   const end=WW.action.endTrack(item?'314':'wraith');
   if(!end?.done||(item&&end.id!==id)||records.length<2)throw Error(JSON.stringify(records));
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
