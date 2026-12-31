import * as T from 'three';
export const noise=`
float hash3(vec3 p) {
  p = fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z);
}
float n3(vec3 p) {
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  vec3 a=vec3(1.,0.,0.),b=a.yxz,c=a.yzx;
  return mix(mix(mix(hash3(i),hash3(i+a),f.x),mix(hash3(i+b),hash3(i+a+b),f.x),f.y),
             mix(mix(hash3(i+c),hash3(i+a+c),f.x),mix(hash3(i+c+b),hash3(i+a+b+c),f.x),f.y),f.z);
}
float stain(vec2 q){return exp(-dot(q,q));}
`;

// Face and Body share a continuous neck. Use one treatment in bind space.
const complexion=`
vec3 complexion(vec3 c,vec3 p){
  if(p.y<1300.) return c;
  vec2 q=p.xy-vec2(0.,1443.);
  vec2 eye=vec2(abs(q.x)-41.,q.y);
  float front=smoothstep(3.,41.,p.z);
  float orbit=stain(eye/vec2(32.,24.))*front;
  float trough=stain((eye+vec2(0.,20.))/vec2(25.,14.))*front;
  float mouth=stain((q+vec2(0.,55.))/vec2(23.,9.))*front;
  float mottling=.45*n3(p*.048)+.28*n3(p*.21)+.27*n3(p*.73);
  float cheek=stain((q-vec2(47.,-26.))/vec2(28.,32.))*front;
  float rot=smoothstep(.43,.74,mottling+.19*n3(p*.092)-.07);
  float vessels=1.-smoothstep(.003,.038,abs(n3(p*.082)-.5));
  c*=1.-vec3(.925,.965,.965)*min(1.,orbit*1.58+trough*.22);
  c*=1.-vec3(.43,.56,.56)*(trough+mouth*1.35);
  c*=1.-vec3(.80,.94,.90)*cheek*rot;
  c*=1.-(.32*cheek+.12*orbit)*vessels;
  float drip=q.x-43.-.16*(-q.y)+sin(.17*q.y)+1.1*(n3(.11*p)-.5);
  float trail=stain(vec2(drip/2.,(q.y+27.)/23.))*front*smoothstep(7.,14.,-q.y);
  c*=1.-.83*trail*vec3(.65,.84,.83);
  c*=1.-.16*rot*smoothstep(1300.,1370.,p.y);
  c*=1.-.75*stain(vec2(q.x/18.,(q.y+55.)/3.))*front;
  c*=1.-.20*stain(vec2(q.x/14.,(q.y+33.)/7.))*front;
  return c;
}
`;

// Each donor skin has its own inverse binds. Evaluate the rest mesh before
// transferring the weights to the chase rig. In particular Roll and Aim are
// auxiliary joints of the sample VRM, not joints on the chase character.
export function joint(name){
  if(name.endsWith('_FaceEye'))return 'eye'+name.split('_')[2];
  const [,side,n]=name.match(/^J_(?:Bip|Roll|Aim|Sec)_([LRC])_(.*)$/) || [];
  if(!n)throw new Error('unmapped bone '+name);
  if(n.startsWith('Bust'))return 'upperChest';
  if(n.startsWith('TopsUpperLeg'))return 'hips';
  const base=n.startsWith('TopsUpperArm')?'UpperArm':n.replace('Middle','Mid')
      .replace('Elbow','LowerArm').replace('ToeBase','Foot');
  return base[0].toLowerCase()+base.slice(1)+(side==='C'?'':side);
}

