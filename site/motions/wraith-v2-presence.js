// +X 是寞寞自己的左边。左肩能抬，肘以下始终交给被动摆臂解算。
import {Vector3} from 'three';

const v = (x,y,z) => new Vector3(x,y,z);
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
function rise(x,a,b) {
  const u = clamp((x-a)/(b-a),0,1);
  return u*u*(3-2*u);
}

function planted(p) {
  p.foot('L', .088,.101,-.065,0,.07);
  p.foot('R',-.104,.101, .089,0,-.17);
}

// 手指沿着小臂，靠肘和前臂旋转来翻掌。
function right(b,wrist,pole,palm,curl,spread=.075) {
  b.limb('upperArmR','lowerArmR','handR',wrist,pole);
  const along=b.at('handR').sub(b.at('lowerArmR')).normalize();
  b.hand('R',along,palm);
  b.fingers('R',curl,spread);
}

// 四元数相反时姿势相同。分摊旋转前沿用最接近上一帧的半角，避免突然翻腕。
export function rollForearm({b,S}) {
  // 翻掌时前臂分担旋转。单靠腕骨拧半圈会使掌根缩成一根细线。
  const fore=b.B('lowerArmR'),hand=b.B('handR'),axis=hand.position.clone().normalize();
  const rest=n=>b.ch.worldRestQuats[b.ch.boneIndexByName[n]];
  const turn=hand.quaternion.clone().multiply(rest('handR').clone().invert()).multiply(rest('lowerArmR'));
  const twist=axis.dot(v(turn.x,turn.y,turn.z));
  let angle=Math.atan2(twist,turn.w);
  const last=S.rollAction===S.id ? S.forearmAngle : 0;
  angle+=Math.PI*Math.round((last-angle)/Math.PI);
  S.rollAction=S.id;
  S.forearmAngle=angle;
  const roll=turn.setFromAxisAngle(axis,angle);
  fore.quaternion.multiply(roll);
  hand.quaternion.premultiply(roll.invert());
}

// 站定和被注视用同一个起势。第一次见面复用同桌时左手托腮、右手要笔的节奏。
// 她想托腮时左肘只抬到腰前，小臂自然荡下去。普通对视不重复要笔。
function watch(p) {
  const {b,S,m}=p, offer=m.offer??0;
  const g=offer>0 ? rise(offer,.035,.61) : S.gaze;
  const up=.29*rise(g,.03,.28)+.35*rise(g,.34,.63)+.36*rise(g,.74,.82);
  const snap=rise(g,.72,.81)-rise(g,.81,.95);
  const listen=rise(g,.21,.54)*(1-rise(g,.71,.86));
  // 看见笔时她照旧想托腮。脸先往左手靠，肘下却垂着，空等一拍才换右手。
  const chin=rise(offer,.17,.47)*(1-.91*rise(offer,.51,.76));
  const glance=rise(offer,.40,.53)*(1-rise(offer,.55,.72));
  const reach=rise(offer,.54,.89);
  const falter=rise(offer,.88,1);
  const drift=.65*Math.sin(.91*p.now+.43)+.35*Math.sin(1.67*p.now);
  const guard=(1-up)*(1-reach);
  // 等人时先垂眼低头，腰背仍立着。托腮落空时才向伤臂俯过去。
  p.hip(-.014+.003*drift-.012*reach,.873-.01*chin,-.012+.034*reach);
  b.turn('hips',.04,-.053+.03*reach,-.036);
  b.turn('spine',.053-.014*up+.079*reach+.095*glance,.086-.18*listen-.08*reach,.054-.17*chin);
  b.turn('chest',.019-.009*up+.062*reach+.015*guard,-.11+.14*reach,-.045+.02*drift-.091*chin);
  b.turn('shoulderL',0,-.11-.2*chin,-.085+.164*chin);
  b.turn('shoulderR',0,.089+.116*reach,.035-.09*reach-.085*guard+.064*falter);
  planted(p);
  // 目光先落向笔，左手落下时再看肘边。仍然用关卡给的玩家位置对焦。
  const pen=rise(offer,0,.16)*(1-rise(offer,.2,.42));
  p.eye.x+=pen*.21+glance*.69;
  p.eye.y-=pen*.85+glance*1.34;
  p.look(.48-.42*up-.074*snap+.012*drift+.295*glance+.07*falter,
    -.096-.168*listen+.106*up-.292*chin-.156*reach,.48+.52*up);
  b.face('upperArmL',.036-1.23*chin,0,-1.30+.30*chin);
  const wrist=b.at('upperArmR').add(v(-.094,-.415,.021));
  wrist.lerp(v(-.218,1.175-.088*falter,.466-.074*falter),reach);
  wrist.x-=.068*Math.sin(reach*Math.PI);
  const roll=rise(offer,.52,.83);
  right(b,wrist,v(-.68,-1,-.32),v(1-roll,roll,.18-.22*roll),
    .32-.229*reach+.228*falter,.06+.037*reach-.036*falter);
  S.want.brow=.27+.18*listen+.38*glance+.25*reach;
  S.want.lids=.115*guard+.30*glance+.097*falter;
  rollForearm(p);
  S.want.whisper=.08+.14*listen;
  S.want.jaw=.053+.068*up+.18*snap;
}

