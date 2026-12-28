import { guideHostHand } from './corridor.js';

// Desk-local coordinates. The door, camera and furniture turn as a group;
// the right hand carries the nib in either room orientation.
export function seatedHost(T,host,chairZ) {
  host.root.position.set(.045,0,chairZ-.106);
  host.root.rotation.y=Math.PI;
  const pose=host.setBoneCharEuler;
  const hip=host.boneIndexByName.hips;
  host.bones[hip].position.set(host.restPos[hip].x,.545,host.restPos[hip].z-.04);
  pose('upperLegL',-1.46,.06,0);
  pose('upperLegR',-1.46,-.06,0);
  pose('lowerLegL',1.48,0,0);
  pose('lowerLegR',1.48,0,0);
  pose('upperArmL',.12,-.82,-.78);
  pose('lowerArmL',.08,-.58,-.18);
  pose('handL',.10,-.08,-.12);
  const smooth=T.MathUtils.smoothstep;
  return (now,progress,release,approach)=>{
    const r=smooth(release,0,1);
    // The familiar shift forward on hearing someone approaching the desk.
    // Her right hand stays pinned to the paper and she never turns around.
    const listen=smooth(approach,.08,.7)*(1-r);
    const tremor=(1-r)*Math.sin(now*64)*.014;
    pose('spine',.2+.04*r+.026*listen,0,0);
    pose('chest',.15+.056*r,.026*listen,0);
    pose('neck',.16+.12*r,-.041*listen,0);
    pose('head',.14+.11*r,-.04,.03*(1-r)+.052*listen);
    pose('shoulderL',0,0,.15-.23*r+.043*listen);
    pose('shoulderR',0,0,-.16+.24*r);
    pose('upperArmR',-.14+r*.04,.92-progress*.34,.64+r*.06);
    pose('lowerArmR',-.08+tremor,.48-progress*.22,.18+r*.05);
    pose('handR',.1+r*.12+tremor*1.6,-.12*progress,.14);
    host.root.updateMatrixWorld(true);
    guideHostHand(T,host,progress,tremor);
  };
}

// The first-person hands use a separate camera and FOV. Use the sheet and
// the host's actual wrist to position the player's hand, then seat the nib.
export function stackPen(T,host,camera,vmCamera,fpv,rt){
  const blend=T.MathUtils.smoothstep(rt.ceremonyBlend,.22,1);
  const arm=fpv.rightArmGroup,pen=fpv.penGroup;
  const wrist=fpv.rightRig.handPivot;
  const bone=name=>host.bones[host.boneIndexByName[name]];
  const vec=(...args)=>new T.Vector3(...args);
  const hand=bone('handR').getWorldPosition(vec());
  hand.lerp(bone('mid1R').getWorldPosition(vec()),.55);
  hand.y+=.028;
  const nib=host.root.parent.localToWorld(vec(.14+.18*rt.dragProgress,.765,-2.68));
  camera.updateMatrixWorld(true);
  const project=(point,depth)=>{
    const ndc=point.project(camera);
    const scale=depth*Math.tan(vmCamera.fov*Math.PI/360);
    return vec(ndc.x*scale*vmCamera.aspect,ndc.y*scale,-depth);
  };
  const relax=T.MathUtils.smoothstep(rt.postCutElapsed,0,.76);
  const palm=project(hand,.86);
  palm.x+=.030+relax*.27;
  palm.y-=.010+relax*.39;
  const tip=project(nib,.93);
  wrist.rotation.x+=blend*(.78-wrist.rotation.x);
  wrist.rotation.y+=blend*(.36-wrist.rotation.y);
  wrist.rotation.z+=blend*(-.06-wrist.rotation.z);
  const place=vec(-.008,0,-.075).applyQuaternion(wrist.quaternion);
  arm.position.lerp(palm.sub(place),blend);
  if(rt.fourFoldCutTriggered)return;
  wrist.updateWorldMatrix(true,false);
  const axis=vec(-.32,-.64,-.70).normalize();
  axis.applyQuaternion(wrist.quaternion.clone().invert());
  pen.quaternion.slerp(new T.Quaternion().setFromUnitVectors(vec(0,1,0),axis),blend);
  pen.position.lerp(wrist.worldToLocal(tip).addScaledVector(
    vec(0,1,0).applyQuaternion(pen.quaternion),-.1004),blend);
}

// Pull the old pen against the chest when the pursuer moves into the
// player's right periphery, leaving the left hand free to push the door.
export function guardPen(T,fpv,progress){
  const tuck=T.MathUtils.smoothstep(progress,.03,.54);
  fpv.rightArmGroup.position.y-=.155*tuck;
  fpv.rightRig.handPivot.rotation.z-=.42*tuck;
}

// 独立场景动作，右手随笔。反锁后才进入，破门或送神后结束。
export const ritualHost = {id:'ritual_seated_host', create:seatedHost};
