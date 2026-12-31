// Death room only. Skin a shrunken, immobile face and wasting limbs to the
// live joints. All positions here are millimetres in momo-aloof's bind pose.
import * as T from 'three';
import {mattedHair,scalpPaint,hairPaint} from './hair.js';
import {graftElbow,elbowDamage} from '../pursuer/elbow.js';
import {irisPigment} from '../pursuer/iris.js';
import {makeRng} from '../../stage/rig.js';

const gauss=(u,v)=>Math.exp(-u*u-v*v);
const ramp=T.MathUtils.smoothstep;

function sculpt(src,part) {
  const original=src.geometry;
  if(part==='hair')return mattedHair(original);
  const g=new T.BufferGeometry();
  g.index=original.index;
  g.groups=original.groups.map(group=>({...group}));
  for(const [name,attr] of Object.entries(original.attributes))g.setAttribute(name,attr);
  if(!['face','eye','iris','mouth','body','shirt'].includes(part))return g;
  const p=g.attributes.position.clone(),n=g.attributes.normal.clone();
  g.setAttribute('position',p);g.setAttribute('normal',n);
  const expression=key=>original.morphAttributes.position[src.morphTargetDictionary['Face_Blendshape.Fcl_'+key]];
  const facial=part==='face'||part==='eye'||part==='iris'||part==='mouth';
  const lids=facial&&expression('EYE_Close'),jaw=facial&&expression('MTH_A');
  const lips=facial&&expression('MTH_I');
  const v=new T.Vector3(),d=new T.Vector3();
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);
    if(facial){
      // Same damaged side as the tower figure. Bake eyelids into the surface
      // so neither a blink nor the live performer's gaze can animate them.
      const left=ramp(v.x,-.026,.026);
      v.addScaledVector(d.fromBufferAttribute(lids,i),.57-.21*left);
      if(part==='iris'){
        // Relaxed focus. No tracking, even while a wand crosses the frame.
        v.x+=.0017-.0024*left;
        v.y-=.0035-.0017*left;
      }
      v.addScaledVector(d.fromBufferAttribute(jaw,i),.16+.22*(1-left));
      v.addScaledVector(d.fromBufferAttribute(lips,i),.57);
    }
    v.multiplyScalar(1000);
    const {x,y,z}=v,a=Math.abs(x);
    if(facial&&z>0){
      const front=ramp(z,5,40), side=1-.36*ramp(x,-20,20);
      const cheek=gauss((a-58)/22,(y-1401-.26*(a-57))/17);
      const ridge=gauss((a-60)/22,(y-1420-.19*(a-58))/8);
      const chin=gauss((a-26)/31,(y-1376)/18);
      const socket=gauss((a-41)/27,(y-1440-.11*(a-42))/16);
      const arch=gauss((a-41)/29,(y-1461)/10);
      const split=gauss((x+36)/15,(y-1389+.3*(x+36))/7);
      const sunken=gauss((x+51)/15,(y-1402+.37*(x+51))/10);
      const temple=gauss((x-74)/16,(y-1456)/27);
      const lip=gauss((x+9)/24,(y-1385)/10);
      v.x+=Math.sign(x)*front*(-13*cheek*side-3*chin+2.5*ridge-4*temple-3*sunken);
      v.y+=front*(-9*chin+2.6*ridge-5*gauss(x/24,(y-1364)/17)-5*split-3*lip);
      v.y+=lip*(.18*x+1.35*Math.sin(.33*x)+.7*Math.cos(.47*x));
      v.z+=front*(-16*cheek*side+4*ridge-12*socket+3.2*arch-4*lip-9*split-5*sunken-3*temple-4*gauss(x/11,(y-1403)/11));
    }else if(part==='body'&&a>298){
      // Collapse soft tissue between the elbow and wrist. Preserve the
      // radius at both joints and all finger pads that contact the pen.
      const forearm=(x>0?ramp(a,370,426):ramp(a,314,372))*(1-ramp(a,456,518));
      const cord=Math.cos((z+26)*.27+Math.sin(x*.032));
      const dry=forearm*((x>0?.32:.21)+.05*cord);
      v.y-=(y-1274)*dry;
      v.z-=(z+25)*dry;
      const back=ramp(n.getY(i),.15,.92)*ramp(a,510,585)*(1-ramp(a,607,626));
      v.y-=back*(2.4-1.9*Math.cos(z*.338+Math.sin(x*.038)*.33));
    }else if(part==='shirt'){
      const front=ramp(z,5,52)*(1-ramp(a,84,154));
      v.z+=front*(3.2*Math.sin(.137*x+.04*y)-10*gauss((x+29)/49,(y-1195)/74));
      v.y-=front*gauss((x-22)/47,(y-1280)/58)*8;
      // Cloth sags from the clavicles. The creases at the two armpits
      // have different heights and terminate at the side seam.
      const hollow=gauss((x+72)/54,(y-1220)/63);
      const tension=gauss((a-99)/58,(y-1172)/92);
      const crease=.121*(y+.58*a)+.87*Math.sin(x*.047);
      v.z+=front*(-.6-6*hollow+5*tension*Math.cos(crease));
      v.x-=Math.sign(x)*ramp(z,-70,10)*gauss((a-100)/50,(y-1090)/80)*10;
      v.y-=6*hollow+5*gauss((x-115)/66,(y-1290)/39);
    }
    p.setXYZ(i,v.x*.001,v.y*.001,v.z*.001);
  }
  g.computeVertexNormals();
  return g;
}

