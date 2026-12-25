import * as THREE from 'three';
import { handFlat } from '../stage/actions.js';
import { ease } from '../stage/rig.js';
import { tablemateFold } from './act5_tablemate_settle.js';

const V3 = THREE.Vector3;

function cupOriL(h) {
  h.a1 = 't'; h.d1.set(0, 1, 0);
  h.a2 = 'p'; h.d2.set(-0.55, 0, 0.83).normalize();
  h.pole.set(0.42, -0.78, -0.45);
}

export default {
  name: 'cup2_give',
  zh: '从同桌叠臂姿势抽出左手，从桌下摸出第二杯热可可落稳，推到玩家面前，再回到叠臂；从头到尾看着玩家，不看杯子',
  group: 'story',
  layer: 'body',
  hands: 'both',
  pen: 'any',
  interruptible: false,
  dur: () => 5.4,
  init(c) {
    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    c.P.penHeld = 0;
  },
  run(c) {
    const { P, t, cfg, rig } = c;
    const L = P.L, cup = rig.cup2, cf = cfg.cup2, top = cfg.desk.top;
    c.perf.penInHand = false;
    P.penHeld = 0;
    tablemateFold(c);
    const foldL = L.pos.clone(), fold1 = L.d1.clone(), fold2 = L.d2.clone();
    const hh = cfg.mug.h * 0.5, up = new V3(0, hh, 0);
    const B = new V3(cf.near.x, top, cf.near.z);
    const there = c.saved('there', () => (cup.visible ? cup.position.clone() : null));   // 桌上已经有一杯，就把那一杯推过去
    const A = there || new V3(cf.near.x + 0.07, top, cf.near.z - 0.07);
    const under = new V3(0.16, top - 0.14, 0.14);
    const lip = new V3(0.18, top + hh + 0.05, 0.16);
    const behind = (p) => p.clone().add(new V3(-0.02, 0.028, -0.07));

    let held = false, at = null;
    if (there && t < 2.55) {
      const k = c.w(0.9, 2.4, ease.io); at = A;
      handFlat(L, foldL.clone().lerp(behind(A), k), 'L');
      L.pos.y += 0.04 * Math.sin(Math.PI * k); L.d1.lerpVectors(fold1, L.d1.clone(), k).normalize(); L.hl = 0.04;
    } else if (t < 0.95) {
      const k = c.w(0, 0.95, ease.io);
      const mid = lip.clone().lerp(foldL, 0.35);
      L.pos.copy(k < 0.5 ? foldL.clone().lerp(mid, k * 2) : mid.lerp(under, (k - 0.5) * 2));
      cupOriL(L); L.eff = 'wrist'; L.grip = 'relaxed'; L.hl = 0.04;
    } else if (t < 2.15) {
      const k = c.w(1.10, 2.15, ease.io); held = t > 1.0;
      L.pos.copy(k < 0.45 ? under.clone().add(up).lerp(lip.clone().add(up), k / 0.45) : lip.clone().add(up).lerp(A.clone().add(up), (k - 0.45) / 0.55));
      cupOriL(L); L.eff = 'mugL'; L.grip = t > 1.0 ? 'mug' : 'relaxed'; L.hl = 0.036;
    } else if (t < 2.55) {
      const k = c.w(2.15, 2.55, ease.io); at = A;
      if (k < 0.5) { L.pos.lerpVectors(A.clone().add(up), behind(A), k); cupOriL(L); L.eff = 'mugL'; L.grip = 'relaxed'; }
      else handFlat(L, A.clone().add(up).lerp(behind(A), k), 'L');
      L.hl = 0.036;
    } else if (t < 3.85) {
      const k = c.w(2.55, 3.85, ease.io); at = A.clone().lerp(B, k);
      handFlat(L, behind(at), 'L'); L.hl = 0.036;
      c.emit(2.60, 'cupslide', { ms: 1200 });
    } else {
      const k = c.w(3.85, 5.10, ease.io); at = B;
      L.pos.lerpVectors(behind(B), foldL, k);
      L.pos.y += 0.025 * Math.sin(Math.PI * k);
      L.eff = 'wrist'; L.a1 = 'f'; L.a2 = 'p';
      L.d1.set(-0.25, -0.05, 0.96).lerp(fold1, k).normalize();
      L.d2.copy(fold2);
      L.pole.set(0.44, -0.74, -0.50);
      L.grip = 'relaxed'; L.hl = 0.045;
    }

    if (held) {
      const hb = rig.nb('leftHand'); hb.updateWorldMatrix(true, false);
      const ctr = hb.localToWorld(rig._effLocal('L', 'mugL', new V3()));
      at = ctr.sub(up); if (at.y < top - 0.3) at.y = top - 0.3;
    }
    if (at) {
      cup.visible = true; cup.position.copy(at);
      if (!held || at.y < top + 0.002) cup.position.y = Math.max(top, at.y);
      cup.quaternion.identity();
    }
    if (cup.userData.shadow) cup.userData.shadow.visible = !held || cup.position.y < top + 0.004;
    if (!there) { c.emit(0.98, 'cuppick', {}); c.emit(2.15, 'cupdown2', {}); }

    const down = c.env4(0.2, 0.9, 1.2, 1.9), fwd = c.env4(2.4, 3.0, 3.6, 4.4);
    P.lean.x += 0.03 * down + 0.10 * fwd; P.lean.y += 0.06 * down; P.lean.z -= 0.10 * down;
    P.head.z += 0.08 * down;
    P.shL.y = 0.05 * (down + fwd);
  },
  end(c) {
    const cup = c.rig.cup2, cf = c.cfg.cup2;
    if (cup && cf) {
      cup.visible = true;
      cup.position.set(cf.near.x, c.cfg.desk.top, cf.near.z);
      cup.quaternion.identity();
      if (cup.userData.shadow) cup.userData.shadow.visible = true;
    }
  },
};
