// 纸灯。手帐右页用笔尖实时落墨，左页的明信片和桌边颜料盘共用一套颜色。
import {Ink} from '../../stage/ink.js';
import {makeRng} from '../../stage/rig.js';
import {contact,dress} from './studio-textile.js';
import {windowView,rainGlass} from './weather.js';

export async function setup({THREE:T,scene,camera,rig,cfg,perf,renderer}){
  const r=makeRng(5371),shade=contact(T);
  const matte=(color,options={})=>new T.MeshStandardMaterial({color,roughness:.79,...options});
  const add=(p,m,x,y,z)=>{p.add(m);m.position.set(x,y,z);return m;};
  const group=(p,...pos)=>add(p,new T.Group(),...pos);
  const mesh=(p,m,g,...pos)=>add(p,new T.Mesh(g,m),...pos);
  const box=(p,m,x,y,z,w,h,d)=>mesh(p,m,new T.BoxGeometry(w,h,d),x,y,z);
  const tube=(p,m,x,y,z,rad,h,base=rad)=>mesh(p,m,new T.CylinderGeometry(rad,base,h,40),x,y,z);
  const ring=(p,m,x,y,z,rad,width)=>{
    const o=mesh(p,m,new T.TorusGeometry(rad,width,7,56),x,y,z);
    o.rotation.x=Math.PI/2;return o;
  };
  function tex(w,h,fn){
    const cv=document.createElement('canvas');cv.width=w;cv.height=h;
    fn(cv.getContext('2d'),w,h);
    const map=new T.CanvasTexture(cv);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    return map;
  }
  const shell=matte(0xffefd4),ink=matte(0x31242e),red=matte(0x92423c);
  const gold=matte(0xf3b454,{roughness:.29,metalness:.33});
  const woodMap=await new T.TextureLoader().loadAsync('/img/games/pbr/wood_table_worn_diff.jpg');
  woodMap.colorSpace=T.SRGBColorSpace;
  const wood=matte(0xe3ba8e,{map:woodMap}),dark=matte(0x98664e,{map:woodMap});
  const pigments=['#d65846','#eb9955','#f3cb78','#698767','#3b8c85','#1b6268','#3c5972','#9a5972'];

  // 酒红针织衫，领边绣菱纹，夹子跟随头骨。
  dress(T,rig,tex(1024,2048,(c,w,h)=>{
    c.fillStyle='#aa3b48';c.fillRect(0,0,w,h);
    for(let i=0;i<w;i+=5){c.fillStyle='#480e2c35';c.fillRect(i,0,1.5,h);}
    for(const y of [273,396]){
      c.fillStyle='#f5c590';c.fillRect(0,y-26,w,4);c.fillRect(0,y+23,w,4);
      for(let x=0;x<w;x+=46){
        c.save();c.translate(x,y);c.rotate(.785);
        c.strokeStyle='#ffe5ac';c.lineWidth=3;c.strokeRect(-12,-12,24,24);
        c.fillStyle='#fff1c5';c.fillRect(-4,-4,8,8);c.restore();
      }
    }
  }));
  const clip=group(rig.nb('head'),.076,.144,.107);
  clip.rotation.set(-.32,.41,-.45);
  box(clip,gold,0,0,0,.056,.004,.004);
  for(const [x,radius] of [[-.016,.014],[.012,.022]]){
    const shape=new T.Shape();
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5+Math.PI/2,rad=i%2?radius*.45:radius;
      shape[i?'lineTo':'moveTo'](rad*Math.cos(a),rad*Math.sin(a));
    }
    shape.closePath();
    mesh(clip,new T.MeshStandardMaterial({color:0xffce60,emissive:0xa26524}),new T.ExtrudeGeometry(shape,{depth:.003,bevelSize:.0009,bevelThickness:.0009,bevelSegments:2}),x,0,.001);
  }

  // 雨中的瓦屋与电线。
  function roofs(top,horizon,roof,trim,light){
    const rand=makeRng(137);
    return tex(896,768,(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h*.67);
      g.addColorStop(0,top);g.addColorStop(1,horizon);c.fillStyle=g;c.fillRect(0,0,w,h);
      for(let i=0;i<2;i++){
        c.globalAlpha=.66+i*.34;
        for(let x=-50;x<w;){
          const y=rand.range(303,451)+i*160,d=rand.range(108,224);
          c.fillStyle=trim;c.fillRect(x,y,d-8,h);
          for(let a=x+12;a<x+d-23;a+=37)for(let b=y+18;b<h;b+=61){
            c.fillStyle=rand.chance(light)?'#ffd28a':roof;c.fillRect(a,b,19,29);
          }
          c.fillStyle=roof;c.beginPath();c.moveTo(x-10,y+4);c.lineTo(x+31,y-39);
          c.lineTo(x+d-45,y-39);c.lineTo(x+d,y+4);c.closePath();c.fill();
          x+=d;
        }
      }
      c.strokeStyle=roof;c.lineWidth=3;
      for(let i=0;i<3;i++){
        c.beginPath();c.moveTo(0,178+26*i);c.quadraticCurveTo(470,355+41*i,w,164+i*27);c.stroke();
      }
      c.filter='blur(3px)';c.drawImage(c.canvas,0,0);
    });
  }
  const sky=windowView(T,roofs('#9a98ad','#ffcc9d','#86675f','#bf9181',.06),
    roofs('#3e4567','#dd8e89','#554262','#8c6975',.26),
    roofs('#080f26','#455779','#0c1527','#1e3450',.48));
  mesh(scene,sky,new T.PlaneGeometry(1.49,1.35),.881,1.475,-.954);
  const drops=rainGlass(T,scene,1.33,1.13,.856,1.62,-.84);
  for(const x of [.196,.706,1.212])box(scene,dark,x,1.67,-.79,.034,1.42,.103);
  for(const y of [.969,1.188,1.73,2.07])box(scene,dark,.932,y,-.78,1.5,.028,.129);
  box(scene,wood,.924,.957,-.765,1.5,.042,.276);
  const wall=matte(0x426368);
  box(scene,wall,-.774,1.43,-.848,1.96,2,.055);
  box(scene,wall,.932,.524,-.853,1.54,.864,.05);
  box(scene,dark,-.70,.952,-.796,1.79,.447,.058);
  for(let i=0;i<14;i++)box(scene,wood,-1.43+.121*i,.95,-.759,.019,.44,.022);
  box(scene,dark,-.70,1.176,-.746,1.79,.028,.152);

  // 三张山水明信片，桌上的手帐里也贴了一张。
  function card(index){
    return tex(412,320,(c,w,h)=>{
      const rand=makeRng(index+352);
      c.fillStyle=['#c3d5c8','#dda59b','#e1c492'][index];c.fillRect(0,0,w,h);
      c.fillStyle='#fff0b8';c.beginPath();c.arc(128+index*84,97,47,0,7);c.fill();
      for(let i=0;i<3;i++){
        c.fillStyle=pigments[[(index+2)%3,4+index,6-i%2][i]];
        c.beginPath();c.moveTo(0,h);
        for(let x=0;x<=w+7;x+=6)c.lineTo(x,134+i*62+41*Math.sin(index+2*i+x/67)+rand()*4);
        c.lineTo(w,h);c.fill();
      }
      for(let i=0;i<3600;i++){c.fillStyle=i%2?'#fff4d521':'#6a494117';c.fillRect(rand()*w,rand()*h,2,1);}
    });
  }
  const prints=[0,1,2].map(k=>card(k));
  const string=new T.CatmullRomCurve3([[-1.14,1.748],[-.492,1.635],[.13,1.743]].map(([x,y])=>new T.Vector3(x,y,-.771)));
  mesh(scene,ink,new T.TubeGeometry(string,60,.0035,7),0,0,0);
  for(const u of [0,1]){
    const point=string.getPoint(u);
    tube(scene,gold,point.x,point.y,-.79,.011,.066).rotation.x=Math.PI/2;
  }
  for(const [i,u] of [.204,.434,.671,.887].entries()){
    const point=string.getPoint(u),pin=group(scene,point.x,point.y,-.756);
    pin.rotation.z=i%2?-.078:.13;
    box(pin,shell,0,-.115,0,.239,.221,.004);
    mesh(pin,matte(0xffffff,{map:prints[i%3]}),new T.PlaneGeometry(.211,.165),0,-.103,.003);
    box(pin,wood,0,0,.009,.018,.079,.028);box(pin,gold,0,0,.024,.02,.012,.003);
    shade(pin,0,-.126,-.053,.38,.39,.67).rotation.x=0;
  }

  // 椭圆折纸灯，灯罩经纬、封口、木脚分别建模。
  box(scene,wood,0,.969,.394,2.34,.062,.733);
  const lamp=group(scene,-.484,1,.217);
  const wash=tex(768,512,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);
    ['#b44322','#ff9b38','#ffde83','#ffae46','#b44824'].forEach((v,i)=>g.addColorStop(i/4,v));
    c.fillStyle=g;c.fillRect(0,0,w,h);
    for(let i=0;i<20000;i++){c.fillStyle='#7b382512';c.fillRect(r()*w,r()*h,6,1);}
    c.strokeStyle='#ab451c7a';c.lineWidth=1.4;
    for(let x=0;x<w;x+=96)c.strokeRect(x,0,96,h);
  });
  const shadeMat=new T.MeshBasicMaterial({map:wash});
  mesh(lamp,shadeMat,new T.SphereGeometry(.15,64,48),0,.223,0).scale.y=1.14;
  for(let i=-9;i<=9;i++){
    const r=.15*Math.sqrt(1-(i/10)**2);
    ring(lamp,red,0,.223+i*.0171,0,r,.00115);
  }
  tube(lamp,dark,0,.071,0,.067,.017);
  tube(lamp,ink,0,.384,0,.061,.014);tube(lamp,gold,0,.393,0,.051,.006);
  tube(lamp,dark,0,.033,0,.038,.056);tube(lamp,dark,0,.011,0,.096,.022);
  ring(lamp,gold,0,.016,0,.095,.002);
  shade(scene,-.484,1.001,.217,.39,.36,.72);

  // 低角度的手帐机位能看见格线、胶带纤维、车票齿孔、邮戳和真实笔迹。
  const grid=tex(1536,896,(c,w,h)=>{
    c.fillStyle='#27504f';c.fillRect(0,0,w,h);
    for(let i=0;i<w;i+=32)for(let j=0;j<h;j+=32){
      c.strokeStyle='#d5e0b352';c.lineWidth=1;c.strokeRect(i,j,32,32);
    }
  });
  box(scene,matte(0xffffff,{map:grid}),.024,1.001,.411,.783,.002,.477);
  const nb=cfg.notebook;
  const book=group(scene,nb.x,nb.top,nb.z);
  book.rotation.y=nb.rotY;
  box(book,red,0,-.008,0,nb.w+.013,.004,nb.d+.011);
  const pages=tex(1680,1200,(c,w,h)=>{
    c.fillStyle='#fff5df';c.fillRect(0,0,w,h);
    c.fillStyle='#b7b097';for(let x=20;x<w;x+=27)for(let y=17;y<h;y+=27)c.fillRect(x,y,2,2);
    const spine=c.createLinearGradient(775,0,905,0);
    spine.addColorStop(0,'#71452500');spine.addColorStop(.5,'#71452568');spine.addColorStop(1,'#71452500');
    c.fillStyle=spine;c.fillRect(775,0,130,h);
    function paste(x,y,a,fn){
      c.save();c.translate(x,y);c.rotate(a);c.shadowOffsetY=4;c.shadowBlur=7;c.shadowColor='#48221f44';fn();c.restore();
    }
    paste(1290,718,.088,()=>{
      c.fillStyle='#fffaf2';c.fillRect(-320,-260,640,520);
      c.drawImage(prints[1].image,-290,-231,580,442);
      c.fillStyle='#c89753a6';c.fillRect(-125,-291,250,67);
    });
    paste(419,864,-.064,()=>{
      c.fillStyle='#af4434';c.fillRect(-278,-143,556,286);
      c.fillStyle='#ffdea6';c.fillRect(-213,-126,423,252);
      c.strokeStyle='#a64035';c.lineWidth=6;c.strokeRect(-193,-109,383,217);
      c.fillStyle='#842b35';
      for(let i=0;i<19;i++)c.fillRect(75+i*5,-94,1+i%3,172);
      for(let i=0;i<9;i++)c.fillRect(-106,-52+i*11,145-i*7,4);
      c.fillStyle='#fef5df';for(const x of [-276,276])for(let i=0;i<13;i++){
        c.beginPath();c.arc(x,-129+i*21.5,6,0,7);c.fill();
      }
    });
    c.strokeStyle='#b7323cb3';c.lineWidth=7;
    for(const rad of [83,113]){c.beginPath();c.arc(993,926,rad,0,7);c.stroke();}
    for(let i=0;i<6;i++){c.beginPath();c.moveTo(911,899+i*13);c.lineTo(1078,899+i*13);c.stroke();}
  });
  box(book,matte(0xffffff,{map:pages}),0,-.003,0,nb.w,.006,nb.d);
  shade(book,0,-.0097,0,.617,.46,.64);
  for(let i=0;i<3;i++)box(book,matte([0xe29d32,0x8d4244,0x738c78][i]),.213,-.005,-.029+.037*i,.026,.002,.03);

  // 铁皮颜料盒和釉陶笔洗。
  const palette=group(scene,.349,1.002,.377);
  palette.rotation.y=-.16;
  box(palette,ink,0,.009,0,.113,.018,.222);
  box(palette,shell,0,.019,0,.107,.005,.214);
  for(let i=0;i<8;i++){
    const x=i%2?.025:-.025,z=.05*Math.floor(i/2)-.075;
    tube(palette,matte(pigments[i]),x,.023,z,.019,.004);
    ring(palette,shell,x,.024,z,.021,.002);
  }
  shade(palette,0,.001,0,.19,.32);
  const cup=group(scene,.498,1,.246);
  tube(cup,matte(0x367272,{roughness:.29}),0,.075,0,.059,.15,.05);
  tube(cup,ink,0,.151,0,.056,.002);ring(cup,gold,0,.152,0,.058,.003);
  shade(cup,0,.001,0,.216,.208);
  for(let i=0;i<8;i++){
    const brush=group(cup,r.range(-.041,.041),.149,r.range(-.02,.02));
    brush.rotation.z=r.range(-.39,.39);
    const h=r.range(.067,.143);
    tube(brush,i%2?red:dark,0,h/2,0,.004,h);
    tube(brush,gold,0,h,0,.005,.028);
    tube(brush,ink,0,h+.029,0,.0003,.032,.005);
  }
  for(let i=0;i<3;i++){
    const x=-.27+i*.007,z=.379-i*.005,y=1.014+i*.022;
    ring(scene,matte(pigments[2*i]),x,y,z,.044,.011);
    ring(scene,shell,x,y+.003,z,.034,.003);
    shade(scene,x,1.003,z,.15,.16);
  }
  const stamp=group(scene,-.261,1.002,.514);
  box(stamp,dark,0,.014,0,.061,.028,.048);
  tube(stamp,wood,0,.041,0,.016,.028,.011);
  tube(stamp,red,0,.061,0,.023,.019,.022);
  shade(stamp,0,.001,0,.133,.111);

  const glow=add(scene,new T.PointLight(0xff913e,.38,1.36,1.8),-.465,1.28,.242);
  const ambient=new T.HemisphereLight(0xffebde,0xb88779,.69);
  scene.add(ambient);
  const key=add(scene,new T.DirectionalLight(0xffefdb,1.21),1.32,3.48,1.28);
  key.target.position.set(0,1.13,.19);scene.add(key.target);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-1,right:1,bottom:-.94,top:.94,near:.1,far:5});
  key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.0015;key.shadow.bias=-.0002;
  scene.traverse(o=>{
    if(!o.isMesh || o===rig.deskMask || o.material?.transparent || o.material?.isMeshBasicMaterial)return;
    o.receiveShadow=!o.isSkinnedMesh;
    o.castShadow=o.isSkinnedMesh||o.parent===cup||o.parent===stamp||o.parent===palette;
  });
  const night=new T.Color(0x9ebcec),blue=new T.Color(0xacc1df);
  const marks=new Ink(scene,perf.writer,rig,136);
  marks.prefill();
  perf.on('pagelift',({dir})=>{
    if(dir>0){perf.leaf.takeInk(marks);marks.clear();}
    else perf.leaf.blank();
  });
  perf.on('pageland',({dir})=>{if(dir<0)marks.fillPage();});
  perf.idle(true,{activity:'writing'});
  perf.exclude=new Set(['sip','hold_mug','blow_cocoa','check_cup','sip_read','sip_never','look_phone','type_notes']);
  function setShot(i){
    camera.position.set(...(i?[-.024,1.831,.86]:[.147,1.588,1.928]));
    camera.lookAt(...(i?[.028,1.01,.41]:[0,1.268,.15]));
    camera.fov=i?29:30;camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  setShot(0);
  return {
    shots:['直播','手帐'],setShot,
    weather({dark,rain},t){
      sky.uniforms.dark.value=dark;drops(rain,t);
      glow.intensity=.29+.17*dark;
      ambient.intensity=.75-.38*dark;ambient.color.setHex(0xffede7).lerp(blue,dark);
      key.intensity=1.36-.74*dark;key.color.setHex(0xffeed2).lerp(night,dark);
    },
    tick(){
      rig.keyboard.visible=rig.phone.visible=rig.phoneShadow.visible=rig.mug.visible=false;
      marks.update(perf.P.penHeld>=.999&&!rig.frozen);
    },
    render(){
      const old=renderer.shadowMap.enabled;
      renderer.shadowMap.enabled=true;
      renderer.render(scene,camera);
      renderer.shadowMap.enabled=old;
    }
  };
}
