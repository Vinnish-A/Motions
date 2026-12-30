import * as T from 'three';

// 寞寞本人的右下脸，位置按原配 VRM 绑姿的毫米数。u 从口角向耳侧，h 沿牙弓向上。
const {sin,cos,PI,abs,pow,sign}=Math;
const vec=(...args)=>new T.Vector3(...args);
const origin=vec(-39,1390,60);
const along=vec(-.88,.32,-.475), normal=vec(-.475,0,.88);
function cheekPoint(u,h,d){
  const p=origin.clone().addScaledVector(along,u).addScaledVector(normal,d);
  p.y+=h;
  return p;
}

// 保留外圈原点和全部表情的位移。在旧的面片上采 UV 和形变，向内翻出有厚度的边缘。
function cutCheek(skin,grimace){
  const geo=skin.geometry, {position}=geo.attributes;
  const rim=new Set([530,533,537,540,541,544,551,552,554,672,675,676,677,678,679,680,
    681,682,683,684,685,686,691,692,693,694,695]);
  const at=i=>vec().fromBufferAttribute(position,i).multiplyScalar(1000);
  const project=i=>{
    const d=at(i).sub(origin);
    const u=(-.88*d.x-.475*d.z)/(.88**2+.475**2);
    return vec(u,d.y-.32*u,0);
  };
  const faces=[],tiles=[],outer=new Map(),idx=geo.index.array;
  for(let i=0;i<idx.length;i+=3){
    const ids=Array.from(idx.subarray(i,i+3));
    if(!ids.some(k=>rim.has(k))){faces.push(...ids);continue;}
    tiles.push({ids,plane:new T.Triangle(...ids.map(project))});
    for(let j=0;j<3;j++){
      const a=ids[j],b=ids[(j+1)%3];
      if(!outer.delete(b+':'+a))outer.set(a+':'+b,[a,b]);
    }
  }
  if(tiles.length!==75||outer.size!==23)throw Error('右颊绑定面已变化');
  const added=[];
  function point(u,h,depth,scar){
    const pt=vec(u,h,0),w=vec();
    for(const {ids,plane} of tiles){
      plane.getBarycoord(pt,w);
      if(Math.min(w.x,w.y,w.z)<-.0001)continue;
      const index=position.count+added.length;
      added.push({ids,w:w.toArray(),depth,scar});
      return index;
    }
    throw Error('右颊缺口越过原边界 '+u+','+h);
  }
  const loop=[],next=new Map(outer.values());
  let a=next.keys().next().value;
  for(let i=0;i<next.size;i++){
    const b=next.get(a),p=project(a),q=project(b);
    const n=Math.ceil(p.distanceTo(q)/1.25);
    for(let j=0;j<n;j++){
      const uv=p.clone().lerp(q,j/n);
      // 顺着下颌走向露出一小段骨面。撕脱的皮肤一端窄，另一端仍覆着残皮。
      const x=uv.x-3,y=uv.y+5-.32*x;
      const angle=Math.atan2(y/3.25,x/6.25);
      const r=.93+.26*sin(3*angle+1.3)+.14*cos(7*angle)+.05*sin(13*angle-.6)+.04*cos(21*angle);
      const u=6.25*cos(angle)*r;
      const hole=vec(3+u,-5+.32*u+3.25*sin(angle)*r+.69*sin(.87*u),0);
      const fleck=.16*sin(11*angle)+.17*cos(23*angle);
      const line=[a];
      for(const [t,depth,scar] of [[.27,-.64,.025],[.54,-1.42,.11],[.75,-1.78,.27],
        [.90,-1.61+fleck,.49],[1,-1.52+fleck,.71],[1.016,-2.38+fleck,.87],
        [1,-3.76,1.06],[.89,-5.44,1.25],[.46,-6.3,1.6]]){
        const p=uv.clone().lerp(hole,t);
        line.push(point(p.x,p.y,depth,scar));
      }
      loop.push(line);
    }
    a=b;
  }
  const center=point(3,-5,-7,1.8);
  for(let j=0;j<loop.length;j++){
    const a=loop[j],b=loop[(j+1)%loop.length];
    for(let k=1;k<a.length;k++){
      if(a[k-1]!==b[k-1])faces.push(a[k-1],b[k-1],b[k]);
      faces.push(a[k-1],b[k],a[k]);
    }
    faces.push(a.at(-1),b.at(-1),center);
  }
  const count=position.count+added.length;
  function expand(attr,name){
    const n=attr.itemSize, values=new attr.array.constructor(count*n);
    values.set(attr.array);
    for(let j=0;j<added.length;j++){
      const {ids,w,depth}=added[j],off=(position.count+j)*n;
      for(let c=0;c<n;c++){
        let k=0;
        for(let l=0;l<3;l++)k+=w[l]*attr.array[ids[l]*n+c];
        if(name==='position')k+=depth*.001*normal.getComponent(c);
        values[off+c]=name==='skinIndex'?attr.array[ids[0]*n+c]:k;
      }
    }
    return new T.BufferAttribute(values,n,attr.normalized);
  }
  // 张口时把牵拉分散到整片下颊。切口内外共用连续位移，薄的下缘才不会翻到皮肤外。
  const mouth=geo.morphAttributes.position[skin.morphTargetDictionary['Face_Blendshape.Fcl_MTH_A']];
  for(let i=0;i<position.count;i++){
    const pt=at(i), {x:u,y:h}=project(i);
    const weight=T.MathUtils.smoothstep(-h,-3,12)*(1-T.MathUtils.smoothstep(pt.distanceTo(origin),13,26));
    mouth.setXYZ(i,mouth.getX(i)+.0018*weight,mouth.getY(i)-.0068*weight,mouth.getZ(i)-.0026*weight);
  }
  for(const [name,a] of Object.entries(geo.attributes))geo.setAttribute(name,expand(a,name));
  for(const [key,attrs] of Object.entries(geo.morphAttributes)){
    geo.morphAttributes[key]=attrs.map(a=>expand(a));
  }
  const marks=new Float32Array(count);
  added.forEach((pt,i)=>{marks[position.count+i]=pt.scar;});
  geo.setAttribute('erosion',new T.BufferAttribute(marks,1));
  geo.setIndex(faces);
  const old=geo.attributes.normal.array.slice(0,position.count*3);
  geo.computeVertexNormals();
  geo.attributes.normal.array.set(old);
  const mat=skin.material, surface=mat.onBeforeCompile;
  mat.onBeforeCompile=sh=>{
    surface(sh);
    sh.uniforms.grimace=grimace;
    sh.vertexShader='attribute float erosion; varying float edgeDepth;\n'+sh.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nedgeDepth=erosion;');
    sh.fragmentShader='uniform float grimace; varying float edgeDepth;\n'+sh.fragmentShader.replace('diffuseColor.rgb=c;',`
      // 暗斑断续地沿下颌消退，与口角留开距离，露骨处藏在深色组织下。
      vec3 q=p-vec3(-39.,1390.,60.);
      float u=dot(q.xz,vec2(-.88,-.475));
      float h=q.y-.32*u;
      float depth=dot(q.xz,vec2(-.475,.88));
      vec2 j=vec2(u-4.,h+5.-.3*(u-4.));
      float cheekPatch=stain(j/vec2(22.,11.5))*exp(-depth*depth*.002);
      float grain=n3(p*.84)*.31+n3(p*.35)*.34+n3(p*.13)*.35;
      float spread=stain((j-vec2(4.,-.8))/vec2(28.,15.))*exp(-depth*depth*.0024);
      float blotch=n3(.116*p+.73*grain);
      float dark=smoothstep(.38,.92,cheekPatch*.65+.16*spread+1.39*(grain-.46));
      c*=1.-spread*vec3(.38,.48,.45)*smoothstep(.31,.65,blotch+.26*grain);
      c*=1.-spread*vec3(.31,.49,.4)*(1.-smoothstep(.004,.042,abs(blotch-.39)));
      c*=1.-vec3(.71,.86,.8)*dark;
      c*=1.-vec3(.67,.74,.78)*cheekPatch*grain;
      if(edgeDepth>0.){
        float raw=grain*.7+.3*n3(p*1.7);
        float band=edgeDepth+.85*(raw-.5);
        vec3 dead=mix(vec3(.026,.008,.006),vec3(.138,.076,.041),smoothstep(.43,.7,raw));
        c=mix(c,dead,smoothstep(.09,.58,band));
        relief+=smoothstep(.08,.7,edgeDepth)*(raw-.55)*.0026;
      }
      if(grimace>0. && p.z>25.){
        vec2 at=vec2(abs(p.x),p.y-1443.);
        float pit=stain((at-vec2(42.,.19*(at.x-42.)))/vec2(31.,22.));
        float folds=stain((at-vec2(26.-.62*(at.y+54.),-50.))/vec2(5.,15.));
        float hollow=stain((at-vec2(56.,-48.))/vec2(21.,14.));
        float lips=stain((at+vec2(0.,57.))/vec2(22.,5.));
        float pores=n3(p*.68)*.27+n3(p*.16)*.4+n3(p*1.7)*.33;
        float lines=1.-smoothstep(.002,.046,abs(n3(p*.129+.38*pores)-.49));
        c=mix(c,vec3(dot(c,vec3(.32,.49,.19)))*vec3(.82,.83,.78),.8);
        c*=1.-.93*min(1.,1.6*pit+.67*folds+.91*hollow+.95*lips);
        c*=.53+.64*pores-lines*(.03+.18*pit+.25*hollow);
        relief-=.00038*(pores-.46)*(hollow+pit+folds);
      }
      diffuseColor.rgb=c;`).replace('#include <opaque_fragment>',`
      outgoingLight*=1.-.66*smoothstep(.78,1.45,edgeDepth);
      #include <opaque_fragment>`);
  };
}

