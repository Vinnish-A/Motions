// The elbow and the fingers must turn with the desk in even-numbered rooms.
export function guideHostHand(T,host,progress,tremor){
  const bone=name=>host.bones[host.boneIndexByName[name]];
  const upper=bone('upperArmR'),lower=bone('lowerArmR'),hand=bone('handR');
  const world=b=>b.getWorldPosition(new T.Vector3());
  const shoulder=world(upper),a=shoulder.distanceTo(world(lower)),b=world(lower).distanceTo(world(hand));
  const desk=host.root.parent;
  const target=desk.localToWorld(new T.Vector3(.14+.18*progress,.801+tremor*.12,-2.60));
  const forward=target.sub(shoulder),d=Math.min(forward.length(),a+b-.004);
  forward.normalize();
  const along=(a*a+d*d-b*b)/(2*d);
  const bend=new T.Vector3(1,-1,.38).transformDirection(desk.matrixWorld);
  bend.addScaledVector(forward,-bend.dot(forward)).normalize();
  const elbow=shoulder.clone().addScaledVector(forward,along).addScaledVector(bend,Math.sqrt(a*a-along*along));
  function point(joint,child,to){
    const origin=world(joint),q=joint.getWorldQuaternion(new T.Quaternion());
    const delta=new T.Quaternion().setFromUnitVectors(world(child).sub(origin).normalize(),to.sub(origin).normalize());
    joint.quaternion.copy(joint.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(delta).multiply(q));
  }
  point(upper,lower,elbow);
  point(lower,hand,shoulder.addScaledVector(forward,d));
  const fingers=new T.Vector3(0,-.016,-.07).transformDirection(desk.matrixWorld);
  point(hand,bone('mid1R'),world(hand).add(fingers));
}
