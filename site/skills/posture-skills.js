// Segmented Posture & Chair Manipulation Skills (Spec §4.3, §9.2, §10):
//   clear_seat_space, stand_up, sit_down, crouch, rise_from_crouch, turn_to, lean_to, move_chair
// Every skill decomposes explicitly into Entry -> Breakdowns (中割) -> Terminal Committed State.
import * as THREE from 'three';
import { seatReturn } from '../motions/seat-return.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

function mix(a, b, k) {
  return a + (b - a) * k;
}

function shortestAngle(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Keep palms in desk coordinates while the pelvis moves with the chair.
const phase = (u,a,b) => ease.io(clamp((u-a)/(b-a),0,1));

function brace({world,legIk,P}, weight, sideOnly=null) {
  const desk=world.perf.env.cfg.desk, edge=desk.front-desk.depth;
  if (Math.abs(legIk.rootPos.x-desk.x)>desk.width/2-0.2 ||
      Math.abs(legIk.rootPos.z-edge)>0.65 || Math.cos(legIk.rootYaw)<0.8) return;
  P.hl.body=0.055;
  for (const [side,sign] of [['L',1],['R',-1]]) {
    if ((sideOnly && side!==sideOnly) || (side==='R' && P.penHeld>0.5)) continue;
    const h=P[side];
    const anchor=new V3(desk.x+sign*0.19,desk.top+0.003,edge+0.013);
    const arc=Math.sin(Math.PI*weight);
    h.pos.lerp(anchor,weight);
    h.pos.y+=0.062*arc;
    h.pos.x+=sign*0.028*arc;
    h.a1='f'; h.a2='p';
    h.d1.lerp(new V3(-sign*0.15,-0.02,1),weight).normalize();
    h.d2.lerp(new V3(0,-1,0),weight).normalize();
    h.pole.lerp(new V3(sign*0.62,-0.52,-0.65),weight);
    h.eff='palm'; h.grip='desk_brace'; h.hl=0.027;
    P['sh'+side].x-=0.082*weight;
  }
}

// 右手借力，左手沿桌面收放，视线随头部转向。
function lightSupport(ctx, weight, fold) {
  brace(ctx, weight, 'R');
  const { P, legIk } = ctx;
  P.eyeSoft = .075;
  const wrist = new V3(.17, legIk.pelvisHeight + .09, .33)
    .applyAxisAngle(new V3(0,1,0),legIk.rootYaw).add(legIk.rootPos);
  wrist.y = Math.max(ctx.world.perf.env.cfg.desk.top + .035, wrist.y);
  P.L.pos.lerp(wrist,fold);
  P.L.pole.lerp(new V3(.42,-.78,-.48),fold);
  P.L.d1.lerp(new V3(-.32,-.1,.94),fold).normalize();
  P.L.d2.lerp(new V3(0,-1,0),fold).normalize();
  if (fold > .5) P.L.grip='rest';
  P.lean.y -= .15*fold;
  P.lean.z += .063*fold;
  P.head.z -= .068*fold;
}

function incline(P,legIk,pitch,lean) {
  legIk.pelvisPitch=pitch;
  P.lean.x=lean;
  P.hl.body=0.055;
  P.hl.head=0.072;
  P.hl.gazeHead=0.08;
  P.headFollow=0.56;
  P.gaze.set(0,0.82,0.28);
  P.head.x=-0.16*(lean+pitch);
}

export function registerPostureSkills(registry) {
  registry.register({
    id: 'standing_stretch', category: 'posture', zh: '站稳后伸展双肩',
    resources: ['arm.L','arm.R','hand.L','hand.R','torso','gaze'],
    cancelPolicy: 'at_safe_point', timeout: 6,
    preconditions: ({world}) => ({ok:world.actor.posture === 'standing'}),
    breakdowns: [{
      id: 'reach', nominalDur: 3.8, minDur: 3.2,
      drive({P,legIk},u) {
        const up = offset => ease.io(clamp((u-offset)/0.36,0,1)) * ease.io(clamp((1-u-offset)/0.34,0,1));
        P.gaze.set(0,1.5+0.6*up(0),1.4);
        P.lean.x -= 0.12*up(0.06);
        for (const [side,sign] of [['L',1],['R',-1]]) {
          const k=up(side==='L'?0.03:0.06);
          const arc=Math.sin(Math.PI*k);
          P[side].pos.copy(legIk.localToWorld(sign*(0.21-0.10*k+0.34*arc),legIk.pelvisHeight-0.04+1.02*k,0.05+0.18*arc));
          P[side].d1.set(sign*arc,2*k-1,0.1).normalize();
          P[side].grip='relaxed';
        }
      },
    }],
    terminal:{stabilityTicks:2,predicate:()=>true,commit({emitFact}){emitFact('stretched',{});}},
  });
  // 1. C04: clear_seat_space — slides chair back while seated if legroom to desk is tight
  registry.register({
    id: 'clear_seat_space',
    category: 'posture',
    zh: '调整座椅留出站起空间（收脚→蹬地退椅→稳固）',
    capabilities: ['legsAndFeet', 'spineAndPelvis'],
    resources: (args) => ['arm.L', 'arm.R', 'hand.L', 'hand.R', 'root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', `object.${args.chair || 'chair_01'}`],
    cancelPolicy: 'recover_before_stop',
    timeout: 4.0,
    preconditions({ world, args }) {
      if (world.actor.posture !== 'seated') return { ok: false, reason: 'must_be_seated' };
      const ch = world.getObject(args.chair || 'chair_01');
      if (!ch) return { ok: true, alreadySatisfied: true };
      if (world.isChairClearForStand(ch.id)) return { ok: true, alreadySatisfied: true };
      return { ok: true };
    },
    onEntry({ world, state, args, legIk }) {
      const ch = world.getObject(args.chair || 'chair_01');
      const deskRear = world.perf.env.cfg.desk.front - world.perf.env.cfg.desk.depth;
      state.chair = ch;
      state.z0 = ch.pos.z;
      state.zTarget = Math.min(ch.pos.z, deskRear - 0.55);
      state.rootZ0 = legIk.rootPos.z;
      state.footLZ0 = legIk.feet.L.solePos.z;
      state.footRZ0 = legIk.feet.R.solePos.z;
    },
    breakdowns: [
      {
        id: 'B1_plant_feet_brace',
        label: '中割1：双脚蹬地与双手扶椅准备',
        nominalDur: 0.68,
        drive({ world, P, legIk, state }, u) {
          const k = ease.io(u);
          P.hl.head=0.09;
          P.gaze.set(-0.56,0.63,-0.27);
          P.head.y -= 0.24 * Math.sin(Math.PI*u);
          P.lean.x = mix(0.15, 0.22, k);
          brace({world, legIk, P}, ease.io(clamp((u - 0.17) / 0.83, 0, 1)));
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.z = mix(state.footLZ0, state.z0 + 0.24, k);
          legIk.feet.R.solePos.z = mix(state.footRZ0, state.z0 + 0.24, k);
        },
        onExit({ legIk }) {
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
      {
        id: 'B2_push_slide_chair',
        label: '中割2：蹬地后滑座椅留出起身净空',
        safeInterrupt: false,
        nominalDur: 0.78,
        drive({ world, legIk, state, P }, u) {
          const k = ease.io(u);
          const desiredZ = mix(state.z0, state.zTarget, k);
          const dz = desiredZ - state.chair.pos.z;
          if (Math.abs(dz) > 1e-5) {
            const res = state.chair.tryTranslate(0, dz, world.getNavigationObstacles([state.chair.id]));
            if (!res.ok) state.blockErr = res.reason;
          }
          legIk.rootPos.z = state.chair.pos.z + 0.02 + 0.045*k;
          incline(P,legIk,0.26*k,0.22+0.12*k);
          brace({world, legIk, P}, 1);
        },
        checkError({ state }) {
          return state.blockErr || null;
        },
      },
      {
        id: 'B3_settle_feet',
        label: '中割3：双脚跟进回位稳固',
        nominalDur: 0.62,
        drive({ world, P, legIk, state }, u) {
          brace({world, legIk, P}, 1);
          incline(P,legIk,0.26,0.34);
          for (const [side,sign] of [['L',1],['R',-1]]) {
            const step=side==='L'?phase(u,0,0.48):phase(u,0.5,1);
            legIk.unlockFoot(side);
            legIk.feet[side].solePos.set(state.chair.pos.x+0.078*sign,Math.sin(Math.PI*step)*0.02,
              mix(state.z0+0.24,state.chair.pos.z+0.26,step));
          }
        },
        onExit({ legIk }) {
          legIk.feet.L.solePos.y = 0;
          legIk.feet.R.solePos.y = 0;
          legIk.lockFoot('L');
          legIk.lockFoot('R');
        },
      },
    ],
    terminal: {
      stabilityTicks: 2,
      holdDrive(ctx) { incline(ctx.P,ctx.legIk,0.26,0.34); brace(ctx,1); },
      predicate: ({ world, state }) => world.isChairClearForStand(state.chair.id),
      commit({ addEffect, emitFact, state }) {
        addEffect('chair_space_cleared');
        emitFact('chair_cleared', { chairPos: state.chair.pos.toArray().map((v) => Number(v.toFixed(3))) });
      },
    },
  });

  // 2. C05: stand_up — Seated -> B1 tuck feet -> B2 lean forward & liftoff -> B3 hip/knee extension -> Standing
  registry.register({
    id: 'stand_up',
    category: 'posture',
    zh: '起身站立（收脚蓄力 → 前倾离座 → 伸髋伸膝展体）',
    capabilities: ['legsAndFeet', 'spineAndPelvis'],
    resources: ['arm.L', 'arm.R', 'hand.L', 'hand.R', 'root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R'],
    cancelPolicy: 'at_safe_point',
    timeout: 4.5,
    preconditions({ world }) {
      if (world.actor.posture === 'standing') return { ok: true, alreadySatisfied: true };
      if (world.actor.posture !== 'seated') return { ok: false, reason: 'invalid_entry_posture' };
      if (!world.legIk.enabled) return { ok: false, reason: 'full_body_fixture_required' };
      return { ok: true };
    },
    onEntry({ world, legIk, bodyProfile, state }) {
      world.actor.posture = 'transition';
      state.startY = legIk.pelvisHeight;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.startZ = legIk.rootPos.z;
      const chair = world.getObject('chair_01');
      state.chair = chair;
      // Place support feet slightly under knees so COM projects directly between ankles at liftoff
      state.standZ = legIk.rootPos.z + 0.195;
      state.footL0 = legIk.feet.L.solePos.clone();
      state.footR0 = legIk.feet.R.solePos.clone();
      state.footLTarget = new V3(legIk.rootPos.x + 0.088, 0, state.standZ);
      state.footRTarget = new V3(legIk.rootPos.x - 0.088, 0, state.standZ);
    },
    breakdowns: [
      {
        id: 'B1_tuck_feet',
        label: '中割1：双脚回收至重心支撑位，右手轻扶借力',
        nominalDur: 0.42,
        drive({ world, P, legIk, state }, u) {
          const k = ease.io(u);
          legIk.unlockFoot('L');
          legIk.unlockFoot('R');
          legIk.feet.L.solePos.lerpVectors(state.footL0, state.footLTarget, k);
          legIk.feet.L.solePos.y = 0;
          legIk.feet.R.solePos.lerpVectors(state.footR0, state.footRTarget, k);
          legIk.feet.R.solePos.y = 0;
          incline(P,legIk,0.26+0.10*k,0.34+0.045*k);
          brace({world,legIk,P},1-k,'L');
          lightSupport({world,legIk,P},1,k);
        },
        onExit({ legIk, state }) {
          legIk.lockFoot('L', state.footLTarget);
          legIk.lockFoot('R', state.footRTarget);
        },
      },
      {
        id: 'B2_lean_liftoff',
        label: '足底接重，前倾后离座',
        safeInterrupt:false, nominalDur:0.82,
        drive(ctx,u) {
          const {world,P,legIk,state}=ctx;
          const k=phase(u,0,1);
          legIk.rootPos.z=mix(state.startZ,state.standZ,k);
          legIk.pelvisHeight=mix(state.startY,state.standY,0.59*phase(u,0.21,1));
          incline(P,legIk,0.36+0.25*k,0.385+0.06*k);
          lightSupport(ctx,1,1);
          if (u>0.36 && state.chair?.occupiedBy==='actor') {
            state.chair.occupiedBy=null;
            world.actor.supports.delete('chair_01');
          }
        },
      },
      {
        id:'B3_extend_stabilize',
        label:'双膝伸展，右手仍搭着桌沿，确认脚下站稳',
        safeInterrupt:false, nominalDur:0.7,
        drive(ctx,u) {
          const {legIk,state,P}=ctx;
          legIk.pelvisHeight=mix(state.startY,state.standY,0.59+0.41*phase(u,0,0.78));
          const rise=phase(u,0.05,0.95);
          incline(P,legIk,0.61-0.078*rise,0.445-0.045*rise);
          lightSupport(ctx,1,1);
        },
        guard({rig,state}) {
          return rig.nb('hips').getWorldPosition(new V3()).y>state.standY-0.018;
        },
      },
      {
        id:'B4_unload_palms',
        label:'重心留在双脚，右手离桌，手臂自然垂下',
        nominalDur:0.85,
        drive(ctx,u) {
          const {P,legIk}=ctx;
          const straighten=phase(u,0.05,0.96);
          incline(P,legIk,0.532*(1-straighten),mix(0.4,0.03,straighten));
          P.gaze.lerp(new V3(0,1.4,1.5),phase(u,0,0.58));
          lightSupport(ctx,1-phase(u,.03,.86),1-phase(u,.12,.96));
        },
      },
    ],
    terminal: {
      stabilityTicks: 4,
      predicate({ rig, legIk, state }) {
        const hipsY = rig.nb('hips').getWorldPosition(new V3()).y;
        const footSlipOk = legIk.observed.L.slipM <= 0.02 && legIk.observed.R.slipM <= 0.02;
        return Math.abs(hipsY - state.standY) <= 0.035 && footSlipOk;
      },
      commit({ world, legIk, state, addEffect, emitFact }) {
        world.actor.posture = 'standing';
        world.actor.torsoLean.set(0.03, 0, 0);
        world.actor.supports = new Set(['foot.L', 'foot.R']);
        legIk.pelvisHeight = state.standY;
        addEffect('stood_up');
        emitFact('posture_standing', {
          pelvisY: Number(rigPelvisY(world.rig).toFixed(3)),
          rootPos: legIk.rootPos.toArray().map((v) => Number(v.toFixed(3))),
        });
      },
    },
    cleanup({ world, legIk, state }, { completed }) {
      legIk.pelvisPitch=0;
      if (!completed && world.actor.posture === 'transition') {
        if (legIk.sPelvisY.x > (state.startY + state.standY) * 0.5) {
          world.actor.posture = 'standing';
          legIk.pelvisHeight = state.standY;
        } else {
          world.actor.posture = 'seated';
          legIk.pelvisHeight = state.startY;
        }
      }
    },
  });

  // 3. C17: sit_down — Standing -> B1 align seat -> B2 flex knees/hips descend -> B3 settle on seat anchor
  registry.register({
    id: 'sit_down',
    category: 'posture',
    zh: '对齐落座（站位校准 → 屈膝屈髋下降 → 座面承重回正）',
    capabilities: ['legsAndFeet', 'spineAndPelvis'],
    resources: (args) => ['arm.L', 'arm.R', 'hand.L', 'hand.R', 'root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R', `object.${args.chair || 'chair_01'}`],
    cancelPolicy: 'at_safe_point',
    timeout: 7.0,
    preconditions({ world, args }) {
      if (world.actor.posture === 'seated') return { ok: true, alreadySatisfied: true };
      if (world.actor.posture !== 'standing') return { ok: false, reason: 'must_be_standing' };
      const chair = world.getObject(args.chair || 'chair_01');
      if (!chair) return { ok: false, reason: 'chair_not_found' };
      const approach = chair.computeSitApproachStance();
      const dist = Math.hypot(world.legIk.rootPos.x - approach.pos.x, world.legIk.rootPos.z - approach.pos.z);
      if (dist > 0.44) return { ok: false, reason: 'too_far_from_chair' };
      return { ok: true };
    },
    onEntry({ world, legIk, args, state }) {
      const chair = world.getObject(args.chair || 'chair_01');
      state.chair = chair;
      state.approach = chair.computeSitApproachStance();
      state.seatAnchor = chair.getAffordanceWorld('seat').pos;
      state.startPos = legIk.rootPos.clone();
      state.startYaw = legIk.rootYaw;
      state.startY = legIk.pelvisHeight;
      state.chairZ0 = chair.pos.z;
      state.feet={L:legIk.feet.L.solePos.clone(),R:legIk.feet.R.solePos.clone()};
      world.actor.posture = 'transition';
    },
    breakdowns: [
      {
        id:'B1_align_seat',
        label:'目光先到，侧头确认椅面，调整站位',
        nominalDur:1.08,
        drive({P,legIk,state},u) {
          const k=phase(u,0.06,0.78);
          const look=phase(u,0,0.33)*(1-phase(u,0.60,1));
          P.hl.head=0.068; P.hl.gazeHead=0.06; P.hl.body=0.08;
          P.headFollow=0.0;
          P.gaze.copy(state.seatAnchor).add(new V3(-0.21,0,0));
          P.head.y=-0.98*look;
          P.head.x=0.38*look;
          P.lean.y=-0.32*look;
          legIk.rootPos.lerpVectors(state.startPos,state.approach.pos,k);
          legIk.rootYaw=state.startYaw+shortestAngle(state.startYaw,state.approach.yaw)*k;
          for (const [side,sign] of [['L',1],['R',-1]]) {
            const step=side==='L'?phase(u,0.08,0.45):phase(u,0.46,0.83);
            legIk.unlockFoot(side);
            const foot=legIk.feet[side];
            const dest=state.approach.pos.clone().add(new V3(sign*0.09*Math.cos(state.approach.yaw),0,-sign*0.09*Math.sin(state.approach.yaw)));
            foot.solePos.lerpVectors(state.feet[side],dest,step);
            foot.solePos.y=0.022*Math.sin(step*Math.PI);
            foot.yaw=legIk.rootYaw;
          }
        },
        onExit({legIk}) { legIk.lockFoot('L'); legIk.lockFoot('R'); },
      },
      {
        id:'B2_find_edge',
        label:'先俯身，右手找到桌沿，左手落向桌面',
        nominalDur:1.00,
        drive(ctx,u) {
          const {P,legIk}=ctx;
          const {R,L,lean:pitch}=seatReturn.hands(u);
          incline(P,legIk,0.60*pitch,0.03+0.42*pitch);
          lightSupport(ctx,R,L);
        },
      },
      {
        id:'B3_flex_descend',
        label:'右手不动，髋先后送，再缓慢屈膝坐实',
        safeInterrupt:false, nominalDur:1.23,
        drive(ctx,u) {
          const {P,legIk,state}=ctx;
          const {back:k,down}=seatReturn.descend(u);
          legIk.rootPos.lerpVectors(state.approach.pos,state.seatAnchor,k);
          legIk.rootPos.y=0;
          legIk.rootPos.z+=0.045*k;
          legIk.pelvisHeight=mix(state.startY,state.seatAnchor.y,down);
          incline(P,legIk,0.60-0.29*k,0.45-0.11*k);
          lightSupport(ctx,1,1);
        },
      },
      {
        id:'B4_settle_pull_in',
        label:'椅面接重后，双脚分次前移带椅靠桌',
        nominalDur:1.22,
        drive(ctx,u) {
          const {world,P,legIk,state}=ctx;
          state.chair.occupiedBy='actor';
          const {pull,dip}=seatReturn.settle(u);
          const k=ctx.args.stayBack ? 0 : pull;
          const nearDesk=Math.abs(state.chair.pos.x)<0.25 && state.chairZ0< -0.24;
          const targetZ=nearDesk?mix(state.chairZ0,-0.22,k):state.chairZ0;
          state.chair.tryTranslate(0,targetZ-state.chair.pos.z,world.getNavigationObstacles([state.chair.id]));
          const anchor=state.chair.getAffordanceWorld('seat').pos;
          legIk.rootPos.set(anchor.x,0,anchor.z+0.045*(1-pull));
          legIk.pelvisHeight=anchor.y-0.009*dip;
          for (const [side,sign] of [['L',1],['R',-1]]) {
            // Slide a few centimetres ahead of the seat. Reaching the final
            // position before the chair moves forces the knee straight.
            const step=side==='L'?phase(u,0.17,0.77):phase(u,0.31,0.90);
            const forward=0.31+(nearDesk?-0.22-state.chairZ0:0);
            const fz=mix(0.33,forward,step);
            legIk.unlockFoot(side);
            legIk.feet[side].solePos.set(anchor.x+0.08*sign*Math.cos(state.chair.yaw)+fz*Math.sin(state.chair.yaw),
              0,state.chairZ0-0.08*sign*Math.sin(state.chair.yaw)+fz*Math.cos(state.chair.yaw));
          }
          incline(P,legIk,0.31*(1-k),0.34-0.19*k+0.045*dip);
          lightSupport(ctx,1,1);
        },
        onExit({legIk,world}) {
          legIk.lockFoot('L'); legIk.lockFoot('R');
          world.actor.posture='seated';
          world.actor.torsoLean.set(0.15,0,0);
        },
      },
      {
        id:'B5_hands_back',
        label:'低头找到笔，松开桌沿回到纸面',
        nominalDur:0.5,
        drive(ctx,u) {
          ctx.P.gaze.copy(ctx.rig.penRest.pos);
          if (ctx.args.stayBack) { lightSupport(ctx,1,1); return; }
          const {L,R}=seatReturn.free(u);
          lightSupport(ctx,1-R,1-L);
        },
      },
    ],
    cleanup({legIk}) { legIk.pelvisPitch=0; },
    terminal: {
      stabilityTicks: 6,
      predicate({ rig, state }) {
        const anchor = state.chair.getAffordanceWorld('seat').pos;
        const hipsW = rig.nb('hips').getWorldPosition(new V3());
        return hipsW.distanceTo(anchor) <= 0.032;
      },
      commit({ world, state, addEffect, emitFact, rig }) {
        state.chair.occupiedBy = 'actor';
        world.actor.posture = 'seated';
        world.actor.torsoLean.set(0.15, 0, 0);
        world.actor.supports = new Set([state.chair.id, 'foot.L', 'foot.R']);
        const anchor = state.chair.getAffordanceWorld('seat').pos;
        const hipsW = rig.nb('hips').getWorldPosition(new V3());
        addEffect('sat_down');
        emitFact('posture_seated', {
          seatErrorM: Number(hipsW.distanceTo(anchor).toFixed(4)),
          chairPos: state.chair.pos.toArray().map((v) => Number(v.toFixed(3))),
        });
      },
    },
  });

  // 4. Case C2: crouch — parameterized squat with leg-range clamping/validation & locked soles
  registry.register({
    id: 'crouch',
    category: 'posture',
    zh: '屈膝下蹲（双足锁定 → 重心下沉 → 稳定保持）',
    capabilities: ['legsAndFeet', 'spineAndPelvis'],
    resources: ['support', 'pelvis', 'leg.L', 'leg.R', 'foot.L', 'foot.R', { id: 'torso', mode: 'shared' }],
    cancelPolicy: 'at_safe_point',
    timeout: 4.0,
    validateArgs(args, { bodyProfile }) {
      const errs = [];
      if (args.depth != null && (typeof args.depth !== 'number' || args.depth <= 0)) {
        errs.push('depth 必须是正数（米）');
      }
      if (args.strict && bodyProfile && args.depth > bodyProfile.dimensions.maxCrouchDropM) {
        errs.push(`请求下蹲深度 ${args.depth}m 超过模型关节安全上限 ${bodyProfile.dimensions.maxCrouchDropM}m`);
      }
      return errs;
    },
    preconditions({ world, bodyProfile, args }) {
      if (world.actor.posture !== 'standing' && world.actor.posture !== 'crouching') {
        return { ok: false, reason: 'must_be_standing' };
      }
      if (!world.legIk.enabled) return { ok: false, reason: 'full_body_fixture_required' };
      if (args.rejectOutOfRange && args.depth > bodyProfile.dimensions.maxCrouchDropM) {
        return { ok: false, reason: 'crouch_depth_exceeds_limit' };
      }
      return { ok: true };
    },
    onEntry({ world, legIk, bodyProfile, args, state }) {
      const maxDrop = bodyProfile.dimensions.maxCrouchDropM; // ~0.353 m
      const req = args.depth ?? 0.24;
      state.clamped = req > maxDrop;
      state.actualDrop = clamp(req, 0.06, maxDrop);
      state.standY = bodyProfile.dimensions.standingHipY;
      state.startY = legIk.pelvisHeight;
      state.targetY = state.standY - state.actualDrop;
      legIk.lockFoot('L');
      legIk.lockFoot('R');
      world.actor.posture = 'transition';
    },
    breakdowns: [
      {
        id: 'B1_shift_center',
        label: '中割1：锁定双足支撑，微倾躯干准备屈膝',
        nominalDur: 0.22,
        minDur: 0.18,
        drive({ P }, u) {
          P.lean.x = mix(0.03, 0.14, ease.io(u));
        },
      },
      {
        id: 'B2_flex_lower',
        label: '中割2：屈髋屈膝降低骨盆，脚掌贴地无穿地',
        nominalDur: 0.55,
        minDur: 0.48,
        drive({ world, P, legIk, state }, u) {
          const k = ease.io(u);
          legIk.pelvisHeight = mix(state.startY, state.targetY, k);
          const lean = mix(0.14, 0.34 * (state.actualDrop / 0.32), k);
          P.lean.x = lean;
          world.actor.torsoLean.set(lean, 0, 0);
          P.head.x -= 0.14 * k;
        },
      },
      {
        id: 'B3_hold_balance',
        label: '中割3：下蹲姿态平衡稳定',
        nominalDur: 0.52,
        drive({ legIk, state }) {
          legIk.pelvisHeight = state.targetY;
        },
      },
    ],
    terminal: {
      stabilityTicks: 4,
      predicate({ rig, legIk, state }) {
        const hipsY = rig.nb('hips').getWorldPosition(new V3()).y;
        const penOk = legIk.observed.L.penetrationM <= 0.01 && legIk.observed.R.penetrationM <= 0.01;
        const slipOk = legIk.observed.L.slipM <= 0.02 && legIk.observed.R.slipM <= 0.02;
        return Math.abs(hipsY - state.targetY) <= 0.03 && penOk && slipOk;
      },
      commit({ world, state, addEffect, emitFact }) {
        world.actor.posture = 'crouching';
        world.actor.crouchDepthM = state.actualDrop;
        addEffect('crouched');
        emitFact('posture_crouching', {
          actualDepthM: Number(state.actualDrop.toFixed(3)),
          clampedToLimit: state.clamped,
          pelvisY: Number(state.targetY.toFixed(3)),
        });
      },
    },
  });

  // 5. Case C2: rise_from_crouch
  registry.register({
    id: 'rise_from_crouch',
    category: 'posture',
    zh: '从下蹲起立恢复站姿',
    capabilities: ['legsAndFeet', 'spineAndPelvis'],
    resources: ['support', 'pelvis', 'leg.L', 'leg.R', 'foot.L', 'foot.R', { id: 'torso', mode: 'shared' }],
    cancelPolicy: 'at_safe_point',
    timeout: 3.5,
    preconditions({ world }) {
      if (world.actor.posture === 'standing') return { ok: true, alreadySatisfied: true };
      if (world.actor.posture !== 'crouching' && world.actor.posture !== 'transition') {
        return { ok: false, reason: 'must_be_crouching' };
      }
      return { ok: true };
    },
    onEntry({ legIk, bodyProfile, state }) {
      state.startY = legIk.pelvisHeight;
      state.standY = bodyProfile.dimensions.standingHipY;
      state.startLean = 0.28;
      legIk.lockFoot('L');
      legIk.lockFoot('R');
    },
    breakdowns: [
      {
        id: 'B1_extend_rise',
        label: '中割1：伸膝伸髋抬升骨盆',
        nominalDur: 0.55,
        minDur: 0.48,
        drive({ world, P, legIk, state }, u) {
          const k = ease.io(u);
          legIk.pelvisHeight = mix(state.startY, state.standY, k);
          const lean = mix(state.startLean, 0.03, k);
          P.lean.x = lean;
          world.actor.torsoLean.set(lean, 0, 0);
        },
      },
      {
        id: 'B2_stabilize_stand',
        label: '中割2：站立重心稳定',
        nominalDur: 0.22,
        minDur: 0.18,
        drive({ legIk, state }) {
          legIk.pelvisHeight = state.standY;
        },
      },
    ],
    terminal: {
      stabilityTicks: 4,
      predicate({ rig, state }) {
        const hipsY = rig.nb('hips').getWorldPosition(new V3()).y;
        return Math.abs(hipsY - state.standY) <= 0.03;
      },
      commit({ world, addEffect, emitFact }) {
        world.actor.posture = 'standing';
        world.actor.crouchDepthM = 0;
        world.actor.torsoLean.set(0.03, 0, 0);
        addEffect('rose_from_crouch');
        emitFact('posture_standing');
      },
    },
  });

  // 6. turn_to — coordinated stepping turn-in-place (zero twisted-ankle sliding!)
  registry.register({
    id: 'turn_to',
    category: 'posture',
    zh: '原地迈步转身对齐目标朝向',
    capabilities: ['legsAndFeet', 'rootLocomotion'],
    resources: ['root', 'support', 'pelvis', 'leg.L', 'leg.R', 'foot.L', 'foot.R'],
    cancelPolicy: 'at_safe_point',
    timeout: 3.5,
    preconditions({ world, args }) {
      if (world.actor.posture !== 'standing') return { ok: false, reason: 'must_be_standing' };
      if (args.yaw == null && !world.resolveTargetPoint(args.target)) {
        return { ok: false, reason: 'invalid_turn_target' };
      }
      return { ok: true };
    },
    onEntry({ world, legIk, args, state }) {
      state.startYaw = legIk.rootYaw;
      if (typeof args.yaw === 'number') {
        state.targetYaw = args.yaw;
      } else {
        const stance = world.resolveTargetStance(args.target);
        const dx = stance.pos.x - legIk.rootPos.x;
        const dz = stance.pos.z - legIk.rootPos.z;
        if (Math.hypot(dx, dz) < 0.12 && stance.yaw != null) {
          state.targetYaw = stance.yaw;
        } else {
          state.targetYaw = Math.atan2(dx, dz);
        }
      }
      state.delta = shortestAngle(state.startYaw, state.targetYaw);
    },
    breakdowns({ state }) {
      if (Math.abs(state.delta) < 0.08) {
        return [{
          id: 'B1_micro_align',
          label: '中割1：小角度微调对齐',
          nominalDur: 0.16,
          minDur: 0.14,
          drive({ legIk }, u) {
            legIk.rootYaw = state.startYaw + state.delta * ease.io(u);
          },
        }];
      }
      // Lead foot is L when turning left (+delta), R when turning right (-delta)
      const lead = state.delta >= 0 ? 'L' : 'R';
      const trail = lead === 'L' ? 'R' : 'L';
      const leadSgn = lead === 'L' ? 1 : -1;
      return [
        {
          id: 'B1_pivot_lead_foot',
          label: '中割1：支撑脚承重，引导脚抬起旋转落位',
          safeInterrupt: false,
          nominalDur: 0.34,
          minDur: 0.30,
          onEnter({ legIk }) {
            legIk.lockFoot(trail);
            legIk.unlockFoot(lead);
            state.leadStart = legIk.feet[lead].solePos.clone();
          },
          drive({ legIk }, u) {
            const k = ease.io(u);
            legIk.rootYaw = state.startYaw + state.delta * 0.55 * k;
            const c = Math.cos(state.targetYaw);
            const s = Math.sin(state.targetYaw);
            const goalFoot = new V3(
              legIk.rootPos.x + 0.088 * leadSgn * c,
              Math.sin(Math.PI * k) * 0.04,
              legIk.rootPos.z - 0.088 * leadSgn * s,
            );
            legIk.feet[lead].solePos.lerpVectors(state.leadStart, goalFoot, k);
            legIk.feet[lead].solePos.y = goalFoot.y;
            legIk.feet[lead].yaw = state.startYaw + state.delta * k;
          },
          onExit({ legIk }) {
            legIk.feet[lead].solePos.y = 0;
            legIk.lockFoot(lead);
          },
        },
        {
          id: 'B2_bring_trail_foot',
          label: '中割2：跟随脚抬起收拢，完成双足新朝向站立',
          safeInterrupt: false,
          nominalDur: 0.34,
          minDur: 0.30,
          onEnter({ legIk }) {
            legIk.unlockFoot(trail);
            state.trailStart = legIk.feet[trail].solePos.clone();
          },
          drive({ legIk }, u) {
            const k = ease.io(u);
            legIk.rootYaw = state.startYaw + state.delta * (0.55 + 0.45 * k);
            const c = Math.cos(state.targetYaw);
            const s = Math.sin(state.targetYaw);
            const trailSgn = -leadSgn;
            const goalFoot = new V3(
              legIk.rootPos.x + 0.088 * trailSgn * c,
              Math.sin(Math.PI * k) * 0.04,
              legIk.rootPos.z - 0.088 * trailSgn * s,
            );
            legIk.feet[trail].solePos.lerpVectors(state.trailStart, goalFoot, k);
            legIk.feet[trail].solePos.y = goalFoot.y;
            legIk.feet[trail].yaw = state.startYaw + state.delta * (0.3 + 0.7 * k);
          },
          onExit({ legIk }) {
            legIk.feet[trail].solePos.y = 0;
            legIk.lockFoot(trail);
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 2,
      predicate({ legIk, state }) {
        return Math.abs(shortestAngle(legIk.rootYaw, state.targetYaw)) <= (8 * Math.PI) / 180;
      },
      commit({ world, legIk, state, emitFact }) {
        legIk.rootYaw = state.targetYaw;
        world.actor.rootYaw = state.targetYaw;
        emitFact('turned_to', { yawDeg: Number(((state.targetYaw * 180) / Math.PI).toFixed(1)) });
      },
    },
  });

  // 7. lean_to — parameterized torso pitch/yaw/roll adjustment
  registry.register({
    id: 'lean_to',
    category: 'posture',
    zh: '躯干倾角调整',
    capabilities: ['spineAndPelvis'],
    resources: [{ id: 'torso', mode: 'exclusive' }],
    cancelPolicy: 'immediate_safe',
    timeout: 2.5,
    onEntry({ world, args, state, intensity = 1 }) {
      state.from = world.actor.torsoLean.clone();
      state.to = new V3(
        clamp((args.pitch ?? state.from.x) * intensity, -0.35, 0.80),
        clamp((args.yaw ?? state.from.y) * intensity, -0.70, 0.70),
        clamp((args.roll ?? state.from.z) * intensity, -0.40, 0.40),
      );
    },
    breakdowns: [
      {
        id: 'B1_adjust_torso',
        label: '中割1：平滑过渡躯干倾角',
        nominalDur: 0.35,
        minDur: 0.30,
        drive({ world, P, state }, u) {
          world.actor.torsoLean.lerpVectors(state.from, state.to, ease.io(u));
          P.lean.copy(world.actor.torsoLean);
        },
      },
    ],
    terminal: {
      stabilityTicks: 1,
      commit({ world, state }) {
        world.actor.torsoLean.copy(state.to);
      },
    },
  });

  // 8. Case C1: push_pull_chair — translates an already-grasped unoccupied chair with synchronized steps & collision checks
  registry.register({
    id: 'push_pull_chair',
    category: 'manipulation',
    zh: '保持抓握推拉移动座椅（同步迈步 + 碰撞与接触监测）',
    capabilities: ['legsAndFeet', 'armsAndWrists', 'rootLocomotion'],
    resources: (args) => [
      'root', 'support', 'pelvis', 'torso', 'leg.L', 'leg.R', 'foot.L', 'foot.R',
      `arm.${args.hand || 'R'}`, `hand.${args.hand || 'R'}`, `object.${args.chair || 'chair_01'}`,
    ],
    cancelPolicy: 'recover_before_stop',
    timeout: 8.0,
    preconditions({ world, args }) {
      if (world.actor.posture !== 'standing') return { ok: false, reason: 'must_be_standing' };
      const chair = world.getObject(args.chair || 'chair_01');
      if (!chair) return { ok: false, reason: 'chair_not_found' };
      if (chair.occupiedBy) return { ok: false, reason: 'chair_occupied' };
      const hand = args.hand || 'R';
      if (!world.contacts.isContactEstablished(hand, chair.id, 'back_grip')) {
        return { ok: false, reason: 'chair_not_grasped' };
      }
      return { ok: true };
    },
    onEntry({ world, legIk, args, state }) {
      const chair = world.getObject(args.chair || 'chair_01');
      state.chair = chair;
      state.hand = args.hand || 'R';
      state.startChairPos = chair.pos.clone();
      const delta = args.delta || [0, 0];
      state.goalPos = args.targetPos
        ? new V3(args.targetPos[0], 0, args.targetPos[2] ?? args.targetPos[1])
        : new V3(chair.pos.x + delta[0], 0, chair.pos.z + (delta[2] ?? delta[1] ?? 0));
      state.totalDist = Math.hypot(state.goalPos.x - chair.pos.x, state.goalPos.z - chair.pos.z);
      state.actorOffset = legIk.rootPos.clone().sub(chair.pos);
      const nHalfSteps = Math.max(2, Math.ceil(state.totalDist / 0.16));
      state.pushSteps = [];
      let sd = 'L';
      const c0 = Math.cos(legIk.rootYaw);
      const s0 = Math.sin(legIk.rootYaw);
      for (let i = 1; i <= nHalfSteps; i++) {
        const frac = i / nHalfSteps;
        const chPt = state.startChairPos.clone().lerp(state.goalPos, frac);
        const rtPt = chPt.clone().add(state.actorOffset);
        const sgn = sd === 'L' ? 1 : -1;
        state.pushSteps.push({
          side: sd,
          stanceSide: sd === 'L' ? 'R' : 'L',
          chairTarget: chPt,
          rootTarget: rtPt,
          footTarget: new V3(rtPt.x + 0.09 * sgn * c0, 0, rtPt.z - 0.09 * sgn * s0),
        });
        sd = sd === 'L' ? 'R' : 'L';
      }
    },
    breakdowns({ state }) {
      const phases = [];
      state.pushSteps.forEach((st, idx) => {
        phases.push({
          id: `B1_push_step_${idx + 1}`,
          label: `中割${idx + 1}：支撑足 (${st.stanceSide}) 锁地，迈步 (${st.side}) 同步推拉座椅`,
          safeInterrupt: false,
          nominalDur: 0.36,
          minDur: 0.33,
          onEnter({ legIk }) {
            state.ch0 = state.chair.pos.clone();
            state.rt0 = legIk.rootPos.clone();
            state.sw0 = legIk.feet[st.side].solePos.clone();
            legIk.lockFoot(st.stanceSide);
            legIk.unlockFoot(st.side);
          },
          drive({ world, P, legIk, contacts }, u) {
            const k = ease.io(u);
            const desiredX = mix(state.ch0.x, st.chairTarget.x, k);
            const desiredZ = mix(state.ch0.z, st.chairTarget.z, k);
            const dx = desiredX - state.chair.pos.x;
            const dz = desiredZ - state.chair.pos.z;
            if (Math.hypot(dx, dz) > 1e-5) {
              const res = state.chair.tryTranslate(dx, dz, world.getNavigationObstacles([state.chair.id]));
              if (!res.ok) {
                state.moveError = res.reason;
                return;
              }
            }
            legIk.rootPos.copy(state.chair.pos).add(state.actorOffset);
            const sw = legIk.feet[st.side];
            sw.solePos.lerpVectors(state.sw0, st.footTarget, k);
            sw.solePos.y = Math.sin(Math.PI * k) * 0.032;

            const gripAnchor = state.chair.getAffordanceWorld('back_grip').pos;
            world.debug.setTargetAnchor(gripAnchor);
            const corr = contacts.updateCorrection(state.hand, gripAnchor, 'grasp', true);
            const h = P[state.hand];
            const sgnH = state.hand === 'L' ? 1 : -1;
            h.pos.copy(gripAnchor).add(corr);
            h.eff = 'palm';
            h.a1 = 'f';
            legIk.localDirToWorld(0, 0.15, 0.98, h.d1);
            h.a2 = 'p';
            legIk.localDirToWorld(0, -0.42, 0.90, h.d2);
            legIk.localDirToWorld(0.62 * sgnH, -0.48, -0.55, h.pole);
            h.grip = 'mug';
            h.hl = 0.020;
            P.lean.x = 0.16;
            P.gaze.copy(gripAnchor);
          },
          onExit({ legIk }) {
            const sw = legIk.feet[st.side];
            sw.solePos.copy(st.footTarget);
            sw.solePos.y = 0;
            legIk.lockFoot(st.side, st.footTarget);
          },
          checkError({ contacts, world }) {
            if (state.moveError) return state.moveError;
            const aff = state.chair.affordances.back_grip;
            const rec = contacts.evaluateContact({
              hand: state.hand,
              object: state.chair,
              affordance: aff,
              tick: world.tick,
              simTime: world.simTime,
            });
            if (rec.lost) return 'contact_lost';
            return null;
          },
        });
      });

      const lastStep = state.pushSteps[state.pushSteps.length - 1];
      const closeSide = lastStep ? lastStep.stanceSide : 'R';
      const holdSide = closeSide === 'L' ? 'R' : 'L';
      phases.push({
        id: 'B2_close_stance_stop',
        label: '中割收尾：收拢后脚双足站稳并锁定接触',
        nominalDur: 0.25,
        minDur: 0.22,
        onEnter({ legIk }) {
          legIk.lockFoot(holdSide);
          legIk.unlockFoot(closeSide);
          state.close0 = legIk.feet[closeSide].solePos.clone();
          const c = Math.cos(legIk.rootYaw);
          const s = Math.sin(legIk.rootYaw);
          const sgn = closeSide === 'L' ? 1 : -1;
          state.close1 = new V3(legIk.rootPos.x + 0.09 * sgn * c, 0, legIk.rootPos.z - 0.09 * sgn * s);
        },
        drive({ legIk, P, contacts }, u) {
          const k = ease.io(u);
          const sw = legIk.feet[closeSide];
          sw.solePos.lerpVectors(state.close0, state.close1, k);
          sw.solePos.y = Math.sin(Math.PI * k) * 0.025;
          const gripAnchor = state.chair.getAffordanceWorld('back_grip').pos;
          const corr = contacts.updateCorrection(state.hand, gripAnchor, 'grasp', true);
          const h = P[state.hand];
          const sgnH = state.hand === 'L' ? 1 : -1;
          h.pos.copy(gripAnchor).add(corr);
          h.eff = 'palm';
          h.a1 = 'f';
          legIk.localDirToWorld(0, 0.15, 0.98, h.d1);
          h.a2 = 'p';
          legIk.localDirToWorld(0, -0.42, 0.90, h.d2);
          legIk.localDirToWorld(0.62 * sgnH, -0.48, -0.55, h.pole);
          h.grip = 'mug';
          h.hl = 0.020;
        },
        onExit({ legIk }) {
          legIk.feet[closeSide].solePos.copy(state.close1);
          legIk.feet[closeSide].solePos.y = 0;
          legIk.lockFoot(closeSide, state.close1);
        },
      });
      return phases;
    },
    terminal: {
      stabilityTicks: 4,
      predicate({ state }) {
        return Math.hypot(state.chair.pos.x - state.goalPos.x, state.chair.pos.z - state.goalPos.z) <= 0.03;
      },
      commit({ state, addEffect, emitFact }) {
        addEffect('chair_moved');
        emitFact('chair_relocated', {
          chairPos: state.chair.pos.toArray().map((v) => Number(v.toFixed(3))),
        });
      },
    },
  });

  // 9. Anatomical Bone-Direction, Elbow-Pole & Joint-ROM Control Skill (`pose_bones`)
  registry.register({
    id: 'pose_bones',
    category: 'posture',
    zh: '骨骼方向与限位控制（肩仰角/方位角、肘屈角/肘向极向量、腕摆转与脊柱头颈限位姿态）',
    capabilities: ['armsAndWrists', 'spineAndPelvis', 'headAndNeck'],
    resources(args) {
      const res = [];
      if (args.armL) res.push('arm.L', 'hand.L');
      if (args.armR) res.push('arm.R', 'hand.R');
      if (args.torso) res.push({ id: 'torso', mode: 'exclusive' });
      if (args.head) res.push({ id: 'head', mode: 'exclusive' });
      return res;
    },
    cancelPolicy: 'immediate_safe',
    timeout: 8.0,
    validateArgs(args) {
      const errs = [];
      if (!args.armL && !args.armR && !args.torso && !args.head) {
        errs.push('pose_bones 至少需要指定 armL、armR、torso 或 head 之一');
      }
      return errs;
    },
    onEntry({ world, P, args, state, intensity = 1 }) {
      state.fromL = P.L.pos.clone();
      state.fromR = P.R.pos.clone();
      state.fromLean = world.actor.torsoLean.clone();
      state.intensity = intensity;

      const DEG = Math.PI / 180;
      state.torsoTarget = args.torso
        ? new V3(
          ((args.torso.pitchDeg ?? 0) * DEG) * intensity,
          ((args.torso.yawDeg ?? 0) * DEG) * intensity,
          ((args.torso.rollDeg ?? 0) * DEG) * intensity,
        )
        : null;
      state.headTarget = args.head
        ? new V3(
          ((args.head.pitchDeg ?? 0) * DEG) * intensity,
          ((args.head.yawDeg ?? 0) * DEG) * intensity,
          ((args.head.rollDeg ?? 0) * DEG) * intensity,
        )
        : null;
    },
    breakdowns({ args }) {
      const moveDur = clamp(args.transition ?? 0.48, 0.18, 2.5);
      const holdDur = clamp(args.hold ?? 0.55, 0.12, 5.0);

      const driveBones = ({ world, rig, P, legIk, state, intensity = 1 }, k) => {
        const DEG = Math.PI / 180;
        const toWorldDir = (lx, ly, lz) => (
          legIk.enabled
            ? legIk.localDirToWorld(lx, ly, lz, new V3())
            : new V3(lx, ly, lz).normalize()
        );

        if (state.torsoTarget) {
          P.lean.lerpVectors(state.fromLean, state.torsoTarget, k);
        }
        if (state.headTarget) {
          P.head.copy(state.headTarget).multiplyScalar(k);
          P.headFollow = 0.25;
        }

        for (const [side, spec, fromPos] of [['L', args.armL, state.fromL], ['R', args.armR, state.fromR]]) {
          if (!spec) continue;
          const sgn = side === 'L' ? 1 : -1;
          const h = P[side];
          const upper = rig.nb((side === 'L' ? 'left' : 'right') + 'UpperArm');
          const shWorld = upper.getWorldPosition(new V3());

          // Apply per-arm elbowBias / swivel / jointLimits if specified on armL/armR
          if (world.joints && (spec.elbowBias || spec.elbowSwivelDeg != null || args.jointLimits)) {
            world.joints.armOverrides[side] = {
              ...(world.joints.armOverrides[side] || {}),
              ...(args.jointLimits || {}),
              ...(spec.elbowBias ? { elbowBias: spec.elbowBias } : {}),
              ...(spec.elbowSwivelDeg != null ? { elbowSwivelDeg: spec.elbowSwivelDeg } : {}),
            };
          }

          let goalWristWorld;
          let forearmDirWorld;
          if (Array.isArray(spec.targetPos)) {
            goalWristWorld = new V3(...spec.targetPos);
            forearmDirWorld = goalWristWorld.clone().sub(shWorld).normalize();
          } else {
            // Anatomical spherical angles: elevationDeg (0=down, 90=horizontal, 160=overhead), azimuthDeg (0=lateral, 90=forward)
            const elevRad = clamp((spec.elevationDeg ?? 75) * intensity, 5, 175) * DEG;
            const azimRad = (spec.azimuthDeg ?? 40) * DEG;
            const flexRad = clamp((spec.elbowFlexDeg ?? 35), 4, 146) * DEG;

            const uLoc = new V3(
              sgn * Math.sin(elevRad) * Math.cos(azimRad),
              -Math.cos(elevRad),
              Math.sin(elevRad) * Math.sin(azimRad),
            ).normalize();

            const biasMode = spec.elbowBias || 'natural';
            const poleLoc = biasMode === 'outward' || biasMode === 'wide'
              ? new V3(0.92 * sgn, -0.10, -0.35).normalize()
              : biasMode === 'tucked' || biasMode === 'inward'
                ? new V3(0.22 * sgn, -0.82, -0.52).normalize()
                : new V3(0.62 * sgn, -0.48, -0.58).normalize();
            if (spec.elbowSwivelDeg) {
              poleLoc.applyAxisAngle(uLoc, spec.elbowSwivelDeg * DEG * sgn);
            }

            // Bend forearm away from pole vector inside the (uLoc, -poleLoc) plane!
            const bendInPlane = poleLoc.clone().negate().addScaledVector(uLoc, poleLoc.dot(uLoc));
            if (bendInPlane.lengthSq() < 1e-6) bendInPlane.set(0, 1, 0.5);
            bendInPlane.normalize();
            const fLoc = uLoc.clone().multiplyScalar(Math.cos(flexRad))
              .addScaledVector(bendInPlane, Math.sin(flexRad))
              .normalize();

            const uWorld = toWorldDir(uLoc.x, uLoc.y, uLoc.z);
            forearmDirWorld = toWorldDir(fLoc.x, fLoc.y, fLoc.z);
            const elbowWorld = shWorld.clone().addScaledVector(uWorld, rig.lenU);
            goalWristWorld = elbowWorld.clone().addScaledVector(forearmDirWorld, rig.lenL);
            toWorldDir(poleLoc.x, poleLoc.y, poleLoc.z).copy(h.pole);
            h.pole.copy(toWorldDir(poleLoc.x, poleLoc.y, poleLoc.z));
          }

          h.pos.lerpVectors(fromPos, goalWristWorld, k);
          h.eff = 'wrist';
          h.a1 = 'f';

          // Optional wrist swing / twist relative to forearm
          const wrSwing = (spec.wristSwingDeg ?? 0) * DEG * k;
          const wrTwist = (spec.wristTwistDeg ?? 0) * DEG * k;
          const upRef = toWorldDir(0, 1, 0);
          const sideAxis = new V3().crossVectors(forearmDirWorld, upRef);
          if (sideAxis.lengthSq() < 1e-6) sideAxis.set(1, 0, 0);
          sideAxis.normalize();

          const handDir = forearmDirWorld.clone().applyAxisAngle(sideAxis, wrSwing).normalize();
          const palmBase = new V3().crossVectors(sideAxis, handDir).negate().normalize();
          palmBase.applyAxisAngle(handDir, wrTwist * sgn);

          h.d1.copy(handDir);
          h.a2 = 'p';
          h.d2.copy(palmBase);
          h.grip = spec.grip || 'relaxed';
          h.hl = 0.055;
        }
      };

      return [
        {
          id: 'B1_articulate_to_angles',
          label: '中割1：按目标球面角、肘向与限位平滑驱动骨骼',
          nominalDur: moveDur,
          minDur: moveDur * 0.9,
          drive(ctx, u) {
            driveBones(ctx, ease.io(u));
          },
        },
        {
          id: 'B2_hold_constrained_pose',
          label: '中割2：在解剖活动度限位下稳定保持目标姿态',
          nominalDur: holdDur,
          minDur: holdDur * 0.95,
          drive(ctx) {
            driveBones(ctx, 1);
          },
        },
      ];
    },
    terminal: {
      stabilityTicks: 2,
      commit({ world, state, addEffect, emitFact }) {
        if (state.torsoTarget) world.actor.torsoLean.copy(world.perf.P.lean);
        addEffect('bones_posed');
        emitFact('bones_posed', {
          joints: world.joints.snapshot(),
        });
      },
    },
  });
}

function rigPelvisY(rig) {
  return rig.nb('hips').getWorldPosition(new V3()).y;
}
