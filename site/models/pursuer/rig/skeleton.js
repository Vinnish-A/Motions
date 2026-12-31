import * as THREE from 'three';
import watcher from './watcher-data.js';

export const boneIndexByName=Object.fromEntries(watcher.bones.map((b,i)=>[b.name,i]));

export function chaseSkeleton(modelPivot){
  const bones = [];
  const restQuats = [];
  const worldRestQuats = [];
  const worldRestQuatsInv = [];
  const restPos = [];

  watcher.bones.forEach((b) => {
    const bone = new THREE.Bone();
    bone.name = b.name;
    bone.position.set(b.t[0], b.t[1], b.t[2]);
    bone.quaternion.set(b.q[0], b.q[1], b.q[2], b.q[3]);
    bones.push(bone);
    restPos.push(new THREE.Vector3(b.t[0], b.t[1], b.t[2]));
    restQuats.push(new THREE.Quaternion(b.q[0], b.q[1], b.q[2], b.q[3]));
    const wq = new THREE.Quaternion(b.wq[0], b.wq[1], b.wq[2], b.wq[3]);
    worldRestQuats.push(wq);
    worldRestQuatsInv.push(wq.clone().invert());
    if (b.parent >= 0) bones[b.parent].add(bone);
    else modelPivot.add(bone);
  });

  modelPivot.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skeleton.calculateInverses();

  const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  const _dqChar = new THREE.Quaternion();
  const _dqLocal = new THREE.Quaternion();

  function setBoneCharEuler(name, rx, ry, rz) {
    const bi = boneIndexByName[name];
    if (bi == null) return;
    _tmpEuler.set(rx, ry, rz);
    _dqChar.setFromEuler(_tmpEuler);
    _dqLocal.copy(worldRestQuatsInv[bi]).multiply(_dqChar).multiply(worldRestQuats[bi]);
    bones[bi].quaternion.copy(restQuats[bi]).multiply(_dqLocal);
  }

  return {modelPivot,bones,boneIndexByName,restPos,worldRestQuats,setBoneCharEuler,skeleton};
}
