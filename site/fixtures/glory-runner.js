import * as T from 'three';
import {loadActor} from './glory/actor-rig.js';
import {runnerMotion} from '../motions/glory-runner.js';

// The held prop remains part of the actor until the host confirms transfer.
export async function createGloryRunner() {
  const rig = await loadActor('runner',1.76);
  const pen = new T.Group();
  pen.name = 'old-ballpoint';
  const gold = new T.MeshStandardMaterial({
    color:0xfbd471, emissive:0xffb22d, emissiveIntensity:2.2, roughness:.36
  });
  const metal = new T.MeshStandardMaterial({color:0x827468, metalness:.42, roughness:.37});
  const blue = new T.MeshStandardMaterial({color:0x364155, roughness:.52});
  function piece(material,top,bottom,length,y) {
    const part=new T.Mesh(new T.CylinderGeometry(top,bottom,length,12),material);
    part.position.y=y;
    pen.add(part);
    return part;
  }
  piece(gold,.005,.005,.118,0);
  piece(blue,.0057,.0057,.021,-.047);
  piece(metal,.005,.001,.013,-.065);
  piece(blue,.0054,.0054,.011,.064);
  piece(metal,.003,.003,.005,.072);
  piece(metal,.0012,.001,.026,.047).position.x=.0065;
  const light=new T.PointLight(0xffbe51,.11,.38,1.7);
  pen.add(light);
  rig.root.add(pen);
  return runnerMotion(rig,pen);
}
