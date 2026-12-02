// Everything the eye sees: the grass and grandstands, the asphalt with its red-and-white
// kerbs and chequered start line, four cars told apart by colour and silhouette, the skid
// marks and sparks a race leaves behind, and the HUD — lap, position, speed and times —
// kept to the edges so it never sits on the road.

import { CAR, DRIVERS, FONT, PALETTE, TOTAL_LAPS, TRACK, WORLD } from './config.js';
import { createRandom } from './random.js';
export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'finished';

const KERB_SEGMENTS = 90;

/** Precomputed scenery: grass tufts, trees and grandstands placed off the asphalt. */
function buildScenery(track, random) {
  const trees = [];
  const tufts = [];
  const stands = [
    { x: 430, y: 700, w: 300, h: 34 },
    { x: 880, y: 96, w: 240, h: 30 },
  ];
  let guard = 0;
  while (trees.length < 46 && guard < 900) {
    guard += 1;
    const x = random() * WORLD.width;
    const y = random() * WORLD.height;
    const near = track.nearestAny(x, y);
    if (near.distance < TRACK.halfWidth + 52) continue;
    if (stands.some((s) => x > s.x - 20 && x < s.x + s.w + 20 && y > s.y - 20 && y < s.y + s.h + 20)) continue;
    trees.push({ x, y, r: 11 + random() * 9, shade: random() });
  }
  guard = 0;
  while (tufts.length < 260 && guard < 2000) {
    guard += 1;
    const x = random() * WORLD.width;
    const y = random() * WORLD.height;
    const near = track.nearestAny(x, y);
    if (near.distance < TRACK.halfWidth + 8) continue;
    tufts.push({ x, y, r: 2 + random() * 4, shade: random() });
  }
  return { trees, tufts, stands };
}

/** A car's shape, drawn pointing along +x: body, nose, cockpit, wing and wheels. */
function drawCar(ctx, car) {
  const d = car.driver;
  const L = CAR.length;
  const W = CAR.width;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 3, L / 2 + 1, W / 2 + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#14181d';
  const wheelX = [-L * 0.32, L * 0.32];
  for (const wx of wheelX) {
    for (const wy of [-W / 2 - 1, W / 2 + 1]) {
      ctx.fillRect(wx - 6, wy - 3.5, 12, 7);
    }
  }
  // Body: the player's car is a low wedge, rivals a boxier coupe and a long-tail.
  ctx.fillStyle = d.colour;
  ctx.beginPath();
  if (car.index === 0) {
    ctx.moveTo(L / 2, 0);
    ctx.lineTo(L * 0.28, -W / 2);
    ctx.lineTo(-L * 0.32, -W / 2 + 1);
    ctx.lineTo(-L / 2, -W * 0.28);
    ctx.lineTo(-L / 2, W * 0.28);
    ctx.lineTo(-L * 0.32, W / 2 - 1);
    ctx.lineTo(L * 0.28, W / 2);
  } else if (car.index === 1) {
    ctx.moveTo(L / 2, -W * 0.22);
    ctx.lineTo(L * 0.32, -W / 2);
    ctx.lineTo(-L * 0.38, -W / 2);
    ctx.lineTo(-L / 2, -W * 0.3);
    ctx.lineTo(-L / 2, W * 0.3);
    ctx.lineTo(-L * 0.38, W / 2);
    ctx.lineTo(L * 0.32, W / 2);
    ctx.lineTo(L / 2, W * 0.22);
  } else {
    ctx.moveTo(L / 2, -W * 0.18);
    ctx.lineTo(L * 0.18, -W / 2);
    ctx.lineTo(-L * 0.44, -W / 2);
    ctx.lineTo(-L / 2, 0);
    ctx.lineTo(-L * 0.44, W / 2);
    ctx.lineTo(L * 0.18, W / 2);
    ctx.lineTo(L / 2, W * 0.18);
  }
  ctx.closePath();
  ctx.fill();
  // Nose stripe and cockpit.
  ctx.fillStyle = d.accent;
  ctx.fillRect(L * 0.18, -W * 0.22, L * 0.2, W * 0.44);
  ctx.fillStyle = '#10161d';
  ctx.beginPath();
  ctx.ellipse(-L * 0.02, 0, L * 0.17, W * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = d.accent;
  ctx.fillRect(-L / 2 - 2, -W / 2 - 2, 5, W + 4);
  // Driver number on the roof.
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 10px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.index + 1), -L * 0.02, 0.5);
  ctx.restore();
}

