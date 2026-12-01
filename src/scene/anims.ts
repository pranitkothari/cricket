import type { Clip, Pose, BatKey, V3 } from './humanoid';
import type { ShotDir } from '../game/batting';

const k = (t: number, pose: Pose) => ({ t, pose });

function runPose(ph: number, amp: number, lean = 12, armCarry = false): Pose {
  const s = Math.sin(ph), c = Math.cos(ph);
  const kneeL = 12 + 75 * amp * Math.max(0, c) + 15 * amp;
  const kneeR = 12 + 75 * amp * Math.max(0, -c) + 15 * amp;
  const p: Pose = {
    hp: [0, -0.03 * amp - 0.035 * amp * Math.abs(s), 0],
    spine: [lean * 0.4, 6 * s * amp, 0],
    chest: [lean * 0.6, 10 * s * amp, 0],
    head: [-lean * 0.8, -12 * s * amp, 0],
    lTh: [-48 * amp * s - 8 * amp, 0, 2], lSh: [kneeL, 0, 0], lFt: [-10 * s * amp, 0, 0],
    rTh: [48 * amp * s - 8 * amp, 0, -2], rSh: [kneeR, 0, 0], rFt: [10 * s * amp, 0, 0],
    lUA: [42 * amp * s, 0, 10], lFA: [-75 * amp - 15, 0, 0],
    rUA: [-42 * amp * s, 0, -10], rFA: [-75 * amp - 15, 0, 0],
  };
  if (armCarry) { p.rUA = [-20 - 15 * amp * s, 0, -12]; p.rFA = [-50, 0, 0]; }
  return p;
}
function cycle(name: string, dur: number, amp: number, lean?: number, armCarry = false): Clip {
  const keys = [];
  for (let i = 0; i <= 8; i++) keys.push(k((dur * i) / 8, runPose((i / 8) * Math.PI * 2, amp, lean, armCarry)));
  return { name, dur, loop: true, keys };
}

export const A: Record<string, Clip> = {};
A.idle = { name: 'idle', dur: 3, loop: true, keys: [
  k(0, { lUA: [4, 0, 6], rUA: [4, 0, -6], lFA: [-12, 0, 0], rFA: [-12, 0, 0], lTh: [0, 0, 3], rTh: [0, 0, -3], chest: [2, 0, 0] }),
  k(1.5, { lUA: [6, 0, 7], rUA: [6, 0, -7], lFA: [-15, 0, 0], rFA: [-15, 0, 0], lTh: [0, 0, 3], rTh: [0, 0, -3], chest: [4, 0, 0], hp: [0, -0.005, 0] }),
  k(3, { lUA: [4, 0, 6], rUA: [4, 0, -6], lFA: [-12, 0, 0], rFA: [-12, 0, 0], lTh: [0, 0, 3], rTh: [0, 0, -3], chest: [2, 0, 0] }),
] };
const readyPose: Pose = {
  hp: [0, -0.12, 0], spine: [18, 0, 0], chest: [14, 0, 0], head: [-26, 0, 0],
  lTh: [-30, 0, 8], lSh: [45, 0, 0], lFt: [-12, 0, 0], rTh: [-30, 0, -8], rSh: [45, 0, 0], rFt: [-12, 0, 0],
  lUA: [-35, 0, 12], lFA: [-45, 0, 0], rUA: [-35, 0, -12], rFA: [-45, 0, 0],
};
A.ready = { name: 'ready', dur: 1, loop: true, keys: [k(0, readyPose), k(1, readyPose)] };
A.walk = cycle('walk', 1.1, 0.35, 4);
A.jog = cycle('jog', 0.72, 0.6, 8);
A.run = cycle('run', 0.56, 1.0, 14);
A.batRun = { ...cycle('batRun', 0.6, 0.95, 14, true), batMode: 'carry' };
A.bowlRun = cycle('bowlRun', 0.6, 0.95, 12);

