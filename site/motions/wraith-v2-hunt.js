import {Vector3} from 'three';
import {lowerHipForFoot,travelPose} from './wraith-v2-walk.js';
import {rollForearm} from './wraith-v2-presence.js';

const v=(x,y,z)=>new Vector3(x,y,z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=(x,a,b)=>{
  const u=clamp((x-a)/(b-a),0,1);
  return u*u*(3-2*u);
};

// 保留旧动作 ID，搜寻时放慢脚步，楼梯上双脚逐级承重。
export function drag(p){travelPose(p,'butoh_limp_drag');}
export function crawl(p){travelPose(p,'stair_crawl');}

// ACCAD / The Ohio State University, Open Motion Project, CC BY 3.0.
// C27 29–38 帧右腕相对肩的高度、前伸量，C21 44–62 帧扑空时的髋高，单位厘米。
// 重定时和幅度调整见下方。出处、授权与取样方式见 models/pursuer/SOURCES.md。
const wristHeight=[-40,-39,-37,-33,-27,-19,-12,-6,-1,1];
const wristDepth=[6,7,9,14,19,24,27,29,29,28];
const overrun=[85,78,74,68,62,58,56];
function sample(track,phase){
  const at=phase*(track.length-1),i=Math.min(Math.floor(at),track.length-2);
  return track[i]+(track[i+1]-track[i])*(at-i);
}

// 单独看迎面扑抓时从后脚发力，左脚抢上半步，右肩送到最前。
// 走廊中仍用奔跑的脚步。任何时候都不通过动作状态判定是否抓住。
function launch(p,dip,drive,pull,recover){
  const {b,t}=p;
  const step=ease(t,.101,.305),back=ease(t,.78,1.14);
  const forward=step-back;
  const lift=Math.sin(Math.PI*step)+Math.sin(Math.PI*back);
  const push=drive*(1-recover);
  const l=v(.108,.10065+.091*lift,-.052+.41*forward);
  const r=v(-.106,.10065,-.003);
  p.hip(-.021-.048*dip+.064*push-.043*pull,
    .845-.108*dip-.067*push+.024*pull,-.018-.052*dip+.241*push-.105*pull);
  b.turn('hips',.037+.108*dip+.092*push,-.115*dip+.131*push,.053*dip-.052*push);
  const stop=p.S.landing;
  if(stop)p.hips.position.lerp(stop.hip,1-ease(t-stop.at,0,.173));
  const legs=[];
  for(const [i,point] of [l,r].entries()){
    const side=i?'R':'L';
    let yaw=i?-.11:.074;
    let pitch=i?0:.14*lift;
    if(stop){
      const foot=stop.feet[i],age=t-stop.at,anchor=b.local(foot.point);
      // 低脚先就地接重。另一脚收稳以后才把这只脚挪回站姿。
      const support=stop.stance===i;
      const u=support?ease(age,.23,.405):ease(age,0,.221);
      const flat=support?ease(age,0,.045):u;
      // 跑近后已经跨完这一步，不再叠加原地扑抓的左脚前冲和后撤。
      point.z=i?-.003:-.052;
      point.lerp(anchor,1-u);
      // 脚踝不动也可能把脚尖转出几厘米。原落脚方向保持到离地。
      const delta=foot.yaw-p.S.facing+(i?-.058:.058)-yaw;
      yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-u);
      pitch=foot.pitch*(1-flat);
      const clearance=.147*Math.sin(Math.max(0,pitch));
      point.y=.10065+Math.max(clearance,(anchor.y-.10065)*(1-flat))+.041*Math.sin(Math.PI*u);
      lowerHipForFoot(p,side,point);
    }
    legs.push({side,point,pitch,yaw});
  }
  // 先根据两腿可达范围调整髋高，再一起解算，避免后解的腿抬起支撑脚。
  for(const {side,point,pitch,yaw} of legs)p.foot(side,point.x,point.y,point.z,pitch,yaw);
}

