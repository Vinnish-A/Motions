// 扒框的右手直接探进洞口。只占用关卡已有的近身停顿，起步、抓获或换场立即交还。
import {Vector3} from 'three';
import {rollForearm} from './wraith-v2-presence.js';
import {lowerHipForFoot} from './wraith-v2-walk.js';

const v=(x,y,z)=>new Vector3(x,y,z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function ease(x,a,b){
  const u=clamp((x-a)/(b-a),0,1);
  return u*u*(3-2*u);
}

export function doorReach(S,m,state,distance,timer){
  if(m.peek)S.frame=m.peek;
  if(m.mode!=='chase'||m.peek||m.grip||m.whisper||m.stair||m.onStairs||m.speed>.06||timer<=.001)return null;
  if(S.id==='wraith_reach')return S.reach;
  const frame=S.frame;
  if(S.id!=='doorway_half_face'||!frame||S.t<.43||timer<.76||distance>2.1)return null;
  const {along,out,hand}=frame;
  const depth=along==='x'?'z':'x';
  // 玩家必须在门的另一面，且处于洞口内侧。不要追向墙后的声音。
  const side=out*(hand[along]-state['p'+along]);
  if(side<.03||side>1.1||(hand[depth]-m[depth])*(state['p'+depth]-hand[depth])<=0)return null;
  return {side:frame.side,nearest:distance,last:distance,fall:null};
}

export function wraith_reach(p){
  const {b,S,t,eye,dist3D}=p,r=S.reach,s=r.side;
  // 伸至尽头才会失衡。玩家没有抽身或在远处提前折返，只扣空再松开。
  r.nearest=Math.min(r.nearest,dist3D);
  if(r.fall==null && t>=.185 && t<=.405 && r.nearest<1.37 && dist3D-r.nearest>.12){
    // 跨帧估算脱手时刻，低帧率下仍留出完整的撑地时间。
    const retreat=dist3D-r.last;
    r.fall=Math.max(.185,t-(retreat>0 ? p.dt*clamp((dist3D-r.nearest-.12)/retreat,0,1) : 0));
  }
  r.last=dist3D;
  const age=r.fall==null?0:(t-r.fall)*.60/(.90-r.fall);
  const close=ease(t,.19,.32);
  const release=ease(t,.32,.54);
  const recover=r.fall==null?ease(t,.51,.89):ease(age,.30,.59);
  const thrust=1-recover;
  const slip=close*(1-ease(t,.355,.65));
  const drop=ease(age,0,.248)*(1-ease(age,.32,.57));
  const fold=ease(age,.027,.257)*(1-ease(age,.31,.54));
  const cross=s>0?1:0;
  const lean=1-ease(t,cross ? .72 : .755,.91);
  const ground=v(s*(cross ? .405 : .526),.046,cross ? .48 : .32);
  // 右腿和左前掌接住身体，膝先弯，肩随后栽下。双足不跟着手滑过门槛。
  const clearance=(1-cross)*ease(t,.25,.38)*(1-ease(t,.755,.90));
  const withdraw=cross*ease(t,.65,.765)*(1-ease(t,.805,.91));
  p.hip(s*((cross ? .211 : .229)*lean+.056*clearance),.863-.083*thrust-.355*drop,.112*thrust+.036*drop-.121*withdraw);
  b.turn('hips',.06+.14*thrust+.32*drop,.19*s*lean,-s*.045*thrust);
  b.turn('spine',.065+.19*thrust+.12*slip+(.51+.16*(1-cross))*fold,.29*s*lean,-s*(.22*lean+(.255+.175*cross)*fold));
  b.turn('chest',.038+.095*thrust+.05*slip+.54*fold,.15*s*lean+.15*thrust,-s*(.095*lean+.147*fold));
  b.turn('shoulderR',0,.12+.34*thrust,.078-.14*drop);
  b.turn('shoulderL',0,-.071-.16*thrust,-.11-.09*drop);
  // 反侧出手时肩较高。先用膝盖多吃掉剩余臂展，不能伸长手臂或按计时器补响。
  if(fold){
    const arm=b.at('upperArmR').sub(ground);
    const excess=arm.y-Math.sqrt(Math.max(0,.412**2-arm.x**2-arm.z**2));
    p.hips.position.y-=clamp(excess,0,.014)*ease(fold,.6,1);
  }
  const left=v(.088,.101,-.065),right=v(-.104,.101,.047);
  lowerHipForFoot(p,'L',left);
  lowerHipForFoot(p,'R',right);
  p.foot('L',left.x,left.y,left.z,0,.07,v(.16+s*(.99*lean+.45*drop),.52*drop,1));
  p.foot('R',right.x,right.y,right.z,0,-.17,v(-.16+s*(1.05*lean+.45*drop),0,1));
  const trail=(1-cross)*ease(t,.635,.765)*(1-ease(t,.765,.90));
  const avoid=(1-cross)*ease(age,.062,.19)*(1-ease(age,.433,.53));
  // 反向回身时先让左肘离开衣摆，再放下大臂。
  b.face('upperArmL',.07+.57*thrust+.31*drop+.29*trail+.67*(1-cross)*thrust-2.28*avoid,
    0,-1.27+(.23*cross+.45*(1-cross))*thrust+.12*avoid+.175*clearance+.06*trail);
  p.look(.035+.17*slip+.46*fold,-.08+s*.12*thrust);
  S.want.brow=.23+.29*slip;
  S.want.lids=.11+.32*fold;
  S.want.jaw=.069+.45*thrust-.23*slip;
  const sh=b.at('upperArmR');
  // 指尖去够她眼前的持笔手。扣拢后不再追着玩家拐弯。
  if(!r.aim||t<.23){
    r.aim=eye.clone();
    r.aim.x=clamp(r.aim.x+.06,-.65,.65);
    r.aim.y-=.27;
  }
  const reach=r.aim.clone().sub(sh).setLength(.43).add(sh);
  const wrist=sh.clone().add(v(-.108,-.415,.021));
  const catchUp=1-ease(t,.32,.76);
  wrist.lerp(reach,catchUp);
  const brace=ease(age,0,.255)*(1-ease(age,.335,.56));
  wrist.lerp(ground,brace);
  // 收手时先绕回门棱后再落到身侧。以真腕点约束混合后的手，避免肘部翻过半圈时划穿中柱。
  const edge=b.local(v(S.frame.hand.x,S.frame.hand.y,S.frame.hand.z));
  const clear=ease(wrist.z,.035,edge.z);
  wrist.x+=s*clear*Math.max(0,.096-s*(wrist.x-edge.x));
  const pole=v(-.74,-.69+.96*brace,-.42);
  // 先把腹部撤到墙后，掌心从身前绕回右侧，最后垂下。
  const home=ease(t,.655,.866);
  // 长臂横过中柱前先收腕，给仍然张开的食指留出纵深。
  wrist.lerp(v(p.hips.position.x-.256,1.02,.078),home*cross*(1-ease(t,.848,.91)));
  wrist.z+=withdraw*Math.max(0,.105-wrist.z);
  pole.x-=.66*withdraw;
  pole.z+=.45*withdraw;
  b.limb('upperArmR','lowerArmR','handR',wrist,pole);
  const dir=b.at('handR').sub(b.at('lowerArmR')).normalize().lerp(v(0,.17,1),brace);
  const palm=v(.96,.04,.18).lerp(v(.76,.64-.97*ease(t,.15,.38),-.12),catchUp).lerp(v(0,-1,0),brace);
  b.hand('R',dir,palm);
  b.fingers('R',(.32-.26*catchUp+1.14*close*(1-release))*(1-brace),.046+.14*catchUp*(1-close)+.067*brace);
  rollForearm(p);
  S.bracing=brace>.92;
  if(S.fade){
    p.contactTime=.215;
    p.constrain=r.arm(wrist,pole,v(s*.061,-.055*cross,.052),v(-.15*cross,cross ? .03 : -.25,.17+.02*cross));
  }
}
