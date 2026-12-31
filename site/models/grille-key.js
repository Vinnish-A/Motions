import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// 冲压件按毫米描边。钥匙、牌和背板都有厚度，断面上的窄倒角接到楼里的灯光。
function stamping(outline,depth,bevel,holes=[]){
  const shape=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)));
  for(const [x,y,r] of holes){
    const hole=new T.Path();
    hole.absarc(x,y,r,0,2*Math.PI);
    shape.holes.push(hole);
  }
  return new T.ExtrudeGeometry(shape,{depth,bevelSize:bevel,bevelThickness:bevel,
    bevelSegments:2,curveSegments:8}).translate(0,0,-depth/2);
}

function finish(parent,material,parts){
  const g=mergeGeometries(parts.map(p=>p.index?p.toNonIndexed():p));
  const {position,normal,uv}=g.attributes;
  for(let i=0;i<position.count;i++){
    const u=Math.abs(normal.getX(i))>.7?position.getZ(i):position.getX(i);
    const v=Math.abs(normal.getY(i))>.7?position.getZ(i):position.getY(i);
    uv.setXY(i,.32+u*.002,.46+v*.002);
  }
  g.scale(.001,.001,.001);
  const mesh=new T.Mesh(g,material);
  mesh.receiveShadow=true;
  parent.add(mesh);
}

function alloy(pbr,color,roughness){
  return new T.MeshStandardMaterial({color,metalness:.43,roughness,map:pbr.rust04Rough,
    normalMap:pbr.rust04Nor,normalScale:new T.Vector2(.18,.18),roughnessMap:pbr.rustFineRough});
}

function assembly(pbr,hanging,tagged=true){
  const key=new T.Group();
  key.name='grille-key';
  // 钥匙尖在原点。背脊留一道铣槽，五个齿谷切深不一，匙柄开孔供双圈穿过。
  const blade=stamping([[0,0],[-4,5],[-43,5],[-43,7],[-50,7],[-61,18],[-68,21],
    [-84,21],[-94,13],[-94,-13],[-84,-21],[-68,-21],[-61,-18],[-50,-7],[-43,-7],
    [-43,-5],[-39,-5],[-37,-9],[-34,-9],[-31,-4],[-28,-8],[-24,-8],[-21,-2],
    [-18,-6],[-15,-6],[-13,-3],[-10,-8],[-7,-8],[-5,-4],[-3,-4]],3.4,.48,[[-85,0,5.6],[-69,0,7]]);
  const gold=[blade],silver=[];
  for(const s of [-1,1]){
    gold.push(new T.CylinderGeometry(.76,.91,37,5).rotateZ(Math.PI/2).translate(-24,2.7,2.17*s),
      new T.TorusGeometry(8.5,.8,6,26).translate(-69,0,2.15*s));
    for(const edge of [-1,1]){
      gold.push(new T.CylinderGeometry(.6,.72,16,5).rotateZ(Math.PI/2).translate(-75,edge*16,2.15*s));
    }
    silver.push(new T.TorusGeometry(19,1.18,8,36).translate(0,0,1.1*s).rotateX(.82).translate(-104,0,0));
  }
  finish(key,alloy(pbr,0xffbf54,.47),gold);

  if(!tagged){
    finish(key,alloy(pbr,0xb5ada1,.53),silver);
    return key;
  }

  // 铝牌从圈的另一侧垂下，折角、冲孔和卷边都保留实物轮廓。
  const tag=stamping([[-8,4],[-8,-4],[3,-16],[62,-16],[68,-10],[68,11],[63,16],[4,16]],1.8,.56,[[0,0,4.7]]);
  const angle=hanging?-.56:-1.52;
  for(const part of [tag,new T.TorusGeometry(5.6,1,6,22),
    ...[-1,1].map(s=>new T.BoxGeometry(53,1,3.4).translate(33,s*14.1,0))]){
    silver.push(part.rotateZ(angle).translate(-88,-7,-8));
  }
  finish(key,alloy(pbr,0xe8edf0,.56),silver);
  return key;
}

// 原点在尖端，局部 +Z 插进锁孔，齿朝 -Y。转动外层组即可绕锁芯旋转。
export function grilleKey(pbr){
  const root=new T.Group();
  const key=assembly(pbr,false);
  key.rotation.y=-Math.PI/2;
  root.add(key);
  return root;
}

export function grilleKeyRack(pbr){
  const root=new T.Group();
  root.name='grille-key-rack';
  const plate=stamping([[-288,-28],[-277,-38],[277,-38],[288,-28],[288,28],
    [277,38],[-277,38],[-288,28]],9,1.8).translate(0,0,6.5);
  finish(root,new T.MeshStandardMaterial({map:pbr.greenMetalDiff,normalMap:pbr.greenMetalNor,
    roughnessMap:pbr.greenMetalRough,metalness:.25,roughness:.87}),[plate]);
  const bolts=[],hooks=[];
  for(const x of [-265,265])for(const y of [-19,19]){
    bolts.push(new T.CylinderGeometry(7,7,5,6).rotateX(Math.PI/2).translate(x,y,15));
    hooks.push(new T.CylinderGeometry(11,11,3,18).rotateX(Math.PI/2).translate(x,y,13),
      new T.BoxGeometry(9,1.6,1).rotateZ(x*.007+y*.09).translate(x,y,17.35));
  }
  for(let i=-2;i<=2;i++){
    const x=i*109, bend=i===-2?-8:i===1?5:0;
    const path=new T.CatmullRomCurve3([new T.Vector3(x,7,13),new T.Vector3(x,-12,25),
      new T.Vector3(x,-30,49),new T.Vector3(x+bend,-22,67),new T.Vector3(x+bend,-5,74)]);
    hooks.push(new T.CylinderGeometry(14,16,9,16).rotateX(Math.PI/2).translate(x,7,17),
      new T.TubeGeometry(path,16,5,10,false));
    bolts.push(new T.SphereGeometry(6.8,12,8).translate(x+bend,-5,74));
  }
  finish(root,new T.MeshStandardMaterial({map:pbr.rust04Diff,normalMap:pbr.rust04Nor,
    metalness:.24,roughness:.79}),hooks);
  finish(root,alloy(pbr,0x968475,.65),bolts);
  const key=assembly(pbr,true);
  key.rotation.z=-Math.PI/2+.18;
  key.position.set(.104*Math.sin(.18),-.043-.104*Math.cos(.18),.049);
  root.add(key);
  return {root,key,rest:key.position.clone()};
}

// 信箱里是裸钥匙。以匙柄为握点，双圈贴在锈铁皮上。
export function mailboxKey(pbr){
  const key=new T.Group(), blade=assembly(pbr,false,false);
  blade.name='mailbox-key';
  blade.position.x=.071;
  blade.children[0].material.color.setHex(0xd3a153);
  key.add(blade);
  const light=new T.PointLight(0xffdda3,0,.215,2);
  light.position.set(.015,.115,-.042);
  const shadow=new T.Mesh(new T.CircleGeometry(1,32),new T.MeshBasicMaterial({
    color:0x130b04,transparent:true,depthWrite:false
  }));
  shadow.rotation.x=-Math.PI/2;
  shadow.scale.set(.022,.063,1);
  shadow.position.set(0,.0004,.014);
  return {key,light,shadow};
}
