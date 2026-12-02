// The menus: their layout (button rectangles in the 1280x720 logical view),
// their drawing, and hit-testing. The race screens live in render.js; this
// file owns everything the player clicks through between races.

import { FONT, PALETTE, TRACKS, UPGRADES } from './config.js';
import { drawButton, drawPanel, formatTime, ordinal, VIEW } from './render.js';
import { isUnlocked, standings, upgradeCost } from './progression.js';

/** Is the logical point (x, y) inside button b? */
export function hitButton(b, x, y) {
  return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}

/** The button under a logical point, or null. */
export function buttonAt(buttons, x, y) {
  for (const b of buttons) {
    if (hitButton(b, x, y)) return b;
  }
  return null;
}

/** Shared chrome for every menu screen: title, credits, and a back button. */
function menuChrome(ctx, title, sub, career, buttons) {
  ctx.fillStyle = '#0d1420';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // A faint racing stripe across the top, for identity.
  ctx.fillStyle = PALETTE.accent;
  ctx.fillRect(0, 0, VIEW.width, 6);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 44px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(title, 60, 92);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `18px ${FONT}`;
  ctx.fillText(sub, 62, 124);
  drawPanel(ctx, VIEW.width - 260, 44, 200, 48, 1);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 22px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`⬡ ${career.credits} credits`, VIEW.width - 160, 76);
  buttons.push({ id: 'back', label: '‹ Back', x: 60, y: VIEW.height - 66, w: 150, h: 44, small: true });
}

