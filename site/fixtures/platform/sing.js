// 深夜电台。星月刺绣用上衣本身的 UV，头戴、领结跟随这一间独有的演员。
import {windowView,rainGlass} from './weather.js';
import {dress,contact} from './studio-textile.js';
import sing from '../../motions/platform_sing.js';
import { makeRng } from '../../stage/rig.js';

const TAU = Math.PI * 2;
function paint(T, w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d'));
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function costume(T, rig, rand) {
  const print = paint(T, 1024, 2048, c => {
    const silk = c.createLinearGradient(0, 160, 0, 650);
    silk.addColorStop(0, '#1b1739');
    silk.addColorStop(.7, '#614f9b');
    silk.addColorStop(1, '#211f4d');
    c.fillStyle = silk;
    c.fillRect(0, 0, 1024, 2048);
    for (let i = 0; i < 260; i++) {
      c.fillStyle = rand.pick(['#9c88cf', '#babae9', '#f8dbb1']);
      const x = rand.range(0, 1024), y = rand.range(200, 750);
      if (i % 10) c.fillRect(x, y, 2, 2);
      else {
        c.beginPath();
        c.moveTo(x, y - 8);
        c.lineTo(x + 3, y);
        c.lineTo(x, y + 8);
        c.lineTo(x - 3, y);
        c.fill();
      }
    }
    // 翻领镶边，前襟的两道金线沿胸口分开。
    for (let i = 0; i < 2; i++) {
      c.save();
      if (i) { c.translate(1024, 0); c.scale(-1, 1); }
      c.fillStyle = '#aab1fa';
      c.strokeStyle = '#ffe2a1';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(407, 169);
      c.lineTo(288, 200);
      c.quadraticCurveTo(301, 309, 407, 368);
      c.lineTo(512, 298);
      c.lineTo(512, 230);
      c.closePath();
      c.fill(); c.stroke();
      c.beginPath();
      c.moveTo(313, 213);
      c.quadraticCurveTo(322, 292, 407, 344);
      c.lineTo(497, 286);
      c.strokeStyle = '#473973'; c.lineWidth = 8; c.stroke();
      c.beginPath(); c.moveTo(512, 383);
      c.quadraticCurveTo(376, 385, 268, 303);
      c.moveTo(512, 394);
      c.quadraticCurveTo(376, 407, 268, 303);
      c.lineWidth = 2.5; c.strokeStyle = '#ebc58a'; c.stroke();
      c.restore();
    }
  });
  dress(T,rig,print);
}

function skyline(T, rand) {
  const stars=Array.from({length:210},()=>({
    color:rand.pick(['#726fb0','#605aa8','#fff6ed']),x:rand()*1600,y:rand()*510
  }));
  const blocks=[];
  for (let layer=0;layer<3;layer++) {
    const step=9+layer*6;
    for(let x=0;x<1600;){
      const y=rand.int(366,628)+layer*112,width=rand.int(3,9)*step;
      const antenna=rand.chance(.25),lights=[];
      for(let a=x+6;a+5<x+width;a+=step){
        for(let b=y+7;b<1000;b+=step*1.3)if(rand()>=.4){
          lights.push({a,b,color:rand.pick(['#6865c9','#f7acba','#7674fe','#697deb','#ffda8b','#43509d'])});
        }
      }
      blocks.push({x,y,width,layer,step,antenna,lights});
      x+=width+rand.int(1,27);
    }
  }
  const view=(colors,wall,lit)=>paint(T,1600,1000,c=>{
    const sky=c.createLinearGradient(0,0,0,900);
    colors.forEach((color,i)=>sky.addColorStop([0,.39,.6,1][i],color));
    c.fillStyle=sky;c.fillRect(0,0,1600,1000);
    if(lit===1){
      for(const {x,y,color} of stars){
        c.fillStyle=color;c.fillRect(x,y,1.8,1.8);
      }
      c.shadowColor='#d89afe';c.shadowBlur=30;c.fillStyle='#fff6e6';
      c.beginPath();c.arc(552,310,43,0,TAU);c.fill();
      c.shadowBlur=0;
    }else{
      // 雨云下窄窄的余晖，过了暮色才有月亮。
      const glow=c.createRadialGradient(705,478,12,705,478,430);
      glow.addColorStop(0,'#fff8c9aa');glow.addColorStop(1,'#ffb07400');
      c.fillStyle=glow;c.fillRect(0,0,1600,1000);
    }
    for(const {x,y,width,layer,step,antenna,lights} of blocks){
      c.fillStyle=wall[layer];
      c.fillRect(x,y,width,1000);c.fillRect(x+9,y-9,width*.4,11);
      if(antenna){
        c.fillRect(x+11,y-59,3,56);
        c.fillStyle=lit?'#ff8c97':wall[layer];c.fillRect(x+10,y-60,6,5);
      }
      c.globalAlpha=lit||.30;
      for(const {a,b,color} of lights){
        c.fillStyle=lit?color:colors[1];
        c.fillRect(a,b,step*.47,step*.68);
      }
      c.globalAlpha=1;
    }
    c.filter='blur(3px)';c.drawImage(c.canvas,0,0);
  });
  return windowView(T,
    view(['#8b99b9','#f7c89e','#ffd9ae','#9c869c'],['#c8aca4','#a38791','#766b85'],0),
    view(['#4f517d','#bc7b96','#fa9874','#744571'],['#8e6687','#5c5279','#423962'],.56),
    view(['#0e102e','#26226c','#995184','#1a215a'],['#483c82','#26245a','#131339'],1));
}

export function setup({ THREE: T, scene, camera, rig, perf }) {
  const rand = makeRng(19740);
  const shade = contact(T);
  const vec = (x,y,z) => new T.Vector3(x,y,z);
  function place(parent, o, x, y, z) {
    o.position.set(x,y,z); parent.add(o); return o;
  }
  const group = (parent, ...pos) => place(parent, new T.Group(), ...pos);
  const mat = (color, specular=0x332944) => new T.MeshPhongMaterial({color, specular, shininess:36});
  const unlit = color => new T.MeshBasicMaterial({ color });
  const mesh = (p, g, m, ...pos) => place(p, new T.Mesh(g,m), ...pos);
  const box = (p,m,x,y,z,w,h,d) => mesh(p, new T.BoxGeometry(w,h,d),m,x,y,z);
  const cyl = (p,m,x,y,z,r,h) => mesh(p,new T.CylinderGeometry(r,r,h,48),m,x,y,z);
  const ring = (p,m,x,y,z,r,d) => mesh(p,new T.TorusGeometry(r,d,8,48),m,x,y,z);
  function pipe(p,m,r,pts) {
    const curve = new T.CatmullRomCurve3(pts.map(a => vec(...a)));
    return mesh(p,new T.TubeGeometry(curve, 36, r, 8, false),m,0,0,0);
  }
  const dark = mat(0x171633), black = mat(0x0e1021,0x241c3c);
  const lilac = mat(0xaaa5e2), gold = mat(0xfab671,0xffdfa6);
  const ivory = mat(0xf8e6e9), bright = unlit(0xffdbb3), ice = unlit(0x8ef6fc);
  const glowMap = paint(T, 128, 128, c => {
    const g = c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#fff'); g.addColorStop(.19,'#ffffff65');
    g.addColorStop(.5,'#ffffff1e'); g.addColorStop(1,'#ffffff00');
    c.fillStyle = g; c.fillRect(0,0,128,128);
  });
  function glow(p,x,y,z,color,size) {
    const sprite = place(p, new T.Sprite(new T.SpriteMaterial({
      map:glowMap, color, transparent:true, blending:T.AdditiveBlending, depthWrite:false
    })),x,y,z);
    sprite.scale.setScalar(size);
    return sprite;
  }
  function star(p,x,y,z,r,m) {
    const shape = new T.Shape();
    for (let i=0; i<8; i++) {
      const a=i*TAU/8, len = i%2 ? r*.28 : r;
      shape[i ? 'lineTo' : 'moveTo'](Math.cos(a)*len*.74,Math.sin(a)*len);
    }
    shape.closePath();
    return mesh(p,new T.ExtrudeGeometry(shape,{ depth:.001,bevelEnabled:false }),m,x,y,z);
  }

  perf.idle(false,{activity:'reading'});
  perf.penInHand = false;
  const signal={time:0,level:0};
  perf.play(sing.name,{signal});
  camera.position.set(.205,1.49,1.032);
  camera.lookAt(-.024,1.374,.055);
  camera.fov = 33; camera.updateProjectionMatrix();
  scene.background = new T.Color(0x100f25);
  const ambient=new T.HemisphereLight(0xa4b9ee,0x44334c,.55);
  scene.add(ambient);
  place(scene,new T.DirectionalLight(0xffe7cf,1.33),-1,1.4,2);
  const fill = place(scene,new T.DirectionalLight(0x95bcff,.82),1.1,.65,.4);
  const sunset=new T.Color(0xffc899),moonlight=new T.Color(0xbeb0ff);
  const side=place(scene,new T.DirectionalLight(moonlight,.64),-.8,1,-1);
  costume(T,rig,rand);
  const hat = group(rig.nb('head'),0,.051,-.019);
  const headsetLight = unlit(0xd3b1ff);
  for (let s of [-1,1]) {
    const cup = group(hat,.122*s,0,0);
    cup.rotation.z = -s*1.50;
    cup.rotation.y = -.13*s;
    for (const [r,y,w,m] of [[.069,0,.042,black],[.065,.023,.02,ivory],[.061,.034,.005,gold],[.056,.039,.008,dark]]) {
      cyl(cup,m,0,y,0,r,w);
    }
    ring(cup,headsetLight,0,.044,0,.047,.0025).rotation.x=Math.PI/2;
    star(cup,0,.045,0,.034,bright).rotation.x=-Math.PI/2;
    for (const [y,m] of [[.08,gold],[.091,lilac],[.105,gold]]) {
      box(hat,m,.132*s,y,0,.021,.01,.035);
    }
  }
  for (const [z,r,m] of [[-.019,.008,ivory],[.019,.008,ivory],[0,.013,dark]]) {
    pipe(hat,m,r,[[-.133,.055,z],[-.118,.124,z],[-.07,.165,z],[0,.176,z],[.07,.165,z],[.118,.124,z],[.133,.055,z]]);
  }
  // 头梁伸缩槽与金属卡扣。
  for(const s of [-1,1]){
    box(hat,dark,s*.133,.078,.009,.017,.052,.033);
    for(const delta of [-.002,.007,.016]) box(hat,ivory,s*.134,.077+delta,.027,.013,.003,.002);
  }
  const bow = group(rig.nb('upperChest'),0,.083,.086);
  const ribbon = mat(0x473398,0x784095);
  for (const s of [-1,1]) {
    // 缎带翻折出弧度，下端收成燕尾。
    const loop = new T.Shape();
    loop.moveTo(0,0);
    loop.bezierCurveTo(.018,.012,.06,.047,.065,.020);
    loop.bezierCurveTo(.068,-.012,.064,-.03,.005,-.003);
    const tail = new T.Shape();
    tail.moveTo(.008,0);
    tail.quadraticCurveTo(.022,-.043,.05,-.059);
    tail.lineTo(.034,-.059); tail.lineTo(.031,-.072);
    tail.quadraticCurveTo(.011,-.052,-.003,-.005);
    function fold(shape,depth,round) {
      const geo=new T.ExtrudeGeometry(shape,{depth,bevelSize:round,bevelThickness:round,bevelSegments:4});
      const piece=mesh(bow,geo,ribbon,0,0,0);
      piece.scale.x=s;
      return piece;
    }
    fold(tail,.003,.001).rotation.x=-.53;
    fold(loop,.007,.0035).rotation.y=s*.09;
    pipe(bow,gold,.0009,[[.011*s,.001,.010],[.051*s,.024,.007],[.061*s,.019,.005],[.059*s,-.011,.006],[.013*s,-.002,.010]]);
  }
  ring(bow,gold,0,0,.012,.014,.002);
  mesh(bow,new T.OctahedronGeometry(.014),ice,0,0,.012);
  star(bow,0,-.033,.034,.012,bright);
  pipe(bow,gold,.001,[[0,-.009,.012],[0,-.031,.034]]);

  // 桌面悬臂、弹力索防震架和电容麦，麦头留在嘴边下方。
  const mic = group(scene,-.151,1.265,.288);
  mic.rotation.z = -.25;
  const grill = mat(0x777097,0x9887b1);
  grill.map = paint(T,128,128,c => {
    c.fillStyle='#87839a'; c.fillRect(0,0,128,128);
    c.fillStyle='#141326';
    for(let i=0;i<32;i++)for(let j=0;j<32;j++)c.fillRect(i*4+j%2*2,j*4,2.7,2.7);
  });
  grill.map.wrapS=grill.map.wrapT=T.RepeatWrapping; grill.map.repeat.set(3,1);
  cyl(mic,black,0,0,0,.033,.143);
  cyl(mic,grill,0,.089,0,.035,.068);
  mesh(mic,new T.SphereGeometry(.035,32,20),grill,0,.122,0).scale.y=.71;
  for (const [y,r,m] of [[.054,.036,gold],[.006,.034,headsetLight],[-.066,.034,gold],[-.074,.027,dark]]) cyl(mic,m,0,y,0,r,.006);
  for (const y of [-.051,-.005]) ring(mic,dark,0,y,0,.056,.004).rotation.x=Math.PI/2;
  for(let i=0;i<16;i++){
    const a=i*TAU/16;
    const pt=(a,y,r)=>[r*Math.sin(a),y,r*Math.cos(a)];
    pipe(mic,lilac,.00125,[pt(a,-.051,.056),pt(a+.20,-.028,.038),pt(a+.39,-.005,.056)]);
  }
  cyl(mic,dark,0,-.098,0,.012,.043);
  cyl(mic,gold,0,-.11,0,.0128,.003);
  pipe(mic,black,.006,[[0,-.117,0],[-.017,-.168,0],[-.168,-.16,-.003],[-.264,-.046,0],[-.42,-.035,0]]);
  // 夹片和铰轴把悬臂的两支杆连成平行四边形。
  for (const x of [-.27,-.135,-.062]) box(mic,black,x,-.036,0,.016,.041,.018);
  for (const y of [-.051,-.006]) {
    for(let i=0;i<8;i++) {
      const a=TAU*i/8;
      const pin=box(mic,black,.053*Math.sin(a),y,.053*Math.cos(a),.006,.013,.006);
      pin.rotation.y=a;
    }
  }
  for(const y of [-.05,-.021]) pipe(mic,dark,.008,[[-.056,y,0],[-.19,y,0],[-.42,y,0]]);
  cyl(mic,gold,-.064,-.036,.006,.019,.018).rotation.x=Math.PI/2;
  cyl(mic,black,-.064,-.036,.021,.008,.015).rotation.x=Math.PI/2;

  // 悬臂根部夹在录音台左沿，线材随支臂布线。
  const clamp=group(mic,-.42,-.034,0);
  cyl(clamp,dark,0,0,0,.022,.033).rotation.x=Math.PI/2;
  for (const y of [-.017,.017]) pipe(clamp,black,.008,[[0,y,0],[.045,y-.21,0],[.085,y-.41,0]]);
  box(clamp,black,.086,-.409,0,.043,.056,.037);
  box(scene,dark,-.57,.968,.30,.62,.064,.51);
  const window = group(scene,-.61,1.45,-.77);
  const city = skyline(T,rand);
  mesh(window,new T.PlaneGeometry(2.05,1.28),city,0,0,-.08);
  const rainfall=rainGlass(T,window,2.05,1.28,0,0,-.008);
  box(window,dark,0,-.403,0,2.08,.056,.13);
  for(const x of [-.644,.02,.52]) box(window,black,x,0,0,.043,1.31,.055);
  box(window,lilac,0,-.371,0,2.07,.004,.11);
  const glass = new T.MeshPhongMaterial({color:0x5067b0,transparent:true,opacity:.10,depthWrite:false,shininess:60});
  box(window,glass,0,0,-.013,2.07,1.31,.006);
  for (const x of [-.644,.02]) {
    box(window,dark,x,0,.032,.035,1.31,.012);
    box(window,lilac,x-.018,0,.034,.001,1.31,.011);
  }
  box(window,black,-.644,-.12,.037,.028,.146,.026);
  box(window,dark,-.604,-.096,.053,.087,.018,.023);
  box(window,gold,-.644,-.096,.071,.012,.012,.009);
  for (const y of [-.178,-.066]) cyl(window,lilac,-.644,y,.053,.003,.012).rotation.x=Math.PI/2;
  const shelf=group(scene,.417,1.05,-.534);
  box(shelf,black,0,.28,-.11,.97,1.35,.045);
  for(const x of [-.474,.474]) box(shelf,black,x,.28,.042,.019,1.35,.334);
  box(window,black,.522,0,.087,.061,1.35,.211);
  box(window,dark,0,-.702,.043,2.079,.57,.144);
  box(window,dark,0,.793,.043,2.079,.519,.144);
  for(let i=0;i<25;i++)box(shelf,i%4 ? dark:black,-.472+i*.04,.54,-.075,.028,1.38,.04);
  for(const y of [-.036,.624]) {
    box(shelf,dark,0,y,.047,.96,.049,.32);
    box(shelf,headsetLight,0,y-.014,.208,.96,.006,.004);
  }
  shade(shelf,.039,-.011,.043,.48,.34);
  shade(shelf,-.2,-.011,.129,.29,.17);
  shade(shelf,.052,.235,-.051,.48,.67,.72).rotation.x=0;
  shade(shelf,-.211,.201,-.051,.33,.4,.61).rotation.x=0;
  const speaker = group(shelf,.038,.19,.045);
  speaker.rotation.y=-.2;
  box(speaker,dark,0,.014,0,.246,.411,.218);
  for (const x of [-.091,.091]) for(const z of [-.072,.072]) box(speaker,black,x,-.196,z,.029,.013,.036);
  box(speaker,black,0,.015,.110,.233,.403,.008);
  for (const x of [-.104,.104]) for (const y of [-.17,.195]) {
    cyl(speaker,dark,x,y,.117,.007,.004).rotation.x=Math.PI/2;
    box(speaker,black,x,y,.12,.008,.001,.001).rotation.z=.83;
  }
  for (const [y,r] of [[-.067,.099],[.115,.061]]) {
    cyl(speaker,black,0,y,.112,r,.012).rotation.x=Math.PI/2;
    ring(speaker,lilac,0,y,.12,r*.88,.002);
    ring(speaker,dark,0,y,.121,r*.78,r*.077);
    ring(speaker,black,0,y,.122,r*.67,r*.027);
    ring(speaker,black,0,y,.122,r*.53,r*.019);
    cyl(speaker,mat(0x342e53),0,y,.119,r*.76,.012).rotation.x=Math.PI/2;
    mesh(speaker,new T.SphereGeometry(r*.39,24,14),black,0,y,.121).scale.z=.56;
  }
  box(speaker,ice,.087,.159,.111,.015,.006,.004);

  // 窗边收藏的唱片和调频收音机。
  const cases=[0x513c74,0x343052,0xd9ac95,0x333061,0x796697,0xafa4c0].map(c=>mat(c));
  for(let i=0;i<5;i++) {
    const x=-.427+i*.017, h=rand.range(.20,.255), w=rand.range(.085,.108);
    box(shelf,rand.pick(cases),x,h/2-.011,-.001,.016,h,w);
    box(shelf,rand.pick([dark,ivory]),x,h-.047,w/2,.013,.023,.001);
    box(shelf,gold,x,.021,w/2,.012,.002,.001);
  }
  const record = group(shelf,-.203,.208,.003);
  record.rotation.x=-.085;
  box(shelf,dark,-.203,.081,.003,.153,.019,.079);
  box(shelf,dark,-.203,.035,.003,.014,.088,.079);
  cyl(record,black,0,0,0,.124,.004).rotation.x=Math.PI/2;
  for(let r=.059;r<.123;r+=.009) ring(record,dark,0,0,.002,r,.0013);
  cyl(record,cases[2],0,0,.003,.045,.003).rotation.x=Math.PI/2;
  cyl(record,black,0,0,.005,.004,.003).rotation.x=Math.PI/2;
  const tuner=group(shelf,-.199,.04,.132);
  tuner.scale.set(.84,1,.88);
  box(tuner,dark,0,0,0,.218,.102,.153);
  box(tuner,cases[4],0,.003,.078,.206,.089,.004);
  box(tuner,black,0,.021,.081,.18,.021,.003);
  for(let i=0;i<22;i++)box(tuner, i===15 ? bright:lilac,-.077+.0072*i,.021,.083,.001,i%4===0 ? .014:.007,.002);
  for(const x of [-.064,.064])cyl(tuner,dark,x,-.018,.089,.016,.02).rotation.x=Math.PI/2;
  // 搁板灯照亮音箱，窗外的城市不随人声闪。
  const wire = x=>[x,1.745-.214*Math.sin((x+.998)*Math.PI/1.164),-.369];
  pipe(scene,black,.003,Array.from({length:13},(_,i)=>wire(-.998+i*.097)));
  // 两端挂在固定于窗楣和上层搁板的挂钩上。
  box(shelf,black,-.253,.676,.149,.015,.127,.018);
  box(window,black,-.388,.453,.401,.018,.343,.014);
  ring(window,gold,-.388,.296,.401,.012,.003);
  ring(shelf,gold,-.253,.691,.166,.012,.003);
  const bulbs = [];
  for (let i=1;i<=11;i++) {
    const [x,y,z]=wire(-.998+i*.097);
    const len=rand.range(.03,.114);
    pipe(scene,dark,.001,[[x,y,z],[x,y-len,z]]);
    star(scene,x,y-len,z,.026,bright);
    bulbs.push(glow(scene,x,y-len,z+.003,0xff9365,.173));
  }
  const purple = place(scene,new T.PointLight(0xa56aff,.47,.53),.265,1.522,-.228);
  const accent = glow(scene,.26,1.664,-.365,0xb65ffd,.51);
  const hidden = [rig.pen,rig.mug,rig.phone,rig.cup2,rig.keyboard,rig.card,rig.phoneShadow];
  let level=0, stopAt=null, night=0;
  return {
    weather({dark,rain},t) {
      city.uniforms.dark.value=dark;
      rainfall(rain,t);
      night=T.MathUtils.smoothstep(dark,.1,.9);
      ambient.intensity=.92-.37*dark;
      side.color.copy(sunset).lerp(moonlight,dark);
      side.intensity=1.55-.91*dark;
    },
    reject(on) {
      if(on) stopAt??=perf.time;
      else stopAt=null;
    },
    before(t,dt,voice=0) {
      const stopped=stopAt!==null;
      if(stopped) voice=0;
      signal.read=stopped?T.MathUtils.smoothstep(perf.time-stopAt,.69,1.55):0;
      signal.hush=T.MathUtils.damp(signal.hush||0,stopped?1:0,stopped?6:3,dt);
      level += (voice-level)*(1-Math.exp(-dt*(voice>level ? 21:13)));
      signal.time=t;
      signal.level=level;
    },
    tick(t) {
      for (const prop of hidden) if (prop) prop.visible=false;
      const pulse=.5+.5*Math.sin(t*1.41);
      headsetLight.color.setHSL(.704+.09*pulse,.78,.68+.2*level);
      purple.intensity=(.12+.18*pulse+.16*level)*(.3+.7*night);
      fill.intensity=.41+.15*pulse;
      accent.material.opacity=(.36+.53*pulse)*(.24+.76*night);
      bulbs.forEach((bulb,i)=>{bulb.material.opacity=(.72+.25*Math.sin(t*1.6+i*1.42))*(.18+.82*night);});
    }
  };
}
