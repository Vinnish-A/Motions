// 双手落在键盘上，左手方向、右手加速。眼睛先跟向弯心，肩膀在出弯时归位。
import {handType} from '../stage/actions.js';
import {ease} from '../stage/rig.js';
import {registerMotion} from './momo.js';

export const bendAt=t=>Math.sin(.47*t)*.8+Math.sin(.93*t)*.27;
export const speedAt=t=>212+27*Math.sin(.9*t)+9*Math.sin(1.8*t);
const span=(x,a,b,c,d)=>ease.sine((x-a)/(b-a))-ease.sine((x-c)/(d-c));

export default registerMotion({
  name:'platform_race',zh:'看弯心，按键加速出弯',group:'make',layer:'body',hands:'both',pen:'free',
  dur:(_,opts)=>opts.signal ? Infinity : 24,
  run({P,perf,opts,t,rig}) {
    const {time=t,panic=0,shock=0,brake:miss=0}=opts.signal||{};
    const bend=bendAt(time), effort=Math.abs(bend);
    const boost=ease.sine((speedAt(time)-218)/12)*(1-panic);
    const gap=Math.sin(.31*time+.24);
    const danger=span(gap,-.71,-.54,-.20,.02);
    const pass=span(gap,-.18,-.03,.15,.44);
    const glance=span(time%21,6.4,6.65,7.25,7.49);
    const brake=span(time%12.6,3.4,3.56,3.86,4.3)*(1-panic)+miss;
    const grin=pass*(1-ease.sine((Math.cos(.31*time+.24)+.22)/.44));
    const key=perf.env.points.keyboard;
    const steer=bendAt(time+.16)*(1-panic)-miss;
    for (const side of ['L','R']) {
      const h=P[side];
      const target=key.clone();
      target.x+=side==='L' ? .095 : -.095;
      target.y+=.028;
      target.z-=.017;
      handType(h,target,side);
      h.hl=.026;
      h.fingers=side==='L' ? [0,.20*Math.max(0,steer),.012,.125*Math.max(0,-steer)-.038,0] :
        [0,.19*boost,.15*brake,.022+.026*effort,0];
    }
    P.hl.finger=.023;
    P.hl.body=.115; P.hl.head=.072; P.hl.gazeHead=.079; P.hl.sh=.085;
    P.lean.set(.135+.094*effort+.067*danger-.043*grin,-.111-.056*Math.max(0,bend),.115*bend);
    P.hip.set(-.014*bend,-.005*danger,-.022+.014*effort-.017*grin);
    P.shR.set(.038*boost-.054*bend,.034*danger);
    P.shL.set(.038*danger+.058*bend,.061*effort);
    P.head.set(.060*brake-.069*grin,-.04,.029*bend-.04*danger);
    P.gaze.copy(perf.env.points.monitor);
    P.gaze.x-=.139*bendAt(time+.47);
    P.gaze.y+=.039*boost-.042*brake;
    P.gaze.lerp(perf.env.camPos(),glance);
    P.headFollow=.81;
    P.lid=.05+.16*effort;
    P.expr.angry=.145*effort;
    P.expr.surprised=.37*danger;
    P.expr.happy=.33*grin;
    P.mouth=.18*danger+.062*boost+.14*grin;
    if(panic>0) {
      P.gaze.lerp(key.clone().set(.36,1.45,.75),panic*(1-.7*miss**5));
      P.lean.x-=(.18-.22*miss)*panic;
      P.lean.z-=.085*panic;
      P.shR.x+=.12*panic;
      P.shL.x+=.12*panic;
      P.head.z+=.09*panic;
      P.expr.happy*=1-panic;
      P.expr.surprised=.56*shock;
      P.expr.angry=.48*(panic-shock);
      P.mouth=.34*shock+.04*panic;
      P.lid*=1-panic;
    }
    rig.setMorph('Fcl_BRW_Fun',.25*grin*(1-panic));
    rig.setMorph('Fcl_BRW_Surprised',.19*glance+.34*panic);
  },
  end({rig}) {
    rig.setMorph('Fcl_BRW_Fun',0);
    rig.setMorph('Fcl_BRW_Surprised',0);
  }
});
