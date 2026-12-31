const unit=x=>Math.max(0,Math.min(1,x));
function rise(t,a,b){
  const k=unit((t-a)/(b-a));
  return k*k*(3-2*k);
}

// 捧手时先抬眼，歪头后嘴角才翘起来。踮脚时早一点收笑，再落脚。
function everydaySmile({S,m,t}){
  if(S.id==='stare_head_lift' && m?.offer>0)
    return .55*rise(m.offer,.38,.73)-.14*rise(m.offer,.83,1);
  if(S.id==='heel_peek'){
    const at=t%4;
    return .44*(rise(at,.83,1.4)-rise(at,1.96,2.58));
  }
  return S.want?.smile??0;
}

export function expression(p){
  const {S,grabFace:g}=p;
  const target=everydaySmile(p);
  const ease=p.reset||!p.dt?1:1-Math.exp(-18*p.dt);
  S.lipSmile=(S.lipSmile??0)*(1-ease)+target*ease;
  // 抓取按镜头节拍直接变脸，不让日常动作的缓动吃掉硬切那一帧。
  const panic=g?.panic??0, smile=g?.smile??S.lipSmile;
  const lids=g?0:S.lids??0, brow=g?0:S.brow??0;
  const whisper=S.whisper??0;
  const open=g?.open??unit((S.jaw??0)*.36+whisper*.24);
  const hiss=g?0:whisper*open;
  // 左嘴角还在笑，右边先松掉。A 与 E 混合让下唇坠下，避免 O 型喊叫。
  const shapes={
    Fcl_EYE_Close_L:.44+.56*lids-.29*panic,
    Fcl_EYE_Close_R:.06*(1-panic)+.94*lids,
    Momo_BRW_CalmFlat:.9*(1-brow)*(1-.42*panic),
    Fcl_BRW_Sorrow:brow,
    Fcl_BRW_Angry:.84*panic,
    Fcl_EYE_Surprised:.105*panic,
    Momo_EYE_Wide_R:g?.wide??0,
    Momo_LOWERLID_Tight_R:.16*smile+.86*panic,
    Momo_MTH_DetachedSmile_L:.91*smile+(.78-.47*open)*panic,
    Momo_MTH_DetachedSmile_R:.46*smile*smile+.21*panic,
    Fcl_MTH_A:(.9-.21*panic)*open+.018*smile-.16*hiss,
    Fcl_MTH_E:(.4-.1*panic)*open+.33*hiss,
    Fcl_MTH_I:.18*open+.45*hiss+.31*panic,
    Fcl_MTH_Down:.05*open,
    Fcl_MTH_Sorrow:.42*panic*open,
    Fcl_MTH_Angry:.34*panic,
    Fcl_MTH_O:0
  };
  return {shapes,open,smile,panic};
}
