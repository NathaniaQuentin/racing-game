// The career: credits earned per race, garage upgrades bought with them,
// tracks unlocked by winning, and a championship points table across all
// three circuits. Saved in the browser between visits, in memory otherwise.

import { CARS, CREDITS, POINTS, TRACKS, UPGRADES, SAVE_KEY } from './config.js';

/** A fresh career: only Harbor Loop open, no credits, no upgrades. */
export function freshCareer() {
  return {
    credits: 0,
    upgrades: { engine: 0, tyres: 0, nitro: 0 },
    unlocked: ['harbor'],
    // Championship points per driver id, across the whole season.
    points: { azzura: 0, vex: 0, koda: 0, nyx: 0 },
    racesWon: 0,
    racesRun: 0,
    bestLap: {},
  };
}

/** Load the saved career, or start fresh when there is none or it is broken. */
export function loadCareer() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return freshCareer();
    const saved = JSON.parse(raw);
    const career = freshCareer();
    if (typeof saved.credits === 'number') career.credits = saved.credits;
    if (saved.upgrades) {
      for (const u of UPGRADES) {
        const level = saved.upgrades[u.id];
        if (typeof level === 'number') career.upgrades[u.id] = Math.max(0, Math.min(3, level));
      }
    }
    if (Array.isArray(saved.unlocked)) {
      career.unlocked = saved.unlocked.filter((id) => TRACKS.some((t) => t.id === id));
      if (!career.unlocked.includes('harbor')) career.unlocked.unshift('harbor');
    }
    if (saved.points) {
      for (const c of CARS) {
        if (typeof saved.points[c.id] === 'number') career.points[c.id] = saved.points[c.id];
      }
    }
    if (typeof saved.racesWon === 'number') career.racesWon = saved.racesWon;
    if (typeof saved.racesRun === 'number') career.racesRun = saved.racesRun;
    if (saved.bestLap) career.bestLap = saved.bestLap;
    return career;
  } catch {
    return freshCareer();
  }
}

/** Save the career. A browser that refuses storage just keeps it in memory. */
export function saveCareer(career) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(career));
  } catch {
    // Private mode or storage off: the career still works for this visit.
  }
}

/** Is this track open to race on? */
export function isUnlocked(career, trackId) {
  return career.unlocked.includes(trackId);
}

/** Price of the next level of an upgrade, or null when it is maxed out. */
export function upgradeCost(upgradeId, career) {
  const def = UPGRADES.find((u) => u.id === upgradeId);
  if (!def) return null;
  const level = career.upgrades[upgradeId] || 0;
  if (level >= def.costs.length) return null;
  return def.costs[level];
}

/** Buy the next level of an upgrade. Returns true when the purchase landed. */
export function buyUpgrade(career, upgradeId) {
  const cost = upgradeCost(upgradeId, career);
  if (cost === null || career.credits < cost) return false;
  career.credits -= cost;
  career.upgrades[upgradeId] += 1;
  saveCareer(career);
  return true;
}

/**
 * Settle a finished race: credits and championship points for every driver,
 * the winner unlocks the next track, best laps are remembered. Returns the
 * player's credit haul and whether a new track opened.
 */
export function settleRace(career, trackId, order) {
  // order is the finishing order of car specs, best first.
  let playerCredits = 0;
  let unlocked = null;
  order.forEach((spec, i) => {
    career.points[spec.id] = (career.points[spec.id] || 0) + (POINTS[i] || 0);
    if (spec.isPlayer) playerCredits = CREDITS[i] || 0;
  });
  career.racesRun += 1;
  if (order[0] && order[0].isPlayer) {
    career.racesWon += 1;
    const index = TRACKS.findIndex((t) => t.id === trackId);
    const next = TRACKS[index + 1];
    if (next && !career.unlocked.includes(next.id)) {
      career.unlocked.push(next.id);
      unlocked = next;
    }
  }
  career.credits += playerCredits;
  saveCareer(career);
  return { credits: playerCredits, unlocked };
}

/** Championship standings, best first: [{ spec, points }]. */
export function standings(career) {
  return CARS.map((spec) => ({ spec, points: career.points[spec.id] || 0 }))
    .sort((a, b) => b.points - a.points);
}
