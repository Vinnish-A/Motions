// 判死后才进入特写。动作、镜头和声音使用同一个播放时钟。
import {rollForearm} from './wraith-v2-presence.js';
import {Vector3} from 'three';
const v=(...a)=>new Vector3(...a);
const lift=(t,a,b)=>{
  const k=Math.min(1,Math.max(0,(t-a)/(b-a)));
  return k*k*(3-2*k);
};

export const frontGrab={duration:1.52,cues:[[0,'impact'],[1.12,'slam']]};
export const rearGrab={duration:2.62,cues:[[0,'embrace'],[.95,'crack'],[1.36,'fall'],[2.35,'reveal']]};

export function grabBeats(t,rear){
  const beat=(a,b)=>lift(t,a,b);
  if(rear)return {
    t,rear,wrap:beat(0,.24),hold:beat(.18,.68),lean:beat(.38,.88),
    twist:beat(.94,1.045),fall:beat(1.01,1.37),rebound:Math.sin(Math.PI*beat(1.36,1.54)),
    bend:beat(1.58,2.21),tilt:beat(1.89,2.25),
    slam:beat(2.337,2.48),close:beat(2.43,2.62)
  };
  return {
    t,rear,wrap:beat(0,.097),pull:beat(.05,.305),raise:beat(.272,.637),
    tilt:beat(.665,.99),slam:beat(1.105,1.253),close:beat(1.21,1.52)
  };
}

// 持笔手和她的右手共用一个腕部落点，坐标相对角色，向前为 +Z。
export function caughtHand(hand,rig,g){
  const {rear,wrap,fall,twist,pull,raise,lean}=g;
  const s=rig.ch.modelPivot.scale.y;
  hand.visible=rear ? g.t<1.07 : g.t<.67;
  if(!hand.visible)return;
  if(rear){
    hand.position.set(-.16+.048*wrap,1.34-.199*wrap-.28*lean-.31*twist,.54-.08*wrap+.07*fall).multiplyScalar(s);
    hand.rotation.set(-.03-.47*wrap,Math.PI-.16*wrap,-.11*wrap,'YXZ');
  }else{
    rig.ch.bones[rig.ch.boneIndexByName.handR].getWorldPosition(hand.position);
    hand.position.addScaledVector(v(.066+.029*(1-wrap),-.034-.025*(1-wrap),.008),s);
    hand.rotation.set(.09+.09*pull,-.16+.12*pull,-.18*wrap+.13*pull-.56*raise,'YXZ');
  }
}

function expression(p,roll,pitch,yaw,smile,panic){
  const {b,m}=p;
  b.face('neck',pitch*.42,yaw*.53,roll*.43);
  b.face('head',pitch,yaw,roll);
  p.grabFace={close:m.grip.close,open:.033+.03*smile+.925*panic,wide:.04+.95*panic,panic,
    smile:smile*(1-panic)};
}

function front(p,g){
  const {b,eye}=p;
  const {wrap,pull,raise,tilt,slam,close}=g;
  const turn=.56-.44*pull+.14*raise;
  const drive=.29-.21*pull+.09*raise+.36*slam;
  p.hip(-.043-.045*pull+.067*raise,.799+.048*pull+.013*raise-.084*slam,.117-.075*pull+.122*slam);
  b.turn('hips',.04,.18,-.018);
  b.turn('spine',drive,.58*turn,-.092+.10*raise);
  b.turn('chest',.066+.096*slam,.42*turn,-.02+.068*tilt-.17*slam);
  b.turn('shoulderR',0,.31-.22*pull,.08-.09*pull);
  b.turn('shoulderL',0,-.1,-.14);
  b.face('upperArmL',.53-.8*pull+.6*raise,0,-1.25-.15*pull);
  const wrist=v(.076-.123*pull+.063*raise,1.221-.121*pull-.089*raise,.55-.211*pull+.12*slam);
  b.limb('upperArmR','lowerArmR','handR',wrist,v(-.84,-.32,-.55));
  b.hand('R',b.at('handR').sub(b.at('lowerArmR')).normalize(),v(.19,-.91,-.56));
  b.fingers('R',.12+1.02*wrap,.12-.08*wrap);
  b.turn('thumb1R',.16,-.34,.28+.33*wrap);
  const roll=-.31+.24*raise+.35*tilt-.56*slam-.06*close;
  const pitch=.43-.34*raise-.065*tilt-.18*slam+.195*close;
  eye.copy(b.at('head')).add(v(.04-.061*raise,-.235+.228*raise,.48));
  expression(p,roll,pitch,.15-.17*raise+.08*tilt-.17*slam,.08+.92*tilt,slam);
}

function behind(p,g){
  const {b,eye}=p;
  const {wrap,hold,lean,twist,fall,bend,tilt,slam,close}=g;
  const hug=wrap-fall;
  // 右肘绕到玩家肩前，左大臂随肩前摆，残臂始终由被动解算接管。
  p.hip(-.016-.071*hug+.046*twist,.859-.031*hug-.17*bend-.444*slam,.016+.053*hug+.149*bend+.126*slam);
  b.turn('hips',.025+.21*bend+.29*slam,.08*hug,0);
  b.turn('spine',.095+.064*hug+.35*bend+.30*slam,.17*hug-.33*(twist-fall),.11*hug+.07*tilt);
  b.turn('chest',.052+.20*bend+.068*slam,.11*hug-.19*(twist-fall),.057*hug-.09*slam);
  b.turn('shoulderL',0,-.12,-.09);
  b.turn('shoulderR',0,.12+.22*hug,.09*hug);
  b.face('upperArmL',-.44-.42*hug+.61*fall-.66*bend,0,-1.30-.29*hug);
  const wrist=v(-.16+.198*wrap+.028*hold-.11*twist,1.205+.114*wrap+.027*hold,.42-.006*wrap-.015*hold);
  const shoulder=b.at('upperArmR');
  wrist.lerp(shoulder.clone().add(v(-.057,-.426,.056+.164*bend)),fall);
  wrist.lerp(v(-.187,.128,.784),slam);
  b.limb('upperArmR','lowerArmR','handR',wrist,v(-.92,.28,.81));
  const axis=wrist.clone().sub(b.at('lowerArmR')).normalize();
  b.hand('R',axis,v(.2,-.45,-1).lerp(v(.83,-.32,.2),fall));
  b.fingers('R',.22+.64*hug+.18*hold-.27*slam,.054);
  const pitch=.135-.067*hug+.45*fall+.437*bend+.216*slam+.14*close;
  const roll=.07-.25*hug+.32*tilt-.38*slam;
  eye.set(-.02,1.443-1.337*fall,.29+.65*fall);
  expression(p,roll,pitch,1.02*(lean-fall)-.05*bend,.15+.46*hug+.77*tilt,slam);
}

export function wraith_grab(p){
  const g=p.m.grip;
  if(g.rear)behind(p,g);else front(p,g);
  rollForearm(p);
  const drop=g.rear?g.slam:0;
  p.foot('L',.12,.101,.22,.01,.14);
  p.foot('R',-.132,.104+.073*drop,-.14,.11+.99*drop,-.17);
}
