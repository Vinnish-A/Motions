import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';

export const id='act5_floor3_doors';
// 模型由 tools/build_residents.py 生成：普通衣服、普通短发，脸看不清。[文件, 身高, 低头, 歪头, 塌肩]
const residents={
  '芝士焗饭':['cheese',1.77,.3,.1,.05],
  '小满':['xiaoman',1.63,.38,-.13,-.04],
  '夜航':['yehang',1.74,.2,.05,.03],
  '27':['27',1.79,.44,-.06,-.07],
};
const models={};
let loading;
export function loadResidents(){
  const loader=new GLTFLoader();
  return loading??=Promise.all(Object.entries(residents).map(async([name,[file]])=>{
    models[name]=(await loader.loadAsync(new URL(`../models/residents/${file}.glb`,import.meta.url).href)).scene;
  }));
}
const V=T.Vector3,Q=T.Quaternion;
// 把一根骨头指向世界方向 dir
function aim(bone,child,dir){
  bone.updateWorldMatrix(true,true);
  const from=child.getWorldPosition(new V()).sub(bone.getWorldPosition(new V())).normalize();
  spin(bone,new Q().setFromUnitVectors(from,dir.normalize()));
}
function spin(bone,q){
  const parent=bone.parent.getWorldQuaternion(new Q());
  bone.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent));
  bone.updateMatrixWorld(true);
}
export function figure(name){
  const [,height,bow,tilt,slump]=residents[name];
  const model=clone(models[name]),body=new T.Group();
  body.userData.resident=name;
  const bone=n=>model.getObjectByName('Bip01_'+n);
  body.add(model);body.updateMatrixWorld(true);
  model.traverse(o=>{if(o.isMesh){o.frustumCulled=false;o.castShadow=true;}});
  // 双臂贴着身体垂下来，手腕松着
  for(const [side,s] of [['L',1],['R',-1]]){
    aim(bone(side+'_UpperArm'),bone(side+'_Forearm'),new V(s*(.13+slump*s*.4),-1,.02));
    aim(bone(side+'_Forearm'),bone(side+'_Hand'),new V(s*.03,-1,.1));
    aim(bone(side+'_Hand'),bone(side+'_Finger2'),new V(-s*.05,-1,.07));
  }
  spin(bone('Spine1'),new Q().setFromEuler(new T.Euler(.09,0,slump)));
  spin(bone('Neck'),new Q().setFromEuler(new T.Euler(bow*.45,0,tilt*.4)));
  spin(bone('Head'),new Q().setFromEuler(new T.Euler(bow*.55,0,tilt*.6)));
  const box=new T.Box3().setFromObject(model,true),k=height/(box.max.y-box.min.y);
  model.scale.multiplyScalar(k);model.position.y-=box.min.y*k;
  const joints=[[bone('Neck'),.35],[bone('Head'),.65]].map(([b,share])=>({b,share,rest:b.quaternion.clone()}));
  let yaw=0;
  return {body,
    look(goal,dt){
      yaw=T.MathUtils.damp(yaw,goal,2.15,dt);
      for(const {b,rest} of joints)b.quaternion.copy(rest);
      body.updateMatrixWorld(true);
      const up=new V(0,1,0).applyQuaternion(body.getWorldQuaternion(new Q()));
      for(const {b,share} of joints)spin(b,new Q().setFromAxisAngle(up,yaw*share));
    }};
}

// Host owns locomotion and collisions. All figures stay in the door reveals.
export function floor3({rooms,dead,trueDoor,player,emit}){
  const names=[...new Set(dead)].filter(n=>Object.hasOwn(residents,n));
  const doors=rooms.filter(r=>r.floor===3&&+r.code!==314&&r.code!==trueDoor&&!r.isTrueTarget)
    .sort((a,b)=>Math.hypot(b.x-player.x,b.z-player.z)-Math.hypot(a.x-player.x,a.z-player.z));
  const actors=doors.map((r,i)=>{
    const name=names[i],actor=name&&figure(name);
    if(actor){
      r.doorPivot.parent.add(actor.body);actor.body.position.z=-.2;
      actor.body.visible=false;
    }
    return {r,actor,name,start:i*16/doors.length,angle:r.doorAngle,target:r.targetDoorAngle};
  });
  return {
    update(t,dt,player){
      for(const a of actors){
        const {r,actor,name,start}=a;
        if(t<start)continue;
        if(!a.open){a.open=true;emit('floor3_door',{id,code:r.code,name});}
        const k=T.MathUtils.smoothstep(t-start,0,3.4);
        r.doorPivot.rotation.y=r.doorAngle=r.targetDoorAngle=a.angle+(1.43-a.angle)*k;
        if(!actor)continue;
        actor.body.visible=k>.44;
        const p=r.doorPivot.parent.worldToLocal(new T.Vector3(player.x,0,player.z));
        const yaw=T.MathUtils.clamp(Math.atan2(p.x,p.z+.2),-1.32,1.32);
        actor.look(yaw,dt);
      }
    },
    dispose(){
      for(const {actor,r,target,angle} of actors){
        r.targetDoorAngle=target;r.doorPivot.rotation.y=r.doorAngle=angle;
        actor?.body.removeFromParent();
      }
    }
  };
}
