// Deterministic screenshot scenes (?shot=start|race|drift|finish&seed=N).
// Each one builds a race and fast-forwards the fixed-step simulation to the
// exact moment the shot wants — no randomness beyond the seed.
import { STEP, VIEW_W, VIEW_H } from './config.js';
import { createRace, setAutopilot, updateRace } from './race.js';
import { driveCar } from './ai.js';
import { clamp } from './random.js';

const IDLE = { throttle: false, brake: false, steer: 0, handbrake: false };

function stepSeconds(race, seconds, input = IDLE) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) {
    updateRace(race, input, STEP);
    if (race.phase === 'finished') break;
  }
}

export function runShot(name, seed) {
  if (name === 'start') {
    // The grid, mid-countdown (second light lit).
    const race = createRace('ember-bay', 'bulwark', 3, seed);
    stepSeconds(race, 1.4);
    return race;
  }
  if (name === 'race') {
    // Lap 3, flat out with a boost pad lit, autopilot at near-player pace.
    // Settle past 30 s, then wait for a live boost at full speed.
    const race = createRace('ember-bay', 'bulwark', 3, seed, { autopilotSkill: 0.99 });
    setAutopilot(race, true);
    stepSeconds(race, 30);
    let guard = 0;
    while (guard < 60 * 30) {
      updateRace(race, IDLE, STEP);
      guard++;
      if (race.phase === 'racing' && race.player.boost > 0.5 && race.player.speed > 470) break;
    }
    return race;
  }
  if (name === 'drift') {
    // Kancil, handbrake through a real corner, caught just after release.
    const race = createRace('ember-bay', 'kancil', 3, seed, { autopilotSkill: 1.0 });
    setAutopilot(race, true);
    let guard = 0;
    while (guard < 60 * 120) {
      updateRace(race, IDLE, STEP);
      guard++;
      const p = race.player;
      const curv = Math.abs(race.track.samples[p.sample].curvature);
      // Wait for a real corner — and one where the player lands mid-screen,
      // not clamped against an edge under the position tower.
      const b = race.track.bounds;
      const sx = p.x - clamp(p.x - VIEW_W / 2, b.x, b.x + b.w - VIEW_W);
      const sy = p.y - clamp(p.y - VIEW_H / 2, b.y, b.y + b.h - VIEW_H);
      if (race.phase === 'racing' && race.raceTime > 6 && curv > 0.0022 && p.speed > 250 && sx > 320 && sx < 880 && sy > 200 && sy < 560) break;
    }
    setAutopilot(race, false);
    // Hold the handbrake for 1.3 s, still steering for the corner, and catch
    // the car mid-slide — smoke, skid marks and a sideways stance.
    for (let i = 0; i < Math.round(1.3 / STEP); i++) {
      const input = driveCar(race.player, race);
      input.handbrake = true;
      input.throttle = true;
      input.brake = false;
      updateRace(race, input, STEP);
    }
    return race;
  }
  if (name === 'finish') {
    // Dart, autopilot quicker than the field, run to the results table.
    const race = createRace('ember-bay', 'dart', 3, seed, { autopilotSkill: 1.06 });
    setAutopilot(race, true);
    let guard = 0;
    while (race.phase !== 'finished' && guard < 20) {
      stepSeconds(race, 10);
      guard++;
    }
    return race;
  }
  return null;
}