// Section centres measured on the original bare legs (height, |X|, Z in mm).
// Keep the ankle and knee landmarks, taper back inside the shorts.
const legSections=[
  [100,78,-26,0],[165,79,-37,.05],[285,81,-43,.12],[380,83,-44,.12],
  [455,82,-30,.055],[500,78,-16,.04],[555,76,-7,.095],[635,79,-3,.15],
  [740,84,-1,.15],[820,79,1,0]
];
function slimLeg(geo,i,p){
  const y=p.y*1000;
  if(y<=100||y>=820)return;
  const j=legSections.findIndex(row=>row[0]>=y);
  const [lo,x0,z0,r0]=legSections[j-1], [hi,x1,z1,r1]=legSections[j];
  const f=(y-lo)/(hi-lo),s=Math.sign(p.x);
  const dx=1000*p.x-s*T.MathUtils.lerp(x0,x1,f),dz=1000*p.z-T.MathUtils.lerp(z0,z1,f);
  const r=T.MathUtils.lerp(r0,r1,f*f*(3-2*f));
  const offsetX=.001*r*dx,offsetZ=.001*r*dz;
  geo.attributes.position.setXYZ(i,p.x-offsetX,p.y,p.z-offsetZ);
  geo.attributes.legOffset.setXY(i,offsetX,offsetZ);
  // Transform the original split normals with the changing cross-section.
  const dr=6*f*(1-f)*(r1-r0)/(hi-lo);
  const nx=geo.attributes.normal.getX(i), nz=geo.attributes.normal.getZ(i);
  const ny=(1-r)*geo.attributes.normal.getY(i)+dr*(dx*nx+dz*nz)
    -r*(s*(x1-x0)*nx+(z1-z0)*nz)/(hi-lo);
  const len=Math.hypot(nx,ny,nz);
  geo.attributes.normal.setXYZ(i,nx/len,ny/len,nz/len);
}

// The live VRM is already posed. Its original skin coordinates are in
// model space, so only use the inverse bind path for a freshly loaded GLTF.
export function bindPart(src,ch,material,bindGeometry) {
  const geo=bindGeometry ?? src.geometry.clone(), {position,skinIndex,skinWeight}=geo.attributes;
  const index=Array.from(geo.index.array);
  const isSkin=src.material.name==='Body_00_SKIN';
  // Carry the old skin coordinates through the taper so the shin marks
  // stay on the same triangles. The elbow extension has zero leg offset.
  if(isSkin)geo.setAttribute('legOffset',new T.BufferAttribute(new Float32Array(2*position.count),2));
  const seen=new Set(index),point=new T.Vector3();
  for(const i of seen){
    if(bindGeometry)point.fromBufferAttribute(position,i);
    else src.localToWorld(src.getVertexPosition(i,point));
    position.setXYZ(i,point.x,point.y,point.z);
    for(let j=0;j<4;j++){
      const from=src.skeleton.bones[skinIndex.getComponent(i,j)];
      if(!skinWeight.getComponent(i,j)){skinIndex.setComponent(i,j,0);continue;}
      const target=ch.boneIndexByName[joint(from.name)];
      if(target==null)throw new Error('Cannot bind '+from.name);
      skinIndex.setComponent(i,j,target);
    }
    // The original skirt helpers roll over the advancing thigh. Give the
    // lower shirt hem the same support as the covered part of the shorts.
    if(src.material.name==='Tops_01_CLOTH' && point.y<.915){
      const hem=1-T.MathUtils.smoothstep(point.y,.83,.915);
      const left=T.MathUtils.smoothstep(point.x,-.045,.045);
      const lift=hem*(.34+.54*T.MathUtils.smoothstep(Math.abs(point.x),0,.078));
      // Leave space for the waistband and the front fold of the shorts.
      const front=T.MathUtils.smoothstep(point.z,.015,.078);
      position.setZ(i,point.z+.017*front*hem);
      skinIndex.setXYZW(i,ch.boneIndexByName.hips,ch.boneIndexByName.upperLegL,ch.boneIndexByName.upperLegR,0);
      skinWeight.setXYZW(i,1-lift,left*lift,(1-left)*lift,0);
    }
    if(isSkin)slimLeg(geo,i,point);
    if(isSkin && point.y<.052 && point.z>.083){
      const ax=Math.abs(point.x)-.14*(point.z-.118);
      const d=Math.min(...[.070,.083,.0955,.105].map(v=>Math.abs(ax-v)));
      const arch=T.MathUtils.smoothstep(point.z,.092,.12)*(1-T.MathUtils.smoothstep(d,.001,.005));
      position.setZ(i,point.z-.005*arch);
      position.setY(i,point.y-.002*arch);
    }
    // The upper sleeve rolls around the acromion before it follows the humerus.
    if((src.material.name==='Tops_01_CLOTH'||isSkin)&&Math.abs(point.x)>.087&&
       Math.abs(point.x)<.272&&point.y>1.20&&point.y<1.34) {
      const side=point.x>0?'L':'R';
      const u=T.MathUtils.smoothstep(Math.abs(point.x),.096,.203);
      skinIndex.setXYZW(i,ch.boneIndexByName['shoulder'+side],ch.boneIndexByName['upperArm'+side],0,0);
      skinWeight.setXYZW(i,1-u,u,0,0);
      if(isSkin) {
        const inner=T.MathUtils.smoothstep(Math.abs(point.x),.09,.13)*(1-T.MathUtils.smoothstep(Math.abs(point.x),.18,.239));
        const h=1-.23*inner;
        position.setXYZ(i,point.x,1.274+(point.y-1.274)*h,-.025+(point.z+.025)*h);
      }
    }
  }
  const mesh=new T.SkinnedMesh(geo,material??surface(src));
  if(src.morphTargetDictionary)mesh.morphTargetDictionary=src.morphTargetDictionary;
  mesh.name=src.material.name;
  mesh.bind(ch.skeleton,new T.Matrix4());
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.frustumCulled=false;
  ch.modelPivot.add(mesh);
  return mesh;
}

