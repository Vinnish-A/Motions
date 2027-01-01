// 番茄浓汤。窗外远景与瓷砖釉面贴图绘制在本地。橱柜、灶台、锅和衣装使用真实尺寸。
import * as T from 'three';
import kitchenCut, {stroke} from '../../motions/kitchen_cut.js';

function place(parent, object, x, y, z) {
  parent.add(object);
  object.position.set(x, y, z);
  return object;
}
const group = (p,x,y,z) => place(p,new T.Group(),x,y,z);
const matte = color => new T.MeshStandardMaterial({color, roughness:.74});
function mesh(p, geometry, material, x, y, z) {
  return place(p, new T.Mesh(geometry,(material.isMaterial || Array.isArray(material)) ? material : matte(material)),x,y,z);
}
const sphere = new T.SphereGeometry(1,24,16);
const cube = new T.BoxGeometry();
function oval(p,m,x,y,z,w,h,d) {
  const o = mesh(p,sphere,m,x,y,z);
  o.scale.set(w,h,d);
  return o;
}
function box(p,m,x,y,z,w,h,d) {
  const o = mesh(p,cube,m,x,y,z);
  o.scale.set(w,h,d);
  return o;
}
function jar(p,m,x,y,z,r,h,b=r) {
  return mesh(p,new T.CylinderGeometry(r,b,h,40),m,x,y,z);
}
function rim(p,m,x,y,z,r,t) {
  const o = mesh(p,new T.TorusGeometry(r,t,8,56),m,x,y,z);
  o.rotation.x = Math.PI/2;
  return o;
}
function canvas(w,h,paint) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  paint(cv.getContext('2d'));
  const map = new T.CanvasTexture(cv);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function background(c,exterior) {
  function rect(color,x,y,w,h,r=0) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x,y,w,h,r);
    c.fill();
  }
  function gradient(y,h,a,b) {
    const g = c.createLinearGradient(0,y,0,y+h);
    g.addColorStop(0,a);
    g.addColorStop(1,b);
    return g;
  }
  if(!exterior) {
    rect('#bba184',0,0,1600,900);
    for(let j=0;j<14;j++) for(let i=-1;i<14;i++) {
      const x=128*i+64*(j%2), y=j*66;
      rect('#bc987d',x,y,126,65,6);
      rect(['#f2d5af','#efd1ac','#f3d6b3','#ffdfb7'][(i*13+j*7+20)%4],x+1,y+1,124,61,6);
      rect('#ffebca',x+5,y+2,116,3,2);
    }
    rect(gradient(0,900,'#6b3823cc','#93543288'),0,0,1600,900);
    rect(gradient(145,310,'#fff4cacc','#ffca6600'),0,145,1600,310);
    // Occlusion on the backsplash traced from the rail and each hanging pan.
    c.save();
    c.filter='blur(12px)';
    rect('#5d230f77',529,300,648,16,6);
    for(const [x,r] of [[647,100],[858,80],[1012,60]]) {
      rect('#58301d65',x-10,314,26,157,13);
      rect('#58211266',x-r,440,r*2,r*2,r);
    }
    c.restore();
    return;
  }
  c.scale(1600/540,900/610);
  c.translate(-1060,0);
  rect(gradient(0,510,'#91c7c6','#fff3c1'),1060,0,610,610);
  c.save();
  c.filter='blur(4px)';
  for(let j=0;j<12;j++) {
    const x=1080+j*57,y=287+59*Math.cos(j*2);
    rect('#fef1c9cc',x,y,119,72,36);
    rect(['#f8d19b','#ffe1b7','#dfbb9c'][j%3],x,404+Math.sin(j*3)*55,76,198);
    for(let i=0;i<3;i++) rect('#bba48a',x+9,434+45*i+Math.sin(j*3)*55,32,29);
  }
  for(let i=0;i<110;i++) {
    const x=1130+450*(Math.sin(i*14.23)*.5+.5), y=543+Math.cos(i*.2)*42+Math.sin(i*2.3)*65;
    rect(['#618252','#789d55','#a9be55','#bfd574','#dbd16a'][i%5],x,y,62,54,29);
  }
  c.restore();
  rect('#ffdeb044',1060,0,610,620);
  const sun=c.createRadialGradient(1252,192,20,1252,192,560);
  sun.addColorStop(0,'#fffddf99');
  sun.addColorStop(1,'#ffe9ae00');
  rect(sun,0,0,1600,900);
}