A.keeper = { name: 'keeper', dur: 1, loop: true, keys: [k(0, {
  hp: [0, -0.5, 0], spine: [30, 0, 0], chest: [10, 0, 0], head: [-35, 0, 0],
  lTh: [-80, 0, 28], lSh: [120, 0, 0], lFt: [-38, 0, 0], rTh: [-80, 0, -28], rSh: [120, 0, 0], rFt: [-38, 0, 0],
  lUA: [-40, 0, 10], lFA: [-30, 0, 0], rUA: [-40, 0, -10], rFA: [-30, 0, 0],
}), k(1, {
  hp: [0, -0.5, 0], spine: [30, 0, 0], chest: [10, 0, 0], head: [-35, 0, 0],
  lTh: [-80, 0, 28], lSh: [120, 0, 0], lFt: [-38, 0, 0], rTh: [-80, 0, -28], rSh: [120, 0, 0], rFt: [-38, 0, 0],
  lUA: [-40, 0, 10], lFA: [-30, 0, 0], rUA: [-40, 0, -10], rFA: [-30, 0, 0],
})] };
A.keeperRise = { name: 'keeperRise', dur: 0.5, keys: [
  k(0, A.keeper.keys[0].pose),
  k(0.5, { hp: [0, -0.18, 0], spine: [15, 0, 0], head: [-10, 0, 0], lTh: [-30, 0, 10], lSh: [40, 0, 0], rTh: [-30, 0, -10], rSh: [40, 0, 0], lUA: [-80, 0, 5], lFA: [-20, 0, 0], rUA: [-80, 0, -5], rFA: [-20, 0, 0] }),
] };

