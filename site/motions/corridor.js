// The host owns collision, speed and position. Animate the actual chase skeleton in place.
export function driveWraith(action,monsterRig,state,dt,nowSec,dist3D) {
  const m=state.monster;
  const id = m.whisper ? 'gonjiam_whisper_spasm' : m.screamPoseTimer > 0 || (m.mode === 'chase' && dist3D < 2.95) || monsterRig.blinkCooldown>3.15
    ? 'blackout_blink_lunge'
    : monsterRig.freezeStareTimer>0.001 || m.speed<0.06 ? 'dead_stillness' : 'butoh_limp_drag';
  action.frame('wraith',id,()=>{
      const ch = monsterRig.ch;
      const hi = ch.boneIndexByName.hips;

      // 11 Hz Stop-Motion Pose Quantization (`butoh_limp_drag`)
      const qSec = Math.floor(nowSec * 11.0) / 11.0;
      const qPh = (m.animPhase ?? 0) - (nowSec-qSec) * Math.max(0,m.speed) * (m.onStairs?3.2:2.35);
      // A short advancing step and a much longer trailing drag.
      const s1 = Math.sin(qPh+0.51*Math.sin(qPh));
      if (monsterRig.poseId !== id) {
        monsterRig.poseId = id;
        monsterRig.poseTime = 0;
        monsterRig.from = monsterRig.from || ch.bones.map(b=>b.quaternion.clone());
        monsterRig.hipFrom = ch.bones[hi].position.clone();
        ch.bones.forEach((b,i)=>monsterRig.from[i].copy(b.quaternion));
        monsterRig.blend = monsterRig.initialized ? 0 : 1;
        monsterRig.initialized = true;
      }

      monsterRig.poseTime += dt;
      const age=monsterRig.poseTime;
      const ramp=(a,b)=>{
        const t=Math.max(0,Math.min(1,(age-a)/(b-a)));
        return t*t*(3-2*t);
      };
      const whisper=id==='gonjiam_whisper_spasm'?ramp(0.05,0.48):0;
      const isCloseClutch = id === 'blackout_blink_lunge';
      const grip=isCloseClutch?ramp(.18,.51)*(1-.32*ramp(.78,1.18)):0;
      const twitch=Math.sin(qSec*5.2);
      for(const side of ['L','R']){
        const sign=side==='R'?1:-1;
        const squeeze=side==='R'?grip:0;
        ch.setBoneCharEuler('hand'+side,0.12+0.08*twitch+2.72*squeeze,0.05,-sign*(0.16+0.23*squeeze));
        for(const [finger,curl] of [['index',.21],['mid',.28],['ring',.38],['little',.47]]){
          ch.setBoneCharEuler(finger+'1'+side,0,0,sign*(curl+0.45*squeeze));
          ch.setBoneCharEuler(finger+'2'+side,0,0,sign*(curl+0.81*squeeze));
        }
        ch.setBoneCharEuler('thumb1'+side,0.22,sign*0.24,sign*0.24);
      }
      const isFrozenStare = id === 'dead_stillness' || id === 'gonjiam_whisper_spasm';

      // 19 Hz `gonjiam_whisper_spasm`
      const spasmWindow = (Math.sin(nowSec * 6.7) * Math.cos(nowSec * 11.3) > 0.32) ? 1.0 : 0.22;
      const whisperTwitch = id === 'gonjiam_whisper_spasm' ? 0.12 + whisper*(0.29 + 0.56 * Math.abs(Math.sin(nowSec * Math.PI * 19)) * spasmWindow) : 0.09;
      const wantRattle = (m.screamPoseTimer > 0 || isCloseClutch) ? 0.92 : 0.0;
      monsterRig.screamBlend += (wantRattle - monsterRig.screamBlend) * Math.min(1, dt * 11.0);
      const scr = monsterRig.screamBlend;
      ch.setFacialHorrorMorph(whisperTwitch * (1.0 - scr * 0.55), scr);

      const microTremor = Math.sin(nowSec * 119.38) * (id === 'gonjiam_whisper_spasm' ? 0.068 * spasmWindow : 0.003);
      ch.setBoneCharEuler('footL', 0,0,0);
      ch.setBoneCharEuler('footR', 0,0,0);
      ch.setBoneCharEuler('shoulderL', 0,0,0);
      ch.setBoneCharEuler('shoulderR', 0,0,0);
      const toCamYaw = Math.atan2(state.px - m.x, state.pz - m.z) - m.yaw;
      const wrappedCamYaw = Math.atan2(Math.sin(toCamYaw), Math.cos(toCamYaw));
      const headTrackYaw = Math.max(-0.62, Math.min(0.62, wrappedCamYaw * 0.94));

      if (m.onStairs) {
        const climbLurch = Math.max(0, s1) * 0.055;
        ch.bones[hi].position.set(ch.restPos[hi].x - 0.018, ch.restPos[hi].y * 0.72 + climbLurch, ch.restPos[hi].z - 0.08);
        ch.setBoneCharEuler('hips', 0.34, s1 * 0.09, -0.07);
        ch.setBoneCharEuler('spine', 0.32, -s1 * 0.07, -0.06);
        ch.setBoneCharEuler('chest', 0.26, -s1 * 0.06, -0.05);
        ch.setBoneCharEuler('neck', -0.42, headTrackYaw * 0.45, 0.14);
        ch.setBoneCharEuler('head', -0.24, headTrackYaw, -0.22 + microTremor);
        const legL = Math.max(-0.45, s1 * 0.82), legR = Math.min(0.35, -s1 * 0.52);
        ch.setBoneCharEuler('upperLegL', -0.78 + legL, 0.08, -0.05);
        ch.setBoneCharEuler('lowerLegL', 1.05 - Math.max(0, legL) * 0.40, 0, 0);
        ch.setBoneCharEuler('upperLegR', -0.62 + legR, -0.10, 0.08);
        ch.setBoneCharEuler('lowerLegR', 0.92 - Math.max(0, legR) * 0.30, 0, 0);
        ch.setBoneCharEuler('upperArmL', -0.45 - legL * 0.25, 0.06, -1.34);
        ch.setBoneCharEuler('lowerArmL', -0.18, -0.22, 0.04);
        ch.setBoneCharEuler('upperArmR', -0.62 - legR * 0.28, -0.06, 1.30);
        ch.setBoneCharEuler('lowerArmR', -0.24, 0.28, -0.04);
      } else if (isFrozenStare) {
        ch.bones[hi].position.set(ch.restPos[hi].x - 0.012, ch.restPos[hi].y * 0.985, ch.restPos[hi].z);
        ch.setBoneCharEuler('hips', 0.02, 0, -0.035);
        ch.setBoneCharEuler('spine', 0.06, 0, -0.045);
        ch.setBoneCharEuler('chest', 0.07+0.11*whisper, -0.07*whisper, -0.04-0.055*whisper);
        ch.setBoneCharEuler('neck', 0.14-0.16*whisper, headTrackYaw * 0.4, 0.08-0.19*whisper);
        ch.setBoneCharEuler('head', 0.16 - scr * 0.14 - (id === 'gonjiam_whisper_spasm' ? 0.22*ramp(0,0.22) : 0), headTrackYaw, -0.18 + microTremor + 0.11*ramp(.42,.86)*(1-whisper));
        ch.setBoneCharEuler('upperLegL', -0.03, 0.04, -0.02);
        ch.setBoneCharEuler('lowerLegL', 0.06, 0, 0);
        ch.setBoneCharEuler('upperLegR', 0.05, -0.08, 0.05);
        ch.setBoneCharEuler('lowerLegR', 0.14, 0, 0);
        ch.setBoneCharEuler('shoulderL', 0, 0, -0.09);
        ch.setBoneCharEuler('upperArmL', 0.12, 0.04, -1.22);
        ch.setBoneCharEuler('lowerArmL', -0.05, -0.08, 0.02);
        ch.setBoneCharEuler('shoulderR', 0, 0, 0.03);
        ch.setBoneCharEuler('upperArmR', -0.06, -0.04, 1.18);
        ch.setBoneCharEuler('lowerArmR', -0.06, 0.10, -0.02);
      } else {
        const isChase = (m.mode === 'chase');
        const lurchStep = Math.max(0, s1);
        const dragTrail = Math.max(0, -s1);
        // Load through the hips before the shoulder leads, then soften the elbow.
        const load=ramp(0,0.15)-ramp(0.16,0.43);
        const reach=ramp(0.14,0.42)-0.24*ramp(0.52,0.95)-0.26*ramp(0.91,1.35);
        const sinkY = isCloseClutch ? 0.935-0.085*load-0.04*reach : (isChase ? 0.93 : 0.975);
        const limpDrop = lurchStep * (isChase ? 0.074 : 0.064);
        ch.bones[hi].position.set(
          ch.restPos[hi].x - 0.022 + lurchStep * 0.063,
          ch.restPos[hi].y * sinkY - limpDrop,
          ch.restPos[hi].z
        );
        const fwdHunch = isCloseClutch ? 0.16+0.27*reach : (isChase ? 0.24 : 0.18)+0.14*lurchStep;
        const lateralList = -0.10 - lurchStep * 0.15 + 0.08*dragTrail;
        ch.setBoneCharEuler('hips', fwdHunch * 0.4, s1 * 0.08, lateralList * 0.5);
        ch.setBoneCharEuler('spine', fwdHunch * 0.5, -s1 * 0.06, lateralList * 0.6);
        ch.setBoneCharEuler('chest', fwdHunch * 0.55, -s1 * 0.07, lateralList * 0.5);
        ch.setBoneCharEuler('neck', 0.10 - fwdHunch * 0.5, headTrackYaw * 0.45, 0.11);
        const headTilt = (Math.sin(qSec * 1.9) > 0.62 ? 0.38 : -0.27) + microTremor;
        ch.setBoneCharEuler('head', (isCloseClutch ? -0.16 : 0.14), headTrackYaw, headTilt);

        const strideL = (isChase ? 0.62 : 0.38) * (-s1);
        const dragR = (isChase ? 0.34 : 0.20) * s1 + 0.18;
        ch.setBoneCharEuler('upperLegL', strideL - 0.10, 0.05, -0.03);
        ch.setBoneCharEuler('lowerLegL', 0.22 + lurchStep * 0.58, 0, 0);
        ch.setBoneCharEuler('footL', -0.10 + s1 * 0.16, 0, 0);
        ch.setBoneCharEuler('upperLegR', dragR, -0.10, 0.06);
        ch.setBoneCharEuler('lowerLegR', 0.14 + dragTrail * 0.22, 0, 0);
        ch.setBoneCharEuler('footR', 0.24 + dragTrail * 0.18, 0, 0);

        const pendulumL = Math.sin(qPh - 0.85) * (isChase ? 0.24 : 0.19);
        ch.setBoneCharEuler('shoulderL', 0, 0, -0.10);
        ch.setBoneCharEuler('upperArmL', 0.16 + pendulumL, 0.06, -1.12 + 0.18*lurchStep);
        ch.setBoneCharEuler('lowerArmL', -0.08, -0.12, 0.04);

        if (isCloseClutch) {
          ch.setBoneCharEuler('shoulderR', 0, -0.20*ramp(0.09,0.3), 0.08);
          ch.setBoneCharEuler('upperArmR', -0.14 - 1.24*reach + microTremor * 1.5, 0.06+0.24*grip, 1.42);
          ch.setBoneCharEuler('lowerArmR', -0.52+0.30*reach-0.22*load, 0.42, -0.12);
        } else {
          const pendulumR = -Math.sin(qPh - 1.05) * (isChase ? 0.14 : 0.07);
          ch.setBoneCharEuler('shoulderR', 0, 0, 0.04);
          ch.setBoneCharEuler('upperArmR', -0.11 + pendulumR, -0.05, 1.11 - 0.23*dragTrail);
          ch.setBoneCharEuler('lowerArmR', -0.09, 0.14, -0.03);
        }
      }

      const hairDrag = Math.min(0.32, m.speed * 0.055);
      ['hairBackL', 'hairBackC', 'hairBackR'].forEach((hn, idx) => {
        ch.setBoneCharEuler(hn, hairDrag + Math.sin(qSec * 2.4 + idx) * 0.035, 0, Math.cos(qSec * 1.9 + idx) * 0.025);
      });
      ['hairSideL', 'hairSideR', 'hairFrontL', 'hairFrontC', 'hairFrontR'].forEach((hn, idx) => {
        ch.setBoneCharEuler(hn, hairDrag * 0.35 + Math.sin(qSec * 2.2 + idx) * 0.03, 0, -0.04 + Math.cos(qSec * 2.1 + idx) * 0.025);
      });
      monsterRig.blend = Math.min(1,monsterRig.blend+dt/0.17);
      if (monsterRig.blend < 1) {
        const t=monsterRig.blend;
        const old=1-t*t*(3-2*t);
        ch.bones.forEach((bone,i)=>bone.quaternion.slerp(monsterRig.from[i],old));
        ch.bones[hi].position.lerp(monsterRig.hipFrom,old);
      }
  });
}