function formatTime(seconds) {
  if (!seconds || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = WORLD.width;
  canvas.height = WORLD.height;
  let scenery = null;

  function trackPath(track, width) {
    ctx.beginPath();
    ctx.moveTo(track.points[0].x, track.points[0].y);
    for (let i = 1; i < track.points.length; i += 1) ctx.lineTo(track.points[i].x, track.points[i].y);
    ctx.closePath();
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  }

  function drawWorld(state) {
    const track = state.track;
    if (!scenery) scenery = buildScenery(track, createRandom(20261202));
    // Grass.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    for (const t of scenery.tufts) {
      ctx.fillStyle = t.shade > 0.5 ? PALETTE.grassLight : PALETTE.grassDark;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Grandstands.
    for (const s of scenery.stands) {
      ctx.fillStyle = PALETTE.stand;
      ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.fillStyle = PALETTE.standRoof;
      ctx.fillRect(s.x, s.y, s.w, 7);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      for (let x = s.x + 12; x < s.x + s.w - 8; x += 18) ctx.fillRect(x, s.y + 13, 8, 5);
    }
    // Asphalt.
    trackPath(track, TRACK.halfWidth * 2 + 8);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.stroke();
    trackPath(track, TRACK.halfWidth * 2);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.stroke();
    // Red-and-white kerbs along both edges.
    const count = track.points.length;
    const seg = Math.floor(count / KERB_SEGMENTS);
    for (let k = 0; k < KERB_SEGMENTS; k += 1) {
      const i = k * seg;
      const p = track.points[i];
      const q = track.points[(i + seg) % count];
      const heading = Math.atan2(q.y - p.y, q.x - p.x);
      const nx = Math.cos(heading + Math.PI / 2);
      const ny = Math.sin(heading + Math.PI / 2);
      ctx.strokeStyle = k % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.lineWidth = TRACK.kerb;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(p.x + nx * side * (TRACK.halfWidth + 2), p.y + ny * side * (TRACK.halfWidth + 2));
        ctx.lineTo(q.x + nx * side * (TRACK.halfWidth + 2), q.y + ny * side * (TRACK.halfWidth + 2));
        ctx.stroke();
      }
    }
    // Centre dashes.
    ctx.strokeStyle = 'rgba(232, 195, 60, 0.5)';
    ctx.lineWidth = 2;
    ctx.setLineDash([18, 26]);
    trackPath(track, 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Chequered start/finish line across the asphalt at sample 0.
    const s0 = track.points[0];
    const heading0 = track.headings[0];
    const nx0 = Math.cos(heading0 + Math.PI / 2);
    const ny0 = Math.sin(heading0 + Math.PI / 2);
    const rows = 2;
    const cols = 8;
    const cellW = (TRACK.halfWidth * 2) / cols;
    const cellH = 7;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f8f8f8';
        const along = -TRACK.halfWidth + c * cellW;
        const across = (r - rows / 2) * cellH;
        ctx.save();
        ctx.translate(s0.x + nx0 * along, s0.y + ny0 * along);
        ctx.rotate(heading0);
        ctx.fillRect(-cellH / 2 + across, -cellW / 2, cellH, cellW);
        ctx.restore();
      }
    }
    // Trees.
    for (const t of scenery.trees) {
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.ellipse(t.x + 3, t.y + 4, t.r, t.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = t.shade > 0.5 ? PALETTE.treeLight : PALETTE.tree;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    // Skid marks.
    for (const m of state.skidMarks) {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);
      ctx.fillStyle = `rgba(20, 20, 20, ${Math.min(0.38, m.life * 0.11)})`;
      ctx.fillRect(-9, -8, 18, 3);
      ctx.fillRect(-9, 5, 18, 3);
      ctx.restore();
    }
    // Smoke puffs.
    for (const s of state.smoke) {
      ctx.fillStyle = PALETTE.smoke;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * (1.6 - s.life), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCars(state) {
    // Slowest first, so the leader paints on top at the line.
    const order = [...state.cars].sort((a, b) => a.speed - b.speed);
    for (const car of order) drawCar(ctx, car);
    // Sparks.
    for (const s of state.sparks) {
      ctx.fillStyle = PALETTE.spark;
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  function drawHud(state, screen, best) {
    const player = state.cars[0];
    const speedKmh = Math.round(Math.abs(player.speed) * 0.9);
    // Top-left: lap and position.
    panel(16, 14, 208, 76);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('LAP', 30, 36);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText(`${state.playerLap}/${TOTAL_LAPS}`, 30, 68);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = `800 30px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(ordinal(state.playerPosition), 210, 68);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText('POSITION', 210, 36);
    // Top-right: speed and times.
    panel(WORLD.width - 224, 14, 208, 76);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('SPEED', WORLD.width - 210, 36);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText(`${speedKmh}`, WORLD.width - 210, 68);
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText('km/h', WORLD.width - 158, 68);
    ctx.textAlign = 'right';
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(`BEST LAP  ${formatTime(state.bestLap)}`, WORLD.width - 30, 36);
    ctx.fillText(`TOTAL  ${formatTime(state.raceTime)}`, WORLD.width - 30, 56);
    if (best > 0) ctx.fillText(`BEST RACE  ${formatTime(best)}`, WORLD.width - 30, 76);
    // Bottom-left: the field, in running order.
    const ranked = [...state.cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      const pa = (a.lap - 1) * state.track.length + (a.distance - a.lapBase);
      const pb = (b.lap - 1) * state.track.length + (b.distance - b.lapBase);
      return pb - pa;
    });
    panel(16, WORLD.height - 118, 190, 102);
    ctx.textAlign = 'left';
    ranked.forEach((car, i) => {
      const y = WORLD.height - 94 + i * 22;
      ctx.fillStyle = car.driver.colour;
      ctx.fillRect(28, y - 9, 14, 10);
      ctx.fillStyle = i === 0 && car.index === 0 ? PALETTE.hudAccent : PALETTE.hudText;
      ctx.font = `700 13px ${FONT}`;
      ctx.fillText(`${i + 1}. ${car.driver.name}${car.finished ? '  ✓' : ''}`, 50, y);
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = `600 11px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(car.finished ? formatTime(car.finishTime) : `LAP ${Math.min(TOTAL_LAPS, car.lap)}`, 194, y);
      ctx.textAlign = 'left';
    });
    // Bottom-right: controls hint.
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('↑↓ accelerate / brake   ←→ steer   mouse: hold to drive', WORLD.width - 16, WORLD.height - 34);
    ctx.fillText('P pause   M mute   R restart', WORLD.width - 16, WORLD.height - 16);
    // Flash message (lap times, checkpoints).
    if (state.messageTime > 0 && state.message) {
      ctx.font = `800 26px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(12, 18, 26, 0.75)';
      const w = ctx.measureText(state.message).width + 44;
      ctx.beginPath();
      ctx.roundRect(WORLD.width / 2 - w / 2, 108, w, 44, 10);
      ctx.fill();
      ctx.fillStyle = PALETTE.hudAccent;
      ctx.fillText(state.message, WORLD.width / 2, 138);
    }
    // Speed lines at high speed: the frame shows the speed, not just the number.
    if (Math.abs(player.speed) > 300 && screen === SCREEN_PLAY) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const y = 120 + ((i * 97 + Math.floor(state.time * 900)) % 520);
        const x = i % 2 === 0 ? 8 : WORLD.width - 60;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (i % 2 === 0 ? 44 : -44), y);
        ctx.stroke();
      }
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(8, 14, 20, 0.55)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = `800 64px ${FONT}`;
    ctx.fillText('LUMEN CIRCUIT', WORLD.width / 2, 250);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText('A three-lap sprint under the floodlights — beat Mira, Kip and Dara.', WORLD.width / 2, 292);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText('Arrow keys or WASD to drive · hold the mouse button to steer and floor it', WORLD.width / 2, 330);
    ctx.fillText('Brake early for the hairpin — the S-bends reward a steady foot', WORLD.width / 2, 356);
    if (best > 0) {
      ctx.fillStyle = PALETTE.hudAccent;
      ctx.font = `700 18px ${FONT}`;
      ctx.fillText(`Best race: ${formatTime(best)}`, WORLD.width / 2, 392);
    }
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText('Press SPACE or click to start', WORLD.width / 2, 448);
    // The grid, lined up behind the title.
    ctx.font = `700 14px ${FONT}`;
    DRIVERS.forEach((d, i) => {
      const x = WORLD.width / 2 - 210 + i * 140;
      ctx.fillStyle = d.colour;
      ctx.fillRect(x - 34, 486, 22, 14);
      ctx.fillStyle = PALETTE.hudText;
      ctx.textAlign = 'left';
      ctx.fillText(d.name, x - 4, 498);
    });
  }

  function drawCountdown(state) {
    const n = Math.ceil(state.countdown - 0.6);
    ctx.fillStyle = 'rgba(8, 14, 20, 0.35)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.textAlign = 'center';
    if (n > 0) {
      ctx.fillStyle = PALETTE.hudAccent;
      ctx.font = `800 150px ${FONT}`;
      ctx.fillText(String(n), WORLD.width / 2, WORLD.height / 2 + 50);
    } else {
      ctx.fillStyle = '#7ee081';
      ctx.font = `800 150px ${FONT}`;
      ctx.fillText('GO!', WORLD.width / 2, WORLD.height / 2 + 50);
    }
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('Lights out in a moment — hold the throttle', WORLD.width / 2, WORLD.height / 2 + 110);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 14, 20, 0.6)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `800 54px ${FONT}`;
    ctx.fillText('PAUSED', WORLD.width / 2, WORLD.height / 2);
    ctx.font = `600 20px ${FONT}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText('Press P or Space to keep racing', WORLD.width / 2, WORLD.height / 2 + 40);
  }

  function drawFinished(state, best) {
    ctx.fillStyle = 'rgba(8, 14, 20, 0.62)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    const player = state.cars[0];
    const won = state.playerPosition === 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? PALETTE.hudAccent : PALETTE.hudText;
    ctx.font = `800 56px ${FONT}`;
    ctx.fillText(won ? 'YOU WIN!' : `FINISH — ${ordinal(state.playerPosition)}`, WORLD.width / 2, 190);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText(`Total time  ${formatTime(player.finishTime)}      Best lap  ${formatTime(state.bestLap)}`, WORLD.width / 2, 232);
    if (best > 0) {
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = `600 17px ${FONT}`;
      ctx.fillText(`Your best race on this circuit: ${formatTime(best)}`, WORLD.width / 2, 262);
    }
    // Results table.
    const rows = [...state.results].sort((a, b) => a.finishTime - b.finishTime);
    panel(WORLD.width / 2 - 260, 300, 520, 44 + rows.length * 34);
    ctx.textAlign = 'left';
    rows.forEach((car, i) => {
      const y = 336 + i * 34;
      ctx.fillStyle = car.driver.colour;
      ctx.fillRect(WORLD.width / 2 - 240, y - 11, 16, 12);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = `700 17px ${FONT}`;
      ctx.fillText(`${i + 1}. ${car.driver.name}`, WORLD.width / 2 - 216, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.fillText(formatTime(car.finishTime), WORLD.width / 2 + 240, y);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `800 24px ${FONT}`;
    ctx.fillText('Press R or Space to race again', WORLD.width / 2, 300 + 44 + rows.length * 34 + 34);
  }

  return {
    draw(state, screen, best) {
      ctx.clearRect(0, 0, WORLD.width, WORLD.height);
      drawWorld(state);
      drawCars(state);
      if (screen === SCREEN_TITLE) {
        drawTitle(state, best);
      } else if (screen === SCREEN_COUNTDOWN) {
        drawCountdown(state);
        drawHud(state, screen, best);
      } else if (screen === SCREEN_PLAY) {
        drawHud(state, screen, best);
      } else if (screen === SCREEN_PAUSED) {
        drawHud(state, screen, best);
        drawPaused();
      } else if (screen === SCREEN_OVER) {
        drawFinished(state, best);
      }
    },
  };
}
