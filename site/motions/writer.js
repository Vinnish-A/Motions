// 假房间里背对门、面朝墙角坐着写题的人。模型由 tools/build_writer.py 生成。
// 这里只管坐姿、写字和转头；什么时候转、声音和灯归 Momo 的 site/js/fake-rooms.js。
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';

export const id='act5_false_room_writer';
export const SEAT=.45, TABLE=.74;      // 凳面和桌面的高度
let model, loading;
export const loadWriter=()=>loading??=new GLTFLoader()
  .loadAsync(new URL('../models/residents/writer.glb',import.meta.url).href).then(g=>{
    model=g.scene;
    // 纸、黑洞和头发不要反光：黑洞一反光就成了一块灰
    model.traverse(o=>{ if(o.isMesh&&o.material.name!=='body'){ const m=o.material;
      o.material=new T.MeshLambertMaterial({name:m.name,map:m.map,alphaTest:m.alphaTest,side:m.side}); } });
  });

const V=T.Vector3,Q=T.Quaternion,ease=T.MathUtils.smoothstep,mix=T.MathUtils.lerp;
const at=o=>o.getWorldPosition(new V());
function spin(bone,q){
  const p=bone.parent.getWorldQuaternion(new Q());
  bone.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p));
  bone.updateMatrixWorld(true);
}
const aim=(bone,child,dir)=>spin(bone,new Q().setFromUnitVectors(at(child).sub(at(bone)).normalize(),dir.clone().normalize()));
// 两节骨头够到 target，关节往 pole 那边弯
function reach(a,b,c,target,pole){
  const o=at(a),l1=at(b).distanceTo(o),l2=at(c).distanceTo(at(b)),to=target.clone().sub(o);
  const d=Math.min(to.length(),(l1+l2)*.998),n=to.normalize();
  const x=(l1*l1-l2*l2+d*d)/(2*d),side=pole.clone().addScaledVector(n,-pole.dot(n)).normalize();
  aim(a,b,n.clone().multiplyScalar(x).addScaledVector(side,Math.sqrt(Math.max(0,l1*l1-x*x))));
  aim(b,c,target.clone().sub(at(b)));
}

// 从写字到转过来：先停笔不动，头慢慢往回拧，拧一截停一截，拧到只剩半张侧脸，停住。
const TURN=[[1.5,0],[2.7,.18],[3.3,.18],[4.7,.37],[5.2,.37],[6.9,.56]];
export const HOLD=TURN.at(-1)[0];
function slow(t){
  let [t0,k0]=TURN[0]; if(t<=t0)return 0;
  for(const [t1,k1] of TURN){ if(t<t1)return mix(k0,k1,ease(t,t0,t1)); t0=t1;k0=k1; }
  return k0;
}

