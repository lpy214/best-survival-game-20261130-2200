// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Day and night are a darkness overlay with warm
// pools of light around the campfires and the player; flat shapes and canvas
// text for the HUD and the panels.

import {
  BUILD, DAY_FRACTION, DAYS_TO_WIN, FIELD, FONT, PALETTE, VITALS, WOLF,
} from './config.js';
import {
  KIND_BUSH, KIND_CAMPFIRE, KIND_ROCK, KIND_SPIKES, KIND_TREE, KIND_WALL,
} from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The panel's width; its height grows with its lines. */
const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };

/** How dark the night overlay is at its deepest. */
const NIGHT_DARKNESS = 0.58;

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

/** 0 in daylight, ramping to NIGHT_DARKNESS after dusk and back before dawn. */
export function nightDarkness(dayTime) {
  if (dayTime < 0.55) return 0;
  if (dayTime < DAY_FRACTION) return NIGHT_DARKNESS * ((dayTime - 0.55) / 0.05);
  if (dayTime < 0.95) return NIGHT_DARKNESS;
  return NIGHT_DARKNESS * ((1 - dayTime) / 0.05);
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Window (CSS pixel) coordinates to field coordinates. */
  function toField(clientX, clientY) {
    return { x: (clientX - view.x) / view.scale, y: (clientY - view.y) / view.scale };
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }

  function circle(x, y, radius, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  function drawGround(state) {
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Mown dirt clearing where the survivor woke up.
    context.fillStyle = PALETTE.dirt;
    context.beginPath();
    context.ellipse(FIELD.width / 2, FIELD.height / 2, 190, 130, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.dirtLight;
    context.beginPath();
    context.ellipse(FIELD.width / 2, FIELD.height / 2, 150, 100, 0, 0, Math.PI * 2);
    context.fill();
    // Grass tufts and pebbles, fixed per seed.
    for (const spot of state.decor) {
      if (spot.kind === 0) {
        context.strokeStyle = PALETTE.grassLight;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(spot.x - 4, spot.y);
        context.lineTo(spot.x - 2, spot.y - 7);
        context.moveTo(spot.x, spot.y);
        context.lineTo(spot.x, spot.y - 8);
        context.moveTo(spot.x + 4, spot.y);
        context.lineTo(spot.x + 2, spot.y - 7);
        context.stroke();
      } else {
        circle(spot.x, spot.y, 3, PALETTE.grassDark);
      }
    }
  }

  function drawTree(resource) {
    context.fillStyle = PALETTE.trunk;
    context.fillRect(resource.x - 5, resource.y + 8, 10, 16);
    context.fillStyle = PALETTE.pine;
    for (let tier = 0; tier < 3; tier += 1) {
      const width = 46 - tier * 11;
      const top = resource.y - 44 + tier * 16;
      context.beginPath();
      context.moveTo(resource.x - width / 2, top + 26);
      context.lineTo(resource.x, top);
      context.lineTo(resource.x + width / 2, top + 26);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.pineLight;
    context.beginPath();
    context.moveTo(resource.x - 14, resource.y - 8);
    context.lineTo(resource.x, resource.y - 34);
    context.lineTo(resource.x + 14, resource.y - 8);
    context.closePath();
    context.fill();
    // A felled tree leaves a stump; a standing one shows its remaining hits.
    if (resource.hp < resource.maxHp) {
      text('x'.repeat(resource.hp), resource.x, resource.y - 52, 18, PALETTE.text, 'center');
    }
  }

  function drawRock(resource) {
    context.fillStyle = PALETTE.rockDark;
    context.beginPath();
    context.moveTo(resource.x - resource.radius, resource.y + resource.radius * 0.6);
    context.lineTo(resource.x - resource.radius * 0.5, resource.y - resource.radius * 0.8);
    context.lineTo(resource.x + resource.radius * 0.6, resource.y - resource.radius * 0.7);
    context.lineTo(resource.x + resource.radius, resource.y + resource.radius * 0.5);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.rock;
    context.beginPath();
    context.moveTo(resource.x - resource.radius * 0.7, resource.y + resource.radius * 0.4);
    context.lineTo(resource.x - resource.radius * 0.35, resource.y - resource.radius * 0.55);
    context.lineTo(resource.x + resource.radius * 0.45, resource.y - resource.radius * 0.5);
    context.lineTo(resource.x + resource.radius * 0.7, resource.y + resource.radius * 0.3);
    context.closePath();
    context.fill();
    if (resource.hp < resource.maxHp) {
      text('x'.repeat(resource.hp), resource.x, resource.y - resource.radius - 8, 18, PALETTE.text, 'center');
    }
  }

  function drawBush(resource) {
    if (resource.hp <= 0) {
      // Stripped bare: a few twigs until the berries grow back.
      context.strokeStyle = PALETTE.bush;
      context.lineWidth = 3;
      for (let twig = 0; twig < 4; twig += 1) {
        const angle = (twig / 4) * Math.PI * 2 + 0.4;
        context.beginPath();
        context.moveTo(resource.x, resource.y);
        context.lineTo(resource.x + Math.cos(angle) * 14, resource.y + Math.sin(angle) * 12);
        context.stroke();
      }
      return;
    }
    circle(resource.x - 8, resource.y + 2, 12, PALETTE.bush);
    circle(resource.x + 8, resource.y + 2, 12, PALETTE.bush);
    circle(resource.x, resource.y - 8, 13, PALETTE.bush);
    for (let berry = 0; berry < 5; berry += 1) {
      const angle = (berry / 5) * Math.PI * 2;
      circle(resource.x + Math.cos(angle) * 11, resource.y + Math.sin(angle) * 8, 3.5, PALETTE.berry);
    }
  }

  function drawBuildings(state) {
    for (const building of state.buildings) {
      if (building.kind === KIND_CAMPFIRE) {
        const flicker = Math.sin(state.elapsed * 9 + building.x) * 2;
        circle(building.x, building.y, building.radius, PALETTE.rockDark);
        circle(building.x, building.y, building.radius - 7, PALETTE.rock);
        context.strokeStyle = PALETTE.trunk;
        context.lineWidth = 5;
        context.beginPath();
        context.moveTo(building.x - 14, building.y - 10);
        context.lineTo(building.x + 14, building.y + 10);
        context.moveTo(building.x + 14, building.y - 10);
        context.lineTo(building.x - 14, building.y + 10);
        context.stroke();
        context.fillStyle = PALETTE.fire;
        context.beginPath();
        context.moveTo(building.x - 9, building.y + 4);
        context.quadraticCurveTo(building.x - 12, building.y - 16 - flicker, building.x, building.y - 22 - flicker);
        context.quadraticCurveTo(building.x + 12, building.y - 16 - flicker, building.x + 9, building.y + 4);
        context.closePath();
        context.fill();
        context.fillStyle = PALETTE.fireCore;
        context.beginPath();
        context.moveTo(building.x - 5, building.y + 4);
        context.quadraticCurveTo(building.x - 6, building.y - 8, building.x, building.y - 13);
        context.quadraticCurveTo(building.x + 6, building.y - 8, building.x + 5, building.y + 4);
        context.closePath();
        context.fill();
      } else if (building.kind === KIND_SPIKES) {
        context.fillStyle = PALETTE.spikes;
        for (let spike = 0; spike < 5; spike += 1) {
          const angle = (spike / 5) * Math.PI * 2;
          const sx = building.x + Math.cos(angle) * 14;
          const sy = building.y + Math.sin(angle) * 14;
          context.beginPath();
          context.moveTo(sx - 5, sy + 4);
          context.lineTo(sx, sy - 10);
          context.lineTo(sx + 5, sy + 4);
          context.closePath();
          context.fill();
        }
        circle(building.x, building.y, 6, PALETTE.rockDark);
      } else if (building.kind === KIND_WALL) {
        context.fillStyle = PALETTE.wall;
        context.beginPath();
        context.arc(building.x, building.y, building.radius, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = PALETTE.trunk;
        context.lineWidth = 3;
        for (let log = -1; log <= 1; log += 1) {
          context.beginPath();
          context.moveTo(building.x + log * 16, building.y - 22);
          context.lineTo(building.x + log * 16, building.y + 22);
          context.stroke();
        }
        // The wall's remaining strength, as a small bar.
        const fraction = Math.max(0, building.hp / BUILD.wall.hp);
        context.fillStyle = PALETTE.panel;
        context.fillRect(building.x - 22, building.y - building.radius - 12, 44, 6);
        context.fillStyle = PALETTE.hunger;
        context.fillRect(building.x - 22, building.y - building.radius - 12, 44 * fraction, 6);
      }
    }
  }

  function drawPickups(state) {
    for (const pickup of state.pickups) {
      if (!pickup.active) continue;
      circle(pickup.x, pickup.y, 10, PALETTE.meat);
      circle(pickup.x - 3, pickup.y - 3, 4, '#d98a76');
    }
  }

  function drawWolves(state) {
    const night = nightDarkness(state.dayTime) > 0.25;
    for (const wolf of state.wolves) {
      if (!wolf.active) continue;
      const angle = Math.atan2(state.player.y - wolf.y, state.player.x - wolf.x);
      // Ears.
      context.fillStyle = PALETTE.wolfDark;
      for (const side of [-1, 1]) {
        const ex = wolf.x + Math.cos(angle + side * 0.6) * 10;
        const ey = wolf.y + Math.sin(angle + side * 0.6) * 10;
        context.beginPath();
        context.moveTo(ex - 5, ey + 3);
        context.lineTo(ex + Math.cos(angle) * 8, ey + Math.sin(angle) * 8 - 6);
        context.lineTo(ex + 5, ey - 3);
        context.closePath();
        context.fill();
      }
      // A pale outline so the wolf reads against the night grass.
      circle(wolf.x, wolf.y, WOLF_RADIUS + 2, '#d8d8e0');
      circle(wolf.x, wolf.y, WOLF_RADIUS, PALETTE.wolf);
      // Eyes glow at night.
      const eyeDx = Math.cos(angle) * 5;
      const eyeDy = Math.sin(angle) * 5;
      const perpX = -Math.sin(angle) * 5;
      const perpY = Math.cos(angle) * 5;
      if (night) {
        context.fillStyle = 'rgba(255, 90, 78, 0.25)';
        context.beginPath();
        context.arc(wolf.x + eyeDx, wolf.y + eyeDy, 9, 0, Math.PI * 2);
        context.fill();
      }
      circle(wolf.x + eyeDx + perpX, wolf.y + eyeDy + perpY, night ? 3.5 : 2.5, PALETTE.wolfEye);
      circle(wolf.x + eyeDx - perpX, wolf.y + eyeDy - perpY, night ? 3.5 : 2.5, PALETTE.wolfEye);
      // Health pips when hurt.
      if (wolf.hp < WOLF.hp) {
        context.fillStyle = PALETTE.panel;
        context.fillRect(wolf.x - 16, wolf.y - 26, 32, 5);
        context.fillStyle = PALETTE.hp;
        context.fillRect(wolf.x - 16, wolf.y - 26, 32 * (wolf.hp / WOLF.hp), 5);
      }
    }
  }

  function drawPlayer(state) {
    const player = state.player;
    // Blink while invulnerable after a bite.
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0) return;
    const swingAngle = player.swing > 0 ? (0.25 - player.swing) / 0.25 : 0;
    const axeAngle = player.facing + (player.swing > 0 ? -1.2 + swingAngle * 2.4 : -0.5);
    // Axe, drawn under the body when at rest.
    context.strokeStyle = PALETTE.trunk;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(player.x + Math.cos(axeAngle) * 10, player.y + Math.sin(axeAngle) * 10);
    context.lineTo(player.x + Math.cos(axeAngle) * 30, player.y + Math.sin(axeAngle) * 30);
    context.stroke();
    context.fillStyle = PALETTE.rock;
    context.beginPath();
    context.arc(player.x + Math.cos(axeAngle) * 32, player.y + Math.sin(axeAngle) * 32, 7, 0, Math.PI * 2);
    context.fill();
    // Body: a hooded survivor in amber.
    circle(player.x, player.y, 16, PALETTE.player);
    circle(player.x, player.y - 3, 10, PALETTE.playerDark);
    // Eyes look where the axe points.
    const eyeDx = Math.cos(player.facing) * 5;
    const eyeDy = Math.sin(player.facing) * 5;
    circle(player.x + eyeDx - 4, player.y + eyeDy - 4, 2, '#1d241c');
    circle(player.x + eyeDx + 4, player.y + eyeDy - 4, 2, '#1d241c');
  }

  function drawParticles(state) {
    for (const particle of state.particles) {
      if (!particle.active) continue;
      context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      circle(particle.x, particle.y, particle.size, particle.color);
    }
    context.globalAlpha = 1;
  }

  function drawNight(state) {
    const darkness = nightDarkness(state.dayTime);
    if (darkness <= 0) return;
    context.fillStyle = `rgba(8, 10, 48, ${darkness})`;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Warm pools of light, punched through the dark.
    context.globalCompositeOperation = 'lighter';
    const lights = [];
    for (const building of state.buildings) {
      if (building.kind === KIND_CAMPFIRE) lights.push({ x: building.x, y: building.y, radius: BUILD.campfire.lightRadius });
    }
    lights.push({ x: state.player.x, y: state.player.y, radius: 90 });
    for (const light of lights) {
      const gradient = context.createRadialGradient(light.x, light.y, 8, light.x, light.y, light.radius);
      gradient.addColorStop(0, 'rgba(255, 170, 60, 0.34)');
      gradient.addColorStop(1, 'rgba(255, 170, 60, 0)');
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(light.x, light.y, light.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.globalCompositeOperation = 'source-over';
  }

  function drawBar(x, y, width, height, fraction, color, label) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(x - 2, y - 2, width + 4, height + 4);
    context.fillStyle = '#00000055';
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, width * clamp(fraction, 0, 1), height);
    text(label, x, y + height + 16, 15, PALETTE.text, 'left');
  }

  function drawHud(state, score) {
    // Health and hunger, top left.
    drawBar(24, 24, 220, 18, state.hp / VITALS.maxHp, PALETTE.hp, `Health ${Math.ceil(state.hp)}`);
    drawBar(24, 66, 220, 18, state.hunger / VITALS.maxHunger, PALETTE.hunger, `Hunger ${Math.ceil(state.hunger)}`);
    // Day and time, top centre: a dial with the sun or moon riding its arc.
    const isNight = state.dayTime >= DAY_FRACTION;
    const dayProgress = state.dayTime < DAY_FRACTION ? state.dayTime / DAY_FRACTION : (state.dayTime - DAY_FRACTION) / (1 - DAY_FRACTION);
    const dialX = FIELD.width / 2;
    const dialY = 44;
    context.strokeStyle = PALETTE.muted;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(dialX, dialY, 26, Math.PI, 0);
    context.stroke();
    const orbAngle = Math.PI + dayProgress * Math.PI;
    const orbX = dialX + Math.cos(orbAngle) * 26;
    const orbY = dialY + Math.sin(orbAngle) * 26;
    circle(orbX, orbY, 9, isNight ? '#dfe6ff' : '#ffd23e');
    if (isNight) {
      circle(orbX + 3, orbY - 2, 7, '#0a1030');
    }
    text(`Day ${Math.min(state.day, DAYS_TO_WIN)} of ${DAYS_TO_WIN} — ${isNight ? 'Night' : 'Day'}`, dialX, 96, 20, PALETTE.text, 'center');
    // Score and kills, top right.
    text(`Score ${score}`, FIELD.width - 24, 42, 26, PALETTE.text, 'right');
    text(`Wolves slain ${state.kills}`, FIELD.width - 24, 72, 18, PALETTE.muted, 'right');
    // Inventory and build hints, bottom.
    const inv = state.inventory;
    const slots = [
      { label: 'Wood', count: inv.wood, color: '#7a5a34' },
      { label: 'Stone', count: inv.stone, color: PALETTE.rock },
      { label: 'Berries', count: inv.berries, color: PALETTE.berry },
      { label: 'Raw meat', count: inv.rawMeat, color: PALETTE.meat },
      { label: 'Cooked', count: inv.cookedMeat, color: '#c98a4b' },
    ];
    const slotWidth = 128;
    const barWidth = slots.length * slotWidth;
    const barX = (FIELD.width - barWidth) / 2;
    const barY = FIELD.height - 64;
    context.fillStyle = PALETTE.panel;
    context.fillRect(barX, barY, barWidth, 48);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(barX, barY, barWidth, 48);
    for (let index = 0; index < slots.length; index += 1) {
      const slot = slots[index];
      const sx = barX + index * slotWidth;
      circle(sx + 20, barY + 24, 8, slot.color);
      text(`${slot.label} ${slot.count}`, sx + 34, barY + 30, 18, PALETTE.text, 'left');
      if (index > 0) {
        context.strokeStyle = PALETTE.panelEdge;
        context.beginPath();
        context.moveTo(sx, barY + 6);
        context.lineTo(sx, barY + 42);
        context.stroke();
      }
    }
    text('1 Campfire (5 wood, 2 stone) · 2 Spikes (3 wood, 1 stone) · 3 Wall (4 wood) · E eat · C cook at fire · Space chop / fight', FIELD.width / 2, FIELD.height - 76, 16, PALETTE.muted, 'center');
    // The transient message, centre screen.
    if (state.message !== '') {
      text(state.message, FIELD.width / 2, 150, 24, PALETTE.fireCore, 'center');
    }
  }

  function drawPanel(title, lines, prompt, titleColor) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 52, titleColor ?? PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 24, PALETTE.fireCore, 'center');
  }

  const TITLE_LINES = [
    'A survivor wakes in Embervale, axe in hand, as dusk gathers.',
    'Gather wood, stone and berries. Build a campfire before dark.',
    'Wolves hunt at night — the firelight holds them back.',
    'Cook their meat, eat, and live to see the dawn of day 6.',
    'Move with WASD or arrows · aim with the mouse · Space chops and fights',
    '',
  ];
  const PAUSED_LINES = ['The wolves will wait for you.'];
  const OVER_LINES = ['', '', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, score) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawGround(state);
    for (const resource of state.resources) {
      if (!resource.active) continue;
      if (resource.kind === KIND_TREE) drawTree(resource);
      else if (resource.kind === KIND_ROCK) drawRock(resource);
      else drawBush(resource);
    }
    drawBuildings(state);
    drawPickups(state);
    drawWolves(state);
    drawPlayer(state);
    drawParticles(state);
    drawNight(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = `Best score ${best} · Survive ${DAYS_TO_WIN} days to win`;
      drawPanel('EMBERVALE', TITLE_LINES, 'Press Space or click to begin');
      return;
    }
    drawHud(state, score);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      const days = state.won ? DAYS_TO_WIN : state.day - 1;
      OVER_LINES[0] = state.won ? 'You survived Embervale!' : 'The Vale claims another survivor…';
      OVER_LINES[1] = `Days survived: ${days} · Wolves slain: ${state.kills}`;
      OVER_LINES[2] = `Score ${score}`;
      OVER_LINES[3] = `Best ${best}`;
      drawPanel(state.won ? 'DAWN OF DAY 6' : 'GAME OVER', OVER_LINES, 'Press Space or click to play again', state.won ? PALETTE.fireCore : PALETTE.hp);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField };
}

// Referenced by drawWolves; kept beside the palette for one-glance tuning.
const WOLF_RADIUS = WOLF.radius;