export function still(p){ watch(p); }
export function lift(p){ watch(p); }

// 两个门框都伸右手。洞口在左边时先侧过肩，右手从胸前穿过去。
// 脸留在暗处，指节划完才从掌根上方探头。
export function peek(p) {
  const {b,S,m,t}=p,{side:s,hand,along,out}=m.peek;
  const reach=rise(t,.10,.43),hook=rise(t,.19,.39);
  // 先只露出一只眼，稍稍缩回，再把脸凑近右手。手指留在原处。
  const shy=rise(t,1.76,1.99)*(1-rise(t,2.04,2.42));
  const show=.78*rise(t,1.20,1.80)+.22*rise(t,2.02,2.50)-.21*shy;
  const read=rise(t,2.12,2.58),cross=s>0?1:0;
  const anchor=v(hand.x,hand.y,hand.z);
  const through=along==='x'?'z':'x';
  const forward=Math.sign(hand[through]-b.ch.root.position[through]);
  anchor[along]-=out*.004;
  // 近处从门洞绕到面向玩家的棱边，先让过正面，再朝里扣。
  const close=1-rise(Math.abs(hand[through]-b.ch.root.position[through]),.29,.32);
  anchor[through]+=forward*(.041+.098*close*rise(t,.335,.435));
  const grip=b.local(anchor);
  grip.y-=.057*rise(t,.4,1.19);
  const advance=clamp((grip.z-.43)*1.16,0,.245);

  // 斜看门框时，探脸前先把重心送近，手指沿同一个落点滑下去。
  const lean=.042*rise(grip.z,.63,.70)*rise(t,.5,1.2);
  // 靠近门框时从胯部送出重心，让眼睛越过墙边。远处斜够仍需保留臂展。
  const stretch=show*close;
  const leanIn=stretch*(1-rise(p.eye.length(),2.4,4.0));
  const twist=.54*cross*reach;
  p.hip(s*(.018+.024*show+(.06+.049*cross)*stretch),.864-.14*advance-.025*stretch-.052*leanIn,
    -.012+advance*.6+lean+.044*stretch+.12*leanIn+.062*cross*stretch);
  b.turn('hips',.056,twist*.28,0);
  b.turn('spine',.081+advance*.82+.12*stretch+.42*leanIn+.11*cross*stretch,twist*.44,-s*(.036+.33*show+.19*stretch));
  b.turn('chest',.048+.04*read,twist*.28,-s*.17*show);
  b.turn('shoulderR',0,.16+.35*reach-1.5*cross*leanIn,-.017);
  b.turn('upperArmL',-.01,-.053,-1.25);
  planted(p);
  p.look(.33-.13*show-.078*read+.106*shy,-s*(.12+.274*show-.10*read));
  S.want.brow=.21+.3*show+.17*shy;
  S.want.lids=.08*(1-read)+.145*shy;
  const start=b.at('upperArmR').add(v(-.138,-.304,.077));
  // 掌心朝向门框侧面，先移到洞口，再贴近。让拇指留在掌侧，避开门框正面。
  const wall=v(),axis=v();
  wall[along]=out;
  axis[through]=forward;
  const local=dir=>b.local(anchor.clone().add(dir)).sub(b.local(anchor)).normalize();
  const depth=local(axis);
  axis.y=.90;
  const palm=local(wall), fingers=local(axis);
  const curl=.24+.30*hook;
  const pole=fingers.clone().negate();
  // 肩越过手时把右肘让到身侧，避免肘点在折叠极限翻到另一边。
  pole.x+=.38*cross*stretch;
  b.hand('R',fingers,palm);
  b.fingers('R',curl,.038);
  b.turn('thumb1R',.15,.069,.205);
  // 在当前指节姿势下量出腕到指尖的偏移。反解肘点后保持同一个掌向。
  const tip=b.at('mid3R');
  tip.add(tip.clone().sub(b.at('mid2R')).setLength(.023));
  const wrist=grip.clone().add(b.at('handR')).sub(tip);
  wrist.addScaledVector(palm,-.08*(1-rise(t,.32,.46)));
  wrist.addScaledVector(depth,-.30*(1-reach));
  b.limb('upperArmR','lowerArmR','handR',start.lerp(wrist,reach),pole);
  b.hand('R',fingers,palm);
  rollForearm(p);
  S.want.whisper=.085+.19*read;
  S.want.jaw=.043+.105*read;
}

