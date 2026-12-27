import { outerGown } from './layers.js';
import * as T from 'three';
const {sin,cos,PI,abs,max,min,pow,exp}=Math;
const {smoothstep:ramp}=T.MathUtils;
const V=(x,y,z)=>new T.Vector3(x,y,z);
const X=V(1,0,0);
const mix=(a,b,k)=>a.clone().lerp(b,k);
const bell=(x,w)=>exp(-((x/w)**2));
const band=(x,a,b,c)=>ramp(x,a,b)*(1-ramp(x,b,c));

// 把截面的中心、方向和半径一起做三次样条插值。弯腰时衣料能越过腰骨，
// 不会把横截面硬拧到垂直于腰椎，折成两层互相穿过的布。
function sections(anchors) {
  const n=anchors.length;
  return (t,center,across,front)=>{
    const x=t*(n+1), k=Math.floor(x), f=x-k, q=1-f;
    const weights=[q**3/6,(4-6*f*f+3*f**3)/6,(4-6*q*q+3*q**3)/6,f**3/6];
    center.setScalar(0);across.setScalar(0);front.setScalar(0);
    for(let i=0;i<4;i++) {
      const row=anchors[max(0,min(n-1,k+i-2))];
      center.addScaledVector(row[0],weights[i]);
      across.addScaledVector(row[1],weights[i]);
      front.addScaledVector(row[2],weights[i]);
    }
  };
}

function ring(c,down,side,w,h){
  const front=V().crossVectors(down,side).normalize();
  return [c,V().crossVectors(front,down).setLength(w),front.multiplyScalar(h)];
}

