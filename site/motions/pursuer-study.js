import * as T from 'three';
const smooth=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
export function fixture(rig,opts) {
  const {time:t,pose,x,dt,direction,reset}=opts;
  const {ch}=rig;
  const sweep=pose==='brake'?Math.min(t,opts.stopAt??.35):t;
  const turn=pose==='turn'||pose==='brake'?
    direction*1.16*(smooth(.03,.6,sweep)-smooth(1.71,2.38,sweep)):0;
  const tilt=pose==='tilt'?smooth(.1,1.25,t)-smooth(1.6,2.25,t):0;
  const raise=pose==='raise'?smooth(.1,1.05,t)-smooth(1.67,2.51,t):0;
  const watch=pose==='idle'?1:0;
  const near=watch*(1-smooth(.65,3.1,opts.eyeDistance??3.1));
  ch.root.position.set(x,0,0);
  ch.modelPivot.position.set(0,-rig.pursuer.soleOffset,0);
  ch.root.rotation.y=turn*.56;
  // Weight on the nearer foot. The shoulder of the working arm turns forward
  // while the head stays trained on the observer.
  ch.bones[ch.boneIndexByName.hips].position.copy(ch.restPos[ch.boneIndexByName.hips]);
  ch.bones[ch.boneIndexByName.hips].position.x-=.032*watch;
  ch.bones[ch.boneIndexByName.hips].position.y-=.007*watch;
  ch.setBoneCharEuler('spine',tilt*.18+.102*watch,turn*.14+.126*watch,.043*watch);
  ch.setBoneCharEuler('chest',tilt*.19+.093*watch,turn*.16+.141*watch,.067*watch);
  ch.setBoneCharEuler('neck',tilt*.21-.034*watch,turn*.08-.132*watch,-.12*watch);
  ch.setBoneCharEuler('head',tilt*.29+.045*watch-.26*near,turn*.06-.13*watch,tilt*.12+.032*watch);
  for(const [letter,s] of [['R',-1],['L',1]]){
    ch.setBoneCharEuler('shoulder'+letter,0,s*.038*watch,s>0?-watch*.145:.055*watch);
    ch.setBoneCharEuler('upperLeg'+letter,(s>0?.079:-.134)*watch,s*.083*watch,(s>0?.079:.004)*watch);
    ch.setBoneCharEuler('foot'+letter,(s>0?-.079:.134)*watch,s*.104*watch,(s>0?-.079:-.004)*watch);
    const forward=s>0?1.15*raise+.052*watch:-.22*watch;
    const fall=s>0?1.26-.056*watch-1.16*raise:1.33-.14*watch;
    ch.setBoneCharEuler('upperArm'+letter,0,-s*(.14+forward),-s*fall);
  }
  ch.setBoneCharEuler('lowerArmR',0,.13+.48*watch,.105+.072*watch);
  ch.setBoneCharEuler('handR',0,-.13-.14*watch,-.11);
  for(const [j,f] of ['index','mid','ring','little'].entries()){
    ch.setBoneCharEuler(f+'1R',0,0,.18+j*.05);
    ch.setBoneCharEuler(f+'2R',0,0,.27+j*.06);
    ch.setBoneCharEuler(f+'3R',0,0,.12+j*.03);
  }
  ch.root.updateMatrixWorld(true);
  const eye=new T.Vector3(opts.target*.74,opts.eyeHeight??1.443,opts.eyeDistance??1.44);
  const arm=rig.updateSurface({eye,dt,reset,now:t,S:{jaw:watch*.37,whisper:0}});
  return {turn,tilt,raise,arm};
}
