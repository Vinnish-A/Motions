// 以外墙侧合页为原点。东西楼梯镜像，锁鼻、链条和松脱的锁片各有自己的支点。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// 方管的圆角只占几毫米。中段保持平面，边缘用相切的法线接上，迎着窗光能看到磨亮的棱。
function tubing(w,h,d){
  const g=new T.BoxGeometry(w,h,d,5,5,5);
  const {position:p,normal:n}=g.attributes;
  const r=Math.min(.0042,.15*Math.min(w,h,d));
  const dims=[w,h,d];
  const q=new T.Vector3(),axis=new T.Vector3();
  for(let i=0;i<p.count;i++){
    for(let k=0;k<3;k++){
      const v=p.getComponent(i,k),half=dims[k]*.5;
      q.setComponent(k,Math.sign(v)*(half-r));
      axis.setComponent(k,Math.sign(v)*Math.max(0,2.5*Math.abs(v)/half-.5));
    }
    axis.normalize();
    q.addScaledVector(axis,r);
    p.setXYZ(i,q.x,q.y,q.z);
    n.setXYZ(i,axis.x,axis.y,axis.z);
  }
  return g;
}

function ironFinish(pbr){
  const paint=new T.MeshStandardMaterial({map:pbr.greenMetalDiff,normalMap:pbr.greenMetalNor,
    normalScale:new T.Vector2(.76,.76),metalness:.24,roughness:.54});
  // 旧漆、锈皮与蹭亮的铁底在同一块材质里分别改变反射与粗糙度。
  paint.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{corrosion:{value:pbr.rust04Diff},scaleMap:{value:pbr.rust04Nor},
      pits:{value:pbr.rust04Rough},flaked:{value:pbr.rust04Metal}});
    shader.vertexShader='varying vec3 tubeNormal; varying vec3 tubePos;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\ntubeNormal=normal;tubePos=position;');
    shader.fragmentShader=`
      varying vec3 tubeNormal;
      varying vec3 tubePos;
      uniform sampler2D corrosion, scaleMap, pits, flaked;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 uvIron=vMapUv;
      vec2 grain=mat2(.86,.49,-.49,.86)*uvIron*1.3;
      vec3 raw=texture2D(corrosion,grain*.48).rgb;
      float fine=texture2D(pits,grain*2.7).r;
      float scale=texture2D(flaked,uvIron*1.68).r;
      float y=tubePos.y;
      float edge=1.-smoothstep(.80,.998,max(max(abs(tubeNormal.x),abs(tubeNormal.y)),abs(tubeNormal.z)));
      float seam=min(abs(y-.494),min(abs(y-1.06),abs(y-2.236)));
      float base=1.-smoothstep(.09,.67,y);
      float rust=raw.g+.08*(fine-.5)+.047*scale+.103*exp(-24.*seam)+.043*base;
      float peel=smoothstep(.194,.231,rust+.039*edge);
      float wear=edge*smoothstep(.23,.66,scale+.52*fine);
      float stain=texture2D(corrosion,uvIron*vec2(2.4,.27)).r;
      vec3 coat=diffuseColor.rgb*vec3(.54,.86,.99)*(.63+1.35*stain+.80*fine);
      vec3 iron=vec3(.089,.038,.015)*(.13+.53*fine+.8*scale+1.22*raw.r);
      float rim=smoothstep(.171,.194,rust)*(1.-peel);
      diffuseColor.rgb=mix(coat,iron,peel)*(1.-.62*rim);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.139,.148,.138)*(.52+fine),wear);
      diffuseColor.rgb*=.98-.53*exp(-64.*seam)-.3*base;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.34+.23*scale,.82,peel)-.14*wear;
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      metalnessFactor=mix(.13,.57,wear);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 chipped=texture2D(scaleMap,grain*.48).xyz*2.-1.;
      normal=normalize(normal+tbn*vec3(chipped.xy*(.19+peel*.63+rim*.46),0.));
    `);
  };
  return paint;
}

