// The renderer: everything the player sees, drawn on one canvas.
// The star chart, the ship, the HUD, the minimap, the discovery log and the
// title / pause / end screens. No game logic lives here — it only reads state.

import { PICKUPS, SCAN, SHIP, VIEW, WORLD } from './config.js';
import { formatLogTime } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;
const FONT_UI = '600 13px system-ui, -apple-system, "Segoe UI", sans-serif';
const FONT_SMALL = '12px system-ui, -apple-system, "Segoe UI", sans-serif';
const FONT_LOG = '12px "SF Mono", "Cascadia Code", Consolas, monospace';

/** Camera centred on the ship, clamped so the view never leaves the chart. */
export function cameraFor(state) {
  const x = Math.max(VIEW.width / 2, Math.min(WORLD.width - VIEW.width / 2, state.ship.x));
  const y = Math.max(VIEW.height / 2, Math.min(WORLD.height - VIEW.height / 2, state.ship.y));
  return { x, y };
}

function toScreen(camera, wx, wy) {
  return { x: wx - camera.x + VIEW.width / 2, y: wy - camera.y + VIEW.height / 2 };
}

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(8, 14, 26, 0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.min(1, Math.max(0, frac))), h - 2);
  ctx.strokeStyle = 'rgba(160, 200, 255, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = '#dfe9ff';
  ctx.font = FONT_UI;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - 9);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w, y - 9);
  ctx.textAlign = 'left';
}

