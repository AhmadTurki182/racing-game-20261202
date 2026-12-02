// The race itself: four cars on the circuit, their physics, the AI rivals, lap counting
// by checkpoints, and the sparks and skid marks the driving leaves behind.
//
// A lap counts only when the car crosses the start line having passed every checkpoint in
// order, so cutting across the infield can never fake a lap. Position comes from total
// progress: laps completed times the circuit length, plus distance along the current lap.

import { CAR, DRIVERS, RACE, STEP, TOTAL_LAPS, TRACK } from './config.js';
import { createTrack } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_CHECKPOINT = 2;
export const EVENT_FINISH = 4;
export const EVENT_BUMP = 8;

const START_OFFSET = 46;
const GRID_GAP = 44;
const GRID_ROW = 52;

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

function makeCar(driver, index, track) {
  const row = index % 2;
  const col = Math.floor(index / 2);
  const back = START_OFFSET + col * GRID_GAP;
  const indexAlong = (track.count - Math.round(back / track.step)) % track.count;
  const point = track.points[indexAlong];
  const heading = track.headings[indexAlong];
  const side = row === 0 ? -1 : 1;
  const nx = Math.cos(heading + Math.PI / 2) * side * (TRACK.halfWidth * 0.42);
  const ny = Math.sin(heading + Math.PI / 2) * side * (TRACK.halfWidth * 0.42);
  return {
    driver,
    index,
    x: point.x + nx,
    y: point.y + ny,
    angle: heading,
    speed: 0,
    nearest: indexAlong,
    offTrack: false,
    lap: 1,
    nextCheckpoint: 0,
    /** Distance driven since GO, in pixels; laps are measured from the start line, which
     *  the grid sits `back` pixels behind, so lap 1 ends at startGap + one circuit. */
    distance: 0,
    startGap: back,
    lapBase: back,
    lapStart: 0,
    lapTimes: [],
    finished: false,
    finishTime: 0,
    steer: 0,
    sliding: 0,
    scrape: 0,
    aiTarget: 0,
    aiOffset: (index - 1.5) * 14,
  };
}

/** The AI driver: aim ahead on the centreline, brake for the bend coming up. */
function driveAi(car, track) {
  const look = RACE.aiLookahead * (0.7 + car.speed / 500);
  const target = track.aheadPoint(car.nearest, look);
  const lateral = car.aiOffset;
  const heading = track.headings[car.nearest];
  const tx = target.x + Math.cos(heading + Math.PI / 2) * lateral;
  const ty = target.y + Math.sin(heading + Math.PI / 2) * lateral;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const error = wrapAngle(want - car.angle);
  const steer = Math.max(-1, Math.min(1, error * 2.4));
  const top = targetSpeedFor(car, track);
  return { throttle: car.speed < top ? 1 : 0, brake: car.speed > top + 26, steer };
}

/**
 * The fastest a car may go right now: its own top speed, limited by every corner ahead —
 * each corner's safe speed comes from the car's own turn rate (a corner of radius r is
 * drivable at most steerRate * r), and a corner `d` pixels ahead allows arriving at most
 * as fast as the brakes can shed by then. The same rule steers the screenshot autopilot.
 */
export function targetSpeedFor(car, track) {
  const top = car.driver.topSpeed * car.driver.skill;
  let allowed = top;
  for (let d = 0; d <= 300; d += 30) {
    const bend = track.bendWindow(car.nearest, d, d + 90);
    const radius = 90 / Math.max(bend, 0.06);
    const corner = Math.max(95, CAR.steerRate * 0.85 * radius);
    const reachable = Math.sqrt(corner * corner + 2 * CAR.brake * 0.9 * d);
    allowed = Math.min(allowed, reachable);
  }
  return allowed;
}

