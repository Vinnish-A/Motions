// Act III. The same body layer owns the last knock, the abort and the drink.
// No idle frame, queued clip or new pen pickup between the two phrases.
import { Group, Mesh, MeshStandardMaterial, BoxGeometry, TorusGeometry, CylinderGeometry,
  Vector3 as V, Quaternion as Q } from 'three';
import { ensurePenHolderProp, HOLDER_R, PEN_R } from '../fixtures/pen-holder-prop.js';
import { shortSip } from '../stage/actions.js';

const up = new V(0,1,0);
const clamp = x => Math.min(1,Math.max(0,x));
const arc = k => Math.sin(Math.PI*k);

// A closed paperback and a folded headset, independent of the open writing
// surface. Place both before the first knock, not when the request arrives.
export function tapDesk(rig,cfg) {
  if (rig.tapDesk) return rig.tapDesk;
  const book=new Group(), phones=new Group();
  const piece=(parent,geometry,color,x,y,z)=>{
    const m=new Mesh(geometry,new MeshStandardMaterial({color,roughness:.77}));
    m.position.set(x,y,z);parent.add(m);return m;
  };
  const box=(w,h,d)=>new BoxGeometry(w,h,d);
  piece(book,box(.112,.018,.16),0xe1cfb1,0,0,0);
  for(const y of [-.01,.01])piece(book,box(.118,.002,.166),0x344c63,0,y,0);
  piece(book,box(.005,.021,.166),0x223040,-.057,0,0);
  piece(book,box(.071,.001,.018),0xd9b074,0,.011,.034);
  piece(book,box(.045,.001,.003),0xd9b074,0,.011,.014);
  book.position.set(-.245,cfg.desk.top+.011,.473);
  const band=piece(phones,new TorusGeometry(.065,.006,10,32,Math.PI),0x282335,0,.014,0);
  band.rotation.x=-Math.PI/2;
  for(const s of [-1,1]){
    piece(phones,new CylinderGeometry(.031,.033,.023,24),0x332e42,s*.054,.012,.018);
    piece(phones,new CylinderGeometry(.026,.028,.012,24),0xa99bb0,s*.054,.029,.018);
    piece(phones,new CylinderGeometry(.017,.017,.002,24),0x4f415d,s*.054,.036,.018);
  }
  phones.position.set(.322,cfg.desk.top,.168);
  // The normal tabletop cup has only an outside bottom. A tipped cup
  // also needs the inside floor once the liquid has left the rim.
  piece(rig.mug,new CylinderGeometry(cfg.mug.r*.89,cfg.mug.r*.89,.003,28),
    0xbdb4a6,0,.004,0);
  rig.scene.add(book,phones);
  return rig.tapDesk={book,phones};
}

const beats={
  gesture:['双手抬到胸前，指势未成',1.22],
  book:['指尖搭上书封',1.23], phone:['指尖触到手机',1.23],
  headphones:['摸到耳罩',1.23], holder:['触到筒壁',1.23], hair:['碰到鬓发',1.23],
  stand:['推椅撑桌，刚离座就坐回',2.34], lean:['前倾到半途退回',1.63],
  face:['微抬下巴，表情凝住',.90], voice:['无声张口',.98],
  unknown:['停指冷视',.73], sip:['直接饮水',0],
  throw_holder:['掷筒撞屏，旧笔停在桌沿',3.72],
  throw_book:['掷书撞屏',3.04], throw_cup:['掷杯撞屏，空手悬停',null],
  throw_pen:['抽出旧笔掷穿屏幕',null],
};

