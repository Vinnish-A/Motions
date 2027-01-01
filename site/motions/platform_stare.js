// 空椅时的六个同步镜头。留住上一拍的双手和道具，只锁脸和双眼。
// 滚木单独入座，双手落在膝头。退场时解开姿态钩子和虹膜，恢复本房的表演。
import {Euler,Quaternion,Vector3} from 'three';
import {makePose} from '../stage/rig.js';
import {handType} from '../stage/actions.js';

const roll={gunmu:0,asmr:-.076,game:.057,sing:.115,kitchen:-.042,study:-.083};
const face={Fcl_EYE_HighlightHide:1,Fcl_MTH_Sorrow:.32,Fcl_MTH_Down:.12,Fcl_BRW_Angry:.12};
const morphs=[...Object.keys(face),'Fcl_EYE_Spread','Fcl_EYE_Surprised'];

function seat(rig){
  const p=makePose();
  p.noise=p.penHeld=p.breath=0;
  p.blink=false;
  p.gaze.set(0,1.5,2);
  const hip=new Vector3(0,.52,-.035);
  for(const side of ['L','R']){
    const k=side==='L'?1:-1;
    const h=p[side];
    handType(h,hip.clone().add(new Vector3(k*.095,.053,.267)),side);
    h.d1.set(-k*.18,-.16,1);
    h.grip='loose';
  }
  rig.deskMask.visible=false;
  rig.snapAll(p);
  return p;
}

function enter(rig,id,camera){
  const keep=morphs.map(k=>rig.morphX[k]||0);
  const glint=rig.highlightMesh;
  const lit=glint?.visible;
  const previous=rig.poseHook;
  const saved=rig._irisArgs;
  const head=rig.nb('head'),em=rig.vrm.expressionManager;
  const q=new Quaternion(), axis=new Euler(0,0,0,'YXZ'), to=new Vector3();
  const left=rig.nb('leftEye'), right=rig.nb('rightEye');
  const stare={};
  for(const [name,w] of Object.entries(face))rig.setMorph(name,w);
  rig.setIrisWarp(.52,0,.34,'cut',.45,29);
  if(glint)glint.visible=false;
  rig.poseHook=()=>{
    const {x,y,blink,bow}=stare;
    head.getWorldPosition(to);
    to.subVectors(camera.position,to);
    const yaw=Math.atan2(to.x,to.z);
    const pitch=-Math.atan2(to.y,Math.hypot(to.z,to.x));
    // 正对镜头，低眉上视。回归时所有镜头同时垂首。
    head.parent.getWorldQuaternion(q).invert();
    head.quaternion.setFromEuler(axis.set(pitch+.085+.69*bow,yaw,roll[id]*(1-bow))).premultiply(q);
    head.updateMatrixWorld(true);
    const turn=.102*x, lift=.042-.071*y-.101*bow;
    left.rotation.set(-lift,turn-.012,0,'YXZ');
    right.rotation.set(-lift,turn+.012,0,'YXZ');
    for(const k of ['happy','relaxed','sad','angry','surprised','ou'])em.setValue(k,0);
    em.setValue('aa',id==='sing'?.22:.025);
    em.setValue('blinkLeft',blink);
    em.setValue('blinkRight',blink);
    rig.setMorph('Fcl_EYE_Spread',.43*(1-blink));
    rig.setMorph('Fcl_EYE_Surprised',.39*(1-blink));
  };
  return {
    set(gaze){Object.assign(stare,gaze);},
    leave(){
      rig.poseHook=previous;
      if(glint)glint.visible=lit;
      rig.setIrisWarp(null);
      if(saved)rig.setIrisWarp(...saved);
      morphs.forEach((k,i)=>rig.setMorph(k,keep[i]));
    }
  };
}
export const platformStare={id:'platform_stare',enter,seat};
