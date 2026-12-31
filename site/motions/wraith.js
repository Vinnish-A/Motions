// 筒子楼女鬼的全部动作。位置、速度、碰撞、什么时候现身归 Momo；这里只管身体。
// 脚踩地、手扒墙、手够镜头都用反解落到实处；坐标是她自己的：+x 左手边，+y 上，+z 正前。
import * as THREE from 'three';
import {glide,sidle,rush,stairRest,brakePose} from './wraith-v2-walk.js';
import {heel_peek,settleStance} from './wraith-v2-presence.js';
import {wraith_grab} from './wraith-grab.js';
import {arrivalPlan,arrive} from './wraith-arrival.js';
import {beginPose,blendPose,armPath} from './wraith-transition.js';
import {wraith_reach,doorReach} from './wraith-reach.js';
import {step_hop,skipping} from './wraith-step-hop.js';

const walks={glide,sidle,rush,step_hop};
// 只有筒子楼给实际位移。预览与其他场景保留自己的距离和节拍。
function walkingPose(rig, m, S, distance, now) {
  if(m.stop && walks[S.id])return S.id;
  if(m.gait) return m.gait;
  if(!rig.poses)return 'butoh_limp_drag';
  // 追踪玩家小幅横移时让这一步落稳，真正转角和过门仍优先侧身。
  if(m.prevInWashroomDoorway||now<S.cornerUntil||Math.abs(S.bank)>(S.id==='step_hop'?.36:.12))return 'sidle';
  if(m.mode!=='chase'&&m.speed<1.7)return 'butoh_limp_drag';
  if(m.speed>=3.25)return 'rush';
  if(rig.pursuer && m.travel!=null && skipping(m,S,distance))return 'step_hop';
  return 'glide';
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mix = (a, b, t) => a + (b - a) * t;
const ramp = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const FPS = 11;          // 保留旧拖步的顿挫，碎步、斜行、疾行和新版爬行按实际路程连续更新
const CYCLE = 1.75;      // 一重一轻两步走过的距离，和脚步声的落点一致

// ---------------------------------------------------------------- 骨架解算
function body(rig) {
  const ch = rig.ch, piv = ch.modelPivot, B = n => ch.bones[ch.boneIndexByName[n]];
  const pivQ = () => piv.getWorldQuaternion(new THREE.Quaternion());
  const wpos = b => b.getWorldPosition(new THREE.Vector3());
  const toWorld = v => piv.localToWorld(v.clone());
  const rest = n => ch.setBoneCharEuler(n, 0, 0, 0);
  const setWorld = (b, q) => b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
  function aim(joint, child, to) {
    const o = wpos(joint), from = wpos(child).sub(o).normalize(), dir = to.clone().sub(o).normalize();
    setWorld(joint, new THREE.Quaternion().setFromUnitVectors(from, dir).multiply(joint.getWorldQuaternion(new THREE.Quaternion())));
  }
  return {
    ch, B, setWorld,
    at: n => piv.worldToLocal(wpos(B(n))),
    local: v => piv.worldToLocal(v.clone()),
    turn: (n, x, y, z) => ch.setBoneCharEuler(n, x, y, z),
    pitchOf(n) {   // 这块骨头现在低着头多少（正数朝下）
      const q = pivQ().invert().multiply(B(n).getWorldQuaternion(new THREE.Quaternion())).multiply(ch.worldRestQuats[ch.boneIndexByName[n]].clone().invert());
      return -Math.asin(clamp(V(0, 0, 1).applyQuaternion(q).y, -1, 1));
    },
    // 不管上半身怎么弯，这块骨头朝向她自己坐标里的某个方向
    face(n, pitch, yaw, roll, k = 1) {
      const b = B(n), q = pivQ().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')))
        .multiply(ch.worldRestQuats[ch.boneIndexByName[n]]);
      const was = b.quaternion.clone(); setWorld(b, q); if (k < 1) b.quaternion.slerp(was, 1 - k);
    },
    limb(a, b, c, target, pole, keepTwist=false) {
      if(!keepTwist){rest(a); rest(b);}
      const A = B(a), M = B(b), C = B(c), s = wpos(A), la = s.distanceTo(wpos(M)), lb = wpos(M).distanceTo(wpos(C));
      const f = toWorld(target).sub(s), d = clamp(f.length(), Math.abs(la - lb) + .02, la + lb - .004); f.normalize();
      const p = pole.clone().applyQuaternion(pivQ()); p.addScaledVector(f, -p.dot(f)).normalize();
      const along = (la * la + d * d - lb * lb) / (2 * d);
      aim(A, M, s.clone().addScaledVector(f, along).addScaledVector(p, Math.sqrt(Math.max(0, la * la - along * along))));
      aim(M, C, s.clone().addScaledVector(f, d));
    },
    // 手：手指朝 dir，掌心朝 palm
    hand(side, dir, palm) {
      const h = B('hand' + side), o = wpos(h), Q = pivQ();
      const basis = (d, p) => { const x = d.clone().normalize(), y = p.clone().addScaledVector(x, -p.dot(x)).normalize();
        return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); };
      const fingers = wpos(B('mid1' + side)).sub(o), across = wpos(B('index1' + side)).sub(wpos(B('little1' + side)));
      const pn = fingers.clone().cross(across).multiplyScalar(side === 'L' ? 1 : -1);
      setWorld(h, basis(dir.clone().applyQuaternion(Q), palm.clone().applyQuaternion(Q)).multiply(basis(fingers, pn).invert())
        .multiply(h.getWorldQuaternion(new THREE.Quaternion())));
    },
    fingers(side, curl, spread) {
      const s = side === 'R' ? 1 : -1;
      [['index', .9, 1], ['mid', 1, .2], ['ring', 1.05, -.5], ['little', 1.15, -1.3]].forEach(([n, k, w]) => {
        ch.setBoneCharEuler(n + '1' + side, 0, s * w * spread, s * curl * k * .7);
        ch.setBoneCharEuler(n + '2' + side, 0, 0, s * curl * k * 1.05);
        ch.setBoneCharEuler(n + '3' + side, 0, 0, s * curl * k * .75);
      });
      ch.setBoneCharEuler('thumb1' + side, .15, s * (.05 + spread * .5), s * (.2 + curl * .3));
      ch.setBoneCharEuler('thumb2' + side, 0, -s * curl * .4, s * curl * .35);
      ch.setBoneCharEuler('thumb3' + side, 0, -s * curl * .6, s * curl * .4);
    }
  };
}