function reach(c,side,eff,to,k,dir,normal,arch=.05) {
  const h=c.P[side],s=side==='L'?1:-1;
  const start=c.saved('start'+side+eff,()=>c.rig.effectorWorld(side,eff));
  h.eff=eff;h.a1='f';h.a2='p';
  h.pos.lerpVectors(start,to,k);h.pos.y+=arch*arc(k);
  h.d1.set(-.16*s,-.24,.96).lerp(dir,k).normalize();
  h.d2.set(-.1*s,-.96,-.24).lerp(normal,k).normalize();
  h.pole.set(.57*s,-.72,-.55);
  h.hl=.014;h.grip='rest';
  if(side==='L')h.fingers=[.45,.04,.05,.95-.66*k,1.05-.7*k];
  return h;
}
const forward=new V(0,-.18,1), down=new V(0,-1,0);
function target(c,kind,props) {
  const {rig}=c;
  switch(kind){
    case 'book':return props.book.position.clone().add(new V(.027,.014,-.037));
    case 'phone':return rig.phoneDesk.pos.clone().add(new V(-.007,.006,-.02));
    case 'headphones':return props.phones.position.clone().add(new V(-.054,.038,.018));
    case 'holder':return props.pen.holder.position.clone().add(new V(-.016,.074,-.034));
    case 'hair':return c.head(.109,.023,.076);
  }
}

// The stream rig normally crops below the desk. Fold the knees for the
// side view and keep the shins under the table during the short chair slide.
export function seatLegs(c,lift=0,push=0){
  const legs=c.saved('seatedLegs',()=>['left','right'].map(side=>{
    const thigh=c.rig.nb(side+'UpperLeg'),shin=c.rig.nb(side+'LowerLeg');
    return {thigh,shin,a:thigh.quaternion.clone(),b:shin.quaternion.clone()};
  }));
  for(const {thigh,shin} of legs){
    thigh.rotation.x=-1.54+.125*lift;
    shin.rotation.x=1.61-.125*lift-.18*push+.10*lift;
  }
}
export function restoreLegs(c){
  for(const {thigh,shin,a,b} of c.inst.params.seatedLegs||[]){
    thigh.quaternion.copy(a);shin.quaternion.copy(b);
  }
}

function opening(c,kind,props){
  const {P,cfg}=c,top=cfg.desk.top;
  const still=c.saved('tapTip',()=>c.rig.effectorWorld('L','tip'));
  const rest=still.clone();rest.y=top+.003;
  reach(c,'L','tip',rest,c.w(0,.14),new V(-.16,-.24,.96),down,0);
  P.L.fingers=[.45,.04,.05,.95,1.05];
  if(kind.startsWith('throw_'))return cast(c,kind.slice(6),props);
  const dest=target(c,kind,props);
  if(dest){
    c.inst.params.contact=dest;
    const side=kind==='book'?'R':'L',s=side==='L'?1:-1;
    const k=c.w(.12,.84);
    const hair=kind==='hair';
    const h=reach(c,side,'tip',dest,k,hair?new V(-.59,.36,-.74):new V(.22*s,-.31,.94),
      hair?new V(-1,-.19,0):down,hair?.018:.058);
    if(hair){
      h.pos.x+=.066*arc(k);h.pos.z+=.075*arc(k);
      h.pole.set(.98,-.55,.23);h.hl=.033;
      const wrist=c.rig.wristFor(side,h);
      h.eff='wrist';h.pos.copy(wrist);
      h.pos.addScaledVector(new V(.008,-.050,-.056),k);
    }
    h.fingers=[.32,.01,.12,.32,.42];
    P.lean.x+=(kind==='holder'?.23:hair?0:.107)*k;
    P.hip.x+=.036*s*k;
    P.gaze.lerp(dest,c.env4(0,.23,.84,1.14)*(hair?.15:.84));
  }else if(kind==='gesture'){
    for(const side of ['L','R']){
      const s=side==='L'?1:-1,k=c.w(side==='L'?.05:.16,.78);
      const h=reach(c,side,'palm',new V(s*.087,top+.224,.195),k,
        new V(-.61*s,.76,.18),new V(-.85*s,-.35,-.33),.014);
      h.fingers=[.22,.18,.53,.66,.72].map(v=>v*k);
    }
    P.head.x+=.083*c.env4(.15,.64,.82,1.16);
  }else if(kind==='stand'){
    const push=c.env4(.06,.52,1.91,2.32),press=c.env4(.49,.94,1.94,2.32);
    const lift=c.env4(1.06,1.39,1.58,1.91);
    c.env.setChairOffset?.(0,0,-.071*push,0);
    seatLegs(c,lift,push);
    c.emit(.12,'chair',{kind:'shift'});
    P.hip.z+=-.071*push+.041*lift;P.hip.y+=.044*lift;
    P.lean.x+=.22*c.env4(.60,1.15,1.65,2.14);
    P.head.x+=.074*c.env4(.1,.47,1.35,1.82);
    for(const side of ['L','R']){
      const s=side==='L'?1:-1;
      const h=reach(c,side,'palm',new V(.18*s,top+.009,cfg.desk.front-cfg.desk.depth+.048),press,
        new V(.08*s,0,1),down,.037);
      h.grip='flat'; h.fingers=null;
    }
  }else if(kind==='lean'){
    const k=c.env4(.12,.79,1.04,1.61);
    P.lean.x+=.192*k;P.hip.z+=.046*k;P.head.x-=.083*k;
  }else if(kind==='face'){
    P.head.x-=.104*c.w(.01,.28);P.head.y+=.063*c.w(.04,.34);
    P.lid=.17*c.w(.02,.26);
  }else if(kind==='voice'){
    P.mouth=.45*c.env4(.08,.38,.71,.96);
    P.head.x-=.05*c.env4(.03,.33,.73,.97);
  }
}

