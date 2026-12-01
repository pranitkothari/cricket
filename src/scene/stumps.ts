import * as THREE from 'three';
import { STUMP_H } from '../game/ballphys';

interface Piece { mesh: THREE.Mesh; home: THREE.Vector3; homeQ: THREE.Quaternion; vel: THREE.Vector3; ang: THREE.Vector3; active: boolean; }

export class Stumps {
  group = new THREE.Group();
  pieces: Piece[] = [];
  broken = false;
  constructor(scene: THREE.Scene, z: number, color = 0xf2efe6) {
    this.group.position.set(0, 0, z);
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.35 });
    const logo = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.4 });
    for (let i = -1; i <= 1; i++) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, STUMP_H, 12), [m, m, m]);
      s.position.set(i * 0.1, STUMP_H / 2, 0); s.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.0175, 0.12, 12), logo); band.position.y = 0.12; s.add(band);
      this.add(s);
    }
    for (const x of [-0.05, 0.05]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 8), m);
      b.rotation.z = Math.PI / 2; b.position.set(x, STUMP_H + 0.01, 0); b.castShadow = true;
      this.add(b);
    }
    scene.add(this.group);
  }
  private add(mesh: THREE.Mesh) {
    this.group.add(mesh);
    this.pieces.push({ mesh, home: mesh.position.clone(), homeQ: mesh.quaternion.clone(), vel: new THREE.Vector3(), ang: new THREE.Vector3(), active: false });
  }
  break(dirZ: number, power = 1, hitX = 0) {
    if (this.broken) return;
    this.broken = true;
    this.pieces.forEach((p, i) => {
      const isBail = i >= 3;
      const near = isBail ? 1 : Math.max(0, 1 - Math.abs(p.home.x - hitX) / 0.18);
      if (!isBail && near <= 0.05) return;
      p.active = true;
      p.vel.set((Math.random() - 0.5) * 2.5, isBail ? 2.5 + Math.random() * 3 : 0.4 * near, dirZ * (isBail ? 3 + Math.random() * 4 : 1.8 * near) * power);
      p.ang.set(dirZ * (isBail ? 15 + Math.random() * 20 : 6 * near), (Math.random() - 0.5) * 10, (Math.random() - 0.5) * (isBail ? 20 : 4));
    });
  }
  update(dt: number) {
    for (const [i, p] of this.pieces.entries()) {
      if (!p.active) continue;
      const isBail = i >= 3;
      if (isBail) {
        p.vel.y -= 9.81 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.ang.x * dt; p.mesh.rotation.y += p.ang.y * dt;
        if (p.mesh.position.y < 0.01) { p.mesh.position.y = 0.01; p.vel.multiplyScalar(0.4); p.vel.y = Math.abs(p.vel.y) * 0.3; p.ang.multiplyScalar(0.5); if (p.vel.length() < 0.2) p.active = false; }
      } else {
        // stump pivots at its base, tilting backwards
        const tilt = Math.min(1.2, p.mesh.userData.tilt ?? 0);
        const nt = tilt + Math.abs(p.ang.x) * dt * 0.25;
        p.mesh.userData.tilt = nt;
        const a = Math.min(nt, 1.1) * Math.sign(p.ang.x || 1);
        p.mesh.rotation.set(a, 0, p.ang.z * 0.02);
        p.mesh.position.set(p.home.x + p.vel.x * 0.02, Math.cos(a) * STUMP_H / 2, p.home.z + Math.sin(a) * STUMP_H / 2);
        if (nt > 1.1) p.active = false;
      }
    }
  }
  reset() {
    this.broken = false;
    for (const p of this.pieces) { p.active = false; p.mesh.position.copy(p.home); p.mesh.quaternion.copy(p.homeQ); p.mesh.userData.tilt = 0; if (this.pieces.indexOf(p) >= 3) p.mesh.rotation.set(0, 0, Math.PI / 2); }
  }
}
