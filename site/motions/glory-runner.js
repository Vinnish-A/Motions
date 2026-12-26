// The chase moves the root in metres. Drive the stride by travelled distance;
// no animation clock runs while the host has paused the scene.
import * as T from 'three';
export const runnerId='glory_pen_runner';
const V=T.Vector3, TAU=2*Math.PI;
const {smoothstep:ease, lerp:mix}=T.MathUtils;

export function runnerMotion(rig,pen) {
  const {root,at,reset,aim,rotate,reach,curl,twist}=rig;
  const hipsY=at('Bip01').y;
  // The toe axis in motion is flatter than the bind pose; the shoe sole
  // sits 14.7 mm below its previous support plane after that rotation.
  const ankleY=at('R_Foot').y+.0147;
  const lateral=at('L_Foot').x;
  const restZ=at('R_Foot').z;
  let phase=0,last=0;
  // speed in metres/second, offering=0 for chase and 1 for full extension.
  function update(time, speed, offering=0, interaction={}) {
    const offer=ease(offering,0,1);
    const move=ease(speed,0,.58)*(1-offer);
    const run=ease(speed,1.42,3.55);
    const step=mix(1.32,2.12,run);
    const dt=Math.max(0,time-last);
    last=time;
    phase=(phase+dt*speed/step)%1;
    const arm=Math.cos(TAU*phase)*move;
    const bob=Math.cos(TAU*2*phase);
    const height=hipsY-.016-move*(.038+.046*run+.027*bob)+.003*Math.sin(3.4*time);
    reset(height);
    const lean=mix(.032,mix(.09,.32,run),move);
    const turn=.21*arm+.195*offer;
    for(const spine of ['Spine','Spine1','Spine2']) rotate(spine,lean/3,turn/3,-.025*arm);
    rotate('Neck',-lean*.25,-turn*.33,0);
    rotate('Head',-lean*.58+.11*offer,-turn*.55,.012*Math.sin(4*time));
    rotate('MJaw',.01+.067*run*move,0,0);
    const look=interaction.look??0;
    rotate('Spine2',0,look*.44,0);
    rotate('Neck',0,look*.35,0);
    rotate('Head',-.06*Math.abs(look),look*.82,0);
    const reachWeight=interaction.weight??0;
    if(reachWeight)rotate('Spine2',reachWeight*.11,0,0);
    for (const [side,sign] of [['R_',-1],['L_',1]]) {
      // Keep the foot on the floor during stance. In flight the heel folds
      // under the hip first, then the shin comes forward to land.
      const t=(phase+(sign>0 ? .5 : 0))%1;
      const stance=mix(.52,.34,run);
      const extent=step*stance*.5;
      const swing=Math.max(0,(t-stance)/(1-stance));
      const rising=Math.sin(Math.PI*swing);
      const z=t<stance ? extent-step*t :
        -extent+2*extent*ease(swing,.21,1)-Math.sin(swing*TAU)*run*.105;
      const lift=move*rising*(.105+run*(.168+.135*Math.cos(swing*Math.PI)));
      const foot=new V(sign*lateral,ankleY+lift,restZ+move*z);
      reach(side+'Thigh',side+'Calf',side+'Foot',foot,new V(sign*.12,0,1));
      aim(side+'Foot',side+'Toe0',new V(sign*.11,-.385-rising*move*(.64+.84*run),1));

      const swingArm=arm*sign;
      const give=sign<0?offer:0;
      const upper=new V(sign*.26,-.95,.012+swingArm*mix(.56,.96,run));
      const lower=new V(-sign*.14,mix(-.58,.12+.69*swingArm,move),.46+.52*move);
      aim(side+'UpperArm',side+'Forearm',upper.lerp(new V(.16,-.44,1),give));
      aim(side+'Forearm',side+'Hand',lower.lerp(new V(.19,.28,1),give));
      // His right hand still holds the pen. Reach for the actual hinge or
      // button with the free hand, using the fingertip rather than the wrist.
      if(sign>0&&reachWeight>0){
        const target=root.worldToLocal(interaction.target.clone());
        const hand=at('L_Hand');
        const length=hand.distanceTo(at('L_Finger12'))+.015;
        const direction=new V(.05,-.06,1).normalize();
        const destination=target.addScaledVector(direction,-length);
        reach('L_UpperArm','L_Forearm','L_Hand',hand.lerp(destination,reachWeight),new V(.46,-1,0));
        aim('L_Hand','L_Finger12',lower.lerp(direction,reachWeight));
        // Leave the index extended. Adjacent fingertips must clear the panel.
        const palm=at('L_Finger2').sub(at('L_Hand')).cross(at('L_Finger1').sub(at('L_Finger4'))).normalize();
        curl('L_',.88*reachWeight,palm,2);
        continue;
      }
      const wrist=lower.clone().normalize();
      aim(side+'Hand',side+'Finger2',wrist);
      // Roll the arm towards palm-up as he offers the pen. Spread the twist
      // between forearm and wrist so the sleeve follows the hand.
      const outward=at(side+'Finger2').sub(at(side+'Hand')).normalize();
      const index=at(side+'Finger1').sub(at(side+'Finger4')).normalize();
      const signPalm=outward.clone().cross(index).x*-sign>0?1:-1;
      const palm=outward.clone().cross(index).normalize().multiplyScalar(signPalm);
      const desired=new V(-sign*(1-give*.8),.9*give,-.12);
      desired.addScaledVector(outward,-desired.dot(outward)).normalize();
      const roll=Math.atan2(palm.clone().cross(desired).dot(outward),palm.dot(desired));
      twist(side+'Forearm',outward,roll*.74);
      twist(side+'Hand',outward,roll*.26);
      curl(side,sign<0?mix(1.04,.44,give):.50,desired);
    }
    // Cross the palm from index finger to little finger. The two endpoints
    // remain in actor-local coordinates even as the root turns or climbs.
    const across=at('R_Finger1').sub(at('R_Finger4')).normalize();
    pen.position.copy(at('R_Finger11')).lerp(at('R_Finger41'),.5)
      .lerp(at('R_Hand'),mix(.19,.06,offer))
      .addScaledVector(across,.022);
    pen.quaternion.setFromUnitVectors(new V(0,1,0),across);
    root.updateWorldMatrix(true,true);
  }
  function handover(k,target){
    const t=ease(k,0,1);
    pen.position.lerp(root.worldToLocal(target.clone()),t);
    pen.position.y+=.08*Math.sin(Math.PI*t);
    pen.quaternion.slerp(new T.Quaternion(),t);
    pen.visible=t<1;
  }
  update(0,0,0);
  return {root,pen,update,handover,dispose:rig.dispose};
}