// Irregular abrasions in bind space. The long axis follows each limb;
// bruising extends well beyond the broken skin.
const damage=`
float lesion(vec2 q,vec2 size,float tilt,float fray){
  vec2 t=vec2(q.x+tilt*q.y,q.y-tilt*q.x)/size;
  t.x+=.15*sin(6.*t.y)+.08*sin(13.*t.y+.4);
  return length(t)+fray;
}
// 在绑定空间中沿颈肌、膝盖和胫骨分布，头和身体共享同一段颈部坐标。
vec3 decay(vec3 c,vec3 p,float blur,float grain,float micro,inout float relief){
  if(p.y>1420. && p.x>0.){
    // 与原脸共用皮肤，额侧断茬、坏死斑和眉尾之间留有不齐的发际线。
    float edge=p.y-1556.+1.05*p.x+(.5-blur)*22.+(grain-.5)*16.;
    float hairline=smoothstep(-12.,14.,edge)*smoothstep(5.,40.,p.x)*smoothstep(-85.,-44.,p.z);
    float scalp=hairline*smoothstep(1420.,1482.,p.y);
    float rot=.46*n3(p*.047)+.29*grain+.25*n3(p*.18);
    float bruise=stain(vec2((p.x-78.)/27.,(p.y-1472.)/54.));
    c*=1.-bruise*(.24+.55*blur)*vec3(.57,.81,.73);
    float crust=smoothstep(.40,.70,rot+.11*blur);
    vec3 roots=mix(vec3(.192,.156,.116),vec3(.047,.015,.012),crust);
    roots*=.50+.72*micro;
    roots*=1.-.76*smoothstep(.65,.8,n3(p*1.65));
    c=mix(c,roots,scalp);
    relief+=.0009*scalp*(.45-crust);
    return c;
  }
  bool throat=p.y>1250. && p.y<1378. && abs(p.x)<77.;
  bool legs=p.y<746. && p.y>48.;
  if(!throat&&!legs)return c;
  float coarse=n3(p*vec3(.032,.018,.032));
  float bloom=coarse*.46+blur*.25+grain*.29;
  float fray=.79*(grain-.5)+.4*(micro-.5)+.44*(coarse-.5);
  float d, field;
  if(throat){
    vec2 q=vec2(p.x,p.y-1319.);
    float left=smoothstep(-12.,36.,p.x);
    float jaw=1.-smoothstep(1343.,1376.,p.y);
    field=stain(vec2((q.x-21.)/62.,(q.y-.23*q.x)/72.))*jaw;
    float lateral=smoothstep(12.,32.,q.x);
    float bruise=stain(vec2((p.z+25.)/48.,(p.y-1330.)/49.));
    field=max(field,bruise*lateral*jaw);
    float cord=abs(q.x)-(.33*q.y+10.)+2.*(blur-.5);
    c*=1.-field*(.37+.48*stain(vec2(cord/4.,0.)))*vec3(.67,.75,.70);
    relief+=.0018*field*stain(vec2((cord-5.)/3.4,0.));
    d=lesion(q-vec2(23.,-2.),vec2(17.,39.),-.42,fray);
    d=min(d,lesion(q-vec2(-8.,-12.),vec2(12.,7.),.14,fray));
    d=min(d,lesion(p.zy-vec2(-24.,1329.),vec2(18.,17.),.61,fray)+2.*(1.-left));
    d+=2.*(1.-jaw)+1.8*(1.-smoothstep(-51.,-7.,p.z))*(1.-left);
    d=min(d,lesion(p.zy-vec2(-16.,1339.),vec2(9.,25.),.22,fray)+2.*(1.-lateral)+1.5*(1.-jaw));
  }else{
    bool left=p.x>0.;
    vec2 q=vec2(abs(p.x)-80.,p.y);
    float shin=smoothstep(-44.,7.,p.z);
    float knee=stain((q-vec2(0.,left?444.:469.))/vec2(59.,92.));
    float ankle=stain((q-vec2(0.,left?203.:136.))/vec2(51.,95.));
    float thigh=stain((q-vec2(left?-18.:29.,left?613.:656.))/vec2(58.,98.));
    field=clamp(knee*.81+ankle*.92+thigh*.83+.17,0.,1.);
    d=lesion(q-vec2(left?10.:-16.,left?333.:455.),vec2(left?15.:22.,left?72.:40.),left?-.14:.29,fray);
    d=min(d,lesion(q-vec2(left?-18.:14.,left?565.:169.),vec2(10.,28.),-.33,fray));
    d+=1.68*(1.-shin);
    float side=smoothstep(6.,31.,q.x);
    d=min(d,lesion(p.zy-vec2(-38.,left?481.:617.),vec2(24.,47.),.47,fray)+2.*(1.-side));
    d=min(d,lesion(q-vec2(left?-7.:21.,left?248.:357.),vec2(17.,51.),.32,fray)+2.*shin);
    field*=smoothstep(48.,120.,p.y)*(1.-smoothstep(702.,746.,p.y));
  }
  float border=throat?smoothstep(1250.,1272.,p.y)*(1.-smoothstep(1352.,1378.,p.y)):1.;
  field*=border;
  float spread=smoothstep(.32,.68,bloom+.32*field-.15);
  float veins=(1.-smoothstep(.007,.064,abs(n3(p*vec3(.084,.028,.079)+.29*grain)-.5)))*smoothstep(.26,.58,coarse);
  vec3 tarnish=mix(vec3(.165,.157,.092),vec3(.078,.039,.044),smoothstep(.35,.68,blur));
  c=mix(c,tarnish*(.42+.98*grain),field*(.31+.65*spread));
  c*=1.-.34*veins*spread*field;
  float rim=1.-smoothstep(.96,1.77,d);
  float peel=1.-smoothstep(.82,1.07,d);
  float hollow=1.-smoothstep(.21,.9,d);
  c*=1.-rim*vec3(.38,.63,.52);
  float cord=n3(p*vec3(.41,.065,.36));
  vec3 bed=mix(vec3(.017,.004,.006),vec3(.138,.042,.024),smoothstep(.26,.72,cord+.32*(grain-.5)));
  bed=mix(bed,vec3(.32,.237,.115),smoothstep(.68,.83,.64*cord+.36*micro)*(1.-hollow)*.83);
  c=mix(c,bed*(.52+.73*micro)*(1.-.51*hollow),peel);
  relief=mix(relief,.0008*rim*(1.-peel)-.0019*hollow+.00023*cord*peel,peel);
  relief+=.00017*(micro-.5)*field;
  return c;
}
vec3 skinMarks(vec3 c,vec3 p,float blur,float grain,float micro,out float relief){
  relief=0.;
  if(p.y>1335.)return c;
  float fray=(grain-.5)*1.1+(micro-.5)*.52;
  float d=10.,tide=0.,front=smoothstep(-36.,8.,p.z);
  if(p.y<760.){
    vec2 q=p.xy;
    d=lesion(q-vec2(-84.,463.),vec2(15.,27.),.35,fray);
    d=min(d,lesion(q-vec2(-65.,435.),vec2(6.,17.),-.14,fray));
    d=min(d,lesion(q-vec2(96.,322.),vec2(8.,41.),-.19,fray));
    d=min(d,lesion(q-vec2(76.,574.),vec2(19.,7.),.49,fray));
    d+=2.4*(1.-front);
    d=min(d,lesion(q-vec2(60.,238.),vec2(9.,22.),.23,fray)+front*3.);
    float knees=stain(vec2((abs(p.x)-80.)/44.,(p.y-452.-p.x*.23)/62.));
    tide=.21+.51*knees+.48*(1.-smoothstep(45.,250.,p.y))
      +.39*stain((q-vec2(88.,560.))/vec2(96.,160.));
  }else if(abs(p.x)>235.){
    if(p.x<0.){
      vec2 arm=vec2(p.z+25.,p.x);
      float side=smoothstep(-12.,18.,p.y-1274.);
      d=lesion(arm-vec2(12.,-422.),vec2(9.,34.),.19,fray)+1.7*(1.-side);
      d=min(d,lesion(arm-vec2(21.,-369.),vec2(6.,19.),-.24,fray)+1.65*side);
      d=min(d,lesion(arm-vec2(-16.,-490.),vec2(6.,12.),.31,fray));
    }
    tide=.38+.41*smoothstep(315.,545.,abs(p.x));
  }else{
    tide=.65*smoothstep(1210.,1310.,p.y)*(1.-smoothstep(1316.,1335.,p.y));
  }
  float marbling=smoothstep(.28,.76,n3(p*.016)*.44+blur*.32+grain*.24);
  float trace=1.-smoothstep(.007,.05,abs(n3(.044*p+.22*micro)-.47));
  c*=1.-min(1.,tide*marbling)*vec3(.59,.74,.64);
  c*=1.-tide*trace*.23*vec3(.55,.82,.74);
  c=mix(c,vec3(.077,.052,.052),smoothstep(.51,.76,marbling)*tide*.58);
  c*=1.-(1.-smoothstep(.65,2.25,d))*vec3(.43,.69,.62);
  vec3 scab=mix(vec3(.026,.005,.005),vec3(.155,.032,.015),smoothstep(.27,.74,grain+.32*(micro-.5)));
  scab*=.58+.65*micro+.45*smoothstep(.47,.8,d);
  float lip=stain(vec2((d-.88)/.23,0.));
  float cavity=1.-smoothstep(.33,.92,d);
  relief=.0016*lip-.0032*cavity;
  scab*=1.-.57*cavity;
  c*=1.+.24*lip;
  return mix(c,scab,1.-smoothstep(.73,1.05,d));
}
vec3 soak(vec3 c,vec3 p,float blur,float grain,float grit){
  float front=smoothstep(38.,92.,p.z);
  vec2 q=p.xy-vec2(14.,993.);
  q.y-=.23*q.x;
  float edge=length(q/vec2(69.,39.));
  float dripX=q.x+3.5*sin(.042*p.y)+5.*(blur-.5)+1.5*(grit-.5);
  float drips=n3(vec3(dripX*.1,p.y*.008,1.7))*.72+
    n3(vec3(dripX*.39,p.y*.038,2.1))*.28;
  float run=smoothstep(3.,39.,-q.y)*(1.-smoothstep(42.,73.,abs(q.x)))*
    (1.-smoothstep(104.,198.,-q.y))*smoothstep(.27,.73,drips+.14*(grain-.5));
  float feather=(blur-.5)*.5+(grain-.5)*.85+(grit-.5)*.31;
  float spread=edge+feather-.38*run;
  float crust=(1.-smoothstep(.88,1.57,spread))*front;
  float wet=front*max(run,1.-smoothstep(.81,1.2,spread));
  float seep=front*max(.9*run,1.-smoothstep(1.16,2.13,spread));
  float cuff=smoothstep(172.,238.,p.x)*smoothstep(1185.,1234.,p.y);
  float collar=stain(vec2((p.x-27.)/52.,(p.y-1295.+p.x*.18)/39.));
  float back=(1.-smoothstep(-111.,-60.,p.z))*stain((p.xy-vec2(-37.,1004.))/vec2(118.,193.));
  float splash=stain((p.xy-vec2(-85.,1115.))/vec2(65.,92.))*front;
  float old=clamp(seep+.56*splash+.65*collar+.78*cuff+.75*back,0.,1.);
  c*=1.-old*vec3(.36,.53,.72);
  float blot=clamp(.6*crust+.74*wet+(cuff+collar+.45*back+.32*splash)*smoothstep(.3,.73,grain+.33*(blur-.5)),0.,1.);
  vec3 rust=mix(vec3(.041,.009,.005),vec3(.168,.043,.013),smoothstep(.32,.76,grain));
  c=mix(c,rust*(.46+.81*grit),blot);
  c*=1.-.76*front*(1.-smoothstep(.81,1.17,edge+.2*feather));
  float fine=n3(vec3(dripX*.75,p.y*.058,.51));
  c*=1.-.66*wet*smoothstep(.46,.75,fine);
  return c;
}
`;