// Real sclera, iris atlas and pupil. Lose the painted sparkle and keep
// the right iris dark under the lower lid, the damaged left one cloudy.
const eyePaint=`
  vec2 q=vec2(abs(p.x)-41.,p.y-1439.);
  float rim=stain(q/vec2(22.,10.));
  float vein=1.-smoothstep(.002,.052,abs(n3(p*.137)-.51));
  shade=(.115+.22*rim)*(.82+.33*grain)*(1.-.26*vein);
`;
const irisPaint=`
  vec3 rest=irisRest;
  vec2 q=vec2(abs(rest.x)-.04151,rest.y-1.4428)*1000.;
  float haze=smoothstep(0.,.02,rest.x);
  float a=n3(rest*145.);
  float closeup=.68;
  vec3 c=texture(faceAtlas,texcoord).rgb;
  ${irisPigment}
  float value=sqrt(max(0.,dot(c,vec3(.30,.55,.15))));
  float film=stain((q-vec2(1.,-1.))/vec2(12.,13.));
  shade=.041+.46*value+.046*film*haze;
  shade*=1.-(.63-.18*haze)*pupil;
`;

const facePaint=`
  vec2 q=vec2(abs(p.x),p.y-1443.);
  float left=smoothstep(-25.,31.,p.x);
  vec2 eye=q-vec2(41.,.1*(q.x-42.)-3.);
  float pit=stain(eye/vec2(28.,17.));
  float trough=stain((eye+vec2(0.,15.-4.*left))/vec2(25.,12.));
  float bone=stain((q-vec2(60.,-21.+.24*(q.x-60.)))/vec2(19.,6.));
  float cheek=stain((q-vec2(55.,-40.+.31*(q.x-55.)))/vec2(20.,16.));
  float jaw=stain((q-vec2(37.,-58.))/vec2(23.,15.));
  float lip=stain(vec2((p.x+2.)/24.,(q.y+63.+.065*p.x)/8.));
  float ala=stain(vec2((q.x-5.)/4.7,(q.y+38.5)/3.));
  float bridge=stain(vec2(p.x/7.,(q.y+22.)/14.));
  float crack=stain(vec2((q.x-26.+.49*(q.y+45.)+2.5*(grain-.5))/1.8,(q.y+48.)/13.));
  float temple=stain((q-vec2(79.,-2.))/vec2(21.,39.));
  float bare=stain(vec2((p.x+40.)/15.,(q.y+55.+.28*(p.x+40.))/6.));
  float edge=stain((eye-vec2(-3.,21.))/vec2(31.,5.5));
  float decay=.34*cheek+.16*jaw+.24*temple+.16*trough+.27*bare+.11*left;
  float cut=smoothstep(.57,.83,grain+decay+.09*(fine-.5));
  float fissure=(1.-smoothstep(.002,.054,abs(n3(p*vec3(.155,.068,.11)+.49*coarse)-.52)))
             *smoothstep(.24,.63,grain+.16*temple);
  float ash=.57+.22*grain+.19*edge+.27*bone+.09*bridge;
  ash*=1.-.68*cheek-.27*temple;
  ash*=1.-.34*jaw-.86*lip-.7*ala;
  ash*=1.-.72*cut-.16*fissure;
  ash*=1.-min(.86,.84*pit+.39*trough);
  ash*=1.-.86*smoothstep(.19,.55,bare+.26*(grain-.5));
  float dry=stain(vec2((p.x+40.)/11.,(q.y+55.+.28*(p.x+40.)+1.6*coarse)/1.9));
  // Exposed edge of the right jaw. The recessed strip follows the
  // cheekbone and separates the dried lip from the remaining skin.
  vec2 scar=vec2(p.x+44.,q.y+49.+.43*(p.x+44.));
  float margin=length(scar/vec2(19.,8.))+.53*(grain-.5)+.32*(fine-.5);
  float recess=1.-smoothstep(.68,1.06,margin);
  float rim=1.-smoothstep(.04,.28,abs(margin-.96));
  float stria=stain(vec2(scar.x/14.,(scar.y-1.7+1.8*coarse)/2.1));
  ash=mix(ash,.062+.106*grain+.29*stria,recess);
  ash+=.13*rim*(.41+fine)+.27*dry*smoothstep(.32,.61,grain);
  // A patch of thin, dry skin continues from the blind eye to the temple.
  float brow=stain(vec2((p.x-45.)/34.,(q.y-28.+.28*(p.x-45.))/24.));
  float pitting=smoothstep(.5,.75,.57*grain+.43*n3(p*.22));
  ash*=1.-brow*(.19+.48*pitting);
  ash+=.065*(.5+fine)*trough;
  ash*=1.-.76*crack;
  float lid=stain(vec2((q.x-42.)/25.,(q.y+8.+.012*(q.x-42.)*(q.x-42.))/1.7));
  ash*=1.-.74*lid;
  ash*=1.-.38*stain(vec2((q.x-42.)/27.,(q.y-15.+.12*q.x)/6.));
  shade=mix(.26,ash,smoothstep(-5.,24.,p.z));
  ${scalpPaint}
`;

