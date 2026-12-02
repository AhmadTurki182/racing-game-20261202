// Lumen Circuit — boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the renderer paints
// what is there. The game moves between five screens: title, countdown, race, paused and
// finished.
//
// ?seed=N fixes the race. ?shot=start|play|battle|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BUMP, EVENT_CHECKPOINT, EVENT_FINISH, EVENT_LAP } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createSound } from './sound.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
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
const sound = createSound();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function formatLap(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastBeat = -1;
  let lastPosition = 4;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each lap.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    sound.unlock();
    world.reset();
    world.startCountdown();
    screen = SCREEN_COUNTDOWN;
    lastBeat = -1;
    lastPosition = 4;
    announce('Lumen Circuit. Three laps. Lights out soon.');
  }

  function finishRace() {
    screen = SCREEN_OVER;
    const player = world.state.cars[0];
    if (player.finishTime > 0 && (best === 0 || player.finishTime < best)) {
      best = player.finishTime;
      saveBest(best);
    }
    sound.finish();
    announce(`Finished ${world.state.playerPosition === 1 ? 'first' : 'in position ' + world.state.playerPosition}. Total ${formatLap(player.finishTime)}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      sound.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startRace();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Racing.');
      }
    }
    // R restarts a finished race (and a running one, once the driver means it).
    // (The key handler is registered at the bottom of runGame.)
  }

  function step() {
    const state = world.state;
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { throttle: 0, steer: 0 });
      return;
    }
    if (screen === SCREEN_COUNTDOWN) {
      const beat = world.countdownNumber();
      if (beat !== lastBeat) {
        lastBeat = beat;
        sound.countdown(beat === 0);
      }
      world.step(STEP, { throttle: 0, steer: 0 });
      if (state.phase === 'race') {
        screen = SCREEN_PLAY;
        announce('Go!');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const player = state.cars[0];
    const drive = {
      throttle: input.throttle(),
      steer: input.steer(player.angle, player.x, player.y),
    };
    const events = world.step(STEP, drive);
    sound.engine(Math.abs(player.speed) / 432, player.offTrack, state.phase === 'race');
    sound.scrape(Math.max(player.scrape, player.sliding > 0.6 ? 0.5 : 0));
    if (events & EVENT_LAP) {
      const lapTime = player.lapTimes[player.lapTimes.length - 1];
      if (player.lap <= 3) {
        world.flash(`LAP ${player.lap} — ${formatLap(lapTime)}`);
        sound.lap();
        announce(`Lap ${player.lap}. Last lap ${formatLap(lapTime)}.`);
      }
    }
    if (events & EVENT_CHECKPOINT) sound.checkpoint();
    if (events & EVENT_BUMP) sound.bump();
    if (state.playerPosition !== lastPosition) {
      lastPosition = state.playerPosition;
      if (state.phase === 'race') announce(`Position ${lastPosition}.`);
    }
    if (events & EVENT_FINISH) finishRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
  // R restarts from the finish screen or mid-race.
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyR' && !event.repeat && (screen === SCREEN_OVER || screen === SCREEN_PLAY)) startRace();
  });

  announce('Lumen Circuit. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
