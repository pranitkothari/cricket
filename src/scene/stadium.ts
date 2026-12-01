import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { BOUNDARY_X, BOUNDARY_Z, HALF_PITCH, POPPING, boundaryRadiusAt } from '../game/ballphys';

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; }
function rand(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

function grassTexture(maxAniso: number): THREE.CanvasTexture {
  const S = 2048, W = 180; // meters covered
  const [c, g] = canvas(S, S);
  const r = rand(7);
  const px = S / W;
  // base
  g.fillStyle = '#2f6e1f'; g.fillRect(0, 0, S, S);
  // mowing stripes along z (rows) — alternating light/dark, plus subtle circle around square
  const stripeW = 5.5 * px;
  for (let i = 0; i * stripeW < S; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,220,0.07)' : 'rgba(0,30,0,0.08)';
    g.fillRect(i * stripeW, 0, stripeW, S);
  }
  // cross-hatch faint
  for (let i = 0; i * stripeW < S; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,220,0.025)' : 'rgba(0,30,0,0.03)';
    g.fillRect(0, i * stripeW, S, stripeW);
  }
  // inner square slightly different
  g.fillStyle = 'rgba(120,160,60,0.10)';
  g.beginPath(); g.ellipse(S / 2, S / 2, 27 * px, 30 * px, 0, 0, Math.PI * 2); g.fill();
  // 30-yard circle (dashed white discs)
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 60) {
    const rr = 27.4;
    const x = S / 2 + Math.sin(a) * rr * px, y = S / 2 + Math.cos(a) * (rr + 6) * px;
    g.beginPath(); g.arc(x, y, 0.25 * px, 0, Math.PI * 2); g.fill();
  }
  // noise speckle
  const img = g.getImageData(0, 0, S, S); const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * 18;
    d[i] += n * 0.6; d[i + 1] += n; d[i + 2] += n * 0.4;
  }
  g.putImageData(img, 0, 0);
  // worn patches near bowler run-ups
  g.fillStyle = 'rgba(150,130,80,0.18)';
  for (const sz of [1, -1]) { g.beginPath(); g.ellipse(S / 2, S / 2 - sz * 14 * px, 1.4 * px, 4 * px, 0, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  return t;
}

function noiseTexture(size: number, seed: number, amp = 255): THREE.CanvasTexture {
  const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size); const r = rand(seed);
  for (let i = 0; i < img.data.length; i += 4) { const v = 128 + (r() - 0.5) * amp; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

function pitchTexture(maxAniso: number): THREE.CanvasTexture {
  const PX = 80, Wm = 3.4, Lm = 24;
  const [c, g] = canvas(Math.round(Wm * PX), Math.round(Lm * PX));
  const r = rand(11);
  const grd = g.createLinearGradient(0, 0, c.width, 0);
  grd.addColorStop(0, '#b8a36b'); grd.addColorStop(0.5, '#cdb985'); grd.addColorStop(1, '#b8a36b');
  g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
  // grass tint at edges
  g.fillStyle = 'rgba(110,140,60,0.25)'; g.fillRect(0, 0, 0.22 * PX, c.height); g.fillRect(c.width - 0.22 * PX, 0, 0.22 * PX, c.height);
  // speckle + cracks
  const img = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < img.data.length; i += 4) { const n = (r() - 0.5) * 26; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n * 0.8; }
  g.putImageData(img, 0, 0);
  g.strokeStyle = 'rgba(90,70,40,0.35)'; g.lineWidth = 1.2;
  for (let i = 0; i < 70; i++) {
    let x = r() * c.width, y = r() * c.height; g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 6; s++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); }
    g.stroke();
  }
  // footmarks / scuffs near creases
  g.fillStyle = 'rgba(120,95,55,0.35)';
  for (const end of [-1, 1]) for (let i = 0; i < 40; i++) {
    const y = c.height / 2 + end * (POPPING + 0.3 + r() * 2.5) * PX, x = c.width / 2 + (r() - 0.5) * 1.6 * PX;
    g.beginPath(); g.ellipse(x, y, 4 + r() * 6, 8 + r() * 8, r() * 3, 0, Math.PI * 2); g.fill();
  }
  // crease markings
  g.fillStyle = '#fbfbf6';
  const line = (x0: number, y0: number, x1: number, y1: number, w = 0.05) => {
    const lw = w * PX;
    if (Math.abs(y1 - y0) < 0.001) g.fillRect(c.width / 2 + x0 * PX, c.height / 2 + y0 * PX - lw / 2, (x1 - x0) * PX, lw);
    else g.fillRect(c.width / 2 + x0 * PX - lw / 2, c.height / 2 + y0 * PX, lw, (y1 - y0) * PX);
  };
  for (const end of [-1, 1]) {
    const bz = end * HALF_PITCH, pz = end * POPPING;
    line(-1.6, pz, 1.6, pz);                 // popping crease
    line(-1.32, bz, 1.32, bz);               // bowling crease
    for (const sx of [-1.32, 1.32]) line(sx, Math.min(bz + end * 1.22, pz), sx, Math.max(bz + end * 1.22, pz) + 0.0001); // return creases
    // wide guide lines
    for (const sx of [-0.89, 0.89]) line(sx, Math.min(pz, pz - end * 0.6), sx, Math.max(pz, pz - end * 0.6));
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  return t;
}

