import * as T from 'three';

export const grillePullId='act5_grille_pull';
export const grilleUnlockId='act5_grille_unlock';
export const grilleTakeId='act5_grille_take';
const ease=T.MathUtils.smoothstep;

const pivot=new T.Object3D();
const axis=new T.Vector3(1,0,0);
const direction=new T.Vector3();
const linksPath=Array.from({length:21},()=>new T.Vector3());

// 锁鼻越歪，门扇吊耳里滑出来的链环越多。按弧长排环，垂下来的部分也从这二十环里扣。
function chainPose({links,lock,strap,leaf,hasp},time,tension,wear,broken,unlocked,gap){
  const a=linksPath[0].set(0,0,-.069).applyQuaternion(hasp.quaternion).add(hasp.position);
  const span=13+1.25*wear;
  const b=direction.copy(strap.position);
  b.z-=.066;
  // 安静开门时先在闭门位置放下链子，再连同门扇一起绕合页转。
  const yaw=unlocked?gap:leaf.rotation.y;
  b.applyAxisAngle(T.Object3D.DEFAULT_UP,yaw).add(leaf.position);
  const drop=broken?Math.min(time,.82):0;
  if(broken){
    b.set(-.916+.18*drop,1.168,-.073-.54*drop);
    a.x+=.18*drop;
    a.z-=.28*drop;
  }
  const slack=.108+.05*wear-.082*tension;
  const arc=2*Math.atan(2*slack/a.distanceTo(b));
  const impulse=t=>unlocked||t<0?0:Math.sin(28*t)*Math.exp(-6.8*t);
  for(let i=1;i<linksPath.length;i++){
    const p=linksPath[i];
    if(i<=span){
      const u=i/span, angle=(2*u-1)*arc;
      const arch=(Math.cos(angle)-Math.cos(arc))/(1-Math.cos(arc));
      const wave=impulse(time-.052*u);
      p.lerpVectors(a,b,.5+.5*Math.sin(angle)/Math.sin(arc));
      p.y+=arch*(wave*.085-slack);
      p.z-=arch*(.066+.094*wave-.037*tension);
    }else{
      const d=i-span, swing=.12+.19*tension+1.44*impulse(time-.049-.01*d);
      p.copy(b);
      // 尾端绕过吊耳朝外翻，避免和垂到最低的长链重叠。
      const lip=1-Math.exp(-d);
      p.y-=d*.049*Math.cos(swing)-.015*lip;
      p.z-=d*.049*Math.sin(swing)+.044*lip;
      p.x+=d*(.005+.01*impulse(time-.008*d))+.023*lip;
    }
  }
  if(unlocked){
    // 解下门柱一端。长链绕吊耳摆下，短尾留在另一侧，挂锁仍随原来那一环。
    const fall=ease(time,0,.49);
    const turn=1.4*fall+.23*Math.sin(10*(time-.49))*Math.exp(-4.5*Math.max(0,time-.49))*fall;
    for(const [i,p] of linksPath.entries()){
      if(i<span){
        const length=(span-i)*.052;
        const x=T.MathUtils.lerp(p.x-b.x,-length,fall), y=(p.y-b.y)*(1-fall);
        p.x=b.x+x*Math.cos(turn)-y*Math.sin(turn);
        p.y=b.y+y*Math.cos(turn)+x*Math.sin(turn);
        p.z=T.MathUtils.lerp(p.z,b.z-.08*length,fall);
      }
      p.applyAxisAngle(T.Object3D.DEFAULT_UP,leaf.rotation.y-gap);
    }
  }
  // 每环从自己的高度自由落下。触地以后沿水泥面散开，尾端比锁鼻先着地。
  if(broken)for(const [i,p] of linksPath.entries()){
    const ground=.019, height=p.y-ground;
    const impact=Math.sqrt(2*height/9.81);
    const bounce=Math.max(0,drop-impact);
    p.y=ground+Math.max(0,height-4.905*drop*drop)+Math.abs(Math.sin(33*bounce))*.053*Math.exp(-14*bounce);
    const spread=ease(drop,.29,.53), bend=.04*Math.sin(.27*i);
    p.x=T.MathUtils.lerp(p.x,a.x+.037*i+bend,spread);
    p.z=T.MathUtils.lerp(p.z,a.z-.036*i+bend,spread);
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
  lock.rotation.set(.18+.32*tension+.88*lag+1.39*ease(drop,.34,.46),
    -.12+.47*lag+(unlocked?leaf.rotation.y-gap:0),-.13-.32*lag,'YXZ');
  if(broken)lock.position.y=Math.max(lock.position.y,.037);
}

// 手先拉紧，重门撞框后回弹两次，小锁舌和挂锁的振动衰减得更慢。
export function pullGrille(g){
  const {leaf,bolt,hasp}=g.model;
  const unlocked=g.unlocked, broken=g.broken&&!unlocked;
  const t=g.since, drop=broken?Math.min(t,.82):0;
  const yank=ease(g.wind,.28,.72);
  // 中途退手时保留上一帧的受力，直接从该位置回落。再握住时不重置链条。
  if(yank>0 || !g.reach || t===0 || g.tautAt===undefined){
    g.lastTension=yank;
    g.tautAt=t;
  }
  const release=g.lastTension*(1-ease(t-g.tautAt,0,.15));
  const tension=unlocked?0:Math.max(yank,release,g.hits?1-ease(t,0,.19):0);
  const shake=unlocked?0:Math.exp(-10*t)*Math.cos(t*68);
  const wear=Math.min(4,g.hits-(g.hits&&!unlocked?1-ease(t,.02,.32):0));
  const gap=.005*wear+.005*wear*wear;
  const snap=Math.exp(-8*t)*Math.cos(45*t);
  if(unlocked)leaf.rotation.y=T.MathUtils.lerp(gap,g.direction*1.55,ease(t,.16,.82));
  else if(broken)leaf.rotation.y=g.direction*(.11+1.45*ease(t,.036,.39)-.085*Math.exp(-9*Math.max(0,t-.39))*Math.sin(31*Math.max(0,t-.39)));
  else leaf.rotation.y=gap+g.direction*(.048*snap-.022*tension);
  leaf.position.y=-.003*wear+.006*shake;
  bolt.rotation.z=.022*wear*wear+.085*shake;
  bolt.position.z=-.077-.002*wear;
  const retract=unlocked?1:broken?ease(drop,.02,.18):ease(keyTime(g),1.22,1.8);
  bolt.position.x=-1.245+.16*retract;
  // 下螺丝留在门柱上，锁鼻从上沿一下一下掀起来。
  hasp.rotation.set(-.14*wear-.17*tension,0,-.045*wear*wear+(broken?3.2*drop:-.09*shake));
  hasp.position.set(-1.552,1.129,-.078).sub(direction.set(0,-.057,0).applyQuaternion(hasp.quaternion));
  chainPose(g.model,t,tension,wear,broken,unlocked,gap);
  if(broken){
    hasp.position.x+=.18*drop;
    hasp.position.z-=.28*drop;
    hasp.position.y=Math.max(.061,hasp.position.y-4.905*drop*drop);
  }
  return {yank,shake};
}

function keyTime(g){
  return g.unlock || (g.withdraw || 0)*ease(g.reach,0,1);
}

// 捏住匙柄送进锁孔，试转时有一点阻力。转完钥匙留在打开的挂锁上。
export function turnGrilleKey(g,key){
  pullGrille(g);
  const t=keyTime(g);
  const insert=ease(t,.09,.66);
  key.visible=t>.09;
  key.position.set(-.105*(1-insert),-.128-.19*(1-insert),-.21+.204*insert);
  key.rotation.z=-.27*(1-insert)+.39*ease(t,.74,.96)-.14*ease(t,.96,1.1)+1.23*ease(t,1.12,1.53);
}

// 钥匙环先抬过钩尖再离墙。转头跑开时立即收手，不追着身后的挂钩转。
export function takeGrilleKey(rack,t,hands,camera,vm){
  const key=rack.key;
  const lift=ease(t,.20,.31);
  const away=ease(t,.29,.51);
  key.position.copy(rack.rest);
  key.position.y+=.053*lift-.23*away;
  key.position.z+=.19*away;
  key.position.x-=.08*away;
  const point=key.localToWorld(new T.Vector3(-.081,0,0)).applyMatrix4(camera.matrixWorldInverse);
  if(t>=.51 || point.z>-.12 || Math.abs(point.x)>-point.z*1.15){
    key.visible=false;
    key.position.copy(rack.rest);
    return false;
  }
  const weight=ease(t,0,.21)*(1-ease(t,.36,.53));
  poseGrip(hands,camera,vm,point,weight,true,1.1-.28*away);
  return true;
}

// 左手与楼道用不同的相机。把握点投进手部相机，在指根和掌心之间留出方管半径。
export function gripGrille(g,hands,camera,vm,key){
  const weight=ease(g.reach,0,1);
  // 发力时持笔腕沉向右肋，腾出锁闩的位置，笔与手指保持原来的握法。
  hands.rightArmGroup.position.x+=weight*.043;
  hands.rightArmGroup.position.y-=weight*.039;
  // 松手后不再追踪门扇。转身逃跑时握点可能已经在玩家身后。
  if(g.holding){
    const target=g.usingKey?key.localToWorld(new T.Vector3(0,0,-.079)):g.bar.getWorldPosition(new T.Vector3());
    g.contact=target.applyMatrix4(camera.matrixWorldInverse);
  }
  const point=g.contact.clone();
  const cover=g.model.cover;
  const scale=-.40/point.z, lateral=scale*Math.tan(vm.fov*Math.PI/360)/Math.tan(camera.fov*Math.PI/360);
  cover.visible=!g.usingKey && g.holding && weight>.55;
  if(cover.visible){
    cover.matrix.makeScale(lateral,lateral,scale).multiply(camera.matrixWorldInverse).multiply(g.bar.matrixWorld);
    cover.matrixWorldNeedsUpdate=true;
  }
  poseGrip(hands,camera,vm,point,weight,g.usingKey,g.usingKey?1.22+.4*g.side*key.rotation.z:1.44);
}

function poseGrip(hands,camera,vm,point,weight,pinch,roll){
  const {leftArmGroup:arm,leftRig:rig}=hands;
  point.applyMatrix4(camera.projectionMatrix);
  const height=.40*Math.tan(vm.fov*Math.PI/360);
  const turn=new T.Quaternion().setFromEuler(new T.Euler(.22,-.39,roll,'YXZ'));
  const contact=(pinch?new T.Vector3(.038,-.054,-.08):new T.Vector3(0,-.035,-.085)).applyQuaternion(turn);
  const wrist=new T.Vector3(point.x*height*vm.aspect,point.y*height,-.40).sub(contact);
  const curl=ease(weight,.58,1);
  arm.position.lerp(wrist,weight);
  arm.visible=true;
  rig.handPivot.quaternion.slerp(turn,weight);
  rig.setWristCurve(-.12*weight,.13*weight,.04*weight);
  for(let i=0;i<4;i++){
    rig.setFingerCurl(i,.07+curl*(.94+.045*i),.11+1.43*curl,.07+.98*curl,(i-1.5)*.055*(1-curl),0);
  }
  if(pinch)rig.aimThumbChain([-.046,-.026,-.045],[-.049,-.046,-.066],[-.033,-.058,-.082],.32);
  else rig.aimThumbChain([-.036,-.031,-.038],[-.029,-.054,-.05],[-.009,-.064,-.065],.32);
}
