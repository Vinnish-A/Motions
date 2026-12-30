// 只保留前一帧的实姿和正在交接的起点。第二次打断时，取的已经是上一次混合后的身体。
import {Quaternion, Vector3} from 'three';

const clamp=x=>Math.min(1,Math.max(0,x));
function ease(x,start=0,end=1){
  const t=clamp((x-start)/(end-start));
  return t*t*(3-2*t);
}

// 保存上一帧开始时的姿势。下一帧再读骨骼时，上一帧的被动摆臂和接触解算已经做完。
export function beginPose(rig,S,hips,dt,change){
  const {bones}=rig.ch;
  const past=S.history;
  if(change){
    rig.hipFrom=hips.position.clone();
    rig.blend=past?0:1;
    rig.initialized=true;
    if(past){
      const speed=1/past.dt;
      const rotations=bones.map(({quaternion:q},i)=>{
        const d=past.q[i].clone().invert().multiply(q);
        const axis=new Vector3(d.x,d.y,d.z);
        const angle=2*Math.atan2(axis.length(),Math.abs(d.w));
        return {q:q.clone(),axis:axis.normalize(),rate:Math.sign(d.w)*Math.min(6,angle*speed)};
      });
      S.fade={rotations,velocity:hips.position.clone().sub(past.hip).multiplyScalar(speed).clampLength(0,.6),
        heel:S.heel,age:0};
    }
  }
  if(dt>0){
    const h=S.history??={q:bones.map(()=>new Quaternion()),hip:new Vector3()};
    h.hip.copy(hips.position);
    h.dt=dt;
    bones.forEach((bone,i)=>h.q[i].copy(bone.quaternion));
  }
  S.heel=null;
}

// 接触和突袭有自己的时限。自由姿势按实际要转过的角度留时间，视线先到，指尖最后到。
function duration(p,fade,origin){
  const {S,b}=p;
  if(p.contactTime)return p.contactTime;
  if(S.releasing)return .26;
  if(S.brake)return .285;
  if(S.pivoting)return .106;
  if(p.m.peek)return .34;
  if(S.gather)return origin.y<.7 ? .36 : .23;
  if(S.id==='blackout_blink_lunge')return .07;
  if(S.id==='stair_crawl')return .24;
  if(S.walk)return .29;
  if(fade.heel==null||S.heel==null)return .16;
  const angle=Math.max(...['chest','upperArmR','lowerArmR','handR'].map(n=>
    fade.rotations[b.ch.boneIndexByName[n]].q.angleTo(b.B(n).quaternion)));
  return .32+.24*clamp(angle/2.65);
}

function weight(name,u){
  if(name==='head'||name==='neck')return ease(u,0,.72);
  if(name==='hips'||name==='spine')return ease(u,0,.88);
  if(name==='chest'||name.startsWith('shoulder'))return ease(u,.02,.90);
  if(name.startsWith('upperArm'))return ease(u,.04,.94);
  if(name.startsWith('lowerArm'))return ease(u,.06,.98);
  return ease(u,.08,1);
}

export function blendPose(rig,p,stance){
  const {S,hips,dt}=p,fade=S.fade;
  if(!fade)return;
  fade.duration??=duration(p,fade,rig.hipFrom);
  const previous=rig.blend;
  fade.age+=dt;
  const u=rig.blend=clamp(fade.age/fade.duration);
  if(u===1){
    S.fade=null;
    return;
  }
  // 积分一段衰减的角速度，出手中途被打断也没有静止的一帧。
  const carry=-.042*Math.expm1(-fade.age/.042);
  const planted=fade.heel!=null && S.heel!=null && !S.gather;
  const locked=S.walk||S.pivoting||S.brake||p.m.stair;
  const phased=planted||S.walk||S.brake||p.support;
  const from=new Quaternion();
  rig.ch.bones.forEach(({name,quaternion:q},i)=>{
    if(locked&&name==='hips')return;
    if((locked||planted||S.gather||p.support)&&/^(upperLeg|lowerLeg|foot)/.test(name))return;
    const start=fade.rotations[i];
    // 松开门框转身时手肘可能转过半圈，逐帧追向目标，避免插值突然换向。
    if(S.releasing&&S.pivoting&&/^(upperArmR|lowerArmR|handR)$/.test(name)){
      q.slerp(start.q,(1-ease(u))/(1-ease(previous)));
      start.q.copy(q);
    }else{
      from.setFromAxisAngle(start.axis,start.rate*carry).premultiply(start.q);
      q.slerp(from,1-(phased?weight(name,u):ease(u)));
    }
  });
  if(!locked){
    const source=rig.hipFrom.clone().addScaledVector(fade.velocity,carry);
    hips.position.lerp(source,1-(phased?weight('hips',u):ease(u)));
    if(planted)stance(p,fade.heel,u);
  }
  if(p.constrain)p.constrain(ease(u),ease(previous));
}

// 有明确接触目标的手按腕点走弧线。保留肩、肘、掌各自的世界朝向，再用真实骨长修正。
export function armPath(b,side){
  const names=['upperArm','lowerArm','hand'].map(n=>n+side);
  const chain=names.map(b.B);
  const directions=()=>chain.map(bone=>bone.getWorldQuaternion(new Quaternion()));
  const facing=directions();
  const start=b.at(names[2]);
  const elbow=b.at(names[1]).sub(b.at(names[0]));
  return (wrist,pole,arc,bend)=>{
    const target=directions();
    return (k,previous)=>{
      const step=(k-previous)/(1-previous);
      facing.forEach((q,i)=>q.slerp(target[i],step));
      b.setWorld(chain[0],facing[0]);
      b.setWorld(chain[1],facing[1]);
      const swing=Math.sin(Math.PI*k);
      const goal=start.clone().lerp(wrist,k).addScaledVector(arc,swing);
      const guide=elbow.clone().lerp(pole.clone().setLength(elbow.length()),k).addScaledVector(bend,swing);
      b.limb(...names,goal,guide,true);
      b.setWorld(chain[2],facing[2]);
    };
  };
}
