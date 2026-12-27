// 右大襟和一只脱线的袖口。按里衣的经纬取样，内外层随同一副骨架走，松开的布单独垂下。
import * as T from 'three';

const {sin,cos,PI,abs,max,min,floor}=Math;
const {smoothstep:ramp,lerp}=T.MathUtils;
const V=()=>new T.Vector3();
const bell=(x,w)=>Math.exp(-((x/w)**2));

function panel(root,mat,n,m,name,pattern) {
  const g=new T.BufferGeometry(), uv=[], colors=[], ix=[], patternPoints=[];
  const pos=new T.BufferAttribute(new Float32Array((n+1)*(m+1)*3),3).setUsage(T.DynamicDrawUsage);
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const k=j*(n+1)+i;
    const data=pattern(i/n,j/m);
    patternPoints.push(data);
    uv.push(data.u,1-data.t);
    colors.push(data.shade,data.shade*.99,data.shade*.95);
    if(i<n&&j<m)ix.push(k,k+n+1,k+1,k+n+1,k+n+2,k+1);
  }
  g.setIndex(ix);
  g.setAttribute('position',pos);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mesh=new T.Mesh(g,mat);mesh.name=name;
  mesh.frustumCulled=false;
  root.add(mesh);
  return {pos,patternPoints,update(){pos.needsUpdate=true;g.computeVertexNormals();}};
}

// 沿布料表面量尺寸，取相邻四个顶点的加权平均。包边和扣子即使在抬手时也不会离开襟面。
function tailor(n,m) {
  const a=V(),b=V();
  return (buf,u,t,out)=>{
    const x=(u-floor(u))*n,y=min(.99999,t)*m;
    const i=floor(x),j=floor(y),k=j*(n+1)+i;
    a.fromBufferAttribute(buf,k).lerp(b.fromBufferAttribute(buf,k+1),x-i);
    out.fromBufferAttribute(buf,k+n+1).lerp(b.fromBufferAttribute(buf,k+n+2),x-i);
    return out.lerp(a,1-y+j);
  };
}

