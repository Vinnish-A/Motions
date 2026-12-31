// 走、赶路、小跑和侧身过弯共用一步。换动作只改变下一步的落点，不重起步频。
import {Vector3} from 'three';
import {stride as capture} from './wraith-run-data.js';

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

// 以实际路程对齐动捕左右着地帧。环形三次插值保留各关节之间的时差。
function sampleRun(phase){
  const n=capture.length,x=(phase-Math.floor(phase))*n,i=Math.floor(x),u=x-i;
  const a=capture[(i+n-1)%n],b=capture[i],c=capture[(i+1)%n],d=capture[(i+2)%n];
  const values=b.map((y,j)=>{
    const m=(c[j]-a[j])*.5,k=(d[j]-y)*.5;
    return y+u*(m+u*((3-2*u)*(c[j]-y)+(u-2)*m+(u-1)*k));
  });
  const [height,hip,roll,yaw,bank,lean,pitch,ex,ey,ez,xr,yr,zr,left,lz,ly,lp,rz,ry,rp]=values;
  return {height,hip,roll,yaw,bank,lean,pitch,ex,ey,ez,xr,yr,zr,left,
    L:{z:lz,y:ly,pitch:lp},R:{z:rz,y:ry,pitch:rp}};
}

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

// 快步靠近时两脚各沿一条窄线走，转向时才向弯外放宽。
function trackWidth(w,bank){
  return .079-.018*w.hurry-.006*w.run+.084*Math.abs(bank);
}