// Preserve the posed wrists and hand axes across the join. The near hand
// takes the handle. The tapping hand follows the rising cup and steadies it.
function drink(c,start){
  const {P,rig}=c;
  const local=Object.create(c,{t:{value:c.t-start}});
  const t=local.t;
  const from=c.saved('join',()=>Object.fromEntries(['L','R'].map(s=>[s,{
    pos:rig.effectorWorld(s,'wrist'),
    d1:rig.effectorWorld(s,s==='L'?'tip':'volumeGrip').sub(rig.effectorWorld(s,'wrist')).normalize(),
    d2:new V(0,-1,0).applyQuaternion(rig.nb(s==='L'?'leftHand':'rightHand').getWorldQuaternion(new Q()))
  }])));
  if(!('origin' in c.inst.params)){
    c.inst.params.origin=from.R.pos.clone();
    from.R.d1.set(0,0,1).applyQuaternion(rig.nb('rightHand').getWorldQuaternion(new Q()));
  }
  if(t>=3.88)c.inst.params.origin.set(-.133,c.cfg.desk.top+.048,.136);
  shortSip(local);
  const k=local.w(0,.18);
  P.R.d1.lerp(from.R.d1,1-k).normalize();
  P.R.d2.lerp(from.R.d2,1-k).normalize();
  const assist=local.env4(1.19,1.89,2.99,3.64);
  const side=new V(.059,.016,.018).add(P.cupPath.base);
  const h=P.L;
  h.eff='palm'; h.a1='f';h.a2='p';h.hl=.018;
  h.pos.lerpVectors(c.nbPt(.102,-.142,.027),side,assist);
  h.pos.y+=.068*arc(assist);
  h.d1.set(-.42,-.06,.92).lerp(new V(-.42,.06,.9),assist);
  h.d2.set(0,-1,0).lerp(new V(-1,0,-.1),assist);
  h.grip='rest';h.grip2='mug';h.gmix=.47*assist;
  const settle=local.w(0,.67);
  const wrist=rig.wristFor('L',h);
  wrist.x-=.001*assist;
  wrist.y-=.006*assist;
  h.eff='wrist';h.pos.lerpVectors(from.L.pos,wrist,settle);
  h.d1.lerp(from.L.d1,1-settle);h.d2.lerp(from.L.d2,1-settle);
  P.headFollow=.34;
  P.gaze.lerp(c.look('camera'),1-.70*local.env4(.06,.49,3.74,4.22));
  if(t>=4.22)P.gaze.copy(c.look('camera'));
}

