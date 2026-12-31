// The last tug brings her up from beneath the frame. No sitting-up cut
// and no act4 palm strike. Keep the yellow pen on the real left fingertips
// until the tip has cleared the holder.
import {Vector3 as V, Quaternion, MathUtils} from 'three';
import {ensurePenHolderProp, HOLDER_H, PEN_L} from '../fixtures/pen-holder-prop.js';
import {ease} from '../stage/rig.js';
import {handFlat} from '../stage/actions.js';
import {tablemateFold} from './act5_tablemate_settle.js';
import {straightenChair} from './slow-room.js';
import {turnChair} from './seat-return.js';

const GRIP=.35, VOICE=2.6, RELEASE=7.94, END=10.94;
const UP=new V(0,1,0);
const ramp=(c,a,b)=>c.w(a,b,ease.io);
const bias=.013;
const gripPad=(rig,joint,offset)=>rig.nb('left'+joint+'Distal').localToWorld(offset);
// Keep both soles on the same patch of floor through the crouch and
// rise. Solve from this frame's smoothed pelvis, not from a timer for
// the knees. Transfer the load back to the chair before folding the legs.
function feet(legs,seated){
  for(const {thigh,shin,foot,ankle,rest,sign} of legs){
    const hip=thigh.getWorldPosition(new V());
    const aim=ankle.clone().sub(hip);
    const a=shin.position.length(), b=foot.position.length();
    const d=MathUtils.clamp(aim.length(),Math.abs(a-b)+.0001,a+b-.0001);
    const along=(a*a+d*d-b*b)/(2*d);
    aim.normalize();
    const pole=new V(.18*sign,0,1);
    pole.addScaledVector(aim,-pole.dot(aim)).normalize();
    const knee=aim.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
    const thighQ=new Quaternion().setFromUnitVectors(shin.position.clone().normalize(),knee.clone().normalize());
    const shinQ=new Quaternion().setFromUnitVectors(foot.position.clone().normalize(),aim.multiplyScalar(d).sub(knee).normalize());
    thigh.quaternion.copy(thigh.parent.getWorldQuaternion(new Quaternion()).invert().multiply(thighQ)).slerp(rest[0],seated);
    shin.quaternion.copy(thighQ.invert().multiply(shinQ)).slerp(rest[1],seated);
    foot.quaternion.copy(shinQ.invert()).slerp(rest[2],seated);
    thigh.updateMatrixWorld(true);
  }
}