/** The title screen: game name, three track cards, and the main buttons. */
export function drawTitle(ctx, career, selectedTrack, mouse) {
  const buttons = [];
  ctx.fillStyle = '#0d1420';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = PALETTE.accent;
  ctx.fillRect(0, 0, VIEW.width, 6);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 76px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('MERIDIAN RUSH', 60, 118);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillText('A THREE-CIRCUIT CHAMPIONSHIP  •  WIN RACES, EARN CREDITS, TUNE YOUR CAR', 62, 152);
  drawPanel(ctx, VIEW.width - 260, 44, 200, 48, 1);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 22px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`⬡ ${career.credits} credits`, VIEW.width - 160, 76);

  // Track cards.
  const cardW = 380;
  const cardH = 210;
  TRACKS.forEach((track, i) => {
    const x = 60 + i * (cardW + 20);
    const y = 190;
    const unlocked = isUnlocked(career, track.id);
    const selected = selectedTrack === track.id;
    ctx.fillStyle = selected ? '#16323e' : PALETTE.panel;
    ctx.strokeStyle = selected ? PALETTE.accent : PALETTE.panelEdge;
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 12);
    ctx.fill();
    ctx.stroke();
    // A tiny sketch of the circuit: its control points joined, scaled to the card.
    ctx.strokeStyle = unlocked ? '#e8e6df' : '#555c66';
    ctx.lineWidth = 5;
    ctx.beginPath();
    track.points.forEach((p, k) => {
      const px = x + 30 + ((p[0] - 150) / 1300) * (cardW - 60);
      const py = y + 24 + ((p[1] - 150) / 750) * 110;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = unlocked ? PALETTE.hudText : '#6b7280';
    ctx.font = `bold 24px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(track.name, x + 24, y + 168);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `14px ${FONT}`;
    ctx.fillText(unlocked ? track.tag : '🔒 Win the previous circuit to unlock', x + 24, y + 192);
    buttons.push({
      id: `track-${track.id}`, label: '', x, y, w: cardW, h: cardH, invisible: true,
    });
  });

  // Main buttons.
  const raceBtn = { id: 'race', label: '▶  RACE', x: 60, y: 440, w: 380, h: 64 };
  const garageBtn = { id: 'garage', label: 'Garage — upgrades', x: 60, y: 520, w: 380, h: 54, small: true };
  const standingsBtn = { id: 'standings', label: 'Championship standings', x: 460, y: 520, w: 380, h: 54, small: true };
  buttons.push(raceBtn, garageBtn, standingsBtn);
  for (const b of buttons) {
    if (b.invisible) continue;
    drawButton(ctx, b, mouse && hitButton(b, mouse.x, mouse.y));
  }
  // Controls, bottom right.
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `15px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('Drive:  ↑ / W accelerate   ↓ / S brake & reverse   ← → steer   SHIFT nitro', 460, 470);
  ctx.fillText('P pause   M mute   Click a track card to pick your circuit', 460, 494);
  ctx.fillText('Beat the field to unlock the next circuit. Credits buy upgrades in the Garage.', 460, 560);
  ctx.fillText('4 laps, 4 cars, 1 champion. Good luck out there.', 460, 584);
  return buttons;
}

/** The garage: three upgrades with level pips and buy buttons. */
export function drawGarage(ctx, career, mouse) {
  const buttons = [];
  menuChrome(ctx, 'Garage', 'Spend race credits on your Azzura SR. Upgrades apply to every race.', career, buttons);
  UPGRADES.forEach((up, i) => {
    const y = 170 + i * 130;
    drawPanel(ctx, 60, y, 1160, 110, 1);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 26px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(up.name, 92, y + 42);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText(up.blurb, 92, y + 74);
    // Level pips.
    const level = career.upgrades[up.id];
    for (let k = 0; k < 3; k += 1) {
      ctx.fillStyle = k < level ? PALETTE.gold : '#2a3444';
      ctx.beginPath();
      ctx.arc(92 + k * 30, y + 96, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    const cost = upgradeCost(up.id, career);
    const buy = {
      id: `buy-${up.id}`,
      label: cost === null ? 'MAXED OUT' : `Buy — ⬡ ${cost}`,
      x: 980, y: y + 28, w: 200, h: 54, small: true,
      disabled: cost === null || career.credits < cost,
    };
    buttons.push(buy);
    ctx.save();
    if (buy.disabled) ctx.globalAlpha = 0.45;
    drawButton(ctx, buy, mouse && hitButton(buy, mouse.x, mouse.y) && !buy.disabled);
    ctx.restore();
  });
  for (const b of buttons) {
    if (b.id === 'back') drawButton(ctx, b, mouse && hitButton(b, mouse.x, mouse.y));
  }
  return buttons;
}

/** The championship table: points per driver across the season so far. */
export function drawStandings(ctx, career, mouse) {
  const buttons = [];
  menuChrome(ctx, 'Championship', 'Points across all three circuits — 25 for a win, 18, 15, 12 behind it.', career, buttons);
  const rows = standings(career);
  drawPanel(ctx, 60, 170, 1160, 380, 1);
  ctx.font = `bold 18px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.fillText('POS', 110, 214);
  ctx.fillText('DRIVER', 200, 214);
  ctx.fillText('CAR', 520, 214);
  ctx.textAlign = 'right';
  ctx.fillText('POINTS', 1140, 214);
  rows.forEach((row, i) => {
    const y = 240 + i * 72;
    ctx.fillStyle = row.spec.isPlayer ? PALETTE.accent : PALETTE.hudText;
    ctx.font = `bold 28px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(ordinal(i + 1), 110, y + 10);
    ctx.fillStyle = row.spec.color;
    ctx.beginPath();
    ctx.arc(168, y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(row.spec.driver + (row.spec.isPlayer ? '  (you)' : ''), 200, y + 10);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText(row.spec.name, 520, y + 8);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 28px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(row.points), 1140, y + 10);
  });
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `16px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`Races run: ${career.racesRun}   •   Wins: ${career.racesWon}`, 92, 600);
  for (const b of buttons) {
    if (b.id === 'back') drawButton(ctx, b, mouse && hitButton(b, mouse.x, mouse.y));
  }
  return buttons;
}

/** The results screen: finishing order, credits earned, unlocks, next steps. */
export function drawResults(ctx, result, career, mouse) {
  const buttons = [];
  ctx.fillStyle = '#0d1420';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = PALETTE.accent;
  ctx.fillRect(0, 0, VIEW.width, 6);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 44px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(result.playerPosition === 1 ? '🏆  YOU WIN!' : 'Race complete', 60, 92);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `18px ${FONT}`;
  ctx.fillText(`${result.trackName}  •  ${result.totalLaps} laps  •  ${formatTime(result.raceTime)}`, 62, 124);
  drawPanel(ctx, 60, 160, 700, 300, 1);
  result.order.forEach((entry, i) => {
    const y = 208 + i * 62;
    ctx.fillStyle = entry.spec.isPlayer ? PALETTE.accent : PALETTE.hudText;
    ctx.font = `bold 26px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(ordinal(i + 1), 100, y + 8);
    ctx.fillStyle = entry.spec.color;
    ctx.beginPath();
    ctx.arc(168, y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText(entry.spec.driver + (entry.spec.isPlayer ? '  (you)' : ''), 200, y + 8);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText(entry.spec.name, 420, y + 6);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 22px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(entry.time ? formatTime(entry.time) : '—', 700, y + 8);
    ctx.textAlign = 'left';
  });
  // Credits and unlocks, right column.
  drawPanel(ctx, 790, 160, 430, 300, 1);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 26px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`+ ⬡ ${result.credits} credits`, 826, 214);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `18px ${FONT}`;
  ctx.fillText(`Balance: ⬡ ${career.credits}`, 826, 248);
  if (result.unlocked) {
    ctx.fillStyle = PALETTE.ok;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(`🔓 Unlocked: ${result.unlocked.name}!`, 826, 292);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('It is open on the title screen now.', 826, 320);
  } else if (result.playerPosition !== 1) {
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('Win this circuit to unlock the next one.', 826, 292);
  }
  if (result.bestLap) {
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText(`Your best lap: ${formatTime(result.bestLap)}`, 826, 348);
  }
  const again = { id: 'again', label: '↻  Race again', x: 60, y: 500, w: 300, h: 60 };
  const garage = { id: 'garage', label: 'Garage — spend credits', x: 380, y: 500, w: 340, h: 60, small: true };
  const menu = { id: 'menu', label: 'Title screen', x: 740, y: 500, w: 300, h: 60, small: true };
  buttons.push(again, garage, menu);
  for (const b of buttons) drawButton(ctx, b, mouse && hitButton(b, mouse.x, mouse.y));
  return buttons;
}
