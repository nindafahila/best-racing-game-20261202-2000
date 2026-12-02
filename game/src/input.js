// Keyboard + mouse input. Keys are tracked as a live set; clicks are queued
// with canvas coordinates (the canvas is 1280x720, scaled to fit the page).
import { VIEW_W, VIEW_H } from './config.js';

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    clicks: [],
    mouse: { x: 0, y: 0 },
  };
  const code = (e) => e.code;
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    input.keys.add(code(e));
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(code(e));
  });
  window.addEventListener('blur', () => input.keys.clear());
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = ((e.clientX - r.left) / r.width) * VIEW_W;
    input.mouse.y = ((e.clientY - r.top) / r.height) * VIEW_H;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.clicks.push({
      x: ((e.clientX - r.left) / r.width) * VIEW_W,
      y: ((e.clientY - r.top) / r.height) * VIEW_H,
    });
  });
  return input;
}

// Driving input for this frame from the live key set.
export function drivingInput(input) {
  const k = input.keys;
  const up = k.has('KeyW') || k.has('ArrowUp');
  const down = k.has('KeyS') || k.has('ArrowDown');
  const left = k.has('KeyA') || k.has('ArrowLeft');
  const right = k.has('KeyD') || k.has('ArrowRight');
  return {
    throttle: up,
    brake: down,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    handbrake: k.has('Space'),
  };
}

// True once when a key is pressed; callers clear the set each frame.
export function takeClicks(input) {
  const out = input.clicks;
  input.clicks = [];
  return out;
}
