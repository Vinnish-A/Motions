import { Vector3 } from 'three';
import { applyPerformanceMood, quintic } from '../skills/gesture-rhythm-lib.js';
export function poseWeight(u,rise=.23) {
  return quintic(u/rise)*(1-quintic((u-.72)/.28));
}

// Coordinates use the centre of the near edge of the study desk.
// Face contacts are passed in world space after the head turns.
export function poseHand(ctx,side,target,k,direction,normal,grip,eff='palm'){
  const {P,world}=ctx,desk=world.perf.env.cfg.desk;
  const sign=side==='L'?1:-1,h=P[side];
  const dest=target.isVector3?target:new Vector3(desk.x+target[0],desk.top+target[1],desk.front-desk.depth+target[2]);
  h.pos.lerp(dest,k);h.pos.y+=.052*Math.sin(Math.PI*k);
  h.eff=eff;h.a1='f';h.a2='p';
  h.d1.lerp(new Vector3(...direction),k).normalize();
  h.d2.lerp(new Vector3(...normal),k).normalize();
  h.pole.set(sign*.61,-.79,-.33);
  h.grip2=grip;h.gmix=k;h.fingers=null;h.hl=.032;
}
export function settle(ctx,k) {
  const {P,state,world}=ctx;
  applyPerformanceMood(ctx,.5*k,{variant:state.variant,normalSmile:.16});
  P.hl.body=.063;P.hl.head=.046;P.hl.gazeHead=.055;
  P.headFollow=.40;P.gaze.set(0,1.18,1.5);
  const desk=world.perf.env.cfg.desk;
  for(const s of [-1,1]){
    const h=s===1?P.L:P.R;
    h.pos.set(.135*s,desk.top+.028,.166);
    h.d1.set(-.15*s,-.05,1);h.d2.set(0,-1,0);h.a1='f';h.a2='p';
    h.pole.set(.53*s,-.62,-.64);h.eff='palm';h.grip='rest';h.hl=.048;
  }
}
export function beam(ctx,k){
  settle(ctx,k);
  poseHand(ctx,'R',[-.006,.187,.166],k,[0,1,.08],[1,0,0],'flat');
  poseHand(ctx,'L',[-.084,.106,.092],k,[-1,0,.08],[0,-1,0],'flat');
}
export function salute(ctx,k){
  settle(ctx,k);ctx.P.head.x+=.23*k;ctx.P.lean.x+=.14*k;
  poseHand(ctx,'R',[-.025,.172,.152],k,[.94,.14,.32],[0,-1,0],'fist');
  poseHand(ctx,'L',[.015,.173,.202],k,[-.97,.1,.14],[0,0,-1],'cup');
}
export function heart(ctx,k){
  settle(ctx,k);
  const {P}=ctx;
  const face=ctx.rig.headWorld(new Vector3(.128,-.078,.207));
  poseHand(ctx,'L',face,k,[.695,.714,.083],[-.71,.68,-.21],'heart','wrist');
  P.L.pole.set(.25,-.98,-.34);P.L.pos.x+=.059*Math.sin(Math.PI*k);
  P.head.z-=.235*k;P.expr.happy=.48*k;P.mouth=.085*k;
}
export function wipeBrow(ctx,k,slide){
  const brow=ctx.rig.headWorld(new Vector3(.129-.102*slide,.113,.105));
  poseHand(ctx,'L',brow,k,[-.73,.51,-.38],[0,-.36,-.91],'relaxed','tip');
}
