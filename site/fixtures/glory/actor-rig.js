// Local poses use +Z forward, +Y up, and the floor at y=0. Preserve those axes
// even when the parent has already turned the actor towards a door or desk.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {dress} from './wardrobe.js';

const V = T.Vector3, Q = T.Quaternion;
const position = bone => bone.getWorldPosition(new V());

export async function loadActor(id, height) {
  const url = new URL('../../models/glory/' + id + '.glb', import.meta.url);
  const {scene: model} = await new GLTFLoader().loadAsync(url.href);
  const root = new T.Group();
  root.name = 'glory-' + id;
  root.add(model);
  const joints = {};
  const rest = [];
  model.traverse(o => {
    if (o.isBone || o.name === 'Bip01') {
      joints[o.name.replace(/^Bip01_/, '')] = o;
      rest.push([o, o.quaternion.clone(), o.position.clone()]);
    }
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    if (o.material.name === 'opacity') {
      // Rocketbox hair cards have partial coverage and overlap along the scalp.
      o.material.alphaTest = .04;
      o.material.depthWrite = false;
      o.castShadow = false;
    }
  });
  const B = name => joints[name];
  const hips = B('Bip01');
  root.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(model, true);
  const scale = height / (bounds.max.y - bounds.min.y);
  model.scale.setScalar(scale);
  model.position.y = -bounds.min.y * scale;
  const orientation = new Q();
  function reset(seatY) {
    for (const [bone, q, p] of rest) {
      bone.quaternion.copy(q);
      bone.position.copy(p);
    }
    if (seatY != null) hips.position.y = (seatY - model.position.y) / scale;
    root.updateWorldMatrix(true, true);
    root.getWorldQuaternion(orientation);
  }
  reset();
  const lids=[];
  for(const side of ['L','R']) for(const upper of [true,false]) {
    const bone=B(side+'EyeBlink'+(upper?'Top':'Bottom'));
    const offset=new V(0, upper?-.014:.009, .003);
    const rest=bone.position.clone();
    const delta=bone.parent.worldToLocal(position(bone).add(offset)).sub(rest);
    lids.push({bone,delta,rest});
  }
  function blink(k){
    for(const {bone,delta,rest} of lids) bone.position.copy(rest).addScaledVector(delta,k);
  }
  const local = (x, y, z) => new V(x, y, z).applyQuaternion(orientation);
  const at = name => root.worldToLocal(position(B(name)));
  function spin(bone, q) {
    const p = bone.parent.getWorldQuaternion(new Q());
    bone.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p));
    bone.updateMatrixWorld(true);
  }
  function rotate(name, x, y, z) {
    const q = new Q().setFromEuler(new T.Euler(x, y, z, 'YXZ'));
    spin(B(name), orientation.clone().multiply(q).multiply(orientation.clone().invert()));
  }
  function aim(a, b, dir) {
    const from = position(B(b)).sub(position(B(a))).normalize();
    spin(B(a), new Q().setFromUnitVectors(from, dir.clone().normalize().applyQuaternion(orientation)));
  }
  function reach(a, b, c, target, pole) {
    const start = at(a), mid = at(b);
    const l1 = start.distanceTo(mid), l2 = mid.distanceTo(at(c));
    const axis = target.clone().sub(start);
    const d = Math.min(axis.length(), (l1+l2)*.996);
    axis.normalize();
    const x = (l1*l1-l2*l2+d*d)/(2*d);
    const side = pole.clone().addScaledVector(axis,-pole.dot(axis)).normalize();
    aim(a,b,side.multiplyScalar(Math.sqrt(Math.max(0,l1*l1-x*x))).addScaledVector(axis,x));
    aim(b,c,target.clone().sub(at(b)));
  }
  function twist(name, axis, angle) {
    spin(B(name),new Q().setFromAxisAngle(axis.clone().normalize().applyQuaternion(orientation),angle));
  }
  function curl(side, amount, palm, first=1) {
    const axis = at(side+'Finger2').sub(at(side+'Hand')).cross(palm).normalize();
    const world = local(axis.x,axis.y,axis.z);
    for (let finger = first; finger <= 4; ++finger) {
      const base = side+'Finger'+finger;
      for (const [digit,weight] of [['',.88],['1',1.25],['2',.60]])
        spin(B(base+digit),new Q().setFromAxisAngle(world,amount*weight));
    }
  }
  function dispose() {
    root.removeFromParent();
    const resources=new Set();
    root.traverse(o=>{
      if(!o.isMesh) return;
      for(const obj of [o.geometry, o.skeleton, o.material, o.material.map, o.material.normalMap])
        if(obj) resources.add(obj);
    });
    for(const obj of resources) {
      if(obj.isTexture) obj.image?.close?.();
      obj.dispose();
    }
  }
  const rig={root,model,scale,B,hips,at,reset,aim,rotate,reach,curl,twist,blink,dispose};
  dress(id,rig);
  return rig;
}
