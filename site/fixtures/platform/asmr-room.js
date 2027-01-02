// 绒耳。左手边的陶灯照着织物，另一侧的窗光勾出头发和双麦的轮廓。
import {windowView} from './weather.js';
import {dress,contact} from './studio-textile.js';
import {makeRng} from '../../stage/rig.js';

function layout(T,w,h,paint) {
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  paint(canvas.getContext('2d'));
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// 缎面睡衣，滚边沿原衣服展开图绘制。前襟和袖口都跟随现有骨骼。
function nightshirt(T,rig) {
  dress(T,rig,layout(T,1024,2048,c=>{
    const silk=c.createLinearGradient(0,0,1024,0);
    for(const [x,col] of [[0,'#915961'],[.2,'#f5c2ac'],[.31,'#b56a75'],[.45,'#efad99'],[.64,'#eeb29b'],[.77,'#a9636c'],[1,'#f2c7ac']])
      silk.addColorStop(x,col);
    c.fillStyle=silk;
    c.fillRect(0,0,1024,2048);
    for(let row=0;row<12;row++)for(let i=0;i<19;i++){
      const x=i*61+(row%2)*29,y=194+row*45;
      c.fillStyle='#ffebc8b5';
      c.beginPath(); c.arc(x,y,6,.82,5.72);
      c.bezierCurveTo(x-2,y-3,x-2,y+2,x+4,y+4);
      c.fill();
    }
    c.lineJoin='round';
    // 左胸口袋的翻边、弧底和针脚，借开领的同色滚边收口。
    c.strokeStyle='#915660'; c.lineWidth=4;
    c.fillStyle='#d99183';
    c.beginPath(); c.moveTo(543,351); c.lineTo(617,351); c.lineTo(615,407);
    c.quadraticCurveTo(580,445,545,407); c.closePath(); c.fill(); c.stroke();
    c.fillStyle='#f6ccaa'; c.fillRect(545,353,70,7);
    c.setLineDash([2,4]); c.strokeStyle='#f4c1a6'; c.lineWidth=2;
    c.beginPath(); c.moveTo(550,362); c.lineTo(550,404); c.quadraticCurveTo(580,437,610,404); c.lineTo(610,362); c.stroke();
    c.setLineDash([]);
    c.fillStyle='#ae6670'; c.fillRect(501,260,22,570);
    c.strokeStyle='#ffedcb'; c.lineWidth=4;
    c.strokeRect(501,280,22,550);
    for(const y of [334,396,458,520,582,644]){
      c.fillStyle='#7f3d49';
      c.beginPath(); c.arc(512,y+2,9,0,Math.PI*2); c.fill();
      c.fillStyle='#ffecc9';
      c.beginPath(); c.arc(512,y,7,0,Math.PI*2); c.fill();
    }
    for(let i=0;i<2;i++){
      c.save();
      if(i){ c.translate(1024,0);c.scale(-1,1); }
      c.beginPath();
      c.moveTo(413,175); c.lineTo(332,209); c.lineTo(372,271); c.lineTo(395,262);
      c.lineTo(379,285); c.lineTo(510,349); c.lineTo(515,245); c.closePath();
      c.lineWidth=11; c.strokeStyle='#914f5d';c.stroke();
      c.lineWidth=4; c.strokeStyle='#ffe9c7'; c.fillStyle='#eda494';c.fill();c.stroke();
      c.restore();
    }
  }));
}

// 远景光斑和近处玻璃分开，切近景时窗格会挡掉不同的灯。
function city(T,r) {
  // 楼和窗只排一次，天暗下来时，亮灯的窗户在原位逐渐显出来。
  const blocks=[];
  for(let layer=0;layer<3;layer++){
    for(let x=-20;x<768;){
      const y=r.range(190,430)+150*layer,w=r.range(74,150),lights=[];
      for(let a=x+12;a<x+w-6;a+=23)for(let b=y+19;b<896;b+=22)if(r.chance(.23)){
        const color=r.pick(['#6e9fcb','#84c0e2','#ffc086','#cb9360']);
        lights.push({a,b,color,alpha:r.range(.2,.89),width:r.range(6,13)});
      }
      blocks.push({x,y,w,layer,lights});
      x+=w+6;
    }
  }
  const view=(sky,wall,lit)=>layout(T,768,896,c=>{
    const g=c.createLinearGradient(0,0,0,896);
    g.addColorStop(0,sky[0]);g.addColorStop(.39,sky[1]);g.addColorStop(1,sky[2]);
    c.fillStyle=g;c.fillRect(0,0,768,896);
    for(const {x,y,w,layer,lights} of blocks){
      c.fillStyle=wall[layer];c.fillRect(x,y,w,896-y);
      for(const {a,b,color,alpha,width} of lights){
        c.fillStyle=lit?color:sky[1];
        c.globalAlpha=alpha*(lit||.41);
        c.shadowColor=c.fillStyle;c.shadowBlur=lit*19;
        c.fillRect(a,b,width,7);
      }
      c.globalAlpha=1;c.shadowBlur=0;
    }
    c.filter='blur(6px)';c.drawImage(c.canvas,0,0);
  });
  return windowView(T,
    view(['#a6adca','#ffdab3','#b6b0bd'],['#c4aea5','#978e9b','#716e85'],0),
    view(['#6a6f99','#dc928f','#775c80'],['#9a7c8e','#62617e','#474665'],.54),
    view(['#08152f','#264269','#18213c'],['#233b5c','#1a2b49','#131e37'],1));
}

export async function room({THREE:T,scene,camera,renderer,rig,cfg}) {
  const r=makeRng(417),shadow=contact(T);
  const mat=(color,opts={})=>new T.MeshStandardMaterial({color,...opts});
  function put(parent,o,x,y,z) {
    parent.add(o);o.position.set(x,y,z);return o;
  }
  const group=(parent,x,y,z)=>put(parent,new T.Group(),x,y,z);
  function mesh(parent,geo,m,x,y,z){
    const obj=put(parent,new T.Mesh(geo,m),x,y,z);
    obj.receiveShadow=parent===scene && z>0;
    return obj;
  }
  const box=(p,m,x,y,z,w,h,d)=>mesh(p,new T.BoxGeometry(w,h,d),m,x,y,z);
  const ring=(p,m,x,y,z,rad,d)=>mesh(p,new T.TorusGeometry(rad,d,8,48),m,x,y,z);
  function egg(p,m,x,y,z,a,b,c){
    const o=mesh(p,new T.SphereGeometry(1,28,18),m,x,y,z);o.scale.set(a,b,c);return o;
  }
  function pipe(p,m,radius,pts) {
    const path=new T.CatmullRomCurve3(pts.map(q=>new T.Vector3(...q)));
    return mesh(p,new T.TubeGeometry(path,32,radius,8),m,0,0,0);
  }
  const loader=new T.TextureLoader();
  const [map,normalMap,roughnessMap]=await Promise.all(['diff','nor','rough'].map(s=>
    loader.loadAsync('/img/games/pbr/wood_table_worn_'+s+'.jpg')));
  map.colorSpace=T.SRGBColorSpace;
  for(const tex of [map,normalMap,roughnessMap]){
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.repeat.set(1.6,.65);tex.anisotropy=4;
  }
  const wood=mat(0xb98472,{map,normalMap,roughnessMap,normalScale:new T.Vector2(.18,.18)});
  const grain=layout(T,256,256,c=>{
    c.fillStyle='#dedbd3'; c.fillRect(0,0,256,256);
    for(let i=0;i<9000;i++){
      c.fillStyle=r.chance(.55)?'#37223624':'#ffffff86';
      c.fillRect(r()*256,r()*256,r.range(1,4),.75);
    }
  });
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  grain.repeat.set(4,4);
  const felt=color=>mat(color,{map:grain,bumpMap:grain,bumpScale:.00055,roughness:.97});
  const cream=felt(0xffead1),rose=felt(0xf7988b),blush=felt(0xe0ad9d),plum=felt(0x615061);
  const piping=mat(0xf6d3b4),brass=mat(0xd79557,{metalness:.32,roughness:.34}), walnut=mat(0x492d2e);

  const pearl=mat(0xffd9ab,{emissive:0x7b311b,emissiveIntensity:.35});
  nightshirt(T,rig);
  const band=group(rig.nb('head'),0,.051,-.016);
  const arch=[[-.118,.036,0],[-.104,.112,0],[-.065,.159,0],[0,.17,0],[.065,.159,0],[.104,.112,0],[.118,.036,0]];
  pipe(band,cream,.016,arch);
  pipe(band,blush,.003,arch.map(([x,y])=>[x,y,.016]));
  for(const s of [-1,1]){
    const ear=group(band,s*.066,.146,.009);
    ear.rotation.z=-s*(s>0?.55:.34);
    ear.rotation.x=s>0?.16:-.15;
    egg(ear,cream,0,.042,0,.028,.062,.023);
    egg(ear,rose,0,.045,.011,.018,.049,.014);
    const cup=group(band,s*.121,.002,-.003);
    cup.rotation.y=-s*.27;
    egg(cup,plum,0,0,0,.027,.061,.057);
    egg(cup,cream,s*.018,0,0,.025,.057,.054);
    egg(cup,blush,s*.033,0,0,.014,.043,.043);
    ring(cup,brass,s*.037,0,0,.042,.0024).rotation.y=Math.PI/2;
    box(cup,brass,s*.004,.058,0,.015,.022,.021);
    // 耳罩外壳缝上小脚印，两侧绒垫与耳杯交界留一圈压边。
    egg(cup,cream,s*.048,-.008,0,.003,.011,.016);
    for(const a of [-1,0,1]) egg(cup,cream,s*.047,.015-.005*Math.abs(a),a*.014,.002,.006,.005);
  }

  // 同高嵌入毡垫，麦克风底座直接落在这里。
  const desk=cfg.desk;
  box(scene,wood,desk.x,.985,desk.front-desk.depth/2,desk.width,.038,desk.depth);
  box(scene,plum,0,1.003,.371,.814,.0024,.504);
  for(const x of [-.401,.401]) box(scene,blush,x,1.0043,.371,.0012,.0003,.489);
  for(const s of [-1,1])shadow(scene,s*.214,1.0046,.35,.218,.189,.72);

  // 吸音墙的竖向木条和毛毡背衬。
  box(scene,plum,-.57,1.24,-1.156,1.95,2.48,.07);
  for(let i=0;i<26;i++){
    const x=-1.37+i*.066;
    box(scene,wood,x,1.30,-1.097,.035,2.6,.051);
  }
  const trim=mat(0x2d2334);
  const pane=group(scene,.827,1.405,-1.102);
  const view=city(T,r);
  mesh(pane,new T.PlaneGeometry(1.77,1.68),view,.27,.02,-.8);
  const mist=layout(T,512,512,c=>{
    for(let i=0;i<750;i++){
      const x=r()*512, y=r()*512, d=r.range(.35,1.8);
      // 亮天能看见雨珠上缘折进来的暗色，入夜则是下缘的灯光。
      c.lineWidth=.9;
      c.strokeStyle='#253149ac';c.beginPath();c.ellipse(x,y,d,d*1.3,0,Math.PI,2*Math.PI);c.stroke();
      c.strokeStyle='#daefffe3';c.beginPath();c.ellipse(x,y,d,d*1.3,0,0,Math.PI);c.stroke();
      if(i%17===0){
        const len=r()*31;
        c.fillStyle='#829ec35a';c.fillRect(x,y-len,.84,len);
      }
    }
  });
  const glass=new T.MeshBasicMaterial({map:mist,transparent:true,opacity:.54,depthWrite:false});
  mesh(pane,new T.PlaneGeometry(.92,1.15),glass,0,0,-.017);
  // 沿玻璃慢慢往下走的水珠，越过窗框时由窗框自身挡住。
  const film=layout(T,16,96,c=>{
    const fade=c.createLinearGradient(0,0,0,96);
    fade.addColorStop(0,'#8cc8fa00'); fade.addColorStop(.87,'#a6d6ff40');
    fade.addColorStop(1,'#cae5ffb0');
    c.fillStyle=fade; c.fillRect(6,0,3,84);
    c.strokeStyle='#18354e9e';c.lineWidth=2.4;
    c.beginPath();c.ellipse(8,84,6,9,0,Math.PI,2*Math.PI);c.stroke();
    c.beginPath(); c.ellipse(8,84,6,9,0,0,2*Math.PI); c.fill();
  });
  const drops=Array.from({length:38},()=>({
    x:r.range(-.415,.417), y:r(), speed:r.range(.024,.108), length:r.range(.02,.082)
  }));
  const runoff=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map:film,transparent:true,opacity:.68,depthWrite:false
  }),drops.length);
  pane.add(runoff);
  const xf=new T.Matrix4();
  function weather({dark,rain},t){
    view.uniforms.dark.value=dark;
    glass.opacity=(.85-.31*dark)*rain;
    runoff.material.opacity=(.94-.26*dark)*rain;
    const night=T.MathUtils.smoothstep(dark,.12,.87);
    lamp.intensity=.05+.45*night;
    foot.intensity=.045*night;
    shade.emissiveIntensity=.09+.53*night;
    halo.material.opacity=.07+.93*night;
    ambient.intensity=.86-.41*dark;
    key.intensity=.92+.22*dark;
    side.color.copy(sunset).lerp(moonlight,dark);
    side.intensity=1.4-.36*dark;
    drops.forEach(({x,y,speed,length},i)=>{
      const phase=(y+t*speed)%1;
      const h=.524-1.048*phase;
      const spread=.006*Math.min(1,phase*20,(1-phase)*20);
      xf.makeScale(spread,length,1).setPosition(x+.002*Math.sin(phase*24+i),h,-.013);
      runoff.setMatrixAt(i,xf);
    });
    runoff.instanceMatrix.needsUpdate=true;
  }
  for(const x of [-.459,.095,.459]) box(pane,trim,x,0,0,.024,1.17,.065);
  for(const y of [-.575,.26,.575]) box(pane,trim,0,y,0,.942,.024,.065);
  box(pane,wood,0,-.57,.037,.99,.046,.19);
  box(pane,trim,0,-.9,-.029,1.04,.64,.06);
  // 靠窗的扩香瓶。藤条从同一个瓶口散开，窗外光沿着瓶肩和瓶口。
  const scent=group(pane,-.024,-.547,.076);
  const porcelain=mat(0xb89886,{roughness:.26});
  const reed=mat(0xd9ac84);
  egg(scent,porcelain,0,.064,0,.061,.069,.061);
  mesh(scent,new T.CylinderGeometry(.025,.03,.028,32),porcelain,0,.128,0);
  ring(scent,brass,0,.14,0,.022,.0044).rotation.x=Math.PI/2;
  for(let i=-2;i<=2;i++){
    const x=i*.045;
    pipe(scent,reed,.002,[[0,.09,0],[x*.084,.14,0],[x,.288+r()*.073,i%2*.02]]);
  }
  shadow(pane,-.024,-.546,.076,.216,.14,.59);
  const curtain=felt(0x847587);
  curtain.side=T.DoubleSide;
  for(const side of [-1,1]){
    const geo=new T.PlaneGeometry(.42,1.72,72,8),pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i);
      pos.setX(i,x*(.7+.35*Math.abs(y))+side*.05*Math.cos(y*3));
      pos.setZ(i,.037*Math.sin(x*78+y*.34)+.006*Math.cos(x*156));
    }
    geo.computeVertexNormals();
    mesh(pane,geo,curtain,side*.478,-.03,.105);
  }

  // 床头软包、靠枕和有翻边的被褥。
  const bed=group(scene,-.775,.645,-.834);
  box(bed,walnut,0,.21,-.205,1.04,.994,.058);
  const bolster=mat(0xac6661,{map:grain,roughness:.96});
  const padded=new T.SphereGeometry(1,36,24), padding=padded.attributes.position;
  for(let i=0;i<padding.array.length;i++){
    const a=padding.array[i];padding.array[i]=Math.sign(a)*Math.pow(Math.abs(a),.41);
  }
  padded.computeVertexNormals();
  for(let i=0;i<6;i++){
    const o=mesh(bed,padded,bolster,i*.167-.416,.302,-.17);
    o.scale.set(.082,.396,.078);
  }
  box(bed,blush,0,.08,.008,1.09,.199,.43);
  shadow(bed,0,.269,.036,1.09,.54,.65);
  for(const s of [-1,1]){
    const pillow=group(bed,.225*s,.312,-.006);
    pillow.rotation.z=-s*.12;
    pillow.rotation.x=-.3;
    const geo=new T.SphereGeometry(1,36,24),pos=geo.attributes.position;
    const round=a=>Math.sign(a)*Math.pow(Math.abs(a),.53);
    for(let i=0;i<pos.count;i++) pos.setXYZ(i,.26*round(pos.getX(i)),.171*round(pos.getY(i)),.102*round(pos.getZ(i)));
    geo.computeVertexNormals();
    mesh(pillow,geo,cream,0,0,0);
    pipe(pillow,piping,.004,[[-.23,.105,.068],[-.21,.145,.064],[0,.16,.064],[.21,.145,.064],[.23,.105,.068]]);
  }
  egg(bed,plum,-.12,.187,.259,.679,.115,.24);
  egg(bed,blush,-.094,.242,.185,.633,.049,.078);

  // 陶瓷床头灯，灯罩折纹直接压在表面；灯芯、包边和拉链分开。
  const table=group(scene,-.668,.897,-.433);
  box(table,wood,0,-.189,0,.375,.378,.32);
  box(table,wood,0,.014,0,.405,.028,.338);
  shadow(table,0,.0285,0,.263,.215,.85);
  const ceramic=mat(0xba7865,{roughness:.22});
  egg(table,ceramic,0,.107,0,.092,.091,.092);
  mesh(table,new T.CylinderGeometry(.04,.062,.074,42),ceramic,0,.188,0);
  mesh(table,new T.CylinderGeometry(.015,.015,.103,32),brass,0,.246,0);
  const shadeGeo=new T.CylinderGeometry(.113,.158,.20,128,4,true);
  const edge=shadeGeo.attributes.position;
  for(let i=0;i<edge.count;i++){
    const scale=(i%129)%2 === 0 ? 1.014 : .984;
    edge.setXYZ(i,edge.getX(i)*scale,edge.getY(i),edge.getZ(i)*scale);
  }
  shadeGeo.computeVertexNormals();
  const shade=mat(0xffd094,{emissive:0xffac58,emissiveIntensity:.62,side:T.DoubleSide,flatShading:true});
  mesh(table,shadeGeo,shade,0,.366,0);
  for(const [y,rad] of [[.266,.158],[.466,.113]]) ring(table,brass,0,y,0,rad,.004).rotation.x=Math.PI/2;
  pipe(table,brass,.0013,[[.068,.318,.062],[.068,.207,.062]]);
  egg(table,brass,.068,.2,.062,.006,.01,.006);
  const lamp=put(table,new T.PointLight(0xffb369,.50,1.43,1.75),0,.36,0);
  const foot=put(table,new T.PointLight(0xffbd71,.045,.48,1.6),0,.231,.081);
  const flare=layout(T,256,256,c=>{
    const g=c.createRadialGradient(128,128,0,128,128,128);
    g.addColorStop(0,'#ffd38b9e');g.addColorStop(.34,'#ffaf583d');g.addColorStop(1,'#ec703900');
    c.fillStyle=g;c.fillRect(0,0,256,256);
  });
  const halo=put(table,new T.Sprite(new T.SpriteMaterial({map:flare,blending:T.AdditiveBlending,depthWrite:false})),.068,.371,.174);
  halo.scale.set(.843,.65,1);
  // 床头上方的木制云朵挂饰。垂珠用黄铜细线串起，避开灯罩。
  const mobile=group(scene,-.662,1.591,-1.006);
  const cloud=mat(0xe6b69a,{map:grain,roughness:.88});
  shadow(mobile,.003,.001,-.064,.47,.24,.62).rotation.x=0;
  const shape=new T.Shape();
  shape.moveTo(-.094,-.046);
  shape.bezierCurveTo(-.173,-.045,-.169,.049,-.095,.04);
  shape.bezierCurveTo(-.066,.117,.041,.112,.066,.056);
  shape.bezierCurveTo(.167,.073,.193,-.047,.098,-.046);
  shape.closePath();
  mesh(mobile,new T.ExtrudeGeometry(shape,{depth:.013,bevelSize:.005,bevelThickness:.006,bevelSegments:4}),cloud,0,0,0);
  for(const s of [-1,1]) {
    const x=s*.048;
    pipe(mobile,walnut,.0024,[[x-.014,.014,.02],[x,.005,.021],[x+.014,.014,.02]]);
  }
  for(const i of [-1,0,1]){
    const x=i*.066,y=[-.122,-.166,-.099][i+1];
    pipe(mobile,brass,.0016,[[x,-.025,0],[x,y,0]]);
    egg(mobile,pearl,x,y,0,.008,.008,.008);
    egg(mobile,i===0?blush:cream,x,y-.023,0,.011,.016,.011);
  }
  scene.background=new T.Color(0x101933);
  const ambient=new T.HemisphereLight(0xedecff,0x806483,.45);
  scene.add(ambient);
  const key=put(scene,new T.DirectionalLight(0xffe0cd,1.14),-.92,2.06,1.28);
  key.target.position.set(0,1.26,.14);
  scene.add(key.target);
  key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-.95,right:.95,top:.97,bottom:-1.07,near:.16,far:4.1});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias=-.00025;
  key.shadow.normalBias=.0016;
  // 窗侧的低光不投第二道硬影，只有桌面接收主播、双麦和手刷的实时遮挡。
  scene.updateMatrixWorld(true);
  const pos=new T.Vector3();
  scene.traverse(o=>{
    if(!o.isMesh || o===rig.deskMask || o.material.isMeshBasicMaterial || o.material.transparent) return;
    o.getWorldPosition(pos);
    o.castShadow=pos.z>-.25 && !o.receiveShadow;
  });
  const sunset=new T.Color(0xffc59b),moonlight=new T.Color(0x8abaff);
  const side=put(scene,new T.DirectionalLight(moonlight,1.04),1,.63,-.66);
  return {weather,render(){
    const was=renderer.shadowMap.enabled;
    renderer.shadowMap.enabled=true;
    renderer.render(scene,camera);
    renderer.shadowMap.enabled=was;
  }};
}
