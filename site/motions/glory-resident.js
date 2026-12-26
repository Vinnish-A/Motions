// 玄关的活人。只负责住户自己的姿态、束带和接触事件，不判生死，也不切换房间。
import * as T from 'three';

export const residentActions = Object.freeze({
  slap: { id:'glory_resident_slap', duration:.88, impact:.185 },
  bind: { id:'glory_resident_bind', duration:1.36 },
});
const V = T.Vector3, ease = T.MathUtils.smoothstep;
const posture = {
  // lean, pitch, yaw, roll, jaw opening
  cheese:  [.13, -.08, .08, -.055, .12],
  xiaoman: [.19, -.19, -.03, .06, .065],
  '27':    [.22, -.09, .19, -.08, .045],
  night:   [.105, .02, -.14, .015, .025],
};

// Recover the contour of the actual skinned sleeves and shirt at each turn.
// The two poses (door and chair) are measured once, with no world-coordinate
// dependency. The wrap is revealed along each tube rather than scaled in.
function ribbon(root) {
  const band = new T.Group(), poses = new Map();
  band.name = 'glory-binding';
  root.add(band);
  const material = new T.MeshStandardMaterial({roughness:.92,vertexColors:true});
  const segments=272, sides=8, radius=.009;
  function fit(y) {
    root.updateMatrixWorld(true);
    const inverse = root.matrixWorld.clone().invert();
    const vertices = [];
    root.traverse(o=>{
      if(!o.isSkinnedMesh || o.material.name!=='body') return;
      const matrix = inverse.clone().multiply(o.matrixWorld);
      for(let i=0;i<o.geometry.attributes.position.count;++i)
        vertices.push(o.getVertexPosition(i,new V()).applyMatrix4(matrix));
    });
    const group = new T.Group();
    band.add(group);
    for(let i=-1;i<=1;i++) {
      const zone=vertices.filter(v=>Math.abs(v.y-(y+i*.037-i*v.x*.092))<.054);
      const contour=[];
      // Convex hull support points include the outer cloth, not the elbow centres.
      for(let j=0;j<64;j++) {
        const a=2*Math.PI*j/64, dx=Math.sin(a), dz=-Math.cos(a);
        let edge, far=-Infinity;
        for(const v of zone) {
          const projection=v.x*dx+v.z*dz;
          if(projection>far) {edge=v;far=projection;}
        }
        if(contour.at(-1)!==edge) contour.push(edge);
      }
      if(contour.at(-1)===contour[0]) contour.pop();
      // Round convex corners by offsetting each edge end along its outer normal.
      const points=[];
      for(let j=0;j<contour.length;j++) {
        const a=contour[j], b=contour[(j+1)%contour.length];
        const offset=new V(b.z-a.z,0,a.x-b.x).normalize().multiplyScalar(radius*.75);
        for(const k of [0,.5]) {
          const v=a.clone().lerp(b,k).add(offset);
          v.y=y+i*.037-i*v.x*.092;
          points.push(v);
        }
      }
      const curve=new T.CatmullRomCurve3(points,true);
      const geo=new T.TubeGeometry(curve,segments,radius,sides,true);
      const colors=[], flax=new T.Color(0xbca37b);
      for(let j=0;j<=segments;j++) for(let k=0;k<=sides;k++) {
        const weave=.74+.26*Math.cos(2*Math.PI*(j*.375+2*k/sides));
        colors.push(flax.r*weave,flax.g*weave,flax.b*weave);
      }
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      const mesh=new T.Mesh(geo,material);
      mesh.castShadow=true;
      group.add(mesh);
    }
    return group;
  }
  return (progress,seated,y)=>{
    band.visible=progress>0;
    if(!band.visible) return;
    if(!poses.has(seated)) poses.set(seated,fit(y));
    for(const [pose,mesh] of poses) mesh.visible=pose===seated;
    poses.get(seated).children.forEach((mesh,i)=>{
      const fraction=ease(progress,i*.28,.44+i*.28);
      mesh.geometry.setDrawRange(0,Math.floor(fraction*segments)*sides*6);
    });
  };
}

