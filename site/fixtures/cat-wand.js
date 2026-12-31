// Work in a 720-high view plane. The clasp belongs to the performer, even
// when she takes it away from the cursor. Each play owns one cord and plume.
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const segments=14, length=156;

// Verlet integration with two pinned ends. Interpolate moving pins within
// a frame so even a touch jump or a dropped frame cannot fling a free knot.
export function silkCord(){
  const rope=Array.from({length:segments+1},()=>({x:0,y:0,u:0,v:0}));
  let last,tilt=.18,spin=0,lead=0,flex=0;
  function advance(x,y,dt,held,pull){
    if(!last)last={x,y};
    const dx=x-last.x,dy=y-last.y;
    const vx=clamp(dx/Math.max(dt,.008),-2100,2100);
    const vy=clamp(dy/Math.max(dt,.008),-1600,1600);
    const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps;
    const damping=Math.exp(-h*6.8);
    for(let step=1;step<=steps;step++){
      const k=step/steps;
      lead+=(clamp(vx*.05,-52,38)-lead)*(1-Math.exp(-h*32));
      flex+=(clamp(-vx*.055,-74,74)-flex)*(1-Math.exp(-h*12));
      const lag=held?.18:clamp(.21+vx*.0012,-1.28,1.46);
      spin+=((lag-tilt)*215-16*spin)*h;
      tilt+=spin*h;
      const bx=last.x+k*dx,by=last.y+k*dy;
      let ax=103+lead+(held?clamp(pull.x*.33,-43,42):0);
      let ay=-72+clamp(vy*.027,-41,43)+(held?clamp(pull.y*.33,-40,40):0);
      const scale=Math.min(1,(length-1)/Math.hypot(ax,ay));
      ax=bx+ax*scale;ay=by+ay*scale;
      if(!last.ready){
        for(let i=0;i<=segments;i++){
          const p=rope[i],u=i/segments;
          p.x=p.u=bx+(ax-bx)*u;
          p.y=p.v=by+(ay-by)*u+49*Math.sin(Math.PI*u);
        }
        last.ready=true;
      }
      const gap=Math.hypot(bx-rope[0].x,by-rope[0].y);
      const carry=Math.max(0,1-15/Math.max(.01,gap));
      const mx=(bx-rope[0].x)*carry,my=(by-rope[0].y)*carry;
      rope[0].x=bx;rope[0].y=by;
      rope[segments].x=ax;rope[segments].y=ay;
      for(let i=1;i<segments;i++){
        const p=rope[i];
        const u=p.x+mx,v=p.y+my;
        p.x=u+(p.x-p.u)*damping;
        p.y=v+(p.y-p.v)*damping+3150*h*h;
        p.u=u;p.v=v;
      }
      // Over-relax the short links so a fast reversal bends the line
      // without visibly stretching it. Alternate the sweep direction.
      for(let pass=0;pass<48;pass++){
        for(let j=0;j<segments;j++){
          const i=pass%2?segments-1-j:j;
          const a=rope[i],b=rope[i+1],x=b.x-a.x,y=b.y-a.y;
          const d=Math.hypot(x,y);
          if(d<1e-6)continue;
          const f=1.38*(d-length/segments)/d*(i===0||i===segments-1?1:.5);
          if(i){a.x+=x*f;a.y+=y*f;}
          if(i+1<segments){b.x-=x*f;b.y-=y*f;}
        }
      }
    }
    last.x=x;last.y=y;
    return {rope,tilt,spin,flex};
  }
  return advance;
}

function line(c,colour,size){
  c.strokeStyle=colour;c.lineWidth=size;c.stroke();
}

