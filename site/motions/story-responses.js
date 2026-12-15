import { Vector3 as V3 } from 'three';
import { ensurePenHolderProp, PEN_L } from '../fixtures/pen-holder-prop.js';
import { handFlat } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const response = (name, zh, seconds, run, hands = 'L') => ({
  name, zh, dur: () => seconds, group: 'story', layer: 'body', hands, run,
});

// The yellow ballpoint is a different object from the writing pen. Keep it
// attached to the left palm until the barrel actually clears the fingers.
function yellowPen(c, mode, start = 0) {
  const {rig, cfg, P, t} = c;
  const prop = ensurePenHolderProp(rig,cfg);
  const hero = prop.pens[0];
  const slot = prop.slotInsideTransform(0);
  const up = new V3(0,1,0).applyQuaternion(slot.quat);
  const grasp = slot.pos.clone().addScaledVector(up,0.044);
  const clear = grasp.clone().addScaledVector(up,0.145);
  const hand = P.L;
  const rest = hand.pos.clone();
  const reclaim = mode === 'reclaim', toss = mode === 'throw';
  const at = (a,b) => c.w(start+a,start+b,ease.io);
  const hold = new V3(.145,cfg.desk.top+.169,.282);
  const tap = new V3(.13,cfg.desk.top+PEN_L/2+.044,.291);
  const gripAt = reclaim ? 0 : 0.95;
  const release = toss ? 2.24 : reclaim ? 5.48 : 3.96;
  const held = t >= start+gripAt && t < start+release;
  const point = reclaim ? hold.clone() : rest.clone().lerp(grasp,at(0.16,0.95));
  if (!reclaim) {
    point.y += 0.072*Math.sin(Math.PI*at(0.16,0.95));
    point.lerp(clear,at(0.98,1.46)).lerp(hold,at(1.46,1.89));
  }
  if (toss) {
    const cast = at(1.89,2.30);
    point.lerp(new V3(0.055,cfg.desk.top+0.225,0.54),cast);
    point.y += 0.068*Math.sin(Math.PI*cast);
    point.lerp(rest,at(2.46,3.38));
    P.lean.x += 0.18*c.env4(1.81,2.28,2.36,3.4);
  } else {
    if (!reclaim) {
      point.lerp(tap,at(1.9,2.18)).lerp(hold,at(2.18,2.39)).lerp(tap,at(2.44,2.66));
      c.emit(2.18,'foley',{sfx:'pen_tap_1'});
      c.emit(2.66,'foley',{sfx:'pen_tap_1'});
    }
    point.lerp(clear,at(release-1.24,release-0.61)).lerp(grasp,at(release-0.61,release));
    point.lerp(rest,at(release+0.08,release+0.82));
    point.y += 0.06*Math.sin(Math.PI*at(release+0.08,release+0.82));
  }
  P.gaze.copy(c.look('camera'));
  const reach = (reclaim ? 0 : c.env4(0,0.19,1.23,1.75)) +
    (toss ? 0 : c.env4(start+release-1.45,start+release-1,start+release,start+release+0.6));
  P.gaze.lerp(grasp,reach);
  P.lean.x += 0.135*reach;
  P.lean.z -= 0.065*reach;
  P.headFollow = 0.84;
  handFlat(hand,point,'L');
  hand.d1.set(-0.36,0.03,0.94);
  hand.d2.set(-0.94,0,-0.36);
  hand.hl=0.026;
  hand.grip=held?'penrest':'relaxed';
  if (held) {
    prop.heroOffscreen=false;
    prop.heroCaughtInHand=true;
    const palm=rig.effectorWorld('L','volumeGrip');
    if (reclaim && t < start+0.2) palm.lerp(hold,1-at(0,0.2));
    prop.setPenHeldByHand(0,palm,up.clone().negate(),0.044);
  } else if (t>=start+release) {
    prop.heroCaughtInHand=false;
    if (toss) {
      const launch=c.saved('release',()=>hero.mesh.position.clone());
      const flight=(t-start-release)/0.34;
      if (flight<1) {
        hero.mesh.position.copy(launch).add(new V3(-0.1*flight,0.20*flight-0.34*flight*flight,0.88*flight));
        hero.mesh.rotation.x=flight*4;
      } else prop.setHeroOffscreen(true);
    } else prop.placePenInSlot(0);
  }
  c.emit(start+release,'motionCue',{phase:toss?'throw_release':'pen_inserted'});
}

