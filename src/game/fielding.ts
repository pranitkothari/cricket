import { boundaryRadiusAt, HALF_PITCH, type TrajSample } from './ballphys';
import type { BowlType } from './teams';

export interface FieldSpot { name: string; hi: string; theta: number; r: number; }
// theta: degrees from straight (towards bowler) positive to OFF side (right-handed batter). r from striker.
const PACE: FieldSpot[] = [
  { name: 'Slip', hi: 'स्लिप', theta: 162, r: 15 },
  { name: 'Third man', hi: 'थर्ड मैन', theta: 135, r: 99 },
  { name: 'Point', hi: 'पॉइंट', theta: 92, r: 24 },
  { name: 'Cover', hi: 'कवर', theta: 50, r: 27 },
  { name: 'Mid-off', hi: 'मिड-ऑफ़', theta: 14, r: 30 },
  { name: 'Mid-on', hi: 'मिड-ऑन', theta: -14, r: 30 },
  { name: 'Mid-wicket', hi: 'मिड-विकेट', theta: -55, r: 27 },
  { name: 'Square leg', hi: 'स्क्वेयर लेग', theta: -95, r: 25 },
  { name: 'Fine leg', hi: 'फ़ाइन लेग', theta: -150, r: 99 },
];
const PACE_DEF: FieldSpot[] = [
  { name: 'Third man', hi: 'थर्ड मैन', theta: 135, r: 99 },
  { name: 'Deep point', hi: 'डीप पॉइंट', theta: 95, r: 99 },
  { name: 'Cover', hi: 'कवर', theta: 55, r: 27 },
  { name: 'Long-off', hi: 'लॉन्ग-ऑफ़', theta: 15, r: 99 },
  { name: 'Mid-off', hi: 'मिड-ऑफ़', theta: 22, r: 28 },
  { name: 'Long-on', hi: 'लॉन्ग-ऑन', theta: -15, r: 99 },
  { name: 'Deep mid-wicket', hi: 'डीप मिड-विकेट', theta: -55, r: 99 },
  { name: 'Square leg', hi: 'स्क्वेयर लेग', theta: -92, r: 25 },
  { name: 'Fine leg', hi: 'फ़ाइन लेग', theta: -150, r: 99 },
];
const SPIN: FieldSpot[] = [
  { name: 'Slip', hi: 'स्लिप', theta: 158, r: 6 },
  { name: 'Point', hi: 'पॉइंट', theta: 90, r: 21 },
  { name: 'Cover', hi: 'कवर', theta: 45, r: 24 },
  { name: 'Long-off', hi: 'लॉन्ग-ऑफ़', theta: 12, r: 99 },
  { name: 'Mid-off', hi: 'मिड-ऑफ़', theta: 20, r: 24 },
  { name: 'Long-on', hi: 'लॉन्ग-ऑन', theta: -12, r: 99 },
  { name: 'Mid-wicket', hi: 'मिड-विकेट', theta: -55, r: 24 },
  { name: 'Square leg', hi: 'स्क्वेयर लेग', theta: -95, r: 20 },
  { name: 'Deep square', hi: 'डीप स्क्वेयर लेग', theta: -120, r: 99 },
];

export const STRIKER_Z = -HALF_PITCH + 1.0;

export function spotToWorld(s: FieldSpot): { x: number; z: number } {
  const t = (s.theta * Math.PI) / 180;
  let x = -Math.sin(t) * s.r, z = STRIKER_Z + Math.cos(t) * s.r;
  const R = boundaryRadiusAt(x, z) - 4;
  const d = Math.hypot(x, z);
  if (d > R) { x *= R / d; z *= R / d; }
  return { x, z };
}

export function fieldFor(type: BowlType, defensive: boolean): FieldSpot[] {
  if (type === 'offspin' || type === 'legspin') return SPIN;
  return defensive ? PACE_DEF : PACE;
}

export function keeperPos(type: BowlType) {
  return { x: 0.15, z: type === 'fast' ? -HALF_PITCH - 13 : type === 'medium' ? -HALF_PITCH - 8 : -HALF_PITCH - 1.1 };
}

export interface FielderAgent { x: number; z: number; speed: number; reaction: number; isKeeper?: boolean; }
export interface InterceptPlan {
  fielder: number; t: number; x: number; z: number; y: number;
  kind: 'catch' | 'pickup'; dive: boolean; margin: number; sample: number;
}

/** Find earliest fielder who can catch or gather the ball along predicted samples. */
export function planIntercept(samples: TrajSample[], agents: FielderAgent[]): InterceptPlan | null {
  let best: InterceptPlan | null = null;
  for (let f = 0; f < agents.length; f++) {
    const a = agents[f];
    for (let i = 1; i < samples.length; i++) {
      const s = samples[i];
      if (best && s.t >= best.t) break;
      const airborne = s.bounces === 0;
      const catchable = airborne && s.y > 0.12 && s.y < (a.isKeeper ? 2.3 : 2.75);
      const pickable = !airborne && s.y < 1.1;
      if (!catchable && !pickable) continue;
      const d = Math.hypot(a.x - s.x, a.z - s.z);
      const reach = catchable ? 1.1 : 0.9;
      const need = a.reaction + Math.max(0, d - reach) / a.speed;
      const diveReach = 2.6;
      const needDive = a.reaction + 0.15 + Math.max(0, d - diveReach) / a.speed;
      if (need <= s.t || (catchable && needDive <= s.t && d < 12)) {
        const dive = need > s.t;
        best = { fielder: f, t: s.t, x: s.x, z: s.z, y: s.y, kind: catchable ? 'catch' : 'pickup', dive, margin: s.t - (dive ? needDive : need), sample: i };
        break;
      }
    }
  }
  return best;
}
