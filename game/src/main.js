// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and game over (which is also the win screen when the player survives).
//
// ?seed=N fixes the forest's layout. ?shot=start|play|night|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BUILD, EVENT_CHOP, EVENT_COOK, EVENT_DAWN, EVENT_EAT, EVENT_GATHER, EVENT_HIT, EVENT_NIGHT, EVENT_OVER, EVENT_WIN, EVENT_WOLF_DIE } from './world.js';
import { ACTION_BUILD_CAMPFIRE, ACTION_BUILD_SPIKES, ACTION_BUILD_WALL, ACTION_CONFIRM, ACTION_COOK, ACTION_EAT, ACTION_PAUSE, ACTION_SWING, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

// A handle for automated play-testing: the live world, read-only from outside.
window.__embervale = { world, state: world.state };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.computeScore());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toField(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survive 5 days. Gather wood, stone and berries before dark.');
  }

  function endGame(won) {
    screen = SCREEN_OVER;
    const score = world.computeScore();
    if (score > best) {
      best = score;
      saveBest(best);
    }
    if (won) {
      audio.win();
      announce(`You survived Embervale! Score ${score}. Best ${best}.`);
    } else {
      announce(`Game over. Score ${score}. Best ${best}.`);
    }
  }

  function handleEvents(events) {
    if (events & EVENT_HIT) {
      audio.hurt();
      announce(`A wolf bit you. Health ${Math.ceil(world.state.hp)}.`);
    }
    if (events & EVENT_CHOP) audio.chop();
    if (events & EVENT_GATHER) audio.pickup();
    if (events & EVENT_WOLF_DIE) {
      audio.wolfDie();
      announce(`Wolf slain. ${world.state.kills} in all.`);
    }
    if (events & EVENT_NIGHT) {
      audio.night();
      announce('Night falls. Wolves are coming.');
    }
    if (events & EVENT_DAWN) announce(`Day ${world.state.day} dawns.`);
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_COOK) audio.pickup();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function handleActions() {
    const actions = input.takeActions();
    if ((actions & ACTION_CONFIRM) && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if ((actions & ACTION_PAUSE) && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if ((actions & (ACTION_PAUSE | ACTION_CONFIRM)) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return actions;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { mx: 0, my: 0, aim: null, swing: false, eat: false, cook: false, build: null }, true);
      return;
    }
    const move = input.move();
    const pointer = input.pointer();
    const build = actions & ACTION_BUILD_CAMPFIRE ? 'campfire'
      : actions & ACTION_BUILD_SPIKES ? 'spikes'
      : actions & ACTION_BUILD_WALL ? 'wall' : null;
    const events = world.step(STEP, {
      mx: move.x, my: move.y,
      aim: pointer,
      swing: Boolean(actions & ACTION_SWING),
      eat: Boolean(actions & ACTION_EAT),
      cook: Boolean(actions & ACTION_COOK),
      build,
    }, false);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      // One-shot presses count once per frame, not once per fixed sub-step.
      let pending = actions;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(pending);
        pending = 0;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, world.computeScore());
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Embervale. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