const release=1.86, impact=2.13, land=2.45;
function cast(c,item,props){
  const {P,t,rig,cfg}=c,top=cfg.desk.top;
  const pen=item==='pen',holder=item==='holder',cup=item==='cup';
  const side=pen||holder?'L':'R',s=side==='L'?1:-1;
  const rack=props.pen;
  const obj=pen?rack.pens[0].mesh:holder?rack.holder:cup?rig.mug:props.book;
  const home=c.saved('home',()=>obj.position.clone());
  const slot=c.saved('slot',()=>rack.slotInsideTransform(0));
  const q=c.saved('rotation',()=>obj.quaternion.clone());
  const offset=pen?up.clone().applyQuaternion(slot.quat).multiplyScalar(.061):
    holder?new V(-HOLDER_R,.064,-.005):cup?new V(-.048,.05,-.019):new V(.041,.005,-.054);
  const grip=home.clone().add(offset);
  const pick=c.w(.12,.82),lift=c.w(.95,1.38),draw=c.w(1.36,1.63),send=c.w(1.63,1.97);
  const lower=c.w(1.99,holder?2.53:2.86);
  if(holder){
    const clear=c.w(1.76,2.37);
    P.R.pos.lerp(new V(-.121,top+.046,.181),clear);
  }
  const pt=grip.clone().addScaledVector(pen?up.clone().applyQuaternion(slot.quat):up,.148*lift);
  pt.lerp(new V(.147*s,top+.236,.202),draw);
  pt.lerp(new V(.064*s,top+.267,.546),send);
  pt.y+=.035*arc(send);
  pt.lerp(new V(.15*s,top+(cup?.143:.043),holder?.162:.24),lower);
  if(cup)pt.y-=.024*c.w(3.14,3.87);
  const axis=new V(-.20*s,.08,.97);
  const hand=reach(c,side,'volumeGrip',pt,pick,axis,new V(-s,-.11,-.17),.093);
  const close=c.env4(.78,.94,release-.03,release+.09);
  hand.fingers=[.39,.12,.21,.24,.27].map((v,i)=>v+close*(i===0?.22:pen?.8:.56));
  hand.hl=.008;
  P.gaze.lerp(grip,.86*c.env4(.03,.28,.94,1.54));
  P.lean.x+=.245*c.env4(.13,.79,1.22,1.62)+.196*c.env4(1.59,1.86,2,2.71);
  P.hip.x+=s*.058*c.env4(.12,.76,1.18,1.66);
  if(t<.94)return;
  const pos=rig.effectorWorld(side,'volumeGrip').sub(offset);
  const rotation=q.clone();
  if(t>=release){
    const launch=c.saved('launch',()=>obj.position.clone());
    const u=clamp((t-release)/(impact-release));
    const screen=new V(0,top+.45,pen?1.59:1.20);
    pos.lerpVectors(launch,screen,u);
    pos.y+=.057*4*u*(1-u);
    rotation.premultiply(new Q().setFromAxisAngle(new V(1,0,0),u*(pen?3.55:holder?0:cup?1.12:1.46)));
    c.emit(release,'motionCue',{phase:'throw_release',item});
    if(t>=impact){
      if(pen){
        rack.setHeroOffscreen(true);
        c.emit(impact,'motionCue',{phase:'pen_cross_screen'});
        return;
      }
      c.emit(impact,'foley',{sfx:'thump_low',opts:{gain:.78}});
      c.emit(impact,'motionCue',{phase:'screen_impact',item});
      const k=clamp((t-impact)/(land-impact));
      const floor=holder?home:cup?new V(-.204,top+cfg.mug.r,.634):new V(-.055,top+.024,.482);
      pos.lerp(floor,k);pos.y+=.42*k*(1-k);
      rotation.slerp(cup?new Q().setFromAxisAngle(new V(0,0,1),-Math.PI/2)
        .multiply(new Q().setFromAxisAngle(up,Math.PI-cfg.mug.handleYaw)):q,k);
      if(t>=land){
        if(holder){
          const fall=c.w(land,land+.22);
          rack.updateSpillAnimation({tiltRad:rack.restTiltAngle()*fall,slideDist:.014*fall,
            elapsedAfterSpill:t-land-.14});
          const hero=rack.pens[0],roll=c.w(land+.39,land+1.18);
          if(roll>0){
            const z=cfg.desk.front-.022;
            hero.mesh.position.lerp(new V(.105,top+PEN_R,z),roll);
            hero.mesh.position.y=Math.max(hero.mesh.position.y,hero.mesh.position.z<.59?cfg.notebook.top+PEN_R:top+PEN_R);
            hero.mesh.quaternion.slerp(rack.flatQuatForYaw(Math.PI/2,roll*31),roll);
            hero.restPose={x:hero.mesh.position.x,y:hero.mesh.position.y,z:hero.mesh.position.z,yaw:Math.PI/2};
          }
          return;
        }
        const slide=c.w(land,land+.38);
        pos.x-=.047*slide;
        pos.y+=.013*arc(slide);
        if(cup && slide===1){
          rig.tapFallenCup={pos,q:rotation};
          return;
        }
      }
    }
  }
  if(cup){
    rig.cocoa.visible=t<release+.11;
    P.mugHeld=1;
    P.cupPath={base:pos,orientation:rotation,lip:c.head(0,.009,.1),contact:0};
  }else{
    obj.position.copy(pos);obj.quaternion.copy(rotation);
    if(holder){
      rack.shadow.visible=false;
      for(const p of rack.pens)rack.placePenInSlot(p.index);
    }
    if(pen)rack.pens[0].inHolder=false;
  }
}

