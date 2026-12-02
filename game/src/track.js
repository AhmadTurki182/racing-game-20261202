// The circuit: TRACK_POINTS smoothed into a dense centreline, and everything the race
// needs to know about a point on it — how far along it is, which way it heads, how sharp
// the corner ahead is, and whether a car is still on the asphalt.

import { TRACK, TRACK_POINTS } from './config.js';

/** Catmull-Rom interpolation between four control points, t in [0, 1]. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/** Sample the closed Catmull-Rom loop into `count` evenly spaced centreline points. */
function sampleCentreline(points, count) {
  const n = points.length;
  const raw = [];
  const perSegment = Math.max(8, Math.floor(count / n));
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < perSegment; j += 1) raw.push(catmullRom(p0, p1, p2, p3, j / perSegment));
  }
  // Re-space by arc length so "how far along" is honest distance, not point density.
  const cum = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = cum[raw.length];
  const out = [];
  let seg = 0;
  for (let k = 0; k < count; k += 1) {
    const target = (k / count) * total;
    while (seg < raw.length - 1 && cum[seg + 1] < target) seg += 1;
    const a = raw[seg];
    const b = raw[(seg + 1) % raw.length];
    const span = cum[seg + 1] - cum[seg] || 1;
    const f = (target - cum[seg]) / span;
    out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
  }
  return { points: out, length: total };
}

/**
 * Build the track from the control points: the centreline, each sample's heading, the
 * curvature ahead of each sample (for AI braking), and the checkpoint indices.
 */
export function createTrack() {
  const { points, length } = sampleCentreline(TRACK_POINTS, TRACK.samples);
  const count = points.length;
  const headings = points.map((p, i) => {
    const next = points[(i + 1) % count];
    return Math.atan2(next.y - p.y, next.x - p.x);
  });
  // Curvature ahead: the heading change over the next ~90 px, as a turn rate per metre.
  const look = Math.max(4, Math.floor(count * 90 / length));
  const curvature = points.map((_, i) => {
    let turn = headings[(i + look) % count] - headings[i];
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    return Math.abs(turn);
  });
  const step = length / count;
  return {
    points,
    headings,
    curvature,
    length,
    count,
    step,
    /** Start/finish sits on sample 0; checkpoints split the loop into quarters. */
    checkpoints: [Math.floor(count * 0.25), Math.floor(count * 0.5), Math.floor(count * 0.75)],
    /** The sample index nearest (x, y), searching outward from a hint index. */
    nearest(x, y, hint) {
      let best = hint;
      let bestDist = Infinity;
      let atEdge = false;
      // The hint keeps the search local: a car never teleports across the loop. The window
      // (±48 samples, ~80 px) is wide enough for a step's travel but too narrow to snap
      // across to a neighbouring leg of the circuit where the track folds back on itself.
      for (let d = -48; d <= 48; d += 1) {
        const i = ((hint + d) % count + count) % count;
        const p = points[i];
        const dist = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
          atEdge = d === -48 || d === 48;
        }
      }
      // A stale hint (the car cut a corner and drove past the window, or was shoved off
      // the line) shows up as the best sample sitting on the window's edge, or as the car
      // being far from the track: then re-acquire with a full scan instead of staying lost.
      if (atEdge || bestDist > (TRACK.halfWidth + 80) * (TRACK.halfWidth + 80)) {
        const found = this.nearestAny(x, y);
        if (found.distance < bestDist) return found;
      }
      return { index: best, distance: Math.sqrt(bestDist) };
    },
    /** The sample index nearest (x, y), searching the whole loop (for scenery, not racing). */
    nearestAny(x, y) {
      let best = 0;
      let bestDist = Infinity;
      for (let i = 0; i < count; i += 1) {
        const p = points[i];
        const dist = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      }
      return { index: best, distance: Math.sqrt(bestDist) };
    },
    /** The centreline point `ahead` pixels beyond sample `index`. */
    aheadPoint(index, ahead) {
      const steps = Math.round(ahead / step);
      return points[((index + steps) % count + count) % count];
    },
    /** The sharpest bend within `ahead` pixels of sample `index`. */
    bendAhead(index, ahead) {
      const steps = Math.max(1, Math.round(ahead / step));
      let worst = 0;
      for (let i = 0; i <= steps; i += 1) worst = Math.max(worst, curvature[(index + i) % count]);
      return worst;
    },
    /** The sharpest bend in the window from `from` to `to` pixels ahead of sample `index`. */
    bendWindow(index, from, to) {
      const start = Math.max(0, Math.round(from / step));
      const end = Math.max(start, Math.round(to / step));
      let worst = 0;
      for (let i = start; i <= end; i += 1) worst = Math.max(worst, curvature[(index + i) % count]);
      return worst;
    },
  };
}
