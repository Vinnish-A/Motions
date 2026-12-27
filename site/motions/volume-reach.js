// 播放器和预览共用。让食指在实际按钮上落下，桌前拍摄距离、播放器宽度都可能变。
import { Vector3 as V } from 'three';
import { handAsWrist, handFlat } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const tip = rig => rig.nb('rightIndexDistal').localToWorld(new V(-.022,-.003,0));
const touch = 2.18, dragStart = 2.39, dragEnd = 3.55;

function hand(c, side, target, forward, palm, pole, grip, amount, arc) {
  const h = c.P[side], home = handAsWrist(c.rig,side,h);
  h.eff='wrist'; h.a1='f'; h.a2='p';
  h.d1.copy(home.f).lerp(forward,amount).normalize();
  h.d2.copy(home.p).lerp(palm,amount).normalize();
  h.pole.lerp(pole,amount);
  h.pos.lerpVectors(home.pos,target,amount);
  h.pos.y+=arc*Math.sin(Math.PI*amount);
  h.grip2=grip; h.gmix=amount; h.fingers=null;
}

const controls = {
  name:'player_controls', zh:'看向播放器，撑桌探身按播放键或把音量推回去，再收回手',
  group:'story', layer:'body', hands:'both', pen:'free', interruptible:false,
  dur:(_r,o)=>o?.drag || !o?.target ? 5.3 : 4.18,
  run(c) {
    const {rig,P,opts,env,inst}=c, p=inst.params;
    const live=!!opts.target, button=opts.control==='resume';
    const sliding=!!opts.drag || !live;
    const release=sliding ? dragEnd+.18 : touch+.28;
    const t=c.t, k=sliding ? c.w(dragStart,dragEnd) : 0;
    if (!live) env.showVolumeSlider?.(k);
    if (!p.abort && (p.cancel || opts.valid?.()===false)) {
      p.abort=t; inst.cancelAfterLanding=true;
      inst.dur=Math.min(inst.dur,t+1.2);
    }
    const waitForContact=time=>{
      p.delay=(p.delay||0)+Math.max(0,t-time);
      if (p.delay>.85) p.cancel=true;
      else inst.t=time;
    };
    // 中断也从此刻的姿态收回，已经放下的手不能重新抬一次。
    const phase=(a,b,r,s)=>{
      const at=p.abort ?? t;
      const rising=ease.smoother((at-a)/(b-a));
      const back=ease.smoother((at-release-r)/(s-r));
      return rising*(1-back)*(p.abort ? 1-c.w(p.abort,inst.dur) : 1);
    };
    const reach=phase(.73,2.04,.04,1.12), lean=phase(.38,1.84,.29,1.36);
    const brace=phase(.14,.86,.82,1.46), look=phase(0,.56,.38,1.31);
    const stand=phase(.22,1.15,.58,1.49);
    const hit=tip(rig);
    const target = live ? (p.abort ? p.screen : opts.target(sliding ? k : undefined)) : null;
    if (target) p.screen=target;
    const aim=z=>live && target ? env.controlPoint(target,z) :
      env.volumeTarget?.(z) || new V(-.39+.15*k,1.055,z);
    // 播放键靠近镜头中心，留出屈肘余量。手指弯下时提前带起手腕，
    // 让指腹沿弧线抵达，最后几帧只补投影误差。
    const focus=aim(button ? .612 : .605);
    const offset=c.saved('offset',()=>button ? new V(-.015,.015,0) : new V());
    if (reach>.985 && !p.abort) {
      const err=aim(hit.z).sub(hit);
      offset.addScaledVector(err,.36).clampLength(0,.13);
      // 骨骼是上一帧解出来的。拖动回执对应刚到达的刻度，手再去下一格。
      const reached = p.lastK ?? 0;
      p.lastK=k;
      const close=!live || env.controlDistance(hit,sliding ? opts.target(reached) : target)<5;
      if(t>=touch && !p.touched) {
        if (close) {
          p.touched=true; c.emit(0,'motionCue',{phase:'grip'});
          if(opts.touch?.()===false) p.cancel=true;
        } else waitForContact(touch);
      }
      if (p.touched && sliding && !p.released && !p.cancel && t>=dragStart) {
        c.emit(0,'motionCue',{phase:'drag'});
        if (close) {
          if(opts.drag?.(reached)===false) p.cancel=true;
          if(reached===1) p.released=true;
        } else if (k===1) waitForContact(dragEnd);
      }
      if (p.touched && ((!sliding && t>=release) || p.released)) c.emit(0,'motionCue',{phase:'release'});
    }
    rig._allowWideSeatedArm=true;
    const second=rig.cup2?.visible;
    const left=button ? (second ? .04 : -.11) : .32;
    P.hip.set(button ? .014*lean:-.053*lean,.052*stand-.03*lean,-.025*stand);
    P.lean.lerp(new V(button ? .72:.84,button ? .12:-.16,left),lean);
    P.lean.x+=.1*Math.sin(Math.PI*stand);
    P.shL.set(-.03*brace,.14*brace);
    P.shR.set(-.10*lean,.33*reach);
    P.gaze.lerp(focus,look);
    P.headFollow+=((button ? .74:.62)-P.headFollow)*look;
    P.head.z-=.06*lean; P.eyeSoft=.08;
    P.still=.37*lean; P.noise*=1-lean;
    Object.assign(P.hl,{body:.054,head:.05,gazeHead:.06,pole:.07});
    const hold={...P.L,pos:new V(),pole:new V(),d1:new V(),d2:new V()};
    // 第二杯在键盘右边时，手留在杯子内侧，胳膊也绕开杯口。
    const prop = second ? [.182,.27] : button ? [.261,.163] : [.205,.216];
    handFlat(hold,new V(prop[0],c.cfg.desk.top+.018,prop[1]),'L',second ? -.32 : button ? -.28 : .46);
    hand(c,'L',rig.wristFor('L',hold),hold.d1,hold.d2,hold.pole,'desk_brace',brace,.046);
    P.L.straight=brace>.1;
    P.L.hl=.045;
    const f=button ? new V(.51,-.26,.82) : new V(-.30,-.58,.76);
    const normal=button ? new V(.14,-.96,-.17) : new V(-.12,-.76,-.62);
    const wrist=rig.wristFor('R',{...P.R,eff:'tip',pos:focus.clone().add(offset),a1:'f',a2:'p',d1:f,d2:normal});
    hand(c,'R',wrist,f,normal,new V(-.72,-.64,-.15),'point',reach,button ? .065:.133);
    // 先合拢拇指和后三指，留食指点在玻璃上。
    const tuck=.72*ease.io((reach-.72)/.28);
    if (tuck>0) { P.R.grip='fist'; P.R.gmix=1-tuck; }
    P.R.fingers=[.03*reach,-1.41*tuck,0,0,0];
    P.R.pos.x-=.052*Math.sin(Math.PI*reach);
    P.R.straight=reach>.3;
    P.R.hl=.047-.037*reach;
  },
  end(c) {
    c.P.L.grip2=c.P.R.grip2=null;
    if (!c.opts.target) c.env.showVolumeSlider?.(null,c.u>=1);
  },
};
export { controls as playerControls };
export default {...controls,name:'volume_reach',zh:'伸手将音量滑块推高，再坐回去'};