// 脸的正中（不算歪着的时候），量模型得来：骨头按模型原来的坐标，-y 是脸朝的方向
const FACE=new V(0,-.15,1.662);
// face：'paper' 或 'hole'；side：往哪边转，1 是他的左边
export function writer(face,side){
  const root=new T.Group(),body=clone(model); root.add(body);
  body.traverse(o=>{ if(o.isMesh){o.frustumCulled=false;o.castShadow=o.receiveShadow=true;
    if(['paper','hole'].includes(o.material.name))o.visible=o.material.name===face;} });
  const B=n=>body.getObjectByName('Bip01_'+n)??body.getObjectByName('Bip01 '+n);
  const hips=body.getObjectByName('Bip01');
  const flat=(x,y,z)=>new V(x,y,z).applyQuaternion(root.getWorldQuaternion(new Q()));
  root.updateMatrixWorld(true);
  hips.position.set(0,SEAT+.12,-.02);
  for(const [n,s] of [['L',1],['R',-1]]){
    aim(B(n+'_Thigh'),B(n+'_Calf'),new V(s*.16,-.06,1));
    aim(B(n+'_Calf'),B(n+'_Foot'),new V(s*.02,-1,n==='L'?-.22:.06));
    aim(B(n+'_Foot'),B(n+'_Toe0'),new V(s*.12,-.42,1));
  }
  const chain=['Spine','Spine1','Spine2','Neck','Head'].map(n=>({b:B(n),rest:B(n).quaternion.clone()}));
  const arms=['L','R'].flatMap(s=>['_Clavicle','_UpperArm','_Forearm','_Hand'].map(n=>({b:B(s+n),rest:B(s+n).quaternion.clone()})));
  const curl=(s,k)=>{        // 手指往掌心弯
    const palm=flat(0,-1,0),along=at(B(s+'_Finger2')).sub(at(B(s+'_Hand'))).normalize(),axis=along.clone().cross(palm).normalize();
    for(const f of [1,2,3,4])for(const [j,w] of [['',.55],['1',.8],['2',.5]])spin(B(s+'_Finger'+f+j),new Q().setFromAxisAngle(axis,k*w));
  };
  let curled=false;
  const pen=new T.Mesh(new T.CylinderGeometry(.0042,.0036,.15,8),new T.MeshStandardMaterial({color:0x8d7330,roughness:.5}));
  root.add(pen);
  const BOW=[.1,.13,.16,.2,.36];                      // 趴着写：从腰到头各弯多少
  const SLOW=[.02,.04,.07,.36,.51],SNAP=[.08,.1,.13,.27,.42]; // 转头时各节分多少；最后一下连肩膀一起拧过来
  const up=new V(0,1,0);
  let yaw=0,mask;
  body.traverse(o=>{ if(o.isMesh&&o.visible&&o.morphTargetInfluences)mask=o; });
  const skull=mask.skeleton.boneInverses[mask.skeleton.bones.indexOf(B('Head'))],middle=FACE.clone().applyMatrix4(skull),front=FACE.clone().add(new V(0,-1,0)).applyMatrix4(skull);
  return {root,head:()=>at(B('Head')),
    // 脸的正中和朝向（世界坐标）
    face(){ const h=B('Head');h.updateWorldMatrix(true,false);const c=middle.clone().applyMatrix4(h.matrixWorld);return {at:c,dir:front.clone().applyMatrix4(h.matrixWorld).sub(c).normalize()}; },
    // 0→1：纸被底下吸进去，绷出眼窝和张开的嘴；黑洞里那几团东西往外顶
    gape(k){ mask.morphTargetInfluences[0]=k; },
    // t：开始转了多久，没开始是 -1；snap：最后那一下过了多久，没到是 -1；eye：玩家的眼睛（世界坐标）
    update(now,t,snap,eye){
      root.updateMatrixWorld(true);
      const p=root.worldToLocal(eye.clone()),h=root.worldToLocal(at(B('Head')));
      let goal=Math.atan2(p.x-h.x,p.z-h.z); if(goal*side<-.6)goal+=side*2*Math.PI;
      const hit=snap<0?0:Math.min(1,snap/.07),after=snap<0?0:1;
      const k=t<0?0:slow(t);
      yaw=after?(hit<1?mix(yaw,goal,hit):T.MathUtils.lerp(yaw,goal,.08)):goal*k;
      const lift=after?1:ease(k,0,.5),shiver=after&&snap<.5?Math.sin(snap*95)*.05*(1-snap*2):0;
      const face=Math.atan2(h.y+.05-p.y,Math.hypot(p.x-h.x,p.z-h.z));   // 正着是低头
      chain.forEach(({b,rest},i)=>{
        b.quaternion.copy(rest);b.updateMatrixWorld(true);
        const neck=i>2,write=t<0?Math.sin(now*1.7+i)*.008:0;
        const pitch=BOW[i]*(1-(neck?lift:after*.5))+(neck?face*lift*.5:0)+write;
        spin(b,new Q().setFromAxisAngle(flat(1,0,0).applyAxisAngle(up,yaw*(neck?after?.64:.52:0)),pitch));
        spin(b,new Q().setFromAxisAngle(up,yaw*mix(SLOW[i],SNAP[i],after)+(i===4?shiver:0)));
        if(i===4)spin(b,new Q().setFromAxisAngle(flat(Math.sin(yaw),0,Math.cos(yaw)),side*(.1*lift+.2*after)));   // 歪着
      });
      for(const {b,rest} of arms){b.quaternion.copy(rest);}
      B('Spine2').updateMatrixWorld(true);
      // 写字：一小格一小格往右挪，写到头回来
      const w=t<0?now%5.2/5.2:.37,j=t<0?1:0;
      // 肩膀拧过去的时候两只手跟着从桌上拖开
      const twist=yaw*(after?.31:.13),near=(x,y,z)=>root.localToWorld(new V(x,y,z).applyAxisAngle(up,twist)),dir=(x,y,z)=>flat(...new V(x,y,z).applyAxisAngle(up,twist));
      const hand=near(-.2+.14*w+Math.sin(now*17)*.006*j,TABLE+.052+Math.abs(Math.sin(now*11))*.006*j,.31+Math.sin(now*23)*.007*j);
      reach(B('R_UpperArm'),B('R_Forearm'),B('R_Hand'),hand,dir(-.8,-.5,-.35));
      aim(B('R_Hand'),B('R_Finger2'),dir(.35,-.22,1));
      reach(B('L_UpperArm'),B('L_Forearm'),B('L_Hand'),near(.2,TABLE+.035,.32),dir(.8,-.5,-.35));
      aim(B('L_Hand'),B('L_Finger2'),dir(-.6,-.12,1));
      if(!curled){curled=true;curl('R',.75);curl('L',.16);}
      const tip=root.worldToLocal(at(B('R_Finger12')).lerp(at(B('R_Finger02')),.4));
      pen.position.set(tip.x-.006,tip.y+.045,tip.z-.018);pen.rotation.set(-.45,twist,-.15);
    }};
}
