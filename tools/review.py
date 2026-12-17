"""Render the live WW.action contract against the deterministic Motions preview.

    python3 tools/review.py ID [ID ...] [--stream] [--suffix=-before]

Writes review/<ID><suffix>.png. --stream shoots from Momo's live-room camera
(STAGE_CONFIG.camera, 16:9) instead of the per-action framing and adds -stream.
"""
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
     if(id.startsWith('act3_tap_')||id==='act3_double_throw_pen'||id==='tap_fingers_desk_2tier')
       return p.perf.play(id,o);
     if(lab.clips.includes(id)) return lab.play(id,o);
     p.perf.recover();
     p.perf.penInHand=id!=='pen_take';
     if(id==='phone_hold') p.perf.phonePick();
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
   // Each independent shot has a fresh page. Settle the current pose
   // without advancing the action clock or consuming motion cues.
   if(!plan) {
     const {ensurePenHolderProp}=await import('./fixtures/pen-holder-prop.js');
     ensurePenHolderProp(p.rig,p.perf.env.cfg).resetUpright();
     if(id==='cup2_sip'||id==='tablemate_closeup_push_cup2') {
       const {cup2,desk}=p.perf.env.cfg;
       p.rig.cup2.visible=true;
       p.rig.cup2.position.set(cup2.x,desk.top,cup2.z);
     }
     p.rig.resetPhysics();
     for(let i=0;i<48;i++)p.update(1/60);
   }
   p.rig._sharedPenHolderProp?.resetUpright();
   if(['uncaught_pen_fade_to_blackout','hold_hands_out_wait_and_catch','upright_holder_pick_one_by_one'].includes(id)){
     const {ensurePenHolderProp}=await import('./fixtures/pen-holder-prop.js');
     ensurePenHolderProp(p.rig,p.perf.env.cfg).commitTippedScattered({spillHeroOffscreen:true});
   }
   const tap=id.startsWith('act3_tap_')||id==='act3_double_throw_pen';
   const kind=id.replace(/^act3_(tap_|double_)/,'');
   const cues=[];
   if(tap){
     for(const name of ['tap_knock_stop','sip','foley','motionCue'])
       p.perf.on(name,a=>cues.push(a.phase||a.sfx||name));
     p.perf.env.camPos=()=>reviewCamera.position.clone().set(...p.perf.env.cfg.camera.pos);
     WW.action.perform('act3_tapping',{play:{duration:45}});
     for(let i=0;i<285;i++)p.update(1/60);
     if(p.perf.layers.body?.name!=='tap_fingers_desk_2tier')throw Error('missing tapping');
   }
   const n=eventsSeen.length;
   const side=id==='stand_up'||id==='sit_down';
   const detail=tap||side||id==='sip'||id==='finger_heart'||id==='act1_return_knock_holder_spill'||id==='hold_hands_out_wait_and_catch'||id==='horror_wraith_stalk'||id==='upright_holder_pick_one_by_one'||id==='volume_reach';
   const trace=[];
   const phrase=[],travelFrames={};
   const travel=new Set(['put_pen_if_held','take_pen_if_required','clear_seat_space',
     'stand_up','sit_down','walk_to','turn_to','look_at','release_gaze','pause_activity','resume_activity']);
   function measure(){
     const r=p.rig, V=r.mug.position.constructor;
     const elbow=r.jointMetrics();
     const left=r.effectorWorld('L','palm'), right=r.effectorWorld('R','palm');
     if(tap){
       const inst=p.perf.layers.body;
       const side=kind==='book'?'R':'L';
       const dest=inst?.params?.contact;
       const lip=r.mug.worldToLocal(r.headWorld(new V(0,.009,.100)));
       const {h,r:radius}=p.perf.env.cfg.mug;
       trace.push({L:left.toArray(),R:right.toArray(),
         gap:Math.hypot(lip.y-h,Math.hypot(lip.x,lip.z)-radius),
         touch:dest?dest.distanceTo(r.effectorWorld(side,'tip')):null,
         coaster:r.mug.position.distanceTo(r.mugRest.pos)});
     }else if(side){
       const chair=p.world.getObject('chair_01');
       const feet=p.world.legIk.observed;
       trace.push({soles:[feet.L.soleWorld.y,feet.R.soleWorld.y],chair:chair.group.position.z,hip:r.nb('hips').getWorldPosition(new V()).y,
         left:left.toArray(),right:right.toArray(),yaw:r.s.hy.x,flex:elbow.L.elbowFlexDeg});
     }else if(id==='sip'){
       const {h,r:radius}=p.perf.env.cfg.mug;
       const lip=r.headWorld(new V(0,0.009,0.100));
       const local=r.mug.worldToLocal(lip);
       trace.push({gap:Math.hypot(local.y-h,Math.hypot(local.x,local.z)-radius),
         coaster:r.mug.position.distanceTo(r.mugRest.pos),flex:elbow.L.elbowFlexDeg});
     }else if(id==='finger_heart') {
       trace.push({roll:r.s.hr.x,smile:r.morphX.Fcl_MTH_Joy||0});
     }
   }
   WW.action.perform(id).then(r=>result=r);
   const step=async count=>{
     for(let i=0;i<count&&!result;i++){
       p.update(1/60);tick++;if(detail)measure();
       if(plan && !estimate) {
         for(const sk of p.executor.currentRun?.activeSkills||[]) {
           (travelFrames[sk.def.id]??=[]).push(tick);
           if (!travel.has(sk.def.id)) { phrase.push(tick); break; }
         }
       }
       if(!(p.perf.layers.body||p.perf.layers.head)||plan||i%6===0)await Promise.resolve();
     }
   };
   for(let i=0;i<6;i++)await Promise.resolve();
   if(WW.action.current()?.slot)throw Error('missing '+id);
   if(!plan) {
     while(p.perf.layers.body?.then && tick<180)await step(1);
     const inst=[p.perf.layers.head,p.perf.layers.body].find(x=>x?.name===id);
     estimate=tick+Math.ceil((id==='type_loop'?1.62:inst?.dur||3)*60);
   }
   if(estimate){
     const cam=reviewCamera, canvas=reviewRenderer.domElement;
     const start=tick;
     const end=estimate.tick||estimate;
     const beats=estimate.phrase;
     const seconds={
       stand_up:[0,.8,1.36,1.95,2.44,3.12,3.78,4.22,4.63,5.04,5.39,5.85],
       sit_down:[0,.66,1.30,1.86,2.23,2.69,3.16,3.64,4.14,4.64,5.40,6.12],
       sip:[0,.58,1.04,1.52,1.96,2.23,2.55,2.91,3.31,3.78,4.12,4.76],
       finger_heart:[0,.33,.63,.86,1.08,1.39,1.75,2.15,2.48,2.72,2.99,3.35],
       volume_reach:[0,.29,.51,.84,1.20,1.86,2.46,2.86,3.42,4.09,4.55,5],
       clap_silent:[0,.32,.56,.78,.87,1.05,1.21,1.37,1.52,1.85],
       pen_spin_fumble_cute_save:[0,.37,.58,.82,1.08,1.22,1.39,1.54,1.93,3.19],
       upright_holder_pick_one_by_one:[0,.35,.79,1.47,2.38,3.46,4.33,5.61,5.97,6.24,6.42,6.83],
       ib_crawl_lunge_snatch_blackout:[0,.38,.55,.8,.99,1.18,1.42,1.68,1.9,2.59],
       ib_spot_escape_brace_frame_exit:[0,.16,.48,.77,1,1.37,1.59,1.76,2.2,2.83],
       horror_wraith_stalk:[0,1.55,2.54,3.07,4.44,5.53,6.35,7.59,7.98,8.41,8.86,9.4],
       rooster_jolt_locked_iris:[0,.37,.5,.6,.67,.8,1.1,1.55,2.1,2.59],
       startle_knock_holder_scramble:[0,.13,.21,.31,.5,.69,1.02,1.59,2.56,3.46],
       nailoong_belly_laugh:[0,.44,.69,.98,1.35,1.56,1.82,2.18,2.75,3.19],
       tablemate_evasion_3tier:[0,.55,1.35,1.85,2.36,3.17,3.55,3.90,4.18,4.78],
       act1_return_knock_holder_spill:[0,.27,.62,.76,.95,1.08,1.4,1.70,1.96,2.24,2.9,4.32],
       hold_hands_out_wait_and_catch:[0,.28,.65,1.2,1.96,2.14,2.32,2.94,3.21,3.82,4.14,4.38],
     };
     if(tap){
       const d=end/60, a=d-4.92;
       seconds[id]=kind==='throw_pen'?[0,.42,.83,1.01,1.32,1.61,1.78,1.87,1.97,2.06,2.10,2.24]:
         kind==='throw_cup'?[0,.47,.94,1.38,1.65,1.86,2.13,2.29,2.45,2.8,3.47,4.22]:
         kind.startsWith('throw_')?[0,.82,1.34,1.83,2.13,2.28,2.48,2.89,a+.01,a+1.13,a+2.4,d-.02]:
         kind==='sip'?[0,.34,.73,.98,1.32,1.81,2.28,2.64,3.22,3.81,4.25,4.88]:
         [...(kind==='stand'?[0,.51,.96,1.42,1.93,2.32]:
          [0,a*.31,a*.64,a*.79,a-.04,a+.10]),a+.52,a+1.03,a+1.65,a+2.4,a+3.85,d-.02];
     }
     const stages=estimate.travelFrames;
     const wide=plan && /^M/.test(id) && cat.getRequestedActionSpec(id).leaveChair;
     const pick=(track,k)=>track[Math.round(k*(track.length-1))];
     const samples=wide&&stages?.stand_up&&stages?.sit_down&&beats?.length?
       [0,pick(stages.clear_seat_space,.73),pick(stages.stand_up,.16),
        pick(stages.stand_up,.46),pick(stages.stand_up,.84),
        pick(stages.walk_to||beats,.18),...(id==='M28'?[.23,.48,.59,.69]:[.12,.37,.62,.86]).map(k=>pick(beats,k)),
        pick(stages.sit_down,.54),end]:
       seconds[id]?seconds[id].map(v=>tick+Math.round(v*60)):
       beats?.length>1 && /^M/.test(id)?[0,...Array.from({length:8},(_,i)=>beats[Math.round((beats.length-1)*(i+0.24)/7.5)]),end]:
       Array.from({length:10},(_,i)=>Math.round(start+(end-start)*i/9));
     // Never parent the camera to the character. The desk, feet and chair
     // must be comparable in screen space from the first to the last frame.
     let eye=[0,1.39,1.43], focus=[0,1.24,.18], fov=34;
     if (side) {
       eye=[-1.23,1.13,.32];focus=[0,.80,-.095];fov=71;
     } else if (id==='finger_heart') {
       eye=[0,1.395,1.225];focus=[.058,1.365,.07];fov=29;
     } else if (id==='cup2_sip'||id==='tablemate_closeup_push_cup2') {
       eye=[-.52,1.38,1.45];focus=[.085,1.19,.27];fov=41;
     } else if (id==='sip'||id==='sip_cocoa_cup_both_hands') {
       eye=[-.52,1.42,1.44];focus=[-.145,1.24,.18];fov=39;
     } else if (wide) {
       eye=[-1.41,1.35,3.14];focus=[.13,.77,.48];fov=51;
       if(id==='M61'){
         eye=[.24,1.52,2.32];focus=[.49,.85,-.28];fov=49;
       }else if(id==='M28'){
         eye=[-1.28,1.13,2.31];focus=[.09,.74,.43];fov=59;
       }else if(id==='M56'){
         eye=[-1.27,1.46,2.18];focus=[-.52,.81,-.24];fov=49;
       }else if(id==='M57'){
         eye=[-.42,1.57,2.47];focus=[-.42,.79,-.35];fov=57;
       }
     } else if (['M29','M35','M43','M45','M53'].includes(id)) {
       eye=[0,1.08,1.02];focus=[0,.974,-.07];fov=31;
     } else if (['M58','M60'].includes(id)) {
       eye=[.30,1.41,1.37];focus=[.106,.90,.20];fov=42;
     } else if (plan && /^M/.test(id)) {
       eye=[-.16,1.16,1.53];focus=[0,.99,.08];fov=36;
     } else if (plan) {
       eye=[.32,1.22,2.27];focus=[0,.98,-.20];fov=49;
     } else if (/^(nod|nod_double|shake_head|tilt_head|small_laugh|pout|sigh_drop)$/.test(id)) {
       eye=[0,1.39,1.20];focus=[0,1.36,.05];fov=29;
     } else if (id.startsWith('page_')) {
       eye=[.085,1.69,1.12];focus=[.035,1.085,.35];fov=43;
     } else if (/^(rooster_|perk_cold|smirk_|neck_snap|stance_|lamp_flicker|twisted_perfunctory_demo)/.test(id)) {
       eye=[0,1.39,1.37];focus=[0,1.255,.18];fov=32;
     } else if (id==='tick_todo'||id==='nb_cross'||id==='doodle_small'||id==='erase'||id==='read_finger') {
       eye=[-.06,1.64,1.04];focus=[.02,1.04,.33];fov=38;
     } else if(id==='asymmetric_eye_lag_stare') {
       eye=[0,1.414,.95];focus=[0,1.408,.026];fov=21;
     } else if (id==='write_card') {
       eye=[-.23,1.57,1.29];focus=[-.04,1.14,.25];fov=40;
     } else if (id==='volume_reach') {
       eye=[-.03,1.39,1.74];focus=[-.07,1.32,.23];fov=42;
     } else if (id==='phone_touch_peek_mute') {
       eye=[.05,1.73,1.31];focus=[.12,1.165,.255];fov=43;
     } else if (id==='ib_spot_escape_brace_frame_exit') {
       eye=[.84,1.52,1.61];focus=[.23,1.24,.05];fov=47;
     } else if (id==='ib_crawl_lunge_snatch_blackout'||id==='ib_blackout_crawl_demand_pen') {
       eye=[-.28,1.44,1.83];focus=[0,1.33,.38];fov=42;
     } else if (id==='fourth_wall_lean_close_whisper') {
       eye=[-.28,1.35,1.25];focus=[0,1.23,.25];fov=42;
     } else if (id==='horror_wraith_stalk') {
       eye=[.07,1.38,1.65];focus=[0,1.27,.18];fov=43;
     } else if (id==='act1_return_knock_holder_spill') {
       eye=[-.38,1.51,1.60];focus=[.045,1.10,.30];fov=45;
     } else if (id.startsWith('type_')||id==='press_enter'||id==='danmaku_read_reply') {
       eye=[.08,1.68,1.17];focus=[0,1.19,.17];fov=44;
     } else if (id==='tablemate_evasion_3tier') {
       eye=[-.48,1.365,1.45];focus=[0,1.15,.22];fov=45;
     } else if (id==='tap_fingers_desk_2tier') {
       eye=[-.50,1.45,1.54];focus=[.09,1.12,.29];fov=42;
     } else if (id.startsWith('stretch')) {
       focus[1]=1.37;fov=46;
     }
     if(tap){
       eye=[0,1.52,1.55];focus=[0,1.196,.275];fov=49;
       if(kind==='phone'||kind==='headphones'){eye=[.73,1.84,1.38];focus=[.1,1.253,.29];fov=44;}
       if(['voice','face','unknown','hair','gesture','lean'].includes(kind)){eye=[0,1.48,1.41];focus=[-.032,1.24,.21];fov=40;}
       if(kind==='stand'){reviewRenderer.localClippingEnabled=false;eye=[-1.55,1.53,-.49];focus=[0,1.157,.065];fov=41;}
     }
     // --stream: Momo's live-room camera (STAGE_CONFIG.camera), 16:9, no per-action framing
     if(window.streamCam){eye=[0,1.52,1.55];focus=[0,1.27,0];fov=30;}
     cam.position.set(...eye);cam.lookAt(...focus);cam.fov=fov;
     cam.aspect=window.streamCam?16/9:1.15;cam.updateProjectionMatrix();if(!window.streamCam)cat.frameCamera(cam,id);
     const fixed=cam.clone();
     // Scripted dollies and horror close-ups run inside render(). Freeze
     // the camera at the final draw call, leaving all lighting and cuts live.
     const render=reviewRenderer.render;
     reviewRenderer.render=function(scene,camera){
       if(camera===cam) camera.copy(fixed);
       return render.call(this,scene,camera);
     };
     if(window.streamCam)reviewRenderer.setSize(640,360,false);
     else reviewRenderer.setSize(detail||wide?552:368,detail||wide?480:320,false);
     for(const t of samples){
       await step(t-tick);
       cam.copy(fixed);
       p.render();
       let frame=canvas;
       if(id==='volume_reach' && p.perf.layers.body?.name===id){
         // The live slider is a DOM element. Project the actual control's
         // knob and both ends into this wider fixed review view.
         const ui=document.createElement('canvas');ui.width=canvas.width;ui.height=canvas.height;
         const g=ui.getContext('2d'); g.drawImage(canvas,0,0);
         const env=p.perf.env, depth=env.cfg.desk.front-.30;
         cam.updateMatrixWorld();
         const pt=()=>{const v=env.volumeTarget(depth).project(cam);return [(1+v.x)*ui.width/2,(1-v.y)*ui.height/2];};
         const val=Number(document.querySelector('#stream-volume').value)/100;
         env.showVolumeSlider(val);const dot=pt();
         env.showVolumeSlider(0);const lo=pt();env.showVolumeSlider(1);const hi=pt();env.showVolumeSlider(val);
         g.lineCap='round';g.lineWidth=6;g.strokeStyle='#647990';g.beginPath();g.moveTo(...lo);g.lineTo(...hi);g.stroke();
         g.strokeStyle='#e4cc9e';g.beginPath();g.moveTo(...lo);g.lineTo(...dot);g.stroke();
         g.beginPath();g.arc(...dot,6,0,Math.PI*2);g.fillStyle='white';g.fill();
         frame=ui;
       }
       frames.push([tick,frame.toDataURL().split(',')[1]]);
     }
     reviewRenderer.render=render;
   }
   await step(10800);
   for(let i=0;i<12;i++)await Promise.resolve();
   if(tap){
     const seen=x=>cues.filter(y=>y===x).length;
     if(seen('tap_knock_stop')!==1||seen('thump_low')!==Number(['throw_holder','throw_cup','throw_book'].includes(kind))||
       seen('sip')!==Number(!['throw_cup','throw_pen'].includes(kind))||seen('pen_cross_screen')!==Number(kind==='throw_pen'))
       throw Error(JSON.stringify(cues));
   }
   const ended=eventsSeen.slice(n).filter(e=>e.id===id);
   if(!result?.done||ended.length!==1||!ended[0].done)
     throw Error(id+JSON.stringify(result)+' at '+tick);
   return {tick,frames,trace,phrase,travelFrames};
 };
}"""

def render(page, name):
    estimate = 1 if name in ('stand_up','sit_down') else 0
    for _ in range(2):
        data = page.evaluate('a=>shoot(...a)', [name,estimate])
        if data['frames']:
            break
        estimate=data
    trace=data['trace']
    if name.startswith(('act3_tap_', 'act3_double_throw_pen')):
        from math import dist
        print('contact mm, drink frames, max step mm',
              min([round(r['touch']*1000,1) for r in trace if r['touch']!=None],default=None),
              sum(r['gap']<.005 for r in trace),
              [max(round(1000*dist(x[h],y[h])) for x,y in zip(trace,trace[1:])) for h in 'LR'])
    if name in ('stand_up','sit_down'):
        dz=trace[-1]['chair']-trace[0]['chair']
        assert dz*(-1 if name=='stand_up' else 1)>0.24, dz
        pressed=[i for i,x in enumerate(trace) if all(
            abs(x[side][1]-.72)<.013 and abs(x[side][2]-.073)<.014 for side in ('left','right'))]
        assert pressed and len(pressed)>90
        if name=='stand_up':
            assert trace[pressed[-1]]['hip']>.87
        else:
            assert max(abs(x['yaw']) for x in trace[:65])>0.85
            assert trace[pressed[0]]['hip']>.86
            heights=[y for x in trace[195:266] for y in x['soles']]
            assert max(map(abs,heights))<.003, (min(heights),max(heights))
            print('pull-in sole height range (m)',min(heights),max(heights))
        print('chair travel, both palms on edge (m, s)',round(dz,3),round(len(pressed)/60,2))
    if name=='sip':
        count=sum(x['gap']<.005 for x in trace)
        assert 0<count<60 and trace[-1]['coaster']<.001
        print('rim near lip (s), coaster offset (m), min left elbow flexion (deg)',
              round(count/60,3),trace[-1]['coaster'],min(x['flex'] for x in trace))
    if name=='finger_heart':
        assert max(abs(x['roll']) for x in trace)>.18
        assert max(x['smile'] for x in trace)>.2
    w,h=Image.open(io.BytesIO(base64.b64decode(data['frames'][0][1]))).size
    cols=4 if len(data['frames'])==12 else 5
    sheet=Image.new('RGB',(cols*w,len(data['frames'])//cols*(h+26)),'#111722')
    draw=ImageDraw.Draw(sheet)
    for i,(frame,blob) in enumerate(data['frames']):
        x,y=i%cols*w,i//cols*(h+26)
        sheet.paste(Image.open(io.BytesIO(base64.b64decode(blob))),(x,y))
        draw.text((x+9,y+h+5),f'{name}   {frame/60:.2f}s',fill='white')
    sheet.save(root/'review'/f'{name}{suffix}.png')
    print(name,data['tick'],flush=True)

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=root/'site')) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    def open_preview(model):
        page=browser.new_page(viewport={'width':900,'height':700})
        page.on('pageerror',lambda e:print(e,flush=True))
        page.route('**/scene.js*',lambda r:r.fulfill(content_type='text/javascript',body=(root/'site/scene.js').read_text().replace('const controller = {','window.reviewCamera=camera;window.reviewRenderer=renderer;const controller = {')))
        page.route('**/data/action-slots.json',lambda r:r.fulfill(path=host/'data/action-slots.json'))
        page.goto(f'http://127.0.0.1:{server.server_port}/?paused=1&model={model}')
        page.wait_for_function('!!window.motionLab')
        page.add_script_tag(path=host/'js/world/action.js')
        page.evaluate(setup)
        if '--stream' in sys.argv: page.evaluate('window.streamCam=true')
        return page

    page=None
    previous=None
    batch=0
    model=None
    (root/'review').mkdir(exist_ok=True)
    errors=[]
    stream='--stream' in sys.argv
    suffix=next((a.split('=',1)[1] for a in sys.argv if a.startswith('--suffix=')),'')+('-stream' if stream else '')
    for name in [a for a in sys.argv[1:] if not a.startswith('--') or a=='--list']:
        target='wraith' if name=='horror_wraith_stalk' else 'momo'
        paired=previous=='stand_up' and name=='sit_down'
        # Bound WebGL resource use while preserving the actual seated transition.
        if model!=target or (batch and not paired):
            if page: page.close()
            page=open_preview(target)
            model=target
            batch=0
        if name=='--list':
            print(json.dumps(page.evaluate('catalog'),ensure_ascii=False))
        else:
            try:
                if name=='sit_down' and not paired:
                    # Reproduce the standing state without overwriting stand_up.png.
                    page.evaluate("shoot('stand_up',1).then(()=>true)")
                render(page,name)
                previous=name
                batch+=1
            except Exception as e:
                previous=None
                batch=1
                errors.append(name)
                print('FAIL',name,e,flush=True)
    browser.close()
    if errors: raise SystemExit(f'Failed: {errors}')