// 门齿仅从双唇间可见。右颊内侧只有一片随下颌移动的骨面。
function surface(parent,name,pos,colors,tri){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(tri);
  geo.computeVertexNormals();
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.59});
  const mesh=new T.Mesh(geo,material);
  mesh.name=name;
  parent.add(mesh);
}

function bone(jaw){
  const pos=[],colors=[],tri=[];
  for(let i=0;i<9;i++)for(let j=0;j<25;j++){
    const x=j*.68-8, u=3+x;
    const y=(i-4)*.73;
    const h=-5.45+.29*x+y+.34*sin(u*.85)+.17*cos(u*1.8);
    const depth=-5.25+.35*h-.012*x*x-.07*y*y+.085*cos(2.8*x+.9*y);
    const p=cheekPoint(u,h,depth).multiplyScalar(.001).sub(jaw.position);
    const stain=.36*sin(x*2+y)+.24*cos(5.61*y-x)+.15*sin(7*j+5*i);
    const rim=T.MathUtils.smoothstep(abs(x-.7)+stain*2.3,2.5,6)+T.MathUtils.smoothstep(abs(y+stain),1.45,3);
    const c=new T.Color(0x9b896a).lerp(new T.Color(0x512a20),Math.min(1,rim))
      .multiplyScalar(.37+.19*stain+.08*sin(x*3)+.1*cos(5*y+.3*x));
    pos.push(...p.toArray());
    colors.push(c.r,c.g,c.b);
    const a=i*25+j;
    if(i&&j)tri.push(a-25,a-26,a,a-26,a-1,a);
  }
  surface(jaw,'exposed-bone',pos,colors,tri);
}

