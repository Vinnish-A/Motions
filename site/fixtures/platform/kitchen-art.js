import * as T from 'three';

const tau=Math.PI*2;
function paint(width,height,draw) {
  const cv=document.createElement('canvas');
  cv.width=width; cv.height=height;
  draw(cv.getContext('2d'));
  const map=new T.CanvasTexture(cv);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

function noise(seed) {
  return () => (seed=seed*16807%2147483647)/2147483647;
}

// 窗户和吊柜下的工作灯分别在釉面和拉丝金属上留下宽高光和窄光带。
function reflection() {
  const image=paint(512,256,c=>{
    const grad=c.createLinearGradient(0,0,0,256);
    ['#cbdbec','#647788','#51352c','#ae7753'].forEach((col,i)=>grad.addColorStop(i/3,col));
    c.fillStyle=grad; c.fillRect(0,0,512,256);
    c.fillStyle='#fffce3';
    for (const x of [16,472]) for (const y of [48,88]) c.fillRect(x,y,30,37);
    c.fillRect(111,76,150,6);
    c.fillStyle='#0f0c11';
    c.fillRect(270,60,64,88);
    c.fillStyle='#ffe5be';
    c.fillRect(359,79,28,37);
  });
  image.mapping=T.EquirectangularReflectionMapping;
  return image;
}

export async function kitchenWood() {
  const loader=new T.TextureLoader();
  const [map,normalMap,roughnessMap]=await Promise.all(['diff','nor','rough'].map(
    type=>loader.loadAsync('/img/games/pbr/wood_table_worn_'+type+'.jpg')));
  map.colorSpace=T.SRGBColorSpace;
  return function wood(tint,repeatX=1,repeatY=1,offset=0) {
    const texture=t=>{
      const x=t.clone();
      x.wrapS=x.wrapT=T.RepeatWrapping;
      x.repeat.set(repeatX,repeatY);
      x.offset.x=offset;
      x.anisotropy=4;
      return x;
    };
    return new T.MeshStandardMaterial({map:texture(map),normalMap:texture(normalMap),
      normalScale:new T.Vector2(.46,.46),roughnessMap:texture(roughnessMap),roughness:.88,
      color:new T.Color(...tint)});
  };
}

export function lighting(scene,renderer,camera,rig) {
  scene.environment=reflection();
  scene.environmentIntensity=.32;
  const sun=new T.DirectionalLight(0xffedcd,1.78);
  sun.target.position.set(0,1.11,.18);
  sun.position.set(1.83,3.24,-.60);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-1.13,right:1.13,top:1.18,bottom:-1.18,near:.12,far:4.8});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.0013;
  sun.shadow.bias=-.00019;
  sun.shadow.radius=2;
  scene.add(sun,sun.target);
  const warm=new T.PointLight(0xffca81,.35,1.18,1.7);
  warm.position.set(-.566,1.59,-.31);
  const fill=new T.DirectionalLight(0xfff5ef,.41);
  fill.position.set(-.51,.36,.82);
  const ambient=new T.HemisphereLight(0xf0f6ff,0xdaa18a,.83);
  scene.add(ambient,warm,fill);
  const evening=new T.Color(0xc3c1ec),moon=new T.Color(0x8cb1eb);
  const ceiling=new T.Color(0xffdfb9),bounce=new T.Color(0x986f65);
  scene.updateMatrixWorld(true);
  const pos=new T.Vector3(),scale=new T.Vector3();
  scene.traverse(o=>{
    if (!o.isMesh || o===rig.deskMask || o.material?.transparent || o.material?.isMeshBasicMaterial) return;
    o.receiveShadow=!o.isSkinnedMesh;
    o.getWorldPosition(pos);
    o.getWorldScale(scale);
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    o.castShadow=pos.z>-.09 && scale.length()*o.geometry.boundingSphere.radius>.023;
  });
  return {
    // 天黑后只留灶台和吊柜下的工作灯，锅与案板近景也共用这组光。
    weather(dark){
      const daylight=(1-dark)**2;
      sun.intensity=.12+1.4*daylight;
      sun.color.setHex(0xffd6a4).lerp(moon,dark);
      ambient.intensity=.44+.39*daylight;
      ambient.color.setHex(0xf0f6ff).lerp(evening,dark);
      ambient.groundColor.setHex(0xdaa18a).lerp(bounce,dark);
      warm.intensity=.35+.24*dark;
      fill.color.setHex(0xfff5ef).lerp(ceiling,dark);
      fill.position.y=.36+.62*dark;
      fill.intensity=.41+.64*dark;
      scene.environmentIntensity=.12+.20*daylight;
    },
    render(){
      const enabled=renderer.shadowMap.enabled;
      renderer.shadowMap.enabled=true;
      renderer.render(scene,camera);
      renderer.shadowMap.enabled=enabled;
    }
  };
}

