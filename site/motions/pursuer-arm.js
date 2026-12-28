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
  const anchor=v(), last=v(), speed=v(), lastSpeed=v(), impulse=v();
  const dir=v(), rate=v(), palm=v(), axis=v(), side=v(), normal=v(), sample=v();
  const shoulder=v(), thigh=v(), knee=v(), hip=v(), chest=v();
  const upperQ=q(), swing=q(), wrist=q(), rest=q();
  const body=new T.Line3(), leg=new T.Line3();
  let fresh=true;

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

  return function update({dt,now,reset}) {
    lower.getWorldPosition(anchor);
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
    } else if(dt>0) {
      speed.subVectors(anchor,last).divideScalar(dt);
      // Integrate the pivot acceleration over one sample. Effective length
      // includes the hand mass. Substep gravity at both 20 and 60 Hz.
      impulse.subVectors(lastSpeed,speed).clampLength(0,2.6).divideScalar(.225);
      lastSpeed.copy(speed);
      const steps=Math.ceil(dt*120), h=dt/steps;
      for(let i=0;i<steps;i++){
        rate.addScaledVector(impulse,1/steps).addScaledVector(down,9.81*h/.225);
        tangent(rate,dir).multiplyScalar(Math.exp(-4.6*h));
        dir.addScaledVector(rate,h).normalize();
      }
    }
    last.copy(anchor);
    if(restart||dt>0){
      exclude(body,.167,.12,dt);
      exclude(body,.191,.217,dt);
      exclude(leg,.124,.217,dt);
      exclude(leg,.145,.28,dt);
      exclude(leg,.145,.35,dt);
    }
    // Keep the hand in the lower hemisphere, allowing the upper arm to lift
    // independently. Orient the palm by transporting the upper-arm frame.
    if(dir.y>-.42){
      dir.setY(0).setLength(Math.sqrt(1-.42*.42)).setY(-.42);
      rate.y=Math.min(0,rate.y);
    }
    tangent(rate,dir);
    if(restart)palm.copy(dir);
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
