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
  return stride*support*.5-(m.onStairs?.085:.016);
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
  const run=ease(m.speed,1.55,3.65);
  // 每次同脚着地之间的距离。1.25、2.6、3.6 m/s 约为每秒 2.1、3.3、3.9 步。
  const stride=stair ? 2*stair.run : clamp(.86+.278*m.speed,.76,1.88);
  let w=S.walk;
  const direction=stair ? Math.sign(m.groundAt(0,stride)-m.groundAt(0,-stride))||w?.direction||1 : 0;
  const approach=stair&&w?.direction===0?w.feet:null;
  // 从最后一级迈上平台，后脚仍踩着原踏面，等离地才换平地步幅。
  if(!w||S.dist<w.dist||travel>1||(stair&&!w.direction)){
    const offset=approach&&direction<0&&approach.R.planted?.5:0;
    w=S.walk={stride,phase:0,offset,dist:S.dist,direction,step:0,side:'',feet:{},turn:0};
  }else if(direction&&direction!==w.direction)reverse(p,w,direction);
  w.direction=direction;
  w.along=stair?.along;
  if(!stair)w.pivot=null;
  if(w.id!==id){
    // 只在远起的一次直道加速中失衡。进入转角、楼梯或近扑即释放支点。
    const starting=m.losDuration==null || m.losDuration<=3+p.dt+.0001;
    w.dive=starting&&id==='rush'&&p.chase&&p.dist3D>5.05&&!m.onStairs&&!w.usedDive;
    if(w.dive)w.usedDive=true;
    w.palm=null;
  }
  w.id=id;
  w.run=run;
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
      const support=stair ? .49 : mix(.52,.325,run);
      const lead=leadFor(m,direction,w.stride,support);
      const x=s*(stair ? .082 : .068+.008*run);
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
  const swing=ease(u,0,1);
  const planted=m.travel==null ? v(foot.x,ankle,(lead-f*w.stride)/scale) : b.local(foot.anchor);
  const previous=foot.swing||0;
  const advance=swing>previous?(swing-previous)/(1-previous):0;
  // 过弯时从脚上一帧的世界位置继续摆向新落点，不能绕根节点瞬间转过去。
  const start=foot.arc?b.local(foot.arc):planted;
  const turning=w.pivot&&w.phase<w.pivot.end+w.offset&&side!==w.pivot.stance;
  const x=mix(start.x,foot.x,foot.arc?advance:swing)-(turning?s*.10*sin(PI*swing):0);
  const nextLead=leadFor(m,w.direction,w.stride,mix(.52,.325,w.run));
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
  const pitch=roll*(m.stair ? .05 : .16+.52*w.run);
  const y=surface+.147*sin(pitch)+flight*(m.stair ? .069 : .034+.067*w.run);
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
    const knee=v(side==='L' ? .11+.67*crouch : -.11-.53*crouch,0,1);
    if(twist)knee.applyAxisAngle(v(0,1,0),.65*twist);
    p.foot(side,x,y-ground,z,pitch,yaw,knee);
  }
}

function pendulum(p,swing,run,side,stair){
  const {b}=p;
  // 只给左上臂角度，肘下留给被动摆动。
  b.face('upperArmL',.04+(.20+.21*run)*swing,0,-1.30-.03*side);
  const shoulder=b.at('upperArmR');
  const forward=(.13+.125*run)*swing;
  const hand=shoulder.clone().add(v(-.083-.049*side-.061*stair,
    -.40+.085*run+.07*Math.abs(forward)+.055*stair,.031+forward+.09*run));
  hand.x=Math.min(hand.x,p.hips.position.x-.198);
  b.limb('upperArmR','lowerArmR','handR',hand,v(-.42,-.36,-1));
  const down=b.at('handR').sub(b.at('lowerArmR')).normalize();
  b.hand('R',down,v(.95,-.17,.24));
  b.fingers('R',.22+.09*run,.075);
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
  const hips=.858+.012*weight*weight-.024*run-.038*stair-.012*side;
  const bend=.065+.096*run+stair*(S.slope>0 ? .14 : .035);
  const crouch=w.dive ? ease(t,.02,touch)*(1-ease(t,lift,.83)) : 0;
  const sink=(rest,low)=>mix(rest,low,crouch);
  p.hip(.023*weight-.04*crouch,sink(hips,.422),-.016);
  const turn=w.pivot?w.pivot.yaw*(1-ease(w.phase-w.offset,w.pivot.start,w.pivot.end+.3)):0;
  b.turn('hips',sink(.032+.022*run,.515),turn+sink(-.132*cos(a)+twist*.28,-.11*cos(a)),sink(.033*weight,-.24));
  b.turn('spine',sink(bend,.71),sink(.15*cos(a-.15)+twist*.18,.255),sink(-.025*weight,.09));
  b.turn('chest',sink(.045+.05*run,.73),sink(.088*cos(a-.25)+twist*.30,.26),sink(-.048+.066*twist,.04));
  b.turn('shoulderL',0,-.035,-.10);
  b.turn('shoulderR',0,sink(.066,.41),sink(.026,.03));
  plant(p,crouch);
  pendulum(p,cos(a-.35),run,side,stair);
  S.bracing=false;
  if(crouch){
    b.face('upperArmL',.55,0,-.42,crouch);
    brace(p,w);
  }
  // 她的脸比身子先转过去，跑得再急也像在等对面说话。
  p.look(sink(.108-.035*run+.014*sin(p.now*1.7),.33),
    sink(-.11+.051*sin(p.now*.95)+.16*twist,.17));
  S.want.jaw=.079+.018*sin(p.now*1.21);
  S.want.whisper=.07;
}

export function stairRest(p){
  const w=gait(p,'stair_crawl'),a=2*PI*w.phase,weight=sin(a);
  p.hip(.023*weight,.82+.012*weight*weight,-.016);
  p.b.turn('hips',.032,-.132*cos(a),.033*weight);
  plant(p,0);
}

export function glide(p){travelPose(p,'glide');}
export function sidle(p){travelPose(p,'sidle');}
export function rush(p){travelPose(p,'rush');}
