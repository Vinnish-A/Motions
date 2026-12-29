// 走、赶路、小跑和侧身过弯共用一步。换动作只改变下一步的落点，不重起步频。
import {Vector3} from 'three';

const v=(x,y,z)=>new Vector3(x,y,z);
const {sin,cos,PI}=Math;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,k)=>a+(b-a)*k;
const ease=(x,a,b)=>{
  const u=clamp((x-a)/(b-a),0,1);
  return u*u*(3-2*u);
};
const sides=['L','R'];
const ankle=.10065; // 原版裸足底在模型原点以上 14.7 mm，整体由装配下移。

function leadFor(m,direction,stride,support){
  // 上梯给脚尖留出阶沿，下降时把脚跟送过阶沿。转过平台先收短一步。
  if(m.stair)return m.stair.run*.5-(direction>0?.086:.039);
  // 小跑的脚跟落在髋前，蹬离时给膝盖留出余量，避免后腿伸直后把骨盆扯低。
  return stride*support*.5-(m.onStairs?.085:.016-.01*ease(m.speed,2.15,3.55));
}

// 调头时先迈出悬空脚。双脚都站稳时，靠前的脚继续承重，另一只脚绕过它。
// 把新落脚时刻对齐到下一个够得着的踏面，之后仍按一级一步。
function reverse(p,w,direction){
  const {b,m}=p,{L,R}=w.feet;
  const left=L.planted&&(!R.planted||b.local(L.point).z>b.local(R.point).z);
  const start=direction*w.along/w.stride,end=Math.ceil((start+.30)*2)/2;
  const yaw=w.heading-m.yaw;
  w.pivot={start,end,stance:left?'L':'R',yaw:Math.atan2(sin(yaw),cos(yaw))};
  w.offset=(end+(left?.5:0))%1;
  for(const side of sides){
    const foot=w.feet[side];
    const clock=end+w.offset-(side==='L'?0:.5);
    foot.k=Math.floor(clock-.25);
    foot.anchor=foot.point;
    foot.support=side===w.pivot.stance?.5:1-(end-start);
    foot.lead=leadFor(m,direction,w.stride,foot.support);
    foot.swing=0;
    foot.stop=null;
    foot.arc=null;
  }
}

function gait(p,id){
  const {m,S,b}=p, travel=m.travel??m.speed*p.dt;
  const stair=m.stair;
  // 快走时一脚刚离地，另一脚已经接住。只有跑起来才有腾空期。
  // 梯间和平台仍按原来的步幅转身、选踏面。
  const landing=m.onStairs||stair;
  const run=landing ? ease(m.speed,1.55,3.65) : ease(m.speed,2.15,3.55);
  const stride=stair ? 2*stair.run : landing ? clamp(.86+.278*m.speed,.76,1.88)
    : mix(clamp(.81+.29*m.speed,.76,1.42),1.93,run);
  let w=S.walk;
  const direction=stair ? Math.sign(m.groundAt(0,stride)-m.groundAt(0,-stride))||w?.direction||1 : 0;
  const approach=stair&&w?.direction===0?w.feet:null;
  // 从最后一级迈上平台，后脚仍踩着原踏面，等离地才换平地步幅。
  if(!w||S.dist<w.dist||travel>1||(stair&&!w.direction)){
    const offset=approach&&direction<0&&approach.R.planted?.5:0;
    // 平地起步从左脚接重之后起算，避免右脚在重定位首帧假落地。
    w=S.walk={stride,phase:landing ? 0 : .022,offset,dist:S.dist,direction,step:0,side:'',feet:{},turn:0};
  }else if(direction&&direction!==w.direction)reverse(p,w,direction);
  w.direction=direction;
  w.along=stair?.along;
  if(!stair)w.pivot=null;
  if(w.id!==id){
    // 只在远起的一次直道加速中失衡。进入转角、楼梯或近扑即释放支点。
    w.dive=id==='rush' && p.chase && m.stumble;
    w.palm=null;
  }
  w.id=id;
  w.run=run;
  w.support=landing ? mix(.52,.325,run) : mix(.505,.31,run);
  w.stride=mix(w.stride,stride,1-Math.exp(-4*(S.dist-w.dist)));
  // 楼面行走使用水平路程。梯段按实际阶沿分相，脚掌中心踩在踏面中央。
  w.phase=stair ? direction*stair.along/w.stride+w.offset : w.phase+(S.dist-w.dist)/w.stride;
  w.dist=S.dist;
  const heading=m.yaw??0;
  if(w.heading!=null){
    const delta=heading-w.heading;
    w.turn=clamp(w.turn*Math.exp(-p.dt*4)+Math.atan2(sin(delta),cos(delta)),-1,1);
  }
  w.heading=heading;
  const scale=b.ch.modelPivot.scale.x;
  for(const side of sides){
    const s=side==='L'?1:-1;
    const pivot=w.pivot,hold=pivot&&pivot.stance===side&&w.phase<pivot.end+w.offset;
    const clock=(hold?pivot.end+w.offset-.25:w.phase)-(s>0?0:.5);
    const k=Math.floor(clock), f=clock-k;
    let foot=w.feet[side];
    if(!foot||foot.k!==k){
      if(foot){w.step++;w.side=side;}
      const support=stair ? .49 : w.support;
      const lead=leadFor(m,direction,w.stride,support);
      const x=s*(stair ? .082 : landing ? .068+.008*run : .079+.006*run);
      const z=(lead-f*w.stride)/scale;
      const height=m.groundAt ? m.groundAt(x,z)/scale : 0;
      const anchor=b.ch.modelPivot.localToWorld(v(x,ankle+height,z));
      foot=w.feet[side]={k,support,anchor,x,lead,yaw:heading};
      const old=approach?.[side];
      if(old?.planted&&f<support){
        foot.anchor=old.anchor;
        foot.yaw=old.yaw;
      }else if(old?.arc&&f>=support){
        foot.arc=old.arc;
        foot.yaw=old.yaw;
      }
    }
    foot.f=f;
    foot.planted=f<foot.support;
  }
  return w;
}

