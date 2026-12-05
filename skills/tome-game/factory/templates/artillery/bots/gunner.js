// A player made of code, for both sides: it looks for the throw that would do most (the
// rules' own `bestShot`, the search a patient player does by eye), then aims with the keys
// the way a hand does, a little off. Not a good player, a steady one: the same bot before
// and after a change shows which way the change pushed.
//
// opts.err: how far off its aim is, in degrees (and hundredths of power); 5 when not said.
// opts.red, opts.blue: that side's own err (a sharp side against a wild one).
// opts.wait: 0 throws without waiting for the last throw to land (faster to count; a replay
// of it shows throws on top of each other).
import { bestShot, flying, AIM, POWER } from "../src/rules.js";
import { between } from "../engine/rng.js";

export function start(world, T, seed, opts = {}) {
  const me = { seed: seed * 7919 + 13, turn: 0, plan: null, walk: 0, walked: -1, ticks: 0 };
  const errOf = (team) => Number(opts[team] ?? opts.err ?? 5);
  const wait = Number(opts.wait ?? 1) !== 0;
  const hz = world.hz;
  return (s, world, T) => {
    if (s.mode === "over" || (wait && flying(s))) return {};
    const c = s.crabs.find((x) => x.id === s.who);
    if (me.turn !== s.turn) Object.assign(me, { turn: s.turn, plan: null, walk: 0, walked: -1, ticks: 0 });
    me.ticks++;
    // Nothing to hit from here: toward the nearest of them first, as far as a turn allows.
    if (me.walk !== 0 && me.walk !== 2) {
      if (s.walked === me.walked) me.walk = 2;
      else {
        me.walked = s.walked;
        return me.walk < 0 ? { left: true } : { right: true };
      }
    }
    if (!me.plan) {
      const best = bestShot(s, world, T, c);
      if (best.gain <= 0 && me.walk === 0 && s.walked < T["walk.reach"] - 0.01) {
        const foes = s.crabs.filter((x) => x.hp > 0 && x.team !== c.team).sort((a, b) => Math.abs(a.x - c.x) - Math.abs(b.x - c.x));
        if (foes.length) {
          me.walk = foes[0].x < c.x ? -1 : 1;
          return me.walk < 0 ? { left: true } : { right: true };
        }
      }
      const err = errOf(c.team);
      const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      me.plan = { weapon: best.weapon, face: best.face, aim: clamp(best.aim + between(me, -err, err), AIM[0], AIM[1]), power: clamp(best.power + between(me, -err, err) / 100, POWER[0], POWER[1]) };
    }
    const p = me.plan;
    if (c.weapon !== p.weapon) return { tap: `weapon:${p.weapon}` };
    if (c.face !== p.face) return p.face < 0 ? { left: true } : { right: true };
    const input = {};
    if (me.ticks < 900) {
      if (Math.abs(c.aim - p.aim) > T["aim.turn"] / hz / 2) input[c.aim < p.aim ? "up" : "down"] = true;
      if (Math.abs(c.power - p.power) > T["aim.charge"] / hz / 2) input[c.power < p.power ? "more" : "less"] = true;
    }
    return Object.keys(input).length ? input : { throw: true };
  };
}
