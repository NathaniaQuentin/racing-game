// Everything on screen: the circuit and its kerbs, the cars, skid marks and
// dust, the race HUD with its lap counter and speed readout, the menus and
// the results screen. All drawing happens in a fixed 1280x720 logical space
// that the canvas scales to the window.

import { FONT, PALETTE } from './config.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';
import { clamp } from './track.js';

/** The logical screen every layout in the game is drawn in. */
export const VIEW = { width: 1280, height: 720 };

/** Make the renderer for a canvas: it keeps the canvas at the window size and scales the logical view onto it. */
export function makeRenderer(canvas) {
  const renderer = { canvas, ctx: canvas.getContext('2d'), scale: 1, offsetX: 0, offsetY: 0 };
  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w;
    canvas.height = h;
    renderer.scale = Math.min(w / VIEW.width, h / VIEW.height);
    renderer.offsetX = (w - VIEW.width * renderer.scale) / 2;
    renderer.offsetY = (h - VIEW.height * renderer.scale) / 2;
  };
  window.addEventListener('resize', resize);
  resize();
  return renderer;
}

/** Convert a client (mouse) position into logical view coordinates. */
export function toLogical(renderer, clientX, clientY) {
  return {
    x: (clientX - renderer.offsetX) / renderer.scale,
    y: (clientY - renderer.offsetY) / renderer.scale,
  };
}

/** Begin a frame: clear to the panel colour and set the logical transform. */
export function beginFrame(renderer) {
  const { ctx, canvas } = renderer;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b0e14';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(renderer.scale, 0, 0, renderer.scale, renderer.offsetX, renderer.offsetY);
}

/** A camera: { x, y, zoom } centred on the world point (x, y). */
export function followCamera(car) {
  return { x: car.x, y: car.y, zoom: 0.82 };
}

/** A camera that fits the whole circuit on screen: the overview shot. */
export function overviewCamera(track) {
  const b = track.bounds;
  const pad = 90;
  const zoom = Math.min(
    (VIEW.width - 40) / (b.maxX - b.minX + pad * 2),
    (VIEW.height - 40) / (b.maxY - b.minY + pad * 2),
  );
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, zoom };
}

/** Apply a camera transform to the context (world space from here on). */
export function applyCamera(ctx, camera) {
  ctx.setTransform(
    1, 0, 0, 1, 0, 0,
  );
  ctx.translate(VIEW.width / 2, VIEW.height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
}

/** Draw a rounded rectangle path. */
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draw the grass, runoff and the road itself, with kerbs on the tight bends. */
export function drawTrack(ctx, track) {
  const { points, def } = track;
  const half = track.roadWidth / 2;
  // Grass base, generously larger than the circuit so the camera never
  // shows the void beyond the world at the track's edges.
  ctx.fillStyle = def.grass;
  ctx.fillRect(-1200, -1200, 4000, 3400);
  // Mown stripes across the grass, for a sense of scale at speed.
  ctx.fillStyle = def.grassDark;
  for (let y = -1100; y < 2100; y += 160) {
    ctx.fillRect(-1200, y, 4000, 80);
  }
  // Runoff sand outside the road.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  ctx.closePath();
  ctx.strokeStyle = def.sand;
  ctx.lineWidth = track.roadWidth + 56;
  ctx.stroke();
  // Kerbs: red and white dashes hugging the road edge, wide enough to read.
  ctx.strokeStyle = PALETTE.kerbRed;
  ctx.lineWidth = track.roadWidth + 22;
  ctx.setLineDash([26, 26]);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.kerbWhite;
  ctx.lineWidth = track.roadWidth + 22;
  ctx.setLineDash([26, 26]);
  ctx.lineDashOffset = 26;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  // Asphalt.
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = track.roadWidth;
  ctx.stroke();
  // Centre dashes.
  ctx.strokeStyle = PALETTE.centreDash;
  ctx.lineWidth = 4;
  ctx.setLineDash([28, 34]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Edge lines.
  ctx.strokeStyle = PALETTE.edgeLine;
  ctx.lineWidth = 3;
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  ctx.closePath();
  ctx.stroke();
  // The start/finish line: a checkered band across the road at s = 0.
  drawStartLine(ctx, track);
}

/** The checkered start/finish band at the track's s = 0. */
function drawStartLine(ctx, track) {
  const p = track.points[0];
  const q = track.points[1];
  const angle = Math.atan2(q[1] - p[1], q[0] - p[0]);
  const half = track.roadWidth / 2;
  const nx = Math.cos(angle + Math.PI / 2);
  const ny = Math.sin(angle + Math.PI / 2);
  const squares = 8;
  const sq = track.roadWidth / squares;
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < squares; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f2efe6' : '#141414';
      const cx = p[0] - nx * half + nx * col * sq + Math.cos(angle) * row * 9;
      const cy = p[1] - ny * half + ny * col * sq + Math.sin(angle) * row * 9;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillRect(0, 0, 9, sq);
      ctx.restore();
    }
  }
}

