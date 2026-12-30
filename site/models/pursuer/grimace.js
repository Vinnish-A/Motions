// 只给追逐版的特写装配。以 VRM 绑姿毫米坐标在切好的右颊、眼线和口腔上同步雕刻。
import * as T from 'three';

const {abs,sign,exp}=Math;
const ramp=T.MathUtils.smoothstep;
const bump=(u,v)=>exp(-u*u-v*v);
const name='Momo_Grimace';

function sculpt(part,x,y,z){
  const a=abs(x),s=sign(x);
  if(part.startsWith('EyeIris')){
    // 收缩整个虹膜，沿原眼球弧面内移，在眼白前留出一点间距。
    return [(41.51*s-x)*.57,(1442.8-y)*.57+1.1,(56.6-z)*.57+1.4];
  }
  if(part.startsWith('EyeWhite'))return [0,0,0];
  // 原口腔内壁紧靠唇缘，咬合时退到牙弓之后。
  if(part.startsWith('FaceMouth'))return [0,3.6+.48*(y-1385),-10*ramp(z,48,68)];
  // 颊骨已外露。骨缘保留原覆盖厚度，收腮的力落在其外上方。
  const scar=ramp(Math.hypot(x+42,y-1386),15,26);
  const front=ramp(z,19,48)*scar;
  const eye=bump((a-42)/25,(y-1444)/16);
  const brow=bump((a-30)/22,(y-1470)/13);
  const corner=bump((a-58)/13,(y-1445)/16);
  const ridge=bump((a-51)/24,(y-1420)/10);
  const hollow=bump((a-57)/21,(y-1398)/15);
  const jaw=bump((a-43)/29,(y-1370)/18);
  // 唇缝内外两圈分别提起和绷紧。只拉动口角，缺损和下颌骨仍在原来的位置。
  const lip=bump(x/16,(y-1385)/13);
  const grin=bump((a-15)/12,(y-1386)/14);
  const upper=ramp(y,1384.4+.0028*x*x,1385.04+.0028*x*x);
  const snarl=bump((x+8)/11,(y-1392)/9);
  const dx=s*(3.4*corner+2.3*ridge-4.5*hollow-5*jaw+4.3*grin);
  const dy=5.3*corner-3.5*eye-6.9*brow+1.9*ridge+
    (x<0?3.2:6.3)*grin+lip*(9*upper-4.1)+2.8*snarl;
  const dz=3.2*brow+4.1*ridge-8.1*hollow-1.8*jaw+1.4*snarl+2.3*grin+.64*lip;
  return [dx*front,dy*front,dz*front];
}

export function grimace(mesh){
  const geo=mesh.geometry, {position}=geo.attributes;
  const delta=new T.BufferAttribute(new Float32Array(position.count*3),3);
  const shaped=position.clone();
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const [dx,dy,dz]=sculpt(mesh.name,x*1000,y*1000,z*1000);
    delta.setXYZ(i,dx*.001,dy*.001,dz*.001);
    shaped.setXYZ(i,x+dx*.001,y+dy*.001,z+dz*.001);
  }
  // 只保留雕刻带来的法线差，避免覆盖原有的平滑面和眼周接缝。
  const temp=new T.BufferGeometry().setIndex(geo.index);
  temp.setAttribute('position',position);
  temp.computeVertexNormals();
  const before=temp.attributes.normal.array.slice();
  temp.setAttribute('position',shaped);
  temp.computeVertexNormals();
  const normal=temp.attributes.normal;
  for(let i=0;i<before.length;i++)normal.array[i]-=before[i];
  const index=geo.morphAttributes.position.length;
  geo.morphAttributes.position.push(delta);
  geo.morphAttributes.normal.push(normal);
  mesh.morphTargetDictionary={...mesh.morphTargetDictionary,[name]:index};
  mesh.morphTargetInfluences.push(0);
  return weight=>{mesh.morphTargetInfluences[index]=weight;};
}
