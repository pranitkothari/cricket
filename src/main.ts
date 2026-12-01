import * as THREE from 'three';
import { Stadium } from './scene/stadium';
import { CameraRig } from './scene/cameraRig';
import { Game } from './game/controller';
import { TEAMS } from './game/teams';
import { hud } from './ui/hud';
import { clearScreen, inningsBreak, mainMenu, pauseScreen, resultScreen, tossScreen, type Setup } from './ui/menus';
import { commentary } from './audio/commentary';
import { sfx } from './audio/sfx';
import { input } from './input';
import { A as __A, shotFor as __shotFor } from './scene/anims';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.82;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const stadium = new Stadium(scene, renderer);
const rig = new CameraRig(innerWidth / innerHeight);
const game = new Game(scene, stadium, rig, canvas);
commentary.onCaption = (t) => { if (opts.commentary) hud.caption(t); };

const opts = { voice: true, commentary: true, sound: true };
let setup: Setup | null = null;
let inMatch = false;

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  rig.camera.aspect = innerWidth / innerHeight; rig.camera.updateProjectionMatrix();
});

function voiceNote() {
  if (!('speechSynthesis' in window)) return '⚠️ यह ब्राउज़र आवाज़ (Speech) सपोर्ट नहीं करता — कमेंट्री कैप्शन में दिखेगी।';
  return commentary.hasHindiVoice ? `🎙️ हिंदी आवाज़: ${commentary.voice?.name}` : '⚠️ हिंदी आवाज़ नहीं मिली — Edge/Chrome में बेहतरीन आवाज़ मिलती है। कमेंट्री कैप्शन में दिखेगी।';
}

function showMenu() {
  inMatch = false;
  game.quit();
  game.showcase(TEAMS[0], TEAMS[1]);
  rig.set('menu', true);
  document.getElementById('touch')!.classList.add('hidden');
  mainMenu((s) => {
    sfx.init(); setup = s;
    tossScreen(s.user, s.opp, (userBatsFirst, userWon) => {
      clearScreen();
      startMatch(s, userBatsFirst, userWon);
    });
  }, voiceNote());
}

function startMatch(s: Setup, userBatsFirst: boolean, userWon: boolean) {
  inMatch = true;
  const winner = userWon ? s.user : s.opp;
  const batFirst = userBatsFirst ? s.user : s.opp;
  commentary.say('welcome', { a: s.user.hi, b: s.opp.hi, overs: s.overs }, 3);
  setTimeout(() => {
    commentary.say('tossWin', { team: winner.hi }, 3);
    setTimeout(() => commentary.say(winner === batFirst ? 'electBat' : 'electBowl', { team: winner.hi }, 3), 2200);
  }, 5200);
  if (input.isTouch) document.getElementById('touch')!.classList.remove('hidden');
  setTimeout(() => game.newMatch(s.user, s.opp, s.overs, s.diff, userBatsFirst), 300);
  game.onInningsEnd = () => {
    inningsBreak(game.match, () => {
      clearScreen();
      const m = game.match;
      game.startInnings(m.teamB, m.teamA, m.innings[0].runs + 1);
    });
  };
  game.onMatchEnd = () => {
    resultScreen(game.match, () => { clearScreen(); tossScreen(s.user, s.opp, (ub, uw) => { clearScreen(); startMatch(s, ub, uw); }); }, showMenu);
  };
}

function togglePause() {
  if (!inMatch || !game.match) return;
  if (game.paused) { game.paused = false; clearScreen(); if ('speechSynthesis' in window) speechSynthesis.resume(); return; }
  game.paused = true;
  if ('speechSynthesis' in window) speechSynthesis.pause();
  const render = () => pauseScreen(opts, {
    resume: togglePause,
    quit: () => { game.paused = false; clearScreen(); showMenu(); },
    toggle: (k) => {
      opts[k] = !opts[k];
      if (k === 'voice') { commentary.voiceOn = opts.voice; if (!opts.voice) commentary.stop(); }
      if (k === 'sound') sfx.setEnabled(opts.sound);
      render();
    },
  });
  render();
}
input.on('pause', togglePause);
document.getElementById('pause-btn')!.addEventListener('click', togglePause);
input.buildTouch(document.getElementById('touch')!);
void setup;

let last = performance.now();
function frame() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if ((window as any).__stopRender) { requestAnimationFrame(frame); return; }
  if (inMatch && game.match) game.update(dt); else game.animateIdle(dt);
  stadium.crowdUniforms.uTime.value += dt;
  rig.update(game.paused ? 0 : dt);
  renderer.render(scene, rig.camera);
  requestAnimationFrame(frame);
}
showMenu();
document.getElementById('loading')!.remove();
frame();

if (import.meta.env.DEV) {
  (window as any).__game = game;
  (window as any).__rig = rig;
  (window as any).__A = __A; (window as any).__shotFor = __shotFor;
  (window as any).__step = (dt: number, n = 1) => { const tm = game.timeMul; game.timeMul = 1; for (let i = 0; i < n; i++) { game.update(dt); stadium.crowdUniforms.uTime.value += dt; rig.update(dt); } game.timeMul = tm; };
  (window as any).__forceMatch = () => { inMatch = true; };
}
if (import.meta.env.DEV) (window as any).__info = () => renderer.info.render;