/** Skid marks left by drifting cars, fading as they age. */
export function drawMarks(ctx, marks) {
  for (const m of marks) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);
    ctx.fillStyle = `rgba(20, 20, 24, ${0.4 * m.life})`;
    ctx.fillRect(-9, -8, 18, 3);
    ctx.fillRect(-9, 5, 18, 3);
    ctx.restore();
  }
}

/** Smoke, dust and nitro flames. */
export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life, 0, 1) * 0.8;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** One car, drawn from above: shadow, body, windshield, wing, wheels, number. */
export function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Soft shadow, offset down-right.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(4, 5, CAR_LENGTH / 2, CAR_WIDTH / 2, car.heading, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.heading);
  // Wheels, turned a touch with the steering.
  ctx.fillStyle = '#141414';
  const steer = clamp(car.steerVisual, -1, 1) * 0.35;
  for (const [wx, wy] of [[13, -11], [13, 11], [-13, -11], [-13, 11]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (wx > 0) ctx.rotate(steer);
    ctx.fillRect(-6, -3.5, 12, 7);
    ctx.restore();
  }
  // Body: a rounded wedge with a nose stripe.
  ctx.fillStyle = car.spec.color;
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 8);
  ctx.fill();
  ctx.strokeStyle = car.spec.dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = car.spec.dark;
  ctx.fillRect(2, -CAR_WIDTH / 2 + 2, 8, CAR_WIDTH - 4);
  // Windshield and rear window.
  ctx.fillStyle = '#101826';
  roundRect(ctx, 4, -8, 12, 16, 3);
  ctx.fill();
  roundRect(ctx, -16, -8, 7, 16, 3);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = car.spec.dark;
  ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 2, 5, CAR_WIDTH + 4);
  // Driver number on the roof.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px ' + FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.slot + 1), -4, 0);
  // The player's car gets a gold ring, so it is findable at a glance.
  if (isPlayer) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, CAR_LENGTH / 2 + 6, CAR_WIDTH / 2 + 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Nitro flame behind the car.
  if (car.nitroActive) {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(-CAR_LENGTH / 2 - 2, -7);
    ctx.lineTo(-CAR_LENGTH / 2 - 20 - Math.random() * 10, 0);
    ctx.lineTo(-CAR_LENGTH / 2 - 2, 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(-CAR_LENGTH / 2 - 2, -4);
    ctx.lineTo(-CAR_LENGTH / 2 - 12 - Math.random() * 8, 0);
    ctx.lineTo(-CAR_LENGTH / 2 - 2, 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** A dark panel with a thin edge, for HUD cards and menus. */
export function drawPanel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = alpha === undefined ? PALETTE.hudPanel : `rgba(12, 16, 24, ${alpha})`;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** A clickable-looking button; `hover` brightens it. */
export function drawButton(ctx, b, hover) {
  ctx.fillStyle = hover ? '#1f6f7d' : '#12303a';
  roundRect(ctx, b.x, b.y, b.w, b.h, 10);
  ctx.fill();
  ctx.strokeStyle = hover ? PALETTE.accent : PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold ${b.small ? 15 : 19}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  if (b.sub) {
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText(b.sub, b.x + b.w / 2, b.y + b.h - 14);
  }
}

/** The in-race HUD: lap counter, position, speed readout, nitro, minimap. */
export function drawHUD(ctx, race, player, cars, track) {
  const speedKmh = Math.round(Math.abs(player.speed) * 0.8);
  // Lap counter, top left.
  drawPanel(ctx, 16, 14, 210, 64, 0.78);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('LAP', 32, 38);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillText(`${Math.min(player.lap, race.totalLaps)} / ${race.totalLaps}`, 32, 66);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `13px ${FONT}`;
  ctx.fillText(race.trackDef.name.toUpperCase(), 130, 38);
  // Position, top centre.
  const pos = race.positions.indexOf(player) + 1;
  drawPanel(ctx, VIEW.width / 2 - 90, 14, 180, 64, 0.78);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 30px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(ordinal(pos), VIEW.width / 2, 60);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `13px ${FONT}`;
  ctx.fillText('POSITION', VIEW.width / 2, 34);
  // Speed readout, top right — big, so it reads when shrunk.
  drawPanel(ctx, VIEW.width - 226, 14, 210, 64, 0.78);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 34px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${speedKmh}`, VIEW.width - 66, 62);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `bold 14px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('km/h', VIEW.width - 58, 62);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `13px ${FONT}`;
  ctx.fillText('SPEED', VIEW.width - 210, 38);
  // Nitro bar, bottom left.
  drawPanel(ctx, 16, VIEW.height - 58, 240, 42, 0.78);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('NITRO  [SHIFT]', 30, VIEW.height - 34);
  ctx.fillStyle = '#12303a';
  roundRect(ctx, 118, VIEW.height - 42, 120, 12, 6);
  ctx.fill();
  ctx.fillStyle = player.nitro > 25 ? '#38bdf8' : '#f97316';
  if (player.nitro > 0) {
    roundRect(ctx, 118, VIEW.height - 42, 120 * (player.nitro / player.nitroMax), 12, 6);
    ctx.fill();
  }
  // Race clock, bottom centre.
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(formatTime(race.time), VIEW.width / 2, VIEW.height - 26);
  drawMinimap(ctx, track, cars, player);
}

/** The minimap: the circuit outline with a dot per car, bottom right. */
export function drawMinimap(ctx, track, cars, player) {
  const w = 210;
  const h = 130;
  const x = VIEW.width - w - 16;
  const y = VIEW.height - h - 16;
  drawPanel(ctx, x, y, w, h, 0.72);
  const b = track.bounds;
  const scale = Math.min((w - 24) / (b.maxX - b.minX), (h - 24) / (b.maxY - b.minY));
  const ox = x + 12 + ((w - 24) - (b.maxX - b.minX) * scale) / 2;
  const oy = y + 12 + ((h - 24) - (b.maxY - b.minY) * scale) / 2;
  const map = (wx, wy) => [ox + (wx - b.minX) * scale, oy + (wy - b.minY) * scale];
  ctx.strokeStyle = '#8b93a3';
  ctx.lineWidth = 3;
  ctx.beginPath();
  track.points.forEach((p, i) => {
    const [mx, my] = map(p[0], p[1]);
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of cars) {
    const [mx, my] = map(car.x, car.y);
    ctx.fillStyle = car.spec.color;
    ctx.beginPath();
    ctx.arc(mx, my, car === player ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car === player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

/** Big centre banner text (countdown, FINAL LAP, FINISH). */
export function drawBanner(ctx, text, sub, color) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 84px ${FONT}`;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = color || PALETTE.hudText;
  ctx.fillText(text, VIEW.width / 2, VIEW.height / 2 - 20);
  ctx.shadowBlur = 0;
  if (sub) {
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(sub, VIEW.width / 2, VIEW.height / 2 + 44);
  }
  ctx.restore();
}

/** "1st", "2nd", "3rd", "4th". */
export function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

/** Format seconds as M:SS.mmm. */
export function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}
