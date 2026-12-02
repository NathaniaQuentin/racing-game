// One race car: its state on the track and the arcade physics step.
// Steering bites harder the faster the car goes, braking early into a corner
// keeps speed up, and grass punishes you: go wide and the car bogs down.

import { clamp, nearestTrack, pointAt, wrapAngle, wrapDistance } from './track.js';
import { NITRO } from './config.js';

/** Car body size in world units (length x width). */
export const CAR_LENGTH = 46;
export const CAR_WIDTH = 22;

/**
 * Make a car for a grid slot. `spec` is a row of CARS in config.js, `upgrades`
 * are the player's garage levels ({ engine, tyres, nitro }) and only apply to
 * the player's car. `slot` is the grid position (0 is pole).
 */
export function makeCar(spec, upgrades, slot, track) {
  const up = upgrades || { engine: 0, tyres: 0, nitro: 0 };
  const engineBoost = spec.isPlayer ? 1 + 0.06 * up.engine : 1;
  const accelBoost = spec.isPlayer ? 1 + 0.05 * up.engine : 1;
  const gripBoost = spec.isPlayer ? 1 + 0.08 * up.tyres : 1;
  const nitroTank = spec.isPlayer ? NITRO.tank * (1 + 0.25 * up.nitro) : NITRO.tank;
  // Grid: two columns behind the start line, staggered by slot.
  const back = 30 + Math.floor(slot / 2) * 62;
  const side = slot % 2 === 0 ? -26 : 26;
  const start = pointAt(track, track.length - back);
  const nx = Math.cos(start.angle + Math.PI / 2);
  const ny = Math.sin(start.angle + Math.PI / 2);
  return {
    spec,
    upgrades: up,
    slot,
    x: start.x + nx * side,
    y: start.y + ny * side,
    heading: start.angle,
    speed: 0,
    // Lateral slide velocity, for drift feel and skid marks.
    slide: 0,
    s: wrapDistance(track.length - back, track.length),
    index: start.index,
    dist: 0,
    lap: 1,
    passedMid: false,
    // The grid sits just behind the line, so the first crossing is the race
    // start, not a completed lap: it only starts the lap clock.
    crossedStartOnce: false,
    finished: false,
    finishTime: 0,
    lapTimes: [],
    lapStart: 0,
    offTrack: false,
    drifting: false,
    // Last skid-mark position, so marks are spaced along the slide, not piled up.
    lastMarkX: -1e9,
    lastMarkY: -1e9,
    nitro: nitroTank,
    nitroMax: nitroTank,
    nitroActive: false,
    topSpeed: spec.topSpeed * engineBoost,
    accel: spec.accel * accelBoost,
    grip: spec.grip * gripBoost,
    handling: spec.handling,
    steerVisual: 0,
  };
}

/**
 * One physics step. `input` is { steer (-1..1), throttle (0..1), brake (0..1),
 * nitro (bool) }. Returns events the race loop turns into effects:
 * { skidding, offTrack, nitro }.
 */
