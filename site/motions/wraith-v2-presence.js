// +X 是寞寞自己的左边。左肘以下始终由被动摆臂解算。
import {Quaternion,Vector3} from 'three';

const v = (x,y,z) => new Vector3(x,y,z);
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
function rise(x,a,b) {
  const u = clamp((x-a)/(b-a),0,1);
  return u*u*(3-2*u);
}

function onToe(p,heel) {
  p.S.heel=heel;
  p.foot('R',-.104,.101,.089,0,-.17);
  // 踝绕前掌滚向趾尖。三个支点取原配裸足相对脚踝的高度和前伸量。
  const pitch=.43*heel,c=Math.cos(pitch),s=Math.sin(pitch);
  const y=.015+Math.max(.086*c+.077*s,.082*c+.138*s,.078*c+.150*s);
  const forward=.082*s+.138*(1-c);
  p.foot('L',.088+forward*Math.sin(.07),y,-.065+forward*Math.cos(.07),pitch,.07,v(.15-.58*heel,0,1));
}

export function settleStance(p,from,u){
  // 重心交给右腿，脚跟落下比手掌晚。接笔时保持在前掌上，不用先落地再踮一次。
  const heel=p.S.heel;
  const k=rise(u,heel<from ? .14 : 0,1);
  onToe(p,from+(heel-from)*k);
}

function planted(p) {
  p.S.heel=0;
  p.foot('L', .088,.101,-.065,0,.07);
  p.foot('R',-.104,.101, .089,0,-.17);
}

const sway=now=>.65*Math.sin(.91*now+.43)+.35*Math.sin(1.67*now);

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

// 两肩同一拍朝前送。她还在等玩家把笔放进手里，没察觉左手垂在肘下。
function askForPen(p){
  const {b,S,m}=p,t=m.offer;
  // 从背后绕出手掌时，先侧提右肘，让小指沿裤子外侧画弧。提前转追时由实姿接走。
  if(S.fade){
    p.constrain=k=>{
      const arm=b.B('upperArmR');
      const axis=v(0,0,1).applyQuaternion(b.ch.modelPivot.getWorldQuaternion(new Quaternion()));
      const outward=new Quaternion().setFromAxisAngle(axis,-.161*Math.sin(Math.PI*k)**2);
      b.setWorld(arm,arm.getWorldQuaternion(new Quaternion()).premultiply(outward));
    };
  }
  const drift=sway(p.now);
  const meet=rise(t,.025,.33);
  const lift=rise(t,.23,.59);
  const send=rise(t,.49,.76);
  const back=rise(t,.76,.92);
  const wait=rise(t,.88,1);
  const buoy=Math.sin(p.now*2.6)*wait;
  const dip=Math.sin(Math.PI*meet);
  const tilt=rise(t,.43,.81)-.23*back;
  const lean=rise(t,.11,.7)-.21*back;
  const shift=rise(t,.13,.64)-.16*back;
  p.hip(-.014+.003*drift-.055*shift,.882-.019*dip+.009*shift,-.012+.054*lean);
  b.turn('hips',.04,-.053+.11*shift,-.036-.04*shift);
  b.turn('spine',.020+.032*dip+.038*send,.086-.13*lean,.054+.055*shift);
  b.turn('chest',.034-.048*lift+.042*send,-.11+.142*meet,-.045+.02*drift+.062*tilt);
  b.turn('shoulderL',0,-.11-.113*meet-.065*send,-.085+.055*lift);
  b.turn('shoulderR',0,.089+.156*meet+.09*send,-.055+.073*lift);
  onToe(p,shift);
  p.look(.23-.228*rise(t,0,.32)-.048*Math.sin(Math.PI*lift)+.039*back+.012*drift,
    -.096+.138*meet+.218*tilt+.017*buoy,.48+.52*meet);

  // 左大臂随右掌一起抬到两肘接近齐平，等笔时略回落。肘下仍由重力带动。
  b.face('upperArmL',.036-.29*meet-.49*lift-.17*send+.073*back-.016*dip,0,
    -1.30-.12*meet-.087*lift-.044*send+.009*back);

  // 右掌仍沿原来的弧线捧到下巴前，偏头等人时略收回。
  const wrist=b.at('upperArmR').add(v(-.108,-.415,.021));
  wrist.lerp(v(-.071-.052*shift+.003*back,.94+.317*lift-.038*send+.021*back+.006*buoy,
    .201+.072*lift+.133*send-.041*back+.006*buoy),meet);
  wrist.x-=.04*dip+.028*rise(t,.16,.305)*(1-rise(t,.326,.542));
  wrist.z+=.054*dip;
  b.limb('upperArmR','lowerArmR','handR',wrist,v(-.68+.09*meet,-1,-.32-.32*lift));
  const along=b.at('handR').sub(b.at('lowerArmR')).normalize();
  const palm=v(1,0,.18).lerp(v(.39,.96,-.20),rise(t,.07,.375));
  const open=rise(t,.23,.55);
  const curl=rise(t,.69,.815)-.73*rise(t,.82,.956);
  b.hand('R',along.lerp(v(.226,.19,.97).normalize(),open),palm);
  b.fingers('R',.32-.16*open+.16*curl,.06-.019*open);
  rollForearm(p);
  S.want.brow=.27-.19*lift+.085*back;
  S.want.lids=.115*(1-meet)+.16*Math.sin(Math.PI*back);
  S.want.whisper=.08;
  S.want.jaw=.053+.095*lift-.053*send+.018*buoy;
}

