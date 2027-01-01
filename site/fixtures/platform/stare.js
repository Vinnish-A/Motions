import {Vector3} from 'three';
import {platformStare} from '../../motions/platform_stare.js';

// 每间房留在同一个动作采样点。镜头从原来的机位沿真实光轴逼近眼睛。
const cameras={
  kitchen:[[0,1.593,1.372,1.322,31],[-.24,1.66,1.08,1.33,38],[.35,1.61,1.1,1.325,36]],
  game:[[.076,1.45,.79,1.444,31],[-.134,1.46,.734,1.454,33],[.19,1.53,.84,1.416,31]],
  asmr:[[0,1.39,1.04,1.357,32],[0,1.245,.904,1.364,36]],
  study:[[-.202,1.691,1.388,1.267,32]],
  sing:[[.205,1.49,1.023,1.391,31]],
  gunmu:[[.14,1.23,2.545,.754,32]]
};
const freeze={kitchen:4.964,game:16,asmr:4.16,study:0,sing:3.2};
const hidden=['phone','phoneShadow','cup2','mug','keyboard','pen','card'];

export function stageStare({rig,perf,id,scene,camera,renderer,channel,advance}){
  const vacant=id==='gunmu';
  // 暗处的眼白留在原房间的照明下，只压暗人物受光。退出时逐个恢复。
  const colors=new Map();
  rig.vrm.scene.traverse(o=>{
    if(!o.isMesh)return;
    for(const m of Array.isArray(o.material)?o.material:[o.material]){
      if(m.name.startsWith('Eye'))continue;
      for(const name of ['litFactor','shadeColorFactor']){
        const color=m.uniforms?.[name]?.value;
        if(color)colors.set(color,color.clone());
      }
    }
  });
  let hold;
  const props=hidden.filter(name=>!(name==='keyboard'&&id==='game'||name==='pen'&&id==='study'))
    .map(name=>rig[name]).filter(Boolean);
  let visibility;
  const pose=vacant?platformStare.seat(rig):perf.P;
  if(vacant){
    const body=rig.vrm.scene;
    const hip=rig.rest.hips;
    body.position.set(-hip.x,.52-hip.y,-.035-hip.z);
    body.traverse(o=>{if(o.isMesh)o.castShadow=true;});
    body.visible=false;
    scene.add(body);
  }
  const save=camera.clone(),focus=new Vector3(),target=new Vector3();
  return {
    restore(){
      if(!hold)return;
      hold.leave();
      props.forEach((prop,i)=>prop.visible=visibility[i]);
      for(const [color,lit] of colors)color.copy(lit);
      hold=null;
      if(vacant)rig.vrm.scene.visible=false;
      channel.resume?.();
    },
    draw(dt,gaze,shot){
      const [x,y,z,h,fov]=cameras[id][shot];
      save.copy(camera,false);
      camera.position.set(x,y,z);
      camera.aspect=16/9;
      camera.fov=fov;
      if(!hold){
        visibility=props.map(prop=>prop.visible);
        for(const [color,lit] of colors)color.copy(lit).multiplyScalar(vacant?.13:.54);
        hold=platformStare.enter(rig,id,camera);
        hold.set(gaze);
        if(vacant)rig.vrm.scene.visible=true;
        else advance(freeze[id],1/30,0);
        rig.snapAll(pose);
        rig.resetPhysics();
        for(let i=0;i<6;i++)rig.update(pose,1/60,{bodyDt:0});
      }
      hold.set(gaze);
      const eyes=rig.eyeWorld('left',focus).lerp(rig.eyeWorld('right'),.5);
      target.set(0,h,0).lerp(eyes,gaze.near);
      const distance=camera.position.distanceTo(eyes);
      camera.position.lerp(eyes,gaze.near*(1-.407/distance));
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      rig.update(pose,dt,{bodyDt:0});
      if(vacant)channel.render(0,dt,0,true);
      else {
        for(const prop of props)prop.visible=false;
        if(channel.renderStare)channel.renderStare();
        else if(channel.render)channel.render(freeze[id]);
        else renderer.render(scene,camera);
      }
      camera.copy(save,false);
    }
  };
}
