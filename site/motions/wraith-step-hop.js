// CMU 104_14 的 320/380/410 帧：左脚迈出、同脚再落、右脚迈出。
// 路程由关卡给。每个长短拍走 98 cm，收拍后把当前脚位还给快步。
import {Vector3} from 'three';
import {freeRight,lowerHipForFoot} from './wraith-v2-walk.js';

const beat=.98;
const {PI,sin,cos}=Math;
function ease(x,a,b){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

export function skipping(m,S,distance){
  if(m.onStairs||m.mode!=='chase'||m.speed<1.9||!m.losDuration)return false;
  if(S.id==='step_hop')return S.walk.beats<S.walk.end-.06;
  // 先走出一步。等快步的前脚踩实再借它起跳，不在转弯或扑抓前起跳。
  return S.id==='glide' && m.losDuration>.27 && m.losDuration<.95 &&
    distance>4.65 && (S.walk.phase*2)%1<.11;
}

function footPose(p,w,side,q,sign,amplitude){
  const {b,S}=p, pivot=b.ch.modelPivot;
  const f=w.feet[side],active=q<1;
  const u=q%1;
  const first=active && u<.32, second=active && u>=.68;
  const x=.062*sign;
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
    pitch=.34*ease(u,.12,.39)*(1-ease(u,.48,.77))+.26*ease(u,.86,1);
    clear=.058*amplitude*sin(PI*(u-.32)/.36)*(first||second?0:1);
  }else{
    // 非承重腿先把脚跟折向身后，随后膝盖带脚前送，最后伸小腿。
    const fold=ease(u,0,.36),reach=ease(u,.21,.95);
    point.lerp(b.local(mark(.224,u-1)),.24*fold+.76*reach);
    point.x+=sign*.046*sin(PI*u);
    pitch=.26+.63*fold-.89*ease(u,.52,.99);
    clear=amplitude*.156*ease(u,0,.34)*(1-ease(u,.56,1));
    f.yaw=S.facing;
  }
  // 绕脚掌滚动。若锁住踝点再旋转，趾尖在蹬地时会倒滑约三厘米。
  const forward=.083*sin(pitch)+.139*(1-cos(pitch));
  point.z+=forward;
  point.y=.10065+.139*sin(pitch)-.083*(1-cos(pitch))+clear;
  const twist=f.yaw-S.facing;
  lowerHipForFoot(p,side,point);
  return {side,point,pitch,yaw:twist+.052*sign};
}

export function step_hop(p){
  const {b,S,m}=p;
  let w=S.walk;
  if(w?.id!=='step_hop'){
    const lead=w && w.phase%1>=.5?'R':'L';
    const feet={};
    for(const [i,side] of ['L','R'].entries()){
      const anchor=S.feet?.[i].point??b.ch.modelPivot.localToWorld(new Vector3(i?-.062:.062,.10065,i?-.26:.224));
      feet[side]={anchor,yaw:S.facing,strike:side===lead?0:-1};
    }
    const start=Math.max(0,(.224-b.local(feet[lead].anchor).z)/beat);
    // 长直道多留一跳，让她走到近处；短距离至少一左一右，给近扑留落脚。
    const end=Math.min(m.losDuration<.53?5:4,Math.floor((p.dist3D-2.55)/beat));
    w=S.walk={id:'step_hop',feet,lead,step:w?.step??0,hurry:1,beats:start,end};
  }else w.beats+=m.travel/beat;
  const q=w.beats+(w.lead==='L'?0:1),u=q%1;
  const a=PI*q, weight=sin(a+.19), pulse=sin(PI*u)**2;
  // 第一个小跳轻，第二个放开。髋顶稍迟于手肘，落回原脚时再屈一次膝。
  const amplitude=.88-.12*cos(PI*w.beats);
  const bounce=amplitude*ease(u,.09,.505)*(1-ease(u,.505,.80));
  const high=.844+.111*bounce-.021*sin(PI*ease(u,0,.19))-.019*sin(PI*ease(u,.65,.96));
  p.hip(.033*weight,high,-.013);
  b.turn('hips',.015,-.139*cos(a+.15),.07*weight);
  b.turn('spine',.023-.042*bounce,.176*cos(a+.32),-.104*weight);
  b.turn('chest',.018,.117*cos(a+.46),-.034-.049*weight);
  b.turn('shoulderL',0,-.035+.118*cos(a+.42),-.076+.04*weight);
  b.turn('shoulderR',0,.065*cos(a+.37),.034-.077*weight);
  const legs=[footPose(p,w,'L',q%2,1,amplitude),footPose(p,w,'R',(q+1)%2,-1,amplitude)];
  for(const {side,point,pitch,yaw} of legs)p.foot(side,point.x,point.y,point.z,pitch,yaw);
  const sweep=cos(a+.60);
  b.face('upperArmL',.08+.49*sweep,0,-1.22+.16*pulse);
  freeRight(b,-.08+.51*sweep,.81+1.04*cos(a+.31),.33+.14*pulse,
    -.12*weight,.76+.12*sweep);
  p.look(.024-.062*bounce,-.058-.105*sin(a-.46));
  S.want.jaw=.067+.035*pulse;
}