const catchPose: Pose = { hp: [0, -0.05, 0], spine: [5, 0, 0], head: [-20, 0, 0], lUA: [-150, 0, 10], lFA: [-20, 0, 0], rUA: [-150, 0, -10], rFA: [-20, 0, 0], lTh: [-10, 0, 4], rTh: [-10, 0, -4], lSh: [15, 0, 0], rSh: [15, 0, 0] };
A.catchHigh = { name: 'catchHigh', dur: 0.6, keys: [k(0, catchPose), k(0.3, { ...catchPose, lUA: [-110, 0, 10], rUA: [-110, 0, -10], lFA: [-70, 0, 0], rFA: [-70, 0, 0] }), k(0.6, { ...catchPose, lUA: [-60, 0, 10], rUA: [-60, 0, -10], lFA: [-90, 0, 0], rFA: [-90, 0, 0] })] };
A.catchLow = { name: 'catchLow', dur: 0.6, keys: [k(0, { ...readyPose, lUA: [-70, 0, 6], rUA: [-70, 0, -6], lFA: [-10, 0, 0], rFA: [-10, 0, 0] }), k(0.6, { ...readyPose, hp: [0, -0.2, 0], lUA: [-50, 0, 6], rUA: [-50, 0, -6], lFA: [-80, 0, 0], rFA: [-80, 0, 0] })] };
A.pickup = { name: 'pickup', dur: 0.45, keys: [
  k(0, { ...readyPose }),
  k(0.2, { hp: [0, -0.3, 0], spine: [45, 0, 0], chest: [25, 0, 0], head: [-40, 0, 0], lTh: [-70, 0, 6], lSh: [80, 0, 0], rTh: [-20, 0, -6], rSh: [70, 0, 0], rUA: [-70, 0, -5], rFA: [-10, 0, 0], lUA: [-40, 0, 10], lFA: [-30, 0, 0] }),
  k(0.45, { hp: [0, -0.1, 0], spine: [15, 0, 0], head: [-10, 0, 0], lTh: [-20, 0, 6], lSh: [25, 0, 0], rTh: [-5, 0, -6], rSh: [20, 0, 0], rUA: [20, 0, -15], rFA: [-60, 0, 0], lUA: [-30, 0, 10], lFA: [-30, 0, 0] }),
] };
A.throw = { name: 'throw', dur: 0.55, keys: [
  k(0, { hp: [0, -0.06, 0], chest: [0, 40, 0], spine: [0, 20, 0], rUA: [120, 0, -40], rFA: [-90, 0, 0], lUA: [-80, 0, 20], lFA: [-10, 0, 0], lTh: [-25, 0, 6], lSh: [20, 0, 0], rTh: [10, 0, -6], rSh: [20, 0, 0] }),
  k(0.18, { hp: [0, -0.08, 0], chest: [10, -20, 0], spine: [10, -10, 0], rUA: [200, 0, -30], rFA: [-30, 0, 0], lUA: [-20, 0, 25], lFA: [-40, 0, 0], lTh: [-30, 0, 6], lSh: [25, 0, 0], rTh: [15, 0, -6], rSh: [40, 0, 0] }),
  k(0.55, { hp: [0, -0.1, 0], chest: [25, -35, 0], spine: [15, -15, 0], rUA: [300, 0, 10], rFA: [-20, 0, 0], lUA: [10, 0, 25], lFA: [-40, 0, 0], lTh: [-35, 0, 6], lSh: [25, 0, 0], rTh: [25, 0, -6], rSh: [50, 0, 0] }),
] };
A.dive = { name: 'dive', dur: 0.9, keys: [
  k(0, { hp: [0, -0.2, 0], spine: [20, 0, 0], lUA: [-90, 0, 30], rUA: [-90, 0, -30], lTh: [-40, 0, 10], rTh: [-10, 0, -10], lSh: [60, 0, 0], rSh: [40, 0, 0] }),
  k(0.35, { hp: [0, -0.62, 0], spine: [80, 0, 0], chest: [10, 0, 0], head: [-60, 0, 0], lUA: [-170, 0, 10], rUA: [-170, 0, -10], lTh: [20, 0, 10], rTh: [30, 0, -10], lSh: [20, 0, 0], rSh: [30, 0, 0] }),
  k(0.9, { hp: [0, -0.8, 0], spine: [88, 0, 0], chest: [2, 0, 0], head: [-70, 0, 0], lUA: [-170, 0, 10], rUA: [-160, 0, -10], lTh: [10, 0, 10], rTh: [15, 0, -10], lSh: [30, 0, 0], rSh: [40, 0, 0] }),
] };
A.celebrate = { name: 'celebrate', dur: 0.8, loop: true, keys: [
  k(0, { hp: [0, 0, 0], lUA: [-170, 0, 25], rUA: [-170, 0, -25], lFA: [-10, 0, 0], rFA: [-10, 0, 0], head: [-15, 0, 0] }),
  k(0.4, { hp: [0, 0.12, 0], lUA: [-160, 0, 35], rUA: [-160, 0, -35], lFA: [-30, 0, 0], rFA: [-30, 0, 0], head: [-20, 0, 0], lSh: [40, 0, 0], rSh: [40, 0, 0], lTh: [-20, 0, 0], rTh: [-20, 0, 0] }),
  k(0.8, { hp: [0, 0, 0], lUA: [-170, 0, 25], rUA: [-170, 0, -25], lFA: [-10, 0, 0], rFA: [-10, 0, 0], head: [-15, 0, 0] }),
] };
A.dejected = { name: 'dejected', dur: 1, loop: true, keys: [
  k(0, { spine: [10, 0, 0], head: [25, 0, 0], lUA: [-150, 0, 40], rUA: [-150, 0, -40], lFA: [-120, 0, 0], rFA: [-120, 0, 0] }),
  k(1, { spine: [10, 0, 0], head: [25, 0, 0], lUA: [-150, 0, 40], rUA: [-150, 0, -40], lFA: [-120, 0, 0], rFA: [-120, 0, 0] }),
] };
A.walkOff = { ...cycle('walkOff', 1.2, 0.35, 10, true), batMode: 'carry' };

