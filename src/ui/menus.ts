import { TEAMS, type Team, BOWL_TYPE_HI } from '../game/teams';
import type { Difficulty, Match, Innings } from '../game/match';

const screen = () => document.getElementById('screen')!;
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
export function clearScreen() { screen().innerHTML = ''; }

function el(html: string): HTMLElement {
  const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild as HTMLElement;
}

export interface Setup { user: Team; opp: Team; overs: number; diff: Difficulty; }

const CONTROLS = `
  <div class="controls-help">
    <div><b>बल्लेबाज़ी</b></div><div></div>
    <div><kbd>←↑→↓</kbd>/<kbd>WASD</kbd> शॉट की दिशा</div><div><kbd>Space</kbd> ज़मीनी शॉट</div>
    <div><kbd>Shift</kbd>+<kbd>Space</kbd> या <kbd>K</kbd> हवाई शॉट</div><div><kbd>R</kbd> रन / अगला रन, <kbd>X</kbd> वापस</div>
    <div><b>गेंदबाज़ी</b></div><div></div>
    <div><kbd>1-6</kbd> गेंद का प्रकार</div><div>माउस/<kbd>←↑→↓</kbd> पिच पर निशाना</div>
    <div><kbd>Space</kbd> रन-अप शुरू, फिर सही समय पर <kbd>Space</kbd></div><div><kbd>Tab</kbd> रीप्ले छोड़ें, <kbd>Esc</kbd> रोकें</div>
  </div>`;

export function mainMenu(onStart: (s: Setup) => void, voiceNote: string) {
  let user = TEAMS[0], opp = TEAMS[1], overs = 2, diff: Difficulty = 'medium';
  const render = () => {
    const teamGrid = (sel: Team, other: Team, role: string) => TEAMS.map((t) =>
      `<div class="team-btn clickable ${t === sel ? 'sel' : ''} ${t === other ? 'dis' : ''}" data-role="${role}" data-id="${t.id}" style="--c:linear-gradient(135deg, ${hex(t.shirt)}, ${hex(t.trousers)})">${t.hi}<small>${t.name.toUpperCase()}</small></div>`).join('');
    const p = el(`<div class="panel">
      <h1>क्रिकेट 3D</h1>
      <div class="sub">हिंदी कमेंट्री के साथ असली स्टेडियम का अनुभव</div>
      <h2>आपकी टीम</h2><div class="teams">${teamGrid(user, opp, 'u')}</div>
      <h2>विरोधी टीम</h2><div class="teams">${teamGrid(opp, user, 'o')}</div>
      <h2>ओवर</h2><div class="opts">${[1, 2, 5, 10, 20].map((o) => `<button class="opt ${o === overs ? 'sel' : ''}" data-ov="${o}">${o} ओवर</button>`).join('')}</div>
      <h2>कठिनाई</h2><div class="opts">${([['easy', 'आसान'], ['medium', 'मध्यम'], ['hard', 'कठिन']] as const).map(([d, l]) => `<button class="opt ${d === diff ? 'sel' : ''}" data-d="${d}">${l}</button>`).join('')}</div>
      <button class="go" id="start">मैच शुरू करें ▶</button>
      <h2>नियंत्रण</h2>${CONTROLS}
      <div class="note">${voiceNote}<br/>सभी खिलाड़ियों के नाम काल्पनिक हैं।</div>
    </div>`);
    p.querySelectorAll<HTMLElement>('.team-btn').forEach((b) => b.onclick = () => {
      const t = TEAMS.find((x) => x.id === b.dataset.id)!;
      if (b.dataset.role === 'u') user = t; else opp = t; render();
    });
    p.querySelectorAll<HTMLElement>('[data-ov]').forEach((b) => b.onclick = () => { overs = +b.dataset.ov!; render(); });
    p.querySelectorAll<HTMLElement>('[data-d]').forEach((b) => b.onclick = () => { diff = b.dataset.d as Difficulty; render(); });
    p.querySelector<HTMLElement>('#start')!.onclick = () => onStart({ user, opp, overs, diff });
    screen().innerHTML = ''; screen().appendChild(p);
  };
  render();
}

