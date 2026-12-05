// engine/body.js · v2 · rules
// A body that runs and jumps on a tilemap: speeding up and slowing down, a jump whose height
// follows how long the key is held, a press remembered for a moment before landing (buffer)
// and the ground remembered for a moment after leaving it (coyote).

import { moveX, moveY } from "./tilemap.js";

/** What can be tuned, with the range of its slider. A game spreads these into its own `tweaks`. */
export const tweaks = {
  "run.speed": { value: 96, min: 40, max: 200, step: 2, unit: "px/s", note: "top speed" },
  "run.accel": { value: 720, min: 120, max: 2400, step: 20, unit: "px/s²", note: "how fast it gets there" },
  "jump.speed": { value: 300, min: 120, max: 480, step: 5, unit: "px/s", note: "speed upward at take-off" },
  gravity: { value: 900, min: 300, max: 1800, step: 10, unit: "px/s²" },
  "jump.cut": { value: 0.45, min: 0.1, max: 1, step: 0.05, note: "upward speed kept when the key is let go early" },
  coyote: { value: 0.08, min: 0, max: 0.3, step: 0.01, unit: "s", note: "can still jump this long after leaving the ground" },
  buffer: { value: 0.1, min: 0, max: 0.3, step: 0.01, unit: "s", note: "a press this long before landing still jumps" },
};

/** A body standing still: a box with what the rules remember about it. */
export const makeBody = (x, y, w, h) => ({ x, y, w, h, vx: 0, vy: 0, ground: false, coyote: 0, buffer: 0, face: 1, held: false, thrown: false });

/**
 * One tick. input: {left, right, jump} (what is held); T: the tuning; dt: seconds a tick.
 * Returns what happened: "jump" and "land".
 */
export function stepBody(b, input, map, T, dt) {
  const events = [];
  const want = ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * T["run.speed"];
  const a = T["run.accel"] * dt * (b.ground ? 1 : 0.75);
  b.vx += Math.max(-a, Math.min(a, want - b.vx));
  if (want) b.face = Math.sign(want);
  if (input.jump && !b.held) b.buffer = T.buffer;
  b.coyote = b.ground ? T.coyote : Math.max(0, b.coyote - dt);
  if (b.buffer > 0 && (b.ground || b.coyote > 0)) {
    b.vy = -T["jump.speed"];
    b.buffer = 0;
    b.coyote = 0;
    b.ground = false;
    b.thrown = false;
    events.push("jump");
  }
  b.buffer = Math.max(0, b.buffer - dt);
  // Letting go cuts a jump short; a body thrown up by something else (`thrown`) keeps its speed.
  if (!input.jump && b.held && b.vy < 0 && !b.thrown) b.vy *= T["jump.cut"];
  if (b.vy >= 0) b.thrown = false;
  b.held = Boolean(input.jump);
  b.vy = Math.min(b.vy + T.gravity * dt, T["jump.speed"] * 2.2);
  if (moveX(map, b, b.vx * dt)) b.vx = 0;
  const was = b.ground;
  const met = moveY(map, b, b.vy * dt);
  if (met) b.vy = 0;
  b.ground = met === "floor";
  if (b.ground && !was) events.push("land");
  return events;
}

/** What the tuning means for a jump: how high and how far (in tiles), and how long (in seconds). */
export function jumpNumbers(T, tile = 16) {
  const air = (2 * T["jump.speed"]) / T.gravity;
  return { height: (T["jump.speed"] * T["jump.speed"]) / (2 * T.gravity) / tile, air, reach: (T["run.speed"] * air) / tile, apex: T["jump.speed"] / T.gravity };
}
