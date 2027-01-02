// 滚木的固定机位。长宽均按米，室内唯一的家具是一把榉木靠背椅。
import {rollingLog} from './gunmu-log.js';

export const vacant = true;

export async function setup({THREE:T,scene,camera,renderer}) {
  const loader=new T.TextureLoader();
  const V=(x,y,z)=>new T.Vector3(x,y,z);
  const group=new T.Group();
  group.name='gunmu-chair';
  group.rotation.y=-.31;
  scene.add(group);
  const mat=opts=>new T.MeshStandardMaterial(opts);
  async function surface(key,u,v,scale){
    const [map,normalMap,roughnessMap]=await Promise.all(['diff','nor','rough'].map(k=>
      loader.loadAsync('/img/games/pbr/'+key+'_'+k+'.jpg')));
    map.colorSpace=T.SRGBColorSpace;
    for(const tex of [map,normalMap,roughnessMap]){
      tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.repeat.set(u,v);
      tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    }
    return {map,normalMap,roughnessMap,normalScale:new T.Vector2(scale,scale)};
  }
  const [timber,boards,plaster]=await Promise.all([
    surface('wood_table_worn',.54,1.25,.24),
    surface('old_wood_floor',1.95,1.57,.78),
    surface('painted_plaster_wall',1.8,1.15,.51),
  ]);
  const varnish=mat({...timber,color:0xffbd80,roughness:.65});
  const dark=mat({...timber,color:0xbb7855,roughness:.78});
  const edge=mat({...timber,color:0xffd398,roughness:.51});
  const plug=mat({color:0x452713,roughness:.66});
  function mesh(parent,geo,material,x=0,y=0,z=0){
    const o=new T.Mesh(geo,material);
    o.position.set(x,y,z);
    o.receiveShadow=true;
    o.castShadow=parent===group;
    parent.add(o);
    return o;
  }
  function block(parent,m,w,h,d,x,y,z){
    return mesh(parent,new T.BoxGeometry(w,h,d),m,x,y,z);
  }
  // 车木件沿两孔连线装配，截面保留脚垫、束腰和榫肩。
  const leg=[[0,.016],[.009,.019],[.036,.02],[.06,.018],[.1,.015],[.37,.018],[.42,.022],[.46,.021],[.49,.018],[.52,.017],[.69,.024],[.74,.019],[.78,.018],[.8,.023],[.845,.023],[.87,.021],[1,.023]];
  const spindle=[[0,.009],[.07,.01],[.14,.013],[.18,.012],[.21,.009],[.45,.007],[.75,.009],[.78,.011],[.815,.011],[.85,.008],[1,.009]];
  const brace=[[0,.01],[.11,.011],[.4,.014],[.6,.014],[.89,.011],[1,.01]];
  function turned(a,b,profile,m=varnish) {
    const axis=b.clone().sub(a);
    const h=axis.length();
    const points=[[0,0],...profile,[1,0]].map(([t,r])=>new T.Vector2(r,t*h));
    const part=mesh(group,new T.LatheGeometry(points,24),m);
    part.position.copy(a);
    part.quaternion.setFromUnitVectors(V(0,1,0),axis.normalize());
    return part;
  }
  const feet=[];
  for(const side of [-1,1]){
    for(const front of [-1,1]){
      const foot=V(side*(front<0?.192:.205),0,front*(front<0?.217:.208));
      feet.push(foot);
      turned(foot,V(side*.173,.438,front*.164),leg);
    }
    turned(V(side*.193,.145,-.198),V(side*.193,.145,.195),brace,dark);
    turned(V(side*.181,.272,-.186),V(side*.181,.272,.18),brace);
    const rail=block(group,dark,.032,.072,.334,side*.174,.39,0);
    rail.rotation.z=side*.015;
    // 椅背两侧的后柱上端略向后仰，穿过座板。
    turned(V(side*.173,.411,-.163),V(side*.208,.903,-.237),
      [[0,.022],[.12,.022],[.17,.024],[.205,.023],[.24,.018],[.47,.016],[.68,.021],[.72,.02],[.76,.017],[.82,.021],[1,.02]]);
  }
  for(const front of [-1,1]){
    turned(V(-.19,.185,front*.19),V(.19,.185,front*.19),brace);
    block(group,dark,.342,.071,.031,0,.391,front*.163);
    for(const x of [-.141,.141]){
      const pin=mesh(group,new T.CylinderGeometry(.0045,.0045,.004,12),plug,x,.391,front*.179);
      pin.rotation.x=Math.PI/2;
    }
  }

  // 圆角座板外缘倒圆，后缘收窄，贴合后柱。
  const outline=new T.Shape();
  outline.moveTo(-.178,-.213);
  outline.quadraticCurveTo(-.23,-.213,-.23,-.16);
  outline.lineTo(-.21,.152);
  outline.quadraticCurveTo(-.208,.215,-.15,.22);
  outline.quadraticCurveTo(0,.235,.15,.22);
  outline.quadraticCurveTo(.208,.215,.21,.152);
  outline.lineTo(.23,-.16);
  outline.quadraticCurveTo(.23,-.213,.178,-.213);
  outline.closePath();
  const seatGeo=new T.ExtrudeGeometry(outline,{depth:.031,bevelSize:.007,bevelThickness:.006,bevelSegments:4,curveSegments:12});
  seatGeo.rotateX(-Math.PI/2);
  mesh(group,seatGeo,varnish,0,.422,0);
  // 上横档沿背弧弯曲，中央微拱。两侧固定钉埋在前面。
  function arch(w,h,depth,y,z,m,bevel) {
    const g=new T.BoxGeometry(w,h,depth,42,8,4);
    const p=g.attributes.position;
    const half=V(w/2-bevel,h/2-bevel,depth/2-bevel);
    for(let i=0;i<p.count;i++){
      const a=V(p.getX(i),p.getY(i),p.getZ(i));
      const core=a.clone().clamp(half.clone().negate(),half);
      const b=core.add(a.clone().sub(core).setLength(bevel));
      const k=(b.x/(w/2))**2;
      p.setXYZ(i,b.x,b.y-.033*k*(h/.08),b.z+.036*k);
    }
    g.computeVertexNormals();
    mesh(group,g,m,0,y,z);
  }
  arch(.462,.079,.043,.896,-.259,edge,.009);
  arch(.384,.032,.032,.532,-.195,dark,.004);
  for(let i=-2;i<=2;i++){
    const x=.063*i;
    turned(V(x,.534,-.194+.003*i*i),V(x*1.15,.865-.004*i*i,-.258+.0035*i*i),spindle);
  }
  for(const x of [-.205,.205]){
    const peg=mesh(group,new T.CylinderGeometry(.006,.006,.003,16),plug,x,.875,-.209);
    peg.rotation.x=Math.PI/2;
  }

  // 灰绿色粉墙和旧木地板，柔和的接触影只压暗墙脚和椅脚。
  const floor=mat({...boards,color:0xc2b5a2,roughness:.89});
  const wall=mat({...plaster,color:0x849695,roughness:.97});
  const skirting=mat({...timber,color:0x867968,roughness:.93});
  const back=-1.32, width=4.7;
  const ground=mesh(scene,new T.PlaneGeometry(width,4.5),floor,0,0,back+2.25);
  ground.rotation.x=-Math.PI/2;
  for (const side of [0,-1,1]){
    const shell=new T.Group();
    scene.add(shell);
    shell.position.set(side*width/2,0,side?back+2.25:back);
    shell.rotation.y=-side*Math.PI/2;
    const len=side?4.5:width;
    const g=new T.PlaneGeometry(len,2.94,100,72);
    const col=[];
    for(let i=0;i<g.attributes.position.count;i++){
      const y=g.attributes.position.getY(i)+1.47;
      const x=Math.abs(g.attributes.position.getX(i));
      const ao=(1-.58*Math.exp(-y*7))*(1-.5*Math.exp((x-len/2)*5));
      col.push(ao,ao,ao);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(col,3));
    wall.vertexColors=true;
    mesh(shell,g,wall,0,1.47,0);
    block(shell,skirting,len,.091,.022,0,.046,.011);
    block(shell,dark,len,.008,.027,0,.09,.0135);
    block(shell,skirting,len,.015,.034,0,.009,.017);
  }
  function texture(draw){
    const c=document.createElement('canvas');
    c.width=c.height=512;
    draw(c.getContext('2d'));
    return new T.CanvasTexture(c);
  }
  const shade=texture(c=>{
    const g=c.createRadialGradient(256,256,0,256,256,256);
    g.addColorStop(0,'#000');g.addColorStop(.45,'#0006');g.addColorStop(1,'#0000');
    c.fillStyle=g;c.fillRect(0,0,512,512);
  });
  function contact(x,z,w,h,a){
    const o=mesh(group,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:shade,transparent:true,opacity:a,depthWrite:false}),x,.001,z);
    o.castShadow=false;o.rotation.x=-Math.PI/2;
  }
  contact(0,0,.97,.77,.57);
  for(const f of feet){
    contact(f.x,f.z,.19,.15,.59);
    contact(f.x,f.z,.072,.062,.9);
  }
  // 画外高窗的窗棂投在椅面、地板和背墙上。灯光和阴影共用投影。
  const pane=texture(c=>{
    c.fillStyle='#050505';c.fillRect(0,0,512,512);
    c.filter='blur(5px)';
    c.fillStyle='#fff';
    for (const x of [84,261]) for(const y of [58,261]) c.fillRect(x,y,167,193);
  });
  const beam=new T.SpotLight(0xd1edff,64,9,.48,.4,1.65);
  beam.map=pane;
  beam.position.set(-2.97,2.06,1.16);
  beam.target.position.set(.11,.35,-.13);
  beam.castShadow=true;
  beam.shadow.mapSize.set(2048,2048);
  beam.shadow.normalBias=.0012;
  beam.shadow.bias=-.00012;
  beam.shadow.camera.near=.12;
  beam.shadow.camera.far=9;
  beam.shadow.autoUpdate=false;
  beam.shadow.needsUpdate=true;
  const sky=new T.HemisphereLight(0xbcd7e1,0x695348,.49);
  scene.add(beam,beam.target,sky);
  const rim=new T.PointLight(0xffad69,1.25,3.5,2);
  rim.position.set(1.5,1.73,-.69);
  scene.add(rim);
  camera.fov=32;
  camera.position.set(.14,1.23,3.295);
  camera.lookAt(0,.259,0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const roll=await rollingLog(T,scene,shade);
  const sunset=new T.Color(0xffd29b),dusk=new T.Color(0xffad99),moon=new T.Color(0xd1edff);
  return {weather({dark,rain}){
    // 只改变高窗入光。固定机位下，空椅和滚木接地点始终留在同一个地方。
    if(dark<.5)beam.color.copy(sunset).lerp(dusk,dark*2);
    else beam.color.copy(dusk).lerp(moon,dark*2-1);
    beam.intensity=(64+60*(1-dark))*(1+.22*(1-rain));
    sky.color.setHex(0xf9ddbd).lerp(moon,dark);
    sky.intensity=.49+1.05*(1-dark);
    rim.intensity=.68+.57*dark;
  },render(time){
    if (roll(time)) beam.shadow.needsUpdate=true;
    const shadows=renderer.shadowMap.enabled;
    renderer.shadowMap.enabled=true;
    renderer.render(scene,camera);
    renderer.shadowMap.enabled=shadows;
  }};
}
