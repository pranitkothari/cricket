import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'lUA', 'lFA', 'lH', 'rUA', 'rFA', 'rH', 'lTh', 'lSh', 'lFt', 'rTh', 'rSh', 'rFt'] as const;
export type JointName = (typeof JOINTS)[number];
export type V3 = [number, number, number];
export interface BatKey { p: V3; d: V3; f?: V3; }
export type Pose = Partial<Record<JointName, V3>> & { hp?: V3; bat?: BatKey };
export interface Clip {
  name: string; dur: number; loop?: boolean;
  keys: { t: number; pose: Pose }[];
  batMode?: 'hands' | 'carry' | 'none' | 'keep';
}

export interface Kit {
  shirt: number; trim: number; trousers: number; skin: number; helmet: number;
  role: 'batter' | 'fielder' | 'keeper' | 'umpire' | 'bowler';
  number?: number; name?: string;
}

const D2R = Math.PI / 180;
const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: number, rough = 0.6, metal = 0, extra = ''): THREE.MeshStandardMaterial {
  const key = `${color}-${rough}-${metal}-${extra}`;
  let m = matCache.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); matCache.set(key, m); }
  return m;
}
const geoCache = new Map<string, THREE.BufferGeometry>();
function capsule(r: number, len: number) {
  const k = `c${r}-${len}`;
  let g = geoCache.get(k);
  if (!g) { g = new THREE.CapsuleGeometry(r, len, 6, 14); g.translate(0, -len / 2 - r * 0.2, 0); geoCache.set(k, g); }
  return g;
}
function sphere(r: number) {
  const k = `s${r}`;
  let g = geoCache.get(k);
  if (!g) { g = new THREE.SphereGeometry(r, 20, 14); geoCache.set(k, g); }
  return g;
}
function box(w: number, h: number, d: number) {
  const k = `b${w}-${h}-${d}`;
  let g = geoCache.get(k);
  if (!g) { g = new THREE.BoxGeometry(w, h, d); geoCache.set(k, g); }
  return g;
}

function numberTexture(num: number, name: string, color: number): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = '#' + color.toString(16).padStart(6, '0');
  g.textAlign = 'center';
  g.font = 'bold 40px Arial';
  g.fillText(name.toUpperCase().slice(0, 10), 128, 60);
  g.font = 'bold 150px Arial';
  g.fillText(String(num), 128, 210);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeBat(): THREE.Group {
  const bat = new THREE.Group();
  const willow = new THREE.MeshStandardMaterial({ color: 0xe9d3a3, roughness: 0.55 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.9 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.3, 10), grip);
  handle.position.y = -0.15;
  bat.add(handle);
  // blade with a raised spine on the back
  const shape = new THREE.Shape();
  shape.moveTo(-0.054, 0); shape.lineTo(0.054, 0); shape.lineTo(0.054, -0.54);
  shape.quadraticCurveTo(0.054, -0.56, 0.04, -0.56); shape.lineTo(-0.04, -0.56);
  shape.quadraticCurveTo(-0.054, -0.56, -0.054, -0.54); shape.closePath();
  const bladeG = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.004, bevelSegments: 2 });
  bladeG.translate(0, -0.3, -0.011);
  const blade = new THREE.Mesh(bladeG, willow);
  bat.add(blade);
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.46, 12, 1, false, Math.PI / 2, Math.PI), willow);
  spine.scale.set(1.2, 1, 0.9);
  spine.position.set(0, -0.62, -0.012);
  bat.add(spine);
  // sticker
  const sticker = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.2), new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5 }));
  sticker.position.set(0, -0.48, -0.042); sticker.rotation.y = Math.PI;
  bat.add(sticker);
  bat.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; } });
  return bat;
}

const DOWN = new THREE.Vector3(0, -1, 0);
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _m = new THREE.Matrix4();

export class Humanoid {
  root = new THREE.Group();
  j: Record<JointName, THREE.Group> = {} as any;
  bat: THREE.Group | null = null;
  batMode: 'hands' | 'carry' | 'none' = 'none';
  clip: Clip | null = null;
  time = 0;
  speed = 1;
  private blendFrom: Float32Array | null = null;
  private blendFromHp = new THREE.Vector3();
  private blendFromBat: BatKey | null = null;
  private blendT = 0; private blendDur = 0;
  private curHp = new THREE.Vector3();
  private curBat: BatKey | null = null;
  readonly UA = 0.29; readonly FA = 0.27;
  heading = 0;
  ball: THREE.Object3D | null = null; // optional ball held in right hand
  lookTarget: THREE.Vector3 | null = null;
  userData: any = {};

