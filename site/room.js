import * as THREE from 'three';

// Room geometry from Wu v5's dev/blockout.html.
export function buildRoom(desk) {
  const room = new THREE.Group();
  const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 1 });
  function box(width, height, depth, x, y, z, color, yaw = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material(color));
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    room.add(mesh);
    return mesh;
  }

  // Walls and floor
  box(3.7, 2.7, 0.05, 0, 1.35, -1.42, 0x9f9b98);
  box(0.05, 2.7, 3.45, -1.85, 1.35, 0.28, 0x918d8b);
  box(0.05, 2.7, 3.45, 1.85, 1.35, 0.28, 0x918d8b);
  box(3.7, 0.05, 3.45, 0, -0.025, 0.28, 0x6b5a48);
  // window on the viewer's left (her right): frame, glass, sill, curtain
  box(0.78, 0.86, 0.04, -0.98, 1.62, -1.39, 0x3a4a66);        // glass (night)
  box(0.84, 0.05, 0.06, -0.98, 2.07, -1.38, 0xe8e2d6);        // frame top
  box(0.84, 0.05, 0.06, -0.98, 1.17, -1.38, 0xe8e2d6);        // frame bottom
  box(0.05, 0.92, 0.06, -1.38, 1.62, -1.38, 0xe8e2d6);
  box(0.05, 0.92, 0.06, -0.58, 1.62, -1.38, 0xe8e2d6);
  box(0.03, 0.86, 0.05, -0.98, 1.62, -1.37, 0xe8e2d6);        // mullion
  box(0.9, 0.04, 0.14, -0.98, 1.13, -1.33, 0xe8e2d6);         // sill
  box(0.22, 1.3, 0.045, -0.46, 1.5, -1.33, 0x6c7e80);
  for (let fold = 0; fold < 5; fold++) {
    box(0.023, 1.3, 0.018, -0.55 + fold * 0.045, 1.5, -1.303, 0x7d8e91);
  }
  // shelf on the viewer's right, high on the wall
  box(0.7, 0.03, 0.24, 0.92, 1.95, -1.28, 0x8b6b4a);
  box(0.7, 0.03, 0.24, 0.92, 1.62, -1.28, 0x8b6b4a);
  for (let i = 0; i < 9; i++) box(0.05, 0.24 + (i % 3) * 0.03, 0.18, 0.62 + i * 0.065, 1.76 + (i % 3) * 0.015, -1.28, [0x9a4b3c, 0x3f5f7a, 0xd8c79a, 0x5e7d5a][i % 4]);
  for (let i = 0; i < 6; i++) box(0.05, 0.22, 0.18, 0.66 + i * 0.07, 2.08, -1.28, [0x6f6f8a, 0xc9a26b, 0x8a3f4a][i % 3]);
  // cork board / calendar left of shelf
  box(0.36, 0.28, 0.02, 0.32, 1.86, -1.39, 0xb08a5a);
  // chair behind her (back visible above and beside her)
  box(0.5, 0.52, 0.06, 0, 1.18, -0.3, 0x4a4f5a);
  box(0.06, 0.6, 0.06, 0, 0.62, -0.3, 0x2a2a2a);
  // desk: top at y=1.0, front edge z=0.75
  const wood = 0x997b65;
  const rear = desk.front - desk.depth;
  box(desk.width, 0.06, desk.depth, desk.x, desk.top - 0.03, desk.front - desk.depth / 2, wood);
  // The studio drawing's L-shaped return supports the monitor and lamp.
  box(0.95, 0.06, 0.60, 0.745, desk.top - 0.03, rear - 0.30, wood);
  for (const x of [-1.07, 1.07]) {
    box(0.09, desk.top - 0.06, 0.09, x, (desk.top - 0.06) / 2, desk.front - 0.12, wood);
  }
  box(0.09, desk.top - 0.06, 0.09, 1.07, (desk.top - 0.06) / 2, rear - 0.48, wood);
  // Textbooks and pencil case. The preview rig owns the notebook, mug and phone.
  box(0.24, 0.07, 0.3, -0.52, 1.035, 0.12, 0x55718a, 0.2);
  box(0.22, 0.05, 0.28, -0.52, 1.095, 0.12, 0xc9b27a, 0.25);
  box(0.2, 0.04, 0.06, -0.18, 1.02, 0.6, 0x9ab0a0, 0.15);
  // second monitor at her left (viewer's right), screen turned towards her face
  box(0.42, 0.26, 0.025, 0.6, 1.25, -0.08, 0x242a33, -1.0);
  box(0.14, 0.12, 0.025, 0.611, 1.21, -0.074, 0x344150, -1.0);
  box(0.035, 0.13, 0.035, 0.6, 1.07, -0.08, 0x2a2a2e);
  box(0.16, 0.012, 0.12, 0.6, 1.006, -0.08, 0x2a2a2e);
  // desk lamp behind the monitor, head reaching over the notebook
  box(0.13, 0.02, 0.13, 0.36, 1.01, -0.32, 0x2d2d2d);
  const arm = box(0.02, 0.46, 0.02, 0.33, 1.23, -0.28, 0x2d2d2d);
  arm.rotation.set(0.3, 0, 0.15);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.11, 20, 1, true), material(0xd9d0bc));
  shade.position.set(0.24, 1.44, -0.12);
  shade.rotation.z = 0.9;
  room.add(shade);
  return room;
}