const fabricPaint=`
  float hem=smoothstep(210.,302.,abs(p.x));
  float collar=stain(vec2((p.x+1.)/106.,(p.y-1291.)/67.));
  float drip=p.x+15.-.17*(p.y-1190.)+15.*coarse;
  float run=stain(vec2(drip/29.,(p.y-1192.)/122.));
  float bloom=stain(vec2((p.x-63.)/69.,(p.y-1078.)/68.));
  float sleeve=stain(vec2((p.x-246.)/69.,(p.y-1256.)/51.));
  float wick=n3(p*vec3(.16,.013,.063)+coarse*.53);
  float deep=n3(p*vec3(.017,.012,.032));
  float fold=p.x-.13*(p.y-1200.)+5.*coarse;
  float thread=n3(p*vec3(.35,.023,.048)+.34*deep);
  float damp=.15*collar+.17*run+.18*bloom+.2*sleeve+.06*hem+.14*coarse+.16*grain+.18*wick+.26*deep;
  damp+=.054*sin(fold*.29)*run+.083*(thread-.5);
  float slack=stain((vec2(abs(p.x),p.y)-vec2(103.,1185.))/vec2(59.,90.));
  float pleat=.12*(p.y+.58*abs(p.x))+.87*sin(p.x*.047)+.48*coarse;
  damp+=.14*slack*cos(pleat);
  float stainEdge=1.-smoothstep(.003,.043,abs(damp-.54));
  float spoil=smoothstep(.38,.75,damp);
  float scale=smoothstep(.59,.82,grain+.22*spoil+.08*hem);
  float crease=sin(.127*p.x+.036*p.y+coarse*1.36);
  shade=(.39+.13*grain+.034*crease)*(1.-.57*spoil-.15*stainEdge)*(1.-.74*scale);
  shade*=1.-.33*slack*pow(.5+.5*sin(pleat),3.);
  shade*=.85+.16*thread+.11*wick+.03*sin(p.y*1.6);
  // Uneven holes along the old cuff. The actual decayed upper arm
  // underneath catches the light through the remaining threads.
  float fringe=abs(p.x)-299.+29.*(coarse-.5)+8.*(fine-.5)+4.*sin(p.z*.57);
  if(fringe>0. && thread>.21)discard;
  shade*=1.-.42*smoothstep(-19.,1.,fringe);
  // The raised ribbing stays lighter than the transfer stain where damp
  // fabric touches the throat. Keep the old seam visible at stream size.
  float collarEdge=p.y-1277.-.0065*p.x*p.x+1.1*grain;
  float facing=stain(vec2((collarEdge+4.)/9.,p.x/75.));
  shade=mix(shade,.38+.095*grain+.06*thread,facing*.88);
  shade*=1.-.56*stain(vec2((collarEdge+10.)/1.9,p.x/80.));
  shade*=1.-.62*stain(vec2(collarEdge/2.2,p.x/80.));
  // The water wicks down a few fibres much further than the rest.
  float dripLine=stain(vec2((drip+6.-8.*coarse)/4.,(p.y-1181.)/92.));
  shade*=1.-.62*dripLine;
  float wrinkle=max(.0,cos(fold*.27+.19*sin(p.y*.26)+.12*wick));
  shade*=1.-.25*wrinkle*wrinkle*stain(vec2(fold/100.,(p.y-1178.)/128.));
`;
const skinPaint=`
  float arm=abs(p.x);
  float hand=smoothstep(514.,617.,arm);
  float elbow=stain(vec2((arm-337.)/54.,(p.z+20.)/52.));
  float neck=stain((p.xy-vec2(13.,1327.))/vec2(82.,74.));
  float tendon=sin(.31*p.z+.9*sin(p.x*.031));
  float rot=smoothstep(.47,.8,grain+.21*elbow+.18*neck+.10*smoothstep(-46.,45.,p.x));
  float vein=1.-smoothstep(.002,.055,abs(n3(p*vec3(.045,.11,.158)+.44*coarse)-.53));
  float wrist=stain(vec2((arm-497.)/36.,(p.y-1287.)/42.));
  shade=(.49+.14*grain+.058*tendon)*(1.-.74*rot-.2*vein);
  shade*=1.-.28*neck-.18*wrist-.21*elbow;
  shade*=1.-.28*hand*pow(abs(tendon),4.);
  float lean=.51+.49*smoothstep(-110.,150.,p.x);
  float breach=length(vec2((arm-365.)/57.,(p.z+18.+.14*(arm-365.))/14.));
  breach+=.53*(grain-.5)+.4*(fine-.5);
  float torn=1.-smoothstep(.69,1.06,breach);
  float rim=1.-smoothstep(.02,.17,abs(breach-1.07));
  float fibre=stain(vec2((p.z+20.+.15*(arm-365.)+3.*grain)/3.2,(arm-366.)/55.));
  shade=mix(shade,.063+.37*fibre+.105*grain,torn*lean);
  shade+=.074*rim*lean;
  float cord=stain(vec2((arm-440.)/79.,(p.z+19.+2.1*coarse)/2.7));
  shade+=.11*cord;
  // Tissue left between the two cords on the left of the neck and the
  // creases over the knuckles are anchored to the bind pose.
  float throat=p.x-.34*(p.y-1310.)-14.+3.*coarse;
  float fold=stain(vec2(throat/6.,(p.y-1328.)/33.));
  float sinew=stain(vec2((throat-7.)/3.4,(p.y-1325.)/36.));
  float throatLight=stain(vec2((abs(p.x)-14.-.34*(p.y-1310.))/8.,(p.y-1325.)/37.));
  shade+=neck*(.05+.115*throatLight)*(.75+.44*grain);
  float knuckle=stain(vec2((arm-589.+.24*p.z+4.*coarse)/9.,(p.y-1282.)/17.));
  float wristDry=stain(vec2((arm-485.)/43.,(p.z+17.-.17*(arm-485.))/12.));
  float husk=smoothstep(.36,.66,.70*grain+.3*fine);
  shade*=1.-.47*fold-.45*knuckle*husk-.51*wristDry*husk;
  shade+=.13*sinew*(.6+grain)+.065*wristDry*(1.-husk);
  if(p.x>260. && p.x<518.){
    vec3 clothPoint=p*.001;
    vec4 diffuseColor=vec4(vec3(shade*shade),1.);
    float roughnessFactor=.8;
    ${elbowDamage}
    float exposed=sqrt(dot(diffuseColor.rgb,vec3(.3,.55,.15)));
    // In the seated pose, the narrow outer folds are seen against the
    // recess. Only the raised fibres catch the study lamp.
    float hollow=stain(vec2((p.x-330.)/15.,0.));
    float cordGrain=n3(p*vec3(.09,.79,.51));
    exposed*=1.-.59*hollow;
    exposed+=foldMask*(.115+.19*cordGrain);
    float tornEdge=stain(vec2((abs(p.x-330.)-18.+6.*(grain-.5))/6.,0.));
    exposed+=.135*tornEdge*(.32+grain);
    float span=stain(vec2((p.x-392.)/59.,(p.z+21.)/20.));
    exposed*=1.-.44*span*smoothstep(.32,.66,cordGrain);
    // Follow the ulna towards the wrist. The skin folds in the elbow
    // itself are skinned geometry from the pursuit rig.
    float along=p.x-412.;
    float across=p.z+20.+.10*along+2.7*sin(.093*along);
    float loss=length(vec2(along/69.,across/13.))+.67*(grain-.5)+.26*(fine-.5);
    float peel=1.-smoothstep(.66,1.04,loss);
    float border=1.-smoothstep(.01,.19,abs(loss-1.04));
    float strand=stain(vec2(along/51.,(across-2.+3.*coarse)/2.7));
    exposed=mix(exposed,.062+.11*cordGrain+.19*strand,peel);
    exposed+=.14*border*grain;
    shade=mix(shade,exposed,.90*(1.-smoothstep(460.,518.,p.x)));
  }
  ${scalpPaint}
`;
const pigments={
  eye:eyePaint,iris:irisPaint,
  mouth:'shade=.034+.36*pow(texture(faceAtlas,texcoord).g,2.)*smoothstep(43.,70.,p.z);',
  face:facePaint,body:skinPaint,shirt:fabricPaint,hair:hairPaint,cap:hairPaint,
  clip:'shade=.82-.43*grain;', buttons:'shade=.48-.25*grain;',
  mug:`float band=p.y+.65*sin(p.x*.39)+1.2*coarse;
    float crust=max(stain(vec2(0.,(band-83.)/2.2)),stain(vec2(0.,(band-76.)/1.6)));
    float drip=stain(vec2((p.x-14.+.047*(90.-p.y)+2.6*coarse)/3.8,(p.y-87.)/24.));
    float heel=1.-smoothstep(3.,18.,p.y+6.*grain);
    shade=(.51-.12*grain)*(1.-.34*heel)*(1.-.51*smoothstep(.50,.74,grain+.19*drip));
    if(length(p.xz)<39.) shade*=(1.-.80*crust)*(.21+.79*smoothstep(35.,85.,p.y));
    else shade*=1.-.58*drip;`
};

