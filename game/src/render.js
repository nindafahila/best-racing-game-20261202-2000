// All drawing: a pre-rendered background per circuit, the track, the cars,
// the HUD, the title screen and the results table. Browser-only (canvas).
import { VIEW_W, VIEW_H, TRACK_HALF, CARS, TRACKS, toKmh } from './config.js';
import { clamp, mulberry32 } from './random.js';
import { leftNormal } from './track.js';
import { formatTime, gapToLeader, positionOf, positions } from './race.js';

// ---- Title layout (shared with main.js for clicks) -------------------------
export function titleLayout() {
  const cardW = 350;
  const gap = 25;
  const x0 = (VIEW_W - (cardW * 3 + gap * 2)) / 2;
  const tracks = [0, 1, 2].map((i) => ({ x: x0 + i * (cardW + gap), y: 196, w: cardW, h: 168 }));
  const cars = [0, 1, 2].map((i) => ({ x: x0 + i * (cardW + gap), y: 392, w: cardW, h: 150 }));
  return {
    tracks,
    cars,
    laps3: { x: VIEW_W / 2 - 150, y: 566, w: 140, h: 46 },
    laps5: { x: VIEW_W / 2 + 10, y: 566, w: 140, h: 46 },
    start: { x: VIEW_W / 2 - 150, y: 630, w: 300, h: 56 },
  };
}

function inRect(r, x, y) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
export { inRect };

