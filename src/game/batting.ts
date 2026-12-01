import { HALF_PITCH } from './ballphys';

export type ShotDir = 'none' | 'U' | 'UR' | 'R' | 'DR' | 'UL' | 'L' | 'DL';
export type LengthCat = 'fulltoss' | 'yorker' | 'full' | 'good' | 'short' | 'bouncer';

// Field angle (deg) from straight, positive to off side. Screen right = off side (batter's view camera).
export const DIR_THETA: Record<ShotDir, number> = { none: 0, U: 0, UR: 38, R: 88, DR: 140, UL: -35, L: -85, DL: -145 };
export const SHOT_NAME_HI: Record<ShotDir, string> = {
  none: 'डिफ़ेंस', U: 'स्ट्रेट ड्राइव', UR: 'कवर ड्राइव', R: 'कट', DR: 'लेट कट', UL: 'ऑन ड्राइव', L: 'पुल', DL: 'फ़्लिक',
};

const SUIT: Record<ShotDir, Record<LengthCat, number>> = {
  none: { fulltoss: 1, yorker: 1, full: 1, good: 1, short: 0.9, bouncer: 0.75 },
  U: { fulltoss: 1, yorker: 0.55, full: 1, good: 0.8, short: 0.5, bouncer: 0.3 },
  UR: { fulltoss: 1, yorker: 0.5, full: 1, good: 0.85, short: 0.6, bouncer: 0.3 },
  R: { fulltoss: 0.8, yorker: 0.35, full: 0.55, good: 0.8, short: 1, bouncer: 0.6 },
  DR: { fulltoss: 0.7, yorker: 0.5, full: 0.55, good: 0.85, short: 0.9, bouncer: 0.7 },
  UL: { fulltoss: 1, yorker: 0.6, full: 1, good: 0.8, short: 0.6, bouncer: 0.3 },
  L: { fulltoss: 0.9, yorker: 0.35, full: 0.55, good: 0.75, short: 1, bouncer: 0.9 },
  DL: { fulltoss: 0.8, yorker: 0.75, full: 0.85, good: 0.8, short: 0.85, bouncer: 0.8 },
};

export function lengthCategory(firstBounceZ: number | undefined, heightAtBat: number): LengthCat {
  if (firstBounceZ === undefined) return 'fulltoss';
  const d = firstBounceZ + HALF_PITCH; // distance from striker stumps
  if (d < 2.2) return 'yorker';
  if (d < 4.6) return 'full';
  if (d < 7.6) return 'good';
  if (heightAtBat > 1.3) return 'bouncer';
  return 'short';
}

export function suitability(dir: ShotDir, len: LengthCat, offset: number, loft: boolean): number {
  let s = SUIT[dir][len];
  if ((dir === 'UL' || dir === 'L' || dir === 'DL') && offset > 0.35) s *= 0.75;
  if ((dir === 'UR' || dir === 'R' || dir === 'DR') && offset < -0.15) s *= 0.7;
  if (loft) s *= 0.85;
  return s;
}

export const BASE_WINDOW = 0.075; // seconds half-width at suitability 1

export interface ContactInput {
  e: number;            // timing error (s); + = late
  dir: ShotDir; loft: boolean;
  bx: number; by: number; // ball position at contact plane
  vin: number;          // incoming speed
  len: LengthCat;
  rnd: () => number;
  windowScale?: number;
}
export interface ContactResult {
  kind: 'hit' | 'edge' | 'miss' | 'leave';
  vx: number; vy: number; vz: number;
  quality: number;
  topEdge?: boolean;
  frontFoot: boolean;
}

export function evaluateContact(c: ContactInput): ContactResult {
  const offset = -c.bx; // positive = outside off for right-hander
  const frontFoot = (c.dir === 'U' || c.dir === 'UR' || c.dir === 'UL' || c.dir === 'none') && (c.len === 'full' || c.len === 'good' || c.len === 'yorker');
  const base = { vx: 0, vy: 0, vz: 0, quality: 0, frontFoot };
  if (c.bx < -1.2 || c.bx > 0.8 || c.by > 1.95) return { kind: 'miss', ...base };
  const s = suitability(c.dir, c.len, offset, c.loft);
  const W = BASE_WINDOW * s * (c.windowScale ?? 1);
  const ae = Math.abs(c.e);
  const r = c.rnd;
  let theta: number, elev: number, speed: number, kind: ContactResult['kind'] = 'hit', quality = 0, topEdge = false;
  if (ae <= W) {
    quality = Math.max(0, 1 - Math.pow(ae / W, 1.4));
    theta = DIR_THETA[c.dir] + c.e * 230 + (r() - 0.5) * 12 * (1 - quality);
    if (c.dir === 'none') {
      speed = 2.5 + 4 * quality + r() * 2;
      elev = -8 + r() * 6;
      theta = offset * 25 + (r() - 0.5) * 40;
    } else if (c.loft) {
      speed = 21 + 17 * quality + 0.1 * c.vin;
      elev = 23 + 9 * quality + (c.e > 0 ? c.e * 260 : c.e * 110) + (r() - 0.5) * 6;
      if (c.len === 'bouncer' && quality < 0.5) { elev = 55 + r() * 18; speed = 17 + r() * 6; topEdge = true; }
    } else {
      speed = 16 + 15 * quality + 0.13 * c.vin;
      elev = 1.5 + r() * 7 * (1 - quality * 0.6);
      if ((c.len === 'short' || c.len === 'bouncer') && (c.dir === 'L' || c.dir === 'R')) elev += 3 + r() * 6;
    }
    elev = Math.min(68, Math.max(-10, elev));
  } else if (ae <= W * 1.5 && c.dir !== 'none' || (ae <= W * 1.8 && c.dir === 'none')) {
    kind = 'edge';
    quality = 0.1;
    if (c.e > 0) {
      // late: outside edge behind on off side, or fine on leg side
      theta = offset > -0.1 ? 150 + r() * 25 : -(155 + r() * 20);
      elev = 2 + r() * 16; speed = c.vin * (0.45 + r() * 0.35);
    } else {
      theta = (offset > 0.2 ? 1 : -1) * (60 + r() * 60);
      elev = -4 + r() * 25; speed = 8 + r() * 10;
      if (c.len === 'bouncer' || c.len === 'short') { elev = 50 + r() * 25; speed = 14 + r() * 8; topEdge = true; }
    }
  } else {
    return { kind: 'miss', ...base };
  }
  const t = (theta * Math.PI) / 180, e = (elev * Math.PI) / 180;
  const h = Math.cos(e) * speed;
  return { kind, vx: -Math.sin(t) * h, vy: Math.sin(e) * speed, vz: Math.cos(t) * h, quality, topEdge, frontFoot };
}
