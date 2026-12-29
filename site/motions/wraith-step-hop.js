// CMU 104_14 的 320/380/410 帧：左脚迈出、同脚再落、右脚迈出。
// 路程由关卡给。每个长短拍走 98 cm，收拍后把当前脚位还给快步。
import {Vector3} from 'three';
import {lowerHipForFoot} from './wraith-v2-walk.js';

const beat=.98;
const {PI,sin,cos}=Math;
function ease(x,a,b){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

// 玩家当面退开一小步，她才轻轻跟两下。转角、追远和再次起步都不重复。
export function skipping(m,S,distance){
  if(m.onStairs||m.mode!=='chase'||m.speed<1.9||!m.losDuration)return false;
  if(S.id==='step_hop')return S.walk.beats<1.94;
  return !S.skipped && S.retreat>.34 && S.id==='glide' && m.losDuration<1.72 &&
    distance>4.8 && distance<8.6 && (S.walk.phase*2)%1<.16;
}

function footPose(p,w,side,q,sign,amplitude){
  const {b,S}=p, pivot=b.ch.modelPivot;
  const f=w.feet[side],active=q<1;
  const u=q%1;
  const first=active && u<.32, second=active && u>=.68;
  const x=.059*sign;
  const scale=pivot.scale.x;
  const mark=(lead,elapsed)=>pivot.localToWorld(new Vector3(x,.10065,(lead-beat*elapsed)/scale));
  // 两个落点都在世界坐标中固定。离地后收脚向前，只在空中换落点。
  const strike=Math.floor(w.beats)*2+(second?1:0);
  if((first||second) && f.strike!==strike){
    f.strike=strike;
    f.anchor=second?mark(.053,u-.68):mark(.224,u);
    f.yaw=S.facing;
    w.step++;
    w.side=side;
  }
  f.planted=first||second;
  f.f=second?u-.68:u;
  f.support=active?.32:0;
  const point=b.local(f.anchor);
  let pitch,clear;
  if(active){
    const hop=ease(u,.32,.68);
    if(!first&&!second){
      point.lerp(b.local(mark(.053,u-.68)),hop);
      f.yaw=S.facing;
    }
    pitch=.31*ease(u,.13,.39)*(1-ease(u,.49,.76))+.28*ease(u,.81,1);
    clear=first||second?0:.053*amplitude*sin(PI*(u-.32)/.36)**1.45;
  }else{
    // 先折小腿再让膝盖赶上。脚跟往后外侧挑，过身时收窄，最后把脚尖抻开。
    const fold=ease(u,0,.336),reach=ease(u,.176,.96);
    point.lerp(b.local(mark(.224,u-1)),.163*ease(u,0,.48)+.837*reach);
    point.x+=sign*(.075*fold-.096*ease(u,.32,.69)+.021*ease(u,.69,1));
    pitch=.28+.71*fold-.99*ease(u,.375,.98);
    clear=amplitude*.292*fold*(1-ease(u,.276,.868));
    f.yaw=S.facing;
  }
  // 绕脚掌滚动。若锁住踝点再旋转，趾尖在蹬地时会倒滑约三厘米。
  const roll=.083*sin(pitch)+.139*(1-cos(pitch));
  const flick=active?0:ease(u,0,.283)*(1-ease(u,.283,.72));
  point.z+=roll-.132*flick;
  point.y=.10065+.139*sin(pitch)-.083*(1-cos(pitch))+clear;
  const twist=f.yaw-S.facing;
  const steer=active?0:sin(PI*u)**2;
  lowerHipForFoot(p,side,point);
  return {side,point,pitch,yaw:twist+sign*(.052+.13*steer),knee:new Vector3(sign*(.057-.157*steer),0,1)};
}

export function step_hop(p){
  const {b,S,m}=p;
  let w=S.walk;
  if(w?.id!=='step_hop'){
    const lead=w && w.phase%1>=.5?'R':'L';
    const feet={}, pivot=b.ch.modelPivot;
    // 起步时沿用快步的实脚。前伸距离和步长以米计，骨架局部坐标随身高缩放。
    const scale=pivot.scale.z;
    for(const [i,side] of ['L','R'].entries()){
      const anchor=S.feet?.[i].point??pivot.localToWorld(new Vector3(i?-.062:.062,.10065,(i?-.26:.224)/scale));
      feet[side]={anchor,yaw:S.facing,strike:side===lead?0:-1};
    }
    const start=Math.max(0,(.224-b.local(feet[lead].anchor).z*scale)/beat);
    S.skipped=true;
    w=S.walk={id:'step_hop',feet,lead,step:w?.step??0,hurry:1,beats:start};
  }else w.beats+=m.travel/beat;
  const q=w.beats+(w.lead==='L'?0:1),u=q%1;
  const a=PI*q, weight=sin(a+.14), sweep=sin(a+.36);
  // 一拍借力，一拍轻轻送出去。下沉、挑跟、腾空、落脚依次发生。
  const amplitude=.871-.113*cos(PI*w.beats);
  const bounce=amplitude*ease(u,.067,.465)*(1-ease(u,.465,.8));
  const bend=.014*sin(PI*ease(u,0,.288))+.017*sin(PI*ease(u,.615,1));
  p.hip(.041*weight,.844+.103*bounce-bend,-.009+.011*bounce);
  b.turn('hips',.024,-.139*cos(a+.14),.079*weight);
  b.turn('spine',.056-.035*bounce,.151*cos(a+.36),-.103*weight);
  b.turn('chest',.013,.114*cos(a+.54),-.034-.076*weight);
  b.turn('shoulderL',0,-.044-.12*sweep,-.087+.075*weight);
  b.turn('shoulderR',0,-.088*sweep,.033+.066*weight);
  const legs=[footPose(p,w,'L',q%2,1,amplitude),footPose(p,w,'R',(q+1)%2,-1,amplitude)];
  for(const {side,point,pitch,yaw,knee} of legs)p.foot(side,point.x,point.y,point.z,pitch,yaw,knee);
  // 肩先迈一步，手随后从衣摆外摆过去。腾空时略张臂，手指也跟着松开。
  const follow=sin(a-.14),open=sin(a-.27)**2;
  b.face('upperArmL',.116-.389*sweep,0,-1.252+.237*open);
  b.face('upperArmR',.157+.447*sweep,0,1.245-.395*open-.12*weight);
  b.face('lowerArmR',.675*follow-.589,0,1.488-.234*open-.239*follow);
  const fingers=b.at('handR').sub(b.at('lowerArmR'));
  fingers.applyAxisAngle(new Vector3(1,0,0),.088+.075*follow);
  b.hand('R',fingers,new Vector3(.9,-.42*open,.192));
  b.fingers('R',.461-.117*open-.099*follow,.047+.026*open);
  p.look(.048-.064*bounce,-.032-.169*sin(a-.65));
  S.want.jaw=.067+.035*open;
}