export function tossScreen(user: Team, opp: Team, onDone: (userBatsFirst: boolean, userWonToss: boolean) => void) {
  const p = el(`<div class="panel" style="text-align:center">
    <h1>टॉस</h1><div class="sub">${user.hi} बनाम ${opp.hi}</div>
    <h2>आपकी कॉल?</h2>
    <div class="opts" style="justify-content:center"><button class="opt" data-c="h">चित (Heads)</button><button class="opt" data-c="t">पट (Tails)</button></div>
    <div id="toss-res" style="margin-top:18px;font-size:22px"></div><div id="toss-act"></div></div>`);
  screen().innerHTML = ''; screen().appendChild(p);
  p.querySelectorAll<HTMLElement>('[data-c]').forEach((b) => b.onclick = () => {
    const coin = Math.random() < 0.5 ? 'h' : 't';
    const won = coin === b.dataset.c;
    p.querySelectorAll<HTMLElement>('[data-c]').forEach((x) => (x.style.pointerEvents = 'none'));
    const res = p.querySelector('#toss-res')!;
    res.innerHTML = `सिक्का: <b>${coin === 'h' ? 'चित' : 'पट'}</b> — ${won ? `<span style="color:#7CFC9A">आप टॉस जीत गए!</span>` : `<span style="color:#ff8080">${opp.hi} ने टॉस जीता</span>`}`;
    const act = p.querySelector('#toss-act')!;
    if (won) {
      act.innerHTML = `<div class="opts" style="justify-content:center;margin-top:14px"><button class="go" data-b="1">पहले बल्लेबाज़ी</button><button class="go" data-b="0">पहले गेंदबाज़ी</button></div>`;
      act.querySelectorAll<HTMLElement>('[data-b]').forEach((x) => x.onclick = () => onDone(x.dataset.b === '1', true));
    } else {
      const aiBats = Math.random() < 0.55;
      act.innerHTML = `<div style="margin-top:10px">${opp.hi} ने पहले ${aiBats ? 'बल्लेबाज़ी' : 'गेंदबाज़ी'} चुनी।</div><button class="go">आगे बढ़ें ▶</button>`;
      act.querySelector<HTMLElement>('.go')!.onclick = () => onDone(!aiBats, false);
    }
  });
}

function scorecard(m: Match, inn: Innings): string {
  const t = inn.battingTeam;
  const howHi: Record<string, string> = { bowled: 'बोल्ड', lbw: 'एलबीडब्ल्यू', caught: 'कैच', caughtBehind: 'कैच (कीपर)', runout: 'रन आउट' };
  const bats = inn.bat.map((c, i) => ({ c, i })).filter(({ c, i }) => c.balls > 0 || c.out || i === inn.striker || i === inn.nonStriker);
  const bowls = inn.bowl.map((c, i) => ({ c, i })).filter(({ c }) => c.balls > 0);
  return `<h2>${t.hi} — ${inn.runs}/${inn.wkts} (${m.overStr(inn.balls)} ओवर)</h2>
    <table class="card"><tr><th>बल्लेबाज़</th><th></th><th>रन</th><th>गेंद</th><th>4s</th><th>6s</th></tr>
    ${bats.map(({ c, i }) => `<tr><td>${t.players[i].hi}</td><td style="color:#9fb3d1">${c.out ? howHi[c.how!] : 'नॉट आउट'}</td><td><b>${c.runs}</b></td><td>${c.balls}</td><td>${c.fours}</td><td>${c.sixes}</td></tr>`).join('')}
    <tr><td>अतिरिक्त</td><td></td><td>${inn.extras}</td><td></td><td></td><td></td></tr></table>
    <table class="card" style="margin-top:10px"><tr><th>गेंदबाज़</th><th>ओवर</th><th>रन</th><th>विकेट</th></tr>
    ${bowls.map(({ c, i }) => `<tr><td>${inn.bowlingTeam.players[i].hi}</td><td>${Math.floor(c.balls / 6)}.${c.balls % 6}</td><td>${c.runs}</td><td><b>${c.wkts}</b></td></tr>`).join('')}</table>`;
}