function uniform(rig) {
  const pearl=matte(0xfff8e9), red=matte(0xbd2420), cord=matte(0x582e23);
  const hat=group(rig.nb('head'),0,.171,-.018);
  hat.rotation.z=-.065;
  jar(hat,pearl,0,.007,0,.137,.064,.128);
  rim(hat,red,0,-.017,0,.130,.004);
  oval(hat,pearl,0,.077,0,.149,.073,.143);
  for(let i=0;i<10;i++) {
    const a=i*Math.PI/5;
    oval(hat,pearl,.103*Math.cos(a),.070,.103*Math.sin(a),.063,.071+.009*Math.sin(3*a),.060);
  }
  tomato(hat,-.065,.003,.122,.018).rotation.x=.65;
  // A separate chef's placket and rolled neckerchief fit over the existing undershirt.
  const coat=group(rig.nb('upperChest'),0,0,0);
  const points=[[.153,-.181],[.163,-.17],[.162,-.11],[.158,-.055],[.152,.01],[.143,.058],[.122,.092],[.084,.120],[.045,.135]];
  const body=mesh(coat,new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),48),pearl,0,0,-.006);
  body.scale.z=1.04;
  for(const side of [-1,1]){
    for(const [y,z] of [[.024,.144],[-.025,.149],[-.075,.154],[-.125,.157]]) {
      oval(coat,cord,side*.043,y,z,.009,.009,.0055);
    }
    const scarf=oval(coat,red,side*.034,.119,.047,.034,.017,.068);
    scarf.rotation.y=-side*.35;
    scarf.rotation.x=.29;
    const end=oval(coat,red,side*.015,.074,.145,.013,.039,.009);
    end.rotation.z=side*.39;
    end.rotation.x=-.37;
  }
  oval(coat,red,0,.101,.126,.021,.022,.019);
}

function tomato(parent,x,y,z,r){
  const g=group(parent,x,y,z);
  oval(g,new T.MeshStandardMaterial({color:0xec3514,roughness:.28}),0,0,0,r,r*.89,r);
  for(let j=0;j<5;j++){
    const a=j*Math.PI*2/5;
    oval(g,0x547627,r*.24*Math.sin(a),r*.865,r*.24*Math.cos(a),r*.105,r*.065,r*.36).rotation.y=a;
  }
  return g;
}