// A single repeating 3-D pigment field for all parts. Filtering in bind
// space keeps the marks from sliding over the surface between poses.
function pores(){
  const random=makeRng(1603);
  const t=new T.Data3DTexture(Uint8Array.from({length:64**3},()=>random()*256),64,64,64);
  t.wrapS=t.wrapT=t.wrapR=T.RepeatWrapping;
  t.format=T.RedFormat;
  t.minFilter=t.magFilter=T.LinearFilter;
  t.needsUpdate=true;
  return t;
}

const vertexShader=`
#include <common>
#include <skinning_pars_vertex>
uniform mat4 restTransform;
#ifdef HAIR
  attribute float wisp;
#endif
#ifdef LEFT_ARM
  attribute float folded;
#endif
#ifdef IRIS
  attribute vec3 irisPoint;
#endif
#include <clipping_planes_pars_vertex>
varying vec2 texcoord;
varying float fibreWeight;
varying vec3 irisRest;
varying float foldMask;
varying vec3 bindPoint;
varying vec3 viewN;
void main(){
  texcoord=uv;
  fibreWeight=0.;
  #ifdef HAIR
    fibreWeight=wisp;
  #endif
  foldMask=0.;
  #ifdef LEFT_ARM
    foldMask=folded;
  #endif
  irisRest=position;
  #ifdef IRIS
    irisRest=irisPoint;
  #endif
  bindPoint=(restTransform*vec4(position,1.)).xyz*1000.;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  viewN=normalMatrix*objectNormal;
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  #include <clipping_planes_vertex>
}
`;
const fragmentShader=`
#include <clipping_planes_pars_fragment>
varying vec2 texcoord;
varying float fibreWeight;
varying vec3 irisRest;
varying float foldMask;
varying vec3 bindPoint;
varying vec3 viewN;
uniform highp sampler3D pores;
uniform sampler2D faceAtlas;
uniform int part;
float n3(vec3 p) {return texture(pores,p/64.).r;}
float stain(vec2 p) {return exp(-dot(p,p));}
void main(){
  #include <clipping_planes_fragment>
  vec3 n=normalize(viewN)*(gl_FrontFacing?1.:-1.);
  vec3 p=bindPoint;
  float coarse=n3(p*.042);
  float fine=n3(p*.59+.25*coarse);
  float grain=.42*coarse+.43*n3(p*.107+.29*coarse)+.15*fine;
  float shade=0.;
  ${Object.values(pigments).map((code,i)=>'if(part=='+i+'){'+code+'}').join('else ')}
  float key=max(0.,dot(n,normalize(vec3(.83,.73,.5))));
  float fill=max(0.,dot(n,normalize(vec3(-1.,.52,-.25))));
  float light=shade*(.48+.59*key+.41*fill)*(.91+.18*fine);
  // Roll off the lamp highlights while keeping small relief in the skin.
  float peak=max(0.,light-.47);
  light+=peak/(1.+1.35*peak)-peak;
  gl_FragColor=vec4(vec3(light*light),1.);
  #include <colorspace_fragment>
}`;

