// Live streamer at her desk. Coordinates in metres on a plane above the book.
// The room host supplies the pointer by raycasting it onto this plane. Without
// a pointer (e.g. motion lab) the feather follows the same path as 芝士's.
import {Vector3} from 'three';
import {ease} from '../stage/rig.js';

const path = [
  [0, .25, 1.13], [1.45,.17,1.455], [2.72,-.19,1.42], [3.21,.13,1.439],
  [3.65,.034,1.438], [3.93,-.046,1.405], [4.18,.018,1.39], [4.6,.061,1.42],
  [5.15,-.19,1.445], [5.82,.075,1.31], [6.35,.092,1.306],
  [7.28,.19,1.312], [8.1,.23,1.25], [8.96,.35,1.06]
];
function sweep(t,v) {
  const b=path.findIndex(k=>k[0]>t);
  const [end,x,y]=path[b<0 ? path.length-1 : b];
  const [start,x0,y0]=path[b<0 ? path.length-2 : Math.max(0,b-1)];
  const w=end===start ? 1 : ease.sine(Math.min(1,(t-start)/(end-start)));
  v.set(x0+(x-x0)*w,y0+(y-y0)*w,.365);
}
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const farewell=3.2;
// Require successive fast crossings near her face. Parking the mouse,
// one sudden touch, or shaking in a far corner cannot provoke a reaction.
function tease(s,dt,t,before){
  if(s.poutAt>=0||!s.pointer||dt<=0||s.holding)return;
  const {x,y}=s.tip;
  const dx=x-before.x,dxSign=Math.sign(dx);
  const near=Math.abs(x)<.315 && y>1.19 && y<1.56;
  if(!near || t-s.lastPass>1.05){
    s.passes=0;s.run=0;s.direction=0;
  }
  if(!near||Math.abs(dx)/dt<.65)return;
  if(dxSign!==s.direction){
    s.direction=dxSign;s.run=0;s.lastPass=t;
  }
  const distance=s.run;
  s.run+=Math.abs(dx);
  if(distance<.145 && s.run>=.145){
    s.passes++;
    s.lastPass=t;
  }
}
export default {
  name:'cat_wand',zh:'逗猫棒',group:'story',layer:'body',hands:'L',pen:'free',interruptible:false,
  dur:(_,opts)=>(opts.demo ? 9 : 14)+farewell,
  init(c) {
    const s=c.inst.params.toy={
      passes:0,run:0,direction:0,lastPass:-10,poutAt:-10,tilt:0,
      demo:!!c.opts.demo, tip:new Vector3(.25,1.13,.365),
      target:new Vector3(.18,1.33,.365), hand:new Vector3(), pointer:false,
      time:0, playUntil:c.dur-farewell, energy:0, reachAt:-10, swatAt:-10, holding:false,
      catchAt:-10, releaseAt:-10, offset:new Vector3(), velocity:new Vector3(), released:new Vector3(),
    };
    c.perf.emit('catWand',s);
  },
  run(c) {
    const {P,perf,t,rig}=c,s=c.inst.params.toy;
    const dt=clamp(t-s.time,0,.1);
    const end=s.playUntil;
    c.emit(end,'motionCue',{phase:'wand_smile'});
    s.time=t;
    const before=s.tip.clone();
    if(s.demo || !s.pointer && !s.interactive) {
      sweep(t*9/end,s.tip);
      s.target.copy(s.tip);
    } else s.tip.lerp(s.target,1-Math.exp(-dt*22));
    const x=s.tip.x, y=s.tip.y, d=s.tip.distanceTo(before);
    if(s.interactive && t<end){
      tease(s,dt,t,before);
      if(s.passes>=3 && s.poutAt<0 && t<end-2.72 && t-s.reachAt>1.16 && !s.holding){
        s.poutAt=t;
        perf.emit('motionCue',{phase:'wand_pout'});
      }
    }
    const a=s.poutAt;
    const stare=c.env4(a,a+.16,a+1.42,a+1.82);
    const pout=c.env4(a+.05,a+.32,a+1.31,a+1.79);
    const snub=c.env4(a+.69,a+1.01,a+1.39,a+2.04);
    const smile=c.env4(a+1.54,a+1.98,a+2.20,a+2.67);
    perf.writePause=true;
    perf.writeActive=false;

    // Only reach when there is actually something to hit. Save the planned
    // interception point for each swing; she can miss if the player dodges.
    if(s.demo || !s.interactive) {
      s.swatAt=3.45; s.reachAt=5.13;
      s.hand.set(.092,1.306,.365);
    } else if (t-a>2.32 && t<end-2.85 && t-s.reachAt>2.6 && t-s.swatAt>1.3) {
      s.energy=s.energy*Math.exp(-dt/1.3)+Math.min(.08,d);
      if(Math.abs(x)<.235 && y>1.2 && y<1.5) {
        if(s.energy>.36) {
          s.reachAt=t;
          s.hand.set(clamp(x,.006,.21),clamp(y,1.20,1.36),.365);
          s.energy=0;
        } else if(Math.abs(x)<.063 && Math.abs(y-1.412)<.056) s.swatAt=t;
      }
    }
    const since=t-s.reachAt;
    const swat=c.env4(s.swatAt,s.swatAt+.51,s.swatAt+.69,s.swatAt+1.28);
    const retract=a>=0&&a>=s.reachAt?c.w(a,a+.43):0;
    const reach=c.env4(s.reachAt,s.reachAt+.68,s.reachAt+2.06,s.reachAt+2.8)*(1-retract);
    const close=c.env4(s.reachAt+.71,s.reachAt+.93,s.reachAt+1.92,s.reachAt+2.16);
    const push=c.env4(s.reachAt+1.76,s.reachAt+2.26,s.reachAt+2.32,s.reachAt+2.79);
    const k=Math.max(swat,reach);
    const L=P.L;
    if(k>0) {
      const dst=swat>0 ? new Vector3(.02,1.327,.345) : s.hand.clone();
      dst.x+=.113*push;
      dst.y+=.01*push;
      L.pos.lerp(dst,k);
      L.a1='f'; L.a2='p';
      L.d1.lerp(new Vector3(-.43,.52,.69),k).normalize();
      L.d2.lerp(new Vector3(-.8,-.39,-.24),k).normalize();
      L.pole.lerp(new Vector3(.6,-.83,-.25),k);
      L.grip='relaxed'; L.grip2='fist'; L.gmix=close;
      L.hl=.042; L.fingers=null;
    }
    const palm=rig.effectorWorld('L','palm');
    if (!s.holding && since<1.15 && close>.09 && palm.distanceTo(s.tip)<.024) {
      // Keep the quill where the fingers actually met it as the grip closes.
      s.catchAt=t;s.holding=true;
      s.offset.copy(s.tip).sub(palm);
      perf.emit('motionCue',{phase:'wand_caught'});
    }
    if(s.holding && close<=.09) {
      s.releaseAt=t-dt;s.holding=false;
      s.released.copy(before);
    }
    if(s.holding){
      s.tip.copy(palm).addScaledVector(s.offset,1-c.w(s.catchAt,s.catchAt+.16));
      if(dt>0)s.velocity.subVectors(s.tip,before).divideScalar(dt).clampLength(0,.65);
    } else if(t-s.releaseAt<.45){
      // Carry her push into the free swing, then let the cord take up the
      // slack, even if the player dragged far away while she held the bell.
      const elapsed=t-s.releaseAt;
      const free=s.released.clone().addScaledVector(s.velocity,.16*(1-Math.exp(-elapsed/.16)));
      s.tip.lerp(free,1-c.w(s.releaseAt,s.releaseAt+.45));
    }
    // The eyes acquire the lure before the neck and shoulders turn after it.
    // Meet the viewer's eyes directly from the feather, without a dip to the book.
    const follow=c.w(0,.32), viewer=c.w(end-.32,end+.08);
    const lean=c.env4(end-.08,end+.72,end+1.52,c.dur);
    const eyes=c.env4(end+.03,end+.55,end+1.24,c.dur);
    const lips=c.env4(end+.19,end+.77,end+1.85,c.dur);
    const release=c.w(end+2.12,c.dur);
    s.tilt+=(clamp(s.tip.x/.28,-1,1)-s.tilt)*(1-Math.exp(-dt*10));
    const tilt=(s.interactive?s.tilt:clamp(s.tip.x/.28,-1,1))*follow*(1-stare)*(1-viewer);
    P.gaze.lerp(s.tip,follow).lerp(c.look('camera'),Math.max(stare,viewer)); P.fixate='lock'; P.headFollow=.55;
    P.hl.gazeHead=.135; P.hl.head=.098; P.hl.body=.17;
    P.head.z=-.20*tilt+.115*snub-.075*smile-.105*lean;
    P.head.x+=.095*swat+.105*pout-.20*snub+.095*smile;
    P.head.y+=.45*snub;
    P.lean.y+=tilt*.18+.15*snub;
    P.lean.z-=tilt*.062;
    P.lean.x+=.10*reach-.065*swat+.075*pout-.15*snub+.052*lean;
    P.shL.y+=.08*k+.055*snub;
    P.lid=.04+.22*swat+.07*close+.14*pout;
    // Keep the jaw at rest. The full-face happy morph also opens the
    // mouth, so use the separate eye and lip shapes throughout this clip.
    P.expr.happy=0;
    P.mouth=0;
    rig.setMorph('Fcl_BRW_Angry',.32*swat+.94*pout);
    rig.setMorph('Fcl_EYE_Angry',.55*pout);
    // Blend back to the rig's resting lip corners before releasing the smile.
    rig.setMorph('Fcl_MTH_Angry',.87*pout+rig.restMouth*release);
    rig.setMorph('Fcl_MTH_Small',.32*pout);
    rig.setMorph('Fcl_EYE_Joy',.15*swat+.25*close*(1-pout)+.48*smile+.38*eyes);
    rig.setMorph('Fcl_MTH_Fun',(.15*follow*(1-release)+.17*swat+.21*close)*(1-pout)+.48*smile+.68*lips);
  },
  end(c) {
    if(c.completed) {
      const hold=c.opts.demo ? 2050 : 700;
      c.perf.gaze(c.look('camera'),{hold,follow:.55});
      c.perf.settleUntil=c.perf.time+hold/1000+2;
    }
    for(const id of ['BRW_Angry','EYE_Angry','MTH_Angry','MTH_Small','EYE_Joy','MTH_Fun']){
      c.rig.setMorph('Fcl_'+id,0);
    }
  },
};
