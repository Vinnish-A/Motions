import * as T from 'three';

function layer(front=false){
  const {renderer,host}=WW.stage,gl=renderer.domElement;
  const el=document.createElement('canvas');
  el.width=1024;el.height=576;
  Object.assign(el.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none'});
  if(front)gl.parentNode.append(el);else gl.before(el);
  const g=el.getContext('2d');g.scale(2,2);
  return {el,g,bg:host.querySelector('img'),gl};
}
// The empty-chair drawing goes into the room layer, under the lamp-off drawing and the rain: it then gets the same
// crop, camera homography and light filter as the photo it patches (on top of it, it was a lit rectangle in a dark room).
export function roomLayer(){
  const bg=WW.stage.host.querySelector('img'),room=bg.parentNode,el=document.createElement('canvas');
  el.width=1024;el.height=576;
  Object.assign(el.style,{position:'absolute',left:'0',top:'0',width:'100%',height:'100%',pointerEvents:'none'});
  room.insertBefore(el,room.querySelectorAll('img')[1]||null);
  const g=el.getContext('2d');g.scale(2,2);
  return {el,g,bg};
}
// The wall behind the drawn chair: the strips just left and right of it, stretched across and blended.
const walls=new WeakMap();
export function chairWall(g,bg){
  let right=walls.get(bg);
  if(!right||right.src!==bg.src){
    const el=document.createElement('canvas');el.width=302;el.height=316;
    const t=el.getContext('2d',{willReadFrequently:true}),top=59;
    // right of the chair: the lamp-lit wall under the shade (x 1250, from y 400); above it, fade up into the dark
    // wall colour at the chair's top edge instead of stretching the shade across
    t.drawImage(bg,1250,400,4,481,0,top,302,316-top);
    t.drawImage(bg,1200,289,1,1,0,0,1,1);
    const px=(x,y)=>{const d=t.getImageData(x,y,1,1).data;return 'rgb('+d[0]+','+d[1]+','+d[2]+')';};
    const up=t.createLinearGradient(0,0,0,top);up.addColorStop(0,px(0,0));up.addColorStop(1,px(150,top+1));
    t.fillStyle=up;t.fillRect(0,0,302,top);
    const fade=t.createLinearGradient(0,0,302,0);fade.addColorStop(0,'rgba(0,0,0,0)');fade.addColorStop(1,'#000');
    t.globalCompositeOperation='destination-in';t.fillStyle=fade;t.fillRect(0,0,302,316);
    right={el,src:bg.src};walls.set(bg,right);
  }
  g.drawImage(bg,664,289,4,592,177,77,151,158);
  g.drawImage(right.el,177,77,151,158);
}
function oval(g,x,y,w,h,fill){
  g.fillStyle=fill;g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fill();
}
export function chair(c){
  // A chair canvas still held by empty_chair_yaw is taken over, not left under this one.
  c.rig.releaseEmptyChair?.();
  const {g,bg,el}=roomLayer(),model=c.rig.vrm.scene;
  const shown=model.visible;
  model.visible=false;
  const frame=c=>{
    const turn=c.w(0,29),dent=c.w(16,29),a=1.08*(1-turn);
    const x=253-14*Math.sin(a),w=75*Math.cos(a);
    g.clearRect(0,0,512,288);
    chairWall(g,bg);
    g.save();g.beginPath();g.rect(140,68,205,167);g.clip();
    g.translate(x,0);g.transform(1,.075*Math.sin(a),0,1,0,0);
    g.fillStyle='#101321';g.beginPath();g.roundRect(-w-17*Math.sin(a),78,2*w+17*Math.sin(a),159,12);g.fill();
    g.drawImage(bg,671,294,557,577,-w,78,w*2,155);
    const seat=g.createLinearGradient(0,207,0,238);
    seat.addColorStop(0,'#121423');seat.addColorStop(.65,'#343448');seat.addColorStop(1,'#10111c');
    oval(g,10*Math.sin(a),227,75,19,seat);
    g.shadowColor='#070811';g.shadowBlur=12;
    const crease=g.createRadialGradient(0,0,0,0,0,1);
    crease.addColorStop(0,'rgba(4,5,11,'+.83*dent+')');crease.addColorStop(.8,'rgba(10,11,21,'+.45*dent+')');crease.addColorStop(1,'transparent');
    g.translate(0,219+7*dent);g.scale(51,13);oval(g,0,0,1,1,crease);
    g.restore();
  };
  frame.close=done=>{
    model.visible=done?false:shown;
    if(done && c.opts.holdChair){
      c.rig.releaseEmptyChair=()=>{el.remove();delete c.rig.releaseEmptyChair;};
    }else el.remove();
  };
  return frame;
}
function wet(root){
  const colors=new Map();
  root.traverse(o=>{
    if(o.isMesh)for(const m of [].concat(o.material))if(/CLOTH|HAIR/.test(m.name)){
      for(const channel of [m.color,m.uniforms?.litFactor?.value,m.uniforms?.shadeColorFactor?.value])
        if(channel)colors.set(channel,channel.clone());
    }
  });
  return k=>colors.forEach((color,channel)=>channel.copy(color).multiplyScalar(1-.84*k));
}
export function double(c){
  const {el,g}=layer(),door=new Image();
  door.src='/img/room/room_night_door.jpg';
  const src=c.rig.vrm.scene,copy=src.clone(true),nodes=new Map(),materials=[];
  function pair(a,b){nodes.set(a,b);a.children.forEach((child,i)=>pair(child,b.children[i]));}
  pair(src,copy);
  nodes.forEach((b,a)=>{
    if(!a.isMesh)return;
    b.material=Array.isArray(a.material)?a.material.map(m=>m.clone()):a.material.clone();materials.push(...[].concat(b.material));
    if(a.isSkinnedMesh){
      b.skeleton=new T.Skeleton(a.skeleton.bones.map(n=>nodes.get(n)),a.skeleton.boneInverses);
      b.bind(b.skeleton,a.bindMatrix);
    }
  });
  const bone=name=>nodes.get(c.rig.vrm.humanoid.getRawBoneNode(name));
  const spine=bone('spine'),bend=spine.rotation.x,head=bone('head');
  const limbs=['left','right'].flatMap((side,i)=>['UpperLeg','UpperArm','LowerLeg'].map((part,j)=>{
    const b=bone(side+part);return {b,i,j,q:b.quaternion.clone()};
  }));
  wet(copy)(1);
  const start=copy.position.clone(),drops=new T.Group(),locks=new T.Group();
  const arms=['left','right'].flatMap(side=>['UpperArm','LowerArm'].map(part=>{
    const b=bone(side+part),end=bone(side+(part==='UpperArm'?'LowerArm':'Hand'));
    return {b,q:b.quaternion.clone(),axis:end.position.clone().normalize()};
  }));
  for(let i=0;i<12;i++){
    const strand=new T.Mesh(new T.CapsuleGeometry(.004+i%3*.001,.24,3,6),new T.MeshBasicMaterial({color:0x11131e}));
    strand.position.set((i%2?1:-1)*(.078+i*.002),-.092,.058-i*.008);
    strand.rotation.z=(i%2?1:-1)*-.085;
    locks.add(strand);
    const drop=new T.Mesh(new T.SphereGeometry(.0027),new T.MeshBasicMaterial({color:0xb5c8dc}));
    drop.position.copy(strand.position);drop.scale.y=2.6;drops.add(drop);
  }
  locks.add(drops);copy.add(locks);src.parent.add(copy);
  const previous=c.perf.hooks;
  c.perf.hooks={...previous,rigUpdate:()=>true};
  const frame=c=>{
    const walk=c.w(1,12),sit=c.w(12,19.6),bendK=c.env4(11,14,15,19.6);
    const step=Math.sin((c.t-1)*Math.PI/1.38)*c.env4(1,2,11,12);
    g.clearRect(0,0,512,288);g.globalAlpha=1-c.w(18,21);
    if(door.naturalWidth)g.drawImage(door,1190,0,570,970,43,0,131,235);
    copy.position.copy(start).add(new T.Vector3(-.79*(1-walk)-.125*bendK+.018*step,
      (.135+.014*step*step)*(1-sit),-1.28+.91*walk+.37*sit));
    spine.rotation.x=bend+.57*bendK;
    for(const {b,i,j,q} of limbs){
      b.quaternion.copy(q);
      b.rotateX((i?1:-1)*step*[.29,-.23,.14][j]+[-1.33,0,1.39][j]*sit*(1-sit)*3);
    }
    for(const {b,q,axis} of arms){
      const down=new T.Vector3(0,-1,.11*step).applyQuaternion(b.parent.getWorldQuaternion(new T.Quaternion()).invert());
      b.quaternion.setFromUnitVectors(axis,down.normalize()).slerp(q,c.w(12,18.8));
    }
    locks.position.copy(copy.worldToLocal(head.getWorldPosition(new T.Vector3())));
    drops.children.forEach((d,i)=>{d.position.y=-.21-.52*((c.t*.87+i*.37)%1)**2;});
    copy.visible=c.t>=.7&&c.t<19.65;
  };
  frame.resume=()=>{c.perf.hooks=previous;};
  frame.close=()=>{
    frame.resume();copy.removeFromParent();el.remove();materials.forEach(m=>m.dispose());
    copy.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose();if(o.isMesh&&!materials.includes([].concat(o.material)[0])){o.geometry.dispose();o.material.dispose();}});
  };
  return frame;
}

