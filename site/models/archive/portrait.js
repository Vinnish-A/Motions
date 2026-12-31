// 868 inserts. Share the VRM's bind-space features and maps, never its live
// skeleton, morph weights or materials. The two shots have separate lighting.
import * as T from 'three';
import { noise } from '../pursuer/wardrobe.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const surface = `
  varying vec3 rest;
  varying vec3 viewNormal;
  uniform float role, light, live;
  uniform sampler2D albedo;
  varying vec2 tex;
  ${noise}
  void main(){
    vec3 p=rest*1000.;
    vec2 q=vec2(abs(p.x)-41.5,p.y-1443.);
    vec3 n=normalize(viewNormal);
    float cheek=max(0.,dot(n,normalize(vec3(-.92,.25,.25))));
    float edge=1.-abs(n.z);
    float socket=stain((q-vec2(1.,2.))/vec2(35.,24.));
    float lip=stain((p.xy-vec2(0.,1386.))/vec2(28.,10.));
    float under=stain((q+vec2(0.,18.))/vec2(26.,14.));
    float hide=smoothstep(-67.,21.,p.x);
    float blotch=n3(p*.065)+.35*n3(p*.287);
    float fleck=n3(p*2.);
    float v=light*(.24+.95*cheek+.35*edge);
    vec3 c;
    if(role<.5){ // Face
      c=vec3(.43,.49,.52);
      c*=1.-vec3(.915,.97,.984)*min(1.,socket+under*.52);
      c*=1.-vec3(.62,.88,.88)*lip;
      c*=.43+.56*blotch+.15*fleck;
      c*=mix(.3+.65*(1.-hide),.75+.4*hide,live);
      c*=mix(.27,.94,smoothstep(1355.,1428.,p.y));
      c*=v;
      c*=1.-.86*smoothstep(-55.,65.,p.x)*mix(1.,.53,live);
    } else if(role<1.5){ // Eye whites
      float vein=1.-smoothstep(0.,.067,abs(n3(p*.18+vec3(fleck*.05))-.52));
      float corner=smoothstep(.46,1.,length(q/vec2(23.,17.)));
      c=mix(vec3(.44,.50,.49),vec3(.34,.31,.282),live);
      c*=1.-vec3(.48,.79,.79)*min(1.,.75*corner+.58*corner*vein);
      float brow=smoothstep(-7.,14.,q.y);
      c*=light*mix(.36,.67-.29*brow,live)*(.68+.19*blotch);
    } else if(role<2.5){ // Project the iris striations in local space so they do not swim.
      vec2 a=q/vec2(11.5,13.25);
      float r=length(a);
      float fibres=n3(vec3(normalize(a+vec2(.001))*47.,r*5.));
      float g=stain((a-vec2(-.29,.27))/vec2(.085,.14));
      float pupil=smoothstep(.32,.38,r+fibres*.035);
      c=vec3(.18,.155,.135)*(.29+.7*fibres)*pupil*(1.-smoothstep(.65,1.,r));
      c=light*(c*mix(1.,.48,live)+vec3(.003)+g*vec3(.035,.04,.045));
    } else if(role<3.5){ // hair
      vec4 map=texture2D(albedo,tex);
      if(map.a < .45)discard;
      c=mix(vec3(.003,.004,.006), map.rgb*vec3(.23,.19,.18),live)*v;
    } else if(role<4.5){ // pin
      c=vec3(.4,.43,.55)*v;
    } else {
      c=vec3(.009,.006,.008)*v;
    }
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }
`;

function part(source, role, live, light) {
  // The portrait only needs the expression at this instant. Combine the
  // original morph deltas before upload, avoiding an extra VRM and mixer.
  const src=source.geometry;
  const geo=new T.BufferGeometry();
  geo.setIndex(src.index.clone());
  const p=src.attributes.position.clone();
  const morphs=source.morphTargetDictionary;
  const expression=live ? { EYE_Surprised:.78, BRW_Angry:.34, MTH_A:.63 } : { EYE_Surprised:.54 };
  for(const [name,amount] of Object.entries(expression)){
    const delta=src.morphAttributes.position?.[morphs?.['Face_Blendshape.Fcl_'+name]];
    if(!delta) continue;
    for(let i=0;i<p.count;i++){
      p.setXYZ(i,p.getX(i)+amount*delta.getX(i),p.getY(i)+amount*delta.getY(i),p.getZ(i)+amount*delta.getZ(i));
    }
  }
  geo.setAttribute('position',p);
  geo.setAttribute('uv',src.attributes.uv.clone());
  geo.computeVertexNormals();
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:{ role:{value:role}, live:{value:+live}, light, albedo:{value:source.material.map} },
    vertexShader:`
      varying vec3 rest;
      varying vec3 viewNormal;
      varying vec2 tex;
      uniform float role, live;
      void main(){
        vec3 a=position;
        if(role==2.){
          a.xy=mix(vec2(sign(a.x)*.04151,1.4428),a.xy,mix(.75,.84,live));
          a.z+=.001;
        }
        rest=position; tex=uv;
        viewNormal=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(a,1.);
      }
    `,
    fragmentShader:surface
  });
  return new T.Mesh(geo,mat);
}

function wisps(live) {
  // Narrow strips curve down from the hairline and hide the far side of
  // the archive figure's face. No projected face card or opacity animation.
  const locks=[];
  const random=(i)=>(Math.sin(i*173.73)*695.31%1+1)%1;
  for(let i=1;i<=62;i++) {
    const side=i%4===0 ? -1:1;
    const t=random(i), x=side*(.002+t*.088);
    const arc=live ? .018 : .006;
    const arcX=side*arc*random(i+20);
    const z=.125-.035*t*t;
    const length=.12+.23*random(62+i);
    const curve=new T.CatmullRomCurve3([
      new T.Vector3(.72*x,.12,.078),
      new T.Vector3(x,.036,z),
      new T.Vector3(x+arcX,-.058,z-.012),
      new T.Vector3(x+arcX+.009,-length,z-.042)
    ]);
    const radius=(.00024+.0015*random(i+80)**3)*(side>0&&!live?2.1:.65);
    locks.push(new T.TubeGeometry(curve,12,radius,4));
  }
  return new T.Mesh(mergeGeometries(locks),new T.MeshBasicMaterial({color:live?0x180e10:0x07090c}));
}

const roles={
  Face_00_SKIN:0, EyeWhite_00_EYE:1, EyeIris_00_EYE:2,
  Hair_00_HAIR:3, HairBack_00_HAIR:3, HairPin_00_ACC:4,
  FaceBrow_00_FACE:5, FaceEyeline_00_FACE:5, FaceMouth_00_FACE:5
};
export function portrait(rig,live=false) {
  const root=new T.Group(), head=new T.Group(), light={value:1};
  head.name='archive-head';
  const mask=new T.Group();
  mask.position.y=-1.443;
  head.add(mask);
  rig.vrm.scene.traverse(o=>{
    if(!o.isMesh || o.userData.wwFillCopy) return;
    for(const m of [].concat(o.material)){
      const role=roles[m.name];
      if(role===undefined || (!live && role===4))continue;
      mask.add(part({geometry:o.geometry,material:m,morphTargetDictionary:o.morphTargetDictionary},role,live,light));
    }
  });
  head.add(wisps(live));
  const shoulders=new T.Group();
  const fabric=new T.MeshBasicMaterial({color:live?0x181720:0x0c0e13});
  for(const [x,y,z,w,h,d] of [
    [0,-.128,-.034,.054,.084,.06],[0,-.235,-.036,.204,.108,.1],
    [0,-.47,-.065,.163,.32,.111],
    [-.169,-.409,-.069,.056,.226,.066],[.169,-.409,-.069,.056,.226,.066]
  ]) {
    const volume=new T.Mesh(new T.SphereGeometry(1,24,15),fabric);
    volume.scale.set(w,h,d); volume.position.set(x,y,z); shoulders.add(volume);
  }
  root.add(shoulders,head);
  return {root,head,shoulders,light,dispose(){
    root.removeFromParent();
    root.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
  }};
}