export function createWorld(random) {
  const track = createTrack();
  const state = {
    track,
    cars: [],
    phase: 'title',
    countdown: 0,
    countdownBeat: -1,
    time: 0,
    raceTime: 0,
    playerLap: 1,
    playerPosition: 4,
    bestLap: 0,
    results: [],
    skidMarks: [],
    sparks: [],
    smoke: [],
    message: '',
    messageTime: 0,
  };

  function reset() {
    state.cars = DRIVERS.map((driver, i) => makeCar(driver, i, track));
    state.phase = 'title';
    state.countdown = 0;
    state.countdownBeat = -1;
    state.time = 0;
    state.raceTime = 0;
    state.playerLap = 1;
    state.playerPosition = 4;
    state.bestLap = 0;
    state.results = [];
    state.skidMarks = [];
    state.sparks = [];
    state.smoke = [];
    state.message = '';
    state.messageTime = 0;
  }

  function startCountdown() {
    state.phase = 'countdown';
    state.countdown = 3.6;
    state.countdownBeat = -1;
    for (const car of state.cars) {
      car.speed = 0;
      car.lapStart = 0;
    }
  }

  /** One physics step for one car. Returns true when it scraped the wall. */
  function stepCar(car, throttle, brake, steer, dt) {
    const near = track.nearest(car.x, car.y, car.nearest);
    car.nearest = near.index;
    car.offTrack = near.distance > TRACK.halfWidth;
    const top = car.offTrack ? CAR.offTrackTop : car.driver.topSpeed;
    if (throttle > 0 && car.speed < top) car.speed += CAR.accel * throttle * dt * (car.offTrack ? 0.55 : 1);
    if (brake) car.speed -= CAR.brake * dt;
    if (throttle < 0 && car.speed > -CAR.reverseTop) car.speed += CAR.accel * 0.7 * throttle * dt;
    car.speed -= car.speed * (car.offTrack ? CAR.offTrackDrag : CAR.drag) * dt;
    if (Math.abs(car.speed) < 2 && throttle === 0) car.speed = 0;
    const grip = Math.min(1, Math.abs(car.speed) / 140);
    const steerAmount = steer * CAR.steerRate * grip * (car.speed < 0 ? -1 : 1);
    const before = car.angle;
    car.angle += steerAmount * dt;
    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;
    // Sliding: the angle the car turned through beyond what the road asked for.
    car.sliding = Math.max(0, Math.abs(wrapAngle(car.angle - before)) * Math.abs(car.speed) - 0.4);
    // Wall: the asphalt edge is a hard wall — clamp back on and bleed speed off.
    const after = track.nearest(car.x, car.y, car.nearest);
    const limit = TRACK.halfWidth + CAR.width / 2 - 2;
    let scraped = false;
    if (after.distance > limit) {
      const p = track.points[after.index];
      const dx = car.x - p.x;
      const dy = car.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      car.x = p.x + (dx / d) * limit;
      car.y = p.y + (dy / d) * limit;
      car.speed *= 0.82;
      car.scrape = 1;
      scraped = true;
      if (Math.abs(car.speed) > 120) {
        for (let i = 0; i < 3; i += 1) {
          state.sparks.push({ x: car.x, y: car.y, vx: (random() - 0.5) * 160, vy: (random() - 0.5) * 160, life: 0.35 });
        }
      }
    } else {
      car.scrape = Math.max(0, car.scrape - dt * 3);
    }
    if (car.offTrack && Math.abs(car.speed) > 60 && random() < 0.4) {
      state.smoke.push({ x: car.x, y: car.y, life: 0.6, size: 5 + random() * 7 });
    }
    if (car.sliding > 3 && Math.abs(car.speed) > 180) {
      state.skidMarks.push({ x: car.x, y: car.y, angle: car.angle, life: 3.5 });
      if (state.skidMarks.length > 320) state.skidMarks.splice(0, state.skidMarks.length - 320);
    }
    return scraped;
  }

  /** Push overlapping cars apart and trade a little speed between them. */
  function separateCars() {
    const cars = state.cars;
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = CAR.length * 0.82;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
          const avg = (a.speed + b.speed) / 2;
          a.speed = avg;
          b.speed = avg;
        }
      }
    }
  }

  /** Advance one car's lap bookkeeping. Returns EVENT_* flags. */
  function lapStep(car) {
    if (car.finished) return 0;
    const count = track.count;
    // Unwrap the nearest index against the previous one so progress never jumps. A car
    // at full speed moves ~5 samples a step; a bigger jump means the tracker re-acquired
    // after losing the car (a cut corner, a shove off the line). The new index is kept —
    // the car really is there, and the AI and the wall need the true place — but the jump
    // itself is never banked as distance driven.
    const prevIndex = car.nearestPrev ?? car.nearest;
    let delta = car.nearest - prevIndex;
    if (delta > count / 2) delta -= count;
    if (delta < -count / 2) delta += count;
    if (Math.abs(delta) > 10) delta = 0;
    car.nearestPrev = car.nearest;
    car.distance += delta * track.step;
    const lapDistance = car.distance - car.lapBase;
    if (lapDistance < 0) return 0;
    const checkpoints = track.checkpoints;
    if (car.nextCheckpoint < checkpoints.length && lapDistance >= checkpoints[car.nextCheckpoint] * track.step) {
      car.nextCheckpoint += 1;
      if (car.index === 0) return EVENT_CHECKPOINT;
    }
    if (lapDistance >= track.length && car.nextCheckpoint >= checkpoints.length) {
      const lapTime = state.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      car.lapStart = state.raceTime;
      car.lapBase += track.length;
      car.nextCheckpoint = 0;
      car.lap += 1;
      if (car.lap > TOTAL_LAPS) {
        car.finished = true;
        car.finishTime = state.raceTime;
        state.results.push(car);
        if (car.index === 0) return EVENT_LAP | EVENT_FINISH;
        return EVENT_LAP;
      }
      if (car.index === 0) return EVENT_LAP;
    }
    return 0;
  }

  function updatePositions() {
    const ranked = [...state.cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      const pa = (a.lap - 1) * track.length + (a.distance - a.lapBase);
      const pb = (b.lap - 1) * track.length + (b.distance - b.lapBase);
      return pb - pa;
    });
    state.playerPosition = ranked.indexOf(state.cars[0]) + 1;
    state.playerLap = Math.min(TOTAL_LAPS, state.cars[0].lap);
  }

  function stepParticles(dt) {
    for (const s of state.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
    }
    state.sparks = state.sparks.filter((s) => s.life > 0);
    for (const s of state.smoke) s.life -= dt;
    state.smoke = state.smoke.filter((s) => s.life > 0);
    for (const m of state.skidMarks) m.life -= dt;
    state.skidMarks = state.skidMarks.filter((m) => m.life > 0);
    if (state.messageTime > 0) state.messageTime -= dt;
  }

  /**
   * Advance the world one fixed step. `drive` is the player's throttle/steer for this step.
   * Returns EVENT_* flags for sounds and announcements.
   */
  function step(dt, drive) {
    let events = 0;
    state.time += dt;
    if (state.phase === 'title') {
      // The title screen idles the cars on the grid, engines off, waiting for a start.
      stepParticles(dt);
      return 0;
    }
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      const beat = Math.ceil(state.countdown - 0.6);
      if (beat !== state.countdownBeat && beat >= 0) {
        state.countdownBeat = beat;
      }
      if (state.countdown <= 0) {
        state.phase = 'race';
        state.raceTime = 0;
        for (const car of state.cars) {
          car.lapStart = 0;
          car.distance = 0;
          car.lapBase = car.startGap;
          car.nearestPrev = car.nearest;
        }
      }
      stepParticles(dt);
      return 0;
    }
    if (state.phase === 'race' || state.phase === 'finished') {
      state.raceTime += dt;
      // The player drives; the rivals drive themselves. After the finish, everyone coasts.
      const racing = state.phase === 'race';
      for (const car of state.cars) {
        let throttle = 0;
        let brake = false;
        let steer = 0;
        if (car.finished) {
          throttle = 0;
          brake = car.speed > 60;
        } else if (car.index === 0) {
          if (racing) {
            throttle = drive.throttle;
            brake = drive.throttle < 0 && car.speed > 10;
            steer = drive.steer;
          }
        } else {
          const ai = driveAi(car, track);
          throttle = racing ? ai.throttle : 0;
          brake = ai.brake;
          steer = ai.steer;
        }
        if (stepCar(car, throttle, brake, steer, dt) && car.index === 0) events |= EVENT_BUMP;
      }
      separateCars();
      for (const car of state.cars) events |= lapStep(car);
      updatePositions();
      const player = state.cars[0];
      if (player.lapTimes.length > 0) {
        state.bestLap = Math.min(...player.lapTimes);
      }
      if (state.cars.every((c) => c.finished) && state.phase === 'race') {
        state.phase = 'finished';
        events |= EVENT_FINISH;
      }
      stepParticles(dt);
      return events;
    }
    return 0;
  }

  reset();
  return {
    state,
    reset,
    startCountdown,
    step,
    /** The countdown number showing now: 3, 2, 1, or 0 for GO. */
    countdownNumber() {
      if (state.phase !== 'countdown') return -1;
      const n = Math.ceil(state.countdown - 0.6);
      return n > 0 ? n : 0;
    },
    /** Flash a short message over the track (lap times, position changes). */
    flash(message, seconds = 2) {
      state.message = message;
      state.messageTime = seconds;
    },
  };
}
