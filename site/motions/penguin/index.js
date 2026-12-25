// 凑企鹅这一组动作，一个动作一个文件。
// 台上（314）：每帧调一次 drivePenguin；直播间：live.js 里的动作片段。两边是同一份编排。
import * as THREE from 'three';
import kick from './kick.js';
import gugu from './gugu.js';
import sway from './sway.js';
import scroll from './scroll.js';
import chase from './chase.js';
import spy from './spy.js';
import cry from './cry.js';
import laugh from './laugh.js';
import toe from './toe.js';

// 顺序就是 314 里跳完舞接着演的顺序，飞踢收尾
export const PENGUINS = Object.fromEntries([sway, scroll, chase, spy, cry, laugh, toe, gugu, kick].map((a) => [a.id, a]));
const LEAD_IN = 0.5;

// 做到第几秒由宿主给，可以从负数开始，提前接上一支舞的姿势。on(名字) 在 cues 里的每个时刻叫一次，同一帧。
// 返回 { done, cues }：飞踢的 cues 在她起步那一刻才定下来（离得远就多跑几步）。
export function drivePenguin(dancer, id, t, dt, on) {
  const key = `penguin:${id}`;
  if (dancer.playing !== key || t < dancer.penguin.t) {
    if (dancer.playing && dancer.playing !== key) dancer.carry(); else dancer.body.from = null;
    dancer.playing = key;
    const a = PENGUINS[id];
    dancer.penguin = { run: a.open ? a.open(dancer.body) : a, since: t, t, joined: dancer.body.from != null };
  }
  const s = dancer.penguin, eye = dancer.root.worldToLocal(new THREE.Vector3().copy(dancer.eye));
  const p = s.run.sample(Math.max(0, t), eye), mix = s.joined ? (t - s.since) / LEAD_IN : 1;
  s.hips = carryHair(dancer.rig, dancer.body.goal(p).hips.applyQuaternion(dancer.root.quaternion), s.hips);
  const face = s.run.face(Math.max(0, t));
  lookUp(dancer.rig, face);
  dancer.body.write = smoothArms(dancer, s, dt);
  dancer.show(p, dt, mix);
  dancer.body.write = s.write;
  wear(dancer.rig, s, face);
  dancer.rig._applyMorphs();
  for (const [name, at] of Object.entries(s.run.cues || {})) if (at > s.t && at <= t) on?.(name);
  s.t = t;
  const done = t >= s.run.dur;
  if (done) lookUp(dancer.rig, {});
  return { done, cues: s.run.cues };
}
// 胳膊甩得再快，一帧也只转这么多（弧度，按六十帧算）：肘朝哪边翻过去要花两三帧，不会一帧跳过去
const ARMS = ['L', 'R'].flatMap((s) => ['upperArm', 'lowerArm', 'hand'].map((b) => b + s)), QUICK = 0.6;
export function tame(bones, s, dt) {
  for (const b of ARMS) {
    const q = bones[b], was = s.arms?.[b];
    if (was && dt > 0) { const a = was.angleTo(q), most = QUICK * dt * 60; if (a > most) q.copy(was.clone().slerp(q, most / a)); }
  }
  s.arms = Object.fromEntries(ARMS.map((b) => [b, bones[b].clone()]));
}
function smoothArms(dancer, s, dt) {
  s.write ||= dancer.body.write;
  return (bones, hips, g) => { tame(bones, s, dt); s.write(bones, hips, g); };
}
// 她整个人蹿起来、落下去、挪开的时候，头发大半跟着走，收得也比平时快，不倒竖着糊到脸上。
// hips 是这一帧胯要去的地方，was 是上一帧
const PULL = 0.16;
export function carryHair(rig, hips, was) {
  const go = new THREE.Vector3(); if (was) go.subVectors(hips, was);
  const most = go.y > 0.08 ? 1 : 0.8, part = go.clone().multiplyScalar(most);      // 从地板底下一下冒出来：头发衣服跟着一起到
  for (const l of rig._locks.L) for (let i = 1; i < l.n; i++) { l.x[i].add(part).lerp(l.t[i].add(go), PULL); l.v[i].multiplyScalar(1 - PULL); }
  for (const j of rig.vrm.springBoneManager.joints) for (const v of [j._currentTail, j._prevTail]) v.add(part);
  return hips;
}
// face.up：眼珠往上翻多少（弧度），低着头也能盯住人
export function lookUp(rig, { up = 0 }) { rig.unc.eyeOff[1] = rig.unc.eyeOff[3] = up; }
// 表情：上一帧用过、这一帧没给的，归零
export function wear(rig, s, face) {
  const on = Object.keys(face).filter((k) => k !== 'up');
  for (const k of s.worn || []) if (!on.includes(k)) rig.setMorph(k, 0);
  for (const k of on) rig.setMorph(k, face[k]);
  s.worn = on;
}