function teeth(parent,lower){
  const pos=[],colors=[],tri=[];
  const side=lower?-1:1;
  const sq=t=>sign(t)*pow(abs(t),.62);
  const rings=[[0,.06,.22],[.04,.78,.85],[.16,.97,1],[.48,1,.85],[.81,.91,.61],[1,.58,.34]];
  for(const u of [-15,-9,-3,3,9,15]){
    for(let i=0;i<rings.length;i++)for(let j=0;j<20;j++){
      const a=PI*j/10,[f,r,light]=rings[i];
      const x=sq(cos(a)),z=sq(sin(a)),k=u+x*r*2.88;
      const y=(lower?5.7:7)*f+.04*(1-f)+.29*abs(x)**4+.25*sin(8*u)+.18*x*cos(u);
      const lip=side*(.34+y);
      const shade=light*(1-.5*abs(x)**6)*(.85+.12*cos(j+u));
      const p=vec(k,1385+lip+.003*k*k,66.8-.027*k*k+z*r*2.15+(lower?-2.7:0));
      const c=new T.Color(0x988565).multiplyScalar((.19+.09*sin(u))*shade*(1-.86*T.MathUtils.smoothstep(abs(k),3,16)));
      const n=pos.length/3,b=j?n-1:n+19;
      pos.push(...p.multiplyScalar(.001).sub(parent.position).toArray());
      colors.push(c.r,c.g,c.b);
      if(i)tri.push(n-20,b-20,n,b-20,b,n);
    }
  }
  surface(parent,lower?'lower-teeth':'upper-teeth',pos,colors,tri);
}

export function cheek(base,skin,grimace){
  cutCheek(skin,grimace);
  const jaw=new T.Group();
  jaw.name='mandible';
  jaw.position.set(0,1.419,-.005);
  // base 的局部矩阵是头骨逆绑定矩阵；牙列和皮肤共用原绑姿原点。
  const upper=new T.Group();
  upper.name='maxilla';
  base.add(upper,jaw);
  teeth(upper,false);
  teeth(jaw,true);
  bone(jaw);
  const enamel=[upper.children[0].material,jaw.children[0].material];
  return function update(open,grimace){
    jaw.rotation.x=.139*open;
    jaw.rotation.z=-.018*grimace*open;
    jaw.position.x=.0014*open*grimace;
    for(const mat of enamel)mat.color.setScalar(1+grimace*2.8);
  };
}
