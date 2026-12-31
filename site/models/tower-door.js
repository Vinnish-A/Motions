// 标准住户门。坐标以墙脚为原点，+z 向走廊。门牌、传单、猫眼演出仍由关卡挂载。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const DH = 2.08, HALF = .49, PIN = HALF - .03, DEPTH = .12;

function doorSkin(paint, seed, couplet, {pbr, map, sheet, seeded}) {
  const W = 512, H = 1088, [c, g] = sheet(W, H), [b, h] = sheet(W, H), rnd = seeded(seed);
  const wood = pbr.woodDeskDiff.image;
  g.fillStyle = '#4a3524'; g.fillRect(0, 0, W, H);
  g.save(); g.translate(W, 0); g.rotate(Math.PI / 2); g.globalAlpha = .9; g.drawImage(wood, 0, 0, H, W); g.restore();
  g.fillStyle = 'rgba(34,22,12,.45)'; g.fillRect(0, 0, W, H);
  // 漆单独画一层，再把剥落的地方抠掉，露出底下的木头
  const [pc, p] = sheet(W, H);
  p.fillStyle = paint; p.fillRect(0, 0, W, H);
  p.save();
  p.globalAlpha = .29;
  p.globalCompositeOperation = 'multiply';
  p.translate(W,0);
  p.rotate(Math.PI/2);
  p.drawImage(wood,0,0,H,W);
  p.restore();
  for (let i = 0; i < 260; i++) {
    p.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,240,210'},${.015 + rnd() * .035})`;
    p.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 40 + rnd() * 260);
  }
  const grime = p.createLinearGradient(0, H * .72, 0, H);
  grime.addColorStop(0, 'rgba(12,10,8,0)'); grime.addColorStop(1, 'rgba(12,10,8,.72)');
  p.fillStyle = grime; p.fillRect(0, 0, W, H);
  const hold = p.createRadialGradient(W * .88, H * .53, 6, W * .88, H * .53, 90);   // 手常摸的地方发黑
  hold.addColorStop(0, 'rgba(10,8,6,.62)'); hold.addColorStop(1, 'rgba(10,8,6,0)');
  p.fillStyle = hold; p.fillRect(0, 0, W, H);
  // 门下半截的漆反复受潮。用现有旧漆的明暗同时打散表面光泽，留下把手附近磨亮的一小块。
  p.save();
  p.globalCompositeOperation='multiply';
  p.globalAlpha=.26;
  p.drawImage(pbr.rustyPaintDiff.image, -seed*17, 0, W+224, H);
  p.restore();
  // 漆面常被手磨到，露木处更粗糙。同一个灰度场同时控制粗糙度和剥落深度。
  h.fillStyle = '#bdbdbd'; h.fillRect(0, 0, W, H);
  const buff = h.createRadialGradient(W * .88, H * .53, 12, W * .88, H * .53, 80);
  buff.addColorStop(0, '#535353'); buff.addColorStop(1, '#bdbdbd');
  h.fillStyle = buff; h.fillRect(0, 0, W, H);
  h.save();
  h.globalCompositeOperation='multiply';
  h.globalAlpha=.22;
  h.drawImage(pbr.rustyPaintRough.image, -seed*17, 0, W+224, H);
  h.restore();
  p.globalCompositeOperation = 'destination-out'; p.fillStyle = '#000'; h.fillStyle = '#eeeeee';
  const flake = (x, y, r) => {
    const pts = []; const n = 9 + (rnd() * 6 | 0);
    for (let k = 0; k < n; k++) { const a = k / n * 6.283, q = r * (.45 + rnd() * .75); pts.push([x + Math.cos(a) * q * .62, y + Math.sin(a) * q * 1.5]); }
    for (const q of [p, h]) { q.beginPath(); pts.forEach(([u, v], k) => k ? q.lineTo(u, v) : q.moveTo(u, v)); q.fill(); }
  };
  for (let i = 0; i < 210; i++) {
    const low = rnd() < .55, edge = rnd() < .4;
    flake(edge ? (rnd() < .5 ? rnd() * 26 : W - rnd() * 26) : rnd() * W, low ? H * (.72 + rnd() * .28) : rnd() * H, 2 + rnd() * rnd() * (low ? 46 : 22));
  }
  g.drawImage(pc, 0, 0);
  // 撕过的春联和福字，只剩胶印和纸边
  if (couplet) {
    const scrap = (x, y, w, hh, a) => {
      g.save(); g.translate(x, y); g.fillStyle = `rgba(${126 + rnd() * 26 | 0},${34 + rnd() * 16 | 0},${26},${a})`;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(w, rnd() * 5);
      for (let k = 0; k <= 9; k++) g.lineTo(w - k / 9 * w, hh * (.72 + rnd() * .28));
      g.fill(); g.fillStyle = 'rgba(226,206,176,.2)'; for (let k = 0; k < 6; k++) g.fillRect(rnd() * w, rnd() * hh * .7, 2 + rnd() * 9, 2 + rnd() * 14);
      g.restore();
    };
    scrap(20, 150, 44, 210, .78); scrap(449, 150, 44, 110 + rnd() * 160, .7); scrap(22, 560, 40, 60, .5);
    g.save(); g.translate(W / 2, 405); g.scale(.72,.72); g.rotate(Math.PI / 4 + (rnd() - .5) * .12);
    g.beginPath(); g.rect(-66,-66,132,132); g.clip();
    g.fillStyle = 'rgba(138,36,27,.8)'; g.fillRect(-66, -66, 132, 132);
    g.rotate(-Math.PI / 4); g.fillStyle = 'rgba(28,14,10,.85)'; g.font = 'bold 86px "KaiTi","STKaiti",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('福', 0, 4);
    g.fillStyle = '#33231a'; g.beginPath(); g.moveTo(25,-70);
    for(let i=0;i<11;i++) g.lineTo(43+rnd()*9,-40+i*9);
    g.lineTo(94,10); g.fill();
    g.restore();
  }
  const wear = map(b, false);
  return new T.MeshStandardMaterial({map:map(c), bumpMap:wear, bumpScale:-.012,
    roughness:.87, roughnessMap:wear, vertexColors:true});
}

