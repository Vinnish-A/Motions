// 复用筒子楼中与走位、门框、楼梯匹配的骨架和四肢末端。
import * as T from 'three';
import {imageMap} from './assets.js';
import {visage} from './face.js';
import {hair} from './hair.js';
import {gown} from './gown.js';
import {still,lift,whisper,peek} from '../../motions/wraith-v2-presence.js';
import {lunge,drag,crawl} from '../../motions/wraith-v2-hunt.js';

const poses={
  dead_stillness:still,stare_head_lift:lift,gonjiam_whisper_spasm:whisper,doorway_half_face:peek,
  blackout_blink_lunge:lunge,butoh_limp_drag:drag,stair_crawl:crawl,
};
function extremities(mesh,stains) {
  const geo=mesh.geometry.clone(),pos=geo.attributes.position;
  const faces=[];
  for(let i=0;i<geo.index.count;i+=3){
    const v=geo.index.getX(i);
    if(Math.abs(pos.getX(v))>.436 || pos.getY(v)<.256)
      faces.push(geo.index.getX(i),geo.index.getX(i+1),geo.index.getX(i+2));
  }
  geo.setIndex(faces);
  const colors=[];
  for(let i=0;i<pos.count;i++){
    const x=Math.abs(pos.getX(i)),y=pos.getY(i);
    const f=T.MathUtils.smoothstep(x,.565,.69)+1-T.MathUtils.smoothstep(y,.015,.12);
    const stain=.57-.455*f;
    colors.push(stain,stain*(.878-.39*f),stain*(.86-.23*f));
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  mesh.geometry=geo;
  mesh.material=new T.MeshStandardMaterial({vertexColors:true,map:mesh.material.map,roughness:.65,side:T.DoubleSide});
  mesh.material.onBeforeCompile=sh=>{
    sh.uniforms.ink={value:stains};
    sh.vertexShader='varying vec3 bindPoint;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n bindPoint=position;');
    sh.fragmentShader='uniform sampler2D ink; varying vec3 bindPoint;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 st=vec2(bindPoint.x+bindPoint.y*.5,bindPoint.z)*3.4;
      float blot=texture2D(ink,fract(st)).r;
      float grain=texture2D(ink,fract(st*4.5)).r;
      float dark=smoothstep(.53,.686,abs(bindPoint.x));
      float pooling=smoothstep(.19,.72,blot*.88+grain*.42);
      vec3 pale=mix(vec3(dot(diffuseColor.rgb,vec3(.35,.45,.2))),diffuseColor.rgb,.4);
      diffuseColor.rgb=pale*mix(vec3(1.,.96,.89),vec3(.28,.12,.096),pooling);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.57,.37,.3),dark);
    `);
  };
}
export function rebuild(rig) {
  const ch=rig.ch,pivot=ch.modelPivot;
  const pending=[];
  function texture(file,repeat,color=false) {
    const tex=imageMap(new URL(file,import.meta.url),pending);
    if(color) tex.colorSpace=T.SRGBColorSpace;
    if(repeat) {
      tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.repeat.set(1.6,2.3);
    }
    tex.anisotropy=4;
    return tex;
  }
  const stains=rig.stains=texture('seepage.jpg',false);
  extremities(pivot.getObjectByName('body'),stains);
  const head=new T.Group(),index=ch.boneIndexByName.head;
  // 腰背加长约 5 厘米。只移动胸廓及其子骨，脚底、髋和手臂的解算长度保持原值。
  for (const name of ['spine','chest','upperChest']) {
    const i=ch.boneIndexByName[name];
    ch.bones[i].position.copy(ch.restPos[i]).multiplyScalar(1.18);
  }
  // 发根、眼球和牙列共享头骨比例。
  head.scale.set(.796,.848,.825);
  head.quaternion.copy(ch.worldRestQuats[index]).invert();
  ch.bones[index].add(head);
  const face=visage(head,texture('face.png',false,true));
  const cloth=gown(pivot,{
    cotton:texture('cotton.jpg',true,true),roughness:texture('roughness.jpg',true),
    linen:texture('linen-normal.jpg',true),seepage:stains
  });
  const locks=hair(pivot,head);
  rig.poses=poses;
  rig.updateSurface=p=>{face(p);cloth(p);locks(p);};
  return Promise.all(pending);
}
