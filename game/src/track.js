// The circuit: a closed Catmull-Rom spline through the track's control points,
// sampled into a dense polyline with cumulative lengths, so any distance along
// the track maps to a position and a heading, and any position maps back to the
// nearest distance along the track (for lap counting and off-track checks).

/** Number of samples per spline segment: dense enough that the road looks smooth. */
const SAMPLES_PER_SEGMENT = 24;

/** Clamp a value into [lo, hi]. */
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Wrap an angle into [-PI, PI]. */
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Linear interpolation between two numbers. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/**
 * Build a sampled circuit from a track definition in config.js.
 * Returns { points, cum, length, roadWidth, def, bounds } where points[i] is
 * [x, y], cum[i] is the distance along the track to points[i], and length is
 * the lap length in world units.
 */
export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const points = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      points.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  const cum = [0];
  for (let i = 1; i <= points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i % points.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[points.length];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p[0]);
    maxX = Math.max(maxX, p[0]);
    minY = Math.min(minY, p[1]);
    maxY = Math.max(maxY, p[1]);
  }
  return {
    points,
    cum,
    length,
    roadWidth: def.roadWidth,
    def,
    bounds: { minX, minY, maxX, maxY },
  };
}

/** Wrap a distance into [0, length). */
export function wrapDistance(s, length) {
  let v = s % length;
  if (v < 0) v += length;
  return v;
}

/**
 * Position and heading at distance `s` along the track, plus the sample index
 * just before it (handy as a hint for nearestS). Heading is the tangent angle.
 */
export function pointAt(track, s) {
  const w = wrapDistance(s, track.length);
  const { points, cum } = track;
  // Binary search the segment containing w.
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid + 1] < w) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(lo, points.length - 1);
  const a = points[i];
  const b = points[(i + 1) % points.length];
  const segLen = cum[i + 1] - cum[i] || 1;
  const t = clamp((w - cum[i]) / segLen, 0, 1);
  return {
    x: lerp(a[0], b[0], t),
    y: lerp(a[1], b[1], t),
    angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
    index: i,
  };
}

/**
 * Distance along the track nearest to (x, y). `hint` is the caller's last
 * index, so the search stays local: it checks a window around the hint and
 * falls back to a full scan only when the point is far from it.
 */
export function nearestTrack(track, x, y, hint) {
  const { points, cum } = track;
  const n = points.length;
  const window = 40;
  let bestDist = Infinity;
  let bestS = 0;
  let bestIndex = hint | 0;
  const consider = (i) => {
    const a = points[i];
    const b = points[(i + 1) % n];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / len2, 0, 1);
    const px = a[0] + dx * t;
    const py = a[1] + dy * t;
    const d = (x - px) * (x - px) + (y - py) * (y - py);
    if (d < bestDist) {
      bestDist = d;
      bestS = cum[i] + Math.sqrt(len2) * t;
      bestIndex = i;
    }
  };
  if (Number.isFinite(hint)) {
    for (let k = -window; k <= window; k += 1) consider(((hint + k) % n + n) % n);
    if (bestDist < (track.roadWidth * 2) ** 2) {
      return { s: bestS, index: bestIndex, dist: Math.sqrt(bestDist) };
    }
  }
  bestDist = Infinity;
  for (let i = 0; i < n; i += 1) consider(i);
  return { s: bestS, index: bestIndex, dist: Math.sqrt(bestDist) };
}

/** Signed curvature (1 / radius) at distance s: positive bends left. */
export function curvatureAt(track, s) {
  const a = pointAt(track, s - 60);
  const b = pointAt(track, s + 60);
  return wrapAngle(b.angle - a.angle) / 120;
}
