import { chair } from './slow-room.js';

function clip(name,zh,duration,run,end){
  return {name,zh,group:'story',layer:'body',hands:'both',pen:'free',
    interruptible:false,dur:()=>duration,run(c){
      Object.assign(c.P,{still:1,blink:false,noise:0,breath:0,headFollow:0});
      run(c);
    },end};
}
export const slowHorror=[
  clip('act4_empty_turn','空椅转正下陷',30,c=>{
    c.saved('turn',()=>chair(c))(c);
    c.emit(20,'chair_scratch');
  },c=>c.inst.params.turn?.close(c.completed)),
];