// 寻路在路径点直接换朝向。模型的脚、肩和目光分别追上新方向，不动碰撞体。
const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
function steer(rig,S,m,dt,now,free,lunging){
  const yaw=m.yaw??rig.root.rotation.y;
  const old=S.facing??yaw;
  const delta=wrap(yaw-old);
  S.facing=yaw;
  S.bank=0;
  S.pivoting=false;
  S.turnFoot=null;
  if(!free||!dt){
    // 到门边时寻路已转向玩家，脚和肩仍要从最后一步转过去。
    if((m.peek || S.releasing || lunging) && rig.pursuer){
      // 身体朝着门洞站稳，玩家在门里横移时只用眼睛和头跟。
      const normal=m.peek?.along==='x' && Math.abs(m.peek.hand.z-m.z)<.30
        ? Math.atan2(0,m.peek.hand.z-m.z) : yaw;
      // 玩家紧贴着从肩旁掠过，寻路方向会在一帧内翻转。近扑仍须带着肩和手一起转。
      const limit=dt*(m.peek ? 8 : lunging ? 9.4 : 5);
      S.facing=old+clamp(wrap(normal-old),-limit,limit);
      rig.root.rotation.y=S.facing;
    }
    S.cornerUntil=0;
    S.headYaw=null;
    S.steer=0;
    S.pivot=null;
    return;
  }
  const stationary=m.speed<.06||m.travel===0;
  // 折返前半拍由眼和肩先找路，出弯时给骨盆留一段减速。
  const turning=S.pivot?.standing || (stationary && Math.abs(delta)>.49);
  const age=S.pivot?S.pivot.count*S.pivot.duration+S.pivot.elapsed:0;
  const limit=dt*(turning ? (4.1+5.65*ramp(age+dt*.5,0,.155))*(.26+.74*ramp(Math.abs(delta),0,.79))
    : stationary ? 6.1 : 9.4);
  const change=S.brake&&stationary&&!turning ? 0 : clamp(delta,-limit,limit);
  S.facing=old+change;
  rig.root.rotation.y=S.facing;
  // 玩家在远处横移时只需跟踪目光。避免小角度修正打断直道的单次撑地。
  const effort=Math.sign(change)*ramp(Math.abs(change)/dt,.58,2.55);
  S.steer=mix(S.steer||0,effort,1-Math.exp(-dt*(effort?14:7)));
  S.bank=S.steer;
  if(Math.abs(delta)>.34)S.cornerUntil=now+.28;
  if(!S.pivot && S.feet && Math.abs(delta)>.49){
    // 直角弯分两次换重心，折返分三次。沿用上一帧的实际踝点。
    const steps=Math.max(2,Math.ceil(Math.abs(delta)/1.1));
    const lift=S.feet[0].point.y>S.feet[1].point.y+.006?0:
      S.feet[1].point.y>S.feet[0].point.y+.006?1:delta>0?0:1;
    S.pivot={steps,lift,count:0,elapsed:0,direction:Math.sign(delta),feet:S.feet,
      standing:stationary,duration:stationary ? .14 : .126,height:rig.ch.bones[rig.ch.boneIndexByName.hips].position.y};
  }
  S.pivoting=!!S.pivot;
}

// ---------------------------------------------------------------- 主函数
// 撑地中途失去视线时先收回悬空脚，再挪承重脚。直接插值髋、膝的
// 旋转会把小腿拉直，脚掌可能在起身的中间几帧插进地面。
function collectFeet(b,S){
  // 停步这一帧根节点可能仍走完最后一小段。承重脚用上一帧的世界落点。
  // 后脚已提跟、前脚即将接地时，先收抬得更高的脚。
  const [left,right]=S.feet;
  const lift=left.point.y>right.point.y+.01?'L':right.point.y>left.point.y+.01?'R':
    S.walk?.feet.L.planted?'R':'L';
  return S.feet.map(({point,pitch,yaw},i)=>{
    const side=i?'R':'L';
    const angle=wrap(yaw-S.facing)+(S.landing ? (i?-.11:.074) : (i?-.058:.058));
    return {side,from:b.local(point),point,yaw,pitch,angle,first:side===lift};
  });
}

