// 两米水草缸。水波、鱼和气泡都从直播时刻取样，镜头切换只改观察点。
import {makeRng} from '../../stage/rig.js';

export const vacant=true;

export async function setup({THREE:T,scene,camera,renderer}) {
  const random=makeRng(6153), R=random.range;
  const {sin,cos,PI}=Math, TAU=2*PI;
  const v=(...p)=>new T.Vector3(...p);
  const color=n=>new T.Color(n);
  const mat=(n,opts)=>new T.MeshStandardMaterial({color:n,...opts});
  const plain=(n,opts)=>new T.MeshBasicMaterial({color:n,...opts});
  function place(o,x=0,y=0,z=0){
    o.position.set(x,y,z);
    scene.add(o);
    return o;
  }
  const mesh=(geo,m,...p)=>place(new T.Mesh(geo,m),...p);
  const box=(m,w,h,d,...p)=>mesh(new T.BoxGeometry(w,h,d),m,...p);
  const time={value:0},night={value:0};
  // 缸外木柜、金属压条、支架和高显色灯管。
  const wood=await new T.TextureLoader().loadAsync('/img/games/pbr/wood_table_worn_diff.jpg');
  wood.colorSpace=T.SRGBColorSpace;
  const timber=mat(0xa3794c,{map:wood});
  const frame=mat(0x1a2626,{metalness:.43,roughness:.36});
  const edge=mat(0x779793,{metalness:.55,roughness:.36});
  const seal=plain(0x081c20), lamp=plain(0xeaffff);
  scene.background=color(0x343737);
  box(mat(0x705945),6,4,.05,0,.5,-.93);
  box(timber,2.48,.65,1.16,0,-.352,0);
  box(timber,2.55,.05,1.22,0,-.026,0);
  box(frame,2.08,.086,.982,0,.038,0);
  box(frame,2.08,.04,.982,0,1.05,0);
  box(edge,2.071,.005,.99,0,.078,0);
  box(edge,2.071,.004,.99,0,1.031,0);
  for(const s of [-1,1]){
    box(frame,.014,1,.982,s*1.026,.553,0);
    box(edge,.005,1,.006,s*1.018,.553,.486);
    box(seal,.014,1,.014,s*1.009,.553,.476);
    box(frame,.025,.17,.36,s*.86,1.07,-.13);
    box(timber,.13,3,.12,s*1.38,.5,-.84);
  }
  box(lamp,1.82,.02,.113,0,1.012,.01);
  box(frame,1.85,.04,.154,0,1.04,.01);
  const sun=place(new T.DirectionalLight(0xffdea3,2),-1.3,2,.46);
  const day=color(0xffe5bc),dusk=color(0xffb7ac),blue=color(0x6895db);
  const fill=place(new T.HemisphereLight(0xc3efeb,0x355352,.97));
  const lampLight=place(new T.PointLight(0xc1f9ff,1.06,2.3,1.65),.07,1.21,.05);
  const amber=place(new T.PointLight(0xffc579,.32,1.8,2),-.86,.73,.32);
  // 湖蓝背板、水面反光和光柱。距离越远，穿过水体的蓝绿色越深。
  const ripple=`
    float light(vec2 p,float t){
      p += .39*vec2(sin(2.*p.y+t*.74),cos(1.73*p.x+t*.51));
      float w=sin(p.x*1.82+t)+cos(p.y*1.48+t*1.6)+.44*sin(p.x*2.14+p.y*1.7-t);
      return .2+pow(max(0.,1.-abs(w)*.68),4.);
    }`;
  const sheet=(w,h,x,y,z,frag,alpha=false)=>mesh(new T.PlaneGeometry(w,h),new T.ShaderMaterial({
    uniforms:{t:time,n:night},transparent:alpha,depthWrite:!alpha,side:T.DoubleSide,
    vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float t,n; varying vec2 p;${ripple}
      void main(){${frag}
      #include <colorspace_fragment>
      }`
  }),x,y,z);
  sheet(2.15,1.1,0,.53,-.477,`
    vec3 low=mix(vec3(.004,.032,.027),vec3(.001,.006,.014),n);
    vec3 high=mix(vec3(.17,.54,.42),vec3(.014,.14,.24),n);
    float h=p.y*(.87-.51*abs(p.x-.5));
    float a=1.+.08*sin(p.x*65.+p.y*5.+sin(t*.59+p.x*24.));
    gl_FragColor=vec4(mix(low,high,h*h*a),1.);`);
  sheet(2.04,.94,0,.986,0,`
    float q=light(p*vec2(26.,13.),t);
    gl_FragColor=vec4(vec3(.34,.82,.78),.17+.47*q);`,true).rotation.x=PI/2;
  sheet(2.02,.908,0,.532,.466,`
    float x=p.x-.104*(1.-p.y);
    float r=light(vec2(x*25.,p.y*.51),t);
    float beam=pow(max(0.,sin(48.*x+t*.18+sin(x*27.+t*.81))),3.);
    float rim=smoothstep(.45,.51,abs(p.x-.5));
    gl_FragColor=vec4(mix(vec3(.49,.89,.76),vec3(.18,.58,.81),n),
      (.044*beam+.08*r)*p.y*p.y+.034*rim+.013);`,true).renderOrder=3;
  box(plain(0xd8ffff,{transparent:true,opacity:.52,depthWrite:false}),2,.002,.002,0,.987,.467);
  // 坡地、河砂和火山石，山脊留出中央一条亮色的砂径。
  function floor(x,z){
    const u=x-.18*sin(5*z);
    return .104+.095*(1-Math.exp(-u*u*9))+.056*(.45-z)+.013*sin(x*13+z*5);
  }
  const base=new T.PlaneGeometry(2.034,.96,116,62);
  base.rotateX(-PI/2);
  const pos=base.attributes.position, sand=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),y=floor(x,z);
    pos.setY(i,y+R(-.006,.006));
    const f=color(0xdcb77e).lerp(color(0x273c2e),T.MathUtils.smoothstep(y,.13,.21));
    sand.push(...f.multiplyScalar(R(.57,1.08)).toArray());
  }
  base.setAttribute('color',new T.Float32BufferAttribute(sand,3));
  base.computeVertexNormals();
  mesh(base,mat(0xffffff,{vertexColors:true}));
  const bank=[],front=[],tone=[];
  for(let i=0;i<=116;i++){
    const x=(i/116-.5)*2.028;
    bank.push(x,.067,.476,x,floor(x,.477)+.008,.476);
    tone.push(.018,.014,.007,.112,.077,.048);
    if(i){const k=2*i;front.push(k-2,k,k+1,k-2,k+1,k-1);}
  }
  const soil=new T.BufferGeometry();
  soil.setAttribute('position',new T.Float32BufferAttribute(bank,3));
  soil.setAttribute('color',new T.Float32BufferAttribute(tone,3));
  soil.setIndex(front);soil.computeVertexNormals();
  mesh(soil,mat(0xffffff,{vertexColors:true}));
  const matrix=new T.Matrix4(),aux=new T.Object3D();
  const gravel=place(new T.InstancedMesh(new T.IcosahedronGeometry(1,0),mat(0xffffff),4150));
  for(let i=0;i<gravel.count;i++){
    const x=R(-1,1),z=R(-.455,.457),y=floor(x,z),r=R(.004,.018);
    aux.position.set(x,y,z);aux.rotation.set(random(),random()*PI,random()*.4);
    aux.scale.set(r,r*.56,r*.81);aux.updateMatrix();
    gravel.setMatrixAt(i,aux.matrix);
    gravel.setColorAt(i,color(y<.169?0xe4c38a:0x564b35).multiplyScalar(R(.27,1.18)));
  }
  // 水波焦散只照到沙床和岩石朝上的部分，背阴处和缸外柜体不受影响。
  const stone=mat(0xffffff,{vertexColors:true,flatShading:true});
  stone.onBeforeCompile=shader=>{
    shader.uniforms.t=time;
    shader.vertexShader='varying vec3 terrain;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nterrain=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='uniform float t; varying vec3 terrain;\n'+ripple+'\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight*=.89+.56*light(terrain.xz*14.+terrain.y*3.,t)*max(0.,normal.y);
      #include <opaque_fragment>`);
  };
  for(let j=0;j<38;j++){
    const side=j%2?1:-1,x=side*R(.26,.91),z=R(-.4,.28);
    const r=j<7?R(.125,.196):R(.035,.10);
    const geo=new T.IcosahedronGeometry(1,2),p=geo.attributes.position,cols=[];
    for(let i=0;i<p.count;i++){
      const a=p.getX(i),b=p.getY(i),d=p.getZ(i);
      const n=.096*sin(8*a+5*b)*sin(14*d)+.06*cos(12*a-10*d);
      p.setXYZ(i,a*(1+n),b*(1+n),d*(1+n));
      const f=color(0x405351).lerp(color(0x73923b),Math.max(0,b+n*3));
      cols.push(...f.multiplyScalar(R(.51,1.11)).toArray());
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(cols,3));
    const rock=mesh(geo,stone,x,floor(x,z)-.01,z);
    rock.rotation.set(.11,random(),side*.43);
    rock.scale.set(r,r*R(1.22,1.98),r*.79);
  }
  // 曲折沉木的分叉与枝尖各自收细。
  function woodLimb(points,r){
    const curve=new T.CatmullRomCurve3(points.map(a=>v(...a)));
    const geo=new T.TubeGeometry(curve,32,r,9),p=geo.attributes.position;
    for(let i=0;i<=32;i++){
      const center=curve.getPointAt(i/32);
      for(let a=0;a<=9;a++){
        const k=i*10+a;
        const q=v().fromBufferAttribute(p,k).sub(center).multiplyScalar((1-.94*i/32)*(1+.12*sin(a*TAU/9*4+i*.22))).add(center);
        p.setXYZ(k,q.x,q.y,q.z);
      }
    }
    geo.computeVertexNormals();
    mesh(geo,mat(0x59361b));
  }
  woodLimb([[-.83,.16,-.11],[-.60,.46,-.14],[-.44,.57,-.24],[-.36,.72,-.27],[-.12,.8,-.24]],.069);
  woodLimb([[-.60,.44,-.14],[-.36,.43,-.18],[-.23,.55,-.16],[-.073,.58,-.21]],.037);
  woodLimb([[-.5,.5,-.21],[-.53,.69,-.27],[-.45,.87,-.3]],.023);
  woodLimb([[.84,.17,-.11],[.62,.37,-.13],[.3,.42,-.21],[.11,.59,-.25]],.042);
  woodLimb([[.46,.39,-.17],[.38,.54,-.17],[.4,.66,-.19]],.021);
  // 一株多叶，叶脉折出两面受光；根部钉在底砂，细叶越靠上摆幅越大。
  const positions=[],colors=[],weight=[],indices=[];
  for(let i=0;i<326;i++){
    const z=R(-.415,.388),side=random()<.5?-1:1;
    const x=side*R(z<-.27?.12:.26,.92);
    const tall=z<-.14||Math.abs(x)>.86&&z<.05;
    const h=tall?R(.29,.77):R(.055,.2)*(.98-z);
    const tint=color(random.pick([0x5d9634,0x9ebd4e,0x247954,0x437e3f,0x93ab35,0x249966,0x802e1d]));
    for(let j=0;j<7;j++){
      const b=positions.length/3,theta=random()*TAU,lean=R(.12,.78),w=R(.006,.026);
      const len=h*R(.5,1.0),curve=R(-.66,.66),depth=Math.max(.23,1-z*.42);
      for(let m=0;m<=9;m++){
        const u=m/9,rad=w*Math.pow(Math.max(0,sin(PI*u)),.65);
        const dx=lean*len*u*u+.03*sin(4*u)*u;
        for(const k of [-1,0,1]){
          positions.push(T.MathUtils.clamp(x+cos(theta)*dx+sin(theta)*k*rad,-.95,.95),
            floor(x,z)-.022+len*u*(1-lean*.23*u),
            T.MathUtils.clamp(z+sin(theta)*dx+cos(theta)*k*rad+.26*len*curve*u*u+(k===0?.18*rad:0),-.454,.446));
          colors.push(...tint.clone().multiplyScalar((.13+.75*u)*depth*(k===0?1.21:.97)).toArray());
          weight.push(u*u*len);
          if(m&&k<1){const a=b+m*3+k+1;indices.push(a-3,a-2,a,a,a-2,a+1);}
        }
      }
    }
  }
  const plantMesh=new T.BufferGeometry();
  for(const [name,data,size] of [['position',positions,3],['color',colors,3],['weight',weight,1]])
    plantMesh.setAttribute(name,new T.Float32BufferAttribute(data,size));
  plantMesh.setIndex(indices);plantMesh.computeVertexNormals();
  const leaves=mat(0xffffff,{vertexColors:true,side:T.DoubleSide,roughness:.63});
  leaves.onBeforeCompile=shader=>{
    shader.uniforms.t=time;
    shader.vertexShader='attribute float weight; uniform float t;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      transformed.x+=weight*.056*sin(position.z*8.+position.x*4.+t*1.35);`);
  };
  mesh(plantMesh,leaves);
  // 主鱼和灯鱼都有椭圆横截面、收束的尾柄、分叉尾鳍和成对胸鳍。
  // 鱼体朝局部 X 轴，游动时摆动沿脊柱从鳃后传到尾尖。
  function fish(koi){
    const points=[],cols=[],faces=[];
    const pearl=color(0xfff7da),flame=color(0xff5816),ink=color(0x152838);
    const cyan=color(0x00f4fc),red=color(0xff153b),fin=color(koi?0xffcb73:0x5eafb9);
    const add=(x,y,z,c)=>{points.push(x,y,z);cols.push(...c.toArray());};
    const tri=(a,b,c)=>faces.push(a,b,c);
    const n=koi?132:48,m=koi?56:24,H=koi?.129:.113;
    for(let i=0;i<=n;i++){
      const u=i/n,x=.47-.77*u;
      const a=Math.pow(sin(PI*u),.66)*(1.36-.93*u)+.20*u;
      for(let j=0;j<m;j++){
        const angle=TAU*j/m,side=sin(angle);
        const y=cos(angle)*a*H+.018*sin(PI*u),z=side*a*(koi?.095:.061);
        let c;
        if(koi){
          const patch=sin(14*x+4*side)+.58*sin(19*x+angle*3)+.38*sin(51*x+4*angle)+y*6;
          c=pearl.clone().lerp(flame,T.MathUtils.smoothstep(patch,.25,.47));
          if(y>.03)c.lerp(ink,T.MathUtils.smoothstep(-patch,.81,1.16));
        }else c=y>.055?ink:y>-.003?cyan:x<.012?red:pearl;
        const glint=cos(141*x+2.4*sin(10*angle))*.068;
        add(x,y,z,c.clone().multiplyScalar(.82+glint+.19*cos(angle)));
        if(i){
          const b=i*m+j,k=i*m+(j+1)%m;
          tri(b-m,b,k);tri(b-m,k,k-m);
        }
      }
    }
    function fan(root,tip,edge,c){
      const a=points.length/3;
      add(...root,c);
      for(let j=0;j<=16;j++){
        const f=j/16;
        const q=v(...tip).lerp(v(...edge),f);
        q.x+=sin(f*PI)*.042;
        add(q.x,q.y,q.z,c.clone().multiplyScalar(j%2?.77:1.25));
        if(j)tri(a,a+j,a+j+1);
      }
    }
    fan([.14,.081,0],[-.15,.19,0],[-.19,.054,0],fin);
    fan([-.012,-.05,0],[-.14,-.14,0],[-.21,-.034,0],fin);
    for(const side of [-1,1]){
      fan([-.235,.002,0],[-.53,.156*side,0],[-.422,0,0],koi?flame:fin);
      fan([.206,-.008,.059*side],[.022,-.11,.128*side],[-.007,-.033,.086*side],fin);
      for(const [r,z,c] of [[.037,.080,0xffd368],[.028,.082,0x050909],[.008,.084,0xffffff]]){
        const x=.332+(r<.01?.008:0),y=.024+(r<.01?.01:0),k=points.length/3;
        const dz=(z-(koi?0:.029))*side;
        add(x,y,dz,color(c));
        for(let j=0;j<=14;j++){
          const t=TAU*j/14;
          add(x+cos(t)*r,y+sin(t)*r,dz-.5*r*cos(t)*side,color(c));
          if(j)tri(k,k+j,k+j+1);
        }
      }
    }
    const body=new T.BufferGeometry();
    body.setAttribute('position',new T.Float32BufferAttribute(points,3));
    body.setAttribute('color',new T.Float32BufferAttribute(cols,3));
    body.setIndex(faces);
    body.computeVertexNormals();
    const material=mat(0xffffff,{vertexColors:true,side:T.DoubleSide,roughness:.38});
    material.onBeforeCompile=shader=>{
      shader.uniforms.t=time;
      shader.vertexShader='uniform float t;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        vec3 transformed=position;
        float k=smoothstep(-.18,.58,-position.x);
        transformed.z+=.105*k*sin(t*${koi?'6.1':'12.4'}+position.x*7.+modelMatrix[3].x*3.);
      `);
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight+=vColor.rgb*.21;
        #include <opaque_fragment>`);
    };
    return ()=>mesh(body,material);
  }
  const makeKoi=fish(true),makeNeon=fish(false);
  const main=makeKoi();
  main.scale.setScalar(.37);
  const school=Array.from({length:24},(_,i)=>{
    const o=makeNeon();
    o.scale.setScalar(R(.072,.117));
    return {o,phase:i%3*2.08+R(-.34,.34),height:R(-.088,.088),z:R(-.068,.068),r:R(.49,.76)};
  });
  function swim(o,u,r,y,z){
    o.position.set(r*sin(u),y,z+.111*cos(u));
    o.rotation.y=Math.atan2(.29*sin(u),r*cos(u));
    o.rotation.z=.064*cos(2*u);
  }
  // 气泡在两组细化器上方长大，边缘反射灯管；悬浮微粒随水流缓慢横移。
  const bubbles=place(new T.InstancedMesh(new T.SphereGeometry(1,12,10),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec3 norm;
      void main(){norm=normalMatrix*normal;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 norm;
      void main(){
        vec3 d=normalize(norm);
        float q=pow(1.-abs(d.z),1.4)+.77*smoothstep(.91,.99,dot(d,normalize(vec3(-1.,1.,.43))));
        gl_FragColor=vec4(.79,.98,1.,q);
      }`
  }),132));
  const drops=Array.from({length:bubbles.count},(_,i)=>({
    x:(i%3?.72:-.69)+R(-.024,.024),z:R(.02,.089),
    r:R(.0024,.010),rate:R(.18,.29),phase:random()
  }));
  const dust=new T.BufferGeometry();
  dust.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:480},()=>[R(-.93,.93),R(.15,.98),R(-.45,.41)]).flat(),3));
  const drift=place(new T.Points(dust,new T.PointsMaterial({color:0xfffbd3,size:.0048,transparent:true,opacity:.32,depthWrite:false})));
  function update(t){
    time.value=t;
    const u=t*.287-.11;
    swim(main,u,.686,.641+.078*sin(2*u+.9)+.015*sin(t*1.6),.194);
    for(const {o,r,height,z,phase} of school){
      const a=t*.48+phase+height*.77;
      swim(o,a,r,.637+.147*sin(a+1.3)+height+.013*sin(4*t+13*phase),.033+z);
    }
    drift.position.set(.06*sin(.22*t),.005*sin(.83*t),.012*cos(.59*t));
    drops.forEach(({x,z,r,phase,rate},i)=>{
      const f=(t*rate+phase)%1;
      const s=r*(.57+.43*f);
      matrix.makeScale(s,s*.93,s).setPosition(x+.026*sin(9*f+z*12)+f*.036*sin(3*t+i),.168+.806*f,z+.013*cos(12*f));
      bubbles.setMatrixAt(i,matrix);
    });
    bubbles.instanceMatrix.needsUpdate=true;
  }
  let close=false;
  return {
    shots:['全缸','近景'],
    setShot(index){close=index===1;},
    weather({dark,rain}){
      night.value=dark;
      if(dark<.5)sun.color.copy(day).lerp(dusk,2*dark);
      else sun.color.copy(dusk).lerp(blue,2*dark-1);
      sun.intensity=(2.15-1.75*dark)*(1-.17*rain);
      fill.color.copy(day).lerp(blue,dark);
      fill.intensity=1.19-.58*dark;
      lampLight.color.setHex(0xd1ffff).lerp(blue,.68*dark);
      lampLight.intensity=.69+.39*dark;
      amber.intensity=.26-.20*dark;
    },
    render(t){
      update(t);
      if(close){
        camera.position.set(main.position.x*.59,.65,1.63);
        camera.lookAt(main.position.x*.93,.60+.035*sin(.574*t+.68),.18);
        camera.fov=24;
      }else{
        camera.position.set(0,.632,2.91);
        camera.lookAt(0,.54,0);
        camera.fov=28;
      }
      camera.aspect=16/9;
      camera.updateProjectionMatrix();
      renderer.render(scene,camera);
    },
  };
}
