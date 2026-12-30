// 判死后才进入特写。动作、镜头和声音使用同一个播放时钟。
import {rollForearm} from './wraith-v2-presence.js';
import {Quaternion,Vector3} from 'three';
const v=(...a)=>new Vector3(...a);
const lift=(t,a,b)=>{
  const k=Math.min(1,Math.max(0,(t-a)/(b-a)));
  return k*k*(3-2*k);
};

export const frontGrab={duration:1.08,cues:[[0,'impact'],[.32,'pull'],[.62,'rasp'],[.93,'slam']]};
export const rearGrab={duration:2.10,cues:[[0,'embrace'],[.95,'crack'],[1.36,'slump'],[1.64,'rasp'],[1.95,'reveal']]};

// 跑动中已碰到玩家，从她扣紧手腕或环过肩膀的那一刻接回。
function tackle(clip,join,at,cues){
  const delay=join-at;
  return {duration:clip.duration+delay,join,at,
    cues:[...cues,...clip.cues.slice(1).map(([time,name])=>[time+delay,name])]};
}
const frontDive=tackle(frontGrab,.68,.14,[[0,'tackle'],[.127,'strain']]);
const rearDive=tackle(rearGrab,.84,.29,[[0,'tackle'],[.14,'strain'],[.21,'stumble'],[.44,'stumble'],[.855,'breath']]);

export function grabClip(rear,dive){
  if(dive)return rear?rearDive:frontDive;
  return rear?rearGrab:frontGrab;
}

export function grabBeats(elapsed,rear,dive=null){
  const clip=grabClip(rear,dive);
  const t=dive?clip.at+Math.max(0,elapsed-clip.join):elapsed;
  const rasp=t-(rear?1.64:.62);
  const catchBreath=(at,span)=>lift(rasp,at,at+.018)*(1-lift(rasp,at+.018,at+span));
  const lip=.043*catchBreath(0,.052)+.064*catchBreath(.075,.072)+.036*catchBreath(.15,.055);
  const common={t,elapsed,rear,dive,lip,join:dive?lift(elapsed,0,clip.join):1};
  const beat=(a,b)=>lift(t,a,b);
  const cut=clip.cues.at(-1)[0];
  // 硬切的第一拍已经正对玩家。先钉住视线，颈侧抽紧一下，第二拍肩背撞进镜头。
  const slam=elapsed>=cut ? 1 : 0;
  const first=elapsed===cut;
  const age=elapsed-cut;
  const twitch=lift(age,.026,.051)-1.46*lift(age,.051,.079)+.46*lift(age,.079,.108);
  const close=lift(age,.038,.120);
  if(rear)return {
    ...common,wrap:beat(0,.24),hold:beat(.18,.68),lean:beat(.38,.88),
    twist:beat(.94,1.045),slump:beat(1.01,1.36),
    bend:beat(1.48,1.85),tilt:beat(1.63,1.855),
    slam,first,close,twitch
  };
  // 原片 .14 秒已经在用力拉腕。提前 80 毫秒接上它的速度，接缝处腕点不急停再起。
  const lead=dive ? clip.join-elapsed : 0;
  const pulling=lead>0 ? clip.at-.04+Math.max(0,.08-lead)**2/.16 : t;
  return {
    ...common,wrap:beat(0,.097),pull:lift(pulling,.05,.305),raise:beat(.272,.637),
    tilt:beat(.66,.836),slam,first,close,twitch
  };
}

// 在两只手离开第一人称相机前留住最后一帧。笔随握拳的手一起动。
export function captureHands({rightArmGroup,leftArmGroup,leftRig},vmCamera){
  const save=arm=>({
    position:arm.position.clone(),rotation:arm.rotation.clone(),
    scale:arm.scale.clone(),visible:arm.visible
  });
  const right=save(rightArmGroup),left=save(leftArmGroup);
  const wrist=leftRig.handPivot.quaternion.clone();
  const fingers=leftRig.bones.map(b=>b.quaternion.clone());
  return {
    right,left,leftRig,wrist,fingers,fov:vmCamera.fov,
    restore(){
      for(const [arm,s] of [[rightArmGroup,right],[leftArmGroup,left]]){
        arm.position.copy(s.position);
        arm.rotation.copy(s.rotation);
        arm.scale.copy(s.scale);
        arm.visible=s.visible;
      }
      leftRig.handPivot.quaternion.copy(wrist);
      leftRig.bones.forEach((b,i)=>b.quaternion.copy(fingers[i]));
    }
  };
}

