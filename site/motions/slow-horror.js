import * as T from 'three';
import { CLIPS, handFlat } from '../stage/actions.js';
import { chair, ageing, double } from './slow-room.js';

const V=T.Vector3;
function clip(name,zh,duration,run,end){
  return {name,zh,group:'story',layer:'body',hands:'both',pen:'free',
    interruptible:false,dur:()=>duration,run(c){
      Object.assign(c.P,{still:1,blink:false,noise:0,breath:0,headFollow:0});
      run(c);
    },end};
}
function take(c,start){
  if(c.t<start)return;
  const local=Object.create(c);
  Object.defineProperty(local,'t',{value:c.t-start});
  CLIPS.pen_take.run(local);
  c.at(start+.57,()=>{c.perf.penInHand=true;});
}
function returnUp(c){
  const {P,rig,cfg}=c;
  const edge=cfg.desk.front-cfg.desk.depth;
  const rise=c.w(6.55,8.38),peek=c.w(2,5.95);
  P.hl.body=.024;
  P.hip.set(-.038*(1-rise),(-.704+.282*peek)*(1-rise),-.182*(1-rise));
  P.lean.set(.04+.11*rise,0,-.055*(1-rise));
  P.head.x=.09*(1-rise);
  P.gaze.copy(c.look('camera'));P.gaze.y+=.48*c.env4(4.7,6,6.9,8.2);
  P.eyesWide=true;
  for(const side of ['L','R']){
    const h=P[side],left=side==='L',s=left?1:-1;
    const curl=c.w(1.16,1.95),lift=left?c.w(.28,1.32):c.w(6.5,7.7);
    const out=c.w(7.35,8.69);
    const p=new V(.16*s,cfg.desk.top-.19+.235*lift-.022*curl*lift,edge-.088+.072*lift);
    p.lerp(h.pos,out);p.y+=.05*Math.sin(Math.PI*out);
    handFlat(h,p,side,0);h.hl=.018;
    h.d1.set(0,(1-curl)*.92*(1-out),.45+curl*.55).normalize();
    h.fingers=[.86,.46,.51,.54,.55].map(x=>x*curl*(1-out));
  }
  c.at(0,()=>{rig.snapAll(P);rig.resetPhysics();rig.vrm.scene.visible=false;});
  c.at(.46,()=>{rig.vrm.scene.visible=true;});
  c.emit(0,'desk_silent');c.emit(1.72,'desk_grip');
  take(c,8.74);P.expr.happy=.28*c.w(9.25,10);
}
function glass(c){
  const {P,rig}=c, {camera,renderer}=WW.stage;
  const k=c.env4(.35,5.7,16.15,21);
  P.lean.x=.15+.46*k;P.head.x=-.49*k;P.hip.y=.055*k;
  P.gaze.copy(camera.position);P.hl.body=.055;
  for(const side of ['L','R']){
    const h=P[side],s=side==='L'?1:-1;
    const a=c.env4(side==='L'?2.4:3,5.85,16,19.6);
    h.pos.lerp(new V(.148*s,1.377,.437),a);h.pos.y+=.056*Math.sin(a*Math.PI);
    h.d1.lerp(new V(.09*s,1,0),a).normalize();
    h.d2.set(0,-Math.cos(a*Math.PI/2),Math.sin(a*Math.PI/2));
    h.grip='flat';h.hl=.036;
  }
  const scale=1+1.65*k,face=c.head(0,.025,.08).project(camera);
  const offset=-face.y*.5*k;
  renderer.domElement.style.transform='scale('+scale+') translateY('+offset*-100+'%)';
  c.at(6,()=>{
    const palms={};
    for(const side of ['L','R']){
      const p=rig.effectorWorld(side,'palm').project(camera);
      palms[side]=[.5+p.x*scale/2,.5-(p.y/2+offset)*scale];
    }
    c.perf.emit('glass_contact',{palms});
  });
  c.emit(16,'glass_release');
}
export const slowHorror=[
  clip('act4_underdesk_return','扣住桌沿，升回座位',10.4,returnUp,c=>{c.rig.vrm.scene.visible=true;}),
  clip('act4_empty_turn','空椅转正下陷',30,c=>{
    c.saved('turn',()=>chair(c))(c);
    c.emit(20,'chair_scratch');
  },c=>c.inst.params.turn?.close(c.completed)),
  clip('act3_wet_merge','湿透的来客坐进分身',23,c=>{
    c.saved('visitor',()=>double(c))(c);
    c.emit(.1,'drip_start');c.emit(19.6,'drip_stop');
    c.at(19.6,()=>c.inst.params.visitor.resume());
    take(c,20);if(c.t>=20.8)CLIPS.write.run(c);
  },c=>c.inst.params.visitor?.close()),
  clip('act5_glass_hold','隔着玻璃按住十秒',21.5,glass,c=>{
    WW.stage.renderer.domElement.style.transform='';
    if(!c.completed)c.perf.emit('glass_release');
  }),
  clip('act5_age_1030','一千零三十天',17,c=>{
    c.saved('decay',()=>ageing(c))(c);
    c.emit(1.5,'lamp_out',{index:0});c.emit(3.6,'lamp_out',{index:1});
    c.emit(16.5,'pen_only');
  },c=>{if(!c.completed)c.inst.params.decay?.close();}),
];
