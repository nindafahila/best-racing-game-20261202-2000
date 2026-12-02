// Race orchestration: countdown, laps, positions, results, effects and the
// anti-stuck rescue. DOM-free — the headless sim runs full races through this.
import { STEP, TRACKS, CARS, DRIVERS, LAPS_DEFAULT } from './config.js';
import { buildTrack } from './track.js';
import { makeCar, resolveCollision, stepCar } from './physics.js';
import { driveCar } from './ai.js';

const COUNTDOWN = 3.6;

function bestLapKey(trackId, carId) {
  return `ecgp-best-${trackId}-${carId}`;
}

export function loadBestLap(trackId, carId) {
  try {
    if (typeof localStorage === 'undefined') return null;
    const v = localStorage.getItem(bestLapKey(trackId, carId));
    return v === null ? null : Number(v);
  } catch {
    return null;
  }
}

function saveBestLap(trackId, carId, t) {
  try {
    if (typeof localStorage === 'undefined') return;
    const prev = loadBestLap(trackId, carId);
    if (prev === null || t < prev) localStorage.setItem(bestLapKey(trackId, carId), String(t));
  } catch {
    // Storage unavailable — best lap just lives for this session.
  }
}

export function createRace(trackId, carId, laps, seed, opts = {}) {
  const def = TRACKS.find((t) => t.id === trackId) ?? TRACKS[0];
  const carDef = CARS.find((c) => c.id === carId) ?? CARS[1];
  const track = buildTrack(def, seed);
  const rivals = DRIVERS.slice(1).sort((a, b) => b.skill - a.skill);
  const cars = [];
  // Fastest rival on pole, the player starts last, P8.
  rivals.forEach((driver, i) => {
    cars.push(makeCar(driver, carDef, track, i));
  });
  const playerDriver = opts.autopilotSkill
    ? { ...DRIVERS[0], skill: opts.autopilotSkill }
    : DRIVERS[0];
  const player = makeCar(playerDriver, carDef, track, 7);
  cars.unshift(player);
  const race = {
    track,
    def,
    carDef,
    cars,
    player,
    laps: laps || LAPS_DEFAULT,
    seed,
    phase: 'countdown',
    countdownT: COUNTDOWN,
    raceTime: 0,
    message: { text: '', until: 0 },
    bestLap: loadBestLap(def.id, carDef.id),
    results: null,
    effects: { skid: [], sparks: [], smoke: [], flames: [] },
    skidTimer: new Map(),
    smokeTimer: new Map(),
    finishedCount: 0,
  };
  return race;
}

export function positions(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    const d = b.totalProgress - a.totalProgress;
    if (Math.abs(d) > 0.01) return d;
    return a.slot - b.slot; // grid order breaks an exact tie (P8 at the start)
  });
}

export function positionOf(race, car) {
  return positions(race).indexOf(car) + 1;
}

export function gapToLeader(race, car) {
  const order = positions(race);
  const leader = order[0];
  if (car.finished && leader.finished) return car.finishTime - leader.finishTime;
  return Math.max(0, (leader.totalProgress - car.totalProgress) / 340);
}

function showMessage(race, text, seconds) {
  race.message = { text, until: race.raceTime + seconds };
}

function lapComplete(race, car) {
  const lapTime = race.raceTime - car.lapStart;
  car.lapTimes.push(lapTime);
  car.lapStart = race.raceTime;
  if (car === race.player) {
    if (car.lap > 1 && (race.bestLap === null || lapTime < race.bestLap)) {
      race.bestLap = lapTime;
      saveBestLap(race.def.id, race.carDef.id, lapTime);
    }
  }
  car.lap += 1;
  car.gates = 0;
  car.gateNext = 1;
  if (car === race.player) {
    if (car.lap > race.laps) finishCar(race, car);
    else if (car.lap === race.laps) showMessage(race, 'FINAL LAP', 2.5);
    else showMessage(race, `LAP ${car.lap}`, 2);
  } else if (car.lap > race.laps) {
    finishCar(race, car);
  }
}

function finishCar(race, car) {
  if (car.finished) return;
  car.finished = true;
  car.finishTime = race.raceTime;
  race.finishedCount += 1;
  if (car === race.player) {
    showMessage(race, 'FINISH!', 3);
    // Project every rival still on track from their gap to the player.
    for (const other of race.cars) {
      if (other.finished) continue;
      const gapPx = Math.max(0, race.player.totalProgress - other.totalProgress);
      other.finished = true;
      other.finishTime = race.raceTime + gapPx / 340;
      race.finishedCount += 1;
    }
    buildResults(race);
    race.phase = 'finished';
  } else if (race.finishedCount === race.cars.length) {
    buildResults(race);
    race.phase = 'finished';
  }
}

