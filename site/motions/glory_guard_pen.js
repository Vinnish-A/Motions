// IF: her writing hand freezes. She tries to close the other hand on the old
// yellow pen. That prop remains upright and untouched until the later desk bump.
import {Vector3} from 'three';
import {ensurePenHolderProp, PEN_L} from '../fixtures/pen-holder-prop.js';

const expression=['Fcl_BRW_Sorrow','Fcl_MTH_Joy','Fcl_EYE_Joy'];

export default {
  name:'glory_guard_pen',
  zh:'苏醒时护住笔筒，抓空后看了看手，朝镜头苦笑',
  group:'story',layer:'body',hands:'L',pen:'any',interruptible:false,
  dur:()=>4.32,
  init(c) {
    const prop=ensurePenHolderProp(c.rig,c.cfg);
    const {pos,quat}=prop.slotInsideTransform(0);
    c.inst.params.cap=pos.add(new Vector3(0,PEN_L*.43,0).applyQuaternion(quat));
    c.inst.params.start=c.rig.effectorWorld('L','pinch');
  },
  run(c) {
    const {P,rig,perf}=c;
    const {cap,start}=c.inst.params;
    const {L}=P;
    perf.writePause=true;
    perf.writeActive=false;
    // She notices the person at the monitor before turning for the pen.
    const notice=c.env4(0,.18,.38,.62);
    const reach=c.w(.32,.86);
    const grasp=c.env4(1.01,1.25,1.62,2.02);
    const lift=c.w(1.32,1.985);
    const check=c.env4(1.31,1.82,2.73,3.68);
    const returnHand=c.w(2.86,4.14);
    const lookBack=c.w(2.34,2.67);
    const smile=c.env4(2.60,2.94,3.72,4.28);
    const lean=c.env4(.24,.8,1.32,2.04);
    const retreat=c.env4(1.46,2.11,3.05,4.29);

    const raised=c.nbPt(.135,-.09,.335);
    L.pos.copy(start).lerp(cap,reach).lerp(raised,lift).lerp(start,returnHand);
    L.pos.y+=.099*Math.sin(Math.PI*reach)+.032*Math.sin(Math.PI*lift);
    L.eff='pinch';
    L.straight=true;
    L.a1='f'; L.a2='p';
    L.d1.set(-.35,-.10,1).lerp(new Vector3(.21,-.26,.96),reach*(1-lift))
        .lerp(new Vector3(-.15,.56,.81),check).normalize();
    L.d2.set(-.18,-1,-.08).lerp(new Vector3(-.92,-.38,.07),reach*(1-lift))
        .lerp(new Vector3(-.82,.4,-.38),check).normalize();
    L.pole.set(.59,-.74,-.36);
    L.grip='relaxed';
    L.grip2='pinch';
    L.gmix=grasp;
    L.fingers=[0,0,.09*grasp,.19*grasp,.23*grasp];
    L.hl=.012;
    P.hl.finger=.048;
    P.hl.body=.086;
    P.hl.head=.070;
    P.hl.gazeHead=.054;
    P.hip.x=.049*lean;
    P.hip.z=.029*lean;
    P.lean.set(.15+.20*lean-.082*retreat,.18*lean,-.067*lean);
    P.shL.y=.15*lean;
    P.head.set(-.085*notice+.09*grasp,.07*lean,-.11*smile);
    P.gaze.lerp(c.look('camera'),notice).lerp(cap,c.w(.31,.57))
        .lerp(raised,c.w(1.33,1.75)).lerp(c.look('camera'),lookBack);
    P.headFollow=.72;
    P.blink=false;
    P.eyesWide=notice>.5||grasp>.72;
    P.lid=.07+.18*smile;
    P.mouth=.078*notice+.065*lift*(1-lookBack);
    P.expr.surprised=.21*notice;
    P.still=.72;
    rig.setMorph('Fcl_BRW_Sorrow',.70*smile);
    rig._clipDetachedSmileL=.48*smile;
    rig._clipDetachedSmileR=.11*smile;
    rig.setMorph('Fcl_MTH_Joy',.23*smile);
    rig.setMorph('Fcl_EYE_Joy',.12*smile);
    c.emit(.86,'motionCue',{phase:'shield'});
    c.emit(1.57,'motionCue',{phase:'miss'});
    c.emit(2.70,'motionCue',{phase:'wry_smile'});
  },
  end(c) {
    for (const name of expression) c.rig.setMorph(name,0);
    c.rig._clipDetachedSmileL=c.rig._clipDetachedSmileR=0;
    c.P.eyesWide=false;
  },
};
