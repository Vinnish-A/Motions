// The paper moves to the opposite side of the camera in even-numbered
// rooms. Solve the host's wrist in desk coordinates, with the elbow low.
export function guideHostHand(T,host,dir,progress,tremor){
  const bone=name=>host.bones[host.boneIndexByName[name]];
  const upper=bone('upperArmR'),lower=bone('lowerArmR'),hand=bone('handR');
  const world=b=>b.getWorldPosition(new T.Vector3());
  const shoulder=world(upper),a=shoulder.distanceTo(world(lower)),b=world(lower).distanceTo(world(hand));
  const target=host.root.parent.localToWorld(new T.Vector3(.14+.18*progress,.801+tremor*.12,dir*2.60));
  const forward=target.sub(shoulder),d=Math.min(forward.length(),a+b-.004);
  forward.normalize();
  const along=(a*a+d*d-b*b)/(2*d);
  const bend=new T.Vector3(-dir,-1,-dir*.38);
  bend.addScaledVector(forward,-bend.dot(forward)).normalize();
  const elbow=shoulder.clone().addScaledVector(forward,along).addScaledVector(bend,Math.sqrt(a*a-along*along));
  function point(joint,child,to){
    const origin=world(joint),q=joint.getWorldQuaternion(new T.Quaternion());
    const delta=new T.Quaternion().setFromUnitVectors(world(child).sub(origin).normalize(),to.sub(origin).normalize());
    joint.quaternion.copy(joint.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(delta).multiply(q));
  }
  point(upper,lower,elbow);
  point(lower,hand,shoulder.addScaledVector(forward,d));
  point(hand,bone('mid1R'),world(hand).add(new T.Vector3(0,-.016,dir*.07)));
}
