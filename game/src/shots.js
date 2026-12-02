// The screenshot scenes behind ?shot=menu|countdown|race|results. Each one
// plays the real rules forward from a fresh race for a fixed time, steered by
// the same rival AI that drives the player in a staged scene, so the frame is
// what a short game really looks like and the same scene always gives the
// same frame. Nothing here is a mock: the cars, laps and results are real.

import { STEP } from './config.js';
import { raceProgress, stepCar, updateLap } from './car.js';
import { aiControl } from './opponents.js';
import { settleRace } from './progression.js';

/** One simulation step of a staged race: all four cars, lap bookkeeping, marks. */
function stepStaged(game, dt) {
  const race = game.race;
  race.time += dt;
  for (const car of game.cars) {
    const driver = car === game.player
      ? game.playerDriver
      : game.drivers.find((d) => d.car === car);
    const ctrl = aiControl(driver, game.track, { player: game.player, time: race.time }, dt);
    const events = stepCar(car, ctrl, game.track, dt);
    if (events.skidding) {
      const backX = car.x - Math.cos(car.heading) * 16;
      const backY = car.y - Math.sin(car.heading) * 16;
      if (Math.hypot(backX - car.lastMarkX, backY - car.lastMarkY) >= 16) {
        car.lastMarkX = backX;
        car.lastMarkY = backY;
        game.marks.push({ x: backX, y: backY, angle: car.heading, life: 1 });
        if (game.marks.length > 600) game.marks.splice(0, game.marks.length - 600);
      }
    }
    updateLap(car, game.track, race.time, race.totalLaps);
  }
  const finished = game.cars.filter((c) => c.finished).sort((a, b) => a.finishTime - b.finishTime);
  const racing = game.cars.filter((c) => !c.finished)
    .sort((a, b) => raceProgress(b, game.track) - raceProgress(a, game.track));
  race.positions = [...finished, ...racing];
}

/**
 * Run a staged race forward until the whole field finishes, or 8 seconds
 * after the player finishes, or the cap is hit — so the results table shows
 * real times for every car.
 */
function runToFinish(game) {
  const cap = 300;
  let playerFinishAt = null;
  while (game.race.time < cap) {
    stepStaged(game, STEP);
    if (game.player.finished && playerFinishAt === null) playerFinishAt = game.race.time;
    if (game.cars.every((c) => c.finished)) break;
    if (playerFinishAt !== null && game.race.time >= playerFinishAt + 8) break;
  }
}

/**
 * Stage a scene on `game` (which startRace built): menu needs nothing, the
 * countdown sits on "3", the race is mid-lap on an overview camera, and the
 * results show a real finished race.
 */
export function stageShot(name, game, startRace) {
  if (name === 'menu') return;
  if (name === 'countdown') {
    startRace('harbor');
    game.countdown = 2.4;
    game.screen = 'countdown';
    // The overview shows the whole grid under the countdown number.
    game.cameraMode = 'overview';
    return;
  }
  if (name === 'race') {
    startRace('harbor');
    game.race.started = true;
    game.screen = 'race';
    game.cameraMode = 'overview';
    for (let i = 0; i < 20 / STEP; i += 1) stepStaged(game, STEP);
    return;
  }
  if (name === 'drift') {
    // A later, closer chase shot: the field mid-corner, the player sliding.
    startRace('harbor');
    game.race.started = true;
    game.screen = 'race';
    game.cameraMode = 'follow';
    for (let i = 0; i < 40 / STEP; i += 1) stepStaged(game, STEP);
    return;
  }
  if (name === 'results') {
    startRace('harbor');
    game.race.started = true;
    game.screen = 'race';
    runToFinish(game);
    const order = [...game.race.positions];
    const settled = settleRace(game.career, game.trackDef.id, order.map((c) => c.spec));
    const bestLap = game.player.lapTimes.length > 0 ? Math.min(...game.player.lapTimes) : null;
    game.result = {
      order: order.map((c) => ({ spec: c.spec, time: c.finished ? c.finishTime : null })),
      playerPosition: order.indexOf(game.player) + 1,
      credits: settled.credits,
      unlocked: settled.unlocked,
      trackName: game.trackDef.name,
      totalLaps: game.race.totalLaps,
      raceTime: game.race.time,
      bestLap,
    };
    game.screen = 'results';
    return;
  }
  // Any other name stages the title screen.
}
