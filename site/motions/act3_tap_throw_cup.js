import { Mesh, MeshStandardMaterial, CylinderGeometry, Vector3 as V, Quaternion as Q } from 'three';
import { ensurePenHolderProp } from '../fixtures/pen-holder-prop.js';
import { tapDesk, seatLegs, restoreLegs } from './tap-rescue.js';

const up = new V(0, 1, 0), down = new V(0, -1, 0);
const clamp = (x) => Math.min(1, Math.max(0, x)), arc = (k) => Math.sin(Math.PI * k);
const release = 1.86, impact = 2.13, land = 2.45;

function reach(c, side, eff, to, k, dir, normal, arch = 0.05) {
  const h = c.P[side], s = side === 'L' ? 1 : -1;
  const start = c.saved('start' + side + eff, () => c.rig.effectorWorld(side, eff));
  h.eff = eff; h.a1 = 'f'; h.a2 = 'p';
  h.pos.lerpVectors(start, to, k); h.pos.y += arch * arc(k);
  h.d1.set(-0.16 * s, -0.24, 0.96).lerp(dir, k).normalize();
  h.d2.set(-0.1 * s, -0.96, -0.24).lerp(normal, k).normalize();
  h.pole.set(0.57 * s, -0.72, -0.55); h.hl = 0.014; h.grip = 'rest';
  if (side === 'L') h.fingers = [0.45, 0.04, 0.05, 0.95 - 0.66 * k, 1.05 - 0.7 * k];
  return h;
}
function ensureCocoaSpill(rig) {
  if (rig.tapCocoaSpill) return rig.tapCocoaSpill;
  const mesh = new Mesh(new CylinderGeometry(1, 1, 0.002, 28), new MeshStandardMaterial({ color: 0x221008, roughness: 0.08, metalness: 0.08 }));
  mesh.visible = false; rig.scene.add(mesh); rig.tapCocoaSpill = mesh; return mesh;
}
export default {
  name: 'act3_tap_throw_cup', zh: '掷杯撞屏，空手悬停', group: 'story', layer: 'body', hands: 'both', pen: 'free', mug: true,
  dur: () => 4.24,
  init(c) {
    const pen = ensurePenHolderProp(c.rig, c.cfg); c.inst.params.props = { ...tapDesk(c.rig, c.cfg), pen };
    const spill = ensureCocoaSpill(c.rig); spill.visible = false;
    c.rig.tapFallenCup = null; c.rig.cocoa.visible = true;
    seatLegs(c); c.rig._allowNearFaceFlex = true; c.rig._allowWideSeatedArm = true;
  },
  run(c) {
    const { P, perf, t, rig, cfg } = c; const top = cfg.desk.top;
    perf.writePause = true; perf.writeActive = false;
    P.gaze.copy(c.look('camera')); P.headFollow = 0.36;
    P.hl.body = 0.064; P.hl.head = 0.064; P.hl.gazeHead = 0.145;
    P.lid = 0.105; P.fixate = 'lock'; P.blink = false; P.expr.happy = 0; P.expr.relaxed = 0;
    const still = c.saved('tapTip', () => rig.effectorWorld('L', 'tip'));
    const rest = still.clone(); rest.y = top + 0.003;
    reach(c, 'L', 'tip', rest, c.w(0, 0.14), new V(-0.16, -0.24, 0.96), down, 0);
    P.L.fingers = [0.45, 0.04, 0.05, 0.95, 1.05];
    const obj = rig.mug, home = c.saved('home', () => obj.position.clone()), q = c.saved('rotation', () => obj.quaternion.clone());
    const offset = new V(-0.048, 0.05, -0.019), grip = home.clone().add(offset);
    const pick = c.w(0.12, 0.82), lift = c.w(0.95, 1.38), draw = c.w(1.36, 1.63), send = c.w(1.63, 1.97), lower = c.w(1.99, 2.86);
    const pt = grip.clone().addScaledVector(up, 0.148 * lift);
    pt.lerp(new V(-0.147, top + 0.236, 0.202), draw); pt.lerp(new V(-0.064, top + 0.267, 0.546), send);
    pt.y += 0.035 * arc(send); pt.lerp(new V(-0.15, top + 0.143, 0.24), lower); pt.y -= 0.024 * c.w(3.14, 3.87);
    const hand = reach(c, 'R', 'volumeGrip', pt, pick, new V(0.20, 0.08, 0.97), new V(1, -0.11, -0.17), 0.093);
    const close = c.env4(0.78, 0.94, release - 0.03, release + 0.09);
    hand.fingers = [0.39, 0.12, 0.21, 0.24, 0.27].map((v, i) => v + close * (i === 0 ? 0.22 : 0.56));
    hand.hl = 0.008;
    P.gaze.lerp(grip, 0.86 * c.env4(0.03, 0.28, 0.94, 1.54));
    P.lean.x += 0.245 * c.env4(0.13, 0.79, 1.22, 1.62) + 0.196 * c.env4(1.59, 1.86, 2, 2.71);
    P.hip.x += -0.058 * c.env4(0.12, 0.76, 1.18, 1.66);
    if (t < 0.94) return;
    const pos = rig.effectorWorld('R', 'volumeGrip').sub(offset), rotation = q.clone();
    if (t >= release) {
      const launch = c.saved('launch', () => obj.position.clone());
      const u = clamp((t - release) / (impact - release));
      pos.lerpVectors(launch, new V(0, top + 0.45, 1.20), u); pos.y += 0.057 * 4 * u * (1 - u);
      rotation.premultiply(new Q().setFromAxisAngle(new V(1, 0, 0), u * 1.12));
      c.emit(release, 'motionCue', { phase: 'throw_release', item: 'cup' });
      if (t >= impact) {
        c.emit(impact, 'foley', { sfx: 'thump_low', opts: { gain: 0.78 } });
        c.emit(impact, 'motionCue', { phase: 'screen_impact', item: 'cup' });
        const k = clamp((t - impact) / (land - impact));
        pos.lerp(new V(-0.235, top + cfg.mug.r, 0.340), k); pos.y += 0.42 * k * (1 - k);
        rotation.slerp(new Q().setFromAxisAngle(new V(0, 0, 1), -Math.PI / 2).multiply(new Q().setFromAxisAngle(up, Math.PI - cfg.mug.handleYaw)), k);
        if (t >= land) {
          const slide = c.w(land, land + 0.38);
          pos.x -= 0.040 * slide; pos.y += 0.013 * arc(slide);
          const spill = ensureCocoaSpill(rig); spill.visible = slide > 0.02;
          spill.position.set(pos.x + cfg.mug.h * 0.62 + 0.036 * slide, top + 0.0025, pos.z + 0.005);
          spill.scale.set(0.105 * Math.max(0.2, slide), 1, 0.075 * Math.max(0.2, slide));
          if (slide === 1) { rig.tapFallenCup = { pos, q: rotation }; P.mugHeld = 0; P.cupPath = null; return; }
        }
      }
    }
    rig.cocoa.visible = t < release + 0.11; P.mugHeld = 1;
    P.cupPath = { base: pos, orientation: rotation, lip: c.head(0, 0.009, 0.1), contact: 0 };
  },
  end(c) {
    restoreLegs(c); c.rig._allowNearFaceFlex = false; c.rig._allowWideSeatedArm = false;
    if (c.inst.params.props) c.inst.params.props.pen.shadow.visible = true;
    if (c.t < land + 0.38) { c.rig.cocoa.visible = true; if (c.rig.tapCocoaSpill) c.rig.tapCocoaSpill.visible = false; }
  },
};
