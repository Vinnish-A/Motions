import {windowView} from './weather.js';
import {Ink} from '../../stage/ink.js';
import {ensurePenHolderProp} from '../pen-holder-prop.js';

// 固定机位与正片共用烘焙房间、笔筒和笔尖落墨。
export async function setup({THREE:T,scene,rig,cfg,perf}) {
  const loader=new T.TextureLoader();
  const plates=await Promise.all(['afternoon','twilight','night'].map(async name=>{
    const plate=await loader.loadAsync('/img/room/room_'+name+'.jpg');
    plate.colorSpace=T.SRGBColorSpace;
    return plate;
  }));
  const background=windowView(T,...plates);
  background.vertexShader='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,1.,1.);}';
  background.depthWrite=false;
  const wall=new T.Mesh(new T.PlaneGeometry(2,2),background);
  wall.frustumCulled=false;
  wall.renderOrder=-100;
  scene.add(wall);
  const key=new T.DirectionalLight(0xfff1eb,.44), sun=new T.DirectionalLight(0xffac74,.88);
  key.position.set(.3,2,1.2);
  sun.position.set(-1,1,-1);
  const lamp=new T.PointLight(0xffe6c4,.1,1.05,.65);
  lamp.position.set(...cfg.lamp);
  const monitor=new T.PointLight(0xb8c4e4,.12,.86,.8);
  monitor.position.set(...cfg.monitor.pos);
  const sky=new T.HemisphereLight(0xc7d0e5,0x393844,.68);
  scene.add(key,sun,lamp,monitor,sky);
  ensurePenHolderProp(rig,cfg);
  const ink = new Ink(scene,perf.writer,rig,43);
  ink.prefill();
  perf.idle(true);
  return {weather({dark}){
    background.uniforms.dark.value=dark;
    sun.intensity=.88*(1-dark);
    sky.intensity=.68-.50*dark;
    key.intensity=.44-.08*dark;
    monitor.intensity=.12+.11*dark;
    lamp.intensity=.10+.05*dark;
  },tick(){ink.update(perf.P.penHeld>=.999 && !rig.frozen)}};
}