export function stairGrille(pbr,side,y){
  const group=(parent,x=0,h=0,z=0)=>{
    const node=new T.Group();
    node.position.set(x,h,z);
    parent?.add(node);
    return node;
  };
  const root=group(null,side*24.12,y);
  root.scale.x=side;
  const leaf=group(root), bolt=group(leaf,-1.245,1.186,-.077);
  const hasp=group(root,-1.552,1.186,-.078), chain=group(root);
  const enamel=ironFinish(pbr);
  const oxide=new T.MeshStandardMaterial({map:pbr.rust04Diff,normalMap:pbr.rust04Nor,
    roughnessMap:pbr.rust04Rough,color:0x84746b,metalness:.32});
  const steel=new T.MeshStandardMaterial({map:pbr.rust04Rough,normalMap:pbr.rust04Nor,normalScale:new T.Vector2(.26,.26),
    color:0x72726d,metalness:.61,roughness:.34});
  // 未刷漆的链环和锁闩也有氧化层，只有互相擦碰过的弧面留下钢色。
  steel.onBeforeCompile=shader=>{
    shader.uniforms.oxide={value:pbr.rust04Diff};
    shader.fragmentShader='uniform sampler2D oxide;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 stain=texture2D(oxide,vMapUv*1.7).rgb;
      float tarnish=1.-smoothstep(.067,.144,stain.g);
      diffuseColor.rgb=mix(diffuseColor.rgb,stain*vec3(.77,.60,.52),tarnish*.84);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor+=tarnish*.35;
    `);
  };
  // 同一刚体、同一金属合成一次绘制。按米铺纹理，焊管的窄面不拉伸整张图。
  const batches=new Map();
  function put(parent,mat,g,x,h,z,rz=0,rx=0,ry=0){
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,h,z);
    const {position:p,normal:n,uv}=g.attributes;
    for(let i=0;i<p.count;i++){
      const a=p.getX(i), b=p.getY(i), c=p.getZ(i);
      const face=Math.floor(i/72);
      const u=g.type==='BoxGeometry'?face===0:Math.abs(n.getX(i))>.7;
      const v=g.type==='BoxGeometry'?face===1:Math.abs(n.getY(i))>.7;
      uv.setXY(i,.31+.95*(u?c+.37*x:a),.17+.95*(v?c+.39*h:b));
    }
    if(!batches.has(parent))batches.set(parent,new Map());
    const parts=batches.get(parent);
    if(!parts.has(mat))parts.set(mat,[]);
    parts.get(mat).push(g);
  }
  const box=(parent,mat,x,h,z,w,l,d,rot=0)=>put(parent,mat,tubing(w,l,d),x,h,z,rot);
  const pin=(parent,x,h,z,r)=>put(parent,steel,new T.CylinderGeometry(r,r,.018,6),x,h,z,0,Math.PI/2);
  // 膨胀螺丝、立柱、门楣和铰链。
  for(const x of [-1.56,.025]){
    box(root,enamel,x,1.48,0,.085,2.96,.095);
    for(const h of [.15,1.12,2.21,2.81]){
      box(root,oxide,x,h,0,.102,.13,.112);
      pin(root,x,h,-.059,.019);
    }
  }
  box(root,enamel,-.76,2.33,0,1.58,.086,.115);
  for(let i=1;i<13;i++)box(root,oxide,-1.56+i*.124,2.67,0,.022,.59,.024);
  for(const h of [.24,1.14,2.06]){
    put(root,oxide,new T.CylinderGeometry(.033,.033,.2,12),0,h,0);
    box(leaf,oxide,-.096,h,-.037,.155,.055,.018);
    pin(leaf,-.114,h,-.053,.014);
  }
  for(const x of [-1.462,-.055])box(leaf,enamel,x,1.16,0,.07,2.22,.066);
  for(const h of [.083,.494,1.06,2.236])box(leaf,enamel,-.757,h,0,1.371,.067,.058);
  box(leaf,oxide,-.758,.29,0,1.342,.36,.018);
  for(const h of [.12,.457,1.018,2.196])
    box(leaf,steel,-.757,h,-.02,1.34,.012,.014);
  for(let i=0;i<6;i++)box(leaf,enamel,-1.343+i*.234,.288,-.014,.19,.293,.021);
  const bars=[];
  // 指节在栏杆背面。手部相机单独清深度，只补当前握住的这一根。
  const cover=new T.Mesh(new T.BoxGeometry(.033,1.12,.033),new T.MeshBasicMaterial({colorWrite:false}));
  cover.renderOrder=-10;
  cover.matrixAutoUpdate=cover.visible=false;
  for(let i=1;i<=10;i++){
    const x=-1.462+.128*i;
    const bend=i===2?.033:i===8?-.023:0;
    bars.push(group(leaf,x+bend*.54,1.42,0));
    box(leaf,enamel,x,.775,0,.034,.545,.034);
    for(const s of [-1,1]){
      box(leaf,enamel,x+bend*.5,1.65+.292*s,0,.033,.594,.033,s*bend/.584);
      for(const h of [.536,1.096,2.196]){
        put(leaf,oxide,new T.SphereGeometry(.015,9,5).scale(1,.52,.68),x+.009*s,h,-.016,.24*Math.sin(i+h));
        put(leaf,steel,new T.SphereGeometry(.008,7,4).scale(1,.48,.57),x+.007*s,h+.002,-.023,.28*s);
      }
    }
    if(i%2)for(const s of [-1,1]){
      box(leaf,enamel,x+.064,1.95+s*.113,-.015,.017,.257,.023,s*.51);
      box(leaf,enamel,x+.064,1.95+s*.113,-.015,.017,.257,.023,-s*.51);
      pin(leaf,x+.064,1.95+s*.113,-.029,.012);
    }
  }
  // 门闩滑槽、锁鼻和锁板。螺帽压着垫圈，锁闩从两个压弯的钢箍里穿出。
  box(leaf,oxide,-1.247,1.185,-.038,.44,.224,.021);
  box(leaf,enamel,-1.242,1.182,-.054,.366,.167,.016);
  for(const x of [-1.433,-1.052])for(const h of [1.101,1.265]){
    put(leaf,oxide,new T.CylinderGeometry(.021,.021,.014,16),x,h,-.057,0,Math.PI/2);
    pin(leaf,x,h,-.069,.013);
  }
  for(const x of [-1.364,-1.134]){
    box(leaf,oxide,x,1.186,-.092,.051,.125,.028);
    for(const s of [-1,1]){
      box(leaf,steel,x,1.186+s*.05,-.072,.052,.024,.036);
      pin(leaf,x,1.186+s*.05,-.112,.009);
    }
  }
  box(bolt,steel,-.05,0,0,.55,.043,.03);
  put(bolt,steel,new T.CylinderGeometry(.014,.017,.087,16),.028,0,-.039,0,Math.PI/2);
  put(bolt,oxide,new T.SphereGeometry(.026,18,12),.028,0,-.086);
  box(hasp,oxide,0,0,0,.092,.16,.072);
  for(const s of [-1,1])pin(hasp,0,.057*s,-.038,.015);

  // 锁链从固定端穿到门扇吊耳，再垂下七环。每环独立转动，左右交替咬合。
  const strap=group(leaf,-.913,1.202,-.061);
  box(strap,oxide,0,0,0,.094,.138,.036);
  for(const h of [-.046,.046])pin(strap,0,h,-.025,.012);
  const ring=new T.TorusGeometry(.031,.009,10,24);
  put(strap,steel,ring.clone(),0,0,-.035,0,0,Math.PI/2);
  put(hasp,steel,ring,0,0,-.052,0,0,Math.PI/2);
  const loop=new T.TorusGeometry(.024,.007,10,24);
  const pos=loop.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i);
    pos.setX(i,x+.009*Math.sign(x));
  }
  const links=new T.InstancedMesh(loop,steel,20);
  links.frustumCulled=false;
  links.name='grille-chain';
  chain.add(links);
  const lock=group(chain);
  const brass=new T.MeshStandardMaterial({map:pbr.rust04Rough,normalMap:pbr.rust04Nor,normalScale:new T.Vector2(.29,.29),
    metalness:.48,roughness:.39,color:0x957442});
  brass.onBeforeCompile=shader=>{
    shader.uniforms.oxide={value:pbr.rust04Diff};
    shader.fragmentShader='uniform sampler2D oxide;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 dirt=texture2D(oxide,3.17*vMapUv).rgb;
      diffuseColor.rgb*=.55+.46*smoothstep(.06,.14,dirt.r);
    `);
  };
  put(lock,steel,new T.TorusGeometry(.038,.009,10,22,Math.PI),0,-.036,0);
  for(const x of [-.038,.038])
    put(lock,steel,new T.CylinderGeometry(.009,.009,.054,12),x,-.063,0);
  box(lock,brass,0,-.131,0,.122,.098,.056);
  for(const h of [-.174,-.092])box(lock,oxide,0,h,0,.125,.009,.06);
  for(const x of [-.047,.047])for(const h of [-.152,-.11])pin(lock,x,h,-.022,.004);
  box(lock,steel,0,-.133,-.03,.043,.051,.009);
  const hole=new T.MeshStandardMaterial({color:0x100d0b,roughness:1});
  put(lock,hole,new T.CylinderGeometry(.009,.009,.004,14),0,-.128,-.035,0,Math.PI/2);
  box(lock,hole,0,-.14,-.036,.009,.017,.003);
  for(const [body,mats] of batches)for(const [mat,list] of mats){
    const mesh=new T.Mesh(mergeGeometries(list),mat);
    mesh.receiveShadow=true;
    body.add(mesh);
  }
  return {root,leaf,bolt,hasp,chain,links,lock,strap,bars,cover};
}
