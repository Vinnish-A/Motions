// 桌前双声道收音。右手转刷，左手食指轻点右侧网罩，先看落点再倾身。
import {Vector3} from 'three';
import {ease} from '../stage/rig.js';
import {registerMotion} from './momo.js';

const v=(x,y,z)=>new Vector3(x,y,z);
const smooth=(t,a,b)=>ease.sine((t-a)/(b-a));
const pulse=(t,a,b,c,d)=>smooth(t,a,b)-smooth(t,c,d);
export const taps=[12.12,12.57,13.08,13.92,14.33,14.84];
export const micX=.214,micY=1.202,micZ=.35,grille=.043,reach=.166;
export default registerMotion({
  name:'platform_asmr',zh:'转腕刷麦，指尖轻点网罩',group:'make',layer:'body',hands:'both',pen:'free',
  dur:(_,opts)=>opts.signal ? Infinity : 16,
  run({P,perf,opts,t}) {
    const signal=opts.signal||{};
    const {time=t,alarm=0}=signal;
    const u=time%16;
    const right=pulse(u,4.63,6.49,10.05,11.87);
    const side=2*right-1;
    const stroke=pulse(u,.04,.85,4.21,5.03)+pulse(u,5.98,6.79,9.97,10.83);
    const arc=3.47*time+.48*Math.sin(2.12*time);
    signal.speed=Math.abs(Math.cos(arc));
    const swish=Math.sin(arc);
    const attend=pulse(u,10.83,11.91,15.10,15.97);
    const smile=pulse(u,3.38,3.96,5.55,6.49)+pulse(u,13.12,13.67,13.81,14.4);
    const sense=pulse(u,1.67,2.34,2.62,3.34)+pulse(u,7.84,8.32,8.82,9.45);
    const glance=pulse(u,3.11,3.73,5.6,6.27)+pulse(u,13.03,13.6,13.81,14.24);
    P.lean.set(.116+.121*stroke+.028*swish-.15*alarm,.093*side*(1-alarm),-.068*side*stroke);
    P.hip.set(.019*side,.004*Math.sin(1.76*time),.03*right);
    P.head.set(.034+.024*Math.sin(arc*.5),.06*side,.112*side*stroke-.04*smile);
    P.shR.set(.065*stroke+.018*swish,.137*right);
    P.shL.set(.063*attend,.071*attend);
    P.gaze.set(micX*(2*pulse(u,4.4,6,15.32,16)-1),micY+.028*swish,micZ);
    P.gaze.lerp(perf.env.camPos(),glance);
    P.gaze.lerp(v(.48,1.496,.87),alarm);
    P.headFollow=.55+.32*alarm;
    P.lid=(.18+.51*sense)*(1-alarm);
    P.expr.relaxed=.20*(1-alarm);
    P.expr.happy=(.085+.218*smile)*(1-alarm);
    P.expr.sad=.43*alarm;
    P.mouth=(.025+.028*smile)*(1-alarm);
    P.breath=1.22;
    Object.assign(P.hl,{body:.143,head:.093,sh:.096,gazeHead:.14,hand:.032,finger:.021});

    // 虎口到刷尖长度固定。换边时先收刷，再以腕为轴转过去。
    const axis=v((.32+.56*stroke)*side,.64+.11*Math.cos(arc),.31+.075*swish).normalize();
    const tip=v(side*(micX-.01-.007*right-.10*(1-stroke)),micY+.032*swish*stroke+.072*(1-stroke),
      micZ+.017*Math.cos(arc)+.017*(1-stroke));
    tip.lerp(v(-.102,1.207,.264),alarm);
    axis.lerp(v(-.21,.95,.23),alarm).normalize();
    const h=P.R;
    h.eff='palm'; h.a1='t'; h.a2='f';
    h.pos.copy(tip).addScaledVector(axis,-reach);
    h.d1.copy(axis);h.d2.set(.08,0,1);
    h.pole.set(-.62,-.75,-.35);
    h.grip='fist';h.grip2='mug';h.gmix=.19;
    h.fingers=[.07,-.18,-.12,-.06,-.04];
    h.hl=.024;
    signal.tip?.copy(tip);

    const ready=attend*(1-alarm);
    let touch=0;
    for(const at of taps)touch+=pulse(u,at-.19,at-.021,at+.025,at+.207);
    const l=P.L;
    l.eff='tip';
    l.pos.set(.311,1.020,.304).lerp(v(.251,1.260-.025*touch,.367),ready);
    l.pos.x+=.065*Math.sin(Math.PI*ready);
    l.d1.set(-.21,-.16,1).lerp(v(-.53,-.31,1),ready);
    l.d2.set(0,-1,-.12);
    l.pole.set(.64,-.79,-.29);
    l.grip='rest';l.grip2='point';l.gmix=ready;
    l.fingers=[0,.072*touch,-.16*ready,-.19*ready,-.16*ready];
    l.hl=.022;
  }
});