function startBrake(b,S,hip,stand){
  const feet=collectFeet(b,S);
  const first=feet[0].first?0:1;
  const support=feet[1-first].from;
  const front=support.z>.115?1-first:first;
  const sign=front===0?1:-1;
  for(const [i,f] of feet.entries()){
    const z=i===front?clamp(f.from.z+.041,.164,.224):-.093;
    f.to=stand ? (i?V(-.104,.101,.089):V(.088,.101,-.065)) : V(i?-.085:.085,.10065,z);
    f.toYaw=stand ? (i?-.17:.07) : (i?-.062:.062);
  }
  const touch=clamp(.066+feet[first].from.distanceTo(feet[first].to)*.24,.078,.18);
  return {feet,hip,first,sign,touch,stand,rotation:b.B('hips').quaternion.clone()};
}

function settleFeet(p,feet,phase){
  for(const f of feet){
    const {side,from,to,pitch,first}=f;
    const k=first ? ramp(phase,0,.58) : ramp(phase,.45,1);
    // 转向门框时，根节点仍在旋转，承重脚保持上一动作留下的世界落点。
    if(p.m.peek){
      from.copy(p.b.local(f.point));
      f.angle=wrap(f.yaw-p.S.facing);
    }
    const ankle=from.clone().lerp(to.point,k);
    const angle=mix(pitch,to.pitch,k);
    // 起身时后脚也要提起再挪。短步按脚长留足离地高度，否则会贴着地横移。
    const distance=from.distanceTo(to.point);
    const height=first||p.m.peek ? Math.min(.041,distance*.15) : .045*ramp(distance,0,.04);
    const arc=height*Math.sin(k*Math.PI);
    const floor=.101+.147*Math.sin(Math.max(0,angle));
    // 失衡时掌根离地，较低的脚先接重，不能在空中等另一只脚收完。
    if(!first&&!p.m.peek)ankle.y=mix(ankle.y,floor,ramp(p.t,0,.06));
    ankle.y=Math.max(ankle.y,floor)+arc;
    p.foot(side,ankle.x,ankle.y,ankle.z,angle,mix(f.angle,to.yaw,k));
  }
}