const ADS = ['क्रिकेट कोला', 'SUPERBAT', 'भारत टायर्स', 'NOVA PAY', 'चाय टाइम', 'SKYLINE AIR', 'धमाका TV', 'ZEST ENERGY', 'स्मार्ट फ़ोन', 'GLOBAL BANK'];
const AD_COLORS = ['#c8102e', '#0b3d91', '#ff7a00', '#00875a', '#6a1b9a', '#111111', '#e0b100', '#007c91'];

function adTexture(): THREE.CanvasTexture {
  const W = 4096, H = 64;
  const [c, g] = canvas(W, H);
  const seg = W / ADS.length;
  ADS.forEach((txt, i) => {
    g.fillStyle = AD_COLORS[i % AD_COLORS.length]; g.fillRect(i * seg, 0, seg, H);
    g.fillStyle = '#ffffff'; g.font = 'bold 40px "Noto Sans Devanagari", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(txt, i * seg + seg / 2, H / 2 + 2);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = 3; return t;
}

export class Stadium {
  group = new THREE.Group();
  sun: THREE.DirectionalLight;
  crowdUniforms = { uTime: { value: 0 }, uExcite: { value: 0 } };
  screenCanvas: HTMLCanvasElement; screenTex: THREE.CanvasTexture;
  marker: THREE.Mesh;
  pitchRing: THREE.Mesh;
  ballShadow: THREE.Mesh;

  constructor(public scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    scene.add(this.group);
    // sky
    const sky = new Sky(); sky.scale.setScalar(4000);
    const su = sky.material.uniforms;
    su['turbidity'].value = 2.5; su['rayleigh'].value = 2.2; su['mieCoefficient'].value = 0.004; su['mieDirectionalG'].value = 0.85;
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(50), THREE.MathUtils.degToRad(140));
    su['sunPosition'].value.copy(sunDir);
    scene.add(sky);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene(); const sky2 = new Sky(); sky2.scale.setScalar(1000);
    Object.assign(sky2.material.uniforms['sunPosition'].value, sunDir); sky2.material.uniforms['turbidity'].value = 2.5; sky2.material.uniforms['rayleigh'].value = 2.2;
    envScene.add(sky2);
    scene.environment = pmrem.fromScene(envScene, 0, 0.1, 5000).texture;
    scene.environmentIntensity = 0.35;
    scene.fog = new THREE.Fog(0xcfd8e3, 260, 1600);

    const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x2f4a22, 0.35); scene.add(hemi);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.3);
    this.sun.position.copy(sunDir).multiplyScalar(150);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera;
    sc.left = -80; sc.right = 80; sc.top = 80; sc.bottom = -80; sc.near = 10; sc.far = 400;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
    scene.add(this.sun); scene.add(this.sun.target);

    // ground
    const grass = grassTexture(maxAniso);
    const bump = noiseTexture(256, 3, 255); bump.repeat.set(220, 220);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 128), new THREE.MeshStandardMaterial({ map: grass, roughness: 0.92, bumpMap: bump, bumpScale: 0.6 }));
    // map uv: circle uv spans radius 90 -> texture covers 180m
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    this.group.add(ground);

    // pitch
    const pt = pitchTexture(maxAniso);
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 24), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.85, bumpMap: noiseTexture(128, 5, 200), bumpScale: 0.4 }));
    (pitch.material as THREE.MeshStandardMaterial).bumpMap!.repeat.set(6, 40);
    pitch.rotation.x = -Math.PI / 2; pitch.position.y = 0.004; pitch.receiveShadow = true;
    this.group.add(pitch);

    // boundary rope
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 256; i++) { const a = (i / 256) * Math.PI * 2; const x = Math.sin(a), z = Math.cos(a); const R = boundaryRadiusAt(x, z); pts.push(new THREE.Vector3(x * R, 0.09, z * R)); }
    const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 512, 0.09, 8, true), new THREE.MeshStandardMaterial({ color: 0xf3f3f3, roughness: 0.6 }));
    rope.castShadow = true; this.group.add(rope);
    // ad boards ring (elliptical)
    const adTex = adTexture();
    const boardPts: number[] = []; const uv: number[] = []; const idx: number[] = [];
    const N = 220; let acc = 0; let prev: THREE.Vector2 | null = null;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2; const x = Math.sin(a) * (BOUNDARY_X + 5), z = Math.cos(a) * (BOUNDARY_Z + 5);
      const v = new THREE.Vector2(x, z); if (prev) acc += v.distanceTo(prev); prev = v;
      boardPts.push(x, 0, z, x, 1.1, z); uv.push(acc / 40, 0, acc / 40, 1);
      if (i < N) { const b = i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(boardPts, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bg.setIndex(idx); bg.computeVertexNormals();
    const adMat = new THREE.MeshStandardMaterial({ map: adTex, emissive: 0xffffff, emissiveMap: adTex, emissiveIntensity: 0.35, side: THREE.DoubleSide, roughness: 0.4 });
    adTex.repeat.set(-1 / 10, 1); // one 4096px strip spans 10 ads = 400m of boards
    const boards = new THREE.Mesh(bg, adMat); boards.castShadow = true; this.group.add(boards);

    // perimeter wall and stands (circular)
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(84, 84, 3, 128, 1, true), new THREE.MeshStandardMaterial({ color: 0x1f3550, roughness: 0.7, side: THREE.BackSide }));
    wall.position.y = 1.5; wall.receiveShadow = true; this.group.add(wall);
    const apron = new THREE.Mesh(new THREE.RingGeometry(78, 90, 96), new THREE.MeshStandardMaterial({ color: 0x356b27, roughness: 0.95 }));
    apron.rotation.x = -Math.PI / 2; apron.position.y = 0.01; this.group.add(apron);
    this.buildStands();
    this.buildLights();
    this.buildSightscreens();
    this.screenCanvas = document.createElement('canvas'); this.screenCanvas.width = 1024; this.screenCanvas.height = 512;
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas); this.screenTex.colorSpace = THREE.SRGBColorSpace;
    this.buildScreen();

    // pitch marker (bowling aim) and predicted pitching ring
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.26, 40), new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false }));
    this.marker.renderOrder = 10;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 32), new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.35, depthWrite: false, depthTest: false })); dot.renderOrder = 10; this.marker.add(dot);
    this.marker.rotation.x = -Math.PI / 2; this.marker.position.y = 0.02; this.marker.visible = false; this.group.add(this.marker);
    this.pitchRing = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 32), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.85, depthWrite: false }));
    this.pitchRing.rotation.x = -Math.PI / 2; this.pitchRing.position.y = 0.02; this.pitchRing.visible = false; this.group.add(this.pitchRing);
    this.ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    this.ballShadow.rotation.x = -Math.PI / 2; this.ballShadow.position.y = 0.012; this.group.add(this.ballShadow);
  }

  private buildStands() {
    // tiered bowl: profile r -> h
    const tiers = [
      { r0: 86, r1: 112, h0: 3.2, h1: 22, rows: 26 },
      { r0: 114, r1: 136, h0: 26, h1: 44, rows: 20 },
    ];
    const concrete = new THREE.MeshStandardMaterial({ color: 0x5d636d, roughness: 0.9 });
    const seatColors = [0x1d4ed8, 0xdc2626, 0xf59e0b, 0x10b981, 0x6b21a8, 0xe5e7eb];
    for (const [ti, t] of tiers.entries()) {
      const profile: THREE.Vector2[] = [];
      for (let i = 0; i <= t.rows; i++) {
        const r = t.r0 + ((t.r1 - t.r0) * i) / t.rows, h = t.h0 + ((t.h1 - t.h0) * i) / t.rows;
        profile.push(new THREE.Vector2(r, h - 0.4)); profile.push(new THREE.Vector2(r + (t.r1 - t.r0) / t.rows, h - 0.4));
      }
      profile.push(new THREE.Vector2(t.r1 + 1, t.h1 + 2)); profile.push(new THREE.Vector2(t.r1 + 1, 0));
      const lathe = new THREE.Mesh(new THREE.LatheGeometry(profile, 160), concrete);
      lathe.material.side = THREE.DoubleSide; lathe.receiveShadow = true;
      this.group.add(lathe);
      // facade band
      const band = new THREE.Mesh(new THREE.CylinderGeometry(t.r0 - 0.2, t.r0 - 0.2, 1.2, 160, 1, true), new THREE.MeshStandardMaterial({ color: seatColors[ti], roughness: 0.5, side: THREE.BackSide, emissive: seatColors[ti], emissiveIntensity: 0.15 }));
      band.position.y = t.h0 - 0.4; this.group.add(band);
    }
    // crowd instanced people
    const body = new THREE.CapsuleGeometry(0.22, 0.42, 2, 6); body.translate(0, 0.45, 0);
    const head = new THREE.SphereGeometry(0.13, 6, 4); head.translate(0, 0.95, 0);
    const merged = mergeGeos([body, head]);
    const count = 15000;
    const m = new THREE.MeshLambertMaterial({ vertexColors: false });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.crowdUniforms.uTime; sh.uniforms.uExcite = this.crowdUniforms.uExcite;
      sh.vertexShader = 'uniform float uTime; uniform float uExcite; attribute float aPhase;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         float j = max(0.0, sin(uTime * (7.0 + aPhase * 4.0) + aPhase * 40.0));
         transformed.y += j * (0.04 + uExcite * 0.5 * step(0.35, fract(aPhase * 7.3)));
         if (transformed.y > 0.7) transformed.x += sin(uTime * 3.0 + aPhase * 20.0) * 0.03 * (1.0 + uExcite * 4.0);`);
    };
    const crowd = new THREE.InstancedMesh(merged, m, count);
    const phase = new Float32Array(count);
    const r = rand(99); const dummy = new THREE.Object3D(); const col = new THREE.Color();
    const shirtPalette = [0x1f5bd6, 0xff8a1f, 0xffffff, 0xf2c418, 0x0f7a3d, 0xd7263d, 0x222222, 0x7a1530, 0x87ceeb, 0xff69b4];
    let n = 0;
    for (const t of [{ r0: 86, r1: 112, h0: 3.2, h1: 22, rows: 26 }, { r0: 114, r1: 136, h0: 26, h1: 44, rows: 20 }]) {
      for (let row = 0; row < t.rows && n < count; row++) {
        const rr = t.r0 + ((t.r1 - t.r0) * (row + 0.5)) / t.rows, h = t.h0 + ((t.h1 - t.h0) * row) / t.rows;
        const seats = Math.floor((2 * Math.PI * rr) / 0.75);
        for (let s = 0; s < seats && n < count; s++) {
          if (r() < 0.25) continue;
          const a = (s / seats) * Math.PI * 2 + r() * 0.004;
          // leave gaps for the big screen & aisles
          if (Math.abs(((a / (Math.PI * 2)) * 24) % 1 - 0.5) < 0.03) continue;
          dummy.position.set(Math.sin(a) * rr, h - 0.35, Math.cos(a) * rr);
          dummy.rotation.y = a + Math.PI; const sc = 0.9 + r() * 0.2; dummy.scale.set(sc, sc, sc);
          dummy.updateMatrix(); crowd.setMatrixAt(n, dummy.matrix);
          col.setHex(shirtPalette[Math.floor(r() * shirtPalette.length)]).multiplyScalar(0.7 + r() * 0.4);
          crowd.setColorAt(n, col); phase[n] = r(); n++;
        }
      }
    }
    crowd.count = n;
    merged.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    crowd.frustumCulled = false;
    this.group.add(crowd);
    // roof canopy
    const roofProfile = [new THREE.Vector2(118, 50), new THREE.Vector2(140, 47), new THREE.Vector2(140, 46), new THREE.Vector2(118, 49)];
    const roof = new THREE.Mesh(new THREE.LatheGeometry(roofProfile, 160), new THREE.MeshStandardMaterial({ color: 0xeef2f5, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }));
    this.group.add(roof);
  }

  private buildLights() {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x9aa1a9, metalness: 0.7, roughness: 0.35 });
    const panelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6dd, emissiveIntensity: 1.4 });
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2; const R = 128;
      const g = new THREE.Group(); g.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); g.lookAt(0, 0, 0);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.4, 70, 12), poleMat); pole.position.y = 35; g.add(pole);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(14, 8, 1), poleMat); frame.position.set(0, 72, 1); frame.rotation.x = 0.35; g.add(frame);
      for (let x = -3; x <= 3; x++) for (let y = -1; y <= 1; y++) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.8, 0.3), panelMat); p.position.set(x * 1.9, 72 + y * 2.3, 1.6); p.rotation.x = 0.35; g.add(p);
      }
      this.group.add(g);
    }
  }

  private buildSightscreens() {
    for (const end of [-1, 1]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(16, 7, 0.4), new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.9 }));
      s.position.set(0, 3.6, end * (BOUNDARY_Z + 9)); s.castShadow = true; this.group.add(s);
      const legs = new THREE.Mesh(new THREE.BoxGeometry(15, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: 0x444444 })); legs.position.set(0, 0.15, end * (BOUNDARY_Z + 9)); this.group.add(legs);
    }
  }

  private buildScreen() {
    const g = new THREE.Group();
    const a = -Math.PI / 2 - 0.5; const R = 132;
    g.position.set(Math.sin(a) * R, 48, Math.cos(a) * R); g.lookAt(0, 30, 0);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(34, 18, 1.5), new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.5 }));
    g.add(frame);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(32, 16), new THREE.MeshBasicMaterial({ map: this.screenTex, toneMapped: false }));
    scr.position.z = 0.8; g.add(scr);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(2, 40, 2), new THREE.MeshStandardMaterial({ color: 0x555b63 })); leg.position.y = -28; g.add(leg);
    this.group.add(g);
    this.drawScreen(['WELCOME', 'स्वागत है'], '');
  }

  drawScreen(lines: string[], sub: string, accent = '#ffb703') {
    const c = this.screenCanvas, g = c.getContext('2d')!;
    const grd = g.createLinearGradient(0, 0, 0, c.height); grd.addColorStop(0, '#0b1d3a'); grd.addColorStop(1, '#03070f');
    g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = accent; g.fillRect(0, 0, c.width, 14); g.fillRect(0, c.height - 14, c.width, 14);
    g.textAlign = 'center'; g.fillStyle = '#ffffff';
    g.font = 'bold 120px "Noto Sans Devanagari", Arial'; g.fillText(lines[0] ?? '', c.width / 2, 190);
    g.font = 'bold 84px "Noto Sans Devanagari", Arial'; g.fillStyle = accent; g.fillText(lines[1] ?? '', c.width / 2, 320);
    g.font = '52px "Noto Sans Devanagari", Arial'; g.fillStyle = '#cfe3ff'; g.fillText(sub, c.width / 2, 430);
    this.screenTex.needsUpdate = true;
  }
}

function mergeGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = []; let off = 0;
  for (const g of geos) {
    const gi = g.index ? g : g;
    const p = gi.getAttribute('position'), n = gi.getAttribute('normal');
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
    if (gi.index) for (let i = 0; i < gi.index.count; i++) idx.push(gi.index.getX(i) + off); else for (let i = 0; i < p.count; i++) idx.push(i + off);
    off += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setIndex(idx);
  return out;
}