// 楼里的手单独用 48 度相机渲染。交接时沿视轴补偿两台相机的投影差，
// 让握笔的指节和笔尖都留在原来的像素上，然后在手臂摆出时撤去补偿。
function fromView(arm,start,camera,depth,amount){
  arm.position.lerpVectors(start.position,arm.position,amount);
  arm.rotation.set(
    arm.rotation.x*amount+start.rotation.x*(1-amount),
    arm.rotation.y*amount+start.rotation.y*(1-amount),
    arm.rotation.z*amount+start.rotation.z*(1-amount),'YXZ');
  arm.scale.z=1+(depth-1)*(1-amount);
  arm.position.z*=arm.scale.z;
  arm.position.applyQuaternion(camera.quaternion).add(camera.position);
  arm.quaternion.premultiply(camera.quaternion);
}

function braceHands(hand,left,g,camera){
  const {rear,elapsed:t,dive:{power,side,hands}}=g;
  const {leftRig,wrist,fingers}=hands;
  const depth=Math.tan(hands.fov*Math.PI/360)/Math.tan(camera.fov*Math.PI/360);
  const beat=(a,b)=>lift(t,a,b);
  const step=rear ? beat(.12,.21)-beat(.21,.34)-beat(.34,.44)+beat(.44,.56) : 0;
  const reach=rear ? beat(.032,.22) : beat(.014,.174);
  const drop=rear ? beat(.435,.735) : beat(.226,.502);
  left.visible=drop<1 && (hands.left.visible || reach>0);
  if(drop<1){
    // 迎面时掌心向外护脸。背后撞上时手往前够，两次落脚左右错开。
    left.position.set((rear?-.211:-.203)+.017*side-.060*drop+.022*step,
      -.105+.046*power-.033*step-.37*drop,(rear?-.402:-.223)-.024*power+.053*drop);
    left.rotation.set(0,0,0);
    fromView(left,hands.left,camera,depth,reach);
    leftRig.handPivot.rotation.set((rear?.53:1.17)-.48*drop-.11*step,(rear?-.37:-.18)+.19*drop,
      (rear?.32:-.06)+.49*drop+.23*step,'YXZ');
    leftRig.handPivot.quaternion.slerp(wrist,1-reach);
    const open=beat(.05,.198)*(1-.76*drop);
    for(let i=0;i<4;i++)leftRig.setFingerCurl(i,.08+i*.036,.14+i*.044,.08+i*.028,.153-.105*i,0);
    leftRig.aimThumbChain([-.048,-.016,-.046],[-.058,-.020,-.070],[-.068,-.022,-.088],.31);
    leftRig.bones.forEach((b,i)=>b.quaternion.slerp(fingers[i],1-open));
  }

  // 右腕先受冲击，迎面时沿她掌心落下，背后则跟着踉跄逐步收回胸前。
  const caught=rear ? beat(.385,.795) : beat(.083,.291);
  hand.scale.copy(hands.right.scale);
  if(caught===1)return;
  const target=hand.position.clone(),orientation=hand.quaternion.clone();
  hand.position.set(.175+.047*power+.032*side+.019*step,
    (rear?-.098:-.086)+.038*step-.018*power,rear?-.394+.041*step:-.275);
  hand.rotation.set(.16-.13*step,-.28+.08*side,-.32+.23*step,'YXZ');
  fromView(hand,hands.right,camera,depth,beat(0,rear?.193:.119));
  hand.position.lerp(target,caught);
  hand.quaternion.slerp(orientation,caught);
}

