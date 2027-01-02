import {platformStare} from '../../motions/platform_stare.js';

// 整个平台只用一份自习室预览，原房的空椅舞台独立运行。
// 切走前恢复该预览先前的表情、眼睛、坐姿和笔的位置。
export function stageStare({rig,perf,scene,camera,renderer,cfg}){
  const colors=new Map();
  rig.vrm.scene.traverse(o=>{
    if(!o.isMesh)return;
    for(const m of Array.isArray(o.material)?o.material:[o.material]){
      const white=m.name.startsWith('EyeWhite');
      if(!white && m.name.startsWith('Eye'))continue;
      for(const name of ['litFactor','shadeColorFactor']){
        const color=m.uniforms?.[name]?.value;
        if(color)colors.set(color,{lit:color.clone(),gain:white?2.6:.39});
      }
    }
  });
  let hold,lastNear,lastBow;
  return {
    restore(){
      if(!hold)return;
      hold.leave();
      hold=lastNear=lastBow=null;
      for(const [color,{lit}] of colors)color.copy(lit);
      rig.snapAll(perf.P);
      rig.resetPhysics();
    },
    draw(dt,gaze){
      if(!hold){
        for(const [color,{lit,gain}] of colors)color.copy(lit).multiplyScalar(gain);
        hold=platformStare.enter(rig,camera,cfg);
        hold.set(gaze);
        rig.snapAll(hold.pose);
        rig.resetPhysics();
      }
      hold.set(gaze);
      rig.update(hold.pose,dt);
      // 一次切台可能跨过整段靠近动作，不能把切镜距离算成发梢的速度。
      if(Math.abs(lastNear-gaze.near)>.06 || Math.abs(lastBow-gaze.bow)>.18)rig.resetPhysics();
      lastNear=gaze.near;
      lastBow=gaze.bow;
      renderer.render(scene,camera);
    }
  };
}
