import * as THREE from 'three';
import { BALL_R, HALF_PITCH, POPPING, STUMP_HALF_W, beyondBoundary, cloneBall, makeBall, predict, solveDelivery, stepBall, type BallState, type TrajSample } from './ballphys';
import { evaluateContact, lengthCategory, type ContactResult, type LengthCat, type ShotDir } from './batting';
import { aiChooseDelivery, aiChooseShot, aiShouldRun, batterAggression, deliveriesFor, deliveryPhysics, isSpin, type DeliveryKind } from './ai';
import { fieldFor, keeperPos, planIntercept, spotToWorld, type FielderAgent, type InterceptPlan } from './fielding';
import { Match, type BallOutcome, type WicketKind } from './match';
import { BOWL_TYPE_HI, type BowlType, type Team } from './teams';
import { Humanoid } from '../scene/humanoid';
import { A, IMPACT_T, RELEASE_T, shotFor } from '../scene/anims';
import type { Stadium } from '../scene/stadium';
import { Stumps } from '../scene/stumps';
import type { CameraRig } from '../scene/cameraRig';
import { hud } from '../ui/hud';
import { commentary } from '../audio/commentary';
import { sfx } from '../audio/sfx';
import { input } from '../input';
import { bowlerSelect, clearScreen } from '../ui/menus';

type Phase = 'idle' | 'prep' | 'runup' | 'flight' | 'live' | 'dead' | 'replay' | 'waiting';
const CONTACT_Z = -8.45;
const LEAD = 0.13;              // sim seconds from key press to bat impact
const RUN_SPEED = 6.9, RUN_DIST = 18.4, RUN_T = RUN_DIST / RUN_SPEED, TURN_T = 0.5;
const THROW_V = 25;
const CREASE_Z = 9.2;
const DT = 1 / 240;
const TRAIL_N = 24;

interface DState { x: number; y: number; z: number; vx: number; vy: number; vz: number; b: number; }
interface RunState { k: number; prog: number; dir: 1 | -1; active: boolean; want: boolean; turnT: number; decided: boolean; decided2: boolean; }

export class Game {
  match!: Match;
  phase: Phase = 'idle';
  paused = false;
  fielders: Humanoid[] = [];
  keeperIdx = 4;
  batHum: [Humanoid | null, Humanoid | null] = [null, null]; // [striker, nonStriker]
  umpires: Humanoid[] = [];
  ballMesh: THREE.Mesh;
  trail: THREE.Line;
  private trailPts: THREE.Vector3[] = [];
  stumpsS: Stumps; stumpsN: Stumps;
  rnd = Math.random;
  autoplay = false;   // computer controls the user's side too (testing / demo)
  timeMul = 1;

  // per-ball state
  private t = 0;               // phase clock (real-ish)
  private bowlerType: BowlType = 'fast';
  private kind: DeliveryKind = 'stock';
  private kph = 0;
  private traj: DState[] = [];
  private flightT = 0;
  private tPlane = 0;
  private plane = { x: 0, y: 0, v: 0 };
  private firstBounce?: { x: number; z: number };
  private len: LengthCat = 'good';
  private shot: { dir: ShotDir; loft: boolean; ts: number; done: boolean } | null = null;
  private aiShotPlan: { dir: ShotDir | null; loft: boolean; ts: number } | null = null;
  private contact: ContactResult | null = null;
  private evaluated = false;
  private live: BallState | null = null;
  private liveT = 0;
  private plan: InterceptPlan | null = null;
  private planBoundary: { t: number; bounced: boolean } | null = null;
  private samples: TrajSample[] = [];
  private holder: Humanoid | null = null;
  private throwInfo: { p0: THREE.Vector3; v0: THREE.Vector3; t0: number; dur: number; end: 1 | -1; receiver: Humanoid | null } | null = null;
  private gathered = false;
  private run: RunState = this.freshRun();
  private outcome: BallOutcome | null = null;
  private passedStumps = false;
  private padHit = false;
  private keeperTook = false;
  private deadT = 0;
  private aggression = 0.4;
  private agents: FielderAgent[] = [];
  private agentIdx: number[] = [];
  private chaser: number = -1;
  private targets = new Map<Humanoid, { x: number; z: number; arriveBy: number; face?: { x: number; z: number } }>();
  private releaseDone = false;
  private runupDur = 2.2;
  private runStartZ = 26;
  private gatherZ = 12.5;
  private deliverStarted = false;
  private droppedOnce = false;
  private overRuns = 0;
  private catchFielderName = '';
  private hitDistance = 0;

  // user bowling
  private markerX = -0.15; private markerZ = -HALF_PITCH + 6;
  private userKind: DeliveryKind = 'stock';
  private meterOn = false; private meterLocked: number | null = null; private meterT = 0;

  // replay
  private rec: Float32Array[] = [];
  private replayIdx = 0;
  private replayAcc = 0;
  private replayActive = false;
  private afterDead: (() => void) | null = null;

  private clock = 0;
  private ballId = 0;
  private timers: { at: number; fn: () => void }[] = [];
  after(sec: number, fn: () => void) { this.timers.push({ at: this.clock + sec, fn }); }
  private runTimers() {
    if (!this.timers.length) return;
    const due = this.timers.filter((t) => t.at <= this.clock);
    if (!due.length) return;
    this.timers = this.timers.filter((t) => t.at > this.clock);
    for (const t of due) t.fn();
  }

  onInningsEnd: () => void = () => {};
  onMatchEnd: () => void = () => {};

