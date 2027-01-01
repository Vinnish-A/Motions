// 备菜台。切面是 z=.352，落板面 y=1.031。先引肘，再带刀跟，最后把重量压到刃口。
import {ease} from '../stage/rig.js';
import {registerMotion} from './momo.js';

export const cutsAt=[1.14,1.86,2.47,3.06, 5.21,5.91,6.51,7.18, 9.23,9.94,10.64,11.54];
const heights=[.085,.077,.065,.070,.092,.073,.067,.071,.089,.074,.078,.090];
const motion=(u,start,end)=>ease.sine((u-start)/(end-start));
const pulse=(u,start,apex,hold,end)=>motion(u,start,apex)-motion(u,hold,end);

export function stroke(time,rest=0){
  const u=time%16;
  const total=cutsAt.filter(t=>u>=t).length;
  const next=cutsAt[total]??17;
  const feed=total===12?0:motion(u,next-.37,next-.205);
  const handOff=pulse(u,11.7,12.1,12.73,13.21);
  const reach=pulse(u,12,13.18,13.89,15.12);
  const pick=pulse(u,13.45,13.94,14.63,15.17);
  const sweep=pulse(u,12.31,13.35,13.72,14.48);
  const scrape=pulse(u,11.99,12.32,13.38,13.75);
  const inspect=pulse(u,3.16,3.65,4.03,4.72)+pulse(u,7.26,7.83,8.18,8.82)+pulse(u,14.96,15.59,15.67,16);
  // 刀脊略前压，回抽时刀跟先走。不同的食材余量、连刀和换气间隙决定抬刀高度。
  let y=.060, x=-.057, angle=-.075;
  let load=0, lift=0, follow=0;
  for(let i=0;i<cutsAt.length;i++){
    const d=u-cutsAt[i], h=heights[i];
    if(d<-.56 || d>.38)continue;
    const draw=pulse(d,-.52,-.26,-.235,-.008);
    const down=motion(d,-.24,.00), release=motion(d,.083,.31);
    const press=down-release;
    const push=pulse(d,-.175,.023,.065,.34);
    y+=(h-.060)*draw-.060*press+.0014*pulse(d,.006,.033,.034,.072);
    x+=-.020*draw+.019*push;
    angle+=-.083*draw+.075*press;
    load+=pulse(d,-.11,.02,.085,.34);
    lift+=pulse(d,-.545,-.33,-.23,-.065);
    follow+=pulse(d,-.17,.086,.105,.36);
  }
  const rise=Math.max(0,y-.060*scrape);
  angle=Math.min(0,Math.max(-rise/.255,angle+.075*scrape));
  // 收刀时先退出切面，再把刀刃安放到菜和落片之间的空档。
  const lower=motion(rest,.26,.69);
  const slide=motion(rest,0,.43);
  angle*=1-lower;
  const gripX=(x+.020*sweep-.018*reach)*(1-slide)-.081*slide;
  const gripY=1.031+rise*(1-lower)+.06*Math.cos(angle);
  const gripZ=(.352+.148*sweep-.006*inspect)*(1-slide)+.369*slide;
  return {u,total,feed,handOff,sweep,reach,pick,inspect,angle,load,lift,follow,gripX,gripY,gripZ};
}

export default registerMotion({
  name:'kitchen_cut',zh:'在案板上切胡萝卜',group:'make',layer:'body',hands:'both',pen:'free',
  dur:(_,opts)=>opts.clock ? Infinity : 16,
  run({P,opts,t}) {
    const rest=opts.signal?.rest||0;
    const s=stroke(opts.clock ? opts.clock() : t,rest);
    const {u,total,feed,sweep,reach,pick,inspect,angle,load,lift,follow,handOff}=s;
    P.hl.body=.071;
    P.hl.sh=.039;
    P.hl.finger=.032;
    P.hl.pole=.066;
    P.lean.set(.141+.043*follow-.032*lift+.207*sweep+.03*reach-.08*inspect,
      .050+.080*reach+.032*follow-.115*inspect, -.026+.021*lift-.036*reach+.047*inspect);
    P.hip.x=.008+.011*follow+.034*reach-.012*sweep;
    P.hip.z=.032*sweep+.006*follow;
    P.shR.set(.083*lift-.060*load+.022*sweep,.05+.112*follow+.184*sweep);
    P.shL.set(.038*pick-.025*follow,.045+.10*pick+.033*feed);
    P.head.set(.029*load-.017*lift, -.066*inspect, -.022+.098*inspect+.014*follow);
    P.expr.happy=.21*inspect;
    P.lid=.08+.055*load-.08*inspect;
    if(rest>0) {
      const lean=motion(rest,.5,1.24);
      P.lean.x+=.066*lean;
      P.lean.y+=.14*lean;
      P.head.z+=.045*lean;
      P.expr.happy=0;
      P.expr.surprised=.48*(1-lean);
      P.expr.sad=.33*lean;
    }

    // 虎口坐标固定在掌骨局部空间。拇指绕柄，抬刀时手指放松一小点。
    const h=P.R;
    h.eff='palm';
    h.pos.set(s.gripX-.005,s.gripY+.013,s.gripZ-.013);
    h.d1.set(.355,.042*lift-.048*load,1);
    h.d2.set(Math.sin(angle),-Math.cos(angle),0);
    h.pole.set(-.58-.17*lift,-.69+.144*lift-.11*follow,-.25+.12*load);
    h.grip='fist'; h.grip2='hook'; h.gmix=.11-.045*load;
    h.fingers=[.15,-.19-.063*lift,-.21,-.18,-.16];
    h.hl=.003;

    // 左手收指，以指节护菜。换手时先离板，横移，合拢，提起，回到案板再松开。
    const l=P.L;
    const step=total<12?Math.min(1,(total+feed)/12):1;
    const advance=.024*step*(1-motion(u,11.6,12.2));
    const reset=total===0?0:1-motion(u,cutsAt[total-1]+.018,cutsAt[total-1]+.172);
    // 先拢指、再提起。备菜时虎口沿菜轴，拇指在内侧扣住，指腹从另一侧包过来。
    const close=pulse(u,12.82,13.37,15.24,15.76);
    l.eff='palm';
    l.pos.set(.102+.174*reach,1.107+.054*handOff+.086*pick-.002*feed,.251+advance-.016*reach-.036*pick+.007*feed+.005*reset);
    l.d1.set(-.29-.16*reach,-.17,1);
    l.d2.set(-.13,-1,0);
    l.grip='hook';l.grip2='cup';
    l.gmix=.24+.57*handOff+.31*reach-.24*pick;
    l.fingers=[.18,.14,.12,.08,.09];
    if(close>0){
      l.pos.x+=.009*close;
      const lower=motion(u,14.74,15.10);
      l.pos.y+=(-.010+.012*lower)*close;
      l.pos.z+=.010*close;
      l.d1.lerp(l.d1.clone().set(.60,-.70,1),close);
      l.d2.x+=.06*close;
      l.grip2='mug';
      l.gmix+=(1-l.gmix)*close;
      const wrap=[.78-.04*lower,.26+.12*motion(u,13.66,14.17),-.065,.065,.11];
      l.fingers=l.fingers.map((v,i)=>v+(wrap[i]-v)*close);
    }
    l.pole.set(.68+.17*reach,-.42-.18*reach,-.25);
    l.hl=.017;
    P.gaze.set(.089,1.073,.352);
  }
});
