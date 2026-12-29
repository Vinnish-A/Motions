// Resolve contacts only after pose blending and the passive forearm solve.
// Points are on the actual VRM skin. Store independent history per actor.
import {Vector3} from 'three';

export function contactSampler(rig){
  const {ch,root,pursuer}=rig, mesh=pursuer.parts.Body_00_SKIN;
  const history=new Map(), a=new Vector3(), b=new Vector3(), at=new Vector3();
  const bone=name=>ch.bones[ch.boneIndexByName[name]];
  const vertex=(i,v)=>mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
  let frame=0;
  return function sample({m,dt,now,S,reset},arm){
    frame++;
    const fresh=reset||arm.reset;
    if(fresh)history.clear();
    function check(part,surface,gap,enabled){
      const prev=history.get(part);
      // 放松的左指可能掠过地面，贴到约 5 mm 以内才算擦碰。
      const threshold=part==='forearmL' ? .005 : .016;
      const touching=enabled && gap<=(prev?.touching ? .028 : threshold);
      if(!fresh && touching&&!prev?.touching && dt>0){
        rig.contacts.push({instance:root.uuid,action:S.id,frame,time:now,part,surface,
          point:at.toArray(),gap,speed:prev?at.distanceTo(prev.point)/dt:0});
      }
      const record=prev||{point:new Vector3()};
      record.touching=touching;record.point.copy(at);
      if(!prev)history.set(part,record);
    }
    function floor(part,ids,enabled){
      let gap=Infinity;
      for(const i of ids){
        vertex(i,a);
        const y=m.floorAt?m.floorAt(a.x,a.z):m.y;
        if(a.y-y<gap){gap=a.y-y;at.copy(a);}
      }
      check(part,m.stair?'step':'floor',gap,enabled);
    }
    for(const side of ['L','R']){
      const foot=S.walk?.feet[side];
      floor('foot'+side,side==='L'?[4243,4182,4195]:[4836,4775,4788],!!foot?.planted||S.turnFoot===side);
    }
    // Include the thenar pad below the thumb, the first part of the palm to land.
    floor('palmR',[3540,3497,3485,3480,3481,3486],S.bracing);
    // 失衡时先擦到地板的是放松的指端。
    floor('forearmL',[2340,4397,4472],true);
    if(m.peek){
      const {hand,along}=m.peek,depth=along==='x'?'z':'x';
      bone('mid3R').getWorldPosition(at);
      bone('mid2R').getWorldPosition(b);
      at.addScaledVector(a.subVectors(at,b).normalize(),.023);
      check('fingerR','frame',Math.abs(at[along]-hand[along]),Math.abs(at[depth]-hand[depth])<=.10);
    }else history.delete('fingerR');
  };
}