export function residentMotion(id, rig) {
  const {root,at,reset,aim,rotate,reach,curl}=rig;
  const [lean,nod,yaw,tilt,jaw]=posture[id];
  const small=id==='xiaoman';
  const seatAngle={cheese:.316,'27':.265,xiaoman:.348,night:.337}[id];
  const band=ribbon(root);
  let running=null;
  function pose({seated=false,hit=0,flinch=0,bind=0,wrap=0,blink=0}={}) {
    reset(seated ? .607 : null);
    const pitch=seated ? .21 : lean+.09*flinch;
    for(const spine of ['Spine','Spine1','Spine2']) rotate(spine,pitch/3,-.09*flinch,.055*flinch);
    rotate('Neck', -pitch*.40, (seated?0:yaw*.42)-hit*.31, hit*.11);
    rotate('Head', -pitch*.60+(seated ? .10 : nod)+.19*flinch, (seated?0:yaw*.58)-hit*.78,
           (seated?0:tilt)+hit*.24);
    rotate('MJaw',seated?0:jaw*(1-.66*flinch),0,0);
    rig.blink(blink);
    const sternum=at('Spine2');
    const middle=sternum.clone().add(new V(0,-.128,.049));
    for (const [side, sign] of [['L_',1],['R_',-1]]) {
      if(seated) {
        aim(side+'Thigh',side+'Calf',new V(sign*.12,-seatAngle,1));
        aim(side+'Calf',side+'Foot',new V(sign*.03,-1,sign*.14));
        aim(side+'Foot',side+'Toe0',new V(sign*.1,-.4,1));
      }
      let upper,lower,hand;
      if(seated) {
        upper=new V(sign*.03,-1,.16);
        lower=new V(-sign*.16,-.57,1);
        hand=new V(-sign*.3,-.2,1);
      } else if (small) {
        upper=new V(sign*.44,-.49,.65);
        lower=new V(-sign*.84,1,-.49);
        hand=new V(-sign*.12,1,-.37);
      } else if (id==='cheese') {
        upper=new V(sign*.24,-1,.46);
        lower=new V(-sign*.55,sign>0 ? .88 : .41,1);
        hand=new V(-sign*.42,1,.25);
      } else if (id==='27') {
        upper=new V(sign*.04,-.91,.48);
        lower=new V(sign*.04,1,.69);
        hand=new V(sign*.13,1,.10);
      } else {
        upper=new V(sign*.16,-1,sign>0 ? .43 : .04);
        lower=new V(-sign*.28,sign>0 ? .48 : -1,sign>0?1:.35);
        hand=new V(-sign*.12,sign>0 ? .82 : -1,.41);
      }
      upper.z-=flinch*.09;
      aim(side+'UpperArm',side+'Forearm',upper);
      aim(side+'Forearm',side+'Hand',lower);
      if(bind>0) {
        const wrist=at(side+'Hand');
        const goal=middle.clone().add(new V(-sign*.026,sign*.065-.035,small ? .128 : .16));
        reach(side+'UpperArm',side+'Forearm',side+'Hand',wrist.lerp(goal,bind),new V(sign*.45,-1,.07));
        hand.lerp(new V(-sign,.18,-.09),bind);
      }
      aim(side+'Hand',side+'Finger2',hand);
      if(bind>0) curl(side,.32*bind,new V(0,0,-1));
    }
    band(wrap,seated,middle.y-.025);
    root.updateWorldMatrix(true,true);
  }

  function setPose(name) {
    if(name==='neutral'){
      cancel();
      reset();
      band(0);
      return;
    }
    if(!['door','seat','bound','boundSeat'].includes(name)) throw new RangeError('Unknown pose '+name);
    cancel();
    const bound=name.startsWith('bound');
    pose({seated:name==='seat'||name==='boundSeat',bind:+bound,wrap:+bound});
  }
  function sample(action,time) {
    if(action==='slap') {
      const t=residentActions.slap.impact;
      const hit=ease(time,t,t+.108)-.81*ease(time,t+.16,.875);
      const flinch=ease(time,t+.02,t+.18)-.68*ease(time,t+.21,.88);
      const blink=ease(time,t-.045,t+.015)-ease(time,t+.18,t+.32);
      pose({hit,flinch,blink});
    } else if(action==='bind') {
      const recoil=1-ease(time,0,.61);
      pose({hit:.19*recoil,flinch:.32*recoil,bind:ease(time,.04,.77),wrap:ease(time,.77,1.36)});
    } else throw new RangeError('Unknown resident action '+action);
  }
  function cancel() {
    if (!running) return;
    cancelAnimationFrame(running.frame);
    running.reject(new DOMException('Resident action interrupted','AbortError'));
    running=null;
  }
  function play(action,onEvent) {
    if(!Object.hasOwn(residentActions,action)) throw new RangeError('Unknown resident action '+action);
    const {id,duration,impact}=residentActions[action];
    cancel();
    return new Promise((resolve,reject)=>{
      const job=running={reject};
      let previous,time=0,contact=false;
      function frame(now) {
        if (job!==running) return;
        try {
          // Never skip from the anticipation to the recovery in one render.
          const dt=previous===undefined ? 0 : Math.min(.085,(now-previous)/1000);
          previous=now;
          time=Math.min(time+dt,duration);
          const beat=impact!==undefined&&!contact&&time>=impact;
          if(beat) { contact=true; time=impact; }
          sample(action,time);
          const done=time===duration;
          if(done) running=null;
          onEvent?.({id,action,phase:beat?'impact':done?'done':time?'frame':'start',time});
          if(done) resolve();
          else if(job===running) job.frame=requestAnimationFrame(frame);
        } catch(error) {
          running=null;
          reject(error);
        }
      }
      job.frame=requestAnimationFrame(frame);
    });
  }
  setPose('door');
  return {root,setPose,play,sample,dispose(){cancel();rig.dispose();}};
}
