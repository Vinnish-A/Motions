import {Vector3} from 'three';
import {travelPose} from './wraith-v2-walk.js';

const v=(x,y,z)=>new Vector3(x,y,z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=(x,a,b)=>{
  const u=clamp((x-a)/(b-a),0,1);
  return u*u*(3-2*u);
};

// 保留旧动作 ID，搜寻时放慢脚步，楼梯上双脚逐级承重。
export function drag(p){travelPose(p,'butoh_limp_drag');}
export function crawl(p){travelPose(p,'stair_crawl');}

// 看起来像拉住玩家的手腕。右手摊开、突然扣紧，若扑空就松手接着追。
// 抓获时刻由关卡决定，不因姿势推进判死。
export function lunge(p){
  const {b,S,t,eye}=p;
  const reach=ease(t,.025,.235);
  const close=ease(t,.20,.33);
  const miss=p.still?0:ease(t,.38,.75)*ease(p.dist3D,.9,1.62);
  const press=reach*(1-.75*miss);
  if(p.still){
    if(!p.m.stair)S.walk=null;
    S.bracing=false;
    p.hip(-.016,.836-.045*reach,.196*reach);
    b.turn('hips',.075,.04,-.032);
    p.foot('L',.10,.10065,-.038,.02,.08);
    p.foot('R',-.10,.10065+.082*Math.sin(Math.PI*reach)**2,.066+.266*reach,0,-.08);
  }else travelPose(p,'blackout_blink_lunge');
  // 保留迈步时手腕的实际位置，扑空后也能回到这一拍。
  const start=p.still ? v(-.11,-.32,.12) : b.at('handR').sub(b.at('upperArmR'));
  b.turn('spine',.146+.21*press,.12*press,.078*press);
  b.turn('chest',.092+.17*press,.245*press,-.089*press);
  b.turn('shoulderR',0,.24*press,.044*press);
  b.turn('shoulderL',0,-.12*press,-.12);
  b.face('upperArmL',.25*press,0,-1.26);
  // 扑空时手先落、脸慢半拍垂下，脚下仍在追。抓获特写没有这个停顿。
  const empty=miss*(1-ease(t,.78,1.16));
  p.look(.095-.086*press+.23*empty,-.15+.24*press-.07*empty);
  S.want.brow=.49*empty;
  S.want.lids=.22*empty;
  const sh=b.at('upperArmR');
  const aim=eye.clone().sub(sh);
  aim.z=Math.max(.35,aim.z);
  aim.y=clamp(aim.y-.21,-.12,.19);
  aim.x=clamp(aim.x-.13,-.12,.10);
  aim.setLength(.424);
  const target=sh.clone().add(start.lerp(aim,press));
  // 先绕过衣摆再向内扣，手腕沿弧线抬起，避免手指从腰间穿过。
  const forward=ease(target.z-sh.z,.135,.395);
  target.x=Math.min(target.x,p.hips.position.x-.254+.26*forward);
  const pole=v(-.15,-.62,-.85).lerp(v(-.78,-.82,-.28),forward);
  b.limb('upperArmR','lowerArmR','handR',target,pole);
  const axis=b.at('handR').sub(b.at('lowerArmR')).normalize();
  b.hand('R',axis,v(.96,.08,.18).lerp(v(.64,.66-.95*close,-.06),reach));
  b.fingers('R',.46-.38*reach+.88*close*(1-miss),.035+.12*reach-.084*close);
  b.turn('thumb1R',.09,-.16-.27*close,.41);
  S.want.jaw=.11+.66*press;
  S.want.whisper=.14+.29*press;
}
