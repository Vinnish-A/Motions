// 靠窗的阅览室。窗格投在书柜背板上，玻璃外的树梢比室内亮一档。
import {Ink} from '../../stage/ink.js';
import {makeRng} from '../../stage/rig.js';

export function setup({THREE:T,scene,camera,rig,perf,cfg}) {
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
  const wood=mat(0xffffff,{map:texture(768,384,(c,w,h)=>{
    c.fillStyle='#b97947';c.fillRect(0,0,w,h);
    for(let i=0;i<900;i++){
      c.strokeStyle=i%3?'#471b0b16':'#ffedb829'; c.lineWidth=r.range(.2,2.1); c.beginPath();
      let x=r.range(-300,w),y=r.range(0,h);
      c.moveTo(x,y);c.bezierCurveTo(x+80,y+3,x+220,y-5,x+490,y-1);c.stroke();
    }
  }),roughness:.48});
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
  const sky=texture(1024,1024,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#a1e3ef');g.addColorStop(.65,'#f9ffde');g.addColorStop(1,'#96b781');c.fillStyle=g;c.fillRect(0,0,w,h);
    // 近处几根枝条压在远处亮树冠上。
    for(let i=0;i<55;i++){
      const x=r()*w,y=r.range(380,1030),color=r.pick(['#367755','#548752','#658f38','#afd367','#f2fbb2']);
      c.fillStyle=color+'83';
      for(let j=0;j<220;j++){c.beginPath();c.arc(x+r.range(-120,120),y+r.range(-85,120),r.range(3,14),0,7);c.fill();}
    }
  });
  const tree=sky.image.getContext('2d');
  function branch(x,y,len,angle,w){
    const a=x+len*Math.cos(angle), b=y+len*Math.sin(angle);
    tree.lineCap='round';tree.lineWidth=w;
    tree.strokeStyle=w>5?'#465338':'#788653';
    tree.beginPath();tree.moveTo(x,y);tree.lineTo(a,b);tree.stroke();
    if(w<5){
      for(let i=0;i<18;i++){
        const t=r(),u=r.range(-1.4,1.4);
        tree.fillStyle=r.pick(['#548332','#98bc44','#376137','#c6db54','#e2e990']);
        tree.beginPath();tree.ellipse(x*(1-t)+a*t+30*u,y*(1-t)+b*t+r.range(-15,15),r.range(7,24),r.range(3,8),angle+u,0,7);tree.fill();
      }
    }
    if(w>1){branch(a,b,len*.74,angle+.41,w*.6);branch(a,b,len*.68,angle-.47,w*.62);}
  }
  branch(750,970,343,-2.15,28);
  branch(0,20,236,.2,19);
  object(new T.PlaneGeometry(2,1.75),new T.MeshBasicMaterial({map:sky}),1.05,1.55,-1.14);
  for(const x of [.18,.88,1.58]) {
    block(cream,.042,1.54,.115,x,1.65,-1.02);
    block(spruce,.015,1.54,.025,x-.023,1.65,-1.067);
  }
  block(cream,1.45,.035,.105,.88,1.79,-1.02);
  block(wood,1.6,.065,.31,.88,.96,-1.01);
  // 窗下的盆栽
  shade(.7,.994,-.95,.35,.32);
  const leaf=mat(0x599442,{side:T.DoubleSide});
  object(new T.CylinderGeometry(.091,.063,.14,40),mat(0xc36436),.71,1.06,-.94);
  object(new T.CylinderGeometry(.103,.1,.034,40),mat(0xd97d50),.71,1.12,-.94);
  object(new T.CylinderGeometry(.092,.09,.005,40),mat(0x543421),.71,1.138,-.94);
  for(let j=0;j<17;j++){
    const a=j*2.4,x=.71+Math.cos(a)*r.range(.04,.17),y=r.range(1.23,1.49),z=-.94+Math.sin(a)*.12;
    rod(spruce,.003,[[.71,1.13,-.94],[.71+(x-.71)*.65,y-.07,z],[x,y,z]]);
    const l=ball(j%3?leaf:spruce,.033,.072,.009,x,y,z);
    l.rotation.set(.4*Math.cos(a),Math.sin(a),-Math.cos(a)*1.5);
  }
  // 前景实木桌和手账
  block(wood,2.4,.053,.75,0,.9744,.405);
  block(spruce,.75,.003,.51,0,1.002,.344);
  const note=new T.Group();note.position.set(cfg.notebook.x,1.004,cfg.notebook.z);note.rotation.y=cfg.notebook.rotY;scene.add(note);
  block(mat(0x9e553b),.435,.003,.312,0,.001,0,note);
  block(cream,.42,.005,.3,0,.0055,0,note);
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
  // 台历式计时器，支撑架与桌面相接
  const timer=texture(512,208,()=>{}),display=new T.MeshBasicMaterial({map:timer});
  const stand=new T.Group();scene.add(stand);stand.position.set(-.415,1.073,.272);stand.rotation.y=.26;
  block(cream,.21,.112,.053,0,-.012,0,stand);block(spruce,.17,.01,.044,0,-.069,0,stand);
  block(display,.186,.079,.003,0,-.012,.027,stand);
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
  const head=rig.nb('head'),frame=mat(0x50271b,{roughness:.28});
  for (const sign of [-1,1]){
    object(new T.TorusGeometry(.031,.0018,10,48),frame,sign*.034,.067,.091,head).scale.y=.84;
    rod(frame,.002,[[sign*.065,.069,.091],[sign*.096,.06,.044],[sign*.096,.057,-.005]],head);
  }
  rod(frame,.002,[[-.004,.069,.091],[0,.071,.093],[.004,.069,.091]],head);
  const sun=new T.DirectionalLight(0xffedb4,2.05);sun.position.set(3,3,-1);
  const fill=new T.DirectionalLight(0xfff4de,.72);fill.position.set(.8,2,1);
  scene.add(new T.HemisphereLight(0xe2fdff,0xedd0bc,1.24),sun,fill);
  camera.position.set(-.22,1.69,1.62);camera.lookAt(0,1.275,.14);

  const ink=new Ink(scene,perf.writer,rig,71);ink.prefill();
  perf.idle(true,{activity:'problem'});
  perf.exclude=new Set(['sip','hold_mug','blow_cocoa','check_cup','sip_read','sip_never','look_phone','type_notes']);
  let prev=-1;
  return {tick(t){
    rig.keyboard.visible=rig.phone.visible=rig.phoneShadow.visible=rig.mug.visible=false;
    ink.update(perf.P.penHeld>=.999&&!rig.frozen);
    const n=1500-(Math.floor(t)+361)%1500;
    if(n===prev)return;
    prev=n;
    face.fillStyle='#1d3833';face.fillRect(0,0,512,208);
    face.fillStyle='#eaffe3';face.font='bold 149px monospace';face.textAlign='center';face.fillText(Math.floor(n/60)+':'+String(n%60).padStart(2,'0'),256,157);
    timer.needsUpdate=true;
  }};
}
