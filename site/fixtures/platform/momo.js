import {Ink} from '../../stage/ink.js';
import {ensurePenHolderProp} from '../pen-holder-prop.js';

// 固定机位与正片共用烘焙房间、笔筒和笔尖落墨。
export async function setup({THREE:T,scene,rig,cfg,perf}) {
  const bg=await new T.TextureLoader().loadAsync('/img/room/room_afternoon.jpg');
  bg.colorSpace=T.SRGBColorSpace;
  scene.background=bg;
  const key=new T.DirectionalLight(0xfff1eb,.44), sun=new T.DirectionalLight(0xffac74,.88);
  key.position.set(.3,2,1.2);
  sun.position.set(-1,1,-1);
  const lamp=new T.PointLight(0xffe6c4,.1,1.05,.65);
  lamp.position.set(...cfg.lamp);
  const monitor=new T.PointLight(0xb8c4e4,.12,.86,.8);
  monitor.position.set(...cfg.monitor.pos);
  scene.add(key,sun,lamp,monitor,new T.HemisphereLight(0xc7d0e5,0x393844,.68));
  ensurePenHolderProp(rig,cfg);
  const ink = new Ink(scene,perf.writer,rig,43);
  ink.prefill();
  perf.idle(true);
  return {tick(){ink.update(perf.P.penHeld>=.999 && !rig.frozen)}};
}