function gait(p,id){
  const {m,S,b}=p, travel=m.travel??m.speed*p.dt;
  const stair=m.stair;
  // 快走时一脚刚离地，另一脚已经接住。只有跑起来才有腾空期。
  // 梯间和平台仍按原来的步幅转身、选踏面。
  const landing=m.onStairs||stair;
  const run=landing ? ease(m.speed,1.55,3.65) : ease(m.speed,2.15,3.55);
  // 平地赶路用较短的自然步幅，追逐位移仍由关卡推进。
  const hurry=landing?0:ease(m.speed,1.15,2.1);
  const flatStride=mix(1.20,1.78,run);
  const stride=stair ? 2*stair.run : landing ? clamp(.86+.278*m.speed,.76,1.88)
    : mix(clamp(.81+.29*m.speed,.76,1.42),flatStride,hurry);
  let w=S.walk;
  const direction=stair ? Math.sign(m.groundAt(0,stride)-m.groundAt(0,-stride))||w?.direction||1 : 0;
  const approach=stair&&w?.direction===0?w.feet:null;
  // 从最后一级迈上平台，后脚仍踩着原踏面，等离地才换平地步幅。
  if(!w||S.dist<w.dist||travel>1||(stair&&!w.direction)){
    const offset=approach&&direction<0&&approach.R.planted?.5:0;
    // 平地起步从左脚接重之后起算，避免右脚在重定位首帧假落地。
    w=S.walk={stride,phase:landing ? 0 : .022,offset,dist:S.dist,direction,step:0,side:'',feet:{}};
    if(approach)w.stairHeight=p.hips.position.y;
  }else if(direction&&direction!==w.direction)reverse(p,w,direction);
  // 下完末级，前脚还在落向平台。沿用梯段预计的落脚距离，换脚后才收短，
  // 否则平台第一帧的新步长会把脚跟拉回混凝土阶沿。
  if(!stair && w.direction<0)w.exitLead=w.feet.L.lead;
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
  w.hurry=hurry;
  // 直线小跑提早收后脚，着地时脚跟靠近身下。近扑和失衡仍接原支撑时序。
  const quick=landing ? 0 : run*(p.chase ? ease(p.dist3D,2.53,4.2) : 1)*(w.dive?ease(p.t,.90,1.24):1);
  w.quick=quick;
  w.support=landing ? mix(.52,.325,run) : mix(.505,.317,run)-.074*quick;
  const moved=S.dist-w.dist;
  w.stride=mix(w.stride,stride,1-Math.exp(-4*moved));
  // 小跑摆腿时补足地面速度和动捕速度之差。承重脚始终留在世界落点。
  const free=id==='blackout_blink_lunge' ? 0 : hurry*(1-ease(Math.abs(S.bank),0,.5))*
    (w.started==null?1:ease(S.dist-w.started,0,.42))*(w.dive?ease(p.t,.90,1.24):1);
  const pace=mix(2.10,3.13,run);
  // 暗处短冲额外走过的路程也要换脚，不能留在原步相把身体拽低。
  const slip=Math.max(0,Math.min(moved,m.speed*p.dt)-pace*p.dt)*free;
  // 速度切换不强迫腿在一帧之内赶上步幅。按当前两步周期推进。
  const cycle=mix(moved/w.stride,(moved-slip)/flatStride,free);
  w.phase=stair ? direction*stair.along/w.stride+w.offset : w.phase+cycle;
  w.dist=S.dist;
  const heading=S.facing??m.yaw??0;
  w.heading=heading;
  const scale=b.ch.modelPivot.scale.x;
  // 静立时右脚在前。用现有足点起步，后脚先摆，前脚支撑至重心越过它。
  if(S.depart){
    const [l,r]=S.depart;
    const left=b.local(l.point),right=b.local(r.point);
    const stand=Math.abs(left.y-right.y)>.016?left.y<right.y:left.z>right.z;
    const progress=w.support*.5-((stand?left:right).z*scale+.016)/w.stride;
    w.phase=(stand?0:.5)+clamp(progress,.035,w.support-.042);
    w.started=S.dist;
    w.startHip=p.hips.position.clone();
    w.startRotation=p.hips.quaternion.clone();
  }
  for(const side of sides){
    const s=side==='L'?1:-1;
    const pivot=w.pivot,hold=pivot&&pivot.stance===side&&w.phase<pivot.end+w.offset;
    const clock=(hold?pivot.end+w.offset-.25:w.phase)-(s>0?0:.5);
    const k=Math.floor(clock), f=clock-k;
    let foot=w.feet[side];
    // 加速时末次快走的后脚提早离地，不让旧支撑期继续拖着髋向下走。
    if(foot && hurry && foot.planted && foot.support>w.support){
      foot.support=Math.max(foot.f,w.support);
    }
    if(slip&&foot?.arc&&!foot.planted){
      foot.arc.x+=slip*sin(heading);
      foot.arc.z+=slip*cos(heading);
    }
    if(!foot||foot.k!==k){
      if(foot){w.step++;w.side=side;}
      const support=stair ? .5 : w.support;
      const lead=w.exitLead??leadFor(m,direction,w.stride,support);
      w.exitLead=null;
      const x=s*(stair ? .068 : landing ? .068+.008*run : trackWidth(w,S.bank));
      const z=(lead-f*w.stride)/scale;
      const height=m.groundAt ? m.groundAt(x,z)/scale : 0;
      const anchor=b.ch.modelPivot.localToWorld(v(x,ankle+height,z));
      foot=w.feet[side]={k,support,anchor,x,lead,yaw:heading};
      if(S.depart){
        const from=S.depart[side==='L'?0:1];
        const old=from.point;
        foot.yaw=from.yaw;
        if(f<support)foot.anchor=old;
        else {
          foot.arc=old;
          foot.start={f,y:b.local(old).y,pitch:from.pitch};
        }
      }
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
  S.depart=null;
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
  const u=foot.start ? (f-foot.start.f)/(1-foot.start.f) : swingPhase(p,foot);
  // 脚离地后立即向前收，落地前先减速，避免摆动腿够得太远，把骨盆拽低。
  const sample=w.sample?.[side];
  // 用源片的前后摆动校正收脚时机，缩短腾空，落地前把脚收回身下。
  const reach=sample ? mix(mix(ease(u,0,1),u,.37),clamp((sample.z+.41)/2.79+.741*u,0,1),.28*ease(u,0,.26)*(1-ease(u,.8,1))) : 0;
  const brisk=w.hurry*(1-w.run);
  const walk=mix(ease(u,0,1),u,.52);
  const brake=.24*brisk*ease(u,.69,1);
  const climb=m.stair && w.direction>0;
  // 踏步时同一只脚要跨过两条阶沿。上行先拔跟，下行先把脚越过阶沿。
  const swing=m.stair ? (climb?ease(u,.12,1):ease(u,0,.785)) : m.onStairs ? ease(u,0,1) :
    mix(mix(walk,1,brake),reach-.042*w.quick*ease(u,.59,.86)*(1-ease(u,.86,1)),foot.start?0:w.jog);
  const planted=m.travel==null ? v(foot.x,ankle,(lead-f*w.stride)/scale) : b.local(foot.anchor);
  const previous=foot.swing||0;
  const advance=swing>previous?(swing-previous)/(1-previous):0;
  // 过弯时从脚上一帧的世界位置继续摆向新落点，不能绕根节点瞬间转过去。
  const start=foot.arc?b.local(foot.arc):planted;
  const turning=w.pivot&&w.phase<w.pivot.end+w.offset&&side!==w.pivot.stance;
  const x=mix(start.x,(m.onStairs||m.stair?foot.x:s*trackWidth(w,S.bank)),foot.arc?advance:swing)-(turning?s*.10*sin(PI*swing):0);
  const nextLead=leadFor(m,w.direction,w.stride,w.support);
  const target=(nextLead+(1-f)*w.stride)/scale;
  let z=mix(start.z,target,foot.arc?advance:swing);
  if((!m.stair||foot.arc)&&m.travel!=null)foot.arc=b.ch.modelPivot.localToWorld(v(x,0,z));
  const next=m.groundAt ? m.groundAt(foot.x,target)/scale : 0;
  // 沿阶沿分两段抬脚或收落，避免离地一瞬间把整条腿拔高两级。
  let lift=swing;
  if(m.stair){
    const oneRise=Math.abs(ankle+next-planted.y)*scale<1.5*m.stair.rise;
    if(climb)lift=oneRise ? ease(u,0,.22) : .5*(ease(u,0,.343)+ease(u,.22,.615));
    else lift=oneRise ? ease(u,.685,1) : .5*(ease(u,.35,.706)+ease(u,.636,1));
  }
  const surface=mix(planted.y,ankle+next,lift);
  const flight=sin(PI*u)**2;
  const roll=ease(u,0,.29)*(1-ease(u,.31,.83));
  const air=ease(u,0,.13)*(1-ease(u,.78,1));
  const load=foot.start?ease(u,0,.5):1;
  // 摆动脚跟随少女步态的收跟曲线。两侧错开半步，前脚掌离地和下次接重仍由关卡确定。
  if(!foot.planted && foot.flick==null)foot.flick=w.spring;
  const liftKey=foot.flick ? cycleKeys(.50+.5*u,w.jog)[5] : 0;
  const flick=(foot.flick??0)*load*ease(u,0,.27)*(1-ease(u,.53,.92))*
    clamp(liftKey/mix(.087,.112,w.jog),0,1);
  // 后脚在脚尖离地前先提跟。摆动时由脚腕接着向前收。
  // 加速扑抓时重心已到前方。后脚绕前掌提跟，避免离地前把髋和头拽低。
  const pushOff=w.id==='blackout_blink_lunge' ? .37*ease(S.pursuitReach?.age??0,0,.10) : .211*w.spring;
  const rollOut=w.hurry*(foot.start?0:1)*mix(.18+.058*w.spring,pushOff,w.run)*
    ease(f,foot.support-.135,foot.support)*(1-ease(u,0,.25));
  // 快步时以脚跟轻触，随后把重心交给前掌。
  const heelContact=foot.start ? 0 : foot.planted ? 1-ease(f,0,.14) : ease(u,.75,1);
  const heel=brisk*(.12*ease(u,.54,.80)*(1-ease(u,.80,1))+.102*w.spring*heelContact);
  // 支撑末段绕前脚掌提跟，离地后再收小腿，落脚时把脚掌摊平。
  const toe=climb?.147*ease(f,.32,.50)*(1-ease(u,.1,.42))+.155*air:.157*ease(u,.14,.47)*(1-ease(u,.785,1));
  const pitch=m.stair ? toe : rollOut-heel+mix(roll*(m.onStairs ? .16+.52*w.run : .12+.15*w.hurry+.18*w.run),
    sample ? air*clamp(.82*sample.pitch,-.13,.84) : 0,w.jog*load)+(1-load)*(foot.start?.pitch??0)+(.23-.15*w.jog)*flick;
  if(rollOut)z+=.083*sin(rollOut)+.139*(1-cos(rollOut));
  const clear=pitch>0?.147*sin(pitch):-.057*sin(pitch);
  // 膝盖不过分前送。提跟的峰值落在脚还处于髋后的时刻。
  const raise=sample ? Math.max(clear+.032*flight,(sample.y-.12)*(.60-.21*ease(u,.37,.67))*air) : 0;
  const y=surface+mix(clear+flight*(m.stair ? (climb?.023:.014) : .034+.067*w.run),raise,w.jog*load)+(1-load)*((foot.start?.y??ankle)-ankle)+.035*flick;
  // 支撑脚在世界坐标里锁住整只脚掌。转弯时，离地的脚按剩余摆幅转向。
  const delta=w.heading-foot.yaw;
  foot.yaw+=Math.atan2(sin(delta),cos(delta))*advance;
  foot.swing=swing;
  const twist=Math.atan2(sin(foot.yaw-w.heading),cos(foot.yaw-w.heading));
  if(m.stair)foot.point=b.ch.modelPivot.localToWorld(v(x,y,z));
  return {x:x+s*.015*flick,y,z:z-.039*flick,pitch,yaw:s*(.058+.046*flick)+twist,twist};
}

// 膝盖不能靠伸长骨骼够地。落脚跨度较大时，骨盆顺着支撑腿弧线下降。
export function lowerHipForFoot(p,side,target){
  const hip=p.b.at('upperLeg'+side);
  const dx=target.x-hip.x,dz=target.z-hip.z;
  const available=Math.sqrt(Math.max(0,.758**2-dx*dx-dz*dz));
  const excess=hip.y-target.y-available;
  const softness=.008+.013*(p.S.walk?.spring??0);
  p.hips.position.y-=.5*(excess+Math.hypot(softness,excess));
}

function plant(p,crouch){
  const legs={};
  for(const side of sides){
    const target=legs[side]=landing(p,side);
    lowerHipForFoot(p,side,target);
  }
  if(p.m.stair)p.S.walk.stairHeight=p.hips.position.y;
  for(const side of sides){
    const {x,y,z,pitch,yaw,twist}=legs[side];
    // p.foot 会自行加地高。这里的 y 已经沿两个世界落点之间的轨迹插值。
    const ground=p.m.groundAt ? p.m.groundAt(x,z) : 0;
    const outside=p.m.stair ? .018 : .11-.082*p.S.walk.hurry+(side==='L'?.24:.16)*crouch;
    const knee=v(side==='L'?outside:-outside,0,1);
    if(twist)knee.applyAxisAngle(v(0,1,0),.65*twist);
    p.foot(side,x,y-ground,z,pitch,yaw,knee);
  }
}


// Poly Molly student-jp-f 的 Walk、Run，按左脚接地对齐（tools/bake_wraith_arms.py）。
// 左右大臂、右前臂、肩的先行量、髋升高、左脚踝升高、肩线偏转。毫米、毫弧度。
const walkKeys=[
  [-301,56,698,292,3,2,-122],
  [-277,32,727,224,0,8,-112],
  [-209,-36,707,122,11,5,-86],
  [-107,-138,642,0,20,0,-47],
  [15,-260,540,-122,23,0,0],
  [137,-382,418,-224,29,18,47],
  [239,-484,295,-292,15,26,86],
  [307,-552,190,-316,1,32,112],
  [331,-576,118,-292,3,42,122],
  [307,-552,90,-224,0,37,112],
  [239,-484,109,-122,11,67,86],
  [137,-382,174,0,20,87,47],
  [15,-260,275,122,23,83,0],
  [-107,-138,396,224,29,68,-47],
  [-209,-36,519,292,15,29,-86],
  [-277,32,625,316,1,0,-112],
];
const runKeys=[
  [-644,-1,1544,524,6,4,-189],
  [-600,-46,1601,404,0,0,-174],
  [-479,-165,1558,219,12,0,-134],
  [-294,-350,1432,0,27,0,-73],
  [-75,-570,1238,-219,33,9,0],
  [145,-789,1006,-404,18,17,73],
  [330,-974,772,-525,2,37,134],
  [449,-1095,566,-569,12,78,174],
  [494,-1139,429,-529,5,85,189],
  [454,-1099,374,-402,0,69,176],
  [327,-972,408,-218,12,91,134],
  [143,-788,539,0,27,112,72],
  [-75,-570,734,218,35,108,0],
  [-293,-352,964,402,18,67,-72],
  [-477,-168,1198,529,6,29,-134],
  [-604,-41,1400,569,12,17,-176],
];
function cycleKeys(phase,run){
  const t=16*(phase-Math.floor(phase)),i=Math.floor(t),u=t-i;
  const key=(n,j)=>mix(walkKeys[n&15][j],runKeys[n&15][j],run)*.001;
  return walkKeys[0].map((_,j)=>{
    const a=key(i-1,j),b=key(i,j),c=key(i+1,j),d=key(i+2,j);
    return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)));
  });
}

