// 绒耳的近讲双麦。每支网罩是一颗球，动作、刷毛接触和收音共享球面。
import * as T from 'three';
import {makeRng} from '../../stage/rig.js';
import asmr,{micX,micY,micZ,grille,reach,taps} from '../../motions/platform_asmr.js';
import {room} from './asmr-room.js';

const v=(x,y,z)=>new T.Vector3(x,y,z);
const up=v(0,1,0);
const mic=sign=>v(sign*micX,micY,micZ);
const material=(color,metalness=.16,roughness=.49)=>new T.MeshStandardMaterial({color,metalness,roughness});
function mesh(parent,geometry,mat,x=0,y=0,z=0) {
  const obj=new T.Mesh(geometry,mat);
  obj.position.set(x,y,z);
  obj.castShadow=true;
  obj.receiveShadow=true;
  parent.add(obj);
  return obj;
}
const lathe=(parent,m,points)=>mesh(parent,new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),48),m);
const collar=(parent,m,r,y,w)=>mesh(parent,new T.TorusGeometry(r,w,8,52),m,0,y).rotateX(Math.PI/2);
function weave(renderer) {
  const cv=document.createElement('canvas');
  cv.width=cv.height=512;
  const c=cv.getContext('2d');
  c.fillStyle='#221928';c.fillRect(0,0,512,512);
  c.lineCap='round';
  for(let i=0;i<32;i++)for(let j=0;j<32;j++){
    const x=i*16,y=j*16;
    for(const d of [1,-1]){
      c.strokeStyle='#635264';c.lineWidth=5;
      c.beginPath();c.moveTo(x,y+8-d*8);c.lineTo(x+16,y+8+d*8);c.stroke();
      c.strokeStyle=d===1?'#c5adb0':'#8e8090';c.lineWidth=2;
      c.beginPath();c.moveTo(x+4,y+7-d*4);c.lineTo(x+12,y+7+d*4);c.stroke();
    }
  }
  const map=new T.CanvasTexture(cv);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(3,1.5);
  map.anisotropy=renderer.capabilities.getMaxAnisotropy();
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.00038,roughness:.41,metalness:.35});
}
function microphones(scene,renderer,palette) {
  const {gold,cream,violet}=palette;
  const grating=weave(renderer);
  return [-1,1].map(sign=>{
    const stand=new T.Group();
    stand.position.copy(mic(sign));scene.add(stand);
    stand.rotation.y=-sign*.185;
    lathe(stand,violet,[[0,-.198],[.056,-.198],[.058,-.196],[.057,-.191],[.05,-.19],[0,-.19]]);
    lathe(stand,cream,[[.057,-.192],[.056,-.186],[.047,-.182],[.025,-.18],[.014,-.174],[.014,-.119]]);
    collar(stand,gold,.057,-.191,.0012);
    collar(stand,gold,.015,-.174,.0018);
    lathe(stand,gold,[[.014,-.13],[.016,-.121],[.023,-.117],[.023,-.109],[.021,-.106]]);
    lathe(stand,cream,[[.021,-.11],[.025,-.108],[.028,-.1],[.029,-.05],[.033,-.043],[.034,-.035],[.031,-.031]]);
    for(const y of [-.104,-.046,-.037])collar(stand,gold,y<-.1?.026:y<-.04?.032:.034,y,.00145);
    mesh(stand,new T.SphereGeometry(grille,56,44),grating);
    collar(stand,gold,grille,0,.00135);
    for(const side of [-1,1]){
      const z=.023;
      mesh(stand,new T.CylinderGeometry(.012,.012,.011,28),gold,.011*side,-.08,z).rotateX(Math.PI/2);
      mesh(stand,new T.CylinderGeometry(.009,.009,.003,28),violet,.011*side,-.08,z+.006).rotateX(Math.PI/2);
      mesh(stand,new T.BoxGeometry(.0014,.005,.001),cream,.011*side,-.075,z+.008);
    }
    const led=new T.MeshBasicMaterial({color:0xffc57e});
    mesh(stand,new T.SphereGeometry(.0029,14,8),led,0,-.055,.029);
    // 背面出线，先下垂贴到桌面，再朝外侧走到桌后。
    const curve=new T.CatmullRomCurve3([
      v(0,-.102,-.024),v(0,-.117,-.048),v(-.016*sign,-.175,-.105),
      v(.009*sign,-.193,-.159),v(.063*sign,-.194,-.20),v(.185*sign,-.194,-.212),
      v(.396*sign,-.194,-.175),v(.581*sign,-.194,-.201),v(.764*sign,-.194,-.253),
    ]);
    mesh(stand,new T.TubeGeometry(curve,58,.0038,9),violet);
    mesh(stand,new T.CylinderGeometry(.006,.007,.024,16),gold,0,-.11,-.035).rotation.x=.98;
    return led;
  });
}

