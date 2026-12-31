// Camera metres, in the original stream's coordinate system. Back of
// the chair z = -.40, tabletop y = 1. The face clears the chair sideways
// before leaning over the desk. The gaze and shoulders turn separately.
import * as T from 'three';
import { portrait } from '../models/archive/portrait.js';

const ease=T.MathUtils.smoothstep;
const path=new T.CatmullRomCurve3([
  [-.242,1.314,-.80],[-.339,1.336,-.76],[-.424,1.366,-.45],
  [-.397,1.372,-.07],[-.343,1.373,.283],[-.261,1.401,.597],
  [-.166,1.437,.948],[-.073,1.470,1.169],[-.016,1.483,1.285]
].map(p=>new T.Vector3(...p)));

export function recording(stage) {
  const body=portrait(stage.rig);
  const { root, head, shoulders, light }=body;
  root.name='archive-figure';
  root.visible=false;
  stage.scene.add(root);
  stage.performer.env.behindFurniture(true);
  function pose(t,flash=false) {
    const phase=flash ? .125*ease(t,0,.08)*(1-ease(t,.19,.36)) : Math.min(1,t/8.8);
    path.getPoint(phase,root.position);
    const pass=ease(phase,.16,.61), near=ease(phase,.63,1);
    // Keep the body low. A shoulder clears the chair before moving forward.
    shoulders.rotation.set(1.04*pass,.42*(1-pass),-.19*(1-near));
    head.rotation.set(.07+.065*near,.26-.28*near,-.21+.36*pass+.014*Math.sin(t*1.8),'YXZ');
    root.position.y+=.003*Math.sin(t*3.2);
    light.value=flash?.56:.48+.28*pass+.12*near;
    root.visible=true;
  }
  return { root, pose, dispose() {
    stage.performer.env.behindFurniture(false);
    body.dispose();
  }};
}

// Tonight's host, rather than the figure in the recording. Hold her at
// impact and use a short recoil in depth. The lens itself never zooms.
export function liveImpact(rig) {
  const body=portrait(rig,true);
  const { root, head, shoulders, light }=body;
  root.name='archive-live';
  function pose(t,aspect,reduced) {
    const rush=ease(t,0,.1), recoil=ease(t,.1,.145)*(1-ease(t,.145,.34));
    const vertical=ease(aspect,.5,1.25);
    const far=.573+.15*(1-vertical), close=.204+.027*(1-vertical);
    const pulse=reduced ? 0 : recoil;
    root.position.set(.025+.011*rush, .016-.012*rush, -T.MathUtils.lerp(far,close,rush)-.018*pulse);
    shoulders.rotation.set(.26+.56*rush,.18,-.25);
    head.rotation.set(.13-.16*rush,.25-.2*rush,-.33+.48*rush-.052*pulse,'YXZ');
    light.value=.8+1.18*rush-.35*pulse;
  }
  return { root, pose, dispose:body.dispose };
}