// Umpire
const umpStand: Pose = { spine: [6, 0, 0], chest: [4, 0, 0], lUA: [10, 0, 8], rUA: [10, 0, -8], lFA: [-60, 20, 0], rFA: [-60, -20, 0], hp: [0, -0.03, 0], lTh: [-6, 0, 3], rTh: [-6, 0, -3], lSh: [10, 0, 0], rSh: [10, 0, 0] };
A.umpire = { name: 'umpire', dur: 1, loop: true, keys: [k(0, umpStand), k(1, umpStand)] };
A.umpOut = { name: 'umpOut', dur: 2.5, keys: [k(0, umpStand), k(0.4, { ...umpStand, rUA: [-178, 0, 0], rFA: [0, 0, 0] }), k(2.2, { ...umpStand, rUA: [-178, 0, 0], rFA: [0, 0, 0] }), k(2.5, umpStand)] };
A.umpSix = { name: 'umpSix', dur: 2.5, keys: [k(0, umpStand), k(0.4, { ...umpStand, rUA: [-178, 0, -5], lUA: [-178, 0, 5], rFA: [0, 0, 0], lFA: [0, 0, 0] }), k(2.2, { ...umpStand, rUA: [-178, 0, -5], lUA: [-178, 0, 5], rFA: [0, 0, 0], lFA: [0, 0, 0] }), k(2.5, umpStand)] };
A.umpFour = { name: 'umpFour', dur: 2.5, keys: [k(0, umpStand),
  ...[0, 1, 2, 3].map((i) => k(0.35 + i * 0.45, { ...umpStand, rUA: [-90, 0, -60 + (i % 2) * 70], rFA: [0, 0, 0] })), k(2.5, umpStand)] };
A.umpWide = { name: 'umpWide', dur: 2.2, keys: [k(0, umpStand), k(0.4, { ...umpStand, rUA: [0, 0, -90], lUA: [0, 0, 90], rFA: [0, 0, 0], lFA: [0, 0, 0] }), k(1.9, { ...umpStand, rUA: [0, 0, -90], lUA: [0, 0, 90], rFA: [0, 0, 0], lFA: [0, 0, 0] }), k(2.2, umpStand)] };

// Bowling delivery: release at RELEASE_T. Root faces the batter.
export const RELEASE_T = 0.52;
function delivery(name: string, spin: boolean): Clip {
  const s = spin ? 0.85 : 1;
  return { name, dur: 1.3, keys: [
    k(0, runPose(0, 0.9, 12)),
    k(0.18, { hp: [0, 0.18 * s, 0], spine: [-5, 40, 0], chest: [-10, 35, 0], head: [0, -60, 0],
      lUA: [-170, 0, 10], lFA: [-10, 0, 0], rUA: [30, 0, -10], rFA: [-30, 0, 0],
      lTh: [-60, 0, 0], lSh: [80, 0, 0], rTh: [10, 0, 0], rSh: [60, 0, 0] }),
    k(0.36, { hp: [0, -0.04, 0], spine: [-10, 50, 0], chest: [-12, 40, 0], head: [-5, -75, 0],
      lUA: [-175, 0, 15], lFA: [0, 0, 0], rUA: [70, 0, -20], rFA: [-10, 0, 0],
      lTh: [-35, 0, 5], lSh: [15, 0, 0], rTh: [15, 0, -5], rSh: [30, 0, 0] }),
    k(0.46, { hp: [0, -0.06, 0.05], spine: [0, 20, 0], chest: [0, 10, 0], head: [-5, -30, 0],
      lUA: [-110, 0, 25], lFA: [-30, 0, 0], rUA: [140, 0, -15], rFA: [-5, 0, 0],
      lTh: [-40, 0, 5], lSh: [5, 0, 0], rTh: [25, 0, -5], rSh: [40, 0, 0] }),
    k(RELEASE_T, { hp: [0, -0.07, 0.1], spine: [10, 0, 0], chest: [8, -10, 0], head: [-10, 0, 0],
      lUA: [-40, 0, 25], lFA: [-60, 0, 0], rUA: [190, 0, -8], rFA: [0, 0, 0],
      lTh: [-40, 0, 5], lSh: [5, 0, 0], rTh: [30, 0, -5], rSh: [50, 0, 0] }),
    k(0.7, { hp: [0, -0.2, 0.25], spine: [35, -10, 0], chest: [20, -25, 0], head: [-35, 10, 0],
      lUA: [30, 0, 25], lFA: [-60, 0, 0], rUA: [300, 0, 25], rFA: [-10, 0, 0],
      lTh: [-50, 0, 5], lSh: [30, 0, 0], rTh: [-10, 0, -5], rSh: [70, 0, 0] }),
    k(1.0, { ...runPose(1.2, 0.7, 20), hp: [0, -0.08, 0] }),
    k(1.3, { ...runPose(3.4, 0.6, 12), hp: [0, -0.05, 0] }),
  ] };
}
A.deliverFast = delivery('deliverFast', false);
A.deliverSpin = delivery('deliverSpin', true);

