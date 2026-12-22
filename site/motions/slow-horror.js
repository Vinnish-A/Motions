import { CLIPS } from '../stage/actions.js';
import { chair, ageing, double } from './slow-room.js';

function clip(name,zh,duration,run,end){
  return {name,zh,group:'story',layer:'body',hands:'both',pen:'free',
    interruptible:false,dur:()=>duration,run(c){
      Object.assign(c.P,{still:1,blink:false,noise:0,breath:0,headFollow:0});
      run(c);
    },end};
}
function take(c,start){
  if(c.t<start)return;
  const local=Object.create(c);
  Object.defineProperty(local,'t',{value:c.t-start});
  CLIPS.pen_take.run(local);
  c.at(start+.57,()=>{c.perf.penInHand=true;});
}
export const slowHorror=[
  clip('act4_empty_turn','空椅转正下陷',30,c=>{
    c.saved('turn',()=>chair(c))(c);
    c.emit(20,'chair_scratch');
  },c=>c.inst.params.turn?.close(c.completed)),
  clip('act3_wet_merge','湿透的来客坐进分身',23,c=>{
    c.saved('visitor',()=>double(c))(c);
    c.emit(.1,'drip_start');c.emit(19.6,'drip_stop');
    c.at(19.6,()=>c.inst.params.visitor.resume());
    take(c,20);if(c.t>=20.8)CLIPS.write.run(c);
  },c=>c.inst.params.visitor?.close()),
];