// 在梯段收步时，悬空脚沿原来的抬脚弧线落回后一级或踏上前一级。
// 再次起步按剩下的路程接回下一次触地，不倒放已完成的那半步。
function swingPhase(p,foot){
  const u=clamp((foot.f-foot.support)/(1-foot.support),0,1);
  if(!p.m.stair||!u)return u;
  if(p.still){
    if(!foot.stop)foot.stop={start:u,at:u,time:0};
    const stop=foot.stop;
    stop.time+=p.dt;
    stop.at=mix(stop.start,Math.round(stop.start),ease(stop.time,0,.16));
  }
  if(!foot.stop)return u;
  const {start,at}=foot.stop;
  const t=mix(at,1,clamp((u-start)/(1-start),0,1));
  foot.planted=t===0||t===1;
  return t;
}

function landing(p,side){
  const {m,b,S}=p,w=S.walk,foot=w.feet[side],s=side==='L'?1:-1;
  const {f,lead}=foot;
  const scale=b.ch.modelPivot.scale.x;
  const u=swingPhase(p,foot);
  // 脚离地后立即向前收，落地前先减速，避免摆动腿够得太远，把骨盆拽低。
  const kick=w.jog*ease(u,0,.34)*(1-ease(u,.35,.86));
  const swing=m.onStairs||m.stair ? ease(u,0,1) : mix(ease(u,0,1),u,.52)-.059*kick;
  const planted=m.travel==null ? v(foot.x,ankle,(lead-f*w.stride)/scale) : b.local(foot.anchor);
  const previous=foot.swing||0;
  const advance=swing>previous?(swing-previous)/(1-previous):0;
  // 过弯时从脚上一帧的世界位置继续摆向新落点，不能绕根节点瞬间转过去。
  const start=foot.arc?b.local(foot.arc):planted;
  const turning=w.pivot&&w.phase<w.pivot.end+w.offset&&side!==w.pivot.stance;
  const x=mix(start.x,foot.x,foot.arc?advance:swing)-(turning?s*.10*sin(PI*swing):0);
  const nextLead=leadFor(m,w.direction,w.stride,w.support);
  const target=(nextLead+(1-f)*w.stride)/scale;
  const z=mix(start.z,target,foot.arc?advance:swing);
  if((!m.stair||foot.arc)&&m.travel!=null)foot.arc=b.ch.modelPivot.localToWorld(v(x,0,z));
  const next=m.groundAt ? m.groundAt(foot.x,target)/scale : 0;
  const climb=m.stair && w.direction>0;
  // 最后一级到平台只升一阶，脚尖仍须在越过凸出的阶沿前抬足这一级。
  const oneRise=m.stair && Math.abs(ankle+next-planted.y)*scale<1.5*m.stair.rise;
  const swingHeight=m.stair ? (climb?ease(u,0,oneRise?.14:.26):ease(u,.865,1)) : swing;
  const surface=mix(planted.y,ankle+next,swingHeight);
  const flight=sin(PI*u)**2;
  const roll=ease(u,0,.29)*(1-ease(u,.31,.83));
  const pitch=roll*(m.stair ? .05 : m.onStairs ? .16+.52*w.run : .12+.38*w.run+.265*w.jog);
  const y=surface+.147*sin(pitch)+flight*(m.stair ? .069 : .034+.067*w.run)+.091*kick;
  // 支撑脚在世界坐标里锁住整只脚掌。转弯时，离地的脚按剩余摆幅转向。
  const delta=w.heading-foot.yaw;
  foot.yaw+=Math.atan2(sin(delta),cos(delta))*advance;
  foot.swing=swing;
  const twist=Math.atan2(sin(foot.yaw-w.heading),cos(foot.yaw-w.heading));
  if(m.stair)foot.point=b.ch.modelPivot.localToWorld(v(x,y,z));
  return {x,y,z,pitch,yaw:.058*s+twist,twist};
}

