import { HALF_PITCH, STUMP_HALF_W } from './ballphys';
import type { BowlType } from './teams';
import type { Difficulty } from './match';
import { suitability, type LengthCat, type ShotDir } from './batting';

export type DeliveryKind = 'stock' | 'yorker' | 'bouncer' | 'slower' | 'inswing' | 'outswing' | 'flight' | 'quicker' | 'variation';
export interface DeliveryDef { kind: DeliveryKind; hi: string; len: number; speedMul: number; }

export const PACE_DELIVERIES: DeliveryDef[] = [
  { kind: 'stock', hi: 'गुड लेंथ', len: 6.2, speedMul: 1 },
  { kind: 'yorker', hi: 'यॉर्कर', len: 1.0, speedMul: 1.02 },
  { kind: 'bouncer', hi: 'बाउंसर', len: 11.5, speedMul: 1.0 },
  { kind: 'slower', hi: 'स्लोअर', len: 5.0, speedMul: 0.78 },
  { kind: 'inswing', hi: 'इनस्विंग', len: 4.6, speedMul: 0.96 },
  { kind: 'outswing', hi: 'आउटस्विंग', len: 4.6, speedMul: 0.96 },
];
export const SPIN_DELIVERIES: DeliveryDef[] = [
  { kind: 'stock', hi: 'स्टॉक बॉल', len: 5.0, speedMul: 1 },
  { kind: 'flight', hi: 'फ़्लाइटेड', len: 3.8, speedMul: 0.88 },
  { kind: 'quicker', hi: 'तेज़ गेंद', len: 5.8, speedMul: 1.15 },
  { kind: 'variation', hi: 'दूसरा/गुगली', len: 5.0, speedMul: 0.97 },
];
export const isSpin = (t: BowlType) => t === 'offspin' || t === 'legspin';
export const deliveriesFor = (t: BowlType) => (isSpin(t) ? SPIN_DELIVERIES : PACE_DELIVERIES);

export const BASE_KPH: Record<BowlType, number> = { fast: 142, medium: 128, offspin: 86, legspin: 82 };

/** Physical parameters for a delivery. lenFromStumps = distance from striker's stumps, line x (world). */
export function deliveryPhysics(type: BowlType, kind: DeliveryKind, rnd: () => number) {
  const spin = isSpin(type);
  const def = deliveriesFor(type).find((d) => d.kind === kind)!;
  const kph = BASE_KPH[type] * def.speedMul * (0.97 + rnd() * 0.06);
  let swing = 0, seam = (rnd() - 0.5) * (spin ? 0.1 : 0.5), bounceE = spin ? 0.5 : 0.55, bounceF = spin ? 0.8 : 0.87;
  if (kind === 'inswing') swing = 1.7;   // towards leg (+x) for right-hander
  if (kind === 'outswing') swing = -1.7;
  if (kind === 'bouncer') bounceE = 0.64;
  if (spin) {
    const dir = type === 'offspin' ? 1 : -1;
    let turn = 1.2 + rnd() * 0.8;
    if (kind === 'flight') turn *= 1.35;
    if (kind === 'quicker') turn *= 0.4;
    if (kind === 'variation') turn *= -0.9;
    seam = dir * turn;
  }
  return { kph, speed: kph / 3.6, swing, seam, bounceE, bounceF, def };
}

const DIFF = {
  easy: { lineSd: 0.32, lenSd: 0.9, batSd: 0.068, risk: 0.55, wideChance: 0.06 },
  medium: { lineSd: 0.2, lenSd: 0.55, batSd: 0.053, risk: 0.35, wideChance: 0.03 },
  hard: { lineSd: 0.12, lenSd: 0.32, batSd: 0.041, risk: 0.2, wideChance: 0.012 },
};
export const diffParams = (d: Difficulty) => DIFF[d];