// 站定和被注视共用起势。普通对视不会伸手。
function watch(p) {
  const {b,S}=p,g=S.gaze;
  const up=.29*rise(g,.03,.28)+.35*rise(g,.34,.63)+.36*rise(g,.74,.82);
  const snap=rise(g,.72,.81)-rise(g,.81,.95);
  const listen=rise(g,.21,.54)*(1-rise(g,.71,.86));
  const drift=sway(p.now);
  p.hip(-.014+.003*drift,.882,-.012);
  b.turn('hips',.04,-.053,-.036);
  b.turn('spine',.020-.014*up,.086-.18*listen,.054);
  b.turn('chest',.034-.024*up,-.11,-.045+.02*drift);
  b.turn('shoulderL',0,-.11,-.085);
  b.turn('shoulderR',0,.089,-.055+.085*up);
  planted(p);
  p.look(.23-.17*up-.074*snap+.012*drift,-.096-.168*listen+.106*up,.48+.52*up);
  b.face('upperArmL',.036,0,-1.30);
  right(b,b.at('upperArmR').add(v(-.108,-.415,.021)),v(-.68,-1,-.32),v(1,0,.18),.32,.06);
  S.want.brow=.27+.18*listen;
  S.want.lids=.115*(1-up);
  rollForearm(p);
  S.want.whisper=.08+.14*listen;
  S.want.jaw=.053+.068*up+.18*snap;
}

export function still(p){ watch(p); }
export function lift(p){ if(p.m.offer>0)askForPen(p); else watch(p); }

