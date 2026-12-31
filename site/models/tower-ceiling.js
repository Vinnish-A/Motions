// 顶板、横梁和原有声控灯。局部原点在顶板下表面，单位为米。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

function spun(profile, segments=24) {
  return new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r*.001,y*.001)),segments);
}

// 沿走廊以米展开，水房两侧变宽处仍沿用同一块板材的尺度。
// 梁肩与墙根的接触暗部留在顶板上，不随声控灯的位置改变。
function slab(left,right,width) {
  const g=new T.PlaneGeometry(right-left,width,Math.ceil((right-left)*12),18);
  g.rotateX(Math.PI/2);
  const {position:p,uv}=g.attributes;
  const rgb=new T.BufferAttribute(new Float32Array(p.count*3),3);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)+(left+right)/2,z=p.getZ(i);
    uv.setXY(i,x*.51,z*.51);
    const seam=Math.max(0,Math.abs(x-5*Math.round(x/5))-.14);
    const wall=width/2-Math.abs(z);
    const k=(1-.64*Math.exp(-wall*7))*(1-.65*Math.exp(-seam*11));
    rgb.setXYZ(i,k,k,k);
  }
  return g.setAttribute('color',rgb);
}

function crossBeam(width) {
  // 楼板交界抹灰，梁底切角。两端由墙承托，留足吊卡净空。
  const section=new T.Shape([
    [-.167,0],[-.141,-.027],[-.14,-.187],[-.127,-.20],
    [.127,-.20],[.14,-.187],[.141,-.027],[.167,0]
  ].map(([x,y])=>new T.Vector2(x,y)));
  const g=new T.ExtrudeGeometry(section,{depth:width,bevelEnabled:false}).translate(0,0,-width/2);
  const {position:p,normal:n,uv}=g.attributes;
  for(let i=0;i<p.count;i++){
    uv.setXY(i,p.getZ(i)*.51,(Math.abs(n.getY(i))>.7?p.getX(i):p.getY(i))*.51);
  }
  return g;
}

export function towerCeiling(pbr){
  // 顶板烟灰与梁侧水泥使用同一套裂纹、起伏和粗糙度。
  const plaster=new T.MeshStandardMaterial({map:pbr.concreteDiff,normalMap:pbr.concreteNor,
    roughnessMap:pbr.concreteRough,normalScale:new T.Vector2(.54,.54),
    color:0x9c9383,roughness:.94,vertexColors:true});
  const beamFinish=plaster.clone();
  beamFinish.vertexColors=false;
  beamFinish.color.setHex(0xb5a994);
  const spans=new Map(), beams=new Map();

  // 搪瓷灯罩沿外侧翻回内壁，顶部有压圈、瓷灯口和接线座。灯泡底与出光点相齐。
  const shade=spun([[23,-58],[41,-60],[67,-65],[104,-78],[137,-96],
    [148,-105],[149,-109],[146,-112],[142,-111],[141,-108],
    [136,-101],[104,-83],[67,-70],[41,-65],[23,-63],[23,-58]],32);
  const enamel=new T.MeshStandardMaterial({color:0x786c53,roughness:.65,metalness:.32,
    roughnessMap:pbr.rustFineRough,side:T.DoubleSide});
  const socket=mergeGeometries([
    spun([[0,-59],[19,-59],[22,-54],[22,-36],[16,-34],[16,-24],[41,-21],[49,-14],[49,0],[0,0]]),
    spun([[0,-93],[22,-93],[24,-89],[22,-85],[22,-82],[25,-80],[25,-75],[23,-73],[29,-68],[29,-62],[0,-62]])
  ]);
  const bakelite=new T.MeshStandardMaterial({color:0x37291f,roughness:.54});
  const globe=spun([[0,-158],[12,-156],[22,-149],[29,-137],[31,-128],[29,-117],
    [23,-108],[16,-100],[14,-92],[0,-92]]);
  return {
    span(group,y,left,right,width) {
      if(!spans.has(left))spans.set(left,slab(left,right,width));
      const panel=new T.Mesh(spans.get(left),plaster);
      panel.position.set((left+right)/2,y,0);
      group.add(panel);
    },
    beam(group,x,y,width) {
      if(!beams.has(width))beams.set(width,crossBeam(width));
      const beam=new T.Mesh(beams.get(width),beamFinish);
      beam.position.set(x,y,0);
      beam.castShadow=true;
      group.add(beam);
    },
    lamp(parent,x,y,z) {
      const fixture=new T.Group();
      const bulb=new T.MeshBasicMaterial({color:0x1d150e});
      fixture.position.set(x,y,z);
      fixture.add(new T.Mesh(socket,bakelite),new T.Mesh(shade,enamel),new T.Mesh(globe,bulb));
      parent.add(fixture);
      return bulb;
    }
  };
}
