// 判死后才进入特写。动作、镜头和声音使用同一个播放时钟。
import {rollForearm} from './wraith-v2-presence.js';
import {Vector3} from 'three';
const v=(...a)=>new Vector3(...a);
const lift=(t,a,b)=>{
  const k=Math.min(1,Math.max(0,(t-a)/(b-a)));
  return k*k*(3-2*k);
};

export const frontGrab={duration:1.52,cues:[[0,'impact'],[1.12,'slam']]};
export const rearGrab={duration:2.62,cues:[[0,'embrace'],[.95,'crack'],[1.36,'slump'],[2.35,'reveal']]};

export function grabBeats(t,rear){
  const beat=(a,b)=>lift(t,a,b);
  const clip=rear?rearGrab:frontGrab;
  const cut=clip.cues.at(-1)[0];
  // 变脸和尖啸按同一时刻硬切。第一拍先露齿，眼睛和头在切入后继续冲向镜头。
  const slam=t>=cut ? 1 : 0;
  const close=beat(cut,clip.duration);
  if(rear)return {
    t,rear,wrap:beat(0,.24),hold:beat(.18,.68),lean:beat(.38,.88),
    twist:beat(.94,1.045),slump:beat(1.01,1.36),
    bend:beat(1.58,2.21),tilt:beat(1.89,2.25),
    slam,close
  };
  return {
    t,rear,wrap:beat(0,.097),pull:beat(.05,.305),raise:beat(.272,.637),
    tilt:beat(.665,.99),slam,close
  };
}

// 持笔手和她的右手共用一个腕部落点，坐标相对角色，向前为 +Z。
export function caughtHand(hand,rig,g){
  const {rear,wrap,slump,twist,pull,raise,lean}=g;
  const s=rig.ch.modelPivot.scale.y;
  hand.visible=rear ? g.t<1.07 : g.t<.67;
  if(!hand.visible)return;
  if(rear){
    hand.position.set(-.16+.048*wrap,1.34-.199*wrap-.28*lean-.31*twist,.54-.08*wrap-.06*slump).multiplyScalar(s);
    hand.rotation.set(-.03-.47*wrap,Math.PI-.16*wrap,-.11*wrap,'YXZ');
  }else{
    rig.ch.bones[rig.ch.boneIndexByName.handR].getWorldPosition(hand.position);
    // 手腕留在她掌心下，笔尖从前臂后侧露出。
    hand.position.addScaledVector(v(.073+.029*(1-wrap),-.017-.025*(1-wrap),-.033),s);
    hand.rotation.set(.01+.09*pull,-.16+.12*pull,-.18*wrap+.13*pull-.56*raise,'YXZ');
  }
}

function expression(p,roll,pitch,yaw,smile,panic){
  const {b,m}=p;
  b.face('neck',pitch*.42,yaw*.53,roll*.43);
  b.face('head',pitch,yaw,roll);
  const {close}=m.grip;
  p.grabFace={close,open:.024*(1-panic)+(.60+.398*close)*panic,wide:.04+.96*panic,panic,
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
  const roll=-.31+.24*raise+.35*tilt-.53*slam-.09*close;
  const pitch=.43-.34*raise-.065*tilt-.045*slam+.078*close;
  eye.copy(b.at('head')).add(v(.04-.061*raise,-.235+.228*raise,.48));
  expression(p,roll,pitch,.15-.16*raise+.31*tilt-.143*slam+.16*close,.08+.92*tilt,slam);
}

function behind(p,g){
  const {b,eye}=p;
  const {wrap,hold,lean,twist,slump,bend,tilt,slam,close}=g;
  // 颈响后，右臂仍围在肩前。她直起一点把人接住，随后低头看向怀里。
  const brace=twist-slump;
  const press=bend+.64*slam+.18*close;
  p.hip(-.016-.071*wrap+.052*twist,.859-.031*wrap+.035*brace-.032*slump-.018*press,
    .016+.053*wrap-.045*twist+.022*press);
  b.turn('hips',.025+.048*press,.08*wrap-.125*twist,0);
  b.turn('spine',.095+.064*wrap-.23*twist+.098*slump+.142*press,.17*wrap-.35*twist+.21*slump,.11*wrap-.17*twist+.07*tilt);
  b.turn('chest',.052+.11*wrap-.17*twist+.092*press,.11*wrap-.17*twist+.16*slump,.057*wrap-.09*slam);
  b.turn('shoulderL',0,-.12,-.09);
  b.turn('shoulderR',0,.12+.22*wrap,.09*wrap-.05*slump);
  b.face('upperArmL',-.44-.42*wrap+.20*slump-.14*bend,0,-1.30-.29*wrap);
  const wrist=v(-.16+.198*wrap+.028*hold-.032*twist,1.205+.114*wrap+.027*hold-.164*twist-.19*slump,.42-.006*wrap-.015*hold-.04*twist+.034*bend);
  b.limb('upperArmR','lowerArmR','handR',wrist,v(-.92,.28-.85*slump,.81));
  const axis=b.at('handR').sub(b.at('lowerArmR')).normalize();
  b.hand('R',axis,v(.2,-.45,-1));
  b.fingers('R',.22+.64*wrap+.18*hold+.26*twist,.054);
  const pitch=.135-.067*wrap+.41*twist+.25*slump+.08*bend-.25*slam+.10*close;
  const roll=.07-.25*wrap+.235*twist+.25*tilt-.52*slam;
  eye.set(-.02,1.443-.243*twist,.29+.08*slump);
  expression(p,roll,pitch,1.02*(lean-twist)+.15*twist+.2*tilt-.09*slam,.15+.46*wrap-.23*twist+.58*tilt,slam);
}

export function wraith_grab(p){
  const g=p.m.grip;
  if(g.rear)behind(p,g);else front(p,g);
  rollForearm(p);
  p.foot('L',.12,.101,.22,.01,.14);
  p.foot('R',-.132,.104,-.14,.11,-.17);
}
