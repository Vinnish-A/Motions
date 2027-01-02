// 靠窗的阅览室。窗格投在书柜背板上，玻璃外的树梢比室内亮一档。
import {Ink} from '../../stage/ink.js';
import {makeRng} from '../../stage/rig.js';
import {rainGlass,windowView} from './weather.js';

export async function setup({THREE:T,scene,camera,rig,perf,cfg,renderer}) {
  const r=makeRng(53);
  function texture(w,h,draw) {
    const c=document.createElement('canvas');c.width=w;c.height=h;
    draw(c.getContext('2d'),w,h);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
  }
  const mat=(color,opts={})=>new T.MeshStandardMaterial({color,...opts});
  function object(geo,m,x,y,z,parent=scene) {
    const o=new T.Mesh(geo,m);o.position.set(x,y,z);parent.add(o);return o;
  }
  const block=(m,w,h,d,...p)=>object(new T.BoxGeometry(w,h,d),m,...p);
  function ball(m,a,b,c,...p){const o=object(new T.SphereGeometry(1,24,16),m,...p);o.scale.set(a,b,c);return o;}
  function rod(m,width,path,parent) {
    const line=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
    return object(new T.TubeGeometry(line,22,width,8),m,0,0,0,parent);
  }
  const loader=new T.TextureLoader();
  const [map,normalMap,roughnessMap]=await Promise.all(['diff','nor','rough'].map(key=>
    loader.loadAsync('/img/games/pbr/wood_table_worn_'+key+'.jpg')));
  map.colorSpace=T.SRGBColorSpace;
  for(const t of [map,normalMap,roughnessMap]){
    t.wrapS=t.wrapT=T.RepeatWrapping;
    t.repeat.set(1.8,.5);t.anisotropy=4;
  }
  const wood=mat(0xd7ac8d,{map,normalMap,roughnessMap,normalScale:new T.Vector2(.28,.28)});
  const spruce=mat(0x24514b),brass=mat(0xd59c42,{metalness:.32,roughness:.3}),cream=mat(0xffeac1);
  function shade(x,y,z,w,d,opacity=.46){
    const map=texture(128,128,(c)=>{
      const g=c.createRadialGradient(64,64,0,64,64,64);
      g.addColorStop(0,'#1b0b03');g.addColorStop(.52,'#1b0b0399');g.addColorStop(1,'#1b0b0300');
      c.fillStyle=g;c.fillRect(0,0,128,128);
    });
    const o=object(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map,transparent:true,opacity,depthWrite:false}),x,y,z);
    o.rotation.x=-Math.PI/2;
  }
  // 书柜榫边、阴影槽、分层层板和各不相同的书脊
  block(mat(0xd2c8ac),4,3,.08,0,1,-1.22);
  block(mat(0x563326),1.39,2,.04,-.59,1.31,-1.16);
  for(const x of [-1.27,-.59,.09]) block(wood,.034,2,.31,x,1.31,-1.02);
  const books=[0x93452b,0xa38161,0x20594c,0x42687c,0xced0ad,0xd19b3d,0x713835,0x314351].map(v=>mat(v));
  for(const y of [.81,1.16,1.51,1.86]){
    block(wood,1.4,.033,.32,-.59,y,-1.02);
    block(brass,1.4,.003,.004,-.59,y+.006,-.858);
    for(const left of [-1.245,-.566]) {
      for(let x=left;x<left+.57;){
        const w=r.range(.028,.063),h=r.range(.18,.31),z=r.range(-.957,-.921);
        block(r.pick(books),w,h,.16,x+w/2,y+.017+h/2,z);
        block(r.chance(.6)?cream:brass,w*.72,.021,.002,x+w/2,y+.054,z+.081);
        for(let k=0;k<3;k++)block(brass,w*.4,.004,.002,x+w/2,y+h-.024-k*.011,z+.081);
        x+=w+.003;
      }
    }
  }
  // 同一棵树在三个时段形状不变。教学楼在树后，灯光透过叶隙。
  function view({sky,wall,window,leaves,trunk,lights}){
    const rand=makeRng(53);
    return texture(768,768,c=>{
      c.scale(.75,.75);
      const g=c.createLinearGradient(0,0,0,1024);
      g.addColorStop(0,sky[0]);g.addColorStop(.68,sky[1]);g.addColorStop(1,sky[2]);
      c.fillStyle=g;c.fillRect(0,0,1024,1024);
      for(let i=0;i<6;i++){
        const x=i*178-40,y=rand.range(405,577);
        c.fillStyle=wall;c.fillRect(x,y,167,600);
        for(let j=0;j<9;j++)for(let k=0;k<6;k++){
          c.fillStyle=rand.chance(lights)?'#ffe1a6':window;
          c.fillRect(x+8+k*26,y+17+j*41,16,19);
        }
      }
      for(let i=0;i<55;i++){
        const x=rand()*1024,y=rand.range(382,1030);
        c.fillStyle=rand.pick(leaves)+'8a';
        for(let j=0;j<86;j++){
          c.beginPath();c.arc(x+rand.range(-120,120),y+rand.range(-85,120),rand.range(4,17),0,7);c.fill();
        }
      }
      c.filter='blur(3px)';c.drawImage(c.canvas,0,0,1024,1024);c.filter='none';
      c.lineCap='round';
      function branch(x,y,len,angle,w){
        const a=x+len*Math.cos(angle), b=y+len*Math.sin(angle);
        c.lineWidth=w;c.strokeStyle=trunk;
        c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke();
        if(w<5){
          for(let i=0;i<18;i++){
            const t=rand(),u=rand.range(-1.4,1.4);
            c.fillStyle=rand.pick(leaves);
            c.beginPath();c.ellipse(x*(1-t)+a*t+30*u,y*(1-t)+b*t+rand.range(-15,15),rand.range(7,24),rand.range(3,8),angle+u,0,7);c.fill();
          }
        }
        if(w>1){branch(a,b,len*.74,angle+.41,w*.6);branch(a,b,len*.68,angle-.47,w*.62);}
      }
      branch(811,1090,408,-2.15,28);
      branch(0,20,236,.2,19);
    });
  }
  const trees=windowView(T,
    view({sky:['#a899ac','#ffd4a2','#c5b180'],wall:'#be9e85',window:'#95857a',lights:.04,
      leaves:['#586438','#92943c','#847547','#c0bb65','#d0bc72'],trunk:'#4b4339'}),
    view({sky:['#3c416d','#e69c95','#70527b'],wall:'#665a73',window:'#50415e',lights:.23,
      leaves:['#363858','#59466b','#42384c','#686386','#797693'],trunk:'#272539'}),
    view({sky:['#09122d','#364778','#2d4362'],wall:'#111e37',window:'#142947',lights:.5,
      leaves:['#08162d','#11233a','#091724','#172f47','#253f60'],trunk:'#080f1e'}));
  object(new T.PlaneGeometry(2,1.75),trees,1.05,1.55,-1.14);
  const droplets=rainGlass(T,scene,1.38,1.34,.885,1.663,-1.081);
  for(const x of [.18,.88,1.58]) {
    block(cream,.042,1.54,.115,x,1.65,-1.02);
    block(spruce,.015,1.54,.025,x-.023,1.65,-1.067);
  }
  block(cream,1.45,.035,.105,.88,1.79,-1.02);
  block(wood,1.6,.065,.31,.88,.96,-1.01);
  // 内侧百叶、拉绳与窗扣。窗沿后是玻璃上的一缕反光。
  const slat=mat(0xf2e6ca);
  for(let i=0;i<6;i++){
    block(slat,1.44,.009,.079,.89,1.68+i*.072,-.92).rotation.x=.35;
  }
  for(const x of [.30,1.376]){
    rod(cream,.0025,[[x,2.08,-.882],[x,1.91,-.883],[x,1.68,-.885]]);
  }
  rod(cream,.0017,[[1.027,1.735,-.873],[1.02,1.55,-.85],[1.02,1.38,-.85]]);
  ball(wood,.012,.028,.012,1.02,1.38,-.85);
  block(brass,.039,.092,.009,.88,1.316,-.957);
  block(brass,.038,.032,.034,.88,1.32,-.935);
  block(brass,.095,.021,.017,.843,1.32,-.913);
  const clear=new T.MeshBasicMaterial({color:0xffeed1,transparent:true,opacity:.12,depthWrite:false});
  block(clear,1.38,.85,.004,.885,1.416,-1.095);
  // 窗下的盆栽
  shade(.7,.994,-.95,.35,.32);
  const leaf=mat(0x599442,{side:T.DoubleSide});
  object(new T.CylinderGeometry(.091,.063,.14,40),mat(0xc36436),.71,1.06,-.94);
  object(new T.CylinderGeometry(.103,.1,.034,40),mat(0xd97d50),.71,1.12,-.94);
  object(new T.CylinderGeometry(.092,.09,.005,40),mat(0x543421),.71,1.138,-.94);
  for(let j=0;j<17;j++){
    const a=j*2.4,x=.71+Math.cos(a)*r.range(.04,.17),y=r.range(1.23,1.49),z=-.94+Math.sin(a)*.12;
    rod(spruce,.003,[[.71,1.13,-.94],[.71+(x-.71)*.65,y-.07,z],[x,y,z]]);
    const mesh=new T.PlaneGeometry(.092,.18,10,12);
    const pos=mesh.attributes.position;
    for(let i=0;i<pos.count;i++){
      const vx=pos.getX(i),vy=pos.getY(i),v=vy/.09;
      pos.setXYZ(i,vx*Math.pow(Math.max(.0001,1-v*v),.85),vy,.011*Math.abs(vx/.046)+.035*v*v);
    }
    mesh.computeVertexNormals();
    const l=object(mesh,j%3?leaf:spruce,x,y,z);
    l.material.side=T.DoubleSide;
    l.rotation.set(.4*Math.cos(a),Math.sin(a),-Math.cos(a)*1.5);
  }
  // 前景实木桌和手账
  block(wood,2.4,.053,.75,0,.9744,.405);
  block(spruce,.75,.003,.51,0,1.002,.344);
  const note=new T.Group();note.position.set(cfg.notebook.x,1.004,cfg.notebook.z);note.rotation.y=cfg.notebook.rotY;scene.add(note);
  block(mat(0x9e553b),.435,.003,.312,0,.001,0,note);
  const paper=texture(1536,1024,(c,w,h)=>{
    c.fillStyle='#fff9ec';c.fillRect(0,0,w,h);c.fillStyle='#bbcacb';
    for(let i=63;i<h;i+=48)c.fillRect(0,i,w,1.6);
    const grad=c.createLinearGradient(w/2-46,0,w/2+46,0);
    grad.addColorStop(0,'#87542900');grad.addColorStop(.5,'#65472970');grad.addColorStop(1,'#87542900');
    c.fillStyle=grad;c.fillRect(0,0,w,h);
  });
  block(mat(0xffffff,{map:paper}),.42,.005,.3,0,.0055,0,note);
  block(mat(0xb3946e),.002,.001,.295,0,.008,0,note);
  for(let i=0;i<3;i++){
    const w=.214-i*.012,x=.43+i*.008,y=1.005+i*.041,z=.271+i*.009;
    block(books[i+1],w,.04,.245,x,y+.02,z);
    block(cream,w-.002,.029,.241,x,y+.02,z+.004);
    block(books[i+1],.013,.04,.246,x-w/2+.005,y+.02,z);
  }
  shade(.395,1.0037,.314,.56,.455,.79);
  shade(.007,1.0037,.424,.714,.416,.65);
  shade(-.441,1.0037,.302,.39,.19,.82);
  // 书签从压实的纸页中伸出来，笔套夹在合上的书封上。
  const cloth=mat(0xb44437);
  for(const [i,m] of [brass,cloth,books[3]].entries()){
    block(m,.020,.001,.042,.395+.026*i,1.094,.396+i*.006);
  }
  const pencil=new T.Group();scene.add(pencil);pencil.position.set(.426,1.133,.274);pencil.rotation.y=-.35;
  const body=object(new T.CylinderGeometry(.0045,.0045,.148,8),mat(0xcc6928),0,0,0,pencil);
  body.rotation.x=Math.PI/2;
  object(new T.CylinderGeometry(.005,.005,.019,16),brass,0,0,-.067,pencil).rotation.x=Math.PI/2;
  object(new T.ConeGeometry(.0045,.018,8),cream,0,0,.083,pencil).rotation.x=Math.PI/2;
  ball(spruce,.0012,.0012,.0019,0,0,.092,pencil);
  // 台历式计时器，支撑架与桌面相接
  const timer=texture(512,208,()=>{}),display=new T.MeshBasicMaterial({map:timer});
  const stand=new T.Group();scene.add(stand);stand.position.set(-.415,1.073,.272);stand.rotation.y=.26;
  block(cream,.21,.112,.053,0,-.012,0,stand);block(spruce,.17,.01,.044,0,-.069,0,stand);
  block(display,.186,.079,.003,0,-.012,.027,stand);
  for(const x of [-.096,.096]){
    for(const y of [-.057,.034])ball(brass,.002,.002,.001,x,y,.027,stand);
  }
  for(let i=0;i<3;i++)block(i?cream:cloth,.021,.006,.013,-.068+i*.029,.047,0,stand);
  const face=timer.image.getContext('2d');
  // 独立角色的灯芯绒绿衫，象牙领口，玳瑁眼镜
  const knit=texture(1024,2048,(c,w,h)=>{
    c.fillStyle='#306354';c.fillRect(0,0,w,h);
    for(let x=0;x<w;x+=6){c.fillStyle='#d4ffdf15';c.fillRect(x,0,1,h);}
    for(let y=0;y<h;y+=116){
      c.fillStyle='#e0e5c2';c.fillRect(0,y,w,18);
      c.fillStyle='#dbad69';c.fillRect(0,y+23,w,5);
    }
  });
  knit.flipY=false;
  rig.vrm.scene.traverse(o=>{if(o.isMesh)for(const m of [o.material].flat())if(m.name==='Tops_01_CLOTH'){
    m.map=m.shadeMultiplyTexture=knit;
    m.uniforms.litFactor.value.setRGB(.95,.99,.94);
    m.uniforms.shadeColorFactor.value.setRGB(.41,.60,.52);
  }});
  // 眼镜固定在标准头骨上，尺寸按头部局部空间的眼窝、眉骨和鼻背取样。
  // 镜圈中央离鼻背最近，外缘向后包到铰链，避免低头时上沿埋进眉骨。
  const glasses=new T.Group();
  glasses.name='study-glasses';
  rig.nb('head').add(glasses);
  const acetate=mat(0x48261e,{roughness:.26,metalness:.16});
  const metal=mat(0xbb8347,{roughness:.22,metalness:.54});
  const glass=mat(0xd8f5fa,{roughness:.18,transparent:true,opacity:.064,depthWrite:false,side:T.DoubleSide});
  const pad=mat(0xb08b67,{transparent:true,opacity:.56,depthWrite:false});
  for(const sign of [-1,1]){
    const loop=[];
    for(let i=0;i<64;i++){
      const t=2*Math.PI*i/64;
      const x=.041+.031*Math.cos(t),y=.0605+.0295*Math.sin(t);
      loop.push(new T.Vector3(sign*x,y,.1015-2.7*x*x));
    }
    const curve=new T.CatmullRomCurve3(loop,true);
    object(new T.TubeGeometry(curve,80,.00185,10,true),acetate,0,0,0,glasses);
    const lens=new T.BufferGeometry().setFromPoints([new T.Vector3(.041*sign,.0605,.099),...loop]);
    const faces=[];
    for(let j=0;j<64;j++)faces.push(0,j+1,(j+1)%64+1);
    lens.setIndex(faces);
    lens.computeVertexNormals();
    object(lens,glass,0,0,0,glasses);
    // 琥珀色桩头、铰链销和弯到耳后的镜腿。
    rod(acetate,.00225,[[.071*sign,.065,.088],[.077*sign,.065,.086],[.082*sign,.065,.081]],glasses);
    block(metal,.0042,.0049,.006,.082*sign,.065,.08,glasses);
    ball(brass,.00115,.00115,.0011,.076*sign,.065,.088,glasses);
    rod(acetate,.0019,[[.082*sign,.065,.08],[.09*sign,.068,.051],[.095*sign,.079,.005],[.095*sign,.0825,-.009],[.091*sign,.0803,-.021]],glasses);
    rod(metal,.00085,[[.01*sign,.056,.101],[.012*sign,.054,.1],[.009*sign,.051,.096]],glasses);
    ball(pad,.0027,.0061,.002,.009*sign,.049,.095,glasses).rotation.z=sign*.26;
  }
  rod(metal,.00145,[[-.01,.062,.1012],[0,.066,.104],[.01,.062,.1012]],glasses);
  const sun=new T.DirectionalLight(0xffe6b3,1.58);sun.position.set(2.26,3.15,-.93);
  sun.target.position.set(0,1.15,.16);
  scene.add(sun.target);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-1.42,right:1.42,top:1.4,bottom:-1.4,near:.1,far:6});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.0035;sun.shadow.bias=-.0002;sun.shadow.radius=3;
  scene.traverse(o=>{
    if (!o.isMesh||o===rig.deskMask||o.material?.isMeshBasicMaterial||o.material?.transparent) return;
    o.receiveShadow=true;
    o.castShadow=o.isSkinnedMesh||o.position.z>-.81||o.material===leaf;
  });
  const fill=new T.DirectionalLight(0xfff4de,.43);fill.position.set(.8,2,1);
  const ambient=new T.HemisphereLight(0xd3eaef,0xb5a992,.89);
  const cool=new T.Color(0x7eabeb),lamp=new T.Color(0xffd39e),blue=new T.Color(0xa1ace1);
  scene.add(ambient,sun,fill);
  camera.position.set(-.22,1.69,1.62);camera.lookAt(0,1.275,.14);

  const ink=new Ink(scene,perf.writer,rig,71);ink.prefill();
  perf.idle(true,{activity:'problem'});
  perf.exclude=new Set(['sip','hold_mug','blow_cocoa','check_cup','sip_read','sip_never','look_phone','type_notes']);
  let prev=-1;
  // 她还握着笔。停在本行的最后一笔，先读副屏，随后越过镜片看镜头。
  let looking=false;
  const reader=new T.Vector3(.36,1.53,.82);
  return {
    weather({dark,rain},t){
      const daylight=(1-dark)**2;
      trees.uniforms.dark.value=dark;
      sun.color.setHex(0xffd6a3).lerp(cool,dark);
      sun.intensity=.23+1.21*daylight;
      fill.color.setHex(0xfff4de).lerp(lamp,dark);
      fill.intensity=.43+.4*dark;
      ambient.color.setHex(0xd3eaef).lerp(blue,dark);
      ambient.intensity=.49+.4*daylight;
      clear.color.setHex(0xffeed1).lerp(blue,dark);
      clear.opacity=.1-.07*dark;
      droplets(rain,t);
    },
    reject(on){
      if(looking===on)return;
      looking=on;
      perf.idle(!on);
      if(!on){
        perf.gaze(null);
        perf.expression('neutral',0,380);
        return;
      }
      const since=perf.time;
      perf.gaze(()=>perf.time-since<1.32 ? reader : camera.position,
        {hold:Infinity,follow:.93,slow:.14,square:true});
      perf.expression('concerned',.51,530);
    },
    render(){
      const old=renderer.shadowMap.enabled;
      renderer.shadowMap.enabled=true;
      renderer.render(scene,camera);
      renderer.shadowMap.enabled=old;
    },
    tick(t){
      rig.keyboard.visible=rig.phone.visible=rig.phoneShadow.visible=rig.mug.visible=false;
      ink.update(perf.P.penHeld>=.999&&!rig.frozen);
      const n=1500-(Math.floor(t)+361)%1500;
      if(n===prev)return;
      prev=n;
      face.fillStyle='#1d3833';face.fillRect(0,0,512,208);
      face.fillStyle='#eaffe3';face.font='bold 149px monospace';face.textAlign='center';face.fillText(Math.floor(n/60)+':'+String(n%60).padStart(2,'0'),256,157);
      timer.needsUpdate=true;
    }
  };
}