export function lunge(p){
  const {b,S,t,eye}=p;
  const set=ease(t,0,.116);
  const burst=ease(t,.105,.312);
  const dip=set*(1-ease(t,.124,.246));
  const scan=ease(t,0,.071)*(1-ease(t,.126,.26));
  const close=ease(t,.265,.383);
  const miss=ease(p.dist3D,1.03,1.53);
  const carry=miss*(85-sample(overrun,ease(t,.322,.563)))/29;
  const slip=carry*(1-ease(t,.58,.95));
  const reel=(1-miss)*ease(t,.368,.63);
  const recover=ease(t,.70,1.17);
  const push=burst*(1-recover);
  const pull=reel*(1-recover);
  const grip=close*(1-recover);
  const moving=!p.still;
  let start=v(-.091,-.407,.046);
  if(moving){
    // 在反解腿之前压髋，不能在得到脚底锁点之后移动骨盆。
    const offset=v(-.033*dip+.046*slip,-.081*dip-.106*slip,-.027*dip+.078*push);
    travelPose(p,'blackout_blink_lunge',offset);
    start=b.at('handR').sub(b.at('upperArmR'));
  }else{
    // 追到近处停下时，先沿最后一脚的世界落点接重。
    if(S.walk&&!p.m.stair){
      S.walk=null;
      S.landing={at:t,feet:S.feet,hip:p.hips.position.clone(),
        stance:S.feet[0].point.y<S.feet[1].point.y?0:1};
    }
    launch(p,dip,burst,pull,recover);
  }
  S.bracing=false;

  // 收右肩、低头看笔，跨出时扭肩。手抓空后头肩还有一拍向前的惯性。
  const drive=push*(1-.41*slip);
  const twist=-.34*dip+.47*drive-.28*pull+.26*slip;
  b.turn('spine',.062+.137*dip+.245*drive+.31*slip-.052*pull,.55*twist,.112*dip-.133*drive);
  b.turn('chest',.031+.035*dip+.086*drive+.157*slip,.45*twist,.065*dip+.103*drive-.124*slip);
  b.turn('shoulderR',0,-.167*dip+.287*drive-.17*pull,.041+.067*set*(1-recover)-.12*slip);
  b.turn('shoulderL',0,.1*dip-.176*drive,-.154-.082*slip);
  b.face('upperArmL',.132-.225*dip+.541*drive-.78*slip,0,-1.28+.155*drive);
  const down=slip*(1-ease(t,.596,.786));
  eye.y-=.29*scan+.14*down+.119*drive;
  eye.x+=.18*scan;
  p.look(.053+.13*scan+.061*drive+.264*down+.06*pull,-.14+.184*dip+.235*drive-.231*pull-.17*slip);
  S.want.brow=.38*scan+.48*down;
  S.want.lids=.24*scan+.22*down;
  S.want.jaw=.064+.67*drive-.26*pull-.25*slip;
  S.want.whisper=.11+.25*drive;

  // 从下方穿入持笔侧。先翻掌，再由小指至食指依次合拢，最后拇指压上。
  const sh=b.at('upperArmR');
  const wrist=start.clone().lerp(v(-.133,-.236,.094),set);
  const scoop=clamp((t-.083)/.215,0,1);
  const hand=eye.clone().sub(sh);
  // 玩家迎面时持笔手在她自己的左侧。先向前伸，再从右肩斜跨到持笔侧。
  const cross=ease(t,.245,.384)*(1-ease(t,.426,.625));
  hand.x=clamp(hand.x+.103,-.135,.221);
  hand.y=clamp(hand.y-.327,-.094,.078);
  hand.z=Math.max(.38,hand.z);
  hand.setLength(.425);
  // 第一人称持笔手在画面右下。扑到近处时继续向上兜，手指绕过笔杆再扣下。
  // 近扑的前伸和上抄错峰，防止手在闭合之前就从玩家视野下方消失。
  if(moving||S.landing){
    const hook=ease(t,.23,.371)*(1-ease(t,.39,.64));
    const lift=clamp(eye.y-sh.y-.14,.11,.179);
    hand.y=lift+.092*hook;
    hand.x=clamp(eye.x-sh.x+.11,-.112,.087+.121*cross);
    hand.z=Math.sqrt(.425**2-hand.y**2-hand.x**2);
  }
  const arc=v(-.126+.061*scoop,.006*sample(wristHeight,scoop),
    .055+.013*(sample(wristDepth,scoop)-6));
  wrist.lerp(arc,ease(t,.066,.144)).lerp(hand,ease(t,.197,.303));
  wrist.x+=.085*pull+.121*slip;
  wrist.z-=.14*pull+.252*carry;
  wrist.y-=.11*pull+.278*carry;
  const reset=Math.max(recover,miss*ease(t,.521,.85));
  wrist.lerp(start,reset);
  const forward=Math.max(ease(wrist.z,.123,.345),cross*(1-slip));
  wrist.add(sh);
  wrist.x=Math.min(wrist.x,p.hips.position.x-.255+.428*forward);
  const pole=v(-.33,-.70,-.9).lerp(v(-.82,-.71,-.21),forward);
  b.limb('upperArmR','lowerArmR','handR',wrist,pole);
  const axis=b.at('handR').sub(b.at('lowerArmR')).normalize();
  const open=ease(t,.108,.25)*(1-recover);
  const turn=open*(1-.83*carry);
  const palm=v(.96,.05,.18).lerp(v(.68,.79-1.27*grip,-.23),turn);
  b.hand('R',axis,palm);
  const release=1-miss*ease(t,.445,.628);
  const curl=.55-.51*open+1.42*grip*release+.51*carry*(1-recover);
  b.fingers('R',curl,.046+.14*open-.143*grip*release);
  for(const [i,finger] of ['little','ring','mid','index'].entries()){
    const lag=ease(t,.245+.016*i,.342+.016*i)-close;
    b.turn(finger+'2R',0,0,1.05*(curl+.73*lag*release));
  }
  b.turn('thumb1R',.13,-.21-.28*open,.36+.49*ease(t,.32,.42)*(1-recover)*release);
  rollForearm(p);
}