// 持笔手和她的右手共用一个腕部落点，坐标相对角色，向前为 +Z。
export function caughtHand(hand,rig,g,left,camera){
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
  if(g.dive)braceHands(hand,left,g,camera);
}

function expression(p,roll,pitch,yaw,smile,panic){
  const {b,m}=p;
  if(panic){
    const {rear,close,twitch}=m.grip;
    pitch=(rear?.74:.09)+.062*twitch+.011*close;
    roll=.048*twitch-.034*close;
    yaw=-.038*twitch+.005*close;
  }
  b.face('neck',pitch*.42,yaw*.53,roll*.43);
  b.face('head',pitch,yaw,roll);
  const {close}=m.grip;
  p.grabFace={close,open:(.024+m.grip.lip)*(1-panic)+(.120+.48*lift(close,.17,.97))*panic,wide:.04+.96*panic,panic,
    smile:smile*(1-panic)};
}

function front(p,g){
  const {b,eye}=p;
  const {wrap,pull,raise,tilt,slam,close}=g;
  const turn=.56-.44*pull+.14*raise;
  const drive=.29-.21*pull+.09*raise+.36*slam;
  p.hip(-.043-.045*pull+.067*raise,.799+.048*pull+.013*raise-.084*slam,.117-.075*pull+.122*slam+.032*close);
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
  const roll=-.31+.24*raise+.35*tilt;
  const pitch=.43-.34*raise-.065*tilt;
  eye.copy(b.at('head')).add(v(.04-.061*raise,-.235+.228*raise,.48));
  expression(p,roll,pitch,.15-.16*raise+.31*tilt,.08+.92*tilt,slam);
}

function behind(p,g){
  const {b,eye}=p;
  const {wrap,hold,lean,twist,slump,bend,tilt,slam,close}=g;
  // 颈响后，右臂仍围在肩前。她直起一点把人接住，随后低头看向怀里。
  const brace=twist-slump;
  const press=bend+.64*slam+.09*close;
  p.hip(-.016-.071*wrap+.052*twist,.859-.031*wrap+.035*brace-.032*slump-.018*press-.023*close,
    .016+.053*wrap-.045*twist+.022*press+.013*close);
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
  const pitch=.135-.067*wrap+.41*twist+.25*slump+.08*bend;
  const roll=.07-.25*wrap+.235*twist+.25*tilt;
  eye.set(-.02,1.443-.243*twist,.29+.08*slump);
  expression(p,roll,pitch,1.02*(lean-twist)+.15*twist+.2*tilt,.15+.46*wrap-.23*twist+.58*tilt,slam);
}

// 命中那一帧的走廊骨架。特写实例有自己的朝向和原点，只传模型局部坐标。
export function captureDive(rig){
  const {ch,motion:S}=rig;
  const local=ch.modelPivot.getWorldQuaternion(new Quaternion()).invert();
  const bone=name=>ch.bones[ch.boneIndexByName[name]];
  const point=name=>ch.modelPivot.worldToLocal(bone(name).getWorldPosition(v()));
  const hip=bone('hips').position.clone();
  const feet=['L','R'].map(side=>{
    const name='foot'+side;
    return {side,pos:point(name),q:bone(name).getWorldQuaternion(new Quaternion()).premultiply(local)};
  });
  const {dir,rate,palm}=S.pendulum;
  const vector=x=>x.clone().applyQuaternion(local);
  return {
    hip,velocity:hip.clone().sub(S.history.hip).divideScalar(S.history.dt).clampLength(0,.95),
    rotations:ch.bones.map(b=>b.quaternion.clone()),
    wrist:point('handR'),pole:point('lowerArmR').sub(point('upperArmR')),
    arm:{dir:vector(dir),rate:vector(rate),palm:vector(palm)},
    feet,stance:feet[0].pos.y<feet[1].pos.y?'L':'R',open:S.jaw*.36+S.whisper*.24,
    eye:ch.modelPivot.worldToLocal(v(S.lastX,S.y+1.6,S.lastZ))
  };
}