export default {
  name:'pen_confront',
  zh:'从画框下抓住黄笔，仰头起身、举笔逗人、插回笔筒后坐正',
  group:'story',layer:'body',hands:'both',pen:'any',interruptible:false,
  dur:()=>END,
  init(c) {
    const prop=ensurePenHolderProp(c.rig,c.cfg);
    prop.setHeroOffscreen(true);
    c.rig.vrm.scene.visible=false;
    c.perf.penInHand=false;
    c.P.penHeld=0;
  },
  run(c) {
    const {P,t,rig,cfg}=c;
    const prop=ensurePenHolderProp(rig,cfg), pen=prop.pens[0];
    const top=cfg.desk.top;
    const reveal=c.w(.67,1.94), rise=c.w(1.98,3.54);
    const watch=c.w(1.84,2.19)*(1-c.w(2.27,2.59));
    const lift=ramp(c,3.7,4.57), spin=ramp(c,4.56,5.57);
    // Look to the cup before the elbow leads the hand out. Keep the tip
    // above the other pens until the pinch is over the mouth.
    const glance=c.w(5.73,6.29)*(1-c.w(8.12,8.97));
    const back=c.w(6.04,7.45), square=c.w(6.46,7.5);
    const lower=c.w(7.21,7.98), release=c.w(RELEASE,8.18);
    const drop=c.w(8.09,9.38), sit=c.w(8.34,9.68), fold=c.w(9.24,10.7);
    const away=1-sit, reach=c.w(5.92,7.33)*(1-c.w(8.1,9.3));
    c.perf.writeActive=false; c.perf.writePause=true; c.perf.penInHand=false;
    P.penHeld=0; P.blink=false; P.still=1; P.fixate='lock'; P.noise=0;
    P.hl.body=.038; P.hl.head=.032;
    const legs=c.saved('legs',()=>['left','right'].map((side,i)=>{
      const [thigh,shin,foot]=['UpperLeg','LowerLeg','Foot'].map(j=>rig.nb(side+j));
      const sign=i===0?1:-1;
      return {thigh,shin,foot,sign,ankle:new V(.097*sign-.03,.212,-.048+.035*sign),
        rest:[thigh,shin,foot].map(b=>b.quaternion.clone())};
    }));
    straightenChair(c,c.w(0,2.35));
    // She moves the chair back only as she rises. The wheels roll forward
    // after the seat has taken her weight, not in lockstep with her pelvis.
    turnChair(c.env,0,.145*c.w(2.4,3.84)*(1-c.w(9.24,10.52)));
    const up=(top-.012-rig.hipRest.y);
    P.hip.set(-.047*away+.115*back*away,-.618*(1-reveal)-.168*(reveal-rise)+up*rise*away,
      -.146*(1-reveal)-.065*reveal*away+.02*lift*(1-back)+.038*reach);
    P.lean.set(.23+.16*(1-reveal)+.17*Math.sin(rise*Math.PI)+.095*lift*(1-back)+.36*reach,-.22*reach,-.05*away);
    P.shL.set(.054*c.env4(6,6.81,7.05,7.91),.19*reach);
    P.shR.set(-.038*reach,.082*reach);
    P.headFollow=.17+.32*rise;
    P.eyeSoft=.085;
    P.hl.gazeHead=.085;
    P.head.set(.34*(1-reveal)-.32*(reveal-rise)+.14*watch+.035*back*away,
       .15*watch,-.115*(1-back)+.095*spin);
    P.gaze.copy(c.look('camera'));
    P.eyesWide=t<2.48;
    rig.hairFront=.32*(1-rise);
    rig.setMorph('Momo_MTH_DetachedSmile_L',.38*lift*(1-back));
    const shoulder=c.w(.36,1.10), brace=c.w(.86,1.62);
    const left=P.L, right=P.R;
    // Raise the heel of the palm behind the desk, then reach forward
    // once the fingers have cleared its edge. Load it as the head rises.
    const braceY=top+.026-.185*(1-c.w(.51,1.09))+.041*c.env4(.8,1.12,1.2,1.64);
    handFlat(right,new V(-.16,braceY,-.112+.28*brace),'R',-.11);
    right.hl=.056;
    right.pole.z=-.41;
    // Lead with the heel of the hand. Uncurl the wrist as it bears weight.
    const heel=1-c.w(1.03,1.78);
    right.d1.y+=.8*heel;
    right.d1.x-=.26*heel;
    for (const arm of [left,right]) {
      arm.elbowY=top+.042;
      arm.elbowSupport=(1-rise)*(arm===left?c.w(.91,1.56):.85*brace);
    }
    const turnAngle=(.65+.31*shoulder)*(1-lift)-.68*spin+.46*lift;
    const angle=turnAngle*(1-square)+.29*Math.sin(Math.PI*back)-.04*square;
    const dir=new V(Math.sin(angle),-Math.cos(angle),.13*(1-square)-.085*square).normalize();
    const slot=prop.slotInsideTransform(0);
    const mouth=slot.pos.clone().addScaledVector(UP,HOLDER_H-.006+bias+.012+.083*(1-lower));
    mouth.add(new V(.032,.012-.033*lower,.012));
    const target=new V(.142,top-.073,-.064)
        .lerp(new V(.165,top+.177,.19),shoulder)
        .lerp(new V(.168,top+.29,.318),rise)
        .lerp(new V(.09,top+.376,.442),lift)
        .lerp(mouth,back)
        .lerp(new V(.176,top+.033,.21),drop);
    target.y+=.044*Math.sin(Math.PI*back)+.072*Math.sin(drop*Math.PI)+.031*c.env4(8,8.28,8.49,9.08);
    target.z-=.106*c.env4(.35,.66,.79,1.05);
    target.z-=.05*Math.sin(Math.PI*back)+.034*Math.sin(Math.PI*drop);
    target.x+=.04*Math.sin(Math.PI*drop);
    P.gaze.lerp(target.clone().add(new V(.026,.075,.19)),watch).lerp(slot.pos.clone().addScaledVector(UP,HOLDER_H*.48),glance);
    left.eff='volumeGrip'; left.a1='f'; left.a2='p';
    left.pos.copy(target);
    left.d1.set(-.21-.22*lift*(1-back)-.29*Math.sin(Math.PI*drop),
      .09+.32*lift*(1-back)-.14*lower+.21*Math.sin(Math.PI*drop),1).normalize();
    left.d2.set(-.83,-.44,-.12).lerp(new V(0,-1,0),drop).normalize();
    left.pole.set(.44+.22*reach,-.68+.17*reach,-.43-.21*Math.sin(Math.PI*drop));
    left.grip='pinch';left.grip2='relaxed';left.gmix=release;left.hl=.034;
    if(fold>0) {
      const hands=[left,right].map((h,i)=>({p:rig.wristFor(i?'R':'L',h),f:h.d1.clone(),d:h.d2.clone()}));
      tablemateFold(c,fold);
      for(const [i,h] of [P.L,P.R].entries()) {
        const {p,f,d}=hands[i];
        const k=i===0?c.w(9.24,10.3):c.w(9.62,10.7);
        h.pos.lerpVectors(p,h.pos.clone(),k);h.pos.y+=(i===0?.023:.044)*Math.sin(k*Math.PI);
        h.d1.lerpVectors(f,h.d1.clone(),k).normalize();
        h.d2.lerpVectors(d,h.d2.clone(),k).normalize();
      }
    }
    left.straight=right.straight=true;
    c.at(0,()=>{rig.snapAll(P);rig.resetPhysics();});
    c.at(GRIP,()=>{rig.vrm.scene.visible=true;});
    c.inst.afterPose=()=>{
      feet(legs,c.w(9.32,10.82));
      if(t<RELEASE) {
        const thumb=gripPad(rig,'Thumb',new V(.0164,-.0027,.0067));
        const index=gripPad(rig,'Index',new V(.0174,-.0066,-.0005));
        prop.heroOffscreen=false;
        const pinch=thumb.lerp(index,.5);
        const axis=slot.pos.clone().sub(pinch);
        axis.y=-(PEN_L*.5+bias);
        dir.lerp(axis.normalize(),square).normalize();
        // Close around the bottom of the barrel first. Feed it through
        // the fingers as the wrist clears the desk and the elbow rises.
        const gripOffset=bias-.063*(1-c.w(.56,1.29));
        prop.setPenHeldByHand(0,pinch,dir,gripOffset);
        if(t<GRIP)pen.mesh.visible=false;
        if(t<GRIP+.09)c.perf.emit('pen_confront_align',{amount:c.w(0,GRIP),t});
        c.emit(GRIP,'pen_confront_grip');
      } else if(t<RELEASE+.136) {
        const from=c.saved('released',()=>({pos:pen.mesh.position.clone(),q:pen.mesh.quaternion.clone()}));
        const k=MathUtils.clamp((t-RELEASE)/.136,0,1);
        pen.mesh.position.lerpVectors(from.pos,slot.pos,k*k);
        pen.mesh.quaternion.slerpQuaternions(from.q,slot.quat,k);
        pen.mesh.updateMatrixWorld(true);
      } else {
        prop.placePenInSlot(0);
        c.emit(RELEASE+.136,'foley',{sfx:'old_pen_in'});
      }
    };
    c.emit(2.56,'foley',{sfx:'seat_slide'});
    c.emit(9.31,'foley',{sfx:'seat_settle'});
    c.emit(VOICE,'pen_confront_voice');
    c.emit(4.65,'pen_confront_want');
  },
  end(c) {
    const {rig,perf}=c;
    rig.releaseEmptyChair?.();
    turnChair(c.env,0,0);
    rig.vrm.scene.visible=true;rig.hairFront=0;rig.setMorph('Momo_MTH_DetachedSmile_L',0);
    for(const {thigh,shin,foot,rest} of c.inst.params.legs||[]){
      [thigh,shin,foot].forEach((bone,i)=>bone.quaternion.copy(rest[i]));
    }
    perf.penInHand=false;
    if(c.completed)rig._sharedPenHolderProp.placePenInSlot(0);
  }
};
