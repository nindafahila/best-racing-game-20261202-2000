// Car physics: a velocity-vector model with real drift. Each car carries its
// position, heading, velocity, progress along the track and race state. The
// step is pure numbers, so the headless sim drives it without a browser.
import { BOOST_MULT, BOOST_TIME, CAR_HALF, STEP, TRACK_HALF } from './config.js';
import { clamp, wrapAngle } from './random.js';
import { lateralOffset, leftNormal, nearestSample } from './track.js';

export function makeCar(driver, carDef, track, slot) {
  // Grid: two columns, rows marching back from the start line, player last.
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const dist = track.length - 52 - row * 62;
  const idx = Math.floor(((dist % track.length) + track.length) % track.length / track.spacing) % track.count;
  const s = track.samples[idx];
  const n = leftNormal(s);
  const lat = side * 20;
  return {
    driver,
    car: carDef,
    slot,
    x: s.x + n.x * lat,
    y: s.y + n.y * lat,
    heading: s.angle,
    vx: 0,
    vy: 0,
    speed: 0,
    sample: idx,
    lat,
    lap: 1,
    lapDist: 0,
    totalProgress: dist - track.length, // negative until the line is crossed
    lastDist: dist,
    gates: 0,
    gateNext: 1,
    boost: 0,
    boostPadAt: {},
    wallCooldown: 0,
    stuck: 0,
    wrongWay: 0,
    finished: false,
    finishTime: null,
    lapTimes: [],
    lapStart: 0,
    drifting: false,
    offTrack: false,
  };
}

// One fixed step. input: { throttle, brake, steer (-1..1), handbrake }.
// raceTime is the race clock, used for boost-pad cooldowns.
export function stepCar(car, input, dt, track, raceTime) {
  const top = car.car.topSpeed;
  const fwdX = Math.cos(car.heading);
  const fwdY = Math.sin(car.heading);
  // Forward speed along the current heading, before steering.
  const fSpeed = car.vx * fwdX + car.vy * fwdY;
  const latSpeed0 = -car.vx * fwdY + car.vy * fwdX;

  // (a) Steering: authority grows with speed and fades near the top end.
  const authority =
    clamp(Math.abs(fSpeed) / 90, 0.18, 1) * (1 - 0.32 * clamp(Math.abs(fSpeed) / top, 0, 1));
  const dir = fSpeed >= 0 ? 1 : -1;
  car.heading += input.steer * car.car.turn * authority * dir * dt;

  // (b) Split the velocity onto the NEW heading, then work on the components.
  const nx = Math.cos(car.heading);
  const ny = Math.sin(car.heading);
  let f2 = car.vx * nx + car.vy * ny;
  let lat = -car.vx * ny + car.vy * nx;
  const boosting = car.boost > 0;
  const topEff = boosting ? top * BOOST_MULT : top;
  if (input.throttle) {
    f2 += (car.car.accel * (1 - Math.max(0, f2) / topEff) + (boosting ? 260 : 0)) * dt;
  }
  if (input.brake) {
    if (f2 > 12) f2 -= 620 * dt;
    else f2 = Math.max(-130, f2 - 260 * dt);
  }
  f2 *= Math.exp(-0.1 * dt);
  const offTrack = Math.abs(car.lat) > TRACK_HALF;
  if (offTrack) {
    f2 *= Math.exp(-1.15 * dt);
    if (f2 > 0.55 * top) f2 = 0.55 * top;
  }

  // (c) Grip eats the sideways slide; the handbrake barely grips at all.
  const grip = input.handbrake ? 1.6 : car.car.grip;
  lat *= Math.exp(-grip * dt);
  car.drifting = input.handbrake && Math.abs(f2) > 140 && Math.abs(lat) > 45;

  // (d) Rebuild the velocity vector and move.
  car.vx = f2 * nx - lat * ny;
  car.vy = f2 * ny + lat * nx;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // (e) Fresh sample + lateral offset; the wall bounces the outward part.
  car.sample = nearestSample(track, car.x, car.y, car.sample);
  car.lat = lateralOffset(track, car.sample, car.x, car.y);
  car.offTrack = Math.abs(car.lat) > TRACK_HALF;
  if (Math.abs(car.lat) > TRACK_HALF + 13) {
    const s = track.samples[car.sample];
    const n = leftNormal(s);
    const outward = car.lat > 0 ? n : { x: -n.x, y: -n.y };
    const vOut = car.vx * outward.x + car.vy * outward.y;
    if (vOut > 0) {
      car.vx -= outward.x * vOut * 1.5;
      car.vy -= outward.y * vOut * 1.5;
    }
    const over = Math.abs(car.lat) - (TRACK_HALF + 13);
    car.x -= outward.x * over;
    car.y -= outward.y * over;
    car.vx *= 0.86;
    car.vy *= 0.86;
    car.speed = Math.hypot(car.vx, car.vy);
    car.lat = lateralOffset(track, car.sample, car.x, car.y);
    if (raceTime - car.wallCooldown > 0.4) {
      car.wallCooldown = raceTime;
      car.wallHit = true;
    }
  }

  // (f) Boost pads: crossing one within 9 samples, near the centreline.
  if (car.boost <= 0) {
    for (const bs of track.boostSamples) {
      let dIdx = Math.abs(car.sample - bs);
      dIdx = Math.min(dIdx, track.count - dIdx);
      if (dIdx < 9 && Math.abs(car.lat) < TRACK_HALF * 0.85) {
        const last = car.boostPadAt[bs] ?? -99;
        if (raceTime - last > 2.5) {
          car.boostPadAt[bs] = raceTime;
          car.boost = BOOST_TIME;
          car.boostHit = true;
        }
      }
    }
  }
  if (car.boost > 0) car.boost -= dt;

  // (g) Progress, lap gates, wrong-way detection.
  updateProgress(car, track);
  return car;
}

export function updateProgress(car, track) {
  const s = track.samples[car.sample];
  let delta = s.dist - car.lastDist;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  car.lastDist = s.dist;
  car.totalProgress += delta;
  if (delta < -0.5 && car.speed > 60) car.wrongWay += STEP;
  else car.wrongWay = 0;
  const lapDist = ((car.totalProgress % track.length) + track.length) % track.length;
  car.lapDist = lapDist;
  const gate = Math.floor(lapDist / (track.length / 4));
  if (gate === car.gateNext) {
    car.gates += 1;
    car.gateNext = (gate + 1) % 4;
  }
}

// Circle-vs-circle shove between two cars, radius 30, impulse 0.45.
export function resolveCollision(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR_HALF * 2;
  if (d >= min || d === 0) return;
  const nx = dx / d;
  const ny = dy / d;
  const overlap = (min - d) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const vaN = a.vx * nx + a.vy * ny;
  const vbN = b.vx * nx + b.vy * ny;
  const approaching = vaN - vbN;
  if (approaching > 0) {
    const j = approaching * 0.5 * (1 + 0.45);
    a.vx -= nx * j;
    a.vy -= ny * j;
    b.vx += nx * j;
    b.vy += ny * j;
  }
}
