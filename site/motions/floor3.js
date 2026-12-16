import * as T from 'three';

export const id='act5_floor3_doors';
const residents={
  '芝士焗饭':[1.68,.48,0x372932],
  '小满':[1.56,.36,0x393542],
  '夜航':[1.85,.43,0x1c2a39],
  '27':[1.76,.39,0x303533],
};
function silhouette(name){
  const [height,width,coat]=residents[name];
  const body=new T.Group(),head=new T.Group();
  body.scale.set(width/.42,height/1.75,1);
  const shape=(parent,x,y,z,w,h,d,color=0x090911)=>{
    const mesh=new T.Mesh(new T.SphereGeometry(1,16,12),new T.MeshLambertMaterial({color,emissive:color,emissiveIntensity:.24}));
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;
  };
  for(const s of [-1,1]){
    shape(body,.093*s,.49,0,.084,.49,.088);
    shape(body,.092*s,.044,.045,.085,.044,.14);
    shape(body,.206*s,1.097,0,.055,.342,.086,coat).rotation.z=.057*s;
    shape(body,.225*s,.754,0,.036,.089,.056);
  }
  const length={'芝士焗饭':.56,'小满':.78,'夜航':.93,'27':.53}[name];
  const hem={'芝士焗饭':.226,'小满':.276,'夜航':.228,'27':.18}[name];
  const jacket=new T.Mesh(new T.CylinderGeometry(.172,hem,length,20),
    new T.MeshLambertMaterial({color:coat,emissive:coat,emissiveIntensity:.24}));
  jacket.scale.z=.62;jacket.position.y=1.425-length/2;body.add(jacket);
  shape(body,0,1.21,0,.183,.245,.122,coat);
  shape(body,0,1.41,0,.23,.097,.128,coat);
  shape(body,0,1.49,0,.067,.107,.068);
  body.add(head);head.position.y=1.604;
  // Keep the face readable against the unlit doorway as the torch passes.
  shape(head,0,0,0,.109,.143,.112,0x625758);
  shape(head,0,-.017,.102,.021,.032,.033,0x665959);
  if(name==='小满'){
    shape(head,0,-.112,-.069,.143,.254,.092);
    shape(head,0,.055,-.151,.068,.079,.071);
    shape(body,0,.85,0,.237,.228,.15,coat);
  }else if(name==='夜航'){
    shape(head,0,.09,.049,.129,.053,.167,coat);
    shape(body,.082,1.2,.125,.034,.29,.012,0x313c49).rotation.z=-.15;
  }else if(name==='27'){
    for(const s of [-1,1])shape(head,.105*s,0,0,.037,.068,.06,0x535550);
    shape(head,0,.097,0,.11,.06,.105);
  }else{
    shape(head,0,.025,-.054,.15,.173,.142,coat);
    shape(body,0,1.39,.107,.175,.098,.052,0x60424a);
  }
  return {body,head};
}

// Host owns locomotion and collisions. All figures stay in the door reveals.
export function floor3({rooms,dead,trueDoor,player,emit}){
  const names=[...new Set(dead)].filter(n=>Object.hasOwn(residents,n));
  const doors=rooms.filter(r=>r.floor===3&&+r.code!==314&&r.code!==trueDoor&&!r.isTrueTarget)
    .sort((a,b)=>Math.hypot(b.x-player.x,b.z-player.z)-Math.hypot(a.x-player.x,a.z-player.z));
  const actors=doors.map((r,i)=>{
    const name=names[i],actor=name&&silhouette(name);
    if(actor){
      r.doorPivot.parent.add(actor.body);actor.body.position.z=.18;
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
        const yaw=T.MathUtils.clamp(Math.atan2(p.x,p.z-.18),-1.32,1.32);
        actor.head.rotation.y=T.MathUtils.damp(actor.head.rotation.y,yaw,1.55,dt);
      }
    },
    dispose(){
      for(const {actor,r,target,angle} of actors){
        r.targetDoorAngle=target;r.doorPivot.rotation.y=r.doorAngle=angle;
        if(actor){
          actor.body.removeFromParent();
          actor.body.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
        }
      }
    }
  };
}
