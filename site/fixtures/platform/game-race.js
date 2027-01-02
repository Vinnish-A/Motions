import {bendAt,speedAt} from '../../motions/platform_race.js';
// 山海高架。以开播时间为时钟，换台再回来时车队已经跑到了另一段。
const W = 1280, H = 720, horizon = 294;
const {sin, cos, PI} = Math;
const asphalt = '#191933', ink = '#100e27', acid = '#dbff59', aqua = '#69f9ff';

function canvas(w, h) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  return el.getContext('2d', {alpha: false});
}

function linear(g, top, bottom, ...colors) {
  const gradient = g.createLinearGradient(0, top, 0, bottom);
  colors.forEach((c,i) => gradient.addColorStop(i/(colors.length-1), c));
  return gradient;
}

function poly(g, color, ...coords) {
  g.beginPath();
  g.moveTo(coords[0], coords[1]);
  for (let i=2; i<coords.length; i+=2) g.lineTo(coords[i], coords[i+1]);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

function glow(g, x, y, w, h, color) {
  g.save();
  g.translate(x,y);
  g.scale(w,h);
  const grad = g.createRadialGradient(0,0,0,0,0,1);
  grad.addColorStop(0,color);
  grad.addColorStop(1,color.slice(0,7)+'00');
  g.fillStyle = grad;
  g.fillRect(-1,-1,2,2);
  g.restore();
}

// 三次绘制沿用同一组楼体与窗户位置。入夜时只有天光和楼内的灯在变。
const harbourLights = [
  {sky:['#647393','#9487a5','#edac9c','#ffcb97','#ffddae'], haze:'#ffc9a1aa', ridge:['#c48386','#966783'], blocks:['#875e79','#584364','#373059'], water:'#af7c89'},
  {sky:['#24215a','#553d88','#92549a','#e77f8e','#ffc1a1'], haze:'#fd647d99', ridge:['#a14979','#653474'], blocks:['#53326a','#342359','#19173e'], water:'#563968'},
  {sky:['#090f25','#161943','#243676','#614b92','#a96298'], haze:'#6668ff55', ridge:['#443f8c','#2d2c62'], blocks:['#2b2b64','#201f49','#0e1031'], water:'#23284e'}
];
function harbour({sky,haze,ridge,blocks,water}, phase) {
  const ctx = canvas(2200, 560);
  let seed = 7083;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rect = (x,y,w,h,color) => { ctx.fillStyle = color; ctx.fillRect(x,y,w,h); };
  rect(0,0,2200,560,linear(ctx,0,335,...sky));
  glow(ctx,1240,205,580,260,haze);
  if (phase===0) {
    glow(ctx,1240,159,170,170,'#ff9557d0');
    ctx.save();
    ctx.beginPath(); ctx.arc(1240,159,99,0,2*PI); ctx.clip();
    const sun = linear(ctx,58,254,'#fffcd9','#ffe894','#ff7b60');
    rect(1140,58,200,108,sun);
    for (let y=168; y<255; y+=12) rect(1140,y,200,10-(y-168)/12,sun);
    ctx.restore();
  }
  for (let i=0; i<270; i++) rect(rnd()*2200, rnd()*190, rnd()*170,1.2,'#dbd3ff13');
  for (let i=0; i<60; i++) rect(rnd()*2200, 45+rnd()*172, 22+rnd()*174, rnd()*3, '#ffe0df22');
  for (let i=0; i<2; i++) {
    for (let x=0; x<2200; x+=70) {
      const y = 180 + sin(x/94+2*i)*36 + 25*i - rnd()*40;
      poly(ctx,ridge[i], x-200,320, x,y, x+180,320);
    }
  }
  for (let layer=0; layer<3; layer++) {
    const shade = blocks[layer];
    for (let x=0; x<2200;) {
      const w = 12+rnd()*(20+9*layer), y = 246-rnd()**3*(160-126*Math.exp(-Math.abs(x-1240)*.006)) + layer*14;
      rect(x,y,w,325-y,shade);
      rect(x+3,y-7,w*.45,8,shade);
      if (rnd()<.22) {
        rect(x+8,y-31,2,30,shade);
        rect(x+8,y-33,2,2,'#ff7884');
      }
      const windowColor = rnd()>.65 ? '#ffc18c' : '#64cfff';
      ctx.globalAlpha = [.27,.63,1][phase];
      for (let a=x+3; a<x+w-4; a+=5) {
        for (let b=y+4; b<302; b+=6) if (rnd()<.3) rect(a,b,3,2,windowColor+(rnd()>.4?'75':'db'));
      }
      if (rnd()<.28) rect(x+w-3,y+3,2,rnd()*65,rnd()<.5 ? '#ff477e' : '#72d6ff');
      ctx.globalAlpha = 1;
      x+=w+rnd()*5;
    }
  }
  rect(0,horizon,2200,300,linear(ctx,horizon,488,water,'#161738'));
  for (let i=0; i<3600; i++) {
    const y = rnd()**2*230;
    rect(rnd()*2200,y+horizon,rnd()*45,1, rnd()>.6 ? '#ff906133' : '#73cbf833');
  }
  return ctx.canvas;
}

function coupe(g, x, y, scale, steer, paint, boost, plate, wet=0) {
  g.save();
  g.translate(x,y);
  g.scale(scale,scale);
  const rect = (u,v,w,h,color) => { g.fillStyle=color; g.fillRect(u,v,w,h); };
  const shape = (color,...coords) => poly(g,color,...coords);
  const [top,body,rim] = paint;
  const nose = steer * 21;
  glow(g,0,-5,178,29,'#08091afc');
  glow(g,0,-8,127,12,body+'bd');
  if(wet){
    // 尾灯与车共用透视尺度，反射由接地处向近处拉长。
    g.globalAlpha=wet;
    for(const side of [-1,1]){
      glow(g,side*69,40,61,56,'#ff2f5790');
      glow(g,side*68,44,30,48,'#ff846d99');
      for(let i=0;i<9;i++){
        const w=13+8*sin(3*i+side);
        rect(side*(63+i)-w,20+i*6,2*w,1.8,'#ffb68e58');
      }
      if(boost)glow(g,side*75,29,32,60*boost,'#4ae4ffb2');
    }
    g.globalAlpha=1;
  }
  // 后挡风、C 柱和机盖
  shape(top,-106,-50,-64+nose,-95,-47+nose,-97,51+nose,-97,65+nose,-94,105,-50);
  shape(ink,-82,-58,-55+nose,-91,55+nose,-91,82,-58);
  shape(linear(g,-88,-59,'#2c2e68','#101321'),-72,-58,-53+nose,-88,53+nose,-88,72,-58);
  shape('#75659f',32+nose,-87,53+nose,-87,67,-65);
  for (let i=1; i<5; i++) rect(-50-i*3,-80+i*5,100+i*6,2,'#181827');
  for (const side of [-1,1]) {
    g.save();
    g.scale(side,1);
    rect(76,-38,29,38,'#09091c');
    shape(ink,100,-54,110,-69,127,-69,125,-61,108,-58);
    shape(body,107,-63,111,-71,127,-71,126,-67);
    shape(rim,79,-57,97,-68,107,-46,111,-18,86,-10);
    shape(top,69,-53,94,-69,102,-65,108,-50);
    g.restore();
  }
  shape(body,-109,-55,-72,-60,72,-60,109,-55,108,-22,67,-13,-67,-13,-108,-22);
  shape(ink,-104,-52,104,-52,92,-34,-92,-34);
  shape(ink,-107,-28,-64,-27,-48,-32,48,-32,64,-27,107,-28,101,-10,80,-7,-80,-7,-101,-10);
  shape('#50435e',-57,-24,57,-24,35,-11,-35,-11);
  rect(-22,-31,44,15,'#dcdcf7');
  g.fillStyle = ink; g.textAlign='center'; g.font='bold 11px monospace'; g.fillText(plate,0,-20);
  for (const side of [-1,1]) {
    g.save();
    g.scale(side,1);
    glow(g,71,-44,69,21,'#ff123cd0');
    shape('#ff3259',24,-46,100,-49,95,-40,45,-40);
    shape('#ffedcf',29,-45,98,-48,96,-45,43,-43);
    rect(61,-24,23,11,'#666680');
    rect(64,-23,18,8,'#131434');
    if (boost>0) {
      glow(g,72,-12,31,41*boost,'#7bdcffc9');
      shape(aqua,63,-19,82,-19,76,25*boost);
      shape('#ffffff',65,-19,79,-19,74,12*boost);
    }
    rect(57,-71,7,13,ink);
    g.restore();
  }
  shape(ink,-117,-75,117,-75,112,-65,76,-66,55,-69,-55,-69,-76,-66,-112,-65);
  rect(-116,-75,232,2,top);
  g.restore();
}

// 一条三车道高架。d 为摄影机前方距离，车道与路灯共用同一个投影。
function highway(g,t,distance,bonnet,drift,{dark,rain}) {
  const bend = bendAt(t);
  const lane = sin(t*1.17)*.12*(1-drift)+drift;
  const project = d => {
    const s = bonnet ? 7.3/d : 6/d;
    const y = horizon + (bonnet ? 129 : 279)*s;
    const x = W/2 + 330*bend*Math.max(0,1-s)**2 - 594*lane*s;
    return {s,y,x,w:594*s};
  };
  const strip = (far,near,l,r,col) => poly(g,col, far.x+l*far.w,far.y-1, far.x+r*far.w,far.y-1,
    near.x+r*near.w,near.y, near.x+l*near.w,near.y);
  let before = project(320);
  const road = linear(g,horizon,H,'#59476d','#282145',asphalt,'#16182b');
  const sheen = linear(g,horizon,H,'#ffcd9bd1','#eda69557','#a9759a26');
  const lamp = linear(g,horizon,H,'#74cfff70','#30c3ff30','#80dbff17');
  for (let i=158; i>=0; i--) {
    const d = Math.max(bonnet ? 2 : 3.75, 2*i + 2 - distance%2);
    const current = project(d);
    const stripe = Math.floor(distance/2)+i;
    strip(before,current,-1,1,road);
    // 湿路面映出天边的余晖和两侧的灯带。反光随道路一起过弯。
    g.globalAlpha=(1-dark)*rain;
    strip(before,current,-1,1,sheen);
    if (stripe%4<2) strip(before,current,-.23,.23,'#ffdeaa38');
    g.globalAlpha=1;
    if (stripe%2===0) strip(before,current,-1,1,'#01051b10');
    for (const side of [-1,1]) {
      g.globalAlpha=(.15+.85*dark)*rain;
      strip(before,current,.68*side,.932*side,lamp);
      if(stripe%3!==1)strip(before,current,.79*side,.88*side,'#64e8ff24');
      g.globalAlpha=1;
      if (stripe%6<2) strip(before,current,.326*side,.34*side,'#f1edffcc');
      strip(before,current,.932*side,.946*side,'#ded9ff');
      strip(before,current,.954*side,side,stripe%4<2 ? '#fd497b' : '#ffe1c9');
      const a=before.x+side*before.w, b=current.x+side*current.w;
      const rail = (lo,hi,color) => poly(g,color,a,before.y-before.s*lo+1,a,before.y-before.s*hi-1,
        b,current.y-current.s*hi,b,current.y-current.s*lo);
      rail(0,101,'#171630');
      rail(24,32, '#64638e');
      rail(76,92, stripe%8<6 ? aqua : '#afecff');
      if (stripe%12===0) {
        const u=current.s;
        g.save();
        g.translate(b,current.y);
        g.scale(u*side,u);
        poly(g,ink,8,-96,19,-96,19,-481,-99,-521,-120,-516,8,-469);
        poly(g,'#fcf6d9',-118,-518,-53,-496,-56,-488,-125,-509);
        glow(g,-99,-505,100,72,'#ffebb89b');
        g.restore();
      }
    }
    // 桥塔之间的拉索。纵向坐标按路段取值，进弯时远处的塔应向弯内移动。
    if (stripe%360===112 || stripe%360===154) {
      for (const side of [-1,1]) {
        const x=current.x+side*current.w, y=current.y, u=current.s;
        for (let i=1;i<=6;i++) {
          const anchor=y-(620+i*150)*u;
          for (const z of [d-i*7,d+i*7]) {
            const tie=project(Math.max(z,3));
            const tx=tie.x+tie.w*side;
            poly(g,'#e496b8',x,anchor,x+5*u,anchor,tx+6*tie.s,tie.y-95*tie.s,tx,tie.y-95*tie.s);
          }
        }
        g.save();
        g.translate(x,y);
        g.scale(u*side,u);
        poly(g,ink, -34,0,51,0, 26,-1600,-12,-1600);
        poly(g,'#835685',-34,0,-15,0, 0,-1600,-12,-1600);
        poly(g,'#ff5599',0,0,8,0,10,-1590,4,-1590);
        glow(g,7,-1600,65,65,'#ff4a87');
        g.restore();
      }
      g.fillStyle=ink;
      g.fillRect(current.x-current.w,current.y-1230*current.s,2*current.w,109*current.s);
    }
    before = current;
    if (current.y>H) break;
  }
  const next = 179 - distance%176;
  const gate = project(next);
  g.save();
  g.translate(gate.x,gate.y);
  g.scale(gate.s,gate.s);
  g.fillStyle = ink;
  for (const side of [-1,1]) g.fillRect(570*side-16,-560,32,560);
  g.fillRect(-590,-605,1180,115);
  const gateTime = (Math.floor(distance/176)+1)*176*3.6/212;
  const direction = sin(.47*gateTime)>0 ? 1 : -1;
  g.scale(direction,1);
  for (let i=-5;i<=5;i++) {
    const x=i*105;
    poly(g,acid,x-42,-585,x,-585,x+42,-548,x,-511,x-42,-511,x,-548);
  }
  g.restore();
  return {bend,project};
}

const gold = ['#fffaa6','#ffc126','#fd7017'];
const rivals = [
  ['#c4faff','#17cde0','#0955b1'],
  ['#ff966e','#ff3158','#941240'],
  ['#eedbff','#af63fe','#5327b2'],
  ['#d2ffff','#c4d8f4','#5673af'],
];

function display(g,t,position,speed) {
  g.save();
  g.transform(1,0,-.16,1,0,0);
  const label = (s,x,y,size,col) => {
    g.font = '900 '+size+'px Arial, sans-serif';
    g.fillStyle = col;
    g.fillText(s,x,y);
  };
  g.save();
  g.translate(0,62);
  poly(g,'#0b112eab',0,28,177,28,177,108,0,108);
  label('POS',28,57,16,acid);
  label(position,82,95,60,'white');
  label('/ 5',124,94,24,'#b4b5d5');
  const secs = Math.floor(t*100)%6000/100;
  const clock = Math.floor(t/60)%60+':'+secs.toFixed(2).padStart(5,'0');
  poly(g,'#0b112ebd',1085,28,1300,28,1300,84,1085,84);
  label(clock,1110,69,36,'white');
  g.restore();
  poly(g,'#0b112eab',0,566,412,566,412,685,0,685);
  label('KM/H',310,646,17,acid);
  label(speed,139,648,82,'white');
  for (let k=0;k<26;k++) {
    g.fillStyle = speed>k*10 ? (k>21 ? '#ff4974' : acid) : '#565467';
    g.fillRect(143+10*k,660,7,10);
  }
  g.restore();
}

// 车头机位与追车机位共用赛车、车队和里程，仅改变相机位置和焦距。
function hood(g,t,bend,boost) {
  g.save();
  g.translate(640,581+1.2*sin(27*t)+1.6*sin(13*t));
  g.rotate(bend*.017);
  const metal = linear(g,-18,138,'#ffffc2','#ffca2c','#ff8011','#b14620');
  poly(g,metal,-690,86,-506,11,-368,-11,368,-11,506,11,690,86,690,162,-690,162);
  for (const s of [-1,1]) {
    g.save();
    g.scale(s,1);
    poly(g,'#ffe978',350,-10,464,-29,553,-20,694,43,694,133,550,93);
    poly(g,'#ffd445',388,-10,547,-17,687,58,687,121,545,90);
    poly(g,'#ee6e1c',334,3,388,-10,545,90,562,148,528,137);
    poly(g,ink,208,26,328,26,406,100,238,100);
    for (let i=0;i<5;i++) {
      const x=207+i*6, y=30+i*13;
      poly(g,'#44405e',x,y,331+i*14,y,336+i*14,y+5,x+3,y+5);
    }
    poly(g,ink,82,-10,112,-10,171,150,116,150);
    poly(g,'#ffeb8d',122,-10,129,-10,199,148,184,148);
    g.restore();
  }
  glow(g,130*sin(.47*t),14,290,65,'#fff49fb0');
  poly(g,ink,-690,98,-266,117,266,117,690,98,690,188,-690,188);
  if (boost) glow(g,0,153,720,67,'#56f4ffac');
  g.restore();
}

export function race() {
  const g = canvas(W,H);
  const skyline = harbourLights.map(harbour);
  let sky, rainTime;
  function draw(clock,bonnet,{time:t,brake,drift}) {
    const speed = speedAt(t)*(1-.74*brake);
    const distance = (212*t+35-30*cos(.9*t)-5*cos(1.8*t))/3.6;
    const x=-460-240*sin(.47*t), phase=sky.dark*2, index=Math.floor(phase);
    g.drawImage(skyline[index],x,0);
    if(phase>index) {
      g.globalAlpha=phase-index;
      g.drawImage(skyline[index+1],x,0);
      g.globalAlpha=1;
    }
    const offset = bonnet ? 6 : 0;
    const {bend,project} = highway(g,t,distance+offset,bonnet,drift,sky);
    const wet=sky.rain*(.55+.45*sky.dark);
    // 同侧的两车前后相隔 16 米，另一队的追赶节奏会随赛程变化。
    const gap = 2.4+.72*sin(.081*t);
    const rivalsAhead = rivals.map((paint,i) => ({
      paint, plate:['51','23','82','13'][i], side:i%2 ? -1 : 1,
      d:6+32*sin(.31*t+gap*(i%2)+.24)+(i>=2 ? 16 : 0)
    })).sort((a,b) => b.d-a.d);
    for (const {paint,plate,side,d} of rivalsAhead) {
      if (d-offset<2.5) continue;
      const p=project(d-offset);
      coupe(g,p.x+p.w*side*.64,p.y,p.s,bend,paint,0,plate,wet);
    }
    const boost = speed>229 ? .8+.2*sin(28*t) : 0;
    if (bonnet) hood(g,t,bend,boost);
    else coupe(g,640,horizon+279+sin(22*t),1,bend,gold,boost,'07',wet);
    if (boost) for (let i=0; i<36; i++) {
      const x = i%2 ? 0 : W, y = 180 + ((i*379+t*160)%632);
      const f = ((i*.183+t*2)%1)*.33;
      poly(g,'#f4edff66',x,y,x,y+2, x+(640-x)*f, y+(horizon-y)*f);
    }
    // 车速越快，画面边沿的雨线越向外偏。车速表和直播小窗在雨层上方。
    g.beginPath();
    for(let i=0;i<140;i++) {
      const fall=i*137+rainTime*(670+i%9*47), row=fall%810-60;
      const start=(i*241+47*Math.floor(fall/810))%W;
      const slope=(start-640)*speed/175000-.09;
      const x=start+(row-horizon)*slope;
      const len=14+(i%13)*1.7;
      g.moveTo(x,row);
      g.lineTo(x+slope*len,row+len);
    }
    g.strokeStyle='#dcf2ff';
    g.globalAlpha=sky.rain*.18;
    g.stroke();
    g.globalAlpha=1;
    if (!bonnet) {
      g.fillStyle=ink;
      g.fillRect(941,421,326,254);
      g.fillStyle=acid;
      g.fillRect(941,421,68,3);
      g.fillRect(1199,672,68,3);
    }
    display(g,clock,1+rivalsAhead.filter(r=>r.d>6).length,Math.round(speed));
  }
  const poster=canvas(320,420);
  poster.drawImage(skyline[0],-1080,0);
  poly(poster,ink,0,420,120,295,200,295,320,420);
  coupe(poster,160,376,1.08,.38,gold,0,'07');
  poster.fillStyle=acid;
  poster.fillRect(0,390,320,5);
  poster.fillRect(0,401,320,2);
  return {canvas:g.canvas,poster:poster.canvas,draw,weather(value,t){sky=value;rainTime=t;}};
}
