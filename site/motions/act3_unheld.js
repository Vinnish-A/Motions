// She has left the chair occupied. First the load settles onto the right
// elbow. The second part starts from that same pose after the door decision.
import {elbowPole} from './desk_rest.js';
import {Vector3} from 'three';
import {CLIPS,handFlat,handPen,writeRun} from '../stage/actions.js';

const v=(x,y,z)=>new Vector3(x,y,z);
export const unheld={
  name:'act3_unheld',zh:'离开后，身体失去支撑',group:'story',layer:'body',
  hands:'both',pen:'any',interruptible:false,
  dur:(_,o)=>o.phase==='hold'?1.8:o.phase==='slip'?19:40,
  init(c){
    c.perf.gaze(null);
    const {rig}=c,s=rig.s;
    const from=c.inst.params.from={
      head:v(s.hp.x,s.hy.x,s.hr.x),lid:s.lid.x,
      lean:s.lean.x.clone(),hip:s.hip.x.clone(),hinge:s.hinge.x,
      shL:s.shL.x.clone(),shR:s.shR.x.clone(),
      palm:rig.effectorWorld('R','palm').clone(),
      tip:rig._penW>=.98?rig.pen.localToWorld(v(0,-rig.pen.userData.half,0)):null,
    };
    s.head.snap(from.head);
  },
  run(c){
    const {P,perf,rig,opts}=c;
    const slip=opts.phase==='slip';
    // The pelvis slides out from under the rib cage. The spine curls in
    // the opposite direction. Neither forearm is lifting the chest.
    const held=slip||opts.phase==='hold';
    // The stream skips up to .6 s on recovery. Keep the interrupted stroke
    // through that step, then let the hand go before the trunk buckles.
    const {from}=c.inst.params;
    const open=held?1:c.w(.64,1.54);
    const shoulders=held?1:.58*c.w(.8,1.85)+.42*c.w(1.95,3.6);
    const sag=held?1:.24*c.w(.96,1.92)+.56*c.w(1.91,3.21)+.2*c.w(3.6,6.9);
    const relax=held?1:.52*c.w(3.1,7)+.19*c.w(9.2,10.5)+.29*c.w(14,28);
    const nod=held?1:.16*c.w(1.6,2.65)+.58*c.w(2.69,3.97)+.26*c.w(5,8.2);
    const release=held?1:c.w(1.32,5.6);
    const drag=slip?c.w(1.1,6.85):0;
    const lose=slip?c.w(6.6,7.04):0;
    const drop=slip?c.w(6.94,7.34):0;
    const head=slip?c.w(7.09,7.57):0;
    const sink=slip?c.w(9.8,16.8):0;
    const y=c.cfg.desk.top;
    perf.writePause=true;perf.writeActive=false;
    const gripping=!held && from.tip && c.t<.86;
    perf.penInHand=!!gripping;P.penHeld=gripping?1:0;
    P.blink=false;P.still=1;P.noise=0;P.breath=0;P.mouth=0;
    P.lid=from.lid+(.48-from.lid)*open+.04*sag+.025*relax+.02*nod;
    P.hinge=from.hinge*(1-sag)-.66*sag-.14*relax+.11*drop;
    P.hip.set(.022*sag-.012*relax-.023*drop,-.053*sag-.012*relax-.035*drop-.01*sink,
      .026*sag+.012*relax-.065*drop).addScaledVector(from.hip,1-sag);
    P.lean.set(.835*sag+.136*relax+.021*drop+.068*sink,
      -.17*sag+.114*relax-.095*drop,.19*sag+.094*relax+.181*drop+.063*sink)
      .addScaledVector(from.lean,1-sag);
    P.shR.set(-.095,.31-.1*relax+.03*drop).lerp(from.shR,1-shoulders);
    P.shL.set(-.098+.021*relax,.42+.028*drop).lerp(from.shL,1-shoulders);
    P.headFollow=0;
    // Chin sinks first. Only once the torso shifts off centre does the
    // weight of the head roll it to the low shoulder.
    P.head.set(.412-.087*head,-.17+.19*head,.512+.145*head+.03*sink)
      .lerp(from.head,1-nod);
    if(!held)P.head.x+=.136*c.env4(1.1,2.18,2.54,4.15);
    // Fix the eyes relative to the skull. No target on the screen, including
    // the lens, should pull them back as the neck gives way.
    P.fixate='lock';P.eyeSoft=.026;
    P.gaze.copy(rig.headWorld(v(-.075,-.045,1)));
    Object.assign(P.hl,{head:.05,body:.063,sh:.065,hand:.075,pole:.09});
    // When an elbow bears weight the forearm rests on the desk. Guide
    // the pole towards the actual support point rather than a fixed angle.
    rig._allowWideSeatedArm=shoulders===1;
    const L=P.L,R=P.R;
    L.pos.lerp(v(.138-.033*relax-.022*drop,y+.034,.31-.069*relax-.012*drop-.009*sink),shoulders);
    L.d1.lerp(v(-.82,-.05,1),shoulders);L.d2.lerp(v(0,-1,0),shoulders);
    L.elbowSupport=shoulders;L.elbowY=y+.026;
    L.pole.lerp(elbowPole(rig,'L',rig.wristFor('L',L),L.elbowY,v(1,0,-.3)),shoulders);
    L.grip='rest';L.hl=.092;L.fingers=null;
    if(gripping){
      handPen(R,from.tip);
      return;
    }
    const slide=slip?c.w(6.51,7.49):0;
    const limp=slip?c.w(7.26,7.77):0;
    const p=v(-.119+.025*relax-.068*drag-.15*slide-.002*limp,y+.031+.007*slide+.034*Math.sin(Math.PI*slide)-.315*limp,
      .325-.079*relax-.065*drag-.288*slide+.056*limp);
    handFlat(R,slip?p:from.palm.clone().lerp(p,release),'R',-1.1+.65*slide);
    R.pos.y=p.y;
    R.grip='rest';R.hl=.044;R.fingers=null;
    R.elbowY=y+.028;R.elbowSupport=shoulders*(1-lose);
    R.pole.lerp(elbowPole(rig,'R',rig.wristFor('R',R),R.elbowY,v(-1,0,-.26)),shoulders).lerp(v(-.49,-.90,-.80),lose);
    R.d1.lerp(v(.18,-1,.1),limp);
    R.d2.lerp(v(1,0,0),limp);
    R.grip2='loose';R.gmix=limp;
    if(slip){
      c.emit(7.12,'motionCue',{phase:'seat_slip'});
      c.emit(7.12,'foley',{sfx:'chair',opts:{gain:-4,rate:.91}});
    }
  },
  end(c){
    if(c.completed && c.opts.holdEnd)c.rig.freeze();
  },
};