export function stepCar(car, input, track, dt) {
  const events = { skidding: false, offTrack: false, nitro: false };
  const steer = clamp(input.steer || 0, -1, 1);
  const throttle = clamp(input.throttle || 0, 0, 1);
  const brake = clamp(input.brake || 0, 0, 1);

  // Nitro: a held boost that drains the tank and lifts top speed.
  car.nitroActive = false;
  let topSpeed = car.topSpeed;
  if (input.nitro && car.nitro > 0 && car.speed > 40) {
    car.nitro = Math.max(0, car.nitro - NITRO.drain * dt);
    topSpeed = car.topSpeed * NITRO.boostTop;
    car.nitroActive = true;
    events.nitro = true;
  } else {
    car.nitro = Math.min(car.nitroMax, car.nitro + NITRO.regen * dt);
  }

  // Longitudinal: accelerate, brake, reverse, drag.
  if (throttle > 0) {
    const boost = car.nitroActive ? NITRO.boostAccel : 1;
    car.speed += car.accel * boost * throttle * dt;
  }
  if (brake > 0) {
    if (car.speed > 5) car.speed -= 620 * brake * dt;
    else car.speed -= 180 * brake * dt; // reversing
  }
  car.speed -= car.speed * 0.28 * dt; // rolling drag
  if (car.speed > topSpeed) car.speed = Math.max(topSpeed, car.speed - 500 * dt);
  if (car.speed < -130) car.speed = -130;

  // Steering: bites with speed, scaled by grip and handling. Hard steering at
  // speed breaks the rear loose: the car slides sideways and leaves marks.
  const speedFactor = clamp(Math.abs(car.speed) / 200, 0, 1);
  const turnRate = steer * 2.7 * speedFactor * car.grip * car.handling;
  car.heading += turnRate * dt * (car.speed >= 0 ? 1 : -1);
  car.steerVisual = steer;
  const hardTurn = Math.abs(steer) > 0.55 && Math.abs(car.speed) > 170;
  const targetSlide = hardTurn ? steer * 150 * speedFactor : 0;
  car.slide += (targetSlide - car.slide) * Math.min(1, 6 * dt);
  car.drifting = hardTurn && Math.abs(car.slide) > 40;
  if (car.drifting) events.skidding = true;

  // Move: forward speed plus the lateral slide, then damp the slide.
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const px = -fy;
  const py = fx;
  car.x += (fx * car.speed + px * car.slide) * dt;
  car.y += (fy * car.speed + py * car.slide) * dt;
  car.slide *= Math.max(0, 1 - 3.2 * dt);

  // Where are we on the track? Off the asphalt the car bogs down and rattles.
  const near = nearestTrack(track, car.x, car.y, car.index);
  car.s = near.s;
  car.index = near.index;
  car.dist = near.dist;
  car.offTrack = near.dist > track.roadWidth / 2 + 8;
  if (car.offTrack) {
    events.offTrack = true;
    car.speed *= Math.max(0, 1 - 1.5 * dt);
    if (car.speed > 150) car.speed = Math.max(150, car.speed - 260 * dt);
  }
  return events;
}

/**
 * Advance lap bookkeeping after a step. `raceTime` is the race clock in
 * seconds. Returns 'lap' when a lap is completed, 'finish' when the race is
 * done, else null. The start line only counts after the mid-track checkpoint,
 * so cutting the line backwards cannot fake a lap.
 */
export function updateLap(car, track, raceTime, totalLaps) {
  if (car.finished) return null;
  if (car.s > track.length * 0.5) car.passedMid = true;
  // s wraps from near the lap length back to near 0 when crossing the line.
  if (car.passedMid && car.s < track.length * 0.15 && car.prevS > track.length * 0.85) {
    car.passedMid = false;
    if (!car.crossedStartOnce) {
      // The start of the race: the grid is behind the line, so this crossing
      // starts the lap clock instead of completing a lap.
      car.crossedStartOnce = true;
      car.lapStart = raceTime;
      car.prevS = car.s;
      return null;
    }
    car.lapTimes.push(raceTime - car.lapStart);
    car.lapStart = raceTime;
    car.lap += 1;
    if (car.lap > totalLaps) {
      car.finished = true;
      car.finishTime = raceTime;
      return 'finish';
    }
    return 'lap';
  }
  car.prevS = car.s;
  return null;
}

/** Total race progress, for positions: laps completed plus distance along the lap. */
export function raceProgress(car, track) {
  const lap = Math.min(car.lap, 99);
  return (lap - 1) * track.length + car.s;
}

/** Reset a car to the grid for a fresh race on a (possibly new) track. */
export function resetCarToGrid(car, slot, track) {
  const fresh = makeCar(car.spec, car.upgrades || { engine: 0, tyres: 0, nitro: 0 }, slot, track);
  Object.assign(car, fresh);
}