// ---------- Batting (root faces off side; bowler is at local +x) ----------
const STANCE_BODY: Pose = {
  hp: [0, -0.06, 0], spine: [14, 8, 0], chest: [10, 10, 0], neck: [0, 20, 0], head: [-6, 55, 8],
  lTh: [-14, 0, 12], lSh: [26, 0, 0], lFt: [-8, 30, 0], rTh: [-14, 0, -10], rSh: [26, 0, 0], rFt: [-8, 0, 0],
};
const BAT_STANCE: BatKey = { p: [0.02, 0.8, 0.33], d: [0.05, -1, 0.06], f: [1, 0, 0.1] };
const BAT_BACK: BatKey = { p: [-0.2, 1.2, 0.25], d: [-0.55, 0.78, -0.25], f: [0, 0.3, 1] };
export const STANCE: Pose = { ...STANCE_BODY, bat: BAT_STANCE };
A.stance = { name: 'stance', dur: 2, loop: true, batMode: 'hands', keys: [
  k(0, STANCE), k(1, { ...STANCE, hp: [0, -0.065, 0], bat: { ...BAT_STANCE, p: [0.02, 0.81, 0.33] } }), k(2, STANCE)] };
A.backlift = { name: 'backlift', dur: 0.35, batMode: 'hands', keys: [k(0, STANCE), k(0.35, { ...STANCE_BODY, hp: [-0.03, -0.07, 0], bat: BAT_BACK })] };

function rotY(v: V3, deg: number): V3 {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
}
function rotBat(b: BatKey, deg: number, pivot: V3 = [0, 0, 0.1]): BatKey {
  const p = rotY([b.p[0] - pivot[0], b.p[1], b.p[2] - pivot[2]], deg);
  return { p: [p[0] + pivot[0], p[1], p[2] + pivot[2]], d: rotY(b.d, deg), f: b.f ? rotY(b.f, deg) : undefined };
}

// IMPACT_T is the time inside a shot clip at which the bat meets the ball.
export const IMPACT_T = 0.2;
function frontFootBody(stride: number, turn: number): Pose {
  return { hp: [0.16 * stride, -0.12 * stride, 0.02], spine: [22, 10 + turn * 0.4, 0], chest: [18, 6 + turn * 0.6, 0], neck: [0, 10, 0], head: [-10, 40 - turn * 0.5, 6],
    lTh: [-30 * stride, 0, 34 * stride], lSh: [40, 0, 0], lFt: [-10, 40, 0], rTh: [-5, 0, -14], rSh: [30, 0, 0], rFt: [-6, -10, 0] };
}
function backFootBody(turn: number): Pose {
  return { hp: [-0.08, -0.04, 0.02], spine: [10, turn * 0.4, 0], chest: [6, turn * 0.6, 0], neck: [0, 10, 0], head: [-8, 50 - turn * 0.6, 6],
    lTh: [-10, 0, 10], lSh: [20, 0, 0], lFt: [-8, 30, 0], rTh: [-8, 0, -20], rSh: [24, 0, 0], rFt: [-8, -20, 0] };
}