function kitchen(scene) {
  const tile=new T.MeshStandardMaterial({map:canvas(1600,900,c=>background(c,false)),roughness:.46});
  box(scene,tile,-.675,1.34,-.60,2,.99,.035);
  const scenery=new T.MeshBasicMaterial({map:canvas(1600,900,c=>background(c,true))});
  mesh(scene,new T.PlaneGeometry(1.46,1.3),scenery,.85,1.53,-.85);
  const frame=matte(0xe2ac72);
  for(const x of [.33,.76,1.21]){
    box(scene,frame,x,1.54,-.588,.05,1.09,.104);
    box(scene,0xffefd6,x+.029,1.54,-.591,.013,1.09,.046);
  }
  box(scene,frame,.78,1.48,-.59,.86,.04,.085);
  box(scene,frame,.78,1.062,-.59,.92,.074,.23);
  box(scene,0xffe0bd,.78,1.101,-.59,.94,.012,.24);

  const brass=new T.MeshStandardMaterial({color:0xf7ae58,roughness:.38,metalness:.23});
  const walnut=matte(0x914927),stone=matte(0x294845);
  const panel=matte(0xae6033);
  const trim=matte(0xca8145);
  box(scene,walnut,-.43,1.86,-.49,1.486,.435,.248);
  for(let i=0;i<4;i++) {
    const door=group(scene,.126-.371*i,1.856,-.355);
    box(door,panel,0,0,0,.365,.421,.03);
    for(const side of [1,-1]){
      box(door,trim,.158*side,0,.025,.046,.418,.021);
      box(door,trim,0,.184*side,.025,.272,.048,.021);
      box(door,walnut,.136*side,0,.018,.008,.328,.014);
      box(door,walnut,0,.161*side,.018,.278,.008,.014);
    }
    const x=i%2? -.113:.113;
    jar(door,walnut,x,-.126,.036,.009,.038).rotation.x=Math.PI/2;
    oval(door,brass,x,-.126,.056,.021,.021,.018);
  }
  box(scene,new T.MeshBasicMaterial({color:0xffecbf}),-.435,1.634,-.387,1.435,.011,.035);
  const rail=group(scene,-.618,1.51,-.50);
  jar(rail,brass,0,0,0,.009,.79).rotation.z=Math.PI/2;
  for(const s of [-1,1]) jar(rail,walnut,.37*s,0,-.043,.03,.086).rotation.x=Math.PI/2;
  for(const [x,r,color] of [[-.207,.121,0xbc5b2a],[.06,.097,0x314541],[.24,.07,0xe2994a]]){
    const pan=group(rail,x,0,0);
    pan.rotation.z=x*.36;
    const hook=rim(pan,brass,0,-.012,0,.021,.0044);
    hook.rotation.set(0,.74,0);
    jar(pan,walnut,0,-.098,0,.014,.146);
    jar(pan,brass,0,-.141,0,.015,.026);
    const dish=group(pan,0,-.145-r,0);
    dish.rotation.x=Math.PI/2;
    jar(dish,color,0,0,0,r*.91,.055,r);
    rim(dish,brass,0,-.023,0,r,.006);
    rim(dish,color,0,.022,0,r*.84,.009);
    rim(dish,color,0,.029,0,r*.71,.002);
    oval(dish,brass,0,.028,0,r*.27,.002,r*.27);
  }
  box(scene,walnut,0,.98,-.4,3,.08,.9);
  box(scene,trim,0,1.016,-.245,3,.008,.58);
  for(let i=0;i<4;i++) {
    const h=[.193,.147,.157,.126][i];
    const g=group(scene,-.811+.127*i,1.02,-.23);
    jar(g,[stone,0xbe5d2f,0xfff6d2,stone][i],0,h/2,0,.055,h);
    jar(g,walnut,0,h+.009,0,.058,.018);
    oval(g,brass,0,h+.021,0,.013,.01,.013);
    rim(g,brass,0,h-.023,0,.055,.002);
  }
  const counter=canvas(1024,512,c=>{
    for(let i=0;i<8;i++){
      c.fillStyle=['#d99554','#d99051','#e6a662','#d68c53'][i%4];c.fillRect(0,64*i,1024,64);
      c.fillStyle='#6d351644'; c.fillRect(0,64*i,1024,3);
      for(let j=0;j<24;j++){
        c.fillStyle='#844c1f16';
        c.beginPath();
        c.ellipse(522+500*Math.sin(i+j*35),64*i+31+28*Math.cos(j*21),373,1.5,.002,0,Math.PI*2);
        c.fill();
      }
    }
  });
  box(scene,new T.MeshStandardMaterial({map:counter}),0,.976,.394,2.4,.052,.722);
}

