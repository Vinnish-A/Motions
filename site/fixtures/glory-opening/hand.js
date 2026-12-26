import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V = T.Vector3,
  Q = T.Quaternion;
const { smoothstep: w } = T.MathUtils;
const MODEL = new URL('../../models/momo-wraith.vrm', import.meta.url);

// Use the same white-gowned wraith as the stairwell. Load the original
// glTF skin and PBR materials directly: no toon outline, no replacement palm.
export async function spiritHand() {
  const { scene: body } = await new GLTFLoader().loadAsync(MODEL.href);
  const root = new T.Group();
  root.name = 'opening-ghost';
  root.add(body);
  body.scale.setScalar(1.005);
  body.traverse((o) => {
    if (!o.isMesh) return;
    const mat = o.material;
    const sleeve = mat.name === 'Gown_01_CLOTH';
    o.visible = sleeve || mat.name === 'Body_00_SKIN';
    if (!o.visible) return;
    // In the bind pose the left arm extends along +X. Keep the wrist,
    // forearm, elbow roll bones and the full sleeve out to the upper arm.
    const g = o.geometry,
      { position } = g.attributes;
    const src = g.index.array,
      indices = [];
    for (let i = 0; i < src.length; i += 3) {
      if (Math.min(position.getX(src[i]), position.getX(src[i + 1]), position.getX(src[i + 2])) > 0.18)
        indices.push(src[i], src[i + 1], src[i + 2]);
    }
    g.setIndex(indices);
    o.frustumCulled = false;
    o.receiveShadow = true;
    mat.roughness = sleeve ? 1 : 0.62;
    if (sleeve) mat.normalScale.set(1.25, 1.25);
  });
  const bone = (name) => body.getObjectByName('J_Bip_L_' + name);
  const upper = bone('UpperArm'),
    forearm = bone('LowerArm'),
    hand = bone('Hand');
  const thumb = bone('Thumb3_end'),
    index = bone('Index3_end');
  const fingers = ['Index', 'Middle', 'Ring', 'Little', 'Thumb'].map((name) =>
    [1, 2, 3].map((i) => {
      const joint = bone(name + i);
      return { joint, rest: joint.quaternion.clone() };
    }),
  );
  const axisX = new V(1, 0, 0);
  const orient = (joint, camera, axis, twist) => {
    const x = axis.set(axis.x, -axis.y, -axis.z).normalize();
    const z = new V().crossVectors(x, new V(0, 1, 0)).normalize();
    const y = new V().crossVectors(z, x);
    const aim = new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
    aim.premultiply(camera.quaternion);
    const parent = joint.parent.getWorldQuaternion(new Q());
    joint.quaternion.copy(parent.invert().multiply(aim));
    joint.rotateOnAxis(axisX, twist);
  };
  function pose(camera, t, cap, attempt) {
    const start = attempt.start,
      age = start < 0 ? -1 : t - start;
    const waking = w(t, 1.65, 3.05) * (1 - w(t, 5.16, 6.68));
    const waiting = w(t, 16.42, 17.66) * (1 - w(t, 23.36, 25.5));
    const shown = waking + waiting;
    root.visible = shown > 0.001;
    if (!root.visible) return;
    const release = Math.max(1.05, Math.min(1.58, attempt.release - start));
    const reach = w(age, 0, 0.67) * (1 - w(age, release, release + 1.07));
    const curl = w(age, 0.38, 0.74) * (1 - w(age, release + 0.32, release + 1.25));
    const splay = w(age, 0.03, 0.24) * (1 - w(age, 0.29, 0.62));
    const empty = w(age, release + 0.3, release + 1.36) * (1 - w(t, 23.37, 25.11));
    const lift = 1 - shown;
    const twist =
      -0.22 -
      0.17 * Math.sin(t * 1.83) +
      waking * (1.57 + 0.28 * Math.sin(t * 2)) +
      waiting * (1.12 + 0.46 * empty) * (1 - reach);
    // Bone directions are expressed in the view frame. Roll the forearm
    // before the hand; the wrist need only flex a few degrees.
    root.position.set(0, 0, 0);
    orient(upper, camera, new V(0.36, -0.75, 0.67), twist * 0.21);
    orient(forearm, camera, new V(0.44, -0.64, 0.73), twist * 0.74);
    orient(hand, camera, new V(0.58 - 0.07 * reach, -0.53 + 0.16 * reach, 0.72 + 0.18 * reach), twist);
    for (let i = 0; i < 5; i++) {
      const offset = i * 0.034;
      const clench =
        w(age, 0.38 + offset, 0.75 + offset) * (1 - w(age, release + 0.24 + offset, release + 1.16 + offset));
      const idle = 0.15 + 0.065 * Math.sin(t * 2.75 + i * 0.52) + 0.03 * i;
      const bend = idle * (1 - splay) * (1 - 0.6 * empty) + clench * 0.84;
      for (const [j, { joint, rest }] of fingers[i].entries()) {
        joint.quaternion.copy(rest);
        if (i === 4) {
          if (!j) joint.rotateX(-0.53 * curl);
          joint.rotateZ(-bend * [0.24, 0.58, 0.44][j]);
        } else {
          if (!j) joint.rotateY(-(1.2 - i) * (0.094 + 0.065 * splay) * (1 - 0.87 * clench));
          joint.rotateZ(-bend * [0.84, 1.14, 0.59][j]);
        }
      }
    }
    // Pinch the cap with both fingertips while the other fingers close
    // asynchronously. Limit each correction to the base joint's small arc.
    if (curl > 0) {
      const a = index.getWorldPosition(new V()),
        b = thumb.getWorldPosition(new V());
      const delta = b.clone().sub(a);
      const close = Math.max(0, 0.5 - 0.0075 / delta.length()) * curl;
      for (const [digit, tip, sign] of [
        [0, a, 1],
        [4, b, -1],
      ]) {
        const { joint } = fingers[digit][0];
        const origin = joint.getWorldPosition(new V());
        const q = joint.parent.getWorldQuaternion(new Q()).invert();
        const from = tip.clone().sub(origin).applyQuaternion(q);
        const to = from.clone().addScaledVector(delta.clone().applyQuaternion(q), close * sign);
        const turn = new Q().setFromUnitVectors(from.normalize(), to.normalize());
        joint.quaternion.premultiply(new Q().rotateTowards(turn, 0.21));
      }
    }
    const anchor = camera.localToWorld(
      new V(
        -0.133 - 0.073 * lift + 0.017 * empty,
        -0.083 - 0.34 * lift + 0.012 * Math.sin(t * 2.56) + 0.042 * empty,
        -0.338 - 0.015 * Math.sin(t * 2.34),
      ),
    );
    const wrist = hand.getWorldPosition(new V());
    const grip = index.getWorldPosition(new V()).lerp(thumb.getWorldPosition(new V()), 0.5);
    const target = cap.clone();
    const tug = w(age, 0.82, 1.18);
    target.add(
      new V(attempt.dx * 0.068, -attempt.dy * 0.065, 0.012)
        .applyQuaternion(camera.quaternion)
        .multiplyScalar(tug),
    );
    const arch = new V(0.009, 0.052, 0)
      .applyQuaternion(camera.quaternion)
      .multiplyScalar(Math.sin(Math.PI * reach));
    root.position.copy(anchor.sub(wrist)).lerp(target.sub(grip), reach).add(arch);
    root.updateMatrixWorld(true);
  }
  return { root, pose };
}
