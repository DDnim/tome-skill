// A player made of code: it blocks what is coming when that is cheap, and otherwise hits the
// enemy nearest to falling. It takes a card after a fight without judging it (the seed
// chooses), so that the runs say what each card is worth: the runs that happened to have a
// card, against the runs that did not. Not a good player, a steady one.
import { random } from "../engine/rng.js";
import { aimed, foeHit, hitOf, intentOf, living } from "../src/rules.js";

/** What is coming at the player this turn, block not counted. */
const coming = (s, world) => living(s).reduce((n, { f }) => n + (intentOf(world, f).attack ? foeHit(world, s, f) * (intentOf(world, f).times ?? 1) : 0), 0);

/** The card to play now and the enemy to play it on, or null: nothing left worth its energy. */
function choose(s, world) {
  const hand = s.piles.hand.map((uid) => ({ uid, card: world.cards[s.cards[uid]] })).filter((h) => h.card.cost <= s.energy);
  if (hand.length === 0) return null;
  const foes = living(s).sort((a, b) => a.f.hp + a.f.block - (b.f.hp + b.f.block));
  const total = (card) => hitOf(s, card) * (card.times ?? 1);
  // What costs nothing, then what lasts the whole fight.
  const free = hand.find((h) => h.card.cost === 0 && !h.card.deal);
  if (free) return { uid: free.uid, on: aimed(free.card) ? foes[0].i : null };
  const power = hand.find((h) => h.card.type === "power");
  if (power && s.turn <= 2) return { uid: power.uid, on: null };
  // A hit that fells an enemy is worth more than the block against it.
  for (const { f, i } of foes) {
    const kill = hand.filter((h) => h.card.deal && total(h.card) >= f.hp + f.block).sort((a, b) => a.card.cost - b.card.cost)[0];
    if (kill) return { uid: kill.uid, on: i };
  }
  const short = coming(s, world) - s.block;
  if (short > 0) {
    const block = hand.filter((h) => h.card.block).sort((a, b) => b.card.block / Math.max(1, b.card.cost) - a.card.block / Math.max(1, a.card.cost))[0];
    if (block) return { uid: block.uid, on: aimed(block.card) ? foes[0].i : null };
  }
  // Early in a fight, what makes every later hit harder comes before the hits.
  const warm = hand.find((h) => h.card.heat && !h.card.deal);
  if (warm && s.turn <= 3 && hand.some((h) => h.card.deal && h.uid !== warm.uid && h.card.cost <= s.energy - warm.card.cost)) return { uid: warm.uid, on: null };
  const hit = hand.filter((h) => h.card.deal).sort((a, b) => total(b.card) / Math.max(1, b.card.cost) - total(a.card) / Math.max(1, a.card.cost))[0];
  if (hit) return { uid: hit.uid, on: foes[0].i };
  const rest = hand.filter((h) => !h.card.block || short > 0)[0];
  return rest ? { uid: rest.uid, on: aimed(rest.card) ? foes[0].i : null } : null;
}

/**
 * A new run's bot: a function that gives the input for a tick from the state.
 * opts.pace: ticks between two things it does (1; 30 is slow enough to watch a replay).
 * opts.take: the card it takes after a fight: "any" (the seed chooses, the default), "first", or "none".
 */
export function start(world, T, seed, opts = {}) {
  const me = { seed: seed ^ 0x51ed, wait: 0 };
  const pace = Math.max(1, Number(opts.pace ?? 1));
  const take = opts.take ?? "any";
  return (s) => {
    if (me.wait > 0) {
      me.wait--;
      return {};
    }
    me.wait = pace - 1;
    if (s.mode === "reward") return { tap: take === "none" || s.offer.length === 0 ? "skip" : `reward:${take === "first" ? 0 : Math.floor(random(me) * s.offer.length)}` };
    if (s.mode !== "fight") return {};
    if (s.picked !== null) {
      const foes = living(s).sort((a, b) => a.f.hp + a.f.block - (b.f.hp + b.f.block));
      return { tap: `foe:${me.on ?? foes[0].i}` };
    }
    const c = choose(s, world);
    if (!c) return { tap: "end" };
    me.on = c.on;
    return { tap: `card:${c.uid}` };
  };
}
