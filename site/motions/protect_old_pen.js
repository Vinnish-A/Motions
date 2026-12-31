// 桌前按住和从门外赶回来夺走共用左手。旧笔的碰撞点由拖动最后的位置传进来。
import {Vector3} from 'three';
import {handFlat} from '../stage/actions.js';
import {retainPosture} from './act3_unheld.js';
import {ensurePenHolderProp} from '../fixtures/pen-holder-prop.js';

export default {
  name:'protect_old_pen',zh:'按住笔筒里露出的旧笔帽',layer:'body',group:'story',
  pen:'any',hands:'L',interruptible:false,dur:(_,o)=>o.retrieve?2.05:1.7,
  init(c){
    const prop=ensurePenHolderProp(c.rig,c.cfg);
    const p=c.inst.params;
    p.palm=c.rig.effectorWorld('L','palm').clone();
    p.point=prop.pens[0].mesh.position.clone();
    p.cap=prop.penUpperCapWorld(0);
    p.initial=prop.pens[0].mesh.quaternion.clone();
    p.end=prop.slotInsideTransform(0);
  },
  run(c){
    const {rig,perf,P,t}=c, p=c.inst.params, hand=P.L;
    const take=!!c.opts.retrieve;
    const reach=c.w(0,take?.32:.36), hold=reach*(1-c.w(1.12,c.dur));
    const lift=take?c.w(.34,.80):0, lower=take?c.w(.80,1.03):0;
    const prop=rig._sharedPenHolderProp, hero=prop.pens[0];
    perf.writePause=true;perf.writeActive=false;
    const glance=c.w(.39,.57);
    P.gaze.copy(p.cap).lerp(c.look('camera'),glance);P.headFollow=.65;
    P.lean.x+=.17*hold; P.lean.y-=.12*hold;P.blink=false;
    if(!take){
      P.hip.x+=.054*hold;
      P.hip.z+=.044*hold;
      P.shL.y+=.18*hold;
      P.lean.y+=.25*hold;
    }
    if(take)retainPosture(c,1-c.w(0,.29),1-c.w(.31,.76),1-c.w(.12,.91));
    const point=p.point.clone();
    if(take)point.y+=.046*c.w(0,.31);
    const target=take?point.clone().lerp(p.end.pos,lift):p.cap.clone();
    if(take)target.y+=.187*lift-.053*lower;
    else{
      const press=c.w(.36,.53);
      hero.mesh.position.copy(p.point).lerp(p.end.pos,press);
      hero.mesh.quaternion.copy(p.initial).slerp(p.end.quat,press);
      target.copy(prop.penUpperCapWorld(0));
      target.z-=.012;
      target.y+=.046*c.env4(1.06,1.27,1.27,1.55);
    }
    handFlat(hand,p.palm,'L',-.24);
    hand.straight=true;
    hand.pos.lerp(target,hold);
    hand.pos.y+=(take ? .021 : -.006)*hold+.093*Math.sin(Math.PI*reach);
    if(!take) {
      hand.d1.set(-.24+.77*hold,-.05+.06*hold,1).normalize();
      hand.d2.set(0,-1,0);
      hand.pole.set(.46+.23*hold,-.70,-.54);
    }
    const pinch=take?c.env4(.22,.40,1.00,1.14):0;
    hand.grip='flat';hand.grip2='pinch';hand.gmix=pinch;
    if(take){
      hand.pos.x+=.031*pinch;
      hand.pos.z-=.023*pinch;
      hand.pos.y+=.029*pinch+.052*c.env4(1.02,1.21,1.21,1.61);
    }
    hand.hl=.028-.016*reach;P.hl.body=.04;P.hl.finger=.026;
    if(take){
      c.inst.afterPose=()=>{
        if(t<1.03){
          const thumb=rig.nb('leftThumbDistal').localToWorld(new Vector3(.0164,-.0027,.0067));
          const index=rig.nb('leftIndexDistal').localToWorld(new Vector3(.0174,-.0066,-.0005));
          hero.mesh.quaternion.copy(p.initial).slerp(p.end.quat,lift);
          const shaft=new Vector3(0,-1,0).applyQuaternion(hero.mesh.quaternion);
          const centre=thumb.lerp(index,.5).addScaledVector(shaft,.014);
          hero.inHolder=t<.26;
          hero.mesh.position.copy(point).lerp(centre,c.w(.32,.41));
        }else if(t<1.195){
          const from=c.saved('releasePoint',()=>hero.mesh.position.clone());
          const f=(t-1.03)/.165;
          hero.mesh.position.lerpVectors(from,p.end.pos,f*f);
        }else prop.placePenInSlot(0);
        hero.mesh.updateMatrixWorld(true);
      };
    }
    c.emit(take?.32:.36,'old_pen_contact',{take});
    if(take)c.emit(1.195,'foley',{sfx:'old_pen_in'});
  },
};