function curve(group,mat,coords,width) {
  const route=new T.CatmullRomCurve3(coords.map(a=>new T.Vector3(...a)));
  group.add(new T.Mesh(new T.TubeGeometry(route,30,width,8,false),mat));
}

// 以一条经线和每层的抽褶深度构造布面，褶子从帽箍向帽顶收拢。
function sewn(parent,material,sections,count,amount) {
  const geo=new T.LatheGeometry(sections.map(([r,y])=>new T.Vector2(r,y)),144);
  const p=geo.attributes.position;
  for (let i=0;i<p.count;i++) {
    const [r,y,depth]=sections[i%sections.length];
    const angle=tau*Math.floor(i/sections.length)/144;
    const phase=count*angle+.49*Math.sin(angle*4+y*16)+.29*Math.cos(18*y);
    const fold=(.61*Math.sin(phase)-.23*Math.cos(phase*2)+.19*Math.sin(angle*5))*amount;
    const radius=r+depth*fold;
    p.setXYZ(i,radius*Math.sin(angle),y+.0027*depth*Math.sin(angle*4+.35*y),radius*Math.cos(angle));
  }
  geo.computeVertexNormals();
  const cloth=new T.Mesh(geo,material);
  parent.add(cloth);
  return cloth;
}
export function tailor(hat,coat,ivory,red) {
  const thread=paint(256,256,c=>{
    c.fillStyle='#fff'; c.fillRect(0,0,256,256);
    c.fillStyle='#49261117';
    for (let i=0;i<256;i+=3) {
      c.fillRect(0,i,256,1);
      c.fillRect(i,0,1,256);
    }
  });
  thread.wrapS=thread.wrapT=T.RepeatWrapping;
  thread.repeat.set(6,2);
  ivory.map=thread;
  ivory.bumpMap=thread;
  ivory.bumpScale=.00036;
  const sand=new T.MeshStandardMaterial({color:0xe7c89f,roughness:.96});
  sewn(hat,ivory,[[.123,.007,0],[.132,.026,0],[.145,.038,.58],[.156,.069,1],[.157,.09,.94],
    [.15,.106,.72],[.135,.118,.36],[.098,.127,.16],[.052,.13,.04],[0,.133,0]],28,.011);
  for (const y of [-.012,.024]) {
    const seam=new T.Mesh(new T.TorusGeometry(y<0?.129:.136,.0013,8,96),sand);
    seam.rotation.x=Math.PI/2; seam.position.y=y;
    hat.add(seam);
  }
  const panel=sewn(coat,ivory,[[.153,-.181,.4],[.163,-.17,.82],[.162,-.11,.62],[.158,-.055,.34],
    [.152,.01,.19],[.143,.058,.28],[.122,.092,.55],[.084,.120,.79],[.045,.135,.1]],13,.005);
  panel.position.z=-.006;
  panel.scale.z=1.04;
  const front=panel.geometry.attributes.position;
  for (let i=0;i<front.count;i++) {
    const x=Math.abs(front.getX(i)),y=front.getY(i),z=front.getZ(i);
    if(z>0 && x>.058) front.setZ(i,z*(1-.075*T.MathUtils.smoothstep(x,.058,.102)*T.MathUtils.smoothstep(y,-.004,.055)));
  }
  panel.geometry.computeVertexNormals();
  curve(coat,sand,[[.062,-.14,.153],[.061,-.05,.146],[.059,.026,.139],[.058,.074,.114],[.009,.111,.101]],.0013);
  for (const sign of [-1,1]) {
    curve(coat,red,[[.072*sign,.132,.001],[.062*sign,.131,.062],[.041*sign,.122,.093],[0,.104,.125]],.017);
    curve(coat,red,[[.065*sign,.119,.024],[.052*sign,.12,.064],[.032*sign,.109,.109],[0,.105,.125]],.012);
    const flap=new T.Shape();
    flap.moveTo(0,0); flap.lineTo(.036,-.039); flap.lineTo(.031,-.066); flap.lineTo(.008,-.050); flap.closePath();
    const fold=new T.Mesh(new T.ExtrudeGeometry(flap,{depth:.004,bevelThickness:.002,bevelSize:.002,bevelSegments:3}),red);
    fold.position.set(0,.106,.129);
    fold.rotation.x=-.47;
    fold.scale.x=sign;
    coat.add(fold);
  }
}