function surface(source,part,texture) {
  const mat=new T.ShaderMaterial({
    vertexShader,fragmentShader,
    defines:part==='hair'?{HAIR:1}:part==='iris'?{IRIS:1}:part==='body'?{LEFT_ARM:1}:{},
    uniforms:{restTransform:{value:new T.Matrix4()},faceAtlas:{value:part==='mouth'||part==='iris'?source.map:null},part:{value:Object.keys(pigments).indexOf(part)},pores:{value:texture}},
    side:source.side, name:source.name+'_dead', clipping:true,
    clippingPlanes:source.clippingPlanes, clipIntersection:source.clipIntersection
  });
  // Preserve rig.deskMask's clipping planes; let the stage keep driving its aim.
  mat.userData.isTorsoSkin=source.userData.isTorsoSkin;
  return mat;
}

// Inverse bind of the VRM head. The recessed surfaces stay in the same
// cheek and eyelid openings even when the live actor turns towards us.
function cavities(face,lining,texture,owned) {
  const base=new T.Group(), sk=face.skeleton;
  const i=sk.bones.findIndex(b=>b.name==='J_Bip_C_Head');
  base.name='death-room-sockets';
  base.applyMatrix4(sk.boneInverses[i]);
  sk.bones[i].add(base);
  for(const {src,part} of lining){
    const geom=sculpt(src,part);
    if(part==='iris')geom.setAttribute('irisPoint',src.geometry.attributes.position);
    const mat=surface([].concat(src.material)[0],part,texture);
    mat.side=T.DoubleSide;
    owned.push(geom,mat);
    const mesh=new T.Mesh(geom,mat);
    mesh.name='death-room-'+part;
    base.add(mesh);
  }
  base.visible=false;
  return base;
}

