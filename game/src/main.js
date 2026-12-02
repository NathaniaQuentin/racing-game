// Meridian Rush: the game loop, the screen state machine (title, garage,
// standings, countdown, race, results), lap and position bookkeeping, and
// the particles and skid marks that make speed visible.

import { CARS, LAPS, STEP, TRACKS } from './config.js';
import { buildTrack, clamp } from './track.js';
import { makeCar, raceProgress, resetCarToGrid, stepCar, updateLap } from './car.js';
import { aiControl, makeDriver } from './opponents.js';
import { buyUpgrade, loadCareer, settleRace } from './progression.js';
import { makeSound } from './audio.js';
import { driveInput, endFrame, heldAny, KEYS, makeInput, pressedAny } from './input.js';
import {
  applyCamera, beginFrame, drawBanner, drawCar, drawHUD, drawMarks,
  drawParticles, drawTrack, followCamera, makeRenderer, overviewCamera,
  toLogical, VIEW,
} from './render.js';
import { buttonAt, drawGarage, drawResults, drawStandings, drawTitle } from './ui.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = makeRenderer(canvas);
const input = makeInput();
const sound = makeSound();

/** The whole game state, in one object. */
const game = {
  screen: 'title',
  career: loadCareer(),
  selectedTrack: 'harbor',
  trackDef: TRACKS[0],
  track: null,
  cars: [],
  drivers: [],
  player: null,
  playerDriver: null,
  race: null,
  marks: [],
  particles: [],
  cameraMode: 'follow',
  countdown: 0,
  countdownShown: 4,
  banner: null,
  bannerUntil: 0,
  result: null,
  resultAt: 0,
  mouse: { x: -1, y: -1 },
  buttons: [],
  frozen: false,
  shot: null,
};

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

/** Build a fresh race on a track: grid the four cars, reset the clock. */
export function startRace(trackId) {
  const def = TRACKS.find((t) => t.id === trackId) || TRACKS[0];
  game.trackDef = def;
  game.track = buildTrack(def);
  game.cars = [];
  game.drivers = [];
  // Grid order: rivals ahead, the player at the back — overtaking is the fun.
  const grid = [CARS[1], CARS[2], CARS[3], CARS[0]];
  grid.forEach((spec, slot) => {
    const car = makeCar(spec, game.career.upgrades, slot, game.track);
    car.upgrades = game.career.upgrades;
    game.cars.push(car);
    if (!spec.isPlayer) game.drivers.push(makeDriver(car, slot + 1));
  });
  game.player = game.cars.find((c) => c.spec.isPlayer);
  game.playerDriver = makeDriver(game.player, 7);
  game.race = {
    time: 0,
    totalLaps: def.laps || LAPS,
    trackDef: def,
    positions: [...game.cars],
    started: false,
    over: false,
  };
  game.marks = [];
  game.particles = [];
  game.cameraMode = 'follow';
  game.countdown = 3.0;
  game.countdownShown = 4;
  game.banner = null;
  game.screen = 'countdown';
  sound.countdown();
  announce(`${def.name}. Three, two, one, go.`);
}

/** Positions, best first, by race progress (finished cars by finish time). */
function sortPositions() {
  const finished = game.cars.filter((c) => c.finished).sort((a, b) => a.finishTime - b.finishTime);
  const racing = game.cars.filter((c) => !c.finished)
    .sort((a, b) => raceProgress(b, game.track) - raceProgress(a, game.track));
  game.race.positions = [...finished, ...racing];
}

/** Settle the race into the career and show the results screen. */
function finishRace() {
  const order = [...game.race.positions];
  const settled = settleRace(game.career, game.trackDef.id, order.map((c) => c.spec));
  const playerPosition = order.indexOf(game.player) + 1;
  const bestLap = game.player.lapTimes.length > 0
    ? Math.min(...game.player.lapTimes) : null;
  game.result = {
    order: order.map((c) => ({ spec: c.spec, time: c.finished ? c.finishTime : null })),
    playerPosition,
    credits: settled.credits,
    unlocked: settled.unlocked,
    trackName: game.trackDef.name,
    totalLaps: game.race.totalLaps,
    raceTime: game.race.time,
    bestLap,
  };
  game.screen = 'results';
  sound.fanfare();
  announce(`Race over. You finished ${playerPosition === 1 ? 'first' : `in position ${playerPosition}`}.`);
}

