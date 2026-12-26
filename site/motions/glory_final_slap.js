// IF: seated in the real room. The live actor recoils; sound, flash and
// separation of the wraith are driven by the host at the impact cue.
import {ease} from '../stage/rig.js';

export default {
  name:'glory_final_slap',
  zh:'真门前看向持笔者，挨掌偏头，肩膀跟着倒向一侧',
  group:'story',layer:'body',hands:'none',pen:'any',interruptible:false,
  dur:()=>1.44,
  run(c) {
    const {P,rig,perf}=c;
    perf.writeActive=false;
    perf.writePause=true;
    const recoil=c.w(.28,.40,ease.out)-.32*c.w(.46,.85);
    const shoulder=c.w(.302,.526,ease.out)-.24*c.w(.57,.96);
    const sink=c.w(.50,1.28);
    const blink=c.env4(.25,.307,.62,1.11);
    const startle=c.env4(0,.17,.25,.34);
    P.still=.95;
    P.blink=false;
    P.eyesWide=startle>.5;
    P.mouth=.11*startle+.058*blink;
    P.lid=.40*sink;
    P.gaze.copy(c.look('camera'));
    P.headFollow=.78*(1-recoil);
    P.hl.gazeHead=.028;
    P.hl.head=c.t<.52 ? .018 : .082;
    P.hl.body=c.t<.57 ? .043 : .108;
    P.hl.sh=.045;
    P.hip.x=-.043*shoulder;
    P.lean.set(.15-.17*shoulder+.24*sink,-.31*shoulder,.154*shoulder);
    P.head.set(-.094*startle-.098*recoil+.32*sink,-.94*recoil,.26*recoil);
    P.shL.x=.18*shoulder;
    P.shR.x=-.09*shoulder;
    rig.setMorph('Fcl_BRW_Surprised',.39*startle);
    rig.setMorph('Fcl_EYE_Close',.9*blink);
    c.emit(.28,'motionCue',{phase:'impact'});
  },
  end(c) {
    c.rig.setMorph('Fcl_BRW_Surprised',0);
    c.rig.setMorph('Fcl_EYE_Close',0);
    c.P.eyesWide=false;
  },
};
