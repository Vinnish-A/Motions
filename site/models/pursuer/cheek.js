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
function cutCheek(skin){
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
      const angle=Math.atan2(uv.y/11.6,uv.x/13.6);
      // 上缘收窄，靠下颌保留一小片卷边。口角方向始终留有连续皮肤。
      const r=.88+.145*sin(3*angle+.65)+.08*cos(7*angle)+.037*sin(13*angle-.6)+.025*cos(21*angle);
      const hole=vec(13.6*cos(angle)*r,11.6*sin(angle)*r-1.1,0);
      const fleck=.25*sin(11*angle)+.22*cos(23*angle);
      const line=[a];
      for(const [t,depth,scar] of [[.33,-.6,.17],[.65,-1.34,.38],[.85,-1.61,.59],
        [1,-.83+fleck,.82],[1.045,-1.75+fleck,.9],[1.07,-3.85,1.1],
        [1.02,-5.2,1.27],[.84,-8.9,1.43],[.41,-15,1.69]]){
        const u=uv.clone().lerp(hole,t);
        line.push(point(u.x,u.y,depth,scar));
      }
      loop.push(line);
    }
    a=b;
  }
  const center=point(0,0,-18,1.8);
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
    sh.vertexShader='attribute float erosion; varying float edgeDepth;\n'+sh.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nedgeDepth=erosion;');
    sh.fragmentShader='varying float edgeDepth;\n'+sh.fragmentShader.replace('diffuseColor.rgb=c;',`
      vec3 offset=p-vec3(-39.,1390.,60.);
      float cheekBruise=exp(-dot(offset,offset)/370.);
      float spot=n3(p*.38)*.33+n3(p*.12)*.46+n3(p*1.1)*.21;
      c*=1.-vec3(.86,.94,.91)*min(1.,cheekBruise*(.48+1.33*smoothstep(.39,.68,spot)));
      if(edgeDepth>0.){
        float raw=n3(p*.81)*.45+n3(p*.27)*.55;
        float band=edgeDepth+.68*(raw-.5);
        float thin=smoothstep(.02,.68,edgeDepth);
        vec3 dead=mix(vec3(.026,.008,.008),vec3(.14,.071,.034),smoothstep(.4,.74,raw));
        dead*=.48+.72*raw;
        c*=1.-thin*vec3(.28,.52,.45);
        c=mix(c,dead,smoothstep(.23,.81,band));
        c*=1.-.986*smoothstep(.75,1.41,edgeDepth);
        c*=1.-.68*smoothstep(.91,1.26,edgeDepth);
        relief+=thin*(raw-.6)*.0016;
      }
      diffuseColor.rgb=c;`).replace('#include <opaque_fragment>',`
      outgoingLight*=1.-.97*smoothstep(.74,1.32,edgeDepth);
      #include <opaque_fragment>`);
  };
}

// 一组固定在上颌，一组绕下颌转动。所有齿冠、牙槽骨和残龈各并入对应颌的一次绘制。
function teeth(parent,lower){
  const pos=[],colors=[],tri=[];
  function strip(count,layers,build,closed=false){
    const start=pos.length/3;
    for(let i=0;i<layers;i++)for(let j=0;j<count;j++){
      const [point,tint,strength]=build(i,j);
      const c=new T.Color(tint).multiplyScalar(strength);
      pos.push(...point.multiplyScalar(.001).sub(parent.position).toArray());
      colors.push(c.r,c.g,c.b);
      if(!i||(!j&&!closed))continue;
      const a=start+(i-1)*count+j,b=j?a-1:a+count-1;
      tri.push(a,b,a+count,b,b+count,a+count);
    }
  }
  const side=lower?-1:1;
  const sq=t=>sign(t)*pow(abs(t),.62);
  // 齿颈收细，两侧咬合面有浅沟。后牙顺着脸颊弯向口腔深处。
  function crown(n,u,width,height,front){
    const rings=[[0,.06,.22],[.04,.78,.85],[.16,.97,1],[.48,1,.85],[.81,.91,.61],[1,.58,.34]];
    strip(20,rings.length,(i,j)=>{
      const a=PI*j/10,[f,r,light]=rings[i];
      const x=sq(cos(a)),z=sq(sin(a)),k=u+x*r*width*.48;
      const notch=front?.04:.72*(1-abs(x))**2+.41*(1+sin(7*x+u));
      const chip=(!front && n==1 && !lower)?1.55*(.5+x*.5):0;
      const y=height*f+(notch+chip)*(1-f)+.29*abs(x)**4+.25*sin(8*u)+.18*x*cos(u);
      const lip=side*(.34+y);
      const shade=light*(1-.5*abs(x)**6)*(.85+.12*cos(j+n));
      if(front){
        const P=vec(k,1385+lip+.003*k*k,66.8-.027*k*k+z*r*2.15+(lower?-2.7:0));
        return [P,0x988565,(.19+.09*sin(u))*shade*(1-.86*T.MathUtils.smoothstep(abs(k),3,16))];
      }
      const depth=(lower?-7.93:-7.1)-.019*k*k+z*r*2.82+.24*lip+.35*sin(u);
      return [cheekPoint(k,lip,depth),lower?0xb7a07a:0xcab790,
        shade*(.51+.21*cos(1.2*u)+.18*sin(6*a+n))*(1-.95*T.MathUtils.smoothstep(abs(k),4,13))];
    },true);
  }
  const row=lower?[[-9,6.4,5.9],[-2.4,6.8,5.2],[5.2,8.1,5.8],[13.5,8,5.7]]:
    [[-10.7,6,6.1],[-4,7.2,6.9],[3.8,8,6.3],[12,8,6.1]];
  row.forEach(([u,w,h],i)=>crown(i,u,w,h,false));
  for(const x of [-15,-9,-3,3,9,15])crown(x,x,6,lower?5.7:7,true);
  // 骨面沿牙弓连续，靠近口角的残龈较厚，后面露出钝黄的骨脊。
  strip(40,9,(i,j)=>{
    const u=j*.8-15.6;
    const ridge=cos(.91*u);
    const h=side*(4.5+.94*i+.46*ridge+.23*sin(2.7*u));
    const d=(lower?-6.66:-5.42)+.31*h-.015*u*u-.21*ridge-.13*(i-2)**2;
    const bare=lower && i>1+.54*sin(.84*u) && u>-8+sin(i) && u<6+.9*cos(i);
    return [cheekPoint(u,h,d),bare?0xac966e:0x4c2320,(.59+.17*ridge+.13*sin(j*7+i*3))*(i===0?.41:1)];
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(tri);
  geo.computeVertexNormals();
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.59});
  const mesh=new T.Mesh(geo,material);
  mesh.name=lower?'lower-teeth':'upper-teeth';
  parent.add(mesh);
}

export function cheek(base,skin){
  cutCheek(skin);
  const jaw=new T.Group();
  jaw.name='mandible';
  jaw.position.set(0,1.419,-.005);
  // base 的局部矩阵是头骨逆绑定矩阵；牙列和皮肤共用原绑姿原点。
  const upper=new T.Group();
  upper.name='maxilla';
  base.add(upper,jaw);
  teeth(upper,false);
  teeth(jaw,true);
  return function update(open){jaw.rotation.x=.139*open;};
}