// 真门推开的一秒。她从肩旁探入，以门边为目标，跨过门槛立刻退出。
export function whisper(p){
  const {b,S,m,t,eye}=p,progress=m.pushProgress??Math.min(1,t);
  const lean=rise(progress,.025,.52),reach=rise(progress,.14,.7);
  const burst=rise(progress,.06,.3)*(1-.72*rise(progress,.44,.48)+.72*rise(progress,.53,.59));
  // 碎念短暂停顿时，头先低一下，手还搭在门边。声音按原时限继续。
  const catchBreath=rise(progress,.32,.49)*(1-rise(progress,.52,.77));
  const tremor=Math.sin(13*2*Math.PI*t)*burst;
  const angle=clamp(Math.atan2(eye.x,eye.z),-.96,.96);
  p.hip(-.003,.891+.005*lean,-.018+.042*lean);
  p.torso(.103+.14*lean,angle*.5,.065);
  b.turn('chest',.061+.08*lean,angle*.28,.015*tremor);
  b.turn('shoulderR',0,.22*reach,-.04);
  b.turn('upperArmL',.02,-.05,-1.3);
  planted(p);
  p.look(.127-.035*lean+.16*catchBreath+.017*tremor,-.14-.132*lean-.045*catchBreath+.017*tremor,.79);
  S.want.brow=.3+.29*lean;
  S.want.lids=.035+.37*catchBreath;
  const sh=b.at('upperArmR');
  const wrist=sh.clone().add(v(-.117,-.38,.095));
  const target=v(.113,1.48,.32);
  if(m.doorEdge){
    const edge=b.local(v(m.doorEdge.x,m.doorEdge.y,m.doorEdge.z));
    target.lerp(edge,1-rise(Math.hypot(edge.x,edge.z),.43,.53));
  }
  wrist.lerp(target,reach);
  wrist.z+=.13*Math.sin(Math.PI*reach);
  right(b,wrist,v(.43,-.77,-.5),v(1-reach,-reach,.11),.28+reach*.29);
  rollForearm(p);
  S.want.whisper=.17+.12*lean+.27*burst+.26*tremor;
  S.want.jaw=m.voiceLevel===undefined ? .1+.31*burst-.28*tremor : .05+.58*m.voiceLevel;
}
