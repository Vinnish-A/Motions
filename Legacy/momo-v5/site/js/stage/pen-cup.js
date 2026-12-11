import * as THREE from 'three';

export function createPenCup(x, y, z) {
  const cup = new THREE.Group();
  cup.name = 'penCup';
  cup.position.set(x, y, z);

  const profile = [
    [0, 0], [0.043, 0], [0.047, 0.005], [0.054, 0.103],
    [0.053, 0.108], [0.048, 0.108], [0.045, 0.101],
    [0.038, 0.010], [0, 0.010],
  ].map(([r, h]) => new THREE.Vector2(r, h));
  const shell = new THREE.Mesh(
    new THREE.LatheGeometry(profile, 20),
    new THREE.MeshStandardMaterial({ color: 0x526967, roughness: 0.68 }),
  );
  cup.add(shell);

  const pencils = [
    { x: -0.016, z: 0.006, tilt: 0.18, length: 0.174, color: 0xaf7853 },
    { x: 0.009, z: -0.011, tilt: -0.12, length: 0.151, color: 0x405876 },
    { x: 0.008, z: 0.015, tilt: -0.2, length: 0.165, color: 0xc1a469 },
  ];
  const wood = new THREE.MeshStandardMaterial({ color: 0xd8bd92, roughness: 0.9 });
  const graphite = new THREE.MeshStandardMaterial({ color: 0x33343a, roughness: 0.9 });
  for (const pencil of pencils) {
    const shaft = new THREE.Group();
    shaft.position.set(pencil.x, 0.01, pencil.z);
    shaft.rotation.z = pencil.tilt;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0039, 0.0039, pencil.length, 6),
      new THREE.MeshStandardMaterial({ color: pencil.color, roughness: 0.73 }),
    );
    body.position.y = pencil.length / 2;
    const point = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0039, 0.009, 6), wood);
    point.position.y = pencil.length + 0.0045;
    const lead = new THREE.Mesh(new THREE.ConeGeometry(0.0013, 0.003, 6), graphite);
    lead.position.y = pencil.length + 0.0105;
    shaft.add(body, point, lead);
    cup.add(shaft);
  }
  return cup;
}
