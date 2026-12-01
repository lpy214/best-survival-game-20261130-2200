// The screenshot scenes behind ?shot=start|play|night|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by
// a simple autopilot (walk to the nearest tree or rock, chop it, build a
// campfire before dark, swing at any wolf that gets close), so the frame is
// what a short game really looks like and the same seed always gives the same
// frame. The end scene's pilot stands still and never fights, as a player who
// walked away from the keyboard would, so the wolves catch it.
import { BUILD, PLAYER, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const NIGHT_SECONDS = 52;
const END_LIMIT_SECONDS = 600;

/** Where the autopilot wants to be, and what it wants to do when it gets there. */
function autopilot(state) {
  const player = state.player;
  const inv = state.inventory;
  const campfire = state.buildings.find((building) => building.kind === 'campfire');
  const hasCampfire = campfire !== undefined;
  const isNight = state.dayTime >= 0.6;

  // A wolf about to bite is the first priority: walk at it and swing. Wolves
  // further off are left circling the firelight, where the screenshots show them.
  let nearestWolf = null;
  let nearestWolfDist = Infinity;
  for (const wolf of state.wolves) {
    if (!wolf.active) continue;
    const d = Math.hypot(wolf.x - player.x, wolf.y - player.y);
    if (d < nearestWolfDist) {
      nearestWolfDist = d;
      nearestWolf = wolf;
    }
  }
  if (nearestWolf !== null && nearestWolfDist < 70) {
    return {
      target: nearestWolf,
      swing: nearestWolfDist < PLAYER.reach + 20,
      eat: false, cook: false, build: null,
    };
  }

  // At night, hold at the firelight's edge, facing the wolves: the fire keeps
  // them circling just outside the glow, close enough to see and to fight.
  if (isNight && hasCampfire) {
    const fireDist = Math.hypot(campfire.x - player.x, campfire.y - player.y);
    if (nearestWolf !== null) {
      const wolfFireDist = Math.hypot(nearestWolf.x - campfire.x, nearestWolf.y - campfire.y);
      if (wolfFireDist > 1) {
        const standX = campfire.x + ((nearestWolf.x - campfire.x) / wolfFireDist) * 100;
        const standY = campfire.y + ((nearestWolf.y - campfire.y) / wolfFireDist) * 100;
        if (fireDist > 110 || fireDist < 80) {
          return { target: { x: standX, y: standY }, swing: false, eat: false, cook: false, build: null };
        }
      }
    } else if (fireDist > 60) {
      return { target: campfire, swing: false, eat: false, cook: false, build: null };
    }
    if (state.hunger < 60 && inv.berries > 0) {
      return { target: null, swing: false, eat: true, cook: false, build: null };
    }
    if (inv.rawMeat > 0 && fireDist < 160) {
      return { target: null, swing: false, eat: false, cook: true, build: null };
    }
    if (state.hunger < 60 && inv.cookedMeat > 0) {
      return { target: null, swing: false, eat: true, cook: false, build: null };
    }
    return { target: null, swing: false, eat: false, cook: false, build: null };
  }

  // Hungry and holding food: eat.
  if (state.hunger < 55 && inv.berries > 0) {
    return { target: null, swing: false, eat: true, cook: false, build: null };
  }
  // Raw meat and a campfire nearby: cook it.
  if (inv.rawMeat > 0 && hasCampfire && Math.hypot(campfire.x - player.x, campfire.y - player.y) < 160) {
    return { target: null, swing: false, eat: false, cook: true, build: null };
  }
  // Enough for a campfire and none built: build one where we stand.
  if (!hasCampfire && inv.wood >= BUILD.campfire.wood && inv.stone >= BUILD.campfire.stone) {
    return { target: null, swing: false, eat: false, cook: false, build: 'campfire' };
  }

  // Otherwise gather: wood first, then stone, then berries.
  let wantedKind = null;
  if (inv.wood < BUILD.campfire.wood) wantedKind = 'tree';
  else if (inv.stone < BUILD.campfire.stone) wantedKind = 'rock';
  else wantedKind = 'bush';
  let target = null;
  let targetDist = Infinity;
  for (const resource of state.resources) {
    if (!resource.active || resource.hp <= 0 || resource.kind !== wantedKind) continue;
    const d = Math.hypot(resource.x - player.x, resource.y - player.y);
    if (d < targetDist) {
      targetDist = d;
      target = resource;
    }
  }
  if (target === null) {
    for (const resource of state.resources) {
      if (!resource.active || resource.hp <= 0) continue;
      const d = Math.hypot(resource.x - player.x, resource.y - player.y);
      if (d < targetDist) {
        targetDist = d;
        target = resource;
      }
    }
  }
  return {
    target,
    swing: target !== null && targetDist < PLAYER.reach + (target.radius ?? 0),
    eat: false, cook: false, build: null,
  };
}

/** Turn the autopilot's decision into one step's input. */
function autopilotInput(state) {
  const decision = autopilot(state);
  const player = state.player;
  const input = { mx: 0, my: 0, aim: null, swing: decision.swing, eat: decision.eat, cook: decision.cook, build: decision.build };
  if (decision.target !== null) {
    const dx = decision.target.x - player.x;
    const dy = decision.target.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > 8) {
      input.mx = dx / d;
      input.my = dy / d;
    }
    input.aim = { x: decision.target.x, y: decision.target.y };
  }
  return input;
}

/**
 * Set `world` to the named scene (start, play, night or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const idle = { mx: 0, my: 0, aim: null, swing: false, eat: false, cook: false, build: null };
  if (name !== 'play' && name !== 'night' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, idle, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'end') {
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      if (world.step(STEP, idle, false) & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: world.computeScore() };
  }
  const limit = name === 'night' ? NIGHT_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    world.step(STEP, autopilotInput(world.state), false);
    if (world.state.over) break;
  }
  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.computeScore() };
}
