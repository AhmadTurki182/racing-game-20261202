// The screenshot scenes behind ?shot=start|play|battle|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (the same centreline follower the AI rivals use), so the frame is what a real race
// looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { EVENT_FINISH, targetSpeedFor } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
/** Mid-race: the countdown plus ~12 s of racing puts the field on lap 2, still bunched. */
const PLAY_SECONDS = 16;
const BATTLE_SECONDS = 18;
/** A three-lap race at race pace takes about 90 seconds; 240 is a generous ceiling. */
const END_LIMIT_SECONDS = 240;

/** Steer the player's car the way an AI rival would, toward a point up the road. */
function autopilot(car, track) {
  const target = track.aheadPoint(car.nearest, 120);
  const want = Math.atan2(target.y - car.y, target.x - car.x);
  let error = want - car.angle;
  while (error > Math.PI) error -= 2 * Math.PI;
  while (error < -Math.PI) error += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, error * 2.4));
  // The same braking-aware corner-speed rule as the rivals, so the staged race is a
  // real race and not a crawl through the hairpin.
  const top = targetSpeedFor(car, track);
  return { throttle: car.speed < top ? 1 : 0, steer };
}

function runRace(world, seconds) {
  const state = world.state;
  world.startCountdown();
  let steps = 0;
  const total = Math.floor(seconds / STEP);
  let events = 0;
  while (steps < total) {
    const drive = autopilot(state.cars[0], state.track);
    events = world.step(STEP, drive);
    steps += 1;
    if (events & EVENT_FINISH) break;
  }
  return events;
}

/**
 * Set `world` to the named scene (start, play, battle or end; any other name is start)
 * and return the screen to draw over it and the best time to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'battle' && name !== 'end') {
    // Start: the grid on the title screen, cars lined up behind the line.
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { throttle: 0, steer: 0 });
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'battle') {
    runRace(world, BATTLE_SECONDS);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    const state = world.state;
    runRace(world, END_LIMIT_SECONDS);
    // If the autopilot never finished in the limit, jump the cars to the line's far side
    // by racing them on a little longer; the finish screen needs finished cars.
    if (state.phase !== 'finished') {
      for (let index = 0; index < 60 / STEP; index += 1) {
        const drive = autopilot(state.cars[0], state.track);
        world.step(STEP, drive);
        if (state.phase === 'finished') break;
      }
    }
    return { screen: SCREEN_OVER, best: state.cars[0].finishTime || 0 };
  }
  runRace(world, PLAY_SECONDS);
  return { screen: SCREEN_PLAY, best: 0 };
}
