import * as T from 'three';
import {noise} from './wardrobe.js';

const {sin,cos,PI}=Math;
const {lerp}=T.MathUtils;
const cx=14,cy=993;
const v=(x,y,z)=>new T.Vector3(x,y,z);

// Replace only the front panel. Keep the outer loop, material, UVs and joints
// of the actual T-shirt. Positions below are millimetres in the VRM bind pose.
function panel(geo){
  const {position,skinWeight,skinIndex,uv}=geo.attributes;
  const region=new Set([303,139,137,129,128,122,191,149,144,138,131,124,190,152,150,143,140,132,
    188,183,182,147,141,136,187,184,180,178,146,142]);
  const faces=[],tiles=[],boundary=new Map();
  const xyz=i=>v().fromBufferAttribute(position,i).multiplyScalar(1000);
  const tri=geo.index.array;
  for(let i=0;i<tri.length;i+=3){
    const ids=Array.from(tri.subarray(i,i+3));
    if(!ids.every(k=>region.has(k))){faces.push(...ids);continue;}
    const corners=ids.map(xyz);
    tiles.push({ids,corners,plane:new T.Triangle(...corners.map(p=>v(p.x,p.y,0)))});
    for(let j=0;j<3;j++){
      const a=ids[j],b=ids[(j+1)%3];
      if(!boundary.delete(b+':'+a))boundary.set(a+':'+b,a);
    }
  }
  if(tiles.length!==40||boundary.size!==18)throw new Error('Unexpected shirt front topology');
  const outer=[...boundary.values()].map(i=>{
    const p=xyz(i);
    return {i,p,a:Math.atan2(p.y-cy,p.x-cx)};
  }).sort((a,b)=>a.a-b.a);
  // Use the same surface for both the torn hem and the tissue underneath.
  function sample(x,y){
    const p=v(x,y,0),bary=v();
    for(const {ids,plane,corners} of tiles){
      plane.getBarycoord(p,bary);
      if(Math.min(bary.x,bary.y,bary.z)<-1e-5)continue;
      const weight=new Map();
      let u=0,w=0,z=0;
      ids.forEach((i,j)=>{
        const f=bary.getComponent(j);
        u+=f*uv.getX(i);w+=f*uv.getY(i);z+=f*corners[j].z;
        for(let k=0;k<4;k++){
          const b=skinIndex.getComponent(i,k);
          weight.set(b,(weight.get(b)||0)+f*skinWeight.getComponent(i,k));
        }
      });
      const pairs=[...weight].sort((a,b)=>b[1]-a[1]).slice(0,4);
      while(pairs.length<4)pairs.push([0,0]);
      const sum=pairs.reduce((n,t)=>n+t[1],0);
      return {x,y,z,u,w,bones:pairs.map(t=>t[0]),weights:pairs.map(t=>t[1]/sum)};
    }
    throw new Error('Outside front panel '+x+','+y);
  }
  return {faces,outer,sample};
}

function patch(){
  const position=[],uv=[],joints=[],weights=[],faces=[],color=[];
  function add(p,depth,tint){
    const index=position.length/3;
    position.push(p.x*.001,p.y*.001,(p.z+depth)*.001);
    uv.push(p.u,p.w);joints.push(...p.bones);weights.push(...p.weights);
    if(tint)color.push(...tint);
    return index;
  }
  function geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
    if(color.length)g.setAttribute('color',new T.Float32BufferAttribute(color,3));
    if(faces.length){g.setIndex(faces);g.computeVertexNormals();}
    return g;
  }
  return {add,geometry,faces};
}

function join(faces,outside,inside){
  const count=outside.length;
  for(let i=0;i<count;i++){
    const j=(i+1)%count;
    faces.push(outside[i],outside[j],inside[i],inside[i],outside[j],inside[j]);
  }
}