/** Add a skid mark and a puff of smoke at a car's rear wheels. */
function addSkid(car) {
  const backX = car.x - Math.cos(car.heading) * 16;
  const backY = car.y - Math.sin(car.heading) * 16;
  // Space marks out along the slide: one every 16 units, never a piled blob.
  if (Math.hypot(backX - car.lastMarkX, backY - car.lastMarkY) < 16) return;
  car.lastMarkX = backX;
  car.lastMarkY = backY;
  game.marks.push({ x: backX, y: backY, angle: car.heading, life: 1 });
  if (game.marks.length > 400) game.marks.splice(0, game.marks.length - 400);
  game.particles.push({
    x: backX, y: backY,
    vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
    life: 0.6, size: 5 + Math.random() * 5, color: '#cfd4da',
  });
}

/** A puff of dust or grass when a car runs off the asphalt. */
function addDust(car) {
  game.particles.push({
    x: car.x + (Math.random() - 0.5) * 30, y: car.y + (Math.random() - 0.5) * 30,
    vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
    life: 0.7, size: 6 + Math.random() * 6, color: '#b09a6a',
  });
}

let thudCooldown = 0;

/** One fixed simulation step while racing. */
function stepRace(dt) {
  const race = game.race;
  if (race.started) race.time += dt;
  thudCooldown = Math.max(0, thudCooldown - dt);
  for (const car of game.cars) {
    let ctrl;
    if (car === game.player) {
      ctrl = game.shot ? aiControl(game.playerDriver, game.track, { player: game.player, time: race.time }, dt)
        : driveInput(input);
    } else {
      const driver = game.drivers.find((d) => d.car === car);
      ctrl = aiControl(driver, game.track, { player: game.player, time: race.time }, dt);
    }
    if (!race.started) ctrl = { steer: 0, throttle: 0, brake: 1, nitro: false };
    const events = stepCar(car, ctrl, game.track, dt);
    if (events.skidding && race.started) addSkid(car);
    if (events.offTrack && race.started) {
      addDust(car);
      if (car === game.player && thudCooldown <= 0) {
        sound.thud();
        thudCooldown = 0.5;
      }
    }
    const lapEvent = updateLap(car, game.track, race.time, race.totalLaps);
    if (lapEvent === 'lap' && car === game.player) {
      sound.lapChime();
      const next = car.lap;
      game.banner = next === race.totalLaps ? 'FINAL LAP' : `LAP ${next}`;
      game.bannerUntil = race.time + 2;
    }
    if (lapEvent === 'finish' && car === game.player) {
      game.banner = 'FINISH';
      game.bannerUntil = race.time + 3;
      // The results open once every car is home, or 8 seconds after the
      // player finishes, so the table shows real times for the whole field.
      game.resultAt = race.time + 8;
    }
  }
  sortPositions();
  // Fade marks and particles.
  for (const m of game.marks) m.life -= dt * 0.08;
  game.marks = game.marks.filter((m) => m.life > 0);
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  // Engine sound follows the player's speed and slide.
  sound.engine(
    clamp(Math.abs(game.player.speed) / game.player.topSpeed, 0, 1),
    game.player.drifting,
    race.started,
  );
  // The results screen opens once the field is home, or a few seconds after
  // the player finishes, whichever comes first.
  const allHome = game.cars.every((c) => c.finished);
  if (game.player.finished && (allHome || race.time >= game.resultAt) && game.screen === 'race') {
    finishRace();
  }
}

/** The countdown: 3, 2, 1, GO, then the cars are released. */
function stepCountdown(dt) {
  game.countdown -= dt;
  const shown = Math.ceil(game.countdown);
  if (shown !== game.countdownShown && shown >= 1) {
    game.countdownShown = shown;
    game.banner = String(shown);
    game.bannerUntil = 99;
  }
  if (game.countdown <= 0) {
    game.race.started = true;
    game.banner = 'GO!';
    game.bannerUntil = game.race.time + 1;
    game.screen = 'race';
    announce('Go!');
  }
}

/** Handle clicks and keys on the menu screens. */
function stepMenu() {
  const logical = toLogical(renderer, input.mouse.x, input.mouse.y);
  game.mouse = logical;
  for (const click of input.clicks) {
    sound.unlock();
    const p = toLogical(renderer, click.x, click.y);
    const b = buttonAt(game.buttons, p.x, p.y);
    if (!b || b.disabled) continue;
    handleButton(b.id);
  }
  if (game.screen === 'title') {
    if (pressedAny(input, ['ArrowLeft', 'ArrowRight'])) {
      const i = TRACKS.findIndex((t) => t.id === game.selectedTrack);
      const dir = pressedAny(input, ['ArrowRight']) ? 1 : -1;
      const next = TRACKS[(i + dir + TRACKS.length) % TRACKS.length];
      if (next) game.selectedTrack = next.id;
    }
    if (pressedAny(input, KEYS.confirm)) startRace(game.selectedTrack);
    if (pressedAny(input, ['KeyG'])) game.screen = 'garage';
    if (pressedAny(input, ['KeyC'])) game.screen = 'standings';
  }
  if (pressedAny(input, KEYS.mute)) sound.toggleMute();
  if (game.screen === 'results' && pressedAny(input, KEYS.confirm)) startRace(game.trackDef.id);
}

