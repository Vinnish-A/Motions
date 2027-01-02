import {dress,contact} from './studio-textile.js';
import drive from '../../motions/platform_race.js';
import {race} from './game-race.js';

// 小窗用机位前的显示屏补光，背面是直播桌旁的双风扇主机和隔音棉。
export function setup({THREE:T,scene,camera,rig,perf,renderer}) {
  const dark = new T.MeshStandardMaterial({color:0x161629,roughness:.47});
  const violet = new T.MeshStandardMaterial({color:0x6639a6,roughness:.6});
  const pad = new T.MeshStandardMaterial({color:0x262744,roughness:.85});
  const led = new T.MeshBasicMaterial({color:0x9effeb});
  const pink = new T.MeshBasicMaterial({color:0xee69c6});
  const white = new T.MeshStandardMaterial({color:0xe5ecf5,roughness:.36});
  function mesh(parent,geo,mat,x,y,z) {
    const m = new T.Mesh(geo,mat);
    m.position.set(x,y,z); parent.add(m);
    return m;
  }
  const box = (p,m,x,y,z,w,h,d) => mesh(p,new T.BoxGeometry(w,h,d),m,x,y,z);
  const sphere = (p,m,x,y,z,w,h,d) => {
    const s = mesh(p,new T.SphereGeometry(1,32,20),m,x,y,z);
    s.scale.set(w,h,d);
    return s;
  };
  const cable = (p,m,r,points) => {
    const curve = new T.CatmullRomCurve3(points.map(pt=>new T.Vector3(...pt)));
    return mesh(p,new T.TubeGeometry(curve,32,r,10,false),m,0,0,0);
  };

  // 配件跟随原模型的标准骨，不把头戴设备烘进角色。
  const head = rig.nb('head');
  for (const s of [-1,1]) {
    sphere(head,pad,s*.104,.063,0,.026,.066,.056);
    sphere(head,white,s*.127,.066,0,.024,.059,.052);
    sphere(head,dark,s*.139,.065,0,.018,.046,.042);
    const rim = mesh(head,new T.TorusGeometry(.035,.003,8,32),led,s*.15,.066,.001);
    rim.rotation.y = Math.PI/2;
    const points = [[s*.127,.075,.004],[s*.115,.158,.002],[s*.077,.205,.001],[s*.028,.22,.001],[-.002*s,.221,0]];
    cable(head,violet,.015,points);
    cable(head,pink,.003,points.map(([x,y,z])=>[x,y,z+.014]));
    const tab = mesh(head,new T.ConeGeometry(.041,.062,3),white,s*.079,.219,.001);
    tab.rotation.z=-s*.32;
    const inset = mesh(head,new T.ConeGeometry(.023,.038,3),led,s*.079,.215,.015);
    inset.rotation.z=-s*.32;
  }
  cable(head,dark,.004,[[.127,.054,.036],[.115,.019,.095],[.077,.016,.123],[.060,.006,.128]]);
  sphere(head,pad,.060,.006,.128,.015,.01,.011);
  sphere(head,pink,.052,.006,.137,.004,.003,.003);

  const chest = rig.nb('upperChest');
  // 07 号队服的面料随原有蒙皮弯曲。袖口、拼接、布章都留在同一张图里。
  const cloth=document.createElement('canvas');
  cloth.width=1024;cloth.height=2048;
  const c=cloth.getContext('2d');
  const base=c.createLinearGradient(0,172,0,820);
  base.addColorStop(0,'#20224a');base.addColorStop(.49,'#5c40a2');base.addColorStop(1,'#261f4e');
  c.fillStyle=base;c.fillRect(0,0,1024,2048);
  for(const side of [-1,1]){
    c.save();c.translate(512,0);c.scale(side,1);
    c.beginPath();c.moveTo(0,480);c.lineTo(245,235);c.lineTo(476,211);
    c.lineTo(418,480);c.lineTo(278,451);c.lineTo(249,822);c.lineTo(0,822);c.closePath();
    c.fillStyle='#211f42';c.fill();
    for(const [y,width,color] of [[0,23,'#7d62d1'],[22,5,'#71eaed'],[32,3,'#a9a0f9']]){
      c.strokeStyle=color;c.lineWidth=width;
      c.beginPath();c.moveTo(0,460+y);
      c.lineTo(225,285+y);c.lineTo(450,284+y);c.stroke();
    }
    for(let i=0;i<4;i++){
      c.fillStyle=i===0?'#75f5ed':'#fcf5ff';
      c.beginPath();c.moveTo(109+i*21,179);c.lineTo(125+i*21,173);
      c.lineTo(318+i*21,276);c.lineTo(304+i*21,276);c.fill();
    }
    c.beginPath();c.moveTo(373,193);c.lineTo(284,415);c.lineTo(245,800);
    c.lineWidth=3;c.strokeStyle='#7c7397';c.setLineDash([5,4]);c.stroke();c.setLineDash([]);
    c.beginPath();c.moveTo(456,246);c.lineTo(381,489);
    c.lineWidth=12;c.strokeStyle='#948ada';c.stroke();
    c.restore();
  }
  c.fillStyle='#17162c';c.fillRect(504,220,16,598);
  c.fillStyle='#9281ba';for(let i=0;i<94;i++)c.fillRect(506,258+6*i,12,2);
  c.font='italic 900 66px sans-serif';c.fillStyle='#efeacb';c.fillText('07',386,372);
  c.strokeStyle='#96eff1';c.lineWidth=5;c.beginPath();c.moveTo(550,359);c.lineTo(598,324);c.lineTo(628,324);c.stroke();
  c.beginPath();c.moveTo(566,359);c.lineTo(610,334);c.stroke();
  dress(T,rig,new T.CanvasTexture(cloth));
  const neck = mesh(chest,new T.CylinderGeometry(.057,.065,.032,48,1,true),dark,0,.143,0);
  neck.scale.z=.93;
  for(const y of [.155,.15]){
    const trim=mesh(chest,new T.TorusGeometry(.059,.0018,8,46),y===.155 ? violet : white,0,y,0);
    trim.scale.y=.93;trim.rotation.x=Math.PI/2;
  }
  box(chest,pad,0,.092,.068,.012,.023,.005);
  box(chest,white,0,.089,.072,.007,.016,.003);
  const shade=contact(T);
  const deskMat=new T.MeshStandardMaterial({color:0x212337,roughness:.64});
  box(scene,deskMat,0,.977,.369,2.1,.046,.692);
  box(scene,dark,.043,1.001,.23,.72,.002,.337);
  box(scene,violet,.043,1.002,.396,.72,.002,.002);
  rig.keyboard.position.z+=.052;
  perf.env.points.keyboard.z+=.052;
  shade(scene,0,1.003,rig.keyboard.position.z,.49,.23);
  const palms=[-1,1].map(x=>shade(scene,x*.09,1.016,.188,.186,.189,.42));
  const keys=rig.keyboard.children[1];
  const cap=new T.Matrix4();
  const pressed=new T.Color(0x91fffa),rest=[new T.Color(0xe5a6f7),new T.Color(0x8cdef7)],tint=new T.Color();
  const playKeys=[[21,36,51,50],[26,43,60,61]];

  shade(scene,.41,1.114,-.718,.62,.7);
  shade(scene,.605,1.114,-.514,.239,.21);
  shade(scene,-.7,1.321,-.977,.59,.65,.97).rotation.x=0;
  for(const x of [-1,1]){
    cable(scene,white,.001,[[x*.336,1.004,.096],[x*.339,1.004,.306],[x*.285,1.004,.36]]);
  }
  box(scene,pad,0,1.4,-1.14,6,3,.1);
  const ridges = new T.InstancedMesh(new T.BoxGeometry(.023,.248,.023),pad,13*4*5);
  const matrix = new T.Matrix4();
  let index=0;
  for (let i=-6;i<=6;i++) {
    for(let j=0;j<4;j++) {
      const tile = box(scene,(i+j)%2 ? dark : pad, i*.26,1.1+.26*j,-1.04,.253,.253,.083);
      if ((i+j)%2) tile.rotation.z=Math.PI/2;
      tile.updateMatrix();
      for (let k=-2;k<=2;k++) {
        matrix.makeTranslation(k*.048,0,.047).premultiply(tile.matrix);
        ridges.setMatrixAt(index++,matrix);
      }
    }
  }
  scene.add(ridges);
  // 灯管沿墙转折，机箱压在搁板上。
  cable(scene,pink,.012,[[-1.82,1.68,-.963],[-.49,1.68,-.963],[-.28,1.895,-.963],[.95,1.895,-.963]]);
  box(scene,dark,.41,1.093,-.69,1.1,.04,.74);
  box(scene,violet,.41,1.087,-.318,1.1,.003,.004);
  for (const x of [.07,.76]) {
    box(scene,pad,x,.92,-.985,.054,.306,.053);
    box(scene,pad,x,.933,-.832,.051,.414,.04).rotation.x=Math.PI/4;
  }
  // 监视器背缘露在近景左下角，接线从后盖垂落。
  const display = new T.Group();
  display.position.set(-.23,1.22,.46);
  display.rotation.y=.17;
  display.rotation.z=-.042;
  scene.add(display);
  box(display,dark,0,0,0,.32,.267,.038);
  box(display,pad,0,0,.021,.23,.189,.015);
  for (const x of [-.102,.102]) for(const y of [-.08,.08])
    sphere(display,dark,x,y,.03,.003,.003,.001);
  for (let j=0;j<12;j++) box(display,dark,-.094+.007*j,.067,.03,.004,.026,.002);
  // 电源指示灯，背盖贴纸和桌面反光。
  box(display,led,-.121,-.11,.021,.009,.003,.003);
  box(display,white,-.067,-.043,.03,.054,.029,.0015);
  for(let j=0;j<17;j++)box(display,dark,-.089+j*.0026,-.042,.031,.0008+(j%3)*.00041,.016,.001);
  box(display,pad,0,-.072,.044,.056,.053,.036);
  sphere(display,dark,0,-.072,.065,.017,.017,.008);
  box(display,dark,0,-.162,.039,.029,.137,.023);
  box(display,pad,0,-.215,0,.221,.01,.136);
  for (let i=0;i<7;i++) box(display,dark,.009*i+.048,.067,.03,.005,.026,.002);
  box(display,violet,.16,0,.001,.004,.266,.034);
  box(display,pink,.159,.037,.018,.004,.138,.004);
  cable(display,dark,.004,[[.126,.016,.02],[.146,-.054,.031],[.188,-.145,.033],[.142,-.194,.037]]);
  const tower = new T.Group();
  tower.position.set(.415,1.113,-.73);
  tower.rotation.y=-.5;
  scene.add(tower);
  box(tower,dark,0,.228,0,.241,.456,.409);
  box(tower,pad,0,.232,.207,.219,.428,.009);
  box(tower,white,.047,.439,.213,.086,.004,.004);
  box(tower,pink,.091,.439,.213,.012,.004,.004);
  // 机箱盖板、压边、螺钉、侧面散热缝。
  box(tower,pad,.121,.229,0,.005,.422,.382);
  for (const x of [-1,1]) for (const y of [-1,1])
    sphere(tower,white,.125,.229+y*.196,x*.175,.002,.003,.003);
  for (let i=0;i<10;i++) box(tower,dark,.125,.332,-.09+.015*i,.002,.092,.007);

  // 机箱旁的奖杯压在深色底座上。
  const brass = new T.MeshStandardMaterial({color:0xffb855,metalness:.55,roughness:.26,emissive:0x452004});
  const trophy = new T.Group();
  trophy.position.set(.606,1.113,-.52);
  trophy.rotation.y=-.32;
  scene.add(trophy);
  box(trophy,pad,0,.025,0,.128,.05,.121);
  box(trophy,brass,0,.025,.061,.092,.029,.002);
  for (const x of [-1,1]) {
    sphere(trophy,dark,x*.039,.025,.063,.0017,.0017,.001);
    cable(trophy,brass,.005,[[x*.05,.228,0],[x*.088,.231,0],[x*.082,.196,0],[x*.046,.16,0]]);
  }
  const profile = [[0,.05],[.048,.05],[.045,.061],[.026,.068],[.012,.085],
    [.01,.108],[.015,.117],[.018,.128],[.015,.135],[.046,.157],[.056,.18],
    [.058,.207],[.062,.232],[.064,.24],[.058,.241],[.055,.223],[.048,.177],[0,.148]];
  mesh(trophy,new T.LatheGeometry(profile.map(pt=>new T.Vector2(...pt)),36),brass,0,0,0);
  box(trophy,dark,0,.025,.064,.037,.002,.001);
  for (const y of [.16,.238])
    mesh(trophy,new T.TorusGeometry(y===.16 ? .048 : .063,.003,8,36),brass,0,y,0).rotation.x=Math.PI/2;
  // 海报以带背板的相框固定在吸音墙上。
  const game = race();
  const poster=new T.Group();
  poster.position.set(-.704,1.375,-.931);
  poster.rotation.z=-.023;
  scene.add(poster);
  box(poster,dark,0,0,0,.359,.456,.03);
  box(poster,white,0,0,.016,.337,.436,.003);
  const map=new T.CanvasTexture(game.poster);
  map.colorSpace=T.SRGBColorSpace;
  const print = new T.MeshBasicMaterial({map});
  mesh(poster,new T.PlaneGeometry(.319,.417),print,0,0,.018);
  const fans=[];
  for (const y of [.131,.329]) {
    const fan = new T.Group();
    fan.position.set(0,y,.226);
    tower.add(fan); fans.push(fan);
    mesh(fan,new T.TorusGeometry(.083,.006,8,36),led,0,0,0);
    mesh(fan,new T.TorusGeometry(.073,.003,8,36),violet,0,0,0);
    mesh(fan,new T.CircleGeometry(.024,24),dark,0,0,.012);
    for (let i=0;i<7;i++) {
      const a=i*Math.PI*2/7;
      const blade=sphere(fan,violet,.041*Math.cos(a),.041*Math.sin(a),0,.036,.013,.005);
      blade.rotation.z=a+.42;
    }
  }
  sphere(scene,dark,0,1.284,-.239,.225,.284,.069);
  for (const s of [-1,1]) {

    sphere(scene,dark,s*.155,1.28,-.158,.091,.252,.074);
    cable(scene,violet,.011,[[0,1.537,-.181],[s*.048,1.536,-.15],[s*.077,1.532,-.135],[s*.192,1.444,-.09],[s*.217,1.25,-.082],[s*.209,1.211,-.126]]);
  }

  function light(color,x,y,z,strength) {
    const l = new T.PointLight(color,strength,2,2);
    l.position.set(x,y,z);
    scene.add(l);
    return l;
  }
  const strip = light(0xff37b6,-.47,1.71,-.81,.57);
  light(0xffb074,.647,1.433,-.447,.062);
  light(0xb64379,-.267,1.43,.025,.042);
  light(0x48dbff,.29,1.48,-.368,.145);
  const monitor = light(0x92dbff,-.21,1.44,.56,.26);
  const fill=new T.HemisphereLight(0xa0b4ea,0x583d68,.63);
  scene.add(fill);
  const key = new T.DirectionalLight(0xffe0dd,1.05);
  key.position.set(-.6,1.2,1.1);
  scene.add(key);
  const daylight = new T.Color(0xffd6b1), dusk = new T.Color(0xedbcd5), night = new T.Color(0xa0b4ea);
  const signal={time:0,panic:0,drift:0,brake:0,delay:0};
  let alarm=null;
  perf.penInHand=false;
  perf.play(drive.name,{signal});

  const video = new T.CanvasTexture(game.canvas);
  video.colorSpace = T.SRGBColorSpace;
  video.generateMipmaps = false;
  video.minFilter = T.LinearFilter;
  const screen = new T.Scene();
  screen.background = video;
  const w=320,h=248, viewport=new T.Vector4();
  let shot=0;
  camera.aspect=w/h;
  camera.fov=29;
  camera.position.set(.14,1.48,1.07);
  camera.lookAt(.014,1.405,0);
  camera.updateProjectionMatrix();
  const hostCamera = camera.clone();
  hostCamera.aspect=16/9;
  hostCamera.position.set(.281,1.583,1.210);
  hostCamera.fov=36.7;
  hostCamera.lookAt(.012,1.311,.091);
  hostCamera.updateProjectionMatrix();
  return {
    shots:['直播','赛道','主播'],
    weather(sky,t) {
      const {dark}=sky;
      game.weather(sky,t);
      // 画外窗光退去，吸音墙上的灯带和屏幕反光逐渐显出来。
      fill.color.copy(daylight).lerp(dusk,Math.min(1,2*dark)).lerp(night,Math.max(0,2*dark-1));
      fill.intensity=1.10-.47*dark;
      key.color.copy(daylight).lerp(night,dark*.46);
      key.intensity=1.42-.37*dark;
      strip.intensity=.15+.42*dark;
      monitor.color.copy(daylight).lerp(night,dark);
      // 海报仍然是夕阳那张，纸面只能反射室内的光。
      print.color.setRGB(.92-.58*dark,.81-.53*dark,.73-.23*dark);
    },
    setShot(index) { shot=index; },
    reject(on) {
      if(on) alarm??=perf.time;
      else alarm=null;
    },
    before(t,dt=0) {
      // 松油门，车偏向护栏，再急打方向。三个机位共用同一段失误和车速。
      const s=alarm===null ? 0 : perf.time-alarm;
      const ramp=(a,b)=>T.MathUtils.smoothstep(s,a,b);
      signal.panic=ramp(0,.22);
      signal.shock=signal.panic-ramp(.66,1.7);
      signal.drift=.78*ramp(.18,1.06)-.37*ramp(1.06,1.62)+.15*ramp(1.62,2.1);
      signal.brake=ramp(.48,1.16)-.39*ramp(1.3,2.35);
      signal.delay=alarm===null ? 0 : signal.delay+dt*.74*signal.brake;
      signal.time=t-signal.delay;
      perf.env.points.monitor.set(-.144,1.378,.72);
    },
    tick(t) {
      for(const p of [rig.phone,rig.pen,rig.cup2,rig.mug,rig.phoneShadow])if(p)p.visible=false;
      // 方向键和加速键随同一只手指沉下去，光从键缝中露出来。
      const fingers=[perf.P.R.fingers,perf.P.L.fingers];
      for(const [j,side] of ['R','L'].entries()){
        const wrist=rig.effectorWorld(side,'palm');
        palms[j].position.set(wrist.x,1.016,wrist.z+.02);
        for(let k=0;k<4;k++) {
          const i=playKeys[j][k];
          keys.getMatrixAt(i,cap);
          const press=Math.max(0,(fingers[j]?.[k+1]||0)*5);
          cap.elements[13]=.007-.0025*press;
          keys.setColorAt(i,tint.copy(rest[j]).lerp(pressed,press));
          keys.setMatrixAt(i,cap);
        }
      }
      keys.instanceMatrix.needsUpdate=true;
      keys.instanceColor.needsUpdate=true;
      for (const fan of fans) fan.rotation.z=t*4;
      monitor.intensity=.095+.019*Math.sin(1.8*t);
    },
    render(t) {
      if (shot===2) return renderer.render(scene,hostCamera);
      game.draw(t,shot===1,signal);
      video.needsUpdate=true;
      renderer.render(screen,camera);
      if (shot===1) return;
      renderer.getViewport(viewport);
      const sx=viewport.z/game.canvas.width, sy=viewport.w/game.canvas.height;
      renderer.setScissorTest(true);
      renderer.setViewport(944*sx,48*sy,w*sx,h*sy);
      renderer.setScissor(944*sx,48*sy,w*sx,h*sy);
      renderer.render(scene,camera);
      renderer.setScissorTest(false);
      renderer.setViewport(viewport);
    },
    dispose() { video.dispose(); map.dispose(); }
  };
}