function supper(scene,rig) {
  const soft=canvas(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#fff');
    g.addColorStop(.4,'#ffffff88');
    g.addColorStop(1,'#ffffff00');
    c.fillStyle=g;
    c.fillRect(0,0,128,128);
  });
  function shadow(x,z,w,d,y=1.004) {
    const m=new T.MeshBasicMaterial({map:soft,color:0x4e1306,transparent:true,depthWrite:false,opacity:.84});
    const shade=mesh(scene,new T.PlaneGeometry(w,d),m,x,y,z);
    shade.rotation.x=-Math.PI/2;
    return shade;
  }
  for(let i=0;i<4;i++) shadow(-.811+.127*i,-.23,.225,.21,1.021);
  const check=canvas(256,256,c=>{
    c.fillStyle='#fff1cb'; c.fillRect(0,0,256,256);
    c.fillStyle='#aa201a77';
    for(let i=0;i<8;i++) {
      c.fillRect(i*32,0,16,256);
      c.fillRect(0,i*32,256,16);
    }
  });
  const cloth=new T.MeshStandardMaterial({map:check,roughness:.99});
  box(scene,cloth,.027,1.005,.29,.291,.008,.316);
  box(scene,cloth,.022,1.012,.29,.286,.007,.31).rotation.y=.04;
  shadow(.014,.34,.315,.182,1.017);
  shadow(.10,.36,.145,.155,1.017);
  const cutting=group(scene,.029,1.003,.342);
  box(cutting,0xc38c52,0,.013,0,.304,.026,.358);
  const grain=canvas(768,1024,c=>{
    c.fillStyle='#e8b97c';c.fillRect(0,0,768,1024);
    for(let i=0;i<500;i++){
      c.fillStyle=i%2?'#ffe58833':'#9b492424';
      c.beginPath();
      c.ellipse(383+380*Math.sin(i*56),516+506*Math.cos(i*33),.8,55,Math.sin(i)*.005,0,Math.PI*2);
      c.fill();
    }
    for(let i=0;i<84;i++) {
      c.fillStyle=i%2?'#fff2bf77':'#70300a55';
      c.beginPath();
      c.ellipse(502+108*Math.cos(i*19),502+180*Math.sin(i*.8),123,.88,Math.sin(i)*.25,0,Math.PI*2);
      c.fill();
    }
  });
  box(cutting,new T.MeshStandardMaterial({map:grain}),0,.027,0,.304,.002,.358);
  for(let i=-5;i<=5;i++) box(cutting,0xd7a56c,.027*i,.028,0,.001,.0003,.358);

  const knife=group(scene,-.051,1.031,.352);
  const blade=canvas(256,128,c=>{
    const g=c.createLinearGradient(0,0,37,128);
    ['#667182','#cfd2d9','#a6acb8','#f8e0b9','#938574'].forEach((col,i)=>g.addColorStop(i/4,col));
    c.fillStyle=g;c.fillRect(0,0,256,128);
    c.fillStyle='#fff';c.fillRect(0,121,256,7);
  });
  box(knife,new T.MeshStandardMaterial({map:blade,roughness:.32}),.146,.034,0,.172,.068,.002);
  const handle=jar(knife,0x552a21,0,.060,0,.012,.124);
  handle.rotation.z=Math.PI/2;
  for (const x of [-.058,.054]) jar(knife,0xc0babb,x,.060,0,.013,.011).rotation.z=Math.PI/2;
  const hole=oval(knife,0x514a4b,.218,.055,.001,.005,.005,.001);
  hole.name='knife_rivet';
  const disc=new T.CylinderGeometry(.021,.021,1,48);
  disc.rotateX(Math.PI/2);
  const skin=canvas(256,192,c=>{
    c.fillStyle='#f67311';
    c.fillRect(0,0,256,192);
    for(let i=0;i<64;i++){
      c.fillStyle=i%2?'#c3551144':'#fbb92688';
      c.fillRect(128+120*Math.sin(i*37),92+90*Math.cos(i*31),i%12+4,2);
    }
  });
  const flesh=canvas(256,256,c=>{
    const g=c.createRadialGradient(128,128,22,128,128,128);
    ['#ffae46','#fda536','#ffdb7c','#fe8d25','#ff8d15','#ffc03c','#f47b15'].forEach((col,i)=>g.addColorStop([0,.19,.29,.34,.68,.95,1][i],col));
    c.fillStyle=g;c.fillRect(0,0,256,256);
    c.translate(128,128);
    for(let i=0;i<60;i++) {
      c.rotate(.1047);
      c.fillStyle='#ffec9744';c.fillRect(0,42,1+i%5,4+i%17);
    }
  });
  const carrotSkin=new T.MeshStandardMaterial({map:skin});
  const orange=new T.MeshStandardMaterial({map:flesh});
  function carrot() {
    const piece=group(scene,.091,1.052,.35);
    mesh(piece,disc,[carrotSkin,orange,orange],0,0,0);

    return piece;
  }
  const root=carrot();
  const standby=carrot();
  standby.scale.z=.12;
  standby.position.set(.266,1.052,.279);
  box(scene,0xc68c50,.262,1.016,.209,.153,.030,.319);
  box(scene,0x31514c,.262,1.09,.110,.153,.014,.134);
  for(const side of [-1,1])box(scene,0x31514c,.262+.072*side,1.056,.110,.009,.056,.134);
  for(const x of [.218,.312]){
    const spare=carrot();
    spare.scale.z=.12;
    spare.position.set(x,1.052,.279);
  }
  // A narrow catch pan tucked under the front lip of the board.
  const tray=matte(0x25483f);
  box(scene,tray,.04,1.009,.567,.268,.012,.091);
  box(scene,tray,.04,1.041,.615,.268,.078,.009);
  for(const side of [-1,1])box(scene,tray,.04+.131*side,1.041,.57,.009,.078,.094);
  box(scene,0xf2d588,.04,1.08,.615,.269,.005,.01);
  // The slices land in a fan along the flat of the cleaver. Neighbours overlap by one layer.
  const landing=[
    [-.047,.477,0],[.012,.49,0],[-.006,.475,1],[.061,.481,0],
    [.108,.481,0],[.076,.464,1],[.029,.455,0],[-.021,.439,0],
    [.004,.444,1],[.103,.420,0],[.057,.416,0],[.081,.419,1]
  ];
  const cuts=landing.map(carrot);
  const shade=shadow(.091,.276,.081,.19,1.0315);
  const reflections=cuts.map(()=>shadow(.091,.4,.072,.064,1.0315));
  const leftPalmShade=shadow(.113,.27,.15,.163,1.0315);
  const knifeShade=shadow(.04,.352,.31,.043,1.0315);
  const palm=rig.effectorWorld('R','palm');
  const steel=matte(0x282633), enamel=new T.MeshStandardMaterial({color:0xc73612,roughness:.23});
  const pot=group(scene,-.292,1.003,.476);
  shadow(-.292,.476,.63,.57);
  box(pot,steel,0,.018,0,.324,.034,.31);
  box(pot,0x7b4231,0,.034,0,.321,.009,.31);
  jar(pot,steel,0,.041,0,.127,.017);
  jar(pot,0xb39c84,0,.046,0,.094,.022);
  // Support lugs carry the weight of the pot over the burner.
  for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]) {
    const support=group(pot,0,0,0);
    support.rotation.y=angle;
    box(support,steel,0,.048,.106,.014,.03,.049);
  }
  const fire=new T.MeshBasicMaterial({color:0x80eafa});
  rim(pot,fire,0,.055,0,.10,.008);
  const profile=[[.001,.061],[.11,.061],[.13,.065],[.143,.081],[.15,.175],[.155,.18],[.151,.184],[.144,.181],[.142,.16]];
  mesh(pot,new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),56),enamel,0,0,0);
  rim(pot,steel,0,.18,0,.152,.004);
  rim(pot,0xffedca,0,.181,0,.145,.003);
  for(const s of [-1,1]){
    rim(pot,enamel,s*.155,.154,0,.041,.011).scale.set(.95,1.42,1);
  }
  const trim=new T.MeshStandardMaterial({color:0xff7440,roughness:.36});
  rim(pot,trim,0,.167,0,.150,.0016);
  rim(pot,trim,0,.146,0,.149,.0012);
  const broth=group(pot,0,.171,0);
  const soup=canvas(512,512,c=>{
    const g=c.createRadialGradient(256,256,50,256,256,258);
    g.addColorStop(0,'#e64411');g.addColorStop(.72,'#f15415');
    g.addColorStop(.93,'#e33b05');g.addColorStop(1,'#b52703');
    c.fillStyle=g;c.fillRect(0,0,512,512);
    c.translate(256,256);
    // Lentils of oil and froth collect around the circumference.
    for(let i=0;i<760;i++){
      c.rotate(2.4);
      const y=i%3?233+17*Math.cos(i*18):217*Math.sin(i*71);
      c.fillStyle=i%4?'#ffcf584d':'#8b29085b';
      c.beginPath();c.ellipse(0,y,2+i%6,1+i%5,0,0,2*Math.PI);c.fill();
    }
    c.lineWidth=5;c.strokeStyle='#ffb94288';c.beginPath();
    for(let i=0;i<=380;i++) {
      const a=i*.05, r=i*.55+11*Math.sin(a*4);
      c.lineTo(r*Math.cos(a),r*Math.sin(a));
    }
    c.stroke();
  });
  jar(broth,new T.MeshStandardMaterial({map:soup,roughness:.24}),0,-.003,0,.143,.008);
  const leaves=matte(0x65a634);
  const crustMap=canvas(128,128,c=>{
    c.fillStyle='#e39a48';c.fillRect(0,0,128,128);
    for(let i=0;i<148;i++) {
      c.fillStyle=i%3?'#ffdda683':'#91483263';
      c.fillRect(64+64*Math.cos(i*12),64+64*Math.sin(i*7),2+i%10,3+i%8);
    }
  });
  const croutons=new T.MeshStandardMaterial({map:crustMap});
  const cream=matte(0xffedd1);
  const garnish=[];
  for(let i=0;i<38;i++){
    const a=i*2.4+.3*Math.sin(i*3),r=.0175*Math.sqrt(i+1);
    const x=r*Math.sin(a),z=r*Math.cos(a);
    const cluster=group(broth,x,0,z);
    garnish.push(cluster);
    if(i%3===0)box(cluster,croutons,0,.002,0,.019,.013,.018).rotation.set(.42,a,.32);
    else if(i%3===1) {
      cluster.rotation.y=a;
      oval(cluster,leaves,0,.003,0,.007,.003,.014);
      oval(cluster,0x9bbd38,0,.0055,0,.0006,.0007,.011);
    } else oval(cluster,cream,0,.002,0,.005,.002,.008).rotation.y=a;
  }
  const steam=Array.from({length:16},()=>place(pot,new T.Sprite(new T.SpriteMaterial({
    map:soft,transparent:true,depthWrite:false,opacity:.32
  })),0,0,0));
  const bubbles=Array.from({length:27},(_,i)=>{
    const a=i*2.4,r=.025*Math.sqrt(i+1);
    return oval(broth,0xffac44,r*Math.sin(a),.003,r*Math.cos(a),.007,.007,.007);
  });

  // Kitchen garden and chopping block
  shadow(.593,.245,.37,.28);
  const herb=group(scene,.593,1.002,.245);
  jar(herb,0xffedcd,0,.072,0,.09,.144,.064);
  rim(herb,0x659378,0,.125,0,.09,.008);
  jar(herb,0x513128,0,.14,0,.086,.01);
  for(let i=0;i<9;i++){
    const a=i*2.4,h=.19+.048*Math.cos(a*3);
    const stem=group(herb,.044*Math.cos(a),.132,.04*Math.sin(a));
    stem.rotation.set(.45*Math.sin(a),0,-.46*Math.cos(a));
    jar(stem,leaves,0,h/2,0,.002,h);
    for(let j=0;j<6;j++){
      const arc=a+j*2.7;
      const leaf=group(stem,0,h-j*.024,0);
      leaf.rotation.set(0,arc,0);
      oval(leaf,j>2?0x47701e:0x80aa31,.036,.01,0,.043,.008,.023).rotation.z=.31;
    }
  }
  shadow(.374,.495,.62,.4);
  const board=group(scene,.401,1.002,.487);
  board.rotation.y=.12;
  box(board,0xd78c47,0,.013,0,.425,.026,.209);
  box(board,0xe7b264,0,.026,0,.425,.004,.209);
  const bread=group(board,.052,.074,-.018);
  bread.rotation.y=-.27;
  const crust=canvas(512,256,c=>{
    const g=c.createLinearGradient(0,0,0,256);
    ['#ffe093','#ce7523','#99441a','#f4a347','#ae501a'].forEach((color,i)=>g.addColorStop(i/4,color));
    c.fillStyle=g;
    c.fillRect(0,0,512,256);
    for(let i=0;i<480;i++) {
      c.fillStyle=i%3===0?'#71330d77':'#fff5b455';
      c.beginPath();
      c.ellipse(255+255*Math.sin(i*14.8),125+119*Math.cos(i*7.52),i%3+1,1,i,0,Math.PI*2);
      c.fill();
    }
  });
  oval(bread,new T.MeshStandardMaterial({map:crust,roughness:.87}),0,0,0,.136,.061,.071);
  for(let i=-1;i<=1;i++){
    const slash=oval(bread,0xffce72,.055*i,.034,0,.016,.029,.052);
    slash.rotation.set(.09,.34,-i*.2);
  }
  for(const [x,z,r] of [[-.148,.006,.05],[-.074,.052,.035],[-.16,.068,.023]]){
    const fruit=tomato(board,x,.028+.89*r,z,r);
    fruit.rotation.z=x*3.1;
    shadow(.401+x,z+.487,r*3.5,r*3,1.032);
  }
  shadow(.457,.469,.37,.21,1.032);
  // Tasting spoon on the near corner of the worktop, clear of her fingers.
  const spoon=group(scene,-.554,1.007,.418);
  spoon.rotation.y=.36;
  const cherry=matte(0x984421);
  oval(spoon,cherry,0,.011,-.106,.034,.015,.056);
  oval(spoon,0x643120,0,.022,-.106,.027,.005,.042);
  jar(spoon,cherry,0,.009,.033,.009,.205,.013).rotation.x=-Math.PI/2;
  oval(spoon,cherry,0,.009,.136,.013,.009,.012);
  shadow(-.591,.318,.113,.18).rotation.z=.36;
  shadow(-.54,.459,.058,.298).rotation.z=.36;

  // Slanting sunlight across the back counter. The window mullion cuts the bright patch.
  const sun=canvas(256,256,c=>{
    c.filter='blur(6px)';
    c.fillStyle='#fff4b9';
    c.transform(1,0,-.4,1,84,0);
    for(const x of [0,98]) c.fillRect(x,0,87,256);
  });
  mesh(scene,new T.PlaneGeometry(1.34,.50),new T.MeshBasicMaterial({
    map:sun, transparent:true,opacity:.32,depthWrite:false
  }),.55,1.022,-.208).rotation.x=-Math.PI/2;
  return t=>{
    const {u,feed,pick,reach}=stroke(t);
    rig.effectorWorld('R','palm',palm);
    knife.position.set(palm.x,Math.max(1.031,palm.y-.073),palm.z+.015);
    knifeShade.position.z=knife.position.z;
    knifeShade.material.opacity=.58-4.7*(knife.position.y-1.031);
    const total=Math.min(12,Math.floor(u+.28));
    const advance=Math.min(12,Math.floor(u)+feed);
    const rear=.231+advance*.010;
    const front=.351+(advance-total)*.010;
    leftPalmShade.position.z=.251+.01*feed;
    leftPalmShade.material.opacity=.45*(1-reach)*(1-pick);
    root.position.set(.091,1.052,(rear+front)/2);
    root.visible=total<12;
    root.scale.z=Math.max(.0001,front-rear);
    standby.visible=u<13.65 || u>14.2;
    standby.position.z=.279-(u>14.2?.167*(1-T.MathUtils.smoothstep(u,14.2,15.25)):0);
    if(u>=13.65){
      root.visible=true;
      root.scale.z=.12;
      const hand=rig.effectorWorld('L','palm');
      root.position.set(hand.x-.022,1.052+.089*pick,.291-.012*reach-.041*pick);
    } else root.position.x=.091;
    shade.visible=root.visible;
    shade.position.x=root.position.x;
    shade.position.z=root.position.z;
    shade.scale.y=root.scale.z/.19;
    shade.material.opacity=.68*(1-pick);
    cuts.forEach((piece,i)=>{
      const age=u-i-.72;
      const falling=T.MathUtils.smoothstep(age,0,.18);
      const slide=T.MathUtils.smoothstep(age,.06,.36);
      const [endX,endZ,layer]=landing[i];
      const x=.091+(endX-.091)*slide;
      const z=.357+.021*Math.sin(falling*Math.PI/2)+(endZ-.378)*slide;
      const angle=falling*Math.PI/2;
      piece.visible=reflections[i].visible=age>=0 && u<13.47;
      piece.scale.z=.010;
      piece.rotation.set(angle,0,Math.sin(i*31)*slide);
      piece.position.set(x,1.031+.021*Math.cos(angle)+.005*Math.sin(angle)+.016*Math.sin(slide*Math.PI)+.010*layer*slide,z);
      if(u>12.3 && u<13.47){
        const push=Math.max(0,knife.position.z+.023-z);
        piece.position.z=Math.min(.568,z+push*(1+.55*(z-.41)));
        const edge=T.MathUtils.smoothstep(u,13.12,13.42);
        piece.position.z+=(.57-piece.position.z)*edge;
        const drop=T.MathUtils.smoothstep(piece.position.z,.546,.57);
        piece.position.y+=.014*push-.044*drop;
        piece.rotation.x+=drop*.6;
        reflections[i].visible=drop<.6 && u<13.47;

      }
      reflections[i].position.set(x,1.0315,piece.position.z);
    });
    fire.color.setRGB(.12,.54+Math.sin(11*t)*.08,.97);
    broth.rotation.y=.15*Math.sin(t*.56);
    garnish.forEach((piece,i)=>{
      piece.position.y=.0018*Math.sin(t*(2+.2*(i%4))+i*37);
      piece.rotation.z=.18*Math.sin(2.9*t+i*5);
    });
    bubbles.forEach((b,i)=>{
      const u=(i*.402+t*(.73+(i%7)*.14))%1;
      const r=(.003+i%4*.002)*Math.sin(u*Math.PI);
      b.scale.set(r,.8*r,r);
    });
    steam.forEach((s,i)=>{
      const u=(t*.38+i/16)%1;
      s.position.set(.049*(i%2 ? -1:1)+.02*Math.sin(i%2*3+u*9+t)-.077*u,.184+.35*u,.058*Math.cos(i*3.5));
      s.scale.set(.039+u*.102,.086+u*.16,1);
      s.material.opacity=.30*Math.sin(Math.PI*u);
    });
  };
}

