// Track geometry: a closed Catmull-Rom spline through the control points,
// resampled to roughly one sample every 7 px, with curvature, bounds, boost
// pads and seeded scenery. Pure numbers — no DOM, so the headless sim uses it.
import { clamp, mulberry32, wrapAngle } from './random.js';
import { TRACK_HALF } from './config.js';

const SPANS_PER_SEGMENT = 48;
const RESAMPLE_STEP = 7;

// One Catmull-Rom point between p1 and p2, with p0/p3 as neighbours.
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function densePolyline(points) {
  const n = points.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < SPANS_PER_SEGMENT; s++) {
      out.push(catmull(p0, p1, p2, p3, s / SPANS_PER_SEGMENT));
    }
  }
  return out;
}

// Walk the dense polyline and drop a sample about every RESAMPLE_STEP px.
function resample(poly) {
  const samples = [];
  let acc = 0;
  let prev = poly[0];
  samples.push({ x: prev[0], y: prev[1], dist: 0 });
  for (let i = 1; i <= poly.length; i++) {
    const p = poly[i % poly.length];
    const dx = p[0] - prev[0];
    const dy = p[1] - prev[1];
    const seg = Math.hypot(dx, dy);
    acc += seg;
    while (acc >= RESAMPLE_STEP) {
      const t = (seg - (acc - RESAMPLE_STEP)) / seg;
      const x = prev[0] + dx * t;
      const y = prev[1] + dy * t;
      samples.push({ x, y, dist: samples[samples.length - 1].dist + RESAMPLE_STEP });
      acc -= RESAMPLE_STEP;
    }
    prev = p;
  }
  return samples;
}

export function buildTrack(def, seed) {
  const raw = resample(densePolyline(def.points));
  const n = raw.length;
  // Heading of each sample points at the next one; curvature is the turn rate.
  for (let i = 0; i < n; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % n];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < n; i++) {
    const prev = raw[(i - 1 + n) % n];
    const next = raw[(i + 1) % n];
    const d = next.dist - prev.dist;
    const span = d > 0 ? d : (next.dist + totalLen(raw) - prev.dist);
    raw[i].curvature = wrapAngle(next.angle - prev.angle) / Math.max(span, 1);
  }
  const length = raw[n - 1].dist + RESAMPLE_STEP;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of raw) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.y > maxY) maxY = s.y;
  }
  const track = {
    def,
    samples: raw,
    length,
    count: n,
    spacing: length / n,
    bounds: { x: minX - 260, y: minY - 260, w: maxX - minX + 520, h: maxY - minY + 520 },
    boostSamples: def.boosts.map((f) => Math.floor(f * n) % n),
    trees: [],
    tyres: [],
    stands: [],
    rocks: [],
    sheds: [],
    lakes: [],
  };
  decorate(track, seed);
  return track;
}

function totalLen(samples) {
  return samples[samples.length - 1].dist + RESAMPLE_STEP;
}

// Left-hand normal of a sample's heading (canvas coords, y down).
export function leftNormal(sample) {
  return { x: -Math.sin(sample.angle), y: Math.cos(sample.angle) };
}

// Sample at an absolute lap distance (wraps).
export function sampleAt(track, dist) {
  const d = ((dist % track.length) + track.length) % track.length;
  const idx = Math.floor(d / track.spacing) % track.count;
  return track.samples[idx];
}

// Index of the sample nearest (x, y). With a hint, only a +-48 window is
// scanned — cheap enough to run every physics step for every car.
export function nearestSample(track, x, y, hint) {
  const s = track.samples;
  const n = track.count;
  let best = hint === undefined ? 0 : hint;
  let bestD = Infinity;
  const scan = (i) => {
    const dx = s[i].x - x;
    const dy = s[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  };
  if (hint === undefined) {
    for (let i = 0; i < n; i++) scan(i);
  } else {
    for (let k = -48; k <= 48; k++) scan(((hint + k) % n + n) % n);
  }
  return best;
}

// Signed lateral offset of a point from a sample, +ve to the left of travel.
export function lateralOffset(track, sampleIdx, x, y) {
  const s = track.samples[sampleIdx];
  const n = leftNormal(s);
  return (x - s.x) * n.x + (y - s.y) * n.y;
}

function decorate(track, seed) {
  const rng = mulberry32(seed * 7919 + 13);
  const s = track.samples;
  const n = track.count;
  // Trees: scattered outside the asphalt, 66..256 px from the centreline.
  for (let i = 0; i < 260; i++) {
    const idx = Math.floor(rng() * n);
    const side = rng() < 0.5 ? -1 : 1;
    const off = side * (TRACK_HALF + 26 + rng() * 190);
    const norm = leftNormal(s[idx]);
    track.trees.push({
      x: s[idx].x + norm.x * off,
      y: s[idx].y + norm.y * off,
      r: 9 + rng() * 13,
      shade: rng(),
    });
  }
  // Tyre stacks guard the outside of real corners.
  for (let i = 0; i < n; i += 2) {
    if (Math.abs(s[i].curvature) > 0.0016) {
      const side = s[i].curvature > 0 ? 1 : -1;
      const norm = leftNormal(s[i]);
      const off = side * (TRACK_HALF + 18);
      track.tyres.push({ x: s[i].x + norm.x * off, y: s[i].y + norm.y * off, r: 11 });
    }
  }
  // Two grandstands near the start line, on opposite sides.
  for (const side of [-1, 1]) {
    const idx = Math.floor(track.count * (side < 0 ? 0.03 : 0.97));
    const norm = leftNormal(s[idx]);
    const off = side * (TRACK_HALF + 95);
    track.stands.push({
      x: s[idx].x + norm.x * off,
      y: s[idx].y + norm.y * off,
      angle: s[idx].angle,
    });
  }
  // Per-circuit scenery, placed from the same seeded stream.
  if (track.def.id === 'ember-bay') {
    track.lakes.push({ x: 1050, y: 1180, rx: 260, ry: 130 });
    track.lakes.push({ x: 1650, y: 1120, rx: 190, ry: 110 });
  } else if (track.def.id === 'serpent-cliffs') {
    for (let i = 0; i < 26; i++) {
      track.rocks.push({ x: 250 + rng() * 1900, y: 550 + rng() * 950, r: 14 + rng() * 30 });
    }
  } else if (track.def.id === 'harbor-lights') {
    for (let i = 0; i < 14; i++) {
      track.sheds.push({
        x: 220 + rng() * 1900,
        y: 540 + rng() * 920,
        w: 90 + rng() * 70,
        h: 55 + rng() * 45,
        a: (rng() - 0.5) * 0.6,
      });
    }
  }
  // Keep scenery off the asphalt: drop anything that ended up too close.
  const keepOff = (list, pad) =>
    list.filter((o) => {
      const idx = nearestSample(track, o.x, o.y);
      return Math.abs(lateralOffset(track, idx, o.x, o.y)) > TRACK_HALF + pad;
    });
  track.rocks = keepOff(track.rocks, 30);
  track.sheds = keepOff(track.sheds, 40);
  track.trees = track.trees.filter((t) => {
    const idx = nearestSample(track, t.x, t.y);
    return Math.abs(lateralOffset(track, idx, t.x, t.y)) > TRACK_HALF + 14;
  });
}