// 胡萝卜横截面有偏心髓部、放射状维管束和断开的纤维圈。
export function carrotSurface() {
  const rand=noise(327);
  const flesh=paint(256,256,c=>{
    c.translate(128,128);
    const g=c.createRadialGradient(-6,4,0,0,0,128);
    ['#f88e2c','#fda33e','#ffcf6a','#f28422','#fc9e2f','#df5b0c'].forEach((col,i)=>g.addColorStop([0,.31,.359,.43,.91,1][i],col));
    c.fillStyle=g; c.fillRect(-128,-128,256,256);
    for (let i=0;i<1500;i++) {
      c.rotate(2.4);
      c.fillStyle=i%3?'#fff59c47':'#b3431231';
      c.fillRect(8*rand(),19+105*rand(),.4+2.6*rand(),.2+16*rand());
    }
    for(let i=0;i<25;i++){
      const a=rand()*tau;
      c.beginPath(); c.arc(-4,2,25+rand()*86,a,a+rand()*.7);
      c.strokeStyle='#ffe6ae44'; c.stroke();
    }
  });
  const skin=paint(256,256,c=>{
    c.fillStyle='#e56611';c.fillRect(0,0,256,256);
    for (let i=0;i<2900;i++){
      c.fillStyle=i%3?'#ba37132a':'#ffd47845';
      c.fillRect(256*rand(),256*rand(),2+rand()**6*31,rand()*2.5);
    }
  });
  const disc=new T.CylinderGeometry(.021,.021,1,48);
  const p=disc.attributes.position;
  for(let i=0;i<p.count;i++) {
    const a=Math.atan2(p.getZ(i),p.getX(i));
    const r=.98+.027*Math.sin(4*a)+.017*Math.sin(9*a+.72);
    p.setXYZ(i,p.getX(i)*r,p.getY(i),p.getZ(i)*r);
  }
  disc.rotateX(Math.PI*.5);
  return {disc,carrotSkin:new T.MeshStandardMaterial({map:skin,bumpMap:skin,bumpScale:.0005,roughness:.49}),
    orange:new T.MeshStandardMaterial({map:flesh,bumpMap:flesh,bumpScale:.00021,roughness:.38})};
}

export function leafGeometry() {
  const geo=new T.PlaneGeometry(2,2,8,12);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i),w=Math.max(.003,1-x*x)**.72;
    p.setXYZ(i,x,.32*(1-x*x)+.09*Math.abs(y)*w+.064*Math.sin(x*6)*y,y*w*(1+.035*Math.cos(14*x)));
  }
  geo.computeVertexNormals();
  return geo;
}

