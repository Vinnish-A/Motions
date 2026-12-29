import * as T from 'three';
import {bindPart,noise} from './wardrobe.js';
const v=(...a)=>new T.Vector3(...a);
const clamp=T.MathUtils.clamp;
export function head(ch,gltf){
  const base=new T.Group(),i=ch.boneIndexByName.head;
  base.applyMatrix4(ch.skeleton.boneInverses[i]);
  ch.bones[i].add(base);
  const focus=new T.Object3D();
  focus.position.set(0,1.443,.055);
  base.add(focus);
  const meshes=[];
  const closeup={value:0},mouthShadow={value:0};
  for(const src of gltf.scene.getObjectByName('Face').children){
    const name=src.material.name;
    // The livestream sparkle is painted. The chase uses the light on the iris.
    if(name.startsWith('EyeHighlight'))continue;
    if(name==='Face_00_SKIN'){
      meshes.push(bindPart(src,ch));
      continue;
    }
    const iris=name.startsWith('EyeIris'), white=name.startsWith('EyeWhite');
    const line=name.startsWith('FaceBrow')||name.startsWith('FaceEyeline');
    const Material=(iris||white)?T.MeshPhysicalMaterial:T.MeshStandardMaterial;
    const mat=new Material({
      map:src.material.map,side:T.DoubleSide,alphaTest:line?.35:0,
      color:iris?0x584f49:white?0x736762:line?0x453439:0x4b2a2d,
      roughness:iris?.33:white?.64:.77
    });
    // 近景里灯照到唇缘，口腔深处吃不到逆光。用原模型的深度衰减直射和反光。
    if(name.startsWith('FaceMouth')){
      mat.customProgramCacheKey=()=>name;
      mat.onBeforeCompile=sh=>{
        sh.uniforms.mouthShadow=mouthShadow;
        sh.vertexShader='varying float depthInMouth;\n'+sh.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\ndepthInMouth=1.-smoothstep(.042,.076,position.z);');
        sh.fragmentShader='varying float depthInMouth; uniform float mouthShadow;\n'+sh.fragmentShader.replace(
          '#include <opaque_fragment>',
          'outgoingLight*=mix(1.,.016+.40*pow(1.-depthInMouth,2.),mouthShadow);\n#include <opaque_fragment>');
      };
    }
    if(iris||white)mat.specularIntensity=iris?.15:.085;
    if(iris){mat.clearcoat=.055;mat.clearcoatRoughness=.29;}
    if(white||iris){
      mat.customProgramCacheKey=()=>name;
      mat.onBeforeCompile=sh=>{
        sh.uniforms.closeup=closeup;
        sh.vertexShader='varying vec3 rest;\n'+sh.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nrest=position;');
        if(iris){
          // Use the VRM iris surface for corneal gloss under the actual scene light.
          sh.vertexShader=sh.vertexShader.replace('#include <beginnormal_vertex>',`
            #include <beginnormal_vertex>
            vec2 radial=(position.xy-vec2(sign(position.x)*.04151,1.4428))/vec2(.0115,.01325);
            objectNormal=normalize(vec3(radial*1.2,1.));
          `);
        }
        sh.fragmentShader='uniform float closeup; varying vec3 rest;\n'+noise+sh.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          vec2 q=vec2(abs(rest.x)-.04151,rest.y-1.4428)*1000.;
          float a=n3(rest*145.);
          float haze=smoothstep(0.,.02,rest.x);
          vec3 c=diffuseColor.rgb;
          ${white?`
            float rim=smoothstep(.38,1.1,length(q/vec2(23.,14.)));
            float vein=1.-smoothstep(.007,.065,abs(a-.51));
            c*=vec3(.53,.49,.47)+.18*a;
            c*=1.-vec3(.55,.79,.80)*min(1.,rim+.3*vein);
            float twig=1.-smoothstep(.001,.018,abs(n3(rest*342.+.6*a)-.46));
            c*=1.-closeup*vec3(.23,.69,.63)*twig;
          `:`
            float textureGrain=n3(rest*1300.);
            // 贴到眼前时，虹膜纹理沿瞳孔放射，边缘随镜头靠近显出细纹。
            vec2 irisUV=q/vec2(11.5,13.25);
            float r=length(irisUV);
            vec2 ray=irisUV/max(r,.001);
            float fibres=n3(vec3(ray*83.,r*4.))+.5*n3(vec3(ray*172.,r*7.));
            float pupil=1.-smoothstep(.37,.395,r+.038*(fibres-.75));
            float ring=smoothstep(.69,1.,r);
            c*=mix(vec3(1.),vec3(1.25,.92,.76)*(.36+1.35*fibres)*(1.-.95*pupil)*(1.-.86*ring),closeup);
            c=mix(c,vec3(.041,.046,.043)*(.72+.28*a+.24*textureGrain),haze*.83);
          `}
          diffuseColor.rgb=c;
        `);
      };
    }
    const mesh=bindPart(src,ch,mat);
    mesh.castShadow=!line&&!iris;
    // The inset iris would shadow itself behind the VRM's flat lash cards.
    if(iris)mesh.receiveShadow=false;
    meshes.push(mesh);
  }
  const eyes=['eyeR','eyeL'].map((name,i)=>{
    const bone=ch.bones[ch.boneIndexByName[name]], axis=new T.Object3D();
    axis.applyMatrix4(ch.skeleton.boneInverses[ch.boneIndexByName[name]]);
    const start=v(i?.04151:-.04151,1.4428,.05493);
    const marker=new T.Object3D();
    marker.position.copy(start);
    axis.add(marker);bone.add(axis);
    return {name,start,marker};
  });
  return {focus,meshes,update(p){
    closeup.value=p.grabFace?.close??0;
    mouthShadow.value=p.grabFace?1:0;
    const target=base.worldToLocal(ch.modelPivot.localToWorld(p.eye.clone()));
    for(const {name,start} of eyes){
      const d=target.clone().sub(start);
      ch.setBoneCharEuler(name,-.079*Math.tanh(Math.atan2(d.y,Math.hypot(d.x,d.z))*3.3),
        .14*Math.tanh(Math.atan2(d.x,d.z)*3.),0);
    }
    for(const m of meshes){
      const set=(key,w)=>{
        const index=m.morphTargetDictionary['Face_Blendshape.'+key];
        if(index==null)throw new Error('Missing VRM expression '+key);
        m.morphTargetInfluences[index]=w;
      };
      const brow=p.S.brow??0, lids=p.S.lids??0;
      set('Fcl_EYE_Close_L',.44+.56*lids);
      set('Fcl_EYE_Close_R',.06+.94*lids);
      set('Momo_BRW_CalmFlat',.9*(1-brow));
      set('Fcl_BRW_Sorrow',brow);
      set('Fcl_MTH_A',p.grabFace?.open ?? clamp(p.S.jaw*.36+p.S.whisper*.24,0,1));
      set('Fcl_MTH_O',.48*(p.grabFace?.open??0));
      set('Fcl_BRW_Angry',.32*(p.grabFace?.panic??0));
      set('Fcl_EYE_Surprised',.25*(p.grabFace?.panic??0));
      set('Fcl_MTH_Large',.49*(p.grabFace?.open??0));
      set('Momo_EYE_Wide_R',p.grabFace?.wide??0);
      set('Momo_MTH_DetachedSmile_R',p.grabFace?.smile??0);
      set('Momo_MTH_DetachedSmile_L',.39*(p.grabFace?.smile??0));
    }
  },read:()=>eyes.map(({name,marker})=>({eye:name,position:marker.getWorldPosition(v()).toArray(),
    direction:marker.getWorldDirection(v()).toArray()}))};
}
