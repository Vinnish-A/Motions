// Offline staging for the five exposures. Only the ordinary live-room rig
// is loaded here. The browser preview plays the baked frames.
export function cameraTake(stage){
  const r=stage.rig, s=stage;
  const {sin,cos,exp}=Math;
  const snap=(opts={})=>s.snapshot({width:1600,height:900,type:'image/jpeg',quality:.97,...opts});
  const api={
    write(t){
      if(!t)s.poseAt('write',2.1);
      else s._advance(1/24,1/120);
      return snap();
    },
    look(){
      s.poseAt('glance_camera',1.32,{gaze:'camera',blink:false});
      return snap();
    },
    stand(){
      s.poseAt('leave_frame',1.38,{gaze:'camera',blink:false});
      return snap();
    },
    empty(){return snap({hideHer:true});},
    async near(){
      await s.approach({steps:6,manual:true,seed:1031,from:'behind'});
      s._aprAt(4);
      s._advance(.12);
      return snap();
    },
    async impact(){
      s._aprAt(5,.88);
      const hook=r.poseHook;
      const hips=r.nb('hips'),head=r.nb('head');
      let t=0;
      // Three physical jolts at uneven intervals. Let the loose hair trail
      // the head rather than translating a finished picture.
      function shock(start){
        const u=t-start;
        return u<0?0:exp(-u*12)*sin(38*u);
      }
      r.poseHook=()=>{
        hook();
        const kick=shock(-.023)-shock(.373)+shock(.874);
        hips.position.x+=.032+.019*sin(17*t)+.026*kick;
        hips.position.y+=.066-.007*cos(20*t)-.008*kick;
        hips.position.z+=.193+.019*cos(14*t)+.029*kick;
        head.rotateZ(.11+.22*sin(9*t)+.14*kick);
        head.rotateX(.05+.052*sin(21*t)-.11*kick);
        head.rotateY(.106*sin(10*t)+.094*kick);
        r.setMorph('Fcl_MTH_A',.88+.12*cos(t*42));
        r.setMorph('Fcl_MTH_Large',.84);
        r.root.updateMatrixWorld(true);
      };
      s._advance(.15,1/60);
      return i=>{
        t=i/30;
        s._advance(1/30,1/120);
        return snap();
      };
    },
  };
  return api;
}

// Compose a moving shot from the projected eye line. This is baked once;
// the hit does not need a shader, model or image tracker on the player's device.
export function impactCamera(stage) {
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const w=canvas.width=1600,h=canvas.height=900;
  const eye=side=>{
    const p=stage.rig.eyeWorld(side).clone().project(stage.camera);
    return [(p.x+1)*800,(1-p.y)*450];
  };
  const dark=ctx.createRadialGradient(w/2,h*.4,120,w/2,h*.46,w*.57);
  dark.addColorStop(0,'#00000000');dark.addColorStop(.53,'#00000846');dark.addColorStop(1,'#010109f7');
  return async(data,i)=>{
    const src=new Image();src.src=data;await src.decode();
    const pair=[eye('left'),eye('right')].sort(([x],[u])=>x-u);
    const [[x,y],[a,b]]=pair;
    const k=i<11?i:i<26?i-11:i-26;
    const strength=Math.exp(-k*.48);
    const focus=i<11?.5:i<26?.91:.035;
    const width=i<11?1030+102*Math.sin(k*.31):i<26?640+11*k:525-k*14;
    const height=width*9/16;
    const cx=x+(a-x)*focus+width*(.019*Math.sin(i*1.1)+strength*.035);
    const cy=y+(b-y)*focus+height*((i<11?.105:.021)+.044*Math.cos(i*.93));
    ctx.save();
    ctx.fillStyle='#03040b';ctx.fillRect(0,0,w,h);
    ctx.translate(w/2,h/2);ctx.rotate(.04*Math.sin(i*.97)+strength*.073*(i<11?-1:1));
    ctx.filter='saturate(.59) contrast(1.58) brightness('+(1.52+strength*.7)+') blur('+(strength*1.18+.45)+'px)';
    ctx.drawImage(src,-cx*w/width,-cy*h/height,w*1600/width,h*900/height);
    ctx.restore();
    ctx.fillStyle=dark;ctx.fillRect(0,0,w,h);
    return canvas.toDataURL('image/jpeg',.95);
  };
}
