// 剩下两步直接落到停点左右。目标和支撑点都在世界坐标里，转向不带走已落地的脚。
import {Vector3} from 'three';
import {lowerHipForFoot,freeRight} from './wraith-v2-walk.js';

const v=(x,y,z)=>new Vector3(x,y,z);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
function ease(x,a,b){
  const u=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return u*u*(3-2*u);
}

export function arrivalPlan(rig,S,state,dt,gait){
  const p=state.monster;
  const {stop}=p,{peek,x,z,time}=stop;
  const close=peek?.along==='x' && Math.abs(peek.hand.z-z)<.30;
  const start=S.facing;
  const toPlayer=Math.atan2(state.px-x,state.pz-z);
  const yaw=close ? Math.atan2(0,peek.hand.z-z) :
    Math.abs(wrap(toPlayer-start))<.45 ? toPlayer : start;
  const scale=rig.ch.modelPivot.scale.x;
  const feet=S.feet.map(({point,pitch,yaw:heading},i)=>{
    const side=i?'R':'L';
    // 扒框前给右脚的脚尖和松框转身留出墙边间隙。
    const h=i?-.104:.088,d=i?(close ? .047 : .089):-.065;
    const target=v(x+scale*(h*Math.cos(yaw)+d*Math.sin(yaw)),p.y+scale*.101-rig.pursuer.soleOffset,
      z+scale*(d*Math.cos(yaw)-h*Math.sin(yaw)));
    return {side,point,pitch,target,from:heading+(i?-.058:.058),to:yaw+(i?-.17:.07)};
  });
  // 前摆的脚先接重。两脚离地时，已经伸到身前的那一只先落。
  const ahead=foot=>(foot.point.x-p.x)*Math.sin(start)+(foot.point.z-p.z)*Math.cos(start);
  const left=S.walk?.feet.L.planted,right=S.walk?.feet.R.planted;
  const first=left!==right ? (left?1:0) : (ahead(feet[0])>ahead(feet[1])?0:1);
  const trailing=feet[1-first];
  const released=trailing.point.y-p.y>scale*.133 || ahead(trailing)<-.255;
  return {gait,feet,first,start,yaw,close,released,duration:time+dt,side:peek?.side||0};
}

export function arrive(p){
  const {b,S,m}=p;
  const {feet,first,close,side,duration,released}=S.arrival;
  const u=1-m.stop.time/duration,sign=first===0?1:-1;
  const land=ease(u,0,.33),gather=ease(u,released?0:.27,.96);
  const load=Math.sin(Math.PI*ease(u,.03,.92));
  const catchUp=Math.sin(Math.PI*ease(u,.2,1));
  // 前脚制动时腰先压低，手肘继续前摆，后脚收进来时才卸力。
  p.hip(-.014+sign*.045*load,.881-.055*load,-.012-.054*load+.019*catchUp);
  b.turn('hips',.04-.078*load,-.053-.105*sign*load,-.036+.035*sign*load);
  b.turn('spine',.02+.07*catchUp,.086+sign*.19*load,.054-.043*sign*load);
  b.turn('chest',.034+.032*load,-.11+.11*sign*catchUp,-.045);
  b.turn('shoulderL',0,-.11-.07*load,-.085);
  b.turn('shoulderR',0,.089+.12*sign*catchUp,-.055+.044*load);
  b.face('upperArmL',.036+(.26*sign-(close ? .45 : 0))*catchUp,0,-1.30+.07*load+(close ? .10 : 0));
  const block=close && side>0 ? catchUp : 0;
  freeRight(b,-.13+.36*sign*catchUp-.49*block,.17+.45*catchUp-.52*block,
    .27+.06*load,-.08*catchUp,.34+.39*load);
  p.look(.115-.082*load,-.07-.04*sign*load);
  S.want.jaw=.057+.065*load;
  S.want.brow=.17;
  p.contactTime=duration*.78;
  p.support=()=>{
    const legs=feet.map((f,i)=>{
      const lead=i===first;
      const k=lead?land:gather;
      const a=b.local(f.point),target=b.local(f.target);
      const pitch=f.pitch*(1-k)*(lead?1:1-ease(u,0,.19));
      const point=a.clone().lerp(target,k);
      // 落脚前别让后脚悬在半空。脚掌的滚动绕脚尖，离地后再旋向下个落点。
      const floor=.101+.147*Math.sin(Math.max(0,pitch));
      if(!lead&&!released)point.y+=(floor-point.y)*ease(u,0,.19);
      point.y=Math.max(floor,point.y)+(lead ? .006 : released ? .045 : .073)*Math.sin(Math.PI*k);
      const turn=wrap(f.from-S.facing)+wrap(f.to-f.from)*k;
      const knee=v((i?-.16:.16)+(close?side:0)*ease(u,.36,.9),0,1);
      knee.applyAxisAngle(v(0,1,0),.63*wrap(turn-(i?-.17:.07)));
      lowerHipForFoot(p,f.side,point);
      return {point,knee,pitch,turn};
    });
    for(const [i,{point,knee,pitch,turn}] of legs.entries()){
      p.foot(feet[i].side,point.x,point.y,point.z,pitch,turn,knee);
    }
  };
}