export function ageing(c){
  const {el,g,gl}=layer(),front=layer(true),soak=wet(c.rig.vrm.scene);
  const lampOff=new Image();lampOff.src='/img/room/room_night_out.jpg';
  const frame=c=>{
    g.clearRect(0,0,512,288);
    const lamp=c.w(.6,1.5),monitor=c.w(2.4,3.6),rot=c.w(3.6,9),wilt=c.w(6,10);
    if(lampOff.naturalWidth){
      g.globalAlpha=lamp;g.drawImage(lampOff,0,0,1920,881,0,0,512,235);g.globalAlpha=1;
    }
    g.fillStyle='rgba(0,1,7,'+.8*monitor+')';g.fillRect(400,104,112,77);
    g.save();g.beginPath();g.rect(0,0,512,234);g.clip();
    for(let i=0;i<48;i++){
      const x=i*139%512,y=i*73%130-40;
      const stain=g.createRadialGradient(x,y,0,x,y,1+rot*85);
      stain.addColorStop(0,'rgba(5,6,5,'+rot*.81+')');stain.addColorStop(1,'transparent');
      g.fillStyle=stain;g.fillRect(x-85,y-85,170,170);
    }
    for(const x of [187,322,397]){
      const y=rot*(x%79+95);
      g.fillStyle='#0d0c11';g.beginPath();g.moveTo(x,0);g.lineTo(x+15*rot,y*.6);g.lineTo(x,y);g.fill();
      g.fillStyle='#4d4440';g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+22*rot,y*.83,x+15*rot,y*.6);g.fill();
    }
    g.restore();
    for(let i=0;i<14;i++){
      g.save();g.translate(66+i*2,115);g.rotate((i-7)*.21*(1-wilt)+wilt*(1.9+i*.18));
      g.strokeStyle='#2e3722';g.beginPath();g.moveTo(0,0);g.lineTo(0,-24-i%4*7);g.stroke();
      oval(g,0,-24-i%4*7,5-wilt*3,10,'hsl('+(115-wilt*90)+' 26% '+(17-6*wilt)+'%)');g.restore();
    }
    g.fillStyle='#26222a';g.fillRect(62,114,32,16);
    const dust=c.w(9,12);
    oval(g,101,243,18*dust,5*dust,'#777373');
    for(let i=0;i<130*dust;i++)oval(g,87+i*7%30,240+i*17%7,.62,.4,'#aea59e');
    soak(c.w(10,14.5));
    const dark=c.w(13,16.8),f=front.g;
    f.clearRect(0,0,512,288);f.fillStyle='rgba(0,0,3,'+dark+')';f.fillRect(0,0,512,288);
    const point=y=>{const p=c.rig.pen.localToWorld(new T.Vector3(0,y,0)).project(WW.stage.camera);
      return [(1+p.x)*256,(1-p.y)*144];};
    f.save();f.globalAlpha=dark;f.shadowColor='#ffc543';f.shadowBlur=19;f.strokeStyle='#ffdc75';f.lineWidth=2;
    f.beginPath();f.moveTo(...point(-.073));f.lineTo(...point(.073));f.stroke();
    f.lineWidth=3.8;f.beginPath();f.moveTo(...point(-.06));f.lineTo(...point(.063));f.stroke();
    f.strokeStyle='#996321';f.lineWidth=2.4;f.beginPath();f.moveTo(...point(.038));f.lineTo(...point(.041));f.stroke();f.restore();
  };
  frame.close=()=>{soak(0);el.remove();front.el.remove();delete c.rig.clearAge;};
  c.rig.clearAge=frame.close;
  return frame;
}
