// 树皮网格和 PBR 贴图取自 Poly Haven 的 Dead Tree Trunk（CC0），来源见 CREDITS.md。
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {gunmuRoll} from '../../motions/gunmu_roll.js';

export async function rollingLog(T,scene,shade){
  const {scene:log}=await new GLTFLoader().loadAsync(new URL('./gunmu-log.glb',import.meta.url).href);
  // 木芯接受地板漫反射，和背光树皮保留明度差，避免端面读成黑洞。
  log.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material;
    if(m.name==='Cut'){
      m.emissiveMap=m.map;
      m.emissive.setRGB(.31,.28,.21);
    }else{
      m.color.setHex(0xffdec4);
      m.normalScale.multiplyScalar(1.45);
    }
  });
  const axle=new T.Group();
  axle.add(log);
  axle.name='gunmu-log';
  const iron=new T.MeshStandardMaterial({color:0x483b32,metalness:.44,roughness:.58});
  const steel=new T.MeshStandardMaterial({color:0x97816b,metalness:.48,roughness:.49});
  const strip=new T.CylinderGeometry(.174,.174,.055,56,1,true);
  const rim=new T.TorusGeometry(.173,.004,6,56);
  const stud=new T.CylinderGeometry(.003,.021,gunmuRoll.radius-.17,5);
  const boss=new T.CylinderGeometry(.025,.028,.009,10);
  for(const x of [-.294,.294]){
    const band=new T.Mesh(strip,iron);
    band.rotation.z=Math.PI/2;
    band.position.x=x;
    log.add(band);
    for(const side of [-1,1]){
      const lip=new T.Mesh(rim,steel);
      lip.position.x=x+side*.026;
      lip.rotation.y=Math.PI/2;
      log.add(lip);
    }
    for(let i=0;i<gunmuRoll.teeth;i++){
      const pin=new T.Group();
      pin.position.x=x;
      pin.rotation.x=i*2*Math.PI/gunmuRoll.teeth;
      const head=new T.Mesh(stud,steel), collar=new T.Mesh(boss,iron);
      head.position.y=(gunmuRoll.radius+.17)/2;
      collar.position.y=.175;
      pin.add(head,collar);
      log.add(pin);
    }
  }
  log.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});
  // 轴架只跟随地面转向，局部阴影不会跟着树干翻面。
  const shadow=new T.Mesh(new T.PlaneGeometry(1.25,.54),new T.MeshBasicMaterial({
    map:shade,transparent:true,opacity:.82,depthWrite:false,
  }));
  shadow.rotation.x=-Math.PI/2;
  shadow.position.y=.001;
  axle.add(shadow);
  axle.visible=false;
  scene.add(axle);
  return function update(time){
    const p=gunmuRoll.sample(time);
    const dirty=axle.visible || !!p;
    axle.visible=!!p;
    if(p){
      axle.position.set(p.x,0,p.z);
      axle.rotation.y=p.yaw;
      log.position.y=p.y;
      log.rotation.x=p.spin;
    }
    return dirty;
  };
}
