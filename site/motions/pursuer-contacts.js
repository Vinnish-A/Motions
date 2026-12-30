// Resolve contacts only after pose blending and the passive forearm solve.
// Points are on the actual VRM skin. Store independent history per actor.
import {Vector3} from 'three';

export function contactSampler(rig){
  const {root,pursuer}=rig, mesh=pursuer.parts.Body_00_SKIN;
  const history=new Map(), a=new Vector3(), at=new Vector3();
  const vertex=(i,v)=>mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
  const tips=[5065,5011,5019,5068,4936,3692,5036];
  const palm=[3540,3497,3485,3480,3481,3486];
  const grasp=[...tips,...palm].map(index=>({index,point:new Vector3()}));
  let frame=0;
  return function sample({m,dt,now,S,reset,striking},arm){
    frame++;
    const fresh=reset||arm.reset;
    if(fresh)history.clear();
    function check(part,surface,gap,enabled){
      const prev=history.get(part);
      // 放松的左指可能掠过地面，贴到约 5 mm 以内才算擦碰。
      const threshold=part==='fingerR' ? 0 : part==='forearmL' ? .005 : .016;
      // 收步和站立也要记住哪只脚贴地。直到真的抬脚，再起步不能补响。
      const resting=part.startsWith('foot') && prev?.touching;
      const touching=(enabled||resting) && gap<=(prev?.touching ? .028 : threshold);
      if(enabled && !fresh && touching&&!prev?.touching && dt>0){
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
      // 原地跨步、刹停收脚没有步相，由脚底的实际离地与落地决定。
      const support=foot ? foot.planted : !S.pivoting||S.turnFoot===side;
      floor('foot'+side,side==='L'?[4243,4182,4195]:[4836,4775,4788],support);
    }
    // Include the thenar pad below the thumb, the first part of the palm to land.
    floor('palmR',palm,S.bracing);
    // 抓人的点和扒框、撑地取自同一张蒙皮。只有扑出的右手能向关卡交出触点。
    S.grasp=null;
    if(striking && !fresh && dt>0){
      for(const {index,point} of grasp)vertex(index,point);
      S.grasp=grasp;
    }
    // 失衡时先擦到地板的是放松的指端。
    floor('forearmL',[2340,4397,4472],true);
    if(m.peek){
      const {hand,along,out}=m.peek,depth=along==='x'?'z':'x';
      const forward=Math.sign(hand[depth]-root.position[depth]);
      // 右手绕到开口一侧才扣指。取各指端蒙皮到门框两个面的有符号距离。
      let gap=Infinity;
      for(const i of tips){
        vertex(i,a);
        const edge=out*(hand[along]-a[along]);
        const face=forward*(hand[depth]-a[depth]);
        const d=Math.max(edge,face);
        if(d<gap){gap=d;at.copy(a);}
      }
      check('fingerR','frame',gap,true);
    }else history.delete('fingerR');
  };
}
