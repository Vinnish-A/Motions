import * as T from 'three';

const v=()=>new T.Vector3();
const q=()=>new T.Quaternion();
const down=new T.Vector3(0,-1,0);
const tangent=(x,n)=>x.addScaledVector(n,-x.dot(n));

// A damped spherical pendulum. All history lives in world space on this instance.
// Neither joint translates and the upper arm never receives a reaction force.
export function passiveArm(ch) {
  const id=ch.boneIndexByName;
  const joint=name=>ch.bones[id[name]];
  const upper=joint('upperArmL'), lower=joint('lowerArmL'), hand=joint('handL');
  const bind=ch.worldRestQuats[id.lowerArmL].clone().normalize();
  const anchor=v(), last=v(), speed=v(), lastSpeed=v(), impulse=v(), drag=v();
  const root=v(), lastRoot=v();
  const dir=v(), rate=v(), palm=v(), axis=v(), side=v(), normal=v(), sample=v();
  const shoulder=v(), thigh=v(), knee=v(), hip=v(), chest=v();
  const upperQ=q(), swing=q(), wrist=q(), rest=q();
  const body=new T.Line3(), leg=new T.Line3();
  const length=.225; // 肘到腕的有效摆长，骨骼本身不伸缩。
  let fresh=true, elapsed=0;

  // Test the moving forearm, wrist, palm and relaxed fingers against the torso
  // and near thigh. Project the swing, removing only inward angular velocity.
  function exclude(segment,radius,distance,dt) {
    sample.copy(anchor).addScaledVector(dir,distance);
    segment.closestPointToPoint(sample,true,normal);
    normal.subVectors(sample,normal);
    const x=normal.dot(side);
    const r=Math.sqrt(Math.max(0,normal.lengthSq()-x*x));
    const depth=radius*(1-T.MathUtils.smoothstep(r,.09,.204))-x;
    if(depth<-.022||r>.204)return;
    normal.copy(side);
    tangent(normal,dir).normalize();
    if(depth>0)dir.addScaledVector(normal,depth/distance).normalize();
    // Dissipate inward speed as the hand brushes the cloth.
    const drag=depth>0?1:1-Math.exp(-23*dt*T.MathUtils.smoothstep(depth,-.022,0));
    rate.addScaledVector(normal,-drag*Math.min(0,rate.dot(normal)));
  }

  return function update({dt,now,reset,m,S}) {
    // 追逐和特写分属两个实例。命中时把摆向、摆速和掌心的滞后一起交给特写。
    S.pendulum??={dir,rate,palm};
    lower.getWorldPosition(anchor);
    ch.root.getWorldPosition(root);
    upper.getWorldPosition(shoulder);
    upper.getWorldQuaternion(upperQ);
    axis.subVectors(anchor,shoulder).normalize();
    joint('hips').getWorldPosition(hip);
    joint('upperChest').getWorldPosition(chest);
    joint('upperLegL').getWorldPosition(thigh);
    joint('lowerLegL').getWorldPosition(knee);
    side.subVectors(thigh,hip).setY(0).normalize();
    body.set(hip,chest);
    leg.set(thigh,knee);
    const restart=reset||fresh||dt>.12||anchor.distanceTo(last)>.45;
    if(restart){
      fresh=false;
      dir.copy(down);
      rate.set(0,0,0);
      lastSpeed.set(0,0,0);
      last.copy(anchor);
      lastRoot.copy(root);
      elapsed=0;
    } else if(dt>0) {
      // 拼在帧末的极短一步可能只有几微秒。合并位移和时间后再求肘速。
      elapsed+=dt;
      if(elapsed>=1/240){
        speed.subVectors(anchor,last).divideScalar(elapsed).clampLength(0,6.5);
        // 残连组织分担肘部加速度，尤其限制横甩。向前移动时手随阻力稍稍落后，
        // 急停后的前摆只来自肘速的变化，没有单独的停步动画。
        impulse.subVectors(lastSpeed,speed).clampLength(0,3.2);
        impulse.addScaledVector(side,-.70*impulse.dot(side));
        lastSpeed.copy(speed);
        drag.subVectors(lastRoot,root).setY(0).divideScalar(elapsed).clampLength(0,3.7);
        drag.multiplyScalar(.19*drag.length());
        last.copy(anchor);
        lastRoot.copy(root);
        const steps=Math.ceil(elapsed*120), h=elapsed/steps;
        const damping=Math.exp(-10*h);
        for(let i=0;i<steps;i++){
          rate.addScaledVector(impulse,(.44-.26*(S.walk?.hurry||0))/(length*steps));
          rate.addScaledVector(down,9.81*h/length).addScaledVector(drag,h/length);
          tangent(rate,dir).multiplyScalar(damping);
          dir.addScaledVector(rate,h).normalize();
        }
        elapsed=0;
      }
    }
    const entry=restart && m?.grip?.elapsed===0 && m.grip.dive;
    if(entry){
      const facing=ch.modelPivot.getWorldQuaternion(q());
      const arm=entry.pose.arm;
      dir.copy(arm.dir).applyQuaternion(facing);
      rate.copy(arm.rate).applyQuaternion(facing);
      palm.copy(arm.palm).applyQuaternion(facing);
    }else if(restart||dt>0){
      exclude(body,.167,.12,dt);
      exclude(body,.191,.217,dt);
      exclude(leg,.124,.217,dt);
      exclude(leg,.145,.28,dt);
      exclude(leg,.145,.35,dt);
    }
    // 束带绷紧时只卸掉继续向外甩的速度，急转后仍可靠重力落回身侧。
    const limit=.79; // 与重力的夹角不超过 38 度。
    if(dir.y>-limit){
      dir.setY(0).setLength(Math.sqrt(1-limit*limit)).setY(-limit);
      normal.copy(down).multiplyScalar(-1);
      tangent(normal,dir).normalize();
      rate.addScaledVector(normal,-Math.max(0,rate.dot(normal)));
    }
    // 膝盖折下去时，指尖能擦地，不能把肘和身子顶起来。
    // 以当前身高计算臂长。触地时前臂被地面推偏，解除悬垂角限制，肘仍跟随上臂。
    if(m?.travel!=null && anchor.y-m.y<.53){
      const span=.37*ch.modelPivot.scale.y;
      sample.copy(anchor).addScaledVector(dir,span);
      const floor=m.floorAt ? m.floorAt(sample.x,sample.z) : m.y;
      const minY=Math.min(0,(floor-anchor.y+.018)/span);
      if(dir.y<minY){
        if(Math.hypot(dir.x,dir.z)<.05)dir.addScaledVector(side,.08);
        dir.setY(0).setLength(Math.sqrt(1-minY*minY)).setY(minY);
        tangent(normal.copy(down),dir).normalize();
        rate.addScaledVector(normal,-Math.max(0,rate.dot(normal)));
      }
    }
    tangent(rate,dir);
    if(restart&&!entry)palm.copy(dir);
    else if(dt>0)palm.lerp(dir,1-Math.exp(-15*dt)).normalize();
    swing.setFromUnitVectors(axis,dir).multiply(upperQ).multiply(bind);
    lower.quaternion.copy(upperQ).invert().multiply(swing);
    wrist.setFromUnitVectors(dir,palm);
    wrist.rotateTowards(rest,Math.max(0,wrist.angleTo(rest)-.17));
    hand.quaternion.copy(swing).invert().multiply(wrist).multiply(swing);
    hand.rotateZ(-.094);
    for(const [i,name] of ['index','mid','ring','little'].entries()){
      ch.setBoneCharEuler(name+'1L',0,0,-.16-i*.065);
      ch.setBoneCharEuler(name+'2L',0,0,-.31-i*.056);
      ch.setBoneCharEuler(name+'3L',0,0,-.12-i*.027);
    }
    ch.setBoneCharEuler('thumb2L',0,.16,-.14);
    lower.updateWorldMatrix(true,true);
    return {now,reset:restart,elbow:anchor.toArray(),wrist:hand.getWorldPosition(sample).toArray(),
      finger:joint('mid3L').getWorldPosition(sample).toArray(),direction:dir.toArray(),rate:rate.toArray()};
  };
}