  constructor(public kit: Kit) {
    this.build();
  }

  private joint(name: JointName, parent: THREE.Object3D, x: number, y: number, z: number) {
    const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); parent.add(g); this.j[name] = g; return g;
  }

  private build() {
    const k = this.kit;
    const shirt = mat(k.shirt, 0.62), trim = mat(k.trim, 0.55), trousers = mat(k.trousers, 0.7), skin = mat(k.skin, 0.5);
    const white = mat(0xf4f4f0, 0.6), shoe = mat(k.role === 'umpire' ? 0x202020 : 0xf0f0f0, 0.45);
    const isBat = k.role === 'batter', isKeeper = k.role === 'keeper', isUmp = k.role === 'umpire';
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); mesh.castShadow = true; mesh.receiveShadow = false; parent.add(mesh); return mesh;
    };
    const hips = this.joint('hips', this.root, 0, 0.95, 0);
    add(hips, sphere(0.15), trousers, 0, -0.02, 0, 1.12, 0.8, 0.82);
    const spine = this.joint('spine', hips, 0, 0.1, 0);
    add(spine, capsule(0.135, 0.1), shirt, 0, 0.2, 0, 1.08, 1, 0.78);
    const chest = this.joint('chest', spine, 0, 0.17, 0);
    add(chest, capsule(0.165, 0.12), shirt, 0, 0.26, 0, 1.14, 1, 0.74);
    add(chest, new THREE.TorusGeometry(0.06, 0.014, 6, 16), trim, 0, 0.255, 0.0, 1.05, 1, 0.9).rotation.x = Math.PI / 2;
    add(chest, box(0.36, 0.035, 0.23), trim, 0, 0.12, 0, 1, 1, 1).visible = !isUmp;
    if (k.number !== undefined && !isUmp) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), new THREE.MeshStandardMaterial({ map: numberTexture(k.number, k.name ?? '', k.trim), transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
      p.position.set(0, 0.07, -0.128); p.rotation.y = Math.PI; chest.add(p);
    }
    if (isUmp) {
      // umpire coat and broad hat
      add(chest, capsule(0.172, 0.12), mat(0x111111, 0.8), 0, 0.26, 0, 1.15, 1.02, 0.76);
    }
    const neck = this.joint('neck', chest, 0, 0.27, 0);
    add(neck, new THREE.CylinderGeometry(0.048, 0.055, 0.1, 10), skin, 0, 0.03, 0);
    const head = this.joint('head', neck, 0, 0.08, 0);
    add(head, sphere(0.1), skin, 0, 0.1, 0.01, 0.92, 1.1, 1.0);
    add(head, box(0.03, 0.03, 0.04), skin, 0, 0.08, 0.1); // nose
    add(head, sphere(0.022), skin, 0.093, 0.09, 0, 0.6, 1, 1); add(head, sphere(0.022), skin, -0.093, 0.09, 0, 0.6, 1, 1);
    const hair = mat(0x1a120c, 0.8);
    const helmetMat = mat(k.helmet, 0.35, 0.1);
    if (isBat || isKeeper) {
      const h = add(head, new THREE.SphereGeometry(0.125, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), helmetMat, 0, 0.115, -0.005, 0.95, 1.05, 1.05);
      h.rotation.x = -0.15;
      add(head, new THREE.CylinderGeometry(0.12, 0.13, 0.012, 20, 1, false, -Math.PI / 2, Math.PI), helmetMat, 0, 0.16, 0.035).scale.set(0.95, 1, 1.25);
      const grille = mat(0x9aa3ab, 0.3, 0.8);
      for (let i = 0; i < 3; i++) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.005, 4, 18, Math.PI), grille);
        t.rotation.set(Math.PI / 2 + 0.15, 0, Math.PI); t.position.set(0, 0.11 - i * 0.04, 0.025); t.scale.set(0.92, 1.12, 1); head.add(t);
      }
      add(head, box(0.006, 0.12, 0.006), grille, 0, 0.05, 0.135);
    } else if (isUmp) {
      add(head, new THREE.SphereGeometry(0.108, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(0xf5f5f0, 0.8), 0, 0.13, 0);
      add(head, new THREE.CylinderGeometry(0.2, 0.2, 0.01, 24), mat(0xf5f5f0, 0.8), 0, 0.14, 0);
    } else {
      add(head, new THREE.SphereGeometry(0.108, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(k.helmet, 0.7), 0, 0.12, 0, 1, 0.9, 1);
      add(head, new THREE.CylinderGeometry(0.075, 0.08, 0.008, 16, 1, false, -Math.PI / 2, Math.PI), mat(k.helmet, 0.7), 0, 0.13, 0.08).scale.set(1.2, 1, 1.3);
      add(head, box(0.15, 0.025, 0.02), mat(0x111111, 0.15, 0.6), 0, 0.105, 0.095); // sunglasses
      add(head, sphere(0.1), hair, 0, 0.1, -0.02, 0.95, 0.9, 0.95);
    }
    // arms
    for (const side of [1, -1]) {
      const p = side === 1 ? 'l' : 'r';
      const ua = this.joint((p + 'UA') as JointName, chest, side * 0.2, 0.2, 0);
      add(ua, sphere(0.068), shirt, 0, -0.01, 0);
      add(ua, capsule(0.058, 0.13), isUmp ? mat(0x111111, 0.8) : shirt, 0, 0, 0);
      add(ua, capsule(0.048, 0.2), isUmp ? mat(0x111111, 0.8) : skin, 0, -0.02, 0);
      const fa = this.joint((p + 'FA') as JointName, ua, 0, -this.UA, 0);
      add(fa, capsule(0.043, 0.19), isUmp ? mat(0x111111, 0.8) : skin, 0, 0, 0);
      const h = this.joint((p + 'H') as JointName, fa, 0, -this.FA, 0);
      if (isBat || isKeeper) {
        add(h, box(0.085, 0.11, 0.07), isKeeper ? mat(0xf0f0f0, 0.7) : white, 0, -0.04, 0);
        add(h, box(0.06, 0.05, 0.03), mat(k.trim, 0.6), 0, -0.02, 0.04);
      } else add(h, box(0.06, 0.09, 0.03), skin, 0, -0.045, 0);
    }
    // legs
    for (const side of [1, -1]) {
      const p = side === 1 ? 'l' : 'r';
      const th = this.joint((p + 'Th') as JointName, hips, side * 0.095, -0.03, 0);
      add(th, capsule(0.078, 0.3), trousers, 0, 0, 0);
      const sh = this.joint((p + 'Sh') as JointName, th, 0, -0.43, 0);
      add(sh, capsule(0.058, 0.3), trousers, 0, 0, 0);
      if (isBat || isKeeper) {
        add(sh, box(0.15, 0.48, 0.07), white, 0, -0.17, 0.07);
        add(sh, box(0.06, 0.48, 0.04), white, 0, -0.17, 0.11);
        add(sh, sphere(0.07), white, 0, 0.02, 0.07, 1.1, 0.8, 0.6);
      }
      const ft = this.joint((p + 'Ft') as JointName, sh, 0, -0.43, 0);
      add(ft, box(0.1, 0.07, 0.27), shoe, 0, -0.045, 0.06);
      add(ft, box(0.102, 0.012, 0.272), mat(0x333333, 0.9), 0, -0.078, 0.06);
    }
    this.mergeJointMeshes();
    if (isBat) { this.bat = makeBat(); this.root.add(this.bat); this.batMode = 'hands'; }
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  }

  /** Merge the static meshes attached to each joint by material to cut draw calls ~4x. */
  private mergeJointMeshes() {
    for (const n of JOINTS) {
      const g = this.j[n];
      const meshes = g.children.filter((c) => (c as THREE.Mesh).isMesh && (c as THREE.Mesh).visible) as THREE.Mesh[];
      const byMat = new Map<THREE.Material, THREE.Mesh[]>();
      for (const m of meshes) { const mt = m.material as THREE.Material; const l = byMat.get(mt) ?? []; l.push(m); byMat.set(mt, l); }
      for (const [mt, list] of byMat) {
        if (list.length < 2) continue;
        const geos = list.map((m) => { m.updateMatrix(); let geo = m.geometry.clone().applyMatrix4(m.matrix); if (geo.index) geo = geo.toNonIndexed(); for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k); return geo; });
        const merged = mergeGeometries(geos, false);
        if (!merged) continue;
        for (const m of list) g.remove(m);
        const mesh = new THREE.Mesh(merged, mt); mesh.castShadow = true; g.add(mesh);
      }
    }
  }

  setPosition(x: number, z: number) { this.root.position.set(x, 0, z); }
  setHeading(rad: number) { this.heading = rad; this.root.rotation.y = rad; }
  faceTowards(x: number, z: number) { this.setHeading(Math.atan2(x - this.root.position.x, z - this.root.position.z)); }

  play(clip: Clip, opts: { blend?: number; speed?: number; time?: number } = {}) {
    if (this.clip === clip && clip.loop && opts.time === undefined) { if (opts.speed !== undefined) this.speed = opts.speed; return; }
    const blend = opts.blend ?? 0.15;
    if (this.clip && blend > 0) {
      this.blendFrom = new Float32Array(JOINTS.length * 3);
      JOINTS.forEach((n, i) => { const r = this.j[n].rotation; this.blendFrom![i * 3] = r.x; this.blendFrom![i * 3 + 1] = r.y; this.blendFrom![i * 3 + 2] = r.z; });
      this.blendFromHp.copy(this.curHp);
      this.blendFromBat = this.curBat ? { p: [...this.curBat.p] as V3, d: [...this.curBat.d] as V3, f: this.curBat.f ? [...this.curBat.f] as V3 : undefined } : null;
      this.blendT = 0; this.blendDur = blend;
    } else this.blendFrom = null;
    this.clip = clip; this.time = opts.time ?? 0; this.speed = opts.speed ?? 1;
    if (clip.batMode && clip.batMode !== 'keep' && this.bat) this.setBatMode(clip.batMode);
  }

  setBatMode(m: 'hands' | 'carry' | 'none') {
    if (!this.bat || this.batMode === m) return;
    this.batMode = m;
    if (m === 'carry') {
      this.j.rH.add(this.bat);
      this.bat.position.set(0, -0.06, 0.02);
      this.bat.rotation.set(-Math.PI * 0.62, 0, 0);
    } else {
      this.root.add(this.bat);
    }
    this.bat.visible = m !== 'none';
  }

  get clipDone() { return !!this.clip && !this.clip.loop && this.time >= this.clip.dur; }

  update(dt: number) {
    if (!this.clip) return;
    this.time += dt * this.speed;
    let t = this.time;
    if (this.clip.loop) t = ((t % this.clip.dur) + this.clip.dur) % this.clip.dur;
    else t = Math.min(t, this.clip.dur);
    const pose = sampleClip(this.clip, t);
    let w = 1;
    if (this.blendFrom) {
      this.blendT += dt;
      w = Math.min(1, this.blendT / this.blendDur);
      w = w * w * (3 - 2 * w);
      if (w >= 1) this.blendFrom = null;
    }
    JOINTS.forEach((n, i) => {
      const v = pose[n] ?? [0, 0, 0];
      let x = v[0] * D2R, y = v[1] * D2R, z = v[2] * D2R;
      if (this.blendFrom && w < 1) {
        x = this.blendFrom[i * 3] + (x - this.blendFrom[i * 3]) * w;
        y = this.blendFrom[i * 3 + 1] + (y - this.blendFrom[i * 3 + 1]) * w;
        z = this.blendFrom[i * 3 + 2] + (z - this.blendFrom[i * 3 + 2]) * w;
      }
      this.j[n].rotation.set(x, y, z);
    });
    const hp = pose.hp ?? [0, 0, 0];
    this.curHp.set(hp[0], hp[1], hp[2]);
    if (this.blendFrom && w < 1) this.curHp.lerpVectors(this.blendFromHp, this.curHp, w);
    this.j.hips.position.set(this.curHp.x, 0.95 + this.curHp.y, this.curHp.z);
    // head look-at override (yaw only, relative)
    if (this.lookTarget) {
      this.root.updateMatrixWorld(true);
      const hw = this.j.neck.getWorldPosition(_v1);
      const dir = _v2.copy(this.lookTarget).sub(hw);
      const parentQ = this.j.neck.getWorldQuaternion(_q1).invert();
      dir.applyQuaternion(parentQ);
      const yaw = Math.atan2(dir.x, dir.z);
      const pitch = -Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
      this.j.head.rotation.set(THREE.MathUtils.clamp(pitch, -0.6, 0.6), THREE.MathUtils.clamp(yaw, -1.4, 1.4), 0);
    }
    if (this.bat && this.batMode === 'hands') {
      let bk = pose.bat ?? this.curBat;
      if (bk) {
        if (this.blendFromBat && w < 1) bk = lerpBat(this.blendFromBat, bk, w);
        this.curBat = bk;
        this.applyBat(bk);
      }
    }
  }

  private applyBat(bk: BatKey) {
    const bat = this.bat!;
    const d = _v1.set(bk.d[0], bk.d[1], bk.d[2]).normalize();
    const yAxis = _v2.copy(d).negate();
    const f = bk.f ?? [1, 0, 0];
    const zAxis = _v3.set(f[0], f[1], f[2]);
    zAxis.addScaledVector(yAxis, -zAxis.dot(yAxis));
    if (zAxis.lengthSq() < 1e-4) zAxis.set(0, 0, 1).addScaledVector(yAxis, -yAxis.z);
    zAxis.normalize();
    const xAxis = _v4.crossVectors(yAxis, zAxis).normalize();
    _m.makeBasis(xAxis, yAxis, zAxis);
    bat.quaternion.setFromRotationMatrix(_m);
    bat.position.set(bk.p[0], bk.p[1], bk.p[2]);
    // IK both hands onto the handle
    this.root.updateMatrixWorld(true);
    const top = bat.localToWorld(new THREE.Vector3(0, -0.04, 0));
    const bottom = bat.localToWorld(new THREE.Vector3(0, -0.15, 0));
    const pole = (side: number) => this.root.localToWorld(new THREE.Vector3(side * 0.6, 0.4, -0.5 + bk.p[2]));
    this.solveArm('l', top, pole(1));
    this.solveArm('r', bottom, pole(-1));
    const bq = bat.getWorldQuaternion(_q2);
    for (const s of ['lH', 'rH'] as const) {
      const h = this.j[s];
      const pq = h.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
      h.quaternion.copy(pq.multiply(bq));
      h.rotateX(Math.PI);
    }
  }

  solveArm(side: 'l' | 'r', target: THREE.Vector3, pole: THREE.Vector3) {
    const ua = this.j[(side + 'UA') as JointName], fa = this.j[(side + 'FA') as JointName];
    const S = ua.getWorldPosition(new THREE.Vector3());
    const D = target.clone().sub(S);
    const L1 = this.UA, L2 = this.FA + 0.04;
    const dist = THREE.MathUtils.clamp(D.length(), 0.05, L1 + L2 - 0.002);
    const dir = D.normalize();
    const a = THREE.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
    const perp = pole.clone().sub(S);
    perp.addScaledVector(dir, -perp.dot(dir));
    if (perp.lengthSq() < 1e-6) perp.set(0, -1, 0);
    perp.normalize();
    const E = S.clone().addScaledVector(dir, L1 * a).addScaledVector(perp, L1 * Math.sqrt(1 - a * a));
    const T = S.clone().addScaledVector(dir, dist);
    const upDir = E.clone().sub(S).normalize();
    const pq = ua.parent!.getWorldQuaternion(new THREE.Quaternion());
    const qw = new THREE.Quaternion().setFromUnitVectors(DOWN, upDir);
    ua.quaternion.copy(pq.clone().invert().multiply(qw));
    ua.updateMatrixWorld(true);
    const foreDir = T.sub(E).normalize();
    const uq = ua.getWorldQuaternion(new THREE.Quaternion());
    const qw2 = new THREE.Quaternion().setFromUnitVectors(DOWN, foreDir);
    fa.quaternion.copy(uq.invert().multiply(qw2));
    fa.updateMatrixWorld(true);
  }

  handWorld(side: 'l' | 'r', out = new THREE.Vector3()) {
    this.root.updateMatrixWorld(true);
    return this.j[(side + 'H') as JointName].localToWorld(out.set(0, -0.06, 0));
  }

  // --- replay snapshot ---
  static SNAP = 4 + JOINTS.length * 4 + 3 + 7 + 1;
  writeSnap(buf: Float32Array, o: number) {
    buf[o++] = this.root.position.x; buf[o++] = this.root.position.y; buf[o++] = this.root.position.z; buf[o++] = this.root.rotation.y;
    for (const n of JOINTS) { const q = this.j[n].quaternion; buf[o++] = q.x; buf[o++] = q.y; buf[o++] = q.z; buf[o++] = q.w; }
    const hp = this.j.hips.position; buf[o++] = hp.x; buf[o++] = hp.y; buf[o++] = hp.z;
    if (this.bat) {
      const b = this.bat; buf[o++] = b.position.x; buf[o++] = b.position.y; buf[o++] = b.position.z;
      buf[o++] = b.quaternion.x; buf[o++] = b.quaternion.y; buf[o++] = b.quaternion.z; buf[o++] = b.quaternion.w;
    } else o += 7;
    buf[o++] = this.batMode === 'hands' ? 0 : this.batMode === 'carry' ? 1 : 2;
  }
  readSnap(buf: Float32Array, o: number) {
    this.root.position.set(buf[o], buf[o + 1], buf[o + 2]); this.root.rotation.y = buf[o + 3]; o += 4;
    for (const n of JOINTS) { this.j[n].quaternion.set(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]); o += 4; }
    this.j.hips.position.set(buf[o], buf[o + 1], buf[o + 2]); o += 3;
    const mode = buf[o + 7];
    if (this.bat) {
      this.setBatMode(mode === 0 ? 'hands' : mode === 1 ? 'carry' : 'none');
      if (mode === 0) { this.bat.position.set(buf[o], buf[o + 1], buf[o + 2]); this.bat.quaternion.set(buf[o + 3], buf[o + 4], buf[o + 5], buf[o + 6]); }
    }
  }
}

