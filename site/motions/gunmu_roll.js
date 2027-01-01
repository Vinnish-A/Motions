// 滚木以两道箍上的钉头交替着地。运动沿与树干轴垂直的地面直线。
const interval=240;
const duration=3.1;
const teeth=8;
const radius=.218;
const angle=2*Math.PI/teeth;
const step=2*radius*Math.sin(angle/2);
const tilt=.235;
const s=Math.sin(tilt), c=Math.cos(tilt);
const start=n=>interval*n-26*Math.cos((n-1)*2.4);

function sample(clock) {
  const n=Math.round(clock/interval);
  if(n<1)return null;
  const t=clock-start(n);
  if(t<0 || t>=duration)return null;
  const u=t/duration;
  const sign=n%2 ? -1 : 1;
  const distance=sign*5.6*(u*(.83+.17*u)-.5);
  // 在相邻两颗钉之间以着地的钉尖为支点，滚过棱角时质心自然起伏。
  const tooth=Math.round(distance/step);
  const delta=Math.asin((distance-tooth*step)/radius);
  return {
    x:c*distance, z:.72-s*distance, y:radius*Math.cos(delta),
    spin:-tooth*angle-delta, yaw:tilt-Math.PI/2,
  };
}
export const gunmuRoll={id:'gunmu_roll',sample,duration,teeth,radius};
