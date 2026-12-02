[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/NathaniaQuentin/racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/NathaniaQuentin/racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Meridian Rush — Racing Game

A complete original top-down racing game for the [make.fun bounty](https://make.fun/bounty/best-racing-game-20261202-2000): race a three-circuit championship against three rival drivers who each drive differently, brake early for the corners that reward it, spend race credits on engine, tyre and nitro upgrades in the Garage, and unlock the next circuit by winning.

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and open http://localhost:8080). No build step, no network, everything is self-contained.

| Key | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake & reverse |
| ← → / A D | Steer |
| Shift | Nitro boost |
| P | Pause · M | Mute |
| Mouse | Pick a circuit, buy upgrades, navigate menus |

Win a circuit to unlock the next one: Harbor Loop, then Canyon Switchbacks, then the night street circuit Neon Docks. Every finish pays credits (120 for a win) and championship points (25 / 18 / 15 / 12); credits buy three levels each of Engine, Tyres and Nitro Kit. The rivals — Vex (top speed), Koda (punch off the line) and Nyx (grip) — brake for corners, hold their own racing lines, and stay close all race thanks to a gentle rubber band. Drift hard through a corner and you will see the skid marks and hear the tyres; run wide onto the grass and the car bogs down.

## What is inside

- `game/` — the playable game as static files: `index.html` plus ES modules under `game/src/` — track spline geometry, car physics, rival AI, career progression, synthesized Web Audio sound, input, canvas rendering, menus, and the deterministic screenshot stager.
- `main.ts` — the Node 22 hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `screenshots/` — real renders of the game's own code: the full circuit mid-race, the countdown start, a drift overtake, and the results screen.
- `vendor/makefun-game.ts` — the kit's library, unchanged.

## Screenshots

![Full circuit mid-race](screenshots/1-race.jpg)
![The countdown start](screenshots/2-countdown.jpg)
![Drift overtake](screenshots/3-drift.jpg)
![Results and progression](screenshots/4-results.jpg)

## License

MIT — see [LICENSE](LICENSE).