function shotClip(name: string, keys: { t: number; body: Pose; bat: BatKey }[]): Clip {
  return { name, dur: keys[keys.length - 1].t, batMode: 'hands', keys: keys.map((x) => k(x.t, { ...x.body, bat: x.bat })) };
}

function driveClip(theta: number, loft: boolean): Clip {
  const yaw = theta * 0.55; // positive theta = off side = local +z, rotation about y moves +x toward -z, so negate
  const ry = (b: BatKey) => rotBat(b, -yaw);
  const imp: BatKey = { p: [0.32, 0.74, 0.4], d: [0.32, -0.94, 0.08], f: [1, 0, 0] };
  const fol: BatKey = loft ? { p: [0.12, 1.62, 0.12], d: [-0.6, 0.72, -0.35], f: [0, 0, -1] } : { p: [0.2, 1.45, 0.16], d: [-0.42, 0.62, -0.62], f: [0, 0, -1] };
  return shotClip(`drive${theta}${loft ? 'L' : ''}`, [
    { t: 0, body: STANCE_BODY, bat: BAT_BACK },
    { t: 0.12, body: frontFootBody(0.8, -yaw * 0.3), bat: ry({ p: [0.05, 1.02, 0.36], d: [-0.2, -0.95, 0.05], f: [1, 0, 0] }) },
    { t: IMPACT_T, body: frontFootBody(1, -yaw * 0.6), bat: ry(imp) },
    { t: 0.32, body: frontFootBody(1, -yaw), bat: ry({ p: [0.36, 1.05, 0.3], d: [0.55, 0.6, -0.1], f: [0, 0, -1] }) },
    { t: 0.62, body: { ...frontFootBody(1, -yaw), chest: [10, -20, 0] }, bat: ry(fol) },
    { t: 1.1, body: { ...frontFootBody(0.9, -yaw), chest: [10, -20, 0] }, bat: ry(fol) },
  ]);
}

function defendClip(): Clip {
  const blk: BatKey = { p: [0.3, 0.84, 0.36], d: [0.15, -0.99, 0.04], f: [1, 0, 0] };
  return shotClip('defend', [
    { t: 0, body: STANCE_BODY, bat: { p: [-0.08, 1.02, 0.3], d: [-0.35, 0.3, 0.0], f: [0, 0, 1] } },
    { t: IMPACT_T, body: frontFootBody(0.9, 0), bat: blk },
    { t: 0.8, body: frontFootBody(0.9, 0), bat: blk },
    { t: 1.1, body: frontFootBody(0.6, 0), bat: blk },
  ]);
}

function pullClip(theta: number): Clip {
  const yaw = (theta + 85) * 0.4;
  const ry = (b: BatKey) => rotBat(b, -yaw);
  return shotClip(`pull${theta}`, [
    { t: 0, body: STANCE_BODY, bat: BAT_BACK },
    { t: 0.1, body: backFootBody(10), bat: ry({ p: [0.0, 1.32, 0.38], d: [0.2, 0.25, 0.95], f: [0.3, 0, -0.1] }) },
    { t: IMPACT_T, body: backFootBody(-30), bat: ry({ p: [0.14, 1.12, 0.26], d: [0.94, 0.06, 0.3], f: [-0.1, 0, -1] }) },
    { t: 0.34, body: backFootBody(-60), bat: ry({ p: [0.0, 1.2, -0.05], d: [0.1, 0.2, -0.98], f: [-1, 0, 0] }) },
    { t: 0.6, body: backFootBody(-70), bat: ry({ p: [-0.08, 1.38, -0.08], d: [-0.75, 0.35, -0.55], f: [0, 0, 1] }) },
    { t: 1.1, body: backFootBody(-70), bat: ry({ p: [-0.08, 1.38, -0.08], d: [-0.75, 0.35, -0.55], f: [0, 0, 1] }) },
  ]);
}

