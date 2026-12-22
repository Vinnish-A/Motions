import * as T from 'three';

function layer(){
  const gl=WW.stage.renderer.domElement;
  const el=document.createElement('canvas');
  el.width=1024;el.height=576;
  Object.assign(el.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none'});
  gl.before(el);
  const g=el.getContext('2d');g.scale(2,2);
  return {el,g};
}
// The turning chair goes into the room layer, under the lamp-off picture and the rain: it then gets the same
// crop, camera homography and light filter as the picture it patches (on top of it, it was a lit rectangle in a dark room).
export function roomLayer(){
  const bg=WW.stage.host.querySelector('img'),room=bg.parentNode,el=document.createElement('canvas');
  el.width=1024;el.height=576;
  Object.assign(el.style,{position:'absolute',left:'0',top:'0',width:'100%',height:'100%',pointerEvents:'none'});
  room.insertBefore(el,room.querySelectorAll('img')[1]||null);
  const g=el.getContext('2d');g.scale(2,2);
  return {el,g,bg};
}
// Her chair turned by `yaw` radians, from the baked sheet (tools/room_bake: the same room and the same light at 24
// angles, room.json chair_sheet). dent 0..1: the back cushion sinks in as if somebody sat there.
const RECT=[560,200,800,700],YAW0=-28,STEP=4,COUNT=24,COLS=6,sheets=new Map();
function sheet(bg){
  const url=bg.src.replace(/(?:creep\/)?room_(night|dusk|day)[^/]*$/,'room_$1_chair.jpg');
  if(!sheets.has(url)){const im=new Image();im.src=url;sheets.set(url,im);}
  return sheets.get(url);
}
const cut=document.createElement('canvas');cut.width=RECT[2];cut.height=RECT[3];
export function drawChair(g,bg,yaw,dent){
  g.clearRect(0,0,512,288);
  const im=sheet(bg);if(!im.naturalWidth)return;
  const c=cut.getContext('2d'),w=RECT[2]/2,h=RECT[3]/2,at=Math.min(COUNT-1,Math.max(0,(yaw*180/Math.PI-YAW0)/STEP)),i=Math.floor(at);
  const put=(n,a)=>{c.globalAlpha=a;c.drawImage(im,n%COLS*w,Math.floor(n/COLS)*h,w,h,0,0,RECT[2],RECT[3]);};
  c.globalCompositeOperation='source-over';
  put(i,1);if(at>i)put(i+1,at-i);
  c.globalAlpha=1;
  if(dent>0){
    // shoulders, then the narrower back below them; the cushion bulges a little under it
    for(const [y,w2,h2,a] of [[330,190,120,.5],[455,150,215,.62]]){
      c.save();c.translate(400,y);c.scale(Math.cos(yaw)*w2,h2);
      const hole=c.createRadialGradient(0,0,0,0,0,1);
      hole.addColorStop(0,'rgba(3,3,8,'+a*dent+')');hole.addColorStop(.55,'rgba(3,3,8,'+a*.6*dent+')');hole.addColorStop(1,'rgba(3,3,8,0)');
      c.fillStyle=hole;c.fillRect(-1,-1,2,2);c.restore();
    }
    const lip=c.createLinearGradient(0,612,0,660);
    lip.addColorStop(0,'rgba(150,146,156,0)');lip.addColorStop(.45,'rgba(150,146,156,'+.13*dent+')');lip.addColorStop(1,'rgba(150,146,156,0)');
    c.save();c.beginPath();c.ellipse(400,560,150*Math.cos(yaw),95,0,0,Math.PI);c.lineWidth=26;c.strokeStyle=lip;c.filter='blur(7px)';c.stroke();c.restore();
  }
  // left of the chair the picture underneath stays: the curtain there may have moved
  const left=400-1089*(.22*Math.cos(yaw)+.17*Math.abs(Math.sin(yaw)))-10,fade=c.createLinearGradient(left-14,0,left,0);
  fade.addColorStop(0,'rgba(0,0,0,0)');fade.addColorStop(1,'#000');
  c.globalCompositeOperation='destination-in';c.fillStyle=fade;c.fillRect(0,0,RECT[2],RECT[3]);
  for(const [side,k] of [[0,70/RECT[3]],[1,70/RECT[2]]]){
    const soft=side?c.createLinearGradient(RECT[2],0,0,0):c.createLinearGradient(0,0,0,RECT[3]);
    soft.addColorStop(0,'rgba(0,0,0,0)');soft.addColorStop(k,'#000');c.fillStyle=soft;c.fillRect(0,0,RECT[2],RECT[3]);
  }
  g.drawImage(cut,RECT[0]/3.75,RECT[1]/3.75,RECT[2]/3.75,RECT[3]/3.75);
}
export function chair(c){
  // A chair canvas still held by empty_chair_yaw is taken over, not left under this one.
  c.rig.releaseEmptyChair?.();
  const {g,bg,el}=roomLayer(),model=c.rig.vrm.scene;
  const shown=model.visible;
  model.visible=false;
  sheet(bg);
  const frame=c=>drawChair(g,bg,1.08*(1-c.w(0,29)),c.w(16,29));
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
  door.src='/img/room/room_night_doorway.jpg'; // her door, standing open onto the dark, where the window was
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
    if(door.naturalWidth)g.drawImage(door,0,0,720,881,0,0,192,235);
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
