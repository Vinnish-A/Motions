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
  // 只让赶路时的双脚少跟一小段。起步、转向、撑地和上下梯不补位移。
  const free=id==='blackout_blink_lunge' ? 0 : hurry*(1-ease(Math.abs(S.bank),0,.5))*
    (w.started==null?1:ease(S.dist-w.started,0,.42))*(w.dive?ease(p.t,.90,1.24):1);
  const pace=mix(1.815,3.13,run);
  const slip=Math.max(0,moved-pace*p.dt)*free;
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
    w.fromHeight=p.hips.position.y;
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
    if(slip&&foot?.arc){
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
  const z=mix(start.z,target,foot.arc?advance:swing);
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
  // 后脚在脚尖离地前先提跟。摆动时由脚腕接着向前收。
  const rollOut=w.hurry*(1-w.run)*(foot.start?0:1)*.18*
    ease(f,foot.support-.135,foot.support)*(1-ease(u,0,.25));
  const heel=.12*brisk*ease(u,.54,.80)*(1-ease(u,.80,1));
  // 支撑末段绕前脚掌提跟，离地后再收小腿，落脚时把脚掌摊平。
  const toe=climb?.147*ease(f,.32,.50)*(1-ease(u,.1,.42))+.155*air:.157*ease(u,.14,.47)*(1-ease(u,.785,1));
  const pitch=m.stair ? toe : rollOut-heel+mix(roll*(m.onStairs ? .16+.52*w.run : .12+.15*w.hurry+.18*w.run),
    sample ? air*clamp(.82*sample.pitch,-.13,.84) : 0,w.jog*load)+(1-load)*(foot.start?.pitch??0);
  const clear=pitch>0?.147*sin(pitch):-.057*sin(pitch);
  // 膝盖不过分前送。提跟的峰值落在脚还处于髋后的时刻。
  const raise=sample ? Math.max(clear+.032*flight,(sample.y-.12)*(.60-.21*ease(u,.37,.67))*air) : 0;
  const y=surface+mix(clear+flight*(m.stair ? (climb?.023:.014) : .034+.067*w.run),raise,w.jog*load)+(1-load)*((foot.start?.y??ankle)-ankle);
  // 支撑脚在世界坐标里锁住整只脚掌。转弯时，离地的脚按剩余摆幅转向。
  const delta=w.heading-foot.yaw;
  foot.yaw+=Math.atan2(sin(delta),cos(delta))*advance;
  foot.swing=swing;
  const twist=Math.atan2(sin(foot.yaw-w.heading),cos(foot.yaw-w.heading));
  if(m.stair)foot.point=b.ch.modelPivot.localToWorld(v(x,y,z));
  return {x,y,z,pitch,yaw:.058*s+twist,twist};
}