// The hand has already begun to work before the neck takes its weight.
// Capture the actual posture so a return mid-slip does not reset the head.
export function retainPosture(c,body,head,arm){
  const {P,rig}=c,s=rig.s;
  const from=c.saved('unheldPose',()=>({
    hinge:s.hinge.x,shL:s.shL.x.clone(),shR:s.shR.x.clone(),
    hip:s.hip.x.clone(),lean:s.lean.x.clone(),head:v(s.hp.x,s.hy.x,s.hr.x),
    lid:s.lid.x,gaze:rig.headWorld(v(-.075,-.045,1)),palm:rig.effectorWorld('R','palm').clone(),
  }));
  P.hinge=from.hinge*body;
  P.shL.lerp(from.shL,body);P.shR.lerp(from.shR,body);
  P.hip.lerp(from.hip,body);P.lean.lerp(from.lean,body);
  P.head.lerp(from.head,head);P.headFollow*=1-head;
  P.lid+=(from.lid-P.lid)*head;
  P.gaze.lerp(from.gaze,head);
  if(head>.01){P.blink=false;P.fixate='lock';P.eyeSoft=.026+.12*(1-head);}
  if(arm>0){
    const R=P.R;
    const target=R.pos.clone().lerp(from.palm,arm);
    const behind=from.palm.z<.045;
    if(behind){
      const out=c.w(0,.28),up=c.w(.04,.5),reach=c.w(.33,.91);
      target.x=from.palm.x+(-.386-from.palm.x)*out+(R.pos.x+.386)*reach;
      target.z=from.palm.z+(-.083-from.palm.z)*out+(R.pos.z+.083)*c.w(.32,.89);
      target.y=from.palm.y+(1.11-from.palm.y)*up+(R.pos.y-1.11)*c.w(.53,.91);
    }else target.y+=.036*Math.sin(arm*Math.PI);
    handFlat(R,target,'R',-.38);
    R.grip='rest';R.hl=behind?.024:.05;
    if(behind){
      rig._allowWideSeatedArm=true;
      const trail=1-c.w(.035,.48);
      const forearm=rig.nb('rightHand').getWorldPosition(v()).sub(rig.nb('rightLowerArm').getWorldPosition(v())).normalize();
      R.d1.lerp(forearm,c.env4(.23,.50,.79,.91));
      R.d1.lerp(v(.18,-1,.1),trail);
      R.d2.lerp(v(1,0,0),trail);
    }
    R.pole.set(-.84,-.36,-.46);
    if(behind)R.pole.lerp(v(-.49,-.90,-.80),1-c.w(.32,.87));
    R.elbowSupport=behind?c.env4(.48,.68,.78,.92):c.env4(0,.35,.54,.92);R.elbowY=c.cfg.desk.top+.035;
  }
}

export const returnWriting={
  name:'act3_resume_writing',zh:'接管身体，先落笔再扶正头',group:'story',layer:'body',
  hands:'both',pen:'free',interruptible:false,dur:()=>4.2,
  run(c){
    const {P,perf}=c;
    if(c.t<.93)P.penHeld=0;
    else if(c.t<1.6)CLIPS.pen_take.run(c);
    else{
      perf.penInHand=true;P.penHeld=1;
      writeRun(c,.45);
    }
    retainPosture(c,1-c.w(0,1.22),1-c.w(2.24,3.85),1-c.w(.12,.91));
    P.noise=P.breath=c.w(.85,2.35);
    P.hl.head=.085;P.hl.body=.13;
  },
  end(c){if(c.t<1.6)CLIPS.pen_take.end(c);},
};