function lerpBat(a: BatKey, b: BatKey, w: number): BatKey {
  const l = (x: V3, y: V3): V3 => [x[0] + (y[0] - x[0]) * w, x[1] + (y[1] - x[1]) * w, x[2] + (y[2] - x[2]) * w];
  return { p: l(a.p, b.p), d: l(a.d, b.d), f: a.f && b.f ? l(a.f, b.f) : b.f ?? a.f };
}

function cr(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function sampleClip(c: Clip, t: number): Pose {
  const keys = c.keys;
  if (keys.length === 1) return keys[0].pose;
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const k1 = keys[i], k2 = keys[i + 1];
  const k0 = keys[i - 1] ?? (c.loop ? keys[keys.length - 2] : k1);
  const k3 = keys[i + 2] ?? (c.loop ? keys[1] : k2);
  const span = Math.max(1e-5, k2.t - k1.t);
  const u = THREE.MathUtils.clamp((t - k1.t) / span, 0, 1);
  const out: Pose = {};
  const keysToBlend = new Set<string>([...Object.keys(k1.pose), ...Object.keys(k2.pose)]);
  for (const name of keysToBlend) {
    if (name === 'bat') continue;
    const g = (p: Pose): V3 => ((p as any)[name] as V3) ?? [0, 0, 0];
    const a = g(k0.pose), b = g(k1.pose), cc = g(k2.pose), d = g(k3.pose);
    (out as any)[name] = [cr(a[0], b[0], cc[0], d[0], u), cr(a[1], b[1], cc[1], d[1], u), cr(a[2], b[2], cc[2], d[2], u)];
  }
  if (k1.pose.bat && k2.pose.bat) {
    const a = k0.pose.bat ?? k1.pose.bat, b = k1.pose.bat, cc = k2.pose.bat, d = k3.pose.bat ?? k2.pose.bat;
    const crv = (A: V3, B: V3, C: V3, Dd: V3): V3 => [cr(A[0], B[0], C[0], Dd[0], u), cr(A[1], B[1], C[1], Dd[1], u), cr(A[2], B[2], C[2], Dd[2], u)];
    out.bat = { p: crv(a.p, b.p, cc.p, d.p), d: crv(a.d, b.d, cc.d, d.d), f: b.f && cc.f ? crv(a.f ?? b.f, b.f, cc.f, d.f ?? cc.f) : cc.f ?? b.f };
  } else if (k1.pose.bat || k2.pose.bat) out.bat = (u < 0.5 ? k1.pose.bat : k2.pose.bat) ?? k1.pose.bat ?? k2.pose.bat;
  return out;
}