// No new motion player. Skinned variants keep the exact live joint transforms.
// Isolate the inactive variants from the rig's morph and corrective update loops.
export function corpse(rig) {
  const texture=pores(),lining=[],swaps=[],hide=[],owned=[texture];
  let face;
  const parts = {Face:'face',Body:'body',Hair:'hair',HairBack:'cap',HairPin:'clip',Tops:'shirt',Bottoms:'shirt',Shoes:'shirt'};
  rig.vrm.scene.traverse(o=>{
    if(!o.isSkinnedMesh)return;
    const mats=[].concat(o.material),name=mats[0].name;
    if(/^(HairFill|Eye|FaceMouth|FaceEye|FaceBrow)/.test(name)){
      if(name.startsWith('EyeIris'))lining.push({src:o,part:'iris'});
      if(name.startsWith('EyeWhite'))lining.push({src:o,part:'eye'});
      if(name.startsWith('FaceMouth'))lining.push({src:o,part:'mouth'});
      hide.push(o);return;
    }
    const part=name.includes('BUTTONS')?'buttons':parts[name.split('_')[0]];
    if(!part)return;
    const geom=sculpt(o,part);
    if(part==='body'){
      const index=name=>o.skeleton.bones.indexOf(rig.vrm.humanoid.getRawBoneNode(name));
      const upperArmL=index('leftUpperArm'),lowerArmL=index('leftLowerArm');
      if(upperArmL<0||lowerArmL<0)throw Error('死亡房间左臂缺少绑定骨骼');
      const firstFold=graftElbow(geom,{upperArmL,lowerArmL},geom.groups[0].count);
      const folded=new Float32Array(geom.attributes.position.count);
      folded.fill(1,firstFold);
      geom.setAttribute('folded',new T.BufferAttribute(folded,1));
    }
    owned.push(geom);
    const list=mats.map(src=>{
      const mat=surface(src,part,texture);
      mat.visible=!src.isOutline;
      owned.push(mat);return mat;
    });
    swaps.push({o,geom,mat:Array.isArray(o.material)?list:list[0]});
    if(part==='face')face=o;
  });
  const inset=cavities(face,lining,texture,owned);
  rig.mug.updateWorldMatrix(true,true);
  const toCup=rig.mug.matrixWorld.clone().invert();
  rig.mug.traverse(o=>{
    if(!o.isMesh || o===rig.cocoa || o.material.side===T.BackSide&&o.geometry.type!=='CylinderGeometry')return;
    const mat=surface(o.material,'mug',texture);
    mat.uniforms.restTransform.value.multiplyMatrices(toCup,o.matrixWorld);
    owned.push(mat);
    swaps.push({o,geom:o.geometry,mat});
  });
  const saved=new Map();
  let level;
  return {
    warmup(renderer,camera,scene){
      // Compile the exact on-screen variants with the normal sRGB framebuffer.
      // Never swap a visible material while waiting on parallel compilation.
      const bundle=new T.Group();
      for(const {o,geom,mat} of swaps){
        const proxy=o.isSkinnedMesh?new T.SkinnedMesh(geom,mat):new T.Mesh(geom,mat);
        bundle.add(proxy);
      }
      bundle.add(inset.clone());
      return renderer.compileAsync(bundle,camera,scene);
    },
    enable(){
      for(const r of swaps) {
        r.normal=r.o.material; r.geometry=r.o.geometry;
        r.o.material=r.mat;r.o.geometry=r.geom;
      }
      for(const q of hide){saved.set(q,q.visible);q.visible=false;}
      level=rig.cocoa.position.y;
      rig.cocoa.position.y=.004;
      inset.visible=true;
    },
    disable(){
      for(const r of swaps){r.o.material=r.normal;r.o.geometry=r.geometry;}
      for(const [q,visible] of saved)q.visible=visible;
      rig.cocoa.position.y=level;
      inset.visible=false;
    },
    dispose(){inset.removeFromParent();for(const a of owned)a.dispose();}
  };
}
