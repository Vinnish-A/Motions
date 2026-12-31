import {Vector3} from 'three';
import {lowerHipForFoot,travelPose} from './wraith-v2-walk.js';
import {armPath} from './wraith-transition.js';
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
// 走廊中仍用奔跑的脚步。只有实机测到接触才会抓住。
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

// 近身机会以实际间距为准。抵达玩家身边时若没能接上抓获，等他确实抽身才判失衡。
// 进门、转角或下楼都能随时打断，收手后不再向关卡提供触点。
function attempt(p){
  const {S,m,dt,b,playerVelocity,eye}=p;
  const gap=Math.hypot(eye.x,eye.z)*b.ch.modelPivot.scale.x;
  const r=S.pursuitReach??={
    age:0,nearest:gap,outcome:null,recovering:true,
    // 已经往前摆的手直接送出。落在身后的手借下一次换步赶上。
    lag:.054*(1-ease(b.at('handR').z-b.at('upperArmR').z,-.17,.16))
  };
  r.age+=dt;
  r.nearest=Math.min(r.nearest,gap);
  if(r.outcome)return r;
  const retreat=gap-r.nearest;
  const along=playerVelocity.x*Math.sin(S.facing)+playerVelocity.z*Math.cos(S.facing);
  const across=Math.abs(playerVelocity.x*Math.cos(S.facing)-playerVelocity.z*Math.sin(S.facing));
  const sidestep=across>2.15 && r.nearest<1.46 && eye.z<1.16;
  if(r.age<.31+r.lag)return r;
  // 腕伸到尽头仍有短促的一段跟随。距离迟迟不缩短，才把空手收回。
  if(!p.still && retreat<.061 && !sidestep && r.age<.90)return r;
  const support=S.walk?.feet;
  const balance=support && (support.L.planted||support.R.planted);
  const limit=1.53+.09*ease(m.speed,2.1,3.55)+.13*ease(across,1,3)+(balance?0:.04);
  const lost=!p.still && (retreat>.06 || sidestep) && (along>1.8 || across>2.15);
  r.outcome=lost && r.nearest<limit ? 'fall' : lost && r.nearest<1.88 ? 'stagger' : 'miss';
  r.missed=r.age;
  return r;
}