export function inningsBreak(m: Match, onNext: () => void) {
  const inn = m.innings[0];
  const p = el(`<div class="panel"><h1>पारी समाप्त</h1>
    <div class="big-res">लक्ष्य: ${inn.runs + 1}</div>${scorecard(m, inn)}
    <button class="go">दूसरी पारी शुरू करें ▶</button></div>`);
  p.querySelector<HTMLElement>('.go')!.onclick = onNext;
  screen().innerHTML = ''; screen().appendChild(p);
}

export function resultScreen(m: Match, onAgain: () => void, onMenu: () => void) {
  const r = m.result();
  const userWon = r.winner === m.userTeam;
  const p = el(`<div class="panel"><h1>${r.winner === null ? 'टाई!' : userWon ? 'आप जीत गए! 🏆' : 'आप हार गए'}</h1>
    <div class="big-res">${r.textHi}</div>
    ${scorecard(m, m.innings[0])}${scorecard(m, m.innings[1])}
    <button class="go" id="again">फिर से खेलें</button><button class="go secondary" id="menu">मुख्य मेनू</button></div>`);
  p.querySelector<HTMLElement>('#again')!.onclick = onAgain;
  p.querySelector<HTMLElement>('#menu')!.onclick = onMenu;
  screen().innerHTML = ''; screen().appendChild(p);
}

export function pauseScreen(opts: { voice: boolean; commentary: boolean; sound: boolean }, cb: { resume: () => void; quit: () => void; toggle: (k: 'voice' | 'commentary' | 'sound') => void }) {
  const p = el(`<div class="panel" style="min-width:420px"><h1>रुका हुआ</h1>
    <div class="opts" style="flex-direction:column;margin-top:16px">
      <button class="opt" data-k="voice">हिंदी आवाज़: ${opts.voice ? 'चालू' : 'बंद'}</button>
      <button class="opt" data-k="commentary">कमेंट्री कैप्शन: ${opts.commentary ? 'चालू' : 'बंद'}</button>
      <button class="opt" data-k="sound">स्टेडियम ध्वनि: ${opts.sound ? 'चालू' : 'बंद'}</button>
    </div>
    <h2>नियंत्रण</h2>${CONTROLS}
    <button class="go" id="resume">जारी रखें</button><button class="go secondary" id="quit">मैच छोड़ें</button></div>`);
  p.querySelectorAll<HTMLElement>('[data-k]').forEach((b) => b.onclick = () => cb.toggle(b.dataset.k as any));
  p.querySelector<HTMLElement>('#resume')!.onclick = cb.resume;
  p.querySelector<HTMLElement>('#quit')!.onclick = cb.quit;
  screen().innerHTML = ''; screen().appendChild(p);
}

export function bowlerSelect(m: Match, onPick: (i: number) => void) {
  const inn = m.inn;
  const list = m.availableBowlers();
  const p = el(`<div class="panel"><h1 style="font-size:36px">गेंदबाज़ चुनें</h1>
    <div class="sub">ओवर ${Math.floor(inn.balls / 6) + 1} / ${m.overs} — हर गेंदबाज़ अधिकतम ${m.maxOversPerBowler} ओवर</div>
    <div class="bowler-list">${list.map((i) => {
      const p = inn.bowlingTeam.players[i], c = inn.bowl[i];
      return `<button data-i="${i}">${p.hi}<small>${BOWL_TYPE_HI[p.bowl!]} · ${Math.floor(c.balls / 6)}.${c.balls % 6} ओ · ${c.wkts}-${c.runs}</small></button>`;
    }).join('')}</div></div>`);
  p.querySelectorAll<HTMLElement>('[data-i]').forEach((b) => b.onclick = () => onPick(+b.dataset.i!));
  screen().innerHTML = ''; screen().appendChild(p);
}
