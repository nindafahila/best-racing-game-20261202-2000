// Ember Coast Grand Prix — entry point. Fixed-step loop (1/60 s, accumulator,
// max frame 0.25 s), title / race / pause / results screens, and the ?shot=
// scenes for screenshots. The seed comes from ?seed=N, otherwise random.
import { STEP, VIEW_W, VIEW_H, TRACKS, CARS } from './config.js';
import { createRace, updateRace } from './race.js';
import { createBackground, drawRace, drawTitle, drawResults, drawPause, titleLayout, inRect } from './render.js';
import { createInput, drivingInput, takeClicks } from './input.js';
import { createSound } from './sound.js';
import { runShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1000000000);
const shotName = params.get('shot');
const input = createInput(canvas);
const sound = createSound();

let screen = 'title';
let sel = { track: 0, car: 1, laps: 3 };
let race = null;
let bg = null;
let lastLit = -1;
let lastSparks = 0;
let lastFlames = 0;
let lastMessage = '';
let fanfarePlayed = false;

function startRace() {
  const trackId = TRACKS[sel.track].id;
  const carId = CARS[sel.car].id;
  race = createRace(trackId, carId, sel.laps, seed);
  bg = createBackground(race.track);
  screen = 'race';
  lastLit = -1;
  lastSparks = 0;
  lastFlames = 0;
  lastMessage = '';
  fanfarePlayed = false;
}

function toMenu() {
  race = null;
  bg = null;
  screen = 'title';
  sound.setEngine(0, false);
}

// ---- Shot mode: render one frozen moment, then signal readiness. -----------
if (shotName) {
  // Screenshots are exactly the game: hide the page hint and pin the canvas
  // to its native 1280x720 so nothing else creeps into the frame.
  document.querySelector('.hint')?.remove();
  canvas.style.width = '1280px';
  canvas.style.maxWidth = 'none';
  const shotRace = runShot(shotName, seed);
  if (shotRace) {
    race = shotRace;
    bg = createBackground(race.track);
    screen = 'race';
    drawRace(ctx, race, bg);
    if (race.phase === 'finished') drawResults(ctx, race);
    let paints = 0;
    const markReady = () => {
      paints += 1;
      if (paints >= 2) {
        window.__shotReady = true;
      } else {
        requestAnimationFrame(markReady);
      }
    };
    requestAnimationFrame(markReady);
  }
} else {
  // ---- Live game loop ------------------------------------------------------
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    handleKeys();
    handleClicks();
    if (screen === 'race' && race) {
      acc += dt;
      while (acc >= STEP) {
        updateRace(race, drivingInput(input), STEP);
        acc -= STEP;
        if (race.phase === 'finished') {
          screen = 'results';
          if (!fanfarePlayed) {
            fanfarePlayed = true;
            sound.fanfare();
          }
          break;
        }
      }
      updateSounds();
      drawRace(ctx, race, bg);
    } else if (screen === 'pause' && race) {
      drawRace(ctx, race, bg);
      drawPause(ctx);
    } else if (screen === 'results' && race) {
      drawRace(ctx, race, bg);
      drawResults(ctx, race);
    } else {
      drawTitle(ctx, sel);
    }
  }
  requestAnimationFrame(frame);
}

function updateSounds() {
  if (!race) return;
  // Countdown beeps as each light comes on.
  if (race.phase === 'countdown') {
    const lit = Math.floor((3.6 - race.countdownT) / 1.2);
    if (lit !== lastLit && lit >= 0 && lit < 3) {
      lastLit = lit;
      sound.ensure();
      sound.beep(false);
    }
  }
  if (race.phase === 'racing') {
    const p = race.player;
    sound.ensure();
    sound.setEngine(Math.min(1, p.speed / race.carDef.topSpeed), p.drifting);
    if (race.message.text !== lastMessage) {
      lastMessage = race.message.text;
      if (race.message.text === 'GO!') sound.beep(true);
      else if (race.message.text.startsWith('LAP') || race.message.text === 'FINAL LAP') sound.lap();
    }
    if (race.effects.sparks.length > lastSparks) sound.wall();
    if (race.effects.flames.length > lastFlames) sound.boost();
  }
  lastSparks = race.effects.sparks.length;
  lastFlames = race.effects.flames.length;
}

function handleKeys() {
  const k = input.keys;
  const pressed = (code) => {
    if (k.has(code)) {
      k.delete(code);
      return true;
    }
    return false;
  };
  if (screen === 'title') {
    if (pressed('Digit1')) sel.track = 0;
    if (pressed('Digit2')) sel.track = 1;
    if (pressed('Digit3')) sel.track = 2;
    if (pressed('Digit4')) sel.car = 0;
    if (pressed('Digit5')) sel.car = 1;
    if (pressed('Digit6')) sel.car = 2;
    if (pressed('KeyL')) sel.laps = sel.laps === 3 ? 5 : 3;
    if (pressed('Enter') || pressed('Space')) {
      sound.ensure();
      startRace();
    }
  } else if (screen === 'race') {
    if (pressed('KeyP')) screen = 'pause';
    if (pressed('KeyR')) startRace();
    if (pressed('KeyM')) sound.toggleMute();
    if (pressed('Escape')) toMenu();
  } else if (screen === 'pause') {
    if (pressed('KeyP')) screen = 'race';
    if (pressed('KeyR')) startRace();
    if (pressed('Escape')) toMenu();
  } else if (screen === 'results') {
    if (pressed('KeyR')) startRace();
    if (pressed('KeyT')) {
      sel.track = (sel.track + 1) % TRACKS.length;
      startRace();
    }
    if (pressed('Escape')) toMenu();
  }
}

function handleClicks() {
  const clicks = takeClicks(input);
  if (clicks.length === 0) return;
  sound.ensure();
  if (screen !== 'title') return;
  const L = titleLayout();
  for (const c of clicks) {
    let hit = false;
    L.tracks.forEach((r, i) => {
      if (inRect(r, c.x, c.y)) {
        sel.track = i;
        hit = true;
      }
    });
    L.cars.forEach((r, i) => {
      if (inRect(r, c.x, c.y)) {
        sel.car = i;
        hit = true;
      }
    });
    if (inRect(L.laps3, c.x, c.y)) {
      sel.laps = 3;
      hit = true;
    }
    if (inRect(L.laps5, c.x, c.y)) {
      sel.laps = 5;
      hit = true;
    }
    if (inRect(L.start, c.x, c.y)) {
      startRace();
      hit = true;
    }
    if (hit) break;
  }
}