// ---- Background ------------------------------------------------------------
export function createBackground(track) {
  const b = track.bounds;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(b.w);
  cv.height = Math.ceil(b.h);
  const g = cv.getContext('2d');
  g.translate(-b.x, -b.y);
  const rng = mulberry32(track.seed * 31 + 7);
  g.fillStyle = track.def.grass;
  g.fillRect(b.x, b.y, b.w, b.h);
  // Mottled grass.
  for (let i = 0; i < 420; i++) {
    g.fillStyle = rng() < 0.5 ? track.def.grassDark : track.def.grass;
    g.globalAlpha = 0.25 + rng() * 0.3;
    g.beginPath();
    g.ellipse(b.x + rng() * b.w, b.y + rng() * b.h, 18 + rng() * 60, 12 + rng() * 40, rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // Sand patches hugging the bay on Ember Bay.
  if (track.def.id === 'ember-bay') {
    g.fillStyle = track.def.sand;
    for (const lake of track.lakes) {
      g.beginPath();
      g.ellipse(lake.x, lake.y, lake.rx + 55, lake.ry + 42, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = track.def.water;
      g.beginPath();
      g.ellipse(lake.x, lake.y, lake.rx, lake.ry, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = track.def.sand;
    }
    g.beginPath();
    g.ellipse(600, 1450, 320, 90, 0.2, 0, Math.PI * 2);
    g.fill();
  }
  // Cliff rocks on Serpent Cliffs, warehouses on Harbor Lights.
  if (track.def.id === 'serpent-cliffs') {
    for (const r of track.rocks) {
      g.fillStyle = '#8a8f96';
      g.beginPath();
      g.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#a9adb3';
      g.beginPath();
      g.arc(r.x - r.r * 0.25, r.y - r.r * 0.3, r.r * 0.55, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (track.def.id === 'harbor-lights') {
    for (const s of track.sheds) {
      g.save();
      g.translate(s.x, s.y);
      g.rotate(s.a);
      g.fillStyle = '#5d4a38';
      g.fillRect(-s.w / 2, -s.h / 2, s.w, s.h);
      g.fillStyle = '#7a6248';
      g.fillRect(-s.w / 2, -s.h / 2, s.w, 12);
      g.strokeStyle = '#3d2f22';
      g.strokeRect(-s.w / 2, -s.h / 2, s.w, s.h);
      g.restore();
    }
  }
  // Trees, tyre stacks and grandstands.
  for (const t of track.trees) {
    g.fillStyle = t.shade < 0.5 ? '#3f6b2a' : '#4c7d33';
    g.beginPath();
    g.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.beginPath();
    g.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.5, 0, Math.PI * 2);
    g.fill();
  }
  for (const tyre of track.tyres) {
    g.fillStyle = '#1c1e22';
    g.beginPath();
    g.arc(tyre.x, tyre.y, tyre.r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#3a3d44';
    g.beginPath();
    g.arc(tyre.x, tyre.y, tyre.r * 0.55, 0, Math.PI * 2);
    g.fill();
  }
  for (const st of track.stands) {
    g.save();
    g.translate(st.x, st.y);
    g.rotate(st.angle);
    g.fillStyle = '#c8ccd4';
    g.fillRect(-70, -26, 140, 52);
    g.fillStyle = '#8f959e';
    g.fillRect(-70, -26, 140, 10);
    const srng = mulberry32(Math.floor(st.x) + Math.floor(st.y));
    for (let i = 0; i < 90; i++) {
      g.fillStyle = ['#e8483f', '#ffcf3d', '#4dc3ff', '#f2f2f2', '#3ddc84'][Math.floor(srng() * 5)];
      g.fillRect(-64 + srng() * 128, -12 + srng() * 32, 4, 4);
    }
    g.restore();
  }
  return cv;
}

// ---- Track -----------------------------------------------------------------
function tracePath(g, samples) {
  g.beginPath();
  g.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i++) g.lineTo(samples[i].x, samples[i].y);
  g.closePath();
}

function offsetPath(g, track, side, width) {
  const s = track.samples;
  g.beginPath();
  for (let i = 0; i < s.length; i++) {
    const n = leftNormal(s[i]);
    const x = s[i].x + n.x * side * width;
    const y = s[i].y + n.y * side * width;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
}

function drawTrack(g, track) {
  const s = track.samples;
  // Asphalt: dark base, lighter inner ribbon.
  tracePath(g, s);
  g.strokeStyle = '#33363d';
  g.lineWidth = TRACK_HALF * 2;
  g.lineJoin = 'round';
  g.stroke();
  tracePath(g, s);
  g.strokeStyle = '#3c4049';
  g.lineWidth = TRACK_HALF * 2 - 12;
  g.stroke();
  // Red-white curbs on the corners.
  for (let i = 0; i < s.length; i += 3) {
    if (Math.abs(s[i].curvature) <= 0.0009) continue;
    const n = leftNormal(s[i]);
    const c = Math.floor(i / 3) % 2 === 0 ? '#d23b2e' : '#f2f2f2';
    g.fillStyle = c;
    for (const side of [-1, 1]) {
      g.save();
      g.translate(s[i].x + n.x * side * (TRACK_HALF + 2), s[i].y + n.y * side * (TRACK_HALF + 2));
      g.rotate(s[i].angle);
      g.fillRect(-7, -4, 14, 8);
      g.restore();
    }
  }
  // White edge lines and a dashed yellow centreline.
  for (const side of [-1, 1]) {
    offsetPath(g, track, side, TRACK_HALF - 4);
    g.strokeStyle = 'rgba(240,240,240,0.85)';
    g.lineWidth = 2;
    g.stroke();
  }
  tracePath(g, s);
  g.strokeStyle = 'rgba(255,214,64,0.7)';
  g.lineWidth = 3;
  g.setLineDash([18, 22]);
  g.stroke();
  g.setLineDash([]);
  // Chequered start line at sample 0.
  const s0 = s[0];
  g.save();
  g.translate(s0.x, s0.y);
  g.rotate(s0.angle);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      g.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f5f5f5';
      g.fillRect(-10 + r * 10, -40 + c * 10, 10, 10);
    }
  }
  g.restore();
  // Boost pads: three cyan chevrons each.
  for (const bs of track.boostSamples) {
    const p = s[bs];
    g.save();
    g.translate(p.x, p.y);
    g.rotate(p.angle);
    g.fillStyle = '#37e0ff';
    for (let k = -1; k <= 1; k++) {
      g.beginPath();
      g.moveTo(k * 16 - 8, -26);
      g.lineTo(k * 16 + 8, 0);
      g.lineTo(k * 16 - 8, 26);
      g.lineTo(k * 16 - 2, 0);
      g.closePath();
      g.fill();
    }
    g.restore();
  }
}

// ---- Cars ------------------------------------------------------------------
function drawCar(g, car, isPlayer) {
  const color = isPlayer ? car.car.color : car.driver.color;
  g.save();
  g.translate(car.x, car.y);
  g.rotate(car.heading);
  // Shadow.
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath();
  g.ellipse(2, 4, 24, 13, 0, 0, Math.PI * 2);
  g.fill();
  if (car.boost > 0) {
    // Boost flame out the back.
    g.fillStyle = '#ffb13d';
    g.beginPath();
    g.moveTo(-22, -7);
    g.lineTo(-34 - Math.random() * 10, 0);
    g.lineTo(-22, 7);
    g.closePath();
    g.fill();
  }
  g.fillStyle = '#14161a';
  if (car.car.kind === 'openwheel') {
    // Exposed wheels, pointed nose, rear wing.
    for (const [wx, wy] of [[12, -13], [12, 13], [-13, -13], [-13, 13]]) {
      g.fillRect(wx - 6, wy - 4, 12, 8);
    }
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(24, 0);
    g.lineTo(8, -8);
    g.lineTo(-14, -9);
    g.lineTo(-18, 0);
    g.lineTo(-14, 9);
    g.lineTo(8, 8);
    g.closePath();
    g.fill();
    g.fillStyle = car.car.accent;
    g.fillRect(-20, -13, 5, 26);
    g.fillStyle = '#dfe8f2';
    g.beginPath();
    g.arc(2, 0, 4, 0, Math.PI * 2);
    g.fill();
  } else if (car.car.kind === 'coupe') {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(22, -6);
    g.lineTo(24, 0);
    g.lineTo(22, 6);
    g.lineTo(14, 10);
    g.lineTo(-16, 10);
    g.lineTo(-20, 6);
    g.lineTo(-20, -6);
    g.lineTo(-16, -10);
    g.lineTo(14, -10);
    g.closePath();
    g.fill();
    g.fillStyle = '#9fc4dd';
    g.beginPath();
    g.moveTo(10, -7);
    g.lineTo(2, -7);
    g.lineTo(-2, 7);
    g.lineTo(10, 7);
    g.closePath();
    g.fill();
    g.fillStyle = car.car.accent;
    g.fillRect(-22, -12, 5, 24);
  } else {
    // Rally hatch: boxy with a roof.
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(22, -8);
    g.lineTo(22, 8);
    g.lineTo(-18, 9);
    g.lineTo(-21, 5);
    g.lineTo(-21, -5);
    g.lineTo(-18, -9);
    g.closePath();
    g.fill();
    g.fillStyle = '#cfe3ef';
    g.fillRect(-4, -7, 14, 14);
    g.fillStyle = car.car.accent;
    g.fillRect(-22, -11, 4, 22);
  }
  if (isPlayer) {
    g.fillStyle = '#fff';
    g.font = 'bold 13px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('1', 0, 0);
  }
  g.restore();
}

// ---- Race frame ------------------------------------------------------------
export function cameraFor(race) {
  const b = race.track.bounds;
  const p = race.player;
  return {
    x: clamp(p.x - VIEW_W / 2, b.x, b.x + b.w - VIEW_W),
    y: clamp(p.y - VIEW_H / 2, b.y, b.y + b.h - VIEW_H),
  };
}

export function drawRace(g, race, bg) {
  const cam = cameraFor(race);
  g.save();
  g.clearRect(0, 0, VIEW_W, VIEW_H);
  g.translate(-cam.x, -cam.y);
  g.drawImage(bg, race.track.bounds.x, race.track.bounds.y);
  drawTrack(g, race.track);
  // Skid marks.
  for (const m of race.effects.skid) {
    g.save();
    g.translate(m.x, m.y);
    g.rotate(m.angle);
    g.fillStyle = `rgba(15,15,18,${clamp(m.life / 6, 0, 0.55)})`;
    g.fillRect(-9, -2, 18, 4);
    g.restore();
  }
  const order = [...race.cars].sort((a, b) => a.slot - b.slot);
  for (const car of order) drawCar(g, car, car === race.player);
  // Sparks, smoke, flames.
  for (const s of race.effects.sparks) {
    g.fillStyle = `rgba(255,200,80,${clamp(s.life / 0.45, 0, 1)})`;
    g.fillRect(s.x - 2, s.y - 2, 4, 4);
  }
  for (const s of race.effects.smoke) {
    g.fillStyle = `rgba(220,220,220,${0.4 * (s.life / s.max)})`;
    g.beginPath();
    g.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    g.fill();
  }
  for (const f of race.effects.flames) {
    g.fillStyle = `rgba(255,150,40,${clamp(f.life / f.max, 0, 0.9)})`;
    g.beginPath();
    g.arc(f.x, f.y, 9, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  // No HUD over the results table — it carries all the information.
  if (race.phase !== 'finished') drawHud(g, race);
}

function panel(g, x, y, w, h) {
  g.fillStyle = 'rgba(10,12,16,0.72)';
  g.beginPath();
  g.roundRect(x, y, w, h, 8);
  g.fill();
}

function drawHud(g, race) {
  const p = race.player;
  const pos = positionOf(race, p);
  g.textBaseline = 'alphabetic';
  // Top-left: lap + position.
  panel(g, 14, 14, 190, 64);
  g.fillStyle = '#fff';
  g.font = 'bold 24px sans-serif';
  g.textAlign = 'left';
  g.fillText(`LAP ${Math.min(p.lap, race.laps)}/${race.laps}`, 26, 42);
  g.fillStyle = '#ffcf3d';
  g.font = 'bold 22px sans-serif';
  g.fillText(`POS ${pos}/8`, 26, 68);
  // Top-centre: race time + best lap.
  panel(g, VIEW_W / 2 - 130, 14, 260, 64);
  g.fillStyle = '#fff';
  g.font = 'bold 24px sans-serif';
  g.textAlign = 'center';
  g.fillText(formatTime(race.raceTime), VIEW_W / 2, 42);
  g.fillStyle = '#9fc4dd';
  g.font = '16px sans-serif';
  g.fillText(`BEST ${formatTime(race.bestLap)}`, VIEW_W / 2, 66);
  // Top-right: speed.
  panel(g, VIEW_W - 204, 14, 190, 64);
  g.fillStyle = '#fff';
  g.font = 'bold 34px sans-serif';
  g.textAlign = 'right';
  g.fillText(String(toKmh(p.speed)), VIEW_W - 66, 50);
  g.fillStyle = '#9fc4dd';
  g.font = '16px sans-serif';
  g.textAlign = 'left';
  g.fillText('km/h', VIEW_W - 58, 50);
  // Position tower, right side.
  const order = positions(race);
  const towerH = 30 * 8 + 16;
  panel(g, VIEW_W - 224, 92, 210, towerH);
  g.font = '15px sans-serif';
  order.forEach((car, i) => {
    const y = 92 + 24 + i * 30;
    g.fillStyle = car === p ? '#ffcf3d' : '#fff';
    g.textAlign = 'left';
    g.fillText(String(i + 1), VIEW_W - 212, y);
    g.fillStyle = car === p ? race.carDef.color : car.driver.color;
    g.fillRect(VIEW_W - 192, y - 11, 10, 10);
    g.fillStyle = car === p ? '#ffcf3d' : '#e8e8e8';
    g.fillText(car.driver.name, VIEW_W - 176, y);
    g.textAlign = 'right';
    g.fillStyle = '#b9c4d0';
    g.fillText(i === 0 ? 'LEADER' : `+${gapToLeader(race, car).toFixed(3)}`, VIEW_W - 26, y);
  });
  // Minimap, bottom-right.
  const b = race.track.bounds;
  const mw = 210;
  const mh = 140;
  const mx = VIEW_W - mw - 14;
  const my = VIEW_H - mh - 14;
  panel(g, mx - 6, my - 6, mw + 12, mh + 12);
  const sx = mw / b.w;
  const sy = mh / b.h;
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 2;
  g.beginPath();
  race.track.samples.forEach((s, i) => {
    const x = mx + (s.x - b.x) * sx;
    const y = my + (s.y - b.y) * sy;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  });
  g.closePath();
  g.stroke();
  for (const car of race.cars) {
    const x = mx + (car.x - b.x) * sx;
    const y = my + (car.y - b.y) * sy;
    g.fillStyle = car === p ? race.carDef.color : car.driver.color;
    g.beginPath();
    g.arc(x, y, car === p ? 5 : 3.5, 0, Math.PI * 2);
    g.fill();
    if (car === p) {
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, 7.5, 0, Math.PI * 2);
      g.stroke();
    }
  }
  // Controls hint for the first 9 seconds.
  if (race.raceTime < 9 && race.phase === 'racing') {
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.font = '15px sans-serif';
    g.textAlign = 'left';
    g.fillText('WASD / arrows drive · SPACE drift · P pause · M mute', 16, VIEW_H - 18);
  }
  // Wrong way.
  if (p.wrongWay > 1.2) {
    g.fillStyle = '#ff4d4d';
    g.font = 'bold 34px sans-serif';
    g.textAlign = 'center';
    g.fillText('WRONG WAY!', VIEW_W / 2, 150);
  }
  // Countdown lights.
  if (race.phase === 'countdown') {
    const lit = Math.floor((3.6 - race.countdownT) / 1.2);
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(VIEW_W / 2 - 52 + i * 52, 120, 22, 0, Math.PI * 2);
      g.fillStyle = i < lit ? '#ff3b30' : 'rgba(255,255,255,0.25)';
      g.fill();
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.stroke();
    }
    g.fillStyle = '#fff';
    g.font = 'bold 26px sans-serif';
    g.textAlign = 'center';
    g.fillText('GET READY', VIEW_W / 2, 180);
  }
  // Centre message.
  if (race.raceTime < race.message.until && race.message.text) {
    g.fillStyle = '#ffcf3d';
    g.font = 'bold 44px sans-serif';
    g.textAlign = 'center';
    g.fillText(race.message.text, VIEW_W / 2, VIEW_H / 2 - 120);
  }
}

// ---- Title -----------------------------------------------------------------
export function drawTitle(g, sel) {
  const grad = g.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#1a1420');
  grad.addColorStop(0.55, '#241a1e');
  grad.addColorStop(1, '#0e0c12');
  g.fillStyle = grad;
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.fillStyle = '#ffcf3d';
  g.font = 'bold 64px sans-serif';
  g.textAlign = 'center';
  g.fillText('EMBER COAST', VIEW_W / 2, 88);
  g.fillStyle = '#fff';
  g.font = 'bold 30px sans-serif';
  g.fillText('G R A N D   P R I X', VIEW_W / 2, 128);
  g.fillStyle = '#b9c4d0';
  g.font = '17px sans-serif';
  g.fillText('Top-down racing · 3 circuits · 3 cars · 7 rivals · boost pads · drift', VIEW_W / 2, 160);
  const L = titleLayout();
  g.textAlign = 'left';
  TRACKS.forEach((t, i) => {
    const r = L.tracks[i];
    const on = sel.track === i;
    g.fillStyle = on ? 'rgba(255,207,61,0.16)' : 'rgba(255,255,255,0.06)';
    g.beginPath();
    g.roundRect(r.x, r.y, r.w, r.h, 10);
    g.fill();
    g.strokeStyle = on ? '#ffcf3d' : 'rgba(255,255,255,0.25)';
    g.lineWidth = on ? 3 : 1;
    g.stroke();
    g.fillStyle = '#fff';
    g.font = 'bold 22px sans-serif';
    g.fillText(t.name, r.x + 18, r.y + 36);
    g.fillStyle = '#9fc4dd';
    g.font = '15px sans-serif';
    g.fillText(`${t.place} · ★`.repeat(1) + '★'.repeat(t.difficulty - 1) + '☆'.repeat(3 - t.difficulty), r.x + 18, r.y + 62);
    g.fillStyle = '#d7dee6';
    g.font = '15px sans-serif';
    wrapText(g, t.blurb, r.x + 18, r.y + 88, r.w - 36, 20);
    g.fillStyle = '#8a94a0';
    g.font = '13px sans-serif';
    g.fillText('Keys 1–3', r.x + 18, r.y + r.h - 14);
  });
  CARS.forEach((c, i) => {
    const r = L.cars[i];
    const on = sel.car === i;
    g.fillStyle = on ? 'rgba(255,207,61,0.16)' : 'rgba(255,255,255,0.06)';
    g.beginPath();
    g.roundRect(r.x, r.y, r.w, r.h, 10);
    g.fill();
    g.strokeStyle = on ? '#ffcf3d' : 'rgba(255,255,255,0.25)';
    g.lineWidth = on ? 3 : 1;
    g.stroke();
    // Mini car swatch.
    g.fillStyle = c.color;
    g.beginPath();
    g.roundRect(r.x + 18, r.y + 16, 54, 30, 6);
    g.fill();
    g.fillStyle = '#fff';
    g.font = 'bold 20px sans-serif';
    g.fillText(c.name, r.x + 84, r.y + 38);
    g.fillStyle = '#d7dee6';
    g.font = '14px sans-serif';
    wrapText(g, c.blurb, r.x + 18, r.y + 70, r.w - 36, 19);
    g.fillStyle = '#8a94a0';
    g.font = '13px sans-serif';
    g.fillText(`Top ${Math.round(c.topSpeed * 0.36)} km/h · grip ${c.grip} · keys ${4 + i}`, r.x + 18, r.y + r.h - 14);
  });
  // Laps toggle.
  for (const [laps, r] of [[3, L.laps3], [5, L.laps5]]) {
    const on = sel.laps === laps;
    g.fillStyle = on ? '#ffcf3d' : 'rgba(255,255,255,0.08)';
    g.beginPath();
    g.roundRect(r.x, r.y, r.w, r.h, 8);
    g.fill();
    g.fillStyle = on ? '#1a1420' : '#fff';
    g.font = 'bold 18px sans-serif';
    g.textAlign = 'center';
    g.fillText(`${laps} LAPS`, r.x + r.w / 2, r.y + 29);
  }
  // Start button.
  const s = L.start;
  g.fillStyle = '#ffcf3d';
  g.beginPath();
  g.roundRect(s.x, s.y, s.w, s.h, 10);
  g.fill();
  g.fillStyle = '#1a1420';
  g.font = 'bold 24px sans-serif';
  g.textAlign = 'center';
  g.fillText('START RACE', s.x + s.w / 2, s.y + 37);
  g.fillStyle = '#8a94a0';
  g.font = '14px sans-serif';
  g.fillText('Click a card or use keys 1–6, L for laps, Enter to race', VIEW_W / 2, 706);
}

function wrapText(g, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, yy);
      line = w;
      yy += lh;
    } else {
      line = test;
    }
  }
  if (line) g.fillText(line, x, yy);
}

// ---- Results & pause ---------------------------------------------------------
export function drawResults(g, race) {
  g.fillStyle = 'rgba(8,10,14,0.82)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  const pos = positionOf(race, race.player);
  g.textAlign = 'center';
  if (pos === 1) {
    g.fillStyle = '#ffcf3d';
    g.font = 'bold 56px sans-serif';
    g.fillText('YOU WIN!', VIEW_W / 2, 96);
  } else {
    g.fillStyle = '#fff';
    g.font = 'bold 48px sans-serif';
    g.fillText(`P${pos} — RACE OVER`, VIEW_W / 2, 96);
  }
  g.fillStyle = '#b9c4d0';
  g.font = '18px sans-serif';
  g.fillText(`${race.def.name} · ${race.carDef.name} · Best lap ${formatTime(race.bestLap)}`, VIEW_W / 2, 132);
  const x0 = VIEW_W / 2 - 330;
  const y0 = 168;
  g.font = '17px sans-serif';
  g.textAlign = 'left';
  g.fillStyle = '#8a94a0';
  g.fillText('POS', x0, y0);
  g.fillText('DRIVER', x0 + 70, y0);
  g.fillText('TIME', x0 + 300, y0);
  g.fillText('GAP', x0 + 470, y0);
  race.results.forEach((row, i) => {
    const y = y0 + 30 + i * 34;
    if (row.isPlayer) {
      g.fillStyle = 'rgba(255,207,61,0.14)';
      g.fillRect(x0 - 12, y - 22, 660, 30);
    }
    g.fillStyle = row.isPlayer ? '#ffcf3d' : '#fff';
    g.fillText(String(row.pos), x0, y);
    g.fillStyle = row.color;
    g.fillRect(x0 + 46, y - 12, 12, 12);
    g.fillStyle = row.isPlayer ? '#ffcf3d' : '#e8e8e8';
    g.fillText(row.name, x0 + 70, y);
    g.fillText(formatTime(row.time), x0 + 300, y);
    g.fillStyle = '#b9c4d0';
    g.fillText(row.pos === 1 ? '—' : `+${row.gap.toFixed(3)}`, x0 + 470, y);
  });
  g.fillStyle = '#8a94a0';
  g.font = '15px sans-serif';
  g.textAlign = 'center';
  g.fillText('R restart · T change track · Esc menu', VIEW_W / 2, y0 + 30 + 8 * 34 + 24);
}

export function drawPause(g) {
  g.fillStyle = 'rgba(8,10,14,0.66)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.fillStyle = '#fff';
  g.font = 'bold 48px sans-serif';
  g.textAlign = 'center';
  g.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
  g.fillStyle = '#b9c4d0';
  g.font = '18px sans-serif';
  g.fillText('P resume · R restart · Esc menu', VIEW_W / 2, VIEW_H / 2 + 30);
}
