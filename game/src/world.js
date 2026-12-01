// Embervale's rules and state, with no drawing and no browser in it: the player,
// the forest's trees, rocks and berry bushes, the wolves, what the player builds,
// hunger and health, and the day-and-night cycle. step() advances one fixed step
// and returns what happened as bit flags, so the caller can react (and play a
// sound) without the world knowing about screens. Nothing here allocates after
// createWorld returns.

import {
  BUILD, DAY_FRACTION, DAY_SECONDS, DAYS_TO_WIN, FIELD, GATHER, PLAYER, POOL,
  SCORE, VITALS, WOLF, WOLF_COUNT_PER_NIGHT,
} from './config.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_CAMPFIRE = 'campfire';
export const KIND_SPIKES = 'spikes';
export const KIND_WALL = 'wall';

export const EVENT_HIT = 1;
export const EVENT_GATHER = 2;
export const EVENT_WOLF_DIE = 4;
export const EVENT_NIGHT = 8;
export const EVENT_DAWN = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;
export const EVENT_EAT = 128;
export const EVENT_BUILD = 256;
export const EVENT_COOK = 512;
export const EVENT_CHOP = 1024;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Smallest absolute angle between two headings, in radians. */
function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, facing: -Math.PI / 2,
    swing: 0, swingCd: 0, invulnerable: 0,
  };
  const resources = [];
  for (let index = 0; index < POOL.trees + POOL.rocks + POOL.bushes; index += 1) {
    resources.push({ kind: KIND_TREE, x: 0, y: 0, radius: 26, hp: 1, maxHp: 1, regrow: 0, active: true });
  }
  const wolves = [];
  for (let index = 0; index < POOL.wolves; index += 1) {
    wolves.push({ x: 0, y: 0, hp: 0, attackCd: 0, active: false });
  }
  const buildings = [];
  const pickups = [];
  for (let index = 0; index < POOL.pickups; index += 1) {
    pickups.push({ kind: 'meat', x: 0, y: 0, amount: 0, active: false });
  }
  const particles = [];
  for (let index = 0; index < POOL.particles; index += 1) {
    particles.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, color: '#ffffff', size: 3, active: false });
  }
  // Grass tufts and pebbles the renderer scatters; fixed at reset so the world
  // reads the same every visit for a given seed.
  const decor = [];
  for (let index = 0; index < 90; index += 1) {
    decor.push({ x: 0, y: 0, kind: 0 });
  }

  const state = {
    player, resources, wolves, buildings, pickups, particles, decor,
    hp: VITALS.maxHp, hunger: VITALS.maxHunger,
    day: 1, dayTime: 0, elapsed: 0,
    inventory: { wood: 0, stone: 0, berries: 0, rawMeat: 0, cookedMeat: 0 },
    kills: 0, gatheredWood: 0, gatheredStone: 0,
    nightSpawned: false, over: false, won: false,
    message: '', messageTimer: 0,
    score: 0,
  };

  function setMessage(text, seconds) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function freeWolf() {
    for (const wolf of wolves) if (!wolf.active) return wolf;
    return null;
  }

  function freePickup() {
    for (const pickup of pickups) if (!pickup.active) return pickup;
    return null;
  }

  function freeParticle() {
    for (const particle of particles) if (!particle.active) return particle;
    return null;
  }

  function burst(x, y, color, count, speed) {
    for (let index = 0; index < count; index += 1) {
      const particle = freeParticle();
      if (particle === null) return;
      const angle = random() * Math.PI * 2;
      const velocity = speed * (0.4 + random() * 0.8);
      particle.active = true;
      particle.x = x;
      particle.y = y;
      particle.vx = Math.cos(angle) * velocity;
      particle.vy = Math.sin(angle) * velocity;
      particle.maxLife = 0.4 + random() * 0.4;
      particle.life = particle.maxLife;
      particle.color = color;
      particle.size = 2 + random() * 3;
    }
  }

  /** Scatter the forest: resources keep clear of the player's spawn clearing. */
  function scatter() {
    const margin = 60;
    const clear = 130;
    const cx = FIELD.width / 2;
    const cy = FIELD.height / 2;
    let index = 0;
    const place = (kind, radius, hp) => {
      const resource = resources[index];
      index += 1;
      resource.kind = kind;
      resource.radius = radius;
      resource.hp = hp;
      resource.maxHp = hp;
      resource.regrow = 0;
      resource.active = true;
      for (let tries = 0; tries < 40; tries += 1) {
        resource.x = margin + random() * (FIELD.width - margin * 2);
        resource.y = margin + random() * (FIELD.height - margin * 2);
        if (dist(resource.x, resource.y, cx, cy) < clear) continue;
        let clearOfOthers = true;
        for (let other = 0; other < index - 1; other += 1) {
          if (dist(resource.x, resource.y, resources[other].x, resources[other].y) < radius + resources[other].radius + 24) {
            clearOfOthers = false;
            break;
          }
        }
        if (clearOfOthers) return;
      }
    };
    for (let t = 0; t < POOL.trees; t += 1) place(KIND_TREE, 24 + random() * 6, GATHER.treeHits);
    for (let r = 0; r < POOL.rocks; r += 1) place(KIND_ROCK, 20 + random() * 6, GATHER.rockHits);
    for (let b = 0; b < POOL.bushes; b += 1) place(KIND_BUSH, 20 + random() * 4, GATHER.bushHits);
    for (const spot of decor) {
      spot.x = 20 + random() * (FIELD.width - 40);
      spot.y = 20 + random() * (FIELD.height - 40);
      spot.kind = random() < 0.6 ? 0 : 1;
    }
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.facing = -Math.PI / 2;
    player.swing = 0;
    player.swingCd = 0;
    player.invulnerable = 0;
    for (const wolf of wolves) wolf.active = false;
    buildings.length = 0;
    for (const pickup of pickups) pickup.active = false;
    for (const particle of particles) particle.active = false;
    state.hp = VITALS.maxHp;
    state.hunger = VITALS.maxHunger;
    state.day = 1;
    state.dayTime = 0;
    state.elapsed = 0;
    state.inventory.wood = 0;
    state.inventory.stone = 0;
    state.inventory.berries = 0;
    state.inventory.rawMeat = 0;
    state.inventory.cookedMeat = 0;
    state.kills = 0;
    state.gatheredWood = 0;
    state.gatheredStone = 0;
    state.nightSpawned = false;
    state.over = false;
    state.won = false;
    state.message = '';
    state.messageTimer = 0;
    state.score = 0;
    scatter();
  }

  function computeScore() {
    const daysDone = state.won ? DAYS_TO_WIN : state.day - 1;
    let score = daysDone * SCORE.perDay + state.kills * SCORE.perKill
      + state.gatheredWood * SCORE.perWood + state.gatheredStone * SCORE.perStone;
    if (state.won) score += SCORE.winBonus + Math.round(state.hp) * SCORE.perHpLeft;
    return score;
  }

  function nearestCampfire(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const building of buildings) {
      if (building.kind !== KIND_CAMPFIRE) continue;
      const d = dist(x, y, building.x, building.y);
      if (d < bestDist) {
        bestDist = d;
        best = building;
      }
    }
    return { building: best, distance: bestDist };
  }

  function spawnNightWolves() {
    const count = WOLF_COUNT_PER_NIGHT(state.day);
    for (let index = 0; index < count; index += 1) {
      const wolf = freeWolf();
      if (wolf === null) return;
      // Spawn at a random field edge, away from the player.
      const edge = Math.floor(random() * 4);
      if (edge === 0) { wolf.x = random() * FIELD.width; wolf.y = 24; }
      else if (edge === 1) { wolf.x = random() * FIELD.width; wolf.y = FIELD.height - 24; }
      else if (edge === 2) { wolf.x = 24; wolf.y = random() * FIELD.height; }
      else { wolf.x = FIELD.width - 24; wolf.y = random() * FIELD.height; }
      wolf.hp = WOLF.hp;
      wolf.attackCd = 0;
      wolf.active = true;
    }
  }

  function die() {
    state.hp = 0;
    state.over = true;
    state.score = computeScore();
  }

  /** The axe swing: wolves first, then the nearest gatherable in the swing cone. */
  function swingAxe(events) {
    player.swing = 0.25;
    player.swingCd = PLAYER.swingCooldown;
    let targetWolf = null;
    let targetWolfDist = Infinity;
    for (const wolf of wolves) {
      if (!wolf.active) continue;
      const d = dist(player.x, player.y, wolf.x, wolf.y);
      if (d > PLAYER.reach + WOLF.radius) continue;
      // A wolf on top of the player has no direction to miss: it is always in the arc.
      if (d >= 8 && angleDiff(Math.atan2(wolf.y - player.y, wolf.x - player.x), player.facing) > PLAYER.swingArc) continue;
      if (d < targetWolfDist) {
        targetWolfDist = d;
        targetWolf = wolf;
      }
    }
    if (targetWolf !== null) {
      targetWolf.hp -= WOLF.axeDamage;
      burst(targetWolf.x, targetWolf.y, '#e5534b', 8, 120);
      if (targetWolf.hp <= 0) {
        targetWolf.active = false;
        state.kills += 1;
        const pickup = freePickup();
        if (pickup !== null) {
          pickup.active = true;
          pickup.x = targetWolf.x;
          pickup.y = targetWolf.y;
          pickup.amount = WOLF.meatDrop;
        }
        burst(targetWolf.x, targetWolf.y, '#8d8d94', 12, 150);
        return events | EVENT_WOLF_DIE;
      }
      return events | EVENT_CHOP;
    }
    let targetResource = null;
    let targetResourceDist = Infinity;
    for (const resource of resources) {
      if (!resource.active || resource.hp <= 0) continue;
      const d = dist(player.x, player.y, resource.x, resource.y);
      if (d > PLAYER.reach + resource.radius) continue;
      if (d >= 8 && angleDiff(Math.atan2(resource.y - player.y, resource.x - player.x), player.facing) > PLAYER.swingArc) continue;
      if (d < targetResourceDist) {
        targetResourceDist = d;
        targetResource = resource;
      }
    }
    if (targetResource !== null) {
      targetResource.hp -= 1;
      const colour = targetResource.kind === KIND_TREE ? '#7a5a34' : targetResource.kind === KIND_ROCK ? '#8d8d94' : '#c94f5e';
      burst(targetResource.x, targetResource.y, colour, 7, 110);
      if (targetResource.hp <= 0) {
        if (targetResource.kind === KIND_TREE) {
          state.inventory.wood += GATHER.treeWood;
          state.gatheredWood += GATHER.treeWood;
          setMessage(`+${GATHER.treeWood} wood`, 1.2);
        } else if (targetResource.kind === KIND_ROCK) {
          state.inventory.stone += GATHER.rockStone;
          state.gatheredStone += GATHER.rockStone;
          setMessage(`+${GATHER.rockStone} stone`, 1.2);
        } else {
          state.inventory.berries += GATHER.bushBerries;
          targetResource.regrow = GATHER.bushRegrow;
          setMessage(`+${GATHER.bushBerries} berries`, 1.2);
        }
        burst(targetResource.x, targetResource.y, '#f2ede0', 10, 140);
        return events | EVENT_GATHER;
      }
      return events | EVENT_CHOP;
    }
    return events;
  }

  function tryBuild(kind, events) {
    const cost = BUILD[kind];
    const inv = state.inventory;
    if (inv.wood < cost.wood || inv.stone < cost.stone) {
      setMessage(`Need ${cost.wood} wood and ${cost.stone} stone`, 1.5);
      return events;
    }
    const bx = player.x + Math.cos(player.facing) * 58;
    const by = player.y + Math.sin(player.facing) * 58;
    if (bx < 40 || bx > FIELD.width - 40 || by < 40 || by > FIELD.height - 40) {
      setMessage('Too close to the edge', 1.2);
      return events;
    }
    for (const resource of resources) {
      if (resource.active && resource.hp > 0 && dist(bx, by, resource.x, resource.y) < cost.radius + resource.radius + 6) {
        setMessage('No room here', 1.2);
        return events;
      }
    }
    for (const building of buildings) {
      if (dist(bx, by, building.x, building.y) < cost.radius + building.radius + 6) {
        setMessage('No room here', 1.2);
        return events;
      }
    }
    inv.wood -= cost.wood;
    inv.stone -= cost.stone;
    buildings.push({ kind, x: bx, y: by, radius: cost.radius, hp: kind === KIND_WALL ? BUILD.wall.hp : Infinity });
    burst(bx, by, '#ffd23e', 12, 120);
    setMessage(kind === KIND_CAMPFIRE ? 'Campfire built — its light keeps wolves back' : kind === KIND_SPIKES ? 'Spike trap set' : 'Wall raised', 1.8);
    return events | EVENT_BUILD;
  }

  function tryEat(events) {
    const inv = state.inventory;
    if (inv.berries > 0) {
      inv.berries -= 1;
      state.hunger = Math.min(VITALS.maxHunger, state.hunger + VITALS.berryHunger);
      setMessage('Ate berries (+20 food)', 1.2);
      return events | EVENT_EAT;
    }
    if (inv.cookedMeat > 0) {
      inv.cookedMeat -= 1;
      state.hunger = Math.min(VITALS.maxHunger, state.hunger + VITALS.cookedHunger);
      state.hp = Math.min(VITALS.maxHp, state.hp + VITALS.cookedHeal);
      setMessage('Ate cooked meat (+50 food, +12 health)', 1.5);
      return events | EVENT_EAT;
    }
    setMessage('Nothing to eat — gather berries or cook meat', 1.5);
    return events;
  }

  function tryCook(events) {
    const inv = state.inventory;
    if (inv.rawMeat <= 0) {
      setMessage('No raw meat to cook', 1.2);
      return events;
    }
    const near = nearestCampfire(player.x, player.y);
    if (near.building === null || near.distance > 160) {
      setMessage('Cook meat near a campfire', 1.5);
      return events;
    }
    inv.rawMeat -= 1;
    inv.cookedMeat += 1;
    burst(player.x, player.y, '#ff9a2e', 8, 90);
    setMessage('Cooked meat — ready to eat (E)', 1.5);
    return events | EVENT_COOK;
  }

  function stepWolf(wolf, dt, events) {
    if (wolf.attackCd > 0) wolf.attackCd -= dt;
    const fire = nearestCampfire(wolf.x, wolf.y);
    const speed = WOLF.speed + WOLF.speedPerDay * (state.day - 1);
    let tx = player.x;
    let ty = player.y;
    let fleeing = false;
    if (fire.building !== null && fire.distance < BUILD.campfire.repelRadius) {
      // The firelight holds the wolf off: it circles just outside the glow.
      const away = Math.atan2(wolf.y - fire.building.y, wolf.x - fire.building.x);
      tx = fire.building.x + Math.cos(away) * (BUILD.campfire.repelRadius + 10);
      ty = fire.building.y + Math.sin(away) * (BUILD.campfire.repelRadius + 10);
      fleeing = true;
    }
    const d = dist(wolf.x, wolf.y, tx, ty);
    // Stop at bite range instead of climbing onto the player: a wolf on top of
    // the player has no direction, and the axe could never find it. A fleeing
    // wolf stops at its circling point instead.
    const stopAt = fleeing ? 4 : WOLF.radius + PLAYER.radius + 4;
    if (d > stopAt) {
      const step = Math.min(d - stopAt, speed * dt);
      const nx = wolf.x + ((tx - wolf.x) / d) * step;
      const ny = wolf.y + ((ty - wolf.y) / d) * step;
      // A wall in the way stops the wolf, which gnaws at it instead.
      let blockedBy = null;
      for (const building of buildings) {
        if (building.kind === KIND_WALL && dist(nx, ny, building.x, building.y) < WOLF.radius + building.radius) {
          blockedBy = building;
          break;
        }
      }
      if (blockedBy !== null) {
        blockedBy.hp -= 10 * dt;
        if (blockedBy.hp <= 0) {
          buildings.splice(buildings.indexOf(blockedBy), 1);
          burst(blockedBy.x, blockedBy.y, '#7a5a34', 12, 130);
        }
      } else {
        wolf.x = nx;
        wolf.y = ny;
      }
    }
    // Spike traps bite back.
    for (let index = buildings.length - 1; index >= 0; index -= 1) {
      const building = buildings[index];
      if (building.kind !== KIND_SPIKES) continue;
      if (dist(wolf.x, wolf.y, building.x, building.y) < WOLF.radius + building.radius) {
        wolf.hp -= BUILD.spikes.damage;
        buildings.splice(index, 1);
        burst(building.x, building.y, '#c9c9cf', 12, 140);
        if (wolf.hp <= 0) {
          wolf.active = false;
          state.kills += 1;
          const pickup = freePickup();
          if (pickup !== null) {
            pickup.active = true;
            pickup.x = wolf.x;
            pickup.y = wolf.y;
            pickup.amount = WOLF.meatDrop;
          }
          return events | EVENT_WOLF_DIE;
        }
      }
    }
    if (!fleeing && dist(wolf.x, wolf.y, player.x, player.y) < WOLF.radius + PLAYER.radius + 4) {
      if (wolf.attackCd <= 0 && player.invulnerable <= 0) {
        wolf.attackCd = WOLF.biteCooldown;
        player.invulnerable = PLAYER.invulnerable;
        state.hp -= WOLF.biteDamage;
        burst(player.x, player.y, '#e5534b', 10, 130);
        events |= EVENT_HIT;
        if (state.hp <= 0) die();
      }
    }
    return events;
  }

  /**
   * One fixed step. `input` carries the move vector (mx, my in -1..1), the aim
   * point in field coordinates (or null), and one-shot flags: swing, eat, cook,
   * build ('campfire' | 'spikes' | 'wall' | null). With `harmless` set (the title
   * screen's backdrop) the clock runs but nothing spawns, hungers or hurts.
   */
  function step(dt, input, harmless) {
    let events = 0;
    if (state.over) return events;
    const wasNight = state.dayTime >= DAY_FRACTION;
    state.elapsed += dt;
    state.dayTime = (state.elapsed % DAY_SECONDS) / DAY_SECONDS;
    const day = Math.floor(state.elapsed / DAY_SECONDS) + 1;
    if (day !== state.day) {
      state.day = day;
      state.nightSpawned = false;
      if (day > DAYS_TO_WIN) {
        state.won = true;
        state.over = true;
        state.score = computeScore();
        return EVENT_WIN;
      }
      if (!harmless) {
        // Dawn: the night's wolves melt back into the forest.
        for (const wolf of wolves) wolf.active = false;
        events |= EVENT_DAWN;
        setMessage(`Day ${day} — dawn breaks over Embervale`, 2.5);
      }
    }
    const isNight = state.dayTime >= DAY_FRACTION;
    if (isNight && !wasNight && !state.nightSpawned) {
      state.nightSpawned = true;
      if (!harmless) {
        spawnNightWolves();
        events |= EVENT_NIGHT;
        setMessage('Night falls — wolves are coming!', 2.5);
      }
    }
    if (state.messageTimer > 0) {
      state.messageTimer -= dt;
      if (state.messageTimer <= 0) state.message = '';
    }

    if (!harmless) {
      state.hunger -= VITALS.hungerDrain * dt;
      if (state.hunger <= 0) {
        state.hunger = 0;
        state.hp -= VITALS.starveDps * dt;
        if (state.hp <= 0) {
          die();
          return events | EVENT_OVER;
        }
      }
    }

    // Movement, with a push-out from trees, rocks, bushes and buildings.
    // A non-finite move vector (a caller dividing by a zero distance) is
    // treated as standing still rather than freezing the player.
    const mx = Number.isFinite(input.mx) ? input.mx || 0 : 0;
    const my = Number.isFinite(input.my) ? input.my || 0 : 0;
    const length = Math.hypot(mx, my);
    if (length > 0) {
      const nx = player.x + (mx / length) * PLAYER.speed * dt;
      const ny = player.y + (my / length) * PLAYER.speed * dt;
      player.x = Math.min(FIELD.width - 24, Math.max(24, nx));
      player.y = Math.min(FIELD.height - 24, Math.max(24, ny));
      for (const resource of resources) {
        if (!resource.active || resource.hp <= 0) continue;
        pushOut(player, PLAYER.radius, resource.x, resource.y, resource.radius);
      }
      for (const building of buildings) {
        pushOut(player, PLAYER.radius, building.x, building.y, building.radius);
      }
      // Moving sets the facing; aiming at a point further away overrides it.
      player.facing = Math.atan2(my, mx);
    }
    if (input.aim !== null && input.aim !== undefined) {
      const dx = input.aim.x - player.x;
      const dy = input.aim.y - player.y;
      if (Math.hypot(dx, dy) > 6) player.facing = Math.atan2(dy, dx);
    }

    if (player.swing > 0) player.swing -= dt;
    if (player.swingCd > 0) player.swingCd -= dt;
    if (player.invulnerable > 0) player.invulnerable -= dt;

    if (!harmless) {
      if (input.swing && player.swingCd <= 0) events = swingAxe(events);
      if (input.eat) events = tryEat(events);
      if (input.cook) events = tryCook(events);
      if (input.build) events = tryBuild(input.build, events);
    }

    // Berry bushes grow back.
    for (const resource of resources) {
      if (resource.kind === KIND_BUSH && resource.hp <= 0 && resource.regrow > 0) {
        resource.regrow -= dt;
        if (resource.regrow <= 0) resource.hp = resource.maxHp;
      }
    }

    // Campfire warmth heals the player.
    if (!harmless) {
      const near = nearestCampfire(player.x, player.y);
      if (near.building !== null && near.distance < BUILD.campfire.healRadius) {
        state.hp = Math.min(VITALS.maxHp, state.hp + VITALS.campfireHeal * dt);
      }
    }

    // Meat on the ground, walked over.
    for (const pickup of pickups) {
      if (!pickup.active) continue;
      if (dist(player.x, player.y, pickup.x, pickup.y) < PLAYER.radius + 16) {
        pickup.active = false;
        state.inventory.rawMeat += pickup.amount;
        setMessage(`+${pickup.amount} raw meat — cook it at a campfire (C)`, 1.8);
        events |= EVENT_GATHER;
      }
    }

    if (!harmless) {
      for (const wolf of wolves) {
        if (!wolf.active) continue;
        events = stepWolf(wolf, dt, events);
        if (state.over) return events | EVENT_OVER;
      }
    }

    for (const particle of particles) {
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.active = false;
        continue;
      }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.96;
      particle.vy *= 0.96;
    }

    return events;
  }

  function pushOut(entity, entityRadius, cx, cy, radius) {
    const d = dist(entity.x, entity.y, cx, cy);
    const min = entityRadius + radius;
    if (d > 0 && d < min) {
      const push = (min - d) / d;
      entity.x += (entity.x - cx) * push;
      entity.y += (entity.y - cy) * push;
    }
  }

  reset();
  return { state, reset, step, computeScore };
}