// 她先看过来，再把右手背到身后，踮起左脚等一会儿。左手仍垂在身侧。
export function heel_peek(p) {
  const {b,S}=p,t=p.t%4,drift=sway(p.now);
  const look=rise(t,0,.46)-rise(t,3.24,3.95);
  const weight=rise(t,.15,.98)-rise(t,2.63,3.51);
  const heel=rise(t,.44,1.07)-rise(t,2.52,3.10);
  const tilt=rise(t,.76,1.27)-rise(t,1.93,2.61);
  const tuck=rise(t,.41,1.13)-rise(t,2.37,3.08);
  p.hip(-.014+.003*drift-.067*weight,.882+.005*heel,-.012+.057*weight);
  b.turn('hips',.04,-.053+.15*weight,-.036-.034*weight);
  b.turn('spine',.020-.065*weight,.086-.16*weight,.054+.084*weight);
  b.turn('chest',.034+.114*tilt,-.11-.14*tuck,-.045+.02*drift+.046*tilt);
  b.turn('shoulderL',0,-.11,-.085+.032*tilt);
  b.turn('shoulderR',0,.089-.25*tuck,-.055-.086*tilt);
  onToe(p,heel);
  p.look(.23+.012*drift-.196*look,-.096+.108*look+.245*tilt,.48+.52*look);
  b.face('upperArmL',.036-.10*weight,0,-1.30+.076*weight);
  const out=Math.sin(Math.PI*tuck);
  const wrist=b.at('upperArmR').add(v(-.108-.070*out+.177*tuck,-.415+.107*tuck,.021-.163*tuck-.037*out));
  right(b,wrist,v(-.68,-1,-.32-.54*tuck),v(1-tuck,0,.18+.82*tuck),.32-.17*out,.06+.048*out);
  rollForearm(p);
  S.want.brow=.27-.12*look;
  S.want.lids=.115*(1-look);
  S.want.whisper=.08;
  S.want.jaw=.053+.052*tilt;
}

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
  // 贴着中柱转入时先收肘。跑步前摆的手要让过柱面，不能在扣指前多刮一次墙。
  if(close && cross && S.gather){
    const axis=v(0,1,0).cross(v().setComponent(through==='x'?0:2,forward));
    p.constrain=()=>{
      const tuck=.34*close*rise(t,0,.114)*(1-rise(t,.133,.29));
      const arm=b.B('upperArmR');
      b.setWorld(arm,arm.getWorldQuaternion(new Quaternion()).premultiply(new Quaternion().setFromAxisAngle(axis,tuck)));
    };
  }
  const grip=b.local(anchor);
  // 柱面纵向连续。沿用原来的胸口扣框高度，够到侧棱再下划，
  // 以免高个子在探身前伸直手臂仍够不着，探出时指尖又跳下去。
  grip.y=Math.max(grip.y,1.10)-.057*rise(t,.4,1.19);
  const advance=clamp((grip.z-.43)*1.16,0,.245);

  // 斜看门框时，探脸前先把重心送近，手指沿同一个落点滑下去。
  const lean=.042*rise(grip.z,.63,.70)*rise(t,.5,1.2);
  // 靠近门框时从胯部送出重心，让眼睛越过墙边。远处斜够仍需保留臂展。
  const stretch=show*close;
  const leanIn=stretch*(1-rise(p.eye.length(),2.4,4.0));
  const twist=.54*cross*reach;
  // 右侧门洞的前臂挡在身前，探脸时让胸口退开，保持指尖原来的支点。
  p.hip(s*(.018+.024*show+(.171-.033*cross)*stretch),.864-.14*advance-.025*stretch-.052*leanIn,
    -.012+advance*.6+lean+(.054+.04*cross)*leanIn+.012*cross*stretch-.121*close*rise(t,0,.23)*(1-.95*show));
  b.turn('hips',.056,twist*.28,0);
  b.turn('spine',.081+advance*.82+.12*stretch+.42*leanIn+.11*cross*stretch,twist*.44,-s*(.036+.33*show+.19*stretch));
  b.turn('chest',.048+.04*read,twist*.28,-s*.17*show);
  b.turn('shoulderR',0,.16+.35*reach-1.5*cross*leanIn,-.017);
  b.turn('upperArmL',-.01,-.053,-1.25);
  // 门柱离得近，膝盖朝开口折，靠墙一侧的脚尖留在柱后。
  p.foot('L',.088,.101,-.065,0,.07,v(.16+s*close,0,1));
  p.foot('R',-.104,.101,.089-.042*close,0,-.17,v(-.16+s*1.05*close,0,1));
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
  // 扒框时肘在胸前或身体外侧。右肩越过棱边后，前臂仍需从外侧绕过衣身。
  pole.lerp(v(.55,-.15,.88),close*cross);
  pole.lerp(v(-.36,-.75,1),close*(1-cross));
  b.hand('R',fingers,palm);
  b.fingers('R',curl,.038);
  b.turn('thumb1R',.15,.069,.205);
  // 在当前指节姿势下量出腕到指尖的偏移。反解肘点后保持同一个掌向。
  const tip=b.at('mid3R');
  tip.add(tip.clone().sub(b.at('mid2R')).setLength(.023));
  const wrist=grip.clone().add(b.at('handR')).sub(tip);
  wrist.addScaledVector(palm,-.08*(1-rise(t,.32,.46)));
  wrist.addScaledVector(depth,-.30*(1-reach));
  start.lerp(wrist,reach);
  start.z+=.032*cross*close*Math.sin(Math.PI*reach);
  b.limb('upperArmR','lowerArmR','handR',start,pole);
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
  // 门棱是关卡里的固定落点。贴肩时让髋部下沉，把眼睛送到耳侧，
  // 双脚仍由原来两个支点承重。离开门口即交回别的动作。
  const edge=m.doorEdge && b.local(v(m.doorEdge.x,m.doorEdge.y,m.doorEdge.z));
  const lower=edge ? clamp(1.262-edge.y,0,.16) : 0;
  p.hip(-.003,.891+(.005-lower)*lean,-.018+(.042-.15*lower)*lean);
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
  if(edge)target.lerp(edge,1-rise(Math.hypot(edge.x,edge.z),.43,.53));
  wrist.lerp(target,reach);
  wrist.z+=.13*Math.sin(Math.PI*reach);
  // 右肘向外绕过太阳穴，搭到门边时别用前臂遮住眼睛。
  const pole=v(.43,-.77,-.5).lerp(v(-1,-.4,.28),edge ? reach : 0);
  right(b,wrist,pole,v(1-reach,-reach,.11),.28+reach*.29);
  rollForearm(p);
  S.want.whisper=.17+.12*lean+.27*burst+.26*tremor;
  S.want.jaw=m.voiceLevel===undefined ? .1+.31*burst-.28*tremor : .05+.58*m.voiceLevel;
}