// 判死后才有这一拍。镜头和身体用同一条时间线，关卡里的近扑仍然可以躲开。
export function grabBeats(t){
  const hit=1-(1-clamp(t/.105,0,1))**3;
  const recoil=ease(t,.095,.243);
  const still=ease(t,.19,.348);
  const snap=ease(t,.396,.508);
  const close=ease(t,.494,.7);
  return {t,hit,recoil,still,snap,close};
}

export function wraith_grab(p){
  const {b,m,eye}=p;
  const {hit,recoil,still,snap,close}=m.grip;
  // 右肩先吃住重量。身体回弹，颈部晚半拍才偏回要笔时的角度。
  const drive=hit-.82*recoil+.66*snap;
  launch({...p,t:.37},0,1,0,0);
  b.turn('spine',.18+.13*drive,.18-.19*recoil,-.14+.17*still);
  b.turn('chest',.12+.056*drive,.23-.13*still,-.05+.12*still-.19*snap);
  b.turn('shoulderR',0,.24-.17*hit+.12*snap,.048);
  b.turn('shoulderL',0,-.15,-.12);
  b.face('upperArmL',.38+.26*drive,0,-1.19);
  const wrist=b.at('upperArmR').add(v(-.012,.078+.036*drive,.387-.052*hit));
  b.limb('upperArmR','lowerArmR','handR',wrist,v(-.76,-.61,-.18));
  b.hand('R',v(.54,.32,.78),v(.8,-.46,-.34));
  b.fingers('R',.85+.48*hit,.04);

  const roll=-.37+.25*hit+.38*still-.54*snap-.13*close;
  const pitch=.104-.137*hit+.12*still-.084*snap+.09*close;
  const yaw=.115-.124*hit+.08*still-.124*snap;
  b.face('neck',pitch*.48,yaw*.5,roll*.44);
  b.face('head',pitch,yaw,roll);
  eye.copy(b.at('head')).add(v(-.03,-.008,.52));
  p.grabFace={
    close,
    open:.64+.36*hit-.995*still+.995*snap,
    wide:.71+.22*hit-.92*still+.99*snap,
    smile:.94*still*(1-snap),
  };
}
