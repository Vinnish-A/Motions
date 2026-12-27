// 从直播间桌前进入。双手先放开笔，再撑桌；控件在玻璃外，触点取本帧解完的骨骼位置。
import { Vector3 as V, Quaternion as Q, Euler } from 'three';
import { ease } from '../stage/rig.js';
import { handAsWrist, handFlat } from '../stage/actions.js';
import { turnChair } from './seat-return.js';

const TOUCH = 3.12, READY = TOUCH+4.34, HIT = READY+.58;
const smoother = (c,a,b) => c.w(a,b,ease.smoother);
const arc = k => Math.sin(Math.PI*k);

function project(c,v) {
  const p=v.project(c.env.camera);
  return [.5+p.x/2,.5-p.y/2];
}

function contact(c,when,kind,index=0) {
  if(c.inst.cancelAfterLanding) return;
  c.at(when,()=>{
    c.inst.afterPose=()=>{
      const {rig,opts,perf,inst}=c;
      let data;
      if (kind==='tap' || kind==='touch' && inst.name==='player_control_rebuke') {
        const [x,y]=project(c,rig.nb('rightIndexDistal').localToWorld(new V(-.022,-.003,0)));
        data={x,y,index};
      } else {
        const palms={};
        for(const side of ['L','R']) palms[side]=project(c,rig.effectorWorld(side,'palm'));
        data={palms};
      }
      perf.emit('motionCue',{phase:kind,...data});
      const pending=opts[kind]?.(data);
      if (kind==='touch' && inst.name==='player_control_rebuke' && pending?.then) {
        inst.params.waiting=true;
        pending.then(()=>{ inst.params.waiting=false; },error=>{
          console.error('[player_control_rebuke]',error);
          inst.cancelAfterLanding=inst.done=true;
        });
      }
    };
  });
}

// 按在玻璃上的手掌始终朝前，转腕时先让指尖离开桌面，手肘沿两侧张开。
function arm(c,side,brace,lift,reach,flat,ear=0,impact=0) {
  const {P,rig,cfg}=c, h=P[side], s=side==='L'?1:-1;
  const base=handAsWrist(rig,side,h);
  const pad={...h,pos:new V(),d1:new V(),d2:new V(),pole:new V()};
  // 键盘两边可落手的空隙很窄。右掌靠本子左边，左掌避开右边的第二只杯子。
  handFlat(pad,new V(s<0 ? -.152 : rig.cup2?.visible ? .162 : .19,cfg.desk.top+.024,.297),side,-.10);
  const at=base.pos.lerp(rig.wristFor(side,pad),brace);
  at.y+=.045*arc(brace);
  const finger=new V(.39,.57,.72).lerp(new V(s*.10,1,-.16),flat).normalize();
  const palm=new V(.16,-.82,.57).lerp(new V(0,.16,1),flat).normalize();
  // 贴屏后抽回到耳边。食指向内，指腹停在头发外侧。
  if (ear) {
    finger.lerp(new V(.48,.83,-.27),ear).normalize();
    palm.lerp(new V(.87,-.45,-.16),ear).normalize();
    reach.lerp(c.head(-.133,.024,.059),ear);
  }
  const goal={...h,eff:flat===1?'palm':'tip',pos:reach,a1:'f',a2:'p',d1:finger,d2:palm};
  const contact=rig.wristFor(side,goal);
  if (flat>0 && flat<1) contact.lerp(rig.wristFor(side,{...goal,eff:'palm'}),flat);
  h.pos.lerpVectors(at,contact,lift);
  h.pos.x+=s*(.053*arc(lift)+.075*arc(ear));
  h.pos.y+=.063*arc(lift)+.04*arc(ear);
  h.eff='wrist'; h.a1='f'; h.a2='p';
  h.d1.copy(base.f).lerp(pad.d1,brace).lerp(finger,lift).normalize();
  h.d2.copy(base.p).lerp(pad.d2,brace).lerp(palm,lift).normalize();
  h.pole.lerp(pad.pole,brace).lerp(new V(s*(.7-.29*impact),-.74-1.25*impact,-.43),lift);
  h.grip2='desk_brace'; h.gmix=brace;
  if (lift>0) {
    h.grip='desk_brace'; h.grip2=flat===1 ? 'press' : 'point'; h.gmix=lift;
    if (lift===1) {
      h.grip='point'; h.grip2='press'; h.gmix=flat;
    }
  }
  h.hl=.036-.029*impact;
}

function posture(c,stand,lean,near,lock,impact=0) {
  const {P,rig}=c;
  rig._allowWideSeatedArm=true;
  c.perf.writePause=true;
  const height=c.cfg.desk.top+.033-rig.hipRest.y;
  P.hip.set(-.014*arc(stand),height*stand,-.122*stand+.070*near);
  P.lean.x+=.25*stand+.31*lean+.08*near+.078*arc(stand);
  P.lean.z+=.042*lean*(1-near);
  P.hinge=.086*lean+.066*near;
  P.head.x-=.25*lean+.13*stand+.105*near;
  P.head.z-=.079*near;
  P.shR.y+=.17*lean; P.shL.y+=.105*lean;
  P.gaze.lerp(c.look('camera'),lock);
  P.headFollow=P.headFollow*(1-lock)+.24*lock;
  P.noise*=1-lock; P.breath*=1-.78*lock;
  if(lock>.72) { P.blink=false; P.fixate='lock'; }
  P.lid*=1-lock;
  Object.assign(P.hl,{body:.053-.042*impact,head:.044-.029*impact,gazeHead:.055,pole:.06});
  rig.hairFront=.54*near;
  // 双手按住玻璃后画面已经暂停，机位也必须停死。
  const rise = c.inst.name==='player_control_rebuke';
  const zoom = rise ? 1+.46*smoother(c,.43,1.74)+.20*smoother(c,1.56,TOUCH-.14) : 1+.48*near;
  c.env.controlShot(zoom,rise ? .035 : .39);
}