// 膝盖不能靠伸长骨骼够地。落脚跨度较大时，骨盆顺着支撑腿弧线下降。
export function lowerHipForFoot(p,side,target){
  const hip=p.b.at('upperLeg'+side);
  const dx=target.x-hip.x,dz=target.z-hip.z;
  const available=Math.sqrt(Math.max(0,.758**2-dx*dx-dz*dz));
  const excess=hip.y-target.y-available;
  p.hips.position.y-=.5*(excess+Math.hypot(.008,excess));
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

function arms(p,swing,run,side,stair,jog){
  const {b}=p;
  // 左肩随步相，左上臂跟着摆，肘下由残连组织带动。
  const sample=p.S.walk.sample;
  const drag=sample ? .038-1.98*sample.left : 0;
  const fast=p.S.walk.hurry;
  const brisk=fast*(1-run);
  b.face('upperArmL',mix(.075+.125*run+(.082+.032*run+.108*brisk)*swing,drag,jog),0,-1.31-.025*side+.055*fast);
  // 右肘随反侧腿摆到身后，前臂屈起，手指松曲。只在扑抓时翻掌。
  const shoulder=b.at('upperArmR');
  const back=run*(1-swing)*.5;
  const hand=shoulder.clone().add(v(-.076-.04*side-.043*stair-.015*run,
    -.407+.041*stair+.012*swing+.009*run+.061*back*back,
    .026+.059*stair+.103*swing-.072*run-.045*back));
  // 赶上来时屈肘收手，前摆稍高，手掌不越过胸口。
  hand.y+=brisk*(.077+.032*swing+.014*swing*swing);
  hand.z+=brisk*(.035*swing+.014);
  const pole=v(-.37+.22*run,-.62,-.85);
  if(sample){
    // 原片在前摆时手臂会横过胸口。收窄横摆，肘、腕仍沿各自的动捕轨迹。
    const {ex,ey,ez,xr,yr,zr}=sample;
    const target=shoulder.clone().add(v(-.049+.32*xr,-.158+.51*yr,-.034+.70*zr));
    hand.lerp(target,jog);
    pole.lerp(v(-.19+ex,-.61+ey,-.88+ez).normalize(),jog);
  }
  const bend=Math.abs(p.S.bank);
  hand.y+=.142*bend;
  hand.z+=.062*bend;
  hand.x-=.087*Math.max(0,p.S.bank);
  const inside=jog*ease(hand.z-shoulder.z,.08,.19);
  hand.x=Math.min(hand.x,p.hips.position.x-.19-.036*brisk-.033*run-.012*jog+.050*inside);
  b.limb('upperArmR','lowerArmR','handR',hand,pole);
  const dir=b.at('handR').sub(b.at('lowerArmR')).normalize();
  b.hand('R',dir,v(.96,.08-.12*jog,.18-.12*jog));
  b.fingers('R',.32+.75*fast+.10*jog+.04*jog*(1-swing),.052-.026*fast);
  if(fast)b.turn('thumb1R',.15,-.14,.41+.29*fast);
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

// 转到下一条路径时用交替的小步卸掉旧方向。寻路可在中途停下或恢复。
function pivotStep(p){
  const {b,S,dt}=p,r=S.pivot;
  S.walk=null;
  S.gather=null;
  const {duration}=r;
  r.elapsed+=dt;
  const u=clamp(r.elapsed/duration,0,1),k=mix(u,ease(u,0,1),.23);
  const s=r.direction,load=sin(PI*(r.count+u)/r.steps);
  const swing=sin(PI*u);
  const sway=(r.lift===0?-1:1)*.036*swing;
  p.hip(sway,mix(r.height,.844-.028*load-.009*swing,ease(r.count+u,0,.66)),-.024);
  b.turn('hips',.063,-.18*s*load,.05*swing);
  b.turn('spine',.068,.29*s*load,-.06*s*load);
  b.turn('chest',.016,.26*s*load,-.025);
  const legs=sides.map((side,i)=>{
    const sign=i?-1:1,free=i===r.lift,foot=r.feet[i];
    const point=b.local(foot.point);
    const diff=foot.yaw-S.facing;
    let twist=Math.atan2(sin(diff),cos(diff)),pitch=foot.pitch;
    if(free){
      const next=p.still?-sign*.045:Math.min(.15,.05*p.m.speed);
      const goal=v(sign*.145,ankle,next);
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
      point.y=mix(point.y,ankle,ease(u,0,.53));
      pitch*=1-ease(u,0,.53);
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
  b.face('upperArmL',.18,0,-1.28);
  const hand=b.at('upperArmR').add(v(-.125-.10*load,-.36+.07*load,.085));
  b.limb('upperArmR','lowerArmR','handR',hand,v(-.42,-.6,-.78));
  b.hand('R',b.at('handR').sub(b.at('lowerArmR')).normalize(),v(1,0,0));
  b.fingers('R',.53,.05);
  p.look(.046,-.08*s*load);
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
  w.sample=null;
  stairHips(p,w,a,weight);
  b.turn('hips',up?.10:.044,turn-.114*step,.061*cos(a+.43));
  b.turn('spine',up?.137+.023*load:.088+.014*load,.141*step,-.069*weight);
  b.turn('chest',up?.025:.007,.113*step,-.026-.032*weight);
  b.turn('shoulderL',0,-.06+.072*step,-.103);
  b.turn('shoulderR',0,.093*step,.046-.052*weight);
  plant(p,0);
  b.face('upperArmL',.117+.25*step,0,-1.25);
  const swing=cos(a-.49);
  const hand=b.at('upperArmR').add(up
    ?v(-.073-.021*swing,-.29+.051*swing,.013+.142*swing)
    :v(-.143-.049*weight,-.329+.034*swing,-.025+.095*swing));
  hand.x=Math.min(hand.x,p.hips.position.x-.261);
  b.limb('upperArmR','lowerArmR','handR',hand,v(-.26,-.63,-.87));
  const axis=b.at('handR').sub(b.at('lowerArmR')).normalize();
  b.hand('R',axis,v(.95,up?-.05:-.29,.13));
  b.fingers('R',up?1.12:.86,.023);
  b.turn('thumb1R',.15,-.14,.72);
  p.look((up?-.065:.073)+.025*load,-.069+.038*weight);
  S.bracing=false;
  S.want.brow=.20;
  S.want.jaw=.1+.056*load;
  S.want.whisper=.061;
}

export function travelPose(p,id,offset){
  const {b,S,t}=p;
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
  const stumble=w.dive ? ease(t,.005,.28)*(1-ease(t,.49,1.04)) : 0;
  const crouch=w.dive ? ease(t,.085,touch)*(1-ease(t,lift,.86)) : 0;
  // 脚掌着地后膝盖吃力，脚离地时再回弹。两侧承重略有差异。
  // 失衡时保留右掌支点，恢复站高后再接回跑步。
  const jog=(p.m.onStairs||stair) ? 0 : run*(1-stumble);
  // 加速的第一步还踩着快走时的落点，侧移和收跟随步幅一起展开。
  const carry=jog*ease(w.stride,1.20,1.75)*(w.started==null?1:ease(S.dist-w.started,0,.55));
  const sample=jog ? sampleRun(w.phase) : null;
  w.sample=sample;
  w.jog=carry;
  const pitch=stair ? .065+(S.slope>0 ? .14 : .035) : .042+.063*run+.042*anticipation;
  const rise=run ? ease(w.stride,1.20,1.73) : 0;
  const brisk=w.hurry*(1-rise);
  let hips=stair ? .82+.012*weight*weight :
    mix(.847-.014*run*rise+.008*weight*weight-.013*w.hurry+.017*w.hurry*cos(2*a+.54),.821+.66*(sample?.height??0),jog*rise)-.012*side-.045*bank;
  // 直线走路时，支撑腿经过身下，髋应在这时最高。小跑保留触地屈膝，
  // 但把动捕的下沉量换到这副骨架的腿长，离地时由腿长约束最后的伸展。
  if(!stair&&!p.m.onStairs){
    const walking=.843+.038*weight*weight;
    const running=.851+.575*(sample?.height??0);
    const upright=mix(walking,running,jog*rise)-.006*side-.018*bank;
    const attack=p.chase ? 1-ease(p.dist3D,2.5,3.40) : 0;
    hips=mix(upright,hips,Math.max(stumble,attack));
  }
  if(w.started!=null)hips=mix(w.fromHeight,hips,ease(S.dist-w.started,0,.37));
  const turn=w.pivot?w.pivot.yaw*(1-ease(w.phase-w.offset,w.pivot.start,w.pivot.end+.3)):0;
  const hipYaw=mix(-(stair ? .132 : .128)*cos(a),.76*(sample?.hip??0),carry);
  const twistBack=sample ? .42*sample.yaw-hipYaw : 0;
  const tiltBack=sample ? .38*sample.bank-.53*sample.roll : 0;
  const sway=sample ? -.18*sample.lean : 0;
  p.hip((stair ? .023 : .012)*weight+carry*sway+.03*twist-.04*crouch,mix(hips,.422,crouch),-.016);
  b.turn('hips',mix(.032+.022*run,.515,crouch),
    turn+mix(hipYaw-.16*twist,-.11*cos(a),crouch),
    mix(mix((stair ? .033 : .017)*weight,.53*(sample?.roll??0),carry),-.24,crouch));
  // 动捕胸线是整段躯干的倾角。保留落地与蹬伸间的变化，避免与骨盆前倾叠加。
  const runPitch=.101+.63*((sample?.pitch??.2)-.2);
  b.turn('spine',mix(mix(pitch+.028*brisk,runPitch,jog)+.052*bank,.71,stumble),
    mix(mix(.092*cos(a-.15),.56*twistBack,jog)+twist*.31,.255,stumble),
    mix(mix(-.015*weight,.62*tiltBack,jog)-.115*twist,.09,stumble));
  b.turn('chest',mix(.034-.027*w.hurry+.018*anticipation,.73,stumble),
    mix(mix(.042*cos(a-.25),.44*twistBack,jog)+twist*.38,.26,stumble),
    mix(-.055+.037*w.hurry-.077*twist+.38*tiltBack*jog,.04,stumble));
  b.turn('shoulderL',0,-.035+.079*w.hurry*cos(a-.16),-.135+.058*w.hurry);
  b.turn('shoulderR',0,mix(.048-.088*run+.12*jog*(sample?.yaw??0),.41,stumble),mix(.026+.24*jog*(sample?.bank??0),.03,stumble));
  if(offset)p.hips.position.add(offset);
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
  p.look(mix(.098-.058*w.hurry-.018*run+.011*sin(p.now*1.7)+.135*searching+.24*jog*((sample?.pitch??0)-.2),.33,stumble)+.284*winded,
    mix(-.028-.066*listen+.022*sin(p.now*.95)+.16*twist,.17,stumble)-.088*searching+.14*jog*(sample?.bank??0));
  S.want.brow=.43*winded+.26*searching;
  S.want.lids=.27*winded+.09*searching;
  S.want.jaw=.079+.018*sin(p.now*1.21);
  S.want.whisper=.07;
}

export function stairRest(p){
  const w=gait(p,'stair_crawl'),a=2*PI*w.phase,weight=sin(a);
  w.jog=0;
  w.sample=null;
  stairHips(p,w,a,weight);
  p.b.turn('hips',.032,-.132*cos(a),.033*weight);
  plant(p,0);
}

export function glide(p){travelPose(p,'glide');}
export function sidle(p){travelPose(p,'sidle');}
export function rush(p){travelPose(p,'rush');}