function brush(scene,{cream,gold,violet}) {
  const root=new T.Group();root.name='asmr_brush';scene.add(root);
  lathe(root,violet,[[0,-.065],[.005,-.064],[.007,-.057],[.009,.023],[.010,.078],[.008,.086],[0,.086]]);
  lathe(root,gold,[[.01,.066],[.011,.068],[.011,.092],[.014,.111],[.014,.115],[0,.115]]);
  for(const y of [-.055,.042,.048,.067,.084,.112])collar(root,y===.084?cream:gold,y<0?.007:y>.1?.014:y>.065?.011:.0095,y,.00083);

  // 每簇绒毛的根固定在金属箍里，刷尖遇到收音网向外散开。
  const rnd=makeRng(320),base=[],colors=[],index=[];
  const coffee=new T.Color(0x6c3949),rose=new T.Color(0xdfac99),ivory=new T.Color(0xffecd3);
  const p=v(),q=v(),tint=new T.Color();
  for(let i=0;i<840;i++){
    const r=Math.sqrt(rnd.range(0,1)),a=rnd.range(0,Math.PI*2);
    const ca=Math.cos(a),sa=Math.sin(a),twist=rnd.range(-.17,.17);
    const end=reach-.019*r*r+rnd.range(-.002,.003);
    const b=rnd.range(.78,1.1);
    for(let k=0;k<=5;k++){
      const u=k/5,span=.00115*(1-.87*u);
      const width=(.011+.021*u-.005*u**4)*r;
      tint.copy(coffee).lerp(rose,Math.min(1,u*1.6)).lerp(ivory,Math.max(0,2*u-1)).multiplyScalar(b);
      const j=base.length/3;
      for(const sign of [-1,1]){
        const h=sign*span+twist*u*u*.016;
        base.push(ca*width-sa*h,.109+(end-.109)*u,sa*width+ca*h);
        colors.push(tint.r,tint.g,tint.b);
      }
      if(k)index.push(j-2,j-1,j,j,j-1,j+1);
    }
  }
  const geo=new T.BufferGeometry();
  const pos=new T.Float32BufferAttribute(base,3);
  pos.setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',pos);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(index);geo.computeVertexNormals();
  mesh(root,geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.89}));
  return (anchor,tip)=>{
    root.position.copy(anchor);
    root.quaternion.setFromUnitVectors(up,p.copy(tip).sub(anchor).normalize());
    const side=tip.x<0?-1:1;
    const center=root.worldToLocal(mic(side));
    let pressure=0;
    for(let i=0;i<pos.count;i++){
      p.fromArray(base,i*3);
      const d=q.copy(p).sub(center).length();
      if(d<grille+.001){
        pressure=Math.max(pressure,grille+.001-d);
        p.addScaledVector(q,(grille+.001-d)/d);
      }
      pos.setXYZ(i,p.x,p.y,p.z);
    }
    pos.needsUpdate=true;
    return side*T.MathUtils.smoothstep(pressure,0,.021);
  };
}

export async function setup(env) {
  const {scene,renderer,rig,camera,perf}=env;
  const shots=[[1.473,1.48,1.321,.144,34.8],[1.46,1.06,1.164,.293,32]];
  function setShot(index){
    const [y,z,h,d,fov]=shots[index];
    camera.position.set(0,y,z);
    camera.lookAt(0,h,d);camera.fov=fov;
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  setShot(0);
  const palette={gold:material(0xe1a176,.68,.26),cream:material(0xf8e6d7,.19,.32),violet:material(0x65455f)};
  const studio=await room(env);
  const leds=microphones(scene,renderer,palette);
  const comb=brush(scene,palette);
  const signal={tip:v(),time:0,alarm:0};
  let prev=null,alert=false;
  const silent={left:0,right:0,tap:0};
  let sound=silent;
  perf.setActivity('reading');perf.penInHand=false;
  perf.play(asmr.name,{signal});
  return {
    shots:['直播','近景'],setShot,
    audio:()=>sound,
    reject(on){alert=on;prev=null;sound=silent;},
    resume(){prev=null;sound=silent;},
    before(t,dt){
      signal.time=t;
      signal.alarm=T.MathUtils.damp(signal.alarm,alert?1:0,6,dt);
    },
    tick(t,dt){
      for (const prop of [rig.pen,rig.phone,rig.mug,rig.keyboard,rig.cup2,rig.card,rig.phoneShadow]) if(prop)prop.visible=false;
      const amount=comb(rig.nb('rightHand').localToWorld(v(-.056,-.026,0)),signal.tip);
      const u=t%16;
      const tap=prev!=null && t-prev<.22 && taps.some(at=>u>=at&&prev<t-u+at);
      const strength=Math.abs(amount)*(.44+.56*signal.speed);
      sound=alert||prev==null ? silent : {left:amount<0?strength:0,right:amount>0?strength:0,tap:tap?1:0};
      leds[0].color.setHex(alert ? 0x744a59 : 0xffbf82).multiplyScalar(1+sound.left*1.7);
      leds[1].color.setHex(alert ? 0x744a59 : 0xffbf82).multiplyScalar(1+sound.right*1.7+sound.tap*3);
      prev=t;
    },
    weather:studio.weather,
    render:studio.render
  };
}
