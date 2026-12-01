import type { ShotDir } from './game/batting';

type Handler = () => void;
export class Input {
  keys = new Set<string>();
  touchDir: { x: number; y: number } = { x: 0, y: 0 };
  loftHeld = false;
  private handlers = new Map<string, Handler[]>();
  isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

  constructor() {
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (k === ' ') this.emit(e.shiftKey ? 'loft' : 'shot');
      if (k === 'shift') this.loftHeld = true;
      if (k === 'k') this.emit('loft');
      if (k === 'j') this.emit('shot');
      if (k === 'r') this.emit('run');
      if (k === 'x' || k === 'b') this.emit('back');
      if (k === 'escape' || k === 'p') this.emit('pause');
      if (k === 'enter') this.emit('confirm');
      if (k === 'tab') { e.preventDefault(); this.emit('skip'); }
      if (/^[1-9]$/.test(k)) this.emit('digit' + k);
    });
    addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); this.keys.delete(k); if (k === 'shift') this.loftHeld = false; });
    addEventListener('blur', () => { this.keys.clear(); this.loftHeld = false; });
  }

  on(ev: string, h: Handler) { const l = this.handlers.get(ev) ?? []; l.push(h); this.handlers.set(ev, l); }
  emit(ev: string) { (this.handlers.get(ev) ?? []).forEach((h) => h()); }

  axis(): { x: number; y: number } {
    const k = this.keys;
    let x = 0, y = 0;
    if (k.has('arrowleft') || k.has('a')) x -= 1;
    if (k.has('arrowright') || k.has('d')) x += 1;
    if (k.has('arrowup') || k.has('w')) y += 1;
    if (k.has('arrowdown') || k.has('s')) y -= 1;
    if (x === 0 && y === 0) { x = this.touchDir.x; y = this.touchDir.y; }
    return { x, y };
  }

  shotDir(): ShotDir {
    const { x, y } = this.axis();
    if (x === 0 && y === 0) return 'none';
    if (y > 0) return x > 0 ? 'UR' : x < 0 ? 'UL' : 'U';
    if (y < 0) return x > 0 ? 'DR' : x < 0 ? 'DL' : 'DL';
    return x > 0 ? 'R' : 'L';
  }

  /** Build on-screen touch controls. */
  buildTouch(root: HTMLElement) {
    const pad = document.createElement('div'); pad.className = 'touch-pad';
    const dirs: [string, number, number][] = [['↖', -1, 1], ['↑', 0, 1], ['↗', 1, 1], ['←', -1, 0], ['', 0, 0], ['→', 1, 0], ['↙', -1, -1], ['', 0, -1], ['↘', 1, -1]];
    for (const [lab, x, y] of dirs) {
      const b = document.createElement('button'); b.textContent = lab; b.className = 'tp-btn';
      if (!lab) { b.style.visibility = 'hidden'; }
      const on = (e: Event) => { e.preventDefault(); this.touchDir = { x, y }; b.classList.add('on'); };
      const off = (e: Event) => { e.preventDefault(); if (this.touchDir.x === x && this.touchDir.y === y) this.touchDir = { x: 0, y: 0 }; b.classList.remove('on'); };
      b.addEventListener('touchstart', on); b.addEventListener('touchend', off); b.addEventListener('touchcancel', off);
      pad.appendChild(b);
    }
    const acts = document.createElement('div'); acts.className = 'touch-acts';
    const mk = (lab: string, ev: string, cls = '') => {
      const b = document.createElement('button'); b.className = 'ta-btn ' + cls; b.textContent = lab;
      b.addEventListener('touchstart', (e) => { e.preventDefault(); this.emit(ev); });
      acts.appendChild(b); return b;
    };
    mk('शॉट', 'shot', 'big'); mk('लॉफ़्ट', 'loft', 'big alt'); mk('रन', 'run'); mk('वापस', 'back');
    root.appendChild(pad); root.appendChild(acts);
  }
}
export const input = new Input();