// The paper moves to the opposite side of the camera in even-numbered
// rooms. Solve the host's wrist in desk coordinates, with the elbow low.
export function guideHostHand(T,host,dir,progress,tremor){
  const bone=name=>host.bones[host.boneIndexByName[name]];
  const upper=bone('upperArmR'),lower=bone('lowerArmR'),hand=bone('handR');
  const world=b=>b.getWorldPosition(new T.Vector3());
  const shoulder=world(upper),a=shoulder.distanceTo(world(lower)),b=world(lower).distanceTo(world(hand));
  const target=host.root.parent.localToWorld(new T.Vector3(.14+.18*progress,.801+tremor*.12,dir*2.60));
  const forward=target.sub(shoulder),d=Math.min(forward.length(),a+b-.004);
  forward.normalize();
  const along=(a*a+d*d-b*b)/(2*d);
  const bend=new T.Vector3(-dir,-1,-dir*.38);
  bend.addScaledVector(forward,-bend.dot(forward)).normalize();
  const elbow=shoulder.clone().addScaledVector(forward,along).addScaledVector(bend,Math.sqrt(a*a-along*along));
  function point(joint,child,to){
    const origin=world(joint),q=joint.getWorldQuaternion(new T.Quaternion());
    const delta=new T.Quaternion().setFromUnitVectors(world(child).sub(origin).normalize(),to.sub(origin).normalize());
    joint.quaternion.copy(joint.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(delta).multiply(q));
  }
  point(upper,lower,elbow);
  point(lower,hand,shoulder.addScaledVector(forward,d));
  point(hand,bone('mid1R'),world(hand).add(new T.Vector3(0,-.016,dir*.07)));
}