function frogButtons(root) {
  const base=new T.MeshStandardMaterial({color:0x69584b,roughness:.85});
  const bead=new T.MeshStandardMaterial({color:0xb1a28c,roughness:.68});
  const knot=new T.SphereGeometry(1,12,9),loop=new T.TorusGeometry(.0044,.00145,6,18);
  const cord=new T.CylinderGeometry(.0016,.0016,.029,7);
  return [.229,.377,.464,.543].map((t,i)=>{
    const group=new T.Group();root.add(group);group.name='布扣';
    const button=new T.Mesh(knot,bead);
    button.scale.set(.005,.0045,.0042);
    button.position.set(.002,0,.0011);
    group.add(button);
    const bar=new T.Mesh(cord,base);
    bar.rotation.z=PI/2;bar.position.x=-.012;
    group.add(bar);
    const thread=new T.Mesh(loop,base);
    thread.scale.x=2.33;thread.position.x=.012;
    if(i===0){thread.rotation.z=-.42;thread.position.set(.016,-.008,0);}
    group.add(thread);
    return {group,t};
  });
}
const seamAt=t=>.505-.032*ramp(t,.13,.29)-.135*ramp(t,.30,.545)-.024*ramp(t,.52,.71);
export function outerGown(root,cloth,sleeve) {
  const fastenings=frogButtons(root);
  const coat=panel(root,cloth,120,68,'右衽外衫',(x,v)=>{
    const end=.865-.083*bell(x-.077,.098)-.16*bell(x-.94,.16)
      +.04*sin(x*3*PI)+.009*sin(41*x)+.004*sin(175*x)+.003*sin(395*x);
    const t=lerp(.042,end,v);
    const edge=min(x,1-x);
    const slit=ramp(t,.59,.859);
    const under=x>.5;
    const u=seamAt(t)+x+(under?-1:1)*(.005+slit*(under?.032:.092));
    const roll=.0029*bell(edge,.012)+.0018*bell(v-.986,.011);
    const piping=1-.39*bell(edge-.009,.005)-.29*bell(v-.98,.01);
    const pleat=sin(40*u+sin(t*9))+.38*sin(91*u+t*9);
    return {u,t,edge,v,fold:.005+roll+.0017*pleat,slit,under,
      shade:piping*(.926+.066*pleat-.23*ramp(v,.87,1))};
  });
  const sleevePanels=[0,1].map(index=>panel(root,sleeve,48,32,'外袖',(x,v)=>{
    const a=2*PI*x;
    const end=(index?.692:.76)+.017*sin(a*3)+.006*sin(a*17)+.015*cos(a*7);
    const t=lerp(.11,end,v);
    const pleat=sin(a*8+t*4)+.42*sin(15*a);
    return {t,u:x,fold:.004+.002*pleat+.002*bell(v-.96,.016),v,
      shade:(.93+.075*pleat)*(1-.36*bell(v-.966,.018)-.2*ramp(v,.9,1))};
  }));
  const clothAt=tailor(128,92), sleeveAt=tailor(56,42);
  const point=V(),n=V(),tangent=V(),other=V(),up=V();
  const basis=new T.Matrix4();
  const clear=(at,g,u,t,d)=>{
    at(g.attributes.position,u,t,point);
    at(g.attributes.normal,u,t,n).normalize();
    point.addScaledVector(n,d);
  };
  let previous,lag=0,swish=0;
  return (p,body,sleeves,ground)=>{
    const time=p.now, pace=min(1,p.m.speed/3.6);
    const wave=p.S.walk ? 2*PI*p.S.walk.phase : p.S.dist*3.6;
    const crawl=p.S.id==='stair_crawl';
    const dt=time-previous;
    previous=time;
    const ease=dt>0&&dt<.18?1-Math.exp(-dt*12):1;
    lag=lerp(lag,sin(wave-1.47)*.58+sin(time*2.3)*.42,ease);
    swish=lerp(swish,sin(wave-.83),ease);
    const trail=crawl?.017:.053;
    const press=crawl?.30:1;
    let k=0;
    for(const c of coat.patternPoints) {
      const flow=c.slit*(c.under?.52:1)*(1+.4*lag);
      clear(clothAt,body,c.u,c.t,c.fold+flow*(.018+.016*pace));
      const fringe=bell(c.edge,.094)*flow*press;
      point.x+=.028*fringe*lag;
      point.y+=fringe*(.013+.017*sin(3*time+5*c.v));
      point.z-=(.025+trail*pace)*flow*(.6+.4*cos(2*PI*c.u));
      if(c.v<.16) {
        // 领背贴住后颈，颔下沿一边斜敞，另一边仍立着。
        const a=2*PI*c.u;
        point.y+=(1-ramp(c.v,0,.16))*(.02+.012*cos(a)+.006*sin(a));
      }
      point.y=max(.012+point.z*ground,point.y);
      coat.pos.setXYZ(k++,point.x,point.y,point.z);
    }
    coat.update();
    for(const {group,t} of fastenings) {
      const u=seamAt(t);
      clear(clothAt,body,u,t,.012);
      group.position.copy(point);
      clothAt(body.attributes.position,u+.005,t,tangent);
      clothAt(body.attributes.position,u-.005,t,other);
      tangent.sub(other).normalize();
      up.crossVectors(n,tangent).normalize();
      group.quaternion.setFromRotationMatrix(basis.makeBasis(tangent,up,n));
    }
    for(let i=0;i<2;i++) {
      const piece=sleevePanels[i];
      const trailSleeve=i ? -.74*swish-.33*lag : swish;
      let k=0;
      for(const c of piece.patternPoints){
        const loose=ramp(c.v,.47,1);
        const volume=loose*(i?.016:.022);
        clear(sleeveAt,sleeves[i],c.u,c.t,c.fold+volume);
        const hang=loose*press*(1-ramp(n.y,-.7,.78));
        point.y-=hang*(i?.028:.049);
        point.z-=hang*(.014*trailSleeve+.015*pace);
        point.y=max(.008+ground*point.z,point.y);
        piece.pos.setXYZ(k++,point.x,point.y,point.z);
      }
      piece.update();
    }
  };
}