export function driveWraith(action, rig, state, dt, nowSec, dist3D) {
  const m = state.monster;
  const reset=!rig.initialized||m.relocated||dt>.15;
  if(reset) {rig.initialized=false;rig.motion=null;}
  const S = rig.motion ||= { id: null, t: 0, dist: 0, tick: -1, qDist: 0, q: 0, slope: 0, gaze: 0, y: m.y, jaw: 0, whisper: .1 };
  if (!rig.initialized) Object.assign(S, { id: null, slope: 0, gaze: 0, y: m.y, cornerUntil: 0 });

  const moved = m.travel ?? m.speed * dt, dy = m.y - S.y; S.y = m.y;
  S.dist += moved;
  if (moved > .002) S.slope += ((Math.abs(dy) < .5 ? clamp(dy / moved, -.9, .9) : 0) - S.slope) * Math.min(1, dt * 9);
  const watching = rig.poses && rig.freezeStareTimer > .001;
  S.gaze += ((watching ? 1 : m.gaze || 0) - S.gaze) * Math.min(1, dt * 14);
  const chase = m.mode === 'chase', still = !m.stop && (m.speed < .06 || (m.travel===0&&dt>0));
  // 扣空后仍沿原步态接重。出手一次后要离开近身范围才能再次尝试。
  const climbing=m.stair || (m.onStairs && Math.abs(S.slope)>.2);
  const interrupt=!chase || climbing || m.peek || m.whisper || m.grip;
  const recovering=!interrupt && !still && S.id==='blackout_blink_lunge' && S.pursuitReach?.recovering;
  if(interrupt || (!recovering && dist3D>2.95)){
    S.pursuitReach=null;
    S.reachedAtFrame=false;
  }else if(S.id==='wraith_reach'){
    // 门口已经伸手，松框起跑时仍算同一次擦肩。
    S.reachedAtFrame=true;
  }
  // 远处借熄灯靠近时仍要迈步，够得到玩家再伸手。旧版留给对照预览。
  const attack = rig.poses ? !watching && !S.reachedAtFrame && (dist3D < 2.5 || recovering) :
    dist3D < 3.2 || m.screamPoseTimer > 0 || rig.freezeStareTimer > .001 || rig.blinkCooldown > 3.15;
  // 水房停顿结束时可能仍在近扑距离内。保持动作计时，重新接回脚下的支撑。
  const resume=rig.pursuer && S.id==='blackout_blink_lunge' && chase && attack && !still &&
    !m.stair && !m.onStairs && !m.whisper && !m.peek && m.travel!=null && !!S.landing;
  const free=rig.pursuer&&!m.stair&&!m.onStairs&&!m.whisper&&!m.peek&&(!(chase&&attack)||resume)&&m.travel!=null;
  if(m.peek)S.releasing=false;
  else if(rig.pursuer && S.id==='doorway_half_face')S.releasing=true;
  S.reach=rig.pursuer && doorReach(S,m,state,dist3D,rig.freezeStareTimer);
  const finishing=m.stop && S.feet && !m.peek && !m.stair && !chase && m.stop.time<=.39;
  const arrived=S.arrival && !finishing;
  if(finishing){
    const r=S.arrival??=arrivalPlan(rig,S,state,dt,walks[S.id]?S.id:'glide');
    const u=1-m.stop.time/r.duration;
    S.facing=r.start+wrap(r.yaw-r.start)*ramp(u,.12,.95);
    rig.root.rotation.y=S.facing;
    S.pivot=null;
    S.pivoting=false;
    S.bank=0;
  }else S.arrival=null;
  if(S.reach){
    // 松手后仍以门为朝向，足底留在原处，头肩追人。
    rig.root.rotation.y=S.facing;
    S.pivoting=false;
  }else if(!finishing)steer(rig,S,m,dt,nowSec,free,chase && attack && !m.stair && !m.onStairs && !m.grip && !m.whisper);
  // 只数玩家沿她面前方向退开的距离，走廊里她自己走近、玩家横移都不算。
  if(!chase)S.skipped=false;
  const displacement=V(state.px-(S.lastX??state.px),0,state.pz-(S.lastZ??state.pz));
  const away=displacement.x*Math.sin(S.facing)+displacement.z*Math.cos(S.facing);
  const playerVelocity=displacement.multiplyScalar(dt>0 ? 1/dt : 0);
  const facingHer=Math.cos((state.yaw??0)+(state.lookBackBlend||0)*Math.PI-S.facing)>.72;
  S.retreat=free&&chase&&!still&&facingHer&&away>0&&away<=dt*3.2 ? (S.retreat||0)+away : 0;
  S.lastX=state.px;
  S.lastZ=state.pz;
  const waiting=free && !chase && (S.id==='heel_peek'||(S.id==='dead_stillness'&&S.t>=1));
  const rest=watching || m.gaze>0 || m.offer>0 ? 'stare_head_lift'
    : m.gait==='heel_peek'||(!m.gait&&waiting) ? 'heel_peek' : 'dead_stillness';
  const id = m.grip ? 'wraith_grab' : m.whisper ? 'gonjiam_whisper_spasm'
    : m.peek ? 'doorway_half_face'
    : S.reach ? 'wraith_reach'
    : climbing && !still ? 'stair_crawl'
    : chase && attack ? 'blackout_blink_lunge'
    : finishing ? S.arrival.gait
    : S.pivoting ? 'sidle'
    : still ? rest : walkingPose(rig,m,S,dist3D,nowSec);

  rig.contacts=[];
  action.frame('wraith', id, () => {
    const b = body(rig), ch = rig.ch, hips = b.B('hips'), k = ch.restPos[ch.boneIndexByName.hips];
    // 同一条动作轨也可以切换姿势。交接时钟独立于表演时钟。
    const pose=finishing ? 'arrival' : id==='stare_head_lift' && m.offer>0 ? 'offer' : id;
    const change=pose!==S.pose || S.exitPivot || resume;
    if(change && S.reach)S.reach.arm=armPath(b,'R');
    beginPose(rig,S,hips,dt,change);
    if(change){
      S.pose=pose;
      S.exitPivot=false;
      // 跳步有两个独立落点。交回普通步态时从实脚重新定相，急停仍沿用收步器。
      if(S.id==='step_hop'&&(!still||m.stair))S.walk=null;
      if(finishing)S.walk=null;
      S.depart=!finishing&&(free||id==='blackout_blink_lunge')&&!still&&!S.pivoting&&S.feet&&!S.walk ? S.feet : null;
      // 近扑已经收掉了走步器。转到静立时仍须从刚才的落脚点依次收脚。
      S.brake=free && id==='dead_stillness' && S.walk?.hurry && !S.bracing && !S.landing &&
        rig.hipFrom.y>.75 && walks[S.id] ? startBrake(b,S,rig.hipFrom,!chase) : null;
      S.gather=!arrived && !S.brake && rig.pursuer && (m.peek ? S.feet : (S.walk || S.landing) && still) && !S.pivoting && !m.stair && !m.whisper && m.travel!=null
        ? collectFeet(b,S) : null;
      S.landing=null;
      if((still&&!m.stair&&!S.pivoting)||m.peek||m.whisper)S.walk=null;
      S.bracing=false;
      S.id = rig.poseId = id;
      if(!resume)S.t=0;
      S.tick = -1;
    }
    S.t += dt;
    const tick = Math.floor(nowSec * FPS);
    if (tick !== S.tick) { S.tick = tick; S.qDist = S.dist; S.q = nowSec; }
    const stepped = !rig.poses && (id === 'butoh_limp_drag' || id === 'stair_crawl');
    const lag = stepped ? Math.min(.4, S.dist - S.qDist) : 0;      // 身体也一格一格往前跳
    ch.modelPivot.position.set(0, rig.pursuer ? -rig.pursuer.soleOffset : -lag*S.slope, -lag);
    rig.root.updateMatrixWorld(true);

    const eye = b.local(V(state.px, (state.py ?? 0) + 1.6, state.pz));
    const buzz = f => Math.sin(nowSec * f);
    const p = { b, S, m, standingHeightM: rig.standingHeightM, eye, playerVelocity, dt, reset, t: S.t, now: nowSec, q: S.q, dist3D, buzz, still, k, hips, chase };
    p.look = (pitch = 0, roll = 0, kYaw = 1) => {   // 脸朝玩家；pitch 是在这之上再低头多少
      const h = b.at('head'), v = eye.clone().sub(h);
      let yaw=clamp(Math.atan2(v.x,v.z)*kYaw,-1.15,1.15);
      if(free){
        // 转身先看出口，等躯干转过来再回正。目标经过正后方时不左右跳。
        if(S.headYaw!=null){
          const previous=wrap(S.headYaw-S.facing);
          yaw=clamp(previous+clamp(yaw-previous,-dt*11,dt*11),-1.25,1.25);
        }
        S.headYaw=S.facing+yaw;
      }
      const up = clamp(-Math.atan2(v.y, Math.hypot(v.x, v.z)), -.9, .7);
      b.face('neck', up * .5 + pitch * .55, yaw * .5, roll * .4, .8);
      b.face('head', up + pitch, yaw, roll);
    };
    p.hip = (x, y, z) => {
      hips.position.set(k.x+x,y,k.z+z);
      // 离开门框时保留探出的重心，先回身，再根据转身后的髋位解算双脚。
      if(S.releasing && S.pivoting)hips.position.lerp(rig.hipFrom,1-ramp(S.t,0,.25));
    };
    p.torso = (pitch, yaw, roll) => {
      b.turn('hips', pitch * .6, yaw * .4, roll * .4); b.turn('spine', pitch * .08, -yaw * .3, roll * .3);
      b.turn('chest', pitch * .32, -yaw * .3, roll * .3);
    };
    // m.groundAt(x, z)：这只脚底下的地比她站的地方高多少。站在台阶上时由 Momo 给，平地不用给
    p.foot = (side, x, y, z, pitch = 0, yaw = 0, knee = V(side === 'L' ? .15 : -.15, 0, 1)) => {
      if(S.gather && !p.settling)S.gather[side==='L'?0:1].to={point:V(x,y,z),pitch,yaw};
      b.limb('upperLeg' + side, 'lowerLeg' + side, 'foot' + side, V(x, y + (m.groundAt ? m.groundAt(x, z) : 0), z), knee);
      b.face('foot' + side, pitch, yaw, 0);
    };
    p.arm = (side, target, dir, palm, curl = .3, spread = .05, pole = V(side === 'L' ? .5 : -.5, -.5, -.6)) => {
      b.limb('upperArm' + side, 'lowerArm' + side, 'hand' + side, target, pole);
      b.hand(side, dir, palm); b.fingers(side, curl, spread);
    };
    // 手臂垂着：从肩膀直直往下吊
    p.hang = (side, swing = 0, out = .05, curl = .45) => {
      const s = side === 'L' ? 1 : -1, sh = b.at('upperArm' + side);
      p.arm(side, sh.add(V(s * out, -.42, swing)), V(s * .04, -1, swing * .9), V(-s, 0, .25), curl, .04, V(s * .2, 0, -1));
    };
    b.turn('shoulderL', 0, 0, 0); b.turn('shoulderR', 0, 0, 0);
    S.want = { jaw: 0, whisper: .1, brow: 0, lids: 0 }; S.eye = 0;
    if(finishing)arrive(p);
    else if(S.brake)brakePose(p);
    else if(id==='heel_peek')heel_peek(p);
    else if(id==='wraith_reach')wraith_reach(p);
    else if(id==='wraith_grab')wraith_grab(p);
    else (walks[id] || (rig.poses || POSES)[id])(p);
    const restOnSteps=rig.poses && still && m.stair;
    if(restOnSteps)stairRest(p);

    // 眉眼跟随动作交接。瞬移或换实例不能继承上一姿势的神情。
    const expression=reset ? 1 : 1-Math.exp(-20*dt);
    S.brow=mix(S.brow??0,S.want.brow,expression);
    S.lids=mix(S.lids??0,S.want.lids,expression);
    S.jaw += (S.want.jaw - S.jaw) * Math.min(1, dt * 22);
    S.whisper += (S.want.whisper - S.whisper) * Math.min(1, dt * 40);
    if (!rig.poses) ch.setFacialHorrorMorph(S.whisper * (1 - S.jaw * .55), S.jaw);

    blendPose(rig,p,settleStance);
    if(p.support)p.support();
    if(rig.blend===1){
      S.gather=null;
      S.releasing=false;
    }else if(S.gather){
      p.settling=true;
      settleFeet(p,S.gather,rig.blend);
    }
    // 混合后的手指也要绕开裤腿，尤其是转向时。只推开垂落的自由臂。
    if(rig.pursuer && id==='sidle'){
      const hip=b.at('hips'),arm=b.B('upperArmR');
      let turn=0;
      for(const n of ['handR','mid3R','little3R']){
        const point=b.at(n).sub(hip);
        const near=1-ramp(Math.abs(point.z),.145,.265);
        const low=1-ramp(point.y,.04,.19);
        const depth=point.x+.222;
        turn=Math.max(turn,clamp(depth*1.95,0,.26)*near*low);
      }
      if(turn){
        const axis=V(0,0,1).applyQuaternion(ch.modelPivot.getWorldQuaternion(new THREE.Quaternion()));
        const clear=new THREE.Quaternion().setFromAxisAngle(axis,-turn);
        b.setWorld(arm,clear.multiply(arm.getWorldQuaternion(new THREE.Quaternion())));
      }
    }
    if(rig.pursuer)S.feet=['L','R'].map(side=>({
      point:b.B('foot'+side).getWorldPosition(V()),pitch:b.pitchOf('foot'+side),
      yaw:S.walk?.feet[side].yaw??S.facing
    }));
    if (rig.updateSurface) {
      if (!rig.deferSurface) rig.updateSurface(p);
    } else hair(b, S, nowSec, m.speed);
  });
}