function tear(shirt,tissue){
  const g=shirt.geometry, {outer,sample,faces}=panel(g);
  const cloth=patch(),count=g.attributes.position.count,sub=8;
  const rim=[];
  for(let i=0;i<outer.length;i++){
    const from=outer[i],to=outer[(i+1)%outer.length];
    for(let j=0;j<sub;j++){
      const u=j/sub;
      const p=from.p.clone().lerp(to.p,u);
      const a=Math.atan2((p.y-cy-.23*(p.x-cx))/30,(p.x-cx)/62);
      const edge=1+.068*sin(7*a)+.035*sin(13*a)+.045*sin(23*a)+.04*sin(47*a);
      const x=62*cos(a)*edge, y=30*sin(a)*edge+.23*x;
      rim.push({x,y,a,p});
    }
  }
  const depthAt=(a,f)=>(2+3.5*cos(9*a)+2*sin(15*a))*f*f+f**5*4;
  let previous;
  for(const f of [.18,.43,.66,.82,.93,1]){
    const row=rim.map(({x,y,a,p})=>{
      return count+cloth.add(sample(lerp(p.x,cx+x,f),lerp(p.y,cy+y,f)),depthAt(a,f));
    });
    if(previous)join(faces,previous,row);
    else for(let i=0;i<outer.length;i++){
      const a=outer[i].i,b=outer[(i+1)%outer.length].i;
      for(let j=0;j<sub;j++){
        const k=i*sub+j;
        faces.push(j<sub/2?a:b,row[(k+1)%row.length],row[k]);
      }
      faces.push(a,b,row[i*sub+sub/2]);
    }
    previous=row;
  }
  const added=cloth.geometry();
  for(const key of ['position','uv','skinIndex','skinWeight']){
    const attr=g.attributes[key],extra=added.attributes[key];
    const array=new attr.array.constructor(attr.array.length+extra.array.length);
    array.set(attr.array);array.set(extra.array,attr.array.length);
    g.setAttribute(key,new T.BufferAttribute(array,attr.itemSize,attr.normalized));
  }
  const normal=g.attributes.normal;
  g.deleteAttribute('normal');g.setIndex(faces);g.computeVertexNormals();
  g.attributes.normal.array.set(normal.array);g.computeBoundingSphere();
  // A recessed base closes the cavity even at grazing angles.
  previous=rim.map(({x,y,a})=>tissue.add(sample(cx+x,cy+y),depthAt(a,1),[.031,.009,.006]));
  for(const [r,depth,col] of [[.985,-2,[.071,.017,.009]],
      [.91,.4,[.092,.023,.012]],[.76,-4,[.045,.006,.005]],[.53,-9,[.018,.003,.002]]]){
    const row=rim.map(({x,y,a})=>tissue.add(sample(cx+x*r,cy+y*r),depth+r*(sin(7*a)+sin(19*a)),col));
    join(tissue.faces,previous,row);
    previous=row;
  }
  const base=tissue.add(sample(cx,cy),-12,[.011,.002,.002]);
  previous.forEach((k,i)=>tissue.faces.push(k,previous[(i+1)%previous.length],base));
  return {sample,base,rimCount:rim.length};
}

// Flattened, uneven folds. Their ends disappear under the fabric. The low
// parts fold forward over the torn edge and stay weighted to the same shirt.
function fold(patch,sample,points,color,phase){
  const curve=new T.CatmullRomCurve3(points.map(([x,y,z])=>v(x,y,z)));
  const steps=(points.length-1)*7, sides=14, frames=curve.computeFrenetFrames(steps,false);
  let previous;
  for(let i=0;i<=steps;i++){
    const t=i/steps, pos=curve.getPointAt(t), u=curve.getUtoTmapping(t)*(points.length-1);
    const j=Math.min(points.length-2,Math.floor(u));
    const width=lerp(points[j][3],points[j+1][3],u-j);
    const row=[];
    for(let k=0;k<sides;k++){
      const a=2*PI*k/sides;
      const r=width*(1+.09*sin(5*a+12*t+phase)+.065*cos(49*t+2*a)+.07*sin(3*a+20*t));
      const q=pos.clone().addScaledVector(frames.normals[i],r*cos(a))
        .addScaledVector(frames.binormals[i],r*.83*sin(a));
      const light=T.MathUtils.smoothstep(q.z,-5,14)*.8+.2;
      row.push(patch.add(sample(cx+q.x,cy+q.y),q.z,color.map(c=>c*light)));
    }
    if(previous)join(patch.faces,previous,row);
    if(i===0||i===steps){
      const cap=patch.add(sample(cx+pos.x,cy+pos.y),pos.z,[.018,.005,.003]);
      for(let k=0;k<sides;k++){
        const a=row[k],b=row[(k+1)%sides];
        patch.faces.push(i===0?b:a,i===0?a:b,cap);
      }
    }
    previous=row;
  }
}

