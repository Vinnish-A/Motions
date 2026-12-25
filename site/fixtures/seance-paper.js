import * as THREE from 'three';

// 纸的坐标以玩家为正，0,0 是中间的小圈。墨迹和手共用舞台的米制坐标。
export const marks = { '是': [-.092, .047], '否': [.092, .047], '在': [-.098, -.043], '不在': [.098, -.043] };
for (let i = 0; i < 10; i++) marks[i] = [(i - 4.5) * .026, .096];

// 同一张桌子从玩家这一侧看，旧机位烘进背景的桌沿已对不上。贴面不写深度，遮挡仍由 rig.deskMask 负责。
function tabletop(desk, wood) {
  const cv=document.createElement('canvas');
  cv.width=2400; cv.height=720;
  const c=cv.getContext('2d');
  c.drawImage(wood,0,0,cv.width,cv.height);
  c.fillStyle='rgba(32,18,14,.54)'; c.fillRect(0,0,cv.width,cv.height);
  const pool=c.createRadialGradient(1430,300,50,1350,330,690);
  pool.addColorStop(0,'#ffe0a327'); pool.addColorStop(.55,'#26172550'); pool.addColorStop(1,'#080817cb');
  c.fillStyle=pool; c.fillRect(0,0,cv.width,cv.height);
  function shadow(x,y,w,h) {
    c.save(); c.translate(x,y); c.scale(w,h);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'#090510d9'); g.addColorStop(1,'#0a040e00');
    c.fillStyle=g; c.fillRect(-1,-1,2,2); c.restore();
  }
  shadow(815,336,100,60); shadow(1466,465,110,64);
  shadow(1190,105,345,155);
  c.shadowColor='#090512b0'; c.shadowBlur=10; c.shadowOffsetY=3;
  c.fillStyle='#160e1c96'; c.fillRect(998,206,360,258);
  const map=new THREE.CanvasTexture(cv); map.colorSpace=THREE.SRGBColorSpace; map.anisotropy=8;
  const face=new THREE.Mesh(new THREE.PlaneGeometry(desk.width,desk.depth),
    new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false,opacity:0}));
  face.position.set(desk.x,desk.top+.0002,desk.front-desk.depth/2);
  face.renderOrder=-9; face.rotation.x=-Math.PI/2;
  return face;
}

