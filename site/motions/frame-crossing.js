// The retreat and return use the same chair, route endpoint and fixed camera.
// Bounds are in metres in the study_room coordinate system.
export const outside = [1.22,0,0.66];
export const crossing = ['leave_frame','return_to_seat','empty_chair_peek'];
export function frameCamera(camera,id) {
  if (!crossing.includes(id)) return;
  const peek=id==='empty_chair_peek';
  camera.position.set(0,1.24,2.15);
  camera.lookAt(0,peek?1.32:1.07,0);
  camera.fov=2*Math.atan((peek?0.921:0.88)/(1.49*camera.aspect))*180/Math.PI;
  camera.updateProjectionMatrix();
}

export function crossingPlan(spec) {
  const skill=(id,args={})=>({type:'skill',id,args});
  const route=target=>[skill('turn_to',{target}),skill('walk_to',{target,speed:0.78})];
  const leaving=spec.id==='leave_frame';
  const children=leaving ? [
    skill('pause_activity'),skill('put_pen_if_held'),skill('clear_seat_space'),skill('stand_up'),
    ...route(outside),
  ] : spec.id==='return_to_seat' ? [
    ...route([.96,0,-.245]),...route('seat_approach'),skill('sit_down'),skill('take_pen_if_required'),skill('resume_activity'),
  ] : [skill('peek_from_edge')];
  return {id:spec.id,title:spec.zh,version:2,fixture:leaving?'study_room':'study_room_outside',
    root:{type:'sequence',children}};
}

export function registerEdgePeek(registry) {
  registry.register({
    id:'peek_from_edge',zh:'从画框边探头',category:'posture',timeout:4,
    resources:['head','gaze','pelvis','torso','root'], cancelPolicy:'at_safe_point',
    breakdowns:[{
      id:'look', nominalDur:2.08,minDur:2.08,
      drive({legIk,P},u) {
        const bell=x=>Math.sin(Math.PI*Math.max(0,Math.min(1,x)))**2;
        const lean=bell((u-0.10)/0.84);
        const look=bell(u/0.94);
        P.gaze.set(0,1.4,2.15);
        P.head.y-=0.36*look;
        P.head.z+=0.35*look;
        P.lean.z+=0.60*lean;
        legIk.rootPos.x=outside[0]-0.135*lean;
        P.blink=false; P.lid=0; P.eyesWide=true; P.fixate='lock'; P.expr.happy=0;
      },
    }],
    terminal:{stabilityTicks:2,predicate:()=>true,commit({emitFact}){emitFact('back_outside',{});}},
  });
}
