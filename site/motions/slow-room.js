// The turning chair goes into the room layer, under the lamp-off picture and the rain: it then gets the same
// crop, camera homography and light filter as the picture it patches (on top of it, it was a lit rectangle in a dark room).
export function roomLayer(bg=WW.stage.host.querySelector('img')){
  const room=bg.parentNode,el=document.createElement('canvas');
  el.width=1024;el.height=576;
  Object.assign(el.style,{position:'absolute',left:'0',top:'0',width:'100%',height:'100%',pointerEvents:'none'});
  room.insertBefore(el,room.querySelector('[data-out]'));
  const g=el.getContext('2d');g.scale(2,2);
  return {el,g,bg};
}
// Her chair turned by `yaw` radians, from the baked sheet (tools/room_bake: the same room and the same light at 24
// angles, room.json chair_sheet). dent 0..1: the back cushion sinks in as if somebody sat there.
const RECT=[560,200,800,700],YAW0=-28,STEP=4,COUNT=24,COLS=6,sheets=new Map();
function sheet(bg,light,rest=false){
  const url=bg.src.replace(/(?:creep\/)?room_(night|dusk|afternoon|twilight|day)[^/]*$/,(_,t)=>`room_${light||t}_${rest?'rest':'chair'}.jpg`);
  if(!sheets.has(url)){const im=new Image();im.src=url;sheets.set(url,im);}
  return sheets.get(url);
}
const cut=document.createElement('canvas');cut.width=RECT[2];cut.height=RECT[3];
export function drawChair(g,bg,yaw,dent,dark=WW.stage.dark,back=0){
  g.clearRect(0,0,512,288);
  const rest=back>0, cols=rest?5:COLS;
  const im=sheet(bg,null,rest);if(!im.naturalWidth)return;
  // Rest frames 0..8 slide back, 9..19 swivel at 18 cm. Frame 16 is straight back.
  const sliding=rest && back<0.18;
  const turn=Math.max(0,(yaw*180/Math.PI-YAW0)/STEP);
  const at=sliding?back/0.02:rest?9+Math.min(10,turn):Math.min(COUNT-1,turn);
  const i=Math.floor(at), next=sliding && i===8?16:i+1;
  const c=cut.getContext('2d'),w=RECT[2]/2,h=RECT[3]/2;
  const put=(n,a)=>{c.globalAlpha=a;c.drawImage(im,n%cols*w,Math.floor(n/cols)*h,w,h,0,0,RECT[2],RECT[3]);};
  c.globalCompositeOperation='source-over';
  put(i,1);if(at>i)put(next,at-i);
  // while the afternoon outside turns into night, the chair is lit by both
  if(dark<1){
    for(const [light,a] of [['twilight',Math.min(1,dark*2)],['night',Math.max(0,dark*2-1)]]){
      const over=sheet(bg,light,rest);
      const lay=(n,a)=>{c.globalAlpha=a;c.drawImage(over,n%cols*w,Math.floor(n/cols)*h,w,h,0,0,RECT[2],RECT[3]);};
      if(over.naturalWidth&&a){lay(i,a);if(at>i)lay(next,(at-i)*a);}
    }
  }
  c.globalAlpha=1;
  if(dent>0){
    // shoulders, then the narrower back below them; the cushion bulges a little under it
    for(const [y,w2,h2,a] of [[330,190,120,.5],[455,150,215,.62]]){
      c.save();c.translate(400,y);c.scale(Math.cos(yaw)*w2,h2);
      const hole=c.createRadialGradient(0,0,0,0,0,1);
      hole.addColorStop(0,'rgba(3,3,8,'+a*dent+')');hole.addColorStop(.55,'rgba(3,3,8,'+a*.6*dent+')');hole.addColorStop(1,'rgba(3,3,8,0)');
      c.fillStyle=hole;c.fillRect(-1,-1,2,2);c.restore();
    }
    const lip=c.createLinearGradient(0,612,0,660);
    lip.addColorStop(0,'rgba(150,146,156,0)');lip.addColorStop(.45,'rgba(150,146,156,'+.13*dent+')');lip.addColorStop(1,'rgba(150,146,156,0)');
    c.save();c.beginPath();c.ellipse(400,560,150*Math.cos(yaw),95,0,0,Math.PI);c.lineWidth=26;c.strokeStyle=lip;c.filter='blur(7px)';c.stroke();c.restore();
  }
  // left of the chair the picture underneath stays: the curtain there may have moved
  const left=400-1089*(.22*Math.cos(yaw)+.17*Math.abs(Math.sin(yaw)))-10,fade=c.createLinearGradient(left-14,0,left,0);
  fade.addColorStop(0,'rgba(0,0,0,0)');fade.addColorStop(1,'#000');
  c.globalCompositeOperation='destination-in';c.fillStyle=fade;c.fillRect(0,0,RECT[2],RECT[3]);
  for(const [side,k] of [[0,70/RECT[3]],[1,70/RECT[2]]]){
    const soft=side?c.createLinearGradient(RECT[2],0,0,0):c.createLinearGradient(0,0,0,RECT[3]);
    soft.addColorStop(0,'rgba(0,0,0,0)');soft.addColorStop(k,'#000');c.fillStyle=soft;c.fillRect(0,0,RECT[2],RECT[3]);
  }
  g.drawImage(cut,RECT[0]/3.75,RECT[1]/3.75,RECT[2]/3.75,RECT[3]/3.75);
}
// The two empty-chair motions and the return share one live angle and cushion.
export function emptyChairLayer(c,dent=0){
  const rig=c.rig;
  if(rig._emptyChair2D)return rig._emptyChair2D;
  const {el,g,bg}=roomLayer();
  sheet(bg);sheet(bg,null,true);
  const layer={el,dent,draw(yaw){
    rig._emptyChairYaw=yaw;
    drawChair(g,bg,yaw,layer.dent);
  }};
  rig._emptyChair2D=layer;
  rig.releaseEmptyChair=()=>{
    el.remove();
    delete rig._emptyChair2D;
    rig._emptyChairYaw=0;
    c.env.resetChairAndDesk?.();
    delete rig.releaseEmptyChair;
  };
  return layer;
}

export function chair(c){
  const model=c.rig.vrm.scene,shown=model.visible;
  const layer=emptyChairLayer(c),start=c.rig._emptyChairYaw||0,depth=layer.dent;
  model.visible=false;
  const frame=c=>{
    // The room photograph is straight on. Ease out of that exact pose
    // before rolling back towards the lens.
    layer.dent=depth+(1-depth)*c.w(16,29);
    layer.draw((start+(1.08-start)*c.w(0,7))*(1-c.w(7,29)));
  };
  frame.close=done=>{
    model.visible=done?false:shown;
    if(!c.opts.holdChair)c.rig.releaseEmptyChair();
  };
  return frame;
}

// Return from the angle that was actually visible when she caught the pen.
export function straightenChair(c,k){
  const layer=c.rig._emptyChair2D;
  if(!layer)return;
  const from=c.saved('chairFrom',()=>({yaw:c.rig._emptyChairYaw,dent:layer.dent}));
  layer.dent=from.dent*(1-k);
  layer.draw(from.yaw*(1-k));
  if(k===1)c.rig.releaseEmptyChair();
}
