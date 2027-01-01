// 厨房主播切菜。同一时间轴驱动手腕、菜刀、案板上的切片和刀声。
import {ease} from '../stage/rig.js';
import {registerMotion} from './momo.js';

export const stroke = t => {
  const u=t%16, a=u%1;
  const lift=(u>=12 || a<.46) ? 1 : 1-ease.sine((a-.46)/.26)+ease.sine((a-.78)/.22);
  const feed=ease.sine((a-.16)/.22);
  const sweep=ease.sine((u-12.38)/1.05)-ease.sine((u-13.76)/.81);
  const scrape=ease.sine((u-12.08)/.30)-ease.sine((u-13.44)/.32);
  const reach=ease.sine((u-12.18)/.84)-ease.sine((u-14.01)/1.08);
  const pick=ease.sine((u-13.65)/.42)-ease.sine((u-14.68)/.5);
  return {u,lift:lift-scrape,feed,sweep,reach,pick};
};

export default registerMotion({
  name:'kitchen_cut',zh:'在案板上切胡萝卜',group:'make',layer:'body',hands:'both',pen:'free',
  dur:(_,opts)=>opts.clock ? Infinity : 16,
  run({P,opts,t}) {
    const {u,lift,feed,sweep,reach,pick}=stroke(opts.clock ? opts.clock() : t);
    P.R.eff='palm';
    P.R.pos.set(-.048,1.104+.083*lift,.337+.182*sweep);
    P.R.d1.set(.10,0,1);
    P.R.d2.set(0,-1,0);
    P.R.pole.set(-.71,-.55,-.3);
    P.R.grip='fist';
    P.R.grip2='hook';
    P.R.gmix=.08;
    P.R.fingers=[.05,-.21,-.22,-.22,-.21];
    P.R.hl=.004;
    P.L.eff='palm';
    P.L.pos.set(.113+.175*reach,1.115+.089*pick,.242+.010*(u<12?feed:0)-.041*pick);
    P.lean.x+=.19*sweep;
    P.lean.y+=.08*reach;
    P.L.d1.set(-.45,-.07,1);
    P.L.d2.set(0,-1,0);
    P.L.grip='cup';
    P.L.fingers=[.10,.17,.08,.04,.07];
    P.L.pole.set(.65,-.55,-.31);
    P.L.hl=.04;
    P.gaze.set(.089,1.073,.352);
  }
});