function cutClip(theta: number): Clip {
  const yaw = (theta - 88) * 0.35;
  const ry = (b: BatKey) => rotBat(b, -yaw);
  return shotClip(`cut${theta}`, [
    { t: 0, body: STANCE_BODY, bat: BAT_BACK },
    { t: 0.1, body: backFootBody(20), bat: ry({ p: [-0.05, 1.42, 0.38], d: [0.05, 0.5, 0.85], f: [0.6, 0, 0] }) },
    { t: IMPACT_T, body: backFootBody(30), bat: ry({ p: [0.12, 1.02, 0.5], d: [0.75, -0.3, 0.58], f: [0, 0.2, 1] }) },
    { t: 0.36, body: backFootBody(10), bat: ry({ p: [0.18, 0.95, 0.3], d: [0.55, -0.55, -0.6], f: [0, 0, 1] }) },
    { t: 0.62, body: backFootBody(0), bat: ry({ p: [0.1, 1.15, 0.18], d: [0.1, -0.2, -0.95], f: [0, 0, 1] }) },
    { t: 1.1, body: backFootBody(0), bat: ry({ p: [0.1, 1.15, 0.18], d: [0.1, -0.2, -0.95], f: [0, 0, 1] }) },
  ]);
}

function glanceClip(): Clip {
  return shotClip('glance', [
    { t: 0, body: STANCE_BODY, bat: BAT_BACK },
    { t: 0.12, body: frontFootBody(0.6, 10), bat: { p: [0.08, 1.0, 0.3], d: [-0.1, -0.98, 0.0], f: [1, 0, 0] } },
    { t: IMPACT_T, body: frontFootBody(0.7, 25), bat: { p: [0.28, 0.78, 0.22], d: [0.3, -0.92, -0.2], f: [0.3, 0, -1] } },
    { t: 0.45, body: frontFootBody(0.7, 40), bat: { p: [0.22, 1.05, -0.02], d: [0.35, -0.4, -0.85], f: [0, 0.5, -1] } },
    { t: 1.1, body: frontFootBody(0.6, 40), bat: { p: [0.22, 1.05, -0.02], d: [0.35, -0.4, -0.85], f: [0, 0.5, -1] } },
  ]);
}

A.leave = shotClip('leave', [
  { t: 0, body: STANCE_BODY, bat: BAT_BACK },
  { t: IMPACT_T, body: { ...backFootBody(0), head: [-5, 70, 0] }, bat: { p: [-0.12, 1.55, 0.05], d: [-0.35, 0.7, -0.6], f: [0, 0, 1] } },
  { t: 1.0, body: { ...backFootBody(0), head: [-5, 70, 0] }, bat: { p: [-0.12, 1.55, 0.05], d: [-0.35, 0.7, -0.6], f: [0, 0, 1] } },
]);

const shotCache = new Map<string, Clip>();
export function shotFor(dir: ShotDir, loft: boolean): Clip {
  const key = dir + (loft ? 'L' : '');
  let c = shotCache.get(key);
  if (c) return c;
  switch (dir) {
    case 'none': c = defendClip(); break;
    case 'U': c = driveClip(0, loft); break;
    case 'UR': c = driveClip(38, loft); break;
    case 'UL': c = driveClip(-35, loft); break;
    case 'R': c = cutClip(88); break;
    case 'DR': c = cutClip(130); break;
    case 'L': c = pullClip(-85); break;
    case 'DL': c = loft ? pullClip(-140) : glanceClip(); break;
  }
  shotCache.set(key, c);
  return c;
}