export function tomatoSoup(broth) {
  const rand=noise(239);
  const texture=paint(768,768,c=>{
    c.translate(384,384);
    const base=c.createRadialGradient(-70,-126,0,0,0,384);
    base.addColorStop(0,'#ff7830');base.addColorStop(.6,'#d9380c');base.addColorStop(.94,'#e44408');base.addColorStop(1,'#8e1807');
    c.fillStyle=base;c.fillRect(-384,-384,768,768);
    for(let i=0;i<16000;i++){
      const x=768*(rand()-.5),y=768*(rand()-.5),r=.4+rand()**6*7;
      c.fillStyle=['#ffbf4541','#8d210735','#ff840943','#640b0233'][i%4];
      c.beginPath();c.ellipse(x,y,r*1.4,r,Math.atan2(y,x)+Math.PI/2,0,tau);c.fill();
    }
    for(let i=0;i<580;i++){
      const a=rand()*tau,r=i%3?350+24*rand():333*rand(),s=1+rand()**4*10;
      const x=r*Math.cos(a),y=r*Math.sin(a);
      c.beginPath(); c.arc(x,y,s,0,tau);
      c.fillStyle='#ff99254d';c.fill();
      c.strokeStyle='#ffdd7685';c.stroke();
      c.beginPath(); c.arc(x,y,s*.84,-1.9,-.32);
      c.strokeStyle='#fff3b98e';c.stroke();
    }
    for(let j=0;j<6;j++) {
      const a=rand()*tau;
      for(let i=0;i<110;i++) {
        const r=52+j*48+i*.44,phase=a+i*.019;
        c.fillStyle=['#f5af676b','#ffe7a676','#ffa53d55'][j%3];
        c.beginPath(); c.arc(r*Math.sin(phase),r*Math.cos(phase),.8+4*Math.sin(i*.028),0,tau);
        c.fill();
      }
    }
  });
  const geometry=new T.RingGeometry(.00001,.144,80,35);
  geometry.rotateX(-Math.PI/2);
  const liquid=new T.Mesh(geometry,new T.MeshStandardMaterial({
    map:texture,roughness:.28,bumpMap:texture,bumpScale:.00031,envMapIntensity:.72
  }));
  broth.add(liquid);
  const p=geometry.attributes.position;
  return t=>{
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i);
      p.setY(i,.001+.0008*Math.sin(86*x+3*t)*Math.cos(119*z-4.2*t)+.00058*Math.sin((x+z)*283+6*t));
    }
    p.needsUpdate=true;
    geometry.computeVertexNormals();
  };
}

// 割口在同一张面皮上压低，去掉插在面包上的三块浅色椭球。
export function sourdough(parent) {
  const rand=noise(1028);
  const crust=paint(512,256,c=>{
    c.fillStyle='#e19548'; c.fillRect(0,0,512,256);
    for (let i=0;i<26000;i++) {
      c.fillStyle=['#ffe9a766','#6a2a1469','#fbeaa485','#c062274f'][i%4];
      c.beginPath();
      c.ellipse(rand()*512,rand()*256,rand()**5*2.3+.65,.85,rand()*6,0,tau);
      c.fill();
    }
  });
  const geo=new T.SphereGeometry(1,116,64);
  const points=geo.attributes.position,colors=[];
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i),z=points.getZ(i);
    const blade=x-.25*z+.028*Math.sin(21*z)*Math.cos(36*x);
    const cut=Math.max(0,1-Math.abs(blade-.41*Math.round(blade/.41))/.135)
      *T.MathUtils.smoothstep(y,.42,.83)*(Math.abs(blade)<.56?1:0);
    points.setXYZ(i,.136*x,Math.max(-.046,.066*y-.009*cut+.0012*Math.sin(31*x+8*z)),z*.07);
    colors.push(.63+.33*y+.61*cut,.36+.31*y+.88*cut,.18+.22*y+.79*cut);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  parent.add(new T.Mesh(geo,new T.MeshStandardMaterial({map:crust,vertexColors:true,bumpMap:crust,bumpScale:.00074,roughness:.92})));
}

export function cherryTomato(g,r) {
  const geo=new T.SphereGeometry(1,36,24);
  const vertices=geo.attributes.position,colors=[];
  for (let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
    const lobes=Math.cos(5*Math.atan2(z,x));
    const stem=T.MathUtils.smoothstep(y,.87,1);
    const width=1+.028*lobes+.04*y;
    vertices.setXYZ(i,x*r*width,(.88*y-.109*stem+.024*lobes*stem)*r,z*r*width);
    colors.push(.73+.23*y,.022+.026*y+.11*stem,.011+.009*y);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  g.add(new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.32})));
  const green=new T.MeshStandardMaterial({color:0x517124,side:T.DoubleSide});
  for (let j=0;j<5;j++) {
    const leaf=new T.Mesh(leafGeometry(),green);
    leaf.rotation.order='YXZ';
    leaf.rotation.y=j*1.257;
    leaf.rotation.z=.1;
    leaf.scale.set(.329*r,.28*r,.096*r);
    leaf.position.set(.27*r*Math.cos(leaf.rotation.y),.794*r,-.27*r*Math.sin(leaf.rotation.y));
    g.add(leaf);
  }
  curve(g,green,[[0,.77*r,0],[.018*r,.912*r,.022*r],[.135*r,1.06*r,.118*r]],.045*r);
}
