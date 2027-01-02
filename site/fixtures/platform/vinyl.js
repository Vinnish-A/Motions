// 听雨黑胶。胡桃木机柜上的唱盘每分钟转 33⅓ 圈，唱针与刻纹在同一高度。
import {makeRng} from '../../stage/rig.js';
import {dress,contact} from './studio-textile.js';
import {windowView,rainGlass} from './weather.js';

const tau=Math.PI*2;
export async function setup({THREE:T,rig,scene,camera,perf,renderer}){
  const rand=makeRng(12063), shadow=contact(T);
  const v=(...p)=>new T.Vector3(...p);
  function put(parent,obj,x=0,y=0,z=0){
    parent.add(obj);obj.position.set(x,y,z);return obj;
  }
  const group=(p,...xyz)=>put(p,new T.Group(),...xyz);
  const mat=(color,metalness=.04,roughness=.53)=>new T.MeshStandardMaterial({color,metalness,roughness});
  const basic=color=>new T.MeshBasicMaterial({color});
  const mesh=(p,g,m,...xyz)=>put(p,new T.Mesh(g,m),...xyz);
  const box=(p,m,w,h,d,...xyz)=>mesh(p,new T.BoxGeometry(w,h,d),m,...xyz);
  const disc=(p,m,r,h,...xyz)=>mesh(p,new T.CylinderGeometry(r,r,h,64),m,...xyz);
  const rim=(p,m,r,w,...xyz)=>mesh(p,new T.TorusGeometry(r,w,8,96),m,...xyz).rotateX(Math.PI/2);
  const sphere=(p,m,r,...xyz)=>mesh(p,new T.SphereGeometry(r,28,18),m,...xyz);
  function pipe(p,m,r,points){
    return mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a=>v(...a))),36,r,9),m);
  }
  function texture(w,h,paint){
    const el=document.createElement('canvas');el.width=w;el.height=h;
    paint(el.getContext('2d'),w,h);
    const map=new T.CanvasTexture(el);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
  }
  const [map,normalMap,roughnessMap]=await Promise.all(['diff','nor','rough'].map(name=>
    new T.TextureLoader().loadAsync('/img/games/pbr/wood_table_worn_'+name+'.jpg')));
  map.colorSpace=T.SRGBColorSpace;
  for(const m of [map,normalMap,roughnessMap])m.anisotropy=4;
  const veneer=color=>new T.MeshStandardMaterial({color,map,normalMap,roughnessMap,normalScale:new T.Vector2(.21,.21)});
  const walnut=veneer(0x915438),oak=veneer(0xc77e52),darkwood=veneer(0x55352c);
  const brass=mat(0xdba866,.53,.26),silver=mat(0xd4c5b0,.52,.26),ink=mat(0x1d2325);
  const ivory=mat(0xfce4bc),felt=mat(0x194541),red=mat(0xbd4932),black=mat(0x0e1014);
  const pearl=mat(0xffefc4,.22,.28),amber=basic(0xffbb61);
  const sleeve=texture(512,512,c=>{
    c.fillStyle='#f6dfb9';c.fillRect(0,0,512,512);
    c.fillStyle='#d5522e';c.beginPath();c.arc(241,223,166,0,tau);c.fill();
    for(let i=0;i<4;i++){
      c.fillStyle=['#db9160','#af5834','#24615b','#132f30'][i];
      c.beginPath();c.moveTo(0,512);
      for(let x=0;x<=512;x+=4)c.lineTo(x,266+44*i+48*Math.sin(x*.009+i)+4*rand());
      c.lineTo(512,512);c.fill();
    }
    for(let k=0;k<19000;k++){c.fillStyle=rand()<.5?'#ffffff15':'#2f1e0f11';c.fillRect(rand()*512,rand()*512,1,2);}
  });
  const print=new T.MeshStandardMaterial({map:sleeve});
  // 菱格针织衫，袖口保留原版接缝。偏戴的毡帽与黄铜唱片别针跟随头骨。
  dress(T,rig,texture(1024,2048,c=>{
    c.fillStyle='#e7cfad';c.fillRect(0,0,1024,2048);
    c.save();c.scale(1,1.34);c.rotate(Math.PI/4);
    for(let i=0;i<32;i++)for(let j=-18;j<23;j++){
      c.fillStyle=['#8d3540','#3c5750','#eedcba','#c17a53'][(i%2)+2*(j&1)];
      c.fillRect(59*i,59*j,59,59);
      c.strokeStyle='#ffe6baaa';c.lineWidth=2;c.strokeRect(59*i+29,59*j+29,59,59);
    }
    c.restore();
    c.fillStyle='#602332';c.fillRect(541,341,80,99);
    c.fillStyle='#e8b063';c.beginPath();c.arc(581,390,24,0,tau);c.fill();
    c.fillStyle='#412128';c.beginPath();c.arc(581,390,7,0,tau);c.fill();
  }));
  const head=rig.nb('head'),hat=group(head,-.008,.180,-.014);
  hat.rotation.z=.14;hat.rotation.x=-.12;
  const wine=mat(0x842535,.02,.92);
  const crown=mesh(hat,new T.LatheGeometry([[.082,-.039],[.114,-.031],[.127,-.007],[.136,.007],[.136,.021],[.126,.036],[.102,.045],[.056,.051],[0,.052]].map(a=>new T.Vector2(...a)),80),wine);
  crown.scale.z=1.08;
  wine.side=T.DoubleSide;
  disc(hat,wine,.006,.023,0,.056,0);
  rim(hat,mat(0x421929),.113,.0055,0,-.03,0).scale.y=1.08;
  const pin=group(hat,-.073,.011,.117);pin.rotation.y=-.55;
  disc(pin,ink,.016,.005).rotation.x=Math.PI/2;
  rim(pin,brass,.016,.0017,0,0,.004).rotation.x=0;
  disc(pin,brass,.006,.004,0,0,.004).rotation.x=Math.PI/2;
  for(const sign of [-1,1]){
    const e=group(head,.088*sign,.015,.045);
    rim(e,brass,.011,.00155,0,-.009,0).rotation.x=0;
    sphere(e,pearl,.006,0,-.023,0);
  }

  box(scene,walnut,2.4,.058,.76,0,.971,.405);
  box(scene,walnut,.49,.058,.63,-.745,.971,-.29);
  box(scene,darkwood,5,.1,4,0,.3,-.4);
  box(scene,darkwood,1.3,2.8,.065,2.008,1.4,-.982);
  for(let i=0;i<13;i++)box(scene,oak,.028,2.8,.034,1.39+i*.052,1.4,-.93);
  box(scene,darkwood,1.7,.69,.2,-.657,.441,-.963);
  box(scene,walnut,1.7,.33,.23,.86,.467,-1.02);
  box(scene,felt,.47,.021,.38,.022,1.010,.386);
  shadow(scene,.055,1.021,.37,.365,.26,.56);
  box(scene,brass,.46,.002,.002,.022,1.021,.57);
  const player=group(scene,-.4,1,.37);
  player.name='turntable';
  shadow(scene,-.4,1.0006,.37,.73,.57,.9);
  for(const x of [-.174,.174])for(const z of [-.128,.128])disc(player,ink,.022,.028,x,.014,z);
  box(player,darkwood,.438,.052,.355,0,.048,0);
  box(player,oak,.436,.012,.353,0,.078,0);
  box(player,brass,.437,.0015,.354,0,.071,0);
  box(player,ink,.419,.004,.337,0,.084,0);
  const platter=group(player,-.036,.086,0);
  disc(platter,silver,.151,.026,0,.014,0);
  for(let y=.006;y<.026;y+=.005)rim(platter,black,.151,.0014,0,y,0);
  disc(platter,black,.15,.005,0,.029,0);
  // 刻纹的高光沿切线分布，反射留在灯下，贴标随碟片转动。
  const wax=texture(1024,1024,c=>{
    c.translate(512,512);
    const g=c.createConicGradient(.48,0,0);
    for(let i=0;i<=4;i++){
      g.addColorStop(i/4,'#161822');
      if(i<4){
        g.addColorStop((i+.32)/4,'#23262c');
        g.addColorStop((i+.52)/4,i%2?'#757e81':'#ae8f75');
        g.addColorStop((i+.79)/4,'#202128');
      }
    }
    c.fillStyle=g;c.fillRect(-512,-512,1024,1024);
    for(let r=176;r<512;r+=2.55){
      c.lineWidth=r%61<5?2:1;c.strokeStyle='rgba(5,7,13,'+rand.range(.22,.61)+')';
      c.beginPath();c.arc(0,0,r,0,tau);c.stroke();
    }
  });
  mesh(platter,new T.CircleGeometry(.15,120),new T.MeshBasicMaterial({map:wax}),0,.032,0).rotation.x=-Math.PI/2;
  const label=group(platter,0,.0327,0);label.name='record-label';
  mesh(label,new T.CircleGeometry(.05,64),new T.MeshBasicMaterial({map:sleeve})).rotation.x=-Math.PI/2;
  rim(label,ivory,.046,.0007);
  disc(label,brass,.0034,.017,0,.003,0);
  const base=group(player,.147,.086,-.105);
  disc(base,silver,.028,.031,0,.016,0);
  disc(base,ink,.021,.024,0,.041,0);
  disc(base,brass,.014,.035,0,.062,0);
  pipe(base,silver,.004,[[.014,.066,-.054],[0,.066,0],[-.036,.066,.116],[-.057,.066,.135],[-.085,.064,.14]]);
  disc(base,ink,.017,.044,.015,.066,-.054).rotation.x=Math.PI/2;
  box(base,black,.05,.015,.018,-.097,.058,.14);
  box(base,red,.019,.011,.012,-.112,.046,.14);
  disc(base,silver,.0009,.008,-.112,.0365,.14);
  for(const x of [-.191,.148]){
    disc(player,brass,.012,.007,x,.09,.131);
    disc(player,ink,.009,.004,x,.095,.131);
  }
  const led=basic(0xff7744);
  sphere(player,led,.003,.174,.087,.131);
  for(const x of [-.201,.201])for(const z of [-.159,.159])disc(player,brass,.003,.002,x,.087,z);

  const receiver=group(scene,.425,1,.36);
  receiver.rotation.y=-.14;
  shadow(scene,.42,1.001,.36,.63,.57,.84);
  box(receiver,walnut,.374,.156,.29,0,.082,0);
  box(receiver,ink,.36,.148,.008,0,.081,.145);
  box(receiver,silver,.352,.053,.009,0,.037,.151);
  const gauge=texture(480,208,c=>{
    c.fillStyle='#ffce7f';c.fillRect(0,0,480,208);
    c.fillStyle='#322727';c.font='bold 44px serif';c.textAlign='center';c.fillText('VU',240,148);
    c.translate(240,257);
    for(let i=0;i<29;i++){
      c.save();c.rotate((i-14)*.055);
      c.fillStyle=i>21?'#b22417':'#291c17';c.fillRect(-2,-224,4,i%4?13:30);
      c.restore();
    }
  });
  const needles=[];
  for(const x of [-.084,.084]){
    box(receiver,brass,.154,.073,.004,x,.108,.149);
    box(receiver,new T.MeshBasicMaterial({map:gauge}),.147,.064,.002,x,.108,.152);
    const pin=group(receiver,x,.078,.154);
    box(pin,black,.0019,.052,.001,0,.026,0);
    needles.push(pin);
    disc(receiver,ink,.009,.005,x,.074,.155).rotation.x=Math.PI/2;
  }
  for(const x of [-.147,-.101,-.056,.12]){
    const radius=x===.12?.029:.018;
    disc(receiver,ink,radius,.023,x,.038,.165).rotation.x=Math.PI/2;
    disc(receiver,silver,radius*.84,.002,x,.038,.177).rotation.x=Math.PI/2;
    box(receiver,black,.0015,radius*.5,.001,x,.038+radius*.55,.179);
  }
  const lights=[];
  for(let i=0;i<9;i++){
    const m=basic(i<7?0x92e8bf:0xe55439);
    lights.push(m);box(receiver,m,.006,.016,.003,-.015+.009*i,.038,.157);
  }

  // 墙龛收录两层唱片，纸套切边上保留褪色的色块和断续压线。
  const library=group(scene,-.624,1.36,-.976);
  box(library,darkwood,1.52,1.59,.057,0,0,-.17);
  const spines=texture(1536,512,(c,w,h)=>{
    c.fillStyle='#140f0d';c.fillRect(0,0,w,h);
    for(let x=0;x<w;){
      const width=rand.int(5,19),top=rand.int(28,79);
      c.fillStyle=rand.pick(['#7f3830','#183753','#476659','#dcb998','#eadabd','#622b24','#392329','#1b1a1e','#ab7f47']);
      c.fillRect(x,top,width-1,h-top);
      c.fillStyle=rand.pick(['#ffe9adab','#0e080eae']);
      c.fillRect(x+2,top+26,width-4,7);c.fillRect(x+2,top+40,width-4,2);
      for(let j=0;j<12;j++)c.fillRect(x+width*.4,top+97+j*13,width*.2,rand.int(2,10));
      c.fillRect(x,h-60,width,27);x+=width;
    }
    const g=c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#1d0b079e');g.addColorStop(.45,'#1e0b0611');g.addColorStop(1,'#190808a0');
    c.fillStyle=g;c.fillRect(0,0,w,h);
  });
  const records=mat(0xffffff);records.map=spines;
  for(const x of [-.746,-.25,.25,.746])box(library,oak,.032,1.6,.367,x,0,0);
  for(const y of [-.75,-.37,.01,.39,.77])box(library,walnut,1.52,.031,.37,0,y,0);
  for(const x of [-.498,0,.498])for(const y of [-.56,-.18,.2,.58]){
    box(library,records,.459,.344,.294,x,y,-.013);
  }
  const display=group(library,-.502,.213,.168);
  display.rotation.x=-.08;
  box(display,print,.348,.348,.012);
  box(library,brass,.38,.016,.06,-.50,.04,.177);

  // 另一侧雨窗后的树林和远楼。白天与夜晚沿用相同的轮廓。
  function skyline(sky,ground,leaf,lit){
    const rng=makeRng(859);
    return texture(768,768,c=>{
      const g=c.createLinearGradient(0,0,0,760);
      g.addColorStop(0,sky);g.addColorStop(.72,ground);c.fillStyle=g;c.fillRect(0,0,768,768);
      for(let i=0;i<10;i++){
        const top=rng.range(230,475),x=i*86;
        c.fillStyle=leaf;c.globalAlpha=.58;c.fillRect(x,top,78,570);
        c.fillStyle=lit;c.globalAlpha=.85;
        for(let j=0;j<4;j++)for(let k=0;k<7;k++)if(rng()<.36)c.fillRect(x+7+j*17,top+k*25+13,10,14);
      }
      c.fillStyle=leaf;
      for(let i=0;i<740;i++){
        const x=rng()*768;
        c.globalAlpha=rng.range(.18,.66);
        c.beginPath();c.arc(x,530+143*Math.sin(x*.009)+rng()*200,rng.range(4,23),0,tau);c.fill();
      }
      c.globalAlpha=1;c.filter='blur(5px)';c.drawImage(c.canvas,0,0);
    });
  }
  const skylineView=windowView(T,
    skyline('#6f93af','#ffd29e','#585e47','#ffe1ab'),
    skyline('#524969','#d38570','#3e3841','#ffcc76'),
    skyline('#0d2136','#275169','#101f29','#ffcd73'));
  const pane=group(scene,.745,1.36,-.978);
  mesh(pane,new T.PlaneGeometry(1.85,1.75),skylineView,.09,0,-.42);
  const rainGlassAt=rainGlass(T,pane,1.24,1.45,0,0,-.01);
  for(const x of [-.61,-.04,.61])box(pane,walnut,.035,1.52,.13,x,0,0);
  for(const y of [-.72,.252,.72])box(pane,walnut,1.277,.037,.137,0,y,0);
  const bench=group(scene,.77,.914,-.54);
  box(bench,oak,1.32,.078,.72,0,0,0);
  box(bench,walnut,1.28,.45,.70,0,-.26,0);
  // 胡桃木倒相音箱与布边纸盆。
  const speaker=group(bench,.045,.042,0);speaker.rotation.y=-.35;
  box(speaker,oak,.339,.536,.27,0,.268,0);
  box(speaker,ink,.312,.51,.016,0,.268,.133);
  for(const [h,r] of [[.196,.13],[.418,.058]]){
    disc(speaker,black,r,.014,0,h,.142).rotation.x=Math.PI/2;
    rim(speaker,brass,r,.002,0,h,.151).rotation.x=0;
    rim(speaker,ink,r*.87,.01,0,h,.15).rotation.x=0;
    const cone=mesh(speaker,new T.CylinderGeometry(.01,r*.81,.033,54),mat(0x3f4244),0,h,.141);
    cone.rotation.x=-Math.PI/2;
    sphere(speaker,black,r*.35,0,h,.142);
    for(const a of [.25,.75,1.25,1.75])sphere(speaker,silver,.0035,Math.cos(a*Math.PI)*r,h+Math.sin(a*Math.PI)*r,.153);
  }
  box(speaker,brass,.068,.011,.003,0,.037,.144);
  const lamp=group(scene,-.745,1,-.048);
  disc(lamp,brass,.104,.016,0,.01,0);
  disc(lamp,brass,.007,.325,0,.174,0);
  const linen=mat(0xffdba4);linen.emissive.setHex(0xff9851);
  mesh(lamp,new T.CylinderGeometry(.102,.15,.194,64,1,true),linen,0,.405,0);
  for(const [r,y] of [[.15,.308],[.102,.502]])rim(lamp,brass,r,.002,0,y,0);
  for(let i=0;i<30;i++){
    const a=i*tau/30;
    const seam=box(lamp,brass,.001,.2,.001,.126*Math.cos(a),.405,.126*Math.sin(a));
    seam.rotation.order='YXZ';seam.rotation.y=Math.PI/2-a;seam.rotation.x=-.241;
  }
  const warm=put(lamp,new T.PointLight(0xffb371,.52,1.73,1.64),.047,.359,.16);
  const windowLight=put(scene,new T.DirectionalLight(0xffd8ae,1.46),1.6,2,-.81);
  const key=put(scene,new T.DirectionalLight(0xffecd9,1.1),-.3,1.92,1.83);
  key.target.position.set(-.17,1.12,.13);scene.add(key.target);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-.82,right:.82,top:.77,bottom:-.8,near:.1,far:4});
  key.shadow.camera.updateProjectionMatrix();key.shadow.bias=-.00028;key.shadow.normalBias=.0015;
  const ambient=new T.HemisphereLight(0xecebef,0x755245,.68);scene.add(ambient);
  const day=new T.Color(0xffd6a4),night=new T.Color(0x90b1d3);
  for(const prop of [player,receiver,rig.vrm.scene])prop.traverse(o=>{
    if(!o.isMesh||o.material?.isMeshBasicMaterial)return;
    o.castShadow=true;
    if(!o.isSkinnedMesh)o.receiveShadow=true;
  });
  // 唱片机下的软影来自固定机柜；小零件的遮挡由唱机内部光照实时计算。
  const shots=[[-.19,1.584,1.59,-.048,1.261,.075,36],[-.635,1.53,.865,-.387,1.095,.37,32]];
  function setShot(i){
    const [x,y,z,a,b,c,fov]=shots[i];
    camera.position.set(x,y,z);camera.lookAt(a,b,c);camera.fov=fov;
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  setShot(0);
  const look=v(),deck=v(-.36,1.118,.4),listener=v(-.19,1.54,1.5),dial=v(.32,1.08,.494);
  let alert=false;
  perf.idle(false,{activity:'reading'});perf.penInHand=false;
  perf.gaze(()=>look,{hold:-1,follow:.57,slow:.21});
  const hidden=[rig.pen,rig.phone,rig.phoneShadow,rig.keyboard,rig.mug,rig.cup2,rig.card].filter(Boolean);
  return {
    shots:['直播','唱机'],setShot,
    reject(on){alert=on;},
    weather({dark,rain},time){
      skylineView.uniforms.dark.value=dark;
      rainGlassAt(rain,time);
      windowLight.color.copy(day).lerp(night,dark);windowLight.intensity=1.34-.82*dark;
      ambient.intensity=.82-.34*dark;
      warm.intensity=.09+.47*dark;linen.emissiveIntensity=.12+.85*dark;
    },
    before(time){
      const phase=time%23;
      look.copy(alert||phase>18?listener:phase>11?dial:deck);
    },
    tick(time,dt,voice=0){
      for(const o of hidden)o.visible=false;
      label.rotation.y=-time*tau*5/9;
      const level=alert?0:Math.min(1,voice*1.36);
      needles.forEach((o,i)=>{
        const value=level*(.91+.09*Math.sin(time*5+i*2.09));
        const target=.79-value*1.58;
        o.rotation.z=T.MathUtils.damp(o.rotation.z,target,target<o.rotation.z?26:10,dt);
      });
      lights.forEach((m,i)=>m.color.setHex(i<7?0x92e8bf:0xe55439).multiplyScalar(i<level*9?1:.046));
      led.color.setHex(0xff7744).multiplyScalar(.45+.55*level);
    },
    render(){
      const was=renderer.shadowMap.enabled;
      renderer.shadowMap.enabled=true;
      renderer.render(scene,camera);
      renderer.shadowMap.enabled=was;
    },
  };
}