export const tapRescues=Object.entries(beats).map(([kind,[zh,start]])=>({
  name:kind==='throw_pen'?'act3_double_throw_pen':'act3_tap_'+kind,
  zh,group:'story',layer:'body',hands:'both',pen:'free',mug:true,
  dur:()=>start==null?(kind==='throw_pen'?2.25:4.24):start+4.92,
  init(c){
    const pen=ensurePenHolderProp(c.rig,c.cfg);
    c.inst.params.props={...tapDesk(c.rig,c.cfg),pen};
    seatLegs(c);
    c.rig._allowNearFaceFlex=true;
    c.rig._allowWideSeatedArm=true;
  },
  run(c){
    const {P,perf,inst}=c;
    perf.writePause=true;perf.writeActive=false;
    P.gaze.copy(c.look('camera'));P.headFollow=.36;
    P.hl.body=.064;P.hl.head=.064;P.hl.gazeHead=.145;
    P.lid=kind==='unknown'?.22:.105;
    P.fixate='lock';P.blink=false;P.expr.happy=0;P.expr.relaxed=0;
    if(start==null||c.t<start)opening(c,kind,inst.params.props);
    else drink(c,start);
  },
  end(c){
    const {props,home}=c.inst.params;
    restoreLegs(c);
    c.rig._allowNearFaceFlex=false;c.rig._allowWideSeatedArm=false;
    if(kind==='stand')c.env.setChairOffset?.(0,0,0,0);
    if(!props)return;
    if(kind==='throw_cup' && c.t<land+.38)c.rig.cocoa.visible=true;
    props.pen.shadow.visible=true;
    if(!c.completed && home && c.t<land+.38){
      if(kind==='throw_holder')props.pen.resetUpright();
      if(kind==='throw_pen' && c.t<impact)props.pen.placePenInSlot(0);
      if(kind==='throw_book'){
        props.book.position.copy(home);props.book.quaternion.identity();
      }
    }
  }
}));