// 湿头发往下坠：头低多少，发绺就往回转多少，始终朝地
function hair(b, S, now, speed) {
  const pitch = b.pitchOf('head');
  const drag = Math.min(.3, speed * .05), sway = i => Math.sin(now * 2.1 + i * 1.7) * .03;
  ['hairBackL', 'hairBackC', 'hairBackR'].forEach((n, i) => b.turn(n, drag + clamp(-pitch, -.7, .3) * .5 + sway(i), 0, sway(i + 3)));
  ['hairSideL', 'hairSideR', 'hairFrontL', 'hairFrontC', 'hairFrontR'].forEach((n, i) =>
    b.turn(n, drag * .3 + clamp(-pitch, -1.1, .3) * .85 + sway(i + 5), 0, sway(i + 8) - .02));
}

const POSES = {
  // 走廊尽头：低头垂手，一边肩塌着，只有视线跟着
  dead_stillness(p) { stand(p, 0); },

  // 被玩家看着：头一点一点抬起来，抬到露出眼睛就是扑出来的那一下
  stare_head_lift(p) { stand(p, p.S.gaze); },

  // 拖行：左脚抢一步砸下去，右脚外翻着在地上拖；离得近了两只手慢慢伸出来
  butoh_limp_drag(p) {
    const { S, b } = p, r = gait(p, .865, 1), near = ramp(-p.dist3D, -7.5, -3.6);
    p.torso(.5 + .2 * r.hit, .22 * r.sway, -.2 * r.load + .05);
    b.turn('shoulderL', 0, 0, -.16 - .1 * r.load); b.turn('shoulderR', 0, 0, -.12);
    legs(p, r);
    const beat = Math.floor(S.qDist / CYCLE * 2) % 5;
    p.look(.16 - .1 * near, [.5, -.34, .5, .12, -.5][beat]);
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1, sh = b.at('upperArm' + side);
      const hang = sh.clone().add(V(s * .05, -.4, .1 - s * r.sway * .26 + (side === 'R' ? -.06 : .06)));
      const to = p.eye.clone().sub(sh).setLength(.4).add(sh).add(V(s * .02, -.14, 0));
      const u = near * (side === 'R' ? 1 : .7);
      p.arm(side, hang.lerp(to, u), V(s * .1, mix(-1, .1, u), mix(.15, 1, u)), V(mix(-s, 0, u), mix(0, -1, u), mix(.2, .3, u)), .55 - .15 * u, .08 + .14 * u);
    }
    S.want.whisper = .3; S.want.jaw = .25 * near;
  },

  // 临门一秒，贴在耳边：脖子歪过来，嘴和下巴高频地动
  gonjiam_whisper_spasm(p) {
    const { b, S, buzz } = p, u = ramp(p.t, .05, .48), burst = Math.sin(p.now * 6.7) * Math.cos(p.now * 11.3) > .32 ? 1 : .25;
    p.hip(-.012, mix(.9, 1, u), 0); p.torso(.06 + .1 * u, 0, -.06);   // 踮着脚凑上来
    b.turn('shoulderL', 0, 0, -.1); b.turn('shoulderR', 0, 0, .12);
    p.foot('L', .1, .1 + .09 * u, .04, .8 * u, .1); p.foot('R', -.11, .1 + .09 * u, -.04, .8 * u, -.35);
    p.look(.02, mix(-.15, .4, u) + buzz(119) * .06 * burst);
    p.hang('L', .02);
    const sh = b.at('upperArmR');   // 一只手悬在玩家肩膀上方，想搭又没搭
    p.arm('R', sh.clone().lerp(p.eye.clone().add(V(-.12, -.28, -.06)), .8 * u).add(V(-.05, -.4 * (1 - u), .02)),
      V(0, mix(-1, -.35, u), mix(.1, 1, u)), V(0, -1, -.2), .5 + buzz(61) * .08 * burst, .18);
    S.want.whisper = .15 + u * (.35 + .5 * Math.abs(buzz(60)) * burst); S.want.jaw = .1 * burst;
  },

  // 扑抓：先往后一缩，两只手连脸一起冲到镜头前
  blackout_blink_lunge(p) {
    const { b, S, buzz } = p, back = ramp(p.t, 0, .09) * (1 - ramp(p.t, .1, .2)), go = ramp(p.t, .1, .24);
    const claw = go * (.5 + .5 * Math.sin(p.now * 21)), r = p.still ? null : gait(p, .84, 1.5);
    if (!r) p.hip(0, .86 - .09 * go - .05 * back, .12 * go - .12 * back);
    p.torso(mix(.1, .62, go) - .35 * back, .1 * Math.sin(p.now * 17) * go, .05);
    b.turn('shoulderL', 0, -.25 * go, .2 * go); b.turn('shoulderR', 0, .25 * go, -.2 * go);
    if (r) legs(p, r); else { p.foot('L', .13, .1, .3 * go + .02, 0, .1); p.foot('R', -.14, .13, -.3 * go, .5 * go, -.5); }
    p.look(-.05 - .3 * back, .2 * Math.sin(p.now * 13) * go + buzz(97) * .03);
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1, sh = b.at('upperArm' + side), c = side === 'L' ? claw : go - claw;
      const to = p.eye.clone().add(V(s * .18, (side === 'R' ? .02 : -.17) + .06 * c, -.16));
      const max = .425; if (to.distanceTo(sh) > max) to.sub(sh).setLength(max).add(sh);
      const fold = sh.clone().add(V(s * .1, -.22, .14));
      p.arm(side, fold.lerp(to, go), V(s * .1, .95, .42 - .2 * c), V(-s * .1, -.35, .95), .22 + .36 * c, .34, V(s, -.6, -.1));
    }
    S.want.jaw = go; S.want.whisper = .2;
  },

  // 探头：手指先从墙边扒出来，再慢慢露出半张脸。m.peek = { side, hand:{x,y,z} }，side 是墙洞在她哪一边
  doorway_half_face(p) {
    const { b, S, m } = p, s = m.peek.side, o = ramp(p.t, 1.4, 2.7), g = S.gaze;   // 先只有手指扒在墙边，过一会儿脸才慢慢露出来
    p.hip(s * .05 * o, .87, 0);
    p.torso(.12, 0, -s * (.42 * o + .16 * g));
    p.foot('L', .1, .1, .03, 0, .1); p.foot('R', -.1, .1, -.03, 0, -.15);
    p.look(mix(.12, -.04, g), -s * (.5 * o + .12 * g));
    const grip = b.local(V(m.peek.hand.x, m.peek.hand.y, m.peek.hand.z)), reach = ramp(p.t, 0, .35);
    const near = s > 0 ? 'L' : 'R', far = s > 0 ? 'R' : 'L', sh = b.at('upperArm' + near);
    p.arm(near, sh.clone().add(V(s * .1, -.3, .1)).lerp(grip, reach), V(s * .75, .25, .55), V(-s * .3, -.1, -1),
      .35 + .35 * g + .12 * Math.max(0, Math.sin(p.now * 5)), .16, V(-s * .2, -1, -.3));
    p.hang(far, .02);
    S.want.whisper = .1 + .25 * g; S.want.jaw = .15 * g;
    S.eye = s * ramp(p.t, 2, 2.9);      // 露在外面的那只眼：正数是她的左眼。头发往两边让开多少由页面画
  },

  // 爬楼梯：手脚并用，脸一直仰着对着玩家；下楼是头朝下爬
  stair_crawl(p) {
    const { b, S } = p, sl = S.slope, g = z => sl * z, c = S.qDist / .95;
    const lean = Math.PI / 2 - Math.atan(sl) - .22;
    p.hip(.05 * Math.sin(c * 6.28), g(-.3) + .47, -.34);
    b.turn('hips', lean * .8, .16 * Math.sin(c * 6.28), .1 * Math.cos(c * 6.28));
    b.turn('spine', lean * .06, -.1 * Math.sin(c * 6.28), 0); b.turn('chest', lean * .14, -.12 * Math.sin(c * 6.28), 0);
    const step = (f, a, z) => { f = (f % 1 + 1) % 1; return f < .62 ? { z: mix(a, z, f / .62), y: 0 } : { z: mix(z, a, ramp(f, .62, 1)), y: .13 * Math.sin((f - .62) / .38 * Math.PI) }; };
    const L = step(c + .5, .02, -.46), R = step(c, .02, -.46);
    p.foot('L', .27, g(L.z) + .11 + L.y, L.z, -Math.atan(sl) + .45, .5, V(1, .8, .5));
    p.foot('R', -.27, g(R.z) + .11 + R.y, R.z, -Math.atan(sl) + .45, -.5, V(-1, .8, .5));
    const HL = step(c, .56, .16), HR = step(c + .5, .56, .16), flat = V(0, sl, 1), down = V(0, -1, sl);
    p.arm('L', V(.24, g(HL.z) + .05 + HL.y, HL.z), flat.clone().add(V(.25, 0, 0)), down, .3, .24, V(1, .75, -.4));
    p.arm('R', V(-.24, g(HR.z) + .05 + HR.y, HR.z), flat.clone().add(V(-.25, 0, 0)), down, .3, .24, V(-1, .75, -.4));
    p.look(.02, [.55, -.2, -.6, .3][Math.floor(c * 2) % 4]);
    S.want.whisper = .3; S.want.jaw = .55;
  }
};