// 四边形各自持有法线，止口、压线转折处不抹成圆弧。
function faces(project) {
  const xyz = [], uv = [], tint = [], index = [];
  function quad(a, b, c, d, shade = 1) {
    const n = xyz.length / 3;
    for (const p of [a,b,c,d]) {
      xyz.push(...p);
      uv.push(...project(...p));
      const k = typeof shade === 'function' ? shade(...p) : shade;
      tint.push(k,k,k);
    }
    index.push(n,n+1,n+2, n,n+2,n+3);
  }
  function finish() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setAttribute('color',new T.Float32BufferAttribute(tint,3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  }
  return {quad,finish};
}

// 门头和两侧在墙面上连续取样。每层错开起点，隔壁一户沿用相同的世界坐标。
function wall(w,h,offset,flare) {
  const g = faces((x,y)=>[(x + offset)/3.17,y/h]);
  const edge = HALF + flare;
  const xs = [-w/2,-.80,-.57,-edge,edge,.57,.80,w/2];
  const ys = [0,.12,.30,DH+flare,2.17,2.37,h-.21,h];
  const shade = (x,y) => {
    const distance = Math.max(Math.abs(x)-.57,y-2.17,0);
    return (distance<.001 ? .46 : 1) * (y===h ? .50 : y<=.12 ? .58 : 1);
  };
  for (let i=1;i<xs.length;i++) {
    const a=xs[i-1], b=xs[i];
    for (let j=1;j<ys.length;j++) {
      const y=ys[j-1], top=ys[j];
      if (a<0 && b>0 && y<DH+flare) continue;
      g.quad([a,y,0],[b,y,0],[b,top,0],[a,top,0],shade);
    }
  }
  return g.finish();
}

// 门框按截面沿两侧和门头连续折返。向屋里放坡，给 314 大于直角的开门行程让位。
function casing() {
  const g = faces((x,y,z)=>[x*.82+.17+z*.37, y*.82+z*.51]);
  let previous;
  for (const [r,z,k] of [
    [.56,-DEPTH,.53],[.555,-DEPTH-.005,.86],[.535,-DEPTH-.005,.70],[.49,.018,.64],[.49,.059,.38],
    [.465,.059,.45],[.465,.073,1.08],[.47,.078,1.5],[.493,.078,1.12],
    [.501,.070,.97],[.501,.048,.61],[.507,.043,.76],[.516,.043,1.3],
    [.52,.038,.92],[.544,.038,1.18],[.551,.031,1.25],[.551,.01,.84],
    [.566,.01,.96],[.57,.006,1.13],[.57,0,.48]
  ]) {
    const y = DH+r-HALF;
    const path = [[-r,0,z],[-r,y,z],[r,y,z],[r,0,z]];
    if (previous) for (let i=0;i<3;i++) g.quad(previous[i],previous[i+1],path[i+1],path[i],k);
    previous=path;
  }
  return g.finish();
}

// 把两块门心板嵌进门梃和三道横档内。掉漆与原木在倒角和凹槽上连续。
function panelledLeaf() {
  const g=faces((x,y,z)=>[(x+HALF-.22*z)/(.98-.011),y/DH]);
  const l=-.472,r=.484,b=.017,t=2.076,z=.025;
  const face = (x0,x1,y0,y1) => g.quad([x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]);
  face(l,-.345,b,t);
  face(.345,r,b,t);
  face(-.345,.345,b,.2);
  face(-.345,.345,.86,1.10);
  face(-.345,.345,1.90,t);
  for (const [lo,hi] of [[.2,.86],[1.10,1.90]]) {
    let prev;
    for (const [i,d,k] of [
      [0,z,1],[.004,.027,1.17],[.013,.027,1.08],[.017,.025,1.2],
      [.023,.013,.82],[.03,.011,.59],[.037,.011,.67],[.053,.022,.93]
    ]) {
      const x=.345-i;
      const ring=[[-x,lo+i,d],[x,lo+i,d],[x,hi-i,d],[-x,hi-i,d]];
      if (prev) for(let a=0;a<4;a++){
        const next=(a+1)%4;
        g.quad(prev[a],prev[next],ring[next],ring[a],k);
      }
      prev=ring;
    }
    g.quad(...prev);
  }
  // 转轴侧铣出企口。室内一面和四条封边单独取木纹，避免屋外的春联印到背面。
  const back=faces((x,y,z)=>[y*.48,(x+HALF)-z*.6]);
  const section=[[l,z],[l,.009],[-.45,.009],[-.45,-.009],[r,-.009],[r,z]];
  for(let i=0;i<section.length-1;i++){
    const [x1,a]=section[i], [x2,c]=section[i+1];
    back.quad([x1,b,a],[x1,t,a],[x2,t,c],[x2,b,c],.68);
  }
  for (const [x1,x2,a] of [[l,-.45,.009],[-.45,r,-.009]]) {
    back.quad([x1,t,z],[x2,t,z],[x2,t,a],[x1,t,a],.74);
    back.quad([x1,b,a],[x2,b,a],[x2,b,z],[x1,b,z],.45);
  }
  return {front:g.finish().translate(PIN,0,0),back:back.finish().translate(PIN,0,0)};
}

function footings(w) {
  const g=faces((x,y,z)=>[x*.24,(y-z)*.65]);
  // 踢脚线到门套外缘为止。压在地砖上的过门条低于拖动的纸。
  function strip(left,right,profile) {
    for (let i=1;i<profile.length;i++) {
      const [y1,z1]=profile[i-1], [y2,z2]=profile[i];
      g.quad([left,y1,z1],[right,y1,z1],[right,y2,z2],[left,y2,z2], y1<.005?.56:1);
    }
  }
  for(const x of [-w/2,.551]) {
    strip(x,x<0?-.551:w/2, [[0,.038],[.1,.038],[.113,.035],[.12,.027],[.12,0]]);
  }
  strip(-.55,.55, [[0,.08],[.007,.063],[.007,-DEPTH]]);
  return g.finish();
}

function steelwork() {
  const box=(x,y,z,w,h,d)=>new T.BoxGeometry(w,h,d).translate(x,y,z);
  const disk=(x,y,z,r,d)=>new T.CylinderGeometry(r,r,d,16).rotateX(Math.PI/2).translate(x,y,z);
  const stack=parts=>mergeGeometries(parts.map(g=>g.index?g.toNonIndexed():g));
  const x=PIN+.405, peephole=DH*.71;
  // 内外旋钮是一根轴。锁芯和猫眼的孔用独立的暗面封底。
  const knob=new T.LatheGeometry([
    [.028,.025],[.028,.029],[.024,.032],[.014,.034],[.011,.05],[.015,.056],
    [.023,.062],[.028,.071],[.029,.082],[.026,.092],[.018,.10],[.008,.103],[0,.104]
  ].map(([r,d])=>new T.Vector2(r,d)),16).rotateX(Math.PI/2);
  const lock=[
    box(x,.97,.027,.064,.17,.004),
    knob.clone().translate(x,1,0),knob.rotateY(Math.PI).translate(x,1,.016),
    disk(x,.925,.033,.017,.008), disk(x,.925,.039,.012,.005),
    box(.9445,.966,.008,.001,.145,.024),
    disk(PIN,peephole,.023,.028,.004),
    new T.TorusGeometry(.024,.004,6,20).translate(PIN,peephole,.026)
  ];
  for(const y of [.897,1.043]) lock.push(disk(x,y,.03,.003,.002));
  const recess=[disk(PIN,peephole,.026,.021,.002),box(x,.925,.042,.003,.012,.002)];
  const jamb=[box(.489,.97,.035,.002,.14,.036)];
  for(const y of [.24,1,1.82]) {
    for(const dir of [-1,1]) {
      jamb.push(new T.CylinderGeometry(.007,.007,.032,10).translate(-PIN,y+.034*dir,.03),
        box(-PIN-.017,y+.034*dir,.03,.03,.032,.004));
    }
    lock.push(new T.CylinderGeometry(.007,.007,.034,10).translate(0,y,0),
      box(.009,y,0,.018,.034,.004));
  }
  const plaque=[box(0,0,-.005,.232,.102,.0095)];
  for(const s of [-1,1]) plaque.push(disk(s*.096,0,.0003,.005,.003));
  const hardware=stack(lock);
  const uv=hardware.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setXY(i,.06+.15*uv.getX(i),.11+.15*uv.getY(i));
  return {lock:hardware,jamb:stack(jamb),recess:stack(recess),plaque:stack(plaque)};
}

export function towerDoors(options) {
  const {pbr,metal,dark}=options;
  const skins=[['#44564b',3,true],['#68422e',5,false],['#4c5760',8,false],['#545038',13,false]]
    .map(([paint,seed,couplet])=>doorSkin(paint,seed,couplet,options));
  const wood=new T.MeshStandardMaterial({map:pbr.woodDeskDiff, color:0x835641,
    vertexColors:true,roughness:.79});
  const brass=metal.clone();
  brass.normalScale.set(.24,.24);
  brass.color.setHex(0xffdfac);
  brass.roughness=.31;
  const wallFinish=new T.MeshStandardMaterial({
    map:pbr.cloneRepeat(pbr.dadoDiff,1,1,true), vertexColors:true,
    roughnessMap:pbr.cloneRepeat(pbr.dadoRough,1,1,true), roughness:.92
  });
  wallFinish.map.wrapS=wallFinish.roughnessMap.wrapS=T.MirroredRepeatWrapping;
  // 整面墙的漆线与露砖按米连续。细灰砂另按近看尺度取样，避开左右两墙镜像同一处脱落。
  wallFinish.normalMap=pbr.cloneRepeat(pbr.plasterWallNor,3.8,3.28);
  wallFinish.normalScale.set(1.65,1.65);
  wallFinish.onBeforeCompile = shader => {
    shader.uniforms.lime={value:pbr.plasterWallDiff};
    shader.fragmentShader='uniform sampler2D lime;\n'+shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float grain = texture2D(lime, vNormalMapUv).g;
      float wallY = vMapUv.y * 2.74 + .009 * (grain-.46);
      float trim = 1. - smoothstep(.009,.013+fwidth(wallY),abs(wallY-1.225));
      float under = 1. - smoothstep(1.18,1.22,wallY);
      float edge = smoothstep(.50,.66,texture2D(roughnessMap,vRoughnessMapUv).g);
      diffuseColor.rgb *= clamp(.28+1.39*grain,.43,1.3);
      diffuseColor.rgb *= mix(vec3(1.),vec3(.70,.67,.86),under);
      diffuseColor.rgb *= 1.-.68*trim*edge;
    `);
  };
  const enamel=new T.MeshStandardMaterial({map:pbr.greenMetalDiff,normalMap:pbr.greenMetalNor,
    normalScale:new T.Vector2(.52,.52),roughnessMap:pbr.greenMetalRough,roughness:.78,
    metalness:.22,vertexColors:true,color:0xb79b88});
  const frame=casing(), leaf=panelledLeaf(), fittings=steelwork();
  const base=new Map();
  function outside(group,pivot,plate,w,h,index,offset,skirting) {
    if(!base.has(w)) base.set(w,footings(w));
    const trim=new T.Mesh(frame,enamel);
    trim.castShadow=true;
    group.add(new T.Mesh(wall(w,h,offset,0),wallFinish),trim,
      new T.Mesh(base.get(w),skirting),new T.Mesh(fittings.jamb,metal));
    const panel=new T.Mesh(leaf.front,skins[index%skins.length]);
    const back=new T.Mesh(leaf.back,wood);
    panel.castShadow=back.castShadow=true;
    pivot.add(panel,back,new T.Mesh(fittings.lock,brass),new T.Mesh(fittings.recess,dark));
    plate.add(new T.Mesh(fittings.plaque,metal));
  }
  function inside(w,h,dir) {
    const back=new T.Mesh(wall(w,h,0,.045),wallFinish);
    back.position.z=dir*DEPTH;
    if(dir<0) back.rotation.y=Math.PI;
    return back;
  }
  return {outside,inside};
}
