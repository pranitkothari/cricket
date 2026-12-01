import * as THREE from 'three';

export type CamMode = 'menu' | 'bat' | 'bowl' | 'follow' | 'replay' | 'celebrate' | 'wide' | 'debug';

export class CameraRig {
  camera: THREE.PerspectiveCamera;
  mode: CamMode = 'menu';
  private pos = new THREE.Vector3(0, 40, 120);
  private look = new THREE.Vector3();
  private fov = 45;
  private t = 0;
  target = new THREE.Vector3();      // ball / subject
  hitDir = new THREE.Vector3(0, 0, 1);
  celebrateCenter = new THREE.Vector3();
  shake = 0;
  debugPos = new THREE.Vector3(3, 1.5, -9); debugLook = new THREE.Vector3(0.4, 1, -9);

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 6000);
    this.camera.position.copy(this.pos);
  }

  set(mode: CamMode, snap = false) {
    this.mode = mode; this.t = 0;
    if (snap) { this.compute(0, true); }
  }

  private desired(): { p: THREE.Vector3; l: THREE.Vector3; fov: number; lerp: number } {
    const T = this.target;
    switch (this.mode) {
      case 'menu': {
        const a = this.t * 0.05 + 0.6;
        return { p: new THREE.Vector3(Math.sin(a) * 95, 34, Math.cos(a) * 95), l: new THREE.Vector3(0, 2, 0), fov: 50, lerp: 1 };
      }
      case 'debug': return { p: this.debugPos.clone(), l: this.debugLook.clone(), fov: 35, lerp: 1 };
      case 'bat':
        return { p: new THREE.Vector3(-0.85, 2.7, -17.5), l: new THREE.Vector3(0.05, 1.05, 6), fov: 34, lerp: 1 };
      case 'bowl':
        return { p: new THREE.Vector3(0.35, 6.2, 46), l: new THREE.Vector3(0, 0.2, -5.5), fov: 15.5, lerp: 1 };
      case 'follow': {
        const d = this.hitDir.clone().setY(0);
        if (d.lengthSq() < 1e-4) d.set(0, 0, 1);
        d.normalize();
        const dist = Math.hypot(T.x, T.z + 9);
        const back = 26 + dist * 0.35;
        const p = new THREE.Vector3(-d.x * back * 0.5, 16 + dist * 0.28, -9 - d.z * back * 0.5);
        p.x += T.x * 0.25; p.z += (T.z + 9) * 0.25;
        const fov = THREE.MathUtils.clamp(55 - dist * 0.25, 28, 55);
        return { p, l: T.clone().setY(Math.max(0, T.y * 0.6)), fov, lerp: 3.5 };
      }
      case 'wide':
        return { p: new THREE.Vector3(0, 55, -95), l: new THREE.Vector3(T.x * 0.5, 0, T.z * 0.5), fov: 50, lerp: 2 };
      case 'replay':
        return { p: new THREE.Vector3(30, 3.5, T.z * 0.6 - 4), l: T.clone(), fov: THREE.MathUtils.clamp(14 + Math.abs(T.z) * 0.4 + Math.abs(T.x) * 0.4, 12, 45), lerp: 6 };
      case 'celebrate': {
        const a = this.t * 0.25;
        const c = this.celebrateCenter;
        return { p: new THREE.Vector3(c.x + Math.sin(a) * 6, 1.8, c.z + Math.cos(a) * 6), l: c.clone().setY(1.3), fov: 40, lerp: 2 };
      }
    }
  }

  private compute(dt: number, snap: boolean) {
    const d = this.desired();
    const k = snap ? 1 : 1 - Math.exp(-d.lerp * 4 * dt);
    if (this.mode === 'bat' || this.mode === 'bowl' || this.mode === 'menu' || this.mode === 'debug' || snap) {
      this.pos.copy(d.p); this.look.copy(d.l); this.fov = d.fov;
    } else {
      this.pos.lerp(d.p, k); this.look.lerp(d.l, Math.min(1, k * 1.8)); this.fov += (d.fov - this.fov) * k;
    }
    this.camera.position.copy(this.pos);
    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.1;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.1;
      this.shake = Math.max(0, this.shake - dt * 3);
    }
    this.camera.lookAt(this.look);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }

  update(dt: number) { this.t += dt; this.compute(dt, false); }
}