// 摆臂时从垂下的姿势绕肩屈伸，肘的位置只由大臂决定。
// 袖子跟着肱骨转，手经过衣摆时只调整前臂，不能用腕点反推肩肘。
export function freeRight(b,upper,fore,open,roll,curl,run=0,light=0){
  b.face('upperArmR',-upper,0,PI/2-open);
  const elbow=b.at('lowerArmR'),hip=b.at('hips');
  const length=elbow.distanceTo(b.at('handR'));
  // Run 原片的肘内角约 95°，前摆时补足寞寞大臂较小的抬角。保留大臂轨迹，跟着肘转动前臂，避免后摆时手掉到裤腰。
  const flex=(92-18*ease(upper,-.59,-.015)-7*ease(upper,-.36,-.14))*PI/180+.25*roll;
  const reach=elbow.z+length*sin(mix(fore,upper+PI-flex,run))-hip.z;
  const front=ease(reach,-.052,.338);
  const edge=hip.x-.255+.043*light+(.093+.092*ease(fore,.46,1.52))*(1-light)*front;
  const x=elbow.x+length*(.018+.55*front+.045*roll);
  const offset=x-elbow.x-.5*(x-edge+Math.hypot(.023,x-edge));
  const across=Math.asin(clamp(offset/length,-.56,.56));
  // 横向绕开衣服后，在三维空间保持肘内角。两段骨长始终取自寞寞。
  if(run){
    const dot=(sin(open)*sin(across)-cos(flex))/(cos(open)*cos(across));
    fore=mix(fore,upper+Math.acos(clamp(dot,-1,1)),run);
  }
  b.face('lowerArmR',-fore,0,PI/2+across);
  const dir=b.at('handR').sub(elbow).normalize().applyAxisAngle(v(1,0,0),.06+roll*.4);
  b.hand('R',dir,v(.96,.04+roll,.14-roll));
  b.fingers('R',curl,.044-.016*curl);
  // 摆动时拇指贴向食指侧，不让指尖一路横指腹部。
  const grip=mix(light,1,run);
  b.turn('thumb1R',.17,-.13-.105*grip,mix(.37+.28*curl,.19,grip));
}