// 膝盖不能靠伸长骨骼够地。落脚跨度较大时，骨盆顺着支撑腿弧线下降。
function plant(p,crouch){
  const legs={};
  for(const side of sides){
    const target=legs[side]=landing(p,side);
    const hip=p.b.at('upperLeg'+side);
    const dx=target.x-hip.x,dz=target.z-hip.z;
    const available=Math.sqrt(Math.max(0,.758**2-dx*dx-dz*dz));
    const excess=hip.y-target.y-available;
    p.hips.position.y-=.5*(excess+Math.hypot(.008,excess));
  }
  for(const side of sides){
    const {x,y,z,pitch,yaw,twist}=legs[side];
    // p.foot 会自行加地高。这里的 y 已经沿两个世界落点之间的轨迹插值。
    const ground=p.m.groundAt ? p.m.groundAt(x,z) : 0;
    const knee=v(side==='L' ? .11+.24*crouch : -.11-.16*crouch,0,1);
    if(twist)knee.applyAxisAngle(v(0,1,0),.65*twist);
    p.foot(side,x,y-ground,z,pitch,yaw,knee);
  }
}

function arms(p,swing,run,side,stair,jog){
  const {b}=p;
  // 左肩下坠，肘贴在侧后方。下臂由肘上的残连组织带动。
  b.face('upperArmL',.075+.125*run+(.082+.032*run+.064*jog)*swing,0,-1.31-.025*side);
  // 右肘随反侧腿摆到身后，手腕低过腰，手指松曲。只在扑抓时翻掌。
  const shoulder=b.at('upperArmR');
  const back=run*(1-swing)*.5;
  const hand=shoulder.clone().add(v(-.076-.04*side-.043*stair-.015*run,
    -.407+.041*stair+.012*swing+.009*run+.061*back*back,
    .026+.059*stair+.103*swing-.072*run-.045*back));
  // 右肘带着前臂摆过髋旁。回摆时肘先折，腕在下一步落脚前才跟上。
  if(jog){
    const a=2*PI*p.S.walk.phase;
    const elbow=cos(a-.12),wrist=cos(a-.59);
    const height=-.339-.009*elbow+.02*elbow*elbow;
    const target=shoulder.clone().add(v(-.094-.021*elbow,height,-.046+.133*wrist));
    hand.lerp(target,jog);
  }
  hand.x=Math.min(hand.x,p.hips.position.x-.19-.049*run-.016*jog);
  b.limb('upperArmR','lowerArmR','handR',hand,v(-.37+.22*run,-.62,-.85));
  const dir=b.at('handR').sub(b.at('lowerArmR')).normalize();
  b.hand('R',dir,v(.96,.08-.12*jog,.18-.12*jog));
  b.fingers('R',.32+.14*run+.21*jog+.084*jog*(1-swing),.052-.017*run);
}

// 她失去平衡时右掌接住重心，离地才能前扑。腕高按裸掌压平时的厚度设置。
const touch=.355,lift=.455;
function brace(p,w){
  const {b,m,S,t}=p;
  const reach=ease(t,.04,touch)*(1-ease(t,lift,.75));
  if(!reach)return;
  const target=v(-.235,.05,.355+((touch+lift)*.5-t)*m.speed);
  if(t>=touch&&t<=lift){
    if(!w.palm)w.palm=b.ch.modelPivot.localToWorld(target.clone());
    if(m.travel!=null)target.copy(b.local(w.palm));
    S.bracing=true;
  }else if(t>lift&&w.palm&&m.travel!=null){
    target.copy(b.local(w.palm));
    target.z=Math.max(-.28,target.z);
  }
  const goal=b.at('handR').lerp(target,reach);
  b.limb('upperArmR','lowerArmR','handR',goal,v(-.6,.2,-1));
  const dir=b.at('handR').sub(b.at('lowerArmR')).normalize().lerp(v(0,.17,1),reach);
  b.hand('R',dir,v(.96,-.1,.08).lerp(v(0,-1,0),reach));
  b.fingers('R',.18-.18*reach,.085+.035*reach);
}

