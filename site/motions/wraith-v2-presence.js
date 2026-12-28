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
function rollForearm({b,S}) {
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
  const chin=rise(offer,.32,.71),reach=rise(offer,.43,.93);
  const drift=.65*Math.sin(.91*p.now+.43)+.35*Math.sin(1.67*p.now);
  p.hip(-.014+.003*drift-.012*reach,.863-.012*chin,-.02+.042*reach);
  b.turn('hips',.04,-.053+.03*reach,-.036);
  b.turn('spine',.105-.052*up+.076*reach,.086-.18*listen-.08*reach,.103-.126*chin);
  b.turn('chest',.085-.04*up+.04*reach,-.11+.14*reach,-.018+.02*drift-.07*chin);
  b.turn('shoulderL',0,-.11-.23*chin,-.054+.116*chin);
  b.turn('shoulderR',0,.089+.116*reach,.035-.09*reach);
  planted(p);
  // 视线先落到玩家拿笔的右手，头再抬。第一次对焦后不再跟随手腕。
  const pen=rise(offer,0,.16)*(1-rise(offer,.2,.42));
  p.eye.x+=pen*.21;
  p.eye.y-=pen*.85;
  p.look(.67-.53*up-.091*snap+.012*drift,
    -.27-.144*listen+.28*up-.226*chin,.48+.52*up);
  b.turn('upperArmL',-.055-.78*chin,-.08,-1.27+.14*chin);
  const wrist=b.at('upperArmR').add(v(-.094,-.415,.021));
  wrist.lerp(v(-.241,1.17,.459),reach);
  wrist.x-=.058*Math.sin(reach*Math.PI);
  const roll=rise(offer,.39,.74);
  right(b,wrist,v(-.68,-1,-.32),v(1-roll,roll,.18-.22*roll),
    .25-.17*reach+.16*rise(offer,.89,1),.061+.046*reach);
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
  const reach=rise(t,.015,.33),hook=rise(t,.24,.49);
  const show=rise(t,1.24,2.46),read=rise(t,2.12,2.58),cross=s>0?1:0;
  const anchor=v(hand.x,hand.y,hand.z);
  const through=along==='x'?'z':'x';
  const forward=Math.sign(hand[through]-b.ch.root.position[through]);
  anchor[along]-=out*.007;
  anchor[through]+=forward*.032;
  const grip=b.local(anchor);
  grip.y-=.057*rise(t,.4,1.19);
  const advance=clamp((grip.z-.43)*1.16,0,.245);
  const twist=.54*cross*reach;
  p.hip(s*(.018+.024*show),.864-.14*advance,-.012+advance*.6);
  b.turn('hips',.056,twist*.28,0);
  b.turn('spine',.081+advance*.82,twist*.44,-s*(.036+.33*show));
  b.turn('chest',.048+.04*read,twist*.28,-s*.17*show);
  b.turn('shoulderR',0,.16+.35*reach,-.017);
  b.turn('upperArmL',-.01,-.053,-1.25);
  planted(p);
  p.look(.31-.15*show-.093*read,-s*(.14+.25*show-.14*read));
  const start=b.at('upperArmR').add(v(-.138,-.304,.077));
  const wrist=grip.clone().add(v(s*.06,-.065,-.096));
  const pole=v(s*.78,-.66,-.57);
  const wall=v();wall[along]=out;
  const palm=b.local(anchor.clone().add(wall)).sub(b.local(anchor)).normalize();
  const curl=.2+.45*hook+.06*read;
  const hooked=rise(t,.205,.43);
  const correction=v(),target=grip.clone().add(v(s*.048*(1-hooked),0,0));
  // 沿门框滑动时扭身会改变指尖相对腕骨的偏移，用中指末节重新找腕部落点。
  for(let i=0;i<6;i++){
    right(b,wrist,pole,palm,curl);
    const tip=b.at('mid3R');
    tip.add(tip.clone().sub(b.at('mid2R')).setLength(.023));
    correction.subVectors(target,tip);
    if(correction.lengthSq()<1e-7)break;
    wrist.addScaledVector(correction,.74);
  }
  right(b,start.lerp(wrist,reach),pole,palm,curl);
  rollForearm(p);
  S.want.whisper=.085+.19*read;
  S.want.jaw=.043+.105*read;
}

// 真门推开的一秒。她从肩旁探入，以门边为目标，跨过门槛立刻退出。
export function whisper(p){
  const {b,S,m,t,eye}=p,progress=m.pushProgress??Math.min(1,t);
  const lean=rise(progress,.025,.52),reach=rise(progress,.14,.7);
  const burst=rise(progress,.06,.3)*(1-.72*rise(progress,.44,.48)+.72*rise(progress,.53,.59));
  const tremor=Math.sin(13*2*Math.PI*t)*burst;
  const angle=clamp(Math.atan2(eye.x,eye.z),-.96,.96);
  p.hip(-.003,.891+.005*lean,-.018+.042*lean);
  p.torso(.103+.14*lean,angle*.5,.065);
  b.turn('chest',.061+.08*lean,angle*.28,.015*tremor);
  b.turn('shoulderR',0,.22*reach,-.04);
  b.turn('upperArmL',.02,-.05,-1.3);
  planted(p);
  p.look(.113-.04*lean+.021*tremor,-.15-.117*lean+.026*tremor,.79);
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