function arms(p,swing,side,stair,jog,keys,reach){
  const {b,S}=p,w=S.walk;
  const fast=w.hurry,slow=1-fast;
  const [left,upper,fore,lead]=keys;
  const bank=S.bank,bend=Math.abs(bank);
  const sample=w.sample;
  // 只取真人动捕的非对称部分，保留少女走跑的肩肘节奏。肘以下仍由重力解算。
  // 长臂在同一步频下会把垂落的小臂甩得更远，跑步时由肩头收短前后摆幅。
  const leftArc=left*(1.06-.40*jog)+jog*.18*(sample?.left??0);
  b.face('upperArmL',mix(.035+.236*swing,-leftArc,fast),0,
    -1.31+.085*fast+.09*bend+.037*lead+.22*side);
  const follow=sin(2*PI*w.phase-.31);
  // 上臂前摆经过肩下，后摆先回收。右手在肘转向后才到最高点。
  const upperSwing=(.93-.235*jog)*upper+.067-.057*jog-.012*follow+.095*jog*(sample?.ez??0);
  const lift=.13*(sample?.zr??0)-.129+.105*lead+.207*ease(fore,.41,1.53)-.16*follow;
  const fold=fore+mix(.065,lift,jog)+.19*bend;
  // 腕比肘迟半拍收住，后摆时松指。跑步仍使用原来的屈肘轨迹。
  const relax=(1-w.run)*(1-stair)*(1-side);
  const trailing=sin(2*PI*w.phase-.58)*relax;
  // 快步时让右手从裤缝外侧经过。保留肩先行、肘后随的相位，掌心朝腿，指尖松垂。
  const light=w.id==='glide' ? relax*fast : 0;
  const checkSwing=S.id==='rush' ? .192*jog*ease(upper,-.48,0) : 0;
  const forearm=mix(.32+.41*cos(2*PI*w.phase-.63),fold+.13*(1-jog),fast)+.093*trailing;
  const curl=.27*slow+fast*(.59+.51*jog+.09*lead-.12*follow)+.097*swing*relax;
  freeRight(b,mix(.065+.282*swing,upperSwing,fast)-checkSwing,
    mix(forearm,.86*fore-.105+.043*trailing,light),
    .284+.135*slow+.063*relax*(1-swing)-.042*lead+.115*jog+.20*bend+.10*Math.max(0,bank)+.05*side+.04*stair,
    mix(fast*(.19*follow-.06*lead)-.095*trailing,.04*trailing,light),
    mix(mix(curl,.20+.036*trailing,light),.28,reach),jog,light);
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

// 直道刹停保留前后脚。悬空脚接住最后一步，另一脚等它踏实才跟进。
export function brakePose(p){
  const {b,S,t}=p,r=S.brake;
  const land=ease(t,0,r.touch),gather=ease(t,r.touch,r.touch+.184);
  const load=ease(t,0,r.touch+.046)*(1-ease(t,r.touch+.046,.437));
  const swing=ease(t,.045,.208)*(1-ease(t,.208,.52));
  const {sign}=r;
  const settle=ease(t,0,.31);
  const hip=r.hip;
  p.hip(mix(hip.x,sign*.019,settle)+.021*sign*load,
    mix(hip.y,.861,settle)-.033*load,mix(hip.z,.018,settle)+.037*load);
  b.turn('hips',.049+.043*load,-.12*sign,.033*sign*load);
  // 先卸掉跑步留下的骨盆旋转，再按这一帧的真实髋位解算脚掌。
  b.B('hips').quaternion.slerp(r.rotation,1-ease(t,0,.19));
  b.turn('spine',.051+.056*load,sign*(.147+.102*load),-.046*sign*load);
  b.turn('chest',.013+.042*swing,sign*(.054+.10*swing),-.03);
  b.turn('shoulderR',0,.108*sign*swing,.02+.066*swing);
  b.turn('shoulderL',0,-.047+.096*sign*load,-.097-.04*swing);
  const legs=r.feet.map((f,i)=>{
    const u=i===r.first?land:gather;
    const point=f.from.clone().lerp(f.to,u);
    const arc=i===r.first ? .016 : .04;
    // 腾空被打断，较低的脚先落稳。脚尖着地时把脚跟放下，不能悬到另一脚落地。
    const drop=i===r.first?0:ease(t,0,Math.min(.105,r.touch));
    const pitch=f.pitch*(1-u)*(1-drop);
    if(drop){
      point.z+=(.083*(sin(pitch)-sin(f.pitch))+.139*(cos(f.pitch)-cos(pitch)))*(1-u);
      point.y=mix(point.y,ankle,drop);
    }
    point.y=Math.max(point.y,ankle+.139*sin(Math.max(0,pitch))-.083*(1-cos(pitch)))+arc*sin(PI*u);
    lowerHipForFoot(p,sides[i],point);
    return {point,pitch,yaw:mix(f.angle,f.toYaw,u)};
  });
  for(const [i,{point,pitch,yaw}] of legs.entries()){
    p.foot(sides[i],point.x,point.y,point.z,pitch,yaw);
  }
  if(r.stand)S.heel=0;
  const follow=sign*(.17+.32*swing);
  b.face('upperArmL',.035+follow,0,-1.28+.094*swing);
  // 松框后刚迈进门洞就刹停，右手仍贴着门柱。先把混合中的整条手臂
  // 往身后带，随重心落稳收回肩部。柱棱离开右肩附近时恢复直道摆幅。
  const jamb=S.frame?.hand;
  const edge=jamb && b.local(v(jamb.x,jamb.y,jamb.z));
  const tuck=edge ? 1-ease(Math.hypot(edge.x+.26,edge.z,edge.y-1),.12,.32) : 0;
  freeRight(b,-.26+.64*follow-.06*tuck*load,.38+follow+.15*swing,.292+.12*load,-.12*swing,.66+.28*load);
  if(tuck && S.fade)p.constrain=k=>{
    const arm=b.B('upperArmR'),q=arm.quaternion.clone();
    const axis=v(1,0,0).applyQuaternion(b.ch.modelPivot.getWorldQuaternion(q));
    const turn=q.setFromAxisAngle(axis,.24*tuck*ease(t,0,.11)*(1-k*k));
    b.setWorld(arm,turn.multiply(arm.getWorldQuaternion(arm.quaternion.clone())));
  };
  p.look(.053+.042*load,-.033*sign);
  S.want.brow=.12*load;
  S.want.jaw=.086+.072*swing;
}

// 转到下一条路径时用交替的小步卸掉旧方向。寻路可在中途停下或恢复。
function pivotStep(p){
  const {b,S,dt}=p,r=S.pivot;
  S.walk=null;
  S.gather=null;
  const {duration}=r;
  r.inDoor??=!!p.m.prevInWashroomDoorway;
  // 根节点已经越过门洞时，转身后摆的肘腕仍在门边，整步都要给它们留空间。
  r.leavingDoor??=S.doorDist!=null && S.dist-S.doorDist<.35;
  r.elapsed+=dt;
  const u=clamp(r.elapsed/duration,0,1),k=mix(u,ease(u,0,1),.23);
  const s=r.direction,progress=(r.count+u)/r.steps;
  const swing=sin(PI*u),load=sin(PI*progress);
  const lead=sin(PI*ease(progress,0,.84));
  const trailing=sin(PI*ease(progress,.20,1));
  const support=r.lift===0?-1:1;
  const sway=support*.031*swing-.019*s*load;
  p.hip(sway,mix(r.height,.852-.029*load-.008*swing,ease(r.count+u,0,.66)),-.013-.021*lead);
  b.turn('hips',.047+.025*load,s*(.106*trailing-.17*lead),support*.048*swing);
  b.turn('spine',.039+.036*load,s*(.35*lead-.088*trailing),-.072*s*load);
  b.turn('chest',.022,s*(.26*lead-.126*trailing),-.021-.037*s*trailing);
  b.turn('shoulderL',0,.20*s*lead,-.083-.053*trailing);
  b.turn('shoulderR',0,.14*s*lead,.014+.071*trailing);
  const legs=sides.map((side,i)=>{
    const sign=i?-1:1,free=i===r.lift,foot=r.feet[i];
    const point=b.local(foot.point);
    const diff=foot.yaw-S.facing;
    let twist=Math.atan2(sin(diff),cos(diff)),pitch=foot.pitch;
    if(free){
      // 门洞内换向时收窄横跨、缩短前探，让摆动脚的脚尖绕过门柱。
      const narrow=r.inDoor ? 1 : 0;
      const next=p.still?-sign*.045:Math.min(.15-.06*narrow,(.05-.023*narrow)*p.m.speed);
      const goal=v(sign*(.145-.02*narrow),ankle,next);
      // 折返的倒数第二步先向新路径落脚，给最后一只脚留下摆过来的空间。
      if(r.standing&&r.count===r.steps-2){
        const ahead=p.m.yaw-S.facing;
        const yaw=clamp(Math.atan2(sin(ahead),cos(ahead)),-1.28,1.28);
        goal.applyAxisAngle(v(0,1,0),yaw);
        twist+=yaw*k;
      }
      point.lerp(goal,p.still?k:k+.118*swing);
      point.x+=sign*.062*swing;
      point.y+=.078*swing;
      pitch*=1-k;
      twist*=1-k;
    }else if(point.y>ankle){
      // 原地折返的第一步先把支撑脚落平，沿用进弯时的水平落点。
      const settle=ease(u,0,r.standing&&r.count===0 ? .21 : .42);
      point.y=mix(point.y,ankle,settle);
      pitch*=1-settle;
    }
    // 大角度急拐时放开够不着的旧落点，脚不能把骨盆拉到地板下。
    const hip=b.at('upperLeg'+side);
    // 急折时旧脚点可能被甩到另一条腿的外侧。越过中线前先卸力，提脚避开。
    const crossed=(.075-sign*point.x)*(p.still ? (free?ease(u,0,.64):0) : 1);
    if(crossed>0){
      point.x+=sign*crossed;
      point.y+=.069*ease(crossed,0,.19);
    }
    const d=Math.hypot(hip.x-point.x,hip.z-point.z);
    if(d>.34 && !p.still){
      point.y=Math.max(point.y,ankle+.155*ease(d,.34,.6));
      const f=Math.min(1,.49/d);
      point.x=mix(hip.x,point.x,f);
      point.z=mix(hip.z,point.z,f);
    }
    if(!free&&crossed<=0&&point.y<ankle+.006)S.turnFoot=side;
    const limit=Math.sqrt(Math.max(0,.758**2-Math.min(.49,d)**2));
    p.hips.position.y-=Math.max(0,hip.y-point.y-limit);
    return {point,pitch,twist};
  });
  for(const [i,leg] of legs.entries()){
    const {point,pitch,twist}=leg,sign=i?-1:1;
    p.foot(sides[i],point.x,point.y,point.z,pitch,twist+.058*sign,v(.28*sign+.3*sin(twist),0,1));
    if(u===1){
      r.feet[i]={point:b.ch.modelPivot.localToWorld(point),pitch,yaw:S.facing+twist};
    }
  }
  // 外侧臂落在胸线之后，到最后一步才收回。内侧肘让开转向空间。
  const sweep=s*(.53*lead-.44*trailing);
  // 侧身时肘下随惯性滞后，肩头外展给拇指留出绕过裤腿的距离。
  const elbowRoom=r.inDoor ? (s>0 ? .08+.08*load : .27) : r.leavingDoor ? .28 : 0;
  b.face('upperArmL',.073-sweep,0,-1.29+.23*load+elbowRoom);
  freeRight(b,-.24-sweep,.49-.69*sweep+.21*trailing,.442+.23*trailing,.15*s*load,.79-.17*load);
  p.look(.039-.05*lead,-.085*s*lead);
  if(u===1){
    r.lift=1-r.lift;
    r.elapsed-=duration;
    if(++r.count===r.steps){
      S.pivot=null;
      S.exitPivot=true;
    }
  }
}

// 蹬阶的腿把人往上送，肩随支撑侧前压。下行先屈膝卸力，右手略张开稳身。
function stairHips(p,w,a,weight){
  // 踩住下一级时让支撑腿接近伸直。髋的起伏随一级台阶走一圈，停步沿用落点。
  const up=w.direction>0;
  // 从平台进入梯段时，后腿可能还没收回，髋从上一帧实际高度逐渐抬起。
  const strideHeight=up ? .937-.023*cos(2*a+.15) : .922-.024*cos(2*a-.12);
  // 末段的坡度会延续到平台上。看前方还剩多少高差，提前过渡到平地站高。
  const ahead=p.m.groundAt(0,(p.m.stair.run*(up?1.10:2.10))/p.b.ch.modelPivot.scale.x);
  const target=mix(.840,strideHeight,ease(Math.abs(ahead),0,p.m.stair.rise));
  const height=Math.min(target,(w.stairHeight??target)+.72*p.dt);
  p.hip(.024*weight,height,up?-.005:-.020);
}

function stairs(p,w,a){
  const {b,S}=p,up=w.direction>0;
  const weight=sin(a+.36),step=cos(a-.21),load=cos(2*a-.84);
  const turn=w.pivot?w.pivot.yaw*(1-ease(w.phase-w.offset,w.pivot.start,w.pivot.end+.3)):0;
  w.jog=0;
  w.spring=0;
  w.sample=null;
  stairHips(p,w,a,weight);
  b.turn('hips',up?.10:.044,turn-.114*step,.061*cos(a+.43));
  b.turn('spine',up?.137+.023*load:.088+.014*load,.141*step,-.069*weight);
  b.turn('chest',up?.025:.007,.113*step,-.026-.032*weight);
  b.turn('shoulderL',0,-.06+.072*step,-.103);
  b.turn('shoulderR',0,.048*step,.043-.024*weight);
  plant(p,0);
  b.face('upperArmL',.117+.25*step,0,-1.25);
  // 上阶先提肘再收腕，下行略张开手臂保持平衡。两者都不以手掌承重。
  const swing=cos(a-.34),follow=cos(a-.71);
  freeRight(b,up ? -.26+.36*swing : -.17+.28*swing,
    up ? .81+.48*follow : .50+.31*follow,
    up ? .29 : .44+.052*weight,.10*sin(a)-.06,up ? 1.12 : .86);
  p.look((up?-.065:.073)+.025*load,-.069+.038*weight);
  S.bracing=false;
  S.want.brow=.20;
  S.want.jaw=.1+.056*load;
  S.want.whisper=.061;
}

export function travelPose(p,id,offset){
  const {b,S,t}=p;
  if(p.m.prevInWashroomDoorway)S.doorDist=S.dist;
  if(S.pivoting){
    pivotStep(p);
    return;
  }
  const w=gait(p,id);
  const a=2*PI*w.phase;
  if(p.m.stair)return stairs(p,w,a);
  const run=w.run, stair=id==='stair_crawl'?1:0;
  const side=id==='sidle'?ease(t,0,.22):0;
  const twist=S.bank;
  const bank=Math.abs(twist);
  const weight=sin(a);
  // 加速前先探出上身，脚晚半拍追上。失衡的下压和起身错开，
  // 肩膀先歪过去，右手撑住以后，腰才一点点直回来。
  const anticipation=id==='glide' && p.chase ? ease(p.m.losDuration||0,2.68,3) : 0;
  const nearing=p.chase && !stair && !w.dive && !p.m.onStairs && id!=='blackout_blink_lunge'
    ? 1-ease(p.dist3D,2.5,3.4) : 0;
  const stumble=w.dive ? ease(t,.005,.28)*(1-ease(t,.49,1.04)) : 0;
  const crouch=w.dive ? ease(t,.085,touch)*(1-ease(t,lift,.86)) : 0;
  // 脚掌着地后膝盖吃力，脚离地时再回弹。两侧承重略有差异。
  // 失衡时保留右掌支点，恢复站高后再接回跑步。
  const jog=(p.m.onStairs||stair) ? 0 : run*(1-stumble);
  // 只在直道有这份轻快。出弯、起步给她一步接重，失衡、近扑前交回原来的支撑姿势。
  const straight=(id==='glide'||id==='rush') && (p.chase||p.m.gait===id) && !p.m.onStairs;
  w.spring=straight ? w.hurry*ease(t,0,.32)*ease(p.dist3D,2.6,3.75)*
    (1-anticipation)*(w.dive?ease(t,.92,1.32):1) : 0;
  // 加速的第一步还踩着快走时的落点，侧移和收跟随步幅一起展开。
  const carry=jog*ease(w.stride,1.20,1.75)*(w.started==null?1:ease(S.dist-w.started,0,.55));
  const sample=jog ? sampleRun(w.phase) : null;
  w.sample=sample;
  w.jog=carry;
  const pitch=stair ? .065+(S.slope>0 ? .14 : .035) : .009+.063*run+.042*anticipation;
  const rise=run ? ease(w.stride,1.20,1.73) : 0;
  const brisk=w.hurry*(1-rise);
  const keys=cycleKeys(w.phase,jog);
  const flow=w.spring;
  let hips=stair ? .82+.012*weight*weight :
    mix(.847-.014*run*rise+.008*weight*weight-.013*w.hurry+.017*w.hurry*cos(2*a+.54),.821+.66*(sample?.height??0),jog*rise)-.012*side-.045*bank;
  // 直线走路时，支撑腿经过身下，髋应在这时最高。小跑保留触地屈膝，
  // 但把动捕的下沉量换到这副骨架的腿长，离地时由腿长约束最后的伸展。
  if(!stair&&!p.m.onStairs){
    // 过支撑脚时舒展腿，换脚时让髋沿承重弧自然回落。足底锁点有最终约束权。
    const walking=mix(.843+.038*weight*weight,.882+.012*weight*weight+.35*keys[4],flow);
    const running=.851+.575*(sample?.height??0)+flow*(.019+.49*keys[4]);
    const upright=mix(walking,running,jog*rise)-.006*side-.018*bank;
    const attack=p.chase ? 1-ease(p.dist3D,2.5,3.40) : 0;
    hips=mix(upright,hips,Math.max(stumble,attack));
  }
  if(w.started!=null)hips=mix(w.startHip.y,hips,ease(S.dist-w.started,0,.37));
  const turn=w.pivot?w.pivot.yaw*(1-ease(w.phase-w.offset,w.pivot.start,w.pivot.end+.3)):0;
  const hipYaw=mix(-(stair ? .132 : .128)*cos(a),.76*(sample?.hip??0),carry);
  const lead=keys[3]*w.hurry;
  const twistBack=sample ? .42*sample.yaw-hipYaw : 0;
  const tiltBack=sample ? .38*sample.bank-.53*sample.roll : 0;
  const sway=sample ? -.12*sample.lean : 0;
  // 先把重心移到承重脚，肩头迟一点回正，避开双肩与髋一起平移。
  const stepWeight=(id==='glide'||id==='butoh_limp_drag')?(1-run)*sin(a-.22):0;
  p.hip((stair ? .023 : .012)*weight+.013*stepWeight*(1-.68*flow)+carry*sway+.03*twist-.04*crouch,mix(hips,.422,crouch),-.016+.021*flow);
  if(w.started!=null){
    const k=1-ease(S.dist-w.started,0,.35);
    p.hips.position.x=mix(p.hips.position.x,w.startHip.x,k);
    p.hips.position.z=mix(p.hips.position.z,w.startHip.z,k);
  }
  b.turn('hips',mix(.032+.022*run-.018*flow,.515,crouch),
    turn+mix(hipYaw-.16*twist,-.11*cos(a),crouch),
    mix(mix((stair ? .033 : .017)*weight,.53*(sample?.roll??0),carry),-.24,crouch));
  if(w.startRotation)p.hips.quaternion.slerp(w.startRotation,1-ease(S.dist-w.started,0,.29));
  // 动捕胸线是整段躯干的倾角。保留落地与蹬伸间的变化，避免与骨盆前倾叠加。
  const runPitch=.078+.63*((sample?.pitch??.2)-.2);
  b.turn('spine',mix(mix(mix(pitch+.028*brisk,runPitch,jog),.033+.023*jog,flow)+.052*bank+.076*nearing,.71,stumble),
    mix(mix(.092*cos(a-.15),.56*twistBack,jog)+twist*.31,.255,stumble),
    mix(mix(-.015*weight-.034*stepWeight,.62*tiltBack,jog)-.115*twist,.09,stumble));
  b.turn('chest',mix(.024-.024*w.hurry+.018*anticipation,.73,stumble),
    mix(mix(.042*cos(a-.25),.44*twistBack,jog)+twist*.38+mix((.3-.18*jog)*lead,-.48*keys[6],flow),.26,stumble),
    mix((-.055+.037*w.hurry+.38*tiltBack*jog)*(1-.85*flow)-.077*twist,.04,stumble));
  b.turn('shoulderL',0,-.035+.32*lead,-.135+.058*w.hurry-.092*lead+.04*stepWeight);
  // 跑步时胸廓已有动捕扭转，锁骨只补少量前送，避免后摆时同时耸肩。
  b.turn('shoulderR',0,mix(.039-.021*run+(.139-.105*jog)*lead,.41,stumble),
    mix(.043-.024*lead+.033*stepWeight+.25*jog*(sample?.bank??0),.03,stumble));
  if(offset)p.hips.position.add(offset);
  if(p.loadHip)p.loadHip();
  plant(p,crouch);
  arms(p,cos(a-.35),side,stair,jog,keys,nearing);
  S.bracing=false;
  if(stumble){
    b.face('upperArmL',.75,0,-1.07,stumble);
    brace(p,w);
  }
  // 看向玩家时保持头平稳。躯干在肩线下转，只有撑地后才有恢复的低头。
  const winded=w.dive ? ease(t,.48,.82)*(1-ease(t,.9,1.25)) : 0;
  const searching=id==='butoh_limp_drag' ? 1 : 0;
  const roll=straight ? .008*sin(a-.32) : -.028+.022*sin(p.now*.95)+.095*searching*sin(a*.5-.7);
  p.look(mix(.098-.058*w.hurry-.018*run+.011*sin(p.now*1.7)-.058*searching+.24*jog*((sample?.pitch??0)-.2)-.019*flow,.33,stumble)+.284*winded,
    mix(roll+.16*twist,.17,stumble));
  S.want.smile=.34*flow;
  S.want.brow=.43*winded+.105*searching;
  S.want.lids=.27*winded+.09*searching;
  S.want.jaw=.079+.018*sin(p.now*1.21);
  S.want.whisper=.07;
}

export function stairRest(p){
  const w=gait(p,'stair_crawl'),a=2*PI*w.phase,weight=sin(a);
  w.jog=0;
  w.spring=0;
  w.sample=null;
  stairHips(p,w,a,weight);
  p.b.turn('hips',.032,-.132*cos(a),.033*weight);
  plant(p,0);
}

export function glide(p){travelPose(p,'glide');}
export function sidle(p){travelPose(p,'sidle');}
export function rush(p){travelPose(p,'rush');}