function buildResults(race) {
  const order = positions(race);
  const winner = order[0];
  race.results = order.map((car, i) => ({
    pos: i + 1,
    name: car.driver.name,
    color: car === race.player ? race.carDef.color : car.driver.color,
    carName: race.carDef.name,
    time: car.finishTime,
    gap: car === winner ? 0 : car.finishTime - winner.finishTime,
    isPlayer: car === race.player,
  }));
}

function spawnEffects(race, car, dt) {
  // Skid marks + smoke while drifting, sparks off the wall, flames on boost.
  if (car.drifting) {
    const t = (race.skidTimer.get(car) ?? 0) + dt;
    if (t >= 0.05) {
      race.skidTimer.set(car, 0);
      const nx = Math.cos(car.heading);
      const ny = Math.sin(car.heading);
      const bx = -nx;
      const by = -ny;
      const px = -ny;
      const py = nx;
      for (const side of [-1, 1]) {
        race.effects.skid.push({
          x: car.x + bx * 14 + px * side * 9,
          y: car.y + by * 14 + py * side * 9,
          angle: car.heading,
          life: 6,
        });
      }
      if (race.effects.skid.length > 500) {
        race.effects.skid.splice(0, race.effects.skid.length - 500);
      }
    } else {
      race.skidTimer.set(car, t);
    }
    const st = (race.smokeTimer.get(car) ?? 0) + dt;
    if (st >= 0.12) {
      race.smokeTimer.set(car, 0);
      race.effects.smoke.push({
        x: car.x - Math.cos(car.heading) * 16,
        y: car.y - Math.sin(car.heading) * 16,
        life: 0.9,
        max: 0.9,
        r: 7,
      });
    } else {
      race.smokeTimer.set(car, st);
    }
  }
  if (car.wallHit) {
    car.wallHit = false;
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      race.effects.sparks.push({
        x: car.x,
        y: car.y,
        vx: Math.cos(a) * (60 + Math.random() * 160),
        vy: Math.sin(a) * (60 + Math.random() * 160),
        life: 0.45,
      });
    }
  }
  if (car.boostHit) {
    car.boostHit = false;
    for (let i = 0; i < 8; i++) {
      race.effects.flames.push({
        x: car.x - Math.cos(car.heading) * 18,
        y: car.y - Math.sin(car.heading) * 18,
        life: 0.35,
        max: 0.35,
      });
    }
  }
}

function decayEffects(race, dt) {
  const fx = race.effects;
  for (const list of [fx.skid, fx.sparks, fx.smoke, fx.flames]) {
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      e.life -= dt;
      if (e.life <= 0) list.splice(i, 1);
      else if (e.vx !== undefined) {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
      } else if (e.max !== undefined) {
        e.r += 26 * dt;
      }
    }
  }
}

// Advance the race by one fixed step. playerInput is ignored while the
// countdown runs, and the autopilot drives the player when one is set.
export function updateRace(race, playerInput, dt = STEP) {
  if (race.phase === 'finished') return;
  if (race.phase === 'countdown') {
    race.countdownT -= dt;
    if (race.countdownT <= 0) {
      race.phase = 'racing';
      showMessage(race, 'GO!', 1.2);
    }
    return;
  }
  race.raceTime += dt;
  const prevLapDist = new Map();
  for (const car of race.cars) prevLapDist.set(car, car.lapDist);
  for (const car of race.cars) {
    let input;
    if (car === race.player) {
      input = race.playerAutopilot ? driveCar(car, race) : playerInput;
    } else {
      input = driveCar(car, race);
    }
    // Anti-stuck bookkeeping before the step.
    if (car !== race.player) {
      if (car.speed < 45) car.stuck += dt;
      else car.stuck = 0;
    }
    stepCar(car, input, dt, race.track, race.raceTime);
    if (car !== race.player && car.stuck >= 4) {
      const s = race.track.samples[car.sample];
      car.x = s.x;
      car.y = s.y;
      car.heading = s.angle;
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
      car.stuck = 0;
      car.lat = 0;
    }
    spawnEffects(race, car, dt);
    // Lap wrap: crossed the line with all four quarter-gates collected.
    const L = race.track.length;
    const prev = prevLapDist.get(car);
    if (prev > 0.9 * L && car.lapDist < 0.1 * L && car.gates >= 4) {
      lapComplete(race, car);
    }
    if (race.phase === 'finished') return;
  }
  // Collisions, every pair.
  for (let i = 0; i < race.cars.length; i++) {
    for (let j = i + 1; j < race.cars.length; j++) {
      resolveCollision(race.cars[i], race.cars[j]);
    }
  }
  decayEffects(race, dt);
}

// Helper for shots and the sim: drive the player with the AI at a skill.
export function setAutopilot(race, on) {
  race.playerAutopilot = on;
}

export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}