// 受力的折痕从腋下、腰侧和肘部引出。大褶子各有长短，细褶只留在积布处。
function garment(root,material,n,m,kind,seed=0) {
  const sleeve=kind==='sleeve',skin=kind==='neck',dress=kind==='dress';
  const pos=new T.BufferAttribute(new Float32Array((n+1)*(m+1)*3),3).setUsage(T.DynamicDrawUsage);
  const uv=[],colors=[],tri=[],samples=[];
  for(let j=0;j<=m;j++) {
    const t=j/m;
    for(let i=0;i<=n;i++){
      const f=i/n,a=2*PI*(f-.5),ix=j*(n+1)+i;
      const x=sin(a),z=cos(a);
      const p=a+seed+.086*sin(a*3+t*7)+.073*sin(t*4-a*2)+.027*sin(a*6+t*13);
      const channel=sin(7*p+1.14*sin(3*p+7*t))+.37*sin(11*p-.7)+.18*sin(22*p+t*2);
      const crease=sin(4*p-11*t+.88*sin(8*a+2*t));
      const crush=sin(58*t+sin(4*a+2*t)*2.1+6*x)+.32*sin(93*t-9*x);
      const creaseY=band(t,.23,.40,.61);
      const drape=channel*(.58+.27*sin(2*p-3*t))+.46*crease;
      const thread=.5+.24*sin(19*p)+.15*sin(33*a+seed)+.11*sin(81*a+3*p);
      const seam=bell(f-.5+.051*ramp(t,.05,.13)-.22*ramp(t,.13,.35),.009)*ramp(z,.1,.8);
      const turn=sleeve?ramp(t,.7,1):ramp(t,.64,.96);
      let fold=0;
      if(dress)fold=drape*(.0014+.010*ramp(t,.35,.86))
        +.0039*crush*creaseY*(.14+.86*abs(x)) + seam*.0027;
      if(sleeve)fold=.0031*drape+.0036*crush*band(t,.21,.49,.78);
      const ragged=skin?0:sleeve ? (thread*thread*.024+.011*x-.012*crease)*ramp(t,.74,.91)
        :(thread**3*.095+.018*cos(5*a)+.013*sin(3*a))*turn**7;
      // 颈侧的两道筋从耳后收向锁骨窝，下颌和后颈的过渡各有深浅。
      const tendon=bell(abs(x)-(.89-.68*ramp(t,.15,.77)),.142)*ramp(z,-.21,.53);
      const hollow=bell(x,.26)*ramp(z,.42,1)*bell(t-.734,.109);
      if(skin)fold=.0025*tendon*band(t,.08,.47,.87)-.0036*hollow+.0018*bell(x,.22)*bell(t-.41,.13)*ramp(z,.6,1);
      const ao=skin?(.29+.67*ramp(t,.19,.62)+.085*tendon-.37*hollow):(.94+.054*drape-.16*seam)*(sleeve?1-.42*ramp(t,.82,.98):1-.15*turn);
      colors.push(ao,ao,ao);
      samples.push([x,z,fold,ragged]);
      uv.push(f,1-t);
      if(j<m&&i<n)tri.push(ix,ix+n+1,ix+1,ix+1,ix+n+1,ix+n+2);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',pos);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(tri);
  const mesh=new T.Mesh(g,material);
  mesh.name=kind;
  mesh.frustumCulled=false;
  root.add(mesh);
  const c=V(),right=V(),front=V(),down=V(),r=V();
  return (anchors,plane=0)=>{
    const sample=sections(anchors);
    let ix=0;
    for(let j=0;j<=m;j++) {
      sample(j/m,c,right,front);
      const w=right.length(),h=front.length();
      down.crossVectors(right,front).normalize();
      for(let i=0;i<=n;i++,ix++) {
        const [x,z,d,torn]=samples[ix];
        r.copy(c).addScaledVector(right,x*(1+d/w)).addScaledVector(front,z*(1+d/h));
        if(torn)r.addScaledVector(down,-torn);
        if(dress)r.y=max(.014+r.z*plane,r.y);
        pos.setXYZ(ix,r.x,r.y,r.z);
      }
    }
    pos.needsUpdate=true;
    g.computeVertexNormals();
    return g;
  };
}

// 旧血从颈侧渗进衣领，只有中心的血痂接近黑色。积在下摆的水沿经线往上洇。
function surface(maps,kind){
  const skin=kind==='neck', sleeve=kind==='sleeve';
  const mat=new T.MeshStandardMaterial({
    color:skin?0x917f76:0xf8f5f0,
    map:skin?null:maps.cotton,
    normalMap:skin?null:maps.linen,
    roughnessMap:skin?null:maps.roughness,
    normalScale:new T.Vector2(.51,.51),
    side:T.DoubleSide,vertexColors:true,
  });
  mat.customProgramCacheKey=()=>kind;
  mat.onBeforeCompile=sh=>{
    sh.uniforms.seepage={value:maps.seepage};
    sh.vertexShader='varying vec2 weave;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n weave=uv;');
    sh.fragmentShader='uniform sampler2D seepage; varying vec2 weave;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float x=weave.x-.5;
      float t=1.-weave.y;
      vec2 p=vec2(x,t);
      float a=texture2D(seepage,p*vec2(2.1,1.33)+vec2(.33,.08)).r;
      float b=texture2D(seepage,p.yx*vec2(3.6,2.3)+vec2(.63,.42)).r;
      float fleck=texture2D(seepage,p*vec2(8.8,6.2)+vec2(.04,.71)).r;
      float mottled=clamp(.46+a*1.7+b*.94+fleck*.64,0.,1.);
      float run=x-.009*sin(13.*t+1.2)-.031*b-.019*fleck-.014*a;
      float edge=abs(run+.009)+.023*a+.031*b;
      ${skin?`
      x+=.045;
      float bruised=abs(t-.51+.12*sin(14.*x)-.18*b);
      float blue=1.-smoothstep(.085,.26,bruised);
      diffuseColor.rgb*=mix(vec3(.76,.90,.93),vec3(.31,.18,.17),blue*mottled);
      float bruisePatch=1.-smoothstep(.008,.066,abs(x+.04+.04*t+.024*b)+abs(.44-t)*.038);
      float stain=clamp(bruisePatch*mottled+.62*a+.46*fleck*b,0.,1.);
      diffuseColor.rgb*=mix(vec3(.98),vec3(.36,.061,.034),stain);
      diffuseColor.rgb*=1.-.60*smoothstep(.63,.95,stain+fleck);
      vec3 underChin=vec3(.124,.098,.098)*(.73+.27*fleck+.22*b)*vColor.rgb;
      diffuseColor.rgb=mix(underChin,diffuseColor.rgb,smoothstep(.26,.6,t));
      `:`
      float wet=smoothstep(.72,.99,t+.19*a+.09*fleck);
      float hem=smoothstep(.84,1.,t+.25*a+.11*b);
      float streak=1.-smoothstep(.004,.016,abs(run+.056));
      float dry=texture2D(seepage,vec2(x*2.05+.6+.02*sin(17.*t)+.027*b,t*.97)).r;
      float stain=${sleeve?`smoothstep(.5,.92,t+.45*a)*(.4+.46*mottled)`:`
        (1.-smoothstep(.185,.56,t+b*.11))*(1.-smoothstep(.008,.104,edge+abs(t-.14)*.19))+
        streak*(1.-smoothstep(.27,.51,t+.22*b))+
        (1.-smoothstep(.036,.119,length((p-vec2(.064,.31))*vec2(1.,.51))+b*.09))*(.34+2.*a+2.5*dry)+
        smoothstep(.075,.49,dry+.23*fleck)*smoothstep(.06,.46,t)*(1.-smoothstep(.19,.39,abs(x)))`};
      stain=clamp(stain*mottled+.40*a+.29*fleck,0.,1.);
      diffuseColor.rgb*=mix(vec3(.94,.95,.89),vec3(.22,.044,.024),stain);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.34,.14,.12),smoothstep(.73,1.,stain+.46*fleck+.34*b));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.194,.155,.125),wet)*(1.-.76*hem);
      ${sleeve ? `float seam=abs(t-.73);` : `
      float path=x-.005+.032*smoothstep(.13,.29,t)+.135*smoothstep(.30,.545,t)+.024*smoothstep(.52,.71,t);
      float seam=min(abs(path),abs(t-.127)*.47);
      seam=min(seam,abs(abs(x)-.25)*.8);
      `}
      diffuseColor.rgb*=.48+.52*smoothstep(.0004,.0043,seam);
      diffuseColor.rgb+=.036*(1.-smoothstep(.001,.0022,abs(seam-.005)))*(1.-wet);
      `}
    `);
  };
  return mat;
}

export function gown(root,maps) {
  // 原扫描纹理两端不连续。翻折采样保留棉麻纤维，腰间和袖笼也没有一圈横线。
  for(const map of Object.values(maps)){
    map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
    map.needsUpdate=true;
  }
  const cloth=surface(maps,'dress'), sleeve=surface(maps,'sleeve');
  const outer=outerGown(root,surface(maps,'coat'),surface(maps,'sleeve'));
  cloth.color.setHex(0xb0a699);
  sleeve.color.setHex(0xb1aaa0);
  const neck=garment(root,surface(maps,'neck'),64,32,'neck');
  const dress=garment(root,cloth,128,92,'dress');
  const sleeves=['L','R'].map((_,i)=>garment(root,sleeve,56,42,'sleeve',i*.72));
  return p=>{
    const {b,S}=p,L=b.at('upperArmL'),R=b.at('upperArmR'),shoulder=mix(L,R,.5);
    const head=b.at('head'),throat=b.at('neck'),hip=b.at('hips'),chest=b.at('chest');
    const kL=b.at('lowerLegL'),kR=b.at('lowerLegR'),knees=mix(kL,kR,.5);
    const aL=b.at('footL'),aR=b.at('footR'),heels=mix(aL,aR,.5);
    const across=L.clone().sub(R).normalize();
    const crawling=S.id==='stair_crawl', floor=crawling?S.slope:0;
    const down=chest.clone().sub(shoulder).normalize();
    const back=hip.clone().sub(shoulder).normalize();
    const throatAxis=shoulder.clone().sub(head).normalize();
    const leg=knees.clone().sub(hip).normalize();
    const shin=heels.clone().sub(knees).normalize();
    const center=mix(back,leg,.45).normalize();
    const kneeAxis=mix(leg,shin,.57).normalize();
    const rimAxis=crawling?V(0,-floor,-1).normalize():V(0,-1,0);
    const opening=mix(throat,shoulder,.23).addScaledVector(down,-.003);
    const yoke=shoulder.clone().addScaledVector(down,.015);
    const jaw=mix(head,throat,-.29);
    const nape=mix(head,throat,.58);
    const collar=mix(throat,shoulder,.65);
    // 颈背略弯。颌下藏进头骨，颈根随斜方肌向两侧展开。
    const tilt=V().crossVectors(throatAxis,across).normalize();
    nape.addScaledVector(tilt,-.005);
    neck([
      ring(jaw,throatAxis,across,.039,.038),
      ring(mix(jaw,nape,.34),throatAxis,across,.039,.04),
      ring(nape,throatAxis,across,.026,.029),
      ring(mix(nape,collar,.55),mix(throatAxis,down,.51),across,.029,.033),
      ring(collar,down,across,.041,.038),
      ring(mix(shoulder,chest,.08),down,across,.069,.046),
      ring(mix(shoulder,chest,.24),down,across,.093,.055)
    ]);
    const delta=aL.clone().sub(aR);
    const span=abs(delta.z-rimAxis.z*delta.dot(rimAxis));
    const acrossHip=mix(across,X,.72).normalize();
    const hem=mix(heels,knees,.045);
    // 膝盖顶住前襟，后面那片布由臀部直接垂下来，脚踝分开时裙摆顺势放宽。
    const sweep=crawling?0:max(0,knees.z-.52*hip.z-.48*heels.z);
    const fold=mix(knees,hip,.03);
    fold.z-=sweep*.42;
    const trailing=mix(hip,fold,.53);
    const calf=mix(fold,hem,.54);
    const legHeight=crawling ? .125 : .146;
    hem.y-=crawling ? .025 : .029;
    hem.z-=crawling ? .042 : .003;
    const upper=mix(shoulder,chest,.45);
    const waist=mix(chest,hip,.46);
    const lower=mix(hip,knees,.45);
    lower.z=(lower.z+trailing.z)*.5;
    const fall=mix(back,leg,.20).normalize();
    const lining=dress([
      ring(opening,down,across,.038,.043),
      ring(mix(opening,yoke,.13),down,across,.042,.046),
      ring(mix(opening,yoke,.19),down,across,.044,.048),
      ring(mix(opening,yoke,.54),down,across,.062,.058),
      ring(mix(opening,yoke,.62),down,across,.106,.073),
      ring(yoke,down,across,.15,.089),
      ring(upper,down,across,.141,.099),
      ring(chest,mix(down,back,.65),across,.126,.099),
      ring(waist,back,mix(across,acrossHip,.42),.109,.088),
      ring(mix(hip,waist,.33),fall,acrossHip,.129,.106),
      ring(hip,center,acrossHip,.148,.116),
      ring(lower,mix(center,leg,.45),acrossHip,.153,.129),
      ring(fold,kneeAxis,X,.165,legHeight+.12*span+.29*sweep),
      ring(calf,mix(kneeAxis,rimAxis,.55),X,.178,legHeight+.38*span+.125*sweep),
      ring(hem,rimAxis,X,.194,legHeight+.46*span)
    ],floor);
    const underSleeves=[];
    for(const [i,s] of ['L','R'].entries()){
      const sh=i?R:L, elbow=b.at('lowerArm'+s),wrist=b.at('hand'+s);
      const upper=elbow.clone().sub(sh).normalize();
      const fore=wrist.clone().sub(elbow).normalize();
      const bend=mix(upper,fore,.5).normalize();
      const side=V().crossVectors(upper,fore).normalize();
      const cuff=mix(elbow,wrist,.91);
      const mid=mix(elbow,wrist,.57);
      const drop=ramp(upper.dot(down),.44,.94);
      const socket=mix(sh,shoulder,.41+.13*drop).addScaledVector(down,.038-.05*drop);
      underSleeves[i]=sleeves[i]([
        ring(socket,upper,side,.027+.012*drop,.029+.014*drop),
        ring(sh,upper,side,.058,.061),
        ring(mix(sh,elbow,.34),upper,side,.056,.054),
        ring(mix(sh,elbow,.73),mix(upper,bend,.46),side,.052,.056),
        ring(elbow,bend,side,.06,.062),
        ring(mix(elbow,mid,.57),mix(bend,fore,.67),side,.05,.054),
        ring(mid,fore,side,.045,.044),
        ring(mix(mid,cuff,.65),fore,side,.046,.05),
        ring(cuff,fore,side,.055,.057),
        ring(cuff,fore,side,.053,.053),
        ring(mix(cuff,mid,.20),fore,side,.032,.03)
      ]);
    }
    outer(p,lining,underSleeves,floor);
  };
}
