import * as THREE from 'three';
import { handFlat } from '../stage/actions.js';
import { ease } from '../stage/rig.js';

const V3 = THREE.Vector3;

function cupOriL(h) {
  h.a1 = 't'; h.d1.set(0, 1, 0);
  h.a2 = 'p'; h.d2.set(-0.55, 0, 0.83).normalize();
  h.pole.set(0.42, -0.78, -0.45);
}

export default {
  name: 'cup2_give',
  zh: '从同桌叠臂姿势抽出左手，提起第二杯热可可越过桌沿落稳并缓推给玩家一侧，再回到同桌叠臂',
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
    const L = P.L, R = P.R;
    const cup = rig.cup2, cf = cfg.cup2;
    const top = cfg.desk.top;
    const edgeZ = Math.min(0.285, cfg.desk.front - 0.10);

    c.perf.writeActive = false;
    c.perf.writePause = true;
    c.perf.penInHand = false;
    P.penHeld = 0;

    // Right arm stays softly folded on desk edge in tablemate posture
    const foldL = new V3(0.058, top + 0.030, edgeZ);
    const foldR = new V3(-0.045, top + 0.054, edgeZ + 0.024);
    R.pos.copy(foldR);
    R.eff = 'wrist'; R.a1 = 'f'; R.a2 = 'p';
    R.d1.set(0.76, -0.06, 0.64).normalize();
    R.d2.set(0, -1, 0.10).normalize();
    R.pole.set(-0.44, -0.74, -0.50);
    R.grip = 'relaxed'; R.hl = 0.05;

    if (!cup || !cf) return;
    const hh = cfg.mug.h * 0.5, up = new V3(0, hh, 0);
    const B = new V3(cf.x, top, cf.z);
    const A = new V3(cf.x - cf.push[0], top, cf.z - cf.push[1]);
    const under = new V3(cf.x - 0.18, top - 0.14, 0.14);
    const lip = new V3(cf.x - 0.15, top + hh + 0.05, 0.14);
    const behind = (p) => p.clone().add(new V3(-0.02, 0.028, -0.07));

    let held = false, at = null;
    if (t < 0.95) {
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
      L.d1.set(-0.25, -0.05, 0.96).lerp(new V3(-0.78, -0.05, 0.62), k).normalize();
      L.d2.set(0, -1, 0.08).normalize();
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
    if (t > 0.95 && t < 1.05) c.emit(0.98, 'cuppick', {});
    c.emit(2.15, 'cupdown2', {});

    const down = c.env4(0.2, 0.9, 1.2, 1.9), fwd = c.env4(2.4, 3.0, 3.6, 4.4);
    P.hip.set(0, 0, 0.026);
    P.lean.set(0.21 + 0.04 * down + 0.07 * fwd, 0.08 * down + 0.10 * fwd, -0.11 * down - 0.04 * fwd);
    P.shL.y = 0.05 * (down + fwd);
    if (t < 3.85) {
      P.gaze.copy(held ? cup.position.clone().add(up) : (at || under).clone().add(up));
      P.headFollow = 0.58;
    } else {
      P.gaze.copy(c.look('camera'));
      P.headFollow = 0.80;
    }
  },
  end(c) {
    const cup = c.rig.cup2, cf = c.cfg.cup2;
    if (cup && cf) {
      cup.visible = true;
      cup.position.set(cf.x, c.cfg.desk.top, cf.z);
      cup.quaternion.identity();
      if (cup.userData.shadow) cup.userData.shadow.visible = true;
    }
  },
};