// Each feather has a curved rachis, two offset vanes and split barbs.
function feather(c,angle,h,w,bend,shadow){
  c.save();c.rotate(angle);
  const center=t=>bend*t*t;
  const width=t=>w*Math.pow(Math.max(0,Math.sin(Math.PI*t)),.69)*(.72+.52*t);
  for(const side of [-1,1]){
    const tint=c.createLinearGradient(0,0,bend,h);
    tint.addColorStop(0,shadow?'#85888c':'#b8b6b1');
    tint.addColorStop(.44,shadow?'#c5c9cc':side<0?'#efede5':'#d9dce0');
    tint.addColorStop(1,shadow?'#e1e3e3':'#fffdf5');
    c.beginPath();c.moveTo(0,0);
    for(let j=1;j<=34;j++){
      const t=j/34;
      const cut=(j===17+side*3||j===25-side*2)?.45:1;
      c.lineTo(center(t)+side*width(t)*cut,t*h);
    }
    c.quadraticCurveTo(0,h/2,0,0);
    c.fillStyle=tint;c.fill();
    for(let j=3;j<24;j++){
      const t=j/25,root=Math.max(.01,t-.21);
      c.beginPath();c.moveTo(center(root),root*h);
      c.quadraticCurveTo(center(t)+side*width(t)*.88,(t-.10)*h,
        center(t)+side*width(t)*(1+.12*Math.sin(j*1.7)),t*h);
      line(c,j%4?'rgba(255,255,250,.62)':'rgba(99,106,122,.28)',.62);
    }
  }
  c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(0,h/2,bend,h);
  line(c,'#fffdf3',.94);
  c.restore();
}

function bell(c){
  const metal=c.createRadialGradient(-2.6,-3.1,.6,0,0,7.4);
  for(const [p,t] of [[0,'#fffef6'],[.3,'#f4e8bd'],[.62,'#c3a36a'],[.86,'#876942'],[1,'#f4dda0']])metal.addColorStop(p,t);
  c.beginPath();c.arc(0,0,7.1,0,2*Math.PI);c.fillStyle=metal;c.fill();
  line(c,'#695d4e',.9);
  c.beginPath();c.moveTo(-7,-1);c.quadraticCurveTo(0,1.5,7,-1);line(c,'#fff7d6',1);
  c.beginPath();c.arc(-1,3,1.35,0,2*Math.PI);c.fillStyle='#423a31';c.fill();
  c.beginPath();c.moveTo(-1,3);c.lineTo(-.6,7);line(c,'#514636',1);
}

export function createToy(){
  const cord=silkCord();
  return function paint(c,x,y,dt,held,pull){
    const {width,height}=c.canvas,k=height/720;
    const {rope,tilt,spin,flex}=cord(x*width/k,y*720,dt,held,pull);
    const a=rope[segments],b=rope[0];
    c.clearRect(0,0,width,height);
    c.save();c.scale(k,k);c.lineJoin='round';c.lineCap='round';
    // The tapered white wand continues off the bottom of the picture.
    const baseX=a.x+226+(width/k*.58-a.x)*.34;
    c.beginPath();c.moveTo(a.x,a.y);
    c.quadraticCurveTo(a.x+84+flex,a.y+66,baseX+4,766);
    c.lineTo(baseX-4,766);
    c.quadraticCurveTo(a.x+80+flex,a.y+66,a.x-2.6,a.y+1.7);
    c.closePath();c.fillStyle='#e1e0db';c.fill();line(c,'rgba(50,48,48,.63)',1.25);
    c.beginPath();c.moveTo(a.x-.5,a.y);
    c.quadraticCurveTo(a.x+83+flex,a.y+66,baseX+2,766);line(c,'#fffdf7',1.6);
    c.beginPath();c.moveTo(b.x,b.y);
    for(let i=1;i<segments;i++){
      const p=rope[i],q=rope[i+1];
      c.quadraticCurveTo(p.x,p.y,(p.x+q.x)*.5,(p.y+q.y)*.5);
    }
    c.lineTo(a.x,a.y);line(c,'rgba(48,44,41,.60)',2.55);line(c,'#f0ebe1',1.52);
    c.beginPath();c.arc(a.x,a.y,3.7,0,2*Math.PI);line(c,'#594f48',2.9);line(c,'#dfd8bf',1.6);
    c.translate(b.x,b.y);
    // The quills disappear into the fist. Their free ends stay visible.
    c.rotate(tilt);c.translate(0,held?0:3);
    const bow=clamp(spin*1.6,-12,12);
    feather(c,-.42,43,7,6+bow,true);
    feather(c,.37,48,8,-6+bow,true);
    feather(c,-.025,56,9,-5+bow,false);
    if(!held){c.translate(0,-3);bell(c);}
    c.restore();
  };
}
