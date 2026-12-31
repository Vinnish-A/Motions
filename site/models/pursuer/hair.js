import * as T from 'three';
import {noise} from './wardrobe.js';

// 保留原版 12 条链。追逐骨架已有 8 个发根，缺少右眉上方碎发、一束后发和胸前双束。
const roots = [null, 'hairFrontR', null, 'hairFrontC', 'hairFrontL', 'hairSideL',
  'hairBackL', 'hairBackC', 'hairBackR', null, 'hairSideR'];
const body = {J_Bip_C_Head:'head', J_Bip_C_Neck:'neck', J_Bip_C_UpperChest:'upperChest',
  J_Bip_L_Shoulder:'shoulderL', J_Bip_R_Shoulder:'shoulderR'};
const q = () => new T.Quaternion();
const v = () => new T.Vector3();

// 发底是盖在原头皮上的独立深色薄层。只退去受损侧鬓角的发底，留下原有头皮与耳朵。
function recede(geo){
  const pos=geo.attributes.position,tri=geo.index.array,kept=[];
  for(let i=0;i<tri.length;i+=3){
    const patch=[tri[i],tri[i+1],tri[i+2]];
    if(patch.some(j=>pos.getX(j)>.008 && pos.getZ(j)>-.095 && pos.getY(j)>1.34))continue;
    kept.push(...patch);
  }
  geo.setIndex(kept);
}

