// 头骨局部坐标，米。上颌固定，口裂以下随下颌向下、向后打开。
import {eye} from './eye.js';
import * as T from 'three';
const {sin,cos,abs,pow,exp,sqrt,PI}=Math;
const bell=(x,w)=>exp(-((x/w)**2));
const ramp=T.MathUtils.smoothstep;
// 皮肤的取样坐标来自静止的脸。嘴张开时淤斑留在皮下，颌底不再拉伸正脸照片。
const skinShader=`
  varying vec3 skinPoint;
  varying vec3 skinMasks;
  float hashSkin(vec3 p){
    p=fract(p*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yxz+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float mottling(vec3 p){
    vec3 i=floor(p),u=fract(p);
    u=u*u*(3.-2.*u);
    return mix(mix(mix(hashSkin(i),hashSkin(i+vec3(1,0,0)),u.x),
                   mix(hashSkin(i+vec3(0,1,0)),hashSkin(i+vec3(1,1,0)),u.x),u.y),
               mix(mix(hashSkin(i+vec3(0,0,1)),hashSkin(i+vec3(1,0,1)),u.x),
                   mix(hashSkin(i+vec3(0,1,1)),hashSkin(i+vec3(1,1,1)),u.x),u.y),u.z);
  }
  float pool(vec3 p,vec3 center,vec3 size){
    vec3 q=(p-center)/size;
    return exp(-dot(q,q));
  }
`;
export function visage(root,tex) {
  const mat=new T.MeshStandardMaterial({map:tex,roughness:.79,vertexColors:true});
  mat.onBeforeCompile=s=>{
    s.vertexShader='attribute vec3 masks; varying vec3 skinMasks; varying vec3 skinPoint;\n'+s.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n skinPoint=position; skinMasks=masks;');
    s.fragmentShader=skinShader+s.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight*=skinMasks.z*smoothstep(.0,.24,vColor.r);
      #include <opaque_fragment>
    `).replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 p=skinPoint;
      float haze=mottling(p*76.);
      float spots=mottling(p*230.+haze*.93);
      float flecks=mottling(p*715.);
      float pores=mottling(p*1720.);
      float grain=.33*haze+.31*spots+.21*flecks+.15*pores;
      vec3 base=diffuseColor.rgb;
      float lum=dot(base,vec3(.32,.57,.11));
      vec3 pale=mix(vec3(lum),base,.47)*vec3(1.28,1.4,1.39);
      vec3 underside=vec3(.189,.166,.159)*(.63+.71*grain);
      vec3 skin=mix(pale,underside,skinMasks.x);
      float livor=pool(p,vec3(-.047,.039,.095),vec3(.027,.018,.032))
        +.82*pool(p,vec3(.056,.016,.066),vec3(.024,.032,.046))
        +.69*pool(p,vec3(.029,.091,.095),vec3(.018,.032,.041))
        +.86*pool(p,vec3(-.024,-.024,.078),vec3(.026,.016,.036));
      float islands=smoothstep(.39,.80,grain+.34*livor-.13);
      float stain=clamp((.38*livor+.84*islands)*skinMasks.y,0.,1.);
      vec3 bruise=mix(vec3(.37,.14,.23),vec3(.21,.20,.34),smoothstep(.34,.66,haze));
      skin*=mix(vec3(1.),bruise,stain);
      skin*=1.-.46*stain*smoothstep(.59,.78,spots*.7+flecks*.3);
      diffuseColor.rgb=skin*(.94+.12*pores);
    `);
  };
  const pos=[],uv=[],color=[],masks=[],opened=[],pull=[],answer=[],idx=[];
  // 口裂处上下唇分别建环，中间向内折到口腔。UV 跟着皮肤走。
  const cols=224, rows=172, seam=100,arc=12;
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const a=2*PI*(i/cols-.5), front=cos(a);
    const x0=sin(a)*.086, ax=abs(x0);
    const w=ramp(front,0,.68), u=.5+x0/.132;
    const side=x0>0?1:-1;
    const cut=.795-(side>0?.206:.088)*pow(Math.min(1,ax/(side>0?.057:.051)),2)*w;
    const inside=j>seam&&j<seam+arc;
    const f=T.MathUtils.clamp((j-seam)/arc,0,1);
    const gap=.026*bell(x0,.032)*w;
    const lower=j>seam;
    const q=Math.max(0,(j-seam-arc)/(rows-seam-arc));
    const ty=inside?cut+gap*(2*f-1):lower?T.MathUtils.lerp(cut+gap,1.058,Math.min(1,q/.8)):T.MathUtils.lerp(-.97,cut-gap,j/seam);
    const y=.086-ty*.112;
    const profile=sqrt(Math.max(.00002,1-pow(Math.min(1,abs((y-.074)/.121)),y<.07?2.65:2)));
    // 从颧弓到下颌角略收，颏部再收一段。下唇两侧保留咬肌的转折。
    const chin=ramp(-y,.007,.036);
    const jawline=ramp(.028-y,0,.062);
    const x=x0*profile*(1-.089*bell(y-.014,.029)-.224*jawline+.018*chin);
    // 一侧眼角斜向耳根，另一边上睑下坠。偏斜随着眶骨和颧面一起过渡。
    const orbital=w*bell(ax-.034,.028)*bell(y-.064,.023);
    const canthus=(ax-.031)*.14;
    const eyelid=x0<0 ? .0036 : -.0035;
    const mouth=w*bell(ty-cut,.138)*bell(ax-.047,.019);
    const eyeHeight=y+(canthus+eyelid)*orbital;
    const y1=eyeHeight+side*.0037*mouth;
    const hollow=bell(y-.033,.025)*bell(ax-.055,.019)*w;
    const x1=x+.002*mouth-.0048*hollow-.0023*bell(y-.03,.021)*bell(x0,.013)*w;
    const eye=bell(ax-.034,.021)*bell(y-.064,x0<0?.012:.009);
    const nose=bell(x0,.013)*bell(y-.039,.028)*.007+bell(x0,.013)*bell(y-.025,.009)*.009
      +bell(ax-.011,.006)*bell(y-.024,.005)*.006;
    const lips=bell(ty-cut,.049)*bell(x0,.045);
    const depth=(.097*front+.004)*profile+.013+w*(
      -(x0<0?.016:.0128)*eye+.0024*bell(y-.084,.008)*bell(ax-.033,.027)
      +.0052*bell(y-.042,.018)*bell(ax-.046,.022)+nose
      +.012*bell(y+.006,.028)*bell(x0,.047)+.005*lips+.014*bell(y+.031,.013)*bell(x0,.048)
      -.006*bell(y-.015,.022)*bell(ax-.051,.011)-(side>0?.006:.0008)*hollow);
    const lined=ramp(.059-ax,0,.033)*w;
    const throat=.032*lined*pow(sin(PI*f),.56);
    // 下唇、颌缘、下颌底和颈内各有一圈。颌角靠后，颏尖偏向一侧，两条颌骨向耳下展开。
    const c=Math.max(front,0), sx=sin(a);
    const corner=bell(abs(sx)-.88,.19);
    const ridgeX=.052*sx*(1-.492*c*c)+.002*corner-.005*c;
    const ridgeY=-.011-.026*pow(c,1.74)-.003*corner+.0045*sx;
    const ridgeZ=.012+front*(front>0?.096:.055)-.009*sx*sx*c;
    const turn=ramp(q,.16,.66);
    const under=ramp(q,.437,1);
    const inset=under*(.68+.32*under);
    const plane=ramp(q,.39,.72);
    const jawX=T.MathUtils.lerp(x1,ridgeX,turn);
    const jawY=T.MathUtils.lerp(y1,ridgeY,turn);
    const jawZ=T.MathUtils.lerp(depth-throat+.006*chin,ridgeZ,turn);
    const px=T.MathUtils.lerp(jawX,.014*sx,inset);
    const tendon=bell(abs(jawX)-.018,.008)*bell(q-.734,.17)*c;
    const base=T.MathUtils.lerp(jawY,-.005,inset)-.0062*plane*(1-under)*c-.00095*tendon;
    const z=T.MathUtils.lerp(jawZ,.015*front,inset);
    const hinge=ramp(z+throat,.009,.1);
    const drop=f*.044*T.MathUtils.lerp(lined,hinge,ramp(q,0,.41));
    const edge=(.68+.32*ramp(front,-.1,.76))*(.94-.43*eye)*(.93-.8*ramp(y,.083,.138));
    const slack=(.006*chin*hinge+.004*lined*f)*(1-under);
    pos.push(px,base,z);
    opened.push(px*(1-.046*jawline)-slack,base-drop,z-(.29+.16*chin)*drop);
    // 她左边嘴角先提起来，鼻翼、颊肉跟着收。另一边只在最后轻轻动一下。
    const lip=w*bell(ty-cut,.14)*bell(ax-.043,.022);
    const cheek=w*bell(y-.022,.018)*bell(ax-.034,.02);
    const nostril=w*bell(y-.025,.009)*bell(ax-.013,.006);
    const k=side>0?lip:0;
    pull.push(px+.0045*k,base+.007*k+(side>0?.0026*cheek+.0013*nostril:0),z-.003*k+(side>0?.0021*cheek:0));
    answer.push(px-(side<0?.0023*lip:0),base+(side<0?.002*lip+.0009*cheek:0),z);
    const vy=ty<0?abs(ty)*.062:ty>1?1-(ty-1)*.33:ty;
    // 脸侧 UV 向鬓角内收，耳后不把脸图最外侧的一列像素拖成横线。
    const temple=ramp(ax,.059,.081);
    const sideU=(x0>0?.98:.02)-side*temple*(.071+.016*sin(73*y+3*a));
    uv.push(T.MathUtils.lerp(T.MathUtils.clamp(u,.003,.997),sideU,ramp(ax,.06,.069)),1-vy);
    const tear=bell(x0+.039+.0017*sin(203*y)+.002*cos(y*56),.0012+.002*ramp(y,0,.05))
      *ramp(y,-.002,.012)*(1-ramp(y,.059,.068));
    const bruise=(1-.65*tear)*(1-.49*bell(x0-.043,.019)*bell(y-.052,.029)*w);
    const innerRim=bell(Math.min(abs(j-seam),abs(j-seam-arc)),1.85);
    const rim=ramp(.059-ax,0,.017)*w;
    const inner=inside?rim:.997*rim*innerRim;
    const shadow=(1-.14*plane)*(1-.41*under);
    const shade=(1-.59*ramp(q,.06,.68)*(1-ramp(front,.12,.89)))*(1-.29*ramp(q,.3,.71))
      *(1-.91*rim*innerRim)*(inside ? 1-.94*rim : 1);
    const dark=edge*bruise*(1-inner)*shadow;
    const plain=Math.max(ramp(q,.23,.54),1-ramp(front,.07,.69));
    masks.push(plain,(1-inner)*(1-eye)*ramp(front,-.43,.35),shade);
    const crust=(1-ramp(abs(ty-cut),.025,.15))*w;
    color.push(dark*(1+.26*crust),dark*(1-.51*crust),dark*(1-.61*crust));
    if(i<cols&&j<rows){
      const k=j*(cols+1)+i,l=k+cols+1;
      idx.push(k,l,k+1,l,l+1,k+1);
    }
  }
  const g=new T.BufferGeometry();
  for(const [k,v,n] of [['position',pos,3],['uv',uv,2],['color',color,3],['masks',masks,3]])g.setAttribute(k,new T.Float32BufferAttribute(v,n));
  g.setIndex(idx);g.computeVertexNormals();
  g.morphAttributes.position=[opened,pull,answer].map(a=>new T.Float32BufferAttribute(a,3));
  // 颏下和口角的受光面跟着开合变化。
  g.morphAttributes.normal=g.morphAttributes.position.map(position=>{
    const shape=new T.BufferGeometry();
    shape.setIndex(g.index);
    shape.setAttribute('position',position);
    shape.computeVertexNormals();
    return shape.attributes.normal;
  });
  const face=new T.Mesh(g,mat);face.name='split-face';root.add(face);
  const eyes=[-1,1].map(side=>{
    const orb=eye(root,side);
    orb.position.set(side*.033,.064+(side>0?-.0035:.0036),side>0?.0871:.087);
    orb.scale.setScalar(side>0?.81:.898);
    return orb;
  });
  const target=new T.Vector3();
  const jaw=new T.Group();root.add(jaw);
  // 牙颈发黑。两侧牙齿向颊面转，前牙有轻微高低差。
  for(const upper of [true,false])for(let k=-5;k<=5;k++){
    if(!upper&&(k===3||k===-4) || upper&&k<=-4) continue;
    const seed=sin(k*139.4+(upper?4:0)), x=k*.005, amt=abs(x)/.025;
    const tooth=new T.SphereGeometry(1,10,9),p=tooth.attributes.position, tint=[];
    for(let i=0;i<p.count;i++){
      const y=p.getY(i), c=.026+.51*ramp(upper?-y:y,-.18,.82);
      tint.push(c,c*.84,c*.64);
      const tip=upper?-y:y;
      const width=1-.15*tip+.10*seed*tip;
      p.setXYZ(i,p.getX(i)*width,Math.sign(y)*pow(abs(y),.53)+.09*seed*p.getX(i),p.getZ(i));
    }
    tooth.setAttribute('color',new T.Float32BufferAttribute(tint,3));
    const t=new T.Mesh(tooth,new T.MeshStandardMaterial({vertexColors:true,roughness:.49,color:0x8e8070}));
    t.position.set(upper?x:x*.84,(upper?-.001:-.009)+amt*amt*.003+seed*.0011,(upper?.106:.103)-.017*amt*amt-.001*abs(seed));
    t.scale.set(.00264,.0046+.0015*seed,.0019);
    t.rotation.set(.32*seed,x*18,.27*seed);
    (upper?root:jaw).add(t);
  }
  return (p)=>{
    const a=T.MathUtils.clamp(p.S.jaw+.046*sin(47*p.now)*p.S.whisper,0,1);
    face.morphTargetInfluences[0]=a;
    const grin=p.S.id==='stare_head_lift'?p.S.gaze:p.chase?1:.31+.27*sin(p.now*1.23)+.08*sin(p.now*4.1);
    face.morphTargetInfluences[1]=.19+.81*ramp(grin,.53,.66);
    face.morphTargetInfluences[2]=ramp(grin,.62,.76);
    jaw.position.set(-a*.0045,-a*.039,-a*.014);
    // 眼珠先跟上来。右眼迟半拍才和左眼看向同一点。
    target.copy(p.eye);
    p.b.ch.modelPivot.localToWorld(target);
    root.worldToLocal(target);
    for(let i=0;i<2;i++){
      const ball=eyes[i];
      const follow=ramp(Math.max(p.S.gaze,p.S.jaw*1.25,abs(p.S.eye)),.41+i*.17,.5+i*.17);
      const lag=p.still&&!p.m.whisper&&!p.chase?1-follow:0;
      const dx=target.x-ball.position.x,dz=target.z-ball.position.z;
      const x=T.MathUtils.clamp(Math.atan2(dx,dz),-.48,.48);
      const y=T.MathUtils.clamp(Math.atan2(target.y-ball.position.y,Math.hypot(dx,dz)),-.37,.37);
      ball.rotation.set(-y-lag*(i?.26:.06), x+(i?-.16:.08)*lag,0,'YXZ');
    }
  };
}
