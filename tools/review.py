"""Render the live WW.action contract against the deterministic Motions preview."""
from functools import partial
from pathlib import Path
from threading import Thread
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import base64, sys, io, json
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
host = root.parent / 'site'
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

setup = """async () => {
 const lab=motionLab, p=lab._preview;
 lab.setIdleAlive(false);
 const cat=await import('./plans/requested-actions-catalog.js');
 const {CLIPS}=await import('./stage/actions.js');
 window.catalog={clips:Object.values(CLIPS).map(x=>x.meta),plans:cat.ALL_EXTENDED_ACTION_SPECS};
 window.eventsSeen=[];
 WW.bus={emit:(e,a)=>{if(e==='action:end') eventsSeen.push(a)}};
 WW.stage={
   has:id=>p.perf.has(id), play:(id,o)=>{
     if(lab.clips.includes(id)) return lab.play(id,o);
     p.perf.recover();
     p.perf.penInHand=id!=='pen_take';
     return p.perf.play(id,o);
   },
   hasPlan:id=>!!cat.getRequestedActionSpec(id),
   async runPlan(id){
     const plan=cat.buildRequestedActionPlan(cat.getRequestedActionSpec(id),{skipLearn:true});
     if(id!=='sit_down') {
       lab.loadFixture(plan.fixture);
       p.rig.resetPhysics?.();
     }
     const h=lab.runPlan(plan);
     if(!h.validation.valid) throw Error(h.validation.errors);
     const r=await h.result;
     return {done:r.status==='succeeded',reason:r.reason};
   }
 };
 await WW.action.ready;
 window.shoot=async(id,estimate)=>{
   const plan=!!WW.action.resolve(id).plan;
   let result,frames=[],tick=0;
   const n=eventsSeen.length;
   WW.action.perform({id,args:id==='type_loop'?{duration:5}:{}}).then(r=>result=r);
   const step=async count=>{
     for(let i=0;i<count&&!result;i++){
       p.update(1/60);tick++;
       if(!(p.perf.layers.body||p.perf.layers.head)||plan||i%6===0)await Promise.resolve();
     }
   };
   for(let i=0;i<6;i++)await Promise.resolve();
   if(WW.action.current()?.slot)throw Error('missing '+id);
   if(!plan) {
     while(p.perf.layers.body?.then && tick<180)await step(1);
     const inst=[p.perf.layers.head,p.perf.layers.body].find(x=>x?.name===id);
     estimate=tick+Math.ceil((inst?.dur||3)*60);
   }
   if(estimate){
     const cam=reviewCamera, canvas=reviewRenderer.domElement;
     const start=tick;
     const end=estimate;
     const samples=plan&&estimate>880?[0,.29,.35,.40,.45,.50,.55,.60,.65,1].map(v=>Math.round(estimate*v)):id==='hold_hands_out_wait_and_catch'?[0,.28,.65,1.2,1.96,2.14,2.32,2.94,3.82,4.38].map(v=>tick+Math.round(v*60)):
       Array.from({length:10},(_,i)=>Math.round(start+(end-start)*i/9));
     for(const t of samples){
       await step(t-tick);
       const full=plan, root=p.world.legIk.rootPos;
       const x=full?root.x:0,z=full?root.z:0;
       const side=['stand_up','sit_down'].includes(id);
       cam.position.set(x+(id==='sip'?-0.32:side?-1.32:full?.32:0),full?1.22:1.39,z+(side?1.65:full?2.42:1.43));
       cam.lookAt(x+(id==='sip'?-0.12:0),full?.90:id.startsWith('stretch')?1.37:1.24,z+(full?0:.18));
       cam.fov=full?49:id==='sip'?39:id.startsWith('stretch')?46:34;
       cam.aspect=1.15;cam.updateProjectionMatrix();
       reviewRenderer.setSize(368,320,false);
       p.render();
       frames.push([tick,canvas.toDataURL().split(',')[1]]);
     }
   }
   await step(10800);
   for(let i=0;i<12;i++)await Promise.resolve();
   if(!result?.done||eventsSeen.length!==n+1||!eventsSeen[n].done)
     throw Error(id+JSON.stringify(result)+' at '+tick);
   return {tick,frames};
 };
}"""

def render(page, name):
    estimate = {'stand_up':206,'sit_down':143}.get(name,0)
    for _ in range(2):
        data = page.evaluate('a=>shoot(...a)', [name,estimate])
        if data['frames']:
            break
        estimate=data['tick']
    sheet=Image.new('RGB',(1840,692),'#111722')
    draw=ImageDraw.Draw(sheet)
    for i,(frame,blob) in enumerate(data['frames']):
        x,y=i%5*368,i//5*346
        sheet.paste(Image.open(io.BytesIO(base64.b64decode(blob))),(x,y))
        draw.text((x+9,y+325),f'{name}   {frame/60:.2f}s',fill='white')
    sheet.save(root/'review'/f'{name}.png')
    print(name,data['tick'],flush=True)

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=root/'site')) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':900,'height':700})
    page.on('pageerror',lambda e:print(e,flush=True))
    page.route('**/scene.js*',lambda r:r.fulfill(content_type='text/javascript',body=(root/'site/scene.js').read_text().replace('const controller = {','window.reviewCamera=camera;window.reviewRenderer=renderer;const controller = {')))
    page.route('**/data/action-slots.json',lambda r:r.fulfill(path=host/'data/action-slots.json'))
    model='wraith' if 'horror_wraith_stalk' in sys.argv else 'momo'
    page.goto(f'http://127.0.0.1:{server.server_port}/?paused=1&model={model}')
    page.wait_for_function('!!window.motionLab')
    page.add_script_tag(path=host/'js/world/action.js')
    page.evaluate(setup)
    (root/'review').mkdir(exist_ok=True)
    for name in sys.argv[1:]:
        if name=='--list':
            print(json.dumps(page.evaluate('catalog'),ensure_ascii=False))
        else:
            try: render(page,name)
            except Exception as e: print('FAIL',name,e,flush=True)
    browser.close()
