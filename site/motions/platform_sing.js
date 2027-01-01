// 歌房坐唱。四拍一小节，先找谱、吸气，再贴近麦克风唱，句尾才松下来。
// 声轨提供嘴形的包络。间奏也要听拍，但不能凭空张嘴。
import {Vector3} from 'three';
import {ease} from '../stage/rig.js';
import {registerMotion} from './momo.js';

const v=(x,y,z)=>new Vector3(x,y,z);
const span=(x,a,b,c,d)=>ease.sine((x-a)/(b-a))-ease.sine((x-c)/(d-c));
const BEAT=60/78;

export default registerMotion({
  name:'platform_sing',zh:'听返送，换气跟拍唱歌',group:'make',layer:'body',hands:'L',pen:'free',
  dur:(_,opts)=>opts.signal ? Infinity : 32*BEAT,
  run({P,rig,perf,opts,t}) {
    const {time=t,level=0,hush=0,read=0}=opts.signal||{};
    const beat=(time+.385)/BEAT, u=beat%8, bar=beat%32;
    const sway=Math.sin(beat*Math.PI/4-.6);
    // 抬肩准备稍早于吸气，气口过后才把重心压到桌前。
    const inhale=span(u,6.72,7.34,7.49,8);
    const rise=span(u,6.56,7.15,7.4,8);
    const release=span(u,4.72,5.8,6.33,7.93);
    const line=span(u,0,1.08,4.2,6.52);
    const accent=span(beat%2,.01,.29,.37,1.09);
    const hold=(span(bar,2.72,4.4,7.8,9.23)+span(bar,19.42,20.75,22.8,23.93))*(1-hush);
    const close=span(u,2.43,2.91,3.88,4.55)*Math.min(1,level*1.78);
    const lyric=span(u,4.98,5.51,6.48,7.55);
    const camera=span(bar,10.9,11.32,12.1,12.63)+span(bar,26.15,26.52,27.6,28.18);
    P.lean.set(.102+.113*line+.031*level-.07*release,-.082-.085*line,.051*sway+.035*hold);
    P.hip.set(.008*sway,.009*inhale,.018*line);
    P.shL.set(.071*rise-.064*hold,.032*line);
    P.shR.set(.055*rise,.055*line);
    P.head.set(.082*accent-.108*line+.045*lyric,-.09*line,-.099*sway-.094*hold);
    P.gaze.set(-.245+.08*(u/8),1.413-.156*lyric,.81);
    P.gaze.lerp(perf.env.camPos(),camera);
    P.headFollow=.71;
    P.fixate='auto';
    P.breath=1.17;
    P.expr.relaxed=.10+.16*release;
    P.expr.happy=.18*camera+.115*release;
    P.lid=.13+.19*line+.072*release;
    rig.setMorph('Fcl_EYE_Close',.96*close*(1-hush));
    rig.setMorph('Fcl_BRW_Surprised',(.19*inhale+.11*camera)*(1-hush)+.53*hush);
    rig.setMorph('Fcl_BRW_Fun',.21*release*(1-hush));
    const round=.5+.5*Math.sin(beat*2.2-.3);
    P.mouth=.084*inhale;
    perf.mouthShape='ou';
    perf.mouthW=level*(.064+.36*round);
    P.mouth+=level*(.67-.31*round);
    // 一口气断在半句里。盯住右边公屏，手顺原来的弧线落回桌面。
    if(hush>0){
      P.gaze.lerp(v(.42,1.46-.11*read,.78),Math.min(1,hush*1.5));
      P.head.lerp(v(-.034,.025,.055),hush);
      P.lean.lerp(v(.029,.09,.032),hush);
      P.hip.multiplyScalar(1-hush);
      P.shL.multiplyScalar(1-hush);
      P.shR.multiplyScalar(1-hush);
      P.mouth*=1-hush;
      perf.mouthW*=1-hush;
      P.expr.relaxed*=1-hush;
      P.expr.happy*=1-hush;
      P.expr.surprised=.45*hush*(1-read);
      P.expr.sad=.39*read;
      P.lid*=1-hush;
    }
    Object.assign(P.hl,{body:.132,head:.063,sh:.094,gazeHead:.105,hand:.053,finger:.069});
    // 靠麦的长句里，掌心先抬，与拍子合上后四指依次放松。
    // 指尖始终在胸前的空处，不去追头发或耳罩的位置。
    const arc=Math.sin(hold*Math.PI);
    const cue=Math.sin(beat*Math.PI-.6), lift=ease.sine((1+cue)*.5);
    const L=P.L;
    L.eff='palm';
    L.pos.set(.143,1.03,.326).lerp(v(.166+.037*sway,1.218+.087*lift,.283+.033*cue),hold);
    L.pos.x+=.065*arc;
    L.pos.z+=.048*arc;
    L.d1.set(-.13,-.12,1).lerp(v(-.52,.61+.25*lift,.42),hold);
    L.d2.set(0,-1,0).lerp(v(-.85,.21,-.43),hold);
    L.pole.set(.55,-.71,-.24);
    L.grip='rest'; L.grip2='open_palm'; L.gmix=hold;
    L.fingers=[0,1,2,3,4].map(i=>hold*(.095-.12*Math.sin(beat*Math.PI-i*.34)));
    L.hl=.048;
  },
  end({rig}) {
    for(const name of ['Fcl_EYE_Close','Fcl_BRW_Surprised','Fcl_BRW_Fun'])rig.setMorph(name,0);
  }
});
