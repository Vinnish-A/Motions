// 番茄浓汤。窗外远景与瓷砖釉面贴图绘制在本地。橱柜、灶台、锅和衣装使用真实尺寸。
import * as T from 'three';
import {rainGlass,windowView} from './weather.js';
import {lighting,kitchenWood,tailor,carrotSurface,tomatoSoup,leafGeometry,sourdough,cherryTomato} from './kitchen-art.js';
import kitchenCut, {stroke,cutsAt} from '../../motions/kitchen_cut.js';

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

function background(c,sky) {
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
  if(!sky) {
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
  // 三次曝光共用房顶、树枝和窗户的位置。越晚，越多邻居开灯。
  c.scale(c.canvas.width/540,c.canvas.height/610);
  c.translate(-1060,0);
  rect(gradient(0,450,sky.top,sky.horizon),1060,0,540,610);
  c.save();
  c.filter='blur(11px)';
  for(let j=0;j<12;j++) {
    const x=1030+j*57,y=290+59*Math.cos(j*2);
    rect(sky.cloud,x-60,y-92,206,28,14);
    rect(sky.far,x,y,76,260);
    for(let i=0;i<3;i++)rect(sky.side,x+8,y+15+i*40,28,16);
  }
  c.restore();
  let seed=137;
  const noise=()=>(seed=seed*16807%2147483647)/2147483647;
  for (let j=0;j<8;j++){
    const x=1050+74*j,y=328+49*Math.cos(j*2.1);
    rect(sky.wall,x,y,72,275);
    rect(sky.roof,x-2,y,76,8);
    rect(sky.side,x+44,y+8,28,264);
    for (let k=0;k<6;k++) for (let a=0;a<3;a++){
      const lit=noise()<sky.occupancy;
      rect(lit?'#ffe0a8':sky.pane,x+7+a*21,y+16+k*31,12,19);
    }
  }
  for (const [ox,oy,r] of [[1208,490,131],[1307,451,92],[1420,484,141],[1553,339,117]]){
    for(let i=0;i<650;i++){
      const a=noise()*Math.PI*2, d=r*Math.sqrt(noise());
      const y=d*Math.sin(a);
      c.fillStyle=sky.leaves[(y<0?0:2)+(noise()>.5?0:1)];
      c.beginPath(); c.ellipse(ox+d*Math.cos(a),oy+y,5+noise()*12,3+noise()*4,a,0,Math.PI*2); c.fill();
    }
  }
  c.resetTransform();c.filter='blur(3px)';c.drawImage(c.canvas,0,0);
}

function uniform(rig) {
  const pearl=matte(0xfff8e9), red=matte(0xbd2420), cord=matte(0x582e23);
  const hat=group(rig.nb('head'),0,.171,-.018);
  hat.rotation.z=-.065;
  jar(hat,pearl,0,.007,0,.137,.064,.128);
  rim(hat,red,0,-.017,0,.130,.004);
  tomato(hat,-.065,.003,.122,.018).rotation.x=.65;
  // A separate chef's placket and rolled neckerchief fit over the existing undershirt.
  const coat=group(rig.nb('upperChest'),0,0,0);
  tailor(hat,coat,pearl,red);
  for(const side of [-1,1]){
    for(const [y,z] of [[.024,.144],[-.025,.149],[-.075,.154],[-.125,.157]]) {
      oval(coat,cord,side*.043,y,z,.009,.009,.0055);
    }
  }
  oval(coat,red,0,.101,.126,.021,.022,.019);
}

function tomato(parent,x,y,z,r){
  const g=group(parent,x,y,z);
  cherryTomato(g,r);
  return g;
}

function kitchen(scene,wood) {
  const tile=new T.MeshStandardMaterial({map:canvas(1600,900,c=>background(c)),roughness:.34});
  box(scene,tile,-.675,1.34,-.60,2,.99,.035);
  const view=sky=>canvas(810,915,c=>background(c,sky));
  const scenery=windowView(T,
    view({top:'#a495a6', horizon:'#ffd5a0', cloud:'#ffd9ac5a', far:'#c09d91',wall:'#dbb18d',
      roof:'#ac6e5f',side:'#b69280',pane:'#908884',occupancy:.04,leaves:['#a3aa67bb','#8a954ebd','#676f44c9','#46613bae']}),
    view({top:'#484974',horizon:'#eb9894',cloud:'#b5788877',far:'#786784',wall:'#595374',
      roof:'#534565',side:'#433d5b',pane:'#36354e',occupancy:.27,leaves:['#414363bb','#434058bd','#30354dc9','#283443ae']}),
    view({top:'#0c142d',horizon:'#344876',cloud:'#44588933',far:'#273252',wall:'#192843',
      roof:'#1d2338',side:'#131d3a',pane:'#091128',occupancy:.46,leaves:['#1a2e47bb','#15243bbd','#0a172cc9','#081026ae']}));
  const droplets=rainGlass(T,scene,.86,.99,.78,1.59,-.64);
  mesh(scene,new T.PlaneGeometry(1.46,1.3),scenery,.85,1.53,-.85);
  const frame=matte(0xe2ac72);
  for(const x of [.33,.76,1.21]){
    box(scene,frame,x,1.54,-.588,.05,1.09,.104);
    box(scene,0xffefd6,x+.029,1.54,-.591,.013,1.09,.046);
  }
  box(scene,frame,.78,1.48,-.59,.86,.04,.085);
  box(scene,frame,.78,1.062,-.59,.92,.074,.23);
  box(scene,0xffe0bd,.78,1.101,-.59,.94,.012,.24);

  const brass=new T.MeshStandardMaterial({color:0xf7ae58,roughness:.3,metalness:.4});
  for(const y of [1.453,1.508])box(scene,0xeac799,.78,y,-.545,.85,.008,.024);
  for (const x of [.36,.73,.79]) box(scene,0xeac799,x,1.49,-.545,.008,.762,.024);
  const walnut=wood([1.22,1.32,1.4]),stone=matte(0x294845);
  const panel=wood([1.92,2.25,2.2],.7,.9,.31);
  const trim=wood([2.52,3.31,3.2],.82,.92,.08);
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
  box(scene,wood([3.25,4.12,4.7],2,.7),0,.976,.394,2.4,.052,.722);
  // 后排橱柜上的窗棂影在傍晚先褪去。
  const sun=canvas(256,256,c=>{
    c.filter='blur(6px)';
    c.fillStyle='#fff4b9';
    c.transform(1,0,-.4,1,84,0);
    for(const x of [0,98]) c.fillRect(x,0,87,256);
  });
  const reflection=mesh(scene,new T.PlaneGeometry(1.34,.50),new T.MeshBasicMaterial({
    map:sun, transparent:true,opacity:.16,depthWrite:false
  }),.55,1.022,-.208);
  reflection.rotation.x=-Math.PI/2;
  return ({dark,rain},t)=>{
    scenery.uniforms.dark.value=dark;
    reflection.material.opacity=.16*(1-dark)**3;
    droplets(rain,t);
  };
}

function supper(scene,rig,wood) {
  const soft=canvas(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#fff');
    g.addColorStop(.4,'#ffffffbd');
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
  // A forged blade tapers into a polished bevel. The outer curve rolls onto the board last.
  const steelMap=canvas(512,256,c=>{
    const g=c.createLinearGradient(0,0,54,256);
    ['#dde1ed','#afb2bb','#c4c0bd','#ece5d8','#a5a4a6'].forEach((col,i)=>g.addColorStop(i/4,col));
    c.fillStyle=g;c.fillRect(0,0,512,256);
    for(let i=0;i<260;i++){
      c.fillStyle=i%2?'#ffffff22':'#33425510';
      c.fillRect(255+242*Math.sin(12*i),127+128*Math.cos(39*i),1,20+i%60);
    }
  });
  const forged=new T.MeshStandardMaterial({map:steelMap,metalness:.55,roughness:.25});
  const bevel=new T.MeshStandardMaterial({color:0xf8f5eb,roughness:.18,metalness:.38});
  const profile2D=new T.Shape();
  profile2D.moveTo(.059,.06);profile2D.lineTo(.059,.015);
  profile2D.quadraticCurveTo(.059,.003,.064,.003);
  profile2D.lineTo(.173,.003);
  profile2D.quadraticCurveTo(.208,.003,.229,.013);
  profile2D.lineTo(.229,.058);
  profile2D.quadraticCurveTo(.229,.065,.222,.065);
  profile2D.lineTo(.059,.065);
  profile2D.closePath();
  const eye=new T.Path();
  eye.absarc(.217,.053,.0039,0,Math.PI*2,false);
  profile2D.holes.push(eye);
  const shape=new T.ExtrudeGeometry(profile2D,{depth:.0016,bevelSize:.0004,bevelThickness:.0004,bevelSegments:2});
  const uv=shape.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,(uv.getX(i)-.059)/.17,uv.getY(i)/.065);
  mesh(knife,shape,forged,0,0,-.0008);
  const edge=new T.Shape();
  edge.moveTo(.062,.003); edge.lineTo(.064,0);edge.lineTo(.173,0);
  edge.quadraticCurveTo(.207,0,.229,.013);edge.quadraticCurveTo(.208,.005,.173,.005);
  edge.lineTo(.062,.005);edge.closePath();
  mesh(knife,new T.ExtrudeGeometry(edge,{depth:.0008,bevelEnabled:false}),bevel,0,0,-.0004);
  const handle=jar(knife,new T.MeshStandardMaterial({color:0x472118,roughness:.45}),0,.060,0,.010,.121,.011);
  handle.rotation.z=Math.PI/2;
  for(const x of [-.058,.054]) jar(knife,forged,x,.060,0,.011,.008).rotation.z=Math.PI/2;
  for(const x of [-.046,.043])oval(knife,bevel,x,.06,.010,.0024,.0024,.001).name='knife_rivet';
  const {disc,carrotSkin,orange}=carrotSurface();
  function carrot() {
    const piece=group(scene,.091,1.052,.35);
    mesh(piece,disc,[carrotSkin,orange,orange],0,0,0);

    return piece;
  }
  const root=carrot();
  root.name="kitchen_carrot";
  const standby=carrot();
  standby.scale.z=.12;
  standby.position.set(.266,1.052,.279);
  box(scene,wood([5.95,7.69,6.12],.31,.46,.52),.262,1.016,.209,.153,.030,.319);
  box(scene,0x31514c,.262,1.09,.110,.153,.014,.134);
  for(const side of [-1,1])box(scene,0x31514c,.262+.072*side,1.056,.110,.009,.056,.134);
  for(const x of [.218,.312]){
    const spare=carrot();
    spare.scale.z=.12;
    spare.position.set(x,1.052,.279);
  }
  // A narrow catch pan tucked under the front lip of the board.
  const tray=new T.MeshStandardMaterial({color:0x355c54,metalness:.25,roughness:.29});
  box(scene,tray,.04,1.009,.567,.268,.012,.091);
  box(scene,tray,.04,1.041,.615,.268,.078,.009);
  for(const side of [-1,1])box(scene,tray,.04+.131*side,1.041,.57,.009,.078,.094);
  box(scene,0xf2d588,.04,1.08,.615,.269,.005,.01);
  for (const x of [-.079,.159]) {
    jar(scene,0xb49659,x,1.066,.620,.003,.002).rotation.x=Math.PI/2;
    box(scene,0x1a3532,x,1.042,.619,.012,.048,.003);
  }
  box(scene,0x1b403a,.04,1.021,.619,.251,.003,.003);
  // The slices land in a fan along the flat of the cleaver. Neighbours overlap by one layer.
  const landing=[
    [-.045,.481,0],[.010,.491,0],[-.017,.481,1],[.061,.481,0],
    [.11,.483,0],[.076,.464,1],[.026,.444,0],[-.025,.43,0],
    [-.001,.437,1],[.103,.429,0],[.060,.411,0],[.081,.419,1]
  ];
  const cuts=landing.map(carrot);
  const shade=shadow(.091,.276,.081,.19,1.0315);
  const reflections=cuts.map(()=>shadow(.091,.4,.072,.064,1.0315));
  const leftPalmShade=shadow(.113,.27,.15,.163,1.0315);
  const knifeShade=shadow(.04,.352,.31,.043,1.0315);
  const grip=new T.Vector3();
  const steel=matte(0x282633), enamel=new T.MeshStandardMaterial({color:0xc73612,roughness:.23});
  const pot=group(scene,-.292,1.003,.476);
  shadow(-.292,.476,.63,.57);
  box(pot,steel,0,.018,0,.324,.034,.31);
  box(pot,new T.MeshStandardMaterial({color:0x333539,metalness:.51,roughness:.36}),0,.034,0,.321,.009,.31);
  jar(pot,steel,0,.041,0,.127,.017);
  for(const side of [-1,1]){
    box(pot,steel,.139*side,.038,.122,.018,.009,.044);
    jar(pot,0xa89171,.139*side,.043,.123,.004,.002);
  }
  const dial=jar(pot,steel,.112,.02,.156,.014,.028);
  dial.rotation.x=Math.PI/2;
  box(pot,0xfbf4df,.112,.028,.17,.002,.008,.001);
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
  const stir=tomatoSoup(broth);
  const leaves=matte(0x5f941a);
  leaves.side=T.DoubleSide;
  const mint=leafGeometry();
  const crustMap=canvas(128,128,c=>{
    c.fillStyle='#e39a48';c.fillRect(0,0,128,128);
    for(let i=0;i<148;i++) {
      c.fillStyle=i%3?'#ffdda683':'#91483263';
      c.fillRect(64+64*Math.cos(i*12),64+64*Math.sin(i*7),2+i%10,3+i%8);
    }
  });
  const croutons=new T.MeshStandardMaterial({map:crustMap});
  const cream=new T.MeshStandardMaterial({color:0xffcb83,roughness:.32});
  const garnish=[];
  for(let i=0;i<38;i++){
    const a=i*2.4+.3*Math.sin(i*3),r=.0175*Math.sqrt(i+1);
    const x=r*Math.sin(a),z=r*Math.cos(a);
    const cluster=group(broth,x,0,z);
    garnish.push(cluster);
    if(i%3===0)box(cluster,croutons,0,.001,0,.016+.006*Math.sin(a),.012,.019).rotation.set(.32*Math.sin(i),a,.29);
    else if(i%3===1) {
      cluster.rotation.y=a;
      mesh(cluster,mint,leaves,0,.002,0).scale.set(.013,.008,.007);
      oval(cluster,0x9bbd38,0,.0046,0,.01,.0004,.00035);
    } else oval(cluster,cream,0,.0015,0,.004,.0015,.006).rotation.y=a;
  }
  const steam=Array.from({length:16},()=>place(pot,new T.Sprite(new T.SpriteMaterial({
    map:soft,transparent:true,depthWrite:false,opacity:.32
  })),0,0,0));
  const oil=new T.MeshStandardMaterial({color:0xe86c15,roughness:.135,envMapIntensity:1.94});
  const bubbles=Array.from({length:27},(_,i)=>{
    const a=i*2.4,r=.025*Math.sqrt(i+1);
    return oval(broth,oil,r*Math.sin(a),.003,r*Math.cos(a),.007,.007,.007);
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
      const basil=mesh(leaf,mint,j>2?0x36591e:0x76a133,.034,.01,0);
      basil.material.side=T.DoubleSide;
      basil.scale.set(.041+.004*Math.cos(j),.046,.025);
      basil.rotation.set(.37*Math.cos(j*3.1),0,.35*Math.sin(j*2));
      const mid=oval(leaf,0x9baa38,.034,.026,0,.027,.0009,.00065);
      mid.rotation.z=basil.rotation.z;
    }
  }
  shadow(.374,.495,.62,.4);
  const board=group(scene,.401,1.002,.487);
  board.rotation.y=.12;
  box(board,wood([2.22,2.77,2.93]),0,.013,0,.425,.026,.209);
  box(board,wood([5.68,7.54,6.5],.5,.32,.14),0,.026,0,.425,.004,.209);
  const bread=group(board,.052,.074,-.018);
  bread.rotation.y=-.27;
  sourdough(bread);
  for(const [x,z,r] of [[-.148,.006,.05],[-.074,.052,.035],[-.16,.068,.023]]){
    const fruit=tomato(board,x,.028+.89*r,z,r);
    fruit.rotation.z=x*3.1;
    shadow(.401+x,z+.487-.12*x,r*3.5,r*3,1.032);
  }
  shadow(.457,.469,.37,.21,1.032);
  // Tasting spoon on the near corner of the worktop, clear of her fingers.
  const spoon=group(scene,-.554,1.007,.418);
  spoon.rotation.y=.36;
  const cherry=wood([1.95,1.72,1.42],.12,.5);
  oval(spoon,cherry,0,.011,-.106,.034,.015,.056);
  oval(spoon,0x643120,0,.022,-.106,.027,.005,.042);
  jar(spoon,cherry,0,.009,.033,.009,.205,.013).rotation.x=-Math.PI/2;
  oval(spoon,cherry,0,.009,.136,.013,.009,.012);
  shadow(-.591,.318,.113,.18).rotation.z=.36;
  shadow(-.54,.459,.058,.298).rotation.z=.36;

  return (phase,t,rest)=>{
    const {u,feed,pick,reach,angle,total,load}=stroke(phase,rest);
    rig.nb('rightHand').localToWorld(grip.set(-.057,-.027,-.002));
    knife.rotation.z=angle;
    const minY=1.031-.173*Math.sin(angle);
    knife.position.set(grip.x+.060*Math.sin(angle),Math.max(minY,grip.y-.060*Math.cos(angle)),grip.z);
    knifeShade.position.set(knife.position.x+.104,1.0315,knife.position.z);
    knifeShade.material.opacity=Math.max(.04,.58-6*(knife.position.y-minY));
    const advance=total+feed;
    const rear=.231+advance*.010;
    const front=.351+feed*.010;
    leftPalmShade.position.z=.275+.002*total+.008*feed;
    leftPalmShade.material.opacity=.45*(1-reach)*(1-pick);
    root.position.set(.091,1.052,(rear+front)/2);
    root.visible=total<12;
    root.scale.z=Math.max(.0001,front-rear);
    root.scale.y=1-.021*load;
    standby.visible=u<13.45 || u>14.2;
    standby.position.z=.279-(u>14.2?.167*(1-T.MathUtils.smoothstep(u,14.2,15.25)):0);
    if(u>=13.45){
      root.visible=true;
      root.scale.z=.12;
      const hand=rig.effectorWorld('L','palm');
      const grasp=T.MathUtils.smoothstep(u,13.45,13.53)*(1-T.MathUtils.smoothstep(u,15.13,15.25));
      root.position.set(.091+.175*reach,1.052,.291-.012*reach);
      root.position.lerp(hand.add(new T.Vector3(-.020,-.045-.012*T.MathUtils.smoothstep(u,14.74,15.10),.030+.004*reach)),grasp);
      root.position.y=Math.max(root.position.y,1.052);
    }
    shade.visible=root.visible;
    shade.position.x=root.position.x;
    shade.position.z=root.position.z;
    shade.scale.y=root.scale.z/.19;
    shade.material.opacity=.68*(1-pick);
    cuts.forEach((piece,i)=>{
      piece.visible=reflections[i].visible=i<total && u<13.47;
      if(!piece.visible)return;
      // 离刃以后只受重力和案板影响，停刀和重新握刀都不能把落片倒带。
      const round=Math.floor(phase/16);
      if(piece.userData.round!==round){
        piece.userData.round=round;
        piece.userData.fellAt=t-(u-cutsAt[i]);
      }
      const age=t-piece.userData.fellAt;
      const falling=T.MathUtils.smoothstep(age,0,.132+.008*(i%4));
      const slide=T.MathUtils.smoothstep(age,.042,.285+.026*(i%3));
      const [baseX,baseZ,layer]=landing[i];
      const endX=baseX+.012*Math.sin(round*2.72)+.003*Math.sin(i*7+round);
      const endZ=baseZ-.006*Math.cos(round*1.97)+.002*Math.cos(i*2+round);

      const x=.091+(endX-.091)*slide;
      const z=.357+.021*Math.sin(falling*Math.PI/2)+(endZ-.378)*slide;
      const angle=falling*Math.PI/2;
      piece.scale.z=.010;
      piece.rotation.set(angle,0,Math.sin(i*31)*slide);
      piece.position.set(x,1.031+.021*Math.cos(angle)+.005*Math.sin(angle)+.005*Math.sin(slide*Math.PI)+.010*layer*T.MathUtils.smoothstep(slide,.12,.54),z);
      if(u>12.3 && u<13.47){
        const push=Math.max(0,knife.position.z+.023-z);
        piece.position.z=Math.min(.568,z+push*(1+.55*(z-.41)));
        const edge=T.MathUtils.smoothstep(u,13.12,13.42);
        piece.position.z+=(.57-piece.position.z)*edge;
        const drop=T.MathUtils.smoothstep(piece.position.z,.546,.57);
        const stack=T.MathUtils.smoothstep(push,0,.019);
        const shelf=[0,0,1,0,0,1,1,2,2,2,2,3][i];
        piece.position.y+=.0103*stack*(shelf-layer)-.057*drop;
        piece.rotation.x+=drop*.6;
        reflections[i].visible=drop<.6 && u<13.47;

      }
      reflections[i].position.set(x,1.0315,piece.position.z);
    });
    fire.color.setRGB(.12,.54+Math.sin(11*t)*.08,.97);
    stir(t);
    broth.rotation.y=.15*Math.sin(t*.56);
    garnish.forEach((piece,i)=>{
      piece.position.y=.0018*Math.sin(t*(2+.2*(i%4))+i*37);
      piece.rotation.z=.18*Math.sin(2.9*t+i*5);
    });
    bubbles.forEach((b,i)=>{
      const u=(i*.402+t*(.73+(i%7)*.14))%1;
      const r=(.003+i%4*.002)*Math.sin(u*Math.PI);
      b.scale.set(r,.48*r,r);
    });
    steam.forEach((s,i)=>{
      const u=(t*.38+i/16)%1;
      s.position.set(.049*(i%2 ? -1:1)+.02*Math.sin(i%2*3+u*9+t)-.077*u,.184+.35*u,.058*Math.cos(i*3.5));
      s.scale.set(.039+u*.102,.086+u*.16,1);
      s.material.opacity=.17*Math.sin(Math.PI*u);
    });
    return knife.position.y-minY;
  };
}

export async function setup({scene,camera,rig,perf,onChop,renderer}){
  camera.position.set(0,1.66,1.935);
  camera.lookAt(0,1.268,0);
  camera.updateMatrixWorld();
  const wood=await kitchenWood();
  const updateWindow=kitchen(scene,wood);
  const simmer=supper(scene,rig,wood);
  uniform(rig);
  perf.setActivity('reading');
  perf.penInHand=false;
  let target, time=0, prev=0, strike=null;
  const shots=[
    [[0,1.66,1.935],[0,1.268,0]],
    [[.162,1.584,.79],[.045,1.065,.366]],
    [[-.271,1.555,.804],[-.306,1.159,.476]],
  ];
  const sights=[camera.position.clone(),new T.Vector3(.089,1.07,.352),new T.Vector3(-.20,1.22,.48),new T.Vector3(.27,1.06,.25)];
  let halted=false, stopAt=null, delay=0;
  const signal={rest:0};
  const chat=new T.Vector3(.45,1.555,.86);
  perf.play(kitchenCut.name,{clock:()=>time,signal});
  const lights=lighting(scene,renderer,camera,rig);
  return {
    render:lights.render,
    weather(sky,t){
      lights.weather(sky.dark);
      updateWindow(sky,t);
    },
    shots:['直播','案板','锅内'],
    setShot(index){
      const [position,aim]=shots[index];
      camera.position.set(...position);
      camera.lookAt(...aim);
      camera.updateMatrixWorld();
    },
    resume(){prev=0;},
    reject(on){
      if(halted===on)return;
      if(!on) {
        delay+=signal.rest;
        signal.rest=Math.min(signal.rest,.69);
      }
      halted=on;
      // 正在切第二刀前若突然停手，不能因下一帧跨过落刀点而无声多切一片。
      if(on && prev>0){
        const u=time%16;
        const end=u>=13.45 ? 15.27 : u>12.30 ? 13.45 : u;
        stopAt=time+Math.max(0,end-u);
      }else stopAt=null;
      target=null;
      prev=0;
      perf.gaze(on?chat:null,{hold:Infinity,follow:.94,slow:.092});
      perf.expression(on?'surprised':'neutral',.48,180,760);
    },
    before(now,dt=0){
      if(!halted && signal.rest>0){
        const release=Math.min(signal.rest,dt*1.5);
        delay+=release/1.5;
        signal.rest-=release;
        strike=null;
        return;
      }
      const t=now-delay, u=t%16;
      if(halted){
        // 已经推过板沿的切片要落下，手里拿着整根菜时先把它放回板上。
        stopAt??=t;
        time=Math.min(t,stopAt);
        signal.rest=Math.max(0,t-stopAt);
        strike=null;
        return;
      }
      // In a slow frame draw the missing impact once, never replay prior cuts after a room change.
      const hit=cutsAt.find(at=>u>=at && prev<t-u+at);
      strike=prev>0 && hit!==undefined && t-prev<.85 ? hit : null;
      time=strike===null?t:t-u+strike+.001;
      const next=u>3.10 && u<4.24 || u>15.25?0:u>7.22 && u<8.33?2:u>12.86 && u<14.44?3:1;
      if(next===target)return;
      target=next;
      perf.gaze(sights[next],{hold:Infinity,follow:next===0?.79:.39,slow:.123});
      if(next===0)perf.expression('warm_smile',.28,510,1000);
    },
    tick(t){
      rig.keyboard.visible=rig.mug.visible=rig.phone.visible=rig.pen.visible=false;
      const gap=simmer(time,t,signal.rest);
      if(strike!==null && gap<.003)onChop?.();
      prev=t-delay;
    }
  };
}