export function abdomen(ch,shirt){
  const tissue=patch(),{sample,base,rimCount}=tear(shirt,tissue);
  fold(tissue,sample,[[-43,-6,-6,3],[-39,-8,6,9],[-26,2,11,11],[-14,8,9,12],
    [4,14,4,9],[20,12,-6,3]],[.156,.081,.026],2);
  fold(tissue,sample,[[41,14,-6,3],[41,10,7,9],[28,5,13,12],[10,-9,17,14],
    [3,-25,19,12],[11,-51,19,11],[22,-46,15,8],[29,-22,13,6],[39,-5,4,7],[50,9,-6,2]],[.081,.086,.036],.4);
  fold(tissue,sample,[[-34,-11,-5,3],[-27,-17,9,8],[-15,-22,17,12],
    [-7,-11,20,10],[7,2,23,8],[21,9,13,6],[25,16,-6,2]],[.22,.144,.046],4);
  fold(tissue,sample,[[-12,-13,-5,3],[-19,-25,9,7],[-16,-39,11,7],
    [-6,-43,13,6],[2,-28,12,7],[8,-11,0,2]],[.132,.047,.022],1);
  fold(tissue,sample,[[-32,-10,-4,2],[-33,-17,12,4],[-22,-24,23,5],
    [-8,-25,25,4],[3,-17,29,3],[14,-7,29,4],[24,-3,23,3],[34,0,9,2],[40,9,-4,1]],[.138,.048,.026],2.1);
  fold(tissue,sample,[[-18,6,-5,2],[-12,10,19,4],[-6,4,21,6],[6,9,16,5],
    [11,15,10,5],[27,14,-4,1]],[.112,.087,.027],1.3);
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.4});
  mat.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec3 wound;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwound=position*1000.;');
    sh.fragmentShader='varying vec3 wound;\n'+noise+sh.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float coarse=n3(wound*.145),grain=n3(wound*.72);
      float wet=n3(wound*.052)*.42+coarse*.4+grain*.18;
      float vein=1.-smoothstep(.001,.038,abs(n3(.09*wound+.13*grain)-.5));
      vec3 c=diffuseColor.rgb*(.45+.9*wet+.32*(grain-.5));
      c=mix(c,vec3(.074,.011,.006),smoothstep(.43,.69,wet)*.84);
      c*=.69+.54*n3(wound*.36);
      c=mix(c,vec3(.028,.004,.002),smoothstep(.56,.79,coarse+.15*(grain-.5))*.64);
      c*=1.-vein*vec3(.18,.45,.56);
      diffuseColor.rgb=c;
      roughnessFactor=.22+.24*coarse+.08*grain+.37*(1.-smoothstep(112.,138.,wound.z));
    `);
  };
  const mesh=new T.SkinnedMesh(tissue.geometry(),mat);
  mesh.name='abdomen';
  mesh.userData.center=base;
  mesh.userData.rimCount=rimCount;
  mesh.bind(ch.skeleton,new T.Matrix4());
  mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;
  ch.modelPivot.add(mesh);
  return mesh;
}