function gauss(rnd: () => number) { let u = 0, v = 0; while (u === 0) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
export { gauss };

export interface AIBowlChoice { kind: DeliveryKind; target: { x: number; z: number }; }

/** Computer bowler picks a delivery and aim point. */
export function aiChooseDelivery(type: BowlType, diff: Difficulty, ctx: { ballsLeft: number; aggressionOfBatter: number }, rnd: () => number): AIBowlChoice {
  const dp = DIFF[diff];
  const options = deliveriesFor(type);
  const weights = options.map((o) => {
    let w = o.kind === 'stock' ? 4 : 1.2;
    if (o.kind === 'yorker' && ctx.ballsLeft < 18) w += 2.5;
    if (o.kind === 'slower' && ctx.aggressionOfBatter > 0.6) w += 1.2;
    if (o.kind === 'bouncer') w = 0.9;
    return w;
  });
  let r = rnd() * weights.reduce((a, b) => a + b, 0);
  let idx = 0; for (; idx < weights.length - 1; idx++) { r -= weights[idx]; if (r <= 0) break; }
  const def = options[idx];
  // aim: fourth/off stump channel
  let lineX = -0.18 + (rnd() - 0.5) * 0.25;
  if (def.kind === 'inswing') lineX = -0.45;
  if (def.kind === 'outswing') lineX = -0.05;
  if (isSpin(type)) lineX = type === 'offspin' ? -0.35 : 0.05;
  let len = def.len;
  lineX += gauss(rnd) * dp.lineSd;
  len += gauss(rnd) * dp.lenSd * (def.kind === 'yorker' ? 0.7 : 1);
  if (rnd() < dp.wideChance) lineX += (rnd() < 0.5 ? -1 : 1) * (0.9 + rnd() * 0.5);
  len = Math.max(0.3, Math.min(14, len));
  return { kind: def.kind, target: { x: lineX, z: -HALF_PITCH + len } };
}

export interface AIShot { dir: ShotDir | null; loft: boolean; e: number; }

/** Computer batter decides a shot for the incoming ball. */
export function aiChooseShot(p: { len: LengthCat; offset: number; height: number; kind: DeliveryKind; batSkill: number; aggression: number; diff: Difficulty; wouldHitStumps: boolean }, rnd: () => number): AIShot {
  const dp = DIFF[p.diff];
  const { len, offset } = p;
  // leave balls well outside off if not aggressive
  if (offset > 0.7 && !p.wouldHitStumps && rnd() > p.aggression * 1.4) return { dir: null, loft: false, e: 0 };
  if (p.height > 1.75 && rnd() < 0.5) return { dir: null, loft: false, e: 0 };
  const dirs: ShotDir[] = ['none', 'U', 'UR', 'R', 'DR', 'UL', 'L', 'DL'];
  const pref: Record<ShotDir, number> = { none: 0.9 - p.aggression * 0.7, U: 1, UR: 1, R: 1, DR: 0.5, UL: 1, L: 1, DL: 0.7 };
  if (offset > 0.25) { pref.UR *= 1.8; pref.R *= 1.6; pref.L *= 0.5; pref.UL *= 0.5; pref.DL *= 0.4; }
  if (offset < -0.05) { pref.UL *= 1.7; pref.DL *= 1.7; pref.L *= 1.4; pref.UR *= 0.5; pref.R *= 0.4; }
  if (Math.abs(offset) <= 0.25) { pref.U *= 1.6; }
  const loft = rnd() < p.aggression * 0.75 && len !== 'yorker';
  const w = dirs.map((d) => Math.pow(suitability(d, len, offset, loft && d !== 'none'), 4) * pref[d]);
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  let i = 0; for (; i < w.length - 1; i++) { r -= w[i]; if (r <= 0) break; }
  const dir = dirs[i];
  let sd = dp.batSd * (1.45 - (p.batSkill / 100) * 0.75);
  if (p.kind === 'yorker') sd *= 1.25;
  if (p.kind === 'slower' || p.kind === 'variation') sd *= 1.25;
  if (p.kind === 'inswing' || p.kind === 'outswing' || p.kind === 'flight') sd *= 1.1;
  return { dir, loft: loft && dir !== 'none', e: gauss(rnd) * sd + (p.kind === 'slower' ? -0.012 : 0) };
}

export function batterAggression(p: { ballsLeft: number; runsNeeded: number | null; wktsLost: number; maxBalls: number; diff: Difficulty }): number {
  let a = p.diff === 'easy' ? 0.3 : p.diff === 'medium' ? 0.4 : 0.48;
  const progress = 1 - p.ballsLeft / p.maxBalls;
  a += progress * 0.25;
  if (p.runsNeeded !== null && p.ballsLeft > 0) {
    const rrr = (p.runsNeeded * 6) / p.ballsLeft;
    a += (rrr - 8) * 0.06;
  }
  a -= Math.max(0, p.wktsLost - 5) * 0.06;
  return Math.max(0.05, Math.min(0.95, a));
}

/** Decide whether to take (another) run. */
export function aiShouldRun(timeAvailable: number, timeNeeded: number, diff: Difficulty, rnd: () => number): boolean {
  const dp = DIFF[diff];
  const margin = 0.1 + dp.risk * 0.4 + gauss(rnd) * dp.risk * 0.35;
  return timeAvailable - timeNeeded > margin;
}

export function wouldHitStumps(x: number, y: number) { return Math.abs(x) < STUMP_HALF_W + 0.036 && y < 0.75; }
