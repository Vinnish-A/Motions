import * as T from 'three';

export const grillePullId='act5_grille_pull';
const ease=T.MathUtils.smoothstep;

// 先扣指、再绷紧，锁鼻受力那一刻才计一次。扯下来的锁片和链条一起摔在平台上。
export function pullGrille(g){
  const {leaf,bolt,hasp,chain}=g.model;
  const t=g.since;
  const yank=ease(g.wind,.33,.72);
  const kick=Math.exp(-10*t);
  const shake=kick*Math.cos(t*68);
  const free=g.broken;
  const fall=Math.min(1,t/.46), bounce=Math.max(0,t-.46);
  const gap=[0,.009,.018,.049,.082,.11][g.hits];
  leaf.rotation.y=free
    ? g.direction*(.11+1.45*ease(t,.036,.39)-.085*Math.exp(-9*Math.max(0,t-.39))*Math.sin(31*Math.max(0,t-.39)))
    : gap+g.direction*(.051*shake-.019*yank);
  leaf.position.y=-.004*g.hits+.008*shake;
  bolt.rotation.z=.025*g.hits*g.hits+.08*shake;
  bolt.position.z=-.055-.008*g.hits;
  hasp.rotation.z=free ? 1.12*fall : -.03*g.hits-.09*shake;
  hasp.position.y=free ? 1.10-.98*fall*fall+.05*Math.abs(Math.sin(28*bounce))*Math.exp(-12*bounce) : 1.10;
  hasp.position.z=-.066-(free?.28*fall:.015*yank);
  chain.rotation.x=free ? 1.56*fall : -.29*yank-1.12*kick*Math.sin(31*t+.55);
  chain.rotation.z=.15*shake;
  chain.position.z=free?0:.032*g.hits;
  chain.scale.z=1+.22*yank;
  return {yank,shake};
}

// 左手与楼道用不同的相机。把握点投进手部相机，在指根和掌心之间留出方管半径。
export function gripGrille(g,hands,camera,vm){
  const {leftArmGroup:arm,leftRig:rig}=hands;
  const weight=ease(g.reach,0,1);
  // 松手后不再追踪门扇。转身逃跑时握点可能已经在玩家身后。
  if(g.holding)g.contact=g.bar.getWorldPosition(new T.Vector3()).applyMatrix4(camera.matrixWorldInverse);
  const point=g.contact.clone();
  const cover=g.model.cover;
  const scale=-.40/point.z, lateral=scale*Math.tan(vm.fov*Math.PI/360)/Math.tan(camera.fov*Math.PI/360);
  cover.visible=g.holding && weight>.55;
  cover.matrix.makeScale(lateral,lateral,scale).multiply(camera.matrixWorldInverse).multiply(g.bar.matrixWorld);
  cover.matrixWorldNeedsUpdate=true;
  point.applyMatrix4(camera.projectionMatrix);
  const height=.40*Math.tan(vm.fov*Math.PI/360);
  const turn=new T.Quaternion().setFromEuler(new T.Euler(.22,-.39,1.44,'YXZ'));
  const contact=new T.Vector3(0,-.035,-.085).applyQuaternion(turn);
  const wrist=new T.Vector3(point.x*height*vm.aspect,point.y*height,-.40).sub(contact);
  const curl=ease(g.reach,.60,1);
  arm.position.lerp(wrist,weight);
  arm.visible=true;
  rig.handPivot.quaternion.slerp(turn,weight);
  rig.setWristCurve(-.12*weight,.13*weight,.04*weight);
  for(let i=0;i<4;i++){
    rig.setFingerCurl(i,.07+curl*(.94+.045*i),.11+1.43*curl,.07+.98*curl,(i-1.5)*.055*(1-curl),0);
  }
  rig.aimThumbChain([-.036,-.031,-.038],[-.029,-.054,-.05],[-.009,-.064,-.065],.32);
}
