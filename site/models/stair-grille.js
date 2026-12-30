// 以外墙侧合页为原点。东西楼梯镜像，锁鼻、链条和松脱的锁片各有自己的支点。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export function stairGrille(pbr,side,y){
  const group=(parent,x=0,h=0,z=0)=>{
    const node=new T.Group();
    node.position.set(x,h,z);
    parent?.add(node);
    return node;
  };
  const root=group(null,side*24.12,y);
  root.scale.x=side;
  const leaf=group(root), bolt=group(leaf,-1.38,1.11,-.055);
  const hasp=group(root,-1.53,1.1,-.066), chain=group(hasp);
  const enamel=new T.MeshStandardMaterial({map:pbr.greenMetalDiff,normalMap:pbr.greenMetalNor,
    roughnessMap:pbr.greenMetalRough,metalness:.32,color:0x80bcaa});
  const oxide=new T.MeshStandardMaterial({map:pbr.rust04Diff,normalMap:pbr.rust04Nor,
    roughnessMap:pbr.rust04Rough,metalness:.42});
  // 搭接处积水，旧漆沿焊缝剥落。锈斑跟随管材的局部坐标，不随门扇转动游走。
  enamel.onBeforeCompile=shader=>{
    shader.uniforms.corrosion={value:pbr.rust04Diff};
    shader.fragmentShader='uniform sampler2D corrosion;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 iron=texture2D(corrosion,vMapUv*.83).rgb;
      float y=(vMapUv.y-.17)/.95;
      float seam=min(abs(y-.494),min(abs(y-1.06),abs(y-2.236)));
      float chips=iron.r+.048*exp(-14.*seam)+.03*texture2D(corrosion,vMapUv*5.1).r;
      diffuseColor.rgb=mix(diffuseColor.rgb,iron*vec3(.43,.34,.29),smoothstep(.182,.207,chips));
    `);
  };
  const steel=new T.MeshStandardMaterial({map:pbr.rustFineDiff,normalMap:pbr.rustFineNor,
    color:0xd5c7b6,metalness:.44,roughness:.55});
  // 同一刚体、同一金属合成一次绘制。按米铺纹理，焊管的窄面不拉伸整张图。
  const batches=new Map();
  function put(parent,mat,g,x,h,z,rz=0,rx=0,ry=0){
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,h,z);
    const {position:p,normal:n,uv}=g.attributes;
    for(let i=0;i<p.count;i++){
      const a=p.getX(i), b=p.getY(i), c=p.getZ(i);
      uv.setXY(i, .31+.95*(Math.abs(n.getX(i))>.7?c:a), .17+.95*(Math.abs(n.getY(i))>.7?c:b));
    }
    if(!batches.has(parent))batches.set(parent,new Map());
    const parts=batches.get(parent);
    if(!parts.has(mat))parts.set(mat,[]);
    parts.get(mat).push(g);
  }
  const box=(parent,mat,x,h,z,w,l,d,rot=0)=>put(parent,mat,new T.BoxGeometry(w,l,d),x,h,z,rot);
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
        put(leaf,oxide,new T.SphereGeometry(.018,7,4).scale(1,.48,1),x+.009*s,h,.008*s,.12*i);
      }
    }
    if(i%2)for(const s of [-1,1]){
      box(leaf,enamel,x+.064,1.95+s*.113,-.015,.017,.257,.023,s*.51);
      box(leaf,enamel,x+.064,1.95+s*.113,-.015,.017,.257,.023,-s*.51);
      pin(leaf,x+.064,1.95+s*.113,-.029,.012);
    }
  }
  box(leaf,oxide,-1.368,1.105,0,.21,.292,.085);
  for(const h of [.991,1.219])for(const x of [-1.446,-1.294])pin(leaf,x,h,-.046,.012);
  box(bolt,steel,-.075,0,0,.25,.051,.028);
  box(bolt,oxide,.024,0,-.026,.038,.074,.046);
  box(hasp,oxide,.032,0,0,.083,.117,.041);
  pin(hasp,.039,.033,-.028,.014);
  // 两端穿过门柱和锁板的粗链，交错的椭圆环及自由垂下的一截。
  function link(parent,x,h,z,angle,i){
    const g=new T.TorusGeometry(.023,.0058,7,16).scale(1.52,.88,1);
    put(parent,i%3?steel:oxide,g,x,h,z,angle,i%2?1.14:.18);
  }
  for(let i=0;i<10;i++)link(chain,-.049+i*.048,.016-.068*Math.sin(i*.32),-.05, -.42*Math.cos(i*.32),i);
  for(let i=0;i<8;i++)link(chain,.302+.012*Math.sin(i),-.081-.047*i,-.057,Math.PI/2,i);
  put(chain,steel,new T.TorusGeometry(.036,.008,8,16),.19,-.076,-.08);
  box(chain,oxide,.19,-.137,-.08,.098,.087,.048,.15);
  pin(chain,.19,-.143,-.109,.012);
  for(const [body,mats] of batches)for(const [mat,list] of mats){
    const mesh=new T.Mesh(mergeGeometries(list),mat);
    mesh.receiveShadow=true;
    body.add(mesh);
  }
  return {root,leaf,bolt,hasp,chain,bars,cover};
}