export function reclaim(c,start=0) {
  c.perf.writePause=true;
  c.P.penHeld=0;
  c.P.blink=false;
  c.P.fixate='lock';
  yellowPen(c,'reclaim',start);
}

function penResponse(name,zh,seconds,mode) {
  return {...response(name,zh,seconds,c=>{
    c.perf.writePause=true;
    if (mode==='reclaim') reclaim(c);
    else yellowPen(c,mode);
  }), pen:mode==='reclaim'?'none':'free', init(c) {
    const prop=ensurePenHolderProp(c.rig,c.cfg);
    if (mode==='reclaim') {
      c.perf.penInHand=false;
      prop.resetUpright();
      prop.setHeroOffscreen(true);
    }
  },end(c) {
    const prop=c.rig._sharedPenHolderProp;
    if (!c.completed && prop?.heroCaughtInHand) {
      prop.heroCaughtInHand=false;
      prop.placePenInSlot(0);
    }
  }};
}

export const responses = [
  response('perk_turn','停笔回望窗帘，确认后耸肩',5.2,c=>{
    const turn=c.env4(0.16,1.28,2.22,3.32);
    const shrug=c.env4(3.33,3.74,3.96,4.56);
    c.perf.writePause=true;
    c.P.gaze.lerp(c.env.points.window,c.env4(0,0.48,2,2.8));
    c.P.gaze.lerp(c.look('camera'),c.env4(2.58,3.24,4.3,5.16));
    c.P.headFollow=0.92;
    c.P.lean.y-=0.36*turn;
    c.P.lean.x-=0.12*turn;
    c.P.shL.x+=0.15*shrug;
    c.P.shR.x+=0.13*shrug;
    c.P.L.pos.y+=0.046*shrug;
    c.P.R.pos.y+=0.018*turn;
  },'both'),
  ...['perk_look','perk_look_past','perk_cold_look'].map((id,i)=>{
    const hold=[3,7,8][i];
    return response(id,['对视三秒','越过镜头看身后','冷眼盯住八秒'][i],hold+1.1,c=>{
      const k=c.env4(0,0.46,hold+0.46,hold+1.1);
      const target=c.look('camera').clone();
      if (i===1) target.add(new V3(0.73,0.12,0.45));
      c.P.gaze.lerp(target,k);
      c.P.headFollow=0.91;
      c.P.lean.x+=0.075*c.env4(0.28,0.9,hold+0.28,hold+1.04);
      if (i) c.P.blink=k<0.82;
      else c.P.expr.happy=0.25*c.env4(1.41,1.9,2.9,3.55);
      c.perf.writePause=true;
    },'none');
  }),
  penResponse('act3_double_throw_pen','分身停叩，抽出黄笔向镜头掷出',3.65,'throw'),
  penResponse('act1_pen_unreturned_reclaim','黑幕后攥笔盯住玩家，再将笔插回筒里',6.55,'reclaim'),
  penResponse('twisted_pen_tap_return','抽出旧笔敲两下桌面，再插回去',5,'tap'),
  response('twisted_dead_stare','停笔抬眼，无声拒绝',6.4,c=>{
    c.perf.writePause=true;
    const w=c.env4(0.1,0.52,5.58,6.36);
    c.P.gaze.lerp(c.look('camera'),w);
    c.P.headFollow=0.94;
    c.P.still=w;
    c.P.blink=w<0.95;
    c.P.R.pos.y+=0.014*w;
  },'none'),
  ...['twisted_perfunctory','twisted_mock'].map((id,i)=>response(id,i?'慢半拍学你招手':'抬手到一半就停下',i?4.6:3.5,c=>{
    const w=c.env4(0.42,1.12,c.dur-0.95,c.dur-0.12);
    const wave=i*(c.env4(1.25,1.68,1.78,2.18)-c.env4(2.36,2.81,2.94,3.36));
    c.P.gaze.lerp(c.look('camera'),c.env4(0,0.34,c.dur-0.58,c.dur));
    c.P.head.z+=0.09*wave;
    c.P.lean.z-=0.035*w;
    const h=c.P.L;
    h.pos.lerp(new V3(0.2+0.055*wave,1.15+0.14*i,0.245),w);
    h.d1.lerp(new V3(0.42*wave,1,0),w).normalize();
    h.d2.lerp(new V3(0,0,1),w).normalize();
    h.grip='relaxed';h.grip2='wave';h.gmix=w*(i?1:0.32);
  })),
];