function drawStars(ctx, state, camera, now) {
  const grad = ctx.createRadialGradient(
    VIEW.width / 2, VIEW.height / 2, 80, VIEW.width / 2, VIEW.height / 2, 900,
  );
  grad.addColorStop(0, '#0a1226');
  grad.addColorStop(1, '#03050c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  for (const nebula of state.nebulae) {
    const p = toScreen(camera, nebula.x, nebula.y);
    const r = nebula.radius;
    if (p.x < -r || p.x > VIEW.width + r || p.y < -r || p.y > VIEW.height + r) continue;
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, `hsla(${nebula.hue}, 70%, 42%, 0.14)`);
    g.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  }

  for (const layer of state.stars) {
    for (const star of layer) {
      const sx = star.x - camera.x * star.parallax + VIEW.width / 2;
      const sy = star.y - camera.y * star.parallax + VIEW.height / 2;
      const wrappedX = ((sx % (VIEW.width + 40)) + VIEW.width + 40) % (VIEW.width + 40) - 20;
      const wrappedY = ((sy % (VIEW.height + 40)) + VIEW.height + 40) % (VIEW.height + 40) - 20;
      const twinkle = 0.55 + 0.45 * Math.sin(now / 700 + star.tw);
      ctx.fillStyle = `rgba(220, 232, 255, ${(0.75 * twinkle).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(wrappedX, wrappedY, star.r, 0, TAU);
      ctx.fill();
    }
  }
}

function drawStar(ctx, camera, now) {
  const p = toScreen(camera, WORLD.starX, WORLD.starY);
  const pulse = 1 + 0.03 * Math.sin(now / 500);
  const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, WORLD.starRadius * 2.4);
  glow.addColorStop(0, 'rgba(255, 214, 120, 0.85)');
  glow.addColorStop(0.35, 'rgba(255, 160, 60, 0.28)');
  glow.addColorStop(1, 'rgba(255, 140, 40, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(p.x - WORLD.starRadius * 2.4, p.y - WORLD.starRadius * 2.4, WORLD.starRadius * 4.8, WORLD.starRadius * 4.8);

  const body = ctx.createRadialGradient(
    p.x - WORLD.starRadius * 0.3, p.y - WORLD.starRadius * 0.3, 10,
    p.x, p.y, WORLD.starRadius * pulse,
  );
  body.addColorStop(0, '#fff7d6');
  body.addColorStop(0.55, '#ffd76a');
  body.addColorStop(1, '#ff8a2a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, WORLD.starRadius * pulse, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 120, 60, 0.5)';
  ctx.setLineDash([10, 14]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, WORLD.flareRadius, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255, 170, 90, 0.85)';
  ctx.font = FONT_SMALL;
  ctx.textAlign = 'center';
  ctx.fillText('HELION — SOLAR FLARE ZONE', p.x, p.y - WORLD.flareRadius - 10);
}

function drawPlanet(ctx, state, camera, planet, now, showLabels = true, hintBox = null) {
  const p = toScreen(camera, planet.x, planet.y);
  if (p.x < -planet.radius - 160 || p.x > VIEW.width + planet.radius + 160
    || p.y < -planet.radius - 160 || p.y > VIEW.height + planet.radius + 160) return;

  const glow = ctx.createRadialGradient(p.x, p.y, planet.radius * 0.6, p.x, p.y, planet.radius * 1.9);
  glow.addColorStop(0, `${planet.glow}44`);
  glow.addColorStop(1, '#00000000');
  ctx.fillStyle = glow;
  ctx.fillRect(p.x - planet.radius * 2, p.y - planet.radius * 2, planet.radius * 4, planet.radius * 4);

  const body = ctx.createRadialGradient(
    p.x - planet.radius * 0.35, p.y - planet.radius * 0.4, planet.radius * 0.1,
    p.x, p.y, planet.radius,
  );
  body.addColorStop(0, planet.glow);
  body.addColorStop(0.45, planet.color);
  body.addColorStop(1, '#0a0d18');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, planet.radius, 0, TAU);
  ctx.fill();

  // Surface markings: a few darker patches that drift slowly with time.
  ctx.save();
  ctx.beginPath();
  ctx.arc(p.x, p.y, planet.radius, 0, TAU);
  ctx.clip();
  ctx.fillStyle = 'rgba(6, 10, 20, 0.28)';
  for (let i = 0; i < 4; i += 1) {
    const a = now / 9000 + (i * Math.PI * 2) / 4;
    ctx.beginPath();
    ctx.ellipse(
      p.x + Math.cos(a) * planet.radius * 0.45,
      p.y + Math.sin(a * 1.3) * planet.radius * 0.5,
      planet.radius * 0.42, planet.radius * 0.2, a, 0, TAU,
    );
    ctx.fill();
  }
  ctx.restore();

  if (planet.id === 'solmaris') {
    ctx.strokeStyle = 'rgba(232, 185, 138, 0.75)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, planet.radius * 1.65, planet.radius * 0.42, -0.35, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 185, 138, 0.35)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, planet.radius * 1.85, planet.radius * 0.5, -0.35, 0, TAU);
    ctx.stroke();
  }

  ctx.strokeStyle = planet.surveyed ? 'rgba(110, 231, 160, 0.9)' : 'rgba(255, 205, 110, 0.8)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, planet.radius + 6, 0, TAU);
  ctx.stroke();

  // The name sits above the planet — except while a scan ring is drawn
  // around it: then the labels lift clear of the ring so the arc never
  // strikes through the subtitle. A label under a HUD panel is skipped.
  if (showLabels) {
    const lift = planet.scanProgress > 0 && !planet.surveyed ? 26 : 0;
    const labelY = p.y - planet.radius - 22 - lift;
    if (!occludedRect(p.x, labelY + 7, 75, 16, state, hintBox)) {
      ctx.fillStyle = '#eef3ff';
      ctx.font = FONT_UI;
      ctx.textAlign = 'center';
      ctx.fillText(planet.surveyed ? `✓ ${planet.name}` : planet.name, p.x, labelY);
      ctx.fillStyle = planet.surveyed ? '#8fe6ae' : '#ffd27a';
      ctx.font = FONT_SMALL;
      ctx.fillText(
        planet.surveyed ? `${planet.kind} — surveyed` : `${planet.kind} · ${planet.points} pts`,
        p.x, labelY + 15,
      );
    }
  }

  if (showLabels && planet.scanProgress > 0 && !planet.surveyed) {
    ctx.strokeStyle = '#7df0ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, planet.radius + 14, -Math.PI / 2, -Math.PI / 2 + TAU * planet.scanProgress);
    ctx.stroke();
    ctx.fillStyle = '#bff6ff';
    ctx.font = FONT_UI;
    ctx.fillText(`SCANNING ${Math.round(planet.scanProgress * 100)}%`, p.x, p.y + planet.radius + 26);
  }
}

function drawStation(ctx, camera, station, showLabels = true) {
  const p = toScreen(camera, station.x, station.y);
  ctx.strokeStyle = '#6fe3e8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * TAU - Math.PI / 2;
    const x = p.x + Math.cos(a) * 34;
    const y = p.y + Math.sin(a) * 34;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = 'rgba(111, 227, 232, 0.25)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(111, 227, 232, 0.5)';
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.arc(p.x, p.y, 62, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#d8fbff';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 5, 0, TAU);
  ctx.fill();
  if (showLabels) {
    ctx.font = FONT_SMALL;
    ctx.fillStyle = '#a9eef2';
    ctx.textAlign = 'center';
    ctx.fillText(station.name, p.x, p.y - 72);
    ctx.fillText('REFUEL — DOCK IN RING', p.x, p.y + 82);
  }
}

function drawAsteroid(ctx, camera, rock) {
  const p = toScreen(camera, rock.x, rock.y);
  if (p.x < -60 || p.x > VIEW.width + 60 || p.y < -60 || p.y > VIEW.height + 60) return;
  ctx.fillStyle = '#5d6470';
  ctx.strokeStyle = '#8b93a3';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < rock.verts.length; i += 1) {
    const a = rock.rot + (i / rock.verts.length) * TAU;
    const r = rock.radius * rock.verts[i];
    const x = p.x + Math.cos(a) * r;
    const y = p.y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(20, 24, 34, 0.6)';
  ctx.beginPath();
  ctx.arc(p.x - rock.radius * 0.25, p.y - rock.radius * 0.2, rock.radius * 0.28, 0, TAU);
  ctx.fill();
}

function drawDrone(ctx, camera, drone, now, showLabels = true, hintBox = null, state = null) {
  const p = toScreen(camera, drone.x, drone.y);
  const angle = Math.atan2(drone.vy, drone.vx);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  ctx.fillStyle = '#ff5a4e';
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-10, -10);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(2, 0, 3, 0, TAU);
  ctx.fill();
  ctx.restore();
  if (!showLabels) return;
  // A dark pill behind the label keeps it readable over a planet, a
  // station ring or the star — and it is skipped where a HUD panel sits.
  const labelY = p.y - 24;
  ctx.font = FONT_SMALL;
  const w = ctx.measureText('PIRATE DRONE').width + 12;
  if (state && occludedRect(p.x, labelY, w / 2, 8, state, hintBox)) return;
  const blink = 0.5 + 0.5 * Math.sin(now / 180);
  ctx.fillStyle = 'rgba(6, 10, 20, 0.7)';
  ctx.fillRect(p.x - w / 2, labelY - 11, w, 15);
  ctx.fillStyle = `rgba(255, 90, 78, ${0.5 + 0.4 * blink})`;
  ctx.textAlign = 'center';
  ctx.fillText('PIRATE DRONE', p.x, labelY);
}

function drawPickup(ctx, camera, item, now, state = null, hintBox = null) {
  const p = toScreen(camera, item.x, item.y);
  if (p.x < -40 || p.x > VIEW.width + 40 || p.y < -40 || p.y > VIEW.height + 40) return;
  // Under a HUD panel the icon would only show through as a smudge, so
  // leave it out entirely: the pickup is still there to collect.
  if (state && occludedRect(p.x, p.y, 16, 16, state, hintBox)) return;
  const bob = Math.sin(item.bob + now / 400) * 3;
  const y = p.y + bob;
  ctx.save();
  ctx.translate(p.x, y);
  if (item.kind === 'fuel') {
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = '#fff3b0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(9, 2);
    ctx.lineTo(6, 10);
    ctx.lineTo(-6, 10);
    ctx.lineTo(-9, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (item.kind === 'repair') {
    ctx.fillStyle = '#5be584';
    ctx.fillRect(-3, -11, 6, 22);
    ctx.fillRect(-11, -3, 22, 6);
  } else {
    ctx.fillStyle = '#c07df0';
    ctx.strokeStyle = '#e6c2ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(10, 0);
    ctx.lineTo(0, 11);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  // Skip the label where it would sit under a HUD panel or the hint bar.
  if (state && occludedRect(p.x, y + 26, 55, 8, state, hintBox)) return;
  ctx.fillStyle = 'rgba(230, 238, 255, 0.85)';
  ctx.font = FONT_SMALL;
  ctx.textAlign = 'center';
  ctx.fillText(
    item.kind === 'fuel' ? 'FUEL CELL' : item.kind === 'repair' ? 'REPAIR KIT' : 'DATA CACHE',
    p.x, y + 26,
  );
}

function drawShip(ctx, camera, state, now, showLabel = true) {
  const ship = state.ship;
  const p = toScreen(camera, ship.x, ship.y);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flick = 16 + 8 * Math.sin(now / 40) + 4 * Math.sin(now / 13);
    const flame = ctx.createLinearGradient(-14, 0, -14 - flick, 0);
    flame.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    flame.addColorStop(0.5, 'rgba(255, 130, 50, 0.7)');
    flame.addColorStop(1, 'rgba(255, 80, 30, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-14 - flick, 0);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fill();
  }
  const hull = ctx.createLinearGradient(0, -10, 0, 10);
  hull.addColorStop(0, '#f2f6ff');
  hull.addColorStop(0.5, '#9fb4d8');
  hull.addColorStop(1, '#5d7296');
  ctx.fillStyle = hull;
  ctx.strokeStyle = '#dfe9ff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-6, -4);
  ctx.lineTo(-14, 0);
  ctx.lineTo(-6, 4);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7df0ff';
  ctx.beginPath();
  ctx.arc(6, 0, 3.5, 0, TAU);
  ctx.fill();
  ctx.restore();

  if (showLabel) {
    ctx.fillStyle = '#ffffff';
    ctx.font = FONT_SMALL;
    ctx.textAlign = 'center';
    ctx.fillText('ASTRAEA', p.x, p.y + 30);
  }
}

function drawWaypoint(ctx, camera, state) {
  if (!state.waypoint) return;
  const p = toScreen(camera, state.waypoint.x, state.waypoint.y);
  const ship = toScreen(camera, state.ship.x, state.ship.y);
  ctx.strokeStyle = 'rgba(125, 240, 255, 0.5)';
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(p.x, p.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#7df0ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x - 10, p.y);
  ctx.lineTo(p.x + 10, p.y);
  ctx.moveTo(p.x, p.y - 10);
  ctx.lineTo(p.x, p.y + 10);
  ctx.stroke();
  ctx.fillStyle = '#bff6ff';
  ctx.font = FONT_SMALL;
  ctx.textAlign = 'center';
  ctx.fillText('NAV TARGET', p.x, p.y - 16);
}

function drawHud(ctx, state) {
  ctx.fillStyle = 'rgba(6, 10, 20, 0.55)';
  ctx.fillRect(0, 0, 300, 148);
  ctx.fillStyle = '#eaf1ff';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('ASTRAEA', 16, 24);
  const ship = state.ship;
  bar(ctx, 16, 52, 220, 12, ship.fuel / SHIP.fuelMax,
    ship.fuel < 25 ? '#ff7a5c' : '#ffd23e', 'FUEL', `${Math.round(ship.fuel)}%`);
  bar(ctx, 16, 88, 220, 12, ship.hull / SHIP.hullMax,
    ship.hull < 30 ? '#ff5a4e' : '#5be584', 'HULL', `${Math.round(ship.hull)}%`);
  ctx.fillStyle = '#dfe9ff';
  ctx.font = FONT_UI;
  ctx.textAlign = 'left';
  ctx.fillText(`SURVEY  ${state.surveyedCount} / ${state.planets.length} worlds`, 16, 122);
  ctx.fillText(`SCORE  ${state.score} pts    CREDITS  ${state.credits}`, 16, 142);

  const mm = Math.floor(state.time / 60);
  const ss = String(Math.floor(state.time % 60)).padStart(2, '0');
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9fb4d8';
  ctx.font = FONT_SMALL;
  ctx.fillText(`MISSION TIME ${mm}:${ss}`, 284, 24);
  ctx.textAlign = 'left';
}

function drawMinimap(ctx, state, camera) {
  const x = VIEW.width - 244;
  const y = 16;
  const w = 228;
  const h = 168;
  ctx.fillStyle = 'rgba(6, 10, 20, 0.6)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(160, 200, 255, 0.45)';
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = '#dfe9ff';
  ctx.font = FONT_UI;
  ctx.textAlign = 'left';
  ctx.fillText('STAR CHART', x + 8, y + 16);
  const sx = (w - 16) / WORLD.width;
  const sy = (h - 34) / WORLD.height;
  const s = Math.min(sx, sy);
  const ox = x + 8 + ((w - 16) - WORLD.width * s) / 2;
  const oy = y + 24 + ((h - 34) - WORLD.height * s) / 2;
  const dot = (wx, wy) => ({ x: ox + wx * s, y: oy + wy * s });
  ctx.fillStyle = '#ffd76a';
  const star = dot(WORLD.starX, WORLD.starY);
  ctx.beginPath();
  ctx.arc(star.x, star.y, 5, 0, TAU);
  ctx.fill();
  for (const planet of state.planets) {
    const p = dot(planet.x, planet.y);
    ctx.fillStyle = planet.surveyed ? '#5be584' : '#ffd27a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, planet.surveyed ? 4 : 3, 0, TAU);
    ctx.fill();
  }
  for (const station of state.stations) {
    const p = dot(station.x, station.y);
    ctx.fillStyle = '#6fe3e8';
    ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
  }
  const ship = dot(state.ship.x, state.ship.y);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y - 6);
  ctx.lineTo(ship.x - 5, ship.y + 5);
  ctx.lineTo(ship.x + 5, ship.y + 5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  const vw = VIEW.width * s;
  const vh = VIEW.height * s;
  const vx = ox + (camera.x - VIEW.width / 2) * s;
  const vy = oy + (camera.y - VIEW.height / 2) * s;
  ctx.strokeRect(vx, vy, vw, vh);
  ctx.fillStyle = '#9fb4d8';
  ctx.font = FONT_SMALL;
  ctx.fillText('● surveyed   ● to survey   ■ waystation', x + 8, y + h - 6);
}

function drawLog(ctx, state) {
  const lines = state.log.slice(-5);
  const x = 16;
  const y = VIEW.height - 16 - lines.length * 18;
  const panel = logPanelRect(state);
  ctx.fillStyle = 'rgba(6, 10, 20, 0.55)';
  ctx.fillRect(panel.x, panel.y, panel.w, panel.h);
  ctx.fillStyle = '#8fe6ae';
  ctx.font = FONT_UI;
  ctx.textAlign = 'left';
  ctx.fillText('— SHIP’S LOG —', x, y - 2);
  ctx.font = FONT_LOG;
  lines.forEach((entry, i) => {
    ctx.fillStyle = i === lines.length - 1 ? '#eaf1ff' : 'rgba(214, 226, 255, 0.72)';
    ctx.fillText(`[${formatLogTime(entry)}] ${entry.text}`, x, y + 18 + i * 18);
  });
}

const HUD_PANEL = { x: 0, y: 0, w: 300, h: 148 };
const MINIMAP_PANEL = { x: VIEW.width - 244, y: 16, w: 228, h: 168 };

function logPanelRect(state) {
  const lines = state.log.slice(-5);
  const y = VIEW.height - 16 - lines.length * 18;
  return { x: 8, y: y - 18, w: 560, h: lines.length * 18 + 26 };
}

/** The hint text for this state, or null when no hint shows. */
function hintFor(state) {
  const ship = state.ship;
  if (state.docked) return 'DOCKED — REFUELLING…';
  if (state.inFlare) return '⚠ SOLAR FLARE — HULL TAKING DAMAGE — LEAVE THE RING';
  if (ship.fuel <= 0) return '⚠ FUEL EMPTY — DRIFTING — REACH A WAYSTATION OR A FUEL CELL';
  if (ship.fuel < 25) return '⚠ FUEL LOW — FIND A WAYSTATION (■) OR A FUEL CELL';
  const near = state.planets.find((p) => !p.surveyed
    && Math.hypot(ship.x - p.x, ship.y - p.y) < SCAN.range + p.radius);
  if (near) return state.scanning ? null : `HOLD  E  TO SCAN ${near.name.toUpperCase()}`;
  return null;
}

/** The hint bar's screen rectangle, or null when no hint shows. */
function hintBoxFor(ctx, state) {
  const hint = hintFor(state);
  if (!hint) return null;
  ctx.font = '700 15px system-ui, sans-serif';
  const w = ctx.measureText(hint).width + 28;
  return { x: (VIEW.width - w) / 2, y: VIEW.height - 168, w, h: 30 };
}

/**
 * True when a floating world label or icon whose screen box is centred at
 * (cx, cy) with half-width hw and half-height hh would sit under a HUD
 * panel, the log, or the hint bar. The panels are translucent, so anything
 * under them reads as a smudge; callers leave it out instead. The box is
 * tested, not just its centre: a label centred a pixel outside the minimap
 * still overlaps it.
 */
function occludedRect(cx, cy, hw, hh, state, hintBox) {
  const hit = (r) => cx + hw >= r.x - 2 && cx - hw <= r.x + r.w + 2
    && cy + hh >= r.y - 2 && cy - hh <= r.y + r.h + 2;
  if (hit(HUD_PANEL) || hit(MINIMAP_PANEL)) return true;
  if (hit(logPanelRect(state))) return true;
  if (hintBox && hit(hintBox)) return true;
  return false;
}

function drawHints(ctx, state) {
  const hint = hintFor(state);
  if (!hint) return;
  const box = hintBoxFor(ctx, state);
  const ship = state.ship;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(6, 10, 20, 0.65)';
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.fillStyle = state.inFlare || ship.fuel < 25 ? '#ffb199' : '#bff6ff';
  ctx.textAlign = 'center';
  ctx.fillText(hint, VIEW.width / 2, VIEW.height - 147);
  ctx.textAlign = 'left';
}

function overlay(ctx, title, lines, accent, footer) {
  ctx.fillStyle = 'rgba(3, 5, 12, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = accent;
  ctx.font = '800 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, VIEW.width / 2, 250);
  ctx.fillStyle = '#dfe9ff';
  ctx.font = '16px system-ui, sans-serif';
  lines.forEach((line, i) => {
    ctx.fillText(line, VIEW.width / 2, 300 + i * 28);
  });
  if (footer) {
    ctx.fillStyle = '#ffd27a';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText(footer, VIEW.width / 2, 300 + lines.length * 28 + 36);
  }
  ctx.textAlign = 'left';
}

function statsLines(state) {
  const mm = Math.floor(state.time / 60);
  const ss = String(Math.floor(state.time % 60)).padStart(2, '0');
  return [
    `Worlds surveyed: ${state.surveyedCount} / ${state.planets.length}`,
    `Score: ${state.score} pts    Credits: ${state.credits}`,
    `Mission time: ${mm}:${ss}`,
  ];
}

/** Draw one frame. `screen` is one of the SCREEN_* constants. */
export function render(ctx, state, screen, camera, now, best) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawStars(ctx, state, camera, now);
  drawStar(ctx, camera, now);
  // Floating world labels only read while flying: on the title and end
  // screens the overlay dims them into clutter over the big text.
  const worldLabels = screen === SCREEN_PLAY || screen === SCREEN_PAUSED;
  const hintBox = worldLabels ? hintBoxFor(ctx, state) : null;
  for (const station of state.stations) drawStation(ctx, camera, station, worldLabels);
  for (const planet of state.planets) drawPlanet(ctx, state, camera, planet, now, worldLabels, hintBox);
  for (const rock of state.asteroids) drawAsteroid(ctx, camera, rock);
  for (const drone of state.drones) drawDrone(ctx, camera, drone, now, worldLabels, hintBox, state);
  for (const item of state.pickups) {
    if (item.active) drawPickup(ctx, camera, item, now, state, hintBox);
  }
  if (worldLabels) drawWaypoint(ctx, camera, state);
  drawShip(ctx, camera, state, now, worldLabels);

  if (screen === SCREEN_TITLE) {
    ctx.fillStyle = 'rgba(3, 5, 12, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76a';
    ctx.font = '800 72px system-ui, sans-serif';
    ctx.fillText('ASTRAEA', VIEW.width / 2, 210);
    ctx.fillStyle = '#bff6ff';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText('— DEEP FIELD SURVEY —', VIEW.width / 2, 252);
    ctx.fillStyle = '#eaf1ff';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Eight uncharted worlds circle the star Helion. Your ship is small,', VIEW.width / 2, 310);
    ctx.fillText('your fuel is finite, and the belt is full of rocks that do not care.', VIEW.width / 2, 336);
    ctx.fillStyle = '#c9d6f2';
    ctx.font = '15px system-ui, sans-serif';
    const help = [
      'WASD / ARROWS — thrust (your ship drifts: plan your burns)',
      'E or SPACE (hold) — scan a world when you are close to it',
      'CLICK the chart — set a nav target and the ship flies there',
      'Dock at a waystation ■ to refuel · grab fuel cells, repair kits, data caches',
      'Beware asteroids, pirate drones and Helion’s flare ring',
      'P — pause · M — mute',
    ];
    help.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 392 + i * 26));
    const blink = 0.6 + 0.4 * Math.sin(now / 350);
    ctx.fillStyle = `rgba(255, 210, 122, ${blink.toFixed(3)})`;
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER TO LAUNCH', VIEW.width / 2, 590);
    if (best > 0) {
      ctx.fillStyle = '#9fb4d8';
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(`Best survey score: ${best} pts`, VIEW.width / 2, 626);
    }
    ctx.textAlign = 'left';
    return;
  }

  drawHud(ctx, state);
  drawMinimap(ctx, state, camera);
  drawLog(ctx, state);
  if (worldLabels) drawHints(ctx, state);

  if (screen === SCREEN_PAUSED) {
    overlay(ctx, 'PAUSED', ['The stars will wait. Your fuel will not —', 'well, actually, it will. Nothing burns while paused.'], '#bff6ff', 'PRESS P TO RESUME');
  } else if (screen === SCREEN_OVER && state.status === 'won') {
    overlay(ctx, 'MISSION COMPLETE', [
      'All eight worlds surveyed. The chart of Helion is yours,',
      'and the ASTRAEA is coming home a legend.',
      ...statsLines(state),
    ], '#8fe6ae', 'PRESS R TO FLY AGAIN');
  } else if (screen === SCREEN_OVER && state.status === 'lost') {
    const reason = state.lostReason === 'stranded'
      ? 'Out of fuel. ASTRAEA drifts silent between the stars.'
      : 'Hull breached. ASTRAEA is gone, but the log survives.';
    overlay(ctx, 'MISSION FAILED', [
      reason,
      ...statsLines(state),
    ], '#ff8a7a', 'PRESS R TO TRY AGAIN');
  }
}