  constructor(public scene: THREE.Scene, public stadium: Stadium, public rig: CameraRig, public canvas: HTMLCanvasElement) {
    const ballMat = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.35, emissive: 0x222222 });
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R * 2.1, 20, 14), ballMat);
    const seam = new THREE.Mesh(new THREE.TorusGeometry(BALL_R * 2.1, 0.004, 4, 32), new THREE.MeshStandardMaterial({ color: 0x8a8a8a }));
    this.ballMesh.add(seam);
    this.ballMesh.castShadow = true;
    scene.add(this.ballMesh);
    // motion trail
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 3), 3));
    const tc = new Float32Array(TRAIL_N * 4); for (let i = 0; i < TRAIL_N; i++) { tc[i * 4] = tc[i * 4 + 1] = tc[i * 4 + 2] = 1; tc[i * 4 + 3] = (i / TRAIL_N) * 0.55; }
    tg.setAttribute('color', new THREE.BufferAttribute(tc, 4));
    this.trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
    this.trail.frustumCulled = false; scene.add(this.trail);
    this.stumpsS = new Stumps(scene, -HALF_PITCH);
    this.stumpsN = new Stumps(scene, HALF_PITCH);
    for (const pos of [[-1.05, HALF_PITCH + 2.2], [26, -HALF_PITCH + 1]] as const) {
      const u = new Humanoid({ shirt: 0xf5f5f0, trim: 0x222222, trousers: 0x2a2a2a, skin: 0x9b6a48, helmet: 0xffffff, role: 'umpire' });
      u.setPosition(pos[0], pos[1]); u.faceTowards(0, -HALF_PITCH); u.play(A.umpire); scene.add(u.root); this.umpires.push(u);
    }
    this.bindInput();
  }

  private freshRun(): RunState { return { k: 0, prog: 0, dir: 1, active: false, want: false, turnT: 0, decided: false, decided2: false }; }

  // ---------------- setup ----------------
  newMatch(user: Team, opp: Team, overs: number, diff: 'easy' | 'medium' | 'hard', userBatsFirst: boolean) {
    this.match = new Match(userBatsFirst ? user : opp, userBatsFirst ? opp : user, overs, diff, user);
    this.startInnings(this.match.teamA, this.match.teamB);
  }

  startInnings(batting: Team, bowling: Team, target?: number) {
    this.match.startInnings(batting, bowling, target);
    this.buildTeams();
    hud.show(true); hud.update(this.match);
    const inn = this.match.inn;
    commentary.say('inningsStart', { team: batting.hi, bat1: batting.players[inn.striker].hi, bat2: batting.players[inn.nonStriker].hi }, 2);
    this.stadium.drawScreen([`${batting.short} 0/0`, target ? `लक्ष्य ${target}` : `${this.match.overs} ओवर`], `${batting.hi} बनाम ${bowling.hi}`);
    this.after(1.5, () => this.startOver());
  }

  private clearHumans() {
    for (const f of this.fielders) this.scene.remove(f.root);
    for (const b of this.batHum) if (b) this.scene.remove(b.root);
    this.fielders = []; this.batHum = [null, null];
  }

  buildTeams() {
    this.clearHumans();
    const inn = this.match.inn;
    const bt = inn.bowlingTeam;
    this.keeperIdx = [4, 5, 3, 6, 2].find((i) => !bt.players[i].bowl) ?? 4;
    bt.players.forEach((p, i) => {
      const h = new Humanoid({ shirt: bt.shirt, trim: bt.trim, trousers: bt.trousers, skin: bt.skin[i % bt.skin.length], helmet: i === this.keeperIdx ? bt.helmet : bt.helmet, role: i === this.keeperIdx ? 'keeper' : 'fielder', number: (i * 7 + 3) % 90 + 1, name: p.name.split(' ')[1] });
      h.play(A.ready); this.scene.add(h.root); this.fielders.push(h);
    });
    this.refreshBatters();
  }

  private makeBatter(idx: number): Humanoid {
    const t = this.match.inn.battingTeam;
    const h = new Humanoid({ shirt: t.shirt, trim: t.trim, trousers: t.trousers, skin: t.skin[idx % t.skin.length], helmet: t.helmet, role: 'batter', number: (idx * 11 + 5) % 90 + 1, name: t.players[idx].name.split(' ')[1] });
    h.userData = idx;
    this.scene.add(h.root);
    return h;
  }

  private refreshBatters() {
    const inn = this.match.inn;
    const want = [inn.striker, inn.nonStriker];
    const have = this.batHum.filter(Boolean) as Humanoid[];
    const next: [Humanoid | null, Humanoid | null] = [null, null];
    want.forEach((idx, slot) => {
      const found = have.find((h) => h.userData === idx);
      next[slot] = found ?? this.makeBatter(idx);
    });
    for (const h of have) if (!next.includes(h)) this.scene.remove(h.root);
    this.batHum = next;
  }

  // ---------------- overs & balls ----------------
  startOver() {
    const m = this.match, inn = m.inn;
    this.overRuns = 0;
    let avail = m.availableBowlers();
    if (avail.length === 0) avail = inn.bowlingTeam.players.map((_, i) => i).filter((i) => inn.bowlingTeam.players[i].bowl && i !== inn.lastBowler);
    const left = m.maxBalls - inn.balls;
    if (left <= 6 && inn.target !== undefined) commentary.say('lastOver', {}, 2, 0.5);
    if (!inn.userBatting && !this.autoplay) {
      this.phase = 'waiting';
      hud.bowlPanel(null);
      bowlerSelect(m, (i) => { clearScreen(); this.beginOver(i); });
    } else {
      // AI picks: prefer fast early & late, spin in middle, balance remaining quota
      const progress = inn.balls / m.maxBalls;
      const scored = avail.map((i) => {
        const p = inn.bowlingTeam.players[i];
        const spin = isSpin(p.bowl!);
        let s = this.rnd() * 0.6 + (m.maxOversPerBowler * 6 - inn.bowl[i].balls) / 6 * 0.3;
        if (spin && progress > 0.25 && progress < 0.75) s += 0.6;
        if (!spin && (progress <= 0.25 || progress >= 0.75)) s += 0.6;
        if (p.bowl === 'fast') s += 0.2;
        return { i, s };
      }).sort((a, b) => b.s - a.s);
      this.beginOver(scored[0].i);
    }
  }

  private beginOver(bowler: number) {
    const m = this.match, inn = m.inn;
    m.setBowler(bowler);
    const p = inn.bowlingTeam.players[bowler];
    this.bowlerType = p.bowl!;
    hud.update(m);
    commentary.say('overStart', { bowler: p.hi, type: BOWL_TYPE_HI[p.bowl!] }, 1);
    if (inn.userBatting) this.userKind = 'stock';
    else { this.userKind = 'stock'; this.markerZ = -HALF_PITCH + deliveriesFor(this.bowlerType)[0].len; this.markerX = this.bowlerType === 'legspin' ? 0.05 : -0.2; }
    this.startBall();
  }

  private computeAggression() {
    const m = this.match, inn = m.inn;
    this.aggression = batterAggression({ ballsLeft: m.maxBalls - inn.balls, runsNeeded: inn.target !== undefined ? inn.target - inn.runs : null, wktsLost: inn.wkts, maxBalls: m.maxBalls, diff: m.difficulty });
  }

  private placeField() {
    const inn = this.match.inn;
    const defensive = this.aggression > 0.62;
    const spots = fieldFor(this.bowlerType, defensive);
    let si = 0;
    this.fielders.forEach((f, i) => {
      if (i === inn.bowler) return;
      if (i === this.keeperIdx) {
        const k = keeperPos(this.bowlerType);
        f.setPosition(k.x, k.z); f.setHeading(0); f.play(A.keeper, { blend: 0 }); f.lookTarget = null;
        return;
      }
      const w = spotToWorld(spots[si++ % spots.length]);
      // start a few metres back, walk in during run-up
      const d = Math.hypot(w.x, w.z + 9) || 1;
      f.setPosition(w.x + (w.x / d) * 2.5, w.z + ((w.z + 9) / d) * 2.5);
      f.userData = { home: w };
      f.faceTowards(0, -9);
      f.play(A.ready, { blend: 0 }); f.lookTarget = null;
    });
  }

  startBall() {
    const m = this.match, inn = m.inn;
    this.phase = 'prep'; this.t = 0; this.ballId++;
    this.stumpsS.reset(); this.stumpsN.reset();
    this.shot = null; this.aiShotPlan = null; this.contact = null; this.evaluated = false; this.live = null; this.plan = null; this.planBoundary = null;
    this.holder = null; this.throwInfo = null; this.gathered = false; this.run = this.freshRun(); this.outcome = null; this.passedStumps = false; this.padHit = false; this.keeperTook = false;
    this.releaseDone = false; this.deliverStarted = false; this.hitDistance = 0; this.droppedOnce = false; this.targets.clear(); this.chaser = -1; this.catchFielderName = '';
    this.rec = []; this.firstBounce = undefined; this.flightT = 0; this.firstBounceSounded = false;
    this.stadium.pitchRing.visible = false;
    this.computeAggression();
    this.refreshBatters();
    this.placeField();
    // batters
    const [s, ns] = this.batHum;
    s!.setPosition(0.42, -9.0); s!.setHeading(-Math.PI / 2); s!.play(A.stance, { blend: 0 }); s!.setBatMode('hands'); s!.lookTarget = null;
    ns!.setPosition(-1.0, 9.7); ns!.setHeading(Math.PI); ns!.play(A.idle, { blend: 0 }); ns!.setBatMode('carry'); ns!.lookTarget = null;
    // bowler
    const b = this.fielders[inn.bowler];
    const spin = isSpin(this.bowlerType);
    this.runStartZ = this.bowlerType === 'fast' ? 27 : this.bowlerType === 'medium' ? 22 : 15.5;
    const runV = spin ? 4.2 : this.bowlerType === 'fast' ? 7.2 : 6.2;
    this.gatherZ = 9.85 + runV * RELEASE_T * 0.75;
    this.runupDur = (this.runStartZ - this.gatherZ) / runV;
    b.setPosition(0.55, this.runStartZ); b.setHeading(Math.PI); b.play(A.idle, { blend: 0 }); b.lookTarget = null;
    b.userData = { runV };
    for (const u of this.umpires) u.play(A.umpire);
    this.umpires[0].setPosition(-1.05, HALF_PITCH + 2.3); this.umpires[0].faceTowards(0, -HALF_PITCH);
    this.holder = b;
    this.rig.set(inn.userBatting ? 'bat' : 'bowl', true);
    hud.speed(null); hud.runIndicator(null); hud.meter(false);
    sfx.setTension(Math.min(1, this.aggression));
    if (inn.userBatting) {
      hud.bowlPanel(null);
      hud.hint('<kbd>←↑→↓</kbd> दिशा · <kbd>Space</kbd> शॉट · <kbd>Shift</kbd>+<kbd>Space</kbd> हवाई<br/><kbd>R</kbd> रन · <kbd>X</kbd> वापस · <kbd>Esc</kbd> रोकें');
      this.stadium.marker.visible = false;
    } else {
      this.showBowlPanel();
      hud.hint('<kbd>1-6</kbd> गेंद · माउस/<kbd>←↑→↓</kbd> निशाना<br/><kbd>Space</kbd>/क्लिक रन-अप, फिर मीटर रोकें');
      this.stadium.marker.visible = true;
    }
  }

  private showBowlPanel() {
    const defs = deliveriesFor(this.bowlerType);
    const p = hud.bowlPanel(`<div class="row">${defs.map((d, i) => `<button data-k="${d.kind}" class="${d.kind === this.userKind ? 'sel' : ''}"><span class="k">${i + 1}</span>${d.hi}</button>`).join('')}</div>
      <div class="tip">पिच पर पीला निशाना = गेंद कहाँ टप्पा खाएगी · <b>Space</b> या <b>रन-अप</b> दबाएँ</div>
      <div class="row"><button data-go="1" style="background:#ff8a1f;color:#111">रन-अप ▶</button></div>`);
    p.querySelectorAll<HTMLElement>('[data-k]').forEach((b) => b.onclick = () => this.selectDelivery(b.dataset.k as DeliveryKind));
    p.querySelector<HTMLElement>('[data-go]')!.onclick = () => this.bowlAction();
  }

  private selectDelivery(k: DeliveryKind) {
    if (this.phase !== 'prep' || this.match.inn.userBatting) return;
    this.userKind = k;
    const d = deliveriesFor(this.bowlerType).find((x) => x.kind === k)!;
    this.markerZ = -HALF_PITCH + d.len;
    if (k === 'inswing') this.markerX = -0.45; else if (k === 'outswing') this.markerX = -0.05;
    sfx.click();
    this.showBowlPanel();
  }

  private bowlAction() {
    const inn = this.match.inn;
    if (inn.userBatting) return;
    if (this.phase === 'prep') { this.beginRunup(); return; }
    if (this.phase === 'runup' && this.meterOn && this.meterLocked === null) {
      this.meterLocked = 0.5 + 0.5 * Math.sin(this.meterT * 4.4 - Math.PI / 2);
      sfx.click();
    }
  }

  private beginRunup() {
    this.phase = 'runup'; this.t = 0;
    const inn = this.match.inn;
    const b = this.fielders[inn.bowler];
    b.play(isSpin(this.bowlerType) ? A.jog : A.bowlRun, { blend: 0.2 });
    if (!inn.userBatting && !this.autoplay) {
      hud.bowlPanel(null);
      this.meterOn = true; this.meterLocked = null; this.meterT = 0;
    }
    if (this.rnd() < 0.35) commentary.say('runup', { bowler: inn.bowlingTeam.players[inn.bowler].hi }, 0);
    this.fielders.forEach((f, i) => { if (i !== inn.bowler && i !== this.keeperIdx) f.play(A.walk, { blend: 0.3 }); });
  }

  // ---------------- delivery ----------------
  private release() {
    const m = this.match, inn = m.inn;
    this.releaseDone = true;
    const b = this.fielders[inn.bowler];
    const hand = b.handWorld('r');
    let kind: DeliveryKind, target: { x: number; z: number };
    if (inn.userBatting || this.autoplay) {
      const c = aiChooseDelivery(this.bowlerType, m.difficulty, { ballsLeft: m.maxBalls - inn.balls, aggressionOfBatter: this.aggression }, this.rnd);
      kind = c.kind; target = c.target;
    } else {
      kind = this.userKind;
      const lock = this.meterLocked ?? (0.5 + (this.rnd() < 0.5 ? -1 : 1) * 0.42);
      const err = Math.min(1, Math.abs(lock - 0.5) / 0.5);
      const g = () => { let u = 0; while (!u) u = this.rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * this.rnd()); };
      target = { x: this.markerX + g() * (0.03 + err * 0.42), z: this.markerZ + g() * (0.06 + err * 1.25) };
      this.meterOn = false; hud.meter(false);
      const quality = err < 0.12 ? 'परफ़ेक्ट!' : err < 0.35 ? 'अच्छा' : err < 0.7 ? 'ठीक-ठाक' : 'ख़राब';
      hud.banner(quality, 'info', 700);
    }
    this.kind = kind;
    const ph = deliveryPhysics(this.bowlerType, kind, this.rnd);
    this.kph = ph.kph;
    const release = { x: hand.x, y: Math.max(1.8, Math.min(2.45, hand.y)), z: Math.min(hand.z, 9.9) };
    const ball = solveDelivery({ release, target, speed: ph.speed, swing: ph.swing, seam: ph.seam, bounceE: ph.bounceE, bounceF: ph.bounceF });
    // precompute trajectory
    this.traj = [];
    const s = cloneBall(ball);
    let tPlane = -1;
    for (let i = 0; i < 1400; i++) {
      this.traj.push({ x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, b: s.bounces });
      const pz = s.z;
      stepBall(s, DT);
      if (tPlane < 0 && pz > CONTACT_Z && s.z <= CONTACT_Z) {
        const f = (pz - CONTACT_Z) / (pz - s.z);
        tPlane = (i + f) * DT;
        const prev = this.traj[i];
        this.plane = { x: prev.x + (s.x - prev.x) * f, y: prev.y + (s.y - prev.y) * f, v: Math.hypot(s.vx, s.vy, s.vz) };
      }
      if (s.z < -HALF_PITCH - 16 || (s.rolling && Math.hypot(s.vx, s.vz) < 0.2)) break;
    }
    if (tPlane < 0) tPlane = this.traj.length * DT;
    this.tPlane = tPlane;
    this.firstBounce = s.firstBounce;
    this.len = this.firstBounce && this.firstBounce.z > CONTACT_Z ? lengthCategory(this.firstBounce.z, this.plane.y) : this.plane.y < 0.32 ? 'yorker' : 'fulltoss';
    this.holder = null;
    this.phase = 'flight'; this.flightT = 0;
    hud.speed(this.kph);
    if (inn.userBatting && m.difficulty !== 'hard' && this.firstBounce && this.firstBounce.z > CONTACT_Z) {
      this.stadium.pitchRing.position.set(this.firstBounce.x, 0.02, this.firstBounce.z);
      this.stadium.pitchRing.visible = true;
    }
    this.stadium.marker.visible = false;
    // AI batter plan
    if (!inn.userBatting || this.autoplay) {
      const sk = inn.battingTeam.players[inn.striker].bat;
      const wh = this.trajHitsStumps();
      const shot = aiChooseShot({ len: this.len, offset: -this.plane.x, height: this.plane.y, kind, batSkill: sk, aggression: this.aggression, diff: m.difficulty, wouldHitStumps: wh }, this.rnd);
      this.aiShotPlan = { dir: shot.dir, loft: shot.loft, ts: tPlane + shot.e - LEAD };
    }
    // fielders settle
    this.fielders.forEach((f, i) => { if (i !== inn.bowler && i !== this.keeperIdx) f.play(A.ready, { blend: 0.25 }); });
    this.batHum[0]!.play(A.backlift, { blend: 0.08 });
    this.batHum[1]!.play(A.walk, { blend: 0.2 });
  }

  private trajHitsStumps(): boolean {
    for (let i = 1; i < this.traj.length; i++) {
      const a = this.traj[i - 1], b = this.traj[i];
      if (a.z > -HALF_PITCH && b.z <= -HALF_PITCH) {
        const f = (a.z + HALF_PITCH) / (a.z - b.z);
        const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
        return Math.abs(x) < STUMP_HALF_W + BALL_R && y < 0.711 + BALL_R;
      }
    }
    return false;
  }

  private trajAt(t: number): DState {
    const i = Math.min(this.traj.length - 1, Math.floor(t / DT));
    const a = this.traj[i], b = this.traj[Math.min(this.traj.length - 1, i + 1)];
    const f = Math.min(1, t / DT - i);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, vx: a.vx, vy: a.vy, vz: a.vz, b: a.b };
  }

  playShot(dir: ShotDir, loft: boolean) {
    if (this.phase !== 'flight' || this.shot) return;
    this.shot = { dir, loft, ts: this.flightT, done: false };
    this.batHum[0]!.play(shotFor(dir, loft), { blend: 0.04, speed: IMPACT_T / LEAD });
  }

  private evaluateShot() {
    if (this.evaluated || !this.shot) return;
    this.evaluated = true;
    const tImpact = this.shot.ts + LEAD;
    const e = tImpact - this.tPlane;
    const m = this.match;
    const windowScale = m.inn.userBatting ? ({ easy: 1.25, medium: 1.0, hard: 0.85 } as const)[m.difficulty] : 1;
    const c = evaluateContact({ e, dir: this.shot.dir, loft: this.shot.loft, bx: this.plane.x, by: this.plane.y, vin: this.plane.v, len: this.len, rnd: this.rnd, windowScale });
    this.contact = c;
    if (c.kind === 'hit' || c.kind === 'edge') {
      const st = this.trajAt(Math.min(this.flightT, this.tPlane + 0.02));
      const b = makeBall();
      b.x = st.x; b.y = Math.max(BALL_R + 0.02, st.y); b.z = Math.min(st.z, CONTACT_Z + 0.25);
      b.vx = c.vx; b.vy = c.vy; b.vz = c.vz; b.bounces = 0; b.bounceE = 0.45; b.bounceF = 0.8; b.seam = 0; b.swing = 0;
      this.startLive(b, c);
    }
  }

  // ---------------- live ball ----------------
  private buildAgents(): void {
    const inn = this.match.inn, m = this.match;
    const userField = !inn.userBatting;
    const sp = userField ? 6.5 : ({ easy: 5.9, medium: 6.4, hard: 6.8 } as const)[m.difficulty];
    this.agents = []; this.agentIdx = [];
    this.fielders.forEach((f, i) => {
      const p = f.root.position;
      this.agents.push({ x: p.x, z: p.z, speed: i === this.keeperIdx ? sp * 0.85 : sp, reaction: i === this.keeperIdx ? 0.15 : i === inn.bowler ? 0.5 : 0.42, isKeeper: i === this.keeperIdx });
      this.agentIdx.push(i);
    });
  }

  private replan(fromBall: BallState, extraDelay = 0, exclude = -1) {
    const pr = predict(fromBall, 14);
    this.samples = pr.samples; this.planBoundary = pr.boundary;
    this.buildAgents();
    if (extraDelay) this.agents.forEach((a) => (a.reaction += extraDelay));
    if (exclude >= 0) this.agents[exclude].reaction += 0.8;
    let plan = planIntercept(pr.samples, this.agents);
    if (!plan && !pr.boundary) {
      // ball comes to rest: nearest fielder walks to it
      const last = pr.samples[pr.samples.length - 1];
      let best = -1, bt = Infinity;
      this.agents.forEach((a, i) => { const tt = a.reaction + Math.hypot(a.x - last.x, a.z - last.z) / a.speed; if (tt < bt) { bt = tt; best = i; } });
      plan = { fielder: best, t: Math.max(bt, last.t), x: last.x, z: last.z, y: last.y, kind: 'pickup', dive: false, margin: 0, sample: pr.samples.length - 1 };
    }
    this.plan = plan;
    this.targets.clear();
    if (plan) {
      const fi = this.agentIdx[plan.fielder];
      this.chaser = fi;
      const f = this.fielders[fi];
      const p = f.root.position;
      const d = Math.hypot(plan.x - p.x, plan.z - p.z);
      const reach = plan.kind === 'catch' ? (plan.dive ? 1.6 : 0.6) : 0.5;
      const k = d > reach ? (d - reach) / d : 0;
      this.targets.set(f, { x: p.x + (plan.x - p.x) * k, z: p.z + (plan.z - p.z) * k, arriveBy: plan.t, face: { x: plan.x, z: plan.z } });
    } else this.chaser = -1;
    // others drift towards the ball a little; keeper/bowler cover the stumps
    const inn = this.match.inn;
    this.fielders.forEach((f, i) => {
      if (i === this.chaser) return;
      if (i === this.keeperIdx) { this.targets.set(f, { x: 0.35, z: -HALF_PITCH - 0.8, arriveBy: 1.5, face: { x: 0, z: 0 } }); return; }
      if (i === inn.bowler) { this.targets.set(f, { x: -0.35, z: HALF_PITCH + 0.8, arriveBy: 1.8, face: { x: 0, z: -5 } }); return; }
      const end = pr.samples[Math.min(pr.samples.length - 1, 240)];
      const p = f.root.position;
      const dd = Math.hypot(end.x - p.x, end.z - p.z);
      if (dd < 35) { const kk = Math.min(1, 5 / dd); this.targets.set(f, { x: p.x + (end.x - p.x) * kk, z: p.z + (end.z - p.z) * kk, arriveBy: 2.5, face: { x: end.x, z: end.z } }); }
    });
  }

  private startLive(b: BallState, c: ContactResult) {
    this.live = b; this.liveT = 0; this.phase = 'live';
    const power = Math.hypot(b.vx, b.vy, b.vz);
    if (c.kind === 'edge') sfx.edge(); else sfx.batHit(Math.min(1, power / 30));
    this.stadium.pitchRing.visible = false;
    this.replan(b);
    this.rig.hitDir.set(b.vx, 0, b.vz);
    this.hitDistance = 0;
    if (this.shot?.dir !== 'none' || power > 8) this.rig.set('follow');
    this.fielders[this.keeperIdx].play(A.keeperRise, { blend: 0.1 });
    sfx.setTension(0.8);
    if (power > 28 && c.vy > 6) this.stadium.crowdUniforms.uExcite.value = 0.6;
  }

  private endOf(sign: 1 | -1) { return new THREE.Vector3(0, 0.7, sign * HALF_PITCH); }

  private batterZ(which: 0 | 1): number {
    // which 0 = batter A (striker at start), 1 = batter B
    const r = this.run;
    const fromSign = (r.k % 2 === 0 ? -1 : 1) * (which === 0 ? 1 : -1);
    const z0 = fromSign * CREASE_Z, z1 = -z0;
    return z0 + (z1 - z0) * r.prog;
  }
  private groundedAt(which: 0 | 1, sign: 1 | -1) { return sign * this.batterZ(which) >= POPPING - 0.55; }

  private timeToDanger(): number {
    // earliest time the ball can reach either end's stumps
    const now = this.liveT;
    if (this.gathered) return 0;
    if (this.throwInfo) return this.throwInfo.t0 + this.throwInfo.dur - now;
    if (this.holder) {
      const p = this.holder.root.position;
      return 0.5 + Math.min(Math.hypot(p.x, p.z - HALF_PITCH), Math.hypot(p.x, p.z + HALF_PITCH)) / THROW_V + 0.15;
    }
    if (this.plan) {
      if (this.plan.kind === 'catch') return -1;
      const d = Math.min(Math.hypot(this.plan.x, this.plan.z - HALF_PITCH), Math.hypot(this.plan.x, this.plan.z + HALF_PITCH));
      return this.plan.t - now + 0.55 + d / THROW_V + 0.15;
    }
    return 99;
  }

  private aiRunDecision() {
    const r = this.run;
    const avail = this.timeToDanger();
    if (this.planBoundary && (!this.plan || this.plan.t > this.planBoundary.t)) return false;
    if (avail < 0) return false;
    const need = r.active ? (1 - r.prog) * RUN_T + TURN_T + RUN_T : RUN_T;
    return aiShouldRun(avail, need, this.match.difficulty, this.rnd);
  }

  userRun() {
    if (!this.match?.inn.userBatting) return;
    if (this.phase !== 'live' || this.outcome) return;
    const r = this.run;
    if (!r.active) { r.active = true; r.dir = 1; r.prog = Math.max(r.prog, 0); this.startRunAnims(); }
    else if (r.dir === 1) { r.want = true; hud.runIndicator('अगला रन ✓', true); }
  }
  userBack() {
    if (!this.match?.inn.userBatting) return;
    const r = this.run;
    if (r.active && r.dir === 1 && r.prog < 0.5) { r.dir = -1; r.want = false; hud.runIndicator('वापस!', false); }
    else if (r.active) r.want = false;
  }

  private startRunAnims() {
    for (const h of this.batHum) h!.play(A.batRun, { blend: 0.12 });
    hud.runIndicator('दौड़ो!', false);
  }

  private updateRunning(dt: number) {
    const r = this.run;
    const ai = !this.match.inn.userBatting || this.autoplay;
    if (!r.active) {
      if (ai && !r.decided && this.liveT > 0.3 && !this.outcome) {
        r.decided = true;
        if (this.aiRunDecision()) { r.active = true; r.dir = 1; this.startRunAnims(); }
      }
      // allow a late decision if ball is slow to be fielded
      if (ai && r.decided && !r.active && !this.outcome && this.liveT > 1.2 && this.liveT < 1.25 && this.aiRunDecision()) { r.active = true; r.dir = 1; this.startRunAnims(); }
      return;
    }
    if (r.turnT > 0) { r.turnT -= dt; return; }
    r.prog += (r.dir * dt) / RUN_T;
    if (ai && r.dir === 1 && r.prog > 0.75 && !r.want && !r.decided2 && !this.outcome) {
      r.decided2 = true;
      if (!this.gathered && this.aiRunDecision()) r.want = true;
    }
    if (r.dir === -1 && r.prog <= 0) { r.prog = 0; r.active = false; this.stopRunAnims(); }
    if (r.dir === 1 && r.prog >= 1) {
      r.k++; r.prog = 0; r.decided2 = false;
      if (r.want && !this.gathered && !this.outcome) { r.want = false; r.turnT = TURN_T; hud.runIndicator(`${r.k} रन — दौड़ो!`, false); }
      else { r.active = false; r.want = false; this.stopRunAnims(); hud.runIndicator(`${r.k} रन`, true); }
    }
  }
  private stopRunAnims() { for (const h of this.batHum) { h!.play(A.idle, { blend: 0.25 }); } }

  private positionBatters() {
    const r = this.run;
    if (!r.active && r.k === 0 && r.prog === 0) return;
    const [hA, hB] = this.batHum;
    for (const [w, h] of [[0, hA], [1, hB]] as const) {
      const z = this.batterZ(w);
      const fromSign = (r.k % 2 === 0 ? -1 : 1) * (w === 0 ? 1 : -1);
      const goingTo = r.dir === 1 ? -fromSign : fromSign;
      const x = w === 0 ? 0.9 : -0.9;
      h!.setPosition(x, z);
      h!.setHeading(goingTo > 0 ? 0 : Math.PI);
    }
  }

  private moveFielders(dt: number) {
    for (const [f, tg] of this.targets) {
      const p = f.root.position;
      const dx = tg.x - p.x, dz = tg.z - p.z;
      const d = Math.hypot(dx, dz);
      const isChaser = f === this.fielders[this.chaser];
      const timeLeft = Math.max(0.05, tg.arriveBy - this.liveT);
      let sp = isChaser ? Math.min(7.2, Math.max(d / timeLeft, 2.5)) : Math.min(3.5, d / timeLeft + 0.5);
      if (f === this.holder) continue;
      if (d > 0.08) {
        sp = Math.min(sp, d / dt);
        p.x += (dx / d) * sp * dt; p.z += (dz / d) * sp * dt;
        f.setHeading(Math.atan2(dx, dz));
        f.play(sp > 5 ? A.run : sp > 2.2 ? A.jog : A.walk, { blend: 0.15, speed: sp > 5 ? sp / 6.5 : 1 });
      } else {
        if (tg.face) f.faceTowards(tg.face.x, tg.face.z);
        if (f.clip === A.run || f.clip === A.jog || f.clip === A.walk) f.play(A.ready, { blend: 0.2 });
      }
    }
  }

  private updateLive(dt: number) {
    const b = this.live!;
    const steps = Math.max(1, Math.round(dt / DT));
    for (let i = 0; i < steps; i++) {
      if (!this.holder && !this.throwInfo && !this.outcome) {
        const ev = stepBall(b, DT);
        if (ev === 'bounce' && Math.abs(b.vy) > 1) sfx.bounce(Math.min(1, Math.abs(b.vy) / 6));
        this.hitDistance = Math.max(this.hitDistance, Math.hypot(b.x, b.z + 9));
        if (beyondBoundary(b.x, b.z)) { this.boundary(b.bounces > 0 ? 4 : 6); return; }
      }
      this.liveT += DT;
      // fielding events
      if (this.plan && !this.holder && !this.throwInfo && !this.outcome && this.liveT >= this.plan.t) this.interceptEvent();
    }
    this.moveFielders(dt);
    if (this.throwInfo) this.updateThrow();
    this.updateRunning(dt);
    this.positionBatters();
    // ball dead checks
    if (this.gathered && !this.run.active && !this.outcome) this.finishBall({ runs: this.run.k });
    // run indicator for user
    if (this.match.inn.userBatting && this.run.active) {
      const t = this.timeToDanger();
      if (t > 0 && t < 99) hud.runIndicator(this.run.want ? `अगला रन ✓` : `रन ${this.run.k + 1}…`, t > (1 - this.run.prog) * RUN_T + 0.4);
    }
    this.rig.target.copy(this.ballMesh.position);
  }

  private interceptEvent() {
    const plan = this.plan!;
    const fi = this.agentIdx[plan.fielder];
    const f = this.fielders[fi];
    const m = this.match;
    if (plan.kind === 'catch') {
      let p = plan.dive ? 0.42 : 0.55 + 0.4 * Math.min(1, plan.margin / 0.5);
      if (plan.y > 2.2) p *= 0.93;
      if (fi === this.keeperIdx) p = Math.max(p, 0.86);
      const userFielding = !m.inn.userBatting;
      p *= userFielding ? 0.95 : ({ easy: 0.78, medium: 0.9, hard: 0.98 } as const)[m.difficulty];
      f.play(plan.dive ? A.dive : plan.y > 1.4 ? A.catchHigh : A.catchLow, { blend: 0.08 });
      f.faceTowards(this.live!.x - this.live!.vx, this.live!.z - this.live!.vz);
      if (this.rnd() < p) {
        sfx.catchSound();
        this.holder = f;
        this.catchFielderName = m.inn.bowlingTeam.players[fi].hi;
        const edge = this.contact?.kind === 'edge';
        this.wicket(fi === this.keeperIdx || (edge && plan.x * plan.x + (plan.z + 9) ** 2 < 400 && plan.z < -HALF_PITCH) ? 'caughtBehind' : 'caught', 'striker');
      } else {
        // dropped
        sfx.catchSound(); sfx.groan();
        commentary.say('dropped', {}, 2, 0.6);
        const b = this.live!;
        b.vx = b.vx * -0.15 + (this.rnd() - 0.5) * 3; b.vz = b.vz * -0.15 + (this.rnd() - 0.5) * 3; b.vy = 1.5; b.bounces = Math.max(1, b.bounces);
        this.droppedOnce = true;
        this.replan(b, 0.25, plan.fielder);
      }
      return;
    }
    // pickup (with a chance of a fumble on hard-hit balls)
    const bl = this.live!;
    const bsp = Math.hypot(bl.vx, bl.vz);
    const userFielding = !m.inn.userBatting;
    const fumbleP = Math.min(0.32, Math.max(0, (bsp - 13) / 45)) * (userFielding ? 0.8 : ({ easy: 1.4, medium: 1, hard: 0.7 } as const)[m.difficulty]);
    if (fi !== this.keeperIdx && this.rnd() < fumbleP && !this.droppedOnce) {
      this.droppedOnce = true;
      f.play(A.dive, { blend: 0.08 });
      const ang = (this.rnd() - 0.5) * 2.2;
      const c = Math.cos(ang), sn = Math.sin(ang);
      const nvx = (bl.vx * c - bl.vz * sn) * 0.35, nvz = (bl.vx * sn + bl.vz * c) * 0.35;
      bl.vx = nvx; bl.vz = nvz;
      if (this.rnd() < 0.2) commentary.sayText('मिसफ़ील्ड! गेंद हाथ से निकल गई।', 1, 0.3);
      this.replan(bl, 0, plan.fielder);
      return;
    }
    this.holder = f;
    f.play(A.pickup, { blend: 0.08 });
    sfx.keeperGlove();
    this.targets.delete(f);
    const holdT = fi === this.keeperIdx ? 0.2 : 0.45;
    // decide throw
    const id = this.ballId; this.after(holdT, () => { if (id === this.ballId) this.doThrow(f); });
  }


  private doThrow(f: Humanoid) {
    if (this.outcome || this.holder !== f || this.phase !== 'live') return;
    const inn = this.match.inn;
    const p = f.root.position;
    const r = this.run;
    let end: 1 | -1;
    const dS = Math.hypot(p.x, p.z + HALF_PITCH), dN = Math.hypot(p.x, p.z - HALF_PITCH);
    if (r.active) end = dS < dN ? -1 : 1; else end = -1;
    let receiver: Humanoid | null = end === -1 ? this.fielders[this.keeperIdx] : this.fielders[inn.bowler];
    if (receiver === f) { end = (end * -1) as 1 | -1; receiver = end === -1 ? this.fielders[this.keeperIdx] : this.fielders[inn.bowler]; }
    const hand = f.handWorld('r');
    const tgt = this.endOf(end).add(new THREE.Vector3(end === -1 ? 0.3 : -0.3, 0.3, end * 0.8));
    const dist = hand.distanceTo(tgt);
    const isNear = dist < 6;
    const dur = isNear ? 0.35 : dist / THROW_V + 0.12;
    const v0 = tgt.clone().sub(hand).divideScalar(dur); v0.y += 0.5 * 9.81 * dur;
    f.faceTowards(tgt.x, tgt.z);
    f.play(isNear ? A.pickup : A.throw, { blend: 0.06 });
    this.throwInfo = { p0: hand, v0, t0: this.liveT + (isNear ? 0 : 0.12), dur, end, receiver };
    this.holder = null;
    if (receiver) receiver.faceTowards(hand.x, hand.z);
  }

  private updateThrow() {
    const th = this.throwInfo!;
    const t = this.liveT - th.t0;
    if (t < 0) return;
    if (t >= th.dur) {
      this.throwInfo = null;
      this.gathered = true;
      sfx.keeperGlove();
      if (th.receiver) { this.holder = th.receiver; th.receiver.play(A.catchLow, { blend: 0.08 }); }
      const pos = this.ballMesh.position;
      this.live!.x = pos.x; this.live!.y = pos.y; this.live!.z = pos.z;
      // run-out check
      if (this.run.active || this.run.prog > 0) {
        const z0 = this.batterZ(0), z1 = this.batterZ(1);
        const near: 0 | 1 = Math.abs(z0 - th.end * CREASE_Z) < Math.abs(z1 - th.end * CREASE_Z) ? 0 : 1;
        // fielder needs ~0.25s to gather and break the stumps; batter keeps running meanwhile
        const save = this.run;
        const projected = { ...save, prog: Math.min(1, Math.max(0, save.prog + (save.active && save.turnT <= 0 ? save.dir * 0.25 / RUN_T : 0))) };
        this.run = projected;
        const out = !this.groundedAt(near, th.end);
        this.run = save;
        if (out) {
          (th.end === -1 ? this.stumpsS : this.stumpsN).break(th.end, 0.7);
          sfx.stumps();
          this.wicket('runout', near === 0 ? 'striker' : 'nonStriker');
          return;
        }
        if (this.run.active) {
          const otherOut = !this.groundedAt(near === 0 ? 1 : 0, (th.end * -1) as 1 | -1);
          if (otherOut && this.run.prog > 0.75) commentary.say('closeRun', {}, 1, 0.4);
        }
      }
      this.run.want = false;
      return;
    }
    const p = th.p0.clone().addScaledVector(th.v0, t); p.y -= 0.5 * 9.81 * t * t;
    this.ballMesh.position.copy(p);
  }

  // ---------------- outcomes ----------------
  private boundary(n: 4 | 6) {
    this.outcome = { runs: n, boundary: n };
    this.stadium.crowdUniforms.uExcite.value = n === 6 ? 1 : 0.75;
    sfx.cheer(n === 6 ? 1 : 0.8, 4);
    hud.banner(n === 6 ? 'छक्का!' : 'चौका!', n === 6 ? 'six' : 'four');
    const striker = this.match.inn.battingTeam.players[this.match.inn.striker].hi;
    if (n === 6 && this.hitDistance > 85) commentary.say('bigSix', { dist: Math.round(this.hitDistance) }, 2, 1);
    else commentary.say(n === 6 ? 'six' : 'four', { bat: striker }, 2, 1);
    this.umpires[0].play(n === 6 ? A.umpSix : A.umpFour, { blend: 0.1 });
    this.run.active = false;
    this.toDead(true);
  }

  private wicket(kind: WicketKind, who: 'striker' | 'nonStriker') {
    if (this.outcome) return;
    this.outcome = { runs: kind === 'runout' ? this.run.k : 0, wicket: kind, outBatsman: who };
    this.run.active = false;
    const m = this.match;
    const userBat = m.inn.userBatting;
    hud.banner('आउट!', 'out', 2200);
    if (userBat) sfx.cheer(0.6, 2.5); else sfx.cheer(0.9, 3.5);
    this.stadium.crowdUniforms.uExcite.value = userBat ? 0.3 : 0.9;
    const vars = { fielder: this.catchFielderName, bowler: m.inn.bowlingTeam.players[m.inn.bowler].hi };
    commentary.say(kind, vars, 3, 1);
    this.umpires[0].play(A.umpOut, { blend: 0.1 });
    // celebrations
    this.fielders.forEach((f, i) => { if (f !== this.holder && this.rnd() < 0.6 && i !== this.chaser) { f.play(A.celebrate, { blend: 0.2, time: this.rnd() }); this.targets.delete(f); } });
    const outH = who === 'striker' ? this.batHum[0]! : this.batHum[1]!;
    outH.play(A.dejected, { blend: 0.3 });
    this.toDead(true);
  }

  private finishBall(o: BallOutcome) {
    if (this.outcome) return;
    this.outcome = o;
    const n = o.runs;
    if (o.wide) commentary.say('wide', {}, 1);
    else if (n === 0) {
      if (this.contact?.kind === 'hit' && this.shot?.dir === 'none') commentary.say('defend', {}, 1);
      else if (this.contact?.kind === 'edge') commentary.say('edgeSafe', {}, 1, 0.3);
      else if (!this.contact || this.contact.kind === 'miss') {
        if (Math.abs(this.plane.x) < 0.5 && this.shot) commentary.say('beaten', {}, 1, 0.5);
        else if (!this.shot && !this.aiShotPlan?.dir) commentary.say('leave', {}, 0);
        else commentary.say('dot', {}, 0);
      } else commentary.say('dot', {}, 0);
    } else commentary.say(n === 1 ? 'single' : n === 2 ? 'two' : 'three', {}, 1, n > 1 ? 0.3 : 0);
    this.toDead(false);
  }

  private toDead(highlight: boolean) {
    this.phase = 'dead'; this.deadT = 0;
    hud.runIndicator(null);
    const o = this.outcome!;
    const m = this.match, inn = m.inn;
    const prevStriker = inn.striker;
    const prevRuns = inn.bat[prevStriker].runs;
    const res = m.apply(o);
    if (import.meta.env.DEV) console.info('BALL', JSON.stringify({ ...o, len: this.len, kind: this.kind, contact: this.contact?.kind, q: this.contact?.quality?.toFixed(2), score: `${inn.runs}/${inn.wkts}`, ov: m.overStr(), dist: Math.round(this.hitDistance), px: +this.plane.x.toFixed(2), py: +this.plane.y.toFixed(2), shot: this.shot ? this.shot.dir + (this.shot.loft ? 'L' : '') : '-' }));
    this.overRuns += o.wide ? 1 + o.runs : o.runs;
    const nowRuns = inn.bat[prevStriker].runs;
    hud.update(m);
    this.stadium.drawScreen([`${inn.battingTeam.short} ${inn.runs}/${inn.wkts}`, o.boundary === 6 ? 'छक्का!' : o.boundary === 4 ? 'चौका!' : o.wicket ? 'आउट!' : `${m.overStr()} ओवर`], inn.target !== undefined ? `${Math.max(0, inn.target - inn.runs)} रन चाहिए, ${m.maxBalls - inn.balls} गेंद` : `रन रेट ${m.runRate().toFixed(2)}`, o.wicket ? '#ff4d4d' : '#ffb703');
    if (!o.wicket && prevRuns < 50 && nowRuns >= 50) this.after(2.6, () => commentary.say(nowRuns >= 100 ? 'hundred' : 'fifty', { bat: inn.battingTeam.players[prevStriker].hi }, 2, 0.8));
    const doReplay = highlight && this.rec.length > 30;
    const wait = highlight ? 2.6 : 1.6;
    this.afterDead = () => {
      const go = () => this.nextAfterBall(res);
      if (doReplay) this.startReplay(go); else go();
    };
    this.deadT = -wait;
    if (highlight) {
      if (o.wicket) {
        const h = o.outBatsman === 'nonStriker' ? this.batHum[1]! : this.batHum[0]!;
        this.rig.celebrateCenter.copy(h.root.position);
        this.after(0.9, () => { if (this.phase === 'dead') this.rig.set('celebrate'); });
      }
    }
  }

  private nextAfterBall(res: { overEnd: boolean; inningsEnd: boolean; newBatsman: boolean }) {
    const m = this.match, inn = m.inn;
    this.stadium.crowdUniforms.uExcite.value = 0;
    if (res.inningsEnd) {
      hud.bowlPanel(null);
      this.phase = 'waiting';
      if (m.current === 0) {
        commentary.say('inningsEnd', { team: inn.battingTeam.hi, runs: inn.runs, target: inn.runs + 1 }, 3, 0.3);
        this.after(2.5, () => this.onInningsEnd());
      } else {
        const r = m.result();
        if (r.winner) commentary.say('win', { winner: r.winner.hi, margin: r.textHi.replace(r.winner.hi + ' ने ', '') }, 3, 1);
        else commentary.say('tie', {}, 3, 1);
        sfx.cheer(1, 6);
        this.stadium.crowdUniforms.uExcite.value = 1;
        this.after(3.5, () => this.onMatchEnd());
      }
      return;
    }
    if (res.newBatsman) {
      const idx = inn.striker === inn.nextBat - 1 ? inn.striker : inn.nonStriker;
      this.after(0.3, () => commentary.say('newBatsman', { bat: inn.battingTeam.players[idx].hi }, 1));
    }
    if (res.overEnd) {
      const score = `${inn.runs} रन पर ${inn.wkts} विकेट`;
      if (this.overRuns === 0) commentary.say('maiden', {}, 2, 0.5);
      else commentary.say('overEnd', { runs: this.overRuns, score }, 1);
      if (inn.target !== undefined) {
        const need = inn.target - inn.runs, balls = m.maxBalls - inn.balls;
        this.after(3.8, () => commentary.say('chaseUpdate', { need, balls }, 1));
      }
      hud.banner(`ओवर ${Math.floor(inn.balls / 6)} समाप्त`, 'info', 1500);
      this.phase = 'waiting';
      this.after(1.7, () => this.startOver());
    } else this.startBall();
  }

  // ---------------- replay ----------------
  private record() {
    const hs = this.allHumans();
    const buf = new Float32Array(hs.length * Humanoid.SNAP + 3);
    let o = 0;
    for (const h of hs) { h.writeSnap(buf, o); o += Humanoid.SNAP; }
    const bp = this.ballMesh.position; buf[o] = bp.x; buf[o + 1] = bp.y; buf[o + 2] = bp.z;
    this.rec.push(buf);
    if (this.rec.length > 900) this.rec.shift();
  }
  private allHumans(): Humanoid[] { return [...this.fielders, ...(this.batHum.filter(Boolean) as Humanoid[]), ...this.umpires]; }

  private startReplay(done: () => void) {
    this.phase = 'replay'; this.replayIdx = 0; this.replayAcc = 0; this.replayActive = true;
    this.afterDead = done;
    // trim to start ~0.6s before release
    hud.replayTag(true);
    this.rig.set('replay', true);
    this.stumpsS.reset(); this.stumpsN.reset();
    this.replayStumpsBroken = false;
  }
  private replayStumpsBroken = false;
  skipReplay() { if (this.phase === 'replay') this.endReplay(); }
  private endReplay() {
    this.replayActive = false;
    hud.replayTag(false);
    const done = this.afterDead; this.afterDead = null;
    this.phase = 'waiting';
    done?.();
  }
  private updateReplay(dt: number) {
    this.replayAcc += dt * 60 * 0.55;
    while (this.replayAcc >= 1) { this.replayAcc -= 1; this.replayIdx++; }
    if (this.replayIdx >= this.rec.length) { this.endReplay(); return; }
    const buf = this.rec[this.replayIdx];
    const hs = this.allHumans();
    let o = 0;
    for (const h of hs) { h.readSnap(buf, o); o += Humanoid.SNAP; }
    this.ballMesh.position.set(buf[o], buf[o + 1], buf[o + 2]);
    this.rig.target.copy(this.ballMesh.position);
    if (!this.replayStumpsBroken && this.outcome?.wicket && (this.outcome.wicket === 'bowled') && buf[o + 2] < -HALF_PITCH + 0.05) { this.stumpsS.break(-1, 1, buf[o]); this.replayStumpsBroken = true; }
  }

  // ---------------- per frame ----------------
  update(dt: number) {
    if (this.paused || !this.match) return;
    this.ballMesh.visible = true;
    dt *= this.timeMul;
    this.clock += dt;
    this.runTimers();
    if (!this.match) return;
    const inn = this.match.inn;
    let simDt = dt;
    if (this.phase === 'flight' && inn.userBatting) simDt = dt * ({ easy: 0.6, medium: 0.74, hard: 0.86 } as const)[this.match.difficulty];
    this.t += dt;
    switch (this.phase) {
      case 'prep': this.updatePrep(dt); break;
      case 'runup': this.updateRunup(dt); break;
      case 'flight': this.updateFlight(simDt); break;
      case 'live': this.updateLive(dt); break;
      case 'dead':
        this.deadT += dt;
        if (this.live && !this.holder && !this.throwInfo && this.outcome?.boundary) { stepBall(this.live, dt); }
        this.moveFieldersDead(dt);
        if (this.deadT >= 0 && this.afterDead) { const f = this.afterDead; this.afterDead = null; f(); }
        break;
      case 'replay': this.updateReplay(dt); break;
    }
    const replay = this.phase === 'replay';
    if (!replay) {
      for (const h of this.allHumans()) h.update(simDt);
      // ball follows holder
      if (this.holder) {
        const hw = this.holder.handWorld('r');
        this.ballMesh.position.copy(hw);
      } else if (this.phase === 'live' && this.live && !this.throwInfo) {
        this.ballMesh.position.set(this.live.x, this.live.y, this.live.z);
      } else if (this.phase === 'dead' && this.live && !this.throwInfo && !this.holder) {
        this.ballMesh.position.set(this.live.x, this.live.y, this.live.z);
      }
      if (this.phase === 'flight' || this.phase === 'live' || (this.phase === 'dead' && this.deadT < -0.8)) this.record();
    }
    this.ballMesh.rotation.x += dt * 20;
    this.updateTrail();
    const bp = this.ballMesh.position;
    this.stadium.ballShadow.position.set(bp.x, 0.012, bp.z);
    this.stadium.ballShadow.visible = bp.y > 0.05;
    this.stumpsS.update(dt); this.stumpsN.update(dt);
    const exc = this.stadium.crowdUniforms.uExcite;
    if (this.phase !== 'dead' && this.phase !== 'replay') exc.value = Math.max(0, exc.value - dt * 0.3);
  }

  private updateTrail() {
    const moving = (this.phase === 'flight' || this.phase === 'live' || this.phase === 'replay' || this.phase === 'dead') && !this.holder;
    if (!moving) { this.trailPts.length = 0; this.trail.visible = false; return; }
    const p = this.ballMesh.position;
    const last = this.trailPts[this.trailPts.length - 1];
    if (!last || last.distanceToSquared(p) > 0.0004) this.trailPts.push(p.clone());
    while (this.trailPts.length > TRAIL_N) this.trailPts.shift();
    const arr = (this.trail.geometry.getAttribute('position') as THREE.BufferAttribute);
    const n = this.trailPts.length;
    for (let i = 0; i < TRAIL_N; i++) { const q = this.trailPts[Math.max(0, i - (TRAIL_N - n))] ?? p; arr.setXYZ(i, q.x, q.y, q.z); }
    arr.needsUpdate = true;
    this.trail.visible = n > 2;
  }

  private moveFieldersDead(dt: number) {
    for (const [f, tg] of this.targets) {
      if (f === this.holder) continue;
      const p = f.root.position; const dx = tg.x - p.x, dz = tg.z - p.z; const d = Math.hypot(dx, dz);
      if (d > 0.1 && (f.clip === A.run || f.clip === A.jog || f.clip === A.walk || f.clip === A.ready)) {
        const sp = Math.min(3, d / dt); p.x += (dx / d) * sp * dt; p.z += (dz / d) * sp * dt; f.setHeading(Math.atan2(dx, dz)); f.play(A.jog, { blend: 0.2 });
      } else if (f.clip === A.jog || f.clip === A.run) f.play(A.ready, { blend: 0.3 });
    }
  }

  private updatePrep(dt: number) {
    const inn = this.match.inn;
    if (inn.userBatting || this.autoplay) {
      if (this.t > 1.3) this.beginRunup();
    } else {
      const ax = input.axis();
      this.markerX = THREE.MathUtils.clamp(this.markerX + ax.x * dt * 0.9, -1.3, 1.3);
      this.markerZ = THREE.MathUtils.clamp(this.markerZ - ax.y * dt * 2.5, -HALF_PITCH + 0.3, 4);
      this.stadium.marker.position.set(this.markerX, 0.02, this.markerZ);
      this.stadium.marker.scale.setScalar(1 + Math.sin(this.t * 6) * 0.08);
    }
    // ball in bowler's hand
    this.holder = this.fielders[inn.bowler];
  }

  private updateRunup(dt: number) {
    const inn = this.match.inn;
    const b = this.fielders[inn.bowler];
    const runV = b.userData.runV as number;
    const p = b.root.position;
    if (!this.deliverStarted) {
      p.z -= runV * dt;
      if (p.z <= this.gatherZ) { this.deliverStarted = true; this.t = 0; b.play(isSpin(this.bowlerType) ? A.deliverSpin : A.deliverFast, { blend: 0.08 }); }
    } else {
      // decelerate through the delivery stride
      const k = Math.max(0, 1 - this.t / 1.1);
      p.z -= runV * 0.75 * k * dt;
      if (!this.releaseDone && this.t >= RELEASE_T) this.release();
    }
    // fielders walk in
    this.fielders.forEach((f, i) => {
      if (i === inn.bowler || i === this.keeperIdx || !f.userData?.home) return;
      const h = f.userData.home; const fp = f.root.position; const dx = h.x - fp.x, dz = h.z - fp.z; const d = Math.hypot(dx, dz);
      if (d > 0.05) { const sp = Math.min(1.3, d / dt); fp.x += (dx / d) * sp * dt; fp.z += (dz / d) * sp * dt; }
    });
    if (this.meterOn) {
      this.meterT += dt;
      const pos = this.meterLocked ?? 0.5 + 0.5 * Math.sin(this.meterT * 4.4 - Math.PI / 2);
      hud.meter(true, pos);
    }
    this.holder = this.releaseDone ? null : b;
  }

  private updateFlight(dt: number) {
    const inn = this.match.inn;
    this.flightT += dt;
    // continue bowler follow-through
    const b = this.fielders[inn.bowler];
    b.root.position.z -= (b.userData.runV as number) * 0.5 * Math.max(0, 1 - this.t / 1.2) * dt;
    this.t += 0; // phase clock already advanced
    // non-striker backs up
    const ns = this.batHum[1]!; ns.root.position.z = Math.max(8.4, ns.root.position.z - dt * 1.2);
    // AI shot
    if (this.aiShotPlan && !this.shot) {
      const pl = this.aiShotPlan;
      if (pl.dir === null) {
        if (this.flightT >= this.tPlane - 0.3) { this.batHum[0]!.play(A.leave, { blend: 0.1 }); this.aiShotPlan = { ...pl, dir: null, ts: Infinity }; }
      } else if (this.flightT >= pl.ts) this.playShot(pl.dir, pl.loft);
    }
    if (this.shot && !this.evaluated && this.flightT >= this.shot.ts + LEAD) this.evaluateShot();
    if (this.phase !== 'flight') return;
    // ball along delivery trajectory
    const st = this.trajAt(this.flightT);
    if (st.b > 0 && !this.firstBounceSounded) { this.firstBounceSounded = true; sfx.bounce(0.8); }
    this.ballMesh.position.set(st.x, st.y, st.z);
    this.rig.target.copy(this.ballMesh.position);
    // passed the batter without contact
    if (!this.padHit && this.flightT > this.tPlane + 0.012 && (!this.shot || this.evaluated) && !(this.contact && this.contact.kind !== 'miss')) {
      const frontFoot = this.contact?.frontFoot ?? false;
      const px = this.plane.x, py = this.plane.y;
      const padLo = frontFoot ? -0.15 : 0.18, padHi = frontFoot ? 0.5 : 0.6;
      if (px > padLo && px < padHi && py < 0.85) {
        this.padHit = true; sfx.pad();
        const hits = this.trajHitsStumps();
        const outsideLeg = (this.firstBounce?.x ?? 0) > STUMP_HALF_W + 0.05 && (this.firstBounce?.z ?? 0) > CONTACT_Z;
        const inLine = Math.abs(px) < STUMP_HALF_W + 0.05 || (!this.shot && px < 0);
        if (hits && !outsideLeg && inLine) {
          commentary.sayText('ज़ोरदार अपील!', 2, 0.8); sfx.appeal();
          const s = cloneBall(makeBall()); s.x = st.x; s.y = st.y; s.z = st.z; s.vx = (this.rnd() - 0.5) * 2; s.vy = 1; s.vz = 2.5; s.bounces = 1;
          this.live = s;
          const id = this.ballId; this.after(0.7, () => { if (id === this.ballId) this.wicket('lbw', 'striker'); });
          this.phase = 'live'; this.liveT = 0; this.plan = null;
          return;
        }
        // deflect off pad: live ball (leg byes not scored)
        const s = makeBall(); s.x = st.x; s.y = st.y; s.z = st.z; s.vx = (this.rnd() - 0.3) * 4; s.vy = 1; s.vz = 1.5 + this.rnd() * 2; s.bounces = 1;
        this.contact = { kind: 'miss', vx: 0, vy: 0, vz: 0, quality: 0, frontFoot };
        this.live = s; this.phase = 'live'; this.liveT = 0;
        this.replan(s);
        this.run.decided = true; // no leg byes in this game
        const id = this.ballId; this.after(2.5, () => { if (id === this.ballId && !this.outcome && this.phase === 'live') { this.gathered = true; } });
        return;
      }
    }
    // stumps
    if (!this.passedStumps && st.z <= -HALF_PITCH) {
      this.passedStumps = true;
      if (!(this.contact && this.contact.kind !== 'miss') && Math.abs(st.x) < STUMP_HALF_W + BALL_R && st.y < 0.711 + BALL_R) {
        this.stumpsS.break(-1, 1, st.x); sfx.stumps();
        this.live = makeBall(); Object.assign(this.live, { x: st.x, y: st.y, z: st.z, vx: st.vx * 0.2, vy: 1, vz: st.vz * 0.15, bounces: 1 });
        this.phase = 'live'; this.liveT = 0; this.plan = null;
        this.wicket('bowled', 'striker');
        return;
      }
    }
    // keeper takes it
    const kp = this.fielders[this.keeperIdx].root.position;
    if (!this.keeperTook && (st.z <= kp.z + 0.6 || this.flightT >= this.traj.length * DT - DT)) {
      this.keeperTook = true;
      sfx.keeperGlove();
      this.holder = this.fielders[this.keeperIdx];
      this.fielders[this.keeperIdx].play(A.keeperRise, { blend: 0.1 });
      const wide = (this.plane.x < -1.05 || this.plane.x > 0.85 || this.plane.y > 2.15) && !(this.contact && this.contact.kind !== 'miss');
      if (wide) { this.umpires[0].play(A.umpWide, { blend: 0.1 }); hud.banner('वाइड', 'info', 1000); }
      this.finishBall({ runs: 0, wide });
    }
  }
  private firstBounceSounded = false;

  // ---------------- input ----------------
  private bindInput() {
    input.on('shot', () => {
      if (!this.match || this.paused) return;
      if (this.match.inn.userBatting) this.playShot(input.shotDir(), input.loftHeld);
      else this.bowlAction();
    });
    input.on('loft', () => {
      if (!this.match || this.paused) return;
      if (this.match.inn.userBatting) this.playShot(input.shotDir(), true);
      else this.bowlAction();
    });
    input.on('run', () => this.userRun());
    input.on('back', () => this.userBack());
    input.on('skip', () => this.skipReplay());
    for (let i = 1; i <= 6; i++) input.on('digit' + i, () => {
      if (!this.match || this.match.inn.userBatting) return;
      const d = deliveriesFor(this.bowlerType)[i - 1]; if (d) this.selectDelivery(d.kind);
    });
    const ray = new THREE.Raycaster(); const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); const hit = new THREE.Vector3();
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.match || this.phase !== 'prep' || this.match.inn.userBatting || e.pointerType === 'touch') return;
      const r = this.canvas.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.rig.camera);
      if (ray.ray.intersectPlane(plane, hit) && Math.abs(hit.x) < 1.4 && hit.z > -HALF_PITCH && hit.z < 4.5) { this.markerX = hit.x; this.markerZ = hit.z; }
    });
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.match || this.paused) return;
      if (this.phase === 'replay') { this.skipReplay(); return; }
      if (this.match.inn.userBatting) return;
      if (e.pointerType === 'touch' && this.phase === 'prep') {
        const r = this.canvas.getBoundingClientRect();
        ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.rig.camera);
        if (ray.ray.intersectPlane(plane, hit) && Math.abs(hit.x) < 1.4 && hit.z > -HALF_PITCH && hit.z < 4.5) { this.markerX = hit.x; this.markerZ = hit.z; return; }
      }
      this.bowlAction();
    });
  }

  quit() {
    this.phase = 'idle';
    this.timers = [];
    commentary.stop();
    hud.show(false);
    hud.bowlPanel(null);
    this.stadium.marker.visible = false; this.stadium.pitchRing.visible = false;
    this.match = undefined as any;
  }

  /** Static scene for the menu backdrop. */
  showcase(a: Team, b: Team) {
    this.match = new Match(a, b, 2, 'medium', a);
    this.match.startInnings(a, b);
    this.buildTeams();
    this.bowlerType = 'fast';
    this.match.setBowler(8);
    this.startBall();
    this.firstBounceSounded = false;
    this.phase = 'idle';
    this.stadium.marker.visible = false;
    hud.bowlPanel(null);
    this.rig.set('menu', true);
    const keep = this.match;
    this.match = undefined as any;
    return keep;
  }
  /** animate showcase humans while in menus */
  animateIdle(dt: number) { this.ballMesh.visible = false; this.trail.visible = false; for (const h of this.allHumans()) h.update(dt); this.stumpsS.update(dt); }
}

