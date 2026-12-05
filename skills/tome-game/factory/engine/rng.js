// engine/rng.js · v1 · rules
// Random numbers that come out the same for the same seed. The seed is kept in the game's
// state (any object with a `seed` field), so a state copied and stepped again rolls the same.

/** One more number, from 0 up to (not including) 1. */
export function random(at) {
  at.seed = (at.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(at.seed ^ (at.seed >>> 15), 1 | at.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** A number from lo up to hi. */
export const between = (at, lo, hi) => lo + random(at) * (hi - lo);

/** A whole number from lo to hi, both included. */
export const whole = (at, lo, hi) => lo + Math.floor(random(at) * (hi - lo + 1));

/** One of the list. */
export const pick = (at, list) => list[Math.floor(random(at) * list.length)];

/** The list in a new order (a new list). */
export function shuffle(at, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random(at) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
