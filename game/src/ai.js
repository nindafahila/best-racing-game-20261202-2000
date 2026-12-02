// Rival AI: chase an aim point down the centreline, brake for corners by
// curvature, rubber-band to the player, and sidestep slower cars ahead.
// Returns a driving input in the same shape the player uses.
import { clamp, wrapAngle } from './random.js';
import { leftNormal, sampleAt } from './track.js';

export function driveCar(car, race) {
  const track = race.track;
  const top = car.car.topSpeed;
  const speed = car.speed;
  const fwdX = Math.cos(car.heading);
  const fwdY = Math.sin(car.heading);
  const fSpeed = car.vx * fwdX + car.vy * fwdY;

  // Aim point: ahead by speed, on the driver's preferred line.
  const look = 60 + speed * 0.4;
  const aimDist = car.totalProgress + look;
  const aim = sampleAt(track, aimDist);
  const n = leftNormal(aim);
  let lateral = car.driver.lane + Math.sin(car.totalProgress * 0.004 + car.driver.skill * 9) * 8;
  lateral = clamp(lateral, -30, 30);

  // Overtake: a slower car right in front, on our line — step aside.
  for (const other of race.cars) {
    if (other === car || other.finished) continue;
    const gap = other.totalProgress - car.totalProgress;
    if (gap > 0 && gap < 95) {
      const side = other.lat - car.lat;
      if (Math.abs(side) < 34) {
        lateral = clamp(lateral + (side >= 0 ? -26 : 26), -30, 30);
      }
    }
  }
  const ax = aim.x + n.x * lateral;
  const ay = aim.y + n.y * lateral;
  const want = Math.atan2(ay - car.y, ax - car.x);
  const dAngle = wrapAngle(want - car.heading);
  const steer = clamp(dAngle * 2.4, -1, 1);

  // Corner speed from the sharpest bend in the lookahead window.
  const ahead = 70 + speed * 0.55;
  const steps = Math.max(1, Math.ceil(ahead / track.spacing));
  let maxCurv = 0.00012;
  for (let k = 0; k < steps; k++) {
    const idx = (car.sample + k) % track.count;
    const c = Math.abs(track.samples[idx].curvature);
    if (c > maxCurv) maxCurv = c;
  }
  let cornerSpeed = Math.min(top, Math.sqrt(1050 / maxCurv));

  // Rubber-band: chase the player when behind, ease off when ahead.
  const player = race.cars[0];
  const gapLap = player ? (player.totalProgress - car.totalProgress) / track.length : 0;
  const band = clamp(1 + gapLap * 0.09, 0.95, 1.06);
  const target = cornerSpeed * car.driver.skill * band;

  let throttle = fSpeed < target;
  let brake = fSpeed > target * 1.08;
  if (Math.abs(dAngle) > 0.85 && speed > 260) {
    throttle = false;
    brake = true;
  }
  // Anti-stuck: crawl backwards for a while, then the race logic teleports.
  if (car.stuck > 1.2 && car.stuck < 1.9) {
    return { throttle: false, brake: true, steer: 0, handbrake: false };
  }
  return { throttle, brake, steer, handbrake: false };
}