export function travelPose(p,id){
  const {b,S,t}=p,w=gait(p,id);
  const a=2*PI*w.phase;
  const run=w.run, stair=id==='stair_crawl'?1:0;
  const side=id==='sidle'?ease(t,0,.22):0;
  const twist=-side*clamp(w.turn*3,-1,1);
  const weight=sin(a);
  // 加速前先探出上身，脚晚半拍追上。失衡的下压和起身错开，
  // 肩膀先歪过去，右手撑住以后，腰才一点点直回来。
  const anticipation=id==='glide' && p.chase ? ease(p.m.losDuration||0,2.68,3) : 0;
  const stumble=w.dive ? ease(t,.005,.28)*(1-ease(t,.49,1.04)) : 0;
  const crouch=w.dive ? ease(t,.085,touch)*(1-ease(t,lift,.86)) : 0;
  // 脚掌着地后膝盖吃力，脚离地时再回弹。两侧承重略有差异。
  // 失衡时保留右掌支点，恢复站高后再接回跑步。
  const jog=(p.m.onStairs||stair) ? 0 : run*(1-stumble);
  // 加速的第一步还踩着快走时的落点，侧移和收跟随步幅一起展开。
  const carry=jog*ease(w.stride,1.42,1.90);
  w.jog=carry;
  const spring=cos(2*a+1.4),load=(1-spring)*.5;
  const pitch=stair ? .065+(S.slope>0 ? .14 : .035) : .042+.105*run+.083*anticipation+.038*jog*load;
  const hips=stair ? .82+.012*weight*weight :
    mix(.847-.014*run+.008*weight*weight,.815+.026*spring-.005*sin(a)*load,jog)-.012*side;
  const turn=w.pivot?w.pivot.yaw*(1-ease(w.phase-w.offset,w.pivot.start,w.pivot.end+.3)):0;
  p.hip((stair ? .023 : .012)*weight+.021*carry*sin(a+.45)-.04*crouch,mix(hips,.422,crouch),-.016);
  b.turn('hips',mix(.032+.022*run,.515,crouch),
    turn+mix(-(stair ? .132 : .128)*cos(a)+twist*.28,-.11*cos(a),crouch),
    mix((stair ? .033 : .017)*weight+.052*carry*cos(a-.35),-.24,crouch));
  b.turn('spine',mix(pitch,.71,stumble),mix((.092+.054*jog)*cos(a-.15)+twist*.18,.255,stumble),mix(-.015*weight-.098*jog*cos(a-.49),.09,stumble));
  b.turn('chest',mix(.034+.023*run+.032*anticipation,.73,stumble),
    mix((.042+.102*jog)*cos(a-.25)+twist*.30,.26,stumble),mix(-.055+.066*twist,.04,stumble));
  b.turn('shoulderL',0,-.035,-.155);
  b.turn('shoulderR',0,mix(.048-.088*run+.105*jog*cos(a-.18),.41,stumble),mix(.026+.052*jog*sin(a),.03,stumble));
  plant(p,crouch);
  arms(p,cos(a-.35),run,side,stair,jog);
  S.bracing=false;
  if(stumble){
    b.face('upperArmL',.75,0,-1.07,stumble);
    brace(p,w);
  }
  // 只在刚认出人时偏一次头，走近后逐渐摆正，眼睛始终追人。
  const listen=p.chase && !run ? 1-ease(p.m.losDuration??t,.4,2.5) : 0;
  // 掌根离地后头比肩晚抬。只在这一次失衡和远处搜寻时露出疲态。
  const winded=w.dive ? ease(t,.48,.82)*(1-ease(t,.9,1.25)) : 0;
  const searching=id==='butoh_limp_drag' ? 1 : 0;
  p.look(mix(.098-.061*run+.011*sin(p.now*1.7)+.135*searching+.029*jog*sin(2*a-.3),.33,stumble)+.284*winded,
    mix(-.036-.105*listen+.022*sin(p.now*.95)+.16*twist,.17,stumble)-.088*searching-.036*jog*sin(a-.7));
  S.want.brow=.43*winded+.26*searching;
  S.want.lids=.27*winded+.09*searching;
  S.want.jaw=.079+.018*sin(p.now*1.21);
  S.want.whisper=.07;
}

export function stairRest(p){
  const w=gait(p,'stair_crawl'),a=2*PI*w.phase,weight=sin(a);
  w.jog=0;
  p.hip(.023*weight,.82+.012*weight*weight,-.016);
  p.b.turn('hips',.032,-.132*cos(a),.033*weight);
  plant(p,0);
}

export function glide(p){travelPose(p,'glide');}
export function sidle(p){travelPose(p,'sidle');}
export function rush(p){travelPose(p,'rush');}