// 扑中的手已在玩家身上。前扑沿持笔侧下压，背扑从外侧兜住肩，
// 先扣指再沉下重心。失去支撑的那只脚先落，另一步接走余下的冲势。
function carryDive(p,g){
  const {b,hips}=p;
  const {rear,dive,join,elapsed:t}=g;
  const {pose,power,side}=dive;
  const weight=.7+.3*power;
  const close=lift(t,.018,rear?.31:.25);
  const drive=lift(t,0,.13)*(1-lift(t,.15,rear?.57:.48))*weight;
  const sink=lift(t,0,rear?.21:.19)*(1-lift(t,.29,rear?.69:.61))*weight;
  const stumble=rear?lift(t,.27,.44)*(1-lift(t,.44,.63))*weight:0;
  // 第二步收窄间距前，肩背先错向她的右侧，给玩家的后脑让出位置。
  const turn=rear ? lift(t,.18,.40)*(1-lift(t,.55,.84)) : 0;
  const wrist=b.at('handR'),pole=b.at('lowerArmR').sub(b.at('upperArmR'));
  const pivot=b.ch.modelPivot.getWorldQuaternion(new Quaternion());
  const feet=pose.feet.map(({side,pos,q})=>{
    const planted=side===pose.stance;
    const step=planted?lift(t,.21,.44):lift(t,0,.21);
    const to=b.at('foot'+side);
    const at=pos.clone().lerp(to,step);
    at.y+=.058*Math.sin(Math.PI*step);
    const rot=b.B('foot'+side).getWorldQuaternion(new Quaternion());
    return {side,at,rot:q.clone().premultiply(pivot).slerp(rot,step)};
  });

  // 上一帧的髋速继续衰减，骨盆先冲到肩下，再让膝盖卸力。
  hips.position.lerp(pose.hip,1-join);
  hips.position.addScaledVector(pose.velocity,-.047*Math.expm1(-t/.047)*(1-join));
  hips.position.x+=side*.043*drive-.021*stumble-.046*turn;
  hips.position.y-=.094*sink+.051*stumble;
  hips.position.z+=.061*drive-.018*turn;
  b.ch.bones.forEach(({name,quaternion},i)=>{
    const finger=/^(index|mid|ring|little|thumb)\dR$/.test(name);
    quaternion.slerp(pose.rotations[i],1-(finger?close:join));
  });
  b.B('spine').rotateZ(.17*turn);
  b.B('chest').rotateX(.106*drive+.071*stumble-.039*turn);
  b.B('neck').rotateZ(-.043*turn);
  b.B('head').rotateX(-.135*drive+.086*stumble);
  b.B('head').rotateZ((.07*side-.087)*sink);
  p.eye.lerp(pose.eye,1-join);
  p.grabFace.smile*=join;
  p.grabFace.open+=(pose.open-p.grabFace.open)*(1-close);
  if(!t)return;

  // 肘随手从外缘抄进来。腕点由原臂长反解，臂和掌的滚转已经随骨骼衔接。
  wrist.lerp(pose.wrist,1-join);
  wrist.x+=(rear?-.146:-.034)*drive;
  wrist.y-=(rear?.074:.142)*sink+.031*stumble;
  wrist.z+=.042*drive;
  pole.lerp(pose.pole,1-join);
  pole.x-=.18*drive;
  b.limb('upperArmR','lowerArmR','handR',wrist,pole,true);
  for(const {side,at,rot} of feet){
    b.limb('upperLeg'+side,'lowerLeg'+side,'foot'+side,at,v(side==='L'?.15:-.15,0,1),true);
    b.setWorld(b.B('foot'+side),rot);
  }
}

export function wraith_grab(p){
  const g=p.m.grip;
  if(g.rear)behind(p,g);else front(p,g);
  rollForearm(p);
  p.foot('L',.12,.101,.22,.01,.14);
  p.foot('R',-.132,.104,-.14,.11,-.17);
  if(g.dive && g.join<1)carryDive(p,g);
}