// 继续走原来的两步。掌根落下前就把髋高交给支撑腿，前臂不靠拉长来够地。
function pursuit(p){
  const {S,b,eye,m,t}=p;
  const r=attempt(p);
  const age=r.age,release=r.outcome?age-r.missed:0;
  const fall=r.outcome==='fall';
  const stagger=r.outcome==='stagger';
  const recover=ease(release,fall ? .37 : .125,fall ? .84 : stagger ? .62 : .475);
  // 先沉肩拉开轮廓，再抢出重心。疾跑时把发力点提前，手在身后时仍带着上一摆。
  const pace=ease(m.speed,2.1,3.55);
  const fire=.096+r.lag*.68-.036*pace;
  const drive=ease(age,fire,fire+.173-.027*pace);
  const surge=drive*(1-ease(age,fire+.324,fire+.646))*(1-recover);
  const push=drive*(1-recover);
  const intake=ease(age,0,fire)*(1-ease(age,fire,fire+.13));
  const slip=ease(release,r.outcome==='miss' ? .094 : .022,.174)*(1-recover);
  const drop=fall?ease(release,.016,.299)*(1-ease(release,.399,.75)):0;
  const fold=fall?ease(release,0,.269)*(1-ease(release,.407,.698)):0;
  const catchUp=stagger?slip:0;
  const load=(1-fold)*(1-slip);
  // 长腿在扑抓前少沉髋。失衡后仍把重量交给掌根，踉跄时另用膝盖接住。
  const tall=clamp((p.standingHeightM-1.80)/.20,0,1);
  const high=tall*load;
  const offset=v(-.051*intake-.039*drop+.041*surge*load,
    -.070*intake-(.061-.084*high)*push-(.078+.061*tall)*catchUp,
    .08*push-.041*drop+(.083*push+.047*surge-.062*intake)*load);
  r.recovering=recover<1;
  S.bracing=false;
  if(p.still){
    // 关卡在水房门口停下时，最后一步先就地承重，肩、肘和视线继续原来的弧线。
    if(S.walk){
      S.walk=null;
      S.landing={at:t,feet:S.feet,hip:p.hips.position.clone(),
        stance:S.feet[0].point.y<S.feet[1].point.y?0:1};
    }
    launch(p,0,0,0,0);
    b.turn('spine',.055,0,0);
    b.turn('chest',.037,0,0);
    b.face('upperArmL',.036,0,-1.30);
    p.hang('R',.046,.088);
    p.look(.04,-.06);
  }else{
    if(drop)p.loadHip=()=>{p.hips.position.y+=(.412-p.hips.position.y)*drop;};
    travelPose(p,'blackout_blink_lunge',offset);
  }
  const weight=ease(age,0,fire+.04)*(1-recover);
  if(!weight)return;
  // 从本帧的实际步相叠加伸手，中途回撤仍接回此刻的摆臂和步相。
  const baseline=weight<1 ? ['spine','chest','neck','head','shoulderL','shoulderR','upperArmL'].map(b.B) : null;
  const rotations=baseline?.map(bone=>bone.quaternion.clone());
  const swing=weight<1 ? armPath(b,'R') : null;
  const follow=r.outcome==='miss' ? .24*slip : 0;
  const lean=follow+.10+(.21-.145*high)*push+.086*slip+.178*catchUp+(.13*push+.045*surge)*load;
  // 右肩少向前顶，留出肘部伸展的距离。
  const twist=-.53*intake+.46*push+.12*slip+.17*push*load;
  b.turn('spine',lean+.055*intake+.71*fold,.57*twist,.10*intake-.117*push);
  b.turn('chest',.058+.068*push+.071*slip+.086*catchUp+.61*fold,.43*twist,.06*intake+.071*push-.13*slip);
  b.turn('shoulderR',0,-.31*intake+.33*push+.08*surge*load,.058+.09*intake-.085*slip);
  b.turn('shoulderL',0,.094*intake-.18*push,-.145-.077*fold);
  b.face('upperArmL',.07+.55*push+.297*fold,0,-1.29+.117*push+.195*intake);
  const down=slip*(1-ease(release,.33,.59));
  p.look(.04+.182*intake+.17*down+.67*fold,-.097+.15*intake+.19*push-.144*slip);
  S.want.brow=.34*intake+.39*down;
  S.want.lids=.19*intake+.22*down;
  S.want.jaw=.061+.58*push-.174*slip;
  S.want.whisper=.072+.203*push;
  baseline?.forEach((bone,i)=>bone.quaternion.slerp(rotations[i],1-weight));

  const sh=b.at('upperArmR');
  const open=ease(age,.055,.225+r.lag)*(1-recover);
  // 从肩外向玩家胸口兜拢。肘先展开，五指从张开到扣下滞后半拍。
  const cross=ease(age,fire+.048,fire+.306);
  const grip=Math.max(ease(age,.57,.82),ease(1.37-r.nearest,0,.32),ease(release,0,.083));
  const close=grip*ease(age,fire+.19,fire+.32)*(1-ease(release,.143,.32));
  const curl=.63-.27*open+1.05*close;
  // 右手兜向玩家的持笔腕。把增加的臂展收在肘内，避免比原步点提前抓住人。
  const lift=clamp(eye.y-sh.y-.073-(.003+.010*pace)*tall,.105-.155*tall,.245);
  const hand=v(clamp(eye.x-sh.x,-.115,.115)-.21*(1-cross)+.013*cross,
    lift+.026*close,0);
  hand.clampLength(0,.341-.064*high);
  // 疾跑时肩先回收，肘再打开一点，手仍跟着往前送。
  const followThrough=pace*ease(age,.32,.415);
  const span=.429-(.065+.019*pace-.035*followThrough)*high;
  hand.z=Math.sqrt(span**2-hand.y**2-hand.x**2);
  const wrist=v(-.132-.12*intake,-.235+.157*intake,.15-.086*intake).lerp(hand,drive);
  wrist.x-=.08*Math.sin(Math.PI*drive);
  wrist.y+=.095*Math.sin(Math.PI*drive);
  wrist.x-=.103*slip;
  wrist.y-=.159*slip+.11*catchUp;
  // 扑倒时右掌沿原弧线向地面落，避免先抽臂再伸出去撑地。
  wrist.z-=(fall ? .084 : .117)*slip+.084*catchUp;
  wrist.add(sh);
  wrist.x=Math.min(wrist.x,p.hips.position.x-.244+.42*ease(wrist.z,.135,.347));
  // 右手撑地时跟随楼板上的同一点，离地后才收回，指尖不跟着根节点拖行。
  const brace=fall?ease(release,.024,.30)*(1-ease(release,.388,.65)):0;
  if(brace){
    const ground=v(-.211,.052,.39+(.345-release)*m.speed/b.ch.modelPivot.scale.x);
    if(release>=.30 && release<=.388){
      r.palm??=b.ch.modelPivot.localToWorld(ground.clone());
      S.bracing=true;
    }
    if(r.palm)ground.copy(b.local(r.palm));
    wrist.lerp(ground,brace);
  }
  const extend=drive*high;
  const pole=v(-.73,-.68+.85*brace,-.48-.47*brace).lerp(v(-.76,-.62,-.46),extend);
  b.limb('upperArmR','lowerArmR','handR',wrist,pole);
  const axis=b.at('handR').sub(b.at('lowerArmR')).normalize().lerp(v(0,.17,1),brace);
  axis.lerp(v(0,-.05,1),.2*extend);
  const palm=v(.96,.03,.15).lerp(v(.74,-.74-.16*close,-.12),open).lerp(v(0,-1,0),brace);
  b.hand('R',axis,palm);
  b.fingers('R',curl*(1-brace),.046-.035*open+.01*close);
  // 食指先探向持笔手，尺侧两指多收一节，拇指绕到对侧。扣腕和撑地接回各自的指形。
  const scoop=open*(1-close)*(1-brace);
  b.B('index1R').rotateZ(-.045*scoop);
  b.B('index2R').rotateZ(-.018*scoop);
  b.B('mid2R').rotateZ(.018*scoop);
  b.B('ring1R').rotateZ(.099*scoop);
  b.B('ring2R').rotateZ(.19*scoop);
  b.B('little1R').rotateZ(.193*scoop);
  b.B('little2R').rotateZ(.32*scoop);
  b.B('thumb1R').rotateY(-.22*scoop);
  b.B('thumb2R').rotateZ(.42*scoop);
  b.B('thumb3R').rotateZ(.15*scoop);
  p.striking=!p.still && drive>.52 && !r.outcome && weight>.65;
  rollForearm(p);
  if(swing)swing(wrist,pole,v(-.04,0,.024),v(0,-.17,-.11))(weight,0);
}

export function lunge(p){
  const {b,S,t,eye}=p;
  if(!p.still||S.pursuitReach)return pursuit(p);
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
  const start=v(-.091,-.407,.046);
  launch(p,dip,burst,pull,recover);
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