export function setup({scene,camera,rig,perf,onChop}){
  camera.position.set(0,1.66,1.935);
  camera.lookAt(0,1.268,0);
  camera.updateMatrixWorld();
  scene.add(new T.HemisphereLight(0xece7ff,0xbd8e79,1.34));
  place(scene,new T.DirectionalLight(0xffead1,2.02),1.6,2,.36);
  place(scene,new T.DirectionalLight(0xfffaff,.72),-.65,1,1);
  place(scene,new T.PointLight(0xffedb8,.47,1.3,1.7),.71,1.68,-.33);
  kitchen(scene);
  const simmer=supper(scene,rig);
  uniform(rig);
  perf.setActivity('reading');
  perf.penInHand=false;
  let target, time=0, prev=0;
  const shots=[
    [[0,1.66,1.935],[0,1.268,0]],
    [[.162,1.584,.79],[.045,1.065,.366]],
    [[-.271,1.555,.804],[-.306,1.159,.476]],
  ];
  const sights=[camera.position.clone(),new T.Vector3(.089,1.07,.352),new T.Vector3(-.20,1.22,.48)];
  perf.play(kitchenCut.name,{clock:()=>time});
  return {
    shots:['直播','案板','锅内'],
    setShot(index){
      const [position,aim]=shots[index];
      camera.position.set(...position);
      camera.lookAt(...aim);
      camera.updateMatrixWorld();
    },
    before(t){
      time=t;
      const u=t%16;
      const next=u<14.9?1:u<15.48?2:0;
      if(next===target) return;
      target=next;
      perf.gaze(sights[next],{hold:Infinity,follow:.40,slow:.23});
      if(next===0) perf.expression('warm_smile',.25,650,2800);
    },
    tick(t){
      rig.keyboard.visible=rig.mug.visible=rig.phone.visible=rig.pen.visible=false;
      simmer(t);
      const beat=Math.floor(t+.28+1e-6)-1;
      if(prev>0 && t-prev<.35 && beat%16<12 && prev<beat+.72-1e-6) onChop?.();
      prev=t;
    }
  };
}