function handleButton(id) {
  if (id === 'back') {
    game.screen = 'title';
    return;
  }
  if (id === 'race') {
    startRace(game.selectedTrack);
    return;
  }
  if (id === 'garage') {
    game.screen = 'garage';
    return;
  }
  if (id === 'standings') {
    game.screen = 'standings';
    return;
  }
  if (id === 'menu') {
    game.screen = 'title';
    return;
  }
  if (id === 'again') {
    startRace(game.trackDef.id);
    return;
  }
  if (id.startsWith('track-')) {
    const trackId = id.slice('track-'.length);
    const track = TRACKS.find((t) => t.id === trackId);
    if (track && game.career.unlocked.includes(trackId)) game.selectedTrack = trackId;
    return;
  }
  if (id.startsWith('buy-')) {
    buyUpgrade(game.career, id.slice('buy-'.length));
  }
}

/** Draw the current screen. */
function render() {
  const { ctx } = renderer;
  beginFrame(renderer);
  if (game.screen === 'title') {
    game.buttons = drawTitle(ctx, game.career, game.selectedTrack, game.mouse);
    return;
  }
  if (game.screen === 'garage') {
    game.buttons = drawGarage(ctx, game.career, game.mouse);
    return;
  }
  if (game.screen === 'standings') {
    game.buttons = drawStandings(ctx, game.career, game.mouse);
    return;
  }
  if (game.screen === 'results' && game.result) {
    game.buttons = drawResults(ctx, game.result, game.career, game.mouse);
    return;
  }
  // Race screens: the world, then the HUD, then any banner.
  const camera = game.cameraMode === 'overview' ? overviewCamera(game.track) : followCamera(game.player);
  ctx.save();
  applyCamera(ctx, camera);
  drawTrack(ctx, game.track);
  drawMarks(ctx, game.marks);
  for (const car of game.cars) drawCar(ctx, car, car === game.player);
  drawParticles(ctx, game.particles);
  ctx.restore();
  drawHUD(ctx, game.race, game.player, game.cars, game.track);
  if (game.screen === 'countdown') {
    const n = Math.ceil(game.countdown);
    drawBanner(ctx, n > 0 ? String(n) : 'GO!', game.trackDef.name, n > 0 ? '#f2c94c' : '#4ade80');
  } else if (game.banner && game.race.time < game.bannerUntil) {
    drawBanner(ctx, game.banner, null, game.banner === 'FINISH' ? '#4ade80' : null);
  }
  if (game.screen === 'paused') {
    ctx.fillStyle = 'rgba(8, 12, 18, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawBanner(ctx, 'PAUSED', 'P to resume  •  M to mute', null);
  }
}

/** The frame loop: fixed-step simulation, then draw. */
let last = performance.now();
let accumulator = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!game.frozen) {
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      if (game.screen === 'countdown') stepCountdown(STEP);
      else if (game.screen === 'race') stepRace(STEP);
    }
    if (game.screen === 'title' || game.screen === 'garage' || game.screen === 'standings' || game.screen === 'results') {
      stepMenu();
    }
    if ((game.screen === 'race' || game.screen === 'countdown' || game.screen === 'paused')
      && pressedAny(input, KEYS.pause)) {
      if (game.screen === 'paused') {
        game.screen = game.pausedFrom || 'race';
      } else {
        game.pausedFrom = game.screen;
        game.screen = 'paused';
        sound.engine(0, false, false);
      }
    }
    if (pressedAny(input, KEYS.mute)) sound.toggleMute();
  }
  render();
  endFrame(input);
  requestAnimationFrame(frame);
}

// A handle for play-testing from the browser console (read-only peeking at
// the race: screen, lap, speed, positions). It changes nothing in the game.
window.__meridian = game;

 // A screenshot scene (?shot=menu|countdown|race|results) stages a real race
// forward and freezes it, so the frame is what the game really looks like.
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName) {
  game.shot = shotName;
  stageShot(shotName, game, startRace);
  if (shotName === 'menu') game.screen = 'title';
  game.frozen = true;
  announce('Meridian Rush screenshot scene.');
} else {
  announce('Meridian Rush. Pick a circuit and race.');
}
requestAnimationFrame(frame);