function surface(src){
  const skin=src.material.name.endsWith('_SKIN');
  const mat=new T.MeshStandardMaterial({
    map:src.material.map,normalMap:src.material.normalMap??null,
    color:skin?0xb7c2cc:0xc4b9a7,roughness:skin?.67:.9,side:T.DoubleSide
  });
  mat.customProgramCacheKey=()=>src.material.name;
  mat.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec3 clothPoint;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nclothPoint=position;');
    if(src.material.name==='Body_00_SKIN'){
      sh.vertexShader='attribute vec2 legOffset;\n'+sh.vertexShader.replace('clothPoint=position;',
        'clothPoint=position; clothPoint.xz+=legOffset;');
    }
    sh.fragmentShader='varying vec3 clothPoint;\n'+noise+complexion+damage+sh.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 p=clothPoint*1000.;
      float n=n3(p*.046)*.49+n3(p*.18)*.30+n3(p*.92)*.21;
      float blur=n3(p*.022);
      float grit=n3(p*.45);
      float bruise=smoothstep(.37,.74,blur*.46+n*.54);
      vec3 c=diffuseColor.rgb;
      ${skin?`
        float dirty=max(smoothstep(480.,670.,abs(p.x)),1.-smoothstep(24.,168.,p.y));
        float ankle=1.-smoothstep(82.,500.,p.y);
        float vein=smoothstep(.465,.51,n3(p*.041))* (1.-smoothstep(.51,.59,n3(p*.042)));
        float pool=clamp(.20+ankle*.28+dirty*.52+smoothstep(340.,540.,abs(p.x))*.16,0.,1.);
        float y=dot(c,vec3(.32,.55,.13));
        c=mix(c,vec3(y),.66)*vec3(.82,.81,.72);
        c*=1.-bruise*pool*vec3(.45,.72,.59);
        c*=1.-dirty*vec3(.62,.68,.59);
        c*=1.-vein*vec3(.18,.15,.11)*pool;
        c*=.85+.24*n;
        c=mix(c,vec3(.039,.011,.009),smoothstep(.52,.75,n*.64+blur*.36)*dirty);
        float relief;
        c=skinMarks(c,p,blur,n,grit,relief);
        c=complexion(c,p);
        c=decay(c,p,blur,n,grit,relief);
        if(p.y<54. && p.z>80.) {
          float w=abs(p.x);
          float ax=w-.14*(p.z-118.);
          float crease=min(min(abs(ax-70.),abs(ax-83.)),min(abs(ax-95.5),abs(ax-105.)));
          float lines=1.-smoothstep(.45,1.65,crease);
          c*=1.-.85*lines*smoothstep(88.,113.,p.z);
          float tip=121.-.00056*(ax-73.)*(ax-73.)*(ax-73.);
          float bed=1.-smoothstep(.75,1.,length(vec2((tip-p.z)/7.,max(0.,5.5-crease)/4.)));
          c=mix(c,vec3(.078,.043,.031),bed*.9*smoothstep(23.,33.,p.y));
        }
        float crease=abs(p.y-451.);
        c*=1.-.46*exp(-crease*.046)*(.31+.69*blur);
      `:`
        float weft=.5+.5*sin((p.x+p.z)*5.7)*cos(5.9*p.y);
        float thread=.5+.5*sin(.24*p.x+.015*p.y+.5*n3(.07*p)+1.4*blur);
        float hem=(1.-smoothstep(926.,1078.,p.y))*(1.-smoothstep(105.,160.,abs(p.x)));
        c*=.93+.04*thread+.03*weft;
        c*=1.-hem*(.14+.26*thread);
        float border=smoothstep(1230.,1325.,p.y)+(1.-smoothstep(910.,1000.,p.y));
        float dirt=blur*.32+n*.36+n3(p*.009)*.32;
        float smear=exp(-length((p.xy-vec2(158.,1243.))/vec2(108.,58.)));
        float old=clamp(.16+border*.48+smear*1.25,0.,1.);
        c=mix(c,vec3(dot(c,vec3(.33,.41,.26))),.54);
        c*=.74+.22*n+.065*weft;
        c*=1.-old*smoothstep(.36,.79,dirt)*vec3(.65,.78,.8);
        c=mix(c,vec3(.048,.014,.007),smear*smoothstep(.39,.57,dirt+.18*(grit-.42)));
        c*=1.-.23*smoothstep(.63,.78,n+.15*(grit-.5));
        c=soak(c,p,blur,n,grit);
      `}
      diffuseColor.rgb=c;
    `);
    if(skin)sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 du=cross(dy,normal),dv=cross(normal,dx);
      float det=dot(dx,du);
      vec3 gradient=sign(det)*(dFdx(relief)*du+dFdy(relief)*dv);
      vec3 slope=gradient/max(abs(det),1.e-10);
      bool throat=clothPoint.y>1.25 && abs(clothPoint.x)<.077;
      bool leg=clothPoint.y<.746;
      if(throat||leg) slope*=min(1.,(throat?.26:.64)/max(length(slope),.0001));
      normal=normalize(normal-slope);
      roughnessFactor=mix(roughnessFactor,throat?.70:(leg?.59:.39),smoothstep(.0004,.003,-relief));
    `);
  };
  return mat;
}

export function wardrobe(ch,gltf) {
  const parts={};
  const names=['Body_00_SKIN','Tops_01_CLOTH','Bottoms_01_CLOTH','Tops_02_BUTTONS'];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(m=>{
    if(m.isSkinnedMesh&&names.includes(m.material.name))parts[m.material.name]=bindPart(m,ch);
  });
  return parts;
}
