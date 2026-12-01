// Ball physics: deterministic integrator used for deliveries, hits and prediction.
// World: pitch runs along Z. Striker stumps at z=-HALF_PITCH, bowler end at +HALF_PITCH. Y up.

export const G = 9.81;
export const BALL_R = 0.036;
export const HALF_PITCH = 10.06;
export const POPPING = 8.84;
export const STUMP_HALF_W = 0.114;
export const STUMP_H = 0.711;
export const DRAG_K = 0.0072; // 0.5*rho*Cd*A/m
export const BOUNDARY_Z = 70; // straight boundary (semi-axis along z)
export const BOUNDARY_X = 64; // square boundary (semi-axis along x)

export function boundaryRadiusAt(x: number, z: number): number {
  const a = Math.atan2(x, z);
  const s = Math.sin(a), c = Math.cos(a);
  return 1 / Math.sqrt((s * s) / (BOUNDARY_X * BOUNDARY_X) + (c * c) / (BOUNDARY_Z * BOUNDARY_Z));
}
export function beyondBoundary(x: number, z: number, inset = 0): boolean {
  return Math.hypot(x, z) >= boundaryRadiusAt(x, z) - inset;
}

export interface BallState {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  bounces: number;
  rolling: boolean;
  swing: number;      // lateral accel (m/s^2) before first bounce
  seam: number;       // lateral velocity change applied at first bounce on pitch
  bounceE: number;    // restitution for first (pitch) bounce
  bounceF: number;    // horizontal retention on pitch bounce
  drag: boolean;
  firstBounce?: { x: number; z: number };
}

export function makeBall(): BallState {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, bounces: 0, rolling: false, swing: 0, seam: 0, bounceE: 0.52, bounceF: 0.86, drag: true };
}
export function cloneBall(b: BallState): BallState { return { ...b, firstBounce: b.firstBounce ? { ...b.firstBounce } : undefined }; }

export function onPitch(x: number, z: number) { return Math.abs(x) < 1.6 && Math.abs(z) < HALF_PITCH + 1.2; }

/** Advance ball state by dt. Returns 'bounce' if it bounced this step. */
export function stepBall(b: BallState, dt: number): 'bounce' | null {
  let ev: 'bounce' | null = null;
  if (b.rolling) {
    const sp = Math.hypot(b.vx, b.vz);
    if (sp < 0.05) { b.vx = b.vz = 0; return null; }
    const dec = (onPitch(b.x, b.z) ? 1.6 : 1.25) * dt + DRAG_K * sp * sp * dt * 0.18;
    const ns = Math.max(0, sp - dec);
    b.vx *= ns / sp; b.vz *= ns / sp;
    b.x += b.vx * dt; b.z += b.vz * dt; b.y = BALL_R;
    return null;
  }
  const sp = Math.hypot(b.vx, b.vy, b.vz);
  let ax = 0, ay = -G, az = 0;
  if (b.drag) {
    const k = DRAG_K * sp;
    ax -= k * b.vx; ay -= k * b.vy; az -= k * b.vz;
  }
  if (b.bounces === 0) ax += b.swing;
  b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (b.y <= BALL_R && b.vy < 0) {
    b.y = BALL_R;
    const pitch = onPitch(b.x, b.z);
    if (b.bounces === 0) {
      b.firstBounce = { x: b.x, z: b.z };
      if (pitch) {
        b.vy = -b.vy * b.bounceE;
        b.vx = b.vx * b.bounceF + b.seam;
        b.vz *= b.bounceF;
      } else {
        b.vy = -b.vy * 0.4; b.vx *= 0.8; b.vz *= 0.8;
      }
    } else {
      const e = pitch ? 0.45 : 0.38;
      b.vy = -b.vy * e; b.vx *= 0.8; b.vz *= 0.8;
    }
    b.bounces++;
    ev = 'bounce';
    if (b.vy < 0.9) { b.rolling = true; b.vy = 0; }
  }
  return ev;
}

export interface DeliveryParams {
  release: { x: number; y: number; z: number };
  target: { x: number; z: number }; // pitching point
  speed: number;   // m/s
  swing: number;
  seam: number;
  bounceE: number;
  bounceF: number;
}

/** Solve initial velocity so ball pitches at target (bisection on vertical velocity, robust). */
export function solveDelivery(p: DeliveryParams): BallState {
  const dz = p.target.z - p.release.z;
  const dir = Math.sign(dz) || -1;
  const vz = dir * p.speed * 0.985;
  let vx = (p.target.x - p.release.x) / Math.abs(dz / vz);
  let vy = 0;
  const make = () => {
    const b = makeBall();
    b.x = p.release.x; b.y = p.release.y; b.z = p.release.z;
    b.vx = vx; b.vy = vy; b.vz = vz;
    b.swing = p.swing; b.seam = p.seam; b.bounceE = p.bounceE; b.bounceF = p.bounceF;
    return b;
  };
  const landing = () => {
    const b = make();
    let t = 0;
    for (let i = 0; i < 1600; i++) {
      stepBall(b, 1 / 400); t += 1 / 400;
      if (b.bounces > 0) return { x: b.x, z: b.z, t };
      if ((b.z - p.target.z) * dir > 3) break; // flew well past the target
    }
    return { x: b.x, z: p.target.z + dir * 50, t };
  };
  let lo = -25, hi = 12; // vy bounds (m/s)
  for (let it = 0; it < 34; it++) {
    vy = (lo + hi) / 2;
    const l = landing();
    const errZ = (l.z - p.target.z) * dir; // positive = too long
    if (Math.abs(errZ) < 0.004) break;
    if (errZ > 0) hi = vy; else lo = vy;
    if (it % 4 === 3) vx -= (l.x - p.target.x) / Math.max(0.2, l.t);
  }
  for (let k = 0; k < 3; k++) { const l = landing(); vx -= (l.x - p.target.x) / Math.max(0.2, l.t); }
  return make();
}

export interface TrajSample { t: number; x: number; y: number; z: number; bounces: number; }

/** Predict a trajectory, stopping at boundary or when ball stops. */
export function predict(b0: BallState, maxT = 12, dt = 1 / 120): { samples: TrajSample[]; boundary: null | { t: number; bounced: boolean } } {
  const b = cloneBall(b0);
  const samples: TrajSample[] = [];
  let t = 0;
  samples.push({ t, x: b.x, y: b.y, z: b.z, bounces: b.bounces });
  while (t < maxT) {
    for (let k = 0; k < 2; k++) stepBall(b, dt / 2);
    t += dt;
    samples.push({ t, x: b.x, y: b.y, z: b.z, bounces: b.bounces });
    if (beyondBoundary(b.x, b.z)) return { samples, boundary: { t, bounced: b.bounces > 0 } };
    if (b.rolling && Math.hypot(b.vx, b.vz) < 0.1) break;
  }
  return { samples, boundary: null };
}