function standUp(c,stand,back) {
  const {rig}=c;
  const legs=c.saved('legs',()=>['left','right'].flatMap((side,i)=>['UpperLeg','LowerLeg'].map((part,j)=>{
    const bone=rig.nb(side+part);
    return {bone,from:bone.quaternion.clone(),to:new Q().setFromEuler(new Euler(j ? .15 : -.16,0,j ? 0 : i ? .04 : -.04))};
  })));
  for (const {bone,from,to} of legs) bone.quaternion.slerpQuaternions(from,to,stand);
  turnChair(c.env,.076*back,.16*back);
}
function finish(c) {
  for(const {bone,from} of c.inst.params.legs||[]) bone.quaternion.copy(from);
  if (c.inst.params.legs) turnChair(c.env,0);
  c.rig.hairFront=0;
  c.env.controlShot(null);
  c.P.L.grip2=c.P.R.grip2=null;
}
const base={group:'story',layer:'body',hands:'both',pen:'free',interruptible:false,end:finish};

export const rebuke={
  ...base,name:'player_control_rebuke',zh:'放笔撑桌站起，指尖按住画面慢慢划过，双掌拍向镜头',
  dur:()=>HIT+1.03,
  run(c) {
    const p=c.inst.params;
    // 不让上一帧多出来的时间反复抬起左手。后撤蓄力要等停顿真的结束。
    if (p.waiting && c.t>READY) c.inst.t=READY;
    const stand=smoother(c,.76,2.1), slide=smoother(c,TOUCH+.36,READY-.24);
    const pull=smoother(c,READY,READY+.36), strike=smoother(c,READY+.35,HIT-.04);
    const ready=pull*(1-strike), near=slide*(1-.32*ready);
    const impact=smoother(c,READY+.33,HIT-.02);
    standUp(c,stand,smoother(c,.40,1.54));
    posture(c,stand,smoother(c,.25,1.83),near,smoother(c,0,.51),impact);
    const brace=smoother(c,.04,.58);
    const R=new V(-.166+.029*slide,1.494-.064*slide,.64);
    R.lerp(new V(-.184,1.396,.543),pull);
    R.z-=.16*ready;
    arm(c,'R',brace,smoother(c,1.71,TOUCH-.14),R,smoother(c,READY,READY+.23),0,impact);
    arm(c,'L',brace,smoother(c,READY,READY+.35),new V(.184,1.396,.345+.198*strike),1,0,impact);
    contact(c,TOUCH,'touch'); contact(c,HIT,'slam');
  },
};

// 玩家先恢复播放或声音时，固定当时各段进度，再从当前姿态一起收手。
function gesture(c) {
  const {inst,opts,t}=c, p=inst.params;
  if (p.abort==null && (p.cancel || opts.valid?.()===false)) {
    p.abort=t;
    inst.cancelAfterLanding=true;
    inst.dur=Math.min(inst.dur,t+.72);
  }
  if (p.abort==null) return c.env4.bind(c);
  const fade=1-c.w(p.abort,inst.dur);
  return (...times)=>fade*c.env4.call({t:p.abort},...times);
}

export const pauseStare={
  ...base,name:'player_pause_stare',zh:'双手按住玻璃，贴近盯住玩家，再慢慢放下双手',
  dur:()=>6.3,
  run(c) {
    const phase=gesture(c);
    const lean=phase(.16,1.79,4.53,6.23), near=phase(.75,2.35,4.44,5.74);
    posture(c,0,lean,.75*near,phase(0,.42,5.45,6.28));
    const brace=phase(0,.52,5.64,6.28);
    for (const side of ['R','L']) {
      const s=side==='L'?1:-1;
      arm(c,side,brace,phase(s>0 ? .63 : .44,s>0 ? 1.81 : 1.62,4.72,5.87),new V(s*.172,1.344,.585),1);
    }
    contact(c,2.0,'touch');
  },
};

export const muteTap={
  ...base,name:'player_mute_tap',zh:'探身用右手食指轻敲两下玻璃，偏头指向耳朵',
  dur:()=>4.9,
  run(c) {
    const phase=gesture(c);
    const lean=phase(.14,1.14,3.94,4.82), ear=phase(1.98,2.96,3.78,4.53);
    const brace=phase(0,.43,4.3,4.86), lift=phase(.38,1.23,4.03,4.72);
    const knock=phase(1.41,1.58,1.62,1.79);
    posture(c,0,lean,0,phase(0,.52,4.0,4.86));
    c.P.head.z-=.14*ear;
    arm(c,'L',brace,0,new V(),0);
    arm(c,'R',brace,lift,new V(-.162,1.38,.642-.088*knock),0,ear);
    contact(c,1.37,'tap'); contact(c,1.91,'tap',1);
  },
};
