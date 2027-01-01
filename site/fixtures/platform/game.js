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
  cable(head,dark,.004,[[.127,.054,.036],[.115,.019,.095],[.077,.016,.123],[.047,.009,.131]]);
  sphere(head,pad,.046,.009,.131,.015,.01,.011);
  sphere(head,pink,.038,.01,.14,.004,.003,.003);

  const chest = rig.nb('upperChest');
  // 外套跟随上胸，领口和原衬衫叠穿。
  const jacket = new T.LatheGeometry([
    [.167,-.15],[.176,-.052],[.178,.019],[.169,.078],[.127,.119],[.082,.143],[.066,.148]
  ].map(([r,y])=>new T.Vector2(r,y)),48);
  // 前襟留出余量，到喉部逐渐收窄，发梢下方内收。
  const fabric = jacket.attributes.position;
  for (let i=0;i<fabric.count;i++) {
    const z=fabric.getZ(i);
    const ease=Math.max(0,Math.min(1,(.09-fabric.getY(i))*9));
    const tuck = Math.min(1, Math.abs(fabric.getX(i))/.092) * Math.max(0,1-Math.abs(fabric.getY(i)-.06)/.076);
    fabric.setZ(i,z*(.69-tuck*.165)+.008+Math.max(0,z)**2*ease);
  }
  jacket.computeVertexNormals();
  mesh(chest,jacket,violet,0,0,0);
  const neck = mesh(chest,new T.CylinderGeometry(.068,.075,.044,36),dark,0,.141,0);
  neck.scale.z=.91;
  for (const s of [-1,1]) {
    const sleeve = sphere(chest,pad,.141*s,-.011,.013,.08,.158,.096);
    const panel = sleeve.geometry.attributes.position;
    for (let i=0;i<panel.count;i++) {
      const x=panel.getX(i);
      if (s*x<0) panel.setZ(i,panel.getZ(i)*(1+s*x*.55));
    }
    sleeve.geometry.computeVertexNormals();
    // 沿袖山缝两道反光滚边，内侧留给头发。
    for (const [x,color] of [[.153,led],[.168,white]]) {
      const seam = Array.from({length:15},(_,i)=>{
        const a = 1.68-i*.158, r=Math.sqrt(1-((x-.141)/.08)**2);
        return [s*x,r*.158*Math.sin(a)-.011,r*.096*Math.cos(a)+.013];
      });
      cable(chest,color,.004,seam);
    }
  }
  cable(chest,pad,.016,[[-.092,.127,0],[-.067,.124,.058],[0,.113,.101],[.067,.124,.058],[.092,.127,0]]);
  cable(chest,dark,.006,[[0,.113,.103],[0,.055,.137],[0,-.032,.163],[0,-.103,.158]]);
  box(chest,white,0,.081,.133,.01,.027,.009);

  box(scene,pad,0,1.4,-1.14,4,3,.1);
  const ridges = new T.InstancedMesh(new T.BoxGeometry(.023,.248,.023),pad,9*4*5);
  const matrix = new T.Matrix4();
  let index=0;
  for (let i=-4;i<=4;i++) {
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
  cable(scene,pink,.012,[[-1.3,1.68,-.963],[-.49,1.68,-.963],[-.28,1.895,-.963],[.95,1.895,-.963]]);
  box(scene,dark,.41,1.093,-.69,1.1,.04,.74);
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
  box(display,dark,0,-.162,.031,.029,.104,.023);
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
  for (const s of [-1,1]) {
    sphere(scene,dark,s*.155,1.28,-.158,.091,.252,.074);
    cable(scene,violet,.011,[[s*.077,1.532,-.135],[s*.192,1.444,-.09],[s*.217,1.25,-.082]]);
  }

  function light(color,x,y,z,strength) {
    const l = new T.PointLight(color,strength,2,2);
    l.position.set(x,y,z);
    scene.add(l);
    return l;
  }
  light(0xff37b6,-.47,1.71,-.81,.57);
  light(0xffb074,.647,1.433,-.447,.062);
  light(0x95245d,-.267,1.43,.025,.084);
  light(0x48dbff,.29,1.48,-.368,.145);
  const monitor = light(0x92dbff,-.21,1.44,.56,.26);
  scene.add(new T.HemisphereLight(0xeaf2ff,0xe9bfed,1.1));
  const key = new T.DirectionalLight(0xffe0fa,1.34);
  key.position.set(-.6,1.2,1.1);
  scene.add(key);
  perf.typing(true);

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
  hostCamera.fov=30.5;
  hostCamera.position.set(.08,1.50,1.06);
  hostCamera.lookAt(.027,1.409,0);
  hostCamera.updateProjectionMatrix();
  return {
    shots:['直播','赛道','主播'],
    setShot(index) { shot=index; },
    before(t) {
      perf.env.points.monitor.set(-.125+.13*Math.sin(.47*t),1.42+.026*Math.cos(t*1.2),.72);
    },
    tick(t) {
      for (const fan of fans) fan.rotation.z=t*4;
      monitor.intensity=.26+.045*Math.sin(1.8*t);
    },
    render(t) {
      if (shot===2) return renderer.render(scene,hostCamera);
      game.draw(t,shot===1);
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
