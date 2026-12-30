import * as T from 'three';

export const grillePullId='act5_grille_pull';
const ease=T.MathUtils.smoothstep;

const pivot=new T.Object3D();
const axis=new T.Vector3(1,0,0);
const direction=new T.Vector3();
const linksPath=Array.from({length:21},()=>new T.Vector3());

// 链的两端分别跟着门柱和门扇。中间受拉变直，冲击沿链传递，垂链和挂锁晚一拍反摆。
function chainPose({links,lock,strap,leaf,hasp},time,tension,broken){
  const a=linksPath[0].set(0,0,-.069).add(hasp.position);
  const b=linksPath[13].copy(strap.position);
  b.z-=.066;
  b.applyQuaternion(leaf.quaternion).add(leaf.position);
  const drop=broken?Math.min(time,.82):0;
  if(broken){
    b.set(-.916+.18*drop,1.18,-.034-.54*drop);
    a.x+=.18*drop;
    a.z-=.28*drop;
  }
  const slack=.108-.082*tension;
  const impulse=t=>t<0?0:Math.sin(28*t)*Math.exp(-6.8*t);
  for(let i=1;i<13;i++){
    const u=i/13, arch=4*u*(1-u), wave=impulse(time-.052*u);
    const p=linksPath[i].lerpVectors(a,b,u);
    p.y+=arch*(wave*.085-slack);
    p.z-=arch*(.066+.094*wave-.037*tension);
  }
  for(let i=1;i<=7;i++){
    const u=i/7, p=linksPath[13+i].copy(linksPath[12+i]);
    const swing=.12+.19*tension+1.44*impulse(time-.049-.07*u);
    p.y-=.049*Math.cos(swing);
    p.z-=.049*Math.sin(swing);
    p.x-=.006+.01*impulse(time-.054*u);
  }
  // 每环从自己的高度自由落下。触地以后沿水泥面散开，尾端比锁鼻先着地。
  if(broken)for(const [i,p] of linksPath.entries()){
    const ground=.019, height=p.y-ground;
    const impact=Math.sqrt(2*height/9.81);
    const bounce=Math.max(0,drop-impact);
    p.y=ground+Math.max(0,height-4.905*drop*drop)+Math.abs(Math.sin(33*bounce))*.053*Math.exp(-14*bounce);
    p.z-=Math.max(0,i-13)*.042*ease(drop,.34,.49);
  }
  for(let i=0;i<links.count;i++){
    pivot.position.lerpVectors(linksPath[i],linksPath[i+1],.5);
    direction.subVectors(linksPath[i+1],linksPath[i]).normalize();
    pivot.quaternion.setFromUnitVectors(axis,direction);
    pivot.rotateX((i%2?1.15:-.27)+.19*Math.sin(6.13*i)+.64*impulse(time-.008*i));
    pivot.updateMatrix();
    links.setMatrixAt(i,pivot.matrix);
  }
  links.instanceMatrix.needsUpdate=true;
  lock.position.copy(linksPath[11]);
  const lag=impulse(time-.055);
  lock.rotation.set(.18+.32*tension+.88*lag+1.39*ease(drop,.34,.46),-.12+.47*lag,-.13-.32*lag);
  if(broken)lock.position.y=Math.max(lock.position.y,.037);
}

// 手先拉紧，重门撞框后回弹两次，小锁舌和挂锁的振动衰减得更慢。
export function pullGrille(g){
  const {leaf,bolt,hasp}=g.model;
  const free=g.broken;
  const t=g.since, drop=free?Math.min(t,.82):0;
  const yank=ease(g.wind,.28,.72);
  const shake=Math.exp(-10*t)*Math.cos(t*68);
  const gap=[0,.005,.014,.034,.061,.08][g.hits];
  const snap=Math.exp(-8*t)*Math.cos(45*t);
  leaf.rotation.y=free
    ? g.direction*(.11+1.45*ease(t,.036,.39)-.085*Math.exp(-9*Math.max(0,t-.39))*Math.sin(31*Math.max(0,t-.39)))
    : gap+g.direction*(.048*snap-.022*yank);
  leaf.position.y=-.003*g.hits+.006*shake;
  bolt.rotation.z=.016*g.hits*g.hits+.085*shake;
  bolt.position.z=-.077-.004*g.hits;
  bolt.position.x=-1.245+.16*ease(drop,.02,.18);
  hasp.rotation.z=free ? 3.2*drop : -.03*g.hits-.09*shake;
  hasp.position.set(-1.552,1.186,-.078-.012*yank);
  chainPose(g.model,t,yank,free);
  if(free){
    hasp.position.x+=.18*drop;
    hasp.position.z-=.28*drop;
    hasp.position.y=Math.max(.061,1.186-4.905*drop*drop);
  }
  return {yank,shake};
}

// 左手与楼道用不同的相机。把握点投进手部相机，在指根和掌心之间留出方管半径。
export function gripGrille(g,hands,camera,vm){
  const {leftArmGroup:arm,leftRig:rig}=hands;
  const weight=ease(g.reach,0,1);
  // 发力时持笔腕沉向右肋，腾出锁闩的位置，笔与手指保持原来的握法。
  hands.rightArmGroup.position.x+=weight*.043;
  hands.rightArmGroup.position.y-=weight*.039;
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
