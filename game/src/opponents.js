// The rival drivers: each follows a racing line a little ahead of its nose,
// brakes for the corner it can see coming, and keeps a personal lane offset,
// so the three rivals drive differently and the field stays close.

import { clamp, curvatureAt, pointAt, wrapAngle } from './track.js';

/**
 * Make the AI state for one rival: a fixed lane offset (its racing line),
 * a small wobble so it never looks glued to the centre, and a skill value
 * that decides how late it brakes.
 */
export function makeDriver(car, seed) {
  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  return {
    car,
    lane: (rand() - 0.5) * 70,
    wobblePhase: rand() * Math.PI * 2,
    // 0.9..1.0: how much of the car's pace the driver actually uses.
    pace: 0.9 + rand() * 0.1,
    brakeSkill: 0.85 + rand() * 0.15,
  };
}

/**
 * Drive one rival for a step. Returns the same input shape stepCar takes:
 * { steer, throttle, brake, nitro }. `race` carries the player car (for a
 * gentle rubber band) and the clock, so a rival that falls far behind picks
 * up a little pace and one that escapes is reeled in.
 */
export function aiControl(driver, track, race, dt) {
  const car = driver.car;
  const lookAhead = 60 + Math.abs(car.speed) * 0.55;
  const wobble = Math.sin(race.time * 0.7 + driver.wobblePhase) * 12;
  const target = pointAt(track, car.s + lookAhead);
  const nx = Math.cos(target.angle + Math.PI / 2);
  const ny = Math.sin(target.angle + Math.PI / 2);
  const tx = target.x + nx * (driver.lane + wobble);
  const ty = target.y + ny * (driver.lane + wobble);
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const angleDiff = wrapAngle(wantAngle - car.heading);
  const steer = clamp(angleDiff * 2.2, -1, 1);

  // Corner speed: look at the bend 140 units ahead and slow for it, the
  // tighter the bend the slower. A car can hold lateral acceleration a_lat,
  // so the cornering speed is sqrt(a_lat / curvature); good drivers brake
  // later because they trust more lateral grip.
  const bend = Math.abs(curvatureAt(track, car.s + 140));
  let targetSpeed = car.topSpeed * driver.pace;
  if (bend > 0.0004) {
    const lateralGrip = 650 + 450 * driver.brakeSkill;
    targetSpeed = Math.min(targetSpeed, Math.sqrt(lateralGrip / bend));
  }

  // Rubber band: a rival more than a lap-quarter behind the player gains a
  // little pace; one far ahead loses a little, so the field stays close.
  if (race && race.player) {
    const gap = race.player.s - car.s + (race.player.lap - car.lap) * track.length;
    if (gap > track.length * 0.25) targetSpeed *= 1.07;
    else if (gap < -track.length * 0.25) targetSpeed *= 0.96;
  }

  // If the car is pointing the wrong way (spun or stuck), reverse out of it.
  if (Math.abs(angleDiff) > 2.2 && Math.abs(car.speed) < 60) {
    return { steer: -steer, throttle: 0, brake: 1, nitro: false };
  }
  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 25 ? 1 : 0;
  // Save the nitro for the straights, like a real driver would.
  const nitro = bend < 0.0004 && car.speed > 200 && car.nitro > 30;
  return { steer, throttle, brake, nitro };
}
