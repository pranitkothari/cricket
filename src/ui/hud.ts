import type { Match } from '../game/match';
import { BOWL_TYPE_HI } from '../game/teams';

const $ = (id: string) => document.getElementById(id)!;
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export class Hud {
  private capTimer = 0; private banTimer = 0;
  show(on: boolean) { $('hud').classList.toggle('hidden', !on); }

  update(m: Match) {
    const inn = m.inn;
    const t = inn.battingTeam;
    const rr = m.runRate().toFixed(2);
    let extra = `<span>रन रेट ${rr}</span>`;
    if (inn.target !== undefined) {
      const need = Math.max(0, inn.target - inn.runs), left = m.maxBalls - inn.balls;
      extra = `<span>लक्ष्य ${inn.target}</span><span>${need} रन / ${left} गेंद</span>`;
    }
    $('score-box').innerHTML = `<div class="team" style="--tc:${hex(t.shirt)}">${t.short}</div>
      <div class="runs">${inn.runs}/${inn.wkts}<span class="ov">${m.overStr()} (${m.overs})</span></div><div class="extra">${extra}</div>`;
    const row = (i: number, on: boolean) => {
      const c = inn.bat[i]; const p = t.players[i];
      return `<div class="row ${on ? 'on' : ''}"><span>${on ? '🏏 ' : ''}${p.hi}</span><span>${c.runs} (${c.balls})</span></div>`;
    };
    let bowlerHtml = '';
    if (inn.bowler >= 0) {
      const b = inn.bowlingTeam.players[inn.bowler], bc = inn.bowl[inn.bowler];
      bowlerHtml = `<div class="row bowler"><span>⚾ ${b.hi} <small>(${BOWL_TYPE_HI[b.bowl!]})</small></span><span>${bc.wkts}-${bc.runs} (${Math.floor(bc.balls / 6)}.${bc.balls % 6})</span></div>`;
    }
    $('bat-box').innerHTML = row(inn.striker, true) + row(inn.nonStriker, false) + bowlerHtml;
    const balls = inn.thisOver.map((s) => `<div class="b ${s === '4' ? 'r4' : s === '6' ? 'r6' : s === 'W' ? 'W' : s === 'Wd' ? 'Wd' : ''}">${s}</div>`).join('');
    $('over-box').innerHTML = `<span class="lab">यह ओवर</span>${balls || '<span class="lab">—</span>'}`;
  }

  caption(text: string) {
    const c = $('caption'); c.textContent = text; c.classList.remove('hidden');
    clearTimeout(this.capTimer);
    this.capTimer = window.setTimeout(() => c.classList.add('hidden'), 2500 + text.length * 55);
  }

  banner(text: string, cls: 'four' | 'six' | 'out' | 'info', ms = 1800) {
    const b = $('banner'); b.textContent = text; b.className = cls;
    void b.offsetWidth; // restart animation
    clearTimeout(this.banTimer);
    this.banTimer = window.setTimeout(() => b.classList.add('hidden'), ms);
  }

  speed(kph: number | null) {
    const s = $('speed-box');
    if (kph === null) { s.classList.add('hidden'); return; }
    s.textContent = `${kph.toFixed(1)} km/h`; s.classList.remove('hidden');
  }

  replayTag(on: boolean) {
    let el = document.getElementById('replay-tag');
    if (!el) { el = document.createElement('div'); el.id = 'replay-tag'; el.innerHTML = '● रीप्ले <small>(Tab / क्लिक = छोड़ें)</small>'; $('hud').appendChild(el); }
    el.classList.toggle('hidden', !on);
  }

  hint(html: string) { $('hint').innerHTML = html; }

  runIndicator(text: string | null, safe = false) {
    const r = $('run-ind');
    if (!text) { r.classList.add('hidden'); return; }
    r.textContent = text; r.classList.remove('hidden'); r.classList.toggle('safe', safe);
  }

  meter(visible: boolean, pos = 0) {
    const m = $('meter'); m.classList.toggle('hidden', !visible);
    (m.querySelector('.meter-needle') as HTMLElement).style.left = `calc(${(pos * 100).toFixed(1)}% - 2px)`;
  }

  bowlPanel(html: string | null) {
    const p = $('bowl-panel');
    if (html === null) { p.classList.add('hidden'); return p; }
    p.innerHTML = html; p.classList.remove('hidden'); return p;
  }
}
export const hud = new Hud();
