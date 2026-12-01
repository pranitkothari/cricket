import type { Team } from './teams';
import { bowlersOf } from './teams';

export type Difficulty = 'easy' | 'medium' | 'hard';
export type WicketKind = 'bowled' | 'lbw' | 'caught' | 'caughtBehind' | 'runout';

export interface BatCard { runs: number; balls: number; fours: number; sixes: number; out: boolean; how?: string; }
export interface BowlCard { balls: number; runs: number; wkts: number; }

export interface Innings {
  battingTeam: Team; bowlingTeam: Team;
  runs: number; wkts: number; balls: number; extras: number;
  bat: BatCard[]; bowl: BowlCard[];
  striker: number; nonStriker: number; nextBat: number;
  bowler: number; lastBowler: number;
  thisOver: string[];
  target?: number;
  userBatting: boolean;
}

export interface BallOutcome {
  runs: number;        // runs off the bat (incl. boundaries)
  wide?: boolean;
  boundary?: 4 | 6;
  wicket?: WicketKind;
  outBatsman?: 'striker' | 'nonStriker';
  fielder?: string;
}

export class Match {
  innings: Innings[] = [];
  current = 0;
  constructor(public teamA: Team, public teamB: Team, public overs: number, public difficulty: Difficulty, public userTeam: Team) {}

  get maxBalls() { return this.overs * 6; }
  get maxOversPerBowler() { return Math.max(1, Math.ceil(this.overs / 5)); }
  get inn(): Innings { return this.innings[this.current]; }

  startInnings(batting: Team, bowling: Team, target?: number) {
    const inn: Innings = {
      battingTeam: batting, bowlingTeam: bowling, runs: 0, wkts: 0, balls: 0, extras: 0,
      bat: batting.players.map(() => ({ runs: 0, balls: 0, fours: 0, sixes: 0, out: false })),
      bowl: bowling.players.map(() => ({ balls: 0, runs: 0, wkts: 0 })),
      striker: 0, nonStriker: 1, nextBat: 2, bowler: -1, lastBowler: -1, thisOver: [], target,
      userBatting: batting === this.userTeam,
    };
    this.innings.push(inn);
    this.current = this.innings.length - 1;
  }

  availableBowlers(): number[] {
    const inn = this.inn;
    return bowlersOf(inn.bowlingTeam).filter((i) => i !== inn.lastBowler && inn.bowl[i].balls < this.maxOversPerBowler * 6);
  }

  setBowler(i: number) { this.inn.bowler = i; this.inn.thisOver = []; }

  /** Apply ball outcome. Returns flags describing what happened next. */
  apply(o: BallOutcome): { overEnd: boolean; inningsEnd: boolean; newBatsman: boolean } {
    const inn = this.inn;
    const bw = inn.bowl[inn.bowler];
    if (o.wide) {
      inn.runs += 1 + o.runs; inn.extras += 1 + o.runs; bw.runs += 1 + o.runs;
      inn.thisOver.push('Wd');
      return { overEnd: false, inningsEnd: this.isInningsOver(), newBatsman: false };
    }
    inn.balls++; bw.balls++;
    const sc = inn.bat[inn.striker];
    sc.balls++;
    sc.runs += o.runs; inn.runs += o.runs; bw.runs += o.runs;
    if (o.boundary === 4) sc.fours++;
    if (o.boundary === 6) sc.sixes++;
    let newBatsman = false;
    let sym = o.runs === 0 ? '•' : String(o.runs);
    if (o.wicket) {
      sym = 'W';
      inn.wkts++;
      if (o.wicket !== 'runout') bw.wkts++;
      const outIdx = o.outBatsman === 'nonStriker' ? inn.nonStriker : inn.striker;
      inn.bat[outIdx].out = true;
      inn.bat[outIdx].how = o.wicket;
      // runs completed before run out already counted; swap if odd
      if (o.runs % 2 === 1) [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];
      if (inn.wkts < 10 && inn.nextBat < 11) {
        const replacement = inn.nextBat++;
        if (outIdx === inn.striker) inn.striker = replacement; else inn.nonStriker = replacement;
        newBatsman = true;
      }
    } else if (o.runs % 2 === 1) {
      [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];
    }
    inn.thisOver.push(sym);
    const overEnd = inn.balls % 6 === 0;
    const inningsEnd = this.isInningsOver();
    if (overEnd && !inningsEnd) {
      [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];
      inn.lastBowler = inn.bowler;
    }
    return { overEnd, inningsEnd, newBatsman };
  }

  isInningsOver(): boolean {
    const inn = this.inn;
    if (inn.wkts >= 10 || inn.balls >= this.maxBalls) return true;
    if (inn.target !== undefined && inn.runs >= inn.target) return true;
    return false;
  }

  overStr(balls = this.inn.balls) { return `${Math.floor(balls / 6)}.${balls % 6}`; }
  runRate(inn = this.inn) { return inn.balls ? (inn.runs * 6) / inn.balls : 0; }
  reqRate(): number | null {
    const inn = this.inn;
    if (inn.target === undefined) return null;
    const left = this.maxBalls - inn.balls;
    return left > 0 ? ((inn.target - inn.runs) * 6) / left : null;
  }

  result(): { winner: Team | null; text: string; textHi: string } {
    const a = this.innings[0], b = this.innings[1];
    if (b.runs >= (b.target ?? Infinity)) {
      const w = 10 - b.wkts;
      return { winner: b.battingTeam, text: `${b.battingTeam.name} won by ${w} wicket${w === 1 ? '' : 's'}`, textHi: `${b.battingTeam.hi} ने ${w} विकेट से मैच जीता` };
    }
    if (b.runs === a.runs) return { winner: null, text: 'Match tied', textHi: 'मैच टाई हो गया' };
    const r = a.runs - b.runs;
    return { winner: a.battingTeam, text: `${a.battingTeam.name} won by ${r} run${r === 1 ? '' : 's'}`, textHi: `${a.battingTeam.hi} ने ${r} रन से मैच जीता` };
  }
}
