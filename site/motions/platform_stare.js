// 第四幕，所有别房都切到她自己的桌前。停笔后双手撑在本子两侧，
// 俯身向前时只移动身体，镜头、台灯和桌上实物不跟着后退。
import {Euler,Quaternion,Vector3} from 'three';
import {makePose} from '../stage/rig.js';
import {handFlat} from '../stage/actions.js';

const face={Fcl_EYE_HighlightHide:1,Fcl_MTH_Sorrow:.32,Fcl_MTH_Down:.12,Fcl_BRW_Angry:.12};
const morphs=[...Object.keys(face),'Fcl_EYE_Spread','Fcl_EYE_Surprised'];

function enter(rig,camera,cfg){
  const pose=makePose();
  pose.noise=pose.penHeld=pose.breath=pose.headFollow=0;
  pose.still=1;
  pose.eyesWide=true;
  pose.blink=false;
  pose.gaze.copy(camera.position);
  // 第一帧和封面渲染时可以直接切到任一距离。
  pose.hl.head=pose.hl.body=pose.hl.hand=.001;
  for(const side of ['L','R']){
    const h=pose[side], sign=side==='L'?1:-1;
    handFlat(h,new Vector3(.152*sign,cfg.notebook.top+.022,.352),side,-.29);
    h.grip='rest';
    h.d1.y=-.13;
    h.straight=true;
  }
  const keep=morphs.map(k=>rig.morphX[k]||0);
  const glint=rig.highlightMesh;
  const lit=glint?.visible;
  const previous=rig.poseHook;
  const offset=rig.bodyOff;
  const saved=rig._irisArgs;
  const head=rig.nb('head'),em=rig.vrm.expressionManager;
  const q=new Quaternion(), axis=new Euler(0,0,0,'YXZ'), to=new Vector3();
  const left=rig.nb('leftEye'), right=rig.nb('rightEye');
  let gaze;
  rig.bodyOff=new Vector3();
  for(const [name,w] of Object.entries(face))rig.setMorph(name,w);
  rig.setIrisWarp(.46,0,.34,'cut',.45,29);
  if(glint)glint.visible=false;
  rig.poseHook=()=>{
    const {x,y,blink,bow}=gaze;
    head.getWorldPosition(to);
    to.subVectors(camera.position,to);
    const yaw=Math.atan2(to.x,to.z);
    const pitch=-Math.atan2(to.y,Math.hypot(to.z,to.x));
    head.parent.getWorldQuaternion(q).invert();
    head.quaternion.setFromEuler(axis.set(pitch+.085+.69*bow+.023*y,yaw+.028*x,-.039*(1-bow))).premultiply(q);
    head.updateMatrixWorld(true);
    const turn=.104*x, lift=.046-.08*y-.105*bow;
    left.rotation.set(-lift,turn-.012,0,'YXZ');
    right.rotation.set(-lift,turn+.012,0,'YXZ');
    for(const k of ['happy','relaxed','sad','angry','surprised','ou'])em.setValue(k,0);
    em.setValue('aa',.028);
    em.setValue('blinkLeft',blink);
    em.setValue('blinkRight',blink);
    rig.setMorph('Fcl_EYE_Spread',.43*(1-blink));
    rig.setMorph('Fcl_EYE_Surprised',.39*(1-blink));
  };
  return {
    pose,
    set(next){
      gaze=next;
      const k=next.near*(1.6-.6*next.near);
      rig.bodyOff.z=.035+.938*k;
      pose.lean.x=.16+.38*k;
      pose.hip.y=.037*k;
      for(const hand of [pose.L,pose.R])hand.pos.z=.352+.58*k;
    },
    leave(){
      rig.poseHook=previous;
      rig.bodyOff=offset;
      if(glint)glint.visible=lit;
      rig.setIrisWarp(null);
      if(saved)rig.setIrisWarp(...saved);
      morphs.forEach((k,i)=>rig.setMorph(k,keep[i]));
    }
  };
}
export const platformStare={id:'platform_stare',enter};
