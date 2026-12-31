// The foreground camera draws the same nib and cap across the live frame edge.
// Units are stage metres. Its projected length is measured in CSS pixels by the host.
import * as T from 'three';
import {PEN_L,HOLDER_H} from '../fixtures/pen-holder-prop.js';
import {chaseGrip} from './pen_grip.js';

export function atEdge(prop) {
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,3);
  camera.position.z=1;
  const scene=new T.Scene(), group=new T.Group();
  const key=new T.DirectionalLight(0xffe5c9,2.1);
  key.position.set(1,1.7,.9);
  scene.add(key,new T.HemisphereLight(0xf9efff,0x726370,1.35),group);
  const hand=chaseGrip(prop.rig);
  const pen=prop.pens[0].mesh.clone();
  pen.visible=true;pen.position.set(0,0,0);
  pen.rotation.set(0,0,Math.PI/2);
  group.add(pen,hand.root);
  const canvas=renderer.domElement;
  function draw({x,y,length,angle,reach=0,grip=0,load=0,adjust=0}){
    const size=Math.ceil(length*3);
    if(canvas.clientWidth!==size)renderer.setSize(size,size);
    canvas.style.transform='translate3d('+(x-size/2)+'px,'+(y-size/2)+'px,0)';
    const edge=size*PEN_L/length/2;
    Object.assign(camera,{left:-edge,right:edge,top:edge,bottom:-edge});
    camera.updateProjectionMatrix();
    group.rotation.z=-angle;
    hand.root.visible=reach>0;
    hand.root.position.set(.009+.024*(1-reach),-.106*(1-reach),.009*(1-grip));
    hand.root.rotation.set(.12*(1-grip)-.11*load,-.26*(1-grip),.16*(1-grip));
    hand.close(grip,load,adjust);
    renderer.render(scene,camera);
  }
  return {canvas,draw,dispose(){
    canvas.remove();
    hand.dispose();
    // The geometry and materials on the pen belong to PenHolderProp.
    renderer.dispose();
    renderer.forceContextLoss();
  }};
}
const smooth=T.MathUtils.smoothstep, mix=T.MathUtils.lerp;
const beat=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d));

// Use the real holder and its depth buffer until the tip clears the rim.
// Upward travel leaves a few millimetres of slack after each pull.
export function liftInSlot(prop,tries,pull,side){
  const lift=[0,.008,.022][tries]+[.022,.037,.051][tries]*pull;
  prop.placePenInSlot(0,lift);
  const mesh=prop.pens[0].mesh;
  mesh.rotateZ((.064-.077*side)*pull+.023*tries);
  mesh.updateMatrixWorld(true);
  return lift;
}

export const CLEAR=.32, CONTACT=1.17;
export function drawOut(prop,from,t){
  const f=smooth(t,0,CLEAR);
  const hero=prop.pens[0];
  const end=prop.slotInsideTransform(0,HOLDER_H+.012);
  hero.mesh.position.lerpVectors(from.pos,end.pos,f);
  hero.mesh.quaternion.slerpQuaternions(from.quat,end.quat,f);
  hero.mesh.updateMatrixWorld(true);
  hero.inHolder=t<CLEAR;
}

export function interceptPose(start,bottom,t,lock){
  const lift=smooth(t,CLEAR,.97);
  const reach=smooth(t,.73,CONTACT);
  const grip=smooth(t,1.03,1.63);
  const first=beat(t,1.38,1.67,1.73,2.19);
  const second=beat(t,2.17,2.45,2.58,2.88);
  const adjust=beat(t,1.75,1.98,2.03,2.29);
  const pull=smooth(t,2.87,lock?3.22:3.36);
  const load=.62*first+second;
  const length=start.length*(1+.22*lift);
  return {
    length,reach,grip,load,adjust,
    x:start.x+length*(-1.14*lift+.026*first-.054*second+.016*adjust),
    y:mix(start.y,bottom-length*.47,lift)-.16*length*Math.sin(lift*Math.PI)+
      length*(.08*first-.054*adjust+.095*second+(lock?.015:1.03)*pull),
    angle:mix(start.angle,.23,lift)-.13*first+.075*adjust-.09*second+.18*pull,
    done:t>=(lock?3.22:3.36)
  };
}

// All positions refer to the cap, not the middle of the pen. The first
// two feints swerve away from the pointer. The last one waits within reach.
export function teasePose(t,i,aim){
  const pause=[2.35,2.7,3.28][i];
  const peek=smooth(t,0,.53), hide=smooth(t,pause,pause+.33);
  const side=[1,-1,1][i], swing=Math.sin(Math.PI*2*(t-.42)/1.03);
  const ask=beat(t,.61,1.54,1.86,2.26);
  const track=i===2?smooth(t,.28,1.35):ask;
  // The pen stays in the stream. Beside the chat, glance towards the
  // nearest corner once, then play across the bottom instead of pinning X.
  const x=mix([.64,.34,.57][i],aim.x,track);
  const flick=(.019+.013*i)*swing*(1-.86*track)*peek;
  const up=mix([.23,.32,.33][i],aim.y,track)+.026*side*swing;
  return {
    x:x+side*flick,lift:up*peek*(1-hide),
    angle:1.52+side*(.36*swing*(1-.83*track)-.17),
    done:t>=pause+.33,retreat:t>pause
  };
}

export function caughtPose(start,bottom,t){
  const push=beat(t,.03,.42,.63,1.08),grip=smooth(t,.31,.98);
  const length=start.length;
  return {...start,
    x:start.x-length*.22*push,
    y:mix(start.y,bottom-.32*length,smooth(t,0,.82))-.12*length*push,
    angle:mix(start.angle,.77,smooth(t,0,.85))+.13*push,
    reach:smooth(t,.13,.72),grip,load:grip,done:t>=1.14};
}
