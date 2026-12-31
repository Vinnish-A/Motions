import * as T from 'three';

export const mailboxId='act5_mailbox';
const ease=T.MathUtils.smoothstep;

// 普通箱右铰链，通栏报刊箱下翻。+X 朝向门廊。
export function hinge(slot,angle){
  if(slot.isWide)slot.doorPivot.rotation.z=-angle;
  else slot.doorPivot.rotation.y=angle;
}

// 先贴近拉片，收指后才吃力。连拽时保持接触，锈层崩开后手腕随门甩出。
export function mailboxHand(grasp,hands,camera,vm){
  const {slot:s,time:t,take,hold}=grasp;
  const {leftRig:rig,leftArmGroup:arm}=hands;
  const end=take ? .86 : hold ? Infinity : grasp.release;
  const reach=ease(t,0,.18);
  const back=ease(t,end-.23,end);
  const weight=reach*(1-back);
  const pull=ease(t,.14,.24)*(1-ease(t,end-.27,end-.13));
  const target=take?s.keyAssembly:s.pullLip;
  if(take && t>.41){
    // 先沿箱底的法线把匙柄拿出，再往自己左肋收，转头时也不会甩掉。
    const pocket=camera.localToWorld(new T.Vector3(-.16,-.28,-.30));
    target.position.lerp(target.parent.worldToLocal(pocket),ease(t,.41,.66));
    if(t>=.66)target.visible=false;
  }
  const point=target.getWorldPosition(new T.Vector3()).applyMatrix4(camera.matrixWorldInverse);
  if(t>=end || point.z>-.1)return false;
  const pitch=Math.atan2(point.y,-point.z);
  const high=T.MathUtils.clamp((s.worldPos.y-camera.position.y)*1.25,-1,1);
  const tension=hold?Math.pow(Math.cos(5.027*t),6):0;
  const roll=(s.isWide ? .77 : 1.07)+.24*high+.16*pull+.23*tension;
  const q=new T.Quaternion().setFromEuler(new T.Euler(.38+.18*pitch+.16*high-.14*tension,-.48+.15*s.angle+.08*tension,roll,'YXZ'));
  rig.handPivot.quaternion.slerp(q,weight);
  rig.setWristCurve(-.1*pull-.14*tension,.08*pull,.05*high);
  for(let i=0;i<4;i++){
    const hook=i<(take?1:2);
    rig.setFingerCurl(i,hook ? .14+.42*pull : .46+.52*pull,hook ? .28+1.04*pull : .65+.68*pull,
      .19+.78*pull,(i-1)*.05*(1-pull),0);
  }
  rig.aimThumbChain([-.046,-.026,-.045],[-.049,-.046,-.066],[-.033,-.058,-.082],.32);
  // 用食指末节实测位置反推手腕；两个透视相机的视场角不同。
  const depth=T.MathUtils.clamp(.33-point.z*.24-.035*tension,.36,.57);
  point.applyMatrix4(camera.projectionMatrix);
  if(Math.abs(point.x)>1.25 || Math.abs(point.y)>1.25)return false;
  const h=depth*Math.tan(vm.fov*Math.PI/360);
  const tip=rig.bones[7].getWorldPosition(new T.Vector3());
  arm.parent.worldToLocal(tip);
  const dest=new T.Vector3(point.x*h*vm.aspect,point.y*h,-depth);
  dest.y-=.09*back;
  arm.position.addScaledVector(dest.sub(tip),weight);
  arm.visible=weight>.01;
  hands.rightArmGroup.position.y-=.041*weight;
  return true;
}

export function settleKey(s,dt,takeTime){
  if(!s.keyRevealed || !s.keyAssembly.visible)return;
  const key=s.keyAssembly;
  s.keySlideProgress=Math.min(1,s.keySlideProgress+dt*3.4);
  const u=s.keySlideProgress, slide=1-(1-u)**3;
  const lift=ease(takeTime,.18,.32), away=ease(takeTime,.26,.46);
  const tilt=-.93+.09*Math.sin(10*u)*(1-u)+.48*lift;
  key.rotation.set(tilt,Math.PI/2,-.14-.68*lift,'YXZ');
  key.position.set(s.keyBaseX+.031*slide+(s.isWide ? .295 : .16)*away,
    s.bed+.003+.023*Math.cos(tilt)+.083*lift,.029+.09*away);
  s.shadow.position.x=key.position.x;
  s.shadow.material.opacity=.76*(1-lift);
  s.light.intensity=.018*ease(s.angle,.12,1);

}
