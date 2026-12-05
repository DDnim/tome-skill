// A player made of code: runs right and jumps what is in its way. Not a good player, a
// steady one: the same bot before and after a change shows which way the change pushed.
import { solidAt, kindAt } from "../engine/tilemap.js";
import { random } from "../engine/rng.js";

function needJump(s, world, T) {
  const { map } = world;
  const h = s.hero;
  const c = Math.floor((h.x + h.w + T["run.speed"] * 0.06) / map.tile);
  const r = Math.floor((h.y + h.h - 1) / map.tile);
  if (!solidAt(map, c, r + 1) || kindAt(map, c, r) === "hurt" || solidAt(map, c, r)) return true;
  return s.beetles.some((b) => b.alive && Math.abs(b.y - h.y) < 12 && b.x > h.x && b.x - (h.x + h.w) < 20);
}

/**
 * A new run's bot: a function that gives the keys for a tick from the state.
 * opts.late: each jump comes up to this many ticks late, the way hands do (the seed decides how late).
 */
export function start(world, T, seed, opts = {}) {
  const me = { seed, wait: -1, hold: 0 };
  const late = Number(opts.late ?? 0);
  return (s) => {
    const input = { right: true };
    if (s.hero.ground && me.wait < 0 && me.hold === 0 && needJump(s, world, T)) me.wait = Math.floor(random(me) * (late + 1));
    if (me.wait === 0) me.hold = 22;
    if (me.wait >= 0) me.wait--;
    if (me.hold > 0) {
      input.jump = true;
      me.hold--;
    }
    return input;
  };
}
