// The holder is upright and the missing pen is supplied by the player.
// The pen only becomes ours on contact. Guide its lower end over the rim.
import {Vector3} from 'three';

export function driveReturnedPen(c,prop,take,raise,lower,release) {
  const {P,t,rig,cfg}=c, hand=P.R;
  const slot=prop.slotInsideTransform(0);
  const axis=new Vector3(0,1,0).applyQuaternion(slot.quat);
  const pinch=slot.pos.clone().addScaledVector(axis,.043);
  const apex=pinch.clone().add(new Vector3(0,.15,0));
  const reach=new Vector3(-.048,cfg.desk.top+.155,.397);
  const show=new Vector3(-.055,cfg.desk.top+.196,.276);
  const rest=c.saved('penRestR',()=>rig.effectorWorld('R','volumeGrip'));
  const lift=c.w(raise,lower);
  const turn=c.env4(raise-.19,lower-.06,release,release+.55);
  P.hip.x+=.10*turn; P.hip.z+=.085*turn;
  P.lean.x+=.25*turn; P.lean.y+=.43*turn; P.shR.y+=.22*turn;
  const pickup=c.w(0,take);
  hand.pos.lerpVectors(rest,reach,pickup).lerp(show,c.w(take,raise))
    .lerp(apex,lift).lerp(pinch,c.w(lower,release)).lerp(rest,c.w(release+.035,c.dur));
  hand.pos.y+=.05*Math.sin(Math.PI*pickup)+.055*Math.sin(Math.PI*lift)
    +.115*Math.sin(Math.PI*c.w(release,c.dur));
  hand.eff='volumeGrip'; hand.a1='f'; hand.a2='p';
  hand.d1.set(.19+.52*turn,-.07,.97-.27*turn).normalize();
  hand.d2.set(.89,-.18,-.26-.52*turn).normalize();
  hand.grip=t<take-.08||t>release?'relaxed':'pinch';
  hand.hl=.019; hand.pole.set(-.56,-.76,-.4);
  if(t<take) prop.pens[0].mesh.visible=false;
  else if(t<release){
    const grip=rig.effectorWorld('R','volumeGrip');
    const down=new Vector3(.71,-.66,.18).normalize().lerp(axis.negate(),lift);
    prop.setPenHeldByHand(0,grip,down,.043);
  }else prop.placePenInSlot(0);
}