function fibres(map) {
  const mat = new T.MeshPhysicalMaterial({
    map,side:T.DoubleSide,roughness:.98,specularIntensity:.085,color:0xa5a19c
  });
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = noise + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float u=vMapUv.x, t=vMapUv.y;
      // Break the broad painted sheen into irregular dark mats and dry fibres.
      float clump=sin(79.*u+2.1*sin(6.*t+17.*u))*.5+.5;
      float twist=u+.005*sin(31.*u+11.*t)+.0013*sin(74.*t-33.*u);
      float strand=153.*twist+.13*sin(71.*t+19.*u)+.35*sin(89.*u+4.*t);
      float detail=1.-smoothstep(.14,.58,fwidth(strand));
      float fibre=cos(6.283*strand)*detail;
      vec3 axis=vec3(twist*51.,t*12.,3.);
      float soil=.63*n3(axis)+.37*n3(axis*3.7);
      float dusty=smoothstep(.1,.95,t)*(.24+.36*clump+.67*soil);
      vec3 src=diffuseColor.rgb;
      float value=dot(src,vec3(.35,.5,.15));
      vec3 brown=mix(src,vec3(value),.31+.26*dusty);
      brown*=.65+.29*clump+.17*fibre+.08*sin(157.*twist+12.*t);
      brown*=.62+.66*soil;

      float dry=smoothstep(.34,.74,soil+.14*fibre);
      float age=smoothstep(0.,.75,t)*(.38+.55*clump);
      brown=mix(brown,vec3(.043,.036,.027)*(.64+.44*fibre),dry*age);
      brown*=.64+.38*soil;
      diffuseColor.rgb=brown+vec3(.008,.006,.004)*dusty*smoothstep(.40,.67,soil);
    `);
  };
  return mat;
}

// The VRM stores each lock as two longitudinal strips and two small end
// caps. Keep the scalp untouched and follow the source weights on each row.
export function weather(geo,retainedWidths){
  const {position,uv,skinIndex,skinWeight}=geo.attributes;
  const triangles=geo.index.array, ends=new Uint16Array(position.count);
  for(let i=0;i<triangles.length;i+=3){
    const a=triangles[i],b=triangles[i+1],c=triangles[i+2],lo=Math.min(a,b,c);
    ends[lo]=Math.max(ends[lo],a,b,c);
  }
  const points=[],indices=[],colors=[],joints=[],weights=[];
  const P=v(),prev=v(),across=v(),tangent=v(),axis=v(),edge=v();
  const {sin,cos,PI}=Math;
  let seed=1982;
  const random=()=>(seed=seed*16807%2147483647)/2147483647;
  function ribbon(point,width,tint,index,start){
    if(start)across.set(1,0,0);
    else{
      tangent.subVectors(point,prev);
      axis.set(point.x,0,point.z+.025).normalize();
      edge.crossVectors(axis,tangent).normalize();
      if(across.dot(edge)<0)edge.negate();
      across.lerp(edge,.65).normalize();
    }
    prev.copy(point);
    const n=points.length/3;
    for(const sign of [-1,1]){
      const step=sign*width;
      points.push(point.x+step*across.x,point.y+step*across.y,point.z+step*across.z);
      colors.push(tint*.046,tint*.023,tint*.015);
      for(let k=index*4;k<index*4+4;k++){
        joints.push(skinIndex.array[k]);weights.push(skinWeight.array[k]);
      }
    }
    if(!start)indices.push(n-2,n-1,n,n-1,n+1,n);
  }
  // 与发卡相反的一边丢失成束的头发。同一行连同端盖一起收窄，保留原配蒙皮。
  const widths=new Map([[5,.67],[6,.44],[7,.027],[10,.12],[11,.57],[21,.44],
    [28,.055],[29,.24],[30,.049],[32,.10],[35,.49],[17,.61],[25,.78],[27,.60]]);
  for(let i=0,id=0;i<position.count;id++){
    const start=i,rows=new Map();
    for(let part=0;part<4;part++){
      const begin=i;
      for(let end=i;i<=end;i++)end=Math.max(end,ends[i]);
      if(i-begin===4)continue;
      for(let j=begin;j<i;j++){
        const t=uv.getY(j);
        if(!rows.has(t))rows.set(t,[]);
        rows.get(t).push(j);
      }
    }
    // 00–10 are fringe, 25–30 form the two long front locks.
    const long=id>=11, front=id>=25&&id<=30;
    if(long){
      // Uneven breaks in length and a slight kink where heavy locks bunch up.
      const phase=id*2.4,shorten=.012+.026*sin(phase)+(front?0:.063*Math.max(0,cos(id*4.21)));
      for(let j=start;j<i;j++){
        const t=uv.getY(j),tail=T.MathUtils.smoothstep(t,.67,1);
        const x=position.getX(j),y=position.getY(j),z=position.getZ(j);
        const w=tail*T.MathUtils.smoothstep(1.4-y,0,.15);
        position.setXYZ(j,x+w*(.010*sin(phase+21*t)+.006*sin(phase)),
          y+w*w*shorten,z+.004*w*cos(phase+22*t));
      }
    }
    const slices=[...rows.values()].sort((a,b)=>uv.getY(a[0])-uv.getY(b[0]));
    for(const row of slices)row.sort((a,b)=>uv.getX(a)-uv.getX(b));
    const width=retainedWidths?.get(id)??widths.get(id)??1,centres=new Map();
    // 保留发根，已脱落的细束按剩余宽度少收。后发收得多些，刘海和胸前两绺仍留出轮廓。
    const densityLoss=width*(long ? (front ? .17 : .21) : .09)*(1+.26*sin(id*2.73));
    for(const row of slices){
      const middle=v();
      for(const j of row)middle.add(P.fromBufferAttribute(position,j));
      centres.set(uv.getY(row[0]),middle.multiplyScalar(1/row.length));
    }
    for(let j=start;j<i;j++){
      const t=uv.getY(j),mid=centres.get(t);
      const y=position.getY(j);
      const thin=T.MathUtils.smoothstep(t,.025,.185);
      const hold=front?.25*(1-T.MathUtils.smoothstep(y,1.22,1.43)):0;
      const broken=long&&!front?T.MathUtils.smoothstep(t,.69,1)*(.24+.19*cos(4.7*id)):0;
      // 贴近头皮的长发少收，避免斜后方露出笔直的头皮缝。
      const taper=long ? 1-T.MathUtils.smoothstep(y,1.325,1.425) : 1;
      const factor=(1-thin*(1-width-hold))*(1-broken)*(1-densityLoss*thin*taper);
      P.fromBufferAttribute(position,j).lerp(mid,1-factor);
      // 露出的几根发束贴向太阳穴，长发过耳后仍按原弧线垂到胸前。
      const flat=T.MathUtils.smoothstep(y,1.407,1.50)*thin*(1-width);
      P.x-=Math.sign(P.x)*flat*(front?.010:.004);
      P.y-=.006*flat;
      P.z+=.004*flat*sin(t*13.+id*7.);
      position.setXYZ(j,P.x,P.y,P.z);
    }
    const wisps=front ? 7 : long ? 6 : 4;
    for(let k=0;k<wisps;k++){
      const col=[0,1,2,4][k%4],phase=random()*2*PI;
      const begin=Math.floor((.12+.39*random())*slices.length);
      const end=slices.length-1;
      const lift=long ? .003+.009*random() : .001+.003*random();
      const fall=long ? .009+.034*random() : .004+.013*random();
      const width=long ? .00068+.00115*random() : .00035+.00036*random();
      const tint=.48+.86*random();
      const curve=long ? null : new T.CatmullRomCurve3(
        slices.slice(begin).map(row=>v().fromBufferAttribute(position,row[col])));
      const segments=long ? end-begin : 24;
      for(let j=0;j<=segments;j++){
        const t=j/segments,u=t*t;
        const index=slices[begin+Math.round(t*(end-begin))][col];
        if(long)P.fromBufferAttribute(position,index);
        else curve.getPoint(t,P);
        const bend=sin(PI*t);
        const rise=lift*(.7+.3*sin(phase+7*t))*bend;
        P.x+=rise*sin(phase+8*t)+u*lift*1.35*cos(phase);
        P.z+=rise*(long&&!front?-1:1)+lift*u*sin(phase);
        P.y-=u*fall;
        ribbon(P,width*(1-(long ? .54 : .79)*u),tint,index,j===0);
      }
    }
  }
  // Fine locks lie against the damaged temple. Anchor them inside the
  // original fringe and follow the head, leaving the focusing eye clear.
  for(let k=0;k<9;k++){
    const phase=random()*6.28,d=k<5?0:6;
    const path=[[34,1491,72],[49+d,1472,64],[57+d,1453,56],[60+d,1433,51],
      [55+d,1417,56],[51+d,1401,59],[47+d,1384,58]];
    const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p).multiplyScalar(.001)));
    const end=26+Math.floor(random()*13),width=k===0 ? .0011 : .00024+random()*.00044;
    for(let j=0;j<=end;j++){
      const t=j/end;
      curve.getPoint(j/38,P);
      P.x+=.0028*sin(phase+5*t)+.0007*cos(phase+12*t);
      P.z+=.0018*cos(7*t+phase);
      ribbon(P,width*(1-.9*t*t),.49,0,j===0);
    }
  }
  // 分缝下方零星断发与鬓角的短绺，发根使用原刘海的头骨权重。
  for(let k=0;k<44;k++){
    const strand=k%4,phase=random()*PI*2,depth=random();
    const width=.00024+.00046*random();
    const path=strand<2
      ? [[-5,1591,12],[22,1599,26],[50,1587,32],[71,1567,32],[88,1536,27],[94,1503,25],[96,1470,18]]
      : [[81,1540,-8],[92,1522,-5],[98,1498,-3],[100,1464,-2],[98,1433,1],[97,1403,6]];
    const curve=new T.CatmullRomCurve3(path.map(([x,y,z])=>v().set(x,y,z+depth*(strand<2?16:20)).multiplyScalar(.001)));
    const reach=.25+.70*random(),amp=.003+random()*.005;
    for(let j=0;j<=20;j++){
      const t=j/20;
      curve.getPoint(t*reach,P);
      P.x+=amp*sin(t*6.+phase)*t;
      P.z+=amp*sin(phase+7*t)+.002*sin(17*t+phase);
      P.y-=.009*t*t;
      ribbon(P,width*(1-.94*t*t),.54+.08*strand,0,j===0);
    }
  }
  const strands=new T.BufferGeometry();
  strands.setAttribute('position',new T.Float32BufferAttribute(points,3));
  strands.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  strands.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  strands.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  strands.setIndex(indices);
  strands.computeVertexNormals();
  return strands;
}

// 复用长发弧线，发根随头，肩以下的朝向逐渐交给躯干和重力。
// 一整束共用一个滞后朝向，避免每节分别追赶时拧成 S 形。
function motion(ch, chains) {
  const head = ch.bones[ch.boneIndexByName.head], chest = ch.bones[ch.boneIndexByName.upperChest];
  const headBind = ch.worldRestQuats[ch.boneIndexByName.head];
  const chestInv = ch.worldRestQuats[ch.boneIndexByName.upperChest].clone().invert();
  const headInv = headBind.clone().invert(), headWorld = q(), chestDelta = q(), upright = q(), target = q(), parent = q(), world = q();
  const up = v().set(0,1,0), axis = v(), prev = v(), pos = v();
  const offset = v(), delta = v(), direction = v(), local = v(), correction = q(), toChest = q();
  const elbow=ch.bones[ch.boneIndexByName.lowerArmL];
  const joint=ch.bones[ch.boneIndexByName.upperArmL];
  const step = v(), lag = v(), speed = v(), swing = q(), down = v().set(0,-1,0);
  let fresh = true;
  for(const lock of chains) {
    const bind = headBind.clone();
    lock.bind = lock.chain.map(bone => bind.multiply(bone.quaternion).clone());
    lock.follow = q();
  }
  function update({dt, reset}) {
    head.getWorldQuaternion(headWorld);
    chest.getWorldQuaternion(chestDelta).multiply(chestInv);
    upright.setFromUnitVectors(axis.copy(up).applyQuaternion(chestDelta),up).multiply(chestDelta);
    head.getWorldPosition(pos);
    const snap = fresh || reset || dt > .15 || prev.distanceTo(pos) > .4;
    // 水平位移引起余摆。用小步积分，停止、瞬移和重新入场不补算积压时间。
    if(snap) {
      lag.set(0,0,0);
      speed.set(0,0,0);
    } else if(dt>0) {
      const count = Math.ceil(dt*120), h = dt/count;
      step.subVectors(prev,pos).setY(0).multiplyScalar(1/count);
      for(let n=0;n<count;n++) {
        lag.add(step);
        speed.addScaledVector(lag,-140*h).multiplyScalar(Math.exp(-13*h));
        lag.addScaledVector(speed,h);
      }
    }
    swing.setFromUnitVectors(down,axis.copy(lag).clampLength(0,.15).multiplyScalar(1.6).add(down).normalize());
    prev.copy(pos);
    toChest.copy(chestDelta).invert();
    // Shift the left front lock towards the collar as the sleeve rises.
    const clearance=T.MathUtils.smoothstep(elbow.getWorldPosition(axis).sub(joint.getWorldPosition(step))
      .applyQuaternion(toChest).z,.05,.19);
    offset.copy(pos).sub(chest.getWorldPosition(axis)).applyQuaternion(toChest);
    for(const {chain,id,bind,follow} of chains) {
      const short = id <= 4, front = id >= 11;
      target.copy(chestDelta).slerp(upright,front ? .61 : .24);
      if(snap) follow.copy(target);
      else follow.slerp(target,1-Math.exp(-dt*(9+id%3)));
      parent.copy(headWorld);
      local.copy(chain[0].position).applyQuaternion(headWorld).applyQuaternion(toChest).add(offset);
      for(let i=0;i<chain.length-1;i++) {
        const t = i/(chain.length-2);
        world.copy(headWorld).multiply(headInv)
          .slerp(target,short ? .07 : .48+.52*T.MathUtils.smoothstep(t,0,.64))
          .slerp(follow,short ? .03 : .6*t).multiply(bind[i]);
        if(!short) {
          world.premultiply(correction.identity().slerp(swing,.22+.78*t));
          // 在上胸坐标中给领口、肩胛和胸前留出衣服的厚度，校正方向时保持骨长。
          delta.copy(chain[i+1].position).applyQuaternion(world).applyQuaternion(toChest);
          const length = delta.length(), sign = front ? 1 : -1;
          const height = local.y+delta.y;
          const depth = front ? .044+.092*(1-T.MathUtils.smoothstep(height,-.015,.195))
            : .07+.057*(1-T.MathUtils.smoothstep(height,.045,.205));
          const gap = depth-sign*(local.z+delta.z);
          const required = T.MathUtils.clamp(sign*delta.z+(gap>0 ? gap : gap*.26),-.82*length,.82*length);
          direction.copy(delta);
          direction.z = 0;
          if(id===12&&clearance>0) {
            const gapX=local.x+delta.x-.047;
            direction.x-=clearance*T.MathUtils.smoothstep(height,.04,.26)*T.MathUtils.clamp(gapX,0,.6*length);
          }
          direction.setLength(Math.sqrt(length*length-required*required));
          direction.z = sign*required;
          local.add(direction);
          correction.setFromUnitVectors(delta.applyQuaternion(chestDelta).normalize(),
            direction.applyQuaternion(chestDelta).normalize());
          world.premultiply(correction);
        }
        chain[i].quaternion.copy(parent.invert().multiply(world));
        parent.copy(world);
      }
    }
    fresh = false;
  }
  return {update,reset() { fresh = true; }};
}

export function hair(ch,gltf) {
  const B = name => ch.bones[ch.boneIndexByName[name]];
  const mapping = new Map(Object.entries(body).map(([k,v])=>[k,B(v)]));
  const chains = [], added = [];
  for(const src of gltf.scene.getObjectByName('J_Bip_C_Head').children) {
    if(!src.name.startsWith('J_Sec_Hair1_')) continue;
    const id = Number(src.name.slice(-2)), key = roots[id];
    let parent = B('head');
    const chain = [];
    for(let item=src;item;item=item.children[0]) {
      const node = item===src && key ? B(key) : item.clone(false);
      if(!node.parent) {
        parent.add(node);
        added.push(node);
      }
      mapping.set(item.name,node);
      chain.push(node);
      parent = node;
    }
    chains.push({id,chain});
  }
  const group = new T.Group(), skins = new Map();
  group.name = 'hair';
  gltf.scene.traverse(src=>{
    if(!src.isSkinnedMesh || !src.material.name.startsWith('Hair')) return;
    const geo = src.geometry.clone(), {skinIndex:i,skinWeight:w} = geo.attributes;
    const sk = src.skeleton;
    // HairBack 属于 Body，与 Hair、HairPin 使用不同的逆绑定矩阵。
    if(!skins.has(sk)) {
      const bones = [], inverses = [], indices = [];
      sk.bones.forEach((bone,j)=>{
        if(!mapping.has(bone.name)) return;
        indices[j] = bones.length;
        bones.push(mapping.get(bone.name));
        inverses.push(sk.boneInverses[j].clone());
      });
      skins.set(sk,{indices,skeleton:new T.Skeleton(bones,inverses)});
    }
    const {indices,skeleton} = skins.get(sk);
    for(let j=0;j<i.array.length;j++) i.array[j] = w.array[j] ? indices[i.array[j]] : 0;
    if(src.material.name==='Hair_00_HAIR'){
      const fine=new T.SkinnedMesh(weather(geo),new T.MeshPhysicalMaterial({
        side:T.DoubleSide,vertexColors:true,roughness:1,specularIntensity:.04
      }));
      fine.name='looseHair';
      fine.bind(skeleton,src.bindMatrix);
      fine.receiveShadow=true;
      fine.frustumCulled=false;
      group.add(fine);
    }
    if(src.material.name==='HairBack_00_HAIR')recede(geo);
    const map = src.material.map;
    const material = src.material.name==='HairPin_00_ACC'
      ? new T.MeshStandardMaterial({map,metalness:.23,roughness:.39,side:T.DoubleSide}) : fibres(map);
    const mesh = new T.SkinnedMesh(geo,material);
    mesh.name = src.material.name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.bind(skeleton,src.bindMatrix);
    group.add(mesh);
  });
  ch.modelPivot.add(group);
  return {group,mapping,tips:chains.filter(c=>c.id>=11).map(c=>c.chain.at(-1)),...motion(ch,chains), dispose() {
    for(const {skeleton} of skins.values()) skeleton.dispose();
    for(const b of added) b.removeFromParent();
    for(const mesh of group.children) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    group.removeFromParent();
  }};
}