function stand(p, gaze) {
  const { b, S, buzz } = p, up = gaze < .72 ? .62 * ramp(gaze, 0, .72) : mix(.62, 1, ramp(gaze, .72, 1));
  p.hip(-.03, .885, 0); p.torso(mix(.2, .06, up), 0, -.1);
  b.turn('shoulderL', 0, 0, -.16); b.turn('shoulderR', 0, 0, .02);
  p.foot('L', .09, .1, .05, 0, .08); p.foot('R', -.12, .1, -.07, 0, -.5);   // 右脚往外撇着
  p.look(mix(.95, -.02, up), mix(-.1, .34, up) + buzz(83) * .012 * gaze, mix(.55, 1, up));
  p.hang('L', .03); p.hang('R', -.02, .06);
  S.want.whisper = .06 + .3 * gaze; S.want.jaw = .35 * ramp(gaze, .85, 1);
}

// 一重一轻：左脚踩住半圈，右脚始终落在后面拖
function gait(p, height, rate) {
  const f = (p.S.qDist / CYCLE * rate % 1 + 1) % 1, stance = f < .5, u = stance ? f / .5 : (f - .5) / .5;
  const hit = stance ? 1 - ramp(u, .05, .55) : 0, load = stance ? 1 : 1 - ramp(u, 0, .3);
  p.hip(.05 * load - .02, height - .075 * hit - (stance ? 0 : .015), 0);
  return { stance, u, hit, load, sway: Math.sin((f - .1) * Math.PI * 2),
    L: stance ? { z: mix(.3, -.28, u), y: .1 + .09 * ramp(u, .6, 1), pitch: .75 * ramp(u, .6, 1) }
      : { z: mix(-.28, .3, ramp(u, .1, .8)), y: .1 + .17 * Math.sin(u * Math.PI), pitch: mix(.75, -.25, u) },
    R: { z: stance ? mix(-.02, -.4, u) : mix(-.4, -.02, ramp(u, .15, .9)), pitch: stance ? mix(.25, .85, u) : .7 } };
}
function legs(p, r) {
  p.foot('L', .1, r.L.y, r.L.z, r.L.pitch, .06);
  p.foot('R', -.27, .1 + .07 * r.R.pitch, r.R.z, r.R.pitch, -.95, V(-.5, 0, 1));
}

