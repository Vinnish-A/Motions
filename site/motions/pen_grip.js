// Same left arm, skin, inverse binds and knuckles as the corridor pursuer.
// Crop the source indices in the T pose, never animate the live avatar.
import * as T from 'three';
import {chaseSkeleton} from '../models/pursuer/rig/skeleton.js';
import {bindPart} from '../models/pursuer/wardrobe.js';

const V=T.Vector3, smooth=T.MathUtils.smoothstep;
export function chaseGrip(rig){
  let skin;
  rig.vrm.scene.traverse(m=>{
    if(m.isSkinnedMesh && [].concat(m.material)[0].name==='Body_00_SKIN')skin=m;
  });
  const geo=skin.geometry.clone(), pos=geo.attributes.position, ids=geo.index.array, arm=[];
  for(let i=0;i<ids.length;i+=3){
    if(pos.getX(ids[i])>.402 && pos.getX(ids[i+1])>.402 && pos.getX(ids[i+2])>.402)
      arm.push(ids[i],ids[i+1],ids[i+2]);
  }
  geo.clearGroups();
  const root=new T.Group(),pivot=new T.Group();
  const ch=chaseSkeleton(pivot);
  const mesh=bindPart({material:[].concat(skin.material)[0],skeleton:skin.skeleton},ch,null,geo);
  geo.setIndex(arm);
  const wrist=ch.bones[ch.boneIndexByName.handL];
  const anchor=wrist.getWorldPosition(new V()).add(new V(.083,-.018,-.003));
  const axis=new T.Matrix4().makeBasis(new V(0,1,0),new V(0,0,1),new V(1,0,0));
  pivot.quaternion.setFromRotationMatrix(axis);
  pivot.position.copy(anchor).applyQuaternion(pivot.quaternion).negate();
  root.add(pivot);
  const turn=ch.setBoneCharEuler;
  function close(k,load=0,adjust=0) {
    // Middle catches first. The little finger stays extended for a beat.
    for(const [i,n] of ['index','mid','ring','little'].entries()){
      const f=smooth(k,[.11,0,.18,.31][i],[.8,.63,.84,1][i]);
      const curl=f*(1-[.24,.025,.04,.14][i]*adjust);
      const spread=[1,.22,-.51,-1.38][i]*(.19-.155*f);
      turn(n+'1L',0,-spread,-.055-[.406,.334,.224,.115][i]*curl-.008*load);
      turn(n+'2L',0,0,-.13-[1.057,1.326,1.196,1.238][i]*curl-.012*load);
      turn(n+'3L',0,0,-.08-[1.281,1.144,.937,.613][i]*curl-.027*load);
    }
    const thumb=smooth(k,.32,.96);
    turn('thumb1L',.1,-.22+.798*thumb,-.21+.087*thumb);
    turn('thumb2L',0,.940*thumb,-.268*thumb);
    turn('thumb3L',0,-.075*thumb,.27*thumb);
  }
  close(0);
  return {root,mesh,close,dispose(){
    root.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();ch.skeleton.dispose();
  }};
}