export function seancePaper(scene, origin, desk, wood) {
  const surface=tabletop(desk,wood);
  scene.add(surface);
  const cv = document.createElement('canvas'), w = cv.width = 1080, h = cv.height = 780;
  const p = cv.getContext('2d'), scale = 3000;
  const paper = p.createLinearGradient(0,0,w,h);
  paper.addColorStop(0,'#b5a383'); paper.addColorStop(.42,'#ede1bf'); paper.addColorStop(1,'#b2a08e');
  p.fillStyle = paper; p.fillRect(0,0,w,h);
  for(let y=54;y<h;y+=42) { p.fillStyle='rgba(63,95,137,.24)'; p.fillRect(0,y,w,2); }
  p.fillStyle='#a1504866'; p.fillRect(73,0,3,h);
  for(let y=38;y<h;y+=64){
    p.fillStyle='#372c29'; p.beginPath(); p.arc(26,y,11,0,Math.PI*2); p.fill();
  }
  const fold=p.createLinearGradient(w/2-18,0,w/2+18,0);
  fold.addColorStop(0,'#0000'); fold.addColorStop(.45,'#49220926'); fold.addColorStop(.52,'#fff3'); fold.addColorStop(1,'#fff0');
  p.fillStyle=fold; p.fillRect(0,0,w,h);
  // 圆珠笔纸页：右侧杯底留下两截浅褐的印子，纸边暗一点。
  for (let i=0;i<2;i++){
    p.strokeStyle=i?'#77411a1c':'#75401627'; p.lineWidth=i?3:6;
    p.beginPath(); p.arc(w-39+i*4,115,144-i*3,1.38,3.77); p.stroke();
  }
  const patina=p.createRadialGradient(w*.52,h*.42,120,w*.52,h*.42,660);
  patina.addColorStop(0,'#fff3cd00'); patina.addColorStop(1,'#53250442');
  p.fillStyle=patina; p.fillRect(0,0,w,h);
  const grain=p.getImageData(0,0,w,h);
  let seed=1031;
  for(let i=0;i<grain.data.length;i+=4) {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const value=(seed>>>28)-8;
    for(let k=0;k<3;k++) grain.data[i+k]+=value;
  }
  p.putImageData(grain,0,0);
  p.translate(w/2,h/2);
  function ring(x,y,rx,ry,angle) {
    p.strokeStyle='#26264c'; p.lineWidth=3;
    p.beginPath(); p.ellipse(x,y,rx,ry,angle,0,6.42); p.stroke();
    p.lineWidth=1.5; p.beginPath(); p.ellipse(x+3,y-3,rx+2,ry,angle+.05,1,5.3); p.stroke();
  }
  ring(0,0,30,31,.12);
  for(const [label,[x,z]] of Object.entries(marks)){
    const digit = /\d/.test(label), a = Math.sin(x*121+z)*.08;
    p.save(); p.translate(x*scale,z*scale); p.rotate(a);
    p.fillStyle='#171838'; p.font=(digit?62:106)+'px "WW Hand", KaiTi, serif';
    p.textBaseline='middle'; p.textAlign='center'; p.fillText(label,0,0);
    if(!digit) ring(0,0,label.length===2?122:79,71,-a);
    p.restore();
  }
  const texture = new THREE.CanvasTexture(cv);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w/scale,h/scale),
    new THREE.MeshBasicMaterial({map:texture,toneMapped:false,transparent:true,opacity:0}));
  sheet.name = 'tablemate-paper';
  sheet.rotation.x=-Math.PI/2;
  sheet.position.copy(origin);
  scene.add(sheet);
  // 纸铺在练习本上，从对面可以看见纸页的厚度和下方的封皮。
  const leaves=document.createElement('canvas');
  leaves.width=128; leaves.height=32;
  const edge=leaves.getContext('2d');
  edge.fillStyle='#967d60'; edge.fillRect(0,0,128,32);
  for(let y=0;y<28;y+=3){edge.fillStyle='#c2ad8e';edge.fillRect(0,y,128,1);}
  edge.fillStyle='#342331'; edge.fillRect(0,28,128,4);
  const pages=new THREE.CanvasTexture(leaves); pages.colorSpace=THREE.SRGBColorSpace;
  const stack=new THREE.Mesh(new THREE.BoxGeometry(w/scale,.014,h/scale),
    new THREE.MeshBasicMaterial({map:pages,toneMapped:false,transparent:true,opacity:0}));
  stack.renderOrder=-2; stack.position.copy(origin); stack.position.y-=.008;
  scene.add(stack);
  // 笔和手的接触阴影落在纸面。与纸共用相机，不跟着屏幕坐标滑动。
  const shade=document.createElement('canvas'); shade.width=shade.height=96;
  const c=shade.getContext('2d'), gradient=c.createRadialGradient(48,48,0,48,48,48);
  gradient.addColorStop(0,'#2f160e88'); gradient.addColorStop(1,'#2f160e00');
  c.fillStyle=gradient; c.fillRect(0,0,96,96);
  const shadowMap=new THREE.CanvasTexture(shade);
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(.18,.108),
    new THREE.MeshBasicMaterial({map:shadowMap, transparent:true, depthWrite:false}));
  shadow.rotation.x=-Math.PI/2; shadow.renderOrder=1;
  shadow.visible=false; scene.add(shadow);
  const spill=document.createElement('canvas'); spill.width=800; spill.height=720;
  const sc=spill.getContext('2d');
  const deskInk=new THREE.Mesh(new THREE.PlaneGeometry(.5,.45),
    new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(spill),transparent:true,depthWrite:false,toneMapped:false}));
  deskInk.position.copy(origin); deskInk.position.y-=.014; deskInk.position.z+=.06;
  deskInk.rotation.x=-Math.PI/2; scene.add(deskInk);
  sc.translate(400,264);
  sc.scale(1600/scale,1600/scale);
  sc.strokeStyle='#181026'; sc.lineWidth=5; sc.lineCap='round';
  let last;
  return {
    show(k) { surface.material.opacity=k; sheet.material.opacity=k; sheet.position.z=origin.z-.09*(1-k); stack.position.z=sheet.position.z; stack.material.opacity=k; },
    contact(tip, grip){
      shadow.visible=true;
      shadow.scale.setScalar(.24+.76*grip);
      shadow.position.copy(tip);
      shadow.position.y=origin.y+.0006;
      shadow.position.x-=.039*grip;
      shadow.position.z-=.016*grip;
    },
    trace(tip) {
      if(!tip) { last=null; return; }
      const x=(tip.x-origin.x)*scale, z=(tip.z-origin.z)*scale;
      if(last && Math.hypot(x-last.x,z-last.z)<1.4) return;
      if(last) {
        p.lineWidth=3.5; p.lineCap='round'; p.strokeStyle='rgba(34,28,72,.76)';
        p.beginPath(); p.moveTo(last.x,last.z); p.lineTo(x,z); p.stroke();
        texture.needsUpdate=true;
        if(Math.abs(x)>w/2 || z>h/2 || Math.abs(last.x)>w/2 || last.z>h/2){
          sc.beginPath(); sc.moveTo(last.x,last.z); sc.lineTo(x,z); sc.stroke();
          deskInk.material.map.needsUpdate=true;
        }
      }
      last={x,z};
    },
    dispose(){
      for(const obj of [surface,stack,shadow,sheet,deskInk]){
        obj.removeFromParent(); obj.geometry.dispose();
        obj.material.map.dispose(); obj.material.dispose();
      }
    },
  };
}