// 丢手绢沿用原来的绕圈、俯身和占座节拍。三段共用一具身体，手绢跟着右掌。
export function handkerchiefFigure(rig,cloth) {
  const b=body(rig),hip=b.B('hips'), mount=new THREE.Group();
  const hand=b.B('handR');
  mount.quaternion.copy(rig.ch.worldRestQuats[rig.ch.boneIndexByName.handR]).invert();
  hand.add(mount);
  mount.add(cloth);
  let lastTime;
  const S={id:'hanky',gaze:0,eye:0,dist:0};
  const eye=new THREE.Vector3();
  return (time,kid,crouched,seat,camera)=>{
    const up=seat && (seat.faceMe || seat.turned);
    const half=seat && !up && seat.forceFrame===3;
    const beat=Math.floor(time*11)/11;
    const phase=kid?.walking ? Math.floor(kid.phase*11)/11*Math.PI : 0;
    const stride=Math.sin(phase);
    cloth.visible=!!kid?.hk && !crouched && !seat;
    b.turn('shoulderL',0,0,seat?0:-.09);
    b.turn('spine',seat ? (up ? .14 : .24) : (crouched ? .32 : .16),half ? .16 : .04*stride,seat ? -.03 : -.05);
    b.turn('chest',seat ? (up ? .08 : .16) : (crouched ? .48 : .1),half ? .14 : 0,crouched ? .03 : -.03);
    if(seat){
      hip.position.y=.392;
      b.turn('neck',up?-.10:half ? .12:.30,half ? .28:0,.05);
      b.turn('head',up?-.16:half ? .14:.5,half ? .36:0,-.08);
    }else if(crouched){
      hip.position.y=.74;
      b.turn('neck',.03,0,.08);
      b.turn('head',.05+.025*Math.sin(beat*2.3),.014*Math.sin(time*19),-.14+.012*Math.cos(time*17.3));
    }else{
      hip.position.y=.84-.035*Math.max(0,stride);
      b.turn('neck',.20,0,.06);
      b.turn('head',.34+.02*Math.sin(beat*2.1),.01*Math.sin(time*18),-.11);
    }
    for(const side of ['L','R']){
      const left=side==='L',s=left?1:-1;
      const leg=seat ? V(s*.108,.087,.38) : V(s*.103,.087, crouched ? .073:(left ? .202:.118)*stride-.02);
      b.limb('upperLeg'+side,'lowerLeg'+side,'foot'+side,leg,V(.13*s,0,1));
      b.face('foot'+side,0,.105*s,0);
      if(left){
        b.turn('upperArmL',-.12,seat?-.46:-.11,-1.22);
        continue;
      }
      const knee=b.at('lowerLeg'+side);
      const wrist=seat ? knee.add(V(.037*s,.108,-.053)) :
        b.at('upperArm'+side).add(V((left ? .091 : .145)*s,-.412,crouched ? .078:.045+.048*s*stride));
      b.limb('upperArm'+side,'lowerArm'+side,'hand'+side,wrist,V(.42*s,-.48,-1));
      const dir=b.at('hand'+side).sub(b.at('lowerArm'+side)).normalize();
      b.hand(side,dir,seat ? V(0,-1,0) : V(-s,0,.22));
      b.fingers(side,!left && cloth.visible ? 1.04:.27,.056);
    }
    rig.root.updateMatrixWorld(true);
    camera.getWorldPosition(eye);
    rig.ch.modelPivot.worldToLocal(eye);
    S.dist=kid?.phase||0;
    S.whisper=.42+.45*Math.abs(Math.sin(time*18.5));
    S.jaw=crouched ? .32:up ? .22:.07;
    const dt=lastTime==null ? 0 : time-lastTime;
    lastTime=time;
    rig.updateSurface({b,S,eye,now:time,dt:Math.max(dt,0),reset:dt<0||dt>.15,m:{speed:kid?.walking?1:0}});
  };
}
